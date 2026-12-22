import type { ElementKey, GameMode } from './types';

export type MasteryBranch = 'core' | 'left' | 'right' | 'apex';

export interface MasteryNodeDef {
  id: string;
  element: ElementKey;
  tier: 1 | 2 | 3;
  branch: MasteryBranch;
  name: string;
  cost: number;
  requires: string[];
  requiresAny?: string[];
  summary: string;
  statTag: string;
}

export interface MasteryState {
  version: 1;
  unlockedNodes: Record<string, boolean>;
  elementXp: Record<ElementKey, number>;
  bonusPoints: number;
  ritualsCompleted: number;
}

export interface MasteryBonuses {
  elementDamageMult: Record<ElementKey, number>;
  allSpellDamageMult: number;
  statusDurationMult: Record<ElementKey, number>;
  projectileSpeedMult: number;
  moveSpeedMult: number;
  castCooldownMult: number;
  ultCooldownMult: number;
  shieldDurationMult: number;
  healingMult: number;
  dragonDurationBonusSec: number;
  waterOrbDurationBonusSec: number;
  echoCloneDurationBonusSec: number;
  maxHpBonus: number;
  ritualSpeedMult: number;
  ritualDamageReduction: number;
  ritualCompletionHeal: number;
  waterCastHeal: number;
  aoeRadiusMult: number;
  forbiddenDamageMult: number;
}

const MASTERY_STORAGE_KEY = 'sigil_mastery_v1';
export const STARTING_MASTERY_POINTS = 3;
export const XP_PER_MASTERY_POINT = 30;

export const MASTERY_ELEMENTS: readonly ElementKey[] = [
  'fire',
  'wind',
  'water',
  'earth',
  'light',
  'dark',
] as const;

