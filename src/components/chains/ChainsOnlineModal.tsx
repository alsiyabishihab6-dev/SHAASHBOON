import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Link2,
  LogOut,
  Play,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  sharedMultiplayer,
  SharedMultiplayerSnapshot,
} from '../../game/multiplayer/sharedMultiplayer';
import { ChainsRoomStatePayload } from '../../game/types';

interface FriendItem {
  uid: string;
  username: string;
}

interface ChainsOnlineModalProps {
  uid: string;
  username: string;
  connectionState: 'offline' | 'connecting' | 'connected' | 'reconnecting';
  roomState: ChainsRoomStatePayload | null;
  errorMsg: string | null;
  friends: FriendItem[];
  onLeaveRoom: () => void;
  onStartNearbyMatch: () => void;
  onClose: () => void;
}

export const ChainsOnlineModal: React.FC<ChainsOnlineModalProps> = ({
  uid,
  roomState,
  errorMsg,
  onLeaveRoom,
  onStartNearbyMatch,
  onClose,
}) => {
  const [mpState, setMpState] = useState<SharedMultiplayerSnapshot>(() =>
    sharedMultiplayer.getSnapshot()
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void sharedMultiplayer.refreshNearbyCapabilities();
    return sharedMultiplayer.subscribe(setMpState);
  }, []);

  const caps = mpState.nearbyCapabilities;
  const activeRoom = mpState.currentRoom?.gameId === 'chains' ? mpState.currentRoom : null;
  const displayRoomCode = roomState?.roomCode || activeRoom?.roomCode || null;
  const isHost = activeRoom ? activeRoom.hostUid === uid : false;
  const combinedError = errorMsg || mpState.lastError;
  const chainsDiscoveredRooms = mpState.nearbyDiscoveredRooms.filter(
    (r) => r.gameId === 'chains' || r.gameId === 'shaashboon'
  );

  const handleCopyCode = () => {
    if (!displayRoomCode) return;
    void navigator.clipboard?.writeText(displayRoomCode).catch(() => {});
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
                اللعب القريب بالسلاسل (بلوتوث بدون إنترنت · 1–4 لاعبين)
              </h2>
              <p className="text-xs text-slate-400">
                {activeRoom
                  ? `متصل بالغرفة القريبة ${activeRoom.roomCode} عبر Bluetooth / Wi-Fi Direct`
                  : mpState.nearbyStatusMsg || 'أنشئ غرفة قريبة أو ابحث عن أجهزة قريبة للربط بالسلاسل'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {combinedError && (
          <div className="bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold rounded-xl px-3.5 py-2.5 space-y-2">
            <div>{combinedError}</div>
            {(caps.permanentlyDenied || !caps.permissionsGranted || caps.locationEnabled === false) && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void sharedMultiplayer.requestNearbyPermissions()}
                  className="bg-amber-400 text-slate-950 font-black px-3 py-1 rounded-lg cursor-pointer"
                >
                  طلب الأذونات
                </button>
                {caps.permanentlyDenied && (
                  <button
                    type="button"
                    onClick={() => void sharedMultiplayer.openNearbyAppSettings()}
                    className="bg-slate-800 text-white font-bold px-3 py-1 rounded-lg cursor-pointer inline-flex items-center gap-1"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>إعدادات التطبيق</span>
                  </button>
                )}
                {caps.locationEnabled === false && (
                  <button
                    type="button"
                    onClick={() => void sharedMultiplayer.openNearbyLocationSettings()}
                    className="bg-slate-800 text-white font-bold px-3 py-1 rounded-lg cursor-pointer"
                  >
                    تفعيل الموقع (GPS)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Permissions Quick Strip */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-300">
            <Bluetooth className="w-4 h-4 text-sky-400" />
            <span>
              حالة البلوتوث والقريب:{' '}
              {caps.permissionsGranted && caps.locationEnabled !== false && caps.bluetoothEnabled !== false
                ? 'جاهز للربط القريب'
                : 'يلزم منح أذونات البلوتوث والموقع'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void sharedMultiplayer.requestNearbyPermissions()}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 font-black px-3 py-1.5 rounded-xl cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>فحص الأذونات</span>
          </button>
        </div>

        {/* Active Nearby Room View */}
        {activeRoom || roomState ? (
          <div className="space-y-4">
            <div className="bg-slate-950 border border-emerald-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400 font-bold">رمز الغرفة القريبة</div>
                <div className="text-2xl font-black tracking-widest text-amber-300 tabular-nums">
                  {displayRoomCode}
                </div>
                <div className="text-xs text-emerald-300 font-bold mt-0.5">
                  الاتصال مباشر بالبلوتوث / Wi-Fi Direct بدون إنترنت
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ الرمز'}</span>
                </button>
                <button
                  type="button"
                  onClick={onStartNearbyMatch}
                  className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2 rounded-xl cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>{isHost ? 'بدء التسلق الجماعي' : 'دخول العالم مع المجموعة'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex items-center gap-1.5 bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs px-3.5 py-2 rounded-xl cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>مغادرة</span>
                </button>
              </div>
            </div>

            {/* Connected Squad Members */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-xs font-black text-slate-300 flex items-center justify-between">
                <span>
                  الأعضاء المرتبطون بالسلسلة (
                  {activeRoom ? activeRoom.participants.length : roomState?.players.length ?? 1}/4)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(activeRoom?.participants ?? []).map((pl) => (
                  <div
                    key={pl.uid}
                    className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="font-bold text-white truncate">
                      {pl.displayName}{' '}
                      {pl.uid === uid && <span className="text-amber-300">(أنت)</span>}
                      {pl.isHost && <span className="text-emerald-400"> · القائد</span>}
                    </div>
                    <span className="font-bold text-emerald-400 shrink-0">متصل بالبلوتوث</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Not in a Nearby room yet: Host or Discover */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void sharedMultiplayer.hostNearbyRoom('chains')}
                className="flex items-center justify-center gap-2 bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm py-3.5 px-4 rounded-2xl shadow-lg cursor-pointer"
              >
                <Radio className="w-5 h-5" />
                <span>إنشاء غرفة سلاسل قريبة (بث)</span>
              </button>

              <button
                type="button"
                onClick={() => void sharedMultiplayer.discoverNearbyRooms()}
                className="flex items-center justify-center gap-2 bg-gradient-to-l from-emerald-500 to-teal-600 hover:brightness-110 text-slate-950 font-black text-sm py-3.5 px-4 rounded-2xl shadow-lg cursor-pointer"
              >
                <Search className="w-5 h-5" />
                <span>البحث عن أجهزة قريبة</span>
              </button>
            </div>

            <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-400" />
                <span>الغرف القريبة المكتشفة ({chainsDiscoveredRooms.length})</span>
              </div>

              {chainsDiscoveredRooms.length === 0 ? (
                <div className="text-xs text-slate-400 py-3 text-center">
                  لم يتم اكتشاف غرفة قريبة بعد — شغّل البلوتوث والموقع واضغط «البحث عن أجهزة قريبة»، أو أنشئ غرفة على الجهاز الآخر.
                </div>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {chainsDiscoveredRooms.map((r) => (
                    <div
                      key={r.endpointId}
                      className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-black text-amber-300 tabular-nums">{r.roomCode}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-white font-bold">{r.hostName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void sharedMultiplayer.joinDiscoveredNearbyRoom(r)}
                        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3 py-1 rounded-lg cursor-pointer"
                      >
                        انضمام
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
  );
};
