import * as THREE from 'three';

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

export function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export function makeWoodPlankTextures(
  baseHex: string,
  plankHex: string,
  repeatX = 4,
  repeatY = 4
): PbrTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rctx = r.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 10; i++) {
    const y = i * 51.2;
    ctx.fillStyle = i % 2 === 0 ? plankHex : baseHex;
    ctx.fillRect(0, y, size, 48);

    for (let g = 0; g < 11; g++) {
      ctx.fillStyle = g % 2 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,215,175,0.06)';
      ctx.fillRect(0, y + 3 + g * 4.1, size, 1.6);
      bctx.fillStyle = g % 2 === 0 ? '#656565' : '#9a9a9a';
      bctx.fillRect(0, y + 3 + g * 4.1, size, 1.6);
    }

    // Nail knots
    const nx1 = ((i * 97 + 44) % 450) + 20;
    const nx2 = ((i * 211 + 120) % 450) + 20;
    ctx.fillStyle = '#0e0a08';
    ctx.fillRect(nx1, y + 22, 4, 4);
    ctx.fillRect(nx2, y + 26, 4, 4);

    // Plank seam
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(0, y + 48, size, 3.2);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, y + 48, size, 3.2);
    rctx.fillStyle = '#e8e8e8';
    rctx.fillRect(0, y + 48, size, 3.2);

    const vx = ((i * 173 + 90) % 440) + 32;
    ctx.fillRect(vx, y, 2.5, 48);
    bctx.fillRect(vx, y, 2.5, 48);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap, roughnessMap };
}

export function makeMarbleFoyerTextures(): PbrTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rnd = makeSeededRand(2468);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  const cell = 128;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * cell;
      const y = row * cell;
      const light = (row + col) % 2 === 0;
      ctx.fillStyle = light ? '#968d7e' : '#181a20';
      ctx.fillRect(x, y, cell, cell);

      ctx.strokeStyle = light ? 'rgba(42,35,28,0.24)' : 'rgba(205,195,180,0.16)';
      ctx.lineWidth = 1.6;
      for (let v = 0; v < 4; v++) {
        ctx.beginPath();
        ctx.moveTo(x + rnd() * cell, y);
        ctx.bezierCurveTo(
          x + rnd() * cell,
          y + cell * 0.35,
          x + rnd() * cell,
          y + cell * 0.7,
          x + rnd() * cell,
          y + cell
        );
        ctx.stroke();
      }

      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, cell, cell);
      bctx.strokeStyle = '#202020';
      bctx.lineWidth = 3.5;
      bctx.strokeRect(x, y, cell, cell);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 7);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 7);

  return { map, bumpMap };
}

export function makeWallpaperTextures(colorHex: string, stripeHex: string): PbrTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  ctx.fillStyle = stripeHex;
  bctx.fillStyle = '#999999';
  for (let x = 0; x < size; x += 32) {
    ctx.fillRect(x, 0, 8, size);
    bctx.fillRect(x, 0, 8, size);
  }

  // Damask diamond motifs
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1.5;
  for (let y = 32; y < 360; y += 64) {
    for (let x = 16; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 12, y);
      ctx.lineTo(x, y + 16);
      ctx.lineTo(x - 12, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Aged wainscoting lower paneling
  ctx.fillStyle = '#20130c';
  ctx.fillRect(0, 382, size, 130);
  ctx.fillStyle = '#3d2518';
  ctx.fillRect(0, 376, size, 10);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 376, size, 10);

  const gr = ctx.createLinearGradient(0, 0, 0, size);
  gr.addColorStop(0, 'rgba(0,0,0,0.48)');
  gr.addColorStop(0.16, 'rgba(0,0,0,0.03)');
  gr.addColorStop(0.84, 'rgba(0,0,0,0.08)');
  gr.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);

  return { map, bumpMap };
}

