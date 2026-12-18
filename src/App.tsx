import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import {
  loadPublishedCampaignFromCloud,
  publishChapterToCloud,
  publishStageToCloud,
  pushProgressToCloud,
  signInWithGoogle,
  signOutCloud,
  syncProgressWithCloud,
} from './services/cloudSync';
import type { CampaignState, ChapterDef, PlayerProgress, StageDef, StarBreakdown } from './data/types';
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
import { VisionControllerDock } from './components/VisionControllerDock';
import {
  MediaPipeVisionController,
  type VisionRuntimeSnapshot,
} from './vision/mediapipeController';
import type {
  VisionActionEvent,
  VisionControlMode,
  VisionDecision,
} from './vision/visionDecisionEngine';
import type { MindSensitivityProfile } from './vision/kalmanGazeTracker';

type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';
type OverlayPanel = 'none' | 'gallery' | 'store' | 'account' | 'creator';

export default function App() {
  const [campaign, setCampaign] = useState<CampaignState>(() => loadCampaignFromStorage());
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgressFromStorage());

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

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
  const [aimInCancelZone, setAimInCancelZone] = useState(false);

  // MediaPipe Tasks Vision Controller state (Mind Sync + Hand + Face Expressions + Body Pose)
  const [visionEnabled, setVisionEnabled] = useState(false);
  const [visionSnapshot, setVisionSnapshot] = useState<VisionRuntimeSnapshot>({
    status: 'idle',
    mode: 'mind',
    mindProfile: 'pro',
    delegate: 'GPU',
    fps: 0,
    inferenceMs: 0,
    errorMessage: null,
    decision: null,
  });
  const [visionToast, setVisionToast] = useState<{ label: string; id: number } | null>(null);
  const visionControllerRef = useRef<MediaPipeVisionController | null>(null);
  const visionToastTimerRef = useRef<number | null>(null);

  const [lastOutcome, setLastOutcome] = useState<{
    snapshot: SimHudSnapshot;
    breakdown: StarBreakdown;
    ticketsEarned: number;
  } | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<BellglassStageController | null>(null);
  const cloudPushTimerRef = useRef<number | null>(null);

  const activeStageRef = useRef(activeStage);
  activeStageRef.current = activeStage;
  const campaignRef = useRef(campaign);
  campaignRef.current = campaign;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const lastOutcomeRef = useRef(lastOutcome);
  lastOutcomeRef.current = lastOutcome;
  const cloudUserRef = useRef(cloudUser);
  cloudUserRef.current = cloudUser;

  useEffect(() => {
    soundEngine.setMuted(progress.settings.muted);
  }, [progress.settings.muted]);

  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  const scheduleCloudPush = useCallback((next: PlayerProgress) => {
    const user = cloudUserRef.current;
    if (!user) return;
    if (cloudPushTimerRef.current) {
      window.clearTimeout(cloudPushTimerRef.current);
    }
    cloudPushTimerRef.current = window.setTimeout(() => {
      void pushProgressToCloud(user, next).catch((err) => {
        console.error('Deferred cloud sync failed:', err);
      });
    }, 1100);
  }, []);

  const handlePersistProgress = useCallback(
    (next: PlayerProgress) => {
      setProgress(next);
      saveProgressToStorage(next);
      scheduleCloudPush(next);
    },
    [scheduleCloudPush],
  );

  const handlePersistCampaign = useCallback((next: CampaignState) => {
    setCampaign(next);
    saveCampaignToStorage(next);
  }, []);

  // Auth readiness gate + cloud progress merge on sign-in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (user) {
        setCloudSyncing(true);
        setCloudError(null);
        void syncProgressWithCloud(user, progressRef.current)
          .then((merged) => {
            setProgress(merged);
            saveProgressToStorage(merged);
          })
          .catch((err) => {
            setCloudError(
              err instanceof Error ? err.message : 'Unable to sync cloud progress right now.',
            );
          })
          .finally(() => {
            setCloudSyncing(false);
          });
      }
    });
    return () => {
      unsub();
      if (cloudPushTimerRef.current) {
        window.clearTimeout(cloudPushTimerRef.current);
      }
    };
  }, []);

  // Load published levels from shared Firestore Level Database once on boot
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    void loadPublishedCampaignFromCloud(campaignRef.current)
      .then(({ campaign: merged, cloudStageCount }) => {
        if (!active || cloudStageCount === 0) return;
        setCampaign(merged);
        saveCampaignToStorage(merged);
      })
      .catch((err) => {
        console.error('Could not load cloud level catalog:', err);
      });
    return () => {
      active = false;
    };
  }, [authReady]);

  const handleGoogleSignIn = useCallback(async () => {
    setCloudSyncing(true);
    setCloudError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setCloudSyncing(true);
    setCloudError(null);
    try {
      await signOutCloud();
      const downgraded: PlayerProgress = {
        ...progressRef.current,
        profile: {
          ...progressRef.current.profile,
          mode: 'guest',
        },
      };
      setProgress(downgraded);
      saveProgressToStorage(downgraded);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  const handleSyncCloudNow = useCallback(async () => {
    const user = cloudUserRef.current;
    if (!user) return;
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const merged = await syncProgressWithCloud(user, progressRef.current);
      setProgress(merged);
      saveProgressToStorage(merged);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  const handlePublishStageToCloud = useCallback(async (stage: StageDef) => {
    const user = cloudUserRef.current;
    if (!user) {
      throw new Error('Sign in with Google to publish beach challenges to the cloud database.');
    }
    const sanitized = await publishStageToCloud(user, stage, true);
    const nextStages = campaignRef.current.stages.map((s) =>
      s.id === stage.id ? sanitized : s,
    );
    const updatedCampaign = { ...campaignRef.current, stages: nextStages };
    setCampaign(updatedCampaign);
    saveCampaignToStorage(updatedCampaign);
  }, []);

  const handlePublishChapterToCloud = useCallback(async (chapter: ChapterDef) => {
    const user = cloudUserRef.current;
    if (!user) return;
    await publishChapterToCloud(user, chapter);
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
        onCancelZoneChange: (active) => setAimInCancelZone(active),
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

  const flashVisionToast = useCallback((label: string) => {
    if (visionToastTimerRef.current) {
      window.clearTimeout(visionToastTimerRef.current);
    }
    setVisionToast({ label, id: Date.now() });
    visionToastTimerRef.current = window.setTimeout(() => {
      setVisionToast(null);
    }, 900);
  }, []);

  const executeVisionAction = useCallback(
    (action: VisionActionEvent) => {
      if (overlayRef.current !== 'none') return;
      flashVisionToast(action.label);

      if (action.type === 'fire') {
        if (modeRef.current === 'title') {
          handleStartFromTitle();
        } else if (modeRef.current === 'playing') {
          controllerRef.current?.fireVisionAim();
        }
      } else if (action.type === 'reset') {
        if (modeRef.current === 'playing' || modeRef.current === 'gameover') {
          handleResetStage();
        }
      } else if (action.type === 'next') {
        if (modeRef.current === 'title') {
          handleStartFromTitle();
        } else if (modeRef.current === 'gameover') {
          if (lastOutcomeRef.current?.snapshot.outcome === 'won' && nextStage) {
            loadAndPlayStage(nextStage.id);
          } else {
            handleResetStage();
          }
        }
      } else if (action.type === 'pause') {
        if (modeRef.current === 'playing') {
          setMode('paused');
        } else if (modeRef.current === 'paused') {
          setMode('playing');
        }
      }
    },
    [flashVisionToast, handleStartFromTitle, handleResetStage, loadAndPlayStage, nextStage],
  );

  const executeVisionActionRef = useRef(executeVisionAction);
  executeVisionActionRef.current = executeVisionAction;

  const handleVisionDecision = useCallback((decision: VisionDecision) => {
    const activePlay = overlayRef.current === 'none' && modeRef.current === 'playing';
    if (activePlay && decision.hasAim) {
      controllerRef.current?.setVisionAim(decision.aimNormX, decision.aimNormY);
    }
    if (activePlay && decision.cognitive) {
      controllerRef.current?.setMindHighlightPiece(
        decision.cognitive.lockedTargetId,
        decision.cognitive.readiness,
      );
    } else {
      controllerRef.current?.setMindHighlightPiece(null, 0);
    }
    if (decision.action) {
      executeVisionActionRef.current(decision.action);
    }
  }, []);

  const ensureVisionController = useCallback((): MediaPipeVisionController => {
    if (!visionControllerRef.current) {
      visionControllerRef.current = new MediaPipeVisionController({
        onStatusChange: (snap) => setVisionSnapshot(snap),
        onDecision: handleVisionDecision,
        getGameContext: () => {
          const tactical = controllerRef.current?.getTacticalSnapshot();
          if (!tactical) return null;
          return {
            screenMode: modeRef.current,
            outcomeWon: lastOutcomeRef.current?.snapshot.outcome === 'won',
            boardSettling: tactical.boardSettling,
            targetsRemaining: tactical.targetsRemaining,
            shotsLeft: tactical.shotsLeft,
            tacticalTargets: tactical.tacticalTargets,
          };
        },
      });
    }
    return visionControllerRef.current;
  }, [handleVisionDecision]);

  const visionModeRef = useRef<VisionControlMode>('mind');
  visionModeRef.current = visionSnapshot.mode;

  const handleToggleVision = useCallback(() => {
    setVisionEnabled((prev) => {
      const next = !prev;
      const vc = ensureVisionController();
      if (next) {
        void vc.start(visionModeRef.current);
      } else {
        vc.stop();
        controllerRef.current?.setMindHighlightPiece(null, 0);
      }
      return next;
    });
  }, [ensureVisionController]);

  const handleStartVisionPlay = useCallback(() => {
    handleStartFromTitle();
    setVisionEnabled(true);
    const vc = ensureVisionController();
    void vc.start(visionModeRef.current);
  }, [ensureVisionController, handleStartFromTitle]);

  const handleDisableVision = useCallback(() => {
    setVisionEnabled(false);
    visionControllerRef.current?.stop();
    controllerRef.current?.setMindHighlightPiece(null, 0);
  }, []);

  const handleChangeVisionMode = useCallback(
    (nextMode: VisionControlMode) => {
      const vc = ensureVisionController();
      if (nextMode !== 'mind') {
        controllerRef.current?.setMindHighlightPiece(null, 0);
      }
      void vc.setMode(nextMode);
    },
    [ensureVisionController],
  );

  const handleChangeMindProfile = useCallback(
    (profile: MindSensitivityProfile) => {
      const vc = ensureVisionController();
      vc.setMindProfile(profile);
      flashVisionToast(`Mind Speed · ${profile.toUpperCase()}`);
    },
    [ensureVisionController, flashVisionToast],
  );

  const handleRecenterMind = useCallback(() => {
    visionControllerRef.current?.recenterMindGaze();
    flashVisionToast('Gaze Centered');
  }, [flashVisionToast]);

  const handleRetryVisionCamera = useCallback(() => {
    const vc = ensureVisionController();
    void vc.start(visionModeRef.current);
  }, [ensureVisionController]);

  const handleAttachVisionElements = useCallback(
    (video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null) => {
      visionControllerRef.current?.attachElements(video, canvas);
    },
    [],
  );

  const handleSimulatedVisionAction = useCallback(
    (action: VisionActionEvent, aim?: { x: number; y: number }) => {
      if (modeRef.current === 'playing' && action.type === 'fire') {
        if (aim) {
          controllerRef.current?.setVisionAim(aim.x, aim.y);
        } else {
          // Tactical human-thinking weak-point selection when firing via Mind Sync
          const tactical = controllerRef.current?.getTacticalSnapshot();
          if (tactical && tactical.tacticalTargets.length > 0) {
            const best = [...tactical.tacticalTargets].sort((a, b) => b.leverage - a.leverage)[0];
            controllerRef.current?.setVisionAim(best.normX, best.normY);
            executeVisionActionRef.current({
              ...action,
              label: `${action.label} · ${best.zoneLabel}`,
            });
            return;
          }
        }
      }
      executeVisionActionRef.current(action);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (visionToastTimerRef.current) {
        window.clearTimeout(visionToastTimerRef.current);
      }
      visionControllerRef.current?.dispose();
      visionControllerRef.current = null;
    };
  }, []);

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
      } else if (e.key === 'v' || e.key === 'V') {
        handleToggleVision();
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
    handleToggleVision,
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
          onStartVision={handleStartVisionPlay}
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
          aimInCancelZone={aimInCancelZone}
          visionEnabled={visionEnabled}
          equippedBallPrimary={resolvedCosmetics.ball.primaryHex}
          equippedBallAccent={resolvedCosmetics.ball.accentHex}
          onReset={handleResetStage}
          onToggleVision={handleToggleVision}
          onOpenStore={() => setOverlay('store')}
          onOpenGallery={() => setOverlay('gallery')}
          onOpenSettings={() => setMode('paused')}
        />
      )}

      <VisionControllerDock
        enabled={visionEnabled && overlay === 'none'}
        snapshot={visionSnapshot}
        lastActionToast={visionToast}
        onAttachElements={handleAttachVisionElements}
        onChangeMode={handleChangeVisionMode}
        onChangeMindProfile={handleChangeMindProfile}
        onRecenterMind={handleRecenterMind}
        onDisable={handleDisableVision}
        onRetryCamera={handleRetryVisionCamera}
        onSimulatedAction={handleSimulatedVisionAction}
      />

      {mode === 'paused' && overlay === 'none' && (
        <PauseModal
          settings={progress.settings}
          profileName={progress.profile.displayName}
          profileMode={cloudUser ? 'linked' : progress.profile.mode}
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
          cloudUser={cloudUser}
          cloudSyncing={cloudSyncing}
          cloudError={cloudError}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onSyncNow={handleSyncCloudNow}
          onUpdateProgress={handlePersistProgress}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'creator' && (
        <CreatorDashboard
          campaign={campaign}
          cloudUser={cloudUser}
          onGoogleSignIn={handleGoogleSignIn}
          onPublishStage={handlePublishStageToCloud}
          onPublishChapter={handlePublishChapterToCloud}
          onUpdateCampaign={handlePersistCampaign}
          onPlayStage={loadAndPlayStage}
          onClose={() => setOverlay('none')}
        />
      )}
    </main>
  );
}
