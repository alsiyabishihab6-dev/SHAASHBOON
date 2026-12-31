import React, { useEffect, useRef } from 'react';
import { FPS_WEAPONS, WEAPON_SPRITE_CROPS } from '../game/fps3d/weapons3d';
import { FpsWeaponId } from '../game/types';

interface WeaponThumbnailProps {
  weaponId: FpsWeaponId;
  className?: string;
}

const croppedCache = new Map<FpsWeaponId, string>();

/**
 * Crops the crisp weapon illustration directly from the user's attached arsenal sheets
 * and strips the white paper background into transparency so every gun sits cleanly on dark UI cards.
 */
export const WeaponThumbnail: React.FC<WeaponThumbnailProps> = ({
  weaponId,
  className = 'w-full h-11',
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const crop = WEAPON_SPRITE_CROPS[weaponId];

  useEffect(() => {
    if (!crop) return;
    const cached = croppedCache.get(weaponId);
    if (cached && imgRef.current) {
      imgRef.current.src = cached;
      return;
    }

    let cancelled = false;
    const sheetImg = new Image();
    sheetImg.crossOrigin = 'anonymous';
    sheetImg.onload = () => {
      if (cancelled || sheetImg.width <= 0) return;
      const w = 160;
      const h = 64;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sx = Math.floor(crop.sx * sheetImg.width);
      const sy = Math.floor(crop.sy * sheetImg.height);
      const sw = Math.max(8, Math.floor(crop.sw * sheetImg.width));
      const sh = Math.max(8, Math.floor(crop.sh * sheetImg.height));
      ctx.drawImage(sheetImg, sx, sy, sw, sh, 4, 4, w - 8, h - 8);

      const frame = ctx.getImageData(0, 0, w, h);
      const d = frame.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (r > 232 && g > 232 && b > 232) {
          d[i + 3] = 0;
        }
      }
      ctx.putImageData(frame, 0, 0);

      const url = canvas.toDataURL('image/png');
      croppedCache.set(weaponId, url);
      if (imgRef.current) {
        imgRef.current.src = url;
      }
    };
    sheetImg.src = crop.sheetUrl;

    return () => {
      cancelled = true;
    };
  }, [crop, weaponId]);

  if (!crop) {
    const spec = FPS_WEAPONS[weaponId];
    const hex = `#${(spec?.accentColor ?? 0x38bdf8).toString(16).padStart(6, '0')}`;
    const isMelee = Boolean(spec?.isMelee);
    const isSniper = spec?.category === 'sniper';
    const isExplosive = Boolean(spec?.isExplosive);
    return (
      <div className={`${className} flex items-center justify-center overflow-hidden`}>
        <svg viewBox="0 0 160 64" className="w-full h-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          {isMelee ? (
            <>
              <rect x="112" y="29" width="36" height="8" rx="3" fill="#1e293b" />
              <rect x="106" y="21" width="7" height="24" rx="2" fill="#facc15" />
              <path d="M12 31 Q62 24 106 27 L106 36 Q60 32 22 39 Z" fill={hex} stroke="#ffffff" strokeWidth="1.5" />
            </>
          ) : isExplosive ? (
            <>
              <rect x="28" y="22" width="96" height="16" rx="5" fill="#1e293b" stroke={hex} strokeWidth="2" />
              <polygon points="8,30 30,20 30,40" fill={hex} />
              <rect x="64" y="38" width="14" height="16" rx="3" fill="#334155" />
              <circle cx="52" cy="30" r="5" fill="#fef08a" />
            </>
          ) : (
            <>
              <rect x={isSniper ? '8' : '20'} y="27" width={isSniper ? '46' : '32'} height="6" rx="2" fill="#94a3b8" />
              <rect x="44" y="23" width="74" height="14" rx="3" fill="#0f172a" stroke={hex} strokeWidth="1.8" />
              <rect x="114" y="22" width="32" height="15" rx="3" fill="#1e293b" />
              <rect x="94" y="36" width="12" height="18" rx="3" fill="#334155" />
              <polygon points="66,37 80,37 74,56 60,54" fill="#475569" />
              {spec?.supportsScope && (
                <rect x="64" y="13" width="36" height="8" rx="3" fill="#1e293b" stroke={hex} strokeWidth="1.5" />
              )}
              <rect x="50" y="28" width="60" height="4" rx="2" fill={hex} />
            </>
          )}
        </svg>
      </div>
    );
  }

  return (
    <div className={`${className} flex items-center justify-center overflow-hidden`}>
      <img
        ref={imgRef}
        alt={weaponId}
        className="w-full h-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
      />
    </div>
  );
};
