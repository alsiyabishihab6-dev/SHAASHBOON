import {
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  getConfiguredRtdbUrl,
  getRealtimeDb,
} from '../firebase/firebaseClient';
import {
  BluetoothDiscoveredRoom,
  isNativeAndroidBluetoothAvailable,
  NearbyConnections,
  NearbyPluginListenerHandle,
} from './nearbyPlugin';

export type GameTransportId =
  | 'shaashboon_25d'
  | 'harb_fps'
  | 'jafarito_3d'
  | 'chains_3d'
  | 'dimensions_3d';

export type PlayEntryMode = 'solo' | 'online' | 'bluetooth';

export interface UnifiedPeerPlayer {
  uid: string;
  username: string;
  characterId: string;
  isHost?: boolean;
  team?: 'blue' | 'red';
  hp?: number;
  maxHp?: number;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  yaw?: number;
  pitch?: number;
  facing?: number;
  anim?: string;
  weaponId?: string;
  kills?: number;
  deaths?: number;
  damageDealt?: number;
  ready?: boolean;
  alive?: boolean;
  score?: number;
  extra?: Record<string, unknown>;
  updatedAtMs: number;
}

export interface UnifiedRoomSnapshot<TMeta = Record<string, unknown>> {
  roomCode: string;
  game: GameTransportId;
  hostUid: string;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  transport: 'rtdb' | 'firestore' | 'bluetooth';
  meta: TMeta;
  players: Record<string, UnifiedPeerPlayer>;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UnifiedGameEvent {
  id: string;
  senderUid: string;
  senderName: string;
  type: string;
  payload: Record<string, unknown>;
  ts: number;
}

export interface UnifiedInvite {
  id: string;
  toUid: string;
  fromUid: string;
  fromUsername: string;
  game: GameTransportId;
  roomCode: string;
  meta: Record<string, unknown>;
  createdAtMs: number;
}

export interface OnlineUserPresence {
  uid: string;
  username: string;
  game: GameTransportId;
  roomCode?: string;
  updatedAtMs: number;
}

export interface TransportCapabilities {
  bluetoothSupported: boolean;
  rtdbConfigured: boolean;
  rtdbUrl: string | null;
  onlineBackend: 'rtdb' | 'firestore';
}

export function getTransportCapabilities(): TransportCapabilities {
  const rtdbUrl = getConfiguredRtdbUrl();
  const rtdb = getRealtimeDb();
  return {
    bluetoothSupported: isNativeAndroidBluetoothAvailable(),
    rtdbConfigured: Boolean(rtdb),
    rtdbUrl,
    onlineBackend: rtdb ? 'rtdb' : 'firestore',
  };
}

const PLAYER_STALE_MS = 85_000;
const ROOM_STALE_MS = 10 * 60 * 1000;
const ABANDONED_ROOM_RECLAIM_MS = 90_000;

function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

function deterministicCodeHash(raw: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).toUpperCase().padStart(4, '0').slice(0, 6);
}

/**
 * Normalizes any room code deterministically so all players entering the same
 * text (including short 1-2 char codes, Arabic-Indic numerals, or Arabic names)
 * always resolve to the exact same Firestore/RTDB room key.
 */
export function normalizeRoomCode(raw: string, fallbackPrefix = 'ROOM'): string {
  const trimmed = toAsciiDigits(raw).trim();
  if (!trimmed) {
    const safePrefix =
      fallbackPrefix.toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 8) || 'ROOM';
    return `${safePrefix}${Math.floor(100 + Math.random() * 899)}`;
  }

  const cleaned = trimmed.toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 18);
  if (cleaned.length >= 3) return cleaned;
  if (cleaned.length > 0) return `RM_${cleaned}`;
  return `AR_${deterministicCodeHash(trimmed.toLowerCase())}`;
}

const cleanRoomCode = normalizeRoomCode;

