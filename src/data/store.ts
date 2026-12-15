import type { CosmeticCategory, EquippedCosmetics, PlayerProgress, StageRecord } from './types';

export interface StoreCosmeticItem {
  id: string;
  category: CosmeticCategory;
  name: string;
  description: string;
  price: number;
  tier?: 'classic' | 'deluxe' | 'legendary';
  /** Preview & 3D PBR color tokens */
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  trimHex: string;
}

export interface StylePackDef {
  id: string;
  name: string;
  tagline: string;
  tier: 'starter' | 'deluxe' | 'legendary';
  cannonId: string;
  ballId: string;
  trailId: string;
  bundlePrice: number;
}

export interface StylePackStatus {
  ownedCount: number;
  totalCount: number;
  fullyUnlocked: boolean;
  fullyEquipped: boolean;
  remainingCost: number;
  separateTotal: number;
  cannon: StoreCosmeticItem;
  ball: StoreCosmeticItem;
  trail: StoreCosmeticItem;
}

export const STARTING_BONUS_TICKETS = 120;
export const TICKETS_PER_STAR = 35;
export const TICKETS_PER_CLEAR = 20;

export const DEFAULT_EQUIPPED_COSMETICS: EquippedCosmetics = {
  cannon: 'cannon-cobalt',
  ball: 'ball-carnival',
  trail: 'trail-cream',
};

export const DEFAULT_UNLOCKED_IDS = [
  'cannon-cobalt',
  'ball-carnival',
  'trail-cream',
];

