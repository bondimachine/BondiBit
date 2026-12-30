import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, STATE } from './player.js';

test('level 2 can be won, and ends the game', t => {
  const p = new Player(); p.startLevel(1);
  p.finishLevel();
  p.until(STATE.ENDED);
  p.settle();
  assert.equal(p.text(12), 'YOU WIN!');
  assert.ok(p.worst <= 2 && p.late < p.playing / 20, 'keeps up with the screen');
  t.diagnostic(`${p.late} of ${p.playing} frames late, by at most ${p.worst}`);
});
