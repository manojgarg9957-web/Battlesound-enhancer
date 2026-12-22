import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_PHASES,
  WAVE_EVENTS,
  applyWaveShieldDamage,
  getBossPhaseForHp,
  getBossPhaseSpec,
  getWaveComposition,
  getWaveEventForWave,
} from './encounterDesign';
import {
  createEmptyAchievementStats,
  recordBossPhaseStats,
  recordWaveEventClearStats,
  recordModeOutcomeStats,
} from './achievements';
import {
  awardMasteryProgress,
  createEmptyMasteryState,
  getTotalElementXp,
} from './mastery';

describe('Multi-phase Boss design', () => {
  it('transitions cleanly across 3 readable phases by HP ratio', () => {
    assert.equal(getBossPhaseForHp(400, 400), 1);
    assert.equal(getBossPhaseForHp(265, 400), 1);
    assert.equal(getBossPhaseForHp(264, 400), 2);
    assert.equal(getBossPhaseForHp(140, 400), 2);
    assert.equal(getBossPhaseForHp(132, 400), 3);
    assert.equal(getBossPhaseForHp(1, 400), 3);
  });

  it('gives each phase a distinct color, volley count, and escalating cadence', () => {
    assert.notEqual(BOSS_PHASES[1].colorHex, BOSS_PHASES[2].colorHex);
    assert.notEqual(BOSS_PHASES[2].colorHex, BOSS_PHASES[3].colorHex);
    assert.ok(getBossPhaseSpec(1).shotBaseCd > getBossPhaseSpec(2).shotBaseCd);
    assert.ok(getBossPhaseSpec(2).shotBaseCd > getBossPhaseSpec(3).shotBaseCd);
    assert.equal(getBossPhaseSpec(1).hazardEnabled, false);
    assert.equal(getBossPhaseSpec(2).hazardEnabled, true);
    assert.equal(getBossPhaseSpec(3).hazardKind, 'mixed');
  });
});

describe('Wave Arena events, roles, and shields', () => {
  it('rotates special event modifiers every 3rd wave', () => {
    assert.equal(getWaveEventForWave(1), null);
    assert.equal(getWaveEventForWave(2), null);
    const e3 = getWaveEventForWave(3);
    const e6 = getWaveEventForWave(6);
    const e9 = getWaveEventForWave(9);
    const e12 = getWaveEventForWave(12);
    assert.ok(e3 && e6 && e9 && e12);
    assert.equal(e3.id, WAVE_EVENTS[0].id);
    assert.equal(e6.id, WAVE_EVENTS[1].id);
    assert.equal(e9.id, WAVE_EVENTS[2].id);
    assert.equal(e12.id, WAVE_EVENTS[3].id);
    assert.equal(getWaveEventForWave(15)?.id, WAVE_EVENTS[0].id);
  });

  it('introduces shield, dasher, sniper, and champion roles fairly across waves', () => {
    const w1 = getWaveComposition(1);
    assert.equal(w1.length, 2);
    assert.ok(w1.every((e) => e.role === 'caster'));

    const w2 = getWaveComposition(2);
    assert.ok(w2.some((e) => e.role === 'shield'));
    assert.ok(w2.some((e) => e.role === 'dasher'));

    const w3 = getWaveComposition(3);
    assert.ok(w3.some((e) => e.role === 'champion'));

    const w5 = getWaveComposition(5);
    assert.ok(w5.some((e) => e.role === 'sniper'));
    assert.ok(w5.length <= 6);
  });

  it('handles breakable front-ward enemy shields cleanly', () => {
    const absorbed = applyWaveShieldDamage(20, 45);
    assert.equal(absorbed.shieldHpAfter, 25);
    assert.equal(absorbed.shieldBroken, false);
    assert.ok(absorbed.hpDamage > 0 && absorbed.hpDamage < 20);

    const broken = applyWaveShieldDamage(40, 25);
    assert.equal(broken.shieldHpAfter, 0);
    assert.equal(broken.shieldBroken, true);
    assert.ok(broken.hpDamage >= 1);

    const unshielded = applyWaveShieldDamage(30, 0);
    assert.equal(unshielded.shieldHpAfter, 0);
    assert.equal(unshielded.hpDamage, 30);
    assert.equal(unshielded.shieldBroken, false);
  });
});

describe('Boss & Wave progression rewards', () => {
  it('awards bonus mastery XP for boss phases and wave/event clears', () => {
    const start = createEmptyMasteryState();
    const p2 = awardMasteryProgress(start, { type: 'boss_phase', phase: 2 });
    assert.ok(getTotalElementXp(p2.next) > getTotalElementXp(start));

    const normalWave = awardMasteryProgress(start, { type: 'wave_clear', wave: 2, isEvent: false });
    const eventWave = awardMasteryProgress(start, { type: 'wave_clear', wave: 3, isEvent: true });
    assert.ok(getTotalElementXp(eventWave.next) > getTotalElementXp(normalWave.next));
    assert.equal(eventWave.next.bonusPoints, start.bonusPoints + 1);
  });

  it('unlocks new boss phase 3, wave event clear, and wave 10 trophies', () => {
    const base = createEmptyAchievementStats();
    const p3 = recordBossPhaseStats(base, 3);
    assert.ok(p3.unlocked.some((t) => t.id === 'boss_phase_3'));

    const ev = recordWaveEventClearStats(p3.next);
    assert.ok(ev.unlocked.some((t) => t.id === 'wave_event_clear'));

    const w10 = recordModeOutcomeStats(ev.next, { mode: 'wave', win: false, wave: 10 });
    assert.ok(w10.unlocked.some((t) => t.id === 'wave_10'));
  });
});
