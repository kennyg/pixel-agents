/**
 * VS Code webview implementation of PlatformBridge.
 * Wraps acquireVsCodeApi() and window message events.
 */
import type { PlatformBridge } from '../platformBridge.js';

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void };

export function createVscodeBridge(): PlatformBridge {
  const api = acquireVsCodeApi();

  return {
    postMessage(msg: unknown): void {
      api.postMessage(msg);
    },

    onMessage(handler: (msg: unknown) => void): () => void {
      const listener = (e: MessageEvent) => handler(e.data);
      window.addEventListener('message', listener);
      return () => window.removeEventListener('message', listener);
    },

    notifyReady(): void {
      api.postMessage({ type: 'webviewReady' });
    },
  };
}
