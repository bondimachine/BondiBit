// The connections of src/main.spade with the pin numbers of the DIP packages. The schematic is
// drawn from this list, and tests/schematic.test.js runs programs on it.
//
// A name ending in _N is active low. A0-A16 are the RAM's address lines and D0-D7 its data.

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const quad = { // 74HC00, 32, 86
  units: [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]],
};

// Pins as [name, number]. Gates list their units as [inputs..., output].
export const PACKAGES = {
  '74HC00': { ...quad, pins: 14, gate: 'nand' },
  '74HC32': { ...quad, pins: 14, gate: 'or' },
  '74HC86': { ...quad, pins: 14, gate: 'xor' },
  '74HC20': { units: [[1, 2, 4, 5, 6], [9, 10, 12, 13, 8]], pins: 14, gate: 'nand', unused: [3, 11] },
  '74HC10': { units: [[1, 2, 13, 12], [3, 4, 5, 6], [9, 10, 11, 8]], pins: 14, gate: 'nand' },
  '74HC27': { units: [[1, 2, 13, 12], [3, 4, 5, 6], [9, 10, 11, 8]], pins: 14, gate: 'nor' },
  '74HC30': { units: [[1, 2, 3, 4, 5, 6, 11, 12, 8]], pins: 14, gate: 'nand', unused: [9, 10, 13] },
  '74HC02': { units: [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]], pins: 14, gate: 'nor' },
  '74HC14': { units: [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]], pins: 14, gate: 'not' },
  '74HC74': { pins: 14,
    in: [['1CLK', 3], ['1PRE_N', 4], ['1CLR_N', 1], ['1D', 2], ['2CLK', 11], ['2PRE_N', 10], ['2CLR_N', 13], ['2D', 12]],
    out: [['1Q', 5], ['1Q_N', 6], ['2Q', 9], ['2Q_N', 8]] },
  '74HC157': { pins: 16, // S = 0 picks A
    in: [['1A', 2], ['1B', 3], ['2A', 5], ['2B', 6], ['3A', 11], ['3B', 10], ['4A', 14], ['4B', 13], ['S', 1], ['G_N', 15]],
    out: [['1Y', 4], ['2Y', 7], ['3Y', 9], ['4Y', 12]] },
  '74HC175': { pins: 16,
    in: [['CLK', 9], ['CLR_N', 1], ['1D', 4], ['2D', 5], ['3D', 12], ['4D', 13]],
    out: [['1Q', 2], ['1Q_N', 3], ['2Q', 7], ['2Q_N', 6], ['3Q', 10], ['3Q_N', 11], ['4Q', 15], ['4Q_N', 14]] },
  '74HC139': { pins: 16,
    in: [['1G_N', 1], ['1A', 2], ['1B', 3], ['2G_N', 15], ['2A', 14], ['2B', 13]],
    out: [['1Y0', 4], ['1Y1', 5], ['1Y2', 6], ['1Y3', 7], ['2Y0', 12], ['2Y1', 11], ['2Y2', 10], ['2Y3', 9]] },
  '74HC151': { pins: 16,
    in: [['D0', 4], ['D1', 3], ['D2', 2], ['D3', 1], ['D4', 15], ['D5', 14], ['D6', 13], ['D7', 12], ['A', 11], ['B', 10], ['C', 9], ['G_N', 7]],
    out: [['Y', 5], ['W', 6]] },
  '74HC153': { pins: 16,
    in: [['1C0', 6], ['1C1', 5], ['1C2', 4], ['1C3', 3], ['2C0', 10], ['2C1', 11], ['2C2', 12], ['2C3', 13], ['A', 14], ['B', 2], ['1G_N', 1], ['2G_N', 15]],
    out: [['1Y', 7], ['2Y', 9]] },
  '74HC161': { pins: 16,
    in: [['CLK', 2], ['CLR_N', 1], ['LOAD_N', 9], ['ENP', 7], ['ENT', 10], ['A', 3], ['B', 4], ['C', 5], ['D', 6]],
    out: [['QA', 14], ['QB', 13], ['QC', 12], ['QD', 11], ['RCO', 15]] },
  '74HC283': { pins: 16,
    in: [['A1', 5], ['B1', 6], ['A2', 3], ['B2', 2], ['A3', 14], ['B3', 15], ['A4', 12], ['B4', 11], ['C0', 7]],
    out: [['S1', 4], ['S2', 1], ['S3', 13], ['S4', 10], ['C4', 9]] },
  '74HC251': { pins: 16, // a 151 that can let go of its outputs
    in: [['D0', 4], ['D1', 3], ['D2', 2], ['D3', 1], ['D4', 15], ['D5', 14], ['D6', 13], ['D7', 12], ['A', 11], ['B', 10], ['C', 9], ['OE_N', 7]],
    out: [['Y', 5], ['W', 6]] },
  '74HC4040': { pins: 16, // 12-bit counter, on the falling edge
    in: [['CLK_N', 10], ['CLR', 11]],
    out: [9, 7, 6, 5, 3, 2, 4, 13, 12, 14, 15, 1].map((pin, i) => [`Q${i + 1}`, pin]) },
  '74HC377': { pins: 20, // a 574 with an enable, always on
    in: [['CLK', 11], ['E_N', 1], ...[3, 4, 7, 8, 13, 14, 17, 18].map((pin, i) => [`D${i}`, pin])],
    out: [2, 5, 6, 9, 12, 15, 16, 19].map((pin, i) => [`Q${i}`, pin]) },
  '74HC40103': { pins: 16, // counts down. PE_N loads P0-P7 on the next clock, PL_N at once
    in: [['CP', 1], ['MR_N', 2], ['TE_N', 3], ['PL_N', 9], ['PE_N', 15], ...[4, 5, 6, 7, 10, 11, 12, 13].map((pin, i) => [`P${i}`, pin])],
    out: [['TC_N', 14]] },
  '74HC574': { pins: 20,
    in: [...range(8, i => [`D${i + 1}`, i + 2]), ['CLK', 11], ['OE_N', 1]],
    out: range(8, i => [`Q${i + 1}`, 19 - i]) },
  '74HC595': { pins: 16,
    in: [['SER', 14], ['SRCLK', 11], ['SRCLR_N', 10], ['RCLK', 12], ['OE_N', 13]],
    out: [['QA', 15], ...range(7, i => [`Q${'BCDEFGH'[i]}`, i + 1]), ["QH'", 9]] },
};

