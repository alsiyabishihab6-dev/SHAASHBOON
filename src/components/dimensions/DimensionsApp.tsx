import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bug,
  Camera,
  Cloud,
  Compass,
  Copy,
  Eye,
  Flashlight,
  Ghost,
  Layers,
  Lock,
  LogOut,
  Mic,
  MicOff,
  Play,
  Radio,
  RotateCcw,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  Skull,
  Smile,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Video,
  Volume2,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CHARACTERS, getCharacterById } from '../../game/characters/characterRegistry';
import {
  BackroomsCoopRoomMeta,
  BackroomsEntityId,
  BackroomsHudSnapshot,
  BackroomsLevelCategory,
  BackroomsLevelId,
  BackroomsPlayMode,
  BackroomsSaveData,
  DimensionsItemId,
  GhostPrankId,
  PlayerBodyMorphId,
} from '../../game/dimensions3d/dimensionsTypes';
import {
  BACKROOMS_ITEMS,
  BACKROOMS_LEVELS,
  EMOTE_CATALOG,
  getEntityArchetypeLabelAr,
  getLevelSpec,
  getMorphSpec,
  PLAYER_BODY_MORPHS,
} from '../../game/dimensions3d/dimensionsWorldData';
import { MONSTER_CODEX_LIST } from '../../game/dimensions3d/dimensionsMonsters';
import {
  DimensionsEngine,
  DimensionsRemotePeer,
  RemoteMonsterSyncItem,
  WorldInteractSyncPayload,
} from '../../game/dimensions3d/DimensionsEngine';
import { FpsDanceId } from '../../game/types';
import { dimensionsAudio, VoicePeerStatus } from '../../game/dimensions3d/dimensionsVoiceAudio';
import {
  fetchDimensionsProgressFromCloud,
  FriendWithAvatar,
  GuestPlayerIdentity,
  saveDimensionsProgressToCloud,
  subscribeFriendsList,
} from '../../game/firebase/firebaseClient';
import {
  dismissUnifiedRoomInvite,
  listUnifiedOpenRooms,
  normalizeRoomCode,
  sendUnifiedRoomInvite,
  subscribeUnifiedRoomInvites,
  UnifiedInvite,
  UnifiedRoomSession,
  UnifiedRoomSnapshot,
} from '../../game/network/UnifiedMultiplayerTransport';
import {
  loadDimensionsSave,
  persistDimensionsSave,
} from '../../game/systems/saveSystem';
import { CharacterAvatar } from '../CharacterAvatar';
import { UnifiedAuthCard } from '../UnifiedAuthCard';

interface DimensionsAppProps {
  uid: string;
  username: string;
  isSignedIn: boolean;
  isFirebaseAuthed: boolean;
  authUser: User | null;
  guestIdentity: GuestPlayerIdentity | null;
  authBusy: boolean;
  authError: string | null;
  unlockedCharacters: string[];
  isCoarsePointer: boolean;
  onLoginWithGoogle: () => Promise<void>;
  onGuestLogin: (name: string) => Promise<void>;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onRewardCoins: (coins: number) => void;
  onExitToHub: () => void;
}

type HubTab = 'play' | 'coop' | 'levels' | 'entities' | 'locker' | 'settings';
type LevelFilter = 'all' | BackroomsLevelCategory;

const ALL_MORPHS = Object.values(PLAYER_BODY_MORPHS);

