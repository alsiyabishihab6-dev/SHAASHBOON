import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Bluetooth,
  BluetoothSearching,
  CheckCircle2,
  Cloud,
  LogOut,
  PlusCircle,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  Swords,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTERS, getCharacterById } from '../game/characters/characterRegistry';
import {
  auth,
  cancelOutgoingFriendRequest,
  FriendWithAvatar,
  lookupPlayerByIdOrUsername,
  removeFriendRecord,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../game/firebase/firebaseClient';
import { BluetoothDiscoveredRoom } from '../game/network/nearbyPlugin';
import {
  autoMatchmakeUnifiedRoom,
  dismissUnifiedRoomInvite,
  getTransportCapabilities,
  listUnifiedOpenRooms,
  normalizeRoomCode,
  sendUnifiedRoomInvite,
  startBluetoothRoomScanner,
  subscribeUnifiedRoomInvites,
  UnifiedInvite,
} from '../game/network/UnifiedMultiplayerTransport';
import { FpsFriendRequest, OnlineBossDef, OnlineGameMode } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
import { UnifiedAuthCard } from './UnifiedAuthCard';

export interface OpenRoomInfo {
  roomCode: string;
  mode: OnlineGameMode;
  maxPlayers: number;
  bossId: string;
  bossNameAr: string;
  playerCount: number;
  status: string;
  bossHp: number;
  bossMaxHp: number;
}

export const SHAASHBOON_ALLOWED_ROOM_SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 11] as const;
export type ShaashboonRoomSize = (typeof SHAASHBOON_ALLOWED_ROOM_SIZES)[number];

export function sanitizeShaashboonRoomSize(raw: number, fallback: ShaashboonRoomSize = 4): ShaashboonRoomSize {
  const n = Math.floor(Number(raw));
  return (SHAASHBOON_ALLOWED_ROOM_SIZES as readonly number[]).includes(n)
    ? (n as ShaashboonRoomSize)
    : fallback;
}

export interface ShaashboonBattleLaunchOpts {
  roomCode: string;
  mode: OnlineGameMode;
  boss: OnlineBossDef;
  maxPlayers?: ShaashboonRoomSize;
  isPrivate?: boolean;
  transportMode?: 'online' | 'bluetooth';
  bluetoothRole?: 'host' | 'join';
  bluetoothEndpointId?: string;
}

interface OnlineModalProps {
  isSignedIn: boolean;
  isFirebaseAuthed: boolean;
  authUid: string | null;
  username: string | null;
  accountAvatarId?: string;
  selectedCharacterId: string;
  initialTab?: 'arena' | 'friends' | 'bluetooth';
  authBusy: boolean;
  authError: string | null;
  onLoginWithGoogle?: () => Promise<void>;
  onGuestLogin?: (username: string) => Promise<void>;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onSaveUsername: (username: string) => Promise<void>;
  onSelectAccountAvatar?: (avatarId: string) => void;
  onSignOut: () => Promise<void>;
  onStartOnlineBattle: (
    roomCode: string,
    mode: OnlineGameMode,
    boss: OnlineBossDef,
    transportOpts?: Omit<ShaashboonBattleLaunchOpts, 'roomCode' | 'mode' | 'boss'>
  ) => void;
  onClose: () => void;
}

const FALLBACK_BOSSES: OnlineBossDef[] = [
  {
    id: 'forest_overlord',
    nameAr: 'زعيم الغابة الأعظم',
    titleAr: 'حارس الغابات العتيقة',
    maxHp: 1800,
    rewardCoins: 150,
    biome: 'forest',
    primaryColor: 0x16a34a,
    accentColor: 0xfacc15,
  },
  {
    id: 'volcano_tyrant',
    nameAr: 'عملاق البركان المشتعل',
    titleAr: 'سيد الحمم والصخور',
    maxHp: 3200,
    rewardCoins: 300,
    biome: 'volcanic',
    primaryColor: 0xea580c,
    accentColor: 0xfde047,
  },
  {
    id: 'cosmic_emperor',
    nameAr: 'إمبراطور المجرة السحري',
    titleAr: 'الزعيم الأسطوري النهائي',
    maxHp: 5000,
    rewardCoins: 600,
    biome: 'fantasy',
    primaryColor: 0x7c3aed,
    accentColor: 0x38bdf8,
  },
];

const MODE_LABELS: Record<OnlineGameMode, { title: string; subtitle: string; badge: string }> = {
  '1v1': {
    title: 'مواجهة 1 ضد 1',
    subtitle: 'تحدي مباشر بين طاقتين — تفادَ الضربات بالتزحلق واسحق خصمك!',
    badge: 'جائزة الفوز +120 عملة',
  },
  '2v2': {
    title: 'تحدي فرق 2 ضد 2',
    subtitle: 'فريق أزرق ضد فريق أحمر — تعاون مع زميلك لإسقاط الفريق المنافس!',
    badge: 'جائزة الفوز +180 عملة',
  },
  coop_boss: {
    title: 'تعاون ضد الزعيم',
    subtitle: 'قاتل مع أصدقائك ولاعبين حقيقيين لهزيمة الزعيم العملاق معاً!',
    badge: 'مكافأة حتى +600 عملة',
  },
};

