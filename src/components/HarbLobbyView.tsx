import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  Hammer,
  Image as ImageIcon,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Music,
  Palette,
  Pencil,
  Play,
  Plus,
  Send,
  Settings as SettingsIcon,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Target,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTERS, getCharacterById } from '../game/characters/characterRegistry';
import { soundEngine } from '../game/audio/soundEngine';
import {
  dismissUnifiedRoomInvite,
  fetchOnlinePresenceList,
  fetchUnifiedRoom,
  listUnifiedOpenRooms,
  normalizeRoomCode,
  PlayEntryMode,
  publishOnlinePresence,
  sendUnifiedRoomInvite,
  subscribeUnifiedRoomInvites,
  UnifiedRoomSession,
} from '../game/network/UnifiedMultiplayerTransport';
import {
  auth,
  cancelOutgoingFriendRequest,
  FriendWithAvatar,
  removeFriendRecord,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../game/firebase/firebaseClient';
import { FPS_MAPS, getDefaultMapForMode } from '../game/fps3d/HarbShaashboonEngine';
import {
  HarbShaashboonLobbyStage,
  LOBBY_BACKDROPS,
  LobbyBgId,
} from '../game/fps3d/HarbShaashboonLobbyStage';
import {
  FPS_WEAPONS,
  getUpgradedWeaponSpec,
  getWeaponUpgradeCost,
  isWeaponUnlockedForLevel,
  MAX_WEAPON_UPGRADE_LEVEL,
  SCOPE_SPECS,
  WEAPON_CATEGORIES,
  WEAPON_LIST,
  WEAPON_SKIN_PRESETS,
} from '../game/fps3d/weapons3d';
import {
  DANCE_CATALOG,
  DanceCategory,
  getDanceDef,
  getDanceEffectivePrice,
  getDanceRarityLabelAr,
  getEquippedDanceWheel,
  getOwnedDances,
} from '../game/fps3d/danceCatalog';
import {
  DEFAULT_FPS_COSMETICS,
  DEFAULT_FPS_STATS,
  FPS_ACHIEVEMENTS,
} from '../game/systems/saveSystem';
import {
  CharacterDef,
  CustomMapDef,
  FpsCharacterCosmetics,
  FpsCustomRoomInvite,
  FpsCustomRoomMode,
  FpsCustomRoomState,
  FpsDanceId,
  FpsFriendRequest,
  FpsGameMode,
  FpsMapId,
  FpsPerspective,
  FpsPlayerProfile,
  FpsScopeType,
  FpsSquadInvite,
  FpsSquadRoomState,
  FpsWeaponCategory,
  FpsWeaponId,
  GameSettings,
  GraphicsQuality,
} from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
import { GameEntryModeModal, UnifiedModeSelection } from './GameEntryModeModal';
import { HarbCustomRoomView, PublicCustomRoomListing } from './HarbCustomRoomView';
import { MapBuilderModal } from './MapBuilderModal';
import { PsControllerMapperModal } from './PsControllerMapperModal';
import { UnifiedAuthCard } from './UnifiedAuthCard';
import { WeaponThumbnail } from './WeaponThumbnail';

interface OnlinePresenceUser {
  uid: string;
  username: string;
  status: string;
  roomCode: string;
}

interface HarbLobbyViewProps {
  selectedCharacterId: string;
  accountAvatarId?: string;
  characterVersion?: number;
  ownedCharacterIds: string[];
  coins: number;
  fpsProfile: FpsPlayerProfile;
  customMaps: CustomMapDef[];
  settings: GameSettings;
  psConnected?: boolean;
  isSignedIn: boolean;
  isFirebaseAuthed?: boolean;
  onlineUsername: string | null;
  authUid: string | null;
  authBusy: boolean;
  authError: string | null;
  onLoginWithGoogle?: () => Promise<void>;
  onGuestLogin?: (username: string) => Promise<void>;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onSelectCharacter: (charId: string) => void;
  onOpenCharacterCreator: () => void;
  onEditCustomCharacter?: (charDef: CharacterDef) => void;
  onSaveCustomMap: (mapDef: CustomMapDef) => Promise<void> | void;
  onDeleteCustomMap: (mapId: string) => Promise<void> | void;
  onUpdateFpsProfile: (updater: (prev: FpsPlayerProfile) => FpsPlayerProfile) => void;
  onSpendCoins?: (amount: number) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onStartMatch: (opts: {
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
  }) => void;
  onExitTo2D: () => void;
}

type LobbyTab = 'armory' | 'heroes' | 'dances' | 'backdrops';

const DANCE_CATEGORY_FILTERS: Array<{ id: 'all' | DanceCategory; labelAr: string }> = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'viral', labelAr: 'ترند' },
  { id: 'celebration', labelAr: 'احتفال' },
  { id: 'comedy', labelAr: 'كوميدي' },
  { id: 'tactical', labelAr: 'تكتيكي' },
];

const MODE_CARDS: Array<{
  id: FpsGameMode;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  ranked?: boolean;
}> = [
  {
    id: 'battle_royale',
    titleAr: 'باتل رويال مصنف',
    subtitleAr: 'جزيرة مفتوحة · 33 مقاتل · منطقة خطر متقلصة',
    badgeAr: 'مصنف',
    ranked: true,
  },
  {
    id: 'survival',
    titleAr: 'طور البقاء (موجات AI)',
    subtitleAr: 'واجه موجات متصاعدة من الأعداء والزعماء',
    badgeAr: 'بقاء',
  },
  {
    id: 'quad_team',
    titleAr: 'فريق رباعي (4 ضد 4)',
    subtitleAr: 'انزل مع 3 أصدقاء · أول فريق يصل 35 قتلة يفوز',
    badgeAr: 'فريق 4',
    ranked: true,
  },
  {
    id: 'tdm',
    titleAr: 'قتل الفرق (4 ضد 4)',
    subtitleAr: 'الأزرق ضد الأحمر · أول فريق يصل 25 قتلة',
    badgeAr: 'فرق',
  },
  {
    id: 'domination',
    titleAr: 'السيطرة على المناطق (A/B/C)',
    subtitleAr: 'استولِ على النقاط الثلاث واجمع 150 نقطة للفوز',
    badgeAr: 'سيطرة',
  },
  {
    id: 'sniper_only',
    titleAr: 'ساحة القناصة',
    subtitleAr: 'قناصات فقط (4 ضد 4) · دقة بعيدة المدى',
    badgeAr: 'قناصة',
  },
  {
    id: 'ffa',
    titleAr: 'كل ضد كل (FFA)',
    subtitleAr: '11 مقاتلاً ضد بعضهم · أول 20 قتلة يفوز',
    badgeAr: 'سريع',
  },
  {
    id: 'search_destroy',
    titleAr: 'البحث والتدمير',
    subtitleAr: 'جولات تكتيكية (الأفضل من 7)',
    badgeAr: 'تكتيك',
  },
  {
    id: 'weapon_master',
    titleAr: 'سيد السلاح',
    subtitleAr: 'جولتان بسلاحك وجولتان بسلاح خصمك',
    badgeAr: 'مبارزة',
  },
  {
    id: 'arms_race',
    titleAr: 'سباق التسلح',
    subtitleAr: 'تبديل السلاح كل قتلتين حتى الخنجر',
    badgeAr: 'تصاعدي',
  },
  {
    id: 'range',
    titleAr: 'طور التدريب (AI وهدف)',
    subtitleAr: 'اختبر الأسلحة والمناظير والتطوير الحر',
    badgeAr: 'تدريب',
  },
];

const VISOR_SWATCHES = ['#38bdf8', '#f59e0b', '#f43f5e', '#22c55e', '#a855f7', '#e2e8f0'];
const AURA_SWATCHES = ['#f59e0b', '#38bdf8', '#ec4899', '#22d3ee', '#ef4444', '#a855f7'];
const ARMOR_SWATCHES = ['#1e293b', '#0f172a', '#3f3f46', '#1e3a8a', '#7f1d1d', '#312e81'];

function getRankTitleAr(rp: number): string {
  if (rp >= 2400) return 'أسطوري خارق';
  if (rp >= 1800) return 'ماسي';
  if (rp >= 1400) return 'بلاتيني';
  if (rp >= 1100) return 'ذهبي';
  return 'فضي تكتيكي';
}

type FriendsModalTab = 'friends' | 'incoming' | 'outgoing';

