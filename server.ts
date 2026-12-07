import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { getCharacterById } from './src/data/characters';
import { groundHeightAt } from './src/data/worldData';
import { COMBO_TIMEOUT_MS, getComboMultiplier } from './src/game/combo';
import type {
  AnimState,
  ChatMessage,
  CombatEvent,
  DamageEvent,
  ElementType,
  EnemySnapshot,
  RemotePlayerSnapshot,
  RoomMember,
  RoomSummary,
} from './src/types/game';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerEnemy extends EnemySnapshot {
  homeX: number;
  homeZ: number;
  atk: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  windupTimer: number;
  cooldownTimer: number;
  respawnTimer: number;
  expReward: number;
  shardReward: number;
}

interface ConnectedPlayer {
  id: string;
  name: string;
  ws: WebSocket;
  roomId: string | null;
  characterId: string;
  ready: boolean;
  level: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  animState: AnimState;
  hp: number;
  maxHp: number;
  comboCount: number;
  lastComboHitAt: number;
  lastEmote?: string;
  lastEmoteAt?: number;
}

interface GameRoom {
  id: string;
  name: string;
  isPrivate: boolean;
  password: string;
  leaderId: string;
  status: 'lobby' | 'playing';
  memberIds: string[];
  enemies: ServerEnemy[];
  chat: ChatMessage[];
}

const players = new Map<string, ConnectedPlayer>();
const rooms = new Map<string, GameRoom>();

