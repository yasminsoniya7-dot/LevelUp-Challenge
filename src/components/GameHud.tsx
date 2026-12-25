import type { RefObject } from 'react';
import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { toBengaliDigits } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import { HeartSocket } from './Icons';

interface GameHudProps {
  hud: HudSnapshot;
  slowMoBarRef: RefObject<HTMLDivElement | null>;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
}

export function GameHud({
  hud,
  slowMoBarRef,
  onTogglePause,
  onToggleMute,
  onRestart,
}: GameHudProps) {
  const progressPct = hud.targetQuota > 0 ? Math.min(100, (hud.clearedInLevel / hud.targetQuota) * 100) : 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top perimeter HUD row: 3 compact clusters leaving center playfield clear */}
      <div className="flex items-start justify-between gap-4">
        {/* Left cluster: Score & Combo */}
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-baseline gap-2.5">
            <span className="text-xs font-medium tracking-wide text-[#c8beab]">স্কোর</span>
            <span
              className="text-xs font-semibold text-[#f6dc8d]/90 tabular-nums"
              data-testid="hud-base-points"
            >
              +{toBengaliDigits(hud.basePoints)}/নকশা
            </span>
          </div>
          <div className="flex items-baseline gap-3">
            <span
              data-testid="hud-score"
              className="text-3xl sm:text-4xl font-bold text-[#f7f3e8] hud-text-shadow tabular-nums leading-none"
            >
              {toBengaliDigits(hud.score)}
            </span>
            {hud.combo >= 2 && (
              <span
                data-testid="hud-combo"
                className="text-sm sm:text-base font-bold text-[#f6dc8d] hud-text-shadow tabular-nums whitespace-nowrap"
              >
                ×{toBengaliDigits(hud.multiplier)} · {toBengaliDigits(hud.combo)} কম্বো
              </span>
            )}
          </div>
        </div>

        {/* Center cluster: Level & Progress */}
        <div className="hidden sm:flex flex-col items-center gap-1.5 min-w-[260px] max-w-[340px] flex-1 pt-0.5">
          <div className="flex items-center gap-2 text-sm text-[#e0d9ca] whitespace-nowrap">
            <span data-testid="hud-level" className="font-bold text-[#f6dc8d]">
              লেভেল {toBengaliDigits(hud.level)}/{toBengaliDigits(hud.maxLevel)}
            </span>
            <span aria-hidden="true" className="text-[#f2c14e]/50">
              ·
            </span>
            <span className="truncate max-w-[140px]">
              {hud.isBossLevel ? 'মহাচক্র' : hud.levelNameBn}
            </span>
            <span aria-hidden="true" className="text-[#f2c14e]/50">
              ·
            </span>
            <span data-testid="hud-progress" className="font-bold tabular-nums text-[#f7f3e8]">
              {toBengaliDigits(hud.clearedInLevel)}/{toBengaliDigits(hud.targetQuota)}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#1a2840] border border-[#f2c14e]/28 overflow-hidden">
            <div
              className={`h-full origin-left transition-transform duration-150 ${
                hud.isBossLevel ? 'bg-[#ff9d6e]' : 'bg-[#f2c14e]'
              }`}
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
          {/* Smooth 60fps slow-mo bar driven directly via ref */}
          <div
            className={`w-full h-1 rounded-full bg-[#10292d] overflow-hidden transition-opacity duration-150 ${
              hud.slowMoRemaining > 0 ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div
              ref={slowMoBarRef}
              className="h-full bg-[#2ec4b6] origin-left"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </div>

        {/* Right cluster: Vitality sockets + Utility buttons */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div
            className="flex items-center gap-1"
            aria-label={`প্রাণ বাকি ${toBengaliDigits(hud.hearts)} / ${toBengaliDigits(hud.maxHearts)}`}
            data-testid="hud-hearts"
          >
            {Array.from({ length: hud.maxHearts }, (_, i) => (
              <HeartSocket key={i} filled={i < hud.hearts} />
            ))}
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
              title="শব্দ (M)"
              className="w-9 h-9 rounded-md btn-secondary-lacquer inline-flex items-center justify-center cursor-pointer"
            >
              {hud.muted ? (
                <VolumeX className="w-4 h-4 text-[#d9d1c0]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#f6dc8d]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="লেভেল রিস্টার্ট করুন"
              title="রিস্টার্ট (R)"
              className="w-9 h-9 rounded-md btn-secondary-lacquer inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#d9d1c0]" aria-hidden="true" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="খেলা বিরতি দিন"
              title="বিরতি (P)"
              className="w-9 h-9 rounded-md btn-secondary-lacquer inline-flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-4 h-4 text-[#f7f3e8]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile compact level strip at bottom safe edge */}
      <div className="sm:hidden flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs text-[#d9d1c0]">
          <span className="font-semibold text-[#f6dc8d] truncate">
            লেভেল {toBengaliDigits(hud.level)}/{toBengaliDigits(hud.maxLevel)} ·{' '}
            {hud.isBossLevel ? 'মহাচক্র' : hud.levelNameBn}
          </span>
          <span className="font-bold tabular-nums text-[#f7f3e8] whitespace-nowrap shrink-0 ml-2">
            {toBengaliDigits(hud.clearedInLevel)}/{toBengaliDigits(hud.targetQuota)}
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-[#1a2840] border border-[#f2c14e]/25 overflow-hidden">
          <div
            className={`h-full origin-left transition-transform duration-150 ${
              hud.isBossLevel ? 'bg-[#ff9d6e]' : 'bg-[#f2c14e]'
            }`}
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>
      </div>
    </div>
  );
}
