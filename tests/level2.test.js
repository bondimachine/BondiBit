import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, STATE } from './player.js';

test('level 2 can be won, and ends the game', t => {
  const p = new Player(); p.startLevel(1);
  p.finishLevel();
  p.until(STATE.ENDED);
  assert.equal(p.text(12), 'YOU WIN!');
  assert.equal(p.overruns, 0);
  t.diagnostic(`busiest frame while playing: ${p.peakPlay} instructions; overall: ${p.peak}; budget: 70000`);
});
