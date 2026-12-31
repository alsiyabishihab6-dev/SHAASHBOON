import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Bomb,
  Car,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  Heart,
  LogOut,
  Music,
  Package,
  RotateCcw,
  RotateCw,
  Settings as SettingsIcon,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTERS, getCharacterById } from '../game/characters/characterRegistry';
import {
  PlayEntryMode,
  UnifiedPeerPlayer,
  UnifiedRoomSession,
} from '../game/network/UnifiedMultiplayerTransport';
import {
  FpsHudSnapshot,
  FpsMatchResult,
  HarbShaashboonEngine,
  RemoteFpsPlayer,
} from '../game/fps3d/HarbShaashboonEngine';
import { FPS_WEAPONS, WEAPON_CATEGORIES, WEAPON_LIST } from '../game/fps3d/weapons3d';
import {
  CustomMapDef,
  FpsDanceId,
  FpsGameMode,
  FpsMapId,
  FpsPlayerProfile,
  FpsWeaponCategory,
  FpsWeaponId,
  GameSettings,
  GraphicsQuality,
} from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
import { PsControllerMapperModal } from './PsControllerMapperModal';
import { WeaponThumbnail } from './WeaponThumbnail';

const MATCH_DANCES: Array<{ id: Exclude<FpsDanceId, 'none'>; labelAr: string }> = [
  { id: 'victory_spin', labelAr: 'رقصة النصر' },
  { id: 'flame_groove', labelAr: 'إيقاع اللهب' },
  { id: 'moon_hop', labelAr: 'قفزة القمر' },
  { id: 'hero_salute', labelAr: 'تحية البطل' },
];

interface HarbShaashboonViewProps {
  selectedCharacterId: string;
  ownedCharacterIds: string[];
  fpsProfile: FpsPlayerProfile;
  mode: FpsGameMode;
  mapId: FpsMapId;
  customMapData?: CustomMapDef | null;
  roomCode: string;
  transportMode?: PlayEntryMode;
  bluetoothRole?: 'host' | 'join';
  bluetoothEndpointId?: string;
  wmPlayerWeapon: FpsWeaponId;
  customDurationSec?: number;
  customNoBots?: boolean;
  preferredTeam?: 'blue' | 'red';
  authUid: string | null;
  onlineUsername: string | null;
  settings: GameSettings;
  psConnected?: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onDeductRp: (amount: number) => void;
  onSelectCharacter: (charId: string) => void;
  onUpdateFpsProfile?: (updater: (prev: FpsPlayerProfile) => FpsPlayerProfile) => void;
  onRewardCoins: (coins: number) => void;
  onMatchResult: (res: FpsMatchResult) => void;
  onExitToLobby: () => void;
}

const INITIAL_HUD: FpsHudSnapshot = {
  hp: 100,
  maxHp: 100,
  armor: 50,
  weaponId: 'm416',
  weaponNameAr: 'بندقية M416 التكتيكية',
  scopeType: 'red_dot',
  perspective: 'fps',
  activeDance: 'none',
  ammoInMag: 30,
  ammoReserve: 240,
  isReloading: false,
  reloadProgress: 0,
  isAds: false,
  isSliding: false,
  isCrouching: false,
  shieldActive: false,
  evoRatio: 0,
  secAbilityRatio: 0,
  loadoutSlots: ['m416', 'm1911', 'knife'],
  activeSlotIndex: 0,
  domPoints: [],
  sdStatusAr: '',
  kills: 0,
  deaths: 0,
  score: 0,
  mode: 'battle_royale',
  mapId: 'volcanic_fortress',
  blueScore: 0,
  redScore: 0,
  targetScore: 0,
  roundNumber: 1,
  wmActiveWeaponAr: '',
  brAliveCount: 33,
  brTotalCount: 33,
  brZoneRadius: 230,
  outsideZone: false,
  brDropPhase: 'ground',
  brAltitude: 0,
  brPlaneProgress: 0,
  nearbyPickup: null,
  nearVehicleKind: null,
  drivingVehicleKind: null,
  vehicleSpeedKmh: 0,
  localTeam: 'blue',
  radar: null,
  realPlayersCount: 1,
  pointerLocked: false,
  hitmarkerKind: 'none',
  crosshairSpread: 8,
  killFeed: [],
  matchEnded: null,
};