export const MASTERY_NODES: MasteryNodeDef[] = [
  // FIRE TREE
  {
    id: 'fire_1',
    element: 'fire',
    tier: 1,
    branch: 'core',
    name: 'Kindled Ember',
    cost: 1,
    requires: [],
    summary: 'Deepens your inner flame, boosting Fire & explosion damage by 12%.',
    statTag: '+12% Fire Dmg',
  },
  {
    id: 'fire_2a',
    element: 'fire',
    tier: 2,
    branch: 'left',
    name: 'Cinder Lash',
    cost: 1,
    requires: ['fire_1'],
    summary: 'Scorching wounds linger longer, extending Burn & Melt durations by 35%.',
    statTag: '+35% Burn/Melt',
  },
  {
    id: 'fire_2b',
    element: 'fire',
    tier: 2,
    branch: 'right',
    name: "Dragon's Lung",
    cost: 1,
    requires: ['fire_1'],
    summary: 'Extends Fire Dragon Flight by +2.5s and fuels wider thermal shockwaves.',
    statTag: '+2.5s Dragon',
  },
  {
    id: 'fire_3',
    element: 'fire',
    tier: 3,
    branch: 'apex',
    name: 'Solar Overdrive',
    cost: 2,
    requires: [],
    requiresAny: ['fire_2a', 'fire_2b'],
    summary: 'Apex pyromancy: +15% Fire potency and 15% faster Ritual channeling.',
    statTag: '+15% Fire · +15% Channel',
  },

  // WIND TREE
  {
    id: 'wind_1',
    element: 'wind',
    tier: 1,
    branch: 'core',
    name: 'Tailwind Stride',
    cost: 1,
    requires: [],
    summary: 'Carries your footsteps on gentle currents, increasing movement speed by 12%.',
    statTag: '+12% Move Speed',
  },
  {
    id: 'wind_2a',
    element: 'wind',
    tier: 2,
    branch: 'left',
    name: 'Gale Velocity',
    cost: 1,
    requires: ['wind_1'],
    summary: 'Accelerates projectiles launched from your staff by 18%.',
    statTag: '+18% Proj Speed',
  },
  {
    id: 'wind_2b',
    element: 'wind',
    tier: 2,
    branch: 'right',
    name: 'Swift Sigils',
    cost: 1,
    requires: ['wind_1'],
    summary: 'Streamlines rune weaving, cutting global cast recovery delay by 20%.',
    statTag: '-20% Cast Delay',
  },
  {
    id: 'wind_3',
    element: 'wind',
    tier: 3,
    branch: 'apex',
    name: 'Tempest Conduit',
    cost: 2,
    requires: [],
    requiresAny: ['wind_2a', 'wind_2b'],
    summary: 'Apex aeromancy: +16% Wind & Lightning damage and +18% Ritual speed.',
    statTag: '+16% Wind · +18% Channel',
  },

  // WATER TREE
  {
    id: 'water_1',
    element: 'water',
    tier: 1,
    branch: 'core',
    name: 'Tidal Reservoir',
    cost: 1,
    requires: [],
    summary: 'Enriches hydro spells for +12% Water & Ice damage and +3s Water Orb hover.',
    statTag: '+12% Water · +3s Orb',
  },
  {
    id: 'water_2a',
    element: 'water',
    tier: 2,
    branch: 'left',
    name: 'Permafrost Grip',
    cost: 1,
    requires: ['water_1'],
    summary: 'Locks moisture into frost, extending Wet, Chill & Frostbitten by 35%.',
    statTag: '+35% Frost/Wet',
  },
  {
    id: 'water_2b',
    element: 'water',
    tier: 2,
    branch: 'right',
    name: 'Soothing Current',
    cost: 1,
    requires: ['water_1'],
    summary: 'Casting any Water combo restores +3 HP in solo modes and boosts Ritual healing.',
    statTag: '+3 HP on Water Cast',
  },
  {
    id: 'water_3',
    element: 'water',
    tier: 3,
    branch: 'apex',
    name: 'Abyssal Tide',
    cost: 2,
    requires: [],
    requiresAny: ['water_2a', 'water_2b'],
    summary: 'Apex hydromancy: +15% Water/Ice damage and +18% wider splash/wave radius.',
    statTag: '+15% Water · +18% AoE',
  },

  // EARTH TREE
  {
    id: 'earth_1',
    element: 'earth',
    tier: 1,
    branch: 'core',
    name: 'Stonebound Vitality',
    cost: 1,
    requires: [],
    summary: 'Hardens your resolve with +15% Earth damage and +15 Max HP in solo play.',
    statTag: '+15% Earth · +15 HP',
  },
  {
    id: 'earth_2a',
    element: 'earth',
    tier: 2,
    branch: 'left',
    name: 'Shattering Mass',
    cost: 1,
    requires: ['earth_1'],
    summary: 'Increases heavy impact force and extends Brittle, Bogged & Rooted by 35%.',
    statTag: '+35% Earth Status',
  },
  {
    id: 'earth_2b',
    element: 'earth',
    tier: 2,
    branch: 'right',
    name: 'Bastion Ward',
    cost: 1,
    requires: ['earth_1'],
    summary: 'Fortifies shields & Crystal Barriers so protective wards last 25% longer.',
    statTag: '+25% Shield Dur',
  },
  {
    id: 'earth_3',
    element: 'earth',
    tier: 3,
    branch: 'apex',
    name: 'Tectonic Anchor',
    cost: 2,
    requires: [],
    requiresAny: ['earth_2a', 'earth_2b'],
    summary: 'Apex geomancy: Unbreakable poise granting 35% damage reduction during Rituals.',
    statTag: '-35% Ritual Dmg Taken',
  },

  // LIGHT TREE
  {
    id: 'light_1',
    element: 'light',
    tier: 1,
    branch: 'core',
    name: 'Radiant Focus',
    cost: 1,
    requires: [],
    summary: 'Sharpens solar beams & blades for +12% Light damage and +12% burst radius.',
    statTag: '+12% Light · +12% AoE',
  },
  {
    id: 'light_2a',
    element: 'light',
    tier: 2,
    branch: 'left',
    name: 'Prismatic Mend',
    cost: 1,
    requires: ['light_1'],
    summary: 'Amplifies all healing spells, Ritual mends, and wave-clear recovery by 25%.',
    statTag: '+25% Healing',
  },
  {
    id: 'light_2b',
    element: 'light',
    tier: 2,
    branch: 'right',
    name: 'Aegis Convergence',
    cost: 1,
    requires: ['light_1'],
    summary: 'Accelerates Ultimate & Forbidden sigil cooldown recovery by 20%.',
    statTag: '-20% Ult/Forb CD',
  },
  {
    id: 'light_3',
    element: 'light',
    tier: 3,
    branch: 'apex',
    name: 'Celestial Invocation',
    cost: 2,
    requires: [],
    requiresAny: ['light_2a', 'light_2b'],
    summary: 'Apex lumina: +22% Ritual channeling speed and +15% Light & Ultimate potency.',
    statTag: '+22% Channel · +15% Light',
  },

  // DARK TREE
  {
    id: 'dark_1',
    element: 'dark',
    tier: 1,
    branch: 'core',
    name: 'Shadowcraft',
    cost: 1,
    requires: [],
    summary: 'Infuses void sigils for +12% Dark damage and +20% Blind & Bleed duration.',
    statTag: '+12% Dark Dmg',
  },
  {
    id: 'dark_2a',
    element: 'dark',
    tier: 2,
    branch: 'left',
    name: 'Soul Harvester',
    cost: 1,
    requires: ['dark_1'],
    summary: 'Cursed, Corrupted & Soulbrand afflictions last 35% longer on targets.',
    statTag: '+35% Curse/Drain',
  },
  {
    id: 'dark_2b',
    element: 'dark',
    tier: 2,
    branch: 'right',
    name: 'Phantom Echo',
    cost: 1,
    requires: ['dark_1'],
    summary: 'Sustains spectral projections, extending Echo Casting & Shadow Clones by +2.5s.',
    statTag: '+2.5s Echo/Clones',
  },
  {
    id: 'dark_3',
    element: 'dark',
    tier: 3,
    branch: 'apex',
    name: 'Oblivion Pact',
    cost: 2,
    requires: [],
    requiresAny: ['dark_2a', 'dark_2b'],
    summary: 'Apex voidcraft: +16% Forbidden & Dark damage; completing a Ritual heals +6 HP.',
    statTag: '+16% Forb · +6 HP Ritual',
  },
];

