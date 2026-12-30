// Drives the game through its buttons, and searches for button sequences that reach a goal.
import { Machine, PROGRAM, FRAME } from '../emu/machine.js';
import { MAP } from '../emu/video.js';
import { buildGame } from '../emu/build.js';

export const STATE = { TITLE: 0, LOADING: 1, PLAY: 2, PAUSED: 3, HIT: 4, CLEARED: 5, ENDED: 6 };
const game = buildGame();

export class Player {
  constructor() {
    // The RAM starts with garbage, as in a real machine
    this.m = new Machine(Uint16Array.from({ length: 0x10000 }, (_, i) => i * 40503), game.symbols.get('idle'));
    this.m.mem.set(game.rom);
    this.bootFrames = 0;
    do { this.m.runFrame(); this.bootFrames++; } while (this.m.overran && this.bootFrames < 100);
    this.peak = 0;        // most instructions used by any single frame
    this.peakPlay = 0;    // the same, only while playing
    this.overruns = 0;
    this.wait(2);
  }
  get(name) { return (this.m.mem[game.symbols.get(name)] << 16) >> 16; }
  address(name) { return game.symbols.get(name); }
  put(name, value) { this.m.mem[this.address(name)] = value; }
  get state() { return this.get('state'); }
  text(row) {
    const tiles = [...this.m.mem.slice(MAP + row * 32, MAP + row * 32 + 32)];
    return String.fromCharCode(...tiles.map(t => t < 128 ? t : 32)).trim();   // letters only
  }
  frame(...buttons) {
    const playing = this.state === STATE.PLAY;
    this.m.runFrame(new Set(buttons));
    this.peak = Math.max(this.peak, this.m.used);
    if (playing) this.peakPlay = Math.max(this.peakPlay, this.m.used);
    if (this.m.overran) this.overruns++;
  }
  wait(n, ...buttons) { for (let i = 0; i < n; i++) this.frame(...buttons); }
  tap(button) { this.frame(button); this.frame(); }
  until(state, limit = 400) {
    for (let i = 0; this.state !== state; i++) {
      if (i === limit) throw new Error(`state ${state} not reached, still in ${this.state}`);
      this.frame();
    }
  }
  start() { this.tap('START'); this.until(STATE.PLAY); }

  // Snapshots skip the graphics and the unused memory, which never change.
  save() {
    const { mem, pc } = this.m;
    return { pc, code: mem.slice(PROGRAM, game.end), video: mem.slice(MAP, MAP + 0x520), io: mem.slice(FRAME, FRAME + 9) };
  }
  restore({ pc, code, video, io }) {
    this.m.pc = pc;
    this.m.mem.set(code, PROGRAM); this.m.mem.set(video, MAP); this.m.mem.set(io, FRAME);
  }

  // Breadth-first search over 8-frame moves. Leaves the machine at the goal.
  search(goal, maxStates = 60000) {
    const moves = [[], ['RIGHT'], ['LEFT'], ['UP'], ['DOWN'], ['RIGHT', 'B'], ['LEFT', 'B'],
      ['A'], ['RIGHT', 'A'], ['LEFT', 'A'], ['RIGHT', 'B', 'A'], ['LEFT', 'B', 'A']];
    const lives = this.get('lives');
    const key = () => ['wine_x', 'wine_y'].map(n => this.get(n) >> 5)
      .concat(this.get('speed_y') >> 4, this.get('climbing'), this.get('fruit'), this.get('stun') >> 3, this.get('squeezed'), this.get('bolt_falling'), this.get('bolt_at'), this.get('bolt_step')).join();
    let layer = [this.save()];
    const seen = new Set([key()]);
    while (layer.length) {
      const next = [];
      for (const from of layer) for (const move of moves) {
        this.restore(from);
        for (let i = 0; i < 8 && this.state === STATE.PLAY; i++) this.frame(...(i ? move.filter(b => b !== 'A') : move));
        if (goal()) return seen.size;
        if (this.state !== STATE.PLAY || this.get('lives') !== lives) continue;
        const k = key();
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(this.save());
        if (seen.size > maxStates) throw new Error('goal not found');
      }
      layer = next;
    }
    throw new Error('goal is unreachable');
  }

  // Test shortcuts: put Wine on a cell with the Bolt out of the way, and load a level directly.
  place(column, row) {
    this.put('bolt_y', 15 * 256); this.put('bolt_step', 0); this.put('bolt_left', 30000);
    this.put('wine_x', column * 256); this.put('wine_y', row * 256);
    this.wait(5);
  }
  startLevel(n) {
    this.start();
    this.m.mem[game.symbols.get('level')] = n;
    this.tap('SELECT');
    this.until(STATE.PLAY);
    this.peakPlay = 0;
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
