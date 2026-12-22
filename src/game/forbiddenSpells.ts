import * as THREE from 'three';
import type { HitKind, StatusEffectKey } from './types';
import type { WorldRefs } from './world';
import { sound } from './sound';
import {
  bandTex,
  coreTex,
  getArcaneRibbonTex,
  getAttackFlareTex,
  getCrystalFacetTex,
  getInfernoDriveCraterTex,
  getInfernoDriveFlareTex,
  getInfernoDrivePhotosphereTex,
  getLeviathanFinMembraneTex,
  getLeviathanScaleTex,
  getLeviathanWhirlpoolTex,
  getMagmaCrackTex,
  getMeteoricBeamCoreTex,
  getMeteoricImpactSealTex,
  getShockRingTex,
  getTectonicBasaltTex,
  getTectonicFaultGroundTex,
  getTectonicRuneTrimTex,
  outerTex,
} from './textures';
import {
  createEnergyBeamMaterial,
  createFirePlasmaMaterial,
  createFresnelPlasmaMaterial,
  createHexShieldMaterial,
  createIceCrystalMaterial,
  createShockRingMaterial,
  createVoidSingularityMaterial,
  createWaterCausticMaterial,
  createWindShearMaterial,
} from './shaders';
import {
  buildInfernoDriveModel,
  buildLeviathanAbyssModel,
  buildMeteoricBeamModel,
  buildTectonicTitanModel,
  createSculptedBoulderGeo,
  createSculptedCrystalSpireGeo,
  createSculptedWindCrescentGeo,
  type InfernoDrivePhase,
  type LeviathanAbyssPhase,
  type TectonicTitanPhase,
} from './models';

const rnd = Math.random;

export interface ForbiddenTarget {
  id: string;
  pos: THREE.Vector3;
  height: number;
  setLiftY?: (y: number) => void;
}

export interface ForbiddenSpellContext {
  world: WorldRefs;
  camera: THREE.Camera;
  stoneGeo: THREE.BufferGeometry;
  fireGeo: THREE.BufferGeometry;
  iceGeo: THREE.BufferGeometry;
  sphereGeo: THREE.BufferGeometry;
  addFx: (fn: (dt: number) => boolean) => void;
  spark: (col: number, pos: THREE.Vector3, vel: THREE.Vector3, life: number, s: number) => void;
  burst: (col: number, pos: THREE.Vector3, n: number, sp: number, s: number) => void;
  blast: (pos: THREE.Vector3, col: number, dur: number, sz: number, flat?: boolean) => void;
  flashLight: (pos: THREE.Vector3, col: number, intensity?: number, dur?: number, distance?: number) => void;
  shakeCamera: (amount: number) => void;
  flashScreen: (color: string, opacity: number) => void;
  popLabel: (amount: number, color: string, label?: string, pos?: THREE.Vector3) => void;
  hurt: (
    dmg: number,
    kind: HitKind,
    color: string,
    castId: string,
    targetId?: string,
    popPos?: THREE.Vector3,
    suppressHitFx?: boolean
  ) => void;
  sameSide: (ownA: number, ownB: number) => boolean;
  isMp: () => boolean;
  isMpDead: () => boolean;
  getActiveTargets: () => ForbiddenTarget[];
  getLocalPlayerPos: () => THREE.Vector3;
  bindOfflineTargets: (durationSec: number) => void;
  applyOfflineStatus: (
    targetId: string,
    effect: StatusEffectKey | 'wind_burst',
    durationSec: number,
    popPos?: THREE.Vector3
  ) => void;
  spawnCrystalShatter?: (x: number, y: number, z: number, col?: number) => void;
  spawnElementalGroundScar?: (
    kind: HitKind | 'ice' | 'fire' | 'water' | 'rock' | 'lightning',
    x: number,
    z: number,
    radius?: number
  ) => void;
  healLocalOffline: (amount: number, color: string) => void;
  addTimeZone: (x: number, z: number, r: number, own: number, remaining: number) => void;
  boostPlayerDash: (dir: THREE.Vector3, speed: number, dur: number) => void;
  launchLocalPlayer: (vy: number) => void;
  vaporizeEnemyProjectilesInRadius: (
    own: number,
    center: THREE.Vector3,
    radius: number,
    color: number
  ) => number;
  pullEnemyProjectilesToward: (
    own: number,
    center: THREE.Vector3,
    radius: number,
    killRadius: number,
    force: number,
    dt: number,
    color: number
  ) => void;
  pullOfflineTargetsToward?: (
    center: THREE.Vector3,
    radius: number,
    stopRadius: number,
    pullSpeed: number,
    dt: number
  ) => void;
  spawnLightningArc: (
    getFrom: () => THREE.Vector3,
    getTo: () => THREE.Vector3,
    width: number,
    duration: number,
    colorOuter?: number,
    colorCore?: number
  ) => void;
  buildSwordMesh: (bladeCol: number, withStreak: boolean) => THREE.Mesh;
  disposeSwordVisual?: (root: THREE.Object3D) => void;
  spawnStuckSword: (pos: THREE.Vector3, dir: THREE.Vector3, bladeCol: number, onGround?: boolean, scale?: number) => void;
  destroyPropsInRadius: (center: THREE.Vector3, radius: number, dir: THREE.Vector3) => void;
  getLocalWandTip?: () => THREE.Vector3;
  getLocalAimDir?: (from: THREE.Vector3) => THREE.Vector3;
}

function clampArena(v: THREE.Vector3, maxR = 20): { x: number; z: number } {
  const r = Math.hypot(v.x, v.z);
  if (r > maxR && r > 0.001) {
    return { x: (v.x / r) * maxR, z: (v.z / r) * maxR };
  }
  return { x: v.x, z: v.z };
}

function disposeGroupResources(
  scene: THREE.Scene,
  grp: THREE.Object3D,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): void {
  scene.remove(grp);
  for (let i = 0; i < geos.length; i++) geos[i].dispose();
  for (let i = 0; i < mats.length; i++) mats[i].dispose();
}

type AddGeoFn = <T extends THREE.BufferGeometry>(g: T) => T;
type AddMatFn = <T extends THREE.Material>(m: T) => T;

