import * as THREE from 'three';
import {
  createClothTex,
  createLeatherTex,
  getIrisTexture,
  getSharedClothMaps,
  getSharedLeatherMaps,
  getSoftShadowTexture,
  mkTex,
} from './textures';

const rnd = Math.random;

export type HeadgearStyle = 'wizard_hat' | 'hood_crown' | 'hood' | 'circlet';

export interface HumanPalette {
  skinHex: number;
  skinTint: string;
  skinShadow: string;
  hairHex: number;
  hairColor: string;
  eyeIrisHex: number;
  tunicBase: string;
  tunicDark: string;
  tunicLight: string;
  coatBase: string;
  coatDark: string;
  coatLight: string;
  pantsColor: string;
  bootColor: string;
  trimHex: number;
  accentHex: number;
  emissiveAccentHex?: number;
}

export interface ArticulatedHumanRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  armL: THREE.Group;
  elbowL: THREE.Group;
  armR: THREE.Group;
  elbowR: THREE.Group;
  cloak: THREE.Mesh;
  htip: THREE.Group;
  beard: THREE.Mesh | null;
  handR: THREE.Group;
  handL: THREE.Group;
  staffMount: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
  coatMat: THREE.MeshPhysicalMaterial;
  tunicMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshPhysicalMaterial;
  eyeIrisMat: THREE.MeshPhysicalMaterial;
  contactShadow: THREE.Mesh;
}

export interface HumanBuildOptions {
  facing: 'negZ' | 'posZ';
  palette: HumanPalette;
  headgear: HeadgearStyle;
  hasBeard?: boolean;
  beardLength?: 'short' | 'medium';
  hasShoulderPads?: boolean;
  scale?: number;
  anisotropy?: number;
  woodTex?: THREE.Texture;
}

const skinTexCache = new Map<string, THREE.CanvasTexture>();
const hairTexCache = new Map<string, THREE.CanvasTexture>();

export function getSkinTexture(baseHex: string, shadowHex: string, anisotropy = 8): THREE.CanvasTexture {
  const key = `${baseHex}_${shadowHex}`;
  const cached = skinTexCache.get(key);
  if (cached) return cached;
  const tex = mkTex((ctx, S) => {
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, baseHex);
    g.addColorStop(0.55, baseHex);
    g.addColorStop(1, shadowHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // Subtle natural subsurface blush & organic pore variation
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = i % 4 === 0 ? shadowHex : i % 4 === 1 ? '#e2887622' : '#ffffff1c';
      ctx.globalAlpha = 0.08 + rnd() * 0.09;
      ctx.beginPath();
      ctx.arc(rnd() * S, rnd() * S, 1 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, 256, anisotropy);
  skinTexCache.set(key, tex);
  return tex;
}

export function getHairTexture(colorHex: string, anisotropy = 8): THREE.CanvasTexture {
  const cached = hairTexCache.get(colorHex);
  if (cached) return cached;
  const tex = mkTex((ctx, S) => {
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 480; i++) {
      ctx.strokeStyle = i % 3 === 0 ? '#00000048' : i % 3 === 1 ? '#ffffff30' : colorHex;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.0 + rnd() * 2.4;
      const px = rnd() * S;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.bezierCurveTo(px + 9, S * 0.35, px - 9, S * 0.7, px + (rnd() - 0.5) * 6, S);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 256, anisotropy);
  hairTexCache.set(colorHex, tex);
  return tex;
}

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  // Heroic human skull, sculpted cheekbones, brow ridge & jawline (~0.24m wide, ~0.29m tall, ~0.25m deep)
  const geo = new THREE.SphereGeometry(0.132, 32, 26);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.y *= 1.18;
    v.x *= 0.89;
    v.z *= 0.96;

    if (v.y < 0) {
      // Sculpted lower jaw, cheekbones, and chin
      const jawT = Math.min(1, -v.y / 0.155);
      v.x *= 1 - jawT * 0.31;
      if (v.z < 0) {
        v.z -= jawT * 0.012 * Math.max(0, 1 - Math.abs(v.x) * 11);
      } else {
        v.z *= 1 - jawT * 0.36;
      }
    } else {
      if (v.z < -0.06 && v.y > 0.025) {
        v.z *= 0.96;
      }
      if (Math.abs(v.x) > 0.075 && v.z < 0 && v.y < 0.07) {
        v.x *= 0.96;
      }
    }

    // Subtle brow ridge & eye socket indentation
    if (v.z < -0.055 && v.y > -0.01 && v.y < 0.062) {
      const eyeDist = Math.min(
        Math.hypot(v.x - 0.043, v.y - 0.02),
        Math.hypot(v.x + 0.043, v.y - 0.02)
      );
      if (eyeDist < 0.039) {
        v.z += (1 - eyeDist / 0.039) * 0.015;
      } else if (v.y > 0.038 && Math.abs(v.x) < 0.078) {
        v.z -= 0.004;
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createThighGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.118, -0.025),
    new THREE.Vector2(0.116, -0.15),
    new THREE.Vector2(0.102, -0.29),
    new THREE.Vector2(0.084, -0.41),
    new THREE.Vector2(0.001, -0.42),
  ];
  const g = new THREE.LatheGeometry(pts, 20);
  g.scale(0.96, 1, 1.07);
  g.computeVertexNormals();
  return g;
}

function createCalfGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.082, -0.012),
    new THREE.Vector2(0.092, -0.115),
    new THREE.Vector2(0.078, -0.24),
    new THREE.Vector2(0.064, -0.36),
    new THREE.Vector2(0.001, -0.37),
  ];
  const g = new THREE.LatheGeometry(pts, 18);
  g.scale(0.94, 1, 1.05);
  g.computeVertexNormals();
  return g;
}

