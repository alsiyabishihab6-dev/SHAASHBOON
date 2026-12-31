import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ChainsAnimState,
  ChainsOnlinePlayerState,
  ChainsRoomStatePayload,
  CharacterAnimState,
  CustomMapDef,
  FpsCustomRoomMode,
  FpsCustomRoomTeam,
  FpsMapId,
  FpsWeaponId,
  JafaritoDifficulty,
  OnlineArenaPlayerState,
  OnlineBossDef,
  OnlineGameMode,
  OnlineRoomStatePayload,
  WorldBiome,
} from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ONLINE_BOSSES: OnlineBossDef[] = [
  {
    id: 'forest_overlord',
    nameAr: 'زعيم الغابة الأعظم',
    titleAr: 'حارس الغابات العتيقة',
    maxHp: 1800,
    rewardCoins: 150,
    biome: 'forest',
    primaryColor: 0x16a34a,
    accentColor: 0xfacc15,
  },
  {
    id: 'volcano_tyrant',
    nameAr: 'عملاق البركان المشتعل',
    titleAr: 'سيد الحمم والصخور',
    maxHp: 3200,
    rewardCoins: 300,
    biome: 'volcanic',
    primaryColor: 0xea580c,
    accentColor: 0xfde047,
  },
  {
    id: 'cosmic_emperor',
    nameAr: 'إمبراطور المجرة السحري',
    titleAr: 'الزعيم الأسطوري النهائي',
    maxHp: 5000,
    rewardCoins: 600,
    biome: 'fantasy',
    primaryColor: 0x7c3aed,
    accentColor: 0x38bdf8,
  },
];

interface RoomPlayerRuntime extends OnlineArenaPlayerState {
  socket: WebSocket;
  vx: number;
  vy: number;
  lastAttackAt: number;
  lastMeleeAt: number;
}

interface BossProjectileRuntime {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface PlayerProjectileRuntime {
  id: number;
  ownerId: string;
  team: 'red' | 'blue' | 'coop';
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  color: number;
  life: number;
}

interface RoomRuntime {
  roomCode: string;
  mode: OnlineGameMode;
  maxPlayers: number;
  biome: WorldBiome;
  boss: OnlineBossDef;
  bossHp: number;
  bossX: number;
  bossY: number;
  bossDir: 1 | -1;
  bossAttackPhase: 'idle' | 'charge' | 'slam' | 'fireballs';
  phaseTimerMs: number;
  nextProjId: number;
  bossProjectiles: BossProjectileRuntime[];
  playerProjectiles: PlayerProjectileRuntime[];
  status: 'waiting' | 'fighting' | 'victory' | 'defeat';
  winnerTeam: 'red' | 'blue' | 'coop' | null;
  players: Map<string, RoomPlayerRuntime>;
  lastTickAt: number;
  roundGeneration: number;
}

const ARENA_FLOOR_Y = 580;
const rooms = new Map<string, RoomRuntime>();

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
}

function sanitizeMode(raw: unknown): OnlineGameMode {
  if (raw === '1v1' || raw === '2v2' || raw === 'coop_boss') return raw;
  return 'coop_boss';
}

function sanitizeText(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[<>]/g, '').slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

function getBossDef(bossId: unknown): OnlineBossDef {
  return ONLINE_BOSSES.find((b) => b.id === bossId) ?? ONLINE_BOSSES[0];
}

function getModeMaxPlayers(mode: OnlineGameMode): number {
  if (mode === '1v1') return 2;
  return 4;
}

function getModeRewardCoins(room: RoomRuntime): number {
  if (room.mode === '1v1') return 120;
  if (room.mode === '2v2') return 180;
  return room.boss.rewardCoins;
}

function getModeTitleAr(room: RoomRuntime): string {
  if (room.mode === '1v1') return 'مواجهة 1 ضد 1 (تحدي الطاقات)';
  if (room.mode === '2v2') return 'تحدي فرق 2 ضد 2';
  return room.boss.nameAr;
}

function serializeRoom(room: RoomRuntime): OnlineRoomStatePayload {
  return {
    roomCode: room.roomCode,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    biome: room.biome,
    bossId: room.boss.id,
    bossNameAr: getModeTitleAr(room),
    bossHp: Math.max(0, Math.round(room.bossHp)),
    bossMaxHp: room.boss.maxHp,
    bossX: Math.round(room.bossX),
    bossY: Math.round(room.bossY),
    bossDir: room.bossDir,
    bossAttackPhase: room.bossAttackPhase,
    bossProjectiles: room.bossProjectiles.map((p) => ({
      id: p.id,
      x: Math.round(p.x),
      y: Math.round(p.y),
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
    })),
    playerProjectiles: room.playerProjectiles.map((p) => ({
      id: p.id,
      ownerId: p.ownerId,
      team: p.team,
      x: Math.round(p.x),
      y: Math.round(p.y),
      color: p.color,
    })),
    status: room.status,
    winnerTeam: room.winnerTeam,
    rewardCoins: getModeRewardCoins(room),
    roundGeneration: room.roundGeneration,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      username: p.username,
      characterId: p.characterId,
      team: p.team,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      facing: p.facing,
      animState: p.animState,
      hp: Math.max(0, Math.round(p.hp)),
      maxHp: p.maxHp,
      damageDealt: Math.round(p.damageDealt),
    })),
  };
}

function broadcastRoom(room: RoomRuntime): void {
  const payload = JSON.stringify({ type: 'room_state', payload: serializeRoom(room) });
  for (const player of room.players.values()) {
    if (player.socket.readyState === WebSocket.OPEN) {
      player.socket.send(payload);
    }
  }
}

function evaluateMatchReadyStatus(room: RoomRuntime): void {
  if (room.status === 'victory' || room.status === 'defeat') return;
  if (room.mode === 'coop_boss') {
    room.status = 'fighting';
    return;
  }
  if (room.mode === '1v1') {
    room.status = room.players.size >= 2 ? 'fighting' : 'waiting';
    return;
  }
  // 2v2: requires at least one player on Blue and one on Red
  const blues = Array.from(room.players.values()).filter((p) => p.team === 'blue').length;
  const reds = Array.from(room.players.values()).filter((p) => p.team === 'red').length;
  room.status = blues >= 1 && reds >= 1 ? 'fighting' : 'waiting';
}

function resetRoomBattle(room: RoomRuntime): void {
  room.bossHp = room.boss.maxHp;
  room.bossX = 960;
  room.bossY = ARENA_FLOOR_Y;
  room.bossDir = -1;
  room.bossAttackPhase = 'idle';
  room.phaseTimerMs = 1500;
  room.bossProjectiles = [];
  room.playerProjectiles = [];
  room.winnerTeam = null;
  room.roundGeneration += 1;

  let blueIdx = 0;
  let redIdx = 0;
  let coopIdx = 0;
  for (const p of room.players.values()) {
    p.damageDealt = 0;
    p.vx = 0;
    p.vy = 0;
    if (room.mode === 'coop_boss') {
      p.maxHp = 5;
      p.hp = 5;
      p.x = 180 + coopIdx * 70;
      p.y = ARENA_FLOOR_Y - 36;
      p.facing = 1;
      coopIdx++;
    } else if (p.team === 'blue') {
      p.maxHp = 100;
      p.hp = 100;
      p.x = 190 + blueIdx * 85;
      p.y = ARENA_FLOOR_Y - 36;
      p.facing = 1;
      blueIdx++;
    } else {
      p.maxHp = 100;
      p.hp = 100;
      p.x = 1090 - redIdx * 85;
      p.y = ARENA_FLOOR_Y - 36;
      p.facing = -1;
      redIdx++;
    }
  }
  room.status = 'waiting';
  evaluateMatchReadyStatus(room);
}

function checkPvpWinner(room: RoomRuntime): boolean {
  if (room.mode === 'coop_boss' || room.status !== 'fighting') return false;
  const blues = Array.from(room.players.values()).filter((p) => p.team === 'blue');
  const reds = Array.from(room.players.values()).filter((p) => p.team === 'red');
  if (blues.length === 0 || reds.length === 0) return false;

  const blueAlive = blues.some((p) => p.hp > 0);
  const redAlive = reds.some((p) => p.hp > 0);

  if (!blueAlive && !redAlive) {
    room.status = 'victory';
    room.winnerTeam = 'blue';
    return true;
  }
  if (!redAlive) {
    room.status = 'victory';
    room.winnerTeam = 'blue';
    room.playerProjectiles = [];
    return true;
  }
  if (!blueAlive) {
    room.status = 'victory';
    room.winnerTeam = 'red';
    room.playerProjectiles = [];
    return true;
  }
  return false;
}

