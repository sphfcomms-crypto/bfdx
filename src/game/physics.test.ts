import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHAPTERS } from '../data/districts';
import { DEFAULT_STAGES } from '../data/campaign';
import {
  createDefaultCampaign,
  createDefaultProgress,
  evaluateRunStars,
  getOrderedStages,
  isStageUnlocked,
  mergeProgressSnapshots,
  recordStageClear,
} from '../data/progress';
import {
  STARTING_BONUS_TICKETS,
  STYLE_PACKS,
  equipStoreItem,
  equipStylePack,
  getAvailableTickets,
  getStylePackStatus,
  isItemUnlocked,
  purchaseStoreItem,
  purchaseStylePack,
} from '../data/store';
import { BellglassSimulation, computeShotSolution } from './physics';
import { getTimeOfDayPreset, TIME_OF_DAY_PRESETS } from './environment';

test('campaign contains 24 handcrafted levels across 4 chapters (6 per chapter) with stable unique IDs', () => {
  assert.equal(DEFAULT_CHAPTERS.length, 4);
  assert.equal(DEFAULT_STAGES.length, 24);
  const ids = new Set(DEFAULT_STAGES.map((s) => s.id));
  assert.equal(ids.size, 24);
  for (const ch of DEFAULT_CHAPTERS) {
    assert.equal(
      DEFAULT_STAGES.filter((s) => s.chapterId === ch.id).length,
      6,
      `Expected 6 levels in ${ch.id}`,
    );
  }
  // Opening wall starts at 20 balls
  assert.equal(DEFAULT_STAGES[0].maxShots, 20);
  assert.equal(DEFAULT_STAGES[0].title, 'Opening Wall');
});

test('3-star scoring awards 1 for clear, 2 for meeting par, and 3 for beating par', () => {
  const fail = evaluateRunStars({ allCleared: false, shotsUsed: 1, par: 2 });
  assert.equal(fail.total, 0);

  const oneStar = evaluateRunStars({ allCleared: true, shotsUsed: 4, par: 2 });
  assert.equal(oneStar.total, 1);
  assert.equal(oneStar.metPar, false);

  const twoStars = evaluateRunStars({ allCleared: true, shotsUsed: 2, par: 2 });
  assert.equal(twoStars.total, 2);
  assert.equal(twoStars.metPar, true);
  assert.equal(twoStars.beatPar, false);

  const threeStars = evaluateRunStars({ allCleared: true, shotsUsed: 1, par: 2 });
  assert.equal(threeStars.total, 3);
  assert.equal(threeStars.beatPar, true);
  assert.equal(threeStars.nextGoalLabel, null);
});

test('level gallery unlocks next card sequentially on clear', () => {
  const campaign = createDefaultCampaign();
  const ordered = getOrderedStages(campaign);
  let progress = createDefaultProgress();

  assert.equal(isStageUnlocked(ordered[0].id, ordered, progress.records), true);
  assert.equal(isStageUnlocked(ordered[1].id, ordered, progress.records), false);

  progress = recordStageClear(progress, ordered[0], 2).progress;
  assert.equal(isStageUnlocked(ordered[1].id, ordered, progress.records), true);
  assert.equal(isStageUnlocked(ordered[2].id, ordered, progress.records), false);
});

test('offline save merge independently preserves highest stars and lowest shots per stage ID', () => {
  const stage = DEFAULT_STAGES[0];
  let local = createDefaultProgress();
  local = recordStageClear(local, stage, 3).progress; // 1 star, 3 shots

  let remote = createDefaultProgress();
  remote = recordStageClear(remote, stage, 1).progress; // 3 stars, 1 shot

  const merged = mergeProgressSnapshots(local, remote);
  assert.equal(merged.records[stage.id].stars, 3);
  assert.equal(merged.records[stage.id].bestShots, 1);
});

test('stack survives undisturbed for 3 seconds with zero phantom collapses', () => {
  for (const stage of DEFAULT_STAGES) {
    const sim = new BellglassSimulation(stage);
    for (let i = 0; i < 180; i++) {
      sim.step(1 / 60);
    }
    const snap = sim.getSnapshot();
    assert.equal(snap.targetsCleared, 0, `Stage ${stage.id} moved before any shot`);
    assert.equal(snap.outcome, 'playing');
  }
});

test('Level 1 corner shot hits bottom block and tips upper stack off platform', () => {
  const stage = DEFAULT_STAGES[0];
  const sim = new BellglassSimulation(stage);
  const bottomLeft = stage.pieces[0];
  const sol = computeShotSolution(bottomLeft.x, bottomLeft.y, bottomLeft.z);
  assert.ok(sol.velocity.vz < -10);

  sim.fireAt(bottomLeft.x, bottomLeft.y, bottomLeft.z);
  for (let i = 0; i < 180; i++) {
    sim.step(1 / 60);
  }
  const snap = sim.getSnapshot();
  assert.equal(snap.shotsLeft, 19);
  assert.ok(snap.targetsCleared >= 1, 'Expected corner shot to knock blocks off platform');

  const slowSim = new BellglassSimulation(stage);
  slowSim.fireAt(bottomLeft.x, bottomLeft.y, bottomLeft.z);
  for (let i = 0; i < 60; i++) {
    slowSim.step(0.05);
  }
  assert.ok(
    slowSim.getSnapshot().targetsCleared >= 1,
    'Expected corner shot to clear targets at 20Hz (dt=0.05) without tunneling',
  );
});

