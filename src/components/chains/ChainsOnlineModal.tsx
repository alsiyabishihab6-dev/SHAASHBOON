import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  BluetoothSearching,
  Check,
  Copy,
  Globe,
  Link2,
  LogOut,
  Radio,
  RefreshCw,
  Search,
  Send,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { BluetoothDiscoveredRoom } from '../../game/network/nearbyPlugin';
import {
  getTransportCapabilities,
  listUnifiedOpenRooms,
  normalizeRoomCode,
  startBluetoothRoomScanner,
} from '../../game/network/UnifiedMultiplayerTransport';
import { ChainsPublicRoomSummary, ChainsRoomStatePayload } from '../../game/types';
import { UnifiedAuthCard } from '../UnifiedAuthCard';

interface FriendItem {
  uid: string;
  username: string;
}

export interface ChainsRoomMeta {
  isPublic: boolean;
  checkpointIndex: number;
  status: 'active' | 'victory';
  teamRespawnSeq: number;
  victoryAtMs: number | null;
}

interface ChainsOnlineModalProps {
  uid: string;
  username: string;
  isSignedIn: boolean;
  isFirebaseAuthed: boolean;
  authBusy: boolean;
  authError: string | null;
  connectionState: 'offline' | 'connecting' | 'connected' | 'reconnecting';
  transportLabel?: 'online' | 'bluetooth' | null;
  roomState: ChainsRoomStatePayload | null;
  errorMsg: string | null;
  friends: FriendItem[];
  onLoginWithGoogle?: () => Promise<void>;
  onGuestLogin?: (guestName: string) => Promise<void>;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onCreateRoom: (isPublic: boolean, maxPlayers: number) => void;
  onJoinRoom: (roomCode: string) => void;
  onAutoMatchmake: () => void;
  onHostBluetoothRoom: (roomCode: string) => void;
  onJoinBluetoothRoom: (roomCode: string, endpointId: string) => void;
  onLeaveRoom: () => void;
  onInviteFriend: (friendUid: string) => void;
  onClose: () => void;
}