function createTorsoLathe(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.05),
    new THREE.Vector2(0.224, 0.0),
    new THREE.Vector2(0.204, 0.13),
    new THREE.Vector2(0.236, 0.28),
    new THREE.Vector2(0.274, 0.43),
    new THREE.Vector2(0.264, 0.51),
    new THREE.Vector2(0.136, 0.57),
    new THREE.Vector2(0.001, 0.58),
  ];
  const g = new THREE.LatheGeometry(pts, 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const chestZ = y > 0.24 && z < 0 ? 0.79 : 0.72;
    const latX = y > 0.34 ? 1.08 : 1.0;
    p.setXYZ(i, x * latX, y, z * chestZ);
  }
  g.computeVertexNormals();
  return g;
}

function createUpperArmGeometry(len: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.088, -0.03),
    new THREE.Vector2(0.084, -len * 0.42),
    new THREE.Vector2(0.072, -len * 0.85),
    new THREE.Vector2(0.064, -len),
    new THREE.Vector2(0.001, -len),
  ];
  const g = new THREE.LatheGeometry(pts, 16);
  g.computeVertexNormals();
  return g;
}

function createForearmSleeveGeometry(len: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.068, -0.01),
    new THREE.Vector2(0.076, -len * 0.3),
    new THREE.Vector2(0.084, -len * 0.85),
    new THREE.Vector2(0.062, -len),
    new THREE.Vector2(0.001, -len),
  ];
  const g = new THREE.LatheGeometry(pts, 16);
  g.computeVertexNormals();
  return g;
}

function createSplitCoatSkirtGeometry(): THREE.BufferGeometry {
  const phiStart = -Math.PI * 0.74;
  const phiLength = Math.PI * 1.48;
  const pts = [
    new THREE.Vector2(0.362, -0.56),
    new THREE.Vector2(0.315, -0.35),
    new THREE.Vector2(0.268, -0.16),
    new THREE.Vector2(0.232, 0.03),
  ];
  const g = new THREE.LatheGeometry(pts, 32, phiStart, phiLength);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const flute = 1 + 0.038 * Math.sin(Math.atan2(x, z) * 9 + y * 3.2);
    p.setXYZ(i, x * flute, y, z * 0.82 * flute);
  }
  g.computeVertexNormals();
  return g;
}

function createSplitCoatHemTrimGeometry(): THREE.BufferGeometry {
  const phiStart = -Math.PI * 0.74;
  const phiLength = Math.PI * 1.48;
  const pts = [
    new THREE.Vector2(0.366, -0.562),
    new THREE.Vector2(0.358, -0.528),
  ];
  const g = new THREE.LatheGeometry(pts, 32, phiStart, phiLength);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const flute = 1 + 0.038 * Math.sin(Math.atan2(x, z) * 9 + y * 3.2);
    p.setXYZ(i, x * flute, y, z * 0.82 * flute);
  }
  g.computeVertexNormals();
  return g;
}

function createFlowingCapeGeometry(): THREE.BufferGeometry {
  const phiStart = -Math.PI * 0.42;
  const phiLength = Math.PI * 0.84;
  const pts = [
    new THREE.Vector2(0.465, -1.04),
    new THREE.Vector2(0.41, -0.72),
    new THREE.Vector2(0.34, -0.38),
    new THREE.Vector2(0.26, -0.1),
    new THREE.Vector2(0.18, 0.0),
  ];
  const g = new THREE.LatheGeometry(pts, 24, phiStart, phiLength);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = Math.atan2(x, z);
    const wave = 1 + 0.055 * Math.sin(ang * 7) * Math.min(1, -y / 0.8);
    p.setXYZ(i, x * 1.12 * wave, y, z * 0.68 * wave + Math.abs(y) * 0.09);
  }
  g.computeVertexNormals();
  return g;
}

function createFlowingCapeHemTrimGeometry(): THREE.BufferGeometry {
  const phiStart = -Math.PI * 0.42;
  const phiLength = Math.PI * 0.84;
  const pts = [
    new THREE.Vector2(0.468, -1.045),
    new THREE.Vector2(0.456, -0.995),
  ];
  const g = new THREE.LatheGeometry(pts, 24, phiStart, phiLength);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = Math.atan2(x, z);
    const wave = 1 + 0.055 * Math.sin(ang * 7) * Math.min(1, -y / 0.8);
    p.setXYZ(i, x * 1.12 * wave, y, z * 0.68 * wave + Math.abs(y) * 0.09);
  }
  g.computeVertexNormals();
  return g;
}

