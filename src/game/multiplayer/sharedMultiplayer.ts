import {
  apiFetch,
  BackendHealthDiagnostic,
  checkBackendHealth,
  getCurrentSessionToken,
  getWsUrl,
  setCustomBackendOrigin,
} from '../network/serverUrl';
import { ensureShaashboonSession } from '../platform/guestClient';
import {
  EcosystemGameId,
  JafaritoDifficulty,
  UnifiedGameInvite,
  UnifiedRoomParticipant,
  UnifiedRoomState,
} from '../types';
import {
  getNearbyCapabilities,
  getNearbyPlugin,
  isNativeAndroidNearbySupported,
  NearbyCapabilitiesResult,
  NearbyEndpointFoundEvent,
  openNativeAppSettings,
  openNativeLocationSettings,
  requestNativeNearbyPermissions,
} from './nearbyBridge';
import type { PluginListenerHandle } from '@capacitor/core';

export interface OnlineUserPresence {
  uid: string;
  playerId?: string;
  displayName: string;
  avatarId?: string;
  currentGame: EcosystemGameId | 'hub';
  status: string;
  roomCode: string;
}

export interface PlatformMatchLaunchEvent {
  transport: 'online' | 'nearby';
  roomCode: string;
  launchRoomCode: string;
  gameId: EcosystemGameId;
  subMode: string;
  difficulty: JafaritoDifficulty;
  hostUid: string;
}

export interface NearbyDiscoveredRoom {
  endpointId: string;
  endpointName: string;
  roomCode: string;
  hostName: string;
  gameId: EcosystemGameId;
}

export interface NearbyGameStatePacket {
  fromUid: string;
  gameId: EcosystemGameId;
  kind: 'player_state' | 'score' | 'checkpoint' | 'event' | 'match_end';
  data: Record<string, unknown>;
}

export interface SharedMultiplayerSnapshot {
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  serverDiagnostic: BackendHealthDiagnostic | null;
  currentRoom: UnifiedRoomState | null;
  subMode: string;
  difficulty: JafaritoDifficulty;
  invites: UnifiedGameInvite[];
  onlineUsers: OnlineUserPresence[];
  nearbyCapabilities: NearbyCapabilitiesResult;
  nearbyDiscoveredRooms: NearbyDiscoveredRoom[];
  nearbyActive: boolean;
  nearbyRole: 'none' | 'host' | 'client';
  nearbyStatusMsg: string;
  lastError: string | null;
  lastMatchLaunch: PlatformMatchLaunchEvent | null;
}

type SnapshotListener = (snapshot: SharedMultiplayerSnapshot) => void;
type GamePacketListener = (pkt: NearbyGameStatePacket) => void;

const PERMISSION_LABEL_AR: Record<string, string> = {
  BLUETOOTH_SCAN: 'البحث عبر البلوتوث (BLUETOOTH_SCAN)',
  BLUETOOTH_ADVERTISE: 'بث البلوتوث (BLUETOOTH_ADVERTISE)',
  BLUETOOTH_CONNECT: 'الاتصال عبر البلوتوث (BLUETOOTH_CONNECT)',
  NEARBY_WIFI_DEVICES: 'الأجهزة القريبة عبر الواي فاي (NEARBY_WIFI_DEVICES)',
  ACCESS_COARSE_LOCATION: 'الموقع التقريبي (ACCESS_COARSE_LOCATION)',
  ACCESS_FINE_LOCATION: 'الموقع الدقيق (ACCESS_FINE_LOCATION)',
};

function formatMissingPermissionsAr(caps: NearbyCapabilitiesResult): string {
  const missing = caps.missingPermissions ?? [];
  const names =
    missing.length > 0
      ? missing.map((p) => PERMISSION_LABEL_AR[p] ?? p).join('، ')
      : 'البلوتوث والأجهزة القريبة والموقع';

  if (caps.permanentlyDenied) {
    return `تم رفض الأذونات المطلوبة (${names}) بشكل دائم. افتح إعدادات التطبيق > الأذونات > واسمح بالموقع والأجهزة القريبة والبلوتوث ثم أعد المحاولة.`;
  }
  return `يرجى منح الأذونات التالية لإتاحة اللعب القريب: ${names}.`;
}

class SharedMultiplayerController {
  private identity: {
    uid: string;
    playerId: string;
    displayName: string;
    avatarId: string;
  } | null = null;
  private currentGame: EcosystemGameId | 'hub' = 'hub';
  private statusText = 'في القائمة الرئيسية';

  private ws: WebSocket | null = null;
  private connectInFlight: Promise<void> | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private wsPingTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private presencePollTimer: number | null = null;
  private intentionalClose = false;
  private lastAuthTokenUsed: string | null = null;

  private nearbyHandles: PluginListenerHandle[] = [];
  private nearbyEndpointToUid = new Map<string, string>();
  private nearbyClients = new Map<string, UnifiedRoomParticipant>();
  private nearbyGameListeners = new Set<GamePacketListener>();
  private listeners = new Set<SnapshotListener>();

