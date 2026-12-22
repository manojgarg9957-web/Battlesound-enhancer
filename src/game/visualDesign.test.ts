import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildPbrMapsFromHeightField,
  createSeededPrng,
  synthesizeSurfaceRgba,
  tileableFbm,
  tileableRidgedFbm,
  tileableValueNoise,
  tileableVoronoi,
  type ElementalSurfaceKind,
} from './proceduralNoise';
import { COMBO_RECIPES } from './types';
import { getAllSpellVfxProfiles, getSpellVfxProfile, hasExplicitSpellProfile } from './spellVfxMeta';
import {
  buildArenaColumnMesh,
  buildBlackHoleModel,
  buildCrystalObeliskMesh,
  buildEnemyMageStaff,
  buildFireDragonModel,
  buildFireTornadoModel,
  buildGraveHandsModel,
  buildInfernoDriveModel,
  buildLeviathanAbyssModel,
  buildMeteoricBeamModel,
  buildRunicSwordModel,
  buildSculptedStaffHead,
  buildSkyLaunchModel,
  buildTectonicTitanModel,
  buildTrainingDummyModel,
  buildTreeRootPrisonModel,
  buildWaveAuraRig,
  createGraveForearmGeo,
  createHelicalRibbonGeo,
  createLeviathanHeadGeo,
  createLeviathanJawGeo,
  createMultiRingImpactWave,
  createSculptedBoulderGeo,
  createSculptedCrystalSpireGeo,
  createSculptedFireGeo,
  createSculptedIceGeo,
  createSculptedMudGeo,
  createSculptedWindCrescentGeo,
  createSerpentSegmentGeo,
  createSkyLaunchPillarGeo,
  createSolarProminenceGeo,
  createTaperedRootGeo,
  createTectonicMonolithGeo,
  createTornadoFunnelGeo,
} from './models';
import {
  createAbyssalWhirlpoolMaterial,
  createBlackHoleAccretionMaterial,
  createBlackHoleEventHorizonMaterial,
  createBlackHoleStreamRibbonMaterial,
  createCracklingBeamFinMaterial,
  createCracklingImpactBurstMaterial,
  createEnergyBeamMaterial,
  createFirePlasmaMaterial,
  createFireTornadoFunnelMaterial,
  createFireTornadoGroundShaderMaterial,
  createFireTornadoRibbonMaterial,
  createFresnelPlasmaMaterial,
  createGraveAbyssGroundMaterial,
  createGraveArmMaterial,
  createGraveSoulRibbonMaterial,
  createHexShieldMaterial,
  createIceCrystalMaterial,
  createLeviathanScaleMaterial,
  createLeviathanWaterSpoutMaterial,
  createLivingRootBarkMaterial,
  createMeteoricBeamCoreMaterial,
  createMeteoricImpactVortexMaterial,
  createMeteoricSheathRibbonMaterial,
  createRootGroundVortexMaterial,
  createRootSapRibbonMaterial,
  createShockRingMaterial,
  createSkyLaunchColumnMaterial,
  createSkyLaunchGroundDiscMaterial,
  createSkyLaunchRibbonMaterial,
  createSolarCoronaMaterial,
  createSolarPhotosphereMaterial,
  createSolarProminenceMaterial,
  createTectonicMagmaVeinMaterial,
  createTectonicRunicArmorMaterial,
  createTectonicShockwaveMaterial,
  createVoidSingularityMaterial,
  createWaterCausticMaterial,
  createWindShearMaterial,
  getRegisteredShaderCount,
  updateAllShaderTimes,
} from './shaders';

function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      list.forEach((m) => mats.add(m));
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

