import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CampaignState, PlayerProgress, StarBreakdown } from './data/types';
import {
  evaluateRunStars,
  getOrderedStages,
  loadCampaignFromStorage,
  loadProgressFromStorage,
  recordStageClear,
  saveCampaignToStorage,
  saveProgressToStorage,
} from './data/progress';
import {
  STYLE_PACKS,
  equipStoreItem,
  equipStylePack,
  getAvailableTickets,
  purchaseStoreItem,
  purchaseStylePack,
  resolveEquippedCosmetics,
} from './data/store';
import { soundEngine } from './audio/soundEngine';
import { BellglassStageController } from './game/BellglassStage';
import type { SimHudSnapshot } from './game/physics';
import { GameHud } from './components/GameHud';
import { TitleOverlay } from './components/TitleOverlay';
import { OutcomeModal } from './components/OutcomeModal';
import { PauseModal } from './components/PauseModal';
import { CabinetGallery } from './components/CabinetGallery';
import { AccountSyncModal } from './components/AccountSyncModal';
import { CreatorDashboard } from './components/CreatorDashboard';
import { ArcadeStoreModal } from './components/ArcadeStoreModal';

type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';
type OverlayPanel = 'none' | 'gallery' | 'store' | 'account' | 'creator';

export default function App() {
  const [campaign, setCampaign] = useState<CampaignState>(() => loadCampaignFromStorage());
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgressFromStorage());

  const orderedStages = useMemo(() => getOrderedStages(campaign), [campaign]);
  const [activeStageId, setActiveStageId] = useState<string>(() => orderedStages[0].id);

  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [mode, setMode] = useState<ScreenMode>(autostart ? 'playing' : 'title');
  const [overlay, setOverlay] = useState<OverlayPanel>('none');

  const activeStage = useMemo(
    () => orderedStages.find((s) => s.id === activeStageId) ?? orderedStages[0],
    [orderedStages, activeStageId],
  );
  const activeStageNumber = useMemo(
    () => Math.max(1, orderedStages.findIndex((s) => s.id === activeStage.id) + 1),
    [orderedStages, activeStage.id],
  );
  const activeChapter = useMemo(
    () =>
      campaign.chapters.find((c) => c.id === activeStage.chapterId) ?? campaign.chapters[0],
    [campaign.chapters, activeStage.chapterId],
  );

  const [hud, setHud] = useState<SimHudSnapshot>(() => ({
    stageId: activeStage.id,
    shotsLeft: activeStage.maxShots,
    shotsUsed: 0,
    maxShots: activeStage.maxShots,
    par: activeStage.par,
    targetsCleared: 0,
    targetsTotal: activeStage.pieces.filter((p) => p.isTarget).length,
    shotKnockdowns: 0,
    waitingToSettle: false,
    outcome: 'playing',
  }));

  const [comboBanner, setComboBanner] = useState<{ count: number; id: number } | null>(null);
  const comboTimerRef = useRef<number | null>(null);

  const [lastOutcome, setLastOutcome] = useState<{
    snapshot: SimHudSnapshot;
    breakdown: StarBreakdown;
    ticketsEarned: number;
  } | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<BellglassStageController | null>(null);

  const activeStageRef = useRef(activeStage);
  activeStageRef.current = activeStage;
  const campaignRef = useRef(campaign);
  campaignRef.current = campaign;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    soundEngine.setMuted(progress.settings.muted);
  }, [progress.settings.muted]);

  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  const handlePersistProgress = useCallback((next: PlayerProgress) => {
    setProgress(next);
    saveProgressToStorage(next);
  }, []);

  const handlePersistCampaign = useCallback((next: CampaignState) => {
    setCampaign(next);
    saveCampaignToStorage(next);
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<PlayerProgress['settings']>) => {
      const next: PlayerProgress = {
        ...progressRef.current,
        settings: { ...progressRef.current.settings, ...patch },
      };
      handlePersistProgress(next);
      controllerRef.current?.applyGraphicsSettings({
        graphics: next.settings.graphics,
        refreshRate: next.settings.refreshRate ?? 'auto',
        timeOfDay: next.settings.timeOfDay,
        screenShake: next.settings.screenShake,
      });
    },
    [handlePersistProgress],
  );

  const handlePurchaseStoreItem = useCallback(
    (itemId: string) => {
      const res = purchaseStoreItem(progressRef.current, itemId);
      if (res.ok) {
        handlePersistProgress(res.progress);
      }
    },
    [handlePersistProgress],
  );

  const handleEquipStoreItem = useCallback(
    (itemId: string) => {
      const res = equipStoreItem(progressRef.current, itemId);
      if (res.ok) {
        handlePersistProgress(res.progress);
      }
    },
    [handlePersistProgress],
  );

  const handlePurchaseStylePack = useCallback(
    (packId: string) => {
      const res = purchaseStylePack(progressRef.current, packId);
      if (res.ok) {
        handlePersistProgress(res.progress);
      }
    },
    [handlePersistProgress],
  );

  const handleEquipStylePack = useCallback(
    (packId: string) => {
      const res = equipStylePack(progressRef.current, packId);
      if (res.ok) {
        handlePersistProgress(res.progress);
      }
    },
    [handlePersistProgress],
  );

  // Mount Three.js beach carnival stage ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialChapter =
      campaignRef.current.chapters.find((c) => c.id === activeStageRef.current.chapterId) ??
      campaignRef.current.chapters[0];

    const controller = new BellglassStageController(
      mount,
      activeStageRef.current,
      initialChapter,
      {
        graphics: progressRef.current.settings.graphics,
        refreshRate: progressRef.current.settings.refreshRate ?? 'auto',
        timeOfDay: progressRef.current.settings.timeOfDay,
        screenShake: progressRef.current.settings.screenShake,
      },
      {
        onHudUpdate: (snap) => setHud(snap),
        onTargetCombo: (combo) => {
          if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
          setComboBanner({ count: combo, id: Date.now() });
          comboTimerRef.current = window.setTimeout(() => {
            setComboBanner(null);
          }, 1350);
        },
        onFirstInteract: () => {
          if (modeRef.current === 'title') {
            setMode('playing');
          }
        },
        onOutcome: (snap) => {
          const st = activeStageRef.current;
          const prevProg = progressRef.current;

          if (snap.outcome === 'won') {
            const {
              progress: updated,
              breakdown,
              ticketsEarned,
            } = recordStageClear(prevProg, st, snap.shotsUsed);
            handlePersistProgress(updated);
            setLastOutcome({ snapshot: snap, breakdown, ticketsEarned });
          } else {
            const breakdown = evaluateRunStars({
              allCleared: false,
              shotsUsed: snap.shotsUsed,
              par: st.par,
            });
            setLastOutcome({ snapshot: snap, breakdown, ticketsEarned: 0 });
          }
          setMode('gameover');
        },
      },
      progressRef.current.cosmetics.equipped,
    );

    controllerRef.current = controller;
    return () => {
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
      controller.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controllerRef.current?.applyCosmetics(progress.cosmetics.equipped);
  }, [progress.cosmetics.equipped]);

  useEffect(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const isPaused = mode === 'paused' || overlay !== 'none';
    ctrl.setPaused(isPaused);
    ctrl.setInteractive(mode === 'playing' && overlay === 'none');
  }, [mode, overlay]);

  const loadAndPlayStage = useCallback(
    (stageId: string) => {
      const target = orderedStages.find((s) => s.id === stageId) ?? orderedStages[0];
      const ch =
        campaign.chapters.find((c) => c.id === target.chapterId) ?? campaign.chapters[0];
      if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
      setComboBanner(null);
      setActiveStageId(target.id);
      setLastOutcome(null);
      setOverlay('none');
      setMode('playing');
      controllerRef.current?.loadStage(target, ch);
    },
    [orderedStages, campaign.chapters],
  );

  const handleStartFromTitle = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setOverlay('none');
    setMode('playing');
  }, []);

  const handleResetStage = useCallback(() => {
    if (comboTimerRef.current) window.clearTimeout(comboTimerRef.current);
    setComboBanner(null);
    setLastOutcome(null);
    setOverlay('none');
    setMode('playing');
    controllerRef.current?.loadStage(activeStage, activeChapter);
  }, [activeStage, activeChapter]);

  const currentStageIndex = orderedStages.findIndex((s) => s.id === activeStage.id);
  const nextStage =
    currentStageIndex >= 0 && currentStageIndex + 1 < orderedStages.length
      ? orderedStages[currentStageIndex + 1]
      : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (mode === 'title' && overlay === 'none' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleStartFromTitle();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (overlay !== 'none') {
          setOverlay('none');
        } else if (mode === 'playing') {
          setMode('paused');
        } else if (mode === 'paused') {
          setMode('playing');
        }
        return;
      }

      if (overlay !== 'none') return;

      if (e.key === 'p' || e.key === 'P') {
        if (mode === 'playing') setMode('paused');
        else if (mode === 'paused') setMode('playing');
      } else if (e.key === 'r' || e.key === 'R') {
        if (mode === 'playing' || mode === 'gameover' || mode === 'paused') {
          handleResetStage();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        handleUpdateSettings({ muted: !progressRef.current.settings.muted });
      } else if (e.key === 'g' || e.key === 'G') {
        setOverlay('gallery');
      } else if (e.key === 'b' || e.key === 'B') {
        setOverlay('store');
      } else if (mode === 'gameover' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        if (lastOutcome?.snapshot.outcome === 'won' && nextStage) {
          loadAndPlayStage(nextStage.id);
        } else {
          handleResetStage();
        }
      } else if (mode === 'playing') {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          controllerRef.current?.nudgeAim(-0.22, 0);
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          controllerRef.current?.nudgeAim(0.22, 0);
        } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          controllerRef.current?.nudgeAim(0, 0.2);
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          controllerRef.current?.nudgeAim(0, -0.2);
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          controllerRef.current?.fireCurrentAim();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    overlay,
    lastOutcome,
    nextStage,
    loadAndPlayStage,
    handleStartFromTitle,
    handleResetStage,
    handleUpdateSettings,
  ]);

  const totalStars = useMemo(
    () => campaign.stages.reduce((sum, s) => sum + (progress.records[s.id]?.stars ?? 0), 0),
    [campaign.stages, progress.records],
  );
  const maxStars = campaign.stages.length * 3;
  const ticketsAvailable = useMemo(() => getAvailableTickets(progress), [progress]);
  const resolvedCosmetics = useMemo(
    () => resolveEquippedCosmetics(progress.cosmetics.equipped),
    [progress.cosmetics.equipped],
  );
  const activeStyleLabel = useMemo(() => {
    const eq = progress.cosmetics.equipped;
    const matchedPack = STYLE_PACKS.find(
      (p) => p.cannonId === eq.cannon && p.ballId === eq.ball && p.trailId === eq.trail,
    );
    return matchedPack ? matchedPack.name : `${resolvedCosmetics.cannon.name} Custom`;
  }, [progress.cosmetics.equipped, resolvedCosmetics.cannon.name]);

  return (
    <main className="relative w-full h-full overflow-hidden select-none bg-[#3BA8E8]">
      <div
        ref={canvasMountRef}
        data-testid="bellglass-canvas"
        className="fixed inset-0 w-full h-full"
      />

      {mode === 'title' && overlay === 'none' && (
        <TitleOverlay
          stageTitle={activeStage.title}
          stageNumber={activeStageNumber}
          totalStars={totalStars}
          maxStars={maxStars}
          ticketsAvailable={ticketsAvailable}
          activeStyleLabel={activeStyleLabel}
          onStart={handleStartFromTitle}
          onOpenGallery={() => setOverlay('gallery')}
          onOpenStore={() => setOverlay('store')}
          onOpenCreator={() => setOverlay('creator')}
        />
      )}

      {mode === 'playing' && overlay === 'none' && (
        <GameHud
          stage={activeStage}
          stageNumber={activeStageNumber}
          snapshot={hud}
          comboBanner={comboBanner}
          equippedBallPrimary={resolvedCosmetics.ball.primaryHex}
          equippedBallAccent={resolvedCosmetics.ball.accentHex}
          onReset={handleResetStage}
          onOpenStore={() => setOverlay('store')}
          onOpenGallery={() => setOverlay('gallery')}
          onOpenSettings={() => setMode('paused')}
        />
      )}

      {mode === 'paused' && overlay === 'none' && (
        <PauseModal
          settings={progress.settings}
          profileName={progress.profile.displayName}
          profileMode={progress.profile.mode}
          onResume={() => setMode('playing')}
          onRestart={handleResetStage}
          onOpenGallery={() => setOverlay('gallery')}
          onOpenStore={() => setOverlay('store')}
          onOpenAccount={() => setOverlay('account')}
          onOpenCreator={() => setOverlay('creator')}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {mode === 'gameover' && lastOutcome && overlay === 'none' && (
        <OutcomeModal
          stage={activeStage}
          snapshot={lastOutcome.snapshot}
          breakdown={lastOutcome.breakdown}
          record={progress.records[activeStage.id]}
          ticketsEarned={lastOutcome.ticketsEarned}
          ticketsTotal={ticketsAvailable}
          hasNextStage={Boolean(nextStage)}
          onReplay={handleResetStage}
          onNextStage={() => nextStage && loadAndPlayStage(nextStage.id)}
          onOpenGallery={() => setOverlay('gallery')}
          onOpenStore={() => setOverlay('store')}
        />
      )}

      {overlay === 'gallery' && (
        <CabinetGallery
          campaign={campaign}
          progress={progress}
          activeStageId={activeStage.id}
          onSelectStage={loadAndPlayStage}
          onClose={() => setOverlay('none')}
          onOpenStore={() => setOverlay('store')}
          onOpenAccount={() => setOverlay('account')}
          onOpenCreator={() => setOverlay('creator')}
        />
      )}

      {overlay === 'store' && (
        <ArcadeStoreModal
          progress={progress}
          onPurchase={handlePurchaseStoreItem}
          onEquip={handleEquipStoreItem}
          onPurchasePack={handlePurchaseStylePack}
          onEquipPack={handleEquipStylePack}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'account' && (
        <AccountSyncModal
          progress={progress}
          totalStages={campaign.stages.length}
          onUpdateProgress={handlePersistProgress}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'creator' && (
        <CreatorDashboard
          campaign={campaign}
          onUpdateCampaign={handlePersistCampaign}
          onPlayStage={loadAndPlayStage}
          onClose={() => setOverlay('none')}
        />
      )}
    </main>
  );
}