function generateId(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function createInitialEnemies(): ServerEnemy[] {
  const specs: Array<{
    id: string;
    name: string;
    region: ServerEnemy['region'];
    isBoss: boolean;
    element: ElementType;
    x: number;
    z: number;
    hp: number;
    atk: number;
    level: number;
    scale: number;
    expReward: number;
    shardReward: number;
  }> = [
    // Elarion
    { id: 'e_el_1', name: 'Corrupted Dryad', region: 'Elarion', isBoss: false, element: 'Wind', x: 78, z: -12, hp: 420, atk: 28, level: 4, scale: 1.0, expReward: 65, shardReward: 15 },
    { id: 'e_el_2', name: 'Bramble Sentinel', region: 'Elarion', isBoss: false, element: 'Earth', x: 96, z: 18, hp: 520, atk: 34, level: 5, scale: 1.15, expReward: 75, shardReward: 18 },
    { id: 'e_el_3', name: 'Moss Stalker', region: 'Elarion', isBoss: false, element: 'Wind', x: 112, z: -26, hp: 460, atk: 30, level: 5, scale: 1.0, expReward: 70, shardReward: 16 },
    { id: 'boss_elarion', name: 'Sylvan Colossus', region: 'Elarion', isBoss: true, element: 'Earth', x: 135, z: 0, hp: 2800, atk: 65, level: 10, scale: 2.3, expReward: 380, shardReward: 120 },

    // Frostveil
    { id: 'e_fr_1', name: 'Glacial Wraith', region: 'Frostveil', isBoss: false, element: 'Ice', x: 52, z: 82, hp: 620, atk: 42, level: 8, scale: 1.05, expReward: 95, shardReward: 22 },
    { id: 'e_fr_2', name: 'Frostfang Stalker', region: 'Frostveil', isBoss: false, element: 'Ice', x: 76, z: 98, hp: 680, atk: 46, level: 9, scale: 1.1, expReward: 105, shardReward: 24 },
    { id: 'e_fr_3', name: 'Crystal Golem', region: 'Frostveil', isBoss: false, element: 'Ice', x: 44, z: 112, hp: 780, atk: 50, level: 10, scale: 1.25, expReward: 115, shardReward: 28 },
    { id: 'boss_frostveil', name: 'Glacial Leviathan', region: 'Frostveil', isBoss: true, element: 'Ice', x: 68, z: 118, hp: 3600, atk: 82, level: 14, scale: 2.4, expReward: 480, shardReward: 150 },

    // Solmara
    { id: 'e_so_1', name: 'Dune Scarab', region: 'Solmara', isBoss: false, element: 'Fire', x: -54, z: 80, hp: 720, atk: 48, level: 10, scale: 1.05, expReward: 110, shardReward: 26 },
    { id: 'e_so_2', name: 'Ember Jackal', region: 'Solmara', isBoss: false, element: 'Fire', x: -78, z: 96, hp: 760, atk: 52, level: 11, scale: 1.1, expReward: 120, shardReward: 28 },
    { id: 'e_so_3', name: 'Sunforged Automaton', region: 'Solmara', isBoss: false, element: 'Earth', x: -46, z: 116, hp: 890, atk: 56, level: 12, scale: 1.25, expReward: 135, shardReward: 32 },
    { id: 'boss_solmara', name: 'Solaris Sphinx', region: 'Solmara', isBoss: true, element: 'Fire', x: -68, z: 118, hp: 4100, atk: 92, level: 16, scale: 2.45, expReward: 560, shardReward: 180 },

    // Aetheris
    { id: 'e_ae_1', name: 'Gale Construct', region: 'Aetheris', isBoss: false, element: 'Wind', x: -88, z: -18, hp: 820, atk: 54, level: 12, scale: 1.1, expReward: 130, shardReward: 30 },
    { id: 'e_ae_2', name: 'Skyward Seraph', region: 'Aetheris', isBoss: false, element: 'Light', x: -108, z: 22, hp: 880, atk: 58, level: 13, scale: 1.15, expReward: 145, shardReward: 34 },
    { id: 'boss_aetheris', name: 'Celestial Arch-Automaton', region: 'Aetheris', isBoss: true, element: 'Light', x: -135, z: 0, hp: 4600, atk: 98, level: 18, scale: 2.5, expReward: 650, shardReward: 210 },

    // Thalassia
    { id: 'e_th_1', name: 'Coral Marauder', region: 'Thalassia', isBoss: false, element: 'Water', x: -56, z: -84, hp: 740, atk: 49, level: 11, scale: 1.1, expReward: 115, shardReward: 27 },
    { id: 'e_th_2', name: 'Tide Serpent', region: 'Thalassia', isBoss: false, element: 'Water', x: -82, z: -96, hp: 810, atk: 54, level: 12, scale: 1.2, expReward: 130, shardReward: 30 },
    { id: 'boss_thalassia', name: 'Abyssal Kraken', region: 'Thalassia', isBoss: true, element: 'Water', x: -68, z: -118, hp: 4200, atk: 90, level: 16, scale: 2.45, expReward: 580, shardReward: 185 },

    // Nocthyr
    { id: 'e_no_1', name: 'Obsidian Reaver', region: 'Nocthyr', isBoss: false, element: 'Lightning', x: 54, z: -86, hp: 960, atk: 66, level: 15, scale: 1.15, expReward: 170, shardReward: 40 },
    { id: 'e_no_2', name: 'Void Conduit', region: 'Nocthyr', isBoss: false, element: 'Lightning', x: 82, z: -96, hp: 1050, atk: 70, level: 16, scale: 1.2, expReward: 185, shardReward: 44 },
    { id: 'boss_nocthyr', name: 'Eclipse Sovereign', region: 'Nocthyr', isBoss: true, element: 'Lightning', x: 68, z: -118, hp: 5500, atk: 115, level: 20, scale: 2.6, expReward: 820, shardReward: 260 },
  ];

  return specs.map((s) => ({
    ...s,
    homeX: s.x,
    homeZ: s.z,
    y: groundHeightAt(s.x, s.z),
    rotY: Math.atan2(-s.x, -s.z),
    maxHp: s.hp,
    state: 'idle',
    targetPlayerId: null,
    speed: s.isBoss ? 4.4 : 5.2,
    aggroRange: s.isBoss ? 26 : 19,
    attackRange: s.isBoss ? 5.2 : 3.0,
    windupTimer: 0,
    cooldownTimer: 0,
    respawnTimer: 0,
  }));
}

function send(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: GameRoom, payload: unknown, excludeId?: string) {
  for (const memberId of room.memberIds) {
    if (memberId === excludeId) continue;
    const p = players.get(memberId);
    if (p) send(p.ws, payload);
  }
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const r of rooms.values()) {
    if (r.isPrivate) continue;
    const host = players.get(r.leaderId);
    list.push({
      id: r.id,
      name: r.name,
      isPrivate: r.isPrivate,
      hasPassword: r.password.length > 0,
      hostName: host?.name ?? 'Traveler',
      memberCount: r.memberIds.length,
      maxMembers: 4,
      status: r.status,
    });
  }
  return list;
}

