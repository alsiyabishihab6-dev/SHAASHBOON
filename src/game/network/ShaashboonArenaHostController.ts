import {
  CharacterAnimState,
  OnlineArenaPlayerState,
  OnlineBossDef,
  OnlineGameMode,
  OnlineRoomStatePayload,
  WorldBiome,
} from '../types';
import {
  UnifiedGameEvent,
  UnifiedPeerPlayer,
  UnifiedRoomSession,
  UnifiedRoomSnapshot,
} from './UnifiedMultiplayerTransport';

export interface ShaashboonArenaMeta {
  mode: OnlineGameMode;
  biome: WorldBiome;
  bossId: string;
  bossNameAr: string;
  bossHp: number;
  bossMaxHp: number;
  bossX: number;
  bossY: number;
  bossDir: 1 | -1;
  bossAttackPhase: 'idle' | 'charge' | 'slam' | 'fireballs';
  bossProjectiles: Array<{ id: number; x: number; y: number; vx: number; vy: number }>;
  playerProjectiles: Array<{
    id: number;
    ownerId: string;
    team: 'red' | 'blue' | 'coop';
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: number;
  }>;
  arenaStatus: 'waiting' | 'fighting' | 'victory' | 'defeat';
  winnerTeam: 'red' | 'blue' | 'coop' | null;
  rewardCoins: number;
  roundGeneration: number;
  hpOverrides?: Record<string, number>;
  damageTotals?: Record<string, number>;
}

export function createInitialShaashboonMeta(
  mode: OnlineGameMode,
  boss: OnlineBossDef
): ShaashboonArenaMeta {
  const biome: WorldBiome = mode === '1v1' ? 'islands' : mode === '2v2' ? 'castles' : boss.biome;
  const bossNameAr =
    mode === '1v1' ? 'مواجهة 1 ضد 1' : mode === '2v2' ? 'تحدي فرق 2 ضد 2' : boss.nameAr;
  const rewardCoins = mode === '1v1' ? 120 : mode === '2v2' ? 180 : boss.rewardCoins;
  return {
    mode,
    biome,
    bossId: boss.id,
    bossNameAr,
    bossHp: boss.maxHp,
    bossMaxHp: boss.maxHp,
    bossX: 1180,
    bossY: 500,
    bossDir: -1,
    bossAttackPhase: 'idle',
    bossProjectiles: [],
    playerProjectiles: [],
    arenaStatus: 'waiting',
    winnerTeam: null,
    rewardCoins,
    roundGeneration: 1,
    hpOverrides: {},
    damageTotals: {},
  };
}

export class ShaashboonArenaHostController {
  private session: UnifiedRoomSession<ShaashboonArenaMeta>;
  private onState: (payload: OnlineRoomStatePayload) => void;
  private hostLoopTimer: number | null = null;
  private nextProjId = 1;
  private attackTick = 0;
  private unsubRoom: (() => void) | null = null;
  private unsubEv: (() => void) | null = null;
  private latestSnapshot: UnifiedRoomSnapshot<ShaashboonArenaMeta>;

  constructor(
    session: UnifiedRoomSession<ShaashboonArenaMeta>,
    onState: (payload: OnlineRoomStatePayload) => void
  ) {
    this.session = session;
    this.onState = onState;
    this.latestSnapshot = session.getSnapshot();

    this.unsubRoom = session.onRoomState((snap) => {
      this.latestSnapshot = snap;
      this.onState(this.toArenaPayload(snap));
    });

    this.unsubEv = session.onEvent((ev) => {
      this.handleIncomingEvent(ev);
    });

    // Host simulation tick (12Hz on Firestore, 20Hz on RTDB/Bluetooth)
    const intervalMs = session.transport === 'firestore' ? 130 : 55;
    this.hostLoopTimer = window.setInterval(() => {
      if (this.session.getIsHost()) {
        this.stepHostSimulation(intervalMs / 1000);
      }
    }, intervalMs);
  }

  public getLocalUid(): string {
    return this.session.myUid;
  }

