import React, { useState } from 'react';
import { Check, Coins, Lock, Pencil, Plus, ShoppingBag, Sparkles, Trash2, Users, X, Zap } from 'lucide-react';
import { CHARACTERS } from '../game/characters/characterRegistry';
import { CharacterDef, SaveData } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface ShopModalProps {
  save: SaveData;
  initialTab: 'select' | 'shop';
  onSelectCharacter: (charId: string) => void;
  onBuyCharacter: (charId: string) => void;
  onOpenCreator: () => void;
  onEditCustomCharacter?: (charDef: CharacterDef) => void;
  onDeleteCustomCharacter?: (charId: string) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  save,
  initialTab,
  onSelectCharacter,
  onBuyCharacter,
  onOpenCreator,
  onEditCustomCharacter,
  onDeleteCustomCharacter,
  onClose,
}) => {
  const [tab, setTab] = useState<'select' | 'shop'>(initialTab);

  const displayedCharacters =
    tab === 'select'
      ? CHARACTERS.filter((ch) => save.purchasedCharacters.includes(ch.id))
      : CHARACTERS;

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/60 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-amber-300">
              {tab === 'shop' ? `متجر الشخصيات والقدرات (${CHARACTERS.length} بطلاً)` : 'اختيار البطل النشط'}
            </h2>
            <p className="text-xs text-slate-400">
              كل شخصية تمتلك قدرة قتالية فريدة — أو اصنع شخصيتك الخاصة من الخانة المظلمة في النهاية!
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="bg-slate-950 border border-amber-400/60 rounded-xl px-3.5 py-1.5 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-black text-amber-300 tabular-nums">{save.coins}</span>
            </div>
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 bg-slate-950/70 border-b border-slate-800">
          <button
            onClick={() => setTab('shop')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer ${
              tab === 'shop'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>جميع الشخصيات والمتجر ({CHARACTERS.length})</span>
          </button>
          <button
            onClick={() => setTab('select')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer ${
              tab === 'select'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>شخصياتي المملوكة ({save.purchasedCharacters.length})</span>
          </button>
        </div>

        {/* Character Cards */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 game-scroll">
          {displayedCharacters.map((ch) => {
            const isOwned = save.purchasedCharacters.includes(ch.id);
            const isSelected = save.selectedCharacterId === ch.id;
            const fpsLevel = save.fpsProfile?.level ?? 1;
            const fpsReq = ch.fpsUnlockLevel ?? 0;
            const isMilestoneLocked = fpsReq > 0 && fpsLevel < fpsReq;
            const isLevelUnlocked = !isMilestoneLocked && save.highestUnlockedLevel >= ch.unlockLevel;
            const canAfford = save.coins >= ch.price;

            return (
              <div
                key={ch.id}
                className={`rounded-2xl p-4 border-2 flex flex-col justify-between transition-all ${
                  isSelected
                    ? 'bg-slate-800 border-emerald-400 shadow-lg'
                    : fpsReq > 0
                    ? 'bg-gradient-to-br from-amber-950/55 via-slate-950 to-orange-950/35 border-amber-400/75'
                    : ch.isCustom
                    ? 'bg-gradient-to-br from-purple-950/60 to-slate-950 border-purple-500/60'
                    : 'bg-slate-950/80 border-slate-700'
                }`}
              >
                <div>
                  {/* Orientation-Matched Centered Face Portrait + Name */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <CharacterAvatar
                        character={ch}
                        size={68}
                        variant="full"
                        className="rounded-2xl border-2 border-amber-400/80 shrink-0 shadow bg-slate-900"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-base sm:text-lg font-black text-white truncate">
                            {ch.nameAr}
                          </h3>
                          {isSelected && (
                            <span className="text-[10px] bg-emerald-500 text-slate-950 font-black px-2 py-0.5 rounded-md shrink-0">
                              مختار
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate">{ch.titleAr}</p>
                      </div>
                    </div>
                    {ch.isCustom && (
                      <div className="flex items-center gap-1 shrink-0">
                        {onEditCustomCharacter && (
                          <button
                            type="button"
                            onClick={() => onEditCustomCharacter(ch)}
                            title="تعديل الشخصية المخصصة"
                            className="w-8 h-8 rounded-lg bg-purple-950/80 hover:bg-purple-700 text-purple-200 flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {onDeleteCustomCharacter && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomCharacter(ch.id)}
                            title="حذف الشخصية المخصصة"
                            className="w-8 h-8 rounded-lg bg-rose-950/70 hover:bg-rose-800 text-rose-300 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Special Ability */}
                  <div className="mt-3 bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                      <span>{ch.abilityNameAr}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                      {ch.abilityDescAr}
                    </p>
                  </div>

                  {/* Stats */}
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>السرعة: {Math.round(ch.speedMultiplier * 100)}%</span>
                    <span>القفز: {Math.round(ch.jumpMultiplier * 100)}%</span>
                    <span>
                      {ch.isCustom
                        ? 'بطل مخصص'
                        : fpsReq > 0
                        ? `مكافأة Lv.${fpsReq}`
                        : `فتح: مرحلة ${ch.unlockLevel}`}
                    </span>
                  </div>
                </div>

                {/* Action Button */}
                <div className="mt-4">
                  {isOwned ? (
                    <button
                      onClick={() => onSelectCharacter(ch.id)}
                      disabled={isSelected}
                      className={`w-full py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-1.5 ${
                        isSelected
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 cursor-default'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 active:scale-95 cursor-pointer'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>{isSelected ? 'الشخصية النشطة' : 'اختيار الشخصية'}</span>
                    </button>
                  ) : isMilestoneLocked ? (
                    <div className="w-full py-2.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5">
                      <Lock className="w-4 h-4 text-amber-400" />
                      <span>سكن أسطوري — يُفتح مجاناً عند مستوى {fpsReq} (حالي: {fpsLevel})</span>
                    </div>
                  ) : !isLevelUnlocked ? (
                    <div className="w-full py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-400 font-bold text-xs flex items-center justify-center gap-1.5">
                      <Lock className="w-4 h-4" />
                      <span>مقفلة — تتطلب الوصول للمرحلة {ch.unlockLevel}</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => onBuyCharacter(ch.id)}
                      disabled={!canAfford}
                      className={`w-full py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 ${
                        canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer active:scale-95'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-4 h-4" />
                      <span>شراء مقابل {ch.price} عملة</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Last Dark Mystery Card: Create Custom Character */}
          <button
            type="button"
            onClick={onOpenCreator}
            className="rounded-2xl p-5 border-2 border-dashed border-purple-500/70 bg-gradient-to-br from-slate-950 via-purple-950/50 to-black hover:border-amber-400 hover:shadow-[0_0_32px_rgba(168,85,247,0.35)] flex flex-col items-center justify-center text-center min-h-[250px] transition-all group cursor-pointer"
          >
            <div className="relative w-16 h-16 rounded-2xl bg-slate-950 border-2 border-purple-400/60 flex items-center justify-center mb-3 shadow-inner group-hover:scale-110 transition-transform">
              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center">
                <Plus className="w-5 h-5 text-purple-300" />
              </div>
              <Sparkles className="w-4 h-4 text-amber-300 absolute -top-2 -right-2" />
            </div>
            <h3 className="text-lg font-black text-purple-200 group-hover:text-amber-300 transition-colors">
              شخصية سرية — إنشاء شخصية
            </h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-[230px]">
              افتح الورشة المظلمة لرفع صورتك وقص الرأس، تلوين الملابس، وتحديد السرعة والقفز وجميع الطاقات الخارقة!
            </p>
            <span className="mt-4 px-4 py-1.5 rounded-xl bg-purple-600 group-hover:bg-amber-400 text-white group-hover:text-slate-950 text-xs font-black transition-colors">
              صمّم شخصيتك الآن
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