const NODE_BY_ID = new Map<string, MasteryNodeDef>(MASTERY_NODES.map((n) => [n.id, n]));

export function createEmptyMasteryState(): MasteryState {
  return {
    version: 1,
    unlockedNodes: {},
    elementXp: {
      fire: 0,
      wind: 0,
      water: 0,
      earth: 0,
      light: 0,
      dark: 0,
    },
    bonusPoints: 0,
    ritualsCompleted: 0,
  };
}

export function loadMasteryState(): MasteryState {
  const base = createEmptyMasteryState();
  try {
    const raw = localStorage.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<MasteryState>;
    const unlockedNodes: Record<string, boolean> = {};
    if (parsed.unlockedNodes && typeof parsed.unlockedNodes === 'object') {
      for (const [k, v] of Object.entries(parsed.unlockedNodes)) {
        if (v === true && NODE_BY_ID.has(k)) unlockedNodes[k] = true;
      }
    }
    const elementXp = { ...base.elementXp };
    if (parsed.elementXp && typeof parsed.elementXp === 'object') {
      for (const el of MASTERY_ELEMENTS) {
        const val = (parsed.elementXp as Record<string, unknown>)[el];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          elementXp[el] = val;
        }
      }
    }
    return {
      version: 1,
      unlockedNodes,
      elementXp,
      bonusPoints: typeof parsed.bonusPoints === 'number' && Number.isFinite(parsed.bonusPoints) ? Math.max(0, parsed.bonusPoints) : 0,
      ritualsCompleted:
        typeof parsed.ritualsCompleted === 'number' && Number.isFinite(parsed.ritualsCompleted)
          ? Math.max(0, parsed.ritualsCompleted)
          : 0,
    };
  } catch {
    return base;
  }
}

