import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  BatteryCharging,
  BookOpen,
  Car,
  CheckCircle2,
  Cog,
  EyeOff,
  FileText,
  Flashlight,
  Footprints,
  Gamepad2,
  Hand,
  KeyRound,
  Lock,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Skull,
  Trophy,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import { jafaritoAudio, JafaritoSubtitleState } from '../../game/jafarito3d/jafaritoAudio';
import { JafaritoEngine, JafaritoHudSnapshot } from '../../game/jafarito3d/JafaritoEngine';
import {
  ESTATE_DISCOVERIES,
  ESTATE_SYMBOLS,
  EstateSymbolId,
  JafaritoStoryBeat,
} from '../../game/jafarito3d/jafaritoStory';
import { sharedMultiplayer } from '../../game/multiplayer/sharedMultiplayer';
import {
  GameSettings,
  GraphicsQuality,
  JafaritoAnimName,
  JafaritoCarPartId,
  JafaritoCheckpointData,
  JafaritoDifficulty,
  JafaritoEndingType,
  JafaritoToolId,
} from '../../game/types';
import { PsControllerMapperModal } from '../PsControllerMapperModal';

interface JafaritoPlayViewProps {
  difficulty: JafaritoDifficulty;
  settings: GameSettings;
  psConnected: boolean;
  isCoarsePointer: boolean;
  initialCheckpoint: JafaritoCheckpointData | null;
  coopSession: {
    roomCode: string;
    isHost: boolean;
    uid: string;
    username: string;
    transport?: 'online' | 'nearby';
  } | null;
  onUpdateSettings: (next: GameSettings) => void;
  onCheckpointUpdate: (cp: JafaritoCheckpointData) => void;
  onRecordCapture: () => void;
  onRecordEscape: (elapsedSec: number, endingType: JafaritoEndingType) => void;
  onExitToMenu: () => void;
}

const TOOL_LABELS_AR: Record<JafaritoToolId, { name: string; hint: string }> = {
  wrench: { name: 'مفتاح ربط ميكانيكي', hint: 'يُستخدم في غرفة الصيانة وأقفال الترس' },
  storage_key: { name: 'مفتاح غرفة التخزين', hint: 'يفتح باب غرفة التخزين المغلقة' },
  library_book: { name: 'المجلد الأحمر المشقوق', hint: 'يُوضع في خزانة المكتبة لفتح الممر السري' },
  basement_valve: { name: 'صمام الحديد الثقيل', hint: 'يُركّب في أنابيب القبو المظلم' },
  bolt_cutters: { name: 'قطّاعة الأقفال', hint: 'تقص السلاسل الحديدية عن البوابة الرئيسية' },
  brass_key: { name: 'مفتاح النحاس العتيق', hint: 'يفتح القفل النحاسي في البوابة الرئيسية' },
  gear_part: { name: 'الترس الميكانيكي', hint: 'يصلح آلية ترس البوابة الرئيسية' },
};

const CAR_PARTS_META: Array<{ id: JafaritoCarPartId; nameAr: string; hintAr: string }> = [
  { id: 'car_battery', nameAr: 'بطارية السيارة', hintAr: 'في القبو المظلم بعد إغلاق صمام البخار' },
  { id: 'engine_part', nameAr: 'قطعة المحرك', hintAr: 'تُفك في غرفة الصيانة بعد استخدام مفتاح الربط' },
  { id: 'fuel_can', nameAr: 'جالون الوقود', hintAr: 'داخل غرفة التخزين المغلقة' },
  { id: 'spare_wheel', nameAr: 'الإطار الاحتياطي', hintAr: 'في غرفة النوم الرئيسية بالطابق العلوي' },
  { id: 'car_key', nameAr: 'مفتاح تشغيل السيارة', hintAr: 'مخبأ خلف الممر السري للمكتبة' },
];

