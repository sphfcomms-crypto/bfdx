/**
 * Pure zero-allocation Deep Cognitive & Micro-Expression Intent Engine ("Mind Sync").
 *
 * Reads subtle eye gaze (iris landmarks + ARKit eye-look blendshapes),
 * 52-channel facial micro-expressions (brow focus, eye squint, lip press,
 * micro-nod, blink cadence, subtle smile/frown), and upper-body stillness/posture,
 * then fuses them with live structural stack awareness so the game takes
 * fast, smooth, human-like actions without requiring big movements or gestures.
 */

import {
  OneEuroFilter,
  type BlendshapeCategory,
  type NormalizedPoint,
  type VisionActionEvent,
} from './visionDecisionEngine';
import {
  AdaptiveMicroBaseline,
  GazeDispersionBuffer,
  computeCognitivePosteriors,
  computeEyeAspectRatio,
  decomposeFacialMatrix3D,
  type CognitivePosteriors,
  type HeadPose3D,
} from './temporalSignalProcessor';
import {
  KalmanGazeTracker,
  MIND_SENSITIVITY_PROFILES,
  type MindSensitivityProfile,
} from './kalmanGazeTracker';

export type CognitiveMentalState =
  | 'observing'
  | 'thinking_scan'
  | 'serious_focus'
  | 'intent_locked'
  | 'watching_fall'
  | 'satisfied_next'
  | 'rethink_reset';

export interface TacticalTargetHint {
  id: string;
  normX: number; // 0..1 left -> right in cannon aim plane
  normY: number; // 0..1 top -> bottom in cannon aim plane
  leverage: number; // 0..1 structural collapse value (bottom corners/supports highest)
  isTarget: boolean;
  zoneLabel: string;
}

export interface GameContextSnapshot {
  screenMode: 'title' | 'playing' | 'paused' | 'gameover';
  outcomeWon: boolean;
  boardSettling: boolean;
  targetsRemaining: number;
  shotsLeft: number;
  tacticalTargets: readonly TacticalTargetHint[];
}

export interface CognitiveFrameInput {
  faceLandmarks?: NormalizedPoint[] | null;
  faceBlendshapes?: BlendshapeCategory[] | null;
  facialMatrix?: ArrayLike<number> | null;
  poseLandmarks?: NormalizedPoint[] | null;
  gameContext?: GameContextSnapshot | null;
}

export interface DeepGazeReading {
  hasFace: boolean;
  hasIris: boolean;
  gazeX: number; // 0..1 mirrored left -> right
  gazeY: number; // 0..1 top -> bottom
  headYaw: number; // -1..1
  headPitch: number; // -1..1
  headRoll: number; // -1..1
  headDepthZ: number;
  has3DMatrix: boolean;
}

export interface MicroExpressionSignals {
  seriousFocus: number; // 0..1 concentration / locked-in seriousness
  resolveTension: number; // 0..1 quiet mental commit impulse (lip press, squint, jaw set)
  hesitation: number; // 0..1 doubt / reconsidering
  calmSatisfaction: number; // 0..1 subtle genuine micro-smile / relief
  frustration: number; // 0..1 subtle frown / sigh
  blinkStrength: number; // 0..1 bilateral blink
  postureStillness: number; // 0..1 calm upright/forward-leaning composure
  browFocusRaw: number;
  eyeSquintRaw: number;
  lipTensionRaw: number;
}

