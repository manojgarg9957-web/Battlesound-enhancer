export type ElementKey = 'fire' | 'wind' | 'water' | 'earth' | 'light' | 'dark';

export type HitKind = 'default' | 'fire' | 'ice' | 'water' | 'mud' | 'rock' | 'lightning' | 'light';

export type GameMode = 'practice' | 'duel' | 'wave' | 'multiplayer';

export type OnlineModeType = '1v1' | '2v2';

export type MultiplayerPhase =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'countdown'
  | 'active'
  | 'round_intermission'
  | 'ended';

export type ScreenState = 'home' | 'playing' | 'paused' | 'ended';

export type QualityLevel = 0 | 1 | 2;

export type DeviceMode = 'computer' | 'mobile';

export type MobileControlId = 'joystick' | 'spells' | 'jump';

export interface MobileButtonPlacement {
  x: number;
  y: number;
  scale?: number;
}

export type MobileLayoutConfig = Record<MobileControlId, MobileButtonPlacement>;

export const DEFAULT_MOBILE_LAYOUT: MobileLayoutConfig = {
  joystick: { x: 15, y: 64, scale: 1 },
  spells: { x: 50, y: 88, scale: 1 },
  jump: { x: 90, y: 64, scale: 1 },
};

export interface KeyBindings {
  fwd: string;
  back: string;
  left: string;
  right: string;
  jump: string;
  fire: string;
  wind: string;
  water: string;
  earth: string;
  light: string;
  dark: string;
  aim: string;
  release: string;
  tl: string;
  tr: string;
  face: string;
  staff: string;
  down: string;
}

export interface GamePrefs {
  sh: boolean;
  gr: boolean;
  fp: boolean;
  q: QualityLevel;
  ws: number;
  sens: number;
  vol: number;
  mute: boolean;
  deviceMode?: DeviceMode;
  mobileLayout?: Partial<MobileLayoutConfig>;
  kb?: Partial<KeyBindings>;
}

export interface DamageNumber {
  id: number;
  x: number;
  y: number;
  amount: number;
  label?: string;
  color: string;
}

export type RoomMaxHpOption = 120 | 180 | 260 | 360;
export type RoomDamageScaleOption = 0.75 | 1 | 1.25 | 1.5;
export type RoomCountdownOption = 3 | 5 | 8;
export type RoomRoundsOption = 1 | 3 | 5 | 7;

export interface RoomSettings {
  roomName: string;
  isPublic: boolean;
  maxHp: RoomMaxHpOption;
  damageScale: RoomDamageScaleOption;
  allowForbidden: boolean;
  allowRituals: boolean;
  allowDragonFlight: boolean;
  countdownSec: RoomCountdownOption;
  rounds: RoomRoundsOption;
}

export interface MultiplayerRosterPlayer {
  id: string;
  name: string;
  slot: number;
  team: 0 | 1;
  hp: number;
  maxHp: number;
  isAlly: boolean;
  rematchReady: boolean;
  shieldRemaining: number;
}

export interface MultiplayerHudState {
  modeType: OnlineModeType;
  myTeam: 0 | 1;
  phase: MultiplayerPhase;
  roomCode: string;
  hostId: string;
  settings: RoomSettings;
  playerId: string;
  playerName: string;
  opponentName: string | null;
  opponentHp: number;
  opponentMaxHp: number;
  opponentShield: number;
  players: MultiplayerRosterPlayer[];
  countdown: number;
  roundNumber: number;
  totalRounds: number;
  teamScores: [number, number];
  lastRoundWinnerTeam: 0 | 1 | null;
  lastRoundFinisher?: string;
  rematchReady: boolean;
  opponentRematch: boolean;
  pingMs: number | null;
  error: string | null;
}

export type StatusEffectKey =
  | 'wet'
  | 'bleed'
  | 'burn'
  | 'blind'
  | 'chill'
  | 'shock'
  | 'brittle'
  | 'bogged'
  | 'rooted'
  | 'weighted'
  | 'soulbrand'
  | 'temporalSlow'
  | 'sear'
  | 'staggered'
  | 'choked'
  | 'staticCharge'
  | 'silenced'
  | 'disrupted'
  | 'frostbitten'
  | 'melt'
  | 'marked'
  | 'corrupted'
  | 'disoriented'
  | 'magnetized'
  | 'cursed';

export const ALL_STATUS_KEYS: readonly StatusEffectKey[] = [
  'wet',
  'bleed',
  'burn',
  'blind',
  'chill',
  'shock',
  'brittle',
  'bogged',
  'rooted',
  'weighted',
  'soulbrand',
  'temporalSlow',
  'sear',
  'staggered',
  'choked',
  'staticCharge',
  'silenced',
  'disrupted',
  'frostbitten',
  'melt',
  'marked',
  'corrupted',
  'disoriented',
  'magnetized',
  'cursed',
] as const;

