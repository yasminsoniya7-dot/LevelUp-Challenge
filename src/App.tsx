import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { NokshaEngine } from './game/engine';
import {
  MAX_HEARTS,
  MAX_LEVEL,
  getLevelConfig,
  loadStoredProgress,
  mapPhaseToBodyState,
  saveStoredProgress,
} from './game/rules';
import type { HudSnapshot, StoredProgress } from './game/types';

function createInitialHud(saved: StoredProgress): HudSnapshot {
  const startLvl = saved.activeRun?.level ?? saved.lastPlayedLevel ?? saved.highestLevel;
  const cfg = getLevelConfig(startLvl);
  return {
    phase: 'title',
    level: startLvl,
    maxLevel: MAX_LEVEL,
    levelNameBn: cfg.nameBn,
    eraNameBn: cfg.eraNameBn,
    isBossLevel: cfg.isBossLevel,
    isGrandFinale: cfg.isGrandFinale,
    score: saved.activeRun?.score ?? 0,
    bestScore: saved.bestScore,
    highestLevel: saved.highestLevel,
    combo: saved.activeRun?.combo ?? 0,
    bestCombo: saved.bestCombo,
    multiplier: 1,
    hearts: saved.activeRun?.hearts ?? MAX_HEARTS,
    maxHearts: MAX_HEARTS,
    clearedInLevel: saved.activeRun?.clearedInLevel ?? 0,
    targetQuota: cfg.targetQuota,
    basePoints: cfg.basePoints,
    accuracy: 100,
    slowMoRemaining: 0,
    muted: saved.muted,
    stageBonus: 0,
    perfectHits: saved.activeRun?.perfectHits ?? 0,
    missedNodes: saved.activeRun?.missedNodes ?? 0,
    trapsHit: saved.activeRun?.trapsHit ?? 0,
    elapsedSeconds: saved.activeRun?.elapsedSeconds ?? 0,
    levelScoreEarned: saved.activeRun?.levelScoreEarned ?? 0,
    unlockedNewArchetype: null,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const slowMoBarRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NokshaEngine | null>(null);

  const [savedProgress, setSavedProgress] = useState<StoredProgress>(() => loadStoredProgress());
  const [selectedLevel, setSelectedLevel] = useState<number>(() => {
    const saved = loadStoredProgress();
    return Math.min(saved.highestLevel, saved.activeRun?.level ?? saved.lastPlayedLevel ?? saved.highestLevel);
  });
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(loadStoredProgress()));

  // Sync body dataset.state for accessibility & automated verification
  useEffect(() => {
    document.body.dataset.state = mapPhaseToBodyState(hud.phase);
    document.body.dataset.level = String(hud.level);
  }, [hud.phase, hud.level]);

  // Mount Canvas engine exactly once with full persisted progress
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const saved = loadStoredProgress();
    const engine = new NokshaEngine(container, saved, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onProgressPersist: (nextProgress) => {
        saveStoredProgress(nextProgress);
        setSavedProgress(nextProgress);
      },
    });

    engineRef.current = engine;
    engine.setSlowMoBarElement(slowMoBarRef.current);

    // Support ?autostart=1 to jump straight into gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      if (saved.activeRun) {
        engine.resumeSavedRun(false);
      } else {
        engine.startNewGame(saved.lastPlayedLevel || 1, false);
      }
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setSlowMoBarElement(slowMoBarRef.current);
  }, [hud.phase]);

  const handleStart = useCallback((level: number) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.startNewGame(level, true);
  }, []);

  const handleResumeSaved = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.resumeSavedRun(true);
  }, []);

  const handleNextLevel = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.startNextLevel();
  }, []);

  const handleRestart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.restartCurrentLevel();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
    const latest = loadStoredProgress();
    setSavedProgress(latest);
    setSelectedLevel(Math.min(latest.highestLevel, latest.activeRun?.level ?? latest.lastPlayedLevel ?? latest.highestLevel));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const engine = engineRef.current;
      if (!engine) return;
      const phase = engine.getPhase();
      const key = e.key.toLowerCase();

      if (key === 'm') {
        engine.toggleMute();
        return;
      }

      if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        if (document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        if (engine.getSavedActiveRun()) {
          handleResumeSaved();
        } else {
          handleStart(selectedLevel);
        }
        return;
      }

      if ((key === 'p' || e.key === 'Escape') && (phase === 'playing' || phase === 'paused')) {
        e.preventDefault();
        engine.togglePause();
        return;
      }

      if (key === 'r' && (phase === 'playing' || phase === 'paused')) {
        e.preventDefault();
        engine.restartCurrentLevel();
        return;
      }

      if ((e.key === 'Enter' || e.key === ' ') && phase === 'victory') {
        e.preventDefault();
        engine.startNextLevel();
        return;
      }

      if ((e.key === 'Enter' || e.key === ' ') && phase === 'defeat' && !engine.isDefeatKeyguardActive()) {
        e.preventDefault();
        engine.restartCurrentLevel();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResumeSaved, handleStart, selectedLevel]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#09101c]">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {hud.phase === 'title' && (
        <TitleOverlay
          bestScore={savedProgress.bestScore}
          highestLevel={savedProgress.highestLevel}
          bestCombo={savedProgress.bestCombo}
          selectedLevel={selectedLevel}
          activeRun={savedProgress.activeRun}
          levelBestScores={savedProgress.levelBestScores}
          onSelectLevel={setSelectedLevel}
          onStart={handleStart}
          onResumeSaved={handleResumeSaved}
        />
      )}

      {(hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'victory' || hud.phase === 'defeat') && (
        <GameHud
          hud={hud}
          slowMoBarRef={slowMoBarRef}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onRestart={handleRestart}
        />
      )}

      <StatusModal
        hud={hud}
        onResume={handleTogglePause}
        onRestart={handleRestart}
        onNextLevel={handleNextLevel}
        onTitle={handleReturnTitle}
      />
    </main>
  );
}
