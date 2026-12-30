// Runs every chip and memory of the computer, with their delays, against the emulator: the CPU,
// the memories it picks, and a whole frame of the video.
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { boardVerilog } from './board.js';
import { WAVES, HC_IS_ENOUGH } from '../docs/netlist.js';
import { assemble } from '../emu/asm.js';
import { buildRom } from '../emu/rom.js';
import { Machine, HIDDEN, FRAME, CYCLES } from '../emu/machine.js';
import { render, WIDTH, HEIGHT, LINE_CYCLES, LINES } from '../emu/video.js';

const skip = spawnSync('iverilog', ['-V']).error ? 'needs iverilog' : false;
const run = promisify(execFile);
const source = note => `
  MOV #0x4321, 0xC000
  ADD #0x1111, 0xC000
  MOV 0xC000, x
  MOV x, 0xC000+17*64+5
  CLR 0xC000+18*64+5
  ADD fixed, y
  CLR fixed
  ADD fixed, y
  ADD 0xC001, y
  MOV 0xFF00, buttons
  MOV 0xFF01, buttons+1
  MOV 0xFFFF, buttons+2
  MOV y, 0xC000+239*64+63
  SUBLEQ tone, hush
  JMP 0xC000+100*64
  back: SUBLEQ #1, n, end
  JMP 0xC000+100*64
  end: JMP end
  x: .word 9
  y: .word 7
  n: .word 3
  buttons: .word 5, 5, 5
  .rom
  fixed: .word 0x1234, 0x0101
  tone: .word -(${note}*256+77)
  hush: .word 0`;

// The registers whose data moved too close to the clock, with the most ns that were missing
function tooClose(output) {
  const worst = {};
  for (const [, kind, at, ns] of output.matchAll(/^(EARLY|LATE) tb\.u\.(\S+) (\S+)$/gm)) worst[`${kind} ${at}`] = Math.max(worst[`${kind} ${at}`] ?? 0, Number(ns));
  return worst;
}