export interface CognitiveDecision {
  state: CognitiveMentalState;
  stateLabel: string;
  hasAim: boolean;
  aimNormX: number;
  aimNormY: number;
  rawGazeX: number;
  rawGazeY: number;
  focusLevel: number; // 0..1 serious deep focus
  readiness: number; // 0..1 mental commit lock progress
  stillness: number; // 0..1 gaze & body steadiness
  intentConfidence: number; // 0..1 Bayesian posterior confidence
  gazeDispersion: number; // I-DT bounding dispersion (smaller = tighter eye lock)
  fixationStrength: number; // 0..1 I-DT fixation score
  headPose3D: HeadPose3D;
  posteriors: CognitivePosteriors;
  lockedTargetId: string | null;
  lockedTargetLabel: string;
  profile: MindSensitivityProfile;
  signals: MicroExpressionSignals;
  action: VisionActionEvent | null;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Extract pure eye + micro-head gaze from MediaPipe 478-point FaceLandmarker
 * (iris centers 468 & 473 inside eye corners) fused with ARKit eye-look blendshapes.
 * Works cleanly even when the player keeps their head completely still.
 */
export function extractDeepEyeGaze(
  landmarks: NormalizedPoint[] | null | undefined,
  blendshapes: BlendshapeCategory[] | null | undefined,
  facialMatrix?: ArrayLike<number> | null,
): DeepGazeReading {
  const pose3D = decomposeFacialMatrix3D(facialMatrix);
  let lookInL = 0;
  let lookOutL = 0;
  let lookInR = 0;
  let lookOutR = 0;
  let lookUpL = 0;
  let lookUpR = 0;
  let lookDownL = 0;
  let lookDownR = 0;

  if (blendshapes) {
    for (let i = 0; i < blendshapes.length; i++) {
      const c = blendshapes[i];
      switch (c.categoryName) {
        case 'eyeLookInLeft':
          lookInL = c.score;
          break;
        case 'eyeLookOutLeft':
          lookOutL = c.score;
          break;
        case 'eyeLookInRight':
          lookInR = c.score;
          break;
        case 'eyeLookOutRight':
          lookOutR = c.score;
          break;
        case 'eyeLookUpLeft':
          lookUpL = c.score;
          break;
        case 'eyeLookUpRight':
          lookUpR = c.score;
          break;
        case 'eyeLookDownLeft':
          lookDownL = c.score;
          break;
        case 'eyeLookDownRight':
          lookDownR = c.score;
          break;
      }
    }
  }

  // Blendshape horizontal eye gaze (mirrored for player looking at screen: +right, -left)
  const bsRight = (lookInL + lookOutR) * 0.5;
  const bsLeft = (lookOutL + lookInR) * 0.5;
  const bsGazeDeltaX = clamp(bsRight - bsLeft, -1, 1);
  const bsGazeDeltaY = clamp((lookDownL + lookDownR - lookUpL - lookUpR) * 0.5, -1, 1);

  if (!landmarks || landmarks.length < 10) {
    const hasBs = Boolean(blendshapes && blendshapes.length > 0);
    return {
      hasFace: hasBs || pose3D.valid,
      hasIris: false,
      gazeX: clamp(0.5 + bsGazeDeltaX * 0.45 + pose3D.yaw * 0.28, 0, 1),
      gazeY: clamp(0.56 + bsGazeDeltaY * 0.38 + pose3D.pitch * 0.24, 0, 1),
      headYaw: pose3D.yaw,
      headPitch: pose3D.pitch,
      headRoll: pose3D.roll,
      headDepthZ: pose3D.depthZ,
      has3DMatrix: pose3D.valid,
    };
  }

  // Prefer true metric 3D matrix Euler angles when available; fall back to 2D face geometry
  const nose = landmarks[1] ?? landmarks[4];
  const leftOuter = landmarks[33];
  const rightOuter = landmarks[263];
  const forehead = landmarks[10];
  const chin = landmarks[152];

  let headYaw = pose3D.yaw;
  let headPitch = pose3D.pitch;
  const headRoll = pose3D.roll;

  if (!pose3D.valid) {
    if (leftOuter && rightOuter) {
      const eyeMidX = (leftOuter.x + rightOuter.x) * 0.5;
      const eyeSpan = Math.max(0.06, Math.abs(rightOuter.x - leftOuter.x));
      const noseOffset = (eyeMidX - nose.x) / (eyeSpan * 0.34);
      const posOffset = ((1 - nose.x) - 0.5) / 0.24;
      headYaw = clamp(noseOffset * 0.62 + posOffset * 0.38, -1, 1);
    } else {
      headYaw = clamp(((1 - nose.x) - 0.5) / 0.24, -1, 1);
    }

    if (forehead && chin) {
      const faceMidY = (forehead.y + chin.y) * 0.5;
      const faceH = Math.max(0.08, Math.abs(chin.y - forehead.y));
      const nosePitch = (nose.y - faceMidY) / (faceH * 0.24);
      const posPitch = (nose.y - 0.48) / 0.22;
      headPitch = clamp(nosePitch * 0.65 + posPitch * 0.35, -1, 1);
    } else {
      headPitch = clamp((nose.y - 0.48) / 0.22, -1, 1);
    }
  }

  // Direct iris position inside each eye socket (MediaPipe refined landmarks 468..477)
  let hasIris = false;
  let irisDeltaX = 0;
  let irisDeltaY = 0;

  if (landmarks.length >= 474) {
    const lIris = landmarks[468];
    const rIris = landmarks[473];
    const lOuter = landmarks[33];
    const lInner = landmarks[133];
    const rInner = landmarks[362];
    const rOuter = landmarks[263];
    const lTop = landmarks[159];
    const lBot = landmarks[145];
    const rTop = landmarks[386];
    const rBot = landmarks[374];

    if (lIris && rIris && lOuter && lInner && rInner && rOuter && lTop && lBot && rTop && rBot) {
      hasIris = true;
      const lWidth = Math.max(0.012, Math.abs(lInner.x - lOuter.x));
      const rWidth = Math.max(0.012, Math.abs(rOuter.x - rInner.x));
      const lNormX = (lIris.x - Math.min(lOuter.x, lInner.x)) / lWidth;
      const rNormX = (rIris.x - Math.min(rInner.x, rOuter.x)) / rWidth;
      const avgRawX = (lNormX + rNormX) * 0.5;
      irisDeltaX = clamp((0.5 - avgRawX) * 3.4, -1, 1);

      const lHeight = Math.max(0.008, Math.abs(lBot.y - lTop.y));
      const rHeight = Math.max(0.008, Math.abs(rBot.y - rTop.y));
      const lNormY = (lIris.y - Math.min(lTop.y, lBot.y)) / lHeight;
      const rNormY = (rIris.y - Math.min(rTop.y, rBot.y)) / rHeight;
      const avgRawY = (lNormY + rNormY) * 0.5;
      irisDeltaY = clamp((avgRawY - 0.5) * 2.6, -1, 1);
    }
  }

  // Fuse iris vector + ARKit eye-look blendshapes + true 3D head orientation
  const eyeX = hasIris ? irisDeltaX * 0.58 + bsGazeDeltaX * 0.42 : bsGazeDeltaX;
  const eyeY = hasIris ? irisDeltaY * 0.55 + bsGazeDeltaY * 0.45 : bsGazeDeltaY;

  const fusedX = clamp(0.5 + eyeX * 0.42 + headYaw * 0.26, 0, 1);
  const fusedY = clamp(0.56 + eyeY * 0.34 + headPitch * 0.24, 0, 1);

  return {
    hasFace: true,
    hasIris,
    gazeX: fusedX,
    gazeY: fusedY,
    headYaw,
    headPitch,
    headRoll,
    headDepthZ: pose3D.depthZ,
    has3DMatrix: pose3D.valid,
  };
}

/**
 * Decode subtle, unexaggerated facial micro-expressions & calm posture cues
 * from 52 ARKit blendshapes + upper-body pose landmarks.
 */
export function extractMicroExpressionSignals(
  blendshapes: BlendshapeCategory[] | null | undefined,
  poseStillness: number,
  forwardLeanBonus: number,
): MicroExpressionSignals {
  if (!blendshapes || blendshapes.length === 0) {
    return {
      seriousFocus: clamp(poseStillness * 0.35 + forwardLeanBonus * 0.2, 0, 1),
      resolveTension: 0,
      hesitation: 0,
      calmSatisfaction: 0,
      frustration: 0,
      blinkStrength: 0,
      postureStillness: clamp(poseStillness, 0, 1),
      browFocusRaw: 0,
      eyeSquintRaw: 0,
      lipTensionRaw: 0,
    };
  }

  let browDownL = 0;
  let browDownR = 0;
  let browInnerUp = 0;
  let eyeSquintL = 0;
  let eyeSquintR = 0;
  let eyeBlinkL = 0;
  let eyeBlinkR = 0;
  let mouthPressL = 0;
  let mouthPressR = 0;
  let mouthPucker = 0;
  let mouthClose = 0;
  let jawForward = 0;
  let mouthShrugLower = 0;
  let mouthRollLower = 0;
  let mouthSmileL = 0;
  let mouthSmileR = 0;
  let cheekSquintL = 0;
  let cheekSquintR = 0;
  let mouthFrownL = 0;
  let mouthFrownR = 0;

  for (let i = 0; i < blendshapes.length; i++) {
    const c = blendshapes[i];
    switch (c.categoryName) {
      case 'browDownLeft':
        browDownL = c.score;
        break;
      case 'browDownRight':
        browDownR = c.score;
        break;
      case 'browInnerUp':
        browInnerUp = c.score;
        break;
      case 'eyeSquintLeft':
        eyeSquintL = c.score;
        break;
      case 'eyeSquintRight':
        eyeSquintR = c.score;
        break;
      case 'eyeBlinkLeft':
        eyeBlinkL = c.score;
        break;
      case 'eyeBlinkRight':
        eyeBlinkR = c.score;
        break;
      case 'mouthPressLeft':
        mouthPressL = c.score;
        break;
      case 'mouthPressRight':
        mouthPressR = c.score;
        break;
      case 'mouthPucker':
        mouthPucker = c.score;
        break;
      case 'mouthClose':
        mouthClose = c.score;
        break;
      case 'jawForward':
        jawForward = c.score;
        break;
      case 'mouthShrugLower':
        mouthShrugLower = c.score;
        break;
      case 'mouthRollLower':
        mouthRollLower = c.score;
        break;
      case 'mouthSmileLeft':
        mouthSmileL = c.score;
        break;
      case 'mouthSmileRight':
        mouthSmileR = c.score;
        break;
      case 'cheekSquintLeft':
        cheekSquintL = c.score;
        break;
      case 'cheekSquintRight':
        cheekSquintR = c.score;
        break;
      case 'mouthFrownLeft':
        mouthFrownL = c.score;
        break;
      case 'mouthFrownRight':
        mouthFrownR = c.score;
        break;
    }
  }

  const browDown = (browDownL + browDownR) * 0.5;
  const eyeSquint = (eyeSquintL + eyeSquintR) * 0.5;
  const mouthPress = (mouthPressL + mouthPressR) * 0.5;
  const smile = (mouthSmileL + mouthSmileR) * 0.5;
  const cheek = (cheekSquintL + cheekSquintR) * 0.5;
  const frown = (mouthFrownL + mouthFrownR) * 0.5;
  const blinkStrength = Math.min(eyeBlinkL, eyeBlinkR);

  // Serious concentration does NOT require big faces: subtle brow + narrowed eyes + steady stillness
  const microSeriousFace = clamp(
    browDown * 1.15 + eyeSquint * 0.85 + mouthPress * 0.65 + mouthClose * 0.25,
    0,
    1,
  );
  const seriousFocus = clamp(
    microSeriousFace * 0.62 + poseStillness * 0.28 + forwardLeanBonus * 0.22 - smile * 0.35,
    0,
    1,
  );

  // Subtle internal commit tension (tiny lip press, jaw clench, or narrowed gaze)
  const resolveTension = clamp(
    mouthPress * 1.25 + jawForward * 1.1 + mouthPucker * 0.65 + eyeSquint * 0.6 + browDown * 0.55,
    0,
    1,
  );

  // Hesitation / mental weighing (raised inner brow, rolled/shrugged lip)
  const hesitation = clamp(
    browInnerUp * 0.9 + mouthShrugLower * 0.75 + mouthRollLower * 0.75,
    0,
    1,
  );

  // Subtle satisfaction (genuine calm smile, even small)
  const calmSatisfaction = clamp(smile * 1.15 + cheek * 0.45, 0, 1);

  // Subtle frustration / wanting retry
  const frustration = clamp(frown * 1.05 + browInnerUp * 0.45 - smile * 0.5, 0, 1);

  return {
    seriousFocus,
    resolveTension,
    hesitation,
    calmSatisfaction,
    frustration,
    blinkStrength,
    postureStillness: clamp(poseStillness, 0, 1),
    browFocusRaw: browDown,
    eyeSquintRaw: eyeSquint,
    lipTensionRaw: mouthPress,
  };
}

/**
 * Fuse subtle human eye gaze with live 3D structural stack awareness:
 * selects the highest-leverage weak point near where the player is looking.
 */
export function selectTacticalTarget(
  gazeX: number,
  gazeY: number,
  targets: readonly TacticalTargetHint[] | null | undefined,
): { aimX: number; aimY: number; id: string | null; label: string; snapped: boolean } {
  if (!targets || targets.length === 0) {
    return { aimX: gazeX, aimY: gazeY, id: null, label: 'Free Gaze', snapped: false };
  }

  let best: TacticalTargetHint | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const dx = t.normX - gazeX;
    const dy = (t.normY - gazeY) * 0.72; // horizontal column selection matters most
    const dist = Math.hypot(dx, dy);
    // Strong proximity affinity + structural collapse leverage bonus (keystones win ties)
    const proximityScore = clamp(1 - dist / 0.55, 0, 1);
    const score = proximityScore * 0.64 + t.leverage * 0.36;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }

