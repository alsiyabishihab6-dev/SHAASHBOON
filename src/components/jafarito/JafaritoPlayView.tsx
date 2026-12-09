import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  EyeOff,
  Flashlight,
  Footprints,
  Gamepad2,
  Hand,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  Skull,
  Trophy,
  Volume2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { jafaritoAudio, JafaritoSubtitleState } from '../../game/jafarito3d/jafaritoAudio';
import { JafaritoEngine, JafaritoHudSnapshot } from '../../game/jafarito3d/JafaritoEngine';
import { JafaritoStoryBeat } from '../../game/jafarito3d/jafaritoStory';
import { sharedMultiplayer } from '../../game/multiplayer/sharedMultiplayer';
import { getWsUrl } from '../../game/network/serverUrl';
import {
  GameSettings,
  GraphicsQuality,
  JafaritoAnimName,
  JafaritoCheckpointData,
  JafaritoCoopMember,
  JafaritoDifficulty,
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
  onRecordEscape: (elapsedSec: number) => void;
  onExitToMenu: () => void;
}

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
  fusesCollected: 0,
  fusesPlaced: 0,
  breakerFixed: false,
  hasCrowbar: false,
  shedCrateOpened: false,
  hasStudyKey: false,
  hasMasterKey: false,
  keypadCode: null,
  frontDoorUnlocked: false,
  promptTextAr: null,
  promptAction: 'none',
  objectiveAr: 'ابحث عن الفيوزات الكهربائية (0/3) لإعادة الطاقة في القبو.',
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
  const wsRef = useRef<WebSocket | null>(null);

  const [hud, setHud] = useState<JafaritoHudSnapshot>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [showPsMapper, setShowPsMapper] = useState(false);
  const [showBreakerModal, setShowBreakerModal] = useState(false);
  const [breakerStep, setBreakerStep] = useState(0);
  const [breakerError, setBreakerError] = useState<string | null>(null);

  const [showKeypadModal, setShowKeypadModal] = useState(false);
  const [keypadInput, setKeypadInput] = useState('');
  const [keypadError, setKeypadError] = useState<string | null>(null);

  const [outcome, setOutcome] = useState<{
    kind: 'gameover' | 'victory';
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
    jafaritoAudio.playEscapeCarHorn();
    const tThunder = window.setTimeout(() => jafaritoAudio.playThunder(0.95), 900);
    const tBeat1 = window.setTimeout(() => setFinaleStep(1), 2200);
    const tVoice = window.setTimeout(() => {
      setFinaleStep(2);
      jafaritoAudio.playVoiceLine('monologue_forever', { force: true });
    }, 3400);
    const tCredits = window.setTimeout(() => {
      setFinalePhase('credits');
    }, 12500);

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

    let ws: WebSocket | null = null;
    const useNearby = coopSession?.transport === 'nearby';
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

    if (coopSession && useNearby) {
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
    } else if (coopSession) {
      ws = new WebSocket(getWsUrl('/ws/jafarito-arena'));
      wsRef.current = ws;
      ws.addEventListener('open', () => {
        ws?.send(
          JSON.stringify({
            type: 'jafarito_room_join',
            payload: {
              roomCode: coopSession.roomCode,
              uid: coopSession.uid,
              username: coopSession.username,
            },
          })
        );
      });
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { type?: string; payload?: Record<string, unknown> };
          if (msg.type === 'jafarito_room_state' && msg.payload) {
            const members = (msg.payload.members as JafaritoCoopMember[]) ?? [];
            engineRef.current?.syncRemoteSurvivors(
              members as Array<{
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
              }>,
              coopSession.uid
            );
          } else if (msg.type === 'jafarito_monster_state' && msg.payload) {
            engineRef.current?.applyRemoteMonsterState({
              x: Number(msg.payload.x ?? 0),
              y: Number(msg.payload.y ?? 0),
              z: Number(msg.payload.z ?? 0),
              yaw: Number(msg.payload.yaw ?? 0),
              anim: (msg.payload.anim as JafaritoAnimName) || 'walk',
              state: String(msg.payload.state ?? 'patrol'),
            });
          } else if (msg.type === 'jafarito_world_event' && msg.payload) {
            engineRef.current?.applyRemoteWorldEvent(
              String(msg.payload.kind ?? ''),
              String(msg.payload.targetId ?? ''),
              msg.payload.value
            );
          }
        } catch {
          // ignore malformed packet
        }
      });
    }

    const engine = new JafaritoEngine(el, {
      difficulty,
      settings,
      isOnlineCoop: Boolean(coopSession),
      isCoopHost: coopSession?.isHost ?? true,
      keypadSecretCode: '4729',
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
        onOpenBreakerPuzzle: () => {
          setBreakerStep(0);
          setBreakerError(null);
          setShowBreakerModal(true);
          engineRef.current?.setPaused(true);
        },
        onOpenKeypadModal: () => {
          setKeypadInput('');
          setKeypadError(null);
          setShowKeypadModal(true);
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
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'jafarito_end', payload: { outcome: 'gameover' } }));
          }
        },
        onVictory: (elapsedSec) => {
          setStoryBeat(null);
          onRecordEscape(elapsedSec);
          setOutcome({
            kind: 'victory',
            messageAr:
              'عبرتَ البوابة الحديدية خارج قصر جعفريتو، لكن صوت المذياع المشوّش كشف أن وادي الضباب بأكمله لم يفتح لك طريق العودة بعد...',
            elapsedSec,
          });
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'jafarito_end', payload: { outcome: 'victory' } }));
          }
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
            return;
          }
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'jafarito_player_state', payload: st }));
          }
        },
        onEmitMonsterState: (st) => {
          if (useNearby) {
            sharedMultiplayer.sendNearbyGamePacket('jafarito', 'event', {
              eventType: 'monster_state',
              ...st,
            });
            return;
          }
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'jafarito_monster_state', payload: st }));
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
            return;
          }
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({ type: 'jafarito_world_event', payload: { kind, targetId, value } })
            );
          }
        },
      },
    });
    engineRef.current = engine;

    return () => {
      unsubNearby?.();
      engine.dispose();
      engineRef.current = null;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'jafarito_leave', payload: {} }));
        }
        ws.close();
        wsRef.current = null;
      }
    };
    // Run nonce forces clean rebuild on retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, runNonce]);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  const showTouch =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isCoarsePointer && !psConnected);

  const handleBreakerSwitch = (num: number) => {
    jafaritoAudio.playKeypadTone('beep');
    if (num === breakerStep + 1) {
      const next = breakerStep + 1;
      setBreakerStep(next);
      setBreakerError(null);
      if (next >= 3) {
        setShowBreakerModal(false);
        engineRef.current?.setPaused(false);
        engineRef.current?.completeBreakerPuzzle();
      }
    } else {
      jafaritoAudio.playKeypadTone('error');
      setBreakerStep(0);
      setBreakerError('الترتيب خاطئ! وصّل القواطع بالترتيب: 1 ← 2 ← 3');
    }
  };

  const handleKeypadSubmit = () => {
    const ok = engineRef.current?.submitKeypadCode(keypadInput);
    if (ok) {
      setShowKeypadModal(false);
      engineRef.current?.setPaused(false);
    } else {
      setKeypadError(
        hud.hasMasterKey ? 'الكود السري غير صحيح!' : 'تحتاج الكود الصحيح + المفتاح الرئيسي!'
      );
    }
  };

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
          <div className="text-center text-xs font-black text-amber-300 bg-black/75 mx-auto px-4 py-1.5 rounded-xl border border-amber-600/60">
            <EyeOff className="w-3.5 h-3.5 inline ml-1.5" />
            {hud.hidingLabelAr || 'أنت مختبئ الآن — التزم الصمت'}
          </div>
          <div className="h-[22%] bg-black/95 border-t-2 border-zinc-800" />
        </div>
      )}

      {/* Proximity Danger Red Edge Vignette (pure CSS gradient, no blur) */}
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
      {!paused && !showBreakerModal && !showKeypadModal && !outcome && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <div className="w-2 h-2 rounded-full bg-white/80 border border-black" />
        </div>
      )}

      {/* Top HUD: Objective + Inventory Pills + Timer + Pause */}
      <div className="pointer-events-none absolute top-2 inset-x-2 sm:inset-x-4 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="bg-zinc-950/88 border border-red-800/70 rounded-2xl px-3 py-1.5 max-w-md shadow-xl">
          <div className="text-[10px] font-black text-red-400">المهمة الحالية · SXF4</div>
          <div className="text-xs font-black text-zinc-100 leading-snug">{hud.objectiveAr}</div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="bg-zinc-950/90 border border-zinc-700 rounded-xl px-2.5 py-1 text-[11px] font-black text-sky-300 flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" />
            <span>فيوز {hud.fusesCollected}/3</span>
          </div>
          {hud.breakerFixed && (
            <div className="bg-emerald-950/90 border border-emerald-500 rounded-xl px-2 py-1 text-[11px] font-black text-emerald-300">
              طاقة ✓
            </div>
          )}
          {hud.hasCrowbar && (
            <div className="bg-orange-950/90 border border-orange-500 rounded-xl px-2 py-1 text-[11px] font-black text-orange-300 flex items-center gap-1">
              <Wrench className="w-3 h-3" />
              <span>عتلة</span>
            </div>
          )}
          {hud.hasStudyKey && (
            <div className="bg-amber-950/90 border border-amber-500 rounded-xl px-2 py-1 text-[11px] font-black text-amber-300 flex items-center gap-1">
              <KeyRound className="w-3 h-3" />
              <span>مفتاح المكتب</span>
            </div>
          )}
          {hud.hasMasterKey && (
            <div className="bg-yellow-950/90 border border-yellow-400 rounded-xl px-2 py-1 text-[11px] font-black text-yellow-200 flex items-center gap-1">
              <KeyRound className="w-3 h-3" />
              <span>المفتاح الرئيسي</span>
            </div>
          )}
          {hud.keypadCode && (
            <div className="bg-zinc-950/95 border border-white/50 rounded-xl px-2.5 py-1 text-[11px] font-mono font-black text-white">
              CODE: {hud.keypadCode}
            </div>
          )}
          <div className="bg-zinc-950/90 border border-zinc-700 rounded-xl px-2.5 py-1 text-xs font-mono font-black text-zinc-200">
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
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 bg-red-950/95 border border-red-500 rounded-2xl px-4 py-1.5 text-xs font-black text-red-100 shadow-2xl">
          {hud.alertToastAr}
        </div>
      )}

      {/* Dynamic In-Game Horror Story Beat Banner */}
      {storyBeat && !paused && !outcome && (
        <div className="pointer-events-none absolute top-[4.5rem] right-3 sm:right-5 z-20 max-w-sm bg-zinc-950/94 border-r-4 border-red-600 border-y border-l border-red-900/70 rounded-2xl px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.8)]">
          <div className="text-[10px] font-black tracking-wide text-red-400">
            {storyBeat.chapterAr}
          </div>
          <p className="text-[11px] sm:text-xs font-bold text-zinc-100 leading-relaxed mt-0.5">
            {storyBeat.textAr}
          </p>
        </div>
      )}

      {/* Interactive Context Prompt */}
      {hud.promptTextAr && !outcome && (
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
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col gap-1.5 bg-zinc-950/88 border border-zinc-800 rounded-2xl p-2.5 w-48 sm:w-56">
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

      {/* Touch Controls Overlay for Mobile / Tablet */}
      {showTouch && !paused && !outcome && (
        <>
          {/* Right Swipe Camera Look Pad */}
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

          {/* Left Virtual Move Joystick */}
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

          {/* Right Action Cluster */}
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

      {/* Breaker Box 3-Switch Puzzle Modal */}
      {showBreakerModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-sky-500 rounded-3xl p-5 w-full max-w-sm space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-sky-300 flex items-center gap-1.5">
                <Zap className="w-5 h-5" />
                <span>لوحة كهرباء القبو</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowBreakerModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-zinc-300">
              شغّل قواطع الفيوزات بالترتيب الصحيح (1 ثم 2 ثم 3) لإعادة الطاقة:
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {[2, 1, 3].map((n) => {
                const active = breakerStep >= n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleBreakerSwitch(n)}
                    className={`py-5 rounded-2xl border-2 font-black text-lg cursor-pointer transition-transform active:scale-95 ${
                      active
                        ? 'bg-emerald-600 border-emerald-300 text-white'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-sky-400'
                    }`}
                  >
                    قاطع #{n}
                  </button>
                );
              })}
            </div>
            {breakerError && <p className="text-xs font-bold text-rose-400">{breakerError}</p>}
          </div>
        </div>
      )}

      {/* Front Door 4-Digit Keypad Modal */}
      {showKeypadModal && (
        <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-amber-500 rounded-3xl p-5 w-full max-w-xs space-y-3 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-300">لوحة أرقام الباب الرئيسي</h3>
              <button
                type="button"
                onClick={() => {
                  setShowKeypadModal(false);
                  engineRef.current?.setPaused(false);
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {hud.keypadCode ? (
              <div className="text-[11px] font-bold text-emerald-300">
                الرمز من الورقة: <span className="font-mono font-black">{hud.keypadCode}</span>
              </div>
            ) : (
              <div className="text-[11px] font-bold text-zinc-400">
                ابحث عن ورقة الرمز السري داخل مكتب جعفريتو!
              </div>
            )}
            <div className="bg-black border border-zinc-700 rounded-xl py-2.5 text-2xl font-mono font-black tracking-[0.35em] text-amber-300">
              {keypadInput.padEnd(4, '•')}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'مسح', '0', 'فتح'].map((btn) => (
                <button
                  key={btn}
                  type="button"
                  onClick={() => {
                    if (btn === 'مسح') {
                      setKeypadInput('');
                      setKeypadError(null);
                    } else if (btn === 'فتح') {
                      handleKeypadSubmit();
                    } else if (keypadInput.length < 4) {
                      jafaritoAudio.playKeypadTone('beep');
                      setKeypadInput((v) => v + btn);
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
            {keypadError && <p className="text-xs font-bold text-rose-400">{keypadError}</p>}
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

      {/* Cinematic Escape Finale Cutscene / Credits & Game Over Overlay */}
      {outcome && outcome.kind === 'victory' && finalePhase === 'cutscene' && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-6 sm:p-10 overflow-hidden">
          {/* Storm Night & Getaway Headlights Atmospheric Backdrop */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                finaleStep === 0
                  ? 'radial-gradient(circle at 50% 45%, rgba(254, 240, 138, 0.28) 0%, rgba(15, 23, 42, 0.85) 42%, #020305 100%)'
                  : 'radial-gradient(circle at 50% 48%, rgba(185, 28, 28, 0.34) 0%, rgba(10, 4, 6, 0.94) 50%, #000 100%)',
            }}
          />

          <div className="relative z-10 flex items-center justify-between">
            <div className="bg-zinc-950/90 border border-red-800/80 rounded-2xl px-4 py-2">
              <div className="text-xs font-black tracking-wider text-red-400">
                THE BUTCHER JAFARITO · SXF4
              </div>
              <div className="text-sm font-black text-white">المشهد الختامي — بوابة وادي الضباب</div>
            </div>
            <button
              type="button"
              onClick={() => setFinalePhase('credits')}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-black text-zinc-200 cursor-pointer"
            >
              تخطي إلى الختامية
            </button>
          </div>

          <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6 my-auto">
            {finaleStep === 0 ? (
              <>
                <div className="w-24 h-24 mx-auto rounded-full bg-amber-950/70 border-2 border-amber-400/70 flex items-center justify-center shadow-[0_0_60px_rgba(251,191,36,0.35)]">
                  <Trophy className="w-12 h-12 text-amber-300" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-amber-200">
                  اخترقتَ بوابة الشارع الحديدية وسط العاصفة!
                </h2>
                <p className="text-sm sm:text-base font-bold text-zinc-200 leading-relaxed">
                  انطلقتَ نحو أضواء السيارة على الطريق الترابي بينما دوّى بوق الإنقاذ... لكن ضباب الوادي ازداد كثافةً كأنه يغلق الطريق من جديد.
                </p>
              </>
            ) : (
              <>
                {/* Haunting Crimson Single-Eye Attic Window Silhouette */}
                <div className="mx-auto w-28 h-28 rounded-full bg-red-950/90 border-4 border-red-700/80 flex items-center justify-center shadow-[0_0_80px_rgba(220,38,38,0.65)]">
                  <div className="w-14 h-9 rounded-full bg-red-600 flex items-center justify-center border-2 border-black">
                    <div className="w-5 h-5 rounded-full bg-zinc-200 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-black" />
                    </div>
                  </div>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-red-400">
                  {finaleStep === 1
                    ? 'نافذة الطابق العلوي تشتعل بالأحمر خلفك!'
                    : 'تشوّش مذياع السيارة بصوتٍ يمزّق الصمت!'}
                </h2>
                <p className="text-sm sm:text-base font-bold text-zinc-300 leading-relaxed">
                  {finaleStep === 1
                    ? 'التفتَّ لحظةً عبر الزجاج الخلفي... فرأيتَ عين جعفريتو الوحيدة تلمع من نافذة القصر المظلم وأذرعه الست تطرق الزجاج ببطء، ومعها ظلٌّ ثانٍ يتحرك عند البوابة...'
                    : 'في السجل الذي أخذتَه من المكتب كانت جملة لم تقرأها: «القصر لم يكن سوى الفخ الأول... عقدتُ صفقةً مع وادي الضباب كله، وهروبك لم يكن النهاية!»'}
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
                {outcome.kind === 'victory' ? 'نهاية الفصل الأول — نجوتَ من القصر!' : 'تم الإمساك بك!'}
              </h2>
            </div>

            <p className="text-xs sm:text-sm font-bold text-zinc-200 leading-relaxed">
              {outcome.messageAr}
            </p>

            {outcome.kind === 'victory' && (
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
                <div className="col-span-2 bg-red-950/50 border border-red-700/70 rounded-xl py-2.5 px-3 text-[11px] text-red-200 leading-relaxed">
                  نهاية الفصل الأول — يتبع في السفاح جعفريتو: الجزء الثاني · SXF4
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