  private state: SharedMultiplayerSnapshot = {
    connectionStatus: 'disconnected',
    serverDiagnostic: null,
    currentRoom: null,
    subMode: 'coop_boss',
    difficulty: 'medium',
    invites: [],
    onlineUsers: [],
    nearbyCapabilities: {
      available: false,
      gmsStatus: -1,
      permissionsGranted: false,
      missingPermissions: [],
      permanentlyDenied: false,
      locationEnabled: true,
      bluetoothEnabled: true,
      wifiEnabled: true,
      sdkInt: 0,
      isAdvertising: false,
      isDiscovering: false,
      connectedCount: 0,
    },
    nearbyDiscoveredRooms: [],
    nearbyActive: false,
    nearbyRole: 'none',
    nearbyStatusMsg: '',
    lastError: null,
    lastMatchLaunch: null,
  };

  subscribe(fn: SnapshotListener): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  subscribeNearbyPackets(fn: GamePacketListener): () => void {
    this.nearbyGameListeners.add(fn);
    return () => {
      this.nearbyGameListeners.delete(fn);
    };
  }

  getSnapshot(): SharedMultiplayerSnapshot {
    return {
      ...this.state,
      serverDiagnostic: this.state.serverDiagnostic
        ? { ...this.state.serverDiagnostic }
        : null,
      invites: [...this.state.invites],
      onlineUsers: [...this.state.onlineUsers],
      nearbyDiscoveredRooms: [...this.state.nearbyDiscoveredRooms],
      nearbyCapabilities: {
        ...this.state.nearbyCapabilities,
        missingPermissions: [...(this.state.nearbyCapabilities.missingPermissions ?? [])],
      },
      currentRoom: this.state.currentRoom
        ? {
            ...this.state.currentRoom,
            participants: [...this.state.currentRoom.participants],
          }
        : null,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  setIdentity(identity: {
    uid: string;
    playerId: string;
    displayName: string;
    avatarId: string;
  }): void {
    const uidChanged = !this.identity || this.identity.uid !== identity.uid;
    const tokenChanged = getCurrentSessionToken() !== this.lastAuthTokenUsed;
    const profileChanged =
      !this.identity ||
      this.identity.displayName !== identity.displayName ||
      this.identity.avatarId !== identity.avatarId;
    this.identity = identity;
    if (uidChanged || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.connectOnline();
    } else if (profileChanged || tokenChanged) {
      this.lastAuthTokenUsed = getCurrentSessionToken();
      this.sendOnline('platform_register', {
        ...this.identity,
        authToken: this.lastAuthTokenUsed,
        currentGame: this.currentGame,
        statusText: this.statusText,
      });
    }
    void this.refreshPresenceAndInvites();
    void this.refreshNearbyCapabilities();
  }

  setCurrentGame(game: EcosystemGameId | 'hub', statusText?: string): void {
    this.currentGame = game;
    if (statusText) this.statusText = statusText;
    else {
      this.statusText =
        game === 'hub'
          ? 'في القائمة الرئيسية'
          : game === 'shaashboon'
            ? 'يلعب SHAASHBOON'
            : game === 'harb'
              ? 'يلعب HARB SHAASHBOON'
              : game === 'chains'
                ? 'يلعب سلاسل شعشبون'
                : 'يلعب JAAFARITO';
    }
    if (this.identity) {
      this.sendOnline('platform_register', {
        ...this.identity,
        currentGame: this.currentGame,
        statusText: this.statusText,
      });
      void this.postPresenceHttp();
    }
  }

  clearError(): void {
    this.state.lastError = null;
    this.emit();
  }

  clearLaunch(): void {
    this.state.lastMatchLaunch = null;
    this.emit();
  }

  dismissInvite(inviteId: string): void {
    this.state.invites = this.state.invites.filter((i) => i.inviteId !== inviteId);
    this.emit();
  }

  async configureCustomServerUrl(rawUrl: string | null): Promise<{
    ok: boolean;
    errorAr?: string;
  }> {
    const res = setCustomBackendOrigin(rawUrl);
    if (!res.ok) {
      this.state.lastError = res.errorAr ?? 'رابط الخادم غير صالح.';
      this.emit();
      return { ok: false, errorAr: res.errorAr };
    }
    this.reconnectAttempt = 0;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.intentionalClose = true;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
      this.intentionalClose = false;
    }
    this.state.lastError = null;
    this.emit();
    await this.connectOnlineInternal();
    return {
      ok: this.state.connectionStatus === 'connected',
      errorAr: this.state.lastError ?? undefined,
    };
  }

  // --- ONLINE MULTIPLAYER ---
  connectOnline(): void {
    void this.connectOnlineInternal();
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose || !this.identity) return;
    if (this.state.serverDiagnostic?.missingOrigin || this.state.serverDiagnostic?.authWalled) {
      return;
    }
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    const delayMs = Math.min(15_000, 2200 * Math.pow(1.6, Math.min(this.reconnectAttempt, 4)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectOnlineInternal();
    }, delayMs);
  }

