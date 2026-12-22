import { BookOpen, X } from 'lucide-react';
import { COMBO_RECIPES, ELEMENT_META, type ComboRecipe, type ElementKey } from '../game/types';

interface SpellbookModalProps {
  open: boolean;
  onClose: () => void;
  onQuickLoad?: (elements: ElementKey[]) => void;
}

const CATEGORIES: ComboRecipe['category'][] = ['Basic', 'Elemental', 'Arcane', 'Ritual', 'Ultimate', 'Forbidden'];

export function SpellbookModal({ open, onClose, onQuickLoad }: SpellbookModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(9, 7, 18, 0.86)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-xl border border-violet-300/20 text-[#efe9ff] shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(18, 13, 36, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-violet-300/15">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-amber-100">Grimoire of Sigils</h2>
              <p className="text-xs text-slate-400">
                {COMBO_RECIPES.length} exact-order elemental combos · Click any spell to load its runes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-amber-100 hover:bg-violet-900/40 transition-colors cursor-pointer"
            aria-label="Close grimoire"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {CATEGORIES.map((cat) => {
            const list = COMBO_RECIPES.filter((r) => r.category === cat);
            const isUlt = cat === 'Ultimate';
            const isForbidden = cat === 'Forbidden';
            const isRitual = cat === 'Ritual';
            return (
              <section key={cat} className="space-y-3">
                <h3
                  className={`text-xs font-semibold tracking-wider uppercase border-b pb-1.5 ${
                    isForbidden
                      ? 'text-rose-300 border-rose-500/45'
                      : isRitual
                        ? 'text-cyan-300 border-cyan-400/40'
                        : isUlt
                          ? 'text-amber-300 border-amber-400/35'
                          : 'text-amber-200/80 border-violet-300/15'
                  }`}
                >
                  {isForbidden
                    ? `Forbidden 5-Slot Spells (${list.length})`
                    : isRitual
                      ? `Channeling & Ritual Spells — Hold Cast Inside Circle (${list.length})`
                      : `${cat} Spells (${list.length})`}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {list.map((recipe) => (
                    <button
                      key={recipe.key}
                      type="button"
                      onClick={() => {
                        if (onQuickLoad) {
                          onQuickLoad(recipe.elements);
                          onClose();
                        }
                      }}
                      className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer group ${
                        isForbidden
                          ? 'border-rose-500/45 hover:border-amber-300/85'
                          : isRitual
                            ? 'border-cyan-400/40 hover:border-cyan-200/80'
                            : isUlt
                              ? 'border-amber-400/40 hover:border-amber-300/80'
                              : 'border-violet-300/15 hover:border-amber-300/45'
                      }`}
                      style={{
                        backgroundColor: isForbidden
                          ? 'rgba(105, 16, 44, 0.34)'
                          : isRitual
                            ? 'rgba(14, 74, 92, 0.32)'
                            : isUlt
                              ? 'rgba(120, 74, 16, 0.28)'
                              : 'rgba(42, 32, 82, 0.35)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-semibold text-sm text-[#ece4f6] group-hover:text-amber-200 transition-colors">
                          {recipe.name}
                        </span>
                        <span className="flex items-center gap-1 text-sm shrink-0">
                          {recipe.elements.map((el, idx) => (
                            <span key={`${recipe.key}-${idx}`} title={ELEMENT_META[el].label}>
                              {ELEMENT_META[el].icon}
                            </span>
                          ))}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 leading-relaxed">{recipe.summary}</p>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