export const DimensionsApp: React.FC<DimensionsAppProps> = ({
  uid,
  username,
  isSignedIn,
  isFirebaseAuthed,
  authBusy,
  authError,
  unlockedCharacters,
  isCoarsePointer,
  onLoginWithGoogle,
  onGuestLogin,
  onLoginWithUsername,
  onRegisterWithUsername,
  onSignOut,
  onSaveUsername,
  onRewardCoins,
  onExitToHub,
}) => {
  const [dimSave, setDimSave] = useState<BackroomsSaveData>(() => loadDimensionsSave());
  const [viewMode, setViewMode] = useState<'hub' | 'ingame'>('hub');
  const [hubTab, setHubTab] = useState<HubTab>('play');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [selectedStartLevel, setSelectedStartLevel] = useState<BackroomsLevelId>(
    () => loadDimensionsSave().currentDimension || 'level_0'
  );
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Backrooms Cassette Tokens (used for unlocking the 20 emotes & comedy cosmetics cleanly)
  const [cassetteTokens, setCassetteTokens] = useState<number>(() => {
    const s = loadDimensionsSave();
    return 180 + s.discoveredDimensions.length * 40;
  });

  // Co-op Room State (supports >4 players: 2 to 12 players!)
  const [roomCodeInput, setRoomCodeInput] = useState(() => `BKR${Math.floor(100 + Math.random() * 899)}`);
  const [maxPlayers, setMaxPlayers] = useState<number>(8);
  const [roomTitleInput, setRoomTitleInput] = useState<string>(() => `فريق ${username || 'شعشبون'}`);
  const [roomChaosLevel, setRoomChaosLevel] = useState<'normal' | 'high_comedy'>('high_comedy');
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [roomSession, setRoomSession] = useState<UnifiedRoomSession<BackroomsCoopRoomMeta> | null>(null);
  const [roomSnapshot, setRoomSnapshot] = useState<UnifiedRoomSnapshot<BackroomsCoopRoomMeta> | null>(null);
  const [publicRooms, setPublicRooms] = useState<UnifiedRoomSnapshot<BackroomsCoopRoomMeta>[]>([]);
  const [friends, setFriends] = useState<FriendWithAvatar[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<UnifiedInvite[]>([]);
  const [coopError, setCoopError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // In-game Runtime Refs & HUD
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DimensionsEngine | null>(null);
  const roomSessionRef = useRef<UnifiedRoomSession<BackroomsCoopRoomMeta> | null>(null);
  const roomSnapshotRef = useRef<UnifiedRoomSnapshot<BackroomsCoopRoomMeta> | null>(null);
  const [hud, setHud] = useState<BackroomsHudSnapshot | null>(null);
  const [showPauseModal, setShowPauseModal] = useState(false);
  const [showLevelInfoModal, setShowLevelInfoModal] = useState(false);
  const [showEmoteWheel, setShowEmoteWheel] = useState(false);
  const [showMorphModal, setShowMorphModal] = useState(false);
  const [showVoiceDrawer, setShowVoiceDrawer] = useState(false);
  const [showDebugDrawer, setShowDebugDrawer] = useState(false);
  const [showMicConsentModal, setShowMicConsentModal] = useState(false);
  const [voicePeers, setVoicePeers] = useState<VoicePeerStatus[]>([]);
  const [micBusy, setMicBusy] = useState(false);
  const [joystickUi, setJoystickUi] = useState({ x: 0, y: 0, active: false });
  const joyOriginRef = useRef({ x: 0, y: 0, id: -1 });
  const pendingLaunchLevelRef = useRef<BackroomsLevelId | null>(null);

  roomSessionRef.current = roomSession;
  roomSnapshotRef.current = roomSnapshot;

  const commitDimSave = useCallback((updater: (prev: BackroomsSaveData) => BackroomsSaveData) => {
    setDimSave((prev) => {
      const next = { ...updater(prev), lastSavedAt: new Date().toISOString() };
      persistDimensionsSave(next);
      return next;
    });
  }, []);

  // Sync with Firebase Cloud Save on login
  useEffect(() => {
    if (!isFirebaseAuthed || !uid) return;
    let alive = true;
    void fetchDimensionsProgressFromCloud(uid)
      .then((json) => {
        if (!alive || !json) return;
        const parsed = JSON.parse(json) as Partial<BackroomsSaveData>;
        setDimSave((prev) => {
          const validDims = new Set(BACKROOMS_LEVELS.map((l) => l.id));
          const mergedDims = Array.from(
            new Set([
              ...prev.discoveredDimensions,
              ...(parsed.discoveredDimensions ?? []).filter((d) => validDims.has(d)),
            ])
          );
          const merged: BackroomsSaveData = {
            ...prev,
            ...parsed,
            currentDimension:
              parsed.currentDimension && validDims.has(parsed.currentDimension)
                ? parsed.currentDimension
                : prev.currentDimension,
            discoveredDimensions: mergedDims.length ? mergedDims : ['level_0'],
            encounteredMonsters: Array.from(
              new Set([...prev.encounteredMonsters, ...(parsed.encounteredMonsters ?? [])])
            ),
            unlockedEmotes: Array.from(
              new Set([...prev.unlockedEmotes, ...(parsed.unlockedEmotes ?? [])])
            ),
            equippedEmotes:
              parsed.equippedEmotes && parsed.equippedEmotes.length >= 4
                ? parsed.equippedEmotes.slice(0, 8)
                : prev.equippedEmotes,
            bodycamSettings: {
              ...prev.bodycamSettings,
              ...(parsed.bodycamSettings ?? {}),
              micEnabled: false,
            },
          };
          persistDimensionsSave(merged);
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isFirebaseAuthed, uid]);

  // Subscribe to Friends & Room Invites
  useEffect(() => {
    if (!isFirebaseAuthed || !uid) {
      setFriends([]);
      setIncomingInvites([]);
      return;
    }
    const u1 = subscribeFriendsList(uid, setFriends);
    const u2 = subscribeUnifiedRoomInvites(uid, 'dimensions_3d', setIncomingInvites);
    return () => {
      u1();
      u2();
    };
  }, [isFirebaseAuthed, uid]);

  const handleSaveCloudNow = async () => {
    if (!isFirebaseAuthed || !uid) {
      setCloudNotice('سجّل الدخول بحساب جوجل أو اسم المستخدم لحفظ التقدم سحابياً.');
      return;
    }
    try {
      await saveDimensionsProgressToCloud(uid, JSON.stringify(dimSave));
      setCloudNotice('تم حفظ تقدم «الباكرومز: نسخة شعشبون» في السحابة بنجاح!');
    } catch {
      setCloudNotice('تعذر الحفظ السحابي مؤقتاً — تم الحفظ محلياً.');
    }
  };

  const refreshPublicRooms = async () => {
    try {
      const list = await listUnifiedOpenRooms<BackroomsCoopRoomMeta>('dimensions_3d');
      setPublicRooms(list.filter((r) => !r.meta?.isPrivate));
    } catch {
      setPublicRooms([]);
    }
  };

  useEffect(() => {
    if (hubTab === 'coop' && viewMode === 'hub') {
      void refreshPublicRooms();
    }
  }, [hubTab, viewMode]);

  const leaveCoopRoom = useCallback(async () => {
    dimensionsAudio.bindRoomSession(null, '');
    const s = roomSessionRef.current;
    if (s) {
      await s.leave().catch(() => {});
    }
    setRoomSession(null);
    setRoomSnapshot(null);
  }, []);

  const launchBackroomsSession = useCallback(
    (startLevel: BackroomsLevelId, mode: BackroomsPlayMode, coopMeta?: BackroomsCoopRoomMeta) => {
      pendingLaunchLevelRef.current = startLevel;
      commitDimSave((p) => ({
        ...p,
        playMode: mode,
        currentDimension: startLevel,
      }));
      if (coopMeta) {
        setRoomChaosLevel(coopMeta.chaosLevel ?? 'high_comedy');
      }
      setShowPauseModal(false);
      setShowLevelInfoModal(false);
      setShowEmoteWheel(false);
      setShowMorphModal(false);
      setViewMode('ingame');
    },
    [commitDimSave]
  );

  const connectCoopRoom = async (codeRaw: string) => {
    if (!isFirebaseAuthed) {
      setCoopError('الغرف الجماعية أونلاين تتطلب تسجيل الدخول.');
      setShowAuthModal(true);
      return;
    }
    setCoopError(null);
    await leaveCoopRoom();
    const code = normalizeRoomCode(codeRaw, 'BKR');
    const clampedMax = Math.max(2, Math.min(12, maxPlayers));
    try {
      const sess = await UnifiedRoomSession.connect<BackroomsCoopRoomMeta>({
        mode: 'online',
        game: 'dimensions_3d',
        roomCode: code,
        maxPlayers: clampedMax,
        player: {
          uid,
          username,
          characterId: dimSave.selectedSkinId,
          hp: 100,
          maxHp: 100,
          ready: true,
          alive: true,
          x: 0,
          y: 0,
          z: 20,
          yaw: 0,
          pitch: 0,
          extra: {
            dimensionId: selectedStartLevel,
            morphId: dimSave.preferredStartMorph,
            ghostForm: null,
          },
        },
        initialMeta: {
          hostUid: uid,
          hostName: username,
          roomTitle: roomTitleInput.trim() || `غرفة ${username}`,
          maxPlayers: clampedMax,
          isPrivate: isPrivateRoom,
          dimensionId: selectedStartLevel,
          started: false,
          allowLateRejoin: true,
          chaosLevel: roomChaosLevel,
          savedAtMs: Date.now(),
          collectedNodeIds: [],
          unlockedDoorIds: [],
        },
      });
      setRoomSession(sess);
      setRoomCodeInput(code);
      dimensionsAudio.bindRoomSession(sess, uid);
    } catch (err) {
      setCoopError(err instanceof Error ? err.message : 'تعذر الاتصال بالغرفة.');
    }
  };

  // Subscribe to Room Snapshots & Events (up to 12 players + Ghost Pranks + World Sync)
  useEffect(() => {
    if (!roomSession) return;
    const unsubRoom = roomSession.onRoomState((snap) => {
      setRoomSnapshot(snap);
      if (snap.meta?.started && viewMode === 'hub') {
        launchBackroomsSession(snap.meta.dimensionId || 'level_0', 'multiplayer', snap.meta);
      }
      if (engineRef.current) {
        const remotes: DimensionsRemotePeer[] = Object.values(snap.players)
          .filter((p) => p.uid !== uid)
          .map((p) => ({
            uid: p.uid,
            username: p.username,
            characterId: p.characterId,
            x: Number(p.x ?? 0),
            y: Number(p.y ?? 0),
            z: Number(p.z ?? 20),
            yaw: Number(p.yaw ?? 0),
            pitch: Number(p.pitch ?? 0),
            hp: Number(p.hp ?? 100),
            alive: p.alive !== false,
            dimensionId:
              (p.extra?.dimensionId as BackroomsLevelId) || snap.meta.dimensionId || 'level_0',
            moveSpeed: Number(p.extra?.moveSpeed ?? 0),
            crouching: Boolean(p.extra?.crouching),
            grounded: p.extra?.grounded !== false,
            dance: (p.extra?.dance as FpsDanceId) || 'none',
            morphId: (p.extra?.morphId as PlayerBodyMorphId) || 'normal',
            ghostForm: (p.extra?.ghostForm as BackroomsHudSnapshot['ghostForm']) ?? null,
          }));
        engineRef.current.applyRemotePlayers(remotes);
      }
    });

    const unsubEvents = roomSession.onEvent((ev) => {
      if (ev.senderUid === uid) return;
      if (ev.type === 'share_item' && typeof ev.payload.itemId === 'string') {
        if (!ev.payload.targetUid || ev.payload.targetUid === uid) {
          engineRef.current?.receiveSharedItem(ev.payload.itemId as DimensionsItemId, ev.senderName);
        }
      } else if (ev.type === 'revive_ally' && ev.payload.targetUid === uid) {
        engineRef.current?.triggerRevivedByAlly(ev.senderName);
      } else if (ev.type === 'world_interact' && ev.payload.nodeId) {
        engineRef.current?.applyWorldInteractSync(ev.payload as unknown as WorldInteractSyncPayload);
      } else if (ev.type === 'monsters_sync' && Array.isArray(ev.payload.monsters)) {
        engineRef.current?.applyRemoteMonsters(ev.payload.monsters as RemoteMonsterSyncItem[]);
      } else if (ev.type === 'dim_change' && typeof ev.payload.dimensionId === 'string') {
        engineRef.current?.loadDimension(ev.payload.dimensionId as BackroomsLevelId, false);
      } else if (ev.type === 'ghost_prank' && typeof ev.payload.prankId === 'string') {
        const pos = (ev.payload.pos as { x: number; z: number }) ?? { x: 0, z: 0 };
        engineRef.current?.receiveRemoteGhostPrank(
          ev.payload.prankId as GhostPrankId,
          ev.senderName,
          pos
        );
      }
    });

    return () => {
      unsubRoom();
      unsubEvents();
    };
  }, [launchBackroomsSession, roomSession, uid, viewMode]);

  // Mount / Dispose DimensionsEngine when ingame
  useEffect(() => {
    if (viewMode !== 'ingame') return;
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const activePlayMode: BackroomsPlayMode = roomSnapshot ? 'multiplayer' : dimSave.playMode;
    const startDim: BackroomsLevelId =
      pendingLaunchLevelRef.current ??
      roomSnapshot?.meta?.dimensionId ??
      dimSave.currentDimension ??
      'level_0';
    pendingLaunchLevelRef.current = null;

    const engine = new DimensionsEngine({
      mountEl,
      characterId: dimSave.selectedSkinId,
      playMode: activePlayMode,
      teamCount: roomSnapshot ? Object.keys(roomSnapshot.players).length : 1,
      initialDimension: startDim,
      initialInventory: dimSave.inventory,
      initialMorph: dimSave.preferredStartMorph,
      allowChaosMorphs: dimSave.allowChaosMorphs,
      highChaosRoom: roomSnapshot?.meta?.chaosLevel === 'high_comedy' || roomChaosLevel === 'high_comedy',
      initialCollectedNodeIds: roomSnapshot?.meta?.collectedNodeIds ?? [],
      initialUnlockedDoorIds: roomSnapshot?.meta?.unlockedDoorIds ?? [],
      isRoomHost: roomSessionRef.current ? roomSessionRef.current.getIsHost() : true,
      bodycamSettings: dimSave.bodycamSettings,
      myUid: uid,
      onHudUpdate: (nextHud) => setHud(nextHud),
      onDiscoverDimension: (dim) => {
        commitDimSave((prev) => {
          const isNew = !prev.discoveredDimensions.includes(dim);
          if (isNew) {
            setCassetteTokens((t) => t + 40);
            onRewardCoins(15);
          }
          return {
            ...prev,
            currentDimension: dim,
            discoveredDimensions: isNew
              ? [...prev.discoveredDimensions, dim]
              : prev.discoveredDimensions,
          };
        });
      },
      onEncounterMonster: (mId: BackroomsEntityId) => {
        commitDimSave((prev) =>
          prev.encounteredMonsters.includes(mId)
            ? prev
            : { ...prev, encounteredMonsters: [...prev.encounteredMonsters, mId] }
        );
      },
      onShareItemEvent: (itemId) => {
        void roomSessionRef.current?.sendEvent('share_item', { itemId });
      },
      onReviveAllyEvent: (targetUid) => {
        void roomSessionRef.current?.sendEvent('revive_ally', { targetUid });
      },
      onGhostPrankEvent: (prankId, pos) => {
        void roomSessionRef.current?.sendEvent('ghost_prank', { prankId, pos });
      },
      onWorldInteractSync: (payload) => {
        void roomSessionRef.current?.sendEvent(
          'world_interact',
          payload as unknown as Record<string, unknown>
        );
      },
      onEmitMonstersSync: (monsters) => {
        void roomSessionRef.current?.sendEvent('monsters_sync', { monsters });
      },
      onDimensionChangeSync: (dimId) => {
        void roomSessionRef.current?.sendEvent('dim_change', { dimensionId: dimId });
        const curMeta = roomSnapshotRef.current?.meta;
        if (roomSessionRef.current?.getIsHost() && curMeta) {
          void roomSessionRef.current?.updateRoomMeta({
            ...curMeta,
            dimensionId: dimId,
            savedAtMs: Date.now(),
          });
        }
      },
      onEmitLocalState: (st) => {
        roomSessionRef.current?.updateMyPlayerState({
          x: st.x,
          y: st.y,
          z: st.z,
          yaw: st.yaw,
          pitch: st.pitch,
          hp: st.hp,
          alive: st.alive,
          extra: {
            dimensionId: st.dimensionId,
            moveSpeed: st.moveSpeed ?? 0,
            crouching: Boolean(st.crouching),
            grounded: st.grounded !== false,
            dance: st.dance ?? 'none',
            morphId: st.morphId ?? 'normal',
            ghostForm: st.ghostForm ?? null,
          },
        });
      },
    });
    engineRef.current = engine;
    dimensionsAudio.setSpeakerVolume(dimSave.bodycamSettings.speakerVolume);
    dimensionsAudio.setVoiceMode(dimSave.bodycamSettings.voiceMode);
    dimensionsAudio.setMicSensitivity(dimSave.bodycamSettings.micSensitivity);

    const peerPoll = window.setInterval(() => {
      setVoicePeers(dimensionsAudio.getPeerStatuses());
    }, 1000);

    return () => {
      window.clearInterval(peerPoll);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Global in-game hotkeys: ESC (pause), L (level info), B (emote wheel), M (morph quick picker)
  useEffect(() => {
    if (viewMode !== 'ingame') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setShowPauseModal((p) => {
          const next = !p;
          engineRef.current?.setPaused(next);
          if (next) document.exitPointerLock?.();
          return next;
        });
      } else if (e.code === 'KeyL') {
        setShowLevelInfoModal((p) => !p);
      } else if (e.code === 'KeyB') {
        setShowEmoteWheel((p) => !p);
      } else if (e.code === 'KeyM') {
        setShowMorphModal((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode]);

  const handleSaveAndExitIngame = useCallback(() => {
    if (hud) {
      commitDimSave((prev) => ({
        ...prev,
        currentDimension: hud.dimensionId,
        inventory: hud.inventory,
        preferredStartMorph: hud.activeMorph,
      }));
    }
    void dimensionsAudio.setMicrophoneEnabled(false);
    setViewMode('hub');
  }, [commitDimSave, hud]);

  // Explicit-Consent Microphone Request Flow
  const requestMicWithConsent = async () => {
    if (!dimSave.bodycamSettings.micConsentGranted) {
      setShowMicConsentModal(true);
      return;
    }
    setMicBusy(true);
    const res = await dimensionsAudio.setMicrophoneEnabled(true);
    setMicBusy(false);
    commitDimSave((prev) => ({
      ...prev,
      bodycamSettings: { ...prev.bodycamSettings, micEnabled: res.ok },
    }));
  };

  const confirmMicConsentAndEnable = async () => {
    setShowMicConsentModal(false);
    commitDimSave((prev) => ({
      ...prev,
      bodycamSettings: { ...prev.bodycamSettings, micConsentGranted: true },
    }));
    setMicBusy(true);
    const res = await dimensionsAudio.setMicrophoneEnabled(true);
    setMicBusy(false);
    commitDimSave((prev) => ({
      ...prev,
      bodycamSettings: {
        ...prev.bodycamSettings,
        micConsentGranted: true,
        micEnabled: res.ok,
      },
    }));
  };

  const handleToggleMic = async () => {
    if (dimensionsAudio.isMicEnabled()) {
      await dimensionsAudio.setMicrophoneEnabled(false);
      commitDimSave((prev) => ({
        ...prev,
        bodycamSettings: { ...prev.bodycamSettings, micEnabled: false },
      }));
      return;
    }
    await requestMicWithConsent();
  };

  const updateSettings = (patch: Partial<BackroomsSaveData['bodycamSettings']>) => {
    commitDimSave((prev) => {
      const nextSettings = { ...prev.bodycamSettings, ...patch };
      engineRef.current?.updateBodycamSettings(nextSettings);
      return { ...prev, bodycamSettings: nextSettings };
    });
  };

  const unlockEmote = (id: Exclude<FpsDanceId, 'none'>, price: number) => {
    if (dimSave.unlockedEmotes.includes(id)) return;
    if (cassetteTokens < price) return;
    setCassetteTokens((t) => t - price);
    commitDimSave((prev) => ({
      ...prev,
      unlockedEmotes: [...prev.unlockedEmotes, id],
      equippedEmotes:
        prev.equippedEmotes.length < 8
          ? [...prev.equippedEmotes, id]
          : prev.equippedEmotes,
    }));
  };

  const toggleEquipEmote = (id: Exclude<FpsDanceId, 'none'>) => {
    if (!dimSave.unlockedEmotes.includes(id)) return;
    commitDimSave((prev) => {
      const exists = prev.equippedEmotes.includes(id);
      if (exists) {
        if (prev.equippedEmotes.length <= 1) return prev;
        return { ...prev, equippedEmotes: prev.equippedEmotes.filter((e) => e !== id) };
      }
      const next = [...prev.equippedEmotes, id];
      if (next.length > 8) next.shift();
      return { ...prev, equippedEmotes: next };
    });
  };

  const filteredLevels = useMemo(() => {
    if (levelFilter === 'all') return BACKROOMS_LEVELS;
    return BACKROOMS_LEVELS.filter((l) => l.category === levelFilter);
  }, [levelFilter]);

  // Mobile Touch Joystick Handlers
  const onJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      id: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoystickUi({ x: 0, y: 0, active: true });
  };
  const onJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyOriginRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    const maxR = 38;
    const dx = Math.max(-maxR, Math.min(maxR, e.clientX - joyOriginRef.current.x));
    const dy = Math.max(-maxR, Math.min(maxR, e.clientY - joyOriginRef.current.y));
    setJoystickUi({ x: dx, y: dy, active: true });
    const nx = dx / maxR;
    const ny = dy / maxR;
    engineRef.current?.setTouchMove(nx, ny, Math.hypot(nx, ny) > 0.78);
  };
  const onJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyOriginRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    joyOriginRef.current.id = -1;
    setJoystickUi({ x: 0, y: 0, active: false });
    engineRef.current?.setTouchMove(0, 0, false);
  };

  const playersInRoom = roomSnapshot ? Object.values(roomSnapshot.players) : [];
  const isRoomHost = roomSession ? roomSession.getIsHost() : false;
  const activeSpec = hud ? getLevelSpec(hud.dimensionId) : getLevelSpec(selectedStartLevel);

  // ========================== IN-GAME BODYCAM HUD ==========================
  if (viewMode === 'ingame') {
    const isCritical = (hud?.hp ?? 100) <= 30 || (hud?.hitFlash ?? 0) > 0.12;
    const eqEmotes = dimSave.equippedEmotes.slice(0, 8);

    return (
      <div
        dir="rtl"
        className="relative w-full h-full bg-zinc-950 overflow-hidden select-none text-amber-50 font-sans"
      >
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* Subtle VHS scanline / grain overlay (strictly pointer-events-none) */}
        {dimSave.bodycamSettings.staticDistortion && (
          <div
            className="pointer-events-none absolute inset-0 opacity-20 mix-blend-screen"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 3px)',
            }}
          />
        )}

        {/* Critical / Hit Red Vignette */}
        {isCritical && (
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-150"
            style={{
              boxShadow: `inset 0 0 90px rgba(220, 38, 38, ${Math.min(
                0.78,
                (hud?.hitFlash ?? 0) * 0.8 + ((hud?.hp ?? 100) <= 30 ? 0.35 : 0)
              )})`,
            }}
          />
        )}

        {/* TOP BODYCAM BAR — No backdrop blur, crisp VHS contrast */}
        <div className="pointer-events-none absolute top-2.5 inset-x-3 flex items-start justify-between gap-2 z-20">
          {/* REC + Level Status */}
          <div className="pointer-events-auto flex items-center gap-2 bg-zinc-950/90 border border-amber-500/40 rounded-lg px-2.5 py-1.5 shadow-lg">
            <span className="flex items-center gap-1.5 text-[11px] font-mono font-black text-red-400">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              REC
            </span>
            <span className="text-[11px] font-mono text-zinc-300">{hud?.recTimestamp ?? '00:00:00'}</span>
            <span className="text-zinc-600">|</span>
            <span className="text-xs font-black text-amber-300 font-mono">
              {hud?.levelCode ?? activeSpec.levelCode}
            </span>
            <span className="hidden sm:inline text-xs font-bold text-zinc-200 max-w-[180px] truncate">
              {hud?.dimensionNameAr ?? activeSpec.nameAr}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black border ${
                hud?.alertStateAr === 'مطاردة!'
                  ? 'bg-red-950 border-red-500 text-red-300'
                  : hud?.alertStateAr === 'خطر قريب'
                  ? 'bg-amber-950 border-amber-400 text-amber-300'
                  : 'bg-zinc-900 border-emerald-500/50 text-emerald-300'
              }`}
            >
              {hud?.alertStateAr ?? 'آمن'}
            </span>
            {hud && (
              <span className="hidden md:inline text-[10px] font-mono text-zinc-400">
                {hud.fps} FPS
              </span>
            )}
          </div>

          {/* Center Chaos Event Banner (if active) */}
          {hud?.activeEvent && (
            <div className="pointer-events-none hidden sm:flex items-center gap-2 bg-amber-950/95 border border-amber-400 rounded-lg px-3 py-1.5 shadow-lg">
              <Zap className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="text-xs font-black text-amber-100">{hud.activeEvent.titleAr}</span>
              <span className="text-[11px] font-mono text-amber-300">
                {Math.ceil(hud.activeEvent.remainingSec)}s
              </span>
            </div>
          )}

          {/* Top Action Buttons */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud && hud.teamCount > 1 && (
              <div className="hidden sm:flex items-center gap-1.5 bg-zinc-950/90 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold">
                <Users className="w-3.5 h-3.5 text-amber-300" />
                <span>أحياء {hud.aliveCount}</span>
                {hud.ghostCount > 0 && (
                  <span className="text-sky-300 flex items-center gap-0.5">
                    · <Ghost className="w-3 h-3" /> {hud.ghostCount}
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowLevelInfoModal((p) => !p)}
              title="دليل المستوى [L]"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-700 text-xs font-bold cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden md:inline">المستوى [L]</span>
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleSecurityCam()}
              title="كاميرات المراقبة [Q]"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                hud?.securityCamOpen
                  ? 'bg-red-900 border-red-400 text-white'
                  : 'bg-zinc-950/90 hover:bg-zinc-900 border-zinc-700 text-zinc-200'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden md:inline">كاميرات [Q]</span>
            </button>

            <button
              type="button"
              onClick={() => setShowEmoteWheel((p) => !p)}
              title="الإيموتات والرقصات [B]"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                showEmoteWheel
                  ? 'bg-amber-500 text-zinc-950 border-amber-300'
                  : 'bg-zinc-950/90 hover:bg-zinc-900 border-zinc-700 text-zinc-200'
              }`}
            >
              <Smile className="w-3.5 h-3.5" />
              <span className="hidden md:inline">إيموت [B]</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMorphModal((p) => !p)}
              title="تغيير التشوّه الكوميدي [M]"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-700 text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
              <span className="hidden lg:inline">{hud?.activeMorphNameAr ?? 'تشوّه'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowVoiceDrawer((p) => !p)}
              title="الصوت والمايك"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                hud?.micEnabled
                  ? 'bg-emerald-950 border-emerald-400 text-emerald-200'
                  : 'bg-zinc-950/90 hover:bg-zinc-900 border-zinc-700 text-zinc-200'
              }`}
            >
              {hud?.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowPauseModal(true);
                engineRef.current?.setPaused(true);
                document.exitPointerLock?.();
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-900 border border-amber-500/40 text-xs font-bold text-amber-200 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* GHOST MODE PRANK BAR (When eliminated -> Ghost Mode!) */}
        {hud?.isGhost && (
          <div className="pointer-events-auto absolute top-14 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 bg-zinc-950/95 border border-rose-500/70 rounded-xl px-3.5 py-2 shadow-xl max-w-[94vw]">
            <div className="flex items-center gap-1.5 text-xs font-black text-rose-300">
              <Ghost className="w-4 h-4" />
              <span>
                {hud.playMode === 'solo'
                  ? `قتلك الكيان! (${hud.ghostFormNameAr})`
                  : `وضع الشبح: ${hud.ghostFormNameAr}`}
              </span>
            </div>
            {(
              [
                { id: 'mimic_entity', key: '1', label: 'تقليد صوت وحش' },
                { id: 'fake_footsteps', key: '2', label: 'خطوات وهمية' },
                { id: 'boo_scare', key: '3', label: 'BOO! مفاجئة' },
                { id: 'flicker_lights', key: '4', label: 'رعشة الأنوار' },
              ] as const
            ).map((pr) => {
              const cd = Math.ceil(hud.ghostCooldowns[pr.id] ?? 0);
              return (
                <button
                  key={pr.id}
                  type="button"
                  disabled={cd > 0}
                  onClick={() => engineRef.current?.triggerGhostPrank(pr.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    cd > 0
                      ? 'bg-zinc-900 border-zinc-700 text-zinc-500 cursor-not-allowed'
                      : 'bg-sky-950 hover:bg-sky-900 border-sky-400/60 text-sky-100'
                  }`}
                >
                  [{pr.key}] {pr.label} {cd > 0 ? `(${cd}s)` : ''}
                </button>
              );
            })}
            {hud.playMode === 'solo' ? (
              <button
                type="button"
                onClick={() => engineRef.current?.reviveFromGhost('إعادة المحاولة')}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
              >
                [R] إعادة المحاولة
              </button>
            ) : (
              <span className="text-[11px] text-amber-200 font-bold">
                تعود للحياة عند ملامسة زميل [E] أو دخول المستوى التالي / Manila Room
              </span>
            )}
          </div>
        )}

        {/* CENTER RETICLE + PROMPTS + TOASTS */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center z-10">
          {!hud?.securityCamOpen && (
            <div className="w-2 h-2 rounded-full bg-amber-200/80 border border-black/60 shadow" />
          )}

          {hud?.nearbyPromptAr && (
            <button
              type="button"
              onClick={() => engineRef.current?.interactNearby()}
              className="pointer-events-auto mt-6 px-3.5 py-1.5 rounded-lg bg-zinc-950/95 border border-amber-400 text-amber-200 text-xs font-black shadow-lg cursor-pointer"
            >
              {hud.nearbyPromptAr}
            </button>
          )}
        </div>

        {/* Comedy / Subtitles Strip */}
        <div className="pointer-events-none fixed bottom-24 inset-x-4 flex flex-col items-center gap-1.5 z-20">
          {hud?.activeHumorToast && (
            <div className="bg-zinc-950/95 border border-yellow-400/70 rounded-lg px-3.5 py-1.5 text-xs font-black text-yellow-200 shadow-lg text-center max-w-xl">
              {hud.activeHumorToast}
            </div>
          )}
          {hud?.subtitleText && (
            <div className="bg-black/85 border border-zinc-700 rounded-md px-3 py-1 text-xs font-bold text-zinc-100 text-center max-w-lg">
              {hud.subtitleText}
            </div>
          )}
        </div>

        {/* SECURITY CAMERA OVERLAY */}
        {hud?.securityCamOpen && (
          <div className="pointer-events-auto absolute inset-x-6 top-16 bottom-24 z-20 border-2 border-red-500/60 rounded-xl pointer-events-none flex flex-col justify-between p-3">
            <div className="flex items-center justify-between">
              <div className="bg-zinc-950/90 border border-red-500/50 rounded-lg px-3 py-1 text-xs font-mono text-red-300 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>CCTV LIVE · {hud.securityCams[hud.selectedCamIndex]?.labelAr}</span>
                {hud.securityCams[hud.selectedCamIndex]?.monsterNear && (
                  <span className="text-amber-300 font-sans font-black">
                    ⚠ حركة: {hud.securityCams[hud.selectedCamIndex]?.nearbyMonsterNameAr}
                  </span>
                )}
              </div>
              <div className="pointer-events-auto flex items-center gap-1">
                {hud.securityCams.map((cam, idx) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => engineRef.current?.selectSecurityCam(idx)}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold border cursor-pointer ${
                      idx === hud.selectedCamIndex
                        ? 'bg-red-600 border-red-300 text-white'
                        : 'bg-zinc-950/90 border-zinc-700 text-zinc-300'
                    }`}
                  >
                    CAM {idx + 1}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSecurityCam()}
                  className="px-2.5 py-1 rounded bg-zinc-950 border border-zinc-600 text-xs font-bold text-white cursor-pointer"
                >
                  إغلاق [Q]
                </button>
              </div>
            </div>
          </div>
        )}

        {/* EMOTE 8-SLOT POPOVER ([B]) */}
        {showEmoteWheel && (
          <div className="pointer-events-auto absolute top-14 left-4 z-30 w-72 bg-zinc-950/95 border border-amber-400/60 rounded-xl p-3 shadow-2xl space-y-2">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
              <span className="text-xs font-black text-amber-300">الإيموتات المجهزة (8)</span>
              <button
                type="button"
                onClick={() => setShowEmoteWheel(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
              {eqEmotes.map((emId) => {
                const em = EMOTE_CATALOG.find((x) => x.id === emId);
                if (!em) return null;
                const active = hud?.activeEmote === emId;
                return (
                  <button
                    key={emId}
                    type="button"
                    onClick={() => {
                      engineRef.current?.triggerEmote(emId);
                      setShowEmoteWheel(false);
                    }}
                    className={`p-2 rounded-lg border text-right text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-zinc-950 border-amber-200'
                        : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-100'
                    }`}
                  >
                    <div className="truncate font-black">{em.nameAr}</div>
                    <div className="text-[9px] opacity-75">{em.categoryAr}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MORPH TESTER / SWITCHER POPOVER ([M]) */}
        {showMorphModal && (
          <div className="pointer-events-auto absolute top-14 left-4 z-30 w-72 bg-zinc-950/95 border border-yellow-400/60 rounded-xl p-3 shadow-2xl space-y-2">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
              <span className="text-xs font-black text-yellow-300">تشوّهات الجسم الكوميدية (10)</span>
              <button
                type="button"
                onClick={() => setShowMorphModal(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto">
              {ALL_MORPHS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    engineRef.current?.setBodyMorph(m.id);
                    setShowMorphModal(false);
                  }}
                  className={`p-2 rounded-lg border text-right text-[11px] font-bold cursor-pointer ${
                    hud?.activeMorph === m.id
                      ? 'bg-yellow-400 text-zinc-950 border-yellow-200'
                      : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-100'
                  }`}
                >
                  <div className="truncate font-black">{m.nameAr}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* LEVEL INFO MODAL ([L]) — Zero Quests, pure Lore / Entrances / Exits / Hazards */}
        {showLevelInfoModal && (
          <div className="pointer-events-auto fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-zinc-950 border border-amber-400/60 rounded-2xl p-4 w-full max-w-lg space-y-3 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                <div>
                  <div className="text-[11px] font-mono text-amber-400">
                    {activeSpec.levelCode} · {activeSpec.canonOrigin} · {activeSpec.categoryAr}
                  </div>
                  <h3 className="text-base font-black text-white">{activeSpec.nameAr}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLevelInfoModal(false)}
                  className="p-1.5 rounded-lg bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{activeSpec.loreNoteAr}</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-1">
                  <div className="font-black text-amber-300">المخارج الحقيقية من هنا</div>
                  {activeSpec.exits.map((ex) => (
                    <div key={ex.targetLevel} className="text-[11px] text-zinc-200">
                      • {ex.labelAr} ({getLevelSpec(ex.targetLevel).levelCode})
                    </div>
                  ))}
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-1">
                  <div className="font-black text-rose-300">الكيانات والأخطار</div>
                  {activeSpec.hazardsAr.map((hz) => (
                    <div key={hz} className="text-[11px] text-zinc-300">
                      • {hz}
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-2.5 text-xs text-amber-100">
                <span className="font-black text-amber-300">لمسة شعشبون: </span>
                {activeSpec.shaashboonTwistAr}
              </div>
            </div>
          </div>
        )}

        {/* VOICE PEERS DRAWER */}
        {showVoiceDrawer && (
          <div className="pointer-events-auto absolute top-14 left-4 z-30 w-72 bg-zinc-950/95 border border-emerald-400/50 rounded-xl p-3 shadow-2xl space-y-2.5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
              <span className="text-xs font-black text-emerald-300">الدردشة الصوتية المكانية</span>
              <button
                type="button"
                onClick={() => setShowVoiceDrawer(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              disabled={micBusy}
              onClick={handleToggleMic}
              className={`w-full py-2 rounded-lg text-xs font-black border cursor-pointer ${
                hud?.micEnabled
                  ? 'bg-emerald-600 border-emerald-300 text-white'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200'
              }`}
            >
              {micBusy
                ? 'جاري تجهيز المايك…'
                : hud?.micEnabled
                ? 'المايك شغّال — اضغط لكتمه'
                : 'تفعيل الميكروفون (بموافقتك)'}
            </button>
            {hud?.micPermissionError && (
              <p className="text-[11px] text-rose-300">{hud.micPermissionError}</p>
            )}
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {voicePeers.length === 0 ? (
                <div className="text-[11px] text-zinc-400 text-center py-2">
                  لا يوجد أعضاء متصلون صوتياً حالياً.
                </div>
              ) : (
                voicePeers.map((vp) => (
                  <div
                    key={vp.uid}
                    className="bg-zinc-900 border border-zinc-800 rounded-lg p-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-bold">{vp.username}</span>
                    <button
                      type="button"
                      onClick={() => {
                        dimensionsAudio.setPeerMuted(vp.uid, !vp.muted);
                        setVoicePeers(dimensionsAudio.getPeerStatuses());
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        vp.muted ? 'bg-rose-900 text-rose-200' : 'bg-zinc-800 text-emerald-300'
                      }`}
                    >
                      {vp.muted ? 'مكتوم' : 'نشط'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* BOTTOM HUD: VITALS + 8-SLOT INVENTORY + MOBILE CONTROLS */}
        <div className="pointer-events-none absolute bottom-2.5 inset-x-3 flex items-end justify-between gap-2 z-20">
          {/* Vitals */}
          <div className="pointer-events-auto bg-zinc-950/90 border border-zinc-800 rounded-xl p-2 flex flex-col gap-1.5 min-w-[168px]">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-rose-300">الصحة {hud?.hp ?? 100}%</span>
              <span className="text-sky-300">الاتزان {hud?.sanity ?? 100}%</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, hud?.hp ?? 100))}%` }}
                />
              </div>
              <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, hud?.sanity ?? 100))}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
              <span>لياقة {hud?.stamina ?? 100}%</span>
              <span className="flex items-center gap-1 text-amber-300">
                <Flashlight className="w-3 h-3" /> {hud?.battery ?? 100}%
              </span>
            </div>
          </div>

          {/* 8-Slot Inventory (hidden when empty for clean Backrooms HUD) */}
          {(hud?.inventory?.length ?? 0) > 0 && (
            <div className="pointer-events-auto flex items-center gap-1 bg-zinc-950/90 border border-zinc-800 rounded-xl p-1.5 overflow-x-auto max-w-[52vw]">
              {Array.from({ length: 8 }).map((_, idx) => {
                const slot = hud?.inventory[idx];
                const def = slot ? BACKROOMS_ITEMS[slot.id] : null;
                const selected = (hud?.selectedSlot ?? 0) === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => engineRef.current?.selectInventorySlot(idx)}
                    className={`w-11 h-11 rounded-lg border flex flex-col items-center justify-center p-1 relative shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <span className="absolute top-0.5 right-1 text-[8px] font-mono opacity-60">
                      {idx + 1}
                    </span>
                    {def ? (
                      <>
                        <span className="text-[9px] font-black text-center leading-tight line-clamp-2">
                          {def.shortAr}
                        </span>
                        <span className="text-[8px] font-mono text-amber-300">x{slot?.count}</span>
                      </>
                    ) : (
                      <span className="text-[9px] opacity-30">—</span>
                    )}
                  </button>
                );
              })}
              <div className="flex flex-col gap-1 pr-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.useSelectedItem()}
                  className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[10px] font-black cursor-pointer"
                >
                  استخدام [G]
                </button>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.dropSelectedItem()}
                    className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[9px] font-bold cursor-pointer"
                  >
                    إسقاط [X]
                  </button>
                  {hud && hud.playMode !== 'solo' && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.shareSelectedItem()}
                      className="px-1.5 py-0.5 rounded bg-sky-900 hover:bg-sky-800 text-sky-200 text-[9px] font-bold cursor-pointer"
                    >
                      مشاركة
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Action Quick Buttons / Touch Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {isCoarsePointer && (
              <div
                onPointerDown={onJoyPointerDown}
                onPointerMove={onJoyPointerMove}
                onPointerUp={onJoyPointerUp}
                onPointerCancel={onJoyPointerUp}
                className="w-20 h-20 rounded-full bg-zinc-900/80 border border-amber-400/50 relative flex items-center justify-center touch-none"
              >
                <div
                  className="w-8 h-8 rounded-full bg-amber-400/85"
                  style={{
                    transform: `translate(${joystickUi.x}px, ${joystickUi.y}px)`,
                  }}
                />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleFlashlight()}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    hud?.flashlightOn
                      ? 'bg-amber-400 text-zinc-950 border-amber-200'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                  }`}
                >
                  كشاف [F]
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleCrouch()}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    hud?.isCrouching
                      ? 'bg-sky-500 text-zinc-950 border-sky-300'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                  }`}
                >
                  انحناء [C]
                </button>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.jump()}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] font-bold text-zinc-200 cursor-pointer"
              >
                قفز [Space]
              </button>
            </div>
          </div>
        </div>

        {/* PAUSE / SETTINGS / LEVEL TELEPORT MODAL */}
        {showPauseModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-zinc-950 border border-amber-400/60 rounded-2xl p-4 w-full max-w-xl max-h-[88vh] overflow-y-auto space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                <div>
                  <div className="text-[11px] font-mono text-amber-400">BACKROOMS PAUSE MENU</div>
                  <h3 className="text-base font-black text-white">إيقاف وإعدادات الباكرومز</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPauseModal(false);
                    engineRef.current?.setPaused(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 text-zinc-950 text-xs font-black cursor-pointer"
                >
                  متابعة اللعب
                </button>
              </div>

              {/* Live Graphics, Mouse Sensitivity & FOV */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>حساسية الماوس</span>
                    <span className="font-mono text-amber-300">
                      {dimSave.bodycamSettings.mouseSensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.4}
                    step={0.05}
                    value={dimSave.bodycamSettings.mouseSensitivity}
                    onChange={(e) => updateSettings({ mouseSensitivity: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </label>

                <label className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>زاوية الرؤية (FOV)</span>
                    <span className="font-mono text-amber-300">{dimSave.bodycamSettings.fov}°</span>
                  </div>
                  <input
                    type="range"
                    min={65}
                    max={105}
                    step={1}
                    value={dimSave.bodycamSettings.fov}
                    onChange={(e) => updateSettings({ fov: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </label>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between">
                  <span className="font-bold">جودة الرسومات</span>
                  <div className="flex gap-1">
                    {(['low', 'medium', 'high'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => updateSettings({ graphicsQuality: q })}
                        className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          dimSave.bodycamSettings.graphicsQuality === q
                            ? 'bg-amber-400 text-zinc-950'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {q === 'low' ? 'منخفضة' : q === 'medium' ? 'متوسطة' : 'عالية'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between">
                  <span className="font-bold">الانتقال السريع لمستوى</span>
                  <select
                    value={hud?.dimensionId ?? 'level_0'}
                    onChange={(e) => {
                      const nextId = e.target.value as BackroomsLevelId;
                      engineRef.current?.loadDimension(nextId, false);
                      setShowPauseModal(false);
                      engineRef.current?.setPaused(false);
                    }}
                    className="bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-[11px] text-amber-200 max-w-[160px]"
                  >
                    {BACKROOMS_LEVELS.map((lv) => (
                      <option key={lv.id} value={lv.id}>
                        {lv.levelCode} — {lv.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowDebugDrawer((p) => !p)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <Bug className="w-3.5 h-3.5" />
                  <span>سجل التشخيص ({hud?.debugLogs.length ?? 0})</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveAndExitIngame}
                    className="px-3.5 py-2 rounded-lg bg-rose-900 hover:bg-rose-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>العودة لقائمة الباكرومز</span>
                  </button>
                </div>
              </div>

              {showDebugDrawer && hud && (
                <div className="bg-black border border-zinc-800 rounded-xl p-2.5 max-h-36 overflow-y-auto font-mono text-[10px] space-y-1">
                  {hud.debugLogs.map((d, i) => (
                    <div key={i} className="text-zinc-300">
                      <span className="text-amber-400">[{d.ts}]</span> ({d.cat}) {d.msg}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Explicit Mic Consent Modal */}
        {showMicConsentModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-zinc-950 border border-emerald-400/60 rounded-2xl p-5 w-full max-w-sm space-y-3 shadow-2xl">
              <div className="flex items-center gap-2 text-emerald-300 font-black text-sm">
                <Mic className="w-5 h-5" />
                <span>طلب إذن الميكروفون للدردشة الصوتية</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                عند الموافقة، سيتم تفعيل الميكروفون للدردشة الصوتية المكانية مع فريقك، كما قد تسمع
                الكيانات الحساسة للصوت (مثل Wretch و Howler) صوتك داخل الباكرومز.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMicConsentModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={confirmMicConsentAndEnable}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                >
                  موافق وتفعيل المايك
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ========================== BACKROOMS TERMINAL HUB UI ==========================
  const activeStartSpec = getLevelSpec(selectedStartLevel);

  return (
    <div
      dir="rtl"
      className="w-full h-full bg-zinc-950 text-amber-50 flex flex-col overflow-hidden select-none"
    >
      {/* Top Bar */}
      <header className="shrink-0 border-b border-amber-500/30 bg-zinc-950 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/50 flex items-center justify-center shrink-0">
            <Video className="w-5 h-5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                M.E.G. ARCHIVE v3.0
              </span>
              <span className="hidden sm:inline text-[11px] font-mono text-zinc-400">
                BACKROOMS: SHAASHBOON EDITION
              </span>
            </div>
            <h1 className="text-sm sm:text-base font-black text-white truncate">
              الباكرومز: نسخة شعشبون — Bodycam رعب وكوميديا 3D
            </h1>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'play', label: 'ابدأ اللعب', icon: Play },
              { id: 'coop', label: 'الجماعي (2–12)', icon: Users },
              { id: 'levels', label: 'المستويات (24)', icon: Layers },
              { id: 'entities', label: 'الكيانات (10)', icon: Skull },
              { id: 'locker', label: 'السكنات والإيموت', icon: Smile },
              { id: 'settings', label: 'الكاميرا والصوت', icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = hubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setHubTab(t.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-black whitespace-nowrap border transition cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-zinc-950 border-amber-200'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Status & Exit */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1 text-xs font-bold text-amber-300">
            <Radio className="w-3.5 h-3.5" />
            <span>{cassetteTokens} كاسيت</span>
          </div>
          {!isSignedIn ? (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-amber-200 cursor-pointer"
            >
              تسجيل الدخول
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSaveCloudNow}
              title="حفظ سحابي"
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-emerald-300 flex items-center gap-1 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{username}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitToHub}
            className="px-2.5 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-500/50 text-xs font-black text-rose-200 flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </header>

      {cloudNotice && (
        <div className="shrink-0 bg-emerald-950/90 border-b border-emerald-500/40 px-4 py-1.5 text-xs font-bold text-emerald-200 flex items-center justify-between">
          <span>{cloudNotice}</span>
          <button
            type="button"
            onClick={() => setCloudNotice(null)}
            className="text-emerald-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area (Landscape friendly, scroll inside pane) */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4">
        {/* TAB 1: SOLO PLAY & LAUNCH */}
        {hubTab === 'play' && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
            {/* Hero Launch Card */}
            <div className="lg:col-span-7 bg-zinc-900/90 border border-amber-500/35 rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-amber-400">
                    {activeStartSpec.levelCode} · {activeStartSpec.canonOrigin}
                  </span>
                  <span className="text-[11px] font-bold text-zinc-400">
                    المكتشفة: {dimSave.discoveredDimensions.length}/24 مستوى
                  </span>
                </div>

                <h2 className="text-2xl font-black text-white">{activeStartSpec.nameAr}</h2>
                <p className="text-sm text-zinc-300 leading-relaxed">{activeStartSpec.subtitleAr}</p>

                <div className="bg-amber-950/40 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-100">
                  <div className="font-black text-amber-300 mb-1">قاعدة الباكرومز الحرّة:</div>
                  لا توجد مهمات أو قوائم أهداف — استكشف بحرية، راقب الكاميرات [Q]، واكتشف المداخل
                  والمخارج الحقيقية بين الـ24 مستوى وسط أحداث شعشبون الكوميدية.
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
                    <div className="text-zinc-400 text-[10px]">السكن المختار</div>
                    <div className="font-black text-white truncate">
                      {getCharacterById(dimSave.selectedSkinId).nameAr}
                    </div>
                  </div>
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
                    <div className="text-zinc-400 text-[10px]">التشوّه المبدئي</div>
                    <div className="font-black text-yellow-300 truncate">
                      {getMorphSpec(dimSave.preferredStartMorph).nameAr}
                    </div>
                  </div>
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
                    <div className="text-zinc-400 text-[10px]">منظور الكاميرا</div>
                    <div className="font-black text-emerald-300">Bodycam 0% جسم ذاتي</div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => launchBackroomsSession(selectedStartLevel, 'solo')}
                  className="flex-1 min-w-[200px] py-3 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.98] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>دخول الباكرومز الآن ({activeStartSpec.levelCode})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab('coop')}
                  className="py-3 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-amber-300" />
                  <span>إنشاء غرفة 2–12 لاعباً</span>
                </button>
              </div>
            </div>

            {/* Quick Start Level Picker & Chaos Morph Toggle */}
            <div className="lg:col-span-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-amber-300">اختر نقطة الدخول (24 مستوى)</h3>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dimSave.allowChaosMorphs}
                    onChange={(e) =>
                      commitDimSave((p) => ({ ...p, allowChaosMorphs: e.target.checked }))
                    }
                    className="accent-amber-400"
                  />
                  <span>تفعيل موجات التشوّه</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-[290px] overflow-y-auto pr-1">
                {BACKROOMS_LEVELS.map((lv) => {
                  const sel = selectedStartLevel === lv.id;
                  const discovered = dimSave.discoveredDimensions.includes(lv.id);
                  return (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => setSelectedStartLevel(lv.id)}
                      className={`p-2.5 rounded-xl border text-right transition cursor-pointer ${
                        sel
                          ? 'bg-amber-400/20 border-amber-400 text-white'
                          : 'bg-zinc-950 hover:bg-zinc-800/80 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-amber-300 font-black">{lv.levelCode}</span>
                        {discovered && <span className="text-emerald-400">مكتشف</span>}
                      </div>
                      <div className="text-xs font-black truncate mt-0.5">{lv.nameAr}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{lv.categoryAr}</div>
                    </button>
                  );
                })}
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-[11px] text-zinc-300 flex items-center justify-between">
                <span>التحكم: WASD + Shift ركض + Space قفز + E تفاعل + F كشاف + Q كاميرات + B إيموت</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MULTIPLAYER CO-OP (>4 PLAYERS: 2–12 PLAYERS) */}
        {hubTab === 'coop' && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Room Config / Active Lobby */}
            <div className="lg:col-span-7 bg-zinc-900/90 border border-amber-500/35 rounded-2xl p-4 space-y-4">
              {!roomSession ? (
                <>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-black text-white">
                      غرفة جماعية موسعة (2 إلى 12 لاعباً)
                    </h2>
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40">
                      سعة: {maxPlayers} لاعبين
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-zinc-300">اسم الغرفة</span>
                      <input
                        type="text"
                        value={roomTitleInput}
                        onChange={(e) => setRoomTitleInput(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-zinc-300">كود الغرفة</span>
                      <input
                        type="text"
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 font-mono text-amber-300 uppercase"
                      />
                    </label>
                  </div>

                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>عدد اللاعبين الأقصى (يدعم أكثر من 4 لاعبين!)</span>
                      <span className="font-mono text-amber-300">{maxPlayers} / 12</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={12}
                      step={1}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[2, 4, 6, 8, 10, 12].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setMaxPlayers(n)}
                          className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                            maxPlayers === n
                              ? 'bg-amber-400 text-zinc-950 border-amber-200'
                              : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                          }`}
                        >
                          {n} لاعبين
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between">
                      <span className="font-bold">فوضى الكوميديا والتشوّهات</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRoomChaosLevel((c) => (c === 'high_comedy' ? 'normal' : 'high_comedy'))
                        }
                        className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-black cursor-pointer"
                      >
                        {roomChaosLevel === 'high_comedy' ? 'فوضى عالية جداً!' : 'متوازن'}
                      </button>
                    </div>
                    <label className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between cursor-pointer">
                      <span className="font-bold">غرفة خاصة بكود فقط</span>
                      <input
                        type="checkbox"
                        checked={isPrivateRoom}
                        onChange={(e) => setIsPrivateRoom(e.target.checked)}
                        className="accent-amber-400"
                      />
                    </label>
                  </div>

                  {coopError && (
                    <div className="bg-rose-950 border border-rose-500/50 rounded-xl p-2.5 text-xs text-rose-200">
                      {coopError}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => connectCoopRoom(roomCodeInput)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wifi className="w-4 h-4" />
                      <span>إنشاء / دخول الغرفة ({roomCodeInput})</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                    <div>
                      <div className="text-[11px] font-mono text-emerald-400">
                        CONNECTED · {playersInRoom.length}/{roomSnapshot?.meta?.maxPlayers ?? maxPlayers} لاعباً
                      </div>
                      <h3 className="text-lg font-black text-white">
                        غرفة: {roomSnapshot?.roomCode} — {roomSnapshot?.meta?.roomTitle}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(roomSnapshot?.roomCode || '');
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1800);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedCode ? 'تم النسخ!' : 'نسخ الكود'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={leaveCoopRoom}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-900 text-xs font-bold text-white cursor-pointer"
                      >
                        مغادرة
                      </button>
                    </div>
                  </div>

                  {/* Players Grid (Supports 2–12 Players with Skins + Morphs) */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto">
                    {playersInRoom.map((p) => {
                      const ch = getCharacterById(p.characterId);
                      return (
                        <div
                          key={p.uid}
                          className="bg-zinc-950 border border-zinc-800 rounded-xl p-2 flex items-center gap-2"
                        >
                          <CharacterAvatar character={ch} size={34} />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate">
                              {p.username}
                            </div>
                            <div className="text-[10px] text-amber-300 truncate">
                              {p.uid === roomSnapshot?.meta?.hostUid ? 'المضيف' : 'عضو فريق'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                    {isRoomHost ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const baseMeta: BackroomsCoopRoomMeta = roomSnapshot?.meta ?? {
                            hostUid: uid,
                            hostName: username,
                            roomTitle: roomTitleInput.trim() || `غرفة ${username}`,
                            maxPlayers: Math.max(2, Math.min(12, maxPlayers)),
                            isPrivate: isPrivateRoom,
                            dimensionId: selectedStartLevel,
                            started: true,
                            allowLateRejoin: true,
                            chaosLevel: roomChaosLevel,
                            savedAtMs: Date.now(),
                          };
                          await roomSession.updateRoomMeta(
                            {
                              ...baseMeta,
                              started: true,
                              dimensionId: selectedStartLevel,
                              savedAtMs: Date.now(),
                            },
                            'playing'
                          );
                          launchBackroomsSession(selectedStartLevel, 'multiplayer', roomSnapshot?.meta);
                        }}
                        className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-sm cursor-pointer"
                      >
                        بدء المغامرة الجماعية ({getLevelSpec(selectedStartLevel).levelCode})
                      </button>
                    ) : (
                      <div className="w-full text-center text-xs font-bold text-amber-200 py-2 bg-zinc-950 rounded-xl border border-zinc-800">
                        في انتظار المضيف لبدء الدخول إلى الباكرومز…
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Public Rooms, Invites & Friends */}
            <div className="lg:col-span-5 space-y-4">
              {incomingInvites.length > 0 && (
                <div className="bg-amber-950/50 border border-amber-400/50 rounded-2xl p-3 space-y-2">
                  <div className="text-xs font-black text-amber-300">دعوات واردة</div>
                  {incomingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="bg-zinc-950 border border-zinc-800 rounded-xl p-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span>
                        دعوة من <strong className="text-amber-300">{inv.fromUsername}</strong> ({inv.roomCode})
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => connectCoopRoom(inv.roomCode)}
                          className="px-2 py-1 rounded bg-amber-400 text-zinc-950 font-black cursor-pointer"
                        >
                          انضمام
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissUnifiedRoomInvite(uid, inv.id)}
                          className="px-2 py-1 rounded bg-zinc-800 text-zinc-300 cursor-pointer"
                        >
                          رفض
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white">الغرف المفتوحة حالياً</h3>
                  <button
                    type="button"
                    onClick={refreshPublicRooms}
                    className="text-xs font-bold text-amber-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> تحديث
                  </button>
                </div>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {publicRooms.length === 0 ? (
                    <div className="text-xs text-zinc-400 text-center py-4">
                      لا توجد غرف عامة مفتوحة الآن — أنشئ غرفتك من اليمين!
                    </div>
                  ) : (
                    publicRooms.map((r) => (
                      <div
                        key={r.roomCode}
                        className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-black text-white">
                            {r.meta?.roomTitle || r.roomCode}
                          </div>
                          <div className="text-[10px] text-zinc-400 font-mono">
                            {Object.keys(r.players).length}/{r.meta?.maxPlayers ?? 8} ·{' '}
                            {getLevelSpec(r.meta?.dimensionId ?? 'level_0').levelCode}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => connectCoopRoom(r.roomCode)}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 text-zinc-950 font-black cursor-pointer"
                        >
                          دخول
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {friends.length > 0 && roomSession && (
                <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2">
                  <h3 className="text-xs font-black text-amber-300">دعوة الأصدقاء للغرفة</h3>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {friends.map((fr) => (
                      <div
                        key={fr.uid}
                        className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-bold">{fr.username}</span>
                        <button
                          type="button"
                          onClick={() =>
                            sendUnifiedRoomInvite({
                              toUid: fr.uid,
                              fromUid: uid,
                              fromUsername: username,
                              game: 'dimensions_3d',
                              roomCode: roomSession.roomCode,
                            })
                          }
                          className="px-2 py-0.5 rounded bg-sky-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" /> دعوة
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: 24-LEVEL BACKROOMS DATABASE */}
        {hubTab === 'levels' && (
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: 'الكل (24)' },
                    { id: 'numbered', label: 'مرقمة' },
                    { id: 'negative', label: 'سالبة' },
                    { id: 'sublevel', label: 'فرعية' },
                    { id: 'level_fun', label: 'Level Fun' },
                    { id: 'rare', label: 'نادرة (!)' },
                    { id: 'secret', label: 'سرية (The End)' },
                    { id: 'community', label: 'المجتمع' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setLevelFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      levelFilter === cat.id
                        ? 'bg-amber-400 text-zinc-950 border-amber-200'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono text-zinc-400">
                قاعدة بيانات قابلة للتوسع (24 مستوى)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredLevels.map((lv) => {
                const discovered = dimSave.discoveredDimensions.includes(lv.id);
                return (
                  <div
                    key={lv.id}
                    className="bg-zinc-900/90 border border-zinc-800 hover:border-amber-400/50 rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono text-xs font-black">
                          {lv.levelCode}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">{lv.canonOrigin}</span>
                      </div>
                      <h3 className="text-sm font-black text-white">{lv.nameAr}</h3>
                      <p className="text-xs text-zinc-300 leading-relaxed">{lv.subtitleAr}</p>
                      <div className="text-[11px] font-bold text-amber-200/90">
                        {lv.survivalClassAr}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        <strong className="text-zinc-200">المخارج:</strong>{' '}
                        {lv.exits.map((e) => getLevelSpec(e.targetLevel).levelCode).join(' · ')}
                      </div>
                      <div className="text-[11px] text-yellow-200/90 bg-zinc-950 border border-zinc-800 rounded-lg p-2">
                        <strong className="text-yellow-300">شعشبون: </strong>
                        {lv.shaashboonTwistAr}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                      <span
                        className={`text-[11px] font-bold ${
                          discovered ? 'text-emerald-400' : 'text-zinc-500'
                        }`}
                      >
                        {discovered ? '✓ مستكشف' : 'غير مستكشف بعد'}
                      </span>
                      <button
                        type="button"
                        onClick={() => launchBackroomsSession(lv.id, 'solo')}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black cursor-pointer"
                      >
                        استكشف الآن
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: 10 BACKROOMS ENTITIES CODEX */}
        {hubTab === 'entities' && (
          <div className="max-w-6xl mx-auto space-y-3">
            <div className="bg-zinc-900/90 border border-amber-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-zinc-200">
                <strong className="text-amber-300">تنوع الذكاء الاصطناعي والكيانات:</strong> لكل كيان
                سلوك أصلي مختلف (خوف من الكشاف، تباطؤ عند التحديق، تقليد وفخ، أو حساسية للميكروفون).
              </div>
              <span className="font-mono text-[11px] text-zinc-400">
                مجسمات ثلاثية الأبعاد مفصلية + منفذ FBXLoader (/assets/models/*.fbx)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {MONSTER_CODEX_LIST.map((m) => {
                const seen = dimSave.encounteredMonsters.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white">{m.nameAr}</span>
                          <span className="text-[11px] font-mono text-zinc-400">
                            ({m.originNameEn})
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-rose-300 mt-0.5">
                          {m.dangerTierAr} · {getEntityArchetypeLabelAr(m.id)}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                          seen
                            ? 'bg-emerald-950 border-emerald-500/50 text-emerald-300'
                            : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {seen ? 'تمت مواجهته' : 'قيد الرصد'}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-300 leading-relaxed">{m.behaviorSummaryAr}</p>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 text-emerald-200">
                        <strong className="text-emerald-400">نقطة الضعف:</strong> {m.weaknessAr}
                      </div>
                      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 text-amber-200">
                        <strong className="text-amber-300">طابع الكوميديا:</strong> {m.comedyTraitAr}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: SKINS, 10 BODY MORPHS & 20 EMOTES LOCKER */}
        {hubTab === 'locker' && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Minecraft Skins + Body Morphs */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white">سكنات ماين كرافت / فوكسل</h3>
                  <span className="text-[10px] text-zinc-400">تظهر لأصدقائك فقط (Bodycam 0%)</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                  {CHARACTERS.map((ch) => {
                    const owned =
                      unlockedCharacters.includes(ch.id) ||
                      ch.id === 'shaashboon' ||
                      ch.id === 'hazmat_yellow' ||
                      ch.price === 0;
                    const active = dimSave.selectedSkinId === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={!owned}
                        onClick={() => commitDimSave((p) => ({ ...p, selectedSkinId: ch.id }))}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                          active
                            ? 'bg-amber-400/20 border-amber-400'
                            : owned
                            ? 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800'
                            : 'bg-zinc-950/50 border-zinc-900 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <CharacterAvatar character={ch} size={34} />
                        <span className="text-[10px] font-bold truncate w-full text-center">
                          {ch.nameAr}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-black text-yellow-300">
                  التشوّهات الجسدية المضحكة (10)
                </h3>
                <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                  {ALL_MORPHS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => commitDimSave((p) => ({ ...p, preferredStartMorph: m.id }))}
                      className={`p-2 rounded-xl border text-right cursor-pointer ${
                        dimSave.preferredStartMorph === m.id
                          ? 'bg-yellow-400 text-zinc-950 border-yellow-200'
                          : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-200'
                      }`}
                    >
                      <div className="text-xs font-black truncate">{m.nameAr}</div>
                      <div className="text-[10px] opacity-80 truncate">{m.descAr}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 20 Emotes & Dances Shop + 8-Slot Wheel */}
            <div className="lg:col-span-7 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                <div>
                  <h3 className="text-sm font-black text-white">
                    مكتبة الإيموتات والرقصات الـ20 ({dimSave.unlockedEmotes.length}/20 مفتوحة)
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    جهّز حتى 8 حركات في عجلة الاختيار السريع داخل اللعب [B]
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-xs font-black text-amber-300">
                  رصيدك: {cassetteTokens} كاسيت
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[380px] overflow-y-auto pr-1">
                {EMOTE_CATALOG.map((em) => {
                  const unlocked = dimSave.unlockedEmotes.includes(em.id);
                  const equipped = dimSave.equippedEmotes.includes(em.id);
                  return (
                    <div
                      key={em.id}
                      className={`p-2.5 rounded-xl border flex flex-col justify-between gap-2 ${
                        equipped
                          ? 'bg-amber-950/35 border-amber-400/60'
                          : 'bg-zinc-950 border-zinc-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-white">{em.nameAr}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-amber-300 font-bold">
                            {em.categoryAr}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1">{em.descAr}</p>
                      </div>
                      <div className="flex items-center justify-between">
                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => toggleEquipEmote(em.id)}
                            className={`w-full py-1 rounded-lg text-[11px] font-black cursor-pointer ${
                              equipped
                                ? 'bg-amber-400 text-zinc-950'
                                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                            }`}
                          >
                            {equipped ? 'مجهّز في العجلة [B]' : 'تجهيز في العجلة'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={cassetteTokens < em.price}
                            onClick={() => unlockEmote(em.id, em.price)}
                            className={`w-full py-1 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                              cassetteTokens >= em.price
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-zinc-900 border border-zinc-800 text-zinc-500 cursor-not-allowed'
                            }`}
                          >
                            <Unlock className="w-3 h-3" />
                            <span>فتح مقابل {em.price} كاسيت</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: CAMERA, GRAPHICS & EXPLICIT VOICE CONSENT SETTINGS */}
        {hubTab === 'settings' && (
          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs">
              <h3 className="text-sm font-black text-amber-300">إعدادات الكاميرا والجرافيكس</h3>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold">
                  <span>زاوية الرؤية (FOV)</span>
                  <span className="font-mono text-amber-300">{dimSave.bodycamSettings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={105}
                  value={dimSave.bodycamSettings.fov}
                  onChange={(e) => updateSettings({ fov: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold">
                  <span>حساسية الماوس</span>
                  <span className="font-mono text-amber-300">
                    {dimSave.bodycamSettings.mouseSensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.4}
                  step={0.05}
                  value={dimSave.bodycamSettings.mouseSensitivity}
                  onChange={(e) => updateSettings({ mouseSensitivity: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </label>

              <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
                <span className="font-bold">جودة الرسومات</span>
                <div className="flex gap-1">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updateSettings({ graphicsQuality: q })}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        dimSave.bodycamSettings.graphicsQuality === q
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {q === 'low' ? 'منخفضة' : q === 'medium' ? 'متوسطة' : 'عالية'}
                    </button>
                  ))}
                </div>
              </div>

              {(
                [
                  { key: 'shakeEnabled', label: 'اهتزاز كاميرا Bodycam الواقعي' },
                  { key: 'staticDistortion', label: 'تأثير خطوط VHS الخفيفة' },
                  { key: 'shadowsEnabled', label: 'الظلال الديناميكية للكشاف' },
                  { key: 'particlesEnabled', label: 'جزيئات الغبار والغلاف الجوي' },
                  { key: 'subtitlesEnabled', label: 'عرض الترجمة والتنبيهات السمعية' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 cursor-pointer"
                >
                  <span className="font-bold">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(dimSave.bodycamSettings[item.key])}
                    onChange={(e) => updateSettings({ [item.key]: e.target.checked })}
                    className="accent-amber-400"
                  />
                </label>
              ))}
            </div>

            <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs">
              <h3 className="text-sm font-black text-emerald-300">
                الصوت والدردشة المكانية والميكروفون
              </h3>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                لا يتم طلب صلاحية الميكروفون تلقائياً أبداً؛ يتم التفعيل فقط عند موافقتك الصريحة.
              </p>

              <button
                type="button"
                disabled={micBusy}
                onClick={handleToggleMic}
                className={`w-full py-2.5 rounded-xl font-black border cursor-pointer ${
                  dimSave.bodycamSettings.micEnabled
                    ? 'bg-emerald-600 border-emerald-300 text-white'
                    : 'bg-zinc-950 border-zinc-700 text-amber-200'
                }`}
              >
                {dimSave.bodycamSettings.micEnabled
                  ? 'الميكروفون مفعّل حالياً (اضغط للإيقاف)'
                  : 'تفعيل الميكروفون الآن (بموافقة صريحة)'}
              </button>

              <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
                <span className="font-bold">نمط الإرسال</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => updateSettings({ voiceMode: 'ptt' })}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      dimSave.bodycamSettings.voiceMode === 'ptt'
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    اضغط للتحدث [V]
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ voiceMode: 'open' })}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      dimSave.bodycamSettings.voiceMode === 'open'
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    مايك مفتوح
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold">
                  <span>حساسية التقاط الميكروفون</span>
                  <span className="font-mono text-emerald-300">
                    {dimSave.bodycamSettings.micSensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={dimSave.bodycamSettings.micSensitivity}
                  onChange={(e) => updateSettings({ micSensitivity: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-bold">
                  <span>مستوى صوت اللعبة والفريق</span>
                  <span className="font-mono text-amber-300">
                    {Math.round(dimSave.bodycamSettings.speakerVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={dimSave.bodycamSettings.speakerVolume}
                  onChange={(e) => updateSettings({ speakerVolume: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </label>
            </div>
          </div>
        )}
      </main>

      {/* Auth Modal for Cloud Save & Co-op */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="p-2 rounded-full bg-zinc-900 border border-zinc-700 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <UnifiedAuthCard
              authBusy={authBusy}
              authError={authError}
              accentColor="amber"
              onGoogleLogin={onLoginWithGoogle}
              onGuestLogin={onGuestLogin}
              onLogin={onLoginWithUsername}
              onRegister={onRegisterWithUsername}
            />
          </div>
        </div>
      )}

      {/* Explicit Mic Consent Modal (Hub) */}
      {showMicConsentModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-emerald-400/60 rounded-2xl p-5 w-full max-w-sm space-y-3 shadow-2xl">
            <div className="flex items-center gap-2 text-emerald-300 font-black text-sm">
              <Mic className="w-5 h-5" />
              <span>موافقة تفعيل الميكروفون</span>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              هل تسمح للعبة بطلب الوصول إلى الميكروفون للدردشة الصوتية المكانية وتفاعل الكيانات
              الحساسة للصوت؟ لن يتم تفعيل المايك بدون موافقتك.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMicConsentModal(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                رفض
              </button>
              <button
                type="button"
                onClick={confirmMicConsentAndEnable}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
              >
                أوافق — تفعيل المايك
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DimensionsApp;