export const STORE_CATALOG: StoreCosmeticItem[] = [
  // Cannon Finishes
  {
    id: 'cannon-cobalt',
    category: 'cannon',
    name: 'Royal Cobalt',
    description: 'Signature deep marine enamel paired with polished carnival brass.',
    price: 0,
    tier: 'classic',
    primaryHex: '#1652C2',
    secondaryHex: '#66ADFF',
    accentHex: '#F4C042',
    trimHex: '#E6EDF5',
  },
  {
    id: 'cannon-crimson',
    category: 'cannon',
    name: 'Crimson Coral',
    description: 'Sun-glazed vermilion lacquer with warm champagne gold trim.',
    price: 60,
    tier: 'deluxe',
    primaryHex: '#C92C28',
    secondaryHex: '#FF857A',
    accentHex: '#FFD66B',
    trimHex: '#FFF4E0',
  },
  {
    id: 'cannon-emerald',
    category: 'cannon',
    name: 'Lagoon Emerald',
    description: 'Sea-glass teal enamel finished with brushed boardwalk brass.',
    price: 80,
    tier: 'deluxe',
    primaryHex: '#12827A',
    secondaryHex: '#5CE1D6',
    accentHex: '#F5C756',
    trimHex: '#E8F8F5',
  },
  {
    id: 'cannon-obsidian',
    category: 'cannon',
    name: 'Twilight Copper',
    description: 'Deep slate lacquer accented with burnished sunset copper rings.',
    price: 110,
    tier: 'deluxe',
    primaryHex: '#1E2B42',
    secondaryHex: '#7DA4E0',
    accentHex: '#F59E56',
    trimHex: '#FCE7D2',
  },
  {
    id: 'cannon-sovereign',
    category: 'cannon',
    name: 'Sunfire Sovereign',
    description: 'Molten amber-gold enamel inlaid with luminous crown brass rings.',
    price: 145,
    tier: 'legendary',
    primaryHex: '#D97B12',
    secondaryHex: '#FFE078',
    accentHex: '#FFF0A8',
    trimHex: '#FFF9E0',
  },
  {
    id: 'cannon-celestial',
    category: 'cannon',
    name: 'Celestial Prism',
    description: 'Starlight indigo lacquer with iridescent prism sky sheen and gold trim.',
    price: 180,
    tier: 'legendary',
    primaryHex: '#251D6E',
    secondaryHex: '#63D8FF',
    accentHex: '#F7C95C',
    trimHex: '#F3EEFF',
  },

  // Cannonball Styles
  {
    id: 'ball-carnival',
    category: 'ball',
    name: 'Star Swirl',
    description: 'Glossy cobalt-and-gold striped sphere with cream carnival stars.',
    price: 0,
    tier: 'classic',
    primaryHex: '#1A68E8',
    secondaryHex: '#40A2FF',
    accentHex: '#FFD25A',
    trimHex: '#FFF5D6',
  },
  {
    id: 'ball-sunburst',
    category: 'ball',
    name: 'Sunburst Gold',
    description: 'Amber-tangerine enamel shell with crisp ivory star crests.',
    price: 50,
    tier: 'deluxe',
    primaryHex: '#E88D14',
    secondaryHex: '#FFBF3F',
    accentHex: '#FFF4C2',
    trimHex: '#FFFFFF',
  },
  {
    id: 'ball-ruby',
    category: 'ball',
    name: 'Coral Ruby',
    description: 'High-gloss crimson lacquer banded with sunlit buttercream stars.',
    price: 70,
    tier: 'deluxe',
    primaryHex: '#D12B3E',
    secondaryHex: '#FF6B7A',
    accentHex: '#FFE59E',
    trimHex: '#FFF9EB',
  },
  {
    id: 'ball-pearl',
    category: 'ball',
    name: 'Moonlit Pearl',
    description: 'Porcelain-white gloss sphere belted in sky blue and cobalt stars.',
    price: 95,
    tier: 'deluxe',
    primaryHex: '#EBF2FA',
    secondaryHex: '#8CCBFF',
    accentHex: '#F5BA3B',
    trimHex: '#154799',
  },
  {
    id: 'ball-supernova',
    category: 'ball',
    name: 'Solar Nova',
    description: 'Radiant vermilion-to-gold lacquer orb stamped with starlight crests.',
    price: 130,
    tier: 'legendary',
    primaryHex: '#D93B18',
    secondaryHex: '#FFAF36',
    accentHex: '#FFF2A0',
    trimHex: '#FFFFFF',
  },
  {
    id: 'ball-prism',
    category: 'ball',
    name: 'Prism Crown',
    description: 'Iridescent sapphire-aqua jewel sphere crowned with bright gold stars.',
    price: 160,
    tier: 'legendary',
    primaryHex: '#1875D1',
    secondaryHex: '#59F0FF',
    accentHex: '#FFE06B',
    trimHex: '#FFFFFF',
  },

  // Muzzle & Flight Trails
  {
    id: 'trail-cream',
    category: 'trail',
    name: 'Sunlit Cream',
    description: 'Warm buttercream tracer wake with golden impact sparks.',
    price: 0,
    tier: 'classic',
    primaryHex: '#FFF5CC',
    secondaryHex: '#FFE485',
    accentHex: '#FFE066',
    trimHex: '#FFF8DF',
  },
  {
    id: 'trail-coral',
    category: 'trail',
    name: 'Coral Comet',
    description: 'Fiery tangerine-coral flight wake with sunset burst sparks.',
    price: 45,
    tier: 'deluxe',
    primaryHex: '#FF9B7A',
    secondaryHex: '#FFB38A',
    accentHex: '#FF5E4D',
    trimHex: '#FFE5D9',
  },
  {
    id: 'trail-aqua',
    category: 'trail',
    name: 'Turquoise Wake',
    description: 'Seafoam cyan tracer arc with bright surf-spray sparks.',
    price: 65,
    tier: 'deluxe',
    primaryHex: '#7CF4FF',
    secondaryHex: '#AEF9FF',
    accentHex: '#26D6EB',
    trimHex: '#E3FCFF',
  },
  {
    id: 'trail-stardust',
    category: 'trail',
    name: 'Stardust Sovereign',
    description: 'Luminous golden comet ribbon with glowing firework cascade sparks.',
    price: 110,
    tier: 'legendary',
    primaryHex: '#FFE985',
    secondaryHex: '#FFF7C4',
    accentHex: '#FFB72B',
    trimHex: '#FFFFFF',
  },
  {
    id: 'trail-prismatic',
    category: 'trail',
    name: 'Aurora Prism',
    description: 'Shifting aqua-and-rose prism wake erupting in bright starlight sparks.',
    price: 140,
    tier: 'legendary',
    primaryHex: '#73F2FF',
    secondaryHex: '#FF94EC',
    accentHex: '#FFE15C',
    trimHex: '#FFFFFF',
  },
];