export interface StatusMetaEntry {
  label: string;
  popLabel: string;
  icon: string;
  hex: string;
  colorNum: number;
  badgeClass: string;
  procChance: number;
  note?: string;
}

export const STATUS_META: Record<StatusEffectKey, StatusMetaEntry> = {
  wet: {
    label: 'Wet',
    popLabel: 'WET!',
    icon: '💧',
    hex: '#38bdf8',
    colorNum: 0x38bdf8,
    badgeClass: 'bg-sky-950/85 border-sky-400/55 text-sky-200',
    procChance: 0.26,
    note: 'Fire -18%',
  },
  bleed: {
    label: 'Bleeding',
    popLabel: 'BLEED!',
    icon: '🩸',
    hex: '#ef4444',
    colorNum: 0xef4444,
    badgeClass: 'bg-rose-950/85 border-rose-400/55 text-rose-200',
    procChance: 0.22,
    note: 'DoT',
  },
  burn: {
    label: 'Burn',
    popLabel: 'BURN!',
    icon: '🔥',
    hex: '#f97316',
    colorNum: 0xf97316,
    badgeClass: 'bg-orange-950/85 border-orange-400/55 text-orange-200',
    procChance: 0.22,
    note: 'Fire DoT',
  },
  blind: {
    label: 'Blind',
    popLabel: 'BLIND!',
    icon: '🌑',
    hex: '#a855f7',
    colorNum: 0x7c3aed,
    badgeClass: 'bg-purple-950/85 border-purple-400/60 text-purple-200',
    procChance: 0.24,
  },
  chill: {
    label: 'Chill',
    popLabel: 'CHILLED!',
    icon: '❄️',
    hex: '#7dd3fc',
    colorNum: 0xbae6fd,
    badgeClass: 'bg-cyan-950/85 border-cyan-400/60 text-cyan-200',
    procChance: 0.24,
    note: '-32% Spd',
  },
  shock: {
    label: 'Shock',
    popLabel: 'SHOCKED!',
    icon: '⚡',
    hex: '#fde047',
    colorNum: 0xfacc15,
    badgeClass: 'bg-yellow-950/85 border-yellow-400/60 text-yellow-200',
    procChance: 0.15,
    note: 'Stunned',
  },
  brittle: {
    label: 'Brittle',
    popLabel: 'BRITTLE!',
    icon: '🪨',
    hex: '#f59e0b',
    colorNum: 0xd97706,
    badgeClass: 'bg-amber-950/85 border-amber-400/60 text-amber-200',
    procChance: 0.22,
    note: '+25% Dmg',
  },
  bogged: {
    label: 'Bogged',
    popLabel: 'BOGGED!',
    icon: '🟤',
    hex: '#d9b78e',
    colorNum: 0xa16207,
    badgeClass: 'bg-amber-950/85 border-yellow-700/60 text-amber-100',
    procChance: 0.24,
    note: 'Slowed',
  },
  rooted: {
    label: 'Rooted',
    popLabel: 'ROOTED!',
    icon: '🌿',
    hex: '#4ade80',
    colorNum: 0x22c55e,
    badgeClass: 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200',
    procChance: 0.18,
    note: 'Pinned',
  },
  weighted: {
    label: 'Weighted',
    popLabel: 'WEIGHTED!',
    icon: '⚓',
    hex: '#a78bfa',
    colorNum: 0x6d28d9,
    badgeClass: 'bg-violet-950/85 border-violet-400/60 text-violet-200',
    procChance: 0.2,
    note: 'Grounded',
  },
  soulbrand: {
    label: 'Soulbrand',
    popLabel: 'SOULBRAND!',
    icon: '👻',
    hex: '#2dd4bf',
    colorNum: 0x14b8a6,
    badgeClass: 'bg-teal-950/85 border-teal-400/60 text-teal-200',
    procChance: 0.22,
    note: 'Lifesteal',
  },
  temporalSlow: {
    label: 'Time Slow',
    popLabel: 'TIME SLOW!',
    icon: '⏳',
    hex: '#67e8f9',
    colorNum: 0x06b6d4,
    badgeClass: 'bg-cyan-950/85 border-teal-400/60 text-cyan-100',
    procChance: 0.18,
    note: '-50% Rate',
  },
  sear: {
    label: 'Sear',
    popLabel: 'SEARED!',
    icon: '☀️',
    hex: '#fde047',
    colorNum: 0xfacc15,
    badgeClass: 'bg-yellow-950/85 border-amber-300/65 text-yellow-100',
    procChance: 0.22,
    note: '+20% Light/Fire',
  },
  staggered: {
    label: 'Staggered',
    popLabel: 'STAGGERED!',
    icon: '💥',
    hex: '#fb923c',
    colorNum: 0xea580c,
    badgeClass: 'bg-orange-950/85 border-amber-400/65 text-orange-100',
    procChance: 0.16,
    note: 'Next +30%',
  },
  choked: {
    label: 'Choked',
    popLabel: 'CHOKED!',
    icon: '💨',
    hex: '#cbd5e1',
    colorNum: 0x94a3b8,
    badgeClass: 'bg-slate-900/90 border-slate-400/55 text-slate-200',
    procChance: 0.24,
    note: 'Obscured',
  },
  staticCharge: {
    label: 'Static',
    popLabel: 'STATIC!',
    icon: '🌩️',
    hex: '#38bdf8',
    colorNum: 0x0ea5e9,
    badgeClass: 'bg-sky-950/85 border-cyan-300/65 text-sky-100',
    procChance: 0.2,
    note: 'Zap on Cast',
  },
  silenced: {
    label: 'Silenced',
    popLabel: 'SILENCED!',
    icon: '🔇',
    hex: '#f43f5e',
    colorNum: 0xe11d48,
    badgeClass: 'bg-rose-950/85 border-pink-400/65 text-rose-100',
    procChance: 0.14,
    note: 'No Beams',
  },
  disrupted: {
    label: 'Disrupted',
    popLabel: 'DISRUPTED!',
    icon: '🌀',
    hex: '#c084fc',
    colorNum: 0xa855f7,
    badgeClass: 'bg-fuchsia-950/85 border-fuchsia-400/60 text-fuchsia-200',
    procChance: 0.15,
    note: 'Scrambled',
  },
  frostbitten: {
    label: 'Frostbitten',
    popLabel: 'FROSTBITTEN!',
    icon: '🧊',
    hex: '#bae6fd',
    colorNum: 0x38bdf8,
    badgeClass: 'bg-sky-950/90 border-sky-200/70 text-sky-100',
    procChance: 0.18,
    note: '-52% Spd',
  },
  melt: {
    label: 'Melt',
    popLabel: 'MELT!',
    icon: '🌋',
    hex: '#fb7185',
    colorNum: 0xf43f5e,
    badgeClass: 'bg-red-950/85 border-orange-400/65 text-rose-100',
    procChance: 0.2,
    note: '+20% Dmg',
  },
  marked: {
    label: 'Marked',
    popLabel: 'MARKED!',
    icon: '🎯',
    hex: '#e879f9',
    colorNum: 0xd946ef,
    badgeClass: 'bg-fuchsia-950/85 border-fuchsia-300/65 text-fuchsia-100',
    procChance: 0.24,
    note: 'Homing',
  },
  corrupted: {
    label: 'Corrupted',
    popLabel: 'CORRUPTED!',
    icon: '☠️',
    hex: '#a855f7',
    colorNum: 0x9333ea,
    badgeClass: 'bg-purple-950/90 border-purple-500/65 text-purple-200',
    procChance: 0.2,
    note: '-50% Heal',
  },
  disoriented: {
    label: 'Disoriented',
    popLabel: 'DISORIENTED!',
    icon: '💫',
    hex: '#fef08a',
    colorNum: 0xfef08a,
    badgeClass: 'bg-amber-950/85 border-yellow-300/60 text-yellow-100',
    procChance: 0.22,
    note: 'Aim Sway',
  },
  magnetized: {
    label: 'Magnetized',
    popLabel: 'MAGNETIZED!',
    icon: '🧲',
    hex: '#818cf8',
    colorNum: 0x6366f1,
    badgeClass: 'bg-indigo-950/85 border-indigo-400/60 text-indigo-200',
    procChance: 0.22,
    note: 'Vortex',
  },
  cursed: {
    label: 'Cursed',
    popLabel: 'CURSED!',
    icon: '💜',
    hex: '#c084fc',
    colorNum: 0x7e22ce,
    badgeClass: 'bg-purple-950/90 border-fuchsia-400/70 text-purple-100',
    procChance: 0.16,
    note: 'Rupture',
  },
};