test('proceduralNoise PRNG and noise fields are deterministic, bounded, and seamless', () => {
  const rngA = createSeededPrng(0x123456);
  const rngB = createSeededPrng(0x123456);
  for (let i = 0; i < 20; i++) {
    const a = rngA();
    const b = rngB();
    assert.equal(a, b);
    assert.ok(a >= 0 && a < 1);
  }

  for (let i = 0; i < 16; i++) {
    const u = i / 16;
    const v = ((i * 7) % 16) / 16;
    const val = tileableValueNoise(u, v, 8, 42);
    const fbm = tileableFbm(u, v, 4, 4, 17);
    const ridge = tileableRidgedFbm(u, v, 4, 4, 53);
    const vor = tileableVoronoi(u, v, 6, 313);
    assert.ok(val >= 0 && val <= 1);
    assert.ok(fbm >= 0 && fbm <= 1);
    assert.ok(ridge >= 0 && ridge <= 1);
    assert.ok(vor.f1 >= 0 && vor.f1 <= 1);
    assert.ok(vor.edge >= 0 && vor.edge <= 1);
  }

  // Exact periodic wrapping along u=0 / u=1 and v=0 / v=1 boundaries
  assert.ok(Math.abs(tileableFbm(0, 0.37, 4, 4, 17) - tileableFbm(1, 0.37, 4, 4, 17)) < 1e-6);
  assert.ok(Math.abs(tileableRidgedFbm(0.62, 0, 5, 3, 53) - tileableRidgedFbm(0.62, 1, 5, 3, 53)) < 1e-6);
  assert.ok(Math.abs(tileableVoronoi(0, 0.25, 6, 313).f1 - tileableVoronoi(1, 0.25, 6, 313).f1) < 1e-6);
});

test('PBR heightmap generator produces valid +Z tangent normals and roughness buffers', () => {
  const size = 32;
  const pbr = buildPbrMapsFromHeightField(size, (u, v) => tileableFbm(u, v, 4, 3, 99), 2.5, 0.2, 0.9);
  assert.equal(pbr.height.length, size * size);
  assert.equal(pbr.normalRgba.length, size * size * 4);
  assert.equal(pbr.roughnessRgba.length, size * size * 4);

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    assert.ok(pbr.normalRgba[idx + 2] > 128, 'tangent-space normal Z must point outward');
    assert.equal(pbr.normalRgba[idx + 3], 255);
    assert.equal(pbr.roughnessRgba[idx], pbr.roughnessRgba[idx + 1]);
    assert.equal(pbr.roughnessRgba[idx + 1], pbr.roughnessRgba[idx + 2]);
    assert.equal(pbr.roughnessRgba[idx + 3], 255);
  }
});

test('synthesizeSurfaceRgba supports all 10 elemental and architectural surface kinds', () => {
  const kinds: ElementalSurfaceKind[] = [
    'fire',
    'water',
    'ice',
    'earth',
    'wind',
    'void',
    'magma',
    'crystal',
    'stone',
    'wood',
  ];
  const size = 32;
  for (const kind of kinds) {
    const buf = synthesizeSurfaceRgba(size, kind);
    assert.equal(buf.length, size * size * 4);
    let minLuma = 255;
    let maxLuma = 0;
    for (let i = 0; i < buf.length; i += 4) {
      assert.equal(buf[i + 3], 255);
      const luma = (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
      if (luma < minLuma) minLuma = luma;
      if (luma > maxLuma) maxLuma = luma;
    }
    assert.ok(maxLuma - minLuma > 10, `surface "${kind}" must have visible tonal detail`);
  }
});

test('all 70 COMBO_RECIPES have explicit spell VFX metadata profiles', () => {
  assert.equal(COMBO_RECIPES.length, 70);
  for (const recipe of COMBO_RECIPES) {
    assert.equal(hasExplicitSpellProfile(recipe.name), true, `Missing explicit VFX profile for "${recipe.name}"`);
    const profile = getSpellVfxProfile(recipe.name);
    assert.ok(profile.tierScale >= 1.0 && profile.tierScale <= 2.0);
    assert.ok(profile.primaryHex >= 0 && profile.primaryHex <= 0xffffff);
  }
  const all = getAllSpellVfxProfiles();
  assert.equal(Object.keys(all).length, COMBO_RECIPES.length);
});

test('sculpted geometries and multi-part 3D models produce valid finite vertex buffers', () => {
  const geos = [
    createSculptedFireGeo(),
    createSculptedIceGeo(),
    createSculptedBoulderGeo(),
    createSculptedMudGeo(),
    createSculptedWindCrescentGeo(),
    createSculptedCrystalSpireGeo(),
  ];

  for (const geo of geos) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    assert.ok(pos && pos.count > 12, 'geometry should have non-trivial vertex count');
    assert.ok(norm && norm.count === pos.count, 'geometry should have matching vertex normals');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
    }
    geo.dispose();
  }

  const baseline = getRegisteredShaderCount();

  const dragon = buildFireDragonModel({ scale: 1.15, withLight: true });
  assert.equal(dragon.tailSegs.length, 5);
  assert.ok(dragon.group.children.length >= 3);
  disposeObjectTree(dragon.group);

  const sword = buildRunicSwordModel({ bladeHex: 0xfde047 });
  assert.ok(sword.children.length >= 6);
  disposeObjectTree(sword);

  for (let s = 0; s < 4; s++) {
    const staff = buildSculptedStaffHead(s);
    assert.ok(staff.group.children.length >= 5);
    staff.animate(0.016, 1.0);
    disposeObjectTree(staff.group);
  }

  const enemyStaff = buildEnemyMageStaff(0xa855f7, true);
  assert.ok(enemyStaff.group.children.length >= 4);
  disposeObjectTree(enemyStaff.group);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b7280 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd9b04e });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8 });

  const dummy = buildTrainingDummyModel(stoneMat);
  const col = buildArenaColumnMesh(stoneMat, trimMat, crystalMat);
  const obelisk = buildCrystalObeliskMesh(stoneMat, crystalMat, trimMat);
  const waveAura = buildWaveAuraRig(0xef4444, true);
  const impactWave = createMultiRingImpactWave(0x38bdf8, 2.2);

  assert.ok(dummy.children.length >= 8);
  assert.ok(col.children.length >= 5);
  assert.ok(obelisk.group.children.length >= 4);
  assert.equal(waveAura.nodes.length, 6);
  assert.ok(impactWave.children.length >= 1);

  disposeObjectTree(dummy);
  disposeObjectTree(col);
  disposeObjectTree(obelisk.group);
  disposeObjectTree(waveAura.group);
  disposeObjectTree(impactWave);

  assert.equal(getRegisteredShaderCount(), baseline, 'all model shaders should unregister on dispose');
});