export const STYLE_PACKS: StylePackDef[] = [
  {
    id: 'pack-royal-classic',
    name: 'Royal Pier Classic',
    tagline: 'Signature cobalt carnival cannon, star-swirl orb, and buttercream wake.',
    tier: 'starter',
    cannonId: 'cannon-cobalt',
    ballId: 'ball-carnival',
    trailId: 'trail-cream',
    bundlePrice: 0,
  },
  {
    id: 'pack-coral-fiesta',
    name: 'Coral Fiesta Pack',
    tagline: 'Warm vermilion lacquer paired with ruby star spheres and sunset comets.',
    tier: 'deluxe',
    cannonId: 'cannon-crimson',
    ballId: 'ball-ruby',
    trailId: 'trail-coral',
    bundlePrice: 140,
  },
  {
    id: 'pack-lagoon-mirage',
    name: 'Lagoon Mirage Pack',
    tagline: 'Sea-glass emerald barrel, porcelain pearl orb, and sparkling surf wake.',
    tier: 'deluxe',
    cannonId: 'cannon-emerald',
    ballId: 'ball-pearl',
    trailId: 'trail-aqua',
    bundlePrice: 195,
  },
  {
    id: 'pack-sunfire-sovereign',
    name: 'Sunfire Sovereign Pack',
    tagline: 'Molten gold sovereign cannon with solar nova orbs and stardust fireworks.',
    tier: 'legendary',
    cannonId: 'cannon-sovereign',
    ballId: 'ball-supernova',
    trailId: 'trail-stardust',
    bundlePrice: 310,
  },
  {
    id: 'pack-celestial-prism',
    name: 'Celestial Prism Pack',
    tagline: 'Starlight indigo prism cannon, diamond-aqua jewel orb, and aurora ribbon.',
    tier: 'legendary',
    cannonId: 'cannon-celestial',
    ballId: 'ball-prism',
    trailId: 'trail-prismatic',
    bundlePrice: 390,
  },
];

export function getStoreItem(itemId: string): StoreCosmeticItem {
  return (
    STORE_CATALOG.find((item) => item.id === itemId) ??
    STORE_CATALOG[0]
  );
}

export function resolveEquippedCosmetics(equipped?: Partial<EquippedCosmetics>): {
  cannon: StoreCosmeticItem;
  ball: StoreCosmeticItem;
  trail: StoreCosmeticItem;
} {
  const cannon =
    STORE_CATALOG.find((i) => i.category === 'cannon' && i.id === equipped?.cannon) ??
    getStoreItem(DEFAULT_EQUIPPED_COSMETICS.cannon);
  const ball =
    STORE_CATALOG.find((i) => i.category === 'ball' && i.id === equipped?.ball) ??
    getStoreItem(DEFAULT_EQUIPPED_COSMETICS.ball);
  const trail =
    STORE_CATALOG.find((i) => i.category === 'trail' && i.id === equipped?.trail) ??
    getStoreItem(DEFAULT_EQUIPPED_COSMETICS.trail);
  return { cannon, ball, trail };
}

export function getEarnedTickets(records: Record<string, StageRecord>): number {
  let total = 0;
  for (const rec of Object.values(records)) {
    if (rec.cleared) total += TICKETS_PER_CLEAR;
    total += rec.stars * TICKETS_PER_STAR;
  }
  return total;
}

export function getAvailableTickets(progress: PlayerProgress): number {
  const earned = getEarnedTickets(progress.records);
  const bonus = progress.cosmetics?.bonusTickets ?? STARTING_BONUS_TICKETS;
  const spent = progress.cosmetics?.spentTickets ?? 0;
  return Math.max(0, bonus + earned - spent);
}

export function isItemUnlocked(progress: PlayerProgress, itemId: string): boolean {
  const item = STORE_CATALOG.find((i) => i.id === itemId);
  if (!item) return false;
  if (item.price === 0) return true;
  return progress.cosmetics.unlockedIds.includes(itemId);
}

export function getStylePackStatus(
  progress: PlayerProgress,
  pack: StylePackDef,
): StylePackStatus {
  const cannon = getStoreItem(pack.cannonId);
  const ball = getStoreItem(pack.ballId);
  const trail = getStoreItem(pack.trailId);
  const pieces = [cannon, ball, trail];

  const ownedCount = pieces.filter((p) => isItemUnlocked(progress, p.id)).length;
  const fullyUnlocked = ownedCount === pieces.length;
  const eq = progress.cosmetics.equipped;
  const fullyEquipped =
    eq.cannon === cannon.id && eq.ball === ball.id && eq.trail === trail.id;

  const separateTotal = cannon.price + ball.price + trail.price;
  const unownedSeparate = pieces
    .filter((p) => !isItemUnlocked(progress, p.id))
    .reduce((sum, p) => sum + p.price, 0);

  let remainingCost = 0;
  if (!fullyUnlocked && separateTotal > 0) {
    remainingCost = Math.min(
      pack.bundlePrice,
      Math.max(1, Math.round((unownedSeparate / separateTotal) * pack.bundlePrice)),
    );
  }

  return {
    ownedCount,
    totalCount: 3,
    fullyUnlocked,
    fullyEquipped,
    remainingCost,
    separateTotal,
    cannon,
    ball,
    trail,
  };
}

