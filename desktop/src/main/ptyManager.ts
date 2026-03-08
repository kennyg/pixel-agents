/**
 * PTY manager — spawns and manages pseudo-terminal processes.
 * Uses Bun's native PTY support (terminal option in Bun.spawn).
 */
import type { TerminalHandle } from './types.js';

export interface PtyInstance {
  handle: TerminalHandle;
}

export function spawnPty(
  command: string,
  args: string[],
  cwd: string,
  onData: (data: string) => void,
  onExit: (code: number) => void,
): PtyInstance {
  let alive = true;
  const decoder = new TextDecoder();

  const proc = Bun.spawn([command, ...args], {
    cwd,
    env: { ...process.env, TERM: 'xterm-256color', CLAUDECODE: undefined },
    terminal: {
      cols: 80,
      rows: 24,
      data(_terminal: unknown, data: Buffer) {
        onData(decoder.decode(data, { stream: true }));
      },
      exit(_terminal: unknown, exitCode: number) {
        alive = false;
        onExit(exitCode ?? 0);
      },
    },
  });

  const handle: TerminalHandle = {
    name: `PTY ${proc.pid}`,
    write(data: string) {
      if (alive && proc.terminal) {
        proc.terminal.write(data);
      }
    },
    resize(cols: number, rows: number) {
      if (alive && proc.terminal) {
        proc.terminal.resize(cols, rows);
      }
    },
    kill() {
      if (alive) {
        alive = false;
        proc.kill();
        proc.terminal?.close();
      }
    },
    isAlive() {
      return alive;
    },
  };

  return { handle };
}
