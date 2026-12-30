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

Words and addresses are 16 bits, results wrap and are compared as signed. The CPU runs at 1.79 MHz,
as the one of the NES, and takes 54 cycles per instruction: about 550 instructions per frame.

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
is in the same RAM as the program. The video reads it twice per cycle of the CPU, which uses it in
between, so the CPU never waits. A pixel is half a wave of the NTSC color, so the picture takes about
two thirds of the width of the TV, with black at both sides.

**Actors.** The game draws an actor by subtracting its picture from the screen, and erases it by adding
it back: what was behind comes back exactly, with no copy of the background. Both can go in any order,
so it erases and draws word by word. Over the scenery the colors add up. Actors use colors 1 to 7 and
the ropes are color 8, which is only brightness, so an actor on a rope just looks brighter there. The
actors that move are 12 pixels wide, or 4 words, and have a list of instructions with one for each word:
moving them is changing the addresses in it.

A color has 3 bits for the wave (6 phases of the NTSC color, or a constant) and one for more
brightness. `emu/video.js` lists what the circuit gives on an ideal TV with its tint turned by 10
degrees.

**Sound.** One voice, a square wave. Writing to the ROM does not change it: the high byte of the result
is loaded as the note. A note N sounds at 31,399 / (N + 1) Hz, from 123 Hz up, until the next one; 0 is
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

The game runs one step every two frames: 30 per second. In the automated games it reaches 28, as some
steps take longer: up to 8 frames when picking up a fruit, to draw the score. Wine is drawn in every
step and the Bolt in every second one. From power-on to the title there are 7 seconds of copying and
drawing.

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

The models in `src/` have no delays. In the whole computer one gate has another use: the one that
gives RAM_WE_N here gives SLOT_N there.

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

One 21.477 MHz oscillator gives everything: divided by 3, the pixels; by 6, the color; by 12, the CPU.
It only reaches one chip, U21, where three flip-flops in a ring give the color wave with 6 different delays. Each color picks one, and they also time the memory.
Resistors add it to the brightness, the sync and the burst.

`tests/board.test.js` simulates every chip with the delays of the datasheets of Texas Instruments,
listed in `tests/timing.js`. It runs a program and compares the memory, all the pixels of a frame and
the note with the emulator. It also checks that the data of each register is still before its clock.

- **All the chips are 74HC**, but the 4 that read the memories, which are 74HCT. With typical delays, a ROM
  of 70 ns and a RAM of 55 ns, all the data comes in time.
- With 15% more delay it still works, but some data comes up to 7 ns late for what the datasheets ask.
  With 30% more, and a RAM of 15 ns, all but the ring's comes in time, and that by 0.2 ns.
- With all the chips about as slow as they can be at 25 C, it needs a RAM of 15 ns, and some data comes
  up to 11 ns late. With all of them at their slowest up to 85 C, it fails.
- The least delays are hardly in the datasheets. With a guess of 35% of the typical ones, it works too.

Before building it:

- The memories only promise 2.4 V for a 1, and HC chips need 3.5 V. The 4 that read them, U5, U6, U9 and
  U29, are HCT for that reason: they need 2 V.
- The ROM has the times of an SST39SF010A, a 128 KB flash: with its top address line to ground, half is
  used. It only promises 0.4 mA, so the data bus has no resistors: a memory, the CPU or the buttons
  always drive it whole.
- On a breadboard, the oscillator goes right next to U21, with the shortest wires. The rest is slower, but
  the video still reads the RAM in 93 ns. Put a capacitor at each chip.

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
`.repeat a, b, 0..9` / `.endrepeat` (its lines once per value, which replaces every `?`, or `??` in a
`.repeat` inside another), and
`.graphics "file"`. The art format is described in `emu/asm.js`.

## Files

- `emu/`: the machine, video, assembler and page
- `programs/`: the game and its art
- `tests/`: unit tests, plus an automated player that wins both levels using only the buttons
- `src/`: the CPU and its chips in Spade
- `docs/`: the schematic of the whole computer, and the list of connections it is drawn from
- `rtl/subleq.v`: an early, untested 12-bit sketch of the CPU, replaced by `src/`