export const HarbLobbyView: React.FC<HarbLobbyViewProps> = ({
  selectedCharacterId,
  accountAvatarId,
  characterVersion = 0,
  ownedCharacterIds,
  coins,
  fpsProfile,
  customMaps,
  settings,
  psConnected = false,
  isSignedIn,
  isFirebaseAuthed = false,
  onlineUsername,
  authUid,
  authBusy,
  authError,
  onLoginWithGoogle,
  onGuestLogin,
  onLoginWithUsername,
  onRegisterWithUsername,
  onSignOut,
  onSaveUsername,
  onSelectCharacter,
  onOpenCharacterCreator,
  onEditCustomCharacter,
  onSaveCustomMap,
  onDeleteCustomMap,
  onUpdateFpsProfile,
  onSpendCoins,
  onUpdateSettings,
  onStartMatch,
  onExitTo2D,
}) => {
  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HarbShaashboonLobbyStage | null>(null);
  const squadSessionRef = useRef<UnifiedRoomSession<{
    kind: 'squad' | 'custom';
    mode: FpsGameMode;
    mapId: FpsMapId | 'auto';
    customRoom?: FpsCustomRoomState & { passwordValue?: string };
    launch?: {
      mode: FpsGameMode;
      mapId: FpsMapId;
      customMapData?: CustomMapDef | null;
      matchRoomCode: string;
      durationSec?: number;
      noBots?: boolean;
      launchedAtMs: number;
    };
  }> | null>(null);
  const pendingCustomDraftRef = useRef<(FpsCustomRoomState & { passwordValue?: string }) | null>(null);
  const skipLeaveOnUnmountRef = useRef(false);
  const matchLaunchedOnceRef = useRef(false);

  const [activeTab, setActiveTab] = useState<LobbyTab>('armory');
  const [weaponCategory, setWeaponCategory] = useState<
    FpsWeaponCategory | 'all' | 'rare_legendary'
  >('all');
  const [selectedMode, setSelectedMode] = useState<FpsGameMode>('battle_royale');
  const [wmWeapon, setWmWeapon] = useState<FpsWeaponId>(
    fpsProfile.selectedWeaponId === 'knife' ? 'm416' : fpsProfile.selectedWeaponId
  );

  // Sleek collapsible side panels & full HUD hide toggle (keeps 3D hero stage unobstructed)
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [hideAllMenus, setHideAllMenus] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);

  const [showFriendsDrawer, setShowFriendsDrawer] = useState(false);
  const [friendsTab, setFriendsTab] = useState<FriendsModalTab>('friends');
  const [usernameDraft, setUsernameDraft] = useState('');
  const [guestMode, setGuestMode] = useState(false);
  const [showEntryModeModal, setShowEntryModeModal] = useState(false);

  const [friendSearch, setFriendSearch] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<string | null>(null);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [searchingFriend, setSearchingFriend] = useState(false);
  const [friendsList, setFriendsList] = useState<FriendWithAvatar[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FpsFriendRequest[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FpsFriendRequest[]>([]);

  const [onlinePeers, setOnlinePeers] = useState<OnlinePresenceUser[]>([]);
  const [squadCode, setSquadCode] = useState(() => `SQ${Math.floor(100 + Math.random() * 899)}`);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [useSquadRoom, setUseSquadRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [squadRoom, setSquadRoom] = useState<FpsSquadRoomState | null>(null);
  const [pendingInvite, setPendingInvite] = useState<(FpsSquadInvite & { id?: string }) | null>(null);
  const [localReady, setLocalReady] = useState(false);

  const [showCustomRoomModal, setShowCustomRoomModal] = useState(false);
  const [showMapBuilder, setShowMapBuilder] = useState(false);
  const [editingCustomMap, setEditingCustomMap] = useState<CustomMapDef | null>(null);
  const [showLobbySettings, setShowLobbySettings] = useState(false);
  const [showControllerMapper, setShowControllerMapper] = useState(false);
  const [customRoom, setCustomRoom] = useState<FpsCustomRoomState | null>(null);
  const [publicCustomRooms, setPublicCustomRooms] = useState<PublicCustomRoomListing[]>([]);
  const [pendingCustomInvite, setPendingCustomInvite] = useState<(FpsCustomRoomInvite & { id?: string }) | null>(null);
  const [customRoomFeedback, setCustomRoomFeedback] = useState<string | null>(null);
  const [upgradeFlash, setUpgradeFlash] = useState<string | null>(null);
  const [previewDance, setPreviewDance] = useState<FpsDanceId | null>(null);
  const [danceCategory, setDanceCategory] = useState<'all' | DanceCategory>('all');
  const [danceMusicPreview, setDanceMusicPreview] = useState(true);
  const [danceFeedback, setDanceFeedback] = useState<string | null>(null);

  const patchSettings = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    onUpdateSettings(next);
    soundEngine.applySettings(next);
    stageRef.current?.applySettings(next);
  };

  const lobbyTouchLayout = settings.touchLayout ?? {
    scale: 1,
    opacity: 0.85,
    joystickSide: 'left' as const,
    bottomOffset: 16,
  };

  const effectiveUid = authUid || `guest_${selectedCharacterId}`;
  const effectiveName = onlineUsername || `ضيف_${selectedCharacterId.slice(0, 6)}`;

  const mapSelection = fpsProfile.selectedMapId ?? 'auto';
  const resolvedMapId: FpsMapId =
    mapSelection === 'auto' ? getDefaultMapForMode(selectedMode) : mapSelection;
  const activeCustomMap =
    customMaps.find((m) => m.id === fpsProfile.selectedCustomMapId) ?? customMaps[0] ?? null;

  const cosmetics: FpsCharacterCosmetics = {
    ...DEFAULT_FPS_COSMETICS,
    ...(fpsProfile.cosmetics ?? {}),
  };
  const stats = {
    ...DEFAULT_FPS_STATS,
    ...(fpsProfile.stats ?? {}),
  };

  const selectedWeaponUpgrades = fpsProfile.weaponUpgrades ?? {};
  const selectedWeaponLvl = Math.max(
    1,
    Math.min(MAX_WEAPON_UPGRADE_LEVEL, selectedWeaponUpgrades[fpsProfile.selectedWeaponId] ?? 1)
  );
  const selectedWeaponSpec = getUpgradedWeaponSpec(fpsProfile.selectedWeaponId, selectedWeaponLvl);
  const nextWeaponSpec =
    selectedWeaponLvl < MAX_WEAPON_UPGRADE_LEVEL
      ? getUpgradedWeaponSpec(fpsProfile.selectedWeaponId, selectedWeaponLvl + 1)
      : null;
  const upgradeCost = getWeaponUpgradeCost(selectedWeaponLvl);

  const latestRef = useRef({
    effectiveUid,
    effectiveName,
    selectedCharacterId,
    weaponId: fpsProfile.selectedWeaponId,
    skinHex: fpsProfile.weaponSkinHex,
    dance: fpsProfile.selectedDance,
    selectedMode,
    mapSelection,
    resolvedMapId,
    activeCustomMap,
    wmWeapon,
    useSquadRoom,
    squadCode,
    onStartMatch,
  });
  latestRef.current = {
    effectiveUid,
    effectiveName,
    selectedCharacterId,
    weaponId: fpsProfile.selectedWeaponId,
    skinHex: fpsProfile.weaponSkinHex,
    dance: fpsProfile.selectedDance,
    selectedMode,
    mapSelection,
    resolvedMapId,
    activeCustomMap,
    wmWeapon,
    useSquadRoom,
    squadCode,
    onStartMatch,
  };

  // Mount interactive 3D Lobby Stage (4 illuminated pedestals)
  useEffect(() => {
    const el = stageMountRef.current;
    if (!el) return;
    const stage = new HarbShaashboonLobbyStage({
      mountEl: el,
      characterId: selectedCharacterId,
      weaponId: fpsProfile.selectedWeaponId,
      skinHex: fpsProfile.weaponSkinHex,
      danceId: fpsProfile.selectedDance,
      bgId: fpsProfile.lobbyBgId,
      cosmetics,
      settings,
      onFriendPedestalClick: () => {
        soundEngine.playUiClick();
        setFriendsTab('friends');
        setShowFriendsDrawer(true);
      },
    });
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.setCharacter(selectedCharacterId, characterVersion > 0);
  }, [selectedCharacterId, characterVersion]);

  useEffect(() => {
    stageRef.current?.setWeapon(fpsProfile.selectedWeaponId, fpsProfile.weaponSkinHex);
  }, [fpsProfile.selectedWeaponId, fpsProfile.weaponSkinHex]);

  useEffect(() => {
    const activePreview = previewDance ?? fpsProfile.selectedDance;
    stageRef.current?.setDance(activePreview);
    if (activeTab === 'dances' && danceMusicPreview && activePreview !== 'none') {
      soundEngine.startDanceLoop(activePreview);
    } else {
      soundEngine.stopDanceLoop();
    }
    return () => {
      soundEngine.stopDanceLoop();
    };
  }, [previewDance, fpsProfile.selectedDance, activeTab, danceMusicPreview]);

  useEffect(() => {
    if (activeTab !== 'dances' && previewDance !== null) {
      setPreviewDance(null);
    }
  }, [activeTab, previewDance]);

  useEffect(() => {
    stageRef.current?.applyBackdrop(fpsProfile.lobbyBgId);
  }, [fpsProfile.lobbyBgId]);

  useEffect(() => {
    stageRef.current?.setCosmetics(fpsProfile.cosmetics);
  }, [fpsProfile.cosmetics]);

  useEffect(() => {
    stageRef.current?.setSquadMembers(squadRoom?.members ?? [], effectiveUid);
  }, [squadRoom, effectiveUid]);

  // Real-time Firestore Friends & Invites Listeners
  useEffect(() => {
    if (!isFirebaseAuthed || !authUid) {
      setFriendsList([]);
      setIncomingReqs([]);
      setOutgoingReqs([]);
      return;
    }
    const unsubFriends = subscribeFriendsList(authUid, (items) => {
      setFriendsList(items);
      onUpdateFpsProfile((prev) => {
        const sameLen = prev.friends.length === items.length;
        const sameIds = sameLen && prev.friends.every((f, i) => f.uid === items[i]?.uid);
        if (sameIds) return prev;
        return {
          ...prev,
          friends: items.map((x) => ({
            uid: x.uid,
            username: x.username,
            addedAt: x.addedAt,
          })),
        };
      });
    });
    const unsubIncoming = subscribeIncomingFriendRequests(authUid, setIncomingReqs);
    const unsubOutgoing = subscribeOutgoingFriendRequests(authUid, setOutgoingReqs);
    const unsubInvites = subscribeUnifiedRoomInvites(authUid, 'harb_fps', (invs) => {
      if (invs.length === 0) return;
      const latest = invs[0];
      if (latest.meta?.kind === 'custom') {
        soundEngine.playInviteChime();
        setPendingCustomInvite({
          id: latest.id,
          fromUid: latest.fromUid,
          fromUsername: latest.fromUsername,
          roomCode: latest.roomCode,
          roomName: String(latest.meta?.roomName || latest.roomCode),
          mode: (latest.meta?.customMode as FpsCustomRoomMode) || '2v2',
          mapId: (latest.meta?.mapId as FpsMapId) || 'cyber_city',
          hasPassword: Boolean(latest.meta?.hasPassword),
          createdAtMs: latest.createdAtMs,
        });
      } else {
        soundEngine.playInviteChime();
        setPendingInvite({
          id: latest.id,
          fromUid: latest.fromUid,
          fromUsername: latest.fromUsername,
          squadCode: latest.roomCode,
          mode: (latest.meta?.mode as FpsGameMode) || 'quad_team',
          mapId: (latest.meta?.mapId as FpsMapId | 'auto') || 'auto',
          createdAtMs: latest.createdAtMs,
        });
      }
    });
    return () => {
      unsubFriends();
      unsubIncoming();
      unsubOutgoing();
      unsubInvites();
    };
  }, [isFirebaseAuthed, authUid]);

  // Serverless Firebase Squad / Custom Room Session when useSquadRoom is enabled
  useEffect(() => {
    if (!useSquadRoom || !isFirebaseAuthed) {
      if (squadSessionRef.current) {
        if (skipLeaveOnUnmountRef.current) {
          squadSessionRef.current.detachWithoutLeaving();
        } else {
          void squadSessionRef.current.leave();
        }
        squadSessionRef.current = null;
      }
      setSquadRoom(null);
      if (!useSquadRoom) setSquadError(null);
      return;
    }

    let cancelled = false;
    let unsubRoom: (() => void) | null = null;
    let unsubEv: (() => void) | null = null;
    skipLeaveOnUnmountRef.current = false;
    matchLaunchedOnceRef.current = false;

    const triggerMatchedLaunch = (launch: {
      mode: FpsGameMode;
      mapId: FpsMapId;
      customMapData?: CustomMapDef | null;
      matchRoomCode: string;
      durationSec?: number;
      noBots?: boolean;
      preferredTeam?: 'blue' | 'red';
    }) => {
      if (matchLaunchedOnceRef.current) return;
      matchLaunchedOnceRef.current = true;
      skipLeaveOnUnmountRef.current = true;
      const curNow = latestRef.current;
      setShowCustomRoomModal(false);
      squadSessionRef.current?.detachWithoutLeaving();
      squadSessionRef.current = null;
      curNow.onStartMatch({
        mode: launch.mode,
        mapId: launch.mapId,
        customMapData:
          launch.customMapData ??
          (launch.mapId === 'custom_map' ? curNow.activeCustomMap : null),
        roomCode: launch.matchRoomCode,
        transportMode: 'online',
        wmPlayerWeapon: curNow.wmWeapon,
        customDurationSec: launch.durationSec,
        customNoBots: launch.noBots,
        preferredTeam: launch.preferredTeam,
      });
    };

    const joinSquad = async () => {
      setSquadError(null);
      try {
        const cur = latestRef.current;
        const customDraft = pendingCustomDraftRef.current;
        pendingCustomDraftRef.current = null;
        const maxPlayersForRoom = customDraft
          ? Math.max(2, Math.min(16, customDraft.maxPerTeam * 2))
          : 4;

        let initialTeam: 'blue' | 'red' = 'blue';
        if (!customDraft) {
          const existingSnap = await fetchUnifiedRoom<{ kind?: string }>('harb_fps', squadCode);
          if (existingSnap?.meta?.kind === 'custom') {
            const existingPlayers = Object.values(existingSnap.players || {});
            const mePrev = existingPlayers.find((pl) => pl.uid === cur.effectiveUid);
            if (mePrev?.team === 'red' || mePrev?.team === 'blue') {
              initialTeam = mePrev.team;
            } else {
              const blueCnt = existingPlayers.filter((pl) => pl.team === 'blue').length;
              const redCnt = existingPlayers.filter((pl) => pl.team === 'red').length;
              initialTeam = blueCnt >= redCnt ? 'red' : 'blue';
            }
          }
        }

        const sess = await UnifiedRoomSession.connect<{
          kind: 'squad' | 'custom';
          mode: FpsGameMode;
          mapId: FpsMapId | 'auto';
          customRoom?: FpsCustomRoomState & { passwordValue?: string };
          launch?: {
            mode: FpsGameMode;
            mapId: FpsMapId;
            customMapData?: CustomMapDef | null;
            matchRoomCode: string;
            durationSec?: number;
            noBots?: boolean;
            launchedAtMs: number;
          };
        }>({
          mode: 'online',
          game: 'harb_fps',
          roomCode: squadCode,
          maxPlayers: maxPlayersForRoom,
          player: {
            uid: cur.effectiveUid,
            username: cur.effectiveName,
            characterId: cur.selectedCharacterId,
            weaponId: cur.weaponId,
            team: initialTeam,
            ready: customDraft ? true : localReady,
            extra: {
              skinHex: cur.skinHex,
              dance: cur.dance,
              team: initialTeam,
            },
          },
          initialMeta: customDraft
            ? {
                kind: 'custom',
                mode: 'tdm',
                mapId: customDraft.mapId,
                customRoom: customDraft,
              }
            : {
                kind: 'squad',
                mode: cur.selectedMode,
                mapId: cur.mapSelection,
              },
        });

        if (cancelled) {
          void sess.leave();
          return;
        }
        squadSessionRef.current = sess;

        unsubRoom = sess.onRoomState((room) => {
          const playersList = Object.values(room.players || {}).sort((a, b) => {
            if (a.uid === room.hostUid) return -1;
            if (b.uid === room.hostUid) return 1;
            return a.uid.localeCompare(b.uid);
          });

          const members = playersList.map((p, idx) => ({
            uid: p.uid,
            username: p.username,
            characterId: p.characterId || 'mc_flame_hood',
            weaponId: (p.weaponId as FpsWeaponId) || 'm416',
            skinHex: String(p.extra?.skinHex || '#38bdf8'),
            dance: (p.extra?.dance as FpsDanceId) || 'none',
            ready: Boolean(p.ready),
            isLeader: p.uid === room.hostUid,
            slotIndex: idx,
          }));

          const launchMeta = room.meta?.launch;
          setSquadRoom({
            squadCode: room.roomCode,
            leaderUid: room.hostUid,
            mode: room.meta?.mode ?? 'quad_team',
            mapId: room.meta?.mapId ?? 'auto',
            matchRoomCode: launchMeta?.matchRoomCode || room.roomCode,
            launching: room.status === 'playing',
            members,
          });

          if (room.meta?.kind === 'custom' && room.meta.customRoom) {
            const cr = room.meta.customRoom;
            const liveCustomMembers = playersList.map((p, idx) => {
              const resolvedTeam: 'blue' | 'red' =
                p.team === 'red' || p.extra?.team === 'red'
                  ? 'red'
                  : p.team === 'blue' || p.extra?.team === 'blue'
                  ? 'blue'
                  : idx % 2 === 0
                  ? 'blue'
                  : 'red';
              return {
                uid: p.uid,
                username: p.username,
                characterId: p.characterId || 'mc_flame_hood',
                weaponId: (p.weaponId as FpsWeaponId) || 'm416',
                skinHex: String(p.extra?.skinHex || '#38bdf8'),
                team: resolvedTeam,
                ready: p.uid === room.hostUid ? true : Boolean(p.ready),
                isOwner: p.uid === room.hostUid,
                joinedAtMs: p.updatedAtMs || Date.now(),
              };
            });
            setCustomRoom({
              ...cr,
              ownerUid: room.hostUid,
              roomCode: room.roomCode,
              members: liveCustomMembers,
              status: room.status === 'playing' ? 'in_match' : 'lobby',
            });
          } else if (room.meta?.kind !== 'custom') {
            setCustomRoom(null);
          }

          if (room.hostUid !== sess.myUid) {
            if (room.meta?.mode) setSelectedMode(room.meta.mode);
            if (room.meta?.mapId) {
              onUpdateFpsProfile((p) =>
                p.selectedMapId === room.meta.mapId ? p : { ...p, selectedMapId: room.meta.mapId }
              );
            }
          }

          if (room.status === 'playing' && launchMeta && !matchLaunchedOnceRef.current) {
            const myPlayer = room.players?.[sess.myUid];
            const idx = Math.max(
              0,
              playersList.findIndex((p) => p.uid === sess.myUid)
            );
            const myTeam: 'blue' | 'red' =
              myPlayer?.team === 'red' || myPlayer?.extra?.team === 'red'
                ? 'red'
                : myPlayer?.team === 'blue' || myPlayer?.extra?.team === 'blue'
                ? 'blue'
                : idx % 2 === 0
                ? 'blue'
                : 'red';
            triggerMatchedLaunch({
              mode: launchMeta.mode,
              mapId: launchMeta.mapId,
              customMapData:
                launchMeta.customMapData ?? room.meta?.customRoom?.customMapData ?? null,
              matchRoomCode: launchMeta.matchRoomCode || room.roomCode,
              durationSec: launchMeta.durationSec,
              noBots: launchMeta.noBots,
              preferredTeam: myTeam,
            });
          }
        });

        unsubEv = sess.onEvent((ev) => {
          if (ev.type === 'squad_launch' || ev.type === 'custom_room_launch') {
            const curNow = latestRef.current;
            const snap = sess.getSnapshot();
            const playersList = Object.values(snap.players || {});
            const myPlayer = snap.players?.[sess.myUid];
            const idx = Math.max(
              0,
              playersList.findIndex((p) => p.uid === sess.myUid)
            );
            const myTeam: 'blue' | 'red' =
              myPlayer?.team === 'red' || myPlayer?.extra?.team === 'red'
                ? 'red'
                : myPlayer?.team === 'blue' || myPlayer?.extra?.team === 'blue'
                ? 'blue'
                : idx % 2 === 0
                ? 'blue'
                : 'red';
            const launchMode = (ev.payload.mode as FpsGameMode) || curNow.selectedMode;
            const rawMap = String(ev.payload.mapId || 'auto');
            const resolved =
              rawMap === 'auto' ? getDefaultMapForMode(launchMode) : (rawMap as FpsMapId);
            const matchCode = String(ev.payload.matchRoomCode || snap.roomCode);
            triggerMatchedLaunch({
              mode: launchMode,
              mapId: resolved,
              customMapData:
                (ev.payload.customMapData as CustomMapDef | null | undefined) ??
                snap.meta?.customRoom?.customMapData ??
                null,
              matchRoomCode: matchCode,
              durationSec:
                ev.payload.durationSec !== undefined ? Number(ev.payload.durationSec) : undefined,
              noBots:
                ev.payload.noBots !== undefined ? Boolean(ev.payload.noBots) : undefined,
              preferredTeam: myTeam,
            });
          } else if (
            ev.type === 'custom_room_kick' &&
            String(ev.payload.targetUid || '') === sess.myUid
          ) {
            setCustomRoomFeedback('تم إخراجك من الغرفة المخصصة بواسطة المضيف.');
            setCustomRoom(null);
            setUseSquadRoom(false);
          }
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر فتح غرفة الفرقة.';
        setSquadError(msg);
        setFriendFeedback(msg);
        setCustomRoomFeedback(msg);
        setUseSquadRoom(false);
      }
    };

    void joinSquad();

    return () => {
      cancelled = true;
      unsubRoom?.();
      unsubEv?.();
      if (squadSessionRef.current) {
        if (skipLeaveOnUnmountRef.current) {
          squadSessionRef.current.detachWithoutLeaving();
        } else {
          void squadSessionRef.current.leave();
        }
        squadSessionRef.current = null;
      }
    };
  }, [useSquadRoom, squadCode, isFirebaseAuthed]);

  // Sync local hero/weapon/dance/ready to active Firebase Squad Room
  useEffect(() => {
    const sess = squadSessionRef.current;
    if (!sess) return;
    const prevExtra = sess.getSnapshot().players?.[sess.myUid]?.extra || {};
    sess.updateMyPlayerState({
      characterId: selectedCharacterId,
      weaponId: fpsProfile.selectedWeaponId,
      ready: localReady,
      extra: {
        ...prevExtra,
        skinHex: fpsProfile.weaponSkinHex,
        dance: fpsProfile.selectedDance,
      },
    });
  }, [
    selectedCharacterId,
    fpsProfile.selectedWeaponId,
    fpsProfile.weaponSkinHex,
    fpsProfile.selectedDance,
    localReady,
  ]);

  // Keep leader mode & map synced with squadmates
  useEffect(() => {
    const sess = squadSessionRef.current;
    if (!sess || !sess.getIsHost()) return;
    const prevMeta = sess.getSnapshot().meta;
    if (prevMeta.kind === 'custom') return;
    void sess.updateRoomMeta({
      ...prevMeta,
      mode: selectedMode,
      mapId: mapSelection,
    });
  }, [selectedMode, mapSelection]);

  // Register serverless Firebase online heartbeat
  useEffect(() => {
    const ping = async () => {
      if (!isFirebaseAuthed) return;
      try {
        await publishOnlinePresence({
          uid: effectiveUid,
          username: effectiveName,
          game: 'harb_fps',
          roomCode: useSquadRoom ? squadCode : '',
          updatedAtMs: Date.now(),
        });
        const list = await fetchOnlinePresenceList();
        setOnlinePeers(
          list
            .filter((u) => u.uid !== effectiveUid)
            .map((u) => ({
              uid: u.uid,
              username: u.username,
              status: u.game === 'harb_fps' ? 'في اللوبي' : 'متصل',
              roomCode: u.roomCode || '',
            }))
        );
      } catch {
        // non-fatal
      }
    };

    void ping();
    const timer = window.setInterval(() => void ping(), 12000);
    return () => window.clearInterval(timer);
  }, [effectiveUid, effectiveName, squadCode, useSquadRoom, isFirebaseAuthed]);

  const accountAvatarChar = getCharacterById(accountAvatarId ?? selectedCharacterId);
  const ownedHeroes = CHARACTERS.filter((c) => ownedCharacterIds.includes(c.id));
  const xpIntoLevel = fpsProfile.xp % 100;
  const filteredWeapons =
    weaponCategory === 'all'
      ? WEAPON_LIST
      : weaponCategory === 'rare_legendary'
      ? WEAPON_LIST.filter((w) => w.rarity === 'rare' || w.rarity === 'legendary')
      : WEAPON_LIST.filter((w) => w.category === weaponCategory);

  const activeFriends: FriendWithAvatar[] =
    isFirebaseAuthed && authUid
      ? friendsList
      : fpsProfile.friends.map((f) => ({ ...f, characterId: 'mc_flame_hood' }));

  const isSquadLeader = !squadRoom || squadRoom.leaderUid === effectiveUid;
  const totalBadgeCount = incomingReqs.length;

  const ensureSquadEnabled = (): string => {
    const code = squadCode.trim().toUpperCase() || `SQ${Math.floor(100 + Math.random() * 899)}`;
    if (code !== squadCode) setSquadCode(code);
    if (!useSquadRoom) setUseSquadRoom(true);
    return code;
  };

  const handleUpgradeSelectedWeapon = () => {
    if (selectedWeaponLvl >= MAX_WEAPON_UPGRADE_LEVEL) return;
    if (coins < upgradeCost) {
      setUpgradeFlash(`تحتاج ${upgradeCost} عملة للترقية`);
      window.setTimeout(() => setUpgradeFlash(null), 2000);
      return;
    }
    soundEngine.playPurchase();
    onSpendCoins?.(upgradeCost);
    onUpdateFpsProfile((prev) => ({
      ...prev,
      weaponUpgrades: {
        ...(prev.weaponUpgrades ?? {}),
        [fpsProfile.selectedWeaponId]: selectedWeaponLvl + 1,
      },
    }));
    setUpgradeFlash(`تمت ترقية السلاح إلى Lv.${selectedWeaponLvl + 1}!`);
    window.setTimeout(() => setUpgradeFlash(null), 2200);
  };

  const updateCosmetics = (patch: Partial<FpsCharacterCosmetics>) => {
    soundEngine.playUiClick();
    onUpdateFpsProfile((prev) => ({
      ...prev,
      cosmetics: {
        ...DEFAULT_FPS_COSMETICS,
        ...(prev.cosmetics ?? {}),
        ...patch,
      },
    }));
  };

  const handleSendFriendRequest = async (explicitName?: string) => {
    const q = (explicitName ?? friendSearch).trim();
    if (q.length < 2) {
      setFriendFeedback('أدخل اسم المستخدم للبحث عنه (حرفان على الأقل)');
      return;
    }
    if (!isSignedIn || !auth.currentUser) {
      setFriendFeedback('سجّل دخولك أولاً لإرسال طلبات الصداقة.');
      return;
    }
    if (!onlineUsername) {
      setFriendFeedback('اختر اسم المستخدم الخاص بك أولاً من الأعلى ثم أرسل طلب الصداقة.');
      return;
    }
    setSearchingFriend(true);
    setFriendFeedback(null);
    try {
      const res = await sendFriendRequest(
        auth.currentUser,
        onlineUsername,
        selectedCharacterId,
        q
      );
      soundEngine.playPurchase();
      if (!explicitName) setFriendSearch('');
      setFriendFeedback(`تم إرسال طلب صداقة إلى @${res.toUsername}!`);
    } catch (err) {
      setFriendFeedback(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setSearchingFriend(false);
    }
  };

  const handleRespondRequest = async (req: FpsFriendRequest, accept: boolean) => {
    if (!auth.currentUser) return;
    soundEngine.playUiClick();
    try {
      await respondFriendRequest(
        req,
        accept,
        onlineUsername || req.toUsername,
        selectedCharacterId
      );
      setFriendFeedback(
        accept ? `أصبح @${req.fromUsername} صديقك الآن!` : `تم رفض طلب @${req.fromUsername}.`
      );
      if (accept) soundEngine.playPurchase();
    } catch (err) {
      setFriendFeedback(err instanceof Error ? err.message : 'تعذر تحديث الطلب.');
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    soundEngine.playUiClick();
    try {
      await cancelOutgoingFriendRequest(reqId);
      setFriendFeedback('تم إلغاء الطلب.');
    } catch (err) {
      setFriendFeedback(err instanceof Error ? err.message : 'تعذر إلغاء الطلب.');
    }
  };

  const handleRemoveFriend = async (uid: string) => {
    soundEngine.playUiClick();
    if (isSignedIn && authUid) {
      try {
        await removeFriendRecord(authUid, uid);
      } catch {
        // ignore if already removed
      }
    }
    onUpdateFpsProfile((prev) => ({
      ...prev,
      friends: prev.friends.filter((f) => f.uid !== uid),
    }));
  };

  const handleInviteFriendToSquad = async (friendUid: string, friendName: string) => {
    soundEngine.playUiClick();
    if (!isFirebaseAuthed || !authUid) {
      setFriendFeedback('دعوة الأصدقاء أونلاين تتطلب تسجيل الدخول بحساب جوجل أو اسم المستخدم.');
      return;
    }
    const code = ensureSquadEnabled();
    if (selectedMode !== 'quad_team' && selectedMode !== 'tdm' && selectedMode !== 'battle_royale') {
      setSelectedMode('quad_team');
    }
    try {
      await sendUnifiedRoomInvite({
        toUid: friendUid,
        fromUid: authUid,
        fromUsername: effectiveName,
        game: 'harb_fps',
        roomCode: code,
        meta: { kind: 'squad', mode: selectedMode, mapId: mapSelection },
      });
      setFriendFeedback(`تم إرسال دعوة فرقة إلى @${friendName} (كود ${code})`);
    } catch {
      setFriendFeedback('تعذر إرسال دعوة الفرقة حالياً.');
    }
  };

  const handleReplyInvite = (accept: boolean) => {
    if (!pendingInvite) return;
    soundEngine.playUiClick();
    const inv = pendingInvite;
    setPendingInvite(null);
    if (inv.id && authUid) {
      void dismissUnifiedRoomInvite(authUid, inv.id);
    }
    if (accept) {
      setSquadCode(inv.squadCode);
      setUseSquadRoom(true);
      setSelectedMode(inv.mode);
    }
  };

  const handleJoinSquadByCode = async () => {
    const raw = joinCodeInput.trim();
    if (!raw) return;
    if (!isFirebaseAuthed) {
      setSquadError('يرجى تسجيل الدخول بجوجل أو اسم المستخدم للانضمام لغرفة فرقة.');
      setFriendsTab('friends');
      setShowFriendsDrawer(true);
      return;
    }
    const clean = normalizeRoomCode(raw, 'SQ');
    soundEngine.playUiClick();
    setSquadError(null);
    const existing = await fetchUnifiedRoom<{
      kind?: 'squad' | 'custom';
      customRoom?: FpsCustomRoomState & { passwordValue?: string };
      launch?: {
        mode: FpsGameMode;
        mapId: FpsMapId;
        matchRoomCode: string;
        durationSec?: number;
        noBots?: boolean;
      };
    }>('harb_fps', clean);
    if (existing?.meta?.kind === 'custom' && existing.meta.customRoom?.hasPassword) {
      setCustomRoomFeedback('هذه الغرفة محمية بكلمة سر — أدخل كلمة المرور وانضم من هنا.');
      setShowCustomRoomModal(true);
      return;
    }
    setSquadCode(clean);
    setUseSquadRoom(true);
    setJoinCodeInput('');
    if (existing?.meta?.kind === 'custom' && existing.status !== 'playing') {
      setShowCustomRoomModal(true);
    }
  };

  const handleToggleReady = () => {
    soundEngine.playUiClick();
    setLocalReady((r) => !r);
  };

  const handleCustomRoomPacket = async (type: string, payload: Record<string, unknown>) => {
    if (type === 'custom_room_list') {
      const rooms = await listUnifiedOpenRooms<{
        kind?: string;
        customRoom?: FpsCustomRoomState;
      }>('harb_fps');
      const listings: PublicCustomRoomListing[] = [];
      for (const r of rooms) {
        const cr = r.meta?.customRoom;
        if (cr && !cr.isPrivate) {
          listings.push({
            roomCode: r.roomCode,
            roomName: cr.roomName,
            mode: cr.mode,
            mapId: cr.mapId,
            hasPassword: cr.hasPassword,
            durationSec: cr.durationSec,
            playerCount: Object.keys(r.players || {}).length,
            maxPlayers: r.maxPlayers || cr.maxPerTeam * 2,
          });
        }
      }
      setPublicCustomRooms(listings);
    } else if (type === 'custom_room_create') {
      if (!isFirebaseAuthed) {
        setCustomRoomFeedback('يرجى تسجيل الدخول بجوجل أو اسم المستخدم لإنشاء غرفة مخصصة.');
        setFriendsTab('friends');
        setShowFriendsDrawer(true);
        return;
      }
      const code = `CR${Math.floor(1000 + Math.random() * 8999)}`;
      const cMode = (payload.mode as FpsCustomRoomMode) || '2v2';
      const maxPerTeam = cMode === '1v1' ? 1 : cMode === '2v2' ? 2 : cMode === '3v3' ? 3 : cMode === '5v5' ? 5 : 10;
      const pw = String(payload.password || '').trim();
      const newRoom: FpsCustomRoomState & { passwordValue?: string } = {
        roomCode: code,
        roomName: String(payload.roomName || `غرفة ${effectiveName}`),
        ownerUid: effectiveUid,
        mode: cMode,
        mapId: (payload.mapId as FpsMapId) || 'mega_city',
        customMapData: (payload.customMapData as CustomMapDef | null) ?? null,
        isPrivate: Boolean(payload.isPrivate),
        hasPassword: Boolean(pw),
        passwordValue: pw,
        durationSec: Number(payload.durationSec || 300),
        maxPerTeam,
        status: 'lobby',
        matchRoomCode: code,
        members: [
          {
            uid: effectiveUid,
            username: effectiveName,
            characterId: selectedCharacterId,
            weaponId: fpsProfile.selectedWeaponId,
            skinHex: fpsProfile.weaponSkinHex,
            team: 'blue',
            ready: true,
            isOwner: true,
            joinedAtMs: Date.now(),
          },
        ],
      };
      pendingCustomDraftRef.current = newRoom;
      setCustomRoom(newRoom);
      setSquadCode(code);
      setUseSquadRoom(true);
    } else if (type === 'custom_room_update' && customRoom && squadSessionRef.current) {
      const sess = squadSessionRef.current;
      const prevMeta = sess.getSnapshot().meta;
      const nextMode = (payload.mode as FpsCustomRoomMode) || customRoom.mode;
      const nextMaxPerTeam =
        nextMode === '1v1' ? 1 : nextMode === '2v2' ? 2 : nextMode === '3v3' ? 3 : nextMode === '5v5' ? 5 : 10;
      const nextMapId = (payload.mapId as FpsMapId) || customRoom.mapId;
      const nextCustomMapData =
        nextMapId === 'custom_map'
          ? (payload.customMapData as CustomMapDef | null) ?? customRoom.customMapData ?? activeCustomMap
          : null;
      const updatedRoom: FpsCustomRoomState = {
        ...customRoom,
        mode: nextMode,
        maxPerTeam: nextMaxPerTeam,
        mapId: nextMapId,
        customMapData: nextCustomMapData,
      };
      setCustomRoom(updatedRoom);
      await sess.updateRoomMeta({
        ...prevMeta,
        kind: 'custom',
        mode: 'tdm',
        mapId: nextMapId,
        customRoom: updatedRoom,
      });
    } else if (type === 'custom_room_join') {
      if (!isFirebaseAuthed) {
        setCustomRoomFeedback('يرجى تسجيل الدخول بجوجل أو اسم المستخدم للانضمام للغرفة.');
        setFriendsTab('friends');
        setShowFriendsDrawer(true);
        return;
      }
      const raw = String(payload.roomCode || '').trim();
      if (!raw) return;
      const clean = normalizeRoomCode(raw, 'CR');
      const existing = await fetchUnifiedRoom<{
        kind?: string;
        customRoom?: FpsCustomRoomState & { passwordValue?: string };
      }>('harb_fps', clean);
      if (!existing) {
        setCustomRoomFeedback(`لم يتم العثور على غرفة نشطة بالكود ${clean}. تأكد من الكود وحاول مجدداً.`);
        return;
      }
      const cr = existing.meta?.customRoom;
      if (cr?.hasPassword && cr.passwordValue && String(payload.password || '').trim() !== cr.passwordValue) {
        setCustomRoomFeedback('كلمة سر الغرفة غير صحيحة.');
        return;
      }
      const count = Object.keys(existing.players || {}).length;
      if (count >= existing.maxPlayers && !existing.players?.[effectiveUid]) {
        setCustomRoomFeedback(`الغرفة ${clean} ممتلئة حالياً (${count}/${existing.maxPlayers}).`);
        return;
      }
      setCustomRoomFeedback(null);
      pendingCustomDraftRef.current = null;
      setSquadCode(clean);
      setUseSquadRoom(true);
    } else if (type === 'custom_room_leave') {
      setCustomRoom(null);
      setUseSquadRoom(false);
    } else if (type === 'custom_room_switch_team' && customRoom) {
      const sess = squadSessionRef.current;
      const me = customRoom.members.find((m) => m.uid === (sess?.myUid || effectiveUid));
      const nextTeam: 'blue' | 'red' = me?.team === 'red' ? 'blue' : 'red';
      if (sess) {
        const prevExtra = sess.getSnapshot().players?.[sess.myUid]?.extra || {};
        sess.updateMyPlayerState({
          team: nextTeam,
          extra: { ...prevExtra, team: nextTeam },
        });
      }
    } else if (type === 'custom_room_ready' && customRoom) {
      const nextReady = Boolean(payload.ready);
      setLocalReady(nextReady);
      squadSessionRef.current?.updateMyPlayerState({ ready: nextReady });
    } else if (type === 'custom_room_kick' && customRoom && squadSessionRef.current) {
      await squadSessionRef.current.sendEvent('custom_room_kick', {
        targetUid: String(payload.targetUid || ''),
      });
    } else if (type === 'custom_room_invite' && customRoom && authUid) {
      await sendUnifiedRoomInvite({
        toUid: String(payload.toUid),
        fromUid: authUid,
        fromUsername: effectiveName,
        game: 'harb_fps',
        roomCode: customRoom.roomCode,
        meta: {
          kind: 'custom',
          roomName: customRoom.roomName,
          customMode: customRoom.mode,
          mapId: customRoom.mapId,
        },
      });
      setCustomRoomFeedback('تم إرسال الدعوة عبر Firebase بنجاح!');
    } else if (type === 'custom_room_start' && customRoom) {
      const matchRoomCode = customRoom.roomCode;
      const sess = squadSessionRef.current;
      const myTeam =
        customRoom.members.find((m) => m.uid === (sess?.myUid || effectiveUid))?.team ?? 'blue';
      const syncedCustomMap =
        customRoom.mapId === 'custom_map'
          ? customRoom.customMapData ?? activeCustomMap ?? null
          : null;
      if (sess) {
        const prevMeta = sess.getSnapshot().meta;
        await sess.updateRoomMeta(
          {
            ...prevMeta,
            kind: 'custom',
            mode: 'tdm',
            mapId: customRoom.mapId,
            launch: {
              mode: 'tdm',
              mapId: customRoom.mapId,
              customMapData: syncedCustomMap,
              matchRoomCode,
              durationSec: customRoom.durationSec,
              noBots: true,
              launchedAtMs: Date.now(),
            },
          },
          'playing'
        );
        await sess.sendEvent('custom_room_launch', {
          mode: 'tdm',
          mapId: customRoom.mapId,
          customMapData: syncedCustomMap,
          matchRoomCode,
          durationSec: customRoom.durationSec,
          noBots: true,
        });
      }
      matchLaunchedOnceRef.current = true;
      skipLeaveOnUnmountRef.current = true;
      setShowCustomRoomModal(false);
      onStartMatch({
        mode: 'tdm',
        mapId: customRoom.mapId,
        customMapData: syncedCustomMap,
        roomCode: matchRoomCode,
        transportMode: 'online',
        wmPlayerWeapon: wmWeapon,
        customDurationSec: customRoom.durationSec,
        customNoBots: true,
        preferredTeam: myTeam,
      });
    }
  };

  const launchPlay = () => {
    soundEngine.playUiClick();
    if (
      useSquadRoom &&
      squadRoom &&
      squadRoom.members.length > 1 &&
      squadRoom.leaderUid === effectiveUid &&
      squadSessionRef.current
    ) {
      const sess = squadSessionRef.current;
      const matchRoomCode = squadRoom.squadCode;
      const prevMeta = sess.getSnapshot().meta;
      const syncedCustomMap = resolvedMapId === 'custom_map' ? activeCustomMap : null;
      void sess
        .updateRoomMeta(
          {
            ...prevMeta,
            kind: 'squad',
            mode: selectedMode,
            mapId: mapSelection,
            launch: {
              mode: selectedMode,
              mapId: resolvedMapId,
              customMapData: syncedCustomMap,
              matchRoomCode,
              launchedAtMs: Date.now(),
            },
          },
          'playing'
        )
        .then(() =>
          sess.sendEvent('squad_launch', {
            mode: selectedMode,
            mapId: mapSelection,
            customMapData: syncedCustomMap,
            matchRoomCode,
          })
        );
      matchLaunchedOnceRef.current = true;
      skipLeaveOnUnmountRef.current = true;
      onStartMatch({
        mode: selectedMode,
        mapId: resolvedMapId,
        customMapData: syncedCustomMap,
        roomCode: matchRoomCode,
        transportMode: 'online',
        wmPlayerWeapon: wmWeapon,
      });
      return;
    }
    setShowEntryModeModal(true);
  };

  const toggleAllPanels = () => {
    soundEngine.playUiClick();
    setHideAllMenus((prev) => !prev);
  };

  const showLeftDrawer = !hideAllMenus && !leftCollapsed;
  const showRightDrawer = !hideAllMenus && !rightCollapsed;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 select-none overflow-hidden text-white">
      {/* 3D Rotatable Hero Showcase Stage — completely unobstructed in center */}
      <div ref={stageMountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {/* Top Glassmorphic Navigation Bar (Player Identity, Coins, Level + Actions) */}
      <header className="pointer-events-none fixed top-2 inset-x-2 sm:inset-x-4 z-30 flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={onExitTo2D}
            className="px-2.5 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 backdrop-blur-md border border-rose-300/30 text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-lg shrink-0 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>

          {/* Compact Player Card */}
          <div className="bg-zinc-950/60 backdrop-blur-md border border-white/12 rounded-xl px-2.5 py-1 flex items-center gap-2 shadow-lg min-w-0">
            <CharacterAvatar
              character={accountAvatarChar}
              size={30}
              className="rounded-lg border border-amber-400/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-black leading-tight">
                <span className="text-white truncate max-w-[90px] sm:max-w-[130px]">
                  {onlineUsername ? `@${onlineUsername}` : 'ضيف محلي'}
                </span>
                <span className="text-amber-300 tabular-nums shrink-0">Lv.{fpsProfile.level}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <div className="w-14 h-1 bg-white/15 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${xpIntoLevel}%` }} />
                </div>
                <span className="text-[9px] font-bold text-zinc-300 tabular-nums whitespace-nowrap">
                  {getRankTitleAr(fpsProfile.rankPoints)} · {fpsProfile.rankPoints} RP
                </span>
              </div>
            </div>
          </div>

          <div className="bg-zinc-950/60 backdrop-blur-md border border-white/12 rounded-xl px-2.5 py-1.5 flex items-center gap-1 text-[11px] font-black text-amber-300 tabular-nums shadow-lg shrink-0">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span>{coins}</span>
          </div>
        </div>

        {/* Right Action Strip */}
        <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {!isSignedIn && (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => {
                soundEngine.playUiClick();
                setShowFriendsDrawer(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-sky-600/90 hover:bg-sky-500 backdrop-blur-md text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-lg shrink-0 whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span className="hidden md:inline">تسجيل الدخول</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowStatsModal(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-zinc-950/60 hover:bg-zinc-900/80 backdrop-blur-md border border-white/12 text-amber-300 text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-lg shrink-0 whitespace-nowrap"
            title="الإحصائيات والإنجازات"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">الإحصائيات</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowFriendsDrawer((s) => !s);
            }}
            className="relative px-2.5 py-1.5 rounded-xl bg-zinc-950/60 hover:bg-zinc-900/80 backdrop-blur-md border border-white/12 text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-lg shrink-0 whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">الأصدقاء ({activeFriends.length})</span>
            {totalBadgeCount > 0 && (
              <span className="px-1.5 rounded-full bg-rose-500 text-white text-[9px] tabular-nums">
                {totalBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setEditingCustomMap(activeCustomMap);
              setShowMapBuilder(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-zinc-950/60 hover:bg-purple-900/60 backdrop-blur-md border border-purple-400/35 text-purple-200 text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-lg shrink-0 whitespace-nowrap"
            title="إنشاء خريطة 3D"
          >
            <Hammer className="w-3.5 h-3.5" />
            <span className="hidden md:inline">مصمم الخرائط</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowLobbySettings(true);
            }}
            className="p-2 rounded-xl bg-zinc-950/60 hover:bg-zinc-900/80 backdrop-blur-md border border-white/12 text-sky-300 cursor-pointer shadow-lg shrink-0"
            title="الإعدادات"
          >
            <SettingsIcon className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowControllerMapper(true);
            }}
            className={`p-2 rounded-xl backdrop-blur-md border cursor-pointer shadow-lg shrink-0 ${
              psConnected
                ? 'bg-indigo-600/80 border-indigo-300/60 text-white'
                : 'bg-zinc-950/60 border-white/12 hover:border-indigo-400/50 text-indigo-300'
            }`}
            title="يد البلايستيشن"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Live Incoming Squad Invite Floating Banner */}
      {pendingInvite && (
        <div className="pointer-events-auto fixed top-14 left-1/2 -translate-x-1/2 z-40 bg-zinc-950/90 backdrop-blur-md border border-sky-400/70 rounded-2xl px-4 py-2.5 w-[92%] max-w-md shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                دعوة للعب من @{pendingInvite.fromUsername}
              </div>
              <div className="text-[10px] text-sky-300 font-bold truncate">
                فرقة {pendingInvite.squadCode} ·{' '}
                {MODE_CARDS.find((m) => m.id === pendingInvite.mode)?.titleAr ?? pendingInvite.mode}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleReplyInvite(true)}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
            >
              قبول
            </button>
            <button
              type="button"
              onClick={() => handleReplyInvite(false)}
              className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-600 text-zinc-200 cursor-pointer"
              title="رفض"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Live Incoming Custom Room Invite Banner */}
      {pendingCustomInvite && (
        <div className="pointer-events-auto fixed top-26 left-1/2 -translate-x-1/2 z-40 bg-zinc-950/90 backdrop-blur-md border border-amber-400/70 rounded-2xl px-4 py-2.5 w-[92%] max-w-md shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Shield className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                دعوة غرفة مخصصة من @{pendingCustomInvite.fromUsername}
              </div>
              <div className="text-[10px] text-amber-300 font-bold truncate">
                {pendingCustomInvite.roomName} · {pendingCustomInvite.mode.toUpperCase()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const inv = pendingCustomInvite;
                setPendingCustomInvite(null);
                if (inv.id && authUid) {
                  void dismissUnifiedRoomInvite(authUid, inv.id);
                }
                setSquadCode(inv.roomCode);
                setUseSquadRoom(true);
                setShowCustomRoomModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
            >
              دخول
            </button>
            <button
              type="button"
              onClick={() => setPendingCustomInvite(null)}
              className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-600 text-zinc-200 cursor-pointer"
              title="رفض"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {!isSignedIn && authError && (
        <div className="pointer-events-auto fixed top-14 left-1/2 -translate-x-1/2 z-40 bg-rose-950/90 backdrop-blur-md border border-rose-400/60 rounded-2xl px-4 py-2 w-[92%] max-w-md text-xs font-bold text-rose-200 shadow-2xl text-center">
          {authError}
        </div>
      )}

      {isSignedIn && !onlineUsername && !guestMode && (
        <div className="pointer-events-auto fixed top-14 left-1/2 -translate-x-1/2 z-30 bg-zinc-950/90 backdrop-blur-md border border-amber-400/70 rounded-2xl p-3 w-[92%] max-w-md shadow-2xl">
          <div className="text-xs font-black text-amber-300 mb-2">
            اختر اسم المستخدم الفريد الخاص بك للظهور للأصدقاء:
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              placeholder="مثال: ShaashboonPro"
              maxLength={24}
              className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
            />
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSaveUsername(usernameDraft)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black cursor-pointer"
            >
              حفظ
            </button>
            <button
              type="button"
              onClick={() => setGuestMode(true)}
              className="px-2.5 py-1.5 rounded-xl bg-zinc-800 text-zinc-300 text-[11px] font-bold cursor-pointer"
            >
              لاحقاً
            </button>
          </div>
          {authError && <p className="mt-1 text-[11px] text-rose-400 font-bold">{authError}</p>}
        </div>
      )}

      {/* Collapsed Left Panel Re-open Tab */}
      {!hideAllMenus && leftCollapsed && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            setLeftCollapsed(false);
          }}
          className="pointer-events-auto fixed left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 bg-zinc-950/65 hover:bg-zinc-900/85 backdrop-blur-md border border-white/15 rounded-2xl px-2 py-3 flex flex-col items-center gap-1.5 text-[10px] font-black text-amber-300 shadow-xl cursor-pointer transition-transform duration-200 hover:scale-105"
          title="إظهار الأسلحة والمظهر"
        >
          <ChevronRight className="w-4 h-4" />
          <Crosshair className="w-4 h-4" />
          <span className="[writing-mode:vertical-rl]">الأسلحة</span>
        </button>
      )}

      {/* LEFT COMPACT GLASS PANEL (Weapons, Upgrades, Skins, Hero Cosmetics, Dances, Backdrops) */}
      <aside
        className={`pointer-events-auto fixed left-2 sm:left-3 top-14 bottom-20 w-[184px] sm:w-[238px] md:w-[252px] z-20 bg-zinc-950/55 backdrop-blur-md border border-white/12 rounded-2xl flex flex-col overflow-hidden shadow-2xl transition-all duration-300 ease-out ${
          showLeftDrawer
            ? 'translate-x-0 opacity-100'
            : '-translate-x-[115%] opacity-0 pointer-events-none'
        }`}
      >
        {/* Slim Tab Bar + Collapse Button */}
        <div className="flex items-center border-b border-white/10 bg-black/30">
          <div className="flex-1 grid grid-cols-4 text-[10px] font-black">
            {(
              [
                { id: 'armory' as LobbyTab, label: 'السلاح', Icon: Crosshair },
                { id: 'heroes' as LobbyTab, label: 'المظهر', Icon: Palette },
                { id: 'dances' as LobbyTab, label: 'الرقص', Icon: Music },
                { id: 'backdrops' as LobbyTab, label: 'الخلفية', Icon: ImageIcon },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab(t.id);
                }}
                className={`py-2 flex flex-col items-center gap-0.5 cursor-pointer border-b-2 transition-colors ${
                  activeTab === t.id
                    ? 'border-amber-400 text-amber-300 bg-white/5'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <t.Icon className="w-3.5 h-3.5" />
                <span>{t.id === 'dances' ? 'متجر الرقص' : t.label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setLeftCollapsed(true);
            }}
            className="px-2 py-2.5 text-zinc-400 hover:text-white cursor-pointer border-r border-white/10"
            title="طي القائمة"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Compact Content */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 game-scroll">
          {activeTab === 'armory' && (
            <>
              {/* Category Chips */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
                {WEAPON_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setWeaponCategory(cat.id);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[9px] font-black cursor-pointer border whitespace-nowrap shrink-0 transition-colors ${
                      weaponCategory === cat.id
                        ? 'bg-amber-400 text-zinc-950 border-amber-200'
                        : 'bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {cat.labelAr}
                  </button>
                ))}
              </div>

              {/* Compact Weapon Grid */}
              <div className="grid grid-cols-2 gap-1 max-h-40 overflow-y-auto pr-0.5 game-scroll">
                {filteredWeapons.map((w) => {
                  const active = fpsProfile.selectedWeaponId === w.id;
                  const isUnlocked = isWeaponUnlockedForLevel(w.id, fpsProfile.level);
                  const wLvl = selectedWeaponUpgrades[w.id] ?? 1;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => {
                        if (!isUnlocked) return;
                        soundEngine.playUiClick();
                        onUpdateFpsProfile((p) => ({ ...p, selectedWeaponId: w.id }));
                      }}
                      className={`p-1.5 rounded-xl border text-right flex flex-col gap-0.5 transition-colors ${
                        !isUnlocked
                          ? 'bg-black/30 border-white/5 text-zinc-500 opacity-70 cursor-not-allowed'
                          : active
                          ? 'bg-amber-400/20 border-amber-400/80 text-white cursor-pointer'
                          : 'bg-black/35 border-white/10 text-zinc-300 hover:border-white/30 cursor-pointer'
                      }`}
                    >
                      <WeaponThumbnail weaponId={w.id} className="w-full h-7 bg-black/40 rounded-md p-0.5" />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-black truncate">{w.nameAr}</span>
                        {!isUnlocked ? (
                          <Lock className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                        ) : wLvl > 1 ? (
                          <span className="text-[8px] font-black text-emerald-300 shrink-0 tabular-nums">
                            Lv.{wLvl}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Lv 1..5 Weapon Upgrade Panel */}
              <div className="bg-black/40 border border-white/10 rounded-xl p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-black">
                  <span className="text-amber-300 truncate max-w-[130px]">
                    {selectedWeaponSpec.nameAr}
                  </span>
                  <span className="text-emerald-300 tabular-nums shrink-0">
                    Lv.{selectedWeaponLvl}/{MAX_WEAPON_UPGRADE_LEVEL}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[9px] text-zinc-300 tabular-nums">
                  <span>
                    ضرر: {selectedWeaponSpec.damage}
                    {nextWeaponSpec ? ` ← ${nextWeaponSpec.damage}` : ''}
                  </span>
                  <span>
                    مخزن: {selectedWeaponSpec.magSize}
                    {nextWeaponSpec ? ` ← ${nextWeaponSpec.magSize}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={selectedWeaponLvl >= MAX_WEAPON_UPGRADE_LEVEL}
                  onClick={handleUpgradeSelectedWeapon}
                  className={`w-full py-1.5 rounded-lg text-[10px] font-black flex items-center justify-center gap-1.5 transition ${
                    selectedWeaponLvl >= MAX_WEAPON_UPGRADE_LEVEL
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 cursor-default'
                      : coins >= upgradeCost
                      ? 'bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 cursor-pointer'
                      : 'bg-white/10 text-zinc-400 border border-white/10 cursor-pointer'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>
                    {selectedWeaponLvl >= MAX_WEAPON_UPGRADE_LEVEL
                      ? 'مكتمل (أقصى مستوى)'
                      : `ترقية السلاح (${upgradeCost} عملة)`}
                  </span>
                </button>
                {upgradeFlash && (
                  <div className="text-[9px] font-bold text-amber-300 text-center">{upgradeFlash}</div>
                )}
              </div>

              {/* Compact Skin Colors */}
              <div>
                <div className="text-[10px] font-black text-zinc-300 mb-1">لون السلاح</div>
                <div className="flex items-center justify-between gap-1">
                  {WEAPON_SKIN_PRESETS.map((skin) => {
                    const active = fpsProfile.weaponSkinHex === skin.hex;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateFpsProfile((p) => ({ ...p, weaponSkinHex: skin.hex }));
                        }}
                        title={skin.nameAr}
                        className={`w-7 h-7 rounded-full border-2 flex items-center justify-center cursor-pointer transition-transform ${
                          active ? 'border-white scale-110 shadow-md' : 'border-white/25 opacity-80'
                        }`}
                        style={{ backgroundColor: skin.hex }}
                      >
                        {active && <Check className="w-3 h-3 text-zinc-950 drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Scope & Perspective Row */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1">
                  {(Object.keys(SCOPE_SPECS) as FpsScopeType[]).map((sKey) => {
                    const active = fpsProfile.scopeType === sKey;
                    return (
                      <button
                        key={sKey}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateFpsProfile((p) => ({ ...p, scopeType: sKey }));
                        }}
                        className={`px-1.5 py-1 rounded-lg border text-[9px] font-black cursor-pointer truncate ${
                          active
                            ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                            : 'border-white/10 bg-black/30 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {SCOPE_SPECS[sKey].nameAr}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'fps' as FpsPerspective, label: 'منظور أول' },
                      { id: 'tps' as FpsPerspective, label: 'منظور ثالث' },
                    ] as const
                  ).map((pv) => (
                    <button
                      key={pv.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateFpsProfile((p) => ({ ...p, perspective: pv.id }));
                      }}
                      className={`py-1 rounded-lg border text-[9px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                        fpsProfile.perspective === pv.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/10 bg-black/30 text-zinc-400'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>{pv.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'heroes' && (
            <div className="space-y-2.5">
              {/* Advanced Live Cosmetics Editor */}
              <div className="bg-black/40 border border-white/10 rounded-xl p-2 space-y-2">
                <div className="text-[10px] font-black text-amber-300 flex items-center gap-1">
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>تخصيص مظهر البطل 3D</span>
                </div>

                <div>
                  <div className="text-[9px] text-zinc-300 mb-1">لون النظارة والدرع الضوئي</div>
                  <div className="flex items-center gap-1">
                    {VISOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateCosmetics({ visorColor: c })}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${
                          cosmetics.visorColor === c ? 'border-white scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[9px] text-zinc-300 mb-1">لون الهالة والطاقة</div>
                  <div className="flex items-center gap-1">
                    {AURA_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateCosmetics({ auraColor: c })}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${
                          cosmetics.auraColor === c ? 'border-white scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[9px] text-zinc-300 mb-1">لون الدرع الخارجي</div>
                  <div className="flex items-center gap-1">
                    {ARMOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateCosmetics({ armorTint: c })}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${
                          cosmetics.armorTint === c ? 'border-white scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[9px] text-zinc-300 mb-0.5">
                    <span>شدة التوهج</span>
                    <span className="tabular-nums text-amber-300">
                      {Math.round(cosmetics.glowIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={cosmetics.glowIntensity}
                    onChange={(e) => updateCosmetics({ glowIntensity: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenCharacterCreator();
                }}
                className="w-full py-2 rounded-xl bg-gradient-to-l from-purple-600 to-fuchsia-600 text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إنشاء شخصية بصورتك</span>
              </button>

              <div className="space-y-1">
                {ownedHeroes.map((h) => {
                  const active = h.id === selectedCharacterId;
                  return (
                    <div
                      key={h.id}
                      className={`p-1.5 rounded-xl border flex items-center gap-2 text-right ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400/80'
                          : 'bg-black/35 border-white/10 hover:border-white/30'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onSelectCharacter(h.id);
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-right cursor-pointer"
                      >
                        <CharacterAvatar character={h} variant="full" size={34} className="rounded-lg shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-black text-white truncate">{h.nameAr}</div>
                          <div className="text-[9px] text-amber-300 truncate">{h.abilityNameAr}</div>
                        </div>
                      </button>
                      {h.isCustom && onEditCustomCharacter && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            soundEngine.playUiClick();
                            onEditCustomCharacter(h);
                          }}
                          className="p-1.5 rounded-lg bg-purple-600/80 hover:bg-purple-500 text-white cursor-pointer shrink-0"
                          title="تعديل"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'dances' && (() => {
            const ownedDances = getOwnedDances(fpsProfile);
            const wheelDances = getEquippedDanceWheel(fpsProfile);
            const filteredDances = DANCE_CATALOG.filter(
              (d) => danceCategory === 'all' || d.category === danceCategory
            );
            const shownDanceId = previewDance ?? fpsProfile.selectedDance;
            const shownDef = getDanceDef(shownDanceId);

            const handleBuyOrSelectDance = (danceId: Exclude<FpsDanceId, 'none'>) => {
              const def = getDanceDef(danceId);
              if (!def) return;
              const isOwned = ownedDances.includes(danceId);
              if (isOwned) {
                soundEngine.playUiClick();
                setPreviewDance(null);
                onUpdateFpsProfile((p) => {
                  const wheel = getEquippedDanceWheel(p);
                  const nextWheel = wheel.includes(danceId)
                    ? wheel
                    : wheel.length < 6
                    ? [...wheel, danceId]
                    : wheel;
                  return {
                    ...p,
                    selectedDance: danceId,
                    equippedDances: nextWheel,
                  };
                });
                setDanceFeedback(`تم تعيين «${def.nameAr}» كرقصتك الأساسية!`);
                return;
              }
              const requiredWins = def.challengeKey === 'wins_5' ? 5 : 0;
              if (def.rarity === 'challenge' && fpsProfile.wins < requiredWins) {
                soundEngine.playUiClick();
                setDanceFeedback(`تحتاج ${requiredWins} انتصارات لفتح «${def.nameAr}» (لديك ${fpsProfile.wins}).`);
                return;
              }
              const finalPrice = getDanceEffectivePrice(def);
              if (coins < finalPrice) {
                soundEngine.playUiClick();
                setDanceFeedback(`رصيدك غير كافٍ! تحتاج ${finalPrice} عملة (معك ${coins}).`);
                return;
              }
              if (!onSpendCoins) return;
              onSpendCoins(finalPrice);
              soundEngine.playPurchase();
              setPreviewDance(null);
              onUpdateFpsProfile((p) => {
                const nextOwned = Array.from(new Set([...getOwnedDances(p), danceId]));
                const curWheel = getEquippedDanceWheel(p);
                const nextWheel = curWheel.includes(danceId)
                  ? curWheel
                  : curWheel.length < 6
                  ? [...curWheel, danceId]
                  : curWheel;
                return {
                  ...p,
                  ownedDances: nextOwned,
                  equippedDances: nextWheel,
                  selectedDance: danceId,
                };
              });
              setDanceFeedback(`مبروك! اشتريت «${def.nameAr}» بـ ${finalPrice} عملة!`);
            };

            const handleToggleWheelSlot = (danceId: Exclude<FpsDanceId, 'none'>) => {
              soundEngine.playUiClick();
              onUpdateFpsProfile((p) => {
                const cur = getEquippedDanceWheel(p);
                if (cur.includes(danceId)) {
                  if (cur.length <= 1) {
                    setDanceFeedback('يجب إبقاء رقصة واحدة على الأقل في العجلة.');
                    return p;
                  }
                  return { ...p, equippedDances: cur.filter((x) => x !== danceId) };
                }
                if (cur.length >= 6) {
                  setDanceFeedback('عجلة الرقصات تتسع لـ 6 رقصات فقط — أزل واحدة أولاً.');
                  return p;
                }
                return { ...p, equippedDances: [...cur, danceId] };
              });
            };

            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <div>
                    <div className="text-[10px] font-black text-amber-300">متجر رقصات شعشبون 3D</div>
                    <div className="text-[9px] text-zinc-400">
                      المملوكة: {ownedDances.length}/{DANCE_CATALOG.length} · العجلة: {wheelDances.length}/6
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setDanceMusicPreview((v) => !v);
                    }}
                    className={`px-2 py-1 rounded-lg border text-[9px] font-black cursor-pointer ${
                      danceMusicPreview
                        ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-200'
                        : 'bg-black/40 border-white/10 text-zinc-400'
                    }`}
                  >
                    {danceMusicPreview ? 'موسيقى: تشغيل' : 'موسيقى: صامت'}
                  </button>
                </div>

                {/* Live Stage Preview Strip */}
                <div className="bg-black/45 border border-fuchsia-400/30 rounded-xl p-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[9px] font-bold text-fuchsia-300">
                      {previewDance ? 'معاينة حية قبل الشراء:' : 'الرقصة المختارة:'}
                    </div>
                    <div className="text-[11px] font-black text-white truncate">{shownDef?.nameAr ?? 'وقفة القتال'}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setPreviewDance(null);
                      onUpdateFpsProfile((p) => ({ ...p, selectedDance: 'none' }));
                    }}
                    className={`px-2 py-1 rounded-lg border text-[9px] font-black shrink-0 cursor-pointer ${
                      shownDanceId === 'none'
                        ? 'bg-amber-400/25 border-amber-400 text-amber-200'
                        : 'bg-white/5 border-white/15 text-zinc-300 hover:text-white'
                    }`}
                  >
                    وقفة القتال
                  </button>
                </div>

                {danceFeedback && (
                  <div className="bg-amber-500/15 border border-amber-400/40 rounded-lg px-2 py-1 text-[9px] font-bold text-amber-200">
                    {danceFeedback}
                  </div>
                )}

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                  {DANCE_CATEGORY_FILTERS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setDanceCategory(cat.id);
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[9px] font-black border whitespace-nowrap shrink-0 cursor-pointer ${
                        danceCategory === cat.id
                          ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                          : 'bg-white/5 text-zinc-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {cat.labelAr}
                    </button>
                  ))}
                </div>

                {/* Dance Catalog Cards */}
                <div className="space-y-1.5">
                  {filteredDances.map((d) => {
                    const isOwned = ownedDances.includes(d.id);
                    const isSelected = fpsProfile.selectedDance === d.id;
                    const isPreviewing = previewDance === d.id;
                    const inWheel = wheelDances.includes(d.id);
                    const finalPrice = getDanceEffectivePrice(d);
                    const requiredWins = d.challengeKey === 'wins_5' ? 5 : 0;
                    const challengeLocked =
                      !isOwned && d.rarity === 'challenge' && fpsProfile.wins < requiredWins;
                    const tierBadge =
                      d.rarity === 'legendary'
                        ? 'bg-amber-500/25 text-amber-200 border-amber-400/50'
                        : d.rarity === 'rare'
                        ? 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50'
                        : d.rarity === 'challenge'
                        ? 'bg-rose-500/25 text-rose-200 border-rose-400/50'
                        : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40';

                    return (
                      <div
                        key={d.id}
                        className={`rounded-xl border p-2 transition-colors ${
                          isSelected
                            ? 'bg-rose-500/20 border-rose-400'
                            : isPreviewing
                            ? 'bg-fuchsia-500/20 border-fuchsia-400'
                            : 'bg-black/40 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="text-[11px] font-black text-white">{d.nameAr}</span>
                              {d.id === 'scuba_dance' && (
                                <span className="px-1.5 py-0.2 rounded bg-cyan-500/30 border border-cyan-400/60 text-[8px] font-black text-cyan-200">
                                  جديد
                                </span>
                              )}
                            </div>
                            <div className="text-[9px] text-zinc-400 leading-tight mt-0.5">{d.subtitleAr}</div>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded border text-[8px] font-black shrink-0 ${tierBadge}`}>
                            {getDanceRarityLabelAr(d.rarity)}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-1 flex-wrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setPreviewDance(isPreviewing ? null : d.id);
                              }}
                              className={`px-2 py-1 rounded-lg border text-[9px] font-black cursor-pointer flex items-center gap-1 ${
                                isPreviewing
                                  ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                                  : 'bg-white/5 text-zinc-200 border-white/15 hover:bg-white/15'
                              }`}
                            >
                              <Eye className="w-2.5 h-2.5" />
                              <span>{isPreviewing ? 'إيقاف' : 'معاينة'}</span>
                            </button>

                            {isOwned && (
                              <button
                                type="button"
                                onClick={() => handleToggleWheelSlot(d.id)}
                                className={`px-2 py-1 rounded-lg border text-[9px] font-black cursor-pointer ${
                                  inWheel
                                    ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                                    : 'bg-white/5 border-white/15 text-zinc-300 hover:text-white'
                                }`}
                              >
                                {inWheel ? 'في العجلة ✓' : '+ للعجلة'}
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleBuyOrSelectDance(d.id)}
                            className={`px-2.5 py-1 rounded-lg text-[9px] font-black cursor-pointer flex items-center gap-1 ${
                              isSelected
                                ? 'bg-rose-500 text-white'
                                : isOwned
                                ? 'bg-sky-500/25 border border-sky-400/60 text-sky-200 hover:bg-sky-500/40'
                                : challengeLocked
                                ? 'bg-zinc-800 border border-white/10 text-zinc-400'
                                : coins >= finalPrice
                                ? 'bg-gradient-to-l from-amber-400 to-orange-500 text-zinc-950'
                                : 'bg-white/10 border border-white/15 text-zinc-400'
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <Flame className="w-2.5 h-2.5" />
                                <span>الأساسية ✓</span>
                              </>
                            ) : isOwned ? (
                              <span>اختيار</span>
                            ) : challengeLocked ? (
                              <>
                                <Lock className="w-2.5 h-2.5" />
                                <span>{requiredWins} فوز</span>
                              </>
                            ) : (
                              <>
                                <Coins className="w-2.5 h-2.5" />
                                {d.discountPercent ? (
                                  <span>
                                    <s className="opacity-60 ml-1">{d.price}</s>
                                    {finalPrice}
                                  </span>
                                ) : (
                                  <span>{finalPrice} شراء</span>
                                )}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {activeTab === 'backdrops' && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-black text-amber-300">خلفية المسرح</div>
              {LOBBY_BACKDROPS.map((bg) => {
                const active = fpsProfile.lobbyBgId === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateFpsProfile((p) => ({ ...p, lobbyBgId: bg.id as LobbyBgId }));
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl border flex items-center justify-between text-[11px] font-black cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-white/10 bg-black/35 text-zinc-300 hover:border-white/30'
                    }`}
                  >
                    <span>{bg.nameAr}</span>
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/50"
                      style={{ backgroundColor: bg.bannerColor }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Collapsed Right Panel Re-open Tab */}
      {!hideAllMenus && rightCollapsed && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            setRightCollapsed(false);
          }}
          className="pointer-events-auto fixed right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 bg-zinc-950/65 hover:bg-zinc-900/85 backdrop-blur-md border border-white/15 rounded-2xl px-2 py-3 flex flex-col items-center gap-1.5 text-[10px] font-black text-sky-300 shadow-xl cursor-pointer transition-transform duration-200 hover:scale-105"
          title="إظهار أوضاع اللعب والخرائط"
        >
          <ChevronLeft className="w-4 h-4" />
          <Swords className="w-4 h-4" />
          <span className="[writing-mode:vertical-rl]">الأوضاع</span>
        </button>
      )}

      {/* RIGHT COMPACT GLASS PANEL (Modes, Maps, Squad) */}
      <aside
        className={`pointer-events-auto fixed right-2 sm:right-3 top-14 bottom-20 w-[184px] sm:w-[238px] md:w-[252px] z-20 bg-zinc-950/55 backdrop-blur-md border border-white/12 rounded-2xl flex flex-col overflow-hidden shadow-2xl transition-all duration-300 ease-out ${
          showRightDrawer
            ? 'translate-x-0 opacity-100'
            : 'translate-x-[115%] opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/10 bg-black/30">
          <span className="text-[11px] font-black text-amber-300 flex items-center gap-1">
            <Swords className="w-3.5 h-3.5" /> أوضاع القتال والخرائط
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setRightCollapsed(true);
            }}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            title="طي القائمة"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 game-scroll">
          {/* Compact Game Mode List */}
          <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5 game-scroll">
            {MODE_CARDS.map((mc) => {
              const active = selectedMode === mc.id;
              return (
                <button
                  key={mc.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedMode(mc.id);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-xl border text-right transition-colors cursor-pointer ${
                    active
                      ? 'bg-gradient-to-l from-amber-500/25 to-rose-600/20 border-amber-400/80'
                      : 'bg-black/35 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-black text-white truncate">{mc.titleAr}</span>
                    <span
                      className={`text-[9px] font-black shrink-0 ${
                        mc.ranked ? 'text-amber-300' : 'text-sky-300'
                      }`}
                    >
                      {mc.badgeAr}
                    </span>
                  </div>
                  <p className="text-[9px] text-zinc-400 truncate mt-0.5">{mc.subtitleAr}</p>
                </button>
              );
            })}
          </div>

          {/* Compact 3D Maps Selector */}
          <div className="bg-black/35 border border-white/10 rounded-xl p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-black text-sky-300">
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3" /> الخرائط 3D
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setEditingCustomMap(activeCustomMap);
                    setShowMapBuilder(true);
                  }}
                  className="px-1.5 py-0.5 rounded bg-purple-600/85 hover:bg-purple-500 text-[9px] text-white cursor-pointer"
                >
                  + صمم
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUpdateFpsProfile((p) => ({ ...p, selectedMapId: 'auto' }));
                  }}
                  className={`px-1.5 py-0.5 rounded text-[9px] cursor-pointer ${
                    mapSelection === 'auto'
                      ? 'bg-sky-400 text-zinc-950'
                      : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  تلقائي
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1 max-h-28 overflow-y-auto game-scroll">
              {FPS_MAPS.filter((m) => m.id !== 'custom_map').map((m) => {
                const isSelected = resolvedMapId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateFpsProfile((p) => ({ ...p, selectedMapId: m.id }));
                    }}
                    className={`p-1 rounded-lg border text-right cursor-pointer transition ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-white/10 bg-black/30 text-zinc-400 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[9px] font-black truncate">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: m.accentHex }}
                      />
                      <span className="truncate">{m.nameAr}</span>
                    </div>
                  </button>
                );
              })}
              {customMaps.map((cm) => {
                const isSelected =
                  resolvedMapId === 'custom_map' && activeCustomMap?.id === cm.id;
                return (
                  <button
                    key={cm.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateFpsProfile((p) => ({
                        ...p,
                        selectedMapId: 'custom_map',
                        selectedCustomMapId: cm.id,
                      }));
                    }}
                    className={`p-1 rounded-lg border text-right cursor-pointer transition ${
                      isSelected
                        ? 'border-purple-400 bg-purple-500/25 text-white'
                        : 'border-purple-500/30 bg-black/30 text-purple-200 hover:border-purple-400'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[9px] font-black truncate">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-purple-400" />
                      <span className="truncate">{cm.name}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedMode === 'weapon_master' && (
            <div className="bg-black/40 border border-amber-400/40 rounded-xl p-2 space-y-1">
              <div className="text-[10px] font-black text-amber-300 flex items-center gap-1">
                <Target className="w-3 h-3" />
                <span>سلاح سيد السلاح:</span>
              </div>
              <div className="grid grid-cols-2 gap-1 max-h-24 overflow-y-auto game-scroll">
                {WEAPON_LIST.filter((w) => w.id !== 'knife').map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWmWeapon(w.id)}
                    className={`px-1.5 py-1 rounded-lg border text-[9px] font-bold truncate cursor-pointer ${
                      wmWeapon === w.id
                        ? 'bg-amber-400 text-zinc-950 border-amber-200'
                        : 'bg-black/30 text-zinc-300 border-white/10'
                    }`}
                  >
                    {w.nameAr}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Compact Squad Section */}
          <div className="bg-black/35 border border-white/10 rounded-xl p-2 space-y-1.5">
            <label className="flex items-center justify-between text-[10px] font-bold text-zinc-200 cursor-pointer">
              <span className="flex items-center gap-1">
                <Users className="w-3 h-3 text-sky-400" />
                <span>فرقة أونلاين (4 لاعبين)</span>
              </span>
              <input
                type="checkbox"
                checked={useSquadRoom}
                onChange={(e) => setUseSquadRoom(e.target.checked)}
                className="accent-amber-400"
              />
            </label>

            {useSquadRoom && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={squadCode}
                    onChange={(e) => setSquadCode(e.target.value.toUpperCase())}
                    maxLength={10}
                    className="flex-1 bg-black/50 border border-white/15 rounded-lg px-2 py-0.5 text-[10px] font-black text-amber-300 uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(squadCode).catch(() => {});
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-white/10 text-zinc-200 text-[9px] font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                    <span>نسخ</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {[0, 1, 2, 3].map((idx) => {
                    const member = squadRoom?.members[idx];
                    if (!member) {
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setFriendsTab('friends');
                            setShowFriendsDrawer(true);
                          }}
                          className="p-1 rounded-lg border border-dashed border-sky-400/40 bg-black/30 hover:border-sky-400 flex flex-col items-center justify-center text-[8px] text-sky-300 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>دعوة</span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={member.uid}
                        className={`p-1 rounded-lg border text-center ${
                          member.isLeader
                            ? 'border-amber-400/70 bg-amber-500/15'
                            : member.ready
                            ? 'border-emerald-400/70 bg-emerald-500/15'
                            : 'border-white/15 bg-black/40'
                        }`}
                      >
                        <div className="text-[8px] font-black text-white truncate">
                          {member.isLeader && <Crown className="w-2.5 h-2.5 inline text-amber-300" />}
                          {member.username}
                        </div>
                        <div className="text-[7px] text-zinc-300">
                          {member.isLeader ? 'قائد' : member.ready ? 'جاهز' : 'انتظار'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!isSquadLeader && (
                  <button
                    type="button"
                    onClick={handleToggleReady}
                    className={`w-full py-1 rounded-lg text-[10px] font-black cursor-pointer border ${
                      localReady
                        ? 'bg-emerald-500 text-zinc-950 border-emerald-300'
                        : 'bg-black/40 text-amber-300 border-amber-400/50'
                    }`}
                  >
                    {localReady ? '✓ مستعد' : 'استعداد'}
                  </button>
                )}
              </div>
            )}

            {squadError && (
              <div className="rounded-lg border border-rose-500/50 bg-rose-950/60 px-2 py-1 text-[9px] font-bold text-rose-200">
                {squadError}
              </div>
            )}

            <div className="flex items-center gap-1">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleJoinSquadByCode();
                }}
                placeholder="كود غرفة/فرقة..."
                maxLength={18}
                className="flex-1 bg-black/50 border border-white/15 rounded-lg px-2 py-1 text-[9px] text-white uppercase"
              />
              <button
                type="button"
                onClick={() => void handleJoinSquadByCode()}
                className="px-2 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[9px] font-black cursor-pointer"
              >
                انضمام
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* BOTTOM ACTION DOCK: Main Play CTA + Create Room + Hide/Show Menus Toggle */}
      <div className="pointer-events-none fixed bottom-2.5 inset-x-2 z-30 flex items-center justify-center">
        <div className="pointer-events-auto bg-zinc-950/65 backdrop-blur-md border border-white/12 rounded-2xl px-2.5 py-2 flex items-center gap-2 shadow-2xl max-w-full">
          <button
            type="button"
            onClick={toggleAllPanels}
            className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-100 text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            title={hideAllMenus ? 'إظهار القوائم' : 'إخفاء القوائم لرؤية البطل'}
          >
            {hideAllMenus ? <Eye className="w-4 h-4 text-amber-300" /> : <EyeOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{hideAllMenus ? 'إظهار القوائم' : 'إخفاء القوائم'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowCustomRoomModal(true);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-amber-400/50 text-amber-300 text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-transform active:scale-95"
          >
            <Shield className="w-4 h-4" />
            <span>إنشاء غرفة</span>
          </button>

          <button
            type="button"
            onClick={launchPlay}
            disabled={Boolean(useSquadRoom && squadRoom && !isSquadLeader)}
            className={`px-6 sm:px-8 py-2.5 rounded-xl font-black text-sm sm:text-base flex items-center justify-center gap-2 transition-transform whitespace-nowrap ${
              useSquadRoom && squadRoom && !isSquadLeader
                ? 'bg-zinc-800 text-amber-300 border border-amber-400/40 cursor-not-allowed'
                : 'bg-gradient-to-l from-yellow-300 via-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 shadow-[0_0_24px_rgba(251,191,36,0.4)] cursor-pointer active:scale-95'
            }`}
          >
            <Play className="w-5 h-5 fill-current" />
            <span>
              {useSquadRoom && squadRoom && !isSquadLeader
                ? `بانتظار القائد`
                : useSquadRoom && squadRoom && squadRoom.members.length > 1
                ? `العب الآن (${squadRoom.members.length}/4)`
                : 'العب الآن'}
            </span>
          </button>

          <div className="hidden lg:flex items-center gap-3 px-2 text-[11px] font-bold text-zinc-300 tabular-nums border-r border-white/10 pr-3">
            <span>فوز: {fpsProfile.wins}</span>
            <span aria-hidden="true">·</span>
            <span>قتلى: {fpsProfile.kills}</span>
          </div>
        </div>
      </div>

      {/* Stats & FPS Achievements Modal */}
      {showStatsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950/95 border border-white/15 rounded-3xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2 text-amber-300 font-black">
                <Trophy className="w-5 h-5" />
                <span>إحصائيات حرب شعشبون والإنجازات</span>
              </div>
              <button
                type="button"
                onClick={() => setShowStatsModal(false)}
                className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4 game-scroll">
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'المباريات', val: stats.matchesPlayed },
                  { label: 'الانتصارات', val: fpsProfile.wins },
                  { label: 'إجمالي القتلى', val: fpsProfile.kills },
                  { label: 'إصابات الرأس', val: stats.headshots },
                  { label: 'أطول سلسلة', val: stats.bestKillstreak },
                  { label: 'أفضل موجة بقاء', val: stats.survivalBestWave },
                ].map((item) => (
                  <div key={item.label} className="bg-black/40 border border-white/10 rounded-xl p-2.5">
                    <div className="text-[10px] text-zinc-400 font-bold">{item.label}</div>
                    <div className="text-lg font-black text-amber-300 tabular-nums mt-0.5">
                      {item.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-black text-white flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <span>إنجازات الساحة</span>
                </div>
                {FPS_ACHIEVEMENTS.map((ach) => {
                  const done = Boolean(fpsProfile.fpsAchievements?.[ach.id]);
                  return (
                    <div
                      key={ach.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                        done
                          ? 'bg-emerald-500/15 border-emerald-400/50'
                          : 'bg-black/35 border-white/10 opacity-75'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black text-white">{ach.titleAr}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">{ach.descAr}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] font-black text-amber-300 tabular-nums">
                          +{ach.rewardCoins} عملة
                        </div>
                        <div
                          className={`text-[10px] font-bold ${
                            done ? 'text-emerald-300' : 'text-zinc-500'
                          }`}
                        >
                          {done ? 'مكتمل ✓' : 'قيد التقدم'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Real Firestore Friends & Squad Modal */}
      {showFriendsDrawer && (
        <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-emerald-400/50 rounded-3xl w-full max-w-lg max-h-[86vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-emerald-300 font-black">
                <UserPlus className="w-5 h-5" />
                <span>الأصدقاء والفرقة الحقيقية</span>
              </div>
              <div className="flex items-center gap-2">
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="px-2.5 py-1 rounded-xl bg-zinc-800 hover:bg-rose-700 text-zinc-300 hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>خروج</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowFriendsDrawer(false)}
                  className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 border-b border-zinc-800 bg-zinc-900/70 text-xs font-black">
              <button
                type="button"
                onClick={() => setFriendsTab('friends')}
                className={`py-2.5 border-b-2 cursor-pointer ${
                  friendsTab === 'friends'
                    ? 'border-emerald-400 text-emerald-300 bg-zinc-950'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                الأصدقاء ({activeFriends.length})
              </button>
              <button
                type="button"
                onClick={() => setFriendsTab('incoming')}
                className={`py-2.5 border-b-2 cursor-pointer flex items-center justify-center gap-1 ${
                  friendsTab === 'incoming'
                    ? 'border-amber-400 text-amber-300 bg-zinc-950'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>الواردة ({incomingReqs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setFriendsTab('outgoing')}
                className={`py-2.5 border-b-2 cursor-pointer ${
                  friendsTab === 'outgoing'
                    ? 'border-sky-400 text-sky-300 bg-zinc-950'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                المرسلة ({outgoingReqs.length})
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto game-scroll">
              {!isSignedIn && (
                <UnifiedAuthCard
                  authBusy={authBusy}
                  authError={authError}
                  onGoogleLogin={onLoginWithGoogle}
                  onGuestLogin={onGuestLogin}
                  onLogin={onLoginWithUsername}
                  onRegister={onRegisterWithUsername}
                  accentColor="amber"
                  title="تسجيل الدخول — حرب شعشبون"
                  subtitle="سجّل دخولك بحساب جوجل لحفظ رتبتك واللعب أونلاين، أو ادخل كضيف."
                  compact
                />
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="ابحث باسم مستخدم صديقك..."
                  className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  disabled={searchingFriend}
                  onClick={() => void handleSendFriendRequest()}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>إرسال</span>
                </button>
              </div>

              {friendFeedback && (
                <div className="text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-400/40 rounded-xl px-3 py-2">
                  {friendFeedback}
                </div>
              )}

              {friendsTab === 'friends' && (
                <>
                  <div>
                    <div className="text-xs font-black text-zinc-300 mb-2">
                      أصدقاؤك ({activeFriends.length})
                    </div>
                    {activeFriends.length === 0 ? (
                      <p className="text-xs text-zinc-500 bg-zinc-900 rounded-xl p-3">
                        لا يوجد أصدقاء بعد. ابحث باسم مستخدم صديقك بالأعلى!
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {activeFriends.map((fr) => {
                          const live = onlinePeers.find((u) => u.uid === fr.uid);
                          const inMySquad = squadRoom?.members.some((m) => m.uid === fr.uid);
                          return (
                            <div
                              key={fr.uid}
                              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <CharacterAvatar
                                  character={getCharacterById(fr.characterId ?? 'mc_flame_hood')}
                                  size={30}
                                  className="rounded-lg border border-zinc-700 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-white truncate">
                                    @{fr.username}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 truncate">
                                    {live
                                      ? `${live.status} ${live.roomCode ? `(${live.roomCode})` : ''}`
                                      : 'غير متصل حالياً'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={inMySquad}
                                  onClick={() => handleInviteFriendToSquad(fr.uid, fr.username)}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                                    inMySquad
                                      ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-500/40'
                                      : 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                                  }`}
                                >
                                  {inMySquad ? 'بالفرقة ✓' : 'دعوة'}
                                </button>
                                {live?.roomCode && !inMySquad && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSquadCode(live.roomCode);
                                      setUseSquadRoom(true);
                                      setShowFriendsDrawer(false);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-sky-500 text-zinc-950 text-[10px] font-black cursor-pointer"
                                  >
                                    انضمام
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveFriend(fr.uid)}
                                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-400 hover:text-white cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {onlinePeers.length > 0 && (
                    <div>
                      <div className="text-xs font-black text-sky-300 mb-2 flex items-center gap-1.5">
                        <Wifi className="w-3.5 h-3.5" />
                        <span>لاعبون متصلون الآن</span>
                      </div>
                      <div className="space-y-1.5">
                        {onlinePeers.map((op) => {
                          const alreadyFriend = activeFriends.some((f) => f.uid === op.uid);
                          const alreadySent = outgoingReqs.some((r) => r.toUid === op.uid);
                          return (
                            <div
                              key={op.uid}
                              className="bg-zinc-900/70 border border-sky-500/30 rounded-xl px-3 py-2 flex items-center justify-between text-xs gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-black text-white">@{op.username}</span>
                                <span className="text-[10px] text-sky-300 mr-2">{op.status}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!alreadyFriend && !alreadySent && isSignedIn && !op.uid.startsWith('guest_') && (
                                  <button
                                    type="button"
                                    onClick={() => void handleSendFriendRequest(op.username)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black cursor-pointer"
                                  >
                                    + صداقة
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleInviteFriendToSquad(op.uid, op.username)}
                                  className="px-2.5 py-1 rounded-lg bg-sky-500 text-zinc-950 text-[10px] font-black cursor-pointer"
                                >
                                  دعوة
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {friendsTab === 'incoming' && (
                <div className="space-y-2">
                  {incomingReqs.length === 0 ? (
                    <p className="text-xs text-zinc-500 bg-zinc-900 rounded-xl p-4 text-center">
                      لا توجد طلبات صداقة واردة حالياً.
                    </p>
                  ) : (
                    incomingReqs.map((req) => (
                      <div
                        key={req.id}
                        className="bg-zinc-900 border border-amber-400/40 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">@{req.fromUsername}</div>
                          <div className="text-[10px] text-amber-300">يرغب في إضافتك كصديق</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleRespondRequest(req, true)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>قبول</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRespondRequest(req, false)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                          >
                            رفض
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {friendsTab === 'outgoing' && (
                <div className="space-y-2">
                  {outgoingReqs.length === 0 ? (
                    <p className="text-xs text-zinc-500 bg-zinc-900 rounded-xl p-4 text-center">
                      لم ترسل أي طلبات صداقة معلقة.
                    </p>
                  ) : (
                    outgoingReqs.map((req) => (
                      <div
                        key={req.id}
                        className="bg-zinc-900 border border-sky-400/40 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">@{req.toUsername}</div>
                          <div className="text-[10px] text-sky-300">بانتظار الموافقة...</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCancelRequest(req.id)}
                          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-200 hover:text-white text-xs font-bold cursor-pointer"
                        >
                          إلغاء الطلب
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dedicated CREATE ROOM Modal (with 3D Map Importer wired!) */}
      {showCustomRoomModal && (
        <HarbCustomRoomView
          onSendPacket={(t, p) => {
            void handleCustomRoomPacket(t, p);
          }}
          effectiveUid={effectiveUid}
          effectiveName={effectiveName}
          selectedCharacterId={selectedCharacterId}
          weaponId={fpsProfile.selectedWeaponId}
          skinHex={fpsProfile.weaponSkinHex}
          friends={activeFriends}
          onlinePeers={onlinePeers}
          currentRoom={customRoom}
          publicRooms={publicCustomRooms}
          customMaps={customMaps}
          selectedCustomMapId={fpsProfile.selectedCustomMapId}
          onSelectCustomMap={(mapId) =>
            onUpdateFpsProfile((p) => ({ ...p, selectedCustomMapId: mapId }))
          }
          onOpenMapBuilder={() => {
            setShowCustomRoomModal(false);
            setEditingCustomMap(activeCustomMap);
            setShowMapBuilder(true);
          }}
          onSaveCustomMap={onSaveCustomMap}
          onDeleteCustomMap={onDeleteCustomMap}
          roomFeedback={customRoomFeedback}
          onClearFeedback={() => setCustomRoomFeedback(null)}
          onClose={() => setShowCustomRoomModal(false)}
        />
      )}

      {/* Interactive 3D Map Builder & Image/Sketch Converter Modal */}
      <MapBuilderModal
        open={showMapBuilder}
        ownerUid={effectiveUid}
        ownerName={effectiveName}
        savedMaps={customMaps}
        initialMap={editingCustomMap}
        onSaveMap={onSaveCustomMap}
        onDeleteMap={onDeleteCustomMap}
        onSelectForPlay={(mapDef) => {
          onUpdateFpsProfile((p) => ({
            ...p,
            selectedMapId: 'custom_map',
            selectedCustomMapId: mapDef.id,
          }));
          setShowMapBuilder(false);
          onStartMatch({
            mode: selectedMode === 'battle_royale' ? 'tdm' : selectedMode,
            mapId: 'custom_map',
            customMapData: mapDef,
            roomCode: 'SOLO',
            transportMode: 'solo',
            wmPlayerWeapon: wmWeapon,
          });
        }}
        onClose={() => setShowMapBuilder(false)}
      />

      {/* Unified 3-Mode Play Selector */}
      {showEntryModeModal && (
        <GameEntryModeModal
          gameId="harb_fps"
          gameTitleAr={`حرب شعشبون 3D — ${MODE_CARDS.find((m) => m.id === selectedMode)?.titleAr ?? selectedMode}`}
          gameSubtitleAr="اختر طريقة الدخول: لعب فردي بدون إنترنت، أونلاين عبر Firebase، أو بلوتوث مباشر"
          username={effectiveName}
          isFirebaseAuthenticated={isFirebaseAuthed}
          accentColor="amber"
          defaultRoomPrefix="HARB"
          onSelectSolo={() => {
            setShowEntryModeModal(false);
            onStartMatch({
              mode: selectedMode,
              mapId: resolvedMapId,
              customMapData: resolvedMapId === 'custom_map' ? activeCustomMap : null,
              roomCode: 'SOLO',
              transportMode: 'solo',
              wmPlayerWeapon: wmWeapon,
            });
          }}
          onStartMultiplayer={async (sel: UnifiedModeSelection) => {
            const code = normalizeRoomCode(sel.roomCode || '', 'HARB');
            if ((sel.transportMode ?? 'online') === 'online') {
              const existing = await fetchUnifiedRoom<{
                kind?: string;
                mode?: FpsGameMode;
                mapId?: FpsMapId | 'auto';
                customRoom?: FpsCustomRoomState;
                launch?: {
                  mode: FpsGameMode;
                  mapId: FpsMapId;
                  customMapData?: CustomMapDef | null;
                  durationSec?: number;
                  noBots?: boolean;
                };
              }>('harb_fps', code);
              if (existing?.meta?.kind === 'custom' && existing.status !== 'playing') {
                setShowEntryModeModal(false);
                setSquadCode(code);
                setUseSquadRoom(true);
                setShowCustomRoomModal(true);
                return;
              }
              const launchMeta = existing?.meta?.launch;
              const resolvedMatchMode = launchMeta?.mode ?? selectedMode;
              const resolvedMatchMap = launchMeta?.mapId ?? resolvedMapId;
              const resolvedCustomMap =
                launchMeta?.customMapData ??
                existing?.meta?.customRoom?.customMapData ??
                (resolvedMatchMap === 'custom_map' ? activeCustomMap : null);
              setShowEntryModeModal(false);
              onStartMatch({
                mode: resolvedMatchMode,
                mapId: resolvedMatchMap,
                customMapData: resolvedCustomMap,
                roomCode: code,
                transportMode: 'online',
                customDurationSec: launchMeta?.durationSec,
                customNoBots: launchMeta?.noBots,
                wmPlayerWeapon: wmWeapon,
              });
              return;
            }
            setShowEntryModeModal(false);
            onStartMatch({
              mode: selectedMode,
              mapId: resolvedMapId,
              customMapData: resolvedMapId === 'custom_map' ? activeCustomMap : null,
              roomCode: code,
              transportMode: sel.transportMode ?? 'online',
              bluetoothRole: sel.bluetoothRole,
              bluetoothEndpointId: sel.bluetoothEndpointId,
              wmPlayerWeapon: wmWeapon,
            });
          }}
          onOpenAuth={() => {
            setShowEntryModeModal(false);
            setShowFriendsDrawer(true);
          }}
          onClose={() => setShowEntryModeModal(false)}
        />
      )}

      {/* Dedicated Lobby Settings Screen */}
      {showLobbySettings && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-sky-500/50 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-base text-white">
                <SettingsIcon className="w-5 h-5 text-sky-400" />
                <span>إعدادات حرب شعشبون</span>
              </div>
              <button
                type="button"
                onClick={() => setShowLobbySettings(false)}
                className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto game-scroll text-xs">
              <div className="bg-indigo-950/60 border border-indigo-400/50 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-black text-sm text-indigo-200 flex items-center gap-1.5">
                    <Gamepad2 className="w-4 h-4 text-indigo-300" />
                    <span>تخصيص أزرار يد البلايستيشن</span>
                  </div>
                  <div className="text-[11px] text-zinc-300 mt-0.5">
                    {psConnected
                      ? 'اليد متصلة الآن — خصص كل زر بالوظيفة التي تناسبك'
                      : 'خصص أزرار التحكم قبل بدء القتال'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowLobbySettings(false);
                    setShowControllerMapper(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black shrink-0 cursor-pointer"
                >
                  تخصيص
                </button>
              </div>

              <div>
                <div className="text-zinc-300 font-bold mb-1.5">جودة الرسومات</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => patchSettings({ graphicsQuality: q })}
                      className={`py-2 rounded-xl font-black border cursor-pointer ${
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
                  <div className="flex justify-between text-zinc-300 font-bold mb-1">
                    <span>دقة العرض</span>
                    <span className="text-amber-300 tabular-nums">
                      {Math.round((settings.renderScale ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={settings.renderScale ?? 1}
                    onChange={(e) => patchSettings({ renderScale: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-zinc-300 font-bold mb-1">
                    <span>حساسية التصويب</span>
                    <span className="text-amber-300 tabular-nums">
                      {(settings.cameraSensitivity ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={settings.cameraSensitivity ?? 1}
                    onChange={(e) => patchSettings({ cameraSensitivity: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-zinc-300 font-bold mb-1">
                  <span>زاوية الرؤية (FOV)</span>
                  <span className="text-amber-300 tabular-nums">{settings.fov ?? 78}°</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={105}
                  step={1}
                  value={settings.fov ?? 78}
                  onChange={(e) => patchSettings({ fov: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>

              <div>
                <div className="text-zinc-300 font-bold mb-1.5">حد الإطارات (FPS)</div>
                <div className="grid grid-cols-3 gap-2">
                  {([30, 60, 120] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => patchSettings({ fpsCap: fps })}
                      className={`py-2 rounded-xl font-black border cursor-pointer ${
                        (settings.fpsCap ?? 60) === fps
                          ? 'bg-sky-500 text-white border-sky-300'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {fps} FPS
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-zinc-300 mb-1">
                    <span>صوت الموسيقى</span>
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
                    <span>المؤثرات الصوتية</span>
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
                <div className="font-black text-sky-300">إعدادات أزرار اللمس والهاتف</div>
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
                      <span>حجم الأزرار</span>
                      <span>{Math.round(lobbyTouchLayout.scale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.75}
                      max={1.3}
                      step={0.05}
                      value={lobbyTouchLayout.scale}
                      onChange={(e) =>
                        patchSettings({
                          touchLayout: { ...lobbyTouchLayout, scale: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-400 mb-1">
                      <span>الشفافية</span>
                      <span>{Math.round(lobbyTouchLayout.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={1.0}
                      step={0.05}
                      value={lobbyTouchLayout.opacity}
                      onChange={(e) =>
                        patchSettings({
                          touchLayout: { ...lobbyTouchLayout, opacity: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowLobbySettings(false)}
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black cursor-pointer"
              >
                حفظ وإغلاق الإعدادات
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
    </div>
  );
};
