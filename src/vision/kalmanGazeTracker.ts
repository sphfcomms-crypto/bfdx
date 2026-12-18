/**
 * Zero-GC 2D Constant-Velocity Kalman Gaze Tracker & Webcam Angle Auto-Calibrator.
 *
 * Maintains state vector [x, y, vx, vy] and diagonal/coupled covariance in
 * Float32Arrays for zero garbage collection at 60 FPS.
 * - Dynamically adapts process noise Q during fast eye saccades vs steady fixation
 * - Predicts ~32ms ahead during smooth eye pursuit to eliminate camera pipeline lag
 * - Supports one-tap & automatic resting-center offset calibration for any camera mount
 */

export type MindSensitivityProfile = 'calm' | 'pro' | 'turbo';

export interface MindProfileTuning {
  id: MindSensitivityProfile;
  label: string;
  lockDurationMs: number;
  microCommitReadiness: number;
  microCommitFocus: number;
  resolveZThreshold: number;
  fireCooldownMs: number;
  predictionSec: number;
}

export const MIND_SENSITIVITY_PROFILES: Record<MindSensitivityProfile, MindProfileTuning> = {
  calm: {
    id: 'calm',
    label: 'Calm',
    lockDurationMs: 760,
    microCommitReadiness: 0.62,
    microCommitFocus: 0.48,
    resolveZThreshold: 1.75,
    fireCooldownMs: 720,
    predictionSec: 0.022,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    lockDurationMs: 560,
    microCommitReadiness: 0.48,
    microCommitFocus: 0.4,
    resolveZThreshold: 1.4,
    fireCooldownMs: 540,
    predictionSec: 0.034,
  },
  turbo: {
    id: 'turbo',
    label: 'Turbo',
    lockDurationMs: 390,
    microCommitReadiness: 0.34,
    microCommitFocus: 0.34,
    resolveZThreshold: 1.15,
    fireCooldownMs: 420,
    predictionSec: 0.045,
  },
};

export interface KalmanGazeOutput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  predictedX: number;
  predictedY: number;
  innovation: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export class KalmanGazeTracker {
  // State [x, y, vx, vy]
  private readonly state = new Float32Array(4);
  // Per-axis 2x2 covariance [p00, p01, p11] for X and Y
  private readonly covX = new Float32Array(3);
  private readonly covY = new Float32Array(3);

  private initialized = false;
  private lastTimeMs = 0;

  // Webcam mounting offset compensation (recenter offset)
  private offsetX = 0;
  private offsetY = 0;
  private autoCenterSamples = 0;
  private autoCenterSumX = 0;
  private autoCenterSumY = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.initialized = false;
    this.lastTimeMs = 0;
    this.state[0] = 0.5;
    this.state[1] = 0.58;
    this.state[2] = 0;
    this.state[3] = 0;
    this.covX[0] = 0.02;
    this.covX[1] = 0;
    this.covX[2] = 0.2;
    this.covY[0] = 0.02;
    this.covY[1] = 0;
    this.covY[2] = 0.2;
  }

  /**
   * Capture current raw gaze as center reference so camera angle above/below
   * the monitor or phone screen is perfectly zeroed out.
   */
  recenter(rawGazeX: number, rawGazeY: number): void {
    this.offsetX = clamp(rawGazeX - 0.5, -0.26, 0.26);
    this.offsetY = clamp(rawGazeY - 0.58, -0.26, 0.26);
    this.autoCenterSamples = 12;
  }

  clearCalibration(): void {
    this.offsetX = 0;
    this.offsetY = 0;
    this.autoCenterSamples = 0;
    this.autoCenterSumX = 0;
    this.autoCenterSumY = 0;
  }

  getCalibrationOffset(): { offsetX: number; offsetY: number } {
    return { offsetX: this.offsetX, offsetY: this.offsetY };
  }

  private stepAxis(
    posIdx: number,
    velIdx: number,
    cov: Float32Array,
    meas: number,
    dt: number,
    qPos: number,
    qVel: number,
    rMeas: number,
  ): number {
    // 1. Predict: x' = x + v*dt, v' = v * damping
    const predPos = this.state[posIdx] + this.state[velIdx] * dt;
    const predVel = this.state[velIdx] * 0.92;

    const p00 = cov[0] + 2 * dt * cov[1] + dt * dt * cov[2] + qPos;
    const p01 = cov[1] + dt * cov[2];
    const p11 = cov[2] + qVel;

    // 2. Innovation
    const innov = meas - predPos;
    const S = p00 + rMeas;
    const k0 = p00 / S;
    const k1 = p01 / S;

    // 3. Update
    this.state[posIdx] = clamp(predPos + k0 * innov, 0, 1);
    this.state[velIdx] = clamp(predVel + k1 * innov, -4.5, 4.5);

    cov[0] = (1 - k0) * p00;
    cov[1] = (1 - k0) * p01;
    cov[2] = Math.max(1e-5, p11 - k1 * p01);

    return innov;
  }

  update(
    rawX: number,
    rawY: number,
    nowMs: number,
    predictionSec = 0.032,
  ): KalmanGazeOutput {
    // Gentle silent first-second camera mount calibration if user hasn't manually recentered
    if (this.autoCenterSamples < 10) {
      this.autoCenterSumX += rawX;
      this.autoCenterSumY += rawY;
      this.autoCenterSamples++;
      if (this.autoCenterSamples === 10) {
        const avgX = this.autoCenterSumX / 10;
        const avgY = this.autoCenterSumY / 10;
        // Softly remove systematic camera bezel tilt (45% blend so intentional side looks stay intact)
        this.offsetX = clamp((avgX - 0.5) * 0.45, -0.14, 0.14);
        this.offsetY = clamp((avgY - 0.58) * 0.45, -0.14, 0.14);
      }
    }

    const calX = clamp(rawX - this.offsetX, 0, 1);
    const calY = clamp(rawY - this.offsetY, 0, 1);

    if (!this.initialized) {
      this.initialized = true;
      this.lastTimeMs = nowMs;
      this.state[0] = calX;
      this.state[1] = calY;
      this.state[2] = 0;
      this.state[3] = 0;
      return {
        x: calX,
        y: calY,
        vx: 0,
        vy: 0,
        predictedX: calX,
        predictedY: calY,
        innovation: 0,
      };
    }

    const dt = clamp((nowMs - this.lastTimeMs) / 1000, 1 / 240, 0.18);
    this.lastTimeMs = nowMs;

    // Innovation-adaptive process noise: tight & silky during fixation, instant snap on saccades
    const rawInnov = Math.hypot(calX - this.state[0], calY - this.state[1]);
    const isSaccade = rawInnov > 0.075;
    const qPos = isSaccade ? 0.0085 : 0.00045;
    const qVel = isSaccade ? 0.65 : 0.045;
    const rMeas = isSaccade ? 0.0018 : 0.0042;

    const ix = this.stepAxis(0, 2, this.covX, calX, dt, qPos, qVel, rMeas);
    const iy = this.stepAxis(1, 3, this.covY, calY, dt, qPos, qVel, rMeas);

    const x = this.state[0];
    const y = this.state[1];
    const vx = this.state[2];
    const vy = this.state[3];

    // Forward-predict along velocity vector during smooth pursuit (capped to avoid overshoot)
    const leadX = clamp(vx * predictionSec, -0.045, 0.045);
    const leadY = clamp(vy * predictionSec, -0.045, 0.045);

    return {
      x,
      y,
      vx,
      vy,
      predictedX: clamp(x + leadX, 0, 1),
      predictedY: clamp(y + leadY, 0, 1),
      innovation: Math.hypot(ix, iy),
    };
  }
}
