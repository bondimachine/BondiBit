import test from 'node:test';
import assert from 'node:assert/strict';
import { Machine, CYCLES, FRAME_CYCLES } from '../emu/machine.js';
import { buildGame } from '../emu/build.js';

const PLAY = 2, BURST = 4, CLEARED = 5, ENDED = 6, UP = 3, DOWN = 4;
const EMPTY = 0, BRICK = 1, CRACK = 2, ROCK = 3, WATER = 4, PUMP = 5, FOG = -1;
const game = buildGame('beetle');

class Beetle {
  constructor(start = 'START') {
    // The RAM starts with garbage, as in a real machine
    this.m = new Machine(Uint16Array.from({ length: 0x10000 }, (_, i) => i * 40503), game.symbols.get('idle'));
    this.m.mem.set(game.rom);
    this.run(700);
    this.run(6, start);
    this.until(() => this.get('state') === PLAY);
    this.set({ waiting: 9, spawn_wait: 30000, c0_safe: 0 });   // no rivals
  }
  run(frames, ...buttons) {
    for (let i = 0; i < frames; i++) this.m.runFrame(new Set(buttons));
    while (this.m.pc !== this.m.idle) this.m.step();   // finishes the step
  }
  until(done, limit = 1000, ...buttons) {
    for (let i = 0; !done(); i++) { assert.ok(i < limit, 'it never happens'); this.run(1, ...buttons); }
  }
  get(name) { return (this.m.mem[game.symbols.get(name)] << 16) >> 16; }
  set(values) { for (const name in values) this.m.mem[game.symbols.get(name)] = values[name]; }
  get score() { return Number(String.fromCharCode(...this.m.mem.slice(game.symbols.get('score')).slice(0, 6))); }
  at(column, row) { return game.symbols.get('grid') + row * 18 + column + 1; }
  cell(column, row) { return (this.m.mem[this.at(column, row)] << 16) >> 16; }
  // Puts a car on a cell. Row 1 of the first map is empty
  put(car, column, row, dir) {
    this.set({ [`${car}_x`]: column * 256, [`${car}_y`]: row * 256, [`${car}_at`]: this.at(column, row),
      [`${car}_part`]: 0, [`${car}_dir`]: dir, [`${car}_struck`]: 0 });
  }
  // A rival that stays there, and does not honk
  rival(column, row, hits = 1) {
    this.put('c1', column, row, DOWN);
    this.set({ c1_state: 1, c1_hits: hits, c1_look: game.symbols.get('SPR_RIVAL'), c1_part: 30000, c1_vx: 0, c1_vy: 0,
      c1_reload: 30000 });
  }
}

test('every map is well made', () => {
  const { image, symbols } = game;
  for (let map = 1; map <= 5; map++) {
    const cells = [...image.slice(symbols.get(`map_${map}`) + 1).slice(0, 14 * 16)].map(w => (w << 16) >> 16);
    for (const only of [PUMP, -2, -3]) assert.equal(cells.filter(c => c === only).length, 1, `map ${map}`);
    for (const corner of [0, 15, 13 * 16, 14 * 16 - 1]) assert.equal(cells[corner], EMPTY);
    // From each corner a rival gets next to the pump, breaking walls
    const seen = new Set([0]), next = [0];
    while (next.length) {
      const i = next.pop();
      for (const [j, ok] of [[i - 1, i % 16 > 0], [i + 1, i % 16 < 15], [i - 16, i >= 16], [i + 16, i < 13 * 16]])
        if (ok && !seen.has(j) && ![ROCK, WATER].includes(cells[j])) { seen.add(j); if (cells[j] !== PUMP) next.push(j); }
    }
    for (const i of [15, 13 * 16, 14 * 16 - 1, cells.indexOf(PUMP), cells.indexOf(-2), cells.indexOf(-3)]) assert.ok(seen.has(i), `map ${map}`);
  }
});

