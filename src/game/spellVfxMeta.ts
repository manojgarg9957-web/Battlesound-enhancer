import { COMBO_RECIPES } from './types';

export type SpellShaderStyle =
  | 'fire'
  | 'water'
  | 'ice'
  | 'wind'
  | 'void'
  | 'solar'
  | 'lightning'
  | 'earth'
  | 'arcane'
  | 'nature'
  | 'blade';

export interface SpellVfxProfile {
  shader: SpellShaderStyle;
  primaryHex: number;
  secondaryHex: number;
  trailHex: number;
  tierScale: number;
}

const SPECIFIC_PROFILES: Record<string, SpellVfxProfile> = {
  // Core 1-element & 2-element & 3-element & 4-element spells
  'Fireball': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfef08a, trailHex: 0xff7a1a, tierScale: 1.0 },
  'Water orb': { shader: 'water', primaryHex: 0x0ea5e9, secondaryHex: 0xe0f2fe, trailHex: 0x38bdf8, tierScale: 1.0 },
  'Dark orb': { shader: 'void', primaryHex: 0x7c3aed, secondaryHex: 0xd8b4fe, trailHex: 0x9333ea, tierScale: 1.0 },
  'Wind dash': { shader: 'wind', primaryHex: 0x7dd3fc, secondaryHex: 0xf0f9ff, trailHex: 0xbae6fd, tierScale: 1.0 },
  'Spike field': { shader: 'earth', primaryHex: 0xb48a5a, secondaryHex: 0xfde68a, trailHex: 0xa16207, tierScale: 1.05 },
  'Smoke screen': { shader: 'void', primaryHex: 0x64748b, secondaryHex: 0xcbd5e1, trailHex: 0x475569, tierScale: 1.0 },
  'Mud attack': { shader: 'earth', primaryHex: 0x78502e, secondaryHex: 0xd6b084, trailHex: 0x5c3c22, tierScale: 1.0 },
  'Shadow blink': { shader: 'void', primaryHex: 0x6d28d9, secondaryHex: 0xc4b5fd, trailHex: 0x8b5cf6, tierScale: 1.05 },
  'Flame tornado': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfef08a, trailHex: 0xef4444, tierScale: 1.25 },
  'Solar flare': { shader: 'solar', primaryHex: 0xfbbf24, secondaryHex: 0xffffff, trailHex: 0xf59e0b, tierScale: 1.15 },
  'Skylaunch': { shader: 'wind', primaryHex: 0x38bdf8, secondaryHex: 0xf0f9ff, trailHex: 0x7dd3fc, tierScale: 1.15 },
  'Stone shot': { shader: 'earth', primaryHex: 0x9c8264, secondaryHex: 0xfef3c7, trailHex: 0xd9b578, tierScale: 1.05 },
  'Steam attack': { shader: 'water', primaryHex: 0xe2e8f0, secondaryHex: 0xbae6fd, trailHex: 0xcbd5e1, tierScale: 1.1 },
  'Stone pillar': { shader: 'earth', primaryHex: 0x8a7964, secondaryHex: 0xfde047, trailHex: 0xd6c7a9, tierScale: 1.15 },
  'Rock drill': { shader: 'earth', primaryHex: 0xa3784a, secondaryHex: 0xfdba74, trailHex: 0xf97316, tierScale: 1.15 },
  'Tree root attack': { shader: 'nature', primaryHex: 0x4d7c3f, secondaryHex: 0x86efac, trailHex: 0x22c55e, tierScale: 1.15 },
  'Ice spike': { shader: 'ice', primaryHex: 0x38bdf8, secondaryHex: 0xf0f9ff, trailHex: 0x7dd3fc, tierScale: 1.1 },
  'Wind burst': { shader: 'wind', primaryHex: 0x38bdf8, secondaryHex: 0xe0f2fe, trailHex: 0x7dd3fc, tierScale: 1.2 },
  'Lightning strike': { shader: 'lightning', primaryHex: 0x38bdf8, secondaryHex: 0xfef08a, trailHex: 0x93c5fd, tierScale: 1.25 },
  'Fire dragon': { shader: 'fire', primaryHex: 0xea580c, secondaryHex: 0xfef08a, trailHex: 0xff6a1a, tierScale: 1.35 },
  'Sunburst': { shader: 'solar', primaryHex: 0xfbbf24, secondaryHex: 0xffffff, trailHex: 0xfde047, tierScale: 1.3 },
  'Void gale': { shader: 'blade', primaryHex: 0x7c3aed, secondaryHex: 0xf5d0fe, trailHex: 0xa855f7, tierScale: 1.25 },
  'Cleave': { shader: 'blade', primaryHex: 0xdc2626, secondaryHex: 0xfef2f2, trailHex: 0xef4444, tierScale: 1.3 },
  'Grave hands': { shader: 'void', primaryHex: 0x7c3aed, secondaryHex: 0xc084fc, trailHex: 0x9333ea, tierScale: 1.2 },
  'Shadow clone': { shader: 'void', primaryHex: 0x4c1d95, secondaryHex: 0xc4b5fd, trailHex: 0x7c3aed, tierScale: 1.15 },
  'Soul drain': { shader: 'void', primaryHex: 0x9333ea, secondaryHex: 0x2dd4bf, trailHex: 0xa855f7, tierScale: 1.15 },
  'Crystal barrier': { shader: 'ice', primaryHex: 0x38bdf8, secondaryHex: 0xe0f2fe, trailHex: 0x7dd3fc, tierScale: 1.2 },
  'Small black hole': { shader: 'void', primaryHex: 0x3b0764, secondaryHex: 0xe879f9, trailHex: 0x9333ea, tierScale: 1.3 },
  'Radiant beam': { shader: 'solar', primaryHex: 0xfde047, secondaryHex: 0xffffff, trailHex: 0xfbbf24, tierScale: 1.25 },
  'Gate of blades': { shader: 'blade', primaryHex: 0xf59e0b, secondaryHex: 0xfef08a, trailHex: 0xfbbf24, tierScale: 1.35 },
  'Meteor shower': { shader: 'fire', primaryHex: 0xea580c, secondaryHex: 0xfef08a, trailHex: 0xf97316, tierScale: 1.35 },
  'Chain lightning': { shader: 'lightning', primaryHex: 0x60a5fa, secondaryHex: 0xfef08a, trailHex: 0x38bdf8, tierScale: 1.3 },
  'Tsunami wave': { shader: 'water', primaryHex: 0x0284c7, secondaryHex: 0xe0f2fe, trailHex: 0x38bdf8, tierScale: 1.4 },
  'Supernova': { shader: 'solar', primaryHex: 0xf97316, secondaryHex: 0xffffff, trailHex: 0xfde047, tierScale: 1.45 },
  'Abyssal chains': { shader: 'void', primaryHex: 0x7e22ce, secondaryHex: 0xe879f9, trailHex: 0xa855f7, tierScale: 1.3 },
  'Time dilation': { shader: 'arcane', primaryHex: 0xa855f7, secondaryHex: 0xfde047, trailHex: 0xc084fc, tierScale: 1.35 },
  'Gravity slam': { shader: 'void', primaryHex: 0x6d28d9, secondaryHex: 0xd8b4fe, trailHex: 0x9333ea, tierScale: 1.35 },
  'Arcane siphon': { shader: 'arcane', primaryHex: 0xc084fc, secondaryHex: 0xfde047, trailHex: 0xa855f7, tierScale: 1.25 },
  'Echo casting': { shader: 'arcane', primaryHex: 0x818cf8, secondaryHex: 0xfef08a, trailHex: 0x6366f1, tierScale: 1.25 },
  'Void cataclysm': { shader: 'void', primaryHex: 0x581c87, secondaryHex: 0xf43f5e, trailHex: 0x9333ea, tierScale: 1.5 },
  'Magma Proximity Mines': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfde047, trailHex: 0xea580c, tierScale: 1.2 },
  'Dimensional Swap': { shader: 'arcane', primaryHex: 0xc084fc, secondaryHex: 0xfde047, trailHex: 0x9333ea, tierScale: 1.25 },
  'Returning Void Chakram': { shader: 'blade', primaryHex: 0x2dd4bf, secondaryHex: 0xc084fc, trailHex: 0x7c3aed, tierScale: 1.25 },

  // 21 Forbidden 5-slot spells (matching COMBO_RECIPES names + aliases)
  'Inferno Drive': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfef08a, trailHex: 0xff5a1f, tierScale: 1.55 },
  'Leviathan Abyss': { shader: 'water', primaryHex: 0x0284c7, secondaryHex: 0x99f6e4, trailHex: 0x38bdf8, tierScale: 1.6 },
  'Tectonic Titan': { shader: 'earth', primaryHex: 0xd97706, secondaryHex: 0xfef08a, trailHex: 0xb45309, tierScale: 1.55 },
  'Tempest Oblivion': { shader: 'wind', primaryHex: 0x06b6d4, secondaryHex: 0xe0f2fe, trailHex: 0x67e8f9, tierScale: 1.55 },
  'Seraphic Judgment': { shader: 'solar', primaryHex: 0xfef08a, secondaryHex: 0xffffff, trailHex: 0xfbbf24, tierScale: 1.6 },
  'Eclipse Requiem': { shader: 'void', primaryHex: 0x7c3aed, secondaryHex: 0xf43f5e, trailHex: 0xa855f7, tierScale: 1.6 },
  'Primordial Rift': { shader: 'arcane', primaryHex: 0xec4899, secondaryHex: 0x38bdf8, trailHex: 0xc084fc, tierScale: 1.6 },
  'Astral Convergence': { shader: 'arcane', primaryHex: 0x38bdf8, secondaryHex: 0xfde047, trailHex: 0xa855f7, tierScale: 1.6 },
  'Glacial Prison': { shader: 'ice', primaryHex: 0x38bdf8, secondaryHex: 0xe0f2fe, trailHex: 0x7dd3fc, tierScale: 1.5 },
  'Tempest Judgement': { shader: 'lightning', primaryHex: 0x38bdf8, secondaryHex: 0xfef08a, trailHex: 0x7dd3fc, tierScale: 1.55 },
  'Tectonic Rupture': { shader: 'earth', primaryHex: 0xd97706, secondaryHex: 0xfef08a, trailHex: 0xb45309, tierScale: 1.55 },
  'Solar Extinction': { shader: 'solar', primaryHex: 0xfde047, secondaryHex: 0xffffff, trailHex: 0xfbbf24, tierScale: 1.6 },
  'Abyssal Eclipse': { shader: 'void', primaryHex: 0x7e22ce, secondaryHex: 0xf43f5e, trailHex: 0xa855f7, tierScale: 1.6 },
  'Plasma Spear': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfef08a, trailHex: 0xfbbf24, tierScale: 1.5 },
  'Leviathan Wave': { shader: 'water', primaryHex: 0x0284c7, secondaryHex: 0x99f6e4, trailHex: 0x38bdf8, tierScale: 1.6 },
  'Celestial Singularity': { shader: 'arcane', primaryHex: 0xa855f7, secondaryHex: 0xfde047, trailHex: 0xc084fc, tierScale: 1.6 },
  'World Tree Awakening': { shader: 'nature', primaryHex: 0x16a34a, secondaryHex: 0xbef264, trailHex: 0x4ade80, tierScale: 1.55 },
  'Primordial Storm': { shader: 'lightning', primaryHex: 0x818cf8, secondaryHex: 0xfde047, trailHex: 0x38bdf8, tierScale: 1.55 },
  'Crimson Hellfire Meteor': { shader: 'fire', primaryHex: 0xdc2626, secondaryHex: 0xfde047, trailHex: 0xff4500, tierScale: 1.65 },
  'Frozen Void Prison': { shader: 'ice', primaryHex: 0x6366f1, secondaryHex: 0xe0e7ff, trailHex: 0x818cf8, tierScale: 1.55 },
  'Thunderstorm Monolith': { shader: 'lightning', primaryHex: 0xfacc15, secondaryHex: 0x6366f1, trailHex: 0xfde047, tierScale: 1.55 },
  'Solar Cataclysm': { shader: 'solar', primaryHex: 0xfbbf24, secondaryHex: 0xf97316, trailHex: 0xfde047, tierScale: 1.6 },
  'Maelstrom Calamity': { shader: 'water', primaryHex: 0x14b8a6, secondaryHex: 0x99f6e4, trailHex: 0x2dd4bf, tierScale: 1.55 },
  'Abyssal Gatekeeper': { shader: 'void', primaryHex: 0x9333ea, secondaryHex: 0xf43f5e, trailHex: 0xc084fc, tierScale: 1.6 },
  'Chrono Collapse': { shader: 'arcane', primaryHex: 0xc084fc, secondaryHex: 0xfde047, trailHex: 0xa855f7, tierScale: 1.6 },
  'Magma Colossus': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfde047, trailHex: 0xea580c, tierScale: 1.6 },
  'Frostfang Cataclysm': { shader: 'ice', primaryHex: 0x7dd3fc, secondaryHex: 0xe0f2fe, trailHex: 0x38bdf8, tierScale: 1.55 },
  'Judgment of the Thousand Swords': { shader: 'blade', primaryHex: 0xfde047, secondaryHex: 0xffffff, trailHex: 0xfbbf24, tierScale: 1.6 },
  'Bloodmoon Oblivion': { shader: 'void', primaryHex: 0xe11d48, secondaryHex: 0xfda4af, trailHex: 0xf43f5e, tierScale: 1.6 },
  'Stormcrown Singularity': { shader: 'lightning', primaryHex: 0x818cf8, secondaryHex: 0xfde047, trailHex: 0xa5b4fc, tierScale: 1.6 },
  'Meteoric': { shader: 'arcane', primaryHex: 0xa855f7, secondaryHex: 0xf5d0fe, trailHex: 0xd946ef, tierScale: 1.65 },
  'Ritual of the Pyre': { shader: 'fire', primaryHex: 0xf97316, secondaryHex: 0xfef08a, trailHex: 0xfb923c, tierScale: 1.5 },
  'Ritual of the Tides': { shader: 'water', primaryHex: 0x0ea5e9, secondaryHex: 0xbae6fd, trailHex: 0x38bdf8, tierScale: 1.5 },
  'Ritual of the Bastion': { shader: 'earth', primaryHex: 0xd97706, secondaryHex: 0xfde68a, trailHex: 0xb45309, tierScale: 1.5 },
  'Ritual of the Gale': { shader: 'wind', primaryHex: 0x38bdf8, secondaryHex: 0xf0f9ff, trailHex: 0x7dd3fc, tierScale: 1.5 },
  'Ritual of Dawn': { shader: 'solar', primaryHex: 0xfde047, secondaryHex: 0xffffff, trailHex: 0xfbbf24, tierScale: 1.55 },
  'Ritual of the Eclipse': { shader: 'void', primaryHex: 0x9333ea, secondaryHex: 0xf43f5e, trailHex: 0xc084fc, tierScale: 1.55 },
};

export function hasExplicitSpellProfile(spellName: string): boolean {
  return Object.prototype.hasOwnProperty.call(SPECIFIC_PROFILES, spellName);
}

export function getSpellVfxProfile(spellName: string): SpellVfxProfile {
  return (
    SPECIFIC_PROFILES[spellName] ?? {
      shader: 'arcane',
      primaryHex: 0xa855f7,
      secondaryHex: 0xfde047,
      trailHex: 0xc084fc,
      tierScale: 1.0,
    }
  );
}

export function getAllSpellVfxProfiles(): Record<string, SpellVfxProfile> {
  const out: Record<string, SpellVfxProfile> = {};
  for (const recipe of COMBO_RECIPES) {
    out[recipe.name] = getSpellVfxProfile(recipe.name);
  }
  return out;
}
