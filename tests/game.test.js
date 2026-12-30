import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, STATE } from './player.js';

const FLOOR = 11 * 256;

test('title screen starts a new game', () => {
  const p = new Player();
  assert.equal(p.text(23), 'PRESS START');
  p.start();
  assert.equal(p.text(3), '1-000000 TOP-000000');
  assert.match(p.text(4), /WINE BONUS ROUND$/);
  assert.match(p.text(5), /2\s+4000\s+01$/);
  assert.equal(p.get('fruit'), 3);
  assert.deepEqual([p.get('wine_x'), p.get('wine_y')], [7 * 256, 7 * 256]);
  assert.deepEqual([p.get('bolt_start_column'), p.get('bolt_start_row')], [14, 11]);
  assert.ok(14 * 256 - p.get('bolt_x') <= 16 && p.get('bolt_y') === FLOOR, 'it has just set off');
});

test('walking, running and jumping', () => {
  const p = new Player(); p.start(); p.place(11, 11);
  const x = p.get('wine_x');
  assert.equal(p.get('wine_y'), FLOOR);
  p.wait(10, 'RIGHT');
  assert.equal(p.get('wine_x') - x, 160);
  p.wait(10, 'RIGHT', 'B');
  assert.equal(p.get('wine_x') - x, 400);
  let top = FLOOR;
  for (let i = 0; i < 40; i++) { p.frame('A'); top = Math.min(top, p.get('wine_y')); }
  assert.ok(FLOOR - top > 256, 'jumps higher than one cell');
  assert.equal(p.get('wine_y'), FLOOR, 'lands, and holding A does not jump again');
});

test('Wine walks off one side and comes back on the other', () => {
  const p = new Player(); p.start(); p.place(11, 11);
  p.wait(80, 'RIGHT');
  assert.equal(p.get('wine_x'), 0);
  assert.equal(p.get('wine_y'), FLOOR);
  p.wait(20, 'LEFT');
  assert.equal(p.get('wine_x'), 4096 - 320);
});

test('climbing the long rope to the top and back', () => {
  const p = new Player(); p.start();
  p.place(10, 11);
  p.frame('A', 'UP'); p.wait(12, 'UP');
  assert.equal(p.get('climbing'), 1, 'catches the rope from a jump');
  const y = p.get('wine_y');
  p.wait(5, 'UP');
  assert.equal(p.get('wine_y'), y - 80, 'and climbs smoothly');
  p.wait(135, 'UP');
  p.wait(5);
  assert.equal(p.get('climbing'), 0);
  assert.equal(p.get('wine_y'), 3 * 256, 'stands on the top end');
  p.wait(20, 'DOWN');
  assert.equal(p.get('climbing'), 1);
});

test('rope bridges can be walked on', () => {
  const p = new Player(); p.start();
  p.place(4, 7);
  p.wait(20, 'RIGHT');
  assert.equal(p.get('wine_x'), 4 * 256 + 320);
  assert.equal(p.get('wine_y'), 7 * 256);
});

test('dropping onto the spring bounces Wine up to the ropes, but not to the bricks', () => {
  const p = new Player(); p.start(); p.place(5, 11);
  p.wait(30, 'A');
  p.wait(2);
  assert.ok(p.get('squeezed') > 0, 'squeezed after a jump, without pressing anything');
  let top = FLOOR;
  for (let i = 0; i < 30; i++) { p.frame(); top = Math.min(top, p.get('wine_y')); }
  assert.ok(top + 128 < 9 * 256, 'high enough to catch the ropes');
  assert.ok(top > 7 * 256, 'below the bricks');

  p.place(5, 11);
  p.wait(28, 'A');
  let caught = false;
  for (let i = 0; i < 60; i++) { p.frame('UP'); caught ||= p.get('climbing') === 1; }
  assert.ok(caught, 'holding up catches the rope');
  assert.equal(p.get('wine_y'), 7 * 256, 'and climbs onto the bridge');
});

test('walking over the spring does nothing', () => {
  const p = new Player(); p.start(); p.place(4, 11);
  for (let i = 0; i < 32; i++) {
    p.frame('RIGHT');
    assert.equal(p.get('squeezed'), 0);
    assert.equal(p.get('wine_y'), FLOOR);
  }
});

test('Wine moves hand over hand along a bridge, and reaches the floating apple', () => {
  const p = new Player(); p.start(); p.place(10, 7);
  for (let i = 0; i < 40 && p.get('wine_y') > 6 * 256; i++) p.frame('UP');
  assert.ok(p.get('wine_y') > 6 * 256 - 16, 'level with the bridge');
  p.wait(48, 'RIGHT');
  assert.equal(p.get('climbing'), 1);
  assert.equal(p.get('wine_x'), 13 * 256);
  p.wait(40, 'DOWN');
  assert.equal(p.get('fruit'), 2);
});

