import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crown,
  Heart,
  Sparkles,
  Users,
} from 'lucide-react';
import { soundEngine } from '../game/audio/soundEngine';

interface CreditsBookModalProps {
  isPortrait: boolean;
  onClose: () => void;
}

interface CreditEntry {
  number: number;
  name: string;
  role: string;
}

const LEAD_DEVELOPER = {
  label: 'المطور الرئيسي:',
  name: 'شهاب السيابي',
  subtitle: 'مبتكر ومصمم عالم شعشبون والألعاب الأربع',
};

const CONTRIBUTORS: CreditEntry[] = [
  { number: 1, name: 'عبدالله العميري', role: 'شريك المسيرة والدعم' },
  { number: 2, name: 'مهاب السيابي', role: 'شريك المسيرة والدعم' },
  { number: 3, name: 'تيم السيابي', role: 'شريك المسيرة والدعم' },
  { number: 4, name: 'يامن السيابي', role: 'شريك المسيرة والدعم' },
  { number: 5, name: 'يزن السيابي', role: 'شريك المسيرة والدعم' },
  { number: 6, name: 'شهاب الصالحي', role: 'شريك المسيرة والدعم' },
  { number: 7, name: 'الوليد الكندي', role: 'شريك المسيرة والدعم' },
  { number: 8, name: 'تركي السيابي', role: 'شريك المسيرة والدعم' },
  { number: 9, name: 'عبدالعزيز العميري', role: 'شريك المسيرة والدعم' },
  { number: 10, name: 'محمد العميري', role: 'شريك المسيرة والدعم' },
  { number: 11, name: 'أحمد العميري', role: 'شريك المسيرة والدعم' },
  { number: 12, name: 'شبيب السيابي', role: 'شريك المسيرة والدعم' },
];

const WOMEN_CONTRIBUTORS: CreditEntry[] = [
  { number: 1, name: 'ريماس السيابي', role: 'مساهمة ومشاركة فاعلة' },
  { number: 2, name: 'إيناس السيابي', role: 'مساهمة ومشاركة فاعلة' },
  { number: 3, name: 'إيمان العميري', role: 'مساهمة ومشاركة فاعلة' },
  { number: 4, name: 'ريما السيابي', role: 'مساهمة ومشاركة فاعلة' },
  { number: 5, name: 'نور العميري', role: 'مساهمة ومشاركة فاعلة' },
  { number: 6, name: 'مرام العميري', role: 'مساهمة ومشاركة فاعلة' },
  { number: 7, name: 'تهاني العميري', role: 'مساهمة ومشاركة فاعلة' },
  { number: 8, name: 'ريم العميري', role: 'مساهمة ومشاركة فاعلة' },
];

type CreditPage =
  | {
      id: string;
      kind: 'cover_and_lead';
      chapterTitle: string;
    }
  | {
      id: string;
      kind: 'contributors';
      chapterTitle: string;
      rangeLabel: string;
      items: CreditEntry[];
    }
  | {
      id: string;
      kind: 'women';
      chapterTitle: string;
      rangeLabel: string;
      items: CreditEntry[];
      isFinal?: boolean;
    };

const PAGES: CreditPage[] = [
  {
    id: 'cover',
    kind: 'cover_and_lead',
    chapterTitle: 'الافتتاحية والمطور الرئيسي',
  },
  {
    id: 'contrib_1',
    kind: 'contributors',
    chapterTitle: 'المشاركون · الجزء الأول',
    rangeLabel: '1 – 4',
    items: CONTRIBUTORS.slice(0, 4),
  },
  {
    id: 'contrib_2',
    kind: 'contributors',
    chapterTitle: 'المشاركون · الجزء الثاني',
    rangeLabel: '5 – 8',
    items: CONTRIBUTORS.slice(4, 8),
  },
  {
    id: 'contrib_3',
    kind: 'contributors',
    chapterTitle: 'المشاركون · الجزء الثالث',
    rangeLabel: '9 – 12',
    items: CONTRIBUTORS.slice(8, 12),
  },
  {
    id: 'women_1',
    kind: 'women',
    chapterTitle: 'نساء نفخر بمشاركتهن · الجزء الأول',
    rangeLabel: '1 – 4',
    items: WOMEN_CONTRIBUTORS.slice(0, 4),
  },
  {
    id: 'women_2',
    kind: 'women',
    chapterTitle: 'نساء نفخر بمشاركتهن · الجزء الثاني',
    rangeLabel: '5 – 8',
    items: WOMEN_CONTRIBUTORS.slice(4, 8),
    isFinal: true,
  },
];

