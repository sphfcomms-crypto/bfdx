import React, { useState } from 'react';
import { ArrowLeft, Lock, Play, ShoppingBag, SlidersHorizontal, UserCheck } from 'lucide-react';
import type { CampaignState, ChapterId, PlayerProgress, StageDef } from '../data/types';
import { getChapterProgress, getOrderedStages, isStageUnlocked } from '../data/progress';
import { getAvailableTickets } from '../data/store';
import { StarEmblemIcon } from './Icons';
import { StagePreviewCard } from './StagePreviewCard';

interface CabinetGalleryProps {
  campaign: CampaignState;
  progress: PlayerProgress;
  activeStageId: string;
  onSelectStage: (stageId: string) => void;
  onClose: () => void;
  onOpenStore: () => void;
  onOpenAccount: () => void;
  onOpenCreator: () => void;
}

export function CabinetGallery({
  campaign,
  progress,
  activeStageId,
  onSelectStage,
  onClose,
  onOpenStore,
  onOpenAccount,
  onOpenCreator,
}: CabinetGalleryProps) {
  const orderedStages = getOrderedStages(campaign);
  const currentStage = orderedStages.find((s) => s.id === activeStageId);
  const [selectedChapterId, setSelectedChapterId] = useState<ChapterId>(
    currentStage?.chapterId ?? campaign.chapters[0].id,
  );

  const orderedChapters = [...campaign.chapters].sort((a, b) => a.order - b.order);
  const activeChapter =
    orderedChapters.find((c) => c.id === selectedChapterId) ?? orderedChapters[0];
  const chapterStages: StageDef[] = [...campaign.stages]
    .filter((s) => s.chapterId === activeChapter.id)
    .sort((a, b) => a.order - b.order);

  const totalStars = campaign.stages.reduce(
    (sum, s) => sum + (progress.records[s.id]?.stars ?? 0),
    0,
  );
  const maxStars = campaign.stages.length * 3;
  const totalCleared = campaign.stages.filter((s) => progress.records[s.id]?.cleared).length;
  const availableTickets = getAvailableTickets(progress);
  const chapterStats = getChapterProgress(activeChapter.id, campaign.stages, progress.records);
  const chapterPct =
    chapterStats.maxStars > 0
      ? Math.round((chapterStats.stars / chapterStats.maxStars) * 100)
      : 0;

  return (
    <div
      className="animate-fade-up fixed inset-0 z-40 bg-[#0A2247] text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Level Gallery"
    >
      {/* Header */}
      <div className="border-b border-[#F5BA3B]/30 bg-[#0D2E63] px-3 sm:px-8 py-3 sm:py-4 safe-top-pad flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="pixar-btn-blue min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Return
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight truncate">
              Beach Arcade Level Gallery
            </h2>
            <div className="text-[11px] sm:text-xs text-[#C6DFFB] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span className="font-mono-tabular text-[#FFD45E]">
                {totalStars}/{maxStars} Stars
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {totalCleared}/{campaign.stages.length} Cleared
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#FFE485]">
                {availableTickets} Tickets
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">
                {progress.profile.mode === 'linked' ? progress.profile.displayName : 'Guest Play'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onOpenStore}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#F8C846]" />
            Shop
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-[#F8C846]" />
            <span>
              Sync<span className="hidden sm:inline"> &amp; Account</span>
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenCreator}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#F8C846]" />
            Creator
          </button>
        </div>
      </div>

      {/* Gallery Grid */}
      <div className="flex-1 overflow-y-auto cabinet-scroll px-3 sm:px-8 py-4 sm:py-6 safe-bottom-pad">
        <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
          {/* 4 Chapter Tabs */}
          <div
            className="h-scroll-touch snap-x snap-mandatory flex items-center gap-1.5 p-1.5 rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/25 overflow-x-auto"
            role="tablist"
            aria-label="Campaign chapters"
          >
            {orderedChapters.map((ch) => {
              const stats = getChapterProgress(ch.id, campaign.stages, progress.records);
              const isSelected = ch.id === activeChapter.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedChapterId(ch.id)}
                  className={`snap-start flex-1 min-w-[155px] min-h-[44px] px-3.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#164A9E] text-white border border-[#F5BA3B]/60'
                      : 'text-[#C6DFFB] hover:text-white hover:bg-[#123D82] border border-transparent'
                  }`}
                >
                  <div className="text-sm font-bold whitespace-nowrap truncate">
                    {ch.rangeLabel} · {ch.name}
                  </div>
                  <div className="text-xs text-[#A9CAEE] mt-0.5 flex items-center gap-1.5 font-mono-tabular">
                    <span>
                      {stats.stars}/{stats.maxStars}★
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {stats.cleared}/{stats.total}
                    </span>
                    {!ch.published && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FFAE73]">Draft</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Chapter Summary + Progress Meter */}
          <div className="pixar-plaque rounded-2xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#B9D5F5] flex items-center gap-2">
                <span>{activeChapter.rangeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{activeChapter.tagline}</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-white mt-1">
                {activeChapter.name}
              </h3>
              <p className="text-sm text-[#D9EAFF] mt-1 leading-relaxed">
                {activeChapter.puzzleIdea}
              </p>
            </div>

            <div className="sm:w-52 shrink-0">
              <div className="flex items-center justify-between text-xs text-[#C6DFFB] mb-1.5 font-mono-tabular">
                <span>Chapter Mastery</span>
                <span className="text-[#FFD866] font-bold">
                  {chapterStats.stars}/{chapterStats.maxStars} ★
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#091E40] border border-[#F5BA3B]/25 overflow-hidden">
                <div
                  className="hud-progress-fill h-full rounded-full bg-[#F5BA3B]"
                  style={{ width: `${chapterPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 6 Stage Cards with starting layout thumbnails, stars & sequential unlock */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {chapterStages.map((stage) => {
              const globalNum = orderedStages.findIndex((s) => s.id === stage.id) + 1;
              const unlocked = isStageUnlocked(stage.id, orderedStages, progress.records);
              const rec = progress.records[stage.id];
              const isCurrent = stage.id === activeStageId;
              const stars = rec?.stars ?? 0;

              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelectStage(stage.id)}
                  className={`pixar-plaque card-lift group text-left rounded-xl border p-3.5 flex flex-col ${
                    !unlocked
                      ? 'bg-[#0C2752]/70 border-[#365E99]/40 opacity-65 cursor-not-allowed'
                      : isCurrent
                        ? 'bg-[#15448F] border-[#F5BA3B] cursor-pointer'
                        : 'bg-[#0D2E63] border-[#F5BA3B]/30 hover:border-[#F5BA3B]/75 hover:bg-[#133C7D] cursor-pointer'
                  }`}
                >
                  <div className="relative w-full">
                    <StagePreviewCard
                      stage={stage}
                      chapter={activeChapter}
                      className={`w-full h-36 ${!unlocked ? 'grayscale-[45%]' : ''}`}
                    />
                    {!unlocked && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#081C3B]/45 rounded-xl">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B254D]/90 border border-[#F5BA3B]/40 text-xs font-semibold text-[#FFE28A]">
                          <Lock className="w-3.5 h-3.5" />
                          Clear Level {globalNum - 1} to unlock
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs text-[#B9D5F5] font-mono-tabular">
                        Level {String(globalNum).padStart(2, '0')} · {stage.maxShots} balls
                      </div>
                      <h4 className="font-display text-lg font-bold text-white group-hover:text-[#FFD45E] transition-colors truncate">
                        {stage.title}
                      </h4>
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0 pt-1"
                      aria-label={`${stars} of 3 stars`}
                    >
                      <StarEmblemIcon filled={stars >= 1} className="w-4 h-4" />
                      <StarEmblemIcon filled={stars >= 2} className="w-4 h-4" />
                      <StarEmblemIcon filled={stars >= 3} className="w-4 h-4" />
                    </div>
                  </div>

                  <p className="mt-1 text-xs text-[#C6DFFB] line-clamp-2 flex-1">
                    {stage.subtitle}
                  </p>

                  <div className="mt-3 pt-2.5 border-t border-[#F5BA3B]/20 flex items-center justify-between text-xs text-[#C6DFFB]">
                    <span className="font-mono-tabular">
                      {rec?.bestShots !== null && rec?.bestShots !== undefined
                        ? `Best ${rec.bestShots} · Par ${stage.par}`
                        : `Par ${stage.par}`}
                    </span>
                    {unlocked ? (
                      <span className="inline-flex items-center gap-1 text-[#FFD45E] font-semibold">
                        <Play className="w-3 h-3 fill-current" />
                        Play
                      </span>
                    ) : (
                      <span className="text-[#9AB7DE]">Locked</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