function broadcastRoomsList() {
  const summary = getRoomSummaries();
  for (const p of players.values()) {
    if (!p.roomId) {
      send(p.ws, { type: 'rooms:list', rooms: summary });
    }
  }
}

function getRoomMembers(room: GameRoom): RoomMember[] {
  return room.memberIds
    .map((id) => players.get(id))
    .filter((p): p is ConnectedPlayer => Boolean(p))
    .map((p) => ({
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      ready: p.ready,
      isLeader: room.leaderId === p.id,
      level: p.level,
      online: true,
    }));
}

function broadcastRoomState(room: GameRoom) {
  broadcastRoom(room, {
    type: 'room:state',
    room: {
      id: room.id,
      name: room.name,
      isPrivate: room.isPrivate,
      hasPassword: room.password.length > 0,
      leaderId: room.leaderId,
      status: room.status,
      members: getRoomMembers(room),
      chat: room.chat.slice(-40),
    },
  });
}

function leaveCurrentRoom(player: ConnectedPlayer) {
  if (!player.roomId) return;
  const room = rooms.get(player.roomId);
  player.roomId = null;
  player.ready = false;
  player.comboCount = 0;
  player.lastComboHitAt = 0;
  if (!room) return;

  room.memberIds = room.memberIds.filter((id) => id !== player.id);
  if (room.memberIds.length === 0) {
    rooms.delete(room.id);
  } else {
    if (room.leaderId === player.id) {
      room.leaderId = room.memberIds[0];
    }
    room.chat.push({
      id: generateId(8),
      senderId: 'system',
      senderName: 'System',
      text: `${player.name} left the party.`,
      type: 'system',
      timestamp: Date.now(),
    });
    broadcastRoomState(room);
  }
  broadcastRoomsList();
}

function toRemotePlayerSnapshot(p: ConnectedPlayer, room: GameRoom): RemotePlayerSnapshot {
  return {
    id: p.id,
    name: p.name,
    characterId: p.characterId,
    x: p.x,
    y: p.y,
    z: p.z,
    rotY: p.rotY,
    animState: p.animState,
    hp: p.hp,
    maxHp: p.maxHp,
    level: p.level,
    isLeader: room.leaderId === p.id,
    lastEmote: p.lastEmote,
    lastEmoteAt: p.lastEmoteAt,
  };
}

function toEnemySnapshot(e: ServerEnemy): EnemySnapshot {
  return {
    id: e.id,
    name: e.name,
    region: e.region,
    isBoss: e.isBoss,
    element: e.element,
    x: e.x,
    y: e.y,
    z: e.z,
    rotY: e.rotY,
    hp: e.hp,
    maxHp: e.maxHp,
    state: e.state,
    targetPlayerId: e.targetPlayerId,
    level: e.level,
    scale: e.scale,
  };
}

