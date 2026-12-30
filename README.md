# BondiBit

A computer whose CPU has **one instruction**, emulated in the browser and written in the hardware
language [Spade](https://spade-lang.org), and *Bolts & Wine*, a color
platform game written for it. Level 1 follows round 1 of Nuts & Milk (Hudson Soft, 1984); the
characters, art and code are original.

There are three more games, at http://localhost:8123/emu/?game=glug, http://localhost:8123/emu/?game=beetle and
http://localhost:8123/emu/?game=frost.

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

## GLUG!

You are Gota, a plumber in a pointed raincoat. A beetle, a rubber duck and an old sock keep coming out
of the drain. Its characters, art, rooms and tunes are original. X jumps, Z runs and Enter pauses.
On the title, Enter starts a game for one, and Z (B) one for two: the other player is Boya, a small diver.

| | Move | Jump | Run |
|---|---|---|---|
| Gota | left and right arrows | X or `.` | Z or `,` |
| Boya | A and D | G | F |

- Hit a ledge from below to tip over what is on it (50 points), and touch it to flush it (500).
- After 5 seconds it gets up, red and twice as fast.
- Whatever walks off the floor comes out of the drain again.
- The soap (200) makes all of them slip for 4 seconds: any of them can be flushed then.
- There are 3 rooms, again and again. Each time there is one more to flush, from 3 up to 9, and from the
  fourth on they are all fast from the start.

Gota moves in every step, but only one of the three critters does, in turns. With two players there are
5 lives for both, and only two critters at once: Boya is drawn with the routine of the third one, as
there is no RAM left for another. Each step then takes 4 frames, not 2, and everything goes further in it:
the game is about as fast, but less smooth. It reaches 14 steps per second of the 15 it should.

## Beetle Town

A top-view driving game for one or two. You guard the fuel pump in the middle of the map, and rival cars
come in from the four corners. Everybody fights with the horn. Its maps, cars, art and tunes are original.
Each level starts with a short tune, and then there are only sound effects.
On the title, Enter starts a game for one, and Z (B) one for two.

| | Drive | Honk |
|---|---|---|
| Player 1 | arrows | X or `.` |
| Player 2 | W, A, S and D | G |

- A honk flies up to 5 cells. The first one cracks a wall, and the second one breaks it.
- Rocks send it back, once: then it can hit its own driver. It flies over water, and fog swallows it.
- A rival is worth 200 points. From the second level on, every third one is purple and takes 2 honks.
- You lose if a rival honks at the pump, or without lives: 3, or 5 for both players.
- Every second rival that you stop leaves a gift where it was. Drive over it to take it. There is only
  one at a time, and they come in this order:

  | Gift | What it does |
  |---|---|
  | Big horn | honks fly 8 cells and break a wall at once, until a life is lost |
  | Padlock | honks do nothing to the pump for about 13 seconds |
  | Red light | the rivals stop for about 7 seconds |
  | Bubble | nothing hurts you for about 10 seconds |
  | Spare wheel | one more life |
  | Tow hook | takes away all the rivals on the map |

- There are 5 maps, again and again, with 6 rivals in the first level and 2 more in each one, up to 20.

There are three rivals at once, or two with two players. Only the players have a fast drawing routine of
their own, as there is no RAM for more, so it runs at about 22 steps per second, or 14 with two players.

## Frost Alpinist

A climbing game for one or two. Nilo climbs a mountain of ice, and Uma with them. Its characters, art, screens and
tunes are original. On the title, Enter starts a game for one, and Z (B) one for two.

| | Move | Jump | Pickaxe |
|---|---|---|---|
| Nilo | left and right arrows | X or `.` | Z or `,` |
| Uma | A and D | G | F |

- Hit the ice from below to break it (10 points), and go up through the hole. Reaching the highest floor
  takes you to the next screen (500).
- A stoat that comes to a hole turns back, and soon the hole is whole again.
- Swing the pickaxe at a stoat, or break the ice under it (400). Touching it costs a life.
- Every fourth screen is a summit: jump and catch the snow owl (3000). The berries are worth 300.
- There are 3 mountains, again and again. From the second one on, the stoats and the owl are twice as fast.

With two players there are 5 lives for both, and only two stoats: Uma is drawn with the routine of the third
one. The program takes all the RAM there is for it but 30 words.

## The machine

    subleq a, b, c      mem[b] -= mem[a];  if the result is <= 0, jump to c

Words and addresses are 16 bits, results wrap and are compared as signed. The CPU runs at 1.79 MHz,
as the one of the NES, and takes 54 cycles per instruction: about 550 instructions per frame.

| Address | Contents |
|---|---|
| `0x0000-0x7FFF` | ROM, 64 KB: execution starts at 0; pictures, levels, texts and tunes. Writing to it plays a note |
| `0x8000-0xBFFF` | RAM, 32 KB: code, from its first word, and variables |
| `0xC000-0xFBFF` | the picture |
| `0xFC00-0xFFFF` | the buttons of both players, read-only: the same word at every address |

The high byte of that word is player 1 and the low one player 2, with a bit for each button, 1 while it is down. From the lowest: A, B, START, up,
down, left and right. The highest of both is FRAME, which switches in each frame. The game reads the word once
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

23 more chips and 2 memories: **42 chips in all**. They only exist as the list of connections in
`docs/netlist.js`, the same one the schematic is drawn from.

| Chips | Used for |
|---|---|
| 5 | clocks, position of the beam |
| 4 | sharing the RAM between the beam and the CPU |
| 2 | from a byte to one pixel |
| 2 | color wave, sync and burst |
| 2 | buttons of two players |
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
- `programs/`: the games and their art
- `tests/`: unit tests, plus an automated player that wins both levels using only the buttons
- `src/`: the CPU and its chips in Spade
- `docs/`: the schematic of the whole computer, and the list of connections it is drawn from
- `rtl/subleq.v`: an early, untested 12-bit sketch of the CPU, replaced by `src/`
