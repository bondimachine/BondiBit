// The computer: a CPU with one instruction, 64K words of memory, video and a joystick.
//
//   subleq a, b, c:   mem[b] -= mem[a];  if the result is <= 0, jump to c
//
// Words and addresses are 16 bits; results wrap around and are compared as signed.
// ROM, where execution starts, takes the lower half; then come the RAM and the picture. Writing to
// the ROM does not change it: the high byte of the result is the note to play.
import { SCREEN, WIDTH, HEIGHT, LINE_CYCLES, BLANK_LINES, LINES, renderLine } from './video.js';

export const ROM_SIZE = 0x8000;
export const PROGRAM = 0x8000; // RAM, up to the video
// The rows below the picture are read-only, and all their words are the same. The high byte is player 1
// and the low one player 2: one bit for each button, from A in the lowest, and FRAME in the highest of
// both, which switches in each frame.
export const HIDDEN = SCREEN + WIDTH / 4 * HEIGHT;
export const PAD = 0xff00, FRAME = 0x8080;
export const BUTTONS = ['A', 'B', 'START', 'UP', 'DOWN', 'LEFT', 'RIGHT'];

export const CYCLES = 54;                          // per instruction, as in src/main.spade
export const FRAME_CYCLES = LINE_CYCLES * LINES;   // about 553 instructions

// The sound is a square wave that changes every note + 1 ticks, and there are 4 ticks per line
export const noteHz = note => (note ? 21477272 / 12 / LINE_CYCLES * 4 / 2 / (note + 1) : 0);

export class Machine {
  // idle: address of the program's "wait for the next frame" loop. Reaching it ends the
  // frame early, which saves host time and tells us how much of the frame was used.
  constructor(image, idle = -1) {
    this.mem = new Uint16Array(0x10000);
    this.mem.set(image);
    this.idle = idle;
    this.pc = 0;
    this.late = 0;       // cycles the last instruction took from the next frame
    this.used = 0;       // cycles used by the last frame
    this.count = 0;      // instructions run by the last frame
    this.overran = false;
    this.note = 0;       // 0 is silence
  }

  // Runs one instruction.
  step() {
    const { pc, mem } = this;
    const a = mem[pc], b = mem[(pc + 1) & 0xffff];
    const result = (mem[b] - mem[a]) & 0xffff;
    if (b < ROM_SIZE) this.note = result >> 8;
    else if (b < HIDDEN) mem[b] = result;
    // c is read last, as in the hardware: an instruction can overwrite its own c
    this.pc = result === 0 || result >= 0x8000 ? mem[(pc + 2) & 0xffff] : (pc + 3) & 0xffff;
  }

  // Starts a frame with these buttons pressed. Those of player 2 end in a 2.
  nextFrame(pressed) {
    const held = BUTTONS.reduce((bits, name, i) => bits | pressed.has(name) << i + 8 | pressed.has(`${name}2`) << i, 0);
    this.setPad(held | (this.mem[PAD] & 0x80 ? 0 : FRAME));
  }
  setPad(word) { this.mem.fill(word, HIDDEN); }

  // Runs one frame, drawing each line into `out` as the beam goes over it. The CPU
  // never waits: the video reads its memory while the CPU is setting up an address. An unfinished program carries on next frame.
  runFrame(pressed = new Set(), out = null) {
    this.nextFrame(pressed);
    const { mem, idle } = this;
    let { pc } = this, cycle = this.late, count = 0, waiting = false;
    for (let line = 0; line < LINES; line++) {
      const end = (line + 1) * LINE_CYCLES, visible = line >= BLANK_LINES;
      while (cycle < end && !waiting) {        // the same as step(), several times faster
        const a = mem[pc], b = mem[(pc + 1) & 0xffff], result = (mem[b] - mem[a]) & 0xffff;
        if (b < ROM_SIZE) this.note = result >> 8;
        else if (b < HIDDEN) mem[b] = result;
        pc = result === 0 || result >= 0x8000 ? mem[(pc + 2) & 0xffff] : (pc + 3) & 0xffff;
        cycle += CYCLES;
        count++;
        waiting = pc === idle;
      }
      if (out && visible) renderLine(this.mem, line - BLANK_LINES, out);
    }
    this.pc = pc;
    this.used = cycle;
    this.count = count;
    this.late = waiting ? 0 : cycle - FRAME_CYCLES;
    this.overran = !waiting;
  }
}
