import { COMBO_RECIPES, type ComboRecipe, type ElementKey, type GameMode } from './types';

export type TrophyCategory = 'Milestones' | 'Elements' | 'Combos' | 'Forbidden' | 'Combat';

export interface AchievementStats {
  totalCasts: number;
  spellCastCounts: Record<string, number>;
  elementUsageCounts: Record<ElementKey, number>;
  clashesTriggered: number;
  beamClashesTriggered: number;
  steamClashesTriggered: number;
  bossWins: number;
  mpWins: number;
  highestWave: number;
  ritualsCompleted?: number;
  bossPhase3Reached?: number;
  waveEventsCleared?: number;
  unlockedAt: Record<string, number>;
}

export interface TrophyDefinition {
  id: string;
  title: string;
  description: string;
  category: TrophyCategory;
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Mythic';
  target: number;
  comboKeys?: string[];
  element?: ElementKey;
  getProgress: (stats: AchievementStats) => number;
}

const STORAGE_KEY = 'sigil_trophies_v1';

const BASIC_COMBO_KEYS = COMBO_RECIPES.filter((r) => r.category === 'Basic').map((r) => r.key);
const FORBIDDEN_COMBO_KEYS = COMBO_RECIPES.filter((r) => r.category === 'Forbidden').map((r) => r.key);
const RITUAL_COMBO_KEYS = COMBO_RECIPES.filter((r) => r.category === 'Ritual').map((r) => r.key);
const ALL_COMBO_KEYS = COMBO_RECIPES.map((r) => r.key);

function countMastered(stats: AchievementStats, keys: string[]): number {
  let count = 0;
  for (const k of keys) {
    if ((stats.spellCastCounts[k] || 0) > 0) count += 1;
  }
  return count;
}

