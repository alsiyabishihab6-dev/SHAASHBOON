import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal,
  ImagePlus,
  Palette,
  Sparkles,
  UserPlus,
  Volume2,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { CHARACTERS } from '../game/characters/characterRegistry';
import {
  drawMinecraftFullHeroPreview2D,
  drawMinecraftHeadPortrait2D,
} from '../game/characters/minecraftSkinUtils';
import { CharacterAbilityType, CharacterDef, VoiceProfile } from '../game/types';

interface CharacterCreatorModalProps {
  editingCharacter?: CharacterDef | null;
  onSaveCharacter: (char: CharacterDef) => void;
  onClose: () => void;
}

const ABILITY_OPTIONS: Array<{
  ability: CharacterAbilityType;
  nameAr: string;
  descAr: string;
}> = Array.from(
  CHARACTERS.filter((c) => !c.isCustom)
    .reduce((map, c) => {
      if (!map.has(c.ability)) {
        map.set(c.ability, {
          ability: c.ability,
          nameAr: c.abilityNameAr,
          descAr: c.abilityDescAr,
        });
      }
      return map;
    }, new Map<CharacterAbilityType, { ability: CharacterAbilityType; nameAr: string; descAr: string }>())
    .values()
);

const QUICK_MC_SKIN_PRESETS = CHARACTERS.filter((c) => c.isMinecraftSkin).slice(0, 6);

const OUTFIT_OPTIONS: Array<{ id: CharacterDef['outfitStyle']; label: string }> = [
  { id: 'adventurer', label: 'مغامر تكتيكي' },
  { id: 'martial', label: 'مقاتل نينجا' },
  { id: 'casual', label: 'كاجوال شبابي' },
  { id: 'traditional', label: 'ثوب عربي' },
  { id: 'hijab', label: 'زي محتشم' },
  { id: 'onesie', label: 'بدلة مرحة' },
  { id: 'cat', label: 'أذنا وذيل قط' },
];

const VOICE_OPTIONS: Array<{ id: VoiceProfile; label: string }> = [
  { id: 'male', label: 'صوت شاب' },
  { id: 'female', label: 'صوت فتاة' },
  { id: 'fighter', label: 'صوت مقاتل' },
  { id: 'kid', label: 'صوت طفل' },
  { id: 'elder', label: 'صوت حكيم' },
  { id: 'cat', label: 'صوت قط' },
  { id: 'frog', label: 'صوت ضفدع' },
  { id: 'fish', label: 'صوت مرح' },
];

const SKIN_PRESETS = [
  { label: 'أسود', hex: '#141414' },
  { label: 'داكن', hex: '#4a2c1d' },
  { label: 'أسمر', hex: '#9a633d' },
  { label: 'حنطي', hex: '#d2996c' },
  { label: 'فاتح', hex: '#f1c27d' },
];

function hexToNumber(hex: string): number {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return 0x2563eb;
  return parseInt(cleaned, 16);
}

function numberToHex(num: number): string {
  if (typeof num !== 'number' || Number.isNaN(num)) return '#7c3aed';
  return `#${(Math.max(0, num) & 0xffffff).toString(16).padStart(6, '0')}`;
}

function isNativeMinecraftSheetImg(img: HTMLImageElement | null): boolean {
  if (!img || !img.width || !img.height) return false;
  const w = img.width;
  const h = img.height;
  return (w === 64 || w === 128) && (h === w || h === w / 2);
}

