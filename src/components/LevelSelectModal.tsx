import React, { useState } from 'react';
import { Crown, Lock, MapPin, Play, Star, X } from 'lucide-react';
import { SaveData, WorldBiome } from '../game/types';
import { WORLD_ORDER, WORLD_THEMES } from '../game/worlds/worldThemes';

interface LevelSelectModalProps {
  save: SaveData;
  onSelectLevel: (levelId: number) => void;
  onClose: () => void;
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  save,
  onSelectLevel,
  onClose,
}) => {
  const initialWorld =
    WORLD_ORDER.find((w) => {
      const [a, b] = WORLD_THEMES[w].levelRange;
      return save.highestUnlockedLevel >= a && save.highestUnlockedLevel <= b;
    }) ?? 'forest';

  const [activeWorld, setActiveWorld] = useState<WorldBiome>(initialWorld);
  const theme = WORLD_THEMES[activeWorld];
  const [minLvl, maxLvl] = theme.levelRange;

  const levelsInWorld: number[] = [];
  for (let i = minLvl; i <= maxLvl; i++) {
    levelsInWorld.push(i);
  }

  const completedTotal = Object.values(save.completedLevels).filter((l) => l.completed).length;
  const totalStars = Object.values(save.completedLevels).reduce((acc, l) => acc + (l.stars || 0), 0);

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/60 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-amber-300">
              خريطة المغامرة والمراحل (1 – 120)
            </h2>
            <p className="text-xs text-slate-400">
              10 عوالم متتابعة · زعيم ضخم في نهاية كل عالم · التقدم يُفتح تلقائياً عند الفوز
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="bg-slate-950 border border-amber-400/40 rounded-xl px-3 py-1.5 text-xs font-black text-amber-300 tabular-nums flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>{totalStars} / 360</span>
            </div>
            <button
              onClick={() => onSelectLevel(save.highestUnlockedLevel)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-l from-lime-400 to-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              <span>متابعة (مرحلة {save.highestUnlockedLevel})</span>
            </button>
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 10 World Tabs */}
        <div className="flex items-center gap-2 px-5 py-3 overflow-x-auto border-b border-slate-800 game-scroll">
          {WORLD_ORDER.map((w, idx) => {
            const wt = WORLD_THEMES[w];
            const isSelected = w === activeWorld;
            const isWorldReached = save.highestUnlockedLevel >= wt.levelRange[0];
            return (
              <button
                key={w}
                onClick={() => setActiveWorld(w)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                  isSelected
                    ? `bg-gradient-to-l ${wt.badgeGradient} text-white border-white/70 shadow-lg`
                    : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                <span className="opacity-75 ml-1">#{idx + 1}</span>
                <span>{wt.nameAr}</span>
                <span className="mr-1.5 opacity-85 tabular-nums">
                  ({wt.levelRange[0]}–{wt.levelRange[1]})
                </span>
                {!isWorldReached && <Lock className="w-3 h-3 inline mr-1 opacity-70" />}
              </button>
            );
          })}
        </div>

        {/* World Description Banner */}
        <div className="px-5 py-2.5 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm border-b border-slate-800/80">
          <span className="text-slate-200 font-semibold">{theme.descriptionAr}</span>
          <span className="text-emerald-300 font-bold tabular-nums">
            المراحل المكتملة: {completedTotal} / 120
          </span>
        </div>

        {/* Adventure Progression Path Nodes */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5 game-scroll">
          {levelsInWorld.map((lvl) => {
            const unlocked = lvl <= save.highestUnlockedLevel;
            const isCurrent = lvl === save.highestUnlockedLevel;
            const isBossStage = lvl % 10 === 0;
            const result = save.completedLevels[lvl];

            return (
              <button
                key={lvl}
                disabled={!unlocked}
                onClick={() => onSelectLevel(lvl)}
                className={`relative rounded-2xl p-3 border-2 flex flex-col items-center justify-between min-h-[116px] transition-transform ${
                  isCurrent
                    ? 'bg-gradient-to-b from-amber-500/25 to-slate-800 border-amber-400 shadow-lg hover:scale-[1.03] cursor-pointer'
                    : unlocked
                      ? 'bg-slate-800/90 border-slate-600 hover:border-lime-400 active:scale-95 cursor-pointer'
                      : 'bg-slate-950/75 border-slate-800 opacity-55 cursor-not-allowed'
                }`}
              >
                <div
                  className={`w-full h-2 rounded-full bg-gradient-to-l ${theme.badgeGradient} mb-1.5`}
                />

                {isBossStage && (
                  <div className="absolute -top-2.5 left-2 bg-rose-600 border border-amber-300 text-white text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 shadow">
                    <Crown className="w-3 h-3 text-amber-300" />
                    <span>زعيم</span>
                  </div>
                )}

                {isCurrent && (
                  <div className="absolute -top-2.5 right-2 bg-lime-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-0.5 shadow">
                    <MapPin className="w-3 h-3" />
                    <span>أنت هنا</span>
                  </div>
                )}

                <div className="text-2xl font-black text-white tabular-nums">{lvl}</div>

                {unlocked ? (
                  result?.completed ? (
                    <div className="flex flex-col items-center mt-1">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= result.stars
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-slate-600'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-emerald-300 font-bold mt-0.5 tabular-nums">
                        {result.bestCoins} عملة
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] font-black text-amber-300 flex items-center gap-1 mt-1">
                      <Play className="w-3 h-3 fill-amber-300" />
                      العب
                    </span>
                  )
                ) : (
                  <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                    <Lock className="w-3.5 h-3.5" />
                    مقفلة
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
