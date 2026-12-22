import type {
  ElementKey,
  HitKind,
  OnlineModeType,
  RoomCountdownOption,
  RoomDamageScaleOption,
  RoomMaxHpOption,
  RoomRoundsOption,
  RoomSettings,
  StatusEffectKey,
} from './types';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ServerSpellRule {
  name: string;
  baseDmg: number;
  maxHits: number;
  minHitIntervalMs: number;
  windowMs: number;
  hitKind: HitKind;
  color: string;
  healAmount?: number;
}

export const COMBO_RULES: Record<string, ServerSpellRule> = {
  fire: { name: 'Fireball', baseDmg: 35, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'fire', color: '#fb923c' },
  water: { name: 'Water orb', baseDmg: 18, maxHits: 1, minHitIntervalMs: 0, windowMs: 18000, hitKind: 'water', color: '#38bdf8' },
  dark: { name: 'Dark orb', baseDmg: 10, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'default', color: '#8b5cf6' },
  'fire+water': { name: 'Smoke screen', baseDmg: 0, maxHits: 4, minHitIntervalMs: 700, windowMs: 6500, hitKind: 'default', color: '#94a3b8' },
  'fire+water+wind': { name: 'Steam attack', baseDmg: 7, maxHits: 8, minHitIntervalMs: 180, windowMs: 4500, hitKind: 'default', color: '#e2e8f0' },
  'earth+water': { name: 'Mud attack', baseDmg: 25, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'mud', color: '#d9b78e' },
  'wind+wind': { name: 'Wind dash', baseDmg: 0, maxHits: 0, minHitIntervalMs: 0, windowMs: 800, hitKind: 'default', color: '#bae6fd' },
  'dark+dark': { name: 'Shadow blink', baseDmg: 0, maxHits: 0, minHitIntervalMs: 0, windowMs: 800, hitKind: 'default', color: '#8b5cf6' },
  'fire+light': { name: 'Solar flare', baseDmg: 36, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'fire', color: '#fbbf24' },
  'wind+light': { name: 'Sunburst', baseDmg: 26, maxHits: 1, minHitIntervalMs: 0, windowMs: 1500, hitKind: 'light', color: '#fde047' },
  'wind+wind+light': { name: 'Skylaunch', baseDmg: 32, maxHits: 1, minHitIntervalMs: 0, windowMs: 2200, hitKind: 'light', color: '#7dd3fc' },
  'dark+water+dark': { name: 'Soul drain', baseDmg: 3, maxHits: 8, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'default', color: '#2dd4bf', healAmount: 1 },
  'earth+earth+earth': { name: 'Stone pillar', baseDmg: 0, maxHits: 0, minHitIntervalMs: 0, windowMs: 9000, hitKind: 'rock', color: '#e8d8a0' },
  'earth+earth+water': { name: 'Tree root attack', baseDmg: 40, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'rock', color: '#7fcf5f' },
  'water+wind+wind': { name: 'Ice spike', baseDmg: 40, maxHits: 3, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'ice', color: '#7dd3fc' },
  'fire+fire+wind': { name: 'Fire dragon', baseDmg: 0, maxHits: 0, minHitIntervalMs: 0, windowMs: 9500, hitKind: 'fire', color: '#fb923c' },
  'earth+earth+wind': { name: 'Rock drill', baseDmg: 45, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'rock', color: '#d6c7a9' },
  'earth+wind+fire': { name: 'Lightning strike', baseDmg: 48, maxHits: 1, minHitIntervalMs: 0, windowMs: 2500, hitKind: 'lightning', color: '#fde047' },
  'wind+wind+wind': { name: 'Wind burst', baseDmg: 60, maxHits: 4, minHitIntervalMs: 0, windowMs: 3500, hitKind: 'rock', color: '#bae6fd' },
  'earth+earth': { name: 'Spike field', baseDmg: 12, maxHits: 8, minHitIntervalMs: 350, windowMs: 10000, hitKind: 'rock', color: '#d6c7a9' },
  'earth+dark': { name: 'Grave hands', baseDmg: 0, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'default', color: '#c084fc' },
  'fire+wind': { name: 'Flame tornado', baseDmg: 8, maxHits: 10, minHitIntervalMs: 220, windowMs: 4800, hitKind: 'fire', color: '#ff7a1a' },
  'earth+water+light': { name: 'Crystal barrier', baseDmg: 0, maxHits: 0, minHitIntervalMs: 0, windowMs: 7500, hitKind: 'light', color: '#34d399' },
  'dark+wind+dark': { name: 'Small black hole', baseDmg: 7, maxHits: 9, minHitIntervalMs: 250, windowMs: 5000, hitKind: 'default', color: '#c084fc' },
  'water+wind+light': { name: 'Radiant beam', baseDmg: 10, maxHits: 18, minHitIntervalMs: 140, windowMs: 7000, hitKind: 'light', color: '#fef08a' },
  'light+light+light+light': { name: 'Gate of blades', baseDmg: 8, maxHits: 9, minHitIntervalMs: 0, windowMs: 6500, hitKind: 'light', color: '#fbbf24' },
  'dark+dark+dark': { name: 'Shadow clone', baseDmg: 0, maxHits: 0, minHitIntervalMs: 0, windowMs: 5000, hitKind: 'default', color: '#c084fc' },
  'earth+wind': { name: 'Stone shot', baseDmg: 40, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'rock', color: '#d6c7a9' },
  'dark+wind': { name: 'Void gale', baseDmg: 13, maxHits: 3, minHitIntervalMs: 0, windowMs: 12000, hitKind: 'default', color: '#a78bfa' },
  'dark+wind+fire': { name: 'Cleave', baseDmg: 52, maxHits: 2, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'fire', color: '#ef4444' },
  'fire+earth+fire+earth': { name: 'Meteor shower', baseDmg: 25, maxHits: 5, minHitIntervalMs: 80, windowMs: 5500, hitKind: 'fire', color: '#ea580c' },
  'wind+light+water+light': { name: 'Chain lightning', baseDmg: 35, maxHits: 2, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'lightning', color: '#facc15' },
  'water+water+earth+earth': { name: 'Tsunami wave', baseDmg: 28, maxHits: 2, minHitIntervalMs: 120, windowMs: 5500, hitKind: 'water', color: '#0284c7' },
  'light+light+fire+fire': { name: 'Supernova', baseDmg: 42, maxHits: 1, minHitIntervalMs: 0, windowMs: 5500, hitKind: 'light', color: '#fde047' },
  'dark+dark+earth': { name: 'Abyssal chains', baseDmg: 24, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'default', color: '#9333ea' },
  'dark+light+wind': { name: 'Time dilation', baseDmg: 0, maxHits: 6, minHitIntervalMs: 600, windowMs: 7500, hitKind: 'default', color: '#38bdf8' },
  'dark+earth+wind': { name: 'Gravity slam', baseDmg: 34, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'rock', color: '#7c3aed' },
  'dark+light+water': { name: 'Arcane siphon', baseDmg: 4, maxHits: 5, minHitIntervalMs: 220, windowMs: 4500, hitKind: 'default', color: '#2dd4bf', healAmount: 2 },
  'dark+wind+light+fire': { name: 'Echo casting', baseDmg: 16, maxHits: 14, minHitIntervalMs: 120, windowMs: 9500, hitKind: 'default', color: '#c084fc' },
  'dark+dark+fire+fire': { name: 'Void cataclysm', baseDmg: 48, maxHits: 1, minHitIntervalMs: 0, windowMs: 5000, hitKind: 'fire', color: '#dc2626' },
  'fire+earth+water': { name: 'Magma Proximity Mines', baseDmg: 22, maxHits: 3, minHitIntervalMs: 120, windowMs: 18500, hitKind: 'fire', color: '#f97316' },
  'dark+light+dark': { name: 'Dimensional Swap', baseDmg: 14, maxHits: 1, minHitIntervalMs: 0, windowMs: 4500, hitKind: 'light', color: '#c084fc' },
  'dark+wind+water': { name: 'Returning Void Chakram', baseDmg: 20, maxHits: 4, minHitIntervalMs: 180, windowMs: 5000, hitKind: 'water', color: '#2dd4bf' },
  // 21 Forbidden 5-Slot Spells
  'fire+fire+fire+fire+fire': { name: 'Inferno Drive', baseDmg: 16, maxHits: 4, minHitIntervalMs: 650, windowMs: 6500, hitKind: 'fire', color: '#ff4500' },
  'water+water+water+water+water': { name: 'Leviathan Abyss', baseDmg: 22, maxHits: 3, minHitIntervalMs: 550, windowMs: 6000, hitKind: 'water', color: '#0ea5e9' },
  'earth+earth+earth+earth+earth': { name: 'Tectonic Titan', baseDmg: 28, maxHits: 2, minHitIntervalMs: 380, windowMs: 6000, hitKind: 'rock', color: '#d97706' },
  'wind+wind+wind+wind+wind': { name: 'Tempest Oblivion', baseDmg: 18, maxHits: 4, minHitIntervalMs: 420, windowMs: 6500, hitKind: 'default', color: '#67e8f9' },
  'light+light+light+light+light': { name: 'Seraphic Judgment', baseDmg: 18, maxHits: 1, minHitIntervalMs: 0, windowMs: 5500, hitKind: 'light', color: '#fef08a', healAmount: 12 },
  'dark+dark+dark+dark+dark': { name: 'Eclipse Requiem', baseDmg: 6, maxHits: 4, minHitIntervalMs: 220, windowMs: 6000, hitKind: 'default', color: '#a855f7', healAmount: 3 },
  'fire+water+earth+wind+dark': { name: 'Primordial Rift', baseDmg: 58, maxHits: 2, minHitIntervalMs: 500, windowMs: 6000, hitKind: 'default', color: '#ec4899' },
  'light+fire+wind+water+earth': { name: 'Astral Convergence', baseDmg: 5, maxHits: 5, minHitIntervalMs: 220, windowMs: 6000, hitKind: 'light', color: '#38bdf8', healAmount: 2 },
  'fire+fire+earth+dark+fire': { name: 'Crimson Hellfire Meteor', baseDmg: 66, maxHits: 1, minHitIntervalMs: 0, windowMs: 5500, hitKind: 'fire', color: '#dc2626' },
  'water+water+wind+dark+dark': { name: 'Frozen Void Prison', baseDmg: 48, maxHits: 2, minHitIntervalMs: 650, windowMs: 6000, hitKind: 'ice', color: '#6366f1' },
  'earth+wind+light+wind+light': { name: 'Thunderstorm Monolith', baseDmg: 18, maxHits: 4, minHitIntervalMs: 550, windowMs: 7000, hitKind: 'lightning', color: '#facc15' },
  'light+light+fire+wind+fire': { name: 'Solar Cataclysm', baseDmg: 56, maxHits: 2, minHitIntervalMs: 250, windowMs: 5500, hitKind: 'fire', color: '#fbbf24' },
  'water+wind+water+earth+fire': { name: 'Maelstrom Calamity', baseDmg: 18, maxHits: 3, minHitIntervalMs: 550, windowMs: 6000, hitKind: 'water', color: '#14b8a6' },
  'dark+light+dark+earth+dark': { name: 'Abyssal Gatekeeper', baseDmg: 58, maxHits: 1, minHitIntervalMs: 0, windowMs: 5500, hitKind: 'rock', color: '#9333ea' },
  'light+dark+wind+dark+light': { name: 'Chrono Collapse', baseDmg: 54, maxHits: 1, minHitIntervalMs: 0, windowMs: 6500, hitKind: 'light', color: '#c084fc' },
  'fire+earth+fire+earth+fire': { name: 'Magma Colossus', baseDmg: 32, maxHits: 2, minHitIntervalMs: 550, windowMs: 6000, hitKind: 'fire', color: '#f97316' },
  'water+wind+earth+water+wind': { name: 'Frostfang Cataclysm', baseDmg: 52, maxHits: 2, minHitIntervalMs: 450, windowMs: 5500, hitKind: 'ice', color: '#7dd3fc' },
  'light+fire+wind+earth+light': { name: 'Judgment of the Thousand Swords', baseDmg: 5, maxHits: 16, minHitIntervalMs: 70, windowMs: 6500, hitKind: 'light', color: '#fde047' },
  'dark+fire+dark+water+dark': { name: 'Bloodmoon Oblivion', baseDmg: 8, maxHits: 3, minHitIntervalMs: 600, windowMs: 6500, hitKind: 'default', color: '#e11d48', healAmount: 4 },
  'wind+light+fire+water+dark': { name: 'Stormcrown Singularity', baseDmg: 20, maxHits: 4, minHitIntervalMs: 450, windowMs: 6500, hitKind: 'lightning', color: '#818cf8' },
  'water+earth+wind+light+dark': { name: 'Meteoric', baseDmg: 14, maxHits: 28, minHitIntervalMs: 220, windowMs: 12000, hitKind: 'default', color: '#a855f7' },
  // 6 Ritual 4-Slot Spells
  'fire+fire+fire+fire': { name: 'Ritual of the Pyre', baseDmg: 38, maxHits: 2, minHitIntervalMs: 250, windowMs: 6000, hitKind: 'fire', color: '#fb923c' },
  'water+water+water+water': { name: 'Ritual of the Tides', baseDmg: 12, maxHits: 1, minHitIntervalMs: 0, windowMs: 6000, hitKind: 'ice', color: '#38bdf8', healAmount: 12 },
  'earth+earth+earth+earth': { name: 'Ritual of the Bastion', baseDmg: 42, maxHits: 1, minHitIntervalMs: 0, windowMs: 6000, hitKind: 'rock', color: '#d97706' },
  'wind+wind+wind+wind': { name: 'Ritual of the Gale', baseDmg: 36, maxHits: 1, minHitIntervalMs: 0, windowMs: 6000, hitKind: 'default', color: '#7dd3fc' },
  'light+light+earth+light': { name: 'Ritual of Dawn', baseDmg: 14, maxHits: 1, minHitIntervalMs: 0, windowMs: 6000, hitKind: 'light', color: '#fde047', healAmount: 9 },
  'dark+dark+dark+dark': { name: 'Ritual of the Eclipse', baseDmg: 14, maxHits: 1, minHitIntervalMs: 0, windowMs: 6000, hitKind: 'default', color: '#c084fc', healAmount: 8 },
};

