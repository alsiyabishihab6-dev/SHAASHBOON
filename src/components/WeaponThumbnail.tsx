import React, { useEffect, useRef } from 'react';
import { Sword } from 'lucide-react';
import { WEAPON_SPRITE_CROPS } from '../game/fps3d/weapons3d';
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
    return (
      <div className={`${className} flex items-center justify-center text-fuchsia-300`}>
        <Sword className="w-6 h-6" />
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
