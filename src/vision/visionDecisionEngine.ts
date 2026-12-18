/**
 * Pure zero-allocation MediaPipe Vision Decision-Making Engine.
 * Fuses 21-point Hand landmarks, 52 ARKit Face blendshapes + landmarks,
 * and 33-point Body pose landmarks into ultra-low-latency arcade controls
 * using adaptive One-Euro filtering and edge-triggered hysteresis.
 */

import type { CognitiveDecision } from './cognitiveIntentEngine';

export interface NormalizedPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface BlendshapeCategory {
  categoryName: string;
  score: number;
}

export type VisionControlMode = 'mind' | 'fusion' | 'hand' | 'face' | 'body';

export type HandSign =
  | 'none'
  | 'point_aim'
  | 'pinch_fire'
  | 'fist_fire'
  | 'peace_reset'
  | 'thumbs_up'
  | 'open_palm';

export type FaceEmotion =
  | 'neutral'
  | 'joy_smile'
  | 'wink_fire'
  | 'mouth_blast'
  | 'focused'
  | 'surprised';

export type BodyPoseCue =
  | 'neutral'
  | 'lean_left'
  | 'lean_right'
  | 'victory_arms'
  | 'punch_fire';

export interface HandClassification {
  sign: HandSign;
  confidence: number;
  aimX: number; // mirrored 0..1 left->right
  aimY: number; // 0..1 top->bottom
  pinchRatio: number;
}

export interface FaceClassification {
  emotion: FaceEmotion;
  confidence: number;
  smileScore: number;
  winkScore: number;
  jawOpenScore: number;
  browFocusScore: number;
  aimX: number;
  aimY: number;
}

export interface BodyClassification {
  pose: BodyPoseCue;
  confidence: number;
  leanAmount: number; // -1 left .. +1 right
  aimX: number;
  aimY: number;
}

export interface VisionFrameInput {
  mode: VisionControlMode;
  handLandmarks?: NormalizedPoint[] | null;
  faceBlendshapes?: BlendshapeCategory[] | null;
  faceLandmarks?: NormalizedPoint[] | null;
  poseLandmarks?: NormalizedPoint[] | null;
}

export interface VisionActionEvent {
  type: 'fire' | 'reset' | 'next' | 'pause';
  source: 'hand' | 'face' | 'body';
  label: string;
}

