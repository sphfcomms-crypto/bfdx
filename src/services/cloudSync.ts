import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  createDefaultProgress,
  mergeProgressSnapshots,
} from '../data/progress';
import { DEFAULT_UNLOCKED_IDS } from '../data/store';
import type {
  CampaignState,
  ChapterDef,
  ChapterId,
  PlayerProgress,
  StageDef,
  StageRecord,
} from '../data/types';

const VALID_CHAPTER_IDS: ReadonlySet<ChapterId> = new Set([
  'opening-shores',
  'wooden-stands',
  'bunting-arches',
  'twin-pedestals',
]);

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function sanitizeHandle(raw: string, fallback = 'player'): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 32);
  return cleaned.length > 0 && ID_PATTERN.test(cleaned) ? cleaned : fallback;
}

export function sanitizeDisplayName(raw: string, fallback = 'Beach Player'): string {
  const cleaned = raw.trim().slice(0, 48);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeStageId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned.length > 0 && ID_PATTERN.test(cleaned)
    ? cleaned
    : `lvl-custom-${Date.now().toString(36)}`;
}

function sanitizeRecordsMap(records: Record<string, StageRecord>): Record<string, StageRecord> {
  const entries = Object.entries(records).slice(0, 120);
  const clean: Record<string, StageRecord> = {};
  for (const [key, rec] of entries) {
    if (!ID_PATTERN.test(key) || key.length > 64 || !rec) continue;
    clean[key] = {
      stageId: key,
      cleared: Boolean(rec.cleared),
      stars: Math.max(0, Math.min(3, Math.round(Number(rec.stars) || 0))),
      bestShots:
        typeof rec.bestShots === 'number' && Number.isFinite(rec.bestShots)
          ? Math.max(1, Math.min(24, Math.round(rec.bestShots)))
          : null,
      updatedAt:
        typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
          ? Math.round(rec.updatedAt)
          : Date.now(),
    };
  }
  return clean;
}

function buildUserDocPayload(uid: string, progress: PlayerProgress) {
  const defaults = createDefaultProgress();
  const graphics = ['light', 'standard', 'high', 'ultra'].includes(progress.settings.graphics)
    ? progress.settings.graphics
    : defaults.settings.graphics;
  const refreshRate = ['auto', '120', '60'].includes(progress.settings.refreshRate)
    ? progress.settings.refreshRate
    : defaults.settings.refreshRate;
  const timeOfDay = ['morning', 'noon', 'golden', 'sunset'].includes(progress.settings.timeOfDay)
    ? progress.settings.timeOfDay
    : defaults.settings.timeOfDay;

  const unlockedIds = Array.from(
    new Set([...DEFAULT_UNLOCKED_IDS, ...(progress.cosmetics?.unlockedIds ?? [])]),
  )
    .filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)
    .slice(0, 64);

  return {
    version: Math.max(1, Math.min(10, Math.round(progress.version || 1))),
    displayName: sanitizeDisplayName(progress.profile.displayName, 'Beach Player'),
    handle: sanitizeHandle(progress.profile.handle, `player_${uid.slice(0, 6)}`),
    records: sanitizeRecordsMap(progress.records),
    settings: {
      graphics,
      refreshRate,
      timeOfDay,
      screenShake: Boolean(progress.settings.screenShake),
      muted: Boolean(progress.settings.muted),
    },
    cosmetics: {
      bonusTickets: Math.max(0, Math.min(50000, Math.round(progress.cosmetics?.bonusTickets ?? 0))),
      spentTickets: Math.max(0, Math.min(50000, Math.round(progress.cosmetics?.spentTickets ?? 0))),
      unlockedIds: unlockedIds.length > 0 ? unlockedIds : [...DEFAULT_UNLOCKED_IDS],
      equipped: {
        cannon: String(progress.cosmetics?.equipped?.cannon || defaults.cosmetics.equipped.cannon).slice(0, 64),
        ball: String(progress.cosmetics?.equipped?.ball || defaults.cosmetics.equipped.ball).slice(0, 64),
        trail: String(progress.cosmetics?.equipped?.trail || defaults.cosmetics.equipped.trail).slice(0, 64),
      },
    },
  };
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

/**
 * Fetches cloud progress for a signed-in user, merges with local offline clears
 * (preserving highest stars and lowest shot count per stable level ID),
 * and persists the merged snapshot back to Firestore.
 */
