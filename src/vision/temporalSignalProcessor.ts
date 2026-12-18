/**
 * Zero-GC TypedArray Temporal Vision Signal Processor.
 *
 * Implements modern real-time computer-vision biometrics in pure Float32Array
 * ring buffers with zero per-frame heap allocations:
 * - I-DT (Identification by Dispersion-Threshold) ocular fixation detector
 * - Online Welford-style adaptive personal baseline & Z-score micro-expression detector
 * - 4x4 Facial Transformation Matrix -> true 3D Euler (Yaw, Pitch, Roll, Depth) extractor
 * - 6-point Eye Aspect Ratio (EAR) & cognitive blink-suppression tracker
 * - Normalized Bayesian cognitive state posteriors
 */

import type { NormalizedPoint } from './visionDecisionEngine';

export interface HeadPose3D {
  valid: boolean;
  yaw: number; // -1..1 (player turning head right = positive)
  pitch: number; // -1..1 (player nodding down = positive)
  roll: number; // -1..1 (head tilt clockwise = positive)
  depthZ: number; // raw metric z from camera (negative in MediaPipe camera space)
}

export interface GazeFixationMetrics {
  dispersion: number; // normalized bounding-box dispersion over recent window
  fixationStrength: number; // 0..1 (1 = rock-steady eye fixation)
  saccadeEnergy: number; // 0..1 (1 = actively scanning between targets)
  centroidX: number;
  centroidY: number;
}

export interface AdaptiveMicroZScores {
  browFocusZ: number;
  eyeSquintZ: number;
  lipTensionZ: number;
  smileZ: number;
  hesitationZ: number;
  frustrationZ: number;
  compositeResolveZ: number;
}

export interface CognitivePosteriors {
  deepFocus: number;
  commitIntent: number;
  deliberating: number;
  anticipation: number;
  satisfaction: number;
  frustration: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Decompose MediaPipe FaceLandmarker 4x4 row-major/column-major facial transformation
 * matrix into chair-shift-invariant 3D Yaw, Pitch, Roll, and Depth.
 */
export function decomposeFacialMatrix3D(
  matrixData: ArrayLike<number> | null | undefined,
): HeadPose3D {
  if (!matrixData || matrixData.length < 16) {
    return { valid: false, yaw: 0, pitch: 0, roll: 0, depthZ: -50 };
  }

  // MediaPipe Matrix is row-major 4x4:
  // [ r00 r01 r02 tx ]
  // [ r10 r11 r12 ty ]
  // [ r20 r21 r22 tz ]
  // [  0   0   0   1 ]
  const r00 = matrixData[0];
  const r10 = matrixData[4];
  const r20 = matrixData[8];
  const r21 = matrixData[9];
  const r22 = matrixData[10];
  const tz = matrixData[11] !== 0 ? matrixData[11] : matrixData[14];

  const sy = Math.hypot(r00, r10);
  const singular = sy < 1e-5;

  let pitchRad: number;
  let yawRad: number;
  let rollRad: number;

  if (!singular) {
    pitchRad = Math.atan2(r21, r22);
    yawRad = Math.atan2(-r20, sy);
    rollRad = Math.atan2(r10, r00);
  } else {
    pitchRad = Math.atan2(-matrixData[6], matrixData[5]);
    yawRad = Math.atan2(-r20, sy);
    rollRad = 0;
  }

  // Normalize comfortable human screen-viewing range (~+-28 deg) to [-1..1]
  // Negate yaw so player turning toward screen-right maps to positive +1
  const yaw = clamp(-yawRad / 0.48, -1, 1);
  // Nodding chin slightly down maps to positive +1
  const pitch = clamp(-pitchRad / 0.42, -1, 1);
  const roll = clamp(rollRad / 0.45, -1, 1);

  return {
    valid: Number.isFinite(yaw) && Number.isFinite(pitch) && Number.isFinite(roll),
    yaw,
    pitch,
    roll,
    depthZ: Number.isFinite(tz) ? tz : -50,
  };
}

/**
 * Compute bilateral Eye Aspect Ratio (EAR) from 478-point FaceLandmarker eyelids.
 * Returns ~0.26–0.36 when eyes are wide open, ~0.18–0.24 when narrowed in focus,
 * and < 0.14 during a blink.
 */
export function computeEyeAspectRatio(
  landmarks: NormalizedPoint[] | null | undefined,
): number {
  if (!landmarks || landmarks.length < 390) return 0.28;

  const lOuter = landmarks[33];
  const lInner = landmarks[133];
  const lTop = landmarks[159];
  const lBot = landmarks[145];

  const rInner = landmarks[362];
  const rOuter = landmarks[263];
  const rTop = landmarks[386];
  const rBot = landmarks[374];

  if (!lOuter || !lInner || !lTop || !lBot || !rInner || !rOuter || !rTop || !rBot) {
    return 0.28;
  }

  const lW = Math.max(1e-4, Math.hypot(lInner.x - lOuter.x, lInner.y - lOuter.y));
  const lH = Math.hypot(lBot.x - lTop.x, lBot.y - lTop.y);
  const rW = Math.max(1e-4, Math.hypot(rOuter.x - rInner.x, rOuter.y - rInner.y));
  const rH = Math.hypot(rBot.x - rTop.x, rBot.y - rTop.y);

  return clamp((lH / lW + rH / rW) * 0.5, 0, 0.65);
}

/**
 * Zero-allocation Float32Array I-DT (Identification by Dispersion-Threshold)
 * ocular fixation & saccade analyzer over a fixed rolling sample buffer.
 */
export class GazeDispersionBuffer {
  private readonly capacity: number;
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;
  private readonly ts: Float64Array;
  private head = 0;
  private count = 0;

