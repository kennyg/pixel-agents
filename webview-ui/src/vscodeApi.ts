import { getBridge } from './platformBridge.js';

/**
 * Backward-compatible API object used throughout the webview.
 * Delegates to whichever PlatformBridge was initialized at startup.
 */
export const vscode = {
  postMessage(msg: unknown): void {
    getBridge().postMessage(msg);
  },
};
