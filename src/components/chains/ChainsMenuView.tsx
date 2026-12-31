import React, { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Flag,
  Play,
  RotateCcw,
  Settings,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { ChainsMenuShowcase } from '../../game/chains3d/ChainsMenuShowcase';
import { ChainsSaveData, GameSettings } from '../../game/types';

export interface IncomingChainsInvite {
  roomCode: string;
  fromUsername: string;
  checkpointIndex: number;
  playerCount: number;
  maxPlayers: number;
  createdAtMs: number;
}

interface ChainsMenuViewProps {
  username: string;
  playerId?: string | null;
  isSignedIn: boolean;
  selectedCharacterId: string;
  settings: GameSettings;
  chainsSave: ChainsSaveData;
  friendsCount: number;
  onlineFriendsCount: number;
  pendingRequestsCount: number;
  incomingInvite: IncomingChainsInvite | null;
  activeRoomCode: string | null;
  activeRoomPlayersCount: number;
  errorMsg?: string | null;
  onPlayResume: () => void;
  onPlayFresh: () => void;
  onOpenMultiplayer: () => void;
  onOpenFriends: () => void;
  onOpenSettings: () => void;
  onAcceptInvite: (invite: IncomingChainsInvite) => void;
  onDeclineInvite: () => void;
  onBackToShaashboon: () => void;
}

export const ChainsMenuView: React.FC<ChainsMenuViewProps> = ({
  username,
  playerId,
  isSignedIn,
  selectedCharacterId,
  settings,
  chainsSave,
  friendsCount,
  onlineFriendsCount,
  pendingRequestsCount,
  incomingInvite,
  activeRoomCode,
  activeRoomPlayersCount,
  errorMsg = null,
  onPlayResume,
  onPlayFresh,
  onOpenMultiplayer,
  onOpenFriends,
  onOpenSettings,
  onAcceptInvite,
  onDeclineInvite,
  onBackToShaashboon,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const showcaseRef = useRef<ChainsMenuShowcase | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const sc = new ChainsMenuShowcase(el, {
      characterId: selectedCharacterId,
      username,
      settings,
    });
    showcaseRef.current = sc;
    return () => {
      sc.dispose();
      showcaseRef.current = null;
    };
    // Mount 3D menu showcase once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    showcaseRef.current?.setCharacter(selectedCharacterId);
  }, [selectedCharacterId]);

  const savedCp = chainsSave.lastCheckpoint?.checkpointIndex ?? 0;

  return (
    <div dir="rtl" className="relative w-full h-full overflow-hidden bg-[#18131c] select-none">
      {/* Live 3D Showcase Canvas with Player Character in Foreground */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Top Header Strip */}
      <div className="pointer-events-none relative z-10 flex flex-wrap items-start justify-between gap-3 p-4 sm:p-6">
        <div className="pointer-events-auto bg-slate-950/90 border border-slate-800 rounded-2xl px-4 py-2.5 shadow-2xl">
          <div className="text-[11px] font-black text-orange-400 tracking-wider uppercase">
            SHASHA BOON CHAINS · SHIHAB AL SIYABI
          </div>
          <h1 className="text-xl sm:text-3xl font-black text-white leading-tight">
            سلاسل شعشبون — العالم المدمر
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-bold text-slate-300">
            <span>البطل: {username}</span>
            {playerId && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-amber-300 tabular-nums">{playerId}</span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className={isSignedIn ? 'text-emerald-400' : 'text-slate-400'}>
              {isSignedIn ? 'حساب متصل' : 'وضع محلي'}
            </span>
          </div>
        </div>

        {/* Left Hint / Room Status Badge */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {activeRoomCode && (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex items-center gap-2 bg-emerald-950/92 border border-emerald-400 text-emerald-200 font-black text-xs px-3.5 py-2 rounded-xl shadow-xl cursor-pointer"
            >
              <Wifi className="w-4 h-4 text-emerald-400" />
              <span>غرفة جاهزة: {activeRoomCode} ({activeRoomPlayersCount}/4)</span>
            </button>
          )}
          <div className="bg-slate-950/82 border border-slate-800 text-slate-300 text-[11px] font-bold px-3 py-1.5 rounded-xl">
            اسحب الشخصية لتدويرها بالعرض ثلاثي الأبعاد
          </div>
        </div>
      </div>

      {/* Error Banner (when joining/connecting fails) */}
      {errorMsg && (
        <div className="relative z-20 mx-auto max-w-md px-4 mt-1">
          <div className="bg-rose-950/95 border border-rose-500 rounded-2xl px-4 py-2.5 text-xs font-black text-rose-200 shadow-2xl">
            {errorMsg}
          </div>
        </div>
      )}

      {/* Live Incoming Friend Map Invite Banner */}
      {incomingInvite && (
        <div className="relative z-20 mx-auto max-w-md px-4 mt-1">
          <div className="bg-emerald-950/96 border-2 border-emerald-400 rounded-2xl p-3.5 shadow-2xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-emerald-300">
                دعوة لعب جماعي واردة!
              </div>
              <div className="text-sm font-black text-white">
                {incomingInvite.fromUsername} يدعوك لدخول الماب (غرفة {incomingInvite.roomCode})
              </div>
              <div className="text-[11px] text-emerald-200/80 font-bold tabular-nums">
                نقطة الحفظ #{incomingInvite.checkpointIndex} · {incomingInvite.playerCount}/{incomingInvite.maxPlayers} لاعبين
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAcceptInvite(incomingInvite)}
                className="bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl cursor-pointer"
              >
                قبول ودخول الماب
              </button>
              <button
                type="button"
                onClick={onDeclineInvite}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs px-3 py-2 rounded-xl cursor-pointer"
              >
                تجاهل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right-Side Clean Menu Actions Stack (leaving left/center showcase clear!) */}
      <div className="pointer-events-none fixed bottom-5 right-4 sm:right-6 z-10 w-[calc(100%-2rem)] sm:w-80 space-y-2.5">
        {/* Progress card */}
        {savedCp > 0 && (
          <div className="pointer-events-auto bg-slate-950/90 border border-amber-500/40 rounded-2xl px-3.5 py-2 flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1.5 text-amber-300">
              <Flag className="w-3.5 h-3.5" />
              آخر نقطة حفظ جماعية: #{savedCp}
            </span>
            <button
              type="button"
              onClick={onPlayFresh}
              className="flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              title="بدء رحلة جديدة من البداية"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بداية جديدة</span>
            </button>
          </div>
        )}

        {/* PLAY */}
        <button
          type="button"
          onClick={onPlayResume}
          className="pointer-events-auto w-full flex items-center justify-between bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-base px-5 py-3.5 rounded-2xl shadow-2xl cursor-pointer active:scale-[0.99]"
        >
          <span className="flex items-center gap-2.5">
            <Play className="w-5 h-5 fill-slate-950" />
            <span>{savedCp > 0 ? 'متابعة اللعب في الماب' : 'اللعب'}</span>
          </span>
          <span className="text-xs font-extrabold opacity-80">PLAY</span>
        </button>

        {/* MULTIPLAYER */}
        <button
          type="button"
          onClick={onOpenMultiplayer}
          className="pointer-events-auto w-full flex items-center justify-between bg-slate-950/92 hover:bg-slate-900 border border-emerald-500/60 text-emerald-200 font-black text-sm px-4 py-3 rounded-2xl shadow-xl cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-emerald-400" />
            <span>اللعب الجماعي (1–4 بالسلاسل)</span>
          </span>
          <span className="text-[11px] text-emerald-400 tabular-nums">
            {activeRoomCode ? activeRoomCode : 'MULTI'}
          </span>
        </button>

        {/* FRIENDS */}
        <button
          type="button"
          onClick={onOpenFriends}
          className="pointer-events-auto w-full flex items-center justify-between bg-slate-950/92 hover:bg-slate-900 border border-sky-500/60 text-sky-100 font-black text-sm px-4 py-3 rounded-2xl shadow-xl cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <UserPlus className="w-4 h-4 text-sky-400" />
            <span>الأصدقاء والدعوات</span>
          </span>
          <span className="flex items-center gap-1.5 text-[11px]">
            {pendingRequestsCount > 0 && (
              <span className="bg-rose-500 text-white px-2 py-0.5 rounded-full font-black tabular-nums">
                +{pendingRequestsCount}
              </span>
            )}
            <span className="text-sky-300 tabular-nums">
              {onlineFriendsCount > 0 ? `${onlineFriendsCount} متصل` : `${friendsCount} صديق`}
            </span>
          </span>
        </button>

        {/* SETTINGS & BACK */}
        <div className="pointer-events-auto grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center justify-center gap-1.5 bg-slate-950/92 hover:bg-slate-900 border border-slate-700 text-slate-100 font-black text-xs py-3 rounded-2xl shadow-xl cursor-pointer"
          >
            <Settings className="w-4 h-4 text-amber-300" />
            <span>الإعدادات</span>
          </button>
          <button
            type="button"
            onClick={onBackToShaashboon}
            className="flex items-center justify-center gap-1.5 bg-slate-950/92 hover:bg-rose-950 border border-rose-500/50 text-rose-200 font-black text-xs py-3 rounded-2xl shadow-xl cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة لشعشبون</span>
          </button>
        </div>
      </div>
    </div>
  );
};
