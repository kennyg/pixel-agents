/**
 * Desktop webview entry point — bundled by Electrobun's bundler.
 * Sets up the Electrobun RPC bridge and exposes it on window
 * so the Vite-bundled React app can use it.
 */
import Electrobun, { Electroview } from 'electrobun/view';

// Message handlers registered by the React app
const handlers: Array<(msg: unknown) => void> = [];

// Define RPC handlers for incoming messages from the main process
const rpc = Electroview.defineRPC({
  handlers: {
    requests: {},
    messages: {
      toWebview: ({ msg }: { msg: Record<string, unknown> }) => {
        for (const handler of handlers) {
          handler(msg);
        }
      },
      ptyOutput: (data: { agentId: number; data: string }) => {
        for (const handler of handlers) {
          handler({ type: 'ptyOutput', agentId: data.agentId, data: data.data });
        }
      },
    },
  },
});

// Create the Electroview instance (registers the RPC channel)
void new Electrobun.Electroview({ rpc });

// Expose bridge API on window for the Vite-bundled React app
(window as any).__pixelAgentsBridge = {
  send(msgType: string, params: Record<string, unknown>) {
    // Fire-and-forget messages
    const sendFn = (rpc as any).send?.[msgType];
    if (sendFn) {
      sendFn(params);
    } else {
      console.warn(`[ElectrobunBridge] No send handler for: ${msgType}`);
    }
  },
  request(msgType: string, params: Record<string, unknown>): Promise<unknown> {
    const reqFn = (rpc as any).request?.[msgType];
    if (reqFn) {
      return reqFn(params);
    }
    console.warn(`[ElectrobunBridge] No request handler for: ${msgType}`);
    return Promise.resolve(null);
  },
  onMessage(handler: (msg: unknown) => void): () => void {
    handlers.push(handler);
    return () => {
      const idx = handlers.indexOf(handler);
      if (idx >= 0) handlers.splice(idx, 1);
    };
  },
};

console.log('[Pixel Agents Desktop] Bridge initialized');
