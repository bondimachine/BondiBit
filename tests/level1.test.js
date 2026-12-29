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
  assert.equal(p.overruns, 0);
  t.diagnostic(`busiest frame while playing: ${p.peakPlay} instructions; overall: ${p.peak}; budget: 70000`);
});
