import * as THREE from 'three';
import {
  createAbyssalWhirlpoolMaterial,
  createBlackHoleAccretionMaterial,
  createBlackHoleEventHorizonMaterial,
  createBlackHoleStreamRibbonMaterial,
  createCracklingBeamFinMaterial,
  createEnergyBeamMaterial,
  createFirePlasmaMaterial,
  createFireTornadoFunnelMaterial,
  createFireTornadoGroundShaderMaterial,
  createFireTornadoRibbonMaterial,
  createFresnelPlasmaMaterial,
  createGraveAbyssGroundMaterial,
  createGraveArmMaterial,
  createGraveSoulRibbonMaterial,
  createIceCrystalMaterial,
  createLeviathanScaleMaterial,
  createLeviathanWaterSpoutMaterial,
  createLivingRootBarkMaterial,
  createMeteoricBeamCoreMaterial,
  createMeteoricImpactVortexMaterial,
  createMeteoricSheathRibbonMaterial,
  createRootGroundVortexMaterial,
  createRootSapRibbonMaterial,
  createSkyLaunchColumnMaterial,
  createSkyLaunchGroundDiscMaterial,
  createSkyLaunchRibbonMaterial,
  createSolarCoronaMaterial,
  createSolarPhotosphereMaterial,
  createSolarProminenceMaterial,
  createTectonicMagmaVeinMaterial,
  createTectonicRunicArmorMaterial,
  createTectonicShockwaveMaterial,
  createWaterCausticMaterial,
  createWindShearMaterial,
} from './shaders';

// ==================== SCULPTED ELEMENTAL PROJECTILE GEOMETRIES ====================

export function createSculptedFireGeo(radius = 0.55): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 11 + v.y * 7) * 0.11 +
      Math.cos(v.z * 9 - v.x * 5) * 0.09 +
      Math.sin(v.y * 15) * 0.05;
    // Slight forward teardrop elongation along -Z / +Z flow
    v.multiplyScalar(1 + n);
    if (v.z > 0) v.z *= 1.32;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedIceGeo(radius = 0.16, length = 1.6): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, -length * 0.45),
    new THREE.Vector2(radius * 0.55, -length * 0.35),
    new THREE.Vector2(radius * 1.0, -length * 0.12),
    new THREE.Vector2(radius * 0.85, length * 0.18),
    new THREE.Vector2(radius * 0.45, length * 0.44),
    new THREE.Vector2(0.001, length * 0.65),
  ];
  const geo = new THREE.LatheGeometry(pts, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const flute = 1 + 0.14 * Math.sin(Math.atan2(x, z) * 6);
    pos.setXYZ(i, x * flute, y, z * flute);
  }
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedBoulderGeo(radius = 0.65, seed = 1.7): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const strata = Math.sin(v.y * 8 + seed) * 0.12;
    const crag = Math.sin(v.x * 6.5 + seed * 2.1) * Math.cos(v.z * 7.2 - seed) * 0.18;
    const ridge = Math.abs(Math.sin((v.x + v.z) * 5.2 + seed * 3)) * 0.1;
    v.multiplyScalar(0.92 + strata + crag + ridge);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedMudGeo(radius = 0.5): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const blob = Math.sin(v.x * 7 + 1) * Math.cos(v.y * 8 - 0.5) * 0.19;
    v.multiplyScalar(1 + blob);
    v.y *= 0.82;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedWindCrescentGeo(radius = 1.15, thickness = 0.24): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(radius, thickness, 8, 28, Math.PI * 1.15);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ang = Math.atan2(v.y, v.x);
    const taper = Math.max(0.18, Math.sin(Math.max(0, Math.min(Math.PI, ang))));
    v.z *= 0.26 * taper;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedCrystalSpireGeo(radius = 0.35, height = 1.8): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * 0.95, 0.02),
    new THREE.Vector2(radius * 1.05, height * 0.25),
    new THREE.Vector2(radius * 0.72, height * 0.68),
    new THREE.Vector2(radius * 0.3, height * 0.88),
    new THREE.Vector2(0.001, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 6);
  geo.computeVertexNormals();
  return geo;
}

// ==================== FIRE DRAGON COMPOSITE 3D MODEL ====================

export interface FireDragonRig {
  group: THREE.Group;
  body: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  tailSegs: THREE.Group[];
  coreMat: THREE.ShaderMaterial;
  auraMat: THREE.ShaderMaterial;
}

export interface FireDragonBuildOptions {
  fireTex?: THREE.Texture;
  magmaTex?: THREE.Texture;
  scale?: number;
  withLight?: boolean;
  coreColor?: number;
  rimColor?: number;
}

export function buildFireDragonModel(opts: FireDragonBuildOptions = {}): FireDragonRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const coreCol = opts.coreColor ?? 0xff6a1a;
  const rimCol = opts.rimColor ?? 0xfef08a;

  const scaleArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c1409,
    map: opts.magmaTex ?? null,
    emissive: 0x6b1600,
    emissiveIntensity: 0.75,
    roughness: 0.38,
    metalness: 0.42,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
  });

  const hornBoneMat = new THREE.MeshPhysicalMaterial({
    color: 0x241310,
    emissive: 0x451205,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.35,
  });

  const coreMat = createFirePlasmaMaterial(rimCol, coreCol, 0.92);
  const auraMat = createFresnelPlasmaMaterial(coreCol, rimCol, 0.62, 2.0, true);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff8b5 });

  // Sculpted muscular chest & rib torso
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.64, 18, 14), scaleArmorMat);
  chest.scale.set(0.88, 0.84, 1.38);
  chest.position.set(0, 0.05, -0.35);
  body.add(chest);

  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), scaleArmorMat);
  abdomen.scale.set(0.8, 0.72, 1.35);
  abdomen.position.set(0, -0.02, 0.52);
  body.add(abdomen);

  // Glowing molten furnace core inside chest
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), coreMat);
  coreSphere.scale.set(0.75, 0.68, 1.15);
  coreSphere.position.set(0, 0.02, -0.15);
  body.add(coreSphere);

  // Dorsal dragon spine crests (5 glowing obsidian-flame spikes along back)
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(
      new THREE.ConeGeometry(0.11 - i * 0.012, 0.42 - i * 0.04, 5),
      i % 2 === 0 ? coreMat : hornBoneMat
    );
    spike.position.set(0, 0.54 - i * 0.06, -0.65 + i * 0.42);
    spike.rotation.x = 0.45;
    body.add(spike);
  }

  // Sinuous articulated neck
  const neck = new THREE.Group();
  neck.position.set(0, 0.24, -1.02);
  group.add(neck);

  const neckSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.68, 12), scaleArmorMat);
  neckSeg1.rotation.x = 0.82;
  neckSeg1.position.set(0, 0.16, -0.26);
  neck.add(neckSeg1);

  const neckSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.29, 0.64, 12), scaleArmorMat);
  neckSeg2.rotation.x = 1.05;
  neckSeg2.position.set(0, 0.42, -0.74);
  neck.add(neckSeg2);

  // Neck ventral plasma throat glow
  const throatGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.82, 10), coreMat);
  throatGlow.rotation.x = 0.94;
  throatGlow.position.set(0, 0.22, -0.5);
  neck.add(throatGlow);

  // Sculpted horned dragon skull & articulated jaw
  const head = new THREE.Group();
  head.position.set(0, 0.58, -1.16);
  neck.add(head);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.54), scaleArmorMat);
  cranium.position.set(0, 0.06, -0.1);
  head.add(cranium);

  const upperSnout = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.54, 8), scaleArmorMat);
  upperSnout.rotation.x = Math.PI / 2;
  upperSnout.scale.set(1.1, 1, 0.72);
  upperSnout.position.set(0, 0.02, -0.52);
  head.add(upperSnout);

  // Brow ridges & glowing eyes
  [-1, 1].forEach((s) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.26), hornBoneMat);
    brow.position.set(s * 0.21, 0.17, -0.22);
    brow.rotation.z = s * 0.26;
    brow.rotation.y = s * -0.15;
    head.add(brow);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eye.scale.set(0.6, 0.75, 1.35);
    eye.position.set(s * 0.2, 0.1, -0.25);
    head.add(eye);

    // Swept dual draconic horns
    const mainHorn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.65, 7), hornBoneMat);
    mainHorn.position.set(s * 0.22, 0.32, 0.16);
    mainHorn.rotation.set(-0.72, 0, s * -0.24);
    head.add(mainHorn);

    const cheekHorn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.36, 6), coreMat);
    cheekHorn.position.set(s * 0.26, 0.08, 0.08);
    cheekHorn.rotation.set(-1.1, 0, s * -0.45);
    head.add(cheekHorn);
  });

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.06, -0.16);
  head.add(jaw);

  const lowerJawMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.48, 8), scaleArmorMat);
  lowerJawMesh.rotation.x = Math.PI / 2;
  lowerJawMesh.scale.set(0.95, 1, 0.62);
  lowerJawMesh.position.set(0, -0.04, -0.26);
  jaw.add(lowerJawMesh);

  // Incandescent magma maw glow
  const mawCore = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), coreMat);
  mawCore.position.set(0, 0.02, -0.24);
  jaw.add(mawCore);

  // Articulated Bat-Dragon Wings (skeletal spars + plasma membrane)
  const buildWing = (side: 1 | -1): THREE.Group => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.45, 0.28, -0.35);

    const shoulderSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.45, 8), hornBoneMat);
    shoulderSpar.rotation.z = side * -1.32;
    shoulderSpar.position.set(side * 0.7, 0.24, -0.08);
    wg.add(shoulderSpar);

    const outerSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.062, 1.95, 8), hornBoneMat);
    outerSpar.rotation.z = side * -1.68;
    outerSpar.rotation.y = side * -0.18;
    outerSpar.position.set(side * 2.32, 0.3, -0.26);
    wg.add(outerSpar);

    // Wing finger struts
    [
      { len: 1.55, ry: -0.45, x: 1.85, z: 0.48 },
      { len: 1.38, ry: -0.92, x: 1.25, z: 0.66 },
    ].forEach((f) => {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.036, f.len, 6), hornBoneMat);
      finger.rotation.z = Math.PI / 2;
      finger.rotation.y = side * f.ry;
      finger.position.set(side * f.x, 0.08, f.z);
      wg.add(finger);
    });

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.25);
    wingShape.lineTo(side * 1.45, 0.48);
    wingShape.lineTo(side * 3.25, 0.42);
    wingShape.lineTo(side * 2.95, -0.42);
    wingShape.lineTo(side * 2.05, -0.82);
    wingShape.lineTo(side * 1.15, -1.18);
    wingShape.lineTo(0, -0.95);
    wingShape.closePath();

    const membraneGeo = new THREE.ShapeGeometry(wingShape);
    const membraneMat = opts.fireTex
      ? new THREE.MeshBasicMaterial({
          map: opts.fireTex,
          color: rimCol,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
        })
      : coreMat;
    const membrane = new THREE.Mesh(membraneGeo, membraneMat);
    membrane.rotation.x = -Math.PI / 2;
    membrane.position.y = 0.06;
    wg.add(membrane);

    const wingAura = new THREE.Mesh(membraneGeo, auraMat);
    wingAura.rotation.x = -Math.PI / 2;
    wingAura.position.y = 0.09;
    wg.add(wingAura);

    return wg;
  };

  const wingR = buildWing(1);
  const wingL = buildWing(-1);
  group.add(wingR, wingL);

  // 5-segment whip tail ending in glowing draconic ember blade
  const tailSegs: THREE.Group[] = [];
  let tailParent: THREE.Object3D = body;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? -0.02 : 0.02, i === 0 ? 1.1 : 0.46);
    const r0 = 0.3 - i * 0.048;
    const r1 = 0.25 - i * 0.044;
    const segMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.max(0.05, r1), Math.max(0.06, r0), 0.54, 10),
      i === 4 ? coreMat : scaleArmorMat
    );
    segMesh.rotation.x = Math.PI / 2;
    segMesh.position.z = 0.24;
    seg.add(segMesh);
    if (i === 4) {
      const tipBlade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4), coreMat);
      tipBlade.rotation.x = Math.PI / 2;
      tipBlade.position.z = 0.62;
      seg.add(tipBlade);
    }
    tailParent.add(seg);
    tailSegs.push(seg);
    tailParent = seg;
  }

  if (opts.withLight) {
    const light = new THREE.PointLight(coreCol, 3.2, 16);
    light.position.set(0, 0.4, -0.5);
    group.add(light);
  }

  if (opts.scale && opts.scale !== 1) {
    group.scale.setScalar(opts.scale);
  }

  return { group, body, neck, head, jaw, wingL, wingR, tailSegs, coreMat, auraMat };
}

// ==================== SCULPTED RUNIC SWORD MODEL ====================

export interface RunicSwordOptions {
  bladeHex?: number;
  hiltHex?: number;
  withEnergyBlade?: boolean;
  scale?: number;
}

export function buildRunicSwordModel(opts: RunicSwordOptions = {}): THREE.Group {
  const g = new THREE.Group();
  const bladeCol = opts.bladeHex ?? 0xfff5c0;
  const hiltCol = opts.hiltHex ?? 0xe8c156;

  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: bladeCol,
    emissive: new THREE.Color(bladeCol).multiplyScalar(0.75),
    emissiveIntensity: 1.45,
    metalness: 0.72,
    roughness: 0.14,
    clearcoat: 0.85,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: hiltCol,
    emissive: new THREE.Color(hiltCol).multiplyScalar(0.3),
    metalness: 0.9,
    roughness: 0.18,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f14,
    roughness: 0.82,
  });

  // Main fuller blade (diamond cross-section)
  const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.05, 0.032), bladeMat);
  bladeCore.position.y = 1.06;
  g.add(bladeCore);

  // Center raised ridge spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.038, 1.95, 0.056), goldMat);
  spine.position.y = 1.02;
  g.add(spine);

  // Tapered diamond blade tip
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 4), bladeMat);
  tip.scale.set(1, 1, 0.45);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 2.28;
  g.add(tip);

  // Winged ornate crossguard + jewel heart
  const guardBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.068, 0.085), goldMat);
  guardBar.position.y = 0.04;
  g.add(guardBar);

  [-1, 1].forEach((s) => {
    const wingTip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 4), goldMat);
    wingTip.position.set(s * 0.28, 0.09, 0);
    wingTip.rotation.z = s * -0.58;
    g.add(wingTip);
  });

  const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048), bladeMat);
  guardGem.scale.set(0.85, 1.25, 0.85);
  guardGem.position.set(0, 0.04, 0);
  g.add(guardGem);

  // Wrapped hilt & faceted pommel
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.42, 10), gripMat);
  grip.position.y = -0.2;
  g.add(grip);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.068), goldMat);
  pommel.position.y = -0.44;
  g.add(pommel);

  if (opts.withEnergyBlade) {
    const aura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.035, 2.25, 8),
      createFresnelPlasmaMaterial(bladeCol, 0xffffff, 0.45, 1.9, true)
    );
    aura.position.y = 1.15;
    g.add(aura);
  }

  if (opts.scale && opts.scale !== 1) {
    g.scale.setScalar(opts.scale);
  }

  return g;
}

// ==================== SCULPTED STAFF HEADS & ENEMY MAGE STAFFS ====================

export interface StaffHeadBuildResult {
  group: THREE.Group;
  orbMesh: THREE.Mesh;
  animate: (dt: number, elapsed: number) => void;
}

export function buildSculptedStaffHead(
  styleIdx: number,
  textures: {
    woodTex?: THREE.Texture;
    barkTex?: THREE.Texture;
    frostTex?: THREE.Texture;
    arcTex?: THREE.Texture;
    orbTex?: THREE.Texture;
    woodNormal?: THREE.Texture;
    leatherNormal?: THREE.Texture;
    leatherRough?: THREE.Texture;
  } = {}
): StaffHeadBuildResult {
  const group = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({
    color: 0xe8c156,
    metalness: 0.9,
    roughness: 0.17,
    emissive: 0x3b2900,
  });
  const silver = new THREE.MeshPhysicalMaterial({
    color: 0xdce6f2,
    metalness: 0.92,
    roughness: 0.15,
  });
  const darkMetal = new THREE.MeshPhysicalMaterial({
    color: 0x382820,
    metalness: 0.65,
    roughness: 0.34,
  });

  const col = [0xfb7185, 0x34d399, 0x7dd3fc, 0xc084fc][styleIdx] ?? 0xc084fc;
  const em = [0xea580c, 0x16a34a, 0x0284c7, 0x7c3aed][styleIdx] ?? 0x7c3aed;

  const poleM = [
    new THREE.MeshStandardMaterial({ map: textures.woodTex ?? null, normalMap: textures.woodNormal ?? null, color: 0x4b2f20, roughness: 0.68 }),
    new THREE.MeshStandardMaterial({ map: textures.barkTex ?? null, color: 0x4e3722, roughness: 0.94 }),
    new THREE.MeshStandardMaterial({ map: textures.frostTex ?? null, color: 0xbfd8eb, roughness: 0.24, metalness: 0.45 }),
    new THREE.MeshStandardMaterial({ map: textures.arcTex ?? null, color: 0x2d1a47, roughness: 0.45 }),
  ][styleIdx] ?? new THREE.MeshStandardMaterial({ color: 0x4b2f20 });

  // Main shaft
  if (styleIdx === 1) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 24; k++) {
      pts.push(new THREE.Vector3(Math.sin(k * 0.8) * 0.036, -1.3 + k * 0.1, Math.cos(k * 0.8) * 0.036));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, 0.048, 10), poleM));
  } else {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 2.4, 16), poleM);
    shaft.position.y = -0.1;
    group.add(shaft);
  }

  // Pommel ferrule
  const pommel = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 10), styleIdx === 2 ? silver : gold);
  pommel.position.set(0, -1.4, 0);
  pommel.rotation.x = Math.PI;
  group.add(pommel);

  // Leather grip wrap + rings
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.054, 0.46, 16),
    new THREE.MeshStandardMaterial({
      color: 0x452d1d,
      normalMap: textures.leatherNormal ?? null,
      roughnessMap: textures.leatherRough ?? null,
      roughness: 0.68,
    })
  );
  grip.position.y = 0.02;
  group.add(grip);

  [-0.18, 0, 0.2].forEach((y) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.008, 6, 18), styleIdx === 2 ? silver : gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  });

  // Orb / Focal Crown
  const orbY = [1.38, 1.4, 1.46, 1.42][styleIdx] ?? 1.4;
  const orbMat = new THREE.MeshPhysicalMaterial({
    map: styleIdx === 0 && textures.orbTex ? textures.orbTex : null,
    color: col,
    emissive: em,
    emissiveIntensity: 1.2,
    roughness: 0.08,
    clearcoat: 1.0,
    iridescence: 0.55,
  });
  const orbMesh = new THREE.Mesh(
    styleIdx === 2 ? new THREE.OctahedronGeometry(0.13) : new THREE.SphereGeometry(0.11, 20, 16),
    orbMat
  );
  orbMesh.position.set(0, orbY, 0);
  if (styleIdx === 2) orbMesh.scale.set(0.9, 1.8, 0.9);
  group.add(orbMesh);

  let spinGroup: THREE.Group | null = null;
  const swayList: THREE.Object3D[] = [];

  if (styleIdx === 0) {
    // Ember Phoenix Cradle: Curved golden draconic talons + fiery inner plasma halo + red ribbons
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.052, 0.14, 14), gold);
    collar.position.y = 1.12;
    group.add(collar);

    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.07, 1.14, Math.sin(a) * 0.07),
        new THREE.Vector3(Math.cos(a) * 0.22, 1.32, Math.sin(a) * 0.22),
        new THREE.Vector3(Math.cos(a) * 0.15, 1.62, Math.sin(a) * 0.15),
        new THREE.Vector3(Math.cos(a) * 0.05, 1.78, Math.sin(a) * 0.05),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 6), gold));
    }
    const plasmaShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 12),
      createFirePlasmaMaterial(0xfef08a, 0xea580c, 0.52)
    );
    plasmaShell.position.y = orbY;
    group.add(plasmaShell);

    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 8, 28), gold);
    haloRing.position.y = orbY;
    group.add(haloRing);

    for (let k = 0; k < 2; k++) {
      const ribbon = new THREE.Mesh(
        new THREE.PlaneGeometry(0.075, 0.54).translate(0, -0.27, 0),
        new THREE.MeshStandardMaterial({ color: 0xa3202e, side: THREE.DoubleSide, roughness: 0.78 })
      );
      ribbon.position.set(k ? 0.065 : -0.065, 1.1, k ? 0.03 : -0.03);
      group.add(ribbon);
      swayList.push(ribbon);
    }
  } else if (styleIdx === 1) {
    // Nature World-Root Lotus: Braided living branches + blooming lotus petals + jade orb aura
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2);
      const pts = [
        new THREE.Vector3(0, 1.0, 0),
        new THREE.Vector3(Math.cos(a) * 0.16, 1.2, Math.sin(a) * 0.16),
        new THREE.Vector3(Math.cos(a + 0.65) * 0.21, 1.45, Math.sin(a + 0.65) * 0.21),
        new THREE.Vector3(Math.cos(a + 1.2) * 0.1, 1.72, Math.sin(a + 1.2) * 0.1),
      ];
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.025, 6), poleM));
      const blossom = new THREE.Mesh(
        new THREE.ConeGeometry(0.045, 0.12, 5),
        new THREE.MeshStandardMaterial({ color: k % 2 ? 0xff8fb8 : 0x4ade80, roughness: 0.65 })
      );
      blossom.position.copy(pts[2]);
      blossom.rotation.set(Math.sin(a) * 0.6, a, -Math.cos(a) * 0.6);
      group.add(blossom);
    }
    const natureAura = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 14, 12),
      createFresnelPlasmaMaterial(0x16a34a, 0xbef264, 0.45, 2.0, true)
    );
    natureAura.position.y = orbY;
    group.add(natureAura);
  } else if (styleIdx === 2) {
    // Frost Prism Crown: Sculpted ice spires + rotating crystalline snowflakes + Fresnel ice aura
    const ic = createIceCrystalMaterial(0x38bdf8, 0xe0f2fe, 0.78);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const spire = new THREE.Mesh(createSculptedCrystalSpireGeo(0.042, 0.34), ic);
      spire.position.set(Math.cos(a) * 0.12, 1.28, Math.sin(a) * 0.12);
      spire.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
      group.add(spire);
    }
    spinGroup = new THREE.Group();
    spinGroup.position.y = orbY;
    group.add(spinGroup);
    for (let k = 0; k < 4; k++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.042), ic);
      shard.scale.set(0.7, 1.5, 0.7);
      shard.position.set(Math.cos((k * Math.PI) / 2) * 0.3, Math.sin(k * 2) * 0.08, Math.sin((k * Math.PI) / 2) * 0.3);
      spinGroup.add(shard);
    }
  } else {
    // Arcane Astrolabe: Nested gilded rings + floating rune tablets + cosmic core
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 10, 32, Math.PI * 1.5), gold);
    crescent.position.y = 1.4;
    crescent.rotation.z = -1.25 * Math.PI;
    group.add(crescent);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.072), gold);
    finial.scale.set(0.6, 1.8, 0.6);
    finial.position.y = 1.76;
    group.add(finial);

    spinGroup = new THREE.Group();
    spinGroup.position.y = orbY;
    group.add(spinGroup);
    [0.5, -0.5].forEach((rotZ) => {
      const gimbal = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.01, 6, 36), gold);
      gimbal.rotation.set(1.2, 0, rotZ);
      spinGroup!.add(gimbal);
    });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const slate = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.11, 0.018),
        new THREE.MeshStandardMaterial({ map: textures.arcTex ?? null, color: 0x4c1d95, emissive: 0x7c3aed, emissiveIntensity: 0.75 })
      );
      slate.position.set(Math.cos(a) * 0.39, 0, Math.sin(a) * 0.39);
      slate.rotation.y = -a + Math.PI / 2;
      spinGroup.add(slate);
    }
    const finialDark = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), darkMetal);
    finialDark.position.y = 1.1;
    group.add(finialDark);
  }

  const animate = (dt: number, elapsed: number) => {
    if (spinGroup) {
      spinGroup.rotation.y += dt * 1.35;
      spinGroup.rotation.x = Math.sin(elapsed * 0.9) * 0.18;
    }
    swayList.forEach((o, j) => {
      o.rotation.x = Math.sin(elapsed * 2.6 + j) * 0.2;
    });
  };

  return { group, orbMesh, animate };
}

export function buildEnemyMageStaff(
  accentHex: number,
  isBoss: boolean,
  textures: { woodTex?: THREE.Texture; woodNormal?: THREE.Texture } = {}
): { group: THREE.Group; orbMat: THREE.MeshPhysicalMaterial; orbMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: isBoss ? 0xe6be4f : 0xcbd5e1,
    metalness: 0.9,
    roughness: 0.18,
  });
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.036, isBoss ? 2.25 : 2.05, 12),
    new THREE.MeshStandardMaterial({
      map: textures.woodTex ?? null,
      normalMap: textures.woodNormal ?? null,
      color: 0x3b2218,
      roughness: 0.68,
    })
  );
  shaft.position.y = 0.2;
  group.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.036, 0.13, 12), trimMat);
  collar.position.y = isBoss ? 1.2 : 1.12;
  group.add(collar);

  // Twin curved cradle horns flanking the mage focus crystal
  [-1, 1].forEach((s) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.24, 6), trimMat);
    horn.position.set(s * 0.085, (isBoss ? 1.36 : 1.26), 0);
    horn.rotation.z = s * -0.42;
    group.add(horn);
  });

  const orbMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.3,
    roughness: 0.08,
    clearcoat: 1.0,
    iridescence: 0.5,
  });
  const orbMesh = new THREE.Mesh(new THREE.OctahedronGeometry(isBoss ? 0.14 : 0.11), orbMat);
  orbMesh.scale.set(0.95, 1.3, 0.95);
  orbMesh.position.y = isBoss ? 1.4 : 1.29;
  group.add(orbMesh);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(isBoss ? 0.19 : 0.15, 0.015, 6, 22), trimMat);
  ring.position.y = orbMesh.position.y;
  ring.rotation.x = Math.PI / 3;
  group.add(ring);

  return { group, orbMat, orbMesh };
}