test('jumping over the Bolt is worth 200 points, once', () => {
  const p = new Player(); p.start(); p.place(11, 11);
  p.put('bolt_x', 12 * 256 + 64); p.put('bolt_y', FLOOR);
  p.frame('A', 'RIGHT', 'B');
  p.wait(35, 'RIGHT', 'B');
  assert.equal(p.state, STATE.PLAY);
  assert.equal(p.text(3).slice(0, 8), '1-000200');
});

test('the Bolt hops gaps and falls under the same gravity as Wine', () => {
  const p = new Player(); p.start(); p.place(0, 11);
  p.put('bolt_x', 9 * 256); p.put('bolt_y', FLOOR); p.put('bolt_row', 11); p.put('bolt_left', 0);
  p.put('bolt_at', p.address('grid') + 11 * 18 + 10);
  const heights = [], xs = [p.get('bolt_x')];
  do { p.frame(); heights.push(FLOOR - p.get('bolt_y')); xs.push(p.get('bolt_x')); } while (p.get('bolt_hop') > 0);
  assert.ok(xs.slice(1).every((x, i) => xs[i] - x === 8), 'never faster or slower than walking');
  const speeds = heights.map((h, i) => h - (heights[i - 1] ?? 0)).slice(heights.findIndex(h => h > 0));
  const air = speeds.slice(0, speeds.lastIndexOf(-46) + 1);
  assert.equal(air.length, 24);
  assert.ok(air.slice(1).every((v, i) => air[i] - v === 4), 'same gravity');
  assert.ok(Math.max(...heights) < 1.5 * 256);
  assert.equal(p.get('bolt_x'), 7 * 256);
  assert.equal(p.get('bolt_y'), FLOOR);
});

test('a long fall stuns Wine until A is pressed', () => {
  const p = new Player(); p.start();
  p.place(14, 5);
  p.wait(40);
  assert.ok(p.get('stun') > 0);
  const x = p.get('wine_x');
  p.wait(10, 'LEFT');
  assert.equal(p.get('wine_x'), x);
  p.tap('A');
  assert.equal(p.get('stun'), 0);
  p.wait(10, 'LEFT');
  assert.notEqual(p.get('wine_x'), x);
});

test('START pauses and resumes', () => {
  const p = new Player(); p.start();
  p.tap('START');
  assert.equal(p.state, STATE.PAUSED);
  assert.equal(p.text(0), 'PAUSED');
  const x = p.get('wine_x');
  p.wait(20, 'RIGHT');
  assert.equal(p.get('wine_x'), x);
  p.tap('START');
  assert.equal(p.state, STATE.PLAY);
  assert.equal(p.text(0), '');
});

test('B restarts the level from the pause and its score', () => {
  const p = new Player(); p.start();
  p.place(5, 5);
  assert.equal(p.text(3), '1-000800 TOP-000800');
  assert.equal(p.get('fruit'), 2);
  p.restart(); p.until(STATE.PLAY);
  assert.equal(p.text(3), '1-000000 TOP-000800');
  assert.equal(p.get('fruit'), 3);
});

test('falling into the water costs a life', () => {
  const p = new Player(); p.start();
  p.place(5, 5);
  assert.equal(p.get('fruit'), 2);
  p.place(3, 11);
  p.until(STATE.HIT); p.until(STATE.PLAY);
  assert.equal(p.get('fruit'), 3, 'the fruit comes back');
  assert.equal(p.text(3).slice(0, 8), '1-000800', 'the score stays');
  assert.equal(p.get('lives'), 2);
  assert.match(p.text(5), /1\s+\d{4}\s+01$/);
  assert.equal(p.get('wine_y'), 7 * 256);
});

test('the Bolt hunts an idle player down, three times', () => {
  const p = new Player(); p.start();
  for (const left of [2, 1, 0]) {
    p.until(STATE.HIT, 6000);
    assert.ok(p.get('wine_y') < 12 * 256, 'caught, not fallen');
    p.wait(61);
    assert.equal(p.get('lives'), left);
  }
  assert.equal(p.state, STATE.ENDED);
  p.settle();
  assert.equal(p.text(12), 'GAME OVER');
  p.tap('START');
  p.settle();
  assert.equal(p.text(23), 'PRESS START');
});

test('the bonus counts down by 100 and stops at zero', () => {
  const p = new Player(); p.start(); p.place(12, 11);
  const bonus = () => Number(p.text(5).split(/\s+/).at(-2));
  p.wait(120);
  assert.equal(bonus(), 3800);
  p.wait(60 * 12);
  assert.equal(bonus(), 2600);
  p.wait(60 * 40);
  assert.equal(bonus(), 0);
});

