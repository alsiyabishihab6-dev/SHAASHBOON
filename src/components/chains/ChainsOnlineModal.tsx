import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Link2,
  LogOut,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { getApiUrl } from '../../game/network/serverUrl';
import { ChainsPublicRoomSummary, ChainsRoomStatePayload } from '../../game/types';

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
  onCreateRoom: (isPublic: boolean, maxPlayers: number) => void;
  onJoinRoom: (roomCode: string) => void;
  onAutoMatchmake: () => void;
  onLeaveRoom: () => void;
  onInviteFriend: (friendUid: string) => void;
  onClose: () => void;
}

export const ChainsOnlineModal: React.FC<ChainsOnlineModalProps> = ({
  uid,
  connectionState,
  roomState,
  errorMsg,
  friends,
  onCreateRoom,
  onJoinRoom,
  onAutoMatchmake,
  onLeaveRoom,
  onInviteFriend,
  onClose,
}) => {
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [publicRooms, setPublicRooms] = useState<ChainsPublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});

  const fetchPublicRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch(getApiUrl('/api/chains/rooms'));
      if (res.ok) {
        const data = (await res.json()) as { rooms?: ChainsPublicRoomSummary[] };
        setPublicRooms(Array.isArray(data.rooms) ? data.rooms : []);
      }
    } catch {
      // ignore network fetch errors silently
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    void fetchPublicRooms();
  }, []);

  const handleCopyCode = () => {
    if (!roomState?.roomCode) return;
    void navigator.clipboard?.writeText(roomState.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Link2 className="w-6 h-6 text-emerald-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">
                اللعب الجماعي عبر الإنترنت (1-4 لاعبين)
              </h2>
              <p className="text-xs text-slate-400">
                الحالة:{' '}
                {connectionState === 'connected' && roomState
                  ? `متصل فعلياً بالغرفة ${roomState.roomCode}`
                  : connectionState === 'connecting'
                  ? 'جاري الاتصال بالخادم...'
                  : connectionState === 'reconnecting'
                  ? 'انقطع الاتصال — جاري إعادة الاتصال التلقائي...'
                  : 'غير منضم إلى غرفة (وضع اللعب الفردي)'}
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

        {errorMsg && (
          <div className="bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold rounded-xl px-3.5 py-2.5">
            {errorMsg}
          </div>
        )}

        {/* Active Room View */}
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
                  {roomState.isPublic ? 'غرفة عامة' : 'غرفة خاصة'}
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

            {/* Friend Invites */}
            {friends.length > 0 && (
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
          /* Not in a room yet: Auto-Matchmake, Create, Join by Code, Public Rooms */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Auto-Matchmaking */}
              <button
                type="button"
                onClick={onAutoMatchmake}
                className="flex items-center justify-center gap-2 bg-gradient-to-l from-emerald-500 to-teal-600 hover:brightness-110 text-slate-950 font-black text-sm py-3.5 px-4 rounded-2xl shadow-lg cursor-pointer"
              >
                <Search className="w-5 h-5" />
                <span>بحث تلقائي عن لاعبين</span>
              </button>

              {/* Join by Code */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="أدخل رمز الغرفة (مثال CHN1234)"
                  maxLength={12}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (joinCodeInput.trim()) onJoinRoom(joinCodeInput.trim());
                  }}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-4 py-3 rounded-xl cursor-pointer shrink-0"
                >
                  انضمام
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
                  onClick={() => onCreateRoom(isPublic, maxPlayers)}
                  className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs px-4 py-2 rounded-xl cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>إنشاء غرفة الآن</span>
                </button>
              </div>
            </div>

            {/* Public Rooms Browser */}
            <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-sky-400" />
                  <span>الغرف العامة المتاحة حالياً</span>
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
                        <span className="text-emerald-300 tabular-nums">نقطة حفظ #{r.checkpointIndex}</span>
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
        )}
      </div>
    </div>
  );
};