export const DRAGON_FIRE_RULE: ServerSpellRule = {
  name: 'Dragon flame',
  baseDmg: 15,
  maxHits: 1,
  minHitIntervalMs: 0,
  windowMs: 1500,
  hitKind: 'fire',
  color: '#fb923c',
};

export const MULTIPLAYER_MAX_HP = 180;
export const OPEN_WORLD_RADIUS = 54;
export const OPEN_WORLD_FLY_RADIUS = 58;
export const OPEN_WORLD_MAX_HEIGHT = 24;
export const OFFLINE_ARENA_RADIUS = 20;
export const OFFLINE_FLY_BOUND_RADIUS = 25;
export const ARENA_BOUND_RADIUS = OPEN_WORLD_RADIUS;

export interface WorldZoneLandmark {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface WorldColliderCylinder {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export const OPEN_WORLD_ZONES: readonly WorldZoneLandmark[] = [
  { id: 'plaza', name: 'Sun-Dial Plaza', x: 0, z: 0, radius: 24.5 },
  { id: 'pines', name: 'Whispering Pines', x: 0, z: -39, radius: 13 },
  { id: 'pond', name: 'Sunken Pond', x: -38, z: -14, radius: 13 },
  { id: 'watchtower', name: 'Watchtower Ruins', x: 37, z: -12, radius: 13 },
  { id: 'monoliths', name: 'Amber Monoliths', x: -26, z: 34, radius: 13 },
  { id: 'ridge', name: 'Boulder Ridge', x: 29, z: 32, radius: 13 },
];

export const OPEN_WORLD_OBELISK_ANGLES: readonly number[] = Array.from(
  { length: 8 },
  (_, i) => (i / 8) * Math.PI * 2 + Math.PI / 8
);

export const OPEN_WORLD_COLLIDERS: readonly WorldColliderCylinder[] = [
  // 8 Sun-Dial Plaza Obelisk Towers (leaving wide cardinal N/S/E/W gateways)
  ...OPEN_WORLD_OBELISK_ANGLES.map((a, i) => ({
    id: `plaza_obelisk_${i}`,
    x: Number((Math.cos(a) * 25.8).toFixed(2)),
    z: Number((Math.sin(a) * 25.8).toFixed(2)),
    radius: 1.4,
    height: 6.0,
  })),
  // Whispering Pines Northern Shrine Pillars
  { id: 'shrine_west', x: -4.2, z: -39, radius: 1.05, height: 5.0 },
  { id: 'shrine_east', x: 4.2, z: -39, radius: 1.05, height: 5.0 },
  { id: 'shrine_north', x: 0, z: -43.2, radius: 1.2, height: 5.6 },
  // Watchtower Ruins Corner Stone Piers
  { id: 'watch_nw', x: 33.8, z: -15.2, radius: 1.35, height: 5.8 },
  { id: 'watch_ne', x: 40.2, z: -15.2, radius: 1.35, height: 6.4 },
  { id: 'watch_sw', x: 33.8, z: -8.8, radius: 1.35, height: 4.6 },
  { id: 'watch_se', x: 40.2, z: -8.8, radius: 1.35, height: 5.2 },
  // Amber Monoliths Ring
  { id: 'mono_nw', x: -29.5, z: 30.8, radius: 1.3, height: 5.6 },
  { id: 'mono_ne', x: -22.5, z: 30.8, radius: 1.3, height: 5.6 },
  { id: 'mono_sw', x: -29.5, z: 37.2, radius: 1.3, height: 5.6 },
  { id: 'mono_se', x: -22.5, z: 37.2, radius: 1.3, height: 5.6 },
  // Boulder Ridge Outcrops & Pond Boulders
  { id: 'ridge_main', x: 29, z: 32, radius: 2.35, height: 3.4 },
  { id: 'ridge_east', x: 33.6, z: 29.8, radius: 1.85, height: 2.8 },
  { id: 'ridge_south', x: 25.8, z: 36.4, radius: 1.75, height: 2.6 },
  { id: 'pond_west', x: -45.2, z: -16.8, radius: 1.9, height: 2.5 },
  { id: 'pond_north', x: -33.2, z: -21.2, radius: 1.65, height: 2.2 },
];

export function getOpenWorldSpawnPose(
  mode: OnlineModeType,
  slot: number
): { x: number; z: number; yaw: number } {
  if (mode === '2v2') {
    if (slot === 0) return { x: -5.2, z: 21.5, yaw: 0 };
    if (slot === 1) return { x: 5.2, z: 21.5, yaw: 0 };
    if (slot === 2) return { x: -5.2, z: -21.5, yaw: Math.PI };
    return { x: 5.2, z: -21.5, yaw: Math.PI };
  }
  return slot === 0 ? { x: 0, z: 22, yaw: 0 } : { x: 0, z: -22, yaw: Math.PI };
}

export function clampOpenWorldPosition(
  x: number,
  z: number,
  maxRadius = OPEN_WORLD_RADIUS
): { x: number; z: number } {
  const dist = Math.hypot(x, z);
  if (dist <= maxRadius || dist < 1e-6) return { x, z };
  const s = maxRadius / dist;
  return { x: x * s, z: z * s };
}

export function resolveCylinderCollisions(
  x: number,
  y: number,
  z: number,
  actorRadius = 0.72,
  colliders: readonly WorldColliderCylinder[] = OPEN_WORLD_COLLIDERS
): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (const col of colliders) {
    if (y >= col.height) continue;
    const minDist = col.radius + actorRadius;
    const dx = px - col.x;
    const dz = pz - col.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-5) {
        const push = minDist / dist;
        px = col.x + dx * push;
        pz = col.z + dz * push;
      } else {
        px = col.x + minDist;
      }
    }
  }
  return { x: px, z: pz };
}

