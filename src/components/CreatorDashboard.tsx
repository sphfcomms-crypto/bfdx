import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CloudUpload,
  Download,
  LogIn,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CampaignState, ChapterDef, ChapterId, StageDef } from '../data/types';
import { createDefaultCampaign } from '../data/progress';
import {
  PIECE_PALETTE,
  addPieceToStage,
  createNewBeachChallenge,
  removePieceFromStage,
  toggleStagePlatformLayout,
} from '../data/stageBuilder';
import { StagePreviewCard } from './StagePreviewCard';

interface CreatorDashboardProps {
  campaign: CampaignState;
  cloudUser: User | null;
  onGoogleSignIn: () => Promise<void>;
  onPublishStage: (stage: StageDef) => Promise<void>;
  onPublishChapter: (chapter: ChapterDef) => Promise<void>;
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

const SINGLE_COLUMNS = [
  { label: 'Far L', x: -1.05 },
  { label: 'Left', x: -0.68 },
  { label: 'Center', x: 0 },
  { label: 'Right', x: 0.68 },
  { label: 'Far R', x: 1.05 },
];

const TWIN_COLUMNS = [
  { label: 'Left Out', x: -1.42 },
  { label: 'Left Mid', x: -1.15 },
  { label: 'Bridge', x: 0 },
  { label: 'Right Mid', x: 1.15 },
  { label: 'Right Out', x: 1.42 },
];

export function CreatorDashboard({
  campaign,
  cloudUser,
  onGoogleSignIn,
  onPublishStage,
  onPublishChapter,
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
  const [selectedPieceOption, setSelectedPieceOption] = useState<string>(PIECE_PALETTE[0].id);
  const [selectedColumnX, setSelectedColumnX] = useState<number>(0);
  const [publishing, setPublishing] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const activeChapter =
    orderedChapters.find((c) => c.id === selectedChapterId) ?? orderedChapters[0];
  const activeStage =
    chapterStages.find((s) => s.id === selectedStageId) ?? chapterStages[0];

  const isTwinLayout = (activeStage?.platforms.length ?? 1) > 1;
  const columnPresets = isTwinLayout ? TWIN_COLUMNS : SINGLE_COLUMNS;

  const notify = (msg: string) => {
    setPublishError(null);
    setSaveNotice(msg);
    window.setTimeout(() => setSaveNotice((prev) => (prev === msg ? null : prev)), 3200);
  };

  const handleToggleChapterPublish = async () => {
    const updatedChapter: ChapterDef = {
      ...activeChapter,
      published: !activeChapter.published,
    };
    const nextChapters = campaign.chapters.map((c) =>
      c.id === activeChapter.id ? updatedChapter : c,
    );
    onUpdateCampaign({ ...campaign, chapters: nextChapters });

    if (cloudUser) {
      setPublishing(true);
      try {
        await onPublishChapter(updatedChapter);
        notify(
          updatedChapter.published
            ? `${activeChapter.name} published to cloud for Web & Android.`
            : `${activeChapter.name} moved to Draft in cloud.`,
        );
      } catch (err) {
        setPublishError(err instanceof Error ? err.message : 'Cloud chapter publish failed.');
      } finally {
        setPublishing(false);
      }
    } else {
      notify(
        updatedChapter.published
          ? `${activeChapter.name} marked Published locally.`
          : `${activeChapter.name} moved to Draft locally.`,
      );
    }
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

  const handleCreateNewChallenge = () => {
    const nextOrder = chapterStages.reduce((m, s) => Math.max(m, s.order), -1) + 1;
    const created = createNewBeachChallenge(
      activeChapter.id,
      nextOrder,
      campaign.stages.length + 1,
    );
    onUpdateCampaign({
      ...campaign,
      stages: [...campaign.stages, created],
    });
    setSelectedStageId(created.id);
    setSelectedColumnX(created.platforms.length > 1 ? -1.15 : 0);
    notify(`Created "${created.title}" (${created.id}).`);
  };

  const patchActiveStage = (patch: Partial<StageDef>) => {
    if (!activeStage) return;
    const nextStages = campaign.stages.map((s) =>
      s.id === activeStage.id ? { ...s, ...patch } : s,
    );
    onUpdateCampaign({ ...campaign, stages: nextStages });
  };

  const handleAddSelectedPiece = () => {
    if (!activeStage) return;
    if (activeStage.pieces.length >= 48) {
      setPublishError('Stack is at the 48-piece limit for smooth 60 FPS physics.');
      return;
    }
    const updated = addPieceToStage(activeStage, selectedPieceOption, selectedColumnX);
    patchActiveStage({ pieces: updated.pieces });
    const spec = PIECE_PALETTE.find((o) => o.id === selectedPieceOption);
    notify(`Placed ${spec?.label ?? 'piece'} onto the stack.`);
  };

  const handleRemoveLastPiece = () => {
    if (!activeStage || activeStage.pieces.length <= 1) return;
    patchActiveStage({ pieces: activeStage.pieces.slice(0, -1) });
    notify('Removed top-most piece from stack.');
  };

  const handleRemoveSpecificPiece = (pieceId: string) => {
    if (!activeStage || activeStage.pieces.length <= 1) return;
    const updated = removePieceFromStage(activeStage, pieceId);
    patchActiveStage({ pieces: updated.pieces });
  };

  const handleSwitchLayout = (layout: 'single' | 'twin') => {
    if (!activeStage) return;
    const updated = toggleStagePlatformLayout(activeStage, layout);
    patchActiveStage({ platforms: updated.platforms, pieces: updated.pieces });
    setSelectedColumnX(layout === 'twin' ? -1.15 : 0);
    notify(
      layout === 'twin'
        ? 'Switched to Twin Striped Pedestals.'
        : 'Switched to Single Striped Platform.',
    );
  };

  const handlePublishActiveStage = async () => {
    if (!activeStage) return;
    if (!cloudUser) {
      setPublishing(true);
      setPublishError(null);
      try {
        await onGoogleSignIn();
      } catch (err) {
        setPublishError(err instanceof Error ? err.message : 'Sign-in cancelled.');
      } finally {
        setPublishing(false);
      }
      return;
    }
    setPublishing(true);
    setPublishError(null);
    try {
      await onPublishStage(activeStage);
      notify(`Published "${activeStage.title}" to the shared Cloud Level Database.`);
    } catch (err) {
      setPublishError(
        err instanceof Error
          ? err.message
          : 'Could not publish stage. Verify you authored this level or are signed in as admin.',
      );
    } finally {
      setPublishing(false);
    }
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
      <div className="border-b border-[#F5BA3B]/30 bg-[#0D2E63] px-3 sm:px-8 py-3 sm:py-4 safe-top-pad flex flex-wrap items-center justify-between gap-3 shrink-0">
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
              Creator Studio &amp; Level Database
            </h2>
            <div className="text-[11px] sm:text-xs text-[#C6DFFB] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span>{campaign.stages.length} Beach Stages</span>
              <span aria-hidden="true">·</span>
              <span>Stable IDs keep player records intact</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {saveNotice && (
            <span className="text-xs text-[#9EF0D6] mr-1 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {saveNotice}
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCampaign}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#F8C846]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="pixar-btn-blue flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/45 text-xs sm:text-sm font-semibold text-[#D9EAFF] whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
      </div>

      {/* Studio Body */}
      <div className="flex-1 overflow-y-auto cabinet-scroll px-3 sm:px-8 py-4 sm:py-6 safe-bottom-pad">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* Left Column: Chapter Publisher & Stage Order */}
          <div className="lg:col-span-5 space-y-4">
            <div className="pixar-plaque rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-4">
              <label htmlFor="studio-chapter-select" className="block text-xs text-[#C6DFFB] mb-1.5">
                Beach Chapter
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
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
                  className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#F5BA3B]"
                >
                  {orderedChapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.rangeLabel} · {c.name} ({c.published ? 'Published' : 'Draft'})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void handleToggleChapterPublish()}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    activeChapter.published
                      ? 'pixar-btn-blue bg-[#17585E] border border-[#4CD6C8]/60 text-[#A9F6ED]'
                      : 'pixar-btn-gold bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347]'
                  }`}
                >
                  {activeChapter.published ? 'Published' : 'Publish'}
                </button>
              </div>
            </div>

            <div className="pixar-plaque rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-[#C6DFFB]">
                  Level Order in {activeChapter.name} ({chapterStages.length})
                </div>
                <button
                  type="button"
                  onClick={handleCreateNewChallenge}
                  className="pixar-btn-gold min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  New Challenge
                </button>
              </div>

              <div className="space-y-2 max-h-[54vh] overflow-y-auto cabinet-scroll pr-0.5">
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

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleReorderStage(stage.id, -1)}
                          aria-label={`Move ${stage.title} up`}
                          className="w-9 h-9 rounded-lg bg-[#0D2E63] hover:bg-[#194A99] disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === chapterStages.length - 1}
                          onClick={() => handleReorderStage(stage.id, 1)}
                          aria-label={`Move ${stage.title} down`}
                          className="w-9 h-9 rounded-lg bg-[#0D2E63] hover:bg-[#194A99] disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Live Stack Preview, Piece Builder & Cloud Publisher */}
          {activeStage && (
            <div className="pixar-plaque lg:col-span-7 rounded-xl bg-[#0D2E63] border border-[#F5BA3B]/35 p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono-tabular text-[#A9CAEE] truncate">
                    Stable ID: {activeStage.id}
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                    {activeStage.title}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => void handlePublishActiveStage()}
                    className="pixar-btn-blue min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#164A9E] hover:bg-[#1E5BBF] border border-[#F5BA3B]/65 text-xs sm:text-sm font-bold text-[#FFD45E] cursor-pointer disabled:opacity-50"
                  >
                    {cloudUser ? (
                      <CloudUpload className="w-4 h-4" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    {publishing
                      ? 'Publishing...'
                      : cloudUser
                        ? 'Publish to Cloud'
                        : 'Sign in to Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayStage(activeStage.id)}
                    className="pixar-btn-gold min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Test in 3D
                  </button>
                </div>
              </div>

              {publishError && (
                <div className="rounded-xl bg-[#3D1624] border border-[#FF8E7B]/50 px-3.5 py-2.5 text-xs text-[#FFB3A7]">
                  {publishError}
                </div>
              )}

              <StagePreviewCard
                stage={activeStage}
                chapter={activeChapter}
                className="w-full h-44"
              />

              {/* Stack Builder Controls */}
              <div className="rounded-xl bg-[#0A2552] border border-[#F5BA3B]/25 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#C6DFFB]">
                    Stack:{' '}
                    <strong className="font-mono-tabular text-white">
                      {activeStage.pieces.filter((p) => p.isTarget).length} targets ·{' '}
                      {activeStage.pieces.length} pieces
                    </strong>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchLayout('single')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        !isTwinLayout
                          ? 'bg-[#F5BA3B] text-[#0B2347]'
                          : 'bg-[#0F3978] text-[#C6DFFB] hover:bg-[#164A9E]'
                      }`}
                    >
                      Single Deck
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchLayout('twin')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        isTwinLayout
                          ? 'bg-[#F5BA3B] text-[#0B2347]'
                          : 'bg-[#0F3978] text-[#C6DFFB] hover:bg-[#164A9E]'
                      }`}
                    >
                      Twin Pedestals
                    </button>
                  </div>
                </div>

                {/* Piece Palette */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {PIECE_PALETTE.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedPieceOption(opt.id)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedPieceOption === opt.id
                          ? 'bg-[#1D5BC4] border-[#F5BA3B] text-white'
                          : 'bg-[#0D2E63] border-[#F5BA3B]/20 text-[#C6DFFB] hover:border-[#F5BA3B]/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Column Selector + Add / Trim */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {columnPresets.map((col) => (
                      <button
                        key={col.label}
                        type="button"
                        onClick={() => setSelectedColumnX(col.x)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          Math.abs(selectedColumnX - col.x) < 0.05
                            ? 'bg-[#F5BA3B] text-[#0B2347]'
                            : 'bg-[#0F3978] text-[#C6DFFB] hover:bg-[#164A9E]'
                        }`}
                      >
                        {col.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddSelectedPiece}
                      className="pixar-btn-gold min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F5BA3B] hover:bg-[#FFCA54] text-[#0B2347] text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Piece
                    </button>
                    <button
                      type="button"
                      disabled={activeStage.pieces.length <= 1}
                      onClick={handleRemoveLastPiece}
                      className="pixar-btn-blue min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#164A9E] hover:bg-[#1E5BBF] disabled:opacity-40 border border-[#F5BA3B]/40 text-xs font-semibold text-white cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#FF9D8D]" />
                      Trim Top
                    </button>
                  </div>
                </div>

                {/* Quick Piece List */}
                <div className="flex flex-wrap gap-1.5 pt-1 max-h-20 overflow-y-auto cabinet-scroll">
                  {activeStage.pieces.map((pc, i) => (
                    <button
                      key={pc.id}
                      type="button"
                      disabled={activeStage.pieces.length <= 1}
                      onClick={() => handleRemoveSpecificPiece(pc.id)}
                      title="Click to remove piece"
                      aria-label={`Remove ${pc.kind.replace('_', ' ')} ${i + 1}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0F3978] hover:bg-[#4B1F30] disabled:opacity-50 border border-[#F5BA3B]/25 text-[11px] font-mono-tabular text-[#D9EAFF] cursor-pointer"
                    >
                      <span>{pc.kind.replace('_', ' ')}</span>
                      <span className="text-[#FF9D8D]">×</span>
                    </button>
                  ))}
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
                    maxLength={60}
                    value={activeStage.title}
                    onChange={(e) => patchActiveStage({ title: e.target.value })}
                    className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#F5BA3B]"
                  />
                </div>

                <div>
                  <label htmlFor="stage-par-input" className="block text-xs text-[#C6DFFB] mb-1">
                    Par Shots
                  </label>
                  <input
                    id="stage-par-input"
                    type="number"
                    min={1}
                    max={Math.max(1, activeStage.maxShots)}
                    value={activeStage.par}
                    onChange={(e) => {
                      const val = Math.max(
                        1,
                        Math.min(activeStage.maxShots, Number(e.target.value) || 2),
                      );
                      patchActiveStage({ par: val });
                    }}
                    className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-base sm:text-sm font-mono-tabular text-white focus:outline-none focus:border-[#F5BA3B]"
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
                    className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-base sm:text-sm font-mono-tabular text-white focus:outline-none focus:border-[#F5BA3B]"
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
                  maxLength={140}
                  value={activeStage.subtitle}
                  onChange={(e) => patchActiveStage({ subtitle: e.target.value })}
                  className="w-full rounded-xl bg-[#0A234D] border border-[#F5BA3B]/35 px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#F5BA3B]"
                />
              </div>

              <div>
                <div className="text-xs text-[#C6DFFB] mb-2">Gallery Card Trim</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set card trim color ${hex}`}
                      onClick={() => patchActiveStage({ cardAccent: hex })}
                      className={`w-9 h-9 rounded-lg border-2 cursor-pointer transition-transform ${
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
