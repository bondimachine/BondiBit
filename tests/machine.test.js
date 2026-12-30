import test from 'node:test';
import assert from 'node:assert/strict';
import { Machine, PROGRAM } from '../emu/machine.js';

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