  public sendLocalPlayerState(st: {
    x: number;
    y: number;
    vx?: number;
    vy?: number;
    facing: 1 | -1;
    animState: CharacterAnimState;
    characterId: string;
  }): void {
    this.session.updateMyPlayerState({
      x: Math.round(st.x),
      y: Math.round(st.y),
      vx: Math.round(st.vx ?? 0),
      vy: Math.round(st.vy ?? 0),
      facing: st.facing,
      anim: st.animState,
      characterId: st.characterId,
    });
  }

  public sendAttackBoss(damage: number): void {
    if (this.session.getIsHost()) {
      this.applyBossDamage(this.session.myUid, damage);
    } else {
      void this.session.sendEvent('attack_boss', { damage });
    }
  }

  public sendPlayerHurt(damage: number): void {
    if (this.session.getIsHost()) {
      this.applyPlayerDamage(this.session.myUid, damage);
    } else {
      void this.session.sendEvent('player_hurt', { damage });
    }
  }

  public sendFireShot(shot: { x: number; y: number; vx: number; vy: number; color: number }): void {
    if (this.session.getIsHost()) {
      this.spawnPlayerProjectile(this.session.myUid, shot);
    } else {
      void this.session.sendEvent('fire_shot', shot);
    }
  }

  public sendMeleeHit(targetId: string, damage: number): void {
    if (this.session.getIsHost()) {
      this.applyMeleeHit(this.session.myUid, targetId, damage);
    } else {
      void this.session.sendEvent('melee_hit', { targetId, damage });
    }
  }

  public sendRestartBattle(): void {
    if (this.session.getIsHost()) {
      this.restartRound();
    } else {
      void this.session.sendEvent('restart_battle', {});
    }
  }

  public startMatchNow(): void {
    if (!this.session.getIsHost()) return;
    void this.session.updateRoomMeta(
      {
        ...this.latestSnapshot.meta,
        arenaStatus: 'fighting',
      },
      'playing'
    );
  }

  public dispose(): void {
    if (this.hostLoopTimer !== null) {
      window.clearInterval(this.hostLoopTimer);
      this.hostLoopTimer = null;
    }
    this.unsubRoom?.();
    this.unsubEv?.();
    void this.session.leave();
  }

  private handleIncomingEvent(ev: UnifiedGameEvent): void {
    if (!this.session.getIsHost()) return;
    if (ev.type === 'attack_boss') {
      this.applyBossDamage(ev.senderUid, Number(ev.payload.damage || 25));
    } else if (ev.type === 'player_hurt') {
      this.applyPlayerDamage(ev.senderUid, Number(ev.payload.damage || 15));
    } else if (ev.type === 'fire_shot') {
      this.spawnPlayerProjectile(ev.senderUid, {
        x: Number(ev.payload.x || 400),
        y: Number(ev.payload.y || 500),
        vx: Number(ev.payload.vx || 600),
        vy: Number(ev.payload.vy || 0),
        color: Number(ev.payload.color || 0x38bdf8),
      });
    } else if (ev.type === 'melee_hit') {
      this.applyMeleeHit(
        ev.senderUid,
        String(ev.payload.targetId || ''),
        Number(ev.payload.damage || 25)
      );
    } else if (ev.type === 'restart_battle') {
      this.restartRound();
    }
  }

  private getResolvedPlayers(snap: UnifiedRoomSnapshot<ShaashboonArenaMeta>): OnlineArenaPlayerState[] {
    const meta = snap.meta;
    const rawList = Object.values(snap.players || {}).sort((a, b) =>
      a.uid.localeCompare(b.uid)
    );
    return rawList.map((p: UnifiedPeerPlayer, idx: number) => {
      const team: 'red' | 'blue' | 'coop' =
        meta.mode === 'coop_boss' ? 'coop' : idx % 2 === 0 ? 'blue' : 'red';
      const hp =
        meta.hpOverrides && typeof meta.hpOverrides[p.uid] === 'number'
          ? meta.hpOverrides[p.uid]
          : p.hp ?? 100;
      const damageDealt =
        meta.damageTotals && typeof meta.damageTotals[p.uid] === 'number'
          ? meta.damageTotals[p.uid]
          : p.damageDealt ?? 0;
      return {
        id: p.uid,
        username: p.username,
        characterId: p.characterId || 'mc_flame_hood',
        team,
        x: p.x ?? (team === 'red' ? 1120 : 280),
        y: p.y ?? 520,
        vx: p.vx ?? 0,
        vy: p.vy ?? 0,
        facing: (p.facing === -1 ? -1 : 1) as 1 | -1,
        animState: (p.anim as CharacterAnimState) || 'idle',
        hp,
        maxHp: 100,
        damageDealt,
      };
    });
  }

