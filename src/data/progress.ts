import { DEFAULT_CHAPTERS } from './districts';
import { DEFAULT_STAGES } from './campaign';
import {
  DEFAULT_EQUIPPED_COSMETICS,
  DEFAULT_UNLOCKED_IDS,
  STARTING_BONUS_TICKETS,
  getEarnedTickets,
} from './store';
import type {
  CampaignState,
  ChapterId,
  PlayerProgress,
  StageDef,
  StageRecord,
  StarBreakdown,
} from './types';

export const PROGRESS_STORAGE_KEY = 'bellglass_beach_progress_v1';
export const CAMPAIGN_STORAGE_KEY = 'bellglass_beach_campaign_v1';

export function createDefaultProgress(): PlayerProgress {
  return {
    version: 1,
    profile: {
      mode: 'guest',
      displayName: 'Guest Player',
      handle: 'guest',
      linkedAt: null,
      lastSyncedAt: null,
    },
    records: {},
    settings: {
      graphics: 'standard',
      refreshRate: 'auto',
      timeOfDay: 'noon',
      screenShake: true,
      muted: false,
    },
    cosmetics: {
      bonusTickets: STARTING_BONUS_TICKETS,
      spentTickets: 0,
      unlockedIds: [...DEFAULT_UNLOCKED_IDS],
      equipped: { ...DEFAULT_EQUIPPED_COSMETICS },
    },
  };
}

export function createDefaultCampaign(): CampaignState {
  return {
    version: 1,
    chapters: DEFAULT_CHAPTERS.map((c) => ({
      ...c,
      palette: { ...c.palette },
    })),
    stages: DEFAULT_STAGES.map((s) => ({
      ...s,
      platforms: s.platforms.map((p) => ({ ...p })),
      pieces: s.pieces.map((p) => ({ ...p })),
    })),
  };
}

/**
 * 3-star scoring rule:
 *   Star 1: Clear every marked target off its platform.
 *   Star 2: Finish at or below par (shotsUsed <= par).
 *   Star 3: Beat par (shotsUsed < par).
 */
export function evaluateRunStars(params: {
  allCleared: boolean;
  shotsUsed: number;
  par: number;
}): StarBreakdown {
  if (!params.allCleared) {
    return {
      total: 0,
      cleared: false,
      metPar: false,
      beatPar: false,
      nextGoalLabel: 'Knock every target off its striped platform to clear',
    };
  }
  const metPar = params.shotsUsed <= params.par;
  const beatPar = params.shotsUsed < params.par;
  const total = 1 + (metPar ? 1 : 0) + (beatPar ? 1 : 0);

  let nextGoalLabel: string | null = null;
  if (!metPar) {
    nextGoalLabel = `Clear in ${params.par} ${params.par === 1 ? 'ball' : 'balls'} for 2 stars, or ${Math.max(1, params.par - 1)} to beat par`;
  } else if (!beatPar) {
    const goal = Math.max(1, params.par - 1);
    nextGoalLabel = `Beat par in ${goal} ${goal === 1 ? 'ball' : 'balls'} for all 3 stars`;
  }

  return {
    total,
    cleared: true,
    metPar,
    beatPar,
    nextGoalLabel,
  };
}

/**
 * Merge two stage records independently:
 * keep highest star total and lowest winning shot count per stage ID.
 */
