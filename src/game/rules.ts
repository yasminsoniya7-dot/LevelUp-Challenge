import type {
  ActiveNode,
  ActiveRunCheckpoint,
  DriftMode,
  EraPalette,
  GamePhase,
  LevelConfig,
  NodeKind,
  PlayfieldBounds,
  StoredProgress,
} from './types';

export const MAX_HEARTS = 3;
export const MAX_LEVEL = 1000;
export const STORAGE_KEY = 'noksha_game_progress_v2';
const LEGACY_STORAGE_KEY = 'noksha_game_progress_v1';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export const ERA_PALETTES: EraPalette[] = [
  { nameBn: 'প্রাথমিক আলপনা', accent: '#f2c14e', secondary: '#2ec4b6', bgInner: '#192d4a', bgMid: '#0e1726' },
  { nameBn: 'নীল সরোবর', accent: '#62a4ff', secondary: '#f2c14e', bgInner: '#132a4d', bgMid: '#0c1628' },
  { nameBn: 'তাম্র প্রহর', accent: '#e7a45c', secondary: '#2ec4b6', bgInner: '#2e2436', bgMid: '#131320' },
  { nameBn: 'পান্না বনানী', accent: '#36d1be', secondary: '#f6dc8d', bgInner: '#113038', bgMid: '#0b1820' },
  { nameBn: 'মায়াবী সন্ধ্যা', accent: '#c792ff', secondary: '#f2c14e', bgInner: '#231f44', bgMid: '#0f1023' },
  { nameBn: 'রক্তিম শিখা', accent: '#f0786c', secondary: '#f6dc8d', bgInner: '#341d2a', bgMid: '#140f19' },
  { nameBn: 'স্বর্ণ শঙ্খ', accent: '#f5cd5b', secondary: '#5b9bff', bgInner: '#1f2e42', bgMid: '#0c1320' },
  { nameBn: 'চন্দ্রালোকে ছন্দ', accent: '#7ce0f5', secondary: '#c792ff', bgInner: '#162c40', bgMid: '#0a1421' },
  { nameBn: 'নক্ষত্র সংহিতা', accent: '#ff9d6e', secondary: '#36d1be', bgInner: '#292038', bgMid: '#0f0e1c' },
  { nameBn: 'মহা মণ্ডল', accent: '#ffe28a', secondary: '#36d1be', bgInner: '#212c47', bgMid: '#090f1d' },
];

const EARLY_LEVEL_NAMES_BN = [
  'প্রথম আলপনা',
  'নীল চক্র',
  'লাল কাঁটার সতর্কতা',
  'পান্না ছন্দ',
  'যুগ্ম সূত্র',
  'স্বর্ণ বৃত্ত',
  'তাম্র ঢাল',
  'জীবন পদ্ম',
  'গভীর তাল',
  'মহাচক্র পরীক্ষা',
  'মায়া নকশা',
  'নক্ষত্র রেখা',
  'সন্ধ্যা ছন্দ',
  'কালো ভ্রম',
  'অক্ষর শৃঙ্খলা',
  'দ্রুত আবর্তন',
  'মিশ্র মণ্ডল',
  'বহুরূপী চক্র',
];

