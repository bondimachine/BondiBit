import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRITES } from '../emu/video.js';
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
  assert.deepEqual([p.get('bolt_x'), p.get('bolt_y')], [14 * 256, FLOOR]);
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
  p.wait(16, 'UP');
  assert.equal((p.get('wine_y') + 128) >> 8, 6, 'level with the bridge');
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

test('SELECT restarts the level and its score', () => {
  const p = new Player(); p.start();
  p.place(5, 5);
  assert.equal(p.text(3), '1-000800 TOP-000800');
  assert.equal(p.get('fruit'), 2);
  p.tap('SELECT'); p.until(STATE.PLAY);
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
  assert.equal(p.text(12), 'GAME OVER');
  p.tap('START');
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
  const spriteAt = slot => [...p.m.mem.slice(SPRITES + slot * 4, SPRITES + slot * 4 + 2)];
  p.place(5, 5); p.place(13, 8);
  assert.equal(spriteAt(12)[0], 240, 'hidden while fruit is left');
  p.place(2, 10);
  assert.equal(p.get('fruit'), 0);
  assert.deepEqual(spriteAt(12), [3 * 16, 3 * 16], 'at the door');
  p.place(3, 3);
  assert.equal(p.state, STATE.CLEARED);
  assert.deepEqual([spriteAt(0), spriteAt(12)], [[48, 39], [48, 57]], 'side by side');
  assert.equal(spriteAt(16)[0], 32, 'under a heart');
});
