import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  cancelOutgoingFriendRequest,
  FriendWithAvatar,
  GuestSessionUser,
  lookupPlayerByIdOrUsername,
  removeFriendRecord,
  respondFriendRequest,
  sendFriendRequest,
} from '../../game/platform/guestClient';
import { FpsFriendRequest } from '../../game/types';
import { getCharacterById } from '../../game/characters/characterRegistry';
import { CharacterAvatar } from '../CharacterAvatar';
import { IncomingChainsInvite } from './ChainsMenuView';

export interface OnlineUserPresence {
  uid: string;
  username: string;
  status: string;
  roomCode?: string;
}

interface ChainsFriendsModalProps {
  authUser: GuestSessionUser | null;
  username: string;
  playerId: string | null;
  selectedCharacterId: string;
  authBusy: boolean;
  authError: string | null;
  friends: FriendWithAvatar[];
  incomingRequests: FpsFriendRequest[];
  outgoingRequests: FpsFriendRequest[];
  onlineUsers: OnlineUserPresence[];
  activeRoomCode: string | null;
  incomingInvite: IncomingChainsInvite | null;
  inviteFeedback: string | null;
  onBootstrapSession?: () => Promise<void>;
  onSaveUsername: (name: string) => Promise<void>;
  onRefreshOnline: () => void;
  onInviteFriendToMap: (friendUid: string, friendUsername: string) => void;
  onAcceptInvite: (invite: IncomingChainsInvite) => void;
  onDeclineInvite: () => void;
  onClose: () => void;
}

