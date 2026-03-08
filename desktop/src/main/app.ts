/**
 * Main application — creates window, wires RPC handlers, loads assets.
 * Replicates the role of PixelAgentsViewProvider for the desktop app.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { BrowserView, BrowserWindow } from 'electrobun/bun';
import Electrobun, { ApplicationMenu, Utils } from 'electrobun/bun';

import type { PixelAgentsRPC } from '../shared/rpc-types.js';
import {
  getProjectDirPath,
  launchNewAgent,
  persistAgents as doPersistAgents,
  removeAgent,
  sendExistingAgents,
  sendLayout,
} from './agentManager.js';
import {
  loadCharacterSprites,
  loadDefaultLayout,
  loadFloorTiles,
  loadFurnitureAssets,
  loadWallTiles,
  spritesToObject,
} from './assetLoader.js';
import { ensureProjectScan } from './fileWatcher.js';
import type { LayoutWatcher } from './layoutPersistence.js';
import { readLayoutFromFile, watchLayoutFile, writeLayoutToFile } from './layoutPersistence.js';
import { SettingsStore } from './persistence.js';
import type { AgentState, MessageSink } from './types.js';

export class PixelAgentsApp {
  // Agent state
  private nextAgentId = { current: 1 };
  private nextTerminalIndex = { current: 1 };
  private agents = new Map<number, AgentState>();

  // Per-agent timers
  private fileWatchers = new Map<number, fs.FSWatcher>();
  private pollingTimers = new Map<number, ReturnType<typeof setInterval>>();
  private waitingTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private jsonlPollTimers = new Map<number, ReturnType<typeof setInterval>>();
  private permissionTimers = new Map<number, ReturnType<typeof setTimeout>>();

  // Project scan state
  private activeAgentId = { current: null as number | null };
  private knownJsonlFiles = new Set<string>();
  private projectScanTimer = { current: null as ReturnType<typeof setInterval> | null };

  // Layout
  private defaultLayout: Record<string, unknown> | null = null;
  private layoutWatcher: LayoutWatcher | null = null;

  // Persistence
  private settings = new SettingsStore();
  private agentSeats: Record<string, { palette?: number; seatId?: string }> = {};

  // Electrobun window
  private win: BrowserWindow | null = null;
  private sink: MessageSink | null = null;

  // Working directory (defaults to home, overridden by CLI arg or folder picker)
  private cwd: string;

  constructor(cwd?: string) {
    this.cwd = cwd || os.homedir();
  }

  async start(): Promise<void> {
    console.log(`[Pixel Agents] CWD: ${this.cwd}`);
    console.log(`[Pixel Agents] Project dir: ${getProjectDirPath(this.cwd)}`);
    this.setupMenu();

    // Create RPC for communication
    const rpc = BrowserView.defineRPC<PixelAgentsRPC>({
      handlers: {
        requests: {
          exportLayout: async () => {
            const layout = readLayoutFromFile();
            if (!layout) return { path: null };
            const paths = await Utils.openFileDialog({
              startingFolder: os.homedir(),
              allowedFileTypes: 'json',
              canChooseFiles: false,
              canChooseDirectory: true,
              allowsMultipleSelection: false,
            });
            if (!paths || paths.length === 0 || paths[0] === '') return { path: null };
            const filePath = path.join(paths[0], 'pixel-agents-layout.json');
            fs.writeFileSync(filePath, JSON.stringify(layout, null, 2), 'utf-8');
            return { path: filePath };
          },
          importLayout: async () => {
            const paths = await Utils.openFileDialog({
              startingFolder: os.homedir(),
              allowedFileTypes: 'json',
              canChooseFiles: true,
              canChooseDirectory: false,
              allowsMultipleSelection: false,
            });
            if (!paths || paths.length === 0 || paths[0] === '') return { layout: null };
            try {
              const raw = fs.readFileSync(paths[0], 'utf-8');
              const imported = JSON.parse(raw) as Record<string, unknown>;
              if (imported.version !== 1 || !Array.isArray(imported.tiles)) {
                return { layout: null, error: 'Invalid layout file.' };
              }
              this.layoutWatcher?.markOwnWrite();
              writeLayoutToFile(imported);
              this.postToWebview({ type: 'layoutLoaded', layout: imported });
              return { layout: imported };
            } catch {
              return { layout: null, error: 'Failed to read or parse layout file.' };
            }
          },
        },
        messages: {
          webviewReady: () => this.onWebviewReady(),
          openClaude: ({ folderPath }) => this.onOpenClaude(folderPath),
          focusAgent: ({ id }) => this.onFocusAgent(id),
          closeAgent: ({ id }) => this.onCloseAgent(id),
          saveAgentSeats: ({ seats }) => {
            this.agentSeats = seats as Record<string, { palette?: number; seatId?: string }>;
            this.settings.set('agentSeats', seats);
          },
          saveLayout: ({ layout }) => {
            this.layoutWatcher?.markOwnWrite();
            writeLayoutToFile(layout as Record<string, unknown>);
          },
          setSoundEnabled: ({ enabled }) => {
            this.settings.set('soundEnabled', enabled);
          },
          openSessionsFolder: () => {
            const projectDir = getProjectDirPath(this.cwd);
            if (projectDir && fs.existsSync(projectDir)) {
              Utils.showItemInFolder(projectDir);
            }
          },
          ptyInput: ({ agentId, data }) => {
            const agent = this.agents.get(agentId);
            if (agent) agent.terminalRef.write(data);
          },
          ptyResize: ({ agentId, cols, rows }) => {
            const agent = this.agents.get(agentId);
            if (agent) agent.terminalRef.resize(cols, rows);
          },
        },
      },
    });

    this.win = new BrowserWindow({
      title: 'Pixel Agents',
      url: 'views://mainview/index.html',
      rpc,
      frame: { width: 1400, height: 900, x: 100, y: 100 },
    });

    // Create MessageSink that sends through RPC
    this.sink = {
      postMessage: (msg: unknown) => {
        this.win?.webview.rpc?.send.toWebview({ msg: msg as Record<string, unknown> });
      },
    };

    // Load persisted agent seats
    this.agentSeats = this.settings.get('agentSeats', {});

    // Handle quit confirmation
    Electrobun.events.on('before-quit', (e) => {
      if (this.agents.size > 0) {
        // Could show dialog, for now allow quit
      }
      void e;
    });
  }

  private postToWebview(msg: Record<string, unknown>): void {
    this.sink?.postMessage(msg);
  }

  private async onWebviewReady(): Promise<void> {
    // Send settings
    const soundEnabled = this.settings.get<boolean>('soundEnabled', true);
    this.postToWebview({ type: 'settingsLoaded', soundEnabled });

    // Load and send assets
    const assetsRoot = this.findAssetsRoot();
    if (assetsRoot) {
      this.defaultLayout = loadDefaultLayout(assetsRoot);

      const charSprites = await loadCharacterSprites(assetsRoot);
      if (charSprites) {
        this.postToWebview({ type: 'characterSpritesLoaded', characters: charSprites.characters });
      }

      const floorTiles = await loadFloorTiles(assetsRoot);
      if (floorTiles) {
        this.postToWebview({ type: 'floorTilesLoaded', sprites: floorTiles.sprites });
      }

      const wallTiles = await loadWallTiles(assetsRoot);
      if (wallTiles) {
        this.postToWebview({ type: 'wallTilesLoaded', sprites: wallTiles.sprites });
      }

      const assets = await loadFurnitureAssets(assetsRoot);
      if (assets) {
        this.postToWebview({
          type: 'furnitureAssetsLoaded',
          catalog: assets.catalog,
          sprites: spritesToObject(assets.sprites),
        });
      }
    }

    // Send layout
    sendLayout(this.sink ?? undefined, this.defaultLayout);
    this.startLayoutWatcher();

    // Send existing agents
    sendExistingAgents(this.agents, this.agentSeats, this.sink ?? undefined);

    // Start project scan — watch ALL project directories for Claude activity
    this.startAllProjectScans();
  }

  private async onOpenClaude(folderPath?: string): Promise<void> {
    const cwd = folderPath || this.cwd;
    await launchNewAgent(
      cwd,
      this.nextAgentId,
      this.nextTerminalIndex,
      this.agents,
      this.activeAgentId,
      this.knownJsonlFiles,
      this.fileWatchers,
      this.pollingTimers,
      this.waitingTimers,
      this.permissionTimers,
      this.jsonlPollTimers,
      this.projectScanTimer,
      this.sink ?? undefined,
      () => doPersistAgents(this.agents),
      (agentId, data) => {
        // PTY output → webview terminal
        this.win?.webview.rpc?.send.ptyOutput({ agentId, data });
      },
      (agentId) => {
        // PTY exited
        if (this.activeAgentId.current === agentId) {
          this.activeAgentId.current = null;
        }
        removeAgent(
          agentId,
          this.agents,
          this.fileWatchers,
          this.pollingTimers,
          this.waitingTimers,
          this.permissionTimers,
          this.jsonlPollTimers,
          () => doPersistAgents(this.agents),
        );
        this.postToWebview({ type: 'agentClosed', id: agentId });
      },
    );
  }

  private onFocusAgent(id: number): void {
    const agent = this.agents.get(id);
    if (agent) {
      this.activeAgentId.current = id;
      this.postToWebview({ type: 'agentSelected', id });
    }
  }

  private onCloseAgent(id: number): void {
    const agent = this.agents.get(id);
    if (!agent) return;

    if (this.activeAgentId.current === id) {
      this.activeAgentId.current = null;
    }

    removeAgent(
      id,
      this.agents,
      this.fileWatchers,
      this.pollingTimers,
      this.waitingTimers,
      this.permissionTimers,
      this.jsonlPollTimers,
      () => doPersistAgents(this.agents),
    );
    this.postToWebview({ type: 'agentClosed', id });
  }

  private findAssetsRoot(): string | null {
    // Look for assets (characters, walls, etc.) in various locations.
    // The app bundle is at .../Pixel Agents-dev.app/Contents/MacOS/../Resources/
    // The source repo (in dev) is at desktop/../../ = monorepo root.
    // We derive the monorepo root from the process.cwd() path.
    const appDir = process.cwd(); // e.g., .../desktop/build/.../Contents/MacOS
    // Walk up to find the desktop/ dir, then go to parent (monorepo root)
    let dir = appDir;
    let monorepoRoot: string | null = null;
    for (let i = 0; i < 10; i++) {
      if (fs.existsSync(path.join(dir, 'desktop', 'electrobun.config.ts'))) {
        monorepoRoot = dir;
        break;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }

    const candidates: string[] = [];
    if (monorepoRoot) {
      candidates.push(path.join(monorepoRoot, 'webview-ui', 'public'));
      candidates.push(path.join(monorepoRoot, 'dist'));
      candidates.push(monorepoRoot);
    }
    if (this.cwd !== os.homedir()) {
      candidates.push(path.join(this.cwd, 'webview-ui', 'public'));
      candidates.push(path.join(this.cwd, 'dist'));
    }
    // Also check the bundled views/assets dir
    candidates.push(path.resolve(appDir, '..', 'Resources', 'app', 'views'));

    for (const d of candidates) {
      if (fs.existsSync(path.join(d, 'assets', 'characters', 'char_0.png'))) {
        console.log(`[Pixel Agents] Assets root: ${d}`);
        return d;
      }
    }
    console.log('[Pixel Agents] No assets root found, checked:', candidates);
    return null;
  }

  private startLayoutWatcher(): void {
    if (this.layoutWatcher) return;
    this.layoutWatcher = watchLayoutFile((layout) => {
      this.postToWebview({ type: 'layoutLoaded', layout });
    });
  }

  private startAllProjectScans(): void {
    const projectsRoot = path.join(os.homedir(), '.claude', 'projects');
    const watchDirs: string[] = [];
    try {
      const dirs = fs
        .readdirSync(projectsRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => path.join(projectsRoot, d.name));

      const now = Date.now();
      for (const projectDir of dirs) {
        try {
          const files = fs.readdirSync(projectDir).filter((f) => f.endsWith('.jsonl'));
          if (files.length === 0) continue;

          // Only watch projects with recent activity (last 24h)
          const hasRecent = files.some((f) => {
            try {
              const stat = fs.statSync(path.join(projectDir, f));
              return now - stat.mtimeMs < 24 * 60 * 60 * 1000;
            } catch {
              return false;
            }
          });
          if (!hasRecent) continue;

          watchDirs.push(projectDir);
          console.log(
            `[Pixel Agents] Watching: ${path.basename(projectDir)} (${files.length} sessions)`,
          );
        } catch {
          /* skip inaccessible dirs */
        }
      }
    } catch {
      console.log('[Pixel Agents] No projects directory found at', projectsRoot);
    }

    if (watchDirs.length > 0) {
      console.log(`[Pixel Agents] Scanning ${watchDirs.length} project directories`);
      ensureProjectScan(
        watchDirs,
        this.knownJsonlFiles,
        this.projectScanTimer,
        this.activeAgentId,
        this.nextAgentId,
        this.agents,
        this.fileWatchers,
        this.pollingTimers,
        this.waitingTimers,
        this.permissionTimers,
        this.sink ?? undefined,
        () => doPersistAgents(this.agents),
      );
    }
  }

  private setupMenu(): void {
    ApplicationMenu.setApplicationMenu([
      {
        submenu: [
          { label: 'About Pixel Agents', action: 'about' },
          { type: 'separator' },
          { label: 'Quit', role: 'quit', accelerator: 'q' },
        ],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
      {
        label: 'View',
        submenu: [{ role: 'toggleFullScreen' }],
      },
    ]);
  }

  dispose(): void {
    this.layoutWatcher?.dispose();
    this.layoutWatcher = null;
    for (const id of [...this.agents.keys()]) {
      removeAgent(
        id,
        this.agents,
        this.fileWatchers,
        this.pollingTimers,
        this.waitingTimers,
        this.permissionTimers,
        this.jsonlPollTimers,
        () => doPersistAgents(this.agents),
      );
    }
    if (this.projectScanTimer.current) {
      clearInterval(this.projectScanTimer.current);
      this.projectScanTimer.current = null;
    }
  }
}
