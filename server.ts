import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  COMBO_RULES,
  DRAGON_FIRE_RULE,
  MULTIPLAYER_MAX_HP,
  OPEN_WORLD_COLLIDERS,
  OPEN_WORLD_FLY_RADIUS,
  OPEN_WORLD_MAX_HEIGHT,
  OPEN_WORLD_RADIUS,
  clampFinite,
  clampOpenWorldPosition,
  computeRoomScaledDamage,
  createDefaultRoomSettings,
  getOpenWorldSpawnPose,
  getRoundsToWin,
  isDragonComboKey,
  isForbiddenComboKey,
  isRitualComboKey,
  normalizeRoomCode,
  resolveCylinderCollisions,
  sanitizePlayerName,
  sanitizeRoomSettings,
  sanitizeVec3,
  type ClientWsMessage,
  type RoomPlayerSnapshot,
  type ServerSpellRule,
  type ServerWsMessage,
} from './src/game/multiplayerShared.ts';
import { STATUS_META, type OnlineModeType, type RoomSettings, type StatusEffectKey } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const distDir = path.resolve(__dirname, 'dist');
const hasProdBuild = fs.existsSync(path.join(distDir, 'index.html'));
const isDevRunner =
  process.env.npm_lifecycle_event === 'dev' ||
  process.execArgv.some((arg) => arg.includes('tsx'));
const IS_PROD = process.env.NODE_ENV === 'production' || (hasProdBuild && !isDevRunner);

interface ActiveCastRecord {
  castId: string;
  rule: ServerSpellRule;
  castAt: number;
  hits: number;
  lastHitAt: number;
  pendingFire?: boolean;
  voidUsedCount?: number;
  swapUsed?: boolean;
}

interface ServerPlayer {
  id: string;
  ws: WebSocket;
  name: string;
  slot: number;
  team: 0 | 1;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shieldUntil: number;
  boundUntil: number;
  wetUntil: number;
  bleedUntil: number;
  bleedNextTick: number;
  burnUntil: number;
  burnNextTick: number;
  blindUntil: number;
  extraStatuses: Partial<Record<StatusEffectKey, number>>;
  cursedUntil: number;
  cursedStoredDmg: number;
  cursedAttackerId: string | null;
  searDetonateCdUntil: number;
  staticDischargeCdUntil: number;
  dragonUntil: number;
  staffIdx: number;
  dragonFlying: boolean;
  charging: boolean;
  beamActive: boolean;
  beamSpell: 'Radiant beam' | 'Meteoric';
  rematchReady: boolean;
  lastCastAt: number;
  lastDragonFireAt: number;
  lastReflectAt: number;
  lastAttackerId: string | null;
  activeCasts: Map<string, ActiveCastRecord>;
  isAlive: boolean;
}

const SILENCE_BLOCKED_SPELLS = new Set([
  'Fire dragon',
  'Radiant beam',
  'Meteoric',
  'Inferno Drive',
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
  'Leviathan Abyss',
  'Ritual of the Pyre',
  'Ritual of the Tides',
  'Ritual of the Bastion',
  'Ritual of the Gale',
  'Ritual of Dawn',
  'Ritual of the Eclipse',
]);

function getStatusUntil(p: ServerPlayer, effect: StatusEffectKey): number {
  if (effect === 'wet') return p.wetUntil;
  if (effect === 'bleed') return p.bleedUntil;
  if (effect === 'burn') return p.burnUntil;
  if (effect === 'blind') return p.blindUntil;
  return p.extraStatuses[effect] ?? 0;
}

function setPlayerStatus(
  room: GameRoom,
  target: ServerPlayer,
  effect: StatusEffectKey,
  durMs: number,
  now: number,
  attackerId?: string
): void {
  const untilMs = durMs > 0 ? Math.max(getStatusUntil(target, effect), now + durMs) : 0;
  if (effect === 'wet') {
    target.wetUntil = untilMs;
    if (untilMs > 0) {
      target.burnUntil = 0;
      target.burnNextTick = 0;
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'burn', untilMs: 0 });
    }
  } else if (effect === 'bleed') {
    target.bleedUntil = untilMs;
    if (untilMs > 0 && target.bleedNextTick <= now) target.bleedNextTick = now + 1000;
  } else if (effect === 'burn') {
    target.burnUntil = untilMs;
    if (untilMs > 0 && target.burnNextTick <= now) target.burnNextTick = now + 900;
  } else if (effect === 'blind') {
    target.blindUntil = untilMs;
  } else {
    target.extraStatuses[effect] = untilMs;
  }

  if (effect === 'cursed' && untilMs > 0) {
    target.cursedUntil = untilMs;
    if (attackerId) target.cursedAttackerId = attackerId;
  }

  if ((effect === 'shock' || effect === 'silenced' || effect === 'staggered') && untilMs > 0 && target.beamActive) {
    target.beamActive = false;
    broadcastRoom(room, { type: 'remote:beam', casterId: target.id, active: false, spellName: target.beamSpell });
  }

  broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect, untilMs });
}

function triggerStaticDischargeIfReady(room: GameRoom, caster: ServerPlayer, now: number): void {
  if ((caster.extraStatuses.staticCharge ?? 0) <= now || now < caster.staticDischargeCdUntil || caster.hp <= 0) return;
  caster.staticDischargeCdUntil = now + 1250;
  const attacker = Array.from(room.players.values()).find((p) => p.team !== caster.team && p.hp > 0) ||
    Array.from(room.players.values()).find((p) => p.team !== caster.team);
  if (!attacker) return;
  const zDmg = computeRoomScaledDamage(8, room.settings.damageScale);
  caster.hp = Math.max(0, caster.hp - zDmg);
  caster.lastAttackerId = attacker.id;
  if (caster.hp <= 0) {
    caster.beamActive = false;
    caster.charging = false;
    caster.dragonFlying = false;
  }
  broadcastRoom(room, {
    type: 'combat:damage',
    attackerId: attacker.id,
    targetId: caster.id,
    dmg: zDmg,
    targetHp: caster.hp,
    targetMaxHp: caster.maxHp,
    hitKind: 'lightning',
    color: '#38bdf8',
    spellName: 'Static Charge',
    label: 'STATIC DISCHARGE!',
  });
  if (caster.hp <= 0 && !hasAlivePlayersOnTeam(room, caster.team)) {
    concludeRoundOrMatch(room, attacker.id, attacker.team, 'Static Charge');
  }
}

interface GameRoom {
  code: string;
  mode: OnlineModeType;
  isPublic: boolean;
  hostId: string;
  settings: RoomSettings;
  phase: 'waiting' | 'countdown' | 'active' | 'round_intermission' | 'ended';
  countdown: number;
  roundNumber: number;
  teamScores: [number, number];
  players: Map<string, ServerPlayer>;
  countdownTimer: NodeJS.Timeout | null;
  intermissionTimer: NodeJS.Timeout | null;
  createdAt: number;
}

const rooms = new Map<string, GameRoom>();
const socketToRoom = new Map<WebSocket, { room: GameRoom; playerId: string }>();

function getMaxPlayers(mode: OnlineModeType): number {
  return mode === '2v2' ? 4 : 2;
}

function getTeamForSlot(mode: OnlineModeType, slot: number): 0 | 1 {
  if (mode === '2v2') return slot < 2 ? 0 : 1;
  return slot === 0 ? 0 : 1;
}

function getSpawnPose(mode: OnlineModeType, slot: number): { x: number; z: number; yaw: number } {
  return getOpenWorldSpawnPose(mode, slot);
}