export const TROPHIES: TrophyDefinition[] = [
  {
    id: 'first_cast',
    title: 'First Spark',
    description: 'Weave and unleash your very first elemental combo.',
    category: 'Milestones',
    tier: 'Bronze',
    target: 1,
    getProgress: (s) => s.totalCasts,
  },
  {
    id: 'casts_25',
    title: 'Apprentice Weaver',
    description: 'Cast 25 elemental combos in the arena.',
    category: 'Milestones',
    tier: 'Bronze',
    target: 25,
    getProgress: (s) => s.totalCasts,
  },
  {
    id: 'casts_100',
    title: 'Archmage Tactician',
    description: 'Cast 100 elemental combos across any game mode.',
    category: 'Milestones',
    tier: 'Gold',
    target: 100,
    getProgress: (s) => s.totalCasts,
  },
  {
    id: 'all_basic',
    title: 'Foundations of Magic',
    description: 'Cast every Basic spell in the Grimoire at least once.',
    category: 'Combos',
    tier: 'Silver',
    target: BASIC_COMBO_KEYS.length,
    comboKeys: BASIC_COMBO_KEYS,
    getProgress: (s) => countMastered(s, BASIC_COMBO_KEYS),
  },
  {
    id: 'elem_fire_15',
    title: 'Pyromancer',
    description: 'Unleash 15 combos infused with Fire.',
    category: 'Elements',
    tier: 'Silver',
    target: 15,
    element: 'fire',
    getProgress: (s) => s.elementUsageCounts.fire || 0,
  },
  {
    id: 'elem_wind_15',
    title: 'Tempest Caller',
    description: 'Unleash 15 combos infused with Wind.',
    category: 'Elements',
    tier: 'Silver',
    target: 15,
    element: 'wind',
    getProgress: (s) => s.elementUsageCounts.wind || 0,
  },
  {
    id: 'elem_water_15',
    title: 'Tidebinder',
    description: 'Unleash 15 combos infused with Water.',
    category: 'Elements',
    tier: 'Silver',
    target: 15,
    element: 'water',
    getProgress: (s) => s.elementUsageCounts.water || 0,
  },
  {
    id: 'elem_earth_15',
    title: 'Geomancer',
    description: 'Unleash 15 combos infused with Earth.',
    category: 'Elements',
    tier: 'Silver',
    target: 15,
    element: 'earth',
    getProgress: (s) => s.elementUsageCounts.earth || 0,
  },
  {
    id: 'elem_light_15',
    title: 'Luminarch',
    description: 'Unleash 15 combos infused with Light.',
    category: 'Elements',
    tier: 'Silver',
    target: 15,
    element: 'light',
    getProgress: (s) => s.elementUsageCounts.light || 0,
  },
  {
    id: 'elem_dark_15',
    title: 'Voidwalker',
    description: 'Unleash 15 combos infused with Dark.',
    category: 'Elements',
    tier: 'Silver',
    target: 15,
    element: 'dark',
    getProgress: (s) => s.elementUsageCounts.dark || 0,
  },
  {
    id: 'combo_dragon',
    title: 'Dragon Rider',
    description: 'Summon the Fire Dragon 3 times.',
    category: 'Combos',
    tier: 'Silver',
    target: 3,
    comboKeys: ['fire+fire+wind'],
    getProgress: (s) => s.spellCastCounts['fire+fire+wind'] || 0,
  },
  {
    id: 'combo_cleave',
    title: 'World Cutter',
    description: 'Unleash Cleave 3 times from Void Gale.',
    category: 'Combos',
    tier: 'Gold',
    target: 3,
    comboKeys: ['dark+wind+fire'],
    getProgress: (s) => s.spellCastCounts['dark+wind+fire'] || 0,
  },
  {
    id: 'combo_gate',
    title: 'Blade Sovereign',
    description: 'Summon Gate of Blades 3 times.',
    category: 'Combos',
    tier: 'Gold',
    target: 3,
    comboKeys: ['light+light+light+light'],
    getProgress: (s) => s.spellCastCounts['light+light+light+light'] || 0,
  },
  {
    id: 'combo_supernova',
    title: 'Starforger',
    description: 'Detonate Supernova 3 times.',
    category: 'Combos',
    tier: 'Gold',
    target: 3,
    comboKeys: ['light+light+fire+fire'],
    getProgress: (s) => s.spellCastCounts['light+light+fire+fire'] || 0,
  },
  {
    id: 'unique_15',
    title: 'Elemental Lexicon',
    description: 'Master 15 distinct combos from the Grimoire.',
    category: 'Combos',
    tier: 'Silver',
    target: 15,
    getProgress: (s) => countMastered(s, ALL_COMBO_KEYS),
  },
  {
    id: 'unique_30',
    title: 'Arcane Polymath',
    description: 'Master 30 distinct combos from the Grimoire.',
    category: 'Combos',
    tier: 'Gold',
    target: 30,
    getProgress: (s) => countMastered(s, ALL_COMBO_KEYS),
  },
  {
    id: 'unique_all',
    title: 'Supreme Grimoire',
    description: `Master all ${ALL_COMBO_KEYS.length} elemental combos in Sigil Duel.`,
    category: 'Combos',
    tier: 'Mythic',
    target: ALL_COMBO_KEYS.length,
    getProgress: (s) => countMastered(s, ALL_COMBO_KEYS),
  },
  {
    id: 'forbidden_1',
    title: 'Forbidden Initiate',
    description: 'Cast your first 5-slot Forbidden spell.',
    category: 'Forbidden',
    tier: 'Silver',
    target: 1,
    getProgress: (s) => countMastered(s, FORBIDDEN_COMBO_KEYS),
  },
  {
    id: 'forbidden_5',
    title: 'Calamity Sovereign',
    description: 'Master 5 distinct Forbidden 5-slot spells.',
    category: 'Forbidden',
    tier: 'Gold',
    target: 5,
    getProgress: (s) => countMastered(s, FORBIDDEN_COMBO_KEYS),
  },
  {
    id: 'forbidden_all',
    title: 'Forbidden Pantheon',
    description: `Master all ${FORBIDDEN_COMBO_KEYS.length} Forbidden 5-slot spells.`,
    category: 'Forbidden',
    tier: 'Mythic',
    target: FORBIDDEN_COMBO_KEYS.length,
    getProgress: (s) => countMastered(s, FORBIDDEN_COMBO_KEYS),
  },
  {
    id: 'clash_5',
    title: 'Spellbreaker',
    description: 'Trigger 5 mid-air attack clashes against rival spells.',
    category: 'Combat',
    tier: 'Silver',
    target: 5,
    getProgress: (s) => s.clashesTriggered,
  },
  {
    id: 'beam_clash',
    title: 'Duel of Wills',
    description: 'Lock into a live Beam Clash struggle.',
    category: 'Combat',
    tier: 'Gold',
    target: 1,
    getProgress: (s) => s.beamClashesTriggered,
  },
  {
    id: 'boss_win',
    title: 'Boss Vanquisher',
    description: 'Defeat the Arcane Boss in Solo Boss Fight.',
    category: 'Combat',
    tier: 'Gold',
    target: 1,
    getProgress: (s) => s.bossWins,
  },
  {
    id: 'boss_phase_3',
    title: 'Eclipse Witness',
    description: 'Push the Arcane Boss into Phase 3 (Eclipse Storm).',
    category: 'Combat',
    tier: 'Silver',
    target: 1,
    getProgress: (s) => s.bossPhase3Reached || 0,
  },
  {
    id: 'wave_5',
    title: 'Wave Conqueror',
    description: 'Reach Wave 5 in Wave Arena.',
    category: 'Combat',
    tier: 'Gold',
    target: 5,
    getProgress: (s) => s.highestWave,
  },
  {
    id: 'wave_event_clear',
    title: 'Storm Survivor',
    description: 'Clear a special Wave Arena event wave (Wave 3, 6, 9…).',
    category: 'Combat',
    tier: 'Silver',
    target: 1,
    getProgress: (s) => s.waveEventsCleared || 0,
  },
  {
    id: 'wave_10',
    title: 'Arena Legend',
    description: 'Reach Wave 10 in Wave Arena.',
    category: 'Combat',
    tier: 'Mythic',
    target: 10,
    getProgress: (s) => s.highestWave,
  },
  {
    id: 'mp_win',
    title: 'Arena Champion',
    description: 'Win an Online 1v1 or 2v2 Multiplayer duel.',
    category: 'Combat',
    tier: 'Gold',
    target: 1,
    getProgress: (s) => s.mpWins,
  },
  {
    id: 'ritual_first',
    title: 'Ritual Initiate',
    description: 'Complete your first channeled 4-slot Ritual Spell inside its floor sigil.',
    category: 'Milestones',
    tier: 'Silver',
    target: 1,
    getProgress: (s) => s.ritualsCompleted || 0,
  },
  {
    id: 'ritual_5',
    title: 'Grand Ritualist',
    description: 'Complete 5 channeled Ritual Spells in combat.',
    category: 'Combat',
    tier: 'Gold',
    target: 5,
    getProgress: (s) => s.ritualsCompleted || 0,
  },
  {
    id: 'ritual_all',
    title: 'Awakened Master',
    description: 'Complete all 6 distinct elemental Ritual Spells at least once.',
    category: 'Combos',
    tier: 'Mythic',
    target: RITUAL_COMBO_KEYS.length,
    getProgress: (s) => countMastered(s, RITUAL_COMBO_KEYS),
  },
];

