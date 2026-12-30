import test from 'node:test';
import assert from 'node:assert/strict';
import { render, SCREEN, WIDTH } from '../emu/video.js';
import { assemble, parseGraphics } from '../emu/asm.js';
import { Machine, PROGRAM } from '../emu/machine.js';

const row = (out, y, x, n) => [...out.slice(y * WIDTH + x, y * WIDTH + x + n)];

test('a word is 4 pixels, the leftmost in its lowest bits', () => {
  const mem = new Uint16Array(65536);
  mem[SCREEN + 2 * 64 + 1] = 0x4321;
  assert.deepEqual(row(render(mem), 2, 3, 6), [0, 1, 2, 3, 4, 0]);
});

test('sprites have versions 2 pixels to the right, and mirrored', () => {
  const art = ['12..............', ...new Array(15).fill('................')].join('\n');
  const picture = parseGraphics(`sprite S plum olive pink\n${art}`)
    .find(p => p.name === 'S');
  assert.equal(picture.words.length, 4 * 80);
  const line = version => picture.words.slice(version * 80, version * 80 + 5).map(w => -w & 0xffff);
  assert.deepEqual([0, 1, 2, 3].map(line), [
    [0x31, 0, 0, 0, 0], [0x3100, 0, 0, 0, 0], [0, 0, 0, 0x1300, 0], [0, 0, 0, 0, 0x13]]);
});

test('the CPU never waits for the video', () => {
  const count = at => {
    const image = new Uint16Array(65536);
    image.set([at, at, PROGRAM], PROGRAM);
    const m = new Machine(image); m.pc = PROGRAM;
    m.runFrame();
    return m.count;
  };
  assert.equal(count(0x9000), Math.ceil(342 * 262 / 54));
  assert.equal(count(SCREEN), count(0x9000));
});

test('the picture shows the memory as each line is drawn', () => {
  // Changes the first and last lines when the beam is about halfway
  const { image } = assemble(`
    wait: SUBLEQ #1, n, go
    JMP wait
    go: MOV #5, ${SCREEN}
    MOV #5, ${SCREEN + 239 * 64}
    end: JMP end
    n: .word 400`);
  const m = new Machine(image); m.pc = PROGRAM;
  const out = new Uint8Array(256 * 240);
  m.runFrame(new Set(), out);
  assert.deepEqual([out[0], out[239 * 256]], [0, 5]);
  m.runFrame(new Set(), out);
  assert.deepEqual([out[0], out[239 * 256]], [5, 5]);
});
