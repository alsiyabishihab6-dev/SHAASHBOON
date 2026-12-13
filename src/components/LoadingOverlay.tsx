import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';

interface LoadingOverlayProps {
  message: string;
  subtitle?: string;
}

/**
 * Dedicated Arabic loading overlay shown during scene, lobby, and match transitions.
 */
export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  message,
  subtitle = 'الرجاء الانتظار قليلاً...',
}) => {
  const [pct, setPct] = useState(18);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      setPct(Math.round(18 + t * 80));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [message]);

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950 flex flex-col items-center justify-center p-6 select-none">
      <div className="relative flex flex-col items-center text-center max-w-sm w-full">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-2xl shadow-amber-500/30 mb-4 relative">
          <Loader2 className="w-9 h-9 text-slate-950 animate-spin" />
          <Sparkles className="w-5 h-5 text-yellow-200 absolute -top-2 -right-2 animate-pulse" />
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-white">{message}</h2>
        <p className="text-xs font-bold text-slate-400 mt-1">{subtitle}</p>
        <div className="mt-5 w-full h-2.5 rounded-full bg-slate-900 border border-slate-700 overflow-hidden p-0.5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 transition-all duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-1.5 text-[11px] font-black text-amber-300 tabular-nums">{pct}%</div>
      </div>
    </div>
  );
};
