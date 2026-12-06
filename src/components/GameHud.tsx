import React from 'react';
import { Coins, Heart, Pause, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { CharacterDef, HudSnapshot } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface GameHudProps {
  hud: HudSnapshot;
  character: CharacterDef;
  musicEnabled: boolean;
  psConnected?: boolean;
  isOnlineMode?: boolean;
  onPause: () => void;
  onToggleMusic: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  character,
  musicEnabled,
  isOnlineMode = false,
  onPause,
  onToggleMusic,
}) => {
  return (
    <div className="absolute inset-x-0 top-0 pointer-events-none p-2 sm:p-3 flex items-start justify-between gap-2 z-20">
      {/* Start Cluster: Compact Avatar + Hearts + Coins */}
      <div className="flex items-center gap-1.5">
        <div className="bg-slate-950/85 border border-slate-700 rounded-2xl px-2 py-1 flex items-center gap-1.5">
          <CharacterAvatar
            character={character}
            size={24}
            className="rounded-full border border-amber-400/80 shrink-0"
          />
          <div className="flex items-center gap-0.5">
            {Array.from({ length: hud.maxHearts }).map((_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${
                  i < hud.hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-600'
                }`}
              />
            ))}
          </div>
        </div>

        {!isOnlineMode && (
          <div className="bg-slate-950/85 border border-amber-400/50 rounded-2xl px-2.5 py-1 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-black text-amber-300 text-xs sm:text-sm tabular-nums">
              {hud.coinsCollected}
            </span>
          </div>
        )}

        {!isOnlineMode && hud.totalSecrets > 0 && (
          <div className="bg-slate-950/85 border border-emerald-400/50 rounded-2xl px-2 py-1 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-bold text-emerald-300 text-xs tabular-nums">
              {hud.secretsFound}/{hud.totalSecrets}
            </span>
          </div>
        )}
      </div>

      {/* End Cluster: Audio & Pause only — center sightline stays unobstructed */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          onClick={onToggleMusic}
          className="w-9 h-9 rounded-2xl bg-slate-950/85 border border-slate-700 hover:border-amber-400 flex items-center justify-center cursor-pointer active:scale-95"
          aria-label="تبديل الموسيقى"
        >
          {musicEnabled ? (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-rose-400" />
          )}
        </button>

        <button
          onClick={onPause}
          className="w-9 h-9 rounded-2xl bg-slate-950/85 border border-slate-700 hover:border-amber-400 flex items-center justify-center text-white cursor-pointer active:scale-95"
          aria-label={isOnlineMode ? 'خروج من الغرفة' : 'إيقاف مؤقت'}
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