  private toArenaPayload(snap: UnifiedRoomSnapshot<ShaashboonArenaMeta>): OnlineRoomStatePayload {
    const meta = snap.meta;
    const players = this.getResolvedPlayers(snap);
    return {
      roomCode: snap.roomCode,
      mode: meta.mode,
      maxPlayers: snap.maxPlayers,
      biome: meta.biome,
      bossId: meta.bossId,
      bossNameAr: meta.bossNameAr,
      bossHp: meta.bossHp,
      bossMaxHp: meta.bossMaxHp,
      bossX: meta.bossX,
      bossY: meta.bossY,
      bossDir: meta.bossDir,
      bossAttackPhase: meta.bossAttackPhase,
      bossProjectiles: meta.bossProjectiles || [],
      playerProjectiles: (meta.playerProjectiles || []).map((pr) => ({
        id: pr.id,
        ownerId: pr.ownerId,
        team: pr.team,
        x: pr.x,
        y: pr.y,
        color: pr.color,
      })),
      status: meta.arenaStatus,
      winnerTeam: meta.winnerTeam,
      players,
      rewardCoins: meta.rewardCoins,
      roundGeneration: meta.roundGeneration ?? 1,
    };
  }

  private applyBossDamage(attackerUid: string, damage: number): void {
    const meta = { ...this.latestSnapshot.meta };
    if (meta.mode !== 'coop_boss' || meta.arenaStatus !== 'fighting') return;
    const dmg = Math.max(1, Math.min(250, Math.round(damage)));
    meta.bossHp = Math.max(0, meta.bossHp - dmg);
    const dmgMap = { ...(meta.damageTotals || {}) };
    dmgMap[attackerUid] = (dmgMap[attackerUid] ?? 0) + dmg;
    meta.damageTotals = dmgMap;
    if (meta.bossHp <= 0) {
      meta.arenaStatus = 'victory';
      meta.winnerTeam = 'coop';
    }
    void this.session.updateRoomMeta(meta, meta.arenaStatus === 'victory' ? 'finished' : 'playing');
  }

  private applyPlayerDamage(targetUid: string, damage: number): void {
    const meta = { ...this.latestSnapshot.meta };
    if (meta.arenaStatus !== 'fighting') return;
    const hpMap = { ...(meta.hpOverrides || {}) };
    const cur = hpMap[targetUid] ?? 100;
    hpMap[targetUid] = Math.max(0, cur - Math.max(1, Math.min(80, Math.round(damage))));
    meta.hpOverrides = hpMap;
    const outcome = this.evaluateWinCondition(meta);
    void this.session.updateRoomMeta(meta, outcome === 'fighting' ? 'playing' : 'finished');
  }

  private applyMeleeHit(attackerUid: string, targetId: string, damage: number): void {
    const meta = { ...this.latestSnapshot.meta };
    if (meta.arenaStatus !== 'fighting') return;
    const dmg = Math.max(1, Math.min(60, Math.round(damage)));
    const hpMap = { ...(meta.hpOverrides || {}) };
    const dmgMap = { ...(meta.damageTotals || {}) };
    hpMap[targetId] = Math.max(0, (hpMap[targetId] ?? 100) - dmg);
    dmgMap[attackerUid] = (dmgMap[attackerUid] ?? 0) + dmg;
    meta.hpOverrides = hpMap;
    meta.damageTotals = dmgMap;
    const outcome = this.evaluateWinCondition(meta);
    void this.session.updateRoomMeta(meta, outcome === 'fighting' ? 'playing' : 'finished');
  }

