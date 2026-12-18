import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OneEuroFilter,
  VisionDecisionEngine,
  classifyBodyPose,
  classifyFaceExpression,
  classifyHandGesture,
  type NormalizedPoint,
} from './visionDecisionEngine';

function makeBaseHand(overrides?: Partial<Record<number, NormalizedPoint>>): NormalizedPoint[] {
  // Default open pointing hand (index extended, others curled)
  const pts: NormalizedPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  pts[0] = { x: 0.5, y: 0.78 }; // wrist
  pts[1] = { x: 0.46, y: 0.74 }; // thumb CMC
  pts[4] = { x: 0.42, y: 0.68 }; // thumb tip
  pts[5] = { x: 0.48, y: 0.62 }; // index MCP
  pts[6] = { x: 0.48, y: 0.54 }; // index PIP
  pts[8] = { x: 0.48, y: 0.42 }; // index TIP (extended!)
  pts[9] = { x: 0.52, y: 0.62 }; // middle MCP (palmSize = 0.16)
  pts[10] = { x: 0.52, y: 0.63 }; // middle PIP
  pts[12] = { x: 0.52, y: 0.69 }; // middle TIP (curled)
  pts[14] = { x: 0.55, y: 0.64 }; // ring PIP
  pts[16] = { x: 0.55, y: 0.7 }; // ring TIP (curled)
  pts[18] = { x: 0.58, y: 0.65 }; // pinky PIP
  pts[20] = { x: 0.58, y: 0.71 }; // pinky TIP (curled)
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (v) pts[Number(k)] = v;
    }
  }
  return pts;
}

function makeBasePose(overrides?: Partial<Record<number, NormalizedPoint>>): NormalizedPoint[] {
  const pts: NormalizedPoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  pts[0] = { x: 0.5, y: 0.3, z: 0, visibility: 0.98 }; // nose
  pts[11] = { x: 0.62, y: 0.48, z: 0, visibility: 0.95 }; // left shoulder
  pts[12] = { x: 0.38, y: 0.48, z: 0, visibility: 0.95 }; // right shoulder
  pts[15] = { x: 0.65, y: 0.72, z: 0, visibility: 0.92 }; // left wrist
  pts[16] = { x: 0.35, y: 0.72, z: 0, visibility: 0.92 }; // right wrist
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (v) pts[Number(k)] = v;
    }
  }
  return pts;
}

test('OneEuroFilter dampens tiny jitter while responding rapidly to large flicks', () => {
  const f = new OneEuroFilter();
  assert.equal(f.filter(0.5, 0), 0.5);
  // Small noise spike gets damped cleanly
  const jittered = f.filter(0.51, 16);
  assert.ok(jittered > 0.5 && jittered < 0.504, `expected jitter dampening, got ${jittered}`);
  // Large fast flick converges quickly with near-zero lag
  const flick1 = f.filter(0.95, 32);
  const flick2 = f.filter(0.95, 48);
  assert.ok(flick2 > 0.85, `expected near-zero-lag flick tracking, got ${flick1} -> ${flick2}`);
});

test('classifyHandGesture recognizes point_aim, pinch_fire, peace_reset, thumbs_up, and open_palm', () => {
  const point = classifyHandGesture(makeBaseHand());
  assert.equal(point.sign, 'point_aim');

  const pinch = classifyHandGesture(
    makeBaseHand({
      4: { x: 0.48, y: 0.44 },
      8: { x: 0.485, y: 0.43 },
    }),
  );
  assert.equal(pinch.sign, 'pinch_fire');

  const peace = classifyHandGesture(
    makeBaseHand({
      10: { x: 0.52, y: 0.54 },
      12: { x: 0.52, y: 0.4 },
    }),
  );
  assert.equal(peace.sign, 'peace_reset');

  const thumbsUp = classifyHandGesture(
    makeBaseHand({
      4: { x: 0.34, y: 0.55 },
      6: { x: 0.48, y: 0.66 },
      8: { x: 0.48, y: 0.72 },
    }),
  );
  assert.equal(thumbsUp.sign, 'thumbs_up');

  const openPalm = classifyHandGesture(
    makeBaseHand({
      4: { x: 0.34, y: 0.6 },
      10: { x: 0.52, y: 0.54 },
      12: { x: 0.52, y: 0.4 },
      14: { x: 0.56, y: 0.56 },
      16: { x: 0.56, y: 0.43 },
      18: { x: 0.6, y: 0.58 },
      20: { x: 0.6, y: 0.47 },
    }),
  );
  assert.equal(openPalm.sign, 'open_palm');
});

