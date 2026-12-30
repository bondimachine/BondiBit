import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, STATE } from './player.js';

test('level 1 can be won, and leads to level 2', t => {
  const p = new Player(); p.start();
  p.finishLevel();
  const bonus = Number(p.text(5).split(/\s+/).at(-2));
  assert.equal(p.text(3).slice(0, 8), `1-${String(3 * 800 + bonus).padStart(6, '0')}`);
  p.until(STATE.PLAY);
  assert.equal(p.get('level'), 1);
  assert.ok(p.speed > 27 && p.worst <= 8, 'keeps up with the screen');
  t.diagnostic(`${p.speed.toFixed(1)} steps per second, and at most ${p.worst} frames for one`);
});
