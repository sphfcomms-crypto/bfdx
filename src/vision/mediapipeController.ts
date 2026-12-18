import {
  VisionDecisionEngine,
  classifyBodyPose,
  classifyFaceExpression,
  type BlendshapeCategory,
  type NormalizedPoint,
  type VisionControlMode,
  type VisionDecision,
} from './visionDecisionEngine';
import {
  CognitiveIntentEngine,
  type GameContextSnapshot,
} from './cognitiveIntentEngine';
import type { MindSensitivityProfile } from './kalmanGazeTracker';

export type VisionEngineStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'no_camera'
  | 'denied'
  | 'error';

export interface VisionRuntimeSnapshot {
  status: VisionEngineStatus;
  mode: VisionControlMode;
  mindProfile: MindSensitivityProfile;
  delegate: 'GPU' | 'CPU';
  fps: number;
  inferenceMs: number;
  errorMessage: string | null;
  decision: VisionDecision | null;
}

export interface VisionControllerCallbacks {
  onStatusChange: (snap: VisionRuntimeSnapshot) => void;
  onDecision: (decision: VisionDecision) => void;
  getGameContext?: () => GameContextSnapshot | null;
}

const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const POSE_UPPER_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
];

type VisionModule = typeof import('@mediapipe/tasks-vision');

export class MediaPipeVisionController {
  private readonly callbacks: VisionControllerCallbacks;
  private readonly engine = new VisionDecisionEngine();
  private readonly cognitiveEngine = new CognitiveIntentEngine();

  private visionMod: VisionModule | null = null;
  private filesetResolver: Awaited<ReturnType<VisionModule['FilesetResolver']['forVisionTasks']>> | null =
    null;
  private handLandmarker: Awaited<ReturnType<VisionModule['HandLandmarker']['createFromOptions']>> | null =
    null;
  private faceLandmarker: Awaited<ReturnType<VisionModule['FaceLandmarker']['createFromOptions']>> | null =
    null;
  private poseLandmarker: Awaited<ReturnType<VisionModule['PoseLandmarker']['createFromOptions']>> | null =
    null;

  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;

  private mode: VisionControlMode = 'mind';
  private status: VisionEngineStatus = 'idle';
  private delegate: 'GPU' | 'CPU' = 'GPU';
  private errorMessage: string | null = null;
  private running = false;
  private disposed = false;
  private rafId = 0;
  private vfcId = 0;
  private vfcVideo: HTMLVideoElement | null = null;
  private lastVideoTime = -1;
  private frameTick = 0;
  private lastFaceLandmarks: NormalizedPoint[] | null = null;
  private lastFaceBlendshapes: BlendshapeCategory[] | null = null;
  private lastFacialMatrix: ArrayLike<number> | null = null;
  private lastPoseLandmarks: NormalizedPoint[] | null = null;
  private lastHandLandmarks: NormalizedPoint[] | null = null;
  private lastDecision: VisionDecision | null = null;

  // Lightweight smoothed timing metrics & zero-GC cognitive waveform sparkline
  private smoothInferenceMs = 0;
  private smoothFps = 0;
  private lastLoopMs = 0;
  private lastUiEmitMs = 0;
  private readonly waveCap = 44;
  private readonly focusWave = new Float32Array(44);
  private readonly lockWave = new Float32Array(44);
  private waveHead = 0;
  private waveCount = 0;

  constructor(callbacks: VisionControllerCallbacks) {
    this.callbacks = callbacks;
  }

  attachElements(video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null): void {
    this.videoEl = video;
    this.overlayCanvas = canvas;
    this.overlayCtx = canvas ? canvas.getContext('2d') : null;
    if (this.videoEl && this.stream && this.videoEl.srcObject !== this.stream) {
      this.videoEl.srcObject = this.stream;
      void this.videoEl.play().catch(() => {
        /* autoplay handled on user gesture */
      });
    }
  }

  setMindProfile(profile: MindSensitivityProfile): void {
    this.cognitiveEngine.setProfile(profile);
    this.emitStatus();
  }

  recenterMindGaze(): void {
    this.cognitiveEngine.recenter();
    this.emitStatus();
  }