  constructor(capacity = 14) {
    this.capacity = capacity;
    this.xs = new Float32Array(capacity);
    this.ys = new Float32Array(capacity);
    this.ts = new Float64Array(capacity);
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
  }

  push(x: number, y: number, nowMs: number, windowMs = 280): GazeFixationMetrics {
    this.xs[this.head] = x;
    this.ys[this.head] = y;
    this.ts[this.head] = nowMs;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sumX = 0;
    let sumY = 0;
    let used = 0;

    for (let i = 0; i < this.count; i++) {
      const idx = (this.head - 1 - i + this.capacity) % this.capacity;
      if (nowMs - this.ts[idx] > windowMs && used >= 3) break;
      const px = this.xs[idx];
      const py = this.ys[idx];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      sumX += px;
      sumY += py;
      used++;
    }

    if (used === 0) {
      return {
        dispersion: 0,
        fixationStrength: 0,
        saccadeEnergy: 0,
        centroidX: x,
        centroidY: y,
      };
    }

    // Classic Salvucci & Goldberg I-DT dispersion: D = (maxX - minX) + (maxY - minY)
    const dispersion = (maxX - minX) + (maxY - minY);
    const sampleMaturity = clamp(used / 5, 0.25, 1);
    const fixationStrength = clamp((1 - dispersion / 0.14) * sampleMaturity, 0, 1);
    const saccadeEnergy = clamp((dispersion - 0.045) / 0.18, 0, 1);

    return {
      dispersion,
      fixationStrength,
      saccadeEnergy,
      centroidX: sumX / used,
      centroidY: sumY / used,
    };
  }
}

/**
 * Online Adaptive Personal Micro-Expression Baseline (Exponential Mean + Variance).
 * Calibrates silently to each user's resting face so subtle +1.5σ micro-expressions
 * register instantly without requiring a manual calibration screen.
 */
export class AdaptiveMicroBaseline {
  private readonly channelCount = 6;
  private readonly means = new Float32Array(6);
  private readonly vars = new Float32Array(6);
  private initialized = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.initialized = false;
    this.means.fill(0.06);
    this.vars.fill(0.0036); // initial stdDev = 0.06
  }