export type StatusEffectsState = Record<StatusEffectKey, number>;

export function createEmptyStatusMap(): StatusEffectsState {
  return {
    wet: 0,
    bleed: 0,
    burn: 0,
    blind: 0,
    chill: 0,
    shock: 0,
    brittle: 0,
    bogged: 0,
    rooted: 0,
    weighted: 0,
    soulbrand: 0,
    temporalSlow: 0,
    sear: 0,
    staggered: 0,
    choked: 0,
    staticCharge: 0,
    silenced: 0,
    disrupted: 0,
    frostbitten: 0,
    melt: 0,
    marked: 0,
    corrupted: 0,
    disoriented: 0,
    magnetized: 0,
    cursed: 0,
  };
}

export interface OpenWorldMarkerHud {
  id: string;
  name: string;
  team: 0 | 1;
  isAlly: boolean;
  alive: boolean;
  x: number;
  z: number;
  dist: number;
  bearingRad: number;
}

export interface OpenWorldHudState {
  radius: number;
  zoneName: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  markers: OpenWorldMarkerHud[];
}

export interface HudSnapshot {
  hp: number;
  ehp: number;
  emax: number;
  shield: number;
  mode: GameMode;
  timer: number;
  score: number;
  queue: ElementKey[];
  activeComboName: string | null;
  castAnnouncement: string | null;
  flying: boolean;
  flyTime: number;
  aiming: boolean;
  crosshairHit: boolean;
  fpsText: string;
  staffName: string;
  charging: boolean;
  chargeProgress: number;
  ritual?: {
    comboKey: string;
    name: string;
    element: ElementKey;
    progress: number;
    duration: number;
    insideCircle: boolean;
  } | null;
  activeBuffs?: {
    pyrePower: number;
    zephyrHaste: number;
  };
  maxHp?: number;
  gateReady?: boolean;
  voidGaleCharges?: number;
  waterOrbReady?: boolean;
  bossPhase?: 1 | 2 | 3;
  bossPhaseName?: string;
  bossPhaseColor?: string;
  wave?: number;
  waveRemaining?: number;
  waveTotal?: number;
  waveKills?: number;
  waveTargetName?: string;
  waveTargetRole?: 'caster' | 'sniper' | 'shield' | 'dasher' | 'champion';
  waveEventName?: string;
  waveEventColor?: string;
  enemyEffects?: StatusEffectsState;
  playerEffects?: StatusEffectsState;
  mp?: MultiplayerHudState;
  openWorld?: OpenWorldHudState;
  isEndWin?: boolean;
  endTitle?: string;
  endMessage?: string;
}