export interface VisionDecision {
  hasAim: boolean;
  aimNormX: number;
  aimNormY: number;
  activeSource: 'none' | 'hand' | 'face' | 'body' | 'mind';
  hand: HandClassification;
  face: FaceClassification;
  body: BodyClassification;
  cognitive?: CognitiveDecision | null;
  action: VisionActionEvent | null;
  holdProgress: number; // 0..1 for sustained hold gestures (reset/pause)
  holdLabel: string;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function dist2D(a: NormalizedPoint, b: NormalizedPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Adaptive One-Euro Filter (Casiez et al., CHI 2012):
 * Ultra-smooth when holding steady, virtually zero lag on fast flicks.
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;
  private lastVal: number | null = null;
  private lastDeriv = 0;
  private lastTimeMs: number | null = null;

  constructor(minCutoff = 1.6, beta = 3.2, dCutoff = 4.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(cutoff: number, dtSec: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / Math.max(dtSec, 1 / 240));
  }

  reset(): void {
    this.lastVal = null;
    this.lastDeriv = 0;
    this.lastTimeMs = null;
  }

  filter(value: number, timestampMs: number): number {
    if (this.lastVal === null || this.lastTimeMs === null) {
      this.lastVal = value;
      this.lastTimeMs = timestampMs;
      this.lastDeriv = 0;
      return value;
    }

    const dtSec = clamp((timestampMs - this.lastTimeMs) / 1000, 1 / 240, 0.25);
    this.lastTimeMs = timestampMs;

    const rawDeriv = (value - this.lastVal) / dtSec;
    const edAlpha = this.alpha(this.dCutoff, dtSec);
    this.lastDeriv = this.lastDeriv + edAlpha * (rawDeriv - this.lastDeriv);

    const cutoff = this.minCutoff + this.beta * Math.abs(this.lastDeriv);
    const valAlpha = this.alpha(cutoff, dtSec);
    this.lastVal = this.lastVal + valAlpha * (value - this.lastVal);
    return this.lastVal;
  }
}

/**
 * Classify 21-point MediaPipe Hand Landmarks into aiming coordinates + tactile arcade signs.
 * Mirrors X (1 - x) so moving hand right moves cannon aim right naturally.
 */
export function classifyHandGesture(
  landmarks: NormalizedPoint[] | null | undefined,
): HandClassification {
  if (!landmarks || landmarks.length < 21) {
    return { sign: 'none', confidence: 0, aimX: 0.5, aimY: 0.5, pinchRatio: 1 };
  }

  const wrist = landmarks[0];
  const thumbCmc = landmarks[1];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const middlePip = landmarks[10];
  const middleTip = landmarks[12];
  const ringPip = landmarks[14];
  const ringTip = landmarks[16];
  const pinkyPip = landmarks[18];
  const pinkyTip = landmarks[20];

  const palmSize = Math.max(0.06, dist2D(wrist, middleMcp));
  const pinchDist = dist2D(thumbTip, indexTip);
  const pinchRatio = pinchDist / palmSize;

  const isFingerExtended = (tip: NormalizedPoint, pip: NormalizedPoint): boolean => {
    const tipDist = dist2D(tip, wrist);
    const pipDist = dist2D(pip, wrist);
    return tipDist > pipDist * 1.12;
  };

  const indexUp = isFingerExtended(indexTip, indexPip);
  const middleUp = isFingerExtended(middleTip, middlePip);
  const ringUp = isFingerExtended(ringTip, ringPip);
  const pinkyUp = isFingerExtended(pinkyTip, pinkyPip);
  const thumbOut = dist2D(thumbTip, indexMcp) > palmSize * 0.52;
  const thumbHigh = thumbTip.y < wrist.y - palmSize * 0.35 && thumbTip.y < thumbCmc.y;

  // Map comfortable active central box [0.14..0.86] -> [0..1] for effortless full-stack reach
  const rawX = 1 - indexTip.x;
  const rawY = indexTip.y;
  const aimX = clamp((rawX - 0.14) / 0.72, 0, 1);
  const aimY = clamp((rawY - 0.14) / 0.72, 0, 1);

  // 1. Pinch-to-Fire (thumb tip touches index tip cleanly)
  if (pinchRatio < 0.38) {
    return {
      sign: 'pinch_fire',
      confidence: clamp(1 - pinchRatio / 0.42, 0.55, 0.99),
      aimX,
      aimY,
      pinchRatio,
    };
  }

  // 2. Thumbs Up (confirm / next level)
  if (thumbHigh && thumbOut && !indexUp && !middleUp && !ringUp && !pinkyUp) {
    return { sign: 'thumbs_up', confidence: 0.92, aimX, aimY, pinchRatio };
  }

  // 3. Closed Fist (power snap fire)
  if (!indexUp && !middleUp && !ringUp && !pinkyUp) {
    return { sign: 'fist_fire', confidence: 0.88, aimX, aimY, pinchRatio };
  }

  // 4. Peace / Victory Sign (quick stack reset hold)
  if (indexUp && middleUp && !ringUp && !pinkyUp) {
    return { sign: 'peace_reset', confidence: 0.91, aimX, aimY, pinchRatio };
  }

  // 5. Open Palm (all 4 fingers + thumb spread -> pause hold)
  if (indexUp && middleUp && ringUp && pinkyUp && thumbOut) {
    return { sign: 'open_palm', confidence: 0.9, aimX, aimY, pinchRatio };
  }

  // 6. Index Pointing Aim (default fast aiming gesture)
  return {
    sign: 'point_aim',
    confidence: indexUp ? 0.95 : 0.75,
    aimX,
    aimY,
    pinchRatio,
  };
}

/**
 * Classify 52 ARKit FaceLandmarker Blendshapes + face landmarks into
 * real-time emotional expressions & hands-free facial triggers.
 */
export function classifyFaceExpression(
  blendshapes: BlendshapeCategory[] | null | undefined,
  landmarks?: NormalizedPoint[] | null,
): FaceClassification {
  let aimX = 0.5;
  let aimY = 0.5;
  if (landmarks && landmarks.length > 4) {
    const nose = landmarks[1] ?? landmarks[4];
    // Sensitive centered head-steering zone [0.3..0.7] -> [0..1]
    aimX = clamp((1 - nose.x - 0.3) / 0.4, 0, 1);
    aimY = clamp((nose.y - 0.28) / 0.44, 0, 1);
  }

  if (!blendshapes || blendshapes.length === 0) {
    return {
      emotion: 'neutral',
      confidence: 0,
      smileScore: 0,
      winkScore: 0,
      jawOpenScore: 0,
      browFocusScore: 0,
      aimX,
      aimY,
    };
  }

  let smileL = 0;
  let smileR = 0;
  let blinkL = 0;
  let blinkR = 0;
  let jawOpen = 0;
  let browDownL = 0;
  let browDownR = 0;
  let browUp = 0;

  for (let i = 0; i < blendshapes.length; i++) {
    const c = blendshapes[i];
    switch (c.categoryName) {
      case 'mouthSmileLeft':
        smileL = c.score;
        break;
      case 'mouthSmileRight':
        smileR = c.score;
        break;
      case 'eyeBlinkLeft':
        blinkL = c.score;
        break;
      case 'eyeBlinkRight':
        blinkR = c.score;
        break;
      case 'jawOpen':
        jawOpen = c.score;
        break;
      case 'browDownLeft':
        browDownL = c.score;
        break;
      case 'browDownRight':
        browDownR = c.score;
        break;
      case 'browInnerUp':
        browUp = c.score;
        break;
    }
  }

  const smileScore = (smileL + smileR) * 0.5;
  const leftWink = blinkL > 0.54 && blinkR < 0.26 ? blinkL : 0;
  const rightWink = blinkR > 0.54 && blinkL < 0.26 ? blinkR : 0;
  const winkScore = Math.max(leftWink, rightWink);
  const browFocusScore = (browDownL + browDownR) * 0.5;

  if (jawOpen > 0.56) {
    return {
      emotion: 'mouth_blast',
      confidence: clamp(jawOpen, 0.6, 0.99),
      smileScore,
      winkScore,
      jawOpenScore: jawOpen,
      browFocusScore,
      aimX,
      aimY,
    };
  }

  if (winkScore > 0.54) {
    return {
      emotion: 'wink_fire',
      confidence: clamp(winkScore, 0.6, 0.99),
      smileScore,
      winkScore,
      jawOpenScore: jawOpen,
      browFocusScore,
      aimX,
      aimY,
    };
  }

  if (smileScore > 0.46) {
    return {
      emotion: 'joy_smile',
      confidence: clamp(smileScore, 0.55, 0.99),
      smileScore,
      winkScore,
      jawOpenScore: jawOpen,
      browFocusScore,
      aimX,
      aimY,
    };
  }

  if (browUp > 0.52) {
    return {
      emotion: 'surprised',
      confidence: clamp(browUp, 0.55, 0.95),
      smileScore,
      winkScore,
      jawOpenScore: jawOpen,
      browFocusScore,
      aimX,
      aimY,
    };
  }

  if (browFocusScore > 0.42) {
    return {
      emotion: 'focused',
      confidence: clamp(browFocusScore, 0.55, 0.95),
      smileScore,
      winkScore,
      jawOpenScore: jawOpen,
      browFocusScore,
      aimX,
      aimY,
    };
  }

  return {
    emotion: 'neutral',
    confidence: 0.8,
    smileScore,
    winkScore,
    jawOpenScore: jawOpen,
    browFocusScore,
    aimX,
    aimY,
  };
}

/**
 * Classify 33-point MediaPipe PoseLandmarker upper-body posture into
 * body lean steering, victory cheer arms, and punch-fire cues.
 */
export function classifyBodyPose(
  landmarks: NormalizedPoint[] | null | undefined,
): BodyClassification {
  if (!landmarks || landmarks.length < 17) {
    return { pose: 'neutral', confidence: 0, leanAmount: 0, aimX: 0.5, aimY: 0.5 };
  }

  const nose = landmarks[0];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftWrist = landmarks[15];
  const rightWrist = landmarks[16];

  const shoulderWidth = Math.max(0.08, dist2D(leftShoulder, rightShoulder));
  const shoulderMidX = (leftShoulder.x + rightShoulder.x) * 0.5;
  const shoulderMidY = (leftShoulder.y + rightShoulder.y) * 0.5;

  // Mirrored horizontal torso shift + shoulder tilt
  const mirroredMidX = 1 - shoulderMidX;
  const shiftLean = clamp((mirroredMidX - 0.5) / 0.24, -1, 1);
  const tiltLean = clamp((leftShoulder.y - rightShoulder.y) / (shoulderWidth * 0.45), -1, 1);
  const leanAmount = clamp(shiftLean * 0.72 + tiltLean * 0.28, -1, 1);

  const aimX = clamp(0.5 + leanAmount * 0.48, 0, 1);
  const aimY = clamp((shoulderMidY - 0.25) / 0.5, 0.15, 0.85);

  const leftVis = leftWrist.visibility ?? 1;
  const rightVis = rightWrist.visibility ?? 1;

  // Both hands raised above nose -> celebratory Victory Cheer (advance / celebrate)
  if (
    leftVis > 0.45 &&
    rightVis > 0.45 &&
    leftWrist.y < nose.y - 0.04 &&
    rightWrist.y < nose.y - 0.04
  ) {
    return { pose: 'victory_arms', confidence: 0.92, leanAmount, aimX, aimY };
  }

  // Forward punch thrust (either wrist pushed strongly forward in z toward camera)
  const leftZ = leftWrist.z ?? 0;
  const rightZ = rightWrist.z ?? 0;
  const shoulderZ = ((leftShoulder.z ?? 0) + (rightShoulder.z ?? 0)) * 0.5;
  if (
    (leftVis > 0.5 && leftZ < shoulderZ - 0.38) ||
    (rightVis > 0.5 && rightZ < shoulderZ - 0.38)
  ) {
    return { pose: 'punch_fire', confidence: 0.86, leanAmount, aimX, aimY };
  }

  if (leanAmount < -0.28) {
    return { pose: 'lean_left', confidence: clamp(-leanAmount, 0.55, 0.98), leanAmount, aimX, aimY };
  }
  if (leanAmount > 0.28) {
    return { pose: 'lean_right', confidence: clamp(leanAmount, 0.55, 0.98), leanAmount, aimX, aimY };
  }

  return { pose: 'neutral', confidence: 0.8, leanAmount, aimX, aimY };
}

/**
 * Stateful real-time decision-making controller with rising-edge hysteresis,
 * cooldown protection, hold-to-confirm safety on reset/pause, and One-Euro aim smoothing.
 */
export class VisionDecisionEngine {
  private readonly filterX = new OneEuroFilter(1.6, 3.2, 4.0);
  private readonly filterY = new OneEuroFilter(1.6, 3.2, 4.0);

