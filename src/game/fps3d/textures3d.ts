import * as THREE from 'three';
import {
  drawMinecraftUvComposite,
  drawMinecraftUvLayer,
  getMinecraft3DBoxSpecs,
  isLegacyMinecraftSkinImg,
  isSkinOverlaySafe,
  MinecraftBoxFaces,
} from '../characters/minecraftSkinUtils';
import { CharacterDef } from '../types';

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createConcreteTexture(rx = 6, ry = 4): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#6b6761';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = (i * 73) % w;
        const y = (i * 137) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = 'rgba(28, 25, 23, 0.42)';
      ctx.lineWidth = 3;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    rx,
    ry
  );
}

export function createSandTexture(rx = 10, ry = 14): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#c49663';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1200; i++) {
        const x = (i * 89) % w;
        const y = (i * 193) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(254,243,199,0.14)' : 'rgba(120,53,15,0.12)';
        ctx.fillRect(x, y, 3, 2);
      }
      ctx.strokeStyle = 'rgba(146,64,14,0.15)';
      ctx.lineWidth = 2;
      for (let y = 16; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 6);
        ctx.stroke();
      }
    },
    rx,
    ry
  );
}

export function createCorrugatedMetalTexture(rx = 6, ry = 2): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, '#475569');
        g.addColorStop(0.45, '#94a3b8');
        g.addColorStop(1, '#334155');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 16, h);
      }
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.fillRect(0, h * 0.48, w, 6);
    },
    rx,
    ry
  );
}

export function createCrateTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#92400e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(w - 16, h - 16);
    ctx.moveTo(w - 16, 16);
    ctx.lineTo(16, h - 16);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(22, h / 2 - 10, w - 44, 20);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHAASHBOON SUPPLY', w / 2, h / 2 + 5);
  });
}

export function createTargetSilhouetteTexture(): THREE.CanvasTexture {
  return makeCanvasTex(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e5dcc5';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Target silhouette rings
    const cx = w / 2;
    const cy = h * 0.52;
    const rings = [
      { r: 68, col: '#57534e' },
      { r: 48, col: '#d6d3d1' },
      { r: 28, col: '#ef4444' },
      { r: 12, col: '#facc15' },
    ];
    for (const ring of rings) {
      ctx.fillStyle = ring.col;
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Headzone marker
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, 44, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, 44, 8, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function createDistanceSignTexture(label: string): THREE.CanvasTexture {
  return makeCanvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2);
  });
}

export function createNeonGridTexture(rx = 16, ry = 18): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#090f24';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.fillRect(w / 2 - 4, h / 2 - 4, 8, 8);
    },
    rx,
    ry
  );
}

export function createIndustrialFloorTexture(rx = 12, ry = 14): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1e293b';
      for (let x = 0; x < w; x += 32) {
        for (let y = 0; y < h; y += 32) {
          if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
        }
      }
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 0, w, 10);
      ctx.fillStyle = '#0f172a';
      for (let x = 0; x < w; x += 32) {
        ctx.fillRect(x, 0, 14, 10);
      }
    },
    rx,
    ry
  );
}

export function createContainerTexture(baseHex: string, darkHex: string): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 18) {
      ctx.fillStyle = darkHex;
      ctx.fillRect(x, 0, 6, h);
    }
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHAASHBOON CARGO', w / 2, h / 2);
  });
}

export function createBasaltTexture(rx = 12, ry = 14): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#292524';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 650; i++) {
        const x = (i * 97) % w;
        const y = (i * 151) % h;
        ctx.fillStyle = i % 3 === 0 ? '#44403c' : '#1c1917';
        ctx.fillRect(x, y, 10, 8);
      }
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 64);
      ctx.lineTo(128, 92);
      ctx.lineTo(256, 48);
      ctx.stroke();
    },
    rx,
    ry
  );
}

