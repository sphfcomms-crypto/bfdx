import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Hand,
  PersonStanding,
  Smile,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  BodyPoseCue,
  FaceEmotion,
  HandSign,
  VisionActionEvent,
  VisionControlMode,
} from '../vision/visionDecisionEngine';
import type { MindSensitivityProfile } from '../vision/kalmanGazeTracker';
import type { VisionRuntimeSnapshot } from '../vision/mediapipeController';

interface VisionControllerDockProps {
  enabled: boolean;
  snapshot: VisionRuntimeSnapshot;
  lastActionToast: { label: string; id: number } | null;
  onAttachElements: (video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null) => void;
  onChangeMode: (mode: VisionControlMode) => void;
  onChangeMindProfile: (profile: MindSensitivityProfile) => void;
  onRecenterMind: () => void;
  onDisable: () => void;
  onRetryCamera: () => void;
  onSimulatedAction: (action: VisionActionEvent, aim?: { x: number; y: number }) => void;
}

const HAND_SIGN_LABELS: Record<HandSign, string> = {
  none: 'Show Hand',
  point_aim: 'Point Aim',
  pinch_fire: 'Pinch Fire',
  fist_fire: 'Fist Fire',
  peace_reset: 'Peace Reset',
  thumbs_up: 'Thumbs Up',
  open_palm: 'Open Palm',
};

const FACE_EMOTION_LABELS: Record<FaceEmotion, string> = {
  neutral: 'Calm',
  joy_smile: 'Happy Smile',
  wink_fire: 'Wink Fire',
  mouth_blast: 'Mouth Blast',
  focused: 'Focused',
  surprised: 'Surprised',
};

const BODY_POSE_LABELS: Record<BodyPoseCue, string> = {
  neutral: 'Centered',
  lean_left: 'Lean Left',
  lean_right: 'Lean Right',
  victory_arms: 'Victory Arms',
  punch_fire: 'Punch Fire',
};

const MODE_OPTIONS: Array<{
  id: VisionControlMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'mind', label: 'Mind', icon: Brain },
  { id: 'fusion', label: 'All', icon: Sparkles },
  { id: 'hand', label: 'Hand', icon: Hand },
  { id: 'face', label: 'Face', icon: Smile },
  { id: 'body', label: 'Body', icon: PersonStanding },
];

const MIND_PROFILES: ReadonlyArray<{ id: MindSensitivityProfile; label: string }> = [
  { id: 'calm', label: 'Calm' },
  { id: 'pro', label: 'Pro' },
  { id: 'turbo', label: 'Turbo' },
];

