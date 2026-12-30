// The video hardware: 256x240 pixels in 15 colors and black. Each word is 4 pixels, the leftmost
// in its lowest bits, and each line is 64 words.

export const WIDTH = 256, HEIGHT = 240, SCREEN = 0xc000;

// A line is exactly 228 waves of the NTSC color, so the edges of the colors do not crawl. Two pixels
// are a wave, and a cycle of the CPU, at 1.79 MHz, is two.
export const LINE_WAVES = 228, LINE_CYCLES = LINE_WAVES / 2;
export const BLANK_LINES = 22;       // before the first visible line
export const LINES = BLANK_LINES + HEIGHT;

// The three low bits of a color pick a phase of the color wave, or a constant, and the high one
// makes it brighter. So adding 8 to a dark color only changes its brightness. These are the colors
// of the circuit in docs/netlist.js on an ideal TV, with its tint turned by 10 degrees.
export const COLORS = {
  black: 0x000000, plum: 0xad09da, wine: 0xc12709, olive: 0x667000,
  forest: 0x009a00, teal: 0x007c9a, navy: 0x3d34ff, silver: 0xa3a3a3,
  gray: 0x5c5c5c, pink: 0xff65ff, orange: 0xff8365, yellow: 0xc2cb00,
  green: 0x52f625, cyan: 0x3ed8f6, sky: 0x998fff, white: 0xffffff,
};

export function renderLine(mem, y, out) {
  for (let i = 0; i < WIDTH / 4; i++) {
    const at = y * (WIDTH / 4) + i, word = mem[SCREEN + at];
    for (let p = 0; p < 4; p++) out[at * 4 + p] = (word >> (p * 4)) & 15;
  }
}

// Returns one color number per pixel.
export function render(mem, out = new Uint8Array(WIDTH * HEIGHT)) {
  for (let y = 0; y < HEIGHT; y++) renderLine(mem, y, out);
  return out;
}
