import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Clapperboard,
  Cloud,
  Coins,
  Crosshair,
  Gamepad2,
  Gift,
  Grid,
  Heart,
  Link2,
  Play,
  Settings,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Video,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { CHARACTERS } from '../game/characters/characterRegistry';
import { createDailyChallengeState, getTodayDateKey } from '../game/systems/saveSystem';
import { CharacterDef, SaveData } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';
import { PWAInstallButton } from './PWAInstallButton';

const SHAASHBOON_LOGO_IMAGE = '/assets/aistudio/1000087991_88f8d715.jpg';

interface TitleOverlayProps {
  save: SaveData;
  selectedCharacter: CharacterDef;
  onlineUsername: string | null;
  isSignedIn: boolean;
  psControllerName: string | null;
  onPlay: () => void;
  onWatchIntro: () => void;
  onOpenLevels: () => void;
  onOpenShop: (tab: 'select' | 'shop') => void;
  onOpenOnline: () => void;
  onOpenFriends: () => void;
  onOpenHarbShaashboon: () => void;
  onOpenJafarito: () => void;
  onOpenChains: () => void;
  onOpenDimensions: () => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onToggleMusic: () => void;
  onClaimDailyChest: () => number | null;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  save,
  selectedCharacter,
  onlineUsername,
  isSignedIn,
  psControllerName,
  onPlay,
  onWatchIntro,
  onOpenLevels,
  onOpenShop,
  onOpenOnline,
  onOpenFriends,
  onOpenHarbShaashboon,
  onOpenJafarito,
  onOpenChains,
  onOpenDimensions,
  onOpenAchievements,
  onOpenSettings,
  onOpenCredits,
  onToggleMusic,
  onClaimDailyChest,
}) => {
  const [showGamePicker, setShowGamePicker] = useState(false);
  const [showDailyChestModal, setShowDailyChestModal] = useState(false);
  const [claimedReward, setClaimedReward] = useState<number | null>(null);

  useEffect(() => {
    if (!showGamePicker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        setShowGamePicker(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showGamePicker]);

  const completedCount = Object.values(save.completedLevels).filter((l) => l.completed).length;
  const today = getTodayDateKey();
  const daily =
    save.dailyChallenge && save.dailyChallenge.dateKey === today
      ? save.dailyChallenge
      : createDailyChallengeState(today);
  const dailyPct = Math.min(
    100,
    Math.round(((daily.progressCoins || 0) / Math.max(1, daily.targetCoins || 150)) * 100)
  );
  const chestReadyToClaim = daily.completed && !daily.claimedChest;

  const handleOpenChest = () => {
    const reward = onClaimDailyChest();
    if (reward !== null) {
      setClaimedReward(reward);
    }
  };

  return (
    <div
      className="absolute inset-0 pointer-events-none flex flex-col justify-between overflow-hidden"
      dir="rtl"
    >
      {/* Atmospheric Edge Scrims framing the live 2.5D hero canvas without hiding it */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(270deg, rgba(2,6,23,0.86) 0%, rgba(2,6,23,0.46) 44%, rgba(2,6,23,0.08) 76%, rgba(2,6,23,0.28) 100%), linear-gradient(180deg, rgba(2,6,23,0.7) 0%, rgba(2,6,23,0.04) 38%, rgba(2,6,23,0.06) 68%, rgba(2,6,23,0.72) 100%)',
        }}
      />

      <div className="relative z-10 flex flex-col justify-between h-full p-3 sm:p-4 lg:px-7 lg:py-5 gap-2 max-w-[1440px] w-full mx-auto">
        {/* TOP BAR: Horizontal Widescreen 3-Zone Header */}
        <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          {/* Zone 1: Custom User Logo Image ONLY inside Logo Badge + Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl overflow-hidden border border-amber-400/75 shadow-[0_0_20px_rgba(251,191,36,0.25)] shrink-0 bg-zinc-950">
              <img
                src={SHAASHBOON_LOGO_IMAGE}
                alt="شعار شعشبون"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="leading-tight">
              <div className="text-sm sm:text-base font-black tracking-tight text-white whitespace-nowrap">
                شعشبون <span className="text-amber-300 font-bold text-xs sm:text-sm">SHASHBOON</span>
              </div>
              <div className="text-[10px] sm:text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                تطوير شهاب السيابي
              </div>
            </div>
          </div>

          {/* Zone 2: Primary Hub Navigation Strip */}
          <nav className="flex items-center gap-1 bg-slate-950/75 backdrop-blur-md border border-white/12 rounded-2xl p-1 shadow-xl overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={onOpenLevels}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl hover:bg-white/10 text-slate-100 hover:text-sky-200 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Grid className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>المراحل ({completedCount}/120)</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShop('shop')}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl hover:bg-white/10 text-slate-100 hover:text-emerald-200 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>الشخصيات ({CHARACTERS.length})</span>
            </button>
            <button
              type="button"
              onClick={onOpenFriends}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl hover:bg-white/10 text-slate-100 hover:text-emerald-200 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>الأصدقاء</span>
            </button>
            <button
              type="button"
              onClick={onOpenAchievements}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl hover:bg-white/10 text-slate-100 hover:text-amber-200 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">الإنجازات</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl hover:bg-white/10 text-slate-100 font-bold text-[11px] sm:text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="hidden sm:inline">الإعدادات</span>
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={save.settings.musicEnabled ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى'}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl hover:bg-white/10 text-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {save.settings.musicEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-rose-400" />
              )}
            </button>
          </nav>

          {/* Zone 3: Player Economy, Daily Chest & Account */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
            <div className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-slate-950/75 backdrop-blur-md border border-amber-400/35 flex items-center gap-1.5 shadow-lg">
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
              <span className="text-xs sm:text-sm font-black text-amber-300 tabular-nums">{save.coins}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                setClaimedReward(null);
                setShowDailyChestModal(true);
              }}
              className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black border backdrop-blur-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-lg ${
                chestReadyToClaim
                  ? 'bg-amber-400 border-amber-200 text-slate-950'
                  : 'bg-slate-950/75 border-amber-400/35 hover:border-amber-300 text-amber-200'
              }`}
            >
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                {chestReadyToClaim
                  ? 'افتح الصندوق!'
                  : `التحدي ${daily.progressCoins}/${daily.targetCoins}`}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenOnline}
              className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black border backdrop-blur-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-lg ${
                isSignedIn && onlineUsername
                  ? 'bg-emerald-950/75 border-emerald-400/45 text-emerald-200'
                  : 'bg-slate-950/75 border-sky-400/40 hover:border-sky-300 text-sky-200'
              }`}
            >
              {isSignedIn && onlineUsername ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="max-w-[100px] truncate">{onlineUsername}</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>تسجيل الدخول</span>
                </>
              )}
            </button>

            <PWAInstallButton />

            {psControllerName && (
              <div className="hidden xl:flex items-center gap-1.5 h-9 px-3 rounded-xl bg-indigo-950/80 border border-indigo-400/45 text-xs font-black text-indigo-200 whitespace-nowrap">
                <Gamepad2 className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                <span className="max-w-[120px] truncate">{psControllerName}</span>
              </div>
            )}
          </div>
        </header>

        {/* CENTER STAGE: Horizontal Widescreen Hero Showcase + Play & Watch Intro */}
        <main className="flex-1 min-h-0 flex items-center justify-between gap-6 py-1">
          <section className="pointer-events-auto max-w-xl w-full space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-sm font-bold text-amber-200/90">
              <span>5 ألعاب في عالم واحد</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">120 مرحلة</span>
              <span aria-hidden="true">·</span>
              <span>فردي وجماعي</span>
            </div>

            <div className="space-y-1.5">
              <h1
                className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-50 via-amber-300 to-orange-500 drop-shadow-[0_6px_28px_rgba(245,158,11,0.38)] leading-[1.05]"
                style={{ textWrap: 'balance' }}
              >
                شعشبون
              </h1>
              <p className="text-[11px] sm:text-sm font-semibold text-slate-200/90 max-w-md leading-relaxed">
                اضغط على بدء اللعبة لاختيار مغامرتك: شعشبون العادية، حرب شعشبون 3D، سلاسل شعشبون، السفاح جعفريتو، أو الباكرومز: نسخة شعشبون.
              </p>
            </div>

            {/* Active Hero Strip */}
            <button
              type="button"
              onClick={() => onOpenShop('select')}
              className="w-full sm:w-auto min-w-[250px] flex items-center justify-between gap-4 bg-slate-950/75 backdrop-blur-md hover:bg-slate-900/85 border border-white/15 hover:border-amber-400/50 rounded-2xl px-3.5 py-2.5 text-right transition-all cursor-pointer shadow-xl"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CharacterAvatar
                  character={selectedCharacter}
                  size={42}
                  className="rounded-xl border border-amber-400/60 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-slate-400">البطل المختار</div>
                  <div className="text-xs sm:text-sm font-black text-white truncate">
                    {selectedCharacter.nameAr}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold text-lime-300 truncate">
                    {selectedCharacter.abilityNameAr}
                  </div>
                </div>
              </div>
              <span className="text-xs font-black text-amber-300 flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>تبديل</span>
                <ChevronLeft className="w-4 h-4" />
              </span>
            </button>

            {/* Primary Horizontal Action Bar */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-0.5">
              <button
                type="button"
                onClick={() => setShowGamePicker(true)}
                className="h-11 sm:h-13 px-6 sm:px-8 rounded-2xl bg-gradient-to-l from-amber-400 via-amber-300 to-lime-300 hover:brightness-105 text-slate-950 font-black text-sm sm:text-lg flex items-center gap-2 shadow-[0_12px_32px_rgba(251,191,36,0.38)] transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-slate-950 shrink-0" />
                <span>العب الآن</span>
              </button>

              <button
                type="button"
                onClick={onWatchIntro}
                className="h-11 sm:h-13 px-4 sm:px-6 rounded-2xl bg-slate-950/85 backdrop-blur-md hover:bg-slate-900 border border-amber-400/60 hover:border-amber-300 text-amber-100 font-black text-xs sm:text-base flex items-center gap-2 shadow-[0_10px_28px_rgba(0,0,0,0.5)] transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-400/20 border border-amber-400/45 flex items-center justify-center shrink-0">
                  <Clapperboard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                </span>
                <span>شاهد المقدمة</span>
              </button>

              <button
                type="button"
                onClick={onOpenOnline}
                className="h-11 sm:h-12 px-4 rounded-2xl bg-slate-950/70 backdrop-blur-md hover:bg-slate-900 border border-rose-400/40 hover:border-rose-300 text-rose-200 font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                <span>ساحة الزعماء أونلاين</span>
              </button>

              <button
                type="button"
                onClick={onOpenCredits}
                className="h-11 sm:h-12 px-4 rounded-2xl bg-slate-950/80 backdrop-blur-md hover:bg-slate-900 border border-emerald-400/45 hover:border-amber-300 text-emerald-100 hover:text-amber-100 font-black text-xs sm:text-sm flex items-center gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.4)] transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Heart className="w-4 h-4 text-amber-300 fill-amber-300/20 shrink-0" />
                <span>شكر وتقدير</span>
              </button>
            </div>
          </section>

          {/* Left/Open stage keeping live 2.5D hero canvas unobstructed */}
          <div className="hidden md:block flex-1" aria-hidden="true" />
        </main>

        {/* Minimal Quiet Bottom Footer */}
        <footer className="pointer-events-none flex items-center justify-between text-[10px] sm:text-[11px] font-semibold text-slate-400/90 shrink-0">
          <span>SHAASHBOON · SHIHAB AL SIYABI</span>
          <span className="tabular-nums">المرحلة {save.highestUnlockedLevel} / 120</span>
        </footer>
      </div>

      {/* 4-Game Selection Modal triggered when clicking "العب الآن" */}
      {showGamePicker && (
        <div
          onClick={() => setShowGamePicker(false)}
          className="pointer-events-auto fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-950/95 border border-white/15 rounded-3xl p-4 sm:p-6 w-full max-w-2xl shadow-2xl space-y-4 max-h-[92%] overflow-y-auto game-scroll"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-2xl font-black text-white">اختر اللعبة</h2>
                <p className="text-xs sm:text-sm font-semibold text-slate-400 mt-0.5">
                  اختر أي لعبة من ألعاب شعشبون الخمس للبدء فوراً
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setShowGamePicker(false)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/12 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Option 1: شعشبون العادية 2.5D */}
              <button
                type="button"
                onClick={() => {
                  setShowGamePicker(false);
                  onPlay();
                }}
                className="group text-right bg-slate-900/80 hover:bg-slate-900 border border-white/12 hover:border-lime-400/70 rounded-2xl p-4 shadow-lg transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="w-full h-0.5 rounded-full bg-gradient-to-l from-lime-400 to-emerald-500 opacity-85" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-lime-300">
                      اللعبة العادية · 2.5D المنصات
                    </div>
                    <h3 className="text-lg font-black text-white">شعشبون</h3>
                    <p className="text-xs font-medium text-slate-400">
                      10 عوالم ومغامرات فردية وجماعية عبر 120 مرحلة
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-lime-400/15 border border-lime-400/40 flex items-center justify-center shrink-0 group-hover:bg-lime-400/25 transition-colors">
                    <Play className="w-5 h-5 text-lime-300 fill-lime-300" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 pt-2 border-t border-white/10">
                  <span className="tabular-nums text-lime-300">
                    المرحلة {save.highestUnlockedLevel} / 120
                  </span>
                  <span className="text-white group-hover:text-lime-200 flex items-center gap-1">
                    <span>دخول</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>

              {/* Option 2: حرب شعشبون 3D */}
              <button
                type="button"
                onClick={() => {
                  setShowGamePicker(false);
                  onOpenHarbShaashboon();
                }}
                className="group text-right bg-slate-900/80 hover:bg-slate-900 border border-white/12 hover:border-amber-400/70 rounded-2xl p-4 shadow-lg transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="w-full h-0.5 rounded-full bg-gradient-to-l from-amber-400 to-orange-500 opacity-85" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-amber-300">
                      تصويب وقتال 3D تكتيكي
                    </div>
                    <h3 className="text-lg font-black text-white">حرب شعشبون 3D</h3>
                    <p className="text-xs font-medium text-slate-400">
                      ساحات قتال 3D وأسلحة مطورة وأطوار فرق وبقاء
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0 group-hover:bg-amber-400/25 transition-colors">
                    <Crosshair className="w-5 h-5 text-amber-300" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 pt-2 border-t border-white/10">
                  <span className="tabular-nums text-amber-300">
                    المستوى {save.fpsProfile?.level ?? 1} · {save.fpsProfile?.kills ?? 0} قتلى
                  </span>
                  <span className="text-white group-hover:text-amber-200 flex items-center gap-1">
                    <span>دخول</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>

              {/* Option 3: سلاسل شعشبون 3D */}
              <button
                type="button"
                onClick={() => {
                  setShowGamePicker(false);
                  onOpenChains();
                }}
                className="group text-right bg-slate-900/80 hover:bg-slate-900 border border-white/12 hover:border-emerald-400/70 rounded-2xl p-4 shadow-lg transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="w-full h-0.5 rounded-full bg-gradient-to-l from-emerald-400 to-teal-500 opacity-85" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-emerald-300">
                      مغامرة وتسلق 3D · 7 عوالم
                    </div>
                    <h3 className="text-lg font-black text-white">سلاسل شعشبون</h3>
                    <p className="text-xs font-medium text-slate-400">
                      تحدي السلاسل المعلقة والجسور والآثار حتى القمة
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-emerald-400/15 border border-emerald-400/40 flex items-center justify-center shrink-0 group-hover:bg-emerald-400/25 transition-colors">
                    <Link2 className="w-5 h-5 text-emerald-300" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 pt-2 border-t border-white/10">
                  <span className="text-emerald-300">تعاونية وفردية بالسلاسل</span>
                  <span className="text-white group-hover:text-emerald-200 flex items-center gap-1">
                    <span>دخول</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>

              {/* Option 4: السفاح جعفريتو 3D */}
              <button
                type="button"
                onClick={() => {
                  setShowGamePicker(false);
                  onOpenJafarito();
                }}
                className="group text-right bg-slate-900/80 hover:bg-slate-900 border border-white/12 hover:border-rose-500/70 rounded-2xl p-4 shadow-lg transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="w-full h-0.5 rounded-full bg-gradient-to-l from-rose-500 to-red-600 opacity-85" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-rose-400">
                      رعب ومطاردة 3D · SXF4
                    </div>
                    <h3 className="text-lg font-black text-white">السفاح جعفريتو</h3>
                    <p className="text-xs font-medium text-slate-400">
                      الهروب من القصر المسكون عبر 6 فصول و3 نهايات
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center shrink-0 group-hover:bg-rose-500/25 transition-colors">
                    <Skull className="w-5 h-5 text-rose-300" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 pt-2 border-t border-white/10">
                  <span className="text-rose-300">6 فصول · 3 نهايات</span>
                  <span className="text-white group-hover:text-rose-200 flex items-center gap-1">
                    <span>دخول</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>

              {/* Option 5: BACKROOMS: SHAASHBOON EDITION */}
              <button
                type="button"
                onClick={() => {
                  setShowGamePicker(false);
                  onOpenDimensions();
                }}
                className="sm:col-span-2 group text-right bg-zinc-950/95 hover:bg-zinc-900 border border-amber-400/45 hover:border-amber-300 rounded-2xl p-4 shadow-lg transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="w-full h-0.5 rounded-full bg-gradient-to-l from-amber-300 via-yellow-500 to-red-500 opacity-90" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-amber-300 flex items-center gap-2 flex-wrap">
                      <span>رعب ونجاة وكوميديا Bodycam 3D · 2–12 لاعباً</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[9px] font-mono text-amber-200 tracking-wider">
                        BACKROOMS: SHAASHBOON EDITION
                      </span>
                    </div>
                    <h3 className="text-lg font-black text-amber-50">
                      الباكرومز: نسخة شعشبون
                    </h3>
                    <p className="text-xs font-medium text-zinc-300">
                      24 مستوى باكرومز أصلي (Level 0, 37, Fun, !, -1…) · 10 كيانات بذكاء متباين · 10 تشوهات جسدية و20 إيموت · وضع شبح بمقالب مضحكة
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/45 flex items-center justify-center shrink-0 group-hover:bg-amber-400/25 transition-colors">
                    <Video className="w-5 h-5 text-amber-300" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-zinc-300 pt-2 border-t border-amber-500/15">
                  <span className="text-amber-300">استكشاف حر بلا مهمات · 2–12 لاعباً · صوت مكاني</span>
                  <span className="text-white group-hover:text-amber-200 flex items-center gap-1">
                    <span>دخول الباكرومز</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Challenge & Prize Chest Modal */}
      {showDailyChestModal && (
        <div className="pointer-events-auto fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950/95 backdrop-blur-xl border border-amber-400/50 rounded-3xl p-5 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-300 font-black text-base">
                <Gift className="w-5 h-5" />
                <span>التحدي اليومي وصندوق الجوائز</span>
              </div>
              <button
                type="button"
                onClick={() => setShowDailyChestModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-900 border border-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="text-slate-200">اجمع {daily.targetCoins} عملة اليوم</span>
                <span className="text-amber-300 tabular-nums">
                  {daily.progressCoins} / {daily.targetCoins}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-l from-amber-300 to-orange-500 transition-all duration-300"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
              <p className="text-[11px] font-bold text-slate-400 leading-relaxed">
                العب مراحل شعشبون 2.5D أو مباريات حرب شعشبون لملء عداد التحدي وفتح صندوق الجوائز اليومي.
              </p>
            </div>

            {claimedReward !== null ? (
              <div className="bg-emerald-950/75 border border-emerald-400/60 rounded-2xl p-4 text-center space-y-1">
                <Sparkles className="w-8 h-8 text-amber-300 mx-auto" />
                <div className="text-base font-black text-emerald-200">
                  تم فتح صندوق الجوائز!
                </div>
                <div className="text-xl font-black text-amber-300 tabular-nums">
                  +{claimedReward} عملة ذهبية
                </div>
              </div>
            ) : daily.claimedChest ? (
              <div className="bg-slate-900/80 border border-white/10 rounded-2xl py-3 px-4 text-center text-xs font-black text-emerald-300">
                تم استلام جائزة صندوق اليوم · الصناديق المفتوحة: {save.prizeChestsOpened ?? 0}
              </div>
            ) : chestReadyToClaim ? (
              <button
                type="button"
                onClick={handleOpenChest}
                className="w-full py-3 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Gift className="w-5 h-5" />
                <span>افتح صندوق الجوائز الآن</span>
              </button>
            ) : (
              <div className="bg-slate-900/80 border border-white/10 rounded-2xl py-3 px-4 text-center text-xs font-bold text-slate-300">
                متبقي {Math.max(0, (daily.targetCoins ?? 150) - (daily.progressCoins ?? 0))} عملة لفتح الصندوق · المفتوحة: {save.prizeChestsOpened ?? 0}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
