import React from 'react';
import { Grid2x2, Play, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { BellglassWordmarkSvg } from './Icons';

interface TitleOverlayProps {
  stageTitle: string;
  stageNumber: number;
  totalStars: number;
  maxStars: number;
  ticketsAvailable: number;
  activeStyleLabel?: string;
  onStart: () => void;
  onOpenGallery: () => void;
  onOpenStore: () => void;
  onOpenCreator: () => void;
}

export function TitleOverlay({
  stageTitle,
  stageNumber,
  totalStars,
  maxStars,
  ticketsAvailable,
  activeStyleLabel,
  onStart,
  onOpenGallery,
  onOpenStore,
  onOpenCreator,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-4 sm:p-8">
      {/* Upper-left negative sky space lockup leaving central beach, stack & cannon clear */}
      <div className="animate-fade-up pixar-plaque pointer-events-auto max-w-sm sm:max-w-[468px] rounded-2xl p-5 sm:p-6 bg-[#0E3675]/94 border-2 border-[#F5BA3B]">
        <BellglassWordmarkSvg />
        <p className="mt-2 text-sm text-[#E9F3FF] leading-relaxed">
          Tap anywhere on a stack to blast glossy balls through star-stamped blocks, ringing tin cans, and seaside arches.
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#C4DDFB]">
          <span className="font-mono-tabular">
            Level {String(stageNumber).padStart(2, '0')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{stageTitle}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-[#FFD45E]">
            {totalStars}/{maxStars} Stars
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-[#FFE485]">
            {ticketsAvailable} Tickets
          </span>
          {activeStyleLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#9BE8FF] font-semibold truncate">{activeStyleLabel}</span>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="pixar-btn-gold inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Play
          </button>

          <button
            type="button"
            onClick={onOpenGallery}
            className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/55 text-white font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Grid2x2 className="w-4 h-4 text-[#F8C846]" />
            Levels
          </button>

          <button
            type="button"
            onClick={onOpenStore}
            className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/55 text-white font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#F8C846]" />
            Shop
          </button>

          <button
            type="button"
            onClick={onOpenCreator}
            className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/55 text-white font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#F8C846]" />
            Creator
          </button>
        </div>
      </div>

      {/* Flat bottom-left control hint with high-contrast backing */}
      <div className="pixar-plaque self-start rounded-lg bg-[#0E3675]/90 px-3 py-1.5 text-xs sm:text-sm font-medium text-[#F5FAFF]">
        Tap or click stack to fire · R Restart · G Levels · B Shop · Esc Settings
      </div>
    </div>
  );
}