function tickRooms(): void {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.players.size === 0) {
      rooms.delete(code);
      continue;
    }

    const dt = Math.min(0.1, (now - room.lastTickAt) / 1000);
    room.lastTickAt = now;

    if (room.status === 'fighting') {
      // Simulate server-authoritative hero energy projectiles
      const survivingProj: PlayerProjectileRuntime[] = [];
      for (const proj of room.playerProjectiles) {
        proj.life -= dt;
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        if (proj.life <= 0 || proj.x < -30 || proj.x > 1310 || proj.y < -30 || proj.y > ARENA_FLOOR_Y + 20) {
          continue;
        }

        let hit = false;
        if (room.mode === 'coop_boss') {
          if (Math.abs(proj.x - room.bossX) < 62 && proj.y >= room.bossY - 175 && proj.y <= room.bossY + 10) {
            const owner = room.players.get(proj.ownerId);
            const bossDmg = Math.min(220, proj.damage * 5);
            room.bossHp = Math.max(0, room.bossHp - bossDmg);
            if (owner) owner.damageDealt += bossDmg;
            if (room.bossHp <= 0) {
              room.status = 'victory';
              room.winnerTeam = 'coop';
              room.bossProjectiles = [];
            }
            hit = true;
          }
        } else {
          // 1v1 / 2v2: check opposing team players; sliding lowers hurtbox so high shots pass overhead!
          for (const target of room.players.values()) {
            if (target.hp <= 0 || target.team === proj.team) continue;
            const isSliding = target.animState === 'slide';
            const topY = isSliding ? target.y : target.y - 34;
            const bottomY = target.y + 34;
            if (Math.abs(proj.x - target.x) <= 28 && proj.y >= topY && proj.y <= bottomY) {
              target.hp = Math.max(0, target.hp - proj.damage);
              const owner = room.players.get(proj.ownerId);
              if (owner) owner.damageDealt += proj.damage;
              hit = true;
              break;
            }
          }
          checkPvpWinner(room);
        }

        if (!hit) {
          survivingProj.push(proj);
        }
      }
      room.playerProjectiles = survivingProj;

      if (room.mode === 'coop_boss' && room.status === 'fighting') {
        const aliveCount = Array.from(room.players.values()).filter((p) => p.hp > 0).length;
        if (aliveCount === 0) {
          room.status = 'defeat';
          broadcastRoom(room);
          continue;
        }

        // Boss phase timer & transitions
        room.phaseTimerMs -= dt * 1000;
        if (room.phaseTimerMs <= 0) {
          if (room.bossAttackPhase === 'idle') {
            const phases: Array<'charge' | 'slam' | 'fireballs'> = ['charge', 'fireballs', 'slam'];
            room.bossAttackPhase = phases[Math.floor(Math.random() * phases.length)];
            room.phaseTimerMs = room.bossAttackPhase === 'charge' ? 2400 : 1900;

            if (room.bossAttackPhase === 'fireballs') {
              for (const angleDeg of [-155, -180, -25, 0, -90]) {
                const rad = (angleDeg * Math.PI) / 180;
                room.bossProjectiles.push({
                  id: room.nextProjId++,
                  x: room.bossX,
                  y: room.bossY - 90,
                  vx: Math.cos(rad) * 340,
                  vy: Math.sin(rad) * 260,
                });
              }
            }
          } else {
            room.bossAttackPhase = 'idle';
            room.phaseTimerMs = 1350;
          }
        }

        const speed = room.bossAttackPhase === 'charge' ? 320 : 125;
        room.bossX += room.bossDir * speed * dt;
        if (room.bossX >= 1110) {
          room.bossX = 1110;
          room.bossDir = -1;
        } else if (room.bossX <= 170) {
          room.bossX = 170;
          room.bossDir = 1;
        }

        room.bossProjectiles = room.bossProjectiles.filter((proj) => {
          proj.x += proj.vx * dt;
          proj.y += proj.vy * dt;
          proj.vy += 180 * dt;
          return proj.x > -40 && proj.x < 1320 && proj.y > -40 && proj.y < ARENA_FLOOR_Y + 20;
        });
      }
    }

    broadcastRoom(room);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const ALLOWED_NATIVE_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'capacitor://localhost',
    'ionic://localhost',
  ]);
  const ALLOWED_ALLOWED_HOSTS = new Set([
    'ais-dev-mv4l33hheb5rt5nhlfwszh-1010199017539.europe-west2.run.app',
    'ais-pre-mv4l33hheb5rt5nhlfwszh-1010199017539.europe-west2.run.app',
    'ais-mob-mv4l33hheb5rt5nhlfwszh-1010199017539.europe-west2.run.app',
  ]);

  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : typeof req.headers.host === 'string'
      ? req.headers.host
      : '';
    let originAllowed = false;
    if (origin) {
      if (ALLOWED_NATIVE_ORIGINS.has(origin)) {
        originAllowed = true;
      } else {
        try {
          const parsed = new URL(origin);
          if (
            ALLOWED_ALLOWED_HOSTS.has(parsed.host) ||
            (forwardedHost && parsed.host === forwardedHost)
          ) {
            originAllowed = true;
          }
        } catch {
          originAllowed = false;
        }
      }
    }
    if (originAllowed && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Social game invites store (supports Shaashboon 2.5D & cross-game friend invites)
  interface SocialInviteEntry {
    id: string;
    toUid: string;
    fromUid: string;
    fromUsername: string;
    game: 'shaashboon_25d';
    roomCode: string;
    mode: OnlineGameMode;
    bossId: string;
    createdAtMs: number;
  }
  const socialInvites = new Map<string, SocialInviteEntry[]>();

  const pruneSocialInvites = (uid: string) => {
    const list = socialInvites.get(uid);
    if (!list) return [];
    const cutoff = Date.now() - 120_000;
    const filtered = list.filter((item) => item.createdAtMs >= cutoff);
    if (filtered.length === 0) socialInvites.delete(uid);
    else socialInvites.set(uid, filtered);
    return filtered;
  };

  app.post('/api/social/invite', (req, res) => {
    const toUid = sanitizeText(req.body?.toUid, 64, '');
    const fromUid = sanitizeText(req.body?.fromUid, 64, '');
    const fromUsername = sanitizeText(req.body?.fromUsername, 24, 'صديق');
    const roomCode = sanitizeRoomCode(req.body?.roomCode) || `PVP${Math.floor(100 + Math.random() * 899)}`;
    const mode = sanitizeMode(req.body?.mode);
    const bossId = getBossDef(req.body?.bossId).id;

    if (!toUid || !fromUid || toUid === fromUid) {
      res.status(400).json({ ok: false, error: 'بيانات الدعوة غير مكتملة.' });
      return;
    }

    const existing = pruneSocialInvites(toUid).filter(
      (x) => !(x.fromUid === fromUid && x.roomCode === roomCode)
    );
    const invite: SocialInviteEntry = {
      id: `${fromUid}_${roomCode}_${Date.now()}`,
      toUid,
      fromUid,
      fromUsername,
      game: 'shaashboon_25d',
      roomCode,
      mode,
      bossId,
      createdAtMs: Date.now(),
    };
    existing.unshift(invite);
    socialInvites.set(toUid, existing.slice(0, 10));
    res.json({ ok: true, invite });
  });

  app.get('/api/social/invites', (req, res) => {
    const uid = sanitizeText(req.query?.uid, 64, '');
    if (!uid) {
      res.json({ invites: [] });
      return;
    }
    res.json({ invites: pruneSocialInvites(uid) });
  });

  app.post('/api/social/invite-dismiss', (req, res) => {
    const uid = sanitizeText(req.body?.uid, 64, '');
    const inviteId = sanitizeText(req.body?.inviteId, 96, '');
    if (uid && inviteId) {
      const next = pruneSocialInvites(uid).filter((x) => x.id !== inviteId);
      if (next.length === 0) socialInvites.delete(uid);
      else socialInvites.set(uid, next);
    }
    res.json({ ok: true });
  });

  app.get('/api/download/project.zip', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'downloads', 'shaashboon-android-project.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'ZIP archive not found' });
      return;
    }
    res.download(zipPath, 'shaashboon-android-project.zip');
  });

  app.get('/api/bosses', (_req, res) => {
    res.json({ bosses: ONLINE_BOSSES });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      roomCode: r.roomCode,
      mode: r.mode,
      maxPlayers: r.maxPlayers,
      biome: r.biome,
      bossId: r.boss.id,
      bossNameAr: getModeTitleAr(r),
      playerCount: r.players.size,
      status: r.status,
      bossHp: Math.max(0, Math.round(r.bossHp)),
      bossMaxHp: r.boss.maxHp,
    }));
    res.json({ rooms: list });
  });

  app.post('/api/matchmake', (req, res) => {
    const mode = sanitizeMode(req.body?.mode);
    const boss = getBossDef(req.body?.bossId);
    const maxPlayers = getModeMaxPlayers(mode);

    for (const r of rooms.values()) {
      if (
        r.mode === mode &&
        r.players.size < r.maxPlayers &&
        (r.status === 'waiting' || (mode === 'coop_boss' && r.status === 'fighting'))
      ) {
        res.json({ roomCode: r.roomCode, mode: r.mode, bossId: r.boss.id, maxPlayers: r.maxPlayers });
        return;
      }
    }

    const prefix = mode === '1v1' ? 'PVP' : mode === '2v2' ? 'TEAM' : 'RAID';
    const roomCode = `${prefix}${Math.floor(100 + Math.random() * 899)}`;
    res.json({ roomCode, mode, bossId: boss.id, maxPlayers });
  });

  // --- 3D «حرب شعشبون» Online Presence, Squad Rooms & Arena Rooms ---
  interface FpsOnlinePeer {
    uid: string;
    username: string;
    characterId: string;
    team: 'blue' | 'red' | 'ffa';
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    weaponId: string;
    skinHex: string;
    dance: string;
    isSliding: boolean;
    isCrouching: boolean;
    isReloading: boolean;
    kills: number;
    score: number;
    hp: number;
    alive: boolean;
    socket: WebSocket;
  }

  interface FpsRoomRuntime {
    roomCode: string;
    mode: string;
    players: Map<string, FpsOnlinePeer>;
  }

  interface SquadMemberRuntime {
    uid: string;
    username: string;
    characterId: string;
    weaponId: string;
    skinHex: string;
    dance: string;
    ready: boolean;
    isLeader: boolean;
    slotIndex: number;
  }

  interface FpsSquadRuntime {
    squadCode: string;
    leaderUid: string;
    mode: string;
    mapId: string;
    matchRoomCode: string | null;
    launching: boolean;
    members: SquadMemberRuntime[];
  }

  interface FpsCustomRoomMemberRuntime {
    uid: string;
    username: string;
    characterId: string;
    weaponId: FpsWeaponId;
    skinHex: string;
    team: FpsCustomRoomTeam;
    ready: boolean;
    isOwner: boolean;
    joinedAtMs: number;
  }

  interface FpsCustomRoomRuntime {
    roomCode: string;
    roomName: string;
    ownerUid: string;
    mode: FpsCustomRoomMode;
    mapId: FpsMapId;
    passwordSalt: string | null;
    passwordHash: string | null;
    isPrivate: boolean;
    durationSec: number;
    maxPerTeam: number;
    status: 'lobby' | 'launching' | 'in_match';
    matchRoomCode: string | null;
    members: FpsCustomRoomMemberRuntime[];
    customMapData?: CustomMapDef | null;
  }

  interface JafaritoMemberRuntime {
    uid: string;
    username: string;
    ready: boolean;
    isHost: boolean;
    alive: boolean;
    escaped: boolean;
    x: number;
    y: number;
    z: number;
    yaw: number;
    flashlightOn: boolean;
    hiding: boolean;
  }

  interface JafaritoRoomRuntime {
    roomCode: string;
    hostUid: string;
    difficulty: JafaritoDifficulty;
    status: 'lobby' | 'playing' | 'victory' | 'gameover';
    members: Map<string, JafaritoMemberRuntime>;
    sockets: Map<string, WebSocket>;
  }

  interface ChainsPlayerRuntime extends ChainsOnlinePlayerState {
    disconnectTimer: ReturnType<typeof setTimeout> | null;
    lastSeenMs: number;
  }

  interface ChainsRoomRuntime {
    roomCode: string;
    hostUid: string;
    isPublic: boolean;
    maxPlayers: number;
    checkpointIndex: number;
    status: 'active' | 'victory';
    teamRespawnSeq: number;
    victoryAtMs: number | null;
    dirty: boolean;
    players: Map<string, ChainsPlayerRuntime>;
    sockets: Map<string, WebSocket>;
  }

  const fpsRooms = new Map<string, FpsRoomRuntime>();
  const fpsSquads = new Map<string, FpsSquadRuntime>();
  const fpsCustomRooms = new Map<string, FpsCustomRoomRuntime>();
  const jafaritoRooms = new Map<string, JafaritoRoomRuntime>();
  const jafaritoUserSockets = new Map<string, Set<WebSocket>>();
  const chainsRooms = new Map<string, ChainsRoomRuntime>();
  const chainsUserSockets = new Map<string, Set<WebSocket>>();
  const lobbySockets = new Map<string, Set<WebSocket>>();
  const onlinePresence = new Map<
    string,
    { uid: string; username: string; status: string; roomCode: string; lastSeen: number }
  >();

  const hashRoomPassword = (password: string, saltHex: string): string => {
    return crypto.createHash('sha256').update(`${saltHex}:${password}`).digest('hex');
  };

  const verifyRoomPassword = (password: string, saltHex: string | null, expectedHash: string | null): boolean => {
    if (!saltHex || !expectedHash) return true;
    const candidate = hashRoomPassword(password, saltHex);
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  };

  const sanitizeCustomMode = (raw: unknown): FpsCustomRoomMode => {
    if (raw === '1v1' || raw === '2v2' || raw === '3v3' || raw === '5v5' || raw === '10v10') {
      return raw;
    }
    return '2v2';
  };

  const getCustomMaxPerTeam = (mode: FpsCustomRoomMode): number => {
    if (mode === '1v1') return 1;
    if (mode === '2v2') return 2;
    if (mode === '3v3') return 3;
    if (mode === '5v5') return 5;
    return 10;
  };

  const sanitizeMapId = (raw: unknown): FpsMapId => {
    const valid: FpsMapId[] = [
      'desert_camp',
      'cyber_city',
      'cargo_factory',
      'volcanic_fortress',
      'snow_outpost',
      'ancient_ruins',
      'neon_harbor',
      'sky_citadel',
      'desert_arena',
      'space_station',
      'mega_city',
      'custom_map',
    ];
    return typeof raw === 'string' && valid.includes(raw as FpsMapId)
      ? (raw as FpsMapId)
      : 'cyber_city';
  };

  const sanitizeCustomMapData = (raw: unknown): CustomMapDef | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !Array.isArray(obj.objects)) return null;
    const themeRaw = String(obj.theme || 'city_day');
    const theme: CustomMapDef['theme'] =
      themeRaw === 'desert' ||
      themeRaw === 'cyber_night' ||
      themeRaw === 'snow' ||
      themeRaw === 'island'
        ? themeRaw
        : 'city_day';
    const bs = (obj.blueSpawn && typeof obj.blueSpawn === 'object' ? obj.blueSpawn : {}) as Record<string, unknown>;
    const rs = (obj.redSpawn && typeof obj.redSpawn === 'object' ? obj.redSpawn : {}) as Record<string, unknown>;
    const impRaw = obj.importedModel && typeof obj.importedModel === 'object' ? (obj.importedModel as Record<string, unknown>) : null;
    const importedModel: CustomMapDef['importedModel'] =
      impRaw && Array.isArray(impRaw.parts)
        ? {
            sourceFormat:
              impRaw.sourceFormat === 'gltf' || impRaw.sourceFormat === 'obj' || impRaw.sourceFormat === 'fbx'
                ? impRaw.sourceFormat
                : 'glb',
            fileName: sanitizeText(impRaw.fileName, 48, 'imported.glb'),
            triangleCount: clampNum(impRaw.triangleCount, 1, 50000, 100),
            optimizedForMobile: Boolean(impRaw.optimizedForMobile ?? true),
            scaleFactor: clampNum(impRaw.scaleFactor, 0.001, 500, 1),
            parts: (impRaw.parts as unknown[]).slice(0, 24).map((p) => {
              const part = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
              const pos = Array.isArray(part.positions)
                ? part.positions.slice(0, 9000).map((n) => (Number.isFinite(Number(n)) ? Number(n) : 0))
                : [];
              return {
                positions: pos,
                colorHex: sanitizeText(part.colorHex, 16, '#64748b'),
              };
            }),
            colliders: Array.isArray(impRaw.colliders)
              ? (impRaw.colliders as unknown[]).slice(0, 48).map((c) => {
                  const bx = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
                  return {
                    minX: clampNum(bx.minX, -220, 220, -1),
                    maxX: clampNum(bx.maxX, -220, 220, 1),
                    minY: clampNum(bx.minY, -20, 200, 0),
                    maxY: clampNum(bx.maxY, -20, 200, 2),
                    minZ: clampNum(bx.minZ, -220, 220, -1),
                    maxZ: clampNum(bx.maxZ, -220, 220, 1),
                  };
                })
              : [],
          }
        : undefined;

    return {
      id: sanitizeText(obj.id, 64, 'custom_1'),
      name: sanitizeText(obj.name, 40, 'خريطة مخصصة'),
      ownerUid: sanitizeText(obj.ownerUid, 64, ''),
      ownerName: sanitizeText(obj.ownerName, 32, 'مقاتل'),
      theme,
      groundSize: clampNum(obj.groundSize, 80, 320, 160),
      blueSpawn: {
        x: clampNum(bs.x, -150, 150, 0),
        z: clampNum(bs.z, -150, 150, 58),
      },
      redSpawn: {
        x: clampNum(rs.x, -150, 150, 0),
        z: clampNum(rs.z, -150, 150, -58),
      },
      updatedAtMs: Number(obj.updatedAtMs || Date.now()),
      ...(importedModel ? { importedModel } : {}),
      objects: obj.objects.slice(0, 220).map((item) => {
        const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          id: sanitizeText(it.id, 40, `obj_${Math.random().toString(36).slice(2, 7)}`),
          kind: sanitizeText(it.kind, 24, 'wall') as CustomMapDef['objects'][number]['kind'],
          x: clampNum(it.x, -160, 160, 0),
          z: clampNum(it.z, -160, 160, 0),
          rotY: Number.isFinite(Number(it.rotY)) ? Number(it.rotY) : 0,
          scale: it.scale !== undefined ? clampNum(it.scale, 0.4, 3, 1) : undefined,
          colorHex: typeof it.colorHex === 'string' ? sanitizeText(it.colorHex, 16, '#64748b') : undefined,
        };
      }),
    };
  };

  const sanitizeJafaritoDifficulty = (raw: unknown): JafaritoDifficulty => {
    if (raw === 'easy' || raw === 'medium' || raw === 'hard' || raw === 'impossible') return raw;
    return 'medium';
  };

  app.post('/api/fps/heartbeat', (req, res) => {
    const uid = sanitizeText(req.body?.uid, 64, '');
    const username = sanitizeText(req.body?.username, 24, '');
    const status = sanitizeText(req.body?.status, 32, 'في اللوبي');
    const roomCode = sanitizeRoomCode(req.body?.roomCode);
    if (uid && username) {
      onlinePresence.set(uid, { uid, username, status, roomCode, lastSeen: Date.now() });
    }
    res.json({ ok: true });
  });

  app.get('/api/fps/online-users', (_req, res) => {
    const cutoff = Date.now() - 45000;
    const users = [];
    for (const [uid, entry] of onlinePresence.entries()) {
      if (entry.lastSeen < cutoff) {
        onlinePresence.delete(uid);
      } else {
        users.push({ uid: entry.uid, username: entry.username, status: entry.status, roomCode: entry.roomCode });
      }
    }
    res.json({ users });
  });

  app.get('/api/fps/rooms', (_req, res) => {
    const list = Array.from(fpsRooms.values()).map((r) => ({
      roomCode: r.roomCode,
      mode: r.mode,
      playerCount: r.players.size,
    }));
    res.json({ rooms: list });
  });

  app.get('/api/chains/rooms', (_req, res) => {
    const list = Array.from(chainsRooms.values())
      .filter((r) => r.isPublic && r.players.size > 0 && r.players.size < r.maxPlayers)
      .map((r) => {
        const host = r.players.get(r.hostUid) ?? Array.from(r.players.values())[0];
        return {
          roomCode: r.roomCode,
          hostUsername: host?.username ?? 'بطل شعشبون',
          playerCount: r.players.size,
          maxPlayers: r.maxPlayers,
          checkpointIndex: r.checkpointIndex,
        };
      });
    res.json({ rooms: list });
  });

  app.post('/api/chains/matchmake', (_req, res) => {
    for (const r of chainsRooms.values()) {
      if (r.isPublic && r.status === 'active' && r.players.size > 0 && r.players.size < r.maxPlayers) {
        res.json({ roomCode: r.roomCode, isNew: false });
        return;
      }
    }
    let code = `CHN${Math.floor(1000 + Math.random() * 8999)}`;
    while (chainsRooms.has(code)) {
      code = `CHN${Math.floor(1000 + Math.random() * 8999)}`;
    }
    res.json({ roomCode: code, isNew: true });
  });



  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(
        [
          'import "/@vite/env";',
          'const sheetsMap = new Map();',
          'const linkSheetsMap = new Map();',
          'if (typeof document !== "undefined") {',
          '  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {',
          '    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);',
          '  });',
          '  document.querySelectorAll(\'link[rel="stylesheet"][data-vite-dev-id]\').forEach((el) => {',
          '    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);',
          '  });',
          '}',
          'let lastInsertedStyle;',
          'export function updateStyle(id, content) {',
          '  if (linkSheetsMap.has(id)) return;',
          '  let style = sheetsMap.get(id);',
          '  if (!style) {',
          '    style = document.createElement("style");',
          '    style.setAttribute("type", "text/css");',
          '    style.setAttribute("data-vite-dev-id", id);',
          '    style.textContent = content;',
          '    if (!lastInsertedStyle) {',
          '      document.head.appendChild(style);',
          '      setTimeout(() => { lastInsertedStyle = undefined; }, 0);',
          '    } else {',
          '      lastInsertedStyle.insertAdjacentElement("afterend", style);',
          '    }',
          '    lastInsertedStyle = style;',
          '  } else if (style.textContent !== content) {',
          '    style.textContent = content;',
          '  }',
          '  sheetsMap.set(id, style);',
          '}',
          'export function removeStyle(id) {',
          '  if (linkSheetsMap.has(id)) {',
          '    document.querySelectorAll(\'link[rel="stylesheet"][data-vite-dev-id="\' + CSS.escape(id) + \'"]\').forEach((el) => el.remove());',
          '    linkSheetsMap.delete(id);',
          '  }',
          '  const style = sheetsMap.get(id);',
          '  if (style) {',
          '    style.remove();',
          '    sheetsMap.delete(id);',
          '  }',
          '}',
          'const hmrDataMap = new Map();',
          'export function createHotContext(ownerPath) {',
          '  if (!hmrDataMap.has(ownerPath)) hmrDataMap.set(ownerPath, {});',
          '  return {',
          '    get data() { return hmrDataMap.get(ownerPath); },',
          '    accept() {},',
          '    acceptExports() {},',
          '    dispose() {},',
          '    prune() {},',
          '    decline() {},',
          '    invalidate() {},',
          '    on() {},',
          '    off() {},',
          '    send() {},',
          '  };',
          '}',
          'export function injectQuery(url, queryToInject) {',
          '  if (!url || (url[0] !== "." && url[0] !== "/")) return url;',
          '  const pathname = url.replace(/[?#].*$/, "");',
          '  const parsed = new URL(url, "http://vite.dev");',
          '  return pathname + "?" + queryToInject + (parsed.search ? "&" + parsed.search.slice(1) : "") + (parsed.hash || "");',
          '}',
          'const BaseHTMLElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};',
          'export class ErrorOverlay extends BaseHTMLElement {',
          '  constructor(err) {',
          '    super();',
          '    if (err && err.message) console.error("[vite]", err.message);',
          '  }',
          '  close() {',
          '    if (this.parentNode) this.parentNode.removeChild(this);',
          '  }',
          '}',
          'if (typeof customElements !== "undefined" && !customElements.get("vite-error-overlay")) {',
          '  customElements.define("vite-error-overlay", ErrorOverlay);',
          '}',
        ].join('\n')
      );
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const setNoCacheHeaders = (res: express.Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            setNoCacheHeaders(res);
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            !filePath.includes(`${path.sep}aistudio${path.sep}`)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      setNoCacheHeaders(res);
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const fpsWss = new WebSocketServer({ noServer: true });
  const jafaritoWss = new WebSocketServer({ noServer: true });
  const chainsWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws/boss-arena') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/fps-arena') {
      fpsWss.handleUpgrade(request, socket, head, (ws) => {
        fpsWss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/jafarito-arena') {
      jafaritoWss.handleUpgrade(request, socket, head, (ws) => {
        jafaritoWss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/chains-arena') {
      chainsWss.handleUpgrade(request, socket, head, (ws) => {
        chainsWss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  const sendToUserSockets = (uid: string, packet: string): boolean => {
    const sockets = lobbySockets.get(uid);
    if (!sockets || sockets.size === 0) return false;
    let delivered = false;
    for (const sock of sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(packet);
        delivered = true;
      }
    }
    return delivered;
  };

  const broadcastSquadState = (squad: FpsSquadRuntime) => {
    const packet = JSON.stringify({
      type: 'fps_squad_state',
      payload: {
        squadCode: squad.squadCode,
        leaderUid: squad.leaderUid,
        mode: squad.mode,
        mapId: squad.mapId,
        matchRoomCode: squad.matchRoomCode,
        launching: squad.launching,
        members: squad.members,
      },
    });
    for (const m of squad.members) {
      sendToUserSockets(m.uid, packet);
    }
  };

  const leaveSquadMember = (squadCode: string, uid: string) => {
    const squad = fpsSquads.get(squadCode);
    if (!squad) return;
    squad.members = squad.members.filter((m) => m.uid !== uid);
    if (squad.members.length === 0) {
      fpsSquads.delete(squadCode);
      return;
    }
    if (squad.leaderUid === uid || !squad.members.some((m) => m.isLeader)) {
      squad.members[0].isLeader = true;
      squad.members[0].slotIndex = 0;
      squad.leaderUid = squad.members[0].uid;
      squad.members[0].ready = true;
    }
    let nextSlot = 1;
    for (const m of squad.members) {
      if (m.uid !== squad.leaderUid) {
        m.isLeader = false;
        m.slotIndex = nextSlot++;
      }
    }
    broadcastSquadState(squad);
  };

  const broadcastFpsRoom = (room: FpsRoomRuntime) => {
    const players = Array.from(room.players.values()).map((pl) => ({
      uid: pl.uid,
      username: pl.username,
      characterId: pl.characterId,
      team: pl.team,
      x: pl.x,
      y: pl.y,
      z: pl.z,
      yaw: pl.yaw,
      pitch: pl.pitch,
      weaponId: pl.weaponId,
      skinHex: pl.skinHex,
      dance: pl.dance,
      isSliding: pl.isSliding,
      isCrouching: pl.isCrouching,
      isReloading: pl.isReloading,
      kills: pl.kills,
      score: pl.score,
      hp: pl.hp,
      alive: pl.alive,
    }));
    const payload = JSON.stringify({
      type: 'fps_room_state',
      payload: { roomCode: room.roomCode, mode: room.mode, players },
    });
    for (const pl of room.players.values()) {
      if (pl.socket.readyState === WebSocket.OPEN) {
        pl.socket.send(payload);
      }
    }
  };

  const serializeCustomRoom = (room: FpsCustomRoomRuntime) => ({
    roomCode: room.roomCode,
    roomName: room.roomName,
    ownerUid: room.ownerUid,
    mode: room.mode,
    mapId: room.mapId,
    hasPassword: Boolean(room.passwordHash),
    isPrivate: room.isPrivate,
    durationSec: room.durationSec,
    maxPerTeam: room.maxPerTeam,
    status: room.status,
    matchRoomCode: room.matchRoomCode,
    members: room.members,
    customMapData: room.customMapData ?? null,
  });

  const broadcastCustomRoom = (room: FpsCustomRoomRuntime) => {
    const packet = JSON.stringify({
      type: 'fps_custom_room_state',
      payload: serializeCustomRoom(room),
    });
    for (const m of room.members) {
      sendToUserSockets(m.uid, packet);
    }
  };

  const leaveCustomRoomMember = (roomCode: string, uid: string) => {
    const room = fpsCustomRooms.get(roomCode);
    if (!room) return;
    room.members = room.members.filter((m) => m.uid !== uid);
    if (room.members.length === 0) {
      fpsCustomRooms.delete(roomCode);
      return;
    }
    if (room.ownerUid === uid || !room.members.some((m) => m.isOwner)) {
      room.ownerUid = room.members[0].uid;
      room.members.forEach((m, idx) => {
        m.isOwner = idx === 0;
        if (idx === 0) m.ready = true;
      });
    }
    broadcastCustomRoom(room);
  };

  fpsWss.on('connection', (ws) => {
    let joinedRoom: string | null = null;
    let joinedUid: string | null = null;
    let lobbyUid: string | null = null;
    let joinedSquadCode: string | null = null;
    let joinedCustomRoomCode: string | null = null;

    const registerLobbySocket = (uid: string) => {
      if (lobbyUid && lobbyUid !== uid) {
        const prev = lobbySockets.get(lobbyUid);
        prev?.delete(ws);
        if (prev && prev.size === 0) lobbySockets.delete(lobbyUid);
      }
      lobbyUid = uid;
      let set = lobbySockets.get(uid);
      if (!set) {
        set = new Set();
        lobbySockets.set(uid, set);
      }
      set.add(ws);
    };

    const joinOrUpdateSquad = (
      rawCode: unknown,
      memberInput: {
        uid: string;
        username: string;
        characterId: string;
        weaponId: string;
        skinHex: string;
        dance: string;
      },
      mode: string,
      mapId: string
    ) => {
      const code = sanitizeRoomCode(rawCode) || `SQ${Math.floor(100 + Math.random() * 899)}`;
      if (joinedSquadCode && joinedSquadCode !== code) {
        leaveSquadMember(joinedSquadCode, memberInput.uid);
      }

      let squad = fpsSquads.get(code);
      if (!squad) {
        squad = {
          squadCode: code,
          leaderUid: memberInput.uid,
          mode,
          mapId,
          matchRoomCode: null,
          launching: false,
          members: [],
        };
        fpsSquads.set(code, squad);
      }

      const existing = squad.members.find((m) => m.uid === memberInput.uid);
      if (existing) {
        existing.username = memberInput.username;
        existing.characterId = memberInput.characterId;
        existing.weaponId = memberInput.weaponId;
        existing.skinHex = memberInput.skinHex;
        existing.dance = memberInput.dance;
      } else {
        if (squad.members.length >= 4) {
          ws.send(
            JSON.stringify({
              type: 'fps_squad_error',
              payload: { messageAr: 'الفرقة ممتلئة (4/4 لاعبين).' },
            })
          );
          return;
        }
        const isLeader = squad.members.length === 0;
        const usedSlots = new Set(squad.members.map((m) => m.slotIndex));
        let slotIndex = isLeader ? 0 : 1;
        while (usedSlots.has(slotIndex) && slotIndex < 4) slotIndex += 1;
        squad.members.push({
          uid: memberInput.uid,
          username: memberInput.username,
          characterId: memberInput.characterId,
          weaponId: memberInput.weaponId,
          skinHex: memberInput.skinHex,
          dance: memberInput.dance,
          ready: isLeader,
          isLeader,
          slotIndex,
        });
      }

      joinedSquadCode = code;
      broadcastSquadState(squad);
    };

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }
      const p = msg.payload ?? {};

      // --- Lobby Presence & Squad Management ---
      if (msg.type === 'squad_register') {
        const uid = sanitizeText(p.uid, 64, '');
        const username = sanitizeText(p.username, 24, 'مقاتل');
        if (uid) {
          registerLobbySocket(uid);
          onlinePresence.set(uid, {
            uid,
            username,
            status: 'في اللوبي',
            roomCode: joinedSquadCode ?? '',
            lastSeen: Date.now(),
          });
        }
        return;
      }

      if (msg.type === 'squad_join') {
        const uid = sanitizeText(p.uid, 64, '');
        if (!uid) return;
        registerLobbySocket(uid);
        const username = sanitizeText(p.username, 24, 'مقاتل');
        const characterId = sanitizeText(p.characterId, 40, 'mc_flame_hood');
        const weaponId = sanitizeText(p.weaponId, 36, 'm416');
        const skinHex = sanitizeText(p.skinHex, 16, '#facc15');
        const dance = sanitizeText(p.dance, 20, 'none');
        const mode = sanitizeText(p.mode, 24, 'quad_team');
        const mapId = sanitizeText(p.mapId, 32, 'auto');
        joinOrUpdateSquad(
          p.squadCode,
          { uid, username, characterId, weaponId, skinHex, dance },
          mode,
          mapId
        );
        return;
      }

      if (msg.type === 'squad_ready' && joinedSquadCode && lobbyUid) {
        const squad = fpsSquads.get(joinedSquadCode);
        const mem = squad?.members.find((m) => m.uid === lobbyUid);
        if (squad && mem) {
          mem.ready = Boolean(p.ready);
          broadcastSquadState(squad);
        }
        return;
      }

      if (msg.type === 'squad_config' && joinedSquadCode && lobbyUid) {
        const squad = fpsSquads.get(joinedSquadCode);
        if (squad && squad.leaderUid === lobbyUid) {
          if (typeof p.mode === 'string') squad.mode = sanitizeText(p.mode, 24, squad.mode);
          if (typeof p.mapId === 'string') squad.mapId = sanitizeText(p.mapId, 32, squad.mapId);
          broadcastSquadState(squad);
        }
        return;
      }

      if (msg.type === 'squad_invite' && lobbyUid) {
        const toUid = sanitizeText(p.toUid, 64, '');
        const fromUsername = sanitizeText(p.fromUsername, 24, 'صديق');
        const code = sanitizeRoomCode(p.squadCode) || joinedSquadCode || '';
        const squad = code ? fpsSquads.get(code) : undefined;
        if (!toUid || !code) return;
        const invitePayload = {
          squadCode: code,
          fromUid: lobbyUid,
          fromUsername,
          mode: sanitizeText(p.mode, 24, squad?.mode ?? 'quad_team'),
          mapId: sanitizeText(p.mapId, 32, squad?.mapId ?? 'auto'),
          createdAtMs: Date.now(),
        };
        const delivered = sendToUserSockets(
          toUid,
          JSON.stringify({ type: 'fps_squad_invite', payload: invitePayload })
        );
        ws.send(
          JSON.stringify({
            type: 'fps_squad_invite_ack',
            payload: { toUid, delivered },
          })
        );
        return;
      }

      if (msg.type === 'squad_invite_reply') {
        const uid = sanitizeText(p.uid, 64, lobbyUid ?? '');
        if (!uid) return;
        registerLobbySocket(uid);
        if (!p.accept) return;
        const username = sanitizeText(p.username, 24, 'مقاتل');
        const characterId = sanitizeText(p.characterId, 40, 'mc_flame_hood');
        const weaponId = sanitizeText(p.weaponId, 36, 'm416');
        const skinHex = sanitizeText(p.skinHex, 16, '#facc15');
        const dance = sanitizeText(p.dance, 20, 'none');
        const targetCode = sanitizeRoomCode(p.squadCode);
        const existingSquad = targetCode ? fpsSquads.get(targetCode) : undefined;
        joinOrUpdateSquad(
          targetCode,
          { uid, username, characterId, weaponId, skinHex, dance },
          existingSquad?.mode ?? sanitizeText(p.mode, 24, 'quad_team'),
          existingSquad?.mapId ?? sanitizeText(p.mapId, 32, 'auto')
        );
        return;
      }

      if (msg.type === 'squad_launch' && joinedSquadCode && lobbyUid) {
        const squad = fpsSquads.get(joinedSquadCode);
        if (!squad || squad.leaderUid !== lobbyUid) return;
        const mode = sanitizeText(p.mode, 24, squad.mode);
        const mapId = sanitizeText(p.mapId, 32, squad.mapId);
        const matchRoomCode = `SQ_${squad.squadCode}_${Math.floor(100 + Math.random() * 899)}`;
        squad.mode = mode;
        squad.mapId = mapId;
        squad.matchRoomCode = matchRoomCode;
        squad.launching = true;

        const launchPacket = JSON.stringify({
          type: 'fps_squad_launch',
          payload: {
            squadCode: squad.squadCode,
            matchRoomCode,
            mode,
            mapId,
          },
        });
        for (const m of squad.members) {
          sendToUserSockets(m.uid, launchPacket);
        }
        broadcastSquadState(squad);
        squad.launching = false;
        return;
      }

      if (msg.type === 'squad_leave' && joinedSquadCode && lobbyUid) {
        leaveSquadMember(joinedSquadCode, lobbyUid);
        joinedSquadCode = null;
        return;
      }

      // --- Dedicated CREATE ROOM System (1v1 / 2v2 / 3v3 / 5v5 / 10v10) ---
      if (msg.type === 'custom_room_list') {
        const roomsList = Array.from(fpsCustomRooms.values())
          .filter((r) => !r.isPrivate && r.status === 'lobby')
          .map((r) => ({
            roomCode: r.roomCode,
            roomName: r.roomName,
            mode: r.mode,
            mapId: r.mapId,
            hasPassword: Boolean(r.passwordHash),
            durationSec: r.durationSec,
            playerCount: r.members.length,
            maxPlayers: r.maxPerTeam * 2,
          }));
        ws.send(JSON.stringify({ type: 'fps_custom_room_list', payload: { rooms: roomsList } }));
        return;
      }

      if (msg.type === 'custom_room_create') {
        const uid = sanitizeText(p.uid, 64, lobbyUid ?? '');
        if (!uid) return;
        registerLobbySocket(uid);
        if (joinedCustomRoomCode) {
          leaveCustomRoomMember(joinedCustomRoomCode, uid);
          joinedCustomRoomCode = null;
        }
        let code = sanitizeRoomCode(p.roomCode);
        if (!code || fpsCustomRooms.has(code)) {
          code = `CR${Math.floor(1000 + Math.random() * 8999)}`;
        }
        const mode = sanitizeCustomMode(p.mode);
        const mapId = sanitizeMapId(p.mapId);
        const roomName = sanitizeText(p.roomName, 30, `غرفة ${code}`);
        const rawPassword = typeof p.password === 'string' ? p.password.trim().slice(0, 32) : '';
        const saltHex = rawPassword ? crypto.randomBytes(12).toString('hex') : null;
        const hashHex = rawPassword && saltHex ? hashRoomPassword(rawPassword, saltHex) : null;
        const isPrivate = p.isPrivate !== undefined ? Boolean(p.isPrivate) : true;
        const durationSec = clampNum(p.durationSec, 120, 900, 300);
        const customMapData = mapId === 'custom_map' ? sanitizeCustomMapData(p.customMapData) : null;

        const room: FpsCustomRoomRuntime = {
          roomCode: code,
          roomName,
          ownerUid: uid,
          mode,
          mapId,
          passwordSalt: saltHex,
          passwordHash: hashHex,
          isPrivate,
          durationSec,
          maxPerTeam: getCustomMaxPerTeam(mode),
          status: 'lobby',
          matchRoomCode: null,
          customMapData,
          members: [
            {
              uid,
              username: sanitizeText(p.username, 24, 'قائد الغرفة'),
              characterId: sanitizeText(p.characterId, 40, 'mc_flame_hood'),
              weaponId: sanitizeText(p.weaponId, 36, 'm416') as FpsWeaponId,
              skinHex: sanitizeText(p.skinHex, 16, '#facc15'),
              team: 'blue',
              ready: true,
              isOwner: true,
              joinedAtMs: Date.now(),
            },
          ],
        };
        fpsCustomRooms.set(code, room);
        joinedCustomRoomCode = code;
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_join') {
        const uid = sanitizeText(p.uid, 64, lobbyUid ?? '');
        const code = sanitizeRoomCode(p.roomCode);
        if (!uid || !code) return;
        registerLobbySocket(uid);
        const room = fpsCustomRooms.get(code);
        if (!room) {
          ws.send(
            JSON.stringify({
              type: 'fps_custom_room_error',
              payload: { messageAr: 'لم يتم العثور على غرفة بهذا الكود.' },
            })
          );
          return;
        }
        const already = room.members.find((m) => m.uid === uid);
        if (!already) {
          const passwordInput = typeof p.password === 'string' ? p.password.trim() : '';
          if (!verifyRoomPassword(passwordInput, room.passwordSalt, room.passwordHash)) {
            ws.send(
              JSON.stringify({
                type: 'fps_custom_room_error',
                payload: { messageAr: 'كلمة مرور الغرفة غير صحيحة.' },
              })
            );
            return;
          }
          if (room.members.length >= room.maxPerTeam * 2) {
            ws.send(
              JSON.stringify({
                type: 'fps_custom_room_error',
                payload: { messageAr: 'الغرفة ممتلئة بالكامل.' },
              })
            );
            return;
          }
          if (joinedCustomRoomCode && joinedCustomRoomCode !== code) {
            leaveCustomRoomMember(joinedCustomRoomCode, uid);
          }
          const blues = room.members.filter((m) => m.team === 'blue').length;
          const reds = room.members.filter((m) => m.team === 'red').length;
          const reqTeam = p.team === 'red' ? 'red' : p.team === 'blue' ? 'blue' : null;
          let assignedTeam: FpsCustomRoomTeam = blues <= reds ? 'blue' : 'red';
          if (reqTeam === 'blue' && blues < room.maxPerTeam) assignedTeam = 'blue';
          else if (reqTeam === 'red' && reds < room.maxPerTeam) assignedTeam = 'red';

          room.members.push({
            uid,
            username: sanitizeText(p.username, 24, 'مقاتل'),
            characterId: sanitizeText(p.characterId, 40, 'mc_flame_hood'),
            weaponId: sanitizeText(p.weaponId, 36, 'm416') as FpsWeaponId,
            skinHex: sanitizeText(p.skinHex, 16, '#facc15'),
            team: assignedTeam,
            ready: false,
            isOwner: false,
            joinedAtMs: Date.now(),
          });
        } else {
          already.username = sanitizeText(p.username, 24, already.username);
          already.characterId = sanitizeText(p.characterId, 40, already.characterId);
          already.weaponId = sanitizeText(p.weaponId, 36, already.weaponId) as FpsWeaponId;
          already.skinHex = sanitizeText(p.skinHex, 16, already.skinHex);
        }
        joinedCustomRoomCode = code;
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_update' && joinedCustomRoomCode && lobbyUid) {
        const room = fpsCustomRooms.get(joinedCustomRoomCode);
        if (!room || room.ownerUid !== lobbyUid) return;
        if (typeof p.roomName === 'string') {
          room.roomName = sanitizeText(p.roomName, 30, room.roomName);
        }
        if (typeof p.mode === 'string') {
          room.mode = sanitizeCustomMode(p.mode);
          room.maxPerTeam = getCustomMaxPerTeam(room.mode);
        }
        if (typeof p.mapId === 'string') {
          room.mapId = sanitizeMapId(p.mapId);
          if (room.mapId === 'custom_map' && p.customMapData !== undefined) {
            room.customMapData = sanitizeCustomMapData(p.customMapData);
          } else if (room.mapId !== 'custom_map') {
            room.customMapData = null;
          }
        } else if (p.customMapData !== undefined) {
          room.customMapData = sanitizeCustomMapData(p.customMapData);
        }
        if (p.isPrivate !== undefined) {
          room.isPrivate = Boolean(p.isPrivate);
        }
        if (p.durationSec !== undefined) {
          room.durationSec = clampNum(p.durationSec, 120, 900, room.durationSec);
        }
        if (typeof p.password === 'string') {
          const pw = p.password.trim().slice(0, 32);
          if (!pw) {
            room.passwordSalt = null;
            room.passwordHash = null;
          } else {
            const salt = crypto.randomBytes(12).toString('hex');
            room.passwordSalt = salt;
            room.passwordHash = hashRoomPassword(pw, salt);
          }
        }
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_switch_team' && joinedCustomRoomCode && lobbyUid) {
        const room = fpsCustomRooms.get(joinedCustomRoomCode);
        const me = room?.members.find((m) => m.uid === lobbyUid);
        if (!room || !me) return;
        const targetTeam: FpsCustomRoomTeam = me.team === 'blue' ? 'red' : 'blue';
        const targetCount = room.members.filter((m) => m.team === targetTeam).length;
        if (targetCount >= room.maxPerTeam) {
          ws.send(
            JSON.stringify({
              type: 'fps_custom_room_error',
              payload: { messageAr: 'الفريق الآخر ممتلئ حالياً.' },
            })
          );
          return;
        }
        me.team = targetTeam;
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_ready' && joinedCustomRoomCode && lobbyUid) {
        const room = fpsCustomRooms.get(joinedCustomRoomCode);
        const me = room?.members.find((m) => m.uid === lobbyUid);
        if (!room || !me) return;
        me.ready = me.isOwner ? true : Boolean(p.ready);
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_kick' && joinedCustomRoomCode && lobbyUid) {
        const room = fpsCustomRooms.get(joinedCustomRoomCode);
        if (!room || room.ownerUid !== lobbyUid) return;
        const targetUid = sanitizeText(p.targetUid, 64, '');
        if (!targetUid || targetUid === lobbyUid) return;
        const existed = room.members.some((m) => m.uid === targetUid);
        if (!existed) return;
        room.members = room.members.filter((m) => m.uid !== targetUid);
        sendToUserSockets(
          targetUid,
          JSON.stringify({
            type: 'fps_custom_room_error',
            payload: { messageAr: 'تم استبعادك من الغرفة المخصصة بواسطة القائد.', kicked: true },
          })
        );
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_invite' && lobbyUid) {
        const toUid = sanitizeText(p.toUid, 64, '');
        const code = sanitizeRoomCode(p.roomCode) || joinedCustomRoomCode || '';
        const room = code ? fpsCustomRooms.get(code) : undefined;
        if (!toUid || !room) return;
        const delivered = sendToUserSockets(
          toUid,
          JSON.stringify({
            type: 'fps_custom_room_invite',
            payload: {
              roomCode: room.roomCode,
              roomName: room.roomName,
              fromUid: lobbyUid,
              fromUsername: sanitizeText(p.fromUsername, 24, 'قائد الغرفة'),
              mode: room.mode,
              mapId: room.mapId,
              hasPassword: Boolean(room.passwordHash),
              createdAtMs: Date.now(),
            },
          })
        );
        ws.send(
          JSON.stringify({
            type: 'fps_custom_room_invite_ack',
            payload: { toUid, delivered },
          })
        );
        return;
      }

      if (msg.type === 'custom_room_invite_reply') {
        const uid = sanitizeText(p.uid, 64, lobbyUid ?? '');
        if (!uid) return;
        registerLobbySocket(uid);
        if (!p.accept) return;
        const code = sanitizeRoomCode(p.roomCode);
        const room = code ? fpsCustomRooms.get(code) : undefined;
        if (!room) {
          ws.send(
            JSON.stringify({
              type: 'fps_custom_room_error',
              payload: { messageAr: 'انتهت الغرفة أو لم تعد متاحة.' },
            })
          );
          return;
        }
        if (room.members.length >= room.maxPerTeam * 2) {
          ws.send(
            JSON.stringify({
              type: 'fps_custom_room_error',
              payload: { messageAr: 'الغرفة ممتلئة بالكامل.' },
            })
          );
          return;
        }
        if (joinedCustomRoomCode && joinedCustomRoomCode !== code) {
          leaveCustomRoomMember(joinedCustomRoomCode, uid);
        }
        if (!room.members.some((m) => m.uid === uid)) {
          const blues = room.members.filter((m) => m.team === 'blue').length;
          const reds = room.members.filter((m) => m.team === 'red').length;
          room.members.push({
            uid,
            username: sanitizeText(p.username, 24, 'مقاتل'),
            characterId: sanitizeText(p.characterId, 40, 'mc_flame_hood'),
            weaponId: sanitizeText(p.weaponId, 36, 'm416') as FpsWeaponId,
            skinHex: sanitizeText(p.skinHex, 16, '#facc15'),
            team: blues <= reds ? 'blue' : 'red',
            ready: false,
            isOwner: false,
            joinedAtMs: Date.now(),
          });
        }
        joinedCustomRoomCode = code;
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_start' && joinedCustomRoomCode && lobbyUid) {
        const room = fpsCustomRooms.get(joinedCustomRoomCode);
        if (!room || room.ownerUid !== lobbyUid) return;
        if (room.members.length < 2) {
          ws.send(
            JSON.stringify({
              type: 'fps_custom_room_error',
              payload: { messageAr: 'يجب تواجد لاعبين حقيقيين على الأقل لبدء المواجهة.' },
            })
          );
          return;
        }
        const matchRoomCode = `CR_${room.roomCode}_${Math.floor(100 + Math.random() * 899)}`;
        room.matchRoomCode = matchRoomCode;
        room.status = 'in_match';
        for (const m of room.members) {
          sendToUserSockets(
            m.uid,
            JSON.stringify({
              type: 'fps_custom_room_launch',
              payload: {
                roomCode: room.roomCode,
                matchRoomCode,
                mode: 'tdm',
                mapId: room.mapId,
                durationSec: room.durationSec,
                noBots: true,
                preferredTeam: m.team,
                customMapData: room.mapId === 'custom_map' ? room.customMapData ?? null : null,
              },
            })
          );
        }
        broadcastCustomRoom(room);
        return;
      }

      if (msg.type === 'custom_room_leave' && joinedCustomRoomCode && lobbyUid) {
        leaveCustomRoomMember(joinedCustomRoomCode, lobbyUid);
        joinedCustomRoomCode = null;
        return;
      }

      // --- In-Match Combat Arena Sync ---
      if (msg.type === 'join_fps_room') {
        const roomCode = sanitizeRoomCode(p.roomCode) || 'FPS_BR';
        const mode = sanitizeText(p.mode, 24, 'battle_royale');
        const uid = sanitizeText(p.uid, 64, `u_${Math.random().toString(36).slice(2, 8)}`);
        const username = sanitizeText(p.username, 24, 'مقاتل');
        const characterId = sanitizeText(p.characterId, 40, 'mc_flame_hood');
        const weaponId = sanitizeText(p.weaponId, 36, 'm416');
        const skinHex = sanitizeText(p.skinHex, 16, '#facc15');
        const preferredTeam = sanitizeText(p.preferredTeam, 10, '');

        if (joinedRoom && joinedUid) {
          fpsRooms.get(joinedRoom)?.players.delete(joinedUid);
        }

        let room = fpsRooms.get(roomCode);
        if (!room) {
          room = { roomCode, mode, players: new Map() };
          fpsRooms.set(roomCode, room);
        }

        let team: 'blue' | 'red' | 'ffa' = 'ffa';
        if (
          mode === 'tdm' ||
          mode === 'quad_team' ||
          mode === 'weapon_master' ||
          mode === 'domination' ||
          mode === 'sniper_only' ||
          mode === 'search_destroy'
        ) {
          const blues = Array.from(room.players.values()).filter((x) => x.team === 'blue').length;
          const reds = Array.from(room.players.values()).filter((x) => x.team === 'red').length;
          if (preferredTeam === 'blue' && blues < 10) {
            team = 'blue';
          } else if (preferredTeam === 'red' && reds < 10) {
            team = 'red';
          } else {
            team = blues <= reds ? 'blue' : 'red';
          }
        }

        room.players.set(uid, {
          uid,
          username,
          characterId,
          team,
          x: 0,
          y: 0,
          z: 18,
          yaw: 0,
          pitch: 0,
          weaponId,
          skinHex,
          dance: 'none',
          isSliding: false,
          isCrouching: false,
          isReloading: false,
          kills: 0,
          score: 0,
          hp: 100,
          alive: true,
          socket: ws,
        });
        joinedRoom = roomCode;
        joinedUid = uid;
        onlinePresence.set(uid, {
          uid,
          username,
          status: `في قتال (${mode})`,
          roomCode,
          lastSeen: Date.now(),
        });
        broadcastFpsRoom(room);
        return;
      }

      if (!joinedRoom || !joinedUid) return;
      const room = fpsRooms.get(joinedRoom);
      const peer = room?.players.get(joinedUid);
      if (!room || !peer) return;

      if (msg.type === 'fps_state') {
        peer.x = clampNum(p.x, -250, 250, peer.x);
        peer.y = clampNum(p.y, -2, 160, peer.y);
        peer.z = clampNum(p.z, -250, 250, peer.z);
        peer.yaw = clampNum(p.yaw, -100, 100, peer.yaw);
        peer.pitch = clampNum(p.pitch, -2, 2, peer.pitch);
        peer.weaponId = sanitizeText(p.weaponId, 36, peer.weaponId);
        peer.skinHex = sanitizeText(p.skinHex, 16, peer.skinHex);
        peer.dance = sanitizeText(p.dance, 20, 'none');
        peer.isSliding = Boolean(p.isSliding);
        peer.isCrouching = Boolean(p.isCrouching);
        peer.isReloading = Boolean(p.isReloading);
        peer.kills = clampNum(p.kills, 0, 500, peer.kills);
        peer.score = clampNum(p.score, 0, 50000, peer.score);
        peer.hp = clampNum(p.hp, 0, 100, peer.hp);
        peer.alive = Boolean(p.alive);
        onlinePresence.set(peer.uid, {
          uid: peer.uid,
          username: peer.username,
          status: `في قتال (${room.mode})`,
          roomCode: room.roomCode,
          lastSeen: Date.now(),
        });
        broadcastFpsRoom(room);
      } else if (msg.type === 'fps_hit') {
        const targetUid = sanitizeText(p.targetUid, 64, '');
        const target = room.players.get(targetUid);
        if (target && target.socket.readyState === WebSocket.OPEN) {
          target.socket.send(
            JSON.stringify({
              type: 'fps_incoming_hit',
              payload: {
                damage: clampNum(p.damage, 5, 220, 25),
                headshot: Boolean(p.headshot),
                attackerName: peer.username,
                weaponNameAr: sanitizeText(p.weaponNameAr, 32, 'سلاح'),
              },
            })
          );
        }
      } else if (msg.type === 'leave_fps_room') {
        room.players.delete(joinedUid);
        if (room.players.size === 0) fpsRooms.delete(joinedRoom);
        else broadcastFpsRoom(room);
        joinedRoom = null;
        joinedUid = null;
      }
    });

    ws.on('close', () => {
      if (joinedRoom && joinedUid) {
        const room = fpsRooms.get(joinedRoom);
        if (room) {
          room.players.delete(joinedUid);
          if (room.players.size === 0) fpsRooms.delete(joinedRoom);
          else broadcastFpsRoom(room);
        }
      }
      if (lobbyUid) {
        const set = lobbySockets.get(lobbyUid);
        set?.delete(ws);
        const remaining = set ? set.size : 0;
        if (remaining === 0) {
          lobbySockets.delete(lobbyUid);
          if (joinedSquadCode) {
            leaveSquadMember(joinedSquadCode, lobbyUid);
          }
          if (joinedCustomRoomCode) {
            leaveCustomRoomMember(joinedCustomRoomCode, lobbyUid);
          }
        }
      }
    });
  });

  // --- Game 3: THE BUTCHER JAFARITO (SXF4) Co-op Escape Arena WebSocket ---
  const broadcastJafaritoRoom = (room: JafaritoRoomRuntime) => {
    const members = Array.from(room.members.values());
    const packet = JSON.stringify({
      type: 'jafarito_room_state',
      payload: {
        roomCode: room.roomCode,
        hostUid: room.hostUid,
        difficulty: room.difficulty,
        status: room.status,
        members,
      },
    });
    for (const sock of room.sockets.values()) {
      if (sock.readyState === WebSocket.OPEN) sock.send(packet);
    }
  };

  const sendToJafaritoUser = (uid: string, packet: string): boolean => {
    const sockets = jafaritoUserSockets.get(uid);
    if (!sockets || sockets.size === 0) return false;
    let delivered = false;
    for (const sock of sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(packet);
        delivered = true;
      }
    }
    return delivered;
  };

  jafaritoWss.on('connection', (ws) => {
    let joinedJafCode: string | null = null;
    let joinedJafUid: string | null = null;
    let registeredJafUid: string | null = null;

    const registerJafSocket = (uid: string) => {
      if (registeredJafUid && registeredJafUid !== uid) {
        const old = jafaritoUserSockets.get(registeredJafUid);
        old?.delete(ws);
        if (old && old.size === 0) jafaritoUserSockets.delete(registeredJafUid);
      }
      registeredJafUid = uid;
      let set = jafaritoUserSockets.get(uid);
      if (!set) {
        set = new Set();
        jafaritoUserSockets.set(uid, set);
      }
      set.add(ws);
    };

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }
      const p = msg.payload ?? {};

      if (msg.type === 'jafarito_register') {
        const uid = sanitizeText(p.uid, 64, '');
        if (uid) registerJafSocket(uid);
        return;
      }

      if (msg.type === 'jafarito_room_create') {
        const uid = sanitizeText(p.uid, 64, '');
        if (!uid) return;
        registerJafSocket(uid);
        let code = sanitizeRoomCode(p.roomCode);
        if (!code || jafaritoRooms.has(code)) {
          code = `JAF${Math.floor(1000 + Math.random() * 8999)}`;
        }
        const difficulty = sanitizeJafaritoDifficulty(p.difficulty);
        const room: JafaritoRoomRuntime = {
          roomCode: code,
          hostUid: uid,
          difficulty,
          status: 'lobby',
          members: new Map(),
          sockets: new Map(),
        };
        room.members.set(uid, {
          uid,
          username: sanitizeText(p.username, 24, 'الناجي'),
          ready: true,
          isHost: true,
          alive: true,
          escaped: false,
          x: 0,
          y: 0,
          z: 7,
          yaw: 0,
          flashlightOn: true,
          hiding: false,
        });
        room.sockets.set(uid, ws);
        jafaritoRooms.set(code, room);
        joinedJafCode = code;
        joinedJafUid = uid;
        broadcastJafaritoRoom(room);
        return;
      }

      if (msg.type === 'jafarito_room_join') {
        const uid = sanitizeText(p.uid, 64, '');
        const code = sanitizeRoomCode(p.roomCode);
        if (!uid || !code) return;
        registerJafSocket(uid);
        const room = jafaritoRooms.get(code);
        if (!room) {
          ws.send(
            JSON.stringify({
              type: 'jafarito_room_error',
              payload: { messageAr: 'لم يتم العثور على غرفة بهذا الكود.' },
            })
          );
          return;
        }
        if (!room.members.has(uid) && room.members.size >= 4) {
          ws.send(
            JSON.stringify({
              type: 'jafarito_room_error',
              payload: { messageAr: 'الغرفة ممتلئة (4/4 ناجين).' },
            })
          );
          return;
        }
        room.members.set(uid, {
          uid,
          username: sanitizeText(p.username, 24, 'ناجٍ'),
          ready: false,
          isHost: room.hostUid === uid,
          alive: true,
          escaped: false,
          x: 0,
          y: 0,
          z: 7,
          yaw: 0,
          flashlightOn: true,
          hiding: false,
        });
        room.sockets.set(uid, ws);
        joinedJafCode = code;
        joinedJafUid = uid;
        broadcastJafaritoRoom(room);
        return;
      }

      if (msg.type === 'jafarito_room_invite') {
        const toUid = sanitizeText(p.toUid, 64, '');
        const code = sanitizeRoomCode(p.roomCode) || joinedJafCode || '';
        const room = code ? jafaritoRooms.get(code) : undefined;
        if (!toUid || !room) return;
        const delivered = sendToJafaritoUser(
          toUid,
          JSON.stringify({
            type: 'jafarito_room_invite',
            payload: {
              roomCode: room.roomCode,
              fromUsername: sanitizeText(p.fromUsername, 24, 'صديق'),
              difficulty: room.difficulty,
              createdAtMs: Date.now(),
            },
          })
        );
        ws.send(
          JSON.stringify({
            type: 'jafarito_room_invite_ack',
            payload: { toUid, delivered },
          })
        );
        return;
      }

      if (!joinedJafCode || !joinedJafUid) return;
      const room = jafaritoRooms.get(joinedJafCode);
      const mem = room?.members.get(joinedJafUid);
      if (!room || !mem) return;

      if (msg.type === 'jafarito_room_ready') {
        mem.ready = mem.isHost ? true : Boolean(p.ready);
        broadcastJafaritoRoom(room);
      } else if (msg.type === 'jafarito_room_start') {
        if (room.hostUid !== joinedJafUid) return;
        room.difficulty = sanitizeJafaritoDifficulty(p.difficulty ?? room.difficulty);
        room.status = 'playing';
        for (const m of room.members.values()) {
          m.alive = true;
          m.escaped = false;
        }
        const packet = JSON.stringify({
          type: 'jafarito_room_launch',
          payload: { roomCode: room.roomCode, difficulty: room.difficulty },
        });
        for (const sock of room.sockets.values()) {
          if (sock.readyState === WebSocket.OPEN) sock.send(packet);
        }
        broadcastJafaritoRoom(room);
      } else if (msg.type === 'jafarito_player_state') {
        mem.x = clampNum(p.x, -40, 40, mem.x);
        mem.y = clampNum(p.y, -10, 20, mem.y);
        mem.z = clampNum(p.z, -40, 40, mem.z);
        mem.yaw = clampNum(p.yaw, -100, 100, mem.yaw);
        mem.flashlightOn = Boolean(p.flashlightOn);
        mem.hiding = Boolean(p.hiding);
        mem.alive = p.alive === undefined ? mem.alive : Boolean(p.alive);
        mem.escaped = Boolean(p.escaped);
        broadcastJafaritoRoom(room);
      } else if (msg.type === 'jafarito_world_event') {
        const packet = JSON.stringify({
          type: 'jafarito_world_event',
          payload: {
            fromUid: joinedJafUid,
            kind: sanitizeText(p.kind, 32, 'sync'),
            targetId: sanitizeText(p.targetId, 48, ''),
            value: p.value,
          },
        });
        for (const [uid, sock] of room.sockets.entries()) {
          if (uid !== joinedJafUid && sock.readyState === WebSocket.OPEN) sock.send(packet);
        }
      } else if (msg.type === 'jafarito_monster_state') {
        if (room.hostUid !== joinedJafUid) return;
        const packet = JSON.stringify({
          type: 'jafarito_monster_state',
          payload: {
            x: clampNum(p.x, -40, 40, 0),
            y: clampNum(p.y, -10, 20, 0),
            z: clampNum(p.z, -40, 40, 0),
            yaw: clampNum(p.yaw, -100, 100, 0),
            anim: sanitizeText(p.anim, 24, 'walk'),
            state: sanitizeText(p.state, 24, 'patrol'),
          },
        });
        for (const [uid, sock] of room.sockets.entries()) {
          if (uid !== joinedJafUid && sock.readyState === WebSocket.OPEN) sock.send(packet);
        }
      } else if (msg.type === 'jafarito_end') {
        if (p.outcome === 'victory') room.status = 'victory';
        else if (p.outcome === 'gameover') room.status = 'gameover';
        broadcastJafaritoRoom(room);
      } else if (msg.type === 'jafarito_leave') {
        room.members.delete(joinedJafUid);
        room.sockets.delete(joinedJafUid);
        if (room.members.size === 0) {
          jafaritoRooms.delete(joinedJafCode);
        } else {
          if (room.hostUid === joinedJafUid) {
            const first = Array.from(room.members.values())[0];
            if (first) {
              first.isHost = true;
              first.ready = true;
              room.hostUid = first.uid;
            }
          }
          broadcastJafaritoRoom(room);
        }
        joinedJafCode = null;
        joinedJafUid = null;
      }
    });

    ws.on('close', () => {
      if (registeredJafUid) {
        const set = jafaritoUserSockets.get(registeredJafUid);
        set?.delete(ws);
        if (set && set.size === 0) jafaritoUserSockets.delete(registeredJafUid);
      }
      if (joinedJafCode && joinedJafUid) {
        const room = jafaritoRooms.get(joinedJafCode);
        if (room) {
          room.members.delete(joinedJafUid);
          room.sockets.delete(joinedJafUid);
          if (room.members.size === 0) {
            jafaritoRooms.delete(joinedJafCode);
          } else {
            if (room.hostUid === joinedJafUid) {
              const first = Array.from(room.members.values())[0];
              if (first) {
                first.isHost = true;
                first.ready = true;
                room.hostUid = first.uid;
              }
            }
            broadcastJafaritoRoom(room);
          }
        }
      }
    });
  });

  wss.on('connection', (ws) => {
    let joinedRoomCode: string | null = null;
    let joinedPlayerId: string | null = null;

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }

      const type = msg.type;
      const p = msg.payload ?? {};

      if (type === 'join_room') {
        const roomCode = sanitizeRoomCode(p.roomCode) || 'RAID101';
        const requestedMode = sanitizeMode(p.mode);
        const bossDef = getBossDef(p.bossId);
        const uid = sanitizeText(p.uid, 64, `p_${Math.random().toString(36).slice(2, 8)}`);
        const username = sanitizeText(p.username, 24, 'بطل شعشبون');
        const characterId = sanitizeText(p.characterId, 40, 'mc_flame_hood');

        if (joinedRoomCode && joinedPlayerId) {
          const oldRoom = rooms.get(joinedRoomCode);
          oldRoom?.players.delete(joinedPlayerId);
        }

        let room = rooms.get(roomCode);
        if (!room) {
          const pvpBiomes: WorldBiome[] = ['islands', 'desert', 'snow', 'castles', 'fantasy'];
          const biome: WorldBiome =
            requestedMode === 'coop_boss'
              ? bossDef.biome
              : pvpBiomes[Math.floor(Math.random() * pvpBiomes.length)];
          room = {
            roomCode,
            mode: requestedMode,
            maxPlayers: getModeMaxPlayers(requestedMode),
            biome,
            boss: bossDef,
            bossHp: bossDef.maxHp,
            bossX: 960,
            bossY: ARENA_FLOOR_Y,
            bossDir: -1,
            bossAttackPhase: 'idle',
            phaseTimerMs: 1400,
            nextProjId: 1,
            bossProjectiles: [],
            playerProjectiles: [],
            status: requestedMode === 'coop_boss' ? 'fighting' : 'waiting',
            winnerTeam: null,
            players: new Map(),
            lastTickAt: Date.now(),
            roundGeneration: 1,
          };
          rooms.set(roomCode, room);
        }

        if (!room.players.has(uid) && room.players.size >= room.maxPlayers) {
          ws.send(JSON.stringify({ type: 'room_full', payload: { roomCode } }));
          return;
        }

        let team: 'red' | 'blue' | 'coop' = 'coop';
        let startX = 180 + room.players.size * 65;
        let facing: 1 | -1 = 1;
        const maxHp = room.mode === 'coop_boss' ? 5 : 100;

        if (room.mode === '1v1') {
          const blueTaken = Array.from(room.players.values()).some((pl) => pl.team === 'blue' && pl.id !== uid);
          team = blueTaken ? 'red' : 'blue';
          startX = team === 'blue' ? 210 : 1070;
          facing = team === 'blue' ? 1 : -1;
        } else if (room.mode === '2v2') {
          const blueCount = Array.from(room.players.values()).filter((pl) => pl.team === 'blue' && pl.id !== uid).length;
          const redCount = Array.from(room.players.values()).filter((pl) => pl.team === 'red' && pl.id !== uid).length;
          team = blueCount <= redCount ? 'blue' : 'red';
          startX = team === 'blue' ? 170 + blueCount * 85 : 1110 - redCount * 85;
          facing = team === 'blue' ? 1 : -1;
        }

        const playerRuntime: RoomPlayerRuntime = {
          id: uid,
          username,
          characterId,
          team,
          x: startX,
          y: ARENA_FLOOR_Y - 36,
          vx: 0,
          vy: 0,
          facing,
          animState: 'idle',
          hp: maxHp,
          maxHp,
          damageDealt: 0,
          socket: ws,
          lastAttackAt: 0,
          lastMeleeAt: 0,
        };

        room.players.set(uid, playerRuntime);
        joinedRoomCode = roomCode;
        joinedPlayerId = uid;

        evaluateMatchReadyStatus(room);
        broadcastRoom(room);
        return;
      }

      if (!joinedRoomCode || !joinedPlayerId) return;
      const room = rooms.get(joinedRoomCode);
      const player = room?.players.get(joinedPlayerId);
      if (!room || !player) return;

      if (type === 'player_state') {
        player.x = clampNum(p.x, 30, 1250, player.x);
        player.y = clampNum(p.y, 40, ARENA_FLOOR_Y, player.y);
        player.vx = clampNum(p.vx, -900, 900, 0);
        player.vy = clampNum(p.vy, -1200, 1200, 0);
        player.facing = p.facing === -1 ? -1 : 1;
        const validAnim: CharacterAnimState[] = [
          'idle',
          'walk',
          'run',
          'slide',
          'jump',
          'land',
          'fall',
          'death',
          'victory',
          'ability',
        ];
        if (typeof p.animState === 'string' && validAnim.includes(p.animState as CharacterAnimState)) {
          player.animState = p.animState as CharacterAnimState;
        }
        if (typeof p.characterId === 'string') {
          player.characterId = sanitizeText(p.characterId, 40, player.characterId);
        }
      } else if (type === 'fire_shot') {
        if (room.status !== 'fighting' || player.hp <= 0) return;
        const now = Date.now();
        if (now - player.lastAttackAt < 240) return;
        player.lastAttackAt = now;

        const sx = clampNum(p.x, 20, 1260, player.x);
        const sy = clampNum(p.y, 30, ARENA_FLOOR_Y, player.y - 8);
        const vx = clampNum(p.vx, -850, 850, player.facing * 660);
        const vy = clampNum(p.vy, -450, 450, 0);
        const damage = clampNum(p.damage, 8, 30, 18);
        const color = clampNum(p.color, 0, 0xffffff, 0xfacc15);

        room.playerProjectiles.push({
          id: room.nextProjId++,
          ownerId: player.id,
          team: player.team,
          x: sx,
          y: sy,
          vx,
          vy,
          damage,
          color,
          life: 1.8,
        });
        broadcastRoom(room);
      } else if (type === 'melee_hit') {
        if (room.mode === 'coop_boss' || room.status !== 'fighting' || player.hp <= 0) return;
        const now = Date.now();
        if (now - player.lastMeleeAt < 350) return;
        player.lastMeleeAt = now;

        const targetId = typeof p.targetId === 'string' ? p.targetId : '';
        const target = room.players.get(targetId);
        if (!target || target.id === player.id || target.team === player.team || target.hp <= 0) return;

        const dist = Math.hypot(player.x - target.x, player.y - target.y);
        if (dist > 140) return;

        const dmg = clampNum(p.damage, 8, 28, 18);
        target.hp = Math.max(0, target.hp - dmg);
        player.damageDealt += dmg;
        checkPvpWinner(room);
        broadcastRoom(room);
      } else if (type === 'attack_boss') {
        if (room.mode !== 'coop_boss' || room.status !== 'fighting' || player.hp <= 0) return;
        const now = Date.now();
        if (now - player.lastAttackAt < 220) return;
        player.lastAttackAt = now;

        const dmg = clampNum(p.damage, 10, 320, 60);
        room.bossHp = Math.max(0, room.bossHp - dmg);
        player.damageDealt += dmg;
        if (room.bossHp <= 0) {
          room.status = 'victory';
          room.winnerTeam = 'coop';
          room.bossProjectiles = [];
        }
        broadcastRoom(room);
      } else if (type === 'player_hurt') {
        if (room.mode !== 'coop_boss' || room.status !== 'fighting' || player.hp <= 0) return;
        const dmg = clampNum(p.damage, 1, 2, 1);
        player.hp = Math.max(0, player.hp - dmg);
        broadcastRoom(room);
      } else if (type === 'restart_battle') {
        resetRoomBattle(room);
        broadcastRoom(room);
      } else if (type === 'leave_room') {
        room.players.delete(joinedPlayerId);
        if (room.players.size === 0) {
          rooms.delete(joinedRoomCode);
        } else {
          evaluateMatchReadyStatus(room);
          broadcastRoom(room);
        }
        joinedRoomCode = null;
        joinedPlayerId = null;
      }
    });

    ws.on('close', () => {
      if (joinedRoomCode && joinedPlayerId) {
        const room = rooms.get(joinedRoomCode);
        if (room) {
          room.players.delete(joinedPlayerId);
          if (room.players.size === 0) {
            rooms.delete(joinedRoomCode);
          } else {
            evaluateMatchReadyStatus(room);
            broadcastRoom(room);
          }
        }
      }
    });
  });

  // ============================================================================
  // SHASHA BOON CHAINS 3D Co-op Multiplayer (/ws/chains-arena)
  // ============================================================================
  const VALID_CHAINS_ANIMS: ChainsAnimState[] = [
    'idle',
    'walk',
    'run',
    'jump',
    'fall',
    'impact',
    'climb',
    'hang',
    'pull',
  ];

  const repackChainsSlots = (room: ChainsRoomRuntime) => {
    let idx = 0;
    for (const pl of room.players.values()) {
      pl.slotIndex = idx++;
    }
    if (!room.players.has(room.hostUid)) {
      const first = Array.from(room.players.values())[0];
      if (first) room.hostUid = first.uid;
    }
  };

  const broadcastChainsRoom = (room: ChainsRoomRuntime) => {
    const players: ChainsOnlinePlayerState[] = Array.from(room.players.values())
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((pl) => ({
        uid: pl.uid,
        username: pl.username,
        characterId: pl.characterId,
        slotIndex: pl.slotIndex,
        x: pl.x,
        y: pl.y,
        z: pl.z,
        vx: pl.vx,
        vy: pl.vy,
        vz: pl.vz,
        yaw: pl.yaw,
        animState: pl.animState,
        grounded: pl.grounded,
        hanging: pl.hanging,
        climbing: pl.climbing,
        pulling: pl.pulling,
        connected: pl.connected,
      }));
    const payload: ChainsRoomStatePayload = {
      roomCode: room.roomCode,
      hostUid: room.hostUid,
      isPublic: room.isPublic,
      maxPlayers: room.maxPlayers,
      checkpointIndex: room.checkpointIndex,
      status: room.status,
      teamRespawnSeq: room.teamRespawnSeq,
      victoryAtMs: room.victoryAtMs,
      players,
    };
    const packet = JSON.stringify({ type: 'chains_room_state', payload });
    for (const sock of room.sockets.values()) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(packet);
      }
    }
    room.dirty = false;
  };

  const removeChainsPlayerImmediate = (roomCode: string, uid: string) => {
    const room = chainsRooms.get(roomCode);
    if (!room) return;
    const pl = room.players.get(uid);
    if (pl?.disconnectTimer) clearTimeout(pl.disconnectTimer);
    room.players.delete(uid);
    room.sockets.delete(uid);
    if (room.players.size === 0) {
      chainsRooms.delete(roomCode);
      return;
    }
    repackChainsSlots(room);
    broadcastChainsRoom(room);
  };

  const sendToChainsUser = (uid: string, packet: string): boolean => {
    let sent = sendToUserSockets(uid, packet);
    const sockets = chainsUserSockets.get(uid);
    if (sockets) {
      for (const s of sockets) {
        if (s.readyState === WebSocket.OPEN) {
          s.send(packet);
          sent = true;
        }
      }
    }
    return sent;
  };

  chainsWss.on('connection', (ws) => {
    let registeredUid: string | null = null;
    let joinedCode: string | null = null;
    let joinedUid: string | null = null;

    const registerUserSock = (uid: string) => {
      if (registeredUid && registeredUid !== uid) {
        const old = chainsUserSockets.get(registeredUid);
        old?.delete(ws);
        if (old && old.size === 0) chainsUserSockets.delete(registeredUid);
      }
      registeredUid = uid;
      let set = chainsUserSockets.get(uid);
      if (!set) {
        set = new Set();
        chainsUserSockets.set(uid, set);
      }
      set.add(ws);
    };

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }
      const p = msg.payload ?? {};

      if (msg.type === 'chains_register') {
        const uid = sanitizeText(p.uid, 64, '');
        if (uid) registerUserSock(uid);
        return;
      }

      if (msg.type === 'chains_room_create') {
        const uid = sanitizeText(p.uid, 64, '');
        if (!uid) return;
        registerUserSock(uid);
        if (joinedCode && joinedUid) {
          removeChainsPlayerImmediate(joinedCode, joinedUid);
        }
        let code = sanitizeRoomCode(p.roomCode);
        if (!code || chainsRooms.has(code)) {
          code = `CHN${Math.floor(1000 + Math.random() * 8999)}`;
        }
        const maxPlayers = Math.round(clampNum(p.maxPlayers, 2, 4, 4));
        const checkpointIndex = Math.round(clampNum(p.checkpointIndex, 0, 14, 0));
        const x = clampNum(p.x, -650, 650, 0);
        const y = clampNum(p.y, -60, 360, 0.15);
        const z = clampNum(p.z, -650, 650, 2.5);

        const room: ChainsRoomRuntime = {
          roomCode: code,
          hostUid: uid,
          isPublic: p.isPublic !== false,
          maxPlayers,
          checkpointIndex,
          status: 'active',
          teamRespawnSeq: 0,
          victoryAtMs: null,
          dirty: false,
          players: new Map(),
          sockets: new Map(),
        };
        room.players.set(uid, {
          uid,
          username: sanitizeText(p.username, 24, 'بطل شعشبون'),
          characterId: sanitizeText(p.characterId, 40, 'mc_flame_hood'),
          slotIndex: 0,
          x,
          y,
          z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: 0,
          animState: 'idle',
          grounded: true,
          hanging: false,
          climbing: false,
          pulling: false,
          connected: true,
          lastSeenMs: Date.now(),
          disconnectTimer: null,
        });
        room.sockets.set(uid, ws);
        chainsRooms.set(code, room);
        joinedCode = code;
        joinedUid = uid;
        broadcastChainsRoom(room);
        return;
      }

      if (msg.type === 'chains_room_join') {
        const uid = sanitizeText(p.uid, 64, '');
        const code = sanitizeRoomCode(p.roomCode);
        if (!uid || !code) return;
        registerUserSock(uid);

        if (joinedCode && joinedCode !== code && joinedUid) {
          removeChainsPlayerImmediate(joinedCode, joinedUid);
        }

        let room = chainsRooms.get(code);
        if (!room) {
          if (p.allowCreateIfMissing) {
            room = {
              roomCode: code,
              hostUid: uid,
              isPublic: p.isPublic !== false,
              maxPlayers: Math.round(clampNum(p.maxPlayers, 2, 4, 4)),
              checkpointIndex: Math.round(clampNum(p.checkpointIndex, 0, 14, 0)),
              status: 'active',
              teamRespawnSeq: 0,
              victoryAtMs: null,
              dirty: false,
              players: new Map(),
              sockets: new Map(),
            };
            chainsRooms.set(code, room);
          } else {
            ws.send(
              JSON.stringify({
                type: 'chains_room_error',
                payload: { messageAr: 'لم يتم العثور على غرفة بهذا الكود.' },
              })
            );
            return;
          }
        }

        const existing = room.players.get(uid);
        if (!existing && room.players.size >= room.maxPlayers) {
          ws.send(
            JSON.stringify({
              type: 'chains_room_error',
              payload: { messageAr: `الغرفة ممتلئة (${room.maxPlayers}/${room.maxPlayers}).` },
            })
          );
          return;
        }

        if (existing) {
          if (existing.disconnectTimer) {
            clearTimeout(existing.disconnectTimer);
            existing.disconnectTimer = null;
          }
          existing.connected = true;
          existing.username = sanitizeText(p.username, 24, existing.username);
          existing.characterId = sanitizeText(p.characterId, 40, existing.characterId);
          existing.lastSeenMs = Date.now();
        } else {
          // Spawn new teammate near host or room checkpoint
          const host = room.players.get(room.hostUid) ?? Array.from(room.players.values())[0];
          const slotIdx = room.players.size;
          const sx = host ? host.x + (slotIdx % 2 === 0 ? -1.4 : 1.4) : clampNum(p.x, -650, 650, 0);
          const sy = host ? host.y + 0.1 : clampNum(p.y, -60, 360, 0.15);
          const sz = host ? host.z + 1.2 : clampNum(p.z, -650, 650, 2.5);
          room.players.set(uid, {
            uid,
            username: sanitizeText(p.username, 24, 'لاعب متعاون'),
            characterId: sanitizeText(p.characterId, 40, 'mc_flame_hood'),
            slotIndex: slotIdx,
            x: sx,
            y: sy,
            z: sz,
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: 0,
            animState: 'idle',
            grounded: true,
            hanging: false,
            climbing: false,
            pulling: false,
            connected: true,
            lastSeenMs: Date.now(),
            disconnectTimer: null,
          });
        }
        room.sockets.set(uid, ws);
        joinedCode = code;
        joinedUid = uid;
        broadcastChainsRoom(room);
        return;
      }

      if (msg.type === 'chains_room_invite') {
        const toUid = sanitizeText(p.toUid, 64, '');
        const code = sanitizeRoomCode(p.roomCode) || joinedCode || '';
        const room = code ? chainsRooms.get(code) : undefined;
        if (!toUid || !room) return;
        const delivered = sendToChainsUser(
          toUid,
          JSON.stringify({
            type: 'chains_room_invite',
            payload: {
              roomCode: room.roomCode,
              fromUsername: sanitizeText(p.fromUsername, 24, 'صديق'),
              checkpointIndex: room.checkpointIndex,
              playerCount: room.players.size,
              maxPlayers: room.maxPlayers,
              createdAtMs: Date.now(),
            },
          })
        );
        ws.send(
          JSON.stringify({
            type: 'chains_room_invite_ack',
            payload: { toUid, delivered },
          })
        );
        return;
      }

      if (!joinedCode || !joinedUid) return;
      const room = chainsRooms.get(joinedCode);
      const pl = room?.players.get(joinedUid);
      if (!room || !pl) return;

      if (msg.type === 'chains_player_state') {
        pl.x = clampNum(p.x, -650, 650, pl.x);
        pl.y = clampNum(p.y, -60, 360, pl.y);
        pl.z = clampNum(p.z, -650, 650, pl.z);
        pl.vx = clampNum(p.vx, -60, 60, 0);
        pl.vy = clampNum(p.vy, -60, 60, 0);
        pl.vz = clampNum(p.vz, -60, 60, 0);
        pl.yaw = clampNum(p.yaw, -100, 100, 0);
        pl.grounded = Boolean(p.grounded);
        pl.hanging = Boolean(p.hanging);
        pl.climbing = Boolean(p.climbing);
        pl.pulling = Boolean(p.pulling);
        pl.connected = true;
        pl.lastSeenMs = Date.now();
        if (typeof p.animState === 'string' && VALID_CHAINS_ANIMS.includes(p.animState as ChainsAnimState)) {
          pl.animState = p.animState as ChainsAnimState;
        }
        room.dirty = true;
      } else if (msg.type === 'chains_checkpoint') {
        const idx = Math.round(clampNum(p.checkpointIndex, 0, 14, room.checkpointIndex));
        if (idx > room.checkpointIndex) {
          room.checkpointIndex = idx;
          if (idx >= 14 && room.status !== 'victory') {
            room.status = 'victory';
            room.victoryAtMs = Date.now();
          }
          broadcastChainsRoom(room);
        }
      } else if (msg.type === 'chains_shatter') {
        const shatterId = sanitizeText(p.id, 64, '');
        if (shatterId) {
          const pkt = JSON.stringify({ type: 'chains_shatter', payload: { id: shatterId } });
          for (const [uid, sock] of room.sockets.entries()) {
            if (uid !== joinedUid && sock.readyState === WebSocket.OPEN) {
              sock.send(pkt);
            }
          }
        }
      } else if (msg.type === 'chains_team_respawn') {
        room.teamRespawnSeq += 1;
        broadcastChainsRoom(room);
      } else if (msg.type === 'chains_room_leave') {
        removeChainsPlayerImmediate(joinedCode, joinedUid);
        joinedCode = null;
        joinedUid = null;
      }
    });

    ws.on('close', () => {
      if (registeredUid) {
        const set = chainsUserSockets.get(registeredUid);
        set?.delete(ws);
        if (set && set.size === 0) chainsUserSockets.delete(registeredUid);
      }
      if (joinedCode && joinedUid) {
        const room = chainsRooms.get(joinedCode);
        const pl = room?.players.get(joinedUid);
        if (room && pl) {
          if (room.sockets.get(joinedUid) === ws) {
            room.sockets.delete(joinedUid);
          }
          pl.connected = false;
          const activeOthers = Array.from(room.players.values()).some(
            (other) => other.uid !== joinedUid && other.connected
          );
          if (!activeOthers) {
            // Keep room alive for 15s reconnect grace window even if last player dropped momentarily
            if (pl.disconnectTimer) clearTimeout(pl.disconnectTimer);
            const rCode = joinedCode;
            const uId = joinedUid;
            pl.disconnectTimer = setTimeout(() => {
              removeChainsPlayerImmediate(rCode, uId);
            }, 15000);
          } else {
            if (pl.disconnectTimer) clearTimeout(pl.disconnectTimer);
            const rCode = joinedCode;
            const uId = joinedUid;
            pl.disconnectTimer = setTimeout(() => {
              removeChainsPlayerImmediate(rCode, uId);
            }, 15000);
            broadcastChainsRoom(room);
          }
        }
      }
    });
  });

  setInterval(() => {
    for (const room of chainsRooms.values()) {
      if (room.dirty && room.sockets.size > 0) {
        broadcastChainsRoom(room);
      }
    }
  }, 45);

  setInterval(tickRooms, 50);

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Shaashboon full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