const chip = (ref, type, note, nets) => ({ ref, type, note, nets });
// QA holds the last bit to arrive, the highest
const shift = (ref, note, ser, clear, oe, bus, low, serialOut) =>
  chip(ref, '74HC595', note, [ser, 'SRCLK', clear, 'RCLK', oe, ...range(8, i => bus + (low + 7 - i)), serialOut]);
const latch = (ref, note, clk, low) =>
  chip(ref, '74HC574', note, [...range(8, i => `D${i}`), clk, 'TARGET_OE_N', ...range(8, i => `A${low + i}`)]);

// Nets in the order of the package's inputs and then outputs. null: not connected.
export const CHIPS = [
  shift('U1', 'Program counter, high', 'PC_IN', 'RESET_N', 'PC_OE_N', 'A', 9, 'PC_8'),
  shift('U2', 'Program counter, low', 'PC_8', 'RESET_N', 'PC_OE_N', 'A', 1, 'PC_BIT'),
  shift('U3', 'Operand, high', 'DIFF', 'VCC', 'WRITE_HIGH_N', 'D', 0, 'OP_8'),
  shift('U4', 'Operand, low', 'OP_8', 'VCC', 'WRITE_LOW_N', 'D', 0, 'OP_BIT'),
  latch('U5', 'Target address, low', 'LOAD_LOW', 1),
  latch('U6', 'Target address, high', 'LOAD_HIGH', 9),
  chip('U7', '74HC161', 'Bit counter', ['CLK_LATE', 'RESET_N', 'SERIAL', 'VCC', 'VCC', 'GND', 'GND', 'GND', 'A0_N',
    'BIT0', 'BIT1', 'BIT2', 'A0', 'LAST']),
  chip('U8', '74HC161', 'Step counter, 10 to 15', ['CLK_LATE', 'VCC', 'STEP_LOAD_N', 'A0', 'STEP_EN', 'GND', 'VCC', 'GND', 'VCC',
    'SERIAL', 'STEP1', 'STEP2', null, 'STEP_LAST']),
  chip('U9', '74HC151', 'Picks one bit of the memory', [...range(8, i => `D${i}`), 'BIT0', 'BIT1', 'BIT2', 'GND', 'MEM_BIT', null]),
  chip('U10', '74HC283', 'Memory - operand, and PC + 1', ['MEM_BIT', 'SUB_BIT', 'GND', 'GND', 'PC_BIT', 'PC_CARRY', 'GND', 'GND', 'CARRY',
    'DIFF', 'CARRY_NEXT', 'PC_PLUS1', 'PC_CARRY_NEXT', null]),
  chip('U11', '74HC153', 'Jump, and next PC bit', ['JUMP', 'LAST', 'JUMP', 'LAST', 'PC_PLUS1', 'PC_PLUS1', 'GND', 'VCC', 'DIFF', 'JUMPING', 'GND', 'GND',
    'JUMP_NEXT', 'PC_IN']),
  chip('U12', '74HC139', 'Picks the low or high byte', ['CLK', 'A0', 'FETCH_N', 'WRITE_N', 'A0', 'SLOT_N',
    'LOAD_LOW', 'LOAD_HIGH', null, null, null, null, 'WRITE_LOW_N', 'WRITE_HIGH_N']),
  chip('U13', '74HC74', 'Carries', ['SRCLK', 'SERIAL', 'VCC', 'CARRY_NEXT', 'SRCLK', 'SERIAL', 'VCC', 'PC_CARRY_NEXT',
    'CARRY', null, 'PC_CARRY', null]),
  chip('U14', '74HC74', 'Jump, and even or odd frame', ['JUMP_CLK', 'STEP2', 'VCC', 'JUMP_NEXT', 'BELOW', 'VCC', 'VCC', 'FRAME_N',
    'JUMP', 'JUMP_N', 'FRAME', 'FRAME_N']),
  // Gates: [inputs..., output] for each unit
  chip('U15', '74HC14', 'Reset, clock and inverters', [['RST_N', 'RESET'], ['RESET', 'RESET_N'], ['CLK', 'CLK_N'], ['CLK_N', 'CLK_LATE'],
    ['STEP1', 'STEP1_N'], ['WRITE', 'WRITE_N']]),
  chip('U16', '74HC00', 'The last one is for the video', [['STEP1', 'STEP2', 'NOT_WC'], ['SERIAL_N', 'NOT_WC', 'FETCH_N'], ['STEP1_N', 'OP_BIT', 'SUB_BIT'],
    ['BELOW_N', 'BELOW_N', 'BELOW']]),
  chip('U17', '74HC02', '', [['CLK', 'SERIAL', 'RCLK'], ['STEP_LAST', 'RESET', 'STEP_LOAD_N'], ['NOT_WC', 'JUMP_N', 'JUMPING'],
    ['SERIAL', 'NOT_WC', 'WRITE']]),
  chip('U18', '74HC32', '', [['SERIAL_N', 'LAST', 'STEP_EN'], ['CLK', 'SERIAL_N', 'SRCLK'], ['CLK', 'WRITE_N', 'RAM_WE_N'],
    ['SRCLK', 'STEP1', 'JUMP_CLK']]),
  chip('U19', '74HC86', 'Three are used as inverters', [['SERIAL', 'VCC', 'SERIAL_N'], ['SERIAL_N', 'NOT_WC', 'PC_OE_N'],
    ['PC_OE_N', 'VCC', 'TARGET_OE_N'], ['A0', 'VCC', 'A0_N']]),
];

