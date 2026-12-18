import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CognitiveIntentEngine,
  extractDeepEyeGaze,
  extractMicroExpressionSignals,
  selectTacticalTarget,
  type GameContextSnapshot,
  type TacticalTargetHint,
} from './cognitiveIntentEngine';
import type { BlendshapeCategory, NormalizedPoint } from './visionDecisionEngine';

function makeStillFaceWithIris(irisShiftRight = 0, pitchShift = 0): NormalizedPoint[] {
  const pts: NormalizedPoint[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  // Nose & head frame completely centered and still
  pts[1] = { x: 0.5, y: 0.5 + pitchShift, z: 0 };
  pts[10] = { x: 0.5, y: 0.25, z: 0 };
  pts[152] = { x: 0.5, y: 0.75, z: 0 };

  // Eye sockets
  pts[33] = { x: 0.38, y: 0.42, z: 0 };
  pts[133] = { x: 0.46, y: 0.42, z: 0 };
  pts[159] = { x: 0.42, y: 0.40, z: 0 };
  pts[145] = { x: 0.42, y: 0.44, z: 0 };

  pts[362] = { x: 0.54, y: 0.42, z: 0 };
  pts[263] = { x: 0.62, y: 0.42, z: 0 };
  pts[386] = { x: 0.58, y: 0.40, z: 0 };
  pts[374] = { x: 0.58, y: 0.44, z: 0 };

  // Iris centers: in raw (unmirrored) camera coords, moving iris LEFT = player looking RIGHT
  pts[468] = { x: 0.42 - irisShiftRight * 0.025, y: 0.42, z: 0 };
  pts[473] = { x: 0.58 - irisShiftRight * 0.025, y: 0.42, z: 0 };
  return pts;
}

function makeBlendshapes(overrides: Record<string, number>): BlendshapeCategory[] {
  return Object.entries(overrides).map(([categoryName, score]) => ({ categoryName, score }));
}

const SAMPLE_TARGETS: TacticalTargetHint[] = [
  { id: 'left-base', normX: 0.34, normY: 0.72, leverage: 0.95, isTarget: true, zoneLabel: 'Left Corner' },
  { id: 'center-top', normX: 0.5, normY: 0.36, leverage: 0.35, isTarget: true, zoneLabel: 'Top Center' },
  { id: 'right-base', normX: 0.66, normY: 0.72, leverage: 0.94, isTarget: true, zoneLabel: 'Right Corner' },
];

const PLAYING_CTX: GameContextSnapshot = {
  screenMode: 'playing',
  outcomeWon: false,
  boardSettling: false,
  targetsRemaining: 9,
  shotsLeft: 20,
  tacticalTargets: SAMPLE_TARGETS,
};

test('extractDeepEyeGaze steers left and right purely from eye iris & eye-look with a still head', () => {
  const rightGaze = extractDeepEyeGaze(
    makeStillFaceWithIris(0.9),
    makeBlendshapes({ eyeLookInLeft: 0.65, eyeLookOutRight: 0.65 }),
  );
  const leftGaze = extractDeepEyeGaze(
    makeStillFaceWithIris(-0.9),
    makeBlendshapes({ eyeLookOutLeft: 0.65, eyeLookInRight: 0.65 }),
  );

  assert.equal(rightGaze.hasIris, true);
  assert.ok(rightGaze.gazeX > 0.68, `Expected right gazeX > 0.68, got ${rightGaze.gazeX}`);
  assert.ok(leftGaze.gazeX < 0.32, `Expected left gazeX < 0.32, got ${leftGaze.gazeX}`);
});

test('selectTacticalTarget magnetizes subtle eye gaze onto the smartest nearby bottom corner support', () => {
  const leftPick = selectTacticalTarget(0.39, 0.65, SAMPLE_TARGETS);
  assert.equal(leftPick.label, 'Left Corner');
  assert.ok(Math.abs(leftPick.aimX - 0.34) < 0.03);

  const rightPick = selectTacticalTarget(0.61, 0.65, SAMPLE_TARGETS);
  assert.equal(rightPick.label, 'Right Corner');
  assert.ok(Math.abs(rightPick.aimX - 0.66) < 0.03);
});

test('CognitiveIntentEngine fires cleanly from silent serious focus + eye fixation without big movements', () => {
  const engine = new CognitiveIntentEngine();
  const face = makeStillFaceWithIris(-0.7); // quietly looking at left corner
  const subtleSerious = makeBlendshapes({
    browDownLeft: 0.24,
    browDownRight: 0.24,
    eyeSquintLeft: 0.22,
    eyeSquintRight: 0.22,
    mouthPressLeft: 0.2,
    mouthPressRight: 0.2,
    eyeLookOutLeft: 0.45,
    eyeLookInRight: 0.45,
  });

  let firedAction = null;
  let sawFocusState = false;
  for (let i = 0; i < 24; i++) {
    const decision = engine.step(
      { faceLandmarks: face, faceBlendshapes: subtleSerious, gameContext: PLAYING_CTX },
      1000 + i * 33,
    );
    if (decision.state === 'serious_focus' || decision.state === 'intent_locked') {
      sawFocusState = true;
    }
    if (decision.action) {
      firedAction = decision.action;
      break;
    }
  }

  assert.equal(sawFocusState, true, 'Expected engine to enter serious_focus / intent_locked');
  assert.ok(firedAction, 'Expected silent serious focus lock to fire automatically');
  assert.equal(firedAction.type, 'fire');
});

test('CognitiveIntentEngine holds fire while player is thinking/scanning or while blocks are tumbling', () => {
  const engine = new CognitiveIntentEngine();
  const hesitantBs = makeBlendshapes({ browInnerUp: 0.45, mouthRollLower: 0.35 });

  // Scanning eyes rapidly left <-> right while thinking
  for (let i = 0; i < 16; i++) {
    const sweep = i % 2 === 0 ? -0.95 : 0.95;
    const dec = engine.step(
      {
        faceLandmarks: makeStillFaceWithIris(sweep),
        faceBlendshapes: hesitantBs,
        gameContext: PLAYING_CTX,
      },
      2000 + i * 40,
    );
    assert.equal(dec.action, null, 'Must never fire prematurely while scanning/hesitating');
  }

  // Board actively collapsing -> watches fall patiently
  const settlingCtx: GameContextSnapshot = { ...PLAYING_CTX, boardSettling: true };
  const seriousBs = makeBlendshapes({ browDownLeft: 0.4, browDownRight: 0.4, mouthPressLeft: 0.38 });
  for (let i = 0; i < 25; i++) {
    const dec = engine.step(
      {
        faceLandmarks: makeStillFaceWithIris(-0.6),
        faceBlendshapes: seriousBs,
        gameContext: settlingCtx,
      },
      3000 + i * 33,
    );
    assert.equal(dec.state, 'watching_fall');
    assert.equal(dec.action, null, 'Must wait while pieces are still tumbling');
  }
});

test('subtle calm micro-smile advances on victory screen and micro-signals compute cleanly', () => {
  const signals = extractMicroExpressionSignals(
    makeBlendshapes({ mouthSmileLeft: 0.28, mouthSmileRight: 0.28, cheekSquintLeft: 0.16 }),
    0.9,
    0.1,
  );
  assert.ok(signals.calmSatisfaction > 0.28);

  const engine = new CognitiveIntentEngine();
  const wonCtx: GameContextSnapshot = {
    ...PLAYING_CTX,
    screenMode: 'gameover',
    outcomeWon: true,
    targetsRemaining: 0,
  };
  let nextAction = null;
  for (let i = 0; i < 16; i++) {
    const dec = engine.step(
      {
        faceLandmarks: makeStillFaceWithIris(0),
        faceBlendshapes: makeBlendshapes({ mouthSmileLeft: 0.28, mouthSmileRight: 0.28 }),
        gameContext: wonCtx,
      },
      5000 + i * 35,
    );
    if (dec.action) {
      nextAction = dec.action;
      break;
    }
  }
  assert.ok(nextAction, 'Expected subtle calm smile on victory screen to advance automatically');
  assert.equal(nextAction.type, 'next');
});
