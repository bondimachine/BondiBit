// Draws docs/schematic.svg from docs/netlist.js:  npm run schematic
import { writeFileSync } from 'node:fs';
import { PACKAGES, CHIPS, VIDEO, MEMORIES, MIXER, AUDIO, part } from './netlist.js';

const W = 1600, out = [];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, s, cls = '', anchor = 'start') => out.push(`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${esc(s)}</text>`);
const line = (points, cls = 'wire') => out.push(`<polyline points="${points.map(p => p.join()).join(' ')}" class="${cls}"/>`);
const box = (x, y, w, h, cls = 'chip') => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" class="${cls}"/>`);
// Active-low names get a bar on top instead of the _N
const name = (x, y, s, cls, anchor) => out.push(`<text x="${x}" y="${y}" class="${cls}${s.endsWith('_N') ? ' low' : ''}" text-anchor="${anchor}">${esc(s.replace(/_N$/, ''))}</text>`);
const kind = n => (/^[ADM]\d+$/.test(n) ? 'bus' : /CLK|LOAD_LOW|LOAD_HIGH|MASTER|SLOT/.test(n) ? 'clock' : /^(VCC|GND)$/.test(n) ? 'power' : 'net');
const net = (x, y, n, anchor) => (n === null ? text(x, y, 'n.c.', 'nc', anchor) : name(x, y, n, kind(n), anchor));

// ---------------------------------------------------------------- block diagram
text(40, 46, `BondiBit: a one-instruction computer in ${CHIPS.length + VIDEO.length} chips and ${MEMORIES.length} memories`, 'title');
text(40, 72, 'mem[b] -= mem[a]; if the result is <= 0, jump to c.   One bit at a time, 54 cycles per instruction. Picture: NTSC, 256x240, 15 colors and black.', 'note');
text(40, 116, '1. The CPU: how the data moves', 'head');

const block = (x, y, w, h, title, lines, cls) => {
  box(x, y, w, h, cls);
  text(x + w / 2, y + 22, title, 'name', 'middle');
  // "U5, U6: 2 x 74HC574" becomes the part those really are
  const real = l => l.replace(/^(U\d+)(.*?)(74HC\d+)/, (_, ref, between, type) => ref + between + part(ref, type));
  lines.forEach((l, i) => text(x + w / 2, y + 40 + i * 16, real(l), 'small', 'middle'));
};
const busbar = (y, label) => { line([[40, y], [1560, y]], 'busbar'); text(44, y - 8, label, 'bus'); };
busbar(160, 'Address bus: A1-A16, and A0 from the bit counter');
busbar(700, 'Data bus: D0-D7');

block(80, 210, 200, 80, 'Program counter', ['U1, U2: 2 x 74HC595']);
block(340, 210, 200, 80, 'Target address', ['U5, U6: 2 x 74HC574', 'holds a, then b']);
block(640, 210, 180, 80, 'Next PC bit, jump', ['U11: 74HC153']);
block(640, 400, 180, 64, 'Jump flip-flop', ['U14: 74HC74']);
block(640, 540, 180, 64, 'Bit selector', ['U9: 74HC151']);
block(900, 500, 200, 104, 'Adder', ['U10: 74HC283', 'memory - operand', 'PC + 1']);
block(900, 630, 200, 50, 'Carries', ['U13: 74HC74']);
block(1160, 540, 170, 64, 'Operand', ['U3, U4: 2 x 74HC595']);
block(80, 400, 290, 230, 'Control', ['U7: 74HC161, bit counter 0-15 (A0 on top)', 'U8: 74HC161, step counter 10-15',
  'U12: 74HC139, low or high byte', 'U15-U19: 5 gate chips', '', '10 fetch a       11 read mem[a]', '12 fetch b       13 subtract',
  '14 write mem[b]  15 read c', '', 'drives the clocks and enables of all']);
