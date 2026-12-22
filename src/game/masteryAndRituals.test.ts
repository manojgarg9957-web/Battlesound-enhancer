import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MASTERY_ELEMENTS,
  MASTERY_NODES,
  STARTING_MASTERY_POINTS,
  XP_PER_MASTERY_POINT,
  awardMasteryProgress,
  canUnlockMasteryNode,
  computeMasteryBonuses,
  createEmptyMasteryState,
  getElementRankInfo,
  getMasteryNodeInspectInfo,
  getMasteryPointsSummary,
  respecMasteryTree,
  unlockMasteryNode,
} from './mastery';
import {
  RITUAL_SPELL_LIST,
  RITUAL_SPELLS,
  getEffectiveRitualDuration,
  getRitualSpec,
  isInsideRitualCircle,
  isRitualSpellKey,
} from './rituals';
import { COMBO_RECIPES } from './types';
import { COMBO_RULES } from './multiplayerShared';
import { getSpellVfxProfile, hasExplicitSpellProfile } from './spellVfxMeta';

test('MASTERY_NODES defines 24 valid nodes across all 6 elements (4 per element)', () => {
  assert.equal(MASTERY_NODES.length, 24);
  const byId = new Set(MASTERY_NODES.map((n) => n.id));
  assert.equal(byId.size, 24);

  for (const el of MASTERY_ELEMENTS) {
    const nodes = MASTERY_NODES.filter((n) => n.element === el);
    assert.equal(nodes.length, 4, `Expected 4 nodes for ${el}`);
    const core = nodes.filter((n) => n.tier === 1 && n.branch === 'core');
    const branches = nodes.filter((n) => n.tier === 2);
    const apex = nodes.filter((n) => n.tier === 3 && n.branch === 'apex');
    assert.equal(core.length, 1);
    assert.equal(branches.length, 2);
    assert.equal(apex.length, 1);

    for (const node of nodes) {
      for (const req of node.requires) {
        assert.ok(byId.has(req), `Unknown prerequisite ${req}`);
      }
      for (const req of node.requiresAny ?? []) {
        assert.ok(byId.has(req), `Unknown requiresAny prerequisite ${req}`);
      }
    }
  }
});

test('Mastery unlocking enforces prerequisites, point budgets, bonuses, XP, and respec', () => {
  let state = createEmptyMasteryState();
  const initialSummary = getMasteryPointsSummary(state);
  assert.equal(initialSummary.total, STARTING_MASTERY_POINTS);
  assert.equal(initialSummary.spent, 0);
  assert.equal(initialSummary.available, STARTING_MASTERY_POINTS);

  // Cannot unlock Tier 2 or Tier 3 before Tier 1
  assert.equal(canUnlockMasteryNode(state, 'fire_2a').ok, false);
  assert.equal(canUnlockMasteryNode(state, 'fire_3').ok, false);

  // Unlock fire_1 (1 pt) -> fire_2a (1 pt)
  let res = unlockMasteryNode(state, 'fire_1');
  assert.equal(res.ok, true);
  state = res.next;

  // Still cannot unlock fire_3 without a Tier 2 node or enough points
  assert.equal(canUnlockMasteryNode(state, 'fire_3').ok, false);

  res = unlockMasteryNode(state, 'fire_2a');
  assert.equal(res.ok, true);
  state = res.next;

  // Only 1 point left (3 - 1 - 1 = 1), but fire_3 costs 2 points
  assert.equal(getMasteryPointsSummary(state).available, 1);
  assert.equal(canUnlockMasteryNode(state, 'fire_3').ok, false);

  // Award XP and ritual bonus points to afford apex
  const castAward = awardMasteryProgress(state, { type: 'cast', elements: ['fire', 'wind', 'water'] });
  state = castAward.next;
  assert.equal(castAward.pointsGained, 1); // 30 XP == 1 Mastery Point
  assert.equal(getMasteryPointsSummary(state).available, 2);
  assert.equal(canUnlockMasteryNode(state, 'fire_3').ok, true);

  res = unlockMasteryNode(state, 'fire_3');
  assert.equal(res.ok, true);
  state = res.next;

  const bonuses = computeMasteryBonuses(state);
  assert.ok(Math.abs(bonuses.elementDamageMult.fire - 1.27) < 1e-6);
  assert.ok(Math.abs(bonuses.statusDurationMult.fire - 1.35) < 1e-6);
  assert.ok(Math.abs(bonuses.ritualSpeedMult - 1.15) < 1e-6);

  // Rank titles progress with XP
  assert.equal(getElementRankInfo(0).title, 'Initiate');
  assert.equal(getElementRankInfo(XP_PER_MASTERY_POINT + 20).rank, 2);

  // Respec refunds points cleanly
  state = respecMasteryTree(state, 'fire');
  assert.equal(getMasteryPointsSummary(state).spent, 0);
  assert.equal(getMasteryPointsSummary(state).available, 4);
  assert.equal(computeMasteryBonuses(state).elementDamageMult.fire, 1);
});

