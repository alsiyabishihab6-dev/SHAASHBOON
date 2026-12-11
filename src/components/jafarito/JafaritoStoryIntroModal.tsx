import React, { useEffect, useState } from 'react';
import { ChevronLeft, Play, SkipForward, Skull } from 'lucide-react';
import { jafaritoAudio } from '../../game/jafarito3d/jafaritoAudio';
import { STORY_INTRO_SLIDES } from '../../game/jafarito3d/jafaritoStory';

interface JafaritoStoryIntroModalProps {
  mode: 'before_play' | 'replay';
  onComplete: () => void;
}

export const JafaritoStoryIntroModal: React.FC<JafaritoStoryIntroModalProps> = ({
  mode,
  onComplete,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const slide = STORY_INTRO_SLIDES[slideIdx];
  const isLast = slideIdx >= STORY_INTRO_SLIDES.length - 1;

  useEffect(() => {
    jafaritoAudio.unlock();
    jafaritoAudio.startAmbience('menu');
    const thunderTimer = window.setTimeout(() => {
      if (slideIdx === 0 || slideIdx === 2 || slideIdx === 4) {
        jafaritoAudio.playThunder(0.62);
      }
    }, 350);
    if (slideIdx === 4) {
      jafaritoAudio.playVoiceLine('house_intruder', { force: true });
    }
    return () => {
      window.clearTimeout(thunderTimer);
    };
  }, [slideIdx]);

  const handleNext = () => {
    jafaritoAudio.unlock();
    if (isLast) {
      jafaritoAudio.stopVoice();
      onComplete();
    } else {
      setSlideIdx((i) => i + 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between p-5 sm:p-10 select-none overflow-hidden"
      dir="rtl"
    >
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{ background: slide.atmosphereColor }}
      />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 bg-zinc-950/90 border border-red-800/70 rounded-2xl px-3.5 py-2">
          <Skull className="w-4 h-4 text-red-500" />
          <div>
            <div className="text-[10px] font-black tracking-[0.22em] text-red-400">
              THE BUTCHER JAFARITO · SXF4
            </div>
            <div className="text-xs font-black text-zinc-100">{slide.chapterLabelAr}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            jafaritoAudio.stopVoice();
            onComplete();
          }}
          className="px-3.5 py-2 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-xs font-black text-zinc-200 flex items-center gap-1.5 cursor-pointer"
        >
          <SkipForward className="w-4 h-4 text-red-400" />
          <span>{mode === 'before_play' ? 'تخطي وبدء الهروب' : 'إغلاق القصة'}</span>
        </button>
      </div>

      {/* Main Story Card */}
      <div className="relative z-10 max-w-2xl mx-auto w-full my-auto space-y-5 text-center px-2">
        <div className="inline-block text-xs font-black tracking-wider text-red-300 bg-red-950/60 border border-red-800/80 rounded-xl px-3 py-1">
          {slideIdx + 1} / {STORY_INTRO_SLIDES.length}
        </div>

        <h2 className="text-2xl sm:text-4xl font-black text-white drop-shadow-[0_4px_18px_rgba(220,38,38,0.55)]">
          {slide.titleAr}
        </h2>

        <p className="text-sm sm:text-lg font-bold text-zinc-200 leading-loose bg-zinc-950/75 border border-zinc-800/90 rounded-3xl p-5 sm:p-7 shadow-2xl">
          {slide.bodyAr}
        </p>

        {/* Chapter Progress Segments */}
        <div className="flex items-center justify-center gap-2 pt-1">
          {STORY_INTRO_SLIDES.map((s, idx) => (
            <button
              key={s.chapterLabelAr}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === slideIdx
                  ? 'w-10 bg-red-500'
                  : idx < slideIdx
                  ? 'w-5 bg-red-900'
                  : 'w-5 bg-zinc-800'
              }`}
              aria-label={`الفصل ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="relative z-10 flex items-center justify-center pb-2">
        <button
          type="button"
          onClick={handleNext}
          className="px-7 py-3.5 rounded-2xl bg-gradient-to-l from-red-700 via-red-600 to-rose-700 hover:brightness-110 border border-red-400/50 text-white font-black text-sm sm:text-base flex items-center gap-2.5 shadow-[0_0_28px_rgba(185,28,28,0.5)] cursor-pointer transition-transform active:scale-95"
        >
          {isLast ? (
            <>
              <Play className="w-5 h-5 fill-white" />
              <span>{mode === 'before_play' ? 'ادخل العقار المهجور الآن' : 'العودة إلى القائمة'}</span>
            </>
          ) : (
            <>
              <span>الفصل التالي</span>
              <ChevronLeft className="w-5 h-5" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