export const HarbShaashboonView: React.FC<HarbShaashboonViewProps> = ({
  selectedCharacterId,
  ownedCharacterIds,
  fpsProfile,
  mode,
  mapId,
  customMapData,
  roomCode,
  transportMode = 'online',
  bluetoothRole,
  bluetoothEndpointId,
  wmPlayerWeapon,
  customDurationSec,
  customNoBots,
  preferredTeam,
  authUid,
  onlineUsername,
  settings,
  psConnected = false,
  onUpdateSettings,
  onDeductRp,
  onSelectCharacter,
  onUpdateFpsProfile,
  onRewardCoins,
  onMatchResult,
  onExitToLobby,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HarbShaashboonEngine | null>(null);
  const sessionRef = useRef<UnifiedRoomSession<{ mode: FpsGameMode; mapId: FpsMapId }> | null>(
    null
  );

  const joyRef = useRef<{ active: boolean; pointerId: number; startX: number; startY: number }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
  });
  const lookRef = useRef<{ active: boolean; pointerId: number; lastX: number; lastY: number }>({
    active: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
  });

  const [hud, setHud] = useState<FpsHudSnapshot>(INITIAL_HUD);
  const [wsReconnecting, setWsReconnecting] = useState(false);
  const [roomHudInfo, setRoomHudInfo] = useState<{
    roomCode: string;
    count: number;
    max: number;
  } | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [showHeroPicker, setShowHeroPicker] = useState(false);
  const [showDanceMenu, setShowDanceMenu] = useState(false);
  const [showBackpack, setShowBackpack] = useState(false);
  const [showWeaponDrawer, setShowWeaponDrawer] = useState(false);
  const [showMatchSettings, setShowMatchSettings] = useState(false);
  const [showControllerMapper, setShowControllerMapper] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [weaponCat, setWeaponCat] = useState<
    FpsWeaponCategory | 'all' | 'rare_legendary'
  >('all');
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const rewardRef = useRef(onRewardCoins);
  rewardRef.current = onRewardCoins;
  const finishRef = useRef(onMatchResult);
  finishRef.current = onMatchResult;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const effectiveUid = authUid || `guest_${selectedCharacterId}_${Math.floor(Math.random() * 999)}`;
    const effectiveName = onlineUsername || getCharacterById(selectedCharacterId).nameAr;

    let unmounted = false;

    const engine = new HarbShaashboonEngine({
      mountEl: mount,
      characterId: selectedCharacterId,
      mode,
      mapId,
      customMapData: customMapData ?? null,
      weaponId: fpsProfile.selectedWeaponId,
      skinHex: fpsProfile.weaponSkinHex,
      scopeType: fpsProfile.scopeType,
      perspective: fpsProfile.perspective,
      danceId: fpsProfile.selectedDance,
      weaponUpgrades: fpsProfile.weaponUpgrades,
      cosmetics: fpsProfile.cosmetics,
      wmPlayerWeapon,
      customDurationSec,
      customNoBots,
      preferredTeam,
      settings,
      onHudUpdate: (snap) => setHud(snap),
      onKillRewardCoins: (c) => rewardRef.current(c),
      onMatchFinish: (res) => finishRef.current(res),
      onToggleSettings: () => {
        if (typeof document !== 'undefined' && document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        setShowMatchSettings((s) => !s);
      },
      onEmitLocalState: (st) => {
        const s = sessionRef.current;
        if (s) {
          s.updateMyPlayerState({
            x: st.x,
            y: st.y,
            z: st.z,
            yaw: st.yaw,
            pitch: st.pitch,
            characterId: selectedCharacterId,
            weaponId: st.weaponId,
            team: preferredTeam ?? 'blue',
            hp: st.hp,
            kills: st.kills,
            score: st.score,
            alive: st.alive,
            extra: {
              skinHex: st.skinHex,
              isSliding: st.isSliding,
              isCrouching: st.isCrouching,
              isReloading: st.isReloading,
              dance: st.dance,
            },
          });
        }
      },
      onHitRemotePlayer: (targetUid, damage, headshot, weaponNameAr) => {
        const s = sessionRef.current;
        if (s) {
          void s.sendEvent('fps_hit', { targetUid, damage, headshot, weaponNameAr });
        }
      },
    });
    engineRef.current = engine;

    let unsubRoom: (() => void) | null = null;
    let unsubEv: (() => void) | null = null;
    let unsubDisc: (() => void) | null = null;

    const connectTransport = async () => {
      if (transportMode === 'solo') {
        setWsReconnecting(false);
        return;
      }
      try {
        setWsReconnecting(true);
        setConnError(null);
        const session = await UnifiedRoomSession.connect<{ mode: FpsGameMode; mapId: FpsMapId }>({
          mode: transportMode,
          game: 'harb_fps',
          roomCode,
          maxPlayers: 20,
          player: {
            uid: effectiveUid,
            username: effectiveName,
            characterId: selectedCharacterId,
            weaponId: fpsProfile.selectedWeaponId,
            team: preferredTeam ?? (mode === 'quad_team' ? 'blue' : undefined),
            hp: 100,
            maxHp: 100,
            alive: true,
            extra: { skinHex: fpsProfile.weaponSkinHex },
          },
          initialMeta: { mode, mapId },
          bluetoothRole,
          bluetoothEndpointId,
        });

        if (unmounted) {
          void session.leave();
          return;
        }

        sessionRef.current = session;
        const localUid = session.myUid;
        setWsReconnecting(false);

        const syncRoomSnapshot = (room: ReturnType<typeof session.getSnapshot>) => {
          const allPlayers = Object.values(room.players || {});
          setRoomHudInfo({
            roomCode: room.roomCode,
            count: allPlayers.length,
            max: room.maxPlayers || 20,
          });
          const players: RemoteFpsPlayer[] = allPlayers
            .filter((p: UnifiedPeerPlayer) => p.uid !== localUid)
            .map((p: UnifiedPeerPlayer) => ({
              uid: p.uid,
              username: p.username,
              characterId: p.characterId || 'mc_flame_hood',
              weaponId: (p.weaponId as FpsWeaponId) || 'm416',
              skinHex: String(p.extra?.skinHex || '#38bdf8'),
              team: (p.team === 'red' ? 'red' : 'blue') as 'blue' | 'red',
              x: p.x ?? 0,
              y: p.y ?? 1.7,
              z: p.z ?? 0,
              yaw: p.yaw ?? 0,
              pitch: p.pitch ?? 0,
              hp: p.hp ?? 100,
              alive: p.alive ?? true,
              isSliding: Boolean(p.extra?.isSliding),
              isCrouching: Boolean(p.extra?.isCrouching),
              isReloading: Boolean(p.extra?.isReloading),
              dance: (p.extra?.dance as FpsDanceId) || 'none',
              kills: p.kills ?? 0,
              score: p.score ?? 0,
            }));
          engine.applyRemotePlayers(players);
        };

        syncRoomSnapshot(session.getSnapshot());
        unsubRoom = session.onRoomState(syncRoomSnapshot);

        unsubEv = session.onEvent((ev) => {
          if (ev.type === 'fps_hit' && String(ev.payload.targetUid || '') === localUid) {
            engine.applyIncomingHit(
              Number(ev.payload.damage || 20),
              ev.senderName || 'لاعب أونلاين',
              String(ev.payload.weaponNameAr || 'سلاح')
            );
          }
        });

        unsubDisc = session.onDisconnectNotice((reason) => {
          setWsReconnecting(true);
          if (reason) setConnError(reason);
        });
      } catch (err) {
        setWsReconnecting(false);
        setConnError(err instanceof Error ? err.message : 'تعذر الاتصال بالغرفة الأونلاين.');
      }
    };

    void connectTransport();

    return () => {
      unmounted = true;
      unsubRoom?.();
      unsubEv?.();
      unsubDisc?.();
      if (sessionRef.current) {
        void sessionRef.current.leave();
        sessionRef.current = null;
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setHeroCharacter(selectedCharacterId);
  }, [selectedCharacterId]);

  useEffect(() => {
    engineRef.current?.setScopeType(fpsProfile.scopeType);
  }, [fpsProfile.scopeType]);

  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setCosmetics(fpsProfile.cosmetics);
  }, [fpsProfile.cosmetics]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
      if (ev.code === 'KeyH') {
        if (typeof document !== 'undefined' && document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        setShowBackpack((s) => !s);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeHero = getCharacterById(selectedCharacterId);
  const ownedHeroes = CHARACTERS.filter((c) => ownedCharacterIds.includes(c.id));
  const showTouch3d =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls !== 'off' && !psConnected);
  const touchLayout = settings.touchLayout ?? {
    scale: 1,
    opacity: 0.85,
    joystickSide: 'left' as const,
    bottomOffset: 16,
  };
  const isLeftJoystick = touchLayout.joystickSide !== 'right';

  const requestExitToLobby = () => {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    if (!hud.matchEnded && mode !== 'range') {
      setShowMatchSettings(false);
      setShowExitConfirm(true);
      return;
    }
    onExitToLobby();
  };

  const patchSettings = (partial: Partial<GameSettings>) => {
    onUpdateSettings({ ...settings, ...partial });
  };

  // Virtual Joystick Handlers
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
    };
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyRef.current.active || joyRef.current.pointerId !== e.pointerId) return;
    const maxR = 38;
    const rawDx = e.clientX - joyRef.current.startX;
    const rawDy = e.clientY - joyRef.current.startY;
    const portrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
    const dx = portrait ? rawDy : rawDx;
    const dy = portrait ? -rawDx : rawDy;
    const dist = Math.hypot(dx, dy);
    const clamped = dist > maxR ? maxR / dist : 1;
    const kx = dx * clamped;
    const ky = dy * clamped;
    setJoyKnob({ x: kx, y: ky });
    engineRef.current?.setTouchMove(kx / maxR, ky / maxR);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyRef.current.pointerId !== e.pointerId) return;
    joyRef.current.active = false;
    setJoyKnob({ x: 0, y: 0 });
    engineRef.current?.setTouchMove(0, 0);
  };

  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button,input,select,textarea,[data-no-look]')) return;
    if (lookRef.current.active && lookRef.current.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on unsupported browsers
    }
    lookRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookRef.current.active || lookRef.current.pointerId !== e.pointerId) return;
    const rawDx = e.clientX - lookRef.current.lastX;
    const rawDy = e.clientY - lookRef.current.lastY;
    lookRef.current.lastX = e.clientX;
    lookRef.current.lastY = e.clientY;
    // Reject multi-touch handoff / sudden pointer-jump spikes that jerk camera left
    if (Math.abs(rawDx) > 110 || Math.abs(rawDy) > 110) return;
    const portrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
    const dx = portrait ? rawDy : rawDx;
    const dy = portrait ? -rawDx : rawDy;
    engineRef.current?.addTouchLook(dx, dy);
  };

  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookRef.current.pointerId === e.pointerId) {
      lookRef.current.active = false;
      lookRef.current.pointerId = -1;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
  };

  const renderOpticalScope = () => {
    if (!hud.isAds || hud.weaponId === 'knife') return null;

    const weaponSpec = FPS_WEAPONS[hud.weaponId];
    if (weaponSpec?.category === 'pistol') {
      return (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="relative flex items-center justify-center gap-3">
            <div className="w-1 h-4 bg-zinc-900 border border-white/70 rounded-sm" />
            <div className="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_#fbbf24]" />
            <div className="w-1 h-4 bg-zinc-900 border border-white/70 rounded-sm" />
          </div>
        </div>
      );
    }

    if (hud.scopeType === 'x4' || hud.scopeType === 'x8') {
      return (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-full border-4 border-zinc-900 shadow-[0_0_0_2000px_rgba(0,0,0,0.88)] flex items-center justify-center">
            <div className="absolute inset-x-0 h-px bg-zinc-950/90" />
            <div className="absolute inset-y-0 w-px bg-zinc-950/90" />
            {/* Crisp Mil-Dot markers */}
            <div className="absolute left-1/4 w-1 h-2 bg-zinc-900" />
            <div className="absolute right-1/4 w-1 h-2 bg-zinc-900" />
            <div className="absolute top-1/4 h-1 w-2 bg-zinc-900" />
            <div className="absolute bottom-1/4 h-1 w-2 bg-zinc-900" />
            <div className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
            <span className="absolute bottom-4 text-[10px] font-black text-amber-300 tracking-widest bg-black/70 px-2 rounded">
              {hud.scopeType === 'x8' ? '8X SNIPER' : '4X OPTIC'}
            </span>
          </div>
        </div>
      );
    }

    if (hud.scopeType === 'holo') {
      return (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="relative w-32 h-32 rounded-2xl border-2 border-zinc-900 bg-black/10 flex items-center justify-center">
            <div className="w-10 h-10 rounded-full border-2 border-rose-500/85 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            </div>
          </div>
        </div>
      );
    }

    // red_dot: crisp black housing + bright red dot (ZERO green!)
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-2 border-zinc-900 flex items-center justify-center">
          <div className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]" />
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 select-none overflow-hidden">
      {/* 3D Arena WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Touch Look Capture */}
      <div
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        onClick={() => engineRef.current?.requestPointerLock()}
        className="absolute inset-0 z-10 touch-none"
      />

      {/* Optical ADS Scope */}
      {renderOpticalScope()}

      {/* Center Crosshair, Reload Ring & Hitmarker */}
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
        {hud.isReloading && (
          <div className="relative flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r="24"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="4"
              />
              <circle
                cx="32"
                cy="32"
                r="24"
                fill="none"
                stroke="#facc15"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={150.8}
                strokeDashoffset={150.8 * (1 - Math.max(0, Math.min(1, hud.reloadProgress)))}
              />
            </svg>
            <span className="absolute text-[9px] font-black text-amber-300 tabular-nums">
              {Math.round(hud.reloadProgress * 100)}%
            </span>
          </div>
        )}

        {!hud.isAds && !hud.isReloading && (
          <div className="relative flex items-center justify-center">
            <div
              className="absolute w-2.5 h-0.5 bg-white shadow"
              style={{ transform: `translateX(-${hud.crosshairSpread}px)` }}
            />
            <div
              className="absolute w-2.5 h-0.5 bg-white shadow"
              style={{ transform: `translateX(${hud.crosshairSpread}px)` }}
            />
            <div
              className="absolute h-2.5 w-0.5 bg-white shadow"
              style={{ transform: `translateY(-${hud.crosshairSpread}px)` }}
            />
            <div
              className="absolute h-2.5 w-0.5 bg-white shadow"
              style={{ transform: `translateY(${hud.crosshairSpread}px)` }}
            />
            <div className="w-1 h-1 rounded-full bg-amber-300" />
          </div>
        )}

        {hud.hitmarkerKind !== 'none' && (
          <div
            className={`absolute w-8 h-8 flex items-center justify-center ${
              hud.hitmarkerKind === 'head' ? 'text-amber-300 scale-125' : 'text-rose-400'
            }`}
          >
            <Crosshair className="w-7 h-7 rotate-45 stroke-[3]" />
          </div>
        )}
      </div>

      {/* Shield Overlay Rim & BR Danger Storm Warning */}
      {hud.shieldActive && (
        <div className="pointer-events-none fixed inset-0 z-10 border-4 border-sky-400/70" />
      )}
      {hud.outsideZone && hud.mode === 'battle_royale' && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 bg-rose-600/92 border border-rose-200 rounded-full px-4 py-1.5 text-xs font-black text-white flex items-center gap-1.5 shadow-xl">
          <AlertTriangle className="w-4 h-4" />
          <span>أنت خارج المنطقة الآمنة! عد إلى الداخل فوراً</span>
        </div>
      )}

      {/* Top Tactical Bar */}
      <div className="pointer-events-none fixed top-2 inset-x-2 z-30 flex items-start justify-between gap-2">
        {/* Back to Lobby + Settings + Perspective + Kill Feed */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-1 bg-zinc-950/92 border border-zinc-700 rounded-xl p-1 shadow-lg">
            <button
              type="button"
              onClick={requestExitToLobby}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof document !== 'undefined' && document.pointerLockElement) {
                  document.exitPointerLock?.();
                }
                setShowMatchSettings(true);
              }}
              className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sky-300 text-xs font-black flex items-center gap-1 cursor-pointer"
              title="الإعدادات وتخصيص اليد"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">الإعدادات</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.togglePerspective()}
              className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-300 text-xs font-black flex items-center gap-1 cursor-pointer"
              title="تبديل المنظور"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{hud.perspective === 'fps' ? 'FPS' : 'TPS'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof document !== 'undefined' && document.pointerLockElement) {
                  document.exitPointerLock?.();
                }
                setShowDanceMenu((s) => !s);
              }}
              title="الرقصات الكلاسيكية"
              className={`px-2 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                hud.activeDance !== 'none'
                  ? 'bg-fuchsia-500 text-white'
                  : 'bg-zinc-800 text-zinc-200'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                if (typeof document !== 'undefined' && document.pointerLockElement) {
                  document.exitPointerLock?.();
                }
                setShowBackpack((s) => !s);
              }}
              title="الحقيبة [H]"
              className={`px-2 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                showBackpack
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-zinc-800 text-amber-300'
              }`}
            >
              <Backpack className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">الحقيبة</span>
            </button>
          </div>

          <div className="space-y-1">
            {hud.killFeed.slice(0, 2).map((kf) => (
              <div
                key={kf.id}
                className="bg-zinc-950/80 border border-sky-500/35 rounded-lg px-2 py-0.5 text-[10px] font-bold flex items-center gap-1.5 w-fit"
              >
                <span className="text-sky-300">{kf.killer}</span>
                <span className="text-amber-300">[{kf.weapon}]</span>
                <span className="text-rose-400">{kf.victim}</span>
                {kf.headshot && <Skull className="w-3 h-3 text-amber-300" />}
              </div>
            ))}
          </div>

          {hud.squadMates && hud.squadMates.length > 0 && (
            <div className="bg-zinc-950/88 border border-sky-500/40 rounded-xl p-1.5 space-y-1 w-36 shadow-lg">
              <div className="text-[9px] font-black text-sky-300">الفرقة ({hud.squadMates.length})</div>
              {hud.squadMates.map((mate) => (
                <div key={mate.uid} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[9px] font-bold">
                    <span className={mate.alive ? 'text-white truncate' : 'text-rose-400 line-through truncate'}>
                      {mate.username}
                    </span>
                    <span className="text-amber-300 tabular-nums shrink-0">{mate.kills}K</span>
                  </div>
                  <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${mate.alive ? 'bg-emerald-400' : 'bg-rose-600'}`}
                      style={{ width: `${Math.max(0, Math.min(100, mate.hp))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {roomHudInfo && transportMode !== 'solo' && (
            <div className="bg-zinc-950/90 border border-emerald-500/50 rounded-lg px-2.5 py-0.5 text-[10px] font-black text-emerald-300 flex items-center gap-1.5 w-fit tabular-nums">
              <Users className="w-3 h-3" />
              <span>
                غرفة {roomHudInfo.roomCode} · {roomHudInfo.count}/{roomHudInfo.max}
              </span>
            </div>
          )}

          {wsReconnecting && (
            <div className="bg-amber-500/20 border border-amber-400/60 rounded-lg px-2 py-0.5 text-[10px] font-black text-amber-200 w-fit">
              جاري الاتصال بالغرفة...
            </div>
          )}

          {connError && (
            <div className="bg-rose-950/92 border border-rose-500 rounded-lg px-2.5 py-1 text-[10px] font-black text-rose-200 max-w-xs">
              {connError}
            </div>
          )}
        </div>

        {/* Clean Compact Mode Scoreboard */}
        <div className="pointer-events-auto flex items-center gap-2.5 bg-zinc-950/92 border border-amber-400/60 rounded-2xl px-3.5 py-1.5 shadow-xl">
          <Swords className="w-4 h-4 text-amber-400 shrink-0" />
          {hud.mode === 'battle_royale' && (
            <div className="text-xs font-black text-white flex items-center gap-3 tabular-nums">
              <span>الناجون: {hud.brAliveCount}/{hud.brTotalCount}</span>
              <span className="text-rose-300">الزون: {hud.brZoneRadius}m</span>
              <span className="text-emerald-300">قتلى: {hud.kills}</span>
            </div>
          )}
          {hud.mode === 'quad_team' && (
            <div className="text-xs font-black flex items-center gap-2.5 tabular-nums">
              <span className="text-sky-400">الأزرق: {hud.blueScore}</span>
              <span className="text-zinc-400">/ 35</span>
              <span className="text-rose-400">الأحمر: {hud.redScore}</span>
            </div>
          )}
          {(hud.mode === 'tdm' || hud.mode === 'sniper_only') && (
            <div className="text-xs font-black flex items-center gap-2.5 tabular-nums">
              <span className="text-sky-400">الأزرق: {hud.blueScore}</span>
              <span className="text-zinc-400">/ 25</span>
              <span className="text-rose-400">الأحمر: {hud.redScore}</span>
            </div>
          )}
          {hud.mode === 'domination' && (
            <div className="text-xs font-black flex items-center gap-2 tabular-nums">
              <span className="text-sky-400">{hud.blueScore}</span>
              <div className="flex items-center gap-1">
                {hud.domPoints.map((dp) => (
                  <span
                    key={dp.id}
                    className={`w-5 h-5 rounded text-[10px] flex items-center justify-center font-black ${
                      dp.owner === 'blue'
                        ? 'bg-sky-500 text-white'
                        : dp.owner === 'red'
                        ? 'bg-rose-600 text-white'
                        : 'bg-zinc-700 text-zinc-200'
                    }`}
                  >
                    {dp.id}
                  </span>
                ))}
              </div>
              <span className="text-rose-400">{hud.redScore}</span>
            </div>
          )}
          {hud.mode === 'ffa' && (
            <div className="text-xs font-black flex items-center gap-2.5 tabular-nums">
              <span className="text-amber-300">كل ضد كل</span>
              <span className="text-emerald-300">{hud.kills} / 20</span>
            </div>
          )}
          {hud.mode === 'search_destroy' && (
            <div className="text-xs font-black flex items-center gap-2 tabular-nums">
              <span className="text-sky-400">{hud.blueScore}</span>
              <span className="text-zinc-400">/ 4</span>
              <span className="text-rose-400">{hud.redScore}</span>
              {hud.sdStatusAr && (
                <span className="hidden sm:inline text-[10px] text-amber-300">{hud.sdStatusAr}</span>
              )}
            </div>
          )}
          {hud.mode === 'weapon_master' && (
            <div className="text-xs font-black flex items-center gap-2.5 tabular-nums">
              <span className="text-amber-300">J{hud.roundNumber}</span>
              <span className="text-sky-400">{hud.blueScore}</span>
              <span className="text-zinc-400">/ 5</span>
              <span className="text-rose-400">{hud.redScore}</span>
            </div>
          )}
          {hud.mode === 'arms_race' && (
            <div className="text-xs font-black flex items-center gap-2.5 tabular-nums">
              <span className="text-amber-300">سباق التسلح</span>
              <span className="text-emerald-300">{hud.kills} / 20</span>
            </div>
          )}
          {hud.mode === 'survival' && (
            <div className="text-xs font-black flex items-center gap-2.5 tabular-nums">
              <span className="text-amber-300">الموجة {hud.survivalWave ?? 1}</span>
              <span className="text-zinc-400">·</span>
              <span className="text-emerald-300">قتلى: {hud.kills}</span>
            </div>
          )}
          {hud.mode === 'range' && (
            <div className="text-xs font-black text-amber-300 tabular-nums">
              التدريب · {hud.score} نقطة
            </div>
          )}
          {(hud.killstreak ?? 0) >= 3 && (
            <span className="text-[10px] font-black text-rose-300 tabular-nums">
              سلسلة {hud.killstreak}x
            </span>
          )}
          {hud.matchRemainingSec !== undefined && hud.matchRemainingSec > 0 && (
            <span className="bg-amber-400/20 border border-amber-400/50 text-amber-200 px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums">
              {Math.floor(hud.matchRemainingSec / 60)}:
              {String(Math.floor(hud.matchRemainingSec % 60)).padStart(2, '0')}
            </span>
          )}
          {hud.realPlayersCount > 1 && (
            <span className="bg-emerald-500 text-zinc-950 px-2 py-0.5 rounded-full text-[10px] font-black">
              {hud.realPlayersCount} أونلاين
            </span>
          )}
        </div>

        {/* Hero Switcher */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHeroPicker((s) => !s)}
            className="bg-zinc-950/92 border border-amber-400/60 rounded-xl px-2.5 py-1.5 flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <CharacterAvatar character={activeHero} size={28} className="rounded-lg border border-amber-400" />
            <Users className="w-3.5 h-3.5 text-amber-300" />
          </button>
        </div>
      </div>

      {/* Classic 4-Dance Quick Strip */}
      {showDanceMenu && !hud.matchEnded && (
        <div className="pointer-events-auto fixed bottom-20 left-1/2 -translate-x-1/2 z-40 bg-zinc-950/92 border border-fuchsia-400/50 rounded-2xl p-2 flex items-center gap-1.5 shadow-2xl">
          {MATCH_DANCES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                engineRef.current?.triggerDance(d.id);
                setShowDanceMenu(false);
              }}
              className={`px-3 py-2 rounded-xl text-[11px] font-black cursor-pointer whitespace-nowrap border ${
                hud.activeDance === d.id
                  ? 'bg-fuchsia-500 text-white border-amber-300'
                  : 'bg-zinc-900 text-zinc-200 border-zinc-700 hover:border-fuchsia-400'
              }`}
            >
              {d.labelAr}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              engineRef.current?.stopDance(false);
              setShowDanceMenu(false);
            }}
            className="px-2.5 py-2 rounded-xl bg-rose-600/85 hover:bg-rose-500 text-white text-[11px] font-black cursor-pointer"
          >
            إيقاف
          </button>
        </div>
      )}

      {/* Battle Royale Mini-Map Radar (Open World Towns, Highways, Safe Zone, Airplane, Player) */}
      {hud.mode === 'battle_royale' && hud.radar && !hud.matchEnded && (
        <div className="pointer-events-none fixed top-16 right-3 z-30 bg-zinc-950/92 border-2 border-zinc-700 rounded-2xl p-1.5 shadow-xl hidden sm:block">
          <div className="relative w-28 h-28 bg-emerald-950/90 rounded-xl overflow-hidden border border-emerald-700/60">
            {/* Cross Highways */}
            <div className="absolute left-1/2 top-0 bottom-0 w-1 -translate-x-1/2 bg-zinc-600/80" />
            <div className="absolute top-1/2 left-0 right-0 h-1 -translate-y-1/2 bg-zinc-600/80" />
            {/* Central City & Outer Towns */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 border border-amber-300/60 bg-amber-400/20" />
            <div className="absolute left-[18%] top-[18%] w-4 h-4 bg-stone-400/40 border border-stone-300/50" />
            <div className="absolute right-[18%] top-[18%] w-4 h-4 bg-sky-400/40 border border-sky-300/50" />
            <div className="absolute left-[18%] bottom-[18%] w-4 h-4 bg-rose-400/40 border border-rose-300/50" />
            <div className="absolute right-[18%] bottom-[18%] w-4 h-4 bg-amber-400/40 border border-amber-300/50" />

            {/* Plane Flight Path Line */}
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <line
                x1="8"
                y1="14"
                x2="92"
                y2="86"
                stroke="rgba(125,211,252,0.55)"
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />
            </svg>

            {/* Shrinking Safe Zone Ring */}
            <div
              className="absolute rounded-full border-2 border-rose-500 bg-rose-500/5"
              style={{
                left: `${((hud.radar.zoneX + hud.radar.arenaHalf) / (hud.radar.arenaHalf * 2)) * 100}%`,
                top: `${((hud.radar.zoneZ + hud.radar.arenaHalf) / (hud.radar.arenaHalf * 2)) * 100}%`,
                width: `${Math.min(180, (hud.radar.zoneR / hud.radar.arenaHalf) * 100)}%`,
                height: `${Math.min(180, (hud.radar.zoneR / hud.radar.arenaHalf) * 100)}%`,
                transform: 'translate(-50%, -50%)',
              }}
            />

            {/* Transport Plane Dot */}
            {hud.brPlaneProgress < 1.15 && (
              <div
                className="absolute w-2.5 h-2.5 bg-sky-300 rotate-45 border border-white"
                style={{
                  left: `${((hud.radar.planeX + hud.radar.arenaHalf) / (hud.radar.arenaHalf * 2)) * 100}%`,
                  top: `${((hud.radar.planeZ + hud.radar.arenaHalf) / (hud.radar.arenaHalf * 2)) * 100}%`,
                  transform: 'translate(-50%, -50%) rotate(45deg)',
                }}
              />
            )}

            {/* Local Player Marker */}
            <div
              className="absolute w-3 h-3 rounded-full bg-amber-300 border-2 border-zinc-950 shadow"
              style={{
                left: `${((hud.radar.playerX + hud.radar.arenaHalf) / (hud.radar.arenaHalf * 2)) * 100}%`,
                top: `${((hud.radar.playerZ + hud.radar.arenaHalf) / (hud.radar.arenaHalf * 2)) * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
            />
          </div>
          <div className="text-[9px] font-black text-center text-zinc-300 mt-1 tabular-nums flex items-center justify-center gap-1.5">
            <span>زون {hud.brZoneRadius}m</span>
            {hud.stormTimerSec !== undefined && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="text-rose-300">{hud.stormTimerSec}s</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Battle Royale Airplane / Freefall / Parachute Controls */}
      {hud.mode === 'battle_royale' && hud.brDropPhase !== 'ground' && !hud.matchEnded && (
        <div className="pointer-events-auto fixed top-24 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2.5 touch-none">
          <div className="bg-zinc-950/92 border-2 border-amber-400 rounded-2xl px-4 py-2 text-center shadow-2xl">
            <div className="text-xs sm:text-sm font-black text-amber-300">
              {hud.brDropPhase === 'plane'
                ? 'أنت داخل الطائرة — اختر منطقة الهبوط فوق الجزيرة!'
                : hud.brDropPhase === 'freefall'
                ? `هبوط حر · الارتفاع ${hud.brAltitude}m — وجه نحو المدن أو الحاويات!`
                : `تم فتح المظلة · الارتفاع ${hud.brAltitude}m — استعد للهبوط والبحث عن السلاح!`}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hud.brDropPhase === 'plane' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engineRef.current?.jumpFromPlane();
                }}
                onClick={() => engineRef.current?.jumpFromPlane()}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 font-black text-sm shadow-2xl border-2 border-white active:scale-95 cursor-pointer"
              >
                قفز من الطائرة [Space]
              </button>
            )}
            {hud.brDropPhase === 'freefall' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engineRef.current?.deployParachute();
                }}
                onClick={() => engineRef.current?.deployParachute()}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-zinc-950 font-black text-sm shadow-2xl border-2 border-white active:scale-95 cursor-pointer"
              >
                افتح المظلة الآن [Space]
              </button>
            )}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.togglePerspective();
              }}
              onClick={() => engineRef.current?.togglePerspective()}
              className="px-4 py-3 rounded-2xl bg-zinc-900/95 border border-sky-400 text-sky-300 font-black text-xs cursor-pointer"
            >
              {hud.perspective === 'fps' ? 'رؤية الجسم الكامل (TPS)' : 'منظور الشخص الأول (FPS)'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Weapon Bar & Vehicle Controls */}
      <div className="pointer-events-auto fixed bottom-2 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 w-[290px] sm:w-[390px]">

        {hud.drivingVehicleKind && (
          <div className="w-full bg-zinc-950/95 border-2 border-sky-400 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-black text-sky-300">
              <Car className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                {hud.drivingVehicleKind === 'car' ? 'سيارة تكتيكية' : 'دراجة نارية'}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-white tabular-nums">
                {hud.vehicleSpeedKmh} كم/س
              </span>
            </div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.toggleVehicleMount();
              }}
              onClick={() => engineRef.current?.toggleVehicleMount()}
              className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black cursor-pointer"
            >
              نزول [G]
            </button>
          </div>
        )}

        {!hud.drivingVehicleKind && hud.nearVehicleKind && hud.brDropPhase === 'ground' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.toggleVehicleMount();
            }}
            onClick={() => engineRef.current?.toggleVehicleMount()}
            className="w-full bg-zinc-950/95 border-2 border-sky-400 hover:border-emerald-400 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 shadow-2xl active:scale-95 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-xs font-black text-sky-300">
              <Car className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                {hud.nearVehicleKind === 'car'
                  ? 'سيارة جاهزة للقيادة'
                  : 'دراجة نارية جاهزة للقيادة'}
              </span>
            </div>
            <span className="bg-sky-400 text-zinc-950 px-2.5 py-1 rounded-xl text-[11px] font-black shrink-0">
              ركوب [G / F]
            </span>
          </button>
        )}

        {hud.nearbyCrate && hud.brDropPhase === 'ground' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.openNearbyLootCrate();
            }}
            onClick={() => engineRef.current?.openNearbyLootCrate()}
            className={`w-full bg-zinc-950/95 border-2 rounded-2xl px-3 py-2 flex items-center justify-between gap-2 shadow-2xl active:scale-95 cursor-pointer ${
              hud.nearbyCrate.rarity === 'supply_drop'
                ? 'border-rose-400 hover:border-amber-300'
                : hud.nearbyCrate.rarity === 'legendary'
                ? 'border-amber-400 hover:border-white'
                : hud.nearbyCrate.rarity === 'epic'
                ? 'border-purple-400 hover:border-amber-300'
                : hud.nearbyCrate.rarity === 'rare'
                ? 'border-sky-400 hover:border-emerald-300'
                : 'border-zinc-400 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-10 h-8 rounded-lg bg-zinc-900 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-amber-300" />
              </div>
              <div className="text-right min-w-0">
                <div className="text-xs font-black text-white truncate">
                  صندوق {hud.nearbyCrate.rarityAr}
                </div>
                <div className="text-[10px] text-amber-300 font-bold truncate">
                  {hud.nearbyCrate.contents.filter(Boolean).join(' · ')}
                </div>
              </div>
            </div>
            <span className="bg-amber-400 text-zinc-950 px-2.5 py-1 rounded-xl text-[11px] font-black shrink-0">
              فتح [F]
            </span>
          </button>
        )}

        {hud.nearbyPickup && !hud.nearbyCrate && hud.brDropPhase === 'ground' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.pickupNearbyWeapon();
            }}
            onClick={() => engineRef.current?.pickupNearbyWeapon()}
            className="w-full bg-zinc-950/95 border-2 border-amber-400 hover:border-emerald-400 rounded-2xl px-3 py-2 flex items-center justify-between gap-2 shadow-2xl active:scale-95 cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <WeaponThumbnail
                weaponId={hud.nearbyPickup.weaponId}
                className="w-12 h-8 bg-zinc-900 rounded-lg p-0.5 shrink-0"
              />
              <div className="text-right min-w-0">
                <div className="text-xs font-black text-amber-300 truncate">{hud.nearbyPickup.nameAr}</div>
                <div className="text-[10px] text-zinc-400">{hud.nearbyPickup.categoryAr}</div>
              </div>
            </div>
            <span className="bg-amber-400 text-zinc-950 px-2.5 py-1 rounded-xl text-[11px] font-black shrink-0">
              التقاط [F]
            </span>
          </button>
        )}

        {hud.mode === 'range' ? (
          <div className="flex items-center gap-1.5 w-full justify-center">
            <button
              type="button"
              onClick={() => {
                const idx = WEAPON_LIST.findIndex((w) => w.id === hud.weaponId);
                const prev = WEAPON_LIST[(idx - 1 + WEAPON_LIST.length) % WEAPON_LIST.length];
                engineRef.current?.setWeapon(prev.id);
              }}
              className="p-1.5 rounded-lg bg-zinc-950/90 border border-zinc-700 hover:border-amber-400 text-white cursor-pointer"
              title="السلاح السابق"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowWeaponDrawer((s) => !s)}
              className="px-3 py-1 rounded-lg bg-zinc-950/92 border border-amber-400/70 hover:bg-amber-400 hover:text-zinc-950 text-amber-300 text-[11px] font-black cursor-pointer"
            >
              تبديل السلاح ({WEAPON_LIST.length} سلاحاً)
            </button>
            <button
              type="button"
              onClick={() => {
                const idx = WEAPON_LIST.findIndex((w) => w.id === hud.weaponId);
                const next = WEAPON_LIST[(idx + 1) % WEAPON_LIST.length];
                engineRef.current?.setWeapon(next.id);
              }}
              className="p-1.5 rounded-lg bg-zinc-950/90 border border-zinc-700 hover:border-amber-400 text-white cursor-pointer"
              title="السلاح التالي"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        ) : null}

        {/* Loadout Weapon Slot Strip */}
        {hud.loadoutSlots.length > 1 && hud.brDropPhase === 'ground' && (
          <div className="flex items-center gap-1.5 justify-center w-full">
            {hud.loadoutSlots.map((slotW, idx) => (
              <button
                key={`${slotW}_${idx}`}
                type="button"
                onClick={() => engineRef.current?.switchWeaponSlot(idx)}
                className={`px-2 py-1 rounded-xl border text-[10px] font-black flex items-center gap-1 cursor-pointer ${
                  idx === hud.activeSlotIndex
                    ? 'bg-amber-400 text-zinc-950 border-white'
                    : 'bg-zinc-950/85 text-zinc-300 border-zinc-700 hover:border-amber-400'
                }`}
              >
                <span>{idx + 1}</span>
                <span className="truncate max-w-[78px]">{FPS_WEAPONS[slotW]?.nameAr ?? slotW}</span>
              </button>
            ))}
          </div>
        )}

        {/* Active Weapon & HP/Armor Card */}
        <div className="w-full bg-zinc-950/92 border border-zinc-700 rounded-2xl px-3.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-black">
            <span className="text-amber-300 truncate">{hud.weaponNameAr}</span>
            {hud.weaponId !== 'knife' && (
              <span className="text-white tabular-nums">
                {hud.isReloading
                  ? `تعبئة ${Math.round(hud.reloadProgress * 100)}%`
                  : `${hud.ammoInMag} / ${hud.ammoReserve}`}
              </span>
            )}
          </div>
          {hud.isReloading && (
            <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-75"
                style={{ width: `${Math.max(0, Math.min(100, hud.reloadProgress * 100))}%` }}
              />
            </div>
          )}
          <div className="flex items-center justify-between text-[10px] font-black">
            <span className="text-sky-300 flex items-center gap-1">
              <Shield className="w-3 h-3" /> درع {hud.armor}
            </span>
            <span className="text-emerald-300 tabular-nums">صحة {hud.hp}/{hud.maxHp}</span>
          </div>
          <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-75"
              style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Mobile Touch Controls (auto-hidden when PlayStation controller is active unless Always) */}
      {showTouch3d && (
        <>
          <div
            style={{
              bottom: `${touchLayout.bottomOffset}px`,
              opacity: Math.min(1, Math.max(0.35, touchLayout.opacity)),
              transform: `scale(${touchLayout.scale})`,
              transformOrigin: isLeftJoystick ? 'bottom left' : 'bottom right',
            }}
            className={`pointer-events-auto fixed ${
              isLeftJoystick ? 'left-4' : 'right-4'
            } z-30 flex flex-col items-start gap-3 touch-none`}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setTouchFire(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                engineRef.current?.setTouchFire(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                engineRef.current?.setTouchFire(false);
              }}
              className="w-14 h-14 rounded-full bg-zinc-900/80 border-2 border-white/60 active:scale-90 flex items-center justify-center shadow-xl cursor-pointer"
            >
              <Flame className="w-6 h-6 text-amber-300" />
            </button>
            <div
              onPointerDown={onJoyDown}
              onPointerMove={onJoyMove}
              onPointerUp={onJoyUp}
              onPointerCancel={onJoyUp}
              className="relative w-28 h-28 rounded-full bg-zinc-900/60 border-2 border-white/40 flex items-center justify-center touch-none"
            >
              <div
                className="w-12 h-12 rounded-full bg-white/85 shadow-lg border-2 border-amber-300"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>
          </div>

          <div
            style={{
              bottom: `${touchLayout.bottomOffset}px`,
              opacity: Math.min(1, Math.max(0.35, touchLayout.opacity)),
              transform: `scale(${touchLayout.scale})`,
              transformOrigin: isLeftJoystick ? 'bottom right' : 'bottom left',
            }}
            className={`pointer-events-auto fixed ${
              isLeftJoystick ? 'right-4' : 'left-4'
            } z-30 flex items-end gap-2 touch-none`}
          >
            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.switchWeaponSlot();
                }}
                className="w-11 h-11 rounded-full bg-zinc-900/80 border border-white/50 text-amber-300 text-[10px] font-black flex items-center justify-center active:scale-90 cursor-pointer"
              >
                سلاح
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerInteractOrReload();
                }}
                className="w-12 h-12 rounded-full bg-zinc-900/80 border border-white/50 text-white flex items-center justify-center active:scale-90 cursor-pointer"
              >
                <RotateCw className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerCrouchOrSlide(false);
                }}
                className={`w-14 h-14 rounded-full border-2 flex items-center justify-center text-[10px] font-black active:scale-90 cursor-pointer ${
                  hud.isSliding || hud.isCrouching
                    ? 'bg-amber-400 text-zinc-950 border-white'
                    : 'bg-zinc-900/80 text-white border-white/60'
                }`}
              >
                {hud.isCrouching ? 'قيام' : 'انحناء'}
              </button>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    engineRef.current?.triggerSecondaryPower();
                  }}
                  className={`w-12 h-12 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-90 cursor-pointer ${
                    hud.secAbilityRatio <= 0
                      ? 'bg-sky-500 border-white text-zinc-950'
                      : 'bg-zinc-900/85 border-zinc-600 text-zinc-400'
                  }`}
                >
                  <Shield className="w-4 h-4" />
                  <span className="text-[8px] font-black">دعم</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    engineRef.current?.triggerEvoPower();
                  }}
                  className={`w-13 h-13 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-90 cursor-pointer ${
                    hud.evoRatio <= 0
                      ? 'bg-gradient-to-br from-amber-300 to-orange-500 border-white text-zinc-950'
                      : 'bg-zinc-900/85 border-zinc-600 text-zinc-400'
                  }`}
                >
                  <Zap className="w-5 h-5" />
                  <span className="text-[9px] font-black">قوة</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    engineRef.current?.toggleAds();
                  }}
                  className={`w-14 h-14 rounded-full border-2 flex items-center justify-center active:scale-90 cursor-pointer ${
                    hud.isAds ? 'bg-sky-500 border-white text-white' : 'bg-zinc-900/80 border-white/60 text-white'
                  }`}
                >
                  <Crosshair className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    engineRef.current?.setTouchFire(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    engineRef.current?.setTouchFire(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    engineRef.current?.setTouchFire(false);
                  }}
                  className="w-16 h-16 rounded-full bg-rose-600/90 border-2 border-amber-300 text-white flex flex-col items-center justify-center shadow-2xl active:scale-90 cursor-pointer"
                >
                  <Flame className="w-7 h-7" />
                  <span className="text-[9px] font-black">إطلاق</span>
                </button>
              </div>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerJump();
                }}
                className="w-14 h-14 rounded-full bg-zinc-900/80 border-2 border-white/60 text-white text-[10px] font-black flex items-center justify-center active:scale-90 cursor-pointer"
              >
                قفز
              </button>
            </div>
          </div>
        </>
      )}

      {/* Real Backpack Inventory Drawer [H] */}
      {showBackpack && !hud.matchEnded && (
        <div
          data-no-look="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="bg-zinc-950 border-2 border-amber-400/70 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-amber-300 font-black text-sm">
                <Backpack className="w-5 h-5" />
                <span>حقيبة القتال [H]</span>
              </div>
              <button
                type="button"
                onClick={() => setShowBackpack(false)}
                className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Consumables */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-zinc-900 border border-emerald-500/40 rounded-2xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between font-black">
                    <span className="text-emerald-300 flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5" /> إسعافات
                    </span>
                    <span className="text-white tabular-nums">{hud.backpack?.medkits ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={(hud.backpack?.medkits ?? 0) <= 0 || hud.hp >= hud.maxHp}
                      onClick={() => engineRef.current?.useBackpackMedkit()}
                      className="flex-1 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      استخدام (+45)
                    </button>
                    <button
                      type="button"
                      disabled={(hud.backpack?.medkits ?? 0) <= 0}
                      onClick={() => engineRef.current?.dropBackpackItem('medkit')}
                      className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-600/80 disabled:opacity-40 text-zinc-300 hover:text-white cursor-pointer"
                      title="إسقاط"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-zinc-900 border border-sky-500/40 rounded-2xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between font-black">
                    <span className="text-sky-300 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5" /> صفائح درع
                    </span>
                    <span className="text-white tabular-nums">{hud.backpack?.armorPlates ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={(hud.backpack?.armorPlates ?? 0) <= 0 || hud.armor >= 100}
                      onClick={() => engineRef.current?.useBackpackArmor()}
                      className="flex-1 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      تركيب (+50)
                    </button>
                    <button
                      type="button"
                      disabled={(hud.backpack?.armorPlates ?? 0) <= 0}
                      onClick={() => engineRef.current?.dropBackpackItem('armor')}
                      className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-600/80 disabled:opacity-40 text-zinc-300 hover:text-white cursor-pointer"
                      title="إسقاط"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-zinc-900 border border-amber-500/40 rounded-2xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between font-black">
                    <span className="text-amber-300 flex items-center gap-1">
                      <Package className="w-3.5 h-3.5" /> ذخيرة احتياط
                    </span>
                    <span className="text-white tabular-nums">{hud.backpack?.ammoPacks ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={(hud.backpack?.ammoPacks ?? 0) <= 0 || hud.weaponId === 'knife'}
                      onClick={() => engineRef.current?.useBackpackAmmo()}
                      className="flex-1 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 font-black text-[11px] cursor-pointer"
                    >
                      تعبئة احتياط
                    </button>
                    <button
                      type="button"
                      disabled={(hud.backpack?.ammoPacks ?? 0) <= 0}
                      onClick={() => engineRef.current?.dropBackpackItem('ammo')}
                      className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-600/80 disabled:opacity-40 text-zinc-300 hover:text-white cursor-pointer"
                      title="إسقاط"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-zinc-900 border border-rose-500/40 rounded-2xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between font-black">
                    <span className="text-rose-300 flex items-center gap-1">
                      <Bomb className="w-3.5 h-3.5" /> قنابل
                    </span>
                    <span className="text-white tabular-nums">{hud.backpack?.grenades ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={(hud.backpack?.grenades ?? 0) <= 0}
                      onClick={() => {
                        engineRef.current?.triggerEvoPower();
                        engineRef.current?.dropBackpackItem('grenade');
                        setShowBackpack(false);
                      }}
                      className="flex-1 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-black text-[11px] cursor-pointer"
                    >
                      إلقاء
                    </button>
                    <button
                      type="button"
                      disabled={(hud.backpack?.grenades ?? 0) <= 0}
                      onClick={() => engineRef.current?.dropBackpackItem('grenade')}
                      className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-600/80 disabled:opacity-40 text-zinc-300 hover:text-white cursor-pointer"
                      title="إسقاط"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Equipped Weapon Slots */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-zinc-400">الأسلحة المجهزة</div>
                <div className="grid grid-cols-3 gap-2">
                  {hud.loadoutSlots.map((slotW, idx) => (
                    <button
                      key={`bp_${slotW}_${idx}`}
                      type="button"
                      onClick={() => {
                        engineRef.current?.switchWeaponSlot(idx);
                        setShowBackpack(false);
                      }}
                      className={`p-2 rounded-xl border text-center cursor-pointer ${
                        idx === hud.activeSlotIndex
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-amber-400/60'
                      }`}
                    >
                      <WeaponThumbnail weaponId={slotW} className="w-full h-9 mb-1" />
                      <div className="text-[10px] font-black truncate">
                        {FPS_WEAPONS[slotW]?.nameAr ?? slotW}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hero Switcher Modal */}
      {showHeroPicker && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3">
          <div className="bg-zinc-900 border-2 border-amber-400/60 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <h3 className="text-lg font-black text-amber-300">اختر مقاتلك</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHeroPicker(false)}
                className="px-3 py-1 rounded-xl bg-zinc-800 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3 game-scroll">
              {ownedHeroes.map((hero) => (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => {
                    onSelectCharacter(hero.id);
                    setShowHeroPicker(false);
                  }}
                  className={`p-3 rounded-2xl border-2 text-right flex items-center gap-2.5 cursor-pointer ${
                    hero.id === selectedCharacterId
                      ? 'bg-emerald-950/60 border-emerald-400'
                      : 'bg-zinc-950 border-zinc-700 hover:border-amber-400'
                  }`}
                >
                  <CharacterAvatar character={hero} size={44} className="rounded-xl shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">{hero.nameAr}</div>
                    <div className="text-[10px] text-amber-300 truncate">{hero.abilityNameAr}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Range Mode Full 54-Weapon Picker Drawer */}
      {showWeaponDrawer && hud.mode === 'range' && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3">
          <div className="bg-zinc-900 border-2 border-amber-400/60 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Crosshair className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-black text-amber-300">
                  ترسانة ميدان الرماية ({WEAPON_LIST.length} سلاحاً)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWeaponDrawer(false)}
                className="px-3 py-1 rounded-xl bg-zinc-800 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <div className="px-4 pt-3 flex flex-wrap gap-1.5">
              {WEAPON_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setWeaponCat(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer border ${
                    weaponCat === cat.id
                      ? 'bg-amber-400 text-zinc-950 border-amber-200'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-800'
                  }`}
                >
                  {cat.labelAr}
                </button>
              ))}
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-2 game-scroll">
              {(weaponCat === 'all'
                ? WEAPON_LIST
                : weaponCat === 'rare_legendary'
                ? WEAPON_LIST.filter((w) => w.rarity === 'rare' || w.rarity === 'legendary')
                : WEAPON_LIST.filter((w) => w.category === weaponCat)
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    engineRef.current?.setWeapon(w.id);
                    setShowWeaponDrawer(false);
                  }}
                  className={`p-2 rounded-xl border text-right flex flex-col gap-1 cursor-pointer ${
                    w.id === hud.weaponId
                      ? 'bg-amber-400/20 border-amber-400 text-white'
                      : w.rarity === 'legendary'
                      ? 'bg-amber-950/35 border-amber-500/70 text-amber-100'
                      : w.rarity === 'rare'
                      ? 'bg-sky-950/35 border-sky-500/60 text-sky-100'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-200 hover:border-amber-400/60'
                  }`}
                >
                  <WeaponThumbnail weaponId={w.id} className="w-full h-10 bg-zinc-900/70 rounded-lg p-0.5" />
                  <div className="text-[11px] font-black truncate">{w.nameAr}</div>
                  <div className="text-[9px] text-zinc-400">{w.categoryAr}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Professional Post-Match Results Overlay */}
      {hud.matchEnded && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950/95 border border-amber-400/60 rounded-3xl p-6 w-full max-w-lg text-center space-y-4 shadow-2xl">
            <div className="flex flex-col items-center gap-1.5">
              {hud.matchEnded.won ? (
                <Crown className="w-12 h-12 text-amber-400" />
              ) : (
                <Skull className="w-12 h-12 text-rose-400" />
              )}
              <div className="text-[11px] font-black text-amber-300">
                {hud.matchEnded.won ? 'انتصار حاسم!' : 'نهاية المواجهة'}
                {' · '}المركز #{hud.matchEnded.placement}
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">{hud.matchEnded.summaryAr}</h2>
            </div>

            {hud.matchEnded.praise && (
              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-black">
                <div className="bg-amber-500/15 border border-amber-400/40 rounded-xl px-2 py-1.5 text-amber-300">
                  {hud.matchEnded.praise.skillTagAr}
                </div>
                <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-2 py-1.5 text-emerald-300">
                  {hud.matchEnded.praise.powerTagAr}
                </div>
                <div className="bg-sky-500/15 border border-sky-400/40 rounded-xl px-2 py-1.5 text-sky-300">
                  {hud.matchEnded.praise.luckTagAr}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 bg-zinc-900/90 border border-white/10 rounded-2xl p-3 text-xs font-black">
              <div>
                <div className="text-[10px] text-zinc-400">القتلى / K</div>
                <div className="text-lg text-white tabular-nums">{hud.matchEnded.kills}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">إصابات الرأس</div>
                <div className="text-lg text-rose-300 tabular-nums">{hud.matchEnded.headshots ?? 0}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">إجمالي الضرر</div>
                <div className="text-lg text-sky-300 tabular-nums">{hud.matchEnded.damageDealt ?? 0}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">أطول سلسلة</div>
                <div className="text-lg text-amber-300 tabular-nums">{hud.matchEnded.bestKillstreak ?? 0}x</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">الخبرة XP</div>
                <div className="text-lg text-emerald-400 tabular-nums">+{hud.matchEnded.xpEarned}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-400">التصنيف RP</div>
                <div
                  className={`text-lg tabular-nums ${
                    hud.matchEnded.rpDelta >= 0 ? 'text-amber-300' : 'text-rose-400'
                  }`}
                >
                  {hud.matchEnded.rpDelta >= 0 ? `+${hud.matchEnded.rpDelta}` : hud.matchEnded.rpDelta}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs font-black">
              <span className="text-amber-300 tabular-nums">
                مكافأة العملات: +{hud.matchEnded.coinsEarned} عملة
              </span>
              {hud.matchEnded.survivalWave ? (
                <span className="text-emerald-300 tabular-nums">
                  موجة البقاء: {hud.matchEnded.survivalWave}
                </span>
              ) : hud.matchEnded.weaponUsed ? (
                <span className="text-zinc-300 truncate max-w-[170px]">
                  {FPS_WEAPONS[hud.matchEnded.weaponUsed]?.nameAr ?? hud.matchEnded.weaponUsed}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resetModeMatch(mode)}
                className="py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>العب مجدداً</span>
              </button>
              <button
                type="button"
                onClick={onExitToLobby}
                className="py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>العودة للوبي</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Match Settings Modal */}
      {showMatchSettings && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6">
          <div className="bg-zinc-950 border-2 border-amber-400/60 rounded-3xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-amber-300 font-black">
                <SettingsIcon className="w-5 h-5" />
                <span>إعدادات المواجهة</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMatchSettings(false)}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 game-scroll text-xs">
              <div>
                <div className="flex justify-between text-zinc-300 mb-1">
                  <span>مجال الرؤية (FOV)</span>
                  <span className="tabular-nums font-bold text-amber-300">{settings.fov ?? 74}°</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={105}
                  step={2}
                  value={settings.fov ?? 74}
                  onChange={(e) => patchSettings({ fov: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-zinc-300 mb-1">
                  <span>دقة العرض (Render Scale)</span>
                  <span className="tabular-nums font-bold text-emerald-300">
                    {Math.round((settings.renderScale ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.1}
                  value={settings.renderScale ?? 1}
                  onChange={(e) => patchSettings({ renderScale: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-zinc-300 mb-1">
                  <span>حساسية التصويب والكاميرا</span>
                  <span className="tabular-nums font-bold text-sky-300">
                    {(settings.cameraSensitivity ?? 1).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  value={settings.cameraSensitivity ?? 1}
                  onChange={(e) => patchSettings({ cameraSensitivity: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>

              <div>
                <div className="text-zinc-300 font-bold mb-1.5">معدل الإطارات (FPS)</div>
                <div className="grid grid-cols-3 gap-2">
                  {([30, 60, 120] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => patchSettings({ fpsCap: fps })}
                      className={`py-1.5 rounded-xl font-black border cursor-pointer ${
                        (settings.fpsCap ?? 60) === fps
                          ? 'bg-emerald-500 text-zinc-950 border-emerald-300'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {fps} FPS
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-zinc-300 font-bold mb-1.5">جودة الرسومات</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => patchSettings({ graphicsQuality: q })}
                      className={`py-1.5 rounded-xl font-black border cursor-pointer ${
                        settings.graphicsQuality === q
                          ? 'bg-amber-400 text-zinc-950 border-amber-300'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {q === 'low' ? 'منخفضة' : q === 'medium' ? 'متوسطة' : 'عالية'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>الموسيقى</span>
                    <span>{Math.round(settings.musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    onChange={(e) => patchSettings({ musicVolume: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>المؤثرات</span>
                    <span>{Math.round(settings.sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) => patchSettings({ sfxVolume: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
                <div className="font-black text-sky-300">أزرار اللمس واليد</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['auto', 'always', 'off'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => patchSettings({ showTouchControls: m })}
                      className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                        settings.showTouchControls === m
                          ? 'bg-sky-500 text-white border-sky-300'
                          : 'bg-zinc-950 text-zinc-400 border-zinc-800'
                      }`}
                    >
                      {m === 'auto' ? 'تلقائي' : m === 'always' ? 'دائماً' : 'مخفي'}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-zinc-400 mb-1">
                      <span>الحجم</span>
                      <span>{Math.round(touchLayout.scale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.75}
                      max={1.3}
                      step={0.05}
                      value={touchLayout.scale}
                      onChange={(e) =>
                        patchSettings({
                          touchLayout: { ...touchLayout, scale: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-400 mb-1">
                      <span>الشفافية</span>
                      <span>{Math.round(touchLayout.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={1.0}
                      step={0.05}
                      value={touchLayout.opacity}
                      onChange={(e) =>
                        patchSettings({
                          touchLayout: { ...touchLayout, opacity: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowMatchSettings(false);
                    setShowControllerMapper(true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span>تخصيص أزرار يد البلايستيشن (14 زراً)</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowMatchSettings(false)}
                className="py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black cursor-pointer"
              >
                متابعة القتال
              </button>
              <button
                type="button"
                onClick={requestExitToLobby}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>الخروج إلى اللوبي</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full 14-Button PlayStation Controller Mapper */}
      {showControllerMapper && (
        <PsControllerMapperModal
          bindings={settings.psBindings}
          onSave={(psBindings) => onUpdateSettings({ ...settings, psBindings })}
          onClose={() => setShowControllerMapper(false)}
        />
      )}

      {/* Early Exit Penalty (-15 RP) Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-rose-500 rounded-3xl p-6 w-full max-w-sm text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-12 h-12 text-rose-400 mx-auto" />
            <h3 className="text-lg font-black text-white">تأكيد الخروج المبكر</h3>
            <p className="text-sm font-bold text-rose-300">
              سيؤدي الخروج الآن إلى خصم 15 نقطة تصنيف (-15 RP)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onDeductRp(15);
                  setShowExitConfirm(false);
                  onExitToLobby();
                }}
                className="py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer"
              >
                موافق
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="py-3 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-white font-black cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
