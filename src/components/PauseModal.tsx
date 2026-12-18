import React from 'react';
import { Grid2x2, Play, RotateCcw, ShoppingBag, SlidersHorizontal, UserCheck } from 'lucide-react';
import type { PlayerProgress } from '../data/types';

interface PauseModalProps {
  settings: PlayerProgress['settings'];
  profileName: string;
  profileMode: 'guest' | 'linked';
  onResume: () => void;
  onRestart: () => void;
  onOpenGallery: () => void;
  onOpenStore: () => void;
  onOpenAccount: () => void;
  onOpenCreator: () => void;
  onUpdateSettings: (patch: Partial<PlayerProgress['settings']>) => void;
}

export function PauseModal({
  settings,
  profileName,
  profileMode,
  onResume,
  onRestart,
  onOpenGallery,
  onOpenStore,
  onOpenAccount,
  onOpenCreator,
  onUpdateSettings,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center safe-area-hud bg-[#081E40]/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-heading"
    >
      <div className="animate-modal-enter pixar-plaque w-full max-w-md max-h-[92dvh] overflow-y-auto cabinet-scroll rounded-2xl bg-[#0F3978] border-2 border-[#F5BA3B] p-4 sm:p-6 text-white">
        <div className="text-xs font-medium text-[#C6DFFB]">
          {profileMode === 'linked' ? `Linked · ${profileName}` : 'Guest Play · Saved on Device'}
        </div>
        <h2 id="pause-heading" className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
          Game &amp; Graphics Settings
        </h2>

        <div className="mt-4 space-y-3.5 border-y border-[#F5BA3B]/25 py-4">
          <div className="flex flex-col gap-2">
            <div>
              <div className="text-sm font-semibold text-white">Graphics Quality</div>
              <div className="text-xs text-[#B9D5F5]">
                Legendary enables max sharpness, golden bloom, 2K shadows &amp; denser bursts
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/30">
              {(
                [
                  ['light', 'Light'],
                  ['standard', 'Standard'],
                  ['high', 'High'],
                  ['ultra', 'Legendary'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onUpdateSettings({ graphics: value })}
                  className={`min-h-[40px] sm:min-h-[34px] px-2 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                    settings.graphics === value
                      ? 'bg-[#F5BA3B] text-[#0B2347] shadow-sm'
                      : 'text-[#C6DFFB] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-white">Refresh Rate &amp; FPS</div>
              <div className="text-xs text-[#B9D5F5]">
                Auto Max syncs smoothly to 60–240 Hz displays
              </div>
            </div>
            <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/30 w-full sm:w-auto shrink-0">
              {(
                [
                  ['auto', 'Auto Max'],
                  ['120', '120 FPS'],
                  ['60', '60 FPS'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onUpdateSettings({ refreshRate: value })}
                  className={`min-h-[40px] sm:min-h-[32px] px-2 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                    (settings.refreshRate ?? 'auto') === value
                      ? 'bg-[#F5BA3B] text-[#0B2347]'
                      : 'text-[#C6DFFB] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-white">Beach Time</div>
              <div className="text-xs text-[#B9D5F5]">
                Shifts sun angle, shadows, ocean shader &amp; sky dome
              </div>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/30 w-full sm:w-auto shrink-0">
              {(
                [
                  ['morning', 'Morning'],
                  ['noon', 'Noon'],
                  ['golden', 'Golden'],
                  ['sunset', 'Sunset'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onUpdateSettings({ timeOfDay: value })}
                  className={`min-h-[40px] sm:min-h-[32px] px-2 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                    settings.timeOfDay === value
                      ? 'bg-[#F5BA3B] text-[#0B2347]'
                      : 'text-[#C6DFFB] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Impact Shake</div>
              <div className="text-xs text-[#B9D5F5]">Subtle kick when cannon fires or stacks hit</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.screenShake}
              onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })}
              className={`min-w-[64px] min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                settings.screenShake
                  ? 'bg-[#164A9E] border-[#F5BA3B] text-[#FFE28A]'
                  : 'bg-[#0B2A59] border-[#F5BA3B]/25 text-[#8EAAD0]'
              }`}
            >
              {settings.screenShake ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Sound Effects</div>
              <div className="text-xs text-[#B9D5F5]">Cannon boom, ringing tin cans &amp; wood thuds</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!settings.muted}
              onClick={() => onUpdateSettings({ muted: !settings.muted })}
              className={`min-w-[64px] min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                !settings.muted
                  ? 'bg-[#164A9E] border-[#F5BA3B] text-[#FFE28A]'
                  : 'bg-[#0B2A59] border-[#F5BA3B]/25 text-[#8EAAD0]'
              }`}
            >
              {!settings.muted ? 'On' : 'Muted'}
            </button>
          </div>
        </div>

        <div className="mt-4 sm:mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="pixar-btn-gold w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] font-bold text-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="pixar-btn-blue min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              Restart
            </button>
            <button
              type="button"
              onClick={onOpenGallery}
              className="pixar-btn-blue min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Grid2x2 className="w-4 h-4 text-[#F8C846] shrink-0" />
              Levels
            </button>
            <button
              type="button"
              onClick={onOpenStore}
              className="pixar-btn-blue min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2.5 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4 text-[#F8C846] shrink-0" />
              Shop
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenAccount}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0B2A59] hover:bg-[#133B78] border border-[#F5BA3B]/25 text-xs font-semibold text-[#D9EAFF] transition-colors cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-[#F8C846] shrink-0" />
              Account &amp; Sync
            </button>
            <button
              type="button"
              onClick={onOpenCreator}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0B2A59] hover:bg-[#133B78] border border-[#F5BA3B]/25 text-xs font-semibold text-[#D9EAFF] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#F8C846] shrink-0" />
              Creator Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
