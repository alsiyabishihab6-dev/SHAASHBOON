import React, { useState } from 'react';
import {
  Check,
  Clock,
  Gamepad2,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getCharacterById } from '../../game/characters/characterRegistry';
import {
  FriendWithAvatar,
  lookupPublicPlayerPreview,
} from '../../game/firebase/firebaseClient';
import { OnlineUserPresence } from '../../game/multiplayer/sharedMultiplayer';
import { FpsFriendRequest, PublicPlayerPreview } from '../../game/types';
import { CharacterAvatar } from '../CharacterAvatar';

interface FriendsViewProps {
  myUid: string | null;
  friends: FriendWithAvatar[];
  incomingRequests: FpsFriendRequest[];
  outgoingRequests: FpsFriendRequest[];
  onlineUsers: OnlineUserPresence[];
  hasActiveRoom: boolean;
  onSendFriendRequest: (targetPlayerIdOrName: string) => Promise<string>;
  onRespondRequest: (req: FpsFriendRequest, accept: boolean) => Promise<void>;
  onCancelOutgoing: (requestId: string) => Promise<void>;
  onRemoveFriend: (friendUid: string) => Promise<void>;
  onInviteFriendToPlay: (friendUid: string) => void;
  onClose: () => void;
}

const GAME_AR_LABELS: Record<string, string> = {
  hub: 'القائمة الرئيسية',
  shaashboon: 'SHAASHBOON',
  harb: 'HARB SHAASHBOON',
  chains: 'سلاسل شعشبون',
  jafarito: 'JAAFARITO',
};