function docIdFor(game: GameTransportId, roomCode: string): string {
  return `${game}__${roomCode}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
}

function filterActivePlayers(
  players: Record<string, UnifiedPeerPlayer> | undefined,
  now: number,
  transport?: 'rtdb' | 'firestore' | 'bluetooth'
): Record<string, UnifiedPeerPlayer> {
  if (!players) return {};
  if (transport === 'bluetooth') return { ...players };
  const out: Record<string, UnifiedPeerPlayer> = {};
  for (const [uid, p] of Object.entries(players)) {
    if (!p) continue;
    if (typeof p.updatedAtMs !== 'number' || now - p.updatedAtMs <= PLAYER_STALE_MS) {
      out[uid] = p;
    }
  }
  return out;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function toReadableFirebaseError(err: unknown, fallback: string): Error {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '');
    if (code.includes('permission-denied') || code.includes('unauthenticated')) {
      return new Error(
        'تعذر الوصول للغرفة (تأكد من تسجيل الدخول بحساب جوجل أو اسم المستخدم وتحديث صلاحيات الشبكة).'
      );
    }
    if (code.includes('unavailable') || code.includes('network')) {
      return new Error('تعذر الاتصال بالإنترنت أو بخادم Firebase الآن. تحقق من الشبكة وحاول مجدداً.');
    }
  }
  return err instanceof Error ? err : new Error(fallback);
}

export function isFirebaseAuthActive(): boolean {
  return Boolean(auth.currentUser);
}

/**
 * Fetches a single active room snapshot by code if present and not abandoned.
 */
export async function fetchUnifiedRoom<TMeta = Record<string, unknown>>(
  game: GameTransportId,
  roomCode: string
): Promise<UnifiedRoomSnapshot<TMeta> | null> {
  const code = normalizeRoomCode(roomCode);
  const now = Date.now();
  const rtdb = getRealtimeDb();
  if (rtdb) {
    try {
      const snap = await get(ref(rtdb, `multiplayerRooms/${game}/${code}`));
      if (snap.exists()) {
        const data = snap.val() as UnifiedRoomSnapshot<TMeta>;
        const activePlayers = filterActivePlayers(data.players, now, 'rtdb');
        if (Object.keys(activePlayers).length > 0 && now - data.updatedAtMs <= ROOM_STALE_MS) {
          return { ...data, players: activePlayers };
        }
      }
    } catch {
      // fallback to Firestore
    }
  }

  try {
    const snap = await getDoc(doc(db, 'onlineRooms', docIdFor(game, code)));
    if (!snap.exists()) return null;
    const data = snap.data() as UnifiedRoomSnapshot<TMeta>;
    const activePlayers = filterActivePlayers(data.players, now, 'firestore');
    if (Object.keys(activePlayers).length === 0 || now - data.updatedAtMs > ROOM_STALE_MS) {
      return null;
    }
    return { ...data, players: activePlayers };
  } catch {
    return null;
  }
}

/**
 * Lists currently active rooms for a specific game from Firebase RTDB (or Firestore fallback).
 */
export async function listUnifiedOpenRooms<TMeta = Record<string, unknown>>(
  game: GameTransportId
): Promise<UnifiedRoomSnapshot<TMeta>[]> {
  const now = Date.now();
  const staleCutoff = now - ROOM_STALE_MS;
  const rtdb = getRealtimeDb();

  if (rtdb) {
    try {
      const snap = await get(ref(rtdb, `multiplayerRooms/${game}`));
      if (!snap.exists()) return [];
      const rawMap = snap.val() as Record<string, UnifiedRoomSnapshot<TMeta>>;
      return Object.values(rawMap)
        .map((r) => (r ? { ...r, players: filterActivePlayers(r.players, now, 'rtdb') } : r))
        .filter((r) => r && r.updatedAtMs > staleCutoff && Object.keys(r.players || {}).length > 0)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    } catch (err) {
      console.warn('RTDB listUnifiedOpenRooms fallback to Firestore:', err);
    }
  }

  try {
    const q = query(
      collection(db, 'onlineRooms'),
      where('game', '==', game),
      limit(25)
    );
    const snap = await getDocs(q);
    const out: UnifiedRoomSnapshot<TMeta>[] = [];
    snap.forEach((d) => {
      const data = d.data() as UnifiedRoomSnapshot<TMeta>;
      if (!data) return;
      const activePlayers = filterActivePlayers(data.players, now, 'firestore');
      if (data.updatedAtMs > staleCutoff && Object.keys(activePlayers).length > 0) {
        out.push({ ...data, players: activePlayers });
      }
    });
    return out.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    console.warn('Firestore listUnifiedOpenRooms:', err);
    return [];
  }
}

/**
 * Auto-matchmakes via Firebase RTDB or Firestore: returns an open waiting room matching predicate,
 * or returns a fresh generated roomCode to host.
 */
export async function autoMatchmakeUnifiedRoom<TMeta = Record<string, unknown>>(
  game: GameTransportId,
  prefix: string,
  predicate?: (room: UnifiedRoomSnapshot<TMeta>) => boolean
): Promise<{ roomCode: string; joinedExisting: boolean; existingRoom?: UnifiedRoomSnapshot<TMeta> }> {
  const rooms = await listUnifiedOpenRooms<TMeta>(game);
  const candidate = rooms.find((rm) => {
    const count = Object.keys(rm.players || {}).length;
    if (count <= 0 || count >= rm.maxPlayers) return false;
    if (rm.status === 'finished') return false;
    return predicate ? predicate(rm) : true;
  });

  if (candidate) {
    return { roomCode: candidate.roomCode, joinedExisting: true, existingRoom: candidate };
  }

  return {
    roomCode: `${prefix}${Math.floor(1000 + Math.random() * 8999)}`,
    joinedExisting: false,
  };
}

/**
 * Serverless Friend Invites via Firebase RTDB or Firestore.
 */
export async function sendUnifiedRoomInvite(params: {
  toUid: string;
  fromUid: string;
  fromUsername: string;
  game: GameTransportId;
  roomCode: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const now = Date.now();
  const id = `inv_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const effectiveFromUid = auth.currentUser?.uid || params.fromUid;
  const payload: UnifiedInvite = stripUndefined({
    id,
    toUid: params.toUid,
    fromUid: effectiveFromUid,
    fromUsername: params.fromUsername.trim().slice(0, 24) || 'لاعب',
    game: params.game,
    roomCode: cleanRoomCode(params.roomCode, 'SH'),
    meta: params.meta ?? {},
    createdAtMs: now,
  });

  const rtdb = getRealtimeDb();
  if (rtdb) {
    try {
      await set(ref(rtdb, `roomInvites/${params.toUid}/${id}`), payload);
      return;
    } catch {
      // fallback to Firestore
    }
  }

  await setDoc(doc(db, 'roomInvites', id), payload);
}

