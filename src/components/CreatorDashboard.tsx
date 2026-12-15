import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { CampaignState, ChapterId, StackPieceDef, StageDef } from '../data/types';
import { createDefaultCampaign } from '../data/progress';
import { StagePreviewCard } from './StagePreviewCard';

interface CreatorDashboardProps {
  campaign: CampaignState;
  onUpdateCampaign: (next: CampaignState) => void;
  onPlayStage: (stageId: string) => void;
  onClose: () => void;
}

const ACCENT_SWATCHES = [
  '#F27E24',
  '#E03D31',
  '#1854B8',
  '#F5BA3B',
  '#1795A8',
  '#C97B36',
  '#3592FF',
  '#D65381',
];

export function CreatorDashboard({
  campaign,
  onUpdateCampaign,
  onPlayStage,
  onClose,
}: CreatorDashboardProps) {
  const orderedChapters = [...campaign.chapters].sort((a, b) => a.order - b.order);
  const [selectedChapterId, setSelectedChapterId] = useState<ChapterId>(
    orderedChapters[0].id,
  );

  const chapterStages = [...campaign.stages]
    .filter((s) => s.chapterId === selectedChapterId)
    .sort((a, b) => a.order - b.order);

  const [selectedStageId, setSelectedStageId] = useState<string>(
    chapterStages[0]?.id ?? campaign.stages[0].id,
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const activeChapter =
    orderedChapters.find((c) => c.id === selectedChapterId) ?? orderedChapters[0];
  const activeStage =
    chapterStages.find((s) => s.id === selectedStageId) ?? chapterStages[0];

  const notify = (msg: string) => {
    setSaveNotice(msg);
    window.setTimeout(() => setSaveNotice((prev) => (prev === msg ? null : prev)), 2600);
  };

  const handleToggleChapterPublish = () => {
    const nextChapters = campaign.chapters.map((c) =>
      c.id === activeChapter.id ? { ...c, published: !c.published } : c,
    );
    onUpdateCampaign({ ...campaign, chapters: nextChapters });
    notify(
      activeChapter.published
        ? `${activeChapter.name} moved to Draft.`
        : `${activeChapter.name} published to both Web & Android.`,
    );
  };

  const handleReorderStage = (stageId: string, direction: -1 | 1) => {
    const idx = chapterStages.findIndex((s) => s.id === stageId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= chapterStages.length) return;

    const reordered = [...chapterStages];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const orderMap = new Map(reordered.map((s, i) => [s.id, i]));
    const nextStages = campaign.stages.map((s) =>
      orderMap.has(s.id) ? { ...s, order: orderMap.get(s.id)! } : s,
    );
    onUpdateCampaign({ ...campaign, stages: nextStages });
    notify(`Updated stage order inside ${activeChapter.name}.`);
  };

  const patchActiveStage = (patch: Partial<StageDef>) => {
    if (!activeStage) return;
    const nextStages = campaign.stages.map((s) =>
      s.id === activeStage.id ? { ...s, ...patch } : s,
    );
    onUpdateCampaign({ ...campaign, stages: nextStages });
  };

  const handleAddTopCan = () => {
    if (!activeStage) return;
    const maxY = activeStage.pieces.reduce((m, p) => Math.max(m, p.y + p.h * 0.5), 0.65);
    const newCan: StackPieceDef = {
      id: `custom-${Date.now().toString(36)}`,
      kind: 'tin_can',
      x: 0,
      y: Number((maxY + 0.37).toFixed(4)),
      z: activeStage.platforms[0]?.z ?? -2.45,
      w: 0.54,
      h: 0.74,
      d: 0.54,
      isTarget: true,
      colorVariant: 'red',
    };
    patchActiveStage({ pieces: [...activeStage.pieces, newCan] });
    notify('Added bonus red tin can atop the stack.');
  };

  const handleRemoveLastPiece = () => {
    if (!activeStage || activeStage.pieces.length <= 1) return;
    patchActiveStage({ pieces: activeStage.pieces.slice(0, -1) });
    notify('Removed top-most piece from stack.');
  };

  const handleExportCampaign = () => {
    const blob = new Blob([JSON.stringify(campaign, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'BellglassCampaign.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported BellglassCampaign.json (Web & Unity Android).');
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultCampaign();
    onUpdateCampaign(fresh);
    setSelectedChapterId(fresh.chapters[0].id);
    setSelectedStageId(fresh.stages[0].id);
    notify('Restored all 24 default beach levels.');
  };

  return (
    <div
      className="animate-fade-up fixed inset-0 z-50 bg-[#0A2247] text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Creator Studio Level Database"
    >
      {/* Top Studio Bar */}
      <div className="border-b border-[#F5BA3B]/30 bg-[#0D2E63] px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Return
          </button>
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
              Creator Studio &amp; Level Database
            </h2>
            <div className="text-xs text-[#C6DFFB] flex items-center gap-2 mt-0.5">
              <span>24 Beach Stages</span>
              <span aria-hidden="true">·</span>
              <span>Stable IDs keep player records intact</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {saveNotice && (
            <span className="text-xs text-[#9EF0D6] mr-2 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {saveNotice}
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCampaign}
            className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#F8C846]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="pixar-btn-blue inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-[#D9EAFF] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
      </div>

      {/* Studio Body */}
      <div className="flex-1 overflow-y-auto cabinet-scroll px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Chapter Publisher & Stage Order */}
          <div className="lg:col-span-5 space-y-4">
            <div className="pixar-plaque rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-4">
              <label htmlFor="studio-chapter-select" className="block text-xs text-[#C6DFFB] mb-1.5">
                Beach Chapter
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="studio-chapter-select"
                  value={selectedChapterId}
                  onChange={(e) => {
                    const nextCh = e.target.value as ChapterId;
                    setSelectedChapterId(nextCh);
                    const first = campaign.stages
                      .filter((s) => s.chapterId === nextCh)
                      .sort((a, b) => a.order - b.order)[0];
                    if (first) setSelectedStageId(first.id);
                  }}
                  className="flex-1 rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#F5BA3B]"
                >
                  {orderedChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.rangeLabel} · {c.name} ({c.published ? 'Published' : 'Draft'})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleToggleChapterPublish}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    activeChapter.published
                      ? 'pixar-btn-blue bg-[#17585E] border border-[#4CD6C8]/60 text-[#A9F6ED]'
                      : 'pixar-btn-gold bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347]'
                  }`}
                >
                  {activeChapter.published ? 'Published' : 'Publish'}
                </button>
              </div>
            </div>

            <div className="pixar-plaque rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#C6DFFB] mb-1">
                <span>Level Order in {activeChapter.name}</span>
                <span>{chapterStages.length} stacks</span>
              </div>

              {chapterStages.map((stage, idx) => {
                const selected = stage.id === activeStage?.id;
                return (
                  <div
                    key={stage.id}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-[#174896] border-[#F5BA3B]'
                        : 'bg-[#0A2552] border-[#F5BA3B]/20 hover:border-[#F5BA3B]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedStageId(stage.id)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-white truncate">
                        {idx + 1}. {stage.title}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#A9CAEE] truncate">
                        {stage.id} · Par {stage.par} · {stage.maxShots} balls
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorderStage(stage.id, -1)}
                        aria-label={`Move ${stage.title} up`}
                        className="w-7 h-7 rounded-lg bg-[#0D2E63] hover:bg-[#194A99] disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === chapterStages.length - 1}
                        onClick={() => handleReorderStage(stage.id, 1)}
                        aria-label={`Move ${stage.title} down`}
                        className="w-7 h-7 rounded-lg bg-[#0D2E63] hover:bg-[#194A99] disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Live Stack Preview & Metadata Editor */}
          {activeStage && (
            <div className="pixar-plaque lg:col-span-7 rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono-tabular text-[#A9CAEE]">
                    Stable ID: {activeStage.id}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    {activeStage.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onPlayStage(activeStage.id)}
                  className="pixar-btn-gold inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Test in 3D
                </button>
              </div>

              <StagePreviewCard
                stage={activeStage}
                chapter={activeChapter}
                className="w-full h-44"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0A2552] border border-[#F5BA3B]/20 px-4 py-3">
                <div className="text-xs text-[#C6DFFB]">
                  Stack composition:{' '}
                  <strong className="font-mono-tabular text-white">
                    {activeStage.pieces.filter((p) => p.isTarget).length} targets ·{' '}
                    {activeStage.platforms.length}{' '}
                    {activeStage.platforms.length === 1 ? 'platform' : 'platforms'}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddTopCan}
                    className="pixar-btn-blue inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/40 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#F8C846]" />
                    Add Can
                  </button>
                  <button
                    type="button"
                    disabled={activeStage.pieces.length <= 1}
                    onClick={handleRemoveLastPiece}
                    className="pixar-btn-blue inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#164A9E] hover:bg-[#1E5BBF] disabled:opacity-40 border border-[#F5BA3B]/40 text-xs font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#FF9D8D]" />
                    Trim Top
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label htmlFor="stage-title-input" className="block text-xs text-[#C6DFFB] mb-1">
                    Level Title
                  </label>
                  <input
                    id="stage-title-input"
                    type="text"
                    value={activeStage.title}
                    onChange={(e) => patchActiveStage({ title: e.target.value })}
                    className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#F5BA3B]"
                  />
                </div>

                <div>
                  <label htmlFor="stage-par-input" className="block text-xs text-[#C6DFFB] mb-1">
                    Par Shots
                  </label>
                  <input
                    id="stage-par-input"
                    type="number"
                    min={2}
                    max={Math.max(2, activeStage.maxShots)}
                    value={activeStage.par}
                    onChange={(e) => {
                      const val = Math.max(
                        2,
                        Math.min(activeStage.maxShots, Number(e.target.value) || 2),
                      );
                      patchActiveStage({ par: val });
                    }}
                    className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-sm font-mono-tabular text-white focus:outline-none focus:border-[#F5BA3B]"
                  />
                </div>

                <div>
                  <label htmlFor="stage-shots-input" className="block text-xs text-[#C6DFFB] mb-1">
                    Ball Allowance
                  </label>
                  <input
                    id="stage-shots-input"
                    type="number"
                    min={activeStage.par}
                    max={24}
                    value={activeStage.maxShots}
                    onChange={(e) => {
                      const val = Math.max(
                        activeStage.par,
                        Math.min(24, Number(e.target.value) || 10),
                      );
                      patchActiveStage({ maxShots: val });
                    }}
                    className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-sm font-mono-tabular text-white focus:outline-none focus:border-[#F5BA3B]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stage-subtitle-input" className="block text-xs text-[#C6DFFB] mb-1">
                  Card Hint / Shot Idea
                </label>
                <input
                  id="stage-subtitle-input"
                  type="text"
                  value={activeStage.subtitle}
                  onChange={(e) => patchActiveStage({ subtitle: e.target.value })}
                  className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#F5BA3B]"
                />
              </div>

              <div>
                <div className="text-xs text-[#C6DFFB] mb-2">Gallery Card Trim</div>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set card trim color ${hex}`}
                      onClick={() => patchActiveStage({ cardAccent: hex })}
                      className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                        activeStage.cardAccent === hex
                          ? 'border-white scale-110'
                          : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
