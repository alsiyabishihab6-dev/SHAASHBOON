import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Crown, LogOut, RotateCcw, Skull, Swords, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import { Shaashboon25DHost } from './game/platformer25d/Shaashboon25DHost';
import { CHARACTERS, getCharacterById, registerNewCharacter } from './game/characters/characterRegistry';
import { soundEngine } from './game/audio/soundEngine';
import { jafaritoAudio } from './game/jafarito3d/jafaritoAudio';
import { gamepadManager } from './game/input/gamepadManager';
import { getWsUrl } from './game/network/serverUrl';
import {
  fetchCloudAccount,
  registerOrUpdateUsernameAndSave,
  registerWithUsername,
  signInWithUsername,
  signOutAccount,
  subscribeAuth,
  syncCloudProgress,
} from './game/firebase/firebaseClient';
import {
  createInitialSave,
  DEFAULT_FPS_PROFILE,
  evaluateAchievements,
  loadSaveData,
  persistSaveData,
} from './game/systems/saveSystem';
import {
  AchievementDef,
  CharacterDef,
  FpsGameMode,
  FpsMapId,
  FpsPlayerProfile,
  FpsWeaponId,
  GameScreen,
  GameSettings,
  HudSnapshot,
  OnlineBossDef,
  OnlineGameMode,
  OnlineRoomStatePayload,
  SaveData,
} from './game/types';
import { FpsMatchResult } from './game/fps3d/HarbShaashboonEngine';
import { invalidateCharacterHeadTexture } from './game/fps3d/textures3d';
import { TitleOverlay } from './components/TitleOverlay';
import { SplashScreen } from './components/SplashScreen';
import { LoadingOverlay } from './components/LoadingOverlay';
import { CharacterCreatorModal } from './components/CharacterCreatorModal';
import { HarbLobbyView } from './components/HarbLobbyView';
import { HarbShaashboonView } from './components/HarbShaashboonView';
import { GameHud } from './components/GameHud';
import { TouchControls } from './components/TouchControls';
import { LevelSelectModal } from './components/LevelSelectModal';
import { ShopModal } from './components/ShopModal';
import { OnlineModal } from './components/OnlineModal';
import { AchievementsModal } from './components/AchievementsModal';
import { SettingsModal } from './components/SettingsModal';
import { GameOverModal, PauseModal, VictoryModal } from './components/GameModals';
import { JafaritoApp } from './components/jafarito/JafaritoApp';
import { ChainsGameView } from './components/chains/ChainsGameView';
import { OfflineIndicator } from './components/PWAInstallButton';

type MenuDrawer =
  | 'none'
  | 'levels'
  | 'shop_select'
  | 'shop_buy'
  | 'online'
  | 'achievements'
  | 'settings';