export function subscribeUnifiedRoomInvites(
  myUid: string,
  gameFilter: GameTransportId | 'all',
  cb: (invites: UnifiedInvite[]) => void
): () => void {
  const cutoff = Date.now() - 15 * 60 * 1000;
  const rtdb = getRealtimeDb();

  if (rtdb) {
    const invRef = ref(rtdb, `roomInvites/${myUid}`);
    return onValue(
      invRef,
      (snap) => {
        if (!snap.exists()) {
          cb([]);
          return;
        }
        const list = Object.values(snap.val() as Record<string, UnifiedInvite>).filter(
          (inv) =>
            inv &&
            inv.createdAtMs > cutoff &&
            (gameFilter === 'all' || inv.game === gameFilter)
        );
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        cb(list);
      },
      () => cb([])
    );
  }

  const q = query(
    collection(db, 'roomInvites'),
    where('toUid', '==', myUid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: UnifiedInvite[] = [];
      snap.forEach((d) => {
        const inv = d.data() as UnifiedInvite;
        if (
          inv &&
          inv.createdAtMs > cutoff &&
          (gameFilter === 'all' || inv.game === gameFilter)
        ) {
          list.push(inv);
        }
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      cb(list);
    },
    () => cb([])
  );
}

export async function dismissUnifiedRoomInvite(
  myUid: string,
  inviteId: string
): Promise<void> {
  const rtdb = getRealtimeDb();
  if (rtdb) {
    await remove(ref(rtdb, `roomInvites/${myUid}/${inviteId}`)).catch(() => {});
  }
  await deleteDoc(doc(db, 'roomInvites', inviteId)).catch(() => {});
}

/**
 * Serverless Online Presence Heartbeat & Directory (replaces /api/fps/heartbeat & /api/fps/online-users).
 */
export async function publishOnlinePresence(entry: OnlineUserPresence): Promise<void> {
  const safeUid = auth.currentUser?.uid || entry.uid;
  const cleanEntry: OnlineUserPresence = stripUndefined({
    ...entry,
    uid: safeUid,
    username: entry.username.trim().slice(0, 24) || 'لاعب',
    roomCode: entry.roomCode ? entry.roomCode.slice(0, 18) : '',
  });
  const rtdb = getRealtimeDb();
  if (rtdb) {
    try {
      const pRef = ref(rtdb, `onlinePresence/${safeUid}`);
      await set(pRef, cleanEntry);
      await onDisconnect(pRef).remove().catch(() => {});
      return;
    } catch {
      // fallback to Firestore
    }
  }
  if (!auth.currentUser) return;
  await setDoc(doc(db, 'onlinePresence', safeUid), cleanEntry).catch(() => {});
}

export async function fetchOnlinePresenceList(): Promise<OnlineUserPresence[]> {
  const cutoff = Date.now() - 90 * 1000;
  const rtdb = getRealtimeDb();
  if (rtdb) {
    try {
      const snap = await get(ref(rtdb, 'onlinePresence'));
      if (!snap.exists()) return [];
      return Object.values(snap.val() as Record<string, OnlineUserPresence>).filter(
        (u) => u && u.updatedAtMs > cutoff
      );
    } catch {
      // fallback
    }
  }
  try {
    const snap = await getDocs(query(collection(db, 'onlinePresence'), limit(30)));
    const out: OnlineUserPresence[] = [];
    snap.forEach((d) => {
      const u = d.data() as OnlineUserPresence;
      if (u && u.updatedAtMs > cutoff) out.push(u);
    });
    return out;
  } catch {
    return [];
  }
}

/**
 * Active Unified Room Session usable by ALL 4 games over either:
 * 1) Serverless Firebase Realtime Database / Firestore
 * 2) Native Android Bluetooth Nearby Connections (offline P2P)
 */
export class UnifiedRoomSession<TMeta = Record<string, unknown>> {
  public readonly game: GameTransportId;
  public readonly roomCode: string;
  public readonly transport: 'rtdb' | 'firestore' | 'bluetooth';
  public readonly myUid: string;
  public readonly myUsername: string;

  private isHost: boolean;
  private maxPlayers: number;
  private localRoomState: UnifiedRoomSnapshot<TMeta>;
  private seenEventIds = new Set<string>();
  private unsubscribers: Array<() => void> = [];
  private pluginListeners: NearbyPluginListenerHandle[] = [];
  private roomListeners = new Set<(room: UnifiedRoomSnapshot<TMeta>) => void>();
  private eventListeners = new Set<(ev: UnifiedGameEvent) => void>();
  private disconnectListeners = new Set<(reason: string) => void>();
  private lastPlayerPushMs = 0;
  private pendingPlayerPatch: Partial<UnifiedPeerPlayer> | null = null;
  private flushTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private lastPruneAttemptMs = 0;
  private closed = false;

  private constructor(params: {
    game: GameTransportId;
    roomCode: string;
    transport: 'rtdb' | 'firestore' | 'bluetooth';
    isHost: boolean;
    maxPlayers: number;
    player: UnifiedPeerPlayer;
    initialMeta: TMeta;
  }) {
    this.game = params.game;
    this.roomCode = params.roomCode;
    this.transport = params.transport;
    this.isHost = params.isHost;
    this.maxPlayers = params.maxPlayers;
    this.myUid = params.player.uid;
    this.myUsername = params.player.username;

    const now = Date.now();
    this.localRoomState = {
      roomCode: params.roomCode,
      game: params.game,
      hostUid: params.isHost ? params.player.uid : '',
      status: 'waiting',
      maxPlayers: params.maxPlayers,
      transport: params.transport,
      meta: params.initialMeta,
      players: {
        [params.player.uid]: { ...params.player, isHost: params.isHost, updatedAtMs: now },
      },
      createdAtMs: now,
      updatedAtMs: now,
    };
  }

  public static async connect<TMeta = Record<string, unknown>>(params: {
    mode: 'online' | 'bluetooth';
    game: GameTransportId;
    roomCode: string;
    maxPlayers: number;
    player: Omit<UnifiedPeerPlayer, 'updatedAtMs'>;
    initialMeta: TMeta;
    bluetoothRole?: 'host' | 'join';
    bluetoothEndpointId?: string;
  }): Promise<UnifiedRoomSession<TMeta>> {
    const code = cleanRoomCode(
      params.roomCode,
      params.mode === 'bluetooth' ? 'BT' : 'SH'
    );
    const now = Date.now();
    const resolvedUid =
      params.mode === 'online' && auth.currentUser ? auth.currentUser.uid : params.player.uid;
    const fullPlayer: UnifiedPeerPlayer = stripUndefined({
      ...params.player,
      uid: resolvedUid,
      username: params.player.username.trim().slice(0, 24) || 'لاعب',
      updatedAtMs: now,
    });

    if (params.mode === 'bluetooth') {
      if (!isNativeAndroidBluetoothAvailable()) {
        throw new Error(
          'اللعب عبر البلوتوث (Nearby Connections) متاح حصرياً داخل تطبيق Android APK بدون إنترنت.'
        );
      }

      const role = params.bluetoothRole ?? (params.bluetoothEndpointId ? 'join' : 'host');
      const session = new UnifiedRoomSession<TMeta>({
        game: params.game,
        roomCode: code,
        transport: 'bluetooth',
        isHost: role === 'host',
        maxPlayers: params.maxPlayers,
        player: fullPlayer,
        initialMeta: params.initialMeta,
      });
      await session.initBluetooth(role, params.bluetoothEndpointId);
      return session;
    }

    // Online mode: Firebase RTDB first if configured, else Firestore
    const rtdb = getRealtimeDb();
    const transport: 'rtdb' | 'firestore' = rtdb ? 'rtdb' : 'firestore';
    const session = new UnifiedRoomSession<TMeta>({
      game: params.game,
      roomCode: code,
      transport,
      isHost: false,
      maxPlayers: params.maxPlayers,
      player: fullPlayer,
      initialMeta: params.initialMeta,
    });
    await session.initFirebaseOnline(fullPlayer, stripUndefined(params.initialMeta));
    return session;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getSnapshot(): UnifiedRoomSnapshot<TMeta> {
    return this.localRoomState;
  }

  public onRoomState(cb: (room: UnifiedRoomSnapshot<TMeta>) => void): () => void {
    this.roomListeners.add(cb);
    cb(this.localRoomState);
    return () => {
      this.roomListeners.delete(cb);
    };
  }

  public onEvent(cb: (ev: UnifiedGameEvent) => void): () => void {
    this.eventListeners.add(cb);
    return () => {
      this.eventListeners.delete(cb);
    };
  }

  public onDisconnectNotice(cb: (reason: string) => void): () => void {
    this.disconnectListeners.add(cb);
    return () => {
      this.disconnectListeners.delete(cb);
    };
  }

  private emitRoom(): void {
    for (const cb of this.roomListeners) {
      cb(this.localRoomState);
    }
  }

  private emitEvent(ev: UnifiedGameEvent): void {
    if (this.seenEventIds.has(ev.id)) return;
    this.seenEventIds.add(ev.id);
    if (this.seenEventIds.size > 300) {
      const first = this.seenEventIds.values().next().value;
      if (first) this.seenEventIds.delete(first);
    }
    for (const cb of this.eventListeners) {
      cb(ev);
    }
  }

  private async initFirebaseOnline(
    fullPlayer: UnifiedPeerPlayer,
    initialMeta: TMeta
  ): Promise<void> {
    if (!auth.currentUser) {
      throw new Error(
        'اللعب أونلاين عبر Firebase يتطلب تسجيل الدخول بحساب جوجل أو اسم المستخدم أو الضيف.'
      );
    }

    const now = Date.now();
    const rtdb = getRealtimeDb();
    try {
      if (this.transport === 'rtdb' && rtdb) {
        const roomPath = `multiplayerRooms/${this.game}/${this.roomCode}`;
        const roomRef = ref(rtdb, roomPath);
        const snap = await get(roomRef);
        if (snap.exists()) {
          const existing = snap.val() as UnifiedRoomSnapshot<TMeta>;
          const allPlayers = existing.players || {};
          const activePlayers = filterActivePlayers(allPlayers, now, 'rtdb');
          const roomAbandoned =
            Object.keys(activePlayers).length === 0 ||
            now - existing.updatedAtMs > ABANDONED_ROOM_RECLAIM_MS;

          if (roomAbandoned) {
            this.isHost = true;
            const fresh: UnifiedRoomSnapshot<TMeta> = stripUndefined({
              roomCode: this.roomCode,
              game: this.game,
              hostUid: this.myUid,
              status: 'waiting',
              maxPlayers: this.maxPlayers,
              transport: 'rtdb',
              meta: initialMeta,
              players: {
                [this.myUid]: { ...fullPlayer, isHost: true, updatedAtMs: now },
              },
              createdAtMs: now,
              updatedAtMs: now,
            });
            await set(roomRef, fresh);
            this.localRoomState = fresh;
          } else {
            const activeCount = Object.keys(activePlayers).length;
            if (activeCount >= existing.maxPlayers && !activePlayers[this.myUid]) {
              throw new Error(`الغرفة ${this.roomCode} ممتلئة حالياً (${activeCount}/${existing.maxPlayers}).`);
            }
            const hasHost = existing.hostUid && Boolean(activePlayers[existing.hostUid]);
            this.isHost = !hasHost || existing.hostUid === this.myUid;
            const myEntry: UnifiedPeerPlayer = {
              ...fullPlayer,
              isHost: this.isHost,
              updatedAtMs: now,
            };
            const mergedPlayers = {
              ...activePlayers,
              [this.myUid]: myEntry,
            };
            const resolvedHost = this.isHost ? this.myUid : existing.hostUid;
            await update(roomRef, {
              hostUid: resolvedHost,
              updatedAtMs: now,
              players: mergedPlayers,
            });
            this.localRoomState = {
              ...existing,
              hostUid: resolvedHost,
              players: mergedPlayers,
              updatedAtMs: now,
            };
          }
        } else {
          this.isHost = true;
          const fresh: UnifiedRoomSnapshot<TMeta> = stripUndefined({
            roomCode: this.roomCode,
            game: this.game,
            hostUid: this.myUid,
            status: 'waiting',
            maxPlayers: this.maxPlayers,
            transport: 'rtdb',
            meta: initialMeta,
            players: {
              [this.myUid]: { ...fullPlayer, isHost: true, updatedAtMs: now },
            },
            createdAtMs: now,
            updatedAtMs: now,
          });
          await set(roomRef, fresh);
          this.localRoomState = fresh;
        }

        const myPlayerRef = ref(rtdb, `${roomPath}/players/${this.myUid}`);
        await onDisconnect(myPlayerRef).remove().catch(() => {});

        const unsubRoom = onValue(roomRef, (roomSnap) => {
          if (this.closed || !roomSnap.exists()) return;
          const val = roomSnap.val() as UnifiedRoomSnapshot<TMeta>;
          this.applyIncomingFirebaseRoom(val);
        });
        this.unsubscribers.push(unsubRoom);

        const eventsRef = ref(rtdb, `multiplayerEvents/${this.game}/${this.roomCode}`);
        const joinThreshold = Date.now() - 5000;
        const unsubEvents = onValue(eventsRef, (evSnap) => {
          if (this.closed || !evSnap.exists()) return;
          const map = evSnap.val() as Record<string, UnifiedGameEvent>;
          for (const ev of Object.values(map)) {
            if (ev && ev.ts >= joinThreshold && ev.senderUid !== this.myUid) {
              this.emitEvent(ev);
            }
          }
        });
        this.unsubscribers.push(unsubEvents);
        this.startOnlineLifecycleTimers();
        return;
      }

      // Serverless Firestore Room Fallback
      const roomDocRef = doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode));
      const snap = await getDoc(roomDocRef);
      if (snap.exists()) {
        const existing = snap.data() as UnifiedRoomSnapshot<TMeta>;
        const rawPlayers = existing.players || {};
        const activePlayers = filterActivePlayers(rawPlayers, now, 'firestore');
        const roomAbandoned =
          existing.updatedAtMs < now - ABANDONED_ROOM_RECLAIM_MS ||
          Object.keys(activePlayers).length === 0;

        if (roomAbandoned && existing.updatedAtMs < now - ABANDONED_ROOM_RECLAIM_MS) {
          this.isHost = true;
          const myEntry: UnifiedPeerPlayer = stripUndefined({
            ...fullPlayer,
            isHost: true,
            updatedAtMs: now,
          });
          const reclaimed: UnifiedRoomSnapshot<TMeta> = stripUndefined({
            roomCode: this.roomCode,
            game: this.game,
            hostUid: this.myUid,
            status: 'waiting',
            maxPlayers: this.maxPlayers,
            transport: 'firestore',
            meta: initialMeta,
            players: { [this.myUid]: myEntry },
            createdAtMs: existing.createdAtMs,
            updatedAtMs: now,
          });
          await updateDoc(roomDocRef, {
            hostUid: this.myUid,
            status: 'waiting',
            maxPlayers: this.maxPlayers,
            meta: stripUndefined(initialMeta),
            players: { [this.myUid]: myEntry },
            updatedAtMs: now,
          });
          this.localRoomState = reclaimed;
        } else {
          const activeCount = Object.keys(activePlayers).length;
          if (activeCount >= existing.maxPlayers && !activePlayers[this.myUid]) {
            throw new Error(`الغرفة ${this.roomCode} ممتلئة حالياً (${activeCount}/${existing.maxPlayers}).`);
          }
          const hasHost = existing.hostUid && Boolean(activePlayers[existing.hostUid]);
          this.isHost = !hasHost || existing.hostUid === this.myUid;
          const myEntry: UnifiedPeerPlayer = stripUndefined({
            ...fullPlayer,
            isHost: this.isHost,
            updatedAtMs: now,
          });
          const resolvedHost = this.isHost ? this.myUid : existing.hostUid;

          await updateDoc(roomDocRef, {
            hostUid: resolvedHost,
            updatedAtMs: now,
            [`players.${this.myUid}`]: myEntry,
          });

          this.localRoomState = {
            ...existing,
            hostUid: resolvedHost,
            players: { ...activePlayers, [this.myUid]: myEntry },
            updatedAtMs: now,
          };
        }
      } else {
        this.isHost = true;
        const fresh: UnifiedRoomSnapshot<TMeta> = stripUndefined({
          roomCode: this.roomCode,
          game: this.game,
          hostUid: this.myUid,
          status: 'waiting',
          maxPlayers: this.maxPlayers,
          transport: 'firestore',
          meta: initialMeta,
          players: {
            [this.myUid]: { ...fullPlayer, isHost: true, updatedAtMs: now },
          },
          createdAtMs: now,
          updatedAtMs: now,
        });
        await setDoc(roomDocRef, fresh);
        this.localRoomState = fresh;
      }

      const unsubDoc = onSnapshot(
        roomDocRef,
        (docSnap) => {
          if (this.closed || !docSnap.exists()) return;
          const data = docSnap.data() as UnifiedRoomSnapshot<TMeta> & {
            latestEvent?: UnifiedGameEvent;
          };
          this.applyIncomingFirebaseRoom(data);
          if (
            data.latestEvent &&
            data.latestEvent.senderUid !== this.myUid &&
            Date.now() - data.latestEvent.ts < 15000
          ) {
            this.emitEvent(data.latestEvent);
          }
        },
        (err) => {
          if (this.closed) return;
          for (const cb of this.disconnectListeners) {
            cb(toReadableFirebaseError(err, 'انقطع اتصال المزامنة مع الغرفة.').message);
          }
        }
      );
      this.unsubscribers.push(unsubDoc);
      this.startOnlineLifecycleTimers();
    } catch (err) {
      throw toReadableFirebaseError(err, 'تعذر فتح الغرفة أو الانضمام إليها.');
    }
  }

  private startOnlineLifecycleTimers(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = window.setInterval(() => {
      if (this.closed) return;
      const myPlayer = this.localRoomState.players[this.myUid];
      if (!myPlayer) return;
      const freshPlayer: UnifiedPeerPlayer = { ...myPlayer, updatedAtMs: Date.now() };
      this.localRoomState.players = {
        ...this.localRoomState.players,
        [this.myUid]: freshPlayer,
      };
      void this.flushPlayerUpdate(freshPlayer);
    }, 20_000);

    if (typeof window !== 'undefined') {
      const onPageHide = () => {
        if (!this.closed) {
          void this.leave();
        }
      };
      window.addEventListener('pagehide', onPageHide, { once: true });
      this.unsubscribers.push(() => window.removeEventListener('pagehide', onPageHide));
    }
  }

  private applyIncomingFirebaseRoom(incoming: UnifiedRoomSnapshot<TMeta>): void {
    const now = Date.now();
    const rawPlayers = incoming.players || {};
    const activePlayers = filterActivePlayers(rawPlayers, now, this.transport);
    if (this.localRoomState.players[this.myUid] && !activePlayers[this.myUid] && rawPlayers[this.myUid]) {
      activePlayers[this.myUid] = {
        ...rawPlayers[this.myUid],
        updatedAtMs: now,
      };
    }

    const hadStalePlayers =
      Object.keys(rawPlayers).length > Object.keys(activePlayers).length &&
      Object.keys(activePlayers).length > 0;

    if (!incoming.hostUid || !activePlayers[incoming.hostUid]) {
      const sortedUids = Object.keys(activePlayers).sort();
      if (sortedUids[0] === this.myUid) {
        this.isHost = true;
        void this.claimHostRole();
      } else {
        this.isHost = false;
      }
    } else {
      this.isHost = incoming.hostUid === this.myUid;
    }

    if (this.isHost && hadStalePlayers && now - this.lastPruneAttemptMs > 15_000) {
      this.lastPruneAttemptMs = now;
      void this.pruneStalePlayers(activePlayers);
    }

    this.localRoomState = {
      ...incoming,
      hostUid:
        incoming.hostUid && activePlayers[incoming.hostUid]
          ? incoming.hostUid
          : Object.keys(activePlayers).sort()[0] || incoming.hostUid,
      players: activePlayers,
    };
    this.emitRoom();
  }

  private async pruneStalePlayers(
    activePlayers: Record<string, UnifiedPeerPlayer>
  ): Promise<void> {
    if (this.closed) return;
    const rtdb = getRealtimeDb();
    const cleanPlayers = stripUndefined(activePlayers);
    if (this.transport === 'rtdb' && rtdb) {
      await update(ref(rtdb, `multiplayerRooms/${this.game}/${this.roomCode}`), {
        hostUid: this.myUid,
        players: cleanPlayers,
        updatedAtMs: Date.now(),
      }).catch(() => {});
    } else if (this.transport === 'firestore') {
      await updateDoc(doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode)), {
        hostUid: this.myUid,
        players: cleanPlayers,
        updatedAtMs: Date.now(),
      }).catch(() => {});
    }
  }

  private async claimHostRole(): Promise<void> {
    if (this.closed) return;
    const rtdb = getRealtimeDb();
    if (this.transport === 'rtdb' && rtdb) {
      await update(ref(rtdb, `multiplayerRooms/${this.game}/${this.roomCode}`), {
        hostUid: this.myUid,
        [`players/${this.myUid}/isHost`]: true,
      }).catch(() => {});
    } else if (this.transport === 'firestore') {
      await updateDoc(doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode)), {
        hostUid: this.myUid,
        [`players.${this.myUid}.isHost`]: true,
      }).catch(() => {});
    }
  }

  private async initBluetooth(
    role: 'host' | 'join',
    endpointId?: string
  ): Promise<void> {
    const perm = await NearbyConnections.requestBluetoothPermissions();
    if (!perm.granted) {
      throw new Error('يجب السماح بأذونات البلوتوث والأجهزة القريبة للمتابعة.');
    }

    const h1 = await NearbyConnections.addListener('peerConnected', (ev) => {
      if (this.closed) return;
      // Send our full local snapshot immediately upon connection
      const myPlayer = this.localRoomState.players[this.myUid];
      void this.sendBluetoothPacket({
        kind: 'hello',
        senderUid: this.myUid,
        player: myPlayer,
        room: this.isHost ? this.localRoomState : undefined,
      });
      if (ev.endpointName) {
        // Peer details will arrive in hello packet
      }
    });

    const h2 = await NearbyConnections.addListener('peerDisconnected', () => {
      if (this.closed) return;
      if (!this.isHost) {
        for (const cb of this.disconnectListeners) {
          cb('انقطع اتصال المضيف عبر البلوتوث.');
        }
      }
    });

    const h3 = await NearbyConnections.addListener('messageReceived', ({ data }) => {
      if (this.closed) return;
      try {
        const pkt = JSON.parse(data) as {
          kind: 'hello' | 'player' | 'room_meta' | 'event' | 'leave';
          senderUid?: string;
          player?: UnifiedPeerPlayer;
          room?: UnifiedRoomSnapshot<TMeta>;
          status?: UnifiedRoomSnapshot<TMeta>['status'];
          meta?: TMeta;
          event?: UnifiedGameEvent;
        };

        if (pkt.kind === 'hello') {
          if (pkt.player) {
            this.localRoomState.players = {
              ...this.localRoomState.players,
              [pkt.player.uid]: pkt.player,
            };
          }
          if (pkt.room && !this.isHost) {
            this.localRoomState = {
              ...pkt.room,
              players: {
                ...pkt.room.players,
                [this.myUid]: this.localRoomState.players[this.myUid],
              },
            };
          }
          this.emitRoom();
          if (this.isHost) {
            // Broadcast authoritative snapshot back so joining peer gets everyone
            void this.sendBluetoothPacket({
              kind: 'room_meta',
              senderUid: this.myUid,
              status: this.localRoomState.status,
              meta: this.localRoomState.meta,
              room: this.localRoomState,
            });
          }
        } else if (pkt.kind === 'player' && pkt.player) {
          this.localRoomState.players = {
            ...this.localRoomState.players,
            [pkt.player.uid]: pkt.player,
          };
          this.localRoomState.updatedAtMs = Date.now();
          this.emitRoom();
        } else if (pkt.kind === 'room_meta') {
          if (pkt.room) {
            const me = this.localRoomState.players[this.myUid];
            this.localRoomState = {
              ...pkt.room,
              players: {
                ...pkt.room.players,
                ...(me ? { [this.myUid]: me } : {}),
              },
            };
          } else {
            if (pkt.status) this.localRoomState.status = pkt.status;
            if (pkt.meta) this.localRoomState.meta = pkt.meta;
          }
          this.emitRoom();
        } else if (pkt.kind === 'event' && pkt.event) {
          this.emitEvent(pkt.event);
        } else if (pkt.kind === 'leave' && pkt.senderUid) {
          const next = { ...this.localRoomState.players };
          delete next[pkt.senderUid];
          this.localRoomState.players = next;
          this.emitRoom();
        }
      } catch {
        // ignore malformed packets
      }
    });

    this.pluginListeners.push(h1, h2, h3);

    if (role === 'host') {
      await NearbyConnections.startHostRoom({
        game: this.game,
        roomCode: this.roomCode,
        username: this.myUsername,
      });
    } else if (endpointId) {
      await NearbyConnections.connectToHost({
        endpointId,
        username: this.myUsername,
      });
    } else {
      throw new Error('اختر غرفة المضيف للانضمام عبر البلوتوث.');
    }
  }

  private async sendBluetoothPacket(payload: Record<string, unknown>): Promise<void> {
    if (this.closed || this.transport !== 'bluetooth') return;
    await NearbyConnections.sendMessage({ data: JSON.stringify(payload) }).catch(() => {});
  }

  /**
   * Throttled (~25Hz) update of local player transform / state.
   */
  public updateMyPlayerState(patch: Partial<UnifiedPeerPlayer>): void {
    if (this.closed) return;
    const prev = this.localRoomState.players[this.myUid] ?? {
      uid: this.myUid,
      username: this.myUsername,
      characterId: 'mc_flame_hood',
      updatedAtMs: Date.now(),
    };
    const merged: UnifiedPeerPlayer = {
      ...prev,
      ...patch,
      uid: this.myUid,
      updatedAtMs: Date.now(),
    };
    this.localRoomState.players = {
      ...this.localRoomState.players,
      [this.myUid]: merged,
    };

    const now = performance.now();
    const minIntervalMs = this.transport === 'firestore' ? 110 : 40;
    if (now - this.lastPlayerPushMs >= minIntervalMs) {
      this.lastPlayerPushMs = now;
      this.pendingPlayerPatch = null;
      void this.flushPlayerUpdate(merged);
    } else {
      this.pendingPlayerPatch = merged;
      if (this.flushTimer === null) {
        this.flushTimer = window.setTimeout(() => {
          this.flushTimer = null;
          if (this.pendingPlayerPatch && !this.closed) {
            const p = this.pendingPlayerPatch as UnifiedPeerPlayer;
            this.pendingPlayerPatch = null;
            this.lastPlayerPushMs = performance.now();
            void this.flushPlayerUpdate(p);
          }
        }, minIntervalMs);
      }
    }
  }

  private async flushPlayerUpdate(player: UnifiedPeerPlayer): Promise<void> {
    if (this.closed) return;
    const cleanPlayer = stripUndefined(player);
    if (this.transport === 'bluetooth') {
      await this.sendBluetoothPacket({ kind: 'player', senderUid: this.myUid, player: cleanPlayer });
      return;
    }
    const rtdb = getRealtimeDb();
    if (this.transport === 'rtdb' && rtdb) {
      await update(ref(rtdb, `multiplayerRooms/${this.game}/${this.roomCode}`), {
        updatedAtMs: Date.now(),
        [`players/${this.myUid}`]: cleanPlayer,
      }).catch(() => {});
    } else if (this.transport === 'firestore') {
      await updateDoc(doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode)), {
        updatedAtMs: Date.now(),
        [`players.${this.myUid}`]: cleanPlayer,
      }).catch(() => {});
    }
  }

  public async updateRoomMeta(
    meta: TMeta,
    status?: UnifiedRoomSnapshot<TMeta>['status']
  ): Promise<void> {
    if (this.closed) return;
    const now = Date.now();
    const cleanMeta = stripUndefined(meta);
    this.localRoomState = {
      ...this.localRoomState,
      status: status ?? this.localRoomState.status,
      meta: cleanMeta,
      updatedAtMs: now,
    };
    this.emitRoom();

    if (this.transport === 'bluetooth') {
      await this.sendBluetoothPacket({
        kind: 'room_meta',
        senderUid: this.myUid,
        status: this.localRoomState.status,
        meta: cleanMeta,
        room: this.localRoomState,
      });
      return;
    }

    const rtdb = getRealtimeDb();
    if (this.transport === 'rtdb' && rtdb) {
      await update(ref(rtdb, `multiplayerRooms/${this.game}/${this.roomCode}`), {
        status: this.localRoomState.status,
        meta: cleanMeta,
        updatedAtMs: now,
      }).catch(() => {});
    } else if (this.transport === 'firestore') {
      await updateDoc(doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode)), {
        status: this.localRoomState.status,
        meta: cleanMeta,
        updatedAtMs: now,
      }).catch(() => {});
    }
  }

  public async sendEvent(
    type: string,
    payload: Record<string, unknown> = {}
  ): Promise<void> {
    if (this.closed) return;
    const ev: UnifiedGameEvent = stripUndefined({
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      senderUid: this.myUid,
      senderName: this.myUsername.slice(0, 24),
      type: type.slice(0, 64),
      payload,
      ts: Date.now(),
    });

    if (this.transport === 'bluetooth') {
      await this.sendBluetoothPacket({ kind: 'event', senderUid: this.myUid, event: ev });
      return;
    }

    const rtdb = getRealtimeDb();
    if (this.transport === 'rtdb' && rtdb) {
      const listRef = ref(rtdb, `multiplayerEvents/${this.game}/${this.roomCode}`);
      const newRef = push(listRef);
      await set(newRef, ev).catch(() => {});
    } else if (this.transport === 'firestore') {
      await updateDoc(doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode)), {
        latestEvent: ev,
        updatedAtMs: ev.ts,
      }).catch(() => {});
    }
  }

  /**
   * Unsubscribes local listeners and stops timers WITHOUT removing the player or deleting the room.
   * Used when transitioning seamlessly from a lobby screen to the active match view on the same roomCode.
   */
  public detachWithoutLeaving(): void {
    if (this.closed) return;
    this.closed = true;

    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    this.roomListeners.clear();
    this.eventListeners.clear();
    this.disconnectListeners.clear();
  }

  public async leave(): Promise<void> {
    if (this.closed) return;
    this.closed = true;

    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];

    if (this.transport === 'bluetooth') {
      await this.sendBluetoothPacket({ kind: 'leave', senderUid: this.myUid });
      for (const h of this.pluginListeners) {
        await h.remove().catch(() => {});
      }
      this.pluginListeners = [];
      await NearbyConnections.leaveRoom().catch(() => {});
      return;
    }

    const rtdb = getRealtimeDb();
    if (this.transport === 'rtdb' && rtdb) {
      const roomRef = ref(rtdb, `multiplayerRooms/${this.game}/${this.roomCode}`);
      await remove(ref(rtdb, `multiplayerRooms/${this.game}/${this.roomCode}/players/${this.myUid}`)).catch(
        () => {}
      );
      const snap = await get(roomRef).catch(() => null);
      if (snap?.exists()) {
        const val = snap.val() as UnifiedRoomSnapshot<TMeta>;
        if (!val.players || Object.keys(val.players).length === 0) {
          await remove(roomRef).catch(() => {});
          await remove(ref(rtdb, `multiplayerEvents/${this.game}/${this.roomCode}`)).catch(() => {});
        }
      }
      return;
    }

    if (this.transport === 'firestore') {
      try {
        const roomDocRef = doc(db, 'onlineRooms', docIdFor(this.game, this.roomCode));
        const snap = await getDoc(roomDocRef);
        if (snap.exists()) {
          const data = snap.data() as UnifiedRoomSnapshot<TMeta>;
          const nextPlayers = { ...(data.players || {}) };
          delete nextPlayers[this.myUid];
          if (Object.keys(nextPlayers).length === 0) {
            await deleteDoc(roomDocRef).catch(() => {});
          } else {
            await updateDoc(roomDocRef, {
              players: nextPlayers,
              updatedAtMs: Date.now(),
            }).catch(() => {});
          }
        }
      } catch {
        // ignore cleanup failure
      }
    }
  }
}

