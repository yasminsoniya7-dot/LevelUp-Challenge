export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type NodeKind =
  | 'gold'   // Level 1+: standard 1-tap lotus
  | 'azure'  // Level 2+: 2-tap sapphire hexagon
  | 'trap'   // Level 3+: crimson thorn hazard (do not tap)
  | 'bonus'  // Level 4+: emerald slow-mo + 3x star
  | 'pair'   // Level 5+: linked 1 -> 2 order pair
  | 'iron'   // Level 7+: 3-tap bronze armored octagon
  | 'heart'  // Level 8+: rare rose lotus heal (+1 heart when < MAX_HEARTS)
  | 'ghost'  // Level 10+: fading crescent target (high reward)
  | 'decoy'  // Level 14+: deceptive dark pulsing diamond trap
  | 'shift'; // Level 18+: alternating safe gold <-> lethal red spinner

export type DriftMode = 'none' | 'sway' | 'figure8' | 'orbit';

export interface ActiveNode {
  id: number;
  kind: NodeKind;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  radius: number;
  age: number;
  maxLife: number;
  hitsRemaining: number;
  maxHits: number;
  rotation: number;
  scale: number;
  hitFlash: number;
  driftPhase: number;
  driftAmp: number;
  driftSpeed: number;
  driftMode: DriftMode;
  /** Linked pair metadata when kind === 'pair' */
  pairGroupId?: number;
  pairOrder?: 1 | 2;
  /** Shift node cycle phase offset */
  shiftOffset?: number;
  shiftPeriod?: number;
  /** Visual state flags for graceful exit animations */
  removing?: boolean;
  removeKind?: 'hit' | 'miss' | 'dodge' | 'crack';
  removeTimer?: number;
}

export interface EraPalette {
  nameBn: string;
  accent: string;
  secondary: string;
  bgInner: string;
  bgMid: string;
}

export interface LevelConfig {
  level: number;
  nameBn: string;
  eraIndex: number;
  eraNameBn: string;
  isBossLevel: boolean;
  isGrandFinale: boolean;
  targetQuota: number;
  basePoints: number;
  nodeLifetime: number;
  spawnInterval: number;
  maxSimultaneous: number;
  maxTraps: number;
  nodeRadius: number;
  driftAmplitude: number;
  driftSpeed: number;
  driftMode: DriftMode;
  shiftPeriod: number;
  weights: {
    gold: number;
    azure: number;
    trap: number;
    bonus: number;
    pair: number;
    iron: number;
    ghost: number;
    decoy: number;
    shift: number;
  };
  unlockedKinds: NodeKind[];
  ringComplexity: number;
  palette: EraPalette;
}

export interface HudSnapshot {
  phase: GamePhase;
  level: number;
  maxLevel: number;
  levelNameBn: string;
  eraNameBn: string;
  isBossLevel: boolean;
  isGrandFinale: boolean;
  score: number;
  bestScore: number;
  highestLevel: number;
  combo: number;
  bestCombo: number;
  multiplier: number;
  hearts: number;
  maxHearts: number;
  clearedInLevel: number;
  targetQuota: number;
  basePoints: number;
  accuracy: number;
  slowMoRemaining: number;
  muted: boolean;
  stageBonus: number;
  perfectHits: number;
  missedNodes: number;
  trapsHit: number;
  elapsedSeconds: number;
  levelScoreEarned: number;
  /** Whether the user has completed a previous level and earned a higher resume state */
  unlockedNewArchetype: NodeKind | null;
}

export interface ActiveRunCheckpoint {
  level: number;
  score: number;
  levelScoreEarned: number;
  hearts: number;
  combo: number;
  clearedInLevel: number;
  totalHits: number;
  perfectHits: number;
  missedNodes: number;
  trapsHit: number;
  elapsedSeconds: number;
  savedAt: number;
}

export interface StoredProgress {
  bestScore: number;
  highestLevel: number;
  lastPlayedLevel: number;
  bestCombo: number;
  muted: boolean;
  /** Persisted mid-run checkpoint so closing/reloading never resets progress */
  activeRun: ActiveRunCheckpoint | null;
  /** Highest score earned on individual levels */
  levelBestScores: Record<string, number>;
}

export interface PlayfieldBounds {
  width: number;
  height: number;
  padX: number;
  padTop: number;
  padBottom: number;
}
