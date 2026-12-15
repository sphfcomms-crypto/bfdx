import React, { useEffect, useRef, useState } from 'react';
import { Grid2x2, RotateCcw, Settings, ShoppingBag } from 'lucide-react';
import type { StageDef } from '../data/types';
import type { SimHudSnapshot } from '../game/physics';
import { CannonBallBadgeIcon } from './Icons';
import {
  computeKnockdownDelta,
  createHudParticleBurst,
  type HudBurstParticle,
  type HudParticleBurst,
  type HudTargetProgress,
} from './hudEffects';

interface GameHudProps {
  stage: StageDef;
  stageNumber: number;
  snapshot: SimHudSnapshot;
  comboBanner: { count: number; id: number } | null;
  equippedBallPrimary?: string;
  equippedBallAccent?: string;
  onReset: () => void;
  onOpenStore: () => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
}

function BurstParticlesOverlay({ bursts }: { bursts: HudParticleBurst[] }) {
  if (bursts.length === 0) return null;

  return (
    <div
      data-testid="hud-burst-layer"
      className="pointer-events-none absolute inset-0 overflow-visible z-20"
      aria-hidden="true"
    >
      {bursts.map((burst) => (
        <React.Fragment key={burst.id}>
          <span
            className="animate-hud-ring-flare absolute rounded-full pointer-events-none"
            style={{
              left: burst.variant === 'combo' ? '50%' : '74%',
              top: burst.variant === 'combo' ? '50%' : '46%',
              width: burst.variant === 'combo' ? '88px' : '58px',
              height: burst.variant === 'combo' ? '88px' : '58px',
              background:
                'radial-gradient(circle, rgba(255,244,180,0.68) 0%, rgba(245,186,59,0.28) 46%, rgba(245,186,59,0) 74%)',
              boxShadow: '0 0 18px rgba(255, 218, 92, 0.55)',
            }}
          />
          {burst.particles.map((p: HudBurstParticle) => {
            const particleStyle = {
              left: `${p.originXPercent}%`,
              top: `${p.originYPercent}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              '--tx': `${p.tx}px`,
              '--ty': `${p.ty}px`,
              '--rot': `${p.rotationDeg}deg`,
              '--delay': `${p.delayMs}ms`,
              '--dur': `${p.durationMs}ms`,
            } as React.CSSProperties;

            if (p.kind === 'orb') {
              return (
                <span
                  key={p.id}
                  className="animate-hud-particle absolute rounded-full"
                  style={{
                    ...particleStyle,
                    background: `radial-gradient(circle, #FFFFFF 15%, ${p.colorHex} 72%)`,
                    boxShadow: `0 0 10px 2px ${p.glowHex}, 0 0 4px #FFFFFF`,
                  }}
                />
              );
            }

            return (
              <svg
                key={p.id}
                viewBox="0 0 24 24"
                className="animate-hud-particle absolute"
                style={{
                  ...particleStyle,
                  filter: `drop-shadow(0 0 6px ${p.glowHex})`,
                }}
              >
                {p.kind === 'star' ? (
                  <path
                    d="M12 1.8l2.5 5.4 5.9.9-4.3 4.1 1 5.9-5.1-2.8-5.1 2.8 1-5.9-4.3-4.1 5.9-.9L12 1.8z"
                    fill={p.colorHex}
                    stroke="#FFFFFF"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="M12 1l2.7 8.3L23 12l-8.3 2.7L12 23l-2.7-8.3L1 12l8.3-2.7L12 1z"
                    fill={p.colorHex}
                    stroke="#FFFFFF"
                    strokeWidth="1.1"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

export function GameHud({
  stage,
  stageNumber,
  snapshot,
  comboBanner,
  equippedBallPrimary,
  equippedBallAccent,
  onReset,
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
  const burstIdRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const [knockdownSeq, setKnockdownSeq] = useState(0);
  const [targetBursts, setTargetBursts] = useState<HudParticleBurst[]>([]);
  const [comboBurst, setComboBurst] = useState<HudParticleBurst | null>(null);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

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
      setTargetBursts([]);
      setComboBurst(null);
    } else {
      const delta = computeKnockdownDelta(prev, next);
      if (delta > 0) {
        setKnockdownSeq((seq) => seq + 1);
        const burstDelta = next.targetsCleared >= snapshot.targetsTotal ? delta + 3 : delta;
        const burst = createHudParticleBurst(++burstIdRef.current, burstDelta, 'target');
        setTargetBursts((existing) => [...existing.slice(-3), burst]);
        const timeoutId = window.setTimeout(() => {
          setTargetBursts((existing) => existing.filter((item) => item.id !== burst.id));
        }, 860);
        timersRef.current.push(timeoutId);
      }
    }

    prevProgressRef.current = next;
  }, [snapshot.stageId, snapshot.targetsCleared]);

  useEffect(() => {
    if (!comboBanner || comboBanner.count < 2) {
      setComboBurst(null);
      return;
    }
    const burst = createHudParticleBurst(++burstIdRef.current, comboBanner.count, 'combo');
    setComboBurst(burst);
    const timeoutId = window.setTimeout(() => {
      setComboBurst((current) => (current?.id === burst.id ? null : current));
    }, 860);
    timersRef.current.push(timeoutId);
  }, [comboBanner]);

  const plaqueSpringClass =
    knockdownSeq === 0
      ? ''
      : knockdownSeq % 2 === 1
        ? 'animate-hud-plaque-a'
        : 'animate-hud-plaque-b';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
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
              className={`pixar-plaque relative max-w-full rounded-xl bg-[#0E3675]/94 border border-[#F5BA3B]/65 px-2.5 py-1.5 origin-center ${plaqueSpringClass}`}
              data-testid="hud-target-plaque"
              data-knockdown-seq={knockdownSeq}
            >
              <BurstParticlesOverlay bursts={targetBursts} />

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

          {/* Top-Right Blue-and-Gold Utility Buttons */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onReset();
              }}
              aria-label="Restart stack"
              title="Restart stack (R)"
              className="pixar-btn-blue w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-white cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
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
              className="pixar-btn-blue w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-[#FFD866] cursor-pointer shrink-0"
            >
              <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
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
              className="pixar-btn-blue w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-white cursor-pointer shrink-0"
            >
              <Grid2x2 className="w-4 h-4 sm:w-5 sm:h-5" />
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
              className="pixar-btn-blue w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center bg-[#134BA6] hover:bg-[#195BC6] border-2 border-[#F5BA3B] text-white cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Transient non-blocking cascade banner in upper sky */}
        {comboBanner && comboBanner.count >= 2 && (
          <div className="relative self-center pointer-events-none">
            {comboBurst && <BurstParticlesOverlay bursts={[comboBurst]} />}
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

      {/* Subtle status indicator only on final ball settle, keeping center & bottom clear */}
      {snapshot.waitingToSettle && (
        <div className="animate-fade-up pixar-plaque self-start rounded-lg px-3 py-1 bg-[#10397A]/94 border border-[#F5BA3B]/65 text-xs font-medium text-[#FFE694]">
          Watching targets settle…
        </div>
      )}
    </div>
  );
}
