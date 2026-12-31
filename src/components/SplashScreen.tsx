import React, { useEffect, useState } from 'react';
import { Crosshair, Sparkles, Volume2 } from 'lucide-react';

interface SplashScreenProps {
  variant?: 'main' | 'harb';
  onFinish: () => void;
}

const SHAASHBOON_SPLASH_BANNER = '/assets/aistudio/file_000000005e788211aed962dba4833f7f_ddbea088.png';

/**
 * Pure black horizontal entry screen featuring the official «شعشبون» artwork
 * at game start, plus the dedicated Harb 3D variant.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  variant = 'main',
  onFinish,
}) => {
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = variant === 'main' ? 1900 : 1400;
    let raf = 0;

    const tick = (now: number) => {
      const ratio = Math.min(1, (now - start) / duration);
      setProgress(Math.round(ratio * 100));
      if (ratio < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setFadeOut(true);
        window.setTimeout(onFinish, 260);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, [onFinish, variant]);

  const handleSkip = () => {
    setFadeOut(true);
    window.setTimeout(onFinish, 140);
  };

  const isHarb = variant === 'harb';

  return (
    <div
      onClick={handleSkip}
      dir="rtl"
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-black transition-opacity duration-300 cursor-pointer select-none px-6 py-4 ${
        fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Animated Radiant Golden / Crimson Light Rays (شعاع) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        <div
          className={`w-[540px] h-[540px] rounded-full blur-3xl ${
            isHarb ? 'bg-rose-600/20' : 'bg-amber-400/18'
          }`}
        />
        <svg
          viewBox="0 0 400 400"
          className="absolute w-[620px] h-[620px] opacity-28 animate-[spin_18s_linear_infinite]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="splashRayGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isHarb ? '#fb7185' : '#fde047'} stopOpacity="0.9" />
              <stop offset="100%" stopColor={isHarb ? '#ea580c' : '#f59e0b'} stopOpacity="0" />
            </linearGradient>
          </defs>
          {Array.from({ length: 12 }).map((_, i) => (
            <polygon
              key={i}
              points="200,200 184,12 216,12"
              fill="url(#splashRayGrad)"
              transform={`rotate(${i * 30} 200 200)`}
            />
          ))}
        </svg>
      </div>

      {/* Centered Horizontal Splash Content */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="mb-3 px-4 py-1 rounded-full bg-amber-400/12 border border-amber-400/35 text-xs sm:text-sm font-black text-amber-200 tracking-wide">
          {isHarb ? 'مرحباً بك في ساحة القتال الثلاثية' : 'مرحباً بك في لعبة شعشبون'}
        </div>

        {isHarb ? (
          <div className="relative mb-4">
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full p-1 shadow-2xl bg-gradient-to-br from-rose-500 via-amber-400 to-orange-600 shadow-rose-500/40">
              <div className="w-full h-full rounded-full bg-black flex items-center justify-center">
                <Crosshair className="w-14 h-14 text-amber-400" />
              </div>
            </div>
            <Sparkles className="w-6 h-6 text-amber-300 absolute -top-1 -right-1" />
          </div>
        ) : (
          <div className="relative mb-4">
            <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-3xl p-1 bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-600 shadow-[0_0_48px_rgba(251,191,36,0.4)]">
              <div className="w-full h-full rounded-[20px] overflow-hidden bg-zinc-950">
                <img
                  src={SHAASHBOON_SPLASH_BANNER}
                  alt="شعشبون"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        )}

        <h1
          className={`text-4xl sm:text-6xl font-black tracking-tight text-transparent bg-clip-text ${
            isHarb
              ? 'bg-gradient-to-b from-amber-200 via-orange-400 to-rose-500'
              : 'bg-gradient-to-b from-yellow-100 via-amber-400 to-orange-500'
          }`}
        >
          {isHarb ? 'حرب شعشبون' : 'شعشبون'}
        </h1>

        <div
          className={`mt-1.5 px-4 py-0.5 rounded-full border text-[11px] sm:text-xs font-black tracking-[0.22em] ${
            isHarb
              ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
              : 'bg-amber-400/10 border-amber-400/40 text-amber-300'
          }`}
        >
          {isHarb ? 'HARB SHAASHBOON • 3D COMBAT' : 'SHAASHBOON'}
        </div>

        <div className="mt-5 w-64 sm:w-80">
          <div className="h-2.5 w-full rounded-full bg-zinc-900 border border-zinc-700 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-75 ${
                isHarb
                  ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300'
                  : 'bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-zinc-400">
            <span className="flex items-center gap-1 text-amber-300">
              <Volume2 className="w-3.5 h-3.5" />
              {isHarb ? 'جارٍ تجهيز ساحة القتال واللوبي...' : 'اضغط للمتابعة'}
            </span>
            <span className="tabular-nums text-emerald-300">{progress}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
