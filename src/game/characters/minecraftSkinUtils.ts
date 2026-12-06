export interface SkinUvRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MinecraftFacePair {
  base: SkinUvRect;
  overlay: SkinUvRect | null;
  mirrorFromBase?: boolean;
}

export type MinecraftBoxFaces = [
  MinecraftFacePair, // +X (Character Left / Viewer Right)
  MinecraftFacePair, // -X (Character Right / Viewer Left)
  MinecraftFacePair, // +Y (Top)
  MinecraftFacePair, // -Y (Bottom)
  MinecraftFacePair, // +Z (Front)
  MinecraftFacePair  // -Z (Back)
];

const uv = (x: number, y: number, w: number, h: number): SkinUvRect => ({ x, y, w, h });

export function isLegacyMinecraftSkinImg(img: HTMLImageElement | HTMLCanvasElement): boolean {
  if (!img.width || !img.height) return false;
  return img.height <= img.width * 0.6;
}

const overlaySafetyCache = new WeakMap<object, Map<string, boolean>>();

/**
 * Guards against JPG/flattened custom skins where unused overlay areas are solid white (#FFFFFF)
 * rather than transparent PNG alpha.
 */
export function isSkinOverlaySafe(
  img: HTMLImageElement | HTMLCanvasElement,
  rect: SkinUvRect
): boolean {
  if (!img.width || !img.height || isLegacyMinecraftSkinImg(img)) return false;

  let map = overlaySafetyCache.get(img);
  if (!map) {
    map = new Map<string, boolean>();
    overlaySafetyCache.set(img, map);
  }
  const key = `${rect.x},${rect.y},${rect.w},${rect.h}`;
  const cached = map.get(key);
  if (cached !== undefined) return cached;

  const s = img.width / 64;
  const rx = Math.floor(rect.x * s);
  const ry = Math.floor(rect.y * s);
  const rw = Math.max(1, Math.round(rect.w * s));
  const rh = Math.max(1, Math.round(rect.h * s));
  if (rx + rw > img.width || ry + rh > img.height) {
    map.set(key, false);
    return false;
  }

  const probe = document.createElement('canvas');
  probe.width = rw;
  probe.height = rh;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  if (!pctx) {
    map.set(key, true);
    return true;
  }
  pctx.imageSmoothingEnabled = false;
  pctx.drawImage(img, rx, ry, rw, rh, 0, 0, rw, rh);
  const data = pctx.getImageData(0, 0, rw, rh).data;

  let nonTransparent = 0;
  let opaqueWhite = 0;
  const total = rw * rh;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a >= 20) {
      nonTransparent++;
      if (r > 246 && g > 246 && b > 246) {
        opaqueWhite++;
      }
    }
  }

  // Safe if overlay has visible pixels AND isn't a solid opaque white box hiding the base layer
  const safe = nonTransparent > 0 && !(nonTransparent === total && opaqueWhite >= total - 1);
  map.set(key, safe);
  return safe;
}

export function hasAnyVisiblePixels(
  img: HTMLImageElement | HTMLCanvasElement,
  rect: SkinUvRect
): boolean {
  return isSkinOverlaySafe(img, rect);
}

export function drawMinecraftUvLayer(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  rect: SkinUvRect,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  flipX = false
): void {
  if (!img.width || !img.height) return;
  const sxUnit = img.width / 64;
  const syUnit = isLegacyMinecraftSkinImg(img) ? img.height / 32 : img.height / 64;

  const sx = rect.x * sxUnit;
  const sy = rect.y * syUnit;
  const sw = rect.w * sxUnit;
  const sh = rect.h * syUnit;
  if (sy + sh > img.height + 0.5 || sx + sw > img.width + 0.5) return;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flipX) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

export function drawMinecraftUvComposite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  face: MinecraftFacePair,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fallbackBg?: string
): void {
  if (fallbackBg) {
    ctx.fillStyle = fallbackBg;
    ctx.fillRect(dx, dy, dw, dh);
  }
  const legacy = isLegacyMinecraftSkinImg(img);
  drawMinecraftUvLayer(ctx, img, face.base, dx, dy, dw, dh, Boolean(legacy && face.mirrorFromBase));
  if (face.overlay && !legacy && isSkinOverlaySafe(img, face.overlay)) {
    drawMinecraftUvLayer(ctx, img, face.overlay, dx, dy, dw, dh, false);
  }
}

/**
 * Renders an authentic pixelated Minecraft face (Base 8x8 + Hat Overlay 8x8) into `size x size`.
 */
