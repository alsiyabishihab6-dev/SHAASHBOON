import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crosshair,
  Eye,
  Flame,
  Image as ImageIcon,
  LogIn,
  LogOut,
  MapPin,
  Music,
  Pencil,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { CHARACTERS, getCharacterById } from '../game/characters/characterRegistry';
import { soundEngine } from '../game/audio/soundEngine';
import { getApiUrl } from '../game/network/serverUrl';
import { lookupRegisteredPlayerByUsername } from '../game/firebase/firebaseClient';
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
  FpsDanceId,
  FpsFriendEntry,
  FpsGameMode,
  FpsMapId,
  FpsPerspective,
  FpsPlayerProfile,
  FpsScopeType,
  FpsWeaponCategory,
  FpsWeaponId,
  GameSettings,
} from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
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
  isSignedIn: boolean;
  onlineUsername: string | null;
  authUid: string | null;
  authBusy: boolean;
  authError: string | null;
  onSignInGoogle: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onSelectCharacter: (charId: string) => void;
  onOpenCharacterCreator: () => void;
  onEditCustomCharacter?: (charDef: CharacterDef) => void;
  onUpdateFpsProfile: (updater: (prev: FpsPlayerProfile) => FpsPlayerProfile) => void;
  onStartMatch: (opts: {
    mode: FpsGameMode;
    mapId: FpsMapId;
    roomCode: string;
    wmPlayerWeapon: FpsWeaponId;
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

export const HarbLobbyView: React.FC<HarbLobbyViewProps> = ({
  selectedCharacterId,
  accountAvatarId,
  characterVersion = 0,
  ownedCharacterIds,
  coins,
  fpsProfile,
  settings,
  isSignedIn,
  onlineUsername,
  authUid,
  authBusy,
  authError,
  onSignInGoogle,
  onSaveUsername,
  onSelectCharacter,
  onOpenCharacterCreator,
  onEditCustomCharacter,
  onUpdateFpsProfile,
  onStartMatch,
  onExitTo2D,
}) => {
  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HarbShaashboonLobbyStage | null>(null);

  const [activeTab, setActiveTab] = useState<LobbyTab>('armory');
  const [weaponCategory, setWeaponCategory] = useState<FpsWeaponCategory | 'all'>('all');
  const [selectedMode, setSelectedMode] = useState<FpsGameMode>('battle_royale');
  const [wmWeapon, setWmWeapon] = useState<FpsWeaponId>(
    fpsProfile.selectedWeaponId === 'knife' ? 'm416' : fpsProfile.selectedWeaponId
  );
  const [showFriendsDrawer, setShowFriendsDrawer] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState('');
  const [guestMode, setGuestMode] = useState(false);

  const [friendSearch, setFriendSearch] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<string | null>(null);
  const [searchingFriend, setSearchingFriend] = useState(false);
  const [onlinePeers, setOnlinePeers] = useState<OnlinePresenceUser[]>([]);
  const [squadCode, setSquadCode] = useState(() => `SQ${Math.floor(100 + Math.random() * 899)}`);
  const [useSquadRoom, setUseSquadRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [squadAlly, setSquadAlly] = useState<{
    uid: string;
    username: string;
    characterId: string;
    weaponId: FpsWeaponId;
    skinHex: string;
  } | null>(null);

  // Mount interactive 3D Lobby Stage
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
    stageRef.current?.setSquadAlly(
      squadAlly
        ? {
            characterId: squadAlly.characterId,
            weaponId: squadAlly.weaponId,
            skinHex: squadAlly.skinHex,
          }
        : null
    );
  }, [squadAlly]);

  // Register online heartbeat & refresh live peers directory
  useEffect(() => {
    const effectiveUid = authUid || `guest_${selectedCharacterId}`;
    const effectiveName = onlineUsername || `ضيف_${selectedCharacterId.slice(0, 6)}`;

    const ping = async () => {
      try {
        await fetch(getApiUrl('/api/fps/heartbeat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: effectiveUid,
            username: effectiveName,
            status: 'في اللوبي',
            roomCode: useSquadRoom ? squadCode : '',
          }),
        });
        const resp = await fetch(getApiUrl('/api/fps/online-users'));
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
  }, [authUid, onlineUsername, selectedCharacterId, squadCode, useSquadRoom]);

  const accountAvatarChar = getCharacterById(accountAvatarId ?? selectedCharacterId);
  const ownedHeroes = CHARACTERS.filter((c) => ownedCharacterIds.includes(c.id));
  const xpIntoLevel = fpsProfile.xp % 100;
  const filteredWeapons =
    weaponCategory === 'all'
      ? WEAPON_LIST
      : WEAPON_LIST.filter((w) => w.category === weaponCategory);
  const mapSelection = fpsProfile.selectedMapId ?? 'auto';
  const resolvedMapId: FpsMapId =
    mapSelection === 'auto' ? getDefaultMapForMode(selectedMode) : mapSelection;

  const handleAddFriend = async () => {
    const q = friendSearch.trim();
    if (q.length < 2) {
      setFriendFeedback('أدخل اسم المستخدم للبحث عنه (حرفان على الأقل)');
      return;
    }
    setSearchingFriend(true);
    setFriendFeedback(null);
    try {
      // 1) Check online presence match first
      const onlineMatch = onlinePeers.find(
        (u) => u.username.toLowerCase() === q.toLowerCase()
      );
      // 2) Check registered Firebase username index
      const cloudMatch = onlineMatch ? null : await lookupRegisteredPlayerByUsername(q);
      const found = onlineMatch
        ? { uid: onlineMatch.uid, username: onlineMatch.username }
        : cloudMatch;

      if (!found) {
        setFriendFeedback('لم يُعثر على لاعب مسجل بهذا الاسم. تأكد أن صديقك سجل اسمه في الأونلاين.');
        return;
      }
      if (found.uid === authUid) {
        setFriendFeedback('لا يمكنك إضافة نفسك كصديق.');
        return;
      }
      if (fpsProfile.friends.some((f) => f.uid === found.uid)) {
        setFriendFeedback(`${found.username} موجود بالفعل في قائمة أصدقائك.`);
        return;
      }
      const nextEntry: FpsFriendEntry = {
        uid: found.uid,
        username: found.username,
        addedAt: new Date().toISOString(),
      };
      onUpdateFpsProfile((prev) => ({
        ...prev,
        friends: [...prev.friends, nextEntry],
      }));
      soundEngine.playPurchase();
      setFriendSearch('');
      setFriendFeedback(`تمت إضافة ${found.username} إلى الأصدقاء!`);
    } finally {
      setSearchingFriend(false);
    }
  };

  const handleRemoveFriend = (uid: string) => {
    soundEngine.playUiClick();
    onUpdateFpsProfile((prev) => ({
      ...prev,
      friends: prev.friends.filter((f) => f.uid !== uid),
    }));
  };

  const launchPlay = () => {
    soundEngine.playUiClick();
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
                  {onlineUsername ? `@${onlineUsername}` : 'وضع الضيف المحلي'}
                </span>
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

        {/* Account Login + Friends + Custom Character Shortcut */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {!isSignedIn && (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignInGoogle()}
              className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <LogIn className="w-4 h-4" />
              <span>دخول Google لحفظ الرتبة والأصدقاء</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowFriendsDrawer((s) => !s);
            }}
            className="px-3 py-2 rounded-xl bg-zinc-950/92 hover:border-emerald-400 border border-zinc-700 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <Users className="w-4 h-4 text-emerald-400" />
            <span>الأصدقاء والفرقة ({fpsProfile.friends.length})</span>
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
              onOpenCharacterCreator();
            }}
            className="px-3 py-2 rounded-xl bg-gradient-to-l from-purple-600 to-fuchsia-600 hover:brightness-110 border border-purple-300/60 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء شخصية</span>
          </button>
        </div>
      </div>

      {/* Inline Username Setup Banner when signed into Google without username */}
      {isSignedIn && !onlineUsername && !guestMode && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-30 bg-zinc-950 border-2 border-amber-400 rounded-2xl p-3 w-[92%] max-w-md shadow-2xl">
          <div className="text-xs font-black text-amber-300 mb-2">
            اختر اسم المستخدم الفريد الخاص بك للظهور للأصدقاء والأونلاين:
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
              onClick={() => void onSaveUsername(usernameDraft)}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black cursor-pointer"
            >
              حفظ
            </button>
            <button
              type="button"
              onClick={() => setGuestMode(true)}
              className="px-2.5 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-[11px] font-bold cursor-pointer"
            >
              لاحقاً
            </button>
          </div>
          {authError && <p className="mt-1.5 text-[11px] text-rose-400 font-bold">{authError}</p>}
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
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <WeaponThumbnail weaponId={w.id} className="w-full h-9 bg-zinc-950/65 rounded-lg p-0.5" />
                        <div className="text-[11px] font-black truncate">{w.nameAr}</div>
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

          {/* Squad Room Code Quick Toggle */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 space-y-2">
            <label className="flex items-center justify-between text-[11px] font-bold text-zinc-200 cursor-pointer">
              <span>تشكيل فريق بكود غرفة للأصدقاء</span>
              <input
                type="checkbox"
                checked={useSquadRoom}
                onChange={(e) => setUseSquadRoom(e.target.checked)}
                className="accent-amber-400"
              />
            </label>
            {useSquadRoom && (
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
            )}
          </div>
        </div>

        {/* Play Button */}
        <button
          type="button"
          onClick={launchPlay}
          className="w-full py-4 rounded-2xl bg-gradient-to-l from-yellow-300 via-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 font-black text-lg shadow-[0_0_28px_rgba(251,191,36,0.45)] flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform"
        >
          <Play className="w-6 h-6 fill-zinc-950" />
          <span>العب الآن</span>
        </button>
      </div>

      {/* Bottom Center Quick Stats & Drag Hint */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-10 hidden md:flex items-center gap-4 bg-zinc-950/90 border border-zinc-800 rounded-full px-5 py-2 text-xs font-bold text-zinc-300">
        <span>اسحب لتدوير البطل 360°</span>
        {squadAlly && (
          <span className="text-sky-300 flex items-center gap-1">
            <Users className="w-3.5 h-3.5" /> بالفرقة: @{squadAlly.username}
          </span>
        )}
        <span className="text-amber-300 flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5" /> فوز: {fpsProfile.wins}
        </span>
        <span className="text-rose-400 flex items-center gap-1">
          <Shield className="w-3.5 h-3.5" /> قتلى: {fpsProfile.kills}
        </span>
      </div>

      {/* Real Friends & Squad Modal */}
      {showFriendsDrawer && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-emerald-400/60 rounded-3xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-emerald-300 font-black">
                <UserPlus className="w-5 h-5" />
                <span>إضافة أصدقاء حقيقيين وتشكيل فرقة</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFriendsDrawer(false)}
                className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto game-scroll">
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
                  onClick={() => void handleAddFriend()}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>إضافة</span>
                </button>
              </div>
              {friendFeedback && (
                <div className="text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-400/40 rounded-xl px-3 py-2">
                  {friendFeedback}
                </div>
              )}

              <div>
                <div className="text-xs font-black text-zinc-300 mb-2">
                  قائمة أصدقائك ({fpsProfile.friends.length})
                </div>
                {fpsProfile.friends.length === 0 ? (
                  <p className="text-xs text-zinc-500 bg-zinc-900 rounded-xl p-3">
                    لم تضف أصدقاء بعد. اطلب من صديقك تسجيل اسم مستخدم ثم ابحث عنه هنا!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {fpsProfile.friends.map((fr) => {
                      const live = onlinePeers.find((u) => u.uid === fr.uid);
                      return (
                        <div
                          key={fr.uid}
                          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-black text-white flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  live ? 'bg-emerald-400' : 'bg-zinc-600'
                                }`}
                              />
                              <span>@{fr.username}</span>
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              {live ? `${live.status} ${live.roomCode ? `(${live.roomCode})` : ''}` : 'غير متصل حالياً'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                if (squadAlly?.uid === fr.uid) {
                                  setSquadAlly(null);
                                  return;
                                }
                                const altChar =
                                  CHARACTERS.find((c) => c.id !== selectedCharacterId) ?? CHARACTERS[0];
                                setSquadAlly({
                                  uid: fr.uid,
                                  username: fr.username,
                                  characterId: altChar.id,
                                  weaponId: fpsProfile.selectedWeaponId,
                                  skinHex: fpsProfile.weaponSkinHex,
                                });
                                setUseSquadRoom(true);
                                setShowFriendsDrawer(false);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                                squadAlly?.uid === fr.uid
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-emerald-500 text-zinc-950'
                              }`}
                            >
                              {squadAlly?.uid === fr.uid ? 'إزالة' : 'دعوة للمنصة'}
                            </button>
                            {live?.roomCode && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSquadCode(live.roomCode);
                                  setUseSquadRoom(true);
                                  setShowFriendsDrawer(false);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-sky-500 text-zinc-950 text-[10px] font-black cursor-pointer"
                              >
                                انضم لفرقته
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveFriend(fr.uid)}
                              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-600 text-zinc-400 hover:text-white cursor-pointer"
                              title="حذف"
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
                    {onlinePeers.map((op) => (
                      <div
                        key={op.uid}
                        className="bg-zinc-900/70 border border-sky-500/30 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-black text-white">{op.username}</span>
                          <span className="text-[10px] text-sky-300 mr-2">{op.status}</span>
                        </div>
                        {!fpsProfile.friends.some((f) => f.uid === op.uid) && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateFpsProfile((prev) => ({
                                ...prev,
                                friends: [
                                  ...prev.friends,
                                  { uid: op.uid, username: op.username, addedAt: new Date().toISOString() },
                                ],
                              }));
                              soundEngine.playPurchase();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[10px] font-black cursor-pointer"
                          >
                            + صديق
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