export function createLavaTexture(rx = 4, ry = 10): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#ea580c');
      grad.addColorStop(0.5, '#facc15');
      grad.addColorStop(1, '#dc2626');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = 'rgba(124, 45, 18, 0.45)';
        ctx.beginPath();
        ctx.arc((i * 71) % w, (i * 113) % h, 14 + (i % 12), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    rx,
    ry
  );
}

export function createGrassFieldTexture(rx = 32, ry = 32): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#4d7c3a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const x = (i * 79) % w;
        const y = (i * 149) % h;
        ctx.fillStyle = i % 3 === 0 ? '#5c8d45' : i % 3 === 1 ? '#3f682f' : '#6f9c50';
        ctx.fillRect(x, y, 3, 4);
      }
      ctx.fillStyle = 'rgba(180, 145, 92, 0.16)';
      for (let i = 0; i < 180; i++) {
        ctx.fillRect((i * 113) % w, (i * 59) % h, 8, 6);
      }
    },
    rx,
    ry
  );
}

export function createAsphaltRoadTexture(rx = 1, ry = 18): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = (i * 83) % w;
        const y = (i * 139) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, y, 2, 2);
      }
      // Side curbs
      ctx.fillStyle = '#e4e4e7';
      ctx.fillRect(6, 0, 6, h);
      ctx.fillRect(w - 12, 0, 6, h);
      // Center dashed lane markings
      ctx.fillStyle = '#facc15';
      for (let y = 12; y < h; y += 64) {
        ctx.fillRect(w / 2 - 4, y, 8, 34);
      }
    },
    rx,
    ry
  );
}

export function createBuildingWallTexture(baseHex = '#e2d7c3', trimHex = '#94a3b8'): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = trimHex;
      ctx.fillRect(0, h - 28, w, 28);
      ctx.fillRect(0, 0, w, 16);
      for (let i = 0; i < 550; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.045)';
        ctx.fillRect((i * 71) % w, (i * 131) % h, 4, 3);
      }
      ctx.strokeStyle = 'rgba(15,23,42,0.18)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    },
    2,
    1
  );
}

export function createSnowTexture(rx = 12, ry = 14): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e2eef8';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 950; i++) {
        const x = (i * 73) % w;
        const y = (i * 139) % h;
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : 'rgba(148, 197, 232, 0.35)';
        ctx.fillRect(x, y, 4, 3);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 88);
      ctx.lineTo(w, 102);
      ctx.moveTo(0, 196);
      ctx.lineTo(w, 182);
      ctx.stroke();
    },
    rx,
    ry
  );
}

export function createSandstoneTexture(rx = 12, ry = 14): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#b48a5a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#785532';
      ctx.lineWidth = 4;
      for (let y = 0; y < h; y += 64) {
        ctx.strokeRect(2, y + 2, w / 2 - 4, 60);
        ctx.strokeRect(w / 2 + 2, y + 2, w / 2 - 4, 60);
      }
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.08)' : 'rgba(69,39,18,0.12)';
        ctx.fillRect((i * 89) % w, (i * 157) % h, 3, 2);
      }
    },
    rx,
    ry
  );
}

export function createHarborDeckTexture(rx = 12, ry = 14): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.fillRect(0, 0, 8, h);
      ctx.fillRect(w - 8, 0, 8, h);
      ctx.fillStyle = '#facc15';
      for (let y = 14; y < h; y += 48) {
        ctx.fillRect(w / 2 - 3, y, 6, 22);
      }
    },
    rx,
    ry
  );
}

export function createMarbleTileTexture(rx = 10, ry = 12): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      for (let x = 0; x < w; x += 64) {
        for (let y = 0; y < h; y += 64) {
          ctx.strokeRect(x, y, 64, 64);
        }
      }
      ctx.fillStyle = 'rgba(250, 204, 21, 0.38)';
      ctx.fillRect(0, h / 2 - 3, w, 6);
      ctx.fillRect(w / 2 - 3, 0, 6, h);
    },
    rx,
    ry
  );
}