test('a car goes from cell to cell, and walls and the sides stop it', () => {
  const g = new Beetle();
  g.put('c0', 3, 1, UP);
  g.run(10, 'RIGHT'); g.run(60);
  assert.ok(g.get('c0_x') > 3 * 256 && g.get('c0_x') % 256 === 0);
  g.put('c0', 1, 1, UP);
  g.run(30, 'DOWN');
  assert.equal(g.get('c0_y'), 256, 'a wall');
  assert.equal(g.get('c0_dir'), DOWN, 'but it turns');
  g.run(120, 'LEFT');
  assert.equal(g.get('c0_x'), 0);
});

test('two honks break a wall', () => {
  const g = new Beetle();
  g.put('c0', 1, 1, DOWN);
  assert.equal(g.cell(1, 2), BRICK);
  g.run(3, 'A'); g.run(30);
  assert.equal(g.cell(1, 2), CRACK);
  g.run(3, 'A'); g.run(30);
  assert.equal(g.cell(1, 2), EMPTY);
});

test('a honk stops a rival, and some take two', () => {
  const g = new Beetle();
  g.put('c0', 3, 1, 1); g.rival(6, 1, 2);
  g.run(3, 'A'); g.run(60);
  assert.deepEqual([g.get('c1_state'), g.get('c1_hits')], [1, 1]);
  g.run(3, 'A'); g.run(60);
  assert.equal(g.get('c1_state'), 0);
  assert.equal(g.score, 400);
});

test('a honk only flies 5 cells, and fog swallows it', () => {
  const g = new Beetle();
  g.put('c0', 3, 1, 1); g.rival(10, 1);
  g.run(3, 'A'); g.run(90);
  assert.equal(g.get('c1_state'), 1, 'too far');
  g.rival(6, 1);
  g.m.mem[g.at(5, 1)] = FOG & 0xffff;
  g.run(3, 'A'); g.run(90);
  assert.equal(g.get('c1_state'), 1, 'behind the fog');
});

test('rocks send a honk back to its driver', () => {
  const g = new Beetle();
  g.put('c0', 2, 1, 2);                   // the side of the map is rock too
  g.run(3, 'A'); g.run(90);
  assert.equal(g.get('lives'), 2);
  assert.equal(g.cell(-1, 1), ROCK);
});

test('touching a rival costs a life, and the last one ends the game', () => {
  const g = new Beetle();
  for (const left of [2, 1, 0]) {
    g.set({ c0_safe: 0 });
    g.put('c0', 3, 1, UP); g.rival(3, 1);
    g.run(6);
    assert.equal(g.get('lives'), left);
  }
  assert.equal(g.get('state'), BURST);
  g.until(() => g.get('state') === ENDED, 400);
});

test('players cannot break the pump, but rivals can', () => {
  const g = new Beetle(), x = g.get('pump_x') >> 8, y = g.get('pump_y') >> 8;
  g.m.mem[g.at(x, y - 1)] = EMPTY;
  g.put('c0', x, y - 1, DOWN);
  g.run(3, 'A'); g.run(40);
  assert.equal(g.get('state'), PLAY);
  g.put('c0', 3, 1, UP);
  g.rival(x, y - 1);
  g.set({ c1_reload: 1 });
  g.until(() => g.get('state') === BURST, 60);
});

test('rivals come from the corners, and stopping all of them clears the level', () => {
  const g = new Beetle();
  g.set({ waiting: 1, spawn_wait: 0 });
  g.until(() => ['c1', 'c2', 'c3'].some(c => g.get(`${c}_state`)), 30);
  assert.equal(g.get('waiting'), 0);
  for (const c of ['c1', 'c2', 'c3']) if (g.get(`${c}_state`)) g.set({ [`${c}_struck`]: 1 });
  g.until(() => g.get('state') === CLEARED, 60);
  g.until(() => g.get('state') === PLAY, 1500);
  assert.equal(g.get('level'), 1);
  const cars = ['c1', 'c2', 'c3'].filter(c => g.get(`${c}_state`)).length;
  assert.equal(g.get('waiting') + cars, 8);
});