export const ChainsOnlineModal: React.FC<ChainsOnlineModalProps> = ({
  uid,
  username,
  isSignedIn,
  isFirebaseAuthed,
  authBusy,
  authError,
  connectionState,
  transportLabel,
  roomState,
  errorMsg,
  friends,
  onLoginWithGoogle,
  onGuestLogin,
  onLoginWithUsername,
  onRegisterWithUsername,
  onCreateRoom,
  onJoinRoom,
  onAutoMatchmake,
  onHostBluetoothRoom,
  onJoinBluetoothRoom,
  onLeaveRoom,
  onInviteFriend,
  onClose,
}) => {
  const [tab, setTab] = useState<'online' | 'bluetooth'>(
    transportLabel === 'bluetooth' ? 'bluetooth' : 'online'
  );
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [btCodeInput, setBtCodeInput] = useState(`CHN${Math.floor(100 + Math.random() * 899)}`);
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [publicRooms, setPublicRooms] = useState<ChainsPublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});

  // Bluetooth Nearby scanner state
  const caps = getTransportCapabilities();
  const [btScanning, setBtScanning] = useState(false);
  const [btError, setBtError] = useState<string | null>(null);
  const [btRooms, setBtRooms] = useState<BluetoothDiscoveredRoom[]>([]);
  const stopScanRef = useRef<(() => Promise<void>) | null>(null);

  const stopBtScan = async () => {
    if (stopScanRef.current) {
      await stopScanRef.current().catch(() => {});
      stopScanRef.current = null;
    }
    setBtScanning(false);
  };

  useEffect(() => {
    return () => {
      if (stopScanRef.current) {
        void stopScanRef.current();
        stopScanRef.current = null;
      }
    };
  }, []);

  const fetchPublicRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await listUnifiedOpenRooms<ChainsRoomMeta>('chains_3d');
      const mapped: ChainsPublicRoomSummary[] = list
        .filter((r) => r.meta?.isPublic !== false)
        .map((r) => {
          const host = r.players?.[r.hostUid] || Object.values(r.players || {})[0];
          return {
            roomCode: r.roomCode,
            hostUsername: host?.username || 'قائد الفريق',
            playerCount: Object.keys(r.players || {}).length,
            maxPlayers: r.maxPlayers || 4,
            checkpointIndex: r.meta?.checkpointIndex ?? 0,
          };
        });
      setPublicRooms(mapped);
    } catch {
      // ignore read failure cleanly
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (tab === 'online' && !roomState && isFirebaseAuthed) {
      void fetchPublicRooms();
      const timer = window.setInterval(() => {
        void fetchPublicRooms();
      }, 4500);
      return () => window.clearInterval(timer);
    } else if (tab === 'online') {
      void stopBtScan();
    }
  }, [tab, roomState, isFirebaseAuthed]);

  const handleToggleBtScan = async () => {
    setBtError(null);
    if (btScanning) {
      await stopBtScan();
      return;
    }
    if (!caps.bluetoothSupported) {
      setBtError('البلوتوث المباشر (Nearby Connections) متاح داخل تطبيق Android APK بدون إنترنت.');
      return;
    }
    try {
      setBtRooms([]);
      setBtScanning(true);
      const stop = await startBluetoothRoomScanner('chains_3d', username, (rooms) => {
        setBtRooms(rooms);
      });
      stopScanRef.current = stop;
    } catch (err) {
      setBtScanning(false);
      setBtError(err instanceof Error ? err.message : 'تعذر بدء البحث عبر البلوتوث.');
    }
  };

  const handleCopyCode = () => {
    if (!roomState?.roomCode) return;
    void navigator.clipboard?.writeText(roomState.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Link2 className="w-6 h-6 text-emerald-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">
                اللعب الجماعي — سلاسل شعشبون (1–4 لاعبين)
              </h2>
              <p className="text-xs text-slate-400">
                الحالة:{' '}
                {connectionState === 'connected' && roomState
                  ? `متصل بالغرفة ${roomState.roomCode} (${transportLabel === 'bluetooth' ? 'بلوتوث P2P' : 'Firebase أونلاين'})`
                  : connectionState === 'connecting'
                  ? 'جاري الاتصال بالغرفة...'
                  : connectionState === 'reconnecting'
                  ? 'انقطع الاتصال — جاري إعادة الاتصال...'
                  : 'غير منضم إلى غرفة (وضع اللعب الفردي)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopBtScan();
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {(errorMsg || btError) && (
          <div className="bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold rounded-xl px-3.5 py-2.5">
            {errorMsg || btError}
          </div>
        )}

        {roomState ? (
          <div className="space-y-4">
            <div className="bg-slate-950 border border-emerald-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400 font-bold">رمز الغرفة للمشاركة</div>
                <div className="text-2xl font-black tracking-widest text-amber-300 tabular-nums">
                  {roomState.roomCode}
                </div>
                <div className="text-xs text-emerald-300 font-bold mt-0.5">
                  نقطة الحفظ الجماعية: #{roomState.checkpointIndex} ·{' '}
                  {transportLabel === 'bluetooth'
                    ? 'بلوتوث مباشر بدون إنترنت'
                    : roomState.isPublic
                    ? 'غرفة عامة (Firebase)'
                    : 'غرفة خاصة (Firebase)'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex items-center gap-1.5 bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs px-3.5 py-2 rounded-xl cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>مغادرة الغرفة</span>
                </button>
              </div>
            </div>

            {/* Connected Squad Members */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-xs font-black text-slate-300 flex items-center justify-between">
                <span>الأعضاء المرتبطون بالسلسلة ({roomState.players.length}/{roomState.maxPlayers})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {roomState.players.map((pl) => (
                  <div
                    key={pl.uid}
                    className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="font-bold text-white truncate">
                      {pl.username}{' '}
                      {pl.uid === uid && <span className="text-amber-300">(أنت)</span>}
                      {pl.uid === roomState.hostUid && (
                        <span className="text-emerald-400"> · القائد</span>
                      )}
                    </div>
                    <span
                      className={`font-bold shrink-0 ${
                        !pl.connected
                          ? 'text-amber-400'
                          : pl.hanging
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {!pl.connected ? 'إعادة اتصال' : pl.hanging ? 'معلّق' : 'متصل'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Friend Invites (for online rooms) */}
            {transportLabel !== 'bluetooth' && friends.length > 0 && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2">
                <div className="text-xs font-black text-sky-300">دعوة الأصدقاء المسجلين</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                  {friends.map((fr) => (
                    <div
                      key={fr.uid}
                      className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-slate-200 truncate">{fr.username}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onInviteFriend(fr.uid);
                          setInvitedUids((prev) => ({ ...prev, [fr.uid]: true }));
                        }}
                        className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-2.5 py-1 rounded-lg cursor-pointer shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        <span>{invitedUids[fr.uid] ? 'تم الإرسال' : 'دعوة'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Switch Online / Bluetooth */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 text-xs font-black">
              <button
                type="button"
                onClick={() => setTab('online')}
                className={`py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer ${
                  tab === 'online' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe className="w-4 h-4" />
                <span>أونلاين (Firebase مجاني)</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('bluetooth')}
                className={`py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer ${
                  tab === 'bluetooth' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Bluetooth className="w-4 h-4" />
                <span>بلوتوث (بدون إنترنت)</span>
              </button>
            </div>

            {tab === 'online' ? (
              !isFirebaseAuthed ? (
                <UnifiedAuthCard
                  authBusy={authBusy}
                  authError={authError}
                  onGoogleLogin={onLoginWithGoogle}
                  onGuestLogin={!isSignedIn ? onGuestLogin : undefined}
                  onLogin={onLoginWithUsername}
                  onRegister={onRegisterWithUsername}
                  accentColor="emerald"
                  title="تسجيل الدخول للّعب أونلاين عبر Firebase"
                  subtitle="سجّل دخولك بحساب جوجل أو باسم المستخدم (أو ادخل كضيف) لفتح اللعب الجماعي ومطابقة الغرف."
                />
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={connectionState === 'connecting'}
                      onClick={onAutoMatchmake}
                      className="flex items-center justify-center gap-2 bg-gradient-to-l from-emerald-500 to-teal-600 hover:brightness-110 disabled:opacity-60 text-slate-950 font-black text-sm py-3.5 px-4 rounded-2xl shadow-lg cursor-pointer"
                    >
                      <Search className="w-5 h-5" />
                      <span>
                        {connectionState === 'connecting' ? 'جاري البحث والدخول...' : 'بحث تلقائي عن لاعبين'}
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && joinCodeInput.trim() && connectionState !== 'connecting') {
                            onJoinRoom(normalizeRoomCode(joinCodeInput, 'CHN'));
                          }
                        }}
                        placeholder="CHN1234"
                        maxLength={24}
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={!joinCodeInput.trim() || connectionState === 'connecting'}
                        onClick={() => {
                          if (joinCodeInput.trim()) {
                            onJoinRoom(normalizeRoomCode(joinCodeInput, 'CHN'));
                          }
                        }}
                        className="bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs px-4 py-3 rounded-xl cursor-pointer shrink-0"
                      >
                        {connectionState === 'connecting' ? 'جاري...' : 'انضمام'}
                      </button>
                    </div>
                  </div>

                  {/* Create Private / Public Room */}
                  <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-black text-slate-200">إنشاء غرفة جديدة (بحد أقصى 4 لاعبين)</div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsPublic(true)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            isPublic
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          غرفة عامة
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsPublic(false)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            !isPublic
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          غرفة خاصة للأصدقاء
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-slate-400 font-bold">الحد الأقصى:</span>
                        {[2, 3, 4].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setMaxPlayers(cnt)}
                            className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer tabular-nums ${
                              maxPlayers === cnt
                                ? 'bg-sky-500 text-white border-sky-300'
                                : 'bg-slate-900 text-slate-300 border-slate-700'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={connectionState === 'connecting'}
                        onClick={() => onCreateRoom(isPublic, maxPlayers)}
                        className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-black text-xs px-4 py-2 rounded-xl cursor-pointer"
                      >
                        <Users className="w-4 h-4" />
                        <span>{connectionState === 'connecting' ? 'جاري الإنشاء...' : 'إنشاء غرفة الآن'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Public Rooms Browser */}
                  <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-sky-400" />
                        <span>الغرف العامة المتاحة على Firebase</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void fetchPublicRooms()}
                        className="text-xs text-sky-300 hover:text-sky-200 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                        <span>تحديث</span>
                      </button>
                    </div>

                    {publicRooms.length === 0 ? (
                      <div className="text-xs text-slate-400 py-3 text-center">
                        لا توجد غرف عامة مفتوحة حالياً — أنشئ غرفة أو اضغط «بحث تلقائي»!
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {publicRooms.map((r) => (
                          <div
                            key={r.roomCode}
                            className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-black text-amber-300 tabular-nums">{r.roomCode}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="text-white font-bold">{r.hostUsername}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="text-emerald-300 tabular-nums">
                                نقطة حفظ #{r.checkpointIndex}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sky-300 font-bold tabular-nums">
                                {r.playerCount}/{r.maxPlayers}
                              </span>
                              <button
                                type="button"
                                onClick={() => onJoinRoom(r.roomCode)}
                                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3 py-1 rounded-lg cursor-pointer"
                              >
                                دخول
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            ) : (
              /* Bluetooth Nearby Connections Tab */
              <div className="space-y-4">
                {!caps.bluetoothSupported && (
                  <div className="rounded-xl border border-amber-400/50 bg-amber-950/45 p-3 flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
                    <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                    <span>
                      اللعب بالبلوتوث الحقيقي عبر <strong>Android Nearby Connections</strong> يعمل بدون إنترنت داخل تطبيق <strong>Android APK</strong> فقط.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-slate-700 bg-slate-950 p-4 space-y-2.5">
                    <div className="text-xs font-black text-white">1. إنشاء غرفة بلوتوث (المضيف)</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={12}
                        value={btCodeInput}
                        onChange={(e) => setBtCodeInput(e.target.value.toUpperCase())}
                        className="w-24 bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-center font-black text-indigo-300 text-xs uppercase outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void stopBtScan().then(() =>
                            onHostBluetoothRoom(btCodeInput.trim() || 'CHN101')
                          );
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-4 h-4" />
                        <span>إنشاء وبث الغرفة</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-700 bg-slate-950 p-4 space-y-2.5">
                    <div className="text-xs font-black text-white">2. الانضمام لغرفة بلوتوث قريبة</div>
                    <button
                      type="button"
                      onClick={() => void handleToggleBtScan()}
                      className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                        btScanning
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      }`}
                    >
                      <BluetoothSearching className={`w-4 h-4 ${btScanning ? 'animate-pulse' : ''}`} />
                      <span>{btScanning ? 'إيقاف البحث' : 'البحث عن مضيف قريب'}</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-2">
                  <div className="text-xs font-black text-indigo-200">
                    الغرف المكتشفة عبر البلوتوث ({btRooms.length})
                  </div>
                  {btRooms.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      {btScanning
                        ? 'جاري المسح... تأكد من فتح البلوتوث على الجهازين.'
                        : 'اضغط «البحث عن مضيف قريب» للانضمام للاعب آخر بدون إنترنت.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {btRooms.map((r) => (
                        <div
                          key={r.endpointId}
                          className="bg-slate-900 border border-indigo-400/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="text-xs font-black text-white">
                            غرفة <span className="text-indigo-300">{r.roomCode}</span> · المضيف: {r.hostName}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void stopBtScan().then(() =>
                                onJoinBluetoothRoom(r.roomCode, r.endpointId)
                              );
                            }}
                            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-3.5 py-1.5 rounded-lg cursor-pointer"
                          >
                            اتصال ودخول
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
