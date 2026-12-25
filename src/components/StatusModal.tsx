import { ArrowRight, Home, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { ARCHETYPE_INFO_BN, MAX_LEVEL, getLevelConfig, toBengaliDigits } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onTitle: () => void;
}

export function StatusModal({
  hud,
  onResume,
  onRestart,
  onNextLevel,
  onTitle,
}: StatusModalProps) {
  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070c16]/72"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
      >
        <div className="surface-panel animate-modal-enter w-full max-w-sm rounded-xl p-6 sm:p-7 text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-lg bg-[#1c2e4a] border border-[#f2c14e]/35 inline-flex items-center justify-center">
            <Pause className="w-5 h-5 text-[#f6dc8d]" aria-hidden="true" />
          </div>
          <h2
            id="pause-title"
            className="text-2xl font-bold text-[#f7f3e8] mb-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            বিরতি
          </h2>
          <p className="text-sm text-[#c8beab] mb-6 tabular-nums">
            লেভেল {toBengaliDigits(hud.level)} · {toBengaliDigits(hud.clearedInLevel)}/
            {toBengaliDigits(hud.targetQuota)} · স্কোর {toBengaliDigits(hud.score)}
          </p>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="cta-brass w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg text-sm font-bold cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>খেলা চালিয়ে যান</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="btn-secondary-lacquer w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>লেভেল রিস্টার্ট</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="btn-secondary-lacquer w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>সেভ করে মূল পর্দায়</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'victory') {
    const isFinale = hud.level >= MAX_LEVEL;
    const nextCfg = getLevelConfig(Math.min(MAX_LEVEL, hud.level + 1));
    const newlyUnlockedInfo = hud.unlockedNewArchetype
      ? ARCHETYPE_INFO_BN[hud.unlockedNewArchetype].name
      : null;

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070c16]/76"
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        data-outcome="victory"
      >
        <div className="surface-panel animate-modal-enter w-full max-w-md rounded-xl p-6 sm:p-8 text-center">
          <div className="w-13 h-13 mx-auto mb-3 rounded-lg bg-[#23324a] border border-[#f2c14e]/45 inline-flex items-center justify-center">
            <Trophy className="w-6 h-6 text-[#f2c14e]" aria-hidden="true" />
          </div>
          <h2
            id="victory-title"
            className="text-3xl font-bold text-[#f7f3e8] mb-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isFinale
              ? '১০০০ লেভেল জয়ী!'
              : `লেভেল ${toBengaliDigits(hud.level)} সম্পন্ন`}
          </h2>
          <p className="text-sm text-[#c8beab] mb-6">
            {hud.isBossLevel ? 'মহাচক্র ২× বোনাস · ' : `${hud.levelNameBn} · `}
            লেভেল বোনাস{' '}
            <span className="tabular-nums font-semibold text-[#2ec4b6]">
              +{toBengaliDigits(hud.stageBonus)}
            </span>
          </p>

          <div className="grid grid-cols-3 gap-3 py-4 border-y border-[#f2c14e]/18 mb-5 tabular-nums">
            <div>
              <div className="text-[11px] text-[#b5ad9e] mb-1">মোট স্কোর</div>
              <div className="text-xl font-bold tabular-nums text-[#f6dc8d]">{toBengaliDigits(hud.score)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#b5ad9e] mb-1">সঠিকতা</div>
              <div className="text-xl font-bold tabular-nums text-[#f7f3e8]">{toBengaliDigits(hud.accuracy)}%</div>
            </div>
            <div>
              <div className="text-[11px] text-[#b5ad9e] mb-1">সেরা কম্বো</div>
              <div className="text-xl font-bold tabular-nums text-[#2ec4b6]">{toBengaliDigits(hud.bestCombo)}</div>
            </div>
          </div>

          {!isFinale && (
            <p className="text-xs text-[#d9d1c0] mb-6 tabular-nums">
              পরবর্তী: <strong className="text-[#f6dc8d]">লেভেল {toBengaliDigits(nextCfg.level)}</strong> · প্রতি নকশা{' '}
              <span className="tabular-nums text-[#f6dc8d]">{toBengaliDigits(nextCfg.basePoints)}</span> পয়েন্ট
              {newlyUnlockedInfo ? ` · নতুন: ${newlyUnlockedInfo}` : ''}
            </p>
          )}

          <div className="flex flex-col gap-2.5">
            {!isFinale ? (
              <button
                type="button"
                data-start="true"
                onClick={onNextLevel}
                className="cta-brass w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-lg text-base font-bold cursor-pointer"
              >
                <span>পরবর্তী লেভেল ({toBengaliDigits(nextCfg.level)})</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onTitle}
                className="cta-brass w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-lg text-base font-bold cursor-pointer"
              >
                <span>মূল পর্দায় ফিরুন</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="btn-secondary-lacquer inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-sm font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>আবার খেলুন</span>
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="btn-secondary-lacquer inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-sm font-semibold cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span>মূল পর্দা</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'defeat') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070c16]/78"
        role="dialog"
        aria-modal="true"
        aria-labelledby="defeat-title"
        data-outcome="defeat"
      >
        <div className="surface-panel animate-modal-enter w-full max-w-md rounded-xl p-6 sm:p-8 text-center">
          <h2
            id="defeat-title"
            className="text-3xl font-bold text-[#f7f3e8] mb-1.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            খেলা শেষ
          </h2>
          <p className="text-sm text-[#c8beab] mb-6 tabular-nums">
            পৌঁছেছেন লেভেল {toBengaliDigits(hud.level)} · লক্ষ্য {toBengaliDigits(hud.clearedInLevel)}/
            {toBengaliDigits(hud.targetQuota)} (লেভেল সেভ আছে!)
          </p>

          <div className="grid grid-cols-3 gap-3 py-4 border-y border-[#f2c14e]/18 mb-6 tabular-nums">
            <div>
              <div className="text-[11px] text-[#b5ad9e] mb-1">চূড়ান্ত স্কোর</div>
              <div className="text-xl font-bold tabular-nums text-[#f7f3e8]">{toBengaliDigits(hud.score)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#b5ad9e] mb-1">সেরা স্কোর</div>
              <div className="text-xl font-bold tabular-nums text-[#f6dc8d]">{toBengaliDigits(hud.bestScore)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#b5ad9e] mb-1">সঠিকতা</div>
              <div className="text-xl font-bold tabular-nums text-[#d9d1c0]">{toBengaliDigits(hud.accuracy)}%</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="cta-brass w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-lg text-base font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>লেভেল {toBengaliDigits(hud.level)} আবার খেলুন</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="btn-secondary-lacquer w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>মূল পর্দা</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
