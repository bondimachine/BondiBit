import test from 'node:test';
import assert from 'node:assert/strict';
import { Machine, PROGRAM, FRAME } from '../emu/machine.js';

test('an instruction that overwrites its own c jumps to the new value', () => {
  const image = new Uint16Array(65536);
  image.set([10, PROGRAM + 2, 5], PROGRAM); image[10] = 15;
  const m = new Machine(image);
  m.pc = PROGRAM;
  m.step();
  assert.equal(m.mem[PROGRAM + 2], 0xfff6);
  assert.equal(m.pc, 0xfff6);
});

test('the ROM cannot be written', () => {
  const m = new Machine([4, 5, 9, 0, 1, 7]);
  m.step();
  assert.equal(m.mem[5], 7);
  assert.equal(m.pc, 3, 'the result still decides the jump');
});

test('a frame runs the same instructions as single steps', () => {
  let x = 0x9e3779b9;
  const random = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x >>> 16; };
  const a = new Machine(Uint16Array.from({ length: 65536 }, random)), b = new Machine(a.mem);
  for (let frame = 0; frame < 40; frame++) {
    a.runFrame();
    b.nextFrame(new Set());
    for (let i = 0; i < a.count; i++) b.step();
    assert.equal(a.pc, b.pc);
    assert.deepEqual(a.mem, b.mem);
  }
});
