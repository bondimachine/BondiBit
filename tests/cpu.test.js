// Runs the same memory image on the CPU written in Spade (simulated by Icarus Verilog) and on
// the emulator, and compares every memory access of every instruction. The CPU has an 8-bit
// memory, with the low byte of each word first.
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Machine, BUTTONS } from '../emu/machine.js';
import { assemble } from '../emu/asm.js';
import { buildRom } from '../emu/rom.js';
import { Player, STATE } from './player.js';

const root = join(import.meta.dirname, '..');
const missing = ['swim --version', 'iverilog -V'].filter(c => spawnSync(c, { shell: true }).status !== 0);
const skip = missing.length ? `needs ${missing.map(c => c.split(' ')[0]).join(' and ')}` : false;

const dir = mkdtempSync(join(tmpdir(), 'bondibit-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const simulator = join(dir, 'cpu.vvp');
if (!skip) {
  execFileSync('swim', ['build'], { cwd: root, stdio: 'pipe' });
  execFileSync('iverilog', ['-g2012', '-o', simulator, join(root, 'build/spade.sv'),
    join(root, 'src/async_register.v'), join(root, 'tests/subleq_tb.v')]);
}

const hex = n => n.toString(16).padStart(4, '0');

async function compare(name, image, count, period, pressed = () => new Set()) {
  const file = ext => join(dir, `${name}.${ext}`);
  const frames = Array.from({ length: 4096 }, (_, i) => pressed(i));
  writeFileSync(file('hex'), Array.from(image, w => `${(w & 0xff).toString(16)}\n${(w >> 8).toString(16)}`).join('\n'));
  writeFileSync(file('buttons'), frames.map(f => BUTTONS.reduce((v, b, i) => v | f.has(b) << i, 0).toString(16)).join('\n'));
  await promisify(execFile)('vvp', ['-n', simulator, `+image=${file('hex')}`, `+buttons=${file('buttons')}`,
    `+log=${file('log')}`, `+count=${count}`, `+period=${period}`]);
  const log = readFileSync(file('log'), 'latin1').split('\n');
  assert.equal(log.length, count + 1);

  const m = new Machine(image);
  let jumps = 0;
  for (let n = 0; n < count; n++) {
    if (n % period === 0) m.nextFrame(frames[n / period]);
    const { pc, mem } = m, a = mem[pc], b = mem[(pc + 1) & 0xffff];
    const result = (mem[b] - mem[a]) & 0xffff;
    const expected = [pc, a, (pc + 1) & 0xffff, b, b, result, (pc + 2) & 0xffff].map(hex).join(' ');
    if (log[n] !== expected) assert.equal(log[n], expected, `instruction ${n}`);
    m.step();
    if (m.pc !== ((pc + 3) & 0xffff)) jumps++;
  }
  return { m, jumps };
}

describe('the CPU', { skip, concurrency: true }, () => {
  for (const seed of [1, 2, 3]) {
    test(`random memory ${seed} runs exactly as in the emulator`, async () => {
      let x = seed * 0x9e3779b9 >>> 0;
      const random = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x >>> 16; };
      const { jumps } = await compare(`random${seed}`, Uint16Array.from({ length: 0x10000 }, random), 15000, 1000);
      assert.ok(jumps > 100, `only ${jumps} jumps`);
    });
  }

  test('the boot ROM copies a program to RAM full of garbage, and runs it', async () => {
    const program = assemble(`
      JMP go
      from: .word 5, -6, 0x8000
      x: .word 0
      go: ADD from, x
      ADD from+1, x
      ADD fixed+1, x
      end: JMP end
      .rom
      fixed: .word 100, 200
      .ram
      .org 0x9100
      .word 11, 0, 22`);
    const image = Uint16Array.from({ length: 0x10000 }, (_, i) => i * 40503);
    image.set(buildRom(program));
    const { m } = await compare('boot', image, 1000, 5000);
    assert.equal(m.pc, program.symbols.get('end'));
    assert.equal(m.mem[program.symbols.get('x')], 199);
    assert.deepEqual([...m.mem.slice(0x9100, 0x9103)], [11, 0, 22]);
  });

  // Starts at three moments of level 1, as this CPU is slow to simulate
  const play = f => (f % 8 < 5 ? ['RIGHT', 'A'] : ['LEFT', 'UP']);
  for (const frames of [0, 60, 120]) {
    test(`Bolts & Wine plays exactly as in the emulator from frame ${frames}`, async () => {
      const p = new Player();
      p.start();
      for (let f = 0; f < frames; f += 2) p.step(...play(f));
      assert.equal(p.state, STATE.PLAY);
      const image = p.m.mem.slice();
      const place = mem => ['wine_x', 'wine_y'].map(n => mem[p.address(n)]), before = place(image);
      image.set([0, 0, p.address('next')]); // in the ROM: go straight to the main loop
      const { m } = await compare(`game${frames}`, image, 20000, 2500, f => new Set(play(f)));
      assert.equal(m.mem[p.address('state')], STATE.PLAY);
      assert.notDeepEqual(place(m.mem), before, 'Wine moved');
    });
  }
});
