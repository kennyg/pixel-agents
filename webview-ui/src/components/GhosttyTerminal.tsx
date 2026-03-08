/**
 * Terminal component backed by ghostty-web (Ghostty's VT100 parser compiled to WASM).
 * Handles ANSI escape codes, colors, cursor, scrollback, and selection.
 * Communicates with the host via ptyInput/ptyOutput/ptyResize messages.
 */
import { FitAddon, init, Terminal } from 'ghostty-web';
import { useEffect, useRef } from 'react';

import { getBridge } from '../platformBridge.js';

interface GhosttyTerminalProps {
  agentId: number;
  isActive: boolean;
}

const TERMINAL_FONT_FAMILY = "'SF Mono', 'Menlo', 'Monaco', 'Courier New', monospace";

// Cache the WASM init promise so it's only triggered once across all instances
const initPromise = init();

// Catppuccin Mocha theme — matches app background (#1e1e2e)
const THEME = {
  background: '#1e1e2e',
  foreground: '#cdd6f4',
  cursor: '#f5e0dc',
  cursorAccent: '#1e1e2e',
  selectionBackground: '#585b7066',
  selectionForeground: '#cdd6f4',
  black: '#45475a',
  red: '#f38ba8',
  green: '#a6e3a1',
  yellow: '#f9e2af',
  blue: '#89b4fa',
  magenta: '#f5c2e7',
  cyan: '#94e2d5',
  white: '#bac2de',
  brightBlack: '#585b70',
  brightRed: '#f38ba8',
  brightGreen: '#a6e3a1',
  brightYellow: '#f9e2af',
  brightBlue: '#89b4fa',
  brightMagenta: '#f5c2e7',
  brightCyan: '#94e2d5',
  brightWhite: '#a6adc8',
};

export function GhosttyTerminal({ agentId, isActive }: GhosttyTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  // Create terminal once on mount
  useEffect(() => {
    if (!containerRef.current) return;

    let disposed = false;
    const container = containerRef.current;

    const setup = async () => {
      await initPromise;
      if (disposed) return;

      const term = new Terminal({
        theme: THEME,
        fontFamily: TERMINAL_FONT_FAMILY,
        fontSize: 13,
        cursorBlink: true,
        scrollback: 10000,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(container);

      termRef.current = term;
      fitAddonRef.current = fitAddon;

      // Initial fit (deferred to let the container lay out)
      requestAnimationFrame(() => {
        try {
          fitAddon.fit();
        } catch {
          // Container may not be visible yet
        }
      });

      // Send keystrokes to host
      const bridge = getBridge();
      const onDataDisposable = term.onData((data) => {
        bridge.postMessage({ type: 'ptyInput', agentId, data });
      });

      // Receive PTY output from host
      const unsubscribe = bridge.onMessage((msg: unknown) => {
        const typed = msg as Record<string, unknown>;
        if (typed.type === 'ptyOutput' && typed.agentId === agentId) {
          term.write(typed.data as string);
        }
      });

      // Auto-resize with ResizeObserver
      const observer = new ResizeObserver(() => {
        try {
          fitAddon.fit();
          const dims = fitAddon.proposeDimensions();
          if (dims) {
            bridge.postMessage({
              type: 'ptyResize',
              agentId,
              cols: dims.cols,
              rows: dims.rows,
            });
          }
        } catch {
          // Ignore errors when container is hidden
        }
      });
      observer.observe(container);

      cleanupRef.current = () => {
        observer.disconnect();
        onDataDisposable.dispose();
        unsubscribe();
        term.dispose();
        termRef.current = null;
        fitAddonRef.current = null;
      };
    };

    setup().catch(console.error);

    return () => {
      disposed = true;
      cleanupRef.current?.();
    };
  }, [agentId]);

  // Focus terminal when it becomes the active tab
  useEffect(() => {
    if (isActive && termRef.current) {
      termRef.current.focus();
      // Re-fit in case the container resized while hidden
      try {
        fitAddonRef.current?.fit();
      } catch {
        // Ignore
      }
    }
  }, [isActive]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        outline: 'none',
        fontFamily: TERMINAL_FONT_FAMILY,
      }}
    />
  );
}
