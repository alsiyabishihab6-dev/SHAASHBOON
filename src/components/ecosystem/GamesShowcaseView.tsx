import React from 'react';
import { Bluetooth, Crosshair, Globe, Link2, Play, Skull, Sparkles, X } from 'lucide-react';
import { loadChainsSave, loadJafaritoSave } from '../../game/systems/saveSystem';
import { EcosystemGameId, SaveData } from '../../game/types';

interface GamesShowcaseViewProps {
  save: SaveData;
  onPlaySoloGame: (gameId: EcosystemGameId) => void;
  onPlayMultiplayerGame: (gameId: EcosystemGameId, preferredTab: 'online' | 'nearby') => void;
  onClose: () => void;
}

export const GamesShowcaseView: React.FC<GamesShowcaseViewProps> = ({
  save,
  onPlaySoloGame,
  onPlayMultiplayerGame,
  onClose,
}) => {
  const completedStages = Object.values(save.completedLevels).filter((l) => l.completed).length;
  const jafSave = loadJafaritoSave();
  const chainsSave = loadChainsSave();

  const cards: Array<{
    id: EcosystemGameId;
    title: string;
    subtitle: string;
    description: string;
    cover: string;
    accentClass: string;
    statText: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'shaashboon',
      title: 'SHAASHBOON',
      subtitle: 'لعبة المنصات والمغامرات الكبرى',
      description:
        '100 مرحلة متصلة، أبطال بقدرات خاصة، قتال زعماء تعاوني و1 ضد 1 و2 ضد 2 مع دعم الحفظ الكامل.',
      cover: '/assets/covers/cover_shaashboon.jpg',
      accentClass: 'border-amber-400/70',
      statText: `التقدم: ${completedStages}/100 مرحلة`,
      icon: <Sparkles className="w-4 h-4 text-amber-300" />,
    },
    {
      id: 'harb',
      title: 'HARB SHAASHBOON',
      subtitle: 'ساحة القتال والتصويب ثلاثية الأبعاد',
      description:
        'أسلحة متعددة، خرائط ثلاثية الأبعاد عالية الدقة، معارك فرق وأطوار مخصصة مع الأصدقاء أونلاين وبلوتوث.',
      cover: '/assets/covers/cover_harb.jpg',
      accentClass: 'border-orange-400/70',
      statText: `انتصارات: ${save.fpsProfile?.wins ?? 0} · قتل: ${save.fpsProfile?.kills ?? 0}`,
      icon: <Crosshair className="w-4 h-4 text-orange-300" />,
    },
    {
      id: 'chains',
      title: 'سلاسل شعشبون – SHAASHBOON CHAINS',
      subtitle: 'مغامرة التسلق والبقاء في العالم المدمّر',
      description:
        'مناطق وبيئات مدمّرة مترابطة مع نظام الحفظ الجماعي ونقاط التفتيش وكاميرا Both وتحكم All.',
      cover: '/assets/covers/cover_chains.jpg',
      accentClass: 'border-emerald-400/70',
      statText: `أعلى نقطة حفظ: ${chainsSave.highestCheckpointIndex} · إكمالات: ${chainsSave.completions}`,
      icon: <Link2 className="w-4 h-4 text-emerald-300" />,
    },
    {
      id: 'jafarito',
      title: 'JAAFARITO',
      subtitle: 'السفاح جعفريتو — تحدي الهروب والمطاردة',
      description:
        'اهرب من القصر وحل الألغاز أمام مطاردة جعفريتو الذكية، مع وضع سهل مناسب للمبتدئين وتعاون متعدد اللاعبين.',
      cover: '/assets/covers/cover_jafarito.jpg',
      accentClass: 'border-rose-500/70',
      statText: `نجاحات الهروب: ${jafSave.totalEscapes}`,
      icon: <Skull className="w-4 h-4 text-rose-300" />,
    },
  ];

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/60 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-amber-300">الألعاب — GAMES</h2>
            <p className="text-xs text-slate-400">
              أربع ألعاب مستقلة داخل منصة واحدة موحّدة بالحساب والأصدقاء واللعب الجماعي
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 game-scroll">
          {cards.map((c) => (
            <div
              key={c.id}
              className={`bg-slate-950/90 border-2 ${c.accentClass} rounded-3xl overflow-hidden flex flex-col shadow-xl`}
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                <img
                  src={c.cover}
                  alt={c.title}
                  className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-3 right-3 left-3 flex items-end justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200 bg-slate-950/85 px-2.5 py-1 rounded-xl border border-slate-700 mb-1">
                      {c.icon}
                      <span>{c.statText}</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white leading-tight">{c.title}</h3>
                  </div>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-sky-300 mb-1">{c.subtitle}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{c.description}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    onClick={() => onPlaySoloGame(c.id)}
                    className="col-span-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950" />
                    <span>العب الآن</span>
                  </button>
                  <button
                    onClick={() => onPlayMultiplayerGame(c.id, 'online')}
                    className="col-span-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>أونلاين</span>
                  </button>
                  <button
                    onClick={() => onPlayMultiplayerGame(c.id, 'nearby')}
                    className="col-span-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    <span>بلوتوث قريب</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
