import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Play,
  QrCode,
  Radio,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  cancelOutgoingFriendRequest,
  FriendWithAvatar,
  GuestSessionUser,
  lookupPlayerByIdOrUsername,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../../game/platform/guestClient';
import { isNativeAndroidNearbySupported } from '../../game/multiplayer/nearbyBridge';
import {
  SharedMultiplayerSnapshot,
  sharedMultiplayer,
} from '../../game/multiplayer/sharedMultiplayer';
import { FpsFriendRequest, JafaritoDifficulty } from '../../game/types';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface JafaritoOnlineHubModalProps {
  authUser: GuestSessionUser | null;
  onlineUsername: string | null;
  playerId: string | null;
  authBusy: boolean;
  authError: string | null;
  onBootstrapSession?: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onLaunchCoopMatch: (opts: {
    roomCode: string;
    difficulty: JafaritoDifficulty;
    isHost: boolean;
    transport: 'nearby';
  }) => void;
  onClose: () => void;
}

export const JafaritoOnlineHubModal: React.FC<JafaritoOnlineHubModalProps> = ({
  authUser,
  onlineUsername,
  playerId,
  authBusy,
  authError,
  onBootstrapSession,
  onSaveUsername,
  onLaunchCoopMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<'coop' | 'friends' | 'qr'>('coop');
  const [nameInput, setNameInput] = useState(onlineUsername ?? '');
  const [copiedId, setCopiedId] = useState(false);

  // Friends & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<{
    uid: string;
    username: string;
    playerId?: string;
  } | null>(null);
  const [friendFeedback, setFriendFeedback] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendWithAvatar[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FpsFriendRequest[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FpsFriendRequest[]>([]);

  // QR Code & Scanner state
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scanInput, setScanInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  // Nearby P2P Co-op Room state (offline Bluetooth / Wi-Fi Direct)
  const [mpState, setMpState] = useState<SharedMultiplayerSnapshot>(() =>
    sharedMultiplayer.getSnapshot()
  );
  const [roomDifficulty, setRoomDifficulty] = useState<JafaritoDifficulty>('medium');
  const isAndroidNative = isNativeAndroidNearbySupported();

  useEffect(() => {
    if (onlineUsername && !nameInput) setNameInput(onlineUsername);
  }, [onlineUsername, nameInput]);

  useEffect(() => {
    return sharedMultiplayer.subscribe(setMpState);
  }, []);

  useEffect(() => {
    const launch = mpState.lastMatchLaunch;
    if (!launch || launch.gameId !== 'jafarito') return;
    sharedMultiplayer.clearLaunch();
    onLaunchCoopMatch({
      roomCode: launch.launchRoomCode,
      difficulty: launch.difficulty,
      isHost: Boolean(authUser && launch.hostUid === authUser.uid),
      transport: 'nearby',
    });
  }, [authUser, mpState.lastMatchLaunch, onLaunchCoopMatch]);

  // Generate QR code data URL for SHAASHBOON ID
  useEffect(() => {
    const codeValue = playerId
      ? `SHAASHBOON_ADD:${playerId}`
      : onlineUsername
        ? `SHAASHBOON_ADD:${onlineUsername}`
        : '';
    if (!codeValue) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(codeValue, {
      width: 220,
      margin: 2,
      color: { dark: '#111827', light: '#f8fafc' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [playerId, onlineUsername]);

  // Local Friend Subscriptions
  useEffect(() => {
    if (!authUser) return;
    const u1 = subscribeFriendsList(authUser.uid, setFriends);
    const u2 = subscribeIncomingFriendRequests(authUser.uid, setIncomingReqs);
    const u3 = subscribeOutgoingFriendRequests(authUser.uid, setOutgoingReqs);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [authUser]);

  const stopCameraScan = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCameraScan();
  }, []);

  const handleDecodedQrText = async (rawValue: string) => {
    const clean = rawValue.replace(/^(SHAASHBOON_ADD|JAFARITO_ADD):/i, '').trim();
    setScanInput(clean);
    setSearchQuery(clean);
    stopCameraScan();
    await runLookupAndShow(clean);
  };

  const runLookupAndShow = async (q: string) => {
    setFriendFeedback(null);
    const res = await lookupPlayerByIdOrUsername(q);
    setSearchResult(
      res ? { uid: res.uid, username: res.displayName, playerId: res.playerId } : null
    );
    if (!res) {
      setFriendFeedback('لم يتم العثور على لاعب بهذا المعرّف (SHA-XXXXXX) أو الاسم في السجل المحلي.');
    }
  };

  const startLiveCameraScan = async () => {
    setFriendFeedback(null);
    const BD = (
      window as unknown as {
        BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) {
      setFriendFeedback(
        'الكاميرا المباشرة غير مدعومة في هذا المتصفح — يمكنك رفع صورة QR أو كتابة المعرّف.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);

      const detector = new BD({ formats: ['qr_code'] });
      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes[0]?.rawValue) {
            await handleDecodedQrText(codes[0].rawValue);
          }
        } catch {
          // Ignore single frame errors
        }
      }, 350);
    } catch {
      setFriendFeedback('تعذر فتح الكاميرا — تأكد من منح الإذن أو ارفع صورة QR.');
      stopCameraScan();
    }
  };

  const handleUploadQrImage = async (file: File | undefined) => {
    if (!file) return;
    setFriendFeedback(null);
    const BD = (
      window as unknown as {
        BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;
    if (!BD) {
      setFriendFeedback('قارئ صور QR التلقائي غير مدعوم هنا — انسخ المعرّف وألصقه في البحث.');
      return;
    }
    try {
      const bmp = await createImageBitmap(file);
      const detector = new BD({ formats: ['qr_code'] });
      const codes = await detector.detect(bmp);
      bmp.close();
      if (codes[0]?.rawValue) {
        await handleDecodedQrText(codes[0].rawValue);
      } else {
        setFriendFeedback('لم يتم العثور على رمز QR واضح داخل الصورة.');
      }
    } catch {
      setFriendFeedback('تعذر قراءة الصورة المختارة.');
    }
  };

  const handleSendFriendRequest = async (target: string) => {
    if (!authUser || !onlineUsername) return;
    setFriendFeedback(null);
    try {
      const res = await sendFriendRequest(
        authUser,
        onlineUsername,
        'mc_flame_hood',
        target,
        playerId ?? undefined
      );
      setFriendFeedback(`تم حفظ طلب الصداقة مع ${res.toUsername}!`);
      setSearchResult(null);
      setSearchQuery('');
    } catch (err) {
      setFriendFeedback(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    }
  };

  const activeNearbyRoom =
    mpState.currentRoom && mpState.currentRoom.gameId === 'jafarito'
      ? mpState.currentRoom
      : null;
  const isHost = Boolean(authUser && activeNearbyRoom && activeNearbyRoom.hostUid === authUser.uid);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
    >
      <div className="bg-zinc-950 border-2 border-red-800/80 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <Bluetooth className="w-5 h-5 text-emerald-400" />
              <span>اللعب القريب للسفاح جعفريتو — الهروب الجماعي</span>
            </h2>
            <p className="text-[11px] text-zinc-400 font-bold">
              العب مع أصدقائك عبر البلوتوث / الأجهزة القريبة (بدون إنترنت) أو شارك كود QR محلياً
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth & Immutable Player ID Card */}
        {!authUser ? (
          <div className="bg-zinc-900/85 border border-zinc-800 rounded-2xl p-5 text-center space-y-3">
            <p className="text-sm font-bold text-zinc-200">
              تفعيل جلسة SHAASHBOON ID التلقائية (SHA-XXXXXX) وكود QR واللعب القريب بدون تسجيل دخول
            </p>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onBootstrapSession?.()}
              className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-sm cursor-pointer disabled:opacity-50"
            >
              {authBusy ? 'جاري التفعيل...' : 'تفعيل SHAASHBOON ID الآن'}
            </button>
            {authError && <p className="text-xs font-bold text-rose-400">{authError}</p>}
          </div>
        ) : !onlineUsername ? (
          <div className="bg-zinc-900/85 border border-amber-600/60 rounded-2xl p-4 space-y-3">
            <div className="text-sm font-black text-amber-300">
              اختر اسمك الدائم لإنشاء معرّفك الخاص
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="اسم اللاعب (مثال: Sultan99)"
                maxLength={24}
                className="flex-1 bg-black border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white"
              />
              <button
                type="button"
                disabled={authBusy || nameInput.trim().length < 2}
                onClick={() => void onSaveUsername(nameInput)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm cursor-pointer disabled:opacity-50"
              >
                حفظ
              </button>
            </div>
            {authError && <p className="text-xs font-bold text-rose-400">{authError}</p>}
          </div>
        ) : (
          <>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs space-y-0.5">
                <div className="text-zinc-400 font-bold">
                  الحساب: <span className="text-white font-black">{onlineUsername}</span>
                </div>
                <div className="text-zinc-400 font-bold flex items-center gap-2">
                  <span>معرّفك الدائم:</span>
                  <span className="font-mono font-black text-red-400 bg-black px-2 py-0.5 rounded-lg border border-red-900">
                    {playerId || 'جاري التوليد...'}
                  </span>
                  {playerId && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(playerId);
                        setCopiedId(true);
                        window.setTimeout(() => setCopiedId(false), 1800);
                      }}
                      className="text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedId ? 'نُسخ' : 'نسخ'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex gap-1.5">
                {[
                  { id: 'coop', label: 'غرفة بلوتوث قريبة' },
                  { id: 'friends', label: `الأصدقاء (${friends.length})` },
                  { id: 'qr', label: 'كود QR' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as typeof tab)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                      tab === t.id
                        ? 'bg-red-600 border-red-400 text-white'
                        : 'bg-zinc-950 border-zinc-700 text-zinc-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {tab === 'coop' && (
              <div className="space-y-3">
                {!isAndroidNative && (
                  <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-3 text-xs font-bold text-amber-200">
                    البث القريب عبر البلوتوث متاح داخل تطبيق أندرويد المثبّت (APK) بدون إنترنت، بينما يمكنك دائماً اللعب الفردي مباشرة من القائمة.
                  </div>
                )}

                {!activeNearbyRoom ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
                      <div className="text-sm font-black text-emerald-300 flex items-center gap-1.5">
                        <Radio className="w-4 h-4" />
                        <span>إنشاء غرفة هروب قريبة</span>
                      </div>
                      <select
                        value={roomDifficulty}
                        onChange={(e) => setRoomDifficulty(e.target.value as JafaritoDifficulty)}
                        className="w-full bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                      >
                        <option value="easy">صعوبة: سهل</option>
                        <option value="medium">صعوبة: متوسط</option>
                        <option value="hard">صعوبة: صعب</option>
                        <option value="impossible">صعوبة: مستحيل</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          sharedMultiplayer.setNearbyGame('jafarito', 'coop', roomDifficulty);
                          void sharedMultiplayer.hostNearbyRoom('jafarito');
                        }}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                      >
                        بث غرفة بلوتوث قريبة
                      </button>
                    </div>

                    <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-black text-white">بحث عن أجهزة قريبة</div>
                        <button
                          type="button"
                          onClick={() => void sharedMultiplayer.discoverNearbyRooms()}
                          className="px-3 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs cursor-pointer"
                        >
                          بحث الآن
                        </button>
                      </div>
                      {mpState.nearbyDiscoveredRooms.length === 0 ? (
                        <div className="text-xs text-zinc-400 bg-black/70 border border-zinc-800 rounded-xl p-3 text-center">
                          اضغط «بحث الآن» لاكتشاف غرفة جعفريتو قريبة عبر البلوتوث.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {mpState.nearbyDiscoveredRooms.map((r) => (
                            <div
                              key={r.endpointId}
                              className="bg-black border border-emerald-500/40 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-black text-white">{r.hostName}</div>
                                <div className="text-[10px] text-emerald-300 font-mono">
                                  {r.roomCode}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void sharedMultiplayer.joinDiscoveredNearbyRoom(r)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-black cursor-pointer"
                              >
                                انضمام
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-zinc-900 border border-red-800/70 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs text-zinc-400">كود الغرفة القريبة: </span>
                        <span className="font-mono font-black text-amber-300 text-base">
                          {activeNearbyRoom.roomCode}
                        </span>
                      </div>
                      <span className="text-xs font-black text-emerald-300">
                        {activeNearbyRoom.participants.length}/4 ناجين · {mpState.difficulty}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {activeNearbyRoom.participants.map((m) => (
                        <div
                          key={m.uid}
                          className="flex items-center justify-between bg-black/70 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                        >
                          <span className="font-black text-white">
                            {m.displayName} {m.isHost ? '👑' : ''}
                          </span>
                          <span className="font-black text-emerald-400">
                            {m.connectionState === 'connected' ? 'متصل قريباً' : 'في الانتظار'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {isHost ? (
                        <button
                          type="button"
                          onClick={() => sharedMultiplayer.startMatch()}
                          className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-white" />
                          <span>بدء الهروب الجماعي الآن</span>
                        </button>
                      ) : (
                        <div className="flex-1 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-center text-xs font-bold text-amber-300">
                          بانتظار بدء المضيف...
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => sharedMultiplayer.leaveRoom()}
                        className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 font-black text-xs cursor-pointer"
                      >
                        مغادرة
                      </button>
                    </div>
                  </div>
                )}

                {(mpState.lastError || mpState.nearbyStatusMsg) && (
                  <p className="text-xs font-bold text-amber-300">
                    {mpState.lastError || mpState.nearbyStatusMsg}
                  </p>
                )}
              </div>
            )}

            {tab === 'friends' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث بالاسم أو المعرّف (مثال: SHA-A9X2K1)"
                    className="flex-1 bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void runLookupAndShow(searchQuery)}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث</span>
                  </button>
                </div>

                {searchResult && (
                  <div className="bg-zinc-900 border border-emerald-600/60 rounded-xl p-3 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-black text-white">{searchResult.username}</span>
                      {searchResult.playerId && (
                        <span className="mr-2 font-mono text-red-300">{searchResult.playerId}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSendFriendRequest(
                          searchResult.playerId || searchResult.username
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>إضافة</span>
                    </button>
                  </div>
                )}

                {friendFeedback && (
                  <div className="text-xs font-bold text-amber-300 bg-amber-950/50 border border-amber-700/60 rounded-xl px-3 py-2">
                    {friendFeedback}
                  </div>
                )}

                {incomingReqs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-black text-amber-300">طلبات صداقة واردة:</div>
                    {incomingReqs.map((r) => (
                      <div
                        key={r.id}
                        className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-black text-white">{r.fromUsername}</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void respondFriendRequest(
                                r,
                                true,
                                onlineUsername,
                                'mc_flame_hood',
                                playerId ?? undefined
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black cursor-pointer"
                          >
                            قبول
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void respondFriendRequest(
                                r,
                                false,
                                onlineUsername,
                                'mc_flame_hood',
                                playerId ?? undefined
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 font-black cursor-pointer"
                          >
                            رفض
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {outgoingReqs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-black text-zinc-400">طلبات مرسلة:</div>
                    {outgoingReqs.map((r) => (
                      <div
                        key={r.id}
                        className="bg-zinc-900/70 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="text-zinc-200">{r.toUsername}</span>
                        <button
                          type="button"
                          onClick={() => void cancelOutgoingFriendRequest(r.id)}
                          className="text-rose-400 font-black cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-xs font-black text-zinc-300">
                    أصدقاؤك المحليون ({friends.length}):
                  </div>
                  {friends.length === 0 ? (
                    <div className="text-xs text-zinc-500">لا يوجد أصدقاء مضافون بعد.</div>
                  ) : (
                    friends.map((f) => (
                      <div
                        key={f.uid}
                        className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-black text-white flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{f.username}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setTab('coop')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Users className="w-3 h-3" />
                          <span>غرفة قريبة</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'qr' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-center space-y-2.5">
                  <div className="text-xs font-black text-white flex items-center justify-center gap-1.5">
                    <QrCode className="w-4 h-4 text-red-400" />
                    <span>رمز QR لإضافتك مباشرة</span>
                  </div>
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Player QR Code"
                      className="w-44 h-44 mx-auto rounded-2xl border-2 border-red-700/70 bg-white p-1"
                    />
                  ) : (
                    <div className="w-44 h-44 mx-auto rounded-2xl bg-black flex items-center justify-center text-xs text-zinc-500">
                      جاري إنشاء QR...
                    </div>
                  )}
                  <div className="font-mono text-xs font-black text-red-300">
                    {playerId || onlineUsername}
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-black text-white">مسح كود QR لإضافة صديق</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={cameraActive ? stopCameraScan : () => void startLiveCameraScan()}
                      className="flex-1 py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{cameraActive ? 'إيقاف الكاميرا' : 'مسح بالكاميرا'}</span>
                    </button>

                    <label className="flex-1 py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>رفع صورة QR</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadQrImage(e.target.files?.[0])}
                      />
                    </label>
                  </div>

                  {cameraActive && (
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      className="w-full h-36 rounded-xl bg-black object-cover border border-red-600"
                    />
                  )}

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder="أو ألصق كود / معرّف SHA-XXXXXX"
                      className="flex-1 bg-black border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDecodedQrText(scanInput)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black text-xs cursor-pointer"
                    >
                      بحث
                    </button>
                  </div>

                  {searchResult && (
                    <div className="bg-black border border-emerald-600/70 rounded-xl p-2.5 flex items-center justify-between text-xs">
                      <span className="font-black text-white">{searchResult.username}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleSendFriendRequest(
                            searchResult.playerId || searchResult.username
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black cursor-pointer"
                      >
                        إضافة
                      </button>
                    </div>
                  )}

                  {friendFeedback && (
                    <div className="text-[11px] font-bold text-amber-300">{friendFeedback}</div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
