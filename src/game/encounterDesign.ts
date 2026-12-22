import type { HitKind } from './types';

export type BossPhaseNum = 1 | 2 | 3;

export interface BossPhaseSpec {
  phase: BossPhaseNum;
  name: string;
  hpThreshold: number; // enters this phase when hp / maxHp <= hpThreshold
  colorHex: number;
  colorCss: string;
  banner: string;
  moveSpeed: number;
  moveAmp: number;
  shotBaseCd: number;
  shotMinCd: number;
  beamCdMin: number;
  beamCdSpan: number;
  hazardCdMin: number;
  hazardCdSpan: number;
  volleyCount: 1 | 2 | 3;
  hazardEnabled: boolean;
  hazardKind: 'none' | 'meteor' | 'mixed';
  hazardRadius: number;
  hazardDmg: number;
  hazardDelay: number;
}

export const BOSS_PHASES: Record<BossPhaseNum, BossPhaseSpec> = {
  1: {
    phase: 1,
    name: 'Crimson Sovereign',
    hpThreshold: 1,
    colorHex: 0xf43f5e,
    colorCss: '#f43f5e',
    banner: 'Arcane Boss',
    moveSpeed: 0.52,
    moveAmp: 5.0,
    shotBaseCd: 2.35,
    shotMinCd: 1.75,
    beamCdMin: 12.0,
    beamCdSpan: 4.5,
    hazardCdMin: 9.0,
    hazardCdSpan: 3.0,
    volleyCount: 1,
    hazardEnabled: false,
    hazardKind: 'none',
    hazardRadius: 3.0,
    hazardDmg: 14,
    hazardDelay: 1.35,
  },
  2: {
    phase: 2,
    name: 'Solar Ember',
    hpThreshold: 0.66,
    colorHex: 0xf59e0b,
    colorCss: '#f59e0b',
    banner: 'Phase 2 · Solar Ember!',
    moveSpeed: 0.72,
    moveAmp: 6.4,
    shotBaseCd: 1.85,
    shotMinCd: 1.35,
    beamCdMin: 9.5,
    beamCdSpan: 3.5,
    hazardCdMin: 6.2,
    hazardCdSpan: 2.4,
    volleyCount: 2,
    hazardEnabled: true,
    hazardKind: 'meteor',
    hazardRadius: 3.2,
    hazardDmg: 16,
    hazardDelay: 1.25,
  },
  3: {
    phase: 3,
    name: 'Eclipse Storm',
    hpThreshold: 0.33,
    colorHex: 0x38bdf8,
    colorCss: '#38bdf8',
    banner: 'Phase 3 · Eclipse Storm!',
    moveSpeed: 0.92,
    moveAmp: 7.4,
    shotBaseCd: 1.45,
    shotMinCd: 1.05,
    beamCdMin: 7.5,
    beamCdSpan: 2.8,
    hazardCdMin: 4.6,
    hazardCdSpan: 1.9,
    volleyCount: 3,
    hazardEnabled: true,
    hazardKind: 'mixed',
    hazardRadius: 3.4,
    hazardDmg: 19,
    hazardDelay: 1.15,
  },
};

export function getBossPhaseForHp(hp: number, maxHp: number): BossPhaseNum {
  if (maxHp <= 0) return 1;
  const ratio = Math.max(0, hp / maxHp);
  if (ratio <= BOSS_PHASES[3].hpThreshold) return 3;
  if (ratio <= BOSS_PHASES[2].hpThreshold) return 2;
  return 1;
}

export function getBossPhaseSpec(phase: BossPhaseNum): BossPhaseSpec {
  return BOSS_PHASES[phase];
}

export type WaveEnemyRole = 'caster' | 'sniper' | 'shield' | 'dasher' | 'champion';

export type WaveEventId =
  | 'meteor_shower'
  | 'tempest_surge'
  | 'frost_eclipse'
  | 'arcane_overdrive';

export interface WaveEventSpec {
  id: WaveEventId;
  name: string;
  colorHex: number;
  colorCss: string;
  hazardKind: 'meteor' | 'lightning' | 'mixed';
  hazardInterval: number;
  hazardRadius: number;
  hazardDelay: number;
  hazardDmg: number;
  enemySpeedMult: number;
  enemyCdMult: number;
}

export const WAVE_EVENTS: readonly WaveEventSpec[] = [
  {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    colorHex: 0xf97316,
    colorCss: '#fb923c',
    hazardKind: 'meteor',
    hazardInterval: 3.6,
    hazardRadius: 3.1,
    hazardDelay: 1.35,
    hazardDmg: 15,
    enemySpeedMult: 1.0,
    enemyCdMult: 0.96,
  },
  {
    id: 'tempest_surge',
    name: 'Tempest Surge',
    colorHex: 0x38bdf8,
    colorCss: '#38bdf8',
    hazardKind: 'lightning',
    hazardInterval: 3.2,
    hazardRadius: 2.8,
    hazardDelay: 1.15,
    hazardDmg: 14,
    enemySpeedMult: 1.08,
    enemyCdMult: 0.92,
  },
  {
    id: 'frost_eclipse',
    name: 'Frost Eclipse',
    colorHex: 0x67e8f9,
    colorCss: '#67e8f9',
    hazardKind: 'mixed',
    hazardInterval: 3.8,
    hazardRadius: 3.0,
    hazardDelay: 1.25,
    hazardDmg: 15,
    enemySpeedMult: 0.96,
    enemyCdMult: 0.9,
  },
  {
    id: 'arcane_overdrive',
    name: 'Arcane Overdrive',
    colorHex: 0xc084fc,
    colorCss: '#c084fc',
    hazardKind: 'mixed',
    hazardInterval: 3.0,
    hazardRadius: 3.2,
    hazardDelay: 1.15,
    hazardDmg: 17,
    enemySpeedMult: 1.14,
    enemyCdMult: 0.86,
  },
] as const;

