import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bluetooth,
  BluetoothSearching,
  Camera,
  Check,
  Copy,
  Globe,
  ImagePlus,
  LogOut,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  UserCheck,
  UserPlus,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  cancelOutgoingFriendRequest,
  FriendWithAvatar,
  GuestPlayerIdentity,
  lookupPlayerByIdOrUsername,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendsList,
  subscribeIncomingFriendRequests,
  subscribeOutgoingFriendRequests,
} from '../../game/firebase/firebaseClient';
import { BluetoothDiscoveredRoom } from '../../game/network/nearbyPlugin';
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
  UnifiedRoomSession,
  UnifiedRoomSnapshot,
} from '../../game/network/UnifiedMultiplayerTransport';
import { FpsFriendRequest, JafaritoDifficulty } from '../../game/types';
import { UnifiedAuthCard } from '../UnifiedAuthCard';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

export interface JafaritoRoomMeta {
  difficulty: JafaritoDifficulty;
  status: 'lobby' | 'playing' | 'victory' | 'gameover';
  launchedAtMs?: number;
}

export interface JafaritoCoopLaunchOpts {
  roomCode: string;
  difficulty: JafaritoDifficulty;
  isHost: boolean;
  transportMode: 'online' | 'bluetooth';
  bluetoothRole?: 'host' | 'join';
  bluetoothEndpointId?: string;
}