export function getOpenWorldZoneName(x: number, z: number): string {
  for (const zone of OPEN_WORLD_ZONES) {
    if (Math.hypot(x - zone.x, z - zone.z) <= zone.radius) {
      return zone.name;
    }
  }
  return 'Sunlit Valley';
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Mage';
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'Mage';
}

export function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function clampFinite(n: unknown, min: number, max: number, fallback = 0): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeVec3(v: unknown, maxAbs = 140): Vec3Like {
  if (!v || typeof v !== 'object') return { x: 0, y: 0, z: 0 };
  const obj = v as Record<string, unknown>;
  return {
    x: clampFinite(obj.x, -maxAbs, maxAbs, 0),
    y: clampFinite(obj.y, -maxAbs, maxAbs, 0),
    z: clampFinite(obj.z, -maxAbs, maxAbs, 0),
  };
}

export const ROOM_HP_OPTIONS: readonly RoomMaxHpOption[] = [120, 180, 260, 360];
export const ROOM_DAMAGE_OPTIONS: readonly RoomDamageScaleOption[] = [0.75, 1, 1.25, 1.5];
export const ROOM_COUNTDOWN_OPTIONS: readonly RoomCountdownOption[] = [3, 5, 8];
export const ROOM_ROUNDS_OPTIONS: readonly RoomRoundsOption[] = [1, 3, 5, 7];

