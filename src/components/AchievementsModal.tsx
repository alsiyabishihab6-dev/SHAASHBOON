import React from 'react';
import { Award, CheckCircle2, Coins, Compass, Crown, Flame, Star, Trophy, X } from 'lucide-react';
import { ACHIEVEMENTS } from '../game/systems/saveSystem';
import { SaveData } from '../game/types';

interface AchievementsModalProps {
  save: SaveData;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({ save, onClose }) => {
  const unlockedCount = ACHIEVEMENTS.filter((a) => save.achievements[a.id]).length;

  const renderIcon = (icon: string, unlocked: boolean) => {
    const cls = `w-6 h-6 ${unlocked ? 'text-amber-300' : 'text-slate-500'}`;
    switch (icon) {
      case 'coins':
        return <Coins className={cls} />;
      case 'star':
        return <Star className={cls} />;
      case 'flame':
        return <Flame className={cls} />;
      case 'crown':
        return <Crown className={cls} />;
      case 'compass':
        return <Compass className={cls} />;
      default:
        return <Trophy className={cls} />;
    }
  };

  return (
    <div className="absolute inset-0 bg-slate-950/90 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/50 rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Award className="w-6 h-6 text-amber-400" />
            <div>
              <h2 className="text-xl font-black text-amber-300">الإنجازات</h2>
              <p className="text-xs text-slate-400 tabular-nums">
                مكتمل {unlockedCount} من {ACHIEVEMENTS.length}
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

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 game-scroll">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = Boolean(save.achievements[ach.id]);
            return (
              <div
                key={ach.id}
                className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                  unlocked
                    ? 'bg-slate-800/90 border-amber-400/60'
                    : 'bg-slate-950/70 border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                      unlocked ? 'bg-amber-400/20 border border-amber-400/50' : 'bg-slate-900'
                    }`}
                  >
                    {renderIcon(ach.icon, unlocked)}
                  </div>
                  <div>
                    <h3 className="font-black text-white text-sm sm:text-base flex items-center gap-1.5">
                      <span>{ach.titleAr}</span>
                      {unlocked && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">{ach.descAr}</p>
                  </div>
                </div>
                <div className="shrink-0 bg-slate-950 border border-amber-400/40 rounded-xl px-3 py-1.5 text-xs font-black text-amber-300 tabular-nums">
                  +{ach.rewardCoins} عملة
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