test('All 6 Ritual Spells register in COMBO_RECIPES, COMBO_RULES, and VFX profiles', () => {
  assert.equal(RITUAL_SPELL_LIST.length, 6);
  const recipeByKey = new Map(COMBO_RECIPES.map((r) => [r.key, r]));

  for (const spec of RITUAL_SPELL_LIST) {
    assert.equal(isRitualSpellKey(spec.comboKey), true);
    assert.deepEqual(getRitualSpec(spec.comboKey), spec);
    assert.ok(RITUAL_SPELLS[spec.comboKey]);

    const recipe = recipeByKey.get(spec.comboKey);
    assert.ok(recipe, `Missing COMBO_RECIPES entry for ${spec.comboKey}`);
    assert.equal(recipe.category, 'Ritual');
    assert.equal(recipe.name, spec.name);

    const rule = COMBO_RULES[spec.comboKey];
    assert.ok(rule, `Missing multiplayer COMBO_RULES entry for ${spec.comboKey}`);
    assert.equal(rule.name, spec.name);

    assert.equal(hasExplicitSpellProfile(spec.name), true, `Missing VFX profile for ${spec.name}`);
    const vfx = getSpellVfxProfile(spec.name);
    assert.ok(vfx.tierScale >= 1.4);
  }
});

test('Ritual effective duration scales with Mastery ritualSpeedMult and circle radius checks are exact', () => {
  const pyre = getRitualSpec('fire+fire+fire+fire')!;
  let state = createEmptyMasteryState();
  const baseBonuses = computeMasteryBonuses(state);
  assert.equal(getEffectiveRitualDuration(pyre, baseBonuses), pyre.channelSec);

  // Unlock all 3 ritual-speed apex nodes by seeding bonus points
  state = {
    ...state,
    unlockedNodes: {
      fire_1: true,
      fire_2a: true,
      fire_3: true,
      wind_1: true,
      wind_2a: true,
      wind_3: true,
      light_1: true,
      light_2a: true,
      light_3: true,
    },
  };
  const maxedBonuses = computeMasteryBonuses(state);
  const fasterDur = getEffectiveRitualDuration(pyre, maxedBonuses);
  assert.ok(fasterDur < pyre.channelSec);
  assert.ok(fasterDur >= 0.85);

  assert.equal(isInsideRitualCircle(0, 0, 0, 0, pyre.circleRadius), true);
  assert.equal(isInsideRitualCircle(pyre.circleRadius, 0, 0, 0, pyre.circleRadius), true);
  assert.equal(isInsideRitualCircle(pyre.circleRadius + 0.5, 0, 0, 0, pyre.circleRadius), false);
});

