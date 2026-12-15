import type { MaterialKind, PieceKind, PlatformDef, StackPieceDef, StageDef } from '../data/types';

export const CANNON_PIVOT = { x: 0, y: 0.86, z: 3.58 };
export const CANNON_BARREL_LEN = 0.88;
export const BALL_RADIUS = 0.24;
export const GRAVITY = -14.5;
export const SHOT_SPEED = 20.5;
export const SAND_Y = 0;

export interface SimPiece {
  id: string;
  kind: PieceKind;
  isTarget: boolean;
  colorVariant?: 'red' | 'teal' | 'orange' | 'gold';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  vx: number;
  vy: number;
  vz: number;
  /** Euler tilt angles (radians) */
  rx: number;
  ry: number;
  rz: number;
  wx: number;
  wy: number;
  wz: number;
  mass: number;
  restitution: number;
  awake: boolean;
  cleared: boolean;
  hitSand: boolean;
  flashTimer: number;
}

export interface SimBall {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  age: number;
  active: boolean;
  trail: Array<{ x: number; y: number; z: number }>;
}

export type SimEvent =
  | { type: 'launch'; yaw: number; pitch: number }
  | {
      type: 'hit';
      material: MaterialKind;
      intensity: number;
      x: number;
      y: number;
      z: number;
      pan: number;
      pieceId: string;
    }
  | {
      type: 'sand_land';
      material: MaterialKind;
      intensity: number;
      x: number;
      y: number;
      z: number;
      pan: number;
    }
  | {
      type: 'target_cleared';
      remaining: number;
      total: number;
      combo: number;
      x: number;
      y: number;
      z: number;
    }
  | { type: 'outcome'; outcome: 'won' | 'lost' };

export interface SimHudSnapshot {
  stageId: string;
  shotsLeft: number;
  shotsUsed: number;
  maxShots: number;
  par: number;
  targetsCleared: number;
  targetsTotal: number;
  shotKnockdowns: number;
  waitingToSettle: boolean;
  outcome: 'playing' | 'won' | 'lost';
}

export interface AimSolution {
  yaw: number;
  pitch: number;
  muzzle: { x: number; y: number; z: number };
  velocity: { vx: number; vy: number; vz: number };
  previewPoints: Array<{ x: number; y: number; z: number }>;
}

function materialForKind(kind: PieceKind): MaterialKind {
  switch (kind) {
    case 'tin_can':
      return 'tin';
    case 'cone_cap':
      return 'cone';
    case 'star_block':
    case 'wood_base':
    case 'wood_beam':
      return 'wood';
  }
}

function massForPiece(p: StackPieceDef): number {
  switch (p.kind) {
    case 'tin_can':
      return 0.8;
    case 'cone_cap':
      return 0.52;
    case 'star_block':
      return 1.15;
    case 'wood_base':
      return 1.45;
    case 'wood_beam':
      return 1.65;
  }
}

/**
 * Compute cannon barrel orientation, muzzle spawn, and ballistic launch velocity
 * so the glossy ball arcs cleanly through the aimed 3D point on the stack.
 */
