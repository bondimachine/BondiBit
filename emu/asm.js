// Assembler. Every macro expands to SUBLEQ triples and nothing else. See README.md.

import { PROGRAM, ROM_SIZE } from './machine.js';
import { SCREEN, COLORS } from './video.js';

const ROM_DATA = 3;                // after the ROM's first jump, see rom.js
const Z = '%z', T = '%t', N = '%n'; // always-zero cell and two scratch cells

export function assemble(source, files = {}) {
  const image = new Uint16Array(0x10000);
  const used = new Uint8Array(0x10000);
  const symbols = new Map(), equs = new Map(), consts = new Map(), legend = new Map();
  const fixups = [];
  let pc = PROGRAM, other = ROM_DATA, inRom = false, line = 0, sub = null, unique = 0, instructions = 0;

  const fail = msg => { throw new SyntaxError(`line ${line}: ${msg}`); };
  const scoped = name => name.startsWith('@') ? `${sub ?? ''}${name}` : name;
  const define = (name, value) => {
    if (symbols.has(name) || equs.has(name)) fail(`${name} is already defined`);
    symbols.set(name, value);
  };
  // .rom and .ram switch between two places to write to, each carrying on where it was
  const section = rom => { if (rom !== inRom) { [pc, other] = [other, pc]; inRom = rom; } };
  const emit = expr => {
    if (inRom && pc >= ROM_SIZE) fail('the data does not fit in the ROM');
    if (pc > 0xffff) fail('out of memory');
    if (used[pc]) fail(`address 0x${pc.toString(16)} is already in use`);
    used[pc] = 1;
    if (typeof expr === 'number') image[pc] = expr;
    else fixups.push([pc, expr, line, sub]);
    pc++;
  };

  function evaluate(text, scope, depth = 0) {
    if (depth > 30) fail(`circular definition: ${text}`);
    const tokens = text.match(/0x[\da-f]+|\d+|'.'|[%@\w][%@\w.]*|[-+*/()]|\S/gi) ?? [];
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
    const product = () => { let v = atom(); while (tokens[i] === '*' || tokens[i] === '/') v = tokens[i++] === '*' ? v * atom() : Math.floor(v / atom()); return v; };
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
  const op = (a, b, c) => {
    if (inRom) fail('code must be in RAM, as it rewrites itself');
    instructions++; emit(a); emit(b); emit(c ?? pc + 1); };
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
    '.rom': () => section(true),
    '.ram': () => section(false),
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
      for (const { name, words } of parseGraphics(text)) { label(name); words.forEach(emit); }
    },
  };

  // .repeat a, b, c ... .endrepeat assembles its lines once per value, with ? replaced by it. Values
  // can also be like 0..63, or the name of a list. In a .repeat inside another one, ?? is its own value.
  const block = lines => {
    for (let i = 0; i < lines.length; i++) {
      const [at, raw] = lines[i], repeat = raw.match(/^\s*\.repeat\s+([^;]+)/);
      line = at;
      if (!repeat) { assembleLine(raw); continue; }
      const body = [];
      for (let depth = 1; ; body.push(lines[i])) {
        if (++i === lines.length) fail('.repeat without .endrepeat');
        if (/^\s*\.repeat\s/.test(lines[i][1])) depth++;
        if (/^\s*\.endrepeat/.test(lines[i][1]) && --depth === 0) break;
      }
      const list = repeat[1].trim(), values = (equs.get(list) ?? list).split(',').flatMap(v => {
        const [, from, to] = v.match(/^\s*(\d+)\.\.(\d+)\s*$/) ?? [];
        return to ? Array.from({ length: to - from + 1 }, (_, k) => Number(from) + k) : v.trim();
      });
      for (const v of values) block(body.map(([n, text]) => [n, text.replace(/\?+/g, q => (q.length > 1 ? q.slice(1) : v))]));
    }
  };
  block(source.split('\n').map((raw, i) => [i + 1, raw]));

  function assembleLine(raw) {
    let s = raw.replace(/;(?=(?:[^"]*"[^"]*")*[^"]*$).*/, '').trim();
    for (let m; (m = s.match(/^(@?\w+):\s*/)); s = s.slice(m[0].length)) label(scoped(m[1]));
    if (!s) return;
    const [, name, args] = s.match(/^(\S+)\s*(.*)$/);
    if (directives[name]) return directives[name](args);
    const macro = macros[name.toUpperCase()] ?? fail(`unknown instruction: ${name}`);
    const operands = args ? args.split(',').map(x => x.trim()) : [];
    if (operands.length < macro[0] || operands.length > macro[1]) fail(`wrong number of operands for ${name}`);
    macro[2](...operands);
  }

  section(false);
  const data = image.subarray(0, other);

  // Fill in operands; each distinct #constant gets one cell after the program.
  pc = Math.max(PROGRAM, used.subarray(0, SCREEN).lastIndexOf(1) + 1);
  for (const cell of [Z, T, N]) { define(cell, pc); emit(0); }
  for (const [at, expr, from, scope] of fixups.slice()) {
    line = from;
    if (!expr.startsWith('#')) { image[at] = evaluate(expr, scope); continue; }
    const value = evaluate(expr.slice(1), scope) & 0xffff;
    if (!consts.has(value)) { consts.set(value, pc); emit(value); }
    image[at] = consts.get(value);
  }
  if (pc > SCREEN) fail('program runs into the video');

  // The parts of RAM in use, joining those with small gaps between them
  const blocks = [];
  for (let at = used.indexOf(1, ROM_SIZE), end; at >= 0; at = used.indexOf(1, end)) {
    end = at + 1;
    for (let i = end; i < used.length && i < end + 32; i++) if (used[i]) end = i + 1;
    blocks.push({ at, words: image.slice(at, end) });
  }
  return { image, data, blocks, symbols, instructions, end: pc, size: pc - PROGRAM };
}

// Graphics file. Every picture becomes words of 4 pixels, line by line, stored negated because
// drawing is subtracting from zero. Pixels are . 1 2 3, and each picture names those 3 colors.
//   glyph X c0 c1 c2 c3 c4     a white 5x7 letter, one hex byte per column, as an 8x8 tile
//   tile NAME colors           8x8 pixels
//   cell NAME colors           any multiple of 16x16, stored one 16x16 cell after the other
//   cell NAME colors = OTHER   the same pixels as OTHER
//   sprite NAME colors         16x16, with the first and last 2 columns empty. Four versions, from its
//                              pixel 2: as is, 2 pixels to the right, and both again mirrored
//   still NAME colors          16x16: as is, and mirrored
// Returns [{ name, words }], with all the glyphs from the space to Z first, as GLYPHS. ERASERS goes at
// the end: all of them again, not negated, as subtracting one of those undoes the drawing.
export function parseGraphics(text) {
  const lines = text.split('\n').map(l => l.trim());
  const names = Object.keys(COLORS), pictures = [], arts = new Map();
  const glyphs = Array.from({ length: 59 }, () => new Array(16).fill(0));
  const fail = (i, why) => { throw new SyntaxError(`graphics line ${i + 1}: ${why}`); };
  const pack = pixels => {
    const words = [];
    for (let x = 0; x < pixels.length; x += 4)
      words.push(-(pixels[x] | pixels[x + 1] << 4 | pixels[x + 2] << 8 | pixels[x + 3] << 12) & 0xffff);
    return words;
  };
  for (let i = 0; i < lines.length; i++) {
    const at = i, [kind, name, ...rest] = lines[i].split(/\s+/);
    if (!kind || kind.startsWith(';')) continue;
    if (kind === 'glyph') {
      const cols = [0, ...rest.map(h => parseInt(h, 16)), 0, 0];
      glyphs[name.charCodeAt(0) - 32] = Array.from({ length: 8 }, (_, y) =>
        pack(cols.map(c => c >> y & 1 ? names.indexOf('white') : 0))).flat();
      continue;
    }
    const size = { tile: 8, cell: 16, sprite: 16, still: 16 }[kind] ?? fail(at, lines[at]);
    let art = [];
    if (rest[3] === '=') art = arts.get(rest[4]) ?? fail(at, `unknown picture ${rest[4]}`);
    else while (/^[.123]+$/.test(lines[i + 1] ?? '')) art.push(lines[++i]);
    arts.set(name, art);
    const colors = [0, ...rest.slice(0, 3).map(c => names.indexOf(c))];
    if (colors.length !== 4 || colors.includes(-1)) fail(at, `${name} needs 3 known colors`);
    const width = art[0]?.length ?? 0, height = art.length;
    if (!width || width % size || height % size || art.some(r => r.length !== width)
      || (kind !== 'cell' && (width !== size || height !== size))) fail(at, `${name} has a wrong size`);
    const rows = art.map(row => [...row].map(p => colors['.123'.indexOf(p)]));
    if (kind === 'sprite' && rows.some(row => row[0] || row[1] || row[14] || row[15])) fail(at, `${name} is over 12 pixels wide`);
    const words = [];
    if (kind === 'tile' || kind === 'cell') {
      for (let y = 0; y < height; y += size) for (let x = 0; x < width; x += size)
        for (const row of rows.slice(y, y + size)) words.push(...pack(row.slice(x, x + size)));
    } else {
      for (const mirrored of [false, true]) for (const shift of kind === 'still' ? [0] : [0, 2])
        for (const row of rows) {
          const line = [...(mirrored ? row.toReversed() : row), 0, 0], from = kind === 'still' ? 0 : 2 - shift;
          words.push(...pack(line.slice(from, from + 16)));
        }
    }
    pictures.push({ name, words });
  }
  const all = [{ name: 'GLYPHS', words: glyphs.flat() }, ...pictures];
  return [...all, { name: 'ERASERS', words: all.flatMap(p => p.words.map(w => -w & 0xffff)) }];
}
