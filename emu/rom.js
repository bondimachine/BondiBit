// Builds the boot ROM: what makes a program run on a machine whose RAM starts with garbage.
//
// SUBLEQ has no pointers, so a loop over a table must rewrite its own instructions, which is
// impossible in ROM. The ROM therefore holds straight code that writes a copying loop into RAM,
// one word at a time. For each block of the program it then fills in the loop's addresses and
// jumps to it, and the loop comes back to the ROM when it is done.
//
// What never changes stays in the ROM, where the program reads it: `data`, which starts right
// after a jump over it. The blocks go to RAM, and are stored negated: subtracting a word from
// zero leaves the right value.
//
import { PROGRAM, ROM_SIZE } from './machine.js';

const LOOP = 0xbf00;                       // the end of the RAM
const CLEAR = LOOP, MOVE = LOOP + 3, COUNT = LOOP + 18, LEFT = LOOP + 24;

export function buildRom({ data, blocks }) {
  if (blocks.some(({ at, words }) => at < LEFT + 1 && at + words.length > LOOP))
    throw new RangeError('the program runs into the boot loop');
  const rom = [0, 0, data.length, ...data.subarray(3)];   // word 0 minus itself is 0: jump
  const fixups = [];                       // constants go after the code, then the blocks
  const op = (a, b, c = rom.length + 3) => { rom.push(a, b, c); };
  const constant = value => ({ value: value & 0xffff });
  const set = (cell, value) => { op(cell, cell); op(constant(-value), cell); };

  const loop = [
    CLEAR, null, CLEAR + 3,                // clear the destination
    null, null, MOVE + 3,                  // subtract the source from it
    constant(-1), CLEAR, LOOP + 9,         // advance the four addresses
    constant(-1), CLEAR + 1, LOOP + 12,
    constant(-1), MOVE, LOOP + 15,
    constant(-1), MOVE + 1, COUNT,
    constant(1), LEFT, null,               // count, and leave after the last word
    constant(0), constant(0), LOOP,
  ];
  const setLater = (cell, ref) => { op(cell, cell); op({ negated: ref }, cell); };
  loop.forEach((word, i) => {
    if (word === null || i === 0) return;  // set for each block
    if (typeof word === 'object') setLater(LOOP + i, word); else set(LOOP + i, word);
  });

  for (const block of blocks) {
    for (const cell of [CLEAR, CLEAR + 1, MOVE + 1]) set(cell, block.at);
    setLater(MOVE, { block });
    set(LEFT, block.words.length);
    const back = { value: 0 };             // the address after the jump, known below
    op(COUNT + 2, COUNT + 2); op(back, COUNT + 2);
    op(constant(0), constant(0), LOOP);
    back.value = -rom.length & 0xffff;
  }
  op(constant(0), constant(0), PROGRAM);

  // Resolve the references: constants share cells, and blocks follow
  const cells = new Map(), places = new Map();
  const size = rom.length;
  const cellOf = value => {
    if (!cells.has(value)) { cells.set(value, rom.length); rom.push(value); }
    return cells.get(value);
  };
  const code = rom.slice(0, size);
  for (const w of code) {                  // first the constants whose value is known
    if (typeof w === 'object' && 'value' in w) cellOf(w.value);
    if (w.negated && 'value' in w.negated) cellOf(-cellOf(w.negated.value) & 0xffff);
  }
  // ... leaving room for one pointer to each block
  const pointers = new Map(blocks.map(block => [block, rom.push(0) - 1]));
  for (const block of blocks) {
    places.set(block, rom.length);
    rom[pointers.get(block)] = -rom.length & 0xffff;
    for (const word of block.words) rom.push(-word & 0xffff);
  }
  code.forEach((w, i) => {
    if (typeof w !== 'object') return;
    if ('value' in w) rom[i] = cells.get(w.value);
    else if (w.negated.block) rom[i] = pointers.get(w.negated.block);
    else rom[i] = cells.get(-cells.get(w.negated.value) & 0xffff);
  });
  if (rom.length > ROM_SIZE) throw new RangeError(`the ROM needs ${rom.length} words of ${ROM_SIZE}`);
  return Uint16Array.from(rom);
}
