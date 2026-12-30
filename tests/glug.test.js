import test from 'node:test';
import assert from 'node:assert/strict';
import { Machine, CYCLES, FRAME_CYCLES } from '../emu/machine.js';
import { buildGame } from '../emu/build.js';

const PLAY = 2, HIT = 4, ENDED = 6, GONE = 0, WALKING = 1, TIPPED = 3;
const FLOOR = 13 * 256, game = buildGame('glug');

class Glug {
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
  get score() { return Number(String.fromCharCode(...this.m.mem.slice(game.symbols.get('score')).slice(0, 6))); }
  // Leaves only the beetle, on this cell
  beetle(column, row) {
    this.set({ waiting: 0, c2_state: GONE, c3_state: GONE, c1_state: WALKING, c1_x: column * 256, c1_y: row * 256,
      c1_at: game.symbols.get('grid') + row * 18 + column + 1, c1_part: 0, c1_dir: 1, c1_speed: 64 });
  }
}

test('Gota jumps onto the next ledge', () => {
  const g = new Glug();
  g.set({ gota_x: 480 });                  // just left of the ledge
  g.run(20, 'A');
  g.until(() => g.get('grounded') > 0, 100, 'RIGHT');
  assert.equal(g.get('gota_y'), 10 * 256);
});

test('hitting the ledge tips a critter over, and touching it flushes it', () => {
  const g = new Glug();
  g.beetle(7, 10);
  g.until(() => g.get('c1_state') === TIPPED, 60, 'A');
  assert.equal(g.score, 50);
  g.set({ gota_x: g.get('c1_x'), gota_y: 10 * 256 });
  g.until(() => g.get('c1_state') === GONE, 10);
  assert.equal(g.score, 550);
  g.until(() => g.get('level') === 1, 300);
  g.until(() => g.get('state') === PLAY);
  assert.equal(g.get('waiting') + ['c1', 'c2', 'c3'].filter(c => g.get(`${c}_state`)).length, 4, 'one more');
});

test('a tipped critter gets up faster', () => {
  const g = new Glug();
  g.beetle(7, 10);
  g.until(() => g.get('c1_state') === TIPPED, 60, 'A');
  g.until(() => g.get('c1_state') === WALKING, 600);
  assert.equal(g.get('c1_speed'), 128);
});

test('critters come out of the drain, go down to the floor and come back', () => {
  const g = new Glug();
  g.set({ safe: 30000 });
  g.beetle(7, 4);
  g.until(() => g.get('c1_y') === FLOOR, 3000);
  g.until(() => g.get('c1_state') === GONE, 3000);
  g.until(() => ['c1', 'c2', 'c3'].some(c => g.get(`${c}_state`) === WALKING && g.get(`${c}_y`) === 4 * 256), 300);
});

test('touching a critter costs a life, and the last one ends the game', () => {
  const g = new Glug();
  for (const left of [2, 1, 0]) {
    g.set({ safe: 0 });
    g.beetle(7, 13);
    g.until(() => g.get('state') === HIT, 60);
    g.until(() => g.get('state') !== HIT, 300);
    assert.equal(g.get('lives'), left);
  }
  assert.equal(g.get('state'), ENDED);
});

test('the soap makes them harmless and still', () => {
  const g = new Glug();
  g.beetle(7, 13);
  g.set({ c1_x: 12 * 256, gota_x: 256, gota_y: 7 * 256 });
  g.until(() => g.get('slipping') > 0, 10);
  const x = g.get('c1_x');
  g.run(30);
  assert.equal(g.get('c1_x'), x);
  g.set({ gota_x: x, gota_y: FLOOR });
  g.until(() => g.get('c1_state') === GONE, 10);
  assert.equal(g.get('lives'), 3);
});

test('all the rooms can be played for a while, and nothing is left on the screen', () => {
  const g = new Glug();
  for (const level of [0, 1, 2, 3, 8]) {
    g.set({ level: level - 1, waiting: 0, c1_state: GONE, c2_state: GONE, c3_state: GONE });
    g.until(() => g.get('level') === level && g.get('state') === PLAY, 1500);
    g.set({ lives: 99 });
    const moves = [['RIGHT', 'A'], ['LEFT'], ['A'], ['LEFT', 'B', 'A'], ['RIGHT']];
    let steps = 0, frames = 0;
    // Whatever crosses the side of the screen shows for a moment in the line below, 224
    const floor = () => g.m.mem.slice(0xc000 + 225 * 64, 0xfc00), before = floor();
    for (; frames < 1500 && g.get('state') === PLAY; frames++) {
      g.set({ safe: 60 });
      steps += g.steps(...moves[(frames >> 4) % moves.length]);
    }
    assert.ok(steps / frames * 60 > 25, `room ${level}: ${steps / frames * 60} steps per second`);
    if (g.get('state') === PLAY) assert.deepEqual(floor(), before, 'the floor is as it was');
  }
});

test('START pauses', () => {
  const g = new Glug();
  g.run(6, 'START'); g.run(6);
  const x = g.get('gota_x');
  g.run(30, 'RIGHT');
  assert.equal(g.get('gota_x'), x);
  g.run(6, 'START'); g.run(30, 'RIGHT');
  assert.notEqual(g.get('gota_x'), x);
});

test('two players move on their own, and only one loses its place', () => {
  const g = new Glug('B');
  assert.equal(g.get('two'), 1);
  assert.equal(g.get('lives'), 5);
  g.set({ waiting: 9, spawn_wait: 30000 });
  const at = () => [g.get('gota_x'), g.get('other_gota_x')];
  const [gota, boya] = at();
  g.run(20, 'RIGHT2');
  assert.equal(at()[0], gota);
  assert.ok(at()[1] > boya + 200);
  const moved = at()[1];
  g.run(20, 'LEFT');
  assert.ok(at()[0] < gota - 200);
  assert.equal(at()[1], moved);
  g.until(() => g.get('other_gota_y') < FLOOR, 10, 'A2');
  assert.equal(g.get('gota_y'), FLOOR);
  g.run(60);
  const left = at()[0];
  g.beetle(1, 13);
  g.set({ waiting: 9, spawn_wait: 30000, c1_x: at()[1], other_safe: 0 });
  g.until(() => g.get('state') === HIT, 10);
  g.until(() => g.get('state') === PLAY, 300);
  assert.equal(g.get('lives'), 4);
  assert.deepEqual(at(), [left, boya], 'Boya starts again, and Gota stays');
});

test('Boya flushes critters too, and there are never more than two', t => {
  const g = new Glug('B');
  g.beetle(9, 10);
  g.set({ waiting: 5, spawn_wait: 30000 });
  g.until(() => g.get('c1_state') === TIPPED, 60, 'A2');
  g.set({ other_gota_x: g.get('c1_x'), other_gota_y: 10 * 256 });
  g.until(() => g.get('c1_state') === GONE, 10);
  assert.equal(g.score, 550);
  g.set({ spawn_wait: 0 });
  let steps = 0;
  for (let i = 0; i < 1200; i++) {
    g.set({ safe: 60, other_safe: 60, waiting: 5 });
    steps += g.steps(...(i & 64 ? ['LEFT', 'RIGHT2'] : ['RIGHT', 'LEFT2']), ...(i % 90 < 6 ? ['A', 'A2'] : []));
    assert.equal(g.get('c3_state'), GONE);
  }
  t.diagnostic(`${steps / 20} steps per second with two players`);
  assert.ok(steps / 20 > 13, `${steps / 20} steps per second`);
});
