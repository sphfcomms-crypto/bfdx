import React from 'react';
import { ArrowRight, Grid2x2, RotateCcw, ShoppingBag } from 'lucide-react';
import type { StageDef, StageRecord, StarBreakdown } from '../data/types';
import type { SimHudSnapshot } from '../game/physics';
import { StarEmblemIcon, TicketEmblemIcon } from './Icons';

interface OutcomeModalProps {
  stage: StageDef;
  snapshot: SimHudSnapshot;
  breakdown: StarBreakdown;
  record: StageRecord | undefined;
  ticketsEarned: number;
  ticketsTotal: number;
  hasNextStage: boolean;
  onReplay: () => void;
  onNextStage: () => void;
  onOpenGallery: () => void;
  onOpenStore: () => void;
}

export function OutcomeModal({
  stage,
  snapshot,
  breakdown,
  record,
  ticketsEarned,
  ticketsTotal,
  hasNextStage,
  onReplay,
  onNextStage,
  onOpenGallery,
  onOpenStore,
}: OutcomeModalProps) {
  const won = snapshot.outcome === 'won';
  const parSummary = !won
    ? null
    : snapshot.shotsUsed < stage.par
      ? 'Under Par!'
      : snapshot.shotsUsed === stage.par
        ? 'On Par'
        : `+${snapshot.shotsUsed - stage.par} Over Par`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center safe-area-hud bg-[#081E40]/68"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-heading"
    >
      <div
        className={`animate-modal-enter pixar-plaque w-full max-w-md max-h-[92dvh] overflow-y-auto cabinet-scroll rounded-2xl bg-[#0F3978] border-2 p-4 sm:p-6 text-white ${
          won && breakdown.total === 3
            ? 'border-[#FFE169] shadow-[0_0_28px_rgba(245,186,59,0.45)]'
            : 'border-[#F5BA3B]'
        }`}
      >
        <div className="text-xs font-semibold text-[#C6DFFB] flex items-center gap-2">
          <span>{stage.title}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">Par {stage.par}</span>
          {parSummary && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#FFD866]">{parSummary}</span>
            </>
          )}
        </div>

        <h2
          id="outcome-heading"
          className="font-display text-2xl sm:text-3xl font-bold text-white mt-1"
        >
          {won ? 'Platform Cleared!' : 'Out of Balls'}
        </h2>

        {/* 3-Star Staggered Visual Breakdown: Clear / Meet Par / Beat Par */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/30 p-3 flex flex-col items-center text-center">
            <div className={breakdown.cleared ? 'animate-star-pop' : ''}>
              <StarEmblemIcon filled={breakdown.cleared} className="w-7 h-7" />
            </div>
            <span className="mt-1.5 text-xs font-semibold text-white">Clear Stack</span>
            <span className="text-[11px] text-[#B9D5F5] font-mono-tabular">
              {snapshot.targetsCleared}/{snapshot.targetsTotal}
            </span>
          </div>

          <div className="rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/30 p-3 flex flex-col items-center text-center">
            <div
              className={breakdown.metPar ? 'animate-star-pop' : ''}
              style={breakdown.metPar ? { animationDelay: '90ms' } : undefined}
            >
              <StarEmblemIcon filled={breakdown.metPar} className="w-7 h-7" />
            </div>
            <span className="mt-1.5 text-xs font-semibold text-white">Meet Par</span>
            <span className="text-[11px] text-[#B9D5F5] font-mono-tabular">
              {snapshot.shotsUsed} / ≤{stage.par}
            </span>
          </div>

          <div className="rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/30 p-3 flex flex-col items-center text-center">
            <div
              className={breakdown.beatPar ? 'animate-star-pop' : ''}
              style={breakdown.beatPar ? { animationDelay: '180ms' } : undefined}
            >
              <StarEmblemIcon filled={breakdown.beatPar} className="w-7 h-7" />
            </div>
            <span className="mt-1.5 text-xs font-semibold text-white">Beat Par</span>
            <span className="text-[11px] text-[#B9D5F5] font-mono-tabular">
              &lt; {stage.par} balls
            </span>
          </div>
        </div>

        {/* Pier Ticket reward readout */}
        {won && (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-[#0A2552] border border-[#F5BA3B]/40 px-3.5 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#FFE594] font-semibold">
              <TicketEmblemIcon className="w-4 h-4 shrink-0" />
              {ticketsEarned > 0
                ? `+${ticketsEarned} Pier Tickets earned`
                : 'Stack bonus already collected'}
            </span>
            <span className="font-mono-tabular text-[#D9EAFF]">
              Balance: <strong className="text-[#FFD866]">{ticketsTotal}</strong>
            </span>
          </div>
        )}

        {breakdown.nextGoalLabel && (
          <p className="mt-3 text-xs sm:text-sm text-[#FFE28A] bg-[#0B2A59] rounded-xl px-3.5 py-2.5 border border-[#F5BA3B]/35">
            Next star: {breakdown.nextGoalLabel}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between text-xs text-[#C6DFFB] border-t border-[#F5BA3B]/20 pt-3.5">
          <span>
            Balls thrown:{' '}
            <strong className="font-mono-tabular text-white">{snapshot.shotsUsed}</strong>
          </span>
          <span>
            Best clear:{' '}
            <strong className="font-mono-tabular text-white">
              {record?.bestShots !== null && record?.bestShots !== undefined
                ? `${record.bestShots} ${record.bestShots === 1 ? 'ball' : 'balls'}`
                : '—'}
            </strong>
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {won && hasNextStage ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextStage}
              className="pixar-btn-gold w-full sm:w-auto sm:flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] font-bold text-sm whitespace-nowrap cursor-pointer"
            >
              Next Stack
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onReplay}
              className="pixar-btn-gold w-full sm:w-auto sm:flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] font-bold text-sm whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Try Again
            </button>
          )}

          {won && (
            <button
              type="button"
              onClick={onReplay}
              className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/50 text-white font-semibold text-sm whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retry
            </button>
          )}

          <button
            type="button"
            onClick={onOpenStore}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/50 text-white font-semibold text-sm whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#F8C846]" />
            Shop
          </button>

          <button
            type="button"
            onClick={onOpenGallery}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/50 text-white font-semibold text-sm whitespace-nowrap cursor-pointer"
          >
            <Grid2x2 className="w-4 h-4 text-[#F8C846]" />
            Levels
          </button>
        </div>

        <p className="hidden sm:block mt-3 text-[11px] text-[#9BC0EE] text-center">
          Enter to continue · R to replay · G for Levels · B for Shop
        </p>
      </div>
    </div>
  );
}
