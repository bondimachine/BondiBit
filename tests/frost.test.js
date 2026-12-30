import test from 'node:test';
import assert from 'node:assert/strict';
import { Machine, CYCLES, FRAME_CYCLES } from '../emu/machine.js';
import { buildGame } from '../emu/build.js';

const PLAY = 2, HIT = 4, ENDED = 6, GONE = 0, WALKING = 1;
const EMPTY = 0, ICE = 1, GROUND = 13 * 256, game = buildGame('frost');

class Frost {
  constructor(start = 'START') {
    // The RAM starts with garbage, as in a real machine
    this.m = new Machine(Uint16Array.from({ length: 0x10000 }, (_, i) => i * 40503), game.symbols.get('idle'));
    this.m.mem.set(game.rom);
    this.run(700);
    this.run(6, start);
    this.until(() => this.get('state') === PLAY);
  }
  frame(...buttons) { this.m.runFrame(new Set(buttons)); }
  // Runs one frame and returns how many steps of the game began in it
  steps(...buttons) {
    const { m } = this;
    let steps = 0;
    m.nextFrame(new Set(buttons));
    for (this.cycle = (this.cycle ?? FRAME_CYCLES) - FRAME_CYCLES; this.cycle < FRAME_CYCLES; this.cycle += CYCLES) {
      m.step();
      if (m.pc === game.symbols.get('step')) steps++;
      if (m.pc === m.idle) this.cycle = FRAME_CYCLES - CYCLES;
    }
    return steps;
  }
  // Also finishes the step, as in the middle of one the variables of the two players are swapped
  run(frames, ...buttons) {
    for (let i = 0; i < frames; i++) this.frame(...buttons);
    while (this.m.pc !== this.m.idle) this.m.step();
  }
  until(done, limit = 1000, ...buttons) {
    for (let i = 0; !done(); i++) { assert.ok(i < limit, 'it never happens'); this.run(1, ...buttons); }
  }
  get(name) { return (this.m.mem[game.symbols.get(name)] << 16) >> 16; }
  set(values) { for (const name in values) this.m.mem[game.symbols.get(name)] = values[name]; }
  cell(column, row) { return (this.m.mem[game.symbols.get('grid') + row * 18 + column + 1] << 16) >> 16; }
  get score() { return Number(String.fromCharCode(...this.m.mem.slice(game.symbols.get('score')).slice(0, 6))); }
  // No stoats for a long while
  alone() { this.set({ c1_state: GONE, c2_state: GONE, c3_state: GONE, c1_time: 30000, c2_time: 30000, c3_time: 30000 }); }
  // Leaves only the stoat of the floor of row 11, standing on this column
  stoat(column) {
    this.alone();
    this.set({ c2_state: WALKING, c2_x: column * 256, c2_y: 10 * 256, c2_part: 0, c2_dir: 1, c2_speed: 32,
      c2_at: game.symbols.get('grid') + 10 * 18 + column + 1 });
  }
}

test('jumping breaks the ice, and the next jump goes up through the hole', () => {
  const g = new Frost();
  g.alone();
  g.set({ hero_x: 7 * 256 });
  assert.equal(g.cell(7, 11), ICE);
  g.run(30, 'A');
  assert.equal(g.cell(7, 11), EMPTY);
  assert.equal(g.score, 10);
  g.run(30);
  assert.equal(g.get('hero_y'), GROUND);
  g.run(6, 'A');
  g.until(() => g.get('hero_y') < 10 * 256, 30);
  g.until(() => g.get('grounded') > 0, 60, 'RIGHT');
  assert.equal(g.get('hero_y'), 10 * 256);
});

test('a stoat turns back at a hole, which is whole again later', () => {
  const g = new Frost();
  g.alone();
  g.set({ hero_x: 7 * 256 });
  g.run(30, 'A');
  g.run(30);
  g.stoat(5);
  g.set({ safe: 30000, hero_x: 256 });
  g.until(() => g.get('patch_left') > 0, 300);
  assert.equal(g.get('c2_dir'), -1);
  g.until(() => g.cell(7, 11) === ICE, 600);
});

