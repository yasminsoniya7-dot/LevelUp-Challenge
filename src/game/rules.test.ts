import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LEVEL,
  calculateAccuracy,
  calculateHitScore,
  calculateLevelClearBonus,
  canTapPairNode,
  clampLevel,
  computeComboMultiplier,
  getEraIndex,
  getGhostVisibility,
  getLevelConfig,
  getShiftNodeState,
  getUnlockedArchetypeAtLevel,
  isHazardKind,
  isSafeSpawnPoint,
  mapPhaseToBodyState,
  pickWeightedKind,
  sanitizeCheckpoint,
  sanitizeStoredProgress,
  toBengaliDigits,
} from './rules';

test('supports 1000 levels with strictly escalating points and harder difficulty', () => {
  assert.equal(MAX_LEVEL, 1000);
  assert.equal(clampLevel(0), 1);
  assert.equal(clampLevel(1500), 1000);

  const l1 = getLevelConfig(1);
  const l7 = getLevelConfig(7);
  const l10 = getLevelConfig(10);
  const l14 = getLevelConfig(14);
  const l18 = getLevelConfig(18);
  const l100 = getLevelConfig(100);
  const l500 = getLevelConfig(500);
  const l1000 = getLevelConfig(1000);

  // Points strictly escalate across milestones
  assert.ok(l7.basePoints > l1.basePoints);
  assert.ok(l10.basePoints > l7.basePoints);
  assert.ok(l100.basePoints > l10.basePoints);
  assert.ok(l500.basePoints > l100.basePoints);
  assert.ok(l1000.basePoints > l500.basePoints);

  // Lifetimes tighten smoothly down to fair floor
  assert.ok(l10.nodeLifetime < l1.nodeLifetime);
  assert.ok(l100.nodeLifetime < l10.nodeLifetime);
  assert.ok(l1000.nodeLifetime <= l500.nodeLifetime);
  assert.ok(l1000.nodeLifetime >= 1.06);

  // Quotas and max simultaneous increase
  assert.ok(l100.targetQuota > l1.targetQuota);
  assert.ok(l1000.targetQuota >= l100.targetQuota);
  assert.ok(l1000.maxSimultaneous > l1.maxSimultaneous);

  // Boss and Grand Finale flags
  assert.equal(l1.isBossLevel, false);
  assert.equal(l10.isBossLevel, true);
  assert.equal(l1000.isBossLevel, true);
  assert.equal(l1000.isGrandFinale, true);

  // Eras span 0..9 across levels 1..1000
  assert.equal(getEraIndex(1), 0);
  assert.equal(getEraIndex(101), 1);
  assert.equal(getEraIndex(1000), 9);

  // All new archetypes unlock cleanly at designated levels
  assert.ok(l7.unlockedKinds.includes('iron'));
  assert.ok(l10.unlockedKinds.includes('ghost'));
  assert.ok(l14.unlockedKinds.includes('decoy'));
  assert.ok(l18.unlockedKinds.includes('shift'));
  assert.equal(getUnlockedArchetypeAtLevel(7), 'iron');
  assert.equal(getUnlockedArchetypeAtLevel(14), 'decoy');
  assert.equal(getUnlockedArchetypeAtLevel(18), 'shift');
});

test('shift node alternates between safe and danger, ghost fades fairly', () => {
  const safeState = getShiftNodeState(0.2, 1.2, 0);
  const dangerState = getShiftNodeState(1.4, 1.2, 0);
  assert.equal(safeState.isDanger, false);
  assert.equal(dangerState.isDanger, true);

  for (let i = 0; i < 20; i++) {
    const v = getGhostVisibility(i * 0.25);
    assert.ok(v >= 0.25 && v <= 1.0);
  }
});

test('combo multiplier steps up to 6x at master streaks', () => {
  assert.equal(computeComboMultiplier(0), 1);
  assert.equal(computeComboMultiplier(3), 2);
  assert.equal(computeComboMultiplier(6), 3);
  assert.equal(computeComboMultiplier(11), 4);
  assert.equal(computeComboMultiplier(16), 5);
  assert.equal(computeComboMultiplier(24), 6);
  assert.equal(computeComboMultiplier(99), 6);
});