export function getRoundsToWin(rounds: number): number {
  return Math.max(1, Math.ceil((Number.isFinite(rounds) ? rounds : 1) / 2));
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  roomName: '',
  isPublic: false,
  maxHp: 180,
  damageScale: 1,
  allowForbidden: true,
  allowRituals: true,
  allowDragonFlight: true,
  countdownSec: 3,
  rounds: 1,
};

export function createDefaultRoomSettings(isPublic = false): RoomSettings {
  return {
    ...DEFAULT_ROOM_SETTINGS,
    isPublic,
  };
}

export function sanitizeRoomName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9 _'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
}

export function sanitizeRoomSettings(raw: unknown, fallbackPublic = false): RoomSettings {
  if (!raw || typeof raw !== 'object') {
    return createDefaultRoomSettings(fallbackPublic);
  }
  const obj = raw as Record<string, unknown>;
  const hpCandidate = Number(obj.maxHp) as RoomMaxHpOption;
  const dmgCandidate = Number(obj.damageScale) as RoomDamageScaleOption;
  const cdCandidate = Number(obj.countdownSec) as RoomCountdownOption;
  const roundsCandidate = Number(obj.rounds) as RoomRoundsOption;

  return {
    roomName: sanitizeRoomName(obj.roomName),
    isPublic: typeof obj.isPublic === 'boolean' ? obj.isPublic : fallbackPublic,
    maxHp: ROOM_HP_OPTIONS.includes(hpCandidate) ? hpCandidate : DEFAULT_ROOM_SETTINGS.maxHp,
    damageScale: ROOM_DAMAGE_OPTIONS.includes(dmgCandidate) ? dmgCandidate : DEFAULT_ROOM_SETTINGS.damageScale,
    allowForbidden: typeof obj.allowForbidden === 'boolean' ? obj.allowForbidden : DEFAULT_ROOM_SETTINGS.allowForbidden,
    allowRituals: typeof obj.allowRituals === 'boolean' ? obj.allowRituals : DEFAULT_ROOM_SETTINGS.allowRituals,
    allowDragonFlight:
      typeof obj.allowDragonFlight === 'boolean' ? obj.allowDragonFlight : DEFAULT_ROOM_SETTINGS.allowDragonFlight,
    countdownSec: ROOM_COUNTDOWN_OPTIONS.includes(cdCandidate) ? cdCandidate : DEFAULT_ROOM_SETTINGS.countdownSec,
    rounds: ROOM_ROUNDS_OPTIONS.includes(roundsCandidate) ? roundsCandidate : DEFAULT_ROOM_SETTINGS.rounds,
  };
}

