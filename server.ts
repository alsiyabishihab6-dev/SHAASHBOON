import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ChainsAnimState,
  ChainsOnlinePlayerState,
  ChainsRoomStatePayload,
  CharacterAnimState,
  EcosystemGameId,
  FpsCustomRoomMode,
  FpsCustomRoomTeam,
  FpsMapId,
  FpsWeaponId,
  JafaritoDifficulty,
  OnlineArenaPlayerState,
  OnlineBossDef,
  OnlineGameMode,
  OnlineRoomStatePayload,
  UnifiedGameInvite,
  UnifiedRoomParticipant,
  UnifiedRoomState,
  WorldBiome,
} from './src/game/types';
import {
  cancelFriendRequestTx,
  checkDisplayNameAvailability,
  createGuestAccount,
  findGuestByDeviceKey,
  getFriendsStateForUid,
  getGuestByUid,
  getPublicPlayerPreviewByQuery,
  getRecentMatches,
  getRecoveryVaultById,
  GuestRow,
  isUniqueDisplayNamesEnabled,
  recordMatchResult,
  removeFriendTx,
  respondFriendRequestTx,
  rotateGuestSessionToken,
  sendFriendRequestTx,
  serializeGuestAccount,
  SHA_PLAYER_ID_REGEX,
  signDeviceChallenge,
  sqliteDb,
  syncGuestCloudSave,
  updateGuestAvatar,
  updateGuestDisplayName,
  upsertRecoveryVault,
  verifyDeviceChallenge,
  verifySessionToken,
} from './src/server/db';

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
              recordMatchResult({
                gameId: 'shaashboon',
                roomCode: room.roomCode,
                mode: room.mode,
                winnerUid: owner?.id ?? null,
                participants: Array.from(room.players.values()).map((pl) => ({
                  uid: pl.id,
                  username: pl.username,
                  team: pl.team,
                  damageDealt: Math.round(pl.damageDealt),
                })),
                summary: { outcome: 'victory', bossId: room.boss.id },
              });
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
          if (checkPvpWinner(room)) {
            const winnerPlayer = Array.from(room.players.values()).find(
              (pl) => pl.team === room.winnerTeam
            );
            recordMatchResult({
              gameId: 'shaashboon',
              roomCode: room.roomCode,
              mode: room.mode,
              winnerUid: winnerPlayer?.id ?? null,
              participants: Array.from(room.players.values()).map((pl) => ({
                uid: pl.id,
                username: pl.username,
                team: pl.team,
                damageDealt: Math.round(pl.damageDealt),
              })),
              summary: { outcome: 'victory', winnerTeam: room.winnerTeam },
            });
          }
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
          recordMatchResult({
            gameId: 'shaashboon',
            roomCode: room.roomCode,
            mode: room.mode,
            winnerUid: null,
            participants: Array.from(room.players.values()).map((pl) => ({
              uid: pl.id,
              username: pl.username,
              team: pl.team,
              damageDealt: Math.round(pl.damageDealt),
            })),
            summary: { outcome: 'defeat', bossId: room.boss.id },
          });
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
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  const ALLOWED_NATIVE_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'capacitor://localhost',
    'ionic://localhost',
  ]);
  const ALLOWED_APP_HOSTS = new Set([
    'ais-dev-fo6hlmvnpcairpqapgqqpv-1006837147331.europe-west2.run.app',
    'ais-pre-fo6hlmvnpcairpqapgqqpv-1006837147331.europe-west2.run.app',
    'ais-mob-fo6hlmvnpcairpqapgqqpv-1006837147331.europe-west2.run.app',
  ]);

  const GUEST_COOKIE_NAME = 'sha_guest_sid';

  const parseCookies = (cookieHeader: unknown): Record<string, string> => {
    const out: Record<string, string> = {};
    if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
    for (const part of cookieHeader.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      if (k) {
        try {
          out[k] = decodeURIComponent(v);
        } catch {
          out[k] = v;
        }
      }
    }
    return out;
  };

  const ENV_CORS_ALLOWED = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const isOriginAllowed = (origin: string, forwardedHost: string): boolean => {
    if (!origin) return false;
    if (ALLOWED_NATIVE_ORIGINS.has(origin) || ENV_CORS_ALLOWED.has(origin)) return true;
    try {
      const parsed = new URL(origin);
      return (
        ALLOWED_APP_HOSTS.has(parsed.host) ||
        ENV_CORS_ALLOWED.has(parsed.origin) ||
        ENV_CORS_ALLOWED.has(parsed.host) ||
        parsed.host.endsWith('.run.app') ||
        (Boolean(forwardedHost) && parsed.host === forwardedHost)
      );
    } catch {
      return false;
    }
  };

  const extractSessionTokenFromHeaders = (
    headers: http.IncomingHttpHeaders,
    urlStr?: string
  ): string | null => {
    const authHdr = typeof headers.authorization === 'string' ? headers.authorization.trim() : '';
    if (authHdr.toLowerCase().startsWith('bearer ')) {
      const bearer = authHdr.slice(7).trim();
      if (bearer) return bearer;
    }
    if (urlStr) {
      const qIdx = urlStr.indexOf('?');
      if (qIdx >= 0) {
        const params = new URLSearchParams(urlStr.slice(qIdx + 1));
        const t = params.get('token');
        if (t && t.trim()) return t.trim();
      }
    }
    const cookies = parseCookies(headers.cookie);
    return cookies[GUEST_COOKIE_NAME] || null;
  };

  const authenticateGuestRequest = (req: express.Request): GuestRow | null => {
    const tok = extractSessionTokenFromHeaders(req.headers, req.originalUrl);
    return verifySessionToken(tok);
  };

  const isHttpsRequest = (req: express.Request): boolean => {
    if (req.secure) return true;
    const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    return proto.includes('https');
  };

  const setGuestSessionCookie = (req: express.Request, res: express.Response, token: string): void => {
    const encoded = encodeURIComponent(token);
    if (isHttpsRequest(req)) {
      res.setHeader(
        'Set-Cookie',
        `${GUEST_COOKIE_NAME}=${encoded}; HttpOnly; Path=/; Max-Age=31536000; SameSite=None; Secure; Partitioned`
      );
    } else {
      res.setHeader(
        'Set-Cookie',
        `${GUEST_COOKIE_NAME}=${encoded}; HttpOnly; Path=/; Max-Age=31536000; SameSite=Lax`
      );
    }
  };

  const verifyMutationOriginOrHeader = (req: express.Request): boolean => {
    const authHdr = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    if (authHdr.toLowerCase().startsWith('bearer ')) return true;
    if (req.headers['x-requested-with'] === 'ShaashboonClient') return true;
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const forwardedHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
    if (origin && isOriginAllowed(origin, forwardedHost)) return true;
    return !origin;
  };

  const normalizeDevicePublicJwk = (
    raw: unknown
  ): { canonicalJson: string; publicKey: crypto.KeyObject } | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (
      obj.kty !== 'EC' ||
      obj.crv !== 'P-256' ||
      typeof obj.x !== 'string' ||
      typeof obj.y !== 'string' ||
      obj.x.length < 30 ||
      obj.x.length > 90 ||
      obj.y.length < 30 ||
      obj.y.length > 90
    ) {
      return null;
    }
    const cleanJwk: crypto.JsonWebKey = {
      kty: 'EC',
      crv: 'P-256',
      x: obj.x,
      y: obj.y,
    };
    try {
      const publicKey = crypto.createPublicKey({ key: cleanJwk, format: 'jwk' });
      const canonicalJson = JSON.stringify(cleanJwk);
      return { canonicalJson, publicKey };
    } catch {
      return null;
    }
  };

  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const forwardedHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');

    if (origin && isOriginAllowed(origin, forwardedHost)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    let dbOk = false;
    try {
      const row = sqliteDb.prepare('SELECT 1 AS ok').get() as { ok?: number } | undefined;
      dbOk = row?.ok === 1;
    } catch {
      dbOk = false;
    }
    if (!dbOk) {
      res.status(503).json({ ok: false, db: 'error', status: 'degraded', timestamp: Date.now() });
      return;
    }
    res.json({ ok: true, db: 'sqlite', status: 'healthy', timestamp: Date.now() });
  });

  app.get('/api/guest/config', (_req, res) => {
    res.json({ uniqueDisplayNames: isUniqueDisplayNamesEnabled() });
  });

  app.post('/api/guest/bootstrap', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const parsedKey = normalizeDevicePublicJwk(req.body?.devicePubJwk);
    const authed = authenticateGuestRequest(req);
    if (authed) {
      const { guest, token } = rotateGuestSessionToken(
        authed.uid,
        !authed.device_pub_jwk && parsedKey ? parsedKey.canonicalJson : undefined
      );
      setGuestSessionCookie(req, res, token);
      res.json({
        ok: true,
        guest: serializeGuestAccount(guest),
        sessionToken: token,
        isNew: false,
      });
      return;
    }

    if (parsedKey) {
      const existingByKey = findGuestByDeviceKey(parsedKey.canonicalJson);
      if (existingByKey) {
        res.json({ ok: true, requiresDeviceChallenge: true });
        return;
      }
    }

    const preferredName = typeof req.body?.preferredName === 'string' ? req.body.preferredName : null;
    const avatarId = typeof req.body?.avatarId === 'string' ? req.body.avatarId : null;
    const { guest, token } = createGuestAccount({
      devicePubJwk: parsedKey?.canonicalJson ?? null,
      preferredName,
      avatarId,
    });
    setGuestSessionCookie(req, res, token);
    res.json({
      ok: true,
      guest: serializeGuestAccount(guest),
      sessionToken: token,
      isNew: true,
    });
  });

  app.post('/api/guest/challenge', (req, res) => {
    const parsedKey = normalizeDevicePublicJwk(req.body?.devicePubJwk);
    if (!parsedKey) {
      res.status(400).json({ ok: false, messageAr: 'مفتاح الجهاز غير صالح.' });
      return;
    }
    const existing = findGuestByDeviceKey(parsedKey.canonicalJson);
    if (!existing) {
      res.status(404).json({ ok: false, messageAr: 'الجهاز غير مسجل بعد.' });
      return;
    }
    const challenge = signDeviceChallenge(parsedKey.canonicalJson);
    res.json({ ok: true, ...challenge });
  });

  app.post('/api/guest/verify-device', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const parsedKey = normalizeDevicePublicJwk(req.body?.devicePubJwk);
    const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce.trim() : '';
    const expiresAt = typeof req.body?.expiresAt === 'number' ? req.body.expiresAt : 0;
    const sig = typeof req.body?.sig === 'string' ? req.body.sig.trim() : '';
    const signatureB64 = typeof req.body?.signatureB64 === 'string' ? req.body.signatureB64.trim() : '';

    if (!parsedKey || !nonce || !sig || !signatureB64) {
      res.status(400).json({ ok: false, messageAr: 'بيانات التحقق من الجهاز غير مكتملة.' });
      return;
    }
    if (!verifyDeviceChallenge(nonce, expiresAt, sig, parsedKey.canonicalJson)) {
      res.status(401).json({ ok: false, messageAr: 'انتهت صلاحية تحدي الجهاز أو التوقيع غير صالح.' });
      return;
    }
    const existing = findGuestByDeviceKey(parsedKey.canonicalJson);
    if (!existing) {
      res.status(404).json({ ok: false, messageAr: 'لا يوجد حساب مرتبط بهذا الجهاز.' });
      return;
    }
    let verified = false;
    try {
      const challengeMsg = Buffer.from(`shaashboon_challenge:${nonce}:${expiresAt}`, 'utf8');
      const sigBytes = Buffer.from(signatureB64, 'base64');
      verified = crypto.verify(
        'sha256',
        challengeMsg,
        { key: parsedKey.publicKey, dsaEncoding: 'ieee-p1363' },
        sigBytes
      );
    } catch {
      verified = false;
    }
    if (!verified) {
      res.status(401).json({ ok: false, messageAr: 'فشل التحقق التشفيري من هوية الجهاز.' });
      return;
    }

    const { guest, token } = rotateGuestSessionToken(existing.uid);
    setGuestSessionCookie(req, res, token);
    res.json({
      ok: true,
      guest: serializeGuestAccount(guest),
      sessionToken: token,
    });
  });

  app.get('/api/guest/me', (req, res) => {
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    res.json({ ok: true, guest: serializeGuestAccount(authed) });
  });

  app.get('/api/guest/check-name', (req, res) => {
    const authed = authenticateGuestRequest(req);
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    const check = checkDisplayNameAvailability(rawName, authed?.uid ?? null);
    res.json({ ok: true, ...check, uniqueEnabled: isUniqueDisplayNamesEnabled() });
  });

  app.get('/api/players/lookup', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const player = getPublicPlayerPreviewByQuery(q);
    res.json({ ok: true, player });
  });

  app.get('/api/matches/recent', (req, res) => {
    const limitNum = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    res.json({ ok: true, matches: getRecentMatches(Number.isFinite(limitNum) ? limitNum : 20) });
  });

  let onGuestProfileUpdated: (guest: GuestRow) => void = () => {};
  let notifyFriendsSync: (uids: string[]) => void = () => {};

  app.patch('/api/guest/name', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const rawName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
    const result = updateGuestDisplayName(authed.uid, rawName);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, messageAr: result.messageAr });
      return;
    }
    onGuestProfileUpdated(result.guest);
    res.json({ ok: true, guest: serializeGuestAccount(result.guest) });
  });

  app.patch('/api/guest/avatar', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const rawAvatar = typeof req.body?.avatarId === 'string' ? req.body.avatarId : 'mc_flame_hood';
    const updated = updateGuestAvatar(authed.uid, rawAvatar);
    if (!updated) {
      res.status(404).json({ ok: false, messageAr: 'الحساب غير موجود.' });
      return;
    }
    onGuestProfileUpdated(updated);
    res.json({ ok: true, guest: serializeGuestAccount(updated) });
  });

  app.post('/api/guest/sync', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const updated = syncGuestCloudSave(authed.uid, {
      coins: typeof body.coins === 'number' ? body.coins : undefined,
      highestUnlockedLevel:
        typeof body.highestUnlockedLevel === 'number' ? body.highestUnlockedLevel : undefined,
      selectedCharacterId:
        typeof body.selectedCharacterId === 'string' ? body.selectedCharacterId : undefined,
      avatarId: typeof body.avatarId === 'string' ? body.avatarId : undefined,
      purchasedCharacters: Array.isArray(body.purchasedCharacters)
        ? body.purchasedCharacters.map(String)
        : undefined,
      totalEnemiesDefeated:
        typeof body.totalEnemiesDefeated === 'number' ? body.totalEnemiesDefeated : undefined,
      totalBossesDefeated:
        typeof body.totalBossesDefeated === 'number' ? body.totalBossesDefeated : undefined,
      totalSecretsFound:
        typeof body.totalSecretsFound === 'number' ? body.totalSecretsFound : undefined,
      saveBlob:
        body.saveBlob && typeof body.saveBlob === 'object' && !Array.isArray(body.saveBlob)
          ? (body.saveBlob as Record<string, unknown>)
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ ok: false, messageAr: 'الحساب غير موجود.' });
      return;
    }
    if (updated.avatar_id !== authed.avatar_id) {
      onGuestProfileUpdated(updated);
    }
    res.json({ ok: true, guest: serializeGuestAccount(updated) });
  });

  app.get('/api/friends/state', (req, res) => {
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    res.json({ ok: true, ...getFriendsStateForUid(authed.uid) });
  });

  app.post('/api/friends/request', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const target = typeof req.body?.target === 'string' ? req.body.target : '';
    const result = sendFriendRequestTx(authed.uid, target);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, messageAr: result.messageAr });
      return;
    }
    notifyFriendsSync([authed.uid, result.toUid]);
    res.json({
      ok: true,
      requestId: result.requestId,
      toUid: result.toUid,
      toUsername: result.toUsername,
      toPlayerId: result.toPlayerId,
    });
  });

  app.post('/api/friends/respond', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const accept = Boolean(req.body?.accept);
    if (!requestId) {
      res.status(400).json({ ok: false, messageAr: 'معرّف الطلب غير صالح.' });
      return;
    }
    const result = respondFriendRequestTx(authed.uid, requestId, accept);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, messageAr: result.messageAr });
      return;
    }
    notifyFriendsSync([result.fromUid, result.toUid]);
    res.json({ ok: true, accepted: result.accepted });
  });

  app.delete('/api/friends/request/:id', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const canceled = cancelFriendRequestTx(authed.uid, req.params.id);
    if (!canceled.ok) {
      res.status(404).json({ ok: false, messageAr: 'الطلب غير موجود أو لا يخصك.' });
      return;
    }
    notifyFriendsSync(canceled.toUid ? [authed.uid, canceled.toUid] : [authed.uid]);
    res.json({ ok: true });
  });

  app.delete('/api/friends/:friendUid', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const friendUid = sanitizeText(req.params.friendUid, 64, '');
    if (!friendUid) {
      res.status(400).json({ ok: false, messageAr: 'معرّف الصديق غير صالح.' });
      return;
    }
    removeFriendTx(authed.uid, friendUid);
    notifyFriendsSync([authed.uid, friendUid]);
    res.json({ ok: true });
  });

  app.post('/api/recovery/vault', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const vaultId = typeof req.body?.vaultId === 'string' ? req.body.vaultId.trim() : '';
    const verifierHash =
      typeof req.body?.verifierHash === 'string' ? req.body.verifierHash.trim() : '';
    const salt = typeof req.body?.salt === 'string' ? req.body.salt.trim() : '';
    const iv = typeof req.body?.iv === 'string' ? req.body.iv.trim() : '';
    const ciphertext = typeof req.body?.ciphertext === 'string' ? req.body.ciphertext.trim() : '';
    if (
      !/^[a-f0-9]{64}$/i.test(vaultId) ||
      !/^[a-f0-9]{64}$/i.test(verifierHash) ||
      !salt ||
      !iv ||
      !ciphertext ||
      ciphertext.length > 100_000
    ) {
      res.status(400).json({ ok: false, messageAr: 'بيانات خزنة الاسترداد غير صالحة.' });
      return;
    }
    upsertRecoveryVault({
      vaultId,
      ownerUid: authed.uid,
      playerId: authed.player_id,
      verifierHash,
      salt,
      iv,
      ciphertext,
    });
    const refreshed = getGuestByUid(authed.uid) ?? authed;
    res.json({ ok: true, guest: serializeGuestAccount(refreshed) });
  });

  app.post('/api/recovery/restore', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const vaultId = typeof req.body?.vaultId === 'string' ? req.body.vaultId.trim() : '';
    const verifierHash =
      typeof req.body?.verifierHash === 'string' ? req.body.verifierHash.trim() : '';
    if (!/^[a-f0-9]{64}$/i.test(vaultId) || !/^[a-f0-9]{64}$/i.test(verifierHash)) {
      res.status(400).json({ ok: false, messageAr: 'مفتاح الاسترداد أو الرمز السري غير صالح.' });
      return;
    }
    const vault = getRecoveryVaultById(vaultId);
    if (!vault) {
      res.status(404).json({ ok: false, messageAr: 'مفتاح الاسترداد غير موجود أو غير صحيح.' });
      return;
    }
    const a = Buffer.from(verifierHash.toLowerCase(), 'utf8');
    const b = Buffer.from(vault.verifier_hash.toLowerCase(), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ ok: false, messageAr: 'الرمز السري (PIN) غير صحيح لهذا المفتاح.' });
      return;
    }
    const owner = getGuestByUid(vault.owner_uid);
    if (!owner) {
      res.status(404).json({ ok: false, messageAr: 'لم يتم العثور على سجل الحساب الأصلي.' });
      return;
    }
    const parsedNewDeviceKey = normalizeDevicePublicJwk(req.body?.devicePubJwk);
    const { guest: rotatedGuest, token } = rotateGuestSessionToken(
      owner.uid,
      parsedNewDeviceKey?.canonicalJson
    );
    setGuestSessionCookie(req, res, token);
    res.json({
      ok: true,
      vault: {
        playerId: vault.player_id,
        salt: vault.salt,
        iv: vault.iv,
        ciphertext: vault.ciphertext,
      },
      guest: serializeGuestAccount(rotatedGuest),
      sessionToken: token,
    });
  });

  app.post('/api/matches/record', (req, res) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ ok: false, messageAr: 'طلب غير مصرح به.' });
      return;
    }
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false, messageAr: 'جلسة الضيف غير نشطة.' });
      return;
    }
    const gameId = sanitizeEcoGameId(req.body?.gameId);
    const roomCode = sanitizeRoomCode(req.body?.roomCode) || 'SOLO';
    const mode = sanitizeText(req.body?.mode, 32, 'match');
    const participants = Array.isArray(req.body?.participants)
      ? req.body.participants.slice(0, 24)
      : [{ uid: authed.uid, playerId: authed.player_id, displayName: authed.display_name }];
    const summary =
      req.body?.summary && typeof req.body.summary === 'object' && !Array.isArray(req.body.summary)
        ? (req.body.summary as Record<string, unknown>)
        : {};
    recordMatchResult({
      gameId,
      roomCode,
      mode,
      winnerUid: typeof req.body?.won === 'boolean' && req.body.won ? authed.uid : null,
      participants,
      summary,
    });
    res.json({ ok: true });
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
  const chainsRooms = new Map<string, ChainsRoomRuntime>();
  const chainsUserSockets = new Map<string, Set<WebSocket>>();
  const lobbySockets = new Map<string, Set<WebSocket>>();
  const ecosystemSockets = new Map<string, Set<WebSocket>>();
  const ecosystemRooms = new Map<
    string,
    UnifiedRoomState & {
      subMode?: string;
      difficulty?: JafaritoDifficulty;
      disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
    }
  >();
  const pendingEcosystemInvites = new Map<string, UnifiedGameInvite[]>();
  const onlinePresence = new Map<
    string,
    {
      uid: string;
      playerId?: string;
      username: string;
      avatarId?: string;
      currentGame?: EcosystemGameId | 'hub';
      status: string;
      roomCode: string;
      lastSeen: number;
    }
  >();

  const sanitizeEcoGameId = (raw: unknown): EcosystemGameId => {
    if (raw === 'shaashboon' || raw === 'harb' || raw === 'chains' || raw === 'jafarito') {
      return raw;
    }
    return 'shaashboon';
  };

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
    ];
    return typeof raw === 'string' && valid.includes(raw as FpsMapId)
      ? (raw as FpsMapId)
      : 'cyber_city';
  };

  const sanitizeJafaritoDifficulty = (raw: unknown): JafaritoDifficulty => {
    if (raw === 'easy' || raw === 'medium' || raw === 'hard' || raw === 'impossible') return raw;
    return 'medium';
  };

  app.post('/api/fps/heartbeat', (req, res) => {
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false });
      return;
    }
    const currentGameRaw = req.body?.currentGame;
    const currentGame: EcosystemGameId | 'hub' =
      currentGameRaw === 'shaashboon' ||
      currentGameRaw === 'harb' ||
      currentGameRaw === 'chains' ||
      currentGameRaw === 'jafarito'
        ? currentGameRaw
        : 'hub';
    const status = sanitizeText(req.body?.status, 40, 'في اللوبي');
    const roomCode = sanitizeRoomCode(req.body?.roomCode);
    onlinePresence.set(authed.uid, {
      uid: authed.uid,
      playerId: authed.player_id,
      username: authed.display_name,
      avatarId: authed.avatar_id,
      currentGame,
      status,
      roomCode,
      lastSeen: Date.now(),
    });
    res.json({ ok: true });
  });

  app.post('/api/platform/presence', (req, res) => {
    const authed = authenticateGuestRequest(req);
    if (!authed) {
      res.status(401).json({ ok: false });
      return;
    }
    const currentGameRaw = req.body?.currentGame;
    const currentGame: EcosystemGameId | 'hub' =
      currentGameRaw === 'shaashboon' ||
      currentGameRaw === 'harb' ||
      currentGameRaw === 'chains' ||
      currentGameRaw === 'jafarito'
        ? currentGameRaw
        : 'hub';
    const status = sanitizeText(req.body?.status, 40, 'متصل الآن');
    const roomCode = sanitizeRoomCode(req.body?.roomCode);
    onlinePresence.set(authed.uid, {
      uid: authed.uid,
      playerId: authed.player_id,
      username: authed.display_name,
      avatarId: authed.avatar_id,
      currentGame,
      status,
      roomCode,
      lastSeen: Date.now(),
    });
    res.json({ ok: true });
  });

  app.get('/api/fps/online-users', (_req, res) => {
    const cutoff = Date.now() - 45000;
    const users = [];
    for (const [uid, entry] of onlinePresence.entries()) {
      if (entry.lastSeen < cutoff) {
        onlinePresence.delete(uid);
      } else {
        users.push({
          uid: entry.uid,
          playerId: entry.playerId,
          username: entry.username,
          avatarId: entry.avatarId,
          currentGame: entry.currentGame ?? 'hub',
          status: entry.status,
          roomCode: entry.roomCode,
        });
      }
    }
    res.json({ users });
  });

  app.get('/api/platform/online-users', (_req, res) => {
    const cutoff = Date.now() - 45000;
    const users = [];
    for (const [uid, entry] of onlinePresence.entries()) {
      if (entry.lastSeen < cutoff) {
        onlinePresence.delete(uid);
      } else {
        users.push({
          uid: entry.uid,
          playerId: entry.playerId,
          displayName: entry.username,
          avatarId: entry.avatarId,
          currentGame: entry.currentGame ?? 'hub',
          status: entry.status,
          roomCode: entry.roomCode,
        });
      }
    }
    res.json({ users });
  });

  app.get('/api/platform/rooms', (_req, res) => {
    const list = Array.from(ecosystemRooms.values())
      .filter((r) => !r.isPrivate && r.status === 'lobby' && r.participants.length > 0)
      .map((r) => ({
        roomCode: r.roomCode,
        gameId: r.gameId,
        hostUid: r.hostUid,
        hostName: r.participants.find((m) => m.isHost)?.displayName ?? 'مضيف',
        playerCount: r.participants.length,
        maxPlayers: r.maxPlayers,
      }));
    res.json({ rooms: list });
  });

  app.get('/api/platform/invites/:uid', (req, res) => {
    const authed = authenticateGuestRequest(req);
    const paramUid = sanitizeText(req.params.uid, 64, '');
    if (!authed || authed.uid !== paramUid) {
      res.status(403).json({ invites: [] });
      return;
    }
    const cutoff = Date.now() - 180_000;
    const list = (pendingEcosystemInvites.get(authed.uid) ?? []).filter((inv) => inv.createdAtMs >= cutoff);
    if (list.length === 0) {
      pendingEcosystemInvites.delete(authed.uid);
    } else {
      pendingEcosystemInvites.set(authed.uid, list);
    }
    res.json({ invites: list });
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
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const fpsWss = new WebSocketServer({ noServer: true });
  const jafaritoWss = new WebSocketServer({ noServer: true });
  const chainsWss = new WebSocketServer({ noServer: true });
  const ecosystemWss = new WebSocketServer({ noServer: true });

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
    } else if (pathname === '/ws/ecosystem') {
      ecosystemWss.handleUpgrade(request, socket, head, (ws) => {
        ecosystemWss.emit('connection', ws, request);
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

  const resolveWsGuest = (
    request: http.IncomingMessage,
    payloadToken?: unknown
  ): GuestRow | null => {
    if (typeof payloadToken === 'string' && payloadToken.trim()) {
      const fromPayload = verifySessionToken(payloadToken.trim());
      if (fromPayload) return fromPayload;
    }
    const hdrToken = extractSessionTokenFromHeaders(request.headers, request.url);
    return verifySessionToken(hdrToken);
  };

  fpsWss.on('connection', (ws, request) => {
    let joinedRoom: string | null = null;
    let joinedUid: string | null = null;
    let lobbyUid: string | null = null;
    let joinedSquadCode: string | null = null;
    let joinedCustomRoomCode: string | null = null;
    let authedGuest: GuestRow | null = resolveWsGuest(request);

    const ensureAuthed = (tokenCandidate?: unknown, errType = 'fps_custom_room_error'): GuestRow | null => {
      const resolved =
        resolveWsGuest(request, tokenCandidate) ??
        (authedGuest ? getGuestByUid(authedGuest.uid) : null);
      if (resolved) {
        authedGuest = resolved;
        return resolved;
      }
      ws.send(
        JSON.stringify({
          type: errType,
          payload: { messageAr: 'يجب تفعيل جلسة الضيف أولاً.' },
        })
      );
      return null;
    };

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
        const guest = ensureAuthed(p.authToken, 'fps_squad_error');
        if (!guest) return;
        registerLobbySocket(guest.uid);
        onlinePresence.set(guest.uid, {
          uid: guest.uid,
          playerId: guest.player_id,
          username: guest.display_name,
          avatarId: guest.avatar_id,
          currentGame: 'harb',
          status: 'في اللوبي',
          roomCode: joinedSquadCode ?? '',
          lastSeen: Date.now(),
        });
        return;
      }

      if (msg.type === 'squad_join') {
        const guest = ensureAuthed(p.authToken, 'fps_squad_error');
        if (!guest) return;
        registerLobbySocket(guest.uid);
        const characterId = sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood');
        const weaponId = sanitizeText(p.weaponId, 36, 'm416');
        const skinHex = sanitizeText(p.skinHex, 16, '#facc15');
        const dance = sanitizeText(p.dance, 20, 'none');
        const mode = sanitizeText(p.mode, 24, 'quad_team');
        const mapId = sanitizeText(p.mapId, 32, 'auto');
        joinOrUpdateSquad(
          p.squadCode,
          { uid: guest.uid, username: guest.display_name, characterId, weaponId, skinHex, dance },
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
        const guest = ensureAuthed(p.authToken, 'fps_squad_error');
        if (!guest) return;
        const toUid = sanitizeText(p.toUid, 64, '');
        const code = sanitizeRoomCode(p.squadCode) || joinedSquadCode || '';
        const squad = code ? fpsSquads.get(code) : undefined;
        if (!toUid || !code) return;
        const invitePayload = {
          squadCode: code,
          fromUid: guest.uid,
          fromUsername: guest.display_name,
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
        const guest = ensureAuthed(p.authToken, 'fps_squad_error');
        if (!guest) return;
        registerLobbySocket(guest.uid);
        if (!p.accept) return;
        const characterId = sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood');
        const weaponId = sanitizeText(p.weaponId, 36, 'm416');
        const skinHex = sanitizeText(p.skinHex, 16, '#facc15');
        const dance = sanitizeText(p.dance, 20, 'none');
        const targetCode = sanitizeRoomCode(p.squadCode);
        const existingSquad = targetCode ? fpsSquads.get(targetCode) : undefined;
        joinOrUpdateSquad(
          targetCode,
          { uid: guest.uid, username: guest.display_name, characterId, weaponId, skinHex, dance },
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
        const guest = ensureAuthed(p.authToken, 'fps_custom_room_error');
        if (!guest) return;
        const uid = guest.uid;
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
          members: [
            {
              uid,
              username: guest.display_name,
              characterId: sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood'),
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
        const guest = ensureAuthed(p.authToken, 'fps_custom_room_error');
        if (!guest) return;
        const uid = guest.uid;
        const code = sanitizeRoomCode(p.roomCode);
        if (!code) return;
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
            username: guest.display_name,
            characterId: sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood'),
            weaponId: sanitizeText(p.weaponId, 36, 'm416') as FpsWeaponId,
            skinHex: sanitizeText(p.skinHex, 16, '#facc15'),
            team: assignedTeam,
            ready: false,
            isOwner: false,
            joinedAtMs: Date.now(),
          });
        } else {
          already.username = guest.display_name;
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
        const guest = ensureAuthed(p.authToken, 'fps_custom_room_error');
        if (!guest) return;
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
              fromUid: guest.uid,
              fromUsername: guest.display_name,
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
        const guest = ensureAuthed(p.authToken, 'fps_custom_room_error');
        if (!guest) return;
        const uid = guest.uid;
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
            username: guest.display_name,
            characterId: sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood'),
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
        const guest = ensureAuthed(p.authToken, 'fps_custom_room_error');
        if (!guest) return;
        const roomCode = sanitizeRoomCode(p.roomCode) || 'FPS_BR';
        const mode = sanitizeText(p.mode, 24, 'battle_royale');
        const uid = guest.uid;
        const username = guest.display_name;
        const characterId = sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood');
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
          playerId: guest.player_id,
          username,
          avatarId: guest.avatar_id,
          currentGame: 'harb',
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

  jafaritoWss.on('connection', (ws, request) => {
    let joinedJafCode: string | null = null;
    let joinedJafUid: string | null = null;
    let authedGuest: GuestRow | null = resolveWsGuest(request);

    const ensureJafAuthed = (tokenCandidate?: unknown): GuestRow | null => {
      const resolved =
        resolveWsGuest(request, tokenCandidate) ??
        (authedGuest ? getGuestByUid(authedGuest.uid) : null);
      if (resolved) {
        authedGuest = resolved;
        return resolved;
      }
      ws.send(
        JSON.stringify({
          type: 'jafarito_room_error',
          payload: { messageAr: 'يجب تفعيل جلسة الضيف أولاً.' },
        })
      );
      return null;
    };

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }
      const p = msg.payload ?? {};

      if (msg.type === 'jafarito_room_create') {
        const guest = ensureJafAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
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
          username: guest.display_name,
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
        const guest = ensureJafAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
        const code = sanitizeRoomCode(p.roomCode);
        if (!code) return;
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
          username: guest.display_name,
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
        const guest = ensureJafAuthed(p.authToken);
        if (!guest) return;
        const toUid = sanitizeText(p.toUid, 64, '');
        const code = sanitizeRoomCode(p.roomCode) || joinedJafCode || '';
        const room = code ? jafaritoRooms.get(code) : undefined;
        if (!toUid || !room) return;
        sendToUserSockets(
          toUid,
          JSON.stringify({
            type: 'jafarito_room_invite',
            payload: {
              roomCode: room.roomCode,
              fromUsername: guest.display_name,
              difficulty: room.difficulty,
              createdAtMs: Date.now(),
            },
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
        if (p.outcome === 'victory' || p.outcome === 'gameover') {
          recordMatchResult({
            gameId: 'jafarito',
            roomCode: room.roomCode,
            mode: room.difficulty,
            winnerUid: p.outcome === 'victory' ? joinedJafUid : null,
            participants: Array.from(room.members.values()).map((m) => ({
              uid: m.uid,
              username: m.username,
              escaped: m.escaped,
              alive: m.alive,
            })),
            summary: { outcome: p.outcome, difficulty: room.difficulty },
          });
        }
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

  wss.on('connection', (ws, request) => {
    let joinedRoomCode: string | null = null;
    let joinedPlayerId: string | null = null;
    let authedGuest: GuestRow | null = resolveWsGuest(request);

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
        const guest =
          resolveWsGuest(request, p.authToken) ??
          (authedGuest ? getGuestByUid(authedGuest.uid) : null);
        if (!guest) {
          ws.send(
            JSON.stringify({
              type: 'room_error',
              payload: { messageAr: 'يجب تفعيل جلسة الضيف أولاً.' },
            })
          );
          return;
        }
        authedGuest = guest;
        const roomCode = sanitizeRoomCode(p.roomCode) || 'RAID101';
        const requestedMode = sanitizeMode(p.mode);
        const bossDef = getBossDef(p.bossId);
        const uid = guest.uid;
        const username = guest.display_name;
        const characterId = sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood');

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
        if (checkPvpWinner(room)) {
          const winnerPlayer = Array.from(room.players.values()).find(
            (pl) => pl.team === room.winnerTeam
          );
          recordMatchResult({
            gameId: 'shaashboon',
            roomCode: room.roomCode,
            mode: room.mode,
            winnerUid: winnerPlayer?.id ?? null,
            participants: Array.from(room.players.values()).map((pl) => ({
              uid: pl.id,
              username: pl.username,
              team: pl.team,
              damageDealt: Math.round(pl.damageDealt),
            })),
            summary: { outcome: 'victory', winnerTeam: room.winnerTeam },
          });
        }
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
          recordMatchResult({
            gameId: 'shaashboon',
            roomCode: room.roomCode,
            mode: room.mode,
            winnerUid: player.id,
            participants: Array.from(room.players.values()).map((pl) => ({
              uid: pl.id,
              username: pl.username,
              team: pl.team,
              damageDealt: Math.round(pl.damageDealt),
            })),
            summary: { outcome: 'victory', bossId: room.boss.id },
          });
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

  chainsWss.on('connection', (ws, request) => {
    let registeredUid: string | null = null;
    let joinedCode: string | null = null;
    let joinedUid: string | null = null;
    let authedGuest: GuestRow | null = resolveWsGuest(request);

    const ensureChainsAuthed = (tokenCandidate?: unknown): GuestRow | null => {
      const resolved =
        resolveWsGuest(request, tokenCandidate) ??
        (authedGuest ? getGuestByUid(authedGuest.uid) : null);
      if (resolved) {
        authedGuest = resolved;
        return resolved;
      }
      ws.send(
        JSON.stringify({
          type: 'chains_room_error',
          payload: { messageAr: 'يجب تفعيل جلسة الضيف أولاً.' },
        })
      );
      return null;
    };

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
        const guest = ensureChainsAuthed(p.authToken);
        if (!guest) return;
        registerUserSock(guest.uid);
        return;
      }

      if (msg.type === 'chains_room_create') {
        const guest = ensureChainsAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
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
          username: guest.display_name,
          characterId: sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood'),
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
        const guest = ensureChainsAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
        const code = sanitizeRoomCode(p.roomCode);
        if (!code) return;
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
          existing.username = guest.display_name;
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
            username: guest.display_name,
            characterId: sanitizeText(p.characterId, 40, guest.avatar_id || 'mc_flame_hood'),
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
        const guest = ensureChainsAuthed(p.authToken);
        if (!guest) return;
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
              fromUsername: guest.display_name,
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
            recordMatchResult({
              gameId: 'chains',
              roomCode: room.roomCode,
              mode: 'coop_climb',
              winnerUid: joinedUid,
              participants: Array.from(room.players.values()).map((member) => ({
                uid: member.uid,
                username: member.username,
              })),
              summary: { outcome: 'victory', checkpointIndex: idx },
            });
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

  // --- Unified Ecosystem Multiplayer & Friend Invites Hub (/ws/ecosystem) ---
  const sendToEcosystemUser = (uid: string, packet: string): boolean => {
    const socks = ecosystemSockets.get(uid);
    if (!socks || socks.size === 0) return false;
    let sent = false;
    for (const sock of socks) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(packet);
        sent = true;
      }
    }
    return sent;
  };

  const serializeEcosystemRoom = (
    room: UnifiedRoomState & { subMode?: string; difficulty?: JafaritoDifficulty }
  ): UnifiedRoomState => ({
    roomCode: room.roomCode,
    transport: 'online',
    gameId: room.gameId,
    hostUid: room.hostUid,
    isPrivate: room.isPrivate,
    maxPlayers: room.maxPlayers,
    status: room.status,
    launchRoomCode: room.launchRoomCode,
    participants: room.participants,
  });

  const broadcastEcosystemRoom = (
    room: UnifiedRoomState & { subMode?: string; difficulty?: JafaritoDifficulty }
  ) => {
    const packet = JSON.stringify({
      type: 'platform_room_state',
      payload: {
        ...serializeEcosystemRoom(room),
        subMode: room.subMode,
        difficulty: room.difficulty,
      },
    });
    for (const m of room.participants) {
      sendToEcosystemUser(m.uid, packet);
    }
  };

  const removeEcosystemMemberImmediate = (roomCode: string, uid: string) => {
    const room = ecosystemRooms.get(roomCode);
    if (!room) return;
    const t = room.disconnectTimers.get(uid);
    if (t) {
      clearTimeout(t);
      room.disconnectTimers.delete(uid);
    }
    room.participants = room.participants.filter((m) => m.uid !== uid);
    if (room.participants.length === 0) {
      ecosystemRooms.delete(roomCode);
      return;
    }
    if (room.hostUid === uid || !room.participants.some((m) => m.isHost)) {
      room.hostUid = room.participants[0].uid;
      room.participants.forEach((m, idx) => {
        m.isHost = idx === 0;
        if (idx === 0) m.ready = true;
      });
    }
    broadcastEcosystemRoom(room);
  };

  notifyFriendsSync = (uids: string[]) => {
    const packet = JSON.stringify({ type: 'platform_friends_sync', payload: { at: Date.now() } });
    for (const u of uids) {
      if (u) sendToEcosystemUser(u, packet);
    }
  };

  onGuestProfileUpdated = (updatedGuest: GuestRow) => {
    const uid = updatedGuest.uid;
    const newName = updatedGuest.display_name;
    const newAvatar = updatedGuest.avatar_id;

    const pres = onlinePresence.get(uid);
    if (pres) {
      pres.username = newName;
      pres.avatarId = newAvatar;
      pres.playerId = updatedGuest.player_id;
    }

    for (const room of ecosystemRooms.values()) {
      const m = room.participants.find((part) => part.uid === uid);
      if (m) {
        m.displayName = newName;
        m.avatarId = newAvatar;
        m.playerId = updatedGuest.player_id;
        broadcastEcosystemRoom(room);
      }
    }

    for (const room of rooms.values()) {
      const pl = room.players.get(uid);
      if (pl) {
        pl.username = newName;
        broadcastRoom(room);
      }
    }

    for (const squad of fpsSquads.values()) {
      const m = squad.members.find((mem) => mem.uid === uid);
      if (m) {
        m.username = newName;
        broadcastSquadState(squad);
      }
    }

    for (const custom of fpsCustomRooms.values()) {
      const m = custom.members.find((mem) => mem.uid === uid);
      if (m) {
        m.username = newName;
        broadcastCustomRoom(custom);
      }
    }

    for (const room of fpsRooms.values()) {
      const peer = room.players.get(uid);
      if (peer) {
        peer.username = newName;
        broadcastFpsRoom(room);
      }
    }

    for (const room of jafaritoRooms.values()) {
      const m = room.members.get(uid);
      if (m) {
        m.username = newName;
        broadcastJafaritoRoom(room);
      }
    }

    for (const room of chainsRooms.values()) {
      const pl = room.players.get(uid);
      if (pl) {
        pl.username = newName;
        broadcastChainsRoom(room);
      }
    }

    sendToEcosystemUser(
      uid,
      JSON.stringify({
        type: 'platform_profile_updated',
        payload: serializeGuestAccount(updatedGuest),
      })
    );

    const friendsState = getFriendsStateForUid(uid);
    const notifyList = [uid, ...friendsState.friends.map((f) => f.uid)];
    notifyFriendsSync(notifyList);
  };

  ecosystemWss.on('connection', (ws, request) => {
    let myUid: string | null = null;
    let joinedRoomCode: string | null = null;
    let authedGuest: GuestRow | null = resolveWsGuest(request);

    const ensureEcoAuthed = (tokenCandidate?: unknown): GuestRow | null => {
      const resolved =
        resolveWsGuest(request, tokenCandidate) ??
        (authedGuest ? getGuestByUid(authedGuest.uid) : null);
      if (resolved) {
        authedGuest = resolved;
        return resolved;
      }
      ws.send(
        JSON.stringify({
          type: 'platform_room_error',
          payload: { messageAr: 'يجب تفعيل جلسة الضيف أولاً.' },
        })
      );
      return null;
    };

    const registerEcoSocket = (uid: string) => {
      if (myUid && myUid !== uid) {
        const prev = ecosystemSockets.get(myUid);
        prev?.delete(ws);
        if (prev && prev.size === 0) ecosystemSockets.delete(myUid);
      }
      myUid = uid;
      let set = ecosystemSockets.get(uid);
      if (!set) {
        set = new Set();
        ecosystemSockets.set(uid, set);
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

      if (msg.type === 'platform_ping') {
        ws.send(JSON.stringify({ type: 'platform_pong', payload: { ts: Date.now() } }));
        return;
      }

      if (msg.type === 'platform_register') {
        const guest = ensureEcoAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
        registerEcoSocket(uid);
        const currentGame =
          p.currentGame === 'shaashboon' ||
          p.currentGame === 'harb' ||
          p.currentGame === 'chains' ||
          p.currentGame === 'jafarito'
            ? p.currentGame
            : 'hub';
        onlinePresence.set(uid, {
          uid,
          playerId: guest.player_id,
          username: guest.display_name,
          avatarId: guest.avatar_id,
          currentGame,
          status: sanitizeText(p.statusText, 40, 'متصل الآن'),
          roomCode: joinedRoomCode ?? '',
          lastSeen: Date.now(),
        });

        const queued = pendingEcosystemInvites.get(uid);
        if (queued && queued.length > 0) {
          const valid = queued.filter((inv) => Date.now() - inv.createdAtMs < 180_000);
          pendingEcosystemInvites.delete(uid);
          for (const inv of valid) {
            ws.send(JSON.stringify({ type: 'platform_invite', payload: inv }));
          }
        }

        const reconnectCode = sanitizeRoomCode(p.reconnectRoomCode);
        if (reconnectCode) {
          const existingRoom = ecosystemRooms.get(reconnectCode);
          const participant = existingRoom?.participants.find((m) => m.uid === uid);
          if (existingRoom && participant) {
            const timer = existingRoom.disconnectTimers.get(uid);
            if (timer) {
              clearTimeout(timer);
              existingRoom.disconnectTimers.delete(uid);
            }
            participant.displayName = guest.display_name;
            participant.playerId = guest.player_id;
            participant.avatarId = guest.avatar_id;
            participant.connectionState = 'connected';
            joinedRoomCode = reconnectCode;
            broadcastEcosystemRoom(existingRoom);
          }
        }
        return;
      }

      if (msg.type === 'platform_create_room') {
        const guest = ensureEcoAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
        registerEcoSocket(uid);
        if (joinedRoomCode) {
          removeEcosystemMemberImmediate(joinedRoomCode, uid);
          joinedRoomCode = null;
        }
        let code = sanitizeRoomCode(p.roomCode);
        if (!code || ecosystemRooms.has(code)) {
          code = `ECO${Math.floor(1000 + Math.random() * 8999)}`;
        }
        const gameId = sanitizeEcoGameId(p.gameId);
        const maxPlayers = clampNum(p.maxPlayers, 2, 10, 4);
        const isPrivate = p.isPrivate !== undefined ? Boolean(p.isPrivate) : true;
        const hostParticipant: UnifiedRoomParticipant = {
          uid,
          playerId: guest.player_id,
          displayName: guest.display_name,
          avatarId: guest.avatar_id,
          isHost: true,
          ready: true,
          connectionState: 'connected',
        };
        const room = {
          roomCode: code,
          transport: 'online' as const,
          gameId,
          hostUid: uid,
          isPrivate,
          maxPlayers,
          status: 'lobby' as const,
          launchRoomCode: null,
          subMode: sanitizeText(p.subMode, 24, 'coop_boss'),
          difficulty: sanitizeJafaritoDifficulty(p.difficulty),
          participants: [hostParticipant],
          disconnectTimers: new Map<string, ReturnType<typeof setTimeout>>(),
        };
        ecosystemRooms.set(code, room);
        joinedRoomCode = code;
        broadcastEcosystemRoom(room);
        return;
      }

      if (msg.type === 'platform_join_room') {
        const guest = ensureEcoAuthed(p.authToken);
        if (!guest) return;
        const uid = guest.uid;
        const code = sanitizeRoomCode(p.roomCode);
        if (!code) return;
        registerEcoSocket(uid);
        const room = ecosystemRooms.get(code);
        if (!room) {
          ws.send(
            JSON.stringify({
              type: 'platform_room_error',
              payload: { messageAr: 'لم يتم العثور على غرفة بهذا الرمز.' },
            })
          );
          return;
        }
        const existing = room.participants.find((m) => m.uid === uid);
        if (!existing && room.participants.length >= room.maxPlayers) {
          ws.send(
            JSON.stringify({
              type: 'platform_room_error',
              payload: { messageAr: 'الغرفة ممتلئة حالياً.' },
            })
          );
          return;
        }
        if (joinedRoomCode && joinedRoomCode !== code) {
          removeEcosystemMemberImmediate(joinedRoomCode, uid);
        }
        if (existing) {
          const timer = room.disconnectTimers.get(uid);
          if (timer) {
            clearTimeout(timer);
            room.disconnectTimers.delete(uid);
          }
          existing.displayName = guest.display_name;
          existing.playerId = guest.player_id;
          existing.avatarId = guest.avatar_id;
          existing.connectionState = 'connected';
        } else {
          room.participants.push({
            uid,
            playerId: guest.player_id,
            displayName: guest.display_name,
            avatarId: guest.avatar_id,
            isHost: false,
            ready: true,
            connectionState: 'connected',
          });
        }
        joinedRoomCode = code;
        broadcastEcosystemRoom(room);
        return;
      }

      if (msg.type === 'platform_set_game' && joinedRoomCode && myUid) {
        const room = ecosystemRooms.get(joinedRoomCode);
        if (!room || room.hostUid !== myUid) return;
        room.gameId = sanitizeEcoGameId(p.gameId);
        if (typeof p.subMode === 'string') {
          room.subMode = sanitizeText(p.subMode, 24, room.subMode || 'coop_boss');
        }
        if (typeof p.difficulty === 'string') {
          room.difficulty = sanitizeJafaritoDifficulty(p.difficulty);
        }
        broadcastEcosystemRoom(room);
        return;
      }

      if (msg.type === 'platform_toggle_ready' && joinedRoomCode && myUid) {
        const room = ecosystemRooms.get(joinedRoomCode);
        const me = room?.participants.find((m) => m.uid === myUid);
        if (!room || !me) return;
        me.ready = me.isHost ? true : Boolean(p.ready);
        broadcastEcosystemRoom(room);
        return;
      }

      if (msg.type === 'platform_invite' && myUid) {
        const guest = ensureEcoAuthed(p.authToken);
        if (!guest) return;
        const toUid = sanitizeText(p.toUid, 64, '');
        const code = sanitizeRoomCode(p.roomCode) || joinedRoomCode || '';
        const room = code ? ecosystemRooms.get(code) : undefined;
        if (!toUid || !code) return;
        const invite: UnifiedGameInvite = {
          inviteId: `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          fromUid: guest.uid,
          fromPlayerId: guest.player_id,
          fromDisplayName: guest.display_name,
          fromAvatarId: guest.avatar_id,
          toUid,
          gameId: room ? room.gameId : sanitizeEcoGameId(p.gameId),
          roomCode: code,
          transport: 'online',
          createdAtMs: Date.now(),
        };
        const delivered = sendToEcosystemUser(
          toUid,
          JSON.stringify({ type: 'platform_invite', payload: invite })
        );
        if (!delivered) {
          const list = pendingEcosystemInvites.get(toUid) ?? [];
          list.unshift(invite);
          pendingEcosystemInvites.set(toUid, list.slice(0, 12));
        }
        ws.send(
          JSON.stringify({
            type: 'platform_invite_ack',
            payload: { toUid, delivered, queued: !delivered },
          })
        );
        return;
      }

      if (msg.type === 'platform_start_match' && joinedRoomCode && myUid) {
        const room = ecosystemRooms.get(joinedRoomCode);
        if (!room || room.hostUid !== myUid) return;
        const gameId = sanitizeEcoGameId(p.gameId ?? room.gameId);
        room.gameId = gameId;
        const prefix =
          gameId === 'shaashboon'
            ? 'SHA'
            : gameId === 'harb'
              ? 'FPS'
              : gameId === 'chains'
                ? 'CHN'
                : 'JAF';
        const launchRoomCode = `${prefix}_${room.roomCode}`;
        room.launchRoomCode = launchRoomCode;
        room.status = 'in_match';
        const subMode = sanitizeText(p.subMode, 24, room.subMode || 'coop_boss');
        const difficulty = sanitizeJafaritoDifficulty(p.difficulty ?? room.difficulty);
        const launchPacket = JSON.stringify({
          type: 'platform_match_launch',
          payload: {
            roomCode: room.roomCode,
            launchRoomCode,
            gameId,
            subMode,
            difficulty,
            hostUid: room.hostUid,
          },
        });
        for (const m of room.participants) {
          sendToEcosystemUser(m.uid, launchPacket);
        }
        broadcastEcosystemRoom(room);
        return;
      }

      if (msg.type === 'platform_end_match' && joinedRoomCode && myUid) {
        const room = ecosystemRooms.get(joinedRoomCode);
        if (!room || room.hostUid !== myUid) return;
        room.status = 'lobby';
        room.launchRoomCode = null;
        broadcastEcosystemRoom(room);
        return;
      }

      if (msg.type === 'platform_leave_room' && joinedRoomCode && myUid) {
        removeEcosystemMemberImmediate(joinedRoomCode, myUid);
        joinedRoomCode = null;
      }
    });

    ws.on('close', () => {
      if (myUid) {
        const set = ecosystemSockets.get(myUid);
        set?.delete(ws);
        if (set && set.size === 0) {
          ecosystemSockets.delete(myUid);
          if (joinedRoomCode) {
            const room = ecosystemRooms.get(joinedRoomCode);
            const participant = room?.participants.find((m) => m.uid === myUid);
            if (room && participant) {
              participant.connectionState = 'reconnecting';
              broadcastEcosystemRoom(room);
              const rCode = joinedRoomCode;
              const uId = myUid;
              const prevTimer = room.disconnectTimers.get(uId);
              if (prevTimer) clearTimeout(prevTimer);
              room.disconnectTimers.set(
                uId,
                setTimeout(() => {
                  removeEcosystemMemberImmediate(rCode, uId);
                }, 15_000)
              );
            }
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