const headTexCache = new Map<string, THREE.CanvasTexture>();

export interface MinecraftSkinPack3D {
  head: THREE.CanvasTexture[];
  headHat: THREE.CanvasTexture[];
  torso: THREE.CanvasTexture[];
  rightArm: THREE.CanvasTexture[];
  leftArm: THREE.CanvasTexture[];
  rightLeg: THREE.CanvasTexture[];
  leftLeg: THREE.CanvasTexture[];
}

const mcSkinPackCache = new Map<string, MinecraftSkinPack3D>();

export function invalidateCharacterHeadTexture(charId: string): void {
  for (const [k, tex] of headTexCache.entries()) {
    if (k === charId || k.startsWith(`${charId}:`)) {
      tex.dispose();
      headTexCache.delete(k);
    }
  }
  for (const [k, pack] of mcSkinPackCache.entries()) {
    if (k === charId || k.startsWith(`${charId}:`)) {
      [
        ...pack.head,
        ...pack.headHat,
        ...pack.torso,
        ...pack.rightArm,
        ...pack.leftArm,
        ...pack.rightLeg,
        ...pack.leftLeg,
      ].forEach((t) => t.dispose());
      mcSkinPackCache.delete(k);
    }
  }
}

function makePixelFaceCanvasTex(w: number, h: number, fillHex?: string): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    if (fillHex) {
      ctx.fillStyle = fillHex;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { canvas, ctx, tex };
}

/**
 * Builds and caches authentic 6-face pixelated Minecraft UV textures for Head, Hat Overlay,
 * Torso, Arms, and Legs so Minecraft skin characters render faithfully in 3D Lobby & Combat!
 */
export function getMinecraftCharacterTextures3D(ch: CharacterDef): MinecraftSkinPack3D {
  const cacheKey = `${ch.id}:${ch.skinColor}:${ch.primaryColor}:${ch.avatarUrl.length}:${ch.avatarUrl.slice(-16)}`;
  const cached = mcSkinPackCache.get(cacheKey);
  if (cached) return cached;

  const skinHex = `#${(Math.max(0, ch.skinColor) & 0xffffff).toString(16).padStart(6, '0')}`;
  const shirtHex = `#${(Math.max(0, ch.primaryColor) & 0xffffff).toString(16).padStart(6, '0')}`;
  const pantsHex = `#${(Math.max(0, ch.secondaryColor) & 0xffffff).toString(16).padStart(6, '0')}`;

  const headFaces = Array.from({ length: 6 }, () => makePixelFaceCanvasTex(32, 32, skinHex));
  const hatFaces = Array.from({ length: 6 }, () => makePixelFaceCanvasTex(32, 32));
  const torsoFaces = Array.from({ length: 6 }, (_, idx) =>
    makePixelFaceCanvasTex(idx === 2 || idx === 3 ? 32 : 32, idx === 2 || idx === 3 ? 16 : 48, shirtHex)
  );
  const rightArmFaces = Array.from({ length: 6 }, (_, idx) =>
    makePixelFaceCanvasTex(16, idx === 2 || idx === 3 ? 16 : 48, shirtHex)
  );
  const leftArmFaces = Array.from({ length: 6 }, (_, idx) =>
    makePixelFaceCanvasTex(16, idx === 2 || idx === 3 ? 16 : 48, shirtHex)
  );
  const rightLegFaces = Array.from({ length: 6 }, (_, idx) =>
    makePixelFaceCanvasTex(16, idx === 2 || idx === 3 ? 16 : 48, pantsHex)
  );
  const leftLegFaces = Array.from({ length: 6 }, (_, idx) =>
    makePixelFaceCanvasTex(16, idx === 2 || idx === 3 ? 16 : 48, pantsHex)
  );

  const pack: MinecraftSkinPack3D = {
    head: headFaces.map((f) => f.tex),
    headHat: hatFaces.map((f) => f.tex),
    torso: torsoFaces.map((f) => f.tex),
    rightArm: rightArmFaces.map((f) => f.tex),
    leftArm: leftArmFaces.map((f) => f.tex),
    rightLeg: rightLegFaces.map((f) => f.tex),
    leftLeg: leftLegFaces.map((f) => f.tex),
  };
  mcSkinPackCache.set(cacheKey, pack);

  if (ch.avatarUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      if (!img.width || !img.height) return;
      const legacy = isLegacyMinecraftSkinImg(img);
      const specs = getMinecraft3DBoxSpecs(legacy);

      const paintFaces = (
        targets: ReturnType<typeof makePixelFaceCanvasTex>[],
        uvs: MinecraftBoxFaces,
        fallbackHex?: string
      ) => {
        for (let i = 0; i < 6; i++) {
          const t = targets[i];
          if (!t.ctx) continue;
          t.ctx.clearRect(0, 0, t.canvas.width, t.canvas.height);
          drawMinecraftUvComposite(
            t.ctx,
            img,
            uvs[i],
            0,
            0,
            t.canvas.width,
            t.canvas.height,
            fallbackHex
          );
          t.tex.needsUpdate = true;
        }
      };

      paintFaces(headFaces, specs.head, skinHex);
      paintFaces(torsoFaces, specs.torso);
      paintFaces(rightArmFaces, specs.rightArm);
      paintFaces(leftArmFaces, specs.leftArm);
      paintFaces(rightLegFaces, specs.rightLeg);
      paintFaces(leftLegFaces, specs.leftLeg);

      // Transparent outer Hat overlay (alpha cutout in 3D!)
      for (let i = 0; i < 6; i++) {
        const hTarget = hatFaces[i];
        const hatRect = specs.headHat[i];
        if (!hTarget.ctx) continue;
        hTarget.ctx.clearRect(0, 0, hTarget.canvas.width, hTarget.canvas.height);
        if (hatRect && !legacy && isSkinOverlaySafe(img, hatRect)) {
          drawMinecraftUvLayer(
            hTarget.ctx,
            img,
            hatRect,
            0,
            0,
            hTarget.canvas.width,
            hTarget.canvas.height
          );
        }
        hTarget.tex.needsUpdate = true;
      }
    };
    img.src = ch.avatarUrl;
  }

  return pack;
}