export const ChainsFriendsModal: React.FC<ChainsFriendsModalProps> = ({
  authUser,
  username,
  playerId,
  selectedCharacterId,
  authBusy,
  authError,
  friends,
  incomingRequests,
  outgoingRequests,
  onlineUsers,
  activeRoomCode,
  incomingInvite,
  inviteFeedback,
  onBootstrapSession,
  onSaveUsername,
  onRefreshOnline,
  onInviteFriendToMap,
  onAcceptInvite,
  onDeclineInvite,
  onClose,
}) => {
  const [tab, setTab] = useState<'friends' | 'requests' | 'add'>('friends');
  const [nameInput, setNameInput] = useState(username || '');
  const [editingName, setEditingName] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchResult, setSearchResult] = useState<{
    uid: string;
    username: string;
    playerId?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setNameInput(username || '');
  }, [username]);

  const onlineMap = new Map(onlineUsers.map((u) => [u.uid, u]));
  const onlineFriendsCount = friends.filter((f) => onlineMap.has(f.uid)).length;

  const handleSearch = async () => {
    setErrMsg(null);
    setStatusMsg(null);
    setSearchResult(null);
    const q = searchInput.trim();
    if (q.length < 2) {
      setErrMsg('أدخل اسم اللاعب أو معرّف SHA-XXXXXX للبحث.');
      return;
    }
    setBusy(true);
    try {
      const found = await lookupPlayerByIdOrUsername(q);
      if (!found) {
        setErrMsg('لم يتم العثور على لاعب مسجل بهذا الاسم أو المعرّف.');
      } else {
        setSearchResult({
          uid: found.uid,
          username: found.displayName,
          playerId: found.playerId,
        });
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'تعذر إتمام البحث.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendFriendRequest = async (targetInput: string) => {
    if (!authUser) return;
    setErrMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await sendFriendRequest(
        authUser,
        username,
        selectedCharacterId,
        targetInput,
        playerId ?? undefined
      );
      setStatusMsg(`تم إرسال طلب الصداقة إلى ${res.toUsername}`);
      setSearchInput('');
      setSearchResult(null);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setBusy(false);
    }
  };

  const handleRespondRequest = async (req: FpsFriendRequest, accept: boolean) => {
    setErrMsg(null);
    setBusy(true);
    try {
      await respondFriendRequest(req, accept, username, selectedCharacterId, playerId ?? undefined);
      setStatusMsg(accept ? `تمت إضافة ${req.fromUsername} إلى قائمة أصدقائك!` : 'تم رفض الطلب.');
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'تعذر معالجة الطلب.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPlayerId = () => {
    if (!playerId) return;
    void navigator.clipboard?.writeText(playerId).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-6 h-6 text-sky-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">
                الأصدقاء ودعوات اللعب — سلاسل شعشبون
              </h2>
              <p className="text-xs text-slate-400">
                {authUser
                  ? `ملف SHAASHBOON ID المحلي: ${username}${playerId ? ` (${playerId})` : ''}`
                  : 'جاري تفعيل جلسة SHAASHBOON ID التلقائية للأصدقاء'}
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

        {/* Incoming Map Invite inside Friends panel */}
        {incomingInvite && (
          <div className="bg-emerald-950 border border-emerald-400 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <div className="font-black text-emerald-300">
                دعوة واردة من {incomingInvite.fromUsername} لدخول الماب ({incomingInvite.roomCode})
              </div>
              <div className="text-emerald-100/80 tabular-nums">
                نقطة حفظ #{incomingInvite.checkpointIndex} · {incomingInvite.playerCount}/{incomingInvite.maxPlayers} لاعبين
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAcceptInvite(incomingInvite)}
                className="bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl cursor-pointer"
              >
                قبول ودخول
              </button>
              <button
                type="button"
                onClick={onDeclineInvite}
                className="bg-slate-800 text-slate-300 font-bold text-xs px-3 py-1.5 rounded-xl cursor-pointer"
              >
                رفض
              </button>
            </div>
          </div>
        )}

        {/* Auth / Username Setup Gate if needed */}
        {!authUser ? (
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 text-center space-y-3">
            <UserPlus className="w-10 h-10 text-sky-400 mx-auto" />
            <div className="text-sm font-black text-white">
              تفعيل جلسة SHAASHBOON ID لإضافة الأصدقاء ودعوتهم للماب
            </div>
            <p className="text-xs text-slate-400">
              لا يلزم Google أو بريد إلكتروني — يتم التفعيل تلقائياً عبر حسابك الموحّد.
            </p>
            {authError && (
              <div className="text-xs font-bold text-rose-300 bg-rose-950 border border-rose-500/60 rounded-xl px-3 py-2">
                {authError}
              </div>
            )}
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onBootstrapSession?.()}
              className="bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-black text-sm px-6 py-3 rounded-2xl cursor-pointer"
            >
              {authBusy ? 'جاري التفعيل...' : 'إعادة تفعيل الحساب التلقائي'}
            </button>
          </div>
        ) : (
          <>
            {/* Player ID & Active Room Quick Bar */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400 font-bold">معرّفك الثابت لإرساله لأصدقائك:</span>
                <span className="font-black text-amber-300 tabular-nums">
                  {playerId || username}
                </span>
                {playerId && (
                  <button
                    type="button"
                    onClick={handleCopyPlayerId}
                    className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="نسخ المعرّف"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingName((v) => !v)}
                  className="bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>تعديل الاسم</span>
                </button>
                {activeRoomCode && (
                  <span className="bg-emerald-950 border border-emerald-500/50 text-emerald-300 font-black px-2.5 py-1 rounded-lg flex items-center gap-1 tabular-nums">
                    <Link2 className="w-3.5 h-3.5" />
                    غرفة {activeRoomCode}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onRefreshOnline}
                  className="bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>تحديث القريبين</span>
                </button>
              </div>
            </div>

            {/* Guest Display Name Editor */}
            {(!username || editingName) && (
              <div className="bg-amber-950/60 border border-amber-500/50 rounded-2xl p-3 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="اختر اسم اللاعب الفريد..."
                  maxLength={24}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                />
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setErrMsg(null);
                    setStatusMsg(null);
                    void onSaveUsername(nameInput)
                      .then(() => {
                        setEditingName(false);
                        setStatusMsg('تم حفظ اسم اللاعب الجديد ومزامنته!');
                      })
                      .catch((e: unknown) => {
                        setErrMsg(e instanceof Error ? e.message : 'تعذر حفظ الاسم.');
                      });
                  }}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-4 py-2 rounded-xl cursor-pointer"
                >
                  حفظ الاسم
                </button>
              </div>
            )}

            {(errMsg || statusMsg || inviteFeedback) && (
              <div
                className={`text-xs font-bold rounded-xl px-3.5 py-2.5 border ${
                  errMsg
                    ? 'bg-rose-950/90 border-rose-500 text-rose-200'
                    : 'bg-emerald-950/90 border-emerald-500 text-emerald-200'
                }`}
              >
                {errMsg || inviteFeedback || statusMsg}
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 text-xs font-black">
              <button
                type="button"
                onClick={() => setTab('friends')}
                className={`flex-1 py-2 rounded-xl cursor-pointer ${
                  tab === 'friends' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                الأصدقاء ({friends.length}) · قريب {onlineFriendsCount}
              </button>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={`flex-1 py-2 rounded-xl cursor-pointer ${
                  tab === 'requests' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                الطلبات ({incomingRequests.length + outgoingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('add')}
                className={`flex-1 py-2 rounded-xl cursor-pointer ${
                  tab === 'add' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                إضافة والبحث عن صديق
              </button>
            </div>

            {/* Tab 1: Friends List + Real Online Status + Map Invite */}
            {tab === 'friends' && (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {friends.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400">
                    لا يوجد أصدقاء مضافون بعد — افتح تبويب «إضافة والبحث عن صديق» للبحث بالاسم أو معرّف SHA-XXXXXX.
                  </div>
                ) : (
                  friends.map((fr) => {
                    const pres = onlineMap.get(fr.uid);
                    const ch = getCharacterById(fr.characterId || 'mc_flame_hood');
                    return (
                      <div
                        key={fr.uid}
                        className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CharacterAvatar character={ch} size={36} className="rounded-xl shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-black text-white truncate">{fr.username}</div>
                            <div
                              className={`text-[11px] font-bold ${
                                pres ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {pres ? `قريب بالبلوتوث · ${pres.status}` : 'محفوظ محلياً'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onInviteFriendToMap(fr.uid, fr.username)}
                            className="flex items-center gap-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>دعوة للماب</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (authUser) void removeFriendRecord(authUser.uid, fr.uid);
                            }}
                            className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white cursor-pointer"
                            title="إزالة الصديق"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 2: Incoming & Outgoing Friend Requests */}
            {tab === 'requests' && (
              <div className="space-y-3 max-h-72 overflow-y-auto">
                <div className="text-xs font-black text-amber-300">
                  طلبات الصداقة الواردة ({incomingRequests.length})
                </div>
                {incomingRequests.length === 0 ? (
                  <div className="text-xs text-slate-500">لا توجد طلبات واردة حالياً.</div>
                ) : (
                  incomingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-2xl px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-black text-white">{req.fromUsername}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRespondRequest(req, true)}
                          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          قبول
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRespondRequest(req, false)}
                          className="bg-slate-800 hover:bg-rose-700 text-slate-200 font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          رفض
                        </button>
                      </div>
                    </div>
                  ))
                )}

                <div className="text-xs font-black text-sky-300 pt-2">
                  الطلبات الصادرة المعلّقة ({outgoingRequests.length})
                </div>
                {outgoingRequests.length === 0 ? (
                  <div className="text-xs text-slate-500">لا توجد طلبات صادرة.</div>
                ) : (
                  outgoingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-2xl px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-bold text-slate-200">{req.toUsername}</span>
                      <button
                        type="button"
                        onClick={() => void cancelOutgoingFriendRequest(req.id)}
                        className="bg-slate-800 hover:bg-rose-700 text-slate-300 font-bold px-3 py-1 rounded-lg cursor-pointer"
                      >
                        إلغاء الطلب
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 3: Search & Add Friend */}
            {tab === 'add' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="ابحث باسم اللاعب أو معرّف SHA-XXXXXX..."
                    maxLength={32}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSearch()}
                    className="bg-sky-500 hover:bg-sky-400 text-white font-black text-xs px-4 py-3 rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Search className="w-4 h-4" />
                    <span>بحث</span>
                  </button>
                </div>

                {searchResult && (
                  <div className="bg-slate-950 border border-emerald-500/50 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-black text-white flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-400" />
                        <span>{searchResult.username}</span>
                      </div>
                      {searchResult.playerId && (
                        <div className="text-xs text-amber-300 font-bold tabular-nums">
                          {searchResult.playerId}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleSendFriendRequest(searchResult.playerId || searchResult.username)
                      }
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إرسال طلب صداقة</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