export function createEmptyAchievementStats(): AchievementStats {
  return {
    totalCasts: 0,
    spellCastCounts: {},
    elementUsageCounts: {
      fire: 0,
      wind: 0,
      water: 0,
      earth: 0,
      light: 0,
      dark: 0,
    },
    clashesTriggered: 0,
    beamClashesTriggered: 0,
    steamClashesTriggered: 0,
    bossWins: 0,
    mpWins: 0,
    highestWave: 0,
    ritualsCompleted: 0,
    bossPhase3Reached: 0,
    waveEventsCleared: 0,
    unlockedAt: {},
  };
}

export function loadAchievementStats(): AchievementStats {
  const base = createEmptyAchievementStats();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AchievementStats>;
    return {
      totalCasts: typeof parsed.totalCasts === 'number' ? parsed.totalCasts : 0,
      spellCastCounts: parsed.spellCastCounts && typeof parsed.spellCastCounts === 'object' ? { ...parsed.spellCastCounts } : {},
      elementUsageCounts: {
        ...base.elementUsageCounts,
        ...(parsed.elementUsageCounts || {}),
      },
      clashesTriggered: typeof parsed.clashesTriggered === 'number' ? parsed.clashesTriggered : 0,
      beamClashesTriggered: typeof parsed.beamClashesTriggered === 'number' ? parsed.beamClashesTriggered : 0,
      steamClashesTriggered: typeof parsed.steamClashesTriggered === 'number' ? parsed.steamClashesTriggered : 0,
      bossWins: typeof parsed.bossWins === 'number' ? parsed.bossWins : 0,
      mpWins: typeof parsed.mpWins === 'number' ? parsed.mpWins : 0,
      highestWave: typeof parsed.highestWave === 'number' ? parsed.highestWave : 0,
      ritualsCompleted: typeof parsed.ritualsCompleted === 'number' ? parsed.ritualsCompleted : 0,
      bossPhase3Reached: typeof parsed.bossPhase3Reached === 'number' ? parsed.bossPhase3Reached : 0,
      waveEventsCleared: typeof parsed.waveEventsCleared === 'number' ? parsed.waveEventsCleared : 0,
      unlockedAt: parsed.unlockedAt && typeof parsed.unlockedAt === 'object' ? { ...parsed.unlockedAt } : {},
    };
  } catch {
    return base;
  }
}

