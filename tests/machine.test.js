import test from 'node:test';
import assert from 'node:assert/strict';
import { Machine } from '../emu/machine.js';

test('an instruction that overwrites its own c jumps to the new value', () => {
  const image = new Uint16Array(65536);
  image.set([10, 2, 5]); image[10] = 15;
  const m = new Machine(image);
  m.step();
  assert.equal(m.mem[2], 0xfff6);
  assert.equal(m.pc, 0xfff6);
});