// stretch: how much slower than their column of tests/timing.js the chips are. half: half a period of MASTER, in ns.
async function simulate({ stretch = 1, half = 23.28, rom, ram, chips, seed = 0, note = 20 }) {
  const dir = mkdtempSync(join(tmpdir(), 'bondibit-board-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  let s = 99;
  const random = () => (s = s * 16807 % 2147483647) >> 7 & 0xffff;
  const program = assemble(source(note)), image = Uint16Array.from({ length: 0x10000 }, random);
  image.set(buildRom(program));
  // Code in the picture: the first instruction jumps back or not, and the second one always does
  const back = program.symbols.get('back'), buttons = program.symbols.get('buttons');
  image.set([program.symbols.get('fixed') + 1, 0xc000 + 7, back, 0xc000 + 8, 0xc000 + 8, back], 0xc000 + 100 * 64);
  image[0xc000 + 7] = 0x0202;
  for (const [name, from] of [['rom', 0], ['ram', 0x8000]])
    writeFileSync(join(dir, `${name}.hex`), Array.from(image.slice(from, from + 0x8000), w => `${(w & 255).toString(16)} ${(w >> 8).toString(16)}`).join('\n'));
  writeFileSync(join(dir, 'board.v'), boardVerilog({ rom, ram, chips }));

  const m = new Machine(image), end = program.symbols.get('end');
  m.nextFrame(new Set(['A', 'RIGHT']));
  let count = 0;
  for (; m.pc !== end; count++) m.step();

  await run('iverilog', ['-g2012', `-DF=${stretch}`, `-DSEED=${seed}`, '-o', join(dir, 'sim'), join(import.meta.dirname, 'chips.v'),
    join(dir, 'board.v'), join(import.meta.dirname, 'board_tb.v')]);
  const { stdout } = await run('vvp', ['-n', 'sim', `+stop=${end}`, `+half=${half}`, `+limit=${count * CYCLES + 200}`], { cwd: dir, maxBuffer: 1 << 28 });

  const log = readFileSync(join(dir, 'log.txt'), 'utf8').trim().split('\n');
  assert.ok(Math.abs(log[0] - count * CYCLES) <= 1, `${log[0]} cycles, not ${count * CYCLES}`);
  const bytes = readFileSync(join(dir, 'ram.out'), 'utf8').replace(/\/\/.*/g, '').trim().split(/\s+/).map(b => parseInt(b, 16));
  for (let at = 0x8000, i = 0; at < HIDDEN; at++, i += 2) {
    const word = bytes[i] | bytes[i + 1] << 8;
    if (at >= buttons && at < buttons + 3) assert.equal(word | FRAME, 0x4141 | FRAME, 'A and RIGHT');   // FRAME may be the other one
    else if (word !== m.mem[at]) assert.equal(word, m.mem[at], `word ${at.toString(16)}`);
  }
  const pixels = log.slice(1, 1 + LINE_CYCLES * LINES);
  // The recording starts just before the last two pixels come out
  const clocks = pixels.filter(p => p[3] === '0').map(p => parseInt(p[0], 16));
  const early = pixels.findIndex(p => p[3] === '1');
  const picture = [...clocks.slice(early), ...clocks.slice(0, early)];
  const expected = render(m.mem);
  assert.equal(picture.length, WIDTH * HEIGHT);
  const wrong = picture.findIndex((c, i) => c !== expected[i]);
  assert.equal(wrong, -1, `pixel ${wrong % WIDTH} of line ${Math.floor(wrong / WIDTH)}`);
  assert.equal(log[1 + LINE_CYCLES * LINES], '1', 'FRAME switches once per frame');
  assert.equal(m.note, note);
  const flips = Number(log[2 + LINE_CYCLES * LINES]), wanted = note ? 3 * LINES / (note + 1) : 0;
  assert.ok(Math.abs(flips - wanted) <= 1, `SOUND changes ${flips} times in a frame, not ${wanted}`);
  return { pixels, waves: log.slice(-8), close: tooClose(stdout) };
}

const parts = (fast, hc) => ref => (HC_IS_ENOUGH.includes(ref) ? hc : fast);
const widths = (line, k) => line.map(p => p[k]).join('').split('1').filter(Boolean).map(r => r.length);

describe('the board', { skip, concurrency: true }, () => {
  test('runs with the chosen parts at their slowest and a 55 ns ROM', async t => {
    const { pixels, waves, close } = await simulate({ rom: 55, chips: parts('fast', 'slow') });
    assert.deepEqual(close, {}, 'the data always comes in time');
    const lines = Array.from({ length: LINES }, (_, i) => pixels.slice(i * LINE_CYCLES, (i + 1) * LINE_CYCLES));
    const sync = lines.map(l => l.filter(p => p[1] === '0').length);
    assert.deepEqual([...new Set(sync.slice(5))], [24], 'one 4.5 us pulse in each line');
    assert.equal(sync.filter(n => n > 200).length >= 3, true, 'and a long one per frame');
    assert.deepEqual(widths(lines[100], 2), [16], 'burst of over 10 waves');
    WAVES.forEach((w, i) => {
      if (typeof w === 'string') return assert.equal(waves[i], w === 'VCC' ? '1' : '0', `color ${i}`);
      const error = ((waves[i] - w) % 12 + 18) % 12 - 6;
      assert.ok(Math.abs(error) < 1, `color ${i}: ${waves[i]}, not ${w}`);
    });
    t.diagnostic(`waves ${waves.join(' ')}`);
  });
  test('runs from any state of its flip-flops, with some parts at their fastest and the others at their slowest', async () => {
    const { close } = await simulate({ seed: 3, note: 0, chips: parts('quickFast', 'slow') });
    assert.deepEqual(close, {});
  });
  test('runs at half speed with typical 74HC and a 70 ns ROM', () => simulate({ half: 46.56, rom: 70 }));
});