// ==================== TRAINING DUMMY & ARENA ARCHITECTURE MODELS ====================

export function buildTrainingDummyModel(
  bodyMat: THREE.MeshStandardMaterial,
  textures: { woodTex?: THREE.Texture; woodNormal?: THREE.Texture; targetTex?: THREE.Texture } = {}
): THREE.Group {
  const dummy = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e2a,
    map: textures.woodTex ?? null,
    normalMap: textures.woodNormal ?? null,
    roughness: 0.88,
  });
  const ironMat = new THREE.MeshPhysicalMaterial({ color: 0x3b4048, metalness: 0.78, roughness: 0.36 });
  const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xd9b04e, metalness: 0.85, roughness: 0.24 });

  // Heavy oak tripod plinth base
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.14, 12), woodMat);
  basePlate.position.y = 0.07;
  dummy.add(basePlate);

  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.95), woodMat);
    strut.position.set(Math.sin(a) * 0.38, 0.12, Math.cos(a) * 0.38);
    strut.rotation.y = a;
    strut.rotation.x = 0.18;
    dummy.add(strut);
  }

  // Timber main post + iron binding bands
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.2, 10), woodMat);
  post.position.y = 0.6;
  dummy.add(post);

  [0.25, 0.72].forEach((y) => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 6, 16), ironMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    dummy.add(band);
  });

  // Quilted torso sack + leather belt + sparring crossbeam
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 1.48, 16), bodyMat);
  torso.position.y = 1.56;
  dummy.add(torso);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.045, 8, 22), woodMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.15;
  dummy.add(belt);

  const crossbeam = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.05, 10), woodMat);
  crossbeam.rotation.z = Math.PI / 2;
  crossbeam.position.y = 1.98;
  dummy.add(crossbeam);

  [-0.95, 0.95].forEach((xPos) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 10), ironMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(xPos, 1.98, 0);
    dummy.add(cap);
  });

  // Target shield medallion on chest
  const targetDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ map: textures.targetTex ?? null, color: textures.targetTex ? 0xffffff : 0xd62828 })
  );
  targetDisc.position.set(0, 1.58, 0.53);
  dummy.add(targetDisc);

  // Sculpted burlap head + pointed straw wizard hat
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.37, 16, 14), bodyMat);
  head.scale.set(0.92, 1.08, 0.92);
  head.position.y = 2.58;
  dummy.add(head);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.05, 16), goldMat);
  hatBrim.position.y = 2.86;
  dummy.add(hatBrim);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.62, 14), goldMat);
  hatCone.position.y = 3.18;
  hatCone.rotation.x = 0.18;
  dummy.add(hatCone);

  return dummy;
}

export function buildArenaColumnMesh(
  stoneMat: THREE.Material,
  trimMat: THREE.Material,
  crystalMat: THREE.Material
): THREE.Group {
  const col = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 0.55, 8), stoneMat);
  plinth.position.y = 0.275;
  col.add(plinth);

  const collarLow = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 8, 16), trimMat);
  collarLow.rotation.x = Math.PI / 2;
  collarLow.position.y = 0.58;
  col.add(collarLow);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.64, 4.9, 12), stoneMat);
  shaft.position.y = 3.0;
  col.add(shaft);

  const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.52, 0.62, 8), stoneMat);
  capital.position.y = 5.65;
  col.add(capital);

  const topTrim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 8, 16), trimMat);
  topTrim.rotation.x = Math.PI / 2;
  topTrim.position.y = 5.98;
  col.add(topTrim);

  const crystalFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.36), crystalMat);
  crystalFinial.scale.set(0.85, 1.45, 0.85);
  crystalFinial.position.y = 6.48;
  col.add(crystalFinial);

  return col;
}

export function buildCrystalObeliskMesh(
  stoneMat: THREE.Material,
  crystalMat: THREE.Material,
  metalMat: THREE.Material
): { group: THREE.Group; crystal: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 1.75), stoneMat);
  base.position.y = 0.275;
  group.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.85, 3.8, 4), stoneMat);
  shaft.rotation.y = Math.PI / 4;
  shaft.position.y = 2.45;
  group.add(shaft);

  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 8, 20), metalMat);
  capRing.rotation.x = Math.PI / 2;
  capRing.position.y = 4.4;
  group.add(capRing);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.54), crystalMat);
  crystal.scale.set(0.82, 1.45, 0.82);
  crystal.position.y = 5.25;
  group.add(crystal);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.025, 6, 28), metalMat);
  ring.position.y = 5.25;
  ring.rotation.x = Math.PI / 3;
  group.add(ring);

  return { group, crystal, ring };
}

export function buildWaveAuraRig(accentHex: number, isBoss = false): { group: THREE.Group; outerRing: THREE.Mesh; nodes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: isBoss ? 0.72 : 0.48,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.68, 28), mat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.04;
  group.add(innerRing);

  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.92, 6), mat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.05;
  group.add(outerRing);

  const nodes: THREE.Mesh[] = [];
  const count = isBoss ? 6 : 4;
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2;
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(isBoss ? 0.095 : 0.065), mat);
    node.position.set(Math.cos(a) * 0.9, 0.14, Math.sin(a) * 0.9);
    group.add(node);
    nodes.push(node);
  }

  return { group, outerRing, nodes };
}

export function createMultiRingImpactWave(colorHex: number, maxRadius = 2.0): THREE.Group {
  const g = new THREE.Group();
  const windMat = createWindShearMaterial(0xffffff, colorHex, 0.78);
  const ring1 = new THREE.Mesh(new THREE.RingGeometry(0.25, maxRadius, 28), windMat);
  ring1.rotation.x = -Math.PI / 2;
  g.add(ring1);
  return g;
}

// ==================== FIRE TORNADO COMPOSITE 3D MODEL ====================

export type FireTornadoTheme = 'base' | 'water' | 'light' | 'fire' | 'void';

export interface FireTornadoRig {
  group: THREE.Group;
  coreFunnel: THREE.Mesh;
  mainFunnel: THREE.Mesh;
  windShroud: THREE.Mesh;
  smokeCrown: THREE.Mesh | null;
  ribbons: THREE.Mesh[];
  windRings: { mesh: THREE.Mesh; baseH: number; speed: number; phase: number; baseScale: number }[];
  debris: { mesh: THREE.Mesh; phase: number; heightFrac: number; radiusMult: number; speed: number; tumble: THREE.Vector3 }[];
  groundDecal: THREE.Mesh | null;
  groundShaderDisc: THREE.Mesh | null;
  halo: THREE.Sprite | null;
  setTheme: (theme: FireTornadoTheme) => void;
  animate: (dt: number, elapsed: number, fade: number, spinMult?: number) => void;
  dispose: () => void;
}

export interface FireTornadoBuildOptions {
  bandTex?: THREE.Texture | null;
  groundTex?: THREE.Texture | null;
  smokeTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  height?: number;
  baseRadius?: number;
  topRadius?: number;
  preview?: boolean;
}

interface TornadoPalette {
  core: number;
  mid: number;
  outer: number;
  ash: number;
  ribbonCore: number;
  ribbonOuter: number;
  windTint: number;
  smokeTint: number;
  debrisColor: number;
  debrisEmissive: number;
  groundCore: number;
  groundOuter: number;
  halo: number;
}

const FIRE_TORNADO_PALETTES: Record<FireTornadoTheme, TornadoPalette> = {
  base: {
    core: 0xfff5c0,
    mid: 0xff9826,
    outer: 0xd93008,
    ash: 0x240b05,
    ribbonCore: 0xfff7cc,
    ribbonOuter: 0xff5a12,
    windTint: 0xffb15c,
    smokeTint: 0x3b2620,
    debrisColor: 0x2c1b16,
    debrisEmissive: 0xff5c14,
    groundCore: 0xffe48a,
    groundOuter: 0xff4508,
    halo: 0xff7a1a,
  },
  water: {
    core: 0xffffff,
    mid: 0xbae6fd,
    outer: 0x0284c7,
    ash: 0x0c2d48,
    ribbonCore: 0xf0f9ff,
    ribbonOuter: 0x38bdf8,
    windTint: 0xe2e8f0,
    smokeTint: 0xcbd5e1,
    debrisColor: 0x334155,
    debrisEmissive: 0x38bdf8,
    groundCore: 0xe0f2fe,
    groundOuter: 0x0ea5e9,
    halo: 0x7dd3fc,
  },
  light: {
    core: 0xffffff,
    mid: 0xfef08a,
    outer: 0xeab308,
    ash: 0x1e293b,
    ribbonCore: 0xffffff,
    ribbonOuter: 0x38bdf8,
    windTint: 0xfde047,
    smokeTint: 0x475569,
    debrisColor: 0x334155,
    debrisEmissive: 0xfacc15,
    groundCore: 0xfef9c3,
    groundOuter: 0x38bdf8,
    halo: 0xfacc15,
  },
  fire: {
    core: 0xffedd5,
    mid: 0xff6b00,
    outer: 0xb91c1c,
    ash: 0x1c0604,
    ribbonCore: 0xfef08a,
    ribbonOuter: 0xef4444,
    windTint: 0xff7a2a,
    smokeTint: 0x2b110d,
    debrisColor: 0x1f0f0c,
    debrisEmissive: 0xff3b0f,
    groundCore: 0xfef08a,
    groundOuter: 0xdc2626,
    halo: 0xff4500,
  },
  void: {
    core: 0xf3e8ff,
    mid: 0xc084fc,
    outer: 0x6b21a8,
    ash: 0x0c0514,
    ribbonCore: 0xe9d5ff,
    ribbonOuter: 0x9333ea,
    windTint: 0xd6c7a9,
    smokeTint: 0x1b1224,
    debrisColor: 0x3b3530,
    debrisEmissive: 0xa855f7,
    groundCore: 0xe9d5ff,
    groundOuter: 0x7c3aed,
    halo: 0x9333ea,
  },
};

function tornadoRadiusAt(t: number, bottomR: number, topR: number, flarePower: number): number {
  const eased = Math.pow(Math.max(0, Math.min(1, t)), flarePower);
  const waist = Math.sin(t * Math.PI) * 0.1 * (topR - bottomR);
  const baseFlare = Math.pow(1 - t, 4.5) * bottomR * 0.42;
  return bottomR + (topR - bottomR) * eased + waist + baseFlare;
}

/**
 * Open-ended curved trumpet/vortex funnel BufferGeometry pivoted at bottom-center (y = 0..height).
 */
export function createTornadoFunnelGeo(
  bottomR = 0.42,
  topR = 2.85,
  height = 7.4,
  radialSegs = 36,
  heightSegs = 24,
  flarePower = 1.65
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const r = Math.max(0.05, tornadoRadiusAt(t, bottomR, topR, flarePower));
    pts.push(new THREE.Vector2(r, t * height));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved helical ribbon strip that coils around the vortex funnel contour,
 * tapering smoothly to zero width at both ends for clean flame/wind trails.
 */
export function createHelicalRibbonGeo(
  radiusBottom = 0.65,
  radiusTop = 3.05,
  height = 7.1,
  turns = 1.65,
  width = 0.48,
  segments = 56,
  angleOffset = 0,
  flarePower = 1.6
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = angleOffset + t * turns * Math.PI * 2;
    const r = tornadoRadiusAt(t, radiusBottom, radiusTop, flarePower) + 0.08 * Math.sin(t * Math.PI);
    const y = t * height;
    const taper = Math.sin(t * Math.PI);
    const halfW = width * 0.5 * (0.28 + 0.72 * taper);
    const outTilt = 0.14 * halfW;

    const cx = Math.cos(theta) * r;
    const cz = Math.sin(theta) * r;
    const nx = Math.cos(theta);
    const nz = Math.sin(theta);

    // Lower edge vertex
    positions.push(cx - nx * outTilt, y - halfW, cz - nz * outTilt);
    uvs.push(t, 0);
    // Upper edge vertex
    positions.push(cx + nx * outTilt, y + halfW, cz + nz * outTilt);
    uvs.push(t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Composite multi-part 3D Fire Tornado rig:
 * - Sculpted inner incandescent core funnel
 * - Sculpted primary roaring fire vortex with vertex whip & ash-contrast blackbody shader
 * - Counter-rotating translucent wind-shear shroud
 * - Billowing charcoal-ember anvil smoke crown
 * - 4 helical spiraling flame ribbons
 * - 3 tilted updraft crescent wind rings
 * - 10 orbiting charred stone & magma debris chunks
 * - Dual-layer scorched spiral ground vortex decal & animated shader disc
 * - Restrained vertical amber glow halo
 */
export function buildFireTornadoModel(opts: FireTornadoBuildOptions = {}): FireTornadoRig {
  const isPreview = Boolean(opts.preview);
  const H = opts.height ?? (isPreview ? 1.45 : 7.6);
  const rBot = opts.baseRadius ?? (isPreview ? 0.1 : 0.44);
  const rTop = opts.topRadius ?? (isPreview ? 0.56 : 2.95);
  const pal = FIRE_TORNADO_PALETTES.base;

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Inner incandescent furnace chimney
  const coreMat = trackMat(
    createFireTornadoFunnelMaterial({
      coreHex: pal.core,
      midHex: pal.mid,
      outerHex: pal.outer,
      ashHex: pal.outer,
      opacity: isPreview ? 0.9 : 0.86,
      spinSpeed: 3.8,
      swayAmp: isPreview ? 0.03 : 0.14,
      twist: 4.1,
      additive: true,
      bandMap: opts.bandTex ?? null,
    })
  );
  const coreFunnel = new THREE.Mesh(
    trackGeo(createTornadoFunnelGeo(rBot * 0.58, rTop * 0.46, H * 0.94, isPreview ? 20 : 30, isPreview ? 12 : 20, 1.85)),
    coreMat
  );
  group.add(coreFunnel);

  // 2. Primary roaring fire funnel (normal blending keeps dark ash pockets & rich orange depth)
  const mainMat = trackMat(
    createFireTornadoFunnelMaterial({
      coreHex: pal.core,
      midHex: pal.mid,
      outerHex: pal.outer,
      ashHex: pal.ash,
      opacity: isPreview ? 0.92 : 0.93,
      spinSpeed: 2.55,
      swayAmp: isPreview ? 0.04 : 0.24,
      twist: 3.15,
      additive: false,
      bandMap: opts.bandTex ?? null,
    })
  );
  const mainFunnel = new THREE.Mesh(
    trackGeo(createTornadoFunnelGeo(rBot, rTop, H, isPreview ? 24 : 38, isPreview ? 14 : 26, 1.6)),
    mainMat
  );
  group.add(mainFunnel);

  // 3. Outer translucent wind-shear shroud counter-spinning for Fire + Wind synergy
  const windShroudMat = trackMat(
    opts.bandTex
      ? new THREE.MeshBasicMaterial({
          map: opts.bandTex,
          color: pal.windTint,
          transparent: true,
          opacity: isPreview ? 0.34 : 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      : createWindShearMaterial(pal.core, pal.windTint, isPreview ? 0.32 : 0.34)
  );
  const windShroud = new THREE.Mesh(
    trackGeo(createTornadoFunnelGeo(rBot * 1.45, rTop * 1.18, H * 0.92, isPreview ? 20 : 32, isPreview ? 10 : 18, 1.45)),
    windShroudMat
  );
  group.add(windShroud);

  // 4. Billowing charcoal-ember anvil smoke crown (non-preview only)
  let smokeCrown: THREE.Mesh | null = null;
  let smokeCrownMat: THREE.MeshBasicMaterial | null = null;
  if (!isPreview) {
    smokeCrownMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.smokeTex ?? null,
        color: pal.smokeTint,
        transparent: true,
        opacity: opts.smokeTex ? 0.62 : 0.26,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    smokeCrown = new THREE.Mesh(
      trackGeo(createTornadoFunnelGeo(rTop * 0.56, rTop * 1.52, H * 0.38, 30, 12, 1.05)),
      smokeCrownMat
    );
    smokeCrown.position.y = H * 0.72;
    group.add(smokeCrown);
  }

  // 5. Sculpted helical flame ribbons coiling up the exterior
  const ribbonCount = isPreview ? 2 : 4;
  const ribbonMat = trackMat(createFireTornadoRibbonMaterial(pal.ribbonCore, pal.ribbonOuter, isPreview ? 0.85 : 0.88));
  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    const rMesh = new THREE.Mesh(
      trackGeo(
        createHelicalRibbonGeo(
          rBot * (1.28 + (i % 2) * 0.22),
          rTop * (1.02 + (i % 2) * 0.14),
          H * (0.9 + (i % 2) * 0.08),
          isPreview ? 1.45 : 1.7 + (i % 2) * 0.25,
          isPreview ? 0.12 : 0.44 + (i % 2) * 0.12,
          isPreview ? 32 : 52,
          (i / ribbonCount) * Math.PI * 2,
          1.55
        )
      ),
      ribbonMat
    );
    group.add(rMesh);
    ribbons.push(rMesh);
  }

  // 6. Tilted counter-spinning updraft wind-shear rings
  const ringCount = isPreview ? 1 : 3;
  const windRingMat = trackMat(createWindShearMaterial(pal.ribbonCore, pal.windTint, isPreview ? 0.55 : 0.46));
  const windRings: FireTornadoRig['windRings'] = [];
  for (let i = 0; i < ringCount; i++) {
    const tH = isPreview ? 0.45 : 0.18 + i * 0.28;
    const baseR = tornadoRadiusAt(tH, rBot * 1.35, rTop * 1.12, 1.5);
    const ringGeo = trackGeo(new THREE.TorusGeometry(baseR, isPreview ? 0.024 : 0.075, 6, 36));
    const mesh = new THREE.Mesh(ringGeo, windRingMat);
    mesh.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.14 : -0.16);
    mesh.rotation.z = (i * 0.6) - 0.3;
    mesh.position.y = H * tH;
    group.add(mesh);
    windRings.push({
      mesh,
      baseH: H * tH,
      speed: (i % 2 === 0 ? 1 : -1) * (3.6 + i * 1.2),
      phase: i * 2.1,
      baseScale: 1,
    });
  }

  // 7. Orbiting charred stone & magma debris chunks swirling upward
  const debris: FireTornadoRig['debris'] = [];
  const debrisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.debrisColor,
      emissive: pal.debrisEmissive,
      emissiveIntensity: 0.95,
      roughness: 0.78,
      metalness: 0.14,
      flatShading: true,
    })
  );
  if (!isPreview) {
    const chunkGeo = trackGeo(createSculptedBoulderGeo(0.22, 3.1));
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(chunkGeo, debrisMat);
      const sc = 0.55 + ((i * 37) % 100) / 145;
      m.scale.set(sc * 1.15, sc * 0.85, sc);
      group.add(m);
      debris.push({
        mesh: m,
        phase: (i / 10) * Math.PI * 2,
        heightFrac: i / 10,
        radiusMult: 1.18 + (i % 3) * 0.24,
        speed: 2.8 + (i % 4) * 0.75,
        tumble: new THREE.Vector3(2.2 + (i % 3), 3.1 - (i % 2), 1.8 + (i % 4) * 0.5),
      });
    }
  }

  // 8. Dual-layer scorched spiral ground vortex decal & animated shader disc
  let groundDecal: THREE.Mesh | null = null;
  let groundDecalMat: THREE.MeshBasicMaterial | null = null;
  let groundShaderDisc: THREE.Mesh | null = null;
  let groundShaderMat: THREE.ShaderMaterial | null = null;
  if (!isPreview) {
    const decalGeo = trackGeo(new THREE.PlaneGeometry(rTop * 2.7, rTop * 2.7));
    groundDecalMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.groundTex ?? null,
        color: 0xffffff,
        transparent: true,
        opacity: opts.groundTex ? 0.78 : 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    groundDecal = new THREE.Mesh(decalGeo, groundDecalMat);
    groundDecal.rotation.x = -Math.PI / 2;
    groundDecal.position.y = 0.05;
    group.add(groundDecal);

    groundShaderMat = trackMat(createFireTornadoGroundShaderMaterial(pal.groundCore, pal.groundOuter, 0.82));
    groundShaderDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rTop * 2.35, rTop * 2.35)), groundShaderMat);
    groundShaderDisc.rotation.x = -Math.PI / 2;
    groundShaderDisc.position.y = 0.09;
    group.add(groundShaderDisc);
  }

  // 9. Restrained warm vertical atmospheric glow halo (no blinding whiteout)
  let halo: THREE.Sprite | null = null;
  if (!isPreview && opts.flareTex) {
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: pal.halo,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo = new THREE.Sprite(haloMat);
    halo.scale.set(rTop * 2.9, H * 1.15, 1);
    halo.position.y = H * 0.44;
    group.add(halo);
  }

  const baseCoreOp = isPreview ? 0.9 : 0.86;
  const baseMainOp = isPreview ? 0.92 : 0.93;
  const baseWindOp = isPreview ? 0.34 : 0.36;
  const baseSmokeOp = opts.smokeTex ? 0.62 : 0.26;
  const baseRibbonOp = isPreview ? 0.85 : 0.88;
  const baseWindRingOp = isPreview ? 0.55 : 0.46;
  const baseDecalOp = opts.groundTex ? 0.78 : 0.0;
  const baseGroundShaderOp = 0.82;
  const baseHaloOp = 0.34;

  const setTheme = (theme: FireTornadoTheme) => {
    const p = FIRE_TORNADO_PALETTES[theme];
    (coreMat.uniforms.uCoreCol.value as THREE.Color).setHex(p.core);
    (coreMat.uniforms.uMidCol.value as THREE.Color).setHex(p.mid);
    (coreMat.uniforms.uOuterCol.value as THREE.Color).setHex(p.outer);
    (coreMat.uniforms.uAshCol.value as THREE.Color).setHex(p.outer);

    (mainMat.uniforms.uCoreCol.value as THREE.Color).setHex(p.core);
    (mainMat.uniforms.uMidCol.value as THREE.Color).setHex(p.mid);
    (mainMat.uniforms.uOuterCol.value as THREE.Color).setHex(p.outer);
    (mainMat.uniforms.uAshCol.value as THREE.Color).setHex(p.ash);

    if (windShroudMat instanceof THREE.MeshBasicMaterial) {
      windShroudMat.color.setHex(p.windTint);
    } else if (windShroudMat instanceof THREE.ShaderMaterial && windShroudMat.uniforms.uOuterCol) {
      (windShroudMat.uniforms.uOuterCol.value as THREE.Color).setHex(p.windTint);
    }
    if (smokeCrownMat) smokeCrownMat.color.setHex(p.smokeTint);
    (ribbonMat.uniforms.uCoreCol.value as THREE.Color).setHex(p.ribbonCore);
    (ribbonMat.uniforms.uOuterCol.value as THREE.Color).setHex(p.ribbonOuter);
    if (windRingMat.uniforms.uCoreCol) (windRingMat.uniforms.uCoreCol.value as THREE.Color).setHex(p.ribbonCore);
    if (windRingMat.uniforms.uOuterCol) (windRingMat.uniforms.uOuterCol.value as THREE.Color).setHex(p.windTint);
    debrisMat.color.setHex(p.debrisColor);
    debrisMat.emissive.setHex(p.debrisEmissive);
    if (groundShaderMat) {
      (groundShaderMat.uniforms.uCoreCol.value as THREE.Color).setHex(p.groundCore);
      (groundShaderMat.uniforms.uOuterCol.value as THREE.Color).setHex(p.groundOuter);
    }
    if (halo) halo.material.color.setHex(p.halo);
  };

  const animate = (dt: number, elapsed: number, fade: number, spinMult = 1.0) => {
    const f = Math.max(0, Math.min(1, fade));
    coreFunnel.rotation.y += dt * 4.8 * spinMult;
    mainFunnel.rotation.y -= dt * 3.2 * spinMult;
    windShroud.rotation.y += dt * 2.1 * spinMult;
    if (smokeCrown) smokeCrown.rotation.y -= dt * 1.15 * spinMult;

    coreMat.uniforms.uOpacity.value = baseCoreOp * f;
    mainMat.uniforms.uOpacity.value = baseMainOp * f;
    coreMat.uniforms.uSpinSpeed.value = 3.8 * spinMult;
    mainMat.uniforms.uSpinSpeed.value = 2.55 * spinMult;
    if (windShroudMat instanceof THREE.MeshBasicMaterial) windShroudMat.opacity = baseWindOp * f;
    else if (windShroudMat instanceof THREE.ShaderMaterial && windShroudMat.uniforms.uOpacity) {
      windShroudMat.uniforms.uOpacity.value = baseWindOp * f;
    }
    if (smokeCrownMat) smokeCrownMat.opacity = baseSmokeOp * f;
    ribbonMat.uniforms.uOpacity.value = baseRibbonOp * f;
    if (windRingMat.uniforms.uOpacity) windRingMat.uniforms.uOpacity.value = baseWindRingOp * f;
    if (groundDecalMat) groundDecalMat.opacity = baseDecalOp * f;
    if (groundShaderMat) groundShaderMat.uniforms.uOpacity.value = baseGroundShaderOp * f;
    if (halo) halo.material.opacity = baseHaloOp * f;

    ribbons.forEach((rm, i) => {
      rm.rotation.y += dt * (i % 2 === 0 ? 5.2 : -4.4) * spinMult;
    });

    for (const r of windRings) {
      const lift = ((elapsed * 0.42 * spinMult + r.phase) % 1);
      r.mesh.position.y = isPreview ? r.baseH : H * (0.08 + lift * 0.82);
      const radScale = tornadoRadiusAt(lift, rBot * 1.35, rTop * 1.12, 1.5) / Math.max(0.1, tornadoRadiusAt(r.baseH / H, rBot * 1.35, rTop * 1.12, 1.5));
      if (!isPreview) r.mesh.scale.setScalar(radScale * (0.94 + Math.sin(elapsed * 6 + r.phase) * 0.06));
      r.mesh.rotation.z += dt * r.speed * spinMult;
    }

    for (const d of debris) {
      d.heightFrac = (d.heightFrac + dt * (0.28 + 0.1 * spinMult)) % 1;
      const a = d.phase + elapsed * d.speed * spinMult;
      const r = tornadoRadiusAt(d.heightFrac, rBot * 1.35, rTop * 1.15, 1.5) * d.radiusMult;
      d.mesh.position.set(Math.cos(a) * r, H * (0.06 + d.heightFrac * 0.88), Math.sin(a) * r);
      d.mesh.rotation.x += dt * d.tumble.x * spinMult;
      d.mesh.rotation.y += dt * d.tumble.y * spinMult;
      d.mesh.rotation.z += dt * d.tumble.z * spinMult;
      d.mesh.visible = f > 0.08;
    }

    if (groundDecal) groundDecal.rotation.z -= dt * 3.8 * spinMult;
    if (groundShaderDisc) groundShaderDisc.rotation.z += dt * 1.4 * spinMult;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    coreFunnel,
    mainFunnel,
    windShroud,
    smokeCrown,
    ribbons,
    windRings,
    debris,
    groundDecal,
    groundShaderDisc,
    halo,
    setTheme,
    animate,
    dispose,
  };
}