export function isRitualComboKey(comboKey: string): boolean {
  const rule = COMBO_RULES[comboKey];
  return Boolean(rule && rule.name.startsWith('Ritual of '));
}

export function isForbiddenComboKey(comboKey: string): boolean {
  if (!COMBO_RULES[comboKey]) return false;
  return comboKey.split('+').length === 5;
}

export function isDragonComboKey(comboKey: string): boolean {
  return comboKey === 'fire+fire+wind';
}

export function computeRoomScaledDamage(baseDmg: number, damageScale: number): number {
  if (baseDmg <= 0) return 0;
  return Math.max(1, Math.round(baseDmg * damageScale));
}

export function formatRoomSettingsSummary(settings: RoomSettings): string {
  const parts: string[] = [`${settings.maxHp} HP`];
  if (settings.rounds > 1) {
    parts.push(`Best of ${settings.rounds}`);
  }
  parts.push(`${settings.damageScale}x Dmg`, settings.isPublic ? 'Public' : 'Private');
  const disabled: string[] = [];
  if (!settings.allowForbidden) disabled.push('No Forbidden');
  if (!settings.allowRituals) disabled.push('No Rituals');
  if (!settings.allowDragonFlight) disabled.push('No Dragon');
  if (disabled.length > 0) parts.push(disabled.join(', '));
  return parts.join(' · ');
}