test('the pickaxe knocks a stoat out, and it comes back', () => {
  const g = new Frost();
  g.stoat(9);
  g.set({ hero_x: 8 * 256, hero_y: 10 * 256, facing: 0, safe: 0 });
  g.run(6, 'B');
  assert.equal(g.get('c2_state'), GONE);
  assert.equal(g.score, 400);
  assert.equal(g.get('lives'), 3);
  g.set({ hero_y: GROUND });
  g.until(() => g.get('c2_state') === WALKING, 600);
});

test('breaking the ice under a stoat knocks it out', () => {
  const g = new Frost();
  g.stoat(7);
  g.set({ hero_x: 7 * 256 });
  g.until(() => g.get('c2_state') === GONE, 40, 'A');
  assert.equal(g.score, 410);
});

test('touching a stoat costs a life, and the last one ends the game', () => {
  const g = new Frost();
  for (const left of [2, 1, 0]) {
    g.stoat(7);
    g.set({ safe: 0, hero_x: 7 * 256, hero_y: 10 * 256 });
    g.until(() => g.get('state') === HIT, 60);
    g.until(() => g.get('state') !== HIT, 300);
    assert.equal(g.get('lives'), left);
  }
  assert.equal(g.get('state'), ENDED);
});

test('the highest floor leads to the next screen, and the owl to the next mountain', () => {
  const g = new Frost();
  for (const screen of [1, 2, 3]) {
    g.alone();
    g.set({ hero_y: 4 * 256, grounded: 1 });
    g.until(() => g.get('screen') === screen && g.get('state') === PLAY, 1500);
  }
  assert.equal(g.get('summit'), 1);
  g.alone();
  g.set({ c1_state: WALKING, hero_x: 7 * 256, hero_y: 4 * 256 });
  g.until(() => { g.set({ c1_x: g.get('hero_x') }); return g.get('state') !== PLAY; }, 100, 'A');
  g.until(() => g.get('mountain') === 1 && g.get('state') === PLAY, 1500);
  assert.equal(g.get('screen'), 0);
  assert.equal(g.score, 4500);
});

test('all the screens can be played for a while', t => {
  for (const start of ['START', 'B']) {
    const g = new Frost(start);
    for (const screen of [0, 1, 2, 3]) {
      g.set({ screen: screen - 1, level: 10 + screen });
      g.alone();
      g.set({ hero_y: 4 * 256, grounded: 1, summit: 0 });
      g.until(() => g.get('screen') === screen && g.get('state') === PLAY, 2000);
      g.set({ lives: 99 });
      const moves = [['RIGHT', 'A'], ['LEFT', 'A2'], ['A', 'RIGHT2'], ['LEFT', 'B', 'LEFT2'], ['RIGHT', 'B2']];
      let steps = 0, frames = 0;
      for (; frames < 900 && g.get('state') === PLAY; frames++) {
        g.set({ safe: 60, other_safe: 60 });
        steps += g.steps(...moves[(frames >> 4) % moves.length]);
      }
      const rate = steps / frames * 60;
      t.diagnostic(`${start} screen ${screen}: ${rate.toFixed(1)} steps per second`);
      assert.ok(rate > (start === 'B' ? 12 : 22), `screen ${screen}: ${rate}`);
    }
  }
});

test('START pauses', () => {
  const g = new Frost();
  g.run(6, 'START'); g.run(6);
  const x = g.get('hero_x');
  g.run(30, 'RIGHT');
  assert.equal(g.get('hero_x'), x);
  g.run(6, 'START'); g.run(30, 'RIGHT');
  assert.notEqual(g.get('hero_x'), x);
});

test('two players move on their own', () => {
  const g = new Frost('B');
  g.alone();
  assert.equal(g.get('lives'), 5);
  const at = () => [g.get('hero_x'), g.get('other_hero_x')];
  const [nilo, uma] = at();
  g.run(20, 'RIGHT2');
  assert.equal(at()[0], nilo);
  assert.ok(at()[1] > uma + 200);
  g.run(20, 'LEFT');
  assert.ok(at()[0] < nilo - 200);
});
