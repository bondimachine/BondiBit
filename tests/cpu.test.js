// Runs the same memory image on the CPU written in Spade (simulated by Icarus Verilog) and on
// the emulator, and compares every memory access of every instruction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Machine, BUTTONS, FRAME } from '../emu/machine.js';
import { buildGame } from '../emu/build.js';
import { STATE } from './player.js';

const root = join(import.meta.dirname, '..');
const missing = ['swim --version', 'iverilog -V'].filter(c => spawnSync(c, { shell: true }).status !== 0);
const skip = missing.length ? `needs ${missing.map(c => c.split(' ')[0]).join(' and ')}` : false;

const dir = mkdtempSync(join(tmpdir(), 'bondibit-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const simulator = join(dir, 'cpu.vvp');
if (!skip) {
  execFileSync('swim', ['build'], { cwd: root, stdio: 'pipe' });
  execFileSync('iverilog', ['-g2012', '-o', simulator, join(root, 'build/spade.sv'), join(root, 'tests/subleq_tb.v')]);
}

const hex = n => n.toString(16).padStart(4, '0');

function compare(name, image, count, period, pressed = () => new Set()) {
  const file = ext => join(dir, `${name}.${ext}`);
  const frames = Array.from({ length: 4096 }, (_, i) => pressed(i));
  writeFileSync(file('hex'), Array.from(image, hex).join('\n'));
  writeFileSync(file('buttons'), frames.map(f => BUTTONS.reduce((v, b, i) => v | f.has(b) << i, 0).toString(16)).join('\n'));
  execFileSync('vvp', ['-n', simulator, `+image=${file('hex')}`, `+buttons=${file('buttons')}`,
    `+log=${file('log')}`, `+count=${count}`, `+period=${period}`]);
  const log = readFileSync(file('log'), 'latin1').split('\n');
  assert.equal(log.length, count + 1);

  const m = new Machine(image);
  let jumps = 0;
  for (let n = 0; n < count; n++) {
    if (n % period === 0) { m.mem[FRAME]++; m.setButtons(frames[n / period]); }
    const pc = m.pc, a = m.mem[pc], b = m.mem[(pc + 1) & 0xffff];
    const result = (m.mem[b] - m.mem[a]) & 0xffff;
    const expected = [pc, a, (pc + 1) & 0xffff, b, b, result, (pc + 2) & 0xffff].map(hex).join(' ');
    if (log[n] !== expected) assert.equal(log[n], expected, `instruction ${n}`);
    m.step();
    if (m.pc !== ((pc + 3) & 0xffff)) jumps++;
  }
  return { m, jumps };
}

for (const seed of [1, 2, 3]) {
  test(`random memory ${seed} runs exactly as in the emulator`, { skip }, () => {
    let x = seed * 0x9e3779b9 >>> 0;
    const random = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x >>> 16; };
    const { jumps } = compare(`random${seed}`, Uint16Array.from({ length: 65536 }, random), 50000, 1000);
    assert.ok(jumps > 100, `only ${jumps} jumps`);
  });
}

test('Bolts & Wine runs exactly as in the emulator', { skip }, t => {
  const game = buildGame();
  const pressed = f => new Set(f < 5 ? [] : f < 10 ? ['START'] : f % 40 < 20 ? ['RIGHT', 'A'] : ['LEFT', 'UP']);
  const { m } = compare('game', game.image, 600000, 5000, pressed);
  assert.equal(m.mem[game.symbols.get('state')], STATE.PLAY, 'the level is being played');
  t.diagnostic('600000 instructions compared');
});