  private spawnPlayerProjectile(
    ownerUid: string,
    shot: { x: number; y: number; vx: number; vy: number; color: number }
  ): void {
    const meta = { ...this.latestSnapshot.meta };
    if (meta.arenaStatus !== 'fighting') return;
    const players = this.getResolvedPlayers(this.latestSnapshot);
    const owner = players.find((p) => p.id === ownerUid);
    const team: 'red' | 'blue' | 'coop' = owner?.team ?? 'coop';
    const nextProjs = [...(meta.playerProjectiles || [])].slice(-24);
    nextProjs.push({
      id: this.nextProjId++,
      ownerId: ownerUid,
      team,
      x: shot.x,
      y: shot.y,
      vx: shot.vx,
      vy: shot.vy,
      color: shot.color,
    });
    meta.playerProjectiles = nextProjs;
    void this.session.updateRoomMeta(meta);
  }

  private restartRound(): void {
    const meta = { ...this.latestSnapshot.meta };
    const hpMap: Record<string, number> = {};
    const dmgMap: Record<string, number> = {};
    for (const uid of Object.keys(this.latestSnapshot.players || {})) {
      hpMap[uid] = 100;
      dmgMap[uid] = 0;
    }
    meta.bossHp = meta.bossMaxHp;
    meta.bossX = 1180;
    meta.bossY = 500;
    meta.bossAttackPhase = 'idle';
    meta.bossProjectiles = [];
    meta.playerProjectiles = [];
    meta.winnerTeam = null;
    meta.hpOverrides = hpMap;
    meta.damageTotals = dmgMap;
    meta.roundGeneration = (meta.roundGeneration ?? 1) + 1;
    const minPlayers = meta.mode === 'coop_boss' ? 1 : 2;
    meta.arenaStatus =
      Object.keys(this.latestSnapshot.players || {}).length >= minPlayers ? 'fighting' : 'waiting';
    void this.session.updateRoomMeta(meta, meta.arenaStatus === 'fighting' ? 'playing' : 'waiting');
  }

  private evaluateWinCondition(
    meta: ShaashboonArenaMeta
  ): 'waiting' | 'fighting' | 'victory' | 'defeat' {
    const players = this.getResolvedPlayers({ ...this.latestSnapshot, meta });
    if (meta.mode === 'coop_boss') {
      if (meta.bossHp <= 0) {
        meta.arenaStatus = 'victory';
        meta.winnerTeam = 'coop';
      } else if (players.length > 0 && players.every((p) => p.hp <= 0)) {
        meta.arenaStatus = 'defeat';
        meta.winnerTeam = null;
      }
      return meta.arenaStatus;
    }

    const blues = players.filter((p) => p.team === 'blue');
    const reds = players.filter((p) => p.team === 'red');
    if (blues.length === 0 || reds.length === 0) return meta.arenaStatus;
    const blueAlive = blues.some((p) => p.hp > 0);
    const redAlive = reds.some((p) => p.hp > 0);
    if (!blueAlive && redAlive) {
      meta.arenaStatus = 'victory';
      meta.winnerTeam = 'red';
    } else if (!redAlive && blueAlive) {
      meta.arenaStatus = 'victory';
      meta.winnerTeam = 'blue';
    }
    return meta.arenaStatus;
  }