// ==================== TECTONIC TITAN COMPOSITE 3D MODEL ====================

export type TectonicTitanPhase = 'rupture' | 'emerge' | 'crush' | 'shatter' | 'preview';

export interface TectonicTitanGauntlet {
  pivot: THREE.Group;
  handGrp: THREE.Group;
  forearm: THREE.Mesh;
  bracer: THREE.Mesh;
  pauldron: THREE.Mesh;
  magmaSeam: THREE.Mesh;
  palm: THREE.Mesh;
  knucklePlate: THREE.Mesh;
  fingers: THREE.Group[];
  thumb: THREE.Group;
  side: -1 | 1;
}

export interface TectonicTitanRig {
  group: THREE.Group;
  faultDisc: THREE.Mesh | null;
  monoliths: THREE.Group[];
  gauntlets: [TectonicTitanGauntlet, TectonicTitanGauntlet];
  debrisChunks: THREE.Mesh[];
  shockRings: THREE.Mesh[];
  impactCore: THREE.Mesh | null;
  animate: (
    dt: number,
    elapsed: number,
    phase: TectonicTitanPhase,
    phaseProgress: number,
    fade: number
  ) => void;
  dispose: () => void;
}

export interface TectonicTitanOpts {
  basaltTex?: THREE.Texture | null;
  faultTex?: THREE.Texture | null;
  runeTex?: THREE.Texture | null;
  radius?: number;
  preview?: boolean;
}

/**
 * Sculpted faceted volcanic basalt monolith spire with tapered hexagonal-like cross section,
 * horizontal shelf ledges, and a chiseled diagonal crown. Grounded at y = 0.
 */
export function createTectonicMonolithGeo(
  radius = 0.72,
  height = 5.4,
  radialSegs = 6
): THREE.BufferGeometry {
  const heightSegs = 8;
  const geo = new THREE.CylinderGeometry(radius * 0.42, radius * 1.12, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i) + height * 0.5;
    let z = pos.getZ(i);
    const yf = Math.max(0, Math.min(1, y / height));

    // Stratified stepped rock ledges and rugged volcanic faceting
    const ledge = Math.sin(yf * Math.PI * 5.0) * 0.08 * (1 - yf * 0.35);
    const ang = Math.atan2(z, x);
    const ridge = 1 + Math.sin(ang * 3 + yf * 4.2) * 0.14 + ledge;
    x *= ridge * (0.95 + 0.15 * Math.sin(yf * 3.1));
    z *= ridge * 0.78;

    // Chiseled angled obsidian peak
    if (yf > 0.85) {
      y += (x / Math.max(0.05, radius)) * height * 0.08;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Composite multi-part sculpted 3D Tectonic Titan rig:
 * - Cracked subterranean fault-line crater disc with glowing magma veins
 * - 6 sculpted basalt monolith spires crowned with bronze rune collars
 * - 2 colossal mirrored articulated stone Titan gauntlets (forearm, runic bracer, pauldron,
 *   broad beveled palm, magma knuckle plate, 4 hinged fingers, opposable thumb)
 * - 8 erupting volcanic debris chunks
 * - Dual expanding seismic shockwave torus rings & central magma crush dome (full mode)
 */
export function buildTectonicTitanModel(opts: TectonicTitanOpts = {}): TectonicTitanRig {
  const isPreview = Boolean(opts.preview);
  const R = opts.radius ?? (isPreview ? 0.62 : 5.6);
  const unit = isPreview ? 0.145 : 1.0;

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
  const trackMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

  // Materials with clear PBR roughness/metalness contrast (matte basalt vs brushed bronze vs molten magma)
  const basaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: opts.basaltTex ?? null,
      color: 0x3b2f28,
      emissive: 0xd97706,
      emissiveIntensity: 0.28,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
      transparent: true,
      opacity: 1,
    })
  );

  const darkObsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: opts.basaltTex ?? null,
      color: 0x221b18,
      emissive: 0x92400e,
      emissiveIntensity: 0.2,
      roughness: 0.72,
      metalness: 0.22,
      flatShading: true,
      transparent: true,
      opacity: 1,
    })
  );

  const bronzeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: opts.runeTex ?? null,
      color: 0xd4a056,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.74,
      transparent: true,
      opacity: 1,
    })
  );

  const magmaMat = trackMat(createTectonicMagmaVeinMaterial(0xfef08a, 0xc2410c, 0.96));
  const auraMat = trackMat(createTectonicRunicArmorMaterial(0xd97706, 0xfef08a, 0.42));
  const shockMat = trackMat(createTectonicShockwaveMaterial(0xfde047, 0xd97706, 0.0));

  // 1. Subterranean fault-line crater ground decal
  let faultDisc: THREE.Mesh | null = null;
  let faultMat: THREE.MeshBasicMaterial | null = null;
  if (opts.faultTex && !isPreview) {
    faultMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.faultTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    faultDisc = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(R * 2.55, R * 2.55).rotateX(-Math.PI / 2)),
      faultMat
    );
    faultDisc.position.y = 0.05;
    group.add(faultDisc);
  }

  // 2. 6 Sculpted basalt monolith spires with bronze rune collars
  const monolithCount = isPreview ? 4 : 6;
  const monoGeo = trackGeo(createTectonicMonolithGeo(0.76 * unit, 5.2 * unit, 6));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.68 * unit, 0.78 * unit, 0.52 * unit, 6));
  const monoliths: THREE.Group[] = [];
  for (let i = 0; i < monolithCount; i++) {
    const ang = (i / monolithCount) * Math.PI * 2 + (isPreview ? Math.PI * 0.25 : 0.26);
    const holder = new THREE.Group();
    const spire = new THREE.Mesh(monoGeo, basaltMat);
    const hScale = 0.84 + ((i * 7) % 3) * 0.16;
    spire.scale.set(0.92 + (i % 2) * 0.18, hScale, 0.92);
    const collar = new THREE.Mesh(collarGeo, bronzeTrimMat);
    collar.position.y = 1.95 * unit * hScale;
    const seamGeo = trackGeo(new THREE.BoxGeometry(0.14 * unit, 3.6 * unit * hScale, 0.96 * unit));
    const seam = new THREE.Mesh(seamGeo, magmaMat);
    seam.position.y = 2.0 * unit * hScale;
    holder.add(spire, collar, seam);
    holder.position.set(Math.cos(ang) * R, 0, Math.sin(ang) * R);
    holder.rotation.y = -ang + Math.PI * 0.5;
    holder.userData.ang = ang;
    holder.userData.baseHScale = hScale;
    group.add(holder);
    monoliths.push(holder);
  }

  // 3. Shared geometries for articulated colossal stone Titan gauntlets
  const forearmGeo = trackGeo(createTectonicMonolithGeo(0.98 * unit, 4.1 * unit, 6));
  const bracerGeo = trackGeo(new THREE.CylinderGeometry(1.12 * unit, 1.02 * unit, 0.88 * unit, 6));
  const pauldronGeo = trackGeo(new THREE.DodecahedronGeometry(1.08 * unit, 0));
  const seamPlateGeo = trackGeo(new THREE.BoxGeometry(0.32 * unit, 3.1 * unit, 0.36 * unit));
  const palmGeo = trackGeo(new THREE.BoxGeometry(2.15 * unit, 1.85 * unit, 1.02 * unit));
  const knucklePlateGeo = trackGeo(new THREE.BoxGeometry(2.3 * unit, 0.72 * unit, 1.18 * unit));
  const auraShellGeo = trackGeo(new THREE.BoxGeometry(2.42 * unit, 2.0 * unit, 1.24 * unit));
  const fingerProxGeo = trackGeo(new THREE.BoxGeometry(0.46 * unit, 0.88 * unit, 0.52 * unit));
  const fingerDistGeo = trackGeo(new THREE.BoxGeometry(0.4 * unit, 0.74 * unit, 0.46 * unit));
  const knuckleGemGeo = trackGeo(new THREE.OctahedronGeometry(0.24 * unit, 0));
  const thumbGeo = trackGeo(new THREE.BoxGeometry(0.56 * unit, 1.18 * unit, 0.58 * unit));

  const buildGauntlet = (side: -1 | 1): TectonicTitanGauntlet => {
    const pivot = new THREE.Group();
    const forearm = new THREE.Mesh(forearmGeo, basaltMat);
    forearm.position.y = 0;
    pivot.add(forearm);

    const bracer = new THREE.Mesh(bracerGeo, bronzeTrimMat);
    bracer.position.y = 3.15 * unit;
    pivot.add(bracer);

    const pauldron = new THREE.Mesh(pauldronGeo, darkObsidianMat);
    pauldron.position.set(0, 1.85 * unit, -0.62 * unit);
    pauldron.scale.set(1.25, 1.45, 0.78);
    pivot.add(pauldron);

    const magmaSeam = new THREE.Mesh(seamPlateGeo, magmaMat);
    magmaSeam.position.set(0, 2.35 * unit, -0.52 * unit);
    pivot.add(magmaSeam);

    const handGrp = new THREE.Group();
    handGrp.position.y = 3.72 * unit;

    const palm = new THREE.Mesh(palmGeo, basaltMat);
    palm.position.y = 0.88 * unit;
    handGrp.add(palm);

    const knucklePlate = new THREE.Mesh(knucklePlateGeo, bronzeTrimMat);
    knucklePlate.position.set(0, 1.56 * unit, -0.06 * unit);
    handGrp.add(knucklePlate);

    const auraShell = new THREE.Mesh(auraShellGeo, auraMat);
    auraShell.position.y = 0.96 * unit;
    handGrp.add(auraShell);

    // 4 articulated fingers along top edge of palm (face +Z = toward epicenter)
    const fingers: THREE.Group[] = [];
    for (let f = 0; f < 4; f++) {
      const fGrp = new THREE.Group();
      const fx = (-0.78 + f * 0.52) * unit;
      const lenScale = f === 1 || f === 2 ? 1.08 : 0.92;
      fGrp.position.set(fx, 1.72 * unit, 0.08 * unit);

      const stud = new THREE.Mesh(knuckleGemGeo, magmaMat);
      stud.position.set(0, 0.06 * unit, -0.22 * unit);
      const prox = new THREE.Mesh(fingerProxGeo, darkObsidianMat);
      prox.position.y = 0.42 * unit * lenScale;
      prox.scale.y = lenScale;
      const dist = new THREE.Mesh(fingerDistGeo, basaltMat);
      dist.position.set(0, 1.05 * unit * lenScale, 0.14 * unit);
      dist.rotation.x = 0.36;
      dist.scale.y = lenScale;

      fGrp.add(stud, prox, dist);
      handGrp.add(fGrp);
      fingers.push(fGrp);
    }

    // Opposable articulated thumb on inner side of palm
    const thumb = new THREE.Group();
    thumb.position.set(-side * 1.12 * unit, 0.72 * unit, 0.28 * unit);
    thumb.rotation.z = side * 0.48;
    const thumbMesh = new THREE.Mesh(thumbGeo, darkObsidianMat);
    thumbMesh.position.y = 0.52 * unit;
    const thumbStud = new THREE.Mesh(knuckleGemGeo, magmaMat);
    thumbStud.position.set(0, 0.08 * unit, -0.18 * unit);
    thumb.add(thumbMesh, thumbStud);
    handGrp.add(thumb);

    pivot.add(handGrp);
    // Face +Z inward toward the center crush point
    pivot.rotation.y = side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    group.add(pivot);

    return {
      pivot,
      handGrp,
      forearm,
      bracer,
      pauldron,
      magmaSeam,
      palm,
      knucklePlate,
      fingers,
      thumb,
      side,
    };
  };

  const leftGauntlet = buildGauntlet(-1);
  const rightGauntlet = buildGauntlet(1);
  const gauntlets: [TectonicTitanGauntlet, TectonicTitanGauntlet] = [leftGauntlet, rightGauntlet];

  // 4. Erupting volcanic debris chunks
  const debrisCount = isPreview ? 4 : 8;
  const chunkGeo = trackGeo(new THREE.DodecahedronGeometry(0.46 * unit, 0));
  const debrisChunks: THREE.Mesh[] = [];
  for (let i = 0; i < debrisCount; i++) {
    const ch = new THREE.Mesh(chunkGeo, i % 2 === 0 ? basaltMat : darkObsidianMat);
    const a = (i / debrisCount) * Math.PI * 2 + 0.4;
    const s = 0.72 + ((i * 5) % 4) * 0.22;
    ch.scale.set(s * 1.15, s * 0.85, s);
    ch.userData.ang = a;
    ch.userData.speed = 0.85 + (i % 3) * 0.28;
    ch.userData.phase = i * 1.13;
    ch.visible = false;
    group.add(ch);
    debrisChunks.push(ch);
  }

  // 5. Dual expanding seismic shockwave torus rings & central magma crush core (full mode)
  const shockRings: THREE.Mesh[] = [];
  let impactCore: THREE.Mesh | null = null;
  let impactCoreMat: THREE.ShaderMaterial | null = null;
  if (!isPreview) {
    const ringGeo = trackGeo(new THREE.TorusGeometry(1.0, 0.16, 8, 40).rotateX(Math.PI / 2));
    for (let i = 0; i < 2; i++) {
      const sr = new THREE.Mesh(ringGeo, shockMat);
      sr.position.y = 0.24 + i * 0.18;
      sr.visible = false;
      group.add(sr);
      shockRings.push(sr);
    }
    impactCoreMat = trackMat(createTectonicMagmaVeinMaterial(0xfffbeb, 0xf97316, 0.0));
    impactCore = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(1.0, 2)), impactCoreMat);
    impactCore.position.y = 2.6;
    impactCore.visible = false;
    group.add(impactCore);
  }

  const animate = (
    dt: number,
    elapsed: number,
    phase: TectonicTitanPhase,
    phaseProgress: number,
    fade: number
  ) => {
    const p = Math.max(0, Math.min(1, phaseProgress));
    const f = Math.max(0, Math.min(1, fade));

    basaltMat.opacity = f;
    darkObsidianMat.opacity = f;
    bronzeTrimMat.opacity = f;
    magmaMat.uniforms.uOpacity.value = 0.96 * f;
    auraMat.uniforms.uOpacity.value = (phase === 'crush' ? 0.78 : phase === 'emerge' ? 0.56 : 0.36) * f;
    magmaMat.uniforms.uHeat.value = phase === 'crush' ? 1.45 : phase === 'shatter' ? 1.25 : 0.95;

    if (faultDisc && faultMat) {
      faultMat.opacity = (phase === 'rupture' ? Math.min(1, p * 2.2) : 0.92) * f;
      faultDisc.rotation.z += dt * (phase === 'crush' ? 0.65 : 0.18);
    }

    const setGauntletPose = (g: TectonicTitanGauntlet, dist: number, y: number, tiltZ: number, fingerCurl: number) => {
      g.pivot.position.set(g.side * dist, y, 0);
      g.pivot.rotation.set(0, g.side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5, g.side * tiltZ);
      g.handGrp.rotation.x = fingerCurl * 0.14;
      for (const fg of g.fingers) {
        fg.rotation.x = fingerCurl * 1.15;
      }
      g.thumb.rotation.x = fingerCurl * 0.65;
    };

    if (phase === 'rupture') {
      const rise = 1 - Math.pow(1 - p, 2.5);
      basaltMat.emissiveIntensity = 0.25 + p * 0.35;
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const ang = m.userData.ang as number;
        const rad = R * 1.02;
        m.position.set(Math.cos(ang) * rad, -4.2 * unit + rise * 4.15 * unit, Math.sin(ang) * rad);
        m.rotation.x = -0.22;
      }
      for (const g of gauntlets) {
        setGauntletPose(g, R * 0.86, -6.2 * unit + p * 0.9 * unit, -0.18, 0.08);
      }
      for (let i = 0; i < debrisChunks.length; i++) {
        const ch = debrisChunks[i];
        ch.visible = p > 0.18;
        const dp = Math.max(0, (p - 0.18) / 0.82);
        const a = ch.userData.ang as number;
        const rad = R * (0.35 + dp * 0.58);
        ch.position.set(Math.cos(a) * rad, dp * 2.8 * unit * Math.sin(dp * Math.PI), Math.sin(a) * rad);
        ch.rotation.x += dt * 3.8;
        ch.rotation.y += dt * 2.9;
      }
      for (const sr of shockRings) sr.visible = p > 0.05;
      if (shockRings[0]) {
        shockRings[0].scale.setScalar(1.2 + p * 6.5);
        shockMat.uniforms.uOpacity.value = (1 - p * 0.7) * 0.72 * f;
      }
      if (shockRings[1]) shockRings[1].visible = false;
      if (impactCore) impactCore.visible = false;
    } else if (phase === 'emerge') {
      const ease = 1 - Math.pow(1 - p, 3.0);
      const rearBack = Math.sin(Math.min(1, p * 1.1) * Math.PI * 0.5);
      basaltMat.emissiveIntensity = 0.5 + p * 0.35;
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const ang = m.userData.ang as number;
        m.position.set(Math.cos(ang) * R, 0, Math.sin(ang) * R);
        m.rotation.x = -0.22 - rearBack * 0.14;
      }
      const openDist = R * (0.86 + rearBack * 0.18);
      const liftY = -5.3 * unit + ease * 5.0 * unit;
      for (const g of gauntlets) {
        // Palms rear wide open with slight vibration
        const shake = Math.sin(elapsed * 26 + g.side) * 0.08 * unit * p;
        setGauntletPose(g, openDist + shake, liftY, -0.28 * rearBack, 0.06 + (1 - p) * 0.12);
      }
      for (let i = 0; i < debrisChunks.length; i++) {
        const ch = debrisChunks[i];
        ch.visible = true;
        const a = (ch.userData.ang as number) + elapsed * 0.85;
        const rad = R * (0.68 + 0.12 * Math.sin(elapsed * 4 + i));
        ch.position.set(Math.cos(a) * rad, (1.4 + p * 2.6 + Math.sin(elapsed * 5 + i) * 0.45) * unit, Math.sin(a) * rad);
        ch.rotation.x += dt * 3.1;
        ch.rotation.z += dt * 2.4;
      }
      if (shockRings[0]) {
        shockRings[0].visible = true;
        shockRings[0].scale.setScalar(2.0 + Math.sin(elapsed * 10) * 0.25 + p * 4.2);
      }
      if (shockRings[1]) shockRings[1].visible = false;
      shockMat.uniforms.uOpacity.value = 0.52 * f;
      if (impactCore && impactCoreMat) {
        impactCore.visible = p > 0.4;
        impactCore.scale.setScalar(0.35 + p * 0.85);
        impactCoreMat.uniforms.uOpacity.value = Math.max(0, (p - 0.4) * 0.9) * f;
      }
    } else if (phase === 'crush') {
      const slam = Math.min(1, Math.pow(p, 0.55));
      basaltMat.emissiveIntensity = 0.85 + slam * 0.55;
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const ang = m.userData.ang as number;
        const rad = R * (1.0 - slam * 0.44);
        m.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
        m.rotation.x = -0.36 + slam * 0.82;
      }
      // Violent inward clap — fingers clench into crushing stone fists
      const clapDist = R * (1.04 - slam * 0.78);
      const curl = 0.08 + slam * 0.92;
      for (const g of gauntlets) {
        setGauntletPose(g, clapDist, -0.3 * unit + slam * 0.42 * unit, -0.28 + slam * 0.56, curl);
      }
      for (let i = 0; i < debrisChunks.length; i++) {
        const ch = debrisChunks[i];
        ch.visible = true;
        const a = (ch.userData.ang as number) + slam * 0.5;
        const rad = R * (0.42 + slam * 0.92);
        ch.position.set(Math.cos(a) * rad, (2.8 + Math.sin(slam * Math.PI) * 3.4) * unit, Math.sin(a) * rad);
        ch.rotation.x += dt * 7.5;
        ch.rotation.y += dt * 6.2;
      }
      for (let i = 0; i < shockRings.length; i++) {
        const sr = shockRings[i];
        sr.visible = true;
        sr.scale.setScalar(1.2 + slam * (8.5 + i * 2.8));
      }
      shockMat.uniforms.uOpacity.value = (1 - slam * 0.35) * 0.92 * f;
      if (impactCore && impactCoreMat) {
        impactCore.visible = true;
        impactCore.scale.setScalar(1.1 + Math.sin(slam * Math.PI) * 3.6);
        impactCoreMat.uniforms.uOpacity.value = (0.95 - slam * 0.2) * f;
      }
    } else if (phase === 'shatter') {
      const sink = Math.max(0, (p - 0.35) / 0.65);
      const punchDown = Math.min(1, p / 0.28);
      basaltMat.emissiveIntensity = Math.max(0.18, 1.05 * (1 - p * 0.72));
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const ang = m.userData.ang as number;
        const rad = R * (0.56 + punchDown * 0.16);
        m.position.set(Math.cos(ang) * rad, -sink * 5.2 * unit, Math.sin(ang) * rad);
        m.rotation.x = 0.46 + sink * 0.18;
      }
      // Locked fists punch downward into the earth then sink back into the fissure
      for (const g of gauntlets) {
        setGauntletPose(
          g,
          R * (0.26 + sink * 0.12),
          0.12 * unit - punchDown * 1.9 * unit - sink * 4.6 * unit,
          0.28,
          1.0
        );
      }
      for (let i = 0; i < debrisChunks.length; i++) {
        const ch = debrisChunks[i];
        ch.visible = true;
        const a = (ch.userData.ang as number) + p * 0.4;
        const spd = ch.userData.speed as number;
        const rad = R * (0.9 + p * 1.35 * spd);
        const arcY = Math.max(0.2 * unit, (3.2 * (1 - p * 1.1) + Math.sin(p * Math.PI) * 2.1) * unit);
        ch.position.set(Math.cos(a) * rad, arcY, Math.sin(a) * rad);
        ch.rotation.x += dt * 5.4;
        ch.rotation.z += dt * 4.2;
      }
      for (let i = 0; i < shockRings.length; i++) {
        const sr = shockRings[i];
        const rp = Math.max(0, Math.min(1, p * 1.35 - i * 0.18));
        sr.visible = rp > 0.01;
        sr.scale.setScalar(1.8 + rp * (9.2 + i * 2.6));
      }
      shockMat.uniforms.uOpacity.value = Math.max(0, 1 - p * 1.05) * 0.85 * f;
      if (impactCore && impactCoreMat) {
        impactCore.visible = p < 0.55;
        impactCore.scale.setScalar(1.8 + p * 3.8);
        impactCoreMat.uniforms.uOpacity.value = Math.max(0, 1 - p * 1.9) * 0.78 * f;
      }
    } else {
      // 'preview'
      basaltMat.emissiveIntensity = 0.52 + Math.sin(elapsed * 4.2) * 0.16;
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const ang = (m.userData.ang as number) + elapsed * 0.35;
        m.position.set(Math.cos(ang) * R * 0.96, -0.18 * unit + Math.sin(elapsed * 3.2 + i) * 0.05, Math.sin(ang) * R * 0.96);
        m.rotation.set(0.18, -ang + Math.PI * 0.5, 0);
      }
      const breath = Math.sin(elapsed * 4.5) * 0.08;
      for (const g of gauntlets) {
        setGauntletPose(g, R * (0.88 - breath * 0.35), -0.35 * unit + breath * 0.18, -0.14 + breath * 0.4, 0.55 + breath * 0.8);
      }
      for (let i = 0; i < debrisChunks.length; i++) {
        const ch = debrisChunks[i];
        ch.visible = true;
        const a = (ch.userData.ang as number) - elapsed * 1.1;
        ch.position.set(Math.cos(a) * R * 0.72, 0.25 + Math.sin(elapsed * 4 + i) * 0.12, Math.sin(a) * R * 0.72);
        ch.rotation.x += dt * 2.2;
        ch.rotation.y += dt * 2.8;
      }
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    faultDisc,
    monoliths,
    gauntlets,
    debrisChunks,
    shockRings,
    impactCore,
    animate,
    dispose,
  };
}

// ==================== SKY LAUNCH COMPOSITE 3D MODEL ====================