const INITIAL_HUD: HudSnapshot = {
  levelId: 1,
  levelNameAr: 'غابة البداية الخضراء',
  world: 'forest',
  hearts: 3,
  maxHearts: 3,
  coinsCollected: 0,
  totalLevelCoins: 14,
  secretsFound: 0,
  totalSecrets: 2,
  elapsedSec: 0,
  abilityCooldownRatio: 0,
  abilityActive: false,
  checkpointIndex: 0,
  totalCheckpoints: 2,
  distanceProgress: 0,
  animState: 'idle',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Shaashboon25DHost | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const onlineRewardClaimedRef = useRef<boolean>(false);

  const [showSplash, setShowSplash] = useState(true);
  const [splashVariant, setSplashVariant] = useState<'main' | 'harb'>('main');
  const [loadingState, setLoadingState] = useState<{ message: string; subtitle?: string } | null>(null);
  const loadingTimerRef = useRef<number | null>(null);
  const [showCreator, setShowCreator] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<CharacterDef | null>(null);
  const [customCharVersion, setCustomCharVersion] = useState(0);
  const [harbSession, setHarbSession] = useState<{
    mode: FpsGameMode;
    mapId: FpsMapId;
    roomCode: string;
    wmPlayerWeapon: FpsWeaponId;
    customDurationSec?: number;
    customNoBots?: boolean;
    preferredTeam?: 'blue' | 'red';
  }>({
    mode: 'battle_royale',
    mapId: 'volcanic_fortress',
    roomCode: 'PUB_BATTLE_ROYALE',
    wmPlayerWeapon: 'm416',
  });

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<GameScreen>('menu');
  const screenRef = useRef<GameScreen>(screen);
  screenRef.current = screen;

  const [drawer, setDrawer] = useState<MenuDrawer>('none');
  const drawerRef = useRef<MenuDrawer>(drawer);
  drawerRef.current = drawer;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [victoryInfo, setVictoryInfo] = useState<{
    levelId: number;
    coinsEarned: number;
    rewardCoins: number;
    stars: number;
    elapsedSec: number;
  } | null>(null);
  const [toastAch, setToastAch] = useState<AchievementDef | null>(null);
  const [isCoarsePointer, setIsCoarsePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  });
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  // PlayStation DualSense / DualShock 4 status
  const [psControllerName, setPsControllerName] = useState<string | null>(null);

  // Firebase Auth & Cloud Username State (Offline plays without login; Online requires Auth + Username)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;

  const [onlineUsername, setOnlineUsername] = useState<string | null>(null);
  const onlineUsernameRef = useRef<string | null>(null);
  onlineUsernameRef.current = onlineUsername;

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [onlineInitialTab, setOnlineInitialTab] = useState<'arena' | 'friends'>('arena');

  // Online Boss Room State
  const [onlineRoomState, setOnlineRoomState] = useState<OnlineRoomStatePayload | null>(null);

  const commitSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const updated = updater(prev);
      const { save: evaluated, newlyUnlocked } = evaluateAchievements(updated);
      persistSaveData(evaluated);

      if (newlyUnlocked.length > 0) {
        setToastAch(newlyUnlocked[0]);
        window.setTimeout(() => setToastAch(null), 3500);
      }

      // Sync to Firestore seamlessly when signed in with username
      const u = authUserRef.current;
      const uname = onlineUsernameRef.current;
      if (u && uname) {
        void syncCloudProgress(u, uname, evaluated).catch(() => {});
      }

      return evaluated;
    });
  }, []);

  // Subscribe to unified Firebase Auth state across all games
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setAuthUser(user);
      if (!user) {
        setOnlineUsername(null);
        return;
      }
      setAuthError(null);
      try {
        const cloud = await fetchCloudAccount(user.uid);
        if (cloud && cloud.username) {
          setOnlineUsername(cloud.username);
          commitSave((prev) => {
            const validIds = new Set(CHARACTERS.map((c) => c.id));
            return {
              ...prev,
              coins: Math.max(prev.coins, cloud.coins),
              highestUnlockedLevel: Math.max(prev.highestUnlockedLevel, cloud.highestUnlockedLevel),
              purchasedCharacters: Array.from(
                new Set([
                  ...prev.purchasedCharacters.filter((id) => validIds.has(id)),
                  ...(cloud.purchasedCharacters || []).filter((id) => validIds.has(id)),
                ])
              ),
              totalEnemiesDefeated: Math.max(prev.totalEnemiesDefeated, cloud.totalEnemiesDefeated || 0),
              totalBossesDefeated: Math.max(prev.totalBossesDefeated ?? 0, cloud.totalBossesDefeated || 0),
              totalSecretsFound: Math.max(prev.totalSecretsFound, cloud.totalSecretsFound || 0),
              googleProfile: {
                connected: true,
                playerName: cloud.username,
                lastSyncedAt: new Date().toISOString(),
              },
            };
          });
        } else if (user.displayName && user.displayName.trim().length >= 2) {
          const ensured = await registerOrUpdateUsernameAndSave(
            user,
            user.displayName.trim().slice(0, 24),
            saveRef.current
          );
          setOnlineUsername(ensured.username);
        }
      } catch {
        // Cloud account sync deferred until user completes profile
      }
    });
    return unsub;
  }, [commitSave]);

  // Subscribe to PlayStation Gamepad Plug-and-Play
  useEffect(() => {
    return gamepadManager.subscribe((connected, name) => {
      setPsControllerName(connected ? name : null);
    });
  }, []);

  // Sync audio settings on mount and change
  useEffect(() => {
    soundEngine.applySettings(save.settings);
    engineRef.current?.updateSettings(save.settings);
  }, [save.settings]);

  // Guarantee zero Shaashboon theme song ever plays while inside Jafarito
  useEffect(() => {
    if (screen === 'jafarito_app') {
      soundEngine.hardStopMusic();
    }
  }, [screen]);

  // Detect touch capability dynamically & force horizontal Landscape orientation on phones/tablets
  const tryLockLandscape = useCallback(() => {
    try {
      const ori = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (ori && typeof ori.lock === 'function') {
        void ori.lock('landscape').catch(() => {});
      }
    } catch {
      // Orientation lock API may require fullscreen or Android WebView; CSS rotation handles fallback automatically
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const onChange = () => {
      setIsCoarsePointer(mq?.matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0);
    };
    mq?.addEventListener?.('change', onChange);

    tryLockLandscape();

    const syncOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    syncOrientation();
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);

    return () => {
      mq?.removeEventListener?.('change', onChange);
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, [tryLockLandscape]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 60);
    return () => window.clearTimeout(t);
  }, [isPortrait]);

  const togglePause = useCallback(() => {
    if (screenRef.current === 'playing') {
      soundEngine.playUiClick();
      engineRef.current?.setPaused(true);
      setScreen('paused');
    } else if (screenRef.current === 'paused') {
      soundEngine.playUiClick();
      engineRef.current?.setPaused(false);
      setScreen('playing');
    }
  }, []);

  // Initialize 2.5D Three.js Game Host once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new Shaashboon25DHost(
      mount,
      saveRef.current.selectedCharacterId,
      saveRef.current.settings,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onEnemyDefeated: () => {
          commitSave((prev) => ({
            ...prev,
            totalEnemiesDefeated: prev.totalEnemiesDefeated + 1,
          }));
        },
        onBossDefeated: () => {
          commitSave((prev) => ({
            ...prev,
            totalBossesDefeated: (prev.totalBossesDefeated ?? 0) + 1,
          }));
        },
        onPauseToggle: () => {
          togglePause();
        },
        onLevelComplete: (res) => {
          soundEngine.stopMusic();
          setVictoryInfo({
            levelId: res.levelId,
            coinsEarned: res.coinsCollected,
            rewardCoins: res.rewardCoins,
            stars: res.stars,
            elapsedSec: res.elapsedSec,
          });
          commitSave((prev) => {
            const existing = prev.completedLevels[res.levelId];
            const bestCoins = Math.max(existing?.bestCoins ?? 0, res.coinsCollected);
            const bestTimeSec = existing?.bestTimeSec
              ? Math.min(existing.bestTimeSec, res.elapsedSec)
              : res.elapsedSec;
            const stars = Math.max(existing?.stars ?? 0, res.stars);
            const nextUnlocked = Math.min(100, Math.max(prev.highestUnlockedLevel, res.levelId + 1));

            return {
              ...prev,
              coins: prev.coins + res.coinsCollected + res.rewardCoins,
              highestUnlockedLevel: nextUnlocked,
              totalSecretsFound: prev.totalSecretsFound + res.secretsFound,
              completedLevels: {
                ...prev.completedLevels,
                [res.levelId]: {
                  completed: true,
                  bestCoins,
                  totalCoins: res.totalCoins,
                  bestTimeSec,
                  stars,
                },
              },
            };
          });
          setScreen(res.levelId >= 100 ? 'level100' : 'victory');
        },
        onGameOver: () => {
          setScreen('gameover');
        },
      }
    );

    engineRef.current = engine;

    return () => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }
      soundEngine.stopMusic();
      wsRef.current?.close();
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitSave, togglePause]);

  const runWithLoading = useCallback(
    (message: string, subtitle: string, action: () => void, durationMs = 650) => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
      setLoadingState({ message, subtitle });
      loadingTimerRef.current = window.setTimeout(() => {
        loadingTimerRef.current = null;
        action();
        setLoadingState(null);
      }, durationMs);
    },
    []
  );

  const closeOnlineSocket = useCallback(() => {
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'leave_room', payload: {} }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    setOnlineRoomState(null);
  }, []);

  const startLevel = useCallback(
    (levelId: number) => {
      closeOnlineSocket();
      soundEngine.unlock();
      soundEngine.playUiClick();
      setDrawer('none');
      setVictoryInfo(null);
      runWithLoading('جاري تحميل المرحلة...', `المرحلة ${levelId}`, () => {
        setScreen('playing');
        engineRef.current?.startLevel(levelId);
        soundEngine.startMusic('play');
      });
    },
    [closeOnlineSocket, runWithLoading]
  );

  const goMainMenu = useCallback(() => {
    closeOnlineSocket();
    soundEngine.playUiClick();
    setDrawer('none');
    setVictoryInfo(null);
    setScreen('menu');
    engineRef.current?.showMainMenu();
    soundEngine.startMusic('menu');
  }, [closeOnlineSocket]);

  const startOnlineBattle = useCallback(
    (roomCode: string, mode: OnlineGameMode, boss: OnlineBossDef) => {
      const user = authUserRef.current;
      const uname = onlineUsernameRef.current;
      if (!user || !uname) return;

      closeOnlineSocket();
      soundEngine.unlock();
      soundEngine.playUiClick();
      setDrawer('none');
      onlineRewardClaimedRef.current = false;

      const ws = new WebSocket(getWsUrl('/ws/boss-arena'));
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            type: 'join_room',
            payload: {
              roomCode,
              mode,
              bossId: boss.id,
              uid: user.uid,
              username: uname,
              characterId: saveRef.current.selectedCharacterId,
            },
          })
        );
      });

      ws.addEventListener('message', (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as {
            type?: string;
            payload?: OnlineRoomStatePayload;
          };
          if (parsed.type === 'room_state' && parsed.payload) {
            const st = parsed.payload;
            setOnlineRoomState(st);
            engineRef.current?.updateOnlineArenaState(st);

            if (st.status === 'victory' && !onlineRewardClaimedRef.current) {
              onlineRewardClaimedRef.current = true;
              const me = st.players.find((pl) => pl.id === user.uid);
              const didWin = st.mode === 'coop_boss' || (me && st.winnerTeam === me.team);
              if (didWin) {
                soundEngine.playVictory();
                commitSave((prev) => ({
                  ...prev,
                  coins: prev.coins + st.rewardCoins,
                  totalBossesDefeated:
                    st.mode === 'coop_boss'
                      ? (prev.totalBossesDefeated ?? 0) + 1
                      : prev.totalBossesDefeated ?? 0,
                }));
              }
            }
          }
        } catch {
          // ignore malformed messages
        }
      });

      const pvpArenaBiome = mode === '1v1' ? 'islands' : mode === '2v2' ? 'castles' : boss.biome;
      const modeTitle =
        mode === '1v1' ? 'مواجهة 1 ضد 1' : mode === '2v2' ? 'تحدي فرق 2 ضد 2' : boss.nameAr;

      setScreen('online_arena');
      engineRef.current?.startOnlineBoss({
        localUid: user.uid,
        localUsername: uname,
        mode,
        biome: pvpArenaBiome,
        bossNameAr: modeTitle,
        callbacks: {
          onHudUpdate: (snapshot) => setHud(snapshot),
          onPlayerStateUpdate: (st) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'player_state',
                  payload: { ...st, characterId: saveRef.current.selectedCharacterId },
                })
              );
            }
          },
          onAttackBoss: (damage) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'attack_boss', payload: { damage } }));
            }
          },
          onPlayerHurt: (damage) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'player_hurt', payload: { damage } }));
            }
          },
          onFireShot: (shot) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'fire_shot', payload: shot }));
            }
          },
          onMeleeHit: (targetId, damage) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'melee_hit', payload: { targetId, damage } }));
            }
          },
        },
      });
      soundEngine.startMusic('play');
    },
    [closeOnlineSocket, commitSave]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (showCreator) {
          setShowCreator(false);
          setEditingCharacter(null);
          return;
        }
        if (drawerRef.current !== 'none') {
          setDrawer('none');
          return;
        }
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          togglePause();
        } else if (screenRef.current === 'online_arena' || screenRef.current === 'fps_lobby') {
          goMainMenu();
        }
      } else if (
        (e.code === 'Enter' || e.code === 'Space') &&
        screenRef.current === 'menu' &&
        drawerRef.current === 'none' &&
        !showSplash &&
        !showCreator
      ) {
        e.preventDefault();
        startLevel(saveRef.current.highestUnlockedLevel);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goMainMenu, showCreator, showSplash, startLevel, togglePause]);

  const handleToggleMusic = () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    commitSave((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        musicEnabled: !prev.settings.musicEnabled,
      },
    }));
  };

  const handleSelectCharacter = (charId: string) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    commitSave((prev) => ({
      ...prev,
      selectedCharacterId: charId,
    }));
    engineRef.current?.setSelectedCharacter(charId);
  };

  const handleBuyCharacter = (charId: string) => {
    soundEngine.unlock();
    const ch = CHARACTERS.find((c) => c.id === charId);
    if (!ch) return;
    if (
      save.highestUnlockedLevel < ch.unlockLevel ||
      save.coins < ch.price ||
      save.purchasedCharacters.includes(ch.id)
    ) {
      return;
    }
    soundEngine.playPurchase();
    commitSave((prev) => ({
      ...prev,
      coins: prev.coins - ch.price,
      purchasedCharacters: [...prev.purchasedCharacters, ch.id],
      selectedCharacterId: ch.id,
    }));
    engineRef.current?.setSelectedCharacter(ch.id);
  };

  const handleLoginWithUsername = async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { account } = await signInWithUsername(username, password, saveRef.current);
      setOnlineUsername(account.username);
      commitSave((prev) => ({
        ...prev,
        googleProfile: {
          connected: true,
          playerName: account.username,
          lastSyncedAt: new Date().toISOString(),
        },
      }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterWithUsername = async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { account } = await registerWithUsername(username, password, saveRef.current);
      setOnlineUsername(account.username);
      commitSave((prev) => ({
        ...prev,
        googleProfile: {
          connected: true,
          playerName: account.username,
          lastSyncedAt: new Date().toISOString(),
        },
      }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تعذر إنشاء الحساب الجديد.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveUsername = async (name: string) => {
    if (!authUser) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const account = await registerOrUpdateUsernameAndSave(authUser, name, saveRef.current);
      setOnlineUsername(account.username);
      commitSave((prev) => ({
        ...prev,
        googleProfile: {
          connected: true,
          playerName: account.username,
          lastSyncedAt: new Date().toISOString(),
        },
      }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تعذر حفظ اسم المستخدم.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutAccount();
      setOnlineUsername(null);
      commitSave((prev) => ({
        ...prev,
        googleProfile: {
          ...prev.googleProfile,
          connected: false,
        },
      }));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateSettings = (next: GameSettings) => {
    commitSave((prev) => ({
      ...prev,
      settings: next,
    }));
  };

  const handleResetProgress = () => {
    const fresh = createInitialSave();
    persistSaveData(fresh);
    setSave(fresh);
    engineRef.current?.setSelectedCharacter(fresh.selectedCharacterId);
  };

  const handleSaveCustomCharacter = (charDef: CharacterDef) => {
    soundEngine.unlock();
    soundEngine.playPurchase();
    invalidateCharacterHeadTexture(charDef.id);
    registerNewCharacter(charDef);
    commitSave((prev) => {
      const existingList = prev.customCharacters ?? [];
      const exists = existingList.some((c) => c.id === charDef.id);
      const nextCustom = exists
        ? existingList.map((c) => (c.id === charDef.id ? charDef : c))
        : [...existingList, charDef];
      return {
        ...prev,
        customCharacters: nextCustom,
        unlockedCharacters: Array.from(new Set([...prev.unlockedCharacters, charDef.id])),
        purchasedCharacters: Array.from(new Set([...prev.purchasedCharacters, charDef.id])),
        selectedCharacterId: charDef.id,
      };
    });
    engineRef.current?.setSelectedCharacter(charDef.id, true);
    setCustomCharVersion((v) => v + 1);
    setEditingCharacter(null);
    setShowCreator(false);
  };

  const handleDeleteCustomCharacter = (charId: string) => {
    soundEngine.playUiClick();
    const idx = CHARACTERS.findIndex((c) => c.id === charId && c.isCustom);
    if (idx >= 0) CHARACTERS.splice(idx, 1);
    commitSave((prev) => ({
      ...prev,
      customCharacters: (prev.customCharacters ?? []).filter((c) => c.id !== charId),
      unlockedCharacters: prev.unlockedCharacters.filter((id) => id !== charId),
      purchasedCharacters: prev.purchasedCharacters.filter((id) => id !== charId),
      selectedCharacterId:
        prev.selectedCharacterId === charId ? 'mc_flame_hood' : prev.selectedCharacterId,
    }));
    if (saveRef.current.selectedCharacterId === charId) {
      engineRef.current?.setSelectedCharacter('mc_flame_hood');
    }
  };

  const handleOpenHarbShaashboon = () => {
    closeOnlineSocket();
    soundEngine.unlock();
    soundEngine.playUiClick();
    setDrawer('none');
    setSplashVariant('harb');
    setShowSplash(true);
  };

  const handleOpenJafarito = () => {
    closeOnlineSocket();
    soundEngine.hardStopMusic();
    jafaritoAudio.applySettings(saveRef.current.settings);
    jafaritoAudio.unlock();
    jafaritoAudio.startAmbience('menu');
    setDrawer('none');
    setShowSplash(false);
    engineRef.current?.setPaused(true);
    setScreen('jafarito_app');
  };

  const handleOpenChains = () => {
    closeOnlineSocket();
    soundEngine.hardStopMusic();
    setDrawer('none');
    setShowSplash(false);
    engineRef.current?.setPaused(true);
    setScreen('chains_3d');
  };

  const handleUpdateFpsProfile = (updater: (prev: FpsPlayerProfile) => FpsPlayerProfile) => {
    commitSave((prev) => ({
      ...prev,
      fpsProfile: updater(prev.fpsProfile ?? DEFAULT_FPS_PROFILE),
    }));
  };

  const handleSelectAccountAvatar = (avatarId: string) => {
    soundEngine.playUiClick();
    commitSave((prev) => ({
      ...prev,
      accountAvatarId: avatarId,
    }));
  };

  const handleDeductRp = (amount: number) => {
    handleUpdateFpsProfile((fp) => ({
      ...fp,
      rankPoints: Math.max(0, fp.rankPoints - Math.abs(amount)),
    }));
  };

  const handleFpsMatchResult = (res: FpsMatchResult) => {
    commitSave((prev) => {
      const fp = prev.fpsProfile ?? DEFAULT_FPS_PROFILE;
      const nextXp = fp.xp + res.xpEarned;
      const nextLevel = 1 + Math.floor(nextXp / 100);
      return {
        ...prev,
        coins: prev.coins + res.coinsEarned,
        fpsProfile: {
          ...fp,
          xp: nextXp,
          level: nextLevel,
          rankPoints: Math.max(0, fp.rankPoints + res.rpDelta),
          kills: fp.kills + res.kills,
          wins: fp.wins + (res.won ? 1 : 0),
        },
      };
    });
  };

  const selectedChar = getCharacterById(save.selectedCharacterId);
  const showTouch =
    save.settings.showTouchControls === 'always' ||
    (save.settings.showTouchControls === 'auto' && isCoarsePointer && !psControllerName);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none"
      style={
        isPortrait
          ? {
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100dvh',
              height: '100dvw',
              transform: 'rotate(90deg) translateY(-100%)',
              transformOrigin: 'top left',
            }
          : undefined
      }
      onPointerDown={() => {
        tryLockLandscape();
        if (screen === 'jafarito_app') {
          soundEngine.hardStopMusic();
          return;
        }
        soundEngine.unlock();
        if (screen === 'menu' && !showSplash && save.settings.musicEnabled) {
          soundEngine.startMusic('menu');
        }
      }}
    >
      {/* Pure Black Entry Splash Screen («شعشبون» or «حرب شعشبون») */}
      {showSplash && (
        <SplashScreen
          variant={splashVariant}
          onFinish={() => {
            soundEngine.unlock();
            setShowSplash(false);
            if (splashVariant === 'harb') {
              runWithLoading('جاري تجهيز لوبي حرب شعشبون...', 'تحميل الأسلحة والمقاتلين', () => {
                setScreen('fps_lobby');
                soundEngine.startMusic('menu');
              });
            }
          }}
        />
      )}

      {/* Isolated Phaser Canvas Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0" />

      {/* Title Screen */}
      {screen === 'menu' && (
        <TitleOverlay
          save={save}
          selectedCharacter={selectedChar}
          onlineUsername={onlineUsername}
          isSignedIn={Boolean(authUser)}
          psControllerName={psControllerName}
          onPlay={() => startLevel(save.highestUnlockedLevel)}
          onOpenLevels={() => {
            soundEngine.playUiClick();
            setDrawer('levels');
          }}
          onOpenShop={(tab) => {
            soundEngine.playUiClick();
            setDrawer(tab === 'shop' ? 'shop_buy' : 'shop_select');
          }}
          onOpenOnline={() => {
            soundEngine.playUiClick();
            setOnlineInitialTab('arena');
            setDrawer('online');
          }}
          onOpenFriends={() => {
            soundEngine.playUiClick();
            setOnlineInitialTab('friends');
            setDrawer('online');
          }}
          onOpenHarbShaashboon={handleOpenHarbShaashboon}
          onOpenJafarito={handleOpenJafarito}
          onOpenChains={handleOpenChains}
          onOpenAchievements={() => {
            soundEngine.playUiClick();
            setDrawer('achievements');
          }}
          onOpenSettings={() => {
            soundEngine.playUiClick();
            setDrawer('settings');
          }}
          onToggleMusic={handleToggleMusic}
        />
      )}

      {/* Active Gameplay HUD & Touch Controls (Campaign or Online Boss Arena) */}
      {(screen === 'playing' || screen === 'online_arena') && (
        <>
          <GameHud
            hud={hud}
            character={selectedChar}
            musicEnabled={save.settings.musicEnabled}
            psConnected={Boolean(psControllerName)}
            isOnlineMode={screen === 'online_arena'}
            onPause={screen === 'online_arena' ? goMainMenu : togglePause}
            onToggleMusic={handleToggleMusic}
          />
          <TouchControls
            visible={showTouch}
            character={selectedChar}
            hud={hud}
            psConnected={Boolean(psControllerName)}
            touchLayout={save.settings.touchLayout}
            onMoveHorizontal={(dir) => engineRef.current?.setTouchHorizontal(dir)}
            onSlideChange={(down) => engineRef.current?.setTouchSlide(down)}
            onJump={() => engineRef.current?.triggerJump()}
            onAbility={() => engineRef.current?.triggerAbility()}
          />
        </>
      )}

      {/* Online Arena Live Header (Boss HP or 1v1/2v2 Team Scoreboard + Waiting Banner) */}
      {screen === 'online_arena' && onlineRoomState && (
        <>
          <div className="pointer-events-none absolute top-14 sm:top-3 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-md bg-slate-950/92 border-2 border-rose-500/70 rounded-2xl px-3.5 py-2 shadow-2xl">
            <div className="flex items-center justify-between text-xs font-black mb-1 gap-2">
              <span className="text-rose-400 flex items-center gap-1 truncate">
                <Swords className="w-3.5 h-3.5 shrink-0" />
                {onlineRoomState.bossNameAr}
              </span>
              <span className="text-amber-300 tabular-nums shrink-0">
                غرفة {onlineRoomState.roomCode} ({onlineRoomState.players.length}/{onlineRoomState.maxPlayers})
              </span>
            </div>

            {onlineRoomState.mode === 'coop_boss' ? (
              <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
                <div
                  className="h-full bg-gradient-to-l from-rose-500 via-red-500 to-amber-400 transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (onlineRoomState.bossHp / Math.max(1, onlineRoomState.bossMaxHp)) * 100))}%`,
                  }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-[11px] font-black">
                <div className="bg-sky-950/80 border border-sky-400/50 rounded-xl px-2 py-1 text-sky-300">
                  الفريق الأزرق:{' '}
                  {onlineRoomState.players
                    .filter((p) => p.team === 'blue')
                    .map((p) => `${p.username} (${p.hp}%)`)
                    .join(' · ') || 'بانتظار لاعب'}
                </div>
                <div className="bg-rose-950/80 border border-rose-400/50 rounded-xl px-2 py-1 text-rose-300">
                  الفريق الأحمر:{' '}
                  {onlineRoomState.players
                    .filter((p) => p.team === 'red')
                    .map((p) => `${p.username} (${p.hp}%)`)
                    .join(' · ') || 'بانتظار منافس'}
                </div>
              </div>
            )}

            {onlineRoomState.status === 'waiting' && (
              <div className="mt-1.5 text-center text-[11px] font-black text-amber-300 bg-amber-500/15 border border-amber-400/40 rounded-lg py-1">
                بانتظار دخول المنافس للغرفة ({onlineRoomState.roomCode}) لبدء القتال الفعلي...
              </div>
            )}

            {onlineRoomState.mode === 'coop_boss' && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
                <span className="flex items-center gap-1 text-sky-300 font-bold">
                  <Users className="w-3 h-3" />
                  {onlineRoomState.players.length} مقاتلون:
                </span>
                {onlineRoomState.players.map((pl) => (
                  <span key={pl.id} className="bg-slate-900 border border-slate-700 rounded-md px-1.5 py-0.5 tabular-nums">
                    {pl.username} ({pl.damageDealt})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Victory / Defeat Overlay for Online 1v1, 2v2, and Co-op Boss */}
          {(onlineRoomState.status === 'victory' || onlineRoomState.status === 'defeat') && (() => {
            const me = onlineRoomState.players.find((pl) => pl.id === authUser?.uid);
            const didWin =
              onlineRoomState.status === 'victory' &&
              (onlineRoomState.mode === 'coop_boss' || (me && onlineRoomState.winnerTeam === me.team));
            return (
              <div className="absolute inset-0 bg-slate-950/88 z-40 flex items-center justify-center p-4">
                <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 w-full max-w-md text-center shadow-2xl space-y-4">
                  {didWin ? (
                    <>
                      <Crown className="w-12 h-12 text-amber-300 mx-auto" />
                      <h2 className="text-2xl font-black text-amber-300">
                        {onlineRoomState.mode === 'coop_boss'
                          ? `تم سحق ${onlineRoomState.bossNameAr}!`
                          : onlineRoomState.winnerTeam === 'blue'
                          ? 'فاز الفريق الأزرق!'
                          : 'فاز الفريق الأحمر!'}
                      </h2>
                      <p className="text-sm font-black text-emerald-300">
                        مكافأة الفوز: +{onlineRoomState.rewardCoins} عملة ذهبية
                      </p>
                    </>
                  ) : (
                    <>
                      <Skull className="w-12 h-12 text-rose-400 mx-auto" />
                      <h2 className="text-2xl font-black text-rose-400">
                        {onlineRoomState.mode === 'coop_boss'
                          ? 'سقط الأبطال أمام الزعيم!'
                          : 'خسرت الجولة — حاول مجدداً!'}
                      </h2>
                      <p className="text-xs text-slate-300">يمكنك طلب جولة إعادة فوراً مع نفس اللاعبين</p>
                    </>
                  )}

                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-1.5 text-xs">
                    {onlineRoomState.players.map((pl) => (
                      <div key={pl.id} className="flex items-center justify-between text-slate-200">
                        <span className="font-bold">
                          {pl.username}{' '}
                          {onlineRoomState.mode !== 'coop_boss' && (
                            <span className={pl.team === 'blue' ? 'text-sky-400' : 'text-rose-400'}>
                              ({pl.team === 'blue' ? 'أزرق' : 'أحمر'})
                            </span>
                          )}
                        </span>
                        <span className="text-amber-300 font-black tabular-nums">
                          ضرر: {pl.damageDealt}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => {
                        onlineRewardClaimedRef.current = false;
                        wsRef.current?.send(JSON.stringify({ type: 'restart_battle', payload: {} }));
                      }}
                      className="py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>جولة جديدة</span>
                    </button>
                    <button
                      onClick={goMainMenu}
                      className="py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>خروج للقائمة</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      )}

      {/* Campaign State Modals */}
      {screen === 'paused' && (
        <PauseModal
          levelId={hud.levelId}
          onResume={togglePause}
          onRestart={() => startLevel(hud.levelId)}
          onMainMenu={goMainMenu}
        />
      )}

      {(screen === 'victory' || screen === 'level100') && victoryInfo && (
        <VictoryModal
          levelId={victoryInfo.levelId}
          coinsEarned={victoryInfo.coinsEarned}
          rewardCoins={victoryInfo.rewardCoins}
          stars={victoryInfo.stars}
          elapsedSec={victoryInfo.elapsedSec}
          isLevel100={screen === 'level100'}
          onNextLevel={() => startLevel(Math.min(100, victoryInfo.levelId + 1))}
          onReplay={() => startLevel(victoryInfo.levelId)}
          onMainMenu={goMainMenu}
        />
      )}

      {screen === 'gameover' && (
        <GameOverModal
          levelId={hud.levelId}
          onRetry={() => startLevel(hud.levelId)}
          onMainMenu={goMainMenu}
        />
      )}

      {/* Menu Drawers */}
      {drawer === 'levels' && (
        <LevelSelectModal
          save={save}
          onSelectLevel={(lvl) => startLevel(lvl)}
          onClose={() => {
            soundEngine.playUiClick();
            setDrawer('none');
          }}
        />
      )}

      {(drawer === 'shop_select' || drawer === 'shop_buy') && (
        <ShopModal
          save={save}
          initialTab={drawer === 'shop_buy' ? 'shop' : 'select'}
          onSelectCharacter={handleSelectCharacter}
          onBuyCharacter={handleBuyCharacter}
          onOpenCreator={() => {
            soundEngine.playUiClick();
            setEditingCharacter(null);
            setShowCreator(true);
          }}
          onEditCustomCharacter={(charDef) => {
            soundEngine.playUiClick();
            setEditingCharacter(charDef);
            setShowCreator(true);
          }}
          onDeleteCustomCharacter={handleDeleteCustomCharacter}
          onClose={() => {
            soundEngine.playUiClick();
            setDrawer('none');
          }}
        />
      )}

      {showCreator && (
        <CharacterCreatorModal
          editingCharacter={editingCharacter}
          onSaveCharacter={handleSaveCustomCharacter}
          onClose={() => {
            soundEngine.playUiClick();
            setEditingCharacter(null);
            setShowCreator(false);
          }}
        />
      )}

      {screen === 'fps_lobby' && (
        <HarbLobbyView
          selectedCharacterId={save.selectedCharacterId}
          accountAvatarId={save.accountAvatarId ?? save.selectedCharacterId}
          characterVersion={customCharVersion}
          ownedCharacterIds={save.purchasedCharacters}
          coins={save.coins}
          fpsProfile={save.fpsProfile ?? DEFAULT_FPS_PROFILE}
          settings={save.settings}
          psConnected={Boolean(psControllerName)}
          isSignedIn={Boolean(authUser)}
          onlineUsername={onlineUsername}
          authUid={authUser?.uid ?? null}
          authBusy={authBusy}
          authError={authError}
          onLoginWithUsername={handleLoginWithUsername}
          onRegisterWithUsername={handleRegisterWithUsername}
          onSignOut={handleSignOut}
          onSaveUsername={handleSaveUsername}
          onSelectCharacter={handleSelectCharacter}
          onOpenCharacterCreator={() => {
            setEditingCharacter(null);
            setShowCreator(true);
          }}
          onEditCustomCharacter={(charDef) => {
            setEditingCharacter(charDef);
            setShowCreator(true);
          }}
          onUpdateFpsProfile={handleUpdateFpsProfile}
          onUpdateSettings={handleUpdateSettings}
          onStartMatch={(opts) => {
            runWithLoading('جاري الدخول إلى ساحة المعركة...', 'تجهيز الخريطة والمقاتلين', () => {
              setHarbSession(opts);
              setScreen('fps_3d');
              soundEngine.startMusic('play');
            });
          }}
          onExitTo2D={() =>
            runWithLoading('جاري العودة للقائمة الرئيسية...', 'شعشبون 2.5D', goMainMenu, 500)
          }
        />
      )}

      {screen === 'fps_3d' && (
        <HarbShaashboonView
          selectedCharacterId={save.selectedCharacterId}
          ownedCharacterIds={save.purchasedCharacters}
          fpsProfile={save.fpsProfile ?? DEFAULT_FPS_PROFILE}
          mode={harbSession.mode}
          mapId={harbSession.mapId}
          roomCode={harbSession.roomCode}
          wmPlayerWeapon={harbSession.wmPlayerWeapon}
          customDurationSec={harbSession.customDurationSec}
          customNoBots={harbSession.customNoBots}
          preferredTeam={harbSession.preferredTeam}
          authUid={authUser?.uid ?? null}
          onlineUsername={onlineUsername}
          settings={save.settings}
          psConnected={Boolean(psControllerName)}
          onUpdateSettings={handleUpdateSettings}
          onDeductRp={handleDeductRp}
          onSelectCharacter={handleSelectCharacter}
          onRewardCoins={(coins) =>
            commitSave((prev) => ({
              ...prev,
              coins: prev.coins + coins,
              totalEnemiesDefeated: prev.totalEnemiesDefeated + 1,
            }))
          }
          onMatchResult={handleFpsMatchResult}
          onExitToLobby={() => {
            soundEngine.playUiClick();
            runWithLoading(
              'جاري العودة إلى اللوبي...',
              'تحديث الرتبة والملف الشخصي',
              () => {
                setScreen('fps_lobby');
                soundEngine.startMusic('menu');
              },
              500
            );
          }}
        />
      )}

      {screen === 'jafarito_app' && (
        <div className="fixed inset-0 z-40 bg-black">
          <JafaritoApp
            settings={save.settings}
            psConnected={Boolean(psControllerName)}
            isCoarsePointer={isCoarsePointer}
            authUser={authUser}
            onlineUsername={onlineUsername}
            authBusy={authBusy}
            authError={authError}
            onLoginWithUsername={handleLoginWithUsername}
            onRegisterWithUsername={handleRegisterWithUsername}
            onSignOut={handleSignOut}
            onSaveUsername={handleSaveUsername}
            onUpdateSettings={handleUpdateSettings}
            onExitToHub={() => {
              engineRef.current?.setPaused(false);
              goMainMenu();
            }}
          />
        </div>
      )}

      {screen === 'chains_3d' && (
        <div className="fixed inset-0 z-40 bg-slate-950">
          <ChainsGameView
            uid={authUser?.uid || `local_${save.googleProfile.playerName || 'hero'}`}
            username={onlineUsername || save.googleProfile.playerName || 'بطل شعشبون'}
            authUser={authUser}
            authBusy={authBusy}
            authError={authError}
            selectedCharacterId={save.selectedCharacterId}
            unlockedCharacters={save.unlockedCharacters}
            settings={save.settings}
            isCoarsePointer={isCoarsePointer}
            onLoginWithUsername={handleLoginWithUsername}
            onRegisterWithUsername={handleRegisterWithUsername}
            onSignOut={handleSignOut}
            onSaveUsername={handleSaveUsername}
            onUpdateSettings={handleUpdateSettings}
            onSelectCharacter={handleSelectCharacter}
            onExitToMenu={() => {
              engineRef.current?.setPaused(false);
              goMainMenu();
            }}
          />
        </div>
      )}

      {drawer === 'online' && (
        <OnlineModal
          isSignedIn={Boolean(authUser)}
          authUid={authUser?.uid ?? null}
          username={onlineUsername}
          accountAvatarId={save.accountAvatarId ?? save.selectedCharacterId}
          selectedCharacterId={save.selectedCharacterId}
          initialTab={onlineInitialTab}
          authBusy={authBusy}
          authError={authError}
          onLoginWithUsername={handleLoginWithUsername}
          onRegisterWithUsername={handleRegisterWithUsername}
          onSaveUsername={handleSaveUsername}
          onSelectAccountAvatar={handleSelectAccountAvatar}
          onSignOut={handleSignOut}
          onStartOnlineBattle={startOnlineBattle}
          onClose={() => {
            soundEngine.playUiClick();
            setDrawer('none');
          }}
        />
      )}

      {drawer === 'achievements' && (
        <AchievementsModal
          save={save}
          onClose={() => {
            soundEngine.playUiClick();
            setDrawer('none');
          }}
        />
      )}

      {drawer === 'settings' && (
        <SettingsModal
          save={save}
          onUpdateSettings={handleUpdateSettings}
          onResetProgress={handleResetProgress}
          onClose={() => {
            soundEngine.playUiClick();
            setDrawer('none');
          }}
        />
      )}

      {/* Achievement Toast */}
      {toastAch && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border-2 border-amber-400 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 shadow-2xl">
          <Award className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="text-xs sm:text-sm">
            <span className="font-black text-amber-300">إنجاز جديد: {toastAch.titleAr}</span>
            <span className="text-emerald-300 font-bold mr-2 tabular-nums">
              +{toastAch.rewardCoins} عملة
            </span>
          </div>
        </div>
      )}

      {loadingState && (
        <LoadingOverlay message={loadingState.message} subtitle={loadingState.subtitle} />
      )}

      <OfflineIndicator />
    </div>
  );
}