export function drawMinecraftHeadPortrait2D(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  flipX = false,
  fallbackBg = '#1e293b'
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = fallbackBg;
  ctx.fillRect(dx, dy, dw, dh);

  if (flipX) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    drawMinecraftUvComposite(
      ctx,
      img,
      { base: uv(8, 8, 8, 8), overlay: uv(40, 8, 8, 8) },
      0,
      0,
      dw,
      dh
    );
  } else {
    drawMinecraftUvComposite(
      ctx,
      img,
      { base: uv(8, 8, 8, 8), overlay: uv(40, 8, 8, 8) },
      dx,
      dy,
      dw,
      dh
    );
  }
  ctx.restore();
}

/**
 * Renders a full-body assembled front Minecraft character preview onto a 2D canvas.
 */
export function drawMinecraftFullHeroPreview2D(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  w: number,
  h: number
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const legacy = isLegacyMinecraftSkinImg(img);
  // Subtle spotlight floor
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h - 12, w * 0.28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Unit scale: hero height = 32 MC pixels (8 head + 12 torso + 12 legs)
  const px = Math.floor(Math.min((w - 20) / 18, (h - 24) / 32));
  const cx = Math.floor(w / 2);
  const topY = Math.floor((h - 32 * px - 8) / 2);

  const headSize = 8 * px;
  const torsoW = 8 * px;
  const torsoH = 12 * px;
  const limbW = 4 * px;
  const limbH = 12 * px;

  // Head
  drawMinecraftUvComposite(
    ctx,
    img,
    { base: uv(8, 8, 8, 8), overlay: uv(40, 8, 8, 8) },
    cx - headSize / 2,
    topY,
    headSize,
    headSize
  );

  // Torso
  drawMinecraftUvComposite(
    ctx,
    img,
    { base: uv(20, 20, 8, 12), overlay: uv(20, 36, 8, 12) },
    cx - torsoW / 2,
    topY + headSize,
    torsoW,
    torsoH
  );

  // Character Right Arm (viewer left)
  drawMinecraftUvComposite(
    ctx,
    img,
    { base: uv(44, 20, 4, 12), overlay: uv(44, 36, 4, 12) },
    cx - torsoW / 2 - limbW,
    topY + headSize,
    limbW,
    limbH
  );

  // Character Left Arm (viewer right)
  drawMinecraftUvComposite(
    ctx,
    img,
    legacy
      ? { base: uv(44, 20, 4, 12), overlay: null, mirrorFromBase: true }
      : { base: uv(36, 52, 4, 12), overlay: uv(52, 52, 4, 12) },
    cx + torsoW / 2,
    topY + headSize,
    limbW,
    limbH
  );

  // Character Right Leg (viewer left)
  drawMinecraftUvComposite(
    ctx,
    img,
    { base: uv(4, 20, 4, 12), overlay: uv(4, 36, 4, 12) },
    cx - limbW,
    topY + headSize + torsoH,
    limbW,
    limbH
  );

  // Character Left Leg (viewer right)
  drawMinecraftUvComposite(
    ctx,
    img,
    legacy
      ? { base: uv(4, 20, 4, 12), overlay: null, mirrorFromBase: true }
      : { base: uv(20, 52, 4, 12), overlay: uv(4, 52, 4, 12) },
    cx,
    topY + headSize + torsoH,
    limbW,
    limbH
  );

  // Crisp subtle silhouette outline around assembled hero
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - headSize / 2, topY, headSize, headSize);
  ctx.restore();
}

export interface MinecraftBoxPartSpec {
  head: MinecraftBoxFaces;
  headHat: (SkinUvRect | null)[]; // length 6 (+X,-X,+Y,-Y,+Z,-Z)
  torso: MinecraftBoxFaces;
  rightArm: MinecraftBoxFaces; // Character Right (-X in Three.js facing +Z)
  leftArm: MinecraftBoxFaces;  // Character Left (+X in Three.js facing +Z)
  rightLeg: MinecraftBoxFaces;
  leftLeg: MinecraftBoxFaces;
}

/**
 * Standard 6-face Minecraft UV definitions ordered for Three.js BoxGeometry materials:
 * [+X (Left side of char), -X (Right side of char), +Y (Top), -Y (Bottom), +Z (Front), -Z (Back)]
 */