export interface SkyLaunchRig {
  group: THREE.Group;
  coreBeam: THREE.Mesh;
  mainColumn: THREE.Mesh;
  outerShroud: THREE.Mesh;
  ribbons: THREE.Mesh[];
  liftRings: { mesh: THREE.Mesh; phase: number; speed: number; baseR: number }[];
  wingFins: THREE.Mesh[];
  crownRing: THREE.Mesh | null;
  groundDecal: THREE.Mesh | null;
  groundDisc: THREE.Mesh | null;
  halo: THREE.Sprite | null;
  animate: (dt: number, elapsed: number, fade: number, spinMult?: number) => void;
  dispose: () => void;
}

export interface SkyLaunchBuildOptions {
  streamTex?: THREE.Texture | null;
  groundTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  height?: number;
  baseRadius?: number;
  topRadius?: number;
  preview?: boolean;
}

function skyLaunchRadiusAt(t: number, baseR: number, topR: number): number {
  const clampT = Math.max(0, Math.min(1, t));
  // Compressed launch nozzle throat around t=0.18, accelerating outward into a wide sunlit sky-crown
  const pinch = 1 - 0.32 * Math.exp(-Math.pow((clampT - 0.16) / 0.14, 2));
  const flare = Math.pow(clampT, 1.55);
  return (baseR + (topR - baseR) * flare) * pinch + Math.pow(1 - clampT, 5) * baseR * 0.38;
}

/**
 * Open-ended curved nozzle-to-crown updraft column geometry pivoted at bottom-center (y = 0..height).
 */
export function createSkyLaunchPillarGeo(
  baseR = 1.25,
  topR = 3.5,
  height = 11.4,
  radialSegs = 34,
  heightSegs = 22
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    pts.push(new THREE.Vector2(Math.max(0.06, skyLaunchRadiusAt(t, baseR, topR)), t * height));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Composite multi-part 3D Sky Launch updraft column rig:
 * - Radiant golden-white solar launch lance core
 * - Primary sculpted cyan-to-azure gale jet column with animated slipstream shader
 * - Counter-rotating outer high-altitude cloud-shear veil
 * - 4 sculpted helical ascending wing-stream ribbons
 * - 4 rising & expanding kinetic lift rings racing from floor to crown
 * - 6 sculpted radial turbine wing fins pitched upward at the launch throat
 * - Dual-layer wind-rose ground seal & animated turbine disc
 * - Crown halo ring & vertical skyglow flare
 */
export function buildSkyLaunchModel(opts: SkyLaunchBuildOptions = {}): SkyLaunchRig {
  const isPreview = Boolean(opts.preview);
  const H = opts.height ?? (isPreview ? 1.45 : 11.5);
  const rBase = opts.baseRadius ?? (isPreview ? 0.18 : 1.25);
  const rTop = opts.topRadius ?? (isPreview ? 0.56 : 3.55);

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Inner golden-white solar launch core spear
  const coreMat = trackMat(
    createSkyLaunchColumnMaterial({
      coreHex: 0xffffff,
      skyHex: 0xfef08a,
      deepHex: 0x38bdf8,
      opacity: isPreview ? 0.88 : 0.84,
      liftSpeed: 4.2,
      twist: 3.4,
      swayAmp: isPreview ? 0.02 : 0.08,
      streamMap: opts.streamTex ?? null,
    })
  );
  const coreBeam = new THREE.Mesh(
    trackGeo(createSkyLaunchPillarGeo(rBase * 0.48, rTop * 0.38, H * 0.96, isPreview ? 18 : 28, isPreview ? 12 : 18)),
    coreMat
  );
  group.add(coreBeam);

  // 2. Primary swirling sky-gale jet funnel
  const mainMat = trackMat(
    createSkyLaunchColumnMaterial({
      coreHex: 0xfef9c3,
      skyHex: 0x7dd3fc,
      deepHex: 0x0284c7,
      opacity: isPreview ? 0.9 : 0.88,
      liftSpeed: 3.1,
      twist: 2.7,
      swayAmp: isPreview ? 0.03 : 0.16,
      streamMap: opts.streamTex ?? null,
    })
  );
  const mainColumn = new THREE.Mesh(
    trackGeo(createSkyLaunchPillarGeo(rBase, rTop, H, isPreview ? 22 : 36, isPreview ? 14 : 24)),
    mainMat
  );
  group.add(mainColumn);

  // 3. Outer translucent wind-shear shroud
  const outerShroudMat = trackMat(
    opts.streamTex
      ? new THREE.MeshBasicMaterial({
          map: opts.streamTex,
          color: 0xbae6fd,
          transparent: true,
          opacity: isPreview ? 0.34 : 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      : createWindShearMaterial(0xffffff, 0x7dd3fc, isPreview ? 0.32 : 0.34)
  );
  const outerShroud = new THREE.Mesh(
    trackGeo(createSkyLaunchPillarGeo(rBase * 1.24, rTop * 1.15, H * 0.9, isPreview ? 18 : 30, isPreview ? 10 : 18)),
    outerShroudMat
  );
  group.add(outerShroud);

  // 4. Sculpted helical wing-stream ribbons racing skyward
  const ribbonCount = isPreview ? 2 : 4;
  const ribbonMat = trackMat(
    createSkyLaunchRibbonMaterial(0xfef9c3, 0x38bdf8, isPreview ? 0.86 : 0.9)
  );
  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    const rMesh = new THREE.Mesh(
      trackGeo(
        createHelicalRibbonGeo(
          rBase * (0.95 + (i % 2) * 0.18),
          rTop * (0.98 + (i % 2) * 0.14),
          H * (0.9 + (i % 2) * 0.08),
          isPreview ? 1.35 : 1.55 + (i % 2) * 0.2,
          isPreview ? 0.11 : 0.48 + (i % 2) * 0.14,
          isPreview ? 28 : 48,
          (i / ribbonCount) * Math.PI * 2,
          1.45
        )
      ),
      ribbonMat
    );
    group.add(rMesh);
    ribbons.push(rMesh);
  }

  // 5. Ascending kinetic lift rings racing from launch base to crown
  const ringCount = isPreview ? 2 : 4;
  const liftRingMat = trackMat(createWindShearMaterial(0xfef9c3, 0x7dd3fc, isPreview ? 0.65 : 0.58));
  const liftRings: SkyLaunchRig['liftRings'] = [];
  for (let i = 0; i < ringCount; i++) {
    const baseR = skyLaunchRadiusAt(0.35, rBase * 1.05, rTop * 1.02);
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(baseR, isPreview ? 0.022 : 0.072, 6, 36)),
      liftRingMat
    );
    mesh.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.06 : -0.06);
    group.add(mesh);
    liftRings.push({
      mesh,
      phase: i / ringCount,
      speed: 0.72 + (i % 2) * 0.14,
      baseR,
    });
  }

  // 6. Sculpted radial wing-turbine crescent fins tilted upward around the launch collar
  const finCount = isPreview ? 3 : 6;
  const finMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: isPreview ? 0.68 : 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const finGeo = trackGeo(createSculptedWindCrescentGeo(isPreview ? 0.16 : 0.92, isPreview ? 0.04 : 0.18));
  const wingFins: THREE.Mesh[] = [];
  const finAnchorY = isPreview ? H * 0.25 : H * 0.14;
  const finR = skyLaunchRadiusAt(0.14, rBase, rTop) * 1.08;
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(Math.cos(a) * finR, finAnchorY, Math.sin(a) * finR);
    fin.rotation.set(0.38, -a + Math.PI / 2, 0.52);
    group.add(fin);
    wingFins.push(fin);
  }

  // 7. Crown solar wind halo ring near the upper exhaust
  let crownRing: THREE.Mesh | null = null;
  let crownRingMat: THREE.ShaderMaterial | null = null;
  if (!isPreview) {
    crownRingMat = trackMat(createWindShearMaterial(0xffffff, 0xfde047, 0.48));
    crownRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(rTop * 0.68, rTop * 1.28, 36)), crownRingMat);
    crownRing.rotation.x = -Math.PI / 2;
    crownRing.position.y = H * 0.88;
    group.add(crownRing);
  }

  // 8. Dual-layer wind-rose launch pad decal & animated ground turbine shader disc
  let groundDecal: THREE.Mesh | null = null;
  let groundDecalMat: THREE.MeshBasicMaterial | null = null;
  let groundDisc: THREE.Mesh | null = null;
  let groundDiscMat: THREE.ShaderMaterial | null = null;
  if (!isPreview) {
    groundDecalMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.groundTex ?? null,
        color: 0xffffff,
        transparent: true,
        opacity: opts.groundTex ? 0.86 : 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    groundDecal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rBase * 6.4, rBase * 6.4)), groundDecalMat);
    groundDecal.rotation.x = -Math.PI / 2;
    groundDecal.position.y = 0.05;
    group.add(groundDecal);

    groundDiscMat = trackMat(createSkyLaunchGroundDiscMaterial(0xfef9c3, 0x38bdf8, 0.84));
    groundDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rBase * 5.8, rBase * 5.8)), groundDiscMat);
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = 0.09;
    group.add(groundDisc);
  }

  // 9. Vertical sky-gold atmospheric flare sprite
  let halo: THREE.Sprite | null = null;
  if (!isPreview && opts.flareTex) {
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo = new THREE.Sprite(haloMat);
    halo.scale.set(rTop * 2.5, H * 1.12, 1);
    halo.position.y = H * 0.48;
    group.add(halo);
  }

  const baseCoreOp = isPreview ? 0.88 : 0.84;
  const baseMainOp = isPreview ? 0.9 : 0.88;
  const baseOuterOp = isPreview ? 0.34 : 0.36;
  const baseRibbonOp = isPreview ? 0.86 : 0.9;
  const baseLiftRingOp = isPreview ? 0.65 : 0.58;
  const baseFinOp = isPreview ? 0.68 : 0.62;
  const baseCrownOp = 0.48;
  const baseDecalOp = opts.groundTex ? 0.86 : 0.0;
  const baseGroundDiscOp = 0.84;
  const baseHaloOp = 0.36;

  const animate = (dt: number, elapsed: number, fade: number, spinMult = 1.0) => {
    const f = Math.max(0, Math.min(1, fade));
    coreBeam.rotation.y += dt * 5.8 * spinMult;
    mainColumn.rotation.y -= dt * 4.1 * spinMult;
    outerShroud.rotation.y += dt * 2.9 * spinMult;

    coreMat.uniforms.uOpacity.value = baseCoreOp * f;
    mainMat.uniforms.uOpacity.value = baseMainOp * f;
    if (outerShroudMat instanceof THREE.MeshBasicMaterial) outerShroudMat.opacity = baseOuterOp * f;
    else if (outerShroudMat instanceof THREE.ShaderMaterial && outerShroudMat.uniforms.uOpacity) {
      outerShroudMat.uniforms.uOpacity.value = baseOuterOp * f;
    }
    ribbonMat.uniforms.uOpacity.value = baseRibbonOp * f;
    if (liftRingMat.uniforms.uOpacity) liftRingMat.uniforms.uOpacity.value = baseLiftRingOp * f;
    finMat.opacity = baseFinOp * f;
    if (crownRingMat && crownRingMat.uniforms.uOpacity) crownRingMat.uniforms.uOpacity.value = baseCrownOp * f;
    if (groundDecalMat) groundDecalMat.opacity = baseDecalOp * f;
    if (groundDiscMat) groundDiscMat.uniforms.uOpacity.value = baseGroundDiscOp * f;
    if (halo) halo.material.opacity = baseHaloOp * f;

    ribbons.forEach((rm, i) => {
      rm.rotation.y += dt * (i % 2 === 0 ? 5.6 : -4.8) * spinMult;
    });

    for (const r of liftRings) {
      const lift = (elapsed * r.speed * spinMult + r.phase) % 1;
      r.mesh.position.y = H * (0.04 + lift * 0.9);
      const currR = skyLaunchRadiusAt(lift, rBase * 1.06, rTop * 1.04);
      r.mesh.scale.setScalar(currR / Math.max(0.05, r.baseR));
      r.mesh.rotation.z += dt * 4.2 * spinMult;
    }

    const finOrbitSpin = elapsed * 4.4 * spinMult;
    for (let i = 0; i < wingFins.length; i++) {
      const a = (i / wingFins.length) * Math.PI * 2 + finOrbitSpin;
      const fin = wingFins[i];
      fin.position.x = Math.cos(a) * finR;
      fin.position.z = Math.sin(a) * finR;
      fin.position.y = finAnchorY + Math.sin(elapsed * 8 + i) * (isPreview ? 0.04 : 0.22);
      fin.rotation.y = -a + Math.PI / 2;
    }

    if (crownRing) {
      crownRing.rotation.z -= dt * 3.2 * spinMult;
      const p = 1 + Math.sin(elapsed * 8) * 0.06;
      crownRing.scale.setScalar(p);
    }
    if (groundDecal) groundDecal.rotation.z += dt * 3.6 * spinMult;
    if (groundDisc) groundDisc.rotation.z -= dt * 2.2 * spinMult;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    coreBeam,
    mainColumn,
    outerShroud,
    ribbons,
    liftRings,
    wingFins,
    crownRing,
    groundDecal,
    groundDisc,
    halo,
    animate,
    dispose,
  };
}

// ==================== RECREATED TREE ROOT ATTACK (ANCIENT LIVING PRISON) ====================

/**
 * Custom gnarled, fluted, tapered organic root tube geometry along a 3D spline.
 * Maps uv.x around the circumference [0..1] and uv.y from root base (0) to sharp tip (1)
 * so animated bark sap shaders flow upward along the root.
 */
export function createTaperedRootGeo(
  curve: THREE.CatmullRomCurve3,
  tubularSegs = 22,
  baseRadius = 0.24,
  tipRadius = 0.025,
  radialSegs = 8,
  twistAmp = 0.14,
  ridgeFreq = 3
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const v = i / tubularSegs;
    curve.getPointAt(v, p);
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);

    // Natural root flare at base, knotted swelling mid-trunk, sharp taper at tip
    const baseFlare = Math.pow(Math.max(0, 1 - v * 3.8), 2.0) * baseRadius * 0.42;
    const taper = THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(v, 0.78));
    const knot = 1 + Math.sin(v * Math.PI * 5.0 + twistAmp * 12) * 0.08 * (1 - v * 0.65);
    const rMean = Math.max(0.004, (taper + baseFlare) * knot);
    const twistAngle = v * 2.8 * Math.sign(twistAmp || 1);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2 + twistAngle;
      // Fluted woody bark lobes
      const flute =
        1 +
        Math.sin(theta * ridgeFreq + v * 4.5) * twistAmp * (1 - v * 0.5) +
        Math.cos(theta * (ridgeFreq + 2) - v * 6.0) * (twistAmp * 0.42);
      const r = Math.max(0.003, rMean * flute);

      vertex.copy(p).addScaledVector(n, Math.cos(theta) * r).addScaledVector(b, Math.sin(theta) * r);
      verts.push(vertex.x, vertex.y, vertex.z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const bIdx = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, bIdx, d, bIdx, c, d);
    }
  }

  // Cap the tip cleanly at the final spline point so silhouettes never look hollow
  const tipCenterIdx = verts.length / 3;
  const endPt = curve.getPointAt(1);
  verts.push(endPt.x, endPt.y, endPt.z);
  uvs.push(0.5, 1.0);
  const lastRowStart = tubularSegs * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(lastRowStart + j, lastRowStart + j + 1, tipCenterIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface TreeRootPrisonRig {
  group: THREE.Group;
  primaryRoots: {
    pivot: THREE.Group;
    mesh: THREE.Mesh;
    bud: THREE.Mesh;
    delay: number;
    angle: number;
    baseTilt: number;
  }[];
  vines: THREE.Mesh[];
  mounds: THREE.Mesh[];
  leafCards: THREE.Mesh[];
  ribbons: THREE.Mesh[];
  groundSeal: THREE.Mesh | null;
  groundVortex: THREE.Mesh | null;
  halo: THREE.Sprite | null;
  animate: (dt: number, elapsed: number, grow: number, fade: number, clamp?: number) => void;
  dispose: () => void;
}

export interface TreeRootPrisonOpts {
  barkTex?: THREE.Texture | null;
  groundTex?: THREE.Texture | null;
  leafTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  preview?: boolean;
  radius?: number;
  height?: number;
}

/**
 * Builds the recreated Ancient Living Tree Root Prison composite 3D rig.
 * Pivoted at bottom-center (y = 0) with staggered root claw eruption, twisting vines,
 * sculpted thorns, glowing emerald sap buds, earthen mounds, leaf sprigs, helical sap
 * ribbons, and dual-layer mossy rune ground decals.
 */
export function buildTreeRootPrisonModel(opts: TreeRootPrisonOpts = {}): TreeRootPrisonRig {
  const isPreview = Boolean(opts.preview);
  const R = opts.radius ?? (isPreview ? 0.42 : 2.15);
  const H = opts.height ?? (isPreview ? 0.96 : 3.85);

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared materials
  const barkMat = trackMat(createLivingRootBarkMaterial(opts.barkTex ?? null, 0x4ade80, 0xd9f99d, 1.0));
  const thornMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26170d,
      emissive: 0x166534,
      emissiveIntensity: 0.25,
      roughness: 0.85,
      metalness: 0.04,
      transparent: true,
      opacity: 1.0,
    })
  );
  const budMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xbef264,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ribbonMat = trackMat(createRootSapRibbonMaterial(0xd9f99d, 0x22c55e, isPreview ? 0.72 : 0.8));
  const moundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2718,
      emissive: 0x11210e,
      emissiveIntensity: 0.18,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
      transparent: true,
      opacity: 1.0,
    })
  );
  const leafMat = opts.leafTex
    ? trackMat(
        new THREE.MeshBasicMaterial({
          map: opts.leafTex,
          color: 0xffffff,
          alphaTest: 0.35,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
        })
      )
    : null;

  const thornGeo = trackGeo(new THREE.ConeGeometry(isPreview ? 0.022 : 0.075, isPreview ? 0.1 : 0.36, 5));
  thornGeo.translate(0, isPreview ? 0.05 : 0.18, 0);
  const budGeo = trackGeo(new THREE.OctahedronGeometry(isPreview ? 0.045 : 0.14, 0));
  const leafGeo = trackGeo(new THREE.PlaneGeometry(isPreview ? 0.22 : 0.72, isPreview ? 0.22 : 0.72));
  leafGeo.translate(0, isPreview ? 0.09 : 0.28, 0);

  // 1. Primary gnarled root claws bowing upward and inward to cage the target
  const rootCount = isPreview ? 5 : 8;
  const primaryRoots: TreeRootPrisonRig['primaryRoots'] = [];
  const leafCards: THREE.Mesh[] = [];
  const mounds: THREE.Mesh[] = [];

  for (let i = 0; i < rootCount; i++) {
    const angle = (i / rootCount) * Math.PI * 2 + (i % 2) * 0.12;
    const hVar = H * (0.86 + (i % 3) * 0.12);
    const twistDir = i % 2 === 0 ? 1 : -1;
    const baseR = R * (0.88 + (i % 2) * 0.14);

    // Local spline pivoted at (0,0,0) pointing up along +Y and curving inward along -X
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.08, 0),
      new THREE.Vector3(R * 0.14, hVar * 0.24, twistDir * R * 0.12),
      new THREE.Vector3(-R * 0.12, hVar * 0.56, twistDir * R * 0.28),
      new THREE.Vector3(-R * 0.44, hVar * 0.84, twistDir * R * 0.14),
      new THREE.Vector3(-R * 0.68, hVar * 1.0, -twistDir * R * 0.06),
    ]);
    const rGeo = trackGeo(
      createTaperedRootGeo(
        curve,
        isPreview ? 12 : 20,
        isPreview ? 0.068 : 0.24 + (i % 2) * 0.04,
        isPreview ? 0.012 : 0.032,
        isPreview ? 6 : 8,
        0.16 * twistDir,
        3
      )
    );

    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * baseR, 0, Math.sin(angle) * baseR);
    pivot.rotation.y = -angle;
    const baseTilt = -0.14 + (i % 2) * 0.06;
    pivot.rotation.z = baseTilt;

    const rootMesh = new THREE.Mesh(rGeo, barkMat);
    pivot.add(rootMesh);

    // Sculpted bark thorn barbs jutting along the root spine
    const thornCount = isPreview ? 2 : 4;
    for (let t = 0; t < thornCount; t++) {
      const f = 0.22 + (t / thornCount) * 0.58;
      const pt = curve.getPointAt(f);
      const thorn = new THREE.Mesh(thornGeo, thornMat);
      thorn.position.copy(pt);
      const side = (t + i) % 2 === 0 ? 1 : -1;
      thorn.rotation.set(side * 0.85, t * 1.4, -0.75 + side * 0.4);
      thorn.scale.setScalar(1.0 - f * 0.35);
      pivot.add(thorn);
    }

    // Glowing sap bud / emerald blossom crowning each primary root tip
    const tip = curve.getPointAt(0.95);
    const bud = new THREE.Mesh(budGeo, budMat);
    bud.position.copy(tip);
    pivot.add(bud);

    // Leaf sprig accents clinging near lower trunk elbows
    if (leafMat && (!isPreview || i % 2 === 0)) {
      const lPt = curve.getPointAt(isPreview ? 0.34 : 0.22 + (i % 3) * 0.14);
      const lc = new THREE.Mesh(leafGeo, leafMat);
      lc.position.copy(lPt);
      lc.rotation.set(0.35, angle * 0.8 + i, twistDir * 0.52);
      pivot.add(lc);
      leafCards.push(lc);
    }

    group.add(pivot);
    primaryRoots.push({
      pivot,
      mesh: rootMesh,
      bud,
      delay: (i % 4) * 0.055 + Math.floor(i / 4) * 0.03,
      angle,
      baseTilt,
    });

    // Cracked earthen eruption boulders flanking root bases (full rig only)
    if (!isPreview) {
      const bGeo = trackGeo(createSculptedBoulderGeo(0.28 + (i % 3) * 0.11));
      const boulder = new THREE.Mesh(bGeo, moundMat);
      const bDist = baseR * 1.12;
      boulder.position.set(Math.cos(angle + 0.16) * bDist, 0.08, Math.sin(angle + 0.16) * bDist);
      boulder.scale.set(1.25, 0.62 + (i % 2) * 0.2, 1.0);
      boulder.rotation.set(0.18 * twistDir, angle * 1.3, 0.12);
      group.add(boulder);
      mounds.push(boulder);
    }
  }

  // 2. Secondary twisting vine tendrils weaving up around the prison cage
  const vineCount = isPreview ? 3 : 6;
  const vines: THREE.Mesh[] = [];
  for (let v = 0; v < vineCount; v++) {
    const startA = (v / vineCount) * Math.PI * 2 + 0.3;
    const pts: THREE.Vector3[] = [];
    const segs = 6;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const r = R * (1.02 - u * 0.56) * (0.94 + Math.sin(u * Math.PI * 2) * 0.1);
      const a = startA + u * 2.15 * (v % 2 === 0 ? 1 : -1);
      pts.push(new THREE.Vector3(Math.cos(a) * r, -0.05 + u * H * 0.88, Math.sin(a) * r));
    }
    const vGeo = trackGeo(
      createTaperedRootGeo(
        new THREE.CatmullRomCurve3(pts),
        isPreview ? 14 : 24,
        isPreview ? 0.028 : 0.095,
        isPreview ? 0.008 : 0.018,
        isPreview ? 5 : 6,
        0.12,
        2
      )
    );
    const vMesh = new THREE.Mesh(vGeo, barkMat);
    group.add(vMesh);
    vines.push(vMesh);
  }

  // 3. Animated helical emerald sap energy ribbons swirling upward inside the cage
  const ribbonCount = isPreview ? 2 : 3;
  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    const rrGeo = trackGeo(
      createHelicalRibbonGeo(
        R * (0.86 - i * 0.1),
        R * (0.48 - i * 0.06),
        H * 0.9,
        1.4 + i * 0.2,
        isPreview ? 0.06 : 0.2,
        isPreview ? 22 : 34,
        (i / ribbonCount) * Math.PI * 2,
        1.15
      )
    );
    const rMesh = new THREE.Mesh(rrGeo, ribbonMat);
    rMesh.position.y = 0.06;
    group.add(rMesh);
    ribbons.push(rMesh);
  }

  // 4. Dual-layer mossy ground rune seal & animated ley-line vortex disc
  let groundSeal: THREE.Mesh | null = null;
  let groundSealMat: THREE.MeshBasicMaterial | null = null;
  let groundVortex: THREE.Mesh | null = null;
  let groundVortexMat: THREE.ShaderMaterial | null = null;
  if (!isPreview) {
    groundSealMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.groundTex ?? null,
        color: 0xffffff,
        transparent: true,
        opacity: opts.groundTex ? 0.92 : 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    groundSeal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(R * 3.55, R * 3.55)), groundSealMat);
    groundSeal.rotation.x = -Math.PI / 2;
    groundSeal.position.y = 0.04;
    group.add(groundSeal);

    groundVortexMat = trackMat(createRootGroundVortexMaterial(0xd9f99d, 0x22c55e, 0.78));
    groundVortex = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(R * 3.25, R * 3.25)), groundVortexMat);
    groundVortex.rotation.x = -Math.PI / 2;
    groundVortex.position.y = 0.08;
    group.add(groundVortex);
  }

  // 5. Emerald atmospheric nature glow flare
  let halo: THREE.Sprite | null = null;
  if (!isPreview && opts.flareTex) {
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0x4ade80,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo = new THREE.Sprite(haloMat);
    halo.scale.set(R * 2.4, H * 1.15, 1);
    halo.position.y = H * 0.44;
    group.add(halo);
  }

  const baseRibbonOp = isPreview ? 0.72 : 0.8;
  const baseSealOp = opts.groundTex ? 0.92 : 0.0;
  const baseVortexOp = 0.78;
  const baseHaloOp = 0.34;

  const animate = (dt: number, elapsed: number, grow: number, fade: number, clamp = 0) => {
    const gAll = Math.max(0.001, Math.min(1.08, grow));
    const f = Math.max(0, Math.min(1, fade));
    const c = Math.max(0, Math.min(1, clamp));

    barkMat.uniforms.uOpacity.value = f;
    thornMat.opacity = f;
    moundMat.opacity = f;
    budMat.opacity = 0.95 * f;
    if (leafMat) leafMat.opacity = 0.96 * f;
    ribbonMat.uniforms.uOpacity.value = baseRibbonOp * f * Math.min(1, gAll * 1.2);
    if (groundSealMat) groundSealMat.opacity = baseSealOp * f * Math.min(1, gAll * 1.4);
    if (groundVortexMat) groundVortexMat.uniforms.uOpacity.value = baseVortexOp * f * Math.min(1, gAll * 1.4);
    if (halo) halo.material.opacity = baseHaloOp * f * Math.min(1, gAll * 1.2);

    for (let i = 0; i < primaryRoots.length; i++) {
      const pr = primaryRoots[i];
      const localG = Math.max(0.001, Math.min(1, (gAll - pr.delay) / Math.max(0.25, 1 - pr.delay)));
      // Dramatic overshoot eruption ease-out
      const ease = 1 - Math.pow(1 - localG, 3);
      pr.pivot.scale.set(0.75 + ease * 0.25, Math.max(0.001, ease), 0.75 + ease * 0.25);
      // Roots spread slightly when bursting up, then clamp inward around the target
      const breath = Math.sin(elapsed * 4.5 + i * 1.1) * 0.035;
      pr.pivot.rotation.z = pr.baseTilt + c * 0.24 + (1 - ease) * -0.18 + breath;
      pr.bud.scale.setScalar((0.78 + 0.34 * Math.sin(elapsed * 7.2 + i * 1.7)) * ease);
    }

    for (let v = 0; v < vines.length; v++) {
      const vg = Math.max(0.001, Math.min(1, (gAll - v * 0.04) / 0.75));
      vines[v].scale.set(0.88 + vg * 0.12, vg, 0.88 + vg * 0.12);
      vines[v].rotation.y += dt * (v % 2 === 0 ? 0.12 : -0.1);
    }

    for (let i = 0; i < mounds.length; i++) {
      const mg = Math.min(1, gAll * 1.55);
      mounds[i].scale.y = (0.62 + (i % 2) * 0.2) * mg;
    }

    for (let i = 0; i < ribbons.length; i++) {
      ribbons[i].rotation.y += dt * (i % 2 === 0 ? 2.4 : -1.9);
      ribbons[i].scale.setScalar(0.82 + gAll * 0.18 + Math.sin(elapsed * 5 + i) * 0.04);
    }

    if (groundSeal) {
      groundSeal.rotation.z += dt * 0.32;
      groundSeal.scale.setScalar(0.45 + Math.min(1, gAll * 1.35) * 0.55);
    }
    if (groundVortex) {
      groundVortex.rotation.z -= dt * 0.9;
      groundVortex.scale.setScalar(0.45 + Math.min(1, gAll * 1.35) * 0.55);
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    primaryRoots,
    vines,
    mounds,
    leafCards,
    ribbons,
    groundSeal,
    groundVortex,
    halo,
    animate,
    dispose,
  };
}