export interface ComboRecipe {
  key: string;
  elements: ElementKey[];
  name: string;
  category: 'Basic' | 'Elemental' | 'Arcane' | 'Ultimate' | 'Forbidden' | 'Ritual';
  summary: string;
  color: string;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  fwd: 'w',
  back: 's',
  left: 'a',
  right: 'd',
  jump: ' ',
  fire: '1',
  wind: '2',
  water: '3',
  earth: '4',
  light: '5',
  dark: '6',
  aim: 'v',
  release: 'r',
  tl: 'q',
  tr: 'e',
  face: 'f',
  staff: 't',
  down: 'c',
};

export const KEY_LABELS: Record<keyof KeyBindings, string> = {
  fwd: 'Move forward',
  back: 'Move back',
  left: 'Move left',
  right: 'Move right',
  jump: 'Jump',
  fire: 'Store Fire',
  wind: 'Store Wind',
  water: 'Store Water',
  earth: 'Store Earth',
  light: 'Store Light',
  dark: 'Store Dark',
  aim: 'Aim mode',
  release: 'Release combo',
  tl: 'Turn left',
  tr: 'Turn right',
  face: 'Face target / dragon fire',
  staff: 'Change staff',
  down: 'Dragon: descend',
};

export const ELEMENT_META: Record<
  ElementKey,
  { label: string; icon: string; color: string; bg: string; hex: number }
> = {
  fire: { label: 'Fire', icon: '🔥', color: '#fb923c', bg: '#e8590c', hex: 0xfb923c },
  wind: { label: 'Wind', icon: '💨', color: '#93e5ff', bg: '#0ea5c6', hex: 0x93e5ff },
  water: { label: 'Water', icon: '💧', color: '#38bdf8', bg: '#2563eb', hex: 0x38bdf8 },
  earth: { label: 'Earth', icon: '🪨', color: '#c49a6c', bg: '#8a6d4c', hex: 0xa3784a },
  light: { label: 'Light', icon: '☀️', color: '#fff2a0', bg: '#d4a017', hex: 0xfff2a0 },
  dark: { label: 'Dark', icon: '🌑', color: '#a78bfa', bg: '#4b2a8a', hex: 0x7a4fd0 },
};

export const STAFF_NAMES = ['Ember', 'Nature', 'Frost', 'Arcane'] as const;
export const QUALITY_NAMES = ['Low', 'Medium', 'High'] as const;