export function saveAchievementStats(stats: AchievementStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export function evaluateUnlocks(stats: AchievementStats): TrophyDefinition[] {
  const newlyUnlocked: TrophyDefinition[] = [];
  const now = Date.now();
  for (const trophy of TROPHIES) {
    if (stats.unlockedAt[trophy.id]) continue;
    if (trophy.getProgress(stats) >= trophy.target) {
      stats.unlockedAt[trophy.id] = now;
      newlyUnlocked.push(trophy);
    }
  }
  return newlyUnlocked;
}

export function recordSpellCastStats(
  prev: AchievementStats,
  payload: { comboKey: string; elements: ElementKey[] }
): { next: AchievementStats; unlocked: TrophyDefinition[] } {
  const next: AchievementStats = {
    ...prev,
    totalCasts: prev.totalCasts + 1,
    spellCastCounts: {
      ...prev.spellCastCounts,
      [payload.comboKey]: (prev.spellCastCounts[payload.comboKey] || 0) + 1,
    },
    elementUsageCounts: { ...prev.elementUsageCounts },
    unlockedAt: { ...prev.unlockedAt },
  };
  const uniqueEls = new Set<ElementKey>(payload.elements);
  uniqueEls.forEach((el) => {
    next.elementUsageCounts[el] = (next.elementUsageCounts[el] || 0) + 1;
  });
  const unlocked = evaluateUnlocks(next);
  saveAchievementStats(next);
  return { next, unlocked };
}

export function recordClashStats(
  prev: AchievementStats,
  payload: { reaction: string; isBeamClash: boolean }
): { next: AchievementStats; unlocked: TrophyDefinition[] } {
  const next: AchievementStats = {
    ...prev,
    clashesTriggered: prev.clashesTriggered + 1,
    beamClashesTriggered: prev.beamClashesTriggered + (payload.isBeamClash ? 1 : 0),
    steamClashesTriggered: prev.steamClashesTriggered + (payload.reaction === 'steam' ? 1 : 0),
    unlockedAt: { ...prev.unlockedAt },
  };
  const unlocked = evaluateUnlocks(next);
  saveAchievementStats(next);
  return { next, unlocked };
}

export function recordModeOutcomeStats(
  prev: AchievementStats,
  payload: { mode: GameMode; win: boolean; wave?: number }
): { next: AchievementStats; unlocked: TrophyDefinition[] } {
  const next: AchievementStats = {
    ...prev,
    bossWins: prev.bossWins + (payload.mode === 'duel' && payload.win ? 1 : 0),
    mpWins: prev.mpWins + (payload.mode === 'multiplayer' && payload.win ? 1 : 0),
    highestWave: Math.max(prev.highestWave, payload.wave || 0),
    unlockedAt: { ...prev.unlockedAt },
  };
  const unlocked = evaluateUnlocks(next);
  saveAchievementStats(next);
  return { next, unlocked };
}

export function recordRitualStats(
  prev: AchievementStats
): { next: AchievementStats; unlocked: TrophyDefinition[] } {
  const next: AchievementStats = {
    ...prev,
    ritualsCompleted: (prev.ritualsCompleted || 0) + 1,
    unlockedAt: { ...prev.unlockedAt },
  };
  const unlocked = evaluateUnlocks(next);
  saveAchievementStats(next);
  return { next, unlocked };
}

export function recordBossPhaseStats(
  prev: AchievementStats,
  phase: 1 | 2 | 3
): { next: AchievementStats; unlocked: TrophyDefinition[] } {
  const next: AchievementStats = {
    ...prev,
    bossPhase3Reached: Math.max(prev.bossPhase3Reached || 0, phase >= 3 ? 1 : 0),
    unlockedAt: { ...prev.unlockedAt },
  };
  const unlocked = evaluateUnlocks(next);
  saveAchievementStats(next);
  return { next, unlocked };
}

export function recordWaveEventClearStats(
  prev: AchievementStats
): { next: AchievementStats; unlocked: TrophyDefinition[] } {
  const next: AchievementStats = {
    ...prev,
    waveEventsCleared: (prev.waveEventsCleared || 0) + 1,
    unlockedAt: { ...prev.unlockedAt },
  };
  const unlocked = evaluateUnlocks(next);
  saveAchievementStats(next);
  return { next, unlocked };
}

export function getMasteredComboCount(stats: AchievementStats): number {
  return countMastered(stats, ALL_COMBO_KEYS);
}

export function getRecipeMap(): Map<string, ComboRecipe> {
  return new Map(COMBO_RECIPES.map((r) => [r.key, r]));
}