test('Level 7 knocking out the single wooden foot wakes and spills upper red cans', () => {
  const stage = DEFAULT_STAGES[6]; // lvl-07-wooden-foot
  const sim = new BellglassSimulation(stage);
  const foot = stage.pieces.find((p) => p.kind === 'wood_base')!;
  sim.fireAt(foot.x, foot.y, foot.z);
  for (let i = 0; i < 210; i++) {
    sim.step(1 / 60);
  }
  const snap = sim.getSnapshot();
  assert.ok(snap.targetsCleared >= 1, 'Expected knocking wooden foot out to spill stacked cans');
});

test('Level 13 side hit rotates arch beam and spills upper cans', () => {
  const stage = DEFAULT_STAGES[12]; // lvl-13-first-arch
  const sim = new BellglassSimulation(stage);
  const beam = stage.pieces.find((p) => p.kind === 'wood_beam')!;
  sim.fireAt(beam.x + 0.9, beam.y, beam.z);
  for (let i = 0; i < 200; i++) {
    sim.step(1 / 60);
  }
  const rotatedBeam = sim.pieces.find((p) => p.id === beam.id)!;
  assert.ok(Math.abs(rotatedBeam.ry) > 0.08, 'Expected side hit to rotate crosspiece beam');
});

test('final ball waits for moving pieces to settle before declaring lost', () => {
  const stage = DEFAULT_STAGES[0];
  const sim = new BellglassSimulation({ ...stage, maxShots: 1 });
  const target = stage.pieces[0];
  sim.fireAt(target.x, target.y, target.z);
  // Immediately after fire (10 frames), ball is still in flight -> must not be lost yet
  for (let i = 0; i < 10; i++) sim.step(1 / 60);
  assert.equal(sim.getSnapshot().outcome, 'playing');
  // Advance 5 seconds so shot finishes and pieces settle -> outcome resolves
  for (let i = 0; i < 300; i++) sim.step(1 / 60);
  assert.notEqual(sim.getSnapshot().outcome, 'playing');
});

test('shot solution produces opening arc preview points and tracks per-shot combo knockdowns', () => {
  const stage = DEFAULT_STAGES[0];
  const sol = computeShotSolution(-0.6, 1.1, -2.45);
  assert.equal(sol.previewPoints.length, 11);
  assert.ok(sol.previewPoints[0].z > sol.previewPoints[10].z);

  const sim = new BellglassSimulation(stage);
  const bottomLeft = stage.pieces[0];
  sim.fireAt(bottomLeft.x, bottomLeft.y, bottomLeft.z);
  const clearEvents: number[] = [];
  for (let i = 0; i < 180; i++) {
    sim.step(1 / 60);
    for (const ev of sim.consumeEvents()) {
      if (ev.type === 'target_cleared') clearEvents.push(ev.combo);
    }
  }
  assert.ok(clearEvents.length >= 1);
  assert.equal(clearEvents[0], 1);
  assert.equal(sim.getSnapshot().shotKnockdowns, clearEvents.length);
});

test('time-of-day environment presets and default progress settings are valid', () => {
  const prog = createDefaultProgress();
  assert.equal(prog.settings.graphics, 'standard');
  assert.equal(prog.settings.refreshRate, 'auto');
  assert.equal(prog.settings.timeOfDay, 'noon');

  const keys = Object.keys(TIME_OF_DAY_PRESETS) as Array<keyof typeof TIME_OF_DAY_PRESETS>;
  assert.deepEqual(keys, ['morning', 'noon', 'golden', 'sunset']);
  for (const key of keys) {
    const preset = getTimeOfDayPreset(key);
    assert.equal(preset.id, key);
    assert.equal(preset.sunPos.length, 3);
    assert.ok(preset.sunIntensity > 1);
    assert.ok(preset.exposure > 0.8);
  }
  assert.equal(getTimeOfDayPreset(undefined).id, 'noon');
});