  private lastAimX = 0.5;
  private lastAimY = 0.5;
  private lastFireMs = -9999;
  private lastResetMs = -9999;
  private lastNextMs = -9999;
  private lastPauseMs = -9999;

  private pinchLatched = false;
  private fistLatched = false;
  private faceFireLatched = false;
  private bodyPunchLatched = false;
  private nextLatched = false;

  private peaceHoldStartMs: number | null = null;
  private palmHoldStartMs: number | null = null;

  private readonly fireCooldownMs = 340;
  private readonly holdResetDurationMs = 560;
  private readonly holdPauseDurationMs = 760;

  reset(): void {
    this.filterX.reset();
    this.filterY.reset();
    this.lastAimX = 0.5;
    this.lastAimY = 0.5;
    this.pinchLatched = false;
    this.fistLatched = false;
    this.faceFireLatched = false;
    this.bodyPunchLatched = false;
    this.nextLatched = false;
    this.peaceHoldStartMs = null;
    this.palmHoldStartMs = null;
  }

  step(input: VisionFrameInput, nowMs: number): VisionDecision {
    const useHand = input.mode === 'fusion' || input.mode === 'hand';
    const useFace = input.mode === 'fusion' || input.mode === 'face';
    const useBody = input.mode === 'fusion' || input.mode === 'body';

    const hand = useHand
      ? classifyHandGesture(input.handLandmarks)
      : { sign: 'none' as HandSign, confidence: 0, aimX: 0.5, aimY: 0.5, pinchRatio: 1 };

    const face = useFace
      ? classifyFaceExpression(input.faceBlendshapes, input.faceLandmarks)
      : {
          emotion: 'neutral' as FaceEmotion,
          confidence: 0,
          smileScore: 0,
          winkScore: 0,
          jawOpenScore: 0,
          browFocusScore: 0,
          aimX: 0.5,
          aimY: 0.5,
        };

    const body = useBody
      ? classifyBodyPose(input.poseLandmarks)
      : { pose: 'neutral' as BodyPoseCue, confidence: 0, leanAmount: 0, aimX: 0.5, aimY: 0.5 };

    // 1. Sensor-fusion aim priority: Hand (highest precision) -> Face head-tracking -> Body lean
    let hasAim = false;
    let rawAimX = this.lastAimX;
    let rawAimY = this.lastAimY;
    let activeSource: 'none' | 'hand' | 'face' | 'body' = 'none';

    if (useHand && hand.sign !== 'none') {
      hasAim = true;
      rawAimX = hand.aimX;
      rawAimY = hand.aimY;
      activeSource = 'hand';
      // Subtle body-lean assist in fusion mode (up to +-12%)
      if (useBody && body.confidence > 0.5 && Math.abs(body.leanAmount) > 0.35) {
        rawAimX = clamp(rawAimX + body.leanAmount * 0.1, 0, 1);
      }
    } else if (useFace && input.faceLandmarks && input.faceLandmarks.length > 4) {
      hasAim = true;
      rawAimX = face.aimX;
      rawAimY = face.aimY;
      activeSource = 'face';
    } else if (useBody && input.poseLandmarks && input.poseLandmarks.length >= 17) {
      hasAim = true;
      rawAimX = body.aimX;
      rawAimY = body.aimY;
      activeSource = 'body';
    }

    if (hasAim) {
      this.lastAimX = clamp(this.filterX.filter(rawAimX, nowMs), 0, 1);
      this.lastAimY = clamp(this.filterY.filter(rawAimY, nowMs), 0, 1);
    }

    // 2. Edge-triggered instant Fire decision with hysteresis
    let action: VisionActionEvent | null = null;
    const canFire = nowMs - this.lastFireMs >= this.fireCooldownMs;

    // Hand Pinch-to-Fire (hysteresis release at pinchRatio > 0.52)
    if (hand.sign === 'pinch_fire') {
      if (!this.pinchLatched && canFire) {
        this.pinchLatched = true;
        this.lastFireMs = nowMs;
        action = { type: 'fire', source: 'hand', label: 'Pinch Blast' };
      }
    } else if (hand.pinchRatio > 0.52 || hand.sign === 'none') {
      this.pinchLatched = false;
    }

    // Hand Fist-Snap Fire
    if (!action && hand.sign === 'fist_fire') {
      if (!this.fistLatched && canFire) {
        this.fistLatched = true;
        this.lastFireMs = nowMs;
        action = { type: 'fire', source: 'hand', label: 'Fist Shot' };
      }
    } else if (hand.sign !== 'fist_fire') {
      this.fistLatched = false;
    }

    // Face Wink or Mouth-Open Blast Fire (hands-free!)
    const faceFireActive = face.emotion === 'wink_fire' || face.emotion === 'mouth_blast';
    if (!action && faceFireActive) {
      if (!this.faceFireLatched && canFire) {
        this.faceFireLatched = true;
        this.lastFireMs = nowMs;
        action = {
          type: 'fire',
          source: 'face',
          label: face.emotion === 'wink_fire' ? 'Wink Shot' : 'Mouth Blast',
        };
      }
    } else if (!faceFireActive) {
      this.faceFireLatched = false;
    }

    // Body Punch Fire
    if (!action && body.pose === 'punch_fire') {
      if (!this.bodyPunchLatched && canFire) {
        this.bodyPunchLatched = true;
        this.lastFireMs = nowMs;
        action = { type: 'fire', source: 'body', label: 'Punch Shot' };
      }
    } else if (body.pose !== 'punch_fire') {
      this.bodyPunchLatched = false;
    }

    // 3. Sustained Hold Gestures (prevent accidental resets or pauses during rapid play)
    let holdProgress = 0;
    let holdLabel = '';

    if (hand.sign === 'peace_reset') {
      if (this.peaceHoldStartMs === null) {
        this.peaceHoldStartMs = nowMs;
      }
      const held = nowMs - this.peaceHoldStartMs;
      holdProgress = clamp(held / this.holdResetDurationMs, 0, 1);
      holdLabel = 'Hold Peace to Reset';
      if (!action && held >= this.holdResetDurationMs && nowMs - this.lastResetMs >= 1100) {
        this.lastResetMs = nowMs;
        this.peaceHoldStartMs = null;
        holdProgress = 0;
        action = { type: 'reset', source: 'hand', label: 'Peace Reset' };
      }
    } else {
      this.peaceHoldStartMs = null;
    }

    if (hand.sign === 'open_palm') {
      if (this.palmHoldStartMs === null) {
        this.palmHoldStartMs = nowMs;
      }
      const held = nowMs - this.palmHoldStartMs;
      holdProgress = clamp(held / this.holdPauseDurationMs, 0, 1);
      holdLabel = 'Hold Palm to Pause';
      if (!action && held >= this.holdPauseDurationMs && nowMs - this.lastPauseMs >= 1400) {
        this.lastPauseMs = nowMs;
        this.palmHoldStartMs = null;
        holdProgress = 0;
        action = { type: 'pause', source: 'hand', label: 'Palm Pause' };
      }
    } else {
      this.palmHoldStartMs = null;
    }

    // 4. Celebratory Next / Confirm Triggers (Thumbs Up, Big Joy Smile, or Both Arms Up)
    const nextCue =
      hand.sign === 'thumbs_up'
        ? { source: 'hand' as const, label: 'Thumbs Up Next' }
        : body.pose === 'victory_arms'
          ? { source: 'body' as const, label: 'Victory Arms Next' }
          : face.emotion === 'joy_smile' && face.smileScore > 0.68
            ? { source: 'face' as const, label: 'Smile Advance' }
            : null;

    if (!action && nextCue) {
      if (!this.nextLatched && nowMs - this.lastNextMs >= 1200) {
        this.nextLatched = true;
        this.lastNextMs = nowMs;
        action = { type: 'next', source: nextCue.source, label: nextCue.label };
      }
    } else if (!nextCue) {
      this.nextLatched = false;
    }

    return {
      hasAim,
      aimNormX: this.lastAimX,
      aimNormY: this.lastAimY,
      activeSource,
      hand,
      face,
      body,
      action,
      holdProgress,
      holdLabel,
    };
  }
}