interface JafaritoOnlineHubModalProps {
  authUser: User | null;
  guestIdentity: GuestPlayerIdentity | null;
  onlineUsername: string | null;
  playerId: string | null;
  authBusy: boolean;
  authError: string | null;
  initialTab?: 'coop' | 'bluetooth' | 'friends' | 'qr';
  onLoginWithGoogle?: () => Promise<void>;
  onGuestLogin?: (guestName: string) => Promise<void>;
  onLoginWithUsername: (username: string, password: string) => Promise<void>;
  onRegisterWithUsername: (username: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onLaunchCoopMatch: (opts: JafaritoCoopLaunchOpts) => void;
  onClose: () => void;
}

export const JafaritoOnlineHubModal: React.FC<JafaritoOnlineHubModalProps> = ({
  authUser,
  guestIdentity,
  onlineUsername,
  playerId,
  authBusy,
  authError,
  initialTab = 'coop',
  onLoginWithGoogle,
  onGuestLogin,
  onLoginWithUsername,
  onRegisterWithUsername,
  onSignOut,
  onSaveUsername,
  onLaunchCoopMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<'coop' | 'bluetooth' | 'friends' | 'qr'>(initialTab);
  const [nameInput, setNameInput] = useState(onlineUsername ?? '');
  const [copiedId, setCopiedId] = useState(false);

  const effectiveUid = authUser?.uid || guestIdentity?.uid || '';
  const effectiveUsername = onlineUsername || guestIdentity?.username || '';
  const isSignedInAny = Boolean(effectiveUid && effectiveUsername);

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
  const [incomingInvites, setIncomingInvites] = useState<UnifiedInvite[]>([]);

  // QR Code & Scanner state
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scanInput, setScanInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  // Unified Firebase Serverless Co-op Room state
  const sessionRef = useRef<UnifiedRoomSession<JafaritoRoomMeta> | null>(null);
  const launchedOnceRef = useRef(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [roomDifficulty, setRoomDifficulty] = useState<JafaritoDifficulty>('medium');
  const [roomSnap, setRoomSnap] = useState<UnifiedRoomSnapshot<JafaritoRoomMeta> | null>(null);
  const [openRooms, setOpenRooms] = useState<UnifiedRoomSnapshot<JafaritoRoomMeta>[]>([]);
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Native Android Bluetooth Nearby Connections state
  const [caps] = useState(() => getTransportCapabilities());
  const [btRoomCode, setBtRoomCode] = useState(
    `JAF${Math.floor(100 + Math.random() * 899)}`
  );
  const [btScanning, setBtScanning] = useState(false);
  const [btRooms, setBtRooms] = useState<BluetoothDiscoveredRoom[]>([]);
  const stopScanRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (effectiveUsername && !nameInput) setNameInput(effectiveUsername);
  }, [effectiveUsername, nameInput]);

  useEffect(() => {
    const codeValue = playerId
      ? `JAFARITO_ADD:${playerId}`
      : effectiveUsername
      ? `JAFARITO_ADD:${effectiveUsername}`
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
  }, [playerId, effectiveUsername]);

  // Firestore Friend & Invite Subscriptions (active when Firebase Auth is active)
  useEffect(() => {
    if (!authUser) return;
    const u1 = subscribeFriendsList(authUser.uid, setFriends);
    const u2 = subscribeIncomingFriendRequests(authUser.uid, setIncomingReqs);
    const u3 = subscribeOutgoingFriendRequests(authUser.uid, setOutgoingReqs);
    const u4 = subscribeUnifiedRoomInvites(authUser.uid, 'jafarito_3d', setIncomingInvites);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [authUser]);

  const stopBtScanIfActive = async () => {
    if (stopScanRef.current) {
      await stopScanRef.current().catch(() => {});
      stopScanRef.current = null;
    }
    setBtScanning(false);
  };

  const leaveLobbySession = async (keepIfLaunching = false) => {
    if (sessionRef.current && !keepIfLaunching) {
      await sessionRef.current.leave().catch(() => {});
      sessionRef.current = null;
    }
    setRoomSnap(null);
  };

  useEffect(() => {
    return () => {
      stopCameraScan();
      void stopBtScanIfActive();
      if (!launchedOnceRef.current && sessionRef.current) {
        void sessionRef.current.leave();
        sessionRef.current = null;
      }
    };
  }, []);

  const refreshOpenRooms = async () => {
    try {
      const list = await listUnifiedOpenRooms<JafaritoRoomMeta>('jafarito_3d');
      setOpenRooms(list);
    } catch {
      setOpenRooms([]);
    }
  };

  useEffect(() => {
    if (tab === 'coop' && authUser && !roomSnap) {
      void refreshOpenRooms();
      const timer = window.setInterval(() => {
        void refreshOpenRooms();
      }, 4500);
      return () => window.clearInterval(timer);
    } else if (tab !== 'bluetooth') {
      void stopBtScanIfActive();
    }
  }, [tab, authUser, roomSnap]);

  const connectFirebaseRoom = async (code: string, diff: JafaritoDifficulty) => {
    if (!authUser || !effectiveUsername) {
      setRoomError('للعب أونلاين عبر Firebase، سجّل دخولك بجوجل أو باسم المستخدم أولاً.');
      return null;
    }
    setRoomBusy(true);
    setRoomError(null);
    launchedOnceRef.current = false;
    await leaveLobbySession(false);

    try {
      const normalizedCode = normalizeRoomCode(code, 'JAF');
      const sess = await UnifiedRoomSession.connect<JafaritoRoomMeta>({
        mode: 'online',
        game: 'jafarito_3d',
        roomCode: normalizedCode,
        maxPlayers: 4,
        player: {
          uid: authUser.uid,
          username: effectiveUsername,
          characterId: 'survivor',
          hp: 100,
          maxHp: 100,
          x: 0,
          y: 0,
          z: 35.5,
          yaw: 0,
          ready: false,
          alive: true,
          extra: { escaped: false, flashlightOn: true, hiding: false },
        },
        initialMeta: { difficulty: diff, status: 'lobby' },
      });
      sessionRef.current = sess;

      sess.onRoomState((snap) => {
        setRoomSnap(snap);
        if (snap.meta?.status === 'playing' && !launchedOnceRef.current) {
          launchedOnceRef.current = true;
          const amHost = snap.hostUid === sess.myUid;
          sess.detachWithoutLeaving();
          sessionRef.current = null;
          onLaunchCoopMatch({
            roomCode: snap.roomCode,
            difficulty: snap.meta.difficulty || diff,
            isHost: amHost,
            transportMode: 'online',
          });
        }
      });
      return sess;
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'تعذر الاتصال بغرفة Firebase.');
      return null;
    } finally {
      setRoomBusy(false);
    }
  };

  const handleQuickMatch = async () => {
    if (!authUser) {
      setRoomError('المطابقة عبر Firebase تتطلب تسجيل الدخول بحساب جوجل أو اسم المستخدم.');
      return;
    }
    setRoomBusy(true);
    setRoomError(null);
    try {
      const m = await autoMatchmakeUnifiedRoom<JafaritoRoomMeta>('jafarito_3d', 'JAF');
      await connectFirebaseRoom(m.roomCode, roomDifficulty);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'تعذر المطابقة التلقائية.');
      setRoomBusy(false);
    }
  };