  private async connectOnlineInternal(): Promise<void> {
    if (!this.identity) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    if (this.connectInFlight) return this.connectInFlight;

    this.connectInFlight = (async () => {
      this.intentionalClose = false;
      this.state.connectionStatus =
        this.state.connectionStatus === 'disconnected' ? 'connecting' : 'reconnecting';
      this.emit();

      // Verify backend health before attempting WebSocket handshake
      const diag = await checkBackendHealth(6500);
      this.state.serverDiagnostic = diag;
      if (!diag.reachable) {
        this.state.connectionStatus =
          diag.missingOrigin || diag.authWalled ? 'disconnected' : 'reconnecting';
        this.state.lastError =
          diag.errorAr ?? 'تعذر الوصول إلى خادم اللعب الجماعي.';
        this.emit();
        if (!diag.missingOrigin && !diag.authWalled) {
          this.scheduleReconnect();
        }
        return;
      }

      // Ensure authenticated guest token BEFORE opening authenticated WebSocket
      if (!getCurrentSessionToken()) {
        try {
          const guest = await ensureShaashboonSession(
            this.identity?.displayName,
            this.identity?.avatarId
          );
          this.identity = {
            uid: guest.uid,
            playerId: guest.playerId,
            displayName: guest.displayName,
            avatarId: guest.avatarId,
          };
        } catch (err) {
          this.state.connectionStatus = 'reconnecting';
          this.state.lastError =
            err instanceof Error ? err.message : 'تعذر تفعيل جلسة الضيف للاتصال بالخادم.';
          this.emit();
          this.scheduleReconnect();
          return;
        }
      }

      try {
        const wsUrl = getWsUrl('/ws/ecosystem');
        const ws = new WebSocket(wsUrl);
        this.ws = ws;

        ws.onopen = () => {
          if (this.ws !== ws) return;
          this.reconnectAttempt = 0;
          this.state.connectionStatus = 'connected';
          this.state.lastError = null;
          this.lastAuthTokenUsed = getCurrentSessionToken();
          if (this.identity) {
            this.sendOnline('platform_register', {
              ...this.identity,
              authToken: this.lastAuthTokenUsed,
              currentGame: this.currentGame,
              statusText: this.statusText,
              reconnectRoomCode:
                this.state.currentRoom?.transport === 'online'
                  ? this.state.currentRoom.roomCode
                  : undefined,
            });
          }
          if (this.wsPingTimer !== null) window.clearInterval(this.wsPingTimer);
          this.wsPingTimer = window.setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.sendOnline('platform_ping', { ts: Date.now() });
            }
          }, 25_000);
          void this.refreshPresenceAndInvites();
          this.emit();
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type?: string;
              payload?: Record<string, unknown>;
            };
            this.handleOnlineMessage(msg.type ?? '', msg.payload ?? {});
          } catch {
            // Ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (this.ws !== ws) return;
          this.ws = null;
          if (this.wsPingTimer !== null) {
            window.clearInterval(this.wsPingTimer);
            this.wsPingTimer = null;
          }
          this.state.connectionStatus = this.intentionalClose ? 'disconnected' : 'reconnecting';
          this.emit();
          if (!this.intentionalClose && this.identity) {
            this.scheduleReconnect();
          }
        };

