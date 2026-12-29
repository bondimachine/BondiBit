import test from 'node:test';
import assert from 'node:assert/strict';
import { render, TILES, MAP, SPRITES, PALETTES, WIDTH } from '../emu/video.js';

function blank() {
  const mem = new Uint16Array(65536);
  for (let i = 0; i < 64; i++) mem[SPRITES + i * 4] = 240;         // off screen
  for (let i = 0; i < 32; i++) mem[PALETTES + i] = i;
  for (let r = 0; r < 8; r++) mem[TILES + 8 + r] = 0b0001101100000000;          // bg tile 1: 0 1 2 3 0...
  for (let r = 0; r < 8; r++) mem[TILES + 2048 + 8 + r] = 0b0001101100000000;   // sprite tile 1
  return mem;
}
const sprite = (mem, i, ...words) => words.forEach((w, k) => { mem[SPRITES + i * 4 + k] = w; });
const row = (out, y, x, n) => [...out.slice(y * WIDTH + x, y * WIDTH + x + n)];

test('background tiles use their own palette and the shared backdrop', () => {
  const mem = blank();
  mem[MAP + 33] = 1 + 256 * 2;
  assert.deepEqual(row(render(mem), 8, 8, 5), [0, 9, 10, 11, 0]);
});

test('sprite color 0 is transparent and sprites cover the background', () => {
  const mem = blank();
  mem.fill(1, MAP, MAP + 960);
  sprite(mem, 0, 16, 1, 1 + 256, 0);
  assert.deepEqual(row(render(mem), 16, 0, 5), [0, 1, 21, 22, 23]);
});

test('sprites flip and are clipped at both edges', () => {
  const mem = blank();
  sprite(mem, 0, 0, 100, 1, 1);
  sprite(mem, 1, 20, -2 & 0xffff, 1, 0);
  sprite(mem, 2, 40, 254, 1, 0);
  const out = render(mem);
  assert.deepEqual(row(out, 0, 100, 8), [0, 0, 0, 0, 19, 18, 17, 0]);
  assert.deepEqual(row(out, 20, 0, 3), [18, 19, 0]);
  assert.deepEqual(row(out, 40, 254, 2), [0, 17]);
  assert.equal(out[41 * WIDTH], 0);
});

test('only the first 8 sprites on a line are drawn', () => {
  const mem = blank();
  for (let i = 0; i < 10; i++) sprite(mem, i, 50, i * 10, 1, 0);
  const out = render(mem);
  assert.equal(out[50 * WIDTH + 71], 17);
  assert.equal(out[50 * WIDTH + 81], 0);
});

test('lower-numbered sprites are in front', () => {
  const mem = blank();
  sprite(mem, 0, 50, 10, 1, 0);
  sprite(mem, 1, 50, 10, 1 + 256, 0);
  assert.equal(render(mem)[50 * WIDTH + 11], 17);
});