export const COMBO_RECIPES: ComboRecipe[] = [
  { key: 'fire', elements: ['fire'], name: 'Fireball', category: 'Basic', summary: 'Blazing projectile that scorches on impact.', color: '#fb923c' },
  { key: 'water', elements: ['water'], name: 'Water orb', category: 'Basic', summary: 'Hold & release to throw a hydro sphere that applies Wet (lowers enemy fire attack damage), or click/tap to summon a stationary bolt-blocking orb.', color: '#38bdf8' },
  { key: 'dark', elements: ['dark'], name: 'Dark orb', category: 'Basic', summary: 'Hurls a condensed shadow sphere that deals 10 damage and blinds the target for 4 seconds.', color: '#8b5cf6' },
  { key: 'wind+wind', elements: ['wind', 'wind'], name: 'Wind dash', category: 'Basic', summary: 'Propels you rapidly in your movement direction.', color: '#93e5ff' },
  { key: 'earth+earth', elements: ['earth', 'earth'], name: 'Spike field', category: 'Basic', summary: 'Erupts low jagged stone spires around you that damage enemies moving through the field.', color: '#c49a6c' },
  { key: 'fire+water', elements: ['fire', 'water'], name: 'Smoke screen', category: 'Basic', summary: 'Deploys a dense obscuring cloud ahead of you.', color: '#94a3b8' },
  { key: 'earth+water', elements: ['earth', 'water'], name: 'Mud attack', category: 'Basic', summary: 'Hurls a heavy mire orb that splatters on impact.', color: '#a17449' },
  { key: 'dark+dark', elements: ['dark', 'dark'], name: 'Shadow blink', category: 'Basic', summary: 'Instantly teleports forward in a burst of void smoke.', color: '#8b5cf6' },
  { key: 'fire+wind', elements: ['fire', 'wind'], name: 'Flame tornado', category: 'Elemental', summary: 'Advancing fiery vortex that tears through foes.', color: '#ff7a1a' },
  { key: 'fire+light', elements: ['fire', 'light'], name: 'Solar flare', category: 'Elemental', summary: 'Blazing sun orb that detonates in a golden flash and inflicts Burn over time.', color: '#fbbf24' },
  { key: 'wind+wind+light', elements: ['wind', 'wind', 'light'], name: 'Skylaunch', category: 'Elemental', summary: 'Erupts a skyward gale column that launches wizards high into the air.', color: '#7dd3fc' },
  { key: 'earth+wind', elements: ['earth', 'wind'], name: 'Stone shot', category: 'Elemental', summary: 'Plucks a single boulder from the ground and hurls it with wind.', color: '#c49a6c' },
  { key: 'fire+water+wind', elements: ['fire', 'water', 'wind'], name: 'Steam attack', category: 'Elemental', summary: 'Scalding steam jet dealing rapid ticks of damage.', color: '#e2e8f0' },
  { key: 'earth+earth+earth', elements: ['earth', 'earth', 'earth'], name: 'Stone pillar', category: 'Elemental', summary: 'Raises a solid wall that blocks incoming bolts.', color: '#d6c7a9' },
  { key: 'earth+earth+wind', elements: ['earth', 'earth', 'wind'], name: 'Rock drill', category: 'Elemental', summary: 'High-velocity spinning stone lance.', color: '#b98a4a' },
  { key: 'earth+earth+water', elements: ['earth', 'earth', 'water'], name: 'Tree root attack', category: 'Elemental', summary: 'Surging roots burst beneath and snare the target.', color: '#65b741' },
  { key: 'water+wind+wind', elements: ['water', 'wind', 'wind'], name: 'Ice spike', category: 'Elemental', summary: 'Fires a fan of three razor-sharp frost lances.', color: '#7dd3fc' },
  { key: 'wind+wind+wind', elements: ['wind', 'wind', 'wind'], name: 'Wind burst', category: 'Elemental', summary: 'Gale shockwave that hurls nearby stone pillars.', color: '#bae6fd' },
  { key: 'earth+wind+fire', elements: ['earth', 'wind', 'fire'], name: 'Lightning strike', category: 'Elemental', summary: 'Calls down a shattering sky bolt at your aim point.', color: '#fde047' },
  { key: 'fire+fire+wind', elements: ['fire', 'fire', 'wind'], name: 'Fire dragon', category: 'Elemental', summary: 'Summon & ride a fire dragon; press R or F to breathe flame.', color: '#f97316' },
  { key: 'wind+light', elements: ['wind', 'light'], name: 'Sunburst', category: 'Arcane', summary: 'Radiant shockwave pulse that vaporizes nearby bolts and blasts foes.', color: '#fde047' },
  { key: 'dark+wind', elements: ['dark', 'wind'], name: 'Void gale', category: 'Arcane', summary: 'Readies 3 Dismantle slashes fired per click that slice through anything and inflict Bleeding.', color: '#a78bfa' },
  { key: 'dark+wind+fire', elements: ['dark', 'wind', 'fire'], name: 'Cleave', category: 'Arcane', summary: 'Requires Void Gale with all 3 orbs rotating. Fuses them into a crimson wind slice that cuts through trees, rocks, anything, and tears up the ground.', color: '#ef4444' },
  { key: 'earth+dark', elements: ['earth', 'dark'], name: 'Grave hands', category: 'Arcane', summary: 'Shadowy hands erupt and immobilize the boss.', color: '#a855f7' },
  { key: 'dark+dark+dark', elements: ['dark', 'dark', 'dark'], name: 'Shadow clone', category: 'Arcane', summary: 'Summons 2 identical shadow clones beside you as decoys.', color: '#a855f7' },
  { key: 'dark+water+dark', elements: ['dark', 'water', 'dark'], name: 'Soul drain', category: 'Arcane', summary: 'Summons tiny orbs above you from your wand core that lock on and fire like beams.', color: '#2dd4bf' },
  { key: 'earth+water+light', elements: ['earth', 'water', 'light'], name: 'Crystal barrier', category: 'Arcane', summary: 'Grounded emerald crystal wall that reflects enemy shots.', color: '#34d399' },
  { key: 'dark+wind+dark', elements: ['dark', 'wind', 'dark'], name: 'Small black hole', category: 'Arcane', summary: 'Gravity well that absorbs projectiles and pulls foes.', color: '#c084fc' },
  { key: 'water+wind+light', elements: ['water', 'wind', 'light'], name: 'Radiant beam', category: 'Arcane', summary: 'Hold R to channel a searing beam of pure light.', color: '#fef08a' },
  { key: 'light+light+light+light', elements: ['light', 'light', 'light', 'light'], name: 'Gate of blades', category: 'Ultimate', summary: 'First click summons 9 spaced magic circles above you; second click launches all swords where you aim.', color: '#fbbf24' },
  { key: 'fire+earth+fire+earth', elements: ['fire', 'earth', 'fire', 'earth'], name: 'Meteor shower', category: 'Ultimate', summary: 'Rains 5 scorching meteors from the sky that crash down on target areas and inflict Burn.', color: '#ea580c' },
  { key: 'wind+light+water+light', elements: ['wind', 'light', 'water', 'light'], name: 'Chain lightning', category: 'Ultimate', summary: 'Unleashes a jagged lightning strike from your wand that chains through stayed Water orbs and enemies.', color: '#facc15' },
  { key: 'water+water+earth+earth', elements: ['water', 'water', 'earth', 'earth'], name: 'Tsunami wave', category: 'Ultimate', summary: 'Unleashes a massive rolling hydro surge that sweeps away targets and applies Wet.', color: '#0284c7' },
  { key: 'light+light+fire+fire', elements: ['light', 'light', 'fire', 'fire'], name: 'Supernova', category: 'Ultimate', summary: 'Plants a ticking celestial star-bomb that accelerates its pulse before detonating in a massive bolt-vaporizing shockwave.', color: '#fde047' },
  { key: 'dark+dark+earth', elements: ['dark', 'dark', 'earth'], name: 'Abyssal chains', category: 'Arcane', summary: 'Summons spectral shadow chains from the ground that lash onto and bind enemies.', color: '#9333ea' },
  { key: 'dark+light+wind', elements: ['dark', 'light', 'wind'], name: 'Time dilation', category: 'Arcane', summary: 'Casts a temporal distortion dome that slows incoming projectiles and enemy movement.', color: '#38bdf8' },
  { key: 'dark+earth+wind', elements: ['dark', 'earth', 'wind'], name: 'Gravity slam', category: 'Arcane', summary: 'Lifts nearby targets and debris skyward, then slams them violently into the ground.', color: '#7c3aed' },
  { key: 'dark+light+water', elements: ['dark', 'light', 'water'], name: 'Arcane siphon', category: 'Arcane', summary: 'Tethers a dark-cyan beam to your target that drains their HP while healing you.', color: '#2dd4bf' },
  { key: 'dark+wind+light+fire', elements: ['dark', 'wind', 'light', 'fire'], name: 'Echo casting', category: 'Arcane', summary: 'Conjures a spectral echo silhouette behind you for 8 seconds that repeats every spell you cast.', color: '#c084fc' },
  { key: 'dark+dark+fire+fire', elements: ['dark', 'dark', 'fire', 'fire'], name: 'Void cataclysm', category: 'Ultimate', summary: 'Tears open a dark-flame rift in the sky that fires a downward annihilation beam and inflicts Burn.', color: '#dc2626' },
  { key: 'fire+earth+water', elements: ['fire', 'earth', 'water'], name: 'Magma Proximity Mines', category: 'Elemental', summary: 'Plants 3 molten-mire proximity runes ahead that arm after 0.65s and erupt when foes step near (up to 6 active), inflicting Burn and Melt.', color: '#f97316' },
  { key: 'dark+light+dark', elements: ['dark', 'light', 'dark'], name: 'Dimensional Swap', category: 'Arcane', summary: 'Fires a dual-polarity rift bolt: hitting an enemy deals 14 damage and swaps your positions; hitting the ground, cover, or anywhere else teleports you straight there.', color: '#c084fc' },
  { key: 'dark+wind+water', elements: ['dark', 'wind', 'water'], name: 'Returning Void Chakram', category: 'Arcane', summary: 'Hurls a spinning abyssal crescent disc that slices outward, pauses at apex, and boomerangs back to you—hitting twice and inflicting Bleed.', color: '#2dd4bf' },
  // 21 Forbidden 5-Slot Spells
  { key: 'fire+fire+fire+fire+fire', elements: ['fire', 'fire', 'fire', 'fire', 'fire'], name: 'Inferno Drive', category: 'Forbidden', summary: 'Hold Release to forge a blazing miniature sun overhead (melting incoming bolts as it grows), then let go to hurl it into a supernova dome that inflicts Burn, Melt, and Blind.', color: '#ff4500' },
  { key: 'water+water+water+water+water', elements: ['water', 'water', 'water', 'water', 'water'], name: 'Leviathan Abyss', category: 'Forbidden', summary: 'Opens an abyssal maelstrom that pulls foes inward while a horned sea-dragon coils, dives, and breaches skyward through a swirling hydro-spout before slamming down to inflict Wet and Frostbite.', color: '#0ea5e9' },
  { key: 'earth+earth+earth+earth+earth', elements: ['earth', 'earth', 'earth', 'earth', 'earth'], name: 'Tectonic Titan', category: 'Forbidden', summary: 'Splits the earth with a magma fault-line and raises twin colossal stone gauntlets and basalt monoliths that clap inward to crush, bind, and shatter enemies with a seismic aftershock.', color: '#d97706' },
  { key: 'wind+wind+wind+wind+wind', elements: ['wind', 'wind', 'wind', 'wind', 'wind'], name: 'Tempest Oblivion', category: 'Forbidden', summary: 'Wraps you in a hurricane of orbiting wind blades that shred incoming bolts and slice outward.', color: '#67e8f9' },
  { key: 'light+light+light+light+light', elements: ['light', 'light', 'light', 'light', 'light'], name: 'Seraphic Judgment', category: 'Forbidden', summary: 'Unfurls six golden wings and calls a sky-piercing prism beam that heals you and blinds foes.', color: '#fef08a' },
  { key: 'dark+dark+dark+dark+dark', elements: ['dark', 'dark', 'dark', 'dark', 'dark'], name: 'Eclipse Requiem', category: 'Forbidden', summary: 'Eclipses the sky while 4 phantom shadow blades criss-cross slice the target zone, inflicting Bleed and stealing HP.', color: '#a855f7' },
  { key: 'fire+water+earth+wind+dark', elements: ['fire', 'water', 'earth', 'wind', 'dark'], name: 'Primordial Rift', category: 'Forbidden', summary: 'Tears open a 5-element chaos portal that pulls in bolts and foes before a cosmic multi-element detonation.', color: '#ec4899' },
  { key: 'light+fire+wind+water+earth', elements: ['light', 'fire', 'wind', 'water', 'earth'], name: 'Astral Convergence', category: 'Forbidden', summary: 'Five orbiting elemental sigils fire sequential beams across the target zone while surging your speed.', color: '#38bdf8' },
  { key: 'fire+fire+earth+dark+fire', elements: ['fire', 'fire', 'earth', 'dark', 'fire'], name: 'Crimson Hellfire Meteor', category: 'Forbidden', summary: 'Opens a crimson void rift overhead and drops a colossal obsidian-lava meteor that scorches the arena.', color: '#dc2626' },
  { key: 'water+water+wind+dark+dark', elements: ['water', 'water', 'wind', 'dark', 'dark'], name: 'Frozen Void Prison', category: 'Forbidden', summary: 'Traps enemies inside dark-violet frost spires and shadow chains before shattering in an icy explosion.', color: '#6366f1' },
  { key: 'earth+wind+light+wind+light', elements: ['earth', 'wind', 'light', 'wind', 'light'], name: 'Thunderstorm Monolith', category: 'Forbidden', summary: 'Plants an electrified obsidian spire that discharges continuous chain-lightning arcs at nearby enemies.', color: '#facc15' },
  { key: 'light+light+fire+wind+fire', elements: ['light', 'light', 'fire', 'wind', 'fire'], name: 'Solar Cataclysm', category: 'Forbidden', summary: 'Launches an incandescent coronal wave forward that slices props, burns, and blinds enemies.', color: '#fbbf24' },
  { key: 'water+wind+water+earth+fire', elements: ['water', 'wind', 'water', 'earth', 'fire'], name: 'Maelstrom Calamity', category: 'Forbidden', summary: 'Whips up a scalding steam, mire, and boulder cyclone that hurls debris, blinds foes, and applies Wet.', color: '#14b8a6' },
  { key: 'dark+light+dark+earth+dark', elements: ['dark', 'light', 'dark', 'earth', 'dark'], name: 'Abyssal Gatekeeper', category: 'Forbidden', summary: 'Summons a colossal horned shadow titan that smashes twin fists down to bind and crush enemies.', color: '#9333ea' },
  { key: 'light+dark+wind+dark+light', elements: ['light', 'dark', 'wind', 'dark', 'light'], name: 'Chrono Collapse', category: 'Forbidden', summary: 'Suspends a shattered clockwork mandala that slows time, binds targets, and detonates temporal energy.', color: '#c084fc' },
  { key: 'fire+earth+fire+earth+fire', elements: ['fire', 'earth', 'fire', 'earth', 'fire'], name: 'Magma Colossus', category: 'Forbidden', summary: 'Splits open lava fissures as a molten obsidian golem rises to deliver twin seismic magma slams.', color: '#f97316' },
  { key: 'water+wind+earth+water+wind', elements: ['water', 'wind', 'earth', 'water', 'wind'], name: 'Frostfang Cataclysm', category: 'Forbidden', summary: 'Jagged glacier spires snap inward like wolf jaws inside a blizzard vortex, shattering and applying Wet.', color: '#7dd3fc' },
  { key: 'light+fire+wind+earth+light', elements: ['light', 'fire', 'wind', 'earth', 'light'], name: 'Judgment of the Thousand Swords', category: 'Forbidden', summary: 'Opens a vast golden sky portal raining a relentless barrage of 20 radiant swords onto your target.', color: '#fde047' },
  { key: 'dark+fire+dark+water+dark', elements: ['dark', 'fire', 'dark', 'water', 'dark'], name: 'Bloodmoon Oblivion', category: 'Forbidden', summary: 'Conjures a scarlet bloodmoon eclipse that binds targets with crimson chains, inflicts Bleed, and drains HP.', color: '#e11d48' },
  { key: 'wind+light+fire+water+dark', elements: ['wind', 'light', 'fire', 'water', 'dark'], name: 'Stormcrown Singularity', category: 'Forbidden', summary: 'Hovers a 5-element storm orb lifting boulders and zapping foes with lightning before a radial singularity blast.', color: '#818cf8' },
  { key: 'water+earth+wind+light+dark', elements: ['water', 'earth', 'wind', 'light', 'dark'], name: 'Meteoric', category: 'Forbidden', summary: 'Hold or cast to fire a large spinning cosmic-purple beam from your wand that vaporizes bolts and sears enemies.', color: '#a855f7' },
  // 6 Channeling & Ritual 4-Slot Spells
  { key: 'fire+fire+fire+fire', elements: ['fire', 'fire', 'fire', 'fire'], name: 'Ritual of the Pyre', category: 'Ritual', summary: 'Hold R inside the blazing floor sigil for 2.2s to unleash triple solar-flame rings, Burn foes, and gain +25% spell power for 6.5s.', color: '#fb923c' },
  { key: 'water+water+water+water', elements: ['water', 'water', 'water', 'water'], name: 'Ritual of the Tides', category: 'Ritual', summary: 'Hold R inside the tidal floor sigil for 2.2s to cleanse Burn/Curses, heal 13 HP, gain a brief barrier, and freeze nearby enemies.', color: '#38bdf8' },
  { key: 'earth+earth+earth+earth', elements: ['earth', 'earth', 'earth', 'earth'], name: 'Ritual of the Bastion', category: 'Ritual', summary: 'Hold R inside the earthen stone sigil for 2.2s to summon towering monoliths, grant a 5s Shield, and crush targets.', color: '#d97706' },
  { key: 'wind+wind+wind+wind', elements: ['wind', 'wind', 'wind', 'wind'], name: 'Ritual of the Gale', category: 'Ritual', summary: 'Hold R inside the cyclone sigil for 2.0s to deflect bolts, launch foes skyward, and gain +35% speed & cast haste for 6.5s.', color: '#7dd3fc' },
  { key: 'light+light+earth+light', elements: ['light', 'light', 'earth', 'light'], name: 'Ritual of Dawn', category: 'Ritual', summary: 'Hold R inside the celestial mandala for 2.4s to call a sky-prism pillar, heal 10 HP, and reset all Ultimate & Forbidden cooldowns.', color: '#fde047' },
  { key: 'dark+dark+dark+dark', elements: ['dark', 'dark', 'dark', 'dark'], name: 'Ritual of the Eclipse', category: 'Ritual', summary: 'Hold R inside the shadow pentagram for 2.2s to lash siphon tendrils at foes in range, cursing & blinding them while draining 9 HP.', color: '#c084fc' },
];