  if (!best) {
    return { aimX: gazeX, aimY: gazeY, id: null, label: 'Free Gaze', snapped: false };
  }

  const distToBest = Math.hypot(best.normX - gazeX, best.normY - gazeY);
  const magnet = distToBest < 0.28 ? 0.8 : distToBest < 0.45 ? 0.56 : 0.32;
  const aimX = clamp(gazeX + (best.normX - gazeX) * magnet, 0.04, 0.96);
  const aimY = clamp(gazeY + (best.normY - gazeY) * magnet, 0.08, 0.92);

  return {
    aimX,
    aimY,
    id: best.id,
    label: best.zoneLabel,
    snapped: true,
  };
}

const STATE_LABELS: Record<CognitiveMentalState, string> = {
  observing: 'Calm Gaze',
  thinking_scan: 'Thinking',
  serious_focus: 'Deep Focus',
  intent_locked: 'Mind Lock',
  watching_fall: 'Watching',
  satisfied_next: 'Ready Next',
  rethink_reset: 'Re-thinking',
};

const EMPTY_POSTERIORS: CognitivePosteriors = {
  deepFocus: 0.2,
  commitIntent: 0.1,
  deliberating: 0.2,
  anticipation: 0.1,
  satisfaction: 0.2,
  frustration: 0.2,
};

