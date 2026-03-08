/**
 * Platform bridge abstraction.
 * Both VS Code webview and Electrobun desktop implement this interface.
 * All host communication flows through postMessage/onMessage.
 */
export interface PlatformBridge {
  /** Send a message to the host (extension or desktop main process). */
  postMessage(msg: unknown): void;

  /**
   * Register a listener for messages from the host.
   * Returns an unsubscribe function.
   */
  onMessage(handler: (msg: unknown) => void): () => void;

  /** Notify the host that the webview is ready to receive messages. */
  notifyReady(): void;
}

let bridge: PlatformBridge | null = null;

export function setBridge(b: PlatformBridge): void {
  bridge = b;
}

export function getBridge(): PlatformBridge {
  if (!bridge) {
    throw new Error('PlatformBridge not initialized. Call setBridge() before using.');
  }
  return bridge;
}