export function makeStoneTileTextures(repeatX = 5, repeatY = 5): PbrTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#1f242b';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(5512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 128 + ((row % 2) * 64) % 128;
      const y = row * 128;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#2b323d' : '#232831';
      ctx.fillRect((x % size) + 2, y + 2, 122, 122);
      bctx.fillStyle = '#9c9c9c';
      bctx.fillRect((x % size) + 2, y + 2, 122, 122);
    }
  }
  for (let i = 0; i < 85; i++) {
    ctx.fillStyle =
      rnd() > 0.78
        ? 'rgba(85, 10, 14, 0.24)'
        : rnd() > 0.45
        ? 'rgba(20, 42, 26, 0.24)'
        : 'rgba(8, 10, 12, 0.28)';
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, 8 + rnd() * 26, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

export function makeGrassGroundTextures(): PbrTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#142215';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(9021);
  for (let i = 0; i < 180; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const rad = 10 + rnd() * 34;
    ctx.fillStyle = rnd() > 0.45 ? 'rgba(22, 42, 20, 0.45)' : 'rgba(18, 14, 10, 0.4)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 4200; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const h = 4 + rnd() * 9;
    const lean = (rnd() - 0.5) * 4;
    ctx.strokeStyle = rnd() > 0.52 ? 'rgba(46, 78, 36, 0.65)' : 'rgba(15, 28, 15, 0.72)';
    ctx.lineWidth = 1.2 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - h);
    ctx.stroke();

    bctx.strokeStyle = rnd() > 0.5 ? '#a8a8a8' : '#4a4a4a';
    bctx.lineWidth = 1.2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + lean, y - h);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);

  return { map, bumpMap };
}

export function makeDirtPathTextures(): PbrTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#2c2017';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(7114);
  for (let i = 0; i < 1200; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 1.5 + rnd() * 5.5;
    ctx.fillStyle = rnd() > 0.4 ? 'rgba(62, 48, 34, 0.55)' : 'rgba(20, 14, 9, 0.6)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = rnd() > 0.5 ? '#aaaaaa' : '#484848';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 10);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 10);

  return { map, bumpMap };
}

export function makeBookshelfTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeSeededRand(4049);

  ctx.fillStyle = '#22140d';
  ctx.fillRect(0, 0, size, size);

  const spineColors = ['#6b1d21', '#1e3a5f', '#2b4c32', '#644117', '#4a2511', '#3b243e', '#57534e'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const yBottom = (shelf + 1) * 124;
    ctx.fillStyle = '#120a06';
    ctx.fillRect(8, shelf * 124 + 8, size - 16, 104);

    let x = 14;
    while (x < size - 28) {
      const bw = 16 + Math.floor(rnd() * 18);
      const bh = 74 + Math.floor(rnd() * 24);
      ctx.fillStyle = spineColors[Math.floor(rnd() * spineColors.length)];
      ctx.fillRect(x, yBottom - 12 - bh, bw - 2, bh);
      // Gold foil bands
      ctx.fillStyle = 'rgba(217, 179, 98, 0.58)';
      ctx.fillRect(x + 2, yBottom - 12 - bh + 10, bw - 6, 3);
      ctx.fillRect(x + 2, yBottom - 26, bw - 6, 3);
      x += bw;
    }

    // Thick wood shelf plank
    ctx.fillStyle = '#402617';
    ctx.fillRect(0, yBottom - 12, size, 14);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makePortraitCanvasTexture(
  variant: 'butcher' | 'eye' | 'valley' | 'sigil',
  badgeLabel?: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 130, 12, 128, 160, 170);
  if (variant === 'butcher') {
    grad.addColorStop(0, '#581519');
    grad.addColorStop(1, '#090709');
  } else if (variant === 'eye') {
    grad.addColorStop(0, '#7f1d1d');
    grad.addColorStop(1, '#0a090d');
  } else if (variant === 'valley') {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#05070a');
  } else {
    grad.addColorStop(0, '#78350f');
    grad.addColorStop(1, '#0c0806');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  if (variant === 'butcher') {
    ctx.fillStyle = '#0f0a0c';
    ctx.beginPath();
    ctx.ellipse(128, 136, 48, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(128, 125, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(128, 125, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'eye') {
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(128, 140, 68, 38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(128, 140, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(128, 140, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'valley') {
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.lineTo(75, 160);
    ctx.lineTo(135, 200);
    ctx.lineTo(195, 125);
    ctx.lineTo(256, 250);
    ctx.lineTo(256, 320);
    ctx.lineTo(0, 320);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(188, 74, 24, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 145, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, 82);
    ctx.lineTo(182, 185);
    ctx.lineTo(74, 185);
    ctx.closePath();
    ctx.stroke();
  }

  if (badgeLabel) {
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(68, 252, 120, 44);
    ctx.strokeStyle = '#b48a3e';
    ctx.lineWidth = 2;
    ctx.strokeRect(68, 252, 120, 44);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badgeLabel, 128, 284);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeSecretInscriptionTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(185, 28, 28, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('الشمس ← القمر ← العين', 256, 98);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText('عقد وادي الضباب · طابق الختم السري', 256, 152);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('I · II · III', 256, 198);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