export const ARCHETYPE_INFO_BN: Record<NodeKind, { name: string; desc: string; unlockLevel: number }> = {
  gold: { name: 'স্বর্ণ আলপনা', desc: 'বৃত্ত ছোট হওয়ার আগে একবার ট্যাপ করুন। দ্রুত ট্যাপে নিখুঁত বোনাস।', unlockLevel: 1 },
  azure: { name: 'নীল চক্র', desc: 'কঠিন বর্ম ভাঙতে দ্রুত দুইবার ট্যাপ করুন।', unlockLevel: 2 },
  trap: { name: 'লাল কাঁটা', desc: 'ফাঁদ! ট্যাপ করলে ১ প্রাণ ও কম্বো নষ্ট হবে।', unlockLevel: 3 },
  bonus: { name: 'পান্না তারা', desc: 'সময় ধীর করে এবং ৩ গুণ বোনাস পয়েন্ট দেয়।', unlockLevel: 4 },
  pair: { name: 'যুগ্ম সূত্র', desc: 'যুক্ত জোড়াটিকে সঠিক ক্রমে আগে ১, পরে ২ ট্যাপ করুন।', unlockLevel: 5 },
  iron: { name: 'তাম্র ঢাল', desc: 'তিন স্তরের বর্ম—ভাঙতে পরপর ৩ বার ট্যাপ করুন। বিশাল পয়েন্ট!', unlockLevel: 7 },
  heart: { name: 'জীবন পদ্ম', desc: 'প্রাণ কমে গেলে মাঝে মাঝে আসে; ট্যাপ করলে +১ প্রাণ ফিরে পাবেন।', unlockLevel: 8 },
  ghost: { name: 'মায়া নকশা', desc: 'আসে-যায় করে! উজ্জ্বল থাকা অবস্থায় ট্যাপ করলে ২.৫× পয়েন্ট।', unlockLevel: 10 },
  decoy: { name: 'কালো ভ্রম', desc: 'ভয়ংকর ছদ্ম ফাঁদ! ডবল ক্রস চিহ্ন দেখলে একেবারেই ছোঁবেন না।', unlockLevel: 14 },
  shift: { name: 'বহুরূপী চক্র', desc: 'সোনালি (✓) থাকা অবস্থায় ট্যাপ করুন; লাল কাঁটা (×) হলে থামুন!', unlockLevel: 18 },
};

export function clampLevel(rawLevel: number): number {
  if (!Number.isFinite(rawLevel)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(rawLevel)));
}

