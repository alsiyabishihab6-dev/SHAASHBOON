import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Crown, Home, RotateCcw, Users } from 'lucide-react';
import { ChainsEngine } from '../../game/chains3d/ChainsEngine';
import { buildChainsWorldLayout, CHAINS_BIOMES } from '../../game/chains3d/chainsWorldData';
import {
  ensurePlayerIdClaim,
  FriendWithAvatar,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../../game/firebase/firebaseClient';
import { gamepadManager } from '../../game/input/gamepadManager';
import {
  autoMatchmakeUnifiedRoom,
  dismissUnifiedRoomInvite,
  fetchOnlinePresenceList,
  normalizeRoomCode,
  publishOnlinePresence,
  sendUnifiedRoomInvite,
  subscribeUnifiedRoomInvites,
  UnifiedRoomSession,
  UnifiedRoomSnapshot,
} from '../../game/network/UnifiedMultiplayerTransport';
import { loadChainsSave, persistChainsSave } from '../../game/systems/saveSystem';
import {
  ChainsAnimState,
  ChainsHudSnapshot,
  ChainsOnlinePlayerState,
  ChainsRoomStatePayload,
  ChainsSaveData,
  FpsFriendRequest,
  GameSettings,
} from '../../game/types';
import { GameEntryModeModal, UnifiedModeSelection } from '../GameEntryModeModal';
import { ChainsFriendsModal, OnlineUserPresence } from './ChainsFriendsModal';
import { ChainsHud } from './ChainsHud';
import { ChainsLoadingScreen } from './ChainsLoadingScreen';
import { ChainsMenuView, IncomingChainsInvite } from './ChainsMenuView';
import { ChainsOnlineModal, ChainsRoomMeta } from './ChainsOnlineModal';
import { ChainsPauseSettingsModal } from './ChainsPauseSettingsModal';

interface ChainsGameViewProps {
  uid: string;
  username: string;
  authUser: User | null;
  isSignedIn: boolean;
  isFirebaseAuthed: boolean;
  authBusy: boolean;
  authError: string | null;
  selectedCharacterId: string;
  unlockedCharacters: string[];
  settings: GameSettings;
  isCoarsePointer: boolean;
  onLoginWithGoogle?: () => Promise<void>;
  onGuestLogin?: (guestName: string) => Promise<void>;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onUpdateSettings: (next: GameSettings) => void;
  onSelectCharacter: (charId: string) => void;
  onRewardCoins?: (coins: number) => void;
  onExitToMenu: () => void;
}

const INITIAL_CHAINS_HUD: ChainsHudSnapshot = {
  biomeId: 'forest',
  biomeNameAr: CHAINS_BIOMES[0].nameAr,
  heightMeters: 0,
  summitMeters: 274,
  progressPct: 0,
  checkpointIndex: 0,
  totalCheckpoints: 14,
  nextCheckpointMeters: 85,
  perspective: 'tps',
  playerCount: 1,
  maxPlayers: 4,
  connectionState: 'offline',
  roomCode: null,
  maxChainDistance: 0,
  maxChainLimit: 7.6,
  chainTensionRatio: 0,
  hangingTeammateName: null,
  localHanging: false,
  canPullTeammate: false,
  canClimb: false,
  interactHintAr: null,
  elapsedSec: 0,
  fps: 60,
  teamRespawnBannerSec: 0,
  victoryReached: false,
  relicsCollected: 0,
  totalRelics: 7,
};

const CHAINS_CHECKPOINTS = buildChainsWorldLayout().checkpoints;

function mapUnifiedToChainsRoom(
  snap: UnifiedRoomSnapshot<ChainsRoomMeta>
): ChainsRoomStatePayload {
  const cpIdx = Math.max(
    0,
    Math.min(CHAINS_CHECKPOINTS.length - 1, snap.meta?.checkpointIndex ?? 0)
  );
  const cpPos = CHAINS_CHECKPOINTS[cpIdx];
  const entries = Object.entries(snap.players || {}).sort(([uidA], [uidB]) => {
    if (uidA === snap.hostUid) return -1;
    if (uidB === snap.hostUid) return 1;
    return uidA.localeCompare(uidB);
  });

  const players: ChainsOnlinePlayerState[] = entries.map(([pUid, p], idx) => {
    const extra = (p.extra || {}) as {
      grounded?: boolean;
      hanging?: boolean;
      climbing?: boolean;
      pulling?: boolean;
    };
    return {
      uid: pUid,
      username: p.username || 'لاعب',
      characterId: p.characterId || 'mc_flame_hood',
      slotIndex: idx,
      x: p.x ?? cpPos.x,
      y: p.y ?? cpPos.y + 0.15,
      z: p.z ?? cpPos.z,
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      vz: p.vz ?? 0,
      yaw: p.yaw ?? 0,
      animState: ((p.anim as ChainsAnimState) || 'idle'),
      grounded: extra.grounded ?? true,
      hanging: extra.hanging ?? false,
      climbing: extra.climbing ?? false,
      pulling: extra.pulling ?? false,
      connected: true,
    };
  });

  return {
    roomCode: snap.roomCode,
    hostUid: snap.hostUid || entries[0]?.[0] || '',
    isPublic: snap.meta?.isPublic !== false,
    maxPlayers: snap.maxPlayers || 4,
    checkpointIndex: cpIdx,
    status: snap.meta?.status === 'victory' ? 'victory' : 'active',
    teamRespawnSeq: snap.meta?.teamRespawnSeq ?? 0,
    victoryAtMs: snap.meta?.victoryAtMs ?? null,
    players,
  };
}

export const ChainsGameView: React.FC<ChainsGameViewProps> = ({
  uid,
  username,
  authUser,
  isSignedIn,
  isFirebaseAuthed,
  authBusy,
  authError,
  selectedCharacterId,
  unlockedCharacters,
  settings,
  isCoarsePointer,
  onLoginWithGoogle,
  onGuestLogin,
  onLoginWithUsername,
  onRegisterWithUsername,
  onSignOut,
  onSaveUsername,
  onUpdateSettings,
  onSelectCharacter,
  onRewardCoins,
  onExitToMenu,
}) => {
  const [phase, setPhase] = useState<'loading' | 'menu' | 'playing'>('loading');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ChainsEngine | null>(null);
  const sessionRef = useRef<UnifiedRoomSession<ChainsRoomMeta> | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);
  const unmountedRef = useRef(false);

  const [chainsSave, setChainsSave] = useState<ChainsSaveData>(() => loadChainsSave());
  const [startCheckpointOverride, setStartCheckpointOverride] = useState<number | null>(null);
  const [hud, setHud] = useState<ChainsHudSnapshot>({
    ...INITIAL_CHAINS_HUD,
    perspective: settings.chainsPerspective ?? 'tps',
  });
  const [roomState, setRoomState] = useState<ChainsRoomStatePayload | null>(null);
  const [transportLabel, setTransportLabel] = useState<'online' | 'bluetooth' | null>(null);
  const [connectionState, setConnectionState] = useState<
    'offline' | 'connecting' | 'connected' | 'reconnecting'
  >('offline');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [checkpointToast, setCheckpointToast] = useState<string | null>(null);
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showPause, setShowPause] = useState(false);
  const [showOnline, setShowOnline] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [victorySec, setVictorySec] = useState<number | null>(null);
  const [controllerFamily, setControllerFamily] = useState<
    'playstation' | 'xbox' | 'generic' | 'none'
  >(() => gamepadManager.getControllerFamily());

  // Firebase Friends + Serverless Online Presence + Invites
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendWithAvatar[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FpsFriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FpsFriendRequest[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<(IncomingChainsInvite & { id?: string }) | null>(
    null
  );
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);

  const saveRef = useRef(chainsSave);
  saveRef.current = chainsSave;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const charIdRef = useRef(selectedCharacterId);
  charIdRef.current = selectedCharacterId;
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;

  const refreshOnlineUsers = useCallback(async () => {
    try {
      const list = await fetchOnlinePresenceList();
      setOnlineUsers(
        list.map((u) => ({
          uid: u.uid,
          username: u.username,
          status:
            u.game === 'chains_3d'
              ? 'في سلاسل شعشبون'
              : u.game === 'harb_fps'
              ? 'في حرب شعشبون'
              : u.game === 'jafarito_3d'
              ? 'في السفاح جعفريتو'
              : 'في الشعشبون',
          roomCode: u.roomCode,
        }))
      );
    } catch {
      // ignore presence fetch failure cleanly
    }
  }, []);

  // Firestore real-time friends, requests, invites & Player ID
  useEffect(() => {
    if (!authUser?.uid) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setIncomingInvite(null);
      setPlayerId(null);
      return;
    }
    const unsubFriends = subscribeFriendsList(authUser.uid, setFriends);
    const unsubIn = subscribeIncomingFriendRequests(authUser.uid, setIncomingRequests);
    const unsubOut = subscribeOutgoingFriendRequests(authUser.uid, setOutgoingRequests);
    const unsubInvites = subscribeUnifiedRoomInvites(authUser.uid, 'chains_3d', (invites) => {
      if (invites.length === 0) {
        setIncomingInvite(null);
        return;
      }
      const top = invites[0];
      setIncomingInvite({
        id: top.id,
        roomCode: top.roomCode,
        fromUsername: top.fromUsername,
        checkpointIndex: Number(top.meta?.checkpointIndex ?? 0),
        playerCount: Number(top.meta?.playerCount ?? 1),
        maxPlayers: Number(top.meta?.maxPlayers ?? 4),
        createdAtMs: top.createdAtMs,
      });
    });
    void ensurePlayerIdClaim(authUser, username)
      .then((pid) => setPlayerId(pid))
      .catch(() => {});
    return () => {
      unsubFriends();
      unsubIn();
      unsubOut();
      unsubInvites();
    };
  }, [authUser, username]);

  // Serverless Firebase Presence Heartbeat + Polling
  useEffect(() => {
    const pushHeartbeat = () => {
      if (!authUser?.uid) return;
      void publishOnlinePresence({
        uid: authUser.uid,
        username,
        game: 'chains_3d',
        roomCode: activeRoomCodeRef.current ?? '',
        updatedAtMs: Date.now(),
      });
    };

    pushHeartbeat();
    void refreshOnlineUsers();
    const hbTimer = window.setInterval(pushHeartbeat, 18000);
    const pollTimer = window.setInterval(() => void refreshOnlineUsers(), 15000);
    return () => {
      window.clearInterval(hbTimer);
      window.clearInterval(pollTimer);
    };
  }, [authUser, username, refreshOnlineUsers]);

  // Gamepad listener & unmount room cleanup
  useEffect(() => {
    unmountedRef.current = false;
    const unsubGamepad = gamepadManager.subscribe(() => {
      setControllerFamily(gamepadManager.getControllerFamily());
    });

    return () => {
      unmountedRef.current = true;
      unsubGamepad();
      if (sessionRef.current) {
        void sessionRef.current.leave();
        sessionRef.current = null;
      }
    };
  }, []);

  const connectUnifiedRoom = useCallback(
    async (opts: {
      mode: 'online' | 'bluetooth';
      roomCode: string;
      isPublic?: boolean;
      maxPlayers?: number;
      bluetoothRole?: 'host' | 'join';
      bluetoothEndpointId?: string;
      enterPlaying?: boolean;
    }): Promise<UnifiedRoomSession<ChainsRoomMeta> | null> => {
      setOnlineError(null);
      if (opts.mode === 'online' && !authUser) {
        setOnlineError('يرجى تسجيل الدخول بجوجل أو الدخول كضيف أولاً قبل دخول غرفة الأونلاين.');
        setConnectionState('offline');
        return null;
      }
      setConnectionState('connecting');
      engineRef.current?.setConnectionState('connecting');

      if (sessionRef.current) {
        await sessionRef.current.leave().catch(() => {});
        sessionRef.current = null;
      }

      const cpIdx = Math.max(
        0,
        Math.min(
          CHAINS_CHECKPOINTS.length - 1,
          saveRef.current.lastCheckpoint?.checkpointIndex ?? 0
        )
      );
      const cp = CHAINS_CHECKPOINTS[cpIdx];
      const normalizedCode = normalizeRoomCode(opts.roomCode, 'CHN');

      try {
        const session = await UnifiedRoomSession.connect<ChainsRoomMeta>({
          mode: opts.mode,
          game: 'chains_3d',
          roomCode: normalizedCode,
          maxPlayers: opts.maxPlayers ?? 4,
          bluetoothRole: opts.bluetoothRole,
          bluetoothEndpointId: opts.bluetoothEndpointId,
          player: {
            uid,
            username,
            characterId: charIdRef.current,
            x: cp.x,
            y: cp.y + 0.15,
            z: cp.z,
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: 0,
            anim: 'idle',
            extra: {
              grounded: true,
              hanging: false,
              climbing: false,
              pulling: false,
            },
          },
          initialMeta: {
            isPublic: opts.isPublic ?? true,
            checkpointIndex: cpIdx,
            status: 'active',
            teamRespawnSeq: 0,
            victoryAtMs: null,
          },
        });

        if (unmountedRef.current) {
          await session.leave();
          return null;
        }

        sessionRef.current = session;
        activeRoomCodeRef.current = session.roomCode;
        setTransportLabel(opts.mode);
        setConnectionState('connected');
        engineRef.current?.setConnectionState('connected');

        session.onRoomState((snap) => {
          if (unmountedRef.current) return;
          const mapped = mapUnifiedToChainsRoom(snap);
          activeRoomCodeRef.current = mapped.roomCode;
          setRoomState(mapped);
          engineRef.current?.applyRoomState(mapped);

          if (mapped.checkpointIndex > saveRef.current.highestCheckpointIndex) {
            const nextSave: ChainsSaveData = {
              ...saveRef.current,
              highestCheckpointIndex: mapped.checkpointIndex,
              lastCheckpoint: {
                checkpointIndex: mapped.checkpointIndex,
                biomeId:
                  CHAINS_BIOMES[Math.min(mapped.checkpointIndex, CHAINS_BIOMES.length - 1)].id,
                elapsedSec: 0,
                savedAtIso: new Date().toISOString(),
                roomCode: mapped.roomCode,
              },
            };
            persistChainsSave(nextSave);
            setChainsSave(nextSave);
          }
        });

        session.onEvent((ev) => {
          if (ev.type === 'chains_shatter' && typeof ev.payload.id === 'string') {
            engineRef.current?.applyRemoteShatter(ev.payload.id);
          }
        });

        session.onDisconnectNotice((reason) => {
          setOnlineError(reason);
          setConnectionState('offline');
          engineRef.current?.setConnectionState('offline');
        });

        if (opts.enterPlaying) {
          setShowEntryModal(false);
          setShowOnline(false);
          setShowFriends(false);
          setPhase('playing');
        }
        return session;
      } catch (err) {
        setConnectionState('offline');
        engineRef.current?.setConnectionState('offline');
        setOnlineError(err instanceof Error ? err.message : 'تعذر الاتصال بالغرفة.');
        return null;
      }
    },
    [authUser, uid, username]
  );

  const handleLeaveRoom = useCallback(async () => {
    activeRoomCodeRef.current = null;
    if (sessionRef.current) {
      await sessionRef.current.leave().catch(() => {});
      sessionRef.current = null;
    }
    setRoomState(null);
    setTransportLabel(null);
    setConnectionState('offline');
    engineRef.current?.setConnectionState('offline');
    engineRef.current?.applyRoomState(null);
  }, []);

  // Mount / Unmount 3D Gameplay Engine strictly when phase === 'playing'
  useEffect(() => {
    if (phase !== 'playing') return;
    const container = mountRef.current;
    if (!container) return;

    const latestSave = loadChainsSave();
    const initialCp =
      roomStateRef.current?.checkpointIndex ??
      startCheckpointOverride ??
      latestSave.lastCheckpoint?.checkpointIndex ??
      0;

    const engine = new ChainsEngine(
      container,
      {
        uid,
        username,
        characterId: charIdRef.current,
        initialCheckpointIndex: initialCp,
        settings: settingsRef.current,
      },
      {
        onHudUpdate: (snap) => setHud(snap),
        onCheckpointReached: (idx, biomeId, labelAr) => {
          setCheckpointToast(labelAr);
          setTimeout(() => setCheckpointToast(null), 3200);
          const nextSave: ChainsSaveData = {
            ...saveRef.current,
            highestCheckpointIndex: Math.max(saveRef.current.highestCheckpointIndex, idx),
            lastCheckpoint: {
              checkpointIndex: idx,
              biomeId,
              elapsedSec: 0,
              savedAtIso: new Date().toISOString(),
              roomCode: activeRoomCodeRef.current,
            },
          };
          persistChainsSave(nextSave);
          setChainsSave(nextSave);
        },
        onRelicCollected: (_id, nameAr, count, total) => {
          onRewardCoins?.(40);
          setCheckpointToast(`تم العثور على أثر: ${nameAr} (${count}/${total}) · +40 عملة!`);
          setTimeout(() => setCheckpointToast(null), 3200);
        },
        onVictory: (elapsedSec) => {
          onRewardCoins?.(180);
          setVictorySec(Math.floor(elapsedSec));
          const prevBest = saveRef.current.bestRunSec;
          const nextSave: ChainsSaveData = {
            ...saveRef.current,
            completions: saveRef.current.completions + 1,
            bestRunSec:
              prevBest === null
                ? Math.floor(elapsedSec)
                : Math.min(prevBest, Math.floor(elapsedSec)),
            lastCheckpoint: null,
          };
          persistChainsSave(nextSave);
          setChainsSave(nextSave);
        },
        onPauseRequest: () => setShowPause(true),
        onSendPlayerState: (st) => {
          sessionRef.current?.updateMyPlayerState({
            x: st.x,
            y: st.y,
            z: st.z,
            vx: st.vx,
            vy: st.vy,
            vz: st.vz,
            yaw: st.yaw,
            anim: st.animState,
            characterId: charIdRef.current,
            extra: {
              grounded: st.grounded,
              hanging: st.hanging,
              climbing: st.climbing,
              pulling: st.pulling,
            },
          });
        },
        onSendCheckpoint: (checkpointIndex) => {
          const ses = sessionRef.current;
          if (!ses) return;
          const prevMeta = ses.getSnapshot().meta;
          if (checkpointIndex > (prevMeta?.checkpointIndex ?? 0)) {
            void ses.updateRoomMeta({
              ...prevMeta,
              checkpointIndex,
            });
          }
        },
        onSendTeamRespawn: () => {
          const ses = sessionRef.current;
          if (!ses) return;
          const prevMeta = ses.getSnapshot().meta;
          void ses.updateRoomMeta({
            ...prevMeta,
            teamRespawnSeq: (prevMeta?.teamRespawnSeq ?? 0) + 1,
          });
        },
        onSendShatter: (id) => {
          void sessionRef.current?.sendEvent('chains_shatter', { id });
        },
      }
    );

    engineRef.current = engine;
    if (roomStateRef.current) {
      engine.setConnectionState('connected');
      engine.applyRoomState(roomStateRef.current);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount per active play session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setSelectedCharacter(selectedCharacterId);
  }, [selectedCharacterId]);

  useEffect(() => {
    engineRef.current?.setPaused(
      showPause || showOnline || showFriends || showEntryModal || victorySec !== null
    );
  }, [showOnline, showFriends, showPause, showEntryModal, victorySec]);

  const handleCreateRoom = (isPublic: boolean, maxPlayers: number, enterWorldOnReady = true) => {
    const code = `CHN${Math.floor(1000 + Math.random() * 8999)}`;
    void connectUnifiedRoom({
      mode: 'online',
      roomCode: code,
      isPublic,
      maxPlayers,
      enterPlaying: enterWorldOnReady,
    });
  };

  const handleJoinRoom = (roomCode: string) => {
    const code = normalizeRoomCode(roomCode, 'CHN');
    void connectUnifiedRoom({
      mode: 'online',
      roomCode: code,
      isPublic: true,
      maxPlayers: 4,
      enterPlaying: true,
    });
  };

  const handleAutoMatchmake = async () => {
    setOnlineError(null);
    try {
      const matched = await autoMatchmakeUnifiedRoom<ChainsRoomMeta>('chains_3d', 'CHN');
      await connectUnifiedRoom({
        mode: 'online',
        roomCode: matched.roomCode,
        isPublic: true,
        maxPlayers: 4,
        enterPlaying: true,
      });
    } catch (err) {
      setOnlineError(
        err instanceof Error ? err.message : 'تعذر إجراء المطابقة التلقائية عبر Firebase حالياً.'
      );
    }
  };

  const handleInviteFriendToMap = async (friendUid: string, _friendUsername = 'صديق') => {
    if (!authUser) {
      setOnlineError('يلزم تسجيل الدخول لإرسال دعوات اللعب عبر الإنترنت.');
      return;
    }

    let code = roomStateRef.current?.roomCode;
    let cpIdx = roomStateRef.current?.checkpointIndex ?? (chainsSave.lastCheckpoint?.checkpointIndex ?? 0);
    let pCount = roomStateRef.current?.players.length ?? 1;
    let mPlayers = roomStateRef.current?.maxPlayers ?? 4;

    if (!code) {
      const createdCode = `CHN${Math.floor(1000 + Math.random() * 8999)}`;
      const ses = await connectUnifiedRoom({
        mode: 'online',
        roomCode: createdCode,
        isPublic: false,
        maxPlayers: 4,
        enterPlaying: false,
      });
      if (!ses) return;
      code = ses.roomCode;
      cpIdx = ses.getSnapshot().meta.checkpointIndex;
      pCount = 1;
      mPlayers = 4;
    }

    try {
      await sendUnifiedRoomInvite({
        toUid: friendUid,
        fromUid: authUser.uid,
        fromUsername: username,
        game: 'chains_3d',
        roomCode: code,
        meta: {
          checkpointIndex: cpIdx,
          playerCount: pCount,
          maxPlayers: mPlayers,
        },
      });
      setInviteFeedback(`تم إرسال دعوة الماب بنجاح! الغرفة: ${code}`);
      window.setTimeout(() => setInviteFeedback(null), 4500);
    } catch {
      setInviteFeedback(`شاركه رمز الغرفة: ${code}`);
      window.setTimeout(() => setInviteFeedback(null), 4500);
    }
  };

  const handleAcceptInvite = (inv: IncomingChainsInvite & { id?: string }) => {
    setIncomingInvite(null);
    if (authUser?.uid && inv.id) {
      void dismissUnifiedRoomInvite(authUser.uid, inv.id);
    }
    handleJoinRoom(inv.roomCode);
  };

  const handleDeclineInvite = () => {
    if (authUser?.uid && incomingInvite?.id) {
      void dismissUnifiedRoomInvite(authUser.uid, incomingInvite.id);
    }
    setIncomingInvite(null);
  };

  const handleModeSelection = async (sel: UnifiedModeSelection): Promise<boolean> => {
    if (sel.entryMode === 'solo') {
      setShowEntryModal(false);
      await handleLeaveRoom();
      setStartCheckpointOverride(null);
      setShowPause(false);
      setPhase('playing');
      return true;
    }
    if (sel.entryMode === 'online') {
      const code = sel.roomCode
        ? normalizeRoomCode(sel.roomCode, 'CHN')
        : `CHN${Math.floor(1000 + Math.random() * 8999)}`;
      const ses = await connectUnifiedRoom({
        mode: 'online',
        roomCode: code,
        isPublic: true,
        maxPlayers: 4,
        enterPlaying: true,
      });
      return Boolean(ses);
    }
    if (sel.entryMode === 'bluetooth') {
      const code = sel.roomCode
        ? normalizeRoomCode(sel.roomCode, 'BT')
        : `BT${Math.floor(100 + Math.random() * 899)}`;
      const ses = await connectUnifiedRoom({
        mode: 'bluetooth',
        roomCode: code,
        maxPlayers: 4,
        bluetoothRole: sel.bluetoothRole ?? 'host',
        bluetoothEndpointId: sel.bluetoothEndpointId,
        enterPlaying: true,
      });
      return Boolean(ses);
    }
    return false;
  };

  const onlineMap = new Set(onlineUsers.map((u) => u.uid));
  const onlineFriendsCount = friends.filter((f) => onlineMap.has(f.uid)).length;

  const showTouch =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isCoarsePointer && controllerFamily === 'none');

  const touchLayout = settings.touchLayout ?? {
    scale: 1,
    opacity: 0.85,
    joystickSide: 'left',
    bottomOffset: 16,
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Phase 1: Chains Loading Screen */}
      {phase === 'loading' && (
        <ChainsLoadingScreen onComplete={() => setPhase('menu')} />
      )}

      {/* Phase 2: Chains 3D Main Menu */}
      {phase === 'menu' && (
        <ChainsMenuView
          username={username}
          playerId={playerId}
          isSignedIn={isSignedIn}
          selectedCharacterId={selectedCharacterId}
          settings={settings}
          chainsSave={chainsSave}
          friendsCount={friends.length}
          onlineFriendsCount={onlineFriendsCount}
          pendingRequestsCount={incomingRequests.length}
          incomingInvite={incomingInvite}
          activeRoomCode={roomState?.roomCode ?? null}
          activeRoomPlayersCount={roomState?.players.length ?? 0}
          errorMsg={onlineError}
          onPlayResume={() => {
            if (roomStateRef.current) {
              setStartCheckpointOverride(null);
              setShowPause(false);
              setPhase('playing');
            } else {
              setShowEntryModal(true);
            }
          }}
          onPlayFresh={() => {
            const resetSave: ChainsSaveData = { ...chainsSave, lastCheckpoint: null };
            persistChainsSave(resetSave);
            setChainsSave(resetSave);
            setStartCheckpointOverride(0);
            setShowPause(false);
            if (roomStateRef.current) {
              setPhase('playing');
            } else {
              setShowEntryModal(true);
            }
          }}
          onOpenMultiplayer={() => setShowOnline(true)}
          onOpenFriends={() => {
            void refreshOnlineUsers();
            setShowFriends(true);
          }}
          onOpenSettings={() => setShowPause(true)}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          onBackToShaashboon={onExitToMenu}
        />
      )}

      {/* Phase 3: Active Destroyed 3D World */}
      {phase === 'playing' && (
        <>
          <div ref={mountRef} className="absolute inset-0" />

          <ChainsHud
            hud={hud}
            showTouchControls={showTouch}
            touchLayout={touchLayout}
            controllerFamily={controllerFamily}
            onToggleCamera={() => {
              const nextPersp = engineRef.current?.togglePerspective();
              if (nextPersp) {
                onUpdateSettings({ ...settings, chainsPerspective: nextPersp });
              }
            }}
            onOpenPause={() => setShowPause(true)}
            onOpenOnline={() => setShowOnline(true)}
            onRespawnCheckpoint={() => engineRef.current?.respawnAtActiveCheckpoint()}
            onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
            onTouchLookDelta={(dx, dy) => engineRef.current?.addTouchLookDelta(dx, dy)}
            onTouchJump={() => engineRef.current?.triggerTouchJump()}
            onTouchPullChange={(down) => engineRef.current?.setTouchPull(down)}
          />

          {/* Quick Friends button */}
          <div dir="rtl" className="fixed bottom-3 right-3 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void refreshOnlineUsers();
                setShowFriends(true);
              }}
              className="flex items-center gap-1.5 bg-slate-950/90 hover:bg-slate-800 border border-sky-500/60 text-sky-200 font-black text-xs px-3 py-2 rounded-xl shadow-lg cursor-pointer"
            >
              <Users className="w-4 h-4 text-sky-400" />
              <span>الأصدقاء ({friends.length})</span>
            </button>
          </div>

          {incomingInvite && (
            <div
              dir="rtl"
              className="fixed top-20 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/95 border-2 border-emerald-400 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3 text-xs"
            >
              <span className="font-black text-white">
                دعوة من {incomingInvite.fromUsername} للغرفة {incomingInvite.roomCode}
              </span>
              <button
                type="button"
                onClick={() => handleAcceptInvite(incomingInvite)}
                className="bg-emerald-400 text-slate-950 font-black px-3 py-1 rounded-lg cursor-pointer"
              >
                انضمام
              </button>
              <button
                type="button"
                onClick={handleDeclineInvite}
                className="bg-slate-800 text-slate-300 font-bold px-2.5 py-1 rounded-lg cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {checkpointToast && (
            <div
              dir="rtl"
              className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/92 border-2 border-emerald-400 text-emerald-100 font-black text-sm px-5 py-2.5 rounded-2xl shadow-2xl"
            >
              تم الحفظ الجماعي: {checkpointToast}
            </div>
          )}
        </>
      )}

      {/* 3-Mode Play Selector: Solo / Online (Firebase) / Bluetooth (Nearby Connections) */}
      {showEntryModal && (
        <GameEntryModeModal
          gameId="chains_3d"
          gameTitleAr="سلاسل شعشبون — اختر طريقة اللعب"
          gameSubtitleAr="اختر اللعب الفردي، أو اللعب الجماعي بالسلاسل أونلاين عبر Firebase، أو بلوتوث بدون إنترنت"
          username={username}
          isFirebaseAuthenticated={isFirebaseAuthed}
          accentColor="emerald"
          defaultRoomPrefix="CHN"
          externalError={onlineError}
          onSelectSolo={() => {
            void handleModeSelection({ entryMode: 'solo' });
          }}
          onStartMultiplayer={handleModeSelection}
          onOpenAuth={() => {
            setShowEntryModal(false);
            setShowOnline(true);
          }}
          onClose={() => setShowEntryModal(false)}
        />
      )}

      {/* Online & Bluetooth Multiplayer Drawer */}
      {showOnline && (
        <ChainsOnlineModal
          uid={uid}
          username={username}
          isSignedIn={isSignedIn}
          isFirebaseAuthed={isFirebaseAuthed}
          authBusy={authBusy}
          authError={authError}
          connectionState={connectionState}
          transportLabel={transportLabel}
          roomState={roomState}
          errorMsg={onlineError}
          friends={friends.map((f) => ({ uid: f.uid, username: f.username }))}
          onLoginWithGoogle={onLoginWithGoogle}
          onGuestLogin={onGuestLogin}
          onLoginWithUsername={onLoginWithUsername}
          onRegisterWithUsername={onRegisterWithUsername}
          onCreateRoom={(pub, maxP) => handleCreateRoom(pub, maxP, true)}
          onJoinRoom={(code) => handleJoinRoom(code)}
          onAutoMatchmake={() => void handleAutoMatchmake()}
          onHostBluetoothRoom={(code) => {
            void connectUnifiedRoom({
              mode: 'bluetooth',
              roomCode: code,
              maxPlayers: 4,
              bluetoothRole: 'host',
              enterPlaying: true,
            });
          }}
          onJoinBluetoothRoom={(code, endpointId) => {
            void connectUnifiedRoom({
              mode: 'bluetooth',
              roomCode: code,
              maxPlayers: 4,
              bluetoothRole: 'join',
              bluetoothEndpointId: endpointId,
              enterPlaying: true,
            });
          }}
          onLeaveRoom={() => void handleLeaveRoom()}
          onInviteFriend={(fUid) => void handleInviteFriendToMap(fUid)}
          onClose={() => setShowOnline(false)}
        />
      )}

      {/* Real Firebase Friends & Map Invite Modal */}
      {showFriends && (
        <ChainsFriendsModal
          authUser={authUser}
          username={username}
          playerId={playerId}
          selectedCharacterId={selectedCharacterId}
          authBusy={authBusy}
          authError={authError}
          friends={friends}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          onlineUsers={onlineUsers}
          activeRoomCode={roomState?.roomCode ?? null}
          incomingInvite={incomingInvite}
          inviteFeedback={inviteFeedback}
          onLoginWithGoogle={onLoginWithGoogle}
          onGuestLogin={onGuestLogin}
          onLoginWithUsername={onLoginWithUsername}
          onRegisterWithUsername={onRegisterWithUsername}
          onSignOut={onSignOut}
          onSaveUsername={onSaveUsername}
          onRefreshOnline={() => void refreshOnlineUsers()}
          onInviteFriendToMap={(fUid, fName) => void handleInviteFriendToMap(fUid, fName)}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          onClose={() => setShowFriends(false)}
        />
      )}

      {/* Settings / Pause Modal */}
      {showPause && (
        <ChainsPauseSettingsModal
          settings={settings}
          selectedCharacterId={selectedCharacterId}
          unlockedCharacters={unlockedCharacters}
          checkpointIndex={hud.checkpointIndex}
          totalCheckpoints={hud.totalCheckpoints}
          isMenuMode={phase === 'menu'}
          onUpdateSettings={onUpdateSettings}
          onSelectCharacter={onSelectCharacter}
          onRespawnCheckpoint={() => engineRef.current?.respawnAtActiveCheckpoint()}
          onResume={() => setShowPause(false)}
          onExitToChainsMenu={() => {
            setShowPause(false);
            setPhase('menu');
          }}
          onExitToMenu={onExitToMenu}
        />
      )}

      {/* Summit Victory Modal */}
      {victorySec !== null && (
        <div dir="rtl" className="fixed inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-4">
          <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 max-w-md w-full text-center space-y-4 shadow-2xl">
            <Crown className="w-14 h-14 text-amber-300 mx-auto" />
            <h2 className="text-2xl font-black text-amber-300">
              انتصار سلاسل شعشبون!
            </h2>
            <p className="text-sm text-slate-200 font-bold">
              وصلتم معاً إلى قمة القلعة النهائية المدمرة بعد اجتياز المناطق السبع المتصلة!
            </p>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-sm font-black text-emerald-300 tabular-nums space-y-1">
              <div>زمن الرحلة: {Math.floor(victorySec / 60)}:{String(victorySec % 60).padStart(2, '0')}</div>
              <div className="text-xs text-amber-300">
                الآثار المجمعة: {hud.relicsCollected ?? 0} / {hud.totalRelics ?? 7} · مكافأة القمة +180 عملة
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setVictorySec(null);
                  engineRef.current?.respawnAtActiveCheckpoint();
                }}
                className="flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm py-3 rounded-2xl cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>الاستمرار بالعالم</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setVictorySec(null);
                  setPhase('menu');
                }}
                className="flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-white font-black text-sm py-3 rounded-2xl cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>القائمة الرئيسية</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
