import React, { useEffect, useRef, useState } from 'react';
import { Camera, Grid2x2, RotateCcw, Settings, ShoppingBag } from 'lucide-react';
import type { StageDef } from '../data/types';
import type { SimHudSnapshot } from '../game/physics';
import { CannonBallBadgeIcon } from './Icons';
import { computeKnockdownDelta, type HudTargetProgress } from './hudEffects';

interface GameHudProps {
  stage: StageDef;
  stageNumber: number;
  snapshot: SimHudSnapshot;
  comboBanner: { count: number; id: number } | null;
  aimInCancelZone?: boolean;
  visionEnabled?: boolean;
  equippedBallPrimary?: string;
  equippedBallAccent?: string;
  onReset: () => void;
  onToggleVision: () => void;
  onOpenStore: () => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
}

export function GameHud({
  stage,
  stageNumber,
  snapshot,
  comboBanner,
  aimInCancelZone = false,
  visionEnabled = false,
  equippedBallPrimary,
  equippedBallAccent,
  onReset,
  onToggleVision,
  onOpenStore,
  onOpenGallery,
  onOpenSettings,
}: GameHudProps) {
  const remainingTargets = Math.max(0, snapshot.targetsTotal - snapshot.targetsCleared);
  const clearRatio =
    snapshot.targetsTotal > 0
      ? Math.min(1, snapshot.targetsCleared / snapshot.targetsTotal)
      : 0;
  const comboLabel =
    comboBanner && comboBanner.count >= 5
      ? `${comboBanner.count}x Grand Sweep`
      : comboBanner && comboBanner.count >= 3
        ? `${comboBanner.count}x Cascade`
        : comboBanner
          ? `${comboBanner.count}x Knockdown`
          : '';

  const prevProgressRef = useRef<HudTargetProgress | null>(null);
  const [knockdownSeq, setKnockdownSeq] = useState(0);

  useEffect(() => {
    const prev = prevProgressRef.current;
    const next: HudTargetProgress = {
      stageId: snapshot.stageId,
      targetsCleared: snapshot.targetsCleared,
    };

    const isStageChangedOrReset =
      prev !== null &&
      (prev.stageId !== next.stageId || next.targetsCleared < prev.targetsCleared);

    if (isStageChangedOrReset) {
      setKnockdownSeq(0);
    } else {
      const delta = computeKnockdownDelta(prev, next);
      if (delta > 0) {
        setKnockdownSeq((seq) => seq + 1);
      }
    }

    prevProgressRef.current = next;
  }, [snapshot.stageId, snapshot.targetsCleared]);

  const plaqueSpringClass =
    knockdownSeq === 0
      ? ''
      : knockdownSeq % 2 === 1
        ? 'animate-hud-plaque-a'
        : 'animate-hud-plaque-b';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between safe-area-hud">
      <div className="flex flex-col gap-2 w-full">
        {/* Top Perimeter Row: Blue-and-Gold Balls Badge (left) & Thumb Utility Controls (right) */}
        <div className="flex items-start justify-between gap-2 w-full">
          {/* Top-Left Blue-and-Gold Balls Badge + Quiet Level Info */}
          <div className="pointer-events-auto flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-3 min-w-0">
            <div
              className="pixar-plaque flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-[#134BA6] border-2 border-[#F5BA3B] shrink-0"
              aria-label={`${snapshot.shotsLeft} balls remaining`}
            >
              <div
                key={`icon-${snapshot.shotsLeft}`}
                className={snapshot.shotsLeft < snapshot.maxShots ? 'animate-hud-pop shrink-0' : 'shrink-0'}
              >
                <CannonBallBadgeIcon
                  className="w-7 h-7 sm:w-8 sm:h-8"
                  primaryHex={equippedBallPrimary}
                  accentHex={equippedBallAccent}
                />
              </div>
              <span
                key={snapshot.shotsLeft}
                className="animate-hud-pop font-display text-2xl sm:text-3xl font-bold text-white leading-none tabular-nums"
                data-testid="hud-shots-left"
              >
                {snapshot.shotsLeft}
              </span>
            </div>

            <div
              className={`pixar-plaque relative max-w-[min(220px,calc(100vw-24px))] sm:max-w-[260px] rounded-xl bg-[#0E3675]/94 border border-[#F5BA3B]/65 px-2.5 py-1.5 origin-center ${plaqueSpringClass}`}
              data-testid="hud-target-plaque"
              data-knockdown-seq={knockdownSeq}
            >
              <div className="relative z-30 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#E2EEFF] whitespace-nowrap">
                <span className="font-mono-tabular">
                  {String(stageNumber).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">Par {stage.par}</span>
                <span aria-hidden="true">·</span>
                <span
                  key={`${snapshot.stageId}-${remainingTargets}`}
                  className={`font-mono-tabular text-[#FFD866] ${
                    knockdownSeq > 0 ? 'animate-hud-counter-spring' : ''
                  }`}
                  data-testid="hud-targets-left"
                >
                  {remainingTargets} left
                </span>
              </div>
              <h1 className="relative z-30 font-display text-xs sm:text-base font-bold text-white leading-tight truncate">
                {stage.title}
              </h1>
              <div
                className="relative z-10 mt-1 h-1.5 w-full rounded-full bg-[#092047] overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className={`hud-progress-fill relative h-full rounded-full bg-[#F5BA3B] overflow-hidden ${
                    remainingTargets === 0 && snapshot.targetsTotal > 0
                      ? 'shadow-[0_0_12px_rgba(255,216,102,0.85)]'
                      : ''
                  }`}
                  style={{ width: `${Math.round(clearRatio * 100)}%` }}
                >
                  {knockdownSeq > 0 && (
                    <span
                      key={knockdownSeq}
                      className="animate-hud-bar-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#FFF9D4]/85 to-transparent"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Top-Right Blue-and-Gold Utility Buttons (44x44 min touch hitbox) */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-vision-toggle"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleVision();
              }}
              aria-label={visionEnabled ? 'Turn off Vision Play' : 'Turn on Vision Play'}
              aria-pressed={visionEnabled}
              title="Vision Play (Hand, Face & Body Control · V)"
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center border-2 cursor-pointer shrink-0 ${
                visionEnabled
                  ? 'pixar-btn-gold bg-[#F5BA3B] hover:bg-[#FFCA54] border-[#FFF2BE] text-[#0B2347]'
                  : 'pixar-btn-blue bg-[#134BA6] hover:bg-[#195BC6] border-[#F5BA3B] text-[#9BE8FF]'
              }`}
            >
              <Camera className="w-5 h-5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onReset();
              }}
              aria-label="Restart stack"
              title="Restart stack (R)"
              className="pixar-btn-blue w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-white cursor-pointer shrink-0"
            >
              <RotateCcw className="w-5 h-5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenStore();
              }}
              aria-label="Open workshop store"
              title="Workshop Shop (B)"
              className="pixar-btn-blue w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-[#FFD866] cursor-pointer shrink-0"
            >
              <ShoppingBag className="w-5 h-5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGallery();
              }}
              aria-label="Open level gallery"
              title="Level Gallery (G)"
              className="pixar-btn-blue w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-white cursor-pointer shrink-0"
            >
              <Grid2x2 className="w-5 h-5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              aria-label="Settings"
              title="Settings (Esc)"
              className="pixar-btn-blue w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-white cursor-pointer shrink-0"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Transient non-blocking cascade banner in upper sky */}
        {comboBanner && comboBanner.count >= 2 && (
          <div className="relative self-center pointer-events-none">
            <div
              key={comboBanner.id}
              data-testid="hud-combo"
              className="animate-banner-drop pixar-plaque relative z-10 rounded-xl bg-[#0E3675]/96 border-2 border-[#F5BA3B] px-3.5 py-1 text-xs sm:text-sm font-display font-bold text-[#FFD866]"
            >
              {comboLabel}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col items-start gap-1.5">
        {aimInCancelZone && (
          <div className="animate-fade-up pixar-plaque self-center rounded-xl px-3.5 py-1.5 bg-[#8E1F28]/92 border border-[#FF9B9B] text-xs font-bold text-white">
            Release here to cancel shot
          </div>
        )}

        {/* Subtle status indicator only on final ball settle, keeping center & bottom clear */}
        {snapshot.waitingToSettle && (
          <div className="animate-fade-up pixar-plaque self-start rounded-lg px-3 py-1 bg-[#10397A]/94 border border-[#F5BA3B]/65 text-xs font-medium text-[#FFE694]">
            Watching targets settle…
          </div>
        )}
      </div>
    </div>
  );
}