box(1370, 210, 190, 430);
text(1465, 232, 'Outside the 19 chips', 'name', 'middle');
[['ROM', 'U39: 64K x 8', 250], ['RAM and picture', 'U40, through U25-U28', 330], ['Buttons', 'U33, U44: 2 players', 410], ['Memory select', 'U35-U38', 490], ['Video', 'reads the RAM too', 570]]
  .forEach(([a, b, y]) => { box(1385, y, 160, 58, 'part'); text(1465, y + 25, a, 'name', 'middle'); text(1465, y + 43, b, 'small', 'middle'); });

line([[180, 210], [180, 166]], 'thick arrow');
line([[440, 210], [440, 166]], 'thick arrow');
line([[1465, 160], [1465, 204]], 'thick arrow');
line([[1465, 646], [1465, 694]], 'thick both');
line([[440, 700], [440, 296]], 'thick arrow');
line([[730, 700], [730, 610]], 'thick arrow');
line([[1245, 604], [1245, 694]], 'thick arrow');
line([[820, 572], [894, 572]], 'wire arrow'); text(857, 564, 'bit', 'small', 'middle');
line([[1100, 572], [1154, 572]], 'wire arrow'); text(1130, 592, 'result', 'small', 'middle');
line([[1245, 540], [1245, 450], [1040, 450], [1040, 494]], 'wire arrow'); text(1133, 442, 'operand bit, inverted', 'small');
line([[140, 290], [140, 370], [930, 370], [930, 494]], 'wire arrow'); text(560, 362, 'PC bit', 'small', 'middle');
line([[985, 500], [985, 240], [826, 240]], 'wire arrow'); text(905, 232, 'PC + 1, or', 'small', 'middle');
line([[1125, 572], [1125, 268], [826, 268]], 'wire arrow'); text(1055, 260, 'the bit of c', 'small', 'middle');
line([[680, 290], [680, 334], [220, 334], [220, 296]], 'wire arrow'); text(560, 326, 'next PC bit', 'small', 'middle');
line([[770, 296], [770, 394]], 'wire both');
line([[1000, 607], [1000, 627]], 'wire both');

// ---------------------------------------------------------------- chips
text(40, 780, '2. The video and the sound', 'head');
const v = 820;
block(40, v, 190, 100, 'Clocks', ['U20, U21', 'MASTER: 21.477 MHz', 'color: / 6, two pixels', 'CPU: / 12, 1.79 MHz']);
block(40, v + 170, 190, 84, 'Beam counters', ['U22-U24', '228 waves a line', '262 lines a frame']);
block(300, v + 170, 190, 84, 'Address switch', ['U25-U28: 4 x 74HC157', 'beam, or CPU']);
block(560, v + 170, 170, 84, 'RAM', ['U40', 'program and picture']);
block(790, v + 170, 190, 84, 'Two pixels, then one', ['U29: 74HC574', 'U30: 74HC157']);
block(1050, v + 170, 150, 84, 'Picks a wave', ['U31: 74HC151']);
block(1330, v + 170, 230, 84, 'Resistors', ['wave, brightness, sync, burst', 'to the TV']);
block(300, v + 310, 190, 60, 'Sync and burst', ['U32, U34-U37']);
line([[135, v + 100], [135, v + 164]], 'wire arrow');
line([[230, v + 212], [294, v + 212]], 'wire arrow');
line([[490, v + 212], [554, v + 212]], 'thick arrow'); line([[730, v + 212], [784, v + 212]], 'thick arrow');
line([[980, v + 200], [1044, v + 200]], 'wire arrow'); text(1012, v + 192, '3 bits', 'small', 'middle');
line([[1200, v + 212], [1324, v + 212]], 'wire arrow');
line([[980, v + 238], [1015, v + 238], [1015, v + 280], [1265, v + 280], [1265, v + 238], [1324, v + 238]], 'wire arrow'); text(1140, v + 274, '1 bit: brightness', 'small', 'middle');
block(300, v + 50, 430, 64, 'CPU', ['U1-U19']);
line([[395, v + 114], [395, v + 164]], 'thick arrow'); text(405, v + 144, 'address', 'small');
line([[645, v + 120], [645, v + 164]], 'thick both'); text(655, v + 144, 'data', 'small');
line([[230, v + 20], [1125, v + 20], [1125, v + 164]], 'wire arrow'); text(1110, v + 12, '6 delays of the color wave', 'small', 'end');
line([[135, v + 254], [135, v + 340], [294, v + 340]], 'wire arrow'); line([[490, v + 340], [1445, v + 340], [1445, v + 260]], 'wire arrow');
block(300, v + 410, 190, 70, 'Note', ['U41: 74HC377', 'loaded by writing to the ROM']);
block(560, v + 410, 170, 70, 'Down counter', ['U42: 74HC40103', 'from the note to 0']);
block(790, v + 410, 190, 70, 'Divide by 2', ['U43: 74HC74', 'a square wave']);
block(1330, v + 410, 230, 70, 'Audio', ['a separate output']);
line([[188, v + 445], [294, v + 445]], 'thick arrow'); text(188, v + 435, 'data, from the CPU', 'small');
line([[490, v + 445], [554, v + 445]], 'thick arrow'); line([[730, v + 445], [784, v + 445]], 'wire arrow'); line([[980, v + 445], [1324, v + 445]], 'wire arrow');
line([[90, v + 254], [90, v + 510], [645, v + 510], [645, v + 486]], 'wire arrow'); text(300, v + 504, 'H6: 4 ticks per line', 'small');
text(40, v + 552, 'The video reads the RAM twice in each clock of the CPU, for a third of a wave of color. The CPU uses it in between, so it never waits.', 'note');