test('all 11 shader factories register, animate uTime, and unregister cleanly on dispose', () => {
  const baseline = getRegisteredShaderCount();
  const mats: THREE.ShaderMaterial[] = [
    createFresnelPlasmaMaterial(0xffffff, 0x38bdf8, 0.9, 1.5),
    createFirePlasmaMaterial(0xfef08a, 0xf97316, 0.95),
    createWaterCausticMaterial(0x0284c7, 0xe0f2fe, 0.88),
    createIceCrystalMaterial(0x38bdf8, 0xffffff, 0.85),
    createWindShearMaterial(0xffffff, 0x7dd3fc, 0.82),
    createVoidSingularityMaterial(0x05020a, 0xa855f7, 0.96),
    createHexShieldMaterial(0x38bdf8, 0x7dd3fc, 0.45),
    createEnergyBeamMaterial(0xffffff, 0xfacc15, 0.9),
    createShockRingMaterial(0xff6b00, 0.84),
    createCracklingBeamFinMaterial(0xffffff, 0xf0abfc, 0x9333ea, 0.96),
    createCracklingImpactBurstMaterial(0xffffff, 0xf0abfc, 0x9333ea, 0.98),
  ];

  assert.equal(getRegisteredShaderCount(), baseline + mats.length);
  updateAllShaderTimes(3.25);
  for (const m of mats) {
    assert.equal(m.uniforms.uTime.value, 3.25);
    assert.ok(m.vertexShader.length > 40);
    assert.ok(m.fragmentShader.length > 40);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);
});

test('recreated Fire Tornado geometries, shaders, themes, and composite rig animate and dispose cleanly', () => {
  const geos = [createTornadoFunnelGeo(), createHelicalRibbonGeo()];
  for (const geo of geos) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    assert.ok(pos && pos.count > 20);
    assert.ok(norm && norm.count === pos.count);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
    }
    geo.dispose();
  }

  const baseline = getRegisteredShaderCount();

  const tornadoShaders = [
    createFireTornadoFunnelMaterial(),
    createFireTornadoRibbonMaterial(),
    createFireTornadoGroundShaderMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + tornadoShaders.length);
  updateAllShaderTimes(1.75);
  for (const m of tornadoShaders) {
    assert.equal(m.uniforms.uTime.value, 1.75);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const rig = buildFireTornadoModel();
  assert.equal(rig.ribbons.length, 4);
  assert.equal(rig.windRings.length, 3);
  assert.equal(rig.debris.length, 10);
  assert.ok(rig.smokeCrown && rig.groundDecal && rig.groundShaderDisc);
  for (const theme of ['base', 'water', 'light', 'fire', 'void'] as const) {
    rig.setTheme(theme);
    rig.animate(0.016, 0.5, 0.9, theme === 'light' ? 2.2 : 1.0);
  }
  rig.dispose();

  const previewRig = buildFireTornadoModel({ preview: true });
  assert.equal(previewRig.ribbons.length, 2);
  assert.equal(previewRig.windRings.length, 1);
  assert.equal(previewRig.debris.length, 0);
  assert.equal(previewRig.smokeCrown, null);
  previewRig.animate(0.016, 0.25, 1.0, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Fire Tornado shaders must unregister on dispose');
});

