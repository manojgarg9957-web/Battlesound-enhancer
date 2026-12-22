import * as THREE from 'three';
import type { WaveEnemyRole } from './encounterDesign';
import {
  bumpGeo,
  createClothTex,
  createLeatherTex,
  createProceduralSurfaceTexture,
  getIrisTexture,
  getMagmaCrackTex,
  getSharedArenaEnvironmentMaps,
  getSharedClothMaps,
  getSharedLeatherMaps,
  getSoftShadowTexture,
  mkTex,
} from './textures';
import {
  createFirePlasmaMaterial,
  createFresnelPlasmaMaterial,
  createHexShieldMaterial,
  createIceCrystalMaterial,
  createWaterCausticMaterial,
} from './shaders';
import {
  buildArenaColumnMesh,
  buildCrystalObeliskMesh,
  buildEnemyMageStaff,
  buildFireDragonModel,
  buildTrainingDummyModel,
  buildWaveAuraRig,
  createSculptedCrystalSpireGeo,
} from './models';
import {
  animateHumanRig,
  buildHumanCharacter,
  type ArticulatedHumanRig,
  type HeadgearStyle,
} from './humanRig';
import {
  OPEN_WORLD_COLLIDERS,
  OPEN_WORLD_OBELISK_ANGLES,
  OPEN_WORLD_RADIUS,
} from './multiplayerShared';

const rnd = Math.random;

export interface WorldRefs {
  scene: THREE.Scene;
  pl: THREE.DirectionalLight;
  sl: THREE.PointLight;
  en: THREE.Group;
  bm: THREE.MeshStandardMaterial;
  practiceDummy: THREE.Group;
  bossHuman: ArticulatedHumanRig;
  bossCrown: THREE.Group;
  bossEyes: THREE.MeshBasicMaterial;
  bossAura: THREE.Sprite;
  bossStaffGlow: THREE.Sprite;
  camGroup: THREE.Group;
  mdl: THREE.Group;
  playerHuman: ArticulatedHumanRig;
  wand: THREE.Group;
  tip: THREE.Mesh;
  tg2: THREE.Sprite;
  ob: THREE.Sprite[];
  shd: THREE.Mesh;
  sg: THREE.Mesh;
  cg: THREE.Group;
  pollen: THREE.Points;
  grassGroup: THREE.Group;
  grassBase: THREE.InstancedMesh;
  gUni: { value: number };
  glowTex: THREE.CanvasTexture;
  cloudT: THREE.CanvasTexture;
  fireTex: THREE.CanvasTexture;
  windTex: THREE.CanvasTexture;
  waterTex: THREE.CanvasTexture;
  earthTex: THREE.CanvasTexture;
  iceTex: THREE.CanvasTexture;
  mudTex: THREE.CanvasTexture;
  mudBubbleTex: THREE.CanvasTexture;
  steamTex: THREE.CanvasTexture;
  smokeTex: THREE.CanvasTexture;
  barkTex: THREE.CanvasTexture;
  stoneTex: THREE.CanvasTexture;
  runeEmissiveTex: THREE.CanvasTexture;
  shTex: THREE.CanvasTexture;
  bhTex: THREE.CanvasTexture;
  flames: [THREE.Sprite, THREE.Sprite, number][];
  banners: THREE.Mesh[];
  // Wizard animation refs
  wlg: THREE.Mesh[];
  wbt: THREE.Mesh[];
  wcf: THREE.Mesh[];
  wla: THREE.Mesh | undefined;
  wlh: THREE.Mesh | undefined;
  cloak2: THREE.Mesh;
  htip: THREE.Group;
  beard: THREE.Mesh | undefined;
  // Staff switcher
  buildStaff: (index: number) => void;
  getStaffState: () => { oy: number; sr: number; anim: ((dt: number) => void) | null; idx: number };
  glowSprite: (col: number, op?: number) => THREE.Sprite;
  mkRoot: (pts: THREE.Vector3[], r: number) => THREE.Mesh;
  // Destructible arena props (rocks, trees, bushes, crates, barrels, hay)
  arenaRocks: ArenaRockData[];
  arenaTrees: ArenaTreeData[];
  arenaSmallProps: ArenaSmallPropData[];
  sliceArenaRock: (rock: ArenaRockData, hitY?: number) => number;
  sliceArenaTree: (tree: ArenaTreeData, hitY?: number) => number;
  sliceArenaSmallProp: (prop: ArenaSmallPropData, hitY?: number) => number;
  resetArenaProps: () => void;
  // Remote wizard rigs (up to 3 for 2v2 multiplayer; slot 0 also aliased below)
  remoteRigs: RemoteWizardRig[];
  createWaveEnemyRig: (accentHex: number, isBoss?: boolean, role?: WaveEnemyRole) => WaveEnemyRig;
  remoteWizard: THREE.Group;
  rwMdl: THREE.Group;
  rTip: THREE.Mesh;
  rTipMat: THREE.MeshStandardMaterial;
  rCharge: THREE.Sprite;
  rShield: THREE.Mesh;
  rDragon: THREE.Group;
  rWingR: THREE.Group;
  rWingL: THREE.Group;
  rHtip: THREE.Group;
  rCloak: THREE.Mesh;
  rBeard: THREE.Mesh | undefined;
  rCoatMat: THREE.MeshStandardMaterial;
  rRobe: THREE.MeshStandardMaterial;
  rRobe2: THREE.MeshStandardMaterial;
  rwLegs: THREE.Mesh[];
  rwBoots: THREE.Mesh[];
  rwCuffs: THREE.Mesh[];
}

export interface RemoteWizardRig {
  root: THREE.Group;
  mdl: THREE.Group;
  human: ArticulatedHumanRig;
  tip: THREE.Mesh;
  tipMat: THREE.MeshStandardMaterial;
  charge: THREE.Sprite;
  shield: THREE.Mesh;
  dragon: THREE.Group;
  wingR: THREE.Group;
  wingL: THREE.Group;
  htip: THREE.Group;
  cloak: THREE.Mesh;
  beard: THREE.Mesh | undefined;
  coatMat: THREE.MeshStandardMaterial;
  robeMat: THREE.MeshStandardMaterial;
  robe2Mat: THREE.MeshStandardMaterial;
  legs: THREE.Mesh[];
  boots: THREE.Mesh[];
  cuffs: THREE.Mesh[];
  setTeamStyle: (isAlly: boolean) => void;
}

export interface WaveEnemyRig {
  root: THREE.Group;
  human: ArticulatedHumanRig;
  bodyMat: THREE.MeshStandardMaterial;
  aura: THREE.Sprite;
  shieldMesh?: THREE.Mesh;
  dispose: () => void;
}

export interface ArenaRockData {
  idx: number;
  x: number;
  y: number;
  z: number;
  s: number;
  origMatrix: THREE.Matrix4;
  sliced: boolean;
  cutHeight: number;
}

export interface ArenaTreeData {
  kind: 'pine' | 'oak';
  idx: number;
  x: number;
  z: number;
  s: number;
  origTrunkMatrix: THREE.Matrix4;
  stumpMatrix: THREE.Matrix4;
  origPartMatrices: THREE.Matrix4[];
  sliced: boolean;
  cutHeight: number;
}

export interface ArenaSmallPropData {
  kind: 'bush' | 'barrel' | 'crate' | 'hay';
  mesh: THREE.InstancedMesh;
  idx: number;
  x: number;
  y: number;
  z: number;
  s: number;
  col: number;
  origMatrix: THREE.Matrix4;
  sliced: boolean;
  cutHeight: number;
}

