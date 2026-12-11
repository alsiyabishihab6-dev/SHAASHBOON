import React, { useEffect, useRef, useState } from 'react';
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
import { ChainsMenuView } from './ChainsMenuView';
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
  const activeRoomCodeRef = useRef<string | null>(autoJoinRoomCode ?? null);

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

  const [playerId, setPlayerId] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendWithAvatar[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FpsFriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FpsFriendRequest[]>([]);
  const [nearbyUsers, setNearbyUsers] = useState<OnlineUserPresence[]>([]);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);

  const saveRef = useRef(chainsSave);
  saveRef.current = chainsSave;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const charIdRef = useRef(selectedCharacterId);
  charIdRef.current = selectedCharacterId;
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;
  const nearbyPlayersRef = useRef(new Map<string, ChainsOnlinePlayerState>());

  // Local Friends & Requests + Immutable Player ID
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

  // Subscribe to offline Nearby Bluetooth controller & Gamepad
  useEffect(() => {
    sharedMultiplayer.setCurrentGame('chains');

    const unsubMp = sharedMultiplayer.subscribe((snap) => {
      setOnlineError(snap.lastError);
      setNearbyUsers(
        snap.onlineUsers.map((u) => ({
          uid: u.uid,
          username: u.displayName,
          status: u.status,
          roomCode: u.roomCode,
        }))
      );

      const activeNearbyRoom =
        snap.nearbyActive && snap.currentRoom?.gameId === 'chains' ? snap.currentRoom : null;

      if (activeNearbyRoom) {
        activeRoomCodeRef.current = activeNearbyRoom.roomCode;
        setConnectionState('connected');
        engineRef.current?.setConnectionState('connected');

        const startCp = saveRef.current.lastCheckpoint?.checkpointIndex ?? 0;
        const players: ChainsOnlinePlayerState[] = activeNearbyRoom.participants.map(
          (p, idx) => {
            const existing = nearbyPlayersRef.current.get(p.uid);
            if (existing) {
              return { ...existing, slotIndex: idx, username: p.displayName };
            }
            return {
              uid: p.uid,
              username: p.displayName,
              characterId: p.avatarId || 'mc_flame_hood',
              slotIndex: idx,
              x: idx * 1.4,
              y: 1.5,
              z: 0,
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
            };
          }
        );

        const nextPayload: ChainsRoomStatePayload = {
          roomCode: activeNearbyRoom.roomCode,
          hostUid: activeNearbyRoom.hostUid,
          isPublic: false,
          maxPlayers: activeNearbyRoom.maxPlayers,
          checkpointIndex: roomStateRef.current?.checkpointIndex ?? startCp,
          status: 'active',
          teamRespawnSeq: roomStateRef.current?.teamRespawnSeq ?? 0,
          victoryAtMs: roomStateRef.current?.victoryAtMs ?? null,
          players,
        };
        setRoomState(nextPayload);
        engineRef.current?.applyRoomState(nextPayload);

        if (
          snap.lastMatchLaunch &&
          snap.lastMatchLaunch.gameId === 'chains' &&
          phaseRef.current !== 'playing'
        ) {
          setShowOnline(false);
          setShowFriends(false);
          setPhase('playing');
          sharedMultiplayer.clearLaunch();
        }
      } else if (!isNearbyPlay && !autoJoinRoomCode) {
        activeRoomCodeRef.current = null;
        setRoomState(null);
        setConnectionState('offline');
        engineRef.current?.setConnectionState('offline');
        engineRef.current?.applyRoomState(null);
      }
    });

    const unsubNearby = sharedMultiplayer.subscribeNearbyPackets((pkt) => {
      if (pkt.gameId !== 'chains') return;
      if (pkt.kind === 'player_state' && pkt.data.player) {
        const playerSnap = pkt.data.player as ChainsOnlinePlayerState;
        nearbyPlayersRef.current.set(playerSnap.uid, playerSnap);
        const curRoom = roomStateRef.current;
        const payload: ChainsRoomStatePayload = {
          roomCode: curRoom?.roomCode || activeRoomCodeRef.current || 'NB_CHAINS',
          hostUid: sharedMultiplayer.getSnapshot().currentRoom?.hostUid || uid,
          isPublic: false,
          maxPlayers: 4,
          checkpointIndex:
            curRoom?.checkpointIndex ?? saveRef.current.lastCheckpoint?.checkpointIndex ?? 0,
          status: curRoom?.status ?? 'active',
          teamRespawnSeq: curRoom?.teamRespawnSeq ?? 0,
          victoryAtMs: curRoom?.victoryAtMs ?? null,
          players: Array.from(nearbyPlayersRef.current.values()),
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
    });

    const unsubGamepad = gamepadManager.subscribe(() => {
      setControllerFamily(gamepadManager.getControllerFamily());
    });

    return () => {
      unsubMp();
      unsubNearby();
      unsubGamepad();
      sharedMultiplayer.setCurrentGame('hub');
    };
  }, [autoJoinRoomCode, isNearbyPlay, uid]);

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

    const isNearbyActiveNow = () =>
      Boolean(
        isNearbyPlay ||
          activeRoomCodeRef.current ||
          sharedMultiplayer.getSnapshot().nearbyActive
      );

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
            mode: activeRoomCodeRef.current ? 'nearby_coop' : 'solo',
            won: true,
            participants: [
              { uid, displayName: username, playerId: playerId ?? undefined },
            ],
            summary: { elapsedSec: Math.max(0, Math.floor(elapsedSec)) },
          }).catch(() => {});
        },
        onPauseRequest: () => setShowPause(true),
        onSendPlayerState: (st) => {
          if (!isNearbyActiveNow()) return;
          sharedMultiplayer.sendNearbyGamePacket('chains', 'player_state', {
            player: {
              uid,
              username,
              characterId: charIdRef.current,
              ...st,
            },
          });
        },
        onSendCheckpoint: (checkpointIndex) => {
          if (!isNearbyActiveNow()) return;
          sharedMultiplayer.sendNearbyGamePacket('chains', 'checkpoint', { checkpointIndex });
        },
        onSendTeamRespawn: () => {
          if (!isNearbyActiveNow()) return;
          sharedMultiplayer.sendNearbyGamePacket('chains', 'event', { eventType: 'team_respawn' });
        },
        onSendShatter: (id) => {
          if (!isNearbyActiveNow()) return;
          sharedMultiplayer.sendNearbyGamePacket('chains', 'event', { eventType: 'shatter', id });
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

  const handleLeaveRoom = () => {
    activeRoomCodeRef.current = null;
    nearbyPlayersRef.current.clear();
    sharedMultiplayer.leaveRoom();
    setRoomState(null);
    setConnectionState('offline');
    engineRef.current?.setConnectionState('offline');
    engineRef.current?.applyRoomState(null);
  };

  const handleStartNearbyMatch = () => {
    const snap = sharedMultiplayer.getSnapshot();
    if (snap.currentRoom && snap.currentRoom.hostUid === uid) {
      sharedMultiplayer.startMatch();
    }
    setShowOnline(false);
    setShowFriends(false);
    setPhase('playing');
  };

  const handleInviteFriendToMap = (_friendUid: string, friendUsername = 'صديق') => {
    setInviteFeedback(
      `للعب مع ${friendUsername} في سلاسل شعشبون بدون إنترنت، افتح «اللعب الجماعي القريب» وأنشئ غرفة بلوتوث قريبة.`
    );
    window.setTimeout(() => setInviteFeedback(null), 5000);
  };

  const nearbyMap = new Set(nearbyUsers.map((u) => u.uid));
  const nearbyFriendsCount = friends.filter((f) => nearbyMap.has(f.uid)).length;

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
          onlineFriendsCount={nearbyFriendsCount}
          pendingRequestsCount={incomingRequests.length}
          incomingInvite={null}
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
            void sharedMultiplayer.refreshNearbyCapabilities();
            setShowFriends(true);
          }}
          onOpenSettings={() => setShowPause(true)}
          onAcceptInvite={() => {}}
          onDeclineInvite={() => {}}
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

          {/* Quick Friends button floating next to HUD */}
          <div dir="rtl" className="absolute bottom-3 right-3 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void sharedMultiplayer.refreshNearbyCapabilities();
                setShowFriends(true);
              }}
              className="flex items-center gap-1.5 bg-slate-950/90 hover:bg-slate-800 border border-sky-500/60 text-sky-200 font-black text-xs px-3 py-2 rounded-xl shadow-lg cursor-pointer"
            >
              <Users className="w-4 h-4 text-sky-400" />
              <span>الأصدقاء ({friends.length})</span>
            </button>
          </div>

          {checkpointToast && (
            <div
              dir="rtl"
              className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/92 border-2 border-emerald-400 text-emerald-100 font-black text-sm px-5 py-2.5 rounded-2xl shadow-2xl"
            >
              تم الحفظ الجماعي: {checkpointToast}
            </div>
          )}
        </>
      )}

      {/* Nearby Multiplayer Drawer */}
      {showOnline && (
        <ChainsOnlineModal
          uid={uid}
          username={username}
          connectionState={connectionState}
          roomState={roomState}
          errorMsg={onlineError}
          friends={friends.map((f) => ({ uid: f.uid, username: f.username }))}
          onLeaveRoom={handleLeaveRoom}
          onStartNearbyMatch={handleStartNearbyMatch}
          onClose={() => setShowOnline(false)}
        />
      )}

      {/* Guest Friends Modal */}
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
          onlineUsers={nearbyUsers}
          activeRoomCode={roomState?.roomCode ?? null}
          incomingInvite={null}
          inviteFeedback={inviteFeedback}
          onBootstrapSession={onBootstrapSession}
          onSaveUsername={onSaveUsername}
          onRefreshOnline={() => void sharedMultiplayer.refreshNearbyCapabilities()}
          onInviteFriendToMap={handleInviteFriendToMap}
          onAcceptInvite={() => {}}
          onDeclineInvite={() => {}}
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