function createGroundSeal(
  grp: THREE.Group,
  addGeo: AddGeoFn,
  addMat: AddMatFn,
  x: number,
  z: number,
  radius: number,
  outerCol: number,
  innerCol: number,
  spellName: string,
  outerIdx: number
) {
  const sealGrp = new THREE.Group();
  sealGrp.position.set(x, 0.07, z);

  const outerMat = addMat(
    new THREE.MeshBasicMaterial({
      map: outerTex(outerIdx),
      color: outerCol,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const outerPlane = new THREE.Mesh(
    addGeo(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2)),
    outerMat
  );

  const coreMat = addMat(
    new THREE.MeshBasicMaterial({
      map: coreTex(spellName),
      color: innerCol,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const corePlane = new THREE.Mesh(
    addGeo(new THREE.PlaneGeometry(radius * 1.35, radius * 1.35).rotateX(-Math.PI / 2)),
    coreMat
  );
  corePlane.position.y = 0.015;

  const shockMat = addMat(
    new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: outerCol,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const shockPlane = new THREE.Mesh(
    addGeo(new THREE.PlaneGeometry(radius * 2.2, radius * 2.2).rotateX(-Math.PI / 2)),
    shockMat
  );
  shockPlane.position.y = 0.01;

  sealGrp.add(outerPlane, corePlane, shockPlane);
  grp.add(sealGrp);

  return {
    group: sealGrp,
    update: (dt: number, alpha: number, openScale = 1) => {
      outerPlane.rotation.y += dt * 1.15;
      corePlane.rotation.y -= dt * 1.85;
      shockPlane.rotation.y += dt * 0.7;
      sealGrp.scale.setScalar(Math.max(0.05, openScale));
      outerMat.opacity = 0.52 * alpha;
      coreMat.opacity = 0.55 * alpha;
      shockMat.opacity = 0.38 * alpha;
    },
  };
}

function createFlareSprite(
  grp: THREE.Group,
  addMat: AddMatFn,
  col: number,
  scale: number,
  opacity = 0.45
): THREE.Sprite {
  const mat = addMat(
    new THREE.SpriteMaterial({
      map: getAttackFlareTex(),
      color: col,
      transparent: true,
      opacity: opacity * 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sp = new THREE.Sprite(mat);
  sp.scale.setScalar(scale * 0.78);
  grp.add(sp);
  return sp;
}

export function isForbiddenSpell(name: string): boolean {
  return FORBIDDEN_SPELL_NAMES.has(name);
}

export const FORBIDDEN_SPELL_NAMES = new Set<string>([
  'Inferno Drive',
  'Leviathan Abyss',
  'Tectonic Titan',
  'Tempest Oblivion',
  'Seraphic Judgment',
  'Eclipse Requiem',
  'Primordial Rift',
  'Astral Convergence',
  'Crimson Hellfire Meteor',
  'Frozen Void Prison',
  'Thunderstorm Monolith',
  'Solar Cataclysm',
  'Maelstrom Calamity',
  'Abyssal Gatekeeper',
  'Chrono Collapse',
  'Magma Colossus',
  'Frostfang Cataclysm',
  'Judgment of the Thousand Swords',
  'Bloodmoon Oblivion',
  'Stormcrown Singularity',
  'Meteoric',
]);

export interface ForbiddenSpellOptions {
  /** Skip the built-in forge windup (used when Inferno Drive was already forged while holding Release). */
  skipForge?: boolean;
  /** Normalized hold charge power (0..1) controlling size, speed, and blast scaling. */
  chargePower?: number;
  /** Exact world position where the held miniature sun hovered at the moment of release. */
  startPos?: THREE.Vector3;
}

export function spawnForbiddenSpell(
  ctx: ForbiddenSpellContext,
  spellName: string,
  own: number,
  casterOrigin: THREE.Vector3,
  aimDir: THREE.Vector3,
  targetPoint: THREE.Vector3,
  castId: string,
  getCasterBodyPos?: () => THREE.Vector3,
  getCasterTipPos?: () => THREE.Vector3,
  opts?: ForbiddenSpellOptions
): boolean {
  if (!FORBIDDEN_SPELL_NAMES.has(spellName)) return false;

  const dir = aimDir.clone();
  if (dir.lengthSq() < 0.0001) dir.set(0, 0, -1);
  else dir.normalize();

  const { x: tx, z: tz } = clampArena(targetPoint, 19.5);
  const resolveCasterPos = (): THREE.Vector3 => {
    if (getCasterBodyPos) return getCasterBodyPos();
    if (own === 1) {
      const p = ctx.getLocalPlayerPos();
      return new THREE.Vector3(p.x, Math.max(0, p.y - 1.6), p.z);
    }
    return new THREE.Vector3(casterOrigin.x, 0, casterOrigin.z);
  };

  switch (spellName) {
    case 'Inferno Drive': {
      // 3-Stage Thrown Miniature Sun:
      // 1) Forge: Condenses a boiling binary-ringed sun overhead above the caster with magnetic prominences
      // 2) Drive: Hurls the miniature sun straight at the target point, vaporizing projectiles and scorching the ground
      // 3) Detonate: Supernova shockwave dome + scorch rings + molten crater + 2 aftershock solar pulses
      const skipForge = Boolean(opts?.skipForge);
      const chargePower = Math.max(0, Math.min(1, opts?.chargePower ?? 0.65));
      const sizeScale = 0.78 + chargePower * 0.42;
      const blastRadius = 8.4 * (0.9 + chargePower * 0.25);
      const primaryDmg = Math.round(26 + chargePower * 10);
      const aftershockDmg = Math.round(13 + chargePower * 5);

      const rig = buildInfernoDriveModel({
        photoTex: getInfernoDrivePhotosphereTex(),
        flareTex: getInfernoDriveFlareTex(),
        craterTex: getInfernoDriveCraterTex(),
        radius: 1.28 * sizeScale,
      });

      const groundGrp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const cp0 = resolveCasterPos();
      const seal = createGroundSeal(groundGrp, addGeo, addMat, cp0.x, cp0.z, 4.6, 0xff4500, 0xfde047, 'Inferno Drive', 39);
      ctx.world.scene.add(rig.group, groundGrp);

      const forgeEnd = 0.62;
      const maxDriveTime = 1.05;
      const detonateDur = 1.45;
      const sunSpeed = 34 + chargePower * 8;

      const sunPos = opts?.startPos
        ? opts.startPos.clone()
        : new THREE.Vector3(cp0.x + (skipForge ? dir.x * 0.9 : 0), cp0.y + (skipForge ? 3.85 : 3.4), cp0.z + (skipForge ? dir.z * 0.9 : 0));
      rig.group.position.copy(sunPos);
      ctx.flashLight(sunPos, 0xff7a18, skipForge ? 8.0 : 6.2, skipForge ? 0.24 : 0.35, 22);

      let stage: InfernoDrivePhase = skipForge ? 'drive' : 'forge';
      let t = 0;
      let driveT = 0;
      let detonateT = 0;
      let scarTimer = 0;
      let aftershockIdx = 0;
      const aftershockTimes = [0.42, 0.84];
      const launchDir = dir.clone();
      const impactPos = new THREE.Vector3();
      const statusSet = new Set<string>();

      if (skipForge) {
        const aimTarget = new THREE.Vector3(tx, Math.max(0.9, Math.min(targetPoint.y, 7.5)), tz);
        launchDir.subVectors(aimTarget, sunPos);
        if (launchDir.lengthSq() < 0.5) {
          launchDir.copy(dir);
        } else {
          launchDir.normalize();
        }
        rig.setFlightDirection(launchDir);
        rig.animate(0.016, 0, 'drive', 0, 1.0);
        seal.group.position.set(cp0.x, 0.07, cp0.z);
        seal.update(0.016, 1, 1);
        ctx.burst(0xff6b0a, sunPos.clone(), 12, 7.5, 0.65);
        ctx.shakeCamera(0.18 + chargePower * 0.08);
        sound.playHit(20, 'fire');
      }

      const triggerDetonation = (atPos: THREE.Vector3) => {
        stage = 'detonate';
        detonateT = 0;
        impactPos.set(atPos.x, Math.max(0.05, Math.min(atPos.y, 1.8)), atPos.z);
        // Move crater/nova flush on ground while keeping explosion centered
        rig.group.position.set(impactPos.x, 0, impactPos.z);
        rig.starGrp.position.y = Math.max(1.2, impactPos.y);
        rig.wakeGrp.visible = false;

        const gPos = new THREE.Vector3(impactPos.x, 0.14, impactPos.z);
        ctx.blast(gPos, 0xff4500, 0.72, 12.0 * (0.9 + chargePower * 0.2), true);
        ctx.blast(new THREE.Vector3(impactPos.x, 0.32, impactPos.z), 0xfde047, 0.56, 8.8 * (0.9 + chargePower * 0.2), true);
        ctx.burst(0xff6b0a, new THREE.Vector3(impactPos.x, 1.4, impactPos.z), 28, 12.5, 1.05);
        ctx.flashLight(new THREE.Vector3(impactPos.x, 2.2, impactPos.z), 0xff8c1a, 10.5, 0.48, 28);
        ctx.flashScreen('#ff6a00', 0.24);
        ctx.shakeCamera(0.42);
        sound.playHit(36, 'fire');
        ctx.spawnElementalGroundScar?.('fire', impactPos.x, impactPos.z, 5.4 * (0.9 + chargePower * 0.2));
        ctx.destroyPropsInRadius?.(impactPos, 6.2 * (0.9 + chargePower * 0.18), launchDir);
        ctx.vaporizeEnemyProjectilesInRadius(own, new THREE.Vector3(impactPos.x, 1.5, impactPos.z), 7.8, 0xff5500);

        if (own === 1) {
          for (const gt of ctx.getActiveTargets()) {
            if (Math.hypot(gt.pos.x - impactPos.x, gt.pos.z - impactPos.z) < blastRadius) {
              statusSet.add(gt.id);
              const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
              ctx.hurt(primaryDmg, 'fire', '#ff4500', castId, gt.id, popPos, false);
              ctx.applyOfflineStatus(gt.id, 'burn', 5.5, popPos);
              ctx.applyOfflineStatus(gt.id, 'melt', 6.0, popPos);
              ctx.applyOfflineStatus(gt.id, 'blind', 2.5, popPos);
            }
          }
        }
      };

      ctx.addFx((dt) => {
        t += dt;

        if (stage === 'forge') {
          const cp = resolveCasterPos();
          const p = Math.min(1, t / forgeEnd);
          const rise = 2.4 + p * 1.45;
          sunPos.set(cp.x + dir.x * (0.9 * p), cp.y + rise, cp.z + dir.z * (0.9 * p));
          rig.group.position.copy(sunPos);
          seal.group.position.set(cp.x, 0.07, cp.z);
          seal.update(dt, 1, Math.min(1, t / 0.22));
          rig.animate(dt, t, 'forge', p, 1.0);

          // Melt incoming projectiles while forging
          ctx.vaporizeEnemyProjectilesInRadius(own, sunPos, 4.6, 0xff7a18);

          // Spiral embers inward toward the condensing miniature sun
          if (rnd() < 0.72) {
            const ang = rnd() * Math.PI * 2;
            const rad = 2.8 + rnd() * 1.6;
            const spPos = new THREE.Vector3(
              sunPos.x + Math.cos(ang) * rad,
              sunPos.y + (rnd() - 0.5) * 1.8,
              sunPos.z + Math.sin(ang) * rad
            );
            const pullVel = sunPos.clone().sub(spPos).multiplyScalar(3.2);
            ctx.spark(rnd() < 0.5 ? 0xfde047 : 0xff5500, spPos, pullVel, 0.36, 0.72);
          }

          if (t >= forgeEnd) {
            // Lock aim direction from the forged sun position straight toward targetPoint (clamped gracefully)
            const aimTarget = new THREE.Vector3(tx, Math.max(0.9, Math.min(targetPoint.y, 7.5)), tz);
            launchDir.subVectors(aimTarget, sunPos);
            if (launchDir.lengthSq() < 0.5) {
              launchDir.copy(dir);
            } else {
              launchDir.normalize();
            }
            rig.setFlightDirection(launchDir);
            ctx.flashLight(sunPos, 0xffae34, 8.0, 0.22, 22);
            ctx.shakeCamera(0.18);
            sound.playHit(20, 'fire');
            stage = 'drive';
            driveT = 0;
          }
          return false;
        }

        if (stage === 'drive') {
          driveT += dt;
          const sealFade = Math.max(0, 1 - driveT / 0.35);
          seal.update(dt, sealFade, 1);
          if (sealFade <= 0.01) groundGrp.visible = false;

          sunPos.addScaledVector(launchDir, sunSpeed * dt);
          rig.group.position.copy(sunPos);
          rig.animate(dt, t, 'drive', Math.min(1, driveT / maxDriveTime), 1.0);

          // Vaporize enemy bolts along the sun's trajectory
          ctx.vaporizeEnemyProjectilesInRadius(own, sunPos, 4.4, 0xff5500);

          // Leave periodic scorching trail & embers underneath
          scarTimer += dt;
          if (scarTimer >= 0.09) {
            scarTimer = 0;
            ctx.spawnElementalGroundScar?.('fire', sunPos.x, sunPos.z, 1.85);
            ctx.burst(0xff6b0a, sunPos.clone(), 3, 4.5, 0.6);
          }
          if (rnd() < 0.85) {
            ctx.spark(
              rnd() < 0.45 ? 0xfffbeb : 0xff5500,
              sunPos.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6)),
              launchDir.clone().multiplyScalar(-9).add(new THREE.Vector3((rnd() - 0.5) * 3.5, 1.2 + rnd() * 2.0, (rnd() - 0.5) * 3.5)),
              0.42,
              0.82
            );
          }

          // Check direct impact against enemies, ground, arena boundary, or flight timeout
          let hitTarget = false;
          for (const gt of ctx.getActiveTargets()) {
            const dh = Math.hypot(sunPos.x - gt.pos.x, sunPos.z - gt.pos.z);
            const dv = Math.abs(sunPos.y - (gt.pos.y + gt.height * 0.55));
            if (dh < 2.65 && dv < 3.0) {
              hitTarget = true;
              break;
            }
          }
          const nearTargetPoint =
            Math.hypot(sunPos.x - tx, sunPos.z - tz) < 2.4 && driveT > 0.1;
          const outOfBounds = Math.hypot(sunPos.x, sunPos.z) > 19.6;

          if (hitTarget || nearTargetPoint || sunPos.y <= 1.25 || outOfBounds || driveT >= maxDriveTime) {
            const clamped = clampArena(sunPos, 18.8);
            triggerDetonation(new THREE.Vector3(clamped.x, sunPos.y, clamped.z));
          }
          return false;
        }

        // 'detonate' phase
        detonateT += dt;
        const p = Math.min(1, detonateT / detonateDur);
        const fade = Math.max(0, 1 - Math.max(0, (p - 0.72) / 0.28));
        rig.animate(dt, t, 'detonate', p, fade);

        ctx.vaporizeEnemyProjectilesInRadius(own, new THREE.Vector3(impactPos.x, 1.6, impactPos.z), 6.5, 0xff6b0a);

        while (aftershockIdx < aftershockTimes.length && detonateT >= aftershockTimes[aftershockIdx]) {
          aftershockIdx++;
          const gPos = new THREE.Vector3(impactPos.x, 0.18, impactPos.z);
          ctx.blast(gPos, 0xfde047, 0.48, 8.2, true);
          ctx.burst(0xff5500, new THREE.Vector3(impactPos.x, 0.8, impactPos.z), 10, 7.5, 0.72);
          ctx.shakeCamera(0.16);
          sound.playHit(16, 'fire');
          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - impactPos.x, gt.pos.z - impactPos.z) < blastRadius * 0.88) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(aftershockDmg, 'fire', '#ff4500', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'burn', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'melt', 5.5, popPos);
                }
              }
            }
          }
        }

        if (rnd() < 0.55 && p < 0.75) {
          ctx.spark(
            rnd() < 0.5 ? 0xfde047 : 0xff4500,
            new THREE.Vector3(
              impactPos.x + (rnd() - 0.5) * 9.0,
              0.3 + rnd() * 2.5,
              impactPos.z + (rnd() - 0.5) * 9.0
            ),
            new THREE.Vector3((rnd() - 0.5) * 3.0, 3.8 + rnd() * 2.5, (rnd() - 0.5) * 3.0),
            0.55,
            0.78
          );
        }

        if (detonateT >= detonateDur) {
          ctx.world.scene.remove(rig.group);
          rig.dispose();
          disposeGroupResources(ctx.world.scene, groundGrp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Leviathan Abyss': {
      // 3-Stage Predatory Whirlpool Ambush:
      // 1) Churning abyssal maelstrom drags foes & projectiles inward while Leviathan coils & tail-lashes rim
      // 2) Serpent dives into the eye, locking targets in the vortex
      // 3) Colossal Leviathan breaches skyward through a swirling hydro-spout, then crashes down in a tidal slam
      const rig = buildLeviathanAbyssModel({
        scaleTex: getLeviathanScaleTex(),
        whirlpoolTex: getLeviathanWhirlpoolTex(),
        finTex: getLeviathanFinMembraneTex(),
        sealTex: outerTex(40),
        flareTex: getAttackFlareTex(),
        radius: 6.2,
      });
      rig.group.position.set(tx, 0, tz);
      ctx.world.scene.add(rig.group);

      const eyeCenter = new THREE.Vector3(tx, 0.2, tz);
      ctx.blast(new THREE.Vector3(tx, 0.14, tz), 0x0284c7, 0.52, 6.4, true);
      ctx.flashLight(new THREE.Vector3(tx, 1.8, tz), 0x0ea5e9, 3.6, 0.35, 18);
      ctx.spawnElementalGroundScar?.('water', tx, tz, 4.4);

      let t = 0;
      const totalDur = 2.75;
      const tickTimes = [0.32, 1.48, 2.05];
      let tickIdx = 0;
      let diveTriggered = false;
      let breachTriggered = false;
      let slamTriggered = false;
      const statusSet = new Set<string>();
      const localHeadPos = new THREE.Vector3();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - (totalDur - 0.42)) / 0.42));

        let phase: LeviathanAbyssPhase = 'coil';
        let phaseProgress = 0;
        let jawOpen = 0.24;
        let spoutFade = 0;

        if (t < 1.05) {
          phase = 'coil';
          phaseProgress = t / 1.05;
          jawOpen = 0.22 + 0.18 * Math.sin(t * 7.5);
          spoutFade = 0;
        } else if (t < 1.48) {
          phase = 'dive';
          phaseProgress = (t - 1.05) / 0.43;
          jawOpen = 0.55 * (1 - phaseProgress * 0.5);
          spoutFade = Math.max(0, (phaseProgress - 0.7) / 0.3) * 0.35;
          if (!diveTriggered) {
            diveTriggered = true;
            ctx.blast(new THREE.Vector3(tx, 0.18, tz), 0x0ea5e9, 0.38, 4.6, true);
            if (own === 1) {
              const anyInEye = ctx.getActiveTargets().some((gt) => Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 5.4);
              if (anyInEye) ctx.bindOfflineTargets(0.5);
            }
          }
        } else if (t < 2.02) {
          phase = 'breach';
          phaseProgress = (t - 1.48) / 0.54;
          jawOpen = 0.72 + Math.sin(phaseProgress * Math.PI) * 0.16;
          spoutFade = Math.sin(Math.min(1, phaseProgress / 0.18) * Math.PI * 0.5);
          if (!breachTriggered) {
            breachTriggered = true;
            ctx.blast(new THREE.Vector3(tx, 0.22, tz), 0x38bdf8, 0.62, 8.2, true);
            ctx.burst(0xbae6fd, new THREE.Vector3(tx, 2.4, tz), 26, 12, 1.05);
            ctx.flashLight(new THREE.Vector3(tx, 3.8, tz), 0x38bdf8, 4.8, 0.38, 22);
            ctx.destroyPropsInRadius(new THREE.Vector3(tx, 0.6, tz), 6.5, dir);
            sound.playHit(36, 'water');
            ctx.shakeCamera(0.38);
          }
        } else {
          phase = 'slam';
          phaseProgress = (t - 2.02) / (totalDur - 2.02);
          jawOpen = 0.45 * (1 - Math.min(1, phaseProgress));
          spoutFade = Math.max(0, 1 - phaseProgress * 1.15);
          if (!slamTriggered && t >= 2.05) {
            slamTriggered = true;
            ctx.blast(new THREE.Vector3(tx, 0.16, tz), 0x0ea5e9, 0.55, 7.6, true);
            ctx.burst(0x7dd3fc, new THREE.Vector3(tx, 1.1, tz), 18, 10, 0.9);
            ctx.shakeCamera(0.28);
          }
        }

        rig.animate(dt, t, phase, phaseProgress, fade, jawOpen, spoutFade);

        // Whirlpool suction pulls enemy projectiles & offline targets inward during coil/dive
        if (t < 1.52) {
          ctx.pullEnemyProjectilesToward(own, eyeCenter, 8.8, 1.35, 28, dt, 0x38bdf8);
          if (own === 1) {
            ctx.pullOfflineTargetsToward?.(eyeCenter, 8.2, 1.4, t > 1.05 ? 5.6 : 3.6, dt);
          }
        } else {
          ctx.vaporizeEnemyProjectilesInRadius(own, new THREE.Vector3(tx, 1.8, tz), 4.6, 0x38bdf8);
        }

        // Emitting sea-spray particles from the head & whirlpool rim
        if (rnd() < 0.6 && fade > 0.2) {
          rig.getHeadLocalPos(localHeadPos);
          ctx.spark(
            0x7dd3fc,
            new THREE.Vector3(tx + localHeadPos.x, Math.max(0.25, localHeadPos.y), tz + localHeadPos.z),
            new THREE.Vector3((rnd() - 0.5) * 3.5, 3.6 + rnd() * 2.5, (rnd() - 0.5) * 3.5),
            0.52,
            0.65
          );
        }

        while (tickIdx < tickTimes.length && t >= tickTimes[tickIdx]) {
          const stage = tickIdx;
          tickIdx++;
          // Stage 0: Coiling sweep (16 dmg), Stage 1: Abyssal breach eruption (28 dmg), Stage 2: Tidal slam (18 dmg)
          const dmg = stage === 1 ? 28 : stage === 2 ? 18 : 16;
          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 7.0) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(dmg, 'water', '#0ea5e9', castId, gt.id, popPos, stage > 0 && !firstTgt);
                if (stage === 0) {
                  ctx.applyOfflineStatus(gt.id, 'wet', 8.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'staggered', 2.4, popPos);
                } else if (stage === 1) {
                  ctx.applyOfflineStatus(gt.id, 'wet', 8.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'frostbitten', 4.5, popPos);
                } else {
                  ctx.applyOfflineStatus(gt.id, 'disoriented', 3.5, popPos);
                }
              }
            }
          } else if (!ctx.sameSide(own, 1) && !ctx.isMpDead()) {
            const pPos = ctx.getLocalPlayerPos();
            if (Math.hypot(pPos.x - tx, pPos.z - tz) < 6.6 && stage === 1) {
              ctx.launchLocalPlayer(10.0);
            }
          }
        }

        if (t >= totalDur) {
          ctx.world.scene.remove(rig.group);
          rig.dispose();
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Tectonic Titan': {
      // 4-Stage Colossal Stone Titan Attack:
      // 1) Rupture: Fault-line crater tears open beneath target, raising 6 basalt monolith spires and pulling foes inward
      // 2) Emerge: Two massive articulated stone Titan gauntlets burst from opposite trenches and rear wide open
      // 3) Crush: Both gauntlets clap & clench inward as the monolith crown snaps shut (36 dmg, Brittle, Rooted, Bind)
      // 4) Shatter: Locked fists punch down into the earth for a seismic aftershock (20 dmg) before sinking back into the rift
      const rig = buildTectonicTitanModel({
        basaltTex: getTectonicBasaltTex(),
        faultTex: getTectonicFaultGroundTex(),
        runeTex: getTectonicRuneTrimTex(),
        radius: 5.6,
      });

      const groundGrp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      rig.group.position.set(tx, 0, tz);
      // Frame the twin Titan gauntlets symmetrically left/right from the caster's viewpoint
      rig.group.rotation.y = Math.atan2(dir.x, dir.z);
      const seal = createGroundSeal(groundGrp, addGeo, addMat, tx, tz, 6.2, 0xf59e0b, 0xb45309, 'Tectonic Titan', 41);
      ctx.world.scene.add(rig.group, groundGrp);

      ctx.blast(new THREE.Vector3(tx, 0.14, tz), 0xd97706, 0.48, 7.2, true);
      ctx.flashLight(new THREE.Vector3(tx, 1.8, tz), 0xf59e0b, 6.8, 0.38, 20);
      ctx.shakeCamera(0.2);

      const ruptureEnd = 0.42;
      const emergeEnd = 0.92;
      const crushEnd = 1.22;
      const totalDur = 2.38;

      let t = 0;
      let crushDone = false;
      let aftershockDone = false;
      const statusSet = new Set<string>();
      const epicPos = new THREE.Vector3(tx, 0, tz);

      ctx.addFx((dt) => {
        t += dt;
        let phase: TectonicTitanPhase = 'rupture';
        let phaseProgress = 0;
        if (t < ruptureEnd) {
          phase = 'rupture';
          phaseProgress = t / ruptureEnd;
        } else if (t < emergeEnd) {
          phase = 'emerge';
          phaseProgress = (t - ruptureEnd) / (emergeEnd - ruptureEnd);
        } else if (t < crushEnd) {
          phase = 'crush';
          phaseProgress = (t - emergeEnd) / (crushEnd - emergeEnd);
        } else {
          phase = 'shatter';
          phaseProgress = Math.min(1, (t - crushEnd) / (totalDur - crushEnd));
        }

        const fade = Math.max(0, 1 - Math.max(0, (t - (totalDur - 0.52)) / 0.52));
        const sealIn = Math.min(1, t / 0.22);
        seal.update(dt, fade, sealIn);
        rig.animate(dt, t, phase, phaseProgress, fade);

        // Gently pull nearby targets inward into the crushing zone during rupture & emerge
        if (own === 1 && t < emergeEnd) {
          ctx.pullOfflineTargetsToward?.(epicPos, 7.6, 1.2, 3.2, dt);
        }

        // Vaporize enemy bolts inside the rising monolith crown during emerge & crush
        if (phase === 'emerge' || phase === 'crush') {
          ctx.vaporizeEnemyProjectilesInRadius(own, new THREE.Vector3(tx, 2.5, tz), 5.6, 0xf59e0b);
        }

        // Rising dust & ember sparks while fissures widen
        if ((phase === 'rupture' || phase === 'emerge') && rnd() < 0.65) {
          const ang = rnd() * Math.PI * 2;
          const r = 2.0 + rnd() * 3.8;
          ctx.spark(
            rnd() < 0.45 ? 0xfde047 : 0xd97706,
            new THREE.Vector3(tx + Math.cos(ang) * r, 0.2 + rnd() * 1.4, tz + Math.sin(ang) * r),
            new THREE.Vector3((rnd() - 0.5) * 2.2, 3.2 + rnd() * 3.6, (rnd() - 0.5) * 2.2),
            0.48,
            0.8
          );
        }

        // Primary Titanic Clap Crush impact
        if (!crushDone && t >= crushEnd - 0.04) {
          crushDone = true;
          const pos = new THREE.Vector3(tx, 1.8, tz);
          ctx.blast(new THREE.Vector3(tx, 0.16, tz), 0xd97706, 0.72, 10.5, true);
          ctx.blast(new THREE.Vector3(tx, 1.4, tz), 0xfde047, 0.48, 6.8, false);
          ctx.spawnElementalGroundScar?.('rock', tx, tz, 4.6);
          ctx.destroyPropsInRadius?.(pos, 5.8, dir);
          ctx.burst(0xfbbf24, pos, 28, 13.0, 1.05);
          ctx.burst(0x78350f, new THREE.Vector3(tx, 0.6, tz), 16, 10.5, 0.9);
          ctx.flashLight(pos, 0xfbbf24, 10.0, 0.42, 26);
          ctx.flashScreen('#d97706', 0.18);
          sound.playHit(56, 'rock');
          ctx.shakeCamera(0.48);

          if (own === 1) {
            let hitAny = false;
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.4) {
                hitAny = true;
                statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(36, 'rock', '#d97706', castId, gt.id, popPos, false);
                ctx.applyOfflineStatus(gt.id, 'brittle', 5.5, popPos);
                ctx.applyOfflineStatus(gt.id, 'rooted', 4.5, popPos);
                ctx.popLabel(0, '#fbbf24', 'CRUSHED!', popPos);
              }
            }
            if (hitAny) ctx.bindOfflineTargets(2.8);
          }
        }

        // Secondary Seismic Aftershock when the locked fists punch downward into the earth
        if (!aftershockDone && t >= crushEnd + 0.34) {
          aftershockDone = true;
          const pos = new THREE.Vector3(tx, 0.35, tz);
          ctx.blast(pos, 0xf59e0b, 0.62, 11.4, true);
          ctx.burst(0xfde047, new THREE.Vector3(tx, 0.8, tz), 18, 11.5, 0.88);
          ctx.flashLight(new THREE.Vector3(tx, 1.4, tz), 0xff8c1a, 8.2, 0.32, 22);
          sound.playHit(28, 'rock');
          ctx.shakeCamera(0.32);

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 7.2) {
                const firstHit = !statusSet.has(gt.id);
                if (firstHit) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(20, 'rock', '#f59e0b', castId, gt.id, popPos, !firstHit);
                if (firstHit) {
                  ctx.applyOfflineStatus(gt.id, 'brittle', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'rooted', 4.0, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          ctx.world.scene.remove(rig.group);
          rig.dispose();
          disposeGroupResources(ctx.world.scene, groundGrp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Tempest Oblivion': {
      // Orbiting hurricane of Fresnel wind crescents & helical shroud around caster shredding bolts + firing outward slices
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const bladeGeo = addGeo(createSculptedWindCrescentGeo(1.05, 0.42));
      const bladeMat = addMat(createWindShearMaterial(0xa5f3fc, 0x0891b2, 0.5));
      const shroudMat = addMat(createWindShearMaterial(0x38bdf8, 0x0e7490, 0.24));
      const beamMat = addMat(createEnergyBeamMaterial(0x67e8f9, 0x0891b2, 0.18));
      const dome = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(3.55, 2.55, 4.4, 24, 1, true)), shroudMat);
      dome.position.y = 2.1;
      const innerDome = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(2.7, 2.0, 4.2, 20, 1, true)), beamMat);
      innerDome.position.y = 2.0;
      grp.add(dome, innerDome);

      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 4.6, 0x0891b2, 0x06b6d4, 'Tempest Oblivion', 42);

      const blades: { mesh: THREE.Mesh; baseAng: number; h: number }[] = [];
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(bladeGeo, bladeMat);
        const a = (i / 8) * Math.PI * 2;
        m.position.set(Math.cos(a) * 3.1, 1.2 + (i % 3) * 0.85, Math.sin(a) * 3.1);
        m.rotation.x = Math.PI / 2;
        grp.add(m);
        blades.push({ mesh: m, baseAng: a, h: 1.2 + (i % 3) * 0.85 });
      }
      ctx.world.scene.add(grp);
      const cp0 = resolveCasterPos();
      ctx.flashLight(new THREE.Vector3(cp0.x, cp0.y + 2.2, cp0.z), 0x0891b2, 2.0, 0.28, 12);

      let t = 0;
      const totalDur = 3.2;
      let tickIdx = 0;
      const ticks = [0.22, 0.72, 1.25, 1.85];
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const cp = resolveCasterPos();
        grp.position.copy(cp);
        const fade = Math.max(0, 1 - Math.max(0, (t - (totalDur - 0.4)) / 0.4));
        bladeMat.uniforms.uOpacity.value = 0.5 * fade;
        shroudMat.uniforms.uOpacity.value = 0.24 * fade;
        beamMat.uniforms.uOpacity.value = 0.18 * fade;
        dome.rotation.y += dt * 7.8;
        innerDome.rotation.y -= dt * 5.2;
        seal.update(dt, fade * 0.45, Math.min(1, t / 0.2));

        blades.forEach((b) => {
          const a = b.baseAng + t * 8.4;
          b.mesh.position.set(Math.cos(a) * 3.25, b.h + Math.sin(t * 9 + b.baseAng) * 0.25, Math.sin(a) * 3.25);
          b.mesh.rotation.z = -a;
        });

        ctx.vaporizeEnemyProjectilesInRadius(own, new THREE.Vector3(cp.x, cp.y + 1.6, cp.z), 4.6, 0x22d3ee);

        while (tickIdx < ticks.length && t >= ticks[tickIdx]) {
          const isFirstTick = tickIdx === 0;
          tickIdx++;
          const burstC = new THREE.Vector3(cp.x, cp.y + 1.2, cp.z);
          if (isFirstTick) {
            ctx.blast(burstC, 0x0891b2, 0.38, 6.4, true);
            ctx.flashLight(burstC, 0x0891b2, 2.2, 0.22, 12);
            ctx.destroyPropsInRadius(burstC, 6.2, dir);
            sound.playHit(18, 'default');
          }
          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - cp.x, gt.pos.z - cp.z) < 7.6) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(18, 'default', '#67e8f9', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'wind_burst', 0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'disoriented', 5.0, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Seraphic Judgment': {
      // Six Fresnel golden angel wings unfurl behind caster + radiant sky-piercing energy pillar at target + heal + blind
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const wingGeo = addGeo(new THREE.ConeGeometry(0.48, 3.4, 6).rotateZ(Math.PI / 2));
      const wingMat = addMat(createFresnelPlasmaMaterial(0xffffff, 0xfde047, 0.94, 1.55));
      const wingsGrp = new THREE.Group();
      const wingYaw = Math.atan2(-dir.x, -dir.z);
      wingsGrp.rotation.y = wingYaw;
      for (let side = -1; side <= 1; side += 2) {
        for (let w = 0; w < 3; w++) {
          const wm = new THREE.Mesh(wingGeo, wingMat);
          wm.position.set(side * (1.2 + w * 0.48), 2.1 + w * 0.56, 0.45);
          wm.rotation.z = side * (0.25 + w * 0.28);
          wingsGrp.add(wm);
        }
      }
      const haloRingMat = addMat(
        new THREE.MeshBasicMaterial({
          map: bandTex(3),
          color: 0xfef08a,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const casterHalo = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(2.8, 2.8)), haloRingMat);
      casterHalo.position.set(0, 3.05, 0.35);
      wingsGrp.add(casterHalo);

      const skyY = 18;
      const beamMat = addMat(createEnergyBeamMaterial(0xffffff, 0xfacc15, 0.92));
      const beam = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(2.15, 2.75, skyY, 24, 1, true).translate(0, skyY * 0.5, 0)), beamMat);
      beam.position.set(tx, 0, tz);

      const shroudMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xfef08a,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const beamShroud = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(2.65, 3.2, skyY, 24, 1, true).translate(0, skyY * 0.5, 0)), shroudMat);
      beamShroud.position.set(tx, 0, tz);

      const coreMat = addMat(createEnergyBeamMaterial(0xffffff, 0xfef08a, 0.98));
      const coreBeam = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.85, 1.15, skyY, 16, 1, true).translate(0, skyY * 0.5, 0)), coreMat);
      coreBeam.position.set(tx, 0, tz);

      const seal = createGroundSeal(grp, addGeo, addMat, tx, tz, 6.2, 0xfde047, 0xffffff, 'Seraphic Judgment', 43);
      const apexFlare = createFlareSprite(grp, addMat, 0xfef08a, 8.2, 0.95);
      apexFlare.position.set(tx, 1.6, tz);

      grp.add(wingsGrp, beam, beamShroud, coreBeam);
      ctx.world.scene.add(grp);

      ctx.healLocalOffline(12, '#fef08a');
      ctx.blast(new THREE.Vector3(tx, 0.16, tz), 0xfef08a, 0.72, 9.2, true);
      ctx.burst(0xffffff, new THREE.Vector3(tx, 1.5, tz), 24, 11, 1.15);
      ctx.flashLight(new THREE.Vector3(tx, 3.2, tz), 0xfef08a, 10, 0.45, 26);
      ctx.flashScreen('#fef08a', 0.28);
      ctx.shakeCamera(0.35);
      sound.playHit(18, 'light');

      if (own === 1) {
        for (const gt of ctx.getActiveTargets()) {
          if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.2) {
            const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
            ctx.hurt(18, 'light', '#fef08a', castId, gt.id, popPos);
            ctx.applyOfflineStatus(gt.id, 'blind', 4.5, popPos);
            ctx.applyOfflineStatus(gt.id, 'sear', 6.0, popPos);
          }
        }
      }

      let t = 0;
      const totalDur = 1.65;
      ctx.addFx((dt) => {
        t += dt;
        const cp = resolveCasterPos();
        wingsGrp.position.copy(cp);
        const fade = Math.max(0, 1 - Math.max(0, (t - 0.95) / 0.7));
        wingMat.uniforms.uOpacity.value = 0.94 * fade;
        haloRingMat.opacity = 0.9 * fade;
        casterHalo.rotation.z += dt * 2.2;
        beamMat.uniforms.uOpacity.value = 0.92 * fade;
        coreMat.uniforms.uOpacity.value = 0.98 * fade;
        shroudMat.opacity = 0.72 * fade;
        apexFlare.material.opacity = 0.95 * fade;
        beamShroud.rotation.y += dt * 3.8;
        seal.update(dt, fade, Math.min(1, t / 0.16));
        beam.scale.set(0.85 + Math.sin(t * 28) * 0.15, 1, 0.85 + Math.sin(t * 28) * 0.15);
        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Eclipse Requiem': {
      // Dark Fresnel eclipse orb overhead while 4 glowing crescent slashes criss-cross the target zone (bleed + lifesteal)
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const orbPos = new THREE.Vector3(tx, 9.2, tz);
      const orbMat = addMat(createVoidSingularityMaterial(0x05020a, 0xa855f7, 0.98));
      const orb = new THREE.Mesh(addGeo(new THREE.SphereGeometry(2.05, 24, 18)), orbMat);
      orb.position.copy(orbPos);

      const shellMat = addMat(createFresnelPlasmaMaterial(0x1f042c, 0xa855f7, 0.92, 1.7));
      const orbShell = new THREE.Mesh(addGeo(new THREE.SphereGeometry(2.3, 24, 18)), shellMat);
      orbShell.position.copy(orbPos);

      const coronaMat = addMat(
        new THREE.MeshBasicMaterial({
          map: bandTex(4),
          color: 0xc084fc,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const coronaRing = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(6.8, 6.8)), coronaMat);
      coronaRing.position.copy(orbPos);

      const orbFlare = createFlareSprite(grp, addMat, 0xf43f5e, 6.2, 0.85);
      orbFlare.position.copy(orbPos);

      const seal = createGroundSeal(grp, addGeo, addMat, tx, tz, 6.0, 0xa855f7, 0xf43f5e, 'Eclipse Requiem', 44);

      const slashGeo = addGeo(createSculptedWindCrescentGeo(4.8, 0.72));
      const slashMat = addMat(createWindShearMaterial(0xfda4af, 0xf43f5e, 0));
      const slashes: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const sm = new THREE.Mesh(slashGeo, slashMat);
        sm.position.set(tx, 1.6, tz);
        sm.rotation.set(Math.PI * 0.28, (i / 4) * Math.PI, (i % 2 ? 1 : -1) * 0.65);
        grp.add(sm);
        slashes.push(sm);
      }

      grp.add(orb, orbShell, coronaRing);
      ctx.world.scene.add(grp);
      ctx.flashLight(orbPos, 0xa855f7, 7.2, 0.4, 22);

      let t = 0;
      const totalDur = 2.0;
      const slashTimes = [0.22, 0.5, 0.78, 1.08];
      let slashIdx = 0;
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - 1.45) / 0.55));
        coronaRing.lookAt(ctx.camera.position);
        coronaRing.rotateZ(t * 1.8);
        orbMat.uniforms.uOpacity.value = 0.98 * fade;
        shellMat.uniforms.uOpacity.value = 0.92 * fade;
        coronaMat.opacity = 0.92 * fade;
        orbFlare.material.opacity = 0.85 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.2));

        while (slashIdx < slashTimes.length && t >= slashTimes[slashIdx]) {
          const isFirstSlash = slashIdx === 0;
          slashIdx++;
          if (isFirstSlash) {
            ctx.blast(new THREE.Vector3(tx, 1.4, tz), 0xa855f7, 0.4, 5.5, false);
            ctx.burst(0xf43f5e, new THREE.Vector3(tx, 1.5, tz), 14, 9.5, 0.9);
            ctx.flashLight(new THREE.Vector3(tx, 2.0, tz), 0xf43f5e, 7.5, 0.25, 18);
            sound.playVoidSlash(slashIdx, 0, 1);
            ctx.shakeCamera(0.22);
          }

          if (own === 1) {
            let drained = false;
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.2) {
                drained = true;
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(6, 'default', '#a855f7', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'bleed', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'silenced', 4.0, popPos);
                }
              }
            }
            if (drained) ctx.healLocalOffline(3, '#c084fc');
          }
        }

        slashMat.uniforms.uOpacity.value = slashIdx > 0 ? Math.max(0, 0.92 * Math.sin(Math.min(1, t / 1.35) * Math.PI) * fade) : 0;

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Primordial Rift': {
      // 5-element multi-ring dimensional tear pulling nearby projectiles/foes with Fresnel event horizon then exploding
      const grp = new THREE.Group();
      const groundGrp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const center = new THREE.Vector3(tx, 2.3, tz);
      grp.position.copy(center);

      const palette = [0xfb923c, 0x38bdf8, 0xa3784a, 0x93e5ff, 0x7a4fd0];
      const rings: THREE.Mesh[] = [];
      const ringMats: THREE.MeshBasicMaterial[] = [];
      for (let i = 0; i < 5; i++) {
        const rm = addMat(
          new THREE.MeshBasicMaterial({
            map: getArcaneRibbonTex(),
            color: palette[i],
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ringMats.push(rm);
        const mesh = new THREE.Mesh(addGeo(new THREE.TorusGeometry(1.15 + i * 0.44, 0.075, 10, 32)), rm);
        mesh.rotation.set(i * 0.55, i * 0.72, 0);
        grp.add(mesh);
        rings.push(mesh);
      }

      const voidCoreMat = addMat(new THREE.MeshBasicMaterial({ color: 0x050208, transparent: true, opacity: 0.96 }));
      const voidCore = new THREE.Mesh(addGeo(new THREE.SphereGeometry(0.82, 20, 16)), voidCoreMat);
      const horizonMat = addMat(createVoidSingularityMaterial(0x090414, 0xec4899, 0.94));
      const horizonShell = new THREE.Mesh(addGeo(new THREE.SphereGeometry(1.06, 22, 16)), horizonMat);
      const coreFlare = createFlareSprite(grp, addMat, 0xec4899, 5.2, 0.88);
      grp.add(voidCore, horizonShell);

      const seal = createGroundSeal(groundGrp, addGeo, addMat, tx, tz, 6.8, 0xec4899, 0x38bdf8, 'Primordial Rift', 45);
      ctx.world.scene.add(grp, groundGrp);
      ctx.flashLight(center, 0xec4899, 7.0, 0.4, 22);

      let t = 0;
      const boomAt = 1.15;
      const totalDur = 1.95;
      let boomed = false;

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - boomAt) / (totalDur - boomAt)));
        rings.forEach((r, idx) => {
          r.rotation.x += dt * (2.6 + idx * 0.6);
          r.rotation.y += dt * (idx % 2 ? -3.2 : 3.2);
          ringMats[idx].opacity = 0.9 * fade;
        });
        voidCoreMat.opacity = 0.96 * fade;
        horizonMat.uniforms.uOpacity.value = 0.94 * fade;
        coreFlare.material.opacity = 0.88 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.25));

        if (t < boomAt) {
          ctx.pullEnemyProjectilesToward(own, center, 10.5, 1.3, 28, dt, 0xec4899);
          grp.scale.setScalar(0.5 + (t / boomAt) * 0.85);
        } else if (!boomed) {
          boomed = true;
          ctx.blast(new THREE.Vector3(tx, 0.2, tz), 0xec4899, 0.75, 11.5, true);
          ctx.blast(center, 0x38bdf8, 0.62, 9.0, false);
          ctx.burst(0xec4899, center, 28, 13, 1.2);
          ctx.flashLight(center, 0xec4899, 10.5, 0.45, 26);
          ctx.destroyPropsInRadius(new THREE.Vector3(tx, 0.5, tz), 7.0, dir);
          sound.playHit(58, 'default');
          ctx.shakeCamera(0.45);
          ctx.flashScreen('#ec4899', 0.24);

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 7.8) {
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(58, 'default', '#ec4899', castId, gt.id, popPos);
                ctx.applyOfflineStatus(gt.id, 'burn', 5.0, popPos);
                ctx.applyOfflineStatus(gt.id, 'bleed', 5.0, popPos);
                ctx.applyOfflineStatus(gt.id, 'disrupted', 4.0, popPos);
              }
            }
          }
        } else {
          grp.scale.setScalar(1.35 + (1 - fade) * 1.45);
        }

        if (t >= totalDur) {
          ctx.world.scene.remove(groundGrp);
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Astral Convergence': {
      // 5 orbiting Fresnel astral crystals fire sequential elemental beams onto target + speed surge
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const palette = [0xfef08a, 0xfb923c, 0x93e5ff, 0x38bdf8, 0xc49a6c];
      const sigils: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; flare: THREE.Sprite; col: number; ang: number }[] = [];
      const sigGeo = addGeo(createSculptedCrystalSpireGeo(0.45, 1.05).translate(0, -0.45, 0));

      for (let i = 0; i < 5; i++) {
        const sm = addMat(createIceCrystalMaterial(palette[i], 0xffffff, 0.96));
        const mesh = new THREE.Mesh(sigGeo, sm);
        const flare = createFlareSprite(grp, addMat, palette[i], 2.2, 0.88);
        grp.add(mesh);
        sigils.push({ mesh, mat: sm, flare, col: palette[i], ang: (i / 5) * Math.PI * 2 });
      }
      const mandalaMat = addMat(
        new THREE.MeshBasicMaterial({
          map: outerTex(40),
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const mandala = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2)), mandalaMat);
      grp.add(mandala);

      const seal = createGroundSeal(grp, addGeo, addMat, tx, tz, 5.8, 0x38bdf8, 0xfef08a, 'Astral Convergence', 40);
      ctx.world.scene.add(grp);

      if (own === 1) {
        ctx.boostPlayerDash(dir, 22, 0.35);
        ctx.healLocalOffline(8, '#38bdf8');
      }

      let t = 0;
      const fireTimes = [0.16, 0.36, 0.56, 0.76, 0.96];
      let fireIdx = 0;
      const totalDur = 1.65;
      const hitFxSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const cp = resolveCasterPos();
        const fade = Math.max(0, 1 - Math.max(0, (t - 1.15) / 0.5));
        mandala.position.set(cp.x, cp.y + 3.4, cp.z);
        mandala.rotation.y += dt * 2.4;
        mandalaMat.opacity = 0.72 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.2));

        sigils.forEach((s, i) => {
          const a = s.ang + t * 3.4;
          s.mesh.position.set(cp.x + Math.cos(a) * 2.25, cp.y + 3.45 + Math.sin(t * 5 + i) * 0.25, cp.z + Math.sin(a) * 2.25);
          s.mesh.rotation.y += dt * 4.8;
          s.flare.position.copy(s.mesh.position);
          s.mat.uniforms.uOpacity.value = 0.96 * fade;
          s.flare.material.opacity = 0.88 * fade;
        });

        while (fireIdx < fireTimes.length && t >= fireTimes[fireIdx]) {
          const idx = fireIdx++;
          const sigPos = sigils[idx].mesh.position.clone();
          const col = sigils[idx].col;
          const endPos = new THREE.Vector3(tx + (rnd() - 0.5) * 1.4, 0.4, tz + (rnd() - 0.5) * 1.4);
          ctx.spawnLightningArc(() => sigPos, () => endPos, 0.14, 0.36, col, 0xffffff);
          if (idx === 0) {
            ctx.blast(new THREE.Vector3(endPos.x, 0.14, endPos.z), col, 0.42, 4.5, true);
            ctx.burst(col, endPos, 10, 8, 0.75);
            ctx.flashLight(endPos, col, 6.2, 0.25, 18);
            sound.playHit(18, 'light');
          }

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.4) {
                const firstTgt = !hitFxSet.has(gt.id);
                if (firstTgt) hitFxSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(5, 'light', '#38bdf8', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'magnetized', 6.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'sear', 5.5, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Crimson Hellfire Meteor': {
      // Opens a crimson sky portal at 17m and drops ONE colossal magma-fissured meteor with reentry plasma & huge shockwave
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const startPos = new THREE.Vector3(tx + 3.5, 17.5, tz - 3.5);
      const landPos = new THREE.Vector3(tx, 0.4, tz);

      const portalMat = addMat(
        new THREE.MeshBasicMaterial({
          map: outerTex(39),
          color: 0xdc2626,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const portal = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(11.5, 11.5).rotateX(-Math.PI / 2)), portalMat);
      portal.position.copy(startPos);

      const portalRimMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xfde047,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const portalRim = new THREE.Mesh(addGeo(new THREE.TorusGeometry(4.4, 0.14, 10, 44).rotateX(Math.PI / 2)), portalRimMat);
      portalRim.position.copy(startPos);

      const meteorMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0x3b130a,
          emissive: 0xdc2626,
          emissiveIntensity: 0.68,
          roughness: 0.78,
        })
      );
      const meteor = new THREE.Mesh(ctx.stoneGeo, meteorMat);
      meteor.scale.setScalar(3.6);
      meteor.position.copy(startPos);

      const flameWrapMat = addMat(createFirePlasmaMaterial(0xfef08a, 0xdc2626, 0.92));
      const flameWrap = new THREE.Mesh(ctx.fireGeo, flameWrapMat);
      flameWrap.scale.setScalar(0.84);
      meteor.add(flameWrap);

      const reentryMat = addMat(createEnergyBeamMaterial(0xfef08a, 0xdc2626, 0.78));
      const reentryCone = new THREE.Mesh(addGeo(new THREE.ConeGeometry(1.15, 2.8, 18, 1, true)), reentryMat);
      reentryCone.rotation.x = Math.PI;
      meteor.add(reentryCone);

      const meteorFlare = createFlareSprite(grp, addMat, 0xff4500, 9.2, 0.92);
      meteorFlare.position.copy(startPos);

      const seal = createGroundSeal(grp, addGeo, addMat, tx, tz, 7.6, 0xdc2626, 0xfbbf24, 'Crimson Hellfire Meteor', 39);

      grp.add(portal, portalRim, meteor);
      ctx.world.scene.add(grp);
      ctx.blast(new THREE.Vector3(tx, 0.12, tz), 0xdc2626, 0.7, 7.2, true);
      ctx.flashLight(startPos, 0xdc2626, 8.0, 0.45, 24);

      let t = 0;
      const dropTime = 0.72;
      const totalDur = 1.65;
      let impacted = false;

      ctx.addFx((dt) => {
        t += dt;
        const p = Math.min(1, t / dropTime);
        const fade = Math.max(0, 1 - Math.max(0, (t - dropTime) / (totalDur - dropTime)));
        portal.rotation.y += dt * 3.5;
        portalRim.rotation.z -= dt * 4.5;
        portalMat.opacity = 0.94 * fade;
        portalRimMat.opacity = 0.85 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.22));

        if (!impacted) {
          meteor.position.lerpVectors(startPos, landPos, p * p);
          meteorFlare.position.copy(meteor.position);
          meteor.rotation.x += dt * 4.5;
          meteor.rotation.y += dt * 3.8;
          if (rnd() < 0.75) {
            ctx.spark(0xf97316, meteor.position.clone(), new THREE.Vector3((rnd() - 0.5) * 3.5, 4.5, (rnd() - 0.5) * 3.5), 0.55, 1.05);
          }
          if (t >= dropTime) {
            impacted = true;
            meteor.visible = false;
            meteorFlare.visible = false;
            const hitCenter = new THREE.Vector3(tx, 0.2, tz);
            ctx.blast(hitCenter, 0xdc2626, 0.78, 12.5, true);
            ctx.blast(new THREE.Vector3(tx, 0.35, tz), 0xfde047, 0.6, 8.8, true);
            ctx.spawnElementalGroundScar?.('fire', tx, tz, 3.6);
            ctx.burst(0xff4500, hitCenter, 34, 15, 1.35);
            ctx.flashLight(hitCenter, 0xff3b00, 12.0, 0.55, 30);
            ctx.destroyPropsInRadius(hitCenter, 7.2, dir);
            ctx.shakeCamera(0.55);
            ctx.flashScreen('#dc2626', 0.32);
            sound.playHit(66, 'fire');

            if (own === 1) {
              for (const gt of ctx.getActiveTargets()) {
                if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 7.8) {
                  const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                  ctx.hurt(66, 'fire', '#dc2626', castId, gt.id, popPos);
                  ctx.applyOfflineStatus(gt.id, 'burn', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'weighted', 5.5, popPos);
                }
              }
            } else if (!ctx.sameSide(own, 1) && !ctx.isMpDead()) {
              const pp = ctx.getLocalPlayerPos();
              if (Math.hypot(pp.x - tx, pp.z - tz) < 7.5) {
                ctx.launchLocalPlayer(13.5);
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Frozen Void Prison': {
      // Faceted void-crystal spires cage around target + Fresnel frost sheen + rune ring + bind freeze + shatter explosion
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 5.4, 0x6366f1, 0xa5b4fc, 'Frozen Void Prison', 41);

      const iceMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getCrystalFacetTex(),
          color: 0x6366f1,
          emissive: 0x312e81,
          emissiveIntensity: 0.38,
          roughness: 0.36,
          metalness: 0.08,
          transparent: true,
          opacity: 0.9,
        })
      );
      const sheenMat = addMat(createIceCrystalMaterial(0x6366f1, 0xe0e7ff, 0.86));
      const spireGeo = addGeo(createSculptedCrystalSpireGeo(0.72, 4.8));
      const spires: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sm = new THREE.Mesh(spireGeo, iceMat);
        const sh = new THREE.Mesh(spireGeo, sheenMat);
        sh.scale.setScalar(1.06);
        sm.add(sh);
        sm.position.set(Math.cos(a) * 2.55, -1.8, Math.sin(a) * 2.55);
        sm.rotation.z = Math.cos(a) * 0.44;
        sm.rotation.x = -Math.sin(a) * 0.44;
        grp.add(sm);
        spires.push(sm);
      }

      const chainRingMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xa5b4fc,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const chainRing = new THREE.Mesh(addGeo(new THREE.TorusGeometry(2.3, 0.1, 10, 32).rotateX(Math.PI / 2)), chainRingMat);
      chainRing.position.y = 1.7;

      const runeBandMat = addMat(
        new THREE.MeshBasicMaterial({
          map: bandTex(5),
          color: 0x818cf8,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const runeBand = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(5.8, 5.8).rotateX(-Math.PI / 2)), runeBandMat);
      runeBand.position.y = 1.72;

      grp.add(chainRing, runeBand);
      ctx.world.scene.add(grp);
      ctx.flashLight(new THREE.Vector3(tx, 2.0, tz), 0x818cf8, 6.5, 0.35, 18);

      const statusSet = new Set<string>();
      if (own === 1) {
        let hitAny = false;
        for (const gt of ctx.getActiveTargets()) {
          if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 5.5) {
            hitAny = true;
            statusSet.add(gt.id);
            const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
            ctx.hurt(24, 'ice', '#6366f1', castId, gt.id, popPos, false);
            ctx.applyOfflineStatus(gt.id, 'chill', 5.0, popPos);
            ctx.applyOfflineStatus(gt.id, 'frostbitten', 5.5, popPos);
            ctx.popLabel(0, '#a5b4fc', 'FROZEN!', popPos);
          }
        }
        if (hitAny) ctx.bindOfflineTargets(2.6);
      }

      let t = 0;
      const shatterAt = 1.15;
      const totalDur = 1.75;
      let shattered = false;

      ctx.addFx((dt) => {
        t += dt;
        const grow = Math.min(1, t / 0.25);
        const fade = Math.max(0, 1 - Math.max(0, (t - shatterAt) / (totalDur - shatterAt)));
        iceMat.opacity = 0.92 * fade;
        sheenMat.uniforms.uOpacity.value = 0.86 * fade;
        chainRingMat.opacity = 0.92 * fade;
        runeBandMat.opacity = 0.85 * fade;
        chainRing.rotation.z += dt * 3.5;
        runeBand.rotation.y -= dt * 2.5;
        seal.update(dt, fade, grow);

        spires.forEach((s) => {
          s.position.y = -1.8 + grow * 1.95;
        });

        if (!shattered && t >= shatterAt) {
          shattered = true;
          ctx.blast(new THREE.Vector3(tx, 1.5, tz), 0x818cf8, 0.55, 7.6, false);
          ctx.spawnCrystalShatter?.(tx, 1.5, tz, 0x818cf8);
          ctx.spawnElementalGroundScar?.('ice', tx, tz, 3.0);
          ctx.burst(0xbae6fd, new THREE.Vector3(tx, 1.6, tz), 26, 12, 1.0);
          ctx.flashLight(new THREE.Vector3(tx, 2.0, tz), 0xa5b4fc, 8.8, 0.35, 22);
          sound.playHit(48, 'ice');
          ctx.shakeCamera(0.32);

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.0) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(38, 'ice', '#818cf8', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'chill', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'frostbitten', 5.5, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Thunderstorm Monolith': {
      // Drops a cracked obsidian electrified pillar with Fresnel storm orb & rotating coils firing chain lightning
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 6.2, 0xfacc15, 0x6366f1, 'Thunderstorm Monolith', 41);

      const monoMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0x1e1b4b,
          emissive: 0xfacc15,
          emissiveIntensity: 0.72,
          roughness: 0.38,
          transparent: true,
          opacity: 0.96,
        })
      );
      const monolith = new THREE.Mesh(addGeo(createSculptedCrystalSpireGeo(0.95, 6.2)), monoMat);
      const plinth = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.65, 6).translate(0, 0.32, 0)), monoMat);

      const stormOrbMat = addMat(createVoidSingularityMaterial(0x1e1b4b, 0xfacc15, 0.96));
      const stormOrb = new THREE.Mesh(addGeo(new THREE.SphereGeometry(0.82, 20, 14)), stormOrbMat);
      stormOrb.position.y = 6.5;

      const coilMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xfacc15,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const coil = new THREE.Mesh(addGeo(new THREE.TorusGeometry(1.22, 0.09, 10, 28).rotateX(Math.PI / 2)), coilMat);
      coil.position.y = 5.4;
      const coil2 = new THREE.Mesh(addGeo(new THREE.TorusGeometry(1.55, 0.07, 8, 28).rotateX(Math.PI / 2)), coilMat);
      coil2.position.y = 3.8;
      const topFlare = createFlareSprite(grp, addMat, 0xfde047, 4.4, 0.9);
      topFlare.position.y = 6.5;

      grp.add(monolith, plinth, stormOrb, coil, coil2);
      ctx.world.scene.add(grp);
      ctx.blast(new THREE.Vector3(tx, 0.15, tz), 0xfacc15, 0.52, 6.0, true);
      ctx.spawnElementalGroundScar?.('lightning', tx, tz, 2.8);
      ctx.flashLight(new THREE.Vector3(tx, 5.5, tz), 0xfacc15, 8.0, 0.4, 22);
      sound.playHit(28, 'lightning');

      let t = 0;
      const totalDur = 3.2;
      const zapTimes = [0.22, 0.78, 1.38, 1.98];
      let zapIdx = 0;
      const monoTop = new THREE.Vector3(tx, 6.4, tz);
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - 2.65) / 0.55));
        monoMat.opacity = 0.96 * fade;
        coilMat.opacity = 0.92 * fade;
        stormOrbMat.uniforms.uOpacity.value = 0.94 * fade;
        topFlare.material.opacity = 0.9 * fade;
        coil.rotation.z += dt * 6;
        coil2.rotation.z -= dt * 4.5;
        monolith.scale.y = Math.min(1, t / 0.16);
        seal.update(dt, fade, Math.min(1, t / 0.2));

        while (zapIdx < zapTimes.length && t >= zapTimes[zapIdx]) {
          const isFirstZap = zapIdx === 0;
          zapIdx++;
          if (isFirstZap) ctx.flashLight(monoTop, 0xfde047, 8.5, 0.25, 22);
          const targets = own === 1 ? ctx.getActiveTargets().filter((gt) => Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 11.5) : [];
          if (targets.length > 0) {
            for (const gt of targets) {
              const firstTgt = !statusSet.has(gt.id);
              if (firstTgt) statusSet.add(gt.id);
              const pPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
              ctx.spawnLightningArc(() => monoTop, () => pPos, 0.1, 0.36, 0xfacc15, 0xffffff);
              if (firstTgt) ctx.burst(0xfde047, pPos, 10, 8, 0.8);
              ctx.hurt(18, 'lightning', '#facc15', castId, gt.id, pPos, !firstTgt);
              if (firstTgt) {
                ctx.applyOfflineStatus(gt.id, 'shock', 0.65, pPos);
                ctx.applyOfflineStatus(gt.id, 'staticCharge', 7.0, pPos);
              }
            }
          } else {
            const ang = rnd() * Math.PI * 2;
            const gPt = new THREE.Vector3(tx + Math.cos(ang) * 4.5, 0.18, tz + Math.sin(ang) * 4.5);
            ctx.spawnLightningArc(() => monoTop, () => gPt, 0.1, 0.36, 0xfacc15, 0xffffff);
            if (isFirstZap) {
              ctx.blast(gPt, 0xfacc15, 0.3, 2.8, true);
              ctx.spawnElementalGroundScar?.('lightning', gPt.x, gPt.z, 2.0);
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Solar Cataclysm': {
      // Sweeping wide Fresnel solar coronal wave advancing forward, burning & blinding targets and slicing props
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const cp = resolveCasterPos();
      const horizDir = new THREE.Vector3(dir.x, 0, dir.z);
      if (horizDir.lengthSq() < 0.001) horizDir.set(0, 0, -1);
      else horizDir.normalize();

      const waveMat = addMat(createEnergyBeamMaterial(0xfef08a, 0xf97316, 0.92));
      const waveWall = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(3.6, 2.3, 4.6, 20, 1, true, -0.85, 1.7)), waveMat);
      waveWall.position.y = 2.0;

      const crestMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xfde047,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const crest = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(3.95, 2.6, 4.9, 20, 1, true, -0.9, 1.8)), crestMat);
      crest.position.y = 2.1;

      const coronaMat = addMat(createFirePlasmaMaterial(0xffffff, 0xf97316, 0.96));
      const corona = new THREE.Mesh(addGeo(new THREE.SphereGeometry(1.25, 20, 16)), coronaMat);
      corona.position.y = 2.2;

      const waveFlare = createFlareSprite(grp, addMat, 0xfde047, 7.0, 0.92);
      waveFlare.position.y = 2.2;

      const wakeRingMat = addMat(createShockRingMaterial(0xf97316, 0.82));
      const wakeRing = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(7.2, 7.2).rotateX(-Math.PI / 2)), wakeRingMat);
      wakeRing.position.y = 0.1;

      grp.add(waveWall, crest, corona, wakeRing);
      grp.position.set(cp.x + horizDir.x * 2.2, 0, cp.z + horizDir.z * 2.2);
      grp.lookAt(grp.position.clone().add(horizDir));
      ctx.world.scene.add(grp);
      ctx.flashLight(grp.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xfbbf24, 8.5, 0.4, 22);

      let t = 0;
      const totalDur = 1.45;
      const hitSet = new Set<string>();
      ctx.shakeCamera(0.32);

      ctx.addFx((dt) => {
        t += dt;
        grp.position.addScaledVector(horizDir, 22 * dt);
        const fade = Math.max(0, 1 - Math.max(0, (t - 0.95) / 0.5));
        waveMat.uniforms.uOpacity.value = 0.92 * fade;
        coronaMat.uniforms.uOpacity.value = 0.96 * fade;
        crestMat.opacity = 0.78 * fade;
        wakeRingMat.uniforms.uOpacity.value = 0.82 * fade;
        waveFlare.material.opacity = 0.92 * fade;
        wakeRing.rotation.y += dt * 3.8;
        ctx.destroyPropsInRadius(grp.position, 4.2, horizDir);

        if (own === 1) {
          for (const gt of ctx.getActiveTargets()) {
            if (!hitSet.has(gt.id) && Math.hypot(gt.pos.x - grp.position.x, gt.pos.z - grp.position.z) < 4.5) {
              hitSet.add(gt.id);
              const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
              ctx.hurt(56, 'fire', '#fbbf24', castId, gt.id, popPos);
              ctx.applyOfflineStatus(gt.id, 'burn', 5.0, popPos);
              ctx.applyOfflineStatus(gt.id, 'blind', 4.0, popPos);
              ctx.applyOfflineStatus(gt.id, 'sear', 6.0, popPos);
              ctx.flashLight(popPos, 0xfde047, 7.5, 0.25, 18);
              sound.playHit(56, 'fire');
            }
          }
        }

        if (rnd() < 0.75) {
          ctx.spark(0xfde047, grp.position.clone().add(new THREE.Vector3((rnd() - 0.5) * 3, 1.2 + rnd() * 2, (rnd() - 0.5) * 3)), horizDir.clone().multiplyScalar(4), 0.45, 0.82);
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Maelstrom Calamity': {
      // Dual counter-twisting steam + earth cyclone tossing cracked boulders, blinding foes, and applying Wet
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 6.2, 0x14b8a6, 0x99f6e4, 'Maelstrom Calamity', 42);

      const funnelMat = addMat(createWindShearMaterial(0x99f6e4, 0x0d9488, 0.82));
      const funnel = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(4.6, 1.2, 9.2, 24, 1, true).translate(0, 4.6, 0)), funnelMat);
      const innerFunnelMat = addMat(createEnergyBeamMaterial(0x99f6e4, 0x0d9488, 0.78));
      const innerFunnel = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(2.8, 0.75, 8.8, 20, 1, true).translate(0, 4.4, 0)), innerFunnelMat);
      grp.add(funnel, innerFunnel);

      const rockMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0x8b6f4e,
          emissive: 0x0d9488,
          emissiveIntensity: 0.35,
          roughness: 0.85,
          transparent: true,
          opacity: 1,
        })
      );
      const rocks: { mesh: THREE.Mesh; ang: number; h: number; r: number }[] = [];
      for (let i = 0; i < 9; i++) {
        const rm = new THREE.Mesh(ctx.stoneGeo, rockMat);
        rm.scale.setScalar(0.88 + (i % 3) * 0.3);
        grp.add(rm);
        rocks.push({ mesh: rm, ang: (i / 9) * Math.PI * 2, h: 1.0 + (i / 9) * 6.5, r: 1.5 + (i / 9) * 2.5 });
      }
      ctx.world.scene.add(grp);
      ctx.flashLight(new THREE.Vector3(tx, 3.0, tz), 0x14b8a6, 6.8, 0.38, 20);

      let t = 0;
      const totalDur = 2.65;
      const tickTimes = [0.22, 0.95, 1.75];
      let tickIdx = 0;
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - 2.1) / 0.55));
        funnel.rotation.y += dt * 7.8;
        innerFunnel.rotation.y -= dt * 6.2;
        funnelMat.uniforms.uOpacity.value = 0.82 * fade;
        innerFunnelMat.uniforms.uOpacity.value = 0.78 * fade;
        rockMat.opacity = fade;
        seal.update(dt, fade, Math.min(1, t / 0.25));

        rocks.forEach((rk) => {
          const a = rk.ang + t * 5.8;
          rk.mesh.position.set(Math.cos(a) * rk.r, rk.h, Math.sin(a) * rk.r);
          rk.mesh.rotation.x += dt * 4.5;
        });

        while (tickIdx < tickTimes.length && t >= tickTimes[tickIdx]) {
          const isFirstTick = tickIdx === 0;
          tickIdx++;
          if (isFirstTick) {
            ctx.blast(new THREE.Vector3(tx, 0.16, tz), 0x14b8a6, 0.55, 7.2, true);
            ctx.flashLight(new THREE.Vector3(tx, 2.2, tz), 0x2dd4bf, 7.0, 0.25, 20);
            sound.playHit(20, 'water');
          }
          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.8) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(18, 'water', '#14b8a6', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'wet', 8.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'blind', 3.5, popPos);
                  ctx.applyOfflineStatus(gt.id, 'bogged', 5.5, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Abyssal Gatekeeper': {
      // Giant horned rune-scarred obsidian titan rises behind target with Fresnel shoulder aura & slams twin fists down
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 6.4, 0x9333ea, 0xc084fc, 'Abyssal Gatekeeper', 44);

      const titanGrp = new THREE.Group();
      const titanMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0x1e0938,
          emissive: 0x7e22ce,
          emissiveIntensity: 0.44,
          roughness: 0.6,
          transparent: true,
          opacity: 0.96,
        })
      );
      const chest = new THREE.Mesh(addGeo(new THREE.BoxGeometry(3.5, 3.6, 2.05)), titanMat);
      chest.position.set(0, 2.2, -1.8);
      const head = new THREE.Mesh(addGeo(new THREE.SphereGeometry(0.95, 16, 12)), titanMat);
      head.position.set(0, 4.6, -1.7);
      const eyeMat = addMat(new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.95 }));
      const eyeGeo = addGeo(new THREE.SphereGeometry(0.14, 8, 6));
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.3, 4.7, -0.82);
      const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
      eyeR.position.set(0.3, 4.7, -0.82);

      const hornGeo = addGeo(createSculptedCrystalSpireGeo(0.32, 1.75));
      const hornL = new THREE.Mesh(hornGeo, titanMat);
      hornL.position.set(-0.78, 5.1, -1.7);
      hornL.rotation.z = 0.45;
      const hornR = new THREE.Mesh(hornGeo, titanMat);
      hornR.position.set(0.78, 5.1, -1.7);
      hornR.rotation.z = -0.45;

      const auraMat = addMat(createVoidSingularityMaterial(0x1e0938, 0xa855f7, 0.88));
      const chestAura = new THREE.Mesh(addGeo(new THREE.SphereGeometry(2.35, 20, 14)), auraMat);
      chestAura.position.set(0, 2.8, -1.75);

      const backHaloMat = addMat(
        new THREE.MeshBasicMaterial({
          map: outerTex(44),
          color: 0xa855f7,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const backHalo = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(6.8, 6.8)), backHaloMat);
      backHalo.position.set(0, 3.6, -2.95);

      const fistGeo = addGeo(new THREE.BoxGeometry(1.5, 1.5, 1.5));
      const fistL = new THREE.Mesh(fistGeo, titanMat);
      const fistR = new THREE.Mesh(fistGeo, titanMat);
      fistL.position.set(-1.9, 5.5, 0.2);
      fistR.position.set(1.9, 5.5, 0.2);
      const flareL = createFlareSprite(titanGrp, addMat, 0xc084fc, 3.2, 0.85);
      const flareR = createFlareSprite(titanGrp, addMat, 0xc084fc, 3.2, 0.85);

      titanGrp.add(chest, head, eyeL, eyeR, hornL, hornR, chestAura, backHalo, fistL, fistR);
      grp.add(titanGrp);
      ctx.world.scene.add(grp);
      ctx.flashLight(new THREE.Vector3(tx, 3.2, tz), 0x9333ea, 7.5, 0.42, 22);

      let t = 0;
      const slamAt = 0.54;
      const totalDur = 1.8;
      let slammed = false;

      ctx.addFx((dt) => {
        t += dt;
        const rise = Math.min(1, t / 0.35);
        const fade = Math.max(0, 1 - Math.max(0, (t - 1.2) / 0.6));
        titanMat.opacity = 0.96 * fade;
        eyeMat.opacity = 0.95 * fade;
        auraMat.uniforms.uOpacity.value = 0.85 * fade;
        backHaloMat.opacity = 0.85 * fade;
        flareL.material.opacity = 0.85 * fade;
        flareR.material.opacity = 0.85 * fade;
        backHalo.rotation.z += dt * 1.4;
        titanGrp.position.y = -3.5 + rise * 3.5;
        seal.update(dt, fade, rise);

        const smashK = t < slamAt ? 0 : Math.min(1, (t - slamAt) / 0.16);
        fistL.position.y = 5.5 - smashK * 4.75;
        fistR.position.y = 5.5 - smashK * 4.75;
        flareL.position.copy(fistL.position);
        flareR.position.copy(fistR.position);

        if (!slammed && t >= slamAt + 0.14) {
          slammed = true;
          const pos = new THREE.Vector3(tx, 0.16, tz);
          ctx.blast(pos, 0x9333ea, 0.7, 9.2, true);
          ctx.spawnElementalGroundScar?.('rock', tx, tz, 3.4);
          ctx.burst(0xc084fc, pos, 28, 12, 1.15);
          ctx.flashLight(pos, 0xa855f7, 10.5, 0.42, 24);
          sound.playHit(58, 'rock');
          ctx.shakeCamera(0.45);
          if (own === 1) {
            let bound = false;
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.2) {
                bound = true;
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(58, 'rock', '#9333ea', castId, gt.id, popPos);
                ctx.applyOfflineStatus(gt.id, 'brittle', 5.0, popPos);
                ctx.applyOfflineStatus(gt.id, 'silenced', 4.0, popPos);
                ctx.popLabel(0, '#c084fc', 'OBLITERATED!', popPos);
              }
            }
            if (bound) ctx.bindOfflineTargets(2.8);
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Chrono Collapse': {
      // Giant floating golden-violet clockwork mandala overhead, slows time, binds target, then detonates Fresnel shatter dome
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      ctx.addTimeZone(tx, tz, 7.6, own, 5.2);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 7.6, 0xc084fc, 0xfde047, 'Chrono Collapse', 45);

      const clockGrp = new THREE.Group();
      clockGrp.position.y = 6.2;

      const dialMat = addMat(
        new THREE.MeshBasicMaterial({
          map: outerTex(45),
          color: 0xfde047,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const dial = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(9.6, 9.6).rotateX(-Math.PI / 2)), dialMat);

      const goldMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xfde047,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const vioMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xc084fc,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );

      const gearOuter = new THREE.Mesh(addGeo(new THREE.TorusGeometry(4.5, 0.11, 10, 44).rotateX(Math.PI / 2)), goldMat);
      const gearInner = new THREE.Mesh(addGeo(new THREE.TorusGeometry(2.9, 0.09, 10, 36).rotateX(Math.PI / 2)), vioMat);
      const handLong = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.18, 0.08, 4.0).translate(0, 0, 2.0)), goldMat);
      const handShort = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.24, 0.08, 2.4).translate(0, 0, 1.2)), vioMat);
      const hubFlare = createFlareSprite(clockGrp, addMat, 0xfde047, 5.2, 0.85);

      const domeMat = addMat(createHexShieldMaterial(0xa855f7, 0xfef08a, 0));
      const dome = new THREE.Mesh(addGeo(new THREE.SphereGeometry(7.6, 24, 16)), domeMat);
      dome.position.y = 0.2;
      dome.visible = false;

      clockGrp.add(dial, gearOuter, gearInner, handLong, handShort);
      grp.add(clockGrp, dome);
      ctx.world.scene.add(grp);
      ctx.blast(new THREE.Vector3(tx, 0.16, tz), 0xc084fc, 0.65, 8.0, true);
      ctx.flashLight(new THREE.Vector3(tx, 6.2, tz), 0xc084fc, 7.2, 0.45, 24);

      if (own === 1) {
        ctx.bindOfflineTargets(2.2);
      }

      let t = 0;
      const popAt = 1.35;
      const totalDur = 2.2;
      let popped = false;

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - popAt) / (totalDur - popAt)));
        dial.rotation.y += dt * 0.9;
        gearOuter.rotation.z += dt * 1.4;
        gearInner.rotation.z -= dt * 2.2;
        handLong.rotation.y += dt * 2.6;
        handShort.rotation.y -= dt * 0.85;
        dialMat.opacity = 0.85 * fade;
        goldMat.opacity = 0.92 * fade;
        vioMat.opacity = 0.88 * fade;
        hubFlare.material.opacity = 0.85 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.22));

        if (!popped && t >= popAt) {
          popped = true;
          dome.visible = true;
          ctx.blast(new THREE.Vector3(tx, 0.2, tz), 0xfde047, 0.72, 10.2, true);
          ctx.burst(0xc084fc, new THREE.Vector3(tx, 2.2, tz), 28, 12, 1.15);
          ctx.flashLight(new THREE.Vector3(tx, 2.4, tz), 0xfde047, 10.5, 0.42, 26);
          sound.playHit(54, 'light');
          ctx.shakeCamera(0.38);
          ctx.flashScreen('#c084fc', 0.24);

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 7.5) {
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(54, 'light', '#c084fc', castId, gt.id, popPos);
                ctx.popLabel(0, '#fde047', 'CHRONO SHATTER!', popPos);
                ctx.applyOfflineStatus(gt.id, 'temporalSlow', 5.5, popPos);
              }
            }
          }
        }
        if (popped) {
          const pK = (t - popAt) / (totalDur - popAt);
          dome.scale.setScalar(0.35 + pK * 0.78);
          domeMat.uniforms.uOpacity.value = 0.9 * (1 - pK);
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Magma Colossus': {
      // Erupting lava fissures as a molten obsidian golem with glowing Fresnel core rises & delivers twin slams
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 6.8, 0xf97316, 0xfde047, 'Magma Colossus', 39);

      const golemMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0x3b180c,
          emissive: 0xf97316,
          emissiveIntensity: 0.56,
          roughness: 0.76,
          transparent: true,
          opacity: 0.96,
        })
      );

      const torso = new THREE.Mesh(addGeo(createSculptedBoulderGeo(2.05, 9)), golemMat);
      torso.position.set(0, 2.5, -1.6);
      const chestCoreMat = addMat(createFirePlasmaMaterial(0xfef08a, 0xf97316, 0.96));
      const chestCore = new THREE.Mesh(addGeo(new THREE.SphereGeometry(1.05, 18, 14)), chestCoreMat);
      chestCore.position.set(0, 2.55, -0.45);

      const fistGeo = addGeo(createSculptedBoulderGeo(1.25, 17));
      const fistL = new THREE.Mesh(fistGeo, golemMat);
      const fistR = new THREE.Mesh(fistGeo, golemMat);
      fistL.position.set(-2.1, 4.2, 0.2);
      fistR.position.set(2.1, 4.2, 0.2);
      const flareL = createFlareSprite(grp, addMat, 0xf97316, 3.6, 0.88);
      const flareR = createFlareSprite(grp, addMat, 0xf97316, 3.6, 0.88);

      grp.add(torso, chestCore, fistL, fistR);
      ctx.world.scene.add(grp);
      ctx.flashLight(new THREE.Vector3(tx, 2.6, tz), 0xf97316, 7.5, 0.4, 22);

      let t = 0;
      const slamTimes = [0.42, 0.98];
      let slamIdx = 0;
      const totalDur = 1.7;
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - 1.18) / 0.52));
        golemMat.opacity = 0.96 * fade;
        chestCoreMat.uniforms.uOpacity.value = 0.95 * fade;
        flareL.material.opacity = 0.88 * fade;
        flareR.material.opacity = 0.88 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.2));

        const fL = Math.abs(Math.sin(t * 7.5));
        const fR = Math.abs(Math.cos(t * 7.5));
        fistL.position.y = 0.75 + fL * 3.6;
        fistR.position.y = 0.75 + fR * 3.6;
        flareL.position.copy(fistL.position);
        flareR.position.copy(fistR.position);

        while (slamIdx < slamTimes.length && t >= slamTimes[slamIdx]) {
          const isFirstSlam = slamIdx === 0;
          slamIdx++;
          if (isFirstSlam) {
            const pos = new THREE.Vector3(tx, 0.16, tz);
            ctx.blast(pos, 0xf97316, 0.65, 9.0, true);
            ctx.spawnElementalGroundScar?.('fire', tx, tz, 3.2);
            ctx.burst(0xfde047, pos, 22, 11, 1.05);
            ctx.flashLight(pos, 0xfde047, 9.2, 0.35, 24);
            sound.playHit(32, 'fire');
            ctx.shakeCamera(0.38);
          }

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.8) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(32, 'fire', '#f97316', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'burn', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'brittle', 4.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'melt', 6.0, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Frostfang Cataclysm': {
      // Blizzard vortex + jagged faceted glacier fangs with Fresnel frost sheen snapping inward like frost wolf jaws
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      grp.position.set(tx, 0, tz);
      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 6.2, 0x7dd3fc, 0xe0f2fe, 'Frostfang Cataclysm', 40);

      const iceMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getCrystalFacetTex(),
          color: 0x7dd3fc,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.35,
          roughness: 0.34,
          metalness: 0.08,
          transparent: true,
          opacity: 0.9,
        })
      );
      const frostSheenMat = addMat(createIceCrystalMaterial(0x38bdf8, 0xffffff, 0.88));
      const fangGeo = addGeo(createSculptedCrystalSpireGeo(0.62, 4.6));
      const fangs: { mesh: THREE.Mesh; ang: number }[] = [];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const fm = new THREE.Mesh(fangGeo, iceMat);
        const sh = new THREE.Mesh(fangGeo, frostSheenMat);
        sh.scale.setScalar(1.06);
        fm.add(sh);
        fm.position.set(Math.cos(ang) * 4.4, -0.5, Math.sin(ang) * 4.4);
        grp.add(fm);
        fangs.push({ mesh: fm, ang });
      }

      const blizMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const blizRing = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(4.6, 3.6, 3.2, 22, 1, true).translate(0, 1.6, 0)), blizMat);
      grp.add(blizRing);
      ctx.world.scene.add(grp);
      ctx.flashLight(new THREE.Vector3(tx, 1.8, tz), 0x7dd3fc, 6.8, 0.35, 20);

      let t = 0;
      const snapAt = 0.56;
      const totalDur = 1.6;
      let snapped = false;

      ctx.addFx((dt) => {
        t += dt;
        const snapK = t < snapAt ? 0 : Math.min(1, (t - snapAt) / 0.16);
        const fade = Math.max(0, 1 - Math.max(0, (t - 1.05) / 0.55));
        iceMat.opacity = 0.92 * fade;
        frostSheenMat.uniforms.uOpacity.value = 0.88 * fade;
        blizMat.opacity = 0.78 * fade;
        blizRing.rotation.y += dt * 5.8;
        seal.update(dt, fade, Math.min(1, t / 0.2));

        fangs.forEach((f) => {
          const rad = 4.4 - snapK * 3.1;
          f.mesh.position.set(Math.cos(f.ang) * rad, -0.4 + Math.min(1, t / 0.2) * 0.5, Math.sin(f.ang) * rad);
          f.mesh.rotation.z = Math.cos(f.ang) * (0.2 + snapK * 0.58);
          f.mesh.rotation.x = -Math.sin(f.ang) * (0.2 + snapK * 0.58);
        });

        if (!snapped && t >= snapAt + 0.14) {
          snapped = true;
          ctx.blast(new THREE.Vector3(tx, 0.2, tz), 0x7dd3fc, 0.65, 9.0, true);
          ctx.spawnCrystalShatter?.(tx, 1.4, tz, 0x7dd3fc);
          ctx.spawnElementalGroundScar?.('ice', tx, tz, 3.2);
          ctx.burst(0xe0f2fe, new THREE.Vector3(tx, 1.5, tz), 28, 13, 1.1);
          ctx.flashLight(new THREE.Vector3(tx, 1.8, tz), 0xbae6fd, 9.2, 0.38, 22);
          sound.playHit(52, 'ice');
          ctx.shakeCamera(0.36);

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 6.5) {
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(52, 'ice', '#7dd3fc', castId, gt.id, popPos);
                ctx.applyOfflineStatus(gt.id, 'wet', 8.0, popPos);
                ctx.applyOfflineStatus(gt.id, 'chill', 5.0, popPos);
                ctx.applyOfflineStatus(gt.id, 'frostbitten', 5.5, popPos);
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Judgment of the Thousand Swords': {
      // Grand triple-ringed golden sky portal opens above target & rains 20 ethereal swords sequentially into target seal
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const portalMat = addMat(
        new THREE.MeshBasicMaterial({
          map: outerTex(43),
          color: 0xfde047,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const portal = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(12.2, 12.2).rotateX(-Math.PI / 2)), portalMat);
      portal.position.set(tx, 14.5, tz);

      const portalInnerMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xffffff,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const portalRim = new THREE.Mesh(addGeo(new THREE.TorusGeometry(5.1, 0.14, 10, 48).rotateX(Math.PI / 2)), portalInnerMat);
      portalRim.position.copy(portal.position);
      const skyFlare = createFlareSprite(grp, addMat, 0xfef08a, 9.0, 0.88);
      skyFlare.position.copy(portal.position);

      const seal = createGroundSeal(grp, addGeo, addMat, tx, tz, 6.2, 0xfde047, 0xffffff, 'Judgment of the Thousand Swords', 43);

      grp.add(portal, portalRim);
      ctx.world.scene.add(grp);
      ctx.flashLight(new THREE.Vector3(tx, 12.0, tz), 0xfde047, 8.5, 0.5, 28);

      const swordCount = 20;
      const activeSwords: { mesh: THREE.Mesh; start: THREE.Vector3; end: THREE.Vector3; age: number; stuck: boolean }[] = [];
      let spawned = 0;
      let t = 0;
      const totalDur = 2.6;
      const hitFxSet = new Set<string>();
      let impactBurstDone = false;

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - 2.05) / 0.55));
        portal.rotation.y += dt * 3.2;
        portalRim.rotation.z -= dt * 4.2;
        portalMat.opacity = 0.94 * fade;
        portalInnerMat.opacity = 0.88 * fade;
        skyFlare.material.opacity = 0.88 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.2));

        while (spawned < swordCount && t >= spawned * 0.08) {
          const i = spawned++;
          const ang = (i / swordCount) * Math.PI * 2 + rnd() * 0.5;
          const r = rnd() * 4.4;
          const sx = tx + Math.cos(ang) * r;
          const sz = tz + Math.sin(ang) * r;
          const start = new THREE.Vector3(sx, 14.5, sz);
          const end = new THREE.Vector3(sx + (rnd() - 0.5) * 0.6, 0.15, sz + (rnd() - 0.5) * 0.6);
          const sw = ctx.buildSwordMesh(i % 2 === 0 ? 0xfde047 : 0xfbbf24, true);
          sw.scale.setScalar(1.1);
          sw.position.copy(start);
          sw.lookAt(end);
          ctx.world.scene.add(sw);
          activeSwords.push({ mesh: sw, start, end, age: 0, stuck: false });
          if (i === 0) sound.playSwordThrow(0, 0, 0.85);
        }

        for (let i = activeSwords.length - 1; i >= 0; i--) {
          const sw = activeSwords[i];
          sw.age += dt;
          const p = Math.min(1, sw.age / 0.24);
          sw.mesh.position.lerpVectors(sw.start, sw.end, p * p);
          if (p >= 1 && !sw.stuck) {
            sw.stuck = true;
            ctx.world.scene.remove(sw.mesh);
            if (ctx.disposeSwordVisual) {
              ctx.disposeSwordVisual(sw.mesh);
            } else {
              sw.mesh.traverse((o) => {
                const m = (o as THREE.Mesh).material;
                if (m) (Array.isArray(m) ? m : [m]).forEach((mat) => mat.dispose());
              });
            }
            ctx.spawnStuckSword(sw.end, new THREE.Vector3(0, -1, 0), 0xfde047, true, 1.05);
            if (!impactBurstDone) {
              impactBurstDone = true;
              ctx.burst(0xfef08a, sw.end, 10, 6.5, 0.75);
              ctx.flashLight(sw.end, 0xfde047, 7.5, 0.28, 18);
            }
            activeSwords.splice(i, 1);

            if (own === 1) {
              for (const gt of ctx.getActiveTargets()) {
                if (Math.hypot(gt.pos.x - sw.end.x, gt.pos.z - sw.end.z) < 2.9 || Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 4.5) {
                  const firstTgt = !hitFxSet.has(gt.id);
                  if (firstTgt) hitFxSet.add(gt.id);
                  const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                  ctx.hurt(5, 'light', '#fde047', castId, gt.id, popPos, !firstTgt);
                  if (firstTgt) ctx.applyOfflineStatus(gt.id, 'marked', 6.0, popPos);
                  break;
                }
              }
            }
          }
        }

        if (t >= totalDur && activeSwords.length === 0) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Bloodmoon Oblivion': {
      // Scarlet bloodmoon eclipse above target with Fresnel blood corona firing crimson chains (bind + bleed + lifesteal)
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const moonPos = new THREE.Vector3(tx, 8.6, tz);
      const moonMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getMagmaCrackTex(),
          color: 0xe11d48,
          transparent: true,
          opacity: 0.96,
        })
      );
      const moon = new THREE.Mesh(addGeo(new THREE.SphereGeometry(2.0, 24, 18)), moonMat);
      moon.position.copy(moonPos);

      const coronaMat = addMat(createVoidSingularityMaterial(0x3b0314, 0xe11d48, 0.94));
      const moonCorona = new THREE.Mesh(addGeo(new THREE.SphereGeometry(2.3, 24, 18)), coronaMat);
      moonCorona.position.copy(moonPos);

      const auraMat = addMat(
        new THREE.MeshBasicMaterial({
          map: bandTex(2),
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const moonRing = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(6.6, 6.6)), auraMat);
      moonRing.position.copy(moonPos);

      const moonFlare = createFlareSprite(grp, addMat, 0xe11d48, 7.2, 0.86);
      moonFlare.position.copy(moonPos);

      const seal = createGroundSeal(grp, addGeo, addMat, tx, tz, 5.8, 0xe11d48, 0xfda4af, 'Bloodmoon Oblivion', 44);

      grp.add(moon, moonCorona, moonRing);
      ctx.world.scene.add(grp);
      ctx.flashLight(moonPos, 0xe11d48, 7.8, 0.45, 24);

      if (own === 1) ctx.bindOfflineTargets(2.4);

      let t = 0;
      const totalDur = 2.6;
      const pulseTimes = [0.2, 0.88, 1.56];
      let pulseIdx = 0;
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - 2.0) / 0.6));
        moonRing.lookAt(ctx.camera.position);
        moonRing.rotateZ(t * 1.6);
        moon.rotation.y += dt * 0.65;
        moonMat.opacity = 0.96 * fade;
        coronaMat.uniforms.uOpacity.value = 0.92 * fade;
        auraMat.opacity = 0.88 * fade;
        moonFlare.material.opacity = 0.86 * fade;
        seal.update(dt, fade, Math.min(1, t / 0.22));

        while (pulseIdx < pulseTimes.length && t >= pulseTimes[pulseIdx]) {
          const isFirstPulse = pulseIdx === 0;
          pulseIdx++;
          const gPt = new THREE.Vector3(tx, 1.1, tz);
          ctx.spawnLightningArc(() => moonPos, () => gPt, 0.11, 0.45, 0xe11d48, 0xfda4af);
          if (isFirstPulse) {
            ctx.blast(new THREE.Vector3(tx, 0.14, tz), 0xe11d48, 0.48, 6.2, true);
            ctx.burst(0xf43f5e, gPt, 14, 9, 0.85);
            ctx.flashLight(gPt, 0xf43f5e, 7.8, 0.28, 20);
            sound.playHit(24, 'default');
          }

          if (own === 1) {
            let drained = false;
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 5.6) {
                drained = true;
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(8, 'default', '#e11d48', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'bleed', 5.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'soulbrand', 6.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'corrupted', 6.0, popPos);
                }
              }
            }
            if (drained) ctx.healLocalOffline(4, '#e11d48');
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Stormcrown Singularity': {
      // Hovering Fresnel storm singularity lifts cracked boulders in gyroscopic rings, zaps targets, then detonates
      const grp = new THREE.Group();
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      const addGeo = <T extends THREE.BufferGeometry>(g: T): T => (geos.push(g), g);
      const addMat = <T extends THREE.Material>(m: T): T => (mats.push(m), m);

      const orbPos = new THREE.Vector3(tx, 3.8, tz);
      grp.position.copy(orbPos);

      const seal = createGroundSeal(grp, addGeo, addMat, 0, 0, 7.4, 0x818cf8, 0xfde047, 'Stormcrown Singularity', 42);
      seal.group.position.set(0, -3.73, 0);

      const coreMat = addMat(createVoidSingularityMaterial(0x1e1b4b, 0x818cf8, 0.96));
      const core = new THREE.Mesh(addGeo(new THREE.SphereGeometry(1.05, 24, 18)), coreMat);
      const ringMat = addMat(
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0x818cf8,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(addGeo(new THREE.TorusGeometry(2.15, 0.09, 10, 36)), ringMat);
      const ring2 = new THREE.Mesh(addGeo(new THREE.TorusGeometry(2.55, 0.07, 8, 36)), ringMat);
      ring2.rotation.x = Math.PI / 2;
      const orbFlare = createFlareSprite(grp, addMat, 0x818cf8, 5.8, 0.92);
      grp.add(core, ring, ring2);

      const rockMat = addMat(
        new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0x6366f1,
          emissive: 0x4f46e5,
          emissiveIntensity: 0.65,
          roughness: 0.72,
          transparent: true,
          opacity: 1,
        })
      );
      const boulders: { mesh: THREE.Mesh; ang: number }[] = [];
      for (let i = 0; i < 6; i++) {
        const bm = new THREE.Mesh(ctx.stoneGeo, rockMat);
        bm.scale.setScalar(0.98);
        grp.add(bm);
        boulders.push({ mesh: bm, ang: (i / 6) * Math.PI * 2 });
      }
      ctx.world.scene.add(grp);
      ctx.flashLight(orbPos, 0x818cf8, 8.0, 0.45, 24);

      let t = 0;
      const boomAt = 1.65;
      const totalDur = 2.35;
      const zapTimes = [0.25, 0.72, 1.2];
      let zapIdx = 0;
      let boomed = false;
      const statusSet = new Set<string>();

      ctx.addFx((dt) => {
        t += dt;
        const fade = Math.max(0, 1 - Math.max(0, (t - boomAt) / (totalDur - boomAt)));
        coreMat.uniforms.uOpacity.value = 0.96 * fade;
        ringMat.opacity = 0.92 * fade;
        rockMat.opacity = fade;
        orbFlare.material.opacity = 0.92 * fade;
        ring.rotation.x += dt * 4.5;
        ring.rotation.y += dt * 3.8;
        ring2.rotation.z -= dt * 5.1;
        seal.update(dt, fade, Math.min(1, t / 0.22));

        boulders.forEach((b, idx) => {
          const a = b.ang + t * 4.2;
          const rad = t < boomAt ? 2.8 : 2.8 + (t - boomAt) * 14;
          b.mesh.position.set(Math.cos(a) * rad, Math.sin(t * 5 + idx) * 0.5, Math.sin(a) * rad);
          b.mesh.rotation.x += dt * 4;
        });

        while (zapIdx < zapTimes.length && t >= zapTimes[zapIdx]) {
          const isFirstZap = zapIdx === 0;
          zapIdx++;
          if (isFirstZap) ctx.flashLight(orbPos, 0xfde047, 7.5, 0.25, 22);
          const targets = own === 1 ? ctx.getActiveTargets().filter((gt) => Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 9.5) : [];
          if (targets.length > 0) {
            const gt = targets[0];
            const firstTgt = !statusSet.has(gt.id);
            if (firstTgt) statusSet.add(gt.id);
            const pPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
            ctx.spawnLightningArc(() => orbPos, () => pPos, 0.095, 0.32, 0x818cf8, 0xfde047);
            ctx.hurt(18, 'lightning', '#818cf8', castId, gt.id, pPos, !firstTgt);
            if (firstTgt) {
              ctx.applyOfflineStatus(gt.id, 'shock', 0.65, pPos);
              ctx.applyOfflineStatus(gt.id, 'staticCharge', 7.0, pPos);
              ctx.applyOfflineStatus(gt.id, 'disrupted', 4.0, pPos);
            }
          }
        }

        if (!boomed && t >= boomAt) {
          boomed = true;
          ctx.blast(new THREE.Vector3(tx, 0.18, tz), 0x818cf8, 0.75, 11.2, true);
          ctx.blast(orbPos, 0xfde047, 0.62, 8.8, false);
          ctx.spawnElementalGroundScar?.('lightning', tx, tz, 3.4);
          ctx.burst(0xa5b4fc, orbPos, 30, 14, 1.2);
          ctx.flashLight(orbPos, 0x818cf8, 12.0, 0.5, 28);
          ctx.shakeCamera(0.45);
          ctx.flashScreen('#818cf8', 0.25);
          sound.playHit(40, 'lightning');

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - tx, gt.pos.z - tz) < 7.8) {
                const firstTgt = !statusSet.has(gt.id);
                if (firstTgt) statusSet.add(gt.id);
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
                ctx.hurt(32, 'lightning', '#fde047', castId, gt.id, popPos, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'shock', 0.65, popPos);
                  ctx.applyOfflineStatus(gt.id, 'staticCharge', 7.0, popPos);
                  ctx.applyOfflineStatus(gt.id, 'disrupted', 4.0, popPos);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          disposeGroupResources(ctx.world.scene, grp, geos, mats);
          return true;
        }
        return false;
      });
      return true;
    }

    case 'Meteoric': {
      // Fires a colossal spinning cosmic-purple Meteoric beam directly from the caster's wand
      const rig = buildMeteoricBeamModel({
        coreTex: getMeteoricBeamCoreTex(),
        impactTex: getMeteoricImpactSealTex(),
        flareTex: getAttackFlareTex(),
        outerRingTex: outerTex(59),
        muzzleCoreTex: coreTex('Meteoric'),
        radiusScale: 1.0,
      });
      ctx.world.scene.add(rig.group);

      const resolveTip = (): THREE.Vector3 => {
        if (own === 1 && ctx.getLocalWandTip) return ctx.getLocalWandTip();
        if (getCasterTipPos) return getCasterTipPos();
        return casterOrigin.clone();
      };
      const resolveDir = (fromPos: THREE.Vector3): THREE.Vector3 => {
        if (own === 1 && ctx.getLocalAimDir) return ctx.getLocalAimDir(fromPos);
        return dir.clone();
      };

      const initTip = resolveTip();
      ctx.flashLight(initTip, 0xa855f7, 9.0, 0.45, 24);
      ctx.shakeCamera(0.28);

      let t = 0;
      const totalDur = 2.25;
      const tickTimes = [0.16, 0.54, 0.92, 1.3, 1.68];
      let tickIdx = 0;
      let clashSoundCd = 0;
      let firstImpactBurst = false;
      const hitFxSet = new Set<string>();
      const samplePt = new THREE.Vector3();

      ctx.addFx((dt) => {
        t += dt;
        clashSoundCd = Math.max(0, clashSoundCd - dt);
        const fromPos = resolveTip();
        const liveDir = resolveDir(fromPos);
        const beamLen = liveDir.y < -0.001 ? Math.min(44, Math.max(4, -fromPos.y / liveDir.y)) : 40;
        const endPos = fromPos.clone().addScaledVector(liveDir, beamLen);

        const open = Math.min(1, t / 0.14);
        const fade = Math.max(0, 1 - Math.max(0, (t - 1.8) / (totalDur - 1.8)));
        const pulse = (0.94 + Math.sin(t * 42) * 0.11) * open;

        rig.update(dt, t, fromPos, endPos, ctx.camera.position, fade, pulse);

        // Vaporize opposing bolts along the beam path
        let vaporizedCount = 0;
        for (let s = 1; s <= 5; s++) {
          samplePt.copy(fromPos).addScaledVector(liveDir, (beamLen * s) / 5);
          vaporizedCount += ctx.vaporizeEnemyProjectilesInRadius(own, samplePt, 2.35, 0xc084fc);
        }
        if (vaporizedCount > 0 && clashSoundCd <= 0) {
          clashSoundCd = 0.3;
          sound.playSpellClash(0.95, 'beam');
        }

        // Spiral sparks along beam & endpoint
        if (rnd() < 0.75) {
          const u = rnd();
          samplePt.copy(fromPos).addScaledVector(liveDir, u * beamLen);
          const spVel = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(6 + rnd() * 6);
          ctx.spark(rnd() < 0.5 ? 0xe879f9 : 0xa855f7, samplePt.clone(), spVel, 0.28, 0.75);
        }

        while (tickIdx < tickTimes.length && t >= tickTimes[tickIdx]) {
          tickIdx++;
          if (!firstImpactBurst) {
            firstImpactBurst = true;
            ctx.blast(endPos, 0xa855f7, 0.58, 7.6, false);
            if (endPos.y < 2.2) {
              ctx.spawnElementalGroundScar?.('default', endPos.x, endPos.z, 2.8);
            }
            ctx.destroyPropsInRadius(endPos, 3.2, liveDir);
            ctx.burst(0xc084fc, endPos, 20, 12, 1.0);
            ctx.flashLight(endPos, 0xa855f7, 9.5, 0.35, 24);
            ctx.shakeCamera(0.36);
            ctx.flashScreen('#a855f7', 0.2);
            sound.playHit(32, 'default');
          }

          if (own === 1) {
            for (const gt of ctx.getActiveTargets()) {
              const tCenter = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
              const dv = tCenter.clone().sub(fromPos);
              const al = dv.dot(liveDir);
              const perp = dv.addScaledVector(liveDir, -al).length();
              if (al > 0 && al < beamLen + 1.8 && perp < 2.35) {
                const firstTgt = !hitFxSet.has(gt.id);
                if (firstTgt) hitFxSet.add(gt.id);
                ctx.hurt(15, 'default', '#a855f7', castId, gt.id, tCenter, !firstTgt);
                if (firstTgt) {
                  ctx.applyOfflineStatus(gt.id, 'blind', 2.5, tCenter);
                  ctx.applyOfflineStatus(gt.id, 'brittle', 4.0, tCenter);
                  ctx.applyOfflineStatus(gt.id, 'cursed', 5.0, tCenter);
                }
              }
            }
          }
        }

        if (t >= totalDur) {
          ctx.world.scene.remove(rig.group);
          rig.dispose();
          return true;
        }
        return false;
      });
      return true;
    }

    default:
      return false;
  }
}
