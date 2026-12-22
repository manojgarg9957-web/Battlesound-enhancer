import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFLINE_ARENA_RADIUS,
  OPEN_WORLD_COLLIDERS,
  OPEN_WORLD_FLY_RADIUS,
  OPEN_WORLD_OBELISK_ANGLES,
  OPEN_WORLD_RADIUS,
  OPEN_WORLD_ZONES,
  clampOpenWorldPosition,
  getOpenWorldSpawnPose,
  getOpenWorldZoneName,
  resolveCylinderCollisions,
} from './multiplayerShared';

test('small open world expands well beyond offline limited arena', () => {
  assert.ok(OPEN_WORLD_RADIUS >= 48, `Expected OPEN_WORLD_RADIUS >= 48, got ${OPEN_WORLD_RADIUS}`);
  assert.ok(OPEN_WORLD_FLY_RADIUS > OPEN_WORLD_RADIUS);
  assert.ok(OPEN_WORLD_RADIUS >= OFFLINE_ARENA_RADIUS * 2.5);
  assert.ok(OPEN_WORLD_ZONES.length >= 6);
  assert.equal(OPEN_WORLD_OBELISK_ANGLES.length, 8);
  // Ensure cardinal axes N/S/E/W are open (no obelisk within +/- 10 deg of cardinal)
  for (const ang of OPEN_WORLD_OBELISK_ANGLES) {
    for (const cardinal of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
      const diff = Math.abs(Math.atan2(Math.sin(ang - cardinal), Math.cos(ang - cardinal)));
      assert.ok(diff > 0.25, `Obelisk angle ${ang} too close to cardinal ${cardinal}`);
    }
  }
});

test('1v1 and 2v2 spawn poses are inside open world and clear of all landmark colliders', () => {
  const s1a = getOpenWorldSpawnPose('1v1', 0);
  const s1b = getOpenWorldSpawnPose('1v1', 1);
  assert.ok(Math.hypot(s1a.x - s1b.x, s1a.z - s1b.z) >= 40, '1v1 spawns should span open plaza');

  const poses = [
    s1a,
    s1b,
    getOpenWorldSpawnPose('2v2', 0),
    getOpenWorldSpawnPose('2v2', 1),
    getOpenWorldSpawnPose('2v2', 2),
    getOpenWorldSpawnPose('2v2', 3),
  ];

  for (const p of poses) {
    assert.ok(Math.hypot(p.x, p.z) < OPEN_WORLD_RADIUS - 10);
    assert.equal(getOpenWorldZoneName(p.x, p.z), 'Sun-Dial Plaza');
    for (const col of OPEN_WORLD_COLLIDERS) {
      const dist = Math.hypot(p.x - col.x, p.z - col.z);
      assert.ok(
        dist >= col.radius + 2.0,
        `Spawn (${p.x}, ${p.z}) overlaps collider ${col.id} (${col.x}, ${col.z})`
      );
    }
  }
});

test('clampOpenWorldPosition enforces circular boundary smoothly', () => {
  const inside = clampOpenWorldPosition(30, -30, OPEN_WORLD_RADIUS);
  assert.equal(inside.x, 30);
  assert.equal(inside.z, -30);

  const outside = clampOpenWorldPosition(80, 0, OPEN_WORLD_RADIUS);
  assert.ok(Math.abs(Math.hypot(outside.x, outside.z) - OPEN_WORLD_RADIUS) < 1e-6);
  assert.ok(outside.x > 0);
});

test('resolveCylinderCollisions pushes walking mages out while flying mages pass overhead', () => {
  const ob = OPEN_WORLD_COLLIDERS[0];
  const walked = resolveCylinderCollisions(ob.x + 0.3, 0, ob.z + 0.2, 0.72);
  const walkedDist = Math.hypot(walked.x - ob.x, walked.z - ob.z);
  assert.ok(walkedDist >= ob.radius + 0.72 - 1e-5);

  const flown = resolveCylinderCollisions(ob.x + 0.3, ob.height + 1.5, ob.z + 0.2, 0.72);
  assert.equal(flown.x, ob.x + 0.3);
  assert.equal(flown.z, ob.z + 0.2);
});

test('getOpenWorldZoneName identifies Sun-Dial Plaza, landmarks, and open valley', () => {
  assert.equal(getOpenWorldZoneName(0, 0), 'Sun-Dial Plaza');
  assert.equal(getOpenWorldZoneName(0, -39), 'Whispering Pines');
  assert.equal(getOpenWorldZoneName(-38, -14), 'Sunken Pond');
  assert.equal(getOpenWorldZoneName(37, -12), 'Watchtower Ruins');
  assert.equal(getOpenWorldZoneName(-26, 34), 'Amber Monoliths');
  assert.equal(getOpenWorldZoneName(29, 32), 'Boulder Ridge');
  assert.equal(getOpenWorldZoneName(48, 0), 'Sunlit Valley');
});
