/**
 * Typed RPC schema for Electrobun IPC between main process and webview.
 *
 * Design: a single `toWebview` message channel carries the same { type, ...payload }
 * envelope used by the VS Code extension. This means zero changes to the webview
 * message handler (useExtensionMessages.ts handles 25+ message types).
 *
 * Webview→main uses individual request/message types matching the postMessage types
 * the webview already sends (openClaude, focusAgent, closeAgent, etc.).
 */
import type { RPCSchema } from 'electrobun';

export type PixelAgentsRPC = {
  /** Functions/messages implemented in the Bun main process, callable from webview */
  bun: RPCSchema<{
    requests: {
      /** Export layout: returns file path or null if cancelled */
      exportLayout: {
        params: Record<string, never>;
        response: { path: string | null };
      };
      /** Import layout: returns the imported layout or null if cancelled */
      importLayout: {
        params: Record<string, never>;
        response: { layout: Record<string, unknown> | null; error?: string };
      };
    };
    messages: {
      /** Webview is ready to receive data */
      webviewReady: Record<string, never>;
      /** Launch a new Claude agent */
      openClaude: { folderPath?: string };
      /** Focus a specific agent's terminal */
      focusAgent: { id: number };
      /** Close/kill a specific agent */
      closeAgent: { id: number };
      /** Save agent seat assignments */
      saveAgentSeats: {
        seats: Record<number, { palette: number; hueShift: number; seatId: string | null }>;
      };
      /** Save layout to file */
      saveLayout: { layout: Record<string, unknown> };
      /** Toggle sound notifications */
      setSoundEnabled: { enabled: boolean };
      /** Open the sessions folder in Finder/Explorer */
      openSessionsFolder: Record<string, never>;
      /** Terminal input from Ghostty-web */
      ptyInput: { agentId: number; data: string };
      /** Terminal resize from Ghostty-web */
      ptyResize: { agentId: number; cols: number; rows: number };
    };
  }>;
  /** Functions/messages implemented in webview, callable from Bun main process */
  webview: RPCSchema<{
    requests: Record<string, never>;
    messages: {
      /** Generic message envelope — carries all message types to the webview */
      toWebview: { msg: Record<string, unknown> };
      /** PTY output data for terminal display */
      ptyOutput: { agentId: number; data: string };
    };
  }>;
};
