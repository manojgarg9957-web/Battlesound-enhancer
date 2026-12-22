import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ALL_STATUS_KEYS,
  createEmptyStatusMap,
  DEFAULT_KEY_BINDINGS,
  ELEMENT_META,
  STAFF_NAMES,
  STATUS_META,
  type ElementKey,
  type GameMode,
  type GamePrefs,
  type HudSnapshot,
  type KeyBindings,
  type MultiplayerHudState,
  type MultiplayerRosterPlayer,
  type OnlineModeType,
  type RoomSettings,
  type StatusEffectKey,
  type StatusEffectsState,
} from './types';
import {
  applyWaveShieldDamage,
  getBossPhaseForHp,
  getBossPhaseSpec,
  getWaveComposition,
  getWaveEventForWave,
  type BossPhaseNum,
  type WaveEnemyRole,
  type WaveEventSpec,
} from './encounterDesign';
import { triggerHaptic } from './haptics';
import {
  MULTIPLAYER_MAX_HP,
  OFFLINE_ARENA_RADIUS,
  OFFLINE_FLY_BOUND_RADIUS,
  OPEN_WORLD_COLLIDERS,
  OPEN_WORLD_FLY_RADIUS,
  OPEN_WORLD_MAX_HEIGHT,
  OPEN_WORLD_RADIUS,
  clampOpenWorldPosition,
  createDefaultRoomSettings,
  getOpenWorldSpawnPose,
  getOpenWorldZoneName,
  isDragonComboKey,
  isForbiddenComboKey,
  isRitualComboKey,
  resolveCylinderCollisions,
  sanitizeRoomSettings,
  type ClientWsMessage,
  type RoomPlayerSnapshot,
  type ServerWsMessage,
  type Vec3Like,
} from './multiplayerShared';
import {
  MAGIC_CIRCLE_SPECS,
  bandTex,
  coreTex,
  getArcaneRibbonTex,
  getAncientBarkVeinTex,
  getAttackFlareTex,
  getBlackHoleAccretionTex,
  getBlackHoleLensingHaloTex,
  getCrystalFacetTex,
  getFireTornadoBandTex,
  getFireTornadoVortexGroundTex,
  getGraveBoneTex,
  getGraveRiftGroundTex,
  getGraveWispTex,
  getInfernoDriveFlareTex,
  getInfernoDrivePhotosphereTex,
  getLeviathanFinMembraneTex,
  getLeviathanScaleTex,
  getLeviathanWhirlpoolTex,
  getMagmaCrackTex,
  getMeteoricBeamCoreTex,
  getMeteoricImpactSealTex,
  getRootLeafClusterTex,
  getRootSigilGroundTex,
  getShockRingTex,
  getSkyLaunchGroundSealTex,
  getSkyLaunchStreamTex,
  getSparkStreakTex,
  getTectonicBasaltTex,
  getTectonicRuneTrimTex,
  getTornadoSmokeWispTex,
  mcTex,
  outerTex,
} from './textures';
import {
  isAnyAimActive,
} from './aimControls';
import {
  createCracklingBeamFinMaterial,
  createCracklingImpactBurstMaterial,
  createEnergyBeamMaterial,
  createFirePlasmaMaterial,
  createFresnelPlasmaMaterial,
  createHexShieldMaterial,
  createIceCrystalMaterial,
  createLivingRootBarkMaterial,
  createShockRingMaterial,
  createVoidSingularityMaterial,
  createWaterCausticMaterial,
  createWindShearMaterial,
  updateAllShaderTimes,
} from './shaders';
import {
  buildBlackHoleModel,
  buildFireDragonModel,
  buildFireTornadoModel,
  buildGraveHandsModel,
  buildInfernoDriveModel,
  buildLeviathanAbyssModel,
  buildMeteoricBeamModel,
  buildRunicSwordModel,
  buildSkyLaunchModel,
  buildTectonicTitanModel,
  buildTreeRootPrisonModel,
  createSculptedBoulderGeo,
  createSculptedCrystalSpireGeo,
  createSculptedFireGeo,
  createSculptedIceGeo,
  createSculptedMudGeo,
  createSculptedWindCrescentGeo,
  createTaperedRootGeo,
  type InfernoDriveRig,
  type MeteoricBeamRig,
} from './models';
import {
  createWorld,
  type ArenaRockData,
  type ArenaSmallPropData,
  type ArenaTreeData,
  type RemoteWizardRig,
  type WaveEnemyRig,
  type WorldRefs,
} from './world';
import { animateHumanRig } from './humanRig';
import { sound } from './sound';
import { isForbiddenSpell, spawnForbiddenSpell, type ForbiddenSpellContext } from './forbiddenSpells';
import { computeMasteryBonuses, createEmptyMasteryState, type MasteryBonuses } from './mastery';
import { getEffectiveRitualDuration, getRitualSpec, isInsideRitualCircle, type RitualSpellSpec } from './rituals';

const rnd = Math.random;

type HitKind = 'default' | 'fire' | 'ice' | 'water' | 'mud' | 'rock' | 'lightning' | 'light';

type RuntimeStatusMap = StatusEffectsState & {
  bleedTick: number;
  burnTick: number;
  cursedStoredDmg: number;
  searDetonateCd: number;
  staticDischargeCd: number;
};

function createRuntimeStatus(): RuntimeStatusMap {
  return {
    ...createEmptyStatusMap(),
    bleedTick: 0,
    burnTick: 0,
    cursedStoredDmg: 0,
    searDetonateCd: 0,
    staticDischargeCd: 0,
  };
}

interface RibbonTrail {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  geo: THREE.BufferGeometry;
  points: THREE.Vector3[];
  maxPts: number;
  width: number;
  detached: boolean;
  fadeLife: number;
  maxFade: number;
}

interface Projectile {
  m: THREE.Mesh;
  v: THREE.Vector3;
  dmg: number;
  own: number;
  col: number;
  size: number;
  age: number;
  home: boolean;
  sp: number;
  life: number;
  ori?: boolean;
  spin?: number;
  sr?: number;
  cols?: number[];
  mud?: boolean;
  nofx?: boolean;
  hitKind?: HitKind;
  castId?: string;
  heal?: number;
  popColor?: string;
  homeRate?: number;
  remoteHome?: boolean;
  fullScaleImmediate?: boolean;
  stickOnGround?: boolean;
  hitRadius?: number;
  disposeVisual?: boolean;
  sliceThrough?: boolean;
  slicedTarget?: boolean;
  slicedTargetIds?: Set<string>;
  slicedDestroyed?: boolean;
  isCleave?: boolean;
  cleaveDistSinceScar?: number;
  cleaveGroundSkim?: number;
  cleaveHitSet?: WeakSet<object>;
  waterOrb?: boolean;
  waterOrbRing1?: THREE.Mesh;
  waterOrbRing2?: THREE.Mesh;
  statusEffect?: StatusEffectKey | 'wind_burst';
  extraStatusEffects?: StatusEffectKey[];
  bouncesRemaining?: number;
  isTsunami?: boolean;
  isMeteor?: boolean;
  sharedHitTargets?: Set<string>;
  prevPos?: THREE.Vector3;
  ribbon?: RibbonTrail;
  airConeInterval?: number;
  airConeCd?: number;
  isEcho?: boolean;
  isSwapBolt?: boolean;
  chakram?: {
    phase: 'out' | 'hover' | 'return';
    perp: THREE.Vector3;
    getReturnPos: () => THREE.Vector3;
  };
}

interface WaveEnemy {
  id: string;
  name: string;
  role: WaveEnemyRole;
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  speed: number;
  shootCd: number;
  dmg: number;
  projCol: number;
  hitKind: HitKind;
  isBoss: boolean;
  rig: WaveEnemyRig;
  liftY: number;
  flash: number;
  strafePhase: number;
  walkPhase: number;
  walkAmp: number;
  knockVel: THREE.Vector3;
  status: RuntimeStatusMap;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  sniperTelegraph: number;
  sniperAimPos: THREE.Vector3;
  sniperLine: THREE.Line | null;
}

interface ArenaHazard {
  kind: 'meteor' | 'lightning';
  x: number;
  z: number;
  radius: number;
  elapsed: number;
  duration: number;
  dmg: number;
  col: number;
  group: THREE.Group;
  innerMesh: THREE.Mesh;
  outerRing: THREE.Mesh;
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
}

interface RemotePlayerRuntime {
  id: string;
  name: string;
  slot: number;
  team: 0 | 1;
  hp: number;
  maxHp: number;
  rig: RemoteWizardRig;
  rigIndex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  staffIdx: number;
  dragonFlying: boolean;
  charging: boolean;
  beamActive: boolean;
  beamSpell?: 'Radiant beam' | 'Meteoric';
  shieldUntil: number;
  boundUntil: number;
  wetUntil: number;
  bleedUntil: number;
  burnUntil: number;
  blindUntil: number;
  extraStatuses: StatusEffectsState;
  flash: number;
  walkPhase: number;
  walkAmp: number;
  rematchReady: boolean;
}

interface ActiveTarget {
  id: string;
  name: string;
  pos: THREE.Vector3;
  height: number;
  radius: number;
  hp: number;
  maxHp: number;
  waveEnemy?: WaveEnemy;
  remotePlayer?: RemotePlayerRuntime;
}

interface Particle {
  g: THREE.Sprite;
  v: THREE.Vector3;
  life: number;
  max: number;
  s: number;
}

interface PillarEntry {
  x: number;
  z: number;
  a: number;
  by: number;
  m: THREE.Mesh;
  capMesh?: THREE.Mesh;
  cutHeight?: number;
  thrown?: boolean;
  broken?: boolean;
}

interface BarrierEntry {
  x: number;
  z: number;
  h: number;
  r: number;
  g: THREE.Group;
  own?: number;
  broken?: boolean;
  flash?: number;
}

interface TimeZoneEntry {
  x: number;
  z: number;
  r: number;
  own: number;
  remaining: number;
}

const _castUpRef = new THREE.Vector3(0, 1, 0);
const _castAltRef = new THREE.Vector3(1, 0, 0);
const _castRight = new THREE.Vector3();
const _castUp = new THREE.Vector3();
const _castVel = new THREE.Vector3();
const _castOrigin = new THREE.Vector3();
const _castCol1 = new THREE.Color();
const _castCol2 = new THREE.Color();
const _castColWhite = new THREE.Color(0xf8fafc);
const _castColMix = new THREE.Color();

export interface EngineCallbacks {
  onHud: (snap: HudSnapshot) => void;
  onDamagePop: (x: number, y: number, amount: number, color: string, label?: string) => void;
  onScreenFlash: (color: string, opacity: number) => void;
  onPauseToggle: () => void;
  onGameEnd: (win: boolean, title: string, msg: string, mode?: GameMode) => void;
  onSpellCast?: (info: { comboKey: string; elements: ElementKey[]; mode: GameMode }) => void;
  onRitualComplete?: (info: { comboKey: string; element: ElementKey; mode: GameMode }) => void;
  onAttackClash?: (info: { reaction: string; isBeamClash: boolean }) => void;
  onWaveReached?: (wave: number) => void;
  onWaveCleared?: (info: { wave: number; isEvent: boolean }) => void;
  onBossPhase?: (phase: BossPhaseNum) => void;
}

interface RitualCircleHandle {
  group: THREE.Group;
  outerRingMat: THREE.ShaderMaterial;
  coreMat: THREE.ShaderMaterial;
  sigilMat: THREE.MeshBasicMaterial;
  sigilMesh: THREE.Mesh;
  progressRing: THREE.Mesh;
  pillars: THREE.Mesh[];
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
}

export class SigilDuelEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private world: WorldRefs;
  private isSoftwareGl: boolean;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private contextLost = false;

  private frameId = 0;
  private destroyed = false;

  // Game state
  private run = false;
  private paused = false;
  private mode: GameMode = 'practice';
  private php = 100;
  private ehp = 120;
  private emax = 120;
  private shield = 0;
  private tmr = 60;
  private ebcd = 2;
  private flash = 0;
  private remoteFlash = 0;
  private shake = 0;
  private castFovKick = 0;
  private t = 0;
  private holdT = 0;
  private dph = 0;
  private enemyLiftY = 0;
  private enemyStatus: RuntimeStatusMap = createRuntimeStatus();
  private enemyFireShotToggle = false;
  private localStatusUntil: StatusEffectsState = createEmptyStatusMap();
  private remoteStatusUntil: StatusEffectsState = createEmptyStatusMap();
  private masteryBonuses: MasteryBonuses = computeMasteryBonuses(createEmptyMasteryState());
  private lastCastSpellName = '';
  private pyrePowerUntil = 0;
  private zephyrHasteUntil = 0;
  private activeRitual: {
    spec: RitualSpellSpec;
    cx: number;
    cz: number;
    duration: number;
    elapsed: number;
    outsideElapsed: number;
    inside: boolean;
    mpSyncAt: number;
    lastPerf: number;
    visual: RitualCircleHandle;
  } | null = null;
  private remoteRitualCircles = new Map<
    string,
    {
      comboKey: string;
      cx: number;
      cz: number;
      progress: number;
      visual: RitualCircleHandle;
    }
  >();
  private static readonly SILENCE_BLOCKED = new Set([
    'Radiant beam',
    'Meteoric',
    'Fire dragon',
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
    'Ritual of the Pyre',
    'Ritual of the Tides',
    'Ritual of the Bastion',
    'Ritual of the Gale',
    'Ritual of Dawn',
    'Ritual of the Eclipse',
  ]);

  // Player physics & camera
  private pyaw = 0;
  private ppit = 0;
  private apt = 0;
  private rightMouseAim = false;
  private vToggleAim = false;
  private pendingReleaseAim = false;
  private get aimMode(): boolean {
    return isAnyAimActive({
      rightMouseAim: this.rightMouseAim,
      vToggleAim: this.vToggleAim,
    });
  }
  private jy = 0;
  private vy = 0;
  private jc = 0;
  private dj = false;
  private pjy = 0;
  private sq = 0;
  private ak = 0;
  private lyaw = 0;
  private wp = 0;
  private wa = 0;
  private recoil = 0;
  private chargeAmt = 0;
  private castThrust = 0;
  private drag: { id: number; x: number; y: number; active: boolean } | null = null;
  private pointerClick: { id: number; x: number; y: number; moved: boolean; button: number } | null = null;
  private dsh = { t: 0, x: 0, z: 0, up: false };
  private fly = { t: 0, alt: 6, b: 20, g: false, on: false, dr: null as THREE.Group | null };
  private dfcd = 0;

  // Combo & Charging
  private queue: ElementKey[] = [];
  private ccd = 0;
  private ultCdUntil = 0;
  private forbiddenCdUntil = 0;
  private localGate: { castId: string; triggerFire: (aimOverride?: THREE.Vector3) => void; cancel: () => void } | null = null;
  private remoteGates = new Map<string, { castId: string; triggerFire: (aimOverride?: THREE.Vector3) => void; cancel: () => void }>();
  private localVoidGale: {
    castId: string;
    remaining: number;
    triggerSlice: (slashIdx: number, aimOverride?: THREE.Vector3) => void;
    transformToCleave: (targetOrigin: THREE.Vector3) => void;
    setCleaveCharge: (progress: number) => void;
    cancel: () => void;
  } | null = null;
  private remoteVoidGales = new Map<
    string,
    {
      castId: string;
      triggerSlice: (slashIdx: number, aimOverride?: THREE.Vector3) => void;
      transformToCleave: (targetOrigin: THREE.Vector3) => void;
      setCleaveCharge: (progress: number) => void;
      cancel: () => void;
    }
  >();
  private localWaterOrbs: {
    castId: string;
    pos: THREE.Vector3;
    absorbHit: (impactPos: THREE.Vector3) => boolean;
    triggerFire: (aimOverride?: THREE.Vector3) => void;
    cancel: () => void;
  }[] = [];
  private remoteWaterOrbs: {
    casterId?: string;
    isAlly?: boolean;
    castId: string;
    pos: THREE.Vector3;
    absorbHit: (impactPos: THREE.Vector3) => boolean;
    triggerFire: (aimOverride?: THREE.Vector3) => void;
    cancel: () => void;
  }[] = [];
  private activeMagmaMines: {
    ownerKey: string;
    cancel: () => void;
  }[] = [];
  private chOn = false;
  private chTime = 0;
  private chStartMs = 0;
  private cleaveChargePower = 0;
  private waterOrbDirectFire = false;
  private waterOrbChargePower = 0;
  private infernoDriveChargePower = 0;
  private infernoDriveLaunchPos: THREE.Vector3 | null = null;
  private infernoDriveHold: {
    rig: InfernoDriveRig;
    sealGrp: THREE.Group;
    sealMesh: THREE.Mesh;
    sealMat: THREE.MeshBasicMaterial;
    t: number;
  } | null = null;
  private waterOrbPreview: {
    grp: THREE.Group;
    ring1: THREE.Mesh;
    ring2: THREE.Mesh;
    outerMat: THREE.ShaderMaterial;
    innerMat: THREE.MeshBasicMaterial;
    halo: THREE.Sprite;
    rimGlow: THREE.Sprite;
  } | null = null;
  private cleavePreview: {
    grp: THREE.Group;
    sliceGrp: THREE.Group;
    bladeMat: THREE.MeshBasicMaterial;
    coreMat: THREE.MeshBasicMaterial;
    outerMat: THREE.MeshBasicMaterial;
    glow: THREE.Sprite;
    razorGlow: THREE.Sprite;
    rayOuter: THREE.Mesh;
    rayOuterMat: THREE.MeshBasicMaterial;
    rayCore: THREE.Mesh;
    rayCoreMat: THREE.MeshBasicMaterial;
  } | null = null;
  private chgG: THREE.Sprite;
  private spellHoldPreview: {
    name: string;
    grp: THREE.Group;
    spinObj?: THREE.Object3D;
    spinZ: number;
    spinY: number;
    orientToAim: boolean;
    customGeos: THREE.BufferGeometry[];
    mats: THREE.Material[];
    halo: THREE.Sprite;
    color: number;
    animatePreview?: (dt: number, elapsed: number) => void;
    disposeRig?: () => void;
  } | null = null;
  private chargeConduit: {
    outer: THREE.Mesh;
    outerMat: THREE.ShaderMaterial;
    core: THREE.Mesh;
    coreMat: THREE.MeshBasicMaterial;
  } | null = null;
  private wandChargeRunes: {
    grp: THREE.Group;
    outerRing: THREE.Mesh;
    innerRing: THREE.Mesh;
    elementNodes: { mesh: THREE.Mesh; halo: THREE.Sprite; baseAngle: number }[];
    mats: THREE.Material[];
    geos: THREE.BufferGeometry[];
    queueSig: string;
  } | null = null;
  private hc: {
    sp: (typeof MAGIC_CIRCLE_SPECS)[string];
    L: THREE.Mesh[];
    k: number;
    z: number[];
  } | null = null;
  private hcn = '';
  private rb: {
    kind: 'radiant' | 'meteoric';
    B: THREE.Mesh[];
    hg: THREE.Sprite;
    meteoricRig?: MeteoricBeamRig;
    propDestroyCd: number;
    tick: number;
    t: number;
    hitEffectTargets: Set<string>;
    beamCid: string;
    from: THREE.Vector3;
    dir: THREE.Vector3;
    rawLen: number;
    clashLen?: number;
  } | null = null;

  private castAnnounce: string | null = null;
  private castTimer: number | null = null;

  // Entities & pools
  private proj: Projectile[] = [];
  private pt: Particle[] = [];
  private ppool: THREE.Sprite[] = [];
  private fx: ((dt: number) => boolean)[] = [];
  private pil: PillarEntry[] = [];
  private bar: BarrierEntry[] = [];
  private stuckSwords: { root: THREE.Object3D; baseScale: number; age: number; maxAge: number }[] = [];
  private duelWinDelay = 0;
  private duelFinisherPending = false;
  private finisherSlowMo = 0;
  private hitStopTimer = 0;
  private activeGroundScars = 0;
  private enemyKnockVel = new THREE.Vector3();
  private enemyKnockOffset = new THREE.Vector3();
  private lastGateFinisherCastId = '';
  private mpEndTimer: number | null = null;

  // Wave Arena state
  private waveEnemies: WaveEnemy[] = [];
  private waveNum = 1;
  private waveTotal = 0;
  private waveKills = 0;
  private waveClearTimer = 0;
  private waveSeq = 1;
  private waveEvent: WaveEventSpec | null = null;
  private waveHazardCd = 2.8;
  private arenaHazards: ArenaHazard[] = [];

  // Multiplayer WebSocket state
  private ws: WebSocket | null = null;
  private pingTimer: number | null = null;
  private pingSentAt = 0;
  private syncTimer = 0;
  private localBoundUntil = 0;
  private castSeq = 1;
  private lastCastId = '';
  private onlineModeType: OnlineModeType = '1v1';
  private mySlot = 0;
  private myTeam: 0 | 1 = 0;
  private lastMpCountdown = -1;
  private mp: MultiplayerHudState = {
    phase: 'idle',
    modeType: '1v1',
    roomCode: '',
    hostId: '',
    settings: createDefaultRoomSettings(false),
    playerId: '',
    playerName: 'Mage',
    myTeam: 0,
    opponentName: null,
    opponentHp: MULTIPLAYER_MAX_HP,
    opponentMaxHp: MULTIPLAYER_MAX_HP,
    opponentShield: 0,
    countdown: 0,
    roundNumber: 1,
    totalRounds: 1,
    teamScores: [0, 0],
    lastRoundWinnerTeam: null,
    rematchReady: false,
    opponentRematch: false,
    pingMs: null,
    error: null,
    players: [],
  };
  private remotePlayers = new Map<string, RemotePlayerRuntime>();
  private remoteBeams = new Map<
    string,
    {
      kind: 'radiant' | 'meteoric';
      B: THREE.Mesh[];
      hg: THREE.Sprite;
      meteoricRig?: MeteoricBeamRig;
      geos: THREE.BufferGeometry[];
      mats: THREE.Material[];
    }
  >();
  private remoteBeamClashLens = new Map<string, number>();
  private ribbonTrails: RibbonTrail[] = [];
  private activeTornadoes: {
    pos: THREE.Vector3;
    own: number;
    radius: number;
    life: number;
    infused: Set<string>;
    onInfuse?: (kind: 'fire' | 'water' | 'light' | 'void' | 'earth', hitPos: THREE.Vector3, castId?: string, casterOwn?: number) => void;
  }[] = [];
  private activeBlackHoles: {
    pos: THREE.Vector3;
    own: number;
    radius: number;
    life: number;
    infused: Set<string>;
    onInfuse?: (kind: 'fire' | 'water' | 'light' | 'earth', hitPos: THREE.Vector3, castId?: string, casterOwn?: number) => void;
  }[] = [];
  private localEcho: { castId: string; until: number; pulseFlash: number; cancel: () => void } | null = null;
  private remoteEchoes = new Map<string, { castId: string; until: number; pulseFlash: number; cancel: () => void }>();
  private echoCastDepth = 0;
  private bossShotSeq = 0;
  private bossBeamCd = 9.5;
  private bossPhase: BossPhaseNum = 1;
  private bossHazardCd = 6.5;
  private bossRingSeq = 0;
  private bossBeam: {
    phase: 'charge' | 'fire';
    timer: number;
    tick: number;
    from: THREE.Vector3;
    dir: THREE.Vector3;
    rawLen: number;
    clashLen?: number;
    meshes: THREE.Mesh[];
    flare: THREE.Sprite;
    telegraph: THREE.Mesh;
    sourceId: string;
  } | null = null;
  private beamClashFx: {
    group: THREE.Group;
    core: THREE.Mesh;
    ringA: THREE.Mesh;
    ringB: THREE.Mesh;
    light: THREE.PointLight;
    soundCd: number;
    popCd: number;
    t: number;
  } | null = null;
  private remoteState = {
    connected: false,
    x: 0,
    y: 0,
    z: -8.5,
    yaw: Math.PI,
    pitch: 0,
    staffIdx: 0,
    dragonFlying: false,
    charging: false,
    beamActive: false,
    shieldUntil: 0,
    boundUntil: 0,
    walkPhase: 0,
    walkAmp: 0,
  };

  // Shared geometries & vectors
  private sphereGeo = new THREE.SphereGeometry(1, 24, 24);
  private fireGeo = createSculptedFireGeo(0.95);
  private mudGeo = createSculptedMudGeo(0.95);
  private iceGeo = createSculptedIceGeo(0.3, 2.3);
  private soulBeamCoreGeo = new THREE.CylinderGeometry(0.28, 0.08, 18, 8).rotateX(Math.PI / 2).translate(0, 0, -9);
  private soulBeamAuraGeo = new THREE.CylinderGeometry(0.72, 0.16, 22, 8).rotateX(Math.PI / 2).translate(0, 0, -11);
  private emptySwordRootGeo = new THREE.BufferGeometry();
  private swordStreakGeo = new THREE.CylinderGeometry(0.14, 0.02, 2.2, 8).rotateX(Math.PI / 2).translate(0, 0, -1.1);
  private portalPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private stoneGeo = createSculptedBoulderGeo(0.34, 17);
  private voidCrescentGeo = createSculptedWindCrescentGeo(1.15, 0.24).rotateX(Math.PI / 2);
  private waterOrbRingGeo = new THREE.TorusGeometry(1.16, 0.052, 8, 28);
  private wandBeamGeo = new THREE.CylinderGeometry(0.16, 0.03, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private tailConeGeo = new THREE.ConeGeometry(1, 1, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  private shockPlaneGeo = new THREE.PlaneGeometry(2.2, 2.2);
  private shockTorusGeo = new THREE.TorusGeometry(0.92, 0.05, 8, 32);
  private drillGeo: THREE.BufferGeometry;
  private sharedGeos = new Set<THREE.BufferGeometry>();
  private ad = new THREE.Vector3(0, 0, -1);
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private flashLights: { light: THREE.PointLight; life: number; max: number; peak: number }[] = [];

  // Preferences & Input
  private prefs: GamePrefs;
  private kb: KeyBindings;
  private krev: Record<string, string> = {};
  private kdk = new Set(Object.values(DEFAULT_KEY_BINDINGS));
  private keys: Record<string, number> = {};
  private joyX = 0;
  private joyY = 0;
  private tiltYawRate = 0;
  private tiltPitchDelta = 0;
  private touchDescend = false;
  private sens = 1;
  private qm = 1.25;
  private pr = 1.25;
  private shf = 2;
  private sf = 0;
  private lf = 0;
  private fr = 0;
  private fs = performance.now();
  private fpsText = '';
  private lastTime = performance.now();
  private hudThrottle = 0;

  private spc: Record<string, { n: string; f: () => void }> = {};
  private spellTierMap: Record<string, 1 | 2 | 3 | 4 | 5> = {};
  private keyCaptureCb: ((key: string | null) => void) | null = null;
  private timeZones: TimeZoneEntry[] = [];

  constructor(container: HTMLElement, prefs: GamePrefs, cb: EngineCallbacks) {
    this.container = container;
    this.prefs = prefs;
    this.cb = cb;

    const headlessBrowser = typeof navigator !== 'undefined' && !!navigator.webdriver;
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !headlessBrowser,
        powerPreference: 'default',
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
      });
    }

    this.isSoftwareGl = (() => {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.debug.checkShaderErrors = !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    const initW = Math.max(1, window.innerWidth || this.container.clientWidth || 1);
    const initH = Math.max(1, window.innerHeight || this.container.clientHeight || 1);
    this.camera = new THREE.PerspectiveCamera(70, initW / initH, 0.1, 290);

    const maxAniso = this.isSoftwareGl ? 1 : Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.world = createWorld(maxAniso, this.isSoftwareGl);

    // Studio environment reflections for metallic staff & gold details (skip heavy IBL under SwiftShader)
    if (!this.isSoftwareGl) {
      this.buildEnvironment();
    }

    // GPU-only subtle HDR bloom post-processing for crisp, non-glaring spell edges
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(this.pr);
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(this.world.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.16, 0.2, 0.98);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }

    // Dynamic pooled flash lights for explosive impacts and spell casts
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 18, 1.8);
      this.world.scene.add(l);
      this.flashLights.push({ light: l, life: 0, max: 0.25, peak: 0 });
    }

    // Charge glow at staff tip
    this.chgG = this.world.glowSprite(0xd8c8ff, 0.65);
    this.chgG.visible = false;
    this.world.tip.add(this.chgG);

    // Drill geometry
    const dg = new THREE.ConeGeometry(0.45, 2.4, 20, 24);
    dg.rotateX(Math.PI / 2);
    const dp = dg.attributes.position;
    const dv = new THREE.Vector3();
    for (let i = 0; i < dp.count; i++) {
      dv.fromBufferAttribute(dp, i);
      const th = Math.atan2(dv.y, dv.x);
      const f = 1 + 0.22 * Math.sin(4 * th + dv.z * 7);
      dp.setXYZ(i, dv.x * f, dv.y * f, dv.z);
    }
    dg.computeVertexNormals();
    this.drillGeo = dg;
    [
      this.sphereGeo,
      this.fireGeo,
      this.mudGeo,
      this.iceGeo,
      this.soulBeamCoreGeo,
      this.soulBeamAuraGeo,
      this.emptySwordRootGeo,
      this.swordStreakGeo,
      this.portalPlaneGeo,
      this.stoneGeo,
      this.voidCrescentGeo,
      this.waterOrbRingGeo,
      this.wandBeamGeo,
      this.tailConeGeo,
      this.shockPlaneGeo,
      this.shockTorusGeo,
      this.drillGeo,
    ].forEach((g) => this.sharedGeos.add(g));
    [
      this.sphereGeo,
      this.fireGeo,
      this.mudGeo,
      this.iceGeo,
      this.soulBeamCoreGeo,
      this.soulBeamAuraGeo,
      this.emptySwordRootGeo,
      this.swordStreakGeo,
      this.portalPlaneGeo,
      this.stoneGeo,
      this.voidCrescentGeo,
      this.waterOrbRingGeo,
      this.wandBeamGeo,
      this.tailConeGeo,
      this.shockPlaneGeo,
      this.shockTorusGeo,
      this.drillGeo,
    ].forEach((g) => this.sharedGeos.add(g));

    // Register 23 combo spells
    this.spc = {
      'dark+wind+dark': { n: 'Small black hole', f: () => this.castBlackHole() },
      'water+wind+light': { n: 'Radiant beam', f: () => this.castRadiantBeam() },
      'earth+dark': { n: 'Grave hands', f: () => this.castGraveHands() },
      'fire+wind': { n: 'Flame tornado', f: () => this.castFlameTornado() },
      'earth+water+light': { n: 'Crystal barrier', f: () => this.castCrystalBarrier() },
      'earth+earth': { n: 'Spike field', f: () => this.castSpikes() },
      'earth+earth+wind': { n: 'Rock drill', f: () => this.castRockDrill() },
      'earth+wind+fire': { n: 'Lightning strike', f: () => this.castLightning() },
      'wind+wind+wind': { n: 'Wind burst', f: () => this.castWindBurst() },
      'fire+fire+wind': { n: 'Fire dragon', f: () => this.castDragon() },
      'earth+water': { n: 'Mud attack', f: () => this.castMud() },
      'wind+wind': { n: 'Wind dash', f: () => this.castDash() },
      'earth+earth+earth': { n: 'Stone pillar', f: () => this.castPillar() },
      'fire': { n: 'Fireball', f: () => this.castFireball() },
      'water': { n: 'Water orb', f: () => this.castWaterOrb() },
      'dark': { n: 'Dark orb', f: () => this.castDarkOrb() },
      'fire+water': { n: 'Smoke screen', f: () => this.castSmoke() },
      'fire+water+wind': { n: 'Steam attack', f: () => this.castSteam() },
      'earth+earth+water': { n: 'Tree root attack', f: () => this.castRoots() },
      'water+wind+wind': { n: 'Ice spike', f: () => this.castIce() },
      'dark+dark': { n: 'Shadow blink', f: () => this.castShadowBlink() },
      'fire+light': { n: 'Solar flare', f: () => this.castSolarFlare() },
      'wind+light': { n: 'Sunburst', f: () => this.castSunburst() },
      'wind+wind+light': { n: 'Skylaunch', f: () => this.castSkylaunch() },
      'dark+water+dark': { n: 'Soul drain', f: () => this.castSoulDrain() },
      'light+light+light+light': { n: 'Gate of blades', f: () => this.castGateOfBlades() },
      'dark+dark+dark': { n: 'Shadow clone', f: () => this.castShadowClone() },
      'earth+wind': { n: 'Stone shot', f: () => this.castStoneShot() },
      'dark+wind': { n: 'Void gale', f: () => this.castVoidGale() },
      'dark+wind+fire': { n: 'Cleave', f: () => this.castCleave() },
      'fire+earth+fire+earth': { n: 'Meteor shower', f: () => this.castMeteorShower() },
      'wind+light+water+light': { n: 'Chain lightning', f: () => this.castChainLightning() },
      'water+water+earth+earth': { n: 'Tsunami wave', f: () => this.castTsunamiWave() },
      'light+light+fire+fire': { n: 'Supernova', f: () => this.castSupernova() },
      'dark+dark+earth': { n: 'Abyssal chains', f: () => this.castAbyssalChains() },
      'dark+light+wind': { n: 'Time dilation', f: () => this.castTimeDilation() },
      'dark+earth+wind': { n: 'Gravity slam', f: () => this.castGravitySlam() },
      'dark+light+water': { n: 'Arcane siphon', f: () => this.castArcaneSiphon() },
      'dark+wind+light+fire': { n: 'Echo casting', f: () => this.castEchoCasting() },
      'dark+dark+fire+fire': { n: 'Void cataclysm', f: () => this.castVoidCataclysm() },
      'fire+earth+water': { n: 'Magma Proximity Mines', f: () => this.castMagmaMines() },
      'dark+light+dark': { n: 'Dimensional Swap', f: () => this.castDimensionalSwap() },
      'dark+wind+water': { n: 'Returning Void Chakram', f: () => this.castReturningVoidChakram() },
      // 21 Forbidden 5-Slot Spells
      'fire+fire+fire+fire+fire': { n: 'Inferno Drive', f: () => this.castForbiddenSpell('Inferno Drive') },
      'water+water+water+water+water': { n: 'Leviathan Abyss', f: () => this.castForbiddenSpell('Leviathan Abyss') },
      'earth+earth+earth+earth+earth': { n: 'Tectonic Titan', f: () => this.castForbiddenSpell('Tectonic Titan') },
      'wind+wind+wind+wind+wind': { n: 'Tempest Oblivion', f: () => this.castForbiddenSpell('Tempest Oblivion') },
      'light+light+light+light+light': { n: 'Seraphic Judgment', f: () => this.castForbiddenSpell('Seraphic Judgment') },
      'dark+dark+dark+dark+dark': { n: 'Eclipse Requiem', f: () => this.castForbiddenSpell('Eclipse Requiem') },
      'fire+water+earth+wind+dark': { n: 'Primordial Rift', f: () => this.castForbiddenSpell('Primordial Rift') },
      'light+fire+wind+water+earth': { n: 'Astral Convergence', f: () => this.castForbiddenSpell('Astral Convergence') },
      'fire+fire+earth+dark+fire': { n: 'Crimson Hellfire Meteor', f: () => this.castForbiddenSpell('Crimson Hellfire Meteor') },
      'water+water+wind+dark+dark': { n: 'Frozen Void Prison', f: () => this.castForbiddenSpell('Frozen Void Prison') },
      'earth+wind+light+wind+light': { n: 'Thunderstorm Monolith', f: () => this.castForbiddenSpell('Thunderstorm Monolith') },
      'light+light+fire+wind+fire': { n: 'Solar Cataclysm', f: () => this.castForbiddenSpell('Solar Cataclysm') },
      'water+wind+water+earth+fire': { n: 'Maelstrom Calamity', f: () => this.castForbiddenSpell('Maelstrom Calamity') },
      'dark+light+dark+earth+dark': { n: 'Abyssal Gatekeeper', f: () => this.castForbiddenSpell('Abyssal Gatekeeper') },
      'light+dark+wind+dark+light': { n: 'Chrono Collapse', f: () => this.castForbiddenSpell('Chrono Collapse') },
      'fire+earth+fire+earth+fire': { n: 'Magma Colossus', f: () => this.castForbiddenSpell('Magma Colossus') },
      'water+wind+earth+water+wind': { n: 'Frostfang Cataclysm', f: () => this.castForbiddenSpell('Frostfang Cataclysm') },
      'light+fire+wind+earth+light': { n: 'Judgment of the Thousand Swords', f: () => this.castForbiddenSpell('Judgment of the Thousand Swords') },
      'dark+fire+dark+water+dark': { n: 'Bloodmoon Oblivion', f: () => this.castForbiddenSpell('Bloodmoon Oblivion') },
      'wind+light+fire+water+dark': { n: 'Stormcrown Singularity', f: () => this.castForbiddenSpell('Stormcrown Singularity') },
      'water+earth+wind+light+dark': { n: 'Meteoric', f: () => this.castForbiddenSpell('Meteoric') },
      // 6 Channeling & Ritual 4-Slot Spells
      'fire+fire+fire+fire': { n: 'Ritual of the Pyre', f: () => this.castRitualDirect('fire+fire+fire+fire') },
      'water+water+water+water': { n: 'Ritual of the Tides', f: () => this.castRitualDirect('water+water+water+water') },
      'earth+earth+earth+earth': { n: 'Ritual of the Bastion', f: () => this.castRitualDirect('earth+earth+earth+earth') },
      'wind+wind+wind+wind': { n: 'Ritual of the Gale', f: () => this.castRitualDirect('wind+wind+wind+wind') },
      'light+light+earth+light': { n: 'Ritual of Dawn', f: () => this.castRitualDirect('light+light+earth+light') },
      'dark+dark+dark+dark': { n: 'Ritual of the Eclipse', f: () => this.castRitualDirect('dark+dark+dark+dark') },
    };
    for (const [comboKey, entry] of Object.entries(this.spc)) {
      const slotCount = comboKey.split('+').length;
      const tier = (isForbiddenSpell(entry.n) || getRitualSpec(comboKey) ? 5 : Math.min(5, Math.max(1, slotCount))) as 1 | 2 | 3 | 4 | 5;
      this.spellTierMap[entry.n] = tier;
    }

    // Ambient arena animations
    this.fx.push(() => {
      const nowS = performance.now() * 0.001;
      this.world.flames.forEach((f) => {
        const k = 1 + Math.sin(nowS * 9 + f[2] * 2) * 0.12 + Math.sin(nowS * 17 + f[2]) * 0.08;
        f[0].scale.set(1.5 * k, 2 * k, 1);
        f[1].scale.set(0.7 * k, 1.1 * k, 1);
      });
      this.world.banners.forEach((b, i) => {
        b.rotation.x = Math.sin(nowS * 1.4 + i) * 0.06;
      });
      return false;
    });

    this.kb = { ...DEFAULT_KEY_BINDINGS, ...(prefs.kb || {}) };
    this.rebuildKeys();
    this.applyPrefs(prefs);
    this.world.buildStaff(prefs.ws | 0);

    this.handleResize();
    this.bindEvents();

    this.scheduleNextTick();
  }

  private buildEnvironment(): void {
    if (this.isSoftwareGl) return;
    const gl = this.renderer.getContext();
    if (this.contextLost || gl.isContextLost()) return;
    if (this.envTarget) {
      this.envTarget.dispose();
      this.envTarget = null;
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.world.scene.environment = this.envTarget.texture;
    this.world.scene.environmentIntensity = 0.94;
    roomEnv.dispose();
    pmrem.dispose();
  }

  private rebuildKeys(): void {
    this.krev = {};
    (Object.keys(this.kb) as (keyof KeyBindings)[]).forEach((a) => {
      this.krev[this.kb[a]] = DEFAULT_KEY_BINDINGS[a];
    });
  }

  public setKeyBindings(next: KeyBindings): void {
    this.kb = { ...next };
    this.rebuildKeys();
  }

  public setKeyCapture(cb: ((key: string | null) => void) | null): void {
    this.keyCaptureCb = cb;
  }

  public applyPrefs(prefs: GamePrefs): void {
    this.prefs = prefs;
    const q = prefs.q ?? 2;
    const shadowsOn = !!prefs.sh && q > 0 && !this.isSoftwareGl;
    const maxDpr = Math.min(2.5, Math.max(window.devicePixelRatio || 1, 1.5));
    this.qm = this.isSoftwareGl ? 1 : [0.9, 1.35, maxDpr][q];
    this.shf = [2, 2, 1][q];
    const ms = [1024, 1536, 2048][q];

    if (this.world.pl.shadow.mapSize.x !== ms) {
      this.world.pl.shadow.mapSize.set(ms, ms);
      if (this.world.pl.shadow.map) {
        this.world.pl.shadow.map.dispose();
        this.world.pl.shadow.map = null;
      }
    }
    if (this.world.pl.castShadow !== shadowsOn) {
      this.world.pl.castShadow = shadowsOn;
      this.world.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
      });
    }
    this.world.grassGroup.visible = !!prefs.gr;
    this.world.grassBase.count = this.isSoftwareGl ? 350 : [4500, 8500, 12000][q];
    this.sens = prefs.sens || 1;
    if (this.pr !== this.qm || this.isSoftwareGl) {
      this.pr = this.qm;
      this.handleResize();
    }
    sound.setVolume(prefs.vol ?? 0.75);
    sound.setMuted(!!prefs.mute);
  }

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth || this.container.clientWidth || 1);
    const h = Math.max(1, window.innerHeight || this.container.clientHeight || 1);
    const dpr = this.isSoftwareGl ? 0.65 : this.pr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.bloomPass?.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    sound.unlock();
    const rawKey = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (this.keyCaptureCb) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (
        rawKey !== 'Escape' &&
        !['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock'].includes(rawKey)
      ) {
        this.keyCaptureCb(rawKey);
      } else {
        this.keyCaptureCb(null);
      }
      return;
    }

    const mapped = this.krev[rawKey] ?? (this.kdk.has(rawKey) ? undefined : rawKey);
    if (!mapped) return;

    this.keys[mapped] = 1;

    if (mapped === 'Escape') {
      this.cb.onPauseToggle();
      return;
    }

    if (!this.run) return;
    if (this.isMpDead()) return;

    if (mapped === ' ') {
      if (!e.repeat) this.dj = true;
      return;
    }
    const elMap: Record<string, ElementKey> = {
      '1': 'fire',
      '2': 'wind',
      '3': 'water',
      '4': 'earth',
      '5': 'light',
      '6': 'dark',
    };
    if (elMap[mapped]) {
      if (!e.repeat) this.storeElement(elMap[mapped]);
      return;
    }
    if (mapped === 'r' && !e.repeat) {
      this.startCharge();
    } else if (mapped === 'f') {
      if (this.fly.t > 0) this.dragonFire();
      else this.faceTarget();
    } else if (mapped === 't' && !e.repeat) {
      this.cycleStaff();
    } else if (mapped === 'v' && !e.repeat) {
      this.toggleAim();
    } else if ((mapped === 'x' || mapped === 'Backspace') && !e.repeat) {
      this.clearQueue();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const rawKey = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const mapped = this.krev[rawKey] ?? (this.kdk.has(rawKey) ? undefined : rawKey);
    if (!mapped) return;
    this.keys[mapped] = 0;
    if (mapped === 'r') {
      this.endCharge();
    }
  };

  private isMobileControls(): boolean {
    const mode = (this.prefs as unknown as { deviceMode?: string }).deviceMode;
    if (mode === 'mobile') return true;
    if (mode === 'computer') return false;
    return window.innerWidth <= 1024;
  }

  private onPointerDown = (e: PointerEvent): void => {
    sound.unlock();
    if (e.target === this.renderer.domElement) {
      const isMobile = this.isMobileControls();
      const rotateDeadzoneX =
        e.clientY > window.innerHeight * 0.35 ? window.innerWidth * 0.48 : window.innerWidth * 0.4;
      if ((isMobile || e.pointerType === 'touch') && e.clientX < rotateDeadzoneX) {
        return;
      }
      if (!this.drag) {
        this.drag = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          active: !isMobile && e.pointerType !== 'touch',
        };
      }
      if (e.button === 0 && this.run && !this.isMpDead() && (this.localGate || this.localVoidGale || this.queue.join('+') === 'water')) {
        if (!this.pointerClick) {
          this.pointerClick = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, button: e.button };
        }
      } else if (!this.pointerClick) {
        this.pointerClick = null;
      }
      if (e.button === 2) {
        this.rightMouseAim = true;
        this.emitHud();
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (
      this.pointerClick &&
      e.pointerId === this.pointerClick.id &&
      Math.hypot(e.clientX - this.pointerClick.x, e.clientY - this.pointerClick.y) > 6
    ) {
      this.pointerClick.moved = true;
    }
    if (this.drag && e.pointerId === this.drag.id && this.run) {
      const isMobile = this.isMobileControls();
      if ((isMobile || e.pointerType === 'touch') && e.clientX < window.innerWidth * 0.4) {
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
        return;
      }
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (!this.drag.active) {
        if (Math.hypot(dx, dy) < 4) return;
        this.drag.active = true;
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
        return;
      }
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        this.pyaw -= dx * 0.0045 * (this.aimMode ? 0.6 : 1) * this.sens;
        this.apt = Math.max(-0.6, Math.min(0.8, this.apt - dy * 0.003 * this.sens));
      }
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const matchesClick = this.pointerClick && e.pointerId === this.pointerClick.id;
    const cleanClick =
      e.type !== 'pointercancel' &&
      matchesClick &&
      !this.pointerClick!.moved &&
      this.pointerClick!.button === 0 &&
      e.button === 0 &&
      e.target === this.renderer.domElement;
    if (matchesClick) {
      this.pointerClick = null;
    }
    if (this.drag && e.pointerId === this.drag.id) {
      this.drag = null;
    }
    if (e.button === 2) {
      this.rightMouseAim = false;
      this.emitHud();
    }
    if (cleanClick && this.run && !this.isMpDead()) {
      if (this.localGate) {
        this.fireGateOfBlades();
      } else if (this.localVoidGale) {
        this.fireVoidGaleSlice();
      } else if (this.queue.join('+') === 'water') {
        this.waterOrbDirectFire = false;
        this.waterOrbChargePower = 0;
        this.release();
      }
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  public addCameraLookDelta(dx: number, dy: number): void {
    if (!this.run) return;
    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      this.pyaw -= dx * 0.0045 * (this.aimMode ? 0.6 : 1) * this.sens;
      this.apt = Math.max(-0.6, Math.min(0.8, this.apt - dy * 0.003 * this.sens));
    }
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private onContextRestored = (): void => {
    if (this.destroyed) return;
    this.contextLost = false;
    this.world.pl.shadow.map = null;
    this.envTarget = null;
    this.buildEnvironment();
    this.world.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
    });
    this.renderer.shadowMap.needsUpdate = true;
    this.handleResize();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private clearGates(): void {
    this.clearCleavePreview();
    this.clearWaterOrbPreview();
    if (this.localGate) {
      this.localGate.cancel();
      this.localGate = null;
    }
    for (const g of this.remoteGates.values()) g.cancel();
    this.remoteGates.clear();
    if (this.localVoidGale) {
      this.localVoidGale.cancel();
      this.localVoidGale = null;
    }
    for (const vg of this.remoteVoidGales.values()) vg.cancel();
    this.remoteVoidGales.clear();
    for (const wo of this.localWaterOrbs) wo.cancel();
    this.localWaterOrbs = [];
    for (const wo of this.remoteWaterOrbs) wo.cancel();
    this.remoteWaterOrbs = [];
    for (const mine of this.activeMagmaMines) mine.cancel();
    this.activeMagmaMines = [];
  }

  private clearWaveEnemies(): void {
    for (const we of this.waveEnemies) {
      if (we.sniperLine) this.disposeSniperLine(we.sniperLine);
      we.sniperLine = null;
      we.rig.dispose();
    }
    this.waveEnemies = [];
    this.clearArenaHazards();
  }

  private clearStuckSwords(): void {
    for (const s of this.stuckSwords) {
      this.disposeSwordVisual(s.root);
    }
    this.stuckSwords = [];
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.castTimer !== null) {
      clearTimeout(this.castTimer);
      this.castTimer = null;
    }
    if (this.mpEndTimer !== null) {
      clearTimeout(this.mpEndTimer);
      this.mpEndTimer = null;
    }
    this.hcClear();
    this.clearGates();
    this.clearWaveEnemies();
    this.clearStuckSwords();
    this.clearClashState();
    this.cancelActiveRitual(true);
    this.clearRemoteRituals();
    this.leaveMultiplayer();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    sound.stopBeam();
    sound.stopCharge();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    if (this.envTarget) {
      this.envTarget.dispose();
      this.envTarget = null;
    }
    this.sphereGeo.dispose();
    this.fireGeo.dispose();
    this.mudGeo.dispose();
    this.iceGeo.dispose();
    this.soulBeamCoreGeo.dispose();
    this.soulBeamAuraGeo.dispose();
    this.emptySwordRootGeo.dispose();
    this.swordStreakGeo.dispose();
    this.portalPlaneGeo.dispose();
    this.stoneGeo.dispose();
    this.voidCrescentGeo.dispose();
    this.waterOrbRingGeo.dispose();
    this.wandBeamGeo.dispose();
    this.tailConeGeo.dispose();
    this.shockPlaneGeo.dispose();
    this.shockTorusGeo.dispose();
    this.drillGeo.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // Public Controls
  private spawnWave(wave: number): void {
    this.clearWaveEnemies();
    this.waveNum = wave;
    this.waveClearTimer = 0;
    this.waveEvent = getWaveEventForWave(wave);
    this.waveHazardCd = this.waveEvent ? 2.4 : 99;

    const composition = getWaveComposition(wave);
    const hasBoss = composition.some((tpl) => tpl.role === 'champion');
    this.waveTotal = composition.length;
    const hpMult = 1 + (wave - 1) * 0.14;
    const camPos = this.world.camGroup.position;

    for (let i = 0; i < composition.length; i++) {
      const tpl = composition[i];
      const isBoss = tpl.role === 'champion';
      const maxHp = Math.round(tpl.baseHp * hpMult);
      const maxShieldHp = tpl.shieldHp > 0 ? Math.round(tpl.shieldHp * (1 + (wave - 1) * 0.1)) : 0;
      const rig = this.world.createWaveEnemyRig(tpl.accent, isBoss, tpl.role);

      const spreadAng = -Math.PI / 2 + (i - (composition.length - 1) / 2) * 0.62;
      const radius = tpl.role === 'sniper' ? 13.8 : 10.5 + (i % 2) * 3.0;
      let sx = Math.cos(spreadAng) * radius;
      let sz = Math.sin(spreadAng) * radius;
      const distToPlayer = Math.hypot(sx - camPos.x, sz - camPos.z);
      if (distToPlayer < 6.5) {
        const pushAng = Math.atan2(sz - camPos.z, sx - camPos.x);
        sx = camPos.x + Math.cos(pushAng) * 8.5;
        sz = camPos.z + Math.sin(pushAng) * 8.5;
        const cl = Math.hypot(sx, sz);
        if (cl > 17.5) {
          sx *= 17.5 / cl;
          sz *= 17.5 / cl;
        }
      }
      rig.root.position.set(sx, 0, sz);
      rig.root.rotation.y = Math.atan2(camPos.x - sx, camPos.z - sz);

      this.blast(new THREE.Vector3(sx, 0.2, sz), tpl.accent, 0.55, 4.2, true);
      this.burst(tpl.accent, new THREE.Vector3(sx, 1.4, sz), 10, 6, 0.85);

      this.waveEnemies.push({
        id: `wave_${wave}_${this.waveSeq++}`,
        name: tpl.name,
        role: tpl.role,
        hp: maxHp,
        maxHp,
        shieldHp: maxShieldHp,
        maxShieldHp,
        speed: tpl.speed + Math.min(1.4, wave * 0.08),
        shootCd: tpl.role === 'sniper' ? 2.4 + rnd() * 0.9 : 1.4 + i * 0.45 + rnd() * 0.8,
        dmg: tpl.dmg + Math.floor((wave - 1) / 3) * 2,
        projCol: tpl.col,
        hitKind: tpl.hitKind,
        isBoss,
        rig,
        liftY: 0,
        flash: 0,
        strafePhase: rnd() * Math.PI * 2,
        walkPhase: rnd() * Math.PI * 2,
        walkAmp: 0,
        knockVel: new THREE.Vector3(),
        status: createRuntimeStatus(),
        dashCd: tpl.role === 'dasher' ? 2.4 + rnd() * 1.6 : 99,
        dashTimer: 0,
        dashDirX: 0,
        dashDirZ: 0,
        sniperTelegraph: 0,
        sniperAimPos: new THREE.Vector3(),
        sniperLine: null,
      });
    }

    if (this.waveEvent) {
      this.say(`Wave ${wave} · ${this.waveEvent.name}!`, 2100);
      this.cb.onScreenFlash(this.waveEvent.colorCss, 0.18);
      triggerHaptic('phase');
    } else if (hasBoss) {
      this.say(`Wave ${wave} — Arcane Champion!`, 1800);
    } else {
      this.say(`Wave ${wave}`, 1600);
    }
    this.cb.onWaveReached?.(wave);
    this.emitHud();
  }

  public startMode(m: GameMode): void {
    sound.unlock();
    if (m !== 'multiplayer') {
      this.leaveMultiplayer();
    }
    if (this.mpEndTimer !== null) {
      clearTimeout(this.mpEndTimer);
      this.mpEndTimer = null;
    }
    this.duelWinDelay = 0;
    this.duelFinisherPending = false;
    this.finisherSlowMo = 0;
    this.hitStopTimer = 0;
    this.activeGroundScars = 0;
    this.enemyKnockVel.set(0, 0, 0);
    this.enemyKnockOffset.set(0, 0, 0);
    this.lastGateFinisherCastId = '';
    this.clearGates();
    this.clearWaveEnemies();
    this.clearStuckSwords();
    this.world.resetArenaProps();
    this.mode = m;
    this.world.camGroup.position.set(0, 1.6, 8);
    this.pyaw = 0;
    this.apt = 0;
    this.rightMouseAim = false;
    this.vToggleAim = false;
    this.pendingReleaseAim = false;
    this.jy = 0;
    this.vy = 0;
    this.fly.t = 0;
    this.fly.g = false;
    this.fly.b = m === 'multiplayer' ? OPEN_WORLD_RADIUS : OFFLINE_ARENA_RADIUS;
    this.dsh.t = 0;
    this.joyX = 0;
    this.joyY = 0;
    this.tiltYawRate = 0;
    this.tiltPitchDelta = 0;
    this.touchDescend = false;
    this.queue = [];
    this.shield = 0;
    this.pyrePowerUntil = 0;
    this.zephyrHasteUntil = 0;
    this.cancelActiveRitual(true);
    this.clearRemoteRituals();
    this.ultCdUntil = 0;
    this.forbiddenCdUntil = 0;
    this.shake = 0;
    this.castFovKick = 0;
    this.holdT = 0;
    this.dph = 0;
    this.enemyLiftY = 0;
    this.localBoundUntil = 0;
    this.timeZones = [];
    this.enemyStatus = createRuntimeStatus();
    this.enemyFireShotToggle = false;
    this.bossShotSeq = 0;
    this.bossBeamCd = 9.5;
    this.bossPhase = 1;
    this.bossHazardCd = 6.5;
    this.bossRingSeq = 0;
    this.waveEvent = null;
    this.clearArenaHazards();
    this.applyBossPhaseVisuals(1, true);
    this.clearClashState();
    this.localStatusUntil = createEmptyStatusMap();
    this.remoteStatusUntil = createEmptyStatusMap();
    const mpHp = this.mp?.settings?.maxHp || MULTIPLAYER_MAX_HP;
    this.php = m === 'multiplayer' ? mpHp : this.getLocalMaxHp();
    this.ebcd = 2.5;
    this.proj.splice(0).forEach((p) => {
      this.detachRibbonTrail(p);
      if (p.stickOnGround || p.disposeVisual) this.disposeSwordVisual(p.m);
      else this.world.scene.remove(p.m);
    });
    this.clearRibbonTrails();
    this.world.en.visible = m === 'practice' || m === 'duel';
    this.world.en.scale.setScalar(1);
    this.world.practiceDummy.visible = m === 'practice';
    this.world.bossHuman.root.visible = m === 'duel';
    this.world.bossCrown.visible = m === 'duel';
    this.world.remoteRigs.forEach((rig) => {
      rig.root.visible = false;
    });

    if (m === 'multiplayer') {
      this.emax = this.ehp = mpHp;
    } else if (m === 'duel') {
      this.emax = this.ehp = 400;
    } else if (m === 'wave') {
      this.waveNum = 1;
      this.waveTotal = 0;
      this.waveKills = 0;
      this.waveClearTimer = 0;
      this.emax = this.ehp = 100;
      this.spawnWave(1);
    } else {
      this.emax = this.ehp = 120;
    }

    this.paused = false;
    this.run = true;
    this.emitHud();
  }

  public startMultiplayer(opts: {
    action: 'quick' | 'create' | 'join';
    mode?: OnlineModeType;
    roomCode?: string;
    name: string;
    settings?: Partial<RoomSettings>;
  }): void {
    sound.unlock();
    this.leaveMultiplayer();
    const modeType: OnlineModeType = opts.mode === '2v2' ? '2v2' : '1v1';
    const initialSettings =
      opts.action === 'create'
        ? sanitizeRoomSettings(opts.settings, false)
        : createDefaultRoomSettings(opts.action === 'quick');
    this.onlineModeType = modeType;
    this.mp = {
      phase: 'connecting',
      modeType,
      roomCode: opts.roomCode || '',
      hostId: '',
      settings: initialSettings,
      playerId: '',
      playerName: opts.name || 'Mage',
      myTeam: 0,
      opponentName: null,
      opponentHp: initialSettings.maxHp,
      opponentMaxHp: initialSettings.maxHp,
      opponentShield: 0,
      countdown: 0,
      roundNumber: 1,
      totalRounds: initialSettings.rounds,
      teamScores: [0, 0],
      lastRoundWinnerTeam: null,
      lastRoundFinisher: undefined,
      rematchReady: false,
      opponentRematch: false,
      pingMs: null,
      error: null,
      players: [],
    };
    this.startMode('multiplayer');
    this.lastMpCountdown = -1;
    this.emitHud();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.sendWs({
        type: 'join',
        action: opts.action,
        mode: modeType,
        roomCode: opts.roomCode,
        name: opts.name,
        ...(opts.action === 'create' && opts.settings ? { settings: initialSettings } : {}),
      });
      this.pingTimer = window.setInterval(() => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
          this.pingSentAt = performance.now();
          this.sendWs({ type: 'ping', t: this.pingSentAt });
        }
      }, 4000);
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      try {
        const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
        this.handleServerMsg(msg);
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.ws = null;
      if (this.mode === 'multiplayer' && this.mp.phase !== 'idle' && this.mp.phase !== 'ended') {
        this.mp.error = 'Disconnected from duel server.';
        this.mp.phase = 'idle';
        this.emitHud();
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.mp.error = 'Unable to connect to multiplayer server.';
      this.mp.phase = 'idle';
      this.emitHud();
    };
  }

  public requestRematch(): void {
    if (this.mode !== 'multiplayer' || !this.ws) return;
    this.mp.rematchReady = true;
    this.sendWs({ type: 'rematch' });
    this.emitHud();
  }

  public updateRoomSettings(settings: Partial<RoomSettings>): void {
    if (this.mode !== 'multiplayer' || !this.ws) return;
    if (this.mp.phase !== 'waiting' || (this.mp.hostId && this.mp.hostId !== this.mp.playerId)) return;
    this.sendWs({ type: 'update_room_settings', settings });
  }

  public leaveMultiplayer(): void {
    if (this.mpEndTimer !== null) {
      clearTimeout(this.mpEndTimer);
      this.mpEndTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.remoteState.connected = false;
    this.remoteState.beamActive = false;
    this.remotePlayers.clear();
    this.remoteBeamsStopAll();
    this.clearRemoteRituals();
    this.clearGates();
    this.world.remoteRigs.forEach((rig) => {
      rig.root.visible = false;
    });
    this.mp.phase = 'idle';
    this.mp.roomCode = '';
    this.mp.hostId = '';
    this.mp.settings = createDefaultRoomSettings(false);
    this.mp.roundNumber = 1;
    this.mp.totalRounds = 1;
    this.mp.teamScores = [0, 0];
    this.mp.lastRoundWinnerTeam = null;
    this.mp.lastRoundFinisher = undefined;
    this.mp.opponentName = null;
    this.mp.rematchReady = false;
    this.mp.opponentRematch = false;
    this.mp.players = [];
    this.mp.error = null;
  }

  private sendWs(msg: ClientWsMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private nextCastId(): string {
    this.castSeq += 1;
    return `${this.mp.playerId.slice(0, 6) || 'p'}_${Date.now().toString(36)}_${this.castSeq}`;
  }

  public pause(): void {
    if (!this.run) return;
    if (this.mode === 'multiplayer') return; // online matches don't pause simulation
    this.run = false;
    this.paused = true;
    this.joyX = 0;
    this.joyY = 0;
    this.tiltYawRate = 0;
    this.tiltPitchDelta = 0;
    this.touchDescend = false;
    this.drag = null;
    this.pointerClick = null;
    this.rightMouseAim = false;
    this.pendingReleaseAim = false;
    sound.stopBeam();
    sound.stopCharge();
    this.chOn = false;
    this.cancelActiveRitual(true);
    this.rbStop();
    this.hcClear();
  }

  public resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.run = true;
    this.lastTime = performance.now();
  }

  public stopToMenu(): void {
    if (this.mpEndTimer !== null) {
      clearTimeout(this.mpEndTimer);
      this.mpEndTimer = null;
    }
    this.duelWinDelay = 0;
    this.duelFinisherPending = false;
    this.finisherSlowMo = 0;
    this.lastGateFinisherCastId = '';
    this.clearGates();
    this.clearWaveEnemies();
    this.clearStuckSwords();
    this.clearClashState();
    this.leaveMultiplayer();
    this.run = false;
    this.paused = false;
    this.joyX = 0;
    this.joyY = 0;
    this.tiltYawRate = 0;
    this.tiltPitchDelta = 0;
    this.touchDescend = false;
    this.drag = null;
    this.pointerClick = null;
    this.rightMouseAim = false;
    this.vToggleAim = false;
    this.pendingReleaseAim = false;
    sound.stopBeam();
    sound.stopCharge();
    this.chOn = false;
    this.cancelActiveRitual(true);
    this.clearRemoteRituals();
    this.rbStop();
    this.hcClear();
    this.castFovKick = 0;
    this.shake = 0;
    this.queue = [];
    this.world.en.visible = true;
    this.world.en.scale.setScalar(1);
    this.world.remoteRigs.forEach((rig) => {
      rig.root.visible = false;
    });
  }

  public setMasteryBonuses(bonuses: MasteryBonuses): void {
    const prevBonus = this.masteryBonuses.maxHpBonus;
    this.masteryBonuses = bonuses;
    if (this.mode !== 'multiplayer') {
      const nextMax = this.getLocalMaxHp();
      const diff = bonuses.maxHpBonus - prevBonus;
      if (diff !== 0) {
        this.php = Math.max(1, Math.min(nextMax, this.php + diff));
      } else {
        this.php = Math.min(nextMax, this.php);
      }
      this.emitHud();
    }
  }

  private getLocalMaxHp(): number {
    return this.mode === 'multiplayer'
      ? this.mp.settings.maxHp || MULTIPLAYER_MAX_HP
      : 100 + this.masteryBonuses.maxHpBonus;
  }

  public storeElement(k: ElementKey): void {
    if (!this.run || this.isMpDead()) return;
    sound.unlock();
    if (this.queue.length >= 5) this.queue.shift();
    this.queue.push(k);
    sound.playStore(k);
    const col = ELEMENT_META[k].hex;
    this.world.tg2.material.color.set(col);
    (this.world.tip.material as THREE.MeshStandardMaterial).emissive.set(col);
    this.spark(col, this.world.tip.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(), 0.3, 0.5);
    this.emitHud();
  }

  public clearQueue(): void {
    if (!this.queue.length) return;
    this.queue = [];
    this.clearCleavePreview();
    sound.playClear();
    this.emitHud();
  }

  public startCharge(fromButton = false): void {
    if (!this.run || this.isMpDead()) return;
    if (
      this.mode === 'multiplayer' &&
      (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended')
    ) {
      return;
    }
    if (this.activeRitual || this.chOn || this.pendingReleaseAim) return;
    sound.unlock();
    if (!this.queue.length) {
      if (fromButton) {
        this.pendingReleaseAim = true;
        this.emitHud();
        return;
      }
      this.release();
      return;
    }
    const queueKey = this.queue.join('+');
    const cc = this.spc[queueKey];
    if (this.mode === 'multiplayer') {
      if (!this.mp.settings.allowForbidden && isForbiddenComboKey(queueKey)) {
        sound.playFizzle();
        this.say('Forbidden spells are disabled in this room', 1600);
        return;
      }
      if (!this.mp.settings.allowDragonFlight && isDragonComboKey(queueKey)) {
        sound.playFizzle();
        this.say('Dragon Flight is disabled in this room', 1600);
        return;
      }
    }
    if (cc && this.isLocalSilenced() && SigilDuelEngine.SILENCE_BLOCKED.has(cc.n)) {
      sound.playFizzle();
      this.say('Silenced — beams, rituals & forbidden spells blocked!');
      return;
    }
    if (cc && cc.n === 'Cleave' && (!this.localVoidGale || this.localVoidGale.remaining < 3)) {
      sound.playFizzle();
      this.say('Cleave requires Void gale with all 3 orbs');
      return;
    }
    if (cc && isForbiddenSpell(cc.n) && performance.now() < this.forbiddenCdUntil) {
      sound.playFizzle();
      const rem = Math.ceil((this.forbiddenCdUntil - performance.now()) / 1000);
      this.say(`Forbidden sigil recharging (${rem}s)`);
      return;
    }
    const ritualSpec = getRitualSpec(queueKey);
    if (ritualSpec) {
      if (this.mode === 'multiplayer' && !this.mp.settings.allowRituals) {
        sound.playFizzle();
        this.say('Ritual spells are disabled in this room', 1600);
        return;
      }
      if (this.jy > 0.25 || this.fly.t > 0) {
        sound.playFizzle();
        this.say('Rituals require solid ground');
        return;
      }
      if (this.mode === 'multiplayer' && performance.now() < this.localBoundUntil) {
        sound.playFizzle();
        this.say('Bound — cannot begin Ritual!');
        return;
      }
      this.startActiveRitual(ritualSpec);
      return;
    }
    this.chOn = true;
    this.chTime = 0;
    this.chStartMs = performance.now();
    sound.startCharge(cc?.n);
    if (cc && cc.n === 'Cleave') {
      this.say('Charging Cleave...');
      this.hcUpdate(0.016);
    } else if (cc && cc.n === 'Water orb') {
      this.say('Charging Water orb...');
      this.hcUpdate(0.016);
    } else if (cc && cc.n === 'Inferno Drive') {
      this.say('Forging Inferno Drive — release to throw!');
      this.hcUpdate(0.016);
    } else if (cc && cc.n === 'Meteoric') {
      this.say('Meteoric!');
    }
    this.emitHud();
  }

  public endCharge(): void {
    const wasPendingEmptyRelease = this.pendingReleaseAim;
    this.pendingReleaseAim = false;
    if (this.activeRitual) {
      this.cancelActiveRitual(false, 'Ritual canceled');
      this.emitHud();
      return;
    }
    if (wasPendingEmptyRelease && !this.chOn) {
      this.release();
      this.emitHud();
      return;
    }
    if (!this.chOn) {
      return;
    }
    const cc = this.spc[this.queue.join('+')];
    const heldBeam = Boolean(this.rb) || (this.chTime > 0.2 && cc && (cc.n === 'Radiant beam' || cc.n === 'Meteoric'));
    const cleaveHold =
      cc && cc.n === 'Cleave' && this.localVoidGale && this.localVoidGale.remaining === 3
        ? Math.min(1, this.chTime / 0.85)
        : 0;
    const isWaterOrb = Boolean(cc && cc.n === 'Water orb');
    const waterHoldSec = isWaterOrb ? Math.max(this.chTime, (performance.now() - this.chStartMs) / 1000) : 0;
    const waterHoldDirect = isWaterOrb && waterHoldSec > 0.22;
    const waterHoldPower = waterHoldDirect ? Math.min(1, waterHoldSec / 1.0) : 0;
    const isInfernoDrive = Boolean(cc && cc.n === 'Inferno Drive');
    const infernoHoldSec = isInfernoDrive ? Math.max(this.chTime, (performance.now() - this.chStartMs) / 1000) : 0;
    const infernoPower = isInfernoDrive ? Math.min(1, Math.max(0.15, infernoHoldSec / 1.1)) : 0;
    const infernoStartPos =
      isInfernoDrive && this.infernoDriveHold ? this.infernoDriveHold.rig.group.position.clone() : null;
    this.chOn = false;
    this.chTime = 0;
    this.chStartMs = 0;
    this.chgG.visible = false;
    this.hcClear();
    sound.stopCharge();
    if (heldBeam) {
      this.rbStop();
      this.queue = [];
    } else {
      this.cleaveChargePower = cleaveHold;
      this.waterOrbDirectFire = waterHoldDirect;
      this.waterOrbChargePower = waterHoldPower;
      this.infernoDriveChargePower = infernoPower;
      this.infernoDriveLaunchPos = infernoStartPos;
      this.release();
      this.cleaveChargePower = 0;
      this.waterOrbDirectFire = false;
      this.waterOrbChargePower = 0;
      this.infernoDriveChargePower = 0;
      this.infernoDriveLaunchPos = null;
    }
    this.emitHud();
  }

  public jumpPress(): void {
    sound.unlock();
    if (!this.run || this.isMpDead()) return;
    this.keys[' '] = 1;
    this.dj = true;
    setTimeout(() => {
      if (!this.destroyed) this.keys[' '] = 0;
    }, 120);
  }

  public setJoystickInput(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0));
    this.joyY = Math.max(-1, Math.min(1, Number.isFinite(y) ? y : 0));
  }

  public setTiltControl(yawRate: number, pitchDelta = 0): void {
    this.tiltYawRate = Number.isFinite(yawRate) ? yawRate : 0;
    if (Number.isFinite(pitchDelta) && pitchDelta !== 0) {
      this.tiltPitchDelta = Math.max(-0.5, Math.min(0.5, this.tiltPitchDelta + pitchDelta));
    }
  }

  public resetAimPitch(): void {
    this.apt = 0;
    this.tiltYawRate = 0;
    this.tiltPitchDelta = 0;
  }

  public setTouchFlyClimb(up: boolean, down: boolean): void {
    this.keys[' '] = up ? 1 : 0;
    this.touchDescend = down;
  }

  public toggleAim(): void {
    if (!this.run) return;
    this.vToggleAim = !this.vToggleAim;
    this.emitHud();
  }

  private isMpDead(): boolean {
    return this.mode === 'multiplayer' && this.mp.phase === 'active' && this.php <= 0;
  }

  private isLocalSilenced(): boolean {
    return this.mode === 'multiplayer' && this.localStatusUntil.silenced > Date.now();
  }

  private healLocalPlayer(amount: number, color = '#34d399', flashOpacity = 0.08): void {
    if (this.mode === 'multiplayer' || amount <= 0) return;
    const effAmount = Math.max(1, Math.round(amount * this.masteryBonuses.healingMult));
    this.php = Math.min(this.getLocalMaxHp(), this.php + effAmount);
    if (flashOpacity > 0) this.cb.onScreenFlash(color, flashOpacity);
    this.cb.onDamagePop(window.innerWidth * 0.25, window.innerHeight * 0.14, effAmount, color, `+${effAmount} HP`);
    this.emitHud();
  }

  private sameSide(ownA: number, ownB: number): boolean {
    return (ownA === 0) === (ownB === 0);
  }

  private getActiveTargets(): ActiveTarget[] {
    if (this.mode === 'multiplayer') {
      const list: ActiveTarget[] = [];
      for (const rp of this.remotePlayers.values()) {
        if (rp.team !== this.myTeam && rp.hp > 0) {
          list.push({
            id: rp.id,
            name: rp.name,
            pos: rp.rig.root.position,
            height: 1.5,
            radius: 1.3,
            hp: rp.hp,
            maxHp: rp.maxHp,
            remotePlayer: rp,
          });
        }
      }
      return list;
    }
    if (this.mode === 'wave') {
      return this.waveEnemies
        .filter((we) => we.hp > 0)
        .map((we) => ({
          id: we.id,
          name: we.name,
          pos: we.rig.root.position,
          height: we.isBoss ? 1.85 : 1.45,
          radius: we.isBoss ? 1.55 : 1.2,
          hp: we.hp,
          maxHp: we.maxHp,
          waveEnemy: we,
        }));
    }
    return [
      {
        id: 'boss',
        name: this.mode === 'duel' ? 'Arcane Boss' : 'Training Dummy',
        pos: this.world.en.position,
        height: 1.5,
        radius: 1.35,
        hp: this.ehp,
        maxHp: this.emax,
      },
    ];
  }

  private getPrimaryTarget(refOrigin?: THREE.Vector3, refDir?: THREE.Vector3): ActiveTarget | null {
    const targets = this.getActiveTargets();
    if (targets.length === 0) return null;
    if (targets.length === 1) return targets[0];

    const origin = refOrigin || this.camera.position;
    const dir = refDir || this.ad;
    let best = targets[0];
    let bestScore = Infinity;
    for (const t of targets) {
      const dx = t.pos.x - origin.x;
      const dy = t.pos.y + t.height - origin.y;
      const dz = t.pos.z - origin.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const dot = Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / dist));
      const score = refOrigin && refDir ? dist * (1.25 - dot) : dist;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  private getTargetPos(refOrigin?: THREE.Vector3, refDir?: THREE.Vector3): THREE.Vector3 {
    const best = this.getPrimaryTarget(refOrigin, refDir);
    if (best) return best.pos;
    if (this.mode === 'multiplayer') {
      for (const rp of this.remotePlayers.values()) {
        if (rp.team !== this.myTeam) return rp.rig.root.position;
      }
    }
    return this.world.en.position;
  }

  public faceTarget(): void {
    if (!this.run || this.isMpDead()) return;
    const tgt = this.getTargetPos(this.camera.position, this.ad);
    this.pyaw = Math.atan2(
      -(tgt.x - this.world.camGroup.position.x),
      -(tgt.z - this.world.camGroup.position.z)
    );
  }

  public cycleStaff(): number {
    const nextIdx = (this.world.getStaffState().idx + 1) % 4;
    this.world.buildStaff(nextIdx);
    this.chgG.visible = false;
    this.world.tip.add(this.chgG);
    sound.playStaffSwitch();
    this.say('Staff: ' + STAFF_NAMES[nextIdx]);
    this.emitHud();
    return nextIdx;
  }

  private say(s: string, durMs = 850): void {
    this.castAnnounce = s;
    if (this.castTimer) window.clearTimeout(this.castTimer);
    this.castTimer = window.setTimeout(() => {
      this.castAnnounce = null;
      this.emitHud();
    }, durMs);
    this.emitHud();
  }

  private release(): void {
    if (!this.run || this.isMpDead()) return;
    if (this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended')) return;
    if (!this.queue.length) {
      if (this.localGate) {
        this.fireGateOfBlades();
        return;
      }
      if (this.localVoidGale) {
        this.fireVoidGaleSlice();
        return;
      }
      if (this.fly.t > 0) this.dragonFire();
      return;
    }
    const nw = performance.now();
    if (nw < this.ccd) return;
    const q = this.queue.slice();
    const n = q.length;
    const key = q.join('+');
    const ritualSpec = getRitualSpec(key);
    if (ritualSpec) {
      sound.playFizzle();
      this.say(`Hold R inside the floor sigil to channel ${ritualSpec.name}`);
      return;
    }
    this.queue = [];
    const hasteCdMult = nw < this.zephyrHasteUntil ? 0.75 : 1;
    const masteryCdMult = this.mode === 'multiplayer' ? 1 : this.masteryBonuses.castCooldownMult;
    this.ccd = nw + Math.round(300 * n * hasteCdMult * masteryCdMult);
    const combo = this.spc[key];

    if (combo && combo.n === 'Crystal barrier' && (this.world.camGroup.position.y - 1.6 > 0.15 || this.fly.t > 0)) {
      this.queue = q;
      this.ccd = 0;
      sound.playFizzle();
      this.say('Crystal barrier needs solid ground');
      return;
    }

    if (combo && this.mode === 'multiplayer' && performance.now() < this.localBoundUntil) {
      this.queue = q;
      this.ccd = 0;
      sound.playFizzle();
      this.say('Bound — cannot cast!');
      return;
    }

    if (combo && this.isLocalSilenced() && SigilDuelEngine.SILENCE_BLOCKED.has(combo.n)) {
      this.queue = q;
      this.ccd = 0;
      sound.playFizzle();
      this.say('Silenced — beams & forbidden spells blocked!');
      return;
    }

    if (combo && (combo.n === 'Wind dash' || combo.n === 'Shadow blink') && this.mode === 'multiplayer') {
      const nowMs = Date.now();
      if (this.localStatusUntil.rooted > nowMs) {
        this.queue = q;
        this.ccd = 0;
        sound.playFizzle();
        this.say('Rooted — movement spells locked!');
        return;
      }
      if (this.localStatusUntil.weighted > nowMs && combo.n === 'Wind dash') {
        this.queue = q;
        this.ccd = 0;
        sound.playFizzle();
        this.say('Weighted — too heavy to dash!');
        return;
      }
    }

    if (combo && combo.n === 'Cleave' && (!this.localVoidGale || this.localVoidGale.remaining < 3)) {
      this.queue = q;
      this.ccd = 0;
      sound.playFizzle();
      this.say('Cleave requires Void gale with all 3 orbs');
      return;
    }

    if (combo && combo.n === 'Gate of blades') {
      if (this.localGate) {
        this.fireGateOfBlades();
        return;
      }
      if (nw < this.ultCdUntil) {
        this.queue = q;
        this.ccd = 0;
        sound.playFizzle();
        const rem = Math.ceil((this.ultCdUntil - nw) / 1000);
        this.say(`Ultimate recharging (${rem}s)`);
        return;
      }
    }

    if (combo && this.mode === 'multiplayer') {
      if (!this.mp.settings.allowForbidden && isForbiddenComboKey(key)) {
        this.queue = q;
        this.ccd = 0;
        sound.playFizzle();
        this.say('Forbidden spells are disabled in this room', 1600);
        return;
      }
      if (!this.mp.settings.allowDragonFlight && isDragonComboKey(key)) {
        this.queue = q;
        this.ccd = 0;
        sound.playFizzle();
        this.say('Dragon Flight is disabled in this room', 1600);
        return;
      }
    }

    if (combo && isForbiddenSpell(combo.n) && nw < this.forbiddenCdUntil) {
      this.queue = q;
      this.ccd = 0;
      sound.playFizzle();
      const rem = Math.ceil((this.forbiddenCdUntil - nw) / 1000);
      this.say(`Forbidden sigil recharging (${rem}s)`);
      return;
    }

    if (combo) {
      this.lastCastSpellName = combo.n;
      this.say(
        combo.n === 'Gate of blades'
          ? 'Gate of blades summoned! Click or press R to attack'
          : combo.n === 'Void gale'
            ? 'Void gale ready (3)! Click or press R to slice'
            : combo.n === 'Water orb' && !this.waterOrbDirectFire
              ? 'Water orb summoned!'
              : combo.n + '!'
      );
      const tier = this.getSpellTier(combo.n, n);
      sound.playAttack(combo.n);
      this.magicCircle(combo.n, tier);
      this.spawnWandCastEffect(combo.n, tier);
      this.triggerComboCastFeedback(combo.n, tier);
      if (tier >= 3) {
        const sp = MAGIC_CIRCLE_SPECS[combo.n] || MAGIC_CIRCLE_SPECS['Fireball'];
        this.spawnCastFootShockwave(sp.c1, tier as 3 | 4 | 5);
      }
      const cid = this.nextCastId();
      this.lastCastId = cid;
      if (this.mode === 'multiplayer') {
        const origin = this.world.tip.getWorldPosition(new THREE.Vector3());
        const target = this.aimT(origin, 1.5);
        const dir = target.clone().sub(origin).normalize();
        this.sendWs({
          type: 'cast',
          castId: cid,
          comboKey: key,
          origin: { x: origin.x, y: origin.y, z: origin.z },
          dir: { x: dir.x, y: dir.y, z: dir.z },
          target: { x: target.x, y: target.y, z: target.z },
          ...(combo.n === 'Water orb'
            ? { directFire: this.waterOrbDirectFire, chargePower: this.waterOrbDirectFire ? this.waterOrbChargePower : 0 }
            : combo.n === 'Inferno Drive'
              ? { chargePower: this.infernoDriveChargePower }
              : {}),
        });
      }
      this.cb.onSpellCast?.({ comboKey: key, elements: q, mode: this.mode });
      if (this.mode !== 'multiplayer' && q.includes('water') && this.masteryBonuses.waterCastHeal > 0) {
        this.healLocalPlayer(this.masteryBonuses.waterCastHeal, '#38bdf8', 0);
      }
      combo.f();
      if (
        combo.n !== 'Echo casting' &&
        combo.n !== 'Gate of blades' &&
        combo.n !== 'Void gale' &&
        !(combo.n === 'Water orb' && !this.waterOrbDirectFire)
      ) {
        this.scheduleEchoFollowUp(combo.n);
      }
      return;
    }

    sound.playFizzle();
    this.say('No combo');
  }

  // Visual Helpers
  private flashLight(pos: THREE.Vector3, col: number, intensity = 5, dur = 0.24, distance = 18): void {
    let slot = this.flashLights.find((f) => f.life <= 0);
    if (!slot) {
      slot = this.flashLights[0].life < this.flashLights[1].life ? this.flashLights[0] : this.flashLights[1];
    }
    if (!slot) return;
    const dampedIntensity = Math.min(3.2, intensity * 0.34);
    slot.light.position.copy(pos);
    slot.light.color.setHex(col);
    slot.light.distance = distance;
    slot.light.intensity = dampedIntensity;
    slot.peak = dampedIntensity;
    slot.life = dur;
    slot.max = dur;
  }

  private spark(col: number, pos: THREE.Vector3, vel: THREE.Vector3, life: number, s: number): void {
    if (this.pt.length > 340) return;
    const g = this.ppool.pop() || this.world.glowSprite(0xffffff, 0.55);
    g.material.map = rnd() < 0.5 ? getSparkStreakTex() : this.world.glowTex;
    g.material.rotation = rnd() * Math.PI * 2;
    g.material.color.set(col);
    g.visible = true;
    g.position.copy(pos);
    g.scale.setScalar(s);
    if (!g.parent) this.world.scene.add(g);
    this.pt.push({ g, v: vel, life, max: life, s });
  }

  private burst(col: number, pos: THREE.Vector3, n: number, sp: number, s: number): void {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5)
        .normalize()
        .multiplyScalar(sp * (0.4 + rnd()));
      this.spark(col, pos, v, 0.5 + rnd() * 0.4, s);
    }
  }

  private blast(pos: THREE.Vector3, col: number, dur: number, sz: number, flat = false): void {
    const grp = new THREE.Group();
    grp.position.copy(pos);
    if (flat) grp.rotation.x = -Math.PI / 2;
    else grp.lookAt(this.camera.position);

    const waveMat = createShockRingMaterial(col, 0.62);
    const wave = new THREE.Mesh(this.shockPlaneGeo, waveMat);

    const rimMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rim = new THREE.Mesh(this.shockTorusGeo, rimMat);
    rim.scale.setScalar(0.95);

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: col,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flare.scale.setScalar(Math.min(1.25, 0.45 + sz * 0.1));

    grp.add(wave, rim, flare);
    this.world.scene.add(grp);

    if (sz >= 2.0) {
      this.flashLight(pos, col, Math.min(5, 1.4 + sz * 0.45), Math.min(0.4, dur * 0.8), 10 + sz * 1.8);
    }

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const k = Math.min(1, t0 / dur);
      const ease = 1 - Math.pow(1 - k, 2.2);
      const curScale = 0.25 + ease * sz;
      wave.scale.setScalar(curScale);
      rim.scale.setScalar(curScale * 0.92);
      wave.rotation.z += dt * 1.4;
      waveMat.uniforms.uOpacity.value = 0.62 * (1 - k);
      rimMat.opacity = 0.34 * Math.max(0, 1 - k * 1.25);
      flare.scale.setScalar(Math.max(0.01, (0.45 + sz * 0.16) * (1 - k * 0.85)));
      flare.material.opacity = 0.38 * Math.max(0, 1 - k * 1.6);

      if (k >= 1) {
        this.world.scene.remove(grp);
        waveMat.dispose();
        rimMat.dispose();
        flare.material.dispose();
        return true;
      }
      return false;
    });
  }

  private tail(m: THREE.Object3D, tex: THREE.Texture, col: number, r: number, len: number, add = true): void {
    const outerMat = new THREE.MeshBasicMaterial({
      map: tex || getArcaneRibbonTex(),
      color: col,
      transparent: true,
      opacity: 0.38,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outer = new THREE.Mesh(this.tailConeGeo, outerMat);
    outer.scale.set(r, r, len);

    const coreMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: add ? 0xe2e8f0 : col,
      transparent: true,
      opacity: add ? 0.22 : 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const core = new THREE.Mesh(this.tailConeGeo, coreMat);
    core.scale.set(r * 0.48, r * 0.48, len * 0.84);
    m.add(outer, core);
  }

  private addSpeedLineTrail(mesh: THREE.Object3D, col: number, length = 3.0, radius = 0.42): void {
    const ribbonTex = getArcaneRibbonTex();
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: ribbonTex,
        color: col,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const streak = new THREE.Mesh(this.tailConeGeo, mat);
      const a = (i / 3) * Math.PI * 2;
      streak.scale.set(radius * 0.24, radius * 0.24, length * (0.85 + i * 0.14));
      streak.position.set(Math.cos(a) * radius * 0.55, Math.sin(a) * radius * 0.55, -0.35 - i * 0.22);
      mesh.add(streak);
    }
  }

  private getSpellTier(name: string, slotCount?: number): 1 | 2 | 3 | 4 | 5 {
    if (isForbiddenSpell(name)) return 5;
    if (typeof slotCount === 'number' && slotCount >= 1) {
      return Math.min(5, Math.max(1, Math.round(slotCount))) as 1 | 2 | 3 | 4 | 5;
    }
    return this.spellTierMap[name] ?? 1;
  }

  private triggerComboCastFeedback(name: string, tier: 1 | 2 | 3 | 4 | 5): void {
    const sp = MAGIC_CIRCLE_SPECS[name] || MAGIC_CIRCLE_SPECS['Fireball'];
    if (tier >= 5) {
      this.recoil = Math.max(this.recoil, 1.55);
      this.castThrust = Math.max(this.castThrust, 1.45);
      this.shake = Math.max(this.shake, 0.58);
      this.castFovKick = Math.max(this.castFovKick, 8.2);
      this.cb.onScreenFlash('#' + sp.c1.toString(16).padStart(6, '0'), 0.24);
    } else if (tier === 4) {
      this.recoil = Math.max(this.recoil, 1.3);
      this.castThrust = Math.max(this.castThrust, 1.25);
      this.shake = Math.max(this.shake, 0.36);
      this.castFovKick = Math.max(this.castFovKick, 5.2);
      this.cb.onScreenFlash('#' + sp.c1.toString(16).padStart(6, '0'), 0.15);
    } else if (tier === 3) {
      this.recoil = Math.max(this.recoil, 1.1);
      this.castThrust = Math.max(this.castThrust, 1.05);
      this.shake = Math.max(this.shake, 0.16);
      this.castFovKick = Math.max(this.castFovKick, 2.4);
    } else {
      this.recoil = Math.max(this.recoil, 1.0);
      this.castThrust = Math.max(this.castThrust, 1.0);
    }
  }

  private spawnCastReleaseBurst(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    c1: number,
    c2: number,
    tier: 1 | 2 | 3 | 4 | 5
  ): void {
    const count = tier >= 5 ? 96 : tier === 4 ? 64 : tier === 3 ? 36 : 16;
    const dur = tier >= 5 ? 0.88 : tier === 4 ? 0.68 : tier === 3 ? 0.52 : 0.36;

    _castOrigin.copy(dir).normalize();
    const refAxis = Math.abs(_castOrigin.y) > 0.92 ? _castAltRef : _castUpRef;
    _castRight.crossVectors(_castOrigin, refAxis).normalize();
    _castUp.crossVectors(_castRight, _castOrigin).normalize();

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const spirals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);

    _castCol1.setHex(c1);
    _castCol2.setHex(c2);

    const forwardSpeedBase = tier >= 5 ? 11.5 : tier === 4 ? 9.5 : 7.5;
    const radialSpeedBase = tier >= 5 ? 6.8 : tier === 4 ? 5.2 : 3.6;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const ang = (i / count) * Math.PI * 2 + rnd() * 0.6;
      const ringBias = i % 3 === 0 ? 1.0 : 0.35 + rnd() * 0.75;
      const fwd = (0.35 + rnd() * 0.95) * forwardSpeedBase * (i % 4 === 0 ? 0.45 : 1.0);
      const rad = radialSpeedBase * ringBias;
      const rx = Math.cos(ang);
      const ry = Math.sin(ang);

      positions[i3] = origin.x + (_castRight.x * rx + _castUp.x * ry) * 0.14;
      positions[i3 + 1] = origin.y + (_castRight.y * rx + _castUp.y * ry) * 0.14;
      positions[i3 + 2] = origin.z + (_castRight.z * rx + _castUp.z * ry) * 0.14;

      _castVel
        .copy(_castOrigin)
        .multiplyScalar(fwd)
        .addScaledVector(_castRight, rx * rad)
        .addScaledVector(_castUp, ry * rad);

      velocities[i3] = _castVel.x;
      velocities[i3 + 1] = _castVel.y + (tier >= 4 && i % 5 === 0 ? 2.4 : 0);
      velocities[i3 + 2] = _castVel.z;

      spirals[i3] = (0.18 + rnd() * 0.45) * (tier >= 4 ? 1.35 : 0.95);
      spirals[i3 + 1] = (rnd() < 0.5 ? 1 : -1) * (5.5 + rnd() * 6.5);
      spirals[i3 + 2] = (rnd() - 0.2) * (tier >= 5 ? 3.2 : 1.6);

      if (i % 5 === 0) {
        _castColMix.copy(_castCol2).lerp(_castColWhite, 0.45);
      } else if (i % 2 === 0) {
        _castColMix.copy(_castCol1);
      } else {
        _castColMix.copy(_castCol2);
      }
      colors[i3] = _castColMix.r;
      colors[i3 + 1] = _castColMix.g;
      colors[i3 + 2] = _castColMix.b;

      seeds[i3] = (tier >= 5 ? 24 : tier === 4 ? 19 : 14) * (0.65 + rnd() * 0.75);
      seeds[i3 + 1] = rnd() * Math.PI * 2;
      seeds[i3 + 2] = 1.6 + rnd() * 1.4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aVel', new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute('aSpiral', new THREE.BufferAttribute(spirals, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDur: { value: dur },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uRight: { value: _castRight.clone() },
        uUp: { value: _castUp.clone() },
      },
      vertexShader: `
        attribute vec3 aVel;
        attribute vec3 aSpiral;
        attribute vec3 aCol;
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uDur;
        uniform float uPixelRatio;
        uniform vec3 uRight;
        uniform vec3 uUp;
        varying vec3 vCol;
        varying float vAlpha;
        void main() {
          float k = clamp(uTime / uDur, 0.0, 1.0);
          float drag = (1.0 - exp(-aSeed.z * uTime)) / max(0.001, aSeed.z);
          float swirlAng = aSeed.y + aSpiral.y * uTime;
          float swirlAmp = aSpiral.x * sin(k * 3.14159);
          vec3 p = position + aVel * drag;
          p += (uRight * cos(swirlAng) + uUp * sin(swirlAng)) * swirlAmp;
          p.y += aSpiral.z * k * k;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float fadeIn = smoothstep(0.0, 0.1, k);
          float fadeOut = pow(1.0 - k, 1.45);
          float twinkle = 0.8 + 0.2 * sin(uTime * 22.0 + aSeed.y);
          vCol = aCol;
          vAlpha = fadeIn * fadeOut * twinkle;
          gl_PointSize = clamp(aSeed.x * uPixelRatio * (0.65 + 0.55 * (1.0 - k)) * (16.0 / max(1.5, -mv.z)), 2.0, 72.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          float halo = exp(-d2 * 15.0);
          float core = exp(-d2 * 48.0);
          vec3 rgb = mix(vCol, vec3(1.0), core * 0.45);
          float alpha = vAlpha * (halo * 0.72 + core * 0.36);
          gl_FragColor = vec4(rgb * alpha, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.world.scene.add(pts);

    let novaShell: THREE.Mesh | null = null;
    let novaMat: THREE.ShaderMaterial | null = null;
    if (tier >= 4) {
      novaMat = createFresnelPlasmaMaterial(c2, c1, tier >= 5 ? 0.58 : 0.44, 1.65, true);
      novaShell = new THREE.Mesh(this.sphereGeo, novaMat);
      novaShell.position.copy(origin);
      novaShell.scale.setScalar(0.35);
      this.world.scene.add(novaShell);
    }

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const k = Math.min(1, t0 / dur);
      mat.uniforms.uTime.value = t0;
      if (novaShell && novaMat) {
        const ease = 1 - Math.pow(1 - k, 2.3);
        const maxR = tier >= 5 ? 3.8 : 2.55;
        novaShell.scale.setScalar(0.35 + ease * maxR);
        novaMat.uniforms.uOpacity.value = (tier >= 5 ? 0.58 : 0.44) * Math.max(0, 1 - k * 1.15);
      }
      if (t0 >= dur || this.destroyed) {
        this.world.scene.remove(pts);
        geo.dispose();
        mat.dispose();
        if (novaShell && novaMat) {
          this.world.scene.remove(novaShell);
          novaMat.dispose();
        }
        return true;
      }
      return false;
    });
  }

  private spawnCastFootShockwave(col: number, tier: 3 | 4 | 5): void {
    const feetPos = new THREE.Vector3(
      this.world.camGroup.position.x,
      Math.max(0.08, this.jy + 0.08),
      this.world.camGroup.position.z
    );
    const maxScale = tier === 5 ? 10.2 : tier === 4 ? 6.8 : 4.2;
    const dur = tier === 5 ? 0.62 : tier === 4 ? 0.46 : 0.34;
    const ringOp = tier === 5 ? 0.78 : tier === 4 ? 0.68 : 0.52;

    const ringMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: col,
      transparent: true,
      opacity: ringOp,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.shockPlaneGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(feetPos);

    const torusMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: tier >= 4 ? 0.48 : 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const torus = new THREE.Mesh(this.shockTorusGeo, torusMat);
    torus.rotation.x = Math.PI / 2;
    torus.position.copy(feetPos).setY(feetPos.y + 0.06);

    this.world.scene.add(ring, torus);

    const sparkCount = tier === 5 ? 20 : tier === 4 ? 12 : 7;
    for (let i = 0; i < sparkCount; i++) {
      const a = (i / sparkCount) * Math.PI * 2 + rnd() * 0.25;
      const spd = (tier === 5 ? 12 : tier === 4 ? 8.5 : 5.5) + rnd() * 4;
      this.spark(
        i % 2 === 0 ? col : 0xd6c7a9,
        new THREE.Vector3(feetPos.x + Math.cos(a) * 0.45, feetPos.y + 0.08, feetPos.z + Math.sin(a) * 0.45),
        new THREE.Vector3(Math.cos(a) * spd, (tier === 5 ? 2.4 : 1.2) + rnd() * 1.8, Math.sin(a) * spd),
        tier === 5 ? 0.48 : 0.38,
        tier === 5 ? 0.62 : 0.5
      );
    }

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const k = Math.min(1, t0 / dur);
      const ease = 1 - Math.pow(1 - k, 2.4);
      ring.scale.setScalar(0.6 + ease * maxScale);
      ring.rotation.z += dt * (tier >= 4 ? 3.8 : 2.8);
      ringMat.opacity = ringOp * (1 - k);
      torus.scale.setScalar(0.5 + ease * (maxScale * 0.56));
      torusMat.opacity = (tier >= 4 ? 0.48 : 0.32) * (1 - k);
      if (k >= 1 || this.destroyed) {
        this.world.scene.remove(ring, torus);
        ringMat.dispose();
        torusMat.dispose();
        return true;
      }
      return false;
    });
  }

  private spawnElementalGroundScar(
    kind: HitKind | 'ice' | 'fire' | 'water' | 'rock' | 'lightning',
    x: number,
    z: number,
    radius = 1.75
  ): void {
    if (this.activeGroundScars >= 18) return;
    this.activeGroundScars++;

    const grp = new THREE.Group();
    grp.position.set(x, 0.048, z);
    grp.rotation.y = rnd() * Math.PI * 2;

    const geo = new THREE.CircleGeometry(radius, 24);
    geo.rotateX(-Math.PI / 2);

    const cfg =
      kind === 'fire'
        ? { map: getMagmaCrackTex(), baseCol: 0x1e0b05, glowCol: 0xff5500, baseOp: 0.85, glowOp: 0.65, life: 4.2 }
        : kind === 'ice'
          ? { map: getCrystalFacetTex(), baseCol: 0x0c4a6e, glowCol: 0xbae6fd, baseOp: 0.62, glowOp: 0.58, life: 4.2 }
          : kind === 'water' || kind === 'mud'
            ? { map: this.world.waterTex, baseCol: 0x0369a1, glowCol: 0x38bdf8, baseOp: 0.6, glowOp: 0.42, life: 3.8 }
            : kind === 'lightning'
              ? { map: getMagmaCrackTex(), baseCol: 0x0f172a, glowCol: 0xfacc15, baseOp: 0.76, glowOp: 0.72, life: 3.6 }
              : kind === 'light'
                ? { map: getShockRingTex(), baseCol: 0x0c4a6e, glowCol: 0xfef08a, baseOp: 0.48, glowOp: 0.62, life: 2.8 }
                : { map: getMagmaCrackTex(), baseCol: 0x2c1f14, glowCol: 0xa3784a, baseOp: 0.8, glowOp: 0.42, life: 4.0 };

    const baseMat = new THREE.MeshBasicMaterial({
      map: cfg.map,
      color: cfg.baseCol,
      transparent: true,
      opacity: cfg.baseOp,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const baseDisc = new THREE.Mesh(geo, baseMat);

    const rimMat = new THREE.MeshBasicMaterial({
      map: kind === 'lightning' ? getShockRingTex() : cfg.map,
      color: cfg.glowCol,
      transparent: true,
      opacity: cfg.glowOp,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const rimDisc = new THREE.Mesh(geo, rimMat);
    rimDisc.position.y = 0.008;
    rimDisc.scale.setScalar(0.82);

    grp.add(baseDisc, rimDisc);
    this.world.scene.add(grp);

    let age = 0;
    const maxAge = cfg.life;
    this.fx.push((dt) => {
      age += dt;
      if (age >= maxAge || this.destroyed) {
        this.activeGroundScars = Math.max(0, this.activeGroundScars - 1);
        this.world.scene.remove(grp);
        geo.dispose();
        baseMat.dispose();
        rimMat.dispose();
        return true;
      }
      const openK = Math.min(1, age / 0.16);
      const fade = Math.max(0, Math.min(1, (maxAge - age) / 1.1));
      grp.scale.setScalar(0.35 + openK * 0.65);
      baseMat.opacity = cfg.baseOp * fade;
      rimMat.opacity = cfg.glowOp * (0.75 + 0.25 * Math.sin(age * 6)) * fade;
      return false;
    });
  }

  private spawnBarrierShatter(x: number, y: number, z: number, col = 0x34d399): void {
    const count = 11;
    const shardGeo = new THREE.OctahedronGeometry(0.34, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      map: getCrystalFacetTex(),
      color: col,
      emissive: col,
      emissiveIntensity: 0.32,
      roughness: 0.25,
      metalness: 0.12,
      transparent: true,
      opacity: 0.92,
      flatShading: true,
    });

    const shards: { mesh: THREE.Mesh; vel: THREE.Vector3; rot: THREE.Vector3; baseScale: number }[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
      const spd = 4.5 + rnd() * 7.5;
      const m = new THREE.Mesh(shardGeo, shardMat);
      const baseScale = 0.6 + rnd() * 0.75;
      m.scale.setScalar(baseScale);
      m.position.set(x + Math.cos(a) * 0.6, Math.max(0.35, y + (rnd() - 0.3) * 1.6), z + Math.sin(a) * 0.6);
      m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      this.world.scene.add(m);
      shards.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 3.5 + rnd() * 6.5, Math.sin(a) * spd),
        rot: new THREE.Vector3((rnd() - 0.5) * 12, (rnd() - 0.5) * 12, (rnd() - 0.5) * 12),
        baseScale,
      });
    }

    let age = 0;
    const maxAge = 1.15;
    this.fx.push((dt) => {
      age += dt;
      const fade = Math.max(0, 1 - Math.max(0, (age - 0.65) / 0.5));
      shardMat.opacity = 0.92 * fade;

      for (const s of shards) {
        s.vel.y -= 22 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        if (s.mesh.position.y < 0.16) {
          s.mesh.position.y = 0.16;
          if (s.vel.y < -1.5) {
            s.vel.y = -s.vel.y * 0.42;
            s.vel.x *= 0.72;
            s.vel.z *= 0.72;
            this.spark(col, s.mesh.position.clone(), new THREE.Vector3((rnd() - 0.5) * 3, 2, (rnd() - 0.5) * 3), 0.25, 0.35);
          } else {
            s.vel.y = 0;
            s.vel.x *= 0.85;
            s.vel.z *= 0.85;
          }
        }
        s.mesh.rotation.x += s.rot.x * dt;
        s.mesh.rotation.y += s.rot.y * dt;
        s.mesh.rotation.z += s.rot.z * dt;
        s.mesh.scale.setScalar(Math.max(0.01, s.baseScale * fade));
      }

      if (age >= maxAge || this.destroyed) {
        for (const s of shards) this.world.scene.remove(s.mesh);
        shardGeo.dispose();
        shardMat.dispose();
        return true;
      }
      return false;
    });
  }

  private applyKnockback(targetId: string | undefined, dir: THREE.Vector3, strength: number): void {
    if (this.mode === 'multiplayer' || strength <= 0) return;
    const h = new THREE.Vector3(dir.x, 0, dir.z);
    if (h.lengthSq() < 0.0001) return;
    h.normalize().multiplyScalar(strength);
    if (this.mode === 'wave') {
      const we = targetId
        ? this.waveEnemies.find((e) => e.id === targetId && e.hp > 0)
        : this.waveEnemies.find((e) => e.hp > 0);
      if (we) {
        we.knockVel.addScaledVector(h, we.isBoss ? 0.65 : 1.0);
      }
    } else if (this.mode === 'duel') {
      this.enemyKnockVel.addScaledVector(h, 0.72);
    }
  }

  private applyStatusAndReaction(
    targetId: string | undefined,
    effect: StatusEffectKey | 'wind_burst',
    durationSec: number,
    popPos?: THREE.Vector3,
    castId?: string,
    chanceScale = 1
  ): void {
    if (this.mode === 'multiplayer') return;
    const targets = this.getActiveTargets();
    const found = targetId ? targets.find((gt) => gt.id === targetId) : targets[0];
    const st = found?.waveEnemy ? found.waveEnemy.status : this.enemyStatus;
    const tPos = found
      ? new THREE.Vector3(found.pos.x, found.pos.y + found.height, found.pos.z)
      : popPos?.clone() || this.getTargetPos().clone().add(new THREE.Vector3(0, 1.5, 0));

    // Elemental Reactions check
    if (effect === 'shock' && st.bogged > 0) {
      // Bogged + Lightning -> Conductive Quagmire!
      st.bogged = Math.max(0, st.bogged - 2.5);
      st.rooted = Math.max(st.rooted, 2.0);
      this.projectEnemyPop(20, '#fde047', 'CONDUCTIVE QUAGMIRE!', tPos);
      this.hurt(20, 'lightning', '#fde047', castId, true, found?.id, tPos);
      this.blast(tPos, 0xfacc15, 0.45, 4.6);
      this.burst(0xa16207, tPos, 14, 8.5, 0.85);
      sound.playHit(28, 'lightning');
    } else if (effect === 'shock' && st.wet > 0) {
      // Wet + Lightning -> Electro-Surge!
      st.wet = Math.max(0, st.wet - 3.5);
      this.projectEnemyPop(18, '#38bdf8', 'ELECTRO-SURGE!', tPos);
      this.hurt(18, 'lightning', '#38bdf8', castId, true, found?.id, tPos);
      this.blast(tPos, 0x38bdf8, 0.45, 4.4);
      this.burst(0xfacc15, tPos, 14, 9, 0.85);
      this.spawnElementalGroundScar('lightning', tPos.x, tPos.z, 2.2);
      sound.playHit(28, 'lightning');
      let arcs = 0;
      for (const other of targets) {
        if (other.id === found?.id || arcs >= 2) continue;
        if (Math.hypot(other.pos.x - tPos.x, other.pos.z - tPos.z) < 8.5) {
          arcs++;
          const oPos = new THREE.Vector3(other.pos.x, other.pos.y + other.height, other.pos.z);
          this.spawnLightningArc(() => tPos, () => oPos, 0.08, 0.34, 0x38bdf8, 0xffffff);
          this.hurt(12, 'lightning', '#38bdf8', castId, false, other.id, oPos);
        }
      }
    } else if (effect === 'burn' && st.rooted > 0) {
      // Rooted + Fire -> Wildfire!
      st.rooted = 0;
      st.burn = Math.max(st.burn, 5.5);
      if (st.burnTick <= 0) st.burnTick = 0.8;
      this.projectEnemyPop(24, '#ff4500', 'WILDFIRE!', tPos);
      this.hurt(24, 'fire', '#ff4500', castId, true, found?.id, tPos);
      this.blast(tPos, 0xff4500, 0.52, 5.4);
      this.burst(0xf97316, tPos, 18, 9.5, 0.9);
      this.spawnElementalGroundScar('fire', tPos.x, tPos.z, 2.4);
      sound.playHit(30, 'fire');
    } else if ((effect === 'burn' && st.wet > 0) || (effect === 'wet' && st.burn > 0)) {
      // Wet + Fire -> Steam Burst!
      st.wet = 0;
      st.burn = 0;
      st.burnTick = 0;
      st.blind = Math.max(st.blind, 2.0);
      st.choked = Math.max(st.choked, 3.0);
      this.projectEnemyPop(14, '#e2e8f0', 'STEAM BURST!', tPos);
      this.blast(tPos, 0xe2e8f0, 0.52, 5.2);
      for (let i = 0; i < 14; i++) {
        this.spark(0xe2e8f0, tPos.clone(), new THREE.Vector3((rnd() - 0.5) * 8, 1.5 + rnd() * 5, (rnd() - 0.5) * 8), 0.7, 1.15);
      }
      sound.playHit(22, 'water');
      for (const other of targets) {
        if (Math.hypot(other.pos.x - tPos.x, other.pos.z - tPos.z) < 4.5) {
          const oPos = new THREE.Vector3(other.pos.x, other.pos.y + other.height, other.pos.z);
          this.hurt(14, 'default', '#e2e8f0', castId, other.id === found?.id, other.id, oPos);
        }
      }
      this.emitHud();
      return;
    } else if (effect === 'wind_burst' && st.burn > 0) {
      // Burn + Wind -> Firestorm!
      st.burn = Math.max(st.burn, 5.0);
      this.projectEnemyPop(16, '#ff7a1a', 'FIRESTORM!', tPos);
      this.blast(new THREE.Vector3(tPos.x, 0.14, tPos.z), 0xff7a1a, 0.55, 6.2, true);
      this.burst(0xf97316, tPos, 18, 10, 0.95);
      this.spawnElementalGroundScar('fire', tPos.x, tPos.z, 2.5);
      sound.playHit(28, 'fire');
      for (const other of targets) {
        const d = Math.hypot(other.pos.x - tPos.x, other.pos.z - tPos.z);
        if (d < 6.5) {
          const oPos = new THREE.Vector3(other.pos.x, other.pos.y + other.height, other.pos.z);
          this.hurt(16, 'fire', '#ff7a1a', castId, other.id === found?.id, other.id, oPos);
          if (other.waveEnemy && d > 0.4) {
            const pull = new THREE.Vector3(tPos.x - other.pos.x, 0, tPos.z - other.pos.z).normalize().multiplyScalar(11);
            other.waveEnemy.knockVel.add(pull);
          }
        }
      }
    } else if (effect === 'brittle' && st.frostbitten > 0) {
      // Frostbitten + Heavy Rock -> Frostbite Shatter!
      st.frostbitten = 0;
      st.chill = 0;
      this.projectEnemyPop(28, '#bae6fd', 'FROSTBITE SHATTER!', tPos);
      this.hurt(28, 'ice', '#bae6fd', castId, true, found?.id, tPos);
      this.spawnBarrierShatter(tPos.x, tPos.y, tPos.z, 0xbae6fd);
      this.blast(tPos, 0x7dd3fc, 0.5, 5.0);
      sound.playHit(38, 'ice');
    } else if (effect === 'wind_burst' && st.frostbitten > 0) {
      // Frostbitten + Wind Burst -> Frostbite Shatter!
      st.frostbitten = 0;
      this.projectEnemyPop(24, '#7dd3fc', 'FROSTBITE SHATTER!', tPos);
      this.hurt(24, 'ice', '#7dd3fc', castId, true, found?.id, tPos);
      this.spawnBarrierShatter(tPos.x, tPos.y, tPos.z, 0x7dd3fc);
      this.blast(tPos, 0xbae6fd, 0.48, 4.6);
      sound.playHit(34, 'ice');
    } else if (effect === 'brittle' && st.chill > 0) {
      // Chill + Heavy Rock -> Shatter!
      st.chill = 0;
      this.projectEnemyPop(22, '#7dd3fc', 'SHATTER!', tPos);
      this.hurt(22, 'ice', '#7dd3fc', castId, true, found?.id, tPos);
      this.spawnBarrierShatter(tPos.x, tPos.y, tPos.z, 0x7dd3fc);
      this.blast(tPos, 0xbae6fd, 0.45, 4.6);
      sound.playHit(36, 'ice');
    }

    if (effect === 'wind_burst') {
      this.emitHud();
      return;
    }

    const meta = STATUS_META[effect];
    const procRollChance = Math.min(1, meta.procChance * chanceScale);
    if (rnd() > procRollChance) {
      this.emitHud();
      return;
    }

    // Standard application for all 25 status effects (scaled by Mastery Trees)
    let scaledDur = durationSec;
    if (effect === 'burn' || effect === 'melt' || effect === 'sear') {
      scaledDur *= this.masteryBonuses.statusDurationMult.fire;
    } else if (effect === 'wet' || effect === 'chill' || effect === 'frostbitten') {
      scaledDur *= this.masteryBonuses.statusDurationMult.water;
    } else if (effect === 'brittle' || effect === 'bogged' || effect === 'rooted' || effect === 'weighted') {
      scaledDur *= this.masteryBonuses.statusDurationMult.earth;
    } else if (
      effect === 'blind' ||
      effect === 'bleed' ||
      effect === 'cursed' ||
      effect === 'corrupted' ||
      effect === 'soulbrand' ||
      effect === 'silenced' ||
      effect === 'disrupted'
    ) {
      scaledDur *= this.masteryBonuses.statusDurationMult.dark;
    }
    const prevVal = st[effect];
    st[effect] = Math.max(prevVal, scaledDur);

    if (effect === 'wet') {
      st.burn = 0;
      st.burnTick = 0;
    } else if (effect === 'bleed') {
      if (st.bleedTick <= 0) st.bleedTick = 1.0;
    } else if (effect === 'burn') {
      if (st.burnTick <= 0) st.burnTick = 0.9;
    } else if (effect === 'sear' && prevVal > 0 && st.searDetonateCd <= 0) {
      st.searDetonateCd = 1.6;
      this.projectEnemyPop(12, '#fde047', 'SOLAR DETONATION!', tPos);
      this.hurt(12, 'light', '#fde047', castId, true, found?.id, tPos, true);
      this.blast(tPos, 0xfde047, 0.42, 4.2);
    }

    if (prevVal <= 0.15) {
      this.projectEnemyPop(0, meta.hex, meta.popLabel, tPos);
    }
    this.burst(meta.colorNum, tPos, 6, 5.2, 0.62);
    this.emitHud();
  }

  private projectEnemyPop(amount: number, color: string, label?: string, pos?: THREE.Vector3): void {
    const tgt = this.getTargetPos();
    const p = pos ? pos.clone() : new THREE.Vector3(tgt.x, tgt.y + 2.5, tgt.z);
    p.x += (rnd() - 0.5) * 0.7;
    p.y += (rnd() - 0.5) * 0.4;
    p.project(this.camera);
    if (p.z > 1) return;
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    this.cb.onDamagePop(x, y, Math.round(amount), color, label);
  }

  private applyOfflineStatusDamageMods(
    st: RuntimeStatusMap,
    rawDmg: number,
    kind: HitKind,
    popPos: THREE.Vector3,
    suppressPop: boolean,
    suppressHitFx: boolean
  ): { finalD: number; healAmt: number } {
    let mult = this.masteryBonuses.allSpellDamageMult;
    if (kind === 'fire') mult *= this.masteryBonuses.elementDamageMult.fire;
    else if (kind === 'water' || kind === 'ice') mult *= this.masteryBonuses.elementDamageMult.water;
    else if (kind === 'rock' || kind === 'mud') mult *= this.masteryBonuses.elementDamageMult.earth;
    else if (kind === 'light') mult *= this.masteryBonuses.elementDamageMult.light;
    else if (kind === 'lightning') mult *= this.masteryBonuses.elementDamageMult.wind;
    else mult *= this.masteryBonuses.elementDamageMult.dark;

    if (this.lastCastSpellName && isForbiddenSpell(this.lastCastSpellName)) {
      mult *= this.masteryBonuses.forbiddenDamageMult;
    }
    if (performance.now() < this.pyrePowerUntil) {
      mult *= 1.25;
    }

    if (st.brittle > 0 && rawDmg >= 6) {
      mult *= 1.25;
      if (!suppressHitFx) {
        this.burst(0xf59e0b, popPos, 6, 5.5, 0.65);
        if (!suppressPop && rawDmg >= 10) {
          this.projectEnemyPop(0, '#f59e0b', 'ARMOR BREAK!', popPos);
        }
      }
    }
    if (st.melt > 0 && rawDmg >= 6) {
      mult *= 1.2;
    }
    if (st.weighted > 0 && kind === 'rock' && rawDmg >= 6) {
      mult *= 1.25;
    }
    if (st.sear > 0 && (kind === 'light' || kind === 'fire') && rawDmg >= 6) {
      mult *= 1.2;
    }
    if (st.staggered > 0 && rawDmg >= 6) {
      st.staggered = 0;
      mult *= 1.3;
      if (!suppressHitFx && !suppressPop) {
        this.projectEnemyPop(0, '#fb923c', 'STAGGER BREAK!', popPos);
      }
    }
    let finalD = Math.round(rawDmg * mult);
    if (st.frostbitten > 0 && kind === 'rock' && rawDmg >= 6) {
      st.frostbitten = 0;
      st.chill = 0;
      finalD += 24;
      if (!suppressHitFx) {
        this.projectEnemyPop(0, '#bae6fd', 'FROSTBITE SHATTER!', popPos);
        this.spawnBarrierShatter(popPos.x, popPos.y, popPos.z, 0xbae6fd);
      }
    }
    if (st.cursed > 0 && finalD > 0) {
      st.cursedStoredDmg = Math.min(45, st.cursedStoredDmg + Math.round(finalD * 0.25));
    }
    const healAmt = !suppressHitFx && finalD > 0 && st.soulbrand > 0 ? 3 : 0;
    return { finalD, healAmt };
  }

  private hurt(
    d: number,
    kind: HitKind = 'default',
    color = '#ef4444',
    castId?: string,
    suppressPop = false,
    targetId?: string,
    popPos?: THREE.Vector3,
    suppressHitFx = false
  ): void {
    if (this.mode === 'multiplayer') {
      if (this.mp.phase === 'active') {
        const cid = castId || this.lastCastId;
        if (cid) {
          this.sendWs({ type: 'hit_claim', castId: cid, dmgHint: d, targetId });
        }
      }
      return;
    }
    if (this.mode === 'wave') {
      let enemy: WaveEnemy | undefined;
      if (targetId) {
        enemy = this.waveEnemies.find((we) => we.id === targetId && we.hp > 0);
      }
      if (!enemy && this.waveEnemies.length > 0) {
        if (popPos) {
          let bestDist = Infinity;
          for (const we of this.waveEnemies) {
            if (we.hp <= 0) continue;
            const dist = Math.hypot(we.rig.root.position.x - popPos.x, we.rig.root.position.z - popPos.z);
            if (dist < bestDist) {
              bestDist = dist;
              enemy = we;
            }
          }
        } else {
          enemy = this.waveEnemies.find((we) => we.hp > 0);
        }
      }
      if (!enemy) return;
      const pPos = popPos
        ? popPos.clone()
        : new THREE.Vector3(enemy.rig.root.position.x, enemy.rig.root.position.y + (enemy.isBoss ? 2.8 : 2.3), enemy.rig.root.position.z);
      const { finalD, healAmt } = this.applyOfflineStatusDamageMods(enemy.status, d, kind, pPos, suppressPop, suppressHitFx);
      if (!suppressHitFx && !suppressPop && finalD >= 32) {
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
      }
      let effectiveDmg = finalD;
      if (enemy.shieldHp > 0) {
        const res = applyWaveShieldDamage(finalD, enemy.shieldHp);
        enemy.shieldHp = res.shieldHpAfter;
        effectiveDmg = res.hpDamage;
        if (res.shieldBroken) {
          if (enemy.rig.shieldMesh) enemy.rig.shieldMesh.visible = false;
          this.burst(0x5eead4, pPos, 14, 9, 0.85);
          this.projectEnemyPop(finalD, '#5eead4', 'SHIELD BREAK!', pPos);
          sound.playSpellClash(1.1, 'shatter');
          triggerHaptic('cast');
        } else if (!suppressPop) {
          this.projectEnemyPop(effectiveDmg, '#5eead4', 'WARDED', pPos);
        }
      }
      enemy.hp = Math.max(0, enemy.hp - effectiveDmg);
      enemy.flash = 0.22;
      if (!suppressHitFx) {
        this.flash = 0.16;
        this.shake = Math.max(this.shake, Math.min(0.22, 0.04 + effectiveDmg * 0.003));
        sound.playHit(effectiveDmg, kind);
      }
      if (!suppressPop && enemy.shieldHp <= 0) this.projectEnemyPop(effectiveDmg, color, undefined, pPos);
      if (healAmt > 0) {
        this.healLocalPlayer(healAmt, '#2dd4bf', 0.06);
      }

      if (enemy.hp <= 0) {
        const idx = this.waveEnemies.indexOf(enemy);
        if (idx >= 0) this.waveEnemies.splice(idx, 1);
        this.waveKills += 1;
        const deadPos = enemy.rig.root.position.clone().add(new THREE.Vector3(0, 1.4, 0));
        this.blast(deadPos, enemy.projCol, 0.55, enemy.isBoss ? 5.2 : 3.8);
        this.burst(enemy.projCol, deadPos, 16, 9, 1.0);
        if (enemy.sniperLine) this.disposeSniperLine(enemy.sniperLine);
        enemy.sniperLine = null;
        enemy.rig.dispose();
        if (this.waveEnemies.length === 0 && this.waveClearTimer <= 0) {
          this.waveClearTimer = 1.85;
          const isEventWave = Boolean(this.waveEvent);
          this.clearArenaHazards();
          const waveHeal = Math.round((isEventWave ? 34 : 25) * this.masteryBonuses.healingMult);
          this.php = Math.min(this.getLocalMaxHp(), this.php + waveHeal);
          this.say(
            isEventWave ? `Event Cleared! +${waveHeal} HP` : `Wave ${this.waveNum} Cleared! +${waveHeal} HP`,
            1700
          );
          this.cb.onScreenFlash('#34d399', 0.22);
          this.cb.onDamagePop(window.innerWidth * 0.25, window.innerHeight * 0.14, waveHeal, '#34d399', `+${waveHeal} HP`);
          triggerHaptic('clear');
          this.cb.onWaveCleared?.({ wave: this.waveNum, isEvent: isEventWave });
        }
      }
      this.emitHud();
      return;
    }

    const tgtPos = popPos || this.getTargetPos().clone().add(new THREE.Vector3(0, 1.8, 0));
    const { finalD, healAmt } = this.applyOfflineStatusDamageMods(this.enemyStatus, d, kind, tgtPos, suppressPop, suppressHitFx);
    if (!suppressHitFx && !suppressPop && finalD >= 32) {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
    }
    this.ehp -= finalD;
    if (this.mode === 'duel' && this.ehp > 0) {
      this.checkBossPhaseTransition();
    }
    if (!suppressHitFx) {
      this.flash = 0.16;
      this.shake = Math.max(this.shake, Math.min(0.22, 0.04 + finalD * 0.003));
      sound.playHit(finalD, kind);
    }
    if (!suppressPop) this.projectEnemyPop(finalD, color, undefined, popPos);
    if (healAmt > 0) {
      this.healLocalPlayer(healAmt, '#2dd4bf', 0.06);
    }
  }

  private aimT(from: THREE.Vector3, _h: number): THREE.Vector3 {
    const o = this.camera.position;
    const d = this.ad;
    let tDist = this.mode === 'multiplayer' ? 90 : 45;
    for (const tgt of this.getActiveTargets()) {
      const cx = tgt.pos.x - o.x;
      const cy = tgt.pos.y + tgt.height - o.y;
      const cz = tgt.pos.z - o.z;
      const tc = cx * d.x + cy * d.y + cz * d.z;
      if (tc > 0) {
        const px = cx - d.x * tc;
        const py = cy - d.y * tc;
        const pz = cz - d.z * tc;
        if (px * px + py * py + pz * pz < 2.6) tDist = Math.min(tDist, tc);
      }
    }
    if (d.y < -0.001) tDist = Math.min(tDist, -o.y / d.y);
    void from;
    return new THREE.Vector3(o.x + d.x * tDist, o.y + d.y * tDist, o.z + d.z * tDist);
  }

  private shoot(
    col: number,
    size: number,
    from: THREE.Vector3,
    dir: THREE.Vector3,
    rawSpeed: number,
    dmg: number,
    own: number,
    tex: THREE.Texture | null,
    hitKind: HitKind = 'default',
    castId?: string
  ): Projectile {
    const speed = own === 1 && this.mode !== 'multiplayer' ? rawSpeed * this.masteryBonuses.projectileSpeedMult : rawSpeed;
    const m = new THREE.Mesh(
      this.sphereGeo,
      new THREE.MeshBasicMaterial({ color: tex ? 0xffffff : col, map: tex || null })
    );
    m.scale.setScalar(size * 0.12);
    m.position.copy(from);

    // Subtle Fresnel energy shell around every orb/projectile
    const plasmaShell = new THREE.Mesh(
      this.sphereGeo,
      createFresnelPlasmaMaterial(col, col, 0.34, 2.0, true)
    );
    plasmaShell.scale.setScalar(1.22);
    m.add(plasmaShell);

    const h = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: col,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    h.scale.setScalar(2.2);
    m.add(h);

    const h2 = this.world.glowSprite(0xe2e8f0, 0.18);
    h2.scale.setScalar(1.15);
    m.add(h2);

    this.world.scene.add(m);
    this.burst(col, from, 2, 3.6, size * 2.1);
    this.flashLight(from, col, 1.3, 0.18, 10);
    const pj: Projectile = {
      m,
      v: dir.clone().normalize().multiplyScalar(speed),
      dmg,
      own,
      col,
      size,
      age: 0,
      home: false,
      sp: speed,
      life: this.mode === 'multiplayer' ? 5.5 : 4,
      hitKind,
      disposeVisual: true,
      castId: own ? castId || this.lastCastId : castId,
      airConeInterval: speed >= 26 ? (speed >= 40 ? 0.055 : 0.085) : undefined,
      airConeCd: speed >= 26 ? 0.04 : undefined,
    };
    if (size >= 0.32) {
      this.attachRibbonTrail(pj, col, Math.max(0.18, Math.min(0.55, size * 0.42)), speed >= 34 ? 16 : 12);
    }
    this.proj.push(pj);
    return pj;
  }

  private attachRibbonTrail(pj: Projectile, col: number, width = 0.28, maxPts = 14): void {
    if (this.ribbonTrails.length >= 44) {
      const oldest = this.ribbonTrails.shift();
      if (oldest) {
        this.world.scene.remove(oldest.mesh);
        oldest.geo.dispose();
        oldest.mat.dispose();
      }
    }
    const geo = new THREE.BufferGeometry();
    const posArr = new Float32Array(maxPts * 2 * 3);
    const uvArr = new Float32Array(maxPts * 2 * 2);
    const colArr = new Float32Array(maxPts * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < maxPts; i++) {
      const u = i / Math.max(1, maxPts - 1);
      uvArr[i * 4] = u;
      uvArr[i * 4 + 1] = 0;
      uvArr[i * 4 + 2] = u;
      uvArr[i * 4 + 3] = 1;
      if (i < maxPts - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: col,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.world.scene.add(mesh);

    const trail: RibbonTrail = {
      mesh,
      mat,
      geo,
      points: [pj.m.position.clone()],
      maxPts,
      width,
      detached: false,
      fadeLife: 0.2,
      maxFade: 0.2,
    };
    if (pj.ribbon) this.detachRibbonTrail(pj);
    pj.ribbon = trail;
    this.ribbonTrails.push(trail);
  }

  private detachRibbonTrail(pj: Projectile): void {
    if (!pj.ribbon) return;
    pj.ribbon.detached = true;
    pj.ribbon = undefined;
  }

  private clearRibbonTrails(): void {
    for (const tr of this.ribbonTrails) {
      this.world.scene.remove(tr.mesh);
      tr.geo.dispose();
      tr.mat.dispose();
    }
    this.ribbonTrails = [];
  }

  private updateRibbonTrails(dt: number): void {
    const camPos = this.camera.position;
    const tangent = _castRight;
    const toCam = _castUp;
    const side = _castVel;
    const tmpCol = _castCol1;

    for (let i = this.ribbonTrails.length - 1; i >= 0; i--) {
      const tr = this.ribbonTrails[i];
      if (tr.detached) {
        tr.fadeLife -= dt;
        if (tr.fadeLife <= 0 || tr.points.length < 2) {
          this.world.scene.remove(tr.mesh);
          tr.geo.dispose();
          tr.mat.dispose();
          this.ribbonTrails.splice(i, 1);
          continue;
        }
        tr.mat.opacity = 0.72 * Math.max(0, tr.fadeLife / tr.maxFade);
      }

      const n = tr.points.length;
      if (n < 2) {
        tr.geo.setDrawRange(0, 0);
        continue;
      }

      const posAttr = tr.geo.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = tr.geo.getAttribute('color') as THREE.BufferAttribute;
      tmpCol.copy(tr.mat.color);

      for (let j = 0; j < n; j++) {
        const pt = tr.points[j];
        const prev = tr.points[Math.max(0, j - 1)];
        const next = tr.points[Math.min(n - 1, j + 1)];
        tangent.subVectors(next, prev);
        if (tangent.lengthSq() < 1e-6) tangent.set(0, 0, -1);
        else tangent.normalize();
        toCam.subVectors(camPos, pt);
        if (toCam.lengthSq() < 1e-6) toCam.set(0, 1, 0);
        else toCam.normalize();
        side.crossVectors(tangent, toCam);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        else side.normalize();

        const tNorm = j / (n - 1);
        const halfW = tr.width * Math.sin(tNorm * Math.PI * 0.5) * (0.25 + 0.75 * tNorm);
        const bright = 0.15 + 0.85 * tNorm * tNorm;

        posAttr.setXYZ(j * 2, pt.x + side.x * halfW, pt.y + side.y * halfW, pt.z + side.z * halfW);
        posAttr.setXYZ(j * 2 + 1, pt.x - side.x * halfW, pt.y - side.y * halfW, pt.z - side.z * halfW);
        colAttr.setXYZ(j * 2, tmpCol.r * bright, tmpCol.g * bright, tmpCol.b * bright);
        colAttr.setXYZ(j * 2 + 1, tmpCol.r * bright, tmpCol.g * bright, tmpCol.b * bright);
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      tr.geo.setDrawRange(0, (n - 1) * 6);
    }
  }

  private spawnAirCone(pos: THREE.Vector3, dir: THREE.Vector3, col: number, scale = 1): void {
    const d = dir.clone();
    if (d.lengthSq() < 1e-5) return;
    d.normalize();
    const coneMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: col,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(this.tailConeGeo, coneMat);
    const ring = new THREE.Mesh(this.shockTorusGeo, ringMat);
    const grp = new THREE.Group();
    grp.position.copy(pos);
    grp.lookAt(pos.clone().add(d));
    cone.scale.set(0.32 * scale, 0.32 * scale, 0.9 * scale);
    ring.scale.setScalar(0.24 * scale);
    grp.add(cone, ring);
    this.world.scene.add(grp);

    let age = 0;
    const dur = 0.22;
    this.fx.push((dt) => {
      age += dt;
      const k = Math.min(1, age / dur);
      const fade = 1 - k;
      grp.position.addScaledVector(d, -2.5 * dt);
      cone.scale.set((0.32 + k * 0.72) * scale, (0.32 + k * 0.72) * scale, (0.9 - k * 0.3) * scale);
      ring.scale.setScalar((0.24 + k * 0.95) * scale);
      coneMat.opacity = 0.42 * fade * fade;
      ringMat.opacity = 0.52 * fade;
      if (k >= 1) {
        this.world.scene.remove(grp);
        coneMat.dispose();
        ringMat.dispose();
        return true;
      }
      return false;
    });
  }

  private magicCircleAt(name: string, origin: THREE.Vector3, d: THREE.Vector3): void {
    const mkL = (tex: THREE.Texture, cc: number) => {
      const m = new THREE.Mesh(
        this.portalPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: tex,
          color: cc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      this.world.scene.add(m);
      return m;
    };
    const sp = MAGIC_CIRCLE_SPECS[name] || MAGIC_CIRCLE_SPECS['Fireball'];
    const L1 = mkL(outerTex(sp.o), sp.c1);
    const L2 = mkL(mcTex(name), sp.c2);
    const L3 = mkL(coreTex(name), sp.c1);
    const L4 = mkL(bandTex(sp.o), sp.c2);
    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: sp.c2,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.world.scene.add(flare);

    const dn = d.clone().normalize();
    const cen = origin.clone().addScaledVector(dn, 0.6);
    [L1, L2, L3, L4].forEach((m, idx) => {
      m.position.copy(cen).addScaledVector(dn, idx * 0.035);
      m.lookAt(m.position.clone().add(dn));
    });
    flare.position.copy(cen).addScaledVector(dn, 0.07);
    this.flashLight(cen, sp.c1, 3.2, 0.25, 12);

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const k = Math.min(1, t0 / 0.18);
      const sz = sp.s * (0.5 + 0.5 * (1 - Math.pow(1 - k, 3)));
      const op = (t0 < 0.15 ? t0 / 0.15 : t0 < 0.55 ? 1 : Math.max(0, 1 - (t0 - 0.55) / 0.45)) * 0.58;
      L1.scale.setScalar(sz);
      L2.scale.setScalar(sz * sp.i);
      L3.scale.setScalar(sz * 0.36);
      L4.scale.setScalar(sz * 0.82);
      flare.scale.setScalar(sz * (0.34 + Math.sin(t0 * 14) * 0.04));
      flare.material.opacity = op * 0.42;
      L1.rotateZ(dt * sp.r1);
      L2.rotateZ(dt * sp.r2);
      L3.rotateZ(-dt * sp.r1 * 1.6);
      L4.rotateZ(dt * sp.r1 * 0.5);
      L1.material.opacity = L2.material.opacity = L3.material.opacity = L4.material.opacity = op;
      if (t0 >= 1) {
        [L1, L2, L3, L4].forEach((m) => {
          this.world.scene.remove(m);
          m.material.dispose();
        });
        this.world.scene.remove(flare);
        flare.material.dispose();
        return true;
      }
      return false;
    });
  }

  // Magic Circle Preview & Burst
  private magicCircle(name: string, tier = this.getSpellTier(name)): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.5).sub(from).normalize();
    const mkL = (tex: THREE.Texture, cc: number) => {
      const m = new THREE.Mesh(
        this.portalPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: tex,
          color: cc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      this.world.scene.add(m);
      return m;
    };
    const sp = MAGIC_CIRCLE_SPECS[name] || MAGIC_CIRCLE_SPECS['Fireball'];
    const L1 = mkL(outerTex(sp.o), sp.c1);
    const L2 = mkL(mcTex(name), sp.c2);
    const L3 = mkL(coreTex(name), sp.c1);
    const L4 = mkL(bandTex(sp.o), sp.c2);
    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: sp.c2,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.world.scene.add(flare);

    const cen = from.clone().addScaledVector(d, 0.6);
    [L1, L2, L3, L4].forEach((m, idx) => {
      m.position.copy(cen).addScaledVector(d, idx * 0.035);
      m.lookAt(m.position.clone().add(d));
    });
    flare.position.copy(cen).addScaledVector(d, 0.07);
    this.flashLight(cen, sp.c1, 3.4 + (tier >= 4 ? 1.8 : 0), 0.25 + (tier >= 4 ? 0.1 : 0), 13 + tier * 2);

    const tierScaleBoost = tier >= 5 ? 1.38 : tier === 4 ? 1.24 : tier === 3 ? 1.12 : 1.0;
    const tierSpinBoost = tier >= 5 ? 1.55 : tier === 4 ? 1.32 : 1.0;

    let t0 = 0;
    let rimBurstTimer = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const tp = this.world.tip.getWorldPosition(new THREE.Vector3()).addScaledVector(d, 0.6);
      const k = Math.min(1, t0 / 0.18);
      const pop = tier >= 3 ? Math.sin(k * Math.PI) * (tier >= 4 ? 0.2 : 0.1) : 0;
      const sz = sp.s * tierScaleBoost * (0.5 + 0.5 * (1 - Math.pow(1 - k, 3)) + pop);
      const op = (t0 < 0.15 ? t0 / 0.15 : t0 < 0.55 ? 1 : Math.max(0, 1 - (t0 - 0.55) / 0.45)) * 0.64;
      [L1, L2, L3, L4].forEach((m, idx) => m.position.copy(tp).addScaledVector(d, idx * 0.035));
      flare.position.copy(tp).addScaledVector(d, 0.07);
      L1.scale.setScalar(sz);
      L2.scale.setScalar(sz * sp.i);
      L3.scale.setScalar(sz * 0.36);
      L4.scale.setScalar(sz * 0.82);
      flare.scale.setScalar(sz * (0.28 + Math.sin(t0 * 14) * 0.04));
      flare.material.opacity = op * 0.32;
      L1.rotateZ(dt * sp.r1 * tierSpinBoost);
      L2.rotateZ(dt * sp.r2 * tierSpinBoost);
      L3.rotateZ(-dt * sp.r1 * 1.6 * tierSpinBoost);
      L4.rotateZ(dt * sp.r1 * 0.5 * tierSpinBoost);
      L1.material.opacity = L2.material.opacity = L3.material.opacity = L4.material.opacity = op;

      if (tier >= 3 && t0 < 0.28) {
        rimBurstTimer += dt;
        if (rimBurstTimer >= 0.045) {
          rimBurstTimer = 0;
          const rimR = sz * 0.42;
          const a = rnd() * Math.PI * 2;
          const refAxis = Math.abs(d.y) > 0.92 ? _castAltRef : _castUpRef;
          _castRight.crossVectors(d, refAxis).normalize();
          _castUp.crossVectors(_castRight, d).normalize();
          const pPos = tp.clone().addScaledVector(_castRight, Math.cos(a) * rimR).addScaledVector(_castUp, Math.sin(a) * rimR);
          const pVel = d.clone().multiplyScalar(4.5 + tier).addScaledVector(_castRight, Math.cos(a) * 2.2).addScaledVector(_castUp, Math.sin(a) * 2.2);
          this.spark(rnd() < 0.5 ? sp.c1 : sp.c2, pPos, pVel, 0.26, 0.38);
        }
      }

      if (t0 >= 1) {
        [L1, L2, L3, L4].forEach((m) => {
          this.world.scene.remove(m);
          m.material.dispose();
        });
        this.world.scene.remove(flare);
        flare.material.dispose();
        return true;
      }
      return false;
    });
  }

  private clearCleavePreview(): void {
    if (this.localVoidGale) {
      this.localVoidGale.setCleaveCharge(0);
    }
    if (!this.cleavePreview) return;
    const cp = this.cleavePreview;
    this.world.scene.remove(cp.grp);
    cp.bladeMat.dispose();
    cp.coreMat.dispose();
    cp.outerMat.dispose();
    cp.glow.material.dispose();
    cp.razorGlow.material.dispose();
    cp.rayOuter.geometry.dispose();
    cp.rayOuterMat.dispose();
    cp.rayCore.geometry.dispose();
    cp.rayCoreMat.dispose();
    this.cleavePreview = null;
  }

  private clearWaterOrbPreview(): void {
    if (!this.waterOrbPreview) return;
    this.disposeSwordVisual(this.waterOrbPreview.grp);
    this.waterOrbPreview = null;
  }

  private clearInfernoDriveHold(): void {
    if (!this.infernoDriveHold) return;
    const idh = this.infernoDriveHold;
    this.world.scene.remove(idh.rig.group);
    this.world.scene.remove(idh.sealGrp);
    idh.rig.dispose();
    idh.sealMesh.geometry.dispose();
    idh.sealMat.dispose();
    this.infernoDriveHold = null;
  }

  private clearSpellHoldPreview(): void {
    if (!this.spellHoldPreview) return;
    const sp = this.spellHoldPreview;
    this.world.scene.remove(sp.grp);
    if (sp.disposeRig) sp.disposeRig();
    sp.mats.forEach((m) => m.dispose());
    sp.customGeos.forEach((g) => g.dispose());
    this.spellHoldPreview = null;
  }

  private clearChargeConduit(): void {
    if (!this.chargeConduit) return;
    const cc = this.chargeConduit;
    this.world.scene.remove(cc.outer);
    this.world.scene.remove(cc.core);
    cc.outerMat.dispose();
    cc.coreMat.dispose();
    this.chargeConduit = null;
  }

  private buildSpellHoldPreview(name: string): NonNullable<SigilDuelEngine['spellHoldPreview']> {
    const sp = MAGIC_CIRCLE_SPECS[name] || MAGIC_CIRCLE_SPECS['Fireball'];
    const grp = new THREE.Group();
    const mats: THREE.Material[] = [];
    const customGeos: THREE.BufferGeometry[] = [];
    let spinObj: THREE.Object3D | undefined;
    let spinZ = 0;
    let spinY = 0;
    let orientToAim = true;
    let animatePreview: ((dt: number, elapsed: number) => void) | undefined;
    let disposeRig: (() => void) | undefined;

    const addMat = <T extends THREE.Material>(m: T): T => {
      mats.push(m);
      return m;
    };
    const addGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      customGeos.push(g);
      return g;
    };

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: sp.c2,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    addMat(halo.material);
    halo.scale.setScalar(1.55);
    grp.add(halo);

    switch (name) {
      case 'Fireball': {
        const coreMat = addMat(new THREE.MeshBasicMaterial({ map: getMagmaCrackTex(), color: 0xff7a22, transparent: true, opacity: 0.96 }));
        const core = new THREE.Mesh(this.fireGeo, coreMat);
        core.scale.setScalar(0.45);
        const coronaMat = addMat(createFresnelPlasmaMaterial(0xf97316, 0xfef08a, 0.82, 1.9, true));
        const corona = new THREE.Mesh(this.sphereGeo, coronaMat);
        corona.scale.setScalar(0.58);
        const tailMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xff8822, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const tail = new THREE.Mesh(this.tailConeGeo, tailMat);
        tail.scale.set(0.45, 0.45, 1.25);
        grp.add(core, corona, tail);
        spinObj = core;
        spinY = 3.5;
        spinZ = 2.6;
        break;
      }
      case 'Dark orb': {
        const dkGrp = new THREE.Group();
        const coreMat = addMat(new THREE.MeshBasicMaterial({ color: 0x05010a }));
        const core = new THREE.Mesh(this.sphereGeo, coreMat);
        core.scale.setScalar(0.35);
        const shellMat = addMat(createFresnelPlasmaMaterial(0x2e1065, 0xc084fc, 0.9, 2.0, true));
        const shell = new THREE.Mesh(this.sphereGeo, shellMat);
        shell.scale.setScalar(0.46);
        const rimMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xa855f7, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring1 = new THREE.Mesh(this.shockTorusGeo, rimMat);
        ring1.scale.setScalar(0.54);
        ring1.rotation.x = Math.PI * 0.35;
        const ring2 = new THREE.Mesh(this.shockTorusGeo, rimMat);
        ring2.scale.setScalar(0.48);
        ring2.rotation.y = Math.PI * 0.42;
        dkGrp.add(core, shell, ring1, ring2);
        grp.add(dkGrp);
        spinObj = dkGrp;
        spinY = -3.8;
        spinZ = 3.0;
        break;
      }
      case 'Solar flare': {
        const coreMat = addMat(new THREE.MeshBasicMaterial({ map: getMagmaCrackTex(), color: 0xfbbf24, transparent: true, opacity: 0.98 }));
        const core = new THREE.Mesh(this.fireGeo, coreMat);
        core.scale.setScalar(0.48);
        const coronaMat = addMat(createFresnelPlasmaMaterial(0xf59e0b, 0xffffff, 0.88, 1.7, true));
        const corona = new THREE.Mesh(this.sphereGeo, coronaMat);
        corona.scale.setScalar(0.62);
        const rays = new THREE.Group();
        const rayMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfde047, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring1 = new THREE.Mesh(this.shockTorusGeo, rayMat);
        ring1.scale.setScalar(0.75);
        ring1.rotation.x = Math.PI * 0.36;
        const ring2 = new THREE.Mesh(this.shockTorusGeo, rayMat);
        ring2.scale.setScalar(0.68);
        ring2.rotation.y = Math.PI * 0.42;
        rays.add(ring1, ring2);
        grp.add(core, corona, rays);
        spinObj = rays;
        spinZ = 4.2;
        spinY = 3.0;
        break;
      }
      case 'Mud attack': {
        const mMat = addMat(new THREE.MeshStandardMaterial({ map: this.world.mudTex, color: 0x6b4a2e, emissive: 0x3b2312, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.12 }));
        const core = new THREE.Mesh(this.mudGeo, mMat);
        core.scale.setScalar(0.48);
        const rimMat = addMat(new THREE.MeshBasicMaterial({ map: this.world.mudBubbleTex, color: 0x9a6f44, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }));
        const tail = new THREE.Mesh(this.tailConeGeo, rimMat);
        tail.scale.set(0.42, 0.42, 0.95);
        grp.add(core, tail);
        spinObj = core;
        spinY = 2.8;
        spinZ = 2.2;
        break;
      }
      case 'Stone shot': {
        const sMat = addMat(new THREE.MeshStandardMaterial({ map: getMagmaCrackTex(), bumpMap: this.world.earthTex, bumpScale: 0.9, color: 0xd6c7a9, emissive: 0x92400e, emissiveIntensity: 0.45, roughness: 0.8, flatShading: true }));
        const rock = new THREE.Mesh(this.stoneGeo, sMat);
        rock.scale.setScalar(1.65);
        const streakMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xbae6fd, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const streak = new THREE.Mesh(this.tailConeGeo, streakMat);
        streak.scale.set(0.46, 0.46, 1.25);
        grp.add(rock, streak);
        spinObj = rock;
        spinY = 3.8;
        spinZ = 2.8;
        break;
      }
      case 'Rock drill': {
        const dMat = addMat(new THREE.MeshStandardMaterial({ map: getMagmaCrackTex(), bumpMap: this.world.earthTex, bumpScale: 1.0, color: 0xb98a4a, emissive: 0xc2410c, emissiveIntensity: 0.5, roughness: 0.72, flatShading: true }));
        const drill = new THREE.Mesh(this.drillGeo, dMat);
        drill.scale.setScalar(0.55);
        const shearMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfef08a, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const shear = new THREE.Mesh(this.tailConeGeo, shearMat);
        shear.scale.set(0.36, 0.36, 1.35);
        grp.add(drill, shear);
        spinObj = drill;
        spinZ = 10.5;
        break;
      }
      case 'Ice spike': {
        const fan = new THREE.Group();
        const iMat = addMat(new THREE.MeshStandardMaterial({ map: getCrystalFacetTex(), color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.34, metalness: 0.08, transparent: true, opacity: 0.92 }));
        const cMat = addMat(createFresnelPlasmaMaterial(0x38bdf8, 0xbae6fd, 0.38, 1.8, true));
        [-0.28, 0, 0.28].forEach((ang, idx) => {
          const lance = new THREE.Mesh(this.iceGeo, iMat);
          lance.rotation.y = ang;
          lance.scale.setScalar(idx === 1 ? 0.54 : 0.44);
          lance.position.x = Math.sin(ang) * 0.25;
          const aura = new THREE.Mesh(this.iceGeo, cMat);
          aura.scale.set(1.22, 1.22, 1.06);
          lance.add(aura);
          fan.add(lance);
        });
        grp.add(fan);
        break;
      }
      case 'Void gale': {
        const triad = new THREE.Group();
        const vMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0x7c3aed, transparent: true, opacity: 0.94, side: THREE.DoubleSide }));
        const eMat = addMat(new THREE.MeshBasicMaterial({ color: 0xf5f3ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        [0.45, -0.5, 0.1].forEach((tilt, i) => {
          const holder = new THREE.Group();
          const b = new THREE.Mesh(this.voidCrescentGeo, vMat);
          const edge = new THREE.Mesh(this.voidCrescentGeo, eMat);
          edge.scale.set(0.94, 0.7, 0.94);
          holder.add(b, edge);
          holder.scale.setScalar(0.38);
          holder.rotation.z = tilt;
          const a = (i / 3) * Math.PI * 2;
          holder.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, (i - 1) * 0.08);
          triad.add(holder);
        });
        grp.add(triad);
        spinObj = triad;
        spinZ = 4.6;
        break;
      }
      case 'Gate of blades': {
        const sword = this.buildSwordMesh(0xfbbf24, true);
        sword.scale.setScalar(0.65);
        sword.traverse((o) => {
          if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) {
            const m = (o as THREE.Mesh).material;
            if (m) (Array.isArray(m) ? m : [m]).forEach((mat) => addMat(mat));
          }
        });
        grp.add(sword);
        spinObj = sword;
        spinZ = 1.8;
        break;
      }
      case 'Flame tornado': {
        orientToAim = false;
        const previewTornado = buildFireTornadoModel({
          bandTex: getFireTornadoBandTex(),
          preview: true,
          height: 1.48,
          baseRadius: 0.11,
          topRadius: 0.56,
        });
        previewTornado.group.position.y = -0.68;
        previewTornado.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) addGeo(mesh.geometry);
          if (mesh.material) {
            const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            list.forEach((m) => addMat(m));
          }
        });
        grp.add(previewTornado.group);
        spinObj = previewTornado.group;
        spinY = 5.4;
        break;
      }
      case 'Skylaunch': {
        orientToAim = false;
        const previewSky = buildSkyLaunchModel({
          streamTex: getSkyLaunchStreamTex(),
          preview: true,
          height: 1.5,
          baseRadius: 0.16,
          topRadius: 0.56,
        });
        previewSky.group.position.y = -0.68;
        previewSky.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) addGeo(mesh.geometry);
          if (mesh.material) {
            const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            list.forEach((m) => addMat(m));
          }
        });
        grp.add(previewSky.group);
        spinObj = previewSky.group;
        spinY = 5.6;
        break;
      }
      case 'Wind dash':
      case 'Wind burst': {
        const wGeo = addGeo(new THREE.ConeGeometry(0.38, 1.25, 14, 1, true).rotateX(Math.PI / 2));
        const wMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: sp.c1, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const wMesh = new THREE.Mesh(wGeo, wMat);
        const wRing = new THREE.Mesh(this.shockTorusGeo, addMat(new THREE.MeshBasicMaterial({ color: sp.c2, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })));
        wRing.scale.setScalar(0.42);
        grp.add(wMesh, wRing);
        spinObj = wMesh;
        spinZ = 7.2;
        break;
      }
      case 'Steam attack':
      case 'Smoke screen': {
        const cluster = new THREE.Group();
        const col = name === 'Steam attack' ? 0xe2e8f0 : 0x64748b;
        const pMat = addMat(new THREE.MeshBasicMaterial({ map: name === 'Steam attack' ? this.world.steamTex : this.world.smokeTex, color: col, transparent: true, opacity: 0.78, depthWrite: false }));
        [
          [0, 0, 0, 0.36],
          [-0.28, 0.14, -0.1, 0.28],
          [0.28, -0.1, 0.08, 0.3],
        ].forEach(([x, y, z, s]) => {
          const puff = new THREE.Mesh(this.mudGeo, pMat);
          puff.position.set(x, y, z);
          puff.scale.setScalar(s);
          cluster.add(puff);
        });
        grp.add(cluster);
        spinObj = cluster;
        spinY = 2.6;
        spinZ = 2.0;
        break;
      }
      case 'Stone pillar': {
        orientToAim = false;
        const bGeo = addGeo(new THREE.BoxGeometry(0.7, 1.05, 0.26));
        const bMat = addMat(new THREE.MeshStandardMaterial({ map: this.world.stoneTex, emissiveMap: this.world.runeEmissiveTex, emissive: 0xffd060, emissiveIntensity: 0.7, color: 0xd6c7a9, roughness: 0.85, flatShading: true }));
        grp.add(new THREE.Mesh(bGeo, bMat));
        break;
      }
      case 'Spike field': {
        orientToAim = false;
        const cluster = new THREE.Group();
        const spGeo = addGeo(new THREE.ConeGeometry(0.13, 0.76, 5).translate(0, 0.38, 0));
        const spMat = addMat(new THREE.MeshStandardMaterial({ map: getMagmaCrackTex(), color: 0xc49a6c, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.85, flatShading: true }));
        [
          [0, 0, 0, 1.0],
          [-0.28, 0, 0.16, 0.75],
          [0.28, 0, 0.16, 0.78],
          [0, 0, -0.28, 0.82],
        ].forEach(([x, y, z, sc]) => {
          const m = new THREE.Mesh(spGeo, spMat);
          m.position.set(x, y - 0.3, z);
          m.scale.setScalar(sc);
          m.rotation.z = -x * 0.6;
          m.rotation.x = z * 0.6;
          cluster.add(m);
        });
        grp.add(cluster);
        spinObj = cluster;
        spinY = 2.0;
        break;
      }
      case 'Tree root attack': {
        orientToAim = false;
        const rootRig = buildTreeRootPrisonModel({
          barkTex: getAncientBarkVeinTex(),
          leafTex: getRootLeafClusterTex(),
          preview: true,
          radius: 0.42,
          height: 0.94,
        });
        rootRig.group.position.y = -0.38;
        grp.add(rootRig.group);
        spinObj = rootRig.group;
        spinY = 0.85;
        animatePreview = (dt: number, elapsed: number) => {
          rootRig.animate(dt, elapsed, 1.0, 1.0, 0.35 + 0.25 * Math.sin(elapsed * 3.8));
        };
        disposeRig = () => rootRig.dispose();
        break;
      }
      case 'Lightning strike': {
        orientToAim = false;
        const bolt = new THREE.Group();
        const lMat = addMat(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false }));
        const gMat = addMat(new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false }));
        const segGeo = addGeo(new THREE.BoxGeometry(0.11, 0.52, 0.11));
        const glowSegGeo = addGeo(new THREE.BoxGeometry(0.22, 0.56, 0.22));
        [
          [0.08, 0.34, 0.42],
          [-0.04, 0, -0.5],
          [0.06, -0.34, 0.42],
        ].forEach(([px, py, rz]) => {
          const s = new THREE.Mesh(segGeo, lMat);
          s.position.set(px, py, 0);
          s.rotation.z = rz;
          const sg = new THREE.Mesh(glowSegGeo, gMat);
          sg.position.set(px, py, 0);
          sg.rotation.z = rz;
          bolt.add(s, sg);
        });
        grp.add(bolt);
        spinObj = bolt;
        spinY = 4.4;
        break;
      }
      case 'Fire dragon': {
        const dGrp = new THREE.Group();
        const dMat = addMat(new THREE.MeshBasicMaterial({ map: getMagmaCrackTex(), color: 0xf97316, transparent: true, opacity: 0.96 }));
        const snoutGeo = addGeo(new THREE.ConeGeometry(0.28, 0.95, 7).rotateX(Math.PI / 2).translate(0, 0, 0.15));
        const hornGeo = addGeo(new THREE.ConeGeometry(0.07, 0.55, 5).rotateX(-0.95));
        const hMat = addMat(new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.98 }));
        const head = new THREE.Mesh(snoutGeo, dMat);
        const hL = new THREE.Mesh(hornGeo, hMat);
        hL.position.set(-0.18, 0.22, -0.22);
        hL.rotation.z = 0.35;
        const hR = new THREE.Mesh(hornGeo, hMat);
        hR.position.set(0.18, 0.22, -0.22);
        hR.rotation.z = -0.35;
        dGrp.add(head, hL, hR);
        grp.add(dGrp);
        spinObj = dGrp;
        spinZ = 1.4;
        break;
      }
      case 'Crystal barrier': {
        const crGrp = new THREE.Group();
        const spireGeoC = addGeo(new THREE.CylinderGeometry(0.06, 0.14, 0.68, 6));
        const spireGeoS = addGeo(new THREE.CylinderGeometry(0.04, 0.11, 0.48, 6));
        const ringGeo = addGeo(new THREE.RingGeometry(0.32, 0.42, 6).rotateX(Math.PI / 2));
        const cMat = addMat(new THREE.MeshStandardMaterial({ map: getCrystalFacetTex(), color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.32, transparent: true, opacity: 0.88, flatShading: true, roughness: 0.34, metalness: 0.1 }));
        const eMat = addMat(new THREE.LineBasicMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.95 }));
        const rMat = addMat(new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const centerSpire = new THREE.Mesh(spireGeoC, cMat);
        centerSpire.position.y = 0.08;
        centerSpire.add(new THREE.LineSegments(addGeo(new THREE.EdgesGeometry(spireGeoC)), eMat));
        const leftSpire = new THREE.Mesh(spireGeoS, cMat);
        leftSpire.position.set(-0.2, -0.02, 0.04);
        leftSpire.rotation.z = 0.24;
        leftSpire.add(new THREE.LineSegments(addGeo(new THREE.EdgesGeometry(spireGeoS)), eMat));
        const rightSpire = new THREE.Mesh(spireGeoS, cMat);
        rightSpire.position.set(0.2, -0.02, 0.04);
        rightSpire.rotation.z = -0.24;
        rightSpire.add(new THREE.LineSegments(addGeo(new THREE.EdgesGeometry(spireGeoS)), eMat));
        const baseRing = new THREE.Mesh(ringGeo, rMat);
        baseRing.position.y = -0.24;
        crGrp.add(centerSpire, leftSpire, rightSpire, baseRing);
        grp.add(crGrp);
        spinObj = crGrp;
        spinY = 2.6;
        break;
      }
      case 'Small black hole': {
        orientToAim = false;
        const bhRig = buildBlackHoleModel({
          accretionTex: getBlackHoleAccretionTex(),
          lensingTex: getBlackHoleLensingHaloTex(),
          preview: true,
          radius: 0.56,
        });
        grp.add(bhRig.group);
        spinObj = bhRig.group;
        spinY = 0.85;
        animatePreview = (dt: number, elapsed: number) => {
          bhRig.animate(dt, elapsed, 1.0, 1.15);
        };
        disposeRig = () => bhRig.dispose();
        break;
      }
      case 'Grave hands': {
        orientToAim = false;
        const graveRig = buildGraveHandsModel({
          boneTex: getGraveBoneTex(),
          preview: true,
        });
        graveRig.group.position.y = -0.34;
        grp.add(graveRig.group);
        spinObj = graveRig.group;
        spinY = 1.05;
        animatePreview = (dt: number, elapsed: number) => {
          const curl = 0.4 + 0.35 * Math.sin(elapsed * 4.2);
          graveRig.animate(dt, elapsed, 1.0, 0.0, curl, 1.0);
        };
        disposeRig = () => graveRig.dispose();
        break;
      }
      case 'Shadow blink':
      case 'Shadow clone': {
        const pGeo = addGeo(new THREE.OctahedronGeometry(0.45, 0));
        const pMat = addMat(createFresnelPlasmaMaterial(0x3b0764, 0xc4b5fd, 0.88, 1.8, true));
        const coreMat = addMat(new THREE.MeshBasicMaterial({ color: 0x0f0520, transparent: true, opacity: 0.9 }));
        const pMesh = new THREE.Mesh(pGeo, pMat);
        const innerMesh = new THREE.Mesh(pGeo, coreMat);
        innerMesh.scale.setScalar(0.66);
        pMesh.add(innerMesh);
        grp.add(pMesh);
        spinObj = pMesh;
        spinY = 4.2;
        break;
      }
      case 'Soul drain': {
        const orbs = new THREE.Group();
        const sMat = addMat(createFresnelPlasmaMaterial(0x0d9488, 0x5eead4, 0.95, 1.8, true));
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const orb = new THREE.Mesh(this.sphereGeo, sMat);
          orb.scale.setScalar(0.15);
          orb.position.set(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0);
          orbs.add(orb);
        }
        grp.add(orbs);
        spinObj = orbs;
        spinZ = 5.5;
        break;
      }
      case 'Radiant beam': {
        const bGeo = addGeo(new THREE.CylinderGeometry(0.16, 0.04, 1.35, 12).rotateX(Math.PI / 2).translate(0, 0, 0.25));
        const bMat = addMat(createEnergyBeamMaterial(0xffffff, 0xfbbf24, 0.94));
        const cGeo = addGeo(new THREE.CylinderGeometry(0.06, 0.02, 1.4, 8).rotateX(Math.PI / 2).translate(0, 0, 0.25));
        const cMat = addMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false }));
        grp.add(new THREE.Mesh(bGeo, bMat), new THREE.Mesh(cGeo, cMat));
        break;
      }
      case 'Meteoric': {
        const mRig = buildMeteoricBeamModel({
          coreTex: getMeteoricBeamCoreTex(),
          impactTex: getMeteoricImpactSealTex(),
          flareTex: getAttackFlareTex(),
          outerRingTex: outerTex(59),
          muzzleCoreTex: coreTex('Meteoric'),
          preview: true,
          radiusScale: 0.22,
        });
        const pvFrom = new THREE.Vector3(0, 0, -0.35);
        const pvEnd = new THREE.Vector3(0, 0, 1.2);
        mRig.update(0.016, 0, pvFrom, pvEnd, null, 1.0, 1.0);
        grp.add(mRig.group);
        animatePreview = (dt: number, elapsed: number) => {
          const p = 0.94 + Math.sin(elapsed * 22) * 0.08;
          mRig.update(dt, elapsed, pvFrom, pvEnd, null, 1.0, p);
        };
        disposeRig = () => mRig.dispose();
        break;
      }
      case 'Leviathan Abyss': {
        orientToAim = false;
        const lvRig = buildLeviathanAbyssModel({
          scaleTex: getLeviathanScaleTex(),
          whirlpoolTex: getLeviathanWhirlpoolTex(),
          finTex: getLeviathanFinMembraneTex(),
          sealTex: outerTex(40),
          preview: true,
          radius: 0.62,
        });
        lvRig.group.position.y = -0.26;
        grp.add(lvRig.group);
        spinObj = lvRig.group;
        spinY = 0.65;
        animatePreview = (dt: number, elapsed: number) => {
          lvRig.animate(dt, elapsed, 'preview', elapsed, 1.0, 0.25 + 0.15 * Math.sin(elapsed * 4.5), 0);
        };
        disposeRig = () => lvRig.dispose();
        break;
      }
      case 'Inferno Drive': {
        orientToAim = false;
        const idRig = buildInfernoDriveModel({
          photoTex: getInfernoDrivePhotosphereTex(),
          flareTex: getInfernoDriveFlareTex(),
          preview: true,
          radius: 0.36,
        });
        grp.add(idRig.group);
        spinObj = idRig.group;
        spinY = 0.72;
        animatePreview = (dt: number, elapsed: number) => {
          idRig.animate(dt, elapsed, 'preview', elapsed, 1.0);
        };
        disposeRig = () => idRig.dispose();
        break;
      }
      case 'Tectonic Titan': {
        orientToAim = false;
        const ttRig = buildTectonicTitanModel({
          basaltTex: getTectonicBasaltTex(),
          runeTex: getTectonicRuneTrimTex(),
          preview: true,
          radius: 0.62,
        });
        ttRig.group.position.y = -0.18;
        grp.add(ttRig.group);
        spinObj = ttRig.group;
        spinY = 0.52;
        animatePreview = (dt: number, elapsed: number) => {
          ttRig.animate(dt, elapsed, 'preview', elapsed, 1.0);
        };
        disposeRig = () => ttRig.dispose();
        break;
      }
      case 'Tectonic Titan': {
        orientToAim = false;
        const ttRig = buildTectonicTitanModel({
          basaltTex: getTectonicBasaltTex(),
          runeTex: getTectonicRuneTrimTex(),
          preview: true,
          radius: 0.62,
        });
        ttRig.group.position.y = -0.18;
        grp.add(ttRig.group);
        spinObj = ttRig.group;
        spinY = 0.52;
        animatePreview = (dt: number, elapsed: number) => {
          ttRig.animate(dt, elapsed, 'preview', elapsed, 1.0);
        };
        disposeRig = () => ttRig.dispose();
        break;
      }
      case 'Meteor shower': {
        const mMat = addMat(new THREE.MeshStandardMaterial({ map: getMagmaCrackTex(), color: 0x3b180c, emissive: 0xea580c, emissiveIntensity: 1.2, roughness: 0.72 }));
        const core = new THREE.Mesh(this.stoneGeo, mMat);
        core.scale.setScalar(1.65);
        const auraMat = addMat(createFresnelPlasmaMaterial(0xea580c, 0xfef08a, 0.85, 1.9, true));
        const aura = new THREE.Mesh(this.sphereGeo, auraMat);
        aura.scale.setScalar(0.58);
        const ringMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfde047, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring = new THREE.Mesh(this.shockTorusGeo, ringMat);
        ring.scale.setScalar(0.64);
        ring.rotation.x = Math.PI / 2;
        grp.add(core, aura, ring);
        spinObj = core;
        spinY = 5.0;
        break;
      }
      case 'Chain lightning': {
        const bolt = new THREE.Group();
        const lMat = addMat(new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false }));
        const gMat = addMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
        const segGeo = addGeo(new THREE.BoxGeometry(0.09, 0.6, 0.09));
        const glowGeo = addGeo(new THREE.BoxGeometry(0.2, 0.64, 0.2));
        [-0.2, 0, 0.2].forEach((x, i) => {
          const seg = new THREE.Mesh(segGeo, lMat);
          seg.position.set(x, (i - 1) * 0.25, 0);
          seg.rotation.z = (i - 1) * 0.5;
          const g = new THREE.Mesh(glowGeo, gMat);
          g.position.copy(seg.position);
          g.rotation.z = seg.rotation.z;
          bolt.add(seg, g);
        });
        grp.add(bolt);
        spinObj = bolt;
        spinZ = 7.2;
        break;
      }
      case 'Tsunami wave': {
        const tGeo = addGeo(new THREE.CylinderGeometry(0.5, 0.2, 1.2, 14, 1, true).rotateZ(Math.PI / 2));
        const tMat = addMat(createFresnelPlasmaMaterial(0x0284c7, 0xbae6fd, 0.88, 1.9, true));
        const wave = new THREE.Mesh(tGeo, tMat);
        grp.add(wave);
        spinObj = wave;
        spinY = 3.5;
        break;
      }
      case 'Supernova': {
        const sMat = addMat(createFresnelPlasmaMaterial(0xffffff, 0xf97316, 0.96, 1.7, true));
        const core = new THREE.Mesh(this.sphereGeo, sMat);
        core.scale.setScalar(0.48);
        const ringMat = addMat(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring1 = new THREE.Mesh(this.shockTorusGeo, ringMat);
        ring1.scale.setScalar(0.7);
        const ring2 = new THREE.Mesh(this.shockTorusGeo, ringMat);
        ring2.scale.setScalar(0.78);
        ring2.rotation.set(Math.PI / 3, Math.PI / 4, 0);
        grp.add(core, ring1, ring2);
        spinObj = core;
        spinY = 4.5;
        spinZ = 3.0;
        break;
      }
      case 'Abyssal chains': {
        const chGrp = new THREE.Group();
        const linkGeo = addGeo(new THREE.TorusGeometry(0.22, 0.055, 6, 14));
        const linkMat1 = addMat(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.95 }));
        const linkMat2 = addMat(new THREE.MeshStandardMaterial({ color: 0x1e1035, emissive: 0x6b21a8, emissiveIntensity: 0.85, roughness: 0.4, metalness: 0.7 }));
        const core = new THREE.Mesh(this.sphereGeo, addMat(createFresnelPlasmaMaterial(0x581c87, 0xe9d5ff, 0.9, 1.8, true)));
        core.scale.setScalar(0.24);
        chGrp.add(core);
        for (let i = 0; i < 4; i++) {
          const link = new THREE.Mesh(linkGeo, i % 2 === 0 ? linkMat1 : linkMat2);
          link.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.24, Math.sin((i / 4) * Math.PI * 2) * 0.24, 0);
          link.rotation.set(i * 0.8, i * 0.6, (i / 4) * Math.PI * 2);
          chGrp.add(link);
        }
        grp.add(chGrp);
        spinObj = chGrp;
        spinY = 3.2;
        spinZ = 2.6;
        break;
      }
      case 'Time dilation': {
        const tmGrp = new THREE.Group();
        const outerGeo = addGeo(new THREE.TorusGeometry(0.56, 0.045, 8, 24));
        const innerGeo = addGeo(new THREE.TorusGeometry(0.36, 0.035, 6, 20).rotateX(Math.PI / 3));
        const handGeo = addGeo(new THREE.BoxGeometry(0.05, 0.42, 0.04).translate(0, 0.16, 0));
        const ringMat = addMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
        const goldMat = addMat(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
        const core = new THREE.Mesh(this.sphereGeo, addMat(createFresnelPlasmaMaterial(0x4c1d95, 0x38bdf8, 0.75, 2.0, true)));
        core.scale.setScalar(0.3);
        const hand1 = new THREE.Mesh(handGeo, goldMat);
        const hand2 = new THREE.Mesh(handGeo, ringMat);
        hand2.scale.setScalar(0.72);
        hand2.rotation.z = -1.9;
        tmGrp.add(core, new THREE.Mesh(outerGeo, ringMat), new THREE.Mesh(innerGeo, goldMat), hand1, hand2);
        grp.add(tmGrp);
        spinObj = tmGrp;
        spinZ = -2.8;
        spinY = 1.6;
        break;
      }
      case 'Gravity slam': {
        const gvGrp = new THREE.Group();
        const coreMat = addMat(createFresnelPlasmaMaterial(0x1e1035, 0xc084fc, 0.95, 1.9, true));
        const haloMat = addMat(new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
        const rockMat = addMat(new THREE.MeshStandardMaterial({ map: getMagmaCrackTex(), color: 0x6b7280, roughness: 0.8, emissive: 0x5b21b6, emissiveIntensity: 0.6 }));
        const core = new THREE.Mesh(this.sphereGeo, coreMat);
        core.scale.setScalar(0.28);
        const ring = new THREE.Mesh(this.shockTorusGeo, haloMat);
        ring.scale.setScalar(0.56);
        ring.rotation.x = Math.PI * 0.38;
        gvGrp.add(core, ring);
        for (let i = 0; i < 4; i++) {
          const shard = new THREE.Mesh(this.stoneGeo, rockMat);
          const ang = (i / 4) * Math.PI * 2;
          shard.position.set(Math.cos(ang) * 0.48, (i % 2 === 0 ? 1 : -1) * 0.14, Math.sin(ang) * 0.48);
          shard.scale.setScalar(0.32);
          gvGrp.add(shard);
        }
        grp.add(gvGrp);
        spinObj = gvGrp;
        spinY = 3.6;
        spinZ = 1.1;
        break;
      }
      case 'Arcane siphon': {
        const syGrp = new THREE.Group();
        const coreMat = addMat(createFresnelPlasmaMaterial(0x0d9488, 0x5eead4, 0.95, 1.9, true));
        const ringMat = addMat(new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
        const core = new THREE.Mesh(this.sphereGeo, coreMat);
        core.scale.setScalar(0.26);
        const ring1 = new THREE.Mesh(this.shockTorusGeo, coreMat);
        ring1.scale.setScalar(0.5);
        const ring2 = new THREE.Mesh(this.shockTorusGeo, ringMat);
        ring2.scale.setScalar(0.5);
        ring2.rotation.y = Math.PI / 2;
        syGrp.add(core, ring1, ring2);
        grp.add(syGrp);
        spinObj = syGrp;
        spinY = 4.0;
        spinZ = 2.4;
        break;
      }
      case 'Void cataclysm': {
        const vcGrp = new THREE.Group();
        const coreMat = addMat(new THREE.MeshBasicMaterial({ color: 0x05010a }));
        const shellMat = addMat(createFresnelPlasmaMaterial(0x450a0a, 0xef4444, 0.94, 1.8, true));
        const flareMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xdc2626, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
        const core = new THREE.Mesh(this.sphereGeo, coreMat);
        core.scale.setScalar(0.26);
        const shell = new THREE.Mesh(this.sphereGeo, shellMat);
        shell.scale.setScalar(0.36);
        const ring = new THREE.Mesh(this.shockTorusGeo, flareMat);
        ring.scale.setScalar(0.62);
        ring.rotation.x = Math.PI * 0.42;
        vcGrp.add(core, shell, ring);
        grp.add(vcGrp);
        spinObj = vcGrp;
        spinY = 4.6;
        spinZ = -3.1;
        break;
      }
      case 'Magma Proximity Mines': {
        const mGrp = new THREE.Group();
        const baseGeo = addGeo(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 10));
        const baseMat = addMat(new THREE.MeshStandardMaterial({ map: getMagmaCrackTex(), color: 0x2a140d, emissive: 0xea580c, emissiveIntensity: 0.55, roughness: 0.85 }));
        const core = new THREE.Mesh(this.sphereGeo, addMat(createFirePlasmaMaterial(0xfef08a, 0xf97316, 0.95)));
        core.scale.setScalar(0.24);
        core.position.y = 0.08;
        const ring = new THREE.Mesh(this.shockTorusGeo, addMat(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })));
        ring.scale.setScalar(0.56);
        ring.rotation.x = Math.PI / 2;
        mGrp.add(new THREE.Mesh(baseGeo, baseMat), core, ring);
        grp.add(mGrp);
        spinObj = mGrp;
        spinY = 2.8;
        break;
      }
      case 'Dimensional Swap': {
        const swGrp = new THREE.Group();
        const core = new THREE.Mesh(this.sphereGeo, addMat(createFresnelPlasmaMaterial(0x1e0638, 0xfde047, 0.95, 1.9, true)));
        core.scale.setScalar(0.26);
        const r1 = new THREE.Mesh(this.shockTorusGeo, addMat(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })));
        r1.scale.setScalar(0.54);
        const r2 = new THREE.Mesh(this.shockTorusGeo, addMat(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })));
        r2.scale.setScalar(0.54);
        r2.rotation.y = Math.PI / 2;
        swGrp.add(core, r1, r2);
        grp.add(swGrp);
        spinObj = swGrp;
        spinY = 4.2;
        spinZ = 2.8;
        break;
      }
      case 'Returning Void Chakram': {
        const ckGrp = new THREE.Group();
        const bMat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0x2dd4bf, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
        const eMat = addMat(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const b1 = new THREE.Mesh(this.voidCrescentGeo, bMat);
        b1.scale.setScalar(0.38);
        b1.position.x = 0.14;
        const b2 = new THREE.Mesh(this.voidCrescentGeo, bMat);
        b2.scale.setScalar(0.38);
        b2.rotation.z = Math.PI;
        b2.position.x = -0.14;
        const halo = new THREE.Mesh(this.shockTorusGeo, eMat);
        halo.scale.setScalar(0.54);
        ckGrp.add(b1, b2, halo);
        grp.add(ckGrp);
        spinObj = ckGrp;
        spinZ = 9.5;
        break;
      }
      default: {
        // Sunburst & Forbidden 5-slot seals: Fresnel core + dual orbiting glyph sigil rings
        const isForb = isForbiddenSpell(name);
        const coreGrp = new THREE.Group();
        const stGeo = addGeo(new THREE.OctahedronGeometry(isForb ? 0.44 : 0.36, 1));
        const stMat = addMat(createFresnelPlasmaMaterial(sp.c1, sp.c2, 0.95, 1.7, true));
        const star = new THREE.Mesh(stGeo, stMat);
        coreGrp.add(star);
        const r1Mat = addMat(new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: sp.c2, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring1 = new THREE.Mesh(this.shockTorusGeo, r1Mat);
        ring1.scale.setScalar(isForb ? 0.72 : 0.56);
        ring1.rotation.x = Math.PI / 3;
        coreGrp.add(ring1);
        if (isForb) {
          const r2Mat = addMat(new THREE.MeshBasicMaterial({ map: mcTex(name), color: sp.c1, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
          const seal = new THREE.Mesh(this.portalPlaneGeo, r2Mat);
          seal.scale.setScalar(1.38);
          coreGrp.add(seal);
        }
        grp.add(coreGrp);
        spinObj = coreGrp;
        spinY = 4.2;
        spinZ = 3.4;
        break;
      }
    }

    this.world.scene.add(grp);
    return {
      name,
      grp,
      spinObj,
      spinZ,
      spinY,
      orientToAim,
      customGeos,
      mats,
      halo,
      color: sp.c1,
      animatePreview,
      disposeRig,
    };
  }

  private clearWandChargeRunes(): void {
    if (!this.wandChargeRunes) return;
    const wr = this.wandChargeRunes;
    this.world.scene.remove(wr.grp);
    wr.mats.forEach((m) => m.dispose());
    wr.geos.forEach((g) => g.dispose());
    this.wandChargeRunes = null;
  }

  private updateWandChargeRunes(
    tipPos: THREE.Vector3,
    aimDir: THREE.Vector3,
    chargeK: number,
    dt: number,
    sp: (typeof MAGIC_CIRCLE_SPECS)[string]
  ): void {
    const sig = this.queue.join('+');
    if (this.wandChargeRunes && this.wandChargeRunes.queueSig !== sig) {
      this.clearWandChargeRunes();
    }
    if (!this.wandChargeRunes) {
      const grp = new THREE.Group();
      const mats: THREE.Material[] = [];
      const geos: THREE.BufferGeometry[] = [];
      const outerMat = new THREE.MeshBasicMaterial({
        map: outerTex(sp.o),
        color: sp.c1,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        map: bandTex(sp.o),
        color: sp.c2,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      mats.push(outerMat, innerMat);
      const outerRing = new THREE.Mesh(this.portalPlaneGeo, outerMat);
      const innerRing = new THREE.Mesh(this.portalPlaneGeo, innerMat);
      innerRing.position.z = 0.04;
      grp.add(outerRing, innerRing);

      const nodeGeo = new THREE.PlaneGeometry(0.24, 0.24);
      geos.push(nodeGeo);
      const elementNodes: { mesh: THREE.Mesh; halo: THREE.Sprite; baseAngle: number }[] = [];
      const count = Math.max(1, this.queue.length);
      for (let i = 0; i < count; i++) {
        const el = this.queue[i];
        const col = ELEMENT_META[el].hex;
        const nMat = new THREE.MeshBasicMaterial({
          map: coreTex(sp.c1 === 0xfbbf24 ? 'Solar flare' : 'Fireball'),
          color: col,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const hMat = new THREE.SpriteMaterial({
          map: getAttackFlareTex(),
          color: col,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        mats.push(nMat, hMat);
        const mesh = new THREE.Mesh(nodeGeo, nMat);
        const halo = new THREE.Sprite(hMat);
        halo.scale.setScalar(0.45);
        mesh.add(halo);
        grp.add(mesh);
        elementNodes.push({ mesh, halo, baseAngle: (i / count) * Math.PI * 2 });
      }
      this.world.scene.add(grp);
      this.wandChargeRunes = { grp, outerRing, innerRing, elementNodes, mats, geos, queueSig: sig };
    }

    const wr = this.wandChargeRunes;
    wr.grp.position.copy(tipPos).addScaledVector(aimDir, 0.14);
    wr.grp.lookAt(wr.grp.position.clone().add(aimDir));

    const spinRate = 2.6 + chargeK * 11.2;
    wr.outerRing.rotateZ(dt * spinRate);
    wr.innerRing.rotateZ(-dt * spinRate * 1.45);

    const ringScale = 0.72 + chargeK * 0.42;
    wr.outerRing.scale.setScalar(ringScale);
    wr.innerRing.scale.setScalar(ringScale * 0.68);
    (wr.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.42 + chargeK * 0.44;
    (wr.innerRing.material as THREE.MeshBasicMaterial).opacity = 0.48 + chargeK * 0.44;

    const orbitR = 0.46 - chargeK * 0.14;
    const nowRad = performance.now() * 0.001 * (3.2 + chargeK * 7.8);
    wr.elementNodes.forEach((node, idx) => {
      const a = node.baseAngle + nowRad;
      node.mesh.position.set(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 0.07);
      node.mesh.rotation.z = -a * 1.5;
      node.mesh.scale.setScalar(0.8 + chargeK * 0.45);
      node.halo.material.opacity = 0.48 + chargeK * 0.42;
      if (rnd() < (0.12 + chargeK * 0.35) / Math.max(1, wr.elementNodes.length)) {
        const wPos = node.mesh.getWorldPosition(new THREE.Vector3());
        const pullVel = tipPos.clone().sub(wPos).multiplyScalar(4.8);
        this.spark(ELEMENT_META[this.queue[idx]]?.hex ?? sp.c2, wPos, pullVel, 0.22, 0.24);
      }
    });
  }

  private hcClear(): void {
    this.clearCleavePreview();
    this.clearWaterOrbPreview();
    this.clearInfernoDriveHold();
    this.clearSpellHoldPreview();
    this.clearChargeConduit();
    this.clearWandChargeRunes();
    if (this.hc) {
      this.hc.L.forEach((m) => {
        this.world.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      this.hc = null;
      this.hcn = '';
    }
  }

  private spawnWandCastEffect(name: string, tier = this.getSpellTier(name)): void {
    const sp = MAGIC_CIRCLE_SPECS[name] || MAGIC_CIRCLE_SPECS['Fireball'];
    const c1 = sp.c1;
    const c2 = sp.c2;
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.5).sub(from);
    if (d.lengthSq() < 0.0001) d.copy(this.ad);
    else d.normalize();

    const tierScale = 1 + Math.max(0, tier - 2) * 0.22;

    const beamOuterMat = createEnergyBeamMaterial(c2, c1, Math.min(0.68, 0.48 + (tier - 1) * 0.05));
    const beamOuter = new THREE.Mesh(this.wandBeamGeo, beamOuterMat);

    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: c2,
      transparent: true,
      opacity: Math.min(0.62, 0.45 + (tier - 1) * 0.04),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamCore = new THREE.Mesh(this.wandBeamGeo, beamCoreMat);

    const orbMat = createFresnelPlasmaMaterial(c2, c1, Math.min(0.7, 0.52 + (tier - 1) * 0.04), 1.8, true);
    const orb = new THREE.Mesh(this.sphereGeo, orbMat);

    const sigilMat = new THREE.MeshBasicMaterial({
      map: mcTex(name),
      color: c2,
      transparent: true,
      opacity: Math.min(0.76, 0.55 + (tier - 1) * 0.05),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sigil = new THREE.Mesh(this.portalPlaneGeo, sigilMat);

    const ringMat = new THREE.MeshBasicMaterial({
      color: c1,
      transparent: true,
      opacity: Math.min(0.68, 0.48 + (tier - 1) * 0.05),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.shockTorusGeo, ringMat);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: c2,
        transparent: true,
        opacity: Math.min(0.64, 0.44 + (tier - 1) * 0.05),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(0.5 * tierScale);

    this.world.scene.add(beamOuter, beamCore, orb, sigil, ring, halo);
    this.flashLight(from, c1, 2.0 + Math.max(0, tier - 2) * 1.15, 0.22 + (tier >= 4 ? 0.1 : 0), 12 + tier * 2.5);

    const sparkCount = tier >= 5 ? 36 : tier === 4 ? 26 : tier === 3 ? 18 : tier === 2 ? 12 : 8;
    for (let i = 0; i < sparkCount; i++) {
      const spreadScale = 2.5 + tier * 0.55;
      const spread = new THREE.Vector3(
        (rnd() - 0.5) * spreadScale,
        (rnd() - 0.5) * spreadScale,
        (rnd() - 0.5) * spreadScale
      );
      const vel = d.clone().multiplyScalar(8.5 + rnd() * (6.5 + tier * 1.4)).add(spread);
      const pCol = i % 5 === 0 ? 0xf8fafc : i % 2 ? c1 : c2;
      this.spark(pCol, from.clone(), vel, 0.26 + rnd() * (0.12 + tier * 0.03), 0.34 + tier * 0.04);
    }

    if (tier >= 3) {
      this.spawnCastReleaseBurst(from, d, c1, c2, tier);
      this.blast(from.clone().addScaledVector(d, 0.35), c1, 0.26 + tier * 0.03, 1.35 + tier * 0.38, false);
    }

    let t0 = 0;
    const dur = 0.28 + Math.max(0, tier - 2) * 0.05;
    this.fx.push((dt) => {
      t0 += dt;
      const k = Math.min(1, t0 / dur);
      const tipPos = this.world.tip.getWorldPosition(new THREE.Vector3());
      const reach = (0.4 + Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5) * 1.35) * tierScale;
      const fade = Math.max(0, 1 - k);

      beamOuter.position.copy(tipPos);
      beamOuter.lookAt(tipPos.clone().add(d));
      beamOuter.scale.set(0.95 * tierScale * (1 - k * 0.45), 0.95 * tierScale * (1 - k * 0.45), reach);
      beamOuterMat.uniforms.uOpacity.value = Math.min(0.68, 0.48 + (tier - 1) * 0.05) * fade;

      beamCore.position.copy(tipPos);
      beamCore.lookAt(tipPos.clone().add(d));
      beamCore.scale.set(0.32 * tierScale * (1 - k * 0.4), 0.32 * tierScale * (1 - k * 0.4), reach * 0.95);
      beamCoreMat.opacity = Math.min(0.62, 0.45 + (tier - 1) * 0.04) * fade * fade;

      const orbDist = Math.pow(k, 1.35) * 1.5 * tierScale;
      const orbGrow = (k < 0.32 ? 0.1 + (k / 0.32) * 0.38 : 0.48 * (1 - (k - 0.32) * 0.55)) * tierScale;
      orb.position.copy(tipPos).addScaledVector(d, orbDist);
      orb.scale.setScalar(Math.max(0.05, orbGrow));
      orbMat.uniforms.uOpacity.value = Math.min(0.7, 0.52 + (tier - 1) * 0.04) * fade;

      halo.position.copy(orb.position);
      halo.scale.setScalar(Math.max(0.1, orbGrow * 2.5));
      halo.material.opacity = Math.min(0.64, 0.44 + (tier - 1) * 0.05) * fade;

      sigil.position.copy(tipPos).addScaledVector(d, (0.18 + k * 0.72) * tierScale);
      sigil.lookAt(sigil.position.clone().add(d));
      sigil.rotateZ(dt * (4.5 + tier * 0.9));
      sigil.scale.setScalar((0.45 + k * 1.25) * tierScale);
      sigilMat.opacity = Math.min(0.76, 0.55 + (tier - 1) * 0.05) * fade;

      ring.position.copy(tipPos).addScaledVector(d, (0.26 + k * 0.95) * tierScale);
      ring.lookAt(ring.position.clone().add(d));
      ring.scale.setScalar((0.24 + k * 0.85) * tierScale);
      ringMat.opacity = Math.min(0.68, 0.48 + (tier - 1) * 0.05) * fade;

      if (k >= 1) {
        this.world.scene.remove(beamOuter, beamCore, orb, sigil, ring, halo);
        beamOuterMat.dispose();
        beamCoreMat.dispose();
        orbMat.dispose();
        sigilMat.dispose();
        ringMat.dispose();
        halo.material.dispose();
        return true;
      }
      return false;
    });
  }

  private hcUpdate(dt: number): void {
    const c = this.spc[this.queue.join('+')];
    const mpLocked = this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended');
    if (this.chOn && !mpLocked && c && this.queue.length && !this.rb) {
      const name = c.n;
      const sp = MAGIC_CIRCLE_SPECS[name] || MAGIC_CIRCLE_SPECS['Fireball'];
      const from = this.world.tip.getWorldPosition(new THREE.Vector3());
      const d = this.aimT(from, 1.5).sub(from);
      if (d.lengthSq() < 0.0001) d.copy(this.ad);
      else d.normalize();

      const holdSecAll = Math.max(this.chTime, (performance.now() - this.chStartMs) / 1000);
      const genChargeK = Math.min(1, holdSecAll / 1.0);
      const e = 1 - Math.pow(1 - Math.min(1, genChargeK * 3.2), 3);

      if (name === 'Cleave' && this.localVoidGale && this.localVoidGale.remaining === 3) {
        const chargeK = Math.min(1, this.chTime / 0.85);
        this.localVoidGale.setCleaveCharge(chargeK);

        if (!this.cleavePreview) {
          const grp = new THREE.Group();
          const sliceGrp = new THREE.Group();
          sliceGrp.rotation.z = -0.32;

          const bladeMat = new THREE.MeshBasicMaterial({
            color: 0xdc2626,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const blade = new THREE.Mesh(this.voidCrescentGeo, bladeMat);

          const coreMat = new THREE.MeshBasicMaterial({
            color: 0xfef2f2,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const core = new THREE.Mesh(this.voidCrescentGeo, coreMat);
          core.scale.set(0.94, 0.7, 0.94);

          const outerMat = new THREE.MeshBasicMaterial({
            color: 0x7f1d1d,
            transparent: true,
            opacity: 0.75,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const outer = new THREE.Mesh(this.voidCrescentGeo, outerMat);
          outer.scale.set(1.16, 1.1, 1.18);
          outer.position.z = -0.18;

          const glow = this.world.glowSprite(0xef4444, 0.78);
          glow.scale.set(3.4, 1.35, 1);
          glow.position.set(0, 0, 0.7);

          const razorGlow = this.world.glowSprite(0xfca5a5, 0.58);
          razorGlow.scale.set(2.2, 0.75, 1);
          razorGlow.position.set(0, 0, 0.85);

          const rayLen = 22;
          const rayOuterMat = new THREE.MeshBasicMaterial({
            map: getArcaneRibbonTex(),
            color: 0xef4444,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const rayOuter = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, rayLen).rotateX(-Math.PI / 2).translate(0, 0, rayLen * 0.5),
            rayOuterMat
          );

          const rayCoreMat = new THREE.MeshBasicMaterial({
            map: getArcaneRibbonTex(),
            color: 0xfef2f2,
            transparent: true,
            opacity: 0.56,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const rayCore = new THREE.Mesh(
            new THREE.PlaneGeometry(0.46, rayLen).rotateX(-Math.PI / 2).translate(0, 0, rayLen * 0.5),
            rayCoreMat
          );

          sliceGrp.add(blade, core, outer, glow, razorGlow, rayOuter, rayCore);
          grp.add(sliceGrp);
          this.world.scene.add(grp);

          this.cleavePreview = {
            grp,
            sliceGrp,
            bladeMat,
            coreMat,
            outerMat,
            glow,
            razorGlow,
            rayOuter,
            rayOuterMat,
            rayCore,
            rayCoreMat,
          };
        }

        const cp = this.cleavePreview;
        const previewPos = from.clone().addScaledVector(d, 1.25);
        cp.grp.position.copy(previewPos);
        cp.grp.lookAt(previewPos.clone().add(d));
        const throb = 1 + 0.06 * Math.sin(performance.now() * 0.018);
        const bladeScale = (0.72 + chargeK * 1.1) * throb;
        cp.sliceGrp.scale.setScalar(bladeScale);
        cp.sliceGrp.rotation.z = -0.32 + Math.sin(performance.now() * 0.012) * 0.04;
        cp.bladeMat.opacity = 0.72 + chargeK * 0.24;
        cp.coreMat.opacity = 0.68 + chargeK * 0.3;
        cp.outerMat.opacity = 0.55 + chargeK * 0.28;
        cp.glow.material.opacity = 0.52 + chargeK * 0.34;
        cp.razorGlow.material.opacity = 0.4 + chargeK * 0.34;
        cp.rayOuterMat.opacity = (0.14 + chargeK * 0.22) * (0.85 + 0.15 * Math.sin(performance.now() * 0.014));
        cp.rayCoreMat.opacity = (0.25 + chargeK * 0.36) * (0.85 + 0.15 * Math.sin(performance.now() * 0.02));
        if (rnd() < 0.35 + chargeK * 0.35) {
          const spk = previewPos.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.8, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 1.8));
          this.spark(rnd() < 0.35 ? 0xfef2f2 : 0xef4444, spk, d.clone().multiplyScalar(5 + rnd() * 6), 0.28, 0.38);
        }
      } else {
        this.clearCleavePreview();
      }

      if (name === 'Water orb') {
        const holdSec = Math.max(this.chTime, (performance.now() - this.chStartMs) / 1000);
        const chargeK = Math.min(1, holdSec / 1.0);
        if (!this.waterOrbPreview) {
          const built = this.buildWaterOrbMesh(0.5, 0);
          const grp = new THREE.Group();
          grp.add(built.root);
          this.world.scene.add(grp);
          this.waterOrbPreview = {
            grp,
            ring1: built.ring1,
            ring2: built.ring2,
            outerMat: built.outerMat,
            innerMat: built.innerMat,
            halo: built.halo,
            rimGlow: built.rimGlow,
          };
        }
        const wp = this.waterOrbPreview;
        const previewPos = from.clone().addScaledVector(d, 1.35);
        wp.grp.position.copy(previewPos);
        const throb = 1 + 0.05 * Math.sin(performance.now() * 0.016);
        wp.grp.scale.setScalar((0.48 + chargeK * 0.6) * throb);
        wp.ring1.rotation.z += dt * (2.2 + chargeK * 4.8);
        wp.ring2.rotation.z -= dt * (2.8 + chargeK * 5.2);
        wp.outerMat.uniforms.uOpacity.value = 0.48 + chargeK * 0.16;
        wp.innerMat.opacity = 0.36 + chargeK * 0.18;
        wp.halo.material.opacity = 0.24 + chargeK * 0.16;
        wp.rimGlow.material.opacity = 0.18 + chargeK * 0.14;
        if (rnd() < 0.32 + chargeK * 0.38) {
          const offset = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(1.1 + chargeK * 0.55);
          this.spark(rnd() < 0.4 ? 0xbae6fd : 0x38bdf8, previewPos.clone().add(offset), offset.multiplyScalar(-2.4), 0.32, 0.36);
        }
      } else {
        this.clearWaterOrbPreview();
      }

      if (name === 'Inferno Drive') {
        const holdSec = Math.max(this.chTime, (performance.now() - this.chStartMs) / 1000);
        const chargeK = Math.min(1, holdSec / 1.1);
        if (!this.infernoDriveHold) {
          const rig = buildInfernoDriveModel({
            photoTex: getInfernoDrivePhotosphereTex(),
            flareTex: getInfernoDriveFlareTex(),
            radius: 1.28,
          });
          const sealGrp = new THREE.Group();
          const sealMat = new THREE.MeshBasicMaterial({
            map: outerTex(39),
            color: 0xff6b0a,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const sealMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(8.8, 8.8).rotateX(-Math.PI / 2),
            sealMat
          );
          sealGrp.add(sealMesh);
          this.world.scene.add(rig.group, sealGrp);
          this.infernoDriveHold = { rig, sealGrp, sealMesh, sealMat, t: 0 };
        }
        const idh = this.infernoDriveHold;
        idh.t += dt;
        const cp = this.world.camGroup.position;
        const footY = Math.max(0, cp.y - 1.6);
        const fwdX = -Math.sin(this.pyaw);
        const fwdZ = -Math.cos(this.pyaw);
        const rise = 2.55 + chargeK * 0.45;
        const forwardReach = 2.35 + chargeK * 0.45;
        const sunPos = new THREE.Vector3(cp.x + fwdX * forwardReach, footY + rise, cp.z + fwdZ * forwardReach);
        idh.rig.group.position.copy(sunPos);
        idh.rig.animate(dt, idh.t, 'forge', chargeK, 1.0);
        const holdScale = 0.56 + chargeK * 0.42 + (chargeK >= 0.99 ? Math.sin(idh.t * 14) * 0.035 : 0);
        idh.rig.starGrp.scale.setScalar(holdScale);

        idh.sealGrp.position.set(cp.x, 0.07, cp.z);
        idh.sealMesh.rotation.y += dt * (1.2 + chargeK * 2.8);
        const sealPulse = 0.72 + chargeK * 0.32 + Math.sin(idh.t * 8) * 0.03;
        idh.sealMesh.scale.setScalar(sealPulse);
        idh.sealMat.opacity = Math.min(0.88, 0.35 + chargeK * 0.48);

        // Vaporize incoming enemy bolts while holding and forging the sun overhead
        for (let i = this.proj.length - 1; i >= 0; i--) {
          const pj = this.proj[i];
          if (this.sameSide(pj.own, 1)) continue;
          if (pj.m.position.distanceTo(sunPos) < 4.6) {
            this.burst(0xff7a18, pj.m.position.clone(), 4, 4, 0.55);
            this.world.scene.remove(pj.m);
            this.proj.splice(i, 1);
          }
        }

        // Pull spiraling embers inward into the forging sun
        if (rnd() < 0.65 + chargeK * 0.3) {
          const ang = rnd() * Math.PI * 2;
          const rad = 2.6 + rnd() * 1.8;
          const spPos = new THREE.Vector3(
            sunPos.x + Math.cos(ang) * rad,
            sunPos.y + (rnd() - 0.5) * 1.9,
            sunPos.z + Math.sin(ang) * rad
          );
          const pullVel = sunPos.clone().sub(spPos).multiplyScalar(3.4);
          this.spark(rnd() < 0.45 ? 0xfde047 : 0xff5500, spPos, pullVel, 0.34, 0.68);
        }
      } else {
        this.clearInfernoDriveHold();
      }

      const targetPreviewPos =
        name === 'Cleave' && this.cleavePreview
          ? from.clone().addScaledVector(d, 1.25)
          : name === 'Water orb' && this.waterOrbPreview
            ? from.clone().addScaledVector(d, 1.35)
            : name === 'Inferno Drive' && this.infernoDriveHold
              ? this.infernoDriveHold.rig.group.position.clone()
              : from.clone().addScaledVector(d, 0.95 + genChargeK * 0.35);

      // Continuous flowing GLSL energy conduit from wand crystal tip to the forming attack
      if (!this.chargeConduit) {
        const outerMat = createEnergyBeamMaterial(sp.c2, sp.c1, 0.62);
        const outer = new THREE.Mesh(this.wandBeamGeo, outerMat);
        const coreMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const core = new THREE.Mesh(this.wandBeamGeo, coreMat);
        this.world.scene.add(outer, core);
        this.chargeConduit = { outer, outerMat, core, coreMat };
      }
      const con = this.chargeConduit;
      const conLen = Math.max(0.2, targetPreviewPos.distanceTo(from));
      const conPulse = 0.86 + 0.14 * Math.sin(performance.now() * 0.024);
      con.outerMat.uniforms.uInnerCol.value.setHex(sp.c2);
      con.outerMat.uniforms.uOuterCol.value.setHex(sp.c1);
      con.outer.position.copy(from);
      con.outer.lookAt(targetPreviewPos);
      con.outer.scale.set((0.48 + genChargeK * 0.55) * conPulse, (0.48 + genChargeK * 0.55) * conPulse, conLen);
      con.outerMat.uniforms.uOpacity.value = (0.28 + genChargeK * 0.28) * e;
      con.core.position.copy(from);
      con.core.lookAt(targetPreviewPos);
      con.core.scale.set((0.16 + genChargeK * 0.24) * conPulse, (0.16 + genChargeK * 0.24) * conPulse, conLen);
      con.coreMat.opacity = (0.3 + genChargeK * 0.22) * e;

      // Real 3D attack-shaped hold preview (no magic circles)
      if (
        !(name === 'Cleave' && this.cleavePreview) &&
        !(name === 'Water orb' && this.waterOrbPreview) &&
        !(name === 'Inferno Drive' && this.infernoDriveHold)
      ) {
        if (!this.spellHoldPreview || this.spellHoldPreview.name !== name) {
          this.clearSpellHoldPreview();
          this.spellHoldPreview = this.buildSpellHoldPreview(name);
        }
        const shp = this.spellHoldPreview;
        shp.grp.position.copy(targetPreviewPos);
        if (shp.orientToAim) {
          shp.grp.lookAt(targetPreviewPos.clone().add(d));
        } else {
          shp.grp.rotation.set(0, this.pyaw, 0);
        }
        const throb = 1 + 0.06 * Math.sin(performance.now() * 0.02);
        shp.grp.scale.setScalar((0.36 + genChargeK * 0.72) * throb);
        if (shp.spinObj) {
          shp.spinObj.rotation.z += dt * shp.spinZ * (1 + genChargeK * 0.9);
          shp.spinObj.rotation.y += dt * shp.spinY * (1 + genChargeK * 0.9);
        }
        if (shp.animatePreview) {
          shp.animatePreview(dt, this.t);
        }
        shp.halo.material.opacity = 0.24 + genChargeK * 0.22;

        if (rnd() < 0.35 + genChargeK * 0.35) {
          const offset = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.95 + genChargeK * 0.45);
          this.spark(rnd() < 0.5 ? sp.c1 : sp.c2, targetPreviewPos.clone().add(offset), offset.multiplyScalar(-2.8), 0.28, 0.32);
        }
      } else {
        this.clearSpellHoldPreview();
      }
      this.updateWandChargeRunes(from, d, genChargeK, dt, sp);
    } else if (this.hc || this.cleavePreview || this.waterOrbPreview || this.infernoDriveHold || this.spellHoldPreview || this.chargeConduit || this.wandChargeRunes) {
      this.hcClear();
    }
  }

  private rbStart(kind: 'radiant' | 'meteoric' = 'radiant'): void {
    const mb = (w: number, innerCol: number, outerCol: number, op: number, useShader: boolean) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
      g.rotateX(Math.PI / 2);
      const mat = useShader
        ? createEnergyBeamMaterial(innerCol, outerCol, op)
        : new THREE.MeshBasicMaterial({
            map: getArcaneRibbonTex(),
            color: outerCol,
            transparent: true,
            opacity: op,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
      const m = new THREE.Mesh(g, mat);
      m.userData.w = w;
      this.world.scene.add(m);
      return m;
    };
    const isMeteoric = kind === 'meteoric';
    const hg = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: isMeteoric ? 0xe879f9 : 0xfef08a,
        transparent: true,
        opacity: isMeteoric ? 0.0 : 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hg.visible = !isMeteoric;
    this.world.scene.add(hg);

    let meteoricRig: MeteoricBeamRig | undefined;
    if (isMeteoric) {
      meteoricRig = buildMeteoricBeamModel({
        coreTex: getMeteoricBeamCoreTex(),
        impactTex: getMeteoricImpactSealTex(),
        flareTex: getAttackFlareTex(),
        outerRingTex: outerTex(59),
        muzzleCoreTex: coreTex('Meteoric'),
        radiusScale: 1.0,
      });
      this.world.scene.add(meteoricRig.group);
    }

    const from0 = this.world.tip.getWorldPosition(new THREE.Vector3());
    this.rb = {
      kind,
      B: isMeteoric
        ? []
        : [
            mb(0.14, 0xfef9c3, 0xfef08a, 0.56, true),
            mb(0.36, 0xfef08a, 0xf59e0b, 0.42, true),
            mb(0.78, 0xfde047, 0xd97706, 0.16, false),
          ],
      hg,
      meteoricRig,
      propDestroyCd: 0,
      tick: 0,
      t: 0,
      hitEffectTargets: new Set<string>(),
      beamCid: (isMeteoric ? 'mbeam_' : 'beam_') + Math.floor(Date.now() / 5000),
      from: from0.clone(),
      dir: new THREE.Vector3(0, 0, -1),
      rawLen: isMeteoric ? 55 : 45,
      clashLen: undefined,
    };
    sound.stopCharge();
    if (isMeteoric) {
      sound.playAttack('Meteoric');
      sound.startBeam();
      this.magicCircle('Meteoric', 5);
      this.spawnWandCastEffect('Meteoric', 5);
      this.triggerComboCastFeedback('Meteoric', 5);
      this.spawnCastFootShockwave(0xa855f7, 5);
      this.flashLight(from0, 0xa855f7, 9.0, 0.45, 24);
      this.cb.onSpellCast?.({
        comboKey: 'water+earth+wind+light+dark',
        elements: ['water', 'earth', 'wind', 'light', 'dark'],
        mode: this.mode,
      });
    } else {
      sound.startBeam();
      this.cb.onSpellCast?.({ comboKey: 'water+wind+light', elements: ['water', 'wind', 'light'], mode: this.mode });
    }
    if (this.mode === 'multiplayer') {
      this.sendWs({ type: 'beam_state', active: true, spellName: isMeteoric ? 'Meteoric' : 'Radiant beam' });
    }
  }

  private rbStop(): void {
    if (this.rb) {
      const wasMeteoric = this.rb.kind === 'meteoric';
      this.rb.B.forEach((m) => {
        this.world.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      this.world.scene.remove(this.rb.hg);
      this.rb.hg.material.dispose();
      if (this.rb.meteoricRig) {
        this.world.scene.remove(this.rb.meteoricRig.group);
        this.rb.meteoricRig.dispose();
      }
      this.rb = null;
      sound.stopBeam();
      if (wasMeteoric) {
        this.forbiddenCdUntil = performance.now() + (this.mode === 'practice' ? 2500 : 10000);
      }
      if (this.mode === 'multiplayer') {
        this.sendWs({ type: 'beam_state', active: false });
      }
    }
  }

  private rbHold(dt: number): void {
    const c = this.spc[this.queue.join('+')];
    const locked = this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended');
    const isRadiant = Boolean(c && c.n === 'Radiant beam');
    const isMeteoric = Boolean(c && c.n === 'Meteoric');
    const withinLimit = isMeteoric
      ? this.mode === 'practice' || this.chTime < 8.5
      : isRadiant && this.chTime < 6;
    const canStartMeteoric =
      isMeteoric &&
      !(this.mode === 'multiplayer' && !this.mp.settings.allowForbidden) &&
      (Boolean(this.rb) || performance.now() >= this.forbiddenCdUntil);

    if (!locked && !this.isLocalSilenced() && this.chOn && (isRadiant || canStartMeteoric) && this.chTime > 0.2 && withinLimit) {
      if (!this.rb) this.rbStart(isMeteoric ? 'meteoric' : 'radiant');
      if (!this.rb) return;
      const meteoricActive = this.rb.kind === 'meteoric';
      this.rb.t += dt;
      const from = this.world.tip.getWorldPosition(new THREE.Vector3());
      const dirVec = this.aimT(from, 1.5).sub(from);
      const dir = dirVec.lengthSq() > 0.0001 ? dirVec.normalize() : this.ad.clone();
      const maxReach = meteoricActive ? 55 : 45;
      const rawLen = dir.y < -0.001 ? Math.min(maxReach, Math.max(4, -from.y / dir.y)) : maxReach;
      this.rb.from.copy(from);
      this.rb.dir.copy(dir);
      this.rb.rawLen = rawLen;
      const len = this.rb.clashLen !== undefined ? Math.min(rawLen, this.rb.clashLen) : rawLen;
      const fade = Math.min(1, this.rb.t / 0.12);
      const fl = 1 + Math.sin(this.rb.t * (meteoricActive ? 52 : 60)) * 0.11;
      const endPos = from.clone().addScaledVector(dir, len);

      this.rb.B.forEach((m) => {
        const w = (m.userData.w as number) * fl * fade + 0.001;
        m.scale.set(w, w, len);
        m.position.copy(from).addScaledVector(dir, len / 2);
        m.lookAt(endPos);
      });
      this.rb.hg.position.copy(from);
      this.rb.hg.scale.setScalar((meteoricActive ? 3.6 : 1.6) * fade + 0.01);

      if (this.rb.meteoricRig) {
        this.rb.meteoricRig.update(dt, this.rb.t, from, endPos, this.camera.position, fade, fl);

        // Swept-back and radial crackling impact spark spray
        for (let s = 0; s < 2; s++) {
          const sparkCol = s === 0 ? 0xf0abfc : rnd() < 0.45 ? 0xffffff : 0xa855f7;
          const randRadial = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
          const sprayVel = randRadial.multiplyScalar(8 + rnd() * 11).addScaledVector(dir, -(4 + rnd() * 7));
          this.spark(sparkCol, endPos.clone().addScaledVector(sprayVel, 0.04), sprayVel, 0.24 + rnd() * 0.16, 0.65);
        }

        this.rb.propDestroyCd -= dt;
        if (this.rb.propDestroyCd <= 0) {
          this.rb.propDestroyCd = 0.35;
          this.getForbiddenContext().destroyPropsInRadius(endPos, 4.2, dir);
        }
        this.shake = Math.max(this.shake, 0.075);
      }

      this.rb.tick -= dt;
      if (this.rb.tick <= 0 && fade > 0.5) {
        let hitAny = false;
        const hitRad = meteoricActive ? 3.05 : 1.35;
        const dmgPerTick = meteoricActive ? 14 : 10;
        const dmgCol = meteoricActive ? '#a855f7' : '#fef08a';
        const dmgKind = meteoricActive ? 'default' : 'light';
        for (const t of this.getActiveTargets()) {
          const tCenter = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
          const dv = tCenter.clone().sub(from);
          const al = dv.dot(dir);
          const perp = dv.addScaledVector(dir, -al).length();
          if (al > 0 && al < len + 1.6 && perp < hitRad) {
            hitAny = true;
            const firstHit = !this.rb.hitEffectTargets.has(t.id);
            if (firstHit) this.rb.hitEffectTargets.add(t.id);
            this.hurt(dmgPerTick, dmgKind, dmgCol, this.rb.beamCid, false, t.id, tCenter, !firstHit);
            if (firstHit) {
              if (this.mode !== 'multiplayer') {
                this.applyStatusAndReaction(t.id, 'blind', 3.0, tCenter, this.rb.beamCid);
                if (meteoricActive) {
                  this.applyStatusAndReaction(t.id, 'brittle', 4.0, tCenter, this.rb.beamCid);
                  this.applyStatusAndReaction(t.id, 'cursed', 5.0, tCenter, this.rb.beamCid);
                } else {
                  this.applyStatusAndReaction(t.id, 'sear', 5.0, tCenter, this.rb.beamCid);
                }
              }
              this.burst(meteoricActive ? 0xe879f9 : 0xfff3b0, tCenter, meteoricActive ? 12 : 6, 7, 0.82);
            }
          }
        }
        if (hitAny) this.rb.tick = meteoricActive ? 0.22 : 0.15;
      }
      if (rnd() < (meteoricActive ? 0.78 : 0.3)) {
        const spCol = meteoricActive ? (rnd() < 0.45 ? 0xf0abfc : rnd() < 0.7 ? 0xa855f7 : 0xffffff) : 0xfff3b0;
        this.spark(
          spCol,
          from.clone().addScaledVector(dir, 1.2 + rnd() * Math.max(2, len * 0.9)).add(new THREE.Vector3((rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2)),
          meteoricActive
            ? new THREE.Vector3((rnd() - 0.5) * 9, (rnd() - 0.5) * 9, (rnd() - 0.5) * 9)
            : new THREE.Vector3(0, 0.5, 0),
          0.32,
          meteoricActive ? 0.78 : 0.4
        );
      }
    } else {
      if (this.rb && this.rb.kind === 'meteoric' && this.chOn && !withinLimit) {
        this.rbStop();
        this.chOn = false;
        this.chTime = 0;
        this.chStartMs = 0;
        this.chgG.visible = false;
        this.queue = [];
        sound.stopCharge();
        this.emitHud();
      } else {
        this.rbStop();
      }
    }
  }

  // ==================== 18 SPELLS ====================
  private castFireball(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.6).sub(from);
    const pj = this.shoot(0xfb923c, 0.62, from, d, 20, 30, 1, getMagmaCrackTex(), 'fire');
    pj.m.geometry = this.fireGeo;
    pj.cols = [0xfb923c, 0xfde047, 0xef4444];
    pj.ori = true;
    pj.spin = 0;
    const corona = new THREE.Mesh(this.sphereGeo, createFirePlasmaMaterial(0xfef08a, 0xea580c, 0.88));
    corona.scale.setScalar(1.38);
    const ring = new THREE.Mesh(
      this.shockTorusGeo,
      createShockRingMaterial(0xfde047, 0.72)
    );
    ring.scale.setScalar(1.22);
    ring.rotation.x = Math.PI * 0.36;
    pj.m.add(corona, ring);
    pj.statusEffect = 'burn';
    this.tail(pj.m, this.world.fireTex, 0xffaa44, 0.85, 3.2);
  }

  private spawnDarkOrb(own: number, origin: THREE.Vector3, dir: THREE.Vector3, castId = ''): void {
    const pj = this.shoot(0x7c3aed, 0.64, origin, dir, 22, 10, own, null, 'default', castId);
    pj.m.geometry = this.sphereGeo;
    (pj.m.material as THREE.Material).dispose();
    pj.m.material = createVoidSingularityMaterial(0x030008, 0xa855f7, 0.96);
    pj.cols = [0x7c3aed, 0xc084fc, 0x3b0764];
    pj.popColor = '#a855f7';
    pj.hitRadius = 0.82;
    pj.statusEffect = 'blind';
    pj.extraStatusEffects = ['corrupted'];
    const aura = new THREE.Mesh(
      this.sphereGeo,
      createFresnelPlasmaMaterial(0x3b0764, 0xc084fc, 0.88, 1.9, true)
    );
    aura.scale.setScalar(1.42);
    const sigil = new THREE.Mesh(
      this.portalPlaneGeo,
      new THREE.MeshBasicMaterial({
        map: mcTex('Dark orb'),
        color: 0xa855f7,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    sigil.scale.setScalar(2.35);
    sigil.rotation.x = Math.PI * 0.38;
    pj.m.add(aura, sigil);
    pj.disposeVisual = true;
    this.tail(pj.m, this.world.smokeTex, 0x7c3aed, 0.78, 2.6);
  }

  private castDarkOrb(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.5).sub(from);
    this.spawnDarkOrb(1, from, d, this.lastCastId);
  }

  private buildWaterOrbMesh(initialScale = 1, chargeBoost = 0): {
    root: THREE.Mesh;
    ring1: THREE.Mesh;
    ring2: THREE.Mesh;
    outerMat: THREE.ShaderMaterial;
    innerMat: THREE.MeshBasicMaterial;
    halo: THREE.Sprite;
    rimGlow: THREE.Sprite;
  } {
    const outerMat = createFresnelPlasmaMaterial(0x0369a1, 0x7dd3fc, 0.56, 2.0, true);
    const root = new THREE.Mesh(this.sphereGeo, outerMat);
    root.scale.setScalar(initialScale);

    const causticMat = createWaterCausticMaterial(0x0369a1, 0x7dd3fc, 0.52 + chargeBoost * 0.12);
    const causticShell = new THREE.Mesh(this.sphereGeo, causticMat);
    causticShell.scale.setScalar(0.92);

    const innerMat = new THREE.MeshBasicMaterial({
      map: this.world.waterTex,
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.44 + chargeBoost * 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inner = new THREE.Mesh(this.sphereGeo, innerMat);
    inner.scale.setScalar(0.68);
    root.add(causticShell);

    const ring1 = new THREE.Mesh(
      this.waterOrbRingGeo,
      new THREE.MeshBasicMaterial({
        map: getArcaneRibbonTex(),
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.46 + chargeBoost * 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring1.rotation.set(1.05, 0.25, 0);

    const ring2 = new THREE.Mesh(
      this.waterOrbRingGeo,
      new THREE.MeshBasicMaterial({
        map: getArcaneRibbonTex(),
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.36 + chargeBoost * 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring2.scale.setScalar(0.84);
    ring2.rotation.set(-0.65, 0.85, 0);

    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const bead = new THREE.Mesh(
        this.sphereGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.65,
        })
      );
      bead.scale.setScalar(0.1);
      bead.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0);
      if (k % 2 === 0) ring1.add(bead);
      else ring2.add(bead);
    }

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.32 + chargeBoost * 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(2.45);
    const rimGlow = this.world.glowSprite(0x7dd3fc, 0.22 + chargeBoost * 0.12);
    rimGlow.scale.setScalar(1.45);

    root.add(inner, ring1, ring2, halo, rimGlow);
    return { root, ring1, ring2, outerMat, innerMat, halo, rimGlow };
  }

  private launchWaterOrbProjectile(
    own: number,
    origin: THREE.Vector3,
    aimDir: THREE.Vector3,
    chargePower = 0.28,
    castId = '',
    dmgOverride?: number
  ): void {
    const power = Math.max(0, Math.min(1, chargePower));
    const size = 0.62 + power * 0.42;
    const speed = 21 + power * 7;
    const dmg = dmgOverride ?? Math.round(14 + power * 14);
    const dir = aimDir.clone();
    if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
    else dir.normalize();

    const built = this.buildWaterOrbMesh(size, power);
    built.root.position.copy(origin);
    this.world.scene.add(built.root);
    this.tail(built.root, getArcaneRibbonTex(), 0x0ea5e9, 0.46, 2.0);

    const pj: Projectile = {
      m: built.root,
      v: dir.clone().multiplyScalar(speed),
      dmg,
      own,
      col: 0x0ea5e9,
      size,
      age: 0,
      home: false,
      sp: speed,
      life: 4.2,
      cols: [0x0ea5e9, 0x7dd3fc, 0x0369a1],
      nofx: true,
      hitKind: 'water',
      castId: own ? castId || this.lastCastId : castId,
      popColor: '#38bdf8',
      fullScaleImmediate: true,
      hitRadius: 1.28 + power * 0.44,
      disposeVisual: true,
      waterOrb: true,
      waterOrbRing1: built.ring1,
      waterOrbRing2: built.ring2,
      statusEffect: 'wet',
    };
    this.proj.push(pj);
    this.blast(origin, 0x0ea5e9, 0.18, 1.45 + power * 0.6);
    this.burst(0x7dd3fc, origin, 4, 4.0, 0.58);

    if (own === 1) {
      sound.playWaterOrbFire(power);
    } else {
      const { pan, scale } = this.remotePan(origin);
      this.panSoundWaterOrb(power, pan, scale * 0.85);
    }
  }

  private panSoundWaterOrb(power: number, _pan: number, _scale: number): void {
    sound.playWaterOrbFire(power * 0.7);
  }

  private spawnWaterOrbStance(
    own: number,
    getAnchorPos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    getAimPoint: (fromPos: THREE.Vector3) => THREE.Vector3,
    castId = '',
    onExpire?: () => void
  ): {
    castId: string;
    pos: THREE.Vector3;
    absorbHit: (impactPos: THREE.Vector3) => boolean;
    triggerFire: (aimOverride?: THREE.Vector3) => void;
    cancel: () => void;
  } {
    const hoverDuration = 16.0 + (own === 1 && this.mode !== 'multiplayer' ? this.masteryBonuses.waterOrbDurationBonusSec : 0);
    const built = this.buildWaterOrbMesh(0.7, 0.25);
    this.world.scene.add(built.root);

    const computeDesiredPos = () => {
      const anchor = getAnchorPos();
      const yaw = getAnchorYaw();
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const chestY = own === 1 ? anchor.y - 0.12 : anchor.y + 1.45;
      return new THREE.Vector3(anchor.x + fx * 2.25, Math.max(0.95, chestY), anchor.z + fz * 2.25);
    };

    const orbPos = computeDesiredPos();
    built.root.position.copy(orbPos);
    this.blast(new THREE.Vector3(orbPos.x, 0.1, orbPos.z), 0x38bdf8, 0.35, 1.8, true);

    let closed = false;
    let shieldsLeft = 2;
    let t0 = 0;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      this.disposeSwordVisual(built.root);
    };

    const absorbHit = (impactPos: THREE.Vector3): boolean => {
      if (closed) return false;
      shieldsLeft -= 1;
      this.blast(impactPos, 0x38bdf8, 0.28, 2.2);
      this.burst(0xbae6fd, impactPos, 8, 6.2, 0.72);
      if (shieldsLeft <= 0) {
        this.blast(orbPos, 0xbae6fd, 0.34, 2.8);
        cleanup();
        return true;
      }
      return false;
    };

    const triggerFire = (aimOverride?: THREE.Vector3) => {
      if (closed) return;
      const firePos = orbPos.clone();
      const aimPt = aimOverride ? aimOverride.clone() : getAimPoint(firePos);
      const dir = aimPt.sub(firePos);
      if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
      else dir.normalize();
      cleanup();
      this.launchWaterOrbProjectile(own, firePos, dir, 0.32, castId, 18);
      if (own === 1) this.scheduleEchoFollowUp('Water orb');
    };

    const cancel = () => {
      cleanup();
    };

    this.fx.push((dt) => {
      t0 += dt;
      if (closed || this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        cleanup();
        return true;
      }
      const bobY = Math.sin(t0 * 3.2) * 0.1;
      built.root.position.set(orbPos.x, orbPos.y + bobY, orbPos.z);
      built.root.rotation.y += dt * 1.45;
      built.ring1.rotation.z += dt * 3.1;
      built.ring2.rotation.z -= dt * 3.8;

      if (t0 > hoverDuration - 1.2) {
        const fade = Math.max(0.05, (hoverDuration - t0) / 1.2);
        built.root.scale.setScalar(0.7 * fade);
        built.outerMat.uniforms.uOpacity.value = 0.82 * fade;
      } else {
        const enter = Math.min(1, t0 / 0.22);
        const pulse = 1 + Math.sin(t0 * 5.2) * 0.04;
        built.root.scale.setScalar(0.7 * enter * pulse);
      }

      if (rnd() < 0.16) {
        const spPos = orbPos.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 1.2));
        this.spark(rnd() < 0.5 ? 0xbae6fd : 0x38bdf8, spPos, new THREE.Vector3(0, 0.9, 0), 0.35, 0.34);
      }

      if (t0 >= hoverDuration) {
        cleanup();
        if (onExpire) onExpire();
        return true;
      }
      return false;
    });

    return { castId, pos: orbPos, absorbHit, triggerFire, cancel };
  }

  private castWaterOrb(): void {
    const cid = this.lastCastId;
    if (this.waterOrbDirectFire) {
      const from = this.world.tip.getWorldPosition(new THREE.Vector3());
      const aim = this.aimT(from, 1.5);
      const dir = aim.clone().sub(from).normalize();
      const spawnPos = from.clone().addScaledVector(dir, 0.85);
      this.launchWaterOrbProjectile(1, spawnPos, dir, this.waterOrbChargePower, cid);
      this.emitHud();
      return;
    }
    const stance = this.spawnWaterOrbStance(
      1,
      () => this.world.camGroup.position,
      () => this.pyaw,
      (fromPos) => this.aimT(fromPos, 1.5),
      cid,
      () => {
        const idx = this.localWaterOrbs.indexOf(stance);
        if (idx >= 0) {
          this.localWaterOrbs.splice(idx, 1);
          this.emitHud();
        }
      }
    );
    this.localWaterOrbs.push(stance);
    while (this.localWaterOrbs.length > 5) {
      const oldest = this.localWaterOrbs.shift();
      oldest?.cancel();
    }
    this.emitHud();
  }

  private castSmoke(): void {
    const by = this.world.camGroup.position.y - 1.6;
    const c = new THREE.Vector3(this.world.camGroup.position.x, 0, this.world.camGroup.position.z);
    const to = new THREE.Vector3(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    const P = new THREE.Vector3(-to.z, 0, to.x);
    const mid = c.clone().addScaledVector(to, 3.5);
    this.flashLight(mid.clone().setY(by + 1.2), 0x94a3b8, 6.5, 0.35, 11);
    const ring = new THREE.Mesh(
      this.shockPlaneGeo,
      new THREE.MeshBasicMaterial({
        map: getShockRingTex(),
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(mid.x, Math.max(0.08, by + 0.08), mid.z);
    this.world.scene.add(ring);

    const ps: THREE.Sprite[] = [];
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.world.smokeTex,
          color: i % 3 === 0 ? 0x64748b : i % 3 === 1 ? 0x334155 : 0x1e293b,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          rotation: rnd() * 6.28,
        })
      );
      s.userData = { o: new THREE.Vector3((rnd() - 0.5) * 5.2, 0.35 + rnd() * 2.8, (rnd() - 0.5) * 3.4), r: rnd() * 6, z: 2.4 + rnd() * 2.4, sp: (rnd() - 0.5) * 0.6 };
      this.world.scene.add(s);
      ps.push(s);
    }
    const cid = this.lastCastId;
    let t0 = 0;
    let smokeTick = 0.25;
    this.fx.push((dt) => {
      t0 += dt;
      smokeTick -= dt;
      if (smokeTick <= 0 && t0 < 4.8) {
        smokeTick = 0.75;
        for (const t of this.getActiveTargets()) {
          if (Math.hypot(t.pos.x - mid.x, t.pos.z - mid.z) < 4.8) {
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            if (this.mode === 'multiplayer') {
              this.sendWs({ type: 'hit_claim', castId: cid, dmgHint: 0, targetId: t.id });
            } else {
              this.applyStatusAndReaction(t.id, 'choked', 4.0, popPos, cid, 0.55);
            }
          }
        }
      }
      const k = Math.min(1, t0 / 0.7);
      const out = Math.max(0, (t0 - 4.5) / 1.2);
      ring.scale.setScalar(1.2 + k * 4.2);
      ring.rotation.z += dt * 0.8;
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.max(0, 1 - t0 / 1.1);
      ps.forEach((s) => {
        const u = s.userData as { o: THREE.Vector3; r: number; z: number; sp: number };
        s.position
          .copy(mid)
          .addScaledVector(P, u.o.x * k + Math.sin(t0 * 0.9 + u.r) * 0.28)
          .addScaledVector(to, u.o.z * k);
        s.position.y = by + u.o.y * k + Math.sin(t0 * 0.7 + u.r) * 0.16;
        const sz = u.z * (0.45 + 0.65 * k);
        s.scale.set(sz, sz * 0.88, 1);
        s.material.rotation += u.sp * dt;
        s.material.opacity = k * 0.78 * (1 - out);
      });
      if (t0 > 5.8) {
        this.world.scene.remove(ring);
        (ring.material as THREE.Material).dispose();
        ps.forEach((s) => {
          this.world.scene.remove(s);
          s.material.dispose();
        });
        return true;
      }
      return false;
    });
    this.burst(0x64748b, this.world.tip.getWorldPosition(new THREE.Vector3()), 5, 4, 0.8);
  }

  private castSteam(): void {
    const cid = this.lastCastId;
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const dir = this.aimT(from, 1.5).sub(from).normalize();
    const ps: THREE.Sprite[] = [];
    let t0 = 0;
    let em = 0;
    let hitT = 0;
    const hitEffectTargets = new Set<string>();
    this.flashLight(from, 0xe0f2fe, 5.5, 0.38, 9);
    this.spark(0xffd9a0, from, new THREE.Vector3(), 0.3, 0.8);

    const jetMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const jet = new THREE.Mesh(this.tailConeGeo, jetMat);
    jet.position.copy(from);
    jet.lookAt(from.clone().add(dir));
    jet.scale.set(0.95, 0.95, 3.6);
    this.world.scene.add(jet);

    this.fx.push((dt) => {
      t0 += dt;
      if (t0 < 1.6) {
        const curFrom = this.world.tip.getWorldPosition(new THREE.Vector3());
        jet.position.copy(curFrom);
        jet.lookAt(curFrom.clone().add(dir));
        jet.rotation.z += dt * 9;
        jetMat.opacity = 0.42 * Math.min(1, (1.6 - t0) / 0.35);
        em += dt * 42;
        while (em >= 1) {
          em--;
          const s = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.world.steamTex,
              color: 0xf2f7fb,
              transparent: true,
              opacity: 0,
              depthWrite: false,
              rotation: rnd() * 6.28,
            })
          );
          s.position.copy(from).add(new THREE.Vector3((rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2));
          s.userData = {
            v: dir.clone().multiplyScalar(14 + rnd() * 5).add(new THREE.Vector3((rnd() - 0.5) * 1.6, 0.4 + rnd() * 0.8, (rnd() - 0.5) * 1.6)),
            a: 0,
            l: 1.8 + rnd() * 0.9,
            z: 0.55 + rnd() * 0.45,
            g: 2.3 + rnd() * 1.7,
            sd: rnd() * 6,
            sp: (rnd() - 0.5) * 1.4,
          };
          this.world.scene.add(s);
          ps.push(s);
        }
      } else {
        jet.visible = false;
      }
      for (let i = ps.length - 1; i >= 0; i--) {
        const s = ps[i];
        const u = s.userData as { v: THREE.Vector3; a: number; l: number; z: number; g: number; sd: number; sp: number };
        u.a += dt;
        const k = u.a / u.l;
        u.v.multiplyScalar(1 - 0.5 * dt);
        u.v.y += 1.1 * dt;
        u.v.x += Math.sin(t0 * 4 + u.sd) * dt * 1.6;
        u.v.z += Math.cos(t0 * 3 + u.sd) * dt * 1.6;
        s.position.addScaledVector(u.v, dt);
        const sz = u.z + (u.g - u.z) * Math.sqrt(k);
        s.scale.set(sz, sz, 1);
        s.material.rotation += u.sp * dt;
        s.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.62;
        if (k >= 1) {
          this.world.scene.remove(s);
          s.material.dispose();
          ps.splice(i, 1);
        }
      }
      if ((hitT -= dt) <= 0) {
        let hitAny = false;
        for (const t of this.getActiveTargets()) {
          const ty = t.pos.y + t.height;
          if (ps.some((s) => Math.hypot(s.position.x - t.pos.x, s.position.z - t.pos.z) < 2.4 && Math.abs(s.position.y - ty) < 2.8 && (s.userData as { a: number; l: number }).a < (s.userData as { l: number }).l * 0.8)) {
            hitAny = true;
            const firstHit = !hitEffectTargets.has(t.id);
            if (firstHit) hitEffectTargets.add(t.id);
            const popPos = new THREE.Vector3(t.pos.x, ty, t.pos.z);
            this.hurt(7, 'default', '#e2e8f0', cid, false, t.id, popPos, !firstHit);
            if (firstHit) {
              if (this.mode !== 'multiplayer') {
                this.applyStatusAndReaction(t.id, 'wet', 5.0, popPos, cid);
                this.applyStatusAndReaction(t.id, 'choked', 4.0, popPos, cid, 0.55);
              }
              this.burst(0xdfeaf3, popPos, 6, 4.5, 0.75);
            }
          }
        }
        if (hitAny) hitT = 0.22;
      }
      if (t0 >= 1.6 && ps.length === 0) {
        this.world.scene.remove(jet);
        jetMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castMud(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.6).sub(from);
    const pj = this.shoot(0x6b4a2e, 0.56, from, d, 17, 25, 1, this.world.mudTex, 'mud');
    pj.m.geometry = this.mudGeo;
    (pj.m.material as THREE.Material).dispose();
    pj.m.material = new THREE.MeshStandardMaterial({
      map: this.world.mudTex,
      roughness: 0.18,
      metalness: 0.14,
      emissive: 0x3b2312,
      emissiveIntensity: 0.35,
    });
    const splashMat = new THREE.MeshBasicMaterial({ map: this.world.mudBubbleTex, color: 0x8a6a45, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const drop = new THREE.Mesh(this.sphereGeo, splashMat);
      drop.scale.setScalar(0.24);
      drop.position.set(Math.cos(a) * 0.85, Math.sin(a) * 0.55, -0.45);
      pj.m.add(drop);
    }
    pj.cols = [0x6b4a2e, 0x4a3322, 0x8a6a45];
    pj.mud = true;
    pj.statusEffect = 'bogged';
    pj.ori = true;
    pj.spin = 0;
    pj.disposeVisual = true;
    this.tail(pj.m, this.world.mudBubbleTex, 0x6b4a2e, 0.62, 1.8, false);
  }

  private spawnMudPuddle(x?: number, z?: number): void {
    const tgt = this.getTargetPos();
    const px = x ?? tgt.x;
    const pz = z ?? tgt.z + (rnd() - 0.5) * 0.4;
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(1, 28),
      new THREE.MeshStandardMaterial({ map: this.world.mudTex, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.96 })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(px, 0.05, pz);
    this.world.scene.add(m);

    const ripple = new THREE.Mesh(
      this.shockPlaneGeo,
      new THREE.MeshBasicMaterial({ map: getShockRingTex(), color: 0x8a6a45, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(px, 0.065, pz);
    this.world.scene.add(ripple);

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      m.scale.setScalar(0.2 + 1.95 * Math.min(1, t0 / 0.3));
      (m.material as THREE.MeshStandardMaterial).opacity = 0.96 * (1 - Math.min(1, Math.max(0, t0 - 3.5)));
      const rk = (t0 * 1.4) % 1;
      ripple.scale.setScalar(0.8 + rk * 1.7);
      (ripple.material as THREE.MeshBasicMaterial).opacity = 0.62 * (1 - rk) * (1 - Math.min(1, Math.max(0, t0 - 3.5)));
      if (t0 > 4.5) {
        this.world.scene.remove(m, ripple);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        (ripple.material as THREE.Material).dispose();
        return true;
      }
      return false;
    });
  }

  private castDash(): void {
    const fx = -Math.sin(this.pyaw);
    const fz = -Math.cos(this.pyaw);
    let fw = Math.max(-1, Math.min(1, ((this.keys.w || this.keys.arrowup ? 1 : 0) - (this.keys.s || this.keys.arrowdown ? 1 : 0)) + this.joyY));
    const sd = Math.max(-1, Math.min(1, ((this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)) + this.joyX));
    const up = !!(this.keys[' '] || this.vy > 0.5);
    if (Math.abs(fw) < 0.08 && Math.abs(sd) < 0.08 && !up) fw = -1;
    const vx = fx * fw - fz * sd;
    const vz = fz * fw + fx * sd;
    const n = Math.hypot(vx, vz) || 1;
    const mv = Math.abs(fw) >= 0.08 || Math.abs(sd) >= 0.08 ? 1 : 0;
    this.dsh = { x: (vx / n) * 24 * mv, z: (vz / n) * 24 * mv, up, t: 0.22 };
    const orig = new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 0.85, this.world.camGroup.position.z);
    this.flashLight(orig, 0xbae6fd, 5.5, 0.24, 10);
    this.blast(new THREE.Vector3(orig.x, orig.y - 0.15, orig.z), 0xcfefff, 0.42, 3.4);
    this.burst(0xcfefff, orig, 10, 6, 0.9);
    const slipDir = new THREE.Vector3(vx / n, up ? 0.35 : 0, vz / n).normalize();
    const coneMat = createWindShearMaterial(0xe0f2fe, 0x38bdf8, 0.76);
    const cone = new THREE.Mesh(this.tailConeGeo, coneMat);
    cone.position.copy(orig);
    cone.lookAt(orig.clone().add(slipDir));
    cone.scale.set(1.5, 1.5, 4.4);
    const windRing = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    windRing.position.copy(orig);
    windRing.lookAt(orig.clone().add(slipDir));
    this.world.scene.add(cone, windRing);
    let dt0 = 0;
    this.fx.push((dt) => {
      dt0 += dt;
      const k = dt0 / 0.28;
      cone.position.lerpVectors(orig, new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 0.85, this.world.camGroup.position.z), Math.min(1, k));
      cone.rotation.z += dt * 12;
      coneMat.uniforms.uOpacity.value = 0.76 * Math.max(0, 1 - k);
      windRing.scale.setScalar(1.0 + k * 2.1);
      (windRing.material as THREE.MeshBasicMaterial).opacity = 0.78 * Math.max(0, 1 - k);
      if (k >= 1) {
        this.world.scene.remove(cone, windRing);
        coneMat.dispose();
        (windRing.material as THREE.Material).dispose();
        return true;
      }
      return false;
    });
  }

  private castPillar(): void {
    this.shake = Math.max(this.shake, 0.12);
    const by = this.world.camGroup.position.y - 1.6;
    const c = new THREE.Vector3(this.world.camGroup.position.x, 0, this.world.camGroup.position.z);
    const to = new THREE.Vector3(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    const p = c.addScaledVector(to, 2.4);
    const H = 3.4;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, H, 0.9),
      new THREE.MeshStandardMaterial({
        map: this.world.stoneTex,
        bumpMap: this.world.stoneTex,
        bumpScale: 1.5,
        emissiveMap: this.world.runeEmissiveTex,
        emissive: 0xffd060,
        emissiveIntensity: 0.8,
        roughness: 0.9,
        flatShading: true,
      })
    );
    const ang = Math.atan2(to.x, to.z);
    m.castShadow = true;
    m.rotation.y = ang;
    m.position.set(p.x, 0, p.z);
    m.scale.y = 0.001;
    this.world.scene.add(m);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.22, 1.15), new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.72, flatShading: true }));
    cap.position.y = H / 2;
    const runeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.14, 0.96),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    runeTrim.position.y = H * 0.24;
    const shardMat = new THREE.MeshStandardMaterial({ map: this.world.stoneTex, emissive: 0xffd060, emissiveIntensity: 0.45, roughness: 0.8, flatShading: true });
    const s1 = new THREE.Mesh(this.stoneGeo, shardMat);
    s1.scale.setScalar(0.24);
    s1.position.set(1.15, 0.35, 0.4);
    const s2 = new THREE.Mesh(this.stoneGeo, shardMat);
    s2.scale.setScalar(0.2);
    s2.position.set(-1.15, -0.35, -0.35);
    m.add(cap, runeTrim, s1, s2);
    const halo = this.world.glowSprite(0xd9c7a0, 0.32);
    halo.scale.setScalar(5.4);
    m.add(halo);
    const gr = new THREE.Mesh(
      this.shockPlaneGeo,
      new THREE.MeshBasicMaterial({ map: getShockRingTex(), color: 0xfde047, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
    );
    gr.rotation.x = -Math.PI / 2;
    gr.scale.setScalar(1.8);
    gr.position.set(p.x, by + 0.07, p.z);
    this.world.scene.add(gr);

    const disposePillarExtras = () => {
      cap.geometry.dispose();
      (cap.material as THREE.Material).dispose();
      runeTrim.geometry.dispose();
      (runeTrim.material as THREE.Material).dispose();
      shardMat.dispose();
      halo.material.dispose();
    };

    const o: PillarEntry = { x: p.x, z: p.z, a: ang, by, m, capMesh: cap };
    this.pil.push(o);
    this.flashLight(new THREE.Vector3(p.x, by + 1.2, p.z), 0xfde047, 7.5, 0.32, 11);
    this.blast(new THREE.Vector3(p.x, by + 0.1, p.z), 0xe8d8a0, 0.5, 4, true);
    this.burst(0x8a7a64, new THREE.Vector3(p.x, by + 0.2, p.z), 8, 4, 0.8);

    let t0 = 0;
    let up = false;
    this.fx.push((dt) => {
      if (o.broken) {
        this.world.scene.remove(m);
        this.world.scene.remove(gr);
        disposePillarExtras();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        (gr.material as THREE.Material).dispose();
        return true;
      }
      if (o.thrown) {
        this.world.scene.remove(gr);
        (gr.material as THREE.Material).dispose();
        return true;
      }
      t0 += dt;
      const so = Math.max(0.001, 1 - Math.max(0, (t0 - 7.5) / 0.6));
      const rs = Math.max(0.001, Math.min(1, t0 / 0.4));
      const l0 = Math.min(1, Math.max(0, (t0 - 0.4) / 0.5));
      const lf = (by > 0.15 ? 1 : 0) * l0 * l0 * (3 - 2 * l0);
      if (!up && t0 > 0.4) {
        up = true;
        if (by > 0.15) this.burst(0xe8d8a0, new THREE.Vector3(p.x, by + 0.3, p.z), 8, 4, 0.8);
      }
      const effH = (o.cutHeight ?? H) * rs * so;
      m.scale.set(so, effH / H, so);
      m.position.y = by + effH / 2 + lf * 0.9 + Math.sin(t0 * 2) * 0.12 * lf;
      m.rotation.z = Math.sin(t0 * 1.3) * 0.03 * lf;
      s1.rotation.y += dt * 2.5;
      s2.rotation.y -= dt * 3.1;
      gr.rotation.z += dt;
      (gr.material as THREE.MeshBasicMaterial).opacity = 0.72 * so;
      if (t0 > 8.2) {
        this.world.scene.remove(m);
        this.world.scene.remove(gr);
        disposePillarExtras();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        (gr.material as THREE.Material).dispose();
        const idx = this.pil.indexOf(o);
        if (idx >= 0) this.pil.splice(idx, 1);
        return true;
      }
      return false;
    });
  }

  private throwPillar(q: PillarEntry, idx: number, cid?: string): void {
    if (q.thrown || !q.m) return;
    q.thrown = true;
    const k = this.pil.indexOf(q);
    if (k >= 0) this.pil.splice(k, 1);
    const m = q.m;
    const tgt0 = this.getTargetPos();
    const dir = new THREE.Vector3(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    const Y = new THREE.Vector3(0, 1, 0);
    const to = new THREE.Vector3(tgt0.x - m.position.x, 0, tgt0.z - m.position.z);
    const l = to.length() || 1;
    if (to.dot(dir) / l > 0.82) dir.copy(to).divideScalar(l);
    else dir.applyAxisAngle(Y, [0, 0.35, -0.35][idx % 3]);
    const vel = dir.clone().multiplyScalar(26);
    vel.y = 2;
    m.scale.set(1, 1, 1);
    this.flashLight(m.position, 0xcfefff, 6, 0.25, 10);
    this.blast(m.position.clone(), 0xcfefff, 0.4, 4);
    let t0 = 0;
    let hit = false;
    this.fx.push((dt) => {
      t0 += dt;
      m.position.addScaledVector(vel, dt);
      vel.y -= 14 * dt;
      m.rotation.x += dt * 4;
      m.rotation.z += dt * 3;
      if (rnd() < 0.5) this.spark(0xcfd8e3, m.position.clone(), new THREE.Vector3(0, 0.5, 0), 0.4, 0.6);
      if (!hit) {
        for (const t of this.getActiveTargets()) {
          const dx = m.position.x - t.pos.x;
          const dz = m.position.z - t.pos.z;
          if (Math.hypot(dx, dz) < 2.4 && Math.abs(m.position.y - t.pos.y) < 4.5) {
            hit = true;
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            this.hurt(60, 'rock', '#e8d8a0', cid, false, t.id, popPos);
            this.burst(0x9a8a7a, popPos, 12, 6, 0.9);
            this.blast(popPos, 0xe8d8a0, 0.45, 5);
            this.flashLight(popPos, 0xe8d8a0, 9, 0.32, 12);
            break;
          }
        }
      }
      if (hit || m.position.y < 0.5 || t0 > 3) {
        this.burst(0x8a7a64, m.position.clone(), 10, 5, 0.9);
        this.blast(new THREE.Vector3(m.position.x, 0.2, m.position.z), 0xe8d8a0, 0.4, 5, true);
        this.world.scene.remove(m);
        m.traverse((child) => {
          if (child === m) return;
          const cm = child as THREE.Mesh;
          if (cm.geometry && cm.geometry !== this.stoneGeo && cm.geometry !== this.sphereGeo) cm.geometry.dispose();
          if (cm.material) (Array.isArray(cm.material) ? cm.material : [cm.material]).forEach((mt) => mt.dispose());
        });
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        return true;
      }
      return false;
    });
  }

  private castRoots(): void {
    const cid = this.lastCastId;
    const tgt0 = this.getTargetPos();
    const a = new THREE.Vector3(this.world.camGroup.position.x, 0, this.world.camGroup.position.z);
    const f = new THREE.Vector3(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    const d = new THREE.Vector3(tgt0.x - a.x, 0, tgt0.z - a.z);
    const b =
      d.clone().normalize().dot(f) > 0.82
        ? new THREE.Vector3(tgt0.x, 0, tgt0.z)
        : a.clone().addScaledVector(f, 12);
    const D = b.clone().sub(a);
    const L = D.length() || 1;
    D.normalize();
    const P = new THREE.Vector3(-D.z, 0, D.x);

    const barkTex = getAncientBarkVeinTex();
    const groundTex = getRootSigilGroundTex();
    const leafTex = getRootLeafClusterTex();
    const flareTex = getAttackFlareTex();

    // Phase 1: Subterranean sculpted gnarled root arches racing along sinuous ground paths
    const trailMat = createLivingRootBarkMaterial(barkTex, 0x4ade80, 0xd9f99d, 1.0);
    const trailRoots: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; delay: number; pos: THREE.Vector3 }[] = [];
    const trailCount = 7;
    for (let i = 0; i < trailCount; i++) {
      const fr = 0.08 + (i / trailCount) * 0.72;
      const side = i % 2 === 0 ? 1 : -1;
      const lat = side * (0.45 + rnd() * 0.95);
      const startPt = a.clone().addScaledVector(D, L * fr).addScaledVector(P, lat);
      const segLen = Math.min(L * 0.4, 3.6 + rnd() * 1.4);
      const archH = 0.36 + rnd() * 0.48;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 5; k++) {
        const u = k / 5;
        pts.push(
          new THREE.Vector3(
            D.x * segLen * u + P.x * Math.sin(u * Math.PI * 1.4 + i) * 0.55 * side,
            -0.08 + Math.sin(u * Math.PI) * archH,
            D.z * segLen * u + P.z * Math.sin(u * Math.PI * 1.4 + i) * 0.55 * side
          )
        );
      }
      const geo = createTaperedRootGeo(
        new THREE.CatmullRomCurve3(pts),
        14,
        0.16 + rnd() * 0.05,
        0.03,
        6,
        0.14 * side,
        3
      );
      const mesh = new THREE.Mesh(geo, trailMat);
      mesh.position.set(startPt.x, 0, startPt.z);
      mesh.scale.set(1, 0.01, 1);
      this.world.scene.add(mesh);
      trailRoots.push({ mesh, geo, delay: i * 0.068, pos: startPt });
    }

    // Phase 2: Ancient Living Tree Root Prison composite 3D rig erupting at target b
    const prisonRig = buildTreeRootPrisonModel({
      barkTex,
      groundTex,
      leafTex,
      flareTex,
      radius: 2.15,
      height: 3.9,
    });
    prisonRig.group.position.set(b.x, 0, b.z);
    prisonRig.group.visible = false;
    this.world.scene.add(prisonRig.group);

    // Expanding emerald tremor ring synced to prison eruption
    const shockMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: 0x86efac,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shockRing = new THREE.Mesh(this.shockPlaneGeo, shockMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.set(b.x, 0.1, b.z);
    shockRing.scale.setScalar(0.5);
    this.world.scene.add(shockRing);

    this.flashLight(new THREE.Vector3(b.x, 1.0, b.z), 0x4ade80, 7.5, 0.45, 13);

    let t0 = 0;
    let erupted = false;
    let hit = false;
    const spawnedTrail = new Set<number>();

    this.fx.push((dt) => {
      t0 += dt;

      // Animate advancing subterranean root waves
      const trailFade = 1 - Math.min(1, Math.max(0, t0 - 2.65) / 0.7);
      trailMat.uniforms.uOpacity.value = trailFade;
      for (let i = 0; i < trailRoots.length; i++) {
        const tr = trailRoots[i];
        const pr = Math.min(1, Math.max(0, (t0 - tr.delay) / 0.28));
        const ease = 1 - Math.pow(1 - pr, 3);
        tr.mesh.scale.set(0.8 + ease * 0.2, Math.max(0.01, ease), 0.8 + ease * 0.2);
        if (pr > 0.02 && !spawnedTrail.has(i)) {
          spawnedTrail.add(i);
          this.burst(0x4a3019, new THREE.Vector3(tr.pos.x, 0.18, tr.pos.z), 3, 2.4, 0.5);
          this.burst(0x4ade80, new THREE.Vector3(tr.pos.x, 0.26, tr.pos.z), 2, 1.8, 0.55);
        }
      }

      // Erupt the composite root prison once the tremor reaches the target
      if (t0 >= 0.48) {
        if (!erupted) {
          erupted = true;
          prisonRig.group.visible = true;
          this.flashLight(new THREE.Vector3(b.x, 1.6, b.z), 0xbef264, 9.0, 0.42, 14);
          this.burst(0x52341b, new THREE.Vector3(b.x, 0.35, b.z), 12, 5.2, 0.85);
          this.burst(0x4ade80, new THREE.Vector3(b.x, 0.8, b.z), 10, 4.4, 0.9);
          this.shake = Math.max(this.shake, 0.26);
        }
        const localT = t0 - 0.48;
        const grow = Math.min(1.0, localT / 0.46);
        const clamp = Math.min(1.0, Math.max(0, (localT - 0.34) / 0.32));
        const fade = 1 - Math.min(1, Math.max(0, t0 - 3.15) / 0.72);
        prisonRig.animate(dt, this.t, grow, fade, clamp);

        const sProg = Math.min(1, localT / 0.65);
        shockRing.scale.setScalar(0.8 + sProg * 5.2);
        shockRing.rotation.z += dt * 1.6;
        shockMat.opacity = 0.78 * (1 - sProg);
      }

      // Apply damage & snare as the prison clamps closed
      if (!hit && t0 >= 0.98) {
        hit = true;
        for (const t of this.getActiveTargets()) {
          if (Math.hypot(b.x - t.pos.x, b.z - t.pos.z) < 3.2 && t.pos.y < 3.6) {
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            this.hurt(45, 'rock', '#7fcf5f', cid, false, t.id, popPos);
            this.applyStatusAndReaction(t.id, 'rooted', 4.0, popPos, cid);
            this.burst(0x8a6d4c, popPos, 8, 4.5, 0.75);
            this.burst(0x86efac, popPos, 6, 3.8, 0.75);
          }
        }
      }

      if (t0 >= 3.92) {
        this.world.scene.remove(prisonRig.group);
        prisonRig.dispose();
        this.world.scene.remove(shockRing);
        shockMat.dispose();
        trailRoots.forEach((tr) => {
          this.world.scene.remove(tr.mesh);
          tr.geo.dispose();
        });
        trailMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castIce(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d0 = this.aimT(from, 1.6).sub(from);
    const up = new THREE.Vector3(0, 1, 0);
    (
      [
        [-0.1, 0.42, 12],
        [0, 0.64, 40],
        [0.1, 0.42, 12],
      ] as const
    ).forEach(([a, z, dm]) => {
      const pj = this.shoot(0x7dd3fc, z, from, d0.clone().applyAxisAngle(up, a), 38, dm, 1, getCrystalFacetTex(), 'ice');
      pj.m.geometry = this.iceGeo;
      (pj.m.material as THREE.Material).dispose();
      pj.m.material = new THREE.MeshStandardMaterial({
        map: getCrystalFacetTex(),
        color: 0xbfe9ff,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.24,
        roughness: 0.34,
        metalness: 0.08,
        flatShading: true,
      });
      const prismShell = new THREE.Mesh(
        this.iceGeo,
        createIceCrystalMaterial(0x38bdf8, 0xf0f9ff, 0.82)
      );
      prismShell.scale.setScalar(1.2);
      const flare = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getAttackFlareTex(),
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      flare.scale.setScalar(1.65);
      pj.m.add(prismShell, flare);
      pj.ori = true;
      pj.spin = 0;
      pj.nofx = false;
      pj.cols = [0xbfe9ff, 0x38bdf8, 0xffffff];
      pj.statusEffect = 'chill';
      pj.extraStatusEffects = ['frostbitten'];
      pj.bouncesRemaining = a !== 0 ? 1 : 0;
      pj.disposeVisual = true;
      this.tail(pj.m, getArcaneRibbonTex(), 0x7dd3fc, 0.48, 2.2);
      this.addSpeedLineTrail(pj.m, 0xbae6fd, 2.8, 0.36);
    });
  }

  private castDragon(): void {
    if (this.fly.on) return;
    this.shake = Math.max(this.shake, 0.16);
    this.fly.on = true;
    this.fly.t = 9 + (this.mode === 'multiplayer' ? 0 : this.masteryBonuses.dragonDurationBonusSec);
    this.fly.alt = 6;
    this.fly.g = false;

    const rig = buildFireDragonModel({
      fireTex: this.world.fireTex,
      magmaTex: getMagmaCrackTex(),
      withLight: this.qm >= 1,
      coreColor: 0xff6a1a,
      rimColor: 0xfef08a,
    });
    const dr = rig.group;
    dr.scale.setScalar(0.01);
    this.world.scene.add(dr);
    this.fly.dr = dr;

    this.flashLight(this.world.camGroup.position, 0xff7a1a, 9, 0.42, 14);
    this.blast(new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 1, this.world.camGroup.position.z), 0xff9a3a, 0.6, 5);
    this.burst(0xff8a2a, new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 1, this.world.camGroup.position.z), 8, 5, 0.9);

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const sc = Math.min(1, t0 / 0.4) * Math.min(1, Math.max(0, this.fly.t) / 0.5) * 1.48;
      const f = Math.sin(t0 * 9) * 0.52;
      const yaw = this.world.camGroup.rotation.y;
      dr.position.set(
        this.world.camGroup.position.x - Math.sin(yaw) * 0.35,
        this.jy - 0.55 + Math.sin(t0 * 5) * 0.06,
        this.world.camGroup.position.z - Math.cos(yaw) * 0.35
      );
      dr.rotation.y = yaw;
      dr.scale.setScalar(Math.max(0.01, sc));
      rig.wingR.rotation.z = 0.22 + f;
      rig.wingL.rotation.z = -(0.22 + f);
      rig.jaw.rotation.x = 0.14 + Math.max(0, Math.sin(t0 * 5.5)) * 0.24;
      rig.tailSegs.forEach((seg, i) => {
        seg.position.x = Math.sin(t0 * 4 - i * 0.7) * 0.12 * (i + 1);
        seg.rotation.y = Math.cos(t0 * 4 - i * 0.7) * 0.14;
      });
      if (rnd() < 0.4) {
        this.spark(0xff8a2a, new THREE.Vector3(dr.position.x + (rnd() - 0.5) * 5, dr.position.y + 0.2, dr.position.z + rnd() * 3), new THREE.Vector3(0, 0.8, 0), 0.5, 0.6);
      }
      if (this.fly.t <= 0) {
        this.world.scene.remove(dr);
        dr.traverse((obj) => {
          const cm = obj as THREE.Mesh;
          if (cm.geometry && !this.sharedGeos.has(cm.geometry)) cm.geometry.dispose();
          if (cm.material) (Array.isArray(cm.material) ? cm.material : [cm.material]).forEach((mt) => mt.dispose());
        });
        this.fly.on = false;
        this.burst(0xff8a2a, dr.position, 8, 5, 0.9);
        return true;
      }
      return false;
    });
  }

  public dragonFire(): void {
    if (!this.run || this.fly.t <= 0) return;
    if (this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended')) return;
    if (this.isLocalSilenced()) {
      sound.playFizzle();
      this.say('Silenced — dragon breath locked!');
      return;
    }
    const nw = performance.now();
    if (nw < this.dfcd) return;
    this.dfcd = nw + 350;
    sound.playDragonFire();
    this.recoil = 0.8;
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.5).sub(from).normalize();
    const cid = this.nextCastId();
    this.lastCastId = cid;
    if (this.mode === 'multiplayer') {
      this.sendWs({
        type: 'dragon_fire',
        castId: cid,
        origin: { x: from.x, y: from.y, z: from.z },
        dir: { x: d.x, y: d.y, z: d.z },
      });
    }
    this.flashLight(from, 0xff7a1a, 7.5, 0.28, 11);
    const breathMat = createFirePlasmaMaterial(0xfef08a, 0xff5a1f, 0.88);
    const breathCone = new THREE.Mesh(this.tailConeGeo, breathMat);
    breathCone.position.copy(from);
    breathCone.lookAt(from.clone().add(d));
    breathCone.scale.set(1.4, 1.4, 8.5);
    this.world.scene.add(breathCone);
    let bt = 0;
    this.fx.push((dt) => {
      bt += dt;
      const k = bt / 0.28;
      breathCone.position.copy(from).addScaledVector(d, k * 5.2);
      breathCone.rotation.z += dt * 10;
      breathMat.uniforms.uOpacity.value = 0.88 * Math.max(0, 1 - k);
      if (k >= 1) {
        this.world.scene.remove(breathCone);
        breathMat.dispose();
        return true;
      }
      return false;
    });
    for (let i = 0; i < 12; i++) {
      const v = d.clone().multiplyScalar(19 + rnd() * 11).add(new THREE.Vector3((rnd() - 0.5) * 4.5, (rnd() - 0.5) * 4.5, (rnd() - 0.5) * 4.5));
      this.spark(i % 2 ? 0xfef08a : 0xff5a1f, from.clone(), v, 0.5 + rnd() * 0.3, 0.9 + rnd() * 0.5);
    }
    // Dragon fire breath clashes with and incinerates incoming opposing projectiles
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const pj = this.proj[i];
      if (pj.slicedDestroyed || pj.sliceThrough || this.sameSide(pj.own, 1)) continue;
      const toProj = pj.m.position.clone().sub(from);
      const pDist = toProj.length();
      if (pDist < 16 && pDist > 0.3 && toProj.normalize().dot(d) > 0.86) {
        if (pj.dmg <= 24) {
          pj.slicedDestroyed = true;
          const cp = pj.m.position.clone();
          this.blast(cp, 0xff7a1a, 0.34, 3.0);
          this.burst(0xfef08a, cp, 7, 6.2, 0.72);
          this.projectEnemyPop(0, '#fb923c', 'FIRE CLASH!', cp);
          sound.playSpellClash(0.85, 'magma');
          if (pj.stickOnGround || pj.disposeVisual) this.disposeSwordVisual(pj.m);
          else this.world.scene.remove(pj.m);
          this.proj.splice(i, 1);
        }
      }
    }
    for (const t of this.getActiveTargets()) {
      const tPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
      const dv = tPos.clone().sub(from);
      const dist = dv.length();
      if (dist < 26 && dv.normalize().dot(d) > 0.9) {
        this.hurt(15, 'fire', '#fb923c', cid, false, t.id, tPos);
        this.applyStatusAndReaction(t.id, 'burn', 5.0, tPos, cid);
        this.applyStatusAndReaction(t.id, 'melt', 5.0, tPos, cid);
        this.burst(0xff7a1a, tPos, 4, 5, 0.8);
        this.blast(tPos, 0xff9a3a, 0.35, 3);
      }
    }
  }

  private castRockDrill(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.6).sub(from);
    const pj = this.shoot(0xa3784a, 0.82, from, d, 28, 45, 1, getMagmaCrackTex(), 'rock');
    pj.m.geometry = this.drillGeo;
    (pj.m.material as THREE.Material).dispose();
    pj.m.material = new THREE.MeshStandardMaterial({
      map: getMagmaCrackTex(),
      color: 0xb08960,
      emissive: 0xc2410c,
      emissiveIntensity: 0.42,
      roughness: 0.78,
      flatShading: true,
    });
    const airShear = new THREE.Mesh(
      this.tailConeGeo,
      createWindShearMaterial(0xfef3c7, 0xf97316, 0.76)
    );
    airShear.scale.set(1.35, 1.35, 2.2);
    airShear.position.z = 0.25;
    const pressRing = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    pressRing.scale.setScalar(1.1);
    pj.m.add(airShear, pressRing);
    pj.ori = true;
    pj.spin = 0;
    pj.sr = 30;
    pj.cols = [0xa3784a, 0xfb923c, 0x6b5238];
    pj.statusEffect = 'brittle';
    pj.extraStatusEffects = ['staggered'];
    pj.nofx = false;
    pj.disposeVisual = true;
    this.addSpeedLineTrail(pj.m, 0xfdba74, 3.0, 0.45);
  }

  private castLightning(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const tg = this.aimT(from, 0);
    const x = tg.x;
    const z = tg.z;
    let t0 = 0;
    let bolt: THREE.Group | null = null;
    let next = 0;
    let fired = false;

    const warn = new THREE.Mesh(
      this.portalPlaneGeo,
      new THREE.MeshBasicMaterial({
        map: mcTex('Lightning strike'),
        color: 0x9fd0ff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    warn.rotation.x = -Math.PI / 2;
    warn.scale.setScalar(1.85);
    warn.position.set(x, 0.08, z);
    this.world.scene.add(warn);

    const rm = () => {
      if (bolt) {
        this.world.scene.remove(bolt);
        bolt.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => mt.dispose());
        });
        bolt = null;
      }
    };

    const boltG = (bx: number, bz: number, top: number, w: number) => {
      const pts: THREE.Vector3[] = [];
      const N = 14;
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        const j = i && i < N ? 1 : 0;
        pts.push(new THREE.Vector3(bx + (rnd() - 0.5) * 2.2 * (1 - k) * j, top * (1 - k), bz + (rnd() - 0.5) * 2.2 * (1 - k) * j));
      }
      const grp = new THREE.Group();
      const core = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const glo = createEnergyBeamMaterial(0xe0f2fe, 0x38bdf8, 0.78);
      const add = (ps: THREE.Vector3[], r: number) => {
        const c = new THREE.CatmullRomCurve3(ps);
        grp.add(new THREE.Mesh(new THREE.TubeGeometry(c, ps.length * 3, r, 5), core), new THREE.Mesh(new THREE.TubeGeometry(c, ps.length * 3, r * 3.4, 6), glo));
      };
      add(pts, w);
      for (let b = 0; b < 3; b++) {
        const s = 3 + ((rnd() * 8) | 0);
        const st = pts[s];
        const dir = new THREE.Vector3((rnd() - 0.5) * 5, -4 - rnd() * 4, (rnd() - 0.5) * 5);
        const bp = [st.clone()];
        for (let k = 1; k <= 4; k++) {
          bp.push(st.clone().addScaledVector(dir, k / 4).add(new THREE.Vector3((rnd() - 0.5) * 1.2, 0, (rnd() - 0.5) * 1.2)));
        }
        bp.forEach((v) => (v.y = Math.max(0.1, v.y)));
        add(bp, w * 0.45);
      }
      return grp;
    };

    const scorch = (sx: number, sz: number) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(1.9, 24),
        new THREE.MeshBasicMaterial({ map: getMagmaCrackTex(), color: 0x38bdf8, transparent: true, opacity: 0.78, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(sx, 0.06, sz);
      this.world.scene.add(m);
      let st0 = 0;
      this.fx.push((dt) => {
        st0 += dt;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - st0 / 3);
        if (st0 >= 3) {
          this.world.scene.remove(m);
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
          return true;
        }
        return false;
      });
    };

    const cid = this.lastCastId;
    this.fx.push((dt) => {
      t0 += dt;
      warn.rotation.z += dt * 4.5;
      (warn.material as THREE.MeshBasicMaterial).opacity = 0.48 + 0.4 * Math.sin(t0 * 30);
      if (t0 < 0.4 && rnd() < 0.5) {
        this.spark(0xbfe0ff, this.world.tip.getWorldPosition(new THREE.Vector3()), new THREE.Vector3((rnd() - 0.5) * 3, (rnd() - 0.5) * 3, (rnd() - 0.5) * 3), 0.25, 0.35);
      }
      if (t0 >= 0.4 && t0 < 0.75) {
        if (!fired) {
          fired = true;
          this.cb.onScreenFlash('#93c5fd', 0.32);
          this.shake = Math.max(this.shake, 0.24);
          this.flashLight(new THREE.Vector3(x, 1.5, z), 0x93c5fd, 12, 0.4, 18);
          this.blast(new THREE.Vector3(x, 0.1, z), 0x93c5fd, 0.5, 6.4, true);
          this.burst(0xfff3b0, new THREE.Vector3(x, 0.6, z), 10, 7, 0.75);
          this.spawnElementalGroundScar('lightning', x, z, 2.1);
          for (const t of this.getActiveTargets()) {
            if (Math.hypot(x - t.pos.x, z - t.pos.z) < 3.2) {
              const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
              this.hurt(50, 'lightning', '#fde047', cid, false, t.id, popPos);
              this.applyStatusAndReaction(t.id, 'shock', 0.65, popPos, cid);
              this.applyStatusAndReaction(t.id, 'staticCharge', 6.0, popPos, cid);
              this.applyKnockback(t.id, new THREE.Vector3(t.pos.x - x, 0, t.pos.z - z), 9);
            }
          }
        }
        if (t0 >= next) {
          next = t0 + 0.06;
          rm();
          bolt = boltG(x, z, 45, 0.11);
          this.world.scene.add(bolt);
        }
      }
      if (t0 >= 0.75) {
        rm();
        this.world.scene.remove(warn);
        (warn.material as THREE.Material).dispose();
        scorch(x, z);
        return true;
      }
      return false;
    });
  }

  private castWindBurst(): void {
    const cid = this.lastCastId;
    this.shake = Math.max(this.shake, 0.14);
    const c = new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 1, this.world.camGroup.position.z);
    this.pil
      .filter((q) => Math.hypot(q.x - this.world.camGroup.position.x, q.z - this.world.camGroup.position.z) < 9 && Math.abs(q.by - this.jy) < 6)
      .forEach((q, i) => this.throwPillar(q, i, cid));
    this.flashLight(c, 0x7dd3fc, 9.5, 0.35, 16);
    this.blast(new THREE.Vector3(c.x, 0.1, c.z), 0x7dd3fc, 0.65, 14, true);
    this.blast(new THREE.Vector3(c.x, 0.1, c.z), 0xbfe6ff, 0.45, 10, true);
    const sh = new THREE.Mesh(
      this.sphereGeo,
      createWindShearMaterial(0xf0f9ff, 0x0ea5e9, 0.78)
    );
    sh.position.set(c.x, this.world.camGroup.position.y - 0.6, c.z);
    const windBand = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xe0f2fe, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    windBand.position.copy(sh.position);
    windBand.rotation.x = Math.PI / 2;
    this.world.scene.add(sh, windBand);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283;
      this.spark(0xe8f8ff, new THREE.Vector3(c.x + Math.cos(a), c.y + 0.5 + rnd() * 1.2, c.z + Math.sin(a)), new THREE.Vector3(Math.cos(a) * 14, rnd() * 1.5, Math.sin(a) * 14), 0.6, 0.5);
    }
    let t0 = 0;
    let hit = false;
    this.fx.push((dt) => {
      t0 += dt;
      const k = t0 / 0.6;
      sh.scale.setScalar(0.5 + k * 10);
      sh.rotation.y += dt * 6;
      (sh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.78 * Math.max(0, 1 - k);
      windBand.scale.setScalar(0.8 + k * 11.5);
      windBand.rotation.z -= dt * 8;
      (windBand.material as THREE.MeshBasicMaterial).opacity = 0.78 * Math.max(0, 1 - k);
      if (!hit && t0 > 0.25) {
        hit = true;
        for (const t of this.getActiveTargets()) {
          if (Math.hypot(c.x - t.pos.x, c.z - t.pos.z) < 11 && Math.abs(c.y - t.pos.y) < 5) {
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            this.hurt(30, 'default', '#bae6fd', cid, false, t.id, popPos);
            this.applyStatusAndReaction(t.id, 'wind_burst', 0, popPos, cid);
            this.applyStatusAndReaction(t.id, 'disoriented', 4.0, popPos, cid);
            this.applyKnockback(t.id, new THREE.Vector3(t.pos.x - c.x, 0, t.pos.z - c.z), 14);
            this.burst(0xcfefff, popPos, 6, 5, 0.7);
          }
        }
      }
      if (k >= 1) {
        this.world.scene.remove(sh, windBand);
        (sh.material as THREE.Material).dispose();
        (windBand.material as THREE.Material).dispose();
        return true;
      }
      return false;
    });
  }

  private castSpikes(): void {
    const cid = this.lastCastId;
    this.shake = Math.max(this.shake, 0.22);
    const playerPos = this.world.camGroup.position;
    const maxArenaR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS - 2 : 19;
    const cClamped = clampOpenWorldPosition(playerPos.x, playerPos.z, maxArenaR);
    const c = new THREE.Vector3(cClamped.x, 0, cClamped.z);

    const fieldRadius = 6.2;
    const g = createSculptedCrystalSpireGeo(0.32, 1.38);
    const mt = new THREE.MeshStandardMaterial({
      map: this.world.earthTex,
      bumpMap: this.world.earthTex,
      bumpScale: 1.8,
      roughness: 0.84,
      emissive: 0x4a3419,
      emissiveIntensity: 0.24,
      flatShading: true,
    });
    const sp: { m: THREE.Mesh; x: number; z: number; d: number; s: number; xz: number; up: boolean }[] = [];
    this.blast(new THREE.Vector3(c.x, 0.12, c.z), 0xc9a46a, 0.68, 13.0, true);
    this.spawnElementalGroundScar('rock', c.x, c.z, fieldRadius * 0.92);
    for (let i = 0; i < 48; i++) {
      const a = rnd() * Math.PI * 2;
      // Ring around the caster so spikes surround you without blocking the camera center
      const r = 1.65 + Math.sqrt(rnd()) * (fieldRadius - 1.65);
      const x = c.x + Math.cos(a) * r;
      const z = c.z + Math.sin(a) * r;
      const m = new THREE.Mesh(g, mt);
      m.position.set(x, -0.05, z);
      m.rotation.set((rnd() - 0.5) * 0.28, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.28);
      const xzScale = 0.72 + rnd() * 0.44;
      m.scale.set(xzScale, 0.001, xzScale);
      m.castShadow = true;
      this.world.scene.add(m);
      sp.push({ m, x, z, d: r * 0.045 + rnd() * 0.06, s: 0.68 + rnd() * 0.52, xz: xzScale, up: false });
    }
    let t0 = 0;
    const hitEffectTargets = new Set<string>();
    const prevPositions = new Map<string, { x: number; z: number; inside: boolean }>();
    const hitCooldowns = new Map<string, number>();
    const moveAccum = new Map<string, number>();
    for (const t of this.getActiveTargets()) {
      const d = Math.hypot(t.pos.x - c.x, t.pos.z - c.z);
      prevPositions.set(t.id, { x: t.pos.x, z: t.pos.z, inside: d <= fieldRadius + 0.65 && t.pos.y < 2.4 });
    }
    this.fx.push((dt) => {
      t0 += dt;
      sp.forEach((o) => {
        const k = Math.min(1, Math.max(0, (t0 - o.d) / 0.16));
        const out = Math.min(1, Math.max(0, (t0 - 9.0) / 0.7));
        const ease = k < 1 ? Math.sin(k * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1;
        const sc = Math.max(0.001, o.s * ease * (1 - out));
        o.m.scale.set(o.xz, sc, o.xz);
        o.m.position.y = -0.05;
        if (k > 0.05 && !o.up) {
          o.up = true;
          if (rnd() < 0.45) this.burst(0x9a8368, new THREE.Vector3(o.x, 0.2, o.z), 2, 2.8, 0.55);
        }
      });
      if (t0 >= 0.12 && t0 < 9.1) {
        for (const t of this.getActiveTargets()) {
          const distFromCenter = Math.hypot(t.pos.x - c.x, t.pos.z - c.z);
          const inside = t.pos.y < 2.4 && distFromCenter <= fieldRadius + 0.65;
          const prev = prevPositions.get(t.id);
          const cd = Math.max(0, (hitCooldowns.get(t.id) ?? 0) - dt);
          hitCooldowns.set(t.id, cd);

          let triggered = false;
          if (inside) {
            if (prev) {
              const stepDist = Math.hypot(t.pos.x - prev.x, t.pos.z - prev.z);
              const totalMove = (moveAccum.get(t.id) ?? 0) + stepDist;
              if (!prev.inside) {
                triggered = true;
                moveAccum.set(t.id, 0);
              } else if (totalMove >= 0.22) {
                triggered = true;
                moveAccum.set(t.id, 0);
              } else {
                moveAccum.set(t.id, totalMove);
              }
            }
          } else {
            moveAccum.set(t.id, 0);
          }

          prevPositions.set(t.id, { x: t.pos.x, z: t.pos.z, inside });

          if (triggered && cd <= 0) {
            hitCooldowns.set(t.id, 0.48);
            const firstHit = !hitEffectTargets.has(t.id);
            if (firstHit) hitEffectTargets.add(t.id);
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            this.hurt(12, 'rock', '#d6c7a9', cid, false, t.id, popPos, !firstHit);
            if (firstHit) {
              if (this.mode !== 'multiplayer') {
                this.applyStatusAndReaction(t.id, 'brittle', 4.0, popPos, cid);
                this.applyStatusAndReaction(t.id, 'staggered', 2.2, popPos, cid);
              }
              this.burst(0xa8a8a0, new THREE.Vector3(t.pos.x, t.pos.y + 0.8, t.pos.z), 7, 5.2, 0.85);
            }
          }
        }
      }
      if (t0 > 9.7) {
        sp.forEach((o) => this.world.scene.remove(o.m));
        g.dispose();
        mt.dispose();
        return true;
      }
      return false;
    });
  }

  private castGraveHands(): void {
    const cid = this.lastCastId;
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const tg = this.aimT(from, 0);

    // Snap initial pit center & body scale to the nearest target inside the cast zone
    let boundId: string | null = null;
    let cx = tg.x;
    let cz = tg.z;
    let bestD = 3.1;
    let bodyScale = 1.0;
    for (const t of this.getActiveTargets()) {
      const dist = Math.hypot(tg.x - t.pos.x, tg.z - t.pos.z);
      if (t.pos.y < 3.2 && dist < bestD) {
        bestD = dist;
        boundId = t.id;
        cx = t.pos.x;
        cz = t.pos.z;
        bodyScale = Math.max(0.92, Math.min(1.28, t.height / 1.5));
      }
    }

    const rig = buildGraveHandsModel({
      boneTex: getGraveBoneTex(),
      groundTex: getGraveRiftGroundTex(),
      wispTex: getGraveWispTex(),
      flareTex: getAttackFlareTex(),
      radius: 1.72,
    });
    rig.group.position.set(cx, 0, cz);
    rig.group.scale.set(1.0 + (bodyScale - 1) * 0.45, bodyScale, 1.0 + (bodyScale - 1) * 0.45);
    rig.group.rotation.y = Math.atan2(from.x - cx, from.z - cz);
    this.world.scene.add(rig.group);

    // Expanding spectral summoning shockwave synced to pit breach
    const shockMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: 0xc084fc,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shockRing = new THREE.Mesh(this.shockPlaneGeo, shockMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.set(cx, 0.1, cz);
    shockRing.scale.setScalar(0.6);
    this.world.scene.add(shockRing);

    this.flashLight(new THREE.Vector3(cx, 1.25, cz), 0xa855f7, 8.5, 0.5, 13);
    this.burst(0x3b0764, new THREE.Vector3(cx, 0.3, cz), 12, 5.0, 0.85);
    this.burst(0xc084fc, new THREE.Vector3(cx, 0.65, cz), 10, 4.2, 0.9);
    this.shake = Math.max(this.shake, 0.22);

    let t0 = 0;
    let held = false;
    this.fx.push((dt) => {
      t0 += dt;
      const rise = Math.min(1, Math.max(0, (t0 - 0.08) / 0.44));
      const lean = Math.min(1, Math.max(0, (t0 - 0.42) / 0.48));
      const curl = Math.min(1, Math.max(0, (t0 - 0.86) / 0.38));
      const fade = 1 - Math.min(1, Math.max(0, (t0 - 3.35) / 0.58));
      const outRetract = Math.min(1, Math.max(0, (t0 - 3.45) / 0.48));

      // Keep the 5 anatomical hands locked onto the victim's body parts while bound
      if (boundId) {
        const tracked = this.getActiveTargets().find((t) => t.id === boundId);
        if (tracked && tracked.pos.y < 3.4) {
          cx = THREE.MathUtils.lerp(cx, tracked.pos.x, Math.min(1, dt * 14));
          cz = THREE.MathUtils.lerp(cz, tracked.pos.z, Math.min(1, dt * 14));
          rig.group.position.set(cx, 0, cz);
          const bs = Math.max(0.92, Math.min(1.28, tracked.height / 1.5));
          rig.group.scale.set(1.0 + (bs - 1) * 0.45, bs, 1.0 + (bs - 1) * 0.45);
        }
      }

      rig.animate(dt, this.t, rise * (1 - outRetract * 0.85), lean, curl, fade);

      const sProg = Math.min(1, t0 / 0.65);
      shockRing.position.set(cx, 0.1, cz);
      shockRing.scale.setScalar(0.8 + sProg * 5.2);
      shockRing.rotation.z -= dt * 1.4;
      shockMat.opacity = 0.82 * (1 - sProg);

      if (t0 > 0.95 && !held) {
        for (const t of this.getActiveTargets()) {
          if (t.pos.y < 3.2 && Math.hypot(cx - t.pos.x, cz - t.pos.z) < 3) {
            held = true;
            boundId = t.id;
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            if (this.mode === 'multiplayer') {
              this.hurt(0, 'default', '#c084fc', cid, false, t.id, popPos);
            } else {
              this.applyStatusAndReaction(t.id, 'corrupted', 5.5, popPos, cid);
              this.projectEnemyPop(0, '#c084fc', 'BOUND!', popPos);
            }
            this.burst(0xe9d5ff, popPos, 8, 4.2, 0.75);
            this.shake = Math.max(this.shake, 0.25);
          }
        }
      }
      if (held && t0 < 3.4) {
        this.holdT = Math.max(this.holdT, 0.25);
        if (rnd() < 0.38) {
          this.spark(
            rnd() < 0.5 ? 0xc084fc : 0xf5d0fe,
            new THREE.Vector3(cx + (rnd() - 0.5) * 1.5, 0.35 + rnd() * 2.0, cz + (rnd() - 0.5) * 1.5),
            new THREE.Vector3(0, 1.4, 0),
            0.55,
            0.55
          );
        }
      }
      if (t0 >= 3.95) {
        this.world.scene.remove(rig.group);
        rig.dispose();
        this.world.scene.remove(shockRing);
        shockMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castFlameTornado(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const tg = this.aimT(from, 0);
    const d = new THREE.Vector3(tg.x - this.world.camGroup.position.x, 0, tg.z - this.world.camGroup.position.z);
    if (d.lengthSq() < 0.01) d.set(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    d.normalize();
    const pos = new THREE.Vector3(this.world.camGroup.position.x, 0, this.world.camGroup.position.z).addScaledVector(d, 2);

    const rig = buildFireTornadoModel({
      bandTex: getFireTornadoBandTex(),
      groundTex: getFireTornadoVortexGroundTex(),
      smokeTex: getTornadoSmokeWispTex(),
      flareTex: getAttackFlareTex(),
      height: 7.8,
      baseRadius: 0.44,
      topRadius: 3.0,
    });
    rig.group.position.copy(pos);
    this.world.scene.add(rig.group);
    this.flashLight(pos.clone().setY(2.6), 0xff7a1a, 12, 0.5, 18);

    const vortexLight = new THREE.PointLight(0xff6b14, 5.2, 16, 1.6);
    vortexLight.position.set(0, 2.3, 0);
    rig.group.add(vortexLight);

    const cid = this.lastCastId;
    let t0 = 0;
    let tick = 0;
    let maxLife = 4.1;
    let scaleMult = 1.0;
    let spinMult = 1.0;
    let tickDmg = 8;
    let tickKind: HitKind = 'fire';
    let tickColor = '#ff7a1a';
    let tickStatus: StatusEffectKey = 'burn';
    let sparkCol = 0xffa040;
    let infusedMode: 'fire' | 'water' | 'light' | 'void' | 'earth' | null = null;
    let arcCd = 0.15;
    let emberRingCd = 0.12;
    const hitEffectTargets = new Set<string>();
    const infusedSet = new Set<string>();

    const tornadoEntry = {
      pos: pos.clone(),
      own: 1,
      radius: 2.35,
      life: 3.85,
      infused: infusedSet,
      onInfuse: (kind: 'fire' | 'water' | 'light' | 'void' | 'earth', hitPos: THREE.Vector3, infuseCid?: string) => {
        if (infusedSet.has(kind)) return;
        infusedSet.add(kind);
        infusedMode = kind;
        const activeCid = infuseCid || cid;

        if (kind === 'water') {
          scaleMult = Math.max(scaleMult, 1.38);
          maxLife += 1.4;
          tornadoEntry.radius = 3.25;
          tickDmg = 11;
          tickKind = 'water';
          tickColor = '#bae6fd';
          tickStatus = 'wet';
          sparkCol = 0xe2e8f0;
          rig.setTheme('water');
          vortexLight.color.setHex(0x7dd3fc);
          this.blast(hitPos, 0xe2e8f0, 0.56, 5.6);
          for (let s = 0; s < 14; s++) {
            this.spark(0xe2e8f0, pos.clone().setY(1.8), new THREE.Vector3((rnd() - 0.5) * 10, 2 + rnd() * 5, (rnd() - 0.5) * 10), 0.75, 1.25);
          }
          this.projectEnemyPop(0, '#bae6fd', 'STEAM VORTEX!', pos.clone().setY(4.4));
          sound.playSpellClash(1.15, 'steam');
          for (const t of this.getActiveTargets()) {
            if (Math.hypot(pos.x - t.pos.x, pos.z - t.pos.z) < 4.5) {
              const pPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
              this.hurt(12, 'water', '#bae6fd', activeCid, false, t.id, pPos);
              this.applyStatusAndReaction(t.id, 'wet', 6.0, pPos, activeCid);
              this.applyStatusAndReaction(t.id, 'blind', 2.6, pPos, activeCid);
            }
          }
        } else if (kind === 'light') {
          spinMult = Math.max(spinMult, 2.2);
          scaleMult = Math.max(scaleMult, 1.22);
          maxLife += 1.0;
          tornadoEntry.radius = 2.95;
          tickDmg = 12;
          tickKind = 'lightning';
          tickColor = '#fde047';
          tickStatus = 'shock';
          sparkCol = 0xfde047;
          rig.setTheme('light');
          vortexLight.color.setHex(0xfde047);
          this.blast(hitPos, 0xfde047, 0.54, 5.4);
          this.burst(0x38bdf8, pos.clone().setY(2.6), 14, 9, 1.05);
          this.projectEnemyPop(0, '#fde047', 'SOLAR THUNDERSTORM!', pos.clone().setY(4.6));
          sound.playSpellClash(1.25, 'storm');
        } else if (kind === 'fire') {
          scaleMult = Math.max(scaleMult, 1.45);
          maxLife += 1.3;
          tornadoEntry.radius = 3.4;
          tickDmg = 14;
          tickKind = 'fire';
          tickColor = '#ff4500';
          tickStatus = 'burn';
          sparkCol = 0xff5a1f;
          rig.setTheme('fire');
          vortexLight.color.setHex(0xff3b0f);
          this.blast(hitPos, 0xff4500, 0.6, 6.0);
          this.burst(0xfef08a, pos.clone().setY(2.4), 16, 10, 1.15);
          this.projectEnemyPop(0, '#fb923c', 'SUPERCELL INFERNO!', pos.clone().setY(4.6));
          sound.playSpellClash(1.25, 'magma');
        } else {
          scaleMult = Math.max(scaleMult, 1.32);
          maxLife += 1.2;
          tornadoEntry.radius = 3.1;
          tickDmg = 13;
          tickKind = 'rock';
          tickColor = '#c084fc';
          tickStatus = 'brittle';
          sparkCol = 0xc084fc;
          rig.setTheme('void');
          vortexLight.color.setHex(0xa855f7);
          this.blast(hitPos, 0xa855f7, 0.56, 5.5);
          this.burst(0xd6c7a9, pos.clone().setY(2.2), 14, 9, 1.0);
          this.projectEnemyPop(0, '#c084fc', 'VOID DEBRIS CYCLONE!', pos.clone().setY(4.6));
          sound.playSpellClash(1.2, 'eclipse');
        }
      },
    };
    this.activeTornadoes.push(tornadoEntry);
    this.fx.push((dt) => {
      t0 += dt;
      pos.addScaledVector(d, 6 * dt);
      tornadoEntry.pos.copy(pos);
      tornadoEntry.life = Math.max(0, maxLife - 0.25 - t0);
      rig.group.position.copy(pos);
      const fade = Math.min(1, Math.max(0, (maxLife - 0.5 - t0) / 0.5));
      const grow = Math.max(0.01, Math.min(1, t0 / 0.36));
      rig.group.scale.setScalar(grow * scaleMult);
      rig.animate(dt, t0, fade, spinMult);
      vortexLight.intensity = (4.8 + Math.sin(t0 * 24) * 0.9) * fade;

      // Rising spiral ember cinders & ground heat whips
      if (rnd() < 0.72) {
        const ea = rnd() * Math.PI * 2;
        const er = (0.4 + rnd() * 2.4) * scaleMult;
        const ey = 0.25 + rnd() * 6.4 * scaleMult;
        const tangentX = -Math.sin(ea) * 4.5 * spinMult;
        const tangentZ = Math.cos(ea) * 4.5 * spinMult;
        this.spark(
          sparkCol,
          new THREE.Vector3(pos.x + Math.cos(ea) * er, ey, pos.z + Math.sin(ea) * er),
          new THREE.Vector3(tangentX, 2.8 + rnd() * 2.6, tangentZ),
          0.45 + rnd() * 0.25,
          0.8
        );
      }
      emberRingCd -= dt;
      if (emberRingCd <= 0 && fade > 0.2) {
        emberRingCd = 0.34;
        this.spawnElementalGroundScar('fire', pos.x, pos.z, 2.1 * scaleMult);
      }

      if (infusedMode === 'light') {
        arcCd -= dt;
        if (arcCd <= 0) {
          arcCd = 0.42;
          const vTop = new THREE.Vector3(pos.x, 5.6 * scaleMult, pos.z);
          let arcsFired = 0;
          for (const t of this.getActiveTargets()) {
            if (arcsFired >= 3) break;
            if (Math.hypot(pos.x - t.pos.x, pos.z - t.pos.z) < 7.5) {
              arcsFired++;
              const tPop = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
              this.spawnLightningArc(() => vTop, () => tPop, 0.08, 0.28, 0xfde047, 0x38bdf8);
              this.hurt(9, 'lightning', '#fde047', cid, false, t.id, tPop);
              this.applyStatusAndReaction(t.id, 'shock', 3.0, tPop, cid);
            }
          }
          if (arcsFired === 0) {
            const gPt = new THREE.Vector3(pos.x + (rnd() - 0.5) * 5, 0.1, pos.z + (rnd() - 0.5) * 5);
            this.spawnLightningArc(() => vTop, () => gPt, 0.07, 0.22, 0xfde047, 0x38bdf8);
          }
        }
      }

      tick -= dt;
      if (tick <= 0) {
        let hitAny = false;
        const dmgRad = tornadoEntry.radius + 0.35;
        for (const t of this.getActiveTargets()) {
          const dHoriz = Math.hypot(pos.x - t.pos.x, pos.z - t.pos.z);
          if (dHoriz < dmgRad) {
            hitAny = true;
            const firstHit = !hitEffectTargets.has(t.id);
            if (firstHit) hitEffectTargets.add(t.id);
            const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
            this.hurt(tickDmg, tickKind, tickColor, cid, false, t.id, popPos, !firstHit);
            if (firstHit || infusedMode) {
              const rateScale = firstHit ? 1 : 0.35;
              this.applyStatusAndReaction(t.id, tickStatus, 3.0, popPos, cid, rateScale);
              this.applyStatusAndReaction(t.id, 'magnetized', 4.5, popPos, cid, rateScale);
            }
            if (infusedMode === 'void' || infusedMode === 'earth') {
              this.applyKnockback(t.id, new THREE.Vector3(pos.x - t.pos.x, 0, pos.z - t.pos.z), 10);
            } else if (firstHit) {
              this.applyKnockback(t.id, new THREE.Vector3(t.pos.x - pos.x, 0, t.pos.z - pos.z), 8);
              this.burst(sparkCol, popPos, 6, 5, 0.8);
            }
          }
        }
        if (hitAny) tick = 0.3;
      }
      if (t0 >= maxLife) {
        const idx = this.activeTornadoes.indexOf(tornadoEntry);
        if (idx >= 0) this.activeTornadoes.splice(idx, 1);
        this.world.scene.remove(rig.group);
        rig.dispose();
        vortexLight.dispose();
        return true;
      }
      return false;
    });
  }

  private spawnCrystalBarrier(own: number, x: number, by: number, z: number, yaw: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, by, z);
    grp.rotation.y = yaw;
    this.world.scene.add(grp);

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

    const crystalMat = trackMat(createIceCrystalMaterial(0x10b981, 0xa7f3d0, 0.88));
    const brightCrystalMat = trackMat(createIceCrystalMaterial(0x34d399, 0xecfdf5, 0.92));
    const deepCrystalMat = trackMat(createIceCrystalMaterial(0x047857, 0x6ee7b7, 0.9));
    const hexVeilMat = trackMat(createHexShieldMaterial(0x10b981, 0xa7f3d0, 0.44));
    const edgeMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xa7f3d0,
        transparent: true,
        opacity: 0.9,
      })
    );
    const runeMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: mcTex('Crystal barrier'),
        color: 0x34d399,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    // 5 interlocking sculpted crystal bastion spires forming a curved shield wall
    const spireConfigs = [
      { ox: 0, oz: -0.26, ry: 0, rz: 0, rx: -0.05, rBot: 1.05, h: 5.55, zScale: 0.44, mat: crystalMat, delay: 0 },
      { ox: -1.06, oz: 0.04, ry: 0.24, rz: 0.09, rx: -0.04, rBot: 0.86, h: 4.7, zScale: 0.42, mat: brightCrystalMat, delay: 0.06 },
      { ox: 1.06, oz: 0.04, ry: -0.24, rz: -0.09, rx: -0.04, rBot: 0.86, h: 4.7, zScale: 0.42, mat: brightCrystalMat, delay: 0.06 },
      { ox: -1.94, oz: 0.48, ry: 0.46, rz: 0.17, rx: -0.02, rBot: 0.72, h: 3.75, zScale: 0.4, mat: deepCrystalMat, delay: 0.12 },
      { ox: 1.94, oz: 0.48, ry: -0.46, rz: -0.17, rx: -0.02, rBot: 0.72, h: 3.75, zScale: 0.4, mat: deepCrystalMat, delay: 0.12 },
    ];

    const spireAnim: { obj: THREE.Group; delay: number }[] = [];
    spireConfigs.forEach((sc) => {
      const sGrp = new THREE.Group();
      sGrp.position.set(sc.ox, 0, sc.oz);
      sGrp.rotation.set(sc.rx, sc.ry, sc.rz);
      sGrp.scale.set(1, 0.01, sc.zScale);

      const spireGeo = trackGeo(createSculptedCrystalSpireGeo(sc.rBot, sc.h));
      const spireMesh = new THREE.Mesh(spireGeo, sc.mat);
      spireMesh.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(spireGeo)), edgeMat));

      sGrp.add(spireMesh);
      grp.add(sGrp);
      spireAnim.push({ obj: sGrp, delay: sc.delay });
    });

    const hexVeilGeo = trackGeo(new THREE.CylinderGeometry(2.85, 2.85, 4.9, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84));
    const hexVeil = new THREE.Mesh(hexVeilGeo, hexVeilMat);
    hexVeil.position.set(0, 2.45, 2.45);
    hexVeil.rotation.y = Math.PI;
    grp.add(hexVeil);

    // Inner crystal heart & orbiting faceted shards
    const coreGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 0));
    const coreMesh = new THREE.Mesh(coreGeo, brightCrystalMat);
    coreMesh.position.set(0, 2.75, -0.25);
    coreMesh.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(coreGeo)), edgeMat));
    grp.add(coreMesh);

    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.22, 0));
    const floatingShards: { mesh: THREE.Mesh; baseAng: number; r: number; y: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const sm = new THREE.Mesh(shardGeo, i % 2 === 0 ? brightCrystalMat : crystalMat);
      sm.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(shardGeo)), edgeMat));
      grp.add(sm);
      floatingShards.push({ mesh: sm, baseAng: (i / 4) * Math.PI * 2, r: 1.65 + (i % 2) * 0.45, y: 2.1 + (i % 2) * 1.1 });
    }

    // Grounded quartz crystal base clusters + glowing hexagonal plinth ring
    const floorHexGeo = trackGeo(new THREE.RingGeometry(1.95, 2.45, 6).rotateX(-Math.PI / 2));
    const floorHex = new THREE.Mesh(floorHexGeo, runeMat);
    floorHex.position.y = 0.06;
    const innerHexGeo = trackGeo(new THREE.RingGeometry(0.95, 1.18, 6).rotateX(-Math.PI / 2));
    const innerHex = new THREE.Mesh(innerHexGeo, runeMat);
    innerHex.position.y = 0.08;
    grp.add(floorHex, innerHex);

    const clusterGeo = trackGeo(createSculptedCrystalSpireGeo(0.28, 1.3));
    const groundShards: { mesh: THREE.Mesh; delay: number; sy: number }[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 9 - 0.5) * Math.PI * 0.95;
      const r = 1.65 + (i % 2) * 0.55;
      const cm = new THREE.Mesh(clusterGeo, i % 2 === 0 ? deepCrystalMat : crystalMat);
      const sy = 0.72 + rnd() * 0.65;
      cm.position.set(Math.sin(a) * r, 0, Math.cos(a) * 0.55 - 0.35);
      cm.rotation.set((rnd() - 0.5) * 0.35 - 0.22, a, -Math.sin(a) * 0.42);
      cm.scale.set(1, 0.01, 1);
      cm.add(new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(clusterGeo)), edgeMat));
      grp.add(cm);
      groundShards.push({ mesh: cm, delay: 0.05 + (i % 5) * 0.035, sy });
    }

    const gl = this.world.glowSprite(0x34d399, 0.55);
    gl.scale.set(7.4, 8.6, 1);
    gl.position.set(0, 2.9, -0.1);
    grp.add(gl);
    mats.push(gl.material);

    const e: BarrierEntry = { x, z, h: 5.8, r: 3.4, g: grp, own, flash: 0 };
    this.bar.push(e);
    this.blast(new THREE.Vector3(x, by + 0.1, z), 0x34d399, 0.58, 7.6, true);
    this.burst(0xa7f3d0, new THREE.Vector3(x, by + 1.1, z), 14, 7.5, 0.78);

    let t0 = 0;
    const totalDur = 9.6 * (own === 1 && this.mode !== 'multiplayer' ? this.masteryBonuses.shieldDurationMult : 1);
    this.fx.push((dt) => {
      t0 += dt;
      const out = Math.min(1, Math.max(0, (t0 - (totalDur - 0.65)) / 0.65));
      const lifeFade = Math.max(0.001, 1 - out);
      if (e.flash && e.flash > 0) e.flash = Math.max(0, e.flash - dt * 3.8);
      const fl = e.flash || 0;

      spireAnim.forEach((sa) => {
        const k = 1 - Math.pow(1 - Math.min(1, Math.max(0, t0 - sa.delay) / 0.34), 3);
        const hScale = Math.max(0.01, k * lifeFade * (1 + fl * 0.04));
        sa.obj.scale.y = hScale;
        sa.obj.scale.x = Math.max(0.01, lifeFade);
      });

      groundShards.forEach((gs) => {
        const k = 1 - Math.pow(1 - Math.min(1, Math.max(0, t0 - gs.delay) / 0.28), 3);
        gs.mesh.scale.set(lifeFade, Math.max(0.01, gs.sy * k * lifeFade), lifeFade);
      });

      coreMesh.rotation.y += dt * (2.2 + fl * 4.5);
      coreMesh.rotation.x += dt * 1.1;
      coreMesh.position.y = 2.75 + Math.sin(t0 * 2.3) * 0.14;
      coreMesh.scale.setScalar(Math.max(0.01, Math.min(1, t0 / 0.35) * lifeFade * (1 + fl * 0.25)));

      floatingShards.forEach((fs, idx) => {
        const ang = fs.baseAng + t0 * (1.2 + idx * 0.15);
        fs.mesh.position.set(Math.cos(ang) * fs.r, fs.y + Math.sin(t0 * 2.5 + idx) * 0.22, Math.sin(ang) * 0.72 - 0.12);
        fs.mesh.rotation.y = ang * 2;
        fs.mesh.rotation.z += dt * 1.8;
        fs.mesh.scale.setScalar(Math.max(0.01, Math.min(1, t0 / 0.4) * lifeFade));
      });

      floorHex.rotation.z += dt * 0.45;
      innerHex.rotation.z -= dt * 0.85;
      const hexOpen = 1 - Math.pow(1 - Math.min(1, t0 / 0.26), 3);
      floorHex.scale.setScalar(Math.max(0.01, hexOpen * lifeFade));
      innerHex.scale.setScalar(Math.max(0.01, hexOpen * lifeFade));

      crystalMat.uniforms.uOpacity.value = Math.min(0.98, (0.86 + fl * 0.12) * lifeFade);
      brightCrystalMat.uniforms.uOpacity.value = Math.min(0.98, (0.9 + fl * 0.1) * lifeFade);
      deepCrystalMat.uniforms.uOpacity.value = Math.min(0.98, (0.88 + fl * 0.12) * lifeFade);
      hexVeilMat.uniforms.uOpacity.value = 0.44 * lifeFade;
      hexVeilMat.uniforms.uHitFlash.value = fl;
      edgeMat.opacity = Math.min(0.85, (0.62 + fl * 0.12) * lifeFade);
      runeMat.opacity = Math.min(0.8, (0.52 + fl * 0.16) * lifeFade);
      gl.material.opacity = Math.min(0.55, (0.32 + fl * 0.2) * lifeFade);

      if (e.broken || t0 >= totalDur) {
        this.world.scene.remove(grp);
        geos.forEach((g2) => g2.dispose());
        mats.forEach((m2) => m2.dispose());
        const idx = this.bar.indexOf(e);
        if (idx >= 0) this.bar.splice(idx, 1);
        return true;
      }
      return false;
    });
  }

  private castCrystalBarrier(): void {
    const c = new THREE.Vector3(this.world.camGroup.position.x, 0, this.world.camGroup.position.z);
    const by = Math.max(0, this.world.camGroup.position.y - 1.6);
    const f = new THREE.Vector3(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    this.spawnCrystalBarrier(1, c.x + f.x * 3.4, by, c.z + f.z * 3.4, this.pyaw);
  }

  private castBlackHole(): void {
    const cid = this.lastCastId;
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const pos = this.aimT(from, 1.8).clone();
    if (pos.y < 1) pos.y = 1.7;
    const bhRig = buildBlackHoleModel({
      accretionTex: getBlackHoleAccretionTex(),
      lensingTex: getBlackHoleLensingHaloTex(),
      flareTex: getAttackFlareTex(),
      radius: 1.0,
    });
    bhRig.group.position.copy(pos);
    this.world.scene.add(bhRig.group);
    this.flashLight(pos, 0x9333ea, 9.5, 0.5, 14);

    let t0 = 0;
    let tick = 0;
    let maxDur = 4.5;
    let scaleMult = 1.0;
    let pullR = 7.0;
    let dmgR = 2.6;
    let tickDmg = 6;
    let dmgKind: HitKind = 'default';
    let dmgColor = '#c084fc';
    let sparkCol = 0xa070ff;
    let bhStatus: StatusEffectKey | null = null;
    let infusedMode: 'fire' | 'water' | 'light' | 'earth' | null = null;
    let pulsarCd = 0.3;
    const hitEffectTargets = new Set<string>();
    const bhInfused = new Set<string>();

    const bhEntry = {
      pos: pos.clone(),
      own: 1,
      radius: 2.2,
      life: 4.0,
      infused: bhInfused,
      onInfuse: (kind: 'fire' | 'water' | 'light' | 'earth', hitPos: THREE.Vector3, infuseCid?: string) => {
        if (bhInfused.has(kind)) return;
        bhInfused.add(kind);
        infusedMode = kind;
        const activeCid = infuseCid || cid;
        bhRig.setTheme(kind);

        if (kind === 'fire') {
          scaleMult = Math.max(scaleMult, 1.36);
          maxDur += 1.25;
          dmgR = 3.6;
          tickDmg = 12;
          dmgKind = 'fire';
          dmgColor = '#fb923c';
          sparkCol = 0xf97316;
          bhStatus = 'burn';
          this.blast(hitPos, 0xf97316, 0.55, 5.4);
          this.burst(0xfef08a, pos, 14, 9.5, 1.0);
          this.projectEnemyPop(0, '#fb923c', 'QUASAR NOVA!', pos.clone().add(new THREE.Vector3(0, 2.0, 0)));
          sound.playSpellClash(1.22, 'magma');
        } else if (kind === 'water') {
          scaleMult = Math.max(scaleMult, 1.28);
          maxDur += 1.25;
          pullR = 9.0;
          dmgR = 3.4;
          tickDmg = 9;
          dmgKind = 'ice';
          dmgColor = '#38bdf8';
          sparkCol = 0x7dd3fc;
          bhStatus = 'chill';
          this.blast(hitPos, 0x38bdf8, 0.52, 5.2);
          this.burst(0xbae6fd, pos, 14, 9, 0.95);
          this.projectEnemyPop(0, '#38bdf8', 'CRYO SINGULARITY!', pos.clone().add(new THREE.Vector3(0, 2.0, 0)));
          sound.playSpellClash(1.18, 'shatter');
          for (const t of this.getActiveTargets()) {
            if (Math.hypot(pos.x - t.pos.x, pos.z - t.pos.z) < 5.0) {
              const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
              this.applyStatusAndReaction(t.id, 'wet', 5.0, popPos, activeCid);
              this.applyStatusAndReaction(t.id, 'chill', 4.5, popPos, activeCid);
            }
          }
        } else if (kind === 'light') {
          scaleMult = Math.max(scaleMult, 1.3);
          maxDur += 1.1;
          dmgR = 3.3;
          tickDmg = 13;
          dmgKind = 'light';
          dmgColor = '#fde047';
          sparkCol = 0xfde047;
          bhStatus = 'shock';
          this.blast(hitPos, 0xfde047, 0.56, 5.5);
          this.burst(0xffffff, pos, 16, 10, 1.0);
          this.projectEnemyPop(0, '#fde047', 'PULSAR OVERLOAD!', pos.clone().add(new THREE.Vector3(0, 2.2, 0)));
          sound.playSpellClash(1.25, 'storm');
        } else {
          scaleMult = Math.max(scaleMult, 1.32);
          maxDur += 1.1;
          pullR = 8.6;
          dmgR = 3.5;
          tickDmg = 13;
          dmgKind = 'rock';
          dmgColor = '#d6c7a9';
          sparkCol = 0xd6c7a9;
          bhStatus = 'brittle';
          this.blast(hitPos, 0xd6c7a9, 0.52, 5.2);
          this.burst(0x78553a, pos, 14, 9, 0.95);
          this.projectEnemyPop(0, '#d6c7a9', 'GRAVITY SHATTER!', pos.clone().add(new THREE.Vector3(0, 2.0, 0)));
          sound.playSpellClash(1.2, 'power');
        }
      },
    };
    this.activeBlackHoles.push(bhEntry);

    this.fx.push((dt) => {
      t0 += dt;
      bhEntry.life = Math.max(0, maxDur - 0.45 - t0);
      const grow = Math.min(1, t0 / 0.35);
      const out = Math.min(1, Math.max(0, (t0 - (maxDur - 0.5)) / 0.5));
      const s = Math.max(0.01, grow * (1 - out) * scaleMult);
      bhRig.animate(dt, t0, s, infusedMode === 'light' ? 1.4 : 1.0);

      if (infusedMode === 'light') {
        pulsarCd -= dt;
        if (pulsarCd <= 0) {
          pulsarCd = 0.48;
          for (const t of this.getActiveTargets()) {
            if (Math.hypot(pos.x - t.pos.x, pos.z - t.pos.z) < 6.5) {
              const tPop = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
              this.spawnLightningArc(() => pos, () => tPop, 0.08, 0.25, 0xfde047, 0xffffff);
              this.hurt(7, 'lightning', '#fde047', cid, false, t.id, tPop, true);
              break;
            }
          }
        }
      }
      for (let i = this.proj.length - 1; i >= 0; i--) {
        const p = this.proj[i];
        if (this.sameSide(p.own, 1)) continue;
        const dx = pos.x - p.m.position.x;
        const dy = pos.y - p.m.position.y;
        const dz = pos.z - p.m.position.z;
        const dd = Math.hypot(dx, dy, dz) || 1;
        if (dd < pullR) {
          p.v.x += (dx / dd) * 32 * dt;
          p.v.y += (dy / dd) * 32 * dt;
          p.v.z += (dz / dd) * 32 * dt;
          if (dd < 0.85) {
            this.detachRibbonTrail(p);
            if (p.stickOnGround || p.disposeVisual) this.disposeSwordVisual(p.m);
            else this.world.scene.remove(p.m);
            this.proj.splice(i, 1);
            this.burst(sparkCol, pos, 3, 3, 0.5);
          }
        }
      }
      if (rnd() < 0.6) {
        const a = rnd() * 6.283;
        const r = 3 + rnd() * 2.5;
        const p0 = new THREE.Vector3(pos.x + Math.cos(a) * r, pos.y + (rnd() - 0.5) * 2, pos.z + Math.sin(a) * r);
        this.spark(sparkCol, p0, pos.clone().sub(p0).multiplyScalar(2.2), 0.9, 0.5);
      }
      if (t0 < maxDur - 0.5) {
        tick -= dt;
        const readyTick = tick <= 0;
        let tickedAny = false;
        for (const t of this.getActiveTargets()) {
          const dd = Math.hypot(pos.x - t.pos.x, pos.z - t.pos.z);
          if (dd < (pullR - 1.5) && Math.abs(pos.y - (t.pos.y + t.height)) < 4.5) {
            this.holdT = Math.max(this.holdT, 0.25);
            if (t.waveEnemy && dd > 0.6) {
              const pull = new THREE.Vector3(pos.x - t.pos.x, 0, pos.z - t.pos.z).normalize().multiplyScalar((infusedMode === 'earth' ? 12 : 7) * dt);
              t.waveEnemy.knockVel.add(pull);
            }
            if (readyTick && dd < dmgR) {
              tickedAny = true;
              const firstHit = !hitEffectTargets.has(t.id);
              if (firstHit) hitEffectTargets.add(t.id);
              const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
              this.hurt(tickDmg, dmgKind, dmgColor, cid, false, t.id, popPos, !firstHit);
              const bhScale = firstHit ? 1 : 0.35;
              if (bhStatus) {
                this.applyStatusAndReaction(t.id, bhStatus, 3.0, popPos, cid, bhScale);
              }
              this.applyStatusAndReaction(t.id, 'weighted', 4.5, popPos, cid, bhScale);
              this.applyStatusAndReaction(t.id, 'magnetized', 4.5, popPos, cid, bhScale);
              if (firstHit) {
                this.burst(sparkCol, popPos, 6, 4.5, 0.75);
              }
            }
          }
        }
        if (readyTick && tickedAny) tick = 0.3;
      }
      if (t0 >= maxDur) {
        const bhIdx = this.activeBlackHoles.indexOf(bhEntry);
        if (bhIdx >= 0) this.activeBlackHoles.splice(bhIdx, 1);
        this.world.scene.remove(bhRig.group);
        bhRig.dispose();
        return true;
      }
      return false;
    });
  }

  private castRadiantBeam(): void {
    const cid = this.lastCastId;
    let t0 = 0;
    let tick = 0;
    const hitEffectTargets = new Set<string>();
    const mb = (w: number, innerCol: number, outerCol: number, op: number, useShader: boolean) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(
        g,
        useShader
          ? createEnergyBeamMaterial(innerCol, outerCol, op)
          : new THREE.MeshBasicMaterial({
              map: getArcaneRibbonTex(),
              color: outerCol,
              transparent: true,
              opacity: op,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
      );
      m.userData.w = w;
      this.world.scene.add(m);
      return m;
    };
    const B = [
      mb(0.14, 0xffffff, 0xfef08a, 0.96, true),
      mb(0.38, 0xfef08a, 0xf59e0b, 0.72, true),
      mb(0.82, 0xfde047, 0xd97706, 0.28, false),
    ];
    const hg = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0xfde047,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.world.scene.add(hg);
    this.flashLight(this.world.tip.getWorldPosition(new THREE.Vector3()), 0xfde047, 11, 0.45, 16);
    this.fx.push((dt) => {
      t0 += dt;
      const from = this.world.tip.getWorldPosition(new THREE.Vector3());
      const dir = this.aimT(from, 1.5).sub(from).normalize();
      const len = dir.y < -0.001 ? Math.min(45, -from.y / dir.y) : 45;
      const fade = Math.min(1, t0 / 0.12) * Math.min(1, Math.max(0, (1.5 - t0) / 0.25));
      const fl = 1 + Math.sin(t0 * 60) * 0.12;
      B.forEach((m) => {
        const w = (m.userData.w as number) * fl * fade + 0.001;
        m.scale.set(w, w, len);
        m.position.copy(from).addScaledVector(dir, len / 2);
        m.lookAt(from.clone().addScaledVector(dir, len));
      });
      hg.position.copy(from);
      hg.scale.setScalar(1.9 * fade + 0.01);
      tick -= dt;
      if (tick <= 0 && fade > 0.5) {
        let hitAny = false;
        for (const t of this.getActiveTargets()) {
          const tCenter = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
          const dv = tCenter.clone().sub(from);
          const al = dv.dot(dir);
          const perp = dv.addScaledVector(dir, -al).length();
          if (al > 0 && al < len + 2 && perp < 1.35) {
            hitAny = true;
            const firstHit = !hitEffectTargets.has(t.id);
            if (firstHit) hitEffectTargets.add(t.id);
            this.hurt(10, 'light', '#fef08a', cid, false, t.id, tCenter, !firstHit);
            if (firstHit) {
              if (this.mode !== 'multiplayer') {
                this.applyStatusAndReaction(t.id, 'blind', 3.0, tCenter, cid);
                this.applyStatusAndReaction(t.id, 'sear', 5.0, tCenter, cid);
              }
              this.burst(0xfff3b0, tCenter, 6, 5, 0.75);
            }
          }
        }
        if (hitAny) tick = 0.15;
      }
      if (rnd() < 0.3) {
        this.spark(0xfff3b0, from.clone().addScaledVector(dir, 2 + rnd() * 10).add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)), new THREE.Vector3(0, 0.5, 0), 0.4, 0.4);
      }
      if (t0 >= 1.5) {
        B.forEach((m) => {
          this.world.scene.remove(m);
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        });
        this.world.scene.remove(hg);
        hg.material.dispose();
        return true;
      }
      return false;
    });
  }

  private castShadowBlink(): void {
    const camGroup = this.world.camGroup;
    const origin = camGroup.position.clone();
    this.blast(new THREE.Vector3(origin.x, origin.y - 0.6, origin.z), 0x8b5cf6, 0.45, 3.6);
    this.burst(0x6d28d9, new THREE.Vector3(origin.x, origin.y - 0.5, origin.z), 12, 6, 0.9);

    const fx = -Math.sin(this.pyaw);
    const fz = -Math.cos(this.pyaw);
    let fw = Math.max(-1, Math.min(1, ((this.keys.w || this.keys.arrowup ? 1 : 0) - (this.keys.s || this.keys.arrowdown ? 1 : 0)) + this.joyY));
    const sd = Math.max(-1, Math.min(1, ((this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)) + this.joyX));
    if (Math.abs(fw) < 0.08 && Math.abs(sd) < 0.08) fw = 1;
    const vx = fx * fw - fz * sd;
    const vz = fz * fw + fx * sd;
    const norm = Math.hypot(vx, vz) || 1;
    const dist = 9.5;

    const minZ = this.mode === 'multiplayer' ? -this.fly.b : -(4.5 + (this.fly.b - 9) * 1.58);
    camGroup.position.x = Math.max(-this.fly.b, Math.min(this.fly.b, camGroup.position.x + (vx / norm) * dist));
    camGroup.position.z = Math.max(minZ, Math.min(this.fly.b, camGroup.position.z + (vz / norm) * dist));
    this.resolveOpenWorldMoveCollision();
    const rr = Math.hypot(camGroup.position.x, camGroup.position.z);
    if (rr > this.fly.b) {
      camGroup.position.x *= this.fly.b / rr;
      camGroup.position.z *= this.fly.b / rr;
    }
    for (const t of this.getActiveTargets()) {
      const edx = camGroup.position.x - t.pos.x;
      const edz = camGroup.position.z - t.pos.z;
      const edd = Math.hypot(edx, edz);
      const minSep = this.mode === 'multiplayer' ? 2.4 : 3.1;
      if (edd < minSep && Math.abs(this.jy - t.pos.y) < 3.2 && edd > 0.001) {
        camGroup.position.x = t.pos.x + (edx / edd) * minSep;
        camGroup.position.z = t.pos.z + (edz / edd) * minSep;
      }
    }
    if (this.jy > 0.05 && this.fly.t <= 0) {
      this.vy = Math.max(this.vy, 3.5);
    }

    this.cb.onScreenFlash('#6d28d9', 0.24);
    this.shake = Math.max(this.shake, 0.1);
    const dest = new THREE.Vector3(camGroup.position.x, camGroup.position.y - 0.5, camGroup.position.z);
    this.blast(dest, 0xc4b5fd, 0.5, 4.2);
    this.burst(0xa78bfa, dest, 14, 7, 1.0);
  }

  private castSolarFlare(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.5).sub(from);
    const pj = this.shoot(0xfbbf24, 0.84, from, d, 21, 36, 1, getMagmaCrackTex(), 'fire');
    pj.m.geometry = this.fireGeo;
    const corona = new THREE.Mesh(this.sphereGeo, createFirePlasmaMaterial(0xfef08a, 0xf59e0b, 0.9));
    corona.scale.setScalar(1.45);
    const ring = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfef08a, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.scale.setScalar(1.3);
    ring.rotation.x = 0.9;
    pj.m.add(corona, ring);
    pj.cols = [0xfde047, 0xf97316, 0xfef08a];
    pj.popColor = '#fbbf24';
    pj.ori = true;
    pj.spin = 0;
    pj.sr = 12;
    pj.statusEffect = 'burn';
    pj.extraStatusEffects = ['sear'];
    pj.disposeVisual = true;
    this.tail(pj.m, this.world.fireTex, 0xfbbf24, 1.05, 3.6);
  }

  private castSunburst(): void {
    const cid = this.lastCastId;
    this.shake = Math.max(this.shake, 0.16);
    this.cb.onScreenFlash('#fde047', 0.2);
    const c = new THREE.Vector3(
      this.world.camGroup.position.x,
      this.world.camGroup.position.y - 0.5,
      this.world.camGroup.position.z
    );
    this.flashLight(c, 0xfde047, 14, 0.45, 18);
    this.blast(new THREE.Vector3(c.x, 0.14, c.z), 0xfbbf24, 0.55, 11, true);
    this.blast(c, 0xfef08a, 0.48, 8.5, false);

    const orb = new THREE.Mesh(
      this.sphereGeo,
      createFirePlasmaMaterial(0xffffff, 0xf59e0b, 0.9)
    );
    orb.position.copy(c);
    const solarRing = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfef08a, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    solarRing.position.copy(c);
    solarRing.rotation.x = Math.PI / 2;
    this.world.scene.add(orb, solarRing);

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      this.spark(
        i % 2 ? 0xfef08a : 0xf59e0b,
        new THREE.Vector3(c.x + Math.cos(a) * 0.8, c.y + (rnd() - 0.5) * 0.8, c.z + Math.sin(a) * 0.8),
        new THREE.Vector3(Math.cos(a) * 15, (rnd() - 0.3) * 4, Math.sin(a) * 15),
        0.55,
        0.6
      );
    }

    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i];
      if (p.slicedDestroyed) continue;
      if (this.sameSide(p.own, 1)) continue;
      if (p.m.position.distanceTo(c) < 8.5) {
        this.burst(0xfde047, p.m.position.clone(), 4, 4, 0.7);
        this.world.scene.remove(p.m);
        this.proj.splice(i, 1);
      }
    }

    for (const t of this.getActiveTargets()) {
      if (Math.hypot(c.x - t.pos.x, c.z - t.pos.z) < 9.5 && Math.abs(c.y - (t.pos.y + t.height)) < 5.5) {
        const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
        this.hurt(26, 'light', '#fde047', cid, false, t.id, popPos);
        this.applyStatusAndReaction(t.id, 'blind', 3.5, popPos, cid);
        this.applyStatusAndReaction(t.id, 'disoriented', 4.0, popPos, cid);
        this.burst(0xfef08a, popPos, 8, 6, 0.8);
      }
    }

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      const k = t0 / 0.45;
      orb.scale.setScalar(0.6 + k * 8.6);
      (orb.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.86 * Math.max(0, 1 - k);
      solarRing.scale.setScalar(0.8 + k * 10.5);
      solarRing.rotation.z += dt * 7;
      (solarRing.material as THREE.MeshBasicMaterial).opacity = 0.82 * Math.max(0, 1 - k);
      if (k >= 1) {
        this.world.scene.remove(orb, solarRing);
        (orb.material as THREE.Material).dispose();
        (solarRing.material as THREE.Material).dispose();
        return true;
      }
      return false;
    });
  }

  private spawnUpdraftColumn(cx: number, cz: number): void {
    const rig = buildSkyLaunchModel({
      streamTex: getSkyLaunchStreamTex(),
      groundTex: getSkyLaunchGroundSealTex(),
      flareTex: getAttackFlareTex(),
      height: 11.6,
      baseRadius: 1.25,
      topRadius: 3.6,
    });
    rig.group.position.set(cx, 0, cz);
    this.world.scene.add(rig.group);

    const skyLight = new THREE.PointLight(0x7dd3fc, 7.2, 18, 1.5);
    skyLight.position.set(0, 2.6, 0);
    rig.group.add(skyLight);

    this.flashLight(new THREE.Vector3(cx, 2.4, cz), 0x7dd3fc, 11, 0.48, 16);
    this.blast(new THREE.Vector3(cx, 0.14, cz), 0x38bdf8, 0.56, 6.8, true);
    this.blast(new THREE.Vector3(cx, 0.22, cz), 0xfde68a, 0.44, 4.8, true);
    this.spawnElementalGroundScar('light', cx, cz, 3.8);

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283;
      const r = 0.85 + rnd() * 1.4;
      this.spark(
        i % 3 === 0 ? 0xfef08a : 0x7dd3fc,
        new THREE.Vector3(cx + Math.cos(a) * r, 0.25 + rnd() * 2.2, cz + Math.sin(a) * r),
        new THREE.Vector3(-Math.sin(a) * 3.4 + Math.cos(a) * 1.2, 11 + rnd() * 7, Math.cos(a) * 3.4 + Math.sin(a) * 1.2),
        0.72,
        0.78
      );
    }

    let t0 = 0;
    const maxLife = 1.65;
    this.fx.push((dt) => {
      t0 += dt;
      const k = t0 / maxLife;
      const growXZ = Math.min(1, t0 / 0.14);
      const growY = Math.min(1.06, t0 / 0.16);
      const fade = Math.max(0, 1 - Math.max(0, (t0 - 0.92) / 0.73));
      rig.group.scale.set(growXZ, growY, growXZ);
      rig.animate(dt, t0, fade, 1.15);
      skyLight.intensity = (6.8 + Math.sin(t0 * 28) * 1.2) * fade;

      if (t0 < 1.15 && rnd() < 0.72) {
        const a = rnd() * 6.283;
        const r = 0.9 + rnd() * 2.0;
        this.spark(
          rnd() < 0.3 ? 0xfef08a : 0xbae6fd,
          new THREE.Vector3(cx + Math.cos(a) * r, 0.3 + rnd() * 4.5, cz + Math.sin(a) * r),
          new THREE.Vector3(-Math.sin(a) * 3.8, 11.5 + rnd() * 4, Math.cos(a) * 3.8),
          0.52,
          0.62
        );
      }
      if (k >= 1) {
        this.world.scene.remove(rig.group);
        rig.dispose();
        skyLight.dispose();
        return true;
      }
      return false;
    });
  }

  private buildTsunamiWaveVisual(): THREE.Group {
    const grp = new THREE.Group();
    const waveMat = createWaterCausticMaterial(0x0369a1, 0xe0f2fe, 0.88);
    const foamMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Main curved barrel wave body
    const curlGeo = new THREE.CylinderGeometry(1.15, 1.45, 3.4, 18, 1, true, -Math.PI * 0.18, Math.PI * 0.72);
    curlGeo.rotateZ(Math.PI / 2);
    const curlMesh = new THREE.Mesh(curlGeo, waveMat);
    curlMesh.position.set(0, 0.35, 0);
    grp.add(curlMesh);

    // Foamy breaking crest lip at top-front of wave
    const crestGeo = new THREE.TorusGeometry(1.12, 0.22, 8, 18, Math.PI * 0.65);
    crestGeo.rotateY(Math.PI / 2);
    const crestMesh = new THREE.Mesh(crestGeo, foamMat);
    crestMesh.position.set(0, 0.45, 0.18);
    grp.add(crestMesh);

    // Rolling front foam wall base
    const baseGeo = new THREE.CylinderGeometry(0.45, 0.65, 3.6, 12);
    baseGeo.rotateZ(Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, foamMat);
    baseMesh.position.set(0, -0.55, 0.72);
    grp.add(baseMesh);

    return grp;
  }

  private spawnTsunamiImpact(cx: number, cz: number, moveDir?: THREE.Vector3, own = 1): void {
    const yaw = moveDir && moveDir.lengthSq() > 0.001 ? Math.atan2(moveDir.x, moveDir.z) : 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);

    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);
    grp.rotation.y = yaw;

    const waterMat = createWaterCausticMaterial(0x0369a1, 0xe0f2fe, 0.86);
    const crestMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const floodMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Sweeping curved tsunami wall surging outward from impact
    const wallGeo = new THREE.CylinderGeometry(2.4, 3.2, 6.2, 22, 2, true, -Math.PI * 0.15, Math.PI * 0.72);
    wallGeo.rotateZ(Math.PI / 2);
    const wallMesh = new THREE.Mesh(wallGeo, waterMat);
    wallMesh.position.set(0, 1.35, 0);

    // Surging barrel foam curl along top lip
    const curlGeo = new THREE.CylinderGeometry(0.65, 0.85, 6.4, 14, 1, true);
    curlGeo.rotateZ(Math.PI / 2);
    const curlMesh = new THREE.Mesh(curlGeo, crestMat);
    curlMesh.position.set(0, 3.2, 1.05);

    // Expanding ground flood ripple sheet
    const floodGeo = new THREE.CircleGeometry(3.8, 32);
    floodGeo.rotateX(-Math.PI / 2);
    const floodMesh = new THREE.Mesh(floodGeo, floodMat);
    floodMesh.position.set(0, 0.08, 0.8);

    grp.add(wallMesh, curlMesh, floodMesh);
    this.world.scene.add(grp);

    this.flashLight(new THREE.Vector3(cx, 1.6, cz), 0x38bdf8, 11, 0.45, 15);
    this.blast(new THREE.Vector3(cx, 0.2, cz), 0x38bdf8, 0.55, 7.5, true);
    this.burst(0xe0f2fe, new THREE.Vector3(cx, 1.6, cz), 18, 9, 1.0);
    this.spawnElementalGroundScar('water', cx, cz, 3.0);
    sound.playHit(28, 'water');

    if (this.mode !== 'multiplayer' && own === 1) {
      for (const t of this.getActiveTargets()) {
        if (Math.hypot(t.pos.x - cx, t.pos.z - cz) < 6.0) {
          const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
          this.applyStatusAndReaction(t.id, 'wet', 8.0, popPos);
          this.applyKnockback(t.id, moveDir || new THREE.Vector3(t.pos.x - cx, 0, t.pos.z - cz), 12);
          this.burst(0x38bdf8, new THREE.Vector3(t.pos.x, 1.5, t.pos.z), 12, 6, 0.8);
        }
      }
    }

    let t = 0;
    const dur = 1.15;
    this.fx.push((dt) => {
      t += dt;
      const k = Math.min(1, t / dur);
      const surge = k * 8.5;
      grp.position.set(cx + fx * surge, 0, cz + fz * surge);
      const swell = Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5);
      const fade = Math.max(0, 1 - Math.max(0, (k - 0.55) / 0.45));
      wallMesh.scale.set(1 + k * 0.75, 0.45 + swell * 0.95, 1 + k * 0.5);
      curlMesh.position.set(0, (0.45 + swell * 0.95) * 2.55, 1.05 + k * 0.6);
      curlMesh.scale.set(1 + k * 0.75, 1, 1);
      floodMesh.scale.set(0.6 + k * 1.4, 1, 0.6 + k * 1.7);
      waterMat.uniforms.uOpacity.value = 0.86 * fade;
      crestMat.opacity = 0.88 * fade;
      floodMat.opacity = 0.56 * fade;

      if (rnd() < 0.55 && fade > 0.2) {
        const spX = grp.position.x + (rnd() - 0.5) * 5.2;
        const spZ = grp.position.z + (rnd() - 0.5) * 3.0;
        this.spark(rnd() < 0.4 ? 0xffffff : 0x38bdf8, new THREE.Vector3(spX, 0.4 + rnd() * 2.8, spZ), new THREE.Vector3(fx * 5, 3 + rnd() * 3, fz * 5), 0.45, 0.6);
      }

      if (k >= 1) {
        this.world.scene.remove(grp);
        wallGeo.dispose();
        waterMat.dispose();
        curlGeo.dispose();
        crestMat.dispose();
        floodGeo.dispose();
        floodMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castSkylaunch(): void {
    const cid = this.lastCastId;
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const tg = this.aimT(from, 0);
    const maxR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS - 2 : 20;
    const cClamped = clampOpenWorldPosition(tg.x, tg.z, maxR);
    const cx = cClamped.x;
    const cz = cClamped.z;
    this.shake = Math.max(this.shake, 0.2);
    this.spawnUpdraftColumn(cx, cz);

    const cam = this.world.camGroup.position;
    const mpBound = this.mode === 'multiplayer' && performance.now() < this.localBoundUntil;
    if (!mpBound && this.fly.t <= 0 && Math.hypot(cam.x - cx, cam.z - cz) < 4.5 && this.jy < 6.5) {
      this.vy = 18.5;
      this.jy = Math.max(this.jy, 0.25);
      this.jc = 1;
      sound.playJump(true);
    }

    for (const t of this.getActiveTargets()) {
      if (Math.hypot(t.pos.x - cx, t.pos.z - cz) < 4.5 && t.pos.y < 7) {
        const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
        this.hurt(32, 'light', '#7dd3fc', cid, false, t.id, popPos);
        if (this.mode !== 'multiplayer') {
          this.applyKnockback(t.id, new THREE.Vector3(t.pos.x - cx, 0, t.pos.z - cz), 7.5);
          this.applyStatusAndReaction(t.id, 'wind_burst', 2.0, popPos, cid);
        }
        this.burst(0x7dd3fc, popPos, 10, 6.5, 0.9);
      }
    }
  }

  private fireSoulDrainBeam(
    idx: number,
    rank: number,
    origin: THREE.Vector3,
    baseDir: THREE.Vector3,
    own: number,
    castId?: string,
    sharedHitTargets?: Set<string>
  ): void {
    const palette = [0x2dd4bf, 0xa855f7, 0x5eead4];
    const orbCol = palette[idx % palette.length];
    const orbSize = 0.08 + (idx % 3) * 0.012;
    const speed = 44;

    const pj = this.shoot(orbCol, orbSize, origin, baseDir, speed, 3, own, null, 'default', castId);
    pj.m.scale.setScalar(orbSize);
    pj.fullScaleImmediate = true;
    pj.home = own === 1;
    pj.remoteHome = own === 0;
    pj.homeRate = own === 1 ? 10 : 3.6;
    pj.heal = own === 1 ? 1 : 0;
    pj.sharedHitTargets = sharedHitTargets;
    pj.popColor = '#2dd4bf';
    pj.statusEffect = 'soulbrand';
    pj.cols = palette;
    pj.ori = true;
    pj.spin = 0;
    pj.sr = 0;

    const core = new THREE.Mesh(
      this.soulBeamCoreGeo,
      createEnergyBeamMaterial(0xffffff, 0x5eead4, 0.96)
    );
    const aura = new THREE.Mesh(
      this.soulBeamAuraGeo,
      createEnergyBeamMaterial(0xe6fffb, orbCol, 0.72)
    );
    const tipFlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: orbCol,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tipFlare.scale.setScalar(2.6);
    pj.m.add(core, aura, tipFlare);
    pj.disposeVisual = true;
    this.flashLight(origin, orbCol, 4.5, 0.16, 9);
    this.blast(origin, orbCol, 0.18, 0.55);
    if (own === 1) {
      sound.playSoulBeamZip(rank);
    } else {
      const { pan, scale } = this.remotePan(origin);
      sound.playSoulBeamZip(rank, pan, scale * 0.8);
    }
  }

  private spawnSoulDrainVolley(
    own: number,
    getOrigin: () => THREE.Vector3,
    getAnchorPos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    getAimDir: (fromPos: THREE.Vector3) => THREE.Vector3,
    castId?: string
  ): void {
    const total = 8;
    const palette = [0x2dd4bf, 0xa855f7, 0x5eead4];
    const fireOrder = [0, 7, 1, 6, 2, 5, 3, 4];
    const startOrigin = getOrigin();

    interface HoverOrb {
      idx: number;
      rank: number;
      mesh: THREE.Mesh;
      halo1: THREE.Sprite;
      halo2: THREE.Sprite;
      startPos: THREE.Vector3;
      lx: number;
      ly: number;
      lz: number;
      fireAt: number;
      fired: boolean;
    }

    const orbs: HoverOrb[] = [];
    for (let i = 0; i < total; i++) {
      const col = palette[i % palette.length];
      const orbSize = 0.08 + (i % 3) * 0.012;
      const mesh = new THREE.Mesh(
        this.sphereGeo,
        createFresnelPlasmaMaterial(col, 0xe6fffb, 0.94, 1.75, true)
      );
      mesh.scale.setScalar(orbSize * 0.42);
      mesh.position.copy(startOrigin);
      const halo1 = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getAttackFlareTex(),
          color: col,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo1.scale.setScalar(4.0);
      const halo2 = this.world.glowSprite(0xe6fffb, 0.55);
      halo2.scale.setScalar(1.9);
      mesh.add(halo1, halo2);
      this.world.scene.add(mesh);

      const s = (i / (total - 1)) * 2 - 1;
      const ang = s * 1.15;
      const rank = fireOrder.indexOf(i);
      orbs.push({
        idx: i,
        rank,
        mesh,
        halo1,
        halo2,
        startPos: startOrigin.clone(),
        lx: Math.sin(ang) * 1.35,
        ly: 1.08 + Math.cos(ang) * 0.46,
        lz: -0.32 - Math.cos(ang) * 0.46,
        fireAt: 0.52 + rank * 0.055,
        fired: false,
      });
    }

    this.flashLight(startOrigin, 0x2dd4bf, 8, 0.35, 12);
    this.burst(0x2dd4bf, startOrigin, 8, 4.5, 0.55);

    const disposeHoverOrb = (o: HoverOrb) => {
      this.world.scene.remove(o.mesh);
      (o.mesh.material as THREE.Material).dispose();
      o.halo1.material.dispose();
      o.halo2.material.dispose();
    };

    let t0 = 0;
    const sharedHits = new Set<string>();
    const slotPos = new THREE.Vector3();
    this.fx.push((dt) => {
      t0 += dt;
      if (this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        orbs.forEach((o) => {
          if (!o.fired) disposeHoverOrb(o);
        });
        return true;
      }

      const anchor = getAnchorPos();
      const yaw = getAnchorYaw();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const riseEase = 1 - Math.pow(1 - Math.min(1, t0 / 0.2), 3);

      let remaining = 0;
      for (const o of orbs) {
        if (o.fired) continue;
        slotPos.set(
          anchor.x + o.lx * cosY + o.lz * sinY,
          anchor.y + o.ly + Math.sin(t0 * 6 + o.idx * 0.85) * 0.06,
          anchor.z - o.lx * sinY + o.lz * cosY
        );
        o.mesh.position.lerpVectors(o.startPos, slotPos, riseEase);
        const orbSize = 0.08 + (o.idx % 3) * 0.012;
        const chargePulse = t0 > o.fireAt - 0.14 ? 1 + Math.sin((t0 - o.fireAt) * 40) * 0.22 : 1;
        o.mesh.scale.setScalar(orbSize * (0.45 + 0.55 * riseEase) * chargePulse);

        if (rnd() < 0.08) {
          this.spark(palette[o.idx % palette.length], o.mesh.position, new THREE.Vector3(0, 0.5, 0), 0.25, 0.22);
        }

        if (t0 >= o.fireAt) {
          o.fired = true;
          const launchPos = o.mesh.position.clone();
          const aimDir = getAimDir(launchPos);
          disposeHoverOrb(o);
          this.fireSoulDrainBeam(o.idx, o.rank, launchPos, aimDir, own, castId, sharedHits);
        } else {
          remaining++;
        }
      }

      return remaining === 0;
    });
  }

  private castSoulDrain(): void {
    const cid = this.lastCastId;
    this.spawnSoulDrainVolley(
      1,
      () => this.world.tip.getWorldPosition(new THREE.Vector3()),
      () => this.world.camGroup.position,
      () => this.pyaw,
      (fromPos) => {
        const best = this.getPrimaryTarget(fromPos, this.ad);
        const aimPos = best ? new THREE.Vector3(best.pos.x, best.pos.y + best.height, best.pos.z) : this.aimT(fromPos, 1.5);
        const d = aimPos.sub(fromPos);
        return d.lengthSq() > 0.0001 ? d.normalize() : this.ad.clone();
      },
      cid
    );
  }

  private buildSwordMesh(bladeCol: number, withStreak: boolean): THREE.Mesh {
    const root = new THREE.Mesh(this.emptySwordRootGeo, new THREE.MeshBasicMaterial({ visible: false }));
    const model = buildRunicSwordModel({ bladeHex: bladeCol, withEnergyBlade: withStreak });
    model.rotation.x = Math.PI / 2;
    root.add(model);

    if (withStreak) {
      const streak = new THREE.Mesh(
        this.swordStreakGeo,
        new THREE.MeshBasicMaterial({
          map: getArcaneRibbonTex(),
          color: 0xfef08a,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      root.add(streak);
    }
    return root;
  }

  private disposeSwordVisual(root: THREE.Object3D): void {
    this.world.scene.remove(root);
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !this.sharedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
      }
      if (mesh.isMesh || (obj as THREE.Sprite).isSprite) {
        const m = mesh.material;
        if (m) (Array.isArray(m) ? m : [m]).forEach((mat) => mat.dispose());
      }
    });
  }

  private spawnStuckSword(pos: THREE.Vector3, dir: THREE.Vector3, bladeCol: number, onGround = false, scale = 1): void {
    const sw = this.buildSwordMesh(bladeCol, false);
    const d = dir.clone();
    if (d.lengthSq() < 0.001) d.set(0, -1, 0);
    else d.normalize();

    const embedPos = pos.clone().addScaledVector(d, -0.72 * scale);
    embedPos.y = onGround ? Math.max(0.24 * scale, -d.y * 0.85 * scale) : Math.max(0.24 * scale, embedPos.y);
    sw.scale.setScalar(scale);
    sw.position.copy(embedPos);
    sw.lookAt(embedPos.clone().add(d));
    this.world.scene.add(sw);
    if (onGround) {
      this.blast(new THREE.Vector3(pos.x, 0.1, pos.z), 0xfbbf24, 0.32 * Math.min(2.2, scale), 1.5 * Math.min(2.4, scale), true);
    }

    if (this.stuckSwords.length >= 90) {
      const oldest = this.stuckSwords.shift();
      if (oldest) this.disposeSwordVisual(oldest.root);
    }
    this.stuckSwords.push({
      root: sw,
      baseScale: scale,
      age: 0,
      maxAge: 60.0,
    });
  }

  private spawnGateOfBladesVolley(
    own: number,
    getAnchorPos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    getAimPoint: (fromPos: THREE.Vector3) => THREE.Vector3,
    castId = '',
    onExpire?: () => void
  ): { castId: string; triggerFire: (aimOverride?: THREE.Vector3) => void; cancel: () => void } {
    const total = 9;
    const fireOrder = [0, 8, 1, 7, 2, 6, 3, 5, 4];
    const bladeColors = [0xfef08a, 0xfde047, 0xfffbeb];
    const outerRingTex = outerTex(23);
    const sigilRingTex = mcTex('Gate of blades');
    const gateHitEffectTargets = new Set<string>();

    interface BladePortal {
      idx: number;
      rank: number;
      group: THREE.Group;
      ring1: THREE.Mesh;
      ring2: THREE.Mesh;
      glow: THREE.Sprite;
      sword: THREE.Mesh;
      lx: number;
      ly: number;
      lz: number;
      openAt: number;
      fireAt: number;
      fired: boolean;
      done: boolean;
    }

    const portals: BladePortal[] = [];
    for (let i = 0; i < total; i++) {
      const isUpper = i % 2 === 1;
      let lx = 0;
      let ly = 0;
      let lz = 0;
      if (!isUpper) {
        const tierIdx = i / 2;
        const s = (tierIdx / 4) * 2 - 1;
        const ang = s * 1.15;
        lx = Math.sin(ang) * 4.3;
        ly = 1.05 + Math.cos(ang) * 0.78;
        lz = -0.35 - Math.cos(ang) * 0.45;
      } else {
        const tierIdx = (i - 1) / 2;
        const s = (tierIdx / 3) * 2 - 1;
        const ang = s * 1.08;
        lx = Math.sin(ang) * 3.2;
        ly = 2.55 + Math.cos(ang) * 0.65;
        lz = -0.60 - Math.cos(ang) * 0.40;
      }

      const group = new THREE.Group();
      const ring1 = new THREE.Mesh(
        this.portalPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: outerRingTex,
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const ring2 = new THREE.Mesh(
        this.portalPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: sigilRingTex,
          color: 0xfef08a,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      ring2.position.z = 0.02;
      const glow = this.world.glowSprite(0xfbbf24, 0.72);
      glow.scale.setScalar(1.65);

      const sword = this.buildSwordMesh(bladeColors[i % bladeColors.length], false);
      sword.position.set(0, 0, -0.75);
      group.add(ring1, ring2, glow, sword);
      this.world.scene.add(group);

      const rank = fireOrder.indexOf(i);
      portals.push({
        idx: i,
        rank,
        group,
        ring1,
        ring2,
        glow,
        sword,
        lx,
        ly,
        lz,
        openAt: i * 0.03,
        fireAt: rank * 0.065,
        fired: false,
        done: false,
      });
    }

    const disposePortal = (p: BladePortal) => {
      if (p.done) return;
      p.done = true;
      this.disposeSwordVisual(p.group);
    };

    let phase: 'summoned' | 'firing' | 'cancelled' = 'summoned';
    let t0 = 0;
    let fireT = 0;
    let cancelT = 0;
    let aimOverridePt: THREE.Vector3 | null = null;
    const MAX_SUMMON_WAIT = 16;

    const triggerFire = (overrideAim?: THREE.Vector3) => {
      if (phase !== 'summoned') return;
      phase = 'firing';
      fireT = 0;
      aimOverridePt = overrideAim ? overrideAim.clone() : null;
    };

    const cancel = () => {
      phase = 'cancelled';
      portals.forEach((p) => disposePortal(p));
    };

    this.fx.push((dt) => {
      t0 += dt;
      if (this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        cancel();
        return true;
      }
      if (phase === 'cancelled' && cancelT === 0 && portals.every((p) => p.done)) {
        return true;
      }

      if (phase === 'summoned' && t0 >= MAX_SUMMON_WAIT) {
        phase = 'cancelled';
        cancelT = 0;
        if (onExpire) onExpire();
      }

      if (phase === 'firing') {
        fireT += dt;
      } else if (phase === 'cancelled') {
        cancelT += dt;
      }

      const anchor = getAnchorPos();
      const yaw = getAnchorYaw();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      let activeCount = 0;
      for (const p of portals) {
        if (p.done) continue;
        const localT = t0 - p.openAt;
        if (localT < 0) {
          p.group.visible = false;
          activeCount++;
          continue;
        }
        p.group.visible = true;

        p.group.position.set(
          anchor.x + p.lx * cosY + p.lz * sinY,
          anchor.y + p.ly + Math.sin(t0 * 3.5 + p.idx) * 0.05,
          anchor.z - p.lx * sinY + p.lz * cosY
        );

        const aimPt = aimOverridePt ? aimOverridePt : getAimPoint(p.group.position);
        p.group.lookAt(aimPt);
        p.ring1.rotation.z += dt * 2.1;
        p.ring2.rotation.z -= dt * 2.7;

        const openK = Math.min(1, localT / 0.24);
        const openEase = 1 - Math.pow(1 - openK, 3);
        const fadeOut =
          phase === 'cancelled'
            ? Math.max(0, 1 - cancelT / 0.25)
            : p.fired
              ? Math.max(0, 1 - (fireT - p.fireAt) / 0.24)
              : 1;
        const circleScale = (1.18 + (p.idx === 4 ? 0.18 : 0)) * openEase * (0.4 + 0.6 * fadeOut);
        p.ring1.scale.setScalar(circleScale);
        p.ring2.scale.setScalar(circleScale * 0.88);
        p.glow.scale.setScalar(1.55 * openEase * fadeOut + 0.01);
        (p.ring1.material as THREE.MeshBasicMaterial).opacity = 0.88 * openEase * fadeOut;
        (p.ring2.material as THREE.MeshBasicMaterial).opacity = 0.92 * openEase * fadeOut;

        if (phase === 'summoned') {
          const emergeK = Math.min(1, localT / 0.36);
          p.sword.position.z = -0.8 + emergeK * 1.1 + (emergeK >= 1 ? Math.sin(t0 * 4.2 + p.idx) * 0.04 : 0);
          activeCount++;
        } else if (phase === 'firing' && !p.fired) {
          p.sword.position.z = 0.3;
          if (fireT >= p.fireAt) {
            p.fired = true;
            p.sword.visible = false;

            const launchDir = aimPt.clone().sub(p.group.position);
            if (launchDir.lengthSq() < 0.0001) launchDir.copy(this.ad);
            else launchDir.normalize();

            const launchPos = p.group.position.clone().addScaledVector(launchDir, 0.35);
            const col = bladeColors[p.idx % bladeColors.length];
            const swordMesh = this.buildSwordMesh(col, true);
            const pj = this.shoot(col, 1, launchPos, launchDir, 54, 8, own, null, 'light', castId);
            this.disposeSwordVisual(pj.m);
            pj.m = swordMesh;
            pj.m.position.copy(launchPos);
            pj.m.lookAt(launchPos.clone().add(launchDir));
            this.world.scene.add(pj.m);

            pj.fullScaleImmediate = true;
            pj.stickOnGround = true;
            pj.sharedHitTargets = gateHitEffectTargets;
            pj.statusEffect = 'marked';
            pj.extraStatusEffects = ['staggered'];
            pj.popColor = '#fde047';
            pj.cols = [0xfef08a, 0xfbbf24, 0xf59e0b];
            pj.ori = true;
            pj.spin = 0;
            pj.sr = 0;
            this.addSpeedLineTrail(pj.m, col, 2.6, 0.28);

            this.flashLight(launchPos, 0xfef08a, 5.5, 0.18, 10);
            this.blast(launchPos, 0xfef08a, 0.2, 1.05);
            if (own === 1) {
              sound.playSwordThrow(p.rank);
            } else {
              const { pan, scale } = this.remotePan(launchPos);
              sound.playSwordThrow(p.rank, pan, scale * 0.85);
            }
          }
          activeCount++;
        } else if (fadeOut <= 0.01) {
          disposePortal(p);
        } else {
          activeCount++;
        }
      }

      return activeCount === 0;
    });

    return { castId, triggerFire, cancel };
  }

  private fireGateOfBlades(): void {
    if (!this.localGate) return;
    if (this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended')) return;
    const gate = this.localGate;
    this.localGate = null;
    this.lastCastId = gate.castId;
    const ultBase = this.mode === 'practice' ? 2000 : 8000;
    const ultMult = this.mode === 'multiplayer' ? 1 : this.masteryBonuses.ultCooldownMult;
    this.ultCdUntil = performance.now() + Math.round(ultBase * ultMult);
    this.recoil = 1.25;
    this.castThrust = 1.25;
    this.spawnWandCastEffect('Gate of blades', 4);
    this.shake = Math.max(this.shake, 0.32);
    this.castFovKick = Math.max(this.castFovKick, 4.4);
    this.cb.onScreenFlash('#fef08a', 0.16);
    this.say('Gate of blades — FIRE!');

    if (this.mode === 'multiplayer') {
      const origin = this.world.tip.getWorldPosition(new THREE.Vector3());
      const target = this.aimT(origin, 1.5);
      const dir = target.clone().sub(origin);
      if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
      else dir.normalize();
      this.sendWs({
        type: 'gate_fire',
        castId: gate.castId,
        origin: { x: origin.x, y: origin.y, z: origin.z },
        dir: { x: dir.x, y: dir.y, z: dir.z },
        target: { x: target.x, y: target.y, z: target.z },
      });
    }

    gate.triggerFire();
    this.scheduleEchoFollowUp('Gate of blades');
    this.emitHud();
  }

  private castGateOfBlades(): void {
    const cid = this.lastCastId;
    if (this.localGate) {
      this.localGate.cancel();
      this.localGate = null;
    }
    this.shake = Math.max(this.shake, 0.12);
    this.cb.onScreenFlash('#fbbf24', 0.14);
    const gate = this.spawnGateOfBladesVolley(
      1,
      () => this.world.camGroup.position,
      () => this.pyaw,
      (fromPos) => this.aimT(fromPos, 1.5),
      cid,
      () => {
        if (this.localGate === gate) {
          this.localGate = null;
          this.say('Gate of blades faded');
          this.emitHud();
        }
      }
    );
    this.localGate = gate;
    this.emitHud();
  }

  private spawnShadowClones(
    own: number,
    getBasePos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    remoteId?: string
  ): void {
    const offsets = [-2.25, 2.25];
    const duration = 5.0 + (own === 1 && this.mode !== 'multiplayer' ? this.masteryBonuses.echoCloneDurationBonusSec : 0);
    const spawnDuration = 0.12;

    interface CloneEntry {
      group: THREE.Group;
      lx: number;
      lz: number;
    }

    const clones: CloneEntry[] = [];
    const base0 = getBasePos();
    const yaw0 = getAnchorYaw();
    const cos0 = Math.cos(yaw0);
    const sin0 = Math.sin(yaw0);
    const rpSource = remoteId ? this.remotePlayers.get(remoteId) : undefined;
    const rRig = rpSource?.rig ?? this.world.remoteRigs[0];

    const buildIdenticalClone = (): THREE.Group => {
      const group = new THREE.Group();
      if (own === 1) {
        const body = this.world.mdl.clone(true);
        body.position.set(0, 0, 0);
        body.rotation.set(0, 0, 0);
        body.scale.set(1, 1, 1);

        const prevChgVisible = this.chgG.visible;
        this.chgG.visible = false;
        const staff = this.world.wand.clone(true);
        this.chgG.visible = prevChgVisible;
        staff.position.set(0.32, 1.3, -0.6);
        staff.rotation.set(-0.1, 0, 0);
        staff.scale.set(1, 1, 1);

        group.add(body, staff);
      } else {
        const prevRChargeVisible = rRig.charge.visible;
        rRig.charge.visible = false;
        const body = rRig.mdl.clone(true);
        rRig.charge.visible = prevRChargeVisible;
        body.position.set(0, 0, 0);
        body.rotation.set(0, 0, 0);
        body.scale.set(1, 1, 1);

        group.add(body);
      }
      return group;
    };

    for (let i = 0; i < offsets.length; i++) {
      const lx = offsets[i];
      const lz = -0.35;
      const group = buildIdenticalClone();
      const sx = base0.x + lx * cos0 + lz * sin0;
      const sz = base0.z - lx * sin0 + lz * cos0;
      group.position.set(sx, base0.y, sz);
      group.rotation.y = yaw0;
      group.scale.setScalar(0.05);
      this.world.scene.add(group);
      this.blast(new THREE.Vector3(sx, base0.y + 0.9, sz), 0x94a3b8, 0.35, 2.0, true);
      this.burst(0xa855f7, new THREE.Vector3(sx, base0.y + 1.0, sz), 6, 4.0, 0.65);

      clones.push({ group, lx, lz });
    }

    const removeClones = () => {
      clones.forEach((c) => {
        this.world.scene.remove(c.group);
      });
    };

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      if (this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        removeClones();
        return true;
      }

      const base = getBasePos();
      const yaw = getAnchorYaw();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const spawnEase = 1 - Math.pow(1 - Math.min(1, t0 / spawnDuration), 3);
      const rpNow = remoteId ? this.remotePlayers.get(remoteId) : rpSource;
      const walkBob =
        own === 1
          ? Math.abs(Math.sin(this.wp)) * 0.08 * this.wa
          : Math.abs(Math.sin(rpNow?.walkPhase ?? this.remoteState.walkPhase)) * 0.06 * (rpNow?.walkAmp ?? this.remoteState.walkAmp);

      clones.forEach((c) => {
        const px = base.x + c.lx * cosY + c.lz * sinY;
        const pz = base.z - c.lx * sinY + c.lz * cosY;
        c.group.position.set(px, base.y + walkBob, pz);
        c.group.rotation.y = yaw;
        c.group.scale.setScalar(Math.max(0.05, spawnEase));
      });

      if (t0 >= duration) {
        clones.forEach((c) => {
          this.blast(new THREE.Vector3(c.group.position.x, c.group.position.y + 0.9, c.group.position.z), 0x94a3b8, 0.3, 1.8, true);
          this.burst(0x7c3aed, new THREE.Vector3(c.group.position.x, c.group.position.y + 1.0, c.group.position.z), 6, 4.0, 0.65);
        });
        removeClones();
        return true;
      }
      return false;
    });
  }

  private castShadowClone(): void {
    this.spawnShadowClones(
      1,
      () => new THREE.Vector3(this.world.camGroup.position.x, this.jy, this.world.camGroup.position.z),
      () => this.pyaw
    );
  }

  private spawnEchoSilhouette(
    own: number,
    castId: string,
    getBasePos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    duration = 9.5,
    remoteId?: string
  ): { castId: string; until: number; pulseFlash: number; cancel: () => void } {
    const grp = new THREE.Group();
    const ghostMats: THREE.Material[] = [];
    const ghostGeos: THREE.BufferGeometry[] = [];
    const rpSource = remoteId ? this.remotePlayers.get(remoteId) : undefined;
    const rRig = rpSource?.rig ?? this.world.remoteRigs[0];

    const bodyClone = own === 1 ? this.world.mdl.clone(true) : rRig.mdl.clone(true);
    bodyClone.position.set(0, 0, 0);
    bodyClone.rotation.set(0, 0, 0);
    bodyClone.scale.set(0.92, 0.92, 0.92);

    const ghostBodyMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ghostTrimMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    ghostMats.push(ghostBodyMat, ghostTrimMat);

    bodyClone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.material = ghostBodyMat;
      }
    });
    grp.add(bodyClone);

    if (own === 1) {
      const prevChgVisible = this.chgG.visible;
      this.chgG.visible = false;
      const staff = this.world.wand.clone(true);
      this.chgG.visible = prevChgVisible;
      staff.position.set(0.32, 1.3, -0.6);
      staff.rotation.set(-0.1, 0, 0);
      staff.scale.set(0.92, 0.92, 0.92);
      staff.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = ghostTrimMat;
        }
      });
      grp.add(staff);
    }

    const haloGeo = new THREE.TorusGeometry(0.65, 0.045, 8, 28);
    const haloRing = new THREE.Mesh(haloGeo, ghostTrimMat);
    haloRing.position.set(0, 1.95, 0.15);
    haloRing.rotation.x = Math.PI * 0.42;
    const runeGeo = new THREE.RingGeometry(0.7, 1.15, 24);
    const runeMat = new THREE.MeshBasicMaterial({
      map: mcTex('Echo casting'),
      color: 0xc084fc,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const runeDisk = new THREE.Mesh(runeGeo, runeMat);
    runeDisk.rotation.x = -Math.PI / 2;
    runeDisk.position.y = 0.08;
    ghostGeos.push(haloGeo, runeGeo);
    ghostMats.push(runeMat);
    grp.add(haloRing, runeDisk);

    const lx = 1.65;
    const lz = 0.75;
    const b0 = getBasePos();
    const y0 = getAnchorYaw();
    grp.position.set(b0.x + lx * Math.cos(y0) + lz * Math.sin(y0), b0.y + 0.25, b0.z - lx * Math.sin(y0) + lz * Math.cos(y0));
    grp.rotation.y = y0;
    this.world.scene.add(grp);
    this.blast(grp.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xc084fc, 0.42, 2.8);
    this.burst(0xfde047, grp.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 10, 5.5, 0.75);

    const handle = {
      castId,
      until: performance.now() + duration * 1000,
      pulseFlash: 0,
      cancel: () => {
        cancelled = true;
      },
    };
    let cancelled = false;
    let t0 = 0;

    this.fx.push((dt) => {
      t0 += dt;
      if (cancelled || this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        this.world.scene.remove(grp);
        ghostGeos.forEach((g) => g.dispose());
        ghostMats.forEach((m) => m.dispose());
        return true;
      }

      const base = getBasePos();
      const yaw = getAnchorYaw();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const bob = Math.sin(t0 * 3.8) * 0.14;
      grp.position.set(base.x + lx * cosY + lz * sinY, base.y + 0.26 + bob, base.z - lx * sinY + lz * cosY);
      grp.rotation.y = yaw;

      handle.pulseFlash = Math.max(0, handle.pulseFlash - dt * 3.2);
      const fade = Math.min(1, Math.max(0, (duration - t0) / 0.45));
      const popScale = (0.94 + handle.pulseFlash * 0.22) * Math.min(1, t0 / 0.18);
      grp.scale.setScalar(Math.max(0.05, popScale));

      haloRing.rotation.z += dt * 3.2;
      runeDisk.rotation.z -= dt * 2.1;
      ghostBodyMat.opacity = (0.38 + handle.pulseFlash * 0.35 + Math.sin(t0 * 6) * 0.05) * fade;
      ghostTrimMat.opacity = (0.52 + handle.pulseFlash * 0.38) * fade;
      runeMat.opacity = (0.68 + handle.pulseFlash * 0.25) * fade;

      if (rnd() < 0.24) {
        this.spark(
          rnd() < 0.5 ? 0xc084fc : 0xfde047,
          grp.position.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.8, 0.5 + rnd() * 1.3, (rnd() - 0.5) * 0.8)),
          new THREE.Vector3(0, 1.4, 0),
          0.35,
          0.36
        );
      }

      if (t0 >= duration) {
        this.blast(grp.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xc084fc, 0.34, 2.2);
        this.world.scene.remove(grp);
        ghostGeos.forEach((g) => g.dispose());
        ghostMats.forEach((m) => m.dispose());
        if (own === 1 && this.localEcho === handle) {
          this.localEcho = null;
        } else if (remoteId && this.remoteEchoes.get(remoteId) === handle) {
          this.remoteEchoes.delete(remoteId);
        }
        return true;
      }
      return false;
    });

    return handle;
  }

  private castEchoCasting(): void {
    const cid = this.lastCastId;
    if (this.localEcho) {
      this.localEcho.cancel();
      this.localEcho = null;
    }
    const echoDur = 9.5 + (this.mode === 'multiplayer' ? 0 : this.masteryBonuses.echoCloneDurationBonusSec);
    this.localEcho = this.spawnEchoSilhouette(
      1,
      cid,
      () => new THREE.Vector3(this.world.camGroup.position.x, this.jy, this.world.camGroup.position.z),
      () => this.pyaw,
      echoDur
    );
    this.say('Echo casting active! Spells echo after 0.3s!', 1800);
    this.cb.onScreenFlash('#c084fc', 0.16);
  }

  private scheduleEchoFollowUp(spellName: string, remoteCasterId?: string, remoteTarget?: THREE.Vector3): void {
    if (this.echoCastDepth > 0 || spellName === 'Echo casting') return;

    if (!remoteCasterId) {
      const echo = this.localEcho;
      if (!echo || performance.now() >= echo.until) return;
      let timer = 0;
      const echoCid = echo.castId;
      this.fx.push((dt) => {
        timer += dt;
        if (this.destroyed || (!this.run && this.mode !== 'multiplayer')) return true;
        if (timer < 0.32) return false;
        if (performance.now() >= echo.until) return true;
        echo.pulseFlash = 1.0;
        const base = this.world.camGroup.position;
        const yaw = this.pyaw;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const origin = new THREE.Vector3(
          base.x + 1.65 * cosY + 0.75 * sinY,
          this.jy + 1.65,
          base.z - 1.65 * sinY + 0.75 * cosY
        );
        const target = this.aimT(origin, 1.5);
        this.echoCastDepth++;
        try {
          this.executeEchoSpell(1, spellName, origin, target, echoCid);
        } finally {
          this.echoCastDepth--;
        }
        return true;
      });
      return;
    }

    const rEcho = this.remoteEchoes.get(remoteCasterId);
    if (!rEcho || performance.now() >= rEcho.until) return;
    const rp = this.remotePlayers.get(remoteCasterId);
    const castOwn = rp && rp.team === this.myTeam ? 2 : 0;
    const rRig = rp?.rig ?? this.world.remoteRigs[0];
    let timer = 0;
    this.fx.push((dt) => {
      timer += dt;
      if (this.destroyed || this.mode !== 'multiplayer') return true;
      if (timer < 0.32) return false;
      if (performance.now() >= rEcho.until) return true;
      rEcho.pulseFlash = 1.0;
      const base = rRig.root.position;
      const yaw = rRig.root.rotation.y;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const origin = new THREE.Vector3(
        base.x + 1.65 * cosY + 0.75 * sinY,
        base.y + 1.65,
        base.z - 1.65 * sinY + 0.75 * cosY
      );
      const pitch = rp?.pitch ?? 0;
      const cp = Math.cos(pitch);
      const fallbackTarget = new THREE.Vector3(
        origin.x - Math.sin(yaw) * cp * 20,
        origin.y + Math.sin(pitch) * 20,
        origin.z - Math.cos(yaw) * cp * 20
      );
      this.echoCastDepth++;
      try {
        this.executeEchoSpell(castOwn, spellName, origin, remoteTarget ? remoteTarget.clone() : fallbackTarget, rEcho.castId);
      } finally {
        this.echoCastDepth--;
      }
      return true;
    });
  }

  private executeEchoSpell(own: number, spellName: string, origin: THREE.Vector3, target: THREE.Vector3, castId: string): void {
    const dir = target.clone().sub(origin);
    if (dir.lengthSq() < 0.0001) dir.set(0, 0, -1);
    else dir.normalize();

    this.blast(origin, 0xc084fc, 0.34, 2.3);
    this.burst(0xfde047, origin, 6, 5, 0.6);
    sound.playRemoteAttack('Echo casting', 0, 0.55);

    const spawnEchoBolt = (
      boltDir: THREE.Vector3,
      col: number,
      size: number,
      speed: number,
      dmg: number,
      hitKind: HitKind = 'default',
      homing = true
    ) => {
      const pj = this.shoot(col, size, origin, boltDir, speed, dmg, own, null, hitKind, castId);
      pj.isEcho = true;
      pj.home = homing && own === 1;
      pj.homeRate = 4.6;
      pj.cols = [0xc084fc, 0xfde047, 0xffffff];
      pj.popColor = '#e9d5ff';
      pj.ori = true;
      pj.sr = 10;
      if (pj.ribbon) {
        pj.ribbon.mat.color.setHex(0xc084fc);
      }
      return pj;
    };

    const up = new THREE.Vector3(0, 1, 0);
    if (spellName === 'Ice spike' || spellName === 'Gate of blades' || spellName === 'Judgment of the Thousand Swords') {
      [-0.1, 0, 0.1].forEach((a, idx) => {
        const d = dir.clone().applyAxisAngle(up, a);
        const pj = spawnEchoBolt(d, idx === 1 ? 0xfde047 : 0xc084fc, 0.42, 40, 8, 'light', false);
        pj.sliceThrough = spellName !== 'Ice spike';
      });
    } else if (spellName === 'Fireball' || spellName === 'Solar flare' || spellName === 'Supernova' || spellName === 'Meteor shower') {
      spawnEchoBolt(dir, 0xe879f9, 0.54, 26, 14, 'fire', true);
      spawnEchoBolt(dir.clone().applyAxisAngle(up, 0.08), 0xfde047, 0.34, 29, 8, 'fire', true);
    } else if (spellName === 'Cleave' || spellName === 'Void gale') {
      const slash = spawnEchoBolt(dir, 0xc084fc, 0.72, 44, 14, 'default', false);
      slash.sliceThrough = true;
      slash.hitRadius = 1.6;
      slash.life = 1.4;
    } else if (spellName === 'Water orb' || spellName === 'Tsunami wave' || spellName === 'Mud attack') {
      spawnEchoBolt(dir, 0x38bdf8, 0.56, 25, 13, 'water', true);
    } else if (spellName === 'Rock drill' || spellName === 'Stone shot') {
      spawnEchoBolt(dir, 0xd8b4fe, 0.58, 32, 16, 'rock', false);
    } else {
      [-0.08, 0.08].forEach((a, idx) => {
        spawnEchoBolt(dir.clone().applyAxisAngle(up, a), idx === 0 ? 0xc084fc : 0xfde047, 0.42, 30, 10, 'default', true);
      });
    }
  }

  private spawnMeteorShowerVolley(own: number, target: THREE.Vector3, castId = ''): void {
    const baseAngle = rnd() * Math.PI * 2;
    const slantSweep = 0.58;
    const meteorDefs = Array.from({ length: 5 }, (_, i) => {
      const ang = baseAngle + (i * Math.PI * 2) / 5 + (rnd() - 0.5) * 0.14;
      const landR = i === 0 ? 0.45 : 3.7 + (i % 2) * 1.25;
      const landPos = new THREE.Vector3(
        target.x + Math.cos(ang) * landR,
        0.2,
        target.z + Math.sin(ang) * landR
      );
      const skyR = 8.5 + (i % 2) * 2.0;
      const skyY = 15.5 + (i % 3) * 2.4;
      const startPos = new THREE.Vector3(
        landPos.x + Math.cos(ang + slantSweep) * skyR,
        skyY,
        landPos.z + Math.sin(ang + slantSweep) * skyR
      );
      return {
        delay: i * 0.15,
        startPos,
        dir: landPos.clone().sub(startPos).normalize(),
      };
    });

    this.blast(new THREE.Vector3(target.x, 0.12, target.z), 0xea580c, 0.55, 5.4, true);

    let elapsed = 0;
    let nextIdx = 0;
    const volleyHits = new Set<string>();
    const spawnOne = (def: (typeof meteorDefs)[number]) => {
      const pj = this.shoot(0xea580c, 2.2, def.startPos, def.dir, 25, 25, own, getMagmaCrackTex(), 'fire', castId);
      pj.m.geometry = this.stoneGeo;
      (pj.m.material as THREE.Material).dispose();
      pj.m.material = new THREE.MeshStandardMaterial({
        map: getMagmaCrackTex(),
        color: 0x3b180e,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        roughness: 0.78,
        flatShading: true,
      });
      pj.fullScaleImmediate = true;
      pj.m.scale.setScalar(2.2);
      pj.cols = [0xea580c, 0xfde047, 0xff3300];
      pj.ori = true;
      pj.spin = 15;
      pj.hitRadius = 2.35;
      pj.statusEffect = 'burn';
      pj.isMeteor = true;
      pj.sharedHitTargets = volleyHits;
      // Glowing plasma flame shell clinging to the cracked magma meteor
      const flameShell = new THREE.Mesh(
        this.fireGeo,
        createFirePlasmaMaterial(0xfef08a, 0xff4500, 0.9)
      );
      flameShell.scale.setScalar(0.62);
      const heatRing = new THREE.Mesh(
        this.shockTorusGeo,
        new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xff6600, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      heatRing.scale.setScalar(0.85);
      pj.m.add(flameShell, heatRing);
      pj.disposeVisual = true;
      this.tail(pj.m, this.world.fireTex, 0xff6600, 1.55, 4.6);
    };

    spawnOne(meteorDefs[nextIdx++]);
    this.fx.push((dt) => {
      elapsed += dt;
      while (nextIdx < meteorDefs.length && elapsed >= meteorDefs[nextIdx].delay) {
        spawnOne(meteorDefs[nextIdx++]);
      }
      return nextIdx >= meteorDefs.length;
    });
  }

  private castMeteorShower(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    this.spawnMeteorShowerVolley(1, target, this.lastCastId);
    sound.playEnemyShoot();
  }

  private spawnMeteorImpact(
    cx: number,
    cz: number,
    cy: number,
    own = 1,
    directHit = false,
    castId = '',
    sharedHitTargets?: Set<string>
  ): void {
    const impactKey = '__meteor_impact_fx';
    const firstImpact = !sharedHitTargets || !sharedHitTargets.has(impactKey);
    if (firstImpact) {
      sharedHitTargets?.add(impactKey);
      const hitPos = new THREE.Vector3(cx, Math.max(0.1, cy), cz);
      this.flashLight(hitPos, 0xf97316, 11, 0.38, 16);
      this.blast(hitPos, 0xea580c, 0.6, 6.8, true);
      this.burst(0xfde047, hitPos, 24, 10.5, 1.15);
      this.blast(new THREE.Vector3(cx, 0.1, cz), 0xff4400, 0.52, 5.4, true);
      this.spawnElementalGroundScar('fire', cx, cz, 2.7);
      sound.playHit(30, 'fire');
    }

    if (own === 1) {
      for (const t of this.getActiveTargets()) {
        const dist = Math.hypot(t.pos.x - cx, t.pos.z - cz);
        const popPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
        const firstTargetHit = !sharedHitTargets || !sharedHitTargets.has(t.id);
        if (dist < 4.5 && !directHit) {
          if (firstTargetHit) sharedHitTargets?.add(t.id);
          this.hurt(18, 'fire', '#fb923c', castId, false, t.id, popPos, !firstTargetHit);
        }
        if (dist < 6.0 && firstTargetHit) {
          sharedHitTargets?.add(t.id);
          if (this.mode !== 'multiplayer') {
            this.applyStatusAndReaction(t.id, 'burn', 5.0, popPos, castId);
            this.applyKnockback(t.id, new THREE.Vector3(t.pos.x - cx, 0, t.pos.z - cz), 9);
          }
          this.burst(0xf97316, popPos, 12, 6, 0.8);
        }
      }
    }
  }

  private spawnLightningArc(
    getFrom: () => THREE.Vector3,
    getTo: () => THREE.Vector3,
    width: number,
    duration: number,
    colorOuter = 0xfacc15,
    colorCore = 0xffffff
  ): void {
    let t0 = 0;
    let nextRebuild = 0;
    let boltGrp: THREE.Group | null = null;
    const geos: THREE.BufferGeometry[] = [];
    const coreMat = new THREE.MeshBasicMaterial({ color: colorCore, transparent: true, opacity: 1 });
    const glowMat = createEnergyBeamMaterial(colorCore, colorOuter, 0.85);

    const clearBolt = () => {
      if (boltGrp) {
        this.world.scene.remove(boltGrp);
        boltGrp = null;
      }
      while (geos.length) geos.pop()!.dispose();
    };

    const rebuildBolt = () => {
      clearBolt();
      const from = getFrom();
      const to = getTo();
      const delta = to.clone().sub(from);
      const dist = Math.max(0.4, delta.length());
      const segs = Math.max(6, Math.min(18, Math.round(dist * 0.9)));
      const jitter = Math.min(1.35, 0.28 + dist * 0.055);

      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const k = i / segs;
        const p = from.clone().lerp(to, k);
        if (i > 0 && i < segs) {
          const env = Math.sin(k * Math.PI);
          p.x += (rnd() - 0.5) * 2 * jitter * env;
          p.y += (rnd() - 0.5) * 1.6 * jitter * env;
          p.z += (rnd() - 0.5) * 2 * jitter * env;
          p.y = Math.max(0.12, p.y);
        }
        pts.push(p);
      }

      const grp = new THREE.Group();
      const addTube = (pathPts: THREE.Vector3[], r: number) => {
        const curve = new THREE.CatmullRomCurve3(pathPts);
        const steps = Math.max(8, pathPts.length * 2);
        const g1 = new THREE.TubeGeometry(curve, steps, r, 5, false);
        const g2 = new THREE.TubeGeometry(curve, steps, r * 3.2, 6, false);
        geos.push(g1, g2);
        grp.add(new THREE.Mesh(g1, coreMat), new THREE.Mesh(g2, glowMat));
      };
      addTube(pts, width);

      // 2 short jagged fork branches
      for (let b = 0; b < 2; b++) {
        if (pts.length < 4) break;
        const idx = 1 + ((rnd() * (pts.length - 3)) | 0);
        const anchor = pts[idx];
        const branchDir = delta
          .clone()
          .normalize()
          .multiplyScalar(1.1 + rnd() * 1.6)
          .add(new THREE.Vector3((rnd() - 0.5) * 2.8, (rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.8));
        const bPts = [anchor.clone()];
        for (let k = 1; k <= 3; k++) {
          const bp = anchor.clone().addScaledVector(branchDir, k / 3);
          bp.x += (rnd() - 0.5) * 0.55;
          bp.y = Math.max(0.1, bp.y + (rnd() - 0.5) * 0.55);
          bp.z += (rnd() - 0.5) * 0.55;
          bPts.push(bp);
        }
        addTube(bPts, width * 0.45);
      }

      boltGrp = grp;
      this.world.scene.add(grp);
    };

    rebuildBolt();
    this.fx.push((dt) => {
      t0 += dt;
      const fade = Math.max(0, 1 - Math.max(0, (t0 - duration * 0.55) / (duration * 0.45)));
      coreMat.opacity = fade;
      glowMat.uniforms.uOpacity.value = 0.85 * fade;
      if (t0 >= nextRebuild && t0 < duration) {
        nextRebuild = t0 + 0.055;
        rebuildBolt();
      }
      if (t0 >= duration) {
        clearBolt();
        coreMat.dispose();
        glowMat.dispose();
        return true;
      }
      return false;
    });
  }

  private spawnChainLightning(own: number, startOrigin: THREE.Vector3, aimDir: THREE.Vector3, castId = ''): void {
    const dir = aimDir.clone();
    if (dir.lengthSq() < 0.0001) dir.set(0, 0, -1);
    else dir.normalize();

    type ChainNode = {
      id: string;
      targetId?: string;
      isWet?: () => boolean;
      kind: 'orb' | 'target';
      getPos: () => THREE.Vector3;
      pos: THREE.Vector3;
    };

    const nodes: ChainNode[] = [];
    this.localWaterOrbs.forEach((wo, idx) => {
      nodes.push({ id: `local_orb_${idx}_${wo.castId}`, kind: 'orb', getPos: () => wo.pos.clone(), pos: wo.pos.clone() });
    });
    this.remoteWaterOrbs.forEach((wo, idx) => {
      nodes.push({ id: `remote_orb_${idx}_${wo.castId}`, kind: 'orb', getPos: () => wo.pos.clone(), pos: wo.pos.clone() });
    });

    if (this.sameSide(own, 1)) {
      for (const t of this.getActiveTargets()) {
        const initPos = new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z);
        nodes.push({
          id: `tgt_${t.id}`,
          targetId: t.id,
          isWet: () =>
            t.waveEnemy
              ? t.waveEnemy.status.wet > 0
              : t.remotePlayer
                ? t.remotePlayer.wetUntil > Date.now()
                : this.enemyStatus.wet > 0,
          kind: 'target',
          getPos: () => new THREE.Vector3(t.pos.x, t.pos.y + t.height, t.pos.z),
          pos: initPos,
        });
      }
    } else {
      const pPos = this.world.camGroup.position;
      if (!this.isMpDead()) {
        nodes.push({
          id: 'local_target',
          kind: 'target',
          getPos: () => new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 0.15, this.world.camGroup.position.z),
          pos: new THREE.Vector3(pPos.x, pPos.y - 0.15, pPos.z),
        });
      }
      for (const rp of this.remotePlayers.values()) {
        if (rp.team === this.myTeam && rp.hp > 0) {
          nodes.push({
            id: `ally_${rp.id}`,
            kind: 'target',
            getPos: () => new THREE.Vector3(rp.rig.root.position.x, rp.rig.root.position.y + 1.45, rp.rig.root.position.z),
            pos: new THREE.Vector3(rp.rig.root.position.x, rp.rig.root.position.y + 1.45, rp.rig.root.position.z),
          });
        }
      }
    }

    // Find the first conductor node near the wand aim ray
    let firstNode: ChainNode | null = null;
    let bestRayScore = Infinity;
    for (const nd of nodes) {
      const rel = nd.pos.clone().sub(startOrigin);
      const along = rel.dot(dir);
      if (along < 0.4 || along > 34) continue;
      const perp = rel.sub(dir.clone().multiplyScalar(along)).length();
      const snapRad = nd.kind === 'orb' ? 3.5 : 3.0;
      if (perp <= snapRad && along + perp * 2.2 < bestRayScore) {
        bestRayScore = along + perp * 2.2;
        firstNode = nd;
      }
    }

    const rayHitPoint = this.aimT(startOrigin, 1.5);
    const fallbackDist = Math.min(28, Math.max(6, rayHitPoint.distanceTo(startOrigin)));
    const fallbackStrike = startOrigin.clone().addScaledVector(dir, fallbackDist);
    if (fallbackStrike.y < 0.18) fallbackStrike.y = 0.18;

    const visited = new Set<string>();
    const hops: {
      delay: number;
      getFrom: () => THREE.Vector3;
      getTo: () => THREE.Vector3;
      node: ChainNode | null;
      supercharged: boolean;
    }[] = [];

    const wandOriginGetter =
      own === 1 ? () => this.world.tip.getWorldPosition(new THREE.Vector3()) : () => startOrigin.clone();

    let curFromGetter: () => THREE.Vector3;
    let curPos: THREE.Vector3;
    let hasWaterBoost = false;

    if (firstNode) {
      visited.add(firstNode.id);
      if (firstNode.kind === 'orb') hasWaterBoost = true;
      hops.push({
        delay: 0,
        getFrom: wandOriginGetter,
        getTo: firstNode.getPos,
        node: firstNode,
        supercharged: hasWaterBoost,
      });
      curFromGetter = firstNode.getPos;
      curPos = firstNode.pos.clone();
    } else {
      hops.push({
        delay: 0,
        getFrom: wandOriginGetter,
        getTo: () => fallbackStrike.clone(),
        node: null,
        supercharged: false,
      });
      curFromGetter = () => fallbackStrike.clone();
      curPos = fallbackStrike.clone();
    }

    // Chain across stayed Water orbs and enemies up to 5 additional jumps
    for (let step = 1; step <= 5; step++) {
      const range = hasWaterBoost ? 22 : 15;
      let nextBest: ChainNode | null = null;
      let nextScore = Infinity;
      for (const nd of nodes) {
        if (visited.has(nd.id)) continue;
        const d = nd.pos.distanceTo(curPos);
        if (d > range) continue;
        // Slightly prefer jumping through stayed water orbs first to build up the chain before striking enemy
        const score = nd.kind === 'orb' ? d * 0.85 : d;
        if (score < nextScore) {
          nextScore = score;
          nextBest = nd;
        }
      }
      if (!nextBest) break;
      visited.add(nextBest.id);
      if (nextBest.kind === 'orb') hasWaterBoost = true;
      hops.push({
        delay: step * 0.065,
        getFrom: curFromGetter,
        getTo: nextBest.getPos,
        node: nextBest,
        supercharged: hasWaterBoost,
      });
      curFromGetter = nextBest.getPos;
      curPos = nextBest.pos.clone();
    }

    // Wand muzzle flash
    this.burst(0xfacc15, startOrigin, 8, 5.5, 0.52);

    let elapsed = 0;
    let hopIdx = 0;
    const damagedTargets = new Set<string>();
    const triggerHop = (hop: (typeof hops)[number], idx: number) => {
      const toPos = hop.getTo();
      const outerCol = hop.supercharged ? 0x38bdf8 : 0xfacc15;
      const coreCol = hop.supercharged ? 0xfef9c3 : 0xffffff;
      this.spawnLightningArc(hop.getFrom, hop.getTo, idx === 0 ? 0.085 : 0.072, 0.36, outerCol, coreCol);

      if (hop.node?.kind === 'orb') {
        this.blast(toPos, 0x38bdf8, 0.38, 3.2);
        this.burst(0xfacc15, toPos, 10, 7.2, 0.72);
        sound.playHit(16, 'lightning');
      } else if (hop.node?.kind === 'target') {
        this.blast(toPos, 0xfacc15, 0.42, 3.8);
        this.burst(0x38bdf8, toPos, 14, 8.5, 0.85);
        this.cb.onScreenFlash(hop.supercharged ? '#38bdf8' : '#fde047', 0.25);
        this.shake = Math.max(this.shake, 0.22);
        sound.playHit(32, 'lightning');
        const tId = hop.node.targetId;
        if (own === 1 && tId && !damagedTargets.has(tId)) {
          damagedTargets.add(tId);
          const bonus = hop.supercharged || Boolean(hop.node.isWet?.());
          const dmg = bonus ? 45 : 35;
          this.hurt(dmg, 'lightning', bonus ? '#38bdf8' : '#fde047', castId, false, tId, toPos);
          this.applyStatusAndReaction(tId, 'shock', 0.65, toPos, castId);
          this.applyStatusAndReaction(tId, 'staticCharge', 6.0, toPos, castId);
        }
      } else {
        this.blast(toPos, 0xfacc15, 0.3, 2.4);
        this.burst(0xbae6fd, toPos, 7, 6.0, 0.6);
        sound.playHit(18, 'lightning');
      }
    };

    triggerHop(hops[hopIdx++], 0);
    if (hopIdx < hops.length) {
      this.fx.push((dt) => {
        elapsed += dt;
        while (hopIdx < hops.length && elapsed >= hops[hopIdx].delay) {
          triggerHop(hops[hopIdx], hopIdx);
          hopIdx++;
        }
        return hopIdx >= hops.length;
      });
    }
  }

  private castChainLightning(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.5).sub(from).normalize();
    this.spawnChainLightning(1, from, d, this.lastCastId);
  }

  private spawnTsunamiProjectile(own: number, origin: THREE.Vector3, dir: THREE.Vector3, castId = ''): void {
    const pj = this.shoot(0x0284c7, 1.0, origin, dir, 17, 28, own, this.world.waterTex, 'water', castId);
    const waveVisual = this.buildTsunamiWaveVisual();
    pj.m.visible = true;
    pj.m.geometry = new THREE.BufferGeometry();
    pj.m.add(waveVisual);
    pj.fullScaleImmediate = true;
    pj.m.scale.setScalar(1.0);
    pj.cols = [0x0284c7, 0x7dd3fc, 0xe0f2fe];
    pj.ori = true;
    pj.spin = 0;
    pj.hitRadius = 1.9;
    pj.statusEffect = 'wet';
    pj.isTsunami = true;
    pj.disposeVisual = true;
    this.tail(pj.m, this.world.waterTex, 0x38bdf8, 1.35, 3.2);
  }

  private castTsunamiWave(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const d = this.aimT(from, 1.6).sub(from).normalize();
    this.spawnTsunamiProjectile(1, from, d, this.lastCastId);
  }

  private spawnSupernovaBomb(own: number, target: THREE.Vector3, castId = ''): void {
    const rr = Math.hypot(target.x, target.z);
    const cx = rr > 20 ? (target.x / rr) * 20 : target.x;
    const cz = rr > 20 ? (target.z / rr) * 20 : target.z;
    const bombY = Math.max(1.85, Math.min(8, target.y + 1.85));
    const fuseDur = 2.6;
    const blastDur = 0.75;
    const totalDur = fuseDur + blastDur;
    const blastRadius = 8.0;

    const grp = new THREE.Group();

    // Floating stellar core bomb
    const bombGrp = new THREE.Group();
    bombGrp.position.set(cx, bombY, cz);

    const coreGeo = new THREE.SphereGeometry(0.72, 24, 18);
    const coreMat = createFresnelPlasmaMaterial(0xfef9c3, 0xf97316, 0.98, 1.5, true);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);

    const coronaMat = createFirePlasmaMaterial(0xfef9c3, 0xf97316, 0.92);
    const coronaMesh = new THREE.Mesh(this.fireGeo, coronaMat);
    coronaMesh.scale.setScalar(1.0);

    const ringGeo1 = new THREE.TorusGeometry(1.22, 0.075, 8, 36);
    const ringGeo2 = new THREE.TorusGeometry(1.48, 0.06, 8, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat);
    const ring2 = new THREE.Mesh(ringGeo2, ringMat);
    ring2.rotation.set(Math.PI / 3, Math.PI / 4, 0);

    const bombHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0xfde047,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bombHalo.scale.setScalar(4.2);

    bombGrp.add(coreMesh, coronaMesh, ring1, ring2, bombHalo);

    // Ground danger perimeter & inner arcane sigil reticle
    const warnRingGeo = new THREE.RingGeometry(blastRadius - 0.36, blastRadius, 56).rotateX(-Math.PI / 2);
    const warnRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const warnRing = new THREE.Mesh(warnRingGeo, warnRingMat);
    warnRing.position.set(cx, 0.1, cz);

    const warnFillGeo = new THREE.PlaneGeometry(blastRadius * 1.9, blastRadius * 1.9).rotateX(-Math.PI / 2);
    const warnFillMat = new THREE.MeshBasicMaterial({
      map: mcTex('Supernova'),
      color: 0xf97316,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const warnFill = new THREE.Mesh(warnFillGeo, warnFillMat);
    warnFill.position.set(cx, 0.07, cz);
    warnFill.scale.setScalar(0.12);

    // Expanding Fresnel detonation shockwave dome (shown at t >= fuseDur)
    const domeGeo = new THREE.SphereGeometry(1, 28, 20);
    const domeMat = createFresnelPlasmaMaterial(0xf97316, 0xfef08a, 0.85, 1.8, true);
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeMesh.position.set(cx, bombY * 0.45, cz);
    domeMesh.visible = false;

    grp.add(bombGrp, warnRing, warnFill, domeMesh);
    this.world.scene.add(grp);

    this.flashLight(new THREE.Vector3(cx, bombY, cz), 0xfde047, 8, 0.4, 14);
    this.blast(new THREE.Vector3(cx, bombY, cz), 0xfde047, 0.38, 3.2);
    const tickMoments = [0.68, 1.28, 1.76, 2.12, 2.38];
    let nextTickIdx = 0;
    let pulseAmt = 1.0;

    let t = 0;
    let detonated = false;
    this.fx.push((dt) => {
      t += dt;
      if (t < fuseDur) {
        const p = t / fuseDur;
        // Accelerating countdown pulse bursts
        while (nextTickIdx < tickMoments.length && t >= tickMoments[nextTickIdx]) {
          nextTickIdx++;
          pulseAmt = 1.0;
          this.burst(0xfef08a, new THREE.Vector3(cx, bombY, cz), 7, 5.2, 0.55);
        }
        pulseAmt = Math.max(0, pulseAmt - dt * 3.8);

        const spinMult = 1 + p * 4.5;
        ring1.rotation.x += dt * 2.4 * spinMult;
        ring1.rotation.y += dt * 3.1 * spinMult;
        ring2.rotation.y -= dt * 2.8 * spinMult;
        ring2.rotation.z += dt * 2.2 * spinMult;

        // Containment rings squeeze inward onto the unstable star while core swells on each tick
        const cageShrink = 1.15 - p * 0.58;
        ring1.scale.setScalar(cageShrink);
        ring2.scale.setScalar(cageShrink * 1.1);

        const coreScale = 0.72 + p * 0.65 + pulseAmt * 0.32;
        coreMesh.scale.setScalar(coreScale);
        coronaMesh.scale.setScalar(coreScale * 1.38);
        coronaMesh.rotation.y += dt * 4.5;
        bombHalo.scale.setScalar(3.6 + p * 2.6 + pulseAmt * 1.6);

        // Shift hue from bright gold -> blazing white-orange near detonation
        const flashColor = p > 0.72 && Math.sin(t * 36) > 0 ? 0xffffff : p > 0.5 ? 0xf97316 : 0xfde047;
        ringMat.color.setHex(flashColor);
        warnRingMat.color.setHex(flashColor);
        warnRingMat.opacity = 0.62 + pulseAmt * 0.36;
        warnFill.rotation.y += dt * (1.2 + p * 3.2);
        warnFill.scale.setScalar(Math.max(0.12, p));
        warnFillMat.opacity = 0.22 + p * 0.42;
      } else {
        if (!detonated) {
          detonated = true;
          bombGrp.visible = false;
          domeMesh.visible = true;

          const groundCenter = new THREE.Vector3(cx, 0.16, cz);
          const airCenter = new THREE.Vector3(cx, bombY, cz);
          this.flashLight(airCenter, 0xfef08a, 15, 0.55, 22);
          this.blast(groundCenter, 0xfde047, 0.75, 9.8, true);
          this.blast(airCenter, 0xffffff, 0.65, 7.6, false);
          this.burst(0xfacc15, airCenter, 30, 14, 1.2);
          this.burst(0xf97316, groundCenter, 20, 10, 0.98);
          sound.playHit(42, 'light');
          this.shake = Math.max(this.shake, 0.45);
          this.cb.onScreenFlash('#fde047', 0.36);

          // Vaporize enemy projectiles inside supernova blast radius
          for (let i = this.proj.length - 1; i >= 0; i--) {
            const pj = this.proj[i];
            if (this.sameSide(pj.own, own)) continue;
            if (Math.hypot(pj.m.position.x - cx, pj.m.position.z - cz) < blastRadius) {
              this.burst(0xfef08a, pj.m.position.clone(), 5, 4.5, 0.55);
              this.world.scene.remove(pj.m);
              this.proj.splice(i, 1);
            }
          }

          if (own === 1) {
            for (const t of this.getActiveTargets()) {
              if (Math.hypot(t.pos.x - cx, t.pos.z - cz) < blastRadius) {
                const popPos = new THREE.Vector3(t.pos.x, t.pos.y + 2.0, t.pos.z);
                this.hurt(42, 'light', '#fde047', castId, false, t.id, popPos);
                this.applyStatusAndReaction(t.id, 'sear', 6.0, popPos, castId);
                this.applyStatusAndReaction(t.id, 'blind', 4.0, popPos, castId);
                this.projectEnemyPop(0, '#fde047', 'SUPERNOVA!', popPos);
              }
            }
          }
        }

        const bp = Math.min(1, (t - fuseDur) / blastDur);
        const expand = 0.8 + (1 - Math.pow(1 - bp, 2.4)) * (blastRadius + 0.5);
        const fade = Math.max(0, 1 - bp);
        domeMesh.scale.setScalar(expand);
        domeMat.uniforms.uOpacity.value = 0.85 * fade;
        warnRingMat.opacity = 0.85 * fade;
        warnFillMat.opacity = 0.5 * fade;
      }

      if (t >= totalDur) {
        this.world.scene.remove(grp);
        coreGeo.dispose();
        coreMat.dispose();
        coronaMat.dispose();
        ringGeo1.dispose();
        ringGeo2.dispose();
        ringMat.dispose();
        bombHalo.material.dispose();
        warnRingGeo.dispose();
        warnRingMat.dispose();
        warnFillGeo.dispose();
        warnFillMat.dispose();
        domeGeo.dispose();
        domeMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castSupernova(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    this.spawnSupernovaBomb(1, target, this.lastCastId);
  }

  private spawnAbyssalChains(own: number, cx: number, cz: number, castId = ''): void {
    const playerPos = this.world.camGroup.position;
    const initialLock = new THREE.Vector3(cx, 1.25, cz);

    const grp = new THREE.Group();
    const linkGeo = new THREE.TorusGeometry(0.185, 0.06, 6, 12);
    const tipGeo = new THREE.ConeGeometry(0.16, 0.44, 5).rotateX(Math.PI / 2);
    const darkChainMat = new THREE.MeshStandardMaterial({
      color: 0x160926,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.82,
      roughness: 0.42,
      metalness: 0.72,
    });
    const glowChainMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const linkCount = 15;
    const chains: {
      links: THREE.Mesh[];
      tip: THREE.Mesh;
      ax: number;
      az: number;
      ang: number;
      rad: number;
      phase: number;
    }[] = [];

    for (let c = 0; c < 5; c++) {
      const ang = (c / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
      const rad = 3.25 + (c % 2) * 0.75;
      const ax = cx + Math.cos(ang) * rad;
      const az = cz + Math.sin(ang) * rad;

      const links: THREE.Mesh[] = [];
      for (let l = 0; l < linkCount; l++) {
        const m = new THREE.Mesh(linkGeo, l % 2 === 0 ? darkChainMat : glowChainMat);
        m.position.set(ax, -0.5, az);
        m.scale.setScalar(0.001);
        grp.add(m);
        links.push(m);
      }
      const tip = new THREE.Mesh(tipGeo, glowChainMat);
      tip.position.set(ax, -0.5, az);
      tip.scale.setScalar(0.001);
      grp.add(tip);

      chains.push({ links, tip, ax, az, ang, rad, phase: c * 1.25 });
    }

    const sealGeo = new THREE.PlaneGeometry(8.4, 8.4).rotateX(-Math.PI / 2);
    const sealMat = new THREE.MeshBasicMaterial({
      map: mcTex('Abyssal chains'),
      color: 0xa855f7,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const floorSeal = new THREE.Mesh(sealGeo, sealMat);
    floorSeal.position.set(cx, 0.06, cz);

    const coilGeo = new THREE.TorusGeometry(0.76, 0.068, 8, 22).rotateX(Math.PI / 2);
    const coilMesh = new THREE.Mesh(coilGeo, glowChainMat);
    coilMesh.position.copy(initialLock);
    coilMesh.scale.setScalar(0.001);
    const coilMesh2 = new THREE.Mesh(coilGeo, darkChainMat);
    coilMesh2.position.copy(initialLock);
    coilMesh2.rotation.x = 0.62;
    coilMesh2.scale.setScalar(0.001);
    grp.add(floorSeal, coilMesh, coilMesh2);
    this.world.scene.add(grp);

    // Ground-break dirt & violet bursts where each chain tentacle shoots out of the earth
    chains.forEach((ch) => {
      this.burst(0x78553a, new THREE.Vector3(ch.ax, 0.15, ch.az), 5, 5.5, 0.75);
      this.burst(0x9333ea, new THREE.Vector3(ch.ax, 0.2, ch.az), 5, 6.2, 0.7);
    });
    this.flashLight(new THREE.Vector3(cx, 1.2, cz), 0x9333ea, 8.5, 0.4, 13);
    sound.playHit(14, 'rock');
    this.shake = Math.max(this.shake, 0.18);

    let t = 0;
    const eruptDur = 0.48;
    const strikeTime = 0.62;
    const dur = 3.45;
    let attacked = false;
    let lockedTargetId: string | null = null;
    let lockedEnemyPos: THREE.Vector3 | null = null;
    let lockedLocal = false;

    const findChainTarget = (): ActiveTarget | null => {
      if (own !== 1) return null;
      let best: ActiveTarget | null = null;
      let bestD = 5.0;
      for (const t of this.getActiveTargets()) {
        const d = Math.hypot(t.pos.x - cx, t.pos.z - cz);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      return best;
    };

    const evalPoint = (
      p0x: number,
      p0y: number,
      p0z: number,
      p1x: number,
      p1y: number,
      p1z: number,
      p2x: number,
      p2y: number,
      p2z: number,
      s: number,
      outX: number,
      outZ: number,
      tanX: number,
      tanZ: number,
      waveAmp: number,
      wavePhase: number
    ): THREE.Vector3 => {
      const u = 1 - s;
      const wave = Math.sin(wavePhase) * waveAmp;
      const lift = Math.cos(wavePhase * 0.85) * waveAmp * 0.45;
      return new THREE.Vector3(
        u * u * p0x + 2 * u * s * p1x + s * s * p2x + tanX * wave + outX * lift * 0.4,
        u * u * p0y + 2 * u * s * p1y + s * s * p2y + Math.abs(lift) * 0.25,
        u * u * p0z + 2 * u * s * p1z + s * s * p2z + tanZ * wave + outZ * lift * 0.4
      );
    };

    this.fx.push((dt) => {
      t += dt;
      const chainGrow = 1 - Math.pow(1 - Math.min(1, t / 0.36), 2.3);
      const lashPhase = Math.max(0, Math.min(1, (t - eruptDur) / (strikeTime - eruptDur)));
      const lashEase = lashPhase * lashPhase * (3 - 2 * lashPhase);
      const sinkPhase = Math.max(0, (t - 2.85) / 0.6);
      const fade = Math.max(0, 1 - sinkPhase);

      if (!attacked && t >= strikeTime) {
        attacked = true;
        const hitTargets =
          own === 1
            ? this.getActiveTargets().filter((gt) => Math.hypot(gt.pos.x - cx, gt.pos.z - cz) < 5.0)
            : [];
        const primaryHit = hitTargets[0] || null;
        lockedTargetId = primaryHit ? primaryHit.id : null;
        lockedEnemyPos = primaryHit ? primaryHit.pos : null;
        lockedLocal = own === 0 && !this.isMpDead() && Math.hypot(playerPos.x - cx, playerPos.z - cz) < 5.0;
        const strikePoint = lockedEnemyPos
          ? new THREE.Vector3(lockedEnemyPos.x, lockedEnemyPos.y + 1.25, lockedEnemyPos.z)
          : lockedLocal
            ? new THREE.Vector3(playerPos.x, this.jy + 1.15, playerPos.z)
            : initialLock;

        this.blast(strikePoint, 0x9333ea, 0.48, 5.0, true);
        this.burst(0xc084fc, strikePoint, 18, 9.5, 0.95);
        sound.playHit(24, 'default');
        this.shake = Math.max(this.shake, 0.28);

        if (hitTargets.length > 0) {
          this.holdT = Math.max(this.holdT, 3.0);
          for (const ht of hitTargets) {
            const pPt = new THREE.Vector3(ht.pos.x, ht.pos.y + 1.25, ht.pos.z);
            this.hurt(24, 'default', '#a855f7', castId, false, ht.id, pPt);
            this.applyStatusAndReaction(ht.id, 'cursed', 5.5, pPt, castId);
            this.projectEnemyPop(0, '#c084fc', 'BOUND!', pPt);
          }
        }
      }

      const preLock = !attacked ? findChainTarget() : null;
      const curLock = lockedTargetId
        ? (() => {
            const live = this.getActiveTargets().find((gt) => gt.id === lockedTargetId);
            const p = live ? live.pos : lockedEnemyPos || initialLock;
            return new THREE.Vector3(p.x, p.y + 1.25, p.z);
          })()
        : lockedLocal
          ? new THREE.Vector3(playerPos.x, this.jy + 1.15, playerPos.z)
          : preLock
            ? new THREE.Vector3(preLock.pos.x, preLock.pos.y + 1.25, preLock.pos.z)
            : initialLock;

      chains.forEach((ch, cIdx) => {
        const outX = Math.cos(ch.ang);
        const outZ = Math.sin(ch.ang);
        const tanX = -outZ;
        const tanZ = outX;

        // Tentacle rises straight from underground (P0) into an upright writhing coil (P2_erupt), then whips into curLock
        const p0x = ch.ax;
        const p0y = -0.35 - sinkPhase * 1.4;
        const p0z = ch.az;

        const sway = Math.sin(t * 9.5 + ch.phase) * (1 - lashEase * 0.82);
        const erectTipX = ch.ax + outX * 0.55 + tanX * sway * 0.65;
        const erectTipY = (3.85 + (cIdx % 2) * 0.55) * chainGrow;
        const erectTipZ = ch.az + outZ * 0.55 + tanZ * sway * 0.65;

        const tipTargetX = erectTipX + (curLock.x - erectTipX) * lashEase;
        const tipTargetY = erectTipY + (curLock.y - erectTipY) * lashEase - sinkPhase * 2.2;
        const tipTargetZ = erectTipZ + (curLock.z - erectTipZ) * lashEase;

        // Arching tentacle mid-body bends outward while rising, then arches high overhead as it strikes inward
        const midX = (p0x + tipTargetX) * 0.5 + outX * (1.25 - lashEase * 0.55) + tanX * sway * 0.45;
        const midY = Math.max(1.8, (p0y + tipTargetY) * 0.5 + 1.65 - sinkPhase * 1.3);
        const midZ = (p0z + tipTargetZ) * 0.5 + outZ * (1.25 - lashEase * 0.55) + tanZ * sway * 0.45;

        const waveAmp = (1 - lashEase * 0.8) * 0.52 + lashEase * 0.08;

        for (let idx = 0; idx < ch.links.length; idx++) {
          const s = ((idx + 1) / (ch.links.length + 1)) * chainGrow;
          const sNext = Math.min(1, s + 0.05);
          const pos = evalPoint(
            p0x,
            p0y,
            p0z,
            midX,
            midY,
            midZ,
            tipTargetX,
            tipTargetY,
            tipTargetZ,
            s,
            outX,
            outZ,
            tanX,
            tanZ,
            waveAmp * Math.sin(s * Math.PI),
            t * 11.5 - s * 5.6 + ch.phase
          );
          const nextPos = evalPoint(
            p0x,
            p0y,
            p0z,
            midX,
            midY,
            midZ,
            tipTargetX,
            tipTargetY,
            tipTargetZ,
            sNext,
            outX,
            outZ,
            tanX,
            tanZ,
            waveAmp * Math.sin(sNext * Math.PI),
            t * 11.5 - sNext * 5.6 + ch.phase
          );

          const m = ch.links[idx];
          m.position.copy(pos);
          m.lookAt(nextPos);
          m.rotateY(idx % 2 === 0 ? 0 : Math.PI / 2);
          const taper = 1.12 - (idx / ch.links.length) * 0.36;
          const visible = pos.y > -0.15 ? 1 : 0.001;
          m.scale.setScalar(visible * taper * fade);
        }

        const tipPos = evalPoint(
          p0x,
          p0y,
          p0z,
          midX,
          midY,
          midZ,
          tipTargetX,
          tipTargetY,
          tipTargetZ,
          chainGrow,
          outX,
          outZ,
          tanX,
          tanZ,
          0.08,
          t * 11.5 - 5.6 + ch.phase
        );
        const prevTipPos = evalPoint(
          p0x,
          p0y,
          p0z,
          midX,
          midY,
          midZ,
          tipTargetX,
          tipTargetY,
          tipTargetZ,
          Math.max(0.05, chainGrow - 0.08),
          outX,
          outZ,
          tanX,
          tanZ,
          0.08,
          t * 11.5 - 5.2 + ch.phase
        );
        ch.tip.position.copy(tipPos);
        ch.tip.lookAt(tipPos.clone().add(tipPos.clone().sub(prevTipPos)));
        ch.tip.scale.setScalar((tipPos.y > -0.1 ? 1 : 0.001) * fade);

        if (t < eruptDur && rnd() < 0.22) {
          this.spark(0xc084fc, tipPos, new THREE.Vector3(0, 2.4, 0), 0.34, 0.45);
        }
      });

      const coilVis = lashPhase > 0.25 ? Math.min(1, (lashPhase - 0.25) / 0.75) : 0;
      floorSeal.rotation.y += dt * 1.4;
      sealMat.opacity = 0.75 * fade;
      coilMesh.position.copy(curLock);
      coilMesh.rotation.z += dt * 4.2;
      coilMesh.scale.setScalar(Math.max(0.001, coilVis * fade));
      coilMesh2.position.copy(curLock);
      coilMesh2.rotation.z -= dt * 3.4;
      coilMesh2.scale.setScalar(Math.max(0.001, coilVis * 1.06 * fade));
      glowChainMat.opacity = 0.92 * fade;

      if (t >= dur) {
        this.world.scene.remove(grp);
        linkGeo.dispose();
        tipGeo.dispose();
        darkChainMat.dispose();
        glowChainMat.dispose();
        sealGeo.dispose();
        sealMat.dispose();
        coilGeo.dispose();
        return true;
      }
      return false;
    });
  }

  private castAbyssalChains(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    const rr = Math.hypot(target.x, target.z);
    const cx = rr > 20 ? (target.x / rr) * 20 : target.x;
    const cz = rr > 20 ? (target.z / rr) * 20 : target.z;
    this.spawnAbyssalChains(1, cx, cz, this.lastCastId);
  }

  private spawnTimeDilationDome(own: number, cx: number, cz: number): void {
    const radius = 6.4;
    const dur = 6.0;
    const zone: TimeZoneEntry = { x: cx, z: cz, r: radius, own, remaining: dur };
    this.timeZones.push(zone);

    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);

    const domeGeo = new THREE.SphereGeometry(radius, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const domeMat = createHexShieldMaterial(0x0284c7, 0x7dd3fc, 0.44);
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);

    const wireGeo = new THREE.SphereGeometry(radius * 1.01, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x7c3aed,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);

    const dialGeo = new THREE.PlaneGeometry(radius * 2.05, radius * 2.05).rotateX(-Math.PI / 2);
    const dialMat = new THREE.MeshBasicMaterial({
      map: mcTex('Time dilation'),
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(dialGeo, dialMat);
    ringMesh.position.y = 0.08;

    const goldRingGeo = new THREE.TorusGeometry(radius * 0.72, 0.07, 8, 40).rotateX(Math.PI / 2);
    const goldMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const goldRing = new THREE.Mesh(goldRingGeo, goldMat);
    goldRing.position.y = 2.4;

    const handGeo = new THREE.BoxGeometry(0.14, 0.05, radius * 0.82).translate(0, 0, radius * 0.41);
    const handLong = new THREE.Mesh(handGeo, goldMat);
    handLong.position.y = 0.1;
    const handShort = new THREE.Mesh(handGeo, dialMat);
    handShort.scale.set(1.2, 1, 0.6);
    handShort.position.y = 0.12;

    grp.add(domeMesh, wireMesh, ringMesh, goldRing, handLong, handShort);
    this.world.scene.add(grp);

    this.flashLight(new THREE.Vector3(cx, 1.8, cz), 0x38bdf8, 8.5, 0.45, 16);
    this.blast(new THREE.Vector3(cx, 0.15, cz), 0x38bdf8, 0.55, 7.5, true);
    this.burst(0xfde047, new THREE.Vector3(cx, 1.6, cz), 16, 7, 0.85);

    let t = 0;
    let slowTick = 0.2;
    this.fx.push((dt) => {
      t += dt;
      slowTick -= dt;
      if (slowTick <= 0 && t < dur - 0.5 && own === 1 && this.mode !== 'multiplayer') {
        slowTick = 0.65;
        for (const gt of this.getActiveTargets()) {
          if (Math.hypot(gt.pos.x - cx, gt.pos.z - cz) < radius) {
            const pPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
            this.applyStatusAndReaction(gt.id, 'temporalSlow', 2.2, pPos, undefined, 0.55);
          }
        }
      }
      const grow = Math.min(1, t / 0.25);
      const fade = Math.max(0, 1 - Math.max(0, (t - (dur - 0.7)) / 0.7));
      grp.scale.setScalar(Math.max(0.05, grow));
      goldRing.rotation.z += dt * 0.55;
      ringMesh.rotation.y += dt * 0.35;
      wireMesh.rotation.y -= dt * 0.25;
      handLong.rotation.y -= dt * 1.1;
      handShort.rotation.y -= dt * 0.22;
      domeMat.uniforms.uOpacity.value = 0.44 * fade;
      wireMat.opacity = 0.28 * fade;
      dialMat.opacity = 0.75 * fade;
      goldMat.opacity = 0.85 * fade;

      if (rnd() < 0.28 && fade > 0.2) {
        const a = rnd() * Math.PI * 2;
        const rr = rnd() * radius * 0.85;
        this.spark(rnd() < 0.5 ? 0x38bdf8 : 0xfde047, new THREE.Vector3(cx + Math.cos(a) * rr, 0.4 + rnd() * 3.5, cz + Math.sin(a) * rr), new THREE.Vector3(0, 0.8, 0), 0.7, 0.5);
      }

      if (t >= dur) {
        this.world.scene.remove(grp);
        domeGeo.dispose();
        domeMat.dispose();
        wireGeo.dispose();
        wireMat.dispose();
        dialGeo.dispose();
        dialMat.dispose();
        goldRingGeo.dispose();
        goldMat.dispose();
        handGeo.dispose();
        return true;
      }
      return false;
    });
  }

  private castTimeDilation(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    const rr = Math.hypot(target.x, target.z);
    const cx = rr > 20 ? (target.x / rr) * 20 : target.x;
    const cz = rr > 20 ? (target.z / rr) * 20 : target.z;
    this.spawnTimeDilationDome(1, cx, cz);
  }

  private spawnGravitySlam(own: number, cx: number, cz: number, castId = ''): void {
    const liftDur = 0.48;
    const slamAt = 0.62;
    const totalDur = 1.25;
    const radius = 5.4;

    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);

    const floorGeo = new THREE.PlaneGeometry(radius * 2.1, radius * 2.1).rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({
      map: mcTex('Gravity slam'),
      color: 0xa855f7,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const floorRing = new THREE.Mesh(floorGeo, floorMat);
    floorRing.position.y = 0.08;

    const haloGeo = new THREE.TorusGeometry(radius * 0.72, 0.1, 8, 40).rotateX(Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xc084fc,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.3;

    const wellGeo = new THREE.PlaneGeometry(radius * 1.4, radius * 1.4).rotateX(-Math.PI / 2);
    const wellMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: 0x7c3aed,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wellMesh = new THREE.Mesh(wellGeo, wellMat);
    wellMesh.position.y = 0.05;

    const boulderMat = new THREE.MeshStandardMaterial({
      map: getMagmaCrackTex(),
      color: 0x6b7280,
      roughness: 0.82,
      metalness: 0.18,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 1,
    });

    const boulders: { mesh: THREE.Mesh; ox: number; oz: number; peakY: number; spinX: number; spinY: number; baseScale: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
      const dist = i === 0 ? 0.9 : 2.1 + (i % 3) * 0.95;
      const ox = Math.cos(ang) * dist;
      const oz = Math.sin(ang) * dist;
      const sc = 0.85 + (i % 3) * 0.35;
      const m = new THREE.Mesh(this.stoneGeo, boulderMat);
      m.position.set(ox, 0.35, oz);
      m.scale.setScalar(sc);
      grp.add(m);
      boulders.push({
        mesh: m,
        ox,
        oz,
        peakY: 4.0 + (i % 3) * 0.95,
        spinX: (rnd() - 0.5) * 5,
        spinY: (rnd() - 0.5) * 5,
        baseScale: sc,
      });
    }

    grp.add(floorRing, haloMesh, wellMesh);
    this.world.scene.add(grp);

    this.flashLight(new THREE.Vector3(cx, 1.4, cz), 0x9333ea, 8, 0.45, 14);
    this.blast(new THREE.Vector3(cx, 0.12, cz), 0x7c3aed, 0.45, 5.2, true);
    this.burst(0xc084fc, new THREE.Vector3(cx, 0.6, cz), 12, 6, 0.75);

    const pPos = this.world.camGroup.position;
    const liftedWaves: WaveEnemy[] = [];
    let shouldLiftBoss = false;
    if (own === 1 && this.mode !== 'multiplayer') {
      if (this.mode === 'wave') {
        for (const we of this.waveEnemies) {
          if (we.hp > 0 && Math.hypot(we.rig.root.position.x - cx, we.rig.root.position.z - cz) < radius) {
            liftedWaves.push(we);
          }
        }
      } else {
        const initTgt = this.getTargetPos();
        shouldLiftBoss = Math.hypot(initTgt.x - cx, initTgt.z - cz) < radius;
      }
    }
    const shouldLiftLocal = !this.sameSide(own, 1) && !this.isMpDead() && Math.hypot(pPos.x - cx, pPos.z - cz) < radius;
    if (shouldLiftLocal) {
      this.vy = Math.max(this.vy, 11.5);
      this.cb.onScreenFlash('#7c3aed', 0.22);
    }

    let t = 0;
    let slammed = false;
    this.fx.push((dt) => {
      t += dt;
      floorRing.rotation.y += dt * 1.8;
      if (t < liftDur) {
        const p = t / liftDur;
        const ease = 1 - Math.pow(1 - p, 2.5);
        haloMesh.position.y = 0.3 + ease * 4.4;
        haloMesh.scale.setScalar(1 - ease * 0.2);
        boulders.forEach((b) => {
          b.mesh.position.y = 0.35 + ease * b.peakY;
          b.mesh.rotation.x += b.spinX * dt;
          b.mesh.rotation.y += b.spinY * dt;
        });
        if (shouldLiftBoss) this.enemyLiftY = ease * 4.1;
        liftedWaves.forEach((we) => {
          we.liftY = ease * 4.1;
        });
      } else if (t < slamAt) {
        const p = (t - liftDur) / (slamAt - liftDur);
        const dropEase = p * p;
        haloMesh.position.y = 4.7 * (1 - dropEase) + 0.15;
        haloMesh.scale.setScalar(0.8 + dropEase * 0.55);
        boulders.forEach((b) => {
          b.mesh.position.y = 0.35 + (1 - dropEase) * b.peakY;
          b.mesh.rotation.x += b.spinX * dt * 2.2;
          b.mesh.rotation.y += b.spinY * dt * 2.2;
        });
        if (shouldLiftBoss) this.enemyLiftY = (1 - dropEase) * 4.1;
        liftedWaves.forEach((we) => {
          we.liftY = (1 - dropEase) * 4.1;
        });
      } else {
        if (!slammed) {
          slammed = true;
          if (shouldLiftBoss) this.enemyLiftY = 0;
          liftedWaves.forEach((we) => {
            we.liftY = 0;
          });
          if (shouldLiftLocal) {
            this.vy = -22;
            this.cb.onScreenFlash('#9333ea', 0.3);
          }
          const slamPos = new THREE.Vector3(cx, 0.16, cz);
          this.flashLight(slamPos, 0xc084fc, 13, 0.42, 18);
          this.blast(slamPos, 0x7c3aed, 0.55, 7.6, true);
          this.blast(new THREE.Vector3(cx, 0.24, cz), 0xe9d5ff, 0.42, 5.2, true);
          this.burst(0xc084fc, slamPos, 24, 11, 1.0);
          this.spawnElementalGroundScar('rock', cx, cz, 2.8);
          sound.playHit(34, 'rock');
          this.shake = Math.max(this.shake, 0.36);

          if (own === 1) {
            for (const gt of this.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - cx, gt.pos.z - cz) < radius + 0.3) {
                const popPos = new THREE.Vector3(gt.pos.x, 1.8, gt.pos.z);
                this.hurt(34, 'rock', '#a855f7', castId, false, gt.id, popPos);
                this.applyStatusAndReaction(gt.id, 'brittle', 5.0, popPos, castId);
                this.applyStatusAndReaction(gt.id, 'weighted', 5.5, popPos, castId);
                this.projectEnemyPop(0, '#c084fc', 'SLAM!', popPos);
              }
            }
          }
        }
        const fade = Math.max(0, 1 - (t - slamAt) / (totalDur - slamAt));
        haloMesh.position.y = 0.15;
        haloMesh.scale.setScalar(1.35 + (1 - fade) * 0.4);
        floorMat.opacity = 0.72 * fade;
        haloMat.opacity = 0.9 * fade;
        wellMat.opacity = 0.78 * fade;
        boulderMat.opacity = fade;
        boulders.forEach((b) => {
          b.mesh.position.y = 0.22;
          b.mesh.scale.setScalar(b.baseScale * Math.max(0.01, fade));
        });
      }

      haloMesh.rotation.z += dt * 3.8;

      if (t >= totalDur) {
        if (shouldLiftBoss) this.enemyLiftY = 0;
        liftedWaves.forEach((we) => {
          we.liftY = 0;
        });
        this.world.scene.remove(grp);
        floorGeo.dispose();
        floorMat.dispose();
        haloGeo.dispose();
        haloMat.dispose();
        wellGeo.dispose();
        wellMat.dispose();
        boulderMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castGravitySlam(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    const rr = Math.hypot(target.x, target.z);
    const cx = rr > 20 ? (target.x / rr) * 20 : target.x;
    const cz = rr > 20 ? (target.z / rr) * 20 : target.z;
    this.spawnGravitySlam(1, cx, cz, this.lastCastId);
  }

  private spawnArcaneSiphon(own: number, getFrom: () => THREE.Vector3, aimDir: THREE.Vector3, castId = ''): void {
    const from0 = getFrom();
    const dir = aimDir.clone().normalize();
    const playerTargetPos = () => new THREE.Vector3(this.world.camGroup.position.x, this.jy + 1.2, this.world.camGroup.position.z);
    let lockedTarget: ActiveTarget | null = null;
    let locked = false;
    if (this.sameSide(own, 1)) {
      let bestScore = Infinity;
      for (const gt of this.getActiveTargets()) {
        const candPos = new THREE.Vector3(gt.pos.x, gt.pos.y + gt.height, gt.pos.z);
        const toCand = candPos.clone().sub(from0);
        const proj = toCand.dot(dir);
        if (proj > 0 && proj <= 28) {
          const closest = from0.clone().addScaledVector(dir, proj);
          const dist = closest.distanceTo(candPos);
          if (dist <= 4.6 && proj + dist * 2 < bestScore) {
            bestScore = proj + dist * 2;
            lockedTarget = gt;
            locked = true;
          }
        }
      }
    } else {
      const candidatePos = playerTargetPos();
      const toCand = candidatePos.clone().sub(from0);
      const proj = toCand.dot(dir);
      if (proj > 0 && proj <= 28) {
        const closest = from0.clone().addScaledVector(dir, proj);
        if (closest.distanceTo(candidatePos) <= 4.6) {
          locked = true;
        }
      }
    }

    const dur = locked ? 1.85 : 0.55;
    const missEnd = from0.clone().addScaledVector(dir, 20);
    const lockedId = lockedTarget?.id;
    const enemyTargetPos = () => {
      if (lockedId) {
        const live = this.getActiveTargets().find((gt) => gt.id === lockedId);
        if (live) return new THREE.Vector3(live.pos.x, live.pos.y + live.height, live.pos.z);
      }
      if (lockedTarget) {
        return new THREE.Vector3(lockedTarget.pos.x, lockedTarget.pos.y + lockedTarget.height, lockedTarget.pos.z);
      }
      const tp = this.getTargetPos();
      return new THREE.Vector3(tp.x, tp.y + 1.45, tp.z);
    };
    const getTo = locked ? (this.sameSide(own, 1) ? enemyTargetPos : playerTargetPos) : () => missEnd;

    const grp = new THREE.Group();
    this.world.scene.add(grp);

    const outerMat = createEnergyBeamMaterial(0x99f6e4, 0x0d9488, 0.88);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xe6fffb,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const moteMat = createFresnelPlasmaMaterial(0x2dd4bf, 0xffffff, 0.95, 1.6, true);
    const nodeFlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    nodeFlare.scale.setScalar(2.6);
    nodeFlare.position.copy(getTo());
    grp.add(nodeFlare);
    this.flashLight(from0, 0x2dd4bf, 7, 0.4, 12);

    let outerMesh: THREE.Mesh | null = null;
    let innerMesh: THREE.Mesh | null = null;
    let outerGeo: THREE.BufferGeometry | null = null;
    let innerGeo: THREE.BufferGeometry | null = null;

    const motes: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(this.sphereGeo, moteMat);
      m.scale.setScalar(0.18);
      grp.add(m);
      motes.push(m);
    }

    const tickTimes = [0.05, 0.37, 0.69, 1.01, 1.33];
    let tickIdx = 0;
    let t = 0;
    let rebuildTimer = 0;

    const rebuildBeam = (elapsed: number, fade: number) => {
      if (outerMesh) {
        grp.remove(outerMesh);
        outerGeo?.dispose();
      }
      if (innerMesh) {
        grp.remove(innerMesh);
        innerGeo?.dispose();
      }
      const pStart = getFrom();
      const pEnd = getTo();
      const span = pStart.distanceTo(pEnd);
      if (span < 0.2) return;

      const pts: THREE.Vector3[] = [];
      const steps = 8;
      const tangent = pEnd.clone().sub(pStart).normalize();
      const upRef = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const side1 = new THREE.Vector3().crossVectors(tangent, upRef).normalize();
      const side2 = new THREE.Vector3().crossVectors(tangent, side1).normalize();

      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const base = pStart.clone().lerp(pEnd, s);
        const env = Math.sin(s * Math.PI) * 0.34;
        base.addScaledVector(side1, Math.sin(elapsed * 9 + s * 6.5) * env);
        base.addScaledVector(side2, Math.cos(elapsed * 7.5 + s * 5.2) * env);
        pts.push(base);
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      outerGeo = new THREE.TubeGeometry(curve, 20, 0.16 * fade, 7, false);
      innerGeo = new THREE.TubeGeometry(curve, 20, 0.055 * fade, 6, false);
      outerMesh = new THREE.Mesh(outerGeo, outerMat);
      innerMesh = new THREE.Mesh(innerGeo, innerMat);
      grp.add(outerMesh, innerMesh);
    };

    const fireSiphonTick = (firstTick: boolean) => {
      const tPos = getTo();
      const fPos = getFrom();
      if (firstTick) {
        this.burst(0x2dd4bf, tPos, 10, 6.0, 0.72);
        this.burst(0x9333ea, fPos, 6, 4.5, 0.55);
      }
      if (own === 1) {
        this.hurt(4, 'default', '#2dd4bf', castId, false, lockedId, tPos, !firstTick);
        if (firstTick && lockedId && this.mode !== 'multiplayer') {
          this.applyStatusAndReaction(lockedId, 'soulbrand', 6.0, tPos, castId);
        }
        if (this.mode !== 'multiplayer') {
          this.healLocalPlayer(2, '#2dd4bf', firstTick ? 0.14 : 0);
        }
      }
    };

    rebuildBeam(0, 1);

    this.fx.push((dt) => {
      t += dt;
      rebuildTimer -= dt;
      const fade = Math.max(0, 1 - Math.max(0, (t - (dur - 0.3)) / 0.3));

      if (locked) {
        while (tickIdx < tickTimes.length && t >= tickTimes[tickIdx]) {
          const isFirst = tickIdx === 0;
          tickIdx++;
          fireSiphonTick(isFirst);
        }
      }

      if (rebuildTimer <= 0) {
        rebuildTimer = 0.032;
        rebuildBeam(t, Math.max(0.15, fade));
      }

      const pStart = getFrom();
      const pEnd = getTo();
      nodeFlare.position.copy(pEnd);
      nodeFlare.scale.setScalar((2.4 + Math.sin(t * 14) * 0.35) * fade + 0.01);
      (nodeFlare.material as THREE.SpriteMaterial).opacity = 0.88 * fade;
      motes.forEach((m, idx) => {
        // Motes stream backwards from target -> caster tip
        const progress = (t * 1.45 + idx * 0.25) % 1;
        m.position.lerpVectors(pEnd, pStart, progress);
        m.scale.setScalar((0.12 + Math.sin(progress * Math.PI) * 0.1) * fade);
      });

      outerMat.uniforms.uOpacity.value = 0.88 * fade;
      innerMat.opacity = 0.95 * fade;
      moteMat.uniforms.uOpacity.value = 0.95 * fade;

      if (t >= dur) {
        this.world.scene.remove(grp);
        outerGeo?.dispose();
        innerGeo?.dispose();
        outerMat.dispose();
        innerMat.dispose();
        moteMat.dispose();
        nodeFlare.material.dispose();
        return true;
      }
      return false;
    });
  }

  private castArcaneSiphon(): void {
    const from = () => this.world.tip.getWorldPosition(new THREE.Vector3());
    this.spawnArcaneSiphon(1, from, this.ad, this.lastCastId);
  }

  private spawnVoidCataclysm(own: number, target: THREE.Vector3, castId = ''): void {
    const rr = Math.hypot(target.x, target.z);
    const cx = rr > 20 ? (target.x / rr) * 20 : target.x;
    const cz = rr > 20 ? (target.z / rr) * 20 : target.z;
    const riftY = 16.0;
    const riftDur = 0.46;
    const beamEnd = 1.45;
    const totalDur = 2.0;

    const grp = new THREE.Group();
    const skyRift = new THREE.Group();
    skyRift.position.set(cx, riftY, cz);

    const riftCoreGeo = new THREE.SphereGeometry(2.1, 20, 16);
    const riftCoreMat = createVoidSingularityMaterial(0x050108, 0xdc2626, 0.96);
    const riftCore = new THREE.Mesh(riftCoreGeo, riftCoreMat);

    const riftHorizonGeo = new THREE.SphereGeometry(2.35, 22, 18);
    const riftHorizonMat = createFresnelPlasmaMaterial(0x050108, 0xef4444, 0.92, 1.9, true);
    const riftHorizon = new THREE.Mesh(riftHorizonGeo, riftHorizonMat);

    const riftRingGeo = new THREE.PlaneGeometry(10.5, 10.5).rotateX(Math.PI / 2);
    const riftRingMat = new THREE.MeshBasicMaterial({
      map: mcTex('Void cataclysm'),
      color: 0xdc2626,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const riftRing = new THREE.Mesh(riftRingGeo, riftRingMat);

    const riftRimGeo = new THREE.TorusGeometry(3.8, 0.22, 8, 40).rotateX(Math.PI / 2);
    const riftRimMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0x991b1b,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const riftRim = new THREE.Mesh(riftRimGeo, riftRimMat);
    skyRift.add(riftCore, riftHorizon, riftRing, riftRim);

    const warnGeo = new THREE.PlaneGeometry(11.6, 11.6).rotateX(-Math.PI / 2);
    const warnMat = new THREE.MeshBasicMaterial({
      map: mcTex('Void cataclysm'),
      color: 0xdc2626,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const warnRing = new THREE.Mesh(warnGeo, warnMat);
    warnRing.position.set(cx, 0.1, cz);

    const beamOuterGeo = new THREE.CylinderGeometry(2.35, 3.1, riftY, 22, 1, true);
    beamOuterGeo.translate(0, riftY * 0.5, 0);
    const beamOuterMat = createEnergyBeamMaterial(0xfca5a5, 0xdc2626, 0.92);
    const beamOuter = new THREE.Mesh(beamOuterGeo, beamOuterMat);
    beamOuter.position.set(cx, 0, cz);
    beamOuter.visible = false;

    const beamCoreGeo = new THREE.CylinderGeometry(0.95, 1.35, riftY, 16, 1, true);
    beamCoreGeo.translate(0, riftY * 0.5, 0);
    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: 0x1a0308,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamCore = new THREE.Mesh(beamCoreGeo, beamCoreMat);
    beamCore.position.set(cx, 0, cz);
    beamCore.visible = false;

    grp.add(skyRift, warnRing, beamOuter, beamCore);
    this.world.scene.add(grp);

    this.flashLight(new THREE.Vector3(cx, riftY * 0.5, cz), 0xdc2626, 10, 0.45, 22);
    this.blast(new THREE.Vector3(cx, riftY, cz), 0xdc2626, 0.45, 5.5);

    let t = 0;
    let impacted = false;
    this.fx.push((dt) => {
      t += dt;
      const openEase = Math.min(1, t / riftDur);
      const closeFade = Math.max(0, 1 - Math.max(0, (t - beamEnd) / (totalDur - beamEnd)));

      skyRift.scale.setScalar(Math.max(0.05, openEase * closeFade));
      riftHorizonMat.uniforms.uOpacity.value = 0.92 * closeFade;
      riftRing.rotation.y += dt * 2.8;
      riftRim.rotation.z -= dt * 3.6;

      if (t < riftDur) {
        warnMat.opacity = 0.42 + Math.sin(t * 28) * 0.34;
        warnRing.rotation.y -= dt * 2.4;
        warnRing.scale.setScalar(0.85 + openEase * 0.25);
      } else {
        if (!impacted) {
          impacted = true;
          beamOuter.visible = true;
          beamCore.visible = true;
          const impactPos = new THREE.Vector3(cx, 0.18, cz);
          this.flashLight(impactPos, 0xef4444, 15, 0.55, 24);
          this.blast(impactPos, 0xdc2626, 0.72, 9.6, true);
          this.blast(new THREE.Vector3(cx, 1.1, cz), 0x1e0410, 0.58, 6.8, false);
          this.burst(0xf87171, impactPos, 28, 12, 1.15);
          sound.playHit(48, 'fire');
          this.shake = Math.max(this.shake, 0.45);
          this.cb.onScreenFlash('#dc2626', 0.26);

          // Vaporize enemy projectiles inside the cataclysm blast column
          for (let i = this.proj.length - 1; i >= 0; i--) {
            const p = this.proj[i];
            if (this.sameSide(p.own, own)) continue;
            if (Math.hypot(p.m.position.x - cx, p.m.position.z - cz) < 6.5) {
              this.burst(0xdc2626, p.m.position.clone(), 5, 4, 0.55);
              this.world.scene.remove(p.m);
              this.proj.splice(i, 1);
            }
          }

          if (own === 1) {
            for (const gt of this.getActiveTargets()) {
              if (Math.hypot(gt.pos.x - cx, gt.pos.z - cz) < 6.4) {
                const popPos = new THREE.Vector3(gt.pos.x, gt.pos.y + 2.0, gt.pos.z);
                this.hurt(48, 'fire', '#dc2626', castId, false, gt.id, popPos);
                if (this.mode !== 'multiplayer') {
                  this.applyStatusAndReaction(gt.id, 'burn', 5.0, popPos, castId);
                  this.applyStatusAndReaction(gt.id, 'cursed', 5.5, popPos, castId);
                  this.projectEnemyPop(0, '#ef4444', 'CATACLYSM!', popPos);
                }
              }
            }
          }
        }

        const beamFade = t <= beamEnd ? 1 : closeFade;
        const pulse = 1 + Math.sin(t * 32) * 0.08;
        beamOuter.scale.set(pulse * Math.max(0.05, beamFade), 1, pulse * Math.max(0.05, beamFade));
        beamCore.scale.set(pulse * Math.max(0.05, beamFade), 1, pulse * Math.max(0.05, beamFade));
        beamOuterMat.uniforms.uOpacity.value = 0.92 * beamFade;
        beamCoreMat.opacity = 0.92 * beamFade;
        warnMat.opacity = 0.78 * beamFade;
        warnRing.rotation.y -= dt * 1.8;
        riftRingMat.opacity = 0.88 * closeFade;
        riftRimMat.opacity = 0.92 * closeFade;
        riftCoreMat.uniforms.uOpacity.value = 0.96 * closeFade;

        if (rnd() < 0.5 && beamFade > 0.2) {
          const ang = rnd() * Math.PI * 2;
          const r = rnd() * 2.8;
          this.spark(0xf87171, new THREE.Vector3(cx + Math.cos(ang) * r, rnd() * 6, cz + Math.sin(ang) * r), new THREE.Vector3(0, 4.5, 0), 0.7, 0.65);
        }
      }

      if (t >= totalDur) {
        this.world.scene.remove(grp);
        riftCoreGeo.dispose();
        riftCoreMat.dispose();
        riftHorizonGeo.dispose();
        riftHorizonMat.dispose();
        riftRingGeo.dispose();
        riftRingMat.dispose();
        riftRimGeo.dispose();
        riftRimMat.dispose();
        warnGeo.dispose();
        warnMat.dispose();
        beamOuterGeo.dispose();
        beamOuterMat.dispose();
        beamCoreGeo.dispose();
        beamCoreMat.dispose();
        return true;
      }
      return false;
    });
  }

  private castVoidCataclysm(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    this.spawnVoidCataclysm(1, target, this.lastCastId);
  }

  private spawnMagmaMines(
    own: number,
    origin: THREE.Vector3,
    aimDir: THREE.Vector3,
    castId = '',
    ownerKey = 'local'
  ): void {
    const flatDir = new THREE.Vector3(aimDir.x, 0, aimDir.z);
    if (flatDir.lengthSq() < 0.001) flatDir.set(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
    flatDir.normalize();
    const baseYaw = Math.atan2(flatDir.x, flatDir.z);
    const maxR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS - 2 : 18.5;
    const isAllySide = this.sameSide(own, 1);

    const offsets = [
      { angle: -0.36, dist: 8.2 },
      { angle: 0, dist: 10.6 },
      { angle: 0.36, dist: 8.2 },
    ];

    for (const def of offsets) {
      // Enforce max 6 active mines per caster
      const existing = this.activeMagmaMines.filter((m) => m.ownerKey === ownerKey);
      if (existing.length >= 6) {
        existing[0].cancel();
      }

      const ang = baseYaw + def.angle;
      let tx = origin.x + Math.sin(ang) * def.dist;
      let tz = origin.z + Math.cos(ang) * def.dist;
      const rad = Math.hypot(tx, tz);
      if (rad > maxR) {
        tx = (tx / rad) * maxR;
        tz = (tz / rad) * maxR;
      }

      const grp = new THREE.Group();
      grp.position.copy(origin);

      const baseGeo = new THREE.CylinderGeometry(0.46, 0.62, 0.22, 10);
      const baseMat = new THREE.MeshStandardMaterial({
        map: getMagmaCrackTex(),
        color: 0x2c140e,
        emissive: 0xea580c,
        emissiveIntensity: 0.48,
        roughness: 0.85,
        metalness: 0.15,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = 0.08;

      const coreMat = createFirePlasmaMaterial(0xfef08a, 0xea580c, 0.94);
      const coreMesh = new THREE.Mesh(this.sphereGeo, coreMat);
      coreMesh.scale.setScalar(0.32);
      coreMesh.position.y = 0.18;

      const sigilGeo = new THREE.RingGeometry(1.05, 1.32, 24);
      sigilGeo.rotateX(-Math.PI / 2);
      const sigilMat = new THREE.MeshBasicMaterial({
        map: mcTex('Magma Proximity Mines'),
        color: isAllySide ? 0xfb923c : 0xef4444,
        transparent: true,
        opacity: isAllySide ? 0.62 : 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const sigilRing = new THREE.Mesh(sigilGeo, sigilMat);
      sigilRing.position.y = 0.03;

      grp.add(baseMesh, coreMesh, sigilRing);
      this.world.scene.add(grp);

      const startPos = origin.clone();
      const landPos = new THREE.Vector3(tx, 0.04, tz);
      let age = 0;
      const flyDur = 0.36;
      const armTime = 0.65;
      const maxLife = 17.5;
      let done = false;

      const cleanup = () => {
        if (done) return;
        done = true;
        this.world.scene.remove(grp);
        baseGeo.dispose();
        baseMat.dispose();
        coreMat.dispose();
        sigilGeo.dispose();
        sigilMat.dispose();
        const idx = this.activeMagmaMines.indexOf(entry);
        if (idx >= 0) this.activeMagmaMines.splice(idx, 1);
      };

      const entry = {
        ownerKey,
        cancel: () => {
          if (!done) {
            this.burst(0xf97316, grp.position, 4, 3.5, 0.45);
          }
          cleanup();
        },
      };
      this.activeMagmaMines.push(entry);

      const detonate = (center: THREE.Vector3) => {
        if (done) return;
        cleanup();
        this.flashLight(center, 0xf97316, 10, 0.36, 14);
        this.blast(new THREE.Vector3(center.x, 0.12, center.z), 0xf97316, 0.56, 5.4, true);
        this.blast(new THREE.Vector3(center.x, 0.5, center.z), 0xfef08a, 0.38, 3.6, false);
        this.burst(0xfde047, new THREE.Vector3(center.x, 0.4, center.z), 16, 9.2, 0.95);
        this.spawnElementalGroundScar('fire', center.x, center.z, 2.3);
        sound.playHit(28, 'fire');
        this.shake = Math.max(this.shake, 0.14);

        const blastRad = 3.2;
        if (own === 1) {
          for (const tgt of this.getActiveTargets()) {
            const dist = Math.hypot(tgt.pos.x - center.x, tgt.pos.z - center.z);
            if (dist < blastRad && tgt.pos.y < 3.4) {
              const popPos = new THREE.Vector3(tgt.pos.x, tgt.pos.y + tgt.height, tgt.pos.z);
              const baseDmg = this.mode === 'multiplayer' ? 22 : 26;
              this.hurt(baseDmg, 'fire', '#fb923c', castId, false, tgt.id, popPos);
              const outDir = new THREE.Vector3(tgt.pos.x - center.x, 0, tgt.pos.z - center.z);
              if (outDir.lengthSq() < 0.01) outDir.copy(flatDir);
              this.applyKnockback(tgt.id, outDir, 7.5);
              if (this.mode !== 'multiplayer') {
                this.applyStatusAndReaction(tgt.id, 'burn', 5.0, popPos, castId);
                this.applyStatusAndReaction(tgt.id, 'melt', 4.5, popPos, castId);
              }
            }
          }
        } else if (!isAllySide && this.mode !== 'multiplayer') {
          const dPl = Math.hypot(this.world.camGroup.position.x - center.x, this.world.camGroup.position.z - center.z);
          if (dPl < blastRad && this.jy < 3.4) {
            this.applyPlayerDamage(22, '#fb923c', 0.35);
          }
        }
      };

      this.fx.push((dt) => {
        if (done || this.destroyed) return true;
        age += dt;
        if (age <= flyDur) {
          const k = age / flyDur;
          grp.position.lerpVectors(startPos, landPos, k);
          grp.position.y += Math.sin(k * Math.PI) * 1.85;
          grp.rotation.y += dt * 7;
        } else {
          grp.position.copy(landPos);
          const armed = age >= armTime;
          sigilRing.rotation.z += dt * (armed ? 2.4 : 0.7);
          const pulse = armed ? 0.55 + Math.sin(age * 7.5) * 0.25 : 0.2;
          sigilMat.opacity = isAllySide ? pulse : Math.min(0.32, pulse * 0.45);
          coreMesh.scale.setScalar(armed ? 0.32 + Math.sin(age * 9) * 0.045 : 0.24);

          if (armed) {
            const triggerRad = 2.6;
            if (isAllySide) {
              for (const tgt of this.getActiveTargets()) {
                if (tgt.pos.y < 2.8 && Math.hypot(tgt.pos.x - grp.position.x, tgt.pos.z - grp.position.z) < triggerRad) {
                  detonate(grp.position);
                  return true;
                }
              }
            } else {
              const pPos = this.world.camGroup.position;
              if (this.jy < 2.8 && Math.hypot(pPos.x - grp.position.x, pPos.z - grp.position.z) < triggerRad) {
                detonate(grp.position);
                return true;
              }
            }
          }
        }

        if (age >= maxLife) {
          this.burst(0x9a3412, grp.position, 4, 3, 0.45);
          cleanup();
          return true;
        }
        return false;
      });
    }
  }

  private castMagmaMines(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 1.5);
    const dir = target.clone().sub(from).normalize();
    this.spawnMagmaMines(1, from, dir, this.lastCastId, 'local');
  }

  private spawnSwapRiftFx(fromPos: THREE.Vector3, toPos: THREE.Vector3): void {
    const a = new THREE.Vector3(fromPos.x, Math.max(0.2, fromPos.y) + 1.0, fromPos.z);
    const b = new THREE.Vector3(toPos.x, Math.max(0.2, toPos.y) + 1.0, toPos.z);
    this.blast(a, 0xc084fc, 0.52, 4.4);
    this.blast(a, 0xfde047, 0.38, 3.0);
    this.burst(0xfde047, a, 14, 8.5, 0.85);
    this.blast(b, 0xc084fc, 0.52, 4.4);
    this.blast(b, 0xfde047, 0.38, 3.0);
    this.burst(0xc084fc, b, 14, 8.5, 0.85);
    this.flashLight(a, 0xc084fc, 9, 0.35, 13);
    this.flashLight(b, 0xfde047, 9, 0.35, 13);

    const dist = Math.max(0.5, a.distanceTo(b));
    const linkGeo = new THREE.CylinderGeometry(0.16, 0.16, dist, 10, 1, true);
    linkGeo.rotateX(Math.PI / 2);
    const linkMat = createEnergyBeamMaterial(0xfde047, 0x9333ea, 0.94);
    const linkMesh = new THREE.Mesh(linkGeo, linkMat);
    linkMesh.position.copy(a).lerp(b, 0.5);
    linkMesh.lookAt(b);
    this.world.scene.add(linkMesh);

    let age = 0;
    const maxAge = 0.36;
    this.fx.push((dt) => {
      age += dt;
      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(linkMesh);
        linkGeo.dispose();
        linkMat.dispose();
        return true;
      }
      const fade = 1 - age / maxAge;
      linkMat.uniforms.uOpacity.value = 0.94 * fade;
      linkMesh.scale.set(fade, fade, 1);
      return false;
    });
  }

  private executeOfflineDimensionalSwap(tgtObj: ActiveTarget): void {
    const camPos = this.world.camGroup.position;
    const playerOld = camPos.clone();
    const tgtOld = tgtObj.pos.clone();
    const maxR = this.mode === 'wave' ? 20 : 19;

    const pDest = clampOpenWorldPosition(tgtOld.x, tgtOld.z, maxR);
    camPos.x = pDest.x;
    camPos.z = pDest.z;
    this.jy = Math.max(0, Math.min(8, tgtOld.y));
    camPos.y = this.jy;

    const tDest = clampOpenWorldPosition(playerOld.x, playerOld.z, maxR);
    if (tgtObj.waveEnemy) {
      tgtObj.waveEnemy.rig.root.position.set(tDest.x, 0, tDest.z);
    } else {
      const bossSpec = this.mode === 'duel' ? getBossPhaseSpec(this.bossPhase) : null;
      const baseX = bossSpec ? Math.sin(this.dph * bossSpec.moveSpeed) * bossSpec.moveAmp : 0;
      const baseZ = this.mode === 'duel' || this.mode === 'practice' ? -8 : 0;
      this.enemyKnockOffset.set(tDest.x - baseX, 0, tDest.z - baseZ);
      this.enemyKnockVel.set(0, 0, 0);
      this.world.en.position.set(tDest.x, 0, tDest.z);
    }

    // Turn smoothly to keep the swapped foe in front of the player
    const lookDx = tDest.x - camPos.x;
    const lookDz = tDest.z - camPos.z;
    if (lookDx * lookDx + lookDz * lookDz > 0.04) {
      this.pyaw = Math.atan2(-lookDx, -lookDz);
    }

    this.spawnSwapRiftFx(playerOld, tgtOld);
    this.cb.onScreenFlash('#c084fc', 0.24);
    this.say('Dimensional Swap!', 1300);
    this.projectEnemyPop(0, '#fde047', 'SWAPPED!', new THREE.Vector3(tDest.x, 2.6, tDest.z));
    sound.playSpellClash(1.15, 'power');
  }

  private executeOfflineSwapTeleport(dest: THREE.Vector3): void {
    const camPos = this.world.camGroup.position;
    const playerOld = camPos.clone();
    const maxR = this.mode === 'wave' ? 20 : 19;
    const pDest = clampOpenWorldPosition(dest.x, dest.z, maxR);
    const destY = dest.y < 1.1 ? 0 : Math.min(8, dest.y - 0.5);
    camPos.x = pDest.x;
    camPos.z = pDest.z;
    this.jy = Math.max(0, destY);
    this.vy = 0;
    camPos.y = this.jy;

    this.spawnSwapRiftFx(playerOld, new THREE.Vector3(pDest.x, this.jy + 1.2, pDest.z));
    this.cb.onScreenFlash('#c084fc', 0.2);
    this.say('Rift Blink!', 1050);
    sound.playSpellClash(1.0, 'power');
  }

  private spawnDimensionalSwapBolt(own: number, origin: THREE.Vector3, dir: THREE.Vector3, castId = ''): void {
    const pj = this.shoot(0xc084fc, 0.72, origin, dir, 34, 14, own, null, 'light', castId);
    pj.isSwapBolt = true;
    pj.home = false;
    pj.life = 2.6;
    pj.popColor = '#c084fc';
    pj.cols = [0xc084fc, 0xfde047, 0xffffff];
    pj.ori = true;
    pj.sr = 12;
    pj.statusEffect = 'disoriented';
    pj.extraStatusEffects = ['marked'];

    const innerMat = createFresnelPlasmaMaterial(0x1e0638, 0xfde047, 0.96, 1.8, true);
    pj.m.material = innerMat;
    const gyro1 = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    gyro1.scale.setScalar(1.35);
    const gyro2 = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    gyro2.scale.setScalar(1.52);
    gyro2.rotation.y = Math.PI / 2;
    pj.m.add(gyro1, gyro2);
    pj.disposeVisual = true;
    this.flashLight(origin, 0xc084fc, 8, 0.28, 12);
    this.tail(pj.m, getArcaneRibbonTex(), 0xc084fc, 0.85, 3.6);
  }

  private castDimensionalSwap(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 1.5);
    const dir = target.clone().sub(from).normalize();
    this.spawnDimensionalSwapBolt(1, from, dir, this.lastCastId);
  }

  private spawnReturningVoidChakram(
    own: number,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    getReturnPos: () => THREE.Vector3,
    castId = ''
  ): void {
    const cleanDir = dir.clone().normalize();
    const perp = new THREE.Vector3(-cleanDir.z, 0, cleanDir.x);
    if (perp.lengthSq() < 0.001) perp.set(1, 0, 0);
    perp.normalize();

    const pj = this.shoot(0x2dd4bf, 1.15, origin, cleanDir, 34, 20, own, null, 'water', castId);
    pj.sliceThrough = true;
    pj.slicedTargetIds = new Set<string>();
    pj.hitRadius = 1.55;
    pj.life = 2.6;
    pj.ori = true;
    pj.spin = 0;
    pj.sr = 18;
    pj.popColor = '#2dd4bf';
    pj.cols = [0x2dd4bf, 0xc084fc, 0xffffff];
    pj.statusEffect = 'bleed';
    pj.extraStatusEffects = ['wet'];
    pj.chakram = { phase: 'out', perp, getReturnPos };

    // Replace sphere with sculpted twin-crescent abyssal chakram disc
    (pj.m.material as THREE.Material).dispose();
    pj.m.geometry = this.emptySwordRootGeo;
    pj.m.material = new THREE.MeshBasicMaterial({ visible: false });
    const discMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
    });
    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0xf5d0fe,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shearMat = createWindShearMaterial(0x5eead4, 0x7c3aed, 0.92);

    const blade1 = new THREE.Mesh(this.voidCrescentGeo, discMat);
    blade1.scale.setScalar(0.75);
    blade1.rotation.x = Math.PI / 2;
    blade1.position.x = 0.24;

    const blade2 = new THREE.Mesh(this.voidCrescentGeo, discMat);
    blade2.scale.setScalar(0.75);
    blade2.rotation.x = Math.PI / 2;
    blade2.rotation.z = Math.PI;
    blade2.position.x = -0.24;

    const edge1 = new THREE.Mesh(this.voidCrescentGeo, edgeMat);
    edge1.scale.set(0.7, 0.55, 0.7);
    edge1.rotation.x = Math.PI / 2;
    edge1.position.x = 0.24;

    const edge2 = new THREE.Mesh(this.voidCrescentGeo, edgeMat);
    edge2.scale.set(0.7, 0.55, 0.7);
    edge2.rotation.x = Math.PI / 2;
    edge2.rotation.z = Math.PI;
    edge2.position.x = -0.24;

    const outerHalo = new THREE.Mesh(this.shockTorusGeo, shearMat);
    outerHalo.scale.setScalar(1.1);
    outerHalo.rotation.x = Math.PI / 2;

    pj.m.add(blade1, blade2, edge1, edge2, outerHalo);
    pj.disposeVisual = true;
    this.flashLight(origin, 0x2dd4bf, 8, 0.28, 12);
    this.tail(pj.m, getArcaneRibbonTex(), 0x2dd4bf, 1.05, 4.2);
  }

  private castReturningVoidChakram(): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 1.5);
    const dir = target.clone().sub(from).normalize();
    this.spawnReturningVoidChakram(
      1,
      from,
      dir,
      () => new THREE.Vector3(this.world.camGroup.position.x, this.jy + 1.45, this.world.camGroup.position.z),
      this.lastCastId
    );
  }

  private getForbiddenContext(): ForbiddenSpellContext {
    return {
      world: this.world,
      camera: this.camera,
      stoneGeo: this.stoneGeo,
      fireGeo: this.fireGeo,
      iceGeo: this.iceGeo,
      sphereGeo: this.sphereGeo,
      addFx: (fn) => this.fx.push(fn),
      spark: (col, pos, vel, life, s) => this.spark(col, pos, vel, life, s),
      burst: (col, pos, n, sp, s) => this.burst(col, pos, n, sp, s),
      blast: (pos, col, dur, sz, flat) => this.blast(pos, col, dur, sz, flat),
      flashLight: (pos, col, intensity, dur, distance) => this.flashLight(pos, col, intensity, dur, distance),
      shakeCamera: (amount) => {
        this.shake = Math.max(this.shake, amount);
      },
      flashScreen: (color, opacity) => this.cb.onScreenFlash(color, opacity),
      popLabel: (amount, color, label, pos) => this.projectEnemyPop(amount, color, label, pos),
      hurt: (dmg, kind, color, castId, targetId, popPos, suppressHitFx) =>
        this.hurt(dmg, kind, color, castId, false, targetId, popPos, suppressHitFx),
      sameSide: (a, b) => this.sameSide(a, b),
      isMp: () => this.mode === 'multiplayer',
      isMpDead: () => this.isMpDead(),
      getActiveTargets: () =>
        this.getActiveTargets().map((gt) => ({
          id: gt.id,
          pos: gt.pos,
          height: gt.height,
        })),
      getLocalPlayerPos: () => this.world.camGroup.position,
      bindOfflineTargets: (durationSec) => {
        if (this.mode !== 'multiplayer') {
          this.holdT = Math.max(this.holdT, durationSec);
        }
      },
      applyOfflineStatus: (targetId, effect, durationSec, popPos) => {
        this.applyStatusAndReaction(targetId, effect, durationSec, popPos, undefined, 1.25);
      },
      spawnCrystalShatter: (x, y, z, col) => this.spawnBarrierShatter(x, y, z, col),
      spawnElementalGroundScar: (kind, x, z, radius) => this.spawnElementalGroundScar(kind, x, z, radius),
      healLocalOffline: (amount, color) => {
        this.healLocalPlayer(amount, color, 0.14);
      },
      addTimeZone: (x, z, r, own, remaining) => {
        this.timeZones.push({ x, z, r, own, remaining });
      },
      boostPlayerDash: (dir, speed, dur) => {
        this.dsh.t = Math.max(this.dsh.t, dur);
        this.dsh.x = dir.x * speed;
        this.dsh.z = dir.z * speed;
        this.dsh.up = false;
      },
      launchLocalPlayer: (vy) => {
        this.vy = Math.max(this.vy, vy);
      },
      vaporizeEnemyProjectilesInRadius: (own, center, radius, color) => {
        let count = 0;
        for (let i = this.proj.length - 1; i >= 0; i--) {
          const p = this.proj[i];
          if (this.sameSide(p.own, own)) continue;
          if (p.m.position.distanceTo(center) < radius) {
            count++;
            this.burst(color, p.m.position.clone(), 4, 4, 0.55);
            this.world.scene.remove(p.m);
            this.proj.splice(i, 1);
          }
        }
        return count;
      },
      pullEnemyProjectilesToward: (own, center, radius, killRadius, force, dt, color) => {
        for (let i = this.proj.length - 1; i >= 0; i--) {
          const p = this.proj[i];
          if (this.sameSide(p.own, own)) continue;
          const delta = center.clone().sub(p.m.position);
          const d = delta.length() || 1;
          if (d < radius) {
            p.v.addScaledVector(delta.divideScalar(d), force * dt);
            if (d < killRadius) {
              this.burst(color, p.m.position.clone(), 3, 3, 0.5);
              this.world.scene.remove(p.m);
              this.proj.splice(i, 1);
            }
          }
        }
      },
      pullOfflineTargetsToward: (center, radius, stopRadius, pullSpeed, dt) => {
        if (this.mode !== 'wave' && this.mode !== 'duel') return;
        for (const gt of this.getActiveTargets()) {
          const dx = center.x - gt.pos.x;
          const dz = center.z - gt.pos.z;
          const dd = Math.hypot(dx, dz);
          if (dd < radius && dd > stopRadius) {
            const step = Math.min(dd - stopRadius, pullSpeed * dt);
            gt.pos.x += (dx / dd) * step;
            gt.pos.z += (dz / dd) * step;
            const rr = Math.hypot(gt.pos.x, gt.pos.z);
            if (rr > 19.2) {
              gt.pos.x = (gt.pos.x / rr) * 19.2;
              gt.pos.z = (gt.pos.z / rr) * 19.2;
            }
          }
        }
      },
      spawnLightningArc: (getFrom, getTo, width, duration, colorOuter, colorCore) =>
        this.spawnLightningArc(getFrom, getTo, width, duration, colorOuter, colorCore),
      buildSwordMesh: (bladeCol, withStreak) => this.buildSwordMesh(bladeCol, withStreak),
      disposeSwordVisual: (root) => this.disposeSwordVisual(root),
      spawnStuckSword: (pos, dir, bladeCol, onGround, scale) =>
        this.spawnStuckSword(pos, dir, bladeCol, onGround, scale),
      destroyPropsInRadius: (center, radius, dir) => {
        for (const rock of this.world.arenaRocks) {
          if (rock.cutHeight > 0.3 && Math.hypot(rock.x - center.x, rock.z - center.z) < radius) {
            const actualCutY = this.world.sliceArenaRock(rock, 0.35 * rock.s);
            this.spawnSlicedRockHalves(rock, dir, actualCutY);
          }
        }
        for (const tree of this.world.arenaTrees) {
          if (tree.cutHeight > 0.4 && Math.hypot(tree.x - center.x, tree.z - center.z) < radius) {
            const actualCutY = this.world.sliceArenaTree(tree, 1.2 * tree.s);
            this.spawnSlicedTreeFall(tree, dir, actualCutY);
          }
        }
        for (const prop of this.world.arenaSmallProps) {
          if (prop.cutHeight > 0.2 && Math.hypot(prop.x - center.x, prop.z - center.z) < radius) {
            const actualCutY = this.world.sliceArenaSmallProp(prop, 0.3 * prop.s);
            this.spawnSlicedPropTop(prop, dir, actualCutY);
          }
        }
      },
      getLocalWandTip: () => this.world.tip.getWorldPosition(new THREE.Vector3()),
      getLocalAimDir: (from: THREE.Vector3) => {
        const d = this.aimT(from, 1.5).sub(from);
        return d.lengthSq() > 0.0001 ? d.normalize() : this.ad.clone();
      },
    };
  }

  private castForbiddenSpell(name: string): void {
    const from = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(from, 0);
    const dir = target.clone().sub(from);
    if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
    else dir.normalize();
    const forbBase = this.mode === 'practice' ? 2500 : 10000;
    const forbMult = this.mode === 'multiplayer' ? 1 : this.masteryBonuses.ultCooldownMult;
    this.forbiddenCdUntil = performance.now() + Math.round(forbBase * forbMult);
    spawnForbiddenSpell(
      this.getForbiddenContext(),
      name,
      1,
      from,
      dir,
      target,
      this.lastCastId,
      undefined,
      undefined,
      name === 'Inferno Drive'
        ? {
            skipForge: this.infernoDriveLaunchPos !== null,
            chargePower: this.infernoDriveChargePower,
            startPos: this.infernoDriveLaunchPos ?? undefined,
          }
        : undefined
    );
  }

  private spawnStoneShot(
    own: number,
    getBasePos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    getAimPoint: (fromPos: THREE.Vector3) => THREE.Vector3,
    castId = ''
  ): void {
    const pluckDur = 0.42;
    const throwAt = 0.56;

    const base0 = getBasePos();
    const yaw0 = getAnchorYaw();
    const cos0 = Math.cos(yaw0);
    const sin0 = Math.sin(yaw0);
    const lx0 = 1.45;
    const lz0 = -2.2;
    const gx0 = base0.x + lx0 * cos0 + lz0 * sin0;
    const gz0 = base0.z - lx0 * sin0 + lz0 * cos0;

    const boulderMat = new THREE.MeshStandardMaterial({
      map: getMagmaCrackTex(),
      color: 0xd6c7a9,
      emissive: 0xc2410c,
      emissiveIntensity: 0.45,
      roughness: 0.82,
      flatShading: true,
    });
    const boulderMesh = new THREE.Mesh(this.stoneGeo, boulderMat);
    boulderMesh.castShadow = true;
    boulderMesh.scale.setScalar(1.65);
    boulderMesh.position.set(gx0, -0.35, gz0);
    this.world.scene.add(boulderMesh);

    const groundRingMat = new THREE.MeshBasicMaterial({
      map: getShockRingTex(),
      color: 0xd97706,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRing = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), groundRingMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.set(gx0, 0.05, gz0);
    this.world.scene.add(groundRing);

    const windRingMat = createWindShearMaterial(0xe0f2fe, 0x38bdf8, 0.78);
    const windRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.055, 6, 26), windRingMat);
    windRing.rotation.x = Math.PI / 2;
    windRing.position.set(gx0, 0.15, gz0);
    this.world.scene.add(windRing);

    // Initial ground rupture FX
    this.flashLight(new THREE.Vector3(gx0, 0.6, gz0), 0xd97706, 7, 0.35, 11);
    this.blast(new THREE.Vector3(gx0, 0.12, gz0), 0xa3784a, 0.35, 2.2, true);
    this.burst(0x8a6d4c, new THREE.Vector3(gx0, 0.18, gz0), 8, 5.2, 0.75);
    this.burst(0xd6c7a9, new THREE.Vector3(gx0, 0.18, gz0), 5, 4.2, 0.55);

    const disposeStaging = (disposeBoulderMat: boolean) => {
      this.world.scene.remove(boulderMesh);
      this.world.scene.remove(groundRing);
      this.world.scene.remove(windRing);
      groundRing.geometry.dispose();
      groundRingMat.dispose();
      windRing.geometry.dispose();
      windRingMat.dispose();
      if (disposeBoulderMat) boulderMat.dispose();
    };

    let t0 = 0;
    let brokeFree = false;
    this.fx.push((dt) => {
      t0 += dt;
      if (this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        disposeStaging(true);
        return true;
      }

      const base = getBasePos();
      const yaw = getAnchorYaw();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const targetHoverY = Math.max(0, base.y) + 2.05;

      let px = gx0;
      let pz = gz0;
      let py = 0;

      if (t0 < pluckDur) {
        const p = Math.min(1, t0 / pluckDur);
        const lift = 1 - Math.pow(1 - p, 2.4);
        px = base.x + lx0 * cosY + lz0 * sinY;
        pz = base.z - lx0 * sinY + lz0 * cosY;
        py = -0.35 + (targetHoverY + 0.35) * lift;
        boulderMesh.rotation.x += dt * 3.5;
        boulderMesh.rotation.y += dt * 4.2;

        if (!brokeFree && t0 >= 0.12) {
          brokeFree = true;
          this.burst(0xbae6fd, new THREE.Vector3(px, 0.35, pz), 6, 4.8, 0.6);
          this.burst(0x8a6d4c, new THREE.Vector3(px, 0.25, pz), 6, 4.5, 0.65);
        }
      } else {
        const hp = Math.min(1, (t0 - pluckDur) / Math.max(0.01, throwAt - pluckDur));
        const windBack = Math.sin(hp * Math.PI * 0.5) * 0.55;
        const lz = lz0 + windBack;
        px = base.x + lx0 * cosY + lz * sinY;
        pz = base.z - lx0 * sinY + lz * cosY;
        py = targetHoverY + Math.sin(hp * Math.PI) * 0.18;
        boulderMesh.rotation.x += dt * 6.5;
        boulderMesh.rotation.y += dt * 7.5;
      }

      boulderMesh.position.set(px, py, pz);

      const gProgress = Math.min(1, t0 / throwAt);
      groundRing.scale.setScalar(0.65 + gProgress * 1.65);
      groundRingMat.opacity = Math.max(0, 0.8 * (1 - gProgress));

      windRing.position.set(px, Math.max(0.15, py), pz);
      windRing.rotation.x = Math.PI / 2 + Math.sin(t0 * 11) * 0.25;
      windRing.rotation.z += dt * 7.5;
      windRing.scale.setScalar(0.7 + gProgress * 0.45);
      windRingMat.uniforms.uOpacity.value = 0.78 * (0.4 + 0.6 * gProgress);

      if (t0 >= throwAt) {
        const launchPos = boulderMesh.position.clone();
        const aimPt = getAimPoint(launchPos);
        const dir = aimPt.clone().sub(launchPos);
        if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
        else dir.normalize();

        const rotSnapshot = boulderMesh.rotation.clone();
        disposeStaging(false);

        const pj = this.shoot(0xc49a6c, 1.65, launchPos, dir, 40, 40, own, this.world.earthTex, 'rock', castId);
        pj.m.geometry = this.stoneGeo;
        (pj.m.material as THREE.Material).dispose();
        pj.m.material = boulderMat;
        pj.m.castShadow = true;
        pj.m.rotation.copy(rotSnapshot);
        pj.m.scale.setScalar(1.65);
        pj.m.children.forEach((ch, idx) => {
          const sp = ch as THREE.Sprite;
          sp.scale.setScalar(idx === 0 ? 1.85 : 1.0);
          sp.material.opacity = idx === 0 ? 0.24 : 0.14;
        });
        pj.fullScaleImmediate = true;
        pj.disposeVisual = true;
        pj.hitRadius = 1.65;
        pj.popColor = '#d6c7a9';
        pj.cols = [0xc49a6c, 0xd6c7a9, 0x8a6d4c];
        pj.statusEffect = 'brittle';
        pj.extraStatusEffects = ['staggered'];
        pj.ori = false;

        this.tail(pj.m, getArcaneRibbonTex(), 0xd6c7a9, 0.56, 2.5);
        this.flashLight(launchPos, 0xbae6fd, 6.5, 0.25, 11);
        this.blast(launchPos, 0xbae6fd, 0.28, 1.9);
        this.burst(0xd6c7a9, launchPos, 8, 6.0, 0.7);
        if (own === 1) {
          this.recoil = Math.max(this.recoil, 0.48);
        }
        return true;
      }

      return false;
    });
  }

  private castStoneShot(): void {
    const cid = this.lastCastId;
    this.spawnStoneShot(
      1,
      () => new THREE.Vector3(this.world.camGroup.position.x, this.jy, this.world.camGroup.position.z),
      () => this.pyaw,
      (fromPos) => this.aimT(fromPos, 1.5),
      cid
    );
  }

  private spawnVoidGaleStance(
    own: number,
    getOrigin: () => THREE.Vector3,
    getAnchorPos: () => THREE.Vector3,
    getAnchorYaw: () => number,
    getAimPoint: (fromPos: THREE.Vector3) => THREE.Vector3,
    castId = '',
    onExpire?: () => void
  ): {
    castId: string;
    remaining: number;
    triggerSlice: (slashIdx: number, aimOverride?: THREE.Vector3) => void;
    transformToCleave: (targetOrigin: THREE.Vector3) => void;
    setCleaveCharge: (progress: number) => void;
    cancel: () => void;
  } {
    const tilts = [-0.42, 0.42, 0.06];
    const chargeHoldDuration = 11.0;

    interface ChargeSigil {
      mesh: THREE.Mesh;
      halo: THREE.Sprite;
      angleOffset: number;
      used: boolean;
    }

    const charges: ChargeSigil[] = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: getArcaneRibbonTex(),
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.voidCrescentGeo, mat);
      mesh.scale.setScalar(0.26);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getAttackFlareTex(),
          color: 0x93e5ff,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.setScalar(1.9);
      mesh.add(halo);
      this.world.scene.add(mesh);
      charges.push({
        mesh,
        halo,
        angleOffset: (i / 3) * Math.PI * 2,
        used: false,
      });
    }

    const disposeCharge = (c: ChargeSigil) => {
      if (c.used) return;
      c.used = true;
      this.world.scene.remove(c.mesh);
      (c.mesh.material as THREE.Material).dispose();
      c.halo.material.dispose();
    };

    const disposeAllCharges = () => {
      charges.forEach(disposeCharge);
    };

    let closed = false;
    let remainingCount = 3;
    let cleaveChargeLevel = 0;
    let orbitAngle = 0;
    const voidColor = new THREE.Color(0xa78bfa);
    const cleaveColor = new THREE.Color(0xef4444);
    const voidHaloColor = new THREE.Color(0x93e5ff);
    const cleaveHaloColor = new THREE.Color(0xfca5a5);

    const setCleaveCharge = (progress: number) => {
      if (closed) return;
      cleaveChargeLevel = Math.max(0, Math.min(1, progress));
      for (let i = 0; i < charges.length; i++) {
        const c = charges[i];
        if (c.used) continue;
        const mat = c.mesh.material as THREE.MeshBasicMaterial;
        mat.color.copy(voidColor).lerp(cleaveColor, cleaveChargeLevel);
        c.halo.material.color.copy(voidHaloColor).lerp(cleaveHaloColor, cleaveChargeLevel);
        c.mesh.scale.setScalar(0.26 + cleaveChargeLevel * 0.14);
      }
    };

    const fireDismantle = (slashIdx: number, aimOverride?: THREE.Vector3) => {
      if (closed) return;
      const clampedIdx = Math.max(0, Math.min(2, slashIdx));
      if (!charges[clampedIdx].used) {
        this.burst(0xc084fc, charges[clampedIdx].mesh.position, 4, 4, 0.45);
        disposeCharge(charges[clampedIdx]);
      } else {
        const nextUnused = charges.find((c) => !c.used);
        if (nextUnused) disposeCharge(nextUnused);
      }

      remainingCount = Math.max(0, remainingCount - 1);
      if (remainingCount <= 0) closed = true;

      const origin = getOrigin();
      const aimPt = aimOverride ? aimOverride.clone() : getAimPoint(origin);
      const dir = aimPt.clone().sub(origin);
      if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
      else dir.normalize();

      // Razor-sharp compact Dismantle void slash that slices through anything
      const pj = this.shoot(0xa78bfa, 0.72, origin, dir, 44, 13, own, null, 'default', castId);
      pj.m.geometry = this.voidCrescentGeo;
      (pj.m.material as THREE.Material).dispose();
      pj.m.material = createWindShearMaterial(0xf5f3ff, 0x6d28d9, 0.94);

      const innerEdge = new THREE.Mesh(
        this.voidCrescentGeo,
        createFresnelPlasmaMaterial(0x6d28d9, 0xf5f3ff, 0.85, 1.5, true)
      );
      innerEdge.scale.set(0.95, 0.72, 0.95);

      const windHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getAttackFlareTex(),
          color: 0x93e5ff,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      windHalo.scale.set(2.8, 1.25, 1);
      windHalo.position.set(0, 0, 0.72);
      pj.m.add(innerEdge, windHalo);

      pj.m.scale.setScalar(0.72);
      pj.m.lookAt(origin.clone().add(dir));
      pj.ori = true;
      pj.spin = tilts[clampedIdx];
      pj.sr = 0;
      pj.m.rotateZ(pj.spin);
      pj.life = 1.65;
      pj.fullScaleImmediate = true;
      pj.disposeVisual = true;
      pj.sliceThrough = true;
      pj.slicedTarget = false;
      pj.hitRadius = 1.65;
      pj.popColor = '#c084fc';
      pj.cols = [0xa78bfa, 0x6d28d9, 0xf5f3ff];
      pj.statusEffect = 'bleed';
      pj.extraStatusEffects = ['marked'];
      this.addSpeedLineTrail(pj.m, 0xc084fc, 2.8, 0.48);
      this.flashLight(origin, 0xa78bfa, 5.5, 0.18, 10);
      this.blast(origin, 0xc084fc, 0.16, 1.25);

      if (own === 1) {
        sound.playVoidSlash(clampedIdx);
      } else {
        const { pan, scale } = this.remotePan(origin);
        sound.playVoidSlash(clampedIdx, pan, scale * 0.85);
      }
    };

    const transformToCleave = (targetOrigin: THREE.Vector3) => {
      if (closed) return;
      closed = true;
      remainingCount = 0;
      for (let i = 0; i < charges.length; i++) {
        const c = charges[i];
        if (!c.used) {
          const p = c.mesh.position.clone();
          const toOrigin = targetOrigin.clone().sub(p);
          const dist = Math.max(0.1, toOrigin.length());
          toOrigin.normalize();
          for (let k = 0; k < 4; k++) {
            this.spark(k % 2 ? 0xef4444 : 0xfef2f2, p.clone(), toOrigin.clone().multiplyScalar(dist * 3.8 + k * 2), 0.28, 0.65);
          }
          this.blast(p, 0xef4444, 0.22, 1.4);
          disposeCharge(c);
        }
      }
    };

    const cancel = () => {
      if (closed) return;
      closed = true;
      disposeAllCharges();
    };

    let t0 = 0;
    this.fx.push((dt) => {
      t0 += dt;
      orbitAngle += dt * (3.1 + cleaveChargeLevel * 4.7);
      if (closed || this.destroyed || (own === 1 && !this.run && this.mode !== 'multiplayer')) {
        disposeAllCharges();
        return true;
      }

      const anchor = getAnchorPos();
      const yaw = getAnchorYaw();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const baseY = own === 1 ? anchor.y + 0.35 : anchor.y + 1.85;
      const orbitR = 1.05 - cleaveChargeLevel * 0.35;

      for (let i = 0; i < charges.length; i++) {
        const c = charges[i];
        if (c.used) continue;
        const a = orbitAngle + c.angleOffset;
        const lx = Math.cos(a) * orbitR;
        const lz = Math.sin(a) * orbitR - 0.3;
        const px = anchor.x + lx * cosY + lz * sinY;
        const pz = anchor.z - lx * sinY + lz * cosY;
        c.mesh.position.set(px, baseY + Math.sin(a * 1.8) * 0.14, pz);
        c.mesh.rotation.set(0.35, -a, tilts[i]);
      }

      if (t0 >= chargeHoldDuration) {
        closed = true;
        disposeAllCharges();
        if (onExpire) onExpire();
        return true;
      }
      return false;
    });

    return {
      castId,
      remaining: 3,
      triggerSlice: fireDismantle,
      transformToCleave,
      setCleaveCharge,
      cancel,
    };
  }

  private fireVoidGaleSlice(): void {
    const stance = this.localVoidGale;
    if (!stance || stance.remaining <= 0) return;
    if (this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended')) return;

    const slashIdx = 3 - stance.remaining;
    stance.remaining -= 1;
    if (stance.remaining <= 0) {
      this.localVoidGale = null;
    }

    this.lastCastId = stance.castId;
    const sliceTier = stance.remaining <= 0 ? 3 : 2;
    this.recoil = Math.max(this.recoil, sliceTier === 3 ? 0.65 : 0.4);
    this.castThrust = Math.max(this.castThrust, sliceTier === 3 ? 0.95 : 0.72);
    this.spawnWandCastEffect('Void gale', sliceTier);
    this.shake = Math.max(this.shake, sliceTier === 3 ? 0.22 : 0.1);
    if (sliceTier === 3) {
      this.castFovKick = Math.max(this.castFovKick, 2.5);
    }

    const origin = this.world.tip.getWorldPosition(new THREE.Vector3());
    const target = this.aimT(origin, 1.5);
    const dir = target.clone().sub(origin);
    if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
    else dir.normalize();

    if (this.mode === 'multiplayer') {
      this.sendWs({
        type: 'void_slice',
        castId: stance.castId,
        slashIdx,
        origin: { x: origin.x, y: origin.y, z: origin.z },
        dir: { x: dir.x, y: dir.y, z: dir.z },
        target: { x: target.x, y: target.y, z: target.z },
      });
    }

    stance.triggerSlice(slashIdx, target);
    this.scheduleEchoFollowUp('Void gale');
    this.say(stance.remaining > 0 ? `Dismantle! (${stance.remaining} left)` : 'Dismantle!');
    this.emitHud();
  }

  private castVoidGale(): void {
    const cid = this.lastCastId;
    if (this.localVoidGale) {
      this.localVoidGale.cancel();
      this.localVoidGale = null;
    }
    const stance = this.spawnVoidGaleStance(
      1,
      () => this.world.tip.getWorldPosition(new THREE.Vector3()),
      () => this.world.camGroup.position,
      () => this.pyaw,
      (fromPos) => this.aimT(fromPos, 1.5),
      cid,
      () => {
        if (this.localVoidGale === stance) {
          this.localVoidGale = null;
          this.say('Void gale faded');
          this.emitHud();
        }
      }
    );
    this.localVoidGale = stance;
    this.emitHud();
  }

  private spawnGroundCleaveScar(x: number, z: number, yaw: number, length = 3.0, width = 0.72): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0.055, z);
    grp.rotation.y = yaw;

    const trenchMat = new THREE.MeshBasicMaterial({
      map: getMagmaCrackTex(),
      color: 0x260909,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const trench = new THREE.Mesh(new THREE.PlaneGeometry(width, length), trenchMat);
    trench.rotation.x = -Math.PI / 2;

    const fissureMat = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xef4444,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const fissure = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.42, length * 0.94), fissureMat);
    fissure.rotation.x = -Math.PI / 2;
    fissure.position.y = 0.012;

    grp.add(trench, fissure);
    this.world.scene.add(grp);

    for (let k = 0; k < 5; k++) {
      const v = new THREE.Vector3((rnd() - 0.5) * 6.5, 2.2 + rnd() * 5.0, (rnd() - 0.5) * 6.5);
      this.spark(k % 2 ? 0xef4444 : 0x6b5238, new THREE.Vector3(x + (rnd() - 0.5) * 0.8, 0.18, z + (rnd() - 0.5) * 0.8), v, 0.55 + rnd() * 0.25, 0.7);
    }

    let age = 0;
    const maxAge = 6.0;
    this.fx.push((dt) => {
      age += dt;
      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(grp);
        trench.geometry.dispose();
        trenchMat.dispose();
        fissure.geometry.dispose();
        fissureMat.dispose();
        return true;
      }
      const glowPulse = 0.72 + Math.sin(age * 9) * 0.16;
      const fade = Math.max(0, Math.min(1, (maxAge - age) / 1.4));
      trenchMat.opacity = 0.9 * fade;
      fissureMat.opacity = glowPulse * fade;
      return false;
    });
  }

  private spawnCutSeam(x: number, y: number, z: number, rx: number, rz: number, yaw = 0, isBox = false, duration = 4.2): void {
    const geo = isBox ? new THREE.PlaneGeometry(rx, rz) : new THREE.CircleGeometry(Math.max(rx, rz), 16);
    const mat = new THREE.MeshBasicMaterial({
      map: getMagmaCrackTex(),
      color: 0xef4444,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.015, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.rotation.x = -Math.PI / 2;
    this.world.scene.add(mesh);

    let age = 0;
    this.fx.push((dt) => {
      age += dt;
      if (age >= duration || this.destroyed) {
        this.world.scene.remove(mesh);
        geo.dispose();
        mat.dispose();
        return true;
      }
      const fade = Math.max(0, Math.min(1, (duration - age) / 1.2));
      mat.opacity = (0.75 + Math.sin(age * 10) * 0.18) * fade;
      return false;
    });
  }

  private spawnSlicedRockHalves(rock: ArenaRockData, dir: THREE.Vector3, cutY?: number): void {
    const slashHoriz = new THREE.Vector3(dir.x, 0, dir.z);
    if (slashHoriz.lengthSq() < 0.001) slashHoriz.set(0, 0, 1);
    else slashHoriz.normalize();
    const perp = new THREE.Vector3(-slashHoriz.z, 0, slashHoriz.x);

    const actualCutY = cutY ?? rock.s * 0.22;
    const isLowSplit = actualCutY <= 0.28 * rock.s;
    const origin = new THREE.Vector3(rock.x, actualCutY, rock.z);
    this.blast(origin, 0xef4444, 0.3, Math.max(1.8, rock.s * 2.5));
    this.burst(0x7c7a72, origin, 10, 7.5, 0.9);
    this.burst(0xef4444, origin, 6, 6.0, 0.75);

    if (!isLowSplit) {
      this.spawnCutSeam(rock.x, actualCutY, rock.z, rock.s * 0.75, rock.s * 0.75, 0, false, 4.0);
    }

    const sides = isLowSplit ? [-1, 1] : [1];
    const halves = sides.map((side) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x6b6b66,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.45,
        flatShading: true,
        roughness: 0.9,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.stoneGeo, mat);
      const topFrac = isLowSplit ? 1 : Math.max(0.35, 1 - actualCutY / (rock.s * 1.1));
      mesh.position.set(rock.x + (isLowSplit ? perp.x * side * 0.25 : 0), actualCutY + 0.14, rock.z + (isLowSplit ? perp.z * side * 0.25 : 0));
      mesh.scale.set(rock.s * 1.85, rock.s * 1.35 * topFrac, rock.s * 1.45);
      mesh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      this.world.scene.add(mesh);
      const vel = perp
        .clone()
        .multiplyScalar(isLowSplit ? side * (4.2 + rnd() * 2.2) : (rnd() - 0.5) * 2.8)
        .addScaledVector(slashHoriz, isLowSplit ? 2.5 : 5.2)
        .add(new THREE.Vector3(0, 3.0 + rnd() * 1.5, 0));
      return { mesh, mat, vel };
    });

    let age = 0;
    const maxAge = 2.4;
    this.fx.push((dt) => {
      age += dt;
      for (const h of halves) {
        h.vel.y -= 18 * dt;
        h.mesh.position.addScaledVector(h.vel, dt);
        if (h.mesh.position.y < rock.s * 0.25) {
          h.mesh.position.y = rock.s * 0.25;
          h.vel.y *= -0.25;
          h.vel.x *= 0.72;
          h.vel.z *= 0.72;
        }
        h.mesh.rotation.x += dt * 4.5;
        h.mesh.rotation.z += dt * 3.5;
        if (age > 1.5) {
          const fade = Math.max(0.01, (maxAge - age) / (maxAge - 1.5));
          h.mat.opacity = fade;
          h.mesh.scale.multiplyScalar(1 - dt * 0.5);
        }
      }
      if (age >= maxAge || this.destroyed) {
        for (const h of halves) {
          this.world.scene.remove(h.mesh);
          h.mat.dispose();
        }
        return true;
      }
      return false;
    });
  }

  private spawnSlicedPillarTop(q: PillarEntry, dir: THREE.Vector3, cutY: number, topH: number): void {
    const slashH = new THREE.Vector3(dir.x, 0, dir.z);
    if (slashH.lengthSq() < 0.001) slashH.set(0, 0, -1);
    else slashH.normalize();

    const pos = new THREE.Vector3(q.x, cutY, q.z);
    this.blast(pos, 0xef4444, 0.34, 2.8);
    this.burst(0xd6c7a9, pos, 10, 7, 0.9);
    this.burst(0xef4444, pos, 6, 6, 0.75);

    const mat = new THREE.MeshStandardMaterial({
      map: this.world.stoneTex,
      roughness: 0.9,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x9a9a92,
      flatShading: true,
      transparent: true,
      opacity: 1,
    });
    const h = Math.max(0.35, topH);
    const geo = new THREE.BoxGeometry(1.8, h, 0.9);
    const capGeo = new THREE.BoxGeometry(2.05, 0.2, 1.15);
    const slab = new THREE.Mesh(geo, mat);
    slab.position.set(q.x, cutY + h / 2, q.z);
    slab.rotation.y = q.a;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = h / 2;
    slab.add(cap);
    this.world.scene.add(slab);

    const vel = slashH.clone().multiplyScalar(5.8).add(new THREE.Vector3((rnd() - 0.5) * 2.4, 3.2, (rnd() - 0.5) * 2.4));
    let age = 0;
    const maxAge = 2.6;
    this.fx.push((dt) => {
      age += dt;
      vel.y -= 18 * dt;
      slab.position.addScaledVector(vel, dt);
      slab.rotation.x += dt * 3.8;
      slab.rotation.z += dt * 2.6;
      if (slab.position.y < h * 0.35) {
        slab.position.y = h * 0.35;
        vel.y *= -0.22;
        vel.x *= 0.7;
        vel.z *= 0.7;
      }
      if (age > 1.7) {
        const fade = Math.max(0.01, (maxAge - age) / (maxAge - 1.7));
        mat.opacity = fade;
        capMat.opacity = fade;
      }
      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(slab);
        geo.dispose();
        capGeo.dispose();
        mat.dispose();
        capMat.dispose();
        return true;
      }
      return false;
    });
  }

  private spawnSlicedPropTop(prop: ArenaSmallPropData, dir: THREE.Vector3, cutY: number): void {
    const slashH = new THREE.Vector3(dir.x, 0, dir.z);
    if (slashH.lengthSq() < 0.001) slashH.set(0, 0, -1);
    else slashH.normalize();

    const pos = new THREE.Vector3(prop.x, cutY, prop.z);
    this.blast(pos, 0xef4444, 0.25, 1.8);
    this.burst(prop.col, pos, 8, 6.5, 0.85);
    this.spawnCutSeam(prop.x, cutY, prop.z, prop.s * 0.72, prop.s * 0.72, 0, prop.kind === 'crate', 3.6);

    const mat = new THREE.MeshStandardMaterial({
      color: prop.col,
      flatShading: true,
      roughness: 0.9,
      transparent: true,
      opacity: 1,
    });
    const sz = Math.max(0.28, prop.s * 0.7);
    const geo = prop.kind === 'bush' ? new THREE.IcosahedronGeometry(sz, 0) : new THREE.BoxGeometry(sz * 1.2, sz * 0.75, sz * 1.2);
    const piece = new THREE.Mesh(geo, mat);
    piece.position.set(prop.x, cutY + sz * 0.35, prop.z);
    this.world.scene.add(piece);

    const vel = slashH.clone().multiplyScalar(5.0).add(new THREE.Vector3((rnd() - 0.5) * 2.5, 3.1, (rnd() - 0.5) * 2.5));
    let age = 0;
    const maxAge = 2.0;
    this.fx.push((dt) => {
      age += dt;
      vel.y -= 18 * dt;
      piece.position.addScaledVector(vel, dt);
      piece.rotation.x += dt * 5;
      piece.rotation.z += dt * 4;
      if (piece.position.y < sz * 0.35) {
        piece.position.y = sz * 0.35;
        vel.y *= -0.25;
        vel.x *= 0.7;
        vel.z *= 0.7;
      }
      if (age > 1.25) {
        mat.opacity = Math.max(0.01, (maxAge - age) / (maxAge - 1.25));
      }
      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(piece);
        geo.dispose();
        mat.dispose();
        return true;
      }
      return false;
    });
  }

  private spawnSlicedTreeFall(tree: ArenaTreeData, dir: THREE.Vector3, hitY?: number): void {
    const cutY = hitY ?? (tree.kind === 'pine' ? 1.45 : 1.15) * tree.s;
    const cutLocalY = cutY / tree.s;
    const cutPos = new THREE.Vector3(tree.x, cutY, tree.z);
    this.blast(cutPos, 0xef4444, 0.34, 2.6 * tree.s);
    this.burst(0x4a3322, cutPos, 8, 7.0, 0.9);
    this.burst(0x3f8a45, cutPos, 10, 7.5, 0.95);
    this.burst(0xef4444, cutPos, 6, 6.0, 0.8);

    const maxTrunkLocal = tree.kind === 'pine' ? 4.6 : 3.2;
    if (cutLocalY <= maxTrunkLocal + 0.35) {
      const trunkR = Math.max(0.14, (tree.kind === 'pine' ? 0.34 - (cutLocalY / 4.6) * 0.2 : 0.45 - (cutLocalY / 3.2) * 0.15) * tree.s);
      this.spawnCutSeam(tree.x, cutY, tree.z, trunkR, trunkR, 0, false, 4.5);
    } else {
      this.spawnCutSeam(tree.x, cutY, tree.z, 0.45 * tree.s, 0.45 * tree.s, 0, false, 4.0);
    }

    const fallPivot = new THREE.Group();
    fallPivot.position.set(tree.x, cutY, tree.z);

    const barkMat = new THREE.MeshStandardMaterial({ map: this.world.barkTex, roughness: 0.95, transparent: true, opacity: 1 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: tree.kind === 'pine' ? 0x2d6b34 : 0x3b8a36,
      flatShading: true,
      roughness: 0.88,
      transparent: true,
      opacity: 1,
    });
    const seamMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });

    const disposables: { g: THREE.BufferGeometry }[] = [];

    const seamR = Math.max(0.15, (tree.kind === 'pine' ? 0.32 : 0.38) * tree.s * Math.max(0.45, 1 - cutLocalY / 8));
    const seam = new THREE.Mesh(new THREE.CircleGeometry(seamR, 14), seamMat);
    seam.rotation.x = Math.PI / 2;
    fallPivot.add(seam);
    disposables.push({ g: seam.geometry });

    if (cutLocalY < maxTrunkLocal - 0.1) {
      const remTrunkH = (maxTrunkLocal - cutLocalY) * tree.s;
      const botR = Math.max(0.14, (tree.kind === 'pine' ? 0.34 - (cutLocalY / 4.6) * 0.2 : 0.42 - (cutLocalY / 3.2) * 0.12) * tree.s);
      const topR = (tree.kind === 'pine' ? 0.12 : 0.28) * tree.s;
      const trunkGeo = new THREE.CylinderGeometry(topR, botR, remTrunkH, 10).translate(0, remTrunkH / 2, 0);
      const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
      fallPivot.add(trunkMesh);
      disposables.push({ g: trunkGeo });
    }

    let addedCrown = false;
    if (tree.kind === 'pine') {
      const tiers = [
        [2.5, 2.2, 2.6],
        [2.1, 2.0, 3.9],
        [1.7, 1.8, 5.1],
        [1.3, 1.6, 6.2],
        [0.9, 1.5, 7.1],
      ];
      tiers.forEach(([r, h, y]) => {
        if (y >= cutLocalY - 0.15) {
          addedCrown = true;
          const cg = new THREE.ConeGeometry(r * tree.s, h * tree.s, 10);
          const cm = new THREE.Mesh(cg, leafMat);
          cm.position.y = Math.max(0.25 * tree.s, (y - cutLocalY) * tree.s);
          fallPivot.add(cm);
          disposables.push({ g: cg });
        }
      });
      if (!addedCrown) {
        const cg = new THREE.ConeGeometry(0.9 * tree.s, 1.4 * tree.s, 10);
        const cm = new THREE.Mesh(cg, leafMat);
        cm.position.y = 0.55 * tree.s;
        fallPivot.add(cm);
        disposables.push({ g: cg });
      }
    } else {
      if (cutLocalY < 2.65) {
        [0.7, -0.8].forEach((ang) => {
          const brG = new THREE.CylinderGeometry(0.1 * tree.s, 0.17 * tree.s, 1.6 * tree.s, 7).translate(0, 0.8 * tree.s, 0);
          const brM = new THREE.Mesh(brG, barkMat);
          brM.position.y = Math.max(0.1, (2.2 - cutLocalY) * tree.s);
          brM.rotation.set(0, ang * 2, ang);
          fallPivot.add(brM);
          disposables.push({ g: brG });
        });
      }
      const blobs = [
        [0, 4.6, 0, 2.1],
        [1.6, 4.1, 0.4, 1.5],
        [-1.5, 4.2, -0.5, 1.6],
        [0.3, 5.5, 0.2, 1.5],
        [-0.4, 4.0, 1.5, 1.4],
        [0.5, 4.2, -1.5, 1.5],
      ];
      blobs.forEach(([bx, by, bz, r]) => {
        if (by >= cutLocalY - 0.25) {
          addedCrown = true;
          const lg = new THREE.IcosahedronGeometry(r * tree.s, 1);
          const lm = new THREE.Mesh(lg, leafMat);
          lm.position.set(bx * tree.s, Math.max(0.25 * tree.s, (by - cutLocalY) * tree.s), bz * tree.s);
          lm.scale.y = 0.85;
          fallPivot.add(lm);
          disposables.push({ g: lg });
        }
      });
      if (!addedCrown) {
        const lg = new THREE.IcosahedronGeometry(1.3 * tree.s, 1);
        const lm = new THREE.Mesh(lg, leafMat);
        lm.position.y = 0.55 * tree.s;
        fallPivot.add(lm);
        disposables.push({ g: lg });
      }
    }

    this.world.scene.add(fallPivot);

    // Determine sideways/forward topple axis perpendicular to slash direction
    const slashH = new THREE.Vector3(dir.x, 0, dir.z);
    if (slashH.lengthSq() < 0.001) slashH.set(0, 0, -1);
    else slashH.normalize();
    const fallDir = slashH.clone().add(new THREE.Vector3(-slashH.z * 0.65, 0, slashH.x * 0.65)).normalize();
    const fallAxis = new THREE.Vector3(fallDir.z, 0, -fallDir.x).normalize();

    let age = 0;
    let ang = 0;
    let angVel = 0.45;
    let landed = false;
    const maxAge = 3.8;
    const tmpQ = new THREE.Quaternion();
    const dropSpan = Math.max(1.2, (tree.kind === 'pine' ? 5.2 : 4.2) * tree.s - cutY * 0.45);
    const fallSpeedBias = cutLocalY >= maxTrunkLocal ? 2.2 : 0;

    this.fx.push((dt) => {
      age += dt;
      if (!landed) {
        angVel += dt * (4.4 + fallSpeedBias);
        ang += angVel * dt;
        if (cutLocalY > maxTrunkLocal * 0.9) {
          fallPivot.position.y = Math.max(0.45, fallPivot.position.y - dt * 5.2 * (ang / (Math.PI * 0.5)));
          fallPivot.position.x += fallDir.x * dt * 2.2;
          fallPivot.position.z += fallDir.z * dt * 2.2;
        }
        if (ang >= Math.PI * 0.48) {
          ang = Math.PI * 0.48;
          landed = true;
          const thudPos = new THREE.Vector3(
            fallPivot.position.x + fallDir.x * dropSpan * 0.65,
            0.35,
            fallPivot.position.z + fallDir.z * dropSpan * 0.65
          );
          this.burst(0x3f8a45, thudPos, 10, 6.5, 0.9);
          this.burst(0x6b5238, thudPos, 6, 5.0, 0.8);
        }
        tmpQ.setFromAxisAngle(fallAxis, ang);
        fallPivot.quaternion.copy(tmpQ);
      } else if (age > 2.4) {
        const fade = Math.max(0.01, (maxAge - age) / (maxAge - 2.4));
        barkMat.opacity = fade;
        leafMat.opacity = fade;
        seamMat.opacity = 0.9 * fade;
        fallPivot.position.y -= dt * 0.45;
      }

      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(fallPivot);
        disposables.forEach((d) => d.g.dispose());
        barkMat.dispose();
        leafMat.dispose();
        seamMat.dispose();
        return true;
      }
      return false;
    });
  }

  private spawnCleaveSlice(own: number, origin: THREE.Vector3, dir: THREE.Vector3, castId = '', chargePower = 0): void {
    const cp = Math.max(0, Math.min(1, chargePower));
    const sliceScale = 1.55 * (1 + cp * 0.28);
    const dmg = Math.round(52 + cp * 16);
    const pj = this.shoot(0xef4444, sliceScale, origin, dir, 46, dmg, own, null, 'fire', castId);
    pj.m.geometry = this.voidCrescentGeo;
    (pj.m.material as THREE.Material).dispose();
    pj.m.material = createFresnelPlasmaMaterial(0xb91c1c, 0xfef2f2, 0.96, 1.45, true);

    const coreBlade = new THREE.Mesh(
      this.voidCrescentGeo,
      new THREE.MeshBasicMaterial({
        map: getArcaneRibbonTex(),
        color: 0xfef2f2,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    coreBlade.scale.set(0.94, 0.7, 0.94);

    const outerCrimsonArc = new THREE.Mesh(
      this.voidCrescentGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7f1d1d,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    outerCrimsonArc.scale.set(1.16, 1.1, 1.18);
    outerCrimsonArc.position.z = -0.18;

    const windGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0xef4444,
        transparent: true,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    windGlow.scale.set(3.8, 1.65, 1);
    windGlow.position.set(0, 0, 0.7);

    const razorGlow = this.world.glowSprite(0xfca5a5, 0.65);
    razorGlow.scale.set(2.4, 0.85, 1);
    razorGlow.position.set(0, 0, 0.85);

    pj.m.add(coreBlade, outerCrimsonArc, windGlow, razorGlow);

    pj.m.scale.setScalar(sliceScale);
    pj.m.lookAt(origin.clone().add(dir));
    pj.ori = true;
    pj.spin = -0.32;
    pj.sr = 0;
    pj.m.rotateZ(pj.spin);
    pj.life = 2.0;
    pj.fullScaleImmediate = true;
    pj.disposeVisual = true;
    pj.sliceThrough = true;
    pj.slicedTarget = false;
    pj.isCleave = true;
    pj.cleaveDistSinceScar = 0;
    pj.hitRadius = 2.35 + cp * 0.45;
    pj.popColor = '#ef4444';
    pj.cols = [0xef4444, 0xdc2626, 0xfef2f2, 0x7f1d1d];
    this.addSpeedLineTrail(pj.m, 0xef4444, 3.6, 0.65);

    this.flashLight(origin, 0xef4444, 9.5, 0.3, 14);
    this.blast(origin, 0xef4444, 0.28, 2.6 + cp * 0.6);
    this.blast(origin, 0x7f1d1d, 0.35, 3.2 + cp * 0.7);
    this.burst(0xef4444, origin, 10, 7.5, 0.85);
  }

  private castCleave(): void {
    const cid = this.lastCastId;
    const origin = this.world.tip.getWorldPosition(new THREE.Vector3());
    if (this.localVoidGale) {
      this.localVoidGale.transformToCleave(origin);
      this.localVoidGale = null;
    }
    const target = this.aimT(origin, 1.5);
    const dir = target.sub(origin);
    if (dir.lengthSq() < 0.0001) dir.copy(this.ad);
    else dir.normalize();

    this.recoil = Math.max(this.recoil, 0.9);
    this.shake = Math.max(this.shake, 0.26);
    this.cb.onScreenFlash('#ef4444', 0.16);
    this.spawnCleaveSlice(1, origin, dir, cid, this.cleaveChargePower);
    this.emitHud();
  }

  private spawnCleaveFinisher(targetPos: THREE.Vector3, dir: THREE.Vector3, dmg = 0): void {
    const hitCenter = new THREE.Vector3(targetPos.x, Math.max(0, targetPos.y) + 1.65, targetPos.z);
    const slashDir = dir.clone();
    if (slashDir.lengthSq() < 0.001) slashDir.set(0, 0, -1);
    else slashDir.normalize();

    sound.playCleaveFinisher();
    this.finisherSlowMo = 0.72;
    this.shake = Math.max(this.shake, 0.48);
    this.cb.onScreenFlash('#ef4444', 0.36);
    this.say('CLEAVE FINISHER!', 1500);
    this.projectEnemyPop(dmg, '#ef4444', 'CLEAVE FINISHER!', hitCenter);

    // Ground scar + crimson shockwaves & bursts
    const scarYaw = Math.atan2(slashDir.x, slashDir.z);
    this.spawnGroundCleaveScar(hitCenter.x, hitCenter.z, scarYaw + 0.55, 7.6, 1.5);
    this.spawnGroundCleaveScar(hitCenter.x, hitCenter.z, scarYaw - 0.55, 7.6, 1.5);
    this.flashLight(hitCenter, 0xef4444, 16, 0.58, 24);
    this.blast(new THREE.Vector3(hitCenter.x, 0.12, hitCenter.z), 0xef4444, 0.72, 7.8, true);
    this.blast(new THREE.Vector3(hitCenter.x, 0.16, hitCenter.z), 0x7f1d1d, 0.9, 9.6, true);
    this.burst(0xef4444, hitCenter, 22, 13.5, 1.15);
    this.burst(0xfef2f2, hitCenter, 12, 10.5, 0.9);

    // Twin intersecting colossal crimson X-crescent slashes
    const makeSlashArm = (roll: number) => {
      const grp = new THREE.Group();
      grp.position.copy(hitCenter);
      grp.lookAt(hitCenter.clone().add(slashDir));
      grp.rotateZ(roll);

      const outerMat = createFresnelPlasmaMaterial(0xdc2626, 0xfca5a5, 0.96, 1.4, true);
      const coreMat = new THREE.MeshBasicMaterial({
        map: getArcaneRibbonTex(),
        color: 0xfef2f2,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const outer = new THREE.Mesh(this.voidCrescentGeo, outerMat);
      const core = new THREE.Mesh(this.voidCrescentGeo, coreMat);
      core.scale.set(0.95, 0.65, 0.95);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getAttackFlareTex(),
          color: 0xef4444,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.scale.set(4.8, 1.85, 1);
      grp.add(outer, core, glow);
      this.world.scene.add(grp);
      return { grp, outerMat, coreMat, glow };
    };

    const armA = makeSlashArm(0.66);
    const armB = makeSlashArm(-0.66);

    // Towering vertical crimson sky-bisecting rift
    const riftGeo = new THREE.PlaneGeometry(1.65, 16.5);
    const riftMatA = createEnergyBeamMaterial(0xfef2f2, 0xef4444, 0.92);
    const riftMatB = new THREE.MeshBasicMaterial({
      map: getArcaneRibbonTex(),
      color: 0xfef2f2,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const riftGrp = new THREE.Group();
    riftGrp.position.set(hitCenter.x, Math.max(0, targetPos.y) + 7.8, hitCenter.z);
    const r1 = new THREE.Mesh(riftGeo, riftMatA);
    r1.rotation.y = scarYaw;
    const r2 = new THREE.Mesh(riftGeo, riftMatB);
    r2.rotation.y = scarYaw + Math.PI * 0.5;
    r2.scale.x = 0.48;
    riftGrp.add(r1, r2);
    this.world.scene.add(riftGrp);

    let age = 0;
    const maxAge = 1.35;
    this.fx.push((dt) => {
      age += dt;
      const k = Math.min(1, age / 0.85);
      const easeOut = 1 - Math.pow(1 - k, 3);
      const scaleA = 1.9 + easeOut * 2.5;
      armA.grp.scale.setScalar(scaleA);
      armA.grp.position.copy(hitCenter).addScaledVector(slashDir, -1.8 + k * 4.4);
      armA.outerMat.uniforms.uOpacity.value = 0.96 * Math.max(0, 1 - Math.max(0, age - 0.25) / 0.72);
      armA.coreMat.opacity = 0.98 * Math.max(0, 1 - Math.max(0, age - 0.2) / 0.65);
      armA.glow.material.opacity = 0.9 * Math.max(0, 1 - Math.max(0, age - 0.2) / 0.7);

      const ageB = Math.max(0, age - 0.08);
      const kB = Math.min(1, ageB / 0.85);
      const easeB = 1 - Math.pow(1 - kB, 3);
      armB.grp.visible = age >= 0.06;
      armB.grp.scale.setScalar(1.9 + easeB * 2.6);
      armB.grp.position.copy(hitCenter).addScaledVector(slashDir, -1.8 + kB * 4.4);
      armB.outerMat.uniforms.uOpacity.value = 0.96 * Math.max(0, 1 - Math.max(0, ageB - 0.25) / 0.72);
      armB.coreMat.opacity = 0.98 * Math.max(0, 1 - Math.max(0, ageB - 0.2) / 0.65);
      armB.glow.material.opacity = 0.9 * Math.max(0, 1 - Math.max(0, ageB - 0.2) / 0.7);

      const riftFade = Math.max(0, 1 - Math.max(0, age - 0.18) / (maxAge - 0.18));
      const riftWidth = Math.max(0.05, Math.min(1.55, age * 9.5) * riftFade);
      riftGrp.scale.set(riftWidth, 0.75 + Math.min(0.45, age * 2.2), riftWidth);
      riftMatA.uniforms.uOpacity.value = 0.92 * riftFade;
      riftMatB.opacity = 0.92 * riftFade;

      if ((this.mode === 'practice' || this.mode === 'duel') && age < 0.55) {
        this.world.en.scale.setScalar(1 + Math.sin(age * 42) * 0.08 * (1 - age / 0.55));
      } else if ((this.mode === 'practice' || this.mode === 'duel') && this.world.en.scale.x !== 1) {
        this.world.en.scale.setScalar(1);
      }

      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(armA.grp);
        armA.outerMat.dispose();
        armA.coreMat.dispose();
        armA.glow.material.dispose();
        this.world.scene.remove(armB.grp);
        armB.outerMat.dispose();
        armB.coreMat.dispose();
        armB.glow.material.dispose();
        this.world.scene.remove(riftGrp);
        riftGeo.dispose();
        riftMatA.dispose();
        riftMatB.dispose();
        if (this.mode === 'practice' || this.mode === 'duel') this.world.en.scale.setScalar(1);
        return true;
      }
      return false;
    });
  }

  private spawnGateFinisher(targetPos: THREE.Vector3, dmg = 0): void {
    const groundPos = new THREE.Vector3(targetPos.x, Math.max(0, targetPos.y), targetPos.z);
    const portalCenter = new THREE.Vector3(groundPos.x, groundPos.y + 12.2, groundPos.z);

    sound.playGateFinisher();
    this.finisherSlowMo = 0.8;
    this.shake = Math.max(this.shake, 0.34);
    this.cb.onScreenFlash('#fef08a', 0.26);
    this.say('FINAL BLADE!', 1500);
    this.projectEnemyPop(dmg, '#fbbf24', 'FINAL BLADE!', new THREE.Vector3(groundPos.x, groundPos.y + 1.8, groundPos.z));

    const outerMat = new THREE.MeshBasicMaterial({
      map: outerTex(23),
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      map: mcTex('Gate of blades'),
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const portalGrp = new THREE.Group();
    portalGrp.position.copy(portalCenter);
    portalGrp.lookAt(groundPos);
    const ring1 = new THREE.Mesh(this.portalPlaneGeo, outerMat);
    const ring2 = new THREE.Mesh(this.portalPlaneGeo, innerMat);
    ring2.position.z = 0.04;
    const portalGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    portalGlow.scale.setScalar(5.4);
    portalGrp.add(ring1, ring2, portalGlow);
    this.world.scene.add(portalGrp);

    // Colossal Golden Apex Greatsword descending straight down
    const swordScale = 2.8;
    const apexSword = this.buildSwordMesh(0xfef08a, true);
    apexSword.scale.setScalar(swordScale);
    apexSword.position.set(portalCenter.x, portalCenter.y + 2.4, portalCenter.z);
    apexSword.lookAt(groundPos);
    this.world.scene.add(apexSword);

    // Golden energy beam cylinder (activated on crash)
    const beamGeo = new THREE.CylinderGeometry(0.55, 1.85, 18, 20, 1, true);
    const beamMat = createEnergyBeamMaterial(0xffffff, 0xfbbf24, 0.88);
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(groundPos.x, groundPos.y + 9.0, groundPos.z);
    beamMesh.visible = false;
    this.world.scene.add(beamMesh);

    let age = 0;
    let impacted = false;
    let impactTime = 0;
    const dropStart = 0.18;
    const dropEnd = 0.42;
    const maxAge = 1.6;

    this.fx.push((dt) => {
      age += dt;
      ring1.rotation.z += dt * 2.4;
      ring2.rotation.z -= dt * 3.1;

      const openK = Math.min(1, age / 0.22);
      const openEase = 1 - Math.pow(1 - openK, 3);
      const portalFade = age > 0.72 ? Math.max(0, 1 - (age - 0.72) / 0.55) : 1;
      const pScale = 4.6 * openEase * (0.5 + 0.5 * portalFade);
      ring1.scale.setScalar(pScale);
      ring2.scale.setScalar(pScale * 0.88);
      portalGlow.scale.setScalar(5.6 * openEase * portalFade + 0.01);
      outerMat.opacity = 0.94 * openEase * portalFade;
      innerMat.opacity = 0.96 * openEase * portalFade;
      portalGlow.material.opacity = 0.92 * portalFade;

      if (!impacted) {
        if (age < dropStart) {
          const e = age / dropStart;
          apexSword.position.y = portalCenter.y + 2.4 - e * 2.1;
        } else {
          const dK = Math.min(1, (age - dropStart) / (dropEnd - dropStart));
          const accel = dK * dK;
          apexSword.position.y = portalCenter.y + 0.3 - accel * (portalCenter.y + 0.3 - (groundPos.y + 0.45));
          if (rnd() < 0.7) {
            this.spark(0xfef08a, apexSword.position.clone(), new THREE.Vector3((rnd() - 0.5) * 4, 3, (rnd() - 0.5) * 4), 0.35, 0.75);
          }
          if (dK >= 1) {
            impacted = true;
            impactTime = age;
            this.disposeSwordVisual(apexSword);
            this.spawnStuckSword(
              new THREE.Vector3(groundPos.x, groundPos.y + 0.3, groundPos.z),
              new THREE.Vector3(0, -1, 0),
              0xfef08a,
              true,
              swordScale
            );
            this.flashLight(new THREE.Vector3(groundPos.x, groundPos.y + 1.5, groundPos.z), 0xfef08a, 16, 0.55, 24);
            this.blast(new THREE.Vector3(groundPos.x, groundPos.y + 0.14, groundPos.z), 0xfef08a, 0.82, 9.8, true);
            this.blast(new THREE.Vector3(groundPos.x, groundPos.y + 0.2, groundPos.z), 0xf59e0b, 1.0, 12.6, true);
            this.burst(0xfef08a, new THREE.Vector3(groundPos.x, groundPos.y + 0.6, groundPos.z), 24, 15, 1.25);
            this.burst(0xf59e0b, new THREE.Vector3(groundPos.x, groundPos.y + 1.0, groundPos.z), 14, 11, 1.05);
            this.shake = Math.max(this.shake, 0.54);
            this.cb.onScreenFlash('#fef08a', 0.36);
            beamMesh.visible = true;
          }
        }
      } else {
        const postAge = age - impactTime;
        const beamFade = Math.max(0, 1 - postAge / 0.95);
        beamMesh.scale.set(1.25 + (1 - beamFade) * 0.9, 1, 1.25 + (1 - beamFade) * 0.9);
        beamMat.uniforms.uOpacity.value = 0.88 * beamFade;
        if (beamFade <= 0.01) beamMesh.visible = false;
      }

      if (age >= maxAge || this.destroyed) {
        this.world.scene.remove(portalGrp);
        outerMat.dispose();
        innerMat.dispose();
        portalGlow.material.dispose();
        if (!impacted) this.disposeSwordVisual(apexSword);
        this.world.scene.remove(beamMesh);
        beamGeo.dispose();
        beamMat.dispose();
        return true;
      }
      return false;
    });
  }

  // ==================== MULTIPLAYER SYNC & REMOTE CASTS ====================
  private resolveOpenWorldMoveCollision(): void {
    if (this.mode !== 'multiplayer') return;
    const camGroup = this.world.camGroup;
    const col = resolveCylinderCollisions(
      camGroup.position.x,
      this.jy,
      camGroup.position.z,
      0.72,
      OPEN_WORLD_COLLIDERS
    );
    camGroup.position.x = col.x;
    camGroup.position.z = col.z;

    if (this.jy < 2.2) {
      for (const rock of this.world.arenaRocks) {
        if (rock.sliced && rock.cutHeight < 0.7) continue;
        const minD = rock.s * 0.95 + 0.52;
        const dx = camGroup.position.x - rock.x;
        const dz = camGroup.position.z - rock.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-5) {
          const d = Math.sqrt(dSq);
          camGroup.position.x = rock.x + (dx / d) * minD;
          camGroup.position.z = rock.z + (dz / d) * minD;
        }
      }
      for (const tree of this.world.arenaTrees) {
        if (tree.sliced && tree.cutHeight < 0.8) continue;
        const minD = tree.s * 0.42 + 0.55;
        const dx = camGroup.position.x - tree.x;
        const dz = camGroup.position.z - tree.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-5) {
          const d = Math.sqrt(dSq);
          camGroup.position.x = tree.x + (dx / d) * minD;
          camGroup.position.z = tree.z + (dz / d) * minD;
        }
      }
    }
  }

  private getMpSpawn(slot: number, mode: OnlineModeType): { x: number; z: number; yaw: number } {
    return getOpenWorldSpawnPose(mode, slot);
  }

  private getPrimaryRemoteEnemy(): RemotePlayerRuntime | null {
    let fallback: RemotePlayerRuntime | null = null;
    for (const rp of this.remotePlayers.values()) {
      if (rp.team !== this.myTeam) {
        if (rp.hp > 0) return rp;
        if (!fallback) fallback = rp;
      }
    }
    return fallback;
  }

  private syncMpPlayersRoster(): void {
    const nowMs = Date.now();
    const roster: MultiplayerRosterPlayer[] = [];
    for (const rp of this.remotePlayers.values()) {
      roster.push({
        id: rp.id,
        name: rp.name,
        slot: rp.slot,
        team: rp.team,
        hp: rp.hp,
        maxHp: rp.maxHp,
        isAlly: rp.team === this.myTeam,
        rematchReady: rp.rematchReady,
        shieldRemaining: Math.max(0, (rp.shieldUntil - nowMs) / 1000),
      });
    }
    if (this.mp.playerId) {
      roster.push({
        id: this.mp.playerId,
        name: this.mp.playerName || 'You',
        slot: this.mySlot,
        team: this.myTeam,
        hp: Math.max(0, this.php),
        maxHp: this.mp.settings.maxHp || MULTIPLAYER_MAX_HP,
        isAlly: true,
        rematchReady: this.mp.rematchReady,
        shieldRemaining: this.shield,
      });
    }
    roster.sort((a, b) => a.slot - b.slot);
    this.mp.players = roster;
  }

  private applyPlayersList(players: RoomPlayerSnapshot[]): void {
    const me = players.find((p) => p.id === this.mp.playerId);
    if (me) {
      this.mySlot = me.slot;
      this.myTeam = me.team;
      this.php = me.hp;
      this.mp.playerName = me.name;
      this.mp.myTeam = me.team;
      this.mp.rematchReady = me.rematchReady;
      for (const k of ALL_STATUS_KEYS) {
        if (k === 'wet') this.localStatusUntil.wet = me.wetUntil ?? 0;
        else if (k === 'bleed') this.localStatusUntil.bleed = me.bleedUntil ?? 0;
        else if (k === 'burn') this.localStatusUntil.burn = me.burnUntil ?? 0;
        else if (k === 'blind') this.localStatusUntil.blind = me.blindUntil ?? 0;
        else this.localStatusUntil[k] = me.extraStatuses?.[k] ?? 0;
      }
    }

    const activeIds = new Set(players.map((p) => p.id));
    for (const [id, rp] of this.remotePlayers.entries()) {
      if (!activeIds.has(id)) {
        this.remoteBeamStopFor(id);
        const rg = this.remoteGates.get(id);
        if (rg) {
          rg.cancel();
          this.remoteGates.delete(id);
        }
        const rvg = this.remoteVoidGales.get(id);
        if (rvg) {
          rvg.cancel();
          this.remoteVoidGales.delete(id);
        }
        for (let wi = this.remoteWaterOrbs.length - 1; wi >= 0; wi--) {
          if (this.remoteWaterOrbs[wi].casterId === id) {
            this.remoteWaterOrbs[wi].cancel();
            this.remoteWaterOrbs.splice(wi, 1);
          }
        }
        rp.rig.root.visible = false;
        this.remotePlayers.delete(id);
      }
    }

    const usedRigs = new Set<number>();
    for (const rp of this.remotePlayers.values()) {
      usedRigs.add(rp.rigIndex);
    }

    for (const p of players) {
      if (p.id === this.mp.playerId) continue;
      let rp = this.remotePlayers.get(p.id);
      const isAlly = p.team === this.myTeam;
      if (!rp) {
        let rigIdx = [0, 1, 2].find((idx) => !usedRigs.has(idx));
        if (rigIdx === undefined) rigIdx = 0;
        usedRigs.add(rigIdx);
        const rig = this.world.remoteRigs[rigIdx];
        rig.setTeamStyle(isAlly);
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.yaw;
        rig.root.visible = p.hp > 0;
        rp = {
          id: p.id,
          name: p.name,
          slot: p.slot,
          team: p.team,
          hp: p.hp,
          maxHp: p.maxHp,
          rig,
          rigIndex: rigIdx,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          pitch: p.pitch,
          staffIdx: p.staffIdx,
          dragonFlying: p.dragonFlying,
          charging: p.charging,
          beamActive: p.beamActive,
          beamSpell: p.beamSpell,
          shieldUntil: p.shieldUntil,
          boundUntil: p.boundUntil,
          wetUntil: p.wetUntil ?? 0,
          bleedUntil: p.bleedUntil ?? 0,
          burnUntil: p.burnUntil ?? 0,
          blindUntil: p.blindUntil ?? 0,
          extraStatuses: { ...createEmptyStatusMap(), ...(p.extraStatuses ?? {}) },
          flash: 0,
          walkPhase: 0,
          walkAmp: 0,
          rematchReady: p.rematchReady,
        };
        this.remotePlayers.set(p.id, rp);
      } else {
        rp.rig.setTeamStyle(isAlly);
        const wasHidden = !rp.rig.root.visible && p.hp > 0;
        rp.name = p.name;
        rp.slot = p.slot;
        rp.team = p.team;
        rp.hp = p.hp;
        rp.maxHp = p.maxHp;
        rp.x = p.x;
        rp.y = p.y;
        rp.z = p.z;
        rp.yaw = p.yaw;
        rp.pitch = p.pitch;
        rp.staffIdx = p.staffIdx;
        rp.dragonFlying = p.dragonFlying;
        rp.charging = p.charging;
        rp.beamActive = p.beamActive;
        rp.beamSpell = p.beamSpell;
        rp.shieldUntil = p.shieldUntil;
        rp.boundUntil = p.boundUntil;
        rp.wetUntil = p.wetUntil ?? 0;
        rp.bleedUntil = p.bleedUntil ?? 0;
        rp.burnUntil = p.burnUntil ?? 0;
        rp.blindUntil = p.blindUntil ?? 0;
        rp.extraStatuses = { ...createEmptyStatusMap(), ...(p.extraStatuses ?? {}) };
        rp.rematchReady = p.rematchReady;
        if (wasHidden) {
          rp.rig.root.position.set(p.x, p.y, p.z);
          rp.rig.root.rotation.y = p.yaw;
        }
        rp.rig.root.visible = p.hp > 0;
      }

      if (rp.beamActive && rp.hp > 0) {
        this.remoteBeamStartFor(rp.id, isAlly, rp.beamSpell);
      } else {
        this.remoteBeamStopFor(rp.id);
      }
    }

    const primaryEnemy = this.getPrimaryRemoteEnemy();
    this.remoteState.connected = this.remotePlayers.size > 0;
    if (primaryEnemy) {
      this.mp.opponentName = primaryEnemy.name;
      this.mp.opponentHp = primaryEnemy.hp;
      this.mp.opponentMaxHp = primaryEnemy.maxHp;
      this.ehp = primaryEnemy.hp;
      this.emax = primaryEnemy.maxHp;
      this.mp.opponentShield = Math.max(0, (primaryEnemy.shieldUntil - Date.now()) / 1000);
      for (const k of ALL_STATUS_KEYS) {
        if (k === 'wet') this.remoteStatusUntil.wet = primaryEnemy.wetUntil;
        else if (k === 'bleed') this.remoteStatusUntil.bleed = primaryEnemy.bleedUntil;
        else if (k === 'burn') this.remoteStatusUntil.burn = primaryEnemy.burnUntil;
        else if (k === 'blind') this.remoteStatusUntil.blind = primaryEnemy.blindUntil;
        else this.remoteStatusUntil[k] = primaryEnemy.extraStatuses[k] ?? 0;
      }
    } else {
      const mpMax = this.mp.settings.maxHp || MULTIPLAYER_MAX_HP;
      this.mp.opponentName = null;
      this.mp.opponentHp = mpMax;
      this.mp.opponentMaxHp = mpMax;
      this.ehp = mpMax;
      this.emax = mpMax;
      this.mp.opponentShield = 0;
      this.remoteStatusUntil = createEmptyStatusMap();
    }
    this.mp.opponentRematch = Array.from(this.remotePlayers.values()).some((rp) => rp.rematchReady);
    this.syncMpPlayersRoster();
  }

  private remotePan(pos: Vec3Like | THREE.Vector3): { pan: number; scale: number } {
    const dx = pos.x - this.world.camGroup.position.x;
    const dz = pos.z - this.world.camGroup.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    const rx = Math.cos(this.pyaw);
    const rz = -Math.sin(this.pyaw);
    const pan = Math.max(-0.9, Math.min(0.9, (dx * rx + dz * rz) / Math.max(4, dist)));
    const scale = Math.max(0.32, Math.min(0.9, 1 - dist / 82));
    return { pan, scale };
  }

  private handleServerMsg(msg: ServerWsMessage): void {
    if (msg.type === 'pong') {
      this.mp.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
      this.emitHud();
      return;
    }

    if (msg.type === 'room:error') {
      this.mp.error = msg.message;
      this.mp.phase = 'idle';
      this.emitHud();
      return;
    }

    if (msg.type === 'room:joined') {
      this.mp.roomCode = msg.roomCode;
      this.mp.hostId = msg.hostId;
      this.mp.settings = sanitizeRoomSettings(msg.settings, false);
      this.mp.playerId = msg.playerId;
      this.onlineModeType = msg.mode;
      this.mp.modeType = msg.mode;
      this.mySlot = msg.slot;
      this.myTeam = msg.team;
      this.mp.myTeam = msg.team;
      this.mp.phase = msg.phase;
      this.mp.countdown = msg.countdown;
      this.mp.roundNumber = msg.roundNumber || 1;
      this.mp.totalRounds = msg.totalRounds || this.mp.settings.rounds;
      this.mp.teamScores = msg.teamScores ? [msg.teamScores[0], msg.teamScores[1]] : [0, 0];
      this.mp.lastRoundWinnerTeam = null;
      this.mp.lastRoundFinisher = undefined;
      this.mp.error = null;
      const sp = this.getMpSpawn(msg.slot, msg.mode);
      this.world.camGroup.position.set(sp.x, 1.6, sp.z);
      this.pyaw = sp.yaw;
      this.apt = 0;
      this.jy = 0;
      this.vy = 0;
      this.applyPlayersList(msg.players);
      this.emitHud();
      return;
    }

    if (msg.type === 'room:settings') {
      this.mp.hostId = msg.hostId;
      this.mp.settings = sanitizeRoomSettings(msg.settings, false);
      this.mp.roundNumber = msg.roundNumber || 1;
      this.mp.totalRounds = msg.totalRounds || this.mp.settings.rounds;
      this.mp.teamScores = msg.teamScores ? [msg.teamScores[0], msg.teamScores[1]] : [0, 0];
      this.applyPlayersList(msg.players);
      this.say('Room settings updated', 1100);
      this.emitHud();
      return;
    }

    if (msg.type === 'room:phase') {
      const prevPhase = this.mp.phase;
      this.onlineModeType = msg.mode;
      this.mp.modeType = msg.mode;
      this.mp.hostId = msg.hostId;
      this.mp.settings = sanitizeRoomSettings(msg.settings, false);
      this.mp.phase = msg.phase;
      this.mp.countdown = msg.countdown;
      this.mp.roundNumber = msg.roundNumber || 1;
      this.mp.totalRounds = msg.totalRounds || this.mp.settings.rounds;
      this.mp.teamScores = msg.teamScores ? [msg.teamScores[0], msg.teamScores[1]] : [0, 0];
      if (msg.phase === 'countdown' && prevPhase !== 'countdown') {
        if (this.mpEndTimer !== null) {
          clearTimeout(this.mpEndTimer);
          this.mpEndTimer = null;
        }
        this.mp.lastRoundWinnerTeam = null;
        this.mp.lastRoundFinisher = undefined;
        this.finisherSlowMo = 0;
        this.lastGateFinisherCastId = '';
        this.remoteBeamsStopAll();
        this.clearRemoteRituals();
        this.cancelActiveRitual(true);
        this.clearGates();
        this.clearStuckSwords();
        const sp = this.getMpSpawn(this.mySlot, msg.mode);
        this.world.camGroup.position.set(sp.x, 1.6, sp.z);
        this.pyaw = sp.yaw;
        this.apt = 0;
        this.jy = 0;
        this.vy = 0;
        this.fly.t = 0;
        this.fly.g = false;
        this.dsh.t = 0;
        this.queue = [];
        this.shield = 0;
        this.ultCdUntil = 0;
        this.forbiddenCdUntil = 0;
        this.localBoundUntil = 0;
        this.localStatusUntil = createEmptyStatusMap();
        this.remoteStatusUntil = createEmptyStatusMap();
        this.proj.splice(0).forEach((p) => {
          this.detachRibbonTrail(p);
          if (p.stickOnGround || p.disposeVisual) this.disposeSwordVisual(p.m);
          else this.world.scene.remove(p.m);
        });
        this.clearRibbonTrails();
        this.run = true;
      }
      if (msg.phase === 'countdown' && msg.countdown > 0 && msg.countdown !== this.lastMpCountdown) {
        this.lastMpCountdown = msg.countdown;
        sound.playCountdownTick(false);
      } else if (msg.phase === 'active' && prevPhase === 'countdown') {
        this.lastMpCountdown = 0;
        sound.playCountdownTick(true);
        this.say(this.mp.totalRounds > 1 ? `ROUND ${this.mp.roundNumber} — FIGHT!` : 'FIGHT!');
      }
      this.applyPlayersList(msg.players);
      this.emitHud();
      return;
    }

    if (msg.type === 'opponent:state') {
      const p = msg.player;
      if (p.id === this.mp.playerId) return;
      const rp = this.remotePlayers.get(p.id);
      if (!rp) return;
      const wasHidden = !rp.rig.root.visible && p.hp > 0;
      rp.x = p.x;
      rp.y = p.y;
      rp.z = p.z;
      rp.yaw = p.yaw;
      rp.pitch = p.pitch;
      rp.staffIdx = p.staffIdx;
      rp.dragonFlying = p.dragonFlying;
      rp.charging = p.charging;
      rp.shieldUntil = p.shieldUntil;
      rp.boundUntil = p.boundUntil;
      rp.hp = p.hp;
      rp.maxHp = p.maxHp;
      if (p.extraStatuses) {
        rp.extraStatuses = { ...createEmptyStatusMap(), ...p.extraStatuses };
      }
      if (wasHidden) {
        rp.rig.root.position.set(p.x, p.y, p.z);
        rp.rig.root.rotation.y = p.yaw;
      }
      rp.rig.root.visible = p.hp > 0;
      const primaryEnemy = this.getPrimaryRemoteEnemy();
      if (primaryEnemy && primaryEnemy.id === rp.id) {
        this.mp.opponentName = rp.name;
        this.mp.opponentHp = rp.hp;
        this.mp.opponentMaxHp = rp.maxHp;
        this.ehp = rp.hp;
        this.emax = rp.maxHp;
        this.mp.opponentShield = Math.max(0, (rp.shieldUntil - Date.now()) / 1000);
        for (const k of ALL_STATUS_KEYS) {
          if (k === 'wet') this.remoteStatusUntil.wet = rp.wetUntil;
          else if (k === 'bleed') this.remoteStatusUntil.bleed = rp.bleedUntil;
          else if (k === 'burn') this.remoteStatusUntil.burn = rp.burnUntil;
          else if (k === 'blind') this.remoteStatusUntil.blind = rp.blindUntil;
          else this.remoteStatusUntil[k] = rp.extraStatuses[k] ?? 0;
        }
      }
      this.syncMpPlayersRoster();
      return;
    }

    if (msg.type === 'remote:beam') {
      if (msg.casterId === this.mp.playerId) return;
      const rp = this.remotePlayers.get(msg.casterId);
      if (!rp) return;
      rp.beamActive = msg.active;
      rp.beamSpell = msg.spellName;
      const isAlly = rp.team === this.myTeam;
      if (msg.active && rp.hp > 0) this.remoteBeamStartFor(msg.casterId, isAlly, msg.spellName);
      else this.remoteBeamStopFor(msg.casterId);
      return;
    }

    if (msg.type === 'remote:ritual_state') {
      if (msg.casterId === this.mp.playerId) return;
      this.handleRemoteRitualState(msg);
      return;
    }

    if (msg.type === 'remote:cast') {
      if (msg.casterId === this.mp.playerId) return;
      this.spawnRemoteCast(msg);
      if (
        msg.spellName !== 'Echo casting' &&
        msg.spellName !== 'Gate of blades' &&
        msg.spellName !== 'Void gale' &&
        msg.spellName !== 'Water orb' &&
        this.remoteEchoes.has(msg.casterId)
      ) {
        this.scheduleEchoFollowUp(msg.spellName, msg.casterId, new THREE.Vector3(msg.target.x, msg.target.y, msg.target.z));
      }
      return;
    }

    if (msg.type === 'remote:gate_fire') {
      if (msg.casterId === this.mp.playerId) return;
      const g = this.remoteGates.get(msg.casterId);
      if (g && g.castId === msg.castId) {
        this.remoteGates.delete(msg.casterId);
        const tVec = new THREE.Vector3(msg.target.x, msg.target.y, msg.target.z);
        g.triggerFire(tVec);
        if (this.remoteEchoes.has(msg.casterId)) {
          this.scheduleEchoFollowUp('Gate of blades', msg.casterId, tVec);
        }
      }
      return;
    }

    if (msg.type === 'remote:water_orb_fire') {
      if (msg.casterId === this.mp.playerId) return;
      const idx = this.remoteWaterOrbs.findIndex((wo) => wo.castId === msg.castId);
      if (idx >= 0) {
        const [wo] = this.remoteWaterOrbs.splice(idx, 1);
        const tVec = new THREE.Vector3(msg.target.x, msg.target.y, msg.target.z);
        wo.triggerFire(tVec);
        if (this.remoteEchoes.has(msg.casterId)) {
          this.scheduleEchoFollowUp('Water orb', msg.casterId, tVec);
        }
      }
      return;
    }

    if (msg.type === 'remote:void_slice') {
      if (msg.casterId === this.mp.playerId) return;
      const targetPt = new THREE.Vector3(msg.target.x, msg.target.y, msg.target.z);
      const vg = this.remoteVoidGales.get(msg.casterId);
      if (vg && vg.castId === msg.castId) {
        vg.triggerSlice(msg.slashIdx, targetPt);
        if (msg.slashIdx >= 2) this.remoteVoidGales.delete(msg.casterId);
      } else {
        const rp = this.remotePlayers.get(msg.casterId);
        const castOwn = rp && rp.team === this.myTeam ? 2 : 0;
        const rRig = rp?.rig ?? this.world.remoteRigs[0];
        const fallback = this.spawnVoidGaleStance(
          castOwn,
          () => new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z),
          () => rRig.root.position,
          () => rRig.root.rotation.y,
          () => targetPt,
          msg.castId
        );
        fallback.triggerSlice(msg.slashIdx, targetPt);
        fallback.cancel();
      }
      if (this.remoteEchoes.has(msg.casterId)) {
        this.scheduleEchoFollowUp('Void gale', msg.casterId, targetPt);
      }
      return;
    }

    if (msg.type === 'remote:dragon_fire') {
      if (msg.casterId === this.mp.playerId) return;
      this.spawnRemoteDragonFire(
        new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z),
        new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z).normalize()
      );
      return;
    }

    if (msg.type === 'remote:reflect') {
      if (msg.casterId === this.mp.playerId) return;
      const rp = this.remotePlayers.get(msg.casterId);
      const castOwn = rp && rp.team === this.myTeam ? 2 : 0;
      const origin = new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z);
      const dir = new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z).normalize();
      const pj = this.shoot(0x6dffb0, 0.55, origin, dir, 24, msg.dmg, castOwn, null, msg.hitKind, msg.castId);
      pj.cols = [0x6dffb0, 0x34d399, 0xffffff];
      this.blast(origin, 0x6dffb0, 0.35, 3);
      sound.playReflect();
      return;
    }

    if (msg.type === 'combat:damage') {
      if (msg.targetId === this.mp.playerId) {
        const prevHp = this.php;
        this.php = msg.targetHp;
        sound.playPlayerHit();
        this.shake = Math.max(this.shake, 0.24);
        this.cb.onScreenFlash(msg.spellName === 'Solar flare' ? '#fbbf24' : '#ff3b3b', 0.38);
        if (this.php > 0 && msg.spellName === 'Skylaunch' && this.fly.t <= 0 && performance.now() >= this.localBoundUntil) {
          this.vy = Math.max(this.vy, 17);
          this.jy = Math.max(this.jy, 0.25);
          this.jc = 1;
        }
        if (prevHp > 0 && this.php <= 0 && this.onlineModeType === '2v2' && this.mp.phase === 'active') {
          this.rbStop();
          this.chOn = false;
          this.hcClear();
          this.clearGates();
          this.say('KO — Spectating Teammate', 2200);
        }
      } else {
        const rp = this.remotePlayers.get(msg.targetId);
        if (rp) {
          rp.hp = msg.targetHp;
          rp.maxHp = msg.targetMaxHp;
          rp.flash = 0.2;
          rp.rig.root.visible = rp.hp > 0;
          if (rp.hp <= 0) {
            this.remoteBeamStopFor(rp.id);
          }
          const popWorld = new THREE.Vector3(rp.rig.root.position.x, rp.rig.root.position.y + 2.5, rp.rig.root.position.z);
          this.projectEnemyPop(msg.dmg, msg.color, msg.label, popWorld);
        } else {
          this.projectEnemyPop(msg.dmg, msg.color, msg.label);
        }
        const primaryEnemy = this.getPrimaryRemoteEnemy();
        if (primaryEnemy) {
          this.ehp = primaryEnemy.hp;
          this.emax = primaryEnemy.maxHp;
          this.mp.opponentHp = primaryEnemy.hp;
          this.mp.opponentMaxHp = primaryEnemy.maxHp;
        } else if (rp && rp.team !== this.myTeam) {
          this.ehp = 0;
          this.mp.opponentHp = 0;
        }
        this.flash = 0.16;
        this.remoteFlash = 0.2;
        this.shake = Math.max(this.shake, Math.min(0.2, 0.04 + msg.dmg * 0.003));
        sound.playHit(msg.dmg, msg.hitKind);
      }
      this.syncMpPlayersRoster();
      this.emitHud();
      return;
    }

    if (msg.type === 'combat:heal') {
      if (msg.playerId === this.mp.playerId) {
        this.php = msg.hp;
        this.cb.onScreenFlash('#34d399', 0.18);
        this.cb.onDamagePop(window.innerWidth * 0.25, window.innerHeight * 0.14, msg.amount, '#34d399', `+${msg.amount} HP`);
      } else {
        const rp = this.remotePlayers.get(msg.playerId);
        if (rp) {
          rp.hp = msg.hp;
          rp.maxHp = msg.maxHp;
          this.projectEnemyPop(
            msg.amount,
            '#34d399',
            `+${msg.amount} HP`,
            new THREE.Vector3(rp.rig.root.position.x, rp.rig.root.position.y + 2.5, rp.rig.root.position.z)
          );
        }
        const primaryEnemy = this.getPrimaryRemoteEnemy();
        if (primaryEnemy) {
          this.ehp = primaryEnemy.hp;
          this.emax = primaryEnemy.maxHp;
          this.mp.opponentHp = primaryEnemy.hp;
          this.mp.opponentMaxHp = primaryEnemy.maxHp;
        }
      }
      this.syncMpPlayersRoster();
      this.emitHud();
      return;
    }

    if (msg.type === 'combat:bound') {
      if (msg.targetId === this.mp.playerId) {
        this.localBoundUntil = performance.now() + 2600;
        this.say('BOUND BY GRAVE HANDS!');
        this.cb.onScreenFlash('#9333ea', 0.3);
      } else {
        const rp = this.remotePlayers.get(msg.targetId);
        const pos = rp
          ? new THREE.Vector3(rp.rig.root.position.x, rp.rig.root.position.y + 2.5, rp.rig.root.position.z)
          : undefined;
        this.projectEnemyPop(0, '#c084fc', 'BOUND!', pos);
      }
      return;
    }

    if (msg.type === 'combat:swap') {
      const myId = this.mp.playerId;
      const isBlink = msg.mode === 'blink' || msg.aId === msg.bId;
      const aV = new THREE.Vector3(msg.aPos.x, msg.aPos.y, msg.aPos.z);
      const bV = new THREE.Vector3(msg.bPos.x, msg.bPos.y, msg.bPos.z);
      const oldA = new THREE.Vector3(msg.bPos.x, msg.bPos.y, msg.bPos.z);
      const oldB = new THREE.Vector3(msg.aPos.x, msg.aPos.y, msg.aPos.z);

      const applyEntityPos = (id: string, pos: THREE.Vector3, lookAtPos?: THREE.Vector3) => {
        if (id === myId) {
          this.world.camGroup.position.set(pos.x, pos.y, pos.z);
          this.jy = Math.max(0, pos.y);
          this.vy = 0;
          this.fly.on = false;
          if (this.fly.dr) this.fly.dr.visible = false;
          if (lookAtPos) {
            const dx = lookAtPos.x - pos.x;
            const dz = lookAtPos.z - pos.z;
            if (dx * dx + dz * dz > 0.04) {
              this.pyaw = Math.atan2(-dx, -dz);
            }
          }
          this.cb.onScreenFlash('#c084fc', isBlink ? 0.2 : 0.28);
          this.say(isBlink ? 'Rift Blink!' : 'DIMENSIONAL SWAP!', isBlink ? 1050 : 1300);
        } else {
          const rp = this.remotePlayers.get(id);
          if (rp) {
            rp.rig.root.position.set(pos.x, pos.y, pos.z);
          }
        }
      };

      if (isBlink) {
        applyEntityPos(msg.aId, aV);
      } else {
        applyEntityPos(msg.aId, aV, bV);
        applyEntityPos(msg.bId, bV, aV);
      }
      this.spawnSwapRiftFx(oldA, oldB);
      sound.playSpellClash(isBlink ? 1.0 : 1.15, 'power');
      return;
    }

    if (msg.type === 'combat:status') {
      if (msg.targetId === this.mp.playerId) {
        this.localStatusUntil[msg.effect] = msg.untilMs;
        if (msg.untilMs > Date.now()) {
          const meta = STATUS_META[msg.effect];
          this.say(meta.note ? `${meta.popLabel} ${meta.note}` : meta.popLabel, 900);
          if (msg.effect === 'blind') {
            this.cb.onScreenFlash('#4c1d95', 0.35);
          } else if (msg.effect === 'disrupted') {
            this.queue = [];
            this.chOn = false;
            this.hcClear();
            this.rbStop();
            this.cb.onScreenFlash('#a855f7', 0.28);
          } else if (msg.effect === 'silenced' || msg.effect === 'staggered' || msg.effect === 'shock') {
            this.rbStop();
          }
        }
      } else {
        const rp = this.remotePlayers.get(msg.targetId);
        const nowMs = Date.now();
        if (rp) {
          const prevUntil =
            msg.effect === 'wet'
              ? rp.wetUntil
              : msg.effect === 'bleed'
                ? rp.bleedUntil
                : msg.effect === 'burn'
                  ? rp.burnUntil
                  : msg.effect === 'blind'
                    ? rp.blindUntil
                    : (rp.extraStatuses[msg.effect] ?? 0);
          if (msg.effect === 'wet') rp.wetUntil = msg.untilMs;
          else if (msg.effect === 'bleed') rp.bleedUntil = msg.untilMs;
          else if (msg.effect === 'burn') rp.burnUntil = msg.untilMs;
          else if (msg.effect === 'blind') rp.blindUntil = msg.untilMs;
          rp.extraStatuses[msg.effect] = msg.untilMs;
          if (msg.untilMs > nowMs && prevUntil <= nowMs + 150) {
            const meta = STATUS_META[msg.effect];
            const popPos = new THREE.Vector3(rp.rig.root.position.x, rp.rig.root.position.y + 2.5, rp.rig.root.position.z);
            this.projectEnemyPop(0, meta.hex, meta.popLabel, popPos);
          }
          if ((msg.effect === 'silenced' || msg.effect === 'staggered' || msg.effect === 'shock') && msg.untilMs > nowMs) {
            this.remoteBeamStopFor(rp.id);
          }
        }
        const primaryEnemy = this.getPrimaryRemoteEnemy();
        if (!primaryEnemy || primaryEnemy.id === msg.targetId) {
          this.remoteStatusUntil[msg.effect] = msg.untilMs;
        }
      }
      this.emitHud();
      return;
    }

    if (msg.type === 'round:ended') {
      this.mp.phase = 'round_intermission';
      this.mp.roundNumber = msg.roundNumber;
      this.mp.totalRounds = msg.totalRounds;
      this.mp.teamScores = [msg.teamScores[0], msg.teamScores[1]];
      this.mp.lastRoundWinnerTeam = msg.winnerTeam;
      this.mp.lastRoundFinisher = msg.finisherSpell;
      this.applyPlayersList(msg.players);
      this.remoteBeamsStopAll();
      this.rbStop();
      this.chOn = false;
      this.hcClear();
      this.cancelActiveRitual(true);
      const wonRound = msg.winnerTeam === this.myTeam;
      const finTarget = this.getPrimaryRemoteEnemy()?.rig.root.position || this.getTargetPos();
      const finPos = wonRound ? finTarget : new THREE.Vector3(this.world.camGroup.position.x, this.jy, this.world.camGroup.position.z);
      if (msg.finisherSpell === 'Cleave') {
        const dir = wonRound
          ? this.ad.clone()
          : new THREE.Vector3(finTarget.x - finPos.x, 0, finTarget.z - finPos.z).negate().normalize();
        this.spawnCleaveFinisher(finPos, dir);
      } else if (msg.finisherSpell === 'Gate of blades') {
        this.spawnGateFinisher(finPos);
      }
      if (wonRound) sound.playVictory();
      else sound.playDefeat();
      this.emitHud();
      return;
    }

    if (msg.type === 'match:ended') {
      this.mp.phase = 'ended';
      this.mp.roundNumber = msg.roundNumber || this.mp.roundNumber;
      this.mp.totalRounds = msg.totalRounds || this.mp.totalRounds;
      if (msg.teamScores) {
        this.mp.teamScores = [msg.teamScores[0], msg.teamScores[1]];
      }
      this.applyPlayersList(msg.players);
      this.remoteBeamsStopAll();
      this.rbStop();
      this.chOn = false;
      this.hcClear();
      const won = msg.winnerTeam === this.myTeam;
      const finTarget = this.getPrimaryRemoteEnemy()?.rig.root.position || this.getTargetPos();
      const finPos = won ? finTarget : new THREE.Vector3(this.world.camGroup.position.x, this.jy, this.world.camGroup.position.z);
      const isFinisher = msg.finisherSpell === 'Cleave' || msg.finisherSpell === 'Gate of blades';
      if (msg.finisherSpell === 'Cleave') {
        const dir = won
          ? this.ad.clone()
          : new THREE.Vector3(finTarget.x - finPos.x, 0, finTarget.z - finPos.z).negate().normalize();
        this.spawnCleaveFinisher(finPos, dir);
      } else if (msg.finisherSpell === 'Gate of blades') {
        this.spawnGateFinisher(finPos);
      }
      const is2v2 = this.onlineModeType === '2v2';
      const oppLabel = this.mp.opponentName || 'Your rival';
      const myScore = this.mp.teamScores[this.myTeam];
      const oppScore = this.mp.teamScores[this.myTeam === 0 ? 1 : 0];
      const scorePrefix = this.mp.totalRounds > 1 ? `Final Set ${myScore}–${oppScore} · ` : '';
      const title = is2v2 ? (won ? 'Team Victory!' : 'Team Defeated') : won ? 'Victory!' : 'Defeated';
      const sub =
        msg.reason === 'forfeit'
          ? won
            ? is2v2
              ? `${scorePrefix}The opposing team left the arena. Victory by forfeit!`
              : `${scorePrefix}${oppLabel} left the duel. You win by forfeit!`
            : 'Match forfeited.'
          : won
            ? is2v2
              ? `${scorePrefix}Your team won the duel!`
              : `${scorePrefix}You defeated ${oppLabel} in arena combat!`
            : is2v2
              ? `${scorePrefix}Your team was defeated. Ready up for a rematch!`
              : `${scorePrefix}${oppLabel} won the duel. Ready up for a rematch!`;
      const showEnd = () => {
        if (this.destroyed || this.mode !== 'multiplayer' || this.mp.phase !== 'ended') return;
        if (won) sound.playVictory();
        else sound.playDefeat();
        this.cb.onGameEnd(won, title, sub, this.mode);
        this.emitHud();
      };
      if (this.mpEndTimer !== null) {
        clearTimeout(this.mpEndTimer);
        this.mpEndTimer = null;
      }
      if (isFinisher) {
        this.mpEndTimer = window.setTimeout(showEnd, 1450);
        this.emitHud();
      } else {
        showEnd();
      }
      return;
    }

    if (msg.type === 'rematch:status') {
      for (const rp of this.remotePlayers.values()) {
        rp.rematchReady = msg.readyIds.includes(rp.id);
      }
      this.mp.rematchReady = msg.readyIds.includes(this.mp.playerId);
      this.mp.opponentRematch = msg.readyIds.some((id) => id !== this.mp.playerId);
      this.syncMpPlayersRoster();
      this.emitHud();
    }
  }

  private spawnRemoteDragonFire(origin: THREE.Vector3, dir: THREE.Vector3): void {
    const { pan, scale } = this.remotePan(origin);
    sound.playRemoteAttack('Fireball', pan, scale * 0.85);
    this.flashLight(origin, 0xff7a1a, 7.5, 0.28, 12);
    for (let i = 0; i < 12; i++) {
      const v = dir.clone().multiplyScalar(18 + rnd() * 10).add(new THREE.Vector3((rnd() - 0.5) * 4, (rnd() - 0.5) * 4, (rnd() - 0.5) * 4));
      this.spark(i % 2 ? 0xfef08a : 0xff5a1f, origin.clone(), v, 0.5 + rnd() * 0.3, 0.85 + rnd() * 0.5);
    }
  }

  private spawnRemoteCast(msg: Extract<ServerWsMessage, { type: 'remote:cast' }>): void {
    const rpRuntime = this.remotePlayers.get(msg.casterId);
    const isAlly = rpRuntime ? rpRuntime.team === this.myTeam : false;
    const castOwn = isAlly ? 2 : 0;
    const rRig = rpRuntime?.rig ?? this.world.remoteRigs[0];
    const getCasterPos = () => rRig.root.position;
    const getCasterYaw = () => rRig.root.rotation.y;
    const getCasterPitch = () => rpRuntime?.pitch ?? 0;
    const getCasterTip = () => rRig.tip.getWorldPosition(new THREE.Vector3());
    const getCasterAim = () => {
      const rw = rRig.root.position;
      const pitch = getCasterPitch();
      const yaw = getCasterYaw();
      const cp = Math.cos(pitch);
      const dx = -Math.sin(yaw) * cp;
      const dy = Math.sin(pitch);
      const dz = -Math.cos(yaw) * cp;
      return new THREE.Vector3(rw.x + dx * 20, rw.y + 1.6 + dy * 20, rw.z + dz * 20);
    };

    const origin = new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z);
    const dir = new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z);
    if (dir.lengthSq() < 0.0001) dir.set(0, 0, 1);
    else dir.normalize();
    const target = new THREE.Vector3(msg.target.x, msg.target.y, msg.target.z);

    const { pan, scale } = this.remotePan(origin);
    sound.playRemoteAttack(msg.spellName, pan, scale);
    this.magicCircleAt(msg.spellName, origin, dir);
    const remoteTier = this.getSpellTier(msg.spellName);
    if (remoteTier >= 3) {
      const sp = MAGIC_CIRCLE_SPECS[msg.spellName] || MAGIC_CIRCLE_SPECS['Fireball'];
      this.spawnCastReleaseBurst(origin, dir, sp.c1, sp.c2, remoteTier);
      if (remoteTier >= 4) {
        const dist = origin.distanceTo(this.world.camGroup.position);
        if (dist < 16) {
          const proximity = 1 - dist / 16;
          this.shake = Math.max(this.shake, proximity * (remoteTier >= 5 ? 0.3 : 0.16));
        }
      }
    }

    switch (msg.spellName) {
      case 'Fireball': {
        const pj = this.shoot(0xfb923c, 0.65, origin, dir, 20, 30, castOwn, getMagmaCrackTex(), 'fire', msg.castId);
        pj.m.geometry = this.fireGeo;
        const corona = new THREE.Mesh(this.sphereGeo, createFresnelPlasmaMaterial(0xff5a1f, 0xfef08a, 0.85, 1.7, true));
        corona.scale.setScalar(1.38);
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: getAttackFlareTex(), color: 0xfb923c, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        halo.scale.setScalar(3.2);
        pj.m.add(corona, halo);
        pj.disposeVisual = true;
        pj.cols = [0xfb923c, 0xfde047, 0xef4444];
        pj.ori = true;
        pj.spin = 0;
        this.flashLight(origin, 0xff7a1a, 7, 0.25, 12);
        this.tail(pj.m, this.world.fireTex, 0xffaa44, 0.85, 3.2);
        break;
      }
      case 'Dark orb': {
        this.spawnDarkOrb(castOwn, origin, dir, msg.castId);
        break;
      }
      case 'Water orb': {
        if (msg.directFire) {
          this.launchWaterOrbProjectile(castOwn, origin.clone().addScaledVector(dir, 0.8), dir, msg.chargePower ?? 0.35, msg.castId);
        } else {
          const rWO = this.spawnWaterOrbStance(
            castOwn,
            getCasterPos,
            getCasterYaw,
            getCasterAim,
            msg.castId,
            () => {
              const idx = this.remoteWaterOrbs.findIndex((item) => item.castId === rWO.castId);
              if (idx >= 0) this.remoteWaterOrbs.splice(idx, 1);
            }
          );
          this.remoteWaterOrbs.push({ ...rWO, casterId: msg.casterId, isAlly });
          while (this.remoteWaterOrbs.length > 8) {
            const oldest = this.remoteWaterOrbs.shift();
            oldest?.cancel();
          }
        }
        break;
      }
      case 'Mud attack': {
        const pj = this.shoot(0x6b4a2e, 0.56, origin, dir, 17, 25, castOwn, this.world.mudTex, 'mud', msg.castId);
        pj.m.geometry = this.mudGeo;
        (pj.m.material as THREE.Material).dispose();
        pj.m.material = new THREE.MeshStandardMaterial({
          map: this.world.mudTex,
          roughness: 0.18,
          metalness: 0.14,
          emissive: 0x3b2312,
          emissiveIntensity: 0.35,
        });
        pj.cols = [0x6b4a2e, 0x4a3322, 0x8a6a45];
        pj.mud = true;
        pj.ori = true;
        pj.spin = 0;
        pj.disposeVisual = true;
        this.tail(pj.m, this.world.mudBubbleTex, 0x6b4a2e, 0.62, 1.8, false);
        break;
      }
      case 'Rock drill': {
        const pj = this.shoot(0xa3784a, 0.82, origin, dir, 28, 45, castOwn, getMagmaCrackTex(), 'rock', msg.castId);
        pj.m.geometry = this.drillGeo;
        (pj.m.material as THREE.Material).dispose();
        pj.m.material = new THREE.MeshStandardMaterial({
          map: getMagmaCrackTex(),
          color: 0xb08960,
          emissive: 0xc2410c,
          emissiveIntensity: 0.42,
          roughness: 0.78,
          flatShading: true,
        });
        const airShear = new THREE.Mesh(
          this.tailConeGeo,
          new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfdba74, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        airShear.scale.set(1.35, 1.35, 2.2);
        airShear.position.z = 0.25;
        pj.m.add(airShear);
        pj.ori = true;
        pj.spin = 0;
        pj.sr = 30;
        pj.cols = [0xa3784a, 0xfb923c, 0x6b5238];
        pj.nofx = false;
        pj.disposeVisual = true;
        break;
      }
      case 'Ice spike': {
        const up = new THREE.Vector3(0, 1, 0);
        (
          [
            [-0.1, 0.42, 12],
            [0, 0.64, 40],
            [0.1, 0.42, 12],
          ] as const
        ).forEach(([a, z, dm]) => {
          const pj = this.shoot(0x7dd3fc, z, origin, dir.clone().applyAxisAngle(up, a), 38, dm, castOwn, getCrystalFacetTex(), 'ice', msg.castId);
          pj.m.geometry = this.iceGeo;
          (pj.m.material as THREE.Material).dispose();
          pj.m.material = new THREE.MeshStandardMaterial({
            map: getCrystalFacetTex(),
            color: 0xbfe9ff,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.24,
            roughness: 0.34,
            metalness: 0.08,
            flatShading: true,
          });
          const prism = new THREE.Mesh(this.iceGeo, createIceCrystalMaterial(0x38bdf8, 0xf0f9ff, 0.82));
          prism.scale.setScalar(1.22);
          pj.m.add(prism);
          pj.ori = true;
          pj.spin = 0;
          pj.nofx = false;
          pj.disposeVisual = true;
          this.tail(pj.m, getArcaneRibbonTex(), 0x7dd3fc, 0.46, 2.1);
        });
        break;
      }
      case 'Steam attack': {
        const ps: THREE.Sprite[] = [];
        let t0 = 0;
        let em = 0;
        this.fx.push((dt) => {
          t0 += dt;
          if (t0 < 1.6) {
            em += dt * 32;
            while (em >= 1) {
              em--;
              const s = new THREE.Sprite(
                new THREE.SpriteMaterial({
                  map: this.world.steamTex,
                  color: 0xf2f7fb,
                  transparent: true,
                  opacity: 0,
                  depthWrite: false,
                  rotation: rnd() * 6.28,
                })
              );
              s.position.copy(origin);
              s.userData = {
                v: dir.clone().multiplyScalar(13 + rnd() * 5).add(new THREE.Vector3((rnd() - 0.5) * 1.6, 0.4 + rnd() * 0.8, (rnd() - 0.5) * 1.6)),
                a: 0,
                l: 1.8 + rnd() * 0.8,
                z: 0.5 + rnd() * 0.4,
                g: 2.2 + rnd() * 1.6,
              };
              this.world.scene.add(s);
              ps.push(s);
            }
          }
          for (let i = ps.length - 1; i >= 0; i--) {
            const s = ps[i];
            const u = s.userData as { v: THREE.Vector3; a: number; l: number; z: number; g: number };
            u.a += dt;
            const k = u.a / u.l;
            s.position.addScaledVector(u.v, dt);
            const sz = u.z + (u.g - u.z) * Math.sqrt(k);
            s.scale.set(sz, sz, 1);
            s.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.5;
            if (k >= 1) {
              this.world.scene.remove(s);
              s.material.dispose();
              ps.splice(i, 1);
            }
          }
          return t0 >= 1.6 && ps.length === 0;
        });
        break;
      }
      case 'Smoke screen': {
        const pos = getCasterPos();
        this.burst(0x555a60, origin, 6, 4, 0.9);
        this.blast(new THREE.Vector3(pos.x, pos.y + 1, pos.z), 0x64748b, 1.2, 4, false);
        break;
      }
      case 'Wind dash': {
        this.blast(origin, 0xcfefff, 0.45, 3.5);
        this.burst(0xcfefff, origin, 8, 5, 0.9);
        break;
      }
      case 'Wind burst': {
        const rp = getCasterPos();
        this.blast(new THREE.Vector3(rp.x, 0.15, rp.z), 0xcfefff, 0.7, 12, true);
        this.burst(0xe8f8ff, new THREE.Vector3(rp.x, rp.y + 1, rp.z), 12, 8, 0.7);
        break;
      }
      case 'Spike field': {
        const rp = getCasterPos();
        this.blast(new THREE.Vector3(rp.x, 0.1, rp.z), 0xc9a46a, 0.6, 12, true);
        this.burst(0xa8a8a0, new THREE.Vector3(rp.x, 0.5, rp.z), 10, 5, 0.8);
        break;
      }
      case 'Stone pillar': {
        const rp = getCasterPos();
        const cyaw = getCasterYaw();
        const fx = -Math.sin(cyaw);
        const fz = -Math.cos(cyaw);
        const px = rp.x + fx * 2.4;
        const pz = rp.z + fz * 2.4;
        const by = rp.y;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(1.8, 3.4, 0.9),
          new THREE.MeshStandardMaterial({
            map: this.world.stoneTex,
            emissive: 0xffd060,
            emissiveIntensity: 0.45,
            roughness: 0.9,
            flatShading: true,
          })
        );
        m.rotation.y = Math.atan2(fx, fz);
        m.position.set(px, by + 1.7, pz);
        this.world.scene.add(m);
        const entry: PillarEntry = { x: px, z: pz, a: m.rotation.y, by, m };
        this.pil.push(entry);
        this.blast(new THREE.Vector3(px, by + 0.1, pz), 0xe8d8a0, 0.5, 4, true);
        let t0 = 0;
        this.fx.push((dt) => {
          if (entry.broken) {
            this.world.scene.remove(m);
            m.geometry.dispose();
            (m.material as THREE.Material).dispose();
            return true;
          }
          t0 += dt;
          const sc = Math.max(0.01, Math.min(1, t0 / 0.35) * (1 - Math.max(0, (t0 - 7.5) / 0.6)));
          m.scale.set(sc, sc, sc);
          if (t0 > 8.2) {
            this.world.scene.remove(m);
            m.geometry.dispose();
            (m.material as THREE.Material).dispose();
            const idx = this.pil.indexOf(entry);
            if (idx >= 0) this.pil.splice(idx, 1);
            return true;
          }
          return false;
        });
        break;
      }
      case 'Lightning strike': {
        const x = target.x;
        const z = target.z;
        const warn = new THREE.Mesh(
          this.portalPlaneGeo,
          new THREE.MeshBasicMaterial({ map: mcTex('Lightning strike'), color: 0x9fd0ff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        warn.rotation.x = -Math.PI / 2;
        warn.scale.setScalar(1.85);
        warn.position.set(x, 0.08, z);
        this.world.scene.add(warn);
        let t0 = 0;
        let struck = false;
        this.fx.push((dt) => {
          t0 += dt;
          warn.rotation.z += dt * 4.5;
          if (!struck && t0 >= 0.4) {
            struck = true;
            this.flashLight(new THREE.Vector3(x, 1.5, z), 0x93c5fd, 12, 0.4, 18);
            this.blast(new THREE.Vector3(x, 0.1, z), 0xbfe0ff, 0.5, 6.4, true);
            this.burst(0xfff3b0, new THREE.Vector3(x, 0.8, z), 12, 7.5, 0.85);
          }
          if (t0 >= 0.78) {
            this.world.scene.remove(warn);
            (warn.material as THREE.Material).dispose();
            return true;
          }
          return false;
        });
        break;
      }
      case 'Tree root attack': {
        const rig = buildTreeRootPrisonModel({
          barkTex: getAncientBarkVeinTex(),
          groundTex: getRootSigilGroundTex(),
          leafTex: getRootLeafClusterTex(),
          flareTex: getAttackFlareTex(),
          radius: 2.05,
          height: 3.7,
        });
        rig.group.position.set(target.x, 0, target.z);
        this.world.scene.add(rig.group);
        this.burst(0x52341b, new THREE.Vector3(target.x, 0.4, target.z), 10, 4.8, 0.8);
        this.burst(0x4ade80, new THREE.Vector3(target.x, 0.85, target.z), 8, 3.8, 0.8);
        this.flashLight(new THREE.Vector3(target.x, 1.3, target.z), 0x4ade80, 6.5, 0.35, 11);
        let rt = 0;
        this.fx.push((dt) => {
          rt += dt;
          const grow = Math.min(1, rt / 0.42);
          const clamp = Math.min(1, Math.max(0, (rt - 0.3) / 0.3));
          const fade = 1 - Math.min(1, Math.max(0, rt - 2.6) / 0.65);
          rig.animate(dt, this.t, grow, fade, clamp);
          if (rt >= 3.28) {
            this.world.scene.remove(rig.group);
            rig.dispose();
            return true;
          }
          return false;
        });
        break;
      }
      case 'Grave hands': {
        const rig = buildGraveHandsModel({
          boneTex: getGraveBoneTex(),
          groundTex: getGraveRiftGroundTex(),
          wispTex: getGraveWispTex(),
          flareTex: getAttackFlareTex(),
          radius: 1.72,
        });
        rig.group.position.set(target.x, 0, target.z);
        rig.group.rotation.y = Math.atan2(dir.x, dir.z);
        this.world.scene.add(rig.group);
        this.burst(0x3b0764, new THREE.Vector3(target.x, 0.3, target.z), 10, 4.6, 0.8);
        this.burst(0xc084fc, new THREE.Vector3(target.x, 0.65, target.z), 8, 4.0, 0.8);
        this.flashLight(new THREE.Vector3(target.x, 1.2, target.z), 0xa855f7, 7.0, 0.4, 11);
        let gt = 0;
        this.fx.push((dt) => {
          gt += dt;
          const rise = Math.min(1, gt / 0.42);
          const lean = Math.min(1, Math.max(0, (gt - 0.38) / 0.45));
          const curl = Math.min(1, Math.max(0, (gt - 0.82) / 0.38));
          const fade = 1 - Math.min(1, Math.max(0, (gt - 2.9) / 0.6));
          const retract = Math.min(1, Math.max(0, (gt - 3.0) / 0.5));
          rig.animate(dt, this.t, rise * (1 - retract * 0.85), lean, curl, fade);
          if (gt >= 3.55) {
            this.world.scene.remove(rig.group);
            rig.dispose();
            return true;
          }
          return false;
        });
        break;
      }
      case 'Flame tornado': {
        const rp = getCasterPos();
        const d = new THREE.Vector3(target.x - rp.x, 0, target.z - rp.z);
        if (d.lengthSq() < 0.01) d.copy(dir).setY(0);
        d.normalize();
        const pos = new THREE.Vector3(rp.x, 0, rp.z).addScaledVector(d, 2);
        const rig = buildFireTornadoModel({
          bandTex: getFireTornadoBandTex(),
          groundTex: getFireTornadoVortexGroundTex(),
          smokeTex: getTornadoSmokeWispTex(),
          flareTex: getAttackFlareTex(),
          height: 7.4,
          baseRadius: 0.42,
          topRadius: 2.85,
        });
        rig.group.position.copy(pos);
        this.world.scene.add(rig.group);
        this.flashLight(pos.clone().setY(2.5), 0xff7a1a, 10, 0.45, 15);
        let t0 = 0;
        this.fx.push((dt) => {
          t0 += dt;
          pos.addScaledVector(d, 6 * dt);
          rig.group.position.copy(pos);
          const grow = Math.max(0.01, Math.min(1, t0 / 0.36));
          const fade = Math.min(1, Math.max(0, (3.6 - t0) / 0.5));
          rig.group.scale.setScalar(grow);
          rig.animate(dt, t0, fade, 1.0);
          if (rnd() < 0.48) {
            const ea = rnd() * Math.PI * 2;
            const er = 0.5 + rnd() * 2.1;
            this.spark(0xffa040, new THREE.Vector3(pos.x + Math.cos(ea) * er, 0.3 + rnd() * 5.6, pos.z + Math.sin(ea) * er), new THREE.Vector3(-Math.sin(ea) * 4, 2.5, Math.cos(ea) * 4), 0.45, 0.72);
          }
          if (t0 >= 4.0) {
            this.world.scene.remove(rig.group);
            rig.dispose();
            return true;
          }
          return false;
        });
        break;
      }
      case 'Crystal barrier': {
        const rp = getCasterPos();
        const cyaw = getCasterYaw();
        const fx = -Math.sin(cyaw);
        const fz = -Math.cos(cyaw);
        this.spawnCrystalBarrier(castOwn, rp.x + fx * 3.2, Math.max(0, rp.y), rp.z + fz * 3.2, cyaw);
        break;
      }
      case 'Small black hole': {
        const pos = target.clone();
        if (pos.y < 1) pos.y = 1.7;
        const bhRig = buildBlackHoleModel({
          accretionTex: getBlackHoleAccretionTex(),
          lensingTex: getBlackHoleLensingHaloTex(),
          flareTex: getAttackFlareTex(),
          radius: 1.0,
        });
        bhRig.group.position.copy(pos);
        this.world.scene.add(bhRig.group);
        this.flashLight(pos, 0x9333ea, 9, 0.45, 14);
        let t0 = 0;
        this.fx.push((dt) => {
          t0 += dt;
          const s = Math.max(0.01, Math.min(1, t0 / 0.35) * (1 - Math.max(0, (t0 - 4) / 0.5)));
          bhRig.animate(dt, t0, s);
          if (t0 >= 4.5) {
            this.world.scene.remove(bhRig.group);
            bhRig.dispose();
            return true;
          }
          return false;
        });
        break;
      }
      case 'Radiant beam': {
        const beamLen = 40;
        const g = new THREE.CylinderGeometry(0.28, 0.28, beamLen, 14, 1, true);
        g.rotateX(Math.PI / 2);
        const beamMat = createEnergyBeamMaterial(0xffffff, 0xfbbf24, 0.92);
        const m = new THREE.Mesh(g, beamMat);
        m.position.copy(origin).addScaledVector(dir, beamLen / 2);
        m.lookAt(origin.clone().addScaledVector(dir, beamLen));
        this.world.scene.add(m);
        this.flashLight(origin, 0xfde047, 10, 0.4, 15);
        let t0 = 0;
        this.fx.push((dt) => {
          t0 += dt;
          beamMat.uniforms.uOpacity.value = 0.92 * Math.max(0, 1 - t0 / 1.5);
          if (t0 >= 1.5) {
            this.world.scene.remove(m);
            m.geometry.dispose();
            beamMat.dispose();
            return true;
          }
          return false;
        });
        break;
      }
      case 'Shadow blink': {
        this.blast(origin, 0x8b5cf6, 0.45, 3.6);
        this.burst(0xa78bfa, origin, 10, 6, 0.9);
        break;
      }
      case 'Solar flare': {
        const pj = this.shoot(0xfbbf24, 0.84, origin, dir, 21, 36, castOwn, getMagmaCrackTex(), 'fire', msg.castId);
        pj.m.geometry = this.fireGeo;
        const corona = new THREE.Mesh(this.sphereGeo, createFirePlasmaMaterial(0xfef08a, 0xf59e0b, 0.88));
        corona.scale.setScalar(1.42);
        pj.m.add(corona);
        pj.disposeVisual = true;
        pj.cols = [0xfde047, 0xf97316, 0xfef08a];
        pj.ori = true;
        pj.spin = 0;
        pj.sr = 12;
        pj.statusEffect = 'burn';
        this.flashLight(origin, 0xfde047, 8, 0.28, 12);
        this.tail(pj.m, this.world.fireTex, 0xfbbf24, 1.0, 3.5);
        break;
      }
      case 'Meteor shower': {
        this.spawnMeteorShowerVolley(castOwn, target, msg.castId);
        break;
      }
      case 'Chain lightning': {
        this.spawnChainLightning(castOwn, origin, dir, msg.castId);
        break;
      }
      case 'Tsunami wave': {
        this.spawnTsunamiProjectile(castOwn, origin, dir, msg.castId);
        break;
      }
      case 'Supernova': {
        this.spawnSupernovaBomb(castOwn, target, msg.castId);
        break;
      }
      case 'Abyssal chains': {
        const maxR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS : 20;
        const rr = Math.hypot(target.x, target.z);
        const cx = rr > maxR ? (target.x / rr) * maxR : target.x;
        const cz = rr > maxR ? (target.z / rr) * maxR : target.z;
        this.spawnAbyssalChains(castOwn, cx, cz, msg.castId);
        break;
      }
      case 'Time dilation': {
        const maxR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS : 20;
        const rr = Math.hypot(target.x, target.z);
        const cx = rr > maxR ? (target.x / rr) * maxR : target.x;
        const cz = rr > maxR ? (target.z / rr) * maxR : target.z;
        this.spawnTimeDilationDome(castOwn, cx, cz);
        break;
      }
      case 'Gravity slam': {
        const maxR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS : 20;
        const rr = Math.hypot(target.x, target.z);
        const cx = rr > maxR ? (target.x / rr) * maxR : target.x;
        const cz = rr > maxR ? (target.z / rr) * maxR : target.z;
        this.spawnGravitySlam(castOwn, cx, cz, msg.castId);
        break;
      }
      case 'Arcane siphon': {
        this.spawnArcaneSiphon(castOwn, getCasterTip, dir, msg.castId);
        break;
      }
      case 'Void cataclysm': {
        this.spawnVoidCataclysm(castOwn, target, msg.castId);
        break;
      }
      case 'Sunburst': {
        const rp = getCasterPos();
        this.blast(new THREE.Vector3(rp.x, 0.14, rp.z), 0xfbbf24, 0.55, 11, true);
        this.blast(new THREE.Vector3(rp.x, rp.y + 1.2, rp.z), 0xfef08a, 0.48, 8.5, false);
        this.burst(0xfef08a, new THREE.Vector3(rp.x, rp.y + 1.2, rp.z), 14, 8, 0.8);
        break;
      }
      case 'Skylaunch': {
        const maxR = this.mode === 'multiplayer' ? OPEN_WORLD_RADIUS : 20;
        const rr = Math.hypot(target.x, target.z);
        const cx = rr > maxR ? (target.x / rr) * maxR : target.x;
        const cz = rr > maxR ? (target.z / rr) * maxR : target.z;
        this.spawnUpdraftColumn(cx, cz);
        break;
      }
      case 'Soul drain': {
        this.spawnSoulDrainVolley(
          castOwn,
          getCasterTip,
          () => {
            const rp = getCasterPos();
            return new THREE.Vector3(rp.x, rp.y + 1.6, rp.z);
          },
          getCasterYaw,
          (fromPos) => {
            const aimVec = target.clone().sub(fromPos);
            return aimVec.lengthSq() > 0.01 ? aimVec.normalize() : dir.clone();
          },
          msg.castId
        );
        break;
      }
      case 'Gate of blades': {
        const prevGate = this.remoteGates.get(msg.casterId);
        if (prevGate) {
          prevGate.cancel();
          this.remoteGates.delete(msg.casterId);
        }
        const rGate = this.spawnGateOfBladesVolley(
          castOwn,
          () => {
            const rp = getCasterPos();
            return new THREE.Vector3(rp.x, rp.y + 1.6, rp.z);
          },
          getCasterYaw,
          getCasterAim,
          msg.castId,
          () => {
            if (this.remoteGates.get(msg.casterId) === rGate) {
              this.remoteGates.delete(msg.casterId);
            }
          }
        );
        this.remoteGates.set(msg.casterId, rGate);
        break;
      }
      case 'Shadow clone': {
        this.spawnShadowClones(castOwn, getCasterPos, getCasterYaw, msg.casterId);
        break;
      }
      case 'Echo casting': {
        const prevEcho = this.remoteEchoes.get(msg.casterId);
        if (prevEcho) prevEcho.cancel();
        const rEcho = this.spawnEchoSilhouette(castOwn, msg.castId, getCasterPos, getCasterYaw, 9.5, msg.casterId);
        this.remoteEchoes.set(msg.casterId, rEcho);
        break;
      }
      case 'Stone shot': {
        this.spawnStoneShot(castOwn, getCasterPos, getCasterYaw, () => target.clone(), msg.castId);
        break;
      }
      case 'Void gale': {
        const prevVG = this.remoteVoidGales.get(msg.casterId);
        if (prevVG) {
          prevVG.cancel();
          this.remoteVoidGales.delete(msg.casterId);
        }
        const rVG = this.spawnVoidGaleStance(
          castOwn,
          getCasterTip,
          getCasterPos,
          getCasterYaw,
          () => target.clone(),
          msg.castId,
          () => {
            if (this.remoteVoidGales.get(msg.casterId) === rVG) {
              this.remoteVoidGales.delete(msg.casterId);
            }
          }
        );
        this.remoteVoidGales.set(msg.casterId, rVG);
        break;
      }
      case 'Cleave': {
        const activeVG = this.remoteVoidGales.get(msg.casterId);
        if (activeVG) {
          activeVG.transformToCleave(origin);
          this.remoteVoidGales.delete(msg.casterId);
        }
        this.spawnCleaveSlice(castOwn, origin, dir, msg.castId);
        break;
      }
      case 'Magma Proximity Mines': {
        this.spawnMagmaMines(castOwn, origin, dir, msg.castId, msg.casterId);
        break;
      }
      case 'Dimensional Swap': {
        this.spawnDimensionalSwapBolt(castOwn, origin, dir, msg.castId);
        break;
      }
      case 'Returning Void Chakram': {
        this.spawnReturningVoidChakram(
          castOwn,
          origin,
          dir,
          () => {
            const rp = getCasterPos();
            return new THREE.Vector3(rp.x, rp.y + 1.45, rp.z);
          },
          msg.castId
        );
        break;
      }
      default: {
        if (getRitualSpec(msg.comboKey)) {
          const rSpec = getRitualSpec(msg.comboKey);
          if (rSpec) {
            this.removeRemoteRitualFor(msg.casterId);
            this.executeRitualEruption(castOwn, rSpec, new THREE.Vector3(getCasterPos().x, 0, getCasterPos().z), msg.castId);
          }
          break;
        }
        if (isForbiddenSpell(msg.spellName)) {
          spawnForbiddenSpell(
            this.getForbiddenContext(),
            msg.spellName,
            castOwn,
            origin,
            dir,
            target,
            msg.castId,
            () => getCasterPos(),
            () => getCasterTip(),
            msg.spellName === 'Inferno Drive'
              ? {
                  skipForge: true,
                  chargePower: msg.chargePower ?? 0.65,
                }
              : undefined
          );
        }
        break;
      }
    }
  }

  private remoteBeamStartFor(casterId: string, isAlly = false, spellName?: 'Radiant beam' | 'Meteoric'): void {
    const kind: 'radiant' | 'meteoric' = spellName === 'Meteoric' ? 'meteoric' : 'radiant';
    const existing = this.remoteBeams.get(casterId);
    if (existing) {
      if (existing.kind === kind) return;
      this.remoteBeamStopFor(casterId);
    }
    const isMeteoric = kind === 'meteoric';
    const mb = (w: number, innerCol: number, outerCol: number, op: number, useShader: boolean) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(
        g,
        useShader
          ? createEnergyBeamMaterial(innerCol, outerCol, op)
          : new THREE.MeshBasicMaterial({
              map: getArcaneRibbonTex(),
              color: outerCol,
              transparent: true,
              opacity: op,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
      );
      m.userData.w = w;
      this.world.scene.add(m);
      return m;
    };
    const hg = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: isMeteoric ? 0xe879f9 : isAlly ? 0x38bdf8 : 0xfbbf24,
        transparent: true,
        opacity: isMeteoric ? 0.0 : 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hg.visible = !isMeteoric;
    this.world.scene.add(hg);

    let meteoricRig: MeteoricBeamRig | undefined;
    if (isMeteoric) {
      meteoricRig = buildMeteoricBeamModel({
        coreTex: getMeteoricBeamCoreTex(),
        impactTex: getMeteoricImpactSealTex(),
        flareTex: getAttackFlareTex(),
        outerRingTex: outerTex(59),
        muzzleCoreTex: coreTex('Meteoric'),
        radiusScale: 1.0,
      });
      this.world.scene.add(meteoricRig.group);
    }

    this.remoteBeams.set(casterId, {
      kind,
      B: isMeteoric
        ? []
        : [
            mb(0.12, 0xffffff, isAlly ? 0x7dd3fc : 0xfef08a, 0.95, true),
            mb(0.34, isAlly ? 0xe0f2fe : 0xfef3c7, isAlly ? 0x0284c7 : 0xf43f5e, 0.65, true),
            mb(0.72, isAlly ? 0x0284c7 : 0xfbbf24, isAlly ? 0x0284c7 : 0xfbbf24, 0.25, false),
          ],
      hg,
      meteoricRig,
      geos: [],
      mats: [],
    });
  }

  private remoteBeamStopFor(casterId: string): void {
    const beam = this.remoteBeams.get(casterId);
    if (!beam) return;
    beam.B.forEach((m) => {
      this.world.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    this.world.scene.remove(beam.hg);
    beam.hg.material.dispose();
    if (beam.meteoricRig) {
      this.world.scene.remove(beam.meteoricRig.group);
      beam.meteoricRig.dispose();
    }
    beam.geos.forEach((g) => g.dispose());
    beam.mats.forEach((m) => m.dispose());
    this.remoteBeams.delete(casterId);
  }

  private remoteBeamsStopAll(): void {
    for (const casterId of Array.from(this.remoteBeams.keys())) {
      this.remoteBeamStopFor(casterId);
    }
  }

  private remoteBeamsUpdate(): void {
    for (const [casterId, beam] of Array.from(this.remoteBeams.entries())) {
      const rp = this.remotePlayers.get(casterId);
      if (!rp || !rp.beamActive || rp.hp <= 0) {
        this.remoteBeamStopFor(casterId);
        continue;
      }
      const from = rp.rig.tip.getWorldPosition(new THREE.Vector3());
      const cp = Math.cos(rp.pitch);
      const dir = new THREE.Vector3(
        -Math.sin(rp.rig.root.rotation.y) * cp,
        Math.sin(rp.pitch),
        -Math.cos(rp.rig.root.rotation.y) * cp
      ).normalize();
      const len = this.remoteBeamClashLens.get(casterId) ?? (beam.kind === 'meteoric' ? 52 : 42);
      const fl = 1 + Math.sin(this.t * 55) * 0.1;
      const endPos = from.clone().addScaledVector(dir, len);
      beam.B.forEach((m) => {
        const w = (m.userData.w as number) * fl;
        m.scale.set(w, w, len);
        m.position.copy(from).addScaledVector(dir, len / 2);
        m.lookAt(endPos);
      });
      if (beam.meteoricRig) {
        beam.meteoricRig.update(0.016, this.t, from, endPos, this.camera.position, 1.0, fl);
      }
      beam.hg.position.copy(from);
      beam.hg.scale.setScalar(beam.kind === 'meteoric' ? 3.5 : 1.4);
    }
  }

  // ==================== LOOP ====================
  private scheduleNextTick(): void {
    if (this.destroyed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.destroyed || this.contextLost) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const deadline = performance.now() + 900;
      const poll = () => {
        if (this.destroyed || this.contextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && performance.now() < deadline) {
          this.frameId = window.setTimeout(poll, 16);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, this.run ? 250 : 1200);
        }
      };
      this.frameId = window.setTimeout(poll, 16);
      return;
    }
    this.frameId = window.setTimeout(cb, this.run ? 250 : 1200);
  }

  private tick = (): void => {
    if (this.destroyed || this.contextLost) return;
    const gl = this.renderer.getContext();
    if (gl.isContextLost()) {
      this.contextLost = true;
      return;
    }

    const now = performance.now();
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    let dt = rawDt;
    if (this.finisherSlowMo > 0) {
      this.finisherSlowMo = Math.max(0, this.finisherSlowMo - rawDt);
      const k = Math.min(1, (this.finisherSlowMo / 0.8) * 1.4);
      dt = rawDt * (1 - 0.52 * k);
    }
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
    } else {
      this.t += dt;
      if (this.run) {
        this.stepSimulation(dt);
      }
      this.stepVisuals(dt);
    }
    this.fr++;

    if (now - this.fs >= 1000) {
      const f = (this.fr * 1000) / (now - this.fs);
      this.fpsText = `${Math.round(f)} FPS · ${Math.round(this.pr * 100)}% res`;
      if (!this.isSoftwareGl) {
        if (f < 40 && this.pr > 0.75) {
          this.pr -= 0.25;
          this.handleResize();
        } else if (f > 57 && this.pr < this.qm) {
          this.pr = Math.min(this.qm, this.pr + 0.25);
          this.handleResize();
        }
      }
      this.fr = 0;
      this.fs = now;
    }

    this.world.scene.updateMatrixWorld();

    if (!this.contextLost && !gl.isContextLost()) {
      this.renderer.shadowMap.needsUpdate = this.sf++ % this.shf === 0;
      if (this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.world.scene, this.camera);
      }
    }

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.05) {
      this.hudThrottle = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  };

  private stepRuntimeStatusTimers(
    st: RuntimeStatusMap,
    dt: number,
    tgtId: string | undefined,
    pos: THREE.Vector3,
    targetHeight: number,
    canDamage: boolean,
    withPop: boolean
  ): void {
    const popPos = new THREE.Vector3(pos.x, pos.y + targetHeight + 0.4, pos.z);
    st.searDetonateCd = Math.max(0, st.searDetonateCd - dt);
    st.staticDischargeCd = Math.max(0, st.staticDischargeCd - dt);

    if (st.wet > 0) {
      st.wet = Math.max(0, st.wet - dt);
      if (rnd() < 0.22) {
        this.spark(0x38bdf8, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 0.8 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, -2.4, 0), 0.42, 0.32);
      }
    }
    if (st.chill > 0) {
      st.chill = Math.max(0, st.chill - dt);
      if (rnd() < 0.25) {
        this.spark(0xbae6fd, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.6 + rnd() * 1.6, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3((rnd() - 0.5) * 0.8, 0.5, (rnd() - 0.5) * 0.8), 0.45, 0.36);
      }
    }
    if (st.frostbitten > 0) {
      st.frostbitten = Math.max(0, st.frostbitten - dt);
      if (rnd() < 0.32) {
        this.spark(0x7dd3fc, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.5 + rnd() * 1.7, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3((rnd() - 0.5) * 0.5, 0.3, (rnd() - 0.5) * 0.5), 0.5, 0.42);
      }
    }
    if (st.shock > 0) {
      st.shock = Math.max(0, st.shock - dt);
      if (rnd() < 0.55) {
        this.spark(0xfde047, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.3, pos.y + 0.8 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.3), new THREE.Vector3((rnd() - 0.5) * 5, (rnd() - 0.5) * 4, (rnd() - 0.5) * 5), 0.22, 0.42);
      }
    }
    if (st.staticCharge > 0) {
      st.staticCharge = Math.max(0, st.staticCharge - dt);
      if (rnd() < 0.28) {
        this.spark(0x38bdf8, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.9 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3((rnd() - 0.5) * 3.5, 1.2, (rnd() - 0.5) * 3.5), 0.22, 0.35);
      }
    }
    if (st.brittle > 0) {
      st.brittle = Math.max(0, st.brittle - dt);
      if (rnd() < 0.24) {
        this.spark(0xf59e0b, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 0.7 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3((rnd() - 0.5) * 1.2, -1.6, (rnd() - 0.5) * 1.2), 0.4, 0.34);
      }
    }
    if (st.bleed > 0) {
      st.bleed = Math.max(0, st.bleed - dt);
      st.bleedTick -= dt;
      if (rnd() < 0.24) {
        this.spark(0xef4444, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 0.9 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3((rnd() - 0.5) * 1.4, -2.1, (rnd() - 0.5) * 1.4), 0.4, 0.34);
      }
      if (st.bleedTick <= 0 && canDamage) {
        st.bleedTick = 1.0;
        this.hurt(4, 'default', '#ef4444', undefined, !withPop, tgtId, popPos);
        if (withPop) {
          this.projectEnemyPop(4, '#ef4444', 'BLEED', popPos);
          this.burst(0xdc2626, new THREE.Vector3(pos.x, pos.y + 1.5, pos.z), 4, 3.2, 0.38);
        }
      }
    }
    if (st.burn > 0) {
      st.burn = Math.max(0, st.burn - dt);
      st.burnTick -= dt;
      if (rnd() < 0.28) {
        this.spark(0xf97316, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 0.7 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 2.2, 0), 0.4, 0.38);
      }
      if (st.burnTick <= 0 && canDamage) {
        st.burnTick = 0.9;
        this.hurt(5, 'fire', '#f97316', undefined, !withPop, tgtId, popPos);
        if (withPop) {
          this.projectEnemyPop(5, '#f97316', 'BURN', popPos);
          this.burst(0xf97316, new THREE.Vector3(pos.x, pos.y + 1.6, pos.z), 5, 3.8, 0.42);
        }
      }
    }
    if (st.blind > 0) {
      st.blind = Math.max(0, st.blind - dt);
      if (rnd() < 0.25) {
        this.spark(0x7c3aed, new THREE.Vector3(pos.x + (rnd() - 0.5) * 0.9, pos.y + 1.9 + rnd() * 0.6, pos.z + (rnd() - 0.5) * 0.9), new THREE.Vector3((rnd() - 0.5) * 0.7, 0.7, (rnd() - 0.5) * 0.7), 0.4, 0.34);
      }
    }
    if (st.bogged > 0) {
      st.bogged = Math.max(0, st.bogged - dt);
      if (rnd() < 0.2) {
        this.spark(0xa16207, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 0.35 + rnd() * 0.6, pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, -1.4, 0), 0.4, 0.36);
      }
    }
    if (st.rooted > 0) {
      st.rooted = Math.max(0, st.rooted - dt);
      if (rnd() < 0.22) {
        this.spark(0x4ade80, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.0, pos.y + 0.2 + rnd() * 0.8, pos.z + (rnd() - 0.5) * 1.0), new THREE.Vector3(0, 1.0, 0), 0.42, 0.36);
      }
    }
    if (st.weighted > 0) {
      st.weighted = Math.max(0, st.weighted - dt);
      if (rnd() < 0.2) {
        this.spark(0x6d28d9, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 1.0 + rnd(), pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3(0, -3.5, 0), 0.35, 0.38);
      }
    }
    if (st.soulbrand > 0) {
      st.soulbrand = Math.max(0, st.soulbrand - dt);
      if (rnd() < 0.22) {
        this.spark(0x2dd4bf, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 1.0 + rnd(), pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 1.5, 0), 0.4, 0.34);
      }
    }
    if (st.temporalSlow > 0) {
      st.temporalSlow = Math.max(0, st.temporalSlow - dt);
      if (rnd() < 0.22) {
        this.spark(0x67e8f9, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.8 + rnd() * 1.4, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3(0, 0.4, 0), 0.45, 0.36);
      }
    }
    if (st.sear > 0) {
      st.sear = Math.max(0, st.sear - dt);
      if (rnd() < 0.24) {
        this.spark(0xfde047, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.8 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3(0, 1.8, 0), 0.35, 0.36);
      }
    }
    if (st.staggered > 0) st.staggered = Math.max(0, st.staggered - dt);
    if (st.choked > 0) {
      st.choked = Math.max(0, st.choked - dt);
      if (rnd() < 0.22) {
        this.spark(0x94a3b8, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.0, pos.y + 1.4 + rnd() * 0.7, pos.z + (rnd() - 0.5) * 1.0), new THREE.Vector3(0, 0.9, 0), 0.45, 0.44);
      }
    }
    if (st.silenced > 0) st.silenced = Math.max(0, st.silenced - dt);
    if (st.disrupted > 0) st.disrupted = Math.max(0, st.disrupted - dt);
    if (st.melt > 0) {
      st.melt = Math.max(0, st.melt - dt);
      if (rnd() < 0.24) {
        this.spark(0xfb7185, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.1, pos.y + 0.7 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 1.4, 0), 0.38, 0.38);
      }
    }
    if (st.marked > 0) {
      st.marked = Math.max(0, st.marked - dt);
      if (rnd() < 0.22) {
        this.spark(0xe879f9, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.0, pos.y + targetHeight + 0.6, pos.z + (rnd() - 0.5) * 1.0), new THREE.Vector3(0, 0.8, 0), 0.32, 0.34);
      }
    }
    if (st.corrupted > 0) {
      st.corrupted = Math.max(0, st.corrupted - dt);
      if (rnd() < 0.24) {
        this.spark(0x9333ea, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.7 + rnd() * 1.5, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3((rnd() - 0.5) * 0.8, 1.2, (rnd() - 0.5) * 0.8), 0.42, 0.38);
      }
    }
    if (st.disoriented > 0) {
      st.disoriented = Math.max(0, st.disoriented - dt);
      if (rnd() < 0.24) {
        const a = this.t * 6 + rnd() * 2;
        this.spark(0xfef08a, new THREE.Vector3(pos.x + Math.cos(a) * 0.7, pos.y + targetHeight + 0.45, pos.z + Math.sin(a) * 0.7), new THREE.Vector3(0, 0.5, 0), 0.28, 0.32);
      }
    }
    if (st.magnetized > 0) {
      st.magnetized = Math.max(0, st.magnetized - dt);
      if (rnd() < 0.24) {
        this.spark(0x818cf8, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.3, pos.y + 0.8 + rnd() * 1.4, pos.z + (rnd() - 0.5) * 1.3), new THREE.Vector3(0, 0.4, 0), 0.32, 0.36);
      }
    }
    if (st.cursed > 0) {
      const prevCursed = st.cursed;
      st.cursed = Math.max(0, st.cursed - dt);
      if (rnd() < 0.26) {
        this.spark(0xc084fc, new THREE.Vector3(pos.x + (rnd() - 0.5) * 1.2, pos.y + 0.8 + rnd() * 1.6, pos.z + (rnd() - 0.5) * 1.2), new THREE.Vector3((rnd() - 0.5) * 1.2, 1.6, (rnd() - 0.5) * 1.2), 0.4, 0.4);
      }
      if (prevCursed > 0 && st.cursed <= 0 && st.cursedStoredDmg > 0) {
        const rup = Math.min(45, Math.max(10, Math.round(st.cursedStoredDmg)));
        st.cursedStoredDmg = 0;
        if (canDamage) {
          this.projectEnemyPop(rup, '#c084fc', 'VOID RUPTURE!', popPos);
          this.blast(popPos, 0x9333ea, 0.52, 5.2);
          this.burst(0xc084fc, popPos, 16, 9, 0.9);
          sound.playHit(rup, 'default');
          this.hurt(rup, 'default', '#c084fc', undefined, true, tgtId, popPos);
        }
      }
    }
  }

  private stepSimulation(dt: number): void {
    const camGroup = this.world.camGroup;
    const en = this.world.en;
    const tgt = this.getTargetPos();

    for (let i = this.timeZones.length - 1; i >= 0; i--) {
      this.timeZones[i].remaining -= dt;
      if (this.timeZones[i].remaining <= 0) this.timeZones.splice(i, 1);
    }
    const enemyInTimeSlow = this.timeZones.some(
      (tz) => tz.own !== 0 && Math.hypot(tgt.x - tz.x, tgt.z - tz.z) < tz.r
    );
    const playerInTimeSlow = this.timeZones.some(
      (tz) => !this.sameSide(tz.own, 1) && Math.hypot(camGroup.position.x - tz.x, camGroup.position.z - tz.z) < tz.r
    );

    const bossRate =
      (enemyInTimeSlow ? 0.35 : 1) *
      (this.enemyStatus.temporalSlow > 0 ? 0.5 : 1) *
      (this.enemyStatus.frostbitten > 0 ? 0.48 : this.enemyStatus.chill > 0 ? 0.68 : 1) *
      (this.enemyStatus.bogged > 0 ? 0.72 : 1) *
      (this.enemyStatus.rooted > 0 ? 0 : 1);
    if (this.holdT <= 0 && this.enemyStatus.shock <= 0) this.dph += dt * bossRate;
    this.holdT = Math.max(0, this.holdT - dt);

    const mpDead = this.isMpDead();
    const mpLocked = mpDead || (this.mode === 'multiplayer' && (this.mp.phase === 'countdown' || this.mp.phase === 'round_intermission' || this.mp.phase === 'ended'));
    const mpBound = this.mode === 'multiplayer' && performance.now() < this.localBoundUntil;
    if (mpDead) {
      this.rbStop();
      this.chOn = false;
      this.pendingReleaseAim = false;
      this.hcClear();
    } else if (mpLocked) {
      this.pendingReleaseAim = false;
    }

    // Charging, Active Rituals & Beam
    this.hcUpdate(dt);
    this.rbHold(dt);
    this.updateBossBeam(dt);
    this.resolveBeamClashes(dt);
    this.stepActiveRitual(dt);
    this.stepRemoteRituals(dt);
    if (!mpLocked && this.chOn) {
      this.chTime += dt;
      const curCombo = this.spc[this.queue.join('+')];
      const isCleaveHold = curCombo && curCombo.n === 'Cleave' && this.localVoidGale && this.localVoidGale.remaining === 3;
      const lc = isCleaveHold
        ? 0xef4444
        : this.queue.length
          ? ELEMENT_META[this.queue[this.queue.length - 1]].hex
          : 0xffffff;
      this.chgG.visible = true;
      this.chgG.material.color.set(lc);
      this.chgG.scale.setScalar(isCleaveHold ? 1.55 : 1.2);
      if (rnd() < 0.15) {
        const tp = this.world.tip.getWorldPosition(new THREE.Vector3());
        const o = tp.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.4));
        this.spark(lc, o, tp.clone().sub(o).multiplyScalar(3), 0.3, 0.35);
      }
    }

    // Step ground telegraph hazards (Meteor Rings & Lightning Zones)
    this.stepArenaHazards(dt);

    // Mode logic
    if (this.mode === 'duel') {
      if (this.duelFinisherPending) {
        this.php = Math.max(1, this.php);
        this.duelWinDelay -= dt;
        if (this.duelWinDelay <= 0) {
          this.duelFinisherPending = false;
          this.run = false;
          this.clearArenaHazards();
          sound.playVictory();
          this.cb.onGameEnd(true, 'Victory!', 'You defeated the arcane boss with a finishing move!', this.mode);
          return;
        }
      } else {
        const phaseSpec = getBossPhaseSpec(this.bossPhase);
        if (this.holdT <= 0 && this.enemyStatus.shock <= 0) {
          const bossCdRate =
            (enemyInTimeSlow ? 0.35 : 1) *
            (this.enemyStatus.temporalSlow > 0 ? 0.5 : 1) *
            (this.enemyStatus.blind > 0 ? 0.65 : 1) *
            (this.enemyStatus.choked > 0 ? 0.78 : 1) *
            (this.enemyStatus.frostbitten > 0 ? 0.52 : this.enemyStatus.chill > 0 ? 0.68 : 1);
          this.ebcd -= dt * bossCdRate;
          if (!this.bossBeam && this.ehp < this.emax * 0.85 && this.enemyStatus.silenced <= 0) {
            this.bossBeamCd -= dt * Math.min(1, bossCdRate * 1.1);
            if (this.bossBeamCd <= 0) {
              this.bossBeamCd = phaseSpec.beamCdMin + rnd() * phaseSpec.beamCdSpan;
              this.startBossBeam('boss');
            }
          }
          if (phaseSpec.hazardEnabled && this.enemyStatus.silenced <= 0) {
            this.bossHazardCd -= dt * Math.min(1, bossCdRate * 1.05);
            if (this.bossHazardCd <= 0) {
              this.bossHazardCd = phaseSpec.hazardCdMin + rnd() * phaseSpec.hazardCdSpan;
              this.bossRingSeq += 1;
              const hzKind: 'meteor' | 'lightning' =
                phaseSpec.hazardKind === 'mixed' && this.bossRingSeq % 2 === 0 ? 'lightning' : 'meteor';
              this.spawnArenaHazard(
                hzKind,
                camGroup.position.x + (rnd() - 0.5) * 2.2,
                camGroup.position.z + (rnd() - 0.5) * 2.2,
                phaseSpec.hazardRadius,
                phaseSpec.hazardDelay,
                phaseSpec.hazardDmg
              );
              if (this.bossPhase === 3) {
                const offsetAng = rnd() * Math.PI * 2;
                this.spawnArenaHazard(
                  hzKind === 'meteor' ? 'lightning' : 'meteor',
                  camGroup.position.x + Math.cos(offsetAng) * 4.8,
                  camGroup.position.z + Math.sin(offsetAng) * 4.8,
                  phaseSpec.hazardRadius * 0.85,
                  phaseSpec.hazardDelay + 0.25,
                  Math.max(12, phaseSpec.hazardDmg - 3)
                );
              }
            }
          }
        }
        if (this.ebcd <= 0 && this.holdT <= 0 && this.enemyStatus.shock <= 0 && !this.bossBeam) {
          if (this.enemyStatus.staticCharge > 0 && this.enemyStatus.staticDischargeCd <= 0 && this.ehp > 0) {
            this.enemyStatus.staticDischargeCd = 1.6;
            const zPos = new THREE.Vector3(en.position.x, 2.3, en.position.z);
            this.projectEnemyPop(9, '#38bdf8', 'STATIC DISCHARGE!', zPos);
            this.burst(0x38bdf8, zPos, 10, 7, 0.75);
            sound.playHit(16, 'lightning');
            this.hurt(9, 'lightning', '#38bdf8', undefined, true, undefined, zPos);
          }
          const hpFrac = 1 - Math.max(0, this.ehp / Math.max(1, this.emax));
          this.ebcd = Math.max(phaseSpec.shotMinCd, phaseSpec.shotBaseCd - hpFrac * 0.65);
          const f = new THREE.Vector3(en.position.x, 2.4, en.position.z);
          const to = new THREE.Vector3(camGroup.position.x, camGroup.position.y - 0.3, camGroup.position.z);
          if (this.enemyStatus.blind > 0 || this.enemyStatus.disoriented > 0) {
            to.add(new THREE.Vector3((rnd() - 0.5) * 14, (rnd() - 0.15) * 4.5, (rnd() - 0.5) * 14));
          } else if (this.enemyStatus.choked > 0) {
            to.add(new THREE.Vector3((rnd() - 0.5) * 7.5, (rnd() - 0.25) * 2.5, (rnd() - 0.5) * 7.5));
          }
          const baseDir = to.sub(f).normalize();
          this.bossShotSeq += 1;
          this.enemyFireShotToggle = !this.enemyFireShotToggle;
          const upAxis = new THREE.Vector3(0, 1, 0);
          if (phaseSpec.volleyCount > 1 && this.bossShotSeq % 2 === 0) {
            const count = phaseSpec.volleyCount;
            const spreadRad = count === 3 ? 0.17 : 0.13;
            const vCol = phaseSpec.colorHex;
            for (let vi = 0; vi < count; vi++) {
              const ang = (vi - (count - 1) / 2) * spreadRad;
              const vDir = baseDir.clone().applyAxisAngle(upAxis, ang);
              const vp = this.shoot(vCol, 0.48, f, vDir, 14.5 + this.bossPhase * 0.8, 10 + this.bossPhase, 0, null);
              vp.cols = [vCol, 0xffffff];
            }
          } else if (this.bossShotSeq % 3 === 0) {
            const elem = this.bossShotSeq % 6 === 0 || this.bossPhase === 3 ? 'ice' : 'fire';
            const rawHeavy = elem === 'fire' ? 22 : 20;
            const heavyDmg = elem === 'fire' && this.enemyStatus.wet > 0 ? Math.max(12, Math.round(rawHeavy * 0.82)) : rawHeavy;
            const col = elem === 'fire' ? 0xfb923c : 0x38bdf8;
            const hpj = this.shoot(col, 0.72, f, baseDir, 15.2 + (this.bossPhase - 1) * 0.8, heavyDmg, 0, elem === 'fire' ? this.world.fireTex : this.world.iceTex, elem);
            hpj.cols = elem === 'fire' ? [0xfb923c, 0xfde047, 0xef4444] : [0x7dd3fc, 0x38bdf8, 0xe0f2fe];
            this.tail(hpj.m, elem === 'fire' ? this.world.fireTex : this.world.iceTex, col, 0.72, 2.5);
          } else if (this.enemyFireShotToggle) {
            const rawFireDmg = 13 + this.bossPhase;
            const fireDmg = this.enemyStatus.wet > 0 ? Math.max(1, Math.round(rawFireDmg * 0.82)) : rawFireDmg;
            const fpj = this.shoot(0xff6622, 0.52, f, baseDir, 14.5, fireDmg, 0, this.world.fireTex, 'fire');
            fpj.cols = [0xff6622, 0xfbbf24, 0xff2200];
            this.tail(fpj.m, this.world.fireTex, 0xff7722, 0.55, 2.0);
          } else {
            this.shoot(phaseSpec.colorHex, 0.45, f, baseDir, 13.5, 10 + this.bossPhase, 0, null);
          }
          sound.playEnemyShoot();
        }
        if (this.php <= 0) {
          this.run = false;
          this.clearArenaHazards();
          sound.playDefeat();
          this.cb.onGameEnd(false, 'Defeated', `The arcane boss overwhelmed you in Phase ${this.bossPhase}. Try again.`, this.mode);
          return;
        }
        if (this.ehp <= 0) {
          this.run = false;
          this.clearArenaHazards();
          sound.playVictory();
          this.cb.onGameEnd(true, 'Victory!', 'You defeated all 3 phases of the Arcane Boss!', this.mode);
          return;
        }
      }
    } else if (this.mode === 'wave') {
      if (this.waveEnemies.length === 0) {
        if (this.waveClearTimer > 0) {
          this.waveClearTimer -= dt;
          if (this.waveClearTimer <= 0) {
            this.spawnWave(this.waveNum + 1);
          }
        }
      } else {
        if (this.waveEvent && this.holdT <= 0) {
          this.waveHazardCd -= dt;
          if (this.waveHazardCd <= 0) {
            this.waveHazardCd = this.waveEvent.hazardInterval + rnd() * 0.85;
            const hKind: 'meteor' | 'lightning' =
              this.waveEvent.hazardKind === 'mixed'
                ? rnd() < 0.5
                  ? 'meteor'
                  : 'lightning'
                : this.waveEvent.hazardKind;
            this.spawnArenaHazard(
              hKind,
              camGroup.position.x + (rnd() - 0.5) * 3.8,
              camGroup.position.z + (rnd() - 0.5) * 3.8,
              this.waveEvent.hazardRadius,
              this.waveEvent.hazardDelay,
              this.waveEvent.hazardDmg
            );
          }
        }
        const evSpeedMult = this.waveEvent ? this.waveEvent.enemySpeedMult : 1;
        const evCdMult = this.waveEvent ? this.waveEvent.enemyCdMult : 1;
        for (let wi = this.waveEnemies.length - 1; wi >= 0; wi--) {
          const we = this.waveEnemies[wi];
          const wp = we.rig.root.position;
          const st = we.status;
          const slowK =
            (this.timeZones.some((tz) => tz.own !== 0 && Math.hypot(wp.x - tz.x, wp.z - tz.z) < tz.r) ? 0.35 : 1) *
            (st.temporalSlow > 0 ? 0.5 : 1) *
            (st.frostbitten > 0 ? 0.48 : st.chill > 0 ? 0.68 : 1) *
            (st.bogged > 0 ? 0.72 : 1);

          // Apply directional knockback + dust skids
          if (we.knockVel.lengthSq() > 0.04) {
            wp.x += we.knockVel.x * dt;
            wp.z += we.knockVel.z * dt;
            if (we.knockVel.lengthSq() > 4.5 && rnd() < 0.65) {
              this.spark(0xb59b78, new THREE.Vector3(wp.x + (rnd() - 0.5) * 0.6, 0.14, wp.z + (rnd() - 0.5) * 0.6), new THREE.Vector3(-we.knockVel.x * 0.2, 1.4 + rnd(), -we.knockVel.z * 0.2), 0.35, 0.55);
            }
            we.knockVel.multiplyScalar(Math.max(0, 1 - 8.5 * dt));
            const rLim = Math.hypot(wp.x, wp.z);
            if (rLim > 18.5) {
              wp.x *= 18.5 / rLim;
              wp.z *= 18.5 / rLim;
            }
          }

          if (this.holdT <= 0 && st.shock <= 0) {
            const dx = camGroup.position.x - wp.x;
            const dz = camGroup.position.z - wp.z;
            const dist = Math.hypot(dx, dz) || 1;
            we.rig.root.rotation.y = Math.atan2(dx, dz);
            const strafeAng = Math.sin(this.t * (we.role === 'dasher' ? 2.1 : 1.4) + we.strafePhase);
            const preferredFar = we.role === 'sniper' ? 14.5 : we.role === 'dasher' ? 8.0 : 11.5;
            const preferredNear = we.role === 'sniper' ? 10.5 : we.role === 'dasher' ? 4.8 : 6.8;
            const approach = dist > preferredFar ? 1 : dist < preferredNear ? -0.65 : 0.15;
            const nx = dx / dist;
            const nz = dz / dist;
            let sx = -nz * strafeAng * 0.72 + nx * approach;
            let sz = nx * strafeAng * 0.72 + nz * approach;
            const moveK = st.rooted > 0 ? 0 : st.weighted > 0 ? 0.35 : 1;

            // Dasher surge behavior
            if (we.role === 'dasher') {
              we.dashCd -= dt * slowK;
              if (we.dashTimer > 0) {
                we.dashTimer -= dt;
                sx = we.dashDirX * 2.55;
                sz = we.dashDirZ * 2.55;
                if (rnd() < 0.45) {
                  this.spark(0xbef264, new THREE.Vector3(wp.x, wp.y + 0.8, wp.z), new THREE.Vector3(-sx, 0.8, -sz), 0.3, 0.35);
                }
              } else if (we.dashCd <= 0 && moveK > 0) {
                we.dashCd = 3.2 + rnd() * 1.4;
                we.dashTimer = 0.42;
                const side = rnd() < 0.5 ? 1 : -1;
                we.dashDirX = nx * 0.68 - nz * side * 0.73;
                we.dashDirZ = nz * 0.68 + nx * side * 0.73;
              }
            }

            if (we.sniperTelegraph <= 0) {
              wp.x += sx * we.speed * evSpeedMult * slowK * moveK * dt;
              wp.z += sz * we.speed * evSpeedMult * slowK * moveK * dt;
              const rl = Math.hypot(wp.x, wp.z);
              if (rl > 18.5) {
                wp.x *= 18.5 / rl;
                wp.z *= 18.5 / rl;
              }
            }

            // Sniper laser telegraph countdown
            if (we.sniperTelegraph > 0) {
              we.sniperTelegraph -= dt * slowK;
              const startPt = new THREE.Vector3(wp.x, wp.y + 1.85, wp.z);
              we.sniperAimPos.lerp(new THREE.Vector3(camGroup.position.x, camGroup.position.y - 0.3, camGroup.position.z), Math.min(1, dt * 4.2));
              if (!we.sniperLine) {
                const lGeo = new THREE.BufferGeometry().setFromPoints([startPt, we.sniperAimPos.clone()]);
                const lMat = new THREE.LineBasicMaterial({
                  color: 0x38bdf8,
                  transparent: true,
                  opacity: 0.82,
                });
                we.sniperLine = new THREE.Line(lGeo, lMat);
                this.world.scene.add(we.sniperLine);
              } else {
                const posAttr = we.sniperLine.geometry.getAttribute('position') as THREE.BufferAttribute;
                posAttr.setXYZ(0, startPt.x, startPt.y, startPt.z);
                posAttr.setXYZ(1, we.sniperAimPos.x, we.sniperAimPos.y, we.sniperAimPos.z);
                posAttr.needsUpdate = true;
                const lMat = we.sniperLine.material as THREE.LineBasicMaterial;
                lMat.opacity = 0.45 + 0.5 * Math.abs(Math.sin(this.t * 22));
              }
              if (we.sniperTelegraph <= 0) {
                if (we.sniperLine) {
                  this.disposeSniperLine(we.sniperLine);
                  we.sniperLine = null;
                }
                const dir = we.sniperAimPos.clone().sub(startPt).normalize();
                const spj = this.shoot(0x38bdf8, 0.42, startPt, dir, 22.5, we.dmg, 0, null, 'lightning');
                spj.cols = [0x38bdf8, 0xe0f2fe, 0xfacc15];
                sound.playEnemyShoot();
                we.shootCd = Math.max(2.6, 3.8 - Math.min(1.0, this.waveNum * 0.08)) * evCdMult + rnd() * 0.8;
              }
            } else {
              we.shootCd -= dt * slowK * (st.blind > 0 ? 0.65 : 1) * (st.choked > 0 ? 0.78 : 1);
              if (we.shootCd <= 0) {
                if (st.staticCharge > 0 && st.staticDischargeCd <= 0 && we.hp > 0) {
                  st.staticDischargeCd = 1.6;
                  const zPos = new THREE.Vector3(wp.x, wp.y + 2.0, wp.z);
                  this.projectEnemyPop(9, '#38bdf8', 'STATIC DISCHARGE!', zPos);
                  this.burst(0x38bdf8, zPos, 10, 7, 0.75);
                  sound.playHit(16, 'lightning');
                  this.hurt(9, 'lightning', '#38bdf8', undefined, true, we.id, zPos);
                  if (we.hp <= 0) continue;
                }
                if (we.role === 'sniper') {
                  we.sniperTelegraph = 0.95;
                  we.sniperAimPos.set(camGroup.position.x, camGroup.position.y - 0.3, camGroup.position.z);
                  continue;
                }
                we.shootCd = (Math.max(1.5, 3.0 - Math.min(1.1, this.waveNum * 0.08)) + rnd() * 0.9) * evCdMult;
                const f = new THREE.Vector3(wp.x, wp.y + (we.isBoss ? 2.2 : 1.75), wp.z);
                const to = new THREE.Vector3(camGroup.position.x, camGroup.position.y - 0.3, camGroup.position.z);
                if (st.blind > 0 || st.disoriented > 0) {
                  to.add(new THREE.Vector3((rnd() - 0.5) * 14, (rnd() - 0.15) * 4.5, (rnd() - 0.5) * 14));
                } else if (st.choked > 0) {
                  to.add(new THREE.Vector3((rnd() - 0.5) * 7.5, (rnd() - 0.25) * 2.5, (rnd() - 0.5) * 7.5));
                }
                const rawDmg = we.dmg;
                const finalDmg = we.hitKind === 'fire' && st.wet > 0 ? Math.max(1, Math.round(rawDmg * 0.82)) : rawDmg;
                const wpj = this.shoot(we.projCol, we.isBoss ? 0.5 : 0.4, f, to.sub(f), we.role === 'dasher' ? 15.2 : 13.5, finalDmg, 0, null, we.hitKind);
                wpj.cols = [we.projCol, 0xffffff];
                sound.playEnemyShoot();
              }
            }
          } else if (we.sniperLine) {
            this.disposeSniperLine(we.sniperLine);
            we.sniperLine = null;
            we.sniperTelegraph = 0;
          }

          this.stepRuntimeStatusTimers(st, dt, we.id, wp, we.isBoss ? 2.2 : 1.7, we.hp > 0, false);
          if (we.hp <= 0) continue;
        }
      }
      if (this.php <= 0) {
        this.run = false;
        this.clearArenaHazards();
        sound.playDefeat();
        this.cb.onGameEnd(false, 'Defeated', `Fell on Wave ${this.waveNum} (${this.waveKills} defeated).`, this.mode);
        return;
      }
    }

    // Status effects ticking & visuals (Boss/Practice target + Multiplayer visuals)
    if (this.mode === 'duel' || this.mode === 'practice') {
      this.stepRuntimeStatusTimers(this.enemyStatus, dt, undefined, tgt, 1.8, this.ehp > 0, true);
      if (this.mode === 'duel' && this.ehp <= 0 && !this.duelFinisherPending) {
        this.run = false;
        this.clearArenaHazards();
        sound.playVictory();
        this.cb.onGameEnd(true, 'Victory!', 'The arcane boss succumbed to your elemental afflictions!', this.mode);
        return;
      }
    } else if (this.mode === 'multiplayer') {
      const nowMs = Date.now();
      for (const rp of this.remotePlayers.values()) {
        if (!rp.rig.root.visible || rp.hp <= 0) continue;
        const rPos = rp.rig.root.position;
        if (rp.wetUntil > nowMs && rnd() < 0.24) {
          this.spark(0x38bdf8, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.8 + rnd() * 1.6, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, -2.4, 0), 0.42, 0.34);
        }
        if (rp.bleedUntil > nowMs && rnd() < 0.28) {
          this.spark(0xef4444, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.9 + rnd() * 1.5, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3((rnd() - 0.5) * 1.4, -2.0, (rnd() - 0.5) * 1.4), 0.4, 0.34);
        }
        if (rp.burnUntil > nowMs && rnd() < 0.32) {
          this.spark(rnd() < 0.5 ? 0xf97316 : 0xfbbf24, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.6 + rnd() * 1.6, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3((rnd() - 0.5) * 0.9, 2.4, (rnd() - 0.5) * 0.9), 0.42, 0.4);
        }
        if (rp.blindUntil > nowMs && rnd() < 0.28) {
          this.spark(0x7c3aed, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 0.9, rPos.y + 1.8 + rnd() * 0.7, rPos.z + (rnd() - 0.5) * 0.9), new THREE.Vector3((rnd() - 0.5) * 0.7, 0.6, (rnd() - 0.5) * 0.7), 0.4, 0.36);
        }
        if ((rp.extraStatuses.frostbitten ?? 0) > nowMs && rnd() < 0.26) {
          this.spark(0x7dd3fc, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.6 + rnd() * 1.6, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 0.4, 0), 0.45, 0.36);
        }
        if ((rp.extraStatuses.cursed ?? 0) > nowMs && rnd() < 0.26) {
          this.spark(0xc084fc, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.8 + rnd() * 1.5, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 1.5, 0), 0.4, 0.38);
        }
        if ((rp.extraStatuses.sear ?? 0) > nowMs && rnd() < 0.24) {
          this.spark(0xfde047, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.9 + rnd() * 1.4, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 1.7, 0), 0.35, 0.36);
        }
        if ((rp.extraStatuses.staticCharge ?? 0) > nowMs && rnd() < 0.26) {
          this.spark(0x38bdf8, new THREE.Vector3(rPos.x + (rnd() - 0.5) * 1.1, rPos.y + 0.9 + rnd() * 1.5, rPos.z + (rnd() - 0.5) * 1.1), new THREE.Vector3((rnd() - 0.5) * 3, 1.1, (rnd() - 0.5) * 3), 0.22, 0.35);
        }
      }
      if (this.localStatusUntil.burn > nowMs && rnd() < 0.28) {
        const fp = new THREE.Vector3(camGroup.position.x + (rnd() - 0.5) * 1.2, this.jy + 0.5 + rnd() * 1.4, camGroup.position.z + (rnd() - 0.5) * 1.2);
        this.spark(0xf97316, fp, new THREE.Vector3(0, 2.2, 0), 0.38, 0.36);
      }
    }

    const nowMsMove = Date.now();
    const mpRooted = this.mode === 'multiplayer' && this.localStatusUntil.rooted > nowMsMove;
    const mpShocked = this.mode === 'multiplayer' && this.localStatusUntil.shock > nowMsMove;
    const mpWeighted = this.mode === 'multiplayer' && this.localStatusUntil.weighted > nowMsMove;
    const mpImmobilized = mpLocked || mpBound || mpRooted || mpShocked;

    // Player movement
    const disorientSway =
      this.mode === 'multiplayer' && this.localStatusUntil.disoriented > nowMsMove
        ? Math.sin(this.t * 4.5) * 0.42 * dt
        : 0;
    this.pyaw += ((this.keys.q ? 1 : 0) - (this.keys.e ? 1 : 0)) * 2.4 * dt + this.tiltYawRate * dt + disorientSway;
    if (this.tiltPitchDelta !== 0) {
      this.apt = Math.max(-0.6, Math.min(0.8, this.apt + this.tiltPitchDelta));
      this.tiltPitchDelta = 0;
    }
    const fx = -Math.sin(this.pyaw);
    const fz = -Math.cos(this.pyaw);
    const kbFw = (this.keys.w || this.keys.arrowup ? 1 : 0) - (this.keys.s || this.keys.arrowdown ? 1 : 0);
    const kbSd = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0);
    const fwRaw = Math.max(-1, Math.min(1, kbFw + this.joyY));
    const sdRaw = Math.max(-1, Math.min(1, kbSd + this.joyX));
    const moveMag = Math.hypot(fwRaw, sdRaw);
    const fw = mpImmobilized ? 0 : moveMag > 1 ? fwRaw / moveMag : fwRaw;
    const sd = mpImmobilized ? 0 : moveMag > 1 ? sdRaw / moveMag : sdRaw;
    const mpMoveMult =
      this.mode === 'multiplayer'
        ? (this.localStatusUntil.frostbitten > nowMsMove ? 0.48 : this.localStatusUntil.chill > nowMsMove ? 0.68 : 1) *
          (this.localStatusUntil.bogged > nowMsMove ? 0.72 : 1) *
          (this.localStatusUntil.temporalSlow > nowMsMove ? 0.5 : 1) *
          (mpWeighted ? 0.65 : 1)
        : 1;
    const hasteMoveMult = performance.now() < this.zephyrHasteUntil ? 1.35 : 1;
    const masteryMoveMult = this.mode === 'multiplayer' ? 1 : this.masteryBonuses.moveSpeedMult;
    const moveSpeed = (this.fly.t > 0 ? 22 : 7) * (playerInTimeSlow ? 0.45 : 1) * mpMoveMult * masteryMoveMult * hasteMoveMult;

    if ((mpBound || mpRooted) && rnd() < 0.35) {
      this.spark(mpRooted ? 0x4ade80 : 0x8a4fd0, new THREE.Vector3(camGroup.position.x + (rnd() - 0.5) * 1.1, 0.3 + rnd() * 1.4, camGroup.position.z + (rnd() - 0.5) * 1.1), new THREE.Vector3(0, 1.2, 0), 0.5, 0.55);
    }

    const minZClamp = this.mode === 'multiplayer' ? -this.fly.b : -(4.5 + (this.fly.b - 9) * 1.58);
    camGroup.position.x = Math.max(-this.fly.b, Math.min(this.fly.b, camGroup.position.x + (fx * fw - fz * sd) * moveSpeed * dt));
    camGroup.position.z = Math.max(minZClamp, Math.min(this.fly.b, camGroup.position.z + (fz * fw + fx * sd) * moveSpeed * dt));

    if (!mpImmobilized && this.dsh.t > 0) {
      const dashScale = (playerInTimeSlow ? 0.45 : 1) * mpMoveMult;
      this.dsh.t -= dt;
      if (this.fly.t <= 0) {
        if (this.dsh.up && !mpWeighted) this.vy = 11;
        else if (this.jy > 0.05) this.vy = 0;
      }
      camGroup.position.x = Math.max(-this.fly.b, Math.min(this.fly.b, camGroup.position.x + this.dsh.x * dashScale * dt));
      camGroup.position.z = Math.max(minZClamp, Math.min(this.fly.b, camGroup.position.z + this.dsh.z * dashScale * dt));
      this.spark(0xcfefff, new THREE.Vector3(camGroup.position.x, camGroup.position.y - 1 + rnd() * 1.4, camGroup.position.z), new THREE.Vector3(), 0.35, 0.7 + rnd() * 0.5);
    }

    // Pillar collision
    this.pil.forEach((q) => {
      if (Math.abs(this.jy - q.by) > 1.2) return;
      const dx = camGroup.position.x - q.x;
      const dz = camGroup.position.z - q.z;
      const c = Math.cos(q.a);
      const s = Math.sin(q.a);
      let lx = dx * c - dz * s;
      let lz = dx * s + dz * c;
      const hw = 1.4;
      const hd = 0.95;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
        if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = Math.sign(lx || 1) * hw;
        else lz = Math.sign(lz || 1) * hd;
        camGroup.position.x = q.x + lx * c + lz * s;
        camGroup.position.z = q.z - lx * s + lz * c;
      }
    });

    // Jump & Double Jump
    if (this.jy === 0 && this.vy === 0) this.jc = 0;
    if (!mpImmobilized && !mpWeighted) {
      if (this.keys[' '] && this.jy === 0 && this.vy === 0) {
        this.vy = 10;
        this.jc = 1;
        sound.playJump(false);
      } else if (this.dj && this.jc < 2 && this.jy > 0 && this.fly.t <= 0) {
        this.vy = 10;
        this.jc = 2;
        sound.playJump(true);
        this.burst(0xcfefff, new THREE.Vector3(camGroup.position.x, camGroup.position.y - 1.4, camGroup.position.z), 5, 4, 0.8);
      }
    }
    this.dj = false;

    this.vy -= (mpWeighted ? 46 : 22) * dt;
    this.jy = Math.max(0, this.jy + this.vy * dt);
    if (this.jy === 0 && this.vy < 0) this.vy = 0;

    // Arena bounds, landmark colliders & opponent/dummy collision
    const targetBound =
      this.mode === 'multiplayer'
        ? this.fly.t > 0 || this.fly.g
          ? OPEN_WORLD_FLY_RADIUS
          : OPEN_WORLD_RADIUS
        : this.fly.t > 0 || this.fly.g
          ? OFFLINE_FLY_BOUND_RADIUS
          : OFFLINE_ARENA_RADIUS;
    this.fly.b += (targetBound - this.fly.b) * Math.min(1, dt * 2);
    this.resolveOpenWorldMoveCollision();
    const rr = Math.hypot(camGroup.position.x, camGroup.position.z);
    if (rr > this.fly.b) {
      camGroup.position.x *= this.fly.b / rr;
      camGroup.position.z *= this.fly.b / rr;
    }
    const minSep = this.mode === 'multiplayer' ? 2.2 : 2.8;
    for (const colTgt of this.getActiveTargets()) {
      const edx = camGroup.position.x - colTgt.pos.x;
      const edz = camGroup.position.z - colTgt.pos.z;
      const edd = Math.hypot(edx, edz);
      if (edd < minSep && Math.abs(this.jy - colTgt.pos.y) < 3.2 && edd > 0.001) {
        camGroup.position.x = colTgt.pos.x + (edx / edd) * minSep;
        camGroup.position.z = colTgt.pos.z + (edz / edd) * minSep;
      }
    }

    if (this.fly.t > 0) {
      this.fly.t -= dt * (mpWeighted ? 2.2 : 1);
      this.vy = 0;
      if (!mpLocked) {
        const maxAlt = this.mode === 'multiplayer' ? Math.min(16, OPEN_WORLD_MAX_HEIGHT - 2) : 11;
        if (this.keys[' '] && !mpWeighted) this.fly.alt = Math.min(maxAlt, this.fly.alt + 6 * dt);
        if (this.keys.shift || this.keys.c || this.touchDescend || mpWeighted) this.fly.alt = Math.max(2.5, this.fly.alt - 6 * dt);
      }
      this.jy += (this.fly.alt - this.jy) * Math.min(1, dt * 3);
      if (this.fly.t <= 0) this.fly.g = true;
    }
    if (this.fly.g) {
      this.vy = Math.max(this.vy, -5);
      if (this.jy === 0) this.fly.g = false;
    }

    this.shield = Math.max(0, this.shield - dt);
    if (this.enemyKnockVel.lengthSq() > 0.04) {
      this.enemyKnockOffset.addScaledVector(this.enemyKnockVel, dt);
      if (this.enemyKnockVel.lengthSq() > 4.5 && rnd() < 0.65) {
        this.spark(
          0xb59b78,
          new THREE.Vector3(en.position.x + (rnd() - 0.5) * 0.8, 0.14, en.position.z + (rnd() - 0.5) * 0.8),
          new THREE.Vector3(-this.enemyKnockVel.x * 0.2, 1.4 + rnd(), -this.enemyKnockVel.z * 0.2),
          0.35,
          0.6
        );
      }
      this.enemyKnockVel.multiplyScalar(Math.max(0, 1 - 8.5 * dt));
    }
    this.enemyKnockOffset.multiplyScalar(Math.max(0, 1 - 2.6 * dt));
    this.enemyKnockOffset.x = Math.max(-19, Math.min(19, this.enemyKnockOffset.x));
    this.enemyKnockOffset.z = Math.max(-19, Math.min(19, this.enemyKnockOffset.z));
    const bossMoveSpec = this.mode === 'duel' ? getBossPhaseSpec(this.bossPhase) : null;
    en.position.x = (bossMoveSpec ? Math.sin(this.dph * bossMoveSpec.moveSpeed) * bossMoveSpec.moveAmp : 0) + this.enemyKnockOffset.x;
    en.position.z = (this.mode === 'duel' || this.mode === 'practice' ? -8 : 0) + this.enemyKnockOffset.z;

    // Projectiles
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i];
      const projSlow = this.timeZones.some(
        (tz) => !this.sameSide(tz.own, p.own) && Math.hypot(p.m.position.x - tz.x, p.m.position.z - tz.z) < tz.r
      )
        ? 0.22
        : 1;
      const projDt = dt * projSlow;
      if (p.chakram) {
        if (p.chakram.phase === 'out') {
          p.v.addScaledVector(p.chakram.perp, Math.sin(p.age * 7.5) * 14 * projDt);
          if (p.age >= 0.62) {
            p.chakram.phase = 'hover';
            p.v.set(0, 0, 0);
            p.slicedTargetIds?.clear();
            p.slicedTarget = false;
            this.blast(p.m.position, 0x2dd4bf, 0.36, 3.0);
            this.burst(0xc084fc, p.m.position, 7, 5.5, 0.65);
          }
        } else if (p.chakram.phase === 'hover') {
          p.v.set(0, 0, 0);
          if (p.age >= 0.78) {
            p.chakram.phase = 'return';
            p.slicedTargetIds?.clear();
            p.slicedTarget = false;
            sound.playAttack('Returning Void Chakram');
          }
        } else {
          const retTarget = p.chakram.getReturnPos();
          const toCaster = retTarget.clone().sub(p.m.position);
          const distBack = toCaster.length();
          if (distBack < 1.35 && p.age > 0.85) {
            this.blast(p.m.position, 0x2dd4bf, 0.28, 2.1);
            this.burst(0xc084fc, p.m.position, 5, 4.5, 0.5);
            this.detachRibbonTrail(p);
            if (p.disposeVisual) this.disposeSwordVisual(p.m);
            else this.world.scene.remove(p.m);
            this.proj.splice(i, 1);
            continue;
          }
          if (distBack > 0.01) {
            p.v.copy(toCaster.normalize().multiplyScalar(36));
          }
        }
      } else if (this.sameSide(p.own, 1) && !p.stickOnGround) {
        const focusedTgt = this.getPrimaryTarget(p.m.position, p.v);
        const isMarked =
          this.mode === 'multiplayer'
            ? ((focusedTgt?.remotePlayer?.extraStatuses.marked ?? 0) > nowMsMove)
            : this.mode === 'wave'
              ? ((focusedTgt?.waveEnemy?.status.marked ?? 0) > 0)
              : this.enemyStatus.marked > 0;
        const isMagnetized =
          this.mode === 'multiplayer'
            ? ((focusedTgt?.remotePlayer?.extraStatuses.magnetized ?? 0) > nowMsMove)
            : this.mode === 'wave'
              ? ((focusedTgt?.waveEnemy?.status.magnetized ?? 0) > 0)
              : this.enemyStatus.magnetized > 0;
        if (p.home || isMarked || isMagnetized) {
          const homeTgt = this.getTargetPos(p.m.position, p.v);
          const tg = new THREE.Vector3(homeTgt.x, homeTgt.y + 1.5, homeTgt.z).sub(p.m.position).normalize().multiplyScalar(p.sp);
          const effRate = p.home ? Math.max(p.homeRate || 4, isMarked ? 6.5 : 0) : isMarked ? 6.0 : 3.2;
          p.v.lerp(tg, Math.min(1, effRate * projDt));
        }
      } else if (!this.sameSide(p.own, 1) && p.remoteHome && p.age < 0.85 && !mpDead) {
        const toPlayer = new THREE.Vector3(
          camGroup.position.x - p.m.position.x,
          camGroup.position.y - 0.3 - p.m.position.y,
          camGroup.position.z - p.m.position.z
        );
        if (toPlayer.lengthSq() > 4.5) {
          p.v.lerp(toPlayer.normalize().multiplyScalar(p.sp), Math.min(1, (p.homeRate || 3) * projDt));
        }
      }
      const prevPosX = p.m.position.x;
      const prevPosY = p.m.position.y;
      const prevPosZ = p.m.position.z;
      (p.prevPos ??= new THREE.Vector3()).set(prevPosX, prevPosY, prevPosZ);
      p.m.position.addScaledVector(p.v, projDt);
      if (p.chakram && p.m.position.y < 0.65) {
        p.m.position.y = 0.65;
        if (p.v.y < 0) p.v.y = 0;
      }
      p.age += projDt;
      p.m.scale.setScalar(p.fullScaleImmediate ? p.size : p.size * Math.min(1, 0.12 + p.age * 3));
      if (p.ribbon && !p.ribbon.detached) {
        const pts = p.ribbon.points;
        if (pts.length === 0 || pts[pts.length - 1].distanceToSquared(p.m.position) > 0.0016) {
          pts.push(p.m.position.clone());
          if (pts.length > p.ribbon.maxPts) pts.shift();
        }
      }
      if (p.airConeInterval !== undefined) {
        p.airConeCd = (p.airConeCd ?? 0) - projDt;
        if (p.airConeCd <= 0) {
          p.airConeCd = p.airConeInterval;
          this.spawnAirCone(p.m.position, p.v, p.col, Math.max(0.55, p.size * 0.9));
        }
      }
      if (p.waterOrb) {
        p.m.rotation.y += projDt * 4.5;
        if (p.waterOrbRing1) p.waterOrbRing1.rotation.z += projDt * 6.5;
        if (p.waterOrbRing2) p.waterOrbRing2.rotation.z -= projDt * 7.2;
        if (rnd() < 0.32) {
          this.spark(
            rnd() < 0.5 ? 0xbae6fd : 0x38bdf8,
            p.m.position.clone().add(new THREE.Vector3((rnd() - 0.5) * p.size, (rnd() - 0.5) * p.size, (rnd() - 0.5) * p.size)),
            new THREE.Vector3((rnd() - 0.5) * 1.4, 0.4 + rnd() * 0.8, (rnd() - 0.5) * 1.4),
            0.35,
            p.size * 0.8
          );
        }
      } else if (p.isTsunami) {
        p.m.lookAt(p.m.position.x + p.v.x, p.m.position.y, p.m.position.z + p.v.z);
      } else if (p.ori) {
        p.m.lookAt(p.m.position.x + p.v.x, p.m.position.y + p.v.y, p.m.position.z + p.v.z);
        p.spin = (p.spin || 0) + projDt * (p.sr || 8);
        p.m.rotateZ(p.spin);
      } else {
        p.m.rotation.x += projDt * 8;
        p.m.rotation.y += projDt * 6;
      }
      if (!p.nofx && rnd() < 0.12) {
        this.spark(p.cols ? p.cols[(rnd() * p.cols.length) | 0] : p.col, p.m.position, new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.8), 0.45, p.m.scale.x * 2.2);
      }
      p.life -= projDt;
      let hit = false;

      if (p.sliceThrough) {
        // Slice through or clash with opposing projectiles
        for (let j = 0; j < this.proj.length; j++) {
          const other = this.proj[j];
          if (other === p || other.slicedDestroyed || this.sameSide(other.own, p.own)) continue;
          const sliceRad = Math.max(p.isCleave ? 2.1 : 1.4, (p.hitRadius ?? 1.65) + (other.size ?? 0.4) * 0.45);
          const segX = p.m.position.x - prevPosX;
          const segY = p.m.position.y - prevPosY;
          const segZ = p.m.position.z - prevPosZ;
          const segLenSq = segX * segX + segY * segY + segZ * segZ;
          const tCl =
            segLenSq > 0.00001
              ? Math.max(
                  0,
                  Math.min(
                    1,
                    ((other.m.position.x - prevPosX) * segX + (other.m.position.y - prevPosY) * segY + (other.m.position.z - prevPosZ) * segZ) /
                      segLenSq
                  )
                )
              : 1;
          const dx = other.m.position.x - (prevPosX + segX * tCl);
          const dy = other.m.position.y - (prevPosY + segY * tCl);
          const dz = other.m.position.z - (prevPosZ + segZ * tCl);
          if (dx * dx + dy * dy + dz * dz < sliceRad * sliceRad) {
            if (other.sliceThrough) {
              const clashPos = p.m.position.clone().lerp(other.m.position, 0.5);
              this.blast(clashPos, p.isCleave || other.isCleave ? 0xef4444 : 0xa78bfa, 0.52, 4.5);
              this.burst(0xfef08a, clashPos, 14, 9, 0.9);
              sound.playSpellClash(p.isCleave || other.isCleave ? 1.35 : 1.1, 'blade');
              this.shake = Math.max(this.shake, 0.15);
              if (p.own === 1 || other.own === 1) {
                this.cb.onAttackClash?.({ reaction: 'blade', isBeamClash: false });
              }
              if (p.isCleave && !other.isCleave) {
                other.slicedDestroyed = true;
                this.detachRibbonTrail(other);
                this.projectEnemyPop(0, '#ef4444', 'CLEAVE OVERPOWER!', clashPos);
                if (other.stickOnGround || other.disposeVisual) this.disposeSwordVisual(other.m);
                else this.world.scene.remove(other.m);
              } else if (other.isCleave && !p.isCleave) {
                hit = true;
                this.projectEnemyPop(0, '#ef4444', 'CLEAVE OVERPOWER!', clashPos);
                break;
              } else {
                other.slicedDestroyed = true;
                this.detachRibbonTrail(other);
                hit = true;
                this.projectEnemyPop(0, '#e9d5ff', 'BLADE CLASH!', clashPos);
                if (other.stickOnGround || other.disposeVisual) this.disposeSwordVisual(other.m);
                else this.world.scene.remove(other.m);
                break;
              }
            } else {
              other.slicedDestroyed = true;
              this.detachRibbonTrail(other);
              this.blast(other.m.position, p.isCleave ? 0xef4444 : 0xe9d5ff, 0.24, p.isCleave ? 2.1 : 1.6);
              this.burst(p.isCleave ? 0xef4444 : 0xa855f7, other.m.position, 7, 6.5, 0.75);
              sound.playSpellClash(0.7, 'blade');
              if (other.stickOnGround || other.disposeVisual) this.disposeSwordVisual(other.m);
              else this.world.scene.remove(other.m);
            }
          }
        }

        // Slice through Stone Pillars
        const hitSet = p.isCleave ? (p.cleaveHitSet ??= new WeakSet()) : null;
        for (let j = this.pil.length - 1; j >= 0; j--) {
          const q = this.pil[j];
          if (hitSet && hitSet.has(q)) continue;
          const dx = p.m.position.x - q.x;
          const dz = p.m.position.z - q.z;
          const c = Math.cos(q.a);
          const s = Math.sin(q.a);
          const tol = p.isCleave ? 1.85 : 1.35;
          const pilTop = q.by + (q.cutHeight ?? 3.4);
          if (Math.abs(dx * c - dz * s) < tol && Math.abs(dx * s + dz * c) < (p.isCleave ? 1.35 : 0.95) && p.m.position.y > q.by - 0.5 && p.m.position.y < pilTop + 0.6) {
            if (p.isCleave && hitSet) {
              hitSet.add(q);
              const cutH = Math.max(0.45, Math.min((q.cutHeight ?? 3.4) - 0.25, p.m.position.y - q.by));
              if (cutH <= 0.65) {
                const prevH = q.cutHeight ?? 3.4;
                q.broken = true;
                q.thrown = true;
                this.pil.splice(j, 1);
                this.spawnSlicedPillarTop(q, p.v, q.by + cutH, prevH - cutH);
              } else {
                const prevH = q.cutHeight ?? 3.4;
                q.cutHeight = cutH;
                if (q.capMesh) q.capMesh.visible = false;
                this.spawnCutSeam(q.x, q.by + cutH, q.z, 1.82, 0.92, q.a, true, 4.0);
                this.spawnSlicedPillarTop(q, p.v, q.by + cutH, prevH - cutH);
              }
              sound.playBlock();
            } else {
              q.broken = true;
              q.thrown = true;
              this.pil.splice(j, 1);
              sound.playBlock();
              this.blast(p.m.position, 0xe9d5ff, 0.34, 2.4);
              this.burst(0xd6c7a9, new THREE.Vector3(q.x, q.by + 1.7, q.z), 10, 7, 0.9);
              this.burst(0xa855f7, p.m.position, 6, 6, 0.75);
            }
          }
        }

        // Slice through opposing Crystal Barriers (Cleave slices any barrier)
        for (let j = this.bar.length - 1; j >= 0; j--) {
          const b = this.bar[j];
          if (!p.isCleave && b.own === p.own) continue;
          if (p.isCleave && b.own === p.own && p.age < 0.14) continue;
          if (Math.hypot(p.m.position.x - b.x, p.m.position.z - b.z) < (b.r || 1.2) + (p.isCleave ? 1.2 : 0.6) && Math.abs(p.m.position.y - b.g.position.y) < b.h + 0.5) {
            b.broken = true;
            this.bar.splice(j, 1);
            sound.playBlock();
            this.spawnBarrierShatter(b.x, Math.max(1.2, p.m.position.y), b.z, 0x34d399);
            this.blast(p.m.position, p.isCleave ? 0xef4444 : 0xe9d5ff, 0.34, 2.5);
            this.burst(0x34d399, p.m.position, 10, 7, 0.85);
            this.burst(p.isCleave ? 0xef4444 : 0xa855f7, p.m.position, 6, 6, 0.75);
          }
        }

        if (p.isCleave && hitSet) {
          const segX = p.m.position.x - prevPosX;
          const segY = p.m.position.y - prevPosY;
          const segZ = p.m.position.z - prevPosZ;
          const segLenSq2D = segX * segX + segZ * segZ;

          // Slice arena rocks only where Cleave actually hits
          for (const rock of this.world.arenaRocks) {
            if (hitSet.has(rock)) continue;
            const rRad = Math.max(1.35, rock.s * 1.15 + 0.65);
            const tC =
              segLenSq2D > 0.00001
                ? Math.max(0, Math.min(1, ((rock.x - prevPosX) * segX + (rock.z - prevPosZ) * segZ) / segLenSq2D))
                : 1;
            const hitY = prevPosY + segY * tC;
            if (hitY < -0.2 || hitY > rock.s * 1.25 || hitY >= rock.cutHeight - 0.12) continue;
            const rx = prevPosX + segX * tC - rock.x;
            const rz = prevPosZ + segZ * tC - rock.z;
            if (rx * rx + rz * rz < rRad * rRad) {
              hitSet.add(rock);
              const actualCutY = this.world.sliceArenaRock(rock, hitY);
              this.spawnSlicedRockHalves(rock, p.v, actualCutY);
              sound.playBlock();
            }
          }

          // Slice arena pine & oak trees only at the exact hit height (top cut leaves lower tree standing!)
          for (const tree of this.world.arenaTrees) {
            if (hitSet.has(tree)) continue;
            const tC =
              segLenSq2D > 0.00001
                ? Math.max(0, Math.min(1, ((tree.x - prevPosX) * segX + (tree.z - prevPosZ) * segZ) / segLenSq2D))
                : 1;
            const hitY = prevPosY + segY * tC;
            const maxH = (tree.kind === 'pine' ? 7.8 : 6.4) * tree.s;
            if (hitY < -0.25 || hitY > maxH || hitY >= tree.cutHeight - 0.25) continue;
            const radAtY =
              tree.kind === 'pine'
                ? (hitY < 1.6 * tree.s ? 1.1 : 2.35) * tree.s
                : (hitY < 2.6 * tree.s ? 1.1 : 2.45) * tree.s;
            const tRad = Math.max(1.35, radAtY + 0.65);
            const tx = prevPosX + segX * tC - tree.x;
            const tz = prevPosZ + segZ * tC - tree.z;
            if (tx * tx + tz * tz < tRad * tRad) {
              hitSet.add(tree);
              const actualCutY = this.world.sliceArenaTree(tree, hitY);
              this.spawnSlicedTreeFall(tree, p.v, actualCutY);
              sound.playHit(28, 'rock');
            }
          }

          // Slice arena bushes, crates, barrels, hay bales at exact hit height
          for (const prop of this.world.arenaSmallProps) {
            if (hitSet.has(prop)) continue;
            const pRad = Math.max(1.15, prop.s * 1.1 + 0.55);
            const tC =
              segLenSq2D > 0.00001
                ? Math.max(0, Math.min(1, ((prop.x - prevPosX) * segX + (prop.z - prevPosZ) * segZ) / segLenSq2D))
                : 1;
            const hitY = prevPosY + segY * tC;
            const propTop = (prop.kind === 'crate' ? prop.s / 0.65 : prop.kind === 'bush' ? prop.s * 1.6 : 1.15) + 0.45;
            if (hitY < -0.2 || hitY > propTop || hitY >= prop.cutHeight - 0.12) continue;
            const px = prevPosX + segX * tC - prop.x;
            const pz = prevPosZ + segZ * tC - prop.z;
            if (px * px + pz * pz < pRad * pRad) {
              hitSet.add(prop);
              const actualCutY = this.world.sliceArenaSmallProp(prop, hitY);
              this.spawnSlicedPropTop(prop, p.v, actualCutY);
              sound.playBlock();
            }
          }

          // Scar and tear the ground whenever Cleave travels near the ground or skims along it
          if (p.m.position.y <= 2.4 || p.cleaveGroundSkim !== undefined) {
            const step2D = Math.hypot(segX, segZ);
            p.cleaveDistSinceScar = (p.cleaveDistSinceScar ?? 0) + step2D;
            if (p.cleaveDistSinceScar >= (p.cleaveGroundSkim !== undefined ? 0.95 : 1.45)) {
              p.cleaveDistSinceScar = 0;
              this.spawnGroundCleaveScar(p.m.position.x, p.m.position.z, Math.atan2(p.v.x, p.v.z), 2.5, 0.72);
            }
          }
          if (p.cleaveGroundSkim !== undefined) {
            p.cleaveGroundSkim -= dt;
            p.m.position.y = 0.42;
            if (p.cleaveGroundSkim <= 0) {
              hit = true;
            }
          }
        }
      }

      let hitTarget = false;
      let hitTargetX = p.m.position.x;
      let hitTargetY = p.m.position.y;
      let hitTargetZ = p.m.position.z;
      if (this.sameSide(p.own, 1)) {
        const segX = p.m.position.x - prevPosX;
        const segY = p.m.position.y - prevPosY;
        const segZ = p.m.position.z - prevPosZ;
        const segLenSq = segX * segX + segY * segY + segZ * segZ;

        for (const tgtObj of this.getActiveTargets()) {
          if (p.sliceThrough && p.slicedTargetIds?.has(tgtObj.id)) continue;
          const tClosest =
            segLenSq > 0.00001
              ? Math.max(
                  0,
                  Math.min(
                    1,
                    ((tgtObj.pos.x - prevPosX) * segX +
                      (tgtObj.pos.y + tgtObj.height - prevPosY) * segY +
                      (tgtObj.pos.z - prevPosZ) * segZ) /
                      segLenSq
                  )
                )
              : 1;
          const cx = prevPosX + segX * tClosest;
          const cy = prevPosY + segY * tClosest;
          const cz = prevPosZ + segZ * tClosest;
          const rad = Math.max(tgtObj.radius, p.hitRadius ?? 1.25);
          if (Math.hypot(cx - tgtObj.pos.x, cz - tgtObj.pos.z) < rad && Math.abs(cy - (tgtObj.pos.y + tgtObj.height)) < 1.9) {
            hitTarget = true;
            hitTargetX = cx;
            hitTargetY = cy;
            hitTargetZ = cz;
            if (p.sliceThrough) {
              (p.slicedTargetIds ??= new Set()).add(tgtObj.id);
              p.slicedTarget = true;
            }

            const firstVolleyEffect = !p.sharedHitTargets || !p.sharedHitTargets.has(tgtObj.id);
            if (firstVolleyEffect && p.sharedHitTargets) {
              p.sharedHitTargets.add(tgtObj.id);
            }

            if (p.own === 1) {
              const spCanFinish = this.mode !== 'multiplayer' && tgtObj.hp > 0;
              const isCleaveFinish =
                spCanFinish && Boolean(p.isCleave) && (tgtObj.hp <= tgtObj.maxHp * 0.35 || tgtObj.hp - p.dmg <= 0);
              const gateCid = p.castId || 'gate_sp';
              const isGateFinish =
                spCanFinish &&
                Boolean(p.stickOnGround) &&
                this.lastGateFinisherCastId !== gateCid &&
                (tgtObj.hp <= tgtObj.maxHp * 0.35 || tgtObj.hp - p.dmg <= 0);
              const appliedDmg =
                isCleaveFinish || isGateFinish ? Math.max(p.dmg, Math.ceil(tgtObj.hp)) : p.dmg;

              this.hurt(
                appliedDmg,
                p.hitKind || 'default',
                p.popColor ||
                  (p.hitKind === 'ice'
                    ? '#7dd3fc'
                    : p.hitKind === 'water'
                      ? '#38bdf8'
                      : p.hitKind === 'mud'
                        ? '#d9b78e'
                        : p.hitKind === 'rock'
                          ? '#d6c7a9'
                          : '#fb923c'),
                p.castId,
                isCleaveFinish || isGateFinish,
                tgtObj.id,
                new THREE.Vector3(hitTargetX, hitTargetY + 0.6, hitTargetZ),
                !firstVolleyEffect
              );

              if (isCleaveFinish) {
                this.spawnCleaveFinisher(tgtObj.pos, p.v, appliedDmg);
                if (this.mode === 'duel' && this.ehp <= 0 && !this.duelFinisherPending) {
                  this.duelFinisherPending = true;
                  this.duelWinDelay = 1.55;
                }
              } else if (isGateFinish) {
                this.lastGateFinisherCastId = gateCid;
                this.spawnGateFinisher(tgtObj.pos, appliedDmg);
                if (this.mode === 'duel' && this.ehp <= 0 && !this.duelFinisherPending) {
                  this.duelFinisherPending = true;
                  this.duelWinDelay = 1.65;
                }
              }

              if (firstVolleyEffect) {
                if (p.isSwapBolt) {
                  p.isSwapBolt = false;
                  if (this.mode !== 'multiplayer') {
                    this.executeOfflineDimensionalSwap(tgtObj);
                  }
                } else {
                  this.applyKnockback(tgtObj.id, p.v, Math.min(13, 3.5 + p.dmg * 0.16));
                }

                if (this.mode !== 'multiplayer' && p.statusEffect) {
                  this.applyStatusAndReaction(
                    tgtObj.id,
                    p.statusEffect,
                    p.statusEffect === 'wet' ? 8.0 : p.statusEffect === 'blind' ? 4.0 : 5.0,
                    new THREE.Vector3(hitTargetX, hitTargetY + 0.6, hitTargetZ),
                    p.castId
                  );
                } else if (this.mode !== 'multiplayer' && p.isCleave) {
                  this.applyStatusAndReaction(tgtObj.id, 'wind_burst', 0, new THREE.Vector3(hitTargetX, hitTargetY + 0.6, hitTargetZ), p.castId);
                }
                if (this.mode !== 'multiplayer' && p.extraStatusEffects?.length) {
                  for (const extraFx of p.extraStatusEffects) {
                    this.applyStatusAndReaction(
                      tgtObj.id,
                      extraFx,
                      extraFx === 'cursed' || extraFx === 'corrupted' ? 5.5 : 4.5,
                      new THREE.Vector3(hitTargetX, hitTargetY + 0.6, hitTargetZ),
                      p.castId
                    );
                  }
                }
              }

              if (p.heal && p.heal > 0) {
                if (firstVolleyEffect) {
                  const hitPos = p.m.position.clone();
                  for (let k = 0; k < 3; k++) {
                    const toCam = camGroup.position.clone().sub(hitPos).normalize().multiplyScalar(15 + rnd() * 6);
                    this.spark(k % 2 ? 0x2dd4bf : 0xa855f7, hitPos.clone(), toCam, 0.45, 0.45);
                  }
                }
                this.healLocalPlayer(p.heal, '#34d399', firstVolleyEffect ? 0.07 : 0);
              }
            }

            if (p.popColor === '#fbbf24') {
              this.blast(p.m.position, 0xfbbf24, 0.5, 4.8);
              this.burst(0xfde047, p.m.position, 10, 7, 1.0);
            }

            if (p.sliceThrough) {
              this.blast(p.m.position, p.isCleave ? 0xef4444 : 0xc084fc, 0.28, p.isCleave ? 2.8 : 2.0);
              this.burst(p.isCleave ? 0xfef2f2 : 0xe9d5ff, p.m.position, 8, 7, 0.85);
            } else {
              hit = true;
              if (p.stickOnGround) {
                this.spawnStuckSword(new THREE.Vector3(hitTargetX, hitTargetY, hitTargetZ), p.v, p.col, false);
              }
              break;
            }
          }
        }
      }

      if (!hit && !p.sliceThrough && p.own) {
        const hitOppBar = this.bar.find(
          (b) => !this.sameSide(b.own ?? 0, p.own) && Math.hypot(p.m.position.x - b.x, p.m.position.z - b.z) < (b.r || 1.2) && Math.abs(p.m.position.y - b.g.position.y) < b.h
        );
        if (hitOppBar) {
          hitOppBar.flash = 1.0;
          hit = true;
          if (p.stickOnGround) {
            this.spawnStuckSword(p.m.position, p.v, p.col, false);
          }
          sound.playBlock();
          this.blast(p.m.position, 0x6dffb0, 0.28, 2);
          this.burst(0xa7f3d0, p.m.position, 6, 5.5, 0.65);
        }
      }

      if (!hit && !this.sameSide(p.own, 1) && !p.sliceThrough && this.localWaterOrbs.length > 0) {
        for (let wi = 0; wi < this.localWaterOrbs.length; wi++) {
          const orb = this.localWaterOrbs[wi];
          const wPos = orb.pos;
          if (Math.hypot(p.m.position.x - wPos.x, p.m.position.z - wPos.z) < 1.48 && Math.abs(p.m.position.y - wPos.y) < 1.48) {
            hit = true;
            sound.playHit(16, 'water');
            if (orb.absorbHit(p.m.position)) {
              this.localWaterOrbs.splice(wi, 1);
              this.emitHud();
            }
            break;
          }
        }
      }

      if (!hit && !p.sliceThrough && this.remoteWaterOrbs.length > 0) {
        for (let wi = 0; wi < this.remoteWaterOrbs.length; wi++) {
          const orb = this.remoteWaterOrbs[wi];
          const orbOwn = orb.isAlly ? 1 : 0;
          if (this.sameSide(p.own, orbOwn)) continue;
          const rwPos = orb.pos;
          if (Math.hypot(p.m.position.x - rwPos.x, p.m.position.z - rwPos.z) < 1.48 && Math.abs(p.m.position.y - rwPos.y) < 1.48) {
            hit = true;
            sound.playHit(16, 'water');
            if (orb.absorbHit(p.m.position)) {
              this.remoteWaterOrbs.splice(wi, 1);
            }
            break;
          }
        }
      }

      if (!hit && !p.sliceThrough) {
        const reflectBar = this.bar.find(
          (b) => b.own !== 0 && !this.sameSide(p.own, b.own ?? 1) && Math.hypot(p.m.position.x - b.x, p.m.position.z - b.z) < (b.r || 1.2) && Math.abs(p.m.position.y - b.g.position.y) < b.h
        );
        if (reflectBar) {
          reflectBar.flash = 1.0;
          p.v.negate();
          p.own = reflectBar.own === 1 ? 1 : 2;
          p.dmg *= 1.5;
          p.home = false;
          p.col = 0x6dffb0;
          const rCid = this.nextCastId();
          p.castId = rCid;
          sound.playReflect();
          this.blast(p.m.position, 0x6dffb0, 0.34, 2.8);
          this.burst(0xa7f3d0, p.m.position, 8, 6.2, 0.72);
          this.projectEnemyPop(0, '#34d399', 'REFLECT!', p.m.position);
          if (this.mode === 'multiplayer' && reflectBar.own === 1) {
            const rDir = p.v.clone().normalize();
            this.sendWs({
              type: 'reflect_cast',
              castId: rCid,
              origin: { x: p.m.position.x, y: p.m.position.y, z: p.m.position.z },
              dir: { x: rDir.x, y: rDir.y, z: rDir.z },
              dmgHint: p.dmg,
              hitKind: p.hitKind,
            });
          }
        }
      }

      if (!hit && !this.sameSide(p.own, 1) && !mpDead && (!p.sliceThrough || !p.slicedTarget)) {
        const segX = p.m.position.x - prevPosX;
        const segY = p.m.position.y - prevPosY;
        const segZ = p.m.position.z - prevPosZ;
        const segLenSq = segX * segX + segY * segY + segZ * segZ;
        const py = camGroup.position.y - 0.3;
        const tClosest =
          segLenSq > 0.00001
            ? Math.max(
                0,
                Math.min(
                  1,
                  ((camGroup.position.x - prevPosX) * segX + (py - prevPosY) * segY + (camGroup.position.z - prevPosZ) * segZ) /
                    segLenSq
                )
              )
            : 1;
        const cx = prevPosX + segX * tClosest;
        const cy = prevPosY + segY * tClosest;
        const cz = prevPosZ + segZ * tClosest;
        const incomingRad = p.hitRadius ? Math.max(1.15, p.hitRadius * 0.85) : 1.15;
        if (Math.hypot(cx - camGroup.position.x, cz - camGroup.position.z) < incomingRad && Math.abs(cy - py) < 1.65) {
          if (this.mode !== 'multiplayer') {
            this.applyPlayerDamage(p.dmg, '#ff3b3b', 0.35);
          }
          if (p.sliceThrough) {
            p.slicedTarget = true;
            this.blast(p.m.position, p.isCleave ? 0xef4444 : 0xc084fc, 0.26, p.isCleave ? 2.6 : 2.0);
          } else {
            hit = true;
            if (p.stickOnGround) {
              this.spawnStuckSword(new THREE.Vector3(cx, cy, cz), p.v, p.col, false);
            }
          }
        }
      }

      // Active Tornado clashes & element infusions
      if (!hit && !p.sliceThrough && !p.slicedDestroyed && this.activeTornadoes.length > 0) {
        for (const tor of this.activeTornadoes) {
          if (tor.life <= 0) continue;
          const kP = p.hitKind || 'default';
          const dist2D = Math.hypot(p.m.position.x - tor.pos.x, p.m.position.z - tor.pos.z);
          if (dist2D >= tor.radius + p.size * 0.45 || p.m.position.y < -0.2 || p.m.position.y >= 6.6) continue;

          if (this.sameSide(tor.own, p.own)) {
            const infKind: 'fire' | 'water' | 'light' | 'void' | 'earth' =
              kP === 'water' || kP === 'ice' || p.waterOrb
                ? 'water'
                : kP === 'light' || kP === 'lightning'
                  ? 'light'
                  : kP === 'fire'
                    ? 'fire'
                    : kP === 'rock' || kP === 'mud'
                      ? 'earth'
                      : 'void';
            if (!tor.infused.has(infKind)) {
              tor.onInfuse?.(infKind, p.m.position, p.castId, p.own);
              hit = true;
              break;
            }
          } else {
            if (kP === 'water' || kP === 'ice' || p.waterOrb) {
              hit = true;
              this.blast(p.m.position, 0xe2e8f0, 0.5, 4.8);
              for (let s = 0; s < 10; s++) {
                this.spark(0xe2e8f0, p.m.position.clone(), new THREE.Vector3((rnd() - 0.5) * 9, 1.8 + rnd() * 4.5, (rnd() - 0.5) * 9), 0.7, 1.15);
              }
              this.projectEnemyPop(0, '#e2e8f0', 'STEAM CLASH!', p.m.position);
              sound.playSpellClash(1.05, 'steam');
              tor.onInfuse?.('water', p.m.position, p.castId, p.own);
              break;
            } else if (kP === 'fire' || kP === 'light' || kP === 'lightning') {
              const infKind = kP === 'fire' ? 'fire' : 'light';
              if (!tor.infused.has(infKind)) {
                tor.onInfuse?.(infKind, p.m.position, p.castId, p.own);
                hit = true;
                break;
              }
            }
            if (p.dmg <= 20) {
              hit = true;
              this.blast(p.m.position, 0xff7a1a, 0.36, 3.2);
              this.burst(0xfde047, p.m.position, 7, 7, 0.78);
              this.projectEnemyPop(0, '#fb923c', 'VORTEX DEFLECT!', p.m.position);
              sound.playSpellClash(0.8, 'power');
              break;
            }
          }
        }
      }

      // Active Black Hole element infusions
      if (!hit && !p.sliceThrough && !p.slicedDestroyed && this.activeBlackHoles.length > 0) {
        for (const bh of this.activeBlackHoles) {
          if (bh.life <= 0) continue;
          const dd = p.m.position.distanceTo(bh.pos);
          const triggerDist = this.sameSide(bh.own, p.own) ? bh.radius : 1.45;
          if (dd < triggerDist) {
            const kP = p.hitKind || 'default';
            const bhKind: 'fire' | 'water' | 'light' | 'earth' | null =
              kP === 'fire'
                ? 'fire'
                : kP === 'water' || kP === 'ice' || p.waterOrb
                  ? 'water'
                  : kP === 'light' || kP === 'lightning'
                    ? 'light'
                    : kP === 'rock' || kP === 'mud'
                      ? 'earth'
                      : null;
            if (bhKind && !bh.infused.has(bhKind)) {
              bh.onInfuse?.(bhKind, p.m.position, p.castId, p.own);
              hit = true;
              break;
            }
          }
        }
      }

      // Mid-air Spell Clashes between opposing projectiles (swept segment check + elemental reactions + power deadlocks)
      if (!hit && !p.sliceThrough && !p.slicedDestroyed) {
        for (let j = i - 1; j >= 0; j--) {
          const other = this.proj[j];
          if (other.slicedDestroyed || other.sliceThrough || this.sameSide(other.own, p.own)) continue;
          const clashRad = Math.max(0.95, (p.size + other.size) * 0.78 + other.sp * projDt * 0.45);
          const segX = p.m.position.x - prevPosX;
          const segY = p.m.position.y - prevPosY;
          const segZ = p.m.position.z - prevPosZ;
          const segLenSq = segX * segX + segY * segY + segZ * segZ;
          const tCl =
            segLenSq > 0.00001
              ? Math.max(
                  0,
                  Math.min(
                    1,
                    ((other.m.position.x - prevPosX) * segX + (other.m.position.y - prevPosY) * segY + (other.m.position.z - prevPosZ) * segZ) /
                      segLenSq
                  )
                )
              : 1;
          const cx = prevPosX + segX * tCl;
          const cy = prevPosY + segY * tCl;
          const cz = prevPosZ + segZ * tCl;
          const dx = other.m.position.x - cx;
          const dy = other.m.position.y - cy;
          const dz = other.m.position.z - cz;
          if (dx * dx + dy * dy + dz * dz < clashRad * clashRad) {
            const clashPos = new THREE.Vector3(cx, cy, cz).lerp(other.m.position, 0.5);
            const outcome = this.resolveProjectileClash(p, other, clashPos);
            if (outcome === 'destroy_other') {
              other.slicedDestroyed = true;
              this.detachRibbonTrail(other);
              if (other.stickOnGround || other.disposeVisual) this.disposeSwordVisual(other.m);
              else this.world.scene.remove(other.m);
            } else if (outcome === 'destroy_self') {
              hit = true;
            } else {
              hit = true;
              other.slicedDestroyed = true;
              this.detachRibbonTrail(other);
              if (other.stickOnGround || other.disposeVisual) this.disposeSwordVisual(other.m);
              else this.world.scene.remove(other.m);
            }
            break;
          }
        }
      }

      if (!hit && (!p.own || p.stickOnGround || p.isSwapBolt || (p.bouncesRemaining ?? 0) > 0) && !p.sliceThrough) {
        const hitPil = this.pil.find((q) => {
          if (p.own && p.age < 0.12) return false;
          const dx = p.m.position.x - q.x;
          const dz = p.m.position.z - q.z;
          const c = Math.cos(q.a);
          const s = Math.sin(q.a);
          return Math.abs(dx * c - dz * s) < 1 && Math.abs(dx * s + dz * c) < 0.55 && p.m.position.y > q.by + 0.4 && p.m.position.y < q.by + (q.cutHeight ?? 3.4) + 0.6;
        });
        if (hitPil) {
          if ((p.bouncesRemaining ?? 0) > 0) {
            p.bouncesRemaining!--;
            const nVec = new THREE.Vector3(Math.sin(hitPil.a), 0, Math.cos(hitPil.a));
            if (nVec.dot(p.v) > 0) nVec.negate();
            p.v.reflect(nVec);
            p.m.position.addScaledVector(nVec, 0.65);
            this.blast(p.m.position, 0xbae6fd, 0.25, 1.8);
            this.burst(0x7dd3fc, p.m.position, 6, 6, 0.55);
            sound.playBlock();
          } else {
            hit = true;
            if (p.stickOnGround) {
              this.spawnStuckSword(p.m.position, p.v, p.col, false);
            }
            sound.playBlock();
          }
        }
      }

      if (!hit && (p.stickOnGround || p.isSwapBolt || (p.bouncesRemaining ?? 0) > 0)) {
        for (const rock of this.world.arenaRocks) {
          if (rock.sliced && rock.cutHeight <= 0.28 * rock.s) continue;
          if (
            Math.hypot(p.m.position.x - rock.x, p.m.position.z - rock.z) < rock.s * 1.15 &&
            p.m.position.y < Math.min(rock.cutHeight, rock.s * 1.65)
          ) {
            if ((p.bouncesRemaining ?? 0) > 0) {
              p.bouncesRemaining!--;
              const nVec = new THREE.Vector3(p.m.position.x - rock.x, 0.15, p.m.position.z - rock.z).normalize();
              p.v.reflect(nVec);
              p.m.position.addScaledVector(nVec, 0.7);
              this.blast(p.m.position, 0xbae6fd, 0.25, 1.8);
              this.burst(0x7dd3fc, p.m.position, 6, 6, 0.55);
              sound.playBlock();
            } else {
              hit = true;
              if (p.stickOnGround) {
                this.spawnStuckSword(p.m.position, p.v, p.col, false);
              }
              sound.playHit(10, 'rock');
            }
            break;
          }
        }
        if (!hit && (p.stickOnGround || p.isSwapBolt)) {
          for (const tree of this.world.arenaTrees) {
            if (
              Math.hypot(p.m.position.x - tree.x, p.m.position.z - tree.z) < 0.55 * tree.s &&
              p.m.position.y < Math.min(tree.cutHeight, 5.5 * tree.s)
            ) {
              hit = true;
              if (p.stickOnGround) {
                this.spawnStuckSword(p.m.position, p.v, p.col, false);
              }
              sound.playHit(10, 'rock');
              break;
            }
          }
        }
      }

      if (!hit && (p.own || p.stickOnGround || p.isCleave) && p.m.position.y <= (p.isCleave ? 0.42 : p.sliceThrough ? 0.02 : 0.25) && p.v.y < 0) {
        if (p.isCleave && p.cleaveGroundSkim === undefined) {
          // Cleave damages and tears a glowing trench along the ground instead of fizzling out
          p.m.position.y = 0.42;
          const horiz = new THREE.Vector3(p.v.x, 0, p.v.z);
          if (horiz.lengthSq() < 0.01) horiz.set(-Math.sin(this.pyaw), 0, -Math.cos(this.pyaw));
          p.v.copy(horiz.normalize().multiplyScalar(42));
          p.cleaveGroundSkim = 0.42;
          p.cleaveDistSinceScar = 0;
          this.spawnGroundCleaveScar(p.m.position.x, p.m.position.z, Math.atan2(p.v.x, p.v.z), 4.6, 1.05);
          this.blast(new THREE.Vector3(p.m.position.x, 0.08, p.m.position.z), 0xef4444, 0.44, 4.2, true);
          this.burst(0x78553a, p.m.position, 12, 8.5, 0.95);
          this.shake = Math.max(this.shake, 0.2);
          sound.playHit(36, 'rock');
          if (p.own === 1) {
            for (const tgtObj of this.getActiveTargets()) {
              if (p.slicedTargetIds?.has(tgtObj.id)) continue;
              if (Math.hypot(p.m.position.x - tgtObj.pos.x, p.m.position.z - tgtObj.pos.z) < 3.4) {
                (p.slicedTargetIds ??= new Set()).add(tgtObj.id);
                p.slicedTarget = true;
                const isCleaveFinish =
                  this.mode !== 'multiplayer' && tgtObj.hp > 0 && (tgtObj.hp <= tgtObj.maxHp * 0.35 || tgtObj.hp - p.dmg <= 0);
                const appliedDmg = isCleaveFinish ? Math.max(p.dmg, Math.ceil(tgtObj.hp)) : p.dmg;
                this.hurt(appliedDmg, 'fire', '#ef4444', p.castId, isCleaveFinish, tgtObj.id, tgtObj.pos);
                if (isCleaveFinish) {
                  this.spawnCleaveFinisher(tgtObj.pos, p.v, appliedDmg);
                  if (this.mode === 'duel' && this.ehp <= 0 && !this.duelFinisherPending) {
                    this.duelFinisherPending = true;
                    this.duelWinDelay = 1.55;
                  }
                }
              }
            }
          }
        } else {
          hit = true;
          if (p.stickOnGround) {
            this.spawnStuckSword(p.m.position, p.v, p.col, true);
          }
          sound.playHit(Math.max(12, p.dmg * 0.45), p.hitKind || 'default');
        }
      }

      if (hit && p.mud) {
        this.spawnMudPuddle(p.m.position.x, p.m.position.z);
        this.burst(0x4a3322, p.m.position, 10, 5, 0.9);
      }
      if (hit && p.waterOrb) {
        this.blast(p.m.position, 0xbae6fd, 0.32, 2.6 + p.size);
        this.burst(0x38bdf8, p.m.position, 8, 6.5, 0.85);
      }
      if (hit && !p.nofx) this.blast(p.m.position, p.col, p.size < 0.15 ? 0.2 : 0.35, p.size < 0.15 ? 0.65 : 2.2);
      if (hit) {
        this.burst(p.col, p.m.position, Math.round(2 + p.m.scale.x * 5), 6, p.m.scale.x * 2.5);
        if (p.m.position.y <= 1.25 && p.dmg >= 14 && (p.hitKind === 'fire' || p.hitKind === 'ice' || p.hitKind === 'water' || p.hitKind === 'rock' || p.hitKind === 'lightning')) {
          this.spawnElementalGroundScar(p.hitKind, p.m.position.x, p.m.position.z, Math.min(2.6, 1.1 + p.size * 0.9));
        }
      }
      if (hit || p.life <= 0) {
        if (p.isTsunami) {
          this.spawnTsunamiImpact(p.m.position.x, p.m.position.z, p.v, p.own);
        }
        if (p.isMeteor) {
          this.spawnMeteorImpact(p.m.position.x, p.m.position.z, p.m.position.y, p.own, hitTarget, p.castId || '', p.sharedHitTargets);
        }
      }
      const oobLimit = this.mode === 'multiplayer' ? (p.isCleave ? 130 : 105) : (p.isCleave ? 64 : 30);
      if (hit || p.life <= 0 || Math.hypot(p.m.position.x, p.m.position.z) > oobLimit) {
        if (p.isSwapBolt && p.own === 1) {
          p.isSwapBolt = false;
          if (this.mode === 'multiplayer' && p.castId) {
            this.sendWs({
              type: 'swap_teleport',
              castId: p.castId,
              x: p.m.position.x,
              y: p.m.position.y,
              z: p.m.position.z,
            });
          } else {
            this.executeOfflineSwapTeleport(p.m.position);
          }
        }
        this.detachRibbonTrail(p);
        if (p.stickOnGround || p.disposeVisual) this.disposeSwordVisual(p.m);
        else this.world.scene.remove(p.m);
        this.proj.splice(i, 1);
      }
    }
    for (let i = this.proj.length - 1; i >= 0; i--) {
      if (this.proj[i].slicedDestroyed) {
        this.detachRibbonTrail(this.proj[i]);
        this.proj.splice(i, 1);
      }
    }
    this.updateRibbonTrails(dt);

    if (this.ehp <= 0 && this.mode === 'practice') {
      this.ehp = this.emax;
    }

    for (let i = this.stuckSwords.length - 1; i >= 0; i--) {
      const s = this.stuckSwords[i];
      s.age += dt;
      if (s.age >= s.maxAge || this.destroyed) {
        this.disposeSwordVisual(s.root);
        this.stuckSwords.splice(i, 1);
      } else if (s.age > s.maxAge - 1.5) {
        const fade = Math.max(0.01, (s.maxAge - s.age) / 1.5);
        s.root.scale.setScalar(s.baseScale * fade);
      }
    }

    for (let i = this.fx.length - 1; i >= 0; i--) {
      if (this.fx[i](dt)) this.fx.splice(i, 1);
    }

    // 20 Hz state sync in Multiplayer
    if (this.mode === 'multiplayer' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.syncTimer += dt;
      if (this.syncTimer >= 0.05) {
        this.syncTimer = 0;
        this.sendWs({
          type: 'state',
          x: camGroup.position.x,
          y: this.jy,
          z: camGroup.position.z,
          yaw: this.pyaw,
          pitch: this.apt,
          staffIdx: this.world.getStaffState().idx,
          dragonFlying: this.fly.t > 0,
          charging: this.chOn,
          queue: this.queue.slice(),
        });
      }
    }
  }

  private stepVisuals(dt: number): void {
    const w = this.world;
    this.flash = Math.max(0, this.flash - dt);
    this.remoteFlash = Math.max(0, this.remoteFlash - dt);
    this.shake = Math.max(0, this.shake - dt * 1.4);
    const fl = this.flash > 0 ? 0.9 : 0;
    w.bm.emissive.setRGB(fl, 0, 0);
    if (this.mode === 'duel') {
      for (const m of w.bossHuman.flashMaterials) {
        m.emissive.setRGB(fl * 0.75, 0, 0);
      }
      const bossMoving = this.holdT <= 0 ? 0.65 : 0;
      animateHumanRig(w.bossHuman, {
        walkPhase: this.dph * 2.2,
        walkAmp: bossMoving,
        air: this.enemyLiftY > 0.2 ? 1 : 0,
        t: this.t,
      });
    }
    w.en.position.y = this.enemyLiftY;
    w.en.rotation.z = Math.sin(this.t * 30) * this.flash * 2;
    w.sg.visible = this.shield > 0;
    w.tip.rotation.z += dt * 1.5;

    // Remote players interpolation & animation
    if (this.mode === 'multiplayer' && this.remotePlayers.size > 0) {
      const lerpAlpha = Math.min(1, dt * 14);
      const nowMs = Date.now();
      for (const rpRuntime of this.remotePlayers.values()) {
        const rRig = rpRuntime.rig;
        const rw = rRig.root;
        if (rpRuntime.hp <= 0) {
          rw.visible = false;
          continue;
        }
        rw.visible = true;
        rpRuntime.flash = Math.max(0, rpRuntime.flash - dt);

        const prevX = rw.position.x;
        const prevZ = rw.position.z;
        rw.position.x += (rpRuntime.x - rw.position.x) * lerpAlpha;
        rw.position.y += (rpRuntime.y - rw.position.y) * lerpAlpha;
        rw.position.z += (rpRuntime.z - rw.position.z) * lerpAlpha;
        let dyaw = rpRuntime.yaw - rw.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        rw.rotation.y += dyaw * lerpAlpha;

        const rSpeed = Math.hypot(rw.position.x - prevX, rw.position.z - prevZ) / Math.max(0.001, dt);
        const rMoving = rSpeed > 0.35 && rw.position.y < 0.25 && !rpRuntime.dragonFlying;
        rpRuntime.walkAmp += ((rMoving ? 1 : 0) - rpRuntime.walkAmp) * Math.min(1, dt * 10);
        rpRuntime.walkPhase += dt * 10.5 * rpRuntime.walkAmp;
        animateHumanRig(rRig.human, {
          walkPhase: rpRuntime.walkPhase,
          walkAmp: rpRuntime.walkAmp,
          air: rw.position.y > 0.25 && !rpRuntime.dragonFlying ? 1 : 0,
          t: this.t,
          chargeAmt: rpRuntime.charging ? 1 : 0,
        });

        rRig.tip.rotation.z += dt * 1.5;
        rRig.charge.visible = rpRuntime.charging;
        rRig.shield.visible = rpRuntime.shieldUntil > nowMs;
        rRig.shield.rotation.y += dt * 1.2;

        const flEmissive = rpRuntime.flash > 0 ? 0.85 : 0;
        for (const m of rRig.human.flashMaterials) {
          m.emissive.setRGB(flEmissive, 0, 0);
        }

        rRig.dragon.visible = rpRuntime.dragonFlying;
        if (rpRuntime.dragonFlying) {
          const flap = Math.sin(this.t * 9) * 0.55;
          rRig.wingR.rotation.z = 0.25 + flap;
          rRig.wingL.rotation.z = -(0.25 + flap);
        }
      }
      this.remoteBeamsUpdate();
    } else {
      w.remoteRigs.forEach((rig) => {
        rig.root.visible = false;
      });
      this.remoteBeamsStopAll();
    }

    if (this.mode === 'wave') {
      for (const we of this.waveEnemies) {
        we.flash = Math.max(0, we.flash - dt);
        const weMoving = this.holdT <= 0 && we.status.shock <= 0 && we.liftY < 0.2;
        const chillMult = we.status.chill > 0 ? 0.68 : 1;
        we.walkAmp += ((weMoving ? 0.9 * chillMult : 0) - we.walkAmp) * Math.min(1, dt * 8);
        we.walkPhase += dt * (7 + we.speed * 1.4) * chillMult * we.walkAmp;
        we.rig.root.position.y = we.liftY;
        animateHumanRig(we.rig.human, {
          walkPhase: we.walkPhase,
          walkAmp: we.walkAmp,
          air: we.liftY > 0.2 ? 1 : 0,
          t: this.t,
        });
        const wfl = we.flash > 0 ? 0.85 : 0;
        for (const m of we.rig.human.flashMaterials) {
          m.emissive.setRGB(wfl, 0, 0);
        }
      }
    }

    const staffState = w.getStaffState();
    if (staffState.anim) staffState.anim(dt);

    w.cg.rotation.y += dt * 0.01;
    w.pollen.rotation.y += dt * 0.03;
    w.gUni.value = this.t;
    updateAllShaderTimes(this.t);

    for (const flItem of this.flashLights) {
      if (flItem.life > 0) {
        flItem.life = Math.max(0, flItem.life - dt);
        flItem.light.intensity = flItem.peak * (flItem.life / flItem.max);
      }
    }

    this.castFovKick *= Math.exp(-9.5 * dt);
    if (this.castFovKick < 0.01) this.castFovKick = 0;
    const targetFov = (this.aimMode ? 52 : 70) + (this.dsh.t > 0 ? 10 : 0) + this.castFovKick;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
    if (Math.abs(this.camera.fov - this.lf) > 0.001) {
      this.camera.updateProjectionMatrix();
      this.lf = this.camera.fov;
    }

    const lp = this.proj[this.proj.length - 1];
    if (lp) {
      w.sl.position.copy(lp.m.position);
      w.sl.color.setHex(lp.col);
      w.sl.intensity = 3.2;
      w.sl.distance = 16;
    } else {
      w.sl.intensity = 0;
    }

    // Wizard locomotion animation (articulated human rig)
    const joyMoving = Math.abs(this.joyX) > 0.08 || Math.abs(this.joyY) > 0.08;
    const mvg = this.run && (this.keys.w || this.keys.a || this.keys.s || this.keys.d || this.keys.arrowup || this.keys.arrowdown || this.keys.arrowleft || this.keys.arrowright || joyMoving);
    const wk = !!mvg && this.jy === 0 && this.fly.t <= 0;
    this.wa += ((wk ? 1 : 0) - this.wa) * Math.min(1, dt * 10);
    this.wp += dt * (this.dsh.t > 0 ? 16 : 10.5) * this.wa;
    const air = this.jy > 0.15 ? 1 : 0;
    this.ak += (air - this.ak) * Math.min(1, dt * 8);

    const sdk = Math.max(-1, Math.min(1, ((this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)) + this.joyX));
    const fwk = Math.max(-1, Math.min(1, ((this.keys.w || this.keys.arrowup ? 1 : 0) - (this.keys.s || this.keys.arrowdown ? 1 : 0)) + this.joyY));
    this.lyaw = this.pyaw;

    animateHumanRig(w.playerHuman, {
      walkPhase: this.wp,
      walkAmp: this.wa,
      air: this.ak,
      t: this.t,
      recoil: this.recoil,
      chargeAmt: this.chargeAmt,
      castThrust: this.castThrust,
      sideLean: sdk,
      fwdLean: fwk,
      dashActive: this.dsh.t > 0,
    });

    w.mdl.position.y = -1.6 + (this.jy === 0 ? Math.abs(Math.sin(this.wp)) * 0.045 * this.wa : 0);
    w.mdl.rotation.z = -sdk * 0.06 * this.wa;
    w.mdl.rotation.y = Math.sin(this.wp) * 0.045 * this.wa;
    w.mdl.rotation.x = -fwk * 0.04 * this.wa + (this.dsh.t > 0 ? -0.25 : 0);
    if (this.pjy > 0.12 && this.jy === 0) this.sq = 0.14;
    this.pjy = this.jy;
    this.sq *= Math.max(0, 1 - dt * 9);
    w.mdl.scale.set(1 + this.sq * 0.55, 1 - this.sq + Math.min(0.08, Math.max(0, this.vy) * 0.008), 1 + this.sq * 0.55);

    w.wand.rotation.z = Math.sin(this.wp + 0.5) * 0.08 * this.wa;
    w.wand.position.y = -0.3 + Math.abs(Math.sin(this.wp)) * 0.035 * this.wa;

    const targetChargeAmt = this.chOn ? 1 : 0;
    this.chargeAmt += (targetChargeAmt - this.chargeAmt) * Math.min(1, dt * (this.chOn ? 4.2 : 7.5));
    const thrustWave = Math.sin(this.castThrust * Math.PI);
    const orbitSpeed = 2.5 + this.chargeAmt * 8.5 + this.castThrust * 4.5;
    const orbitRadius = staffState.sr * (1 - this.chargeAmt * 0.28 + thrustWave * 0.22);

    w.ob.forEach((o, i) => {
      const a = this.t * orbitSpeed + i * 2.1;
      o.position.set(
        Math.cos(a) * orbitRadius,
        staffState.oy + Math.sin(a * 1.3) * 0.08 + this.chargeAmt * 0.06,
        Math.sin(a) * orbitRadius
      );
    });

    const chargeTremor = this.chargeAmt > 0.25 ? Math.sin(this.t * 44) * 0.009 * this.chargeAmt : 0;
    w.wand.position.x = 0.32 - this.chargeAmt * 0.08 - thrustWave * 0.07 + chargeTremor;
    w.wand.position.y += this.chargeAmt * 0.08 + thrustWave * 0.05;
    w.wand.position.z = -0.6 - this.chargeAmt * 0.14 - thrustWave * 0.28 + this.recoil * 0.08;
    w.wand.rotation.x = -0.1 - this.chargeAmt * 0.24 - thrustWave * 0.52 - this.recoil * 0.16;
    const tipMat = w.tip.material as THREE.MeshStandardMaterial;
    tipMat.emissiveIntensity = 0.6 + this.chargeAmt * 1.1 + thrustWave * 1.25;
    w.tg2.scale.setScalar(0.24 + Math.sin(this.t * 5) * 0.04 + this.chargeAmt * 0.24 + this.recoil * 0.2 + thrustWave * 0.2);
    this.recoil = Math.max(0, this.recoil - dt * 5);
    this.castThrust = Math.max(0, this.castThrust - dt * 4.2);

    w.camGroup.position.y = 1.6 + this.jy;
    const ux = -Math.sin(this.pyaw);
    const uz = -Math.cos(this.pyaw);
    w.camGroup.rotation.y = this.pyaw;

    if (w.pl.target) {
      w.pl.target.position.set(w.camGroup.position.x, 0, w.camGroup.position.z);
      w.pl.position.set(w.camGroup.position.x + 14, 28, w.camGroup.position.z + 12);
    }

    const skX = this.shake > 0 ? (rnd() - 0.5) * this.shake : 0;
    const skY = this.shake > 0 ? (rnd() - 0.5) * this.shake : 0;

    if (this.aimMode) {
      const cp = Math.cos(this.apt);
      const sx = ux * cp;
      const sz = uz * cp;
      this.camera.position.set(
        w.camGroup.position.x - ux * 3.2 - uz * 1.1 + skX,
        w.camGroup.position.y + 0.5 + skY,
        w.camGroup.position.z - uz * 3.2 + ux * 1.1
      );
      this.camera.lookAt(
        this.camera.position.x + sx * 30,
        this.camera.position.y + Math.sin(this.apt) * 30,
        this.camera.position.z + sz * 30
      );
    } else {
      this.camera.position.set(
        w.camGroup.position.x - ux * 5 - uz + skX,
        w.camGroup.position.y + 1.1 + this.ppit * 4 + skY,
        w.camGroup.position.z - uz * 5 + ux
      );
      this.camera.lookAt(
        w.camGroup.position.x + ux * 8 - uz,
        1.3 + this.jy * 0.5 + Math.sin(this.apt) * 12,
        w.camGroup.position.z + uz * 8 + ux
      );
    }
    if (this.shake > 0.04) {
      this.camera.rotateZ((rnd() - 0.5) * this.shake * 0.075);
    }
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(this.ad);

    // Particles
    for (let i = this.pt.length - 1; i >= 0; i--) {
      const q = this.pt[i];
      q.life -= dt;
      q.g.position.addScaledVector(q.v, dt);
      const k = Math.max(0, q.life / q.max);
      q.g.material.opacity = k * 0.54;
      q.g.scale.setScalar(q.s * (0.4 + k));
      if (q.life <= 0) {
        q.g.visible = false;
        this.ppool.push(q.g);
        this.pt.splice(i, 1);
      }
    }
  }

  private emitHud(): void {
    const focused = this.getPrimaryTarget(this.camera.position, this.ad);
    const tgt = focused ? focused.pos : this.getTargetPos();
    const tgtH = focused ? focused.height : 1.5;
    const dd = new THREE.Vector3(
      tgt.x - this.camera.position.x,
      tgt.y + tgtH - this.camera.position.y,
      tgt.z - this.camera.position.z
    );
    const tt = dd.dot(this.ad);
    const pp = dd.addScaledVector(this.ad, -tt).length();
    const activeCombo = this.spc[this.queue.join('+')];

    const nowMs = Date.now();
    const focusedRemote = focused?.remotePlayer;
    const enemyEffects = createEmptyStatusMap();
    const playerEffects = createEmptyStatusMap();

    if (this.mode === 'multiplayer') {
      for (const k of ALL_STATUS_KEYS) {
        const untilEnemy = focusedRemote
          ? k === 'wet'
            ? focusedRemote.wetUntil
            : k === 'bleed'
              ? focusedRemote.bleedUntil
              : k === 'burn'
                ? focusedRemote.burnUntil
                : k === 'blind'
                  ? focusedRemote.blindUntil
                  : (focusedRemote.extraStatuses[k] ?? 0)
          : this.remoteStatusUntil[k];
        enemyEffects[k] = Math.max(0, (untilEnemy - nowMs) / 1000);
        playerEffects[k] = Math.max(0, (this.localStatusUntil[k] - nowMs) / 1000);
      }
    } else if (this.mode === 'wave') {
      if (focused?.waveEnemy) {
        for (const k of ALL_STATUS_KEYS) {
          enemyEffects[k] = focused.waveEnemy.status[k];
        }
      }
    } else {
      for (const k of ALL_STATUS_KEYS) {
        enemyEffects[k] = this.enemyStatus[k];
      }
    }

    const hudEhp = this.mode === 'wave' ? (focused ? focused.hp : 0) : Math.max(0, this.ehp);
    const hudEmax = this.mode === 'wave' ? (focused ? focused.maxHp : 100) : this.emax;

    const px = this.world.camGroup.position.x;
    const pz = this.world.camGroup.position.z;
    const fwdX = -Math.sin(this.pyaw);
    const fwdZ = -Math.cos(this.pyaw);
    const rightX = Math.cos(this.pyaw);
    const rightZ = -Math.sin(this.pyaw);
    const openWorld =
      this.mode === 'multiplayer'
        ? {
            radius: OPEN_WORLD_RADIUS,
            zoneName: getOpenWorldZoneName(px, pz),
            playerX: px,
            playerZ: pz,
            playerYaw: this.pyaw,
            markers: Array.from(this.remotePlayers.values()).map((rp) => {
              const dx = rp.x - px;
              const dz = rp.z - pz;
              const fwdDot = dx * fwdX + dz * fwdZ;
              const rightDot = dx * rightX + dz * rightZ;
              return {
                id: rp.id,
                name: rp.name,
                team: rp.team,
                isAlly: rp.team === this.myTeam,
                alive: rp.hp > 0,
                x: rp.x,
                z: rp.z,
                dist: Math.round(Math.hypot(dx, dz)),
                bearingRad: Math.atan2(rightDot, fwdDot),
              };
            }),
          }
        : undefined;

    const nowPerf = performance.now();
    this.cb.onHud({
      hp: Math.max(0, this.php),
      maxHp: this.getLocalMaxHp(),
      ehp: Math.max(0, hudEhp),
      emax: hudEmax,
      shield: this.shield,
      mode: this.mode,
      timer: this.tmr,
      score: Math.max(0, Math.round(1e6 - this.ehp)),
      queue: this.queue.slice(),
      activeComboName: activeCombo ? activeCombo.n : null,
      castAnnouncement: this.castAnnounce,
      flying: this.fly.t > 0,
      flyTime: this.fly.t,
      aiming: this.aimMode,
      crosshairHit: this.flash > 0 || (focused !== null && tt > 0 && pp < 1.5),
      fpsText: this.fpsText,
      staffName: STAFF_NAMES[this.world.getStaffState().idx],
      charging: this.chOn || Boolean(this.activeRitual),
      chargeProgress: this.activeRitual
        ? Math.min(1, this.activeRitual.elapsed / Math.max(0.1, this.activeRitual.duration))
        : Math.min(1, this.chTime / 1.2),
      ritual: this.activeRitual
        ? {
            comboKey: this.activeRitual.spec.comboKey,
            name: this.activeRitual.spec.name,
            element: this.activeRitual.spec.element,
            progress: Math.min(1, this.activeRitual.elapsed / Math.max(0.1, this.activeRitual.duration)),
            duration: this.activeRitual.duration,
            insideCircle: this.activeRitual.inside,
          }
        : null,
      activeBuffs: {
        pyrePower: Math.max(0, (this.pyrePowerUntil - nowPerf) / 1000),
        zephyrHaste: Math.max(0, (this.zephyrHasteUntil - nowPerf) / 1000),
      },
      gateReady: Boolean(this.localGate),
      voidGaleCharges: this.localVoidGale ? this.localVoidGale.remaining : 0,
      waterOrbReady: this.localWaterOrbs.length > 0,
      bossPhase: this.mode === 'duel' ? this.bossPhase : undefined,
      bossPhaseName: this.mode === 'duel' ? getBossPhaseSpec(this.bossPhase).name : undefined,
      bossPhaseColor: this.mode === 'duel' ? getBossPhaseSpec(this.bossPhase).colorCss : undefined,
      wave: this.mode === 'wave' ? this.waveNum : undefined,
      waveRemaining: this.mode === 'wave' ? this.waveEnemies.length : undefined,
      waveTotal: this.mode === 'wave' ? this.waveTotal : undefined,
      waveKills: this.mode === 'wave' ? this.waveKills : undefined,
      waveTargetName: this.mode === 'wave' ? focused?.name : undefined,
      waveTargetRole: this.mode === 'wave' && focused ? this.waveEnemies.find((e) => e.id === focused.id)?.role : undefined,
      waveEventName: this.mode === 'wave' ? this.waveEvent?.name : undefined,
      waveEventColor: this.mode === 'wave' ? this.waveEvent?.colorCss : undefined,
      enemyEffects,
      playerEffects,
      openWorld,
      mp:
        this.mode === 'multiplayer'
          ? {
              ...this.mp,
              players: this.mp.players.map((pl) => ({ ...pl })),
            }
          : undefined,
    });
  }

  private applyPlayerDamage(rawDmg: number, flashCol = '#ff3b3b', flashOp = 0.35): void {
    if (this.mode === 'multiplayer') return;
    if (this.shield > 0) {
      sound.playBlock();
      this.cb.onScreenFlash('#38bdf8', 0.14);
      this.cb.onDamagePop(window.innerWidth * 0.25, window.innerHeight * 0.16, 0, '#38bdf8', 'SHIELDED!');
      return;
    }
    let dmg = rawDmg;
    if (this.activeRitual && this.masteryBonuses.ritualDamageReduction > 0) {
      dmg = Math.max(1, Math.round(rawDmg * (1 - this.masteryBonuses.ritualDamageReduction)));
    }
    this.php -= dmg;
    sound.playPlayerHit();
    triggerHaptic('hit');
    this.shake = Math.max(this.shake, 0.22);
    this.cb.onScreenFlash(flashCol, flashOp);
  }

  private disposeSniperLine(line: THREE.Line): void {
    this.world.scene.remove(line);
    line.geometry.dispose();
    const m = line.material;
    if (Array.isArray(m)) m.forEach((mt) => mt.dispose());
    else m.dispose();
  }

  private applyBossPhaseVisuals(phase: BossPhaseNum, silent = false): void {
    const spec = getBossPhaseSpec(phase);
    this.world.bossEyes.color.setHex(spec.colorHex);
    (this.world.bossAura.material as THREE.SpriteMaterial).color.setHex(spec.colorHex);
    (this.world.bossStaffGlow.material as THREE.SpriteMaterial).color.setHex(spec.colorHex);
    if (!silent) {
      const bPos = new THREE.Vector3(this.world.en.position.x, 1.5, this.world.en.position.z);
      this.blast(bPos, spec.colorHex, 0.75, 7.2, true);
      this.burst(spec.colorHex, bPos, 24, 11, 1.15);
      this.shake = Math.max(this.shake, 0.34);
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
      this.cb.onScreenFlash(spec.colorCss, 0.28);
      sound.playSpellClash(1.25, 'power');
      triggerHaptic('phase');
      this.say(spec.banner, 2200);
    }
  }

  private checkBossPhaseTransition(): void {
    const nextPhase = getBossPhaseForHp(this.ehp, this.emax);
    if (nextPhase > this.bossPhase) {
      this.bossPhase = nextPhase;
      this.bossHazardCd = 2.0;
      this.bossBeamCd = Math.min(this.bossBeamCd, 4.5);
      this.applyBossPhaseVisuals(nextPhase, false);
      this.cb.onBossPhase?.(nextPhase);
      this.emitHud();
    }
  }

  private spawnArenaHazard(
    kind: 'meteor' | 'lightning',
    rawX: number,
    rawZ: number,
    radius: number,
    duration: number,
    dmg: number
  ): void {
    const distFromCenter = Math.hypot(rawX, rawZ);
    const maxR = 16.5;
    const x = distFromCenter > maxR ? (rawX / distFromCenter) * maxR : rawX;
    const z = distFromCenter > maxR ? (rawZ / distFromCenter) * maxR : rawZ;
    const col = kind === 'meteor' ? 0xf97316 : 0x38bdf8;

    const group = new THREE.Group();
    group.position.set(x, 0.06, z);

    const outerGeo = new THREE.RingGeometry(radius - 0.22, radius, 40);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);
    group.add(outerRing);

    const innerGeo = new THREE.CircleGeometry(radius, 36);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.scale.setScalar(0.05);
    innerMesh.position.y = 0.01;
    group.add(innerMesh);

    this.world.scene.add(group);
    this.arenaHazards.push({
      kind,
      x,
      z,
      radius,
      elapsed: 0,
      duration,
      dmg,
      col,
      group,
      innerMesh,
      outerRing,
      geos: [outerGeo, innerGeo],
      mats: [outerMat, innerMat],
    });
  }

  private stepArenaHazards(dt: number): void {
    const camPos = this.world.camGroup.position;
    for (let i = this.arenaHazards.length - 1; i >= 0; i--) {
      const hz = this.arenaHazards[i];
      hz.elapsed += dt;
      const t = Math.min(1, hz.elapsed / Math.max(0.1, hz.duration));
      hz.innerMesh.scale.setScalar(Math.max(0.05, t));
      const outerMat = hz.outerRing.material as THREE.MeshBasicMaterial;
      outerMat.opacity = 0.6 + 0.4 * Math.abs(Math.sin(hz.elapsed * (6 + t * 14)));
      const innerMat = hz.innerMesh.material as THREE.MeshBasicMaterial;
      innerMat.opacity = 0.16 + t * 0.34;

      if (hz.elapsed >= hz.duration) {
        const hitPos = new THREE.Vector3(hz.x, 0.25, hz.z);
        this.blast(hitPos, hz.col, hz.kind === 'meteor' ? 0.65 : 0.55, hz.radius * 1.45, true);
        this.burst(hz.col, new THREE.Vector3(hz.x, hz.kind === 'meteor' ? 1.1 : 3.0, hz.z), 18, 10, 0.95);
        if (hz.kind === 'lightning') {
          this.burst(0xe0f2fe, new THREE.Vector3(hz.x, 2.2, hz.z), 12, 8, 0.65);
          sound.playHit(18, 'lightning');
        } else {
          sound.playHit(20, 'fire');
        }
        const playerDist = Math.hypot(camPos.x - hz.x, camPos.z - hz.z);
        const lowEnough = hz.kind === 'meteor' ? this.jy < 2.8 : this.jy < 4.2;
        if (playerDist <= hz.radius && lowEnough) {
          this.applyPlayerDamage(hz.dmg, hz.kind === 'meteor' ? '#fb923c' : '#38bdf8', 0.34);
          this.cb.onDamagePop(
            window.innerWidth * 0.25,
            window.innerHeight * 0.18,
            hz.dmg,
            hz.kind === 'meteor' ? '#fb923c' : '#38bdf8',
            hz.kind === 'meteor' ? 'METEOR!' : 'STRUCK!'
          );
        }
        this.world.scene.remove(hz.group);
        hz.geos.forEach((g) => g.dispose());
        hz.mats.forEach((m) => m.dispose());
        this.arenaHazards.splice(i, 1);
      }
    }
  }

  private clearArenaHazards(): void {
    for (const hz of this.arenaHazards) {
      this.world.scene.remove(hz.group);
      hz.geos.forEach((g) => g.dispose());
      hz.mats.forEach((m) => m.dispose());
    }
    this.arenaHazards = [];
  }

  private castRitualDirect(comboKey: string): void {
    const spec = getRitualSpec(comboKey);
    if (!spec) return;
    this.startActiveRitual(spec);
  }

  private buildRitualCircleVisual(spec: RitualSpellSpec, cx: number, cz: number): RitualCircleHandle {
    const group = new THREE.Group();
    group.position.set(cx, 0.04, cz);
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const radius = spec.circleRadius;
    const outerGeo = new THREE.RingGeometry(radius - 0.35, radius, 48);
    outerGeo.rotateX(-Math.PI / 2);
    const outerRingMat = createShockRingMaterial(spec.primaryHex, 0.92);
    const outerRing = new THREE.Mesh(outerGeo, outerRingMat);
    geos.push(outerGeo);
    mats.push(outerRingMat);

    const floorGeo = new THREE.CircleGeometry(radius - 0.32, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const coreMat = createFresnelPlasmaMaterial(spec.primaryHex, spec.secondaryHex, 0.38, 1.5, true);
    const floorDisk = new THREE.Mesh(floorGeo, coreMat);
    floorDisk.position.y = 0.01;
    geos.push(floorGeo);
    mats.push(coreMat);

    const sigilGeo = new THREE.RingGeometry(0.45, radius - 0.15, 48);
    sigilGeo.rotateX(-Math.PI / 2);
    const sigilMat = new THREE.MeshBasicMaterial({
      map: mcTex(spec.name),
      color: spec.secondaryHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sigilMesh = new THREE.Mesh(sigilGeo, sigilMat);
    sigilMesh.position.y = 0.025;
    geos.push(sigilGeo);
    mats.push(sigilMat);

    const progGeo = new THREE.RingGeometry(radius * 0.62, radius * 0.72, 48);
    progGeo.rotateX(-Math.PI / 2);
    const progMat = new THREE.MeshBasicMaterial({
      color: spec.secondaryHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const progressRing = new THREE.Mesh(progGeo, progMat);
    progressRing.position.y = 0.035;
    progressRing.scale.setScalar(0.08);
    geos.push(progGeo);
    mats.push(progMat);

    const pillars: THREE.Mesh[] = [];
    const pillarGeo = new THREE.CylinderGeometry(0.08, 0.16, 1.4, 6);
    geos.push(pillarGeo);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      mats.push(pMat);
      const pm = new THREE.Mesh(pillarGeo, pMat);
      pm.position.set(Math.cos(ang) * radius, 0.3, Math.sin(ang) * radius);
      pm.scale.y = 0.15;
      pillars.push(pm);
      group.add(pm);
    }

    group.add(outerRing, floorDisk, sigilMesh, progressRing);
    this.world.scene.add(group);
    return { group, outerRingMat, coreMat, sigilMat, sigilMesh, progressRing, pillars, geos, mats };
  }

  private disposeRitualCircleVisual(visual: RitualCircleHandle): void {
    this.world.scene.remove(visual.group);
    visual.geos.forEach((g) => g.dispose());
    visual.mats.forEach((m) => m.dispose());
  }

  private startActiveRitual(spec: RitualSpellSpec): void {
    this.cancelActiveRitual(true);
    const cx = this.world.camGroup.position.x;
    const cz = this.world.camGroup.position.z;
    const duration = getEffectiveRitualDuration(spec, this.masteryBonuses);
    const visual = this.buildRitualCircleVisual(spec, cx, cz);
    this.activeRitual = {
      spec,
      cx,
      cz,
      duration,
      elapsed: 0,
      outsideElapsed: 0,
      inside: true,
      mpSyncAt: 0,
      lastPerf: performance.now(),
      visual,
    };
    this.chOn = true;
    this.chTime = 0;
    sound.startCharge(spec.name);
    this.flashLight(new THREE.Vector3(cx, 0.8, cz), spec.primaryHex, 6.5, 0.35, 12);
    this.say(`Channeling ${spec.name}... Stay inside the circle!`, Math.round(duration * 1000));
    if (this.mode === 'multiplayer') {
      this.sendWs({ type: 'ritual_state', active: true, comboKey: spec.comboKey, x: cx, z: cz, progress: 0 });
    }
    this.emitHud();
  }

  private cancelActiveRitual(silent = false, reason?: string): void {
    if (!this.activeRitual) return;
    const prev = this.activeRitual;
    this.activeRitual = null;
    this.chOn = false;
    this.chTime = 0;
    this.pendingReleaseAim = false;
    this.chgG.visible = false;
    sound.stopCharge();
    this.disposeRitualCircleVisual(prev.visual);
    if (this.mode === 'multiplayer') {
      this.sendWs({ type: 'ritual_state', active: false });
    }
    if (!silent) {
      sound.playFizzle();
      this.say(reason || 'Ritual interrupted!', 950);
    }
  }

  private stepActiveRitual(dt: number): void {
    const r = this.activeRitual;
    if (!r) return;
    if (!this.run || this.isMpDead() || (this.mode === 'multiplayer' && performance.now() < this.localBoundUntil)) {
      this.cancelActiveRitual(false, 'Ritual disrupted!');
      return;
    }

    const nowPerf = performance.now();
    const ritualDt = Math.max(dt, Math.min(0.65, (nowPerf - r.lastPerf) / 1000));
    r.lastPerf = nowPerf;

    const px = this.world.camGroup.position.x;
    const pz = this.world.camGroup.position.z;
    const inside = isInsideRitualCircle(px, pz, r.cx, r.cz, r.spec.circleRadius + 0.35);
    r.inside = inside;
    if (inside) {
      r.elapsed += ritualDt;
      r.outsideElapsed = 0;
    } else {
      r.outsideElapsed += dt;
      if (r.outsideElapsed >= 0.75) {
        this.cancelActiveRitual(false, 'Stepped out of Ritual circle!');
        this.emitHud();
        return;
      }
    }

    const prog = Math.min(1, r.elapsed / Math.max(0.1, r.duration));
    r.visual.sigilMesh.rotation.y += ritualDt * (1.2 + prog * 3.5);
    r.visual.progressRing.scale.setScalar(Math.max(0.08, prog));
    r.visual.sigilMat.opacity = inside ? 0.55 + prog * 0.42 : 0.28 + Math.sin(this.t * 18) * 0.14;
    r.visual.pillars.forEach((p, idx) => {
      p.scale.y = 0.25 + prog * 1.45;
      p.position.y = p.scale.y * 0.65 + Math.sin(this.t * 4 + idx) * 0.12;
      p.rotation.y += dt * (1.6 + prog * 2.8);
    });
    if (rnd() < 0.35) {
      const ang = rnd() * Math.PI * 2;
      const rad = r.spec.circleRadius * (0.65 + rnd() * 0.35);
      this.spark(
        rnd() < 0.5 ? r.spec.primaryHex : r.spec.secondaryHex,
        new THREE.Vector3(r.cx + Math.cos(ang) * rad, 0.2, r.cz + Math.sin(ang) * rad),
        new THREE.Vector3(0, 2.2 + prog * 2.8, 0),
        0.48,
        0.52
      );
    }

    if (this.mode === 'multiplayer' && this.t >= r.mpSyncAt) {
      r.mpSyncAt = this.t + 0.12;
      this.sendWs({ type: 'ritual_state', active: true, comboKey: r.spec.comboKey, x: r.cx, z: r.cz, progress: prog });
    }

    if (prog >= 1) {
      this.completeActiveRitual();
    }
  }

  private completeActiveRitual(): void {
    const r = this.activeRitual;
    if (!r) return;
    const { spec, cx, cz } = r;
    this.activeRitual = null;
    this.chOn = false;
    this.chTime = 0;
    this.pendingReleaseAim = false;
    this.chgG.visible = false;
    sound.stopCharge();
    this.disposeRitualCircleVisual(r.visual);

    this.queue = [];
    this.lastCastSpellName = spec.name;
    const cid = this.nextCastId();
    this.lastCastId = cid;
    const center = new THREE.Vector3(cx, 0, cz);

    sound.playRitualComplete(spec.element);
    this.say(`${spec.name} Completed!`, 1800);
    this.cb.onScreenFlash(spec.colorHexStr, 0.26);
    this.shake = Math.max(this.shake, 0.32);

    if (this.mode === 'multiplayer') {
      this.sendWs({ type: 'ritual_state', active: false });
      const origin = this.world.tip.getWorldPosition(new THREE.Vector3());
      const target = center.clone().setY(1.2);
      this.sendWs({
        type: 'cast',
        castId: cid,
        comboKey: spec.comboKey,
        origin: { x: origin.x, y: origin.y, z: origin.z },
        dir: { x: 0, y: 1, z: 0 },
        target: { x: target.x, y: target.y, z: target.z },
      });
    }

    const els = spec.comboKey.split('+') as ElementKey[];
    this.cb.onSpellCast?.({ comboKey: spec.comboKey, elements: els, mode: this.mode });
    this.cb.onRitualComplete?.({ comboKey: spec.comboKey, element: spec.element, mode: this.mode });

    this.executeRitualEruption(1, spec, center, cid);
    if (this.mode !== 'multiplayer' && this.masteryBonuses.ritualCompletionHeal > 0) {
      this.healLocalPlayer(this.masteryBonuses.ritualCompletionHeal, '#c084fc', 0.1);
    }
    this.emitHud();
  }

  private executeRitualEruption(own: number, spec: RitualSpellSpec, center: THREE.Vector3, cid: string): void {
    const isLocal = own === 1;
    const effRadius = spec.effectRadius * (isLocal && this.mode !== 'multiplayer' ? this.masteryBonuses.aoeRadiusMult : 1);
    this.flashLight(center.clone().setY(2.0), spec.primaryHex, 10, 0.55, 18);
    this.blast(center.clone().setY(0.15), spec.primaryHex, 0.65, effRadius * 0.72, true);
    this.blast(center.clone().setY(0.25), spec.secondaryHex, 0.52, effRadius * 0.5, true);
    this.burst(spec.primaryHex, center.clone().setY(1.2), 22, 11, 1.05);
    this.burst(spec.secondaryHex, center.clone().setY(2.2), 14, 9, 0.9);
    this.spawnCastFootShockwave(spec.primaryHex, 5);

    // Per-ritual signature 3D spectacle & gameplay effect
    if (spec.comboKey === 'fire+fire+fire+fire') {
      this.spawnElementalGroundScar('fire', center.x, center.z, 5.2);
      if (isLocal) this.pyrePowerUntil = performance.now() + (spec.buffDurationSec || 6.5) * 1000;
      for (let w = 0; w < 3; w++) {
        let wt = -w * 0.16;
        this.fx.push((dt) => {
          wt += dt;
          if (wt < 0) return false;
          if (wt < 0.05) {
            this.blast(center.clone().setY(0.2 + w * 0.5), w % 2 ? 0xfef08a : 0xf97316, 0.55, effRadius * (0.6 + w * 0.2), true);
            this.burst(0xf97316, center.clone().setY(1.1), 12, 10, 0.9);
          }
          return wt > 0.6;
        });
      }
    } else if (spec.comboKey === 'water+water+water+water') {
      this.spawnElementalGroundScar('water', center.x, center.z, 5.2);
      if (isLocal && this.mode !== 'multiplayer') {
        for (const k of ['burn', 'cursed', 'corrupted', 'bleed', 'blind', 'silenced', 'sear', 'melt', 'bogged', 'rooted', 'disoriented', 'chill', 'frostbitten'] as const) {
          this.localStatusUntil[k] = 0;
        }
        this.healLocalPlayer(spec.heal, '#38bdf8', 0.22);
        this.shield = Math.max(this.shield, spec.shieldSec * this.masteryBonuses.shieldDurationMult);
      }
    } else if (spec.comboKey === 'earth+earth+earth+earth') {
      this.spawnElementalGroundScar('rock', center.x, center.z, 5.0);
      if (isLocal) {
        this.shield = Math.max(
          this.shield,
          spec.shieldSec * (this.mode !== 'multiplayer' ? this.masteryBonuses.shieldDurationMult : 1)
        );
      }
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const mGeo = new THREE.ConeGeometry(0.65, 3.8, 6);
        const mMat = new THREE.MeshStandardMaterial({ color: 0x78593c, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.7 });
        const mono = new THREE.Mesh(mGeo, mMat);
        mono.position.set(center.x + Math.cos(ang) * 3.8, -1.5, center.z + Math.sin(ang) * 3.8);
        this.world.scene.add(mono);
        let mt = 0;
        this.fx.push((dt) => {
          mt += dt;
          if (mt < 0.3) mono.position.y = -1.5 + (mt / 0.3) * 3.2;
          else if (mt > 1.8) mono.position.y = 1.7 - ((mt - 1.8) / 0.5) * 3.8;
          if (mt >= 2.3) {
            this.world.scene.remove(mono);
            mGeo.dispose();
            mMat.dispose();
            return true;
          }
          return false;
        });
      }
    } else if (spec.comboKey === 'wind+wind+wind+wind') {
      if (isLocal) this.zephyrHasteUntil = performance.now() + (spec.buffDurationSec || 6.5) * 1000;
      for (let i = this.proj.length - 1; i >= 0; i--) {
        const pj = this.proj[i];
        if (!this.sameSide(pj.own, own) && pj.m.position.distanceTo(center) < effRadius) {
          pj.v.negate().multiplyScalar(1.25);
          pj.own = own;
          pj.col = 0x7dd3fc;
          this.burst(0xbae6fd, pj.m.position.clone(), 5, 5, 0.55);
        }
      }
    } else if (spec.comboKey === 'light+light+earth+light') {
      if (isLocal && this.mode !== 'multiplayer') {
        this.healLocalPlayer(spec.heal, '#fde047', 0.24);
        this.shield = Math.max(this.shield, spec.shieldSec * this.masteryBonuses.shieldDurationMult);
      }
      if (isLocal) {
        this.ultCdUntil = 0;
        this.forbiddenCdUntil = 0;
      }
      const beamGeo = new THREE.CylinderGeometry(1.4, 2.2, 18, 18, 1, true);
      const beamMat = createEnergyBeamMaterial(0xffffff, 0xfde047, 0.9);
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(center.x, 9, center.z);
      this.world.scene.add(beamMesh);
      let bt = 0;
      this.fx.push((dt) => {
        bt += dt;
        const fade = Math.max(0.01, 1 - bt / 1.15);
        beamMesh.scale.set(fade, 1, fade);
        beamMesh.rotation.y += dt * 4.5;
        if (bt >= 1.15) {
          this.world.scene.remove(beamMesh);
          beamGeo.dispose();
          beamMat.dispose();
          return true;
        }
        return false;
      });
    } else if (spec.comboKey === 'dark+dark+dark+dark') {
      if (isLocal && this.mode !== 'multiplayer') {
        this.healLocalPlayer(spec.heal, '#c084fc', 0.2);
      }
    }

    if (!isLocal) return;

    const targets = this.getActiveTargets();
    for (const t of targets) {
      const dist = Math.hypot(t.pos.x - center.x, t.pos.z - center.z);
      if (dist > effRadius) continue;
      const popPos = t.pos.clone().add(new THREE.Vector3(0, t.height + 0.5, 0));
      if (spec.comboKey === 'dark+dark+dark+dark') {
        this.spawnLightningArc(() => center.clone().setY(1.4), () => popPos, 0.26, 0.55, 0x9333ea, 0xf43f5e);
      }
      if (spec.comboKey === 'wind+wind+wind+wind') {
        if (this.mode === 'wave' && t.waveEnemy) {
          t.waveEnemy.knockVel.set(t.pos.x - center.x, 0, t.pos.z - center.z).normalize().multiplyScalar(14);
          t.waveEnemy.liftY = Math.max(t.waveEnemy.liftY, 2.2);
        } else if (this.mode === 'duel' || this.mode === 'practice') {
          this.enemyLiftY = Math.max(this.enemyLiftY, 2.5);
        }
      }
      this.hurt(spec.dmg, spec.hitKind, spec.colorHexStr, cid, false, t.id, popPos);
      for (const st of spec.inflictStatuses) {
        this.applyStatusAndReaction(t.id, st.key, st.durationSec, popPos, cid, 1.45);
      }
    }
  }

  private handleRemoteRitualState(msg: Extract<ServerWsMessage, { type: 'remote:ritual_state' }>): void {
    if (!msg.active || !msg.comboKey) {
      this.removeRemoteRitualFor(msg.casterId);
      return;
    }
    const spec = getRitualSpec(msg.comboKey);
    if (!spec) return;
    const cx = msg.x ?? 0;
    const cz = msg.z ?? 0;
    const existing = this.remoteRitualCircles.get(msg.casterId);
    if (!existing || existing.comboKey !== msg.comboKey) {
      this.removeRemoteRitualFor(msg.casterId);
      const visual = this.buildRitualCircleVisual(spec, cx, cz);
      this.remoteRitualCircles.set(msg.casterId, {
        comboKey: msg.comboKey,
        cx,
        cz,
        progress: msg.progress ?? 0,
        visual,
      });
    } else {
      existing.cx = cx;
      existing.cz = cz;
      existing.progress = msg.progress ?? existing.progress;
      existing.visual.group.position.set(cx, 0.04, cz);
    }
  }

  private removeRemoteRitualFor(casterId: string): void {
    const entry = this.remoteRitualCircles.get(casterId);
    if (!entry) return;
    this.remoteRitualCircles.delete(casterId);
    this.disposeRitualCircleVisual(entry.visual);
  }

  private clearRemoteRituals(): void {
    for (const id of Array.from(this.remoteRitualCircles.keys())) {
      this.removeRemoteRitualFor(id);
    }
  }

  private stepRemoteRituals(dt: number): void {
    for (const entry of this.remoteRitualCircles.values()) {
      const prog = Math.max(0.08, Math.min(1, entry.progress));
      entry.visual.sigilMesh.rotation.y += dt * 2.2;
      entry.visual.progressRing.scale.setScalar(prog);
      entry.visual.pillars.forEach((p, idx) => {
        p.scale.y = 0.25 + prog * 1.45;
        p.position.y = p.scale.y * 0.65 + Math.sin(this.t * 4 + idx) * 0.1;
      });
    }
  }

  private clearClashState(): void {
    this.activeTornadoes = [];
    this.activeBlackHoles = [];
    this.clearRibbonTrails();
    if (this.localEcho) {
      this.localEcho.cancel();
      this.localEcho = null;
    }
    for (const re of this.remoteEchoes.values()) re.cancel();
    this.remoteEchoes.clear();
    this.remoteBeamClashLens.clear();
    if (this.rb) {
      this.rb.clashLen = undefined;
    }
    this.stopBossBeam();
    this.disposeBeamClashFx();
  }

  private resolveProjectileClash(
    p: Projectile,
    other: Projectile,
    clashPos: THREE.Vector3
  ): 'destroy_both' | 'destroy_other' | 'destroy_self' {
    const kA = p.hitKind || 'default';
    const kB = other.hitKind || 'default';
    const maxDmg = Math.max(p.dmg, other.dmg);
    const minDmg = Math.max(1, Math.min(p.dmg, other.dmg));

    let reaction: 'power' | 'steam' | 'storm' | 'magma' | 'shatter' | 'eclipse' = 'power';
    let label = maxDmg >= 22 ? 'POWER CLASH!' : 'CLASH!';
    let labelCol = '#fde047';
    let fxCol = 0xfde047;

    if ((kA === 'fire' && (kB === 'water' || kB === 'ice')) || (kB === 'fire' && (kA === 'water' || kA === 'ice'))) {
      reaction = 'steam';
      label = 'STEAM CLASH!';
      labelCol = '#e2e8f0';
      fxCol = 0xe2e8f0;
    } else if ((kA === 'lightning' && (kB === 'water' || kB === 'ice')) || (kB === 'lightning' && (kA === 'water' || kA === 'ice'))) {
      reaction = 'storm';
      label = 'STORM CLASH!';
      labelCol = '#facc15';
      fxCol = 0xfacc15;
    } else if ((kA === 'fire' && (kB === 'rock' || kB === 'mud')) || (kB === 'fire' && (kA === 'rock' || kA === 'mud'))) {
      reaction = 'magma';
      label = 'MAGMA CLASH!';
      labelCol = '#fb923c';
      fxCol = 0xf97316;
    } else if ((kA === 'ice' && kB === 'rock') || (kB === 'ice' && kA === 'rock')) {
      reaction = 'shatter';
      label = 'SHATTER CLASH!';
      labelCol = '#7dd3fc';
      fxCol = 0x7dd3fc;
    } else if ((kA === 'light' && kB === 'default') || (kB === 'light' && kA === 'default')) {
      reaction = 'eclipse';
      label = 'ECLIPSE CLASH!';
      labelCol = '#c084fc';
      fxCol = 0xc084fc;
    }

    const intensity = Math.min(1.55, 0.72 + maxDmg / 36);
    sound.playSpellClash(intensity, reaction);
    if (p.own === 1 || other.own === 1) {
      this.cb.onAttackClash?.({ reaction, isBeamClash: false });
    }

    if (p.dmg >= other.dmg * 1.8) {
      p.dmg = Math.max(8, Math.round(p.dmg * 0.78));
      this.blast(clashPos, p.col, 0.42, 3.8);
      this.burst(fxCol, clashPos, 10, 8, 0.85);
      this.projectEnemyPop(0, '#fb923c', 'OVERPOWER!', clashPos);
      this.shake = Math.max(this.shake, 0.12);
      return 'destroy_other';
    }
    if (other.dmg >= p.dmg * 1.8) {
      other.dmg = Math.max(8, Math.round(other.dmg * 0.78));
      this.blast(clashPos, other.col, 0.42, 3.8);
      this.burst(fxCol, clashPos, 10, 8, 0.85);
      this.projectEnemyPop(0, '#fb923c', 'OVERPOWER!', clashPos);
      this.shake = Math.max(this.shake, 0.12);
      return 'destroy_self';
    }

    if (maxDmg >= 18 || minDmg >= 14) {
      this.spawnClashDeadlock(clashPos, p.col, other.col, fxCol, reaction, maxDmg);
      this.projectEnemyPop(0, labelCol, label, clashPos);
    } else {
      this.blast(clashPos, p.col, 0.34, 3.0);
      this.blast(clashPos, other.col, 0.34, 3.0);
      this.burst(fxCol, clashPos, 9, 7, 0.75);
      this.projectEnemyPop(0, labelCol, label, clashPos);
    }
    return 'destroy_both';
  }

  private spawnClashDeadlock(
    pos: THREE.Vector3,
    colA: number,
    colB: number,
    reactionCol: number,
    reaction: 'power' | 'steam' | 'storm' | 'magma' | 'shatter' | 'eclipse',
    power: number
  ): void {
    const grp = new THREE.Group();
    grp.position.copy(pos);

    const sphereA = new THREE.Mesh(this.sphereGeo, createFresnelPlasmaMaterial(colA, 0xffffff, 0.78, 1.8, true));
    const sphereB = new THREE.Mesh(this.sphereGeo, createFresnelPlasmaMaterial(colB, 0xffffff, 0.78, 1.8, true));
    sphereA.position.x = -0.32;
    sphereB.position.x = 0.32;
    const core = new THREE.Mesh(
      this.sphereGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const ring = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: reactionCol, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    grp.add(sphereA, sphereB, core, ring);
    this.world.scene.add(grp);
    this.flashLight(pos, reactionCol, 9, 0.42, 14);
    this.shake = Math.max(this.shake, Math.min(0.22, 0.1 + power * 0.003));

    const dur = 0.36;
    let t0 = 0;
    let detonated = false;
    this.fx.push((dt) => {
      t0 += dt;
      const k = Math.min(1, t0 / dur);
      const pulse = 1 + Math.sin(t0 * 52) * 0.16;
      const sc = (0.65 + k * 0.95) * pulse;
      sphereA.scale.setScalar(0.65 * sc);
      sphereB.scale.setScalar(0.65 * sc);
      sphereA.position.x = -0.28 * (1 - k * 0.75);
      sphereB.position.x = 0.28 * (1 - k * 0.75);
      core.scale.setScalar(0.45 * sc);
      ring.scale.setScalar(0.9 + k * 2.2);
      ring.rotation.z += dt * 11;
      grp.rotation.y += dt * 6;

      if (rnd() < 0.75) {
        const dir = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(8 + rnd() * 6);
        this.spark(rnd() < 0.5 ? colA : colB, pos.clone(), dir, 0.28, 0.55);
      }

      if (!detonated && t0 >= dur) {
        detonated = true;
        this.blast(pos, reactionCol, 0.56, 5.2);
        this.blast(pos, colA, 0.44, 4.0);
        this.burst(reactionCol, pos, 14, 9.5, 0.95);
        this.flashLight(pos, reactionCol, 12, 0.32, 18);
        this.shake = Math.max(this.shake, 0.18);
        sound.playSpellClash(1.28, reaction);

        // Vaporize stray weak projectiles caught inside the shockwave
        for (let i = this.proj.length - 1; i >= 0; i--) {
          const pj = this.proj[i];
          if (pj.slicedDestroyed || pj.sliceThrough) continue;
          if (pj.dmg <= 16 && pj.m.position.distanceTo(pos) < 4.4) {
            pj.slicedDestroyed = true;
            this.detachRibbonTrail(pj);
            this.burst(reactionCol, pj.m.position, 4, 4.5, 0.55);
            if (pj.stickOnGround || pj.disposeVisual) this.disposeSwordVisual(pj.m);
            else this.world.scene.remove(pj.m);
            this.proj.splice(i, 1);
          }
        }

        // Light shockwave nudge & splash if an enemy is right next to the clash
        for (const tgtObj of this.getActiveTargets()) {
          const tCenter = new THREE.Vector3(tgtObj.pos.x, tgtObj.pos.y + tgtObj.height, tgtObj.pos.z);
          if (tCenter.distanceTo(pos) < 4.2) {
            this.hurt(6, 'default', '#fde047', undefined, false, tgtObj.id, tCenter, true);
            this.applyKnockback(tgtObj.id, tCenter.clone().sub(pos), 6.5);
          }
        }

        this.world.scene.remove(grp);
        (sphereA.material as THREE.Material).dispose();
        (sphereB.material as THREE.Material).dispose();
        (core.material as THREE.Material).dispose();
        (ring.material as THREE.Material).dispose();
        return true;
      }
      return false;
    });
  }

  private startBossBeam(sourceId: string): void {
    this.stopBossBeam();
    const from = new THREE.Vector3(this.world.en.position.x, 2.35, this.world.en.position.z);
    const to = new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 0.3, this.world.camGroup.position.z);
    const dir = to.sub(from).normalize();

    const mkLayer = (w: number, innerCol: number, outerCol: number, op: number, useShader: boolean) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(
        g,
        useShader
          ? createEnergyBeamMaterial(innerCol, outerCol, op)
          : new THREE.MeshBasicMaterial({
              map: getArcaneRibbonTex(),
              color: outerCol,
              transparent: true,
              opacity: op,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
      );
      m.userData.w = w;
      m.visible = false;
      this.world.scene.add(m);
      return m;
    };

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getAttackFlareTex(),
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flare.position.copy(from);
    flare.scale.setScalar(1.2);
    this.world.scene.add(flare);

    const telegraph = new THREE.Mesh(
      this.shockTorusGeo,
      new THREE.MeshBasicMaterial({
        map: getArcaneRibbonTex(),
        color: 0xfb7185,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    telegraph.position.copy(from);
    telegraph.lookAt(from.clone().add(dir));
    this.world.scene.add(telegraph);

    sound.playEnemyShoot();
    this.say('Boss charging Arcane Beam!', 1200);
    this.bossBeam = {
      phase: 'charge',
      timer: 0.85,
      tick: 0,
      from,
      dir,
      rawLen: 42,
      clashLen: undefined,
      meshes: [
        mkLayer(0.14, 0xffffff, 0xfb7185, 0.78, true),
        mkLayer(0.36, 0xfda4af, 0xe11d48, 0.52, true),
        mkLayer(0.76, 0xe11d48, 0x9333ea, 0.2, false),
      ],
      flare,
      telegraph,
      sourceId,
    };
  }

  private stopBossBeam(): void {
    if (!this.bossBeam) return;
    this.bossBeam.meshes.forEach((m) => {
      this.world.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    this.world.scene.remove(this.bossBeam.flare);
    this.bossBeam.flare.material.dispose();
    this.world.scene.remove(this.bossBeam.telegraph);
    (this.bossBeam.telegraph.material as THREE.Material).dispose();
    this.bossBeam = null;
  }

  private updateBossBeam(dt: number): void {
    if (!this.bossBeam) return;
    if (
      this.mode !== 'duel' ||
      this.ehp <= 0 ||
      this.duelFinisherPending ||
      this.holdT > 0 ||
      this.enemyStatus.shock > 0 ||
      this.enemyStatus.silenced > 0 ||
      this.enemyStatus.staggered > 0
    ) {
      this.stopBossBeam();
      return;
    }
    const bb = this.bossBeam;
    bb.from.set(this.world.en.position.x, 2.35, this.world.en.position.z);
    const targetPt = new THREE.Vector3(this.world.camGroup.position.x, this.world.camGroup.position.y - 0.3, this.world.camGroup.position.z);
    if (this.enemyStatus.blind > 0 || this.enemyStatus.disoriented > 0) {
      targetPt.add(new THREE.Vector3(Math.sin(this.t * 4) * 5, 0.5, Math.cos(this.t * 3.5) * 5));
    } else if (this.enemyStatus.choked > 0) {
      targetPt.add(new THREE.Vector3(Math.sin(this.t * 3) * 2.5, 0.25, Math.cos(this.t * 2.8) * 2.5));
    }
    const desiredDir = targetPt.sub(bb.from).normalize();

    if (bb.phase === 'charge') {
      bb.timer -= dt;
      bb.dir.lerp(desiredDir, Math.min(1, dt * 6)).normalize();
      bb.flare.position.copy(bb.from);
      const prog = 1 - Math.max(0, bb.timer / 0.85);
      bb.flare.scale.setScalar(1.0 + prog * 2.2 + Math.sin(this.t * 42) * 0.2);
      bb.telegraph.position.copy(bb.from).addScaledVector(bb.dir, 0.8);
      bb.telegraph.lookAt(bb.from.clone().addScaledVector(bb.dir, 3));
      bb.telegraph.rotation.z += dt * 7;
      bb.telegraph.scale.setScalar(1.9 - prog * 1.1);
      if (rnd() < 0.55) {
        const offset = new THREE.Vector3((rnd() - 0.5) * 2.4, (rnd() - 0.5) * 2.4, (rnd() - 0.5) * 2.4);
        this.spark(0xfb7185, bb.from.clone().add(offset), offset.multiplyScalar(-3), 0.32, 0.45);
      }
      if (bb.timer <= 0) {
        bb.phase = 'fire';
        bb.timer = 1.75;
        bb.tick = 0.08;
        bb.telegraph.visible = false;
        bb.meshes.forEach((m) => (m.visible = true));
        this.flashLight(bb.from, 0xf43f5e, 10, 0.45, 16);
        sound.playSpellClash(1.0, 'beam');
      }
      return;
    }

    bb.timer -= dt;
    if (bb.timer <= 0) {
      this.stopBossBeam();
      return;
    }

    const trackRate =
      (this.enemyStatus.frostbitten > 0 ? 0.68 : this.enemyStatus.chill > 0 ? 0.95 : 1.55) *
      (this.enemyStatus.temporalSlow > 0 ? 0.6 : 1);
    bb.dir.lerp(desiredDir, Math.min(1, dt * trackRate)).normalize();

    let rawLen = bb.dir.y < -0.001 ? Math.min(42, -bb.from.y / bb.dir.y) : 42;
    // Check blockage by Stone Pillars & Crystal Barriers
    for (const q of this.pil) {
      const toQ = new THREE.Vector3(q.x - bb.from.x, q.by + 1.6 - bb.from.y, q.z - bb.from.z);
      const along = toQ.dot(bb.dir);
      if (along > 0.5 && along < rawLen) {
        const perp = toQ.addScaledVector(bb.dir, -along).length();
        if (perp < 1.3) rawLen = along;
      }
    }
    for (const b of this.bar) {
      if (b.own === 0) continue;
      const toB = new THREE.Vector3(b.x - bb.from.x, b.g.position.y - bb.from.y, b.z - bb.from.z);
      const along = toB.dot(bb.dir);
      if (along > 0.5 && along < rawLen) {
        const perp = toB.addScaledVector(bb.dir, -along).length();
        if (perp < (b.r || 1.2) + 0.4) {
          b.flash = 1.0;
          rawLen = along;
        }
      }
    }

    bb.rawLen = rawLen;
    const len = bb.clashLen !== undefined ? Math.min(rawLen, bb.clashLen) : rawLen;
    const fade = Math.min(1, bb.timer / 0.25);
    const fl = 1 + Math.sin(this.t * 58) * 0.12;
    bb.meshes.forEach((m) => {
      const w = (m.userData.w as number) * fl * fade + 0.001;
      m.scale.set(w, w, len);
      m.position.copy(bb.from).addScaledVector(bb.dir, len / 2);
      m.lookAt(bb.from.clone().addScaledVector(bb.dir, len));
    });
    bb.flare.position.copy(bb.from);
    bb.flare.scale.setScalar(1.8 * fade);

    bb.tick -= dt;
    if (bb.tick <= 0) {
      const pPos = new THREE.Vector3(
        this.world.camGroup.position.x,
        this.world.camGroup.position.y - 0.3,
        this.world.camGroup.position.z
      );
      const dv = pPos.clone().sub(bb.from);
      const al = dv.dot(bb.dir);
      const perp = dv.addScaledVector(bb.dir, -al).length();
      if (al > 0 && al < len + 1.0 && perp < 1.25) {
        bb.tick = 0.26;
        this.applyPlayerDamage(7, '#f43f5e', 0.26);
      }
    }
  }

  private resolveBeamClashes(dt: number): void {
    this.remoteBeamClashLens.clear();
    if (this.rb) this.rb.clashLen = undefined;
    if (this.bossBeam) this.bossBeam.clashLen = undefined;

    // 1. Beam vs Beam Struggle (Local Radiant Beam vs Boss Beam or Multiplayer Enemy Beam)
    let clashPt: THREE.Vector3 | null = null;
    let clashColorB = 0xf43f5e;

    if (this.rb && this.rb.t > 0.08) {
      const a0 = this.rb.from;
      const a1 = a0.clone().addScaledVector(this.rb.dir, this.rb.rawLen);

      if (this.bossBeam && this.bossBeam.phase === 'fire') {
        const b0 = this.bossBeam.from;
        const b1 = b0.clone().addScaledVector(this.bossBeam.dir, this.bossBeam.rawLen);
        const res = this.closestPointsBetweenSegments(a0, a1, b0, b1);
        if (res.distSq < 2.2 * 2.2 && res.dA > 1.0 && res.dB > 1.0) {
          clashPt = res.ptA.clone().lerp(res.ptB, 0.5);
          this.rb.clashLen = res.dA;
          this.bossBeam.clashLen = res.dB;
          clashColorB = 0xf43f5e;
          this.applyBeamLenVisual(this.rb.B, a0, this.rb.dir, res.dA, Math.min(1, this.rb.t / 0.12) * (1 + Math.sin(this.rb.t * 60) * 0.12));
          this.applyBeamLenVisual(this.bossBeam.meshes, b0, this.bossBeam.dir, res.dB, Math.min(1, this.bossBeam.timer / 0.25) * (1 + Math.sin(this.t * 58) * 0.12));
        }
      } else if (this.mode === 'multiplayer') {
        for (const [casterId, rp] of this.remotePlayers.entries()) {
          if (rp.team === this.myTeam || !rp.beamActive || rp.hp <= 0) continue;
          const b0 = rp.rig.tip.getWorldPosition(new THREE.Vector3());
          const cp = Math.cos(rp.pitch);
          const bDir = new THREE.Vector3(
            -Math.sin(rp.rig.root.rotation.y) * cp,
            Math.sin(rp.pitch),
            -Math.cos(rp.rig.root.rotation.y) * cp
          ).normalize();
          const b1 = b0.clone().addScaledVector(bDir, 42);
          const res = this.closestPointsBetweenSegments(a0, a1, b0, b1);
          if (res.distSq < 2.2 * 2.2 && res.dA > 1.0 && res.dB > 1.0) {
            clashPt = res.ptA.clone().lerp(res.ptB, 0.5);
            this.rb.clashLen = res.dA;
            this.remoteBeamClashLens.set(casterId, res.dB);
            clashColorB = 0xfb7185;
            this.applyBeamLenVisual(this.rb.B, a0, this.rb.dir, res.dA, Math.min(1, this.rb.t / 0.12) * (1 + Math.sin(this.rb.t * 60) * 0.12));
            break;
          }
        }
      }
    }

    if (clashPt) {
      this.updateBeamClashFx(clashPt, clashColorB, dt);
    } else {
      this.disposeBeamClashFx();
    }

    // 2. Active Beams vs Opposing Projectiles
    const checkBeamAgainstProj = (beamOwn: number, from: THREE.Vector3, dir: THREE.Vector3, len: number, beamCol: number) => {
      for (let i = this.proj.length - 1; i >= 0; i--) {
        const pj = this.proj[i];
        if (pj.slicedDestroyed || pj.sliceThrough || this.sameSide(pj.own, beamOwn)) continue;
        const dv = pj.m.position.clone().sub(from);
        const along = dv.dot(dir);
        if (along < 0.8 || along > len) continue;
        const perp = dv.addScaledVector(dir, -along).length();
        const hitRad = 1.15 + pj.size * 0.6;
        if (perp < hitRad) {
          const isHeavy = pj.dmg >= 24;
          const cp = pj.m.position.clone();
          pj.slicedDestroyed = true;
          this.detachRibbonTrail(pj);
          this.blast(cp, beamCol, isHeavy ? 0.48 : 0.3, isHeavy ? 4.4 : 2.6);
          this.burst(0xfef08a, cp, isHeavy ? 12 : 7, isHeavy ? 8.5 : 6, isHeavy ? 0.88 : 0.62);
          this.projectEnemyPop(0, isHeavy ? '#fde047' : '#fef08a', isHeavy ? 'BEAM CLASH!' : 'VAPORIZED!', cp);
          sound.playSpellClash(isHeavy ? 1.2 : 0.78, 'beam');
          if (isHeavy) this.shake = Math.max(this.shake, 0.14);
          if (pj.stickOnGround || pj.disposeVisual) this.disposeSwordVisual(pj.m);
          else this.world.scene.remove(pj.m);
          this.proj.splice(i, 1);
        }
      }
    };

    if (this.rb && this.rb.t > 0.08) {
      const activeLen = this.rb.clashLen !== undefined ? Math.min(this.rb.rawLen, this.rb.clashLen) : this.rb.rawLen;
      checkBeamAgainstProj(1, this.rb.from, this.rb.dir, activeLen, this.rb.kind === 'meteoric' ? 0xc084fc : 0xfef08a);
      for (const tor of this.activeTornadoes) {
        if (tor.life <= 0 || tor.infused.has('light')) continue;
        const tCenter = new THREE.Vector3(tor.pos.x, 2.4, tor.pos.z);
        const dv = tCenter.clone().sub(this.rb.from);
        const along = dv.dot(this.rb.dir);
        if (along > 0.5 && along <= activeLen) {
          const perp = dv.addScaledVector(this.rb.dir, -along).length();
          if (perp < tor.radius + 1.1) {
            tor.onInfuse?.('light', tCenter, this.rb.beamCid, 1);
          }
        }
      }
      for (const bh of this.activeBlackHoles) {
        if (bh.life <= 0 || bh.infused.has('light')) continue;
        const dv = bh.pos.clone().sub(this.rb.from);
        const along = dv.dot(this.rb.dir);
        if (along > 0.5 && along <= activeLen) {
          const perp = dv.addScaledVector(this.rb.dir, -along).length();
          if (perp < bh.radius + 0.9) {
            bh.onInfuse?.('light', bh.pos, this.rb.beamCid, 1);
          }
        }
      }
    }
    if (this.bossBeam && this.bossBeam.phase === 'fire') {
      const activeLen = this.bossBeam.clashLen !== undefined ? Math.min(this.bossBeam.rawLen, this.bossBeam.clashLen) : this.bossBeam.rawLen;
      checkBeamAgainstProj(0, this.bossBeam.from, this.bossBeam.dir, activeLen, 0xf43f5e);
    }
  }

  private applyBeamLenVisual(meshes: THREE.Mesh[], from: THREE.Vector3, dir: THREE.Vector3, len: number, scaleFactor: number): void {
    const target = from.clone().addScaledVector(dir, len);
    meshes.forEach((m) => {
      const w = (m.userData.w as number) * scaleFactor + 0.001;
      m.scale.set(w, w, len);
      m.position.copy(from).addScaledVector(dir, len / 2);
      m.lookAt(target);
    });
  }

  private updateBeamClashFx(pos: THREE.Vector3, colB: number, dt: number): void {
    if (!this.beamClashFx) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(this.sphereGeo, createFresnelPlasmaMaterial(0xfef08a, colB, 0.88, 1.7, true));
      const ringA = new THREE.Mesh(
        this.shockTorusGeo,
        new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: 0xfef08a, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const ringB = new THREE.Mesh(
        this.shockTorusGeo,
        new THREE.MeshBasicMaterial({ map: getArcaneRibbonTex(), color: colB, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ringA.rotation.x = Math.PI / 2;
      ringB.rotation.y = Math.PI / 2;
      const light = new THREE.PointLight(0xfde047, 10, 16);
      group.add(core, ringA, ringB, light);
      this.world.scene.add(group);
      this.beamClashFx = { group, core, ringA, ringB, light, soundCd: 0, popCd: 0, t: 0 };
      sound.playSpellClash(1.3, 'beam');
      this.cb.onAttackClash?.({ reaction: 'beam', isBeamClash: true });
    }
    const fx = this.beamClashFx;
    fx.t += dt;
    fx.group.position.copy(pos);
    const pulse = 1 + Math.sin(fx.t * 36) * 0.22;
    fx.core.scale.setScalar(0.95 * pulse);
    fx.ringA.scale.setScalar(1.65 * pulse);
    fx.ringB.scale.setScalar(1.5 * pulse);
    fx.ringA.rotation.z += dt * 9.5;
    fx.ringB.rotation.z -= dt * 11;
    fx.group.rotation.y += dt * 4.5;
    fx.light.intensity = 9 + Math.sin(fx.t * 40) * 3;
    this.shake = Math.max(this.shake, 0.11);

    if (rnd() < 0.78) {
      const dir = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(10 + rnd() * 7);
      this.spark(rnd() < 0.5 ? 0xfef08a : colB, pos.clone(), dir, 0.3, 0.65);
    }

    fx.soundCd -= dt;
    if (fx.soundCd <= 0) {
      fx.soundCd = 0.22;
      sound.playBeamClashTick();
    }
    fx.popCd -= dt;
    if (fx.popCd <= 0) {
      fx.popCd = 0.75;
      this.projectEnemyPop(0, '#fde047', 'BEAM CLASH!', pos);
    }
  }

  private disposeBeamClashFx(): void {
    if (!this.beamClashFx) return;
    const fx = this.beamClashFx;
    this.world.scene.remove(fx.group);
    (fx.core.material as THREE.Material).dispose();
    (fx.ringA.material as THREE.Material).dispose();
    (fx.ringB.material as THREE.Material).dispose();
    this.beamClashFx = null;
  }

  private closestPointsBetweenSegments(
    p1: THREE.Vector3,
    q1: THREE.Vector3,
    p2: THREE.Vector3,
    q2: THREE.Vector3
  ): { ptA: THREE.Vector3; ptB: THREE.Vector3; dA: number; dB: number; distSq: number } {
    const d1 = q1.clone().sub(p1);
    const d2 = q2.clone().sub(p2);
    const r = p1.clone().sub(p2);
    const a = d1.dot(d1);
    const e = d2.dot(d2);
    const f = d2.dot(r);
    const eps = 1e-6;
    let s = 0;
    let t = 0;

    if (a <= eps && e <= eps) {
      return { ptA: p1.clone(), ptB: p2.clone(), dA: 0, dB: 0, distSq: r.lengthSq() };
    }
    if (a <= eps) {
      t = Math.max(0, Math.min(1, f / e));
    } else {
      const c = d1.dot(r);
      if (e <= eps) {
        s = Math.max(0, Math.min(1, -c / a));
      } else {
        const b = d1.dot(d2);
        const denom = a * e - b * b;
        s = denom !== 0 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
        t = (b * s + f) / e;
        if (t < 0) {
          t = 0;
          s = Math.max(0, Math.min(1, -c / a));
        } else if (t > 1) {
          t = 1;
          s = Math.max(0, Math.min(1, (b - c) / a));
        }
      }
    }

    const ptA = p1.clone().addScaledVector(d1, s);
    const ptB = p2.clone().addScaledVector(d2, t);
    return {
      ptA,
      ptB,
      dA: s * Math.sqrt(a),
      dB: t * Math.sqrt(e),
      distSq: ptA.distanceToSquared(ptB),
    };
  }
}