        ws.onerror = () => {
          if (this.ws !== ws) return;
          this.state.connectionStatus = 'reconnecting';
          this.emit();
        };
      } catch (err) {
        this.state.connectionStatus = 'reconnecting';
        this.state.lastError =
          err instanceof Error ? err.message : 'فشل إنشاء اتصال WebSocket بالخادم.';
        this.emit();
        this.scheduleReconnect();
      }

      if (this.heartbeatTimer === null) {
        this.heartbeatTimer = window.setInterval(() => {
          if (this.identity && this.state.connectionStatus === 'connected') {
            void this.postPresenceHttp();
          }
        }, 15_000);
      }
      if (this.presencePollTimer === null) {
        this.presencePollTimer = window.setInterval(() => {
          if (this.identity && this.state.connectionStatus === 'connected') {
            void this.refreshPresenceAndInvites();
          }
        }, 12_000);
      }
    })();

    try {
      await this.connectInFlight;
    } finally {
      this.connectInFlight = null;
    }
  }

  private async postPresenceHttp(): Promise<void> {
    if (!this.identity || !getCurrentSessionToken()) return;
    try {
      await apiFetch('/api/platform/presence', {
        method: 'POST',
        body: JSON.stringify({
          currentGame: this.currentGame,
          status: this.statusText,
          roomCode: this.state.currentRoom?.roomCode ?? '',
        }),
      });
    } catch {
      // Non-fatal offline tolerance
    }
  }

  async refreshPresenceAndInvites(): Promise<void> {
    if (!this.identity) return;
    if (this.state.serverDiagnostic && !this.state.serverDiagnostic.reachable) return;
    try {
      const [usersRes, invRes] = await Promise.all([
        apiFetch('/api/platform/online-users'),
        apiFetch(`/api/platform/invites/${encodeURIComponent(this.identity.uid)}`),
      ]);
      if (usersRes.ok) {
        const uJson = (await usersRes.json()) as { users?: OnlineUserPresence[] };
        if (Array.isArray(uJson.users)) {
          this.state.onlineUsers = uJson.users;
        }
      }
      if (invRes.ok) {
        const iJson = (await invRes.json()) as { invites?: UnifiedGameInvite[] };
        if (Array.isArray(iJson.invites) && iJson.invites.length > 0) {
          const existingIds = new Set(this.state.invites.map((i) => i.inviteId));
          const fresh = iJson.invites.filter((i) => !existingIds.has(i.inviteId));
          if (fresh.length > 0) {
            this.state.invites = [...fresh, ...this.state.invites].slice(0, 12);
          }
        }
      }
      this.emit();
    } catch {
      // Network offline or server unreachable
    }
  }

  private sendOnline(type: string, payload: Record<string, unknown>): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type,
          payload: {
            ...payload,
            authToken: payload.authToken ?? getCurrentSessionToken(),
          },
        })
      );
      return true;
    }
    return false;
  }

  private handleOnlineMessage(type: string, p: Record<string, unknown>): void {
    if (type === 'platform_pong') {
      return;
    }

    if (type === 'platform_room_state') {
      this.state.currentRoom = {
        roomCode: String(p.roomCode ?? ''),
        transport: 'online',
        gameId: (p.gameId as EcosystemGameId) ?? 'shaashboon',
        hostUid: String(p.hostUid ?? ''),
        isPrivate: Boolean(p.isPrivate),
        maxPlayers: Number(p.maxPlayers ?? 4),
        status: (p.status as UnifiedRoomState['status']) ?? 'lobby',
        launchRoomCode: typeof p.launchRoomCode === 'string' ? p.launchRoomCode : null,
        participants: Array.isArray(p.participants)
          ? (p.participants as UnifiedRoomParticipant[])
          : [],
      };
      if (typeof p.subMode === 'string') this.state.subMode = p.subMode;
      if (typeof p.difficulty === 'string') {
        this.state.difficulty = p.difficulty as JafaritoDifficulty;
      }
      this.state.lastError = null;
      this.emit();
      return;
    }

    if (type === 'platform_room_error') {
      this.state.lastError = String(p.messageAr ?? 'تعذر إتمام الطلب.');
      this.emit();
      return;
    }

    if (type === 'platform_invite') {
      const inv = p as unknown as UnifiedGameInvite;
      if (!this.state.invites.some((x) => x.inviteId === inv.inviteId)) {
        this.state.invites = [inv, ...this.state.invites].slice(0, 12);
        this.emit();
      }
      return;
    }

    if (type === 'platform_friends_sync') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shaashboon:friends-sync'));
      }
      void this.refreshPresenceAndInvites();
      return;
    }

    if (type === 'platform_profile_updated') {
      if (this.identity && typeof p.displayName === 'string') {
        this.identity = {
          ...this.identity,
          displayName: p.displayName,
          avatarId: typeof p.avatarId === 'string' ? p.avatarId : this.identity.avatarId,
        };
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shaashboon:profile-updated', { detail: p }));
      }
      return;
    }

    if (type === 'platform_match_launch') {
      this.state.lastMatchLaunch = {
        transport: 'online',
        roomCode: String(p.roomCode ?? ''),
        launchRoomCode: String(p.launchRoomCode ?? ''),
        gameId: (p.gameId as EcosystemGameId) ?? 'shaashboon',
        subMode: String(p.subMode ?? 'coop_boss'),
        difficulty: (p.difficulty as JafaritoDifficulty) ?? 'medium',
        hostUid: String(p.hostUid ?? ''),
      };
      this.emit();
    }
  }

  async createOnlineRoom(
    gameId: EcosystemGameId,
    options?: { isPrivate?: boolean; maxPlayers?: number; subMode?: string; difficulty?: JafaritoDifficulty }
  ): Promise<void> {
    if (!this.identity) return;
    await this.connectOnlineInternal();
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (!this.state.lastError) {
        this.state.lastError = 'خادم الأونلاين غير متصل حالياً — تعذر إنشاء الغرفة.';
        this.emit();
      }
      return;
    }
    this.state.lastError = null;
    this.sendOnline('platform_create_room', {
      ...this.identity,
      gameId,
      isPrivate: options?.isPrivate ?? true,
      maxPlayers: options?.maxPlayers ?? 4,
      subMode: options?.subMode ?? this.state.subMode,
      difficulty: options?.difficulty ?? this.state.difficulty,
    });
  }

  async joinOnlineRoom(roomCode: string): Promise<void> {
    if (!this.identity) return;
    const clean = roomCode.trim().toUpperCase();
    if (!clean) {
      this.state.lastError = 'أدخل كود الغرفة للانضمام.';
      this.emit();
      return;
    }
    await this.connectOnlineInternal();
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (!this.state.lastError) {
        this.state.lastError = 'خادم الأونلاين غير متصل حالياً — تعذر الانضمام للغرفة.';
        this.emit();
      }
      return;
    }
    this.state.lastError = null;
    this.sendOnline('platform_join_room', {
      ...this.identity,
      roomCode: clean,
    });
  }

  setOnlineRoomGame(
    gameId: EcosystemGameId,
    subMode?: string,
    difficulty?: JafaritoDifficulty
  ): void {
    this.sendOnline('platform_set_game', { gameId, subMode, difficulty });
  }

  inviteFriendOnline(toUid: string): void {
    if (!this.identity) return;
    const room = this.state.currentRoom;
    if (!room || room.transport !== 'online') {
      void this.createOnlineRoom('shaashboon', { isPrivate: true });
    }
    window.setTimeout(() => {
      if (!this.identity || !this.state.currentRoom) return;
      this.sendOnline('platform_invite', {
        toUid,
        roomCode: this.state.currentRoom.roomCode,
        gameId: this.state.currentRoom.gameId,
        fromPlayerId: this.identity.playerId,
        fromDisplayName: this.identity.displayName,
        fromAvatarId: this.identity.avatarId,
      });
    }, room ? 0 : 450);
  }

  acceptInvite(invite: UnifiedGameInvite): void {
    this.dismissInvite(invite.inviteId);
    void this.joinOnlineRoom(invite.roomCode);
  }

  startMatch(): void {
    const room = this.state.currentRoom;
    if (!room || !this.identity || room.hostUid !== this.identity.uid) return;
    if (room.transport === 'online') {
      this.sendOnline('platform_start_match', {
        gameId: room.gameId,
        subMode: this.state.subMode,
        difficulty: this.state.difficulty,
      });
      return;
    }
    // Nearby P2P Host Launch
    const launchRoomCode = `NB_${room.roomCode}`;
    const updated: UnifiedRoomState = {
      ...room,
      status: 'in_match',
      launchRoomCode,
    };
    this.state.currentRoom = updated;
    const launchEv: PlatformMatchLaunchEvent = {
      transport: 'nearby',
      roomCode: room.roomCode,
      launchRoomCode,
      gameId: room.gameId,
      subMode: this.state.subMode,
      difficulty: this.state.difficulty,
      hostUid: room.hostUid,
    };
    this.state.lastMatchLaunch = launchEv;
    this.broadcastNearbyEnvelope('nearby_match_launch', launchEv as unknown as Record<string, unknown>);
    this.emit();
  }

  endMatch(): void {
    const room = this.state.currentRoom;
    if (!room || !this.identity || room.hostUid !== this.identity.uid) return;
    if (room.transport === 'online') {
      this.sendOnline('platform_end_match', {});
    } else {
      this.state.currentRoom = { ...room, status: 'lobby', launchRoomCode: null };
      this.broadcastNearbyRoomState();
      this.emit();
    }
  }

  leaveRoom(): void {
    const room = this.state.currentRoom;
    if (!room) return;
    if (room.transport === 'online') {
      this.sendOnline('platform_leave_room', {});
      this.state.currentRoom = null;
      this.emit();
    } else {
      void this.stopNearbySession();
    }
  }

  // --- ANDROID NATIVE NEARBY CONNECTIONS (OFFLINE BLUETOOTH / WI-FI DIRECT) ---
  async refreshNearbyCapabilities(): Promise<NearbyCapabilitiesResult> {
    const caps = await getNearbyCapabilities();
    this.state.nearbyCapabilities = caps;
    this.emit();
    return caps;
  }

  async requestNearbyPermissions(): Promise<NearbyCapabilitiesResult> {
    const caps = await requestNativeNearbyPermissions();
    this.state.nearbyCapabilities = caps;
    if (!caps.permissionsGranted) {
      this.state.lastError = formatMissingPermissionsAr(caps);
    } else if (caps.locationEnabled === false) {
      this.state.lastError =
        'الأذونات ممنوحة، لكن خدمات الموقع (GPS / Location) مغلقة على الجهاز. فعّل الموقع من الإعدادات ثم أعد المحاولة.';
    } else if (caps.bluetoothEnabled === false) {
      this.state.lastError = 'يرجى تشغيل البلوتوث على الجهاز لبدء اللعب القريب.';
    } else {
      this.state.lastError = null;
    }
    this.emit();
    return caps;
  }

  async openNearbyAppSettings(): Promise<void> {
    await openNativeAppSettings();
  }

  async openNearbyLocationSettings(): Promise<void> {
    await openNativeLocationSettings();
  }

  private async ensureNearbyListeners(): Promise<void> {
    if (this.nearbyHandles.length > 0) return;
    const plugin = getNearbyPlugin();
    if (!plugin) return;

    this.nearbyHandles.push(
      await plugin.addListener('endpointFound', (ev: NearbyEndpointFoundEvent) => {
        const parsed = this.parseNearbyEndpointName(ev.endpointName);
        if (!parsed) return;
        const entry: NearbyDiscoveredRoom = {
          endpointId: ev.endpointId,
          endpointName: ev.endpointName,
          roomCode: parsed.roomCode,
          hostName: parsed.hostName,
          gameId: parsed.gameId,
        };
        const others = this.state.nearbyDiscoveredRooms.filter(
          (r) => r.endpointId !== ev.endpointId
        );
        this.state.nearbyDiscoveredRooms = [entry, ...others];
        this.emit();
      })
    );

    this.nearbyHandles.push(
      await plugin.addListener('endpointLost', ({ endpointId }) => {
        this.state.nearbyDiscoveredRooms = this.state.nearbyDiscoveredRooms.filter(
          (r) => r.endpointId !== endpointId
        );
        this.emit();
      })
    );

    this.nearbyHandles.push(
      await plugin.addListener('connectionInitiated', async (ev) => {
        const activePlugin = getNearbyPlugin();
        if (!activePlugin) return;
        try {
          await activePlugin.acceptConnection({ endpointId: ev.endpointId });
          this.state.nearbyStatusMsg = `جاري تأكيد الاتصال مع ${ev.endpointName}...`;
          this.emit();
        } catch (err) {
          this.state.lastError =
            err instanceof Error ? err.message : 'فشل قبول الاتصال القريب.';
          this.emit();
        }
      })
    );

    this.nearbyHandles.push(
      await plugin.addListener('connectionResult', (ev) => {
        if (!ev.success) {
          this.state.lastError = 'تعذر إتمام الاتصال عبر البلوتوث/الأجهزة القريبة.';
          this.emit();
          return;
        }
        this.state.nearbyStatusMsg = 'تم الاتصال بنجاح عبر الأجهزة القريبة!';
        if (this.state.nearbyRole === 'client' && this.identity) {
          void this.sendNearbyRaw(
            JSON.stringify({
              type: 'nearby_hello',
              payload: {
                uid: this.identity.uid,
                playerId: this.identity.playerId,
                displayName: this.identity.displayName,
                avatarId: this.identity.avatarId,
              },
            }),
            ev.endpointId
          );
        } else if (this.state.nearbyRole === 'host') {
          this.broadcastNearbyRoomState();
        }
        void this.refreshNearbyCapabilities();
        this.emit();
      })
    );

    this.nearbyHandles.push(
      await plugin.addListener('disconnected', ({ endpointId }) => {
        const droppedUid = this.nearbyEndpointToUid.get(endpointId);
        this.nearbyEndpointToUid.delete(endpointId);
        if (this.state.nearbyRole === 'host' && droppedUid) {
          this.nearbyClients.delete(droppedUid);
          this.syncNearbyRoomFromClients();
          this.broadcastNearbyRoomState();
        } else if (this.state.nearbyRole === 'client') {
          this.state.nearbyStatusMsg = 'انقطع الاتصال بالمضيف القريب.';
          if (this.state.currentRoom) {
            this.state.currentRoom = {
              ...this.state.currentRoom,
              participants: this.state.currentRoom.participants.map((m) =>
                m.isHost ? { ...m, connectionState: 'disconnected' } : m
              ),
            };
          }
        }
        void this.refreshNearbyCapabilities();
        this.emit();
      })
    );

    this.nearbyHandles.push(
      await plugin.addListener('payloadReceived', ({ endpointId, data }) => {
        try {
          const msg = JSON.parse(data) as {
            type?: string;
            payload?: Record<string, unknown>;
          };
          this.handleNearbyEnvelope(endpointId, msg.type ?? '', msg.payload ?? {});
        } catch {
          // Ignore malformed P2P message
        }
      })
    );
  }

  private parseNearbyEndpointName(
    endpointName: string
  ): { roomCode: string; gameId: EcosystemGameId; hostName: string } | null {
    // Format: SHA|ROOM|GAMEID|HOSTNAME
    const parts = endpointName.split('|');
    if (parts.length >= 4 && parts[0] === 'SHA') {
      const gameRaw = parts[2];
      const gameId: EcosystemGameId =
        gameRaw === 'harb' || gameRaw === 'chains' || gameRaw === 'jafarito'
          ? gameRaw
          : 'shaashboon';
      return {
        roomCode: parts[1],
        gameId,
        hostName: parts.slice(3).join('|') || 'مضيف قريب',
      };
    }
    return {
      roomCode: 'NEARBY',
      gameId: 'shaashboon',
      hostName: endpointName || 'جهاز قريب',
    };
  }

  private async sendNearbyRaw(data: string, endpointId?: string): Promise<void> {
    const plugin = getNearbyPlugin();
    if (!plugin) return;
    try {
      await plugin.sendPayload(endpointId ? { data, endpointId } : { data });
    } catch {
      // Non-fatal P2P send failure
    }
  }

  private broadcastNearbyEnvelope(type: string, payload: Record<string, unknown>): void {
    void this.sendNearbyRaw(JSON.stringify({ type, payload }));
  }

  private syncNearbyRoomFromClients(): void {
    if (!this.identity || !this.state.currentRoom) return;
    const hostPart: UnifiedRoomParticipant = {
      uid: this.identity.uid,
      playerId: this.identity.playerId,
      displayName: this.identity.displayName,
      avatarId: this.identity.avatarId,
      isHost: true,
      ready: true,
      connectionState: 'connected',
    };
    this.state.currentRoom = {
      ...this.state.currentRoom,
      participants: [hostPart, ...Array.from(this.nearbyClients.values())],
    };
  }

  private broadcastNearbyRoomState(): void {
    if (this.state.nearbyRole !== 'host' || !this.state.currentRoom) return;
    this.broadcastNearbyEnvelope('nearby_room_state', {
      room: this.state.currentRoom,
      subMode: this.state.subMode,
      difficulty: this.state.difficulty,
    });
  }

  private handleNearbyEnvelope(
    endpointId: string,
    type: string,
    p: Record<string, unknown>
  ): void {
    if (type === 'nearby_hello' && this.state.nearbyRole === 'host') {
      const uid = String(p.uid ?? `peer_${endpointId}`);
      this.nearbyEndpointToUid.set(endpointId, uid);
      this.nearbyClients.set(uid, {
        uid,
        playerId: String(p.playerId ?? 'SHA-NEARBY'),
        displayName: String(p.displayName ?? 'لاعب قريب'),
        avatarId: String(p.avatarId ?? 'mc_flame_hood'),
        isHost: false,
        ready: true,
        connectionState: 'connected',
      });
      this.syncNearbyRoomFromClients();
      this.broadcastNearbyRoomState();
      this.emit();
      return;
    }

    if (type === 'nearby_room_state' && this.state.nearbyRole === 'client') {
      const room = p.room as UnifiedRoomState | undefined;
      if (room) {
        this.state.currentRoom = { ...room, transport: 'nearby' };
      }
      if (typeof p.subMode === 'string') this.state.subMode = p.subMode;
      if (typeof p.difficulty === 'string') {
        this.state.difficulty = p.difficulty as JafaritoDifficulty;
      }
      this.emit();
      return;
    }

    if (type === 'nearby_match_launch' && this.state.nearbyRole === 'client') {
      this.state.lastMatchLaunch = p as unknown as PlatformMatchLaunchEvent;
      if (this.state.currentRoom) {
        this.state.currentRoom = {
          ...this.state.currentRoom,
          status: 'in_match',
          launchRoomCode: String(p.launchRoomCode ?? ''),
        };
      }
      this.emit();
      return;
    }

    if (type === 'nearby_game_packet') {
      const pkt = p as unknown as NearbyGameStatePacket;
      if (this.state.nearbyRole === 'host') {
        void this.sendNearbyRaw(JSON.stringify({ type, payload: p }));
      }
      for (const listener of this.nearbyGameListeners) {
        listener(pkt);
      }
    }
  }

  async hostNearbyRoom(gameId: EcosystemGameId): Promise<void> {
    if (!isNativeAndroidNearbySupported()) {
      this.state.lastError = 'البث القريب عبر البلوتوث متاح داخل تطبيق Android المثبت (APK).';
      this.emit();
      return;
    }
    if (!this.identity) return;
    await this.stopNearbySession();
    await this.ensureNearbyListeners();
    const plugin = getNearbyPlugin();
    if (!plugin) return;

    const caps = await this.requestNearbyPermissions();
    if (!caps.permissionsGranted) {
      this.state.lastError = formatMissingPermissionsAr(caps);
      this.emit();
      return;
    }
    if (caps.locationEnabled === false) {
      this.state.lastError =
        'يرجى تشغيل خدمة الموقع (GPS) على الهاتف حتى تعمل مكتبة Google Nearby Connections لإنشاء الغرفة القريبة.';
      this.emit();
      return;
    }
    if (caps.bluetoothEnabled === false) {
      this.state.lastError = 'يرجى تشغيل البلوتوث على الجهاز أولاً ثم إعادة المحاولة.';
      this.emit();
      return;
    }

    const code = `BT${Math.floor(100 + Math.random() * 899)}`;
    const endpointName = `SHA|${code}|${gameId}|${this.identity.displayName.slice(0, 14)}`;
    try {
      await plugin.startAdvertising({ endpointName });
      this.state.nearbyActive = true;
      this.state.nearbyRole = 'host';
      this.state.nearbyStatusMsg = `الغرفة القريبة (${code}) تبث الآن عبر البلوتوث/Wi-Fi Direct بدون إنترنت.`;
      this.state.lastError = null;
      this.state.currentRoom = {
        roomCode: code,
        transport: 'nearby',
        gameId,
        hostUid: this.identity.uid,
        isPrivate: true,
        maxPlayers: 4,
        status: 'lobby',
        launchRoomCode: null,
        participants: [
          {
            uid: this.identity.uid,
            playerId: this.identity.playerId,
            displayName: this.identity.displayName,
            avatarId: this.identity.avatarId,
            isHost: true,
            ready: true,
            connectionState: 'connected',
          },
        ],
      };
      await this.refreshNearbyCapabilities();
      this.emit();
    } catch (err) {
      this.state.lastError = err instanceof Error ? err.message : 'تعذر بدء الغرفة القريبة.';
      this.emit();
    }
  }

  async discoverNearbyRooms(): Promise<void> {
    if (!isNativeAndroidNearbySupported()) {
      this.state.lastError = 'البحث عن الغرف القريبة متاح داخل تطبيق Android المثبت (APK).';
      this.emit();
      return;
    }
    await this.stopNearbySession();
    await this.ensureNearbyListeners();
    const plugin = getNearbyPlugin();
    if (!plugin) return;

    const caps = await this.requestNearbyPermissions();
    if (!caps.permissionsGranted) {
      this.state.lastError = formatMissingPermissionsAr(caps);
      this.emit();
      return;
    }
    if (caps.locationEnabled === false) {
      this.state.lastError =
        'يرجى تشغيل خدمة الموقع (GPS) على الهاتف للبحث عن الأجهزة القريبة.';
      this.emit();
      return;
    }
    if (caps.bluetoothEnabled === false) {
      this.state.lastError = 'يرجى تشغيل البلوتوث على الجهاز أولاً ثم بدء البحث.';
      this.emit();
      return;
    }

    try {
      this.state.nearbyDiscoveredRooms = [];
      await plugin.startDiscovery();
      this.state.nearbyActive = true;
      this.state.nearbyRole = 'client';
      this.state.nearbyStatusMsg = 'جاري البحث عن أجهزة شعشبون القريبة...';
      this.state.lastError = null;
      await this.refreshNearbyCapabilities();
      this.emit();
    } catch (err) {
      this.state.lastError = err instanceof Error ? err.message : 'تعذر بدء البحث القريب.';
      this.emit();
    }
  }

  async joinDiscoveredNearbyRoom(room: NearbyDiscoveredRoom): Promise<void> {
    const plugin = getNearbyPlugin();
    if (!plugin || !this.identity) return;
    try {
      this.state.nearbyRole = 'client';
      this.state.nearbyStatusMsg = `جاري الاتصال بغرفة ${room.hostName}...`;
      this.state.lastError = null;
      this.emit();
      await plugin.requestConnection({
        endpointId: room.endpointId,
        endpointName: this.identity.displayName,
      });
    } catch (err) {
      this.state.lastError = err instanceof Error ? err.message : 'فشل الاتصال بالغرفة القريبة.';
      this.emit();
    }
  }

  setNearbyGame(gameId: EcosystemGameId, subMode?: string, difficulty?: JafaritoDifficulty): void {
    if (this.state.nearbyRole !== 'host' || !this.state.currentRoom) return;
    this.state.currentRoom = { ...this.state.currentRoom, gameId };
    if (subMode) this.state.subMode = subMode;
    if (difficulty) this.state.difficulty = difficulty;
    this.broadcastNearbyRoomState();
    this.emit();
  }

  sendNearbyGamePacket(
    gameId: EcosystemGameId,
    kind: NearbyGameStatePacket['kind'],
    data: Record<string, unknown>
  ): void {
    if (!this.identity || !this.state.nearbyActive) return;
    const pkt: NearbyGameStatePacket = {
      fromUid: this.identity.uid,
      gameId,
      kind,
      data,
    };
    this.broadcastNearbyEnvelope('nearby_game_packet', pkt as unknown as Record<string, unknown>);
  }

  async stopNearbySession(): Promise<void> {
    const plugin = getNearbyPlugin();
    this.nearbyEndpointToUid.clear();
    this.nearbyClients.clear();
    this.state.nearbyDiscoveredRooms = [];
    this.state.nearbyActive = false;
    this.state.nearbyRole = 'none';
    this.state.nearbyStatusMsg = '';
    if (this.state.currentRoom?.transport === 'nearby') {
      this.state.currentRoom = null;
    }
    if (plugin) {
      try {
        await plugin.stopAll();
      } catch {
        // Ignore cleanup errors
      }
      await this.refreshNearbyCapabilities();
    }
    this.emit();
  }
}

export const sharedMultiplayer = new SharedMultiplayerController();
