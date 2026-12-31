import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Gamepad2,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  Skull,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { JafaritoMenuScene } from '../../game/jafarito3d/JafaritoMenuScene';
import {
  jafaritoAudio,
  JafaritoSubtitleState,
  JafaritoVoiceLineId,
} from '../../game/jafarito3d/jafaritoAudio';
import { JAFARITO_MENU_TAGLINE_AR } from '../../game/jafarito3d/jafaritoStory';
import {
  GameSettings,
  GraphicsQuality,
  JafaritoDifficulty,
  JafaritoSaveData,
} from '../../game/types';
import { PsControllerMapperModal } from '../PsControllerMapperModal';
import { GameEntryModeModal, UnifiedModeSelection } from '../GameEntryModeModal';

interface JafaritoMenuViewProps {
  save: JafaritoSaveData;
  settings: GameSettings;
  psConnected: boolean;
  isFirebaseAuthenticated: boolean;
  onlineUsername: string | null;
  playerId: string | null;
  entryError?: string | null;
  onStartSolo: (difficulty: JafaritoDifficulty, useCheckpoint: boolean) => void;
  onStartMultiplayer: (
    selection: UnifiedModeSelection,
    difficulty: JafaritoDifficulty
  ) => void | boolean | Promise<void | boolean>;
  onWatchStoryIntro: () => void;
  onOpenOnline: (tab?: 'coop' | 'bluetooth' | 'friends' | 'qr') => void;
  onUpdateSettings: (next: GameSettings) => void;
  onRequestExitToHub: () => void;
}

const DIFFICULTY_META: Array<{
  id: JafaritoDifficulty;
  titleAr: string;
  descAr: string;
  badgeClass: string;
}> = [
  {
    id: 'easy',
    titleAr: 'سهل (Easy)',
    descAr: 'حركة أبطأ للوحش وقصر مضيء للاستكشاف وحل الألغاز.',
    badgeClass: 'border-emerald-500/70 bg-emerald-950/60 text-emerald-200',
  },
  {
    id: 'medium',
    titleAr: 'متوسط (Medium)',
    descAr: 'تجربة الرعب المتوازنة — جعفريتو يطارد الضوضاء والأبواب.',
    badgeClass: 'border-amber-500/70 bg-amber-950/60 text-amber-200',
  },
  {
    id: 'hard',
    titleAr: 'صعب (Hard)',
    descAr: 'سرعة عالية وكشف لضوء الكشاف واستجابة حادة للأبواب.',
    badgeClass: 'border-orange-500/70 bg-orange-950/60 text-orange-200',
  },
  {
    id: 'impossible',
    titleAr: 'مستحيل (Impossible)',
    descAr: 'مطاردة قاتلة وسريعة في قصر مظلم بلا أي إضاءة من الثانية الأولى!',
    badgeClass: 'border-red-500/80 bg-red-950/75 text-red-200',
  },
];

const MENU_VOICE_SEQUENCE: JafaritoVoiceLineId[] = [
  'laugh_taunt',
  'monologue_forever',
  'house_intruder',
];

