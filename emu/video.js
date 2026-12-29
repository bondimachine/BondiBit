// The video hardware: tiles, sprites and palettes, following the NES color rules.

export const WIDTH = 256, HEIGHT = 240;
export const TILES = 0x8000;        // 512 tiles x 8 rows; 256 background, then 256 sprite
export const MAP = 0x9000;          // 32 x 30 words: tile + 256 * palette
export const SPRITES = 0x9400;      // 64 x (y, x, tile + 256 * palette, flip)
export const PALETTES = 0x9500;     // 4 background palettes, then 4 sprite palettes
export const SPRITES_PER_LINE = 8;

// The 64 NES color codes as RGB
export const COLORS = `
7C7C7C 0000FC 0000BC 4428BC 940084 A80020 A81000 881400 503000 007800 006800 005800 004058 000000 000000 000000
BCBCBC 0078F8 0058F8 6844FC D800CC E40058 F83800 E45C10 AC7C00 00B800 00A800 00A844 008888 000000 000000 000000
F8F8F8 3CBCFC 6888FC 9878F8 F878F8 F85898 F87858 FCA044 F8B800 B8F818 58D854 58F898 00E8D8 787878 000000 000000
FCFCFC A4E4FC B8B8F8 D8B8F8 F8B8F8 F8A4C0 F0D0B0 FCE0A8 F8D878 D8F878 B8F8B8 B8F8D8 00FCFC F8D8F8 000000 000000
`.trim().split(/\s+/).map(h => parseInt(h, 16));

const signed = w => (w << 16) >> 16;

// Returns one NES color code per pixel.
export function render(mem, out = new Uint8Array(WIDTH * HEIGHT)) {
  const backdrop = mem[PALETTES] & 63;
  const pixel = (tile, row, col) => (mem[TILES + tile * 8 + row] >> (14 - col * 2)) & 3;

  for (let y = 0; y < HEIGHT; y++) {
    const line = y * WIDTH;
    for (let col = 0; col < 32; col++) {
      const word = mem[MAP + (y >> 3) * 32 + col];
      const palette = PALETTES + ((word >> 8) & 3) * 4;
      for (let i = 0; i < 8; i++) {
        const c = pixel(word & 255, y & 7, i);
        out[line + col * 8 + i] = c ? mem[palette + c] & 63 : backdrop;
      }
    }

    const visible = [];
    for (let s = SPRITES; s < SPRITES + 256 && visible.length < SPRITES_PER_LINE; s += 4) {
      const row = y - signed(mem[s]);
      if (row >= 0 && row < 8) visible.push([s, row]);
    }
    // Lower-numbered sprites go in front, so draw them last.
    for (const [s, row] of visible.reverse()) {
      const left = signed(mem[s + 1]), word = mem[s + 2], flip = mem[s + 3];
      const palette = PALETTES + 16 + ((word >> 8) & 3) * 4;
      for (let i = 0; i < 8; i++) {
        const x = left + i, c = pixel(256 + (word & 255), row, flip ? 7 - i : i);
        if (c && x >= 0 && x < WIDTH) out[line + x] = mem[palette + c] & 63;
      }
    }
  }
  return out;
}
