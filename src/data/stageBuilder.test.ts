import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPieceToStage,
  computeRestingCenterY,
  createNewBeachChallenge,
  removePieceFromStage,
  toggleStagePlatformLayout,
} from './stageBuilder';
import { createDefaultCampaign } from './progress';

test('createNewBeachChallenge generates valid stable ID and targets', () => {
  const challenge = createNewBeachChallenge('opening-shores', 6, 25);
  assert.match(challenge.id, /^[a-zA-Z0-9_-]+$/);
  assert.equal(challenge.chapterId, 'opening-shores');
  assert.equal(challenge.platforms.length, 1);
  assert.ok(challenge.pieces.length >= 4);
  assert.ok(challenge.maxShots >= challenge.par);
});

test('addPieceToStage stacks cleanly atop existing pieces without overlap', () => {
  const challenge = createNewBeachChallenge('opening-shores', 6, 25);
  const topBefore = Math.max(
    ...challenge.pieces
      .filter((p) => Math.abs(p.x) < 0.35)
      .map((p) => p.y + p.h * 0.5),
  );
  const updated = addPieceToStage(challenge, 'tin_can_red', 0);
  assert.equal(updated.pieces.length, challenge.pieces.length + 1);
  const added = updated.pieces[updated.pieces.length - 1];
  assert.equal(added.kind, 'tin_can');
  assert.ok(Math.abs(added.y - added.h * 0.5 - topBefore) < 0.002);
});

test('computeRestingCenterY sits directly on platform when column is empty', () => {
  const challenge = createNewBeachChallenge('twin-pedestals', 6, 25);
  assert.equal(challenge.platforms.length, 2);
  const pos = computeRestingCenterY(
    { platforms: challenge.platforms, pieces: [] },
    -1.15,
    0.54,
    0.74,
  );
  assert.ok(Math.abs(pos.y - (challenge.platforms[0].y + 0.37)) < 0.002);
});

test('toggleStagePlatformLayout switches between single and twin striped pedestals', () => {
  const campaign = createDefaultCampaign();
  const stage1 = campaign.stages[0];
  const twin = toggleStagePlatformLayout(stage1, 'twin');
  assert.equal(twin.platforms.length, 2);
  const backSingle = toggleStagePlatformLayout(twin, 'single');
  assert.equal(backSingle.platforms.length, 1);
});

test('removePieceFromStage never removes the last remaining piece', () => {
  const challenge = createNewBeachChallenge('opening-shores', 6, 25);
  let current = challenge;
  for (const p of challenge.pieces) {
    current = removePieceFromStage(current, p.id);
  }
  assert.equal(current.pieces.length, 1);
});
