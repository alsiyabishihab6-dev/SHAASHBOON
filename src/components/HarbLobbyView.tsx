import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Coins,
  Copy,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  Image as ImageIcon,
  LogIn,
  LogOut,
  MapPin,
  Music,
  Pencil,
  Play,
  Plus,
  Send,
  Settings as SettingsIcon,
  Shield,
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
} from 'lucide-react';
import { CHARACTERS, getCharacterById } from '../game/characters/characterRegistry';
import { soundEngine } from '../game/audio/soundEngine';
import { apiFetch, getWsUrl } from '../game/network/serverUrl';
import {
  cancelOutgoingFriendRequest,
  FriendWithAvatar,
  getActiveGuestUser,
  removeFriendRecord,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../game/platform/guestClient';
import { FPS_MAPS, getDefaultMapForMode } from '../game/fps3d/HarbShaashboonEngine';
import {
  HarbShaashboonLobbyStage,
  LOBBY_BACKDROPS,
  LobbyBgId,
} from '../game/fps3d/HarbShaashboonLobbyStage';
import {
  SCOPE_SPECS,
  WEAPON_CATEGORIES,
  WEAPON_LIST,
  WEAPON_SKIN_PRESETS,
} from '../game/fps3d/weapons3d';
import {
  CharacterDef,
  FpsCustomRoomInvite,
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
import { HarbCustomRoomView, PublicCustomRoomListing } from './HarbCustomRoomView';
import { PsControllerMapperModal } from './PsControllerMapperModal';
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
  settings: GameSettings;
  psConnected?: boolean;
  isSignedIn: boolean;
  onlineUsername: string | null;
  playerId?: string | null;
  authUid: string | null;
  authBusy: boolean;
  authError: string | null;
  onBootstrapSession?: () => Promise<void>;
  onOpenProfile?: () => void;
  onSaveUsername: (name: string) => Promise<void>;
  onSelectCharacter: (charId: string) => void;
  onOpenCharacterCreator: () => void;
  onEditCustomCharacter?: (charDef: CharacterDef) => void;
  onUpdateFpsProfile: (updater: (prev: FpsPlayerProfile) => FpsPlayerProfile) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onStartMatch: (opts: {
    mode: FpsGameMode;
    mapId: FpsMapId;
    roomCode: string;
    wmPlayerWeapon: FpsWeaponId;
    customDurationSec?: number;
    customNoBots?: boolean;
    preferredTeam?: 'blue' | 'red';
  }) => void;
  onExitTo2D: () => void;
}

type LobbyTab = 'heroes' | 'armory' | 'dances' | 'backdrops';

const DANCE_OPTIONS: Array<{ id: FpsDanceId; nameAr: string }> = [
  { id: 'none', nameAr: 'وقفة القتال' },
  { id: 'victory_spin', nameAr: 'دوران النصر' },
  { id: 'flame_groove', nameAr: 'رقصة الشعلة' },
  { id: 'moon_hop', nameAr: 'قفزة القمر' },
  { id: 'hero_salute', nameAr: 'تحية البطل' },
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
    subtitleAr: 'جزيرة كبرى مفتوحة · 33 مقاتل · منطقة خطر متقلصة',
    badgeAr: 'مصنف RP',
    ranked: true,
  },
  {
    id: 'quad_team',
    titleAr: 'فريق رباعي (4 ضد 4 أونلاين)',
    subtitleAr: 'انزل مع 3 أصدقاء على المنصة · أول فريق يصل 35 قتلة يفوز',
    badgeAr: 'فريق 4',
    ranked: true,
  },
  {
    id: 'tdm',
    titleAr: 'قتل الفرق (4 ضد 4)',
    subtitleAr: 'الأزرق ضد الأحمر · أول فريق يصل 25 قتلة يفوز',
    badgeAr: 'فريق',
  },
  {
    id: 'domination',
    titleAr: 'السيطرة (A / B / C)',
    subtitleAr: 'استولِ على النقاط الثلاث واجمع 150 نقطة للفوز',
    badgeAr: 'تكتيك',
  },
  {
    id: 'sniper_only',
    titleAr: 'ساحة القناصة',
    subtitleAr: 'قناصات فقط (4 ضد 4) · دقة عالية ومواجهات بعيدة',
    badgeAr: 'قناصة',
  },
  {
    id: 'ffa',
    titleAr: 'كل ضد كل (FFA)',
    subtitleAr: '11 مقاتلاً ضد بعضهم · أول من يصل 20 قتلة يفوز',
    badgeAr: 'سريع',
  },
  {
    id: 'search_destroy',
    titleAr: 'البحث والتدمير',
    subtitleAr: 'جولات بلا عودة (الأفضل من 7) · فريق أزرق ضد أحمر',
    badgeAr: 'احتراف',
  },
  {
    id: 'weapon_master',
    titleAr: 'سيد السلاح (5 نقاط)',
    subtitleAr: 'جولتان بسلاحك وجولتان بسلاح خصمك · أول 5 نقاط يفوز',
    badgeAr: 'مبارزة',
  },
  {
    id: 'arms_race',
    titleAr: 'سباق التسلح (20 قتلة)',
    subtitleAr: 'تبديل السلاح كل قتلتين · القتلة الأخيرة #20 بالخنجر',
    badgeAr: 'تصاعدي',
  },
  {
    id: 'range',
    titleAr: 'ساحة التدريب',
    subtitleAr: 'اختبر كل الأسلحة والمناظير والمنظور الأول والثالث',
    badgeAr: 'حر',
  },
];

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
  settings,
  psConnected = false,
  isSignedIn,
  onlineUsername,
  playerId,
  authUid,
  authBusy,
  authError,
  onBootstrapSession,
  onOpenProfile,
  onSaveUsername,
  onSelectCharacter,
  onOpenCharacterCreator,
  onEditCustomCharacter,
  onUpdateFpsProfile,
  onUpdateSettings,
  onStartMatch,
  onExitTo2D,
}) => {
  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HarbShaashboonLobbyStage | null>(null);
  const lobbyWsRef = useRef<WebSocket | null>(null);

  const [activeTab, setActiveTab] = useState<LobbyTab>('armory');
  const [weaponCategory, setWeaponCategory] = useState<
    FpsWeaponCategory | 'all' | 'rare_legendary'
  >('all');
  const [selectedMode, setSelectedMode] = useState<FpsGameMode>('battle_royale');
  const [wmWeapon, setWmWeapon] = useState<FpsWeaponId>(
    fpsProfile.selectedWeaponId === 'knife' ? 'm416' : fpsProfile.selectedWeaponId
  );
  const [showFriendsDrawer, setShowFriendsDrawer] = useState(false);
  const [friendsTab, setFriendsTab] = useState<FriendsModalTab>('friends');
  const [usernameDraft, setUsernameDraft] = useState(onlineUsername ?? '');
  const [editingGuestName, setEditingGuestName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<string | null>(null);

  const [friendSearch, setFriendSearch] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<string | null>(null);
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
  const [pendingInvite, setPendingInvite] = useState<FpsSquadInvite | null>(null);
  const [localReady, setLocalReady] = useState(false);

  const [showCustomRoomModal, setShowCustomRoomModal] = useState(false);
  const [showLobbySettings, setShowLobbySettings] = useState(false);
  const [showControllerMapper, setShowControllerMapper] = useState(false);
  const [customRoom, setCustomRoom] = useState<FpsCustomRoomState | null>(null);
  const [publicCustomRooms, setPublicCustomRooms] = useState<PublicCustomRoomListing[]>([]);
  const [pendingCustomInvite, setPendingCustomInvite] = useState<FpsCustomRoomInvite | null>(null);
  const [customRoomFeedback, setCustomRoomFeedback] = useState<string | null>(null);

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
    stageRef.current?.setDance(fpsProfile.selectedDance);
  }, [fpsProfile.selectedDance]);

  useEffect(() => {
    stageRef.current?.applyBackdrop(fpsProfile.lobbyBgId);
  }, [fpsProfile.lobbyBgId]);

  useEffect(() => {
    stageRef.current?.setSquadMembers(squadRoom?.members ?? [], effectiveUid);
  }, [squadRoom, effectiveUid]);

  // Real-time Firestore Friends & Requests Listeners
  useEffect(() => {
    if (!isSignedIn || !authUid) {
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
    return () => {
      unsubFriends();
      unsubIncoming();
      unsubOutgoing();
    };
  }, [isSignedIn, authUid]);

  // Persistent Lobby WebSocket (/ws/fps-arena) for Live Squad Rooms, Invites & Simultaneous Launch
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer = 0;
    let attempt = 0;

    const sendPacket = (type: string, payload: Record<string, unknown>) => {
      const ws = lobbyWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, payload }));
      }
    };

    const connect = () => {
      if (closedByUnmount) return;
      const ws = new WebSocket(getWsUrl('/ws/fps-arena'));
      lobbyWsRef.current = ws;

      ws.addEventListener('open', () => {
        attempt = 0;
        const cur = latestRef.current;
        sendPacket('squad_register', {
          uid: cur.effectiveUid,
          username: cur.effectiveName,
        });
        if (cur.useSquadRoom) {
          sendPacket('squad_join', {
            squadCode: cur.squadCode,
            uid: cur.effectiveUid,
            username: cur.effectiveName,
            characterId: cur.selectedCharacterId,
            weaponId: cur.weaponId,
            skinHex: cur.skinHex,
            dance: cur.dance,
            mode: cur.selectedMode,
            mapId: cur.mapSelection,
          });
        }
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            payload?: Record<string, unknown>;
          };
          if (msg.type === 'fps_squad_state' && msg.payload) {
            const st = msg.payload as unknown as FpsSquadRoomState;
            setSquadRoom(st);
            setUseSquadRoom(true);
            setSquadCode(st.squadCode);
            const cur = latestRef.current;
            const me = st.members.find((m) => m.uid === cur.effectiveUid);
            if (me) {
              setLocalReady(me.ready);
            }
            if (st.leaderUid !== cur.effectiveUid) {
              if (st.mode) setSelectedMode(st.mode);
              if (st.mapId) {
                onUpdateFpsProfile((p) =>
                  p.selectedMapId === st.mapId ? p : { ...p, selectedMapId: st.mapId }
                );
              }
            }
          } else if (msg.type === 'fps_squad_invite' && msg.payload) {
            const inv = msg.payload as unknown as FpsSquadInvite;
            soundEngine.playInviteChime();
            setPendingInvite(inv);
          } else if (msg.type === 'fps_squad_invite_ack' && msg.payload) {
            const delivered = Boolean(msg.payload.delivered);
            setFriendFeedback(
              delivered
                ? 'تم إرسال دعوة الفرقة بنجاح — بانتظار قبول صديقك!'
                : 'صديقك غير فاتح اللوبي حالياً، شاركه كود الفرقة للانضمام لاحقاً.'
            );
          } else if (msg.type === 'fps_squad_error' && msg.payload) {
            setFriendFeedback(String(msg.payload.messageAr || 'تعذر الانضمام للفرقة.'));
          } else if (msg.type === 'fps_squad_launch' && msg.payload) {
            const cur = latestRef.current;
            const launchMode = (msg.payload.mode as FpsGameMode) || cur.selectedMode;
            const rawMap = String(msg.payload.mapId || 'auto');
            const resolved =
              rawMap === 'auto' ? getDefaultMapForMode(launchMode) : (rawMap as FpsMapId);
            const matchRoomCode =
              String(msg.payload.matchRoomCode || '') ||
              `SQ_${cur.squadCode}_${Math.floor(100 + Math.random() * 899)}`;
            cur.onStartMatch({
              mode: launchMode,
              mapId: resolved,
              roomCode: matchRoomCode,
              wmPlayerWeapon: cur.wmWeapon,
            });
          } else if (msg.type === 'fps_custom_room_state' && msg.payload) {
            setCustomRoom(msg.payload as unknown as FpsCustomRoomState);
          } else if (msg.type === 'fps_custom_room_list' && msg.payload) {
            setPublicCustomRooms((msg.payload.rooms as PublicCustomRoomListing[]) ?? []);
          } else if (msg.type === 'fps_custom_room_invite' && msg.payload) {
            soundEngine.playInviteChime();
            setPendingCustomInvite(msg.payload as unknown as FpsCustomRoomInvite);
          } else if (msg.type === 'fps_custom_room_invite_ack' && msg.payload) {
            setCustomRoomFeedback(
              msg.payload.delivered
                ? 'تم إرسال دعوة الغرفة المخصصة بنجاح!'
                : 'اللاعب غير متصل باللوبي حالياً.'
            );
          } else if (msg.type === 'fps_custom_room_error' && msg.payload) {
            setCustomRoomFeedback(String(msg.payload.messageAr || 'تعذر تنفيذ العملية.'));
            if (msg.payload.kicked) setCustomRoom(null);
          } else if (msg.type === 'fps_custom_room_launch' && msg.payload) {
            const cur = latestRef.current;
            setShowCustomRoomModal(false);
            cur.onStartMatch({
              mode: (msg.payload.mode as FpsGameMode) || 'tdm',
              mapId: (msg.payload.mapId as FpsMapId) || 'cyber_city',
              roomCode: String(msg.payload.matchRoomCode || ''),
              wmPlayerWeapon: cur.wmWeapon,
              customDurationSec: Number(msg.payload.durationSec || 300),
              customNoBots: Boolean(msg.payload.noBots ?? true),
              preferredTeam:
                msg.payload.preferredTeam === 'red' ? 'red' : 'blue',
            });
          }
        } catch {
          // ignore malformed packet
        }
      });

      ws.addEventListener('close', () => {
        if (closedByUnmount) return;
        const delay = Math.min(8000, 1000 * Math.pow(2, attempt++));
        reconnectTimer = window.setTimeout(connect, delay);
      });
    };

    connect();

    return () => {
      closedByUnmount = true;
      window.clearTimeout(reconnectTimer);
      const ws = lobbyWsRef.current;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'squad_leave', payload: {} }));
        }
        ws.close();
      }
      lobbyWsRef.current = null;
    };
  }, []);

  // Re-register & keep live squad member visuals synced whenever hero/weapon/squad changes
  useEffect(() => {
    const ws = lobbyWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: 'squad_register',
        payload: { uid: effectiveUid, username: effectiveName },
      })
    );
    if (useSquadRoom) {
      ws.send(
        JSON.stringify({
          type: 'squad_join',
          payload: {
            squadCode,
            uid: effectiveUid,
            username: effectiveName,
            characterId: selectedCharacterId,
            weaponId: fpsProfile.selectedWeaponId,
            skinHex: fpsProfile.weaponSkinHex,
            dance: fpsProfile.selectedDance,
            mode: selectedMode,
            mapId: mapSelection,
          },
        })
      );
    } else if (squadRoom) {
      ws.send(JSON.stringify({ type: 'squad_leave', payload: {} }));
      setSquadRoom(null);
    }
  }, [
    effectiveUid,
    effectiveName,
    selectedCharacterId,
    fpsProfile.selectedWeaponId,
    fpsProfile.weaponSkinHex,
    fpsProfile.selectedDance,
    useSquadRoom,
    squadCode,
  ]);

  // Keep leader mode & map synced with squadmates
  useEffect(() => {
    const ws = lobbyWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !useSquadRoom || !squadRoom) return;
    if (squadRoom.leaderUid !== effectiveUid) return;
    ws.send(
      JSON.stringify({
        type: 'squad_config',
        payload: { mode: selectedMode, mapId: mapSelection },
      })
    );
  }, [selectedMode, mapSelection, useSquadRoom, squadRoom?.leaderUid, effectiveUid]);

  // Register online heartbeat & refresh live peers directory
  useEffect(() => {
    const ping = async () => {
      try {
        await apiFetch('/api/fps/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: effectiveUid,
            username: effectiveName,
            status: 'في اللوبي',
            roomCode: useSquadRoom ? squadCode : '',
          }),
        });
        const resp = await apiFetch('/api/fps/online-users');
        if (resp.ok) {
          const data = (await resp.json()) as { users?: OnlinePresenceUser[] };
          setOnlinePeers((data.users ?? []).filter((u) => u.uid !== effectiveUid));
        }
      } catch {
        // non-fatal
      }
    };

    void ping();
    const timer = window.setInterval(() => void ping(), 6000);
    return () => window.clearInterval(timer);
  }, [effectiveUid, effectiveName, squadCode, useSquadRoom]);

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
    isSignedIn && authUid
      ? friendsList
      : fpsProfile.friends.map((f) => ({ ...f, characterId: 'mc_flame_hood' }));

  const isSquadLeader = !squadRoom || squadRoom.leaderUid === effectiveUid;
  const totalBadgeCount = incomingReqs.length;

  const ensureSquadEnabled = (): string => {
    const code = squadCode.trim().toUpperCase() || `SQ${Math.floor(100 + Math.random() * 899)}`;
    if (code !== squadCode) setSquadCode(code);
    if (!useSquadRoom) setUseSquadRoom(true);
    const ws = lobbyWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'squad_join',
          payload: {
            squadCode: code,
            uid: effectiveUid,
            username: effectiveName,
            characterId: selectedCharacterId,
            weaponId: fpsProfile.selectedWeaponId,
            skinHex: fpsProfile.weaponSkinHex,
            dance: fpsProfile.selectedDance,
            mode: selectedMode,
            mapId: mapSelection,
          },
        })
      );
    }
    return code;
  };

  const handleSendFriendRequest = async (explicitName?: string) => {
    const q = (explicitName ?? friendSearch).trim();
    if (q.length < 2) {
      setFriendFeedback('أدخل اسم المستخدم للبحث عنه (حرفان على الأقل)');
      return;
    }
    const guestUser = getActiveGuestUser();
    if (!isSignedIn || !guestUser) {
      setFriendFeedback('تأكد من تفعيل حساب SHAASHBOON ID التلقائي من الملف الشخصي لإرسال طلبات الصداقة.');
      return;
    }
    const senderName = onlineUsername || guestUser.displayName;
    if (!senderName) {
      setFriendFeedback('اختر اسم اللاعب الخاص بك أولاً من الأعلى ثم أرسل طلب الصداقة.');
      return;
    }
    setSearchingFriend(true);
    setFriendFeedback(null);
    try {
      const res = await sendFriendRequest(
        guestUser,
        senderName,
        selectedCharacterId,
        q,
        playerId ?? undefined
      );
      soundEngine.playPurchase();
      if (!explicitName) setFriendSearch('');
      setFriendFeedback(`تم إرسال طلب صداقة حقيقي إلى @${res.toUsername}!`);
    } catch (err) {
      setFriendFeedback(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setSearchingFriend(false);
    }
  };

  const handleRespondRequest = async (req: FpsFriendRequest, accept: boolean) => {
    if (!getActiveGuestUser()) return;
    soundEngine.playUiClick();
    try {
      await respondFriendRequest(
        req,
        accept,
        onlineUsername || req.toUsername,
        selectedCharacterId,
        playerId ?? undefined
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

  const handleInviteFriendToSquad = (friendUid: string, friendName: string) => {
    soundEngine.playUiClick();
    const code = ensureSquadEnabled();
    if (selectedMode !== 'quad_team' && selectedMode !== 'tdm' && selectedMode !== 'battle_royale') {
      setSelectedMode('quad_team');
    }
    const ws = lobbyWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'squad_invite',
          payload: {
            toUid: friendUid,
            fromUsername: effectiveName,
            squadCode: code,
            mode: selectedMode,
            mapId: mapSelection,
          },
        })
      );
      setFriendFeedback(`تم إرسال دعوة فرقة إلى @${friendName} (كود ${code})`);
    } else {
      setFriendFeedback('الاتصال بالسيرفر قيد التجهيز، حاول بعد لحظة.');
    }
  };

  const handleReplyInvite = (accept: boolean) => {
    if (!pendingInvite) return;
    soundEngine.playUiClick();
    const inv = pendingInvite;
    setPendingInvite(null);
    const ws = lobbyWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'squad_invite_reply',
          payload: {
            squadCode: inv.squadCode,
            accept,
            uid: effectiveUid,
            username: effectiveName,
            characterId: selectedCharacterId,
            weaponId: fpsProfile.selectedWeaponId,
            skinHex: fpsProfile.weaponSkinHex,
            dance: fpsProfile.selectedDance,
            mode: inv.mode,
            mapId: inv.mapId,
          },
        })
      );
    }
    if (accept) {
      setSquadCode(inv.squadCode);
      setUseSquadRoom(true);
      setSelectedMode(inv.mode);
    }
  };

  const handleJoinSquadByCode = () => {
    const clean = joinCodeInput.trim().toUpperCase();
    if (clean.length < 3) return;
    soundEngine.playUiClick();
    setSquadCode(clean);
    setUseSquadRoom(true);
    setJoinCodeInput('');
    const ws = lobbyWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'squad_join',
          payload: {
            squadCode: clean,
            uid: effectiveUid,
            username: effectiveName,
            characterId: selectedCharacterId,
            weaponId: fpsProfile.selectedWeaponId,
            skinHex: fpsProfile.weaponSkinHex,
            dance: fpsProfile.selectedDance,
            mode: selectedMode,
            mapId: mapSelection,
          },
        })
      );
    }
  };

  const handleToggleReady = () => {
    soundEngine.playUiClick();
    const nextReady = !localReady;
    setLocalReady(nextReady);
    lobbyWsRef.current?.send(
      JSON.stringify({ type: 'squad_ready', payload: { ready: nextReady } })
    );
  };

  const launchPlay = () => {
    soundEngine.playUiClick();
    if (
      useSquadRoom &&
      squadRoom &&
      squadRoom.members.length > 1 &&
      squadRoom.leaderUid === effectiveUid &&
      lobbyWsRef.current?.readyState === WebSocket.OPEN
    ) {
      lobbyWsRef.current.send(
        JSON.stringify({
          type: 'squad_launch',
          payload: { mode: selectedMode, mapId: mapSelection },
        })
      );
      return;
    }
    const room = useSquadRoom
      ? squadCode.trim().toUpperCase() || 'SQ101'
      : `PUB_${selectedMode.toUpperCase()}_${resolvedMapId.toUpperCase()}`;
    onStartMatch({
      mode: selectedMode,
      mapId: resolvedMapId,
      roomCode: room,
      wmPlayerWeapon: wmWeapon,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black select-none overflow-hidden text-white">
      {/* 3D Rotatable Hero Showcase Stage (ZERO backdrop-blur!) */}
      <div ref={stageMountRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {/* Top Blood-Strike Style Navigation Bar */}
      <div className="pointer-events-none fixed top-2 inset-x-2 sm:inset-x-4 z-20 flex flex-wrap items-center justify-between gap-2">
        {/* Player Identity, Level, Rank & Coins */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExitTo2D}
            className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-300/50 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <LogOut className="w-4 h-4" />
            <span>رجوع للعبة 2D</span>
          </button>

          <div className="bg-zinc-950/92 border border-amber-400/60 rounded-xl px-3 py-1.5 flex items-center gap-2.5 shadow-lg">
            <CharacterAvatar
              character={accountAvatarChar}
              size={34}
              className="rounded-lg border border-amber-400"
            />
            <div>
              <div className="flex items-center gap-1.5 text-xs font-black">
                <span className="text-white">
                  {onlineUsername ? `@${onlineUsername}` : 'حساب ضيف'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setUsernameDraft(onlineUsername ?? '');
                    setNameFeedback(null);
                    setEditingGuestName((v) => !v);
                  }}
                  className="p-1 rounded bg-zinc-800 hover:bg-amber-400 hover:text-zinc-950 text-amber-300 cursor-pointer"
                  title="تعديل اسم اللاعب الضيف"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                {playerId && (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-amber-300 font-mono text-[10px]">
                    {playerId}
                  </span>
                )}
                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 text-[10px]">
                  Lv.{fpsProfile.level}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="w-20 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${xpIntoLevel}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-amber-300 tabular-nums">
                  {getRankTitleAr(fpsProfile.rankPoints)} · {fpsProfile.rankPoints} RP
                </span>
              </div>
            </div>
          </div>

          <div className="bg-zinc-950/92 border border-amber-400/50 rounded-xl px-3 py-2 flex items-center gap-1.5 text-xs font-black text-amber-300 tabular-nums">
            <Coins className="w-4 h-4 text-amber-400" />
            <span>{coins}</span>
          </div>
        </div>

        {/* Account Identity + Friends + Custom Character Shortcut */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {!isSignedIn ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onBootstrapSession?.()}
              className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <LogIn className="w-4 h-4" />
              <span>تفعيل SHAASHBOON ID</span>
            </button>
          ) : onOpenProfile ? (
            <button
              type="button"
              onClick={onOpenProfile}
              className="px-3 py-2 rounded-xl bg-zinc-950/92 hover:border-amber-400 border border-amber-400/50 text-amber-200 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <UserCheck className="w-4 h-4 text-amber-400" />
              <span>{playerId || 'الحساب'}</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowFriendsDrawer((s) => !s);
            }}
            className="relative px-3 py-2 rounded-xl bg-zinc-950/92 hover:border-emerald-400 border border-zinc-700 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <Users className="w-4 h-4 text-emerald-400" />
            <span>الأصدقاء والفرقة ({activeFriends.length})</span>
            {totalBadgeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                {totalBadgeCount} طلب
              </span>
            )}
            {onlinePeers.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-zinc-950 text-[10px] tabular-nums">
                {onlinePeers.length} متصل
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowCustomRoomModal(true);
            }}
            className="px-3 py-2 rounded-xl bg-gradient-to-l from-amber-500 to-orange-600 hover:brightness-110 text-zinc-950 border border-amber-200/70 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <Shield className="w-4 h-4" />
            <span>إنشاء غرفة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowLobbySettings(true);
            }}
            className="px-3 py-2 rounded-xl bg-zinc-950/92 hover:border-sky-400 border border-zinc-700 text-sky-300 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
            title="إعدادات اللوبي والتحكم"
          >
            <SettingsIcon className="w-4 h-4" />
            <span>الإعدادات</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowControllerMapper(true);
            }}
            className={`px-3 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg ${
              psConnected
                ? 'bg-indigo-600/90 border-indigo-300 text-white'
                : 'bg-zinc-950/92 border-zinc-700 hover:border-indigo-400 text-indigo-300'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span className="hidden sm:inline">يد البلايستيشن</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenCharacterCreator();
            }}
            className="px-3 py-2 rounded-xl bg-gradient-to-l from-purple-600 to-fuchsia-600 hover:brightness-110 border border-purple-300/60 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء شخصية</span>
          </button>
        </div>
      </div>

      {/* Live Incoming Squad Invite Floating Banner */}
      {pendingInvite && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-40 bg-zinc-950 border-2 border-sky-400 rounded-2xl px-4 py-3 w-[92%] max-w-md shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                دعوة للعب من @{pendingInvite.fromUsername}
              </div>
              <div className="text-[10px] text-sky-300 font-bold">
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
        <div className="pointer-events-auto fixed top-28 left-1/2 -translate-x-1/2 z-40 bg-zinc-950 border-2 border-amber-400 rounded-2xl px-4 py-3 w-[92%] max-w-md shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-amber-300" />
            </div>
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
                lobbyWsRef.current?.send(
                  JSON.stringify({
                    type: 'custom_room_invite_reply',
                    payload: {
                      roomCode: inv.roomCode,
                      accept: true,
                      uid: effectiveUid,
                      username: effectiveName,
                      characterId: selectedCharacterId,
                      weaponId: fpsProfile.selectedWeaponId,
                      skinHex: fpsProfile.weaponSkinHex,
                    },
                  })
                );
                setShowCustomRoomModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
            >
              دخول الغرفة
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

      {/* Auth Error Toast */}
      {!isSignedIn && authError && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-40 bg-rose-950/95 border border-rose-400 rounded-2xl px-4 py-2.5 w-[92%] max-w-md text-xs font-bold text-rose-200 shadow-2xl text-center">
          {authError}
        </div>
      )}

      {/* Inline Guest Display Name Editor */}
      {isSignedIn && editingGuestName && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-30 bg-zinc-950 border-2 border-amber-400 rounded-2xl p-3 w-[92%] max-w-md shadow-2xl">
          <div className="text-xs font-black text-amber-300 mb-2">
            تعديل اسم اللاعب الظاهر (يبقى معرّفك {playerId || ''} ثابتاً):
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              placeholder="مثال: ShaashboonPro"
              maxLength={24}
              className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
            <button
              type="button"
              disabled={authBusy}
              onClick={() => {
                setNameFeedback(null);
                void onSaveUsername(usernameDraft)
                  .then(() => {
                    setEditingGuestName(false);
                  })
                  .catch((err: unknown) => {
                    setNameFeedback(err instanceof Error ? err.message : 'تعذر حفظ الاسم.');
                  });
              }}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black cursor-pointer"
            >
              حفظ
            </button>
            <button
              type="button"
              onClick={() => setEditingGuestName(false)}
              className="px-2.5 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-[11px] font-bold cursor-pointer"
            >
              إلغاء
            </button>
          </div>
          {(nameFeedback || authError) && (
            <p className="mt-1.5 text-[11px] text-rose-400 font-bold">
              {nameFeedback || authError}
            </p>
          )}
        </div>
      )}

      {/* Left Side Customizer Panel (Armory, Heroes, Dances, Backdrops) */}
      <div className="pointer-events-auto fixed left-2 sm:left-4 top-20 bottom-20 w-[265px] sm:w-[300px] z-20 bg-zinc-950/88 border border-zinc-800 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Category Switch Tabs */}
        <div className="grid grid-cols-4 border-b border-zinc-800 bg-zinc-900/90 text-[11px] font-black">
          {(
            [
              { id: 'armory' as LobbyTab, label: 'السلاح', Icon: Crosshair },
              { id: 'heroes' as LobbyTab, label: 'الأبطال', Icon: Sparkles },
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
              className={`py-2.5 flex flex-col items-center gap-0.5 cursor-pointer border-b-2 ${
                activeTab === t.id
                  ? 'border-amber-400 text-amber-300 bg-zinc-950'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <t.Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3 game-scroll">
          {activeTab === 'armory' && (
            <>
              <div>
                <div className="text-[11px] font-black text-amber-300 mb-1.5">
                  ترسانة الأسلحة ({WEAPON_LIST.length} سلاحاً ثلاثي الأبعاد)
                </div>
                <div className="flex flex-wrap gap-1 mb-2">
                  {WEAPON_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setWeaponCategory(cat.id);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer border ${
                        weaponCategory === cat.id
                          ? 'bg-amber-400 text-zinc-950 border-amber-200'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                      }`}
                    >
                      {cat.labelAr}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-0.5 game-scroll">
                  {filteredWeapons.map((w) => {
                    const active = fpsProfile.selectedWeaponId === w.id;
                    const isLegend = w.rarity === 'legendary';
                    const isRare = w.rarity === 'rare';
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateFpsProfile((p) => ({ ...p, selectedWeaponId: w.id }));
                        }}
                        className={`p-2 rounded-xl border text-right cursor-pointer flex flex-col gap-1 ${
                          active
                            ? 'bg-amber-400/15 border-amber-400 text-white'
                            : isLegend
                            ? 'bg-amber-950/35 border-amber-500/70 text-amber-100 hover:border-amber-300'
                            : isRare
                            ? 'bg-sky-950/35 border-sky-500/60 text-sky-100 hover:border-sky-300'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <WeaponThumbnail weaponId={w.id} className="w-full h-9 bg-zinc-950/65 rounded-lg p-0.5" />
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-black truncate">{w.nameAr}</span>
                          {isLegend && (
                            <span className="px-1 py-0.5 rounded bg-amber-400 text-zinc-950 text-[8px] font-black shrink-0">
                              أسطوري
                            </span>
                          )}
                          {isRare && (
                            <span className="px-1 py-0.5 rounded bg-sky-400 text-zinc-950 text-[8px] font-black shrink-0">
                              نادر
                            </span>
                          )}
                        </div>
                        <div className="text-[9px] text-zinc-400 truncate">{w.categoryAr}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-black text-amber-300 mb-1.5">لون وطلاء السلاح</div>
                <div className="grid grid-cols-3 gap-1.5">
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
                        className={`p-1.5 rounded-xl border flex items-center gap-1.5 text-[10px] font-bold cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-zinc-900 text-white'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: skin.hex }}
                        />
                        <span className="truncate">{skin.nameAr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-black text-amber-300 mb-1.5">تعديل المنظار (بدون تشويش)</div>
                <div className="grid grid-cols-2 gap-1.5">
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
                        className={`px-2 py-1.5 rounded-xl border text-[10px] font-black cursor-pointer ${
                          active
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {SCOPE_SPECS[sKey].nameAr}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-black text-amber-300 mb-1.5">منظور اللعب الافتراضي</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'fps' as FpsPerspective, label: 'منظور أول (FPS)' },
                      { id: 'tps' as FpsPerspective, label: 'منظور ثالث (TPS)' },
                    ] as const
                  ).map((pv) => (
                    <button
                      key={pv.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateFpsProfile((p) => ({ ...p, perspective: pv.id }));
                      }}
                      className={`px-2 py-2 rounded-xl border text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                        fpsProfile.perspective === pv.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{pv.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'heroes' && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenCharacterCreator();
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-l from-purple-600 to-fuchsia-600 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>صمم شخصية مخصصة بصورتك!</span>
              </button>
              <div className="grid grid-cols-1 gap-1.5">
                {ownedHeroes.map((h) => {
                  const active = h.id === selectedCharacterId;
                  return (
                    <div
                      key={h.id}
                      className={`p-2 rounded-xl border flex items-center gap-2 text-right ${
                        active
                          ? 'bg-emerald-950/60 border-emerald-400'
                          : 'bg-zinc-900 border-zinc-800 hover:border-zinc-600'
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
                        <CharacterAvatar character={h} variant="full" size={44} className="rounded-lg shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-white truncate">{h.nameAr}</div>
                          <div className="text-[10px] text-amber-300 truncate">{h.abilityNameAr}</div>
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
                          className="p-2 rounded-lg bg-purple-600/80 hover:bg-purple-500 text-white cursor-pointer shrink-0"
                          title="تعديل الشخصية"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'dances' && (
            <div className="space-y-2">
              <div className="text-[11px] font-black text-amber-300">
                اختر رقصة الاحتفال (تُشغّل باللوبي وداخل القتال):
              </div>
              {DANCE_OPTIONS.map((d) => {
                const active = fpsProfile.selectedDance === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateFpsProfile((p) => ({ ...p, selectedDance: d.id }));
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl border text-right flex items-center justify-between text-xs font-black cursor-pointer ${
                      active
                        ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <span>{d.nameAr}</span>
                    {active && <Flame className="w-4 h-4 text-rose-400" />}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'backdrops' && (
            <div className="space-y-2">
              <div className="text-[11px] font-black text-amber-300">خلفيات مسرح اللوبي:</div>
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
                    className={`w-full px-3 py-3 rounded-xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    <span>{bg.nameAr}</span>
                    <span
                      className="w-4 h-4 rounded-full border border-white/50"
                      style={{ backgroundColor: bg.bannerColor }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Side Mode Selection & Squad/Play Dock */}
      <div className="pointer-events-auto fixed right-2 sm:right-4 top-20 bottom-4 w-[265px] sm:w-[310px] z-20 flex flex-col justify-between gap-2">
        <div className="bg-zinc-950/88 border border-zinc-800 rounded-2xl p-3 flex-1 overflow-y-auto space-y-2 game-scroll shadow-2xl">
          <div className="flex items-center justify-between text-xs font-black text-amber-300 mb-1">
            <span className="flex items-center gap-1.5">
              <Swords className="w-4 h-4" /> اختيار نمط القتال
            </span>
            <span className="text-[10px] text-zinc-400">بوتات + أونلاين</span>
          </div>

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
                className={`w-full p-2.5 rounded-xl border text-right transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-l from-amber-500/20 to-rose-600/20 border-amber-400'
                    : 'bg-zinc-900 border-zinc-800 hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-white">{mc.titleAr}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                      mc.ranked
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-zinc-800 text-sky-300'
                    }`}
                  >
                    {mc.badgeAr}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">{mc.subtitleAr}</p>
              </button>
            );
          })}

          {/* 3D Map Selector */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-black text-sky-300">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> اختيار الخريطة ثلاثية الأبعاد
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onUpdateFpsProfile((p) => ({ ...p, selectedMapId: 'auto' }));
                }}
                className={`px-2 py-0.5 rounded text-[9px] font-black cursor-pointer ${
                  mapSelection === 'auto'
                    ? 'bg-sky-400 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                تلقائي حسب النمط
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {FPS_MAPS.map((m) => {
                const isSelected = resolvedMapId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateFpsProfile((p) => ({ ...p, selectedMapId: m.id }));
                    }}
                    className={`p-1.5 rounded-lg border text-right cursor-pointer transition ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-black truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: m.accentHex }}
                      />
                      <span className="truncate">{m.nameAr}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedMode === 'weapon_master' && (
            <div className="bg-zinc-900 border border-amber-400/50 rounded-xl p-2.5 space-y-1.5">
              <div className="text-[11px] font-black text-amber-300 flex items-center gap-1">
                <Target className="w-3.5 h-3.5" />
                <span>اختر سلاحك للجولتين (سيد السلاح):</span>
              </div>
              <div className="grid grid-cols-2 gap-1 max-h-36 overflow-y-auto game-scroll">
                {WEAPON_LIST.filter((w) => w.id !== 'knife').map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWmWeapon(w.id)}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold truncate cursor-pointer ${
                      wmWeapon === w.id
                        ? 'bg-amber-400 text-zinc-950 border-amber-200'
                        : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                    }`}
                  >
                    {w.nameAr}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Squad Room & Live 4-Player Team Management */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-2">
            <label className="flex items-center justify-between text-[11px] font-bold text-zinc-200 cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>تشكيل فرقة أونلاين (حتى 4 لاعبين)</span>
              </span>
              <input
                type="checkbox"
                checked={useSquadRoom}
                onChange={(e) => setUseSquadRoom(e.target.checked)}
                className="accent-amber-400"
              />
            </label>

            {useSquadRoom && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={squadCode}
                    onChange={(e) => setSquadCode(e.target.value.toUpperCase())}
                    maxLength={10}
                    className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-xs font-black tracking-wider text-amber-300 uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(squadCode).catch(() => {});
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>نسخ</span>
                  </button>
                </div>

                {/* Live 4-Slot Squad Readiness Strip */}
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
                          className="p-1.5 rounded-lg border border-dashed border-sky-500/40 bg-zinc-950/60 hover:border-sky-400 flex flex-col items-center justify-center gap-0.5 text-[9px] text-sky-300 cursor-pointer"
                          title="دعوة صديق للمنصة"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>دعوة</span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={member.uid}
                        className={`p-1.5 rounded-lg border text-center flex flex-col items-center gap-0.5 ${
                          member.isLeader
                            ? 'border-amber-400/70 bg-amber-500/10'
                            : member.ready
                            ? 'border-emerald-400/70 bg-emerald-500/10'
                            : 'border-zinc-700 bg-zinc-950'
                        }`}
                      >
                        <div className="text-[9px] font-black text-white truncate w-full">
                          {member.isLeader && <Crown className="w-2.5 h-2.5 inline text-amber-300 ml-0.5" />}
                          {member.username}
                        </div>
                        <span
                          className={`text-[8px] font-bold ${
                            member.isLeader
                              ? 'text-amber-300'
                              : member.ready
                              ? 'text-emerald-300'
                              : 'text-zinc-400'
                          }`}
                        >
                          {member.isLeader ? 'القائد' : member.ready ? 'جاهز' : 'انتظار'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {!isSquadLeader && (
                  <button
                    type="button"
                    onClick={handleToggleReady}
                    className={`w-full py-1.5 rounded-lg text-[11px] font-black cursor-pointer border ${
                      localReady
                        ? 'bg-emerald-500 text-zinc-950 border-emerald-300'
                        : 'bg-zinc-950 text-amber-300 border-amber-400/50'
                    }`}
                  >
                    {localReady ? '✓ أنت جاهز (اضغط للإلغاء)' : 'اضغط للاستعداد للقتال'}
                  </button>
                )}
              </div>
            )}

            {/* Quick Join another Squad Room */}
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="أدخل كود فرقة صديق..."
                maxLength={10}
                className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[10px] text-white uppercase"
              />
              <button
                type="button"
                onClick={handleJoinSquadByCode}
                className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[10px] font-black cursor-pointer"
              >
                انضمام
              </button>
            </div>
          </div>
        </div>

        {/* Play Button */}
        <button
          type="button"
          onClick={launchPlay}
          disabled={Boolean(useSquadRoom && squadRoom && !isSquadLeader)}
          className={`w-full py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-2 transition-transform ${
            useSquadRoom && squadRoom && !isSquadLeader
              ? 'bg-zinc-800 text-amber-300 border border-amber-400/40 cursor-not-allowed'
              : 'bg-gradient-to-l from-yellow-300 via-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 shadow-[0_0_28px_rgba(251,191,36,0.45)] cursor-pointer active:scale-95'
          }`}
        >
          <Play className="w-6 h-6 fill-current" />
          <span>
            {useSquadRoom && squadRoom && !isSquadLeader
              ? `بانتظار القائد @${squadRoom.members.find((m) => m.isLeader)?.username ?? ''}`
              : useSquadRoom && squadRoom && squadRoom.members.length > 1
              ? `العب الآن (${squadRoom.members.length}/4)`
              : 'العب الآن'}
          </span>
        </button>
      </div>

      {/* Bottom Center Quick Stats & Drag Hint */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-10 hidden md:flex items-center gap-4 bg-zinc-950/90 border border-zinc-800 rounded-full px-5 py-2 text-xs font-bold text-zinc-300">
        <span>اسحب لتدوير البطل 360°</span>
        {squadRoom && squadRoom.members.length > 1 && (
          <span className="text-sky-300 flex items-center gap-1">
            <Users className="w-3.5 h-3.5" /> بالفرقة: {squadRoom.members.length}/4 ({squadRoom.squadCode})
          </span>
        )}
        <span className="text-amber-300 flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5" /> فوز: {fpsProfile.wins}
        </span>
        <span className="text-rose-400 flex items-center gap-1">
          <Shield className="w-3.5 h-3.5" /> قتلى: {fpsProfile.kills}
        </span>
      </div>

      {/* Real Firestore Friends & Squad Modal */}
      {showFriendsDrawer && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-emerald-400/60 rounded-3xl w-full max-w-lg max-h-[86vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-emerald-300 font-black">
                <UserPlus className="w-5 h-5" />
                <span>الأصدقاء والفرقة الحقيقية (حتى 4 لاعبين)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFriendsDrawer(false)}
                className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>

            {/* Modal Sub-Tabs */}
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
                <span>الطلبات الواردة</span>
                {incomingReqs.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] tabular-nums">
                    {incomingReqs.length}
                  </span>
                )}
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
                <div className="bg-sky-500/15 border border-sky-400/50 rounded-2xl p-3 flex items-center justify-between gap-3">
                  <div className="text-xs font-bold text-sky-200">
                    فعّل جلسة الضيف التلقائية (SHAASHBOON ID) لحفظ أصدقائك الحقيقيين وإرسال الطلبات واللعب معهم!
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onBootstrapSession?.()}
                    className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-black shrink-0 cursor-pointer"
                  >
                    تفعيل الآن
                  </button>
                </div>
              )}

              {/* Search & Send Friend Request Bar */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="ابحث باسم مستخدم صديقك لإرسال طلب صداقة..."
                  className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  disabled={searchingFriend}
                  onClick={() => void handleSendFriendRequest()}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>إرسال طلب</span>
                </button>
              </div>

              {friendFeedback && (
                <div className="text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-400/40 rounded-xl px-3 py-2">
                  {friendFeedback}
                </div>
              )}

              {/* Tab 1: Real Friends + Online Players */}
              {friendsTab === 'friends' && (
                <>
                  <div>
                    <div className="text-xs font-black text-zinc-300 mb-2">
                      أصدقاؤك ({activeFriends.length})
                    </div>
                    {activeFriends.length === 0 ? (
                      <p className="text-xs text-zinc-500 bg-zinc-900 rounded-xl p-3">
                        لا يوجد أصدقاء بعد. ابحث باسم مستخدم صديقك بالأعلى لإرسال طلب صداقة حقيقي!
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
                                  <div className="text-xs font-black text-white flex items-center gap-1.5">
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        live ? 'bg-emerald-400' : 'bg-zinc-600'
                                      }`}
                                    />
                                    <span className="truncate">@{fr.username}</span>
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
                                  {inMySquad ? 'بالفرقة ✓' : 'دعوة للفرقة'}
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
                                  title="حذف الصديق"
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
                        <span>لاعبون متصلون الآن في «حرب شعشبون»</span>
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
                                    + طلب صداقة
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleInviteFriendToSquad(op.uid, op.username)}
                                  className="px-2.5 py-1 rounded-lg bg-sky-500 text-zinc-950 text-[10px] font-black cursor-pointer"
                                >
                                  دعوة للفرقة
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

              {/* Tab 2: Incoming Friend Requests */}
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

              {/* Tab 3: Outgoing Friend Requests */}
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

      {/* Dedicated CREATE ROOM Modal (1v1 / 2v2 / 3v3 / 5v5 / 10v10) */}
      {showCustomRoomModal && (
        <HarbCustomRoomView
          ws={lobbyWsRef.current}
          effectiveUid={effectiveUid}
          effectiveName={effectiveName}
          selectedCharacterId={selectedCharacterId}
          weaponId={fpsProfile.selectedWeaponId}
          skinHex={fpsProfile.weaponSkinHex}
          friends={activeFriends}
          onlinePeers={onlinePeers}
          currentRoom={customRoom}
          publicRooms={publicCustomRooms}
          roomFeedback={customRoomFeedback}
          onClearFeedback={() => setCustomRoomFeedback(null)}
          onClose={() => setShowCustomRoomModal(false)}
        />
      )}

      {/* Dedicated Lobby Settings Screen (Graphics, FOV, FPS, Audio, Touch, PlayStation 14-Button Customizer) */}
      {showLobbySettings && (
        <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-sky-500/60 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-base text-white">
                <SettingsIcon className="w-5 h-5 text-sky-400" />
                <span>إعدادات حرب شعشبون (اللوبي)</span>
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
              {/* Featured PlayStation 14-Button Customizer Card */}
              <div className="bg-indigo-950/60 border border-indigo-400/50 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-black text-sm text-indigo-200 flex items-center gap-1.5">
                    <Gamepad2 className="w-4 h-4 text-indigo-300" />
                    <span>تخصيص أزرار يد البلايستيشن (14 زراً)</span>
                  </div>
                  <div className="text-[11px] text-zinc-300 mt-0.5">
                    {psConnected
                      ? 'اليد متصلة الآن — خصص كل زر بالوظيفة التي تناسبك'
                      : 'خصص X, O, مربع, مثلث, L1/R1, L2/R2 والأسهم قبل بدء القتال'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowLobbySettings(false);
                    setShowControllerMapper(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black shrink-0 cursor-pointer shadow-lg"
                >
                  تخصيص الأزرار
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