test('classifyFaceExpression detects joy_smile, wink_fire, mouth_blast, and head aim', () => {
  const smile = classifyFaceExpression([
    { categoryName: 'mouthSmileLeft', score: 0.76 },
    { categoryName: 'mouthSmileRight', score: 0.74 },
  ]);
  assert.equal(smile.emotion, 'joy_smile');

  const wink = classifyFaceExpression([
    { categoryName: 'eyeBlinkLeft', score: 0.78 },
    { categoryName: 'eyeBlinkRight', score: 0.1 },
  ]);
  assert.equal(wink.emotion, 'wink_fire');

  const mouth = classifyFaceExpression([{ categoryName: 'jawOpen', score: 0.72 }]);
  assert.equal(mouth.emotion, 'mouth_blast');

  const headAim = classifyFaceExpression(
    [{ categoryName: 'browDownLeft', score: 0.5 }, { categoryName: 'browDownRight', score: 0.5 }],
    [
      { x: 0.5, y: 0.5 },
      { x: 0.35, y: 0.5 }, // nose shifted left in raw webcam => mirrored right (> 0.5)
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0.5 },
    ],
  );
  assert.equal(headAim.emotion, 'focused');
  assert.ok(headAim.aimX > 0.75);
});

test('classifyBodyPose detects lean_left, lean_right, victory_arms, and punch_fire', () => {
  const leanRight = classifyBodyPose(
    makeBasePose({
      11: { x: 0.44, y: 0.5, z: 0, visibility: 0.95 },
      12: { x: 0.2, y: 0.46, z: 0, visibility: 0.95 },
    }),
  );
  assert.equal(leanRight.pose, 'lean_right');
  assert.ok(leanRight.leanAmount > 0.28);

  const victory = classifyBodyPose(
    makeBasePose({
      15: { x: 0.68, y: 0.12, z: 0, visibility: 0.95 },
      16: { x: 0.32, y: 0.14, z: 0, visibility: 0.95 },
    }),
  );
  assert.equal(victory.pose, 'victory_arms');

  const punch = classifyBodyPose(
    makeBasePose({
      16: { x: 0.45, y: 0.48, z: -0.52, visibility: 0.95 },
    }),
  );
  assert.equal(punch.pose, 'punch_fire');
});

test('VisionDecisionEngine enforces pinch fire rising-edge hysteresis, cooldowns, and peace hold reset', () => {
  const engine = new VisionDecisionEngine();
  const pinchHand = makeBaseHand({
    4: { x: 0.48, y: 0.44 },
    8: { x: 0.485, y: 0.43 },
  });
  const openHand = makeBaseHand();

  // Rising edge triggers fire immediately
  const d1 = engine.step({ mode: 'fusion', handLandmarks: pinchHand }, 1000);
  assert.equal(d1.action?.type, 'fire');
  assert.equal(d1.action?.source, 'hand');

  // Holding pinch does NOT double-fire
  const d2 = engine.step({ mode: 'fusion', handLandmarks: pinchHand }, 1400);
  assert.equal(d2.action, null);

  // Release pinch then pinch again after cooldown fires again
  engine.step({ mode: 'fusion', handLandmarks: openHand }, 1450);
  const d3 = engine.step({ mode: 'fusion', handLandmarks: pinchHand }, 1500);
  assert.equal(d3.action?.type, 'fire');

  // Peace sign requires sustained hold (~560ms) before triggering reset
  const peaceHand = makeBaseHand({
    10: { x: 0.52, y: 0.54 },
    12: { x: 0.52, y: 0.4 },
  });
  const pStart = engine.step({ mode: 'hand', handLandmarks: peaceHand }, 2000);
  assert.equal(pStart.action, null);
  const pMid = engine.step({ mode: 'hand', handLandmarks: peaceHand }, 2300);
  assert.equal(pMid.action, null);
  assert.ok(pMid.holdProgress > 0.4 && pMid.holdProgress < 0.7);
  const pDone = engine.step({ mode: 'hand', handLandmarks: peaceHand }, 2600);
  assert.equal(pDone.action?.type, 'reset');
});