export function createWorld(anisotropy: number, isSoftwareGl = false): WorldRefs {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x466b9c);
  scene.fog = new THREE.Fog(0x5b7ca6, 56, 158);

  const arenaMaps = getSharedArenaEnvironmentMaps(anisotropy);
  const clothMapsShared = getSharedClothMaps(2, anisotropy);
  const leatherMapsShared = getSharedLeatherMaps(anisotropy);
  const woodTex = createProceduralSurfaceTexture('wood', 256, anisotropy, 1, 1);
  const magmaCrackTex = getMagmaCrackTex();

  scene.add(new THREE.HemisphereLight(0xa8ccf5, 0x3b5c2c, 0.84));
  const rim = new THREE.DirectionalLight(0x90c2ff, 0.54);
  rim.position.set(-22, 20, -18);
  scene.add(rim);
  const pl = new THREE.DirectionalLight(0xffe7bd, 1.26);
  pl.position.set(14, 28, 12);
  pl.castShadow = true;
  pl.shadow.mapSize.set(2048, 2048);
  const sc2 = pl.shadow.camera;
  sc2.left = sc2.bottom = -36;
  sc2.right = sc2.top = 36;
  sc2.near = 1;
  sc2.far = 110;
  pl.shadow.bias = -0.00035;
  pl.shadow.normalBias = 0.018;
  pl.shadow.radius = 2.4;
  scene.add(pl);
  scene.add(pl.target);

  const glowTex = mkTex((x, S) => {
    const c = S / 2;
    const g = x.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.14, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.52)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }, 256, anisotropy);

  const glowSprite = (col: number, op = 1) =>
    new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: col,
        transparent: true,
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

  // Sky & Sun
  const skyT = mkTex((x, S) => {
    const g = x.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#0a2352');
    g.addColorStop(0.24, '#1d5296');
    g.addColorStop(0.42, '#4a84bd');
    g.addColorStop(0.54, '#8db2d6');
    g.addColorStop(0.66, '#a9bed6');
    g.addColorStop(1, '#688cb3');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    x.globalAlpha = 0.09;
    x.strokeStyle = '#d9ebfa';
    x.lineWidth = 3;
    for (let i = 0; i < 48; i++) {
      const y = S * 0.08 + rnd() * S * 0.36;
      const x0 = rnd() * S;
      x.beginPath();
      x.moveTo(x0, y);
      x.bezierCurveTo(x0 + 90, y - 14, x0 + 180, y + 14, x0 + 300, y - 6);
      x.stroke();
    }
    x.globalAlpha = 1;
  }, 1024, anisotropy);
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(165, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false })
    )
  );

  const sun = glowSprite(0xffd97d, 0.85);
  sun.material.fog = false;
  sun.scale.setScalar(34);
  sun.position.set(48, 66, -100);
  scene.add(sun);

  const sun2 = glowSprite(0xffc966, 0.18);
  sun2.material.fog = false;
  sun2.scale.setScalar(80);
  sun2.position.copy(sun.position);
  scene.add(sun2);

  // Clouds
  const cloudT = mkTex((x, S) => {
    for (let p = 0; p < 2; p++) {
      for (let i = 0; i < 20; i++) {
        const cx = 64 + rnd() * (S - 128);
        const cy = (p ? S * 0.44 : S * 0.56) + rnd() * S * 0.1;
        const r = 42 + rnd() * 52;
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, p ? '#dbe6f4cc' : '#8da7c999');
        g.addColorStop(1, p ? '#dbe6f400' : '#8da7c900');
        x.fillStyle = g;
        x.fillRect(0, 0, S, S);
      }
    }
  }, 512, anisotropy);

  const cg = new THREE.Group();
  scene.add(cg);
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cloudT,
        color: 0xc9d7ea,
        transparent: true,
        opacity: 0.32 + rnd() * 0.25,
        depthWrite: false,
        fog: false,
      })
    );
    const a = rnd() * 6.283;
    const d = 78 + rnd() * 48;
    c.position.set(Math.cos(a) * d, 26 + rnd() * 34, Math.sin(a) * d);
    c.scale.set(38 + rnd() * 34, 18 + rnd() * 14, 1);
    cg.add(c);
  }

  // Ground textures & floor
  const gt3 = mkTex((x, S) => {
    x.fillStyle = '#3f8a2f';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 180; i++) {
      const cx = rnd() * S;
      const cy = rnd() * S;
      const r = 60 + rnd() * 180;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      const c = ['#2f7326', '#4f9f3a', '#5fb347', '#357a2a', '#6aa83f', '#8a9a3a', '#9aa840'][i % 7];
      g.addColorStop(0, c + '88');
      g.addColorStop(1, c + '00');
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    x.lineCap = 'round';
    for (let i = 0; i < 42000; i++) {
      const px = rnd() * S;
      const py = rnd() * S;
      const h = 8 + rnd() * 18;
      const an = (rnd() - 0.5) * 0.9;
      x.strokeStyle = ['#9be06a', '#6bbf4a', '#4a9a38', '#2f7326', '#b6e87a', '#58a840', '#3a8a2e'][i % 7];
      x.globalAlpha = 0.3 + rnd() * 0.45;
      x.lineWidth = 1 + rnd() * 1.5;
      x.beginPath();
      x.moveTo(px, py);
      x.quadraticCurveTo(px + Math.sin(an) * h * 0.4, py - h * 0.6, px + Math.sin(an) * h, py - h);
      x.stroke();
    }
    x.globalAlpha = 0.4;
    for (let i = 0; i < 300; i++) {
      x.fillStyle = ['#6b5236', '#8a6d47', '#a08a5a'][i % 3];
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 1 + rnd() * 3.5, 0, 6.3);
      x.fill();
    }
    x.globalAlpha = 1;
    for (let i = 0; i < 320; i++) {
      const px = rnd() * S;
      const py = rnd() * S;
      x.fillStyle = ['#f5b841', '#ffe066', '#ff9ec4', '#c9a7ff', '#ff7b7b', '#7cc4f5'][i % 6];
      for (let k = 0; k < 5; k++) {
        const a = k * 1.2566;
        x.beginPath();
        x.arc(px + Math.cos(a) * 2.2, py + Math.sin(a) * 2.2, 1.5, 0, 6.3);
        x.fill();
      }
      x.fillStyle = '#e0a938';
      x.beginPath();
      x.arc(px, py, 1.2, 0, 6.3);
      x.fill();
    }
  }, 1024, anisotropy);
  gt3.repeat.set(24, 24);

  const fl = new THREE.Mesh(
    new THREE.CircleGeometry(155, 72),
    new THREE.MeshStandardMaterial({
      map: gt3,
      bumpMap: gt3,
      bumpScale: 1.35,
      roughness: 0.94,
    })
  );
  fl.rotation.x = -Math.PI / 2;
  fl.receiveShadow = true;
  scene.add(fl);

  const dT2 = mkTex((x, S) => {
    x.fillStyle = '#b69a6c';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 9500; i++) {
      x.fillStyle = ['#9c7c50', '#d2b685', '#8a6b43', '#c9a876', '#a88a5c', '#7c603a'][i % 6];
      x.globalAlpha = 0.34;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 0.8 + rnd() * 4.5, 0, 6.3);
      x.fill();
    }
    x.globalAlpha = 0.52;
    x.strokeStyle = '#6b5236';
    x.lineWidth = 2;
    for (let i = 0; i < 42; i++) {
      x.beginPath();
      let px = rnd() * S;
      let py = rnd() * S;
      x.moveTo(px, py);
      for (let k = 0; k < 6; k++) {
        px += (rnd() - 0.5) * 110;
        py += (rnd() - 0.5) * 110;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    x.globalAlpha = 0.9;
    for (let i = 0; i < 105; i++) {
      x.fillStyle = ['#8f8f88', '#a8a8a0', '#77776f'][i % 3];
      x.beginPath();
      x.ellipse(rnd() * S, rnd() * S, 4 + rnd() * 9, 3 + rnd() * 6, rnd() * 3, 0, 6.3);
      x.fill();
    }
  }, 1024, anisotropy);
  dT2.repeat.set(7, 7);

  const dirt = new THREE.Mesh(
    new THREE.CircleGeometry(21, 64),
    new THREE.MeshStandardMaterial({
      map: dT2,
      normalMap: arenaMaps.dirtNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.9,
    })
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.02;
  dirt.receiveShadow = true;
  scene.add(dirt);

  const rg = new THREE.Mesh(
    new THREE.RingGeometry(20.6, 21.05, isSoftwareGl ? 48 : 80),
    isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0xdcb466,
          metalness: 0.85,
          roughness: 0.28,
          emissive: 0x3b2607,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xdcb466,
          metalness: 0.88,
          roughness: 0.22,
          anisotropy: 0.6,
          emissive: 0x3b2607,
          envMapIntensity: 1.4,
          side: THREE.DoubleSide,
        })
  );
  rg.rotation.x = -Math.PI / 2;
  rg.position.y = 0.03;
  scene.add(rg);

  const arenaInlayMat = new THREE.MeshStandardMaterial({
    color: 0xa68548,
    metalness: 0.55,
    roughness: 0.48,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const midInlay = new THREE.Mesh(new THREE.RingGeometry(11.75, 12.05, 64), arenaInlayMat);
  midInlay.rotation.x = -Math.PI / 2;
  midInlay.position.y = 0.028;
  midInlay.receiveShadow = true;
  const centerInlay = new THREE.Mesh(new THREE.RingGeometry(2.65, 2.9, 48), arenaInlayMat);
  centerInlay.rotation.x = -Math.PI / 2;
  centerInlay.position.y = 0.028;
  centerInlay.receiveShadow = true;
  scene.add(midInlay, centerInlay);

  // Training Dummy (practice) / Articulated Human Sorcerer Boss (duel)
  const en = new THREE.Group();
  const bm = new THREE.MeshStandardMaterial({
    color: 0xc29972,
    normalMap: clothMapsShared.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: clothMapsShared.roughnessMap,
    emissive: 0x000000,
    roughness: 0.84,
  });

  const tgT = mkTex((x, S) => {
    const cs = ['#d62828', '#fff', '#d62828', '#fff', '#d62828'];
    for (let i = 0; i < 5; i++) {
      x.fillStyle = cs[i];
      x.beginPath();
      x.arc(S / 2, S / 2, S / 2 - (i * S) / 11, 0, 6.3);
      x.fill();
    }
  }, 128, anisotropy);

  const practiceDummy = buildTrainingDummyModel(bm, {
    woodTex,
    woodNormal: arenaMaps.woodNormal,
    targetTex: tgT,
  });

  // Duel boss articulated human grand sorcerer (visible in duel mode)
  const bossHuman = buildHumanCharacter({
    facing: 'posZ',
    headgear: 'hood_crown',
    hasBeard: true,
    beardLength: 'medium',
    hasShoulderPads: true,
    scale: 1.24,
    anisotropy,
    palette: {
      skinHex: 0xd8a384,
      skinTint: '#d8a384',
      skinShadow: '#a87054',
      hairHex: 0x9ca3af,
      hairColor: '#9ca3af',
      eyeIrisHex: 0xff3b5c,
      tunicBase: '#27142e',
      tunicDark: '#16091c',
      tunicLight: '#462152',
      coatBase: '#6b1228',
      coatDark: '#470a19',
      coatLight: '#9c1d3c',
      pantsColor: '#1f1620',
      bootColor: '#291b18',
      trimHex: 0xe6be4f,
      accentHex: 0xff3b5c,
      emissiveAccentHex: 0xff2244,
    },
  });
  const bossStaffBuild = buildEnemyMageStaff(0xff3b5c, true, {
    woodTex,
    woodNormal: arenaMaps.woodNormal,
  });
  const bossStaffGlow = glowSprite(0xff3b5c, 0.9);
  bossStaffGlow.scale.setScalar(0.62);
  bossStaffBuild.orbMesh.add(bossStaffGlow);
  bossHuman.staffMount.add(bossStaffBuild.group);
  bossHuman.root.visible = false;

  const bossCrown = new THREE.Group();
  const bossEyes = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
  const bossAura = glowSprite(0xff3b5c, 0.26);
  bossAura.scale.set(2.8, 3.6, 1);
  bossAura.position.y = 1.6;
  bossCrown.add(bossAura);
  bossCrown.visible = false;

  en.add(practiceDummy, bossHuman.root, bossCrown);
  en.position.set(0, 0, -8);
  en.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  scene.add(en);

  // Shield dome
  const shTex = mkTex((x, S) => {
    const bg = x.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#0f255c');
    bg.addColorStop(0.5, '#1b3e88');
    bg.addColorStop(1, '#0d1e4d');
    x.fillStyle = bg;
    x.fillRect(0, 0, S, S);

    const step = S / 4;
    const rad = step * 0.48;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const cx = c * step + (r % 2 ? step * 0.5 : 0);
        const cy = r * step * 0.88 + step * 0.44;
        x.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (k === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.closePath();
        x.fillStyle = 'rgba(125, 211, 252, 0.12)';
        x.fill();
        x.shadowColor = '#bae6fd';
        x.shadowBlur = 8;
        x.strokeStyle = '#93c5fd';
        x.lineWidth = 3.2;
        x.stroke();

        // Inner filigree hex & vertex rune nodes
        x.shadowBlur = 0;
        x.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const px = cx + Math.cos(a) * rad * 0.72;
          const py = cy + Math.sin(a) * rad * 0.72;
          if (k === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.closePath();
        x.strokeStyle = 'rgba(224, 242, 254, 0.45)';
        x.lineWidth = 1.4;
        x.stroke();

        x.fillStyle = '#e0f2fe';
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          x.beginPath();
          x.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 3.2, 0, Math.PI * 2);
          x.fill();
        }
      }
    }
  }, 512, anisotropy);
  shTex.repeat.set(3, 2);
  const sg = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 24, 20),
    createHexShieldMaterial(0x38bdf8, 0xe0f2fe, 0.58)
  );
  sg.visible = false;
  scene.add(sg);

  // Arena rocks, bushes, pond, pollen
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const E = new THREE.Euler();
  const P = new THREE.Vector3();
  const Sc = new THREE.Vector3();
  const C = new THREE.Color();

  const arenaRocks: ArenaRockData[] = [];
  const arenaTrees: ArenaTreeData[] = [];
  const arenaSmallProps: ArenaSmallPropData[] = [];
  const ZERO_MAT = new THREE.Matrix4().makeScale(0, 0, 0);

  const rockPropTex = createProceduralSurfaceTexture('earth', 256, anisotropy, 1, 1);

  const isPathOrLandmarkClear = (px: number, pz: number, minEdgeClearance = 3.5): boolean => {
    const r = Math.hypot(px, pz);
    if (r < 24.5) return false; // inside central Sun-Dial Plaza
    if (Math.abs(px) < 4.8 || Math.abs(pz) < 4.8) return false; // cardinal footpaths & 1v1 spawn lanes
    if (Math.hypot(px + 38, pz + 14) < 8.5) return false; // Sunken Pond
    if (Math.hypot(px - 37, pz + 12) < 7.5) return false; // Watchtower Ruins
    if (Math.hypot(px + 26, pz - 34) < 7.5) return false; // Amber Monoliths
    if (Math.hypot(px, pz + 39) < 7.5) return false; // Northern Shrine
    if (Math.hypot(px - 29, pz - 32) < 7.5) return false; // Boulder Ridge
    if (Math.hypot(Math.abs(px) - 5.2, Math.abs(pz) - 21.5) < 4.5) return false; // 2v2 spawns
    for (const col of OPEN_WORLD_COLLIDERS) {
      if (Math.hypot(px - col.x, pz - col.z) < col.radius + minEdgeClearance) return false;
    }
    return true;
  };

  const rk = new THREE.InstancedMesh(
    bumpGeo(new THREE.DodecahedronGeometry(1, 1), 0.14, 2),
    new THREE.MeshStandardMaterial({ map: rockPropTex, bumpMap: rockPropTex, bumpScale: 1.6, roughness: 0.88 }),
    38
  );
  for (let i = 0; i < 38; i++) {
    let rx = 0;
    let rz = 0;
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = (i / 38) * 6.283 + (rnd() - 0.5) * 0.35;
      const d = i < 12 ? 23.5 + rnd() * 2.5 : 27 + rnd() * (OPEN_WORLD_RADIUS - 24);
      rx = Math.cos(a) * d;
      rz = Math.sin(a) * d;
      if (isPathOrLandmarkClear(rx, rz, 2.2) || i < 12 && Math.abs(rx) > 5.2 && Math.abs(rz) > 5.2) break;
    }
    const s = 0.55 + rnd() * 0.55;
    const ry = s * 0.35;
    E.set(rnd() * 3, rnd() * 3, rnd() * 3);
    Q.setFromEuler(E);
    M.compose(P.set(rx, ry, rz), Q, Sc.set(s, s * 0.7, s));
    rk.setMatrixAt(i, M);
    arenaRocks.push({ idx: i, x: rx, y: ry, z: rz, s, origMatrix: M.clone(), sliced: false, cutHeight: Infinity });
  }
  rk.castShadow = rk.receiveShadow = true;
  rk.computeBoundingSphere();
  scene.add(rk);

  const bs = new THREE.InstancedMesh(
    bumpGeo(new THREE.IcosahedronGeometry(1, 1), 0.16, 5),
    new THREE.MeshStandardMaterial({ color: 0x2f8a3a, roughness: 0.88 }),
    56
  );
  for (let i = 0; i < 56; i++) {
    let bx = 0;
    let bz = 0;
    for (let attempt = 0; attempt < 30; attempt++) {
      const a = rnd() * 6.283;
      const d = 23 + rnd() * (OPEN_WORLD_RADIUS - 16);
      bx = Math.cos(a) * d;
      bz = Math.sin(a) * d;
      if (Math.hypot(bx + 38, bz + 14) > 7.2 && Math.abs(bx) > 3.6 && Math.abs(bz) > 3.6) break;
    }
    const s = 0.5 + rnd() * 0.75;
    const by = s * 0.5;
    M.compose(P.set(bx, by, bz), new THREE.Quaternion(), Sc.set(s * 1.3, s, s * 1.3));
    bs.setMatrixAt(i, M);
    arenaSmallProps.push({
      kind: 'bush',
      mesh: bs,
      idx: i,
      x: bx,
      y: by,
      z: bz,
      s,
      col: 0x2f8a3a,
      origMatrix: M.clone(),
      sliced: false,
      cutHeight: Infinity,
    });
  }
  bs.castShadow = bs.receiveShadow = true;
  bs.computeBoundingSphere();
  scene.add(bs);

  const pondTex = createProceduralSurfaceTexture('water', 256, anisotropy, 2, 2);
  void pondTex;

  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(6.2, 48),
    createWaterCausticMaterial(0x0369a1, 0xbae6fd, 0.86)
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(-38, 0.04, -14);
  scene.add(pond);

  const pp = new Float32Array(220 * 3);
  for (let i = 0; i < 220; i++) {
    pp[i * 3] = (rnd() - 0.5) * (OPEN_WORLD_RADIUS * 2.1);
    pp[i * 3 + 1] = 0.5 + rnd() * 6;
    pp[i * 3 + 2] = (rnd() - 0.5) * (OPEN_WORLD_RADIUS * 2.1);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pollen = new THREE.Points(
    pg,
    new THREE.PointsMaterial({
      color: 0xf5c85c,
      size: 0.14,
      map: glowTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(pollen);

  // Swaying 3D grass + wildflowers across the open valley
  const gUni = { value: 0 };
  const bgeo = new THREE.PlaneGeometry(0.13, 0.9, 1, isSoftwareGl ? 2 : 5);
  bgeo.translate(0, 0.45, 0);
  const bp = bgeo.attributes.position;
  const bc: number[] = [];
  const c0 = new THREE.Color(0x1b4012);
  const c1 = new THREE.Color(0x9cd958);
  const cc = new THREE.Color();
  for (let i = 0; i < bp.count; i++) {
    const k = bp.getY(i) / 0.9;
    bp.setX(i, bp.getX(i) * (1 - k * 0.9));
    bp.setZ(i, k * k * 0.12);
    cc.lerpColors(c0, c1, k);
    bc.push(cc.r, cc.g, cc.b);
  }
  bgeo.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  bgeo.computeVertexNormals();

  const gm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  gm.onBeforeCompile = (sh) => {
    sh.uniforms.uT = gUni;
    sh.vertexShader =
      'uniform float uT;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.6+instanceMatrix[3].z*.45;\ntransformed.x+=sin(uT*2.2+ph)*.25*position.y*position.y;\ntransformed.z+=cos(uT*1.7+ph)*.15*position.y*position.y;\n#endif'
      );
  };

  const grassGroup = new THREE.Group();
  scene.add(grassGroup);

  const N1 = 15000;
  const grassBase = new THREE.InstancedMesh(bgeo, gm, N1);
  for (let i = 0; i < N1; i++) {
    let gx = 0;
    let gz = 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      const a = rnd() * 6.283;
      const d = 21.6 + Math.pow(rnd(), 1.25) * 44;
      gx = Math.cos(a) * d;
      gz = Math.sin(a) * d;
      if (Math.hypot(gx + 38, gz + 14) > 6.6) break;
    }
    const s = 0.45 + rnd() * 0.65;
    E.set(0, rnd() * 6.283, 0);
    Q.setFromEuler(E);
    M.compose(P.set(gx, 0, gz), Q, Sc.set(1, s, 1));
    grassBase.setMatrixAt(i, M);
    grassBase.setColorAt(i, C.setRGB(0.7 + rnd() * 0.3, 0.8 + rnd() * 0.2, 0.5 + rnd() * 0.5));
  }
  grassBase.frustumCulled = false;
  grassGroup.add(grassBase);

  const fN = isSoftwareGl ? 140 : 700;
  const stm = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.008, 0.01, 0.3, isSoftwareGl ? 4 : 5).translate(0, 0.15, 0),
    new THREE.MeshStandardMaterial({ color: 0x3f8a2f }),
    fN
  );
  const hd = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, isSoftwareGl ? 4 : 6, isSoftwareGl ? 3 : 5),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
    fN
  );
  const pal = ['#f4c44e', '#e89548', '#ff8fb8', '#a884f5', '#ef6c6c', '#6ab8f0'];
  const qIdentity = new THREE.Quaternion();
  for (let i = 0; i < fN; i++) {
    let x0 = 0;
    let z0 = 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      const a = rnd() * 6.283;
      const d = 22 + rnd() * 38;
      x0 = Math.cos(a) * d;
      z0 = Math.sin(a) * d;
      if (Math.hypot(x0 + 38, z0 + 14) > 6.8) break;
    }
    const h = 0.8 + rnd() * 0.7;
    M.compose(P.set(x0, 0, z0), qIdentity, Sc.set(1, h, 1));
    stm.setMatrixAt(i, M);
    M.compose(P.set(x0, 0.3 * h + 0.02, z0), qIdentity, Sc.set(1, 0.7, 1));
    hd.setMatrixAt(i, M);
    hd.setColorAt(i, C.set(pal[i % 6]));
  }
  stm.frustumCulled = hd.frustumCulled = false;
  grassGroup.add(stm, hd);

  // Common procedural textures for spells & props
  const barkTex = mkTex((x, S) => {
    x.fillStyle = '#4a3322';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 340; i++) {
      x.strokeStyle = ['#2b1c11', '#6b4a2b', '#3a2a1b', '#85603a'][i % 4];
      x.globalAlpha = 0.58;
      x.lineWidth = 3 + rnd() * 9;
      const y = rnd() * S;
      x.beginPath();
      x.moveTo(0, y);
      x.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 32, S * 0.6, y + (rnd() - 0.5) * 32, S, y);
      x.stroke();
    }
    x.globalAlpha = 0.45;
    x.fillStyle = '#4d6b2f';
    for (let i = 0; i < 80; i++) {
      x.beginPath();
      x.ellipse(rnd() * S, rnd() * S, 10 + rnd() * 28, 5 + rnd() * 12, 0, 0, 6.3);
      x.fill();
    }
  }, 1024, anisotropy);
  barkTex.repeat.set(5, 1);

  const stoneTex = createProceduralSurfaceTexture('stone', 256, anisotropy, 1, 1);

  const runeEmissiveTex = mkTex(
    (x, S) => {
      x.fillStyle = '#000';
      x.fillRect(0, 0, S, S);
      x.strokeStyle = '#ffd060';
      x.shadowColor = '#ffaa20';
      x.shadowBlur = 10;
      x.lineWidth = 4;
      for (let r = 0; r < 4; r++) {
        const py = S / 8 + (r * S) / 4;
        const px = S / 2;
        const t = r % 3;
        x.beginPath();
        if (t === 0) {
          x.moveTo(px - 22, py);
          x.lineTo(px + 22, py);
          x.moveTo(px, py - 30);
          x.lineTo(px, py + 30);
        } else if (t === 1) {
          x.arc(px, py, 22, 0, 6.3);
        } else {
          x.moveTo(px - 22, py + 26);
          x.lineTo(px, py - 26);
          x.lineTo(px + 22, py + 26);
        }
        x.stroke();
      }
    },
    512,
    anisotropy
  );

  // Open-air Sun-Dial Plaza towers, flanking ruin walls, sanctuary columns & valley landmarks
  const Rw = 25.8;
  const sm = new THREE.MeshStandardMaterial({
    map: stoneTex,
    normalMap: arenaMaps.stoneNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: arenaMaps.stoneRough,
    roughness: 0.9,
  });
  const pillarTrimMat: THREE.Material = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xdcb466,
        metalness: 0.82,
        roughness: 0.28,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xdcb466,
        metalness: 0.85,
        roughness: 0.24,
      });
  const pillarCrystalMat: THREE.Material = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xb2e3ff,
        emissive: 0x3aa8ff,
        emissiveIntensity: 1.35,
        metalness: 0.15,
        roughness: 0.16,
        flatShading: true,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xb2e3ff,
        emissive: 0x3aa8ff,
        emissiveIntensity: 1.5,
        metalness: 0.15,
        roughness: 0.08,
        clearcoat: 1.0,
        iridescence: 0.55,
        envMapIntensity: 1.5,
        flatShading: true,
      });
  const amberCrystalMat: THREE.Material = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.3,
        metalness: 0.18,
        roughness: 0.16,
        flatShading: true,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        metalness: 0.18,
        roughness: 0.1,
        clearcoat: 1.0,
        iridescence: 0.45,
        envMapIntensity: 1.4,
        flatShading: true,
      });

  // Outer valley sanctuary border columns (outside 54m playable rim)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283 + 0.18;
    const colGrp = buildArenaColumnMesh(sm, pillarTrimMat, pillarCrystalMat);
    colGrp.position.set(Math.cos(a) * 58, 0, Math.sin(a) * 58);
    colGrp.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    scene.add(colGrp);
  }

  // Open-air flanking ruin parapets beside each obelisk (wide 14m+ portals open in all 8 directions)
  const wl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, 1.05, 0.78), sm, 16);
  const Sc1 = new THREE.Vector3(1, 1, 1);
  let wlIdx = 0;
  for (const a of OPEN_WORLD_OBELISK_ANGLES) {
    for (const side of [-0.09, 0.09]) {
      const ang = a + side;
      E.set(0, -ang - Math.PI / 2, 0);
      Q.setFromEuler(E);
      M.compose(P.set(Math.cos(ang) * Rw, 0.525, Math.sin(ang) * Rw), Q, Sc1);
      wl.setMatrixAt(wlIdx++, M);
    }
  }
  wl.castShadow = true;
  wl.receiveShadow = true;
  wl.computeBoundingSphere();
  scene.add(wl);

  // 8 Sculpted Crystal Obelisk Towers framing the open Sun-Dial Plaza
  for (const a of OPEN_WORLD_OBELISK_ANGLES) {
    const ox = Math.cos(a) * Rw;
    const oz = Math.sin(a) * Rw;
    const obelisk = buildCrystalObeliskMesh(sm, pillarCrystalMat, pillarTrimMat);
    obelisk.group.position.set(ox, 0, oz);
    obelisk.group.rotation.y = -a - Math.PI / 2;
    obelisk.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    scene.add(obelisk.group);
  }

  const tileT = mkTex((x, S) => {
    x.fillStyle = '#62625b';
    x.fillRect(0, 0, S, S);
    const n = 8;
    const w = S / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const sh = (rnd() * 36) | 0;
        x.fillStyle = `rgb(${84 + sh},${84 + sh},${79 + sh})`;
        x.fillRect(c * w + 3, r * w + 3, w - 6, w - 6);
        x.strokeStyle = '#ffffff1f';
        x.lineWidth = 2;
        x.strokeRect(c * w + 4, r * w + 4, w - 8, w - 8);
        x.strokeStyle = '#0000005c';
        x.lineWidth = 3;
        x.strokeRect(c * w + 2, r * w + 2, w - 4, w - 4);
      }
    }
    for (let i = 0; i < 1600; i++) {
      x.fillStyle = i % 2 ? '#ffffff14' : '#00000018';
      x.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 4, 2 + rnd() * 4);
    }
  }, 1024, anisotropy);
  tileT.repeat.set(24, 24);

  const pave = new THREE.Mesh(
    new THREE.RingGeometry(18.2, 21.0, 80),
    new THREE.MeshStandardMaterial({
      map: tileT,
      normalMap: arenaMaps.tileNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.85,
    })
  );
  pave.rotation.x = -Math.PI / 2;
  pave.position.y = 0.025;
  pave.receiveShadow = true;
  scene.add(pave);

  // Cardinal stone walkways radiating outward into the open world
  const stoneSlabMat = new THREE.MeshStandardMaterial({
    map: tileT,
    normalMap: arenaMaps.tileNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
  });
  const pathStones = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.04, 1.65), stoneSlabMat, 44);
  let pathIdx = 0;
  for (let dirIdx = 0; dirIdx < 4; dirIdx++) {
    const dirA = dirIdx * (Math.PI / 2);
    E.set(0, -dirA + Math.PI / 2, 0);
    Q.setFromEuler(E);
    for (let step = 0; step < 11; step++) {
      const dist = 24.6 + step * 2.55;
      const jit = (rnd() - 0.5) * 0.3;
      const px = Math.cos(dirA) * dist - Math.sin(dirA) * jit;
      const pz = Math.sin(dirA) * dist + Math.cos(dirA) * jit;
      M.compose(P.set(px, 0.01, pz), Q, Sc.set(0.85 + rnd() * 0.25, 1, 0.85 + rnd() * 0.2));
      pathStones.setMatrixAt(pathIdx++, M);
    }
  }
  pathStones.receiveShadow = true;
  pathStones.computeBoundingSphere();
  scene.add(pathStones);

  // Open-World Landmark 1: Whispering Pines Northern Shrine (0, -39)
  {
    const shrinePad = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.2, 0.14, 36),
      stoneSlabMat
    );
    shrinePad.position.set(0, 0.07, -39.5);
    shrinePad.receiveShadow = true;
    scene.add(shrinePad);

    const shrineAltar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 0.55, 8),
      sm
    );
    shrineAltar.position.set(0, 0.35, -39.5);
    shrineAltar.castShadow = shrineAltar.receiveShadow = true;
    scene.add(shrineAltar);

    for (const id of ['shrine_west', 'shrine_east', 'shrine_north']) {
      const col = OPEN_WORLD_COLLIDERS.find((c) => c.id === id);
      if (!col) continue;
      const spire = buildArenaColumnMesh(sm, pillarTrimMat, pillarCrystalMat);
      spire.position.set(col.x, 0, col.z);
      spire.scale.setScalar(0.95);
      spire.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      scene.add(spire);
    }
  }

  // Open-World Landmark 2: Watchtower Ruins (37, -12)
  {
    const ruinFloor = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.18, 9.6),
      stoneSlabMat
    );
    ruinFloor.position.set(37, 0.09, -12);
    ruinFloor.receiveShadow = true;
    scene.add(ruinFloor);

    const brokenSlab = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 1.15), sm);
    brokenSlab.position.set(37, 4.9, -15.2);
    brokenSlab.rotation.z = -0.05;
    brokenSlab.castShadow = brokenSlab.receiveShadow = true;
    scene.add(brokenSlab);

    for (const [idx, id] of ['watch_nw', 'watch_ne', 'watch_sw', 'watch_se'].entries()) {
      const col = OPEN_WORLD_COLLIDERS.find((c) => c.id === id);
      if (!col) continue;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.9, col.height, 1.9), sm);
      pier.position.set(col.x, col.height * 0.5, col.z);
      pier.castShadow = pier.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 2.15), idx % 2 ? pillarTrimMat : sm);
      cap.position.set(col.x, col.height + 0.14, col.z);
      cap.castShadow = cap.receiveShadow = true;
      scene.add(pier, cap);
    }
  }

  // Open-World Landmark 3: Amber Monoliths (-26, 34)
  {
    const monoPad = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.4, 0.16, 32), stoneSlabMat);
    monoPad.position.set(-26, 0.08, 34);
    monoPad.receiveShadow = true;
    scene.add(monoPad);

    for (const id of ['mono_nw', 'mono_ne', 'mono_sw', 'mono_se']) {
      const col = OPEN_WORLD_COLLIDERS.find((c) => c.id === id);
      if (!col) continue;
      const obelisk = buildCrystalObeliskMesh(sm, amberCrystalMat, pillarTrimMat);
      obelisk.group.position.set(col.x, 0, col.z);
      obelisk.group.rotation.y = Math.atan2(-26 - col.x, 34 - col.z);
      obelisk.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      scene.add(obelisk.group);
    }
  }

  // Open-World Landmark 4: Boulder Ridge & Pond Outcrops (aligned to OPEN_WORLD_COLLIDERS)
  {
    const rockLandGeo = bumpGeo(new THREE.DodecahedronGeometry(1, 2), 0.18, 9);
    const rockLandMat = new THREE.MeshStandardMaterial({
      map: rockPropTex,
      bumpMap: rockPropTex,
      bumpScale: 1.9,
      roughness: 0.9,
      color: 0x9ca3af,
    });
    for (const id of ['ridge_main', 'ridge_east', 'ridge_south', 'pond_west', 'pond_north']) {
      const col = OPEN_WORLD_COLLIDERS.find((c) => c.id === id);
      if (!col) continue;
      const bMesh = new THREE.Mesh(rockLandGeo, rockLandMat);
      bMesh.position.set(col.x, col.height * 0.42, col.z);
      bMesh.scale.set(col.radius * 1.05, col.height * 0.56, col.radius * 0.98);
      bMesh.rotation.set(0.18, col.x * 0.5, -0.14);
      bMesh.castShadow = bMesh.receiveShadow = true;
      scene.add(bMesh);
    }
  }

  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.6, 0.25, 48),
    new THREE.MeshStandardMaterial({
      map: tileT,
      normalMap: arenaMaps.tileNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.82,
    })
  );
  dais.position.set(0, 0.125, -8);
  dais.receiveShadow = dais.castShadow = true;
  scene.add(dais);

  const flames: [THREE.Sprite, THREE.Sprite, number][] = [];
  const qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));
  const bowl = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.32, 0.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.6, metalness: 0.4 }),
    8
  );
  for (let i = 0; i < OPEN_WORLD_OBELISK_ANGLES.length; i++) {
    const a = OPEN_WORLD_OBELISK_ANGLES[i] + Math.PI / 8;
    const x = Math.cos(a) * Rw;
    const z = Math.sin(a) * Rw;
    M.compose(P.set(x, 1.9, z), qf, Sc1);
    bowl.setMatrixAt(i, M);
    const f1 = glowSprite(0xff7a1a, 0.9);
    f1.scale.set(1.5, 2, 1);
    f1.position.set(x, 2.5, z);
    const f2 = glowSprite(0xffe08a, 1);
    f2.scale.set(0.7, 1.1, 1);
    f2.position.set(x, 2.4, z);
    scene.add(f1, f2);
    flames.push([f1, f2, i]);
  }
  bowl.computeBoundingSphere();
  scene.add(bowl);

  const bnT = mkTex((x, S) => {
    x.fillStyle = '#4b2a8a';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 600; i++) {
      x.fillStyle = i % 2 ? '#5e39a4' : '#3a1f70';
      x.globalAlpha = 0.2;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 2 + rnd() * 14, 0, 6.3);
      x.fill();
    }
    x.globalAlpha = 1;
    x.strokeStyle = '#e6be52';
    x.lineWidth = 18;
    x.strokeRect(18, 18, S - 36, S - 36);
    x.fillStyle = '#e6be52';
    x.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5 - Math.PI / 2;
      const r = k % 2 ? S * 0.1 : S * 0.28;
      x.lineTo(S / 2 + Math.cos(a) * r, S * 0.4 + Math.sin(a) * r);
    }
    x.closePath();
    x.fill();
    x.fillRect(S * 0.2, S * 0.78, S * 0.6, S * 0.05);
    x.fillRect(S * 0.3, S * 0.88, S * 0.4, S * 0.04);
  }, 512, anisotropy);
  const banners: THREE.Mesh[] = [];
  for (let i = 0; i < OPEN_WORLD_OBELISK_ANGLES.length; i++) {
    const a = OPEN_WORLD_OBELISK_ANGLES[i];
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 2).translate(0, -1, 0),
      new THREE.MeshPhysicalMaterial({
        map: bnT,
        normalMap: clothMapsShared.normalMap,
        sheen: 0.7,
        sheenColor: new THREE.Color(0x9b6df5),
        side: THREE.DoubleSide,
        roughness: 0.82,
      })
    );
    m.position.set(Math.cos(a) * (Rw - 0.75), 4.2, Math.sin(a) * (Rw - 0.75));
    m.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    scene.add(m);
    banners.push(m);
  }

  const barrelT = mkTex((x, S) => {
    x.fillStyle = '#7a5230';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 32) {
      x.fillStyle = i % 64 ? '#6b4627' : '#85592f';
      x.fillRect(i, 0, 30, S);
    }
    x.fillStyle = '#3a3a40';
    [S * 0.12, S * 0.45, S * 0.78].forEach((y) => x.fillRect(0, y, S, S * 0.07));
  }, 512, anisotropy);
  const hayT = mkTex((x, S) => {
    x.fillStyle = '#c9a24b';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) {
      x.strokeStyle = ['#e0bd62', '#a8842f', '#d9b455', '#b58d35'][i % 4];
      x.globalAlpha = 0.62;
      x.lineWidth = 1.5 + rnd() * 3;
      const px = rnd() * S;
      const py = rnd() * S;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + rnd() * 72 - 36, py + rnd() * 72 - 36);
      x.stroke();
    }
  }, 512, anisotropy);

  const brl = new THREE.InstancedMesh(
    new THREE.LatheGeometry(
      [
        [0.35, 0],
        [0.45, 0.3],
        [0.5, 0.55],
        [0.45, 0.8],
        [0.35, 1.1],
      ].map((p) => new THREE.Vector2(p[0], p[1])),
      20
    ),
    new THREE.MeshStandardMaterial({
      map: barrelT,
      normalMap: arenaMaps.woodNormal,
      roughness: 0.82,
      side: THREE.DoubleSide,
    }),
    12
  );
  const crt = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      map: woodTex,
      normalMap: arenaMaps.woodNormal,
      roughness: 0.84,
    }),
    12
  );
  const hay = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.6, 0.6, 1, 20),
    new THREE.MeshStandardMaterial({ map: hayT, bumpMap: hayT, bumpScale: 1.1, roughness: 0.96 }),
    8
  );
  for (let i = 0; i < 12; i++) {
    const atWatchtower = i >= 8;
    const a = atWatchtower ? (i - 8) * 1.4 + 0.4 : OPEN_WORLD_OBELISK_ANGLES[i % 8] + (i % 2 === 0 ? 0.08 : -0.08);
    const d = atWatchtower ? 2.4 + rnd() * 1.2 : 24.0 + rnd() * 1.2;
    const bx = (atWatchtower ? 37 : 0) + Math.cos(a) * d;
    const bz = (atWatchtower ? -12 : 0) + Math.sin(a) * d;
    M.compose(P.set(bx, 0, bz), qIdentity, Sc1);
    brl.setMatrixAt(i, M);
    arenaSmallProps.push({ kind: 'barrel', mesh: brl, idx: i, x: bx, y: 0.55, z: bz, s: 0.6, col: 0x7a5230, origMatrix: M.clone(), sliced: false, cutHeight: Infinity });
  }
  for (let i = 0; i < 12; i++) {
    const atWatchtower = i >= 8;
    const a = atWatchtower ? (i - 8) * 1.5 + 0.8 : OPEN_WORLD_OBELISK_ANGLES[i % 8] + (i % 2 === 0 ? -0.08 : 0.08);
    const d = atWatchtower ? 2.2 + rnd() * 1.2 : 23.8 + rnd() * 1.2;
    const s = 0.8 + rnd() * 0.4;
    const cx = (atWatchtower ? 37 : 0) + Math.cos(a) * d;
    const cz = (atWatchtower ? -12 : 0) + Math.sin(a) * d;
    E.set(0, rnd() * 6, 0);
    M.compose(P.set(cx, s / 2, cz), new THREE.Quaternion().setFromEuler(E), Sc.set(s, s, s));
    crt.setMatrixAt(i, M);
    arenaSmallProps.push({ kind: 'crate', mesh: crt, idx: i, x: cx, y: s / 2, z: cz, s: s * 0.65, col: 0x6b4627, origMatrix: M.clone(), sliced: false, cutHeight: Infinity });
  }
  for (let i = 0; i < 8; i++) {
    const a = OPEN_WORLD_OBELISK_ANGLES[i % 8] + 0.04;
    const d = i < 5 ? 24.4 + rnd() * 1.2 : 34 + rnd() * 5;
    const hx = Math.cos(a) * d;
    const hz = Math.sin(a) * d;
    E.set(Math.PI / 2, rnd() * 6, 0);
    M.compose(P.set(hx, 0.6, hz), new THREE.Quaternion().setFromEuler(E), Sc1);
    hay.setMatrixAt(i, M);
    arenaSmallProps.push({ kind: 'hay', mesh: hay, idx: i, x: hx, y: 0.6, z: hz, s: 0.7, col: 0xc9a24b, origMatrix: M.clone(), sliced: false, cutHeight: Infinity });
  }
  brl.castShadow = crt.castShadow = hay.castShadow = true;
  brl.computeBoundingSphere();
  crt.computeBoundingSphere();
  hay.computeBoundingSphere();
  scene.add(brl, crt, hay);

  let sliceArenaTreeImpl: (tree: ArenaTreeData, hitY?: number) => number = () => 1;
  let resetArenaTreesImpl: () => void = () => {};
  {
    const lf2 = mkTex((x, S) => {
      x.fillStyle = '#2d6b34';
      x.fillRect(0, 0, S, S);
      x.lineCap = 'round';
      for (let i = 0; i < 6500; i++) {
        const px = rnd() * S;
        const py = rnd() * S;
        const an = Math.PI / 2 + (rnd() - 0.5) * 1.4;
        const l = 12 + rnd() * 22;
        x.strokeStyle = ['#1f5226', '#3f8a45', '#5aa85a', '#2a6a30', '#6bbf6b', '#174018'][i % 6];
        x.globalAlpha = 0.62;
        x.lineWidth = 1.5 + rnd() * 2.5;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l);
        x.stroke();
      }
    }, 1024, anisotropy);
    lf2.repeat.set(3, 2);

    const oakT = mkTex((x, S) => {
      x.fillStyle = '#3b8a36';
      x.fillRect(0, 0, S, S);
      for (let i = 0; i < 3800; i++) {
        x.fillStyle = ['#2f7a2f', '#4fa23f', '#6bbf4a', '#8ccf55', '#256a2a'][i % 5];
        x.globalAlpha = 0.76;
        x.beginPath();
        x.ellipse(rnd() * S, rnd() * S, 6 + rnd() * 16, 4 + rnd() * 9, rnd() * 3, 0, 6.3);
        x.fill();
      }
    }, 1024, anisotropy);
    oakT.repeat.set(2, 2);

    const bkm = new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 2.2, roughness: 0.96 });
    const pm = new THREE.MeshStandardMaterial({ map: lf2, bumpMap: lf2, bumpScale: 0.65, roughness: 0.88 });
    const om = new THREE.MeshStandardMaterial({ map: oakT, bumpMap: oakT, bumpScale: 0.7, roughness: 0.88 });
    const lat = (a: number[][]) => new THREE.LatheGeometry(a.map((p) => new THREE.Vector2(p[0], p[1])), 14);
    const NP = isSoftwareGl ? 28 : 54;
    const NO = isSoftwareGl ? 12 : 24;
    const tiers = [
      [2.5, 2.2, 2.6],
      [2.1, 2.0, 3.9],
      [1.7, 1.8, 5.1],
      [1.3, 1.6, 6.2],
      [0.9, 1.5, 7.1],
    ];
    const pt = new THREE.InstancedMesh(
      lat([
        [0.001, 0],
        [0.62, 0],
        [0.5, 0.25],
        [0.34, 0.7],
        [0.28, 1.5],
        [0.22, 3.6],
        [0.12, 4.6],
      ]),
      bkm,
      NP
    );
    const pf = tiers.map(
      (t, k) =>
        new THREE.InstancedMesh(
          bumpGeo(new THREE.ConeGeometry(t[0], t[1], isSoftwareGl ? 8 : 14, isSoftwareGl ? 1 : 3), 0.12, k + 1),
          pm,
          NP
        )
    );
    const ot = new THREE.InstancedMesh(
      lat([
        [0.001, 0],
        [0.9, 0],
        [0.6, 0.4],
        [0.42, 1.2],
        [0.36, 2.4],
        [0.3, 3.2],
      ]),
      bkm,
      NO
    );
    const brG = new THREE.CylinderGeometry(0.1, 0.17, 1.7, 7).translate(0, 0.85, 0);
    const b1 = new THREE.InstancedMesh(brG, bkm, NO);
    const b2 = new THREE.InstancedMesh(brG, bkm, NO);
    const blobs = [
      [0, 4.6, 0, 2.1],
      [1.6, 4.1, 0.4, 1.5],
      [-1.5, 4.2, -0.5, 1.6],
      [0.3, 5.5, 0.2, 1.5],
      [-0.4, 4, 1.5, 1.4],
      [0.5, 4.2, -1.5, 1.5],
    ];
    const oc = blobs.map(
      (_b, k) =>
        new THREE.InstancedMesh(
          bumpGeo(new THREE.IcosahedronGeometry(1, isSoftwareGl ? 1 : 2), 0.18, k + 3),
          om,
          NO
        )
    );

    const placedTrees: [number, number][] = [];
    const spot = (isBorderRing: boolean): [number, number] => {
      let x = 0;
      let z = 0;
      for (let attempt = 0; attempt < 120; attempt++) {
        const a = rnd() * 6.283;
        const d = isBorderRing ? OPEN_WORLD_RADIUS + 3.5 + rnd() * 14 : 29 + rnd() * (OPEN_WORLD_RADIUS - 27);
        x = Math.cos(a) * d;
        z = Math.sin(a) * d;
        const clear = isBorderRing
          ? Math.hypot(x, z) > OPEN_WORLD_RADIUS + 2.5
          : isPathOrLandmarkClear(x, z, 3.2);
        if (clear && placedTrees.every(([tx, tz]) => Math.hypot(tx - x, tz - z) >= 4.2)) {
          placedTrees.push([x, z]);
          return [x, z];
        }
      }
      return [x, z];
    };

    const B = new THREE.Matrix4();
    const L = new THREE.Matrix4();
    const Mt = new THREE.Matrix4();
    for (let i = 0; i < NP; i++) {
      const [x, z] = spot(i >= Math.floor(NP * 0.56));
      const s = 0.85 + rnd() * 0.65;
      E.set((rnd() - 0.5) * 0.06, rnd() * 6.28, (rnd() - 0.5) * 0.06);
      Q.setFromEuler(E);
      B.compose(P.set(x, 0, z), Q, Sc.set(s, s, s));
      pt.setMatrixAt(i, B);
      const stumpM = new THREE.Matrix4().compose(P.set(x, 0, z), Q, Sc.set(s * 1.04, s * 0.32, s * 1.04));
      const parts: THREE.Matrix4[] = [];
      tiers.forEach((t, k) => {
        L.compose(P.set(0, t[2], 0), qIdentity, Sc.set(1 + (rnd() - 0.5) * 0.12, 1, 1 + (rnd() - 0.5) * 0.12));
        Mt.multiplyMatrices(B, L);
        pf[k].setMatrixAt(i, Mt);
        parts.push(Mt.clone());
        const sh = 0.8 + rnd() * 0.3;
        pf[k].setColorAt(i, C.setRGB(sh * 0.9, sh, sh * 0.85));
      });
      arenaTrees.push({
        kind: 'pine',
        idx: i,
        x,
        z,
        s,
        origTrunkMatrix: B.clone(),
        stumpMatrix: stumpM,
        origPartMatrices: parts,
        sliced: false,
        cutHeight: Infinity,
      });
    }
    for (let i = 0; i < NO; i++) {
      const [x, z] = spot(i >= Math.floor(NO * 0.65));
      const s = 0.85 + rnd() * 0.5;
      E.set(0, rnd() * 6.28, 0);
      Q.setFromEuler(E);
      B.compose(P.set(x, 0, z), Q, Sc.set(s, s, s));
      ot.setMatrixAt(i, B);
      const stumpM = new THREE.Matrix4().compose(P.set(x, 0, z), Q, Sc.set(s * 1.04, s * 0.36, s * 1.04));
      const parts: THREE.Matrix4[] = [];
      [
        [b1, 0.7] as const,
        [b2, -0.8] as const,
      ].forEach(([branchMesh, ang]) => {
        E.set(0, ang * 2, ang);
        L.compose(P.set(0, 2.2, 0), new THREE.Quaternion().setFromEuler(E), Sc1);
        Mt.multiplyMatrices(B, L);
        branchMesh.setMatrixAt(i, Mt);
        parts.push(Mt.clone());
      });
      const sh = 0.75 + rnd() * 0.4;
      const hue = 0.22 + rnd() * 0.12;
      blobs.forEach((b, k) => {
        const r = b[3] * (0.9 + rnd() * 0.2);
        L.compose(P.set(b[0], b[1], b[2]), qIdentity, Sc.set(r, r * 0.85, r));
        Mt.multiplyMatrices(B, L);
        oc[k].setMatrixAt(i, Mt);
        parts.push(Mt.clone());
        oc[k].setColorAt(i, C.setHSL(hue, 0.55, 0.3 * sh + rnd() * 0.06));
      });
      arenaTrees.push({
        kind: 'oak',
        idx: i,
        x,
        z,
        s,
        origTrunkMatrix: B.clone(),
        stumpMatrix: stumpM,
        origPartMatrices: parts,
        sliced: false,
        cutHeight: Infinity,
      });
    }
    scene.add(pt, ot, b1, b2, ...pf, ...oc);

    sliceArenaTreeImpl = (tree: ArenaTreeData, hitY?: number): number => {
      const maxLocalH = tree.kind === 'pine' ? 7.7 : 6.1;
      const defaultCutLocal = tree.kind === 'pine' ? 1.45 : 1.15;
      const cutLocalY = hitY !== undefined ? Math.max(0.42, Math.min(maxLocalH - 0.35, hitY / tree.s)) : defaultCutLocal;
      const cutWorldY = cutLocalY * tree.s;
      if (tree.sliced && cutWorldY >= tree.cutHeight - 0.2) return tree.cutHeight;
      tree.sliced = true;
      tree.cutHeight = cutWorldY;

      tree.origTrunkMatrix.decompose(P, Q, Sc);
      if (tree.kind === 'pine') {
        const trunkFrac = Math.min(1, cutLocalY / 4.6);
        Sc.set(tree.s * (1 + (1 - trunkFrac) * 0.04), tree.s * trunkFrac, tree.s * (1 + (1 - trunkFrac) * 0.04));
        Mt.compose(P, Q, Sc);
        pt.setMatrixAt(tree.idx, Mt);
        pt.instanceMatrix.needsUpdate = true;
        tiers.forEach((t, k) => {
          pf[k].setMatrixAt(tree.idx, t[2] < cutLocalY - 0.15 ? tree.origPartMatrices[k] : ZERO_MAT);
          pf[k].instanceMatrix.needsUpdate = true;
        });
      } else {
        const trunkFrac = Math.min(1, cutLocalY / 3.2);
        Sc.set(tree.s * (1 + (1 - trunkFrac) * 0.04), tree.s * trunkFrac, tree.s * (1 + (1 - trunkFrac) * 0.04));
        Mt.compose(P, Q, Sc);
        ot.setMatrixAt(tree.idx, Mt);
        ot.instanceMatrix.needsUpdate = true;
        const keepBranches = cutLocalY >= 2.65;
        b1.setMatrixAt(tree.idx, keepBranches ? tree.origPartMatrices[0] : ZERO_MAT);
        b2.setMatrixAt(tree.idx, keepBranches ? tree.origPartMatrices[1] : ZERO_MAT);
        b1.instanceMatrix.needsUpdate = true;
        b2.instanceMatrix.needsUpdate = true;
        blobs.forEach((b, k) => {
          oc[k].setMatrixAt(tree.idx, b[1] < cutLocalY - 0.25 ? tree.origPartMatrices[2 + k] : ZERO_MAT);
          oc[k].instanceMatrix.needsUpdate = true;
        });
      }
      return cutWorldY;
    };

    resetArenaTreesImpl = () => {
      for (const tree of arenaTrees) {
        if (!tree.sliced) continue;
        tree.sliced = false;
        tree.cutHeight = Infinity;
        if (tree.kind === 'pine') {
          pt.setMatrixAt(tree.idx, tree.origTrunkMatrix);
          pf.forEach((m, k) => m.setMatrixAt(tree.idx, tree.origPartMatrices[k]));
        } else {
          ot.setMatrixAt(tree.idx, tree.origTrunkMatrix);
          b1.setMatrixAt(tree.idx, tree.origPartMatrices[0]);
          b2.setMatrixAt(tree.idx, tree.origPartMatrices[1]);
          oc.forEach((m, k) => m.setMatrixAt(tree.idx, tree.origPartMatrices[2 + k]));
        }
      }
      pt.instanceMatrix.needsUpdate = true;
      ot.instanceMatrix.needsUpdate = true;
      b1.instanceMatrix.needsUpdate = true;
      b2.instanceMatrix.needsUpdate = true;
      pf.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
      oc.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    };
  }

  const sliceArenaRock = (rock: ArenaRockData, hitY?: number): number => {
    const cutWorldY = hitY !== undefined ? Math.max(0.22 * rock.s, Math.min(0.86 * rock.s, hitY)) : 0.22 * rock.s;
    if (rock.sliced && cutWorldY >= rock.cutHeight - 0.1) return rock.cutHeight;
    rock.sliced = true;
    rock.cutHeight = cutWorldY;
    if (cutWorldY <= 0.28 * rock.s) {
      rk.setMatrixAt(rock.idx, ZERO_MAT);
    } else {
      rock.origMatrix.decompose(P, Q, Sc);
      const ratio = Math.max(0.25, Math.min(0.85, cutWorldY / (rock.s * 1.05)));
      Sc.y *= ratio;
      P.y = rock.y * ratio;
      M.compose(P, Q, Sc);
      rk.setMatrixAt(rock.idx, M);
    }
    rk.instanceMatrix.needsUpdate = true;
    return cutWorldY;
  };

  const sliceArenaSmallProp = (prop: ArenaSmallPropData, hitY?: number): number => {
    const approxTop = prop.kind === 'crate' ? prop.s / 0.65 : prop.kind === 'bush' ? prop.s * 1.55 : 1.12;
    const cutWorldY = hitY !== undefined ? Math.max(0.18, Math.min(approxTop * 0.84, hitY)) : 0.18;
    if (prop.sliced && cutWorldY >= prop.cutHeight - 0.1) return prop.cutHeight;
    prop.sliced = true;
    prop.cutHeight = cutWorldY;
    const ratio = Math.max(0.2, Math.min(0.85, cutWorldY / approxTop));
    if (ratio <= 0.32) {
      prop.mesh.setMatrixAt(prop.idx, ZERO_MAT);
    } else {
      prop.origMatrix.decompose(P, Q, Sc);
      Sc.y *= ratio;
      P.y = prop.kind === 'barrel' ? 0 : prop.y * ratio;
      M.compose(P, Q, Sc);
      prop.mesh.setMatrixAt(prop.idx, M);
    }
    prop.mesh.instanceMatrix.needsUpdate = true;
    return cutWorldY;
  };

  const resetArenaProps = () => {
    let rocksDirty = false;
    for (const rock of arenaRocks) {
      if (rock.sliced) {
        rock.sliced = false;
        rock.cutHeight = Infinity;
        rk.setMatrixAt(rock.idx, rock.origMatrix);
        rocksDirty = true;
      }
    }
    if (rocksDirty) rk.instanceMatrix.needsUpdate = true;

    const dirtyMeshes = new Set<THREE.InstancedMesh>();
    for (const p of arenaSmallProps) {
      if (p.sliced) {
        p.sliced = false;
        p.cutHeight = Infinity;
        p.mesh.setMatrixAt(p.idx, p.origMatrix);
        dirtyMeshes.add(p.mesh);
      }
    }
    dirtyMeshes.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
    });
    resetArenaTreesImpl();
  };

  // Mountains & Mist
  {
    const ph = Array.from({ length: 16 }, () => rnd() * 6.283);
    const rockT = mkTex((x, S) => {
      x.fillStyle = '#7a7d84';
      x.fillRect(0, 0, S, S);
      for (let i = 0; i < 1200; i++) {
        x.fillStyle = ['#5e626a', '#8f939c', '#4e5259', '#82868f'][i % 4];
        x.globalAlpha = 0.38;
        x.beginPath();
        x.arc(rnd() * S, rnd() * S, 1 + rnd() * 9, 0, 6.3);
        x.fill();
      }
      x.globalAlpha = 0.5;
      x.strokeStyle = '#43464d';
      for (let i = 0; i < 60; i++) {
        x.lineWidth = 1 + rnd() * 2;
        const y = rnd() * S;
        x.beginPath();
        x.moveTo(0, y);
        x.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 12, S * 0.6, y + (rnd() - 0.5) * 12, S, y);
        x.stroke();
      }
    }, 512, anisotropy);
    rockT.repeat.set(40, 5);

    const hf = (th: number, s: number) => {
      let n = 0;
      let a = 1;
      let tot = 0;
      [2, 3, 5, 8, 13, 21, 34, 55].forEach((k, i) => {
        n += a * Math.sin(k * th + ph[(i + s) % 16]);
        tot += a;
        a *= 0.62;
      });
      return n / tot;
    };
    const ss = (a: number, b: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const mtn = (Rb: number, Rt: number, Hmin: number, Hmax: number, seed: number, haze: number, N: number, Mseg: number, snowLine: number) => {
      const g = new THREE.CylinderGeometry(Rt, Rb, 1, N, Mseg, true);
      const p = g.attributes.position;
      const cols: number[] = [];
      const c = new THREE.Color();
      const forest = new THREE.Color(0x2e4e2a);
      const rock = new THREE.Color(0x646b7d);
      const rock2 = new THREE.Color(0x4b5368);
      const snow = new THREE.Color(0xc2d5ec);
      const hz = new THREE.Color(0x648cc2);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const th = Math.atan2(x, z);
        const t = y + 0.5;
        const h = Hmin + (Hmax - Hmin) * Math.pow((hf(th, seed) + 1) / 2, 1.35);
        const jit =
          Math.sin(th * 41 + t * 9) * Math.sin(th * 29 - t * 13 + 1) * 1.4 * (0.4 + t) +
          Math.abs(Math.sin(th * 60 + Math.sin(t * 6) * 2)) * -0.9 * t +
          Math.sin(th * 97 + t * 31) * Math.sin(th * 83 - t * 27) * 0.7 * (0.3 + t) +
          Math.sin(th * 157 + t * 47) * 0.4 * t -
          Math.abs(Math.sin(th * 23 + t * 11)) * 1.8 * Math.max(0, t - 0.25) -
          ((t * 12) % 1) * 0.65 * t;
        const r = Rb - (Rb - Rt) * Math.pow(t, 0.8) + jit;
        p.setXYZ(i, Math.sin(th) * r, t * h - 1.5 + Math.sin(th * 120 + t * 40) * 0.2 * t, Math.cos(th) * r);
        const nz = Math.sin(th * 37 + t * 15) * 0.5 + Math.sin(th * 91 - t * 22) * 0.3;
        const fline = 0.28 + 0.08 * nz;
        if (t < fline + 0.06) c.copy(forest).lerp(rock, ss(fline - 0.06, fline + 0.06, t));
        else c.copy(rock).lerp(rock2, 0.5 + 0.5 * Math.sin(t * 40 + nz * 3));
        c.lerp(snow, ss(snowLine - 0.04 + 0.05 * nz, snowLine + 0.04 + 0.05 * nz, t) * 0.78);
        c.multiplyScalar(0.82 + 0.18 * Math.abs(Math.sin(th * 55 + t * 8)) + 0.1 * Math.sin(t * 120 + nz * 5));
        if (t > 0.55) c.lerp(snow, ss(0.65, 0.98, nz * 0.5 + 0.5 + (t - 0.55) * 0.5) * 0.16);
        c.lerp(hz, haze);
        cols.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.computeVertexNormals();
      return g;
    };

    const mm = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: rockT,
      bumpMap: rockT,
      bumpScale: 2.2,
      emissive: new THREE.Color(0x284370),
      emissiveIntensity: 0.48,
      roughness: 0.96,
      side: THREE.DoubleSide,
      fog: false,
    });
    const m2 = new THREE.Mesh(mtn(132, 112, 24, 48, 0, 0.28, 384, 60, 0.78), mm);
    const m3 = new THREE.Mesh(mtn(146, 126, 34, 60, 5, 0.48, 320, 40, 0.68), mm);
    m2.frustumCulled = m3.frustumCulled = false;
    scene.add(m2, m3);

    const mist = mkTex((x, S) => {
      const g = x.createLinearGradient(0, S, 0, 0);
      g.addColorStop(0, '#769bc466');
      g.addColorStop(1, '#769bc400');
      x.fillStyle = g;
      x.fillRect(0, 0, S, S);
    }, 128, anisotropy);
    const mi = new THREE.Mesh(
      new THREE.CylinderGeometry(110, 110, 20, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: mist, color: 0x6c8fb8, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, fog: false })
    );
    mi.position.y = 10;
    mi.frustumCulled = false;
    scene.add(mi);
  }

  // Dynamic spell light
  const sl = new THREE.PointLight(0xffffff, 0, 14);
  scene.add(sl);

  // Player Camera Group, Wizard Model & Staff
  const camGroup = new THREE.Group();
  camGroup.position.set(0, 1.6, 8);
  const mdl = new THREE.Group();
  mdl.position.y = -1.6;

  const gold = new THREE.MeshPhysicalMaterial({
    color: 0xe8c156,
    metalness: 0.9,
    roughness: 0.17,
    anisotropy: 0.65,
    emissive: 0x3b2900,
    envMapIntensity: 1.5,
  });
  const silver = new THREE.MeshPhysicalMaterial({
    color: 0xdce6f2,
    metalness: 0.92,
    roughness: 0.15,
    anisotropy: 0.65,
    envMapIntensity: 1.5,
  });
  const gm2 = new THREE.MeshPhysicalMaterial({
    color: 0x8a6832,
    roughness: 0.32,
    metalness: 0.58,
    envMapIntensity: 1.2,
  });

  const playerHuman = buildHumanCharacter({
    facing: 'negZ',
    headgear: 'wizard_hat',
    hasBeard: true,
    beardLength: 'short',
    hasShoulderPads: true,
    anisotropy,
    palette: {
      skinHex: 0xeab89b,
      skinTint: '#eab89b',
      skinShadow: '#c78a6a',
      hairHex: 0x4f3a2e,
      hairColor: '#4f3a2e',
      eyeIrisHex: 0x3b82f6,
      tunicBase: '#2c3168',
      tunicDark: '#1d204a',
      tunicLight: '#3f458c',
      coatBase: '#51559b',
      coatDark: '#393d7a',
      coatLight: '#6e73bf',
      pantsColor: '#2c2320',
      bootColor: '#3a2b20',
      trimHex: 0xe6be4f,
      accentHex: 0xc92a2a,
      emissiveAccentHex: 0x601010,
    },
  });
  mdl.add(playerHuman.root);

  const wlg: THREE.Mesh[] = [];
  const wbt: THREE.Mesh[] = [];
  const wcf: THREE.Mesh[] = [];
  const wla: THREE.Mesh | undefined = undefined;
  const wlh: THREE.Mesh | undefined = undefined;
  const cloak2 = playerHuman.cloak;
  const htip = playerHuman.htip;
  const beard = playerHuman.beard ?? undefined;

  const shd = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: getSoftShadowTexture(anisotropy),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  shd.rotation.x = -Math.PI / 2;
  shd.position.y = 0.03;
  shd.visible = false;
  scene.add(shd);

  // Staff builder
  const wand = new THREE.Group();
  wand.position.set(0.32, -0.3, -0.6);
  wand.rotation.set(-0.1, 0, 0);

  const tip: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
    new THREE.SphereGeometry(0.11, 24, 18),
    new THREE.MeshPhysicalMaterial({
      color: 0xc4b5fd,
      emissive: 0x7c5cff,
      emissiveIntensity: 1.05,
      flatShading: true,
      roughness: 0.1,
      clearcoat: 1.0,
      iridescence: 0.55,
      envMapIntensity: 1.6,
    })
  );
  const tg2 = glowSprite(0xa78bfa, 0.9);
  tg2.scale.setScalar(0.35);
  tip.add(tg2);

  const ob = [0, 1, 2].map(() => {
    const o = glowSprite(0xc4b5fd, 0.9);
    o.scale.setScalar(0.07);
    return o;
  });

  const wood2 = mkTex((x, S) => {
    x.fillStyle = '#3a2519';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) {
      x.strokeStyle = ['#2a1a10', '#523420', '#1f130b'][i % 3];
      x.globalAlpha = 0.6;
      x.lineWidth = 1.5 + rnd() * 4.5;
      const px = rnd() * S;
      x.beginPath();
      x.moveTo(px, 0);
      x.bezierCurveTo(px + 14, S * 0.3, px - 14, S * 0.6, px + 5, S);
      x.stroke();
    }
  }, 512, anisotropy);

  const frostT = mkTex((x, S) => {
    const g = x.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, '#aab8c8');
    g.addColorStop(0.5, '#eef6ff');
    g.addColorStop(1, '#8fa3b8');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    x.strokeStyle = '#6a88a8';
    x.lineWidth = 3;
    x.globalAlpha = 0.6;
    for (let i = -S; i < S * 2; i += 36) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i + S, S);
      x.stroke();
    }
  }, 512, anisotropy);

  const arcT = mkTex((x, S) => {
    x.fillStyle = '#241438';
    x.fillRect(0, 0, S, S);
    x.strokeStyle = '#e0b84a';
    x.lineWidth = 3.5;
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 10; r++) {
        const px = (c * S) / 6 + S / 12;
        const py = (r * S) / 10 + S / 20;
        const t = (c * 7 + r * 3) % 4;
        x.beginPath();
        if (t === 0) {
          x.moveTo(px - 10, py);
          x.lineTo(px + 10, py);
          x.moveTo(px, py - 14);
          x.lineTo(px, py + 14);
        } else if (t === 1) {
          x.arc(px, py, 10, 0, 6.3);
        } else if (t === 2) {
          x.moveTo(px - 10, py + 12);
          x.lineTo(px, py - 12);
          x.lineTo(px + 10, py + 12);
        } else {
          x.moveTo(px - 10, py - 10);
          x.lineTo(px + 10, py + 10);
          x.moveTo(px + 10, py - 10);
          x.lineTo(px - 10, py + 10);
        }
        x.stroke();
      }
    }
  }, 512, anisotropy);

  const orbT = mkTex((x, S) => {
    x.fillStyle = '#8a2230';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 480; i++) {
      x.fillStyle = ['#ff6b3d', '#c92a2a', '#ffb347', '#5a0f1a'][i % 4];
      x.globalAlpha = 0.4;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 4 + rnd() * 20, 0, 6.3);
      x.fill();
    }
  }, 512, anisotropy);

  let OY = 1.35;
  let SR = 0.2;
  let SA: ((dt: number) => void) | null = null;
  let SI = 0;

  const buildStaff = (i: number) => {
    SI = i;
    SA = null;
    while (wand.children.length) wand.remove(wand.children[0]);
    const A = <T extends THREE.Object3D>(o: T): T => {
      wand.add(o);
      return o;
    };
    const Mh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      return A(o);
    };
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
    const col = [0x8a2230, 0x2e9e4a, 0x9fd8ff, 0xb48cff][i];
    const em = [0x8a1a1a, 0x1f8a38, 0x4aa8ff, 0x8a5cff][i];
    const poleM = [
      std({ map: wood2, normalMap: arenaMaps.woodNormal, roughness: 0.72 }),
      std({ map: barkTex, bumpMap: barkTex, bumpScale: 1.5, roughness: 0.96 }),
      std({ map: frostT, roughness: 0.26, metalness: 0.45 }),
      std({ map: arcT, roughness: 0.5 }),
    ][i];

    if (i === 1) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 24; k++) {
        pts.push(new THREE.Vector3(Math.sin(k * 0.8) * 0.035, -1.3 + k * 0.1, Math.cos(k * 0.8) * 0.035));
      }
      A(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.05, 10), poleM));
    } else {
      Mh(new THREE.CylinderGeometry(0.038, 0.046, 2.4, 16), poleM, 0, -0.1, 0);
    }

    Mh(new THREE.ConeGeometry(0.045, 0.2, 10), i === 2 ? silver : i === 1 ? poleM : gold, 0, -1.4, 0).rotation.x = Math.PI;

    if (i === 0) {
      // Phoenix Ember Cradle: Sculpted curved talons cradling blazing shader core
      const collar = Mh(new THREE.CylinderGeometry(0.095, 0.052, 0.14, 14), gold, 0, 1.12, 0);
      collar.castShadow = false;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(a) * 0.07, 1.14, Math.sin(a) * 0.07),
          new THREE.Vector3(Math.cos(a) * 0.22, 1.32, Math.sin(a) * 0.22),
          new THREE.Vector3(Math.cos(a) * 0.15, 1.62, Math.sin(a) * 0.15),
          new THREE.Vector3(Math.cos(a) * 0.04, 1.78, Math.sin(a) * 0.04),
        ]);
        A(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.019, 7), gold));
      }
      Mh(new THREE.OctahedronGeometry(0.09), gold, 0, 1.05, 0).scale.y = 1.45;
      Mh(new THREE.OctahedronGeometry(0.085), gold, 0, 1.76, 0).scale.y = 1.5;
      const fireCorona = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 16, 12),
        createFirePlasmaMaterial(0xfef08a, 0xea580c, 0.56)
      );
      fireCorona.position.y = 1.35;
      A(fireCorona);
    }

    if (i === 1) {
      for (let k = 0; k < 4; k++) {
        const a = k * 1.571;
        const p = [
          [0, 1, 0],
          [Math.cos(a) * 0.16, 1.2, Math.sin(a) * 0.16],
          [Math.cos(a + 0.6) * 0.21, 1.45, Math.sin(a + 0.6) * 0.21],
          [Math.cos(a + 1.2) * 0.1, 1.72, Math.sin(a + 1.2) * 0.1],
        ].map((v) => new THREE.Vector3(v[0], v[1], v[2]));
        A(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 24, 0.025, 6), poleM));
        p.slice(1).forEach((v, j) => {
          const lf = Mh(
            j === 2 ? new THREE.ConeGeometry(0.042, 0.11, 5) : new THREE.SphereGeometry(1, 8, 6),
            std({ color: j === 2 ? 0xff8fb8 : 0x3fae4f, roughness: 0.72 }),
            v.x,
            v.y,
            v.z
          );
          if (j !== 2) lf.scale.set(0.07, 0.018, 0.035);
          lf.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        });
      }
      const bioAura = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 14, 12),
        createFresnelPlasmaMaterial(0x16a34a, 0xbef264, 0.45, 2.0, true)
      );
      bioAura.position.y = 1.38;
      A(bioAura);
    }

    let frostRing: THREE.Group | null = null;
    if (i === 2) {
      const ic = createIceCrystalMaterial(0x38bdf8, 0xe0f2fe, 0.82);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.571;
        Mh(new THREE.ConeGeometry(0.03, 0.3, 6), silver, Math.cos(a) * 0.08, 1.2, Math.sin(a) * 0.08).rotation.set(
          Math.sin(a) * 0.5,
          0,
          -Math.cos(a) * 0.5
        );
      }
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047;
        Mh(createSculptedCrystalSpireGeo(0.044, 0.34), ic, Math.cos(a) * 0.13, 1.38, Math.sin(a) * 0.13).rotation.set(
          Math.sin(a) * 0.6,
          0,
          -Math.cos(a) * 0.6
        );
      }
      frostRing = new THREE.Group();
      frostRing.position.y = 1.45;
      A(frostRing);
      for (let k = 0; k < 4; k++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.044), ic);
        s.scale.set(0.75, 1.45, 0.75);
        s.position.set(Math.cos(k * 1.571) * 0.3, Math.sin(k * 2.3) * 0.1, Math.sin(k * 1.571) * 0.3);
        frostRing.add(s);
      }
    }

    let arcRing: THREE.Group | null = null;
    if (i === 3) {
      Mh(new THREE.TorusGeometry(0.2, 0.035, 10, 32, Math.PI * 1.5), gold, 0, 1.38, 0).rotation.z = -1.25 * Math.PI;
      Mh(new THREE.OctahedronGeometry(0.07), gold, 0, 1.72, 0).scale.set(0.6, 1.8, 0.6);
      arcRing = new THREE.Group();
      arcRing.position.y = 1.4;
      A(arcRing);
      [0.5, -0.5].forEach((t) => {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.01, 6, 40), gold);
        r.rotation.x = 1.2;
        r.rotation.z = t;
        arcRing!.add(r);
      });
    }

    tip.geometry.dispose();
    tip.geometry = [
      new THREE.SphereGeometry(0.11, 24, 18),
      new THREE.SphereGeometry(0.1, 24, 18),
      new THREE.OctahedronGeometry(0.13),
      new THREE.SphereGeometry(0.1, 24, 18),
    ][i];
    tip.scale.set(i === 2 ? 0.9 : 1, i === 2 ? 1.9 : 1, i === 2 ? 0.9 : 1);
    OY = [1.35, 1.38, 1.45, 1.4][i];
    SR = [0.2, 0.22, 0.26, 0.3][i];
    tip.position.set(0, OY, 0);
    tip.rotation.set(0, 0, 0);
    const tipMat = tip.material as THREE.MeshStandardMaterial;
    tipMat.map = i === 0 ? orbT : null;
    tipMat.color.set(i === 0 ? 0xffffff : col);
    tipMat.emissive.set(em);
    tipMat.needsUpdate = true;
    tg2.material.color.set(col);

    // Staff charm & decorative accents
    const rm = i === 2 ? silver : i === 1 ? std({ color: 0x2a3a1a, roughness: 1 }) : gold;
    const sw: THREE.Object3D[] = [];
    let spin: THREE.Group | null = null;
    Mh(
      new THREE.CylinderGeometry(0.054, 0.054, 0.46, 18),
      std({
        map: createLeatherTex('#3a2616', '#5a3d26'),
        normalMap: leatherMapsShared.normalMap,
        roughnessMap: leatherMapsShared.roughnessMap,
        roughness: 0.68,
      }),
      0,
      0.02,
      0
    );
    [-0.18, 0, 0.2].forEach((y) => {
      Mh(new THREE.TorusGeometry(0.056, 0.008, 6, 18), rm, 0, y, 0).rotation.x = Math.PI / 2;
    });

    const ch = new THREE.Group();
    ch.position.set(0.05, 0.62, 0);
    A(ch);
    const cmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), std({ color: 0x2a1a10 }));
    cmMesh.position.y = -0.1;
    ch.add(cmMesh);
    [-0.07, -0.13].forEach((y, k) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), std({ color: [col, 0xe0b84a][k] }));
      b.position.y = y;
      ch.add(b);
    });
    const fe = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), std({ color: [0xc92a2a, 0x6fbf4a, 0xdff3ff, 0xb48cff][i], roughness: 0.7 }));
    fe.scale.set(0.035, 0.14, 0.01);
    fe.position.y = -0.27;
    ch.add(fe);

    if (i === 0) {
      for (let k = 0; k < 2; k++) {
        const r = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.55), std({ color: 0xa3202e, side: THREE.DoubleSide, roughness: 0.8 }));
        r.geometry.translate(0, -0.275, 0);
        r.position.set(k ? 0.06 : -0.06, 1.12, k ? 0.03 : -0.03);
        A(r);
        sw.push(r);
      }
      Mh(new THREE.TorusGeometry(0.16, 0.012, 6, 32), gold, 0, 1.35, 0);
    } else if (i === 1) {
      const hv: THREE.Vector3[] = [];
      for (let k = 0; k <= 60; k++) {
        const a = k * 0.45;
        hv.push(new THREE.Vector3(Math.cos(a) * 0.062, -1 + k * 0.027, Math.sin(a) * 0.062));
      }
      A(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hv), 120, 0.01, 5), std({ color: 0x3a7a2a, roughness: 0.9 })));
      for (let k = 0; k < 60; k += 5) {
        const a = k * 0.45;
        const lf = Mh(new THREE.SphereGeometry(1, 8, 6), std({ color: 0x4fb04a, roughness: 0.8 }), Math.cos(a) * 0.08, -1 + k * 0.027, Math.sin(a) * 0.08);
        lf.scale.set(0.05, 0.012, 0.025);
        lf.rotation.y = -a;
      }
    } else if (i === 2) {
      const ic2 = std({ color: 0xdff3ff, emissive: 0x3a8fd0, emissiveIntensity: 0.4, transparent: true, opacity: 0.85, flatShading: true });
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047;
        Mh(new THREE.ConeGeometry(0.015, 0.2, 5), ic2, Math.cos(a) * 0.1, 1.08, Math.sin(a) * 0.1).rotation.x = Math.PI;
      }
      for (let k = 0; k < 3; k++) {
        Mh(new THREE.BoxGeometry(0.3, 0.025, 0.025), ic2, 0, 1.98, 0).rotation.z = k * 1.047;
      }
      Mh(new THREE.TorusGeometry(0.065, 0.012, 8, 16), silver, 0, 1.12, 0).rotation.x = Math.PI / 2;
    } else if (i === 3) {
      [-1, 1].forEach((s) => {
        const g = new THREE.Group();
        g.position.set(s * 0.13, 1.2, 0);
        A(g);
        for (let j = 0; j < 5; j++) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), gold);
          b.position.y = -0.04 - j * 0.04;
          g.add(b);
        }
        const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), gold);
        st.position.y = -0.27;
        st.scale.set(0.7, 1.3, 0.7);
        g.add(st);
        sw.push(g);
      });
      spin = new THREE.Group();
      spin.position.y = 1.4;
      A(spin);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.571;
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.02), std({ map: arcT, emissive: 0x4a2a8a, emissiveIntensity: 0.6, roughness: 0.5 }));
        s.position.set(Math.cos(a) * 0.42, Math.sin(k * 2) * 0.05, Math.sin(a) * 0.42);
        s.rotation.y = -a + 1.571;
        spin.add(s);
      }
    }

    SA = (dt: number) => {
      if (frostRing) frostRing.rotation.y += dt * 1.2;
      if (arcRing) {
        arcRing.rotation.y += dt * 1.4;
        arcRing.rotation.x = Math.sin(performance.now() * 0.001) * 0.2;
      }
      const t = performance.now() * 0.002;
      ch.rotation.z = Math.sin(t) * 0.15;
      sw.forEach((o, j) => {
        o.rotation.x = Math.sin(t * 1.3 + j) * 0.2;
      });
      if (spin) spin.rotation.y += dt * 0.6;
    };

    A(tip);
    ob.forEach((o) => {
      o.material.color.set(col);
      A(o);
    });
  };

  camGroup.add(wand, mdl);
  scene.add(camGroup);

  // Seamless Procedural Noise-Driven Elemental Textures
  const fireTex = createProceduralSurfaceTexture('fire', 256, anisotropy, 1, 1);
  const windTex = createProceduralSurfaceTexture('wind', 256, anisotropy, 1, 1);
  const waterTex = createProceduralSurfaceTexture('water', 256, anisotropy, 1, 1);
  const earthTex = createProceduralSurfaceTexture('earth', 256, anisotropy, 1, 1);
  const iceTex = createProceduralSurfaceTexture('ice', 256, anisotropy, 1, 1);

  const mudTex = mkTex((x, S) => {
    x.fillStyle = '#472f1e';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 620; i++) {
      x.fillStyle = ['#2a1b11', '#69472c', '#382517', '#7d5b39'][i % 4];
      x.globalAlpha = 0.45;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 4 + rnd() * 24, 0, 6.3);
      x.fill();
    }
    x.strokeStyle = '#8b6641';
    x.lineWidth = 2.4;
    for (let i = 0; i < 24; i++) {
      x.globalAlpha = 0.25;
      const y = rnd() * S;
      x.beginPath();
      x.moveTo(0, y);
      x.bezierCurveTo(S * 0.35, y + 30, S * 0.7, y - 30, S, y);
      x.stroke();
    }
    x.globalAlpha = 1;
  }, 512, anisotropy);

  const mudBubbleTex = mkTex((x, S) => {
    x.fillStyle = '#4a3220';
    x.fillRect(0, 0, S, S);
    for (let i = 0; i < 650; i++) {
      x.fillStyle = ['#2e1f14', '#6b4a2e', '#3b2819', '#7a5a3a'][i % 4];
      x.globalAlpha = 0.42;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 4 + rnd() * 28, 0, 6.3);
      x.fill();
    }
    for (let i = 0; i < 48; i++) {
      const cx = rnd() * S;
      const cy = rnd() * S;
      const r = 5 + rnd() * 14;
      const bg = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 1, cx, cy, r);
      bg.addColorStop(0, '#f3d9b8cc');
      bg.addColorStop(0.5, '#7a5a3a88');
      bg.addColorStop(1, '#24170e99');
      x.globalAlpha = 0.9;
      x.fillStyle = bg;
      x.beginPath();
      x.arc(cx, cy, r, 0, 6.3);
      x.fill();
      x.strokeStyle = '#e7c69d';
      x.lineWidth = 2;
      x.stroke();
    }
    x.globalAlpha = 1;
  }, 512, anisotropy);

  const steamTex = mkTex((x, S) => {
    for (let i = 0; i < 36; i++) {
      const cx = S / 2 + (rnd() - 0.5) * S * 0.38;
      const cy = S / 2 + (rnd() - 0.5) * S * 0.38;
      const r = S * (0.1 + rnd() * 0.2);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(241, 245, 249, 0.55)');
      g.addColorStop(0.6, 'rgba(203, 213, 225, 0.24)');
      g.addColorStop(1, 'rgba(203, 213, 225, 0)');
      x.fillStyle = g;
      x.fillRect(0, 0, S, S);
    }
  }, 512, anisotropy);

  const smokeTex = mkTex((x, S) => {
    for (let i = 0; i < 42; i++) {
      const cx = S / 2 + (rnd() - 0.5) * S * 0.42;
      const cy = S / 2 + (rnd() - 0.5) * S * 0.42;
      const r = S * (0.12 + rnd() * 0.22);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, i % 3 ? 'rgba(148, 163, 184, 0.72)' : 'rgba(100, 116, 139, 0.72)');
      g.addColorStop(0.65, 'rgba(51, 65, 85, 0.38)');
      g.addColorStop(1, 'rgba(30, 41, 59, 0)');
      x.fillStyle = g;
      x.fillRect(0, 0, S, S);
    }
  }, 512, anisotropy);

  const bhTex = createProceduralSurfaceTexture('void', 256, anisotropy, 1, 1);

  const mkRoot = (pts: THREE.Vector3[], r: number) => {
    const c = new THREE.CatmullRomCurve3(pts);
    const T = 30;
    const Rr = 6;
    const g = new THREE.TubeGeometry(c, T, r, Rr, false);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i <= T; i++) {
      const ct = c.getPointAt(i / T);
      const s = 1 - 0.82 * (i / T);
      for (let j = 0; j <= Rr; j++) {
        const k = i * (Rr + 1) + j;
        v.fromBufferAttribute(p, k).sub(ct).multiplyScalar(s).add(ct);
        p.setXYZ(k, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 2, roughness: 0.95 })
    );
    m.castShadow = true;
    g.setDrawRange(0, 0);
    return m;
  };

  buildStaff(0);

  // Shared embroidered textures for Ally vs Enemy team robes
  const enemyClothCoat = createClothTex('#8b1e2e', '#651220', '#b82a3e', 2, '#e6be4f');
  const enemyClothRobe = createClothTex('#9b2234', '#721524', '#c53248', 2);
  const allyClothCoat = createClothTex('#1e40af', '#172554', '#3b82f6', 2, '#cbd5e1');
  const allyClothRobe = createClothTex('#1d4ed8', '#1e3a8a', '#60a5fa', 2);

  const createRemoteRig = (): RemoteWizardRig => {
    const root = new THREE.Group();
    root.visible = false;

    const human = buildHumanCharacter({
      facing: 'negZ',
      headgear: 'wizard_hat',
      hasBeard: true,
      beardLength: 'short',
      hasShoulderPads: true,
      anisotropy,
      palette: {
        skinHex: 0xe6b497,
        skinTint: '#e6b497',
        skinShadow: '#c18565',
        hairHex: 0x3b2c25,
        hairColor: '#3b2c25',
        eyeIrisHex: 0xfb7185,
        tunicBase: '#9b2234',
        tunicDark: '#721524',
        tunicLight: '#c53248',
        coatBase: '#8b1e2e',
        coatDark: '#651220',
        coatLight: '#b82a3e',
        pantsColor: '#2c2220',
        bootColor: '#33241a',
        trimHex: 0xe6be4f,
        accentHex: 0xfb7185,
      },
    });
    const rwMdl = human.root;
    root.add(rwMdl);

    const remoteStaff = buildEnemyMageStaff(0xfb7185, false, {
      woodTex,
      woodNormal: arenaMaps.woodNormal,
    });
    human.staffMount.add(remoteStaff.group);
    const tipMat = remoteStaff.orbMat;
    const tip = remoteStaff.orbMesh;
    const charge = glowSprite(0xfb7185, 0.9);
    charge.scale.setScalar(0.8);
    charge.visible = false;
    tip.add(charge);

    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 24, 18),
      createHexShieldMaterial(0x34d399, 0xa7f3d0, 0.56)
    );
    shield.position.y = 1.2;
    shield.visible = false;
    root.add(shield);

    const remoteDragonRig = buildFireDragonModel({
      fireTex,
      magmaTex: magmaCrackTex,
      withLight: false,
    });
    const dragon = remoteDragonRig.group;
    dragon.visible = false;
    dragon.position.y = -0.35;
    root.add(dragon);
    const wingR = remoteDragonRig.wingR;
    const wingL = remoteDragonRig.wingL;

    const setTeamStyle = (isAlly: boolean) => {
      human.coatMat.map = isAlly ? allyClothCoat : enemyClothCoat;
      human.tunicMat.map = isAlly ? allyClothRobe : enemyClothRobe;
      human.coatMat.sheenColor.setHex(isAlly ? 0x60a5fa : 0xb82a3e);
      human.tunicMat.sheenColor.setHex(isAlly ? 0x93c5fd : 0xc53248);
      human.coatMat.needsUpdate = true;
      human.tunicMat.needsUpdate = true;
      human.accentMat.color.setHex(isAlly ? 0x60a5fa : 0xfb7185);
      human.accentMat.emissive.setHex(isAlly ? 0x2563eb : 0xe11d48);
      human.eyeIrisMat.map = getIrisTexture(isAlly ? 0x3b82f6 : 0xf43f5e, anisotropy);
      human.eyeIrisMat.needsUpdate = true;
      tipMat.color.setHex(isAlly ? 0x60a5fa : 0xfb7185);
      tipMat.emissive.setHex(isAlly ? 0x2563eb : 0xe11d48);
      charge.material.color.setHex(isAlly ? 0x60a5fa : 0xfb7185);
    };

    scene.add(root);
    return {
      root,
      mdl: rwMdl,
      human,
      tip,
      tipMat,
      charge,
      shield,
      dragon,
      wingR,
      wingL,
      htip: human.htip,
      cloak: human.cloak,
      beard: human.beard ?? undefined,
      coatMat: human.coatMat,
      robeMat: human.tunicMat,
      robe2Mat: human.coatMat,
      legs: [],
      boots: [],
      cuffs: [],
      setTeamStyle,
    };
  };

  const remoteRigs: RemoteWizardRig[] = [createRemoteRig(), createRemoteRig(), createRemoteRig()];
  const primaryRig = remoteRigs[0];

  let waveVariantCounter = 0;
  const WAVE_SKIN_TONES = [
    { hex: 0xebb89c, tint: '#ebb89c', shadow: '#c88d6e' },
    { hex: 0xc98b63, tint: '#c98b63', shadow: '#9c623f' },
    { hex: 0xf1c7ae, tint: '#f1c7ae', shadow: '#cf9b7c' },
    { hex: 0x8f593c, tint: '#8f593c', shadow: '#663c24' },
  ];
  const WAVE_HAIR_TONES = [
    { hex: 0x2e211b, css: '#2e211b' },
    { hex: 0x5c3a21, css: '#5c3a21' },
    { hex: 0x1a1a22, css: '#1a1a22' },
    { hex: 0xa6a8b3, css: '#a6a8b3' },
  ];

  const createWaveEnemyRig = (accentHex: number, isBoss = false, role: WaveEnemyRole = 'caster'): WaveEnemyRig => {
    const vIdx = waveVariantCounter++;
    const skin = WAVE_SKIN_TONES[vIdx % WAVE_SKIN_TONES.length];
    const hair = WAVE_HAIR_TONES[(vIdx + (isBoss ? 3 : 0)) % WAVE_HAIR_TONES.length];
    const headgearOptions: HeadgearStyle[] = ['hood', 'circlet', 'wizard_hat'];
    const headgear: HeadgearStyle = isBoss ? 'hood_crown' : role === 'sniper' ? 'circlet' : role === 'shield' ? 'hood' : headgearOptions[vIdx % headgearOptions.length];

    const accentColor = new THREE.Color(accentHex);
    const coatBaseC = accentColor.clone().multiplyScalar(0.55);
    const coatDarkC = accentColor.clone().multiplyScalar(0.32);
    const coatLightC = accentColor.clone().lerp(new THREE.Color(0xffffff), 0.16);
    const tunicBaseC = accentColor.clone().multiplyScalar(0.38);
    const tunicDarkC = accentColor.clone().multiplyScalar(0.22);
    const tunicLightC = accentColor.clone().multiplyScalar(0.62);

    const root = new THREE.Group();
    const human = buildHumanCharacter({
      facing: 'posZ',
      headgear,
      hasBeard: isBoss || vIdx % 2 === 1,
      beardLength: isBoss ? 'medium' : 'short',
      hasShoulderPads: isBoss || role === 'shield' || vIdx % 2 === 0,
      scale: isBoss ? 1.2 : role === 'shield' ? 1.08 : role === 'dasher' ? 0.96 : 1.02,
      anisotropy,
      palette: {
        skinHex: skin.hex,
        skinTint: skin.tint,
        skinShadow: skin.shadow,
        hairHex: hair.hex,
        hairColor: hair.css,
        eyeIrisHex: accentHex,
        tunicBase: '#' + tunicBaseC.getHexString(),
        tunicDark: '#' + tunicDarkC.getHexString(),
        tunicLight: '#' + tunicLightC.getHexString(),
        coatBase: '#' + coatBaseC.getHexString(),
        coatDark: '#' + coatDarkC.getHexString(),
        coatLight: '#' + coatLightC.getHexString(),
        pantsColor: '#221c24',
        bootColor: '#2b1e16',
        trimHex: isBoss ? 0xe6be4f : role === 'shield' ? 0x5eead4 : role === 'sniper' ? 0x7dd3fc : 0xcbd5e1,
        accentHex,
        emissiveAccentHex: accentHex,
      },
    });
    root.add(human.root);

    const waveStaff = buildEnemyMageStaff(accentHex, isBoss, {
      woodTex,
      woodNormal: arenaMaps.woodNormal,
    });
    human.staffMount.add(waveStaff.group);

    let shieldMesh: THREE.Mesh | undefined;
    if (role === 'shield' || isBoss) {
      const sGeo = new THREE.CylinderGeometry(isBoss ? 1.45 : 1.12, isBoss ? 1.45 : 1.12, isBoss ? 2.1 : 1.8, 18, 1, true, -0.95, 1.9);
      const sMat = new THREE.MeshStandardMaterial({
        color: isBoss ? 0xfb7185 : 0x2dd4bf,
        emissive: isBoss ? 0xe11d48 : 0x14b8a6,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.36,
        roughness: 0.15,
        metalness: 0.4,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      shieldMesh = new THREE.Mesh(sGeo, sMat);
      shieldMesh.position.set(0, isBoss ? 1.4 : 1.18, isBoss ? 0.3 : 0.2);
      root.add(shieldMesh);
    }

    if (role === 'sniper') {
      const haloGeo = new THREE.TorusGeometry(0.46, 0.045, 8, 24);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.9,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(0, 2.38, 0.18);
      root.add(halo);
    } else if (role === 'dasher') {
      const wingGeo = new THREE.ConeGeometry(0.18, 0.95, 4);
      const wingMat = new THREE.MeshStandardMaterial({
        color: 0xa3e635,
        emissive: 0x65a30d,
        emissiveIntensity: 0.7,
        roughness: 0.35,
        metalness: 0.3,
      });
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.set(-0.56, 1.55, -0.24);
      leftWing.rotation.set(-0.45, 0, 0.92);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(0.56, 1.55, -0.24);
      rightWing.rotation.set(-0.45, 0, -0.92);
      root.add(leftWing, rightWing);
    }

    const waveAuraRig = buildWaveAuraRig(accentHex, isBoss);
    const aura = glowSprite(accentHex, isBoss ? 0.42 : 0.22);
    aura.scale.set(isBoss ? 3.0 : 2.1, isBoss ? 3.8 : 2.7, 1);
    aura.position.y = 1.45;
    root.add(waveAuraRig.group, aura);
    scene.add(root);

    const disposeTexSafe = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && (m === human.coatMat || m === human.tunicMat)) {
        std.map.dispose();
      }
      m.dispose();
    };

    return {
      root,
      human,
      bodyMat: human.coatMat,
      aura,
      shieldMesh,
      dispose: () => {
        scene.remove(root);
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          const mat = m.material;
          if (Array.isArray(mat)) mat.forEach(disposeTexSafe);
          else if (mat) disposeTexSafe(mat);
        });
      },
    };
  };

  void animateHumanRig;

  return {
    scene,
    pl,
    sl,
    en,
    bm,
    practiceDummy,
    bossHuman,
    bossCrown,
    bossEyes,
    bossAura,
    bossStaffGlow,
    camGroup,
    mdl,
    playerHuman,
    wand,
    tip,
    tg2,
    ob,
    shd,
    sg,
    cg,
    pollen,
    grassGroup,
    grassBase,
    gUni,
    glowTex,
    cloudT,
    fireTex,
    windTex,
    waterTex,
    earthTex,
    iceTex,
    mudTex,
    mudBubbleTex,
    steamTex,
    smokeTex,
    barkTex,
    stoneTex,
    runeEmissiveTex,
    shTex,
    bhTex,
    flames,
    banners,
    wlg,
    wbt,
    wcf,
    wla,
    wlh,
    cloak2,
    htip,
    beard,
    buildStaff,
    getStaffState: () => ({ oy: OY, sr: SR, anim: SA, idx: SI }),
    glowSprite,
    mkRoot,
    arenaRocks,
    arenaTrees,
    arenaSmallProps,
    sliceArenaRock,
    sliceArenaTree: sliceArenaTreeImpl,
    sliceArenaSmallProp,
    resetArenaProps,
    remoteRigs,
    createWaveEnemyRig,
    remoteWizard: primaryRig.root,
    rwMdl: primaryRig.mdl,
    rTip: primaryRig.tip,
    rTipMat: primaryRig.tipMat,
    rCharge: primaryRig.charge,
    rShield: primaryRig.shield,
    rDragon: primaryRig.dragon,
    rWingR: primaryRig.wingR,
    rWingL: primaryRig.wingL,
    rHtip: primaryRig.htip,
    rCloak: primaryRig.cloak,
    rBeard: primaryRig.beard,
    rCoatMat: primaryRig.coatMat,
    rRobe: primaryRig.robeMat,
    rRobe2: primaryRig.robe2Mat,
    rwLegs: primaryRig.legs,
    rwBoots: primaryRig.boots,
    rwCuffs: primaryRig.cuffs,
  };
}