test('getMasteryNodeInspectInfo reports status, prerequisite label, and unknown nodes cleanly', () => {
  let state = createEmptyMasteryState();
  assert.equal(getMasteryNodeInspectInfo(state, 'nonexistent'), null);

  const tier1 = getMasteryNodeInspectInfo(state, 'fire_1')!;
  assert.equal(tier1.status, 'available');
  assert.equal(tier1.prerequisiteLabel, 'Base Tier (No Prerequisite)');
  assert.equal(tier1.reason, undefined);

  const tier2 = getMasteryNodeInspectInfo(state, 'fire_2a')!;
  assert.equal(tier2.status, 'locked');
  assert.equal(tier2.prerequisiteLabel, 'Kindled Ember');
  assert.equal(tier2.reason, 'Requires Kindled Ember');

  const apex = getMasteryNodeInspectInfo(state, 'fire_3')!;
  assert.equal(apex.status, 'locked');
  assert.equal(apex.prerequisiteLabel, "Cinder Lash or Dragon's Lung");

  state = unlockMasteryNode(state, 'fire_1').next;
  assert.equal(getMasteryNodeInspectInfo(state, 'fire_1')?.status, 'unlocked');
  assert.equal(getMasteryNodeInspectInfo(state, 'fire_2a')?.status, 'available');
});

test('All healing attacks provide halved healing while retaining small positive damage', () => {
  const expectedHealingRules: Record<string, { healAmount: number; baseDmg: number; maxHits: number }> = {
    'dark+water+dark': { healAmount: 1, baseDmg: 3, maxHits: 8 },
    'dark+light+water': { healAmount: 2, baseDmg: 4, maxHits: 5 },
    'light+light+light+light+light': { healAmount: 12, baseDmg: 18, maxHits: 1 },
    'dark+dark+dark+dark+dark': { healAmount: 3, baseDmg: 6, maxHits: 4 },
    'light+fire+wind+water+earth': { healAmount: 2, baseDmg: 5, maxHits: 5 },
    'dark+fire+dark+water+dark': { healAmount: 4, baseDmg: 8, maxHits: 3 },
    'water+water+water+water': { healAmount: 12, baseDmg: 12, maxHits: 1 },
    'light+light+earth+light': { healAmount: 9, baseDmg: 14, maxHits: 1 },
    'dark+dark+dark+dark': { healAmount: 8, baseDmg: 14, maxHits: 1 },
  };

  const healingRules = Object.entries(COMBO_RULES).filter(([, rule]) => (rule.healAmount ?? 0) > 0);
  assert.equal(healingRules.length, Object.keys(expectedHealingRules).length);

  for (const [key, rule] of healingRules) {
    const expected = expectedHealingRules[key];
    assert.ok(expected, `Unexpected healing rule: ${key}`);
    assert.equal(rule.healAmount, expected.healAmount, `Expected halved healAmount for ${rule.name}`);
    assert.equal(rule.baseDmg, expected.baseDmg, `Expected small baseDmg for ${rule.name}`);
    assert.equal(rule.maxHits, expected.maxHits, `Expected maxHits for ${rule.name}`);
    assert.ok(rule.baseDmg > 0 && rule.baseDmg <= 18, `Expected small positive per-hit damage for ${rule.name}`);
    assert.ok(rule.baseDmg * rule.maxHits <= 25, `Expected small total damage for ${rule.name}`);
  }

  const expectedOfflineRituals: Record<string, { heal: number; dmg: number }> = {
    'water+water+water+water': { heal: 13, dmg: 14 },
    'light+light+earth+light': { heal: 10, dmg: 18 },
    'dark+dark+dark+dark': { heal: 9, dmg: 16 },
  };

  for (const [key, exp] of Object.entries(expectedOfflineRituals)) {
    const spec = RITUAL_SPELLS[key];
    assert.ok(spec, `Missing ritual ${key}`);
    assert.equal(spec.heal, exp.heal);
    assert.equal(spec.dmg, exp.dmg);
    assert.ok(spec.dmg > 0 && spec.dmg <= 18);
    assert.ok(spec.summary.includes(`${exp.heal} HP`), `Ritual summary should state ${exp.heal} HP for ${spec.name}`);

    const recipe = COMBO_RECIPES.find((r) => r.key === key);
    assert.ok(recipe?.summary.includes(`${exp.heal} HP`), `Recipe summary should state ${exp.heal} HP for ${spec.name}`);
  }
});