const TOP = 1430;
text(40, TOP, '3. Every connection', 'head');
text(40, TOP + 24, 'Wires with the same name are connected. The number is the pin of the DIP package. A bar means active low; n.c. is left unconnected.', 'note');
const legend = [['A0-A16, D0-D7: buses', 'bus'], ['clocks', 'clock'], ['control and data bits', 'net'], ['supply', 'power']];
legend.forEach(([s, c], i) => text([1040, 1200, 1265, 1420][i], TOP, s, c));

const STEP = 20, BODY = 150, CELL = 380;
function chip(col, y, c) {
  const p = PACKAGES[c.type], x = 40 + col * CELL + 115;
  const inputs = p.in, outputs = p.out;
  const n = Math.max(inputs.length, outputs.length), h = n * STEP + 14;
  text(x + BODY / 2, y - 24, `${c.ref}  ${part(c.ref, c.type)}`, 'name', 'middle');
  text(x + BODY / 2, y - 8, c.note, 'small', 'middle');
  box(x, y, BODY, h);
  inputs.forEach(([label, number], i) => {
    const at = y + 17 + i * STEP;
    line([[x - 26, at], [x, at]]);
    text(x - 4, at - 3, number, 'pin', 'end'); name(x + 6, at + 4, label, 'label', 'start'); net(x - 30, at + 4, c.nets[i], 'end');
  });
  outputs.forEach(([label, number], i) => {
    const at = y + 17 + i * STEP;
    line([[x + BODY, at], [x + BODY + 26, at]]);
    text(x + BODY + 4, at - 3, number, 'pin'); name(x + BODY - 6, at + 4, label, 'label', 'end');
    net(x + BODY + 30, at + 4, c.nets[p.in.length + i], 'start');
  });
  return h;
}