export function computeShotSolution(
  targetX: number,
  targetY: number,
  targetZ: number,
): AimSolution {
  const clampedX = Math.max(-2.6, Math.min(2.6, targetX));
  const clampedY = Math.max(0.45, Math.min(4.2, targetY));
  const clampedZ = Math.max(-4.0, Math.min(-1.4, targetZ));

  const dx = clampedX - CANNON_PIVOT.x;
  const dz = clampedZ - CANNON_PIVOT.z;
  const horizDist = Math.max(0.5, Math.hypot(dx, dz));
  const yaw = Math.atan2(dx, -dz);

  // Estimate travel time along horizontal distance, solving for ballistic vy
  const travelTime = Math.max(0.12, horizDist / SHOT_SPEED);
  const approxDirY =
    (clampedY - CANNON_PIVOT.y - 0.5 * GRAVITY * travelTime * travelTime) / horizDist;
  const pitch = Math.max(0.03, Math.min(0.68, Math.atan(approxDirY)));

  const dirX = Math.sin(yaw) * Math.cos(pitch);
  const dirY = Math.sin(pitch);
  const dirZ = -Math.cos(yaw) * Math.cos(pitch);

  const muzzle = {
    x: CANNON_PIVOT.x + dirX * CANNON_BARREL_LEN,
    y: CANNON_PIVOT.y + dirY * CANNON_BARREL_LEN,
    z: CANNON_PIVOT.z + dirZ * CANNON_BARREL_LEN,
  };

  // Refine vy exactly from muzzle to target
  const mDx = clampedX - muzzle.x;
  const mDy = clampedY - muzzle.y;
  const mDz = clampedZ - muzzle.z;
  const mHoriz = Math.max(0.3, Math.hypot(mDx, mDz));
  const mSpeedH = SHOT_SPEED * Math.cos(pitch * 0.45);
  const dt = mHoriz / mSpeedH;
  const vx = (mDx / mHoriz) * mSpeedH;
  const vz = (mDz / mHoriz) * mSpeedH;
  const vy = (mDy - 0.5 * GRAVITY * dt * dt) / dt;

  const previewPoints: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * Math.min(0.28, dt * 0.72);
    previewPoints.push({
      x: muzzle.x + vx * t,
      y: muzzle.y + vy * t + 0.5 * GRAVITY * t * t,
      z: muzzle.z + vz * t,
    });
  }

  return {
    yaw,
    pitch,
    muzzle,
    velocity: { vx, vy, vz },
    previewPoints,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class BellglassSimulation {
  readonly stage: StageDef;
  readonly platforms: PlatformDef[];
  readonly pieces: SimPiece[];
  readonly balls: SimBall[] = [];
  readonly events: SimEvent[] = [];

  shotsLeft: number;
  shotsUsed = 0;
  shotKnockdowns = 0;
  outcome: 'playing' | 'won' | 'lost' = 'playing';
  private nextBallId = 1;
  private shotElapsed = 0;
  private settleGrace = 0;

  constructor(stage: StageDef) {
    this.stage = stage;
    this.platforms = stage.platforms.map((p) => ({ ...p }));
    this.shotsLeft = stage.maxShots;
    this.pieces = stage.pieces.map((p) => ({
      id: p.id,
      kind: p.kind,
      isTarget: p.isTarget,
      colorVariant: p.colorVariant,
      x: p.x,
      y: p.y,
      z: p.z,
      w: p.w,
      h: p.h,
      d: p.d,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      wx: 0,
      wy: 0,
      wz: 0,
      mass: massForPiece(p),
      restitution: p.kind === 'tin_can' ? 0.55 : p.kind === 'cone_cap' ? 0.5 : 0.35,
      awake: false,
      cleared: false,
      hitSand: false,
      flashTimer: 0,
    }));
  }

  consumeEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = [...this.events];
    this.events.length = 0;
    return out;
  }

  getSnapshot(): SimHudSnapshot {
    const targets = this.pieces.filter((p) => p.isTarget);
    const targetsCleared = targets.filter((p) => p.cleared).length;
    const waitingToSettle =
      this.outcome === 'playing' &&
      this.shotsLeft === 0 &&
      (this.balls.some((b) => b.active) || this.hasMovingPieces());

    return {
      stageId: this.stage.id,
      shotsLeft: this.shotsLeft,
      shotsUsed: this.shotsUsed,
      maxShots: this.stage.maxShots,
      par: this.stage.par,
      targetsCleared,
      targetsTotal: targets.length,
      shotKnockdowns: this.shotKnockdowns,
      waitingToSettle,
      outcome: this.outcome,
    };
  }

  fireAt(targetX: number, targetY: number, targetZ: number): AimSolution | null {
    if (this.outcome !== 'playing' || this.shotsLeft <= 0) return null;
    // Allow rapid arcade firing once the previous ball is far or cleared, or even overlap shots cleanly
    const sol = computeShotSolution(targetX, targetY, targetZ);
    this.shotsLeft -= 1;
    this.shotsUsed += 1;
    this.shotKnockdowns = 0;
    this.shotElapsed = 0;
    this.settleGrace = 0.65;

    this.balls.push({
      id: this.nextBallId++,
      x: sol.muzzle.x,
      y: sol.muzzle.y,
      z: sol.muzzle.z,
      vx: sol.velocity.vx,
      vy: sol.velocity.vy,
      vz: sol.velocity.vz,
      spinX: -12,
      spinY: (sol.velocity.vx > 0 ? -1 : 1) * 4,
      spinZ: 0,
      age: 0,
      active: true,
      trail: [{ ...sol.muzzle }],
    });

    this.events.push({ type: 'launch', yaw: sol.yaw, pitch: sol.pitch });
    return sol;
  }

  step(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    if (dt <= 0) return;

    const substeps = Math.max(2, Math.ceil((dt - 1e-6) * 120));
    const subDt = dt / substeps;
    for (let s = 0; s < substeps; s++) {
      this.substep(subDt);
    }

    if (this.outcome === 'playing') {
      this.shotElapsed += dt;
      this.settleGrace = Math.max(0, this.settleGrace - dt);

      const targets = this.pieces.filter((p) => p.isTarget);
      if (targets.length > 0 && targets.every((p) => p.cleared)) {
        this.outcome = 'won';
        this.events.push({ type: 'outcome', outcome: 'won' });
      } else if (this.shotsLeft === 0 && this.settleGrace <= 0) {
        const activeBalls = this.balls.some((b) => b.active);
        const movingPieces = this.hasMovingPieces();
        if ((!activeBalls && !movingPieces) || this.shotElapsed >= 4.0) {
          this.outcome = 'lost';
          this.events.push({ type: 'outcome', outcome: 'lost' });
        }
      }
    }
  }

  private hasMovingPieces(): boolean {
    for (const p of this.pieces) {
      if (!p.awake) continue;
      const speedSq = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz;
      const spinSq = p.wx * p.wx + p.wy * p.wy + p.wz * p.wz;
      if (speedSq > 0.06 || spinSq > 0.18 || Math.abs(p.vy) > 0.15) {
        return true;
      }
    }
    return false;
  }

  private substep(dt: number): void {
    // 1. Update balls
    for (const ball of this.balls) {
      if (!ball.active) continue;
      ball.age += dt;
      ball.vy += GRAVITY * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;

      // Record short tracer trail
      const last = ball.trail[ball.trail.length - 1];
      if (!last || Math.hypot(ball.x - last.x, ball.y - last.y, ball.z - last.z) > 0.14) {
        ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
        if (ball.trail.length > 14) ball.trail.shift();
      }

      // Platform top collision for balls (so loose balls can roll across platforms into next column!)
      for (const plat of this.platforms) {
        const halfW = plat.w * 0.5;
        const halfD = plat.d * 0.5;
        if (
          ball.x + BALL_RADIUS > plat.x - halfW &&
          ball.x - BALL_RADIUS < plat.x + halfW &&
          ball.z + BALL_RADIUS > plat.z - halfD &&
          ball.z - BALL_RADIUS < plat.z + halfD
        ) {
          if (ball.y - BALL_RADIUS < plat.y && ball.y > plat.y - 0.3 && ball.vy < 0) {
            ball.y = plat.y + BALL_RADIUS;
            ball.vy = Math.abs(ball.vy) > 2.2 ? -ball.vy * 0.42 : 0;
            ball.vx *= 0.94;
            ball.vz *= 0.94;
          } else if (ball.y < plat.y - 0.04) {
            // Side bounce off striped platform front/side wall
            const dxL = Math.abs(ball.x - (plat.x - halfW));
            const dxR = Math.abs(ball.x - (plat.x + halfW));
            const dzF = Math.abs(ball.z - (plat.z + halfD));
            const minD = Math.min(dxL, dxR, dzF);
            if (minD === dzF && ball.vz < 0) {
              ball.z = plat.z + halfD + BALL_RADIUS;
              ball.vz = -ball.vz * 0.45;
            } else if (minD === dxL && ball.vx > 0) {
              ball.x = plat.x - halfW - BALL_RADIUS;
              ball.vx = -ball.vx * 0.45;
            } else if (minD === dxR && ball.vx < 0) {
              ball.x = plat.x + halfW + BALL_RADIUS;
              ball.vx = -ball.vx * 0.45;
            }
          }
        }
      }

      // Sand floor collision for balls
      if (ball.y - BALL_RADIUS <= SAND_Y) {
        ball.y = SAND_Y + BALL_RADIUS;
        if (ball.vy < -1.8) {
          this.events.push({
            type: 'sand_land',
            material: 'sand',
            intensity: Math.min(1, Math.abs(ball.vy) / 10),
            x: ball.x,
            y: SAND_Y,
            z: ball.z,
            pan: clamp(ball.x / 3.2, -0.85, 0.85),
          });
        }
        ball.vy = Math.abs(ball.vy) > 2.5 ? -ball.vy * 0.32 : 0;
        ball.vx *= Math.pow(0.28, dt);
        ball.vz *= Math.pow(0.28, dt);
      }

      // Ball vs Stack Pieces
      for (const piece of this.pieces) {
        this.collideBallWithPiece(ball, piece);
      }

      const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
      if (ball.age > 3.6 || ball.z < -12 || ball.z > 6 || (ball.age > 0.7 && speed < 0.25)) {
        ball.active = false;
      }
    }

    // 2. Wake pieces whose lower support has moved away or tilted
    this.propagateSupportWake();

    // 3. Advance awake pieces + tipping + platform/sand support
    for (const p of this.pieces) {
      if (p.flashTimer > 0) p.flashTimer = Math.max(0, p.flashTimer - dt);
      if (!p.awake) continue;

      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      p.rx += p.wx * dt;
      p.ry += p.wy * dt;
      p.rz += p.wz * dt;

      // Air damping on spin
      p.wx *= Math.pow(0.45, dt);
      p.wy *= Math.pow(0.55, dt);
      p.wz *= Math.pow(0.45, dt);

      // Tin cans skid & roll smoothly on rims
      const isCan = p.kind === 'tin_can';

      // Check support from striped platforms
      const plat = this.findPlatformUnder(p);
      if (plat && p.y - p.h * 0.5 <= plat.y + 0.03 && p.y > plat.y - 0.15) {
        const overhangX = Math.abs(p.x - plat.x) - (plat.w * 0.5 - 0.05);
        const overhangZ = Math.abs(p.z - plat.z) - (plat.d * 0.5 - 0.05);

        if (overhangX <= 0 && overhangZ <= 0) {
          if (p.vy < 0) p.vy = -p.vy * (isCan ? 0.22 : 0.12);
          p.y = plat.y + p.h * 0.5;
          const slideDamp = isCan ? 0.36 : 0.18;
          p.vx *= Math.pow(slideDamp, dt);
          p.vz *= Math.pow(slideDamp, dt);
          // Gradually flatten small tilts if resting squarely on platform
          if (Math.abs(p.rz) < 0.32 && Math.abs(p.rx) < 0.32) {
            p.rx *= Math.pow(0.18, dt);
            p.rz *= Math.pow(0.18, dt);
          } else {
            // Steep tilt continues tipping over!
            p.wz -= Math.sign(p.rz || 0.01) * 5.2 * dt;
            p.wx += Math.sign(p.rx || 0.01) * 5.2 * dt;
          }
        } else {
          // Center of mass extends past platform edge -> lean, slide, and tumble off!
          const dirX = p.x - plat.x;
          const dirZ = p.z - plat.z;
          if (overhangX > 0) {
            p.vx += Math.sign(dirX) * 5.8 * dt;
            p.wz -= Math.sign(dirX) * 9.5 * dt;
          }
          if (overhangZ > 0) {
            p.vz += Math.sign(dirZ) * 5.8 * dt;
            p.wx += Math.sign(dirZ) * 9.5 * dt;
          }
        }
      }

      // Check support from lower pieces
      this.resolvePieceSupport(p, dt);

      // Golden sand floor settling
      const approxRadiusY = Math.max(p.h * 0.42, p.w * 0.36);
      const settleHalfH =
        Math.abs(Math.sin(p.rz)) > 0.55 || Math.abs(Math.sin(p.rx)) > 0.55
          ? approxRadiusY
          : p.h * 0.5;

      if (p.y - settleHalfH <= SAND_Y) {
        p.y = SAND_Y + settleHalfH;
        if (!p.hitSand && p.vy < -1.5) {
          p.hitSand = true;
          this.events.push({
            type: 'sand_land',
            material: materialForKind(p.kind),
            intensity: Math.min(1, Math.abs(p.vy) / 10),
            x: p.x,
            y: SAND_Y,
            z: p.z,
            pan: clamp(p.x / 3.2, -0.85, 0.85),
          });
        }
        p.vy = Math.abs(p.vy) > 2.4 ? -p.vy * 0.22 : 0;
        const sandFriction = isCan ? 0.16 : 0.08;
        p.vx *= Math.pow(sandFriction, dt);
        p.vz *= Math.pow(sandFriction, dt);
        p.wx *= Math.pow(0.08, dt);
        p.wy *= Math.pow(0.08, dt);
        p.wz *= Math.pow(0.08, dt);
      }

      // Check if marked target has left all platforms
      if (p.isTarget && !p.cleared) {
        const overAny = this.isOverAnyPlatform(p.x, p.z, 0.04);
        const minPlatTop = this.platforms.reduce((m, pl) => Math.min(m, pl.y), 0.65);
        if (!overAny || p.y < minPlatTop - 0.2) {
          p.cleared = true;
          this.shotKnockdowns += 1;
          const remaining = this.pieces.filter((q) => q.isTarget && !q.cleared).length;
          const total = this.pieces.filter((q) => q.isTarget).length;
          this.events.push({
            type: 'target_cleared',
            remaining,
            total,
            combo: this.shotKnockdowns,
            x: p.x,
            y: p.y,
            z: p.z,
          });
        }
      }
    }

    // 4. Piece-vs-piece lateral collision & rotating beam sweep!
    for (let i = 0; i < this.pieces.length; i++) {
      for (let j = i + 1; j < this.pieces.length; j++) {
        this.collidePieces(this.pieces[i], this.pieces[j]);
      }
    }
  }

  private isOverAnyPlatform(x: number, z: number, margin = 0): boolean {
    return this.platforms.some(
      (pl) =>
        Math.abs(x - pl.x) <= pl.w * 0.5 + margin &&
        Math.abs(z - pl.z) <= pl.d * 0.5 + margin,
    );
  }

  private findPlatformUnder(p: SimPiece): PlatformDef | null {
    let best: PlatformDef | null = null;
    for (const pl of this.platforms) {
      if (
        Math.abs(p.x - pl.x) <= pl.w * 0.5 + 0.22 &&
        Math.abs(p.z - pl.z) <= pl.d * 0.5 + 0.22
      ) {
        if (!best || pl.y > best.y) best = pl;
      }
    }
    return best;
  }

  private propagateSupportWake(): void {
    // Any sleeping piece directly above an awake piece that has displaced/tilted wakes immediately!
    let changed = true;
    while (changed) {
      changed = false;
      for (const upper of this.pieces) {
        if (upper.awake) continue;
        const upperBottom = upper.y - upper.h * 0.5;
        // Check if on a platform directly
        const directlyOnPlat = this.platforms.some(
          (pl) =>
            Math.abs(upperBottom - pl.y) < 0.08 &&
            Math.abs(upper.x - pl.x) <= pl.w * 0.5 &&
            Math.abs(upper.z - pl.z) <= pl.d * 0.5,
        );
        if (directlyOnPlat) continue;

        // Check supporting piece below
        let hasSolidSupport = false;
        for (const lower of this.pieces) {
          if (lower === upper) continue;
          const lowerTop = lower.y + lower.h * 0.5;
          if (
            Math.abs(upperBottom - lowerTop) < 0.14 &&
            Math.abs(upper.x - lower.x) < (upper.w + lower.w) * 0.48 &&
            Math.abs(upper.z - lower.z) < (upper.d + lower.d) * 0.48
          ) {
            if (!lower.awake || (Math.abs(lower.vx) + Math.abs(lower.vy) + Math.abs(lower.vz) < 0.25 && Math.abs(lower.rz) < 0.14 && Math.abs(lower.rx) < 0.14)) {
              hasSolidSupport = true;
              break;
            }
          }
        }

        if (!hasSolidSupport) {
          upper.awake = true;
          // Give slight leaning tip toward nearest displaced lower neighbor
          for (const lower of this.pieces) {
            if (lower === upper || !lower.awake) continue;
            if (
              Math.abs(upper.y - lower.y) < 1.2 &&
              Math.abs(upper.x - lower.x) < (upper.w + lower.w) * 0.65
            ) {
              const dx = upper.x - lower.x;
              if (Math.abs(dx) > 0.04) {
                upper.wz -= Math.sign(dx) * 1.4;
                upper.vx += Math.sign(dx) * 0.45;
              } else {
                upper.vx += lower.vx * 0.25;
                upper.vz += lower.vz * 0.25;
              }
              break;
            }
          }
          changed = true;
        }
      }
    }
  }

  private resolvePieceSupport(upper: SimPiece, dt: number): void {
    const upperBottom = upper.y - upper.h * 0.5;
    for (const lower of this.pieces) {
      if (lower === upper) continue;
      if (lower.y >= upper.y) continue;
      const lowerTop = lower.y + lower.h * 0.5;
      const overlapY = lowerTop - upperBottom;
      if (overlapY > -0.04 && overlapY < 0.22) {
        const reachX = upper.w * 0.45 + lower.w * 0.48;
        const reachZ = upper.d * 0.45 + lower.d * 0.48;
        const dx = upper.x - lower.x;
        const dz = upper.z - lower.z;
        if (Math.abs(dx) < reachX && Math.abs(dz) < reachZ) {
          if (upper.vy < lower.vy) {
            upper.y = lowerTop + upper.h * 0.5;
            upper.vy = lower.vy;
            upper.vx += (lower.vx - upper.vx) * 2.5 * dt;
            upper.vz += (lower.vz - upper.vz) * 2.5 * dt;
          }
          // Off-center overhang tipping on top of narrow support
          if (Math.abs(dx) > lower.w * 0.44) {
            upper.vx += Math.sign(dx) * 4.2 * dt;
            upper.wz -= Math.sign(dx) * 6.8 * dt;
          }
          if (Math.abs(dz) > lower.d * 0.44) {
            upper.vz += Math.sign(dz) * 4.2 * dt;
            upper.wx += Math.sign(dz) * 6.8 * dt;
          }
        }
      }
    }
  }

  private collideBallWithPiece(ball: SimBall, p: SimPiece): void {
    // Transform ball relative to piece yaw (for rotated beams!)
    const relX = ball.x - p.x;
    const relY = ball.y - p.y;
    const relZ = ball.z - p.z;
    const cosY = Math.cos(-p.ry);
    const sinY = Math.sin(-p.ry);
    const localX = relX * cosY - relZ * sinY;
    const localZ = relX * sinY + relZ * cosY;

    const halfW = p.w * 0.5;
    const halfH = p.h * 0.5;
    const halfD = p.d * 0.5;

    const cx = clamp(localX, -halfW, halfW);
    const cy = clamp(relY, -halfH, halfH);
    const cz = clamp(localZ, -halfD, halfD);

    const dx = localX - cx;
    const dy = relY - cy;
    const dz = localZ - cz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq > BALL_RADIUS * BALL_RADIUS) return;

    const dist = Math.sqrt(distSq) || 0.001;
    const lnx = dx / dist;
    const ny = dy / dist;
    const lnz = dz / dist;

    // Rotate normal back to world space
    const cosP = Math.cos(p.ry);
    const sinP = Math.sin(p.ry);
    const nx = lnx * cosP - lnz * sinP;
    const nz = lnx * sinP + lnz * cosP;

    const overlap = BALL_RADIUS - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;
    ball.z += nz * overlap;

    // Relative velocity
    const rvx = ball.vx - p.vx;
    const rvy = ball.vy - p.vy;
    const rvz = ball.vz - p.vz;
    const vn = rvx * nx + rvy * ny + rvz * nz;
    if (vn >= 0) return;

    p.awake = true;
    p.flashTimer = 0.09;

    const ballMass = 1.35;
    const impulse = (-(1 + p.restitution) * vn) / (1 / ballMass + 1 / p.mass);

    // Ball deflects cleanly so loose balls can roll into adjacent columns
    ball.vx += (impulse / ballMass) * nx;
    ball.vy += (impulse / ballMass) * ny;
    ball.vz += (impulse / ballMass) * nz;
    // Preserve lively horizontal ricochet
    ball.vx *= 0.9;
    ball.vz *= 0.85;

    // Piece impulse (heavy punch + slight upward lift to unstick cleanly)
    const punchScale = p.kind === 'tin_can' ? 1.35 : p.kind === 'wood_beam' ? 1.15 : 1.08;
    p.vx -= (impulse / p.mass) * nx * punchScale;
    p.vy -= (impulse / p.mass) * ny * punchScale;
    p.vz -= (impulse / p.mass) * nz * punchScale;

    if (p.kind === 'tin_can') {
      // Cans skid & ring dramatically!
      p.vy += 1.1;
    }

    // Torque from hit offset: especially strong for side hits on long wood_beams & corners!
    const armX = clamp(localX / Math.max(0.25, halfW), -1, 1);
    const armY = clamp(relY / Math.max(0.25, halfH), -1, 1);
    if (p.kind === 'wood_beam') {
      // Off-center front hit spins beam around Y and sweeps neighbors!
      p.wy += armX * Math.abs(impulse) * 0.85;
      p.wz -= armX * Math.abs(impulse) * 0.45;
      p.wx -= Math.abs(impulse) * 0.25;
    } else {
      p.wy += armX * impulse * -0.35;
      p.wz -= (armX * 0.45 - armY * nx * 0.65) * Math.abs(impulse) * 0.55;
      p.wx += (nz * armY * 0.7 - 0.35) * Math.abs(impulse) * 0.5;
    }

    const intensity = clamp(Math.abs(vn) / 14, 0.2, 1);
    this.events.push({
      type: 'hit',
      material: materialForKind(p.kind),
      intensity,
      x: ball.x - nx * BALL_RADIUS,
      y: ball.y - ny * BALL_RADIUS,
      z: ball.z - nz * BALL_RADIUS,
      pan: clamp(p.x / 3.2, -0.85, 0.85),
      pieceId: p.id,
    });
  }

  private collidePieces(a: SimPiece, b: SimPiece): void {
    if (!a.awake && !b.awake) return;

    // Account for yaw rotation on beams via enlarged horizontal sweep envelope when spinning!
    const aSpinBoost = a.kind === 'wood_beam' ? Math.abs(Math.sin(a.ry)) * a.w * 0.38 : 0;
    const bSpinBoost = b.kind === 'wood_beam' ? Math.abs(Math.sin(b.ry)) * b.w * 0.38 : 0;

    // Also project tilted tall column reach laterally (so tall columns topple across twin-platform gaps!)
    const aTiltX = Math.abs(Math.sin(a.rz)) * a.h * 0.42;
    const bTiltX = Math.abs(Math.sin(b.rz)) * b.h * 0.42;

    const halfAW = a.w * 0.5 + aTiltX;
    const halfBW = b.w * 0.5 + bTiltX;
    const halfAD = a.d * 0.5 + aSpinBoost;
    const halfBD = b.d * 0.5 + bSpinBoost;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;

    const ox = halfAW + halfBW - Math.abs(dx);
    const oy = a.h * 0.5 + b.h * 0.5 - Math.abs(dy);
    const oz = halfAD + halfBD - Math.abs(dz);

    if (ox <= 0 || oy <= 0 || oz <= 0) return;

    // Ignore resting vertical stack pairs unless one has significant relative velocity or spin
    const relVx = b.vx - a.vx;
    const relVy = b.vy - a.vy;
    const relVz = b.vz - a.vz;
    const beamSweepSpeed =
      (a.kind === 'wood_beam' ? Math.abs(a.wy) * a.w * 0.35 : 0) +
      (b.kind === 'wood_beam' ? Math.abs(b.wy) * b.w * 0.35 : 0);

    const speed = Math.hypot(relVx, relVy, relVz) + beamSweepSpeed;
    if (oy < ox && oy < oz && speed < 0.4) return;

    if (!a.awake && speed > 0.35) a.awake = true;
    if (!b.awake && speed > 0.35) b.awake = true;

    // Separate along minimum horizontal axis if horizontal collision or spinning beam
    if (ox <= oy && ox <= oz) {
      const sign = dx >= 0 ? 1 : -1;
      const push = ox * 0.5;
      if (a.awake) a.x -= sign * push;
      if (b.awake) b.x += sign * push;
      const transfer = Math.max(2.2, Math.abs(relVx) + beamSweepSpeed * 0.75);
      if (b.awake) {
        b.vx += sign * transfer * 0.55;
        b.wz -= sign * 2.8;
      }
      if (a.awake) {
        a.vx -= sign * transfer * 0.45;
        a.wz += sign * 2.2;
      }
    } else if (oz <= oy) {
      const sign = dz >= 0 ? 1 : -1;
      const push = oz * 0.5;
      if (a.awake) a.z -= sign * push;
      if (b.awake) b.z += sign * push;
      const transfer = Math.max(2.0, Math.abs(relVz) + beamSweepSpeed * 0.85);
      if (b.awake) {
        b.vz += sign * transfer * 0.55;
        b.wx += sign * 2.6;
      }
      if (a.awake) {
        a.vz -= sign * transfer * 0.45;
        a.wx -= sign * 2.0;
      }
    } else {
      // Vertical separation
      const sign = dy >= 0 ? 1 : -1;
      const push = oy * 0.5;
      if (a.awake && b.awake) {
        a.y -= sign * push;
        b.y += sign * push;
      }
    }

    if (speed > 1.8) {
      this.events.push({
        type: 'hit',
        material: materialForKind(b.kind),
        intensity: clamp(speed / 12, 0.15, 0.75),
        x: (a.x + b.x) * 0.5,
        y: (a.y + b.y) * 0.5,
        z: (a.z + b.z) * 0.5,
        pan: clamp((a.x + b.x) * 0.5 / 3.2, -0.85, 0.85),
        pieceId: b.id,
      });
    }
  }
}
