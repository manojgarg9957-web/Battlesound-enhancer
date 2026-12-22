import { useState } from 'react';
import { Award, CheckCircle2, Lock, RotateCcw, Trophy, X } from 'lucide-react';
import {
  TROPHIES,
  getMasteredComboCount,
  getRecipeMap,
  type AchievementStats,
  type TrophyDefinition,
} from '../game/achievements';
import { COMBO_RECIPES, ELEMENT_META, type ComboRecipe, type ElementKey } from '../game/types';

interface TrophiesModalProps {
  open: boolean;
  stats: AchievementStats;
  onClose: () => void;
  onReset: () => void;
  onQuickLoad?: (elements: ElementKey[]) => void;
}

type TabFilter = 'all' | 'unlocked' | 'locked' | 'combos' | 'masteryGrid';

const CATEGORY_ORDER: ComboRecipe['category'][] = ['Basic', 'Elemental', 'Arcane', 'Ritual', 'Ultimate', 'Forbidden'];

function tierColor(tier: TrophyDefinition['tier'], unlocked: boolean): string {
  if (!unlocked) return 'text-slate-400';
  switch (tier) {
    case 'Mythic':
      return 'text-rose-300';
    case 'Gold':
      return 'text-amber-300';
    case 'Silver':
      return 'text-sky-300';
    default:
      return 'text-orange-300';
  }
}

