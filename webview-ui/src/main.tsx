import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
import { setBridge } from './platformBridge.js';

// Auto-detect environment and initialize the appropriate bridge
// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (typeof (globalThis as any).acquireVsCodeApi === 'function') {
  // VS Code webview
  const { createVscodeBridge } = await import('./bridges/vscodeBridge.js');
  setBridge(createVscodeBridge());
} else {
  // Electrobun desktop
  const { createElectrobunBridge } = await import('./bridges/electrobunBridge.js');
  setBridge(createElectrobunBridge());
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