function pickNextSlot(room: GameRoom): number {
  const used = new Set(Array.from(room.players.values()).map((p) => p.slot));
  const order = room.mode === '2v2' ? [0, 2, 1, 3] : [0, 1];
  for (const s of order) {
    if (!used.has(s)) return s;
  }
  return 0;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

function toSnapshot(p: ServerPlayer): RoomPlayerSnapshot {
  return {
    id: p.id,
    name: p.name,
    slot: p.slot,
    team: p.team,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: p.hp,
    maxHp: p.maxHp,
    shieldUntil: p.shieldUntil,
    boundUntil: p.boundUntil,
    wetUntil: p.wetUntil,
    bleedUntil: p.bleedUntil,
    burnUntil: p.burnUntil,
    blindUntil: p.blindUntil,
    extraStatuses: { ...p.extraStatuses },
    staffIdx: p.staffIdx,
    dragonFlying: p.dragonFlying,
    charging: p.charging,
    beamActive: p.beamActive,
    beamSpell: p.beamSpell,
    rematchReady: p.rematchReady,
  };
}

function sendMsg(ws: WebSocket, msg: ServerWsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: GameRoom, msg: ServerWsMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function resetPlayerForMatch(room: GameRoom, p: ServerPlayer): void {
  const pose = getSpawnPose(room.mode, p.slot);
  p.x = pose.x;
  p.y = 0;
  p.z = pose.z;
  p.yaw = pose.yaw;
  p.pitch = 0;
  p.hp = room.settings?.maxHp || MULTIPLAYER_MAX_HP;
  p.maxHp = room.settings?.maxHp || MULTIPLAYER_MAX_HP;
  p.shieldUntil = 0;
  p.boundUntil = 0;
  p.wetUntil = 0;
  p.bleedUntil = 0;
  p.bleedNextTick = 0;
  p.burnUntil = 0;
  p.burnNextTick = 0;
  p.blindUntil = 0;
  p.extraStatuses = {};
  p.cursedUntil = 0;
  p.cursedStoredDmg = 0;
  p.cursedAttackerId = null;
  p.searDetonateCdUntil = 0;
  p.staticDischargeCdUntil = 0;
  p.dragonUntil = 0;
  p.dragonFlying = false;
  p.charging = false;
  p.beamActive = false;
  p.beamSpell = 'Radiant beam';
  p.rematchReady = false;
  p.lastCastAt = 0;
  p.lastDragonFireAt = 0;
  p.lastReflectAt = 0;
  p.lastAttackerId = null;
  p.activeCasts.clear();
}

function clearRoomTimers(room: GameRoom): void {
  if (room.countdownTimer) {
    clearInterval(room.countdownTimer);
    room.countdownTimer = null;
  }
  if (room.intermissionTimer) {
    clearTimeout(room.intermissionTimer);
    room.intermissionTimer = null;
  }
}

function concludeRoundOrMatch(
  room: GameRoom,
  winnerId: string,
  winnerTeam: 0 | 1,
  finisherSpell?: string
): void {
  if (room.phase !== 'active') return;
  clearRoomTimers(room);
  room.teamScores[winnerTeam] += 1;
  const totalRounds = room.settings.rounds;
  const roundsNeeded = getRoundsToWin(totalRounds);
  const scoreSnapshot: [number, number] = [room.teamScores[0], room.teamScores[1]];
  const playersSnapshot = Array.from(room.players.values()).map(toSnapshot);

  if (room.teamScores[winnerTeam] >= roundsNeeded) {
    room.phase = 'ended';
    broadcastRoom(room, {
      type: 'match:ended',
      winnerId,
      winnerTeam,
      reason: 'ko',
      roundNumber: room.roundNumber,
      totalRounds,
      teamScores: scoreSnapshot,
      players: playersSnapshot,
      finisherSpell,
    });
    return;
  }

  room.phase = 'round_intermission';
  const nextRoundInSec = 3;
  broadcastRoom(room, {
    type: 'round:ended',
    roundNumber: room.roundNumber,
    totalRounds,
    winnerId,
    winnerTeam,
    teamScores: scoreSnapshot,
    finisherSpell,
    nextRoundInSec,
    players: playersSnapshot,
  });

  room.intermissionTimer = setTimeout(() => {
    room.intermissionTimer = null;
    if (room.phase !== 'round_intermission') return;
    if (room.players.size < getMaxPlayers(room.mode)) {
      room.phase = 'waiting';
      room.roundNumber = 1;
      room.teamScores = [0, 0];
      broadcastRoom(room, {
        type: 'room:phase',
        mode: room.mode,
        hostId: room.hostId,
        settings: room.settings,
        phase: 'waiting',
        countdown: 0,
        roundNumber: room.roundNumber,
        totalRounds: room.settings.rounds,
        teamScores: [0, 0],
        players: Array.from(room.players.values()).map(toSnapshot),
      });
      return;
    }
    room.roundNumber += 1;
    startCountdown(room);
  }, nextRoundInSec * 1000);
}

function startCountdown(room: GameRoom): void {
  clearRoomTimers(room);
  const maxPlayers = getMaxPlayers(room.mode);
  for (const p of room.players.values()) {
    resetPlayerForMatch(room, p);
  }
  room.phase = 'countdown';
  room.countdown = room.settings.countdownSec;
  broadcastRoom(room, {
    type: 'room:phase',
    mode: room.mode,
    hostId: room.hostId,
    settings: room.settings,
    phase: room.phase,
    countdown: room.countdown,
    roundNumber: room.roundNumber,
    totalRounds: room.settings.rounds,
    teamScores: [room.teamScores[0], room.teamScores[1]],
    players: Array.from(room.players.values()).map(toSnapshot),
  });

  room.countdownTimer = setInterval(() => {
    if (room.players.size < maxPlayers) {
      clearRoomTimers(room);
      room.phase = 'waiting';
      room.countdown = 0;
      room.roundNumber = 1;
      room.teamScores = [0, 0];
      broadcastRoom(room, {
        type: 'room:phase',
        mode: room.mode,
        hostId: room.hostId,
        settings: room.settings,
        phase: 'waiting',
        countdown: 0,
        roundNumber: room.roundNumber,
        totalRounds: room.settings.rounds,
        teamScores: [0, 0],
        players: Array.from(room.players.values()).map(toSnapshot),
      });
      return;
    }

    room.countdown -= 1;
    if (room.countdown <= 0) {
      clearRoomTimers(room);
      room.phase = 'active';
      room.countdown = 0;
    }
    broadcastRoom(room, {
      type: 'room:phase',
      mode: room.mode,
      hostId: room.hostId,
      settings: room.settings,
      phase: room.phase,
      countdown: room.countdown,
      roundNumber: room.roundNumber,
      totalRounds: room.settings.rounds,
      teamScores: [room.teamScores[0], room.teamScores[1]],
      players: Array.from(room.players.values()).map(toSnapshot),
    });
  }, 1000);
}

function resolveHitTarget(room: GameRoom, attacker: ServerPlayer, targetId?: string): ServerPlayer | null {
  if (targetId) {
    const candidate = room.players.get(targetId);
    if (candidate && candidate.id !== attacker.id && candidate.team !== attacker.team && candidate.hp > 0) {
      return candidate;
    }
    return null;
  }
  for (const p of room.players.values()) {
    if (p.id !== attacker.id && p.team !== attacker.team && p.hp > 0) return p;
  }
  return null;
}

function hasAlivePlayersOnTeam(room: GameRoom, team: 0 | 1): boolean {
  for (const p of room.players.values()) {
    if (p.team === team && p.hp > 0) return true;
  }
  return false;
}

function findAttackerForTarget(room: GameRoom, target: ServerPlayer): ServerPlayer | null {
  if (target.lastAttackerId) {
    const p = room.players.get(target.lastAttackerId);
    if (p && p.team !== target.team) return p;
  }
  for (const p of room.players.values()) {
    if (p.team !== target.team) return p;
  }
  return null;
}

function removePlayerFromRoom(ws: WebSocket): void {
  const entry = socketToRoom.get(ws);
  if (!entry) return;
  socketToRoom.delete(ws);

  const { room, playerId } = entry;
  const departing = room.players.get(playerId);
  if (!departing) return;

  room.players.delete(playerId);

  if (room.players.size === 0) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) {
    const nextHost = Array.from(room.players.keys())[0];
    if (nextHost) room.hostId = nextHost;
  }

  if (room.phase === 'active' || room.phase === 'countdown' || room.phase === 'round_intermission') {
    const departingTeamHasAlive = hasAlivePlayersOnTeam(room, departing.team);
    const departingTeamHasAny = Array.from(room.players.values()).some((p) => p.team === departing.team);
    if (
      !departingTeamHasAny ||
      (room.phase === 'active' && !departingTeamHasAlive) ||
      room.phase === 'countdown' ||
      room.phase === 'round_intermission'
    ) {
      clearRoomTimers(room);
      room.phase = 'ended';
      room.countdown = 0;
      const winnerTeam: 0 | 1 = departing.team === 0 ? 1 : 0;
      const winner = Array.from(room.players.values()).find((p) => p.team === winnerTeam) || Array.from(room.players.values())[0];
      broadcastRoom(room, {
        type: 'match:ended',
        winnerId: winner.id,
        winnerTeam,
        reason: 'forfeit',
        roundNumber: room.roundNumber,
        totalRounds: room.settings.rounds,
        teamScores: [room.teamScores[0], room.teamScores[1]],
        players: Array.from(room.players.values()).map(toSnapshot),
      });
    } else {
      broadcastRoom(room, {
        type: 'room:phase',
        mode: room.mode,
        hostId: room.hostId,
        settings: room.settings,
        phase: room.phase,
        countdown: room.countdown,
        roundNumber: room.roundNumber,
        totalRounds: room.settings.rounds,
        teamScores: [room.teamScores[0], room.teamScores[1]],
        players: Array.from(room.players.values()).map(toSnapshot),
      });
    }
  } else {
    clearRoomTimers(room);
    room.phase = 'waiting';
    room.countdown = 0;
    room.roundNumber = 1;
    room.teamScores = [0, 0];
    const remList = Array.from(room.players.values());
    if (room.mode === '1v1' && remList.length === 1) {
      remList[0].slot = 0;
      remList[0].team = 0;
    }
    for (const p of remList) {
      resetPlayerForMatch(room, p);
    }
    broadcastRoom(room, {
      type: 'room:phase',
      mode: room.mode,
      hostId: room.hostId,
      settings: room.settings,
      phase: 'waiting',
      countdown: 0,
      roundNumber: 1,
      totalRounds: room.settings.rounds,
      teamScores: [0, 0],
      players: remList.map(toSnapshot),
    });
  }
}

function handleClientMessage(ws: WebSocket, rawText: string): void {
  let msg: ClientWsMessage;
  try {
    msg = JSON.parse(rawText) as ClientWsMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? msg.t : Date.now();
    sendMsg(ws, { type: 'pong', t });
    return;
  }

  if (msg.type === 'leave') {
    removePlayerFromRoom(ws);
    return;
  }

  if (msg.type === 'join') {
    removePlayerFromRoom(ws);
    const name = sanitizePlayerName(msg.name);
    const action = msg.action === 'create' || msg.action === 'join' ? msg.action : 'quick';
    const requestedMode: OnlineModeType = msg.mode === '2v2' ? '2v2' : '1v1';

    const playerId = crypto.randomUUID();
    let targetRoom: GameRoom | undefined;
    if (action === 'join') {
      const code = normalizeRoomCode(msg.roomCode);
      if (!code) {
        sendMsg(ws, { type: 'room:error', message: 'Enter a valid room code.' });
        return;
      }
      targetRoom = rooms.get(code);
      if (!targetRoom) {
        sendMsg(ws, { type: 'room:error', message: `Room ${code} was not found.` });
        return;
      }
      if (targetRoom.players.size >= getMaxPlayers(targetRoom.mode)) {
        sendMsg(ws, { type: 'room:error', message: `Room ${code} is already full.` });
        return;
      }
    } else if (action === 'quick') {
      const maxP = getMaxPlayers(requestedMode);
      for (const r of rooms.values()) {
        if (r.isPublic && r.phase === 'waiting' && r.mode === requestedMode && r.players.size < maxP) {
          targetRoom = r;
          break;
        }
      }
      if (!targetRoom) {
        const code = generateRoomCode();
        const quickSettings = createDefaultRoomSettings(true);
        targetRoom = {
          code,
          mode: requestedMode,
          isPublic: true,
          hostId: playerId,
          settings: quickSettings,
          phase: 'waiting',
          countdown: 0,
          roundNumber: 1,
          teamScores: [0, 0],
          players: new Map(),
          countdownTimer: null,
          intermissionTimer: null,
          createdAt: Date.now(),
        };
        rooms.set(code, targetRoom);
      }
    } else {
      const code = generateRoomCode();
      const createdSettings = sanitizeRoomSettings(msg.settings, false);
      targetRoom = {
        code,
        mode: requestedMode,
        isPublic: createdSettings.isPublic,
        hostId: playerId,
        settings: createdSettings,
        phase: 'waiting',
        countdown: 0,
        roundNumber: 1,
        teamScores: [0, 0],
        players: new Map(),
        countdownTimer: null,
        intermissionTimer: null,
        createdAt: Date.now(),
      };
      rooms.set(code, targetRoom);
    }

    if (!targetRoom.hostId) targetRoom.hostId = playerId;

    const slot = pickNextSlot(targetRoom);
    const team = getTeamForSlot(targetRoom.mode, slot);
    const pose = getSpawnPose(targetRoom.mode, slot);
    const startMaxHp = targetRoom.settings.maxHp;
    const player: ServerPlayer = {
      id: playerId,
      ws,
      name,
      slot,
      team,
      x: pose.x,
      y: 0,
      z: pose.z,
      yaw: pose.yaw,
      pitch: 0,
      hp: startMaxHp,
      maxHp: startMaxHp,
      shieldUntil: 0,
      boundUntil: 0,
      wetUntil: 0,
      bleedUntil: 0,
      bleedNextTick: 0,
      burnUntil: 0,
      burnNextTick: 0,
      blindUntil: 0,
      extraStatuses: {},
      cursedUntil: 0,
      cursedStoredDmg: 0,
      cursedAttackerId: null,
      searDetonateCdUntil: 0,
      staticDischargeCdUntil: 0,
      dragonUntil: 0,
      staffIdx: 0,
      dragonFlying: false,
      charging: false,
      beamActive: false,
      beamSpell: 'Radiant beam',
      rematchReady: false,
      lastCastAt: 0,
      lastDragonFireAt: 0,
      lastReflectAt: 0,
      lastAttackerId: null,
      activeCasts: new Map(),
      isAlive: true,
    };

    targetRoom.players.set(playerId, player);
    socketToRoom.set(ws, { room: targetRoom, playerId });

    sendMsg(ws, {
      type: 'room:joined',
      mode: targetRoom.mode,
      roomCode: targetRoom.code,
      hostId: targetRoom.hostId,
      settings: targetRoom.settings,
      playerId,
      slot,
      team,
      phase: targetRoom.phase,
      countdown: targetRoom.countdown,
      roundNumber: targetRoom.roundNumber,
      totalRounds: targetRoom.settings.rounds,
      teamScores: [targetRoom.teamScores[0], targetRoom.teamScores[1]],
      players: Array.from(targetRoom.players.values()).map(toSnapshot),
    });

    if (targetRoom.players.size >= getMaxPlayers(targetRoom.mode)) {
      startCountdown(targetRoom);
    } else {
      broadcastRoom(targetRoom, {
        type: 'room:phase',
        mode: targetRoom.mode,
        hostId: targetRoom.hostId,
        settings: targetRoom.settings,
        phase: 'waiting',
        countdown: 0,
        roundNumber: targetRoom.roundNumber,
        totalRounds: targetRoom.settings.rounds,
        teamScores: [targetRoom.teamScores[0], targetRoom.teamScores[1]],
        players: Array.from(targetRoom.players.values()).map(toSnapshot),
      });
    }
    return;
  }

  const membership = socketToRoom.get(ws);
  if (!membership) return;
  const { room, playerId } = membership;
  const player = room.players.get(playerId);
  if (!player) return;
  const now = Date.now();

  if (msg.type === 'update_room_settings') {
    if (room.hostId !== player.id || room.phase !== 'waiting') return;
    const nextSettings = sanitizeRoomSettings({ ...room.settings, ...msg.settings }, room.settings.isPublic);
    room.settings = nextSettings;
    room.isPublic = nextSettings.isPublic;
    room.roundNumber = 1;
    room.teamScores = [0, 0];
    for (const p of room.players.values()) {
      p.maxHp = nextSettings.maxHp;
      p.hp = nextSettings.maxHp;
    }
    broadcastRoom(room, {
      type: 'room:settings',
      hostId: room.hostId,
      settings: room.settings,
      roundNumber: room.roundNumber,
      totalRounds: room.settings.rounds,
      teamScores: [0, 0],
      players: Array.from(room.players.values()).map(toSnapshot),
    });
    return;
  }

  if (msg.type === 'state') {
    player.dragonFlying = Boolean(msg.dragonFlying) && player.dragonUntil > now && player.hp > 0;
    player.charging = Boolean(msg.charging) && player.hp > 0;
    const maxRadius = player.dragonFlying ? OPEN_WORLD_FLY_RADIUS : OPEN_WORLD_RADIUS;
    const yVal = clampFinite(msg.y, 0, OPEN_WORLD_MAX_HEIGHT, player.y);
    const rawX = clampFinite(msg.x, -maxRadius, maxRadius, player.x);
    const rawZ = clampFinite(msg.z, -maxRadius, maxRadius, player.z);
    const collided = resolveCylinderCollisions(rawX, yVal, rawZ, 0.72, OPEN_WORLD_COLLIDERS);
    const clamped = clampOpenWorldPosition(collided.x, collided.z, maxRadius);
    player.x = clamped.x;
    player.y = yVal;
    player.z = clamped.z;
    player.yaw = clampFinite(msg.yaw, -100, 100, player.yaw);
    player.pitch = clampFinite(msg.pitch, -1.5, 1.5, player.pitch);
    player.staffIdx = Math.max(0, Math.min(3, Math.trunc(clampFinite(msg.staffIdx, 0, 3, 0))));

    broadcastRoom(room, { type: 'opponent:state', player: toSnapshot(player) }, player.id);
    return;
  }

  if (msg.type === 'beam_state') {
    if ((room.phase !== 'active' && room.phase !== 'waiting') || player.hp <= 0) return;
    if (Boolean(msg.active) && msg.spellName === 'Meteoric' && !room.settings.allowForbidden) return;
    if (Boolean(msg.active) && ((player.extraStatuses.silenced ?? 0) > now || (player.extraStatuses.shock ?? 0) > now)) {
      player.beamActive = false;
      broadcastRoom(room, { type: 'remote:beam', casterId: player.id, active: false, spellName: player.beamSpell }, player.id);
      return;
    }
    player.beamActive = Boolean(msg.active);
    player.beamSpell = msg.spellName === 'Meteoric' ? 'Meteoric' : 'Radiant beam';
    if (player.beamActive) {
      triggerStaticDischargeIfReady(room, player, now);
      const ruleKey = player.beamSpell === 'Meteoric' ? 'water+earth+wind+light+dark' : 'water+wind+light';
      const beamCastId = (player.beamSpell === 'Meteoric' ? 'mbeam_' : 'beam_') + Math.floor(now / 5000);
      if (!player.activeCasts.has(beamCastId)) {
        player.activeCasts.set(beamCastId, {
          castId: beamCastId,
          rule: COMBO_RULES[ruleKey],
          castAt: now,
          hits: 0,
          lastHitAt: 0,
        });
      }
    }
    broadcastRoom(
      room,
      { type: 'remote:beam', casterId: player.id, active: player.beamActive, spellName: player.beamSpell },
      player.id
    );
    return;
  }

  if (msg.type === 'ritual_state') {
    if ((room.phase !== 'active' && room.phase !== 'waiting') || player.hp <= 0) return;
    if (Boolean(msg.active) && !room.settings.allowRituals) return;
    const active = Boolean(msg.active) && (player.extraStatuses.silenced ?? 0) <= now;
    const comboKey =
      typeof msg.comboKey === 'string' && Object.prototype.hasOwnProperty.call(COMBO_RULES, msg.comboKey)
        ? msg.comboKey
        : undefined;
    const rx = clampFinite(msg.x, -OPEN_WORLD_RADIUS, OPEN_WORLD_RADIUS, player.x);
    const rz = clampFinite(msg.z, -OPEN_WORLD_RADIUS, OPEN_WORLD_RADIUS, player.z);
    const progress = clampFinite(msg.progress, 0, 1, 0);
    broadcastRoom(
      room,
      {
        type: 'remote:ritual_state',
        casterId: player.id,
        active,
        comboKey,
        x: rx,
        z: rz,
        progress,
      },
      player.id
    );
    return;
  }

  if (msg.type === 'cast') {
    if (
      room.phase === 'countdown' ||
      room.phase === 'round_intermission' ||
      room.phase === 'ended' ||
      player.hp <= 0
    )
      return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    if (typeof msg.comboKey !== 'string' || !Object.prototype.hasOwnProperty.call(COMBO_RULES, msg.comboKey)) return;
    const rule = COMBO_RULES[msg.comboKey];
    if (!rule) return;
    if (!room.settings.allowRituals && isRitualComboKey(msg.comboKey)) return;
    if (!room.settings.allowForbidden && isForbiddenComboKey(msg.comboKey)) return;
    if (!room.settings.allowDragonFlight && isDragonComboKey(msg.comboKey)) return;
    if ((player.extraStatuses.silenced ?? 0) > now && SILENCE_BLOCKED_SPELLS.has(rule.name)) return;
    if (now - player.lastCastAt < 230) return;

    player.lastCastAt = now;
    triggerStaticDischargeIfReady(room, player, now);
    if (rule.name === 'Fire dragon') {
      player.dragonUntil = now + 9500;
      player.dragonFlying = true;
    } else if (rule.name === 'Crystal barrier') {
      player.shieldUntil = now + 7200;
    } else if (rule.name === 'Ritual of the Bastion') {
      player.shieldUntil = Math.max(player.shieldUntil, now + 5000);
    } else if (rule.name === 'Ritual of the Tides') {
      player.shieldUntil = Math.max(player.shieldUntil, now + 2500);
      // Cleanse burns and curses on completing Ritual of the Tides
      const toCleanse: StatusEffectKey[] = ['burn', 'bleed', 'cursed', 'corrupted', 'blind', 'silenced', 'sear'];
      player.burnUntil = 0;
      player.burnNextTick = 0;
      player.bleedUntil = 0;
      player.bleedNextTick = 0;
      player.blindUntil = 0;
      player.cursedUntil = 0;
      player.cursedStoredDmg = 0;
      for (const eff of toCleanse) {
        if (eff in player.extraStatuses) player.extraStatuses[eff] = 0;
        broadcastRoom(room, { type: 'combat:status', targetId: player.id, effect: eff, untilMs: 0 });
      }
      if (player.hp > 0 && rule.healAmount) {
        player.hp = Math.min(player.maxHp, player.hp + rule.healAmount);
        broadcastRoom(room, {
          type: 'combat:heal',
          playerId: player.id,
          amount: rule.healAmount,
          hp: player.hp,
          maxHp: player.maxHp,
        });
      }
    } else if (rule.name === 'Ritual of Dawn') {
      player.shieldUntil = Math.max(player.shieldUntil, now + 3000);
      if (player.hp > 0 && rule.healAmount) {
        player.hp = Math.min(player.maxHp, player.hp + rule.healAmount);
        broadcastRoom(room, {
          type: 'combat:heal',
          playerId: player.id,
          amount: rule.healAmount,
          hp: player.hp,
          maxHp: player.maxHp,
        });
      }
    }

    for (const [cid, c] of player.activeCasts.entries()) {
      const ttl = c.pendingFire ? 20000 : 15000;
      if (now - c.castAt > ttl) player.activeCasts.delete(cid);
    }

    if (rule.name === 'Cleave') {
      let consumedVoidId: string | null = null;
      for (const [cid, c] of player.activeCasts.entries()) {
        if (c.rule.name === 'Void gale' && now - c.castAt <= c.rule.windowMs && (c.voidUsedCount ?? 0) === 0) {
          consumedVoidId = cid;
          break;
        }
      }
      if (!consumedVoidId) return;
      player.activeCasts.delete(consumedVoidId);
    }

    const isWaterOrbDirect = rule.name === 'Water orb' && Boolean(msg.directFire);
    player.activeCasts.set(msg.castId, {
      castId: msg.castId,
      rule,
      castAt: now,
      hits: 0,
      lastHitAt: 0,
      pendingFire: rule.name === 'Gate of blades' || (rule.name === 'Water orb' && !isWaterOrbDirect),
      voidUsedCount: 0,
    });

    broadcastRoom(
      room,
      {
        type: 'remote:cast',
        casterId: player.id,
        castId: msg.castId,
        comboKey: msg.comboKey,
        spellName: rule.name,
        origin: sanitizeVec3(msg.origin, 72),
        dir: sanitizeVec3(msg.dir, 2),
        target: sanitizeVec3(msg.target, 140),
        directFire: isWaterOrbDirect,
        chargePower: typeof msg.chargePower === 'number' ? clampFinite(msg.chargePower, 0, 1, 0) : undefined,
      },
      player.id
    );
    return;
  }

  if (msg.type === 'water_orb_fire') {
    if (
      room.phase === 'countdown' ||
      room.phase === 'round_intermission' ||
      room.phase === 'ended' ||
      player.hp <= 0
    )
      return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    const cast = player.activeCasts.get(msg.castId);
    if (!cast || cast.rule.name !== 'Water orb' || !cast.pendingFire) return;
    if (now - cast.castAt > 18000) {
      player.activeCasts.delete(msg.castId);
      return;
    }

    cast.pendingFire = false;
    cast.castAt = now;
    cast.hits = 0;
    cast.lastHitAt = 0;

    broadcastRoom(
      room,
      {
        type: 'remote:water_orb_fire',
        casterId: player.id,
        castId: msg.castId,
        origin: sanitizeVec3(msg.origin, 72),
        dir: sanitizeVec3(msg.dir, 2),
        target: sanitizeVec3(msg.target, 140),
      },
      player.id
    );
    return;
  }

  if (msg.type === 'gate_fire') {
    if (
      room.phase === 'countdown' ||
      room.phase === 'round_intermission' ||
      room.phase === 'ended' ||
      player.hp <= 0
    )
      return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    const cast = player.activeCasts.get(msg.castId);
    if (!cast || cast.rule.name !== 'Gate of blades' || !cast.pendingFire) return;
    if (now - cast.castAt > 18000) {
      player.activeCasts.delete(msg.castId);
      return;
    }

    cast.pendingFire = false;
    cast.castAt = now;
    cast.hits = 0;
    cast.lastHitAt = 0;

    broadcastRoom(
      room,
      {
        type: 'remote:gate_fire',
        casterId: player.id,
        castId: msg.castId,
        origin: sanitizeVec3(msg.origin, 72),
        dir: sanitizeVec3(msg.dir, 2),
        target: sanitizeVec3(msg.target, 140),
      },
      player.id
    );
    return;
  }

  if (msg.type === 'void_slice') {
    if (
      room.phase === 'countdown' ||
      room.phase === 'round_intermission' ||
      room.phase === 'ended' ||
      player.hp <= 0
    )
      return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    const cast = player.activeCasts.get(msg.castId);
    if (!cast || cast.rule.name !== 'Void gale') return;
    if (now - cast.castAt > cast.rule.windowMs) {
      player.activeCasts.delete(msg.castId);
      return;
    }
    const slashIdx = typeof msg.slashIdx === 'number' && Number.isInteger(msg.slashIdx) && msg.slashIdx >= 0 && msg.slashIdx < 3 ? msg.slashIdx : 0;
    cast.voidUsedCount = (cast.voidUsedCount ?? 0) + 1;

    broadcastRoom(
      room,
      {
        type: 'remote:void_slice',
        casterId: player.id,
        castId: msg.castId,
        slashIdx,
        origin: sanitizeVec3(msg.origin, 72),
        dir: sanitizeVec3(msg.dir, 2),
        target: sanitizeVec3(msg.target, 140),
      },
      player.id
    );
    return;
  }

  if (msg.type === 'dragon_fire') {
    if ((room.phase !== 'active' && room.phase !== 'waiting') || player.hp <= 0) return;
    if (!room.settings.allowDragonFlight) return;
    if ((player.extraStatuses.silenced ?? 0) > now) return;
    if (player.dragonUntil < now || now - player.lastDragonFireAt < 280) return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    player.lastDragonFireAt = now;
    triggerStaticDischargeIfReady(room, player, now);

    player.activeCasts.set(msg.castId, {
      castId: msg.castId,
      rule: DRAGON_FIRE_RULE,
      castAt: now,
      hits: 0,
      lastHitAt: 0,
    });

    broadcastRoom(
      room,
      {
        type: 'remote:dragon_fire',
        casterId: player.id,
        castId: msg.castId,
        origin: sanitizeVec3(msg.origin, 72),
        dir: sanitizeVec3(msg.dir, 2),
      },
      player.id
    );
    return;
  }

  if (msg.type === 'reflect_cast') {
    if (room.phase !== 'active' || player.hp <= 0) return;
    if (player.shieldUntil < now - 1000) return;
    if (now - player.lastReflectAt < 100) return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    player.lastReflectAt = now;

    const dmg = Math.round(clampFinite(msg.dmgHint, 15, 70, 35));
    const hitKind = msg.hitKind || 'light';

    player.activeCasts.set(msg.castId, {
      castId: msg.castId,
      rule: {
        name: 'Reflected spell',
        baseDmg: dmg,
        maxHits: 1,
        minHitIntervalMs: 0,
        windowMs: 4500,
        hitKind,
        color: '#34d399',
      },
      castAt: now,
      hits: 0,
      lastHitAt: 0,
    });

    broadcastRoom(
      room,
      {
        type: 'remote:reflect',
        casterId: player.id,
        castId: msg.castId,
        origin: sanitizeVec3(msg.origin, 72),
        dir: sanitizeVec3(msg.dir, 2),
        dmg,
        hitKind,
      },
      player.id
    );
    return;
  }

  if (msg.type === 'swap_teleport') {
    if (room.phase !== 'active' || player.hp <= 0) return;
    if (typeof msg.castId !== 'string') return;
    const cast = player.activeCasts.get(msg.castId);
    if (!cast || cast.rule.name !== 'Dimensional Swap' || cast.swapUsed) return;
    if (now - cast.castAt > cast.rule.windowMs) return;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y) || !Number.isFinite(msg.z)) return;
    cast.swapUsed = true;
    const prevA = { x: player.x, y: player.y, z: player.z };
    const clamped = clampOpenWorldPosition(msg.x, msg.z, OPEN_WORLD_RADIUS);
    const destY = Math.max(0, Math.min(10, msg.y < 1.1 ? 0 : msg.y - 0.5));
    const resolved = resolveCylinderCollisions(clamped.x, destY, clamped.z);
    player.x = resolved.x;
    player.y = destY;
    player.z = resolved.z;
    player.dragonFlying = false;
    broadcastRoom(room, {
      type: 'combat:swap',
      aId: player.id,
      aPos: { x: player.x, y: player.y, z: player.z },
      bId: player.id,
      bPos: prevA,
      mode: 'blink',
    });
    return;
  }

  if (msg.type === 'hit_claim') {
    if (room.phase !== 'active' || player.hp <= 0) return;
    if (typeof msg.castId !== 'string' || msg.castId.length < 3 || msg.castId.length > 64) return;
    const target = resolveHitTarget(room, player, typeof msg.targetId === 'string' ? msg.targetId : undefined);
    if (!target) return;

    let cast = player.activeCasts.get(msg.castId);
    if (!cast && (msg.castId.startsWith('beam_') || msg.castId.startsWith('mbeam_')) && player.beamActive) {
      const isMeteoric = msg.castId.startsWith('mbeam_') || player.beamSpell === 'Meteoric';
      cast = {
        castId: msg.castId,
        rule: COMBO_RULES[isMeteoric ? 'water+earth+wind+light+dark' : 'water+wind+light'],
        castAt: now,
        hits: 0,
        lastHitAt: 0,
      };
      player.activeCasts.set(msg.castId, cast);
    }
    if (!cast) return;
    if (cast.pendingFire) return;
    if (now - cast.castAt > cast.rule.windowMs) return;
    // In 2v2, allow AOE spells to strike up to maxHits * 2 targets if they actually hit different players
    const hitCap = room.mode === '2v2' ? cast.rule.maxHits * 2 : cast.rule.maxHits;
    if (cast.hits >= hitCap) return;
    if (cast.rule.minHitIntervalMs > 0 && now - cast.lastHitAt < cast.rule.minHitIntervalMs && room.mode === '1v1') return;

    cast.hits += 1;
    cast.lastHitAt = now;

    if (cast.rule.name === 'Grave hands') {
      target.boundUntil = now + 2600;
      broadcastRoom(room, { type: 'combat:bound', targetId: target.id, untilMs: target.boundUntil });
      if (Math.random() <= STATUS_META.corrupted.procChance) {
        setPlayerStatus(room, target, 'corrupted', 5500, now, player.id);
      }
      return;
    }

    if (cast.rule.name === 'Smoke screen') {
      if (Math.random() <= STATUS_META.choked.procChance * 0.55) {
        setPlayerStatus(room, target, 'choked', 4000, now, player.id);
      }
      return;
    }

    if (cast.rule.name === 'Time dilation') {
      if (Math.random() <= STATUS_META.temporalSlow.procChance * 0.55) {
        setPlayerStatus(room, target, 'temporalSlow', 3500, now, player.id);
      }
      return;
    }

    let dmg = cast.rule.baseDmg;
    if (cast.rule.name === 'Ice spike') {
      dmg = msg.dmgHint && msg.dmgHint >= 25 ? 40 : 12;
    } else if (cast.rule.name === 'Wind burst') {
      dmg = msg.dmgHint && msg.dmgHint >= 45 ? 60 : 30;
    } else if (cast.rule.name === 'Chain lightning') {
      dmg = msg.dmgHint && msg.dmgHint >= 42 ? 45 : 35;
    } else if (cast.rule.name === 'Water orb') {
      dmg = Math.round(clampFinite(msg.dmgHint, 14, 28, cast.rule.baseDmg));
    }

    let dmgLabel: string | undefined;
    if (cast.rule.hitKind === 'fire' && now < player.wetUntil && dmg > 0) {
      dmg = Math.max(1, Math.round(dmg * 0.82));
      dmgLabel = 'WET -18%';
    }

    if (dmg >= 6) {
      let mult = 1;
      if ((target.extraStatuses.brittle ?? 0) > now) {
        mult *= 1.25;
        dmgLabel = dmgLabel || 'ARMOR BREAK!';
      }
      if ((target.extraStatuses.melt ?? 0) > now) {
        mult *= 1.2;
        dmgLabel = dmgLabel || 'MELTED!';
      }
      if ((target.extraStatuses.weighted ?? 0) > now && cast.rule.hitKind === 'rock') {
        mult *= 1.25;
        dmgLabel = 'GRAVITY CRUSH!';
      }
      if ((target.extraStatuses.sear ?? 0) > now && (cast.rule.hitKind === 'light' || cast.rule.hitKind === 'fire')) {
        mult *= 1.2;
        dmgLabel = dmgLabel || 'SEARED +20%!';
      }
      if ((target.extraStatuses.staggered ?? 0) > now) {
        mult *= 1.3;
        target.extraStatuses.staggered = 0;
        broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'staggered', untilMs: 0 });
        dmgLabel = 'STAGGER CRUSH!';
      }
      dmg = Math.round(dmg * mult);
    }

    // Elemental combos
    const isLightningSpell =
      cast.rule.name === 'Lightning strike' ||
      cast.rule.name === 'Chain lightning' ||
      cast.rule.name === 'Thunderstorm Monolith' ||
      cast.rule.name === 'Stormcrown Singularity';
    const isFireSpell =
      cast.rule.hitKind === 'fire' &&
      (cast.rule.name === 'Fireball' ||
        cast.rule.name === 'Solar flare' ||
        cast.rule.name === 'Flame tornado' ||
        cast.rule.name === 'Inferno Drive' ||
        cast.rule.name === 'Crimson Hellfire Meteor' ||
        cast.rule.name === 'Solar Cataclysm' ||
        cast.rule.name === 'Magma Colossus' ||
        cast.rule.name === 'Fire dragon');
    const isWaterSpell =
      cast.rule.hitKind === 'water' || cast.rule.name === 'Steam attack';
    const isRockOrWindSpell =
      cast.rule.hitKind === 'rock' || cast.rule.name === 'Wind burst' || cast.rule.name === 'Tempest Oblivion';

    if (isLightningSpell && (target.extraStatuses.bogged ?? 0) > now) {
      target.extraStatuses.bogged = 0;
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'bogged', untilMs: 0 });
      dmg += 16;
      setPlayerStatus(room, target, 'shock', 1400, now, player.id);
      dmgLabel = 'CONDUCTIVE QUAGMIRE!';
    }
    if (isLightningSpell && target.wetUntil > now) {
      target.wetUntil = Math.max(0, target.wetUntil - 3500);
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'wet', untilMs: target.wetUntil });
      dmg += 18;
      dmgLabel = 'ELECTRO-SURGE!';
    }
    if (isFireSpell && (target.extraStatuses.rooted ?? 0) > now) {
      target.extraStatuses.rooted = 0;
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'rooted', untilMs: 0 });
      dmg += 16;
      setPlayerStatus(room, target, 'burn', 6000, now, player.id);
      dmgLabel = 'WILDFIRE!';
    }
    if ((isFireSpell && target.wetUntil > now) || (isWaterSpell && target.burnUntil > now)) {
      target.wetUntil = 0;
      target.burnUntil = 0;
      target.burnNextTick = 0;
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'wet', untilMs: 0 });
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'burn', untilMs: 0 });
      setPlayerStatus(room, target, 'blind', 2000, now, player.id);
      dmg += 14;
      dmgLabel = 'STEAM BURST!';
    }
    if (isRockOrWindSpell && (target.extraStatuses.frostbitten ?? 0) > now) {
      target.extraStatuses.frostbitten = 0;
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'frostbitten', untilMs: 0 });
      dmg += 24;
      dmgLabel = 'FROSTBITE SHATTER!';
    }
    if ((target.extraStatuses.chill ?? 0) > now && cast.rule.hitKind === 'rock') {
      target.extraStatuses.chill = 0;
      broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'chill', untilMs: 0 });
      dmg += 22;
      dmgLabel = 'SHATTER!';
    }

    if ((target.extraStatuses.cursed ?? 0) > now && dmg > 0) {
      target.cursedStoredDmg = Math.min(45, target.cursedStoredDmg + Math.round(dmg * 0.25));
      target.cursedAttackerId = player.id;
    }

    if (dmg > 0) {
      dmg = computeRoomScaledDamage(dmg, room.settings.damageScale);
    }

    target.hp = Math.max(0, target.hp - dmg);
    target.lastAttackerId = player.id;
    if (target.hp <= 0) {
      target.beamActive = false;
      target.charging = false;
      target.dragonFlying = false;
    }

    const applyStatuses = (list: Array<[StatusEffectKey, number]>, chanceScale = 1) => {
      for (const [eff, dur] of list) {
        if (Math.random() > Math.min(1, STATUS_META[eff].procChance * chanceScale)) continue;
        if (eff === 'sear' && (target.extraStatuses.sear ?? 0) > now && now >= target.searDetonateCdUntil) {
          target.searDetonateCdUntil = now + 1800;
          const detDmg = computeRoomScaledDamage(14, room.settings.damageScale);
          target.hp = Math.max(0, target.hp - detDmg);
          dmg += detDmg;
          dmgLabel = 'SOLAR DETONATION!';
        }
        setPlayerStatus(room, target, eff, dur, now, player.id);
      }
    };

    if (cast.hits === 1) {
      if (
        cast.rule.name === 'Abyssal chains' ||
        cast.rule.name === 'Tectonic Titan' ||
        cast.rule.name === 'Frozen Void Prison' ||
        cast.rule.name === 'Abyssal Gatekeeper' ||
        cast.rule.name === 'Chrono Collapse' ||
        cast.rule.name === 'Bloodmoon Oblivion'
      ) {
        target.boundUntil = now + (cast.rule.name === 'Bloodmoon Oblivion' ? 2400 : 3000);
        broadcastRoom(room, { type: 'combat:bound', targetId: target.id, untilMs: target.boundUntil });
        dmgLabel = dmgLabel || (cast.rule.name === 'Frozen Void Prison' ? 'FROZEN!' : 'BOUND!');
      }

      const name = cast.rule.name;
      if (name === 'Dimensional Swap' && !cast.swapUsed) {
        cast.swapUsed = true;
        const prevA = { x: player.x, y: player.y, z: player.z };
        const prevB = { x: target.x, y: target.y, z: target.z };
        const clampedA = clampOpenWorldPosition(prevB.x, prevB.z, OPEN_WORLD_RADIUS);
        const colA = resolveCylinderCollisions(clampedA.x, Math.max(0, prevB.y), clampedA.z);
        const clampedB = clampOpenWorldPosition(prevA.x, prevA.z, OPEN_WORLD_RADIUS);
        const colB = resolveCylinderCollisions(clampedB.x, Math.max(0, prevA.y), clampedB.z);
        player.x = colA.x;
        player.y = Math.max(0, prevB.y);
        player.z = colA.z;
        target.x = colB.x;
        target.y = Math.max(0, prevA.y);
        target.z = colB.z;
        player.dragonFlying = false;
        target.dragonFlying = false;
        broadcastRoom(room, {
          type: 'combat:swap',
          aId: player.id,
          aPos: { x: player.x, y: player.y, z: player.z },
          bId: target.id,
          bPos: { x: target.x, y: target.y, z: target.z },
          mode: 'swap',
        });
        applyStatuses([['disoriented', 3500], ['marked', 5000]]);
        dmgLabel = dmgLabel || 'DIMENSIONAL SWAP!';
      } else if (name === 'Magma Proximity Mines') {
        applyStatuses([['burn', 5000], ['melt', 4500]]);
      } else if (name === 'Returning Void Chakram') {
        applyStatuses([['bleed', 5000], ['wet', 5500]]);
      } else if (name === 'Water orb' || name === 'Tsunami wave' || name === 'Leviathan Abyss') {
        applyStatuses([['wet', 8000]]);
      } else if (name === 'Dark orb') {
        applyStatuses([['blind', 4000], ['corrupted', 6000]]);
      } else if (name === 'Steam attack') {
        applyStatuses([['wet', 6000], ['choked', 4000]]);
      } else if (name === 'Mud attack') {
        applyStatuses([['bogged', 5500]]);
      } else if (name === 'Flame tornado') {
        applyStatuses([['burn', 5000], ['magnetized', 5000]]);
      } else if (name === 'Spike field') {
        applyStatuses([['brittle', 5000], ['staggered', 2200]]);
      } else if (name === 'Rock drill' || name === 'Stone shot') {
        applyStatuses([['brittle', 5500], ['staggered', 2200]]);
      } else if (name === 'Lightning strike' || name === 'Chain lightning') {
        applyStatuses([['shock', 1300], ['staticCharge', 6000]]);
      } else if (name === 'Wind burst') {
        applyStatuses([['disoriented', 4000]]);
      } else if (name === 'Tree root attack') {
        applyStatuses([['rooted', 4000]]);
      } else if (name === 'Ice spike') {
        applyStatuses([['chill', 5000], ['frostbitten', 5000]]);
      } else if (name === 'Fire dragon') {
        applyStatuses([['burn', 5000], ['melt', 5000]]);
      } else if (name === 'Solar flare') {
        applyStatuses([['burn', 5000], ['sear', 5500]]);
      } else if (name === 'Sunburst') {
        applyStatuses([['blind', 3500], ['disoriented', 4000]]);
      } else if (name === 'Void gale') {
        applyStatuses([['bleed', 5000], ['marked', 6000]]);
      } else if (name === 'Soul drain' || name === 'Arcane siphon') {
        applyStatuses([['soulbrand', 6000]]);
      } else if (name === 'Small black hole') {
        applyStatuses([['weighted', 5500], ['magnetized', 5000]]);
      } else if (name === 'Radiant beam') {
        applyStatuses([['blind', 3500], ['sear', 5000]]);
      } else if (name === 'Meteoric') {
        applyStatuses([['blind', 4000], ['brittle', 5500], ['cursed', 5000]]);
      } else if (name === 'Gate of blades' || name === 'Judgment of the Thousand Swords') {
        applyStatuses([['marked', 6000], ['staggered', 2000]]);
      } else if (name === 'Supernova') {
        applyStatuses([['sear', 6000], ['blind', 4000]]);
      } else if (name === 'Abyssal chains') {
        applyStatuses([['cursed', 5500]]);
      } else if (name === 'Gravity slam') {
        applyStatuses([['brittle', 5500], ['weighted', 5500]]);
      } else if (name === 'Void cataclysm') {
        applyStatuses([['burn', 5000], ['cursed', 5500]]);
      } else if (name === 'Inferno Drive') {
        applyStatuses([['burn', 5500], ['melt', 6000], ['blind', 2500]], 1.25);
      } else if (name === 'Tectonic Titan') {
        applyStatuses([['brittle', 5500], ['rooted', 4500]], 1.25);
      } else if (name === 'Tempest Oblivion') {
        applyStatuses([['disoriented', 5000]], 1.25);
      } else if (name === 'Seraphic Judgment') {
        applyStatuses([['blind', 4500], ['sear', 6000]], 1.25);
      } else if (name === 'Eclipse Requiem') {
        applyStatuses([['bleed', 5500], ['silenced', 4000]], 1.25);
      } else if (name === 'Primordial Rift') {
        applyStatuses([['burn', 5500], ['bleed', 5500], ['disrupted', 4000]], 1.25);
      } else if (name === 'Astral Convergence') {
        applyStatuses([['magnetized', 6000], ['sear', 5500]], 1.25);
      } else if (name === 'Crimson Hellfire Meteor') {
        applyStatuses([['burn', 5500], ['weighted', 5500]], 1.25);
      } else if (name === 'Frozen Void Prison') {
        applyStatuses([['chill', 6000], ['frostbitten', 5500]], 1.25);
      } else if (name === 'Thunderstorm Monolith' || name === 'Stormcrown Singularity') {
        applyStatuses([['shock', 2200], ['staticCharge', 7000], ...(name === 'Stormcrown Singularity' ? ([['disrupted', 4000]] as Array<[StatusEffectKey, number]>) : [])], 1.25);
      } else if (name === 'Solar Cataclysm') {
        applyStatuses([['burn', 5500], ['blind', 4000], ['sear', 6000]], 1.25);
      } else if (name === 'Maelstrom Calamity') {
        applyStatuses([['wet', 8000], ['blind', 4000], ['bogged', 5500]], 1.25);
      } else if (name === 'Abyssal Gatekeeper') {
        applyStatuses([['brittle', 5500], ['silenced', 4000]], 1.25);
      } else if (name === 'Chrono Collapse') {
        applyStatuses([['temporalSlow', 5500]], 1.25);
      } else if (name === 'Magma Colossus') {
        applyStatuses([['burn', 5500], ['brittle', 5500], ['melt', 6000]], 1.25);
      } else if (name === 'Frostfang Cataclysm') {
        applyStatuses([['wet', 8000], ['chill', 6000], ['frostbitten', 5500]], 1.25);
      } else if (name === 'Bloodmoon Oblivion') {
        applyStatuses([['bleed', 5500], ['soulbrand', 6000], ['corrupted', 6000]], 1.25);
      } else if (name === 'Meteor shower') {
        applyStatuses([['burn', 5000]]);
      } else if (name === 'Ritual of the Pyre') {
        applyStatuses([['burn', 5000], ['melt', 4500]], 1.35);
      } else if (name === 'Ritual of the Tides') {
        applyStatuses([['wet', 6000], ['frostbitten', 4000]], 1.35);
      } else if (name === 'Ritual of the Bastion') {
        applyStatuses([['brittle', 5000], ['staggered', 4000]], 1.35);
      } else if (name === 'Ritual of the Gale') {
        applyStatuses([['choked', 4500], ['disrupted', 4000]], 1.35);
      } else if (name === 'Ritual of Dawn') {
        applyStatuses([['sear', 5000], ['blind', 3500]], 1.35);
      } else if (name === 'Ritual of the Eclipse') {
        applyStatuses([['cursed', 5500], ['corrupted', 5000], ['blind', 3500]], 1.35);
      }
    }

    broadcastRoom(room, {
      type: 'combat:damage',
      attackerId: player.id,
      targetId: target.id,
      dmg,
      targetHp: target.hp,
      targetMaxHp: target.maxHp,
      hitKind: cast.rule.hitKind,
      color: cast.rule.color,
      spellName: cast.rule.name,
      label: dmgLabel,
    });

    const applyHealToAttacker = (rawHeal: number) => {
      if (rawHeal <= 0 || player.hp <= 0) return;
      const isCorrupted = (player.extraStatuses.corrupted ?? 0) > now;
      const effHeal = isCorrupted ? Math.max(1, Math.round(rawHeal * 0.5)) : rawHeal;
      const prevHp = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + effHeal);
      const healed = Math.max(0, Math.round(player.hp - prevHp));
      broadcastRoom(room, {
        type: 'combat:heal',
        playerId: player.id,
        amount: healed > 0 ? healed : effHeal,
        hp: player.hp,
        maxHp: player.maxHp,
      });
      if (isCorrupted) {
        const backDmg = 6;
        player.hp = Math.max(1, player.hp - backDmg);
        broadcastRoom(room, {
          type: 'combat:damage',
          attackerId: target.id,
          targetId: player.id,
          dmg: backDmg,
          targetHp: player.hp,
          targetMaxHp: player.maxHp,
          hitKind: 'default',
          color: '#a855f7',
          spellName: 'Corruption',
          label: 'CORRUPTED -50%',
        });
      }
    };

    if (cast.rule.healAmount && cast.rule.healAmount > 0 && player.hp > 0) {
      applyHealToAttacker(cast.rule.healAmount);
    }
    if ((target.extraStatuses.soulbrand ?? 0) > now && dmg > 0 && player.hp > 0) {
      applyHealToAttacker(Math.min(14, Math.max(2, Math.round(dmg * 0.15))));
    }

    if (target.hp <= 0 && !hasAlivePlayersOnTeam(room, target.team)) {
      concludeRoundOrMatch(room, player.id, player.team, cast.rule.name);
    }
    return;
  }

  if (msg.type === 'rematch') {
    const maxP = getMaxPlayers(room.mode);
    if (room.phase !== 'ended' || room.players.size < maxP) return;
    player.rematchReady = true;
    const readyIds = Array.from(room.players.values())
      .filter((p) => p.rematchReady)
      .map((p) => p.id);
    broadcastRoom(room, { type: 'rematch:status', readyIds });
    if (readyIds.length === maxP) {
      room.roundNumber = 1;
      room.teamScores = [0, 0];
      startCountdown(room);
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (req, res) => {
    const modeFilter = req.query.mode === '2v2' ? '2v2' : req.query.mode === '1v1' ? '1v1' : null;
    const open = Array.from(rooms.values())
      .filter((r) => {
        const maxP = getMaxPlayers(r.mode);
        if (!r.isPublic || r.phase !== 'waiting' || r.players.size >= maxP) return false;
        if (modeFilter && r.mode !== modeFilter) return false;
        return true;
      })
      .slice(0, 12)
      .map((r) => {
        const host = Array.from(r.players.values())[0];
        return {
          code: r.code,
          mode: r.mode,
          hostName: host ? host.name : 'Mage',
          roomName: r.settings.roomName,
          settings: r.settings,
          playerCount: r.players.size,
          maxPlayers: getMaxPlayers(r.mode),
        };
      });
    res.json({ rooms: open });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  wss.on('connection', (ws: WebSocket) => {
    (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
    ws.on('pong', () => {
      (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
    });
    ws.on('message', (data) => {
      handleClientMessage(ws, data.toString());
    });
    ws.on('close', () => {
      removePlayerFromRoom(ws);
    });
    ws.on('error', () => {
      removePlayerFromRoom(ws);
    });
  });

  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      pathname = reqUrl.pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const c = client as WebSocket & { isAlive?: boolean };
      if (c.isAlive === false) {
        c.terminate();
        continue;
      }
      c.isAlive = false;
      c.ping();
    }
  }, 25000);

  const dotInterval = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.phase !== 'active' || room.players.size < 2) continue;
      for (const target of room.players.values()) {
        if (target.hp <= 0) continue;
        const attacker = findAttackerForTarget(room, target);
        if (!attacker) continue;

        if (target.bleedUntil > now && now >= target.bleedNextTick) {
          target.bleedNextTick = now + 1000;
          const dotDmg = computeRoomScaledDamage(4, room.settings.damageScale);
          target.hp = Math.max(0, target.hp - dotDmg);
          if (target.hp <= 0) {
            target.beamActive = false;
            target.charging = false;
            target.dragonFlying = false;
          }
          broadcastRoom(room, {
            type: 'combat:damage',
            attackerId: attacker.id,
            targetId: target.id,
            dmg: dotDmg,
            targetHp: target.hp,
            targetMaxHp: target.maxHp,
            hitKind: 'default',
            color: '#ef4444',
            spellName: 'Bleeding',
            label: 'BLEED',
          });
          if (target.hp <= 0 && !hasAlivePlayersOnTeam(room, target.team)) {
            concludeRoundOrMatch(room, attacker.id, attacker.team, 'Bleeding');
            break;
          }
        }

        if (target.burnUntil > now && now >= target.burnNextTick) {
          target.burnNextTick = now + 900;
          const dotDmg = computeRoomScaledDamage(5, room.settings.damageScale);
          target.hp = Math.max(0, target.hp - dotDmg);
          if (target.hp <= 0) {
            target.beamActive = false;
            target.charging = false;
            target.dragonFlying = false;
          }
          broadcastRoom(room, {
            type: 'combat:damage',
            attackerId: attacker.id,
            targetId: target.id,
            dmg: dotDmg,
            targetHp: target.hp,
            targetMaxHp: target.maxHp,
            hitKind: 'fire',
            color: '#f97316',
            spellName: 'Burn',
            label: 'BURN',
          });
          if (target.hp <= 0 && !hasAlivePlayersOnTeam(room, target.team)) {
            concludeRoundOrMatch(room, attacker.id, attacker.team, 'Burn');
            break;
          }
        }

        if (target.shieldUntil > now && (target.extraStatuses.melt ?? 0) > now) {
          target.shieldUntil = Math.max(now, target.shieldUntil - 250);
        }

        if (target.cursedUntil > 0 && now >= target.cursedUntil) {
          target.cursedUntil = 0;
          target.extraStatuses.cursed = 0;
          broadcastRoom(room, { type: 'combat:status', targetId: target.id, effect: 'cursed', untilMs: 0 });
          const stored = target.cursedStoredDmg;
          target.cursedStoredDmg = 0;
          const curseCaster = (target.cursedAttackerId ? room.players.get(target.cursedAttackerId) : undefined) || attacker;
          target.cursedAttackerId = null;
          if (stored > 0 && curseCaster) {
            const rupDmg = Math.min(45, Math.max(10, stored));
            target.hp = Math.max(0, target.hp - rupDmg);
            if (target.hp <= 0) {
              target.beamActive = false;
              target.charging = false;
              target.dragonFlying = false;
            }
            broadcastRoom(room, {
              type: 'combat:damage',
              attackerId: curseCaster.id,
              targetId: target.id,
              dmg: rupDmg,
              targetHp: target.hp,
              targetMaxHp: target.maxHp,
              hitKind: 'default',
              color: '#c084fc',
              spellName: 'Void Rupture',
              label: 'VOID RUPTURE!',
            });
            if (target.hp <= 0 && !hasAlivePlayersOnTeam(room, target.team)) {
              concludeRoundOrMatch(room, curseCaster.id, curseCaster.team, 'Void Rupture');
              break;
            }
          }
        }
      }
    }
  }, 250);

  server.on('close', () => {
    clearInterval(heartbeatInterval);
    clearInterval(dotInterval);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sigil Duel server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