function createHandMeshGroup(
  skinMat: THREE.Material,
  gloveMat: THREE.Material,
  trimMat: THREE.Material,
  side: 1 | -1
): THREE.Group {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.08, 0.034), gloveMat);
  palm.position.set(0, -0.038, 0);
  hand.add(palm);

  // Armored metallic knuckle plate & wrist trim
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.022, 0.014), trimMat);
  knuckle.position.set(0, -0.068, 0.017);
  hand.add(knuckle);

  const fingerOffsets = [-0.022, -0.007, 0.008, 0.022];
  const fingerLens = [0.05, 0.056, 0.052, 0.042];
  fingerOffsets.forEach((fx, idx) => {
    const fg = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0058, fingerLens[idx], 7), skinMat);
    fg.position.set(fx * side, -0.095 - fingerLens[idx] * 0.22, -0.008);
    fg.rotation.x = 0.34;
    hand.add(fg);
  });

  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0066, 0.044, 7), skinMat);
  thumb.position.set(-0.034 * side, -0.044, -0.02);
  thumb.rotation.set(0.48, 0, -0.58 * side);
  hand.add(thumb);

  return hand;
}

export function buildHumanCharacter(opts: HumanBuildOptions): ArticulatedHumanRig {
  const aniso = opts.anisotropy ?? 8;
  const pal = opts.palette;

  const clothMaps = getSharedClothMaps(2, aniso);
  const leatherMaps = getSharedLeatherMaps(aniso);
  const trimCss = '#' + new THREE.Color(pal.trimHex).getHexString();

  const root = new THREE.Group();
  const body = new THREE.Group();
  if (opts.facing === 'posZ') {
    body.rotation.y = Math.PI;
  }
  if (opts.scale && opts.scale !== 1) {
    body.scale.setScalar(opts.scale);
  }
  root.add(body);

  // Grounded radial contact AO disc (soft ground anchor)
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: getSoftShadowTexture(aniso),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.028;
  root.add(contactShadow);

  const skinTex = getSkinTexture(pal.skinTint, pal.skinShadow, aniso);
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinTex,
    roughness: 0.52,
    metalness: 0.01,
    sheen: 0.28,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffd7c2),
    envMapIntensity: 0.65,
  });
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(pal.skinHex).lerp(new THREE.Color(0xa64d54), 0.44),
    roughness: 0.4,
    clearcoat: 0.12,
  });
  const hairTex = getHairTexture(pal.hairColor, aniso);
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: hairTex,
    roughness: 0.6,
    sheen: 0.5,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(pal.hairHex).lerp(new THREE.Color(0xffffff), 0.35),
    envMapIntensity: 0.8,
  });
  const lashMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.hairHex).multiplyScalar(0.35),
    roughness: 0.7,
  });
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xf9f8f4,
    roughness: 0.22,
    clearcoat: 0.7,
    clearcoatRoughness: 0.08,
  });
  const eyeIrisMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: getIrisTexture(pal.eyeIrisHex, aniso),
    emissive: pal.emissiveAccentHex
      ? new THREE.Color(pal.emissiveAccentHex).multiplyScalar(0.42)
      : new THREE.Color(pal.eyeIrisHex).multiplyScalar(0.18),
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090e });
  const eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const tunicTex = createClothTex(pal.tunicBase, pal.tunicDark, pal.tunicLight, 2);
  const coatTex = createClothTex(pal.coatBase, pal.coatDark, pal.coatLight, 2, trimCss);
  const tunicMat = new THREE.MeshPhysicalMaterial({
    map: tunicTex,
    normalMap: clothMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: clothMaps.roughnessMap,
    roughness: 0.86,
    sheen: 0.82,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(pal.tunicLight),
    envMapIntensity: 0.85,
  });
  const coatMat = new THREE.MeshPhysicalMaterial({
    map: coatTex,
    normalMap: clothMaps.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: clothMaps.roughnessMap,
    roughness: 0.84,
    sheen: 0.9,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(pal.coatLight),
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    map: createClothTex(pal.pantsColor, '#171211', '#443a35', 2),
    normalMap: clothMaps.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: clothMaps.roughnessMap,
    roughness: 0.9,
    sheen: 0.4,
    sheenRoughness: 0.72,
  });
  const bootTex = createLeatherTex(pal.bootColor, '#1c130e');
  const bootMat = new THREE.MeshPhysicalMaterial({
    map: bootTex,
    normalMap: leatherMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: leatherMaps.roughnessMap,
    roughness: 0.6,
    clearcoat: 0.16,
    clearcoatRoughness: 0.48,
    envMapIntensity: 1.0,
  });
  const beltTex = createLeatherTex('#452c1b', '#69462d');
  const beltMat = new THREE.MeshPhysicalMaterial({
    map: beltTex,
    normalMap: leatherMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: leatherMaps.roughnessMap,
    roughness: 0.6,
    clearcoat: 0.18,
    clearcoatRoughness: 0.46,
    envMapIntensity: 1.05,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: pal.trimHex,
    metalness: 0.9,
    roughness: 0.18,
    anisotropy: 0.65,
    envMapIntensity: 1.45,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: pal.accentHex,
    emissive: pal.emissiveAccentHex ?? pal.accentHex,
    emissiveIntensity: 0.62,
    metalness: 0.12,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    iridescence: 0.55,
    envMapIntensity: 1.65,
  });
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xebe0ca, roughness: 0.9 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff4ff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.52,
    clearcoat: 1.0,
    envMapIntensity: 1.6,
  });

  const thighGeo = createThighGeometry();
  const calfGeo = createCalfGeometry();
  const headGeo = createSculptedHeadGeometry();

  // ==========================
  // 1. STRONG ATHLETIC LEGS & ARMORED GREAVE BOOTS (grounded at y = 0.00)
  // ==========================
  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.135, 0.91, 0);
    body.add(hip);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.114, 16, 12), pantsMat);
    hipCap.scale.set(0.96, 0.92, 1.05);
    hip.add(hipCap);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    hip.add(thigh);

    // Protective leather thigh strap + brass buckle
    const thighStrap = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.012, 8, 18), beltMat);
    thighStrap.rotation.x = Math.PI / 2;
    thighStrap.position.set(0, -0.2, 0);
    hip.add(thighStrap);

    const thighStud = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.016), trimMat);
    thighStud.position.set(side * 0.104, -0.2, 0);
    thighStud.rotation.y = Math.PI / 2;
    hip.add(thighStud);

    // Knee pivot at y = -0.41 (world y = 0.50)
    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 12), pantsMat);
    kneeJoint.scale.set(0.95, 0.96, 1.06);
    knee.add(kneeJoint);

    // Armored knee guard & metallic boss
    const kneeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.098, 0.056), bootMat);
    kneeGuard.position.set(0, 0.0, -0.068);
    knee.add(kneeGuard);

    const kneeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.022, 0.062), trimMat);
    kneeTrim.position.set(0, 0.038, -0.072);
    knee.add(kneeTrim);

    const kneeRivet = new THREE.Mesh(new THREE.OctahedronGeometry(0.018), trimMat);
    kneeRivet.scale.set(1, 1, 0.5);
    kneeRivet.position.set(0, -0.01, -0.098);
    knee.add(kneeRivet);

    const calf = new THREE.Mesh(calfGeo, pantsMat);
    knee.add(calf);

    // Tall Sculpted Leather Boot Shaft + Metallic Shin Plate
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.27, 16), bootMat);
    bootShaft.position.set(0, -0.275, 0);
    knee.add(bootShaft);

    const shinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.21, 0.022), trimMat);
    shinPlate.position.set(0, -0.275, -0.072);
    knee.add(shinPlate);

    const bootFold = new THREE.Mesh(new THREE.TorusGeometry(0.089, 0.016, 8, 18), beltMat);
    bootFold.rotation.x = Math.PI / 2;
    bootFold.position.set(0, -0.145, 0);
    knee.add(bootFold);

    // Ankle strap & buckle
    const ankleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.009, 6, 16), beltMat);
    ankleStrap.rotation.x = Math.PI / 2;
    ankleStrap.position.set(0, -0.37, 0);
    knee.add(ankleStrap);

    const footSole = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.032, 0.29), bootMat);
    footSole.position.set(0, -0.484, -0.06);
    knee.add(footSole);

    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.056, 0.1), bootMat);
    heel.position.set(0, -0.456, 0.032);
    knee.add(heel);

    const vamp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), bootMat);
    vamp.scale.set(0.95, 0.72, 1.85);
    vamp.position.set(0, -0.445, -0.085);
    knee.add(vamp);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), trimMat);
    toeCap.scale.set(0.95, 0.52, 0.9);
    toeCap.position.set(0, -0.464, -0.175);
    knee.add(toeCap);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.03, 0.024), trimMat);
    buckle.position.set(0, -0.37, -0.078);
    knee.add(buckle);

    return { hip, knee };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // ==========================
  // 2. MUSCULAR TORSO, CHEST GORGET, BELT SATCHEL/POTION/TOME & EMBROIDERED COAT
  // ==========================
  const torso = new THREE.Group();
  torso.position.set(0, 0.93, 0);
  body.add(torso);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.222, 0.16, 20), pantsMat);
  pelvis.scale.set(1.0, 1.0, 0.76);
  pelvis.position.set(0, -0.04, 0);
  torso.add(pelvis);

  const torsoMesh = new THREE.Mesh(createTorsoLathe(), tunicMat);
  torso.add(torsoMesh);

  // Split Front Mage Coat Skirt + Gilded Embroidered Hem Border
  const coatSkirt = new THREE.Mesh(createSplitCoatSkirtGeometry(), coatMat);
  coatSkirt.position.set(0, 0.03, 0);
  torso.add(coatSkirt);

  const coatHemTrim = new THREE.Mesh(createSplitCoatHemTrimGeometry(), trimMat);
  coatHemTrim.position.set(0, 0.03, 0);
  torso.add(coatHemTrim);

  // Front Coat Lapels, Metallic Piping & Chest Frogs
  [-1, 1].forEach((s) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.48, 0.032), coatMat);
    lapel.position.set(s * 0.118, 0.27, -0.175);
    lapel.rotation.set(-0.08, s * 0.2, s * -0.14);
    torso.add(lapel);

    const piping = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.49, 0.036), trimMat);
    piping.position.set(s * 0.092, 0.27, -0.18);
    piping.rotation.set(-0.08, s * 0.2, s * -0.14);
    torso.add(piping);

    // Shoulder-to-chest filigree clasp chain
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.155, 8), trimMat);
    chain.position.set(s * 0.072, 0.455, -0.192);
    chain.rotation.set(0, 0, s * 1.12);
    torso.add(chain);

    // Armored hip tasset plates + gold rivets over split coat
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.19), beltMat);
    tasset.position.set(s * 0.245, -0.11, 0);
    tasset.rotation.z = s * 0.14;
    torso.add(tasset);

    const tassetEdge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.196), trimMat);
    tassetEdge.position.set(s * 0.262, -0.228, 0);
    tassetEdge.rotation.z = s * 0.14;
    torso.add(tassetEdge);
  });

  // Diagonal Leather Cross-Chest Baldric Strap + Brass Studs
  const baldric = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 8, 28), beltMat);
  baldric.scale.set(1.05, 1.18, 0.76);
  baldric.position.set(0, 0.27, 0);
  baldric.rotation.set(Math.PI / 2 - 0.58, 0.42, 0);
  torso.add(baldric);

  // Sculpted Chest Arcane Clasp Medallion & Gorget Rim
  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.022, 16), trimMat);
  chestPlate.rotation.x = Math.PI / 2;
  chestPlate.position.set(0, 0.42, -0.196);
  torso.add(chestPlate);

  const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036), accentMat);
  chestGem.scale.set(0.85, 1.25, 0.65);
  chestGem.position.set(0, 0.42, -0.207);
  torso.add(chestGem);

  const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.015, 8, 22), trimMat);
  gorget.rotation.x = Math.PI / 2 + 0.15;
  gorget.position.set(0, 0.538, -0.01);
  torso.add(gorget);

  // Tailored High Standing Collar + Metallic Trim
  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.112, 0.128, 0.095, 22, 1, true, -Math.PI * 0.72, Math.PI * 1.44),
    coatMat
  );
  collarRing.position.set(0, 0.56, 0.01);
  torso.add(collarRing);

  const collarEdge = new THREE.Mesh(
    new THREE.TorusGeometry(0.113, 0.008, 6, 22, Math.PI * 1.44),
    trimMat
  );
  collarEdge.rotation.set(Math.PI / 2, 0, -Math.PI * 0.72);
  collarEdge.position.set(0, 0.606, 0.01);
  torso.add(collarEdge);

  // Broad Leather Belt + Heavy Ornate Buckle + Satchel + Potion Flask + Gilded Spell Tome
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.22, 0.088, 28), beltMat);
  belt.scale.set(1.03, 1, 0.78);
  belt.position.set(0, 0.035, 0);
  torso.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.086, 0.034), trimMat);
  beltBuckle.position.set(0, 0.035, -0.175);
  torso.add(beltBuckle);

  const beltGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), accentMat);
  beltGem.scale.set(0.9, 1.1, 0.6);
  beltGem.position.set(0, 0.035, -0.192);
  torso.add(beltGem);

  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.145, 0.072), beltMat);
  pouch.position.set(0.22, -0.025, -0.04);
  pouch.rotation.z = -0.14;
  torso.add(pouch);

  const pouchClasp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.02), trimMat);
  pouchClasp.position.set(0.258, -0.018, -0.074);
  torso.add(pouchClasp);

  // Glowing Arcane Potion Vial (slung at right hip)
  const flaskGroup = new THREE.Group();
  flaskGroup.position.set(0.215, -0.045, 0.075);
  flaskGroup.rotation.z = -0.18;
  const flaskBody = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), glassMat);
  const flaskLiquid = new THREE.Mesh(new THREE.SphereGeometry(0.033, 12, 10), accentMat);
  flaskLiquid.position.y = -0.004;
  const flaskNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.04, 10), trimMat);
  flaskNeck.position.y = 0.045;
  flaskGroup.add(flaskBody, flaskLiquid, flaskNeck);
  torso.add(flaskGroup);

  // Ornate Gilded Spell Tome (left hip)
  const tomeGroup = new THREE.Group();
  tomeGroup.position.set(-0.226, -0.03, 0.02);
  tomeGroup.rotation.z = 0.15;
  const tomeCover = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.175, 0.135), coatMat);
  const tomePages = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.16, 0.122), pageMat);
  tomePages.position.set(0, 0, -0.006);
  const tomeSpineTrim = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.026, 0.14), trimMat);
  tomeSpineTrim.position.set(0, 0.065, 0);
  const tomeSpineTrim2 = tomeSpineTrim.clone();
  tomeSpineTrim2.position.set(0, -0.065, 0);
  tomeGroup.add(tomeCover, tomePages, tomeSpineTrim, tomeSpineTrim2);
  torso.add(tomeGroup);

  // Sculpted Layered Shoulder Pauldrons & Cloak Clasps
  [-1, 1].forEach((s) => {
    if (opts.hasShoulderPads !== false) {
      const shoulderMantle = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), coatMat);
      shoulderMantle.scale.set(1.12, 0.78, 1.16);
      shoulderMantle.position.set(s * 0.285, 0.505, 0);
      torso.add(shoulderMantle);

      const secondPlate = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), beltMat);
      secondPlate.scale.set(1.12, 0.66, 1.12);
      secondPlate.position.set(s * 0.305, 0.455, 0);
      torso.add(secondPlate);

      const trimArc = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.014, 6, 18, Math.PI), trimMat);
      trimArc.position.set(s * 0.288, 0.495, 0);
      trimArc.rotation.set(0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      torso.add(trimArc);

      const pauldronGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), accentMat);
      pauldronGem.position.set(s * 0.388, 0.49, 0);
      torso.add(pauldronGem);
    }
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 12), trimMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(s * 0.145, 0.49, -0.178);
    torso.add(clasp);
  });

  // Voluminous Draped Back Cape with Natural Vertical Folds + Gilded Embroidered Hem
  const cloak = new THREE.Mesh(createFlowingCapeGeometry(), coatMat);
  cloak.position.set(0, 0.54, 0.125);
  cloak.rotation.x = -0.06;
  const cloakHem = new THREE.Mesh(createFlowingCapeHemTrimGeometry(), trimMat);
  cloak.add(cloakHem);
  torso.add(cloak);

  // ==========================
  // 3. HUMAN NECK, HEAD, DETAILED EYES, HAIR LOCKS & HEADWEAR
  // ==========================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.57, 0);
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.14, 18), skinMat);
  neck.scale.set(0.96, 1, 1.04);
  neck.position.set(0, 0.06, 0);
  headGroup.add(neck);

  const skull = new THREE.Mesh(headGeo, skinMat);
  skull.position.set(0, 0.24, 0);
  headGroup.add(skull);

  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
    ear.scale.set(0.42, 1.18, 0.72);
    ear.position.set(s * 0.114, 0.235, 0.008);
    ear.rotation.y = s * -0.18;
    headGroup.add(ear);
  });

  const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 0.054, 8), skinMat);
  noseBridge.position.set(0, 0.238, -0.124);
  noseBridge.rotation.x = 0.28;
  headGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), skinMat);
  noseTip.scale.set(1.05, 0.85, 1.05);
  noseTip.position.set(0, 0.214, -0.136);
  headGroup.add(noseTip);

  const upperLip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), lipMat);
  upperLip.scale.set(1.35, 0.34, 0.55);
  upperLip.position.set(0, 0.178, -0.115);
  headGroup.add(upperLip);

  const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), lipMat);
  lowerLip.scale.set(1.2, 0.38, 0.6);
  lowerLip.position.set(0, 0.168, -0.113);
  headGroup.add(lowerLip);

  [-1, 1].forEach((s) => {
    const ex = s * 0.043;
    const ey = 0.255;
    const ez = -0.105;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 12, 10), scleraMat);
    sclera.scale.set(1.18, 0.76, 0.65);
    sclera.position.set(ex, ey, ez);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.CylinderGeometry(0.0108, 0.0108, 0.005, 14), eyeIrisMat);
    iris.rotation.x = Math.PI / 2;
    iris.position.set(ex * 0.98, ey, ez - 0.01);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0056, 10), pupilMat);
    pupil.rotation.x = Math.PI / 2;
    pupil.position.set(ex * 0.98, ey, ez - 0.0112);
    headGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), eyeShineMat);
    catchlight.position.set(ex * 0.98 + 0.0035, ey + 0.0035, ez - 0.0135);
    headGroup.add(catchlight);

    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0045, 0.01), lashMat);
    lash.position.set(ex, ey + 0.011, ez - 0.01);
    lash.rotation.z = s * 0.08;
    headGroup.add(lash);

    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0205, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      skinMat
    );
    upperLid.scale.set(1.22, 0.85, 0.72);
    upperLid.position.set(ex, ey + 0.0025, ez);
    upperLid.rotation.x = -0.22;
    headGroup.add(upperLid);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.015), hairMat);
    brow.position.set(ex * 1.03, ey + 0.028, ez - 0.009);
    brow.rotation.set(0, s * -0.15, s * 0.12);
    headGroup.add(brow);
  });

  // Layered Hair Crown + Swept Front Bangs + Flowing Back Locks + Sideburns
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 24, 18, -0.35, Math.PI + 0.7, 0.15, 1.85),
    hairMat
  );
  hairCrown.scale.set(0.92, 1.15, 1.03);
  hairCrown.position.set(0, 0.25, 0.01);
  headGroup.add(hairCrown);

  // Swept front hair tufts peeking naturally from beneath hat/hood/circlet
  [-1, 1].forEach((s) => {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 8), hairMat);
    bang.position.set(s * 0.056, 0.305, -0.105);
    bang.rotation.set(-0.35, 0, s * 2.55);
    headGroup.add(bang);
  });

  const napeHair = new THREE.Mesh(
    new THREE.CylinderGeometry(0.108, 0.088, 0.16, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    hairMat
  );
  napeHair.position.set(0, 0.155, 0.042);
  napeHair.rotation.x = 0.16;
  headGroup.add(napeHair);

  [-1, 1].forEach((s) => {
    const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.01, 0.14, 8), hairMat);
    temple.position.set(s * 0.106, 0.22, -0.032);
    temple.rotation.set(0.14, 0, s * -0.08);
    headGroup.add(temple);
  });

  let beard: THREE.Mesh | null = null;
  if (opts.hasBeard) {
    const isShort = opts.beardLength === 'short';
    const bGeo = new THREE.ConeGeometry(isShort ? 0.082 : 0.102, isShort ? 0.19 : 0.3, 16);
    beard = new THREE.Mesh(bGeo, hairMat);
    beard.scale.set(0.86, 1, 0.64);
    beard.rotation.z = Math.PI;
    beard.position.set(0, isShort ? 0.095 : 0.05, -0.078);

    // Side beard tufts integrated cleanly into main beard mesh so animation moves the whole beard naturally
    [-1, 1].forEach((s) => {
      const sideBeard = new THREE.Mesh(new THREE.ConeGeometry(0.036, isShort ? 0.11 : 0.18, 10), hairMat);
      sideBeard.position.set(s * 0.056, -0.02, 0.005);
      sideBeard.rotation.z = s * 0.18;
      beard!.add(sideBeard);
    });

    headGroup.add(beard);

    [-1, 1].forEach((s) => {
      const stache = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 8), hairMat);
      stache.scale.set(1.2, 0.42, 0.6);
      stache.position.set(s * 0.028, 0.188, -0.121);
      stache.rotation.z = s * -0.25;
      headGroup.add(stache);
    });
  }

  const htip = new THREE.Group();
  headGroup.add(htip);
  if (opts.headgear === 'wizard_hat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.305, 0.038, 28), coatMat);
    brim.position.set(0, 0.35, 0.008);
    brim.rotation.x = 0.05;
    headGroup.add(brim);

    const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.296, 0.009, 6, 32), trimMat);
    brimTrim.rotation.x = Math.PI / 2 + 0.05;
    brimTrim.position.set(0, 0.34, 0.008);
    headGroup.add(brimTrim);

    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.16, 0.052, 22), trimMat);
    hatBand.position.set(0, 0.386, 0.01);
    headGroup.add(hatBand);

    const hatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.158, 0.33, 22), coatMat);
    hatBase.position.set(0, 0.53, 0.018);
    hatBase.rotation.x = 0.08;
    headGroup.add(hatBase);

    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.034), accentMat);
    buckle.scale.set(0.85, 1.25, 0.65);
    buckle.position.set(0, 0.396, -0.148);
    headGroup.add(buckle);

    // Stylish feather plume tucked into hatband
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.24, 6), trimMat);
    feather.scale.set(0.35, 1, 1.15);
    feather.position.set(-0.155, 0.48, 0.04);
    feather.rotation.set(0.28, 0, 0.46);
    headGroup.add(feather);

    htip.position.set(0, 0.685, 0.032);
    const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.34, 16), coatMat);
    tipCone.position.y = 0.165;
    htip.add(tipCone);
    htip.rotation.x = 0.58;
  } else if (opts.headgear === 'hood_crown') {
    const cowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.166, 24, 18, -0.45, Math.PI + 0.9, 0.05, 2.05),
      coatMat
    );
    cowl.scale.set(0.98, 1.18, 1.14);
    cowl.position.set(0, 0.255, 0.018);
    headGroup.add(cowl);

    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.015, 8, 24), trimMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.set(0, 0.335, 0.0);
    headGroup.add(circlet);

    for (let k = -2; k <= 2; k++) {
      const a = k * 0.42;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.021, k === 0 ? 0.138 : 0.092, 6), trimMat);
      spike.position.set(Math.sin(a) * 0.134, 0.375 + (k === 0 ? 0.02 : 0), -Math.cos(a) * 0.134);
      spike.rotation.z = -Math.sin(a) * 0.25;
      spike.rotation.x = -0.15;
      headGroup.add(spike);
    }
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028), accentMat);
    crownGem.position.set(0, 0.34, -0.148);
    headGroup.add(crownGem);
  } else if (opts.headgear === 'hood') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 22, 16, -0.42, Math.PI + 0.84, 0.05, 1.98),
      coatMat
    );
    hood.scale.set(0.96, 1.16, 1.12);
    hood.position.set(0, 0.252, 0.016);
    headGroup.add(hood);

    const hoodPin = new THREE.Mesh(new THREE.OctahedronGeometry(0.02), accentMat);
    hoodPin.position.set(0, 0.38, -0.125);
    headGroup.add(hoodPin);
  } else if (opts.headgear === 'circlet') {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.133, 0.011, 8, 24), trimMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.set(0, 0.315, 0.002);
    headGroup.add(circlet);

    const browGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024), accentMat);
    browGem.scale.set(0.8, 1.25, 0.6);
    browGem.position.set(0, 0.318, -0.137);
    headGroup.add(browGem);
  }

  // ==========================
  // 4. MUSCULAR ARTICULATED ARMS, LEATHER BRACERS & ARMORED GLOVES
  // ==========================
  const upperArmLenL = 0.31;
  const forearmLenL = 0.29;
  const upperArmGeoL = createUpperArmGeometry(upperArmLenL);
  const forearmGeoL = createForearmSleeveGeometry(forearmLenL);

  const armL = new THREE.Group();
  armL.position.set(-0.29, 0.505, 0);
  torso.add(armL);

  const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), tunicMat);
  armL.add(lShoulder);

  const lUpperArm = new THREE.Mesh(upperArmGeoL, tunicMat);
  armL.add(lUpperArm);

  const elbowL = new THREE.Group();
  elbowL.position.set(0, -upperArmLenL, 0);
  elbowL.rotation.x = -0.32;
  armL.add(elbowL);

  const lElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), tunicMat);
  elbowL.add(lElbowBall);

  const lForearm = new THREE.Mesh(forearmGeoL, coatMat);
  elbowL.add(lForearm);

  const lBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.16, 14), beltMat);
  lBracer.position.set(0, -0.17, 0);
  elbowL.add(lBracer);

  const lCuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.011, 8, 16), trimMat);
  lCuffTrim.rotation.x = Math.PI / 2;
  lCuffTrim.position.set(0, -0.25, 0);
  elbowL.add(lCuffTrim);

  const handL = createHandMeshGroup(skinMat, beltMat, trimMat, -1);
  handL.position.set(0, -forearmLenL, 0);
  elbowL.add(handL);

  // Right Arm (exact kinematics reaching staff grip at (0.32, 1.30, -0.60))
  const upperArmLenR = 0.34;
  const forearmLenR = 0.33;
  const upperArmGeoR = createUpperArmGeometry(upperArmLenR);
  const forearmGeoR = createForearmSleeveGeometry(forearmLenR);

  const armR = new THREE.Group();
  armR.position.set(0.285, 0.505, 0);
  armR.rotation.set(0.955, 0, 0.06);
  torso.add(armR);

  const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), tunicMat);
  armR.add(rShoulder);

  const rUpperArm = new THREE.Mesh(upperArmGeoR, tunicMat);
  armR.add(rUpperArm);

  const elbowR = new THREE.Group();
  elbowR.position.set(0, -upperArmLenR, 0);
  elbowR.rotation.set(0.785, 0, -0.02);
  armR.add(elbowR);

  const rElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), tunicMat);
  elbowR.add(rElbowBall);

  const rForearm = new THREE.Mesh(forearmGeoR, coatMat);
  elbowR.add(rForearm);

  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.17, 14), beltMat);
  rBracer.position.set(0, -0.19, 0);
  elbowR.add(rBracer);

  const rCuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 8, 16), trimMat);
  rCuffTrim.rotation.x = Math.PI / 2;
  rCuffTrim.position.set(0, -0.275, 0);
  elbowR.add(rCuffTrim);

  const handR = createHandMeshGroup(skinMat, beltMat, trimMat, 1);
  handR.position.set(0, -forearmLenR, 0);
  handR.rotation.set(0, -Math.PI / 2, -0.15);
  elbowR.add(handR);

  const staffMount = new THREE.Group();
  staffMount.position.set(0.32, 1.3, -0.61);
  staffMount.rotation.x = -0.12;
  body.add(staffMount);

  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });

  return {
    root,
    body,
    torso,
    headGroup,
    hipL: legL.hip,
    hipR: legR.hip,
    kneeL: legL.knee,
    kneeR: legR.knee,
    armL,
    elbowL,
    armR,
    elbowR,
    cloak,
    htip,
    beard,
    handR,
    handL,
    staffMount,
    flashMaterials: [coatMat, tunicMat, pantsMat, skinMat, beltMat],
    coatMat,
    tunicMat,
    trimMat,
    accentMat,
    eyeIrisMat,
    contactShadow,
  };
}

