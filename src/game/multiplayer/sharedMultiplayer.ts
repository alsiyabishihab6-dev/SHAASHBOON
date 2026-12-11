import {
  EcosystemGameId,
  JafaritoDifficulty,
  UnifiedGameInvite,
  UnifiedRoomParticipant,
  UnifiedRoomState,
} from '../types';
import { addOrUpdateLocalNearbyFriend } from '../platform/guestClient';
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
  transport: 'nearby';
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

  private nearbyHandles: PluginListenerHandle[] = [];
  private nearbyEndpointToUid = new Map<string, string>();
  private nearbyClients = new Map<string, UnifiedRoomParticipant>();
  private nearbyGameListeners = new Set<GamePacketListener>();
  private listeners = new Set<SnapshotListener>();

  private state: SharedMultiplayerSnapshot = {
    connectionStatus: 'disconnected',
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
    this.identity = identity;
    if (this.state.nearbyActive && this.state.currentRoom) {
      if (this.state.nearbyRole === 'host') {
        this.syncNearbyRoomFromClients();
        this.broadcastNearbyRoomState();
      } else if (this.state.nearbyRole === 'client') {
        void this.sendNearbyRaw(
          JSON.stringify({
            type: 'nearby_hello',
            payload: {
              uid: identity.uid,
              playerId: identity.playerId,
              displayName: identity.displayName,
              avatarId: identity.avatarId,
            },
          })
        );
      }
    }
    void this.refreshNearbyCapabilities();
  }

  setCurrentGame(game: EcosystemGameId | 'hub', _statusText?: string): void {
    this.currentGame = game;
  }

  getCurrentGame(): EcosystemGameId | 'hub' {
    return this.currentGame;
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

  startMatch(): void {
    const room = this.state.currentRoom;
    if (!room || !this.identity || room.hostUid !== this.identity.uid) return;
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
    this.broadcastNearbyEnvelope(
      'nearby_match_launch',
      launchEv as unknown as Record<string, unknown>
    );
    this.emit();
  }

  endMatch(): void {
    const room = this.state.currentRoom;
    if (!room || !this.identity || room.hostUid !== this.identity.uid) return;
    this.state.currentRoom = { ...room, status: 'lobby', launchRoomCode: null };
    this.broadcastNearbyRoomState();
    this.emit();
  }

  leaveRoom(): void {
    if (!this.state.currentRoom) return;
    void this.stopNearbySession();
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
        this.state.connectionStatus = 'connected';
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
          this.state.connectionStatus = 'disconnected';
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
    const participants = [hostPart, ...Array.from(this.nearbyClients.values())];
    this.state.currentRoom = {
      ...this.state.currentRoom,
      participants,
    };
    this.state.onlineUsers = participants
      .filter((p) => p.uid !== this.identity?.uid)
      .map((p) => ({
        uid: p.uid,
        playerId: p.playerId,
        displayName: p.displayName,
        avatarId: p.avatarId,
        currentGame: this.state.currentRoom?.gameId ?? 'hub',
        status: 'متصل بالبلوتوث القريب',
        roomCode: this.state.currentRoom?.roomCode ?? '',
      }));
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
      const playerId = String(p.playerId ?? 'SHA-NEARBY');
      const displayName = String(p.displayName ?? 'لاعب قريب');
      const avatarId = String(p.avatarId ?? 'mc_flame_hood');
      this.nearbyEndpointToUid.set(endpointId, uid);
      this.nearbyClients.set(uid, {
        uid,
        playerId,
        displayName,
        avatarId,
        isHost: false,
        ready: true,
        connectionState: 'connected',
      });
      addOrUpdateLocalNearbyFriend({ uid, playerId, displayName, avatarId });
      this.syncNearbyRoomFromClients();
      this.broadcastNearbyRoomState();
      this.emit();
      return;
    }

    if (type === 'nearby_room_state' && this.state.nearbyRole === 'client') {
      const room = p.room as UnifiedRoomState | undefined;
      if (room) {
        this.state.currentRoom = { ...room, transport: 'nearby' };
        this.state.onlineUsers = (room.participants || [])
          .filter((part) => part.uid !== this.identity?.uid)
          .map((part) => ({
            uid: part.uid,
            playerId: part.playerId,
            displayName: part.displayName,
            avatarId: part.avatarId,
            currentGame: room.gameId,
            status: 'متصل بالبلوتوث القريب',
            roomCode: room.roomCode,
          }));
        for (const part of room.participants || []) {
          if (part.uid !== this.identity?.uid) {
            addOrUpdateLocalNearbyFriend({
              uid: part.uid,
              playerId: part.playerId,
              displayName: part.displayName,
              avatarId: part.avatarId,
            });
          }
        }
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
      this.state.connectionStatus = 'connected';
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
      this.state.connectionStatus = 'connecting';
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
    this.state.connectionStatus = 'disconnected';
    this.state.nearbyStatusMsg = '';
    this.state.onlineUsers = [];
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