// ==================== RECREATED GRAVE HANDS (NECROMANTIC BINDING RIFT) ====================

/**
 * Sculpted ancient skeletal/spectral forearm geometry with flared wrist notch,
 * muscular/bony taper, and longitudinal tendon flutes.
 */
export function createGraveForearmGeo(
  height = 1.95,
  baseR = 0.26,
  wristR = 0.135,
  radialSegs = 12
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(Math.max(0.01, baseR * 1.15), 0.0),
    new THREE.Vector2(baseR * 1.02, height * 0.18),
    new THREE.Vector2(baseR * 0.88, height * 0.42),
    new THREE.Vector2(baseR * 0.72, height * 0.66),
    new THREE.Vector2(wristR * 0.94, height * 0.88),
    new THREE.Vector2(wristR * 1.12, height * 1.0),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const hNorm = Math.max(0, Math.min(1, py / Math.max(0.01, height)));
    const ang = Math.atan2(pz, px);
    // Subtle ulna/radius bone fluting & twist
    const flute = 1 + Math.sin(ang * 2.0 + hNorm * 1.4) * 0.14 + Math.cos(ang * 5.0 - hNorm * 2.2) * 0.05;
    pos.setXYZ(i, px * flute * 0.92, py, pz * flute * 1.12);
  }
  geo.computeVertexNormals();
  return geo;
}

export type GraveHandTargetPart = 'ankleL' | 'kneeR' | 'waist' | 'shoulderL' | 'head' | 'preview';

export interface GraveHandFinger {
  proximal: THREE.Group;
  distal: THREE.Group;
  spreadAngle: number;
  isThumb: boolean;
}

export interface GraveHandUnit {
  pivot: THREE.Group;
  wrist: THREE.Group;
  fingers: GraveHandFinger[];
  shackle: THREE.Mesh;
  targetPart: GraveHandTargetPart;
  delay: number;
  angle: number;
  pitPos: THREE.Vector3;
  baseYaw: number;
  reachDist: number;
  wristBaseEuler: THREE.Euler;
}

export interface GraveHandsRig {
  group: THREE.Group;
  hands: GraveHandUnit[];
  tombstones: THREE.Mesh[];
  ribbons: THREE.Mesh[];
  wisps: { sprite: THREE.Sprite; baseA: number; rad: number; phase: number; baseY: number }[];
  graveSeal: THREE.Mesh | null;
  graveVortex: THREE.Mesh | null;
  halo: THREE.Sprite | null;
  animate: (dt: number, elapsed: number, rise: number, lean: number, curl: number, fade: number) => void;
  dispose: () => void;
}

export interface GraveHandsOpts {
  boneTex?: THREE.Texture | null;
  groundTex?: THREE.Texture | null;
  wispTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  preview?: boolean;
  radius?: number;
}

interface GraveBodyGripSpec {
  part: GraveHandTargetPart;
  pitAngle: number;
  pitRadiusMult: number;
  gripOffset: THREE.Vector3;
  armArchLift: number;
  armThick: number;
  handScale: number;
  wristRoll: number;
  wristPitch: number;
  fingerLenMult: number;
  delay: number;
}

/**
 * Builds the recreated Necromantic Grave Hands composite 3D rig.
 * Pivoted at bottom-center (y = 0) with 5 distinct anatomical skeletal arms rising from
 * different positions around the grave pit so each hand grabs a different body part:
 * left ankle, right knee, waist/torso, left shoulder, and crown of the head.
 */
export function buildGraveHandsModel(opts: GraveHandsOpts = {}): GraveHandsRig {
  const isPreview = Boolean(opts.preview);
  const R = opts.radius ?? (isPreview ? 0.0 : 1.72);

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const armMat = trackMat(createGraveArmMaterial(opts.boneTex ?? null, 0xc084fc, 0xf3e8ff, 0.96));
  const shackleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e132c,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.48,
      metalness: 0.78,
      roughness: 0.34,
      transparent: true,
      opacity: 1.0,
    })
  );
  const clawTipMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf5d0fe,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const slabMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261f33,
      emissive: 0x2e1065,
      emissiveIntensity: 0.22,
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
      transparent: true,
      opacity: 1.0,
    })
  );
  const ribbonMat = trackMat(createGraveSoulRibbonMaterial(0xf5d0fe, 0x7c3aed, isPreview ? 0.72 : 0.8));

  const previewForearmH = 0.46;
  const shackleGeo = trackGeo(
    new THREE.CylinderGeometry(isPreview ? 0.072 : 0.175, isPreview ? 0.068 : 0.165, isPreview ? 0.06 : 0.18, 8)
  );
  const spikeGeo = trackGeo(new THREE.ConeGeometry(isPreview ? 0.015 : 0.036, isPreview ? 0.055 : 0.15, 4));

  // Beveled trapezoidal palm plate (palm sits at y=0..palmH extending along +Y of wrist space)
  const palmW = isPreview ? 0.16 : 0.42;
  const palmH = isPreview ? 0.19 : 0.46;
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-palmW * 0.34, 0);
  palmShape.lineTo(palmW * 0.34, 0);
  palmShape.lineTo(palmW * 0.54, palmH * 0.85);
  palmShape.lineTo(palmW * 0.38, palmH);
  palmShape.lineTo(-palmW * 0.38, palmH);
  palmShape.lineTo(-palmW * 0.54, palmH * 0.85);
  palmShape.closePath();
  const palmGeo = trackGeo(
    new THREE.ExtrudeGeometry(palmShape, {
      depth: isPreview ? 0.036 : 0.095,
      bevelEnabled: true,
      bevelThickness: isPreview ? 0.016 : 0.04,
      bevelSize: isPreview ? 0.014 : 0.034,
      bevelSegments: 2,
    })
  );
  palmGeo.translate(0, 0, -(isPreview ? 0.018 : 0.0475));
  palmGeo.rotateY(Math.PI / 2); // Inner palm faces -X, back of hand faces +X

  // Shared tapered phalanx and hooked talon distal claw geometries
  const phalanxGeo = trackGeo(
    createTaperedRootGeo(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(isPreview ? -0.015 : -0.04, isPreview ? 0.09 : 0.25, 0),
        new THREE.Vector3(isPreview ? -0.02 : -0.055, isPreview ? 0.17 : 0.48, 0),
      ]),
      isPreview ? 6 : 8,
      isPreview ? 0.022 : 0.056,
      isPreview ? 0.015 : 0.038,
      isPreview ? 5 : 6,
      0.04,
      2
    )
  );
  const talonGeo = trackGeo(
    createTaperedRootGeo(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(isPreview ? -0.018 : -0.05, isPreview ? 0.075 : 0.22, 0),
        new THREE.Vector3(isPreview ? -0.06 : -0.17, isPreview ? 0.15 : 0.44, 0),
      ]),
      isPreview ? 6 : 8,
      isPreview ? 0.016 : 0.042,
      isPreview ? 0.004 : 0.009,
      isPreview ? 5 : 6,
      0.03,
      2
    )
  );
  const clawGlowGeo = trackGeo(new THREE.OctahedronGeometry(isPreview ? 0.012 : 0.032, 0));

  // 5 distinct anatomical hand target presets (left ankle, right knee, waist, left shoulder, head)
  const specs: GraveBodyGripSpec[] = isPreview
    ? [
        {
          part: 'preview',
          pitAngle: 0,
          pitRadiusMult: 0,
          gripOffset: new THREE.Vector3(0, previewForearmH, 0),
          armArchLift: 0,
          armThick: 1.0,
          handScale: 1.0,
          wristRoll: 0,
          wristPitch: 0,
          fingerLenMult: 1.0,
          delay: 0,
        },
      ]
    : [
        {
          // Low swift claw wrapping horizontally around the left ankle / shin
          part: 'ankleL',
          pitAngle: 2.58,
          pitRadiusMult: 0.68,
          gripOffset: new THREE.Vector3(-0.22, 0.34, 0.08),
          armArchLift: 0.14,
          armThick: 0.85,
          handScale: 0.84,
          wristRoll: Math.PI * 0.46,
          wristPitch: 0.2,
          fingerLenMult: 0.92,
          delay: 0.0,
        },
        {
          // Front-right hand gripping around the right knee / thigh
          part: 'kneeR',
          pitAngle: 0.56,
          pitRadiusMult: 0.78,
          gripOffset: new THREE.Vector3(0.24, 0.82, 0.18),
          armArchLift: 0.24,
          armThick: 0.95,
          handScale: 0.96,
          wristRoll: -Math.PI * 0.44,
          wristPitch: 0.15,
          fingerLenMult: 1.0,
          delay: 0.07,
        },
        {
          // Massive hulking vice hand clamping around the waist / torso
          part: 'waist',
          pitAngle: -0.92,
          pitRadiusMult: 0.88,
          gripOffset: new THREE.Vector3(0.24, 1.32, -0.14),
          armArchLift: 0.36,
          armThick: 1.32,
          handScale: 1.24,
          wristRoll: Math.PI * 0.48,
          wristPitch: 0.12,
          fingerLenMult: 1.12,
          delay: 0.14,
        },
        {
          // Tall sinuously curved left-flank arm digging down over the left shoulder
          part: 'shoulderL',
          pitAngle: 3.34,
          pitRadiusMult: 0.98,
          gripOffset: new THREE.Vector3(-0.34, 1.76, -0.02),
          armArchLift: 0.56,
          armThick: 1.06,
          handScale: 1.04,
          wristRoll: 0.18,
          wristPitch: 0.86,
          fingerLenMult: 1.06,
          delay: 0.2,
        },
        {
          // Towering spidery skull-crushing hand plunging straight over the crown of the head
          part: 'head',
          pitAngle: -2.02,
          pitRadiusMult: 1.04,
          gripOffset: new THREE.Vector3(0.02, 2.28, -0.12),
          armArchLift: 0.72,
          armThick: 1.02,
          handScale: 1.14,
          wristRoll: -0.08,
          wristPitch: 1.18,
          fingerLenMult: 1.22,
          delay: 0.26,
        },
      ];

  const hands: GraveHandUnit[] = [];

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const pitPos = isPreview
      ? new THREE.Vector3(0, 0, 0)
      : new THREE.Vector3(Math.cos(sp.pitAngle) * R * sp.pitRadiusMult, 0, Math.sin(sp.pitAngle) * R * sp.pitRadiusMult);

    // Direction vector in XZ from pit toward target body part so local +X points outward (away from grip) and -X points inward toward body part
    const toTarget = isPreview
      ? new THREE.Vector3(-1, 0, 0)
      : new THREE.Vector3(sp.gripOffset.x - pitPos.x, 0, sp.gripOffset.z - pitPos.z);
    const reachDist = Math.max(0.001, toTarget.length());
    const baseYaw = isPreview ? 0 : Math.atan2(-toTarget.z, toTarget.x) + Math.PI;
    // Wait: if rotation.y = theta, local -X maps to (-cos(theta), 0, sin(theta)).
    // Setting theta = Math.atan2(toTarget.z, -toTarget.x) aligns local -X directly with toTarget!
    const alignedYaw = isPreview ? 0 : Math.atan2(toTarget.z, -toTarget.x);

    const pivot = new THREE.Group();
    pivot.position.copy(pitPos);
    pivot.rotation.y = alignedYaw;

    // Wrist anchor in pivot-local space: target lies along local -X at distance reachDist and height gripOffset.y
    const localWrist = isPreview
      ? new THREE.Vector3(0, previewForearmH, 0)
      : new THREE.Vector3(-reachDist, sp.gripOffset.y, 0);

    // Sculpted sinuous curved forearm reaching from pit base (0,-0.25,0) up to localWrist
    let forearmGeo: THREE.BufferGeometry;
    if (isPreview) {
      forearmGeo = trackGeo(createGraveForearmGeo(previewForearmH, 0.08, 0.048, 8));
    } else {
      const p0 = new THREE.Vector3(0, -0.35, 0);
      const p1 = new THREE.Vector3(
        -reachDist * 0.22,
        Math.max(0.18, sp.gripOffset.y * 0.42 + sp.armArchLift * 0.45),
        (i % 2 === 0 ? 1 : -1) * 0.14
      );
      const p2 = new THREE.Vector3(
        -reachDist * 0.72,
        Math.max(0.26, sp.gripOffset.y * 0.92 + sp.armArchLift),
        (i % 2 === 0 ? -1 : 1) * 0.08
      );
      const armCurve = new THREE.CatmullRomCurve3([p0, p1, p2, localWrist]);
      forearmGeo = trackGeo(
        createTaperedRootGeo(
          armCurve,
          14,
          0.22 * sp.armThick,
          0.115 * sp.handScale,
          8,
          0.11 * (i % 2 === 0 ? 1 : -1),
          2
        )
      );
    }

    const forearm = new THREE.Mesh(forearmGeo, armMat);
    pivot.add(forearm);

    // Iron shackle clamped right around the wrist joint
    const shackle = new THREE.Mesh(shackleGeo, shackleMat);
    shackle.position.copy(localWrist);
    shackle.scale.setScalar(sp.handScale);
    if (!isPreview) {
      shackle.rotation.z = sp.wristPitch * 0.55;
    }
    for (let s = 0; s < 4; s++) {
      const sa = (s / 4) * Math.PI * 2 + Math.PI / 4;
      const spike = new THREE.Mesh(spikeGeo, shackleMat);
      const sr = isPreview ? 0.076 : 0.185;
      spike.position.set(Math.cos(sa) * sr, 0, Math.sin(sa) * sr);
      spike.rotation.z = -Math.cos(sa) * (Math.PI / 2);
      spike.rotation.x = Math.sin(sa) * (Math.PI / 2);
      shackle.add(spike);
    }
    pivot.add(shackle);

    // Articulated wrist + beveled palm + 5 clawed fingers oriented directly onto the body part
    const wrist = new THREE.Group();
    wrist.position.copy(localWrist);
    wrist.scale.setScalar(sp.handScale);
    const wristBaseEuler = new THREE.Euler(0, sp.wristRoll, sp.wristPitch, 'YXZ');
    wrist.rotation.copy(wristBaseEuler);

    const palm = new THREE.Mesh(palmGeo, armMat);
    wrist.add(palm);

    // 5 anatomical fingers (thumb + index + middle + ring + pinky)
    const fingerSpecs: { zOff: number; yOff: number; scale: number; spread: number; isThumb: boolean }[] = [
      { zOff: palmW * 0.56, yOff: palmH * 0.42, scale: 0.78, spread: -0.58, isThumb: true },
      { zOff: palmW * 0.34, yOff: palmH * 0.96, scale: 0.95, spread: -0.22, isThumb: false },
      { zOff: palmW * 0.08, yOff: palmH * 1.0, scale: 1.12, spread: 0.0, isThumb: false },
      { zOff: -palmW * 0.17, yOff: palmH * 0.96, scale: 0.98, spread: 0.18, isThumb: false },
      { zOff: -palmW * 0.4, yOff: palmH * 0.88, scale: 0.8, spread: 0.36, isThumb: false },
    ];
    const fingers: GraveHandFinger[] = [];
    for (const fs of fingerSpecs) {
      const fScale = fs.scale * sp.fingerLenMult;
      const proximal = new THREE.Group();
      proximal.position.set(0, fs.yOff, fs.zOff);
      proximal.rotation.x = fs.spread * (sp.part === 'head' ? 0.72 : 0.55);
      if (fs.isThumb) proximal.rotation.y = 0.58;

      const f1 = new THREE.Mesh(phalanxGeo, armMat);
      f1.scale.setScalar(fScale);
      proximal.add(f1);

      const distal = new THREE.Group();
      distal.position.set((isPreview ? -0.02 : -0.055) * fScale, (isPreview ? 0.17 : 0.48) * fScale, 0);
      const f2 = new THREE.Mesh(talonGeo, armMat);
      f2.scale.setScalar(fScale);
      distal.add(f2);

      const glowTip = new THREE.Mesh(clawGlowGeo, clawTipMat);
      glowTip.position.set((isPreview ? -0.06 : -0.17) * fScale, (isPreview ? 0.15 : 0.44) * fScale, 0);
      distal.add(glowTip);

      proximal.add(distal);
      wrist.add(proximal);
      fingers.push({ proximal, distal, spreadAngle: fs.spread, isThumb: fs.isThumb });
    }

    pivot.add(wrist);
    group.add(pivot);
    hands.push({
      pivot,
      wrist,
      fingers,
      shackle,
      targetPart: sp.part,
      delay: sp.delay,
      angle: sp.pitAngle,
      pitPos,
      baseYaw: baseYaw || alignedYaw,
      reachDist,
      wristBaseEuler,
    });
  }

  // 2. Jagged obsidian grave slab / tombstone shards ringing the pit (full only)
  const tombstones: THREE.Mesh[] = [];
  if (!isPreview) {
    const slabGeo = trackGeo(new THREE.BoxGeometry(0.58, 1.05, 0.18));
    slabGeo.translate(0, 0.46, 0);
    for (let s = 0; s < 6; s++) {
      const sa = (s / 6) * Math.PI * 2 + 0.62;
      const dist = R * 1.18 + (s % 2) * 0.25;
      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.position.set(Math.cos(sa) * dist, 0, Math.sin(sa) * dist);
      slab.rotation.set(0.18 * (s % 2 === 0 ? 1 : -1), -sa + Math.PI / 2, (s % 2 === 0 ? -1 : 1) * 0.28);
      slab.scale.set(0.75 + (s % 3) * 0.28, 0.55 + (s % 2) * 0.55, 0.9);
      group.add(slab);
      tombstones.push(slab);
    }
  }

  // 3. Helical spectral binding ribbons rising inside the hand cage
  const ribbonCount = isPreview ? 1 : 3;
  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    const rrGeo = trackGeo(
      createHelicalRibbonGeo(
        isPreview ? 0.28 : R * (0.86 - i * 0.1),
        isPreview ? 0.16 : R * (0.48 - i * 0.06),
        isPreview ? 0.85 : 3.0,
        isPreview ? 1.25 : 1.55 + i * 0.18,
        isPreview ? 0.045 : 0.18,
        isPreview ? 20 : 32,
        (i / ribbonCount) * Math.PI * 2,
        1.15
      )
    );
    const rMesh = new THREE.Mesh(rrGeo, ribbonMat);
    rMesh.position.y = isPreview ? 0.04 : 0.06;
    group.add(rMesh);
    ribbons.push(rMesh);
  }

  // 4. Dual-layer Abyssal Grave Pit decals (full only)
  let graveSeal: THREE.Mesh | null = null;
  let graveSealMat: THREE.MeshBasicMaterial | null = null;
  let graveVortex: THREE.Mesh | null = null;
  let graveVortexMat: THREE.ShaderMaterial | null = null;
  if (!isPreview) {
    graveSealMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.groundTex ?? null,
        color: 0xffffff,
        transparent: true,
        opacity: opts.groundTex ? 0.96 : 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    graveSeal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(R * 3.8, R * 3.8)), graveSealMat);
    graveSeal.rotation.x = -Math.PI / 2;
    graveSeal.position.y = 0.04;
    group.add(graveSeal);

    graveVortexMat = trackMat(createGraveAbyssGroundMaterial(0xe9d5ff, 0x7c3aed, 0.82));
    graveVortex = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(R * 3.55, R * 3.55)), graveVortexMat);
    graveVortex.rotation.x = -Math.PI / 2;
    graveVortex.position.y = 0.08;
    group.add(graveVortex);
  }

  // 5. Rising ghostly soul-mist sprites orbiting the pit rim
  const wisps: GraveHandsRig['wisps'] = [];
  if (!isPreview && opts.wispTex) {
    const wispMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.wispTex,
        color: 0xd8b4fe,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(wispMat);
      const baseA = (i / 5) * Math.PI * 2;
      const rad = R * (0.9 + (i % 2) * 0.35);
      const baseY = 0.55 + (i % 3) * 0.45;
      sp.position.set(Math.cos(baseA) * rad, baseY, Math.sin(baseA) * rad);
      sp.scale.set(1.65, 1.9, 1);
      group.add(sp);
      wisps.push({ sprite: sp, baseA, rad, phase: i * 1.4, baseY });
    }
  }

  // 6. Vertical violet abyss flare sprite
  let halo: THREE.Sprite | null = null;
  if (!isPreview && opts.flareTex) {
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0xa855f7,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo = new THREE.Sprite(haloMat);
    halo.scale.set(R * 2.5, 4.2, 1);
    halo.position.y = 1.65;
    group.add(halo);
  }

  const baseSealOp = opts.groundTex ? 0.96 : 0.0;
  const baseVortexOp = 0.82;
  const baseRibbonOp = isPreview ? 0.72 : 0.8;
  const baseHaloOp = 0.34;

  const animate = (dt: number, elapsed: number, rise: number, lean: number, curl: number, fade: number) => {
    const f = Math.max(0, Math.min(1, fade));
    const rAll = Math.max(0, Math.min(1, rise));
    const lAll = Math.max(0, Math.min(1, lean));
    const cAll = Math.max(0, Math.min(1, curl));

    armMat.uniforms.uOpacity.value = 0.96 * f;
    shackleMat.opacity = f;
    clawTipMat.opacity = 0.92 * f;
    slabMat.opacity = f;
    ribbonMat.uniforms.uOpacity.value = baseRibbonOp * f * Math.min(1, rAll * 1.25);
    if (graveSealMat) graveSealMat.opacity = baseSealOp * f * Math.min(1, rAll * 1.4);
    if (graveVortexMat) graveVortexMat.uniforms.uOpacity.value = baseVortexOp * f * Math.min(1, rAll * 1.4);
    if (halo) halo.material.opacity = baseHaloOp * f * Math.min(1, rAll * 1.2);

    for (let i = 0; i < hands.length; i++) {
      const h = hands[i];
      const localR = isPreview ? 1.0 : Math.max(0, Math.min(1, (rAll - h.delay * 0.55) / Math.max(0.25, 1 - h.delay * 0.55)));
      const easeR = 1 - Math.pow(1 - localR, 3);
      if (!isPreview) {
        // Rise out of the grave pit, then tug slightly downward while gripping the body part
        const tugY = cAll > 0.4 ? Math.sin(elapsed * 5.2 + i * 1.5) * 0.04 - (cAll - 0.4) * 0.1 : 0;
        h.pivot.position.y = -2.25 * (1 - easeR) + tugY;
        // Lean slightly back from target while rising, then lunge inward onto the exact body part as lean -> 1
        h.pivot.rotation.z = -(1 - lAll) * 0.38 + Math.sin(elapsed * 4.4 + i) * 0.025;
        h.wrist.rotation.z = h.wristBaseEuler.z + lAll * 0.18;
      }
      h.shackle.rotation.y += dt * (i % 2 === 0 ? 0.55 : -0.45);
      for (const fg of h.fingers) {
        // Fingers open wide before reach, then clamp tight onto the specific body part
        fg.proximal.rotation.z = -0.34 + cAll * (fg.isThumb ? 0.96 : 1.22) + Math.sin(elapsed * 5.6 + i) * 0.04;
        fg.distal.rotation.z = 0.06 + cAll * 1.15;
      }
    }

    for (let i = 0; i < tombstones.length; i++) {
      const sEase = Math.min(1, rAll * 1.5);
      tombstones[i].scale.y = (0.55 + (i % 2) * 0.55) * sEase;
    }

    for (let i = 0; i < ribbons.length; i++) {
      ribbons[i].rotation.y += dt * (i % 2 === 0 ? 2.1 : -1.7);
      ribbons[i].scale.setScalar(0.84 + rAll * 0.16 + Math.sin(elapsed * 4.5 + i) * 0.04);
    }

    for (const w of wisps) {
      const a = w.baseA + elapsed * 0.65;
      w.sprite.position.set(
        Math.cos(a) * w.rad,
        w.baseY + Math.sin(elapsed * 2.1 + w.phase) * 0.35 + (1 - f) * 0.6,
        Math.sin(a) * w.rad
      );
      w.sprite.material.opacity = 0.42 * f * Math.min(1, rAll * 1.2);
    }

    if (graveSeal) {
      graveSeal.rotation.z += dt * 0.34;
      graveSeal.scale.setScalar(0.55 + Math.min(1, rAll * 1.35) * 0.45);
    }
    if (graveVortex) {
      graveVortex.rotation.z -= dt * 0.88;
      graveVortex.scale.setScalar(0.55 + Math.min(1, rAll * 1.35) * 0.45);
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    hands,
    tombstones,
    ribbons,
    wisps,
    graveSeal,
    graveVortex,
    halo,
    animate,
    dispose,
  };
}