test('new node archetype scoring and hazard identification', () => {
  const ironHit = calculateHitScore({ basePoints: 200, combo: 1, lifeRemainingRatio: 0.4, kind: 'iron' });
  const ghostHit = calculateHitScore({ basePoints: 200, combo: 1, lifeRemainingRatio: 0.4, kind: 'ghost' });
  const shiftHit = calculateHitScore({ basePoints: 200, combo: 1, lifeRemainingRatio: 0.4, kind: 'shift' });

  assert.equal(ironHit.points, 480);
  assert.equal(ghostHit.points, 500);
  assert.equal(shiftHit.points, 530);

  assert.equal(isHazardKind('trap'), true);
  assert.equal(isHazardKind('decoy'), true);
  assert.equal(isHazardKind('gold'), false);
  assert.equal(isHazardKind('heart'), false);
});

test('level clear bonus gives 2x multiplier on boss levels', () => {
  const normal = calculateLevelClearBonus({
    level: 9,
    heartsRemaining: 3,
    accuracy: 95,
    perfectHits: 4,
    isBossLevel: false,
  });
  const boss = calculateLevelClearBonus({
    level: 10,
    heartsRemaining: 3,
    accuracy: 95,
    perfectHits: 4,
    isBossLevel: true,
  });
  assert.ok(boss > normal * 1.8);
});

test('weighted picker gates trap/decoy/pair and supports rare heart heals', () => {
  const l20 = getLevelConfig(20);
  for (let i = 0; i < 20; i++) {
    const picked = pickWeightedKind(l20, i / 20, { allowTrap: false, allowPair: false, allowHeart: false });
    assert.notEqual(picked, 'trap');
    assert.notEqual(picked, 'decoy');
    assert.notEqual(picked, 'pair');
  }
  const healed = pickWeightedKind(l20, 0.5, {
    allowTrap: true,
    allowPair: true,
    allowHeart: true,
    heartRoll: 0.01,
  });
  assert.equal(healed, 'heart');
});

test('save and checkpoint sanitization restores active runs cleanly', () => {
  const cp = sanitizeCheckpoint({
    level: 12,
    score: 8400,
    levelScoreEarned: 1200,
    hearts: 2,
    combo: 5,
    clearedInLevel: 7,
    totalHits: 7,
    perfectHits: 3,
    missedNodes: 1,
    trapsHit: 0,
    elapsedSeconds: 18,
    savedAt: 1700000000000,
  });
  assert.ok(cp);
  assert.equal(cp.level, 12);
  assert.equal(cp.clearedInLevel, 7);
  assert.equal(cp.hearts, 2);

  // Dead run checkpoint (0 hearts) is discarded
  assert.equal(sanitizeCheckpoint({ level: 5, hearts: 0, score: 500 }), null);

  const progress = sanitizeStoredProgress({
    bestScore: 55000,
    highestLevel: 25,
    lastPlayedLevel: 24,
    bestCombo: 19,
    muted: false,
    activeRun: cp,
    levelBestScores: { '1': 1250, '12': 8400 },
  });
  assert.equal(progress.highestLevel, 25);
  assert.equal(progress.lastPlayedLevel, 24);
  assert.equal(progress.activeRun?.level, 12);
  assert.equal(progress.levelBestScores['12'], 8400);
});

test('linked pair ordering, spawn safety, and formatting stay accurate', () => {
  const pair1 = { kind: 'pair' as const, pairGroupId: 42, pairOrder: 1 as const, removing: false };
  const pair2 = { kind: 'pair' as const, pairGroupId: 42, pairOrder: 2 as const, removing: false };
  assert.equal(canTapPairNode(pair2, [pair1, pair2]), false);
  assert.equal(canTapPairNode(pair2, [{ ...pair1, removing: true }, pair2]), true);

  const bounds = { width: 800, height: 600, padX: 60, padTop: 90, padBottom: 60 };
  assert.equal(isSafeSpawnPoint(400, 300, 36, [], bounds), true);
  assert.equal(isSafeSpawnPoint(10, 300, 36, [], bounds), false);

  assert.equal(calculateAccuracy(9, 1, 0), 90);
  assert.equal(toBengaliDigits(1000), '১,০০০');
  assert.equal(mapPhaseToBodyState('victory'), 'gameover');
});
