import test from 'node:test';
import assert from 'node:assert/strict';
import { KalmanGazeTracker, MIND_SENSITIVITY_PROFILES } from './kalmanGazeTracker';
import { solveStructuralTargets, type ActiveStackPiece } from './tacticalCollapseSolver';

test('KalmanGazeTracker smooths micro-jitter, snaps on saccades, and predicts forward pursuit', () => {
  const kf = new KalmanGazeTracker();

  // Steady fixation near center-left
  let last = kf.update(0.35, 0.65, 1000, 0.034);
  for (let i = 1; i <= 12; i++) {
    const jitter = i % 2 === 0 ? 0.006 : -0.006;
    last = kf.update(0.35 + jitter, 0.65 - jitter, 1000 + i * 33, 0.034);
  }
  assert.ok(Math.abs(last.x - 0.35) < 0.08, `Expected smoothed x near 0.35, got ${last.x}`);

  // Fast rightward saccade to 0.78 -> should react sharply with positive velocity & forward prediction
  const jump1 = kf.update(0.78, 0.65, 1430, 0.04);
  const jump2 = kf.update(0.78, 0.65, 1463, 0.04);
  assert.ok(jump2.x > 0.65, `Expected rapid saccade snap > 0.65, got ${jump2.x}`);
  assert.ok(jump1.vx > 0, `Expected positive rightward velocity on jump, got ${jump1.vx}`);
  assert.ok(jump1.predictedX >= jump1.x, 'Predicted gaze should lead slightly ahead during movement');
});

test('KalmanGazeTracker recenter zeroes out webcam mounting angle offset cleanly', () => {
  const kf = new KalmanGazeTracker();
  // Suppose laptop camera mounted high makes natural center read as (0.58, 0.44)
  kf.recenter(0.58, 0.44);
  const centered = kf.update(0.58, 0.44, 2000, 0.03);
  assert.ok(Math.abs(centered.x - 0.5) < 0.01, `Expected recentered x ~ 0.50, got ${centered.x}`);
  assert.ok(Math.abs(centered.y - 0.58) < 0.01, `Expected recentered y ~ 0.58, got ${centered.y}`);
});

test('solveStructuralTargets identifies single-support wooden foot keystone under multi-can tower', () => {
  const tower: ActiveStackPiece[] = [
    // Single bottom wooden base supporting a beam and 3 red cans above
    { id: 'foot', kind: 'star_block', isTarget: false, x: -0.9, y: 0.75, w: 0.7, h: 0.7 },
    { id: 'beam', kind: 'wood_beam', isTarget: false, x: -0.9, y: 1.25, w: 1.6, h: 0.3 },
    { id: 'can1', kind: 'tin_can', isTarget: true, x: -1.3, y: 1.75, w: 0.5, h: 0.7 },
    { id: 'can2', kind: 'tin_can', isTarget: true, x: -0.9, y: 1.75, w: 0.5, h: 0.7 },
    { id: 'can3', kind: 'tin_can', isTarget: true, x: -0.5, y: 1.75, w: 0.5, h: 0.7 },
    // Lone decoy top can on right
    { id: 'lone', kind: 'tin_can', isTarget: true, x: 1.2, y: 2.3, w: 0.5, h: 0.7 },
  ];

  const solved = solveStructuralTargets(tower);
  const foot = solved.find((s) => s.id === 'foot')!;
  const lone = solved.find((s) => s.id === 'lone')!;

  assert.equal(foot.isKeystone, true);
  assert.equal(foot.cascadeCount, 3);
  assert.ok(foot.leverage > lone.leverage + 0.35, 'Keystone foot must massively outscore isolated top piece');
  assert.ok(foot.zoneLabel.includes('×3'), `Expected cascade multiplier in label, got ${foot.zoneLabel}`);
});

test('MIND_SENSITIVITY_PROFILES provide strictly faster lock speeds from calm -> pro -> turbo', () => {
  assert.ok(MIND_SENSITIVITY_PROFILES.calm.lockDurationMs > MIND_SENSITIVITY_PROFILES.pro.lockDurationMs);
  assert.ok(MIND_SENSITIVITY_PROFILES.pro.lockDurationMs > MIND_SENSITIVITY_PROFILES.turbo.lockDurationMs);
});