export function getWaveEventForWave(wave: number): WaveEventSpec | null {
  if (wave < 3 || wave % 3 !== 0) return null;
  const idx = Math.floor(wave / 3 - 1) % WAVE_EVENTS.length;
  return WAVE_EVENTS[idx];
}

export interface WaveEnemyTemplate {
  name: string;
  role: WaveEnemyRole;
  accent: number;
  col: number;
  hitKind: HitKind;
  baseHp: number;
  shieldHp: number;
  speed: number;
  dmg: number;
}

const CASTER_TEMPLATES: readonly WaveEnemyTemplate[] = [
  { name: 'Ember Apprentice', role: 'caster', accent: 0xf97316, col: 0xff6622, hitKind: 'fire', baseHp: 75, shieldHp: 0, speed: 3.0, dmg: 10 },
  { name: 'Frost Sentinel', role: 'caster', accent: 0x38bdf8, col: 0x60a5fa, hitKind: 'ice', baseHp: 90, shieldHp: 0, speed: 2.6, dmg: 12 },
  { name: 'Storm Weaver', role: 'caster', accent: 0xfacc15, col: 0xfde047, hitKind: 'lightning', baseHp: 85, shieldHp: 0, speed: 3.35, dmg: 12 },
  { name: 'Void Warlock', role: 'caster', accent: 0xa855f7, col: 0xc084fc, hitKind: 'default', baseHp: 100, shieldHp: 0, speed: 2.9, dmg: 13 },
];

const SPECIAL_ROLE_TEMPLATES: Record<Exclude<WaveEnemyRole, 'caster'>, WaveEnemyTemplate> = {
  shield: {
    name: 'Aegis Warden',
    role: 'shield',
    accent: 0x14b8a6,
    col: 0x5eead4,
    hitKind: 'ice',
    baseHp: 95,
    shieldHp: 45,
    speed: 2.45,
    dmg: 11,
  },
  dasher: {
    name: 'Gale Striker',
    role: 'dasher',
    accent: 0x84cc16,
    col: 0xbef264,
    hitKind: 'lightning',
    baseHp: 72,
    shieldHp: 0,
    speed: 4.35,
    dmg: 11,
  },
  sniper: {
    name: 'Prism Sniper',
    role: 'sniper',
    accent: 0x0ea5e9,
    col: 0x7dd3fc,
    hitKind: 'lightning',
    baseHp: 68,
    shieldHp: 0,
    speed: 2.35,
    dmg: 18,
  },
  champion: {
    name: 'Arcane Champion',
    role: 'champion',
    accent: 0xf43f5e,
    col: 0xfb7185,
    hitKind: 'fire',
    baseHp: 190,
    shieldHp: 55,
    speed: 2.8,
    dmg: 16,
  },
};

export function getWaveComposition(wave: number): WaveEnemyTemplate[] {
  const safeWave = Math.max(1, Math.floor(wave));
  const count = Math.min(6, 2 + Math.floor((safeWave - 1) * 0.75));
  const list: WaveEnemyTemplate[] = [];
  const hasChampion = safeWave % 3 === 0;

  if (hasChampion) {
    list.push(SPECIAL_ROLE_TEMPLATES.champion);
  }

  const remaining = count - list.length;
  for (let i = 0; i < remaining; i++) {
    if (safeWave >= 2 && i === 0 && !hasChampion) {
      list.push(safeWave % 2 === 0 ? SPECIAL_ROLE_TEMPLATES.shield : SPECIAL_ROLE_TEMPLATES.sniper);
    } else if (safeWave >= 2 && i === 1) {
      list.push(SPECIAL_ROLE_TEMPLATES.dasher);
    } else if (safeWave >= 3 && i === 2) {
      list.push(SPECIAL_ROLE_TEMPLATES.sniper);
    } else if (safeWave >= 4 && i === 3) {
      list.push(SPECIAL_ROLE_TEMPLATES.shield);
    } else {
      list.push(CASTER_TEMPLATES[(safeWave + i) % CASTER_TEMPLATES.length]);
    }
  }

  return list;
}

export function applyWaveShieldDamage(
  rawDmg: number,
  shieldHp: number
): { shieldHpAfter: number; hpDamage: number; shieldBroken: boolean } {
  const dmg = Math.max(0, rawDmg);
  if (shieldHp <= 0) {
    return { shieldHpAfter: 0, hpDamage: dmg, shieldBroken: false };
  }
  if (dmg < shieldHp) {
    return {
      shieldHpAfter: shieldHp - dmg,
      hpDamage: Math.round(dmg * 0.25),
      shieldBroken: false,
    };
  }
  const overflow = dmg - shieldHp;
  return {
    shieldHpAfter: 0,
    hpDamage: Math.max(1, Math.round(overflow * 0.85)),
    shieldBroken: true,
  };
}