function handleCombatAction(
  room: GameRoom,
  attacker: ConnectedPlayer,
  payload: {
    attackType: CombatEvent['attackType'];
    element: ElementType;
    x: number;
    y: number;
    z: number;
    rotY: number;
    atkPower: number;
  }
) {
  const charDef = getCharacterById(attacker.characterId);
  const combatEvt: CombatEvent = {
    id: generateId(8),
    sourcePlayerId: attacker.id,
    characterId: attacker.characterId,
    attackType: payload.attackType,
    element: payload.element,
    x: payload.x,
    y: payload.y,
    z: payload.z,
    rotY: payload.rotY,
  };
  broadcastRoom(room, { type: 'combat:vfx', event: combatEvt });

  const multMap: Record<CombatEvent['attackType'], number> = {
    attack1: 0.9,
    attack2: 1.05,
    attack3: 1.35,
    heavy: 1.65,
    skill: 2.3,
    ultimate: 4.1,
  };
  const rangeMap: Record<CombatEvent['attackType'], number> = {
    attack1: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 14 : 4.8,
    attack2: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 14 : 5.0,
    attack3: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 15 : 5.6,
    heavy: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 16 : 6.2,
    skill: 8.5,
    ultimate: 13.5,
  };

  const range = rangeMap[payload.attackType] ?? 5;
  const dmgMult = multMap[payload.attackType] ?? 1;
  const basePower = Math.max(60, Math.min(2500, payload.atkPower || charDef.baseAtk));

  const forwardX = Math.sin(payload.rotY);
  const forwardZ = Math.cos(payload.rotY);

  const now = Date.now();
  if (attacker.comboCount > 0 && now - attacker.lastComboHitAt > COMBO_TIMEOUT_MS) {
    attacker.comboCount = 0;
  }
  let hitsLanded = 0;

  for (const enemy of room.enemies) {
    if (enemy.state === 'dead') continue;
    const dx = enemy.x - payload.x;
    const dz = enemy.z - payload.z;
    const dist = Math.hypot(dx, dz);
    const hitRadius = range + (enemy.isBoss ? 2.4 : 1.0);
    if (dist > hitRadius) continue;

    // Directional check for basic/heavy melee attacks
    if (payload.attackType !== 'skill' && payload.attackType !== 'ultimate' && dist > 1.8) {
      const dot = (dx * forwardX + dz * forwardZ) / (dist || 1);
      if (dot < -0.15) continue;
    }

    hitsLanded += 1;
    attacker.comboCount += 1;
    attacker.lastComboHitAt = now;
    const comboMult = getComboMultiplier(attacker.comboCount);

    const isCrit = Math.random() < (payload.attackType === 'ultimate' ? 0.55 : 0.25);
    const variance = 0.92 + Math.random() * 0.16;
    const amount = Math.round(basePower * dmgMult * comboMult * variance * (isCrit ? 1.65 : 1));

    enemy.hp = Math.max(0, enemy.hp - amount);
    if (!enemy.targetPlayerId) enemy.targetPlayerId = attacker.id;

    const dmgEvt: DamageEvent = {
      id: generateId(8),
      targetId: enemy.id,
      isEnemy: true,
      amount,
      element: payload.element,
      isCrit,
      x: enemy.x,
      y: enemy.y + (enemy.isBoss ? 4.2 : 2.1),
      z: enemy.z,
    };
    broadcastRoom(room, { type: 'combat:damage', event: dmgEvt });

    if (enemy.hp <= 0) {
      enemy.state = 'dead';
      enemy.targetPlayerId = null;
      enemy.respawnTimer = enemy.isBoss ? 45 : 20;
      broadcastRoom(room, {
        type: 'enemy:killed',
        enemyId: enemy.id,
        enemyName: enemy.name,
        region: enemy.region,
        isBoss: enemy.isBoss,
        killerId: attacker.id,
        expReward: enemy.expReward,
        shardReward: enemy.shardReward,
      });
    }
  }

  if (hitsLanded > 0) {
    send(attacker.ws, {
      type: 'combo:update',
      count: attacker.comboCount,
      multiplier: getComboMultiplier(attacker.comboCount),
      durationMs: COMBO_TIMEOUT_MS,
    });
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', rooms: rooms.size, players: players.size });
  });

  wss.on('connection', (ws) => {
    const playerId = 'p_' + generateId(8);
    const player: ConnectedPlayer = {
      id: playerId,
      name: `Traveler_${playerId.slice(-4)}`,
      ws,
      roomId: null,
      characterId: 'aeliana',
      ready: false,
      level: 1,
      x: 0,
      y: groundHeightAt(0, 8),
      z: 8,
      rotY: 0,
      animState: 'idle',
      hp: 1250,
      maxHp: 1250,
      comboCount: 0,
      lastComboHitAt: 0,
    };
    players.set(playerId, player);

    send(ws, {
      type: 'welcome',
      playerId,
      rooms: getRoomSummaries(),
    });

    ws.on('message', (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      switch (msg.type) {
        case 'profile:update': {
          if (typeof msg.name === 'string' && msg.name.trim()) {
            player.name = msg.name.trim().slice(0, 20);
          }
          if (typeof msg.characterId === 'string') {
            player.characterId = getCharacterById(msg.characterId).id;
          }
          if (typeof msg.level === 'number') {
            player.level = Math.max(1, Math.min(99, msg.level));
          }
          if (player.roomId) {
            const room = rooms.get(player.roomId);
            if (room) broadcastRoomState(room);
          }
          break;
        }

        case 'rooms:fetch': {
          send(ws, { type: 'rooms:list', rooms: getRoomSummaries() });
          break;
        }

        case 'room:create': {
          leaveCurrentRoom(player);
          const roomId = generateId(6);
          if (typeof msg.playerName === 'string' && msg.playerName.trim()) {
            player.name = msg.playerName.trim().slice(0, 20);
          }
          if (typeof msg.characterId === 'string') {
            player.characterId = getCharacterById(msg.characterId).id;
          }
          player.ready = true;
          const room: GameRoom = {
            id: roomId,
            name:
              typeof msg.roomName === 'string' && msg.roomName.trim()
                ? msg.roomName.trim().slice(0, 32)
                : `${player.name}'s Expedition`,
            isPrivate: Boolean(msg.isPrivate),
            password: typeof msg.password === 'string' ? msg.password.trim().slice(0, 24) : '',
            leaderId: player.id,
            status: 'lobby',
            memberIds: [player.id],
            enemies: createInitialEnemies(),
            chat: [
              {
                id: generateId(8),
                senderId: 'system',
                senderName: 'System',
                text: `Room ${roomId} created. Share the Room ID to invite allies (1-4 players).`,
                type: 'system',
                timestamp: Date.now(),
              },
            ],
          };
          rooms.set(roomId, room);
          player.roomId = roomId;
          broadcastRoomState(room);
          broadcastRoomsList();
          break;
        }

        case 'room:join': {
          const targetId = String(msg.roomId || '').trim().toUpperCase();
          const room = rooms.get(targetId);
          if (!room) {
            send(ws, { type: 'room:error', message: `Room "${targetId}" was not found.` });
            return;
          }
          if (room.memberIds.length >= 4) {
            send(ws, { type: 'room:error', message: 'Party is already full (4/4 players).' });
            return;
          }
          if (room.password && room.password !== String(msg.password || '').trim()) {
            send(ws, { type: 'room:error', message: 'Incorrect room password.' });
            return;
          }

          leaveCurrentRoom(player);
          if (typeof msg.playerName === 'string' && msg.playerName.trim()) {
            player.name = msg.playerName.trim().slice(0, 20);
          }
          if (typeof msg.characterId === 'string') {
            player.characterId = getCharacterById(msg.characterId).id;
          }
          player.ready = false;
          player.comboCount = 0;
          player.lastComboHitAt = 0;
          player.roomId = room.id;
          room.memberIds.push(player.id);
          room.chat.push({
            id: generateId(8),
            senderId: 'system',
            senderName: 'System',
            text: `${player.name} joined the party.`,
            type: 'system',
            timestamp: Date.now(),
          });

          broadcastRoomState(room);
          broadcastRoomsList();

          // If adventure already running, hot-join straight into the synchronized world!
          if (room.status === 'playing') {
            send(ws, {
              type: 'world:start',
              roomId: room.id,
              players: room.memberIds
                .map((id) => players.get(id))
                .filter((p): p is ConnectedPlayer => Boolean(p))
                .map((p) => toRemotePlayerSnapshot(p, room)),
              enemies: room.enemies.map(toEnemySnapshot),
            });
          }
          break;
        }

        case 'room:leave': {
          leaveCurrentRoom(player);
          send(ws, { type: 'room:left' });
          send(ws, { type: 'rooms:list', rooms: getRoomSummaries() });
          break;
        }

        case 'room:selectCharacter': {
          player.characterId = getCharacterById(String(msg.characterId || '')).id;
          if (player.roomId) {
            const room = rooms.get(player.roomId);
            if (room) broadcastRoomState(room);
          }
          break;
        }

        case 'room:toggleReady': {
          player.ready = !player.ready;
          if (player.roomId) {
            const room = rooms.get(player.roomId);
            if (room) broadcastRoomState(room);
          }
          break;
        }

        case 'room:chat': {
          if (!player.roomId) return;
          const room = rooms.get(player.roomId);
          if (!room) return;
          const text = String(msg.text || '').trim().slice(0, 200);
          if (!text) return;
          const chatMsg: ChatMessage = {
            id: generateId(8),
            senderId: player.id,
            senderName: player.name,
            text,
            type: 'chat',
            timestamp: Date.now(),
          };
          room.chat.push(chatMsg);
          broadcastRoom(room, { type: 'room:chat', message: chatMsg });
          break;
        }

        case 'room:emote': {
          if (!player.roomId) return;
          const room = rooms.get(player.roomId);
          if (!room) return;
          const emote = String(msg.emote || 'Wave').slice(0, 24);
          player.lastEmote = emote;
          player.lastEmoteAt = Date.now();
          const chatMsg: ChatMessage = {
            id: generateId(8),
            senderId: player.id,
            senderName: player.name,
            text: `performed emote: ${emote}`,
            type: 'emote',
            timestamp: Date.now(),
          };
          room.chat.push(chatMsg);
          broadcastRoom(room, { type: 'room:chat', message: chatMsg });
          break;
        }

        case 'room:start': {
          if (!player.roomId) return;
          const room = rooms.get(player.roomId);
          if (!room || room.leaderId !== player.id) return;
          const allReady = room.memberIds.every((id) => {
            const m = players.get(id);
            return id === room.leaderId || (m && m.ready);
          });
          if (!allReady) {
            send(ws, { type: 'room:error', message: 'All party members must be Ready before starting.' });
            return;
          }

          room.status = 'playing';
          room.memberIds.forEach((id, idx) => {
            const m = players.get(id);
            if (m) {
              const angle = (idx / Math.max(1, room.memberIds.length)) * Math.PI * 2;
              m.x = Math.cos(angle) * 5;
              m.z = 8 + Math.sin(angle) * 5;
              m.y = groundHeightAt(m.x, m.z);
              m.comboCount = 0;
              m.lastComboHitAt = 0;
            }
          });
          broadcastRoomState(room);
          broadcastRoomsList();
          broadcastRoom(room, {
            type: 'world:start',
            roomId: room.id,
            players: room.memberIds
              .map((id) => players.get(id))
              .filter((p): p is ConnectedPlayer => Boolean(p))
              .map((p) => toRemotePlayerSnapshot(p, room)),
            enemies: room.enemies.map(toEnemySnapshot),
          });
          break;
        }

        case 'player:state': {
          if (!player.roomId) return;
          const room = rooms.get(player.roomId);
          if (!room || room.status !== 'playing') return;
          if (typeof msg.x === 'number') player.x = msg.x;
          if (typeof msg.y === 'number') player.y = msg.y;
          if (typeof msg.z === 'number') player.z = msg.z;
          if (typeof msg.rotY === 'number') player.rotY = msg.rotY;
          if (typeof msg.animState === 'string') player.animState = msg.animState as AnimState;
          if (typeof msg.hp === 'number') {
            player.hp = msg.hp;
            if (player.hp <= 0) {
              player.comboCount = 0;
              player.lastComboHitAt = 0;
            }
          }
          if (typeof msg.maxHp === 'number') player.maxHp = msg.maxHp;
          if (typeof msg.level === 'number') player.level = msg.level;
          if (typeof msg.characterId === 'string') {
            player.characterId = getCharacterById(msg.characterId).id;
          }
          break;
        }

        case 'combat:action': {
          if (!player.roomId) return;
          const room = rooms.get(player.roomId);
          if (!room || room.status !== 'playing') return;
          handleCombatAction(room, player, msg);
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(player);
      players.delete(playerId);
    });
  });

  // Server-Authoritative 20Hz World Simulation Loop (AI, Co-op Bosses, Sync Broadcast)
  const TICK_DT = 0.05;
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.status !== 'playing' || room.memberIds.length === 0) continue;

      const activePlayers = room.memberIds
        .map((id) => players.get(id))
        .filter((p): p is ConnectedPlayer => Boolean(p));

      for (const enemy of room.enemies) {
        if (enemy.state === 'dead') {
          enemy.respawnTimer -= TICK_DT;
          if (enemy.respawnTimer <= 0) {
            enemy.hp = enemy.maxHp;
            enemy.x = enemy.homeX;
            enemy.z = enemy.homeZ;
            enemy.y = groundHeightAt(enemy.x, enemy.z);
            enemy.state = 'idle';
            enemy.targetPlayerId = null;
          }
          continue;
        }

        if (enemy.cooldownTimer > 0) enemy.cooldownTimer -= TICK_DT;

        // Find nearest alive player within aggro range
        let nearest: ConnectedPlayer | null = null;
        let nearestDist = Infinity;
        for (const p of activePlayers) {
          if (p.hp <= 0) continue;
          const d = Math.hypot(p.x - enemy.x, p.z - enemy.z);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = p;
          }
        }

        const homeDist = Math.hypot(enemy.x - enemy.homeX, enemy.z - enemy.homeZ);

        if (enemy.state === 'windup') {
          enemy.windupTimer -= TICK_DT;
          if (enemy.windupTimer <= 0) {
            enemy.state = 'attack';
            enemy.cooldownTimer = enemy.isBoss ? 1.8 : 2.1;

            // Deal damage to players inside attack AoE
            const hitRadius = enemy.attackRange + (enemy.isBoss ? 1.8 : 0.7);
            for (const p of activePlayers) {
              if (p.hp <= 0) continue;
              const d = Math.hypot(p.x - enemy.x, p.z - enemy.z);
              if (d <= hitRadius && p.animState !== 'dodge') {
                const dmg = Math.round(enemy.atk * (0.9 + Math.random() * 0.2));
                const dmgEvt: DamageEvent = {
                  id: generateId(8),
                  targetId: p.id,
                  isEnemy: false,
                  amount: dmg,
                  element: enemy.element,
                  isCrit: false,
                  x: p.x,
                  y: p.y + 1.9,
                  z: p.z,
                };
                broadcastRoom(room, { type: 'combat:damage', event: dmgEvt });
              }
            }
          }
        } else if (nearest && nearestDist <= enemy.aggroRange && homeDist < 34) {
          enemy.targetPlayerId = nearest.id;
          const dx = nearest.x - enemy.x;
          const dz = nearest.z - enemy.z;
          enemy.rotY = Math.atan2(dx, dz);

          if (nearestDist <= enemy.attackRange && enemy.cooldownTimer <= 0) {
            enemy.state = 'windup';
            enemy.windupTimer = enemy.isBoss ? 0.65 : 0.5;
          } else if (nearestDist > enemy.attackRange * 0.82) {
            enemy.state = 'chase';
            const step = (enemy.speed * TICK_DT) / (nearestDist || 1);
            enemy.x += dx * step;
            enemy.z += dz * step;
            enemy.y = groundHeightAt(enemy.x, enemy.z);
          } else {
            enemy.state = 'idle';
          }
        } else {
          enemy.targetPlayerId = null;
          if (homeDist > 1.5) {
            enemy.state = 'chase';
            const dx = enemy.homeX - enemy.x;
            const dz = enemy.homeZ - enemy.z;
            enemy.rotY = Math.atan2(dx, dz);
            const step = (enemy.speed * 0.75 * TICK_DT) / (homeDist || 1);
            enemy.x += dx * step;
            enemy.z += dz * step;
            enemy.y = groundHeightAt(enemy.x, enemy.z);
          } else {
            enemy.state = 'idle';
          }
        }
      }

      broadcastRoom(room, {
        type: 'world:tick',
        players: activePlayers.map((p) => toRemotePlayerSnapshot(p, room)),
        enemies: room.enemies.map(toEnemySnapshot),
      });
    }
  }, 50);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Aetheria server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Aetheria server:', err);
  process.exit(1);
});
