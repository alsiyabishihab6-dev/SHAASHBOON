import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  Copy,
  Crown,
  LogOut,
  MapPin,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { getCharacterById } from '../../game/characters/characterRegistry';
import { isNativeAndroidNearbySupported } from '../../game/multiplayer/nearbyBridge';
import {
  SharedMultiplayerSnapshot,
  sharedMultiplayer,
} from '../../game/multiplayer/sharedMultiplayer';
import { EcosystemGameId, JafaritoDifficulty } from '../../game/types';
import { CharacterAvatar } from '../CharacterAvatar';

interface MultiplayerHubViewProps {
  myUid: string;
  initialGameId?: EcosystemGameId;
  mpState: SharedMultiplayerSnapshot;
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
  initialGameId = 'shaashboon',
  mpState,
  onClose,
}) => {
  const [selectedGame, setSelectedGame] = useState<EcosystemGameId>(initialGameId);
  const [subMode, setSubMode] = useState<string>(mpState.subMode || 'coop_boss');
  const [jafDifficulty, setJafDifficulty] = useState<JafaritoDifficulty>(
    mpState.difficulty || 'medium'
  );
  const [copiedCode, setCopiedCode] = useState(false);

  const isAndroidNative = isNativeAndroidNearbySupported();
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
      sharedMultiplayer.setNearbyGame(g, subMode, jafDifficulty);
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
      <div className="bg-slate-900 border-2 border-emerald-400/60 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
              <Bluetooth className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-emerald-300">
                اللعب القريب — NEARBY PLAY
              </h2>
              <p className="text-xs text-slate-400">
                لعب جماعي محلي 100% بدون إنترنت عبر البلوتوث والأجهزة القريبة لجميع الألعاب الأربع
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 game-scroll">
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

          {/* Active Nearby Room Panel */}
          {activeRoom && (
            <div className="bg-slate-950/90 border-2 border-amber-400/60 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-emerald-300">
                    غرفة قريبة نشطة (بلوتوث / Wi-Fi Direct بدون إنترنت)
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
                        sharedMultiplayer.setNearbyGame('shaashboon', m, jafDifficulty);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        subMode === m
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {m === 'coop_boss' ? 'تعاون ضد الزعيم' : m === '1v1' ? 'تحدي 1v1' : 'فرق 2v2'}
                    </button>
                  ))}
                </div>
              )}

              {isHost && activeRoom.gameId === 'harb' && (
                <div className="flex flex-wrap gap-2">
                  {(['tdm', 'quad_team', 'battle_royale', 'ffa'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        setSubMode(m);
                        sharedMultiplayer.setNearbyGame('harb', m, jafDifficulty);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        subMode === m
                          ? 'bg-orange-400 text-slate-950 border-orange-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {m === 'tdm'
                        ? 'قتال الفرق (TDM)'
                        : m === 'quad_team'
                          ? 'فرقة 4v4'
                          : m === 'battle_royale'
                            ? 'باتل رويال'
                            : 'الكل ضد الكل'}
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
                        sharedMultiplayer.setNearbyGame('jafarito', subMode, d);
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
                  اللاعبون المتصلون في الغرفة ({activeRoom.participants.length}/{activeRoom.maxPlayers})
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
                        {p.connectionState === 'connected' ? 'متصل قريباً' : 'في الانتظار...'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* NEARBY PLAY SETUP & DISCOVERY */}
          {!activeRoom && (
            <div className="space-y-4">
              {!isAndroidNative && (
                <div className="bg-amber-950/60 border border-amber-400/50 rounded-2xl p-4 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-100 leading-relaxed space-y-1">
                    <div className="font-black text-amber-300">
                      ملاحظة: متصفح الويب لا يملك صلاحية بلوتوث Nearby Connections
                    </div>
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