export async function syncProgressWithCloud(
  user: User,
  localProgress: PlayerProgress,
): Promise<PlayerProgress> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const now = Date.now();

  const defaultDisplayName = sanitizeDisplayName(
    user.displayName || localProgress.profile.displayName,
    'Beach Player',
  );
  const emailPrefix = user.email ? user.email.split('@')[0] : '';
  const defaultHandle = sanitizeHandle(
    localProgress.profile.mode === 'linked' && localProgress.profile.handle !== 'guest'
      ? localProgress.profile.handle
      : emailPrefix || defaultDisplayName,
    `player_${user.uid.slice(0, 6)}`,
  );

  let snapExists = false;
  let merged: PlayerProgress = {
    ...localProgress,
    profile: {
      mode: 'linked',
      displayName: defaultDisplayName,
      handle: defaultHandle,
      linkedAt: localProgress.profile.linkedAt ?? now,
      lastSyncedAt: now,
    },
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      snapExists = true;
      const data = snap.data();
      const defaults = createDefaultProgress();
      const remoteProgress: PlayerProgress = {
        version: typeof data.version === 'number' ? data.version : 1,
        profile: {
          mode: 'linked',
          displayName: sanitizeDisplayName(String(data.displayName ?? defaultDisplayName)),
          handle: sanitizeHandle(String(data.handle ?? defaultHandle)),
          linkedAt: localProgress.profile.linkedAt ?? now,
          lastSyncedAt: now,
        },
        records: (data.records as Record<string, StageRecord>) ?? {},
        settings: { ...defaults.settings, ...(data.settings ?? {}) },
        cosmetics: {
          bonusTickets: data.cosmetics?.bonusTickets ?? defaults.cosmetics.bonusTickets,
          spentTickets: data.cosmetics?.spentTickets ?? defaults.cosmetics.spentTickets,
          unlockedIds: Array.isArray(data.cosmetics?.unlockedIds)
            ? data.cosmetics.unlockedIds
            : defaults.cosmetics.unlockedIds,
          equipped: {
            ...defaults.cosmetics.equipped,
            ...(data.cosmetics?.equipped ?? {}),
          },
        },
      };
      merged = mergeProgressSnapshots(merged, remoteProgress);
      merged.profile = {
        mode: 'linked',
        displayName:
          localProgress.profile.mode === 'linked'
            ? sanitizeDisplayName(localProgress.profile.displayName, remoteProgress.profile.displayName)
            : remoteProgress.profile.displayName,
        handle:
          localProgress.profile.mode === 'linked'
            ? sanitizeHandle(localProgress.profile.handle, remoteProgress.profile.handle)
            : remoteProgress.profile.handle,
        linkedAt: localProgress.profile.linkedAt ?? now,
        lastSyncedAt: now,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const payload = buildUserDocPayload(user.uid, merged);
  try {
    if (snapExists) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, snapExists ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  return merged;
}

export async function pushProgressToCloud(
  user: User,
  progress: PlayerProgress,
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const payload = buildUserDocPayload(user.uid, progress);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function mergeCloudCampaign(
  base: CampaignState,
  cloudChapters: Array<Pick<ChapterDef, 'id' | 'name' | 'order' | 'published'>>,
  cloudStages: StageDef[],
): CampaignState {
  const chapterMap = new Map<ChapterId, ChapterDef>(
    base.chapters.map((c) => [c.id, { ...c, palette: { ...c.palette } }]),
  );
  for (const ch of cloudChapters) {
    const existing = chapterMap.get(ch.id);
    if (existing) {
      chapterMap.set(ch.id, {
        ...existing,
        name: ch.name || existing.name,
        order: typeof ch.order === 'number' ? ch.order : existing.order,
        published: typeof ch.published === 'boolean' ? ch.published : existing.published,
      });
    }
  }

  const stageMap = new Map<string, StageDef>(
    base.stages.map((s) => [
      s.id,
      {
        ...s,
        platforms: s.platforms.map((p) => ({ ...p })),
        pieces: s.pieces.map((p) => ({ ...p })),
      },
    ]),
  );

  for (const st of cloudStages) {
    if (!st.id || !VALID_CHAPTER_IDS.has(st.chapterId)) continue;
    if (!Array.isArray(st.platforms) || st.platforms.length === 0) continue;
    if (!Array.isArray(st.pieces) || st.pieces.length === 0) continue;
    stageMap.set(st.id, st);
  }

  return {
    version: base.version,
    chapters: Array.from(chapterMap.values()).sort((a, b) => a.order - b.order),
    stages: Array.from(stageMap.values()),
  };
}

/**
 * Loads published stages & chapter settings from the shared Level Database.
 * Uses bounded one-time queries (`limit(60)` / `limit(10)`) so guests and
 * linked players immediately receive newly published beach challenges.
 */
export async function loadPublishedCampaignFromCloud(
  baseCampaign: CampaignState,
): Promise<{ campaign: CampaignState; cloudStageCount: number }> {
  const stagesPath = 'publishedStages';
  const chaptersPath = 'publishedChapters';

  let cloudStages: StageDef[] = [];
  let cloudChapters: Array<Pick<ChapterDef, 'id' | 'name' | 'order' | 'published'>> = [];

  try {
    const stagesQ = query(
      collection(db, stagesPath),
      where('published', '==', true),
      limit(60),
    );
    const snap = await getDocs(stagesQ);
    cloudStages = snap.docs
      .map((d) => d.data())
      .filter((d) => typeof d.id === 'string' && VALID_CHAPTER_IDS.has(d.chapterId as ChapterId))
      .map((d) => ({
        id: String(d.id),
        title: String(d.title ?? 'Beach Stack'),
        subtitle: String(d.subtitle ?? ''),
        chapterId: d.chapterId as ChapterId,
        order: Number(d.order ?? 0),
        par: Number(d.par ?? 3),
        maxShots: Number(d.maxShots ?? 10),
        cardAccent: HEX_COLOR_PATTERN.test(String(d.cardAccent ?? ''))
          ? String(d.cardAccent)
          : '#F27E24',
        platforms: Array.isArray(d.platforms) ? d.platforms : [],
        pieces: Array.isArray(d.pieces) ? d.pieces : [],
      }));
  } catch (error) {
    // Allow graceful offline play when network is unavailable, but still surface permission bugs.
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, stagesPath);
    }
    return { campaign: baseCampaign, cloudStageCount: 0 };
  }

  try {
    const chaptersQ = query(
      collection(db, chaptersPath),
      where('published', '==', true),
      limit(10),
    );
    const chSnap = await getDocs(chaptersQ);
    cloudChapters = chSnap.docs
      .map((d) => d.data())
      .filter((d) => VALID_CHAPTER_IDS.has(d.id as ChapterId))
      .map((d) => ({
        id: d.id as ChapterId,
        name: String(d.name ?? ''),
        order: Number(d.order ?? 0),
        published: Boolean(d.published),
      }));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, chaptersPath);
    }
  }

  return {
    campaign: mergeCloudCampaign(baseCampaign, cloudChapters, cloudStages),
    cloudStageCount: cloudStages.length,
  };
}