export function getMinecraft3DBoxSpecs(isLegacy: boolean): MinecraftBoxPartSpec {
  return {
    head: [
      { base: uv(16, 8, 8, 8), overlay: null }, // +X (Left ear)
      { base: uv(0, 8, 8, 8), overlay: null },  // -X (Right ear)
      { base: uv(8, 0, 8, 8), overlay: null },  // +Y (Top)
      { base: uv(16, 0, 8, 8), overlay: null }, // -Y (Bottom)
      { base: uv(8, 8, 8, 8), overlay: null },  // +Z (Front face)
      { base: uv(24, 8, 8, 8), overlay: null }, // -Z (Back)
    ],
    headHat: isLegacy
      ? [null, null, null, null, null, null]
      : [
          uv(48, 8, 8, 8), // +X
          uv(32, 8, 8, 8), // -X
          uv(40, 0, 8, 8), // +Y
          uv(48, 0, 8, 8), // -Y
          uv(40, 8, 8, 8), // +Z
          uv(56, 8, 8, 8), // -Z
        ],
    torso: [
      { base: uv(28, 20, 4, 12), overlay: uv(28, 36, 4, 12) },
      { base: uv(16, 20, 4, 12), overlay: uv(16, 36, 4, 12) },
      { base: uv(20, 16, 8, 4), overlay: uv(20, 32, 8, 4) },
      { base: uv(28, 16, 8, 4), overlay: uv(28, 32, 8, 4) },
      { base: uv(20, 20, 8, 12), overlay: uv(20, 36, 8, 12) },
      { base: uv(32, 20, 8, 12), overlay: uv(32, 36, 8, 12) },
    ],
    rightArm: [
      { base: uv(48, 20, 4, 12), overlay: uv(48, 36, 4, 12) },
      { base: uv(40, 20, 4, 12), overlay: uv(40, 36, 4, 12) },
      { base: uv(44, 16, 4, 4), overlay: uv(44, 32, 4, 4) },
      { base: uv(48, 16, 4, 4), overlay: uv(48, 32, 4, 4) },
      { base: uv(44, 20, 4, 12), overlay: uv(44, 36, 4, 12) },
      { base: uv(52, 20, 4, 12), overlay: uv(52, 36, 4, 12) },
    ],
    leftArm: isLegacy
      ? [
          { base: uv(40, 20, 4, 12), overlay: null, mirrorFromBase: true },
          { base: uv(48, 20, 4, 12), overlay: null, mirrorFromBase: true },
          { base: uv(44, 16, 4, 4), overlay: null, mirrorFromBase: true },
          { base: uv(48, 16, 4, 4), overlay: null, mirrorFromBase: true },
          { base: uv(44, 20, 4, 12), overlay: null, mirrorFromBase: true },
          { base: uv(52, 20, 4, 12), overlay: null, mirrorFromBase: true },
        ]
      : [
          { base: uv(40, 52, 4, 12), overlay: uv(56, 52, 4, 12) },
          { base: uv(32, 52, 4, 12), overlay: uv(48, 52, 4, 12) },
          { base: uv(36, 48, 4, 4), overlay: uv(52, 48, 4, 4) },
          { base: uv(40, 48, 4, 4), overlay: uv(56, 48, 4, 4) },
          { base: uv(36, 52, 4, 12), overlay: uv(52, 52, 4, 12) },
          { base: uv(44, 52, 4, 12), overlay: uv(60, 52, 4, 12) },
        ],
    rightLeg: [
      { base: uv(8, 20, 4, 12), overlay: uv(8, 36, 4, 12) },
      { base: uv(0, 20, 4, 12), overlay: uv(0, 36, 4, 12) },
      { base: uv(4, 16, 4, 4), overlay: uv(4, 32, 4, 4) },
      { base: uv(8, 16, 4, 4), overlay: uv(8, 32, 4, 4) },
      { base: uv(4, 20, 4, 12), overlay: uv(4, 36, 4, 12) },
      { base: uv(12, 20, 4, 12), overlay: uv(12, 36, 4, 12) },
    ],
    leftLeg: isLegacy
      ? [
          { base: uv(0, 20, 4, 12), overlay: null, mirrorFromBase: true },
          { base: uv(8, 20, 4, 12), overlay: null, mirrorFromBase: true },
          { base: uv(4, 16, 4, 4), overlay: null, mirrorFromBase: true },
          { base: uv(8, 16, 4, 4), overlay: null, mirrorFromBase: true },
          { base: uv(4, 20, 4, 12), overlay: null, mirrorFromBase: true },
          { base: uv(12, 20, 4, 12), overlay: null, mirrorFromBase: true },
        ]
      : [
          { base: uv(24, 52, 4, 12), overlay: uv(8, 52, 4, 12) },
          { base: uv(16, 52, 4, 12), overlay: uv(0, 52, 4, 12) },
          { base: uv(20, 48, 4, 4), overlay: uv(4, 48, 4, 4) },
          { base: uv(24, 48, 4, 4), overlay: uv(8, 48, 4, 4) },
          { base: uv(20, 52, 4, 12), overlay: uv(4, 52, 4, 12) },
          { base: uv(28, 52, 4, 12), overlay: uv(12, 52, 4, 12) },
        ],
  };
}
