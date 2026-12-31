import React from 'react';
import { ArrowLeft, Crown, Home, Play, RotateCcw, Star } from 'lucide-react';

interface PauseModalProps {
  levelId: number;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  levelId,
  onResume,
  onRestart,
  onMainMenu,
}) => (
  <div className="absolute inset-0 bg-slate-950/85 z-40 flex items-center justify-center p-4">
    <div className="bg-slate-900 border-2 border-amber-400/60 rounded-3xl p-6 w-full max-w-sm text-center shadow-2xl space-y-4">
      <h2 className="text-2xl font-black text-amber-300">إيقاف مؤقت</h2>
      <p className="text-sm text-slate-300">المرحلة {levelId}</p>
      <div className="space-y-2.5 pt-2">
        <button
          onClick={onResume}
          className="w-full py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-slate-950" />
          متابعة اللعب
        </button>
        <button
          onClick={onRestart}
          className="w-full py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          إعادة المرحلة
        </button>
        <button
          onClick={onMainMenu}
          className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Home className="w-4 h-4" />
          القائمة الرئيسية
        </button>
      </div>
    </div>
  </div>
);

interface VictoryModalProps {
  levelId: number;
  coinsEarned: number;
  rewardCoins: number;
  stars: number;
  elapsedSec: number;
  isLevel100: boolean;
  onNextLevel: () => void;
  onReplay: () => void;
  onMainMenu: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  levelId,
  coinsEarned,
  rewardCoins,
  stars,
  elapsedSec,
  isLevel100,
  onNextLevel,
  onReplay,
  onMainMenu,
}) => (
  <div className="absolute inset-0 bg-slate-950/88 z-40 flex items-center justify-center p-4">
    <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 w-full max-w-md text-center shadow-2xl space-y-4">
      {isLevel100 ? (
        <>
          <div className="w-16 h-16 rounded-full bg-amber-400/20 border-2 border-amber-400 mx-auto flex items-center justify-center">
            <Crown className="w-9 h-9 text-amber-300" />
          </div>
          <div className="inline-block bg-amber-400 text-slate-950 font-black text-xs px-3 py-1 rounded-lg tracking-widest">
            CHAMPION 120
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-amber-300 leading-snug">
            أحسنت! لقد أكملت جميع المراحل الـ 120 بنجاح! مراحل جديدة قريباً!
          </h2>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-black text-amber-300">
            تم اجتياز المرحلة بنجاح! (المرحلة {levelId})
          </h2>
          <div className="flex justify-center gap-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-8 h-8 ${
                  s <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                }`}
              />
            ))}
          </div>
        </>
      )}

      <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-slate-400">عملات المرحلة</div>
          <div className="text-base font-black text-amber-300 tabular-nums">+{coinsEarned}</div>
        </div>
        <div>
          <div className="text-slate-400">مكافأة الفوز</div>
          <div className="text-base font-black text-emerald-300 tabular-nums">+{rewardCoins}</div>
        </div>
        <div>
          <div className="text-slate-400">الزمن</div>
          <div className="text-base font-black text-sky-300 tabular-nums">{elapsedSec}s</div>
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        {!isLevel100 && (
          <button
            onClick={onNextLevel}
            className="w-full py-3 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>المرحلة التالية ({levelId + 1})</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={onReplay}
            className="py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            إعادة اللعب
          </button>
          <button
            onClick={onMainMenu}
            className="py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            القائمة
          </button>
        </div>
      </div>
    </div>
  </div>
);

interface GameOverModalProps {
  levelId: number;
  onRetry: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  levelId,
  onRetry,
  onMainMenu,
}) => (
  <div className="absolute inset-0 bg-slate-950/88 z-40 flex items-center justify-center p-4">
    <div className="bg-slate-900 border-2 border-rose-500/70 rounded-3xl p-6 w-full max-w-sm text-center shadow-2xl space-y-4">
      <h2 className="text-2xl font-black text-rose-400">سقط شعشبون!</h2>
      <p className="text-sm text-slate-300">لا تستسلم — حاول مجدداً في المرحلة {levelId}</p>
      <div className="space-y-2.5 pt-1">
        <button
          onClick={onRetry}
          className="w-full py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-5 h-5" />
          إعادة المحاولة
        </button>
        <button
          onClick={onMainMenu}
          className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Home className="w-4 h-4" />
          القائمة الرئيسية
        </button>
      </div>
    </div>
  </div>
);
