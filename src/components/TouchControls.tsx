import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Zap } from 'lucide-react';
import { CharacterDef, HudSnapshot, TouchLayoutSettings } from '../game/types';

interface TouchControlsProps {
  visible: boolean;
  character: CharacterDef;
  hud: HudSnapshot;
  psConnected?: boolean;
  touchLayout?: TouchLayoutSettings;
  onMoveHorizontal: (dir: number) => void;
  onSlideChange: (down: boolean) => void;
  onJump: () => void;
  onAbility: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  hud,
  touchLayout,
  onMoveHorizontal,
  onSlideChange,
  onJump,
  onAbility,
}) => {
  const leftPressedRef = useRef(false);
  const rightPressedRef = useRef(false);
  const [activeDir, setActiveDir] = useState<number>(0);
  const [sliding, setSliding] = useState(false);

  const syncDirection = () => {
    const dir = (rightPressedRef.current ? 1 : 0) - (leftPressedRef.current ? 1 : 0);
    setActiveDir(dir);
    onMoveHorizontal(dir);
  };

  if (!visible) {
    return null;
  }

  const layout = touchLayout ?? {
    scale: 1,
    opacity: 0.85,
    joystickSide: 'left',
    bottomOffset: 16,
  };
  const cooldownPct = Math.round(hud.abilityCooldownRatio * 100);
  const isLeftMove = layout.joystickSide !== 'right';

  return (
    <div
      className="absolute inset-0 pointer-events-none z-20"
      style={{ opacity: Math.min(1, Math.max(0.35, layout.opacity)) }}
    >
      {/* Movement Pads */}
      <div
        dir="ltr"
        style={{
          bottom: `${layout.bottomOffset}px`,
          transform: `scale(${layout.scale})`,
          transformOrigin: isLeftMove ? 'bottom left' : 'bottom right',
        }}
        className={`pointer-events-auto absolute ${
          isLeftMove ? 'left-3 sm:left-5' : 'right-3 sm:right-5'
        } flex items-center gap-2 sm:gap-3 touch-none`}
      >
        <button
          aria-label="تحرك يسار"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            leftPressedRef.current = true;
            syncDirection();
          }}
          onPointerUp={() => {
            leftPressedRef.current = false;
            syncDirection();
          }}
          onPointerCancel={() => {
            leftPressedRef.current = false;
            syncDirection();
          }}
          className={`w-15 h-15 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center shadow-xl transition-transform cursor-pointer ${
            activeDir < 0
              ? 'bg-amber-400 border-white text-slate-950 scale-95'
              : 'bg-slate-950/75 border-slate-300/60 text-white'
          }`}
        >
          <ArrowLeft className="w-7 h-7 sm:w-9 sm:h-9 stroke-[2.8]" />
        </button>

        <button
          aria-label="تحرك يمين"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            rightPressedRef.current = true;
            syncDirection();
          }}
          onPointerUp={() => {
            rightPressedRef.current = false;
            syncDirection();
          }}
          onPointerCancel={() => {
            rightPressedRef.current = false;
            syncDirection();
          }}
          className={`w-15 h-15 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center shadow-xl transition-transform cursor-pointer ${
            activeDir > 0
              ? 'bg-amber-400 border-white text-slate-950 scale-95'
              : 'bg-slate-950/75 border-slate-300/60 text-white'
          }`}
        >
          <ArrowRight className="w-7 h-7 sm:w-9 sm:h-9 stroke-[2.8]" />
        </button>
      </div>

      {/* Action Buttons (Slide + Special Ability + Jump) */}
      <div
        dir="ltr"
        style={{
          bottom: `${layout.bottomOffset}px`,
          transform: `scale(${layout.scale})`,
          transformOrigin: isLeftMove ? 'bottom right' : 'bottom left',
        }}
        className={`pointer-events-auto absolute ${
          isLeftMove ? 'right-3 sm:right-5' : 'left-3 sm:left-5'
        } flex items-end gap-2 sm:gap-3 touch-none`}
      >
        <button
          aria-label="تزحلق"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setSliding(true);
            onSlideChange(true);
          }}
          onPointerUp={() => {
            setSliding(false);
            onSlideChange(false);
          }}
          onPointerCancel={() => {
            setSliding(false);
            onSlideChange(false);
          }}
          className={`w-13 h-13 sm:w-16 sm:h-16 rounded-full border-2 font-black flex flex-col items-center justify-center shadow-xl transition-transform cursor-pointer ${
            sliding
              ? 'bg-sky-400 border-white text-slate-950 scale-90'
              : 'bg-slate-950/80 border-sky-300/75 text-sky-200'
          }`}
        >
          <ArrowDown className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.8]" />
          <span className="text-[9px] sm:text-[10px] leading-none mt-0.5">تزحلق</span>
        </button>

        <button
          aria-label="قدرة خاصة"
          onPointerDown={(e) => {
            e.preventDefault();
            onAbility();
          }}
          className={`relative w-14 h-14 sm:w-18 sm:h-18 rounded-full border-2 border-white font-black flex flex-col items-center justify-center shadow-xl active:scale-90 cursor-pointer overflow-hidden ${
            cooldownPct > 0 ? 'bg-slate-800 text-slate-300' : 'bg-emerald-500 text-slate-950'
          }`}
        >
          {cooldownPct > 0 && (
            <div
              className="absolute inset-x-0 bottom-0 bg-emerald-500/45"
              style={{ height: `${100 - cooldownPct}%` }}
            />
          )}
          <Zap className="w-5 h-5 sm:w-6 sm:h-6 relative z-10" />
          <span className="text-[9px] sm:text-[10px] leading-none mt-0.5 relative z-10">قدرة</span>
        </button>

        <button
          aria-label="قفز"
          onPointerDown={(e) => {
            e.preventDefault();
            onJump();
          }}
          className="w-17 h-17 sm:w-22 sm:h-22 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-3 border-white text-slate-950 font-black flex flex-col items-center justify-center shadow-2xl active:scale-90 cursor-pointer"
        >
          <ArrowUp className="w-6 h-6 sm:w-8 sm:h-8 stroke-[3]" />
          <span className="text-[11px] sm:text-xs leading-none">قفز</span>
        </button>
      </div>
    </div>
  );
};
