import * as THREE from 'three';
import { BackroomsLevelId } from './dimensionsTypes';
import { getLevelSpec } from './dimensionsWorldData';

export interface DimensionsMaterialPack {
  floorMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  ceilingMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  metalMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  waterMat?: THREE.MeshStandardMaterial;
  partyBannerTex?: THREE.CanvasTexture;
  bookshelfTex?: THREE.CanvasTexture;
  windowGridTex?: THREE.CanvasTexture;
  monitorScreenTex?: THREE.CanvasTexture;
  hazardStripeMat: THREE.MeshStandardMaterial;
  surfaceSound: 'carpet' | 'water' | 'concrete' | 'metal' | 'wood' | 'grass';
  surfaceNameAr: string;
  dispose: () => void;
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

export function buildDimensionMaterialPack(
  levelId: BackroomsLevelId,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): DimensionsMaterialPack {
  const spec = getLevelSpec(levelId);
  const arch = spec.architecture;
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const regTex = (
    c: HTMLCanvasElement,
    repeatX: number,
    repeatY: number,
    srgb = true
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(c);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    textures.push(tex);
    return tex;
  };

  const regMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared Metal, Wood, Hazard Stripe & Glass materials
  const [metalC, mCtx] = makeCanvas(256);
  mCtx.fillStyle = '#64748b';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    mCtx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
    mCtx.fillRect(0, y, 256, 4);
  }
  const metalMap = regTex(metalC, 2, 2, true);
  const metalMat = regMat(
    new THREE.MeshStandardMaterial({
      map: metalMap,
      color: 0x94a3b8,
      metalness: 0.78,
      roughness: 0.28,
    })
  );