test('two players drive and honk on their own', () => {
  const g = new Beetle('B');
  assert.equal(g.get('lives'), 5);
  g.set({ c3_safe: 0 });
  g.put('c0', 3, 1, 1); g.put('c3', 12, 1, 2);
  g.run(20, 'LEFT2');
  assert.equal(g.get('c0_x'), 3 * 256);
  assert.ok(g.get('c3_x') < 12 * 256);
  g.run(60);
  g.put('c3', 8, 1, 2); g.rival(5, 1);
  g.run(3, 'A2'); g.run(60);
  assert.equal(g.get('c1_state'), 0);
  assert.equal(g.score, 200);
  assert.equal(g.get('lives'), 5);
});

for (const [start, least] of [['START', 20], ['B', 13]]) test(`it keeps its pace with ${start === 'B' ? 2 : 1} on the road`, t => {
  const g = new Beetle(start), { m } = g, step = game.symbols.get('step');
  g.set({ spawn_wait: 0, waiting: 20 });
  const ways = ['UP', 'RIGHT', 'DOWN', 'LEFT'];
  let steps = 0, frames = 0;
  for (let cycle = 0; frames < 1500 && g.get('state') === PLAY; frames++) {
    g.set({ lives: 9 });
    m.nextFrame(new Set([ways[(frames >> 6) % 4], `${ways[((frames >> 6) + 2) % 4]}2`, ...(frames & 16 ? ['A', 'A2'] : [])]));
    for (cycle -= FRAME_CYCLES; cycle < 0; cycle += CYCLES) {
      m.step();
      if (m.pc === step) steps++;
      if (m.pc === m.idle) { cycle = 0; break; }
    }
  }
  t.diagnostic(`${(steps / frames * 60).toFixed(1)} steps per second`);
  assert.ok(steps / frames * 60 > least);
});

test('each level starts with a short curtain, and then only the effects sound', () => {
  const g = new Beetle(), silence = game.symbols.get('silence'), rest = (game.symbols.get('REST') << 16) >> 16;
  const heard = frames => {
    const notes = new Set();
    for (let i = 0; i < frames; i++) { g.run(1); notes.add(g.get('music_note')); }
    return notes;
  };
  assert.ok(heard(300).size > 6, 'the curtain');
  assert.ok(g.get('music') === ((silence + 2) << 16) >> 16, 'it ends');
  assert.deepEqual([...heard(1500)], [rest]);
  g.put('c0', 3, 1, 1);
  g.run(3, 'A');
  assert.ok(g.get('effect_left') > 0, 'the horn');
});

const GIFTS = ['GFX_BIG_HORN', 'GFX_PADLOCK', 'GFX_RED_LIGHT', 'GFX_BUBBLE', 'GFX_WHEEL', 'GFX_HOOK'];
// Player `car` drives over a gift
function take(g, name, car = 'c0') {
  g.set({ gift: game.symbols.get(name), gift_x: 4 * 256, gift_y: 256 });
  g.put(car, 3, 1, 1);
  g.run(40, car === 'c0' ? 'RIGHT' : 'RIGHT2');
  assert.equal(g.get('gift_x'), -1, `${name} taken`);
  g.run(40);
  g.put(car, 3, 1, 1);
}

test('every second rival leaves a gift in the nearest cell, and they take turns', () => {
  const g = new Beetle();
  const clean = g.m.mem.slice(0xc000);
  const seen = [];
  for (let i = 0; i < 14; i++) {
    g.rival(9, 1);
    g.set({ c1_x: 9 * 256 + 64, c1_struck: 1 });
    g.run(12);
    assert.equal(g.get('c1_state'), 0);
    if (i % 2 === 0) { assert.equal(g.get('gift_x'), -1); continue; }
    assert.deepEqual([g.get('gift_x'), g.get('gift_y')], [9 * 256, 256]);
    seen.push(GIFTS.find(n => game.symbols.get(n) === g.get('gift') || game.symbols.get(n) === (g.get('gift') & 0xffff)));
    g.put('c0', 9, 1, 1);
    g.run(6);
    assert.equal(g.get('gift_x'), -1, 'taken');
    g.put('c0', 3, 1, 1);
    g.set({ locked: 0, red: 0, c0_safe: 0 });
    g.run(6);
  }
  assert.deepEqual(seen, [...GIFTS, GIFTS[0]]);
  // Nothing of them is left on the screen, in the row of the road
  g.put('c0', g.get('c0_home_x') >> 8, g.get('c0_home_y') >> 8, UP);
  g.set({ waiting: 9 });
  g.run(10);
  assert.deepEqual(g.m.mem.slice(0xc000 + 1024, 0xc000 + 2048), clean.slice(1024, 2048));
});

