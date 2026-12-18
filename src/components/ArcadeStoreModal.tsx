import React, { useState } from 'react';
import { ArrowLeft, Check, Crown, Lock, Sparkles } from 'lucide-react';
import type { CosmeticCategory, PlayerProgress } from '../data/types';
import {
  STORE_CATALOG,
  STYLE_PACKS,
  getAvailableTickets,
  getStylePackStatus,
  isItemUnlocked,
  type StoreCosmeticItem,
  type StylePackDef,
} from '../data/store';
import { soundEngine } from '../audio/soundEngine';
import { TicketEmblemIcon } from './Icons';

interface ArcadeStoreModalProps {
  progress: PlayerProgress;
  onPurchase: (itemId: string) => void;
  onEquip: (itemId: string) => void;
  onPurchasePack: (packId: string) => void;
  onEquipPack: (packId: string) => void;
  onClose: () => void;
}

type StoreTab = 'packs' | CosmeticCategory;

const STORE_TABS: Array<{ id: StoreTab; label: string }> = [
  { id: 'packs', label: 'Style Packs' },
  { id: 'cannon', label: 'Cannons' },
  { id: 'ball', label: 'Balls' },
  { id: 'trail', label: 'Trails' },
];

function StylePackDiorama({
  cannon,
  ball,
  trail,
}: {
  cannon: StoreCosmeticItem;
  ball: StoreCosmeticItem;
  trail: StoreCosmeticItem;
}) {
  return (
    <svg
      viewBox="0 0 280 104"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-24 rounded-xl bg-[#0A2552]"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="280" height="104" fill="#1860B8" opacity="0.34" />
      <rect x="0" y="58" width="280" height="14" fill="#2A95B8" opacity="0.72" />
      <rect x="0" y="70" width="280" height="34" fill="#DDA74E" />
      <line x1="0" y1="70" x2="280" y2="70" stroke="#F4FBFF" strokeWidth="1.5" opacity="0.62" />

      {/* Cannon */}
      <rect x="34" y="57" width="44" height="15" rx="4" fill="#C98948" stroke="#784214" strokeWidth="1.5" />
      <path
        d="M24 51 L92 36 L99 54 L28 65 Z"
        fill={cannon.primaryHex}
        stroke={cannon.accentHex}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <ellipse cx="95" cy="45" rx="5.5" ry="10" fill={cannon.accentHex} />
      <ellipse cx="95" cy="45" rx="3" ry="6.2" fill="#0B1933" />
      <line x1="46" y1="45" x2="50" y2="62" stroke={cannon.accentHex} strokeWidth="3.5" strokeLinecap="round" />
      <line x1="72" y1="39" x2="76" y2="58" stroke={cannon.accentHex} strokeWidth="3.5" strokeLinecap="round" />
      <line x1="34" y1="49" x2="84" y2="39" stroke={cannon.secondaryHex} strokeWidth="2" strokeLinecap="round" opacity="0.88" />
      <circle cx="56" cy="61" r="8.5" fill={cannon.accentHex} stroke="#784214" strokeWidth="1.4" />
      <circle cx="56" cy="61" r="3" fill={cannon.trimHex} />

      {/* Comet Trail Wake */}
      <circle cx="118" cy="43" r="4" fill={trail.primaryHex} opacity="0.48" />
      <circle cx="140" cy="38" r="5.5" fill={trail.primaryHex} opacity="0.68" />
      <circle cx="164" cy="35" r="7" fill={trail.secondaryHex} opacity="0.86" />
      <circle cx="188" cy="36" r="8" fill={trail.accentHex} opacity="0.92" />

      {/* Glossy Cannonball + Impact Ring */}
      <circle cx="222" cy="43" r="24" fill="none" stroke={trail.accentHex} strokeWidth="2.4" opacity="0.72" />
      <circle cx="222" cy="43" r="19" fill={ball.primaryHex} stroke="#0B2247" strokeWidth="1.8" />
      <path d="M205 37 Q222 29 239 37" fill="none" stroke={ball.secondaryHex} strokeWidth="4.8" strokeLinecap="round" />
      <path d="M203 44 Q222 38 241 44" fill="none" stroke={ball.accentHex} strokeWidth="4.4" strokeLinecap="round" />
      <path
        d="M222 35l2.1 4.2 4.6.7-3.3 3.3.8 4.6-4.2-2.2-4.2 2.2.8-4.6-3.3-3.3 4.6-.7z"
        fill={ball.trimHex}
      />
      <ellipse cx="213" cy="33" rx="5.2" ry="3" transform="rotate(-24 213 33)" fill="#FFFFFF" opacity="0.85" />
      <circle cx="248" cy="24" r="2.6" fill={trail.accentHex} />
      <circle cx="252" cy="54" r="2.2" fill={trail.secondaryHex} />
    </svg>
  );
}

function CosmeticPreviewArtwork({ item }: { item: StoreCosmeticItem }) {
  if (item.category === 'cannon') {
    return (
      <svg
        viewBox="0 0 260 96"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-24 rounded-xl bg-[#0A2552]"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="260" height="96" fill="#1860B8" opacity="0.32" />
        <rect x="0" y="54" width="260" height="14" fill="#2A95B8" opacity="0.72" />
        <rect x="0" y="66" width="260" height="30" fill="#DDA74E" />
        <line x1="0" y1="66" x2="260" y2="66" stroke="#F4FBFF" strokeWidth="1.5" opacity="0.6" />
        <rect x="104" y="53" width="48" height="16" rx="4" fill="#C98948" stroke="#784214" strokeWidth="1.5" />
        <path
          d="M92 47 L164 31 L172 51 L96 63 Z"
          fill={item.primaryHex}
          stroke={item.accentHex}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <ellipse cx="168" cy="41" rx="6" ry="11" fill={item.accentHex} />
        <ellipse cx="168" cy="41" rx="3.5" ry="7" fill="#0B1933" />
        <line x1="116" y1="41" x2="120" y2="60" stroke={item.accentHex} strokeWidth="4" strokeLinecap="round" />
        <line x1="143" y1="35" x2="148" y2="55" stroke={item.accentHex} strokeWidth="4" strokeLinecap="round" />
        <line x1="102" y1="45" x2="155" y2="34" stroke={item.secondaryHex} strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
        <circle cx="128" cy="58" r="9.5" fill={item.accentHex} stroke="#784214" strokeWidth="1.5" />
        <circle cx="128" cy="58" r="3.5" fill={item.trimHex} />
      </svg>
    );
  }

  if (item.category === 'ball') {
    return (
      <svg
        viewBox="0 0 260 96"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-24 rounded-xl bg-[#0A2552]"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="260" height="96" fill="#1860B8" opacity="0.32" />
        <rect x="0" y="56" width="260" height="12" fill="#2A95B8" opacity="0.72" />
        <rect x="0" y="67" width="260" height="29" fill="#DDA74E" />
        <ellipse cx="130" cy="70" rx="28" ry="6" fill="rgba(40,20,0,0.35)" />
        <circle cx="130" cy="44" r="25" fill={item.primaryHex} stroke="#0B2247" strokeWidth="2" />
        <path d="M107 37 Q130 27 153 37" fill="none" stroke={item.secondaryHex} strokeWidth="6" strokeLinecap="round" />
        <path d="M105 46 Q130 38 155 46" fill="none" stroke={item.accentHex} strokeWidth="5.5" strokeLinecap="round" />
        <path
          d="M130 33l2.8 5.6 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2-4.5-4.4 6.2-.9z"
          fill={item.trimHex}
        />
        <ellipse cx="119" cy="31" rx="7" ry="4" transform="rotate(-24 119 31)" fill="#FFFFFF" opacity="0.82" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 260 96"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-24 rounded-xl bg-[#0A2552]"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="260" height="96" fill="#1860B8" opacity="0.32" />
      <rect x="0" y="56" width="260" height="12" fill="#2A95B8" opacity="0.72" />
      <rect x="0" y="67" width="260" height="29" fill="#DDA74E" />
      <circle cx="66" cy="57" r="4" fill={item.primaryHex} opacity="0.35" />
      <circle cx="90" cy="49" r="5.5" fill={item.primaryHex} opacity="0.52" />
      <circle cx="116" cy="42" r="7" fill={item.primaryHex} opacity="0.72" />
      <circle cx="144" cy="37" r="8.5" fill={item.secondaryHex} opacity="0.9" />
      <circle cx="176" cy="36" r="14" fill="none" stroke={item.accentHex} strokeWidth="3" />
      <circle cx="176" cy="36" r="7" fill={item.trimHex} />
      <circle cx="194" cy="23" r="3" fill={item.accentHex} />
      <circle cx="196" cy="48" r="2.5" fill={item.secondaryHex} />
      <circle cx="162" cy="20" r="2.5" fill={item.accentHex} />
    </svg>
  );
}

export function ArcadeStoreModal({
  progress,
  onPurchase,
  onEquip,
  onPurchasePack,
  onEquipPack,
  onClose,
}: ArcadeStoreModalProps) {
  const [activeTab, setActiveTab] = useState<StoreTab>('packs');
  const [notice, setNotice] = useState<string | null>(null);

  const availableTickets = getAvailableTickets(progress);
  const items =
    activeTab === 'packs'
      ? []
      : STORE_CATALOG.filter((i) => i.category === activeTab);
  const equippedId =
    activeTab === 'packs' ? '' : progress.cosmetics.equipped[activeTab];

  const handlePackAction = (pack: StylePackDef) => {
    const status = getStylePackStatus(progress, pack);
    if (status.fullyUnlocked) {
      if (!status.fullyEquipped) {
        soundEngine.playStoreUnlock();
        onEquipPack(pack.id);
        setNotice(`${pack.name} equipped across cannon, ball & trail!`);
      }
      return;
    }

    if (availableTickets < status.remainingCost) {
      soundEngine.playUiTick();
      setNotice(
        `Earn ${status.remainingCost - availableTickets} more Pier Tickets by clearing stacks.`,
      );
      return;
    }

    soundEngine.playStoreUnlock();
    onPurchasePack(pack.id);
    setNotice(`Unlocked and equipped ${pack.name}!`);
  };

  const handleItemAction = (item: StoreCosmeticItem) => {
    const unlocked = isItemUnlocked(progress, item.id);
    if (unlocked) {
      if (equippedId !== item.id) {
        soundEngine.playStoreUnlock();
        onEquip(item.id);
        setNotice(`${item.name} equipped on your coastal cannon.`);
      }
      return;
    }

    if (availableTickets < item.price) {
      soundEngine.playUiTick();
      setNotice(`Earn ${item.price - availableTickets} more Pier Tickets by clearing stacks.`);
      return;
    }

    soundEngine.playStoreUnlock();
    onPurchase(item.id);
    setNotice(`Unlocked and equipped ${item.name}!`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 bg-[#071936]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-heading"
    >
      <div className="animate-modal-enter pixar-plaque w-full h-full sm:h-auto sm:max-w-3xl sm:max-h-[92dvh] flex flex-col rounded-none sm:rounded-2xl bg-[#0F3978] border-0 sm:border-2 border-[#F5BA3B] text-white overflow-hidden">
        {/* Header */}
        <div className="bg-[#0D2E63] border-b border-[#F5BA3B]/30 px-4 sm:px-6 py-3.5 sm:py-4 safe-top-pad flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="pixar-btn-blue min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div className="min-w-0">
              <h2 id="store-heading" className="font-display text-lg sm:text-2xl font-bold text-white leading-tight truncate">
                Pier Workshop &amp; Style Packs
              </h2>
              <p className="text-[11px] sm:text-xs text-[#C6DFFB] truncate">
                Complete 3-piece packs &amp; legendary 3D cannon finishes
              </p>
            </div>
          </div>

          <div
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-[#092147] border border-[#F5BA3B]/60 shrink-0"
            aria-label={`${availableTickets} Pier Tickets available`}
          >
            <TicketEmblemIcon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span
              className="font-display text-base sm:text-lg font-bold text-[#FFD866] leading-none tabular-nums"
              data-testid="store-tickets"
            >
              {availableTickets}
            </span>
            <span className="text-xs font-semibold text-[#D9EAFF]">Tickets</span>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-3 sm:px-6 pt-3 sm:pt-4 shrink-0">
          <div
            className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B2A59] border border-[#F5BA3B]/25"
            role="tablist"
            aria-label="Workshop store categories"
          >
            {STORE_TABS.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    soundEngine.playUiTick();
                    setActiveTab(tab.id);
                    setNotice(null);
                  }}
                  className={`min-h-[44px] sm:min-h-[40px] py-2 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-[#F5BA3B] text-[#0B2347]'
                      : 'text-[#C6DFFB] hover:text-white hover:bg-[#133D80]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Store Item Grid */}
        <div className="flex-1 overflow-y-auto cabinet-scroll px-3 sm:px-6 py-4 safe-bottom-pad">
          {notice && (
            <div className="mb-3 rounded-xl bg-[#0A2552] border border-[#F5BA3B]/45 px-3.5 py-2 text-xs sm:text-sm text-[#FFE594] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F5BA3B] shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {activeTab === 'packs' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {STYLE_PACKS.map((pack) => {
                const status = getStylePackStatus(progress, pack);
                const canAfford = availableTickets >= status.remainingCost;
                const isLegendary = pack.tier === 'legendary';
                const savings = Math.max(0, status.separateTotal - pack.bundlePrice);

                return (
                  <div
                    key={pack.id}
                    data-testid={`style-pack-${pack.id}`}
                    className={`card-lift rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${
                      status.fullyEquipped
                        ? 'bg-[#154592] border-[#F5BA3B] shadow-lg'
                        : isLegendary
                          ? 'bg-[#11316E] border-[#F5BA3B]/65'
                          : 'bg-[#0C2D63] border-[#F5BA3B]/30'
                    }`}
                  >
                    <div>
                      <StylePackDiorama
                        cannon={status.cannon}
                        ball={status.ball}
                        trail={status.trail}
                      />
                      <div className="mt-3 flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="font-display text-lg font-bold text-white leading-tight">
                              {pack.name}
                            </h3>
                            {isLegendary && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5BA3B]/20 border border-[#F5BA3B]/60 text-[10px] font-bold uppercase tracking-wide text-[#FFE078]">
                                <Crown className="w-3 h-3" />
                                Legendary
                              </span>
                            )}
                          </div>
                        </div>
                        {!status.fullyUnlocked && (
                          <div className="text-right shrink-0">
                            <span className="inline-flex items-center gap-1 text-xs font-mono-tabular font-bold text-[#FFD866]">
                              <TicketEmblemIcon className="w-4 h-4" />
                              {status.remainingCost}
                            </span>
                            {savings > 0 && status.ownedCount === 0 && (
                              <div className="text-[10px] font-semibold text-[#7CF4B8]">
                                Save {savings}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-[#C6DFFB] leading-relaxed">
                        {pack.tagline}
                      </p>

                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-[#DCEBFF]">
                        <span className="px-2 py-0.5 rounded-md bg-[#092147]/80 border border-white/10">
                          {status.cannon.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#092147]/80 border border-white/10">
                          {status.ball.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#092147]/80 border border-white/10">
                          {status.trail.name}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3.5 pt-2.5 border-t border-[#F5BA3B]/20 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-tabular text-[#B9D5F5]">
                        {status.ownedCount}/3 unlocked
                      </span>

                      {status.fullyEquipped ? (
                        <span className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B254E] border border-[#F5BA3B]/70 text-xs font-bold text-[#FFD866] whitespace-nowrap shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Pack Equipped
                        </span>
                      ) : status.fullyUnlocked ? (
                        <button
                          type="button"
                          onClick={() => handlePackAction(pack)}
                          className="pixar-btn-blue min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1A58BA] hover:bg-[#2369D6] border border-[#F5BA3B]/60 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Equip Pack
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handlePackAction(pack)}
                          className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            canAfford
                              ? 'pixar-btn-gold bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347]'
                              : 'bg-[#0B254E] border border-[#3B629E] text-[#8EB0DF]'
                          }`}
                        >
                          {!canAfford && <Lock className="w-3.5 h-3.5" />}
                          Unlock Pack · {status.remainingCost}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {items.map((item) => {
                const unlocked = isItemUnlocked(progress, item.id);
                const equipped = equippedId === item.id;
                const canAfford = availableTickets >= item.price;
                const isLegendary = item.tier === 'legendary';

                return (
                  <div
                    key={item.id}
                    className={`card-lift rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${
                      equipped
                        ? 'bg-[#154592] border-[#F5BA3B] shadow-lg'
                        : isLegendary
                          ? 'bg-[#11316E] border-[#F5BA3B]/60'
                          : 'bg-[#0C2D63] border-[#F5BA3B]/30'
                    }`}
                  >
                    <div>
                      <CosmeticPreviewArtwork item={item} />
                      <div className="mt-3 flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-display text-lg font-bold text-white leading-tight">
                            {item.name}
                          </h3>
                          {isLegendary && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5BA3B]/20 border border-[#F5BA3B]/60 text-[10px] font-bold uppercase tracking-wide text-[#FFE078]">
                              <Crown className="w-3 h-3" />
                              Legendary
                            </span>
                          )}
                        </div>
                        {!unlocked && (
                          <span className="inline-flex items-center gap-1 text-xs font-mono-tabular font-bold text-[#FFD866] shrink-0">
                            <TicketEmblemIcon className="w-4 h-4" />
                            {item.price}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#C6DFFB] leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-3.5 pt-2.5 border-t border-[#F5BA3B]/20 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        <span
                          className="w-4 h-4 rounded-full border border-white/40"
                          style={{ backgroundColor: item.primaryHex }}
                        />
                        <span
                          className="w-4 h-4 rounded-full border border-white/40"
                          style={{ backgroundColor: item.accentHex }}
                        />
                      </div>

                      {equipped ? (
                        <span className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B254E] border border-[#F5BA3B]/70 text-xs font-bold text-[#FFD866] whitespace-nowrap shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Equipped
                        </span>
                      ) : unlocked ? (
                        <button
                          type="button"
                          onClick={() => handleItemAction(item)}
                          className="pixar-btn-blue min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1A58BA] hover:bg-[#2369D6] border border-[#F5BA3B]/60 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Equip
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleItemAction(item)}
                          className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            canAfford
                              ? 'pixar-btn-gold bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347]'
                              : 'bg-[#0B254E] border border-[#3B629E] text-[#8EB0DF]'
                          }`}
                        >
                          {!canAfford && <Lock className="w-3.5 h-3.5" />}
                          Unlock · {item.price}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