// ==================== SMALL BLACK HOLE COMPOSITE RIG ====================

export type BlackHoleTheme = 'base' | 'fire' | 'water' | 'light' | 'earth';

export interface BlackHoleOpts {
  accretionTex?: THREE.Texture | null;
  lensingTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  radius?: number;
  preview?: boolean;
}

export interface BlackHoleRig {
  group: THREE.Group;
  coreSphere: THREE.Mesh;
  lensingShell: THREE.Mesh;
  accretionDisk: THREE.Mesh;
  einsteinHalo: THREE.Mesh;
  photonRings: THREE.Mesh[];
  infallRibbons: THREE.Mesh[];
  polarJets: THREE.Mesh[];
  debrisShards: THREE.Mesh[];
  halo: THREE.Sprite | null;
  theme: BlackHoleTheme;
  setTheme: (theme: BlackHoleTheme) => void;
  animate: (dt: number, elapsed: number, growScale: number, spinMult?: number) => void;
  dispose: () => void;
}

interface BlackHolePalette {
  abyss: number;
  photon: number;
  corona: number;
  diskInner: number;
  diskOuter: number;
  lensingCore: number;
  lensingRim: number;
  halo: number;
  jetOuter: number;
  jetOp: number;
  shardCol: number;
  shardEmissive: number;
  shardScale: number;
  spinFactor: number;
}

const BLACK_HOLE_PALETTES: Record<BlackHoleTheme, BlackHolePalette> = {
  base: {
    abyss: 0x010004,
    photon: 0xf5d0fe,
    corona: 0x9333ea,
    diskInner: 0xfef0ff,
    diskOuter: 0x7e22ce,
    lensingCore: 0x16032b,
    lensingRim: 0xc084fc,
    halo: 0x8a4fd0,
    jetOuter: 0xc084fc,
    jetOp: 0.22,
    shardCol: 0x3b2a54,
    shardEmissive: 0x581c87,
    shardScale: 1.0,
    spinFactor: 1.0,
  },
  fire: {
    abyss: 0x060100,
    photon: 0xfef08a,
    corona: 0xea580c,
    diskInner: 0xfef9c3,
    diskOuter: 0xea580c,
    lensingCore: 0x7c2d12,
    lensingRim: 0xf97316,
    halo: 0xf97316,
    jetOuter: 0xf97316,
    jetOp: 0.42,
    shardCol: 0x7c2d12,
    shardEmissive: 0xf97316,
    shardScale: 1.25,
    spinFactor: 1.35,
  },
  water: {
    abyss: 0x000308,
    photon: 0xe0f2fe,
    corona: 0x0284c7,
    diskInner: 0xe0f2fe,
    diskOuter: 0x0284c7,
    lensingCore: 0x0c4a6e,
    lensingRim: 0x7dd3fc,
    halo: 0x38bdf8,
    jetOuter: 0x38bdf8,
    jetOp: 0.34,
    shardCol: 0x38bdf8,
    shardEmissive: 0x0ea5e9,
    shardScale: 1.25,
    spinFactor: 1.15,
  },
  light: {
    abyss: 0x04020a,
    photon: 0xffffff,
    corona: 0xfacc15,
    diskInner: 0xffffff,
    diskOuter: 0xf59e0b,
    lensingCore: 0x3b0764,
    lensingRim: 0xfde047,
    halo: 0xfde047,
    jetOuter: 0xfde047,
    jetOp: 0.88,
    shardCol: 0xfef08a,
    shardEmissive: 0xfacc15,
    shardScale: 1.15,
    spinFactor: 1.85,
  },
  earth: {
    abyss: 0x040201,
    photon: 0xfef3c7,
    corona: 0xb45309,
    diskInner: 0xfef3c7,
    diskOuter: 0xb45309,
    lensingCore: 0x271911,
    lensingRim: 0xd6c7a9,
    halo: 0xb45309,
    jetOuter: 0xd97706,
    jetOp: 0.26,
    shardCol: 0x8c6343,
    shardEmissive: 0xb45309,
    shardScale: 2.0,
    spinFactor: 1.22,
  },
};

/**
 * Builds a multi-layered composite 3D Small Black Hole rig:
 * 1. Pitch-black relativistic event-horizon sphere with turbulent photon rim
 * 2. Translucent gravitational distortion Fresnel shell
 * 3. Tilted Keplerian plasma accretion disk plane
 * 4. Orthogonal Einstein gravitational-lensing halo ring
 * 5. Dual counter-orbiting inner photon torus rings
 * 6. Inward-spiraling gravity capture ribbons
 * 7. Relativistic polar jets, orbiting debris shards, and atmospheric halo flare (full mode)
 */
export function buildBlackHoleModel(opts: BlackHoleOpts = {}): BlackHoleRig {
  const isPreview = Boolean(opts.preview);
  const R = opts.radius ?? 1.0;
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const group = new THREE.Group();
  let currentTheme: BlackHoleTheme = 'base';
  const initPal = BLACK_HOLE_PALETTES.base;

  // 1. Pitch-black relativistic event-horizon sphere
  const coreGeo = trackGeo(new THREE.SphereGeometry(R * 0.48, isPreview ? 18 : 28, isPreview ? 14 : 22));
  const coreMat = trackMat(
    createBlackHoleEventHorizonMaterial(initPal.abyss, initPal.photon, initPal.corona, 1.0)
  );
  const coreSphere = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreSphere);

  // 2. Gravitational distortion Fresnel shell around the event horizon
  const lensingGeo = trackGeo(new THREE.SphereGeometry(R * 0.84, isPreview ? 16 : 24, isPreview ? 12 : 18));
  const lensingMat = trackMat(
    createFresnelPlasmaMaterial(initPal.lensingCore, initPal.lensingRim, 0.9, 2.0, true)
  );
  const lensingShell = new THREE.Mesh(lensingGeo, lensingMat);
  group.add(lensingShell);

  // 3. Tilted equatorial relativistic plasma accretion disk
  const accretionPivot = new THREE.Group();
  accretionPivot.rotation.set(1.22, 0.16, 0);
  const diskGeo = trackGeo(new THREE.PlaneGeometry(R * 3.6, R * 3.6));
  const diskMat = trackMat(
    createBlackHoleAccretionMaterial(opts.accretionTex ?? null, initPal.diskInner, initPal.diskOuter, 0.94, 2.8)
  );
  const accretionDisk = new THREE.Mesh(diskGeo, diskMat);
  accretionPivot.add(accretionDisk);
  group.add(accretionPivot);

  // 4. Orthogonal gravitational-lensing Einstein halo
  const haloPivot = new THREE.Group();
  haloPivot.rotation.set(0.18, 0.24, 0.32);
  const einsteinGeo = trackGeo(new THREE.PlaneGeometry(R * 2.85, R * 2.85));
  const einsteinMat = trackMat(
    createBlackHoleAccretionMaterial(opts.lensingTex ?? null, initPal.photon, initPal.corona, 0.72, -1.9)
  );
  const einsteinHalo = new THREE.Mesh(einsteinGeo, einsteinMat);
  haloPivot.add(einsteinHalo);
  group.add(haloPivot);

  // 5. Dual counter-orbiting inner photon torus rings
  const photonRings: THREE.Mesh[] = [];
  const photonMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 2; i++) {
    const prGeo = trackGeo(
      new THREE.TorusGeometry(R * (0.64 + i * 0.16), R * (0.018 - i * 0.004), 8, isPreview ? 28 : 44)
    );
    const prMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i === 0 ? initPal.photon : initPal.lensingRim,
        transparent: true,
        opacity: i === 0 ? 0.88 : 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const prMesh = new THREE.Mesh(prGeo, prMat);
    prMesh.rotation.set(0.55 + i * 0.75, 0.4 - i * 0.85, i * 0.4);
    group.add(prMesh);
    photonRings.push(prMesh);
    photonMats.push(prMat);
  }

  // 6. Inward-spiraling gravity capture ribbons
  const ribbonCount = isPreview ? 2 : 4;
  const ribbonHeight = R * 1.35;
  const ribbonMat = trackMat(
    createBlackHoleStreamRibbonMaterial(initPal.photon, initPal.diskOuter, isPreview ? 0.68 : 0.82)
  );
  const infallRibbons: THREE.Mesh[] = [];
  const ribbonPivots: THREE.Group[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    const piv = new THREE.Group();
    piv.rotation.set(
      (i % 2 === 0 ? 0.42 : -0.38) + i * 0.16,
      (i / ribbonCount) * Math.PI * 2,
      i % 2 === 0 ? 0.28 : -0.34
    );
    const rGeo = trackGeo(
      createHelicalRibbonGeo(
        R * 1.48,
        R * 0.44,
        ribbonHeight,
        1.85,
        isPreview ? 0.065 : 0.14,
        isPreview ? 24 : 36,
        (i / ribbonCount) * Math.PI * 2,
        1.35
      )
    );
    const rMesh = new THREE.Mesh(rGeo, ribbonMat);
    rMesh.position.y = -ribbonHeight * 0.5;
    piv.add(rMesh);
    group.add(piv);
    ribbonPivots.push(piv);
    infallRibbons.push(rMesh);
  }

  // 7. Relativistic polar jets, orbiting debris shards, and atmospheric halo flare (full mode only)
  const polarJets: THREE.Mesh[] = [];
  let jetMat: THREE.ShaderMaterial | null = null;
  const debrisShards: THREE.Mesh[] = [];
  let shardMat: THREE.MeshStandardMaterial | null = null;
  const shardMeta: { orbitR: number; yAmp: number; phase: number; speed: number; baseScale: number }[] = [];
  let halo: THREE.Sprite | null = null;
  let haloMat: THREE.SpriteMaterial | null = null;

  if (!isPreview) {
    jetMat = trackMat(createEnergyBeamMaterial(0xffffff, initPal.jetOuter, initPal.jetOp));
    for (const sign of [-1, 1]) {
      const jetGeo = trackGeo(new THREE.CylinderGeometry(R * 0.08, R * 0.30, R * 4.4, 14, 1, true));
      const jet = new THREE.Mesh(jetGeo, jetMat);
      jet.position.y = sign * R * 2.35;
      if (sign < 0) jet.rotation.x = Math.PI;
      group.add(jet);
      polarJets.push(jet);
    }

    shardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: initPal.shardCol,
        emissive: initPal.shardEmissive,
        emissiveIntensity: 0.48,
        roughness: 0.58,
        metalness: 0.35,
      })
    );
    for (let k = 0; k < 6; k++) {
      const sGeo = trackGeo(createSculptedBoulderGeo(R * 0.13, 2.3 + k * 1.1));
      const shard = new THREE.Mesh(sGeo, shardMat);
      const a = (k / 6) * Math.PI * 2;
      const orbitR = R * (1.28 + (k % 3) * 0.18);
      const baseScale = 0.78 + (k % 2) * 0.32;
      shard.position.set(Math.cos(a) * orbitR, Math.sin(a * 2) * R * 0.32, Math.sin(a) * orbitR);
      shard.scale.setScalar(baseScale);
      group.add(shard);
      debrisShards.push(shard);
      shardMeta.push({
        orbitR,
        yAmp: R * (0.28 + (k % 2) * 0.14),
        phase: a,
        speed: 3.1 + (k % 3) * 0.55,
        baseScale,
      });
    }

    if (opts.flareTex) {
      haloMat = trackMat(
        new THREE.SpriteMaterial({
          map: opts.flareTex,
          color: initPal.halo,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo = new THREE.Sprite(haloMat);
      halo.scale.set(R * 3.4, R * 3.4, 1);
      group.add(halo);
    }
  }

  let activeSpinFactor = initPal.spinFactor;
  let activeShardScale = initPal.shardScale;

  const setTheme = (theme: BlackHoleTheme) => {
    currentTheme = theme;
    const pal = BLACK_HOLE_PALETTES[theme];
    activeSpinFactor = pal.spinFactor;
    activeShardScale = pal.shardScale;

    (coreMat.uniforms.uAbyssCol.value as THREE.Color).setHex(pal.abyss);
    (coreMat.uniforms.uPhotonCol.value as THREE.Color).setHex(pal.photon);
    (coreMat.uniforms.uCoronaCol.value as THREE.Color).setHex(pal.corona);

    (lensingMat.uniforms.uCoreCol.value as THREE.Color).setHex(pal.lensingCore);
    (lensingMat.uniforms.uRimCol.value as THREE.Color).setHex(pal.lensingRim);

    (diskMat.uniforms.uInnerCol.value as THREE.Color).setHex(pal.diskInner);
    (diskMat.uniforms.uOuterCol.value as THREE.Color).setHex(pal.diskOuter);
    diskMat.uniforms.uSpinRate.value = 2.8 * pal.spinFactor;

    (einsteinMat.uniforms.uInnerCol.value as THREE.Color).setHex(pal.photon);
    (einsteinMat.uniforms.uOuterCol.value as THREE.Color).setHex(pal.corona);
    einsteinMat.uniforms.uSpinRate.value = -1.9 * pal.spinFactor;

    (ribbonMat.uniforms.uCoreCol.value as THREE.Color).setHex(pal.photon);
    (ribbonMat.uniforms.uOuterCol.value as THREE.Color).setHex(pal.diskOuter);

    if (photonMats[0]) photonMats[0].color.setHex(pal.photon);
    if (photonMats[1]) photonMats[1].color.setHex(pal.lensingRim);

    if (jetMat) {
      (jetMat.uniforms.uOuterCol.value as THREE.Color).setHex(pal.jetOuter);
      jetMat.uniforms.uOpacity.value = pal.jetOp;
    }

    if (shardMat) {
      shardMat.color.setHex(pal.shardCol);
      shardMat.emissive.setHex(pal.shardEmissive);
      shardMat.emissiveIntensity = theme === 'earth' ? 0.32 : 0.62;
    }
    for (let i = 0; i < debrisShards.length; i++) {
      debrisShards[i].scale.setScalar(shardMeta[i].baseScale * pal.shardScale);
    }

    if (haloMat) {
      haloMat.color.setHex(pal.halo);
      haloMat.opacity = theme === 'base' ? 0.28 : 0.38;
    }
  };

  const animate = (dt: number, elapsed: number, growScale: number, spinMult = 1) => {
    const s = Math.max(0.01, growScale);
    group.scale.setScalar(s);

    const effectiveSpin = spinMult * activeSpinFactor;
    accretionDisk.rotation.z += dt * 3.4 * effectiveSpin;
    einsteinHalo.rotation.z -= dt * 2.2 * effectiveSpin;

    if (photonRings[0]) photonRings[0].rotation.z -= dt * 4.8 * effectiveSpin;
    if (photonRings[1]) photonRings[1].rotation.z += dt * 3.9 * effectiveSpin;

    for (let i = 0; i < infallRibbons.length; i++) {
      infallRibbons[i].rotation.y += dt * (3.2 + i * 0.45) * effectiveSpin;
    }

    for (let i = 0; i < polarJets.length; i++) {
      polarJets[i].rotation.y += dt * (i === 0 ? 4.5 : -4.5) * effectiveSpin;
      const jetScaleXZ = currentTheme === 'light' ? 1.18 + Math.sin(elapsed * 14) * 0.14 : 0.92;
      polarJets[i].scale.set(jetScaleXZ, 1.0, jetScaleXZ);
    }

    for (let i = 0; i < debrisShards.length; i++) {
      const sm = shardMeta[i];
      const ang = elapsed * sm.speed * effectiveSpin + sm.phase;
      debrisShards[i].position.set(
        Math.cos(ang) * sm.orbitR,
        Math.sin(ang * 2.0) * sm.yAmp,
        Math.sin(ang) * sm.orbitR
      );
      debrisShards[i].rotation.x += dt * 3.8 * effectiveSpin;
      debrisShards[i].rotation.y += dt * 4.6 * effectiveSpin;
      debrisShards[i].scale.setScalar(sm.baseScale * activeShardScale);
    }

    if (currentTheme === 'light') {
      group.rotation.z = Math.sin(elapsed * 2.4) * 0.28;
    } else {
      group.rotation.z *= Math.max(0, 1 - dt * 5);
    }

    if (halo) {
      const pulse = 1 + 0.08 * Math.sin(elapsed * 6.5);
      halo.scale.set(R * 3.4 * pulse, R * 3.4 * pulse, 1);
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    coreSphere,
    lensingShell,
    accretionDisk,
    einsteinHalo,
    photonRings,
    infallRibbons,
    polarJets,
    debrisShards,
    halo,
    get theme() {
      return currentTheme;
    },
    setTheme,
    animate,
    dispose,
  };
}

// ==================== METEORIC BEAM COMPOSITE RIG ====================

export interface MeteoricBeamOpts {
  coreTex?: THREE.Texture | null;
  impactTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  outerRingTex?: THREE.Texture | null;
  muzzleCoreTex?: THREE.Texture | null;
  radiusScale?: number;
  preview?: boolean;
}

export interface MeteoricBeamRig {
  group: THREE.Group;
  beamPivot: THREE.Group;
  innerCore: THREE.Mesh;
  midPlasma: THREE.Mesh;
  outerSheath: THREE.Mesh;
  finGrp: THREE.Group;
  helixRibbons: THREE.Mesh[];
  shockRings: THREE.Mesh[];
  shards: THREE.Mesh[];
  muzzleOuter: THREE.Mesh | null;
  muzzleCoreDisc: THREE.Mesh | null;
  muzzleSphere: THREE.Mesh;
  muzzleCorona: THREE.Mesh;
  muzzleFlare: THREE.Sprite | null;
  impactGrp: THREE.Group;
  impactCore: THREE.Mesh;
  impactCorona: THREE.Mesh;
  impactBurst: THREE.Mesh;
  impactRings: THREE.Mesh[];
  impactFlare: THREE.Sprite | null;
  update: (
    dt: number,
    elapsed: number,
    fromPos: THREE.Vector3,
    endPos: THREE.Vector3,
    camPos: THREE.Vector3 | null,
    fade: number,
    pulse?: number
  ) => void;
  dispose: () => void;
}

/**
 * Builds a unified composite 3D Meteoric Beam cannon rig:
 * 1. Incandescent white-violet core cylinder with custom relativistic streak shader
 * 2. Turbulent amethyst mid-plasma jacket cylinder
 * 3. Spinning astral magenta outer energy sheath cylinder
 * 4. 3 intersecting crackling plasma fin blades
 * 5. Corkscrew helical energy ribbons coiling down the beam shaft
 * 6. Racing cosmic shockwave torus rings shooting from muzzle to impact
 * 7. Tumbling sculpted meteoric rock shards glowing violet (full mode)
 * 8. Wand muzzle focusing reticle + plasma core + corona + flare sprite
 * 9. Cataclysmic supernova impact sphere + corona + vortex burst disc + shock rings + flare
 */
export function buildMeteoricBeamModel(opts: MeteoricBeamOpts = {}): MeteoricBeamRig {
  const isPreview = Boolean(opts.preview);
  const rs = opts.radiusScale ?? (isPreview ? 0.22 : 1.0);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const group = new THREE.Group();
  const beamPivot = new THREE.Group();
  group.add(beamPivot);

  const makeUnitCyl = (radialSegs: number) => {
    const g = new THREE.CylinderGeometry(1, 1, 1, radialSegs, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, 0.5);
    return trackGeo(g);
  };

  // 1. Blinding incandescent core cylinder
  const innerCoreMat = trackMat(
    createMeteoricBeamCoreMaterial(opts.coreTex ?? null, 0xffffff, 0xfdf4ff, 0xc026d3, 0.96, 15.0)
  );
  const innerCore = new THREE.Mesh(makeUnitCyl(isPreview ? 14 : 20), innerCoreMat);

  // 2. Turbulent amethyst mid-plasma jacket
  const midPlasmaMat = trackMat(createEnergyBeamMaterial(0xf5d0fe, 0xa855f7, 0.68));
  const midPlasma = new THREE.Mesh(makeUnitCyl(isPreview ? 14 : 20), midPlasmaMat);

  // 3. Outer spinning astral energy sheath
  const outerSheathMat = trackMat(
    createMeteoricBeamCoreMaterial(opts.coreTex ?? null, 0xe879f9, 0x9333ea, 0x4c1d95, 0.42, -9.5)
  );
  const outerSheath = new THREE.Mesh(makeUnitCyl(isPreview ? 14 : 22), outerSheathMat);
  beamPivot.add(innerCore, midPlasma, outerSheath);

  // 4. 3 intersecting crackling plasma fin blades
  const finGrp = new THREE.Group();
  const finGeo = trackGeo(
    new THREE.PlaneGeometry(4.4 * rs, 1, 1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  );
  const finMat = trackMat(createCracklingBeamFinMaterial(0xffffff, 0xf0abfc, 0x9333ea, 0.78));
  for (let f = 0; f < 3; f++) {
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.rotation.z = (f * Math.PI) / 3;
    finGrp.add(fin);
  }
  beamPivot.add(finGrp);

  // 5. Corkscrew helical energy ribbons racing along the beam (+Z after rotateX(PI/2))
  const ribbonCount = isPreview ? 2 : 3;
  const helixRibbons: THREE.Mesh[] = [];
  const helixMat = trackMat(createMeteoricSheathRibbonMaterial(0xfdf4ff, 0xa855f7, isPreview ? 0.8 : 0.88));
  for (let h = 0; h < ribbonCount; h++) {
    const rBase = (1.35 + h * 0.24) * rs;
    const hGeo = createHelicalRibbonGeo(
      rBase,
      rBase * 1.08,
      1.0,
      isPreview ? 2.1 : 3.8 + h * 0.65,
      (isPreview ? 0.34 : 0.42) * rs,
      isPreview ? 24 : 44,
      (h / ribbonCount) * Math.PI * 2,
      1.0
    );
    hGeo.rotateX(Math.PI / 2);
    trackGeo(hGeo);
    const hMesh = new THREE.Mesh(hGeo, helixMat);
    beamPivot.add(hMesh);
    helixRibbons.push(hMesh);
  }

  // 6. Racing cosmic shockwave rings along the beam barrel
  const shockRingCount = isPreview ? 2 : 5;
  const shockRings: THREE.Mesh[] = [];
  const shockRingMats: THREE.MeshBasicMaterial[] = [];
  const srGeo = trackGeo(new THREE.TorusGeometry(1.75 * rs, 0.085 * rs, 8, isPreview ? 22 : 32));
  for (let i = 0; i < shockRingCount; i++) {
    const srMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf5d0fe : 0xc026d3,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const rm = new THREE.Mesh(srGeo, srMat);
    beamPivot.add(rm);
    shockRings.push(rm);
    shockRingMats.push(srMat);
  }

  // 7. Tumbling sculpted meteoric rock shards spirally shearing around the beam (full mode)
  const shards: THREE.Mesh[] = [];
  const shardMeta: { phase: number; speed: number; orbitR: number; spinX: number; spinY: number; baseScale: number }[] = [];
  let shardMat: THREE.MeshStandardMaterial | null = null;
  if (!isPreview) {
    shardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b175e,
        emissive: 0xc026d3,
        emissiveIntensity: 0.88,
        roughness: 0.45,
        metalness: 0.32,
        transparent: true,
        opacity: 0.95,
      })
    );
    for (let k = 0; k < 8; k++) {
      const sGeo = trackGeo(createSculptedBoulderGeo(0.24 * rs, 1.4 + k * 0.95));
      const shard = new THREE.Mesh(sGeo, shardMat);
      beamPivot.add(shard);
      shards.push(shard);
      shardMeta.push({
        phase: k / 8,
        speed: 0.58 + (k % 3) * 0.16,
        orbitR: (1.55 + (k % 3) * 0.28) * rs,
        spinX: 3.5 + (k % 3) * 1.4,
        spinY: 4.2 + (k % 2) * 1.6,
        baseScale: 0.78 + (k % 3) * 0.28,
      });
    }
  }

  // 8. Wand muzzle focusing reticle + plasma core + corona + flare
  let muzzleOuter: THREE.Mesh | null = null;
  let muzzleOuterMat: THREE.MeshBasicMaterial | null = null;
  if (opts.outerRingTex) {
    muzzleOuterMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.outerRingTex,
        color: 0xc084fc,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    muzzleOuter = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.9 * rs, 3.9 * rs)), muzzleOuterMat);
    muzzleOuter.position.z = 0.28 * rs;
    beamPivot.add(muzzleOuter);
  }

  let muzzleCoreDisc: THREE.Mesh | null = null;
  let muzzleCoreDiscMat: THREE.MeshBasicMaterial | null = null;
  if (opts.muzzleCoreTex) {
    muzzleCoreDiscMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.muzzleCoreTex,
        color: 0xf5d0fe,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    muzzleCoreDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.5 * rs, 2.5 * rs)), muzzleCoreDiscMat);
    muzzleCoreDisc.position.z = 0.34 * rs;
    beamPivot.add(muzzleCoreDisc);
  }

  const muzzleSphereMat = trackMat(createFresnelPlasmaMaterial(0xffffff, 0xf5d0fe, 0.94, 1.4));
  const muzzleSphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.62 * rs, isPreview ? 12 : 18, isPreview ? 10 : 14)),
    muzzleSphereMat
  );
  muzzleSphere.position.z = 0.42 * rs;

  const muzzleCoronaMat = trackMat(createFresnelPlasmaMaterial(0xf0abfc, 0x9333ea, 0.62, 1.95));
  const muzzleCorona = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.06 * rs, isPreview ? 12 : 16, isPreview ? 10 : 12)),
    muzzleCoronaMat
  );
  muzzleCorona.position.z = 0.42 * rs;
  beamPivot.add(muzzleSphere, muzzleCorona);

  let muzzleFlare: THREE.Sprite | null = null;
  let muzzleFlareMat: THREE.SpriteMaterial | null = null;
  if (opts.flareTex) {
    muzzleFlareMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0xe879f9,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    muzzleFlare = new THREE.Sprite(muzzleFlareMat);
    muzzleFlare.position.set(0, 0, 0.25 * rs);
    muzzleFlare.scale.setScalar(3.8 * rs);
    beamPivot.add(muzzleFlare);
  }

  // 9. Cataclysmic supernova impact vortex assembly
  const impactGrp = new THREE.Group();
  const impactCoreMat = trackMat(createFresnelPlasmaMaterial(0xffffff, 0xf0abfc, 0.96, 1.32));
  const impactCore = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.72 * rs, isPreview ? 14 : 20, isPreview ? 10 : 16)),
    impactCoreMat
  );
  const impactCoronaMat = trackMat(createFresnelPlasmaMaterial(0xf5d0fe, 0x9333ea, 0.74, 1.85));
  const impactCorona = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(2.6 * rs, isPreview ? 12 : 18, isPreview ? 10 : 14)),
    impactCoronaMat
  );
  const impactBurstMat = trackMat(
    createMeteoricImpactVortexMaterial(opts.impactTex ?? null, 0xffffff, 0xe879f9, 0x6b21a8, 0.94)
  );
  const impactBurst = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.2 * rs, 11.2 * rs)), impactBurstMat);
  impactGrp.add(impactCore, impactCorona, impactBurst);

  const impactRings: THREE.Mesh[] = [];
  const impactRingMats: THREE.MeshBasicMaterial[] = [];
  if (!isPreview) {
    const irGeo = trackGeo(new THREE.TorusGeometry(2.6 * rs, 0.14 * rs, 8, 36));
    for (let i = 0; i < 2; i++) {
      const irMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xf5d0fe : 0xa855f7,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ir = new THREE.Mesh(irGeo, irMat);
      impactGrp.add(ir);
      impactRings.push(ir);
      impactRingMats.push(irMat);
    }
  }

  let impactFlare: THREE.Sprite | null = null;
  let impactFlareMat: THREE.SpriteMaterial | null = null;
  if (opts.flareTex) {
    impactFlareMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0xd946ef,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    impactFlare = new THREE.Sprite(impactFlareMat);
    impactFlare.scale.setScalar(8.8 * rs);
    impactGrp.add(impactFlare);
  }
  group.add(impactGrp);

  const update = (
    dt: number,
    elapsed: number,
    fromPos: THREE.Vector3,
    endPos: THREE.Vector3,
    camPos: THREE.Vector3 | null,
    fade: number,
    pulse = 1.0
  ) => {
    const f = Math.max(0, Math.min(1, fade));
    const p = Math.max(0.01, pulse) * f;
    const dx = endPos.x - fromPos.x;
    const dy = endPos.y - fromPos.y;
    const dz = endPos.z - fromPos.z;
    const len = Math.max(0.15, Math.hypot(dx, dy, dz));

    beamPivot.position.copy(fromPos);
    beamPivot.lookAt(endPos);

    innerCore.scale.set(0.52 * rs * p, 0.52 * rs * p, len);
    midPlasma.scale.set(1.16 * rs * p, 1.16 * rs * p, len);
    outerSheath.scale.set(1.88 * rs * p, 1.88 * rs * p, len);
    outerSheath.rotation.z += dt * 13.5;

    innerCoreMat.uniforms.uOpacity.value = 0.96 * f;
    midPlasmaMat.uniforms.uOpacity.value = 0.68 * f;
    outerSheathMat.uniforms.uOpacity.value = 0.42 * f;

    finGrp.scale.set(p * 1.04, p * 1.04, len);
    finGrp.rotation.z = elapsed * 2.8 + Math.sin(elapsed * 29) * 0.22;
    finMat.uniforms.uOpacity.value = 0.78 * f;

    for (let i = 0; i < helixRibbons.length; i++) {
      helixRibbons[i].scale.set(p * 1.02, p * 1.02, len);
      helixRibbons[i].rotation.z += dt * (i % 2 === 0 ? 11.5 : -9.0);
    }
    helixMat.uniforms.uOpacity.value = (isPreview ? 0.8 : 0.88) * f;

    for (let i = 0; i < shockRings.length; i++) {
      const prog = (elapsed * (isPreview ? 1.15 : 1.55) + i / shockRings.length) % 1;
      shockRings[i].position.z = Math.min(len, 0.35 * rs + prog * Math.max(0.2, len - 0.6 * rs));
      shockRings[i].rotation.z += dt * (i % 2 === 0 ? 11 : -13);
      shockRings[i].scale.setScalar((0.8 + prog * 0.48) * p);
      shockRingMats[i].opacity = 0.82 * f * (1 - prog * 0.5);
    }

    if (shardMat) shardMat.opacity = 0.95 * f;
    for (let i = 0; i < shards.length; i++) {
      const sm = shardMeta[i];
      const u = (elapsed * sm.speed + sm.phase) % 1;
      const ang = elapsed * 6.4 + sm.phase * Math.PI * 2;
      const rad = sm.orbitR * (0.9 + Math.sin(u * Math.PI) * 0.28) * Math.max(0.3, p);
      shards[i].position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, u * len);
      shards[i].rotation.x += dt * sm.spinX;
      shards[i].rotation.y += dt * sm.spinY;
      shards[i].scale.setScalar(sm.baseScale * Math.max(0.05, f));
    }

    if (muzzleOuter && muzzleOuterMat) {
      muzzleOuter.rotation.z += dt * 8.5;
      muzzleOuter.scale.setScalar(Math.max(0.01, f * (0.96 + Math.sin(elapsed * 22) * 0.06)));
      muzzleOuterMat.opacity = 0.82 * f;
    }
    if (muzzleCoreDisc && muzzleCoreDiscMat) {
      muzzleCoreDisc.rotation.z -= dt * 12.5;
      muzzleCoreDisc.scale.setScalar(Math.max(0.01, f * (0.98 + Math.sin(elapsed * 28) * 0.08)));
      muzzleCoreDiscMat.opacity = 0.88 * f;
    }
    muzzleSphere.scale.setScalar(p * 1.04);
    muzzleSphereMat.uniforms.uOpacity.value = 0.94 * f;
    muzzleCorona.scale.setScalar(p * 1.08);
    muzzleCoronaMat.uniforms.uOpacity.value = 0.62 * f;
    if (muzzleFlare && muzzleFlareMat) {
      muzzleFlare.scale.setScalar(3.8 * rs * Math.max(0.01, f));
      muzzleFlareMat.opacity = 0.78 * f;
    }

    impactGrp.position.copy(endPos);
    impactCore.scale.setScalar(p * 1.12);
    impactCoreMat.uniforms.uOpacity.value = 0.96 * f;
    impactCorona.scale.setScalar(p * 1.16);
    impactCoronaMat.uniforms.uOpacity.value = 0.74 * f;
    if (camPos) {
      impactBurst.lookAt(camPos);
      impactBurst.rotateZ(elapsed * 4.2);
    } else {
      impactBurst.rotation.z += dt * 4.2;
    }
    impactBurst.scale.setScalar(p * 1.12);
    impactBurstMat.uniforms.uOpacity.value = 0.94 * f;

    for (let i = 0; i < impactRings.length; i++) {
      const rp = (elapsed * 2.1 + i * 0.5) % 1;
      if (camPos) impactRings[i].lookAt(camPos);
      impactRings[i].scale.setScalar((0.55 + rp * 1.45) * Math.max(0.01, f));
      impactRingMats[i].opacity = 0.8 * f * (1 - rp);
    }
    if (impactFlare && impactFlareMat) {
      impactFlare.scale.setScalar(8.8 * rs * Math.max(0.01, f) * (0.94 + Math.sin(elapsed * 46) * 0.08));
      impactFlareMat.opacity = 0.82 * f;
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    beamPivot,
    innerCore,
    midPlasma,
    outerSheath,
    finGrp,
    helixRibbons,
    shockRings,
    shards,
    muzzleOuter,
    muzzleCoreDisc,
    muzzleSphere,
    muzzleCorona,
    muzzleFlare,
    impactGrp,
    impactCore,
    impactCorona,
    impactBurst,
    impactRings,
    impactFlare,
    update,
    dispose,
  };
}

