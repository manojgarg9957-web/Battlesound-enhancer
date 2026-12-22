import type { MasteryBonuses } from './mastery';
import type { ElementKey, HitKind, StatusEffectKey } from './types';

export interface RitualSpellSpec {
  comboKey: string;
  name: string;
  element: ElementKey;
  channelSec: number;
  circleRadius: number;
  effectRadius: number;
  primaryHex: number;
  secondaryHex: number;
  colorHexStr: string;
  hitKind: HitKind;
  dmg: number;
  heal: number;
  shieldSec: number;
  cleansesNegativeStatuses?: boolean;
  resetsCooldowns?: boolean;
  buffKind?: 'pyrePower' | 'zephyrHaste' | 'bastionWard' | 'none';
  buffDurationSec?: number;
  inflictStatuses: { key: StatusEffectKey; durationSec: number }[];
  summary: string;
}

export const RITUAL_SPELLS: Record<string, RitualSpellSpec> = {
  'fire+fire+fire+fire': {
    comboKey: 'fire+fire+fire+fire',
    name: 'Ritual of the Pyre',
    element: 'fire',
    channelSec: 2.2,
    circleRadius: 3.3,
    effectRadius: 10.5,
    primaryHex: 0xf97316,
    secondaryHex: 0xfef08a,
    colorHexStr: '#fb923c',
    hitKind: 'fire',
    dmg: 58,
    heal: 0,
    shieldSec: 0,
    buffKind: 'pyrePower',
    buffDurationSec: 6.5,
    inflictStatuses: [
      { key: 'burn', durationSec: 5.0 },
      { key: 'melt', durationSec: 4.5 },
    ],
    summary:
      'Channel inside a blazing sanctuary sigil for 2.2s to unleash triple solar-flame rings, Burn foes, and gain +25% spell power for 6.5s.',
  },
  'water+water+water+water': {
    comboKey: 'water+water+water+water',
    name: 'Ritual of the Tides',
    element: 'water',
    channelSec: 2.2,
    circleRadius: 3.3,
    effectRadius: 9.8,
    primaryHex: 0x0ea5e9,
    secondaryHex: 0xbae6fd,
    colorHexStr: '#38bdf8',
    hitKind: 'ice',
    dmg: 14,
    heal: 13,
    shieldSec: 2.5,
    cleansesNegativeStatuses: true,
    inflictStatuses: [
      { key: 'wet', durationSec: 6.0 },
      { key: 'frostbitten', durationSec: 4.0 },
    ],
    summary:
      'Channel inside a tidal rune pool for 2.2s to cleanse curses & burns, restore 13 HP, raise a brief barrier, and deal light frost damage.',
  },
  'earth+earth+earth+earth': {
    comboKey: 'earth+earth+earth+earth',
    name: 'Ritual of the Bastion',
    element: 'earth',
    channelSec: 2.2,
    circleRadius: 3.3,
    effectRadius: 10.2,
    primaryHex: 0xd97706,
    secondaryHex: 0xfde68a,
    colorHexStr: '#d97706',
    hitKind: 'rock',
    dmg: 54,
    heal: 0,
    shieldSec: 5.0,
    buffKind: 'bastionWard',
    buffDurationSec: 5.0,
    inflictStatuses: [
      { key: 'brittle', durationSec: 5.0 },
      { key: 'staggered', durationSec: 4.0 },
    ],
    summary:
      'Channel inside a carved stone glyph for 2.2s to erupt protective monoliths, gain a 5s Shield, and crush targets with a seismic wave.',
  },
  'wind+wind+wind+wind': {
    comboKey: 'wind+wind+wind+wind',
    name: 'Ritual of the Gale',
    element: 'wind',
    channelSec: 2.0,
    circleRadius: 3.4,
    effectRadius: 11.2,
    primaryHex: 0x38bdf8,
    secondaryHex: 0xf0f9ff,
    colorHexStr: '#7dd3fc',
    hitKind: 'default',
    dmg: 46,
    heal: 0,
    shieldSec: 0,
    buffKind: 'zephyrHaste',
    buffDurationSec: 6.5,
    inflictStatuses: [
      { key: 'choked', durationSec: 4.5 },
      { key: 'disrupted', durationSec: 4.0 },
    ],
    summary:
      'Channel inside a cyclone circle for 2.0s to deflect incoming bolts, launch enemies skyward, and gain +35% speed & haste for 6.5s.',
  },
  'light+light+earth+light': {
    comboKey: 'light+light+earth+light',
    name: 'Ritual of Dawn',
    element: 'light',
    channelSec: 2.4,
    circleRadius: 3.4,
    effectRadius: 11.5,
    primaryHex: 0xfde047,
    secondaryHex: 0xffffff,
    colorHexStr: '#fde047',
    hitKind: 'light',
    dmg: 18,
    heal: 10,
    shieldSec: 3.0,
    resetsCooldowns: true,
    inflictStatuses: [
      { key: 'sear', durationSec: 5.0 },
      { key: 'blind', durationSec: 3.5 },
    ],
    summary:
      'Channel inside a celestial mandala for 2.4s to call down a sky-prism pillar, heal 10 HP, refresh Ultimate & Forbidden cooldowns, and lightly Sear foes.',
  },
  'dark+dark+dark+dark': {
    comboKey: 'dark+dark+dark+dark',
    name: 'Ritual of the Eclipse',
    element: 'dark',
    channelSec: 2.2,
    circleRadius: 3.3,
    effectRadius: 12.0,
    primaryHex: 0x9333ea,
    secondaryHex: 0xf43f5e,
    colorHexStr: '#c084fc',
    hitKind: 'default',
    dmg: 16,
    heal: 9,
    shieldSec: 0,
    inflictStatuses: [
      { key: 'cursed', durationSec: 5.5 },
      { key: 'corrupted', durationSec: 5.0 },
      { key: 'blind', durationSec: 3.5 },
    ],
    summary:
      'Channel inside a shadow pentagram for 2.2s to lash siphon tendrils at all foes in range, cursing & blinding them for light damage while draining 9 HP.',
  },
};

export const RITUAL_SPELL_LIST: RitualSpellSpec[] = Object.values(RITUAL_SPELLS);

export function isRitualSpellKey(comboKey: string): boolean {
  return Object.prototype.hasOwnProperty.call(RITUAL_SPELLS, comboKey);
}

export function getRitualSpec(comboKey: string): RitualSpellSpec | null {
  return RITUAL_SPELLS[comboKey] ?? null;
}

export function getEffectiveRitualDuration(spec: RitualSpellSpec, bonuses: MasteryBonuses): number {
  const rate = Math.max(1, bonuses.ritualSpeedMult);
  return Math.max(0.85, spec.channelSec / rate);
}

export function isInsideRitualCircle(
  px: number,
  pz: number,
  cx: number,
  cz: number,
  radius: number
): boolean {
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz <= radius * radius;
}
