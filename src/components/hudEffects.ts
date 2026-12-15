export interface HudTargetProgress {
  stageId: string;
  targetsCleared: number;
}

export type HudBurstParticleKind = 'star' | 'orb' | 'spark';

export interface HudBurstParticle {
  id: string;
  kind: HudBurstParticleKind;
  originXPercent: number;
  originYPercent: number;
  tx: number;
  ty: number;
  size: number;
  rotationDeg: number;
  delayMs: number;
  durationMs: number;
  colorHex: string;
  glowHex: string;
}

export interface HudParticleBurst {
  id: number;
  variant: 'target' | 'combo';
  delta: number;
  particles: HudBurstParticle[];
}

const TARGET_PALETTE: ReadonlyArray<{ colorHex: string; glowHex: string }> = [
  { colorHex: '#FFF6B8', glowHex: 'rgba(255, 224, 96, 0.95)' },
  { colorHex: '#FFD14A', glowHex: 'rgba(245, 178, 44, 0.92)' },
  { colorHex: '#9AE8FF', glowHex: 'rgba(110, 214, 255, 0.9)' },
  { colorHex: '#FFFDF0', glowHex: 'rgba(255, 240, 165, 0.95)' },
];

const COMBO_PALETTE: ReadonlyArray<{ colorHex: string; glowHex: string }> = [
  { colorHex: '#FFE875', glowHex: 'rgba(255, 216, 74, 0.98)' },
  { colorHex: '#7CE3FF', glowHex: 'rgba(92, 206, 255, 0.95)' },
  { colorHex: '#FFAE52', glowHex: 'rgba(255, 152, 56, 0.92)' },
  { colorHex: '#FFFFFF', glowHex: 'rgba(255, 245, 190, 0.96)' },
];

/**
 * Computes how many target blocks were newly knocked down between HUD updates.
 * Returns 0 on initial mount, stage switches, or stage restarts where targetsCleared decreases.
 */
export function computeKnockdownDelta(
  prev: HudTargetProgress | null,
  next: HudTargetProgress,
): number {
  if (!prev) return 0;
  if (prev.stageId !== next.stageId) return 0;
  const delta = next.targetsCleared - prev.targetsCleared;
  return delta > 0 ? delta : 0;
}

function pseudoRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Generates deterministic glowing particles for HUD knockdown and cascade bursts.
 * Target plaque bursts bias slightly right/downward so particles stay clear of the left/top viewport edge on mobile.
 */
export function createHudParticleBurst(
  burstId: number,
  knockdownDelta: number,
  variant: 'target' | 'combo',
): HudParticleBurst {
  const clampedDelta = Math.max(1, Math.min(9, Math.round(knockdownDelta)));
  const count =
    variant === 'combo'
      ? Math.min(18, 12 + clampedDelta * 2)
      : Math.min(16, 9 + clampedDelta * 2);

  const palette = variant === 'combo' ? COMBO_PALETTE : TARGET_PALETTE;
  const particles: HudBurstParticle[] = [];

  for (let i = 0; i < count; i++) {
    const seed = burstId * 97 + i * 31 + (variant === 'combo' ? 500 : 17);
    const r1 = pseudoRand(seed);
    const r2 = pseudoRand(seed + 1);
    const r3 = pseudoRand(seed + 2);
    const r4 = pseudoRand(seed + 3);

    const baseAngle = (i / count) * Math.PI * 2 + (r1 - 0.5) * 0.42;
    const distance =
      variant === 'combo'
        ? 34 + r2 * 44
        : 22 + r2 * 34;

    const rawTx = Math.cos(baseAngle) * distance;
    const rawTy = Math.sin(baseAngle) * distance * (variant === 'combo' ? 0.72 : 0.85);

    // Keep target plaque burst inside safe bounds on 390px mobile viewports
    const tx = variant === 'target' ? Math.max(-20, rawTx + 14) : rawTx;
    const ty = variant === 'target' ? Math.max(-18, rawTy + 6) : rawTy;

    const kinds: HudBurstParticleKind[] = ['star', 'orb', 'spark'];
    const kind = kinds[i % kinds.length];
    const swatch = palette[i % palette.length];

    particles.push({
      id: `${burstId}-${variant}-${i}`,
      kind,
      originXPercent: variant === 'combo' ? 50 : 72,
      originYPercent: variant === 'combo' ? 50 : 48,
      tx: Math.round(tx * 10) / 10,
      ty: Math.round(ty * 10) / 10,
      size: Math.round((kind === 'star' ? 11 + r3 * 6 : kind === 'spark' ? 7 + r3 * 5 : 6 + r3 * 5) * 10) / 10,
      rotationDeg: Math.round((r4 - 0.5) * 260),
      delayMs: Math.round((i % 5) * 14 + r1 * 18),
      durationMs: Math.round((variant === 'combo' ? 620 : 540) + r2 * 180),
      colorHex: swatch.colorHex,
      glowHex: swatch.glowHex,
    });
  }

  return {
    id: burstId,
    variant,
    delta: clampedDelta,
    particles,
  };
}
