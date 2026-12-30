// Turns docs/netlist.js into a Verilog module: the CPU, the video and their memories.
import { PACKAGES, CHIPS, VIDEO, MEMORIES, BUTTON_PINS } from '../docs/netlist.js';

const GATES = { nand: ['~&', 8], nor: ['~|', 8], or: ['|', 8], xor: ['^', 11], not: ['~', 11] };

// rom, ram: access times in ns
export function boardVerilog({ rom = 55, ram = 15 } = {}) {
  const nets = new Set(), lines = [];
  const net = n => (n === null ? '' : n === 'VCC' ? "1'b1" : n === 'GND' ? "1'b0" : (nets.add(n), n));
  for (const { ref, type, nets: list } of [...CHIPS, ...VIDEO]) {
    const { gate } = PACKAGES[type];
    if (!gate) { lines.push(`${type.replace('74', '').toLowerCase()} ${ref}(${list.map(net).join(', ')});`); continue; }
    const [operator, ns] = GATES[gate];
    for (const u of list) lines.push(`assign \`D(${ns}) ${net(u.at(-1))} = ${operator}{${u.slice(0, -1).map(net).join(', ')}};`);
  }
  const bus = list => `{${list.toReversed().map(net).join(', ')}}`;
  const data = Array.from({ length: 8 }, (_, i) => `D${i}`);
  for (const { name, address, pins } of MEMORIES) {
    const [ns, oe] = name === 'ROM' ? [rom, 25] : [ram, 8];
    lines.push(`memory #(16, ${ns}, ${oe}) ${name}(${bus(address)}, ${bus(data)}, ${Object.values(pins).map(net).join(', ')});`);
  }
  const outside = ['MASTER', 'POWER_N', 'RST_N', ...BUTTON_PINS];
  return `module board(input ${outside.join(', ')});\ntri0 ${data.join(', ')};\n`   // tri0: the resistors
    + `wire ${[...nets].filter(n => !outside.includes(n) && !data.includes(n)).join(', ')};\n${lines.join('\n')}\nendmodule\n`;
}