// ==================== LEVIATHAN ABYSS COMPOSITE 3D MODEL ====================

export type LeviathanAbyssPhase = 'coil' | 'dive' | 'breach' | 'slam' | 'preview';

export interface LeviathanAbyssRig {
  group: THREE.Group;
  whirlpoolDisc: THREE.Mesh;
  whirlpoolSeal: THREE.Mesh | null;
  headGrp: THREE.Group;
  headMesh: THREE.Mesh;
  jawGrp: THREE.Group;
  jawMesh: THREE.Mesh;
  bodySegments: THREE.Mesh[];
  dorsalFins: THREE.Mesh[];
  pectoralFins: THREE.Mesh[];
  tailFluke: THREE.Mesh;
  trenchShards: THREE.Mesh[];
  outerSpout: THREE.Mesh;
  innerSpout: THREE.Mesh;
  foamRibbons: THREE.Mesh[];
  crestRings: THREE.Mesh[];
  halo: THREE.Sprite | null;
  getHeadLocalPos: (out?: THREE.Vector3) => THREE.Vector3;
  animate: (
    dt: number,
    elapsed: number,
    phase: LeviathanAbyssPhase,
    phaseProgress: number,
    fade: number,
    jawOpen?: number,
    spoutFade?: number
  ) => void;
  dispose: () => void;
}

export interface LeviathanAbyssOpts {
  scaleTex?: THREE.Texture | null;
  whirlpoolTex?: THREE.Texture | null;
  finTex?: THREE.Texture | null;
  sealTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  radius?: number;
  preview?: boolean;
}

/**
 * Sculpted armored sea-serpent vertebra hull oriented along +Z (front) -> -Z (back) with dorsal keel ridge.
 */
export function createSerpentSegmentGeo(radius = 0.56, length = 1.28): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.002, -length * 0.55),
    new THREE.Vector2(radius * 0.58, -length * 0.36),
    new THREE.Vector2(radius * 0.96, -length * 0.08),
    new THREE.Vector2(radius * 1.0, length * 0.18),
    new THREE.Vector2(radius * 0.78, length * 0.44),
    new THREE.Vector2(0.002, length * 0.62),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(Math.PI / 2); // +Y lathe axis -> +Z forward axis
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    // Lateral compression + sharpened dorsal ridge + flattened armored belly
    x *= 0.82;
    if (y > 0) {
      const topness = y / Math.max(0.001, radius);
      y *= 1.16 + topness * 0.22;
      x *= 1.0 - topness * 0.26;
    } else {
      y *= 0.78;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted predatory Leviathan upper cranium + armored snout oriented along +Z forward.
 */
export function createLeviathanHeadGeo(scale = 1.0): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.68 * scale, 16, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const zNorm = z / Math.max(0.001, 0.68 * scale); // -1 back to +1 snout
    // Stretch forward into a menacing dragon-serpent snout
    z = z * (zNorm > 0 ? 1.85 : 1.05);
    const snoutTaper = zNorm > 0 ? Math.max(0.28, 1.0 - zNorm * 0.62) : 1.0 + Math.abs(zNorm) * 0.14;
    x *= 0.88 * snoutTaper;

    // Flat underside of upper jaw + raised armored brow crest
    if (y < 0) {
      y = Math.max(-0.08 * scale, y * 0.28);
    } else {
      const brow = Math.exp(-Math.pow((zNorm - 0.15) / 0.35, 2)) * 0.22 * scale;
      y = y * (0.95 - Math.max(0, zNorm) * 0.28) + brow;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted hinged lower mandible pivoting at back-of-jaw (z = 0) extending toward +Z snout tip.
 */
export function createLeviathanJawGeo(scale = 1.0): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.56 * scale, 14, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const zNorm = z / Math.max(0.001, 0.56 * scale);
    z = (zNorm + 0.55) * 0.92 * scale; // pivot near back hinge, project forward
    const taper = Math.max(0.26, 1.0 - Math.max(0, zNorm) * 0.62);
    x *= 0.78 * taper;
    y = y > 0 ? y * 0.18 : y * 0.62;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLeviathanFinGeo(width: number, height: number, skew = 0.28): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.45, 0);
  shape.quadraticCurveTo(-width * 0.32, height * 0.55, -width * 0.08 + skew * width, height);
  shape.quadraticCurveTo(width * 0.28 + skew * width, height * 0.65, width * 0.48, 0);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 8);
  // Normalize UVs smoothly across [0, 1] for fin membrane texture
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uvs[i * 2] = Math.max(0, Math.min(1, (px + width * 0.5) / Math.max(0.01, width)));
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, py / Math.max(0.01, height)));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

// Reusable scratch math objects for zero-GC animation ticks
const _lvHeadPos = new THREE.Vector3();
const _lvSegPos = new THREE.Vector3();
const _lvAheadPos = new THREE.Vector3();
const _lvUp = new THREE.Vector3(0, 1, 0);
const _lvAltUp = new THREE.Vector3(0, 0, 1);
const _lvDir = new THREE.Vector3();
const _lvMat4 = new THREE.Matrix4();

function evalLeviathanSpinePoint(
  phase: LeviathanAbyssPhase,
  progress: number,
  lagFrac: number,
  elapsed: number,
  radius: number,
  isPreview: boolean,
  out: THREE.Vector3
): void {
  const p = Math.max(0, Math.min(1.15, progress));
  if (phase === 'preview') {
    const a = elapsed * 2.4 - lagFrac * 2.85;
    const r = radius * (0.76 + 0.16 * Math.sin(a * 2.0));
    const waveY = 0.08 + Math.sin(a * 2.0 + 0.6) * 0.18;
    out.set(Math.cos(a) * r, waveY, Math.sin(a) * r);
    return;
  }

  if (phase === 'coil') {
    const u = p - lagFrac * 0.34;
    const ang = u * Math.PI * 2.85 + elapsed * 0.6;
    const r = radius * THREE.MathUtils.lerp(0.92, 0.34, Math.max(0, Math.min(1, u)));
    const arcY = 0.25 + Math.max(0, Math.sin(u * Math.PI * 2.4)) * (isPreview ? 0.35 : 2.6);
    out.set(Math.cos(ang) * r, arcY, Math.sin(ang) * r);
    return;
  }

  if (phase === 'dive') {
    const u = p - lagFrac * 0.38;
    const ang = Math.PI * 2.85 + u * Math.PI * 1.1;
    const r = radius * THREE.MathUtils.lerp(0.36, 0.05, Math.max(0, Math.min(1, u)));
    const diveY = THREE.MathUtils.lerp(2.2, -1.6, Math.max(0, Math.min(1, u)));
    out.set(Math.cos(ang) * r, diveY, Math.sin(ang) * r);
    return;
  }

  if (phase === 'breach') {
    const u = Math.max(-0.25, p - lagFrac * 0.42);
    const height = (isPreview ? 1.5 : 10.8) * Math.sin(Math.max(0, Math.min(1, u)) * Math.PI * 0.56);
    const coilR = (isPreview ? 0.22 : 1.05) * (1 - Math.min(1, Math.max(0, u)) * 0.45);
    const ang = elapsed * 5.2 + u * 6.5;
    out.set(Math.cos(ang) * coilR, -0.8 + height, Math.sin(ang) * coilR);
    return;
  }

  // 'slam': arcs from sky apex back down into the whirlpool trench
  const u = Math.max(-0.2, p - lagFrac * 0.42);
  const clampedU = Math.max(0, Math.min(1.1, u));
  const peakY = isPreview ? 1.4 : 10.2;
  const slamY = peakY * Math.cos(Math.min(1.05, clampedU) * Math.PI * 0.54) - 0.5;
  const arcRadius = radius * 0.38 * Math.sin(Math.min(1, clampedU) * Math.PI);
  const ang = elapsed * 2.2 + clampedU * 3.1;
  out.set(Math.cos(ang) * arcRadius, slamY, Math.sin(ang) * arcRadius);
}

/**
 * Composite multi-part sculpted 3D Leviathan Abyss rig:
 * - Sculpted horned sea-dragon head with hinged mandible, glowing eyes, fangs & cheek fins
 * - 14 sculpted keeled body segments with dorsal crest spine fins, pectoral hydro-wings & forked tail fluke
 * - Churning abyssal whirlpool trench shader disc + counter-rotating sunken glyph seal + basalt trench shards
 * - Flared double-layer swirling water spout + helical seafoam ribbons + rising crest shock rings
 */
