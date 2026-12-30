import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble } from '../emu/asm.js';
import { Machine, PAD, FRAME, PROGRAM } from '../emu/machine.js';
import { buildRom } from '../emu/rom.js';

// Runs until the program reaches `end`, then lets the test look at variables by name.
function run(source, limit = 100000) {
  const program = assemble(source + '\nend: JMP end'), { symbols } = program;
  const m = new Machine(buildRom(program));
  for (let n = 0; m.pc !== symbols.get('end'); n++) {
    assert.ok(n < limit, 'program did not finish');
    m.step();
  }
  return name => (m.mem[symbols.get(name)] << 16) >> 16;
}
const vars = (o) => 'JMP start\n' + Object.entries(o).map(([k, v]) => `${k}: .word ${v}`).join('\n') + '\nstart:\n';

test('raw SUBLEQ adds two numbers', () => {
  const v = run(vars({ a: 30, b: 12, z: 0 }) + 'SUBLEQ a, z\nSUBLEQ z, b\nSUBLEQ z, z');
  assert.equal(v('b'), 42);
});

test('MOV, NEG, ADD, SUB and CLR', () => {
  const v = run(vars({ a: 7, b: 99, c: 5, d: 5, e: 5, f: 1, g: 3 }) + `
    MOV a, b
    NEG a, c
    ADD a, d
    SUB a, e
    CLR f
    ADD g, g
    ADD #-10, a
    MOV #1000+2*3, g2
    JMP end
    g2: .word 0`);
  assert.deepEqual('abcdefg'.split('').map(v), [-3, 7, -7, 12, -2, 0, 6]);
  assert.equal(v('g2'), 1006);
});

test('arithmetic wraps at 16 bits', () => {
  assert.equal(run(vars({ a: 32767 }) + 'ADD #1, a')('a'), -32768);
});

const relations = {
  JLE: (a, b) => a <= b, JLT: (a, b) => a < b, JGE: (a, b) => a >= b,
  JGT: (a, b) => a > b, JEQ: (a, b) => a === b, JNE: (a, b) => a !== b,
};
for (const [name, holds] of Object.entries(relations)) {
  test(`${name} with variables, constants and zero`, () => {
    const taken = (operands, a, b) => {
      const v = run(vars({ a, b, hit: 0 }) + `${name} ${operands}, yes\nJMP end\nyes: MOV #1, hit`);
      assert.deepEqual([v('a'), v('b')], [a, b], 'operands must be preserved');
      return v('hit') === 1;
    };
    for (const a of [-300, -1, 0, 1, 5, 300]) {
      assert.equal(taken('a', a, 0), holds(a, 0), `${a} against zero`);
      for (const b of [-300, -1, 0, 1, 5, 300]) {
        assert.equal(taken('a, b', a, b), holds(a, b), `${a}, ${b}`);
        assert.equal(taken(`a, #${b}`, a, b), holds(a, b), `${a}, #${b}`);
        assert.equal(taken(`#${a}, b`, a, b), holds(a, b), `#${a}, ${b}`);
      }
    }
  });
}

test('LOAD and STORE follow pointers, repeatedly', () => {
  const v = run(vars({ i: 0, src: 'from', dst: 'to', x: 0 }) + `
    loop: LOAD src, x
    STORE x, dst
    ADD #1, src
    ADD #1, dst
    ADD #1, i
    JLT i, #3, loop
    STORE #-9, dst
    JMP end
    from: .word 10, -20, 30
    to: .word 1, 1
    to2: .word 1
    to3: .word 1`);
  assert.deepEqual([v('to'), v('to2'), v('to3')], [10, 30, -9]);
});

test('CALL and RET return to each caller', () => {
  const v = run(vars({ n: 1 }) + `
    CALL twice
    CALL twice
    CALL twice
    JMP end
    .sub twice
      ADD n, n
      JLT n, #100, @done
      CLR n
      RET
    @done:
    .endsub`);
  assert.equal(v('n'), 8);
});

test('mistakes are reported with their line', () => {
  assert.throws(() => assemble('CLR x\nFOO x'), /line 2: unknown instruction/);
  assert.throws(() => assemble('\nCLR nowhere'), /line 2: unknown name: nowhere/);
  assert.throws(() => assemble('a: CLR a\na: CLR a'), /line 2: a is already defined/);
  assert.throws(() => assemble('MOV a'), /wrong number of operands/);
});

test('the frame number and buttons cannot be overwritten', () => {
  const { image } = assemble(`CLR ${FRAME}\nCLR ${PAD}\nend: JMP end`);
  const m = new Machine(image, PROGRAM + 6);
  m.pc = PROGRAM;
  m.runFrame(new Set(['A', 'RIGHT']));
  assert.equal(m.mem[FRAME], 0x0101);
  assert.deepEqual([...m.mem.slice(PAD, PAD + 8)], [0x0101, 0, 0x0101, 0, 0, 0, 0, 0x0101]);
  assert.equal(m.count, 2);
});

test('a frame ends when its time is over', () => {
  const m = new Machine(assemble('loop: JMP loop').image);
  m.pc = PROGRAM;
  m.runFrame();
  assert.equal(m.count, Math.ceil(342 * 262 / 54));
  assert.ok(m.overran);
});

test('.rom keeps data in the ROM, and refuses code', () => {
  const { image, data, blocks, symbols } = assemble('a: .word 1\n.rom\nb: .word 2, c\n.ram\nc: .word 3\n.rom\nd: .word 4');
  assert.deepEqual(['a', 'b', 'c', 'd'].map(n => symbols.get(n)), [PROGRAM, 3, PROGRAM + 1, 5]);
  assert.deepEqual([...data.slice(3)], [2, PROGRAM + 1, 4]);
  assert.ok(blocks.every(b => b.at >= PROGRAM));
  assert.equal(image[5], 4);
  assert.throws(() => assemble('.rom\nCLR 5'), /line 2: code must be in RAM/);
});
