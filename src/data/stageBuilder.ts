import type {
  ChapterId,
  PieceKind,
  PlatformDef,
  StackPieceDef,
  StageDef,
} from './types';

export interface PieceBlueprintOption {
  id: string;
  label: string;
  kind: PieceKind;
  w: number;
  h: number;
  d: number;
  isTarget: boolean;
  colorVariant?: StackPieceDef['colorVariant'];
}

export const PIECE_PALETTE: PieceBlueprintOption[] = [
  {
    id: 'star_block',
    label: 'Star Block',
    kind: 'star_block',
    w: 0.68,
    h: 0.68,
    d: 0.68,
    isTarget: true,
    colorVariant: 'orange',
  },
  {
    id: 'tin_can_red',
    label: 'Red Tin Can',
    kind: 'tin_can',
    w: 0.54,
    h: 0.74,
    d: 0.54,
    isTarget: true,
    colorVariant: 'red',
  },
  {
    id: 'tin_can_teal',
    label: 'Teal Tin Can',
    kind: 'tin_can',
    w: 0.54,
    h: 0.74,
    d: 0.54,
    isTarget: true,
    colorVariant: 'teal',
  },
  {
    id: 'cone_cap_red',
    label: 'Cone Cap',
    kind: 'cone_cap',
    w: 0.56,
    h: 0.68,
    d: 0.56,
    isTarget: true,
    colorVariant: 'red',
  },
  {
    id: 'wood_base',
    label: 'Wood Foot',
    kind: 'wood_base',
    w: 0.66,
    h: 0.44,
    d: 0.66,
    isTarget: false,
  },
  {
    id: 'wood_beam',
    label: 'Cross Beam',
    kind: 'wood_beam',
    w: 1.9,
    h: 0.24,
    d: 0.64,
    isTarget: false,
  },
];

export const DEFAULT_PLATFORM_Z = -2.45;
export const DEFAULT_PLATFORM_Y = 0.66;

export function makeSinglePlatform(stripeColor: 'red' | 'blue' = 'red'): PlatformDef[] {
  return [
    {
      id: 'plat-main',
      x: 0,
      y: DEFAULT_PLATFORM_Y,
      z: DEFAULT_PLATFORM_Z,
      w: 3.1,
      h: 0.66,
      d: 1.32,
      stripeColor,
    },
  ];
}

export function makeTwinPlatforms(): PlatformDef[] {
  return [
    {
      id: 'plat-left',
      x: -1.15,
      y: DEFAULT_PLATFORM_Y,
      z: DEFAULT_PLATFORM_Z,
      w: 1.5,
      h: 0.66,
      d: 1.32,
      stripeColor: 'red',
    },
    {
      id: 'plat-right',
      x: 1.15,
      y: DEFAULT_PLATFORM_Y,
      z: DEFAULT_PLATFORM_Z,
      w: 1.5,
      h: 0.66,
      d: 1.32,
      stripeColor: 'blue',
    },
  ];
}

/**
 * Computes the resting center Y for a newly added piece at columnX by checking
 * overlapping platforms and existing stack pieces so pieces never float or overlap.
 */
export function computeRestingCenterY(
  stage: Pick<StageDef, 'platforms' | 'pieces'>,
  columnX: number,
  w: number,
  h: number,
): { y: number; z: number } {
  const halfW = w * 0.46;
  let supportTopY = DEFAULT_PLATFORM_Y;
  let supportZ = DEFAULT_PLATFORM_Z;
  let matchedPlatform = false;

  for (const plat of stage.platforms) {
    const platHalfW = plat.w * 0.5;
    if (columnX + halfW >= plat.x - platHalfW && columnX - halfW <= plat.x + platHalfW) {
      if (!matchedPlatform || plat.y > supportTopY) {
        supportTopY = plat.y;
        supportZ = plat.z;
        matchedPlatform = true;
      }
    }
  }

  for (const piece of stage.pieces) {
    const pieceHalfW = piece.w * 0.46;
    if (columnX + halfW > piece.x - pieceHalfW && columnX - halfW < piece.x + pieceHalfW) {
      const pieceTop = piece.y + piece.h * 0.5;
      if (pieceTop > supportTopY) {
        supportTopY = pieceTop;
        supportZ = piece.z;
      }
    }
  }

  return {
    y: Number((supportTopY + h * 0.5).toFixed(4)),
    z: supportZ,
  };
}

