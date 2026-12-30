// Runs programs on the list of connections the schematic is drawn from, pin by pin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGES, CHIPS, VIDEO, MEMORIES, MIXER, AUDIO, READERS, part, VIDEO_INPUTS, INPUTS, OUTPUTS, DATA } from '../docs/netlist.js';
import { Machine, ROM_SIZE, HIDDEN } from '../emu/machine.js';
import { assemble } from '../emu/asm.js';
import { buildRom } from '../emu/rom.js';

const GATES = { nand: (a, b) => !(a && b), nor: (a, b) => !(a || b), or: (a, b) => a || b, xor: (a, b) => a !== b, not: a => !a };
const bits = v => [1, 2, 4, 8].map(b => (v & b) > 0);
const number = list => list.reduce((v, b, i) => v | b << i, 0);

// Combinational chips and the outputs of the others: (inputs, state) => outputs. undefined: off
const OUT = {
  '74HC74': (i, q) => [q[0], !q[0], q[1], !q[1]],
  '74HC139': i => [0, 3].flatMap(h => [0, 1, 2, 3].map(n => i[h] || number(i.slice(h + 1, h + 3)) !== n)),
  '74HC151': i => { const y = !i[11] && i[number(i.slice(8, 11))]; return [y, !y]; },
  '74HC153': i => [0, 1].map(h => !i[10 + h] && i[h * 4 + number(i.slice(8, 10))]),
  '74HC161': (i, q) => [...bits(q), q === 15 && i[4]],
  '74HC283': i => { const s = number([i[0], i[2], i[4], i[6]]) + number([i[1], i[3], i[5], i[7]]) + i[8]; return [...bits(s), s > 15]; },
  '74HC574': (i, q) => (i[9] ? Array(8).fill(undefined) : q),
  '74HC595': (i, q) => [...(i[4] ? Array(8).fill(undefined) : q.held), q.shifted[7]],
};
const START = { '74HC74': () => [false, false], '74HC161': () => 5, '74HC574': () => Array(8).fill(true),
  '74HC595': () => ({ shifted: Array(8).fill(true), held: Array(8).fill(true) }) };
// (state, inputs, rose: whether each input went high) => new state
const EDGE = {
  '74HC74': (q, i, rose) => [0, 1].map(h => (rose[h * 4] ? i[h * 4 + 3] : q[h])),
  '74HC161': (q, i, rose) => (!rose[0] ? q : !i[2] ? number(i.slice(5, 9)) : i[3] && i[4] ? (q + 1) & 15 : q),
  '74HC574': (q, i, rose) => (rose[8] ? i.slice(0, 8) : q),
  '74HC595': (q, i, rose) => ({ shifted: rose[1] ? [i[0], ...q.shifted.slice(0, 7)] : q.shifted, held: rose[3] ? q.shifted : q.held }),
};
const FORCE = { // set and clear, which do not wait for the clock
  '74HC74': (q, i) => [0, 1].map(h => (!i[h * 4 + 2] ? false : !i[h * 4 + 1] ? true : q[h])),
  '74HC161': (q, i) => (i[1] ? q : 0),
  '74HC574': q => q,
  '74HC595': (q, i) => (i[2] ? q : { ...q, shifted: Array(8).fill(false) }),
};

class Board {
  constructor(image) {
    this.mem = Uint8Array.from({ length: 0x20000 }, (_, i) => image[i >> 1] >> (i & 1) * 8);
    this.nets = { VCC: true, GND: false, CLK: false, RST_N: false, R0_N: true, R1_N: true, BELOW_N: true };
    this.parts = CHIPS.flatMap(({ ref, type, nets }) => {
      const { gate, in: inputs } = PACKAGES[type];
      if (gate) return nets.map(u => ({ ref, out: i => [GATES[gate](...i)], from: u.slice(0, -1), to: u.slice(-1) }));
      return [{ ref, type, out: OUT[type], from: nets.slice(0, inputs.length), to: nets.slice(inputs.length), state: START[type]?.() }];
    });
    this.settle();
  }
  read(part) { return part.from.map(n => !!this.nets[n]); }
  word(names) { return number(names.map(n => !!this.nets[n])); }
  address() { return this.word(OUTPUTS.slice(0, 17)); }
  propagate() {
    for (let pass = 0; ; pass++) {
      assert.ok(pass < 60, 'the circuit does not settle');
      const next = { VCC: true, GND: false, CLK: this.nets.CLK, RST_N: this.nets.RST_N, R0_N: true, R1_N: true, BELOW_N: true,
        RAM_WE_N: this.nets.CLK || !this.nets.WRITE };   // a gate of the video does it, with its steps
      const drive = (net, value, ref) => {
        if (net === null || value === undefined) return;
        if (net in next && next[net] !== value) this.clash = `${net} is driven twice, also by ${ref}`;
        next[net] = value;
      };
      this.clash = null;
      for (const part of this.parts) {
        const i = this.read(part);
        if (part.state !== undefined) part.state = FORCE[part.type](part.state, i);
        part.out(i, part.state).forEach((v, k) => drive(part.to[k], v, part.ref));
      }
      if (!this.nets.WRITE) DATA.forEach((d, k) => drive(d, (this.mem[this.address()] >> k & 1) === 1, 'RAM'));
      const stable = Object.keys({ ...next, ...this.nets }).every(n => next[n] === this.nets[n]);
      this.nets = next;
      if (stable) break;
    }
    assert.equal(this.clash, null);
  }
  settle() {
    for (;;) {
      const before = this.parts.map(p => this.last?.get(p) ?? this.read(p)), we = this.nets.RAM_WE_N;
      this.propagate();
      const now = this.parts.map(p => this.read(p));
      let edges = false;
      if (this.nets.RST_N && we === false && this.nets.RAM_WE_N) {
        const at = this.address(), word = at >> 1;
        if (word >= ROM_SIZE && word < HIDDEN) this.mem[at] = this.word(DATA);
      }
      this.parts.forEach((p, k) => {
        if (p.state === undefined) return;
        const rose = now[k].map((v, n) => v && !before[k][n]);
        if (rose.some(Boolean)) { p.state = EDGE[p.type](p.state, now[k], rose); edges = true; }
      });
      this.last = new Map(this.parts.map((p, k) => [p, now[k]]));
      if (!edges) return;
    }
  }
  cycle() { for (const v of [true, false]) { this.nets.CLK = v; this.settle(); } }
  reset() { for (let i = 0; i < 3; i++) this.cycle(); this.nets.RST_N = true; this.settle(); }
}