const INITIAL_HUD: JafaritoHudSnapshot = {
  stamina: 100,
  battery: 100,
  flashlightOn: true,
  noiseLevel: 0,
  isHiding: false,
  isCrouching: false,
  hidingLabelAr: null,
  monsterState: 'patrol',
  monsterDistance: 15,
  elapsedSec: 0,
  collectedTools: [],
  collectedCarParts: [],
  installedCarParts: [],
  unlockedLocks: [],
  solvedPuzzles: [],
  discoveredClues: [],
  carStarted: false,
  frontDoorUnlocked: false,
  promptTextAr: null,
  promptAction: 'none',
  objectiveAr: 'استكشف العقار، اجمع الأدوات والملاحظات، واختر مسار نجاتك.',
  alertToastAr: null,
};

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const JafaritoPlayView: React.FC<JafaritoPlayViewProps> = ({
  difficulty,
  settings,
  psConnected,
  isCoarsePointer,
  initialCheckpoint,
  coopSession,
  onUpdateSettings,
  onCheckpointUpdate,
  onRecordCapture,
  onRecordEscape,
  onExitToMenu,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JafaritoEngine | null>(null);

  const [hud, setHud] = useState<JafaritoHudSnapshot>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [showPsMapper, setShowPsMapper] = useState(false);

  // Interactive Estate Modals
  const [activeClueId, setActiveClueId] = useState<string | null>(null);
  const [showBagModal, setShowBagModal] = useState(false);

  const [showSurveillanceModal, setShowSurveillanceModal] = useState(false);
  const [survDials, setSurvDials] = useState<[number, number, number]>([1, 1, 3]);
  const [survError, setSurvError] = useState<string | null>(null);

  const [showGearModal, setShowGearModal] = useState(false);
  const [gearAngles, setGearAngles] = useState<[number, number, number]>([1, 2, 3]);
  const [gearError, setGearError] = useState<string | null>(null);

  const [showCarModal, setShowCarModal] = useState(false);
  const [showMainDoorModal, setShowMainDoorModal] = useState(false);

  const [showSymbolCipherModal, setShowSymbolCipherModal] = useState(false);
  const [cipherSelection, setCipherSelection] = useState<EstateSymbolId[]>([]);
  const [cipherError, setCipherError] = useState<string | null>(null);

  const [outcome, setOutcome] = useState<{
    kind: 'gameover' | 'victory';
    endingType?: JafaritoEndingType;
    messageAr: string;
    elapsedSec: number;
  } | null>(null);
  const [finalePhase, setFinalePhase] = useState<'cutscene' | 'credits'>('credits');
  const [finaleStep, setFinaleStep] = useState(0);
  const [subtitle, setSubtitle] = useState<JafaritoSubtitleState | null>(null);
  const [storyBeat, setStoryBeat] = useState<JafaritoStoryBeat | null>(null);
  const storyBeatTimerRef = useRef<number | null>(null);

  // Touch joystick & look tracking
  const joyRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const [runNonce, setRunNonce] = useState(0);

  const anyModalOpen =
    paused ||
    Boolean(activeClueId) ||
    showBagModal ||
    showSurveillanceModal ||
    showGearModal ||
    showCarModal ||
    showMainDoorModal ||
    showSymbolCipherModal ||
    Boolean(outcome);

  useEffect(() => {
    const unsub = jafaritoAudio.subscribeSubtitle(setSubtitle);
    return () => {
      unsub();
      jafaritoAudio.stopVoice();
      if (storyBeatTimerRef.current !== null) {
        window.clearTimeout(storyBeatTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (outcome?.kind !== 'victory') return;
    setFinalePhase('cutscene');
    setFinaleStep(0);
    jafaritoAudio.startAmbience('ending');
    if (outcome.endingType === 'car') {
      jafaritoAudio.playEscapeCarHorn();
    } else {
      jafaritoAudio.playDoorSound('open');
    }
    const tThunder = window.setTimeout(() => jafaritoAudio.playThunder(0.95), 900);
    const tBeat1 = window.setTimeout(() => setFinaleStep(1), 2400);
    const tVoice = window.setTimeout(() => {
      setFinaleStep(2);
      jafaritoAudio.playVoiceLine('monologue_forever', { force: true });
    }, 4200);
    const tCredits = window.setTimeout(() => {
      setFinalePhase('credits');
    }, 11500);

    return () => {
      window.clearTimeout(tThunder);
      window.clearTimeout(tBeat1);
      window.clearTimeout(tVoice);
      window.clearTimeout(tCredits);
    };
  }, [outcome]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const nearbySurvivors = new Map<
      string,
      {
        uid: string;
        username: string;
        alive: boolean;
        escaped: boolean;
        x?: number;
        y?: number;
        z?: number;
        yaw?: number;
        flashlightOn?: boolean;
        hiding?: boolean;
      }
    >();
    let unsubNearby: (() => void) | null = null;
    const useNearby = Boolean(coopSession);

    if (coopSession) {
      unsubNearby = sharedMultiplayer.subscribeNearbyPackets((pkt) => {
        if (pkt.gameId !== 'jafarito' || pkt.fromUid === coopSession.uid) return;
        if (pkt.kind === 'player_state' && pkt.data.survivor) {
          const s = pkt.data.survivor as {
            uid: string;
            username: string;
            alive: boolean;
            escaped: boolean;
            x?: number;
            y?: number;
            z?: number;
            yaw?: number;
            flashlightOn?: boolean;
            hiding?: boolean;
          };
          nearbySurvivors.set(s.uid, s);
          engineRef.current?.syncRemoteSurvivors(Array.from(nearbySurvivors.values()), coopSession.uid);
        } else if (pkt.kind === 'event' && pkt.data.eventType === 'monster_state') {
          engineRef.current?.applyRemoteMonsterState({
            x: Number(pkt.data.x ?? 0),
            y: Number(pkt.data.y ?? 0),
            z: Number(pkt.data.z ?? 0),
            yaw: Number(pkt.data.yaw ?? 0),
            anim: (pkt.data.anim as JafaritoAnimName) || 'walk',
            state: String(pkt.data.state ?? 'patrol'),
          });
        } else if (pkt.kind === 'event' && pkt.data.eventType === 'world_event') {
          engineRef.current?.applyRemoteWorldEvent(
            String(pkt.data.kind ?? ''),
            String(pkt.data.targetId ?? ''),
            pkt.data.value
          );
        }
      });
    }

    const engine = new JafaritoEngine(el, {
      difficulty,
      settings,
      isOnlineCoop: Boolean(coopSession),
      isCoopHost: coopSession?.isHost ?? true,
      initialCheckpoint,
      callbacks: {
        onHudUpdate: (snap) => setHud(snap),
        onStoryBeat: (beat) => {
          setStoryBeat(beat);
          if (storyBeatTimerRef.current !== null) {
            window.clearTimeout(storyBeatTimerRef.current);
          }
          storyBeatTimerRef.current = window.setTimeout(() => {
            setStoryBeat(null);
            storyBeatTimerRef.current = null;
          }, 7500);
        },
        onOpenDiscovery: (clueId) => {
          setActiveClueId(clueId);
          engineRef.current?.setPaused(true);
        },
        onOpenSurveillancePuzzle: () => {
          setSurvDials([1, 2, 3]);
          setSurvError(null);
          setShowSurveillanceModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenGearPuzzle: () => {
          setGearAngles([1, 2, 3]);
          setGearError(null);
          setShowGearModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenCarAssemblyModal: () => {
          setShowCarModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenMainDoorLocksModal: () => {
          setShowMainDoorModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenSymbolCipherModal: () => {
          setCipherSelection([]);
          setCipherError(null);
          setShowMainDoorModal(false);
          setShowSymbolCipherModal(true);
          engineRef.current?.setPaused(true);
        },
        onRequestPause: () => {
          setPaused((prev) => {
            const next = !prev;
            engineRef.current?.setPaused(next);
            return next;
          });
        },
        onCheckpointUpdate,
        onGameOver: (reasonAr, elapsedSec) => {
          setStoryBeat(null);
          onRecordCapture();
          setOutcome({ kind: 'gameover', messageAr: reasonAr, elapsedSec });
        },
        onVictory: (elapsedSec, endingType) => {
          setStoryBeat(null);
          onRecordEscape(elapsedSec, endingType);
          setOutcome({
            kind: 'victory',
            endingType,
            messageAr:
              endingType === 'car'
                ? 'شغّلتَ سيارة المرآب واخترقتَ بوابة العقار المهجور وسط العاصفة، تاركاً جعفريتو في الظلام خلفك!'
                : 'فككتَ أقفال البوابة الرئيسية الأربعة وركضتَ عبر الساحة نحو الطريق الحر رغم مطاردة جعفريتو!',
            elapsedSec,
          });
        },
        onEmitPlayerState: (st) => {
          if (useNearby && coopSession) {
            sharedMultiplayer.sendNearbyGamePacket('jafarito', 'player_state', {
              survivor: {
                uid: coopSession.uid,
                username: coopSession.username,
                alive: true,
                escaped: false,
                ...st,
              },
            });
          }
        },
        onEmitMonsterState: (st) => {
          if (useNearby) {
            sharedMultiplayer.sendNearbyGamePacket('jafarito', 'event', {
              eventType: 'monster_state',
              ...st,
            });
          }
        },
        onEmitWorldEvent: (kind, targetId, value) => {
          if (useNearby) {
            sharedMultiplayer.sendNearbyGamePacket('jafarito', 'event', {
              eventType: 'world_event',
              kind,
              targetId,
              value,
            });
          }
        },
      },
    });
    engineRef.current = engine;

    return () => {
      unsubNearby?.();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, runNonce]);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  const showTouch =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isCoarsePointer && !psConnected);

  const handleSurvSubmit = () => {
    // Target frequencies are [3, 1, 4]
    if (survDials[0] === 3 && survDials[1] === 1 && survDials[2] === 4) {
      setShowSurveillanceModal(false);
      engineRef.current?.setPaused(false);
      engineRef.current?.completeSurveillancePuzzle();
    } else {
      jafaritoAudio.playLockClick(false);
      setSurvError('الموجات غير متطابقة! اضبط القنوات إلى: (3 - 1 - 4)');
    }
  };

  const handleGearSubmit = () => {
    // Target notch alignment is [0, 0, 0]
    if (gearAngles[0] === 0 && gearAngles[1] === 0 && gearAngles[2] === 0) {
      setShowGearModal(false);
      engineRef.current?.setPaused(false);
      engineRef.current?.completeGearPuzzle();
    } else {
      jafaritoAudio.playLockClick(false);
      setGearError('محاذاة التروس غير مكتملة — وجّه جميع الأسهم نحو علامة القفل العليا (✓)!');
    }
  };

  const handleCipherSubmit = () => {
    if (cipherSelection.length < 4) {
      setCipherError('اختر 4 رموز بالترتيب الصحيح.');
      return;
    }
    const ok = engineRef.current?.solveSymbolCipher(cipherSelection);
    if (ok) {
      setShowSymbolCipherModal(false);
      engineRef.current?.setPaused(false);
    } else {
      setCipherError('التسلسل خاطئ! راجع ملاحظات الرموز الأربعة في الحقيبة.');
    }
  };

  const activeClue = activeClueId ? ESTATE_DISCOVERIES[activeClueId] : null;
  const unlockedMainLocksCount = [
    'main_chain_lock',
    'main_brass_lock',
    'main_gear_lock',
    'main_cipher_lock',
  ].filter((id) => hud.unlockedLocks.includes(id as never)).length;

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-black text-white select-none"
      dir="rtl"
    >
      {/* 3D First-Person Survival Engine Viewport */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Hiding Slit Vignette */}
      {hud.isHiding && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between">
          <div className="h-[22%] bg-black/95 border-b-2 border-zinc-800" />
          <div className="text-center text-xs font-black text-amber-300 bg-black/80 mx-auto px-4 py-1.5 rounded-xl border border-amber-600/60">
            <EyeOff className="w-3.5 h-3.5 inline ml-1.5" />
            {hud.hidingLabelAr || 'أنت مختبئ الآن — التزم الصمت'}
          </div>
          <div className="h-[22%] bg-black/95 border-t-2 border-zinc-800" />
        </div>
      )}

      {/* Proximity Danger Red Edge Vignette */}
      {hud.monsterDistance < 7.5 && !outcome && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: `radial-gradient(circle, transparent 52%, rgba(185, 28, 28, ${Math.min(
              0.65,
              (7.5 - hud.monsterDistance) * 0.1
            )}) 100%)`,
          }}
        />
      )}

      {/* Center Reticle */}
      {!anyModalOpen && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <div className="w-2 h-2 rounded-full bg-white/80 border border-black" />
        </div>
      )}

      {/* Top HUD: Objective + Dual Escape Progress + Bag + Timer + Pause */}
      <div className="pointer-events-none absolute top-2 inset-x-2 sm:inset-x-4 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="bg-zinc-950/90 border border-red-800/75 rounded-2xl px-3 py-1.5 max-w-md shadow-xl">
          <div className="text-[10px] font-black text-red-400">العقار المهجور · SXF4</div>
          <div className="text-xs font-black text-zinc-100 leading-snug">{hud.objectiveAr}</div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="bg-zinc-950/92 border border-sky-700/70 rounded-xl px-2.5 py-1 text-[11px] font-black text-sky-300 flex items-center gap-1 whitespace-nowrap">
            <Car className="w-3.5 h-3.5" />
            <span>السيارة {hud.installedCarParts.length}/5</span>
          </div>

          <div className="bg-zinc-950/92 border border-amber-700/70 rounded-xl px-2.5 py-1 text-[11px] font-black text-amber-300 flex items-center gap-1 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5" />
            <span>البوابة {unlockedMainLocksCount}/4</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowBagModal(true);
              engineRef.current?.setPaused(true);
            }}
            className="bg-zinc-950/92 border border-zinc-600 hover:border-amber-400 rounded-xl px-2.5 py-1 text-[11px] font-black text-zinc-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Backpack className="w-3.5 h-3.5 text-amber-400" />
            <span>الحقيبة ({hud.collectedTools.length + hud.collectedCarParts.length})</span>
            {hud.discoveredClues.length > 0 && (
              <span className="bg-purple-700/80 text-white text-[10px] px-1.5 rounded-md">
                {hud.discoveredClues.length}📜
              </span>
            )}
          </button>

          <div className="bg-zinc-950/92 border border-zinc-700 rounded-xl px-2.5 py-1 text-xs font-mono font-black text-zinc-200 whitespace-nowrap">
            {formatSec(hud.elapsedSec)}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !paused;
              setPaused(next);
              engineRef.current?.setPaused(next);
            }}
            className="w-9 h-9 rounded-xl bg-zinc-950/92 border border-zinc-700 hover:border-red-500 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Alert Toast Banner */}
      {hud.alertToastAr && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 bg-red-950/95 border border-red-500 rounded-2xl px-4 py-1.5 text-xs font-black text-red-100 shadow-2xl whitespace-nowrap">
          {hud.alertToastAr}
        </div>
      )}

      {/* Dynamic In-Game Horror Story Beat Banner */}
      {storyBeat && !anyModalOpen && (
        <div className="pointer-events-none absolute top-[4.5rem] right-3 sm:right-5 z-20 max-w-sm bg-zinc-950/95 border-r-4 border-red-600 border-y border-l border-red-900/70 rounded-2xl px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.8)]">
          <div className="text-[10px] font-black tracking-wide text-red-400">
            {storyBeat.chapterAr}
          </div>
          <p className="text-[11px] sm:text-xs font-bold text-zinc-100 leading-relaxed mt-0.5">
            {storyBeat.textAr}
          </p>
        </div>
      )}

      {/* Interactive Context Prompt */}
      {hud.promptTextAr && !anyModalOpen && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => engineRef.current?.triggerInteract()}
            className="bg-zinc-950/95 hover:bg-red-950 border-2 border-amber-400 rounded-2xl px-4 py-2 text-xs sm:text-sm font-black text-amber-200 flex items-center gap-2 shadow-2xl cursor-pointer whitespace-nowrap"
          >
            <Hand className="w-4 h-4 text-amber-300" />
            <span>[E] {hud.promptTextAr}</span>
          </button>
        </div>
      )}

      {/* Synchronized Arabic Subtitles when Jafarito Speaks in-game */}
      {subtitle?.visible && outcome?.kind !== 'victory' && (
        <div className="pointer-events-none fixed bottom-6 inset-x-4 z-50 flex justify-center">
          <div className="max-w-xl bg-black/92 border-2 border-red-700/85 rounded-2xl px-5 py-2 text-center shadow-[0_8px_28px_rgba(127,29,29,0.55)]">
            <div className="text-[10px] font-black text-red-400">{subtitle.speakerAr}</div>
            <div className="text-sm sm:text-base font-black text-red-50 leading-snug">
              «{subtitle.textAr}»
            </div>
          </div>
        </div>
      )}

      {/* Bottom Bars: Stamina + Battery + Noise + Flashlight Toggle */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-1.5 bg-zinc-950/90 border border-zinc-800 rounded-2xl p-2.5 w-48 sm:w-56">
        <div className="flex items-center justify-between text-[10px] font-black text-zinc-300">
          <span className="flex items-center gap-1">
            <BatteryCharging className="w-3.5 h-3.5 text-amber-400" />
            الكشاف ({hud.battery}%)
          </span>
          <button
            type="button"
            onClick={() => engineRef.current?.toggleFlashlight()}
            className={`pointer-events-auto px-2 py-0.5 rounded-lg text-[10px] font-black cursor-pointer whitespace-nowrap ${
              hud.flashlightOn ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {hud.flashlightOn ? 'مفتوح [F]' : 'مطفأ [F]'}
          </button>
        </div>
        <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-100 ${
              hud.battery > 20 ? 'bg-amber-400' : 'bg-red-500'
            }`}
            style={{ width: `${hud.battery}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[10px] font-black text-zinc-300 mt-0.5">
          <span className="flex items-center gap-1">
            <Footprints className="w-3 h-3 text-emerald-400" />
            اللياقة ({hud.stamina}%)
          </span>
          <span className={hud.noiseLevel > 50 ? 'text-red-400' : 'text-zinc-400'}>
            ضوضاء {hud.noiseLevel}%
          </span>
        </div>
        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div className="h-full bg-emerald-400" style={{ width: `${hud.stamina}%` }} />
        </div>
      </div>

      {/* Touch Controls Overlay for Mobile / Tablet */}
      {showTouch && !anyModalOpen && (
        <>
          <div
            className="absolute right-0 top-16 bottom-28 w-1/2 z-10 touch-none"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              if (!t || lookTouchRef.current) return;
              lookTouchRef.current = { id: t.identifier, lastX: t.clientX, lastY: t.clientY };
            }}
            onTouchMove={(e) => {
              if (!lookTouchRef.current) return;
              const t = Array.from(e.changedTouches).find(
                (ch) => ch.identifier === lookTouchRef.current?.id
              );
              if (!t) return;
              engineRef.current?.addLookDelta(
                t.clientX - lookTouchRef.current.lastX,
                t.clientY - lookTouchRef.current.lastY
              );
              lookTouchRef.current.lastX = t.clientX;
              lookTouchRef.current.lastY = t.clientY;
            }}
            onTouchEnd={(e) => {
              if (
                Array.from(e.changedTouches).some((ch) => ch.identifier === lookTouchRef.current?.id)
              ) {
                lookTouchRef.current = null;
              }
            }}
          />

          <div
            className="absolute bottom-28 left-4 z-20 w-28 h-28 rounded-full bg-zinc-950/75 border-2 border-zinc-600/80 flex items-center justify-center touch-none"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              if (!t) return;
              const rect = e.currentTarget.getBoundingClientRect();
              joyRef.current = {
                id: t.identifier,
                cx: rect.left + rect.width / 2,
                cy: rect.top + rect.height / 2,
              };
            }}
            onTouchMove={(e) => {
              if (!joyRef.current) return;
              const t = Array.from(e.changedTouches).find((ch) => ch.identifier === joyRef.current?.id);
              if (!t) return;
              const dx = Math.max(-42, Math.min(42, t.clientX - joyRef.current.cx));
              const dy = Math.max(-42, Math.min(42, t.clientY - joyRef.current.cy));
              setJoyKnob({ x: dx, y: dy });
              engineRef.current?.setTouchMove(dx / 42, -dy / 42);
            }}
            onTouchEnd={() => {
              joyRef.current = null;
              setJoyKnob({ x: 0, y: 0 });
              engineRef.current?.setTouchMove(0, 0);
            }}
          >
            <div
              className="w-11 h-11 rounded-full bg-red-600/85 border border-white/60"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          <div className="absolute bottom-4 right-4 z-20 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleFlashlight()}
              className="px-3 py-2.5 rounded-2xl bg-zinc-950/90 border border-amber-500 text-amber-300 font-black text-xs cursor-pointer flex items-center gap-1"
            >
              <Flashlight className="w-4 h-4" />
              <span>كشاف</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.triggerInteract()}
              className="px-3 py-2.5 rounded-2xl bg-red-700/95 border border-red-400 text-white font-black text-xs cursor-pointer"
            >
              تفاعل
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleCrouch()}
              className="px-3 py-2 rounded-2xl bg-zinc-950/90 border border-zinc-700 text-zinc-200 font-black text-xs cursor-pointer"
            >
              {hud.isCrouching ? 'وقوف' : 'انحناء'}
            </button>
            <button
              type="button"
              onTouchStart={() => engineRef.current?.setTouchSprint(true)}
              onTouchEnd={() => engineRef.current?.setTouchSprint(false)}
              className="px-3 py-2 rounded-2xl bg-zinc-950/90 border border-emerald-500/70 text-emerald-300 font-black text-xs cursor-pointer"
            >
              جري
            </button>
          </div>
        </>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: SURVEILLANCE CAMERA SYNC PUZZLE                          */}
      {/* ================================================================= */}
      {showSurveillanceModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-emerald-500 rounded-3xl p-5 w-full max-w-sm space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-emerald-300 flex items-center gap-2">
                <Radio className="w-5 h-5" />
                <span>مزامنة كاميرات المراقبة</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowSurveillanceModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-300">
              اضبط تردد الكاميرات الثلاث على الإشارة الهدف (<span className="font-mono text-emerald-300">3 - 1 - 4</span>) لفتح صندوق مفتاح التخزين:
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="bg-zinc-900 border border-zinc-700 rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-black text-zinc-400">قناة #{idx + 1}</div>
                  <div className="text-2xl font-mono font-black text-emerald-300">{survDials[idx]}</div>
                  <button
                    type="button"
                    onClick={() => {
                      jafaritoAudio.playKeypadTone('beep');
                      setSurvDials((prev) => {
                        const next = [...prev] as [number, number, number];
                        next[idx] = (next[idx] % 4) + 1;
                        return next;
                      });
                    }}
                    className="w-full py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black cursor-pointer"
                  >
                    تبديل
                  </button>
                </div>
              ))}
            </div>
            {survError && <p className="text-xs font-bold text-rose-400">{survError}</p>}
            <button
              type="button"
              onClick={handleSurvSubmit}
              className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm cursor-pointer"
            >
              تأكيد المزامنة وفتح المفتاح
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: MAINTENANCE MECHANICAL GEAR CALIBRATION PUZZLE            */}
      {/* ================================================================= */}
      {showGearModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-orange-500 rounded-3xl p-5 w-full max-w-sm space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-orange-300 flex items-center gap-2">
                <Cog className="w-5 h-5" />
                <span>فك آلية التروس الميكانيكية</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowGearModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-300">
              استخدم مفتاح الربط لتدوير التروس الثلاثة حتى تتطابق جميعها عند نقطة القفل العليا (✓):
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {['ترس #1', 'ترس #2', 'ترس #3'].map((label, idx) => {
                const aligned = gearAngles[idx] === 0;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      jafaritoAudio.playCarRepair();
                      setGearAngles((prev) => {
                        const next = [...prev] as [number, number, number];
                        next[idx] = (next[idx] + 1) % 4;
                        return next;
                      });
                    }}
                    className={`py-4 px-2 rounded-2xl border-2 cursor-pointer space-y-1 transition-all ${
                      aligned
                        ? 'bg-emerald-950/80 border-emerald-400 text-emerald-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-orange-400'
                    }`}
                  >
                    <Cog
                      className="w-8 h-8 mx-auto transition-transform"
                      style={{ transform: `rotate(${gearAngles[idx] * 90}deg)` }}
                    />
                    <div className="text-xs font-black">{label}</div>
                    <div className="text-[11px] font-bold">
                      {aligned ? 'محاذاة ✓' : `زاوية ${gearAngles[idx] * 90}°`}
                    </div>
                  </button>
                );
              })}
            </div>
            {gearError && <p className="text-xs font-bold text-rose-400">{gearError}</p>}
            <button
              type="button"
              onClick={handleGearSubmit}
              className="w-full py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-black text-sm cursor-pointer"
            >
              سحب قطعة المحرك والترس
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: GARAGE MULTI-PART CAR ASSEMBLY & IGNITION                */}
      {/* ================================================================= */}
      {showCarModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-sky-500 rounded-3xl p-5 w-full max-w-md space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-sky-300 flex items-center gap-2">
                <Car className="w-5 h-5" />
                <span>تجهيز سيارة الهروب ({hud.installedCarParts.length}/5)</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCarModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-400">
              ثبّت القطع الخمس التي جمعتها واحدة تلو الأخرى لتشغيل السيارة وكسر بوابة المرآب:
            </p>
            <div className="space-y-2">
              {CAR_PARTS_META.map((part) => {
                const collected = hud.collectedCarParts.includes(part.id);
                const installed = hud.installedCarParts.includes(part.id);
                return (
                  <div
                    key={part.id}
                    className={`rounded-2xl border p-3 flex items-center justify-between gap-2 ${
                      installed
                        ? 'bg-emerald-950/60 border-emerald-500/70'
                        : collected
                        ? 'bg-sky-950/60 border-sky-500/70'
                        : 'bg-zinc-900/80 border-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black text-white">{part.nameAr}</div>
                      <div className="text-[11px] font-bold text-zinc-400">
                        {installed
                          ? 'مثبّت في السيارة ✓'
                          : collected
                          ? 'موجود في حقيبتك — جاهز للتركيب'
                          : part.hintAr}
                      </div>
                    </div>
                    {installed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : collected ? (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.installCarPart(part.id)}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black cursor-pointer shrink-0"
                      >
                        تركيب
                      </button>
                    ) : (
                      <span className="text-[11px] font-black text-zinc-500 shrink-0">مفقود</span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={hud.installedCarParts.length < 5}
              onClick={() => {
                const started = engineRef.current?.startCarAndEscape();
                if (started) {
                  setShowCarModal(false);
                  engineRef.current?.setPaused(false);
                }
              }}
              className={`w-full py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition-all ${
                hud.installedCarParts.length >= 5
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-lg'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              <Car className="w-4 h-4" />
              <span>
                {hud.installedCarParts.length >= 5
                  ? 'تشغيل السيارة والهروب الآن!'
                  : `أكمل تركيب القطع أولاً (${hud.installedCarParts.length}/5)`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: MAIN EXIT DOOR MULTI-STAGE LOCK PANEL                    */}
      {/* ================================================================= */}
      {showMainDoorModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-amber-500 rounded-3xl p-5 w-full max-w-md space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-300 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5" />
                <span>أقفال البوابة الرئيسية ({unlockedMainLocksCount}/4)</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowMainDoorModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-400">
              البوابة محصّنة بأربعة أقفال مستقلة. افتحها جميعاً للخروج عبر الساحة إلى الحرية:
            </p>
            <div className="space-y-2">
              {[
                {
                  id: 'main_chain_lock' as const,
                  title: '1. السلاسل الحديدية الثقيلة',
                  req: 'تتطلب قطّاعة الأقفال (غرفة التخزين)',
                  ready: hud.collectedTools.includes('bolt_cutters'),
                },
                {
                  id: 'main_brass_lock' as const,
                  title: '2. القفل النحاسي العتيق',
                  req: 'يتطلب مفتاح النحاس (وراء الممر السري للمكتبة)',
                  ready: hud.collectedTools.includes('brass_key'),
                },
                {
                  id: 'main_gear_lock' as const,
                  title: '3. آلية الترس المكسورة',
                  req: 'تتطلب الترس الميكانيكي + مفتاح الربط (غرفة الصيانة)',
                  ready:
                    hud.collectedTools.includes('gear_part') &&
                    hud.collectedTools.includes('wrench'),
                },
                {
                  id: 'main_cipher_lock' as const,
                  title: '4. قفل الرموز الأثري (4 رموز)',
                  req: 'يتطلب إدخال التسلسل المكتشف من الملاحظات',
                  ready: true,
                },
              ].map((lk) => {
                const open = hud.unlockedLocks.includes(lk.id);
                return (
                  <div
                    key={lk.id}
                    className={`rounded-2xl border p-3 flex items-center justify-between gap-2 ${
                      open
                        ? 'bg-emerald-950/60 border-emerald-500/70'
                        : 'bg-zinc-900/85 border-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black text-white">{lk.title}</div>
                      <div className="text-[11px] font-bold text-zinc-400">
                        {open ? 'تم الفتح ✓' : lk.req}
                      </div>
                    </div>
                    {open ? (
                      <Unlock className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const res = engineRef.current?.unlockMainDoorStage(lk.id);
                          if (res && unlockedMainLocksCount + 1 >= 4) {
                            setShowMainDoorModal(false);
                            engineRef.current?.setPaused(false);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer shrink-0 ${
                          lk.ready
                            ? 'bg-amber-600 hover:bg-amber-500 text-white'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        فتح القفل
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 5: ANCIENT 4-SYMBOL CIPHER PUZZLE                           */}
      {/* ================================================================= */}
      {showSymbolCipherModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-purple-500 rounded-3xl p-5 w-full max-w-sm space-y-3.5 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-purple-300">قفل الرموز الأثري (4 رموز)</h3>
              <button
                type="button"
                onClick={() => {
                  setShowSymbolCipherModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] font-bold text-zinc-300">
              أدخل الرموز الأربعة بالترتيب الصحيح الذي عثرت عليه في غرف المنزل:
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((slot) => {
                const sym = ESTATE_SYMBOLS.find((s) => s.id === cipherSelection[slot]);
                return (
                  <div
                    key={slot}
                    className="h-14 rounded-2xl bg-black border border-purple-700/70 flex flex-col items-center justify-center"
                  >
                    <span className="text-xl">{sym ? sym.glyph : '•'}</span>
                    <span className="text-[10px] font-bold text-purple-300">
                      {sym ? sym.labelAr : `#${slot + 1}`}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ESTATE_SYMBOLS.map((sym) => (
                <button
                  key={sym.id}
                  type="button"
                  onClick={() => {
                    jafaritoAudio.playKeypadTone('beep');
                    setCipherError(null);
                    setCipherSelection((prev) =>
                      prev.length < 4 ? [...prev, sym.id] : prev
                    );
                  }}
                  className="py-2 rounded-xl bg-zinc-900 hover:bg-purple-950 border border-zinc-700 hover:border-purple-400 text-xs font-black cursor-pointer flex items-center justify-center gap-1"
                >
                  <span className="text-base">{sym.glyph}</span>
                  <span>{sym.labelAr}</span>
                </button>
              ))}
            </div>
            {cipherError && <p className="text-xs font-bold text-rose-400">{cipherError}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setCipherSelection([]);
                  setCipherError(null);
                }}
                className="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-black cursor-pointer"
              >
                مسح الترتيب
              </button>
              <button
                type="button"
                onClick={handleCipherSubmit}
                className="py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black cursor-pointer"
              >
                فتح قفل الرموز
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 6: DISCOVERY NOTE / RECORDING READER                        */}
      {/* ================================================================= */}
      {activeClue && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-amber-500/80 rounded-3xl p-5 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <div>
                  <div className="text-[10px] font-black text-amber-400">{activeClue.locationAr}</div>
                  <h3 className="text-sm font-black text-white">{activeClue.titleAr}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveClueId(null);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-bold text-zinc-200 leading-loose bg-zinc-900/75 border border-zinc-800 rounded-2xl p-4">
              {activeClue.bodyAr}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveClueId(null);
                engineRef.current?.setPaused(false);
              }}
              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-sm cursor-pointer"
            >
              حفظ في السجل والمتابعة
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 7: INVENTORY BAG & DISCOVERY JOURNAL                        */}
      {/* ================================================================= */}
      {showBagModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-zinc-600 rounded-3xl p-5 w-full max-w-lg space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Backpack className="w-5 h-5 text-amber-400" />
                <span>حقيبة الأدوات وسجل الأسرار</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowBagModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4" />
                <span>الأدوات والمفاتيح ({hud.collectedTools.length})</span>
              </div>
              {hud.collectedTools.length === 0 ? (
                <div className="text-xs text-zinc-500 bg-zinc-900/60 rounded-xl p-3">
                  لم تعثر على أدوات بعد. فتّش المطبخ وغرفة المراقبة والطابق العلوي.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {hud.collectedTools.map((tid) => (
                    <div key={tid} className="bg-zinc-900 border border-zinc-700 rounded-xl p-2.5">
                      <div className="text-xs font-black text-white">{TOOL_LABELS_AR[tid].name}</div>
                      <div className="text-[10px] font-bold text-zinc-400 mt-0.5">
                        {TOOL_LABELS_AR[tid].hint}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                <Car className="w-4 h-4" />
                <span>قطع السيارة ({hud.collectedCarParts.length}/5)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CAR_PARTS_META.map((cp) => {
                  const has = hud.collectedCarParts.includes(cp.id);
                  const inst = hud.installedCarParts.includes(cp.id);
                  return (
                    <div
                      key={cp.id}
                      className={`rounded-xl border p-2.5 text-xs ${
                        inst
                          ? 'bg-emerald-950/50 border-emerald-600/60 text-emerald-200'
                          : has
                          ? 'bg-sky-950/50 border-sky-600/60 text-sky-200'
                          : 'bg-zinc-900/50 border-zinc-800 text-zinc-500'
                      }`}
                    >
                      <div className="font-black">
                        {cp.nameAr} {inst ? '✓ مركّبة' : has ? '✓ في الحقيبة' : '— مفقودة'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-black text-purple-300 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                <span>الملاحظات والتسجيلات المكتشفة ({hud.discoveredClues.length})</span>
              </div>
              {hud.discoveredClues.length === 0 ? (
                <div className="text-xs text-zinc-500 bg-zinc-900/60 rounded-xl p-3">
                  اقرأ الأوراق وشغّل أشرطة التسجيل داخل الغرف لكشف أسرار العقار ورموز الأقفال.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {hud.discoveredClues.map((cid) => {
                    const item = ESTATE_DISCOVERIES[cid];
                    if (!item) return null;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          setShowBagModal(false);
                          setActiveClueId(cid);
                        }}
                        className="w-full text-right bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-xl p-2.5 cursor-pointer"
                      >
                        <div className="text-xs font-black text-amber-200">{item.titleAr}</div>
                        <div className="text-[11px] font-bold text-zinc-400 line-clamp-1">
                          {item.bodyAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pause & Settings Overlay */}
      {paused && !outcome && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-red-700 rounded-3xl p-5 w-full max-w-sm space-y-3.5 shadow-2xl">
            <h2 className="text-xl font-black text-white text-center">إيقاف مؤقت · SXF4</h2>

            <div className="space-y-2.5 text-xs font-bold">
              <div>
                <div className="flex justify-between text-zinc-300 mb-1">
                  <span className="flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5" />
                    الصوت والمؤثرات
                  </span>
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

              <div className="grid grid-cols-3 gap-1.5">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, graphicsQuality: q })}
                    className={`py-1.5 rounded-xl border font-black cursor-pointer ${
                      settings.graphicsQuality === q
                        ? 'bg-red-600 border-red-400 text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {q === 'low' ? 'منخفض' : q === 'medium' ? 'متوسط' : 'عالي'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowPsMapper(true)}
                className="w-full py-2 rounded-xl bg-indigo-950 border border-indigo-500 text-indigo-200 font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>تخصيص يد البلايستيشن (14 زراً)</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPaused(false);
                  engineRef.current?.setPaused(false);
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>متابعة</span>
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-black cursor-pointer"
              >
                القائمة الرئيسية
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

      {/* Dual Ending Cutscene */}
      {outcome && outcome.kind === 'victory' && finalePhase === 'cutscene' && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-6 sm:p-10 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                finaleStep === 0
                  ? outcome.endingType === 'car'
                    ? 'radial-gradient(circle at 50% 45%, rgba(56, 189, 248, 0.28) 0%, rgba(15, 23, 42, 0.85) 45%, #020305 100%)'
                    : 'radial-gradient(circle at 50% 45%, rgba(254, 240, 138, 0.28) 0%, rgba(15, 23, 42, 0.85) 42%, #020305 100%)'
                  : 'radial-gradient(circle at 50% 48%, rgba(185, 28, 28, 0.34) 0%, rgba(10, 4, 6, 0.94) 50%, #000 100%)',
            }}
          />

          <div className="relative z-10 flex items-center justify-between">
            <div className="bg-zinc-950/90 border border-red-800/80 rounded-2xl px-4 py-2">
              <div className="text-xs font-black tracking-wider text-red-400">
                THE BUTCHER JAFARITO · SXF4
              </div>
              <div className="text-sm font-black text-white">
                {outcome.endingType === 'car' ? 'النهاية الأولى: الهروب بسيارة المرآب' : 'النهاية الثانية: الهروب من البوابة الرئيسية'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFinalePhase('credits')}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-black text-zinc-200 cursor-pointer"
            >
              تخطي إلى النتائج
            </button>
          </div>

          <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6 my-auto">
            {finaleStep === 0 ? (
              <>
                <div className="w-24 h-24 mx-auto rounded-full bg-amber-950/70 border-2 border-amber-400/70 flex items-center justify-center shadow-[0_0_60px_rgba(251,191,36,0.35)]">
                  {outcome.endingType === 'car' ? (
                    <Car className="w-12 h-12 text-sky-300" />
                  ) : (
                    <Trophy className="w-12 h-12 text-amber-300" />
                  )}
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-amber-200">
                  {outcome.endingType === 'car'
                    ? 'مزّقتَ بوابة المرآب بأضواء السيارة!'
                    : 'تحطّمت الأقفال الأربعة وانفتحت البوابة!'}
                </h2>
                <p className="text-sm sm:text-base font-bold text-zinc-200 leading-relaxed">
                  {outcome.endingType === 'car'
                    ? 'زأر المحرك العتيق تحت المطر واندفعتَ بالسيارة عبر الساحة الترابية خارِجاً من سور العقار المهجور!'
                    : 'اندفعتَ ركضاً خارج البوابة الحديدية وسط الرعد والمطر مبتعداً عن جدران المنزل الملعون!'}
                </p>
              </>
            ) : (
              <>
                <div className="mx-auto w-28 h-28 rounded-full bg-red-950/90 border-4 border-red-700/80 flex items-center justify-center shadow-[0_0_80px_rgba(220,38,38,0.65)]">
                  <div className="w-14 h-9 rounded-full bg-red-600 flex items-center justify-center border-2 border-black">
                    <div className="w-5 h-5 rounded-full bg-zinc-200 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-black" />
                    </div>
                  </div>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-red-400">
                  {finaleStep === 1
                    ? 'العين الحمراء تراقبك من النافذة العلوية...'
                    : 'العقار المهجور لم ينسَ اسمك بعد!'}
                </h2>
                <p className="text-sm sm:text-base font-bold text-zinc-300 leading-relaxed">
                  في المرآة الخلفية وسط الضباب، لمحتَ جعفريتو يقف عند البوابة المحطمة تحت البرق... لقد نجوتَ هذه الليلة فقط.
                </p>
              </>
            )}
          </div>

          <div className="relative z-10 min-h-[76px] flex items-center justify-center">
            {subtitle?.visible && (
              <div className="max-w-2xl bg-black/92 border-2 border-red-600 rounded-2xl px-6 py-3 text-center shadow-[0_8px_36px_rgba(220,38,38,0.45)]">
                <div className="text-xs font-black text-red-400 mb-0.5">{subtitle.speakerAr}</div>
                <div className="text-base sm:text-lg font-black text-white leading-relaxed">
                  «{subtitle.textAr}»
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {outcome && (outcome.kind === 'gameover' || finalePhase === 'credits') && (
        <div className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-4">
          <div
            className={`bg-zinc-950 border-2 rounded-3xl p-6 w-full max-w-md text-center space-y-4 shadow-2xl ${
              outcome.kind === 'victory' ? 'border-emerald-500' : 'border-red-600'
            }`}
          >
            {outcome.kind === 'victory' ? (
              <Trophy className="w-14 h-14 text-amber-300 mx-auto" />
            ) : (
              <Skull className="w-14 h-14 text-red-500 mx-auto" />
            )}

            <div className="space-y-1">
              <div className="text-[11px] font-black tracking-[0.22em] text-red-400">
                THE BUTCHER JAFARITO · SXF4
              </div>
              <h2
                className={`text-2xl font-black ${
                  outcome.kind === 'victory' ? 'text-emerald-300' : 'text-red-400'
                }`}
              >
                {outcome.kind === 'victory' ? 'نجحتَ في الهروب من العقار!' : 'تم الإمساك بك!'}
              </h2>
            </div>

            <p className="text-xs sm:text-sm font-bold text-zinc-200 leading-relaxed">
              {outcome.messageAr}
            </p>

            {outcome.kind === 'victory' && (
              <div className="grid grid-cols-2 gap-2 text-xs font-black">
                <div className="bg-black/80 border border-zinc-800 rounded-xl py-2 px-3">
                  <div className="text-zinc-400 text-[10px]">المسار</div>
                  <div className="text-amber-300 mt-0.5">
                    {outcome.endingType === 'car' ? 'نهاية السيارة' : 'نهاية البوابة الرئيسية'}
                  </div>
                </div>
                <div className="bg-black/80 border border-zinc-800 rounded-xl py-2 px-3">
                  <div className="text-zinc-400 text-[10px]">زمن الهروب</div>
                  <div className="text-emerald-300 font-mono mt-0.5">
                    {formatSec(outcome.elapsedSec)}
                  </div>
                </div>
              </div>
            )}

            {outcome.kind === 'gameover' && (
              <div className="text-xs font-mono font-black text-amber-300 bg-black border border-zinc-800 rounded-xl py-2">
                الزمن: {formatSec(outcome.elapsedSec)}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  jafaritoAudio.stopVoice();
                  setStoryBeat(null);
                  setOutcome(null);
                  setHud(INITIAL_HUD);
                  setRunNonce((n) => n + 1);
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة اللعب</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  jafaritoAudio.stopVoice();
                  jafaritoAudio.stopAmbience();
                  onExitToMenu();
                }}
                className="py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-black cursor-pointer"
              >
                القائمة الرئيسية
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