export function buildLeviathanAbyssModel(opts: LeviathanAbyssOpts = {}): LeviathanAbyssRig {
  const isPreview = Boolean(opts.preview);
  const R = opts.radius ?? (isPreview ? 0.62 : 6.2);
  const serpentScale = isPreview ? 0.24 : 1.08;
  const spoutH = isPreview ? 1.35 : 12.2;
  const spoutBaseR = isPreview ? 0.14 : 1.25;
  const spoutTopR = isPreview ? 0.36 : 3.45;

  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Churning abyssal whirlpool trench floor
  const whirlMat = trackMat(createAbyssalWhirlpoolMaterial(opts.whirlpoolTex ?? null, 0x021224, 0x38bdf8, 0.94));
  const whirlpoolDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(R * 2.25, R * 2.25).rotateX(-Math.PI / 2)),
    whirlMat
  );
  whirlpoolDisc.position.y = 0.04;
  group.add(whirlpoolDisc);

  let whirlpoolSeal: THREE.Mesh | null = null;
  let whirlpoolSealMat: THREE.MeshBasicMaterial | null = null;
  if (opts.sealTex) {
    whirlpoolSealMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: opts.sealTex,
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    whirlpoolSeal = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(R * 1.9, R * 1.9).rotateX(-Math.PI / 2)),
      whirlpoolSealMat
    );
    whirlpoolSeal.position.y = 0.06;
    group.add(whirlpoolSeal);
  }

  // Submerged abyssal basalt trench teeth circling the whirlpool edge (full mode)
  const trenchShards: THREE.Mesh[] = [];
  let shardMat: THREE.MeshStandardMaterial | null = null;
  if (!isPreview) {
    shardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b1f33,
        emissive: 0x0284c7,
        emissiveIntensity: 0.36,
        roughness: 0.72,
        metalness: 0.22,
        flatShading: true,
        transparent: true,
        opacity: 0.95,
      })
    );
    const shardGeo = trackGeo(createSculptedCrystalSpireGeo(0.42, 1.95));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sm = new THREE.Mesh(shardGeo, shardMat);
      sm.position.set(Math.cos(a) * R * 0.94, -0.15, Math.sin(a) * R * 0.94);
      sm.rotation.set(Math.sin(a) * 0.42, -a, -Math.cos(a) * 0.42);
      sm.scale.setScalar(0.85 + (i % 3) * 0.22);
      group.add(sm);
      trenchShards.push(sm);
    }
  }

  // 2. Articulated Leviathan sea-dragon assembly
  const scaleMat = trackMat(createLeviathanScaleMaterial(opts.scaleTex ?? null, 0x03182b, 0x38bdf8, 0x67e8f9, 0.98));
  const finMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: opts.finTex ?? null,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const fangMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.96,
    })
  );

  // Head + hinged lower mandible
  const headGrp = new THREE.Group();
  const headGeo = trackGeo(createLeviathanHeadGeo(serpentScale));
  const headMesh = new THREE.Mesh(headGeo, scaleMat);
  headGrp.add(headMesh);

  // Glowing abyssal eyes
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.11 * serpentScale, 8, 6));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.34 * serpentScale, 0.22 * serpentScale, 0.36 * serpentScale);
    eye.scale.set(0.7, 0.7, 1.35);
    headGrp.add(eye);
  }

  // Swept abyssal dragon horns & cheek fins
  const hornGeo = trackGeo(new THREE.ConeGeometry(0.11 * serpentScale, 1.15 * serpentScale, 6).rotateX(-Math.PI * 0.68));
  const cheekFinGeo = trackGeo(createLeviathanFinGeo(0.95 * serpentScale, 0.78 * serpentScale, -0.35));
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, fangMat);
    horn.position.set(side * 0.28 * serpentScale, 0.42 * serpentScale, -0.45 * serpentScale);
    horn.rotation.y = side * -0.28;
    headGrp.add(horn);

    const cheekFin = new THREE.Mesh(cheekFinGeo, finMat);
    cheekFin.position.set(side * 0.36 * serpentScale, 0.04 * serpentScale, -0.15 * serpentScale);
    cheekFin.rotation.set(0, side * Math.PI * 0.5, side * -0.45);
    headGrp.add(cheekFin);
  }

  // Hinged lower jaw + teeth
  const jawGrp = new THREE.Group();
  jawGrp.position.set(0, -0.06 * serpentScale, -0.18 * serpentScale);
  const jawGeo = trackGeo(createLeviathanJawGeo(serpentScale));
  const jawMesh = new THREE.Mesh(jawGeo, scaleMat);
  jawGrp.add(jawMesh);

  const fangGeo = trackGeo(new THREE.ConeGeometry(0.055 * serpentScale, 0.28 * serpentScale, 5));
  for (const side of [-1, 1]) {
    for (let f = 0; f < 2; f++) {
      const topFang = new THREE.Mesh(fangGeo, fangMat);
      topFang.rotation.x = Math.PI;
      topFang.position.set(side * (0.24 - f * 0.06) * serpentScale, -0.05 * serpentScale, (0.55 + f * 0.36) * serpentScale);
      headGrp.add(topFang);

      const botFang = new THREE.Mesh(fangGeo, fangMat);
      botFang.position.set(side * (0.18 - f * 0.05) * serpentScale, 0.05 * serpentScale, (0.58 + f * 0.3) * serpentScale);
      jawGrp.add(botFang);
    }
  }
  headGrp.add(jawGrp);
  group.add(headGrp);

  // Articulated keeled body segments + dorsal fins + pectoral hydro-wings + forked tail fluke
  const segCount = isPreview ? 10 : 14;
  const segGeo = trackGeo(createSerpentSegmentGeo(0.54 * serpentScale, 1.18 * serpentScale));
  const dorsalFinGeo = trackGeo(createLeviathanFinGeo(0.75 * serpentScale, 0.85 * serpentScale, -0.25));
  const pectFinGeo = trackGeo(createLeviathanFinGeo(1.35 * serpentScale, 1.55 * serpentScale, -0.4));
  const flukeGeo = trackGeo(createLeviathanFinGeo(1.6 * serpentScale, 1.45 * serpentScale, 0.0));

  const bodySegments: THREE.Mesh[] = [];
  const dorsalFins: THREE.Mesh[] = [];
  const pectoralFins: THREE.Mesh[] = [];

  for (let i = 0; i < segCount; i++) {
    const frac = i / (segCount - 1);
    const girth = 1.0 - frac * 0.68;
    const seg = new THREE.Mesh(segGeo, scaleMat);
    seg.scale.set(girth, girth, 1.0 - frac * 0.32);

    if (i % 2 === 0 && i < segCount - 1) {
      const df = new THREE.Mesh(dorsalFinGeo, finMat);
      df.position.set(0, 0.44 * serpentScale, -0.05 * serpentScale);
      df.rotation.y = Math.PI * 0.5;
      df.scale.setScalar(0.72 + (1 - frac) * 0.35);
      seg.add(df);
      dorsalFins.push(df);
    }

    if (i === 1 || i === 5) {
      for (const side of [-1, 1]) {
        const pf = new THREE.Mesh(pectFinGeo, finMat);
        pf.position.set(side * 0.36 * serpentScale, -0.04 * serpentScale, 0);
        pf.rotation.set(-0.22, side * Math.PI * 0.5, side * -1.18);
        pf.scale.setScalar(i === 1 ? 1.0 : 0.72);
        seg.add(pf);
        pectoralFins.push(pf);
      }
    }

    group.add(seg);
    bodySegments.push(seg);
  }

  const tailFluke = new THREE.Mesh(flukeGeo, finMat);
  tailFluke.position.set(0, 0, -0.65 * serpentScale);
  tailFluke.rotation.x = -Math.PI * 0.5;
  bodySegments[bodySegments.length - 1].add(tailFluke);

  // 3. Swirling hydro geyser spout + helical whitewater ribbons + crest shock rings
  const outerSpoutMat = trackMat(createLeviathanWaterSpoutMaterial(0xbae6fd, 0x0284c7, 0.0));
  const outerSpout = new THREE.Mesh(
    trackGeo(createTornadoFunnelGeo(spoutBaseR, spoutTopR, spoutH, isPreview ? 18 : 30, isPreview ? 10 : 18, 1.5)),
    outerSpoutMat
  );
  outerSpout.visible = false;

  const innerSpoutMat = trackMat(createLeviathanWaterSpoutMaterial(0xe0f2fe, 0x0ea5e9, 0.0));
  const innerSpout = new THREE.Mesh(
    trackGeo(createTornadoFunnelGeo(spoutBaseR * 0.56, spoutTopR * 0.58, spoutH * 0.96, isPreview ? 14 : 24, isPreview ? 8 : 14, 1.65)),
    innerSpoutMat
  );
  innerSpout.visible = false;
  group.add(outerSpout, innerSpout);

  const ribbonCount = isPreview ? 2 : 3;
  const ribbonMat = trackMat(createWindShearMaterial(0xe0f2fe, 0x0284c7, 0.65));
  const foamRibbons: THREE.Mesh[] = [];
  for (let i = 0; i < ribbonCount; i++) {
    const rMesh = new THREE.Mesh(
      trackGeo(
        createHelicalRibbonGeo(
          spoutBaseR * (1.25 + i * 0.2),
          spoutTopR * (0.95 + i * 0.12),
          spoutH * 0.85,
          isPreview ? 1.4 : 1.75 + i * 0.25,
          isPreview ? 0.1 : 0.48,
          isPreview ? 24 : 42,
          (i / ribbonCount) * Math.PI * 2,
          1.45
        )
      ),
      ribbonMat
    );
    rMesh.visible = false;
    group.add(rMesh);
    foamRibbons.push(rMesh);
  }

  const crestRingCount = isPreview ? 1 : 3;
  const crestRingMat = trackMat(createWindShearMaterial(0xbae6fd, 0x0ea5e9, 0.48));
  const crestRings: THREE.Mesh[] = [];
  for (let i = 0; i < crestRingCount; i++) {
    const cr = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(R * 0.45, isPreview ? 0.025 : 0.12, 8, isPreview ? 20 : 32).rotateX(Math.PI / 2)),
      crestRingMat
    );
    cr.position.y = 0.2;
    group.add(cr);
    crestRings.push(cr);
  }

  let halo: THREE.Sprite | null = null;
  let haloMat: THREE.SpriteMaterial | null = null;
  if (!isPreview && opts.flareTex) {
    haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo = new THREE.Sprite(haloMat);
    halo.scale.set(R * 2.1, spoutH * 0.9, 1);
    halo.position.y = spoutH * 0.38;
    group.add(halo);
  }

  const getHeadLocalPos = (out = new THREE.Vector3()): THREE.Vector3 => {
    return out.copy(headGrp.position);
  };

  const animate = (
    dt: number,
    elapsed: number,
    phase: LeviathanAbyssPhase,
    phaseProgress: number,
    fade: number,
    jawOpen = 0.25,
    spoutFade = 0
  ) => {
    const f = Math.max(0, Math.min(1, fade));
    const spF = Math.max(0, Math.min(1, spoutFade));

    whirlMat.uniforms.uOpacity.value = 0.94 * f;
    if (whirlpoolSeal && whirlpoolSealMat) {
      whirlpoolSeal.rotation.y += dt * 1.45;
      whirlpoolSealMat.opacity = 0.44 * f;
    }
    if (shardMat) shardMat.opacity = 0.95 * f;
    for (let i = 0; i < trenchShards.length; i++) {
      const emerge = Math.min(1, elapsed * 4.5);
      trenchShards[i].position.y = -0.55 + emerge * 0.45 + Math.sin(elapsed * 3.2 + i) * 0.08;
    }

    // Position head and articulated spine along swimming trajectory
    evalLeviathanSpinePoint(phase, phaseProgress, 0, elapsed, R, isPreview, _lvHeadPos);
    evalLeviathanSpinePoint(phase, phaseProgress + 0.035, 0, elapsed, R, isPreview, _lvAheadPos);
    headGrp.position.copy(_lvHeadPos);

    _lvDir.subVectors(_lvAheadPos, _lvHeadPos);
    if (_lvDir.lengthSq() < 1e-6) _lvDir.set(0, 1, 0.2);
    const useAltUp = Math.abs(_lvDir.clone().normalize().y) > 0.94;
    _lvMat4.lookAt(_lvAheadPos, _lvHeadPos, useAltUp ? _lvAltUp : _lvUp);
    headGrp.quaternion.setFromRotationMatrix(_lvMat4);

    // Jaw snap opening (hinge rotates downward on local +X)
    jawGrp.rotation.x = Math.max(0.05, Math.min(0.88, jawOpen));

    scaleMat.uniforms.uOpacity.value = 0.98 * f;
    finMat.opacity = 0.82 * f;
    eyeMat.opacity = 0.98 * f;
    fangMat.opacity = 0.96 * f;

    for (let i = 0; i < bodySegments.length; i++) {
      const lag = (i + 1) / (bodySegments.length + 1);
      evalLeviathanSpinePoint(phase, phaseProgress, lag, elapsed, R, isPreview, _lvSegPos);
      evalLeviathanSpinePoint(phase, phaseProgress, Math.max(0, lag - 0.05), elapsed, R, isPreview, _lvAheadPos);

      // Subtle lateral serpentine swim wave
      const swimSide = Math.sin(elapsed * 9.5 - i * 0.65) * 0.14 * serpentScale * (i + 1) / bodySegments.length;
      _lvSegPos.x += swimSide;

      bodySegments[i].position.copy(_lvSegPos);
      _lvDir.subVectors(_lvAheadPos, _lvSegPos);
      const segAltUp = _lvDir.lengthSq() > 1e-6 && Math.abs(_lvDir.clone().normalize().y) > 0.94;
      _lvMat4.lookAt(_lvAheadPos, _lvSegPos, segAltUp ? _lvAltUp : _lvUp);
      bodySegments[i].quaternion.setFromRotationMatrix(_lvMat4);
      bodySegments[i].rotateZ(Math.sin(elapsed * 5.0 - i * 0.4) * 0.14);
    }

    // Hydro geyser spout & helical ribbons
    const showSpout = spF > 0.015;
    outerSpout.visible = showSpout;
    innerSpout.visible = showSpout;
    if (showSpout) {
      const sx = 0.82 + (1 - spF) * 0.35;
      const sy = Math.min(1, spF * 2.2);
      outerSpout.scale.set(sx, sy, sx);
      innerSpout.scale.set(sx * 0.92, sy, sx * 0.92);
      outerSpout.rotation.y += dt * 4.4;
      innerSpout.rotation.y -= dt * 5.8;
      outerSpoutMat.uniforms.uOpacity.value = 0.68 * spF * f;
      innerSpoutMat.uniforms.uOpacity.value = 0.44 * spF * f;
    }

    ribbonMat.uniforms.uOpacity.value = 0.65 * Math.max(spF, 0.38) * f;
    for (let i = 0; i < foamRibbons.length; i++) {
      foamRibbons[i].visible = showSpout;
      if (showSpout) {
        foamRibbons[i].rotation.y += dt * (i % 2 === 0 ? 5.6 : -4.4);
      }
    }

    crestRingMat.uniforms.uOpacity.value = 0.46 * f;
    for (let i = 0; i < crestRings.length; i++) {
      const lp = (elapsed * 0.85 + i / crestRings.length) % 1;
      if (showSpout) {
        crestRings[i].position.y = 0.3 + lp * spoutH * 0.72;
        crestRings[i].scale.setScalar(0.35 + lp * 0.55);
      } else {
        crestRings[i].position.y = 0.14;
        crestRings[i].scale.setScalar(1.05 - lp * 0.82);
      }
      crestRings[i].rotation.z += dt * (i % 2 === 0 ? 4.2 : -3.4);
    }

    if (halo && haloMat) {
      haloMat.opacity = (0.14 + spF * 0.18) * f;
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    whirlpoolDisc,
    whirlpoolSeal,
    headGrp,
    headMesh,
    jawGrp,
    jawMesh,
    bodySegments,
    dorsalFins,
    pectoralFins,
    tailFluke,
    trenchShards,
    outerSpout,
    innerSpout,
    foamRibbons,
    crestRings,
    halo,
    getHeadLocalPos,
    animate,
    dispose,
  };
}

// ==================== INFERNO DRIVE COMPOSITE 3D MODEL ====================

export type InfernoDrivePhase = 'forge' | 'drive' | 'detonate' | 'preview';

export interface InfernoDriveRig {
  group: THREE.Group;
  starGrp: THREE.Group;
  photosphere: THREE.Mesh;
  coronaShell: THREE.Mesh;
  innerCore: THREE.Mesh;
  prominences: THREE.Mesh[];
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  ringSpikes: THREE.Mesh[];
  wakeGrp: THREE.Group;
  wakeCone: THREE.Mesh;
  wakeRibbons: THREE.Mesh[];
  halo: THREE.Sprite | null;
  novaGrp: THREE.Group;
  novaDome: THREE.Mesh | null;
  novaRings: THREE.Mesh[];
  craterDisc: THREE.Mesh | null;
  setFlightDirection: (dir: THREE.Vector3) => void;
  animate: (
    dt: number,
    elapsed: number,
    phase: InfernoDrivePhase,
    phaseProgress: number,
    fade: number
  ) => void;
  dispose: () => void;
}

export interface InfernoDriveOpts {
  photoTex?: THREE.Texture | null;
  flareTex?: THREE.Texture | null;
  craterTex?: THREE.Texture | null;
  radius?: number;
  preview?: boolean;
}

/**
 * Sculpted arched magnetic solar prominence plasma loop erupting from a sphere of radius `sunRadius`.
 */
export function createSolarProminenceGeo(
  sunRadius = 1.1,
  arcHeight = 0.72,
  arcSpan = 0.95,
  tubeRadius = 0.085
): THREE.BufferGeometry {
  const halfSpan = arcSpan * 0.5;
  const pts: THREE.Vector3[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const ang = THREE.MathUtils.lerp(-halfSpan, halfSpan, f);
    const lift = Math.sin(f * Math.PI);
    const r = sunRadius * 0.9 + lift * arcHeight;
    pts.push(
      new THREE.Vector3(
        Math.sin(ang) * r,
        Math.cos(ang) * r,
        Math.sin(f * Math.PI * 2) * arcHeight * 0.16
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 18, tubeRadius, 6, false);
}

const _idZAxis = new THREE.Vector3(0, 0, -1);
const _idDir = new THREE.Vector3();

/**
 * Composite multi-part sculpted 3D Inferno Drive rig (thrown miniature sun):
 * - Boiling solar photosphere core with animated granulation convection shader
 * - Pulsing white-gold inner fusion core + rippling chromosphere/corona outer shell
 * - 4 arched magnetic solar prominence TubeGeometry loops erupting around the equator
 * - 2 counter-tilted gyroscopic solar containment rings adorned with radial solar flame spikes
 * - Velocity-aligned comet slipstream funnel + 3 helical plasma wake ribbons
 * - Supernova detonation dome, dual blast torus rings, and molten ground crater decal (full mode)
 */
export function buildInfernoDriveModel(opts: InfernoDriveOpts = {}): InfernoDriveRig {
  const isPreview = Boolean(opts.preview);
  const R = opts.radius ?? (isPreview ? 0.36 : 1.28);

  const group = new THREE.Group();
  const starGrp = new THREE.Group();
  const wakeGrp = new THREE.Group();
  const novaGrp = new THREE.Group();
  group.add(wakeGrp, starGrp, novaGrp);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Primary boiling solar photosphere
  const photoMat = trackMat(
    createSolarPhotosphereMaterial(opts.photoTex ?? null, 0xfffbeb, 0xff6b0a, 0x7a1200, 0.99)
  );
  const photosphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(R, isPreview ? 20 : 32, isPreview ? 14 : 24)),
    photoMat
  );
  starGrp.add(photosphere);

  // 2. Incandescent inner fusion core
  const innerCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfffce8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const innerCore = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(R * 0.62, 1)),
    innerCoreMat
  );
  starGrp.add(innerCore);

  // 3. Rippling outer chromosphere / corona atmosphere shell
  const coronaMat = trackMat(createSolarCoronaMaterial(0xfef08a, 0xff3b00, 0.72));
  const coronaShell = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(R * 1.22, isPreview ? 18 : 28, isPreview ? 12 : 20)),
    coronaMat
  );
  starGrp.add(coronaShell);

  // 4. Sculpted magnetic solar prominence arcs
  const promCount = isPreview ? 3 : 4;
  const promMat = trackMat(createSolarProminenceMaterial(0xfffbeb, 0xff5500, 0.88));
  const promGeo = trackGeo(
    createSolarProminenceGeo(R, R * 0.56, 1.12, R * 0.068)
  );
  const prominences: THREE.Mesh[] = [];
  for (let i = 0; i < promCount; i++) {
    const pm = new THREE.Mesh(promGeo, promMat);
    pm.rotation.set(
      (i % 2 === 0 ? 0.35 : -0.45) + i * 0.25,
      (i / promCount) * Math.PI * 2,
      i * 0.55
    );
    starGrp.add(pm);
    prominences.push(pm);
  }

  // 5. Counter-tilted gyroscopic solar containment rings + radial flame spikes
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xff6200,
      emissiveIntensity: 0.95,
      roughness: 0.28,
      metalness: 0.65,
      transparent: true,
      opacity: 0.92,
    })
  );
  const outerRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(R * 1.56, R * 0.06, 8, isPreview ? 24 : 44)),
    ringMat
  );
  outerRing.rotation.set(Math.PI * 0.36, 0.28, 0);

  const innerRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(R * 1.34, R * 0.048, 8, isPreview ? 22 : 38)),
    ringMat
  );
  innerRing.rotation.set(-Math.PI * 0.28, Math.PI * 0.35, 0);

  const spikeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const spikeCount = isPreview ? 6 : 8;
  const spikeGeo = trackGeo(new THREE.ConeGeometry(R * 0.09, R * 0.42, 5));
  const ringSpikes: THREE.Mesh[] = [];
  for (let i = 0; i < spikeCount; i++) {
    const a = (i / spikeCount) * Math.PI * 2;
    const sp = new THREE.Mesh(spikeGeo, spikeMat);
    sp.position.set(Math.cos(a) * R * 1.62, Math.sin(a) * R * 1.62, 0);
    sp.rotation.z = a - Math.PI * 0.5;
    outerRing.add(sp);
    ringSpikes.push(sp);
  }
  starGrp.add(outerRing, innerRing);

  // 6. Velocity-aligned comet slipstream wake funnel + helical flame ribbons (visible while flying)
  const wakeConeMat = trackMat(createSolarProminenceMaterial(0xfef08a, 0xea580c, 0.0));
  const wakeLen = isPreview ? R * 3.4 : R * 5.2;
  const wakeConeGeo = trackGeo(
    new THREE.CylinderGeometry(R * 0.32, R * 1.48, wakeLen, isPreview ? 12 : 20, 1, true)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, wakeLen * 0.5)
  );
  const wakeCone = new THREE.Mesh(wakeConeGeo, wakeConeMat);
  wakeCone.visible = false;
  wakeGrp.add(wakeCone);

  const wakeRibCount = isPreview ? 2 : 3;
  const wakeRibMat = trackMat(createWindShearMaterial(0xfffbeb, 0xff5500, 0.0));
  const wakeRibbons: THREE.Mesh[] = [];
  for (let i = 0; i < wakeRibCount; i++) {
    const ribGeo = trackGeo(
      createHelicalRibbonGeo(
        R * 1.25,
        R * 0.25,
        wakeLen * 0.92,
        1.35 + i * 0.25,
        R * 0.22,
        isPreview ? 18 : 30,
        (i / wakeRibCount) * Math.PI * 2,
        1.15
      )
    );
    ribGeo.rotateX(Math.PI / 2);
    const rm = new THREE.Mesh(ribGeo, wakeRibMat);
    rm.visible = false;
    wakeGrp.add(rm);
    wakeRibbons.push(rm);
  }

  // 7. Sunburst coronal halo sprite
  let halo: THREE.Sprite | null = null;
  let haloMat: THREE.SpriteMaterial | null = null;
  if (opts.flareTex) {
    haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: opts.flareTex,
        color: 0xff9a2e,
        transparent: true,
        opacity: isPreview ? 0.55 : 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(R * 4.4);
    starGrp.add(halo);
  }

  // 8. Impact supernova dome + expanding scorch rings + molten ground crater (full combat mode)
  let novaDome: THREE.Mesh | null = null;
  let novaDomeMat: THREE.ShaderMaterial | null = null;
  const novaRings: THREE.Mesh[] = [];
  let novaRingMat: THREE.ShaderMaterial | null = null;
  let craterDisc: THREE.Mesh | null = null;
  let craterMat: THREE.MeshBasicMaterial | null = null;

  if (!isPreview) {
    novaDomeMat = trackMat(createSolarCoronaMaterial(0xfffbeb, 0xff4500, 0.0));
    novaDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.0, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      novaDomeMat
    );
    novaDome.visible = false;
    novaGrp.add(novaDome);

    novaRingMat = trackMat(createSolarProminenceMaterial(0xfffbeb, 0xff5500, 0.0));
    for (let i = 0; i < 2; i++) {
      const nr = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(1.0, 0.14 - i * 0.04, 8, 42).rotateX(Math.PI / 2)),
        novaRingMat
      );
      nr.position.y = 0.28 + i * 0.18;
      nr.visible = false;
      novaGrp.add(nr);
      novaRings.push(nr);
    }

    if (opts.craterTex) {
      craterMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: opts.craterTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      craterDisc = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(14.0, 14.0).rotateX(-Math.PI / 2)),
        craterMat
      );
      craterDisc.position.y = 0.06;
      craterDisc.visible = false;
      novaGrp.add(craterDisc);
    }
  }

  const setFlightDirection = (dir: THREE.Vector3) => {
    _idDir.copy(dir);
    if (_idDir.lengthSq() < 1e-6) return;
    _idDir.normalize();
    wakeGrp.quaternion.setFromUnitVectors(_idZAxis, _idDir.clone().negate());
  };

  const animate = (
    dt: number,
    elapsed: number,
    phase: InfernoDrivePhase,
    phaseProgress: number,
    fade: number
  ) => {
    const p = Math.max(0, Math.min(1, phaseProgress));
    const f = Math.max(0, Math.min(1, fade));

    // Default visibility
    const isDetonate = phase === 'detonate';
    const isDrive = phase === 'drive';
    const isForge = phase === 'forge';

    // Spin star & magnetic prominence arcs
    const spinRate = isDrive ? 6.4 : isForge ? 1.8 + p * 5.2 : 1.4;
    photosphere.rotation.y += dt * spinRate;
    photosphere.rotation.x += dt * (spinRate * 0.28);
    coronaShell.rotation.y -= dt * (spinRate * 0.72);
    innerCore.rotation.z += dt * 3.5;

    for (let i = 0; i < prominences.length; i++) {
      prominences[i].rotation.y += dt * (i % 2 === 0 ? 1.9 : -2.3) * (isDrive ? 1.9 : 1.0);
      const flareScale = 0.92 + Math.sin(elapsed * 8.5 + i * 1.7) * 0.14 + (isForge ? p * 0.18 : 0);
      prominences[i].scale.setScalar(flareScale);
    }

    // Gyroscopic rings lock tight during forge and flare outward while hurled
    outerRing.rotation.z += dt * (isDrive ? 7.8 : 2.6 + p * 4.5);
    innerRing.rotation.y -= dt * (isDrive ? 9.2 : 3.2 + p * 5.0);
    innerRing.rotation.x += dt * 1.4;
    const ringTight = isForge ? 1.24 - p * 0.26 : isDrive ? 1.08 + Math.sin(elapsed * 20) * 0.05 : 1.0;
    outerRing.scale.setScalar(ringTight);
    innerRing.scale.setScalar(ringTight * 0.96);

    if (isForge) {
      const grow = Math.min(1, p * 1.25);
      const ease = 1 - Math.pow(1 - grow, 3);
      const pulse = 1 + Math.sin(elapsed * (10 + p * 18)) * 0.06;
      starGrp.visible = true;
      starGrp.scale.setScalar(Math.max(0.08, ease * pulse * f));
      photoMat.uniforms.uHeat.value = 0.65 + p * 0.85;
      photoMat.uniforms.uOpacity.value = 0.99 * f;
      coronaMat.uniforms.uOpacity.value = (0.48 + p * 0.34) * f;
      promMat.uniforms.uOpacity.value = (0.55 + p * 0.4) * f;
      ringMat.opacity = 0.92 * f;
      spikeMat.opacity = (0.45 + p * 0.5) * f;
      if (halo && haloMat) {
        haloMat.opacity = (0.42 + p * 0.42) * f;
        halo.scale.setScalar(R * (3.6 + p * 1.8));
      }
      wakeCone.visible = false;
      for (const r of wakeRibbons) r.visible = false;
      if (novaDome) novaDome.visible = false;
      for (const nr of novaRings) nr.visible = false;
      if (craterDisc) craterDisc.visible = false;
    } else if (isDrive) {
      starGrp.visible = true;
      const stretch = 1 + Math.sin(elapsed * 24) * 0.05;
      starGrp.scale.setScalar(1.06 * stretch * f);
      photoMat.uniforms.uHeat.value = 1.45;
      photoMat.uniforms.uOpacity.value = 0.99 * f;
      coronaMat.uniforms.uOpacity.value = 0.84 * f;
      promMat.uniforms.uOpacity.value = 0.92 * f;
      ringMat.opacity = 0.95 * f;
      spikeMat.opacity = 0.94 * f;
      if (halo && haloMat) {
        haloMat.opacity = 0.82 * f;
        halo.scale.setScalar(R * 5.4);
      }
      wakeCone.visible = true;
      wakeCone.rotation.z += dt * 7.5;
      wakeConeMat.uniforms.uOpacity.value = 0.62 * f;
      wakeRibMat.uniforms.uOpacity.value = 0.72 * f;
      for (let i = 0; i < wakeRibbons.length; i++) {
        wakeRibbons[i].visible = true;
        wakeRibbons[i].rotation.z += dt * (i % 2 === 0 ? 8.5 : -6.8);
      }
    } else if (isDetonate) {
      // Brief collapse crunch then fade star core inside the expanding supernova dome
      const coreFade = Math.max(0, 1 - p * 2.2) * f;
      starGrp.visible = coreFade > 0.02;
      starGrp.scale.setScalar(Math.max(0.05, (p < 0.08 ? 1.15 - p * 6.5 : 0.65 + p * 2.4)));
      photoMat.uniforms.uHeat.value = 1.6;
      photoMat.uniforms.uOpacity.value = coreFade;
      coronaMat.uniforms.uOpacity.value = coreFade * 0.85;
      promMat.uniforms.uOpacity.value = coreFade * 0.9;
      ringMat.opacity = coreFade;
      spikeMat.opacity = coreFade;
      if (halo && haloMat) {
        haloMat.opacity = Math.max(0, 0.95 - p * 1.1) * f;
        halo.scale.setScalar(R * (5.2 + p * 8.0));
      }
      wakeCone.visible = false;
      for (const r of wakeRibbons) r.visible = false;

      // Expand supernova dome & scorch rings
      const boomEase = 1 - Math.pow(1 - p, 2.6);
      if (novaDome && novaDomeMat) {
        novaDome.visible = true;
        novaDome.scale.setScalar(0.8 + boomEase * 7.6);
        novaDome.rotation.y += dt * 1.8;
        novaDomeMat.uniforms.uOpacity.value = Math.max(0, (1 - p * 1.05)) * 0.78 * f;
      }
      if (novaRingMat) {
        novaRingMat.uniforms.uOpacity.value = Math.max(0, 1 - p * 1.08) * 0.88 * f;
      }
      for (let i = 0; i < novaRings.length; i++) {
        const rp = Math.max(0, Math.min(1, p * 1.25 - i * 0.14));
        const rEase = 1 - Math.pow(1 - rp, 2.4);
        novaRings[i].visible = rp > 0.01;
        novaRings[i].scale.setScalar(0.6 + rEase * (8.6 + i * 2.1));
        novaRings[i].rotation.z += dt * (i === 0 ? 2.4 : -3.1);
      }
      if (craterDisc && craterMat) {
        craterDisc.visible = true;
        const cFade = Math.min(1, p * 5.0) * Math.max(0, 1 - Math.max(0, (p - 0.55) / 0.45));
        craterMat.opacity = cFade * 0.86;
      }
    } else {
      // 'preview'
      starGrp.visible = true;
      starGrp.scale.setScalar(Math.max(0.05, (1 + Math.sin(elapsed * 4.5) * 0.04) * f));
      photoMat.uniforms.uHeat.value = 1.05;
      photoMat.uniforms.uOpacity.value = 0.99 * f;
      coronaMat.uniforms.uOpacity.value = 0.68 * f;
      promMat.uniforms.uOpacity.value = 0.82 * f;
      ringMat.opacity = 0.92 * f;
      spikeMat.opacity = 0.82 * f;
      if (halo && haloMat) {
        haloMat.opacity = 0.52 * f;
        halo.scale.setScalar(R * 3.8);
      }
      wakeCone.visible = false;
      for (const r of wakeRibbons) r.visible = false;
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    starGrp,
    photosphere,
    coronaShell,
    innerCore,
    prominences,
    outerRing,
    innerRing,
    ringSpikes,
    wakeGrp,
    wakeCone,
    wakeRibbons,
    halo,
    novaGrp,
    novaDome,
    novaRings,
    craterDisc,
    setFlightDirection,
    animate,
    dispose,
  };
}
