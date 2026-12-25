import { useState } from 'react';
import { BookOpen, Grid3X3, Lock, Play, X } from 'lucide-react';
import {
  ARCHETYPE_INFO_BN,
  ERA_PALETTES,
  MAX_LEVEL,
  getEraIndex,
  getLevelConfig,
  toBengaliDigits,
} from '../game/rules';
import type { ActiveRunCheckpoint, NodeKind } from '../game/types';
import { BrandCrest, NodeLegendIcon } from './Icons';

interface TitleOverlayProps {
  bestScore: number;
  highestLevel: number;
  bestCombo: number;
  selectedLevel: number;
  activeRun: ActiveRunCheckpoint | null;
  levelBestScores: Record<string, number>;
  onSelectLevel: (level: number) => void;
  onStart: (level: number) => void;
  onResumeSaved: () => void;
}

const GUIDE_ORDER: NodeKind[] = [
  'gold',
  'azure',
  'trap',
  'bonus',
  'pair',
  'iron',
  'heart',
  'ghost',
  'decoy',
  'shift',
];

export function TitleOverlay({
  bestScore,
  highestLevel,
  bestCombo,
  selectedLevel,
  activeRun,
  levelBestScores,
  onSelectLevel,
  onStart,
  onResumeSaved,
}: TitleOverlayProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [showLevelBrowser, setShowLevelBrowser] = useState(false);
  const [activeEra, setActiveEra] = useState(() => getEraIndex(selectedLevel));

  const activeConfig = getLevelConfig(selectedLevel);
  const hasResume = Boolean(
    activeRun &&
      (activeRun.level > 1 || activeRun.clearedInLevel > 0 || activeRun.score > 0),
  );
  const resumeConfig = activeRun ? getLevelConfig(activeRun.level) : null;

  // Compact quick-pick row showing 6 levels centered around the highest unlocked level
  const quickStart = Math.max(1, Math.min(MAX_LEVEL - 5, highestLevel - 3));
  const quickLevels = Array.from({ length: 6 }, (_, i) => quickStart + i);

  // Full era slice (100 levels per tab) inside Level Browser modal
  const eraStart = activeEra * 100 + 1;
  const eraLevels = Array.from({ length: 100 }, (_, i) => eraStart + i);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 lg:p-14 pointer-events-none">
      {/* Main asymmetric hero lockup positioned over calm negative space */}
      <div className="flex-1 flex items-center">
        <div className="w-full max-w-md lg:max-w-lg pointer-events-auto">
          <div className="flex items-center gap-3.5 mb-3">
            <BrandCrest className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
            <div>
              <h1
                className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-[#f7f3e8] hud-text-shadow leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                নকশা
              </h1>
            </div>
          </div>

          <p className="text-base sm:text-lg text-[#e0d9ca] leading-relaxed mb-5 max-w-md text-balance">
            আলপনার বৃত্ত ছোট হওয়ার আগে লক্ষ্যভেদ করুন। মোট {toBengaliDigits(MAX_LEVEL)}টি লেভেলে প্রতিটি ধাপে পয়েন্ট, গতি ও নতুন ফাঁদ বাড়বে।
          </p>

          {/* Clean unboxed metadata summary */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#c8beab] mb-6 tabular-nums">
            <span>
              সেরা স্কোর <strong className="text-[#f6dc8d] font-semibold tabular-nums">{toBengaliDigits(bestScore)}</strong>
            </span>
            <span aria-hidden="true" className="text-[#f2c14e]/50">
              ·
            </span>
            <span>
              সর্বোচ্চ লেভেল{' '}
              <strong className="text-[#f6dc8d] font-semibold tabular-nums">
                {toBengaliDigits(highestLevel)}/{toBengaliDigits(MAX_LEVEL)}
              </strong>
            </span>
            {bestCombo > 0 && (
              <>
                <span aria-hidden="true" className="text-[#f2c14e]/50">
                  ·
                </span>
                <span>
                  সেরা কম্বো{' '}
                  <strong className="text-[#2ec4b6] font-semibold tabular-nums">{toBengaliDigits(bestCombo)}</strong>
                </span>
              </>
            )}
          </div>

          {/* Primary & secondary actions: auto-surfaces Resume when mid-run checkpoint exists */}
          <div className="flex flex-wrap items-center gap-3 mb-7">
            {hasResume && activeRun && resumeConfig ? (
              <>
                <button
                  type="button"
                  data-start="true"
                  data-resume="true"
                  onClick={onResumeSaved}
                  className="cta-brass inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg text-base font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>
                    চালিয়ে যান · লেভেল {toBengaliDigits(activeRun.level)} ({toBengaliDigits(activeRun.clearedInLevel)}/
                    {toBengaliDigits(resumeConfig.targetQuota)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onStart(selectedLevel)}
                  className="btn-secondary-lacquer inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-lg text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>নতুন করে</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={() => onStart(selectedLevel)}
                className="cta-brass inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg text-base font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>খেলা শুরু করুন</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              aria-expanded={showGuide}
              className="btn-secondary-lacquer inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-lg text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>নিয়ম</span>
            </button>
          </div>

          {/* Unlocked level quick-selector + 1000-level browser trigger */}
          <div className="pt-5 border-t border-[#f2c14e]/20">
            <div className="flex items-center justify-between gap-4 mb-3">
              <span className="text-xs font-medium text-[#b9b09f] truncate">
                লেভেল {toBengaliDigits(selectedLevel)} · {activeConfig.nameBn}
              </span>
              <span className="text-xs font-semibold text-[#f6dc8d] tabular-nums whitespace-nowrap shrink-0">
                +{toBengaliDigits(activeConfig.basePoints)}/নকশা
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {quickLevels.map((lvl) => {
                const locked = lvl > highestLevel;
                const active = lvl === selectedLevel;
                const isBoss = lvl % 10 === 0;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectLevel(lvl)}
                    aria-label={
                      locked
                        ? `লেভেল ${toBengaliDigits(lvl)} বন্ধ আছে`
                        : `লেভেল ${toBengaliDigits(lvl)} নির্বাচন করুন`
                    }
                    className={`w-11 h-11 rounded-md text-sm font-semibold inline-flex items-center justify-center transition-all tabular-nums ${
                      locked
                        ? 'bg-[#0e1726]/70 border border-[#f2c14e]/12 text-[#6e7785] cursor-not-allowed'
                        : active
                        ? 'bg-[#f2c14e] text-[#111927] border border-[#fff0b8] cursor-pointer'
                        : isBoss
                        ? 'bg-[#2a223b]/90 text-[#f6dc8d] border border-[#f2c14e]/50 hover:border-[#f2c14e] cursor-pointer'
                        : 'bg-[#152338]/90 text-[#f7f3e8] border border-[#f2c14e]/28 hover:border-[#f2c14e]/65 cursor-pointer'
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : toBengaliDigits(lvl)}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setActiveEra(getEraIndex(highestLevel));
                  setShowLevelBrowser(true);
                }}
                aria-label="সব ১০০০ লেভেল দেখুন"
                className="h-11 px-3.5 rounded-md btn-secondary-lacquer text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Grid3X3 className="w-3.5 h-3.5 text-[#f6dc8d]" aria-hidden="true" />
                <span>সব {toBengaliDigits(MAX_LEVEL)}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom flat borderless control hint line */}
      <div className="text-xs sm:text-sm text-[#a8a192] flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span>অটো-সেভ চালু আছে</span>
        <span aria-hidden="true">·</span>
        <span>ট্যাপ: লক্ষ্যভেদ</span>
        <span aria-hidden="true">·</span>
        <span>P / Esc: বিরতি</span>
        <span aria-hidden="true">·</span>
        <span>M: শব্দ</span>
        <span aria-hidden="true">·</span>
        <span>R: রিস্টার্ট</span>
      </div>

      {/* Full 1000-Level Browser Modal */}
      {showLevelBrowser && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070c16]/80 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="level-browser-title"
          onClick={() => setShowLevelBrowser(false)}
        >
          <div
            className="surface-panel animate-modal-enter w-full max-w-2xl max-h-[86vh] flex flex-col rounded-xl p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-[#f2c14e]/18 mb-4">
              <div>
                <h2 id="level-browser-title" className="text-xl font-bold text-[#f7f3e8]">
                  লেভেল নির্বাচন ({toBengaliDigits(MAX_LEVEL)}টি লেভেল)
                </h2>
                <p className="text-xs text-[#b9b09f] mt-0.5 tabular-nums">
                  আনলক করা: লেভেল ১–{toBengaliDigits(highestLevel)} · প্রতি ১০তম লেভেল মহাচক্র (২× বোনাস)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLevelBrowser(false)}
                aria-label="লেভেল তালিকা বন্ধ করুন"
                className="w-9 h-9 rounded-md btn-secondary-lacquer inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* 10 Era tabs (100 levels each) */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3">
              {ERA_PALETTES.map((era, idx) => {
                const start = idx * 100 + 1;
                const end = (idx + 1) * 100;
                const isUnlocked = start <= highestLevel;
                const isSelected = activeEra === idx;
                return (
                  <button
                    key={era.nameBn}
                    type="button"
                    onClick={() => setActiveEra(idx)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                      isSelected
                        ? 'bg-[#f2c14e] text-[#111927]'
                        : isUnlocked
                        ? 'bg-[#1a2a44] text-[#f7f3e8] hover:bg-[#24395c]'
                        : 'bg-[#101a2a] text-[#6e7785] border border-[#f2c14e]/10'
                    }`}
                  >
                    {toBengaliDigits(start)}–{toBengaliDigits(end)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs text-[#c8beab] mb-2.5">
              <span>{ERA_PALETTES[activeEra].nameBn}</span>
              <button
                type="button"
                onClick={() => {
                  onSelectLevel(highestLevel);
                  setShowLevelBrowser(false);
                }}
                className="text-[#f6dc8d] hover:underline font-semibold cursor-pointer tabular-nums"
              >
                সর্বোচ্চ লেভেলে যান ({toBengaliDigits(highestLevel)})
              </button>
            </div>

            {/* Grid of 100 levels in the selected era */}
            <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {eraLevels.map((lvl) => {
                const locked = lvl > highestLevel;
                const active = lvl === selectedLevel;
                const isBoss = lvl % 10 === 0;
                const best = levelBestScores[String(lvl)];
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={locked}
                    title={
                      locked
                        ? `লেভেল ${toBengaliDigits(lvl)} বন্ধ`
                        : best
                        ? `সেরা স্কোর: ${toBengaliDigits(best)}`
                        : `লেভেল ${toBengaliDigits(lvl)}`
                    }
                    onClick={() => {
                      onSelectLevel(lvl);
                      setShowLevelBrowser(false);
                    }}
                    className={`h-11 rounded-md text-xs font-semibold flex flex-col items-center justify-center tabular-nums transition-colors ${
                      locked
                        ? 'bg-[#0e1726]/60 border border-[#f2c14e]/10 text-[#5d6777] cursor-not-allowed'
                        : active
                        ? 'bg-[#f2c14e] text-[#111927] cursor-pointer'
                        : isBoss
                        ? 'bg-[#2a223b] text-[#f6dc8d] border border-[#f2c14e]/45 hover:border-[#f2c14e] cursor-pointer'
                        : best
                        ? 'bg-[#173042] text-[#e9f5f3] border border-[#2ec4b6]/35 hover:border-[#2ec4b6] cursor-pointer'
                        : 'bg-[#152338] text-[#f7f3e8] border border-[#f2c14e]/20 hover:border-[#f2c14e]/60 cursor-pointer'
                    }`}
                  >
                    {locked ? <Lock className="w-3 h-3" aria-hidden="true" /> : toBengaliDigits(lvl)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Expanded How-to-Play Guide covering all 10 archetypes */}
      {showGuide && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070c16]/80 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="surface-panel animate-modal-enter w-full max-w-lg max-h-[85vh] flex flex-col rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-[#f2c14e]/18 mb-4">
              <h2 id="guide-title" className="text-xl font-bold text-[#f7f3e8]">
                নকশার সব চিহ্ন ও নিয়ম
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="নিয়মাবলি বন্ধ করুন"
                className="w-9 h-9 rounded-md btn-secondary-lacquer inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-sm text-[#d9d1c0]">
              {GUIDE_ORDER.map((kind) => {
                const info = ARCHETYPE_INFO_BN[kind];
                return (
                  <div key={kind} className="flex items-center gap-3.5">
                    <NodeLegendIcon kind={kind} />
                    <div>
                      <div className="font-semibold text-[#f7f3e8]">
                        {info.name}{' '}
                        <span className="text-xs font-normal text-[#f6dc8d]/85 tabular-nums">
                          (লেভেল {toBengaliDigits(info.unlockLevel)}+)
                        </span>
                      </div>
                      <div className="text-[#b5ad9e] text-xs sm:text-sm">{info.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-[#f2c14e]/18 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="cta-brass px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