export function toBengaliDigits(value: number | string): string {
  const str = typeof value === 'number' ? Math.round(value).toLocaleString('en-US') : value;
  return str.replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function getEraIndex(level: number): number {
  const safe = clampLevel(level);
  return Math.min(ERA_PALETTES.length - 1, Math.floor((safe - 1) / 100));
}

export function getLevelNameBn(level: number): string {
  const safe = clampLevel(level);
  if (safe === MAX_LEVEL) return 'চূড়ান্ত মহা মণ্ডল';
  if (safe <= EARLY_LEVEL_NAMES_BN.length) return EARLY_LEVEL_NAMES_BN[safe - 1];
  const era = ERA_PALETTES[getEraIndex(safe)];
  if (safe % 50 === 0) return `মহাসম্মেলন · ${era.nameBn}`;
  if (safe % 10 === 0) return `মহাচক্র ${toBengaliDigits(safe)}`;
  return `${era.nameBn} ${toBengaliDigits(safe)}`;
}

export function getUnlockedArchetypeAtLevel(level: number): NodeKind | null {
  const safe = clampLevel(level);
  const unlocks: Partial<Record<number, NodeKind>> = {
    2: 'azure',
    3: 'trap',
    4: 'bonus',
    5: 'pair',
    7: 'iron',
    8: 'heart',
    10: 'ghost',
    14: 'decoy',
    18: 'shift',
  };
  return unlocks[safe] ?? null;
}

/**
 * Pure multi-knob difficulty and reward progression curve spanning Levels 1–1000.
 * - Base points scale smoothly across all 1000 levels (100 -> ~90,000+).
 * - Boss levels (every 10th level) increase quota & award double clear bonus.
 * - Lifetimes, spawn interval, simultaneous targets, drift mode, and hazard density intensify.
 */
export function getLevelConfig(rawLevel: number): LevelConfig {
  const level = clampLevel(rawLevel);
  const idx = level - 1;
  const eraIndex = getEraIndex(level);
  const palette = ERA_PALETTES[eraIndex];
  const isBossLevel = level % 10 === 0;
  const isGrandFinale = level === MAX_LEVEL;
  const normalized = idx / (MAX_LEVEL - 1); // 0 .. 1

  // Strongly escalating base points so higher levels reward skill handsomely
  const basePoints =
    100 +
    idx * 45 +
    Math.floor(Math.pow(idx, 1.38) * 1.45) +
    (isBossLevel ? Math.round(60 + idx * 8) : 0);

  // Target quota climbs steadily with logarithmic high-tier smoothing so levels remain brisk yet intense
  const baseQuota = 8 + Math.min(22, Math.floor(idx * 0.55)) + Math.floor(Math.log2(level + 1) * 1.8);
  const targetQuota = Math.min(48, baseQuota + (isBossLevel ? 4 : 0) + (isGrandFinale ? 6 : 0));

  // Ring lifetime shrinks sharply early then approaches a crisp master floor (~1.06s)
  const lifetimeCurve = 3.5 - Math.pow(normalized, 0.34) * 2.38 - (isBossLevel ? 0.08 : 0);
  const nodeLifetime = Number(Math.max(1.06, Math.min(3.5, lifetimeCurve)).toFixed(2));

  // Spawn interval tightens down to 0.38s at master levels
  const intervalCurve = 1.28 - Math.pow(normalized, 0.32) * 0.88 - (isBossLevel ? 0.04 : 0);
  const spawnInterval = Number(Math.max(0.38, Math.min(1.28, intervalCurve)).toFixed(2));

  // Maximum active good nodes on board scales from 2 up to 7
  const maxSimultaneous = Math.min(7, 2 + Math.floor(idx / 5) + (level >= 150 ? 1 : 0) + (level >= 500 ? 1 : 0));

  // Max concurrent traps scales up smoothly while keeping board fair
  const maxTraps = level < 3 ? 0 : Math.min(4, 1 + Math.floor((level - 3) / 14));

  // Slight radius tightening while preserving generous touch-friendly minimum (26px + hitbox allowance)
  const nodeRadius = Number(Math.max(26, 38 - Math.pow(normalized, 0.42) * 12).toFixed(1));

  // Dynamic motion progression
  let driftMode: DriftMode = 'none';
  if (level >= 40) driftMode = 'orbit';
  else if (level >= 15) driftMode = 'figure8';
  else if (level >= 3) driftMode = 'sway';

  const driftAmplitude = level < 3 ? 0 : Number(Math.min(40, 7 + Math.pow(idx, 0.52) * 1.45).toFixed(1));
  const driftSpeed = level < 3 ? 0 : Number(Math.min(3.6, 0.95 + Math.pow(idx, 0.46) * 0.12).toFixed(2));

  // Shift node flip period gets faster at higher levels
  const shiftPeriod = Number(Math.max(0.88, 1.45 - normalized * 0.55).toFixed(2));

  // Progressive archetype weights
  const gold = Math.max(18, Math.round(100 - Math.min(82, idx * 2.2)));
  const azure = level >= 2 ? Math.min(28, 16 + Math.floor((level - 2) * 0.4)) : 0;
  const trap = level >= 3 ? Math.min(26, 10 + Math.floor((level - 3) * 0.35)) : 0;
  const bonus = level >= 4 ? Math.min(10, 7 + Math.floor(level / 120)) : 0;
  const pair = level >= 5 ? Math.min(20, 11 + Math.floor((level - 5) * 0.22)) : 0;
  const iron = level >= 7 ? Math.min(20, 10 + Math.floor((level - 7) * 0.25)) : 0;
  const ghost = level >= 10 ? Math.min(18, 9 + Math.floor((level - 10) * 0.2)) : 0;
  const decoy = level >= 14 ? Math.min(18, 8 + Math.floor((level - 14) * 0.2)) : 0;
  const shift = level >= 18 ? Math.min(18, 9 + Math.floor((level - 18) * 0.18)) : 0;

  const unlockedKinds: NodeKind[] = ['gold'];
  if (azure > 0) unlockedKinds.push('azure');
  if (trap > 0) unlockedKinds.push('trap');
  if (bonus > 0) unlockedKinds.push('bonus');
  if (pair > 0) unlockedKinds.push('pair');
  if (iron > 0) unlockedKinds.push('iron');
  if (level >= 8) unlockedKinds.push('heart');
  if (ghost > 0) unlockedKinds.push('ghost');
  if (decoy > 0) unlockedKinds.push('decoy');
  if (shift > 0) unlockedKinds.push('shift');

  return {
    level,
    nameBn: getLevelNameBn(level),
    eraIndex,
    eraNameBn: palette.nameBn,
    isBossLevel,
    isGrandFinale,
    targetQuota,
    basePoints,
    nodeLifetime,
    spawnInterval,
    maxSimultaneous,
    maxTraps,
    nodeRadius,
    driftAmplitude,
    driftSpeed,
    driftMode,
    shiftPeriod,
    weights: { gold, azure, trap, bonus, pair, iron, ghost, decoy, shift },
    unlockedKinds,
    ringComplexity: Math.min(16, 4 + (level % 12) + Math.floor(eraIndex * 0.4)),
    palette,
  };
}

export function computeComboMultiplier(combo: number): number {
  const safeCombo = Math.max(0, Math.floor(combo));
  if (safeCombo >= 24) return 6;
  if (safeCombo >= 16) return 5;
  if (safeCombo >= 11) return 4;
  if (safeCombo >= 6) return 3;
  if (safeCombo >= 3) return 2;
  return 1;
}

/**
 * Determines whether a shifting node is currently SAFE to tap (gold ✓) or LETHAL (crimson ×).
 */
export function getShiftNodeState(
  age: number,
  shiftPeriod: number,
  offset = 0,
): { isDanger: boolean; flipProgress: number } {
  const safePeriod = Math.max(0.5, shiftPeriod);
  const phase = ((age + offset) / safePeriod) % 2;
  return {
    isDanger: phase >= 1,
    flipProgress: phase % 1, // 0..1 within current state; near 1 signals imminent flip
  };
}

/**
 * Computes opacity curve for ghost fading targets (never completely invisible so play remains fair).
 */
export function getGhostVisibility(age: number, phaseOffset = 0): number {
  const wave = 0.5 + 0.5 * Math.cos(age * 3.1 + phaseOffset);
  return Number((0.26 + wave * 0.74).toFixed(3));
}

export interface HitScoreResult {
  points: number;
  multiplier: number;
  isPerfect: boolean;
}

export function calculateHitScore(params: {
  basePoints: number;
  combo: number;
  lifeRemainingRatio: number;
  kind: Exclude<NodeKind, 'trap' | 'decoy'>;
  isCrackOnly?: boolean;
}): HitScoreResult {
  const { basePoints, combo, lifeRemainingRatio, kind, isCrackOnly = false } = params;
  const multiplier = computeComboMultiplier(combo);
  const clampedRatio = Math.max(0, Math.min(1, lifeRemainingRatio));
  const isPerfect = !isCrackOnly && clampedRatio >= 0.58;

  if (isCrackOnly) {
    return {
      points: Math.round(basePoints * 0.35 * multiplier),
      multiplier,
      isPerfect: false,
    };
  }

  let kindFactor = 1;
  if (kind === 'azure') kindFactor = 1.65;
  else if (kind === 'iron') kindFactor = 2.4;
  else if (kind === 'bonus') kindFactor = 3;
  else if (kind === 'pair') kindFactor = 1.45;
  else if (kind === 'ghost') kindFactor = 2.5;
  else if (kind === 'shift') kindFactor = 2.65;
  else if (kind === 'heart') kindFactor = 1.2;

  const speedBonus = isPerfect ? 1.25 : 1;
  const points = Math.round(basePoints * kindFactor * speedBonus * multiplier);

  return {
    points,
    multiplier,
    isPerfect,
  };
}

export function calculateAccuracy(hits: number, misses: number, trapsHit: number): number {
  const totalAttempts = hits + misses + trapsHit;
  if (totalAttempts <= 0) return 100;
  return Math.round((Math.max(0, hits) / totalAttempts) * 100);
}

export function calculateLevelClearBonus(params: {
  level: number;
  heartsRemaining: number;
  accuracy: number;
  perfectHits: number;
  isBossLevel?: boolean;
}): number {
  const level = clampLevel(params.level);
  const hearts = Math.max(0, Math.min(MAX_HEARTS, Math.floor(params.heartsRemaining)));
  const acc = Math.max(0, Math.min(100, params.accuracy));
  const perf = Math.max(0, Math.floor(params.perfectHits));

  const levelBase = level * 250 + Math.floor(Math.pow(level, 1.3) * 12);
  const heartBonus = hearts * Math.round(150 + level * 15);
  const accuracyBonus = acc >= 95 ? level * 140 : acc >= 80 ? level * 70 : 0;
  const perfectBonus = perf * Math.round(20 + level * 6);
  const bossMultiplier = params.isBossLevel ? 2 : 1;

  return Math.round((levelBase + heartBonus + accuracyBonus + perfectBonus) * bossMultiplier);
}

export function isHazardKind(kind: NodeKind): kind is 'trap' | 'decoy' {
  return kind === 'trap' || kind === 'decoy';
}

export function pickWeightedKind(
  config: LevelConfig,
  randomValue: number,
  options: {
    allowTrap: boolean;
    allowPair: boolean;
    allowHeart?: boolean;
    heartRoll?: number;
  },
): NodeKind {
  // Rare healing lotus chance when player is damaged and level >= 8
  if (options.allowHeart && config.level >= 8 && (options.heartRoll ?? 1) < 0.085) {
    return 'heart';
  }

  const allCandidates: Array<{ kind: NodeKind; weight: number }> = [
    { kind: 'gold', weight: config.weights.gold },
    { kind: 'azure', weight: config.weights.azure },
    { kind: 'trap', weight: options.allowTrap ? config.weights.trap : 0 },
    { kind: 'decoy', weight: options.allowTrap ? config.weights.decoy : 0 },
    { kind: 'bonus', weight: config.weights.bonus },
    { kind: 'pair', weight: options.allowPair ? config.weights.pair : 0 },
    { kind: 'iron', weight: config.weights.iron },
    { kind: 'ghost', weight: config.weights.ghost },
    { kind: 'shift', weight: config.weights.shift },
  ];
  const candidates = allCandidates.filter((c) => c.weight > 0);

  const total = candidates.reduce((acc, c) => acc + c.weight, 0);
  if (total <= 0) return 'gold';

  let cursor = Math.max(0, Math.min(0.999999, randomValue)) * total;
  for (const item of candidates) {
    if (cursor < item.weight) return item.kind;
    cursor -= item.weight;
  }
  return 'gold';
}

export function isSafeSpawnPoint(
  x: number,
  y: number,
  radius: number,
  existing: Pick<ActiveNode, 'x' | 'y' | 'radius' | 'removing'>[],
  bounds: PlayfieldBounds,
  extraGap = 24,
): boolean {
  const minX = bounds.padX + radius;
  const maxX = bounds.width - bounds.padX - radius;
  const minY = bounds.padTop + radius;
  const maxY = bounds.height - bounds.padBottom - radius;

  if (x < minX || x > maxX || y < minY || y > maxY) {
    return false;
  }

  for (const node of existing) {
    if (node.removing) continue;
    const dx = x - node.x;
    const dy = y - node.y;
    const minDist = radius + node.radius + extraGap;
    if (dx * dx + dy * dy < minDist * minDist) {
      return false;
    }
  }

  return true;
}

export function canTapPairNode(
  target: Pick<ActiveNode, 'kind' | 'pairGroupId' | 'pairOrder'>,
  allNodes: Pick<ActiveNode, 'kind' | 'pairGroupId' | 'pairOrder' | 'removing'>[],
): boolean {
  if (target.kind !== 'pair' || target.pairOrder !== 2) return true;
  const partnerStillAlive = allNodes.some(
    (n) =>
      !n.removing &&
      n.kind === 'pair' &&
      n.pairGroupId === target.pairGroupId &&
      n.pairOrder === 1,
  );
  return !partnerStillAlive;
}

export function mapPhaseToBodyState(phase: GamePhase): 'title' | 'playing' | 'paused' | 'gameover' {
  if (phase === 'victory' || phase === 'defeat') return 'gameover';
  return phase;
}

export function defaultStoredProgress(): StoredProgress {
  return {
    bestScore: 0,
    highestLevel: 1,
    lastPlayedLevel: 1,
    bestCombo: 0,
    muted: false,
    activeRun: null,
    levelBestScores: {},
  };
}

export function sanitizeCheckpoint(raw: unknown): ActiveRunCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<ActiveRunCheckpoint>;
  const level = typeof c.level === 'number' && Number.isFinite(c.level) ? clampLevel(c.level) : 0;
  const hearts = typeof c.hearts === 'number' && Number.isFinite(c.hearts) ? Math.floor(c.hearts) : 0;
  if (level < 1 || hearts < 1) return null;

  const cfg = getLevelConfig(level);
  const clearedInLevel =
    typeof c.clearedInLevel === 'number' && Number.isFinite(c.clearedInLevel)
      ? Math.max(0, Math.min(cfg.targetQuota - 1, Math.floor(c.clearedInLevel)))
      : 0;
  const score =
    typeof c.score === 'number' && Number.isFinite(c.score) ? Math.max(0, Math.floor(c.score)) : 0;

  return {
    level,
    score,
    levelScoreEarned:
      typeof c.levelScoreEarned === 'number' && Number.isFinite(c.levelScoreEarned)
        ? Math.max(0, Math.floor(c.levelScoreEarned))
        : 0,
    hearts: Math.min(MAX_HEARTS, hearts),
    combo: typeof c.combo === 'number' && Number.isFinite(c.combo) ? Math.max(0, Math.floor(c.combo)) : 0,
    clearedInLevel,
    totalHits:
      typeof c.totalHits === 'number' && Number.isFinite(c.totalHits) ? Math.max(0, Math.floor(c.totalHits)) : 0,
    perfectHits:
      typeof c.perfectHits === 'number' && Number.isFinite(c.perfectHits)
        ? Math.max(0, Math.floor(c.perfectHits))
        : 0,
    missedNodes:
      typeof c.missedNodes === 'number' && Number.isFinite(c.missedNodes)
        ? Math.max(0, Math.floor(c.missedNodes))
        : 0,
    trapsHit:
      typeof c.trapsHit === 'number' && Number.isFinite(c.trapsHit) ? Math.max(0, Math.floor(c.trapsHit)) : 0,
    elapsedSeconds:
      typeof c.elapsedSeconds === 'number' && Number.isFinite(c.elapsedSeconds)
        ? Math.max(0, Math.round(c.elapsedSeconds))
        : 0,
    savedAt: typeof c.savedAt === 'number' && Number.isFinite(c.savedAt) ? c.savedAt : Date.now(),
  };
}

