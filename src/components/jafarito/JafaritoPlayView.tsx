import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  BatteryCharging,
  Bluetooth,
  BookOpen,
  Clock,
  EyeOff,
  Flame,
  Flashlight,
  Footprints,
  Gamepad2,
  Globe,
  Hand,
  KeyRound,
  Lock,
  Medal,
  Pause,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  Trophy,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import { jafaritoAudio, JafaritoSubtitleState } from '../../game/jafarito3d/jafaritoAudio';
import { JafaritoEngine, JafaritoHudSnapshot } from '../../game/jafarito3d/JafaritoEngine';
import { JAFARITO_ITEM_CATALOG } from '../../game/jafarito3d/jafaritoItems3d';
import { JAFARITO_CHAPTERS, JafaritoStoryBeat } from '../../game/jafarito3d/jafaritoStory';
import {
  normalizeRoomCode,
  UnifiedRoomSession,
} from '../../game/network/UnifiedMultiplayerTransport';
import {
  GameSettings,
  GraphicsQuality,
  JafaritoAnimName,
  JafaritoCheckpointData,
  JafaritoDifficulty,
  JafaritoEndingId,
} from '../../game/types';
import { PsControllerMapperModal } from '../PsControllerMapperModal';
import { JafaritoInventoryModal } from './JafaritoInventoryModal';
import { JafaritoRoomMeta } from './JafaritoOnlineHubModal';

export interface JafaritoPlayCoopSession {
  roomCode: string;
  isHost: boolean;
  uid: string;
  username: string;
  transportMode: 'online' | 'bluetooth';
  bluetoothRole?: 'host' | 'join';
  bluetoothEndpointId?: string;
}

interface JafaritoPlayViewProps {
  difficulty: JafaritoDifficulty;
  settings: GameSettings;
  psConnected: boolean;
  isCoarsePointer: boolean;
  initialCheckpoint: JafaritoCheckpointData | null;
  coopSession: JafaritoPlayCoopSession | null;
  onUpdateSettings: (next: GameSettings) => void;
  onCheckpointUpdate: (cp: JafaritoCheckpointData) => void;
  onRecordCapture: () => void;
  onRecordEscape: (elapsedSec: number, endingId: JafaritoEndingId) => void;
  onExitToMenu: () => void;
}

const INITIAL_HUD: JafaritoHudSnapshot = {
  stamina: 100,
  battery: 100,
  flashlightOn: true,
  hasLantern: false,
  noiseLevel: 0,
  isHiding: false,
  isCrouching: false,
  hidingLabelAr: null,
  monsterState: 'patrol',
  monsterDistance: 35,
  elapsedSec: 0,
  chapterIndex: 1,
  chapterTitleAr: JAFARITO_CHAPTERS[0].titleAr,
  collectedItemIds: [],
  solvedPuzzleIds: [],
  hasCrowbar: false,
  hasMasterKey: false,
  medallionsCount: 0,
  finalGateUnlocked: false,
  endingCutsceneActive: false,
  endingCutsceneStep: 0,
  promptTextAr: null,
  promptAction: 'none',
  objectiveAr: 'الفصل 1: فتّش كوخ الحارس (يسار الطريق) للحصول على الفانوس ومفتاح القصر.',
  alertToastAr: null,
  lastPickedItemId: null,
};

const LIBRARY_BOOKS: Array<{
  id: 'crimson' | 'gold' | 'navy' | 'emerald' | 'umber';
  titleAr: string;
  bgClass: string;
}> = [
  { id: 'navy', titleAr: 'الكحلي · أنفاق السرداب', bgClass: 'bg-blue-950 border-blue-500 text-blue-100' },
  { id: 'emerald', titleAr: 'الزمردي · تاريخ الغابة', bgClass: 'bg-emerald-950 border-emerald-600 text-emerald-100' },
  { id: 'crimson', titleAr: 'القرمزي · نسب آل جعفريتو', bgClass: 'bg-red-950 border-red-500 text-red-100' },
  { id: 'umber', titleAr: 'البني · رسائل الحارس', bgClass: 'bg-amber-950 border-amber-700 text-amber-100' },
  { id: 'gold', titleAr: 'الذهبي · مخططات الخزنة', bgClass: 'bg-yellow-900 border-yellow-400 text-yellow-100' },
];