export function mergeStageRecords(
  local: StageRecord | undefined,
  remote: StageRecord | undefined,
): StageRecord | undefined {
  if (!local) return remote ? { ...remote } : undefined;
  if (!remote) return { ...local };

  const cleared = local.cleared || remote.cleared;
  const stars = Math.max(local.stars, remote.stars);

  let bestShots: number | null = null;
  if (local.bestShots !== null && remote.bestShots !== null) {
    bestShots = Math.min(local.bestShots, remote.bestShots);
  } else {
    bestShots = local.bestShots ?? remote.bestShots;
  }

  return {
    stageId: local.stageId,
    cleared,
    stars,
    bestShots,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
}

export function mergeProgressSnapshots(
  local: PlayerProgress,
  incoming: PlayerProgress,
): PlayerProgress {
  const allStageIds = new Set([
    ...Object.keys(local.records),
    ...Object.keys(incoming.records),
  ]);
  const mergedRecords: Record<string, StageRecord> = {};
  for (const stageId of allStageIds) {
    const merged = mergeStageRecords(local.records[stageId], incoming.records[stageId]);
    if (merged) mergedRecords[stageId] = merged;
  }
  const now = Date.now();
  const localCos = local.cosmetics ?? createDefaultProgress().cosmetics;
  const incCos = incoming.cosmetics ?? createDefaultProgress().cosmetics;
  const unlockedIds = Array.from(
    new Set([...DEFAULT_UNLOCKED_IDS, ...localCos.unlockedIds, ...incCos.unlockedIds]),
  );

  return {
    version: Math.max(local.version, incoming.version),
    profile:
      local.profile.mode === 'linked'
        ? { ...local.profile, lastSyncedAt: now }
        : incoming.profile.mode === 'linked'
          ? { ...incoming.profile, lastSyncedAt: now }
          : { ...local.profile, lastSyncedAt: now },
    records: mergedRecords,
    settings: { ...local.settings },
    cosmetics: {
      bonusTickets: Math.max(localCos.bonusTickets, incCos.bonusTickets),
      spentTickets: Math.max(localCos.spentTickets, incCos.spentTickets),
      unlockedIds,
      equipped: { ...localCos.equipped },
    },
  };
}

export function recordStageClear(
  progress: PlayerProgress,
  stage: StageDef,
  shotsUsed: number,
): { progress: PlayerProgress; breakdown: StarBreakdown; ticketsEarned: number } {
  const breakdown = evaluateRunStars({
    allCleared: true,
    shotsUsed,
    par: stage.par,
  });

  const incomingRecord: StageRecord = {
    stageId: stage.id,
    cleared: true,
    stars: breakdown.total,
    bestShots: shotsUsed,
    updatedAt: Date.now(),
  };

  const merged = mergeStageRecords(progress.records[stage.id], incomingRecord)!;
  const nextRecords = {
    ...progress.records,
    [stage.id]: merged,
  };
  const ticketsEarned = Math.max(
    0,
    getEarnedTickets(nextRecords) - getEarnedTickets(progress.records),
  );

  return {
    breakdown,
    ticketsEarned,
    progress: {
      ...progress,
      records: nextRecords,
    },
  };
}

export function getOrderedStages(campaign: CampaignState): StageDef[] {
  const chapterOrder = new Map(campaign.chapters.map((c) => [c.id, c.order]));
  return [...campaign.stages].sort((a, b) => {
    const ca = chapterOrder.get(a.chapterId) ?? 99;
    const cb = chapterOrder.get(b.chapterId) ?? 99;
    if (ca !== cb) return ca - cb;
    return a.order - b.order;
  });
}

/**
 * Unlock the next card on a clear. Stage index 0 is always unlocked;
 * stage index i > 0 unlocks once stage index i - 1 is cleared.
 */
export function isStageUnlocked(
  stageId: string,
  orderedStages: StageDef[],
  records: Record<string, StageRecord>,
): boolean {
  const idx = orderedStages.findIndex((s) => s.id === stageId);
  if (idx <= 0) return true;
  if (records[stageId]?.cleared) return true;
  return Boolean(records[orderedStages[idx - 1].id]?.cleared);
}

export function getChapterProgress(
  chapterId: ChapterId,
  stages: StageDef[],
  records: Record<string, StageRecord>,
): { cleared: number; total: number; stars: number; maxStars: number } {
  const chapterStages = stages.filter((s) => s.chapterId === chapterId);
  let cleared = 0;
  let stars = 0;
  for (const s of chapterStages) {
    const rec = records[s.id];
    if (rec?.cleared) cleared++;
    stars += rec?.stars ?? 0;
  }
  return {
    cleared,
    total: chapterStages.length,
    stars,
    maxStars: chapterStages.length * 3,
  };
}

export function loadProgressFromStorage(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = createDefaultProgress();
    return {
      version: parsed.version ?? defaults.version,
      profile: { ...defaults.profile, ...(parsed.profile ?? {}) },
      records: parsed.records ?? {},
      settings: { ...defaults.settings, ...(parsed.settings ?? {}) },
      cosmetics: {
        bonusTickets: parsed.cosmetics?.bonusTickets ?? defaults.cosmetics.bonusTickets,
        spentTickets: parsed.cosmetics?.spentTickets ?? defaults.cosmetics.spentTickets,
        unlockedIds: Array.from(
          new Set([
            ...DEFAULT_UNLOCKED_IDS,
            ...(parsed.cosmetics?.unlockedIds ?? []),
          ]),
        ),
        equipped: {
          ...defaults.cosmetics.equipped,
          ...(parsed.cosmetics?.equipped ?? {}),
        },
      },
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgressToStorage(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota issues.
  }
}

export function loadCampaignFromStorage(): CampaignState {
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createDefaultCampaign();
    const parsed = JSON.parse(raw) as Partial<CampaignState>;
    if (!parsed.chapters?.length || !parsed.stages?.length) {
      return createDefaultCampaign();
    }
    return parsed as CampaignState;
  } catch {
    return createDefaultCampaign();
  }
}

export function saveCampaignToStorage(campaign: CampaignState): void {
  try {
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(campaign));
  } catch {
    // Ignore storage quota issues.
  }
}