export const CreditsBookModal: React.FC<CreditsBookModalProps> = ({ isPortrait, onClose }) => {
  const [pageIndex, setPageIndex] = useState(0);
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev'>('next');
  const [dragOffsetPx, setDragOffsetPx] = useState(0);

  const swipeStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const totalPages = PAGES.length;
  const currentPage = PAGES[pageIndex];

  const goToPage = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(totalPages - 1, nextIndex));
      if (clamped === pageIndex) return;
      setFlipDirection(clamped > pageIndex ? 'next' : 'prev');
      setPageIndex(clamped);
      soundEngine.unlock();
      soundEngine.playUiClick();
    },
    [pageIndex, totalPages]
  );

  const goNext = useCallback(() => {
    if (pageIndex < totalPages - 1) {
      goToPage(pageIndex + 1);
    }
  }, [goToPage, pageIndex, totalPages]);

  const goPrev = useCallback(() => {
    if (pageIndex > 0) {
      goToPage(pageIndex - 1);
    }
  }, [goToPage, pageIndex]);

  // Keyboard support: Escape closes, Left/Right arrows flip pages cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        soundEngine.playUiClick();
        onClose();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        goNext();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [goNext, goPrev, onClose]);

  const getVisualHorizontalDelta = useCallback(
    (clientX: number, clientY: number) => {
      // When the root container is CSS-rotated +90deg on portrait screens,
      // the user's horizontal swipe along the long side corresponds to clientY.
      return isPortrait
        ? clientY - swipeStartRef.current.y
        : clientX - swipeStartRef.current.x;
    },
    [isPortrait]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, active: true };
    setDragOffsetPx(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic pointers
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current.active) return;
    const dx = getVisualHorizontalDelta(e.clientX, e.clientY);
    const clamped = Math.max(-72, Math.min(72, dx * 0.45));
    setDragOffsetPx(clamped);
  };

  const finishSwipe = (clientX: number, clientY: number, cancelled = false) => {
    if (!swipeStartRef.current.active) return;
    const dx = getVisualHorizontalDelta(clientX, clientY);
    swipeStartRef.current.active = false;
    setDragOffsetPx(0);
    if (cancelled) return;

    // Swipe Left (dx < -40) -> Next Page; Swipe Right (dx > 40) -> Previous Page
    if (dx <= -40) {
      goNext();
    } else if (dx >= 40) {
      goPrev();
    }
  };

  const isWomenTheme = currentPage.kind === 'women';

  const pageFlipAnimStyle = useMemo<React.CSSProperties>(() => {
    if (dragOffsetPx !== 0) {
      return {
        transform: `translate3d(${dragOffsetPx}px, 0, 0)`,
        transition: 'none',
      };
    }
    return {
      animation: `${
        flipDirection === 'next' ? 'creditsPageFlipNext' : 'creditsPageFlipPrev'
      } 360ms cubic-bezier(0.22, 1, 0.36, 1)`,
    };
  }, [dragOffsetPx, flipDirection]);

  return (
    <div
      dir="rtl"
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute inset-0 z-[92] bg-[#050812] text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Ambient Animated Background Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full blur-3xl credits-ambient-float"
          style={{
            background: isWomenTheme
              ? 'radial-gradient(circle, rgba(244,114,182,0.22) 0%, rgba(251,191,36,0.12) 45%, transparent 72%)'
              : 'radial-gradient(circle, rgba(245,158,11,0.24) 0%, rgba(16,185,129,0.1) 48%, transparent 74%)',
            animation: 'creditsAmbientFloat 8s ease-in-out infinite',
          }}
        />
        <div
          className="absolute -bottom-28 -left-24 w-[440px] h-[440px] rounded-full blur-3xl credits-ambient-float"
          style={{
            background: isWomenTheme
              ? 'radial-gradient(circle, rgba(251,191,36,0.2) 0%, rgba(190,24,93,0.14) 45%, transparent 72%)'
              : 'radial-gradient(circle, rgba(14,165,233,0.18) 0%, rgba(245,158,11,0.12) 48%, transparent 74%)',
            animation: 'creditsAmbientFloat 10s ease-in-out infinite reverse',
          }}
        />
        {/* Subtle geometric mesh overlay */}
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      {/* TOP BAR: Back Button · Album Title · Page Counter */}
      <header className="relative z-10 shrink-0 px-3 sm:px-6 pt-2 sm:pt-3.5 pb-1 flex items-center justify-between gap-3 max-w-6xl w-full mx-auto">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick();
            onClose();
          }}
          className="h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 hover:border-amber-400/50 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
        >
          <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
          <span>رجوع</span>
        </button>

        <div className="min-w-0 flex items-center gap-2 text-center">
          <BookOpen className="w-4 h-4 text-amber-300 shrink-0 hidden sm:block" />
          <span className="text-xs sm:text-sm font-black text-slate-100 truncate">
            ألبوم الشكر والتقدير
          </span>
          <span className="hidden md:inline text-slate-500" aria-hidden="true">
            ·
          </span>
          <span className="hidden md:inline text-xs font-bold text-amber-300/90 truncate">
            {currentPage.chapterTitle}
          </span>
        </div>

        <div
          dir="ltr"
          className="h-8 sm:h-9 px-3 rounded-xl bg-slate-900/85 border border-amber-400/30 text-amber-200 text-xs sm:text-sm font-black tabular-nums flex items-center justify-center shrink-0"
        >
          {pageIndex + 1}/{totalPages}
        </div>
      </header>

      {/* CENTER HORIZONTAL BOOK STAGE */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-2 sm:px-5 lg:px-8 py-1 gap-1.5 sm:gap-3.5 max-w-6xl w-full mx-auto overflow-hidden">
        {/* Right Edge Arrow Button (Previous Page in RTL) */}
        <button
          type="button"
          onClick={goPrev}
          disabled={pageIndex === 0}
          aria-label="الصفحة السابقة"
          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border flex items-center justify-center transition-all shrink-0 ${
            pageIndex === 0
              ? 'bg-slate-900/40 border-white/5 text-slate-600 cursor-not-allowed opacity-45'
              : 'bg-slate-900/90 hover:bg-slate-800 border-amber-400/35 hover:border-amber-300 text-amber-200 cursor-pointer active:scale-95 shadow-xl'
          }`}
        >
          <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>

        {/* Interactive Swipeable Horizontal Book Spread */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishSwipe(e.clientX, e.clientY, false)}
          onPointerCancel={(e) => finishSwipe(e.clientX, e.clientY, true)}
          style={{ touchAction: 'none' }}
          className="flex-1 min-w-0 h-full max-h-[500px] relative flex items-stretch justify-center overflow-hidden"
        >
          <div
            key={currentPage.id}
            style={pageFlipAnimStyle}
            className={`w-full h-full relative rounded-2xl sm:rounded-3xl border overflow-hidden flex flex-col justify-between p-3 sm:p-5 lg:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.7)] transition-colors duration-300 ${
              isWomenTheme
                ? 'border-rose-300/30 bg-gradient-to-br from-[#190c1a]/95 via-[#0e1120]/95 to-[#160b14]/98'
                : 'border-amber-400/30 bg-gradient-to-br from-[#0e1528]/95 via-[#090e1c]/96 to-[#070b14]/98'
            }`}
          >
            {/* Top Ornamental Accent Line */}
            <div
              aria-hidden="true"
              className={`absolute top-0 inset-x-0 h-[3px] ${
                isWomenTheme
                  ? 'bg-gradient-to-l from-amber-300 via-rose-400 to-amber-300'
                  : 'bg-gradient-to-l from-amber-300 via-orange-400 to-lime-300'
              }`}
            />

            {/* Subtle Book Spine Divider on Wide Spreads */}
            {currentPage.kind === 'cover_and_lead' && (
              <div
                aria-hidden="true"
                className="hidden sm:block pointer-events-none absolute inset-y-6 left-1/2 -translate-x-1/2 w-px bg-gradient-to-b from-transparent via-amber-400/30 to-transparent"
              />
            )}

            {/* PAGE 1: Cover Heading + Gratitude Quote + Featured Lead Developer */}
            {currentPage.kind === 'cover_and_lead' && (
              <div className="h-full min-h-0 grid grid-cols-2 gap-3 sm:gap-6 lg:gap-8 items-center overflow-hidden">
                {/* Right Half: Grand Title + Gratitude Message */}
                <div className="min-w-0 flex flex-col justify-center space-y-2 sm:space-y-3.5 text-right pl-1 sm:pl-3">
                  <div className="flex items-center gap-2 text-[10px] sm:text-xs font-bold text-amber-300/90">
                    <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
                    <span>إهداء خاص من فريق شعشبون</span>
                  </div>

                  <h1
                    className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-50 via-amber-300 to-orange-400 leading-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    شكر وتقدير
                  </h1>

                  <div className="w-20 sm:w-28 h-0.5 bg-gradient-to-l from-amber-400 to-transparent rounded-full" />

                  <p className="text-[11px] sm:text-sm lg:text-base font-bold text-slate-100/95 leading-relaxed">
                    «بكل الحب والامتنان، نهدي هذا العمل لكل من ساهم وساند وشارك في رحلتنا. شكراً لكم، فبكم أصبح هذا العمل أجمل.»
                  </p>
                </div>

                {/* Left Half: Special Distinguished Lead Developer Tribute Card */}
                <div className="min-w-0 h-full flex items-center justify-center">
                  <div
                    className="w-full max-w-md relative rounded-2xl sm:rounded-3xl border border-amber-300/55 bg-gradient-to-br from-amber-500/18 via-slate-900/90 to-amber-950/35 p-3 sm:p-5 lg:p-6 text-center shadow-[0_0_45px_rgba(251,191,36,0.16)] flex flex-col items-center justify-center gap-1.5 sm:gap-2.5"
                    style={{ animation: 'creditsCardReveal 420ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                  >
                    <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-[0_0_26px_rgba(251,191,36,0.45)] shrink-0">
                      <Crown className="w-5 h-5 sm:w-7 sm:h-7" />
                    </div>

                    <div className="text-[11px] sm:text-sm font-black text-amber-300">
                      {LEAD_DEVELOPER.label}
                    </div>

                    <div className="text-lg sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                      {LEAD_DEVELOPER.name}
                    </div>

                    <div className="w-14 sm:w-20 h-px bg-amber-300/45 my-0.5" />

                    <p className="text-[10px] sm:text-xs font-semibold text-amber-100/80 leading-snug">
                      {LEAD_DEVELOPER.subtitle}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* PAGES 2–4: Contributors (2x2 Balanced Horizontal Grid) */}
            {currentPage.kind === 'contributors' && (
              <div className="h-full min-h-0 flex flex-col justify-between gap-2 sm:gap-3.5 overflow-hidden">
                <div className="shrink-0 flex items-center justify-between gap-3 border-b border-white/10 pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-xl lg:text-2xl font-black text-white truncate">
                        المشاركون
                      </h2>
                      <p className="text-[10px] sm:text-xs font-semibold text-slate-300 truncate">
                        تقديراً لدعمكم ومشاركتكم المميزة في رحلة شعشبون
                      </p>
                    </div>
                  </div>
                  <div
                    dir="ltr"
                    className="text-xs sm:text-sm font-black text-amber-300 tabular-nums shrink-0"
                  >
                    {currentPage.rangeLabel}
                  </div>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-2 sm:gap-3.5">
                  {currentPage.items.map((item, idx) => (
                    <div
                      key={item.number}
                      style={{
                        animation: 'creditsCardReveal 400ms cubic-bezier(0.16, 1, 0.3, 1) both',
                        animationDelay: `${idx * 55}ms`,
                      }}
                      className="min-w-0 min-h-0 rounded-xl sm:rounded-2xl border border-amber-400/25 bg-slate-900/75 px-3 sm:px-5 py-2 sm:py-3 flex items-center justify-between gap-2.5 shadow-lg"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                        <span
                          dir="ltr"
                          className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 font-black text-xs sm:text-base tabular-nums flex items-center justify-center shrink-0"
                        >
                          {item.number}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-lg lg:text-xl font-black text-white leading-snug truncate">
                            {item.name}
                          </div>
                          <div className="text-[10px] sm:text-xs font-semibold text-slate-400 truncate">
                            {item.role}
                          </div>
                        </div>
                      </div>
                      <Award className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300/65 shrink-0 hidden sm:block" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PAGES 5–6: Women Contributors — «نساء نفخر بمشاركتهن» */}
            {currentPage.kind === 'women' && (
              <div className="h-full min-h-0 flex flex-col justify-between gap-2 sm:gap-3.5 overflow-hidden">
                <div className="shrink-0 flex items-center justify-between gap-3 border-b border-rose-300/15 pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-400/15 border border-rose-300/40 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-rose-300" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-xl lg:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-l from-rose-200 via-amber-200 to-rose-300 truncate">
                        نساء نفخر بمشاركتهن
                      </h2>
                      <p className="text-[10px] sm:text-xs font-semibold text-rose-200/75 truncate">
                        بصمة عطاء وإبداع نفخر بها في مسيرة شعشبون
                      </p>
                    </div>
                  </div>
                  <div
                    dir="ltr"
                    className="text-xs sm:text-sm font-black text-rose-200 tabular-nums shrink-0"
                  >
                    {currentPage.rangeLabel}
                  </div>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-2 sm:gap-3.5">
                  {currentPage.items.map((item, idx) => (
                    <div
                      key={item.number}
                      style={{
                        animation: 'creditsCardReveal 400ms cubic-bezier(0.16, 1, 0.3, 1) both',
                        animationDelay: `${idx * 55}ms`,
                      }}
                      className="min-w-0 min-h-0 rounded-xl sm:rounded-2xl border border-rose-300/25 bg-gradient-to-l from-rose-950/45 via-slate-900/80 to-slate-900/80 px-3 sm:px-5 py-2 sm:py-3 flex items-center justify-between gap-2.5 shadow-lg"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                        <span
                          dir="ltr"
                          className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl bg-rose-400/15 border border-rose-300/40 text-rose-200 font-black text-xs sm:text-base tabular-nums flex items-center justify-center shrink-0"
                        >
                          {item.number}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-lg lg:text-xl font-black text-white leading-snug truncate">
                            {item.name}
                          </div>
                          <div className="text-[10px] sm:text-xs font-semibold text-rose-200/70 truncate">
                            {item.role}
                          </div>
                        </div>
                      </div>
                      <Heart className="w-4 h-4 sm:w-5 sm:h-5 text-rose-300/70 shrink-0 hidden sm:block" />
                    </div>
                  ))}
                </div>

                {currentPage.isFinal && (
                  <div className="shrink-0 flex items-center justify-between gap-3 pt-1 border-t border-white/10 text-[10px] sm:text-xs font-bold text-amber-200/90">
                    <span className="truncate">
                      شكراً لكم جميعاً — معكم يستمر الإبداع في عالم شعشبون
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onClose();
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] sm:text-xs transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      العودة للشاشة الرئيسية
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Left Edge Arrow Button (Next Page in RTL) */}
        <button
          type="button"
          onClick={goNext}
          disabled={pageIndex === totalPages - 1}
          aria-label="الصفحة التالية"
          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border flex items-center justify-center transition-all shrink-0 ${
            pageIndex === totalPages - 1
              ? 'bg-slate-900/40 border-white/5 text-slate-600 cursor-not-allowed opacity-45'
              : 'bg-slate-900/90 hover:bg-slate-800 border-amber-400/35 hover:border-amber-300 text-amber-200 cursor-pointer active:scale-95 shadow-xl'
          }`}
        >
          <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
      </main>

      {/* BOTTOM NAVIGATION BAR: Interactive Page Dots + Swipe Hint */}
      <footer className="relative z-10 shrink-0 px-3 sm:px-6 pb-2 sm:pb-3.5 pt-0.5 flex items-center justify-between gap-3 max-w-6xl w-full mx-auto">
        <span className="hidden sm:inline text-[11px] font-semibold text-slate-400 whitespace-nowrap">
          اسحب لليسار للتالي أو لليمين للسابق
        </span>

        {/* Interactive Page Dots */}
        <div className="flex items-center justify-center gap-1 mx-auto sm:mx-0">
          {PAGES.map((pg, idx) => {
            const active = idx === pageIndex;
            return (
              <button
                key={pg.id}
                type="button"
                onClick={() => goToPage(idx)}
                aria-label={`صفحة ${idx + 1}`}
                className="h-7 px-1.5 flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-200 ${
                    active
                      ? isWomenTheme
                        ? 'w-7 bg-rose-300'
                        : 'w-7 bg-amber-300'
                      : 'w-2 bg-white/25 hover:bg-white/45'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <span
          dir="ltr"
          className="text-[11px] font-black text-slate-300 tabular-nums whitespace-nowrap"
        >
          {pageIndex + 1} / {totalPages}
        </span>
      </footer>
    </div>
  );
};
