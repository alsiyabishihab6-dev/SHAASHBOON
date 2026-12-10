import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Sparkles, Volume2 } from 'lucide-react';

interface SplashScreenProps {
  variant?: 'main' | 'harb';
  onFinish: () => void;
}

/**
 * Pure black entry screen with animated golden light rays (شعاع),
 * greeting «مرحباً بك في لعبة شعشبون» and crisp logo typography.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  variant = 'main',
  onFinish,
}) => {
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const finishedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);

  const triggerFinish = useCallback((delayMs: number) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setProgress(100);
    setFadeOut(true);
    finishTimerRef.current = window.setTimeout(() => {
      finishTimerRef.current = null;
      onFinishRef.current();
    }, delayMs);
  }, []);

  useEffect(() => {
    finishedRef.current = false;
    setFadeOut(false);
    setProgress(0);

    const wallStart = Date.now();
    const duration = variant === 'main' ? 1900 : 1400;
    let rafStart: number | null = null;
    let raf = 0;

    const advance = (elapsedMs: number) => {
      if (finishedRef.current) return;
      const safeElapsed = Math.max(0, elapsedMs);
      const ratio = Math.max(0, Math.min(1, safeElapsed / duration));
      const nextPct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
      setProgress((prev) => (nextPct > prev ? nextPct : prev));
      if (ratio >= 1) {
        triggerFinish(260);
      }
    };

    const tick = (now: number) => {
      if (finishedRef.current) return;
      if (rafStart === null) rafStart = now;
      const rafElapsed = Math.max(0, now - rafStart);
      const wallElapsed = Math.max(0, Date.now() - wallStart);
      advance(Math.max(rafElapsed, wallElapsed));
      if (!finishedRef.current) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);

    // Fallback interval/safety timer in case rAF is throttled on Android WebView or background tabs
    const intervalId = window.setInterval(() => {
      advance(Date.now() - wallStart);
    }, 80);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(intervalId);
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };
  }, [triggerFinish, variant]);

  const handleSkip = () => {
    triggerFinish(140);
  };

  const isHarb = variant === 'harb';

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-black transition-opacity duration-300 cursor-pointer select-none ${
        fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Animated Radiant Golden / Crimson Light Rays (شعاع) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        <div
          className={`w-[580px] h-[580px] rounded-full blur-3xl animate-pulse ${
            isHarb ? 'bg-rose-600/20' : 'bg-amber-400/18'
          }`}
        />
        <svg
          viewBox="0 0 400 400"
          className="absolute w-[620px] h-[620px] opacity-30 animate-[spin_18s_linear_infinite]"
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

      {/* Centered Greeting + Emblem + Wordmark */}
      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <div className="mb-3 px-4 py-1.5 rounded-full bg-amber-400/12 border border-amber-400/35 text-xs sm:text-sm font-black text-amber-200 tracking-wide">
          {isHarb ? 'مرحباً بك في ساحة القتال الثلاثية' : 'مرحباً بك في لعبة شعشبون'}
        </div>

        <div className="relative mb-5">
          <div
            className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full p-1 shadow-2xl ${
              isHarb
                ? 'bg-gradient-to-br from-rose-500 via-amber-400 to-orange-600 shadow-rose-500/40'
                : 'bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-600 shadow-amber-400/45'
            }`}
          >
            <div className="w-full h-full rounded-full bg-black flex items-center justify-center relative">
              {isHarb ? (
                <Crosshair className="w-14 h-14 text-amber-400" />
              ) : (
                <svg viewBox="0 0 120 120" className="w-20 h-20 drop-shadow-[0_0_14px_rgba(251,191,36,0.75)]">
                  <defs>
                    <radialGradient id="sunEmblemGrad" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#fef9c3" />
                      <stop offset="60%" stopColor="#facc15" />
                      <stop offset="100%" stopColor="#ea580c" />
                    </radialGradient>
                  </defs>
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <polygon
                      key={idx}
                      points="60,6 66,28 54,28"
                      fill="#fde047"
                      transform={`rotate(${idx * 45} 60 60)`}
                    />
                  ))}
                  <circle cx="60" cy="60" r="26" fill="url(#sunEmblemGrad)" />
                  <polygon points="48,54 53,42 60,50 67,42 72,54" fill="#451a03" />
                </svg>
              )}
            </div>
          </div>
          <Sparkles className="w-6 h-6 text-amber-300 absolute -top-1 -right-1 animate-bounce" />
        </div>

        <h1
          className={`text-6xl sm:text-8xl font-black tracking-tight text-transparent bg-clip-text ${
            isHarb
              ? 'bg-gradient-to-b from-amber-200 via-orange-400 to-rose-500'
              : 'bg-gradient-to-b from-yellow-100 via-amber-400 to-orange-500'
          }`}
        >
          {isHarb ? 'حرب شعشبون' : 'شعشبون'}
        </h1>

        <div
          className={`mt-2 px-4 py-1 rounded-full border text-xs sm:text-sm font-black tracking-[0.22em] ${
            isHarb
              ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
              : 'bg-amber-400/10 border-amber-400/40 text-amber-300'
          }`}
        >
          {isHarb ? 'HARB SHAASHBOON • 3D COMBAT' : 'SHAASHBOON'}
        </div>

        <div className="mt-8 w-64 sm:w-80">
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
          <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-zinc-400">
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