const BOOK_SOLUTION: Array<'crimson' | 'gold' | 'navy'> = ['crimson', 'gold', 'navy'];
const ALTAR_SOLUTION: Array<'medallion_sun' | 'medallion_moon' | 'medallion_eye'> = [
  'medallion_sun',
  'medallion_moon',
  'medallion_eye',
];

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
  const sessionRef = useRef<UnifiedRoomSession<JafaritoRoomMeta> | null>(null);

  const [hud, setHud] = useState<JafaritoHudSnapshot>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [showPsMapper, setShowPsMapper] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [coopConnStatus, setCoopConnStatus] = useState<'solo' | 'connecting' | 'connected' | 'error'>(
    coopSession ? 'connecting' : 'solo'
  );
  const [coopPeerCount, setCoopPeerCount] = useState(1);
  const [coopMaxPlayers, setCoopMaxPlayers] = useState(4);
  const [coopRoomCode, setCoopRoomCode] = useState(coopSession?.roomCode || '');
  const [coopError, setCoopError] = useState<string | null>(null);

  // Puzzle 1: Grandfather Clock (12:00)
  const [showClockModal, setShowClockModal] = useState(false);
  const [clockHour, setClockHour] = useState(9);
  const [clockMin, setClockMin] = useState(25);
  const [clockError, setClockError] = useState<string | null>(null);

  // Puzzle 2: Library 3-Book Sequence
  const [showBooksModal, setShowBooksModal] = useState(false);
  const [pulledBooks, setPulledBooks] = useState<Array<'crimson' | 'gold' | 'navy'>>([]);
  const [booksError, setBooksError] = useState<string | null>(null);

  // Puzzle 3: Secret Archive 4-Digit Safe
  const [showSafeModal, setShowSafeModal] = useState(false);
  const [safeInput, setSafeInput] = useState('');
  const [safeError, setSafeError] = useState<string | null>(null);

  // Puzzle 4: Underground Chamber 3-Medallion Altar
  const [showAltarModal, setShowAltarModal] = useState(false);
  const [altarPlaced, setAltarPlaced] = useState<Array<'medallion_sun' | 'medallion_moon' | 'medallion_eye'>>([]);
  const [altarError, setAltarError] = useState<string | null>(null);

  const [outcome, setOutcome] = useState<{
    kind: 'gameover' | 'victory';
    endingId?: JafaritoEndingId;
    messageAr: string;
    elapsedSec: number;
  } | null>(null);

  const [subtitle, setSubtitle] = useState<JafaritoSubtitleState | null>(null);
  const [storyBeat, setStoryBeat] = useState<JafaritoStoryBeat | null>(null);
  const storyBeatTimerRef = useRef<number | null>(null);

  // Touch joystick & look tracking
  const joyRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const [runNonce, setRunNonce] = useState(0);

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
    const el = mountRef.current;
    if (!el) return;

    let cancelled = false;
    let activeSession: UnifiedRoomSession<JafaritoRoomMeta> | null = null;

    const connectCoopTransport = async () => {
      if (!coopSession) {
        setCoopConnStatus('solo');
        return;
      }
      setCoopConnStatus('connecting');
      setCoopError(null);
      try {
        const normalizedCode = normalizeRoomCode(coopSession.roomCode, 'JAF');
        const sess = await UnifiedRoomSession.connect<JafaritoRoomMeta>({
          mode: coopSession.transportMode,
          game: 'jafarito_3d',
          roomCode: normalizedCode,
          maxPlayers: 4,
          player: {
            uid: coopSession.uid,
            username: coopSession.username,
            characterId: 'survivor',
            hp: 100,
            maxHp: 100,
            x: 0,
            y: 0,
            z: 35.5,
            yaw: 0,
            ready: true,
            alive: true,
            extra: { escaped: false, flashlightOn: true, hiding: false },
          },
          initialMeta: { difficulty, status: 'playing', launchedAtMs: Date.now() },
          bluetoothRole: coopSession.bluetoothRole ?? (coopSession.isHost ? 'host' : 'join'),
          bluetoothEndpointId: coopSession.bluetoothEndpointId,
        });
        if (cancelled) {
          await sess.leave().catch(() => {});
          return;
        }
        activeSession = sess;
        sessionRef.current = sess;
        setCoopConnStatus('connected');

        const applySnap = (snap: ReturnType<typeof sess.getSnapshot>) => {
          const players = Object.values(snap.players || {});
          setCoopRoomCode(snap.roomCode);
          setCoopPeerCount(players.length);
          setCoopMaxPlayers(snap.maxPlayers || 4);
          engineRef.current?.setCoopHost(snap.hostUid === sess.myUid);
          engineRef.current?.syncRemoteSurvivors(
            players.map((p) => {
              const ex = (p.extra || {}) as {
                escaped?: boolean;
                flashlightOn?: boolean;
                hiding?: boolean;
              };
              return {
                uid: p.uid,
                username: p.username,
                alive: p.alive !== false,
                escaped: Boolean(ex.escaped),
                x: p.x ?? 0,
                y: p.y ?? 0,
                z: p.z ?? 35.5,
                yaw: p.yaw ?? 0,
                flashlightOn: ex.flashlightOn !== false,
                hiding: Boolean(ex.hiding),
              };
            }),
            sess.myUid
          );
        };

        applySnap(sess.getSnapshot());
        sess.onRoomState(applySnap);

        sess.onEvent((ev) => {
          if (ev.type === 'monster_state') {
            const p = ev.payload;
            engineRef.current?.applyRemoteMonsterState({
              x: Number(p.x ?? 0),
              y: Number(p.y ?? 0),
              z: Number(p.z ?? 0),
              yaw: Number(p.yaw ?? 0),
              anim: (p.anim as JafaritoAnimName) || 'walk',
              state: String(p.state ?? 'patrol'),
            });
          } else if (ev.type === 'world_event') {
            const p = ev.payload;
            engineRef.current?.applyRemoteWorldEvent(
              String(p.kind ?? ''),
              String(p.targetId ?? ''),
              p.value
            );
          }
        });
      } catch (err) {
        if (!cancelled) {
          setCoopConnStatus('error');
          setCoopError(err instanceof Error ? err.message : 'تعذر الاتصال بغرفة اللعب الجماعي.');
        }
      }
    };

    void connectCoopTransport();

    const engine = new JafaritoEngine(el, {
      difficulty,
      settings,
      isOnlineCoop: Boolean(coopSession),
      isCoopHost: coopSession?.isHost ?? true,
      safeSecretCode: '4729',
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
          }, 8000);
        },
        onOpenClockModal: () => {
          setClockError(null);
          setShowClockModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenBookPuzzleModal: () => {
          setPulledBooks([]);
          setBooksError(null);
          setShowBooksModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenSafeModal: () => {
          setSafeInput('');
          setSafeError(null);
          setShowSafeModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenAltarModal: () => {
          setAltarPlaced([]);
          setAltarError(null);
          setShowAltarModal(true);
          engineRef.current?.setPaused(true);
        },
        onToggleInventory: () => {
          setShowInventory((prev) => {
            const next = !prev;
            engineRef.current?.setPaused(next);
            return next;
          });
        },
        onRequestPause: () => {
          if (showInventory) {
            setShowInventory(false);
            engineRef.current?.setPaused(false);
            return;
          }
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
          sessionRef.current?.updateMyPlayerState({ alive: false });
          void sessionRef.current?.sendEvent('match_end', { outcome: 'gameover', elapsedSec });
        },
        onVictory: (elapsedSec, endingId) => {
          setStoryBeat(null);
          onRecordEscape(elapsedSec, endingId);
          const msgByEnding: Record<JafaritoEndingId, string> = {
            escape:
              'كسرتَ أقفال البوابة الحديدية وهربتَ من قصر آل جعفريتو وسط العاصفة... لكن الظل الغامض خلفك يكشف أن وادي الضباب لا يزال يخفي سراً أكبر!',
            ritual:
              'أكملتَ الطقس الأعلى داخل الغرفة العلوية فابتلع الختم الأحمر لعنة السفاح جعفريتو وحرّر قصر آل جعفريتو إلى الأبد!',
            secret_basement:
              'فتحتَ فتحة الطوارئ السفلية الخفية وتسلّلت عبر مجرى الفيضان القديم خارج القصر ووادي الضباب دون أثر!',
          };
          setOutcome({
            kind: 'victory',
            endingId,
            messageAr: msgByEnding[endingId],
            elapsedSec,
          });
          sessionRef.current?.updateMyPlayerState({
            extra: { escaped: true, flashlightOn: false, hiding: false },
          });
          void sessionRef.current?.sendEvent('match_end', { outcome: 'victory', endingId, elapsedSec });
        },
        onEmitPlayerState: (st) => {
          sessionRef.current?.updateMyPlayerState({
            x: st.x,
            y: st.y,
            z: st.z,
            yaw: st.yaw,
            alive: true,
            extra: {
              escaped: false,
              flashlightOn: st.flashlightOn,
              hiding: st.hiding,
            },
          });
        },
        onEmitMonsterState: (st) => {
          void sessionRef.current?.sendEvent('monster_state', st as unknown as Record<string, unknown>);
        },
        onEmitWorldEvent: (kind, targetId, value) => {
          void sessionRef.current?.sendEvent('world_event', { kind, targetId, value });
        },
      },
    });
    engineRef.current = engine;

    return () => {
      cancelled = true;
      engine.dispose();
      engineRef.current = null;
      if (activeSession) {
        void activeSession.leave().catch(() => {});
      }
      if (sessionRef.current) {
        void sessionRef.current.leave().catch(() => {});
        sessionRef.current = null;
      }
    };
    // Run nonce forces clean rebuild on retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, runNonce]);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  const anyModalOpen =
    paused ||
    showInventory ||
    showClockModal ||
    showBooksModal ||
    showSafeModal ||
    showAltarModal ||
    Boolean(outcome);

  const showTouch =
    !hud.endingCutsceneActive &&
    !anyModalOpen &&
    (settings.showTouchControls === 'always' ||
      (settings.showTouchControls === 'auto' && isCoarsePointer && !psConnected));

  const handleConfirmClock = () => {
    jafaritoAudio.playKeypadTone('beep');
    if (clockHour === 12 && clockMin === 0) {
      setShowClockModal(false);
      engineRef.current?.setPaused(false);
      engineRef.current?.solveClockPuzzle();
    } else {
      jafaritoAudio.playKeypadTone('error');
      setClockError(
        'عقارب الساعة لم تتوقف عند الوقت الصحيح! اقرأ رسالة المعماري (منتصف الليل: 12:00).'
      );
    }
  };

  const handlePullBook = (bookId: 'crimson' | 'gold' | 'navy' | 'emerald' | 'umber') => {
    jafaritoAudio.playKeypadTone('beep');
    const expected = BOOK_SOLUTION[pulledBooks.length];
    if (bookId === expected) {
      const next = [...pulledBooks, bookId];
      setPulledBooks(next);
      setBooksError(null);
      if (next.length >= 3) {
        setShowBooksModal(false);
        engineRef.current?.setPaused(false);
        engineRef.current?.solveBooksPuzzle();
      }
    } else {
      jafaritoAudio.playKeypadTone('error');
      setPulledBooks([]);
      setBooksError('الترتيب خاطئ! الترتيب من دفتر أمين المكتبة: القرمزي ← الذهبي ← الكحلي.');
    }
  };

  const handleSafeSubmit = () => {
    const ok = engineRef.current?.submitSafeCode(safeInput);
    if (ok) {
      setShowSafeModal(false);
      engineRef.current?.setPaused(false);
    } else {
      setSafeError('الشفرة خاطئة! اجمع أرقام اللوحات الزيتية الأربع حول القصر.');
    }
  };

  const handlePlaceMedallion = (medId: 'medallion_sun' | 'medallion_moon' | 'medallion_eye') => {
    if (!hud.collectedItemIds.includes(medId)) {
      jafaritoAudio.playKeypadTone('error');
      setAltarError('لم تعثر على هذه الميدالية بعد!');
      return;
    }
    jafaritoAudio.playKeypadTone('beep');
    const expected = ALTAR_SOLUTION[altarPlaced.length];
    if (medId === expected) {
      const next = [...altarPlaced, medId];
      setAltarPlaced(next);
      setAltarError(null);
      if (next.length >= 3) {
        const ok = engineRef.current?.solveAltarPuzzle();
        if (ok) {
          setShowAltarModal(false);
          engineRef.current?.setPaused(false);
        }
      }
    } else {
      jafaritoAudio.playKeypadTone('error');
      setAltarPlaced([]);
      setAltarError('ترتيب الميداليات غير صحيح! ضع: الشمس ← القمر ← العين.');
    }
  };

  const hasReadSafeClue = hud.collectedItemIds.includes('letter_library');
  const lastPickedMeta = hud.lastPickedItemId ? JAFARITO_ITEM_CATALOG[hud.lastPickedItemId] : null;

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-black text-white select-none"
      dir="rtl"
    >
      {/* 3D First-Person Survival Engine Viewport */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Live 3D In-Engine Cinematic Ending Overlay (NO opaque backdrop over live WebGL shots!) */}
      {hud.endingCutsceneActive && !outcome && (
        <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between">
          <div className="bg-black/95 border-b border-red-900/60 px-5 py-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-black tracking-[0.22em] text-red-400">
                THE BUTCHER JAFARITO · SXF4 FINALE
              </div>
              <div className="text-xs sm:text-sm font-black text-white">
                {hud.endingId === 'ritual'
                  ? 'النهاية الطقسية — ختم الغرفة العليا'
                  : hud.endingId === 'secret_basement'
                  ? 'النهاية السرية — فتحة الطوارئ السفلية'
                  : 'نهاية البوابة الكبرى — وادي الضباب'}
              </div>
            </div>
            <div className="text-[11px] font-bold text-amber-300">
              مشهد سينمائي مباشر {hud.endingCutsceneStep + 1} / 3
            </div>
          </div>

          <div className="bg-black/95 border-t border-red-900/60 px-5 py-4 text-center space-y-2">
            {subtitle?.visible ? (
              <div className="max-w-2xl mx-auto">
                <div className="text-[11px] font-black text-red-400">{subtitle.speakerAr}</div>
                <div className="text-sm sm:text-lg font-black text-white leading-snug">
                  «{subtitle.textAr}»
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-base font-black text-zinc-100 max-w-2xl mx-auto leading-relaxed">
                {hud.endingId === 'ritual'
                  ? hud.endingCutsceneStep === 0
                    ? 'تدور الدائرة القرمزية في الطابق العلوي وتستحضر قوى الختم ضد السفاح!'
                    : hud.endingCutsceneStep === 1
                    ? 'يرتعد جعفريتو أمام الضوء الأحمر بينما ينكسر طغيان اللعنة داخل الرواق!'
                    : 'ساد الهدوء قصر آل جعفريتو أخيراً... لقد طُهّر المكان بختمك!'
                  : hud.endingId === 'secret_basement'
                  ? hud.endingCutsceneStep === 0
                    ? 'يدور الصمام الحديدي الثقيل في زاوية الغرفة السفلية تحت أنظار القبو المظلم!'
                    : hud.endingCutsceneStep === 1
                    ? 'تهبط عبر ممر الطوارئ السري بعيداً عن قبضة جعفريتو نحو الغابة الشمالية!'
                    : 'نجوتَ من القصر عبر المخرج السري المدفون ولم يدرك جعفريتو أين اختفيت!'
                  : hud.endingCutsceneStep === 0
                  ? 'اخترقتَ البوابة الحديدية الكبرى وسط الرعد والمطر... بينما تدوي صفارات الهروب في الطريق الترابي!'
                  : hud.endingCutsceneStep === 1
                  ? 'توقف جعفريتو خلف القضبان الحديدية... وبجانبه بين أشجار الغابة ظهر ظلٌّ آخر غامض يراقبك!'
                  : 'هذا المكان لم يكن سوى البداية... وادي الضباب بأكمله لم يفتح طريق الخروج بعد!'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Hiding Slit Vignette */}
      {hud.isHiding && !hud.endingCutsceneActive && (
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
      {hud.monsterDistance < 8.5 && !outcome && !hud.endingCutsceneActive && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: `radial-gradient(circle, transparent 50%, rgba(185, 28, 28, ${Math.min(
              0.68,
              (8.5 - hud.monsterDistance) * 0.09
            )}) 100%)`,
          }}
        />
      )}

      {/* Center Reticle */}
      {!anyModalOpen && !hud.endingCutsceneActive && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <div className="w-2 h-2 rounded-full bg-white/85 border border-black" />
        </div>
      )}

      {/* Top HUD: 6-Chapter Objective + Inventory Bag + Co-op Transport Pill + Pause */}
      {!hud.endingCutsceneActive && (
        <div className="pointer-events-none absolute top-2 inset-x-2 sm:inset-x-4 z-20 flex flex-wrap items-start justify-between gap-2">
          <div className="bg-zinc-950/90 border border-red-800/75 rounded-2xl px-3 py-1.5 max-w-md shadow-xl">
            <div className="flex items-center gap-2 text-[10px] font-black text-red-400">
              <span>{hud.chapterTitleAr}</span>
              {coopSession && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border tabular-nums ${
                    coopConnStatus === 'error'
                      ? 'bg-rose-950 border-rose-500 text-rose-200'
                      : 'bg-indigo-950 border-indigo-500/60 text-indigo-200'
                  }`}
                >
                  {coopSession.transportMode === 'bluetooth' ? (
                    <Bluetooth className="w-3 h-3" />
                  ) : (
                    <Globe className="w-3 h-3" />
                  )}
                  <span>
                    {coopRoomCode || coopSession.roomCode} ({coopPeerCount}/{coopMaxPlayers})
                    {coopConnStatus === 'connecting' ? ' ...' : coopConnStatus === 'error' ? ' !' : ''}
                  </span>
                </span>
              )}
            </div>
            <div className="text-xs font-black text-zinc-100 leading-snug mt-0.5">
              {hud.objectiveAr}
            </div>
            {coopError && (
              <div className="mt-1 text-[10px] font-black text-rose-300">
                {coopError}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            {hud.hasLantern && (
              <div className="bg-amber-950/90 border border-amber-500 rounded-xl px-2 py-1 text-[11px] font-black text-amber-300 flex items-center gap-1">
                <Flame className="w-3 h-3" />
                <span>فانوس</span>
              </div>
            )}
            {hud.hasCrowbar && (
              <div className="bg-orange-950/90 border border-orange-500 rounded-xl px-2 py-1 text-[11px] font-black text-orange-300 flex items-center gap-1">
                <Wrench className="w-3 h-3" />
                <span>عتلة</span>
              </div>
            )}
            <div className="bg-zinc-950/90 border border-yellow-600/70 rounded-xl px-2 py-1 text-[11px] font-black text-yellow-300 flex items-center gap-1">
              <Medal className="w-3 h-3" />
              <span>ميداليات {hud.medallionsCount}/3</span>
            </div>
            {hud.hasMasterKey && (
              <div className="bg-yellow-950/95 border border-yellow-400 rounded-xl px-2 py-1 text-[11px] font-black text-yellow-200 flex items-center gap-1">
                <KeyRound className="w-3 h-3" />
                <span>المفتاح الرئيسي</span>
              </div>
            )}

            {/* Organized Bag Button [B] */}
            <button
              type="button"
              onClick={() => {
                setShowInventory(true);
                engineRef.current?.setPaused(true);
              }}
              className="px-2.5 h-9 rounded-xl bg-amber-950/90 hover:bg-amber-900 border border-amber-500/70 text-amber-200 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Backpack className="w-4 h-4 text-amber-300" />
              <span>الحقيبة ({hud.collectedItemIds.length}) [B]</span>
            </button>

            <div className="bg-zinc-950/90 border border-zinc-700 rounded-xl px-2.5 h-9 flex items-center text-xs font-mono font-black text-zinc-200">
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
      )}

      {/* Alert Toast Banner + Quick Inspect Hint */}
      {hud.alertToastAr && !hud.endingCutsceneActive && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 bg-red-950/95 border border-red-500 rounded-2xl px-4 py-1.5 text-xs font-black text-red-100 shadow-2xl">
          {hud.alertToastAr}
        </div>
      )}

      {/* Dynamic In-Game Horror Story Beat Banner */}
      {storyBeat && !anyModalOpen && !hud.endingCutsceneActive && (
        <div className="pointer-events-none absolute top-[4.6rem] right-3 sm:right-5 z-20 max-w-sm bg-zinc-950/95 border-r-4 border-red-600 border-y border-l border-red-900/70 rounded-2xl px-3.5 py-2.5 shadow-2xl">
          <div className="text-[10px] font-black tracking-wide text-red-400">
            {storyBeat.chapterAr}
          </div>
          <p className="text-[11px] sm:text-xs font-bold text-zinc-100 leading-relaxed mt-0.5">
            {storyBeat.textAr}
          </p>
        </div>
      )}

      {/* Interactive Context Prompt */}
      {hud.promptTextAr && !anyModalOpen && !hud.endingCutsceneActive && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => engineRef.current?.triggerInteract()}
            className="bg-zinc-950/95 hover:bg-red-950 border-2 border-amber-400 rounded-2xl px-4 py-2 text-xs sm:text-sm font-black text-amber-200 flex items-center gap-2 shadow-2xl cursor-pointer"
          >
            <Hand className="w-4 h-4 text-amber-300" />
            <span>[E] {hud.promptTextAr}</span>
          </button>
        </div>
      )}

      {/* Last Collected Item Quick Clue Chip */}
      {lastPickedMeta && !anyModalOpen && !hud.endingCutsceneActive && (
        <button
          type="button"
          onClick={() => {
            setShowInventory(true);
            engineRef.current?.setPaused(true);
          }}
          className="hidden sm:flex absolute bottom-3 right-3 z-20 bg-zinc-950/90 hover:bg-zinc-900 border border-amber-600/60 rounded-2xl px-3 py-2 text-right items-center gap-2 cursor-pointer max-w-xs"
        >
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-black text-amber-300 truncate">
              آخر مقتنى: {lastPickedMeta.nameAr}
            </div>
            <div className="text-[10px] text-zinc-400 truncate">اضغط للفحص والقراءة [B]</div>
          </div>
        </button>
      )}

      {/* Synchronized Arabic Subtitles */}
      {subtitle?.visible && !hud.endingCutsceneActive && outcome?.kind !== 'victory' && (
        <div className="pointer-events-none fixed bottom-6 inset-x-4 z-30 flex justify-center">
          <div className="max-w-xl bg-black/92 border-2 border-red-700/85 rounded-2xl px-5 py-2 text-center shadow-2xl">
            <div className="text-[10px] font-black text-red-400">{subtitle.speakerAr}</div>
            <div className="text-sm sm:text-base font-black text-red-50 leading-snug">
              «{subtitle.textAr}»
            </div>
          </div>
        </div>
      )}

      {/* Bottom Bars: Stamina + Battery + Noise + Flashlight Toggle */}
      {!hud.endingCutsceneActive && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-1.5 bg-zinc-950/90 border border-zinc-800 rounded-2xl p-2.5 w-48 sm:w-56">
          <div className="flex items-center justify-between text-[10px] font-black text-zinc-300">
            <span className="flex items-center gap-1">
              <BatteryCharging className="w-3.5 h-3.5 text-amber-400" />
              الكشاف ({hud.battery}%)
            </span>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleFlashlight()}
              className={`pointer-events-auto px-2 py-0.5 rounded-lg text-[10px] font-black cursor-pointer ${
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
      )}

      {/* Touch Controls Overlay for Mobile / Tablet */}
      {showTouch && (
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
                Array.from(e.changedTouches).some(
                  (ch) => ch.identifier === lookTouchRef.current?.id
                )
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
              const t = Array.from(e.changedTouches).find(
                (ch) => ch.identifier === joyRef.current?.id
              );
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

      {/* PUZZLE 1: Grandfather Clock Modal (Chapter 2) */}
      {showClockModal && (
        <div className="fixed inset-0 z-40 bg-black/90 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-amber-600 rounded-3xl p-5 w-full max-w-sm space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-300 flex items-center gap-1.5">
                <Clock className="w-5 h-5" />
                <span>ساعة الجد القديمة</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowClockModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-300 leading-relaxed">
              تروي رسالة المعماري أن القفل السري للمكتبة ينفتح عندما تتوقف الساعة عند منتصف الليل تماماً.
            </p>
            <div className="bg-black border border-amber-800/70 rounded-2xl py-3 px-4 font-mono text-3xl font-black text-amber-300 tracking-widest">
              {String(clockHour).padStart(2, '0')} : {String(clockMin).padStart(2, '0')}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs font-black">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-2.5 space-y-2">
                <div className="text-zinc-400">عقرب الساعات</div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setClockHour((h) => (h <= 1 ? 12 : h - 1))}
                    className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-7 text-base text-white">{clockHour}</span>
                  <button
                    type="button"
                    onClick={() => setClockHour((h) => (h >= 12 ? 1 : h + 1))}
                    className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-2.5 space-y-2">
                <div className="text-zinc-400">عقرب الدقائق</div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setClockMin((m) => (m <= 0 ? 55 : m - 5))}
                    className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-7 text-base text-white">
                    {String(clockMin).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setClockMin((m) => (m >= 55 ? 0 : m + 5))}
                    className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            {clockError && <p className="text-xs font-bold text-rose-400">{clockError}</p>}
            <button
              type="button"
              onClick={handleConfirmClock}
              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-zinc-950 font-black text-sm cursor-pointer"
            >
              تثبيت العقارب وفتح الدرج
            </button>
          </div>
        </div>
      )}

      {/* PUZZLE 2: Library Sliding Bookshelf Sequence (Chapter 3) */}
      {showBooksModal && (
        <div className="fixed inset-0 z-40 bg-black/90 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-red-700 rounded-3xl p-5 w-full max-w-md space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-red-300 flex items-center gap-1.5">
                <BookOpen className="w-5 h-5" />
                <span>خزانة المجلدات المخفية</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowBooksModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-300 leading-relaxed">
              اسحب المجلدات الثلاثة بالترتيب المذكور في دفتر أمين المكتبة لتحريك الجدار السري نحو غرفة الأرشيف:
            </p>
            <div className="text-xs font-black text-amber-300 bg-black/75 border border-zinc-800 rounded-xl py-2 px-3">
              {hasReadSafeClue
                ? 'من دفتر الأمين: القرمزي (1) ← الذهبي (2) ← الكحلي (3)'
                : 'تلميح: اقرأ دفتر أمين المكتبة فوق طاولة المكتبة لمعرفة الترتيب الدقيق!'}
            </div>
            <div className="space-y-2">
              {LIBRARY_BOOKS.map((bk) => {
                const pulledIdx = pulledBooks.indexOf(bk.id as 'crimson' | 'gold' | 'navy');
                const isPulled = pulledIdx >= 0;
                return (
                  <button
                    key={bk.id}
                    type="button"
                    disabled={isPulled}
                    onClick={() => handlePullBook(bk.id)}
                    className={`w-full py-2.5 px-4 rounded-xl border-2 font-black text-xs flex items-center justify-between cursor-pointer transition-transform active:scale-98 disabled:opacity-70 ${bk.bgClass}`}
                  >
                    <span>{bk.titleAr}</span>
                    <span>{isPulled ? `مَسحوب (#${pulledIdx + 1})` : 'اسحب الكتاب'}</span>
                  </button>
                );
              })}
            </div>
            {booksError && <p className="text-xs font-bold text-rose-400">{booksError}</p>}
          </div>
        </div>
      )}

      {/* PUZZLE 3: Secret Archive 4-Digit Combination Safe (Chapter 3) */}
      {showSafeModal && (
        <div className="fixed inset-0 z-40 bg-black/90 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-amber-500 rounded-3xl p-5 w-full max-w-xs space-y-3 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-300 flex items-center gap-1.5">
                <Lock className="w-4 h-4" />
                <span>خزنة غرفة الأرشيف السرية</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowSafeModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-[11px] font-bold text-zinc-300 leading-relaxed">
              {hasReadSafeClue
                ? 'ترتيب اللوحات: السيف (4) - العين (7) - القمر (2) - الخاتم (9)'
                : 'تفقّد دفتر أمين المكتبة أو الأرقام المرسومة على اللوحات الأربع بالقصر!'}
            </div>
            <div className="bg-black border border-zinc-700 rounded-xl py-2.5 text-2xl font-mono font-black tracking-[0.35em] text-amber-300">
              {safeInput.padEnd(4, '•')}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'مسح', '0', 'فتح'].map((btn) => (
                <button
                  key={btn}
                  type="button"
                  onClick={() => {
                    if (btn === 'مسح') {
                      setSafeInput('');
                      setSafeError(null);
                    } else if (btn === 'فتح') {
                      handleSafeSubmit();
                    } else if (safeInput.length < 4) {
                      jafaritoAudio.playKeypadTone('beep');
                      setSafeInput((v) => v + btn);
                    }
                  }}
                  className={`py-2.5 rounded-xl font-black text-sm cursor-pointer ${
                    btn === 'فتح'
                      ? 'bg-emerald-600 text-white'
                      : btn === 'مسح'
                      ? 'bg-rose-800 text-white'
                      : 'bg-zinc-900 border border-zinc-700 text-white'
                  }`}
                >
                  {btn}
                </button>
              ))}
            </div>
            {safeError && <p className="text-xs font-bold text-rose-400">{safeError}</p>}
          </div>
        </div>
      )}

      {/* PUZZLE 4: Secret Underground Chamber 3-Medallion Altar (Chapter 5) */}
      {showAltarModal && (
        <div className="fixed inset-0 z-40 bg-black/90 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-red-600 rounded-3xl p-5 w-full max-w-md space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-red-400 flex items-center gap-1.5">
                <Medal className="w-5 h-5" />
                <span>مذبح الغرفة السرية تحت الأرض</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAltarModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-300 leading-relaxed">
              ضع الميداليات الثلاث على المذبح بالترتيب المنقوش: <strong>الشمس ← القمر ← العين</strong>.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((slotIdx) => {
                const placed = altarPlaced[slotIdx];
                return (
                  <div
                    key={slotIdx}
                    className={`rounded-2xl border-2 py-3 px-2 text-xs font-black ${
                      placed
                        ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                        : 'bg-black/70 border-zinc-800 text-zinc-500'
                    }`}
                  >
                    {placed === 'medallion_sun'
                      ? '☀️ الشمس'
                      : placed === 'medallion_moon'
                      ? '🌙 القمر'
                      : placed === 'medallion_eye'
                      ? '👁️ العين'
                      : `خانة #${slotIdx + 1}`}
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'medallion_sun', label: '☀️ الشمس البرونزية' },
                  { id: 'medallion_moon', label: '🌙 القمر الفضية' },
                  { id: 'medallion_eye', label: '👁️ العين الحمراء' },
                ] as const
              ).map((m) => {
                const owned = hud.collectedItemIds.includes(m.id);
                const placed = altarPlaced.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={placed}
                    onClick={() => handlePlaceMedallion(m.id)}
                    className={`py-2.5 px-2 rounded-xl border font-black text-xs cursor-pointer disabled:opacity-50 ${
                      owned
                        ? 'bg-zinc-900 hover:bg-red-950 border-amber-500/70 text-white'
                        : 'bg-black border-zinc-800 text-zinc-500'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            {altarError && <p className="text-xs font-bold text-rose-400">{altarError}</p>}
          </div>
        </div>
      )}

      {/* Organized Inventory & Clues Modal */}
      {showInventory && (
        <JafaritoInventoryModal
          collectedItemIds={hud.collectedItemIds}
          solvedPuzzleIds={hud.solvedPuzzleIds}
          chapterIndex={hud.chapterIndex}
          initialSelectedItemId={hud.lastPickedItemId}
          onClose={() => {
            setShowInventory(false);
            engineRef.current?.setPaused(false);
          }}
        />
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

      {/* Final Victory / GameOver Credits Card */}
      {outcome && (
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
                {outcome.kind === 'victory'
                  ? 'نجوتَ من قصر آل جعفريتو!'
                  : 'تم الإمساك بك!'}
              </h2>
            </div>

            <p className="text-xs sm:text-sm font-bold text-zinc-200 leading-relaxed">
              {outcome.messageAr}
            </p>

            {outcome.kind === 'victory' ? (
              <div className="grid grid-cols-2 gap-2 text-xs font-black">
                <div className="bg-black/80 border border-zinc-800 rounded-xl py-2 px-3">
                  <div className="text-zinc-400 text-[10px]">المستوى</div>
                  <div className="text-amber-300 mt-0.5">{difficulty.toUpperCase()}</div>
                </div>
                <div className="bg-black/80 border border-zinc-800 rounded-xl py-2 px-3">
                  <div className="text-zinc-400 text-[10px]">زمن الهروب</div>
                  <div className="text-emerald-300 font-mono mt-0.5">
                    {formatSec(outcome.elapsedSec)}
                  </div>
                </div>
                <div className="col-span-2 bg-red-950/55 border border-red-700/75 rounded-xl py-2.5 px-3 text-[11px] text-red-200 leading-relaxed">
                  {outcome.endingId === 'ritual'
                    ? 'النهاية الطقسية (2/3) — ختمتَ جعفريتو في الغرفة العليا · SXF4'
                    : outcome.endingId === 'secret_basement'
                    ? 'النهاية السرية (3/3) — هربتَ عبر فتحة القبو الخفية · SXF4'
                    : 'نهاية البوابة الكبرى (1/3) — يتبع في السفاح جعفريتو: الجزء الثاني · SXF4'}
                </div>
              </div>
            ) : (
              <div className="text-xs font-mono font-black text-amber-300 bg-black border border-zinc-800 rounded-xl py-2">
                الزمن: {formatSec(outcome.elapsedSec)} · الفصل {hud.chapterIndex}/6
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
