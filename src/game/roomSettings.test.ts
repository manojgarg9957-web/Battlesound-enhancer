import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ROOM_SETTINGS,
  computeRoomScaledDamage,
  createDefaultRoomSettings,
  formatRoomSettingsSummary,
  getRoundsToWin,
  isDragonComboKey,
  isForbiddenComboKey,
  isRitualComboKey,
  sanitizeRoomName,
  sanitizeRoomSettings,
} from './multiplayerShared.ts';

test('createDefaultRoomSettings respects isPublic flag and defaults', () => {
  const priv = createDefaultRoomSettings(false);
  const pub = createDefaultRoomSettings(true);

  assert.equal(priv.isPublic, false);
  assert.equal(pub.isPublic, true);
  assert.equal(priv.maxHp, DEFAULT_ROOM_SETTINGS.maxHp);
  assert.equal(priv.damageScale, 1);
  assert.equal(priv.countdownSec, 3);
  assert.equal(priv.rounds, 1);
  assert.equal(priv.allowForbidden, true);
  assert.equal(priv.allowRituals, true);
  assert.equal(priv.allowDragonFlight, true);
});

test('sanitizeRoomName strips unsafe characters and truncates to 24 chars', () => {
  assert.equal(sanitizeRoomName('  <script>Grand   Trial!</script> '), 'scriptGrand Trialscript');
  assert.equal(sanitizeRoomName("Mage's-Arena_01"), "Mage's-Arena_01");
  assert.equal(sanitizeRoomName('A'.repeat(40)).length, 24);
  assert.equal(sanitizeRoomName(null), '');
});

test('sanitizeRoomSettings validates allowed discrete options and falls back safely', () => {
  const valid = sanitizeRoomSettings(
    {
      roomName: 'High Stakes',
      isPublic: true,
      maxHp: 360,
      damageScale: 1.5,
      countdownSec: 8,
      rounds: 5,
      allowForbidden: false,
      allowRituals: false,
      allowDragonFlight: false,
    },
    false
  );

  assert.deepEqual(valid, {
    roomName: 'High Stakes',
    isPublic: true,
    maxHp: 360,
    damageScale: 1.5,
    countdownSec: 8,
    rounds: 5,
    allowForbidden: false,
    allowRituals: false,
    allowDragonFlight: false,
  });

  const invalid = sanitizeRoomSettings(
    {
      roomName: '   ',
      isPublic: 'yes',
      maxHp: 9999,
      damageScale: 10,
      countdownSec: 99,
      rounds: 4,
      allowForbidden: 'nope',
    },
    true
  );

  assert.deepEqual(invalid, {
    roomName: '',
    isPublic: true,
    maxHp: 180,
    damageScale: 1,
    countdownSec: 3,
    rounds: 1,
    allowForbidden: true,
    allowRituals: true,
    allowDragonFlight: true,
  });
});

test('getRoundsToWin computes majority threshold for Best-of-N formats', () => {
  assert.equal(getRoundsToWin(1), 1);
  assert.equal(getRoundsToWin(3), 2);
  assert.equal(getRoundsToWin(5), 3);
  assert.equal(getRoundsToWin(7), 4);
});

test('combo category helpers accurately classify forbidden, ritual, and dragon combos', () => {
  assert.equal(isForbiddenComboKey('fire+fire+fire+fire+fire'), true);
  assert.equal(isForbiddenComboKey('water+earth+wind+light+dark'), true);
  assert.equal(isForbiddenComboKey('fire+fire+fire+fire'), false);

  assert.equal(isRitualComboKey('fire+fire+fire+fire'), true);
  assert.equal(isRitualComboKey('light+light+earth+light'), true);
  assert.equal(isRitualComboKey('light+light+light+light'), false); // Gate of blades is not a ritual

  assert.equal(isDragonComboKey('fire+fire+wind'), true);
  assert.equal(isDragonComboKey('fire+wind'), false);
});

test('computeRoomScaledDamage scales positive damage cleanly and preserves 0 damage', () => {
  assert.equal(computeRoomScaledDamage(0, 1.5), 0);
  assert.equal(computeRoomScaledDamage(35, 1), 35);
  assert.equal(computeRoomScaledDamage(35, 1.5), 53);
  assert.equal(computeRoomScaledDamage(1, 0.75), 1);
  assert.equal(computeRoomScaledDamage(40, 0.75), 30);
});

test('formatRoomSettingsSummary formats standard and multi-round custom rulesets cleanly', () => {
  const std = createDefaultRoomSettings(false);
  assert.equal(formatRoomSettingsSummary(std), '180 HP · 1x Dmg · Private');

  const custom = sanitizeRoomSettings(
    {
      isPublic: true,
      maxHp: 260,
      damageScale: 1.25,
      rounds: 3,
      allowForbidden: false,
      allowRituals: true,
      allowDragonFlight: false,
    },
    false
  );
  assert.equal(formatRoomSettingsSummary(custom), '260 HP · Best of 3 · 1.25x Dmg · Public · No Forbidden, No Dragon');
});