const SHAPES = {
  and: 'M0,0 H20 A20,20 0 0 1 20,40 H0 Z', or: 'M-4,0 Q8,20 -4,40 Q28,42 42,20 Q28,-2 -4,0 Z', not: 'M2,4 L36,20 L2,36 Z',
};
function gate(x, y, ref, type, unit, numbers, nets) {
  const kindOf = PACKAGES[type].gate, inputs = nets.length - 1;
  const bubble = kindOf !== 'or' && kindOf !== 'xor';
  const shape = kindOf === 'nand' ? 'and' : kindOf === 'not' ? 'not' : 'or';
  const tip = shape === 'not' ? 36 : shape === 'and' ? 40 : 42;
  const rows = inputs === 1 ? [20] : inputs === 2 ? [10, 30] : inputs === 3 ? [4, 20, 36]
    : Array.from({ length: inputs }, (_, i) => 20 + (i - (inputs - 1) / 2) * 17);
  rows.forEach((r, i) => {
    line([[x - 26, y + r], [x + 3, y + r]]);
    if (r < 0 || r > 40) line([[x + 2, y + r], [x + 2, y + 20]]);
    text(x - 12, y + r - 3, numbers[i], 'pin', 'end'); net(x - 30, y + r + 4, nets[i], 'end');
  });
  out.push(`<path d="${SHAPES[shape]}" transform="translate(${x},${y})" class="chip"/>`);
  if (kindOf === 'xor') out.push(`<path d="M-10,0 Q2,20 -10,40" transform="translate(${x},${y})" class="wire"/>`);
  if (bubble) out.push(`<circle cx="${x + tip + 4}" cy="${y + 20}" r="4" class="chip"/>`);
  const end = x + tip + (bubble ? 8 : 0);
  line([[end, y + 20], [x + 72, y + 20]]);
  text(x + 60, y + 17, numbers.at(-1), 'pin', 'middle'); net(x + 76, y + 24, nets.at(-1), 'start');
  text(x + 14, y + 24, ref.slice(1) + 'abcdef'[unit], 'unit', 'middle');
}

const byRef = new Map([...CHIPS, ...VIDEO].map(c => [c.ref, c]));
let y = TOP + 120;
function rows(list) {
  for (const row of list) { y += Math.max(...row.map((ref, i) => chip(i, y, byRef.get(ref)))) + 80; }
}
function gates(list) {
  text(40, y - 10, 'Gates', 'head');
  let tallest = 0;
  list.forEach((ref, col) => {
    const c = byRef.get(ref), x = 40 + col * 1560 / list.length, units = PACKAGES[c.type].units, inputs = units[0].length - 1, step = Math.max(62, inputs * 17 + 22);
    text(x, y + 22, `${ref}  ${part(ref, c.type)}`, 'name'); text(x, y + 38, c.note, 'small');
    c.nets.forEach((nets, u) => gate(x + 116, y + 64 + Math.max(0, inputs * 17 - 50) / 2 + u * step, ref, c.type, u, units[u], nets));
    tallest = Math.max(tallest, units.length * step);
  });
  y += tallest + 130;
}
const notes = (x, title, lines) => { text(x, y - 8, title, 'name'); lines.forEach((l, i) => text(x, y + 16 + i * 20, l, 'note')); };

text(40, y - 44, 'The CPU', 'head');
rows([['U1', 'U2', 'U3', 'U4'], ['U5', 'U6', 'U7', 'U8'], ['U9', 'U11', 'U10', 'U12']]);
notes(40 + 2 * CELL + 30, 'Supply', ['VCC is pin 14, 16 or 20, the last one of each chip.', 'GND is pin 7, 8 or 10, the last one of its left side.',
  'Put a 100 nF capacitor between them at every chip.', '', 'RST, active low, is the reset button. POWER, active low, is', 'low for an instant at power-on.', '',
  'Each button connects its KEY to VCC, with a 10K', 'resistor from there to GND.']);
rows([['U13', 'U14']]);
gates(['U15', 'U16', 'U17', 'U18', 'U19']);

text(40, y - 14, 'The video, the buttons and the memory select', 'head');
y += 60;
rows([['U20', 'U21', 'U22', 'U23'], ['U25', 'U26', 'U27', 'U28'], ['U24', 'U29', 'U30', 'U31'], ['U32', 'U33', 'U44']]);
gates(['U34', 'U35', 'U36', 'U37', 'U38']);
text(40, y - 10, 'The sound', 'head');
y += 64;
rows([['U41', 'U42', 'U43']]);
y += 10;

