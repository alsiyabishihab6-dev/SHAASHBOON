import React from 'react';
import {
  Cloud,
  Coins,
  Crosshair,
  Gamepad2,
  Grid,
  Link2,
  Play,
  Settings,
  ShoppingBag,
  Skull,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { CHARACTERS } from '../game/characters/characterRegistry';
import { CharacterDef, SaveData } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  save: SaveData;
  selectedCharacter: CharacterDef;
  onlineUsername: string | null;
  isSignedIn: boolean;
  psControllerName: string | null;
  onPlay: () => void;
  onOpenLevels: () => void;
  onOpenShop: (tab: 'select' | 'shop') => void;
  onOpenOnline: () => void;
  onOpenFriends: () => void;
  onOpenHarbShaashboon: () => void;
  onOpenJafarito: () => void;
  onOpenChains: () => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
  onToggleMusic: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  save,
  selectedCharacter,
  onlineUsername,
  isSignedIn,
  psControllerName,
  onPlay,
  onOpenLevels,
  onOpenShop,
  onOpenOnline,
  onOpenFriends,
  onOpenHarbShaashboon,
  onOpenJafarito,
  onOpenChains,
  onOpenAchievements,
  onOpenSettings,
  onToggleMusic,
}) => {
  const completedCount = Object.values(save.completedLevels).filter((l) => l.completed).length;

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2.5 sm:p-5 overflow-y-auto gap-3">
      {/* Top Bar: Coins + Mode Pill + Controller + Audio/Settings */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-slate-950/90 border-2 border-amber-400/80 rounded-2xl px-3.5 py-1.5 shadow-lg">
            <div className="w-7 h-7 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center font-black">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] text-amber-200/85 font-bold leading-none">العملات</div>
              <div className="text-base font-black text-amber-300 tabular-nums leading-tight">
                {save.coins}
              </div>
            </div>
          </div>

          <button
            onClick={onOpenOnline}
            className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-black border-2 transition-transform active:scale-95 cursor-pointer shadow-lg ${
              isSignedIn && onlineUsername
                ? 'bg-emerald-950/90 border-emerald-400 text-emerald-300'
                : 'bg-slate-950/90 border-sky-400/70 text-sky-200'
            }`}
          >
            {isSignedIn && onlineUsername ? (
              <>
                <Cloud className="w-4 h-4 text-emerald-400" />
                <span>حسابي: {onlineUsername}</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-300" />
                <span>تسجيل الدخول / حسابي</span>
              </>
            )}
          </button>

          <button
            onClick={onOpenFriends}
            className="flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-black border-2 bg-slate-950/90 border-emerald-400/70 hover:border-emerald-300 text-emerald-200 transition-transform active:scale-95 cursor-pointer shadow-lg"
          >
            <Users className="w-4 h-4 text-emerald-400" />
            <span>الأصدقاء</span>
          </button>

          {psControllerName && (
            <div className="flex items-center gap-1.5 bg-indigo-950/92 border border-indigo-400 rounded-2xl px-3 py-2 text-xs font-black text-indigo-200 shadow">
              <Gamepad2 className="w-4 h-4 text-indigo-300" />
              <span>{psControllerName}</span>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <PWAInstallButton />
          <button
            onClick={onToggleMusic}
            className="w-10 h-10 rounded-2xl bg-slate-950/90 border border-slate-700 hover:border-amber-400 text-slate-100 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            title={save.settings.musicEnabled ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى'}
          >
            {save.settings.musicEnabled ? (
              <Volume2 className="w-5 h-5 text-emerald-400" />
            ) : (
              <VolumeX className="w-5 h-5 text-rose-400" />
            )}
          </button>
          <button
            onClick={onOpenAchievements}
            className="h-10 px-3 rounded-2xl bg-slate-950/90 border border-slate-700 hover:border-amber-400 text-amber-300 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            <span className="hidden sm:inline">الإنجازات</span>
          </button>
          <button
            onClick={onOpenSettings}
            className="h-10 px-3 rounded-2xl bg-slate-950/90 border border-slate-700 hover:border-amber-400 text-slate-100 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">الإعدادات</span>
          </button>
        </div>
      </div>

      {/* Main Custom Illustrated Cartoon Logo Banner (Start-Side so Hero Showcase stays visible!) */}
      <div className="flex flex-col md:flex-row items-center md:items-center justify-between gap-4 my-auto">
        <div className="pointer-events-auto max-w-md w-full bg-slate-950/84 border-3 border-amber-400/80 rounded-3xl p-4 sm:p-5 shadow-2xl relative overflow-hidden">
          {/* Illustrated Game Start Emblem + Cartoon Wordmark */}
          <div className="flex flex-col items-center text-center">
            <img
              src="/assets/aistudio/file_000000005e788211aed962dba4833f7f_ddbea088.png"
              alt="شعار شعشبون"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-amber-400 shadow-xl object-cover mb-1.5"
            />
            <svg
              viewBox="0 0 380 148"
              className="w-full max-w-[330px] h-auto drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
              aria-label="شعار لعبة شعشبون SHAASHBOON"
            >
              <defs>
                <linearGradient id="logoGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="48%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
                <linearGradient id="logoLime" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#bef264" />
                  <stop offset="55%" stopColor="#65a30d" />
                  <stop offset="100%" stopColor="#14532d" />
                </linearGradient>
              </defs>

              {/* Golden Sunburst Crown Shield */}
              <polygon
                points="190,4 202,22 222,12 214,32 234,34 218,46 190,46 162,46 146,34 166,32 158,12 178,22"
                fill="url(#logoGold)"
                stroke="#451a03"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <circle cx="190" cy="27" r="6" fill="#ef4444" stroke="#fef08a" strokeWidth="2" />

              {/* Ribbon Banner */}
              <rect
                x="44"
                y="34"
                width="292"
                height="24"
                rx="12"
                fill="#0f172a"
                stroke="#fbbf24"
                strokeWidth="2.5"
              />
              <text
                x="190"
                y="50"
                textAnchor="middle"
                fill="#fde047"
                fontSize="12"
                fontWeight="900"
                fontFamily="Cairo, sans-serif"
              >
                مغامرة المنصات الكبرى • 100 مرحلة • {CHARACTERS.length} بطلاً
              </text>

              {/* 3D Extruded Cartoon Arabic Title */}
              <text
                x="190"
                y="108"
                textAnchor="middle"
                fill="#052e16"
                fontSize="58"
                fontWeight="900"
                fontFamily="Cairo, sans-serif"
                stroke="#052e16"
                strokeWidth="12"
                strokeLinejoin="round"
              >
                شعشبون
              </text>
              <text
                x="190"
                y="104"
                textAnchor="middle"
                fill="url(#logoLime)"
                fontSize="58"
                fontWeight="900"
                fontFamily="Cairo, sans-serif"
                stroke="#fef9c3"
                strokeWidth="2.2"
                strokeLinejoin="round"
              >
                شعشبون
              </text>

              {/* Bold English Subtitle */}
              <text
                x="190"
                y="138"
                textAnchor="middle"
                fill="#451a03"
                fontSize="24"
                fontWeight="900"
                letterSpacing="4"
                fontFamily="Fredoka, sans-serif"
                stroke="#451a03"
                strokeWidth="6"
                strokeLinejoin="round"
              >
                SHAASHBOON
              </text>
              <text
                x="190"
                y="136"
                textAnchor="middle"
                fill="url(#logoGold)"
                fontSize="24"
                fontWeight="900"
                letterSpacing="4"
                fontFamily="Fredoka, sans-serif"
              >
                SHAASHBOON
              </text>
            </svg>

            <div className="mt-1 inline-flex items-center gap-2 bg-amber-500/15 border border-amber-400/50 rounded-xl px-3 py-0.5 text-[11px] font-bold text-amber-200">
              <span>تطوير:</span>
              <span className="font-black text-amber-300 tracking-wide">SHIHAB AL SIYABI</span>
            </div>
          </div>

          {/* Active Hero Summary */}
          <div className="mt-3 pt-2.5 border-t border-slate-700/80 flex items-center justify-between text-xs text-slate-200 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <CharacterAvatar
                character={selectedCharacter}
                size={40}
                className="rounded-full border-2 border-lime-400 shrink-0"
              />
              <div className="truncate">
                <div className="font-black text-emerald-300 truncate">{selectedCharacter.nameAr}</div>
                <div className="text-[11px] text-amber-300 truncate">
                  {selectedCharacter.abilityNameAr}
                </div>
              </div>
            </div>
            <div className="tabular-nums font-black text-sky-300 bg-slate-900 border border-sky-500/40 px-2.5 py-1 rounded-xl shrink-0">
              {completedCount}/100
            </div>
          </div>
        </div>

        <div className="hidden md:block flex-1" />
      </div>

      {/* Unified Bottom Action Dock */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 bg-slate-950/92 border-2 border-slate-700/80 rounded-3xl px-3.5 py-2.5 mx-auto shadow-2xl max-w-4xl">
        <button
          onClick={onPlay}
          className="flex items-center gap-2 bg-gradient-to-l from-lime-400 via-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base px-6 py-2.5 rounded-2xl shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-slate-950" />
          <span>ابدأ اللعب</span>
          <span className="text-xs bg-slate-950/20 px-2 py-0.5 rounded-lg tabular-nums">
            {save.highestUnlockedLevel}
          </span>
        </button>

        <button
          onClick={onOpenLevels}
          className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-2xl transition-transform active:scale-95 cursor-pointer"
        >
          <Grid className="w-4 h-4" />
          <span>خريطة المراحل</span>
        </button>

        <button
          onClick={() => onOpenShop('shop')}
          className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-2xl transition-transform active:scale-95 cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>المتجر ({CHARACTERS.length})</span>
        </button>

        <button
          onClick={() => onOpenShop('select')}
          className="flex items-center gap-1.5 bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs sm:text-sm px-3.5 py-2.5 rounded-2xl transition-transform active:scale-95 cursor-pointer"
        >
          <Users className="w-4 h-4" />
          <span>أبطالي</span>
        </button>

        <button
          onClick={onOpenOnline}
          className="flex items-center gap-1.5 bg-gradient-to-l from-rose-600 to-purple-600 hover:brightness-110 text-white font-black text-xs sm:text-sm px-4 py-2.5 rounded-2xl shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <Swords className="w-4 h-4" />
          <span>أونلاين (1v1 · 2v2 · زعيم)</span>
        </button>

        <button
          onClick={onOpenHarbShaashboon}
          className="flex items-center gap-1.5 bg-gradient-to-l from-amber-400 via-orange-500 to-red-600 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm px-4 py-2.5 rounded-2xl border-2 border-yellow-200/80 shadow-[0_0_20px_rgba(249,115,22,0.45)] transition-transform active:scale-95 cursor-pointer"
        >
          <Crosshair className="w-4 h-4" />
          <span>حرب شعشبون 3D</span>
        </button>

        <button
          onClick={onOpenJafarito}
          className="flex items-center gap-1.5 bg-gradient-to-l from-red-900 via-red-700 to-zinc-900 hover:brightness-125 text-red-100 font-black text-xs sm:text-sm px-4 py-2.5 rounded-2xl border-2 border-red-500/80 shadow-[0_0_20px_rgba(185,28,28,0.45)] transition-transform active:scale-95 cursor-pointer"
        >
          <Skull className="w-4 h-4 text-red-300" />
          <span>السفاح جعفريتو · SXF4</span>
        </button>

        <button
          onClick={onOpenChains}
          className="flex items-center gap-1.5 bg-gradient-to-l from-emerald-500 via-teal-600 to-cyan-700 hover:brightness-110 text-white font-black text-xs sm:text-sm px-4 py-2.5 rounded-2xl border-2 border-emerald-300/80 shadow-[0_0_20px_rgba(16,185,129,0.4)] transition-transform active:scale-95 cursor-pointer"
        >
          <Link2 className="w-4 h-4 text-emerald-100" />
          <span>سلاسل شعشبون · CHAINS</span>
        </button>
      </div>
    </div>
  );
};
