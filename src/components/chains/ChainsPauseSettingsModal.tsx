import React, { useState } from 'react';
import {
  Camera,
  Gamepad2,
  Home,
  Play,
  RotateCcw,
  Sliders,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { CHARACTERS } from '../../game/characters/characterRegistry';
import { gamepadManager } from '../../game/input/gamepadManager';
import { GameSettings, GraphicsQuality } from '../../game/types';
import { CharacterAvatar } from '../CharacterAvatar';
import { PsControllerMapperModal } from '../PsControllerMapperModal';

interface ChainsPauseSettingsModalProps {
  settings: GameSettings;
  selectedCharacterId: string;
  unlockedCharacters: string[];
  checkpointIndex: number;
  totalCheckpoints: number;
  isMenuMode?: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onSelectCharacter: (charId: string) => void;
  onRespawnCheckpoint: () => void;
  onResume: () => void;
  onExitToChainsMenu?: () => void;
  onExitToMenu: () => void;
}

export const ChainsPauseSettingsModal: React.FC<ChainsPauseSettingsModalProps> = ({
  settings,
  selectedCharacterId,
  unlockedCharacters,
  checkpointIndex,
  totalCheckpoints,
  isMenuMode = false,
  onUpdateSettings,
  onSelectCharacter,
  onRespawnCheckpoint,
  onResume,
  onExitToChainsMenu,
  onExitToMenu,
}) => {
  const [showPsMapper, setShowPsMapper] = useState(false);
  const [tab, setTab] = useState<'graphics' | 'controls' | 'character'>('graphics');
  const padStatus = gamepadManager.getStatus();

  const patch = (partial: Partial<GameSettings>) => {
    onUpdateSettings({
      ...settings,
      ...partial,
    });
  };

  const applyPreset = (q: GraphicsQuality) => {
    if (q === 'low') {
      patch({
        graphicsQuality: 'low',
        shadowQuality: 'off',
        textureQuality: 'low',
        antiAliasing: false,
        renderScale: 0.75,
      });
    } else if (q === 'medium') {
      patch({
        graphicsQuality: 'medium',
        shadowQuality: 'low',
        textureQuality: 'medium',
        antiAliasing: true,
        renderScale: 0.9,
      });
    } else if (q === 'high') {
      patch({
        graphicsQuality: 'high',
        shadowQuality: 'medium',
        textureQuality: 'high',
        antiAliasing: true,
        renderScale: 1.0,
      });
    } else {
      patch({
        graphicsQuality: 'ultra',
        shadowQuality: 'high',
        textureQuality: 'high',
        antiAliasing: true,
        renderScale: 1.25,
      });
    }
  };

  const touchLayout = settings.touchLayout ?? {
    scale: 1.0,
    opacity: 0.85,
    joystickSide: 'left',
    bottomOffset: 16,
  };

  const availableHeroes = CHARACTERS.filter(
    (c) => c.isMinecraftSkin && (unlockedCharacters.includes(c.id) || c.price <= 250)
  ).slice(0, 24);

  return (
    <div dir="rtl" className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-xl font-black text-white">
              {isMenuMode ? 'إعدادات سلاسل شعشبون' : 'إيقاف وإعدادات سلاسل شعشبون'}
            </h2>
            <p className="text-xs text-amber-300 font-bold">
              نقطة الحفظ الجماعية الحالية: {checkpointIndex}/{totalCheckpoints} · SHIHAB AL SIYABI
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Primary Actions */}
        {!isMenuMode && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm py-3 rounded-2xl cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>استمرار اللعب</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRespawnCheckpoint();
                onResume();
              }}
              className="flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm py-3 rounded-2xl cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>العودة لنقطة الحفظ</span>
            </button>
            <button
              type="button"
              onClick={onExitToChainsMenu || onExitToMenu}
              className="flex items-center justify-center gap-2 bg-rose-700 hover:bg-rose-600 text-white font-black text-sm py-3 rounded-2xl cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>{onExitToChainsMenu ? 'القائمة الرئيسية' : 'العودة لشعشبون'}</span>
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('graphics')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black cursor-pointer ${
              tab === 'graphics' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>الرسومات والأداء والصوت</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('controls')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black cursor-pointer ${
              tab === 'controls' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span>الكاميرا واللمس ويد التحكم</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('character')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black cursor-pointer ${
              tab === 'character' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>شخصية Minecraft</span>
          </button>
        </div>

        {tab === 'graphics' && (
          <div className="space-y-4">
            {/* Quality Presets */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-black text-amber-300">مستوى جودة الرسومات</div>
              <div className="grid grid-cols-4 gap-2">
                {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => applyPreset(q)}
                    className={`py-2 rounded-xl text-xs font-black border cursor-pointer ${
                      settings.graphicsQuality === q
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {q === 'low' ? 'Low' : q === 'medium' ? 'Medium' : q === 'high' ? 'High' : 'Ultra'}
                  </button>
                ))}
              </div>

              {/* Independent Shadow Quality */}
              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">جودة الظلال (Shadows)</div>
                <div className="grid grid-cols-4 gap-2">
                  {(['off', 'low', 'medium', 'high'] as const).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => patch({ shadowQuality: sh })}
                      className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        (settings.shadowQuality ?? 'medium') === sh
                          ? 'bg-sky-500 text-white border-sky-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {sh === 'off' ? 'إيقاف' : sh === 'low' ? 'منخفضة' : sh === 'medium' ? 'متوسطة' : 'عالية'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Independent Texture Quality */}
              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">جودة الخامات (Textures)</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as const).map((tx) => (
                    <button
                      key={tx}
                      type="button"
                      onClick={() => patch({ textureQuality: tx })}
                      className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        (settings.textureQuality ?? 'high') === tx
                          ? 'bg-sky-500 text-white border-sky-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {tx === 'low' ? 'منخفضة' : tx === 'medium' ? 'متوسطة' : 'عالية'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Anti-Aliasing & Adaptive Quality */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => patch({ antiAliasing: !(settings.antiAliasing ?? true) })}
                  className={`py-2 px-3 rounded-xl text-xs font-black border flex items-center justify-between cursor-pointer ${
                    (settings.antiAliasing ?? true)
                      ? 'bg-emerald-950 border-emerald-500 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  <span>تنعيم الحواف (Anti-Aliasing)</span>
                  <span>{(settings.antiAliasing ?? true) ? 'مفعّل' : 'متوقف'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => patch({ autoQuality: !(settings.autoQuality ?? false) })}
                  className={`py-2 px-3 rounded-xl text-xs font-black border flex items-center justify-between cursor-pointer ${
                    settings.autoQuality
                      ? 'bg-emerald-950 border-emerald-500 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  <span>ضبط الأداء التلقائي للأجهزة اللوحية</span>
                  <span>{settings.autoQuality ? 'مفعّل' : 'متوقف'}</span>
                </button>
              </div>

              {/* Render Scale & FPS Cap */}
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>دقة العرض (Render Scale)</span>
                  <span className="tabular-nums">{Math.round((settings.renderScale ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.55}
                  max={1.5}
                  step={0.05}
                  value={settings.renderScale ?? 1}
                  onChange={(e) => patch({ renderScale: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">معدل الإطارات (FPS)</div>
                <div className="grid grid-cols-4 gap-2">
                  {([30, 60, 90, 120] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => patch({ fpsCap: fps })}
                      className={`py-1.5 rounded-xl text-xs font-black border cursor-pointer tabular-nums ${
                        (settings.fpsCap ?? 60) === fps
                          ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {fps} FPS
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Audio Settings */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-amber-300" />
                  الموسيقى والمؤثرات الصوتية
                </span>
                <button
                  type="button"
                  onClick={() => patch({ musicEnabled: !settings.musicEnabled })}
                  className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                    settings.musicEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {settings.musicEnabled ? 'الموسيقى مفعّلة' : 'مكتومة'}
                </button>
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>مستوى الموسيقى</span>
                  <span className="tabular-nums">{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => patch({ musicVolume: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>مستوى المؤثرات الصوتية</span>
                  <span className="tabular-nums">{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => patch({ sfxVolume: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'controls' && (
          <div className="space-y-4">
            {/* Movement & Camera Sensitivity */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                <Camera className="w-4 h-4" />
                حساسية الحركة والكاميرا
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>حساسية الكاميرا</span>
                  <span className="tabular-nums">{Math.round(settings.cameraSensitivity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={settings.cameraSensitivity}
                  onChange={(e) => patch({ cameraSensitivity: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>حساسية سرعة الحركة</span>
                  <span className="tabular-nums">{Math.round((settings.moveSensitivity ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.4}
                  step={0.05}
                  value={settings.moveSensitivity ?? 1}
                  onChange={(e) => patch({ moveSensitivity: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>

            {/* Touch Controls Layout */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-black text-amber-300">أزرار اللمس لأجهزة Android اللوحية</div>
              <div className="grid grid-cols-3 gap-2">
                {(['auto', 'always', 'off'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => patch({ showTouchControls: m })}
                    className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      settings.showTouchControls === m
                        ? 'bg-sky-500 text-white border-sky-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {m === 'auto' ? 'تلقائي' : m === 'always' ? 'مفعّلة دائماً' : 'إخفاء'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>حجم الأزرار</span>
                    <span className="tabular-nums">{Math.round(touchLayout.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={touchLayout.scale}
                    onChange={(e) =>
                      patch({ touchLayout: { ...touchLayout, scale: Number(e.target.value) } })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>شفافية الأزرار</span>
                    <span className="tabular-nums">{Math.round(touchLayout.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.05}
                    value={touchLayout.opacity}
                    onChange={(e) =>
                      patch({ touchLayout: { ...touchLayout, opacity: Number(e.target.value) } })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-300">مكان عصا الحركة</span>
                <div className="flex gap-2">
                  {(['left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => patch({ touchLayout: { ...touchLayout, joystickSide: side } })}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                        touchLayout.joystickSide === side
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {side === 'left' ? 'يسار' : 'يمين'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Gamepad Support */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-indigo-300 flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4" />
                  <span>
                    يد التحكم (DualSense · DualShock 4 · Xbox · Bluetooth)
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {padStatus.connected ? `متصلة: ${padStatus.name}` : 'وصّل أي يد تحكم عبر USB أو Bluetooth لتفعيلها فوراً'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPsMapper(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs px-4 py-2 rounded-xl cursor-pointer"
              >
                تخصيص الأزرار
              </button>
            </div>
          </div>
        )}

        {tab === 'character' && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto">
            {availableHeroes.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectCharacter(ch.id)}
                className={`p-2 rounded-2xl border flex flex-col items-center gap-1.5 cursor-pointer ${
                  selectedCharacterId === ch.id
                    ? 'bg-emerald-950 border-emerald-400 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <CharacterAvatar character={ch} size={42} className="rounded-xl" />
                <span className="text-[11px] font-bold truncate w-full text-center">{ch.nameAr}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {showPsMapper && (
        <PsControllerMapperModal
          bindings={settings.psBindings}
          onSave={(psBindings) => patch({ psBindings })}
          onClose={() => setShowPsMapper(false)}
        />
      )}
    </div>
  );
};
