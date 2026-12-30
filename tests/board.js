// Turns docs/netlist.js into a Verilog module: the CPU, the video and their memories.
import { PACKAGES, CHIPS, VIDEO, MEMORIES, BUTTON_PINS } from '../docs/netlist.js';
import { TIMING } from './timing.js';

const GATES = { nand: '~&', nor: '~|', or: '|', xor: '^', not: '~' };

// rom, ram: access times in ns. chips: a column of tests/timing.js, or a function that picks one
// for each chip.
export function boardVerilog({ rom = 70, ram = 55, chips = 'typical' } = {}) {
  const nets = new Set(), lines = [];
  const net = n => (n === null ? '' : n === 'VCC' ? "1'b1" : n === 'GND' ? "1'b0" : (nets.add(n), n));
  for (const { ref, type, nets: list } of [...CHIPS, ...VIDEO]) {
    const { gate } = PACKAGES[type], times = TIMING[type][typeof chips === 'function' ? chips(ref) : chips];
    if (!gate) { lines.push(`${type.replace('74', '').toLowerCase()} #(${Object.entries(times).map(([k, v]) => `.${k}(${v.toFixed(1)})`).join(', ')}) ${ref}(${list.map(net).join(', ')});`); continue; }
    for (const u of list) lines.push(`assign \`T(${times.D.toFixed(1)}) ${net(u.at(-1))} = ${GATES[gate]}{${u.slice(0, -1).map(net).join(', ')}};`);
  }
  const bus = list => `{${list.toReversed().map(net).join(', ')}}`;
  const data = Array.from({ length: 8 }, (_, i) => `D${i}`);
  for (const { name, address, pins } of MEMORIES) {
    const [ns, oe, off] = name === 'ROM' ? [rom, 35, 20] : ram < 20 ? [ram, 8, 8] : [ram, 30, 20];   // access, and output on and off
    lines.push(`memory #(16, ${ns}, ${oe}, ${off}) ${name}(${bus(address)}, ${bus(data)}, ${Object.values(pins).map(net).join(', ')});`);
  }
  const outside = ['MASTER', 'POWER_N', 'RST_N', ...BUTTON_PINS];
  return `module board(input ${outside.join(', ')});\nwire ${data.join(', ')};\n`
    + `wire ${[...nets].filter(n => !outside.includes(n) && !data.includes(n)).join(', ')};\n${lines.join('\n')}\nendmodule\n`;
}
