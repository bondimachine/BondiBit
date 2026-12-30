// Assembler. Every macro expands to SUBLEQ triples and nothing else. See README.md.

import { PROGRAM, DEVICES } from './machine.js';
import { TILES } from './video.js';

const Z = '%z', T = '%t', N = '%n'; // always-zero cell and two scratch cells

export function assemble(source, files = {}) {
  const image = new Uint16Array(0x10000);
  const used = new Uint8Array(0x10000);
  const symbols = new Map(), equs = new Map(), consts = new Map(), legend = new Map();
  const fixups = [];
  let pc = PROGRAM, line = 0, sub = null, unique = 0, instructions = 0;

  const fail = msg => { throw new SyntaxError(`line ${line}: ${msg}`); };
  const scoped = name => name.startsWith('@') ? `${sub ?? ''}${name}` : name;
  const define = (name, value) => {
    if (symbols.has(name) || equs.has(name)) fail(`${name} is already defined`);
    symbols.set(name, value);
  };
  const emit = expr => {
    if (pc > 0xffff) fail('out of memory');
    if (used[pc]) fail(`address 0x${pc.toString(16)} is already in use`);
    used[pc] = 1;
    if (typeof expr === 'number') image[pc] = expr;
    else fixups.push([pc, expr, line, sub]);
    pc++;
  };

  function evaluate(text, scope, depth = 0) {
    if (depth > 30) fail(`circular definition: ${text}`);
    const tokens = text.match(/0x[\da-f]+|\d+|'.'|[%@\w][%@\w.]*|[-+*()]|\S/gi) ?? [];
    let i = 0;
    const atom = () => {
      const t = tokens[i++];
      if (t === undefined) fail(`incomplete expression: ${text}`);
      if (t === '-') return -atom();
      if (t === '(') { const v = sum(); if (tokens[i++] !== ')') fail('missing )'); return v; }
      if (t[0] === "'" && t.length === 3) return t.charCodeAt(1);
      if (/^\d/.test(t)) return Number(t);
      const name = t.startsWith('@') ? `${scope ?? ''}${t}` : t;
      if (symbols.has(name)) return symbols.get(name);
      if (equs.has(name)) return evaluate(equs.get(name), scope, depth + 1);
      return fail(`unknown name: ${t}`);
    };
    const product = () => { let v = atom(); while (tokens[i] === '*') { i++; v *= atom(); } return v; };
    const sum = () => {
      let v = product();
      while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product();
      return v;
    };
    const v = sum();
    if (i < tokens.length) fail(`unexpected ${tokens[i]} in: ${text}`);
    return v;
  }

  // Raw instruction. Omitting c means "carry on with the next instruction".
  const op = (a, b, c) => { instructions++; emit(a); emit(b); emit(c ?? pc + 1); };
  const isConst = x => x.startsWith('#');
  const negated = x => `#-(${x.slice(1)})`;
  const plus = (x, n) => `#(${x.slice(1)})+${n}`;
  const temp = () => `%L${unique++}`;
  const label = name => define(name, pc);

  const clr = b => op(b, b);
  const jmp = to => op(Z, Z, to);
  const add = (a, b) => {
    if (isConst(a)) return op(negated(a), b);
    op(a, Z); op(Z, b); op(Z, Z);
  };
  const mov = (a, b) => { clr(b); if (a !== '#0') add(a, b); };
  const jle = (a, b, to) => { mov(a, T); op(b, T, to); };          // a <= b
  const jlt = (a, b, to) => {                                      // a < b
    if (isConst(a)) return jle(plus(a, 1), b, to);
    if (isConst(b)) return jle(a, plus(b, -1), to);
    mov(a, T); op(b, T); op('#-1', T, to);
  };
  // Leaves a - b in a cell and jumps to `to` when it is <= 0.
  const compare = (a, b, to) => {
    if (b === undefined) { op(Z, a, to); return a; }
    mov(a, T); op(b, T, to); return T;
  };

  const twoOrThree = f => (...x) => x.length === 2 ? f(x[0], undefined, x[1]) : f(...x);
  const macros = {
    SUBLEQ: [2, 3, op],
    CLR: [1, 1, clr],
    MOV: [2, 2, mov],
    NEG: [2, 2, (a, b) => { clr(b); op(a, b); }],                  // b = -a
    ADD: [2, 2, add],
    SUB: [2, 2, (a, b) => op(a, b)],
    JMP: [1, 1, jmp],
    JLE: [2, 3, twoOrThree((a, b, to) => { b === undefined ? op(Z, a, to) : jle(a, b, to); })],
    JGE: [2, 3, twoOrThree((a, b, to) => {
      if (b !== undefined) return jle(b, a, to);
      clr(N); op(a, N, to);
    })],
    JLT: [2, 3, twoOrThree((a, b, to) => {
      if (b !== undefined) return jlt(a, b, to);
      const skip = temp(); clr(N); op(a, N, skip); jmp(to); label(skip);
    })],
    JGT: [2, 3, twoOrThree((a, b, to) => {
      if (b !== undefined) return jlt(b, a, to);
      const skip = temp(); op(Z, a, skip); jmp(to); label(skip);
    })],
    JEQ: [2, 3, twoOrThree((a, b, to) => {
      const low = temp(), skip = temp();
      const d = compare(a, b, low); jmp(skip);
      label(low); clr(N); op(d, N, to); label(skip);
    })],
    JNE: [2, 3, twoOrThree((a, b, to) => {
      const low = temp(), skip = temp();
      const d = compare(a, b, low); jmp(to);
      label(low); clr(N); op(d, N, skip); jmp(to); label(skip);
    })],
    // dst = mem[pointer], by writing the address into the instruction that reads it
    LOAD: [2, 2, (pointer, dst) => {
      const at = temp();
      mov(pointer, at); clr(dst);
      label(at); op(0, Z); op(Z, dst); op(Z, Z);
    }],
    // mem[pointer] = src
    STORE: [2, 2, (src, pointer) => {
      const x = temp(), w = temp();
      for (const operand of [x, `${x}+1`, `${w}+1`]) mov(pointer, operand);
      label(x); op(0, 0);
      if (isConst(src)) { label(w); op(negated(src), 0); return; }
      op(src, Z); label(w); op(Z, 0); op(Z, Z);
    }],
    CALL: [1, 1, name => {
      const back = temp();
      mov(`#${back}`, `${name}.ret`); jmp(name); label(back);
    }],
    RET: [0, 0, () => { if (!sub) fail('RET outside .sub'); jmp(`${sub}.exit`); }],
  };

  const unquote = s => /^".*"$/.test(s) ? s.slice(1, -1) : fail(`expected "text", got ${s}`);
  const now = expr => evaluate(expr, sub);
  const directives = {
    '.equ': args => {
      const [, name, expr] = args.match(/^(\w+)\s+(.+)$/) ?? fail('expected .equ NAME value');
      if (symbols.has(name) || equs.has(name)) fail(`${name} is already defined`);
      equs.set(name, expr);
    },
    '.org': args => { pc = now(args); },
    '.word': args => args.split(',').forEach(x => emit(x.trim())),
    '.fill': args => { const [n, v] = args.split(',').map(x => now(x)); for (let i = 0; i < n; i++) emit(v & 0xffff); },
    '.text': args => { for (const ch of unquote(args)) emit(ch.charCodeAt(0)); emit(0); },
    '.legend': args => {
      const [, ch, expr] = args.match(/^'(.)'\s+(.+)$/) ?? fail("expected .legend 'c' value");
      legend.set(ch, expr);
    },
    '.cells': args => { for (const ch of unquote(args)) emit(legend.get(ch) ?? fail(`no .legend for ${ch}`)); },
    '.sub': args => { sub = args; label(sub); },
    '.endsub': () => {
      if (!sub) fail('.endsub without .sub');
      label(`${sub}.exit`); op(Z, Z, 0); define(`${sub}.ret`, pc - 1); sub = null;
    },
    '.graphics': args => {
      const text = files[unquote(args)] ?? fail(`missing file ${args}`);
      for (const { name, tile, rows, sprite } of parseGraphics(text)) {
        if (name) define(name, tile);
        pc = TILES + (sprite ? 2048 : 0) + tile * 8;
        rows.forEach(emit);
      }
    },
  };

  source.split('\n').forEach((raw, i) => {
    line = i + 1;
    let s = raw.replace(/;(?=(?:[^"]*"[^"]*")*[^"]*$).*/, '').trim();
    for (let m; (m = s.match(/^(@?\w+):\s*/)); s = s.slice(m[0].length)) label(scoped(m[1]));
    if (!s) return;
    const [, name, args] = s.match(/^(\S+)\s*(.*)$/);
    if (directives[name]) return directives[name](args);
    const macro = macros[name.toUpperCase()] ?? fail(`unknown instruction: ${name}`);
    const operands = args ? args.split(',').map(x => x.trim()) : [];
    if (operands.length < macro[0] || operands.length > macro[1]) fail(`wrong number of operands for ${name}`);
    macro[2](...operands);
  });

  // Fill in operands; each distinct #constant gets one cell after the program.
  pc = Math.max(PROGRAM, used.subarray(0, DEVICES).lastIndexOf(1) + 1);
  for (const cell of [Z, T, N]) { define(cell, pc); emit(0); }
  for (const [at, expr, from, scope] of fixups.slice()) {
    line = from;
    if (!expr.startsWith('#')) { image[at] = evaluate(expr, scope); continue; }
    const value = evaluate(expr.slice(1), scope) & 0xffff;
    if (!consts.has(value)) { consts.set(value, pc); emit(value); }
    image[at] = consts.get(value);
  }
  if (pc > DEVICES) fail('program runs into the devices');

  // The parts of memory in use, joining those with small gaps between them
  const blocks = [];
  for (let at = used.indexOf(1), end; at >= 0; at = used.indexOf(1, end)) {
    end = at + 1;
    for (let i = end; i < used.length && i < end + 32; i++) if (used[i]) end = i + 1;
    blocks.push({ at, words: image.slice(at, end) });
  }
  return { image, blocks, symbols, instructions, end: pc, size: pc - PROGRAM };
}

// Graphics file:  "bg NAME" or "sprite NAME" followed by rows of pixels: one 8x8 tile, or any
// multiple of 16x16, where each 16x16 cell becomes four consecutive tiles (top-left,
// top-right, bottom-left, bottom-right).
// Pixels are . 1 2 3.  "glyph X c0 c1 c2 c3 c4" is a 5x7 letter, one hex byte per column,
// stored at the background tile matching its ASCII code.
export function parseGraphics(text) {
  const tiles = [], next = { bg: 128, sprite: 1 };
  const lines = text.split('\n').map(l => l.trim());
  const pack = pixels => [...pixels].reduce((w, p) => w * 4 + '.123'.indexOf(p), 0);
  for (let i = 0; i < lines.length; i++) {
    const [kind, name, ...bytes] = lines[i].split(/\s+/);
    if (!kind || kind.startsWith(';')) continue;
    if (kind === 'glyph') {
      const cols = bytes.map(h => parseInt(h, 16));
      const rows = Array.from({ length: 8 }, (_, y) => pack('.' + cols.map(c => c >> y & 1 ? '3' : '.').join('') + '..'));
      tiles.push({ tile: name.charCodeAt(0), rows });
      continue;
    }
    if (kind !== 'bg' && kind !== 'sprite') throw new SyntaxError(`graphics line ${i + 1}: ${lines[i]}`);
    const art = [];
    while (/^[.123]+$/.test(lines[i + 1 + art.length] ?? '')) art.push(lines[i + 1 + art.length]);
    const width = art[0]?.length ?? 0, height = art.length;
    // Tiles are grouped into 16x16 cells so that each cell's four tiles are consecutive.
    const cell = width === 8 && height === 8 ? 8 : 16;
    if (!width || width % cell || height % cell || art.some(r => r.length !== width))
      throw new SyntaxError(`graphics: ${name} must be 8x8, or a multiple of 16x16 pixels of . 1 2 3`);
    let first = true;
    for (let cy = 0; cy < height; cy += cell) for (let cx = 0; cx < width; cx += cell)
      for (let y = cy; y < cy + cell; y += 8) for (let x = cx; x < cx + cell; x += 8) {
        tiles.push({ name: first ? name : null, tile: next[kind]++, sprite: kind === 'sprite',
          rows: art.slice(y, y + 8).map(row => pack(row.slice(x, x + 8))) });
        first = false;
      }
    i += height;
  }
  return tiles;
}
