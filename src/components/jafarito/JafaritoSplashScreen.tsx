import React, { useEffect } from 'react';
import { Skull } from 'lucide-react';
import { jafaritoAudio } from '../../game/jafarito3d/jafaritoAudio';

interface JafaritoSplashScreenProps {
  onFinish: () => void;
}

/**
 * Exclusive Opening Splash for THE BUTCHER JAFARITO.
 * Strictly credits SXF4 as developer (never SHIHAB AL SIYABI) and plays pure horror ambience only.
 */
export const JafaritoSplashScreen: React.FC<JafaritoSplashScreenProps> = ({ onFinish }) => {
  useEffect(() => {
    jafaritoAudio.unlock();
    jafaritoAudio.startAmbience('menu');
    const t = window.setTimeout(() => {
      onFinish();
    }, 2600);
    return () => window.clearTimeout(t);
  }, [onFinish]);

  return (
    <div
      onClick={() => {
        jafaritoAudio.unlock();
        jafaritoAudio.startAmbience('menu');
        onFinish();
      }}
      className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-6 text-center select-none cursor-pointer"
      dir="rtl"
    >
      <div className="relative flex flex-col items-center gap-4 max-w-md">
        <div className="w-24 h-24 rounded-full border-2 border-red-700/80 bg-red-950/35 flex items-center justify-center shadow-[0_0_50px_rgba(185,28,28,0.45)] overflow-hidden">
          <img
            src="/assets/aistudio/1796663310190_20e15441.jpg"
            alt="The Butcher Jafarito"
            className="w-full h-full object-cover object-left opacity-90"
          />
        </div>

        <div className="space-y-1">
          <div className="text-xs font-black tracking-[0.45em] text-red-400 uppercase">
            DEVELOPED BY
          </div>
          <div className="text-4xl sm:text-5xl font-black tracking-[0.22em] text-white drop-shadow-[0_0_24px_rgba(220,38,38,0.8)]">
            SXF4
          </div>
        </div>

        <div className="w-40 h-px bg-gradient-to-r from-transparent via-red-600 to-transparent my-1" />

        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2 text-red-500">
            <Skull className="w-5 h-5" />
            <h1 className="text-2xl sm:text-3xl font-black tracking-wider text-red-100">
              THE BUTCHER JAFARITO
            </h1>
          </div>
          <p className="text-sm font-black text-red-400/90">السفاح جعفريتو — نسخة الرعب المستقلة</p>
        </div>

        <p className="text-[11px] font-bold text-zinc-500 mt-4">اضغط في أي مكان للمتابعة</p>
      </div>
    </div>
  );
};
