/**
 * Electrobun desktop implementation of PlatformBridge.
 * Uses the bridge object exposed on window by the Electrobun view entrypoint
 * (desktop/src/views/mainview/index.ts).
 */
import type { PlatformBridge } from '../platformBridge.js';

interface WindowBridge {
  send(msgType: string, params: Record<string, unknown>): void;
  request(msgType: string, params: Record<string, unknown>): Promise<unknown>;
  onMessage(handler: (msg: unknown) => void): () => void;
}

export function createElectrobunBridge(): PlatformBridge {
   
  const bridge = (window as any).__pixelAgentsBridge as WindowBridge | undefined;
  if (!bridge) {
    throw new Error('Electrobun bridge not found on window. Ensure the view script loaded first.');
  }

  return {
    postMessage(msg: unknown): void {
      const typed = msg as Record<string, unknown>;
      const msgType = typed.type as string;

      switch (msgType) {
        case 'webviewReady':
          bridge.send('webviewReady', {});
          break;
        case 'openClaude':
          bridge.send('openClaude', { folderPath: typed.folderPath as string | undefined });
          break;
        case 'focusAgent':
          bridge.send('focusAgent', { id: typed.id as number });
          break;
        case 'closeAgent':
          bridge.send('closeAgent', { id: typed.id as number });
          break;
        case 'saveAgentSeats':
          bridge.send('saveAgentSeats', { seats: typed.seats as Record<string, unknown> });
          break;
        case 'saveLayout':
          bridge.send('saveLayout', { layout: typed.layout as Record<string, unknown> });
          break;
        case 'setSoundEnabled':
          bridge.send('setSoundEnabled', { enabled: typed.enabled as boolean });
          break;
        case 'openSessionsFolder':
          bridge.send('openSessionsFolder', {});
          break;
        case 'exportLayout':
          bridge.request('exportLayout', {});
          break;
        case 'importLayout':
          bridge.request('importLayout', {});
          break;
        case 'ptyInput':
          bridge.send('ptyInput', { agentId: typed.agentId as number, data: typed.data as string });
          break;
        case 'ptyResize':
          bridge.send('ptyResize', {
            agentId: typed.agentId as number,
            cols: typed.cols as number,
            rows: typed.rows as number,
          });
          break;
        default:
          console.warn(`[ElectrobunBridge] Unhandled message type: ${msgType}`);
      }
    },

    onMessage(handler: (msg: unknown) => void): () => void {
      return bridge.onMessage(handler);
    },

    notifyReady(): void {
      bridge.send('webviewReady', {});
    },
  };
}
