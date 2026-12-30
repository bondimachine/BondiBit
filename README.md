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
| Z in the pause | B | restart the level |

Collect all the fruit (800 points each), then join the Bottle at home for what is left of
the bonus. Walking off one side of the screen brings you back on
the other. Dropping onto a spring bounces you up to the ropes. Jumping over
the Bolt earns 200. Water and the Bolt cost a life and
restart the level; a fall of more than four cells stuns you.

## The machine

    subleq a, b, c      mem[b] -= mem[a];  if the result is <= 0, jump to c

Words and addresses are 16 bits, results wrap and are compared as signed. One 5.37 MHz clock runs
both the CPU, at 54 cycles per instruction, and the pixels: about 1,650 instructions per frame.

| Address | Contents |
|---|---|
| `0x0000-0x7FFF` | ROM, 64 KB: execution starts at 0; pictures, levels, texts and tunes. Writing to it plays a note |
| `0x8000-0xBFFF` | RAM, 32 KB: code, from its first word, and variables |
| `0xC000-0xFBFF` | the picture |
| `0xFC00-0xFFFF` | the buttons, read-only: the same word at every address |

Both bytes of that word have a bit for each button, 1 while it is down. From the lowest: A, B, START, up,
down, left and right. The highest is FRAME, which switches in each frame. The game reads the word once
and splits it by subtracting each bit, from the highest.

**Video.** 256x240 pixels in 15 fixed colors and black, with no tiles or sprites: the CPU draws
everything. A word is 4 pixels, the leftmost in its lowest bits, and a line is 64 words. The picture
is in the same RAM as the program. The video reads it while the CPU is still setting up its next
address, so the CPU never waits.

**Actors.** The game draws an actor by subtracting its picture from the screen, and erases it by adding
it back: what was behind comes back exactly, with no copy of the background. Both can go in any order,
so it erases and draws line by line. Over the scenery the colors add up. Actors use colors 1 to 7 and
the ropes are color 8, which is only brightness, so an actor on a rope just looks brighter there.

A color has 3 bits for the wave (6 phases of the NTSC color, or a constant) and one for more
brightness. `emu/video.js` lists what the circuit gives on an ideal TV with its tint turned by 10
degrees.

**Sound.** One voice, a square wave. Writing to the ROM does not change it: the high byte of the result
is loaded as the note. A note N sounds at 23,550 / (N + 1) Hz, from 92 Hz up, until the next one; 0 is
silence. High notes are far apart, so they are less in tune. With a 0 in the ROM at `SOUND`, and the
note negated and in the high byte at `n`, one instruction plays it: `SUBLEQ n, SOUND`. The game does
that once per frame at most: the effects cover the music, which keeps its place. In the browser it is
heard after the first key.

**Boot.** The RAM starts with garbage and programs rewrite their own code, so they run from RAM.
A loop that copies must rewrite itself too, which the ROM cannot do. So the ROM writes a small
copying loop into RAM with straight code, fills in the addresses of each block of the program, and
jumps to it. That code is stored negated, because copying is subtracting from zero. Pictures, levels
and texts are never copied: an instruction can read its `a` straight from the ROM. `emu/rom.js`
builds the ROM.

The game draws one actor per frame, in turns, and runs one step per frame. In the automated games it
loses about 1 frame in 80, never more than 2 in a row.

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

**[Schematic](docs/schematic.svg)**, with every connection and pin number. It is drawn from
`docs/netlist.js` by `npm run schematic`, and the tests run programs on that same list.

The models in `src/` have no delays. 74HC is the name of each chip here, but a real one needs faster
families: see below.

The memory is outside the CPU: asynchronous and of 8 bits, with the low byte of each word first.
Programs still see 16-bit words. An instruction makes 6 accesses in 54 cycles: read `a` (2),
`mem[a]` (16), `b` (2), `mem[b]` (16), write `mem[b]` (2), read `c` (16). As `c` is read last, an
instruction can overwrite its own `c`.

The tests simulate it next to the emulator, on random memory and on 60,000 instructions of level 1.
They check the address and enables in every cycle, and all the data written.

## The rest of the computer

22 more chips and 2 memories: **41 chips in all**. They only exist as the list of connections in
`docs/netlist.js`, the same one the schematic is drawn from.

| Chips | Used for |
|---|---|
| 5 | clocks, position of the beam |
| 4 | sharing the RAM between the beam and the CPU |
| 2 | from a byte to one pixel |
| 2 | color wave, sync and burst |
| 1 | buttons |
| 3 | sound |
| 5 | gates, also for picking a memory |

The memories are a 64 KB ROM and a 128 KB RAM, of which half is used: 32 KB for the program and 32 KB
for the picture.

One 21.477 MHz oscillator gives everything: divided by 4, the pixels and the CPU; by 6, the color.
Three flip-flops in a ring give the color wave with 6 different delays, and each color picks one.
Resistors add it to the brightness, the sync and the burst.

`tests/board.test.js` simulates every chip with the delays of the datasheets of Texas Instruments,
listed in `tests/timing.js`. It runs a program and compares the memory, all the pixels of a frame and
the note with the emulator. It also checks that the data of each register is still before its clock.

- **74HC is too slow** for the whole computer, even with typical delays. It only works at half speed,
  which is not a TV picture.
- **34 chips are of faster families** (AC, ACT, AHC, LV) with the same pins, and 7 are 74HC. The
  schematic names the part of each one. With all of them at their slowest up to 85 C, a ROM of 55 ns
  and a RAM of 15 ns, it works and all the data comes in time, even with 5% more
  delay. With 10% more it still runs, but some data comes 1 ns late for what the datasheets ask. A ROM
  of 70 ns fails.
- The least delays are hardly in the datasheets. With a guess of 35% of those, it works too.

Before building it:

- The memories only promise 2.4 V for a 1, and AC and HC chips need 3.5 V. The 4 that read them, U5,
  U6, U9 and U29, are ACT for that reason: they need 2 V.
- The ROM has the times of an SST39SF010A, a 128 KB flash: with its top address line to ground, half is
  used. It only promises 0.4 mA, so the data bus has no resistors: a memory, the CPU or the buttons
  always drive it whole.
- AC chips switch fast: they need short wires, a ground plane and a capacitor at each one, so not a
  breadboard.

Not simulated: the wires, and the levels of the video and audio outputs. The frame sync
is 4 lines with no pulses inside, as in many home computers: simpler than the standard.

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

Directives: `.equ NAME value`, `.org address`, `.rom` / `.ram` (where what follows goes; code must be
in RAM), `.word a, b`, `.fill count, value`, `.text "ABC"`
(ends with a zero), `.legend 'c' value` with `.cells "..."`, `.sub name` / `.endsub`,
`.repeat a, b, c` / `.endrepeat` (its lines once per value, which replaces every `?`), and
`.graphics "file"`. The art format is described in `emu/asm.js`.

## Files

- `emu/`: the machine, video, assembler and page
- `programs/`: the game and its art
- `tests/`: unit tests, plus an automated player that wins both levels using only the buttons
- `src/`: the CPU and its chips in Spade
- `docs/`: the schematic of the whole computer, and the list of connections it is drawn from
- `rtl/subleq.v`: an early, untested 12-bit sketch of the CPU, replaced by `src/`