test('recreated Sky Launch geometry, shaders, and composite rig animate and dispose cleanly', () => {
  const pillarGeo = createSkyLaunchPillarGeo();
  const pos = pillarGeo.attributes.position;
  const norm = pillarGeo.attributes.normal;
  assert.ok(pos && pos.count > 20);
  assert.ok(norm && norm.count === pos.count);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
  }
  pillarGeo.dispose();

  const baseline = getRegisteredShaderCount();

  const skyShaders = [
    createSkyLaunchColumnMaterial(),
    createSkyLaunchRibbonMaterial(),
    createSkyLaunchGroundDiscMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + skyShaders.length);
  updateAllShaderTimes(2.5);
  for (const m of skyShaders) {
    assert.equal(m.uniforms.uTime.value, 2.5);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const rig = buildSkyLaunchModel();
  assert.equal(rig.ribbons.length, 4);
  assert.equal(rig.liftRings.length, 4);
  assert.equal(rig.wingFins.length, 6);
  assert.ok(rig.crownRing && rig.groundDecal && rig.groundDisc);
  rig.animate(0.016, 0.45, 0.92, 1.15);
  rig.dispose();

  const previewRig = buildSkyLaunchModel({ preview: true });
  assert.equal(previewRig.ribbons.length, 2);
  assert.equal(previewRig.liftRings.length, 2);
  assert.equal(previewRig.wingFins.length, 3);
  assert.equal(previewRig.crownRing, null);
  previewRig.animate(0.016, 0.25, 1.0, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Sky Launch shaders must unregister on dispose');
});

test('recreated Tree root attack geometry, shaders, and composite rig animate and dispose cleanly', () => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.4, 1.2, 0.3),
    new THREE.Vector3(-0.3, 2.5, 0.1),
    new THREE.Vector3(-1.1, 3.6, -0.2),
  ]);
  const rootGeo = createTaperedRootGeo(curve, 18, 0.24, 0.03, 8, 0.15, 3);
  const pos = rootGeo.attributes.position;
  const norm = rootGeo.attributes.normal;
  const uv = rootGeo.attributes.uv;
  assert.ok(pos && pos.count > 30);
  assert.ok(norm && norm.count === pos.count);
  assert.ok(uv && uv.count === pos.count);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
    assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
  }
  rootGeo.dispose();

  const baseline = getRegisteredShaderCount();
  const rootShaders = [
    createLivingRootBarkMaterial(),
    createRootGroundVortexMaterial(),
    createRootSapRibbonMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + rootShaders.length);
  updateAllShaderTimes(4.1);
  for (const m of rootShaders) {
    assert.equal(m.uniforms.uTime.value, 4.1);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const rig = buildTreeRootPrisonModel();
  assert.equal(rig.primaryRoots.length, 8);
  assert.equal(rig.vines.length, 6);
  assert.equal(rig.mounds.length, 8);
  assert.equal(rig.ribbons.length, 3);
  assert.ok(rig.groundSeal && rig.groundVortex);
  rig.animate(0.016, 0.35, 0.6, 1.0, 0.0);
  rig.animate(0.016, 0.95, 1.0, 1.0, 1.0);
  rig.animate(0.016, 3.4, 1.0, 0.4, 1.0);
  rig.dispose();

  const previewRig = buildTreeRootPrisonModel({ preview: true });
  assert.equal(previewRig.primaryRoots.length, 5);
  assert.equal(previewRig.vines.length, 3);
  assert.equal(previewRig.mounds.length, 0);
  assert.equal(previewRig.ribbons.length, 2);
  assert.equal(previewRig.groundSeal, null);
  assert.equal(previewRig.groundVortex, null);
  previewRig.animate(0.016, 0.25, 1.0, 1.0, 0.45);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Tree root shaders must unregister on dispose');
});

