import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  Copy,
  Crown,
  Globe,
  LogOut,
  MapPin,
  Play,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Wifi,
  X,
} from 'lucide-react';
import { getCharacterById } from '../../game/characters/characterRegistry';
import { FriendWithAvatar } from '../../game/platform/guestClient';
import { isNativeAndroidNearbySupported } from '../../game/multiplayer/nearbyBridge';
import {
  getCustomBackendOrigin,
  getNativeBackendOrigin,
} from '../../game/network/serverUrl';
import {
  SharedMultiplayerSnapshot,
  sharedMultiplayer,
} from '../../game/multiplayer/sharedMultiplayer';
import { EcosystemGameId, JafaritoDifficulty } from '../../game/types';
import { CharacterAvatar } from '../CharacterAvatar';

interface MultiplayerHubViewProps {
  myUid: string;
  initialTab?: 'online' | 'nearby';
  initialGameId?: EcosystemGameId;
  mpState: SharedMultiplayerSnapshot;
  friends: FriendWithAvatar[];
  onClose: () => void;
}

const GAME_OPTIONS: Array<{ id: EcosystemGameId; label: string }> = [
  { id: 'shaashboon', label: 'SHAASHBOON' },
  { id: 'harb', label: 'HARB SHAASHBOON' },
  { id: 'chains', label: 'سلاسل شعشبون – SHAASHBOON CHAINS' },
  { id: 'jafarito', label: 'JAAFARITO' },
];

