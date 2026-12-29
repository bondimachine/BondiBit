// Assembles the game from disk (Node only; the page fetches the same files).
import { readFileSync } from 'node:fs';
import { assemble } from './asm.js';

const read = name => readFileSync(new URL(`../programs/${name}`, import.meta.url), 'utf8');
export const buildGame = () => assemble(read('game.sq'), { 'graphics.txt': read('graphics.txt') });

if (process.argv[1]?.endsWith('build.js')) {
  const { size, instructions } = buildGame();
  console.log(`${instructions} instructions, ${size} words (${(size * 2 / 1024).toFixed(1)} KB) of code and variables`);
}
