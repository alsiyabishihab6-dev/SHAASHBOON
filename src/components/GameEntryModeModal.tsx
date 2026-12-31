import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  BluetoothSearching,
  CheckCircle2,
  Database,
  Globe,
  PlusCircle,
  Radio,
  RefreshCw,
  User,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { BluetoothDiscoveredRoom } from '../game/network/nearbyPlugin';
import {
  autoMatchmakeUnifiedRoom,
  GameTransportId,
  getTransportCapabilities,
  listUnifiedOpenRooms,
  normalizeRoomCode,
  PlayEntryMode,
  startBluetoothRoomScanner,
  UnifiedRoomSnapshot,
} from '../game/network/UnifiedMultiplayerTransport';
import { saveCustomRtdbUrl } from '../game/firebase/firebaseClient';

export interface UnifiedModeSelection {
  entryMode: PlayEntryMode;
  transportMode?: 'online' | 'bluetooth';
  roomCode?: string;
  roomMeta?: Record<string, unknown>;
  bluetoothRole?: 'host' | 'join';
  bluetoothEndpointId?: string;
}

interface GameEntryModeModalProps {
  gameId: GameTransportId;
  gameTitleAr: string;
  gameSubtitleAr: string;
  username: string;
  isFirebaseAuthenticated: boolean;
  accentColor?: 'sky' | 'amber' | 'red' | 'emerald';
  defaultRoomPrefix?: string;
  externalError?: string | null;
  onSelectSolo: () => void;
  onStartMultiplayer: (selection: UnifiedModeSelection) => void | boolean | Promise<void | boolean>;
  onOpenAuth?: () => void;
  onClose: () => void;
}

const ACCENTS = {
  sky: 'border-sky-400/70 text-sky-300',
  amber: 'border-amber-400/70 text-amber-300',
  red: 'border-red-500/70 text-red-300',
  emerald: 'border-emerald-400/70 text-emerald-300',
};