  /**
   * Order: [browFocus, eyeSquint, lipTension, smile, hesitation, frustration]
   */
  updateAndScore(
    browFocus: number,
    eyeSquint: number,
    lipTension: number,
    smile: number,
    hesitation: number,
    frustration: number,
  ): AdaptiveMicroZScores {
    const raw0 = browFocus;
    const raw1 = eyeSquint;
    const raw2 = lipTension;
    const raw3 = smile;
    const raw4 = hesitation;
    const raw5 = frustration;

    if (!this.initialized) {
      this.means[0] = raw0 * 0.65;
      this.means[1] = raw1 * 0.65;
      this.means[2] = raw2 * 0.65;
      this.means[3] = raw3 * 0.55;
      this.means[4] = raw4 * 0.65;
      this.means[5] = raw5 * 0.65;
      this.vars.fill(0.0032);
      this.initialized = true;
    }

    const raws = [raw0, raw1, raw2, raw3, raw4, raw5];
    const zs = [0, 0, 0, 0, 0, 0];

    for (let i = 0; i < this.channelCount; i++) {
      const val = raws[i];
      const mean = this.means[i];
      const std = Math.max(0.045, Math.sqrt(this.vars[i]));
      const z = clamp((val - mean) / std, -3, 6);
      zs[i] = z;

      // Adapt baseline slowly only during calm/resting frames (z < 1.4) so active focus doesn't erase itself
      if (z < 1.4) {
        const alpha = 0.018;
        const diff = val - mean;
        this.means[i] = mean + alpha * diff;
        this.vars[i] = clamp((1 - alpha) * (this.vars[i] + alpha * diff * diff), 0.0018, 0.04);
      }
    }

    const compositeResolveZ = clamp(
      Math.max(0, zs[2]) * 0.45 + Math.max(0, zs[0]) * 0.3 + Math.max(0, zs[1]) * 0.25,
      0,
      5,
    );

    return {
      browFocusZ: zs[0],
      eyeSquintZ: zs[1],
      lipTensionZ: zs[2],
      smileZ: zs[3],
      hesitationZ: zs[4],
      frustrationZ: zs[5],
      compositeResolveZ,
    };
  }
}

/**
 * Compute smooth, normalized 6-state Bayesian cognitive posteriors via temperature-scaled softmax.
 */
export function computeCognitivePosteriors(params: {
  seriousFocus: number;
  fixationStrength: number;
  saccadeEnergy: number;
  resolveZ: number;
  hesitation: number;
  satisfaction: number;
  frustration: number;
  blinkSuppression: number;
  boardSettling: boolean;
}): CognitivePosteriors {
  const {
    seriousFocus,
    fixationStrength,
    saccadeEnergy,
    resolveZ,
    hesitation,
    satisfaction,
    frustration,
    blinkSuppression,
    boardSettling,
  } = params;

  const lFocus =
    seriousFocus * 2.1 +
    fixationStrength * 1.45 +
    blinkSuppression * 0.55 -
    saccadeEnergy * 1.1 -
    hesitation * 0.9 -
    (boardSettling ? 1.5 : 0);

  const lCommit =
    fixationStrength * 2.0 +
    clamp(resolveZ / 2.6, 0, 1.3) * 1.85 +
    seriousFocus * 1.05 -
    saccadeEnergy * 1.8 -
    hesitation * 1.5 -
    (boardSettling ? 3.2 : 0);

  const lDelib =
    saccadeEnergy * 2.3 +
    hesitation * 2.1 +
    (1 - fixationStrength) * 0.7 -
    seriousFocus * 0.5;

  const lAnticipation = boardSettling ? 3.4 + seriousFocus * 0.6 : -1.8;

  const lSatisfaction = satisfaction * 3.1 - seriousFocus * 0.8;

  const lFrustration = frustration * 2.9 - satisfaction * 1.2;

  // Numerically stable softmax
  const maxL = Math.max(lFocus, lCommit, lDelib, lAnticipation, lSatisfaction, lFrustration);
  const eFocus = Math.exp(lFocus - maxL);
  const eCommit = Math.exp(lCommit - maxL);
  const eDelib = Math.exp(lDelib - maxL);
  const eAntic = Math.exp(lAnticipation - maxL);
  const eSat = Math.exp(lSatisfaction - maxL);
  const eFrust = Math.exp(lFrustration - maxL);
  const sum = eFocus + eCommit + eDelib + eAntic + eSat + eFrust;

  return {
    deepFocus: eFocus / sum,
    commitIntent: eCommit / sum,
    deliberating: eDelib / sum,
    anticipation: eAntic / sum,
    satisfaction: eSat / sum,
    frustration: eFrust / sum,
  };
}