/**
 * Real-time human-thinking decision controller.
 * Combines true 3D facial matrix head pose, I-DT ocular fixation dispersion,
 * EAR blink-suppression, online personal Z-score micro-expression baselines,
 * and Bayesian cognitive posteriors for instant, lag-free, human-like decisions.
 */
export class CognitiveIntentEngine {
  private readonly kalmanGaze = new KalmanGazeTracker();
  private readonly aimFilterX = new OneEuroFilter(1.6, 3.0, 4.0);
  private readonly aimFilterY = new OneEuroFilter(1.6, 3.0, 4.0);
  private readonly dispersionBuffer = new GazeDispersionBuffer(14);
  private readonly microBaseline = new AdaptiveMicroBaseline();

  private profile: MindSensitivityProfile = 'pro';
  private lastMs: number | null = null;
  private lastRawGazeX = 0.5;
  private lastRawGazeY = 0.58;
  private lastGazeX = 0.5;
  private lastGazeY = 0.62;
  private lastAimX = 0.5;
  private lastAimY = 0.64;
  private lastPitch = 0;
  private baseDepthZ = 0;

  // Adaptive resting posture & stillness
  private baseShoulderSpan = 0;
  private lastShoulderMidX = 0.5;
  private lastShoulderMidY = 0.65;
  private postureStillness = 0.85;

