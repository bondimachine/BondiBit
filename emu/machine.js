// The computer: a CPU with one instruction, 64K words of memory and a joystick.
//
//   subleq a, b, c:   mem[b] -= mem[a];  if the result is <= 0, jump to c
//
// Words and addresses are 16 bits; results wrap around and are compared as signed.
// The first 16K words are ROM, where execution starts, and the last 8K are for devices.

export const ROM_SIZE = 0x4000;
export const PROGRAM = 0x4000; // RAM, up to the devices
export const DEVICES = 0xe000; // see video.js
export const FRAME = 0xff00; // frame number, read-only
export const BUTTONS = ['A', 'B', 'SELECT', 'START', 'UP', 'DOWN', 'LEFT', 'RIGHT']; // FRAME+1...
const LAST_IO = FRAME + BUTTONS.length;

// 25.175 MHz / 59.94 frames per second / 6 cycles per instruction
export const FRAME_BUDGET = 70000;

export class Machine {
  // idle: address of the program's "wait for the next frame" loop. Reaching it ends the
  // frame early, which saves host time and tells us how much of the budget was used.
  constructor(image, idle = -1) {
    this.mem = new Uint16Array(0x10000);
    this.mem.set(image);
    this.idle = idle;
    this.pc = 0;
    this.used = 0;
    this.overran = false;
  }

  step() {
    const { mem, pc } = this;
    const a = mem[pc], b = mem[(pc + 1) & 0xffff];
    const result = (mem[b] - mem[a]) & 0xffff;
    if (b >= ROM_SIZE && (b < FRAME || b > LAST_IO)) mem[b] = result;
    // c is read last, as in the hardware: an instruction can overwrite its own c
    this.pc = result === 0 || result >= 0x8000 ? mem[(pc + 2) & 0xffff] : (pc + 3) & 0xffff;
  }

  setButtons(pressed) {
    BUTTONS.forEach((name, i) => { this.mem[FRAME + 1 + i] = pressed.has(name) ? 1 : 0; });
  }

  // Runs one frame's worth of instructions. An unfinished program carries on next frame.
  runFrame(pressed = new Set()) {
    this.setButtons(pressed);
    this.mem[FRAME]++;
    let n = 0;
    do { this.step(); n++; } while (this.pc !== this.idle && n < FRAME_BUDGET);
    this.used = n;
    this.overran = this.pc !== this.idle;
  }

}