export function sanitizeStoredProgress(raw: unknown): StoredProgress {
  if (!raw || typeof raw !== 'object') return defaultStoredProgress();
  const parsed = raw as Partial<StoredProgress>;
  const highestLevel =
    typeof parsed.highestLevel === 'number' && Number.isFinite(parsed.highestLevel)
      ? clampLevel(parsed.highestLevel)
      : 1;
  const lastPlayedLevel =
    typeof parsed.lastPlayedLevel === 'number' && Number.isFinite(parsed.lastPlayedLevel)
      ? Math.min(highestLevel, clampLevel(parsed.lastPlayedLevel))
      : highestLevel;

  const levelBestScores: Record<string, number> = {};
  if (parsed.levelBestScores && typeof parsed.levelBestScores === 'object') {
    for (const [k, v] of Object.entries(parsed.levelBestScores)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        levelBestScores[k] = Math.floor(v);
      }
    }
  }

  return {
    bestScore:
      typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
        ? Math.max(0, Math.floor(parsed.bestScore))
        : 0,
    highestLevel,
    lastPlayedLevel,
    bestCombo:
      typeof parsed.bestCombo === 'number' && Number.isFinite(parsed.bestCombo)
        ? Math.max(0, Math.floor(parsed.bestCombo))
        : 0,
    muted: Boolean(parsed.muted),
    activeRun: sanitizeCheckpoint(parsed.activeRun),
    levelBestScores,
  };
}

export function loadStoredProgress(): StoredProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizeStoredProgress(JSON.parse(raw));
    // Seamless migration from v1 save so existing players keep their progress!
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const migrated = sanitizeStoredProgress(JSON.parse(legacyRaw));
      saveStoredProgress(migrated);
      return migrated;
    }
    return defaultStoredProgress();
  } catch {
    return defaultStoredProgress();
  }
}

export function saveStoredProgress(progress: StoredProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}
