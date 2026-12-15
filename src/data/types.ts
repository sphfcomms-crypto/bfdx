export type ChapterId =
  | 'opening-shores'
  | 'wooden-stands'
  | 'bunting-arches'
  | 'twin-pedestals';

export type MaterialKind = 'wood' | 'tin' | 'cone' | 'sand';

export type PieceKind =
  | 'star_block'
  | 'tin_can'
  | 'wood_base'
  | 'wood_beam'
  | 'cone_cap';

export interface PlatformDef {
  id: string;
  x: number;
  /** Top surface height in world meters */
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  stripeColor: 'red' | 'blue';
}

export interface StackPieceDef {
  id: string;
  kind: PieceKind;
  /** Center X in world meters */
  x: number;
  /** Center Y in world meters (sitting atop platform or lower pieces) */
  y: number;
  /** Center Z in world meters */
  z: number;
  /** Dimensions in world meters */
  w: number;
  h: number;
  d: number;
  /** Whether clearing this piece off its platform is required for victory */
  isTarget: boolean;
  /** Optional tint accent for cans/cones */
  colorVariant?: 'red' | 'teal' | 'orange' | 'gold';
}

export interface StageDef {
  /** Stable ID so renaming or reordering preserves player records */
  id: string;
  title: string;
  chapterId: ChapterId;
  order: number;
  par: number;
  maxShots: number;
  subtitle: string;
  cardAccent: string;
  platforms: PlatformDef[];
  pieces: StackPieceDef[];
}

export interface ChapterDef {
  id: ChapterId;
  name: string;
  rangeLabel: string;
  order: number;
  tagline: string;
  puzzleIdea: string;
  published: boolean;
  palette: {
    skyTop: string;
    skyBottom: string;
    sea: string;
    sand: string;
    accent: string;
  };
}

export interface StageRecord {
  stageId: string;
  cleared: boolean;
  /** Highest stars earned (0-3) */
  stars: number;
  /** Lowest winning shot count (null if never cleared) */
  bestShots: number | null;
  updatedAt: number;
}

export interface AccountProfile {
  mode: 'guest' | 'linked';
  displayName: string;
  handle: string;
  linkedAt: number | null;
  lastSyncedAt: number | null;
}

export type GraphicsQuality = 'light' | 'standard' | 'high' | 'ultra';
export type RefreshRateMode = 'auto' | '120' | '60';
export type TimeOfDay = 'morning' | 'noon' | 'golden' | 'sunset';

export type CosmeticCategory = 'cannon' | 'ball' | 'trail';

export interface EquippedCosmetics {
  cannon: string;
  ball: string;
  trail: string;
}

export interface PlayerProgress {
  version: number;
  profile: AccountProfile;
  records: Record<string, StageRecord>;
  settings: {
    graphics: GraphicsQuality;
    refreshRate: RefreshRateMode;
    timeOfDay: TimeOfDay;
    screenShake: boolean;
    muted: boolean;
  };
  cosmetics: {
    bonusTickets: number;
    spentTickets: number;
    unlockedIds: string[];
    equipped: EquippedCosmetics;
  };
}

export interface CampaignState {
  version: number;
  chapters: ChapterDef[];
  stages: StageDef[];
}

export interface StarBreakdown {
  total: number;
  cleared: boolean;
  metPar: boolean;
  beatPar: boolean;
  nextGoalLabel: string | null;
}