export const JafaritoMenuView: React.FC<JafaritoMenuViewProps> = ({
  save,
  settings,
  psConnected,
  isFirebaseAuthenticated,
  onlineUsername,
  playerId,
  entryError = null,
  onStartSolo,
  onStartMultiplayer,
  onWatchStoryIntro,
  onOpenOnline,
  onUpdateSettings,
  onRequestExitToHub,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<JafaritoMenuScene | null>(null);
  const voiceIdxRef = useRef(0);
  const unlockedOnceRef = useRef(false);

  const [difficulty, setDifficulty] = useState<JafaritoDifficulty>(save.lastDifficulty || 'medium');
  const [showEntryModeModal, setShowEntryModeModal] = useState(false);
  const [showDifficultyModal, setShowDifficultyModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showPsMapper, setShowPsMapper] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [subtitle, setSubtitle] = useState<JafaritoSubtitleState | null>(null);

  useEffect(() => {
    const unsub = jafaritoAudio.subscribeSubtitle(setSubtitle);
    return () => {
      unsub();
      jafaritoAudio.stopVoice();
    };
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const menuScene = new JafaritoMenuScene(el, settings, {
      onLightningFlash: () => jafaritoAudio.playThunder(0.72),
    });
    sceneRef.current = menuScene;
    jafaritoAudio.startAmbience('menu');

    const playNextMenuVoice = (force = false) => {
      const id = MENU_VOICE_SEQUENCE[voiceIdxRef.current % MENU_VOICE_SEQUENCE.length];
      voiceIdxRef.current += 1;
      jafaritoAudio.playVoiceLine(id, { force });
    };

    const initialTimer = window.setTimeout(() => playNextMenuVoice(true), 1200);
    const cycleTimer = window.setInterval(() => {
      if (!jafaritoAudio.isVoicePlaying()) {
        playNextMenuVoice(false);
      }
    }, 11500);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(cycleTimer);
      jafaritoAudio.stopVoice();
      jafaritoAudio.stopAmbience();
      menuScene.dispose();
      sceneRef.current = null;
    };
    // Mount once; settings updates forwarded below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.applySettings(settings);
    jafaritoAudio.applySettings(settings);
  }, [settings]);

  const totalWins = Object.values(save.winsByDifficulty).reduce((a, b) => a + (b || 0), 0);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-black text-white select-none flex flex-col"
      dir="rtl"
      onPointerDown={() => {
        jafaritoAudio.unlock();
        if (settings.musicEnabled) jafaritoAudio.startAmbience('menu');
        if (!unlockedOnceRef.current) {
          unlockedOnceRef.current = true;
          if (!jafaritoAudio.isVoicePlaying()) {
            const id = MENU_VOICE_SEQUENCE[voiceIdxRef.current % MENU_VOICE_SEQUENCE.length];
            voiceIdxRef.current += 1;
            jafaritoAudio.playVoiceLine(id, { force: true });
          }
        }
      }}
    >
      {/* Live 3D Face-to-Face Jafarito Horror Scene Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Crimson Blood Vignette Framing (No backdrop-blur over WebGL!) */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_58%_42%,transparent_26%,rgba(55,0,4,0.45)_68%,rgba(0,0,0,0.92)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/88 via-black/25 to-transparent" />

      {/* Top Status & Developer Strip (strict flex shrink-0 so nothing ever overlaps below!) */}
      <div className="relative z-10 shrink-0 flex items-center justify-between px-4 sm:px-6 pt-2.5 sm:pt-3.5 pb-1 gap-2">
        <div className="flex items-center gap-2 bg-zinc-950/92 border border-red-800/80 rounded-2xl px-3 py-1.5 shadow-xl">
          <Skull className="w-4 h-4 sm:w-5 sm:h-5 text-red-500" />
          <div>
            <div className="text-[11px] sm:text-xs font-black tracking-wider text-red-100">
              THE BUTCHER JAFARITO
            </div>
            <div className="text-[10px] font-black text-red-400">تطوير: SXF4</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {psConnected && (
            <div className="flex items-center gap-1.5 bg-indigo-950/90 border border-indigo-500/70 rounded-xl px-2.5 py-1 text-[11px] font-black text-indigo-200">
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>يد PS متصلة</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-zinc-950/90 border border-zinc-800 rounded-xl px-2.5 py-1 text-[11px] font-bold text-amber-300">
            <Trophy className="w-3.5 h-3.5" />
            <span>
              الهروب: {totalWins} · النهايات: {save.endingsUnlocked?.length ?? 0}/3
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              jafaritoAudio.unlock();
              const id = MENU_VOICE_SEQUENCE[voiceIdxRef.current % MENU_VOICE_SEQUENCE.length];
              voiceIdxRef.current += 1;
              jafaritoAudio.playVoiceLine(id, { force: true });
            }}
            className="px-2.5 h-8 sm:h-9 rounded-xl bg-red-950/90 border border-red-700/80 hover:border-red-400 text-[11px] font-black text-red-200 flex items-center gap-1.5 cursor-pointer"
            title="استمع لصوت السفاح"
          >
            <Volume2 className="w-3.5 h-3.5 text-red-400" />
            <span className="hidden sm:inline">صوت جعفريتو</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ ...settings, musicEnabled: !settings.musicEnabled })
            }
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-zinc-950/90 border border-zinc-800 hover:border-red-500 flex items-center justify-center cursor-pointer"
            title="صوت الرعب"
          >
            {settings.musicEnabled ? (
              <Volume2 className="w-4 h-4 text-red-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-zinc-500" />
            )}
          </button>
        </div>
      </div>

      {/* Main Side Menu Column (scroll-safe on compact mobile landscape screens!) */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center px-4 sm:px-9 pb-3">
        <div className="w-full max-w-[390px] max-h-full overflow-y-auto pr-0.5 py-1 space-y-2.5 sm:space-y-3.5">
          <div className="space-y-1">
            <span className="inline-block text-[10px] sm:text-[11px] font-black tracking-[0.25em] text-red-400 bg-red-950/70 border border-red-800/80 rounded-lg px-2 py-0.5">
              SXF4 HORROR EDITION
            </span>
            <h1 className="text-2xl sm:text-4xl font-black text-white drop-shadow-[0_4px_16px_rgba(220,38,38,0.6)]">
              السفاح جعفريتو
            </h1>
            <p className="text-[11px] sm:text-xs font-bold text-zinc-300 leading-relaxed">
              {JAFARITO_MENU_TAGLINE_AR}
            </p>
          </div>

          {/* Account & Player ID Chip if Online */}
          {onlineUsername && (
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl px-3 py-1.5 flex items-center justify-between text-xs">
              <span className="font-black text-zinc-200">{onlineUsername}</span>
              {playerId && (
                <span className="font-mono font-black text-red-400 bg-red-950/60 border border-red-800/60 px-2 py-0.5 rounded-lg">
                  {playerId}
                </span>
              )}
            </div>
          )}

          {/* Primary Menu Buttons */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowEntryModeModal(true)}
              className="w-full py-2.5 sm:py-3.5 px-4 sm:px-5 rounded-2xl bg-gradient-to-l from-red-700 via-red-600 to-rose-700 hover:brightness-110 text-white font-black text-sm sm:text-base flex items-center justify-between border border-red-400/50 shadow-[0_0_25px_rgba(185,28,28,0.45)] transition-transform active:scale-95 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                <span>PLAY · ابدأ الهروب</span>
              </span>
              <span className="text-[11px] bg-black/35 px-2.5 py-0.5 rounded-lg">
                {DIFFICULTY_META.find((d) => d.id === difficulty)?.titleAr.split(' ')[0]}
              </span>
            </button>

            {save.highestCheckpoint && (
              <button
                type="button"
                onClick={() => onStartSolo(save.highestCheckpoint!.difficulty, true)}
                className="w-full py-2 px-4 rounded-2xl bg-amber-950/85 hover:bg-amber-900/85 border border-amber-500/60 text-amber-200 font-black text-xs sm:text-sm flex items-center justify-between transition-transform active:scale-95 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4" />
                  <span>متابعة آخر نقطة حفظ</span>
                </span>
                <span className="text-[10px] font-bold">
                  الفصل {save.highestCheckpoint.chapterIndex ?? 1} · {save.highestCheckpoint.solvedPuzzleIds?.length ?? 0} ألغاز
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onWatchStoryIntro}
              className="w-full py-2 sm:py-2.5 px-4 rounded-2xl bg-zinc-950/92 hover:bg-zinc-900 border border-red-900/70 hover:border-red-500 text-red-200 font-black text-xs sm:text-sm flex items-center justify-between transition-transform active:scale-95 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-red-400" />
                <span>قصة القصر والافتتاحية</span>
              </span>
              <span className="text-[10px] text-red-400">6 فصول</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenOnline('coop')}
              className="w-full py-2 sm:py-2.5 px-4 rounded-2xl bg-zinc-950/92 hover:bg-zinc-900 border border-zinc-700 hover:border-red-500 text-zinc-100 font-black text-xs sm:text-sm flex items-center justify-between transition-transform active:scale-95 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-red-400" />
                <span>اللعب أونلاين وبلوتوث والأصدقاء (ID + QR)</span>
              </span>
              <span className="text-[10px] text-red-300">Co-op</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="py-2 sm:py-2.5 px-3 rounded-2xl bg-zinc-950/92 hover:bg-zinc-900 border border-zinc-700 hover:border-amber-500 text-zinc-100 font-black text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-amber-400 shrink-0" />
                <span>الإعدادات</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExitConfirm(true)}
                className="py-2 sm:py-2.5 px-3 rounded-2xl bg-zinc-950/85 hover:bg-rose-950/75 border border-zinc-800 hover:border-rose-600 text-zinc-300 hover:text-rose-200 font-black text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-rose-400 shrink-0" />
                <span>EXIT · خروج</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Spoken Arabic Subtitle Bar underneath Jafarito */}
      {subtitle?.visible && (
        <div className="pointer-events-none absolute bottom-3 inset-x-4 z-20 flex justify-center">
          <div className="max-w-2xl bg-black/90 border-2 border-red-700/85 rounded-2xl px-5 py-2 text-center shadow-[0_8px_32px_rgba(127,29,29,0.55)]">
            <div className="text-[11px] font-black text-red-400 mb-0.5">{subtitle.speakerAr}</div>
            <div className="text-xs sm:text-base font-black text-red-50 leading-relaxed">
              «{subtitle.textAr}»
            </div>
          </div>
        </div>
      )}

      {/* Unified 3-Option Entry Modal (Solo / Online Firebase / Offline Android Bluetooth) */}
      {showEntryModeModal && (
        <GameEntryModeModal
          gameId="jafarito_3d"
          gameTitleAr="السفاح جعفريتو — اختر طريقة الهروب"
          gameSubtitleAr="اختر اللعب الفردي عبر 6 فصول، أو الهروب الجماعي أونلاين، أو عبر البلوتوث بدون إنترنت"
          username={onlineUsername || 'ناجي_شجاع'}
          isFirebaseAuthenticated={isFirebaseAuthenticated}
          accentColor="red"
          defaultRoomPrefix="JAF"
          externalError={entryError}
          onSelectSolo={() => {
            setShowEntryModeModal(false);
            setShowDifficultyModal(true);
          }}
          onStartMultiplayer={async (sel) => {
            const ok = await onStartMultiplayer(sel, difficulty);
            if (ok !== false) {
              setShowEntryModeModal(false);
            }
            return ok;
          }}
          onOpenAuth={() => {
            setShowEntryModeModal(false);
            onOpenOnline('coop');
          }}
          onClose={() => setShowEntryModeModal(false)}
        />
      )}

      {/* Play / Difficulty Picker Modal */}
      {showDifficultyModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-red-700 rounded-3xl p-5 w-full max-w-lg space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">اختر مستوى الصعوبة</h2>
              <button
                type="button"
                onClick={() => setShowDifficultyModal(false)}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DIFFICULTY_META.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`text-right p-3 rounded-2xl border-2 transition-all cursor-pointer ${
                    difficulty === d.id
                      ? `${d.badgeClass} ring-2 ring-white/40`
                      : 'border-zinc-800 bg-zinc-900/75 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div className="font-black text-sm">{d.titleAr}</div>
                  <div className="text-[11px] opacity-85 mt-1 leading-snug">{d.descAr}</div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowDifficultyModal(false);
                onStartSolo(difficulty, false);
              }}
              className="w-full py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>دخول قصر السفاح الآن</span>
            </button>
          </div>
        </div>
      )}

      {/* Standalone Jafarito Settings Modal + 14-Button PS Mapper */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-zinc-700 rounded-3xl p-5 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">إعدادات السفاح جعفريتو</h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs font-bold">
              <div>
                <div className="flex justify-between mb-1 text-zinc-300">
                  <span>صوت أجواء الرعب</span>
                  <span>{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, musicVolume: Number(e.target.value) })
                  }
                  className="w-full accent-red-600"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 text-zinc-300">
                  <span>المؤثرات ونبضات القلب</span>
                  <span>{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, sfxVolume: Number(e.target.value) })
                  }
                  className="w-full accent-red-600"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 text-zinc-300">
                  <span>حساسية الكاميرا</span>
                  <span>{settings.cameraSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      cameraSensitivity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-red-600"
                />
              </div>

              <div>
                <div className="text-zinc-300 mb-1.5">جودة الرسوميات 3D</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, graphicsQuality: q })}
                      className={`py-2 rounded-xl border font-black cursor-pointer ${
                        settings.graphicsQuality === q
                          ? 'bg-red-600 border-red-400 text-white'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {q === 'low' ? 'منخفضة' : q === 'medium' ? 'متوسطة' : 'عالية'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPsMapper(true)}
                className="w-full py-2.5 rounded-xl bg-indigo-950 hover:bg-indigo-900 border border-indigo-500 text-indigo-200 font-black flex items-center justify-center gap-2 cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>تخصيص أزرار يد البلايستيشن (14 زراً)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showPsMapper && (
        <PsControllerMapperModal
          bindings={settings.psBindings}
          onSave={(psBindings) => onUpdateSettings({ ...settings, psBindings })}
          onClose={() => setShowPsMapper(false)}
        />
      )}

      {/* Required Exit Confirmation Dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-red-600 rounded-3xl p-6 w-full max-w-sm text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto" />
            <h3 className="text-xl font-black text-white">هل تريد الخروج؟ سيفوتك الكثير!</h3>
            <p className="text-xs font-bold text-zinc-400">
              العودة إلى شاشة الألعاب الرئيسية ستوقف جلسة الرعب الحالية.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  onRequestExitToHub();
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black cursor-pointer"
              >
                YES · نعم
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-black cursor-pointer"
              >
                NO · لا
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