  const handleStartBluetoothHost = async () => {
    setRoomError(null);
    await stopBtScanIfActive();
    if (!caps.bluetoothSupported) {
      setRoomError(
        'البلوتوث المباشر (Nearby Connections) يعمل داخل تطبيق Android APK بدون إنترنت.'
      );
      return;
    }
    const clean = btRoomCode.trim().toUpperCase() || `JAF${Math.floor(100 + Math.random() * 899)}`;
    onLaunchCoopMatch({
      roomCode: clean,
      difficulty: roomDifficulty,
      isHost: true,
      transportMode: 'bluetooth',
      bluetoothRole: 'host',
    });
  };

  const handleToggleBtScan = async () => {
    setRoomError(null);
    if (btScanning) {
      await stopBtScanIfActive();
      return;
    }
    if (!caps.bluetoothSupported) {
      setRoomError(
        'البحث عبر البلوتوث (Nearby Connections) يعمل داخل تطبيق Android APK فقط على جهازي أندرويد.'
      );
      return;
    }
    try {
      setBtRooms([]);
      setBtScanning(true);
      const stopFn = await startBluetoothRoomScanner(
        'jafarito_3d',
        effectiveUsername || 'ضيف_شجاع',
        setBtRooms
      );
      stopScanRef.current = stopFn;
    } catch (err) {
      setBtScanning(false);
      setRoomError(err instanceof Error ? err.message : 'تعذر بدء البحث عبر البلوتوث.');
    }
  };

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

  const handleDecodedQrText = async (rawValue: string) => {
    const clean = rawValue.replace(/^JAFARITO_ADD:/i, '').trim();
    setScanInput(clean);
    setSearchQuery(clean);
    stopCameraScan();
    await runLookupAndShow(clean);
  };

