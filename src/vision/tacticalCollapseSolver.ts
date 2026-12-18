/**
 * Structural Support-Graph & Cascading Collapse Solver for Mind Sync.
 *
 * Analyzes live 3D stack geometry as a directed support DAG so Mind Sync
 * thinks like an expert human physics player: finding single-support keystones,
 * crossbeam sweepers, and outer corner tippers that topple the maximum number
 * of targets in one clean shot.
 */

import type { PieceKind } from '../data/types';
import type { TacticalTargetHint } from './cognitiveIntentEngine';

export interface ActiveStackPiece {
  id: string;
  kind: PieceKind;
  isTarget: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SolvedCollapseTarget extends TacticalTargetHint {
  cascadeCount: number;
  isKeystone: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Build a structural support dependency DAG from live uncleared stack pieces
 * and recursively compute each piece's transitive cascading collapse impact.
 */
export function solveStructuralTargets(
  pieces: readonly ActiveStackPiece[],
): SolvedCollapseTarget[] {
  const n = pieces.length;
  if (n === 0) return [];

  // adjacency[i] holds indices of pieces resting directly atop piece i
  const dependents: number[][] = Array.from({ length: n }, () => []);
  const supporterCount = new Uint8Array(n);

  for (let upper = 0; upper < n; upper++) {
    const up = pieces[upper];
    const upBottom = up.y - up.h * 0.5;
    const upLeft = up.x - up.w * 0.5;
    const upRight = up.x + up.w * 0.5;

    for (let lower = 0; lower < n; lower++) {
      if (upper === lower) continue;
      const lo = pieces[lower];
      const loTop = lo.y + lo.h * 0.5;
      const verticalGap = upBottom - loTop;

      // Directly resting on lower piece within vertical contact tolerance
      if (verticalGap >= -0.18 && verticalGap <= 0.24) {
        const loLeft = lo.x - lo.w * 0.5;
        const loRight = lo.x + lo.w * 0.5;
        const overlap = Math.min(upRight, loRight) - Math.max(upLeft, loLeft);
        if (overlap > 0.08) {
          dependents[lower].push(upper);
          supporterCount[upper]++;
        }
      }
    }
  }

  // BFS transitive collapse reach for every piece
  const visited = new Uint8Array(n);
  const queue: number[] = [];
  const results: SolvedCollapseTarget[] = [];

  for (let i = 0; i < n; i++) {
    visited.fill(0);
    queue.length = 0;
    visited[i] = 1;
    queue.push(i);

    let cascadeTargets = pieces[i].isTarget ? 1 : 0;
    let totalCollapse = 1;
    let criticalDependents = 0;

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      const deps = dependents[curr];
      for (let k = 0; k < deps.length; k++) {
        const depIdx = deps[k];
        if (visited[depIdx]) continue;
        visited[depIdx] = 1;
        queue.push(depIdx);
        totalCollapse++;
        if (pieces[depIdx].isTarget) {
          cascadeTargets++;
        }
        // Single-support dependency collapses guaranteed when this foot is removed!
        if (supporterCount[depIdx] <= 1) {
          criticalDependents++;
        }
      }
    }

    const p = pieces[i];
    const normX = clamp(p.x / 4.7 + 0.5, 0.05, 0.95);
    const normY = clamp((3.65 - p.y) / (3.65 - 0.58), 0.06, 0.94);

    const cascadeScore = clamp((cascadeTargets + criticalDependents * 0.65) / Math.max(3, Math.min(n, 6)), 0, 1);
    const lowTier = clamp((2.45 - p.y) / 2.05, 0, 1);
    const edgeLeverage = clamp(Math.abs(p.x) / 1.75, 0, 1);
    const beamBonus = p.kind === 'wood_beam' ? 0.16 : 0;
    const isKeystone = cascadeTargets >= 3 || (criticalDependents >= 2 && p.y < 1.8);

    const leverage = clamp(
      cascadeScore * 0.52 +
        lowTier * 0.24 +
        edgeLeverage * 0.16 +
        beamBonus +
        (isKeystone ? 0.12 : 0),
      0.1,
      1,
    );

    const side = p.x < -0.32 ? 'Left' : p.x > 0.32 ? 'Right' : 'Center';
    let roleLabel: string;
    if (p.kind === 'wood_beam' && cascadeTargets >= 2) {
      roleLabel = `Beam ×${cascadeTargets}`;
    } else if (isKeystone) {
      roleLabel = `${side} Key ×${cascadeTargets}`;
    } else if (p.y < 1.32) {
      roleLabel = cascadeTargets > 1 ? `${side} Base ×${cascadeTargets}` : `${side} Corner`;
    } else if (p.y < 2.2) {
      roleLabel = `${side} Mid`;
    } else {
      roleLabel = `${side} Top`;
    }

    results.push({
      id: p.id,
      normX,
      normY,
      leverage,
      isTarget: p.isTarget,
      zoneLabel: roleLabel,
      cascadeCount: Math.max(cascadeTargets, totalCollapse > 1 ? cascadeTargets : 1),
      isKeystone,
    });
  }

  return results;
}
