import { NokshaAudio } from './audio';
import {
  MAX_HEARTS,
  MAX_LEVEL,
  calculateAccuracy,
  calculateHitScore,
  calculateLevelClearBonus,
  canTapPairNode,
  clampLevel,
  computeComboMultiplier,
  getGhostVisibility,
  getLevelConfig,
  getShiftNodeState,
  getUnlockedArchetypeAtLevel,
  isHazardKind,
  isSafeSpawnPoint,
  pickWeightedKind,
  toBengaliDigits,
} from './rules';
import type {
  ActiveNode,
  ActiveRunCheckpoint,
  GamePhase,
  HudSnapshot,
  LevelConfig,
  NodeKind,
  PlayfieldBounds,
  StoredProgress,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'diamond' | 'ring';
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext: string;
  life: number;
  maxLife: number;
  color: string;
  scale: number;
}

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  phase: number;
}

const PARTICLE_POOL_SIZE = 160;
const FLOAT_POOL_SIZE = 28;
const MOTE_COUNT = 34;

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onProgressPersist: (progress: StoredProgress) => void;
}

export class NokshaEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private audio: NokshaAudio;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private grainPattern: CanvasPattern | null = null;
  private bgCanvas: HTMLCanvasElement | null = null;
  private cachedEraIndex = -1;
  private resizeObserver: ResizeObserver | null = null;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private globalTime = 0;

  // Game & persistent progression state
  private phase: GamePhase = 'title';
  private level = 1;
  private config: LevelConfig = getLevelConfig(1);
  private score = 0;
  private levelScoreEarned = 0;
  private bestScore = 0;
  private highestLevel = 1;
  private lastPlayedLevel = 1;
  private levelBestScores: Record<string, number> = {};
  private savedActiveRun: ActiveRunCheckpoint | null = null;
  private combo = 0;
  private bestCombo = 0;
  private hearts = MAX_HEARTS;
  private clearedInLevel = 0;
  private totalHits = 0;
  private perfectHits = 0;
  private missedNodes = 0;
  private trapsHit = 0;
  private stageBonus = 0;
  private elapsedSeconds = 0;
  private slowMoRemaining = 0;
  private lastReportedSlowTenths = -1;

  // Entities & timers
  private nodes: ActiveNode[] = [];
  private nextNodeId = 1;
  private nextPairGroupId = 1;
  private spawnTimer = 0.55;
  private hitstopTimer = 0;
  private trauma = 0;
  private damageFlash = 0;
  private bonusFlash = 0;
  private healFlash = 0;
  private defeatBeatTimer = 0;
  private pendingOutcome: 'victory' | 'defeat' | null = null;

  // Pointer & ambient parallax
  private pointerX = 0;
  private pointerY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private hoveredNodeId: number | null = null;

  // Fixed-capacity pooled buffers (Zero-GC in rAF)
  private particles: Particle[] = [];
  private particleCursor = 0;
  private floats: FloatingText[] = [];
  private floatCursor = 0;
  private motes: AmbientMote[] = [];

  private slowMoBarEl: HTMLElement | null = null;
  private defeatKeyguard = false;

  constructor(
    container: HTMLElement,
    initialProgress: StoredProgress,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.bestScore = initialProgress.bestScore;
    this.highestLevel = clampLevel(initialProgress.highestLevel);
    this.lastPlayedLevel = Math.min(this.highestLevel, clampLevel(initialProgress.lastPlayedLevel));
    this.bestCombo = initialProgress.bestCombo;
    this.levelBestScores = { ...initialProgress.levelBestScores };
    this.savedActiveRun = initialProgress.activeRun;
    this.level = this.savedActiveRun?.level ?? this.lastPlayedLevel;
    this.config = getLevelConfig(this.level);
    this.audio = new NokshaAudio(initialProgress.muted);

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block w-full h-full cursor-crosshair';
    this.canvas.setAttribute('data-testid', 'game-canvas');
    this.canvas.setAttribute('aria-label', 'নকশা খেলার বোর্ড');
    this.canvas.tabIndex = -1;
    this.container.appendChild(this.canvas);

    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D rendering context');
    }
    this.ctx = context;

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        alpha: 0,
        life: 0,
        maxLife: 0.5,
        color: '#f2c14e',
        shape: 'circle',
      });
    }

    for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
      this.floats.push({
        active: false,
        x: 0,
        y: 0,
        vy: -50,
        text: '',
        subtext: '',
        life: 0,
        maxLife: 0.85,
        color: '#f7f3e8',
        scale: 1,
      });
    }

    this.buildGrainPattern();
    this.handleResize();
    this.initMotes();
    this.bindEvents();
    this.emitHud();
    this.startLoop();
  }

  public setSlowMoBarElement(el: HTMLElement | null): void {
    this.slowMoBarEl = el;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getLevel(): number {
    return this.level;
  }

  public getSavedActiveRun(): ActiveRunCheckpoint | null {
    return this.savedActiveRun;
  }

  private buildProgressSnapshot(activeRunOverride?: ActiveRunCheckpoint | null): StoredProgress {
    const activeRun =
      activeRunOverride !== undefined
        ? activeRunOverride
        : this.buildCurrentCheckpointIfActive();
    this.savedActiveRun = activeRun;
    return {
      bestScore: this.bestScore,
      highestLevel: this.highestLevel,
      lastPlayedLevel: this.lastPlayedLevel,
      bestCombo: this.bestCombo,
      muted: this.audio.isMuted(),
      activeRun,
      levelBestScores: { ...this.levelBestScores },
    };
  }

  private buildCurrentCheckpointIfActive(): ActiveRunCheckpoint | null {
    if (this.phase === 'defeat') return null;
    if (this.pendingOutcome === 'defeat') return null;
    if (this.phase === 'victory' || this.pendingOutcome === 'victory') {
      // Save ready-to-play checkpoint at the start of the NEXT unlocked level
      const nextLvl = clampLevel(this.level + 1);
      if (this.level >= MAX_LEVEL) return null;
      return {
        level: nextLvl,
        score: this.score,
        levelScoreEarned: 0,
        hearts: MAX_HEARTS,
        combo: 0,
        clearedInLevel: 0,
        totalHits: 0,
        perfectHits: 0,
        missedNodes: 0,
        trapsHit: 0,
        elapsedSeconds: 0,
        savedAt: Date.now(),
      };
    }
    if ((this.phase === 'playing' || this.phase === 'paused') && this.hearts > 0) {
      return {
        level: this.level,
        score: this.score,
        levelScoreEarned: this.levelScoreEarned,
        hearts: this.hearts,
        combo: this.combo,
        clearedInLevel: this.clearedInLevel,
        totalHits: this.totalHits,
        perfectHits: this.perfectHits,
        missedNodes: this.missedNodes,
        trapsHit: this.trapsHit,
        elapsedSeconds: Math.round(this.elapsedSeconds),
        savedAt: Date.now(),
      };
    }
    return this.savedActiveRun;
  }

  private persistNow(activeRunOverride?: ActiveRunCheckpoint | null): void {
    this.callbacks.onProgressPersist(this.buildProgressSnapshot(activeRunOverride));
  }

  private buildGrainPattern(): void {
    const tile = document.createElement('canvas');
    tile.width = 96;
    tile.height = 96;
    const g = tile.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, 96, 96);
    for (let y = 0; y < 96; y += 2) {
      for (let x = 0; x < 96; x += 2) {
        const v = Math.random();
        if (v > 0.72) {
          g.fillStyle = `rgba(247, 243, 232, ${(v - 0.72) * 0.08})`;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    this.grainPattern = this.ctx.createPattern(tile, 'repeat');
  }

  private initMotes(): void {
    this.motes = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      this.motes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 0.9 + Math.random() * 1.9,
        vy: -8 - Math.random() * 16,
        vx: (Math.random() - 0.5) * 10,
        alpha: 0.14 + Math.random() * 0.34,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private handleResize = (): void => {
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(320, rect.height || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.rebuildBackdropCache(true);

    const bounds = this.getPlayfieldBounds();
    for (const node of this.nodes) {
      node.anchorX = Math.max(bounds.padX + node.radius, Math.min(bounds.width - bounds.padX - node.radius, node.anchorX));
      node.anchorY = Math.max(bounds.padTop + node.radius, Math.min(bounds.height - bounds.padBottom - node.radius, node.anchorY));
    }
  };

  private getPlayfieldBounds(): PlayfieldBounds {
    const compact = this.width < 640;
    return {
      width: this.width,
      height: this.height,
      padX: compact ? 30 : Math.max(72, this.width * 0.12),
      padTop: compact ? 104 : 112,
      padBottom: compact ? 56 : 70,
    };
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointerX = (x / Math.max(1, this.width)) * 2 - 1;
    this.pointerY = (y / Math.max(1, this.height)) * 2 - 1;

    if (this.phase === 'playing') {
      const hit = this.findHitNode(x, y, 11);
      this.hoveredNodeId = hit ? hit.id : null;
      this.canvas.style.cursor = hit ? 'pointer' : 'crosshair';
    } else {
      this.hoveredNodeId = null;
      this.canvas.style.cursor = 'default';
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || this.pendingOutcome) return;
    this.audio.unlock(true);
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const touchAllowance = e.pointerType === 'touch' ? 19 : 12;
    const target = this.findHitNode(x, y, touchAllowance);
    if (target) {
      this.interactWithNode(target);
    }
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.lastTimestamp = 0;
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.persistNow();
      }
    }
  };

  private handlePageHide = (): void => {
    if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'victory') {
      this.persistNow();
    }
  };

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);
    window.addEventListener('beforeunload', this.handlePageHide);
  }

  public destroy(): void {
    if (this.phase === 'playing' || this.phase === 'paused') {
      this.persistNow();
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    window.removeEventListener('beforeunload', this.handlePageHide);
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }

  public startNewGame(startLevel = 1, fromUserGesture = true): void {
    const safeLevel = Math.min(this.highestLevel, clampLevel(startLevel));
    this.audio.unlock(fromUserGesture);
    if (fromUserGesture) this.audio.playStart();
    this.score = 0;
    this.lastPlayedLevel = safeLevel;
    this.beginLevel(safeLevel, true);
  }

  public resumeSavedRun(fromUserGesture = true): void {
    const cp = this.savedActiveRun;
    if (!cp) {
      this.startNewGame(this.lastPlayedLevel, fromUserGesture);
      return;
    }
    this.audio.unlock(fromUserGesture);
    if (fromUserGesture) this.audio.playStart();

    this.level = clampLevel(cp.level);
    this.config = getLevelConfig(this.level);
    this.lastPlayedLevel = this.level;
    this.score = cp.score;
    this.levelScoreEarned = cp.levelScoreEarned;
    this.hearts = Math.max(1, Math.min(MAX_HEARTS, cp.hearts));
    this.combo = cp.combo;
    this.clearedInLevel = Math.min(this.config.targetQuota - 1, cp.clearedInLevel);
    this.totalHits = cp.totalHits;
    this.perfectHits = cp.perfectHits;
    this.missedNodes = cp.missedNodes;
    this.trapsHit = cp.trapsHit;
    this.elapsedSeconds = cp.elapsedSeconds;
    this.stageBonus = 0;
    this.slowMoRemaining = 0;
    this.lastReportedSlowTenths = -1;
    this.nodes = [];
    this.spawnTimer = 0.25;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.damageFlash = 0;
    this.bonusFlash = 0;
    this.healFlash = 0;
    this.pendingOutcome = null;
    this.defeatBeatTimer = 0;
    this.defeatKeyguard = false;
    this.hoveredNodeId = null;
    this.phase = 'playing';
    this.lastTimestamp = 0;

    for (const f of this.floats) f.active = false;
    for (const p of this.particles) p.active = false;
    this.rebuildBackdropCache(false);

    this.spawnWelcomingFirstNode();
    this.canvas.focus();
    this.persistNow();
    this.emitHud();
  }

  public startNextLevel(): void {
    this.audio.unlock(true);
    this.audio.playStart();
    const nextLvl = clampLevel(this.level + 1);
    this.lastPlayedLevel = nextLvl;
    this.beginLevel(nextLvl, false);
  }

  public restartCurrentLevel(): void {
    this.audio.unlock(true);
    this.audio.playStart();
    this.lastPlayedLevel = this.level;
    this.beginLevel(this.level, false, true);
  }

  public togglePause(): void {
    if (this.pendingOutcome) return;
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.persistNow();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTimestamp = 0;
      this.canvas.focus();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    // Keep checkpoint intact so returning to Title NEVER wipes progress!
    if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'victory') {
      this.persistNow();
    }
    this.phase = 'title';
    this.nodes = [];
    this.pendingOutcome = null;
    this.defeatBeatTimer = 0;
    this.hoveredNodeId = null;
    this.damageFlash = 0;
    this.bonusFlash = 0;
    this.healFlash = 0;
    this.trauma = 0;
    this.slowMoRemaining = 0;
    this.canvas.style.cursor = 'default';
    this.emitHud();
  }

  public toggleMute(): boolean {
    const next = this.audio.toggleMute();
    this.persistNow();
    this.emitHud();
    return next;
  }

  private beginLevel(levelNumber: number, resetScore: boolean, deductLevelScore = false): void {
    this.level = clampLevel(levelNumber);
    this.config = getLevelConfig(this.level);
    this.lastPlayedLevel = this.level;

    if (resetScore) {
      this.score = 0;
    } else if (deductLevelScore) {
      this.score = Math.max(0, this.score - this.levelScoreEarned);
    }

    this.levelScoreEarned = 0;
    this.combo = 0;
    this.hearts = MAX_HEARTS;
    this.clearedInLevel = 0;
    this.totalHits = 0;
    this.perfectHits = 0;
    this.missedNodes = 0;
    this.trapsHit = 0;
    this.stageBonus = 0;
    this.elapsedSeconds = 0;
    this.slowMoRemaining = 0;
    this.lastReportedSlowTenths = -1;
    this.nodes = [];
    this.spawnTimer = 0.28;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.damageFlash = 0;
    this.bonusFlash = 0;
    this.healFlash = 0;
    this.pendingOutcome = null;
    this.defeatBeatTimer = 0;
    this.defeatKeyguard = false;
    this.hoveredNodeId = null;
    this.phase = 'playing';
    this.lastTimestamp = 0;

    for (const f of this.floats) f.active = false;
    for (const p of this.particles) p.active = false;
    this.rebuildBackdropCache(false);

    this.spawnWelcomingFirstNode();
    this.canvas.focus();
    this.persistNow();
    this.emitHud();
  }

  private spawnWelcomingFirstNode(): void {
    const x = this.width * 0.5;
    const y = this.height * 0.54;
    const r = this.config.nodeRadius;
    this.nodes.push({
      id: this.nextNodeId++,
      kind: 'gold',
      x,
      y,
      anchorX: x,
      anchorY: y,
      radius: r,
      age: 0,
      maxLife: Math.max(2.0, this.config.nodeLifetime + 0.75),
      hitsRemaining: 1,
      maxHits: 1,
      rotation: 0,
      scale: 0.2,
      hitFlash: 0,
      driftPhase: 0,
      driftAmp: 0,
      driftSpeed: 0,
      driftMode: 'none',
    });
    this.spawnTimer = this.config.spawnInterval * 0.9;
  }

  private findHitNode(x: number, y: number, extraAllowance: number): ActiveNode | null {
    let best: ActiveNode | null = null;
    let bestDistSq = Infinity;
    for (const node of this.nodes) {
      if (node.removing) continue;
      const dx = x - node.x;
      const dy = y - node.y;
      const hitRadius = node.radius + extraAllowance;
      const distSq = dx * dx + dy * dy;
      if (distSq <= hitRadius * hitRadius && distSq < bestDistSq) {
        best = node;
        bestDistSq = distSq;
      }
    }
    return best;
  }

  private applyHazardDamage(node: ActiveNode, label: string): void {
    this.trapsHit += 1;
    this.combo = 0;
    this.hearts = Math.max(0, this.hearts - 1);
    node.removing = true;
    node.removeKind = 'hit';
    node.removeTimer = 0.26;
    node.hitFlash = 1;
    this.hitstopTimer = 0.055;
    this.trauma = Math.min(1, this.trauma + 0.68);
    this.damageFlash = 0.74;
    this.audio.playMissOrTrap(true);
    this.spawnBurst(node.x, node.y, '#f05a5a', 22, 'diamond');
    this.spawnFloat(node.x, node.y - 12, label, '-১ প্রাণ', '#ff8c8c', 1.12);
    this.checkDefeatOrEmit();
  }

  private interactWithNode(node: ActiveNode): void {
    if (node.removing) return;

    // Static or deceptive trap tapped
    if (node.kind === 'trap' || node.kind === 'decoy') {
      this.applyHazardDamage(node, node.kind === 'decoy' ? 'ভ্রম ফাঁদ!' : 'কাঁটা!');
      return;
    }

    // Shift node tapped during danger (red X) phase
    if (node.kind === 'shift') {
      const state = getShiftNodeState(node.age, node.shiftPeriod ?? this.config.shiftPeriod, node.shiftOffset ?? 0);
      if (state.isDanger) {
        this.applyHazardDamage(node, 'লাল চক্র!');
        return;
      }
    }

    // Linked pair out of order
    if (!canTapPairNode(node, this.nodes)) {
      node.hitFlash = 0.55;
      node.scale = 0.92;
      this.trauma = Math.min(1, this.trauma + 0.16);
      this.audio.playLockedPair();
      this.spawnFloat(node.x, node.y - 18, 'আগে ১', '', '#f6dc8d', 0.92);
      return;
    }

    const lifeRatio = Math.max(0, 1 - node.age / node.maxLife);

    // Multi-tap armor crack (Azure = 2 taps, Iron = 3 taps)
    if ((node.kind === 'azure' || node.kind === 'iron') && node.hitsRemaining > 1) {
      node.hitsRemaining -= 1;
      node.hitFlash = 1;
      node.scale = 1.24;
      node.age = Math.max(0, node.age - 0.36);
      this.combo += 1;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      const crackScore = calculateHitScore({
        basePoints: this.config.basePoints,
        combo: this.combo,
        lifeRemainingRatio: lifeRatio,
        kind: node.kind,
        isCrackOnly: true,
      });
      this.score += crackScore.points;
      this.levelScoreEarned += crackScore.points;
      this.updateBestScore();
      this.hitstopTimer = 0.025;
      this.trauma = Math.min(1, this.trauma + 0.18);
      if (node.kind === 'iron') {
        this.audio.playIronCrack(node.hitsRemaining);
        this.spawnBurst(node.x, node.y, '#e7a45c', 10, 'ring');
        this.spawnFloat(
          node.x,
          node.y - 14,
          `+${toBengaliDigits(crackScore.points)}`,
          `আরও ${toBengaliDigits(node.hitsRemaining)} ট্যাপ`,
          '#f6cc99',
          0.95,
        );
      } else {
        this.audio.playArmorCrack();
        this.spawnBurst(node.x, node.y, '#5b9bff', 9, 'ring');
        this.spawnFloat(node.x, node.y - 14, `+${toBengaliDigits(crackScore.points)}`, 'আবার ট্যাপ', '#9ec5ff', 0.94);
      }
      this.persistNow();
      this.emitHud();
      return;
    }

    // Successful node capture!
    node.hitsRemaining = 0;
    node.removing = true;
    node.removeKind = 'hit';
    node.removeTimer = 0.24;
    node.hitFlash = 1;

    this.combo += 1;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    this.totalHits += 1;
    this.clearedInLevel += 1;

    const result = calculateHitScore({
      basePoints: this.config.basePoints,
      combo: this.combo,
      lifeRemainingRatio: lifeRatio,
      kind: node.kind,
    });
    if (result.isPerfect) this.perfectHits += 1;

    this.score += result.points;
    this.levelScoreEarned += result.points;
    this.updateBestScore();

    if (node.kind === 'heart') {
      const healed = this.hearts < MAX_HEARTS;
      if (healed) this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
      this.healFlash = 0.45;
      this.hitstopTimer = 0.032;
      this.trauma = Math.min(1, this.trauma + 0.16);
      this.audio.playHeal();
      this.spawnBurst(node.x, node.y, '#ff7ca8', 22, 'diamond');
      this.spawnFloat(
        node.x,
        node.y - 18,
        `+${toBengaliDigits(result.points)}`,
        healed ? '+১ প্রাণ!' : 'পূর্ণ প্রাণ!',
        '#ffb5cf',
        1.14,
      );
    } else if (node.kind === 'bonus') {
      this.slowMoRemaining = Math.min(4.2, this.slowMoRemaining + 3.2);
      this.bonusFlash = 0.4;
      this.hitstopTimer = 0.04;
      this.trauma = Math.min(1, this.trauma + 0.24);
      this.audio.playBonus();
      this.spawnBurst(node.x, node.y, '#2ec4b6', 24, 'diamond');
      this.spawnBurst(node.x, node.y, '#f6dc8d', 8, 'circle');
      this.spawnFloat(node.x, node.y - 18, `+${toBengaliDigits(result.points)}`, 'ধীরগতি ৩×', '#7ef0e5', 1.16);
    } else if (node.kind === 'iron') {
      this.hitstopTimer = 0.046;
      this.trauma = Math.min(1, this.trauma + 0.34);
      this.audio.playArmorShatter(this.combo + 1);
      this.spawnBurst(node.x, node.y, '#e7a45c', 22, 'diamond');
      this.spawnBurst(node.x, node.y, '#fff0b8', 8, 'circle');
      this.spawnFloat(
        node.x,
        node.y - 16,
        `+${toBengaliDigits(result.points)}`,
        'ঢাল ভঙ্গ!',
        '#f8cfa0',
        1.16,
      );
    } else if (node.kind === 'azure') {
      this.hitstopTimer = 0.036;
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.audio.playArmorShatter(this.combo);
      this.spawnBurst(node.x, node.y, '#5b9bff', 18, 'diamond');
      this.spawnFloat(
        node.x,
        node.y - 16,
        `+${toBengaliDigits(result.points)}`,
        result.isPerfect ? 'নিখুঁত!' : `×${toBengaliDigits(result.multiplier)}`,
        '#9ec5ff',
        result.isPerfect ? 1.12 : 1.0,
      );
    } else if (node.kind === 'ghost') {
      this.hitstopTimer = 0.034;
      this.trauma = Math.min(1, this.trauma + 0.22);
      this.audio.playGhostHit(this.combo);
      this.spawnBurst(node.x, node.y, '#88f0ec', 18, 'diamond');
      this.spawnFloat(
        node.x,
        node.y - 16,
        `+${toBengaliDigits(result.points)}`,
        'মায়া ভেদ!',
        '#c2fffa',
        1.12,
      );
    } else if (node.kind === 'shift') {
      this.hitstopTimer = 0.036;
      this.trauma = Math.min(1, this.trauma + 0.24);
      this.audio.playShiftHit(this.combo);
      this.spawnBurst(node.x, node.y, '#f2c14e', 20, 'diamond');
      this.spawnFloat(
        node.x,
        node.y - 16,
        `+${toBengaliDigits(result.points)}`,
        'সঠিক সময়!',
        '#fff0b8',
        1.14,
      );
    } else if (node.kind === 'pair') {
      this.hitstopTimer = 0.03;
      this.trauma = Math.min(1, this.trauma + 0.2);
      this.audio.playHit(this.combo, result.isPerfect);
      this.spawnBurst(node.x, node.y, '#c792ff', 16, 'diamond');
      this.spawnFloat(
        node.x,
        node.y - 16,
        `+${toBengaliDigits(result.points)}`,
        node.pairOrder === 2 ? 'যুগ্ম সম্পূর্ণ!' : '১ ✓',
        '#dfc2ff',
        1.05,
      );
    } else {
      this.hitstopTimer = result.isPerfect ? 0.028 : 0.015;
      this.trauma = Math.min(1, this.trauma + (result.isPerfect ? 0.16 : 0.1));
      this.audio.playHit(this.combo, result.isPerfect);
      this.spawnBurst(node.x, node.y, result.isPerfect ? '#fff0b8' : '#f2c14e', result.isPerfect ? 16 : 11, 'circle');
      this.spawnFloat(
        node.x,
        node.y - 16,
        `+${toBengaliDigits(result.points)}`,
        result.isPerfect ? 'নিখুঁত!' : result.multiplier > 1 ? `×${toBengaliDigits(result.multiplier)}` : '',
        result.isPerfect ? '#fff0b8' : '#f6dc8d',
        result.isPerfect ? 1.12 : 1.0,
      );
    }

    if (this.clearedInLevel >= this.config.targetQuota) {
      this.triggerVictorySequence();
    } else {
      this.persistNow();
      this.emitHud();
    }
  }

  private updateBestScore(): void {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }
  }

  private triggerVictorySequence(): void {
    const accuracy = calculateAccuracy(this.totalHits, this.missedNodes, this.trapsHit);
    this.stageBonus = calculateLevelClearBonus({
      level: this.level,
      heartsRemaining: this.hearts,
      accuracy,
      perfectHits: this.perfectHits,
      isBossLevel: this.config.isBossLevel,
    });
    this.score += this.stageBonus;
    this.levelScoreEarned += this.stageBonus;
    this.updateBestScore();

    // Track per-level best score
    const lvlKey = String(this.level);
    if ((this.levelBestScores[lvlKey] ?? 0) < this.levelScoreEarned) {
      this.levelBestScores[lvlKey] = this.levelScoreEarned;
    }

    const nextUnlocked = clampLevel(this.level + 1);
    if (nextUnlocked > this.highestLevel) {
      this.highestLevel = nextUnlocked;
    }
    this.lastPlayedLevel = nextUnlocked;

    this.pendingOutcome = 'victory';
    this.defeatBeatTimer = 0.48;
    this.audio.playLevelClear();

    for (const node of this.nodes) {
      if (!node.removing) {
        node.removing = true;
        node.removeKind = 'dodge';
        node.removeTimer = 0.25;
        this.spawnBurst(node.x, node.y, this.config.palette.accent, 8, 'circle');
      }
    }

    // Save immediately so closing on Victory screen still unlocks & resumes next level!
    this.persistNow();
    this.emitHud();
  }

  private checkDefeatOrEmit(): void {
    if (this.hearts <= 0 && !this.pendingOutcome) {
      this.updateBestScore();
      this.pendingOutcome = 'defeat';
      this.defeatBeatTimer = 0.56;
      this.defeatKeyguard = true;
      this.audio.playGameOver();
      // Clear mid-level checkpoint on defeat while KEEPING highestLevel & bestScore!
      this.persistNow(null);
    } else {
      this.persistNow();
    }
    this.emitHud();
  }

  private spawnNextBatch(): void {
    const activeGoodCount = this.nodes.filter((n) => !n.removing && !isHazardKind(n.kind)).length;
    if (activeGoodCount >= this.config.maxSimultaneous) return;

    const activeTrapCount = this.nodes.filter((n) => !n.removing && isHazardKind(n.kind)).length;
    const allowTrap = this.elapsedSeconds > 1.8 && activeTrapCount < this.config.maxTraps;
    const allowPair =
      this.elapsedSeconds > 1.3 &&
      this.config.maxSimultaneous - activeGoodCount >= 2 &&
      !this.nodes.some((n) => !n.removing && n.kind === 'pair');
    const allowHeart =
      this.hearts < MAX_HEARTS &&
      this.elapsedSeconds > 3.5 &&
      !this.nodes.some((n) => !n.removing && n.kind === 'heart');

    const kind: NodeKind = pickWeightedKind(this.config, Math.random(), {
      allowTrap,
      allowPair,
      allowHeart,
      heartRoll: Math.random(),
    });

    if (kind === 'pair') {
      this.spawnLinkedPair();
    } else {
      this.spawnSingleNode(kind);
    }
  }

  private spawnSingleNode(kind: NodeKind): void {
    const bounds = this.getPlayfieldBounds();
    const r =
      kind === 'bonus' || kind === 'heart'
        ? this.config.nodeRadius * 0.96
        : kind === 'iron'
        ? this.config.nodeRadius * 1.05
        : this.config.nodeRadius;
    const point = this.findSafePoint(r, bounds, 32);
    if (!point) return;

    let life = this.config.nodeLifetime;
    if (kind === 'azure') life *= 1.24;
    else if (kind === 'iron') life *= 1.48;
    else if (kind === 'trap' || kind === 'decoy') life *= 0.95;
    else if (kind === 'bonus') life *= 0.84;
    else if (kind === 'heart') life *= 1.1;
    else if (kind === 'ghost') life *= 1.2;
    else if (kind === 'shift') life *= 1.55;

    const driftAmp =
      kind === 'trap' || kind === 'decoy'
        ? this.config.driftAmplitude * 0.55
        : kind === 'ghost'
        ? Math.max(12, this.config.driftAmplitude * 1.15)
        : this.config.driftAmplitude;

    this.nodes.push({
      id: this.nextNodeId++,
      kind,
      x: point.x,
      y: point.y,
      anchorX: point.x,
      anchorY: point.y,
      radius: r,
      age: 0,
      maxLife: Math.max(1.0, life),
      hitsRemaining: kind === 'iron' ? 3 : kind === 'azure' ? 2 : 1,
      maxHits: kind === 'iron' ? 3 : kind === 'azure' ? 2 : 1,
      rotation: Math.random() * Math.PI * 2,
      scale: 0.12,
      hitFlash: 0,
      driftPhase: Math.random() * Math.PI * 2,
      driftAmp,
      driftSpeed: this.config.driftSpeed,
      driftMode: this.config.driftMode === 'none' && kind === 'ghost' ? 'sway' : this.config.driftMode,
      shiftOffset: Math.random() * 0.6,
      shiftPeriod: this.config.shiftPeriod,
    });
  }

  private spawnLinkedPair(): void {
    const bounds = this.getPlayfieldBounds();
    const r = this.config.nodeRadius;
    const p1 = this.findSafePoint(r, bounds, 28);
    if (!p1) return;

    let p2: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 26; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = r * 3.1 + Math.random() * r * 2.2;
      const cx = p1.x + Math.cos(angle) * dist;
      const cy = p1.y + Math.sin(angle) * dist;
      const tempExisting = [...this.nodes, { x: p1.x, y: p1.y, radius: r, removing: false }];
      if (isSafeSpawnPoint(cx, cy, r, tempExisting, bounds, 22)) {
        p2 = { x: cx, y: cy };
        break;
      }
    }
    if (!p2) {
      this.spawnSingleNode('gold');
      return;
    }

    const groupId = this.nextPairGroupId++;
    const life = this.config.nodeLifetime * 1.52;
    const driftPhase = Math.random() * Math.PI * 2;

    this.nodes.push(
      {
        id: this.nextNodeId++,
        kind: 'pair',
        x: p1.x,
        y: p1.y,
        anchorX: p1.x,
        anchorY: p1.y,
        radius: r,
        age: 0,
        maxLife: life,
        hitsRemaining: 1,
        maxHits: 1,
        rotation: 0,
        scale: 0.12,
        hitFlash: 0,
        driftPhase,
        driftAmp: this.config.driftAmplitude * 0.45,
        driftSpeed: this.config.driftSpeed * 0.8,
        driftMode: this.config.driftMode === 'none' ? 'none' : 'sway',
        pairGroupId: groupId,
        pairOrder: 1,
      },
      {
        id: this.nextNodeId++,
        kind: 'pair',
        x: p2.x,
        y: p2.y,
        anchorX: p2.x,
        anchorY: p2.y,
        radius: r,
        age: 0,
        maxLife: life,
        hitsRemaining: 1,
        maxHits: 1,
        rotation: 0,
        scale: 0.12,
        hitFlash: 0,
        driftPhase: driftPhase + Math.PI * 0.5,
        driftAmp: this.config.driftAmplitude * 0.45,
        driftSpeed: this.config.driftSpeed * 0.8,
        driftMode: this.config.driftMode === 'none' ? 'none' : 'sway',
        pairGroupId: groupId,
        pairOrder: 2,
      },
    );
  }

  private findSafePoint(radius: number, bounds: PlayfieldBounds, attempts: number): { x: number; y: number } | null {
    const usableW = Math.max(80, bounds.width - bounds.padX * 2 - radius * 2);
    const usableH = Math.max(80, bounds.height - bounds.padTop - bounds.padBottom - radius * 2);

    for (let i = 0; i < attempts; i++) {
      const x = bounds.padX + radius + Math.random() * usableW;
      const y = bounds.padTop + radius + Math.random() * usableH;
      if (isSafeSpawnPoint(x, y, radius, this.nodes, bounds, 26)) {
        return { x, y };
      }
    }
    return null;
  }

  private spawnBurst(x: number, y: number, color: string, count: number, shape: Particle['shape']): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 75 + Math.random() * 195;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = shape === 'ring' ? 18 : 2.8 + Math.random() * 4.2;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = shape === 'ring' ? 0.34 : 0.36 + Math.random() * 0.28;
      p.color = color;
      p.shape = shape;
    }
  }

  private spawnFloat(x: number, y: number, text: string, subtext: string, color: string, scale = 1): void {
    const f = this.floats[this.floatCursor];
    this.floatCursor = (this.floatCursor + 1) % FLOAT_POOL_SIZE;
    f.active = true;
    f.x = x;
    f.y = y;
    f.vy = -58;
    f.text = text;
    f.subtext = subtext;
    f.life = 0;
    f.maxLife = 0.86;
    f.color = color;
    f.scale = scale;
  }

  private emitHud(): void {
    const accuracy = calculateAccuracy(this.totalHits, this.missedNodes, this.trapsHit);
    this.callbacks.onHudUpdate({
      phase: this.phase,
      level: this.level,
      maxLevel: MAX_LEVEL,
      levelNameBn: this.config.nameBn,
      eraNameBn: this.config.eraNameBn,
      isBossLevel: this.config.isBossLevel,
      isGrandFinale: this.config.isGrandFinale,
      score: this.score,
      bestScore: this.bestScore,
      highestLevel: this.highestLevel,
      combo: this.combo,
      bestCombo: this.bestCombo,
      multiplier: computeComboMultiplier(this.combo),
      hearts: this.hearts,
      maxHearts: MAX_HEARTS,
      clearedInLevel: this.clearedInLevel,
      targetQuota: this.config.targetQuota,
      basePoints: this.config.basePoints,
      accuracy,
      slowMoRemaining: Number(this.slowMoRemaining.toFixed(1)),
      muted: this.audio.isMuted(),
      stageBonus: this.stageBonus,
      perfectHits: this.perfectHits,
      missedNodes: this.missedNodes,
      trapsHit: this.trapsHit,
      elapsedSeconds: Math.round(this.elapsedSeconds),
      levelScoreEarned: this.levelScoreEarned,
      unlockedNewArchetype: getUnlockedArchetypeAtLevel(clampLevel(this.level + 1)),
    });
  }

  private startLoop(): void {
    const tick = (timestamp: number) => {
      if (this.lastTimestamp === 0) this.lastTimestamp = timestamp;
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(0.05, Math.max(0, rawDt));

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.smoothPointerX += (this.pointerX - this.smoothPointerX) * Math.min(1, dt * 6);
    this.smoothPointerY += (this.pointerY - this.smoothPointerY) * Math.min(1, dt * 6);

    if (this.phase !== 'paused') {
      this.globalTime += dt;
      this.updateMotes(dt);
      this.updateParticles(dt);
      this.updateFloats(dt);
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
      this.bonusFlash = Math.max(0, this.bonusFlash - dt * 1.4);
      this.healFlash = Math.max(0, this.healFlash - dt * 1.6);
    }

    if (this.phase !== 'playing') return;

    if (this.pendingOutcome) {
      this.defeatBeatTimer -= dt;
      this.updateNodeAnimations(dt);
      if (this.defeatBeatTimer <= 0) {
        this.phase = this.pendingOutcome;
        this.pendingOutcome = null;
        this.defeatKeyguard = false;
        this.canvas.style.cursor = 'default';
        this.emitHud();
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.slowMoRemaining > 0) {
      this.slowMoRemaining = Math.max(0, this.slowMoRemaining - dt);
      if (this.slowMoBarEl) {
        const ratio = Math.max(0, Math.min(1, this.slowMoRemaining / 4.2));
        this.slowMoBarEl.style.transform = `scaleX(${ratio})`;
      }
      const tenths = Math.ceil(this.slowMoRemaining * 2);
      if (tenths !== this.lastReportedSlowTenths) {
        this.lastReportedSlowTenths = tenths;
        if (this.slowMoRemaining === 0) this.emitHud();
      }
    } else if (this.lastReportedSlowTenths !== 0) {
      this.lastReportedSlowTenths = 0;
      if (this.slowMoBarEl) this.slowMoBarEl.style.transform = 'scaleX(0)';
    }

    const timeScale = this.slowMoRemaining > 0 ? 0.56 : 1;
    const simDt = dt * timeScale;
    this.elapsedSeconds += dt;

    this.spawnTimer -= simDt;
    if (this.spawnTimer <= 0) {
      this.spawnNextBatch();
      const jitter = 0.88 + Math.random() * 0.24;
      this.spawnTimer = this.config.spawnInterval * jitter;
    }

    let stateChanged = false;
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i];
      node.hitFlash = Math.max(0, node.hitFlash - dt * 4.5);

      if (node.removing) {
        node.removeTimer = (node.removeTimer ?? 0) - dt;
        if (node.removeTimer <= 0) this.nodes.splice(i, 1);
        continue;
      }

      node.scale += (1 - node.scale) * Math.min(1, dt * 13);
      node.age += simDt;
      node.rotation +=
        simDt *
        (node.kind === 'bonus'
          ? 1.9
          : node.kind === 'trap' || node.kind === 'decoy'
          ? -1.0
          : node.kind === 'iron'
          ? 0.2
          : node.kind === 'shift'
          ? 0.85
          : 0.35);

      // Multi-mode drifting physics
      if (node.driftAmp > 0 && node.driftMode !== 'none') {
        const t = this.globalTime * node.driftSpeed + node.driftPhase;
        if (node.driftMode === 'orbit') {
          node.x = node.anchorX + Math.cos(t) * node.driftAmp;
          node.y = node.anchorY + Math.sin(t) * (node.driftAmp * 0.85);
        } else if (node.driftMode === 'figure8') {
          node.x = node.anchorX + Math.sin(t) * node.driftAmp;
          node.y = node.anchorY + Math.sin(t * 2) * (node.driftAmp * 0.45);
        } else {
          node.x = node.anchorX + Math.sin(t) * node.driftAmp;
          node.y = node.anchorY + Math.cos(t * 0.85) * (node.driftAmp * 0.6);
        }
      } else {
        node.x = node.anchorX;
        node.y = node.anchorY;
      }

      if (node.age >= node.maxLife) {
        if (isHazardKind(node.kind) || node.kind === 'bonus' || node.kind === 'heart') {
          node.removing = true;
          node.removeKind = 'dodge';
          node.removeTimer = 0.22;
          if (isHazardKind(node.kind)) {
            this.spawnBurst(node.x, node.y, '#9c988b', 6, 'circle');
          }
        } else {
          node.removing = true;
          node.removeKind = 'miss';
          node.removeTimer = 0.28;
          this.missedNodes += 1;
          this.combo = 0;
          this.hearts = Math.max(0, this.hearts - 1);
          this.trauma = Math.min(1, this.trauma + 0.5);
          this.damageFlash = 0.55;
          this.hitstopTimer = 0.04;
          this.audio.playMissOrTrap(false);
          this.spawnFloat(node.x, node.y - 10, 'মিস!', '-১ প্রাণ', '#ff9b9b', 1.04);
          this.spawnBurst(node.x, node.y, '#f05a5a', 12, 'ring');
          stateChanged = true;
          if (this.hearts <= 0) {
            this.checkDefeatOrEmit();
            return;
          }
        }
      }
    }

    if (stateChanged) {
      this.persistNow();
      this.emitHud();
    }
  }

  private updateNodeAnimations(dt: number): void {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i];
      if (node.removing) {
        node.removeTimer = (node.removeTimer ?? 0) - dt;
        if (node.removeTimer <= 0) this.nodes.splice(i, 1);
      }
    }
  }

  private updateMotes(dt: number): void {
    for (const m of this.motes) {
      m.y += m.vy * dt;
      m.x += (m.vx + Math.sin(this.globalTime * 0.7 + m.phase) * 7) * dt;
      if (m.y < -8) {
        m.y = this.height + 8;
        m.x = Math.random() * this.width;
      }
      if (m.x < -8) m.x = this.width + 8;
      if (m.x > this.width + 8) m.x = -8;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      const progress = p.life / p.maxLife;
      if (p.shape === 'ring') {
        p.size += dt * 165;
        p.alpha = 1 - progress;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.alpha = 1 - progress * progress;
      }
    }
  }

  private updateFloats(dt: number): void {
    for (const f of this.floats) {
      if (!f.active) continue;
      f.life += dt;
      if (f.life >= f.maxLife) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.94;
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    if (this.trauma > 0) {
      const mag = this.trauma * this.trauma * 12;
      ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
    }

    this.drawBackground(ctx);
    this.drawAlponaMandala(ctx);
    this.drawMotes(ctx);

    if (this.phase === 'playing' || this.phase === 'paused' || this.pendingOutcome) {
      this.drawPairConnectors(ctx);
      this.drawNodes(ctx);
      this.drawParticles(ctx);
      this.drawFloats(ctx);
    }

    if (this.damageFlash > 0) {
      const grad = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.5,
        Math.min(this.width, this.height) * 0.25,
        this.width * 0.5,
        this.height * 0.5,
        Math.max(this.width, this.height) * 0.65,
      );
      grad.addColorStop(0, 'rgba(240, 90, 90, 0)');
      grad.addColorStop(1, `rgba(240, 90, 90, ${this.damageFlash * 0.36})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (this.slowMoRemaining > 0 || this.bonusFlash > 0) {
      const alpha = Math.max(this.bonusFlash * 0.35, this.slowMoRemaining > 0 ? 0.14 : 0);
      const grad = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.5,
        Math.min(this.width, this.height) * 0.3,
        this.width * 0.5,
        this.height * 0.5,
        Math.max(this.width, this.height) * 0.72,
      );
      grad.addColorStop(0, 'rgba(46, 196, 182, 0)');
      grad.addColorStop(1, `rgba(46, 196, 182, ${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (this.healFlash > 0) {
      const grad = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.5,
        Math.min(this.width, this.height) * 0.3,
        this.width * 0.5,
        this.height * 0.5,
        Math.max(this.width, this.height) * 0.7,
      );
      grad.addColorStop(0, 'rgba(255, 124, 168, 0)');
      grad.addColorStop(1, `rgba(255, 124, 168, ${this.healFlash * 0.32})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  private rebuildBackdropCache(force: boolean): void {
    if (!force && this.cachedEraIndex === this.config.eraIndex && this.bgCanvas) return;
    this.cachedEraIndex = this.config.eraIndex;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.floor(this.width));
    off.height = Math.max(1, Math.floor(this.height));
    const g = off.getContext('2d');
    if (!g) return;
    const outerR = Math.max(this.width, this.height) * 0.8;
    const grad = g.createRadialGradient(
      this.width * 0.54,
      this.height * 0.48,
      40,
      this.width * 0.5,
      this.height * 0.5,
      outerR,
    );
    grad.addColorStop(0, this.config.palette.bgInner);
    grad.addColorStop(0.55, this.config.palette.bgMid);
    grad.addColorStop(1, '#080e18');
    g.fillStyle = grad;
    g.fillRect(0, 0, off.width, off.height);
    if (this.grainPattern) {
      g.fillStyle = this.grainPattern;
      g.fillRect(0, 0, off.width, off.height);
    }
    this.bgCanvas = off;
  }

  private drawBackground(ctx: CanvasRenderingContext2D): void {
    if (this.bgCanvas) {
      ctx.drawImage(this.bgCanvas, -14, -14, this.width + 28, this.height + 28);
    } else {
      ctx.fillStyle = '#0e1726';
      ctx.fillRect(-16, -16, this.width + 32, this.height + 32);
    }
  }

  private drawAlponaMandala(ctx: CanvasRenderingContext2D): void {
    const isTitle = this.phase === 'title';
    const isMobileTitle = isTitle && this.width < 900;
    const cx = isTitle ? this.width * (this.width >= 900 ? 0.68 : 0.5) : this.width * 0.5;
    const cy = isTitle ? this.height * (this.width >= 900 ? 0.5 : 0.17) : this.height * 0.51;
    const baseR = Math.min(this.width, this.height) * (isMobileTitle ? 0.28 : isTitle ? 0.34 : 0.42);
    const parallaxX = this.smoothPointerX * (isTitle ? 14 : 6);
    const parallaxY = this.smoothPointerY * (isTitle ? 12 : 5);
    const alphaScale = isMobileTitle ? 0.52 : isTitle ? 1 : 0.44;
    const petals = isTitle ? 12 : this.config.ringComplexity;

    ctx.save();
    ctx.translate(cx + parallaxX, cy + parallaxY);

    ctx.strokeStyle = `rgba(242, 193, 78, ${0.18 * alphaScale})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(this.globalTime * 0.045);
    const ticks = 48;
    ctx.strokeStyle = `rgba(242, 193, 78, ${0.22 * alphaScale})`;
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2;
      const major = i % 4 === 0;
      const r1 = baseR * (major ? 1.07 : 1.1);
      const r2 = baseR * 1.14;
      ctx.lineWidth = major ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(-this.globalTime * 0.06);
    ctx.strokeStyle = `rgba(246, 220, 141, ${0.24 * alphaScale})`;
    ctx.fillStyle = `rgba(242, 193, 78, ${0.035 * alphaScale})`;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -baseR * 0.34);
      ctx.quadraticCurveTo(baseR * 0.22, -baseR * 0.64, 0, -baseR * 0.96);
      ctx.quadraticCurveTo(-baseR * 0.22, -baseR * 0.64, 0, -baseR * 0.34);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = `rgba(246, 220, 141, ${0.38 * alphaScale})`;
      ctx.beginPath();
      ctx.arc(0, -baseR * 1.01, isTitle ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(242, 193, 78, ${0.035 * alphaScale})`;
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(this.globalTime * 0.08);
    ctx.strokeStyle = `rgba(46, 196, 182, ${0.22 * alphaScale})`;
    ctx.lineWidth = 1.1;
    const sides = 8;
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rx = Math.cos(a) * baseR * 0.56;
      const ry = Math.sin(a) * baseR * 0.56;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();

    ctx.strokeStyle = `rgba(242, 193, 78, ${0.3 * alphaScale})`;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const rx = Math.cos(a) * baseR * 0.36;
      const ry = Math.sin(a) * baseR * 0.36;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
    ctx.restore();

    if (isTitle) {
      const pulse = 1 + Math.sin(this.globalTime * 2.1) * 0.08;
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, baseR * 0.28 * pulse);
      halo.addColorStop(0, 'rgba(246, 220, 141, 0.38)');
      halo.addColorStop(0.5, 'rgba(242, 193, 78, 0.1)');
      halo.addColorStop(1, 'rgba(242, 193, 78, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.28 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f2c14e';
      ctx.strokeStyle = '#fff0b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -14 * pulse);
      ctx.lineTo(14 * pulse, 0);
      ctx.lineTo(0, 14 * pulse);
      ctx.lineTo(-14 * pulse, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawMotes(ctx: CanvasRenderingContext2D): void {
    for (const m of this.motes) {
      const twinkle = 0.6 + 0.4 * Math.sin(this.globalTime * 2 + m.phase);
      ctx.fillStyle = `rgba(246, 220, 141, ${m.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPairConnectors(ctx: CanvasRenderingContext2D): void {
    const groups = new Map<number, { first?: ActiveNode; second?: ActiveNode }>();
    for (const node of this.nodes) {
      if (node.kind === 'pair' && node.pairGroupId !== undefined && !node.removing) {
        const g = groups.get(node.pairGroupId) ?? {};
        if (node.pairOrder === 1) g.first = node;
        if (node.pairOrder === 2) g.second = node;
        groups.set(node.pairGroupId, g);
      }
    }

    groups.forEach((g) => {
      if (!g.first || !g.second) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(218, 174, 255, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -this.globalTime * 28;
      ctx.beginPath();
      ctx.moveTo(g.first.x, g.first.y);
      ctx.lineTo(g.second.x, g.second.y);
      ctx.stroke();
      ctx.restore();
    });
  }

  private drawNodes(ctx: CanvasRenderingContext2D): void {
    for (const node of this.nodes) {
      ctx.save();
      ctx.translate(node.x, node.y);

      let alpha = 1;
      let s = node.scale;
      if (node.removing) {
        const totalDur = node.removeKind === 'miss' ? 0.28 : 0.24;
        const t = 1 - Math.max(0, (node.removeTimer ?? 0) / totalDur);
        alpha = 1 - t;
        s = node.removeKind === 'hit' ? 1 + t * 0.48 : 1 - t * 0.45;
      } else if (node.kind === 'ghost') {
        alpha = getGhostVisibility(node.age, node.driftPhase);
      }

      if (this.hoveredNodeId === node.id && !node.removing) s *= 1.07;

      ctx.globalAlpha = alpha;
      ctx.scale(s, s);

      const r = node.radius;
      const lifeRatio = Math.max(0, Math.min(1, 1 - node.age / node.maxLife));

      if (!node.removing) {
        const ringR = r + 10 + (1 - lifeRatio) * 16;
        let ringColor = 'rgba(242, 193, 78, 0.85)';
        if (node.kind === 'trap' || node.kind === 'decoy') ringColor = 'rgba(240, 90, 90, 0.6)';
        else if (node.kind === 'bonus') ringColor = 'rgba(46, 196, 182, 0.88)';
        else if (node.kind === 'heart') ringColor = 'rgba(255, 124, 168, 0.88)';
        else if (node.kind === 'azure') ringColor = 'rgba(91, 155, 255, 0.85)';
        else if (node.kind === 'iron') ringColor = 'rgba(231, 164, 92, 0.9)';
        else if (node.kind === 'ghost') ringColor = 'rgba(136, 240, 236, 0.82)';
        else if (node.kind === 'pair') ringColor = 'rgba(199, 146, 255, 0.84)';
        else if (node.kind === 'shift') {
          const st = getShiftNodeState(node.age, node.shiftPeriod ?? this.config.shiftPeriod, node.shiftOffset ?? 0);
          ringColor = st.isDanger ? 'rgba(240, 90, 90, 0.9)' : 'rgba(242, 193, 78, 0.9)';
        } else if (lifeRatio < 0.28) {
          ringColor = 'rgba(240, 90, 90, 0.9)';
        }

        ctx.strokeStyle = 'rgba(247, 243, 232, 0.1)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * lifeRatio);
        ctx.stroke();

        if (!isHazardKind(node.kind)) {
          ctx.strokeStyle = ringColor;
          ctx.globalAlpha = alpha * 0.24 * lifeRatio;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = alpha;
        }
      }

      ctx.fillStyle = 'rgba(4, 8, 16, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 4, r + 1.5, 0, Math.PI * 2);
      ctx.fill();

      switch (node.kind) {
        case 'gold':
          this.drawGoldMedallion(ctx, r, node.rotation, node.hitFlash);
          break;
        case 'azure':
          this.drawAzureMedallion(ctx, r, node.rotation, node.hitsRemaining === 1, node.hitFlash);
          break;
        case 'iron':
          this.drawIronMedallion(ctx, r, node.rotation, node.hitsRemaining, node.hitFlash);
          break;
        case 'trap':
          this.drawTrapMedallion(ctx, r, node.rotation, node.hitFlash);
          break;
        case 'decoy':
          this.drawDecoyMedallion(ctx, r, node.rotation, node.hitFlash);
          break;
        case 'bonus':
          this.drawBonusMedallion(ctx, r, node.rotation, node.hitFlash);
          break;
        case 'heart':
          this.drawHeartMedallion(ctx, r, node.rotation, node.hitFlash);
          break;
        case 'ghost':
          this.drawGhostMedallion(ctx, r, node.rotation, node.hitFlash);
          break;
        case 'shift': {
          const st = getShiftNodeState(node.age, node.shiftPeriod ?? this.config.shiftPeriod, node.shiftOffset ?? 0);
          this.drawShiftMedallion(ctx, r, node.rotation, st.isDanger, st.flipProgress, node.hitFlash);
          break;
        }
        case 'pair': {
          const unlocked = canTapPairNode(node, this.nodes);
          this.drawPairMedallion(ctx, r, node.pairOrder ?? 1, unlocked, node.hitFlash);
          break;
        }
      }

      ctx.restore();
    }
  }

  private drawGoldMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, flash: number): void {
    ctx.fillStyle = '#1d293b';
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : '#f2c14e';
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.22);
      ctx.quadraticCurveTo(r * 0.2, -r * 0.5, 0, -r * 0.78);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.5, 0, -r * 0.22);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.fillStyle = '#fff5d1';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawAzureMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, cracked: boolean, flash: number): void {
    ctx.save();
    ctx.rotate(rot * 0.5);
    ctx.fillStyle = cracked ? '#183459' : '#244e87';
    ctx.strokeStyle = flash > 0.2 ? '#ffffff' : cracked ? '#a8cbff' : '#5b9bff';
    ctx.lineWidth = cracked ? 2.4 : 4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (cracked) {
      ctx.strokeStyle = '#fff5d1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.45);
      ctx.lineTo(-r * 0.1, -r * 0.05);
      ctx.lineTo(r * 0.22, -r * 0.2);
      ctx.lineTo(r * 0.52, r * 0.48);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#f7f3e8';
    ctx.font = `700 ${Math.round(r * 0.64)}px "Hind Siliguri", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cracked ? '১' : '২', 0, 1);
  }

  private drawIronMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, hitsLeft: number, flash: number): void {
    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = hitsLeft === 3 ? '#4b2d1b' : hitsLeft === 2 ? '#3b2419' : '#2a1b16';
    ctx.strokeStyle = flash > 0.2 ? '#ffffff' : hitsLeft === 3 ? '#e7a45c' : '#f6d19a';
    ctx.lineWidth = hitsLeft === 3 ? 4.4 : hitsLeft === 2 ? 3.2 : 2.2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner rivets ring
    ctx.strokeStyle = 'rgba(246, 209, 154, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    if (hitsLeft <= 2) {
      ctx.strokeStyle = '#ffebc7';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.25);
      ctx.lineTo(-r * 0.1, r * 0.05);
      ctx.lineTo(r * 0.45, -r * 0.35);
      ctx.stroke();
    }
    if (hitsLeft === 1) {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.65);
      ctx.lineTo(-r * 0.15, r * 0.15);
      ctx.lineTo(r * 0.45, r * 0.55);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#fff3db';
    ctx.font = `700 ${Math.round(r * 0.66)}px "Hind Siliguri", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(toBengaliDigits(hitsLeft), 0, 1);
  }

  private drawTrapMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, flash: number): void {
    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : '#3a161c';
    ctx.strokeStyle = '#f05a5a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.04 : r * 0.68;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#ffd5d5';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const d = r * 0.34;
    ctx.beginPath();
    ctx.moveTo(-d, -d);
    ctx.lineTo(d, d);
    ctx.moveTo(d, -d);
    ctx.lineTo(-d, d);
    ctx.stroke();
  }

  private drawDecoyMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, flash: number): void {
    // Pulsing deceptive dark-violet diamond trap with unmistakable double-cross
    const wobble = 1 + Math.sin(this.globalTime * 8) * 0.05;
    ctx.save();
    ctx.scale(wobble, wobble);
    ctx.rotate(rot * 0.4);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : '#1f0d24';
    ctx.strokeStyle = '#ff4d7d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.08);
    ctx.lineTo(r * 1.08, 0);
    ctx.lineTo(0, r * 1.08);
    ctx.lineTo(-r * 1.08, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 110, 148, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ff9bb4';
    ctx.font = `700 ${Math.round(r * 0.72)}px "Hind Siliguri", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×', 0, 1);
  }

  private drawBonusMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, flash: number): void {
    ctx.fillStyle = 'rgba(46, 196, 182, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : '#2ec4b6';
    ctx.strokeStyle = '#d3fffb';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 1.02 : r * 0.44;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fff9df';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawHeartMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, flash: number): void {
    ctx.fillStyle = 'rgba(255, 124, 168, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(rot * 0.5);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : '#521e3a';
    ctx.strokeStyle = '#ff7ca8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Crisp plus-heart emblem
    ctx.fillStyle = '#ff9dc0';
    const w = r * 0.22;
    const l = r * 0.56;
    ctx.fillRect(-w * 0.5, -l * 0.5, w, l);
    ctx.fillRect(-l * 0.5, -w * 0.5, l, w);
  }

  private drawGhostMedallion(ctx: CanvasRenderingContext2D, r: number, rot: number, flash: number): void {
    ctx.save();
    ctx.rotate(rot * 0.7);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : 'rgba(24, 54, 70, 0.9)';
    ctx.strokeStyle = '#88f0ec';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Crescent moon motif inside
    ctx.fillStyle = '#c2fffa';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#183646';
    ctx.beginPath();
    ctx.arc(r * 0.24, -r * 0.14, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawShiftMedallion(
    ctx: CanvasRenderingContext2D,
    r: number,
    rot: number,
    isDanger: boolean,
    flipProgress: number,
    flash: number,
  ): void {
    // Telegraph jitter right before flipping state
    const warning = flipProgress > 0.78;
    const pulse = warning ? 1 + Math.sin(this.globalTime * 28) * 0.09 : 1;
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.rotate(rot * 0.5);
    ctx.fillStyle = flash > 0.2 ? '#ffffff' : isDanger ? '#43131b' : '#2a2c16';
    ctx.strokeStyle = isDanger ? '#ff5959' : warning ? '#fff0b8' : '#f2c14e';
    ctx.lineWidth = warning ? 4 : 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rad = isDanger && i % 2 === 0 ? r * 1.08 : r * (i % 2 === 0 ? 0.98 : 0.84);
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = isDanger ? '#ffd0d0' : '#fff5d1';
    ctx.font = `700 ${Math.round(r * 0.72)}px "Hind Siliguri", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isDanger ? '×' : '✓', 0, 1);
  }

  private drawPairMedallion(ctx: CanvasRenderingContext2D, r: number, order: 1 | 2, unlocked: boolean, flash: number): void {
    ctx.fillStyle = unlocked ? '#2c1e4a' : '#1b182b';
    ctx.strokeStyle = flash > 0.2 ? '#ffffff' : unlocked ? '#c792ff' : 'rgba(199, 146, 255, 0.48)';
    ctx.lineWidth = unlocked ? 3.2 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = unlocked ? 'rgba(246, 220, 141, 0.75)' : 'rgba(246, 220, 141, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = unlocked ? '#f7f3e8' : '#a8a2b8';
    ctx.font = `700 ${Math.round(r * 0.8)}px "Hind Siliguri", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(order === 1 ? '১' : '২', 0, 2);
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'diamond') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloats(ctx: CanvasRenderingContext2D): void {
    for (const f of this.floats) {
      if (!f.active) continue;
      const progress = f.life / f.maxLife;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(f.x, f.y);
      ctx.scale(f.scale, f.scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '700 22px "Hind Siliguri", sans-serif';
      ctx.strokeStyle = 'rgba(5, 10, 18, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);

      if (f.subtext) {
        ctx.font = '600 13px "Hind Siliguri", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeText(f.subtext, 0, 19);
        ctx.fillStyle = '#f7f3e8';
        ctx.fillText(f.subtext, 0, 19);
      }
      ctx.restore();
    }
  }

  public isDefeatKeyguardActive(): boolean {
    return this.defeatKeyguard;
  }
}