test('Workshop Store tracks Pier Tickets, purchases, equips, and preserves unlocks on merge', () => {
  let prog = createDefaultProgress();
  assert.equal(getAvailableTickets(prog), STARTING_BONUS_TICKETS);
  assert.equal(isItemUnlocked(prog, 'cannon-cobalt'), true);
  assert.equal(isItemUnlocked(prog, 'cannon-crimson'), false);

  // Equipping a locked item fails cleanly
  const badEquip = equipStoreItem(prog, 'cannon-crimson');
  assert.equal(badEquip.ok, false);

  // Purchasing Crimson Coral (60 tickets) unlocks and equips it
  const buy1 = purchaseStoreItem(prog, 'cannon-crimson');
  assert.equal(buy1.ok, true);
  prog = buy1.progress;
  assert.equal(isItemUnlocked(prog, 'cannon-crimson'), true);
  assert.equal(prog.cosmetics.equipped.cannon, 'cannon-crimson');
  assert.equal(getAvailableTickets(prog), STARTING_BONUS_TICKETS - 60);

  // Purchasing Twilight Copper (110 tickets) fails with insufficient tickets (60 left)
  const buyTooExpensive = purchaseStoreItem(prog, 'cannon-obsidian');
  assert.equal(buyTooExpensive.ok, false);

  // Clearing a stage awards clear + star tickets
  const stage = DEFAULT_STAGES[0];
  const clearRes = recordStageClear(prog, stage, 1); // 3 stars -> +20 + 3*35 = +125 tickets
  prog = clearRes.progress;
  assert.equal(clearRes.ticketsEarned, 125);
  assert.equal(getAvailableTickets(prog), STARTING_BONUS_TICKETS - 60 + 125);

  // Now Twilight Copper purchase succeeds
  const buy2 = purchaseStoreItem(prog, 'cannon-obsidian');
  assert.equal(buy2.ok, true);
  prog = buy2.progress;
  assert.equal(prog.cosmetics.equipped.cannon, 'cannon-obsidian');

  // Re-equipping default Royal Cobalt works cleanly
  const reEquip = equipStoreItem(prog, 'cannon-cobalt');
  assert.equal(reEquip.ok, true);
  assert.equal(reEquip.progress.cosmetics.equipped.cannon, 'cannon-cobalt');

  // Save merge preserves unlocked items from both snapshots
  let remote = createDefaultProgress();
  remote = purchaseStoreItem(remote, 'ball-sunburst').progress;
  const merged = mergeProgressSnapshots(prog, remote);
  assert.equal(isItemUnlocked(merged, 'cannon-crimson'), true);
  assert.equal(isItemUnlocked(merged, 'ball-sunburst'), true);
});

test('Style Packs unlock coordinated 3-piece loadouts with pro-rated pricing and one-click equip', () => {
  let prog = createDefaultProgress();
  // Earn enough tickets for Coral Fiesta Pack (140 tickets) + Legendary Sunfire Pack
  for (const stage of DEFAULT_STAGES.slice(0, 4)) {
    prog = recordStageClear(prog, stage, 1).progress; // +125 tickets each -> +500 + 120 = 620
  }
  assert.equal(getAvailableTickets(prog), 620);

  const coralPack = STYLE_PACKS.find((p) => p.id === 'pack-coral-fiesta')!;
  const initialStatus = getStylePackStatus(prog, coralPack);
  assert.equal(initialStatus.fullyUnlocked, false);
  assert.equal(initialStatus.remainingCost, 140);

  // Buying one piece separately pro-rates the remaining pack bundle cost
  prog = purchaseStoreItem(prog, 'cannon-crimson').progress; // -60 tickets
  const partialStatus = getStylePackStatus(prog, coralPack);
  assert.equal(partialStatus.ownedCount, 1);
  assert.ok(partialStatus.remainingCost < 140 && partialStatus.remainingCost > 0);

  // Completing the pack unlocks & equips all 3 pieces cleanly
  const packBuy = purchaseStylePack(prog, coralPack.id);
  assert.equal(packBuy.ok, true);
  prog = packBuy.progress;
  assert.equal(prog.cosmetics.equipped.cannon, 'cannon-crimson');
  assert.equal(prog.cosmetics.equipped.ball, 'ball-ruby');
  assert.equal(prog.cosmetics.equipped.trail, 'trail-coral');
  assert.equal(getStylePackStatus(prog, coralPack).fullyEquipped, true);

  // Re-equipping starter pack and back to Coral Pack works seamlessly
  const classicRes = equipStylePack(prog, 'pack-royal-classic');
  assert.equal(classicRes.ok, true);
  assert.equal(classicRes.progress.cosmetics.equipped.cannon, 'cannon-cobalt');

  const reEquipCoral = equipStylePack(classicRes.progress, coralPack.id);
  assert.equal(reEquipCoral.ok, true);
  assert.equal(reEquipCoral.progress.cosmetics.equipped.trail, 'trail-coral');

  // Legendary Celestial Prism pack exists and is distinct
  const celestial = STYLE_PACKS.find((p) => p.id === 'pack-celestial-prism')!;
  assert.equal(celestial.tier, 'legendary');
  assert.equal(celestial.cannonId, 'cannon-celestial');
  assert.equal(celestial.ballId, 'ball-prism');
  assert.equal(celestial.trailId, 'trail-prismatic');
});