  private stepHostSimulation(dt: number): void {
    const snap = this.latestSnapshot;
    const meta = { ...snap.meta };
    const players = this.getResolvedPlayers(snap);
    const hpMap = { ...(meta.hpOverrides || {}) };
    const dmgMap = { ...(meta.damageTotals || {}) };
    let changed = false;

    const minNeeded = meta.mode === 'coop_boss' ? 1 : 2;
    if (meta.arenaStatus === 'waiting' && players.length >= minNeeded) {
      meta.arenaStatus = 'fighting';
      for (const p of players) {
        if (typeof hpMap[p.id] !== 'number') hpMap[p.id] = 100;
      }
      changed = true;
    }

    if (meta.arenaStatus !== 'fighting') {
      if (changed) {
        meta.hpOverrides = hpMap;
        void this.session.updateRoomMeta(meta, 'playing');
      }
      return;
    }

    // Move Player Projectiles & check collisions
    const activePlayerProjs = [];
    for (const pr of meta.playerProjectiles || []) {
      const nx = pr.x + pr.vx * dt;
      const ny = pr.y + pr.vy * dt;
      if (nx < -80 || nx > 1700 || ny < -80 || ny > 900) {
        changed = true;
        continue;
      }
      let hit = false;
      if (meta.mode === 'coop_boss') {
        if (Math.hypot(nx - meta.bossX, ny - meta.bossY) < 72) {
          hit = true;
          meta.bossHp = Math.max(0, meta.bossHp - 32);
          dmgMap[pr.ownerId] = (dmgMap[pr.ownerId] ?? 0) + 32;
        }
      } else {
        for (const target of players) {
          if (target.team !== pr.team && target.hp > 0) {
            if (Math.hypot(nx - target.x, ny - target.y) < 42) {
              hit = true;
              hpMap[target.id] = Math.max(0, (hpMap[target.id] ?? target.hp) - 18);
              dmgMap[pr.ownerId] = (dmgMap[pr.ownerId] ?? 0) + 18;
              break;
            }
          }
        }
      }
      changed = true;
      if (!hit) {
        activePlayerProjs.push({ ...pr, x: Math.round(nx), y: Math.round(ny) });
      }
    }
    meta.playerProjectiles = activePlayerProjs;

    // Co-op Boss AI
    if (meta.mode === 'coop_boss') {
      this.attackTick += dt;
      meta.bossX += meta.bossDir * 140 * dt;
      if (meta.bossX < 280) meta.bossDir = 1;
      if (meta.bossX > 1280) meta.bossDir = -1;

      if (this.attackTick >= 2.2) {
        this.attackTick = 0;
        const phases: Array<ShaashboonArenaMeta['bossAttackPhase']> = ['fireballs', 'charge', 'slam'];
        meta.bossAttackPhase = phases[Math.floor(Math.random() * phases.length)];
        const bossProjs = [...(meta.bossProjectiles || [])].slice(-12);
        const target = players.find((p) => p.hp > 0);
        const dx = target ? target.x - meta.bossX : -400;
        const dy = target ? target.y - meta.bossY : -40;
        const len = Math.max(1, Math.hypot(dx, dy));
        bossProjs.push({
          id: this.nextProjId++,
          x: Math.round(meta.bossX),
          y: Math.round(meta.bossY - 24),
          vx: Math.round((dx / len) * 420),
          vy: Math.round((dy / len) * 420),
        });
        meta.bossProjectiles = bossProjs;
      }

      const nextBossProjs = [];
      for (const bp of meta.bossProjectiles || []) {
        const bx = bp.x + bp.vx * dt;
        const by = bp.y + bp.vy * dt;
        if (bx < -80 || bx > 1700 || by < -80 || by > 900) continue;
        let hitPlayer = false;
        for (const p of players) {
          if (p.hp > 0 && Math.hypot(bx - p.x, by - p.y) < 38) {
            hitPlayer = true;
            hpMap[p.id] = Math.max(0, (hpMap[p.id] ?? p.hp) - 16);
            break;
          }
        }
        if (!hitPlayer) {
          nextBossProjs.push({ ...bp, x: Math.round(bx), y: Math.round(by) });
        }
      }
      meta.bossProjectiles = nextBossProjs;
      changed = true;
    }

    if (changed) {
      meta.hpOverrides = hpMap;
      meta.damageTotals = dmgMap;
      const outcome = this.evaluateWinCondition(meta);
      const roomStatus = outcome === 'victory' || outcome === 'defeat' ? 'finished' : 'playing';
      void this.session.updateRoomMeta(meta, roomStatus);
    }
  }
}