export function TrophiesModal({ open, stats, onClose, onReset, onQuickLoad }: TrophiesModalProps) {
  const [tab, setTab] = useState<TabFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const unlockedCount = TROPHIES.filter((t) => Boolean(stats.unlockedAt[t.id])).length;
  const masteredCombos = getMasteredComboCount(stats);
  const recipeMap = getRecipeMap();

  const filteredTrophies = TROPHIES.filter((t) => {
    const isUnlocked = Boolean(stats.unlockedAt[t.id]);
    if (tab === 'unlocked') return isUnlocked;
    if (tab === 'locked') return !isUnlocked;
    if (tab === 'combos') return t.category === 'Combos' || t.category === 'Elements' || t.category === 'Forbidden';
    return true;
  });

  const handleClose = () => {
    setConfirmReset(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(9, 7, 18, 0.86)' }}
      onClick={handleClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl border border-violet-300/20 text-[#efe9ff] shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(18, 13, 36, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-violet-300/15">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-amber-100">
                Arcane Trophies &amp; Combo Mastery
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono-num">
                <span className="text-amber-200 font-medium">
                  {unlockedCount} / {TROPHIES.length} Trophies
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {masteredCombos} / {COMBO_RECIPES.length} Combos Mastered
                </span>
                <span aria-hidden="true">·</span>
                <span>{stats.totalCasts} Total Casts</span>
                <span aria-hidden="true">·</span>
                <span>{stats.clashesTriggered} Clashes</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-lg text-slate-300 hover:text-amber-100 hover:bg-violet-900/40 transition-colors cursor-pointer"
            aria-label="Close trophies"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Filter Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-violet-300/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#120d26] border border-white/10">
            {(
              [
                ['all', `All (${TROPHIES.length})`],
                ['unlocked', `Unlocked (${unlockedCount})`],
                ['locked', `Locked (${TROPHIES.length - unlockedCount})`],
                ['combos', 'Element & Combo'],
                ['masteryGrid', `Combo Ledger (${masteredCombos}/${COMBO_RECIPES.length})`],
              ] as [TabFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tab === id
                    ? 'bg-[#7c5cff] text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {confirmReset ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-rose-300">Clear all trophies?</span>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Progress</span>
            </button>
          )}
        </div>

        {/* Content */}
        <div className="overflow-y-auto p-6 space-y-5">
          {tab === 'masteryGrid' ? (
            <div className="space-y-6">
              {CATEGORY_ORDER.map((cat) => {
                const list = COMBO_RECIPES.filter((r) => r.category === cat);
                const catMastered = list.filter((r) => (stats.spellCastCounts[r.key] || 0) > 0).length;
                return (
                  <section key={cat} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-violet-300/15 pb-1.5">
                      <h3 className="text-xs font-semibold tracking-wider uppercase text-amber-200/90">
                        {cat === 'Forbidden' ? 'Forbidden 5-Slot Spells' : `${cat} Spells`}
                      </h3>
                      <span className="text-xs font-mono-num text-slate-400">
                        {catMastered} / {list.length} Mastered
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {list.map((recipe) => {
                        const casts = stats.spellCastCounts[recipe.key] || 0;
                        const mastered = casts > 0;
                        return (
                          <button
                            key={recipe.key}
                            type="button"
                            onClick={() => {
                              if (onQuickLoad) {
                                onQuickLoad(recipe.elements);
                                handleClose();
                              }
                            }}
                            className={`text-left p-3 rounded-lg border transition-colors ${
                              onQuickLoad ? 'cursor-pointer hover:border-amber-300/70' : 'cursor-default'
                            } ${
                              mastered
                                ? 'border-amber-300/35 bg-[#2a204d]/70'
                                : 'border-white/10 bg-[#17112c]/65 opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`font-semibold text-sm truncate ${mastered ? 'text-amber-100' : 'text-slate-300'}`}>
                                  {recipe.name}
                                </span>
                              </div>
                              <span className="flex items-center gap-1 text-sm shrink-0">
                                {recipe.elements.map((el, idx) => (
                                  <span key={`${recipe.key}-m-${idx}`} title={ELEMENT_META[el].label}>
                                    {ELEMENT_META[el].icon}
                                  </span>
                                ))}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1.5 text-xs">
                              <span className={mastered ? 'text-emerald-300 font-medium' : 'text-slate-500'}>
                                {mastered ? 'Mastered' : 'Not cast yet'}
                              </span>
                              <span className="font-mono-num text-slate-300">
                                {casts}x cast
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : filteredTrophies.length === 0 ? (
            <div className="text-center py-12 text-sm text-slate-400">
              No trophies match this filter yet. Cast elemental combos in any mode to unlock trophies.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredTrophies.map((trophy) => {
                const rawProg = trophy.getProgress(stats);
                const current = Math.min(trophy.target, rawProg);
                const pct = Math.max(0, Math.min(100, (current / Math.max(1, trophy.target)) * 100));
                const unlockedAt = stats.unlockedAt[trophy.id];
                const unlocked = Boolean(unlockedAt);
                const singleRecipe =
                  trophy.comboKeys && trophy.comboKeys.length === 1
                    ? recipeMap.get(trophy.comboKeys[0])
                    : undefined;

                return (
                  <div
                    key={trophy.id}
                    className={`p-4 rounded-lg border transition-colors ${
                      unlocked
                        ? 'border-amber-300/40 bg-[#2a1f4b]/75'
                        : 'border-violet-300/15 bg-[#17112c]/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className={`font-semibold text-sm ${unlocked ? 'text-amber-100' : 'text-slate-200'}`}>
                            {trophy.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] mt-0.5 text-slate-400">
                          <span className={`font-medium ${tierColor(trophy.tier, unlocked)}`}>{trophy.tier}</span>
                          <span aria-hidden="true">·</span>
                          <span>{trophy.category}</span>
                          {unlockedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{new Date(unlockedAt).toLocaleDateString()}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {unlocked ? (
                          <CheckCircle2 className="w-5 h-5 text-amber-300" aria-label="Unlocked" />
                        ) : (
                          <Lock className="w-4 h-4 text-slate-500" aria-label="Locked" />
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-300/90 mt-2 leading-relaxed">{trophy.description}</p>

                    {(trophy.element || singleRecipe) && (
                      <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-400">
                        {trophy.element && (
                          <span>
                            {ELEMENT_META[trophy.element].icon} {ELEMENT_META[trophy.element].label}
                          </span>
                        )}
                        {singleRecipe && (
                          <span className="flex items-center gap-1">
                            {singleRecipe.elements.map((el, idx) => (
                              <span key={`${trophy.id}-el-${idx}`} title={ELEMENT_META[el].label}>
                                {ELEMENT_META[el].icon}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] font-mono-num mb-1">
                        <span className={unlocked ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                          {unlocked ? 'Completed' : 'Progress'}
                        </span>
                        <span className={unlocked ? 'text-amber-200 font-semibold' : 'text-slate-300'}>
                          {current} / {trophy.target}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden bg-black/40 border border-white/10">
                        <div
                          className={`h-full transition-[width] duration-300 ${
                            unlocked ? 'bg-amber-400' : 'bg-[#7c5cff]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer summary */}
        <div className="px-6 py-3 border-t border-violet-300/15 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-300/85" />
            <span>
              Boss Wins: <strong className="text-slate-200 font-mono-num">{stats.bossWins}</strong> · Online Wins:{' '}
              <strong className="text-slate-200 font-mono-num">{stats.mpWins}</strong> · Best Wave:{' '}
              <strong className="text-slate-200 font-mono-num">{stats.highestWave}</strong>
            </span>
          </div>
          {onQuickLoad && tab === 'masteryGrid' && (
            <span className="text-amber-200/80">Click any combo to load its runes</span>
          )}
        </div>
      </div>
    </div>
  );
}