test('the big horn breaks a wall at once and reaches further, until a life is lost', () => {
  const g = new Beetle();
  take(g, 'GFX_BIG_HORN');
  g.put('c0', 1, 1, DOWN);
  g.run(3, 'A'); g.run(30);
  assert.equal(g.cell(1, 2), EMPTY);
  g.put('c0', 3, 1, 1); g.rival(10, 1);
  g.run(3, 'A'); g.run(90);
  assert.equal(g.get('c1_state'), 0, '7 cells away');
  g.set({ c0_safe: 0 });
  g.put('c0', 3, 1, UP); g.rival(3, 1);
  g.run(6);
  assert.equal(g.get('loud'), 0);
});

test('the padlock keeps the pump safe for a while', () => {
  const g = new Beetle(), x = g.get('pump_x') >> 8, y = g.get('pump_y') >> 8;
  const pump = () => [...g.m.mem.slice(0xc000 + y * 1024 + x * 4).slice(0, 4)];
  const before = pump();
  take(g, 'GFX_PADLOCK');
  assert.notDeepEqual(g.m.mem.slice(0xc000 + (y * 16 + 4) * 64 + x * 4).slice(0, 4), before);
  g.m.mem[g.at(x, y - 1)] = EMPTY;
  g.rival(x, y - 1);
  g.set({ c1_reload: 1 });
  g.run(60);
  assert.equal(g.get('state'), PLAY);
  g.set({ locked: 1 });
  g.until(() => g.get('state') === BURST, 120);
});

test('the red light stops the rivals, but not the players', () => {
  const g = new Beetle();
  g.set({ red: 60 });
  g.rival(9, 1);
  g.set({ c1_part: 0, c1_reload: 1 });
  g.put('c0', 3, 1, 1);
  g.run(60, 'RIGHT');
  assert.equal(g.get('c1_x'), 9 * 256);
  assert.equal(g.get('c1w_life'), 0);
  assert.ok(g.get('c0_x') > 3 * 256);
  g.put('c0', 3, 1, 1);
  g.until(() => g.get('c1_x') !== 9 * 256 || g.get('c1_y') !== 256, 400);
});

test('the bubble, the wheel and the hook', () => {
  const g = new Beetle();
  take(g, 'GFX_BUBBLE');
  g.rival(3, 1);
  g.run(20);
  assert.equal(g.get('lives'), 3);
  g.set({ c1_state: 0 });
  take(g, 'GFX_WHEEL');
  assert.equal(g.get('lives'), 4);
  for (const c of ['c1', 'c2', 'c3']) g.set({ [`${c}_state`]: 1, [`${c}_x`]: 12 * 256, [`${c}_y`]: 12 * 256, [`${c}_hits`]: 2,
    [`${c}_reload`]: 30000, [`${c}_part`]: 30000, [`${c}_vx`]: 0, [`${c}_vy`]: 0 });
  g.set({ luck: 9 });                     // or they would leave another gift
  take(g, 'GFX_HOOK');
  for (const c of ['c1', 'c2', 'c3']) assert.equal(g.get(`${c}_state`), 0);
  assert.equal(g.get('lives'), 4);
});

test('player 2 takes gifts too, and the hook leaves both players alone', () => {
  const g = new Beetle('B');
  g.set({ c3_safe: 0 });
  take(g, 'GFX_BUBBLE', 'c3');
  assert.ok(g.get('c3_safe') > 0);
  assert.equal(g.get('c0_safe'), 0);
  g.set({ c3_safe: 0 });
  take(g, 'GFX_HOOK', 'c3');
  g.run(20);
  assert.equal(g.get('lives'), 5);
});