export const OnlineModal: React.FC<OnlineModalProps> = ({
  isSignedIn,
  isFirebaseAuthed,
  authUid,
  username,
  accountAvatarId = 'mc_flame_hood',
  selectedCharacterId,
  initialTab = 'arena',
  authBusy,
  authError,
  onLoginWithGoogle,
  onGuestLogin,
  onLoginWithUsername,
  onRegisterWithUsername,
  onSaveUsername,
  onSelectAccountAvatar,
  onSignOut,
  onStartOnlineBattle,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'arena' | 'bluetooth' | 'friends'>(initialTab);
  const [draftName, setDraftName] = useState(username ?? '');
  const [bosses] = useState<OnlineBossDef[]>(FALLBACK_BOSSES);
  const [selectedMode, setSelectedMode] = useState<OnlineGameMode>('1v1');
  const [selectedMaxPlayers, setSelectedMaxPlayers] = useState<ShaashboonRoomSize>(2);
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [selectedBossId, setSelectedBossId] = useState<string>('forest_overlord');
  const [roomCodeInput, setRoomCodeInput] = useState<string>(() =>
    `PVP${Math.floor(11 + Math.random() * 88)}`
  );
  const [openRooms, setOpenRooms] = useState<OpenRoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [btScanning, setBtScanning] = useState(false);
  const [btRooms, setBtRooms] = useState<BluetoothDiscoveredRoom[]>([]);
  const [btError, setBtError] = useState<string | null>(null);
  const btStopRef = React.useRef<(() => Promise<void>) | null>(null);
  const transportCaps = getTransportCapabilities();

  // Friends & Invites State
  const [friends, setFriends] = useState<FriendWithAvatar[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FpsFriendRequest[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FpsFriendRequest[]>([]);
  const [friendSearchInput, setFriendSearchInput] = useState('');
  const [searchResult, setSearchResult] = useState<{
    uid: string;
    username: string;
    playerId?: string;
  } | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendMsg, setFriendMsg] = useState<string | null>(null);
  const [friendErr, setFriendErr] = useState<string | null>(null);
  const [roomInvites, setRoomInvites] = useState<UnifiedInvite[]>([]);
  const [sentInviteRoomCode, setSentInviteRoomCode] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (username) setDraftName(username);
  }, [username]);

  useEffect(() => {
    return () => {
      if (btStopRef.current) {
        void btStopRef.current();
        btStopRef.current = null;
      }
    };
  }, []);

  const fetchLobbyData = useCallback(async () => {
    if (!isFirebaseAuthed) {
      setOpenRooms([]);
      return;
    }
    setLoadingRooms(true);
    try {
      const rooms = await listUnifiedOpenRooms<{
        mode?: OnlineGameMode;
        bossId?: string;
        bossNameAr?: string;
        bossHp?: number;
        bossMaxHp?: number;
        arenaStatus?: string;
      }>('shaashboon_25d');
      setOpenRooms(
        rooms.map((rm) => ({
          roomCode: rm.roomCode,
          mode: rm.meta?.mode ?? '1v1',
          maxPlayers: rm.maxPlayers,
          bossId: rm.meta?.bossId ?? 'forest_overlord',
          bossNameAr: rm.meta?.bossNameAr ?? 'غرفة أونلاين',
          playerCount: Object.keys(rm.players || {}).length,
          status: rm.meta?.arenaStatus ?? rm.status,
          bossHp: rm.meta?.bossHp ?? 1800,
          bossMaxHp: rm.meta?.bossMaxHp ?? 1800,
        }))
      );
    } catch {
      // ignore gracefully
    } finally {
      setLoadingRooms(false);
    }
  }, [isFirebaseAuthed]);

  useEffect(() => {
    void fetchLobbyData();
    if (activeTab !== 'arena' || !isFirebaseAuthed) return;
    const timer = window.setInterval(() => {
      void fetchLobbyData();
    }, 4500);
    return () => window.clearInterval(timer);
  }, [fetchLobbyData, activeTab, isFirebaseAuthed]);

  // Firestore real-time friends subscriptions
  useEffect(() => {
    if (!isFirebaseAuthed || !authUid) {
      setFriends([]);
      setIncomingReqs([]);
      setOutgoingReqs([]);
      return;
    }
    const u1 = subscribeFriendsList(authUid, setFriends);
    const u2 = subscribeIncomingFriendRequests(authUid, setIncomingReqs);
    const u3 = subscribeOutgoingFriendRequests(authUid, setOutgoingReqs);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [isFirebaseAuthed, authUid]);

  // Real-time Firebase subscription to Shaashboon 2.5D room invites (NO custom server polling!)
  useEffect(() => {
    if (!isFirebaseAuthed || !authUid) {
      setRoomInvites([]);
      return;
    }
    return subscribeUnifiedRoomInvites(authUid, 'shaashboon_25d', setRoomInvites);
  }, [isFirebaseAuthed, authUid]);

  const selectedBoss = bosses.find((b) => b.id === selectedBossId) ?? bosses[0];

  const handleQuickMatch = async () => {
    if (!isFirebaseAuthed) {
      setFriendErr('المطابقة الأونلاين تتطلب تسجيل الدخول بحساب جوجل أو اسم المستخدم.');
      return;
    }
    setMatchingBusy(true);
    try {
      const prefix = selectedMode === '1v1' ? 'PVP' : selectedMode === '2v2' ? 'TEAM' : 'RAID';
      const match = await autoMatchmakeUnifiedRoom<{ mode?: OnlineGameMode }>(
        'shaashboon_25d',
        prefix,
        (rm) => (rm.meta?.mode ?? '1v1') === selectedMode
      );
      onStartOnlineBattle(match.roomCode, selectedMode, selectedBoss, {
        transportMode: 'online',
        maxPlayers: sanitizeShaashboonRoomSize(selectedMaxPlayers),
        isPrivate: false,
      });
    } catch {
      const prefix = selectedMode === '1v1' ? 'PVP' : selectedMode === '2v2' ? 'TEAM' : 'RAID';
      onStartOnlineBattle(`${prefix}${Math.floor(100 + Math.random() * 899)}`, selectedMode, selectedBoss, {
        transportMode: 'online',
        maxPlayers: sanitizeShaashboonRoomSize(selectedMaxPlayers),
        isPrivate: false,
      });
    } finally {
      setMatchingBusy(false);
    }
  };

  const handleToggleBtScan = async () => {
    setBtError(null);
    if (btScanning) {
      if (btStopRef.current) {
        await btStopRef.current().catch(() => {});
        btStopRef.current = null;
      }
      setBtScanning(false);
      return;
    }
    if (!transportCaps.bluetoothSupported) {
      setBtError('البلوتوث (Nearby Connections) يعمل فقط داخل تطبيق Android APK بدون إنترنت.');
      return;
    }
    try {
      setBtRooms([]);
      setBtScanning(true);
      btStopRef.current = await startBluetoothRoomScanner(
        'shaashboon_25d',
        username || 'ضيف',
        setBtRooms
      );
    } catch (err) {
      setBtScanning(false);
      setBtError(err instanceof Error ? err.message : 'تعذر بدء مسح البلوتوث.');
    }
  };

  const handleSearchFriend = async () => {
    setFriendErr(null);
    setFriendMsg(null);
    setSearchResult(null);
    const clean = friendSearchInput.trim();
    if (clean.length < 2) {
      setFriendErr('اكتب اسم المستخدم الخاص بصديقك للبحث عنه (حرفان على الأقل).');
      return;
    }
    setFriendBusy(true);
    try {
      const found = await lookupPlayerByIdOrUsername(clean);
      if (!found) {
        setFriendErr('لم يتم العثور على لاعب مسجل بهذا الاسم.');
      } else {
        setSearchResult(found);
      }
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'تعذر البحث عن اللاعب.');
    } finally {
      setFriendBusy(false);
    }
  };

  const handleSendFriendReq = async (target: string) => {
    if (!auth.currentUser || !username) return;
    setFriendErr(null);
    setFriendMsg(null);
    setFriendBusy(true);
    try {
      const res = await sendFriendRequest(
        auth.currentUser,
        username,
        selectedCharacterId,
        target
      );
      setFriendMsg(`تم إرسال طلب الصداقة إلى ${res.toUsername} بنجاح!`);
      setSearchResult(null);
      setFriendSearchInput('');
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setFriendBusy(false);
    }
  };

  const handleRespondReq = async (req: FpsFriendRequest, accept: boolean) => {
    if (!username) return;
    setFriendErr(null);
    setFriendBusy(true);
    try {
      await respondFriendRequest(req, accept, username, selectedCharacterId);
      setFriendMsg(
        accept
          ? `تم قبول طلب ${req.fromUsername} وأصبح في قائمة أصدقائك!`
          : `تم رفض طلب ${req.fromUsername}.`
      );
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'تعذر معالجة طلب الصداقة.');
    } finally {
      setFriendBusy(false);
    }
  };

  const handleInviteFriendToRoom = async (friendUid: string, friendUsername: string) => {
    if (!authUid || !username) return;
    setFriendErr(null);
    setFriendMsg(null);
    const cleanCode =
      roomCodeInput.trim().toUpperCase() ||
      `${selectedMode === '1v1' ? 'PVP' : selectedMode === '2v2' ? 'TEAM' : 'RAID'}${Math.floor(100 + Math.random() * 899)}`;
    if (cleanCode !== roomCodeInput) setRoomCodeInput(cleanCode);

    try {
      await sendUnifiedRoomInvite({
        toUid: friendUid,
        fromUid: authUid,
        fromUsername: username,
        game: 'shaashboon_25d',
        roomCode: cleanCode,
        meta: { mode: selectedMode, bossId: selectedBoss.id },
      });
      setSentInviteRoomCode(cleanCode);
      setFriendMsg(`تم إرسال دعوة اللعب إلى ${friendUsername} لغرفة (${cleanCode})!`);
    } catch (err) {
      setFriendErr(err instanceof Error ? err.message : 'تعذر إرسال دعوة اللعب.');
    }
  };

  const handleDismissInvite = async (inviteId: string) => {
    setRoomInvites((prev) => prev.filter((x) => x.id !== inviteId));
    if (!authUid) return;
    await dismissUnifiedRoomInvite(authUid, inviteId);
  };

  const handleAcceptRoomInvite = async (inv: UnifiedInvite) => {
    await handleDismissInvite(inv.id);
    const invBossId = typeof inv.meta?.bossId === 'string' ? inv.meta.bossId : selectedBoss.id;
    const invMode = (inv.meta?.mode as OnlineGameMode | undefined) ?? '1v1';
    const invMax = sanitizeShaashboonRoomSize(Number(inv.meta?.maxPlayers ?? (invMode === '1v1' ? 2 : 4)));
    const boss = bosses.find((b) => b.id === invBossId) ?? selectedBoss;
    onStartOnlineBattle(inv.roomCode, invMode, boss, {
      transportMode: 'online',
      maxPlayers: invMax,
    });
  };

  const friendNotifCount = incomingReqs.length + roomInvites.length;

  return (
    <div className="absolute inset-0 bg-slate-950/90 z-40 flex items-center justify-center p-2.5 sm:p-6">
      <div className="bg-slate-900 border-2 border-purple-400/60 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Swords className="w-6 h-6 text-rose-400 shrink-0" />
            <div>
              <h2 className="text-base sm:text-2xl font-black text-amber-300">
                ساحة الأونلاين والأصدقاء (1v1 · 2v2 · تعاون)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                حساب واحد لجميع ألعاب شعشابون — أضف أصدقاءك باسم المستخدم والعب معهم أونلاين
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 game-scroll">
          {/* Incoming Live Room Invites Banner */}
          {isSignedIn && roomInvites.length > 0 && (
            <div className="space-y-2">
              {roomInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="bg-emerald-950/90 border-2 border-emerald-400 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-lg"
                >
                  <div className="flex items-center gap-2.5">
                    <Bell className="w-5 h-5 text-emerald-300 shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-black text-white">
                        دعوة للعب من @{inv.fromUsername} ({MODE_LABELS[(inv.meta?.mode as OnlineGameMode) || '1v1']?.title ?? 'أونلاين'})
                      </div>
                      <div className="text-[11px] text-emerald-200 font-bold">
                        رمز الغرفة: <span className="font-mono text-amber-300">{inv.roomCode}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAcceptRoomInvite(inv)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      قبول ودخول
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDismissInvite(inv.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                    >
                      تجاهل
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Offline vs Online Banner */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-slate-950/85 border border-slate-700 rounded-2xl p-3 flex items-start gap-2.5">
              <WifiOff className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-black text-xs sm:text-sm text-amber-200">وضع أوفلاين (حفظ محلي)</div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  العب الـ 100 مرحلة كاملة بدون تسجيل — تقدمك ونجومك محفوظة تلقائياً.
                </p>
              </div>
            </div>

            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-2xl p-3 flex items-start gap-2.5">
              <Cloud className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-black text-xs sm:text-sm text-emerald-300">حساب موحّد وأصدقاء مشتركين</div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  سجّل دخولك مرة واحدة باسم المستخدم وكلمة المرور لدخول جميع الألعاب وإضافة الأصدقاء.
                </p>
              </div>
            </div>
          </div>

          {!isSignedIn ? (
            <UnifiedAuthCard
              authBusy={authBusy}
              authError={authError}
              onGoogleLogin={onLoginWithGoogle}
              onGuestLogin={onGuestLogin}
              onLogin={onLoginWithUsername}
              onRegister={onRegisterWithUsername}
              accentColor="sky"
              title="تسجيل الدخول للّعب أونلاين أو بالبلوتوث"
              subtitle="سجّل دخولك بحساب جوجل للعب أونلاين وإضافة الأصدقاء، أو ادخل كضيف باسم مستخدم للعب السريع والبلوتوث في APK."
            />
          ) : (
            <div className="space-y-4">
              {authError && (
                <div className="bg-rose-950/80 border border-rose-500 rounded-2xl px-4 py-2.5 text-xs font-bold text-rose-200">
                  {authError}
                </div>
              )}

              {/* Account & Username Bar */}
              <div className="bg-slate-950/90 border border-slate-700 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CharacterAvatar
                    character={getCharacterById(accountAvatarId)}
                    size={42}
                    variant="head"
                    className="rounded-xl border-2 border-emerald-400 shrink-0"
                  />
                  <div>
                    <div className="text-[11px] text-emerald-400 flex items-center gap-1 font-bold">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>متصل بالحساب الموحّد</span>
                    </div>
                    <div className="text-sm font-black text-white">
                      {username ? `@${username}` : 'يرجى حفظ اسم المستخدم'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={24}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="اسم العرض..."
                    className="bg-slate-900 border border-slate-600 focus:border-amber-400 rounded-xl px-3 py-1.5 text-sm text-white outline-none w-36 sm:w-44"
                  />
                  <button
                    onClick={() => void onSaveUsername(draftName)}
                    disabled={authBusy || draftName.trim().length < 2}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50"
                  >
                    {username ? 'تحديث' : 'حفظ'}
                  </button>
                  <button
                    onClick={() => void onSignOut()}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                    title="تسجيل الخروج"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Navigation Tabs: Online Arena vs Bluetooth vs Friends */}
              <div className="grid grid-cols-3 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('arena')}
                  className={`py-2.5 px-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    activeTab === 'arena'
                      ? 'bg-gradient-to-l from-rose-600 to-purple-600 text-white shadow'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>أونلاين (Firebase)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('bluetooth')}
                  className={`py-2.5 px-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    activeTab === 'bluetooth'
                      ? 'bg-gradient-to-l from-indigo-500 to-blue-600 text-white shadow'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Bluetooth className="w-4 h-4 shrink-0" />
                  <span>بلوتوث (بدون نت)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('friends')}
                  className={`py-2.5 px-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    activeTab === 'friends'
                      ? 'bg-gradient-to-l from-emerald-500 to-teal-600 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>الأصدقاء ({friends.length})</span>
                  {friendNotifCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] tabular-nums">
                      {friendNotifCount}
                    </span>
                  )}
                </button>
              </div>

              {username && activeTab === 'bluetooth' && (
                <div className="bg-slate-950/85 border border-indigo-400/50 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-black text-indigo-300 flex items-center gap-2">
                      <Bluetooth className="w-5 h-5" />
                      <span>لعب جماعي عبر البلوتوث (Android Nearby Connections)</span>
                    </div>
                  </div>
                  {!transportCaps.bluetoothSupported && (
                    <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 px-3 py-2.5 text-xs text-amber-200">
                      ميزة البلوتوث بدون إنترنت تعمل حصرياً داخل تطبيق <strong>Android APK</strong> (Nearby Connections) ولا تعمل في المتصفح.
                    </div>
                  )}
                  {btError && (
                    <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
                      {btError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 space-y-2">
                      <div className="text-xs font-black text-white">إنشاء غرفة بلوتوث ({MODE_LABELS[selectedMode].title})</div>
                      <button
                        type="button"
                        onClick={() =>
                          onStartOnlineBattle(
                            roomCodeInput || `BT${Math.floor(10 + Math.random() * 89)}`,
                            selectedMode,
                            selectedBoss,
                            { transportMode: 'bluetooth', bluetoothRole: 'host' }
                          )
                        }
                        className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-4 h-4" />
                        <span>إنشاء غرفة وبث عبر البلوتوث</span>
                      </button>
                    </div>
                    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 space-y-2">
                      <div className="text-xs font-black text-white">البحث والانضمام لمضيف قريب</div>
                      <button
                        type="button"
                        onClick={() => void handleToggleBtScan()}
                        className={`w-full py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                          btScanning
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        }`}
                      >
                        <BluetoothSearching className="w-4 h-4" />
                        <span>{btScanning ? 'إيقاف البحث' : 'بحث عن غرف قريبة'}</span>
                      </button>
                    </div>
                  </div>
                  {btRooms.length > 0 && (
                    <div className="space-y-2">
                      {btRooms.map((r) => (
                        <div
                          key={r.endpointId}
                          className="bg-slate-900 border border-indigo-400/50 rounded-xl px-3 py-2 flex items-center justify-between"
                        >
                          <span className="text-xs font-black text-white">
                            غرفة {r.roomCode} — {r.hostName}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onStartOnlineBattle(r.roomCode, selectedMode, selectedBoss, {
                                transportMode: 'bluetooth',
                                bluetoothRole: 'join',
                                bluetoothEndpointId: r.endpointId,
                              })
                            }
                            className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
                          >
                            انضم الآن
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {username && activeTab === 'arena' && (
                <div className="space-y-4">
                  {authError && (
                    <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3.5 py-2.5 text-xs font-bold text-rose-200">
                      {authError}
                    </div>
                  )}
                  {!isFirebaseAuthed && (
                    <div className="rounded-2xl border border-amber-400/50 bg-amber-950/40 p-3.5 space-y-2.5">
                      <div className="text-xs font-black text-amber-200">
                        تم الدخول كضيف محلي فقط — للعب أونلاين عبر غرف الإنترنت (Firebase) يلزم تسجيل الدخول بحساب جوجل أو اسم المستخدم وكلمة المرور (أو تفعيل الضيف الأونلاين).
                      </div>
                      {onLoginWithGoogle && (
                        <button
                          type="button"
                          onClick={() => void onLoginWithGoogle()}
                          disabled={authBusy}
                          className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-black text-xs cursor-pointer disabled:opacity-60"
                        >
                          تسجيل الدخول بحساب جوجل للأونلاين
                        </button>
                      )}
                    </div>
                  )}
                  {onSelectAccountAvatar && (
                    <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3">
                      <div className="text-xs font-black text-amber-300 mb-2">
                        صورة حسابك (أفاتار الحساب الشخصي)
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1 game-scroll">
                        {CHARACTERS.slice(0, 18).map((ch) => {
                          const active = accountAvatarId === ch.id;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => onSelectAccountAvatar(ch.id)}
                              title={ch.nameAr}
                              className={`p-1 rounded-xl border-2 shrink-0 transition-transform cursor-pointer ${
                                active
                                  ? 'border-amber-400 bg-amber-500/20 scale-105'
                                  : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                              }`}
                            >
                              <CharacterAvatar character={ch} size={36} variant="head" className="rounded-lg" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 1. Online Game Mode Picker */}
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-amber-300 mb-2">
                      1. اختر نوع التحدي الأونلاين:
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(['1v1', '2v2', 'coop_boss'] as OnlineGameMode[]).map((mode) => {
                        const active = selectedMode === mode;
                        const info = MODE_LABELS[mode];
                        const Icon = mode === '1v1' ? Swords : mode === '2v2' ? Users : Shield;
                        return (
                          <button
                            key={mode}
                            onClick={() => {
                              setSelectedMode(mode);
                              setSelectedMaxPlayers(mode === '1v1' ? 2 : mode === '2v2' ? 4 : 6);
                              const prefix = mode === '1v1' ? 'PVP' : mode === '2v2' ? 'TEAM' : 'RAID';
                              setRoomCodeInput(`${prefix}${Math.floor(11 + Math.random() * 88)}`);
                            }}
                            className={`rounded-2xl p-3 border-2 text-right transition-all cursor-pointer ${
                              active
                                ? 'bg-slate-800 border-amber-400 shadow-lg'
                                : 'bg-slate-950/75 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-black text-white text-sm flex items-center gap-1.5">
                                <Icon className="w-4 h-4 text-amber-300" />
                                {info.title}
                              </span>
                              {active && <CheckCircle2 className="w-4 h-4 text-amber-400" />}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1 leading-snug">{info.subtitle}</p>
                            <div className="mt-2 text-[11px] font-black text-emerald-300">{info.badge}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Boss Selector when Co-op Boss is active */}
                  {selectedMode === 'coop_boss' && (
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-amber-300 mb-2">
                        2. اختر الزعيم للمعركة التعاونية:
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {bosses.map((boss) => {
                          const selected = boss.id === selectedBossId;
                          return (
                            <button
                              key={boss.id}
                              onClick={() => setSelectedBossId(boss.id)}
                              className={`rounded-2xl p-3 border-2 text-right transition-all cursor-pointer ${
                                selected
                                  ? 'bg-slate-800 border-emerald-400 shadow-lg'
                                  : 'bg-slate-950/75 border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-black text-white text-xs sm:text-sm">{boss.nameAr}</span>
                                {selected && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5">{boss.titleAr}</p>
                              <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                                <span className="text-rose-400 tabular-nums">HP: {boss.maxHp}</span>
                                <span className="text-amber-300 tabular-nums">+{boss.rewardCoins} عملة</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Exact Supported Group Sizes (NO 10 allowed) */}
                  <div className="bg-slate-950/90 border border-slate-700 rounded-2xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-black text-amber-300">
                        عدد اللاعبين في الغرفة (المسموح: 2–9 أو 11):
                      </span>
                      <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPrivateRoom}
                          onChange={(e) => setIsPrivateRoom(e.target.checked)}
                          className="accent-amber-400"
                        />
                        <span>غرفة خاصة (بالرمز والدعوات فقط)</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
                      {SHAASHBOON_ALLOWED_ROOM_SIZES.map((sz) => {
                        const active = selectedMaxPlayers === sz;
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setSelectedMaxPlayers(sz)}
                            className={`py-2 rounded-xl border text-xs font-black tabular-nums cursor-pointer transition ${
                              active
                                ? 'bg-amber-400 border-white text-slate-950 shadow'
                                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-400/60'
                            }`}
                          >
                            {sz}P
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Matchmaking + Custom Room */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-gradient-to-l from-indigo-950/90 to-purple-950/90 border-2 border-indigo-400/60 rounded-2xl p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-sm font-black text-white flex items-center gap-1.5">
                          <Zap className="w-4 h-4 text-amber-300" />
                          <span>بحث سريع عن مباراة أونلاين</span>
                        </div>
                        <p className="text-[11px] text-indigo-200 mt-1">
                          يوصلك تلقائياً بأقرب غرفة مفتوحة مع لاعبين آخرين أو ينتظر منافساً لك.
                        </p>
                      </div>
                      <button
                        onClick={() => void handleQuickMatch()}
                        disabled={matchingBusy}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-50"
                      >
                        {matchingBusy ? 'جاري البحث عن لاعبين...' : `دخول سريع (${MODE_LABELS[selectedMode].title})`}
                      </button>
                    </div>

                    <div className="bg-slate-950/90 border border-slate-700 rounded-2xl p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-sm font-black text-white">إنشاء أو دخول برمز غرفة خاص</div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          أرسل الرمز لصديقك أو ادعُه مباشرة من تبويب «الأصدقاء والدعوات».
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          dir="ltr"
                          type="text"
                          maxLength={18}
                          value={roomCodeInput}
                          onChange={(e) => setRoomCodeInput(e.target.value)}
                          placeholder="PVP11"
                          className="bg-slate-900 border border-slate-600 focus:border-purple-400 rounded-xl px-3 py-2 text-sm font-black text-amber-300 text-center w-24 uppercase outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const clean = normalizeRoomCode(roomCodeInput, 'PVP');
                            setRoomCodeInput(clean);
                            const shareText = `${window.location.origin}?room=${clean}`;
                            void navigator.clipboard?.writeText(shareText).catch(() => {});
                            setCopiedCode(true);
                            window.setTimeout(() => setCopiedCode(false), 1800);
                          }}
                          className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-black cursor-pointer shrink-0"
                          title="نسخ رابط ورمز الغرفة"
                        >
                          {copiedCode ? 'تم النسخ!' : 'نسخ'}
                        </button>
                        <button
                          onClick={() => {
                            const clean = normalizeRoomCode(roomCodeInput, 'PVP');
                            setRoomCodeInput(clean);
                            onStartOnlineBattle(clean, selectedMode, selectedBoss, {
                              transportMode: 'online',
                              maxPlayers: sanitizeShaashboonRoomSize(selectedMaxPlayers),
                              isPrivate: isPrivateRoom,
                            });
                          }}
                          className="flex-1 py-2 rounded-xl bg-gradient-to-l from-rose-500 to-purple-600 hover:brightness-110 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>فتح / دخول ({selectedMaxPlayers}P)</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Active Open Rooms */}
                  <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-sky-300">
                        الغرف النشطة الآن ({openRooms.length})
                      </span>
                      <button
                        onClick={() => void fetchLobbyData()}
                        className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                        <span>تحديث</span>
                      </button>
                    </div>
                    {openRooms.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        لا توجد غرف نشطة حالياً — اضغط «دخول سريع» لفتح غرفة في انتظار اللاعبين!
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {openRooms.map((rm) => {
                          const bDef = bosses.find((b) => b.id === rm.bossId) ?? selectedBoss;
                          const full = rm.playerCount >= rm.maxPlayers;
                          return (
                            <div
                              key={rm.roomCode}
                              className="bg-slate-900 border border-slate-700 rounded-xl p-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-black text-white truncate">
                                  <span className="text-amber-300">{rm.roomCode}</span> · {rm.bossNameAr}
                                </div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  اللاعبون: {rm.playerCount}/{rm.maxPlayers} ·{' '}
                                  {rm.status === 'waiting' ? 'بانتظار خصم' : 'قيد القتال'}
                                </div>
                              </div>
                              <button
                                disabled={full}
                                onClick={() =>
                                  onStartOnlineBattle(rm.roomCode, rm.mode, bDef, {
                                    transportMode: 'online',
                                    maxPlayers: sanitizeShaashboonRoomSize(rm.maxPlayers),
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-black text-xs cursor-pointer shrink-0"
                              >
                                {full ? 'ممتلئة' : 'انضم'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {username && activeTab === 'friends' && (
                <div className="space-y-4">
                  {/* Search friend by Username */}
                  <div className="bg-slate-950/90 border border-slate-700 rounded-2xl p-4 space-y-3">
                    <div className="text-xs sm:text-sm font-black text-emerald-300 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4" />
                      <span>إضافة صديق باسم المستخدم</span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        dir="auto"
                        maxLength={24}
                        value={friendSearchInput}
                        onChange={(e) => setFriendSearchInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSearchFriend();
                        }}
                        placeholder="اكتب اسم المستخدم الخاص بصديقك..."
                        className="flex-1 bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2 text-sm text-white outline-none"
                      />
                      <button
                        type="button"
                        disabled={friendBusy}
                        onClick={() => void handleSearchFriend()}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Search className="w-4 h-4" />
                        <span>بحث</span>
                      </button>
                    </div>

                    {searchResult && (
                      <div className="bg-slate-900 border border-emerald-500/50 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-emerald-400" />
                          <span className="font-black text-sm text-white">@{searchResult.username}</span>
                        </div>
                        <button
                          type="button"
                          disabled={friendBusy}
                          onClick={() => void handleSendFriendReq(searchResult.username)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>إرسال طلب صداقة</span>
                        </button>
                      </div>
                    )}

                    {(friendErr || friendMsg) && (
                      <div
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold border ${
                          friendErr
                            ? 'bg-rose-950/80 border-rose-500 text-rose-200'
                            : 'bg-emerald-950/80 border-emerald-500 text-emerald-200'
                        }`}
                      >
                        {friendErr || friendMsg}
                      </div>
                    )}

                    {sentInviteRoomCode && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-950/70 border border-sky-400/50 rounded-xl px-3.5 py-2.5 text-xs">
                        <span className="font-bold text-sky-200">
                          الغرفة الجاهزة لصديقك: <span className="font-mono text-amber-300">{sentInviteRoomCode}</span> ({MODE_LABELS[selectedMode].title})
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartOnlineBattle(sentInviteRoomCode, selectedMode, selectedBoss)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
                        >
                          دخول الغرفة الآن
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Incoming & Outgoing Friend Requests */}
                  {(incomingReqs.length > 0 || outgoingReqs.length > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {incomingReqs.length > 0 && (
                        <div className="bg-slate-950/85 border border-amber-500/40 rounded-2xl p-3.5 space-y-2">
                          <div className="text-xs font-black text-amber-300">
                            طلبات الصداقة الواردة ({incomingReqs.length})
                          </div>
                          {incomingReqs.map((req) => (
                            <div
                              key={req.id}
                              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-black text-white">@{req.fromUsername}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={friendBusy}
                                  onClick={() => void handleRespondReq(req, true)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer"
                                >
                                  قبول
                                </button>
                                <button
                                  type="button"
                                  disabled={friendBusy}
                                  onClick={() => void handleRespondReq(req, false)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-700 text-slate-200 font-bold cursor-pointer"
                                >
                                  رفض
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {outgoingReqs.length > 0 && (
                        <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                          <div className="text-xs font-black text-sky-300">
                            الطلبات المرسلة ({outgoingReqs.length})
                          </div>
                          {outgoingReqs.map((req) => (
                            <div
                              key={req.id}
                              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-bold text-slate-200">@{req.toUsername}</span>
                              <button
                                type="button"
                                onClick={() => void cancelOutgoingFriendRequest(req.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-700 text-slate-300 font-bold cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Friends List with Instant Game Invite */}
                  <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs sm:text-sm font-black text-white">
                        قائمة أصدقائك الموحّدة ({friends.length})
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span>النمط للدعوة:</span>
                        <select
                          value={selectedMode}
                          onChange={(e) => {
                            const m = e.target.value as OnlineGameMode;
                            setSelectedMode(m);
                            const prefix = m === '1v1' ? 'PVP' : m === '2v2' ? 'TEAM' : 'RAID';
                            setRoomCodeInput(`${prefix}${Math.floor(10 + Math.random() * 89)}`);
                          }}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-amber-300 font-bold outline-none"
                        >
                          <option value="1v1">1 ضد 1</option>
                          <option value="2v2">2 ضد 2</option>
                          <option value="coop_boss">تعاون ضد الزعيم</option>
                        </select>
                      </div>
                    </div>

                    {friends.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        لا يوجد أصدقاء بعد — ابحث باسم مستخدم صديقك بالأعلى لإضافته واللعب معه في جميع الألعاب!
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {friends.map((fr) => {
                          const ch = getCharacterById(fr.characterId || 'mc_flame_hood');
                          return (
                            <div
                              key={fr.uid}
                              className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <CharacterAvatar
                                  character={ch}
                                  size={36}
                                  variant="head"
                                  className="rounded-lg border border-slate-700 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-sm font-black text-white truncate">@{fr.username}</div>
                                  <div className="text-[10px] text-emerald-400 font-bold">
                                    متاح في جميع الألعاب
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleInviteFriendToRoom(fr.uid, fr.username)}
                                  className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>دعوة للعب</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (authUid) void removeFriendRecord(authUid, fr.uid);
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-700 text-slate-400 hover:text-white cursor-pointer"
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
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
