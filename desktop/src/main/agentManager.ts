/**
 * Agent lifecycle management — spawn, remove, restore, persist.
 * Ported from src/agentManager.ts — vscode.Terminal → TerminalHandle + PTY.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { AGENTS_FILE_NAME, JSONL_POLL_INTERVAL_MS, TERMINAL_NAME_PREFIX } from './constants.js';
import { ensureProjectScan, readNewLines, startFileWatching } from './fileWatcher.js';
import { loadLayout } from './layoutPersistence.js';
import { readJson, writeJson } from './persistence.js';
import { spawnPty } from './ptyManager.js';
import { cancelPermissionTimer, cancelWaitingTimer } from './timerManager.js';
import type { AgentState, MessageSink, PersistedAgent } from './types.js';

export function getProjectDirPath(cwd: string): string | null {
  const dirName = cwd.replace(/[^a-zA-Z0-9-]/g, '-');
  return path.join(os.homedir(), '.claude', 'projects', dirName);
}

export async function launchNewAgent(
  cwd: string,
  nextAgentIdRef: { current: number },
  nextTerminalIndexRef: { current: number },
  agents: Map<number, AgentState>,
  activeAgentIdRef: { current: number | null },
  knownJsonlFiles: Set<string>,
  fileWatchers: Map<number, fs.FSWatcher>,
  pollingTimers: Map<number, ReturnType<typeof setInterval>>,
  waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
  permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
  jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
  projectScanTimerRef: { current: ReturnType<typeof setInterval> | null },
  sink: MessageSink | undefined,
  persistAgentsFn: () => void,
  onPtyData: (agentId: number, data: string) => void,
  onPtyExit: (agentId: number) => void,
): Promise<void> {
  const sessionId = crypto.randomUUID();
  const idx = nextTerminalIndexRef.current++;
  const terminalName = `${TERMINAL_NAME_PREFIX} #${idx}`;

  const projectDir = getProjectDirPath(cwd);
  if (!projectDir) {
    console.log('[Pixel Agents] No project dir, cannot track agent');
    return;
  }

  const expectedFile = path.join(projectDir, `${sessionId}.jsonl`);
  knownJsonlFiles.add(expectedFile);

  const id = nextAgentIdRef.current++;

  const ptyInstance = spawnPty(
    'claude',
    ['--session-id', sessionId],
    cwd,
    (data) => onPtyData(id, data),
    (_code) => onPtyExit(id),
  );

  ptyInstance.handle.name = terminalName;

  const agent: AgentState = {
    id,
    terminalRef: ptyInstance.handle,
    projectDir,
    jsonlFile: expectedFile,
    fileOffset: 0,
    lineBuffer: '',
    activeToolIds: new Set(),
    activeToolStatuses: new Map(),
    activeToolNames: new Map(),
    activeSubagentToolIds: new Map(),
    activeSubagentToolNames: new Map(),
    isWaiting: false,
    permissionSent: false,
    hadToolsInTurn: false,
  };

  agents.set(id, agent);
  activeAgentIdRef.current = id;
  persistAgentsFn();
  console.log(`[Pixel Agents] Agent ${id}: created (${terminalName})`);
  sink?.postMessage({ type: 'agentCreated', id });

  ensureProjectScan(
    [projectDir],
    knownJsonlFiles,
    projectScanTimerRef,
    activeAgentIdRef,
    nextAgentIdRef,
    agents,
    fileWatchers,
    pollingTimers,
    waitingTimers,
    permissionTimers,
    sink,
    persistAgentsFn,
  );

  // Poll for JSONL file to appear
  const pollTimer = setInterval(() => {
    try {
      if (fs.existsSync(agent.jsonlFile)) {
        console.log(`[Pixel Agents] Agent ${id}: found JSONL file`);
        clearInterval(pollTimer);
        jsonlPollTimers.delete(id);
        startFileWatching(
          id,
          agent.jsonlFile,
          agents,
          fileWatchers,
          pollingTimers,
          waitingTimers,
          permissionTimers,
          sink,
        );
        readNewLines(id, agents, waitingTimers, permissionTimers, sink);
      }
    } catch {
      /* file may not exist yet */
    }
  }, JSONL_POLL_INTERVAL_MS);
  jsonlPollTimers.set(id, pollTimer);
}

export function removeAgent(
  agentId: number,
  agents: Map<number, AgentState>,
  fileWatchers: Map<number, fs.FSWatcher>,
  pollingTimers: Map<number, ReturnType<typeof setInterval>>,
  waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
  permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
  jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
  persistAgentsFn: () => void,
): void {
  const agent = agents.get(agentId);
  if (!agent) return;

  // Kill PTY if still alive
  if (agent.terminalRef.isAlive()) {
    agent.terminalRef.kill();
  }

  const jpTimer = jsonlPollTimers.get(agentId);
  if (jpTimer) clearInterval(jpTimer);
  jsonlPollTimers.delete(agentId);

  fileWatchers.get(agentId)?.close();
  fileWatchers.delete(agentId);
  const pt = pollingTimers.get(agentId);
  if (pt) clearInterval(pt);
  pollingTimers.delete(agentId);
  try {
    fs.unwatchFile(agent.jsonlFile);
  } catch {
    /* ignore */
  }

  cancelWaitingTimer(agentId, waitingTimers);
  cancelPermissionTimer(agentId, permissionTimers);
  agents.delete(agentId);
  persistAgentsFn();
}

export function persistAgents(agents: Map<number, AgentState>): void {
  const persisted: PersistedAgent[] = [];
  for (const agent of agents.values()) {
    persisted.push({
      id: agent.id,
      terminalName: agent.terminalRef.name,
      jsonlFile: agent.jsonlFile,
      projectDir: agent.projectDir,
      folderName: agent.folderName,
    });
  }
  writeJson(AGENTS_FILE_NAME, persisted);
}

export function sendExistingAgents(
  agents: Map<number, AgentState>,
  agentSeats: Record<string, { palette?: number; seatId?: string }>,
  sink: MessageSink | undefined,
): void {
  if (!sink) return;
  const agentIds: number[] = [];
  for (const id of agents.keys()) agentIds.push(id);
  agentIds.sort((a, b) => a - b);

  const folderNames: Record<number, string> = {};
  for (const [id, agent] of agents) {
    if (agent.folderName) folderNames[id] = agent.folderName;
  }

  sink.postMessage({
    type: 'existingAgents',
    agents: agentIds,
    agentMeta: agentSeats,
    folderNames,
  });

  // Re-send current statuses
  for (const [agentId, agent] of agents) {
    for (const [toolId, status] of agent.activeToolStatuses) {
      sink.postMessage({ type: 'agentToolStart', id: agentId, toolId, status });
    }
    if (agent.isWaiting) {
      sink.postMessage({ type: 'agentStatus', id: agentId, status: 'waiting' });
    }
  }
}

export function sendLayout(
  sink: MessageSink | undefined,
  defaultLayout?: Record<string, unknown> | null,
): void {
  if (!sink) return;
  const layout = loadLayout(defaultLayout);
  sink.postMessage({ type: 'layoutLoaded', layout });
}

/** Load persisted agents from disk (for restore on startup) */
export function loadPersistedAgents(): PersistedAgent[] {
  return readJson<PersistedAgent[]>(AGENTS_FILE_NAME, []);
}