export function saveMasteryState(state: MasteryState): void {
  try {
    localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function getTotalElementXp(state: MasteryState): number {
  let total = 0;
  for (const el of MASTERY_ELEMENTS) {
    total += state.elementXp[el] || 0;
  }
  return total;
}

export function getMasteryPointsSummary(state: MasteryState): {
  total: number;
  spent: number;
  available: number;
  totalXp: number;
  nextPointInXp: number;
} {
  const totalXp = getTotalElementXp(state);
  const earnedFromXp = Math.floor(totalXp / XP_PER_MASTERY_POINT);
  const total = STARTING_MASTERY_POINTS + earnedFromXp + state.bonusPoints;
  let spent = 0;
  for (const node of MASTERY_NODES) {
    if (state.unlockedNodes[node.id]) spent += node.cost;
  }
  const available = Math.max(0, total - spent);
  const remainder = totalXp % XP_PER_MASTERY_POINT;
  const nextPointInXp = XP_PER_MASTERY_POINT - remainder;
  return { total, spent, available, totalXp, nextPointInXp };
}

export function getElementRankInfo(xp: number): {
  rank: number;
  title: string;
  progressPct: number;
  nextThreshold: number;
} {
  const thresholds = [0, 40, 100, 180, 280, 420];
  const titles = ['Initiate', 'Adept', 'Invoker', 'Savant', 'Archon', 'Ascendant'];
  let rank = 1;
  for (let i = 1; i < thresholds.length; i++) {
    if (xp >= thresholds[i]) rank = i + 1;
  }
  const idx = rank - 1;
  const curBase = thresholds[idx] ?? 0;
  const nextThreshold = thresholds[idx + 1] ?? curBase + 160;
  const span = Math.max(1, nextThreshold - curBase);
  const progressPct = rank >= thresholds.length ? 100 : Math.min(100, Math.round(((xp - curBase) / span) * 100));
  return {
    rank,
    title: titles[idx] || 'Ascendant',
    progressPct,
    nextThreshold,
  };
}

export function canUnlockMasteryNode(
  state: MasteryState,
  nodeId: string
): { ok: boolean; reason?: string } {
  const node = NODE_BY_ID.get(nodeId);
  if (!node) return { ok: false, reason: 'Unknown mastery node' };
  if (state.unlockedNodes[nodeId]) return { ok: false, reason: 'Already unlocked' };
  for (const req of node.requires) {
    if (!state.unlockedNodes[req]) {
      return { ok: false, reason: `Requires ${NODE_BY_ID.get(req)?.name || req}` };
    }
  }
  if (node.requiresAny && node.requiresAny.length > 0) {
    const anyMet = node.requiresAny.some((req) => Boolean(state.unlockedNodes[req]));
    if (!anyMet) {
      return { ok: false, reason: 'Requires a Tier 2 node in this element' };
    }
  }
  const { available } = getMasteryPointsSummary(state);
  if (available < node.cost) {
    return { ok: false, reason: `Needs ${node.cost} Mastery Point${node.cost > 1 ? 's' : ''}` };
  }
  return { ok: true };
}

export interface MasteryNodeInspectInfo {
  node: MasteryNodeDef;
  status: 'unlocked' | 'available' | 'locked';
  reason?: string;
  prerequisiteLabel: string;
}

export function getMasteryNodeInspectInfo(
  state: MasteryState,
  nodeId: string
): MasteryNodeInspectInfo | null {
  const node = NODE_BY_ID.get(nodeId);
  if (!node) return null;
  const unlocked = Boolean(state.unlockedNodes[nodeId]);
  const check = canUnlockMasteryNode(state, nodeId);
  const status: MasteryNodeInspectInfo['status'] = unlocked
    ? 'unlocked'
    : check.ok
      ? 'available'
      : 'locked';

  let prerequisiteLabel = 'Base Tier (No Prerequisite)';
  if (node.requires.length > 0) {
    prerequisiteLabel = node.requires
      .map((id) => NODE_BY_ID.get(id)?.name || id)
      .join(' + ');
  } else if (node.requiresAny && node.requiresAny.length > 0) {
    prerequisiteLabel = node.requiresAny
      .map((id) => NODE_BY_ID.get(id)?.name || id)
      .join(' or ');
  }

  return {
    node,
    status,
    reason: unlocked ? undefined : check.reason,
    prerequisiteLabel,
  };
}

export function unlockMasteryNode(
  state: MasteryState,
  nodeId: string
): { next: MasteryState; ok: boolean; reason?: string } {
  const check = canUnlockMasteryNode(state, nodeId);
  if (!check.ok) return { next: state, ok: false, reason: check.reason };
  const next: MasteryState = {
    ...state,
    unlockedNodes: {
      ...state.unlockedNodes,
      [nodeId]: true,
    },
    elementXp: { ...state.elementXp },
  };
  saveMasteryState(next);
  return { next, ok: true };
}

export function respecMasteryTree(state: MasteryState, element?: ElementKey): MasteryState {
  const nextUnlocked = { ...state.unlockedNodes };
  for (const node of MASTERY_NODES) {
    if (!element || node.element === element) {
      delete nextUnlocked[node.id];
    }
  }
  const next: MasteryState = {
    ...state,
    unlockedNodes: nextUnlocked,
    elementXp: { ...state.elementXp },
  };
  saveMasteryState(next);
  return next;
}

export function awardMasteryProgress(
  state: MasteryState,
  event:
    | { type: 'cast'; elements: ElementKey[] }
    | { type: 'ritual'; element: ElementKey }
    | { type: 'boss_phase'; phase: 2 | 3 }
    | { type: 'wave_clear'; wave: number; isEvent: boolean }
    | { type: 'victory'; mode: GameMode }
): { next: MasteryState; pointsGained: number } {
  const beforePoints = getMasteryPointsSummary(state).total;
  const nextXp = { ...state.elementXp };
  let bonusPoints = state.bonusPoints;
  let ritualsCompleted = state.ritualsCompleted;

  if (event.type === 'cast') {
    const unique = new Set<ElementKey>(event.elements);
    unique.forEach((el) => {
      nextXp[el] = (nextXp[el] || 0) + 10;
    });
  } else if (event.type === 'ritual') {
    nextXp[event.element] = (nextXp[event.element] || 0) + 25;
    ritualsCompleted += 1;
    if (ritualsCompleted <= 2) {
      bonusPoints += 1;
    }
  } else if (event.type === 'boss_phase') {
    const perEl = event.phase === 3 ? 4 : 3;
    for (const el of MASTERY_ELEMENTS) {
      nextXp[el] = (nextXp[el] || 0) + perEl;
    }
  } else if (event.type === 'wave_clear') {
    const perEl = event.isEvent ? 4 : 2;
    for (const el of MASTERY_ELEMENTS) {
      nextXp[el] = (nextXp[el] || 0) + perEl;
    }
    if (event.isEvent) {
      bonusPoints += 1;
    }
  } else if (event.type === 'victory') {
    const winXp = event.mode === 'duel' ? 20 : event.mode === 'multiplayer' ? 25 : 12;
    for (const el of MASTERY_ELEMENTS) {
      nextXp[el] = (nextXp[el] || 0) + Math.round(winXp / 2);
    }
    bonusPoints += 1;
  }

  const next: MasteryState = {
    ...state,
    unlockedNodes: { ...state.unlockedNodes },
    elementXp: nextXp,
    bonusPoints,
    ritualsCompleted,
  };
  const afterPoints = getMasteryPointsSummary(next).total;
  saveMasteryState(next);
  return { next, pointsGained: Math.max(0, afterPoints - beforePoints) };
}

export function computeMasteryBonuses(state: MasteryState): MasteryBonuses {
  const u = state.unlockedNodes;
  const elementDamageMult: Record<ElementKey, number> = {
    fire: 1 + (u.fire_1 ? 0.12 : 0) + (u.fire_3 ? 0.15 : 0),
    wind: 1 + (u.wind_3 ? 0.16 : 0),
    water: 1 + (u.water_1 ? 0.12 : 0) + (u.water_3 ? 0.15 : 0),
    earth: 1 + (u.earth_1 ? 0.15 : 0),
    light: 1 + (u.light_1 ? 0.12 : 0) + (u.light_3 ? 0.15 : 0),
    dark: 1 + (u.dark_1 ? 0.12 : 0) + (u.dark_3 ? 0.16 : 0),
  };

  const statusDurationMult: Record<ElementKey, number> = {
    fire: 1 + (u.fire_2a ? 0.35 : 0),
    wind: 1,
    water: 1 + (u.water_2a ? 0.35 : 0),
    earth: 1 + (u.earth_2a ? 0.35 : 0),
    light: 1,
    dark: 1 + (u.dark_1 ? 0.2 : 0) + (u.dark_2a ? 0.35 : 0),
  };

  return {
    elementDamageMult,
    allSpellDamageMult: 1,
    statusDurationMult,
    projectileSpeedMult: 1 + (u.wind_2a ? 0.18 : 0),
    moveSpeedMult: 1 + (u.wind_1 ? 0.12 : 0),
    castCooldownMult: u.wind_2b ? 0.8 : 1,
    ultCooldownMult: u.light_2b ? 0.8 : 1,
    shieldDurationMult: 1 + (u.earth_2b ? 0.25 : 0),
    healingMult: 1 + (u.light_2a ? 0.25 : 0),
    dragonDurationBonusSec: u.fire_2b ? 2.5 : 0,
    waterOrbDurationBonusSec: u.water_1 ? 3.0 : 0,
    echoCloneDurationBonusSec: u.dark_2b ? 2.5 : 0,
    maxHpBonus: u.earth_1 ? 15 : 0,
    ritualSpeedMult: 1 + (u.fire_3 ? 0.15 : 0) + (u.wind_3 ? 0.18 : 0) + (u.light_3 ? 0.22 : 0),
    ritualDamageReduction: u.earth_3 ? 0.35 : 0,
    ritualCompletionHeal: u.dark_3 ? 6 : 0,
    waterCastHeal: u.water_2b ? 3 : 0,
    aoeRadiusMult: 1 + (u.water_3 ? 0.18 : 0) + (u.light_1 ? 0.12 : 0),
    forbiddenDamageMult: 1 + (u.dark_3 ? 0.16 : 0) + (u.light_3 ? 0.08 : 0),
  };
}