export function addPieceToStage(
  stage: StageDef,
  optionId: string,
  columnX: number,
): StageDef {
  if (stage.pieces.length >= 48) return stage;
  const spec = PIECE_PALETTE.find((o) => o.id === optionId) ?? PIECE_PALETTE[0];
  const { y, z } = computeRestingCenterY(stage, columnX, spec.w, spec.h);
  const newPiece: StackPieceDef = {
    id: `pc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    kind: spec.kind,
    x: Number(columnX.toFixed(3)),
    y,
    z,
    w: spec.w,
    h: spec.h,
    d: spec.d,
    isTarget: spec.isTarget,
    ...(spec.colorVariant ? { colorVariant: spec.colorVariant } : {}),
  };
  return {
    ...stage,
    pieces: [...stage.pieces, newPiece],
  };
}

export function removePieceFromStage(stage: StageDef, pieceId: string): StageDef {
  if (stage.pieces.length <= 1) return stage;
  const remaining = stage.pieces.filter((p) => p.id !== pieceId);
  if (remaining.length === 0) return stage;
  return {
    ...stage,
    pieces: remaining,
  };
}

export function toggleStagePlatformLayout(
  stage: StageDef,
  layout: 'single' | 'twin',
): StageDef {
  const platforms = layout === 'twin' ? makeTwinPlatforms() : makeSinglePlatform('red');
  const clampedPieces = stage.pieces.map((p) => {
    if (layout === 'twin' && Math.abs(p.x) < 0.35) {
      return { ...p, x: p.x < 0 ? -0.95 : 0.95 };
    }
    return p;
  });
  return {
    ...stage,
    platforms,
    pieces: clampedPieces,
  };
}

export function createNewBeachChallenge(
  chapterId: ChapterId,
  order: number,
  indexNumber: number,
): StageDef {
  const platforms = chapterId === 'twin-pedestals' ? makeTwinPlatforms() : makeSinglePlatform('red');
  const baseY = DEFAULT_PLATFORM_Y;
  const z = DEFAULT_PLATFORM_Z;
  const id = `lvl-beach-${Date.now().toString(36)}`;

  const pieces: StackPieceDef[] =
    chapterId === 'twin-pedestals'
      ? [
          {
            id: 'p-1',
            kind: 'star_block',
            x: -1.15,
            y: Number((baseY + 0.34).toFixed(4)),
            z,
            w: 0.68,
            h: 0.68,
            d: 0.68,
            isTarget: true,
            colorVariant: 'orange',
          },
          {
            id: 'p-2',
            kind: 'tin_can',
            x: -1.15,
            y: Number((baseY + 0.68 + 0.37).toFixed(4)),
            z,
            w: 0.54,
            h: 0.74,
            d: 0.54,
            isTarget: true,
            colorVariant: 'red',
          },
          {
            id: 'p-3',
            kind: 'star_block',
            x: 1.15,
            y: Number((baseY + 0.34).toFixed(4)),
            z,
            w: 0.68,
            h: 0.68,
            d: 0.68,
            isTarget: true,
            colorVariant: 'orange',
          },
          {
            id: 'p-4',
            kind: 'tin_can',
            x: 1.15,
            y: Number((baseY + 0.68 + 0.37).toFixed(4)),
            z,
            w: 0.54,
            h: 0.74,
            d: 0.54,
            isTarget: true,
            colorVariant: 'teal',
          },
        ]
      : [
          {
            id: 'p-1',
            kind: 'star_block',
            x: -0.72,
            y: Number((baseY + 0.34).toFixed(4)),
            z,
            w: 0.68,
            h: 0.68,
            d: 0.68,
            isTarget: true,
            colorVariant: 'orange',
          },
          {
            id: 'p-2',
            kind: 'star_block',
            x: 0,
            y: Number((baseY + 0.34).toFixed(4)),
            z,
            w: 0.68,
            h: 0.68,
            d: 0.68,
            isTarget: true,
            colorVariant: 'orange',
          },
          {
            id: 'p-3',
            kind: 'star_block',
            x: 0.72,
            y: Number((baseY + 0.34).toFixed(4)),
            z,
            w: 0.68,
            h: 0.68,
            d: 0.68,
            isTarget: true,
            colorVariant: 'orange',
          },
          {
            id: 'p-4',
            kind: 'tin_can',
            x: -0.36,
            y: Number((baseY + 0.68 + 0.37).toFixed(4)),
            z,
            w: 0.54,
            h: 0.74,
            d: 0.54,
            isTarget: true,
            colorVariant: 'red',
          },
          {
            id: 'p-5',
            kind: 'tin_can',
            x: 0.36,
            y: Number((baseY + 0.68 + 0.37).toFixed(4)),
            z,
            w: 0.54,
            h: 0.74,
            d: 0.54,
            isTarget: true,
            colorVariant: 'teal',
          },
          {
            id: 'p-6',
            kind: 'cone_cap',
            x: 0,
            y: Number((baseY + 0.68 + 0.74 + 0.34).toFixed(4)),
            z,
            w: 0.56,
            h: 0.68,
            d: 0.56,
            isTarget: true,
            colorVariant: 'red',
          },
        ];

  return {
    id,
    title: `Beach Challenge ${indexNumber}`,
    chapterId,
    order,
    par: 3,
    maxShots: 12,
    subtitle: 'Knock the corner support to collapse the beach stack cleanly.',
    cardAccent: '#1795A8',
    platforms,
    pieces,
  };
}
