// Drives the game through its buttons, and searches for button sequences that reach a goal.
import { Machine, PROGRAM, PAD, CYCLES, FRAME_CYCLES } from '../emu/machine.js';
import { SCREEN } from '../emu/video.js';
import { buildGame } from '../emu/build.js';

export const STATE = { TITLE: 0, LOADING: 1, PLAY: 2, PAUSED: 3, HIT: 4, CLEARED: 5, ENDED: 6 };
const game = buildGame();
const IDLE = game.symbols.get('idle'), NEXT = game.symbols.get('next');
const letters = new Map(Array.from({ length: 59 }, (_, i) => {
  const at = game.symbols.get('GLYPHS') + i * 16;
  return [[...game.image.slice(at, at + 16)].map(w => -w & 0xffff).join(), String.fromCharCode(32 + i)];
}).reverse());   // the unused ones look like the space, which goes last

export class Player {
  constructor() {
    // The RAM starts with garbage, as in a real machine
    this.m = new Machine(Uint16Array.from({ length: 0x10000 }, (_, i) => i * 40503));
    this.m.mem.set(game.rom);
    this.cycle = 0;       // of this frame
    this.steps = 0;       // steps played, and the frames they took
    this.frames = 0;
    this.worst = 0;       // most frames of a step
    this.bootFrames = this.run(new Set());
    this.wait(2);
  }
  // Runs to the end of a step of the game, and returns how many frames began
  run(held) {
    const { m } = this;
    let frames = 0;
    do {
      if (this.cycle >= FRAME_CYCLES) { this.cycle -= FRAME_CYCLES; m.nextFrame(held); frames++; }
      m.step();
      this.cycle += CYCLES;
      if (m.pc === IDLE) { this.cycle = FRAME_CYCLES; this.idled = true; }   // waits for the next frame
      if (frames > 3000) throw new Error('the game hangs');
    } while (m.pc !== NEXT || this.waiting());
    return frames;
  }
  // The game goes through `next` again and again until it is time for a step
  waiting() { const was = this.idled; this.idled = false; return was; }
  get(name) { return (this.m.mem[game.symbols.get(name)] << 16) >> 16; }
  address(name) { return game.symbols.get(name); }
  put(name, value) { this.m.mem[this.address(name)] = value; }
  get state() { return this.get('state'); }
  // Reads a row of 8x8 letters from the pixels
  text(row) {
    let text = '';
    for (let col = 0; col < 32; col++) {
      const tile = [];
      for (let y = 0; y < 8; y++) tile.push(...this.m.mem.slice(SCREEN + (row * 8 + y) * 64 + col * 2).slice(0, 2));
      text += letters.get(tile.join()) ?? ' ';
    }
    return text.trim();
  }
  // The words from line `from` to 240 of the screen, without the actors: takes away their pictures
  scenery(from) {
    const mem = this.m.mem.slice();
    for (const actor of ['wine_box', 'bolt_box', 'popup_box', 'bottle_box']) {
      const at = mem[this.address(actor)], picture = mem[this.address(actor) + 1];
      for (let i = 0; i < 64; i++) mem[at + Math.floor(i / 4) * 64 + i % 4] += mem[picture + i];
    }
    return mem.slice(SCREEN + from * 64, SCREEN + 240 * 64);
  }
  shown(actor) { return this.m.mem[this.address(actor) + 1] !== this.address('SPR_NOTHING'); }
  // Where an actor was last drawn, in pixels
  box(name) {
    const at = this.get(name) & 0xffff;
    return [(at - SCREEN) % 64 * 4, (at - SCREEN) >> 6];
  }
  // Runs one step of the game, usually two frames
  step(...buttons) {
    const playing = this.state === STATE.PLAY, frames = this.run(new Set(buttons));
    if (!playing || this.state !== STATE.PLAY) return;
    this.steps++;
    this.frames += frames;
    this.worst = Math.max(this.worst, frames);
  }
  get speed() { return this.steps / this.frames * 60; }   // steps per second
  wait(n, ...buttons) { for (let i = 0; i < n; i++) this.step(...buttons); }
  tap(button) { this.step(button); this.step(); }
  until(state, limit = 400) {
    for (let i = 0; this.state !== state; i++) {
      if (i === limit) throw new Error(`state ${state} not reached, still in ${this.state}`);
      this.step();
    }
  }
  start() { this.tap('START'); this.until(STATE.PLAY); }

  // Snapshots skip the video: nothing in the rules depends on it.
  save() {
    const { mem, pc } = this.m;
    return { pc, cycle: this.cycle, code: mem.slice(PROGRAM, game.end), io: mem[PAD] };
  }
  restore({ pc, cycle, code, io }) {
    this.m.pc = pc; this.cycle = cycle;
    this.m.mem.set(code, PROGRAM); this.m.setPad(io);
  }

  // Breadth-first search over 4-step moves, and then plays the moves it found.
  search(goal, maxStates = 60000) {
    const moves = [[], ['RIGHT'], ['LEFT'], ['UP'], ['DOWN'],
      ['RIGHT', 'A'], ['LEFT', 'A'], ['RIGHT', 'B', 'A'], ['LEFT', 'B', 'A']];
    const lives = this.get('lives');
    const key = () => ['wine_x', 'wine_y'].map(n => this.get(n) >> 6)
      .concat(this.get('speed_y') >> 5, this.get('climbing'), this.get('fruit'), this.get('stun') >> 3, this.get('squeezed'), this.get('bolt_falling'), this.get('bolt_at'), this.get('bolt_step')).join();
    const memory = this.m.mem.slice(), start = this.save();
    let layer = [{ at: start, last: null }];
    const play = move => {
      for (let i = 0; i < 4 && this.state === STATE.PLAY; i++) this.step(...(i ? move.filter(b => b !== 'A') : move));
    };
    const { steps, frames, worst } = this;
    const seen = new Set([key()]);
    while (layer.length) {
      const next = [];
      for (const from of layer) for (const move of moves) {
        this.restore(from.at);
        play(move);
        const last = { move, before: from.last };
        if (goal()) {
          const path = [];
          for (let step = last; step; step = step.before) path.unshift(step.move);
          this.m.mem.set(memory); this.restore(start);
          Object.assign(this, { steps, frames, worst });
          path.forEach(play);
          if (!goal()) throw new Error('the moves do not reach the goal again');
          return seen.size;
        }
        if (this.state !== STATE.PLAY || this.get('lives') !== lives) continue;
        const k = key();
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ at: this.save(), last });
        if (seen.size > maxStates) throw new Error('goal not found');
      }
      layer = next;
    }
    throw new Error('goal is unreachable');
  }

  // Test shortcuts: put Wine on a cell with the Bolt out of the way, and load a level directly.
  place(column, row) {
    this.put('bolt_y', 15 * 256); this.put('bolt_step', 0); this.put('bolt_left', 30000);
    this.put('speed_y', 0); this.put('wine_x', column * 256); this.put('wine_y', row * 256);
    this.wait(5);
  }
  restart() { this.tap('START'); this.tap('B'); }
  startLevel(n) {
    this.start();
    this.m.mem[game.symbols.get('level')] = n;
    this.restart();
    this.until(STATE.PLAY);
  }

  finishLevel() {
    while (this.get('fruit') > 0) {
      const left = this.get('fruit');
      // Only count a fruit once safely landed: one of them hangs over a pit.
      this.search(() => this.get('fruit') < left && (this.get('grounded') > 0 || this.get('climbing') > 0));
    }
    this.search(() => this.state === STATE.CLEARED);
  }
}