function bakePortraitIntoMinecraft64x64(
  img: HTMLImageElement | null,
  zoom: number,
  offsetX: number,
  offsetY: number,
  flipped: boolean,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  skinHex: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.clearRect(0, 0, 64, 64);

  const fillBoxUV = (
    ox: number,
    oy: number,
    w: number,
    h: number,
    d: number,
    color: string
  ) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + d, oy, w, d); // Top
    ctx.fillRect(ox + d + w, oy, w, d); // Bottom
    ctx.fillRect(ox, oy + d, d, h); // Right
    ctx.fillRect(ox + d, oy + d, w, h); // Front
    ctx.fillRect(ox + d + w, oy + d, d, h); // Left
    ctx.fillRect(ox + d + w + d, oy + d, w, h); // Back
  };

  // Head base skin + hair crown
  fillBoxUV(0, 0, 8, 8, 8, skinHex);
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(8, 0, 8, 8); // Top hair
  ctx.fillRect(0, 8, 8, 3); // Right hair band
  ctx.fillRect(16, 8, 8, 3); // Left hair band
  ctx.fillRect(24, 8, 8, 6); // Back hair
  ctx.fillRect(8, 8, 8, 2); // Front bangs

  // Stamp cropped portrait onto Front Head UV (8,8,8,8)
  if (img && img.width > 0 && img.height > 0) {
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 8;
    faceCanvas.height = 8;
    const fctx = faceCanvas.getContext('2d');
    if (fctx) {
      fctx.fillStyle = skinHex;
      fctx.fillRect(0, 0, 8, 8);
      if (flipped) {
        fctx.translate(8, 0);
        fctx.scale(-1, 1);
      }
      const minSide = Math.min(img.width, img.height);
      const scaleOut = (8 / minSide) * zoom * 1.16;
      const drawW = img.width * scaleOut;
      const drawH = img.height * scaleOut;
      const cx = 4 + offsetX * 8 * 1.16 * (flipped ? -1 : 1) - drawW / 2;
      const cy = 4 + offsetY * 8 * 1.16 - drawH / 2;
      fctx.drawImage(img, cx, cy, drawW, drawH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(faceCanvas, 8, 8);
    }
  }

  // Torso (primaryHex + belt + accent buckle)
  fillBoxUV(16, 16, 8, 12, 4, primaryHex);
  ctx.fillStyle = skinHex;
  ctx.fillRect(23, 20, 2, 1); // Collar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 29, 24, 1); // Belt around torso
  ctx.fillStyle = accentHex;
  ctx.fillRect(23, 29, 2, 1); // Buckle

  // Right Arm (40,16) & Left Arm (32,48): sleeves + skin hands
  fillBoxUV(40, 16, 4, 12, 4, primaryHex);
  ctx.fillStyle = skinHex;
  ctx.fillRect(40, 27, 16, 5);
  ctx.fillRect(48, 16, 4, 4);

  fillBoxUV(32, 48, 4, 12, 4, primaryHex);
  ctx.fillStyle = skinHex;
  ctx.fillRect(32, 59, 16, 5);
  ctx.fillRect(40, 48, 4, 4);

  // Right Leg (0,16) & Left Leg (16,48): pants + accent shoes
  fillBoxUV(0, 16, 4, 12, 4, secondaryHex);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 29, 16, 3);
  ctx.fillRect(8, 16, 4, 4);

  fillBoxUV(16, 48, 4, 12, 4, secondaryHex);
  ctx.fillStyle = accentHex;
  ctx.fillRect(16, 61, 16, 3);
  ctx.fillRect(24, 48, 4, 4);

  return c;
}

