import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, STATE } from './player.js';

test('level 2 can be won, and ends the game', t => {
  const p = new Player(); p.startLevel(1);
  p.finishLevel();
  p.until(STATE.ENDED);
  assert.equal(p.text(12), 'YOU WIN!');
  assert.ok(p.speed > 27 && p.worst <= 8, 'keeps up with the screen');
  t.diagnostic(`${p.speed.toFixed(1)} steps per second, and at most ${p.worst} frames for one`);
});