/**
 * Generates a Roblox-blocky front-face portrait CanvasTexture using the hero's
 * cropped reference photo (or user-uploaded custom portrait).
 */
export function getCharacterHeadTexture3D(ch: CharacterDef): THREE.CanvasTexture {
  const cacheKey = `${ch.id}:${ch.skinColor}:${ch.accentColor}:${ch.avatarUrl.length}:${ch.avatarUrl.slice(-16)}`;
  const cached = headTexCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  const skinHex = `#${(Math.max(0, ch.skinColor) & 0xffffff).toString(16).padStart(6, '0')}`;
  const accentHex = `#${(Math.max(0, ch.accentColor) & 0xffffff).toString(16).padStart(6, '0')}`;

  if (ctx) {
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, 160, 160);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 160, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  headTexCache.set(cacheKey, tex);

  if (ch.avatarUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      if (!ctx || img.width <= 0) return;
      ctx.fillStyle = skinHex;
      ctx.fillRect(0, 0, 160, 160);
      ctx.save();
      if (ch.faceNaturalDir === -1) {
        ctx.translate(160, 0);
        ctx.scale(-1, 1);
      }
      const sx = img.width * ch.headCrop.sx;
      const sy = img.height * ch.headCrop.sy;
      const sw = img.width * ch.headCrop.sw;
      const sh = img.height * ch.headCrop.sh;
      ctx.drawImage(img, sx, sy, sw, sh, 6, 6, 148, 148);
      ctx.restore();

      // Subtle Roblox-style border bevel
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 154, 154);
      tex.needsUpdate = true;
    };
    img.src = ch.avatarUrl;
  }

  return tex;
}