export const CharacterCreatorModal: React.FC<CharacterCreatorModalProps> = ({
  editingCharacter = null,
  onSaveCharacter,
  onClose,
}) => {
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [skinMode, setSkinMode] = useState<'portrait' | 'minecraft'>(
    editingCharacter ? (editingCharacter.isMinecraftSkin ? 'minecraft' : 'portrait') : 'minecraft'
  );
  const [isNativeMcSheet, setIsNativeMcSheet] = useState<boolean>(
    editingCharacter ? Boolean(editingCharacter.isMinecraftSkin) : true
  );
  const [nameAr, setNameAr] = useState(editingCharacter?.nameAr ?? 'بطلي السري');
  const [titleAr, setTitleAr] = useState(
    editingCharacter?.titleAr ?? 'محارب شعشبون المخصّص'
  );
  const [sourceUrl, setSourceUrl] = useState<string>(
    editingCharacter?.avatarUrl ??
      '/assets/aistudio/nskbsvsusus_20261206_154505_536_ac0299f2.png'
  );
  const [imageTick, setImageTick] = useState(0);

  // Interactive Head Cropper state (default 1.0 when re-editing an already cropped avatar)
  const [zoom, setZoom] = useState(editingCharacter ? 1.0 : 1.25);
  const [offsetX, setOffsetX] = useState(0); // -0.5 .. 0.5
  const [offsetY, setOffsetY] = useState(editingCharacter ? 0 : -0.08); // -0.5 .. 0.5
  const [flipped, setFlipped] = useState(false);

  // Outfit & Colors
  const [outfitStyle, setOutfitStyle] = useState<CharacterDef['outfitStyle']>(
    editingCharacter?.outfitStyle ?? 'adventurer'
  );
  const [primaryHex, setPrimaryHex] = useState(
    editingCharacter ? numberToHex(editingCharacter.primaryColor) : '#7c3aed'
  );
  const [secondaryHex, setSecondaryHex] = useState(
    editingCharacter ? numberToHex(editingCharacter.secondaryColor) : '#1e293b'
  );
  const [accentHex, setAccentHex] = useState(
    editingCharacter ? numberToHex(editingCharacter.accentColor) : '#facc15'
  );
  const [skinHex, setSkinHex] = useState(
    editingCharacter ? numberToHex(editingCharacter.skinColor) : '#f1c27d'
  );

  // Powers & Stats
  const [ability, setAbility] = useState<CharacterAbilityType>(
    editingCharacter && ABILITY_OPTIONS.some((a) => a.ability === editingCharacter.ability)
      ? editingCharacter.ability
      : ABILITY_OPTIONS[0]?.ability ?? 'royal_crown_nova'
  );
  const [speedMultiplier, setSpeedMultiplier] = useState(
    editingCharacter?.speedMultiplier ?? 1.15
  );
  const [jumpMultiplier, setJumpMultiplier] = useState(
    editingCharacter?.jumpMultiplier ?? 1.12
  );
  const [cooldownSec, setCooldownSec] = useState(editingCharacter?.cooldownSec ?? 2.2);
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile>(
    editingCharacter?.voiceProfile ?? 'fighter'
  );

  // Load selected/uploaded image into memory
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      setIsNativeMcSheet(isNativeMinecraftSheetImg(img));
      setImageTick((t) => t + 1);
    };
    img.src = sourceUrl;
  }, [sourceUrl]);

  // Redraw Head Crop Preview + Full Stick/Roblox/Minecraft Character Preview whenever controls change
  useEffect(() => {
    const cropCanvas = cropCanvasRef.current;
    const fullCanvas = fullPreviewRef.current;
    const img = loadedImageRef.current;
    const nativeMc = isNativeMinecraftSheetImg(img);

    if (skinMode === 'minecraft') {
      const skinSource: HTMLImageElement | HTMLCanvasElement | null = nativeMc
        ? img
        : bakePortraitIntoMinecraft64x64(
            img,
            zoom,
            offsetX,
            offsetY,
            flipped,
            primaryHex,
            secondaryHex,
            accentHex,
            skinHex
          );

      if (cropCanvas) {
        const ctx = cropCanvas.getContext('2d');
        if (ctx) {
          const S = 180;
          cropCanvas.width = S;
          cropCanvas.height = S;
          ctx.clearRect(0, 0, S, S);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, S, S);
          ctx.imageSmoothingEnabled = false;
          if (skinSource) {
            drawMinecraftHeadPortrait2D(
              ctx,
              skinSource,
              18,
              18,
              S - 36,
              S - 36,
              nativeMc ? flipped : false,
              '#1e293b'
            );
          }
          ctx.strokeStyle = accentHex;
          ctx.lineWidth = 3;
          ctx.strokeRect(18, 18, S - 36, S - 36);
        }
      }

      if (fullCanvas) {
        const fctx = fullCanvas.getContext('2d');
        if (fctx) {
          const W = 150;
          const H = 190;
          fullCanvas.width = W;
          fullCanvas.height = H;
          fctx.clearRect(0, 0, W, H);
          const grad = fctx.createRadialGradient(W / 2, 95, 12, W / 2, 95, 76);
          grad.addColorStop(0, `${accentHex}55`);
          grad.addColorStop(1, 'transparent');
          fctx.fillStyle = grad;
          fctx.fillRect(0, 0, W, H);
          if (skinSource) {
            if (nativeMc && flipped) {
              fctx.save();
              fctx.translate(W, 0);
              fctx.scale(-1, 1);
              drawMinecraftFullHeroPreview2D(fctx, skinSource, W, H);
              fctx.restore();
            } else {
              drawMinecraftFullHeroPreview2D(fctx, skinSource, W, H);
            }
          }
        }
      }
      return;
    }

    if (cropCanvas) {
      const ctx = cropCanvas.getContext('2d');
      if (ctx) {
        const S = 180;
        cropCanvas.width = S;
        cropCanvas.height = S;
        ctx.clearRect(0, 0, S, S);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, S, S);

        if (img && img.width > 0 && img.height > 0) {
          ctx.save();
          if (flipped) {
            ctx.translate(S, 0);
            ctx.scale(-1, 1);
          }
          const minSide = Math.min(img.width, img.height);
          const drawBase = S / minSide;
          const drawW = img.width * drawBase * zoom;
          const drawH = img.height * drawBase * zoom;
          const cx = S / 2 + offsetX * S * (flipped ? -1 : 1) - drawW / 2;
          const cy = S / 2 + offsetY * S - drawH / 2;
          ctx.drawImage(img, cx, cy, drawW, drawH);
          ctx.restore();
        }

        // Darken outside circular head mask to visualize exact cut
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
        ctx.beginPath();
        ctx.rect(0, 0, S, S);
        ctx.arc(S / 2, S / 2, S * 0.43, 0, Math.PI * 2, true);
        ctx.fill();

        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(S / 2, S / 2, S * 0.43, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Full Hero Preview (Head + Colored Clothes)
    if (fullCanvas && cropCanvas) {
      const fctx = fullCanvas.getContext('2d');
      if (fctx) {
        const W = 150;
        const H = 190;
        fullCanvas.width = W;
        fullCanvas.height = H;
        fctx.clearRect(0, 0, W, H);

        // Energy aura behind hero
        const grad = fctx.createRadialGradient(W / 2, 100, 12, W / 2, 100, 72);
        grad.addColorStop(0, `${accentHex}55`);
        grad.addColorStop(1, 'transparent');
        fctx.fillStyle = grad;
        fctx.fillRect(0, 0, W, H);

        // Legs
        fctx.lineWidth = 3;
        fctx.strokeStyle = '#0f172a';
        fctx.fillStyle = secondaryHex;
        fctx.beginPath();
        fctx.roundRect(W / 2 - 20, 124, 15, 42, 5);
        fctx.roundRect(W / 2 + 5, 124, 15, 42, 5);
        fctx.fill();
        fctx.stroke();

        // Shoes
        fctx.fillStyle = accentHex;
        fctx.beginPath();
        fctx.roundRect(W / 2 - 23, 160, 20, 11, 4);
        fctx.roundRect(W / 2 + 3, 160, 20, 11, 4);
        fctx.fill();
        fctx.stroke();

        // Arms
        fctx.fillStyle = primaryHex;
        fctx.beginPath();
        fctx.roundRect(W / 2 - 36, 84, 14, 38, 6);
        fctx.roundRect(W / 2 + 22, 84, 14, 38, 6);
        fctx.fill();
        fctx.stroke();

        // Hands
        fctx.fillStyle = skinHex;
        fctx.beginPath();
        fctx.arc(W / 2 - 29, 124, 7, 0, Math.PI * 2);
        fctx.arc(W / 2 + 29, 124, 7, 0, Math.PI * 2);
        fctx.fill();
        fctx.stroke();

        // Torso
        fctx.fillStyle = primaryHex;
        fctx.beginPath();
        fctx.roundRect(W / 2 - 22, 82, 44, 46, 8);
        fctx.fill();
        fctx.stroke();

        // Belt
        fctx.fillStyle = '#0f172a';
        fctx.fillRect(W / 2 - 21, 114, 42, 8);
        fctx.fillStyle = accentHex;
        fctx.fillRect(W / 2 - 6, 113, 12, 10);

        // Cropped Head pasted on top!
        if (img && img.width > 0) {
          fctx.save();
          fctx.beginPath();
          fctx.arc(W / 2, 52, 32, 0, Math.PI * 2);
          fctx.closePath();
          fctx.clip();

          const S = 180;
          if (flipped) {
            fctx.translate(W, 0);
            fctx.scale(-1, 1);
          }
          const minSide = Math.min(img.width, img.height);
          const headScale = 64 / (S * 0.86);
          const drawW = img.width * (S / minSide) * zoom * headScale;
          const drawH = img.height * (S / minSide) * zoom * headScale;
          const hx = W / 2 + offsetX * 64 * (flipped ? -1 : 1) - drawW / 2;
          const hy = 52 + offsetY * 64 - drawH / 2;
          fctx.drawImage(img, hx, hy, drawW, drawH);
          fctx.restore();

          fctx.strokeStyle = '#0f172a';
          fctx.lineWidth = 3;
          fctx.beginPath();
          fctx.arc(W / 2, 52, 32, 0, Math.PI * 2);
          fctx.stroke();
        }
      }
    }
  }, [skinMode, zoom, offsetX, offsetY, flipped, primaryHex, secondaryHex, accentHex, skinHex, imageTick]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const resultStr = reader.result;
        const probe = new Image();
        probe.onload = () => {
          const isMc = isNativeMinecraftSheetImg(probe);
          setIsNativeMcSheet(isMc);
          if (isMc) {
            setSkinMode('minecraft');
          }
          setSourceUrl(resultStr);
          setZoom(1.2);
          setOffsetX(0);
          setOffsetY(0);
        };
        probe.src = resultStr;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSwitchMode = (mode: 'portrait' | 'minecraft') => {
    setSkinMode(mode);
    if (
      mode === 'minecraft' &&
      !isNativeMinecraftSheetImg(loadedImageRef.current) &&
      QUICK_MC_SKIN_PRESETS[0] &&
      !editingCharacter
    ) {
      // Keep user's custom uploaded photo if they uploaded one, otherwise offer a ready MC skin template
      if (sourceUrl.startsWith('/assets/')) {
        setSourceUrl(QUICK_MC_SKIN_PRESETS[0].avatarUrl);
      }
    }
  };

  const handleSave = () => {
    const img = loadedImageRef.current;
    const chosenAbility =
      ABILITY_OPTIONS.find((a) => a.ability === ability) ?? ABILITY_OPTIONS[0];

    let exportedDataUrl = sourceUrl;
    const isSavingMcSkin = skinMode === 'minecraft';

    if (isSavingMcSkin) {
      if (isNativeMinecraftSheetImg(img) && img) {
        // Export crisp unsmoothed native Minecraft skin PNG DataURL (tiny ~2-5 KB)
        const mcCanvas = document.createElement('canvas');
        mcCanvas.width = img.width;
        mcCanvas.height = img.height;
        const mctx = mcCanvas.getContext('2d');
        if (mctx) {
          mctx.imageSmoothingEnabled = false;
          mctx.drawImage(img, 0, 0);
          exportedDataUrl = mcCanvas.toDataURL('image/png');
        }
      } else {
        // Convert regular portrait + outfit colors into a genuine 64x64 Minecraft skin sheet!
        const baked = bakePortraitIntoMinecraft64x64(
          img,
          zoom,
          offsetX,
          offsetY,
          flipped,
          primaryHex,
          secondaryHex,
          accentHex,
          skinHex
        );
        exportedDataUrl = baked.toDataURL('image/png');
      }
    } else {
      // Export a crisp 192x192 pre-cropped face portrait DataURL so it works cleanly in 2D, 3D Roblox heads, and localStorage
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = 192;
      exportCanvas.height = 192;
      const ctx = exportCanvas.getContext('2d');
      if (ctx && img && img.width > 0) {
        ctx.fillStyle = skinHex;
        ctx.fillRect(0, 0, 192, 192);
        ctx.save();
        if (flipped) {
          ctx.translate(192, 0);
          ctx.scale(-1, 1);
        }
        const minSide = Math.min(img.width, img.height);
        const scaleOut = (192 / minSide) * zoom * 1.16;
        const drawW = img.width * scaleOut;
        const drawH = img.height * scaleOut;
        const cx = 96 + offsetX * 192 * 1.16 * (flipped ? -1 : 1) - drawW / 2;
        const cy = 96 + offsetY * 192 * 1.16 - drawH / 2;
        ctx.drawImage(img, cx, cy, drawW, drawH);
        ctx.restore();
      }
      exportedDataUrl = exportCanvas.toDataURL('image/png', 0.9);
    }

    const customDef: CharacterDef = {
      id: editingCharacter?.id ?? `custom_${Date.now().toString(36)}`,
      nameAr: nameAr.trim() || 'بطل مخصص',
      nameEn: editingCharacter?.nameEn ?? 'Custom Hero',
      titleAr: titleAr.trim() || 'بطل من صنع اللاعب',
      ability: chosenAbility.ability,
      abilityNameAr: chosenAbility.nameAr,
      abilityDescAr: chosenAbility.descAr,
      cooldownSec,
      durationSec: 2.0,
      price: 0,
      unlockLevel: 1,
      primaryColor: hexToNumber(primaryHex),
      secondaryColor: hexToNumber(secondaryHex),
      accentColor: hexToNumber(accentHex),
      skinColor: hexToNumber(skinHex),
      speedMultiplier,
      jumpMultiplier,
      avatarUrl: exportedDataUrl,
      faceNaturalDir: isSavingMcSkin && isNativeMcSheet && flipped ? -1 : 1,
      headCrop: isSavingMcSkin
        ? { sx: 0.125, sy: 0.125, sw: 0.125, sh: 0.125 }
        : { sx: 0.04, sy: 0.04, sw: 0.92, sh: 0.92 },
      outfitStyle,
      voiceProfile,
      isCustom: true,
      isMinecraftSkin: isSavingMcSkin,
    };

    onSaveCharacter(customDef);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/95 z-[60] flex items-center justify-center p-2 sm:p-5">
      <div className="bg-slate-900 border-2 border-purple-500/70 rounded-3xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden shadow-[0_0_50px_rgba(168,85,247,0.35)]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-gradient-to-l from-purple-950/60 to-slate-950">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-6 h-6 text-purple-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-purple-200">
                {editingCharacter
                  ? `تعديل الشخصية: ${editingCharacter.nameAr}`
                  : 'إنشاء شخصية خاصة — اصنع بطلك الأسطوري'}
              </h2>
              <p className="text-[11px] text-slate-400">
                ارفع صورتك وقص الرأس، اختر ألوان البشرة والملابس، وحدد الطاقات والسرعة والقفز والصوت
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 game-scroll">
          {/* Left Column: Photo Upload, Head Cropper & Live Body Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
              {/* Creation Mode Toggle: Normal Portrait vs Minecraft Skin */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('minecraft')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-black border cursor-pointer transition ${
                    skinMode === 'minecraft'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-sm'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  سكن ماين كرافت (64×64)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('portrait')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-black border cursor-pointer transition ${
                    skinMode === 'portrait'
                      ? 'bg-purple-500/25 border-purple-400 text-purple-200 shadow-sm'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  صورة عادية / قص الرأس
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-amber-300">
                  {skinMode === 'minecraft'
                    ? '1. استيراد أو تحويل سكن ماين كرافت'
                    : '1. صورة وقص الرأس'}
                </span>
                <label className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0">
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {skinMode === 'minecraft' ? 'تنزيل سكن / صورة' : 'اختر صورة من جهازك'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {skinMode === 'minecraft' && (
                <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 px-3 py-2 text-[11px] text-emerald-200">
                  {isNativeMcSheet
                    ? 'تم التعرف على ملف سكن ماين كرافت (PNG)! يتم تجميع الرأس والقبعة والجسم والأطراف تلقائياً للعب الثنائي وثلاثي الأبعاد.'
                    : 'ارفع سكن ماين كرافت جاهز (64×64 أو 64×32)، أو ارفع أي صورة عادية وسنحولها تلقائياً إلى سكن ماين كرافت بألوان ملابسك!'}
                </div>
              )}

              <div className="flex items-center justify-center gap-3">
                <div className="text-center">
                  <canvas
                    ref={cropCanvasRef}
                    style={{
                      imageRendering: skinMode === 'minecraft' ? 'pixelated' : 'auto',
                    }}
                    className="w-[156px] h-[156px] rounded-2xl border-2 border-purple-500/60 shadow-inner mx-auto"
                  />
                  <span className="text-[10px] text-slate-400 block mt-1">
                    {skinMode === 'minecraft' ? 'رأس سكن ماين كرافت' : 'مؤطر قص الرأس'}
                  </span>
                </div>
                <div className="text-center">
                  <canvas
                    ref={fullPreviewRef}
                    style={{
                      imageRendering: skinMode === 'minecraft' ? 'pixelated' : 'auto',
                    }}
                    className="w-[130px] h-[165px] rounded-2xl border border-slate-800 bg-slate-900/70 mx-auto"
                  />
                  <span className="text-[10px] text-emerald-300 block mt-1">
                    {skinMode === 'minecraft' ? 'السكن مجمّع بالكامل' : 'معاينة البطل'}
                  </span>
                </div>
              </div>

              {/* Quick Minecraft Skin Templates */}
              {skinMode === 'minecraft' && QUICK_MC_SKIN_PRESETS.length > 0 && (
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block mb-1">
                    قوالب سكن ماين كرافت سريعة للتجربة أو التعديل:
                  </span>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {QUICK_MC_SKIN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSourceUrl(preset.avatarUrl)}
                        title={preset.nameAr}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-bold shrink-0 cursor-pointer ${
                          sourceUrl === preset.avatarUrl
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {preset.nameAr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Crop Controls (shown for portrait mode or photo-to-MC conversion, optional flip for native MC) */}
              {!(skinMode === 'minecraft' && isNativeMcSheet) ? (
                <div className="space-y-2 pt-1 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-300 mb-0.5">
                      <span className="flex items-center gap-1">
                        <ZoomIn className="w-3.5 h-3.5 text-purple-400" />
                        التقريب (Zoom)
                      </span>
                      <span className="tabular-nums">{zoom.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={3.2}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="w-full accent-purple-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-slate-400 block">تحريك أفقي (X)</span>
                      <input
                        type="range"
                        min={-0.6}
                        max={0.6}
                        step={0.02}
                        value={offsetX}
                        onChange={(e) => setOffsetX(Number(e.target.value))}
                        className="w-full accent-purple-500"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">تحريك عمودي (Y)</span>
                      <input
                        type="range"
                        min={-0.6}
                        max={0.6}
                        step={0.02}
                        value={offsetY}
                        onChange={(e) => setOffsetY(Number(e.target.value))}
                        className="w-full accent-purple-500"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className={`w-full py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                      flipped
                        ? 'bg-purple-600/30 border-purple-400 text-purple-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    <FlipHorizontal className="w-4 h-4" />
                    <span>عكس اتجاه الوجه</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className={`w-full py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                    flipped
                      ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <FlipHorizontal className="w-4 h-4" />
                  <span>عكس اتجاه السكن</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Name, Outfit Colors, Superpowers, Speed/Jump/Voice */}
          <div className="lg:col-span-7 space-y-4">
            {/* Name & Title */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">اسم الشخصية</label>
                <input
                  type="text"
                  maxLength={22}
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 focus:border-purple-400 rounded-xl px-3 py-2 text-sm text-white font-bold outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">اللقب</label>
                <input
                  type="text"
                  maxLength={30}
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 focus:border-purple-400 rounded-xl px-3 py-2 text-sm text-white outline-none"
                />
              </div>
            </div>

            {/* Outfit Style & Colors */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Palette className="w-4 h-4" />
                <span>2. تصميم الملابس والألوان</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {OUTFIT_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setOutfitStyle(o.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      outfitStyle === o.id
                        ? 'bg-purple-500 text-white border-purple-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <label className="bg-slate-900 border border-slate-800 rounded-xl p-2 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>القميص</span>
                  <input
                    type="color"
                    value={primaryHex}
                    onChange={(e) => setPrimaryHex(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
                <label className="bg-slate-900 border border-slate-800 rounded-xl p-2 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>البنطال</span>
                  <input
                    type="color"
                    value={secondaryHex}
                    onChange={(e) => setSecondaryHex(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
                <label className="bg-slate-900 border border-slate-800 rounded-xl p-2 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>الطاقة</span>
                  <input
                    type="color"
                    value={accentHex}
                    onChange={(e) => setAccentHex(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
                <label className="bg-slate-900 border border-slate-800 rounded-xl p-2 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>البشرة</span>
                  <input
                    type="color"
                    value={skinHex}
                    onChange={(e) => setSkinHex(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-slate-400 font-bold">درجات بشرة سريعة:</span>
                {SKIN_PRESETS.map((sp) => (
                  <button
                    key={sp.hex}
                    type="button"
                    onClick={() => setSkinHex(sp.hex)}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      skinHex.toLowerCase() === sp.hex.toLowerCase()
                        ? 'border-amber-400 bg-slate-800 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/50"
                      style={{ backgroundColor: sp.hex }}
                    />
                    <span>{sp.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Power Selection (All 28 New Powers!) */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Zap className="w-4 h-4" />
                <span>3. اختر الطاقة الخارقة والمهارة</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto game-scroll pr-1">
                {ABILITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.ability}
                    type="button"
                    onClick={() => setAbility(opt.ability)}
                    className={`p-2 rounded-xl text-right border text-[11px] font-bold transition cursor-pointer ${
                      ability === opt.ability
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {opt.nameAr}
                  </button>
                ))}
              </div>
            </div>

            {/* Speed, Jump, Cooldown, Voice */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>السرعة</span>
                    <span className="tabular-nums text-emerald-300 font-bold">
                      {Math.round(speedMultiplier * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.4}
                    step={0.03}
                    value={speedMultiplier}
                    onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>القفز</span>
                    <span className="tabular-nums text-sky-300 font-bold">
                      {Math.round(jumpMultiplier * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.9}
                    max={1.35}
                    step={0.03}
                    value={jumpMultiplier}
                    onChange={(e) => setJumpMultiplier(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>شحن الطاقة</span>
                    <span className="tabular-nums text-amber-300 font-bold">
                      {cooldownSec.toFixed(1)}ث
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={4.0}
                    step={0.1}
                    value={cooldownSec}
                    onChange={(e) => setCooldownSec(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-slate-300 mb-1.5 font-bold">
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>نبرة صوت الشخصية</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VOICE_OPTIONS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVoiceProfile(v.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        voiceProfile === v.id
                          ? 'bg-sky-500 text-white border-sky-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Save Button */}
            <button
              type="button"
              onClick={handleSave}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-500 via-fuchsia-500 to-amber-400 hover:brightness-110 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-xl active:scale-[0.99] cursor-pointer"
            >
              <Sparkles className="w-5 h-5" />
              <span>
                {editingCharacter ? 'حفظ التعديلات على الشخصية' : 'حفظ الشخصية وإضافتها للأبطال'}
              </span>
              <Check className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