export const FriendsView: React.FC<FriendsViewProps> = ({
  myUid,
  friends,
  incomingRequests,
  outgoingRequests,
  onlineUsers,
  hasActiveRoom,
  onSendFriendRequest,
  onRespondRequest,
  onCancelOutgoing,
  onRemoveFriend,
  onInviteFriendToPlay,
  onClose,
}) => {
  const [tab, setTab] = useState<'friends' | 'incoming' | 'outgoing'>('friends');
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [preview, setPreview] = useState<PublicPlayerPreview | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const onlineMap = new Map(onlineUsers.map((u) => [u.uid, u]));

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim();
    if (!clean) return;
    setSearching(true);
    setErrMsg(null);
    setFeedback(null);
    setPreview(null);
    try {
      const found = await lookupPublicPlayerPreview(clean);
      if (!found) {
        setErrMsg('لم يتم العثور على لاعب بهذا المعرّف (SHA-XXXXXX) أو الاسم.');
      } else {
        setPreview(found);
      }
    } catch {
      setErrMsg('تعذر البحث عن اللاعب، تحقق من اتصالك بالإنترنت.');
    } finally {
      setSearching(false);
    }
  };

  const handleSend = async (target: string) => {
    setBusyAction(true);
    setErrMsg(null);
    setFeedback(null);
    try {
      const msg = await onSendFriendRequest(target);
      setFeedback(msg);
      setPreview(null);
      setSearchInput('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setBusyAction(false);
    }
  };

  const isAlreadyFriend = preview ? friends.some((f) => f.uid === preview.uid) : false;
  const isSelf = preview ? preview.uid === myUid : false;

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-emerald-400/60 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg sm:text-xl font-black text-white">الأصدقاء والطلبات والدعوات</h2>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 game-scroll">
          {/* Search by SHA-XXXXXX ID -> Preview Card */}
          <form onSubmit={handleSearch} className="bg-slate-950/85 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-amber-300">البحث عن لاعب عبر SHA-XXXXXX أو الاسم الظاهر</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="أدخل معرّف SHA-XXXXXX أو الاسم..."
                className="flex-1 bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching || !searchInput.trim()}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Search className="w-4 h-4" />
                <span>{searching ? 'بحث...' : 'معاينة الملف'}</span>
              </button>
            </div>

            {preview && (
              <div className="bg-slate-900 border-2 border-sky-400/60 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CharacterAvatar
                    character={getCharacterById(preview.avatarId)}
                    size={50}
                    className="rounded-2xl border-2 border-amber-400 shrink-0"
                  />
                  <div>
                    <div className="font-black text-white text-sm flex items-center gap-2 flex-wrap">
                      <span>{preview.displayName}</span>
                      <span className="font-mono text-xs text-amber-300 bg-slate-950 px-2 py-0.5 rounded-lg border border-amber-400/40">
                        {preview.playerId}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      أعلى مرحلة: {preview.highestUnlockedLevel} · أصدقاء: {preview.friendsCount} · زعماء: {preview.totalBossesDefeated}
                    </div>
                  </div>
                </div>
                <div>
                  {isSelf ? (
                    <span className="text-xs font-bold text-slate-400">هذا ملفك الشخصي</span>
                  ) : isAlreadyFriend ? (
                    <span className="text-xs font-black text-emerald-400">صديق بالفعل</span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleSend(preview.playerId || preview.displayName)}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إرسال طلب صداقة</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>

          {feedback && (
            <div className="bg-emerald-950/75 border border-emerald-500/60 text-emerald-200 rounded-2xl p-3 text-xs font-bold">
              {feedback}
            </div>
          )}
          {errMsg && (
            <div className="bg-rose-950/75 border border-rose-500/60 text-rose-200 rounded-2xl p-3 text-xs font-bold">
              {errMsg}
            </div>
          )}

          {/* Sub-tabs */}
          <div className="grid grid-cols-3 gap-2 bg-slate-950 p-1 rounded-2xl border border-slate-800">
            <button
              onClick={() => setTab('friends')}
              className={`py-2 rounded-xl text-xs font-black cursor-pointer ${
                tab === 'friends' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              الأصدقاء ({friends.length})
            </button>
            <button
              onClick={() => setTab('incoming')}
              className={`py-2 rounded-xl text-xs font-black cursor-pointer ${
                tab === 'incoming' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              الطلبات الواردة ({incomingRequests.length})
            </button>
            <button
              onClick={() => setTab('outgoing')}
              className={`py-2 rounded-xl text-xs font-black cursor-pointer ${
                tab === 'outgoing' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              الطلبات المرسلة ({outgoingRequests.length})
            </button>
          </div>

          {tab === 'friends' && (
            <div className="space-y-2.5">
              {friends.length === 0 ? (
                <div className="text-center py-8 text-sm text-slate-400 bg-slate-950/60 rounded-2xl border border-slate-800">
                  لا يوجد أصدقاء بعد — ابحث بمعرّف SHA-XXXXXX لمعاينة ملف صديقك وإضافته!
                </div>
              ) : (
                friends.map((fr) => {
                  const presence = onlineMap.get(fr.uid);
                  const isOnline = Boolean(presence);
                  const currentGameLabel = presence
                    ? GAME_AR_LABELS[presence.currentGame] || presence.status
                    : 'غير متصل';
                  return (
                    <div
                      key={fr.uid}
                      className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <CharacterAvatar
                            character={getCharacterById(fr.characterId || 'mc_flame_hood')}
                            size={44}
                            className="rounded-xl border border-slate-700"
                          />
                          <span
                            className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-slate-950 ${
                              isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-black text-white text-sm flex items-center gap-2 flex-wrap">
                            <span className="truncate">{fr.username}</span>
                            {fr.playerId && (
                              <span className="font-mono text-[11px] text-amber-300">{fr.playerId}</span>
                            )}
                          </div>
                          <div
                            className={`text-xs font-bold flex items-center gap-1.5 ${
                              isOnline ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            <Gamepad2 className="w-3.5 h-3.5" />
                            <span>
                              {isOnline ? `متصل الآن · ${currentGameLabel}` : 'غير متصل حالياً'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onInviteFriendToPlay(fr.uid)}
                          disabled={!isOnline && !hasActiveRoom}
                          className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                          title={isOnline ? 'إرسال دعوة لعب فورية' : 'إرسال دعوة للانضمام للغرفة'}
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>دعوة للعب</span>
                        </button>
                        <button
                          onClick={() => void onRemoveFriend(fr.uid)}
                          className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-900/70 text-rose-300 flex items-center justify-center cursor-pointer"
                          title="إزالة من الأصدقاء"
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

          {tab === 'incoming' && (
            <div className="space-y-2.5">
              {incomingRequests.length === 0 ? (
                <div className="text-center py-8 text-sm text-slate-400 bg-slate-950/60 rounded-2xl border border-slate-800">
                  لا توجد طلبات صداقة واردة حالياً.
                </div>
              ) : (
                incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-slate-950/80 border border-amber-400/40 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-black text-white text-sm">{req.fromUsername}</div>
                      {req.fromPlayerId && (
                        <div className="font-mono text-xs text-amber-300">{req.fromPlayerId}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void onRespondRequest(req, true)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>قبول</span>
                      </button>
                      <button
                        onClick={() => void onRespondRequest(req, false)}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-900/70 text-rose-200 font-bold text-xs cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'outgoing' && (
            <div className="space-y-2.5">
              {outgoingRequests.length === 0 ? (
                <div className="text-center py-8 text-sm text-slate-400 bg-slate-950/60 rounded-2xl border border-slate-800">
                  لا توجد طلبات معلّقة أرسلتها.
                </div>
              ) : (
                outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-black text-white text-sm">{req.toUsername}</div>
                      <div className="text-xs text-sky-300 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>بانتظار القبول {req.toPlayerId ? `· ${req.toPlayerId}` : ''}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => void onCancelOutgoing(req.id)}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-900/70 text-rose-200 font-bold text-xs cursor-pointer"
                    >
                      إلغاء الطلب
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
