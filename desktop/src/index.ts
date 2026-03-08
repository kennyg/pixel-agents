/**
 * Electrobun main process entry point.
 */
import { PixelAgentsApp } from './main/app.js';

// Accept optional CWD argument (e.g., from opening a folder)
// Default: user's home directory. Pass a path to watch a specific project.
const cwd = process.env.PIXEL_AGENTS_CWD || process.argv[2] || require('os').homedir();
console.log(`[Pixel Agents] CWD: ${cwd}`);
const app = new PixelAgentsApp(cwd);

app.start().catch((err) => {
  console.error('[Pixel Agents] Failed to start:', err);
  process.exit(1);
});