function compare(image, count) {
  const board = new Board(image), m = new Machine(image);
  board.reset();
  for (let n = 0; n < count; n++) {
    assert.equal(board.address() >> 1, m.pc, `address of instruction ${n}`);
    const b = m.mem[(m.pc + 1) & 0xffff];
    m.step();
    for (let c = 0; c < 54; c++) board.cycle();
    const at = b * 2;
    assert.equal(board.mem[at] | board.mem[at + 1] << 8, m.mem[b], `result of instruction ${n}`);
  }
  return m;
}

test('every pin is listed once, and every net has one source', () => {
  const sources = new Map(['VCC', 'GND', 'RST_N', ...VIDEO_INPUTS].map(n => [n, 'outside'])), used = new Set(), buses = new Set();
  for (const { ref, type, nets } of [...CHIPS, ...VIDEO]) {
    const p = PACKAGES[type], both = p.both ?? [], out = p.out ?? [];
    const numbers = p.units ? p.units.flat() : [...p.in, ...both, ...out].map(x => x[1]);
    const all = [...numbers, ...(p.unused ?? []), p.pins / 2, p.pins];
    assert.deepEqual(all.sort((a, b) => a - b), Array.from({ length: p.pins }, (_, i) => i + 1), type);
    if (p.units) assert.deepEqual(nets.map(u => u.length), p.units.map(u => u.length), ref);
    else assert.equal(nets.length, p.in.length + both.length + out.length, ref);
    const inputs = p.units ? nets.flatMap(u => u.slice(0, -1)) : nets.slice(0, p.in.length);
    const outputs = p.units ? nets.map(u => u.at(-1)) : nets.slice(p.in.length + both.length);
    if (!p.units) nets.slice(p.in.length, p.in.length + both.length).forEach(n => buses.add(n));
    for (const n of inputs) { assert.ok(n, `${ref} has a floating input`); used.add(n); }
    for (const n of outputs.filter(Boolean)) {
      if (!/^[AD]\d+$/.test(n)) assert.ok(!sources.has(n), `${n} has two sources`);
      sources.set(n, ref);
    }
  }
  DATA.forEach(n => buses.add(n));
  for (const m of MEMORIES) [...m.address, ...Object.values(m.pins)].forEach(n => used.add(n));
  for (const [n] of MIXER) used.add(n);
  used.add(AUDIO.net);
  for (const n of [...used, ...OUTPUTS]) assert.ok(sources.has(n) || buses.has(n), `${n} has no source`);
  for (const n of sources.keys()) assert.ok(used.has(n) || buses.has(n), `${n} goes nowhere`);
});

test('the chips that read the memories are HCT, and the rest HC', () => {
  for (const { ref, type, nets } of [...CHIPS, ...VIDEO]) {
    const p = PACKAGES[type], reads = !p.units && nets.slice(0, p.in.length).includes('D0') && ref !== 'U41';
    assert.equal(part(ref, type).startsWith('74HCT'), reads, ref);
    assert.equal(READERS.includes(ref), reads, ref);
  }
});

test('the schematic runs random memory as the emulator does', () => {
  let x = 0x9e3779b9;
  const random = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x >>> 16; };
  compare(Uint16Array.from({ length: 0x10000 }, random), 400);
});

test('the schematic boots a program and runs it', () => {
  const program = assemble('JMP go\nx: .word 7\ngo: SUB #9, x\nJLT x, #0, end\nCLR x\nend: JMP end');
  const image = new Uint16Array(0x10000).fill(0xa5a5);
  image.set(buildRom(program));
  const m = compare(image, 500);
  assert.equal(m.pc, program.symbols.get('end'));
  assert.equal(m.mem[program.symbols.get('x')], 0xfffe);
});