text(40, y - 10, 'Memories', 'head');
MEMORIES.forEach((m, i) => {
  const x = 40 + i * 390, list = names => `${names[0]} - ${names.at(-1)}`;
  box(x, y + 10, 350, 170);
  text(x + 14, y + 34, `${m.ref}  ${m.name}, ${m.note}`, 'name');
  [['Address', list(m.address)], ['Data', 'D0 - D7']].forEach(([a, b], k) => { text(x + 14, y + 58 + k * 20, a, 'label'); text(x + 170, y + 58 + k * 20, b, 'bus'); });
  Object.entries(m.pins).forEach(([a, n], k) => { name(x + 14, y + 98 + k * 20, a, 'label', 'start'); net(x + 170, y + 98 + k * 20, n, 'start'); });
});
y += 230;
text(40, y, 'Video output', 'head');
MIXER.forEach(([n, use, ohms], i) => {
  const at = y + 34 + i * 34;
  net(150, at + 4, n, 'end'); line([[156, at], [200, at]]); box(200, at - 8, 60, 16); text(230, at + 4, ohms, 'pin', 'middle');
  line([[260, at], [340, at], [340, y + 34]]); text(275, at - 5, use, 'small');
});
line([[340, y + 34], [420, y + 34]], 'wire arrow'); text(430, y + 38, 'to the TV, which is 75 ohms: composite video, 1 volt', 'name');
text(900, y, 'Audio output', 'head');
net(960, y + 38, AUDIO.net, 'end'); line([[966, y + 34], [1100, y + 34]]); box(1000, y + 26, 60, 16); text(1030, y + 38, AUDIO.series, 'pin', 'middle');
line([[1100, y + 34], [1160, y + 34]]); line([[1160, y + 22], [1160, y + 46]]); line([[1168, y + 22], [1168, y + 46]]); text(1164, y + 14, AUDIO.capacitor, 'pin', 'middle');
line([[1168, y + 34], [1240, y + 34]], 'wire arrow'); text(1250, y + 38, 'to the audio input: about 0.45 volts', 'name');
line([[1100, y + 34], [1100, y + 106]]); box(1092, y + 54, 16, 36); text(1114, y + 76, AUDIO.ground, 'pin'); net(1100, y + 120, 'GND', 'middle');
const H = y + 34 + MIXER.length * 34 + 20;

const style = `
text { font: 13px Helvetica, Arial, sans-serif; fill: #e6edf3; }
.title { font-size: 26px; font-weight: bold; } .head { font-size: 19px; font-weight: bold; } .name { font-size: 14px; font-weight: bold; }
.note { fill: #9da7b3; } .small { font-size: 12px; fill: #9da7b3; white-space: pre; } .pin { font-size: 10px; fill: #8b949e; } .label { font-size: 12px; } .unit { font-size: 11px; }
.low { text-decoration: overline; }
.net { font-size: 12px; fill: #7ee2a8; } .bus { font-size: 12px; fill: #6cb6ff; font-weight: bold; } .clock { font-size: 12px; fill: #ffa657; font-weight: bold; } .power { font-size: 12px; fill: #8b949e; } .nc { font-size: 11px; fill: #7d8590; }
.chip { fill: #1c2430; stroke: #9da7b3; stroke-width: 1.4; } .part { fill: #0d1117; stroke: #9da7b3; }
polyline, .wire { fill: none; stroke: #9da7b3; stroke-width: 1.3; } .thick { stroke: #6cb6ff; stroke-width: 4; } .busbar { stroke: #6cb6ff; stroke-width: 7; }
.arrow, .both { marker-end: url(#tip); } .both { marker-start: url(#tip); }`;
writeFileSync(new URL('schematic.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<title>Schematic of BondiBit</title>
<style>${style}
</style>
<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 Z" fill="context-stroke"/></marker></defs>
<rect width="${W}" height="${H}" fill="#0d1117"/>
${out.join('\n')}
</svg>
`);
console.log(`docs/schematic.svg, ${W} x ${H}`);