  async setMode(nextMode: VisionControlMode): Promise<void> {
    this.mode = nextMode;
    this.engine.reset();
    this.cognitiveEngine.reset();
    this.waveHead = 0;
    this.waveCount = 0;
    if (!this.running) {
      this.emitStatus();
      return;
    }
    try {
      await this.ensureModelsForMode(nextMode);
      this.emitStatus();
    } catch (err) {
      this.status = 'error';
      this.errorMessage = err instanceof Error ? err.message : 'Unable to switch vision task.';
      this.emitStatus();
    }
  }

  async start(mode: VisionControlMode): Promise<void> {
    if (this.disposed) return;
    this.mode = mode;
    this.status = 'loading';
    this.errorMessage = null;
    this.engine.reset();
    this.cognitiveEngine.reset();
    this.emitStatus();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.status = 'no_camera';
      this.errorMessage = 'Camera is unavailable in this browser. Use Live Gesture Test below.';
      this.emitStatus();
      return;
    }

    try {
      // Request compact 320x240 high-FPS stream for ultra-low-latency tracking
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 320, max: 480 },
          height: { ideal: 240, max: 360 },
          frameRate: { ideal: 30, max: 60 },
        },
      });

      if (this.disposed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.stream = stream;
      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play();
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.status = 'denied';
        this.errorMessage = 'Camera permission denied. Allow camera access or use Live Gesture Test.';
      } else {
        this.status = 'no_camera';
        this.errorMessage = 'No webcam detected. Use Live Gesture Test below to play with gestures.';
      }
      this.emitStatus();
      return;
    }

    try {
      await this.ensureModelsForMode(this.mode);
      if (this.disposed) return;
      this.status = 'ready';
      this.running = true;
      this.lastVideoTime = -1;
      this.frameTick = 0;
      this.lastLoopMs = performance.now();
      this.emitStatus();
      this.scheduleLoop();
    } catch (err) {
      this.stopCameraOnly();
      this.status = 'error';
      this.errorMessage =
        err instanceof Error
          ? err.message
          : 'Vision models could not initialize. Use Live Gesture Test below.';
      this.emitStatus();
    }
  }

  private async ensureResolver(): Promise<void> {
    if (this.filesetResolver && this.visionMod) return;
    const mod = await import('@mediapipe/tasks-vision');
    this.visionMod = mod;
    try {
      this.filesetResolver = await mod.FilesetResolver.forVisionTasks('/mediapipe/wasm');
    } catch {
      this.filesetResolver = await mod.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm',
      );
    }
  }

  private async createWithDelegateFallback<T>(
    factory: (delegate: 'GPU' | 'CPU') => Promise<T>,
  ): Promise<T> {
    if (this.delegate === 'GPU') {
      try {
        return await factory('GPU');
      } catch {
        this.delegate = 'CPU';
        return await factory('CPU');
      }
    }
    return await factory('CPU');
  }

  private async ensureModelsForMode(mode: VisionControlMode): Promise<void> {
    await this.ensureResolver();
    const mod = this.visionMod!;
    const resolver = this.filesetResolver!;

    const needsHand = mode === 'fusion' || mode === 'hand';
    const needsFace = mode === 'mind' || mode === 'fusion' || mode === 'face';
    const needsBody = mode === 'mind' || mode === 'fusion' || mode === 'body';

    const tasks: Promise<void>[] = [];

    if (needsHand && !this.handLandmarker) {
      tasks.push(
        this.createWithDelegateFallback((delegate) =>
          mod.HandLandmarker.createFromOptions(resolver, {
            baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
        ).then((instance) => {
          this.handLandmarker = instance;
        }),
      );
    }

    if (needsFace && !this.faceLandmarker) {
      tasks.push(
        this.createWithDelegateFallback((delegate) =>
          mod.FaceLandmarker.createFromOptions(resolver, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
            minFaceDetectionConfidence: 0.55,
            minFacePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
        ).then((instance) => {
          this.faceLandmarker = instance;
        }),
      );
    }

    if (needsBody && !this.poseLandmarker) {
      tasks.push(
        this.createWithDelegateFallback((delegate) =>
          mod.PoseLandmarker.createFromOptions(resolver, {
            baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
        ).then((instance) => {
          this.poseLandmarker = instance;
        }),
      );
    }

    await Promise.all(tasks);
  }

  private scheduleLoop(): void {
    if (!this.running || this.disposed) return;
    const video = this.videoEl as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: (now: number) => void) => number;
        })
      | null;
    if (video && typeof video.requestVideoFrameCallback === 'function') {
      this.vfcVideo = video;
      this.vfcId = video.requestVideoFrameCallback(this.onFrame);
    } else {
      this.rafId = requestAnimationFrame(this.onFrame);
    }
  }

  private onFrame = (nowMs: number): void => {
    if (!this.running || this.disposed) return;

    const video = this.videoEl;
    if (video && video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const t0 = performance.now();
      const ts = Math.round(t0);
      this.frameTick++;

      const mode = this.mode;
      const runHand = mode === 'hand' || mode === 'fusion';
      // Mind mode runs FaceLandmarker every fresh hardware camera frame (iris + 52 blendshapes + 3D matrix)
      // and adapts PoseLandmarker cadence automatically so WebGL never drops below 60 FPS.
      const poseStride = this.smoothInferenceMs > 16 ? 5 : 3;
      const runFace =
        mode === 'mind' || mode === 'face' || (mode === 'fusion' && this.frameTick % 2 === 0);
      const runBody =
        mode === 'body' ||
        (mode === 'mind' && this.frameTick % poseStride === 0) ||
        (mode === 'fusion' && this.frameTick % 2 === 1);

      if (runHand && this.handLandmarker) {
        const res = this.handLandmarker.detectForVideo(video, ts);
        this.lastHandLandmarks = res.landmarks?.[0] ?? null;
      } else if (!runHand) {
        this.lastHandLandmarks = null;
      }

      if (runFace && this.faceLandmarker) {
        const res = this.faceLandmarker.detectForVideo(video, ts);
        this.lastFaceLandmarks = res.faceLandmarks?.[0] ?? null;
        this.lastFaceBlendshapes = res.faceBlendshapes?.[0]?.categories ?? null;
        this.lastFacialMatrix = res.facialTransformationMatrixes?.[0]?.data ?? null;
      } else if (mode !== 'mind' && mode !== 'fusion' && mode !== 'face') {
        this.lastFaceLandmarks = null;
        this.lastFaceBlendshapes = null;
        this.lastFacialMatrix = null;
      }

      if (runBody && this.poseLandmarker) {
        const res = this.poseLandmarker.detectForVideo(video, ts);
        this.lastPoseLandmarks = res.landmarks?.[0] ?? null;
      } else if (mode !== 'mind' && mode !== 'fusion' && mode !== 'body') {
        this.lastPoseLandmarks = null;
      }

      let decision: VisionDecision;
      if (mode === 'mind') {
        const gameContext = this.callbacks.getGameContext?.() ?? null;
        const cognitive = this.cognitiveEngine.step(
          {
            faceLandmarks: this.lastFaceLandmarks,
            faceBlendshapes: this.lastFaceBlendshapes,
            facialMatrix: this.lastFacialMatrix,
            poseLandmarks: this.lastPoseLandmarks,
            gameContext,
          },
          t0,
        );
        decision = {
          hasAim: cognitive.hasAim,
          aimNormX: cognitive.aimNormX,
          aimNormY: cognitive.aimNormY,
          activeSource: cognitive.hasAim ? 'mind' : 'none',
          hand: { sign: 'none', confidence: 0, aimX: 0.5, aimY: 0.5, pinchRatio: 1 },
          face: classifyFaceExpression(this.lastFaceBlendshapes, this.lastFaceLandmarks),
          body: classifyBodyPose(this.lastPoseLandmarks),
          cognitive,
          action: cognitive.action,
          holdProgress: cognitive.readiness,
          holdLabel:
            cognitive.readiness > 0.08
              ? `${cognitive.stateLabel} · ${cognitive.lockedTargetLabel}`
              : '',
        };
      } else {
        decision = this.engine.step(
          {
            mode,
            handLandmarks: this.lastHandLandmarks,
            faceBlendshapes: this.lastFaceBlendshapes,
            faceLandmarks: this.lastFaceLandmarks,
            poseLandmarks: this.lastPoseLandmarks,
          },
          t0,
        );
      }
      this.lastDecision = decision;

      const inferElapsed = performance.now() - t0;
      this.smoothInferenceMs =
        this.smoothInferenceMs === 0
          ? inferElapsed
          : this.smoothInferenceMs * 0.82 + inferElapsed * 0.18;

      const dtLoop = Math.max(1, nowMs - this.lastLoopMs);
      this.lastLoopMs = nowMs;
      const instFps = 1000 / dtLoop;
      this.smoothFps = this.smoothFps === 0 ? instFps : this.smoothFps * 0.88 + instFps * 0.12;

      if (decision.cognitive) {
        this.focusWave[this.waveHead] = decision.cognitive.focusLevel;
        this.lockWave[this.waveHead] = decision.cognitive.readiness;
        this.waveHead = (this.waveHead + 1) % this.waveCap;
        if (this.waveCount < this.waveCap) this.waveCount++;
      }

      this.drawOverlay(decision);
      this.callbacks.onDecision(decision);

      // Throttle React status UI updates to ~15Hz while cannon aiming runs at full camera speed
      if (nowMs - this.lastUiEmitMs >= 66 || decision.action !== null) {
        this.lastUiEmitMs = nowMs;
        this.emitStatus();
      }
    }

    this.scheduleLoop();
  };

  private drawOverlay(decision: VisionDecision): void {
    const canvas = this.overlayCanvas;
    const ctx = this.overlayCtx;
    if (!canvas || !ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Mirror drawing coordinates to match mirrored webcam preview
    const mx = (nx: number) => (1 - nx) * w;
    const my = (ny: number) => ny * h;

    // 1. Upper-body pose skeleton
    if (this.lastPoseLandmarks && this.lastPoseLandmarks.length >= 17) {
      ctx.strokeStyle = 'rgba(72, 219, 251, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [a, b] of POSE_UPPER_CONNECTIONS) {
        const pa = this.lastPoseLandmarks[a];
        const pb = this.lastPoseLandmarks[b];
        if (!pa || !pb) continue;
        ctx.moveTo(mx(pa.x), my(pa.y));
        ctx.lineTo(mx(pb.x), my(pb.y));
      }
      ctx.stroke();
    }

    // 2. Face landmark accent points + Iris Focus Rings (468 & 473)
    if (this.lastFaceLandmarks && this.lastFaceLandmarks.length > 300) {
      const keyFaceIdx = [1, 33, 133, 263, 362, 61, 291, 13, 14];
      const cog = decision.cognitive;
      ctx.fillStyle =
        cog && (cog.state === 'intent_locked' || cog.state === 'serious_focus')
          ? '#FFD85A'
          : decision.face.emotion === 'wink_fire' || decision.face.emotion === 'mouth_blast'
            ? '#FF7B54'
            : decision.face.emotion === 'joy_smile'
              ? '#FFD85A'
              : '#8CE7FF';
      for (const idx of keyFaceIdx) {
        const pt = this.lastFaceLandmarks[idx];
        if (!pt) continue;
        ctx.beginPath();
        ctx.arc(mx(pt.x), my(pt.y), 1.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highlight real-time iris centers when FaceLandmarker 478 iris landmarks are present
      if (this.lastFaceLandmarks.length >= 474) {
        ctx.strokeStyle = cog && cog.focusLevel > 0.45 ? '#FFD85A' : '#6FF2FF';
        ctx.lineWidth = 1.6;
        for (const irisIdx of [468, 473]) {
          const iris = this.lastFaceLandmarks[irisIdx];
          if (!iris) continue;
          ctx.beginPath();
          ctx.arc(mx(iris.x), my(iris.y), 4.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // 3. Hand 21-point skeleton + glowing index pointer / pinch ring
    if (this.lastHandLandmarks && this.lastHandLandmarks.length >= 21) {
      const isFiring =
        decision.hand.sign === 'pinch_fire' || decision.hand.sign === 'fist_fire';
      ctx.strokeStyle = isFiring ? '#FF8749' : '#FFD85A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = this.lastHandLandmarks[a];
        const pb = this.lastHandLandmarks[b];
        ctx.moveTo(mx(pa.x), my(pa.y));
        ctx.lineTo(mx(pb.x), my(pb.y));
      }
      ctx.stroke();

      const indexTip = this.lastHandLandmarks[8];
      ctx.fillStyle = isFiring ? '#FF5E3A' : '#FFF7D6';
      ctx.beginPath();
      ctx.arc(mx(indexTip.x), my(indexTip.y), isFiring ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Smoothed fused aim dot + Iris-to-Target gaze vector + I-DT fixation dispersion halo
    if (decision.hasAim) {
      const ax = decision.aimNormX * w;
      const ay = decision.aimNormY * h;

      if (decision.cognitive && this.lastFaceLandmarks && this.lastFaceLandmarks.length >= 474) {
        const lIris = this.lastFaceLandmarks[468];
        const rIris = this.lastFaceLandmarks[473];
        if (lIris && rIris) {
          const eyeMidX = (mx(lIris.x) + mx(rIris.x)) * 0.5;
          const eyeMidY = (my(lIris.y) + my(rIris.y)) * 0.5;
          ctx.strokeStyle =
            decision.cognitive.readiness > 0.35
              ? 'rgba(255, 216, 90, 0.55)'
              : 'rgba(111, 242, 255, 0.35)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(eyeMidX, eyeMidY);
          ctx.lineTo(ax, ay);
          ctx.stroke();
        }

        // Dynamic I-DT dispersion halo shrinks tighter as eye fixation locks in
        const haloRadius = 8 + (1 - decision.cognitive.fixationStrength) * 14;
        ctx.strokeStyle =
          decision.cognitive.fixationStrength > 0.72
            ? 'rgba(255, 216, 90, 0.75)'
            : 'rgba(111, 242, 255, 0.45)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(ax, ay, haloRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ax, ay, 5.5, 0, Math.PI * 2);
      ctx.stroke();

      if (decision.cognitive && decision.cognitive.readiness > 0.04) {
        ctx.strokeStyle = '#FFD85A';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(
          ax,
          ay,
          10.5,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * decision.cognitive.readiness,
        );
        ctx.stroke();
      }
    }

    // 5. Real-time Cognitive Neural Waveform sparkline along bottom edge of PiP preview
    if (decision.cognitive && this.waveCount >= 3) {
      const stripH = 22;
      const baseY = h - 4;
      const startX = 8;
      const spanW = w - 16;
      const stepX = spanW / (this.waveCap - 1);

      // Focus wave (cyan)
      ctx.strokeStyle = 'rgba(111, 242, 255, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < this.waveCount; i++) {
        const idx = (this.waveHead - this.waveCount + i + this.waveCap) % this.waveCap;
        const px = startX + i * stepX;
        const py = baseY - this.focusWave[idx] * stripH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Mind-Lock readiness wave (warm gold)
      ctx.strokeStyle = 'rgba(255, 216, 90, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < this.waveCount; i++) {
        const idx = (this.waveHead - this.waveCount + i + this.waveCap) % this.waveCap;
        const px = startX + i * stepX;
        const py = baseY - this.lockWave[idx] * stripH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange({
      status: this.status,
      mode: this.mode,
      mindProfile: this.cognitiveEngine.getProfile(),
      delegate: this.delegate,
      fps: Math.round(this.smoothFps),
      inferenceMs: Math.round(this.smoothInferenceMs * 10) / 10,
      errorMessage: this.errorMessage,
      decision: this.lastDecision,
    });
  }

  private stopCameraOnly(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    const vfcVid = this.vfcVideo as
      | (HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void })
      | null;
    if (vfcVid && this.vfcId && typeof vfcVid.cancelVideoFrameCallback === 'function') {
      vfcVid.cancelVideoFrameCallback(this.vfcId);
    }
    this.vfcId = 0;
    this.vfcVideo = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    if (this.overlayCtx && this.overlayCanvas) {
      this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
  }

  stop(): void {
    this.stopCameraOnly();
    this.status = 'idle';
    this.errorMessage = null;
    this.lastDecision = null;
    this.emitStatus();
  }

  dispose(): void {
    this.disposed = true;
    this.stopCameraOnly();
    this.handLandmarker?.close();
    this.faceLandmarker?.close();
    this.poseLandmarker?.close();
    this.handLandmarker = null;
    this.faceLandmarker = null;
    this.poseLandmarker = null;
  }
}
