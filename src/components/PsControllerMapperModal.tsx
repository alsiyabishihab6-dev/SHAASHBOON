import React, { useEffect, useState } from 'react';
import { Check, Gamepad2, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_PS_BINDINGS,
  gamepadManager,
  normalizePsBindings,
  PS_ACTION_LIST,
  PS_ACTION_META,
  PS_BUTTON_META,
  PS_BUTTON_ORDER,
} from '../game/input/gamepadManager';
import { soundEngine } from '../game/audio/soundEngine';
import { PsActionId, PsButtonId, PsControllerBindings } from '../game/types';

interface PsControllerMapperModalProps {
  bindings?: PsControllerBindings;
  onSave: (nextBindings: PsControllerBindings) => void;
  onClose: () => void;
}

export const PsControllerMapperModal: React.FC<PsControllerMapperModalProps> = ({
  bindings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<PsControllerBindings>(() => normalizePsBindings(bindings));
  const [capturingAction, setCapturingAction] = useState<PsActionId | null>(null);
  const [livePressed, setLivePressed] = useState<PsButtonId[]>([]);
  const [controllerStatus, setControllerStatus] = useState(() => gamepadManager.getStatus());

  useEffect(() => {
    const unsub = gamepadManager.subscribe(() => {
      setControllerStatus(gamepadManager.getStatus());
    });

    const rafLoop = () => {
      const pressed = gamepadManager.getRawPressedButtonIds();
      setLivePressed(pressed);
      if (capturingAction && pressed.length > 0) {
        const chosenBtn = pressed[0];
        setDraft((prev) => ({
          ...prev,
          [chosenBtn]: capturingAction,
        }));
        setCapturingAction(null);
        soundEngine.playUiClick();
      }
      rafId = window.requestAnimationFrame(rafLoop);
    };
    let rafId = window.requestAnimationFrame(rafLoop);

    return () => {
      unsub();
      window.cancelAnimationFrame(rafId);
    };
  }, [capturingAction]);

  const handleAssignButton = (btn: PsButtonId, action: PsActionId) => {
    soundEngine.playUiClick();
    setDraft((prev) => ({ ...prev, [btn]: action }));
  };

  const handleReset = () => {
    soundEngine.playUiClick();
    setDraft({ ...DEFAULT_PS_BINDINGS });
    setCapturingAction(null);
  };

  const handleSave = () => {
    soundEngine.playPurchase();
    onSave(draft);
    onClose();
  };

  return (
    <div className="absolute inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-slate-900 border-2 border-indigo-400/70 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-6 h-6 text-indigo-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">تخصيص يد التحكم (PlayStation 14 زر)</h2>
              <p className="text-[11px] text-slate-400">
                {controllerStatus.connected
                  ? `متصلة الآن: ${controllerStatus.name}`
                  : 'يمكنك التعديل مسبقاً أو توصيل يد PlayStation لالتقاط الأزرار مباشرة'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>استعادة الافتراضي</span>
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto game-scroll space-y-4">
          {/* Quick Action Capture Row */}
          <div className="bg-slate-950/80 border border-indigo-500/35 rounded-2xl p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-indigo-300">
                الالتقاط السريع باليد (اختر الوظيفة ثم اضغط الزر على يد التحكم):
              </span>
              {capturingAction && (
                <button
                  onClick={() => setCapturingAction(null)}
                  className="text-[11px] font-bold text-rose-400 cursor-pointer"
                >
                  إلغاء الالتقاط
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PS_ACTION_LIST.map((act) => {
                const isWaiting = capturingAction === act;
                return (
                  <button
                    key={act}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setCapturingAction(isWaiting ? null : act);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border cursor-pointer transition-colors ${
                      isWaiting
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                    }`}
                  >
                    {isWaiting ? `اضغط أي زر لـ ${PS_ACTION_META[act].labelAr}...` : PS_ACTION_META[act].labelAr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* All 14 DualSense / DualShock Buttons Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PS_BUTTON_ORDER.map((btnId) => {
              const meta = PS_BUTTON_META[btnId];
              const isHeld = livePressed.includes(btnId);
              return (
                <div
                  key={btnId}
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                    isHeld
                      ? 'bg-indigo-950/90 border-amber-400'
                      : 'bg-slate-950/85 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 border ${
                        isHeld
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-900 text-indigo-300 border-slate-700'
                      }`}
                    >
                      {meta.symbol}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{meta.labelAr}</div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">{btnId}</div>
                    </div>
                  </div>

                  <select
                    value={draft[btnId]}
                    onChange={(e) => handleAssignButton(btnId, e.target.value as PsActionId)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-amber-300 outline-none focus:border-indigo-400 cursor-pointer max-w-[140px]"
                  >
                    {PS_ACTION_LIST.map((act) => (
                      <option key={act} value={act}>
                        {PS_ACTION_META[act].labelAr}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            تطبق الإعدادات في شعشبون 2.5D وحرب شعشبون 3D والسفاح جعفريتو.
          </span>
          <div className="flex items-center gap-2 mr-auto">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              onClick={handleSave}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>حفظ التخصيص</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
