import React, { useEffect, useState } from 'react';
import { Flame, Link2 } from 'lucide-react';
import { buildChainsWorldLayout } from '../../game/chains3d/chainsWorldData';

interface ChainsLoadingScreenProps {
  onComplete: () => void;
}

const LOADING_STAGES = [
  { pct: 24, labelAr: 'تجهيز العالم المدمر والمباني المهدمة (7 مناطق متصلة)...' },
  { pct: 52, labelAr: 'تهيئة مجسم البطل ثلاثي الأبعاد وفيزياء السلاسل...' },
  { pct: 78, labelAr: 'بناء الجسور المنهارة ونظام السقوط والتكسر...' },
  { pct: 100, labelAr: 'تجهيز قائمة اللعب والاتصال بالأصدقاء...' },
];

export const ChainsLoadingScreen: React.FC<ChainsLoadingScreenProps> = ({ onComplete }) => {
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    // Perform real synchronous pre-warming of world layout data on mount
    const layout = buildChainsWorldLayout();
    const totalNodes = layout.platforms.length + layout.ramps.length + layout.destructibles.length;
    if (totalNodes <= 0) return;

    const t1 = window.setTimeout(() => setStageIdx(1), 320);
    const t2 = window.setTimeout(() => setStageIdx(2), 680);
    const t3 = window.setTimeout(() => setStageIdx(3), 1020);
    const tDone = window.setTimeout(() => onComplete(), 1380);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tDone);
    };
  }, [onComplete]);

  const stage = LOADING_STAGES[stageIdx] ?? LOADING_STAGES[0];

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-gradient-to-b from-[#171219] via-[#1f171b] to-[#090d14] flex flex-col items-center justify-center p-6 select-none overflow-hidden"
    >
      {/* Ruined silhouette geometric horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 opacity-25"
        style={{
          background:
            'linear-gradient(135deg, #27272a 18%, transparent 18%), linear-gradient(225deg, #18181b 22%, transparent 22%)',
          backgroundSize: '96px 140px',
          backgroundPosition: 'bottom',
        }}
      />

      <div className="relative z-10 max-w-lg w-full text-center space-y-6">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-amber-500/15 border-2 border-amber-400/70 shadow-2xl mx-auto">
          <Link2 className="w-10 h-10 text-amber-300" />
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-black tracking-widest text-orange-400 uppercase flex items-center justify-center gap-1.5">
            <Flame className="w-3.5 h-3.5" />
            <span>SHASHA BOON CHAINS</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            سلاسل شعشبون
          </h1>
          <p className="text-xs sm:text-sm font-bold text-slate-300">
            تطوير: SHIHAB AL SIYABI · عالم مدمر متصل من 7 مناطق
          </p>
        </div>

        <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-2.5 shadow-2xl">
          <div className="flex items-center justify-between text-xs font-black">
            <span className="text-amber-200">{stage.labelAr}</span>
            <span className="text-emerald-300 tabular-nums">{stage.pct}%</span>
          </div>
          <div className="w-full h-3 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-l from-amber-400 via-orange-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${stage.pct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