export const GameEntryModeModal: React.FC<GameEntryModeModalProps> = ({
  gameId,
  gameTitleAr,
  gameSubtitleAr,
  username,
  isFirebaseAuthenticated,
  accentColor = 'sky',
  defaultRoomPrefix = 'SH',
  externalError = null,
  onSelectSolo,
  onStartMultiplayer,
  onOpenAuth,
  onClose,
}) => {
  const [selectedTab, setSelectedTab] = useState<'choose' | 'online' | 'bluetooth'>('choose');
  const [roomCodeInput, setRoomCodeInput] = useState(
    `${defaultRoomPrefix}${Math.floor(100 + Math.random() * 899)}`
  );
  const [openRooms, setOpenRooms] = useState<UnifiedRoomSnapshot[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [matchBusy, setMatchBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // RTDB URL quick configuration if needed
  const [caps, setCaps] = useState(() => getTransportCapabilities());
  const [showRtdbConfig, setShowRtdbConfig] = useState(false);
  const [rtdbUrlDraft, setRtdbUrlDraft] = useState(caps.rtdbUrl || '');

  // Bluetooth Nearby Connections scanner
  const [btScanning, setBtScanning] = useState(false);
  const [btRooms, setBtRooms] = useState<BluetoothDiscoveredRoom[]>([]);
  const stopScanRef = useRef<(() => Promise<void>) | null>(null);

  const stopBtScanIfActive = async () => {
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

  const refreshOnlineRooms = async () => {
    setLoadingRooms(true);
    setStatusError(null);
    try {
      const list = await listUnifiedOpenRooms(gameId);
      setOpenRooms(list);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'تعذر جلب الغرف من Firebase.');
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (selectedTab !== 'online') {
      void stopBtScanIfActive();
      return;
    }
    void refreshOnlineRooms();
    const timer = window.setInterval(() => {
      void refreshOnlineRooms();
    }, 4500);
    return () => window.clearInterval(timer);
  }, [selectedTab, gameId]);

  const dispatchMultiplayer = async (sel: UnifiedModeSelection) => {
    setMatchBusy(true);
    setStatusError(null);
    try {
      const res = await onStartMultiplayer(sel);
      if (res === false) {
        setStatusError('تعذر الاتصال بالغرفة — تأكد من تسجيل الدخول أو حاول برمز آخر.');
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'تعذر الاتصال بالغرفة.');
    } finally {
      setMatchBusy(false);
    }
  };

  const handleOnlineQuickMatch = async () => {
    if (!isFirebaseAuthenticated) {
      setStatusError('يرجى تسجيل الدخول بحساب جوجل أو اسم المستخدم (أو الضيف أونلاين) أولاً.');
      onOpenAuth?.();
      return;
    }
    setMatchBusy(true);
    setStatusError(null);
    try {
      const matched = await autoMatchmakeUnifiedRoom(gameId, defaultRoomPrefix);
      await dispatchMultiplayer({
        entryMode: 'online',
        transportMode: 'online',
        roomCode: matched.roomCode,
        roomMeta: matched.existingRoom?.meta,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'تعذر إتمام المطابقة التلقائية.');
      setMatchBusy(false);
    }
  };

  const handleJoinOrCreateOnlineCode = async () => {
    if (!isFirebaseAuthenticated) {
      setStatusError('يرجى تسجيل الدخول بحساب جوجل أو اسم المستخدم أولاً لفتح الغرفة.');
      onOpenAuth?.();
      return;
    }
    const clean = normalizeRoomCode(roomCodeInput, defaultRoomPrefix);
    setRoomCodeInput(clean);
    await dispatchMultiplayer({
      entryMode: 'online',
      transportMode: 'online',
      roomCode: clean,
    });
  };

  const handleStartBluetoothHost = async () => {
    setStatusError(null);
    await stopBtScanIfActive();
    if (!caps.bluetoothSupported) {
      setStatusError(
        'البلوتوث بدون إنترنت (Nearby Connections) يعمل داخل تطبيق Android APK فقط ولا يعمل عبر المتصفح.'
      );
      return;
    }
    const clean = normalizeRoomCode(roomCodeInput, 'BT');
    onStartMultiplayer({
      entryMode: 'bluetooth',
      transportMode: 'bluetooth',
      roomCode: clean,
      bluetoothRole: 'host',
    });
  };

  const handleToggleBluetoothScan = async () => {
    setStatusError(null);
    if (btScanning) {
      await stopBtScanIfActive();
      return;
    }
    if (!caps.bluetoothSupported) {
      setStatusError(
        'البحث عبر البلوتوث (Nearby Connections) يعمل داخل تطبيق Android APK فقط — تأكد من تثبيت التطبيق على جهازين أندرويد.'
      );
      return;
    }
    try {
      setBtRooms([]);
      setBtScanning(true);
      const stopFn = await startBluetoothRoomScanner(gameId, username, (rooms) => {
        setBtRooms(rooms);
      });
      stopScanRef.current = stopFn;
    } catch (err) {
      setBtScanning(false);
      setStatusError(err instanceof Error ? err.message : 'تعذر بدء مسح البلوتوث.');
    }
  };

  const handleSaveRtdbUrl = () => {
    if (saveCustomRtdbUrl(rtdbUrlDraft)) {
      setCaps(getTransportCapabilities());
      setShowRtdbConfig(false);
      setStatusError(null);
    } else {
      setStatusError('أدخل رابط Firebase Realtime Database صحيح يبدأ بـ https://');
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div
        className={`w-full max-w-2xl rounded-3xl bg-slate-900 border-2 ${ACCENTS[accentColor]} shadow-2xl overflow-hidden text-right`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/70">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white">{gameTitleAr}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{gameSubtitleAr}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopBtScanIfActive();
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto game-scroll">
          {/* 3 Main Mode Cards: Solo, Online, Bluetooth */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                void stopBtScanIfActive();
                onSelectSolo();
              }}
              className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/35 hover:bg-emerald-900/45 p-4 text-right transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <User className="w-6 h-6 text-emerald-400" />
                <span className="text-[10px] font-black bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-lg">
                  بدون إنترنت
                </span>
              </div>
              <div className="mt-2.5 text-base font-black text-white">لعب فردي</div>
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                ابدأ اللعب فوراً وحدك مع حفظ التقدم والنتائج محلياً.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTab('online')}
              className={`rounded-2xl border-2 p-4 text-right transition-all cursor-pointer ${
                selectedTab === 'online'
                  ? 'border-sky-400 bg-sky-950/60 shadow-lg'
                  : 'border-sky-500/50 bg-sky-950/25 hover:bg-sky-950/45'
              }`}
            >
              <div className="flex items-center justify-between">
                <Globe className="w-6 h-6 text-sky-400" />
                <span className="text-[10px] font-black bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded-lg">
                  Firebase مجاني
                </span>
              </div>
              <div className="mt-2.5 text-base font-black text-white flex items-center gap-1.5">
                <span>أونلاين</span>
                {selectedTab === 'online' && <CheckCircle2 className="w-4 h-4 text-sky-400" />}
              </div>
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                غرف برمز ومطابقة تلقائية عبر Firebase بدون سيرفر خاص.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTab('bluetooth')}
              className={`rounded-2xl border-2 p-4 text-right transition-all cursor-pointer ${
                selectedTab === 'bluetooth'
                  ? 'border-indigo-400 bg-indigo-950/60 shadow-lg'
                  : 'border-indigo-500/50 bg-indigo-950/25 hover:bg-indigo-950/45'
              }`}
            >
              <div className="flex items-center justify-between">
                <Bluetooth className="w-6 h-6 text-indigo-300" />
                <span className="text-[10px] font-black bg-indigo-500/20 text-indigo-200 px-2 py-0.5 rounded-lg">
                  Nearby P2P
                </span>
              </div>
              <div className="mt-2.5 text-base font-black text-white flex items-center gap-1.5">
                <span>بلوتوث</span>
                {selectedTab === 'bluetooth' && <CheckCircle2 className="w-4 h-4 text-indigo-300" />}
              </div>
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                لعب جماعي مباشر بين جهازي Android بدون إنترنت نهائياً.
              </p>
            </button>
          </div>

          {(statusError || externalError) && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3.5 py-2.5 text-xs font-bold text-rose-200">
              {statusError || externalError}
            </div>
          )}

          {/* ONLINE PANEL */}
          {selectedTab === 'online' && (
            <div className="rounded-2xl border border-sky-500/40 bg-slate-950/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-black text-sky-300">
                  <Database className="w-4 h-4" />
                  <span>
                    نظام الأونلاين:{' '}
                    {caps.rtdbConfigured
                      ? 'Firebase Realtime Database (Spark)'
                      : 'Firebase Cloud Fallback (جاهز للعب أونلاين)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRtdbConfig((v) => !v)}
                  className="text-[11px] text-slate-400 hover:text-sky-300 underline cursor-pointer"
                >
                  {caps.rtdbConfigured ? 'تعديل رابط RTDB' : 'ربط رابط Realtime Database'}
                </button>
              </div>

              {showRtdbConfig && (
                <div className="rounded-xl bg-slate-900 border border-slate-700 p-3 space-y-2">
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    من Firebase Console ← Build ← Realtime Database (خطة Spark المجانية) انسخ الرابط وألصقه هنا:
                  </p>
                  <div className="flex gap-2">
                    <input
                      dir="ltr"
                      type="text"
                      value={rtdbUrlDraft}
                      onChange={(e) => setRtdbUrlDraft(e.target.value)}
                      placeholder="https://cellular-layout-hlhpf-default-rtdb.firebaseio.com"
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveRtdbUrl}
                      className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      حفظ
                    </button>
                  </div>
                </div>
              )}

              {!isFirebaseAuthenticated && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-200">
                    للعب أونلاين عبر Firebase، سجّل دخولك بجوجل أو باسم المستخدم أولاً.
                  </span>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      تسجيل الدخول الآن
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={matchBusy}
                  onClick={() => void handleOnlineQuickMatch()}
                  className="py-3 px-4 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Zap className="w-4 h-4" />
                  <span>{matchBusy ? 'جاري البحث عن غرفة...' : 'مطابقة تلقائية (دخول سريع)'}</span>
                </button>

                <div className="flex gap-2">
                  <input
                    dir="ltr"
                    type="text"
                    maxLength={18}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleJoinOrCreateOnlineCode();
                    }}
                    placeholder="ROOM123"
                    className="w-28 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-center font-black text-amber-300 uppercase outline-none text-sm"
                  />
                  <button
                    type="button"
                    disabled={matchBusy}
                    onClick={() => void handleJoinOrCreateOnlineCode()}
                    className="flex-1 py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{matchBusy ? 'جاري الدخول...' : 'إنشاء / دخول برمز'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-sky-300">
                    الغرف النشطة على Firebase ({openRooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshOnlineRooms()}
                    className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                    <span>تحديث</span>
                  </button>
                </div>
                {openRooms.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    لا توجد غرف مفتوحة حالياً — اضغط «مطابقة تلقائية» لفتح غرفة جديدة.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {openRooms.map((rm) => {
                      const count = Object.keys(rm.players || {}).length;
                      const full = count >= rm.maxPlayers;
                      return (
                        <div
                          key={rm.roomCode}
                          className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-black text-amber-300 truncate">{rm.roomCode}</div>
                            <div className="text-[10px] text-slate-400">
                              اللاعبون: {count}/{rm.maxPlayers}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={full || matchBusy}
                            onClick={() => {
                              if (!isFirebaseAuthenticated) {
                                setStatusError('يرجى تسجيل الدخول أولاً للانضمام للغرفة.');
                                onOpenAuth?.();
                                return;
                              }
                              void dispatchMultiplayer({
                                entryMode: 'online',
                                transportMode: 'online',
                                roomCode: rm.roomCode,
                                roomMeta: rm.meta,
                              });
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 text-slate-950 font-black text-xs cursor-pointer"
                          >
                            {full ? 'ممتلئة' : matchBusy ? '...' : 'انضم'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BLUETOOTH NEARBY CONNECTIONS PANEL */}
          {selectedTab === 'bluetooth' && (
            <div className="rounded-2xl border border-indigo-400/50 bg-slate-950/85 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black text-indigo-300">
                  <Bluetooth className="w-4 h-4" />
                  <span>بلوتوث مباشر (Android Nearby Connections — بدون إنترنت)</span>
                </div>
                <span className="text-[11px] font-bold text-emerald-300">
                  الاسم: {username}
                </span>
              </div>

              {!caps.bluetoothSupported && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-950/45 p-3 flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
                  <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                  <span>
                    أنت الآن داخل المتصفح. البلوتوث الحقيقي عبر <strong>Nearby Connections</strong> مدمج في تطبيق <strong>Android APK</strong> ولا يستخدم Web Bluetooth. ثبّت الـ APK على جهازي Android للعب بدون إنترنت.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-3 space-y-2">
                  <div className="text-xs font-black text-white">1. إنشاء غرفة بلوتوث (المضيف)</div>
                  <div className="flex gap-2">
                    <input
                      dir="ltr"
                      type="text"
                      maxLength={12}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      className="w-24 bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-center font-black text-indigo-300 text-xs uppercase outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleStartBluetoothHost()}
                      className="flex-1 py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      <span>إنشاء وبث الغرفة</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-3 space-y-2">
                  <div className="text-xs font-black text-white">2. الانضمام لغرفة قريبة (الضيف)</div>
                  <button
                    type="button"
                    onClick={() => void handleToggleBluetoothScan()}
                    className={`w-full py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                      btScanning
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    <BluetoothSearching className={`w-4 h-4 ${btScanning ? 'animate-pulse' : ''}`} />
                    <span>{btScanning ? 'إيقاف البحث عن الغرف' : 'البحث عن مضيف قريب'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-2">
                <div className="text-xs font-black text-indigo-200">
                  الأجهزة والغرف المكتشفة ({btRooms.length})
                </div>
                {btRooms.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {btScanning
                      ? 'جاري البحث عبر Nearby Connections... تأكد أن المضيف فتح الغرفة وفعّل البلوتوث والموقع.'
                      : 'اضغط «البحث عن مضيف قريب» للعثور على اللاعب الآخر.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {btRooms.map((r) => (
                      <div
                        key={r.endpointId}
                        className="bg-slate-950 border border-indigo-400/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">
                            غرفة <span className="text-indigo-300">{r.roomCode}</span> — المضيف: {r.hostName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void stopBtScanIfActive().then(() =>
                              onStartMultiplayer({
                                entryMode: 'bluetooth',
                                transportMode: 'bluetooth',
                                roomCode: r.roomCode,
                                bluetoothRole: 'join',
                                bluetoothEndpointId: r.endpointId,
                              })
                            );
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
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
      </div>
    </div>
  );
};