export function purchaseStylePack(
  progress: PlayerProgress,
  packId: string,
): { ok: boolean; progress: PlayerProgress; reason?: string } {
  const pack = STYLE_PACKS.find((p) => p.id === packId);
  if (!pack) {
    return { ok: false, progress, reason: 'Style pack not found.' };
  }
  const status = getStylePackStatus(progress, pack);
  if (status.fullyUnlocked) {
    return equipStylePack(progress, packId);
  }
  const available = getAvailableTickets(progress);
  if (available < status.remainingCost) {
    return {
      ok: false,
      progress,
      reason: `Need ${status.remainingCost - available} more Pier Tickets.`,
    };
  }

  const nextUnlocked = Array.from(
    new Set([
      ...progress.cosmetics.unlockedIds,
      pack.cannonId,
      pack.ballId,
      pack.trailId,
    ]),
  );

  return {
    ok: true,
    progress: {
      ...progress,
      cosmetics: {
        ...progress.cosmetics,
        spentTickets: progress.cosmetics.spentTickets + status.remainingCost,
        unlockedIds: nextUnlocked,
        equipped: {
          cannon: pack.cannonId,
          ball: pack.ballId,
          trail: pack.trailId,
        },
      },
    },
  };
}

export function equipStylePack(
  progress: PlayerProgress,
  packId: string,
): { ok: boolean; progress: PlayerProgress; reason?: string } {
  const pack = STYLE_PACKS.find((p) => p.id === packId);
  if (!pack) {
    return { ok: false, progress, reason: 'Style pack not found.' };
  }
  const status = getStylePackStatus(progress, pack);
  if (!status.fullyUnlocked) {
    return { ok: false, progress, reason: 'Unlock all pack finishes before equipping.' };
  }

  return {
    ok: true,
    progress: {
      ...progress,
      cosmetics: {
        ...progress.cosmetics,
        equipped: {
          cannon: pack.cannonId,
          ball: pack.ballId,
          trail: pack.trailId,
        },
      },
    },
  };
}

export function purchaseStoreItem(
  progress: PlayerProgress,
  itemId: string,
): { ok: boolean; progress: PlayerProgress; reason?: string } {
  const item = STORE_CATALOG.find((i) => i.id === itemId);
  if (!item) {
    return { ok: false, progress, reason: 'Item not found.' };
  }
  if (isItemUnlocked(progress, itemId)) {
    return equipStoreItem(progress, itemId);
  }
  const available = getAvailableTickets(progress);
  if (available < item.price) {
    return {
      ok: false,
      progress,
      reason: `Need ${item.price - available} more Pier Tickets.`,
    };
  }

  const nextUnlocked = Array.from(
    new Set([...progress.cosmetics.unlockedIds, item.id]),
  );
  return {
    ok: true,
    progress: {
      ...progress,
      cosmetics: {
        ...progress.cosmetics,
        spentTickets: progress.cosmetics.spentTickets + item.price,
        unlockedIds: nextUnlocked,
        equipped: {
          ...progress.cosmetics.equipped,
          [item.category]: item.id,
        },
      },
    },
  };
}

export function equipStoreItem(
  progress: PlayerProgress,
  itemId: string,
): { ok: boolean; progress: PlayerProgress; reason?: string } {
  const item = STORE_CATALOG.find((i) => i.id === itemId);
  if (!item) {
    return { ok: false, progress, reason: 'Item not found.' };
  }
  if (!isItemUnlocked(progress, itemId)) {
    return { ok: false, progress, reason: 'Unlock this finish before equipping.' };
  }
  return {
    ok: true,
    progress: {
      ...progress,
      cosmetics: {
        ...progress.cosmetics,
        equipped: {
          ...progress.cosmetics.equipped,
          [item.category]: item.id,
        },
      },
    },
  };
}