export async function publishStageToCloud(
  user: User,
  stage: StageDef,
  published = true,
): Promise<StageDef> {
  const stageId = sanitizeStageId(stage.id);
  const path = `publishedStages/${stageId}`;
  const ref = doc(db, 'publishedStages', stageId);

  const par = Math.max(1, Math.min(24, Math.round(stage.par || 3)));
  const maxShots = Math.max(par, Math.min(24, Math.round(stage.maxShots || 10)));
  const title = stage.title.trim().slice(0, 60) || 'Beach Challenge';
  const subtitle = stage.subtitle.trim().slice(0, 140);
  const cardAccent = HEX_COLOR_PATTERN.test(stage.cardAccent) ? stage.cardAccent : '#F27E24';
  const chapterId: ChapterId = VALID_CHAPTER_IDS.has(stage.chapterId)
    ? stage.chapterId
    : 'opening-shores';
  const order = Math.max(0, Math.min(200, Math.round(stage.order || 0)));
  const platforms = stage.platforms.slice(0, 4);
  const pieces = stage.pieces.slice(0, 48);

  if (platforms.length === 0 || pieces.length === 0) {
    throw new Error('Stage must include at least one platform and one target piece.');
  }

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    // If doc doesn't exist or is a draft owned by someone else, handle cleanly
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const mutableFields = {
    title,
    subtitle,
    chapterId,
    order,
    par,
    maxShots,
    cardAccent,
    platforms,
    pieces,
    published: Boolean(published),
    updatedAt: serverTimestamp(),
  };

  try {
    if (exists) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: stageId,
        ...mutableFields,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  return {
    ...stage,
    id: stageId,
    title,
    subtitle,
    chapterId,
    order,
    par,
    maxShots,
    cardAccent,
    platforms,
    pieces,
  };
}

export async function publishChapterToCloud(
  user: User,
  chapter: ChapterDef,
): Promise<void> {
  const path = `publishedChapters/${chapter.id}`;
  const ref = doc(db, 'publishedChapters', chapter.id);

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const mutableFields = {
    name: chapter.name.trim().slice(0, 48) || chapter.id,
    order: Math.max(0, Math.min(20, Math.round(chapter.order || 0))),
    published: Boolean(chapter.published),
    updatedAt: serverTimestamp(),
  };

  try {
    if (exists) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: chapter.id,
        ...mutableFields,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStageFromCloud(stageId: string): Promise<void> {
  const cleanId = sanitizeStageId(stageId);
  const path = `publishedStages/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'publishedStages', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