// SLOT_N is low while the video uses the memory. BELOW_N only uses parts that were spare.
export const INPUTS = ['CLK', 'RST_N', 'VCC', 'GND', 'SLOT_N', 'BELOW_N']; // from outside the 19 chips
export const OUTPUTS = [...range(17, i => `A${i}`), 'WRITE', 'RAM_WE_N', 'WRITE_N', 'FRAME', 'BELOW']; // WRITE is the RAM's OE_N
export const DATA = range(8, i => `D${i}`);

// ---------------------------------------------------------------- video, and picking a memory
// MASTER is 21.477 MHz, 6 times the NTSC color. A clock of the pixels, and of the CPU, has four
// steps of it. In the first step of every second clock, SLOT_N, the video reads two pixels from
// the RAM. The CPU is still setting up its address then, so it never waits.
//
// H0-H8 count the pixels of a line, from 0 to 341, and V0-V8 the lines, from 0 to 261. The picture
// is where H is below 256 and V below 240. M0-M15 are the address lines of the RAM.
const chosen = [...range(7, i => `H${i + 1}`), ...range(8, i => `V${i}`), 'VCC'];   // what the beam needs
const address = (ref, low) => chip(ref, '74HC157', `RAM address ${low} to ${low + 3}: beam or CPU`, [
  ...range(4, i => [chosen[low + i], `A${low + i}`]).flat(), 'SLOT_N', 'GND', ...range(4, i => `M${low + i}`)]);

