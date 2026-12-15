import test from 'node:test';
import assert from 'node:assert/strict';
import { computeKnockdownDelta, createHudParticleBurst } from './hudEffects';

test('computeKnockdownDelta ignores initial mount, stage changes, and stage resets', () => {
  assert.equal(computeKnockdownDelta(null, { stageId: 'stage-1', targetsCleared: 0 }), 0);
  assert.equal(
    computeKnockdownDelta(
      { stageId: 'stage-1', targetsCleared: 4 },
      { stageId: 'stage-1', targetsCleared: 4 },
    ),
    0,
  );
  assert.equal(
    computeKnockdownDelta(
      { stageId: 'stage-1', targetsCleared: 4 },
      { stageId: 'stage-1', targetsCleared: 0 },
    ),
    0,
  );
  assert.equal(
    computeKnockdownDelta(
      { stageId: 'stage-1', targetsCleared: 4 },
      { stageId: 'stage-2', targetsCleared: 5 },
    ),
    0,
  );
});

test('computeKnockdownDelta returns positive knockdown counts on same stage', () => {
  assert.equal(
    computeKnockdownDelta(
      { stageId: 'stage-1', targetsCleared: 2 },
      { stageId: 'stage-1', targetsCleared: 3 },
    ),
    1,
  );
  assert.equal(
    computeKnockdownDelta(
      { stageId: 'stage-1', targetsCleared: 3 },
      { stageId: 'stage-1', targetsCleared: 7 },
    ),
    4,
  );
});

test('createHudParticleBurst scales glowing particles safely within viewport bounds', () => {
  const single = createHudParticleBurst(1, 1, 'target');
  const cascade = createHudParticleBurst(2, 4, 'target');
  const combo = createHudParticleBurst(3, 3, 'combo');

  assert.equal(single.particles.length, 11);
  assert.equal(cascade.particles.length, 16);
  assert.ok(combo.particles.length >= 16);

  for (const p of single.particles) {
    assert.ok(p.tx >= -20, `expected mobile-safe tx >= -20, got ${p.tx}`);
    assert.ok(p.ty >= -18, `expected mobile-safe ty >= -18, got ${p.ty}`);
    assert.ok(p.durationMs >= 500 && p.durationMs <= 850);
    assert.ok(p.glowHex.startsWith('rgba('));
  }
});
