/**
 * Desktop entry point — uses Electrobun bridge instead of VS Code bridge.
 * This file is used when building the webview for the desktop app.
 */
import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.tsx';
import { createElectrobunBridge } from './bridges/electrobunBridge.js';
import { setBridge } from './platformBridge.js';

// Initialize Electrobun platform bridge before rendering
setBridge(createElectrobunBridge());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
