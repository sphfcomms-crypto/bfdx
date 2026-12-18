import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveMicroBaseline,
  GazeDispersionBuffer,
  computeCognitivePosteriors,
  computeEyeAspectRatio,
  decomposeFacialMatrix3D,
} from './temporalSignalProcessor';
import type { NormalizedPoint } from './visionDecisionEngine';

function makeRotationMatrixY(yawRad: number, tz = -45): Float32Array {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  // Row-major 4x4 rotation around Y axis
  return new Float32Array([
    c, 0, s, 0,
    0, 1, 0, 0,
    -s, 0, c, tz,
    0, 0, 0, 1,
  ]);
}

function makeRotationMatrixX(pitchRad: number, tz = -45): Float32Array {
  const c = Math.cos(pitchRad);
  const s = Math.sin(pitchRad);
  // Row-major 4x4 rotation around X axis
  return new Float32Array([
    1, 0, 0, 0,
    0, c, -s, 0,
    0, s, c, tz,
    0, 0, 0, 1,
  ]);
}

test('decomposeFacialMatrix3D extracts accurate 3D yaw, pitch, and depth from 4x4 matrix', () => {
  const yawRight = decomposeFacialMatrix3D(makeRotationMatrixY(-0.24, -42));
  const yawLeft = decomposeFacialMatrix3D(makeRotationMatrixY(0.24, -42));
  const nodDown = decomposeFacialMatrix3D(makeRotationMatrixX(-0.18, -38));

  assert.equal(yawRight.valid, true);
  assert.ok(yawRight.yaw > 0.4, `Expected positive yaw for right turn, got ${yawRight.yaw}`);
  assert.ok(yawLeft.yaw < -0.4, `Expected negative yaw for left turn, got ${yawLeft.yaw}`);
  assert.ok(nodDown.pitch > 0.35, `Expected positive pitch for downward micro-nod, got ${nodDown.pitch}`);
  assert.equal(nodDown.depthZ, -38);
});

test('GazeDispersionBuffer (I-DT) separates steady eye fixation from active saccadic scanning', () => {
  const buf = new GazeDispersionBuffer(14);

  // Steady fixation around (0.36, 0.70) with natural 0.005 micro-tremor
  let steady = buf.push(0.36, 0.7, 1000);
  for (let i = 1; i <= 8; i++) {
    steady = buf.push(0.36 + (i % 2 === 0 ? 0.004 : -0.004), 0.7 + 0.002, 1000 + i * 33);
  }
  assert.ok(steady.fixationStrength > 0.85, `Expected strong fixation > 0.85, got ${steady.fixationStrength}`);
  assert.ok(steady.saccadeEnergy < 0.1, `Expected low saccadeEnergy < 0.1, got ${steady.saccadeEnergy}`);

  // Rapid scanning jump to right column (0.72, 0.65)
  const scan = buf.push(0.72, 0.65, 1300);
  assert.ok(scan.dispersion > 0.35);
  assert.ok(scan.saccadeEnergy > 0.9, `Expected high saccade energy on eye jump, got ${scan.saccadeEnergy}`);
  assert.ok(scan.fixationStrength < 0.1);
});

test('AdaptiveMicroBaseline calibrates resting face and spikes Z-score on subtle micro-tension', () => {
  const baseline = new AdaptiveMicroBaseline();

  // Feed 25 calm resting frames with natural resting brow/lip level
  for (let i = 0; i < 25; i++) {
    baseline.updateAndScore(0.08, 0.07, 0.06, 0.04, 0.05, 0.03);
  }

  // Subtle unexaggerated serious focus + tiny lip press (+0.16 above resting)
  const z = baseline.updateAndScore(0.24, 0.21, 0.22, 0.03, 0.04, 0.02);
  assert.ok(z.browFocusZ > 2.0, `Expected browFocusZ > 2.0, got ${z.browFocusZ}`);
  assert.ok(z.lipTensionZ > 2.0, `Expected lipTensionZ > 2.0, got ${z.lipTensionZ}`);
  assert.ok(z.compositeResolveZ > 2.0, `Expected compositeResolveZ > 2.0, got ${z.compositeResolveZ}`);
});

test('computeEyeAspectRatio detects wide-open vs squinted vs blinked eyelids', () => {
  const makeEye = (openH: number): NormalizedPoint[] => {
    const pts: NormalizedPoint[] = Array.from({ length: 400 }, () => ({ x: 0.5, y: 0.5 }));
    pts[33] = { x: 0.38, y: 0.42 };
    pts[133] = { x: 0.46, y: 0.42 };
    pts[159] = { x: 0.42, y: 0.42 - openH * 0.5 };
    pts[145] = { x: 0.42, y: 0.42 + openH * 0.5 };

    pts[362] = { x: 0.54, y: 0.42 };
    pts[263] = { x: 0.62, y: 0.42 };
    pts[386] = { x: 0.58, y: 0.42 - openH * 0.5 };
    pts[374] = { x: 0.58, y: 0.42 + openH * 0.5 };
    return pts;
  };

  const openEar = computeEyeAspectRatio(makeEye(0.026));
  const blinkEar = computeEyeAspectRatio(makeEye(0.005));
  assert.ok(openEar > 0.28, `Expected open EAR > 0.28, got ${openEar}`);
  assert.ok(blinkEar < 0.1, `Expected blink EAR < 0.1, got ${blinkEar}`);
});

test('computeCognitivePosteriors produces normalized probabilities matching human mental state', () => {
  const locked = computeCognitivePosteriors({
    seriousFocus: 0.85,
    fixationStrength: 0.92,
    saccadeEnergy: 0.05,
    resolveZ: 2.4,
    hesitation: 0.05,
    satisfaction: 0.02,
    frustration: 0.02,
    blinkSuppression: 0.8,
    boardSettling: false,
  });
  const sum =
    locked.deepFocus +
    locked.commitIntent +
    locked.deliberating +
    locked.anticipation +
    locked.satisfaction +
    locked.frustration;
  assert.ok(Math.abs(sum - 1) < 1e-6, 'Posteriors must sum to 1');
  assert.ok(locked.commitIntent + locked.deepFocus > 0.85);

  const watching = computeCognitivePosteriors({
    seriousFocus: 0.7,
    fixationStrength: 0.8,
    saccadeEnergy: 0.1,
    resolveZ: 1.5,
    hesitation: 0.05,
    satisfaction: 0.05,
    frustration: 0.0,
    blinkSuppression: 0.6,
    boardSettling: true,
  });
  assert.ok(watching.anticipation > 0.7, 'Board settling should shift posterior to anticipation');
});