  const runLookupAndShow = async (q: string) => {
    setFriendFeedback(null);
    setSearchResult(null);
    const clean = q.trim();
    if (clean.length < 2) {
      setFriendFeedback('أدخل اسم المستخدم أو معرّف JAF-XXXXXX للبحث (حرفان على الأقل).');
      return;
    }
    try {
      const res = await lookupPlayerByIdOrUsername(clean);
      setSearchResult(res);
      if (!res) {
        setFriendFeedback('لم يتم العثور على لاعب بهذا الاسم أو المعرّف (JAF-XXXXXX).');
      }
    } catch {
      setFriendFeedback('تعذر إتمام البحث حالياً، تأكد من الاتصال وحاول مجدداً.');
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
          // ignore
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
    if (!authUser || !effectiveUsername) return;
    setFriendFeedback(null);
    try {
      const res = await sendFriendRequest(authUser, effectiveUsername, 'mc_flame_hood', target);
      setFriendFeedback(`تم إرسال طلب صداقة إلى ${res.toUsername}!`);
      setSearchResult(null);
      setSearchQuery('');
    } catch (err) {
      setFriendFeedback(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    }
  };

  const membersList = Object.values(roomSnap?.players || {});
  const isHost = Boolean(authUser && roomSnap && roomSnap.hostUid === authUser.uid);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
    >
      <div className="bg-zinc-950 border-2 border-red-800/80 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-red-500" />
              <span>السفاح جعفريتو — اللعب الجماعي (أونلاين وبلوتوث)</span>
            </h2>
            <p className="text-[11px] text-zinc-400 font-bold">
              العب تعاونياً أونلاين عبر Firebase Spark أو بدون إنترنت عبر Android Bluetooth Nearby Connections
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopBtScanIfActive();
              void leaveLobbySession(false);
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Incoming Firebase Invites Banner */}
        {authUser && incomingInvites.length > 0 && (
          <div className="bg-emerald-950/90 border-2 border-emerald-400 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Bell className="w-4 h-4 text-emerald-300 shrink-0" />
              <div>
                <div className="font-black text-white">
                  دعوة هروب جماعي من @{incomingInvites[0].fromUsername}
                </div>
                <div className="text-emerald-200 font-bold">
                  غرفة:{' '}
                  <span className="font-mono text-amber-300">{incomingInvites[0].roomCode}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const inv = incomingInvites[0];
                  void dismissUnifiedRoomInvite(authUser.uid, inv.id);
                  setTab('coop');
                  void connectFirebaseRoom(
                    inv.roomCode,
                    (inv.meta?.difficulty as JafaritoDifficulty) || 'medium'
                  );
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-black text-xs cursor-pointer"
              >
                قبول ودخول
              </button>
              <button
                type="button"
                onClick={() => void dismissUnifiedRoomInvite(authUser.uid, incomingInvites[0].id)}
                className="px-2.5 py-1.5 rounded-xl bg-zinc-800 text-zinc-300 font-bold text-xs cursor-pointer"
              >
                رفض
              </button>
            </div>
          </div>
        )}

        {/* Auth Card if not signed in at all (supports Google, Username/Password, and Guest APK Login) */}
        {!isSignedInAny ? (
          <UnifiedAuthCard
            authBusy={authBusy}
            authError={authError}
            onGoogleLogin={onLoginWithGoogle}
            onGuestLogin={onGuestLogin}
            onLogin={onLoginWithUsername}
            onRegister={onRegisterWithUsername}
            accentColor="red"
            title="تسجيل الدخول — السفاح جعفريتو"
            subtitle="سجّل دخولك بجوجل أو باسم المستخدم للأونلاين، أو ادخل كضيف باسم مستخدم للبلوتوث في APK."
          />
        ) : authUser && !onlineUsername ? (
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
            {/* Player Identity Strip + Tabs */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs space-y-0.5">
                <div className="text-zinc-400 font-bold flex items-center gap-1.5">
                  <span>الحساب:</span>
                  <span className="text-white font-black">{effectiveUsername}</span>
                  {guestIdentity && !authUser && (
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded">
                      ضيف
                    </span>
                  )}
                </div>
                <div className="text-zinc-400 font-bold flex items-center gap-2">
                  <span>معرّفك الدائم:</span>
                  <span className="font-mono font-black text-red-400 bg-black px-2 py-0.5 rounded-lg border border-red-900">
                    {playerId || (authUser ? 'جاري التوليد...' : 'حساب ضيف للبلوتوث')}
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

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'coop', label: 'أونلاين Firebase', icon: Globe },
                  { id: 'bluetooth', label: 'بلوتوث P2P', icon: Bluetooth },
                  { id: 'friends', label: `الأصدقاء (${friends.length})`, icon: Users },
                  { id: 'qr', label: 'QR', icon: QrCode },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id as typeof tab)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black border inline-flex items-center gap-1 cursor-pointer ${
                        tab === t.id
                          ? t.id === 'bluetooth'
                            ? 'bg-indigo-600 border-indigo-400 text-white'
                            : 'bg-red-600 border-red-400 text-white'
                          : 'bg-zinc-950 border-zinc-700 text-zinc-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="p-1.5 rounded-xl bg-zinc-800 hover:bg-rose-700 text-zinc-300 hover:text-white cursor-pointer"
                  title="تسجيل الخروج"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* ONLINE FIREBASE TAB */}
            {tab === 'coop' && (
              <div className="space-y-3">
                {!authUser ? (
                  <UnifiedAuthCard
                    authBusy={authBusy}
                    authError={authError}
                    onGoogleLogin={onLoginWithGoogle}
                    onGuestLogin={!isSignedInAny ? onGuestLogin : undefined}
                    onLogin={onLoginWithUsername}
                    onRegister={onRegisterWithUsername}
                    accentColor="red"
                    compact
                    title="سجّل بحساب جوجل أو اسم المستخدم أو كضيف للأونلاين"
                    subtitle="يمكنك اللعب كضيف أو بحساب جوجل في الغرف الأونلاين، والبلوتوث يعمل بدون إنترنت."
                  />
                ) : !roomSnap ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
                        <div className="text-sm font-black text-white">
                          إنشاء غرفة هروب (Firebase)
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
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={roomBusy}
                            onClick={() =>
                              void connectFirebaseRoom(
                                `JAF${Math.floor(1000 + Math.random() * 8999)}`,
                                roomDifficulty
                              )
                            }
                            className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs cursor-pointer disabled:opacity-60"
                          >
                            إنشاء غرفة
                          </button>
                          <button
                            type="button"
                            disabled={roomBusy}
                            onClick={() => void handleQuickMatch()}
                            className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>مطابقة سريعة</span>
                          </button>
                        </div>
                      </div>

                      <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
                        <div className="text-sm font-black text-white">انضمام بكود الغرفة</div>
                        <input
                          dir="ltr"
                          type="text"
                          value={roomCodeInput}
                          onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !roomBusy && roomCodeInput.trim()) {
                              void connectFirebaseRoom(
                                normalizeRoomCode(roomCodeInput, 'JAF'),
                                roomDifficulty
                              );
                            }
                          }}
                          placeholder="مثال: JAF4821"
                          className="w-full bg-black border border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono text-white text-center"
                        />
                        <button
                          type="button"
                          disabled={roomBusy || !roomCodeInput.trim()}
                          onClick={() =>
                            void connectFirebaseRoom(
                              normalizeRoomCode(roomCodeInput, 'JAF'),
                              roomDifficulty
                            )
                          }
                          className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                        >
                          {roomBusy ? 'جاري الدخول...' : 'انضمام الآن'}
                        </button>
                      </div>
                    </div>

                    {/* Open Rooms List */}
                    <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-black text-red-300">
                          غرف جعفريتو المفتوحة على Firebase ({openRooms.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => void refreshOpenRooms()}
                          className="text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>تحديث</span>
                        </button>
                      </div>
                      {openRooms.length === 0 ? (
                        <p className="text-[11px] text-zinc-500">
                          لا توجد غرف مفتوحة حالياً — اضغط «مطابقة سريعة» أو أنشئ غرفة جديدة.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {openRooms.map((rm) => {
                            const cnt = Object.keys(rm.players || {}).length;
                            const full = cnt >= rm.maxPlayers;
                            return (
                              <div
                                key={rm.roomCode}
                                className="bg-black border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                              >
                                <div>
                                  <div className="font-mono font-black text-amber-300">
                                    {rm.roomCode}
                                  </div>
                                  <div className="text-[10px] text-zinc-400">
                                    {cnt}/{rm.maxPlayers} · {rm.meta?.difficulty || 'medium'}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={full}
                                  onClick={() =>
                                    void connectFirebaseRoom(
                                      rm.roomCode,
                                      rm.meta?.difficulty || 'medium'
                                    )
                                  }
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 text-white font-black cursor-pointer"
                                >
                                  {full ? 'ممتلئة' : 'انضم'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="bg-zinc-900 border border-red-800/70 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs text-zinc-400">كود الغرفة: </span>
                        <span className="font-mono font-black text-amber-300 text-base">
                          {roomSnap.roomCode}
                        </span>
                      </div>
                      <span className="text-xs font-black text-red-300">
                        {membersList.length}/{roomSnap.maxPlayers} ناجين ·{' '}
                        {roomSnap.meta?.difficulty || 'medium'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {membersList.map((m) => (
                        <div
                          key={m.uid}
                          className="flex items-center justify-between bg-black/70 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                        >
                          <span className="font-black text-white">
                            {m.username} {m.uid === roomSnap.hostUid ? '👑' : ''}
                          </span>
                          <span
                            className={`font-black ${
                              m.ready || m.uid === roomSnap.hostUid
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {m.uid === roomSnap.hostUid
                              ? 'المضيف'
                              : m.ready
                              ? 'جاهز ✓'
                              : 'في الانتظار'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {isHost ? (
                        <button
                          type="button"
                          onClick={() => {
                            const s = sessionRef.current;
                            if (!s) return;
                            void s.updateRoomMeta(
                              {
                                difficulty: roomSnap.meta?.difficulty || roomDifficulty,
                                status: 'playing',
                                launchedAtMs: Date.now(),
                              },
                              'playing'
                            );
                          }}
                          className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-white" />
                          <span>بدء الهروب الجماعي الآن</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const me = roomSnap.players[authUser.uid];
                            sessionRef.current?.updateMyPlayerState({ ready: !me?.ready });
                          }}
                          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                        >
                          تبديل حالة الاستعداد
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void leaveLobbySession(false)}
                        className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 font-black text-xs cursor-pointer"
                      >
                        مغادرة
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* BLUETOOTH P2P TAB */}
            {tab === 'bluetooth' && (
              <div className="bg-zinc-900/90 border border-indigo-500/40 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-indigo-300 flex items-center gap-1.5">
                    <Bluetooth className="w-4 h-4" />
                    <span>بلوتوث مباشر بدون إنترنت (Android Nearby Connections)</span>
                  </span>
                  <span className="text-emerald-300 font-bold">اللاعب: {effectiveUsername}</span>
                </div>

                {!caps.bluetoothSupported && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
                    <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                    <span>
                      أنت داخل المتصفح الآن. البلوتوث الحقيقي يعمل في تطبيق{' '}
                      <strong>Android APK</strong> عبر Nearby Connections P2P بين جهازين قريبين بدون إنترنت.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-black/60 border border-zinc-800 rounded-xl p-3 space-y-2">
                    <div className="text-xs font-black text-white">1. إنشاء غرفة بلوتوث (المضيف)</div>
                    <select
                      value={roomDifficulty}
                      onChange={(e) => setRoomDifficulty(e.target.value as JafaritoDifficulty)}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white"
                    >
                      <option value="easy">صعوبة: سهل</option>
                      <option value="medium">صعوبة: متوسط</option>
                      <option value="hard">صعوبة: صعب</option>
                      <option value="impossible">صعوبة: مستحيل</option>
                    </select>
                    <div className="flex gap-2">
                      <input
                        dir="ltr"
                        type="text"
                        maxLength={10}
                        value={btRoomCode}
                        onChange={(e) => setBtRoomCode(e.target.value.toUpperCase())}
                        className="w-24 bg-zinc-950 border border-zinc-700 rounded-xl px-2 py-1.5 text-center font-mono text-xs text-indigo-300"
                      />
                      <button
                        type="button"
                        onClick={() => void handleStartBluetoothHost()}
                        className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>إنشاء وبث</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-black/60 border border-zinc-800 rounded-xl p-3 space-y-2">
                    <div className="text-xs font-black text-white">2. الانضمام لغرفة قريبة (الضيف)</div>
                    <button
                      type="button"
                      onClick={() => void handleToggleBtScan()}
                      className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                        btScanning
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                      }`}
                    >
                      <BluetoothSearching
                        className={`w-4 h-4 ${btScanning ? 'animate-pulse' : ''}`}
                      />
                      <span>{btScanning ? 'إيقاف المسح' : 'البحث عن مضيف قريب'}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-black/70 border border-zinc-800 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-black text-indigo-200">
                    الغرف المكتشفة ({btRooms.length})
                  </div>
                  {btRooms.length === 0 ? (
                    <p className="text-[11px] text-zinc-400">
                      {btScanning
                        ? 'جاري المسح عبر Nearby Connections... تأكد أن المضيف فتح الغرفة وفعّل البلوتوث.'
                        : 'اضغط «البحث عن مضيف قريب» لاكتشاف اللاعب الآخر.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {btRooms.map((r) => (
                        <div
                          key={r.endpointId}
                          className="bg-zinc-900 border border-indigo-500/50 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <span className="font-black text-white">
                            غرفة {r.roomCode} — {r.hostName}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              void stopBtScanIfActive().then(() =>
                                onLaunchCoopMatch({
                                  roomCode: r.roomCode,
                                  difficulty: roomDifficulty,
                                  isHost: false,
                                  transportMode: 'bluetooth',
                                  bluetoothRole: 'join',
                                  bluetoothEndpointId: r.endpointId,
                                })
                              );
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-500 text-zinc-950 font-black cursor-pointer"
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

            {/* FRIENDS TAB */}
            {tab === 'friends' && (
              <div className="space-y-3">
                {!authUser ? (
                  <p className="text-xs font-bold text-amber-300 bg-amber-950/40 border border-amber-700/50 rounded-xl p-3">
                    نظام الأصدقاء السحابي يتطلب تسجيل الدخول بحساب جوجل أو اسم المستخدم وكلمة المرور.
                  </p>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="ابحث بالاسم أو المعرّف (مثال: JAF-A9X2K1)"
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
                            <span className="mr-2 font-mono text-red-300">
                              {searchResult.playerId}
                            </span>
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
                          <span>إرسال طلب</span>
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
                                    effectiveUsername,
                                    'mc_flame_hood'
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
                                    effectiveUsername,
                                    'mc_flame_hood'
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
                        أصدقاؤك ({friends.length}):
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
                              onClick={async () => {
                                let code = roomSnap?.roomCode;
                                if (!code) {
                                  code = `JAF${Math.floor(1000 + Math.random() * 8999)}`;
                                  await connectFirebaseRoom(code, roomDifficulty);
                                }
                                await sendUnifiedRoomInvite({
                                  toUid: f.uid,
                                  fromUid: authUser.uid,
                                  fromUsername: effectiveUsername,
                                  game: 'jafarito_3d',
                                  roomCode: code,
                                  meta: { difficulty: roomDifficulty },
                                });
                                setFriendFeedback(`تمت دعوة ${f.username} إلى غرفة ${code}!`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>{roomSnap ? 'دعوة للغرفة' : 'إنشاء غرفة ودعوة'}</span>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* QR TAB */}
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
                    {playerId || effectiveUsername}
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
                      placeholder="أو ألصق كود / معرّف JAF-XXXXXX"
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

            {roomError && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3.5 py-2 text-xs font-bold text-rose-200">
                {roomError}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