test('the Bottle comes to the door once all the fruit is collected, and they meet', () => {
  const p = new Player(); p.start();
  p.place(5, 5); p.place(13, 8);
  assert.ok(!p.shown('bottle_box'), 'hidden while fruit is left');
  p.place(2, 10);
  assert.equal(p.get('fruit'), 0);
  assert.deepEqual(p.box('bottle_box'), [3 * 16, 3 * 16], 'at the door');
  p.place(3, 3);
  assert.equal(p.state, STATE.CLEARED);
  p.settle();
  assert.deepEqual([p.box('wine_box'), p.box('bottle_box')], [[36, 48], [56, 48]], 'side by side');
});

test('actors leave the scenery behind them as it was', () => {
  const p = new Player(); p.start();
  const before = p.scenery(48);
  const moves = [['LEFT'], ['DOWN'], ['LEFT', 'A'], ['RIGHT'], ['UP'], ['RIGHT', 'B', 'A'], []];
  let changed = 0;
  for (let i = 0; i < 400 && p.state === STATE.PLAY; i++) {
    p.frame(...moves[(i >> 4) % moves.length]);
    if (p.m.overran) continue;             // it may be in the middle of a drawing
    changed += p.m.mem.slice(0xc000 + 48 * 64, 0xfc00).some((w, k) => w !== before[k]);
    const now = p.scenery(48);
    if (p.get('fruit') === 3) assert.ok(now.every((w, k) => w === before[k]), `frame ${i}`);
  }
  assert.ok(changed > 100);
});

test('fruit disappears without a trace, even behind Wine', () => {
  const p = new Player(); p.start();
  const words = () => { const s = p.scenery(80); return Array.from({ length: 64 }, (_, i) => s[(i >> 2) * 64 + 5 * 4 + i % 4]); };
  assert.ok(words().some(Boolean));
  p.place(5, 5);
  assert.equal(p.get('fruit'), 2);
  assert.ok(words().every(w => w === 0));
});

// The notes heard in each of the next n frames, without repeats
const listen = (p, n, ...buttons) => {
  const notes = [];
  for (let i = 0; i < n; i++) { p.frame(...buttons); if (p.m.note !== notes.at(-1)) notes.push(p.m.note); }
  return notes;
};

test('each screen has its tune, and loading and the pause are silent', () => {
  const p = new Player();
  assert.deepEqual(listen(p, 60).filter(Boolean).slice(0, 3), [44, 44, 29], 'title');
  p.tap('START'); p.until(STATE.LOADING);
  while (p.state === STATE.LOADING) { assert.equal(p.m.note, 0); p.frame(); }
  p.place(11, 11);
  assert.ok(listen(p, 60).filter(Boolean).length >= 5, 'the music plays');
  p.tap('START');
  assert.deepEqual(listen(p, 60), [0]);
  p.tap('START');
  assert.ok(listen(p, 30).some(Boolean), 'and goes on');
});

test('the music of a level repeats', () => {
  const p = new Player(); p.start(); p.put('lives', 99);
  const start = p.address('tune_1');
  let last = p.get('music') & 0xffff, wraps = 0;
  for (let i = 0; i < 1300; i++) {
    p.put('bolt_step', 0); p.put('bolt_left', 30000);   // the Bolt waits
    p.frame();
    const now = p.get('music') & 0xffff;
    assert.ok(now >= start && now <= p.address('tune_2'));
    if (now < last) wraps++;
    last = now;
  }
  assert.equal(p.state, STATE.PLAY);
  assert.equal(wraps, 2, '64 notes of 9 frames');
});

test('effects sound over the music, which then goes on', () => {
  const p = new Player(); p.start(); p.place(11, 11);
  assert.deepEqual(listen(p, 11, 'A').filter(n => [90, 74, 61, 50, 42].includes(n)), [90, 74, 61, 50, 42], 'jump');
  p.wait(40);
  assert.equal(p.get('effect_left'), 0);
  assert.equal(p.m.note, -p.get('music_note') >> 8 & 255);
  p.put('wine_x', 13 * 256); p.put('wine_y', 8 * 256);
  assert.ok(listen(p, 12).includes(26), 'fruit');
});

test('losing a life stops the music for a tune', () => {
  const p = new Player(); p.start(); p.place(3, 11);
  p.until(STATE.HIT);
  assert.deepEqual(listen(p, 16).filter(Boolean).slice(0, 3), [35, 37, 39]);
  p.until(STATE.LOADING);
  assert.equal(p.m.note, 0);
});