// The wave of colors 0 to 7: how many twelfths of a wave it is ahead of R0, or a constant. Colors
// 8 to 15 are the same ones, brighter.
export const WAVES = ['GND', 8, 10, 0, 2, 4, 6, 'VCC'];
const TAPS = { 0: 'R0', 2: 'R2_N', 4: 'R1_N', 6: 'R0_N', 8: 'R2', 10: 'R1' };
// Each button connects its pin to ground, and a 10K resistor to VCC
const KEYS = ['A', 'B', null, 'START', 'UP', 'DOWN', 'LEFT', 'RIGHT'].map(b => b && `${b}_KEY_N`);
export const BUTTON_PINS = KEYS.filter(Boolean);

export const VIDEO = [
  chip('U20', '74HC74', 'Pixel clock, and blank', ['MASTER', 'VCC', 'VCC', 'HALF_N', 'SLOT_N', 'VCC', 'VCC', 'VISIBLE_NEXT',
    'CLK', null, null, 'BLANK']),
  chip('U21', '74HC175', 'Color ring; clock / 4', ['MASTER', 'POWER_N', 'R2_N', 'R0', 'R1', 'CLK',
    'R0', 'R0_N', 'R1', 'R1_N', 'R2', 'R2_N', null, 'HALF_N']),
  chip('U22', '74HC4040', 'Pixel of the line', ['HALF_N', 'H_CLEAR', ...range(9, i => `H${i}`), null, null, null]),
  chip('U23', '74HC4040', 'Line', ['H8', 'V_CLEAR', ...range(9, i => `V${i}`), null, null, null]),
  chip('U24', '74HC74', 'Ends of the line and the frame', ['SLOT_N', 'CLK', 'VCC', 'H_LAST_N', 'H8', 'VCC', 'VCC', 'V_LAST_N',
    null, 'H_CLEAR', null, 'V_CLEAR']),
  address('U25', 0), address('U26', 4), address('U27', 8), address('U28', 12),
  chip('U29', '74HC574', 'Two pixels', [...DATA, 'SLOT_N', 'GND', ...range(8, i => `L${i}`)]),
  chip('U30', '74HC157', 'One pixel', [...range(4, i => [`L${i}`, `L${i + 4}`]).flat(), 'H0', 'BLANK', ...range(4, i => `P${i}`)]),
  chip('U31', '74HC151', 'Color wave', [...WAVES.map(w => TAPS[w] ?? w), 'P0', 'P1', 'P2', 'GND', 'WAVE', null]),
  chip('U32', '74HC153', 'Sync and burst', ['GND', 'H3', 'VCC', 'GND', 'GND', 'GND', 'GND', 'R0', 'H4', 'H5', 'H8_N', 'H8_N',
    'LINE_SYNC', 'BURST']),
  chip('U33', '74HC251', 'One button, or the frame', [...KEYS.map(k => k ?? 'FRAME'), 'A1', 'A2', 'A3', 'BUTTONS_N', null, 'D0']),
  chip('U34', '74HC20', '', [['V4', 'V5', 'V6', 'V7', 'BELOW_N'], ['H2', 'H4', 'H6', 'H8', 'H_LAST_N']]),
  chip('U35', '74HC10', '', [['CLK', 'HALF_N', 'H0', 'SLOT_N'], ['V0', 'V2', 'V8', 'V_LAST_N'], ['SLOT_N', 'WRITE_N', 'VCC', 'ROM_OE_N']]),
  chip('U36', '74HC27', '', [['BELOW_N', 'V2', 'V3', 'FRAME_SYNC'], ['H8', 'V8', 'BELOW', 'VISIBLE_NEXT'], ['A16', 'SLOT', 'GND', 'RAM_CE_N']]),
  chip('U37', '74HC02', '', [['LINE_SYNC', 'FRAME_SYNC', 'CSYNC_N'], ['H8', 'GND', 'H8_N'], ['SLOT_N', 'GND', 'SLOT'], ['WRITE_N', 'SLOT', 'RAM_OE_N']]),
  // The words from 0xFC00 are the buttons, not RAM
  chip('U38', '74HC30', '', [['A11', 'A12', 'A13', 'A14', 'A15', 'A16', 'SLOT_N', 'WRITE_N', 'BUTTONS_N']]),
  // Sound. Writing to the ROM loads the high byte, which comes last, as the note N. H6 goes up 3
  // times per line, and every N + 1 of those SOUND changes. With 0 it stays still: silence.
  chip('U41', '74HC377', 'Note', ['RAM_WE_N', 'A16', ...DATA, ...range(8, i => `N${i}`)]),
  chip('U42', '74HC40103', 'Counts from the note to 0', ['H6', 'VCC', 'GND', 'VCC', 'NOTE_END_N', ...range(8, i => `N${i}`), 'NOTE_END_N']),
  chip('U43', '74HC74', 'Cleans the pulse, and halves it', ['H6', 'VCC', 'VCC', 'NOTE_END_N', 'BEAT', 'VCC', 'VCC', 'SOUND_N',
    'BEAT', null, 'SOUND', 'SOUND_N']),
];
// The memories. CE is the second chip select of the RAM, active high.
export const MEMORIES = [
  { ref: 'U39', name: 'ROM', note: '64K x 8, 45 ns', address: range(16, i => `A${i}`), pins: { CE_N: 'A16', CE: 'VCC', OE_N: 'ROM_OE_N', WE_N: 'VCC' } },
  { ref: 'U40', name: 'RAM', note: '128K x 8, 15 ns, half unused', address: range(16, i => `M${i}`), pins: { CE_N: 'RAM_CE_N', CE: 'BUTTONS_N', OE_N: 'RAM_OE_N', WE_N: 'RAM_WE_N' } },
];
// POWER_N is low for an instant at power-on. D0-D7 have 1K resistors to ground, so what nothing
// drives reads as 0.
export const VIDEO_INPUTS = ['MASTER', 'POWER_N', ...BUTTON_PINS];
// Resistors from each net to the video output, which the TV loads with 75 ohms
export const MIXER = [['CSYNC_N', 'sync', 910], ['BURST', 'burst', 1000], ['P3', 'brightness', 1000], ['WAVE', 'color', 560]];
// 74HC is too slow for most of the chips, so those are of faster families with the same pins. ACT
// ones read the memories, whose high level may be too low for the rest.
export const FASTER = { '74HC00': '74AC00', '74HC02': '74AHC02', '74HC10': '74AC10', '74HC14': '74AC14', '74HC20': '74AC20',
  '74HC27': '74LV27A', '74HC32': '74AHC32', '74HC86': '74AC86', '74HC74': '74AC74', '74HC139': '74AC139', '74HC151': '74ACT151',
  '74HC153': '74AC153', '74HC157': '74AHC157', '74HC161': '74AC161', '74HC175': '74AC175', '74HC251': '74AC251',
  '74HC283': '74AC283', '74HC574': '74ACT574', '74HC595': '74AHC595', '74HC4040': '74LV4040A' };
// The color wave and the burst, of U31 and U32, must take about the same, or all the tints change
export const HC_IS_ENOUGH = ['U23', 'U33', 'U34', 'U36', 'U38', 'U41', 'U42', 'U43'];
export const part = (ref, type) => (HC_IS_ENOUGH.includes(ref) ? type : FASTER[type]);

// To the audio input: a resistor in series, one to ground, and a capacitor
export const AUDIO = { net: 'SOUND', series: '10K', ground: '1K', capacitor: '1 uF' };
