import React, { useRef } from 'react';
import {
  Anchor,
  ArrowUp,
  Camera,
  Flag,
  Gamepad2,
  Link2,
  Pause,
  RotateCcw,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ChainsHudSnapshot, TouchLayoutSettings } from '../../game/types';

interface ChainsHudProps {
  hud: ChainsHudSnapshot;
  showTouchControls: boolean;
  touchLayout: TouchLayoutSettings;
  controllerFamily: 'playstation' | 'xbox' | 'generic' | 'none';
  onToggleCamera: () => void;
  onOpenPause: () => void;
  onOpenOnline: () => void;
  onRespawnCheckpoint: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchLookDelta: (dx: number, dy: number) => void;
  onTouchJump: () => void;
  onTouchPullChange: (down: boolean) => void;
}

export const ChainsHud: React.FC<ChainsHudProps> = ({
  hud,
  showTouchControls,
  touchLayout,
  controllerFamily,
  onToggleCamera,
  onOpenPause,
  onOpenOnline,
  onRespawnCheckpoint,
  onTouchMove,
  onTouchLookDelta,
  onTouchJump,
  onTouchPullChange,
}) => {
  const joyContainerRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const glyphs =
    controllerFamily === 'playstation'
      ? { jump: '✕', pull: 'L1', cam: '△', pause: 'OPTIONS' }
      : controllerFamily === 'xbox' || controllerFamily === 'generic'
      ? { jump: 'A', pull: 'LB', cam: 'Y', pause: 'MENU' }
      : null;

  const isLeftJoystick = touchLayout.joystickSide !== 'right';
  const touchScale = Math.max(0.7, Math.min(1.35, touchLayout.scale || 1));
  const touchOpacity = Math.max(0.35, Math.min(1, touchLayout.opacity || 0.85));
  const bottomPx = Math.max(8, Math.min(48, touchLayout.bottomOffset ?? 16));

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    onTouchMove(dx / maxR, dy / maxR);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
    onTouchMove(0, 0);
  };

  const tensionPct = Math.min(100, Math.round(hud.chainTensionRatio * 100));
  const connLabel =
    hud.connectionState === 'connected' && hud.roomCode
      ? `متصل · غرفة ${hud.roomCode}`
      : hud.connectionState === 'connecting'
      ? 'جاري الاتصال...'
      : hud.connectionState === 'reconnecting'
      ? 'إعادة الاتصال...'
      : 'لعب فردي (محلي)';

  const mins = Math.floor(hud.elapsedSec / 60);
  const secs = String(hud.elapsedSec % 60).padStart(2, '0');

  return (
    <div dir="rtl" className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right/Full Touch Look Drag Surface (behind HUD buttons) */}
      {showTouchControls && (
        <div
          className="pointer-events-auto absolute inset-0"
          onPointerDown={(e) => {
            if (lookPointerId.current === null) {
              lookPointerId.current = e.pointerId;
              lastLookPos.current = { x: e.clientX, y: e.clientY };
            }
          }}
          onPointerMove={(e) => {
            if (lookPointerId.current === e.pointerId) {
              const dx = e.clientX - lastLookPos.current.x;
              const dy = e.clientY - lastLookPos.current.y;
              lastLookPos.current = { x: e.clientX, y: e.clientY };
              onTouchLookDelta(dx, dy);
            }
          }}
          onPointerUp={(e) => {
            if (lookPointerId.current === e.pointerId) {
              lookPointerId.current = null;
            }
          }}
          onPointerCancel={(e) => {
            if (lookPointerId.current === e.pointerId) {
              lookPointerId.current = null;
            }
          }}
        />
      )}

      {/* Top Non-Obtrusive Bar */}
      <div className="relative z-10 flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
        {/* Biome, Height & Next Checkpoint */}
        <div className="pointer-events-auto bg-slate-950/88 border border-slate-700/80 rounded-2xl px-3 py-2 shadow-xl max-w-[260px] sm:max-w-xs">
          <div className="flex items-center justify-between gap-3 text-xs font-black text-amber-300">
            <span className="truncate">{hud.biomeNameAr}</span>
            <span className="tabular-nums text-slate-300 shrink-0">
              {mins}:{secs}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-slate-200 tabular-nums">
            <span>الارتفاع {hud.heightMeters}م</span>
            <span aria-hidden="true" className="text-slate-500">/</span>
            <span>نقطة الحفظ {hud.checkpointIndex}/{hud.totalCheckpoints}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-emerald-300 flex items-center gap-1">
              <Flag className="w-3 h-3" />
              {hud.nextCheckpointMeters}م
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-amber-300 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              {hud.relicsCollected ?? 0}/{hud.totalRelics ?? 7}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-all duration-150"
              style={{ width: `${hud.progressPct}%` }}
            />
          </div>
        </div>

        {/* Center Status: Connection, Players & Chain Tension */}
        <div className="pointer-events-auto hidden md:flex items-center gap-3 bg-slate-950/88 border border-slate-700/80 rounded-2xl px-3.5 py-2 shadow-xl text-xs font-bold">
          <button
            type="button"
            onClick={onOpenOnline}
            className="flex items-center gap-1.5 text-slate-100 hover:text-amber-300 cursor-pointer whitespace-nowrap"
          >
            {hud.connectionState === 'connected' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{connLabel}</span>
          </button>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="flex items-center gap-1 text-sky-300 tabular-nums whitespace-nowrap">
            <Users className="w-3.5 h-3.5" />
            {hud.playerCount}/{hud.maxPlayers} لاعبين
          </span>
          {hud.playerCount > 1 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span
                className={`flex items-center gap-1 tabular-nums whitespace-nowrap ${
                  tensionPct > 85 ? 'text-rose-400 font-black' : 'text-slate-200'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                {hud.maxChainDistance}م / {hud.maxChainLimit}م ({tensionPct}%)
              </span>
            </>
          )}
        </div>

        {/* Top-Left Action Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenOnline}
            className="flex items-center gap-1.5 bg-slate-950/90 hover:bg-slate-800 border border-emerald-500/50 text-emerald-300 font-black text-xs px-2.5 sm:px-3 py-2 rounded-xl shadow-lg cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline">
              {hud.connectionState === 'connected' ? `الغرفة (${hud.playerCount}/4)` : 'أونلاين'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            className="flex items-center gap-1.5 bg-slate-950/90 hover:bg-slate-800 border border-sky-500/50 text-sky-200 font-black text-xs px-2.5 sm:px-3 py-2 rounded-xl shadow-lg cursor-pointer whitespace-nowrap"
            title="تبديل الكاميرا (V)"
          >
            <Camera className="w-4 h-4" />
            <span>{hud.perspective === 'fps' ? 'أول' : 'ثالث'}</span>
            {glyphs && (
              <span className="text-[10px] bg-sky-500/20 px-1 rounded">{glyphs.cam}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onRespawnCheckpoint}
            className="flex items-center gap-1 bg-slate-950/90 hover:bg-slate-800 border border-amber-500/50 text-amber-300 font-black text-xs px-2.5 py-2 rounded-xl shadow-lg cursor-pointer"
            title="العودة لآخر نقطة حفظ جماعية"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            className="flex items-center gap-1 bg-slate-950/90 hover:bg-slate-800 border border-slate-600 text-white font-black text-xs px-2.5 sm:px-3 py-2 rounded-xl shadow-lg cursor-pointer whitespace-nowrap"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden sm:inline">إيقاف</span>
          </button>
        </div>
      </div>

      {/* Compact Mobile Connection & Chain Strip */}
      <div className="md:hidden relative z-10 flex items-center justify-center px-3 -mt-1">
        <div className="bg-slate-950/88 border border-slate-800 rounded-xl px-3 py-1 text-[11px] font-bold text-slate-200 flex items-center gap-2 tabular-nums">
          <span>{connLabel}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-sky-300">{hud.playerCount}/{hud.maxPlayers}</span>
          {hud.playerCount > 1 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className={tensionPct > 85 ? 'text-rose-400 font-black' : 'text-amber-300'}>
                سلسلة {hud.maxChainDistance}م
              </span>
            </>
          )}
        </div>
      </div>

      {/* Hanging / Rescue / Respawn Alert Banners */}
      <div className="relative z-10 flex flex-col items-center gap-1.5 mt-2 px-4">
        {hud.teamRespawnBannerSec > 0 && (
          <div className="bg-amber-950/92 border border-amber-400 text-amber-200 text-xs font-black px-4 py-1.5 rounded-xl shadow-lg">
            عاد الفريق معاً إلى نقطة الحفظ الجماعية #{hud.checkpointIndex}
          </div>
        )}
        {hud.localHanging && (
          <div className="bg-rose-950/92 border border-rose-500 text-rose-100 text-xs font-black px-4 py-1.5 rounded-xl shadow-lg">
            أنت معلّق بالسلسلة! انتظر سحب فريقك أو تحرّك للتوازن
          </div>
        )}
        {!hud.localHanging && hud.interactHintAr && (
          <div className="bg-emerald-950/92 border border-emerald-400 text-emerald-100 text-xs font-black px-4 py-1.5 rounded-xl shadow-lg">
            {hud.interactHintAr}
            {hud.interactHintAr.includes('اسحب') || hud.interactHintAr.includes('ساعد')
              ? ` ${glyphs ? `(${glyphs.pull})` : '(E / زر التفاعل)'}`
              : ''}
          </div>
        )}
      </div>

      {/* Desktop Compact Controls Helper & Controller Indicator */}
      {!showTouchControls && (
        <div className="relative z-10 fixed bottom-3 left-1/2 -translate-x-1/2 bg-slate-950/82 border border-slate-800 rounded-xl px-3.5 py-1.5 text-[11px] font-bold text-slate-300 flex items-center gap-3 whitespace-nowrap">
          <span>WASD حركة</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Space قفز ({glyphs ? glyphs.jump : 'مسافة'})</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>E تفاعل/سحب ({glyphs ? glyphs.pull : 'E'})</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>V الكاميرا ({glyphs ? glyphs.cam : 'V'})</span>
          {controllerFamily !== 'none' && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-indigo-300 flex items-center gap-1">
                <Gamepad2 className="w-3.5 h-3.5" />
                {controllerFamily === 'playstation' ? 'PlayStation' : controllerFamily === 'xbox' ? 'Xbox' : 'Bluetooth'}
              </span>
            </>
          )}
        </div>
      )}

      {/* Customizable Tablet Touch Controls */}
      {showTouchControls && (
        <>
          {/* Virtual Joystick */}
          <div
            ref={joyContainerRef}
            className="pointer-events-auto fixed z-20 rounded-full bg-slate-950/75 border-2 border-slate-500/70 flex items-center justify-center touch-none"
            style={{
              width: 128,
              height: 128,
              bottom: `${bottomPx}px`,
              [isLeftJoystick ? 'left' : 'right']: '18px',
              opacity: touchOpacity,
              transform: `scale(${touchScale})`,
              transformOrigin: isLeftJoystick ? 'bottom left' : 'bottom right',
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              joyPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerId.current === e.pointerId) {
                updateJoystick(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (joyPointerId.current === e.pointerId) {
                resetJoystick();
              }
            }}
            onPointerCancel={() => resetJoystick()}
          >
            <div
              ref={joyKnobRef}
              className="w-12 h-12 rounded-full bg-amber-400 border-2 border-white shadow-lg"
            />
          </div>

          {/* Action Buttons Cluster */}
          <div
            className="pointer-events-auto fixed z-20 flex items-end gap-2.5 touch-none"
            style={{
              bottom: `${bottomPx}px`,
              [isLeftJoystick ? 'right' : 'left']: '18px',
              opacity: touchOpacity,
              transform: `scale(${touchScale})`,
              transformOrigin: isLeftJoystick ? 'bottom right' : 'bottom left',
            }}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchPullChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onTouchPullChange(false);
              }}
              onPointerCancel={() => onTouchPullChange(false)}
              className={`w-16 h-16 rounded-2xl border-2 font-black text-xs flex flex-col items-center justify-center gap-1 shadow-xl active:scale-95 ${
                hud.canPullTeammate
                  ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                  : 'bg-slate-900/90 border-amber-400/70 text-amber-200'
              }`}
            >
              <Anchor className="w-5 h-5" />
              <span>تفاعل/سحب</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchJump();
              }}
              className="w-20 h-20 rounded-full bg-amber-400 border-2 border-amber-100 text-slate-950 font-black text-sm flex flex-col items-center justify-center gap-0.5 shadow-xl active:scale-95"
            >
              <ArrowUp className="w-6 h-6" />
              <span>قفز</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