/**
 * Nearby Connections Bluetooth Room Scanner helper for all 4 games.
 */
export async function startBluetoothRoomScanner(
  game: GameTransportId,
  username: string,
  onUpdate: (rooms: BluetoothDiscoveredRoom[]) => void
): Promise<() => Promise<void>> {
  if (!isNativeAndroidBluetoothAvailable()) {
    throw new Error(
      'مسح غرف البلوتوث عبر Nearby Connections متاح فقط داخل تطبيق Android APK.'
    );
  }

  const perm = await NearbyConnections.requestBluetoothPermissions();
  if (!perm.granted) {
    throw new Error('يرجى السماح بأذونات البلوتوث والأجهزة القريبة للبحث عن الغرف.');
  }

  const map = new Map<string, BluetoothDiscoveredRoom>();
  const hFound = await NearbyConnections.addListener('roomDiscovered', (room) => {
    if (room.game === game || !room.game) {
      map.set(room.endpointId, room);
      onUpdate(Array.from(map.values()));
    }
  });
  const hLost = await NearbyConnections.addListener('roomLost', ({ endpointId }) => {
    if (map.delete(endpointId)) {
      onUpdate(Array.from(map.values()));
    }
  });

  await NearbyConnections.startJoinScan({ game, username });

  return async () => {
    await hFound.remove().catch(() => {});
    await hLost.remove().catch(() => {});
    await NearbyConnections.leaveRoom().catch(() => {});
  };
}
