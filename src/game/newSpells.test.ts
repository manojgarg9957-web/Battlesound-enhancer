import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBO_RECIPES } from './types';
import { COMBO_RULES } from './multiplayerShared';
import { getSpellVfxProfile, hasExplicitSpellProfile } from './spellVfxMeta';
import { MAGIC_CIRCLE_SPECS } from './textures';

const NEW_ATTACK_SPECS = [
  {
    key: 'fire+earth+water',
    name: 'Magma Proximity Mines',
    category: 'Elemental',
    expectedHitKind: 'fire',
    minMaxHits: 3,
  },
  {
    key: 'dark+light+dark',
    name: 'Dimensional Swap',
    category: 'Arcane',
    expectedHitKind: 'light',
    minMaxHits: 1,
  },
  {
    key: 'dark+wind+water',
    name: 'Returning Void Chakram',
    category: 'Arcane',
    expectedHitKind: 'water',
    minMaxHits: 4,
  },
] as const;

test('Magma Proximity Mines, Dimensional Swap, and Returning Void Chakram are registered with unique keys', () => {
  const keys = COMBO_RECIPES.map((r) => r.key);
  assert.equal(new Set(keys).size, keys.length, 'Every recipe key in COMBO_RECIPES must be unique');

  const recipeByKey = new Map(COMBO_RECIPES.map((r) => [r.key, r]));
  for (const spec of NEW_ATTACK_SPECS) {
    const recipe = recipeByKey.get(spec.key);
    assert.ok(recipe, `Missing COMBO_RECIPES entry for ${spec.key}`);
    assert.equal(recipe.name, spec.name);
    assert.equal(recipe.category, spec.category);
    assert.deepEqual(recipe.elements, spec.key.split('+'));
  }
});

test('All 3 new attacks register valid multiplayer rules, VFX profiles, and magic circles', () => {
  for (const spec of NEW_ATTACK_SPECS) {
    const rule = COMBO_RULES[spec.key];
    assert.ok(rule, `Missing COMBO_RULES entry for ${spec.key}`);
    assert.equal(rule.name, spec.name);
    assert.equal(rule.hitKind, spec.expectedHitKind);
    assert.ok(rule.baseDmg > 0);
    assert.ok(rule.maxHits >= spec.minMaxHits);

    assert.equal(hasExplicitSpellProfile(spec.name), true, `Missing VFX profile for ${spec.name}`);
    const vfx = getSpellVfxProfile(spec.name);
    assert.ok(vfx.tierScale >= 1.0);

    const mc = MAGIC_CIRCLE_SPECS[spec.name];
    assert.ok(mc, `Missing MAGIC_CIRCLE_SPECS entry for ${spec.name}`);
    assert.ok(mc.s > 1.0);
  }
});

test('Dimensional Swap documents both enemy swap and teleport anywhere else', () => {
  const recipe = COMBO_RECIPES.find((r) => r.key === 'dark+light+dark');
  assert.ok(recipe);
  assert.match(recipe.summary.toLowerCase(), /swap/);
  assert.match(recipe.summary.toLowerCase(), /teleport/);
});