export type ClientWsMessage =
  | {
      type: 'join';
      action: 'quick' | 'create' | 'join';
      mode?: OnlineModeType;
      roomCode?: string;
      name: string;
      settings?: Partial<RoomSettings>;
    }
  | { type: 'update_room_settings'; settings: Partial<RoomSettings> }
  | {
      type: 'state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      staffIdx: number;
      dragonFlying: boolean;
      charging: boolean;
      queue: ElementKey[];
    }
  | { type: 'cast'; castId: string; comboKey: string; origin: Vec3Like; dir: Vec3Like; target: Vec3Like; directFire?: boolean; chargePower?: number }
  | { type: 'gate_fire'; castId: string; origin: Vec3Like; dir: Vec3Like; target: Vec3Like }
  | { type: 'water_orb_fire'; castId: string; origin: Vec3Like; dir: Vec3Like; target: Vec3Like }
  | { type: 'void_slice'; castId: string; slashIdx: number; origin: Vec3Like; dir: Vec3Like; target: Vec3Like }
  | { type: 'beam_state'; active: boolean; spellName?: 'Radiant beam' | 'Meteoric' }
  | { type: 'ritual_state'; active: boolean; comboKey?: string; x?: number; z?: number; progress?: number }
  | { type: 'dragon_fire'; castId: string; origin: Vec3Like; dir: Vec3Like }
  | { type: 'hit_claim'; castId: string; targetId?: string; dmgHint?: number }
  | { type: 'reflect_cast'; castId: string; origin: Vec3Like; dir: Vec3Like; dmgHint?: number; hitKind?: HitKind }
  | { type: 'swap_teleport'; castId: string; x: number; y: number; z: number }
  | { type: 'rematch' }
  | { type: 'leave' }
  | { type: 'ping'; t: number };

