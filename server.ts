import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CharacterAnimState,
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
  app.use(express.json());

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

  // --- 3D «حرب شعشبون» Online Presence & Arena Rooms ---
  interface FpsOnlinePeer {
    uid: string;
    username: string;
    characterId: string;
    team: 'blue' | 'red' | 'ffa';
    x: number;
    y: number;
    z: number;
    yaw: number;
    weaponId: string;
    skinHex: string;
    dance: string;
    isSliding: boolean;
    hp: number;
    alive: boolean;
    socket: WebSocket;
  }

  interface FpsRoomRuntime {
    roomCode: string;
    mode: string;
    players: Map<string, FpsOnlinePeer>;
  }

  const fpsRooms = new Map<string, FpsRoomRuntime>();
  const onlinePresence = new Map<
    string,
    { uid: string; username: string; status: string; roomCode: string; lastSeen: number }
  >();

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
    } else {
      socket.destroy();
    }
  });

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
      weaponId: pl.weaponId,
      skinHex: pl.skinHex,
      dance: pl.dance,
      isSliding: pl.isSliding,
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

  fpsWss.on('connection', (ws) => {
    let joinedRoom: string | null = null;
    let joinedUid: string | null = null;

    ws.on('message', (raw) => {
      let msg: { type?: string; payload?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
      } catch {
        return;
      }
      const p = msg.payload ?? {};

      if (msg.type === 'join_fps_room') {
        const roomCode = sanitizeRoomCode(p.roomCode) || 'FPS_BR';
        const mode = sanitizeText(p.mode, 24, 'battle_royale');
        const uid = sanitizeText(p.uid, 64, `u_${Math.random().toString(36).slice(2, 8)}`);
        const username = sanitizeText(p.username, 24, 'مقاتل');
        const characterId = sanitizeText(p.characterId, 40, 'mc_flame_hood');
        const weaponId = sanitizeText(p.weaponId, 16, 'm416');
        const skinHex = sanitizeText(p.skinHex, 16, '#facc15');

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
          mode === 'weapon_master' ||
          mode === 'domination' ||
          mode === 'sniper_only' ||
          mode === 'search_destroy'
        ) {
          const blues = Array.from(room.players.values()).filter((x) => x.team === 'blue').length;
          const reds = Array.from(room.players.values()).filter((x) => x.team === 'red').length;
          team = blues <= reds ? 'blue' : 'red';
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
          weaponId,
          skinHex,
          dance: 'none',
          isSliding: false,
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
        peer.weaponId = sanitizeText(p.weaponId, 16, peer.weaponId);
        peer.skinHex = sanitizeText(p.skinHex, 16, peer.skinHex);
        peer.dance = sanitizeText(p.dance, 20, 'none');
        peer.isSliding = Boolean(p.isSliding);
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

  setInterval(tickRooms, 50);

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Shaashboon full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