export const MultiplayerHubView: React.FC<MultiplayerHubViewProps> = ({
  myUid,
  initialTab = 'online',
  initialGameId = 'shaashboon',
  mpState,
  friends,
  onClose,
}) => {
  const [tab, setTab] = useState<'online' | 'nearby'>(initialTab);
  const [selectedGame, setSelectedGame] = useState<EcosystemGameId>(initialGameId);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [subMode, setSubMode] = useState<string>(mpState.subMode || 'coop_boss');
  const [jafDifficulty, setJafDifficulty] = useState<JafaritoDifficulty>(
    mpState.difficulty || 'medium'
  );
  const [copiedCode, setCopiedCode] = useState(false);

  const isAndroidNative = isNativeAndroidNearbySupported();
  const activeBackendOrigin = getNativeBackendOrigin() ?? '';
  const [serverUrlInput, setServerUrlInput] = useState<string>(
    () => getCustomBackendOrigin() || activeBackendOrigin || ''
  );
  const [showServerUrlConfig, setShowServerUrlConfig] = useState(
    () => isAndroidNative && !activeBackendOrigin
  );
  const activeRoom = mpState.currentRoom;
  const isHost = activeRoom ? activeRoom.hostUid === myUid : false;

  const missingPerms = mpState.nearbyCapabilities.missingPermissions ?? [];
  const needsLocationToggle = mpState.nearbyCapabilities.locationEnabled === false;
  const needsBluetoothToggle = mpState.nearbyCapabilities.bluetoothEnabled === false;
  const permLabelAr: Record<string, string> = {
    BLUETOOTH_SCAN: 'بحث البلوتوث',
    BLUETOOTH_ADVERTISE: 'بث البلوتوث',
    BLUETOOTH_CONNECT: 'اتصال البلوتوث',
    NEARBY_WIFI_DEVICES: 'أجهزة Wi-Fi القريبة',
    ACCESS_COARSE_LOCATION: 'الموقع التقريبي',
    ACCESS_FINE_LOCATION: 'الموقع الدقيق',
  };

  const handleSelectGame = (g: EcosystemGameId) => {
    setSelectedGame(g);
    if (activeRoom && isHost) {
      if (activeRoom.transport === 'online') {
        sharedMultiplayer.setOnlineRoomGame(g, subMode, jafDifficulty);
      } else {
        sharedMultiplayer.setNearbyGame(g, subMode, jafDifficulty);
      }
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-sky-400/60 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-sky-300">اللعب الجماعي — MULTIPLAYER</h2>
            <p className="text-xs text-slate-400">
              اختر اللعب عبر الإنترنت مع الأصدقاء أو اللعب المحلي بدون إنترنت عبر البلوتوث والأجهزة القريبة
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 game-scroll">
          {/* Online vs Nearby Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
            <button
              onClick={() => setTab('online')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer ${
                tab === 'online' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>ONLINE PLAY (عبر الإنترنت)</span>
            </button>
            <button
              onClick={() => setTab('nearby')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer ${
                tab === 'nearby' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              <Bluetooth className="w-4 h-4" />
              <span>NEARBY PLAY (بلوتوث بدون إنترنت)</span>
            </button>
          </div>

          {mpState.lastError && (
            <div className="bg-rose-950/75 border border-rose-500/60 text-rose-200 rounded-2xl p-3 text-xs font-bold flex items-center justify-between gap-2">
              <span>{mpState.lastError}</span>
              <button
                onClick={() => sharedMultiplayer.clearError()}
                className="text-rose-300 underline text-[11px] cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Active Room Panel (shared for Online or Nearby) */}
          {activeRoom && (
            <div className="bg-slate-950/90 border-2 border-amber-400/60 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-400">
                    {activeRoom.transport === 'online' ? 'غرفة أونلاين نشطة' : 'غرفة قريبة (بلوتوث / Wi-Fi Direct)'}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-xl font-black text-amber-300 tracking-widest">
                      {activeRoom.roomCode}
                    </span>
                    <button
                      onClick={() => void handleCopyCode(activeRoom.roomCode)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedCode ? 'نُسخ' : 'نسخ الرمز'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isHost && (
                    <button
                      onClick={() => sharedMultiplayer.startMatch()}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-lime-400 to-amber-400 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-slate-950" />
                      <span>ابدأ اللعب للجميع</span>
                    </button>
                  )}
                  <button
                    onClick={() => sharedMultiplayer.leaveRoom()}
                    className="px-3.5 py-2.5 rounded-xl bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>مغادرة</span>
                  </button>
                </div>
              </div>

              {/* Game Selector inside Room */}
              <div className="space-y-2">
                <div className="text-xs font-black text-slate-300">
                  اللعبة المختارة داخل الغرفة {isHost ? '(تتحكم بها بصفتك المضيف)' : '(يختارها المضيف)'}:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {GAME_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      disabled={!isHost}
                      onClick={() => handleSelectGame(g.id)}
                      className={`p-2 rounded-xl text-[11px] font-black border text-center cursor-pointer disabled:opacity-75 ${
                        activeRoom.gameId === g.id
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Game-specific mode options */}
              {isHost && activeRoom.gameId === 'shaashboon' && (
                <div className="flex flex-wrap gap-2">
                  {(['coop_boss', '1v1', '2v2'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        setSubMode(m);
                        if (activeRoom.transport === 'online') {
                          sharedMultiplayer.setOnlineRoomGame('shaashboon', m, jafDifficulty);
                        } else {
                          sharedMultiplayer.setNearbyGame('shaashboon', m, jafDifficulty);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        subMode === m
                          ? 'bg-sky-500 text-slate-950 border-sky-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {m === 'coop_boss' ? 'تعاون ضد الزعيم' : m === '1v1' ? 'تحدي 1v1' : 'فرق 2v2'}
                    </button>
                  ))}
                </div>
              )}

              {isHost && activeRoom.gameId === 'jafarito' && (
                <div className="flex flex-wrap gap-2">
                  {(['easy', 'medium', 'hard', 'impossible'] as JafaritoDifficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => {
                        setJafDifficulty(d);
                        if (activeRoom.transport === 'online') {
                          sharedMultiplayer.setOnlineRoomGame('jafarito', subMode, d);
                        } else {
                          sharedMultiplayer.setNearbyGame('jafarito', subMode, d);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        jafDifficulty === d
                          ? 'bg-rose-500 text-white border-rose-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {d === 'easy'
                        ? 'سهل (مناسب للجميع)'
                        : d === 'medium'
                          ? 'متوسط'
                          : d === 'hard'
                            ? 'صعب'
                            : 'مستحيل'}
                    </button>
                  ))}
                </div>
              )}

              {/* Participants */}
              <div>
                <div className="text-xs font-bold text-slate-400 mb-2">
                  اللاعبون في الغرفة ({activeRoom.participants.length}/{activeRoom.maxPlayers})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeRoom.participants.map((p) => (
                    <div
                      key={p.uid}
                      className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CharacterAvatar
                          character={getCharacterById(p.avatarId)}
                          size={34}
                          className="rounded-lg"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate flex items-center gap-1">
                            {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            <span>{p.displayName}</span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">{p.playerId}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${
                          p.connectionState === 'connected'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {p.connectionState === 'connected' ? 'متصل' : 'إعادة اتصال...'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Invite Friends in Online Mode */}
              {activeRoom.transport === 'online' && friends.length > 0 && (
                <div className="pt-2 border-t border-slate-800">
                  <div className="text-xs font-bold text-slate-300 mb-2">دعوة صديق مباشرة لهذه الغرفة:</div>
                  <div className="flex flex-wrap gap-2">
                    {friends.map((fr) => (
                      <button
                        key={fr.uid}
                        onClick={() => sharedMultiplayer.inviteFriendOnline(fr.uid)}
                        className="px-3 py-1.5 rounded-xl bg-sky-600/30 hover:bg-sky-600/50 border border-sky-400/50 text-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>{fr.username}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ONLINE TAB */}
          {tab === 'online' && (!activeRoom || activeRoom.transport !== 'online') && (
            <div className="space-y-4">
              <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Wifi
                      className={`w-4 h-4 ${
                        mpState.connectionStatus === 'connected'
                          ? 'text-emerald-400'
                          : mpState.connectionStatus === 'disconnected'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }`}
                    />
                    <span className="text-slate-200">
                      حالة خادم الأونلاين:{' '}
                      {mpState.connectionStatus === 'connected'
                        ? 'متصل جاهز'
                        : mpState.connectionStatus === 'reconnecting'
                          ? 'جاري إعادة الاتصال...'
                          : mpState.connectionStatus === 'connecting'
                            ? 'جاري الاتصال...'
                            : 'غير متصل'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAndroidNative && (
                      <button
                        onClick={() => setShowServerUrlConfig((v) => !v)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        {showServerUrlConfig ? 'إخفاء العنوان' : 'عنوان الخادم'}
                      </button>
                    )}
                    {mpState.connectionStatus !== 'connected' && (
                      <button
                        onClick={() => sharedMultiplayer.connectOnline()}
                        className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-black cursor-pointer"
                      >
                        إعادة اتصال
                      </button>
                    )}
                  </div>
                </div>

                {mpState.connectionStatus !== 'connected' && mpState.serverDiagnostic?.errorAr && (
                  <div className="text-[11px] font-bold text-amber-200 bg-amber-950/50 border border-amber-500/40 rounded-xl p-2.5 leading-relaxed">
                    <div>{mpState.serverDiagnostic.errorAr}</div>
                    {mpState.serverDiagnostic.origin && (
                      <div dir="ltr" className="text-[10px] font-mono text-amber-300/90 mt-1">
                        {mpState.serverDiagnostic.origin}
                      </div>
                    )}
                  </div>
                )}

                {isAndroidNative && (showServerUrlConfig || !activeBackendOrigin) && (
                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300">
                      عنوان خادم SHAASHBOON العام (HTTPS) للاتصال من APK أندرويد:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="url"
                        dir="ltr"
                        value={serverUrlInput}
                        onChange={(e) => setServerUrlInput(e.target.value)}
                        placeholder="https://your-shaashboon-server.example.com"
                        className="flex-1 min-w-[200px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sky-200 font-mono text-xs focus:outline-none"
                      />
                      <button
                        onClick={() => void sharedMultiplayer.configureCustomServerUrl(serverUrlInput)}
                        className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                      >
                        حفظ والاتصال
                      </button>
                      {getCustomBackendOrigin() && (
                        <button
                          onClick={() => {
                            setServerUrlInput('');
                            void sharedMultiplayer.configureCustomServerUrl(null);
                          }}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                        >
                          مسح
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="text-sm font-black text-amber-300">إنشاء غرفة خاصة أو عامة</div>
                  <div className="grid grid-cols-2 gap-2">
                    {GAME_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => setSelectedGame(g.id)}
                        className={`p-2 rounded-xl text-[11px] font-black border cursor-pointer ${
                          selectedGame === g.id
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-900 text-slate-300 border-slate-700'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() =>
                      sharedMultiplayer.createOnlineRoom(selectedGame, {
                        isPrivate: true,
                        maxPlayers: selectedGame === 'harb' ? 8 : 4,
                        subMode,
                        difficulty: jafDifficulty,
                      })
                    }
                    className="w-full py-2.5 rounded-xl bg-gradient-to-l from-sky-400 to-cyan-500 hover:brightness-110 text-slate-950 font-black text-sm cursor-pointer"
                  >
                    إنشاء غرفة أونلاين جديدة
                  </button>
                </div>

                <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="text-sm font-black text-emerald-300">الانضمام برمز غرفة</div>
                  <p className="text-xs text-slate-400">
                    أدخل رمز الغرفة الذي أرسله لك صديقك (مثال: ECO1234) للانضمام فوراً.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="ECOXXXX"
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-mono font-black text-sm focus:outline-none"
                    />
                    <button
                      onClick={() => sharedMultiplayer.joinOnlineRoom(joinCodeInput)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      انضمام
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* NEARBY PLAY TAB */}
          {tab === 'nearby' && (!activeRoom || activeRoom.transport !== 'nearby') && (
            <div className="space-y-4">
              {!isAndroidNative && (
                <div className="bg-amber-950/60 border border-amber-400/50 rounded-2xl p-4 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-100 leading-relaxed space-y-1">
                    <div className="font-black text-amber-300">ملاحظة: متصفح الويب لا يملك صلاحية بلوتوث Nearby Connections</div>
                    <p>
                      نظام اللعب القريب بالبلوتوث وWi-Fi Direct مدمج فعلياً عبر Android Native Google Nearby Connections، ويعمل بدون إنترنت عند تشغيل التطبيق المثبت على هاتف أندرويد (APK).
                    </p>
                  </div>
                </div>
              )}

              <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      حالة أذونات البلوتوث والأجهزة القريبة:{' '}
                      {mpState.nearbyCapabilities.permissionsGranted &&
                      !needsLocationToggle &&
                      !needsBluetoothToggle
                        ? 'ممنوحة وجاهزة'
                        : 'تحتاج إعداد / موافقة'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAndroidNative && (
                      <button
                        onClick={() => void sharedMultiplayer.refreshNearbyCapabilities()}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>تحديث</span>
                      </button>
                    )}
                    {isAndroidNative && !mpState.nearbyCapabilities.permissionsGranted && (
                      <button
                        onClick={() => void sharedMultiplayer.requestNearbyPermissions()}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
                      >
                        منح الأذونات الآن
                      </button>
                    )}
                    {isAndroidNative &&
                      (mpState.nearbyCapabilities.permanentlyDenied || missingPerms.length > 0) && (
                        <button
                          onClick={() => void sharedMultiplayer.openNearbyAppSettings()}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>إعدادات التطبيق</span>
                        </button>
                      )}
                    {isAndroidNative && needsLocationToggle && (
                      <button
                        onClick={() => void sharedMultiplayer.openNearbyLocationSettings()}
                        className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>تشغيل الموقع (GPS)</span>
                      </button>
                    )}
                  </div>
                </div>

                {isAndroidNative &&
                  (missingPerms.length > 0 || needsLocationToggle || needsBluetoothToggle) && (
                    <div className="text-[11px] font-bold text-amber-200 bg-amber-950/45 border border-amber-500/40 rounded-xl p-2.5 space-y-1">
                      {missingPerms.length > 0 && (
                        <div>
                          أذونات ناقصة: {missingPerms.map((p) => permLabelAr[p] ?? p).join('، ')}
                        </div>
                      )}
                      {needsLocationToggle && (
                        <div>
                          خدمة الموقع (Location / GPS) مغلقة على الهاتف — خدمات Google Nearby تتطلب تفعيلها لاكتشاف الأجهزة القريبة.
                        </div>
                      )}
                      {needsBluetoothToggle && (
                        <div>البلوتوث مغلق على الهاتف — فعّل البلوتوث قبل بدء البث أو البحث.</div>
                      )}
                    </div>
                  )}

                {mpState.nearbyStatusMsg && (
                  <div className="text-xs font-bold text-sky-300">{mpState.nearbyStatusMsg}</div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="text-sm font-black text-emerald-300 flex items-center gap-1.5">
                    <Radio className="w-4 h-4" />
                    <span>إنشاء وبث غرفة قريبة (بدون إنترنت)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {GAME_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => setSelectedGame(g.id)}
                        className={`p-2 rounded-xl text-[11px] font-black border cursor-pointer ${
                          selectedGame === g.id
                            ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                            : 'bg-slate-900 text-slate-300 border-slate-700'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => void sharedMultiplayer.hostNearbyRoom(selectedGame)}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
                  >
                    ابدأ غرفة بلوتوث قريبة
                  </button>
                </div>

                <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-black text-sky-300 flex items-center gap-1.5">
                      <Search className="w-4 h-4" />
                      <span>الأجهزة والغرف القريبة المكتشفة</span>
                    </div>
                    <button
                      onClick={() => void sharedMultiplayer.discoverNearbyRooms()}
                      className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      بحث الآن
                    </button>
                  </div>

                  {mpState.nearbyDiscoveredRooms.length === 0 ? (
                    <div className="text-xs text-slate-400 py-5 text-center bg-slate-900/70 rounded-xl border border-slate-800">
                      اضغط «بحث الآن» لاكتشاف الأجهزة القريبة التي بدأت غرفة.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {mpState.nearbyDiscoveredRooms.map((r) => (
                        <div
                          key={r.endpointId}
                          className="bg-slate-900 border border-emerald-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-black text-white">{r.hostName}</div>
                            <div className="text-[11px] text-emerald-300 font-mono">
                              {r.roomCode} · {GAME_OPTIONS.find((g) => g.id === r.gameId)?.label}
                            </div>
                          </div>
                          <button
                            onClick={() => void sharedMultiplayer.joinDiscoveredNearbyRoom(r)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
                          >
                            انضمام
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