  const [woodC, wCtx] = makeCanvas(256);
  wCtx.fillStyle = levelId === 'level_manila' ? '#8b5e3c' : '#6b4226';
  wCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i += 1) {
    wCtx.fillStyle = i % 2 === 0 ? '#7c4d2c' : '#5e3920';
    wCtx.fillRect(0, i * 32, 256, 30);
    wCtx.fillStyle = 'rgba(0,0,0,0.35)';
    wCtx.fillRect(0, i * 32 + 30, 256, 2);
  }
  const woodMap = regTex(woodC, 2, 2, true);
  const woodMat = regMat(
    new THREE.MeshStandardMaterial({
      map: woodMap,
      roughness: 0.72,
      metalness: 0.05,
    })
  );

  const [hazC, hCtx] = makeCanvas(256);
  hCtx.fillStyle = arch === 'red_run_corridor' ? '#ef4444' : '#eab308';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = '#18181b';
  for (let i = -256; i < 512; i += 48) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 24, 0);
    hCtx.lineTo(i + 280, 256);
    hCtx.lineTo(i + 256, 256);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazMap = regTex(hazC, 3, 1, true);
  const hazardStripeMat = regMat(
    new THREE.MeshStandardMaterial({
      map: hazMap,
      roughness: 0.55,
      metalness: 0.25,
    })
  );

  const glassMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );

  const [fC, fCtx] = makeCanvas(256);
  const [fB, fBCtx] = makeCanvas(256);
  const [wC2, wCtx2] = makeCanvas(256);
  const [wB2, wBCtx2] = makeCanvas(256);
  const [cC, cCtx] = makeCanvas(256);

  const rnd = makeSeededRand(levelId.length * 1931 + spec.orderIndex * 97 + 17);

  let surfaceSound: DimensionsMaterialPack['surfaceSound'] = 'carpet';
  let surfaceNameAr = 'سجاد رطب';
  let floorRough = 0.9;
  let floorMetal = 0.04;
  let wallRough = 0.78;
  let wallMetal = 0.06;
  let floorRep = 14;
  const wallRepX = 3;

  const fillBase = (ctx: CanvasRenderingContext2D, hex: string, s = 256) => {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, s, s);
  };

  if (arch === 'poolrooms_tiles') {
    surfaceSound = 'water';
    surfaceNameAr = 'بلاط مسابح دافئ';
    floorRough = 0.16;
    floorMetal = 0.08;
    wallRough = 0.22;
    fillBase(fCtx, '#dbeafe');
    fillBase(fBCtx, '#909090');
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        fCtx.fillStyle = (x + y) % 32 === 0 ? '#f8fafc' : '#eff6ff';
        fCtx.fillRect(x + 1, y + 1, 14, 14);
        fBCtx.fillStyle = '#cfcfcf';
        fBCtx.fillRect(x + 1, y + 1, 14, 14);
      }
    }
    fillBase(wCtx2, '#cbd5e1');
    fillBase(wBCtx2, '#969696');
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        wCtx2.fillStyle = y > 224 ? '#38bdf8' : (x + y) % 32 === 0 ? '#f8fafc' : '#f1f5f9';
        wCtx2.fillRect(x + 1, y + 1, 14, 14);
        wBCtx2.fillStyle = '#d4d4d4';
        wBCtx2.fillRect(x + 1, y + 1, 14, 14);
      }
    }
    fillBase(cCtx, '#e2e8f0', 256);
    cCtx.strokeStyle = '#cbd5e1';
    for (let g = 0; g < 256; g += 32) {
      cCtx.strokeRect(g, 0, 32, 256);
      cCtx.strokeRect(0, g, 256, 32);
    }
  } else if (arch === 'warehouse_concrete' || arch === 'endless_city') {
    surfaceSound = 'concrete';
    surfaceNameAr = arch === 'endless_city' ? 'إسفلت المدينة اللانهائية' : 'خرسانة مستودع نظيفة';
    floorRough = 0.72;
    wallRough = 0.8;
    floorRep = 12;
    fillBase(fCtx, arch === 'endless_city' ? '#1e293b' : '#737062');
    fillBase(fBCtx, '#808080');
    for (let i = 0; i < 420; i += 1) {
      const px = rnd() * 256;
      const py = rnd() * 256;
      fCtx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      fCtx.fillRect(px, py, 3, 2);
    }
    if (arch === 'endless_city') {
      fCtx.fillStyle = '#eab308';
      fCtx.fillRect(122, 0, 12, 256);
    }
    fillBase(wCtx2, spec.wallHex);
    fillBase(wBCtx2, '#808080');
    // Image 1 horizontal concrete panel + brown/rust trim strip
    wCtx2.fillStyle = '#7c4a26';
    wCtx2.fillRect(0, 54, 256, 12);
    wCtx2.fillStyle = '#4f4e45';
    wCtx2.fillRect(0, 212, 256, 44);
    wCtx2.fillStyle = 'rgba(0,0,0,0.16)';
    wCtx2.fillRect(0, 130, 256, 2);
    fillBase(cCtx, spec.ceilingHex, 256);
    for (let y = 0; y < 256; y += 32) {
      cCtx.strokeStyle = 'rgba(0,0,0,0.14)';
      cCtx.strokeRect(0, y, 256, 32);
    }
  } else if (arch === 'pipe_corridors' || arch === 'electrical_cages') {
    surfaceSound = 'metal';
    surfaceNameAr = arch === 'pipe_corridors' ? 'أرضية معدنية لامعة' : 'شبك محطة كهرباء';
    floorRough = 0.22;
    floorMetal = 0.52;
    wallRough = 0.42;
    wallMetal = 0.58;
    fillBase(fCtx, '#2d3238');
    fillBase(fBCtx, '#787878');
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        fCtx.fillStyle = (x + y) % 64 === 0 ? '#363c44' : '#262b31';
        fCtx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    fillBase(wCtx2, spec.wallHex);
    fillBase(wBCtx2, '#808080');
    // Ribbed metallic pipe corridor wall texture matching Image 2
    for (let x = 0; x < 256; x += 12) {
      wCtx2.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.22)';
      wCtx2.fillRect(x, 0, 5, 256);
    }
    wCtx2.fillStyle = '#18181b';
    wCtx2.fillRect(0, 224, 256, 32);
    fillBase(cCtx, spec.ceilingHex, 256);
  } else if (arch === 'abandoned_cubicles') {
    surfaceSound = 'carpet';
    surfaceNameAr = 'سجاد مكاتب Level 4';
    floorRough = 0.88;
    wallRough = 0.74;
    fillBase(fCtx, '#1e3a5f');
    fillBase(fBCtx, '#7a7a7a');
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        fCtx.fillStyle = (x / 16 + y / 16) % 2 === 0 ? '#1e3a5f' : '#172e4d';
        fCtx.fillRect(x + 1, y + 1, 14, 14);
      }
    }
    fillBase(wCtx2, '#cbd5e1');
    fillBase(wBCtx2, '#808080');
    for (let x = 0; x < 256; x += 64) {
      wCtx2.fillStyle = '#94a3b8';
      wCtx2.fillRect(x, 0, 4, 256);
    }
    wCtx2.fillStyle = '#334155';
    wCtx2.fillRect(0, 224, 256, 32);
    fillBase(cCtx, '#94a3b8', 256);
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        cCtx.strokeStyle = '#64748b';
        cCtx.strokeRect(x, y, 64, 64);
      }
    }
  } else if (arch === 'victorian_hotel' || arch === 'end_library') {
    surfaceSound = levelId === 'level_5' ? 'carpet' : 'wood';
    surfaceNameAr = levelId === 'level_5' ? 'سجاد فندقي عتيق' : 'خشب كلاسيكي';
    floorRough = levelId === 'level_5' ? 0.85 : 0.56;
    fillBase(fCtx, spec.floorHex);
    fillBase(fBCtx, '#7a7a7a');
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        fCtx.strokeStyle = levelId === 'level_5' ? '#fbbf24' : 'rgba(0,0,0,0.35)';
        fCtx.lineWidth = 1.5;
        fCtx.strokeRect(x + 2, y + 2, 28, 28);
      }
    }
    fillBase(wCtx2, spec.wallHex);
    fillBase(wBCtx2, '#787878');
    for (let x = 0; x < 256; x += 32) {
      wCtx2.fillStyle = 'rgba(0,0,0,0.14)';
      wCtx2.fillRect(x, 0, 6, 256);
    }
    wCtx2.fillStyle = spec.accentHex;
    wCtx2.fillRect(0, 196, 256, 6);
    fillBase(cCtx, spec.ceilingHex, 256);
  } else if (arch === 'pitch_black_void' || arch === 'limestone_caves' || arch === 'crimson_wasteland') {
    surfaceSound = arch === 'limestone_caves' ? 'concrete' : 'metal';
    surfaceNameAr =
      arch === 'limestone_caves'
        ? 'صخور كهوف رطبة'
        : arch === 'crimson_wasteland'
        ? 'رماد الأفق القرمزي'
        : 'أرضية الظلام الحديدية';
    floorRough = 0.72;
    fillBase(fCtx, spec.floorHex);
    fillBase(fBCtx, '#6a6a6a');
    for (let i = 0; i < 450; i += 1) {
      fCtx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.22)';
      fCtx.fillRect(rnd() * 256, rnd() * 256, 3, 3);
    }
    fillBase(wCtx2, spec.wallHex);
    fillBase(wBCtx2, '#787878');
    if (levelId === 'level_you_cheated') {
      wCtx2.fillStyle = '#a855f7';
      wCtx2.font = 'bold 22px monospace';
      wCtx2.fillText('YOU CHEATED', 36, 70);
      wCtx2.fillText('NO CLIP ERROR', 36, 150);
    }
    fillBase(cCtx, spec.ceilingHex, 256);
  } else if (arch === 'flooded_ocean_house') {
    surfaceSound = 'water';
    surfaceNameAr = 'أرضية مغمورة بالمياه';
    floorRough = 0.25;
    fillBase(fCtx, '#0c4a6e');
    fillBase(fBCtx, '#757575');
    for (let i = 0; i < 32; i += 1) {
      fCtx.strokeStyle = 'rgba(186,230,253,0.3)';
      fCtx.strokeRect(rnd() * 240, rnd() * 240, 16, 16);
    }
    fillBase(wCtx2, '#334155');
    fillBase(wBCtx2, '#808080');
    fillBase(cCtx, '#020617', 256);
  } else if (arch === 'dark_suburbs' || arch === 'wheat_field' || arch === 'motion_castle') {
    surfaceSound = 'grass';
    surfaceNameAr =
      arch === 'wheat_field'
        ? 'حقل القمح الذهبي'
        : arch === 'motion_castle'
        ? 'عشب كرتوني سريالي'
        : 'عشب وإسفلت ليلي';
    floorRough = 0.9;
    fillBase(fCtx, spec.floorHex);
    fillBase(fBCtx, '#6e6e6e');
    for (let i = 0; i < 450; i += 1) {
      fCtx.fillStyle =
        arch === 'wheat_field'
          ? rnd() > 0.5
            ? '#eab308'
            : '#854d0e'
          : rnd() > 0.5
          ? 'rgba(255,255,255,0.1)'
          : 'rgba(0,0,0,0.18)';
      fCtx.fillRect(rnd() * 256, rnd() * 256, 2, 4);
    }
    fillBase(wCtx2, spec.wallHex);
    fillBase(wBCtx2, '#808080');
    for (let y = 0; y < 256; y += 24) {
      wCtx2.fillStyle = 'rgba(0,0,0,0.1)';
      wCtx2.fillRect(0, y, 256, 2);
    }
    fillBase(cCtx, spec.ceilingHex, 256);
  } else if (arch === 'party_confetti_rooms') {
    surfaceSound = 'carpet';
    surfaceNameAr = 'أرضية حفلة مضيئة =)';
    floorRough = 0.45;
    fillBase(fCtx, '#4c1d95');
    fillBase(fBCtx, '#808080');
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        fCtx.fillStyle = (x / 32 + y / 32) % 2 === 0 ? '#6d28d9' : '#3b0764';
        fCtx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    const confetti = ['#facc15', '#f472b6', '#38bdf8', '#4ade80'];
    for (let i = 0; i < 64; i += 1) {
      fCtx.fillStyle = confetti[i % confetti.length];
      fCtx.fillRect(rnd() * 256, rnd() * 256, 4, 4);
    }
    fillBase(wCtx2, '#db2777');
    fillBase(wBCtx2, '#808080');
    for (let x = 0; x < 256; x += 32) {
      wCtx2.fillStyle = (x / 32) % 2 === 0 ? '#ec4899' : '#f59e0b';
      wCtx2.fillRect(x, 0, 32, 256);
    }
    wCtx2.fillStyle = '#fef08a';
    wCtx2.font = 'bold 48px sans-serif';
    wCtx2.fillText('=)', 105, 130);
    fillBase(cCtx, '#3b0764', 256);
  } else if (arch === 'red_run_corridor') {
    surfaceSound = 'concrete';
    surfaceNameAr = 'ممر طوارئ مبلل (اركض!)';
    floorRough = 0.36;
    fillBase(fCtx, '#2a0808');
    fillBase(fBCtx, '#707070');
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        fCtx.strokeStyle = '#7f1d1d';
        fCtx.lineWidth = 2;
        fCtx.strokeRect(x + 1, y + 1, 30, 30);
      }
    }
    fillBase(wCtx2, '#7f1d1d');
    fillBase(wBCtx2, '#808080');
    wCtx2.fillStyle = '#ef4444';
    wCtx2.fillRect(0, 110, 256, 12);
    wCtx2.fillStyle = '#fef08a';
    wCtx2.font = 'bold 24px monospace';
    wCtx2.fillText('RUN !', 90, 90);
    fillBase(cCtx, '#1c0505', 256);
  } else if (arch === 'greyscale_loop') {
    surfaceSound = 'concrete';
    surfaceNameAr = 'بلاط رمادي شاذ';
    floorRough = 0.55;
    fillBase(fCtx, '#3f3f46');
    fillBase(fBCtx, '#787878');
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        fCtx.fillStyle = (x / 32 + y / 32) % 2 === 0 ? '#52525b' : '#27272a';
        fCtx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    fillBase(wCtx2, '#e4e4e7');
    fillBase(wBCtx2, '#808080');
    for (let x = 0; x < 256; x += 32) {
      wCtx2.fillStyle = '#a1a1aa';
      wCtx2.fillRect(x, 0, 4, 256);
    }
    fillBase(cCtx, '#18181b', 256);
  } else if (arch === 'courtyard_windows') {
    surfaceSound = 'concrete';
    surfaceNameAr = 'إسمنت الفناء الخارجي';
    floorRough = 0.8;
    fillBase(fCtx, '#a8a29e');
    fillBase(fBCtx, '#757575');
    for (let y = 0; y < 256; y += 32) {
      fCtx.fillStyle = 'rgba(0,0,0,0.16)';
      fCtx.fillRect(0, y, 256, 2);
      fCtx.fillRect(y, 0, 2, 256);
    }
    fillBase(wCtx2, '#d6d3d1');
    fillBase(wBCtx2, '#808080');
    for (let wx = 14; wx < 245; wx += 48) {
      for (let wy = 20; wy < 230; wy += 60) {
        wCtx2.fillStyle = (wx + wy) % 96 === 0 ? '#fef08a' : '#0f172a';
        wCtx2.fillRect(wx, wy, 28, 42);
        wCtx2.strokeStyle = '#57534e';
        wCtx2.lineWidth = 2;
        wCtx2.strokeRect(wx, wy, 28, 42);
      }
    }
    fillBase(cCtx, '#0f172a', 256);
  } else {
    // mono_yellow_maze (Canonical Level 0 — clean damp mustard carpet + vertical arrow/chevron yellow wallpaper + cream baseboard + acoustic grid ceiling)
    const isRemodel = levelId === 'level_0_2';
    surfaceSound = 'carpet';
    surfaceNameAr = isRemodel ? 'أرضية الترميم الجديدة' : 'سجاد Level 0 الرطب';
    floorRough = isRemodel ? 0.45 : 0.94;
    wallRough = isRemodel ? 0.52 : 0.82;
    fillBase(fCtx, isRemodel ? '#94a3b8' : '#b79e49');
    fillBase(fBCtx, '#7e7e7e');
    for (let i = 0; i < 650; i += 1) {
      const rx = rnd() * 256;
      const ry = rnd() * 256;
      fCtx.fillStyle = isRemodel
        ? rnd() > 0.5
          ? 'rgba(255,255,255,0.08)'
          : 'rgba(15,23,42,0.08)'
        : rnd() > 0.5
        ? 'rgba(255,244,175,0.09)'
        : 'rgba(92,74,24,0.11)';
      fCtx.fillRect(rx, ry, 3, 2);
      fBCtx.fillStyle = rnd() > 0.5 ? '#969696' : '#646464';
      fBCtx.fillRect(rx, ry, 3, 2);
    }

    // Iconic Level 0 vertical chevron / dotted stripe wallpaper
    fillBase(wCtx2, isRemodel ? '#f1f5f9' : '#d8c56e');
    fillBase(wBCtx2, '#808080');
    if (isRemodel) {
      for (let x = 0; x < 256; x += 32) {
        wCtx2.fillStyle = '#e2e8f0';
        wCtx2.fillRect(x, 0, 8, 224);
      }
      wCtx2.fillStyle = '#334155';
      wCtx2.fillRect(0, 232, 256, 24);
    } else {
      for (let x = 0; x < 256; x += 32) {
        wCtx2.fillStyle = '#cbb65a';
        wCtx2.fillRect(x, 0, 10, 232);
        // Repeating vertical chevron arrows inside stripe
        wCtx2.fillStyle = '#c1ab4c';
        for (let y = 8; y < 224; y += 22) {
          wCtx2.beginPath();
          wCtx2.moveTo(x + 1, y + 6);
          wCtx2.lineTo(x + 5, y);
          wCtx2.lineTo(x + 9, y + 6);
          wCtx2.lineTo(x + 5, y + 11);
          wCtx2.closePath();
          wCtx2.fill();
          wCtx2.fillRect(x + 19, y + 3, 3, 10);
        }
      }
      // Clean cream/beige baseboard & top trim matching Images 4, 6, 8, 9
      wCtx2.fillStyle = '#e5dec4';
      wCtx2.fillRect(0, 234, 256, 22);
      wCtx2.fillStyle = 'rgba(0,0,0,0.14)';
      wCtx2.fillRect(0, 232, 256, 2);
    }

    // Crisp 60cm acoustic drop ceiling grid matching Images 4, 6, 8, 9
    fillBase(cCtx, isRemodel ? '#e2e8f0' : '#dbd4b2', 256);
    cCtx.lineWidth = 2;
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        cCtx.strokeStyle = isRemodel ? '#cbd5e1' : '#a89f78';
        cCtx.strokeRect(x, y, 32, 32);
      }
    }
  }

  const floorMap = regTex(fC, floorRep, floorRep, true);
  const floorBump = regTex(fB, floorRep, floorRep, false);
  const wallMap = regTex(wC2, wallRepX, 1, true);
  const wallBump = regTex(wB2, wallRepX, 1, false);
  const ceilMap = regTex(cC, 14, 14, true);

  const floorMat = regMat(
    new THREE.MeshStandardMaterial({
      map: floorMap,
      bumpMap: floorBump,
      bumpScale: 0.025,
      roughness: floorRough,
      metalness: floorMetal,
    })
  );

  const wallMat = regMat(
    new THREE.MeshStandardMaterial({
      map: wallMap,
      bumpMap: wallBump,
      bumpScale: 0.025,
      roughness: wallRough,
      metalness: wallMetal,
    })
  );

  const ceilingMat = regMat(
    new THREE.MeshStandardMaterial({
      map: ceilMap,
      roughness: 0.84,
      metalness: 0.04,
    })
  );

  const trimMat = regMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(
        arch === 'poolrooms_tiles'
          ? '#e2e8f0'
          : arch === 'mono_yellow_maze'
          ? '#dfd7bc'
          : '#3f3f46'
      ),
      roughness: 0.52,
      metalness: 0.16,
    })
  );

  const accentMat = regMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentHex),
      emissive: new THREE.Color(spec.accentHex),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.1,
    })
  );

  let waterMat: THREE.MeshStandardMaterial | undefined;
  if (spec.hasWaterFloor) {
    const [wtC, wtCtx] = makeCanvas(256);
    wtCtx.fillStyle = levelId === 'level_7' ? '#075985' : '#22d3ee';
    wtCtx.fillRect(0, 0, 256, 256);
    wtCtx.strokeStyle = 'rgba(224, 247, 255, 0.45)';
    wtCtx.lineWidth = 2.5;
    for (let i = 0; i < 16; i += 1) {
      wtCtx.beginPath();
      wtCtx.ellipse(rnd() * 256, rnd() * 256, 16 + rnd() * 20, 7 + rnd() * 10, 0, 0, Math.PI * 2);
      wtCtx.stroke();
    }
    const waterMap = regTex(wtC, 4, 4, true);
    waterMat = regMat(
      new THREE.MeshStandardMaterial({
        map: waterMap,
        color: levelId === 'level_7' ? 0x0284c7 : 0x67e8f9,
        emissive: new THREE.Color(levelId === 'level_7' ? '#082f49' : '#0891b2'),
        emissiveIntensity: 0.22,
        roughness: 0.12,
        metalness: 0.18,
        transparent: true,
        opacity: 0.72,
      })
    );
  }

  let partyBannerTex: THREE.CanvasTexture | undefined;
  if (arch === 'party_confetti_rooms' || levelId === 'level_1') {
    const [pbC, pbCtx] = makeCanvas(512);
    pbCtx.fillStyle = '#581c87';
    pbCtx.fillRect(0, 0, 512, 512);
    pbCtx.strokeStyle = '#facc15';
    pbCtx.lineWidth = 14;
    pbCtx.strokeRect(12, 12, 488, 488);
    pbCtx.fillStyle = '#fef08a';
    pbCtx.font = 'bold 58px sans-serif';
    pbCtx.textAlign = 'center';
    pbCtx.fillText('LEVEL FUN =)', 256, 210);
    pbCtx.fillStyle = '#f472b6';
    pbCtx.font = 'bold 34px sans-serif';
    pbCtx.fillText('COME PLAY FOREVER', 256, 305);
    partyBannerTex = regTex(pbC, 1, 1, true);
  }

  let bookshelfTex: THREE.CanvasTexture | undefined;
  if (arch === 'end_library' || levelId === 'level_manila') {
    const [bsC, bsCtx] = makeCanvas(256);
    bsCtx.fillStyle = '#271204';
    bsCtx.fillRect(0, 0, 256, 256);
    const cols = ['#7f1d1d', '#1e3a5f', '#14532d', '#78350f', '#581c87'];
    for (let s = 0; s < 4; s += 1) {
      const yb = (s + 1) * 62;
      bsCtx.fillStyle = '#110803';
      bsCtx.fillRect(6, s * 62 + 4, 244, 52);
      for (let x = 10; x < 236; x += 14) {
        bsCtx.fillStyle = cols[(x + s * 3) % cols.length];
        bsCtx.fillRect(x, yb - 46, 11, 42);
        bsCtx.fillStyle = '#fbbf24';
        bsCtx.fillRect(x + 2, yb - 36, 7, 3);
      }
      bsCtx.fillStyle = '#78350f';
      bsCtx.fillRect(0, yb - 6, 256, 8);
    }
    bookshelfTex = regTex(bsC, 1, 1, true);
  }

  let windowGridTex: THREE.CanvasTexture | undefined;
  if (arch === 'courtyard_windows') {
    const [wgC, wgCtx] = makeCanvas(256);
    wgCtx.fillStyle = '#0f172a';
    wgCtx.fillRect(0, 0, 256, 256);
    wgCtx.fillStyle = '#fef08a';
    wgCtx.fillRect(18, 18, 96, 96);
    wgCtx.fillRect(142, 142, 96, 96);
    windowGridTex = regTex(wgC, 2, 2, true);
  }

  let monitorScreenTex: THREE.CanvasTexture | undefined;
  if (arch === 'end_library' || arch === 'abandoned_cubicles' || levelId === 'level_you_cheated') {
    const [arC, arCtx] = makeCanvas(256);
    arCtx.fillStyle = levelId === 'level_you_cheated' ? '#1e062c' : '#052e16';
    arCtx.fillRect(0, 0, 256, 256);
    arCtx.fillStyle = levelId === 'level_you_cheated' ? '#d8b4fe' : '#4ade80';
    arCtx.font = 'bold 24px monospace';
    arCtx.textAlign = 'center';
    arCtx.fillText(
      arch === 'end_library'
        ? 'REALSURVIVAL.EXE'
        : levelId === 'level_you_cheated'
        ? 'CHEATER DETECTED'
        : 'M.E.G. TERMINAL',
      128,
      115
    );
    arCtx.fillStyle = '#facc15';
    arCtx.fillText('PRESS [E]', 128, 175);
    monitorScreenTex = regTex(arC, 1, 1, true);
  }

  return {
    floorMat,
    wallMat,
    ceilingMat,
    trimMat,
    accentMat,
    metalMat,
    woodMat,
    glassMat,
    waterMat,
    partyBannerTex,
    bookshelfTex,
    windowGridTex,
    monitorScreenTex,
    hazardStripeMat,
    surfaceSound,
    surfaceNameAr,
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