export function animateHumanRig(
  rig: ArticulatedHumanRig,
  params: {
    walkPhase: number;
    walkAmp: number;
    air: number;
    t: number;
    recoil?: number;
    chargeAmt?: number;
    castThrust?: number;
    sideLean?: number;
    fwdLean?: number;
    dashActive?: boolean;
  }
): void {
  const { walkPhase, walkAmp, air, t } = params;
  const recoil = params.recoil ?? 0;
  const charge = params.chargeAmt ?? 0;
  const thrust = params.castThrust ?? 0;
  const stride = Math.sin(walkPhase) * walkAmp;
  const strideOpp = Math.sin(walkPhase + Math.PI) * walkAmp;

  rig.hipL.rotation.x = stride * 0.64 + air * 0.25;
  rig.hipR.rotation.x = strideOpp * 0.64 - air * 0.12;
  rig.kneeL.rotation.x = -Math.max(0, -Math.cos(walkPhase)) * 0.74 * walkAmp - air * 0.45;
  rig.kneeR.rotation.x = -Math.max(0, -Math.cos(walkPhase + Math.PI)) * 0.74 * walkAmp - air * 0.28;

  const breath = Math.sin(t * 2.3) * 0.015;
  rig.torso.rotation.y = -stride * 0.1;
  rig.torso.rotation.x = -0.05 * walkAmp - recoil * 0.08 + (params.dashActive ? -0.26 : 0) - (params.fwdLean ?? 0) * 0.04;
  rig.torso.rotation.z = -(params.sideLean ?? 0) * 0.07 * walkAmp + stride * 0.025;
  rig.torso.position.y = 0.93 + Math.abs(Math.sin(walkPhase)) * 0.032 * walkAmp + breath * 0.25;

  rig.headGroup.rotation.y = stride * 0.06;
  rig.headGroup.rotation.x = breath * 0.6 + recoil * 0.05;

  rig.armL.rotation.x = stride * 0.56;
  rig.armL.rotation.z = -0.08 - air * 0.48;
  rig.elbowL.rotation.x = -0.32 - Math.max(0, stride) * 0.25 - air * 0.2;

  const thrustWave = Math.sin(thrust * Math.PI);
  rig.armR.rotation.x = 0.955 + charge * 0.14 + thrustWave * 0.26 - recoil * 0.14 + strideOpp * 0.06;
  rig.elbowR.rotation.x = 0.785 - charge * 0.18 + thrustWave * 0.18;

  rig.cloak.rotation.x = -0.06 - walkAmp * 0.28 - Math.sin(walkPhase * 2) * 0.08 * walkAmp - air * 0.22;
  rig.htip.rotation.x = 0.58 + Math.sin(walkPhase * 2) * 0.16 * walkAmp + air * 0.14;
  if (rig.beard) {
    rig.beard.rotation.x = Math.sin(walkPhase * 2) * 0.08 * walkAmp;
  }
}
