/**
 * JSON file-based persistence — replaces VS Code's workspaceState and globalState.
 * All data lives under ~/.pixel-agents/
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { LAYOUT_FILE_DIR } from './constants.js';

const storeDir = path.join(os.homedir(), LAYOUT_FILE_DIR);

function ensureDir(): void {
  if (!fs.existsSync(storeDir)) {
    fs.mkdirSync(storeDir, { recursive: true });
  }
}

function filePath(name: string): string {
  return path.join(storeDir, name);
}

export function readJson<T>(fileName: string, fallback: T): T {
  try {
    const fp = filePath(fileName);
    if (!fs.existsSync(fp)) return fallback;
    const raw = fs.readFileSync(fp, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(fileName: string, data: unknown): void {
  try {
    ensureDir();
    const fp = filePath(fileName);
    const tmpPath = fp + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, fp);
  } catch (err) {
    console.error(`[Persistence] Failed to write ${fileName}:`, err);
  }
}

/** Simple key-value settings store backed by settings.json */
export class SettingsStore {
  private data: Record<string, unknown>;
  private fileName: string;

  constructor(fileName = 'settings.json') {
    this.fileName = fileName;
    this.data = readJson<Record<string, unknown>>(fileName, {});
  }

  get<T>(key: string, fallback: T): T {
    return key in this.data ? (this.data[key] as T) : fallback;
  }

  set(key: string, value: unknown): void {
    this.data[key] = value;
    writeJson(this.fileName, this.data);
  }

  delete(key: string): void {
    delete this.data[key];
    writeJson(this.fileName, this.data);
  }
}