  // Temporal fixation, blink-suppression & cognitive state accumulators
  private fixationMs = 0;
  private readiness = 0;
  private smoothFocus = 0;
  private smoothStillness = 0.8;
  private inBlink = false;
  private lastBlinkMs = -9999;
  private postBlinkWindowUntilMs = -9999;

  private lastFireMs = -9999;
  private lastNextMs = -9999;
  private lastResetMs = -9999;
  private nextHoldMs = 0;
  private resetHoldMs = 0;

  setProfile(nextProfile: MindSensitivityProfile): void {
    this.profile = nextProfile;
  }

  getProfile(): MindSensitivityProfile {
    return this.profile;
  }

  /**
   * Zero out webcam bezel mounting angle using the player's current natural gaze.
   */
  recenter(): void {
    this.kalmanGaze.recenter(this.lastRawGazeX, this.lastRawGazeY);
    this.dispersionBuffer.reset();
    this.fixationMs = 0;
    this.readiness = 0;
  }

  reset(): void {
    this.kalmanGaze.reset();
    this.aimFilterX.reset();
    this.aimFilterY.reset();
    this.dispersionBuffer.reset();
    this.microBaseline.reset();
    this.lastMs = null;
    this.lastGazeX = 0.5;
    this.lastGazeY = 0.62;
    this.lastAimX = 0.5;
    this.lastAimY = 0.64;
    this.lastPitch = 0;
    this.baseDepthZ = 0;
    this.fixationMs = 0;
    this.readiness = 0;
    this.smoothFocus = 0;
    this.smoothStillness = 0.8;
    this.inBlink = false;
    this.lastBlinkMs = -9999;
    this.postBlinkWindowUntilMs = -9999;
    this.nextHoldMs = 0;
    this.resetHoldMs = 0;
  }

