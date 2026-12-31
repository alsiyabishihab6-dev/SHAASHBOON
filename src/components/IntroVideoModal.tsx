import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../game/audio/soundEngine';

/**
 * Developer-only intro video source.
 * Can be replaced with any pre-bundled asset path or external CDN URL.
 * Players are never permitted to pick or upload videos from their device.
 */
export const DEVELOPER_INTRO_VIDEO_URL = '/assets/intro_video.mp4';

interface IntroVideoModalProps {
  onClose: () => void;
}

function formatVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const IntroVideoModal: React.FC<IntroVideoModalProps> = ({ onClose }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [needsPlayTap, setNeedsPlayTap] = useState(false);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setShowControls(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 2600);
  }, []);

  // Pause background menu music while watching the intro video, restore on close if enabled
  useEffect(() => {
    soundEngine.stopMusic();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      soundEngine.startMusic('menu');
    };
  }, []);

  // Attempt native fullscreen optionally when opened, and listen for Escape / fullscreenchange
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.code === 'Space') {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          if (v.paused) void v.play();
          else v.pause();
        }
        scheduleHideControls();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose, scheduleHideControls]);

  // Trigger playback cleanly immediately on mount (and whenever fallback source switches)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    let cancelled = false;
    setIsBuffering(true);

    const startPlay = async () => {
      vid.muted = false;
      vid.volume = 1;
      try {
        await vid.play();
        if (!cancelled) {
          setIsMuted(false);
          setIsPlaying(true);
          setNeedsPlayTap(false);
          setIsBuffering(false);
          scheduleHideControls();
        }
      } catch {
        // Fallback to muted autoplay if browser blocks audio
        if (cancelled) return;
        vid.muted = true;
        setIsMuted(true);
        try {
          await vid.play();
          if (!cancelled) {
            setIsPlaying(true);
            setNeedsPlayTap(false);
            setIsBuffering(false);
            scheduleHideControls();
          }
        } catch {
          if (!cancelled) {
            setNeedsPlayTap(true);
            setIsBuffering(false);
            setShowControls(true);
          }
        }
      }
    };

    void startPlay();

    return () => {
      cancelled = true;
    };
  }, [scheduleHideControls]);

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
    scheduleHideControls();
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextMuted = !vid.muted;
    vid.muted = nextMuted;
    if (!nextMuted) vid.volume = 1;
    setIsMuted(nextMuted);
    scheduleHideControls();
  };

  const handleRestart = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    void vid.play().catch(() => {});
    scheduleHideControls();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen API may be restricted inside sandboxed iframes; container already fills 100% viewport
    }
    scheduleHideControls();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextTime = Number(e.target.value);
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
    scheduleHideControls();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      dir="rtl"
      onMouseMove={scheduleHideControls}
      onPointerDown={() => scheduleHideControls()}
      className="absolute inset-0 z-[95] bg-black flex items-center justify-center overflow-hidden select-none"
    >
      {/* Fullscreen Developer Video */}
      <video
        ref={videoRef}
        src={DEVELOPER_INTRO_VIDEO_URL}
        preload="auto"
        playsInline
        disablePictureInPicture
        onClick={togglePlayPause}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          setNeedsPlayTap(false);
        }}
        onPause={() => {
          setIsPlaying(false);
          setShowControls(true);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onEnded={() => {
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          }
          onClose();
        }}
        onError={() => {
          onClose();
        }}
        className="w-full h-full object-contain bg-black cursor-pointer"
      />

      {/* Top Gradient Scrim + Return to Start Screen Bar */}
      <div
        className={`absolute top-0 inset-x-0 px-4 sm:px-6 py-4 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between gap-4 transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="min-w-0">
          <div className="text-sm sm:text-base font-black text-white truncate">
            المقدمة الرسمية — شعشبون
          </div>
          <div className="text-[11px] font-bold text-amber-300/90 truncate">
            عرض دعائي سينمائي · العودة تلقائياً بعد الانتهاء
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (document.fullscreenElement) {
              void document.exitFullscreen().catch(() => {});
            }
            onClose();
          }}
          className="px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white text-xs sm:text-sm font-black flex items-center gap-2 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
        >
          <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
          <span>العودة للبداية</span>
        </button>
      </div>

      {/* Buffering Spinner */}
      {isBuffering && !needsPlayTap && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
          <div className="w-12 h-12 rounded-full border-4 border-amber-400/25 border-t-amber-400 animate-spin" />
        </div>
      )}

      {/* Center Play Fallback only if browser strictly paused before interaction */}
      {needsPlayTap && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const vid = videoRef.current;
            if (!vid) return;
            vid.muted = false;
            vid.volume = 1;
            setIsMuted(false);
            void vid.play().catch(() => {});
          }}
          className="absolute z-20 px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center gap-2.5 shadow-2xl cursor-pointer transition-transform active:scale-95"
        >
          <Play className="w-5 h-5 fill-slate-950 shrink-0" />
          <span>تشغيل الفيديو</span>
        </button>
      )}

      {/* Bottom Theater Transport Controls */}
      <div
        className={`absolute bottom-0 inset-x-0 px-4 sm:px-6 pb-4 pt-8 bg-gradient-to-t from-black/90 via-black/55 to-transparent transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-w-5xl mx-auto space-y-2.5">
          {/* Interactive Progress Scrubber */}
          <div className="flex items-center gap-3" dir="ltr">
            <span className="text-[11px] font-bold text-slate-200 tabular-nums w-10 text-right shrink-0">
              {formatVideoTime(currentTime)}
            </span>
            <div className="relative flex-1 h-5 flex items-center">
              <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-orange-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration)}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                aria-label="شريط تقدم الفيديو"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums w-10 shrink-0">
              {formatVideoTime(duration)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
              </button>

              <button
                type="button"
                onClick={handleRestart}
                aria-label="إعادة من البداية"
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
                className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  isMuted
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                }`}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{isMuted ? 'تشغيل الصوت' : 'الصوت مفعل'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'تصغير الشاشة' : 'ملء الشاشة'}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
