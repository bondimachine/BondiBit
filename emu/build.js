// Assembles a game from disk (Node only; the page fetches the same files).
import { readFileSync } from 'node:fs';
import { assemble } from './asm.js';
import { ROM_SIZE } from './machine.js';
import { buildRom } from './rom.js';

const read = name => readFileSync(new URL(`../programs/${name}`, import.meta.url), 'utf8');
// The programs, and the art of each
export const GAMES = { game: 'graphics.txt', glug: 'glug.txt', beetle: 'beetle.txt', frost: 'frost.txt' };
export const buildGame = (name = 'game') => {
  const program = assemble(read(`${name}.sq`), { [GAMES[name]]: read(GAMES[name]) });
  return { ...program, rom: buildRom(program) };
};

if (process.argv[1]?.endsWith('build.js')) {
  for (const name in GAMES) {
    const { size, instructions, rom } = buildGame(name);
    console.log(`${name}: ${instructions} instructions, ${size} words (${(size * 2 / 1024).toFixed(1)} KB) of code and variables; ROM ${rom.length} of ${ROM_SIZE} words`);
  }
}