test('recreated Grave hands geometry, shaders, and composite rig animate and dispose cleanly', () => {
  const armGeo = createGraveForearmGeo(1.9, 0.26, 0.145, 12);
  const pos = armGeo.attributes.position;
  const norm = armGeo.attributes.normal;
  const uv = armGeo.attributes.uv;
  assert.ok(pos && pos.count > 20);
  assert.ok(norm && norm.count === pos.count);
  assert.ok(uv && uv.count === pos.count);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
    assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
  }
  armGeo.dispose();

  const baseline = getRegisteredShaderCount();
  const graveShaders = [
    createGraveArmMaterial(),
    createGraveAbyssGroundMaterial(),
    createGraveSoulRibbonMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + graveShaders.length);
  updateAllShaderTimes(5.25);
  for (const m of graveShaders) {
    assert.equal(m.uniforms.uTime.value, 5.25);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const rig = buildGraveHandsModel();
  assert.equal(rig.hands.length, 5);
  assert.deepEqual(
    rig.hands.map((h) => h.targetPart),
    ['ankleL', 'kneeR', 'waist', 'shoulderL', 'head']
  );
  const wristHeights = rig.hands.map((h) => h.wrist.position.y);
  for (let i = 1; i < wristHeights.length; i++) {
    assert.ok(wristHeights[i] > wristHeights[i - 1], 'each hand should target progressively higher body parts');
  }
  assert.equal(rig.hands[0].fingers.length, 5);
  assert.equal(rig.tombstones.length, 6);
  assert.equal(rig.ribbons.length, 3);
  assert.ok(rig.graveSeal && rig.graveVortex);
  rig.animate(0.016, 0.3, 0.8, 0.2, 0.0, 1.0);
  rig.animate(0.016, 1.1, 1.0, 1.0, 1.0, 1.0);
  rig.animate(0.016, 3.6, 0.4, 1.0, 1.0, 0.35);
  rig.dispose();

  const previewRig = buildGraveHandsModel({ preview: true });
  assert.equal(previewRig.hands.length, 1);
  assert.equal(previewRig.hands[0].targetPart, 'preview');
  assert.equal(previewRig.tombstones.length, 0);
  assert.equal(previewRig.ribbons.length, 1);
  assert.equal(previewRig.graveSeal, null);
  assert.equal(previewRig.graveVortex, null);
  previewRig.animate(0.016, 0.25, 1.0, 0.0, 0.5, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Grave hands shaders must unregister on dispose');
});

test('Small black hole shaders and composite 3D rig build, infuse across themes, animate, and dispose cleanly', () => {
  const baseline = getRegisteredShaderCount();

  const bhMats = [
    createBlackHoleEventHorizonMaterial(),
    createBlackHoleAccretionMaterial(),
    createBlackHoleStreamRibbonMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + 3);
  updateAllShaderTimes(2.5);
  for (const m of bhMats) {
    assert.equal(m.uniforms.uTime.value, 2.5);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const rig = buildBlackHoleModel({ radius: 1.0 });
  assert.equal(rig.theme, 'base');
  assert.equal(rig.photonRings.length, 2);
  assert.equal(rig.infallRibbons.length, 4);
  assert.equal(rig.polarJets.length, 2);
  assert.equal(rig.debrisShards.length, 6);
  for (const geom of [
    rig.coreSphere.geometry,
    rig.lensingShell.geometry,
    rig.accretionDisk.geometry,
    rig.einsteinHalo.geometry,
    ...rig.infallRibbons.map((r) => r.geometry),
    ...rig.debrisShards.map((d) => d.geometry),
  ]) {
    const pos = geom.attributes.position;
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }

  for (const theme of ['fire', 'water', 'light', 'earth', 'base'] as const) {
    rig.setTheme(theme);
    assert.equal(rig.theme, theme);
    rig.animate(0.016, 1.2, 1.1, 1.25);
    assert.ok(Math.abs(rig.group.scale.x - 1.1) < 1e-4);
  }
  rig.dispose();

  const previewRig = buildBlackHoleModel({ radius: 0.56, preview: true });
  assert.equal(previewRig.photonRings.length, 2);
  assert.equal(previewRig.infallRibbons.length, 2);
  assert.equal(previewRig.polarJets.length, 0);
  assert.equal(previewRig.debrisShards.length, 0);
  assert.equal(previewRig.halo, null);
  previewRig.animate(0.016, 0.5, 1.0, 1.15);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Small black hole shaders must unregister on dispose');
});

test('Meteoric beam shaders and composite 3D rig build, animate, and dispose cleanly', () => {
  const baseline = getRegisteredShaderCount();

  const mbMats = [
    createMeteoricBeamCoreMaterial(),
    createMeteoricSheathRibbonMaterial(),
    createMeteoricImpactVortexMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + 3);
  updateAllShaderTimes(3.75);
  for (const m of mbMats) {
    assert.equal(m.uniforms.uTime.value, 3.75);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const rig = buildMeteoricBeamModel({ radiusScale: 1.0 });
  assert.equal(rig.helixRibbons.length, 3);
  assert.equal(rig.shockRings.length, 5);
  assert.equal(rig.shards.length, 8);
  assert.equal(rig.impactRings.length, 2);
  for (const geom of [
    rig.innerCore.geometry,
    rig.midPlasma.geometry,
    rig.outerSheath.geometry,
    rig.muzzleSphere.geometry,
    rig.impactCore.geometry,
    rig.impactBurst.geometry,
    ...rig.helixRibbons.map((r) => r.geometry),
    ...rig.shards.map((s) => s.geometry),
  ]) {
    const pos = geom.attributes.position;
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }

  const fromPos = new THREE.Vector3(0, 1.8, 0);
  const endPos = new THREE.Vector3(0, 1.8, -32);
  const camPos = new THREE.Vector3(0, 2.5, 6);
  rig.update(0.016, 0.5, fromPos, endPos, camPos, 1.0, 1.06);
  assert.ok(Math.abs(rig.innerCore.scale.z - 32) < 1e-3);
  assert.ok(rig.impactGrp.position.distanceTo(endPos) < 1e-4);
  rig.dispose();

  const previewRig = buildMeteoricBeamModel({ radiusScale: 0.22, preview: true });
  assert.equal(previewRig.helixRibbons.length, 2);
  assert.equal(previewRig.shockRings.length, 2);
  assert.equal(previewRig.shards.length, 0);
  assert.equal(previewRig.impactRings.length, 0);
  previewRig.update(0.016, 0.4, new THREE.Vector3(0, 0, -0.35), new THREE.Vector3(0, 0, 1.2), null, 1.0, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Meteoric beam shaders must unregister on dispose');
});

test('Leviathan Abyss shaders, sculpted geometries, and 3D rig build, animate across phases, and dispose cleanly', () => {
  const baseline = getRegisteredShaderCount();

  const lvMats = [
    createLeviathanScaleMaterial(),
    createAbyssalWhirlpoolMaterial(),
    createLeviathanWaterSpoutMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + 3);
  updateAllShaderTimes(4.25);
  for (const m of lvMats) {
    assert.equal(m.uniforms.uTime.value, 4.25);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const standaloneGeos = [
    createSerpentSegmentGeo(),
    createLeviathanHeadGeo(),
    createLeviathanJawGeo(),
  ];
  for (const geom of standaloneGeos) {
    const pos = geom.attributes.position;
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
    geom.dispose();
  }

  const rig = buildLeviathanAbyssModel({ radius: 6.2 });
  assert.equal(rig.bodySegments.length, 14);
  assert.equal(rig.dorsalFins.length, 7);
  assert.equal(rig.pectoralFins.length, 4);
  assert.equal(rig.trenchShards.length, 8);
  assert.equal(rig.foamRibbons.length, 3);
  assert.equal(rig.crestRings.length, 3);

  const rigGeos = [
    rig.whirlpoolDisc.geometry,
    rig.headMesh.geometry,
    rig.jawMesh.geometry,
    rig.tailFluke.geometry,
    rig.outerSpout.geometry,
    rig.innerSpout.geometry,
    ...rig.bodySegments.map((s) => s.geometry),
    ...rig.dorsalFins.map((f) => f.geometry),
    ...rig.pectoralFins.map((f) => f.geometry),
    ...rig.trenchShards.map((s) => s.geometry),
    ...rig.foamRibbons.map((r) => r.geometry),
    ...rig.crestRings.map((c) => c.geometry),
  ];
  for (const geom of rigGeos) {
    const pos = geom.attributes.position;
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }

  const headPos = new THREE.Vector3();
  rig.animate(0.016, 0.4, 'coil', 0.5, 1.0, 0.3, 0.0);
  assert.equal(rig.outerSpout.visible, false);
  rig.getHeadLocalPos(headPos);
  assert.ok(Number.isFinite(headPos.x) && Number.isFinite(headPos.y) && Number.isFinite(headPos.z));

  rig.animate(0.016, 1.25, 'dive', 0.6, 1.0, 0.5, 0.1);
  rig.animate(0.016, 1.75, 'breach', 0.65, 1.0, 0.85, 0.9);
  assert.equal(rig.outerSpout.visible, true);
  assert.equal(rig.innerSpout.visible, true);
  rig.getHeadLocalPos(headPos);
  assert.ok(headPos.y > 4.0, 'Leviathan head should breach high skyward during breach phase');

  rig.animate(0.016, 2.35, 'slam', 0.7, 0.8, 0.4, 0.3);
  rig.dispose();

  const previewRig = buildLeviathanAbyssModel({ radius: 0.62, preview: true });
  assert.equal(previewRig.bodySegments.length, 10);
  assert.equal(previewRig.trenchShards.length, 0);
  assert.equal(previewRig.halo, null);
  previewRig.animate(0.016, 0.8, 'preview', 0.5, 1.0, 0.25, 0.2);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Leviathan Abyss shaders must unregister on dispose');
});

test('Inferno Drive solar shaders, prominence geometry, full rig phases, preview rig, and disposal', () => {
  const baseline = getRegisteredShaderCount();
  const solarMats = [
    createSolarPhotosphereMaterial(),
    createSolarCoronaMaterial(),
    createSolarProminenceMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + solarMats.length);
  updateAllShaderTimes(3.75);
  for (const m of solarMats) {
    assert.equal(m.uniforms.uTime.value, 3.75);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const promGeo = createSolarProminenceGeo();
  const promPos = promGeo.attributes.position;
  assert.ok(promPos && promPos.count > 0);
  for (let i = 0; i < promPos.count; i++) {
    assert.ok(Number.isFinite(promPos.getX(i)) && Number.isFinite(promPos.getY(i)) && Number.isFinite(promPos.getZ(i)));
  }
  promGeo.dispose();

  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 128, 0, 255]), 1, 1, THREE.RGBAFormat);
  dummyTex.needsUpdate = true;

  const noTexRig = buildInfernoDriveModel({ radius: 1.3 });
  assert.equal(noTexRig.craterDisc, null);
  noTexRig.dispose();

  const rig = buildInfernoDriveModel({ radius: 1.3, craterTex: dummyTex });
  assert.equal(rig.prominences.length, 4);
  assert.equal(rig.ringSpikes.length, 8);
  assert.equal(rig.wakeRibbons.length, 3);
  assert.equal(rig.novaRings.length, 2);
  assert.ok(rig.novaDome !== null);
  assert.ok(rig.craterDisc !== null);

  rig.setFlightDirection(new THREE.Vector3(0, -0.1, -1));
  rig.animate(0.016, 0.35, 'forge', 0.56, 1.0);
  assert.equal(rig.wakeCone.visible, false);
  assert.equal(rig.novaDome!.visible, false);
  assert.equal(rig.craterDisc!.visible, false);

  rig.animate(0.016, 0.85, 'drive', 0.6, 1.0);
  assert.equal(rig.wakeCone.visible, true);
  assert.equal(rig.novaDome!.visible, false);

  rig.animate(0.016, 0.45, 'detonate', 0.31, 0.9);
  assert.equal(rig.novaDome!.visible, true);
  assert.equal(rig.craterDisc!.visible, true);
  rig.dispose();
  dummyTex.dispose();

  const previewRig = buildInfernoDriveModel({ radius: 0.36, preview: true });
  assert.equal(previewRig.prominences.length, 3);
  assert.equal(previewRig.novaDome, null);
  assert.equal(previewRig.craterDisc, null);
  previewRig.animate(0.016, 1.2, 'preview', 1.2, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Inferno Drive shaders must unregister on dispose');
});

test('Tectonic Titan shaders, monolith geometry, gauntlet rig phases, preview rig, and disposal', () => {
  const baseline = getRegisteredShaderCount();
  const ttMats = [
    createTectonicMagmaVeinMaterial(),
    createTectonicShockwaveMaterial(),
    createTectonicRunicArmorMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + ttMats.length);
  updateAllShaderTimes(5.25);
  for (const m of ttMats) {
    assert.equal(m.uniforms.uTime.value, 5.25);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const monoGeo = createTectonicMonolithGeo();
  const monoPos = monoGeo.attributes.position;
  assert.ok(monoPos && monoPos.count > 0);
  for (let i = 0; i < monoPos.count; i++) {
    assert.ok(Number.isFinite(monoPos.getX(i)) && Number.isFinite(monoPos.getY(i)) && Number.isFinite(monoPos.getZ(i)));
  }
  monoGeo.dispose();

  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 160, 40, 255]), 1, 1, THREE.RGBAFormat);
  dummyTex.needsUpdate = true;

  const rig = buildTectonicTitanModel({ radius: 5.6, faultTex: dummyTex });
  assert.equal(rig.monoliths.length, 6);
  assert.equal(rig.gauntlets.length, 2);
  assert.equal(rig.gauntlets[0].fingers.length, 4);
  assert.equal(rig.gauntlets[1].fingers.length, 4);
  assert.equal(rig.debrisChunks.length, 8);
  assert.equal(rig.shockRings.length, 2);
  assert.ok(rig.faultDisc !== null);
  assert.ok(rig.impactCore !== null);

  rig.animate(0.016, 0.25, 'rupture', 0.6, 1.0);
  assert.equal(rig.impactCore!.visible, false);

  rig.animate(0.016, 0.72, 'emerge', 0.65, 1.0);
  const openX = Math.abs(rig.gauntlets[0].pivot.position.x);

  rig.animate(0.016, 1.15, 'crush', 0.9, 1.0);
  const crushX = Math.abs(rig.gauntlets[0].pivot.position.x);
  assert.ok(crushX < openX * 0.5, 'Titan gauntlets must clap violently inward during crush phase');
  assert.equal(rig.impactCore!.visible, true);

  rig.animate(0.016, 1.85, 'shatter', 0.5, 0.8);
  rig.dispose();
  dummyTex.dispose();

  const previewRig = buildTectonicTitanModel({ radius: 0.62, preview: true });
  assert.equal(previewRig.monoliths.length, 4);
  assert.equal(previewRig.faultDisc, null);
  assert.equal(previewRig.impactCore, null);
  previewRig.animate(0.016, 1.1, 'preview', 1.1, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Tectonic Titan shaders must unregister on dispose');
});

test('Tectonic Titan shaders, monolith geometry, gauntlet rig phases, preview rig, and disposal', () => {
  const baseline = getRegisteredShaderCount();
  const ttMats = [
    createTectonicMagmaVeinMaterial(),
    createTectonicShockwaveMaterial(),
    createTectonicRunicArmorMaterial(),
  ];
  assert.equal(getRegisteredShaderCount(), baseline + ttMats.length);
  updateAllShaderTimes(5.25);
  for (const m of ttMats) {
    assert.equal(m.uniforms.uTime.value, 5.25);
    m.dispose();
  }
  assert.equal(getRegisteredShaderCount(), baseline);

  const monoGeo = createTectonicMonolithGeo();
  const monoPos = monoGeo.attributes.position;
  assert.ok(monoPos && monoPos.count > 0);
  for (let i = 0; i < monoPos.count; i++) {
    assert.ok(Number.isFinite(monoPos.getX(i)) && Number.isFinite(monoPos.getY(i)) && Number.isFinite(monoPos.getZ(i)));
  }
  monoGeo.dispose();

  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 160, 40, 255]), 1, 1, THREE.RGBAFormat);
  dummyTex.needsUpdate = true;

  const rig = buildTectonicTitanModel({ radius: 5.6, faultTex: dummyTex });
  assert.equal(rig.monoliths.length, 6);
  assert.equal(rig.gauntlets.length, 2);
  assert.equal(rig.gauntlets[0].fingers.length, 4);
  assert.equal(rig.gauntlets[1].fingers.length, 4);
  assert.equal(rig.debrisChunks.length, 8);
  assert.equal(rig.shockRings.length, 2);
  assert.ok(rig.faultDisc !== null);
  assert.ok(rig.impactCore !== null);

  rig.animate(0.016, 0.25, 'rupture', 0.6, 1.0);
  assert.equal(rig.impactCore!.visible, false);

  rig.animate(0.016, 0.72, 'emerge', 0.65, 1.0);
  const openX = Math.abs(rig.gauntlets[0].pivot.position.x);

  rig.animate(0.016, 1.15, 'crush', 0.9, 1.0);
  const crushX = Math.abs(rig.gauntlets[0].pivot.position.x);
  assert.ok(crushX < openX * 0.5, 'Titan gauntlets must clap violently inward during crush phase');
  assert.equal(rig.impactCore!.visible, true);

  rig.animate(0.016, 1.85, 'shatter', 0.5, 0.8);
  rig.dispose();
  dummyTex.dispose();

  const previewRig = buildTectonicTitanModel({ radius: 0.62, preview: true });
  assert.equal(previewRig.monoliths.length, 4);
  assert.equal(previewRig.faultDisc, null);
  assert.equal(previewRig.impactCore, null);
  previewRig.animate(0.016, 1.1, 'preview', 1.1, 1.0);
  previewRig.dispose();

  assert.equal(getRegisteredShaderCount(), baseline, 'all Tectonic Titan shaders must unregister on dispose');
});




