/**
 * Desktop agent state — replaces vscode.Terminal with a generic TerminalHandle.
 */

export interface TerminalHandle {
  /** Unique name for this terminal (e.g., "Claude Code #1") */
  name: string;
  /** Write data to the PTY stdin */
  write(data: string): void;
  /** Resize the PTY */
  resize(cols: number, rows: number): void;
  /** Kill the PTY process */
  kill(): void;
  /** Whether the PTY process is alive */
  isAlive(): boolean;
}

export interface AgentState {
  id: number;
  terminalRef: TerminalHandle;
  projectDir: string;
  jsonlFile: string;
  fileOffset: number;
  lineBuffer: string;
  activeToolIds: Set<string>;
  activeToolStatuses: Map<string, string>;
  activeToolNames: Map<string, string>;
  activeSubagentToolIds: Map<string, Set<string>>;
  activeSubagentToolNames: Map<string, Map<string, string>>;
  isWaiting: boolean;
  permissionSent: boolean;
  hadToolsInTurn: boolean;
  folderName?: string;
}

export interface PersistedAgent {
  id: number;
  terminalName: string;
  jsonlFile: string;
  projectDir: string;
  folderName?: string;
}

/**
 * Message sink abstraction — anything that can receive messages.
 * Replaces vscode.Webview in ported modules.
 */
export interface MessageSink {
  postMessage(msg: unknown): void;
}