  step(input: CognitiveFrameInput, nowMs: number): CognitiveDecision {
    const dtMs = this.lastMs === null ? 33 : clamp(nowMs - this.lastMs, 8, 180);
    this.lastMs = nowMs;
    const tuning = MIND_SENSITIVITY_PROFILES[this.profile];

    // 1. Subtle posture & stillness from PoseLandmarker (if available)
    let forwardLeanBonus = 0;
    if (input.poseLandmarks && input.poseLandmarks.length >= 13) {
      const ls = input.poseLandmarks[11];
      const rs = input.poseLandmarks[12];
      const span = Math.hypot(ls.x - rs.x, ls.y - rs.y);
      const midX = (ls.x + rs.x) * 0.5;
      const midY = (ls.y + rs.y) * 0.5;
      const move = Math.hypot(midX - this.lastShoulderMidX, midY - this.lastShoulderMidY);
      this.lastShoulderMidX = midX;
      this.lastShoulderMidY = midY;

      if (this.baseShoulderSpan === 0) {
        this.baseShoulderSpan = span;
      } else {
        this.baseShoulderSpan = this.baseShoulderSpan * 0.992 + span * 0.008;
      }

      const leanDelta = (span - this.baseShoulderSpan) / Math.max(0.08, this.baseShoulderSpan);
      forwardLeanBonus = clamp(leanDelta * 4.2, 0, 0.45);

      const instStill = clamp(1 - move / 0.024, 0, 1);
      this.postureStillness = this.postureStillness * 0.82 + instStill * 0.18;
    } else {
      this.postureStillness = this.postureStillness * 0.95 + 0.82 * 0.05;
    }

    // 2. Deep 3D eye/head gaze + subtle 3D depth lean-in detection
    const gaze = extractDeepEyeGaze(
      input.faceLandmarks,
      input.faceBlendshapes,
      input.facialMatrix,
    );
    if (gaze.has3DMatrix) {
      if (this.baseDepthZ === 0) {
        this.baseDepthZ = gaze.headDepthZ;
      } else {
        this.baseDepthZ = this.baseDepthZ * 0.992 + gaze.headDepthZ * 0.008;
      }
      const depthApproach = (gaze.headDepthZ - this.baseDepthZ) / Math.max(12, Math.abs(this.baseDepthZ));
      forwardLeanBonus = clamp(Math.max(forwardLeanBonus, depthApproach * 3.8), 0, 0.48);
    }

    const headPose3D: HeadPose3D = {
      valid: gaze.has3DMatrix,
      yaw: gaze.headYaw,
      pitch: gaze.headPitch,
      roll: gaze.headRoll,
      depthZ: gaze.headDepthZ,
    };

    const signals = extractMicroExpressionSignals(
      input.faceBlendshapes,
      this.postureStillness,
      forwardLeanBonus,
    );

    if (!gaze.hasFace) {
      this.fixationMs = Math.max(0, this.fixationMs - dtMs * 1.5);
      this.readiness = Math.max(0, this.readiness - dtMs / 400);
      return {
        state: 'observing',
        stateLabel: 'Calm Gaze',
        hasAim: false,
        aimNormX: this.lastAimX,
        aimNormY: this.lastAimY,
        rawGazeX: this.lastGazeX,
        rawGazeY: this.lastGazeY,
        focusLevel: 0,
        readiness: this.readiness,
        stillness: this.postureStillness,
        intentConfidence: 0,
        gazeDispersion: 0,
        fixationStrength: 0,
        headPose3D,
        posteriors: EMPTY_POSTERIORS,
        lockedTargetId: null,
        lockedTargetLabel: 'Smart Lock',
        profile: this.profile,
        signals,
        action: null,
      };
    }

    this.lastRawGazeX = gaze.gazeX;
    this.lastRawGazeY = gaze.gazeY;

    // 2D Constant-Velocity Kalman tracker with saccade-adaptive Q + predictive pursuit lead
    const kalman = this.kalmanGaze.update(gaze.gazeX, gaze.gazeY, nowMs, tuning.predictionSec);
    const filteredGazeX = kalman.predictedX;
    const filteredGazeY = kalman.predictedY;
    this.lastGazeX = kalman.x;
    this.lastGazeY = kalman.y;

    const idt = this.dispersionBuffer.push(kalman.x, kalman.y, nowMs);

    // Online adaptive personal baseline Z-scores across 6 micro-expression channels
    const zScores = this.microBaseline.updateAndScore(
      signals.browFocusRaw,
      signals.eyeSquintRaw,
      signals.lipTensionRaw,
      signals.calmSatisfaction,
      signals.hesitation,
      signals.frustration,
    );

    // Subtle 3D head-nod velocity (downward pitch micro-impulse when deciding)
    const pitchDelta = gaze.headPitch - this.lastPitch;
    this.lastPitch = gaze.headPitch;
    const microNodImpulse = pitchDelta > 0.032 && pitchDelta < 0.24 ? 1 : 0;

    // Fused EAR + blendshape blink detection & cognitive blink-suppression
    const ear = computeEyeAspectRatio(input.faceLandmarks);
    const isEyeClosed = signals.blinkStrength > 0.52 || ear < 0.135;
    if (isEyeClosed) {
      this.inBlink = true;
      this.lastBlinkMs = nowMs;
    } else if (this.inBlink && signals.blinkStrength < 0.24 && ear >= 0.16) {
      this.inBlink = false;
      this.postBlinkWindowUntilMs = nowMs + 340;
    }
    const postBlinkReady = nowMs <= this.postBlinkWindowUntilMs;
    const msSinceBlink = this.lastBlinkMs < 0 ? 1500 : nowMs - this.lastBlinkMs;
    const blinkSuppression = clamp((msSinceBlink - 900) / 2600, 0, 1);

    // Fixation & stillness fused from I-DT dispersion + posture composure
    this.smoothStillness =
      this.smoothStillness * 0.76 + (idt.fixationStrength * 0.72 + this.postureStillness * 0.28) * 0.24;

    const microTensionPeak =
      zScores.compositeResolveZ > tuning.resolveZThreshold || signals.resolveTension > 0.42;

    const isActivelyScanning = idt.saccadeEnergy > 0.42;
    if (isActivelyScanning) {
      this.fixationMs = Math.max(0, this.fixationMs - dtMs * 1.45);
    } else if (!this.inBlink) {
      this.fixationMs += dtMs;
    }

    // Fuse predictive gaze with live structural DAG collapse solver
    const ctx = input.gameContext;
    const tactical = selectTacticalTarget(filteredGazeX, filteredGazeY, ctx?.tacticalTargets);
    this.lastAimX = clamp(this.aimFilterX.filter(tactical.aimX, nowMs), 0, 1);
    this.lastAimY = clamp(this.aimFilterY.filter(tactical.aimY, nowMs), 0, 1);

    // Combined deep serious focus score + normalized 6-axis Bayesian posteriors
    const instFocus = clamp(
      signals.seriousFocus * 0.52 +
        this.smoothStillness * 0.34 +
        blinkSuppression * 0.14 -
        signals.hesitation * 0.35,
      0,
      1,
    );
    this.smoothFocus = this.smoothFocus * 0.75 + instFocus * 0.25;

    const posteriors = computeCognitivePosteriors({
      seriousFocus: this.smoothFocus,
      fixationStrength: idt.fixationStrength,
      saccadeEnergy: idt.saccadeEnergy,
      resolveZ: zScores.compositeResolveZ,
      hesitation: signals.hesitation,
      satisfaction: signals.calmSatisfaction,
      frustration: signals.frustration,
      blinkSuppression,
      boardSettling: Boolean(ctx?.boardSettling),
    });

    const intentConfidence = clamp(
      Math.max(
        posteriors.commitIntent + posteriors.deepFocus * 0.75,
        posteriors.anticipation,
        posteriors.deliberating,
        posteriors.satisfaction,
      ),
      0,
      0.99,
    );

    let state: CognitiveMentalState = 'observing';
    let action: VisionActionEvent | null = null;

    // 3. Context-Aware Human Decision Making (profile-tuned!)
    if (ctx && ctx.screenMode === 'gameover') {
      this.readiness = 0;
      const wantsAdvance =
        signals.calmSatisfaction > 0.24 || zScores.smileZ > 1.8 || microNodImpulse > 0;
      if (wantsAdvance) {
        this.nextHoldMs += dtMs;
        state = 'satisfied_next';
        if (this.nextHoldMs >= 320 && nowMs - this.lastNextMs >= 1300) {
          this.lastNextMs = nowMs;
          this.nextHoldMs = 0;
          action = {
            type: 'next',
            source: 'face',
            label: ctx.outcomeWon ? 'Mind Next Stack' : 'Mind Quick Retry',
          };
        }
      } else {
        this.nextHoldMs = Math.max(0, this.nextHoldMs - dtMs * 1.5);
      }
    } else if (ctx && ctx.boardSettling) {
      state = 'watching_fall';
      this.readiness = Math.max(0, this.readiness - dtMs / 260);
      this.fixationMs = Math.min(this.fixationMs, 180);
    } else {
      this.nextHoldMs = 0;
      const canFire = nowMs - this.lastFireMs >= tuning.fireCooldownMs;

      if (
        signals.hesitation > 0.38 ||
        posteriors.deliberating > 0.56 ||
        (isActivelyScanning && this.fixationMs < 140)
      ) {
        state = 'thinking_scan';
        this.readiness = Math.max(0, this.readiness - dtMs / 340);
      } else if (this.fixationMs >= 105 && this.smoothStillness >= 0.44) {
        const focusBoost =
          1 +
          this.smoothFocus * 0.85 +
          posteriors.commitIntent * 0.45 +
          (microTensionPeak ? 0.5 : 0);
        const chargeRate = (dtMs / tuning.lockDurationMs) * focusBoost;
        this.readiness = clamp(this.readiness + chargeRate, 0, 1);

        state = this.readiness >= 0.44 ? 'intent_locked' : 'serious_focus';

        const fullMentalLock = this.readiness >= 0.99;
        const microCommitFire =
          this.readiness >= tuning.microCommitReadiness &&
          this.smoothFocus >= tuning.microCommitFocus &&
          (microTensionPeak || microNodImpulse > 0 || postBlinkReady);

        if (canFire && (fullMentalLock || microCommitFire)) {
          this.lastFireMs = nowMs;
          this.readiness = 0;
          this.fixationMs = 0;
          this.postBlinkWindowUntilMs = -9999;
          action = {
            type: 'fire',
            source: 'face',
            label: microNodImpulse
              ? `Mind Nod · ${tactical.label}`
              : microTensionPeak
                ? `Focus Strike · ${tactical.label}`
                : `Mind Lock · ${tactical.label}`,
          };
        }
      } else {
        state = this.smoothFocus > 0.46 ? 'serious_focus' : 'observing';
        this.readiness = Math.max(0, this.readiness - dtMs / 450);
      }

      if (
        !action &&
        ctx &&
        ctx.screenMode === 'playing' &&
        ctx.shotsLeft <= 2 &&
        (signals.frustration > 0.55 || posteriors.frustration > 0.55)
      ) {
        this.resetHoldMs += dtMs;
        if (this.resetHoldMs > 280) {
          state = 'rethink_reset';
        }
        if (this.resetHoldMs >= 950 && nowMs - this.lastResetMs >= 1600) {
          this.lastResetMs = nowMs;
          this.resetHoldMs = 0;
          action = { type: 'reset', source: 'face', label: 'Mind Fresh Reset' };
        }
      } else {
        this.resetHoldMs = Math.max(0, this.resetHoldMs - dtMs * 1.6);
      }
    }

    return {
      state,
      stateLabel: STATE_LABELS[state],
      hasAim: true,
      aimNormX: this.lastAimX,
      aimNormY: this.lastAimY,
      rawGazeX: filteredGazeX,
      rawGazeY: filteredGazeY,
      focusLevel: this.smoothFocus,
      readiness: this.readiness,
      stillness: this.smoothStillness,
      intentConfidence,
      gazeDispersion: idt.dispersion,
      fixationStrength: idt.fixationStrength,
      headPose3D,
      posteriors,
      lockedTargetId: tactical.id,
      lockedTargetLabel: tactical.label,
      profile: this.profile,
      signals,
      action,
    };
  }
}
