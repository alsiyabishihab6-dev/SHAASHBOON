import React, { useState } from 'react';
import { Cloud, Gamepad2, RotateCcw, Sliders, Volume2, X } from 'lucide-react';
import { GameSettings, GraphicsQuality, SaveData } from '../game/types';
import { PsControllerMapperModal } from './PsControllerMapperModal';

interface SettingsModalProps {
  save: SaveData;
  onUpdateSettings: (next: GameSettings) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  onUpdateSettings,
  onResetProgress,
  onClose,
}) => {
  const s = save.settings;
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPsMapper, setShowPsMapper] = useState(false);

  const patch = (partial: Partial<GameSettings>) => {
    onUpdateSettings({ ...s, ...partial });
  };

  return (
    <div className="absolute inset-0 bg-slate-950/90 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/50 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-400" />
            <h2 className="text-xl font-black text-amber-300">الإعدادات والصوت والحفظ</h2>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 game-scroll">
          {/* Audio */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-emerald-400" />
                تشغيل الموسيقى الخلفية
              </span>
              <button
                onClick={() => patch({ musicEnabled: !s.musicEnabled })}
                className={`px-4 py-1.5 rounded-xl font-black text-xs cursor-pointer ${
                  s.musicEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {s.musicEnabled ? 'مفعّلة' : 'موقفة'}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>مستوى الموسيقى</span>
                <span className="tabular-nums">{Math.round(s.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.musicVolume}
                onChange={(e) => patch({ musicVolume: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>مستوى المؤثرات الصوتية</span>
                <span className="tabular-nums">{Math.round(s.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.sfxVolume}
                onChange={(e) => patch({ sfxVolume: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          {/* Graphics & Controls */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div>
              <div className="text-xs font-bold text-slate-300 mb-2">جودة الرسومات</div>
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => {
                  const activeQ = s.graphicsQuality === 'ultra' ? 'high' : s.graphicsQuality;
                  return (
                    <button
                      key={q}
                      onClick={() => patch({ graphicsQuality: q })}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        activeQ === q
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {q === 'low' ? 'منخفضة' : q === 'medium' ? 'متوسطة' : 'عالية'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-300 mb-2">أزرار التحكم باللمس (للأجهزة اللوحية)</div>
              <div className="grid grid-cols-3 gap-2">
                {(['auto', 'always', 'off'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => patch({ showTouchControls: mode })}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      s.showTouchControls === mode
                        ? 'bg-sky-500 text-white border-sky-400'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {mode === 'auto' ? 'تلقائي' : mode === 'always' ? 'مفعّلة دائماً' : 'إخفاء'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm font-bold text-slate-200">الاهتزاز (Vibration)</span>
              <button
                onClick={() => patch({ vibrationEnabled: !s.vibrationEnabled })}
                className={`px-4 py-1.5 rounded-xl font-black text-xs cursor-pointer ${
                  s.vibrationEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {s.vibrationEnabled ? 'مفعّل' : 'متوقف'}
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
              <div>
                <div className="text-sm font-bold text-indigo-300 flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4" />
                  <span>تخصيص أزرار يد البلايستيشن (14 زر)</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  تبديل القفز، الانزلاق، التصويب، الإطلاق، الاختباء والكشاف
                </div>
              </div>
              <button
                onClick={() => setShowPsMapper(true)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs cursor-pointer shrink-0"
              >
                تخصيص اليد
              </button>
            </div>
          </div>

          {/* 3D Camera & Performance */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-amber-300">إعدادات العرض والأداء (حرب شعشبون)</div>
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>مجال الرؤية (FOV)</span>
                <span className="tabular-nums">{s.fov ?? 74}°</span>
              </div>
              <input
                type="range"
                min={60}
                max={105}
                step={2}
                value={s.fov ?? 74}
                onChange={(e) => patch({ fov: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>دقة العرض (Render Scale)</span>
                <span className="tabular-nums">{Math.round((s.renderScale ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.5}
                step={0.1}
                value={s.renderScale ?? 1}
                onChange={(e) => patch({ renderScale: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-300 mb-1.5">معدل الإطارات الأقصى (FPS)</div>
              <div className="grid grid-cols-3 gap-2">
                {([30, 60, 120] as const).map((fps) => (
                  <button
                    key={fps}
                    onClick={() => patch({ fpsCap: fps })}
                    className={`py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                      (s.fpsCap ?? 60) === fps
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Touch Layout Customization */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-sky-300">تخصيص أزرار اللمس</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>حجم الأزرار</span>
                  <span className="tabular-nums">{Math.round((s.touchLayout?.scale ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.3}
                  step={0.05}
                  value={s.touchLayout?.scale ?? 1}
                  onChange={(e) =>
                    patch({
                      touchLayout: {
                        scale: Number(e.target.value),
                        opacity: s.touchLayout?.opacity ?? 0.85,
                        joystickSide: s.touchLayout?.joystickSide ?? 'left',
                        bottomOffset: s.touchLayout?.bottomOffset ?? 16,
                      },
                    })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>شفافية الأزرار</span>
                  <span className="tabular-nums">{Math.round((s.touchLayout?.opacity ?? 0.85) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.0}
                  step={0.05}
                  value={s.touchLayout?.opacity ?? 0.85}
                  onChange={(e) =>
                    patch({
                      touchLayout: {
                        scale: s.touchLayout?.scale ?? 1,
                        opacity: Number(e.target.value),
                        joystickSide: s.touchLayout?.joystickSide ?? 'left',
                        bottomOffset: s.touchLayout?.bottomOffset ?? 16,
                      },
                    })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>الارتفاع عن الحافة</span>
                  <span className="tabular-nums">{s.touchLayout?.bottomOffset ?? 16}px</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={48}
                  step={4}
                  value={s.touchLayout?.bottomOffset ?? 16}
                  onChange={(e) =>
                    patch({
                      touchLayout: {
                        scale: s.touchLayout?.scale ?? 1,
                        opacity: s.touchLayout?.opacity ?? 0.85,
                        joystickSide: s.touchLayout?.joystickSide ?? 'left',
                        bottomOffset: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="text-xs text-slate-300 mb-1.5">جهة عصا الحركة</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      onClick={() =>
                        patch({
                          touchLayout: {
                            scale: s.touchLayout?.scale ?? 1,
                            opacity: s.touchLayout?.opacity ?? 0.85,
                            joystickSide: side,
                            bottomOffset: s.touchLayout?.bottomOffset ?? 16,
                          },
                        })
                      }
                      className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        (s.touchLayout?.joystickSide ?? 'left') === side
                          ? 'bg-sky-500 text-white border-sky-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {side === 'left' ? 'يسار' : 'يمين'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Save & Cloud Status */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-sky-400" />
                <span className="text-sm font-bold text-white">الحفظ المحلي والمزامنة السحابية</span>
              </div>
              <span
                className={`px-3 py-1 rounded-xl text-xs font-black ${
                  save.googleProfile.connected
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {save.googleProfile.connected
                  ? `متصل (${save.googleProfile.playerName})`
                  : 'وضع أوفلاين'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              يتم حفظ تقدمك دائماً على جهازك تلقائياً دون تسجيل. وعند تسجيل الدخول من قائمة «قتال الزعماء أونلاين»، تتم مزامنة عملاتك ومراحلك وأبطالك سحابياً تلقائياً.
            </p>
          </div>

          {/* Reset Save */}
          <div className="flex justify-end">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                إعادة ضبط التقدم المحلي
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-300">هل أنت متأكد؟</span>
                <button
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  نعم، تصفير
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showPsMapper && (
        <PsControllerMapperModal
          bindings={s.psBindings}
          onSave={(psBindings) => patch({ psBindings })}
          onClose={() => setShowPsMapper(false)}
        />
      )}
    </div>
  );
};
