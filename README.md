# BondiBit

A computer whose CPU has **one instruction**, emulated in the browser and written in the hardware
language [Spade](https://spade-lang.org), and *Bolts & Wine*, a color
platform game written for it. Level 1 follows round 1 of Nuts & Milk (Hudson Soft, 1984); the
characters, art and code are original.

    npm start     # then open http://localhost:8123/
    npm test      # needs Node only; the CPU tests also need Swim and Icarus Verilog, or are skipped
    npm run gates # size of the CPU; needs Swim and Yosys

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
| `0x0000-0x7FFF` | Code and variables; execution starts at 0 |
| `0x8000-0x8FFF` | 512 tiles (256 background, 256 sprite) of 8 rows, 2 bits per pixel |
| `0x9000-0x93BF` | 32x30 tile map: `tile + 256 * palette` |
| `0x9400-0x94FF` | 64 sprites: Y, X, `tile + 256 * palette`, horizontal flip. The first 8 on a line are drawn |
| `0x9500-0x951F` | 4 background and 4 sprite palettes of 4 NES color codes; the first is the backdrop |
| `0xFF00` | Frame number, read-only |
| `0xFF01-0xFF08` | A, B, SELECT, START, up, down, left, right: 0 or 1, read-only |

The video reads memory as each frame starts, so a program has the whole frame to prepare the next.

## The CPU

`src/main.spade` is the CPU in hardware. The memory is outside, with one port and registered reads.
An instruction makes 6 memory accesses, one per cycle: read `a`, `mem[a]`, `b`, `mem[b]`, write
`mem[b]`, read `c`. As `c` is read last, an instruction can overwrite its own `c`.

It has 56 flip-flops and 372 logic gates (AND, OR, XOR, NOT and 2-input multiplexers), or 144 LUTs
on an iCE40 and 133 on an ECP5, as counted by Yosys 0.72.

The tests simulate it next to the emulator, on random memory and on 600,000 instructions of the
game, and compare the address and data of every access.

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
- `src/`: the CPU in Spade
- `rtl/subleq.v`: an early, untested 12-bit sketch of the CPU, replaced by `src/`
