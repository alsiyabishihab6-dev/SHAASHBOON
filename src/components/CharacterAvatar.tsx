import React, { useEffect, useRef } from 'react';
import {
  drawMinecraftFullHeroPreview2D,
  drawMinecraftHeadPortrait2D,
} from '../game/characters/minecraftSkinUtils';
import { CharacterDef } from '../game/types';

interface CharacterAvatarProps {
  character: CharacterDef;
  size?: number;
  variant?: 'head' | 'full';
  className?: string;
}

/**
 * Renders either a crisp face-centered portrait (`variant="head"`)
 * or a full-body 2D Minecraft character preview (`variant="full"`).
 */
export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  character,
  size = 56,
  variant = 'head',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const img = new Image();
    img.src = character.avatarUrl;
    img.onload = () => {
      if (cancelled) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const px = variant === 'full' ? Math.max(96, Math.round(size * dpr)) : Math.round(size * dpr);
      canvas.width = px;
      canvas.height = px;
      ctx.clearRect(0, 0, px, px);

      if (character.isMinecraftSkin) {
        const bgHex = `#${(Math.max(0, character.skinColor) & 0xffffff).toString(16).padStart(6, '0')}`;
        if (variant === 'full') {
          drawMinecraftFullHeroPreview2D(ctx, img, px, px);
        } else {
          drawMinecraftHeadPortrait2D(
            ctx,
            img,
            0,
            0,
            px,
            px,
            character.faceNaturalDir === -1,
            bgHex
          );
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = Math.max(1, Math.round(px * 0.04));
        ctx.strokeRect(0, 0, px, px);
        return;
      }

      ctx.save();
      if (character.faceNaturalDir === -1) {
        ctx.translate(px, 0);
        ctx.scale(-1, 1);
      }
      const sx = img.width * character.headCrop.sx;
      const sy = img.height * character.headCrop.sy;
      const sw = img.width * character.headCrop.sw;
      const sh = img.height * character.headCrop.sh;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, px, px);
      ctx.restore();
    };

    return () => {
      cancelled = true;
    };
  }, [character, size, variant]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={character.nameAr}
      className={`bg-slate-900 shrink-0 ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        imageRendering: character.isMinecraftSkin ? 'pixelated' : 'auto',
      }}
    />
  );
};
