import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, Home, RotateCcw, Users } from 'lucide-react';
import { ChainsEngine } from '../../game/chains3d/ChainsEngine';
import { CHAINS_BIOMES } from '../../game/chains3d/chainsWorldData';
import {
  FriendWithAvatar,
  GuestSessionUser,
  recordMatchResultOnline,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../../game/platform/guestClient';
import { gamepadManager } from '../../game/input/gamepadManager';
import { sharedMultiplayer } from '../../game/multiplayer/sharedMultiplayer';
import { apiFetch, getWsUrl } from '../../game/network/serverUrl';
import { loadChainsSave, persistChainsSave } from '../../game/systems/saveSystem';
import {
  ChainsHudSnapshot,
  ChainsOnlinePlayerState,
  ChainsRoomStatePayload,
  ChainsSaveData,
  FpsFriendRequest,
  GameSettings,
} from '../../game/types';
import { ChainsFriendsModal, OnlineUserPresence } from './ChainsFriendsModal';
import { ChainsHud } from './ChainsHud';
import { ChainsLoadingScreen } from './ChainsLoadingScreen';
import { ChainsMenuView, IncomingChainsInvite } from './ChainsMenuView';
import { ChainsOnlineModal } from './ChainsOnlineModal';
import { ChainsPauseSettingsModal } from './ChainsPauseSettingsModal';

interface ChainsGameViewProps {
  uid: string;
  username: string;
  playerIdOverride?: string | null;
  autoJoinRoomCode?: string | null;
  isNearbyPlay?: boolean;
  authUser: GuestSessionUser | null;
  authBusy: boolean;
  authError: string | null;
  selectedCharacterId: string;
  unlockedCharacters: string[];
  settings: GameSettings;
  isCoarsePointer: boolean;
  onBootstrapSession?: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onUpdateSettings: (next: GameSettings) => void;
  onSelectCharacter: (charId: string) => void;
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
};

export const ChainsGameView: React.FC<ChainsGameViewProps> = ({
  uid,
  username,
  playerIdOverride = null,
  autoJoinRoomCode = null,
  isNearbyPlay = false,
  authUser,
  authBusy,
  authError,
  selectedCharacterId,
  unlockedCharacters,
  settings,
  isCoarsePointer,
  onBootstrapSession,
  onSaveUsername,
  onUpdateSettings,
  onSelectCharacter,
  onExitToMenu,
}) => {
  const [phase, setPhase] = useState<'loading' | 'menu' | 'playing'>(
    autoJoinRoomCode ? 'playing' : 'loading'
  );
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ChainsEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);
  const pendingRoomJoinIntoPlayRef = useRef(false);
  const pendingInviteTargetRef = useRef<{ uid: string; username: string } | null>(null);
  const unmountedRef = useRef(false);

  const [chainsSave, setChainsSave] = useState<ChainsSaveData>(() => loadChainsSave());
  const [startCheckpointOverride, setStartCheckpointOverride] = useState<number | null>(null);
  const [hud, setHud] = useState<ChainsHudSnapshot>({
    ...INITIAL_CHAINS_HUD,
    perspective: settings.chainsPerspective ?? 'tps',
  });
  const [roomState, setRoomState] = useState<ChainsRoomStatePayload | null>(null);
  const [connectionState, setConnectionState] = useState<
    'offline' | 'connecting' | 'connected' | 'reconnecting'
  >('offline');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [checkpointToast, setCheckpointToast] = useState<string | null>(null);
  const [showPause, setShowPause] = useState(false);
  const [showOnline, setShowOnline] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [victorySec, setVictorySec] = useState<number | null>(null);
  const [controllerFamily, setControllerFamily] = useState<
    'playstation' | 'xbox' | 'generic' | 'none'
  >(() => gamepadManager.getControllerFamily());

  // Real Firebase Friends + Server Online Presence + Invites
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendWithAvatar[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FpsFriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FpsFriendRequest[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<IncomingChainsInvite | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);

  const saveRef = useRef(chainsSave);
  saveRef.current = chainsSave;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const charIdRef = useRef(selectedCharacterId);
  charIdRef.current = selectedCharacterId;
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;

  const sendWsPacket = useCallback((type: string, payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  }, []);

  const refreshOnlineUsers = useCallback(async () => {
    try {
      const res = await apiFetch('/api/fps/online-users');
      if (res.ok) {
        const data = (await res.json()) as { users?: OnlineUserPresence[] };
        setOnlineUsers(Array.isArray(data.users) ? data.users : []);
      }
    } catch {
      // ignore network fetch failure
    }
  }, []);

  // Guest real-time friends & requests + immutable Player ID
  useEffect(() => {
    if (!authUser?.uid) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setPlayerId(playerIdOverride ?? null);
      return;
    }
    const unsubFriends = subscribeFriendsList(authUser.uid, setFriends);
    const unsubIn = subscribeIncomingFriendRequests(authUser.uid, setIncomingRequests);
    const unsubOut = subscribeOutgoingFriendRequests(authUser.uid, setOutgoingRequests);
    setPlayerId(playerIdOverride || authUser.playerId || null);
    return () => {
      unsubFriends();
      unsubIn();
      unsubOut();
    };
  }, [authUser, playerIdOverride]);

  // Real Online Presence Heartbeat + Polling
  useEffect(() => {
    const pushHeartbeat = () => {
      if (!authUser?.uid) return;
      void apiFetch('/api/fps/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: authUser.uid,
          username,
          status:
            phaseRef.current === 'playing'
              ? 'في سلاسل شعشبون'
              : 'في قائمة سلاسل شعشبون',
          roomCode: activeRoomCodeRef.current ?? '',
        }),
      }).catch(() => {});
    };

    pushHeartbeat();
    void refreshOnlineUsers();
    const hbTimer = window.setInterval(pushHeartbeat, 12000);
    const pollTimer = window.setInterval(() => void refreshOnlineUsers(), 10000);
    return () => {
      window.clearInterval(hbTimer);
      window.clearInterval(pollTimer);
    };
  }, [authUser, username, refreshOnlineUsers]);

  const connectChainsSocket = useCallback(
    (onOpenAction?: (ws: WebSocket) => void) => {
      if (unmountedRef.current) return;
      const existing = wsRef.current;
      if (existing && existing.readyState === WebSocket.OPEN) {
        onOpenAction?.(existing);
        return;
      }
      if (existing && existing.readyState === WebSocket.CONNECTING) {
        const waitOpen = () => {
          onOpenAction?.(existing);
          existing.removeEventListener('open', waitOpen);
        };
        existing.addEventListener('open', waitOpen);
        return;
      }

      if (activeRoomCodeRef.current) {
        setConnectionState((prev) => (prev === 'reconnecting' ? 'reconnecting' : 'connecting'));
        engineRef.current?.setConnectionState('connecting');
      }

      const ws = new WebSocket(getWsUrl('/ws/chains-arena'));
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        ws.send(JSON.stringify({ type: 'chains_register', payload: { uid } }));
        if (activeRoomCodeRef.current && !onOpenAction) {
          ws.send(
            JSON.stringify({
              type: 'chains_room_join',
              payload: {
                uid,
                username,
                characterId: charIdRef.current,
                roomCode: activeRoomCodeRef.current,
              },
            })
          );
        } else {
          onOpenAction?.(ws);
        }
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { type?: string; payload?: unknown };
          if (msg.type === 'chains_room_state') {
            const payload = msg.payload as ChainsRoomStatePayload;
            activeRoomCodeRef.current = payload.roomCode;
            setRoomState(payload);
            setOnlineError(null);
            setConnectionState('connected');
            engineRef.current?.setConnectionState('connected');
            engineRef.current?.applyRoomState(payload);

            // Auto-send queued friend invite if room was just auto-created from Friends panel
            if (pendingInviteTargetRef.current) {
              const target = pendingInviteTargetRef.current;
              pendingInviteTargetRef.current = null;
              ws.send(
                JSON.stringify({
                  type: 'chains_room_invite',
                  payload: {
                    toUid: target.uid,
                    fromUsername: username,
                    roomCode: payload.roomCode,
                  },
                })
              );
            }

            if (pendingRoomJoinIntoPlayRef.current) {
              pendingRoomJoinIntoPlayRef.current = false;
              setShowOnline(false);
              setShowFriends(false);
              setPhase('playing');
            }

            if (payload.checkpointIndex > saveRef.current.highestCheckpointIndex) {
              const nextSave: ChainsSaveData = {
                ...saveRef.current,
                highestCheckpointIndex: payload.checkpointIndex,
                lastCheckpoint: {
                  checkpointIndex: payload.checkpointIndex,
                  biomeId:
                    CHAINS_BIOMES[Math.min(payload.checkpointIndex, CHAINS_BIOMES.length - 1)]
                      .id,
                  elapsedSec: 0,
                  savedAtIso: new Date().toISOString(),
                  roomCode: payload.roomCode,
                },
              };
              persistChainsSave(nextSave);
              setChainsSave(nextSave);
            }
          } else if (msg.type === 'chains_shatter') {
            const sh = msg.payload as { id?: string };
            if (sh.id) {
              engineRef.current?.applyRemoteShatter(sh.id);
            }
          } else if (msg.type === 'chains_room_invite') {
            const inv = msg.payload as IncomingChainsInvite;
            if (inv && inv.roomCode) {
              setIncomingInvite(inv);
            }
          } else if (msg.type === 'chains_room_invite_ack') {
            const ack = msg.payload as { toUid?: string; delivered?: boolean };
            if (ack.delivered) {
              setInviteFeedback(
                `تم إرسال دعوة الماب بنجاح! الغرفة: ${activeRoomCodeRef.current ?? ''}`
              );
            } else {
              setInviteFeedback(
                `الصديق غير متصل باللعبة حالياً — شاركه رمز الغرفة: ${activeRoomCodeRef.current ?? ''}`
              );
            }
            window.setTimeout(() => setInviteFeedback(null), 4500);
          } else if (msg.type === 'chains_room_error') {
            const err = msg.payload as { messageAr?: string };
            setOnlineError(err.messageAr ?? 'تعذر الانضمام إلى الغرفة.');
            pendingRoomJoinIntoPlayRef.current = false;
            pendingInviteTargetRef.current = null;
            if (!activeRoomCodeRef.current) {
              setConnectionState('offline');
              engineRef.current?.setConnectionState('offline');
            }
          }
        } catch {
          // ignore malformed frames
        }
      });

      ws.addEventListener('close', () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (unmountedRef.current) return;
        if (activeRoomCodeRef.current) {
          setConnectionState('reconnecting');
          engineRef.current?.setConnectionState('reconnecting');
          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = window.setTimeout(() => {
            connectChainsSocket();
          }, 2200);
        } else {
          setConnectionState('offline');
          engineRef.current?.setConnectionState('offline');
        }
      });
    },
    [uid, username]
  );

  // Establish persistent WS registration for real-time invites & subscribe gamepad
  useEffect(() => {
    const useNearby =
      isNearbyPlay ||
      (Boolean(autoJoinRoomCode?.startsWith('NB_')) && sharedMultiplayer.getSnapshot().nearbyActive);

    unmountedRef.current = false;
    if (useNearby && autoJoinRoomCode) {
      activeRoomCodeRef.current = autoJoinRoomCode;
      setConnectionState('connected');
      engineRef.current?.setConnectionState('connected');
    } else {
      connectChainsSocket((ws) => {
        if (autoJoinRoomCode) {
          pendingRoomJoinIntoPlayRef.current = true;
          ws.send(
            JSON.stringify({
              type: 'chains_room_join',
              payload: {
                uid,
                username,
                characterId: charIdRef.current,
                roomCode: autoJoinRoomCode.trim().toUpperCase(),
                allowCreateIfMissing: true,
              },
            })
          );
        }
      });
    }

    const nearbyPlayers = new Map<string, ChainsOnlinePlayerState>();
    const unsubNearby = useNearby
      ? sharedMultiplayer.subscribeNearbyPackets((pkt) => {
          if (pkt.gameId !== 'chains') return;
          if (pkt.kind === 'player_state' && pkt.data.player) {
            const snap = pkt.data.player as ChainsOnlinePlayerState;
            nearbyPlayers.set(snap.uid, snap);
            const payload: ChainsRoomStatePayload = {
              roomCode: autoJoinRoomCode || 'NB_CHAINS',
              hostUid: sharedMultiplayer.getSnapshot().currentRoom?.hostUid || uid,
              isPublic: false,
              maxPlayers: 4,
              checkpointIndex: roomStateRef.current?.checkpointIndex ?? saveRef.current.lastCheckpoint?.checkpointIndex ?? 0,
              status: roomStateRef.current?.status ?? 'active',
              teamRespawnSeq: roomStateRef.current?.teamRespawnSeq ?? 0,
              victoryAtMs: roomStateRef.current?.victoryAtMs ?? null,
              players: Array.from(nearbyPlayers.values()),
            };
            setRoomState(payload);
            engineRef.current?.setConnectionState('connected');
            engineRef.current?.applyRoomState(payload);
          } else if (pkt.kind === 'checkpoint' && typeof pkt.data.checkpointIndex === 'number') {
            const cpIdx = pkt.data.checkpointIndex;
            const prev = roomStateRef.current;
            if (prev && cpIdx > prev.checkpointIndex) {
              const next = { ...prev, checkpointIndex: cpIdx };
              setRoomState(next);
              engineRef.current?.applyRoomState(next);
            }
          } else if (pkt.kind === 'event' && pkt.data.eventType === 'shatter' && pkt.data.id) {
            engineRef.current?.applyRemoteShatter(String(pkt.data.id));
          } else if (pkt.kind === 'event' && pkt.data.eventType === 'team_respawn') {
            engineRef.current?.respawnAtActiveCheckpoint();
          }
        })
      : () => {};

    const unsubGamepad = gamepadManager.subscribe(() => {
      setControllerFamily(gamepadManager.getControllerFamily());
    });

    return () => {
      unmountedRef.current = true;
      unsubGamepad();
      unsubNearby();
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          if (activeRoomCodeRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'chains_room_leave', payload: {} }));
          }
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [connectChainsSocket, autoJoinRoomCode, isNearbyPlay, uid, username]);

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
        onVictory: (elapsedSec) => {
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
          void recordMatchResultOnline({
            gameId: 'chains',
            roomCode: activeRoomCodeRef.current || 'SOLO_CHAINS',
            mode: activeRoomCodeRef.current ? 'coop' : 'solo',
            won: true,
            participants: [
              { uid, displayName: username, playerId: playerId ?? undefined },
            ],
            summary: { elapsedSec: Math.max(0, Math.floor(elapsedSec)) },
          }).catch(() => {});
        },
        onPauseRequest: () => setShowPause(true),
        onSendPlayerState: (st) => {
          if (isNearbyPlay || autoJoinRoomCode?.startsWith('NB_')) {
            sharedMultiplayer.sendNearbyGamePacket('chains', 'player_state', {
              player: {
                uid,
                username,
                characterId: charIdRef.current,
                ...st,
              },
            });
            return;
          }
          sendWsPacket('chains_player_state', st);
        },
        onSendCheckpoint: (checkpointIndex) => {
          if (isNearbyPlay || autoJoinRoomCode?.startsWith('NB_')) {
            sharedMultiplayer.sendNearbyGamePacket('chains', 'checkpoint', { checkpointIndex });
            return;
          }
          sendWsPacket('chains_checkpoint', { checkpointIndex });
        },
        onSendTeamRespawn: () => {
          if (isNearbyPlay || autoJoinRoomCode?.startsWith('NB_')) {
            sharedMultiplayer.sendNearbyGamePacket('chains', 'event', { eventType: 'team_respawn' });
            return;
          }
          sendWsPacket('chains_team_respawn', {});
        },
        onSendShatter: (id) => {
          if (isNearbyPlay || autoJoinRoomCode?.startsWith('NB_')) {
            sharedMultiplayer.sendNearbyGamePacket('chains', 'event', { eventType: 'shatter', id });
            return;
          }
          sendWsPacket('chains_shatter', { id });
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
    engineRef.current?.setPaused(showPause || showOnline || showFriends || victorySec !== null);
  }, [showOnline, showFriends, showPause, victorySec]);

  const handleCreateRoom = (isPublic: boolean, maxPlayers: number, enterWorldOnReady = true) => {
    setOnlineError(null);
    pendingRoomJoinIntoPlayRef.current = enterWorldOnReady;
    connectChainsSocket((ws) => {
      ws.send(
        JSON.stringify({
          type: 'chains_room_create',
          payload: {
            uid,
            username,
            characterId: selectedCharacterId,
            isPublic,
            maxPlayers,
            checkpointIndex: chainsSave.lastCheckpoint?.checkpointIndex ?? 0,
          },
        })
      );
    });
  };

  const handleJoinRoom = (roomCode: string, allowCreateIfMissing = false) => {
    setOnlineError(null);
    pendingRoomJoinIntoPlayRef.current = true;
    connectChainsSocket((ws) => {
      ws.send(
        JSON.stringify({
          type: 'chains_room_join',
          payload: {
            uid,
            username,
            characterId: selectedCharacterId,
            roomCode: roomCode.trim().toUpperCase(),
            allowCreateIfMissing,
          },
        })
      );
    });
  };

  const handleAutoMatchmake = async () => {
    setOnlineError(null);
    try {
      const res = await apiFetch('/api/chains/matchmake', { method: 'POST' });
      const data = (await res.json()) as { roomCode?: string };
      if (data.roomCode) {
        handleJoinRoom(data.roomCode, true);
      }
    } catch {
      setOnlineError('تعذر الوصول إلى خادم البحث التلقائي حالياً.');
    }
  };

  const handleLeaveRoom = () => {
    activeRoomCodeRef.current = null;
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    sendWsPacket('chains_room_leave', {});
    setRoomState(null);
    setConnectionState('offline');
    engineRef.current?.setConnectionState('offline');
    engineRef.current?.applyRoomState(null);
  };

  const handleInviteFriendToMap = (friendUid: string, friendUsername = 'صديق') => {
    if (roomStateRef.current?.roomCode) {
      connectChainsSocket((ws) => {
        ws.send(
          JSON.stringify({
            type: 'chains_room_invite',
            payload: {
              toUid: friendUid,
              fromUsername: username,
              roomCode: roomStateRef.current?.roomCode,
            },
          })
        );
      });
    } else {
      pendingInviteTargetRef.current = { uid: friendUid, username: friendUsername };
      handleCreateRoom(false, 4, false);
    }
  };

  const handleAcceptInvite = (inv: IncomingChainsInvite) => {
    setIncomingInvite(null);
    handleJoinRoom(inv.roomCode, false);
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
          isSignedIn={Boolean(authUser)}
          selectedCharacterId={selectedCharacterId}
          settings={settings}
          chainsSave={chainsSave}
          friendsCount={friends.length}
          onlineFriendsCount={onlineFriendsCount}
          pendingRequestsCount={incomingRequests.length}
          incomingInvite={incomingInvite}
          activeRoomCode={roomState?.roomCode ?? null}
          activeRoomPlayersCount={roomState?.players.length ?? 0}
          onPlayResume={() => {
            setStartCheckpointOverride(null);
            setShowPause(false);
            setPhase('playing');
          }}
          onPlayFresh={() => {
            const resetSave: ChainsSaveData = { ...chainsSave, lastCheckpoint: null };
            persistChainsSave(resetSave);
            setChainsSave(resetSave);
            setStartCheckpointOverride(0);
            setShowPause(false);
            setPhase('playing');
          }}
          onOpenMultiplayer={() => setShowOnline(true)}
          onOpenFriends={() => {
            void refreshOnlineUsers();
            setShowFriends(true);
          }}
          onOpenSettings={() => setShowPause(true)}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={() => setIncomingInvite(null)}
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

          {/* Quick Friends button floating next to HUD top bar when in play */}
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

          {/* Incoming invite banner during active play */}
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
                onClick={() => setIncomingInvite(null)}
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

      {/* Online Multiplayer Drawer */}
      {showOnline && (
        <ChainsOnlineModal
          uid={uid}
          username={username}
          connectionState={connectionState}
          roomState={roomState}
          errorMsg={onlineError}
          friends={friends.map((f) => ({ uid: f.uid, username: f.username }))}
          onCreateRoom={(pub, maxP) => handleCreateRoom(pub, maxP, true)}
          onJoinRoom={(code) => handleJoinRoom(code)}
          onAutoMatchmake={() => void handleAutoMatchmake()}
          onLeaveRoom={handleLeaveRoom}
          onInviteFriend={(fUid) => handleInviteFriendToMap(fUid)}
          onClose={() => setShowOnline(false)}
        />
      )}

      {/* Guest Friends & Map Invite Modal */}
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
          onBootstrapSession={onBootstrapSession}
          onSaveUsername={onSaveUsername}
          onRefreshOnline={() => void refreshOnlineUsers()}
          onInviteFriendToMap={handleInviteFriendToMap}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={() => setIncomingInvite(null)}
          onClose={() => setShowFriends(false)}
        />
      )}

      {/* Settings / Pause Modal (works cleanly from both Menu and Gameplay) */}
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
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-sm font-black text-emerald-300 tabular-nums">
              زمن الرحلة: {Math.floor(victorySec / 60)}:{String(victorySec % 60).padStart(2, '0')}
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
