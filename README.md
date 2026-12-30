# BondiBit

A computer whose CPU has **one instruction**, emulated in the browser and written in the hardware
language [Spade](https://spade-lang.org), and *Bolts & Wine*, a color
platform game written for it. Level 1 follows round 1 of Nuts & Milk (Hudson Soft, 1984); the
characters, art and code are original.

    npm start     # then open http://localhost:8123/
    npm test      # needs Node only; the CPU tests also need Swim and Icarus Verilog, or are skipped
    npm run chips # the chips of the CPU

| Key | Button | In the game |
|---|---|---|
| Arrows | D-pad | walk, climb ropes, move hand over hand along bridges |
| X | A | jump; wake up when stunned |
| Z | B | run |
| Enter | START | begin, pause |
| Shift | SELECT | restart the level |

Collect all the fruit (800 points each), then join the Bottle at home for what is left of
the bonus. Walking off one side of the screen brings you back on
the other. Dropping onto a spring bounces you up to the ropes. Jumping over
the Bolt earns 200. Water and the Bolt cost a life and
restart the level; a fall of more than four cells stuns you.

## The machine

    subleq a, b, c      mem[b] -= mem[a];  if the result is <= 0, jump to c

Words and addresses are 16 bits, results wrap and are compared as signed. A 25.175 MHz clock at
6 cycles per instruction gives 70,000 instructions per frame, which the emulator enforces.

| Address | Contents |
|---|---|
| `0x0000-0x3FFF` | ROM, 32 KB; execution starts at 0 |
| `0x4000-0xDFFF` | RAM: code, from its first word, and variables |
| `0xE000-0xEFFF` | 512 tiles (256 background, 256 sprite) of 8 rows, 2 bits per pixel |
| `0xF000-0xF3BF` | 32x30 tile map: `tile + 256 * palette` |
| `0xF400-0xF4FF` | 64 sprites: Y, X, `tile + 256 * palette`, horizontal flip. The first 8 on a line are drawn |
| `0xF500-0xF51F` | 4 background and 4 sprite palettes of 4 NES color codes; the first is the backdrop |
| `0xFF00` | Frame number, read-only |
| `0xFF01-0xFF08` | A, B, SELECT, START, up, down, left, right: 0 or 1, read-only |

The top two address bits are 0 only in the ROM, and the top three are 1 only in the devices.

**Boot.** The RAM starts with garbage and programs rewrite their own code, so they run from RAM.
A loop that copies must rewrite itself too, which the ROM cannot do. So the ROM writes a small
copying loop into RAM with straight code, fills in the addresses of each block of the program, and
jumps to it. Data is stored negated, because copying is subtracting from zero. `emu/rom.js` builds
the ROM.

The video reads memory as each frame starts, so a program has the whole frame to prepare the next.

## The CPU

`src/main.spade` is the CPU in hardware: a wiring diagram of **19 chips** of the 74HC family, with
no other logic. It works on one bit at a time. `src/chips.spade` models each chip with the pins of
its datasheet.

| Chips | | Used for |
|---|---|---|
| 2 | 74HC595 shift register | program counter |
| 2 | 74HC595 shift register | operand and result |
| 2 | 74HC574 register | target address |
| 1 | 74HC151 selector | one bit of the memory's byte |
| 1 | 74HC283 adder | subtraction, and program counter + 1 |
| 2 | 74HC74 flip-flops | the two carries, and the jump |
| 1 | 74HC153 selector | the jump, and the next program counter |
| 2 | 74HC161 counter | bit and step |
| 1 | 74HC139 decoder | loading and showing each byte |
| 5 | 74HC00, 02, 14, 32, 86 gates | control, clock and reset |

The oscillator, reset button, RAM, boot ROM and everything around them are not included. The models
have no delays, so the speed the real chips can reach is still to be checked.

The memory is outside: an asynchronous 8-bit RAM of 128 KB, with the low byte of each word first.
Programs still see 16-bit words. An instruction makes 6 accesses in 54 cycles: read `a` (2),
`mem[a]` (16), `b` (2), `mem[b]` (16), write `mem[b]` (2), read `c` (16). As `c` is read last, an
instruction can overwrite its own `c`.

At that rate the emulator's 70,000 instructions per frame are out of reach, but the game rarely
needs more than 2,000 while playing: about 6.5 MHz. The heaviest frames would take longer.

The tests simulate it next to the emulator, on random memory and on 60,000 instructions of level 1.
They check the address and enables in every cycle, and all the data written.

## The assembler

Every macro expands to SUBLEQ triples and nothing else. `;` starts a comment, `#n` is a constant,
and `@name` is a label local to its `.sub`.

| Macro | Effect |
|---|---|
| `SUBLEQ a, b[, c]` | the instruction itself; without `c` it always continues |
| `CLR b`, `MOV a, b`, `NEG a, b` | `b = 0`, `b = a`, `b = -a` |
| `ADD a, b`, `SUB a, b` | `b += a`, `b -= a` |
| `JMP to` | jump |
| `JEQ JNE JLT JLE JGT JGE a[, b], to` | jump comparing `a` with `b`, or with zero. `a - b` must fit in 16 bits |
| `LOAD p, b`, `STORE a, p` | `b = mem[p]`, `mem[p] = a`, by rewriting their own operands |
| `CALL sub`, `RET` | subroutines, without recursion |

Directives: `.equ NAME value`, `.org address`, `.word a, b`, `.fill count, value`, `.text "ABC"`
(ends with a zero), `.legend 'c' value` with `.cells "..."`, `.sub name` / `.endsub`, and
`.graphics "file"`. The art format is described in `emu/asm.js`.

## Files

- `emu/`: the machine, video, assembler and page
- `programs/`: the game and its art
- `tests/`: unit tests, plus an automated player that wins both levels using only the buttons
- `src/`: the CPU and its chips in Spade
- `rtl/subleq.v`: an early, untested 12-bit sketch of the CPU, replaced by `src/`