export function VisionControllerDock({
  enabled,
  snapshot,
  lastActionToast,
  onAttachElements,
  onChangeMode,
  onChangeMindProfile,
  onRecenterMind,
  onDisable,
  onRetryCamera,
  onSimulatedAction,
}: VisionControllerDockProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [minimized, setMinimized] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    if (!enabled) return;
    onAttachElements(videoRef.current, canvasRef.current);
    return () => {
      onAttachElements(null, null);
    };
  }, [enabled, onAttachElements]);

  if (!enabled) return null;

  const decision = snapshot.decision;
  const cognitive = decision?.cognitive ?? null;
  const isMindMode = snapshot.mode === 'mind';
  const handLabel = decision ? HAND_SIGN_LABELS[decision.hand.sign] : 'Ready';
  const faceLabel = decision ? FACE_EMOTION_LABELS[decision.face.emotion] : 'Calm';
  const bodyLabel = decision ? BODY_POSE_LABELS[decision.body.pose] : 'Centered';
  const mindStateLabel = cognitive ? cognitive.stateLabel : 'Calm Gaze';
  const mindIntentPct = cognitive ? `${Math.round(cognitive.intentConfidence * 100)}%` : 'Ready';
  const mindTargetLabel = cognitive ? cognitive.lockedTargetLabel : 'Smart Lock';
  const mindFocusWidth = cognitive ? Math.round(cognitive.focusLevel * 100) : 0;
  const mindLockWidth = cognitive ? Math.round(cognitive.readiness * 100) : 0;
  const cameraFallback =
    snapshot.status === 'no_camera' ||
    snapshot.status === 'denied' ||
    snapshot.status === 'error';

  return (
    <div
      data-testid="vision-controller-dock"
      className={`fixed z-30 pointer-events-auto transition-[width] duration-150 ${
        minimized
          ? 'bottom-2 inset-x-2.5 sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[280px]'
          : 'bottom-2.5 left-2.5 sm:bottom-5 sm:left-5 w-[min(256px,calc(100vw-20px))] sm:w-[280px]'
      }`}
    >
      <div className="pixar-plaque rounded-2xl bg-[#0D326D]/96 border-2 border-[#F5BA3B] text-white overflow-hidden">
        {/* Compact Header (doubles as single-row compact bar when minimized) */}
        <div
          className={`flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-[#0A2552]/90 ${
            minimized ? '' : 'border-b border-[#F5BA3B]/35'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {isMindMode ? (
              <Brain className="w-4 h-4 text-[#FFD866] shrink-0" />
            ) : (
              <Camera className="w-4 h-4 text-[#FFD866] shrink-0" />
            )}
            <span className="font-display text-xs sm:text-sm font-bold tracking-tight shrink-0">
              {isMindMode ? 'Mind Sync' : 'Vision'}
            </span>
            {minimized ? (
              <span className="truncate text-[11px] font-semibold text-[#FFD866]">
                {lastActionToast
                  ? lastActionToast.label
                  : snapshot.status === 'ready'
                    ? isMindMode
                      ? `${mindStateLabel} · ${mindTargetLabel}`
                      : `${handLabel} · ${faceLabel}`
                    : snapshot.status === 'loading'
                      ? 'Loading…'
                      : isMindMode
                        ? 'Deep Focus Ready'
                        : `${snapshot.mode.toUpperCase()} Ready`}
              </span>
            ) : (
              snapshot.status === 'ready' && (
                <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-[#165947] text-[#98FFCE] border border-[#4AE3A0]/40 shrink-0">
                  {snapshot.delegate}
                </span>
              )
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {minimized && cameraFallback && (
              <button
                type="button"
                data-testid="vision-mini-fire"
                onClick={() =>
                  isMindMode
                    ? onSimulatedAction({
                        type: 'fire',
                        source: 'face',
                        label: 'Mind Lock',
                      })
                    : onSimulatedAction(
                        { type: 'fire', source: 'hand', label: 'Pinch Blast' },
                        { x: 0.42, y: 0.68 },
                      )
                }
                className="px-2 h-7 rounded-lg bg-[#F5BA3B] text-[#0A2044] text-[10px] font-extrabold cursor-pointer"
              >
                {isMindMode ? 'Mind Strike' : 'Pinch Fire'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Expand vision dock' : 'Minimize vision dock'}
              className="w-7 h-7 rounded-lg bg-[#164A9E] hover:bg-[#1E5CC2] border border-[#F5BA3B]/50 flex items-center justify-center text-white cursor-pointer"
            >
              {minimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onDisable}
              aria-label="Turn off vision controller"
              className="w-7 h-7 rounded-lg bg-[#164A9E] hover:bg-[#B22B35] border border-[#F5BA3B]/50 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Keep video & canvas mounted while minimized so MediaPipe tracks continuously at 60 FPS */}
        <div className={minimized ? 'absolute w-px h-px opacity-0 pointer-events-none overflow-hidden' : 'p-2 sm:p-2.5 flex flex-col gap-1.5 sm:gap-2'}>
          {/* Mode Selector Tabs: Mind / All / Hand / Face / Body */}
          {!minimized && (
            <div className="grid grid-cols-5 gap-1" role="tablist" aria-label="Vision tracking mode">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = snapshot.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeMode(opt.id)}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1 sm:py-1.5 rounded-lg text-[9.5px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F5BA3B] text-[#0B2347] border-[#FFF2BE]'
                        : 'bg-[#123E85] text-[#D7E8FF] border-[#F5BA3B]/35 hover:bg-[#194FA6]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Mirrored Live Webcam + 2D Landmark Skeleton Preview */}
          <div className="relative w-full aspect-[16/10] sm:aspect-[4/3] rounded-xl overflow-hidden bg-[#071A38] border border-[#F5BA3B]/45">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover -scale-x-100 ${
                snapshot.status === 'ready' ? 'opacity-100' : 'opacity-20'
              }`}
            />
            <canvas
              ref={canvasRef}
              width={320}
              height={240}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />

            {snapshot.status === 'loading' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#081F44]/88 text-center px-3">
                <Sparkles className="w-4 h-4 text-[#FFD866] animate-pulse" />
                <p className="text-[11px] font-bold text-white">Loading MediaPipe Tasks…</p>
                <p className="text-[10px] text-[#B9D6FA]">
                  Hand · Face Expressions · Body Pose
                </p>
              </div>
            )}

            {!minimized && cameraFallback && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#081F44]/92 text-center px-3">
                <CameraOff className="w-4 h-4 text-[#FFD866]" />
                <p className="text-[10px] sm:text-[11px] font-semibold text-[#E8F2FF] leading-snug">
                  {snapshot.errorMessage ?? 'Camera unavailable'}
                </p>
                <button
                  type="button"
                  onClick={onRetryCamera}
                  className="mt-0.5 px-2.5 py-1 rounded-lg bg-[#164A9E] hover:bg-[#1E5CC2] border border-[#F5BA3B]/60 text-[10px] font-bold text-white cursor-pointer"
                >
                  Retry Camera
                </button>
              </div>
            )}

            {/* Hold-Gesture Safety Progress Bar (Peace Reset / Palm Pause) */}
            {!minimized && decision && decision.holdProgress > 0.02 && (
              <div className="absolute inset-x-2 bottom-2 rounded-lg bg-[#081E42]/92 border border-[#FFD866]/70 px-2 py-1">
                <div className="text-[10px] font-bold text-[#FFD866] text-center">
                  {decision.holdLabel}
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-[#06142B] overflow-hidden">
                  <div
                    className="h-full bg-[#F5BA3B] rounded-full transition-[width] duration-75"
                    style={{ width: `${Math.round(decision.holdProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Live Fired Action Flash Chip */}
            {!minimized && lastActionToast && (
              <div
                key={lastActionToast.id}
                data-testid="vision-action-toast"
                className="animate-fade-up absolute top-1.5 left-1/2 -translate-x-1/2 rounded-lg bg-[#F5BA3B] text-[#0A2044] px-2.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap shadow"
              >
                {lastActionToast.label}
              </div>
            )}
          </div>

          {!minimized && (
            <>
              {/* Live Mind Sync Cognitive Readout OR Hand/Mood/Body Readout */}
              {isMindMode ? (
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-3 gap-1 text-center">
                    <div className="rounded-lg bg-[#0A234E] border border-[#F5BA3B]/30 px-1.5 py-1">
                      <div className="text-[9px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                        Mind
                      </div>
                      <div className="text-[10px] font-bold text-[#FFD866] truncate">
                        {mindStateLabel}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#0A234E] border border-[#F5BA3B]/30 px-1.5 py-1">
                      <div className="text-[9px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                        Intent
                      </div>
                      <div className="text-[10px] font-bold text-[#9BE8FF] truncate">
                        {mindIntentPct}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#0A234E] border border-[#F5BA3B]/30 px-1.5 py-1">
                      <div className="text-[9px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                        Lock
                      </div>
                      <div className="text-[10px] font-bold text-[#98FFCE] truncate">
                        {mindTargetLabel}
                      </div>
                    </div>
                  </div>
                  {snapshot.status === 'ready' && (
                    <div className="grid grid-cols-2 gap-1.5 px-0.5">
                      <div>
                        <div className="flex items-center justify-between text-[8.5px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                          <span>Focus</span>
                          <span className="font-mono-tabular text-[#9BE8FF]">{mindFocusWidth}%</span>
                        </div>
                        <div className="mt-0.5 h-1 rounded-full bg-[#071834] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#6BE3FF] transition-[width] duration-75"
                            style={{ width: `${mindFocusWidth}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[8.5px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                          <span>Lock</span>
                          <span className="font-mono-tabular text-[#FFD866]">{mindLockWidth}%</span>
                        </div>
                        <div className="mt-0.5 h-1 rounded-full bg-[#071834] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#F5BA3B] transition-[width] duration-75"
                            style={{ width: `${mindLockWidth}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Sensitivity Speed Profile (Calm / Pro / Turbo) + One-Tap Gaze Recenter */}
                  <div className="flex items-center gap-1">
                    <div
                      className="flex-1 grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-[#071834] border border-[#F5BA3B]/25"
                      role="group"
                      aria-label="Mind Sync response speed"
                    >
                      {MIND_PROFILES.map((p) => {
                        const active = snapshot.mindProfile === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            data-testid={`mind-profile-${p.id}`}
                            onClick={() => onChangeMindProfile(p.id)}
                            className={`py-1 rounded-md text-[9.5px] font-bold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#F5BA3B] text-[#0B2347]'
                                : 'text-[#BBD6FA] hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      data-testid="mind-recenter-btn"
                      onClick={onRecenterMind}
                      aria-label="Recenter eye gaze"
                      title="Recenter gaze to screen center"
                      className="h-[26px] px-2 rounded-lg bg-[#123E85] hover:bg-[#194FA6] border border-[#F5BA3B]/40 text-[9.5px] font-bold text-[#DCEBFF] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Crosshair className="w-3 h-3 text-[#FFD866]" />
                      <span>Center</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1 text-center">
                  <div className="rounded-lg bg-[#0A234E] border border-[#F5BA3B]/30 px-1.5 py-1">
                    <div className="text-[9px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                      Hand
                    </div>
                    <div className="text-[10px] font-bold text-[#FFD866] truncate">{handLabel}</div>
                  </div>
                  <div className="rounded-lg bg-[#0A234E] border border-[#F5BA3B]/30 px-1.5 py-1">
                    <div className="text-[9px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                      Mood
                    </div>
                    <div className="text-[10px] font-bold text-[#9BE8FF] truncate">{faceLabel}</div>
                  </div>
                  <div className="rounded-lg bg-[#0A234E] border border-[#F5BA3B]/30 px-1.5 py-1">
                    <div className="text-[9px] uppercase tracking-wider text-[#9BC0EE] font-semibold">
                      Body
                    </div>
                    <div className="text-[10px] font-bold text-[#98FFCE] truncate">{bodyLabel}</div>
                  </div>
                </div>
              )}

              {/* Compact Key OR Interactive Test Buttons (when no camera) */}
              {cameraFallback ? (
                isMindMode ? (
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      data-testid="vision-sim-mind-strike"
                      onClick={() =>
                        onSimulatedAction({
                          type: 'fire',
                          source: 'face',
                          label: 'Focus Strike',
                        })
                      }
                      className="pixar-btn-gold py-1.5 px-2 rounded-lg bg-[#F5BA3B] text-[#0A2044] text-[10px] font-extrabold cursor-pointer"
                    >
                      Focus Strike
                    </button>
                    <button
                      type="button"
                      data-testid="vision-sim-mind-nod"
                      onClick={() =>
                        onSimulatedAction({
                          type: 'fire',
                          source: 'face',
                          label: 'Mind Nod',
                        })
                      }
                      className="pixar-btn-blue py-1.5 px-2 rounded-lg bg-[#164A9E] border border-[#F5BA3B]/60 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Micro-Nod Shot
                    </button>
                    <button
                      type="button"
                      data-testid="vision-sim-reset"
                      onClick={() =>
                        onSimulatedAction({ type: 'reset', source: 'face', label: 'Mind Reset' })
                      }
                      className="pixar-btn-blue py-1.5 px-2 rounded-lg bg-[#164A9E] border border-[#F5BA3B]/60 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Mind Reset
                    </button>
                    <button
                      type="button"
                      data-testid="vision-sim-next"
                      onClick={() =>
                        onSimulatedAction({ type: 'next', source: 'face', label: 'Calm Next' })
                      }
                      className="pixar-btn-blue py-1.5 px-2 rounded-lg bg-[#164A9E] border border-[#F5BA3B]/60 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Calm Next
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      data-testid="vision-sim-pinch"
                      onClick={() =>
                        onSimulatedAction(
                          { type: 'fire', source: 'hand', label: 'Pinch Blast' },
                          { x: 0.38, y: 0.68 },
                        )
                      }
                      className="pixar-btn-gold py-1.5 px-2 rounded-lg bg-[#F5BA3B] text-[#0A2044] text-[10px] font-extrabold cursor-pointer"
                    >
                      Pinch Fire
                    </button>
                    <button
                      type="button"
                      data-testid="vision-sim-wink"
                      onClick={() =>
                        onSimulatedAction(
                          { type: 'fire', source: 'face', label: 'Wink Shot' },
                          { x: 0.62, y: 0.68 },
                        )
                      }
                      className="pixar-btn-blue py-1.5 px-2 rounded-lg bg-[#164A9E] border border-[#F5BA3B]/60 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Wink Fire
                    </button>
                    <button
                      type="button"
                      data-testid="vision-sim-reset"
                      onClick={() =>
                        onSimulatedAction({ type: 'reset', source: 'hand', label: 'Peace Reset' })
                      }
                      className="pixar-btn-blue py-1.5 px-2 rounded-lg bg-[#164A9E] border border-[#F5BA3B]/60 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Peace Reset
                    </button>
                    <button
                      type="button"
                      data-testid="vision-sim-next"
                      onClick={() =>
                        onSimulatedAction({ type: 'next', source: 'face', label: 'Smile Next' })
                      }
                      className="pixar-btn-blue py-1.5 px-2 rounded-lg bg-[#164A9E] border border-[#F5BA3B]/60 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Smile Next
                    </button>
                  </div>
                )
              ) : isMindMode ? (
                <div className="text-[10px] leading-snug text-[#CBE0FB] bg-[#0A234E]/80 rounded-lg px-2 py-1.5 border border-[#F5BA3B]/20">
                  <span className="text-[#FFD866] font-bold">No gestures needed:</span> Look steadily at any weak block with calm focus to lock &amp; fire ·{' '}
                  <span className="text-[#98FFCE] font-bold">Calm smile</span> advances
                </div>
              ) : (
                <div className="text-[10px] leading-snug text-[#CBE0FB] bg-[#0A234E]/80 rounded-lg px-2 py-1.5 border border-[#F5BA3B]/20">
                  <span className="text-[#FFD866] font-bold">Point</span> Aim ·{' '}
                  <span className="text-[#FFD866] font-bold">Pinch / Wink / Open Mouth</span> Fire ·{' '}
                  <span className="text-[#9BE8FF] font-bold">Peace</span> Reset ·{' '}
                  <span className="text-[#98FFCE] font-bold">Thumbs Up / Smile</span> Next
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