export interface RoomPlayerSnapshot {
  id: string;
  name: string;
  slot: number;
  team: 0 | 1;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shieldUntil: number;
  boundUntil: number;
  wetUntil?: number;
  bleedUntil?: number;
  burnUntil?: number;
  blindUntil?: number;
  extraStatuses?: Partial<Record<StatusEffectKey, number>>;
  staffIdx: number;
  dragonFlying: boolean;
  charging: boolean;
  beamActive: boolean;
  beamSpell?: 'Radiant beam' | 'Meteoric';
  rematchReady: boolean;
}

export type ServerWsMessage =
  | {
      type: 'room:joined';
      mode: OnlineModeType;
      roomCode: string;
      hostId: string;
      settings: RoomSettings;
      playerId: string;
      slot: number;
      team: 0 | 1;
      phase: 'waiting' | 'countdown' | 'active' | 'round_intermission' | 'ended';
      countdown: number;
      roundNumber: number;
      totalRounds: number;
      teamScores: [number, number];
      players: RoomPlayerSnapshot[];
    }
  | { type: 'room:error'; message: string }
  | {
      type: 'room:phase';
      mode: OnlineModeType;
      hostId: string;
      settings: RoomSettings;
      phase: 'waiting' | 'countdown' | 'active' | 'round_intermission' | 'ended';
      countdown: number;
      roundNumber: number;
      totalRounds: number;
      teamScores: [number, number];
      players: RoomPlayerSnapshot[];
    }
  | {
      type: 'room:settings';
      hostId: string;
      settings: RoomSettings;
      roundNumber: number;
      totalRounds: number;
      teamScores: [number, number];
      players: RoomPlayerSnapshot[];
    }
  | { type: 'opponent:state'; player: RoomPlayerSnapshot }
  | {
      type: 'remote:cast';
      casterId: string;
      castId: string;
      comboKey: string;
      spellName: string;
      origin: Vec3Like;
      dir: Vec3Like;
      target: Vec3Like;
      directFire?: boolean;
      chargePower?: number;
    }
  | {
      type: 'remote:gate_fire';
      casterId: string;
      castId: string;
      origin: Vec3Like;
      dir: Vec3Like;
      target: Vec3Like;
    }
  | {
      type: 'remote:water_orb_fire';
      casterId: string;
      castId: string;
      origin: Vec3Like;
      dir: Vec3Like;
      target: Vec3Like;
    }
  | {
      type: 'remote:void_slice';
      casterId: string;
      castId: string;
      slashIdx: number;
      origin: Vec3Like;
      dir: Vec3Like;
      target: Vec3Like;
    }
  | { type: 'remote:beam'; casterId: string; active: boolean; spellName?: 'Radiant beam' | 'Meteoric' }
  | { type: 'remote:ritual_state'; casterId: string; active: boolean; comboKey?: string; x?: number; z?: number; progress?: number }
  | { type: 'remote:dragon_fire'; casterId: string; castId: string; origin: Vec3Like; dir: Vec3Like }
  | { type: 'remote:reflect'; casterId: string; castId: string; origin: Vec3Like; dir: Vec3Like; dmg: number; hitKind: HitKind }
  | {
      type: 'combat:damage';
      attackerId: string;
      targetId: string;
      dmg: number;
      targetHp: number;
      targetMaxHp: number;
      hitKind: HitKind;
      color: string;
      spellName?: string;
      label?: string;
    }
  | { type: 'combat:heal'; playerId: string; amount: number; hp: number; maxHp: number }
  | { type: 'combat:bound'; targetId: string; untilMs: number }
  | { type: 'combat:swap'; aId: string; aPos: Vec3Like; bId: string; bPos: Vec3Like; mode?: 'swap' | 'blink' }
  | { type: 'combat:status'; targetId: string; effect: StatusEffectKey; untilMs: number }
  | {
      type: 'round:ended';
      roundNumber: number;
      totalRounds: number;
      winnerId: string;
      winnerTeam: 0 | 1;
      teamScores: [number, number];
      finisherSpell?: string;
      nextRoundInSec: number;
      players: RoomPlayerSnapshot[];
    }
  | {
      type: 'match:ended';
      winnerId: string;
      winnerTeam: 0 | 1;
      reason: 'ko' | 'forfeit';
      roundNumber: number;
      totalRounds: number;
      teamScores: [number, number];
      players: RoomPlayerSnapshot[];
      finisherSpell?: string;
    }
  | { type: 'rematch:status'; readyIds: string[] }
  | { type: 'pong'; t: number };
