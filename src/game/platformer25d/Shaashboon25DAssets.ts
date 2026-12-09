import * as THREE from 'three';
import { getSharedProceduralPbrMaps } from '../systems/graphicsConfig';
import {
  Checkpoint2DDef,
  Coin2DDef,
  Enemy2DDef,
  Hazard2DDef,
  MysteryBlock2DDef,
  Pipe2DDef,
  Platform2DDef,
  Prop2DDef,
} from '../types';
import { WorldTheme2D } from '../worlds/worldThemes';

export const WORLD_SCALE = 1 / 46; // 46px = 1 Three.js meter
export const PLAYER_HALF_W_PX = 18;
export const PLAYER_HALF_H_PX = 33;

export function pxTo3dX(px: number): number {
  return px * WORLD_SCALE;
}

export function pxTo3dY(py: number): number {
  return -py * WORLD_SCALE;
}

export function detectSoftwareWebGL25D(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_DEBUG_RENDERER_INFO');
    const str = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    return /SwiftShader|llvmpipe|Software/i.test(str);
  } catch {
    return true;
  }
}

export function makeSkyBackdropTexture(skyTop: string, skyBottom: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, skyTop);
    g.addColorStop(0.75, skyBottom);
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeMysteryBlockTexture(used = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = used ? '#64748b' : '#f59e0b';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = used ? '#475569' : '#fbbf24';
    ctx.fillRect(10, 10, 108, 108);
    ctx.strokeStyle = used ? '#334155' : '#92400e';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);

    // Corner rivets
    ctx.fillStyle = used ? '#94a3b8' : '#78350f';
    for (const [rx, ry] of [
      [18, 18],
      [110, 18],
      [18, 110],
      [110, 110],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = used ? '#cbd5e1' : '#ffffff';
    ctx.font = '900 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(used ? '✓' : '?', 64, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeBrickTexture(baseHex: string, rimHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = rimHex;
    ctx.lineWidth = 4;
    for (let y = 0; y < 128; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
      const offset = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = offset; x < 128; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 32);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export interface AssetTracker25D {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
}

export function buildPlatform3D(
  plat: Platform2DDef,
  theme: WorldTheme2D,
  tracker: AssetTracker25D,
  brickTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  const w3 = Math.max(0.4, plat.w * WORLD_SCALE);
  const h3 = Math.max(0.35, plat.h * WORLD_SCALE);
  const depth = plat.kind === 'ground' ? 3.2 : 1.7;

  const cx = (plat.x + plat.w / 2) * WORLD_SCALE;
  const cy = -(plat.y + plat.h / 2) * WORLD_SCALE;
  g.position.set(cx, cy, 0);

  if (plat.kind === 'bounce') {
    const baseMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 })
    );
    const padMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    const rimMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.4 })
    );
    const base = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3, h3 * 0.45, depth)), baseMat);
    base.position.y = -h3 * 0.25;
    base.receiveShadow = true;
    const spring = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(w3 * 0.36, w3 * 0.4, h3 * 0.3, 14)),
      rimMat
    );
    const top = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3 * 0.96, h3 * 0.36, depth * 0.94)), padMat);
    top.position.y = h3 * 0.28;
    top.castShadow = true;
    g.add(base, spring, top);
    return g;
  }

  if (plat.kind === 'ice') {
    const iceMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.18,
        roughness: 0.14,
        metalness: 0.22,
      })
    );
    const frostMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.25 })
    );
    const body = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3, h3, depth)), iceMat);
    body.castShadow = true;
    body.receiveShadow = true;
    const cap = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3 + 0.05, 0.14, depth + 0.06)), frostMat);
    cap.position.y = h3 / 2 - 0.06;
    g.add(body, cap);
    return g;
  }

  const pbrMaps = getSharedProceduralPbrMaps();

  if (plat.kind === 'brick' || plat.kind === 'moving') {
    const color =
      plat.accentColor ?? (plat.kind === 'moving' ? theme.accentNum : parseInt(theme.soilLight.replace('#', ''), 16));
    const mat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color,
        map: plat.kind === 'brick' ? brickTex : undefined,
        bumpMap: pbrMaps.bumpMap,
        bumpScale: 0.035,
        roughnessMap: pbrMaps.roughnessMap,
        roughness: 0.58,
        metalness: plat.kind === 'moving' ? 0.35 : 0.08,
      })
    );
    const body = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3, h3, depth)), mat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    if (plat.kind === 'moving') {
      const stripMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: theme.accentNum,
          emissive: theme.accentNum,
          emissiveIntensity: 0.65,
        })
      );
      const strip = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3 * 0.9, 0.1, depth + 0.06)), stripMat);
      strip.position.y = 0;
      g.add(strip);
    }
    return g;
  }

  // 'ground' or 'ledge': layered soil body + overhang grass/snow/sand cap!
  const soilMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: theme.soilDark,
      bumpMap: pbrMaps.bumpMap,
      bumpScale: 0.045,
      roughnessMap: pbrMaps.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const capMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: plat.accentColor ?? theme.grassTop,
      bumpMap: pbrMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.52,
      metalness: 0.06,
    })
  );
  const rimMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: theme.grassRim,
      roughness: 0.62,
    })
  );

  const soilH = Math.max(0.2, h3 - 0.18);
  const soilMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3, soilH, depth)), soilMat);
  soilMesh.position.y = -0.09;
  soilMesh.receiveShadow = true;
  soilMesh.castShadow = plat.kind === 'ledge';

  const capMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3 + 0.08, 0.22, depth + 0.12)), capMat);
  capMesh.position.y = h3 / 2 - 0.09;
  capMesh.receiveShadow = true;
  capMesh.castShadow = true;

  const rimMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3 + 0.06, 0.09, depth + 0.1)), rimMat);
  rimMesh.position.y = h3 / 2 - 0.22;

  g.add(soilMesh, capMesh, rimMesh);
  return g;
}

export function buildPipe3D(pipe: Pipe2DDef, tracker: AssetTracker25D): THREE.Group {
  const g = new THREE.Group();
  const h3 = Math.max(0.8, pipe.height * WORLD_SCALE);
  const bodyColor = pipe.isLauncher ? 0xf59e0b : 0x16a34a;
  const lipColor = pipe.isLauncher ? 0xfef08a : 0x4ade80;

  const bodyMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.34, metalness: 0.28 })
  );
  const lipMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: lipColor,
      emissive: pipe.isLauncher ? 0xf59e0b : 0x000000,
      emissiveIntensity: pipe.isLauncher ? 0.35 : 0,
      roughness: 0.25,
      metalness: 0.35,
    })
  );
  const holeMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0x020617 }));

  const shaft = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.58, 0.58, h3 - 0.32, 18)), bodyMat);
  shaft.position.y = (h3 - 0.32) / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  const lip = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.7, 0.7, 0.36, 18)), lipMat);
  lip.position.y = h3 - 0.18;
  lip.castShadow = true;

  const hole = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 0.04, 16)), holeMat);
  hole.position.y = h3 + 0.005;

  g.add(shaft, lip, hole);

  if (pipe.isLauncher) {
    const ringMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    const ring = new THREE.Mesh(tracker.trackGeo(new THREE.RingGeometry(0.55, 0.68, 20)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = h3 + 0.08;
    g.add(ring);
  }

  g.position.set(pxTo3dX(pipe.x), pxTo3dY(pipe.bottomY), 0);
  return g;
}

export function buildMysteryBlock3D(
  block: MysteryBlock2DDef,
  tracker: AssetTracker25D,
  tex: THREE.CanvasTexture
): THREE.Mesh {
  const mat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.25 })
  );
  const mesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.92, 0.92, 0.92)), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(pxTo3dX(block.x), pxTo3dY(block.y), 0);
  return mesh;
}

export function buildCoin3D(coin: Coin2DDef, tracker: AssetTracker25D): THREE.Mesh {
  if (coin.isSecret) {
    const gemMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.15,
        metalness: 0.6,
      })
    );
    const gem = new THREE.Mesh(tracker.trackGeo(new THREE.OctahedronGeometry(0.36, 0)), gemMat);
    gem.position.set(pxTo3dX(coin.x), pxTo3dY(coin.y), 0);
    return gem;
  }

  const goldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.3,
      roughness: 0.22,
      metalness: 0.78,
    })
  );
  const disc = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14)), goldMat);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(pxTo3dX(coin.x), pxTo3dY(coin.y), 0);
  return disc;
}

export function buildHazard3D(
  hazard: Hazard2DDef,
  theme: WorldTheme2D,
  tracker: AssetTracker25D
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(pxTo3dX(hazard.x), pxTo3dY(hazard.y), 0);

  if (hazard.kind === 'spikes') {
    const wPx = hazard.w ?? 72;
    const count = Math.max(2, Math.round(wPx / 24));
    const totalW = wPx * WORLD_SCALE;
    const step = totalW / count;
    const spikeMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.78 })
    );
    const coneGeo = tracker.trackGeo(new THREE.ConeGeometry(step * 0.42, 0.55, 6));
    for (let i = 0; i < count; i++) {
      const cone = new THREE.Mesh(coneGeo, spikeMat);
      cone.position.set(-totalW / 2 + step * (i + 0.5), 0.27, 0);
      cone.castShadow = true;
      g.add(cone);
    }
    return g;
  }

  if (hazard.kind === 'spinning_blade') {
    const discMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.85 })
    );
    const hubMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.45 })
    );
    const disc = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 12)), discMat);
    disc.rotation.x = Math.PI / 2;
    const teeth = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(0.55, 0.08, 6, 12)), discMat);
    const hub = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.2, 10, 8)), hubMat);
    g.position.y += 0.22;
    g.add(disc, teeth, hub);
    return g;
  }

  // lava_pool
  const w3 = (hazard.w ?? 160) * WORLD_SCALE;
  const lavaMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: theme.hazardColor,
      emissive: theme.hazardColor,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  const pool = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(w3, 0.34, 2.8)), lavaMat);
  pool.position.y = -0.08;
  g.add(pool);
  return g;
}

export function buildCheckpoint3D(
  cp: Checkpoint2DDef,
  tracker: AssetTracker25D
): { group: THREE.Group; banner: THREE.Mesh; mat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.position.set(pxTo3dX(cp.x), pxTo3dY(cp.y), -0.35);

  const poleMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.3 })
  );
  const pole = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 10)), poleMat);
  pole.position.y = 1.1;
  pole.castShadow = true;

  const finial = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.14, 10, 8)), poleMat);
  finial.position.y = 2.25;

  const bannerMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0x9f1239,
      emissiveIntensity: 0.25,
      roughness: 0.45,
    })
  );
  const banner = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.85, 0.5, 0.08)), bannerMat);
  banner.position.set(0.45, 1.35, 0);

  group.add(pole, finial, banner);
  return { group, banner, mat: bannerMat };
}

export function buildBiomeProp3D(
  prop: Prop2DDef,
  theme: WorldTheme2D,
  tracker: AssetTracker25D
): THREE.Group {
  const g = new THREE.Group();
  const s = prop.scale ?? 1;
  // Place props cleanly behind the main play lane (z = -1.15) for rich 2.5D parallax depth without obstructing hitbox!
  g.position.set(pxTo3dX(prop.x), pxTo3dY(prop.y), -1.15);
  g.scale.setScalar(s);

  if (prop.kind === 'tree') {
    const trunkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    const leafMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: theme.hillColor, roughness: 0.65 }));
    const trunk = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 1.5, 8)), trunkMat);
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    const crown1 = new THREE.Mesh(tracker.trackGeo(new THREE.DodecahedronGeometry(0.85, 0)), leafMat);
    crown1.position.y = 1.95;
    crown1.castShadow = true;
    const crown2 = new THREE.Mesh(tracker.trackGeo(new THREE.DodecahedronGeometry(0.58, 0)), leafMat);
    crown2.position.set(0.35, 2.45, 0.1);
    g.add(trunk, crown1, crown2);
  } else if (prop.kind === 'bush') {
    const leafMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: theme.hillColor, roughness: 0.7 }));
    const b1 = new THREE.Mesh(tracker.trackGeo(new THREE.DodecahedronGeometry(0.48, 0)), leafMat);
    b1.position.y = 0.35;
    const b2 = new THREE.Mesh(tracker.trackGeo(new THREE.DodecahedronGeometry(0.34, 0)), leafMat);
    b2.position.set(0.38, 0.26, 0);
    g.add(b1, b2);
  } else if (prop.kind === 'flower') {
    const stemMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 }));
    const petalMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: theme.accentNum, emissive: theme.accentNum, emissiveIntensity: 0.25 })
    );
    const stem = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6)), stemMat);
    stem.position.y = 0.21;
    const head = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.16, 8, 6)), petalMat);
    head.position.y = 0.46;
    g.add(stem, head);
  } else if (prop.kind === 'crystal') {
    const cryMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: theme.accentNum,
        emissive: theme.accentNum,
        emissiveIntensity: 0.45,
        roughness: 0.18,
        metalness: 0.4,
      })
    );
    const c1 = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.28, 1.15, 5)), cryMat);
    c1.position.y = 0.55;
    const c2 = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.18, 0.78, 5)), cryMat);
    c2.position.set(0.26, 0.36, 0.12);
    c2.rotation.z = -0.35;
    g.add(c1, c2);
  } else if (prop.kind === 'cactus') {
    const cMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 }));
    const body = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.2, 0.22, 1.4, 8)), cMat);
    body.position.y = 0.7;
    const armL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.45, 0.18, 0.18)), cMat);
    armL.position.set(-0.26, 0.85, 0);
    const armLUp = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 6)), cMat);
    armLUp.position.set(-0.44, 1.08, 0);
    g.add(body, armL, armLUp);
  } else {
    // torch
    const stickMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.8 }));
    const flameMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 1.2 })
    );
    const post = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 8)), stickMat);
    post.position.y = 0.55;
    const flame = new THREE.Mesh(tracker.trackGeo(new THREE.OctahedronGeometry(0.2, 0)), flameMat);
    flame.position.y = 1.22;
    g.add(post, flame);
  }
  return g;
}

export function buildGoalShrine3D(
  goal: { x: number; y: number },
  tracker: AssetTracker25D
): { group: THREE.Group; star: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(pxTo3dX(goal.x), pxTo3dY(goal.y), 0);

  const stoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.45 })
  );
  const goldMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.82,
    })
  );

  const pillarGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 3.0, 12));
  const pL = new THREE.Mesh(pillarGeo, stoneMat);
  pL.position.set(-1.1, 1.5, 0);
  pL.castShadow = true;
  const pR = new THREE.Mesh(pillarGeo, stoneMat);
  pR.position.set(1.1, 1.5, 0);
  pR.castShadow = true;

  const arch = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.7, 0.42, 0.55)), goldMat);
  arch.position.set(0, 3.08, 0);
  arch.castShadow = true;

  const star = new THREE.Mesh(tracker.trackGeo(new THREE.OctahedronGeometry(0.52, 0)), goldMat);
  star.position.set(0, 1.85, 0);

  group.add(pL, pR, arch, star);
  return { group, star };
}

export interface EnemyRig3D {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  body: THREE.Object3D;
  headGroup: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftWingPivot?: THREE.Group;
  rightWingPivot?: THREE.Group;
  spikeShell?: THREE.Group;
  crown?: THREE.Mesh;
  isFlying: boolean;
  isBoss: boolean;
  scale: number;
}

export function buildEnemy3D(def: Enemy2DDef, tracker: AssetTracker25D): EnemyRig3D {
  const group = new THREE.Group();
  const isBoss = Boolean(def.isBoss);
  const isFlying = def.kind === 'sky_pepper';
  const scale = isBoss ? 2.15 : 1.0;

  const colorMap: Record<Enemy2DDef['kind'], number> = {
    chili_patrol: 0xef4444,
    spike_roller: 0x7c3aed,
    sky_pepper: 0xf97316,
    shadow_chaser: 0x1e293b,
  };
  const armorColorMap: Record<Enemy2DDef['kind'], number> = {
    chili_patrol: 0x7f1d1d,
    spike_roller: 0x4c1d95,
    sky_pepper: 0x9a3412,
    shadow_chaser: 0x090d16,
  };

  const baseColor = isBoss ? 0xb91c1c : colorMap[def.kind];
  const armorColor = isBoss ? 0x450a0a : armorColorMap[def.kind];

  const bodyMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: isBoss ? 0x450a0a : def.kind === 'shadow_chaser' ? 0x312e81 : 0x000000,
      emissiveIntensity: isBoss ? 0.35 : 0.2,
      roughness: 0.4,
      metalness: def.kind === 'spike_roller' ? 0.55 : 0.18,
    })
  );
  const armorMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.5, metalness: 0.42 })
  );
  const steelMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.78 })
  );
  const eyeColor = def.kind === 'shadow_chaser' ? 0x38bdf8 : 0xfef08a;
  const eyeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: eyeColor,
      emissive: eyeColor,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );

  // Soft ground shadow disc (kept directly on y=0.02 for grounded enemies)
  if (!isFlying) {
    const shMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.32 })
    );
    const sh = new THREE.Mesh(tracker.trackGeo(new THREE.CircleGeometry(0.46 * scale, 14)), shMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    group.add(sh);
  }

  // Body Assembly (feet rest cleanly at y = 0!)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = (isFlying ? 0.25 : 0.56) * scale;
  group.add(bodyGroup);

  const torsoGeo =
    def.kind === 'spike_roller'
      ? tracker.trackGeo(new THREE.DodecahedronGeometry(0.36 * scale, 0))
      : tracker.trackGeo(new THREE.CapsuleGeometry(0.28 * scale, 0.26 * scale, 6, 12));
  const body = new THREE.Mesh(torsoGeo, bodyMat);
  body.castShadow = true;
  bodyGroup.add(body);

  // Armored chest belt & back carapace
  const chestPlate = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.54 * scale, 0.22 * scale, 0.52 * scale)),
    armorMat
  );
  chestPlate.position.y = -0.04 * scale;
  bodyGroup.add(chestPlate);

  let spikeShell: THREE.Group | undefined;
  if (def.kind === 'spike_roller' || isBoss) {
    spikeShell = new THREE.Group();
    const spikeGeo = tracker.trackGeo(new THREE.ConeGeometry(0.08 * scale, 0.24 * scale, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.Mesh(spikeGeo, steelMat);
      sp.position.set(Math.sin(a) * 0.34 * scale, Math.cos(a) * 0.32 * scale, -0.1 * scale);
      sp.rotation.z = -a;
      spikeShell.add(sp);
    }
    bodyGroup.add(spikeShell);
  }

  // Articulated Head + Scowl Brow + Horns + Jaw
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.44 * scale, 0.04 * scale);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.56 * scale, 0.46 * scale, 0.52 * scale)),
    bodyMat
  );
  cranium.castShadow = true;
  headGroup.add(cranium);

  const brow = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.58 * scale, 0.09 * scale, 0.12 * scale)),
    armorMat
  );
  brow.position.set(0, 0.14 * scale, 0.25 * scale);
  headGroup.add(brow);

  const eyeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.14 * scale, 0.11 * scale, 0.06 * scale));
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.14 * scale, 0.05 * scale, 0.26 * scale);
  eyeL.rotation.z = -0.14;
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.14 * scale, 0.05 * scale, 0.26 * scale);
  eyeR.rotation.z = 0.14;
  headGroup.add(eyeL, eyeR);

  // Curved Horns / Spikes on top of head
  const hornGeo = tracker.trackGeo(new THREE.ConeGeometry(0.08 * scale, 0.26 * scale, 6));
  const hornL = new THREE.Mesh(hornGeo, steelMat);
  hornL.position.set(-0.18 * scale, 0.32 * scale, 0);
  hornL.rotation.z = 0.25;
  const hornR = new THREE.Mesh(hornGeo, steelMat);
  hornR.position.set(0.18 * scale, 0.32 * scale, 0);
  hornR.rotation.z = -0.25;
  headGroup.add(hornL, hornR);

  // Articulated Legs resting squarely on y = 0 when bodyGroup is at 0.56 * scale
  const makeLeg = (xOff: number): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(xOff * scale, -0.18 * scale, 0);
    const thigh = new THREE.Mesh(
      tracker.trackGeo(new THREE.CapsuleGeometry(0.085 * scale, 0.18 * scale, 4, 8)),
      armorMat
    );
    thigh.position.y = -0.15 * scale;
    const foot = new THREE.Mesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.18 * scale, 0.11 * scale, 0.26 * scale)),
      steelMat
    );
    foot.position.set(0, -0.32 * scale, 0.05 * scale);
    hip.add(thigh, foot);
    return hip;
  };
  const leftLegPivot = makeLeg(-0.18);
  const rightLegPivot = makeLeg(0.18);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // Articulated Arms + Claws
  const makeArm = (xOff: number): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOff * scale, 0.14 * scale, 0.02 * scale);
    const armMesh = new THREE.Mesh(
      tracker.trackGeo(new THREE.CapsuleGeometry(0.075 * scale, 0.22 * scale, 4, 8)),
      bodyMat
    );
    armMesh.position.y = -0.16 * scale;
    const claw = new THREE.Mesh(
      tracker.trackGeo(new THREE.ConeGeometry(0.08 * scale, 0.18 * scale, 5)),
      steelMat
    );
    claw.position.set(0, -0.34 * scale, 0.06 * scale);
    claw.rotation.x = 0.7;
    shoulder.add(armMesh, claw);
    return shoulder;
  };
  const leftArmPivot = makeArm(-0.36);
  const rightArmPivot = makeArm(0.36);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  // Articulated Wings for sky_pepper flyers
  let leftWingPivot: THREE.Group | undefined;
  let rightWingPivot: THREE.Group | undefined;
  if (isFlying) {
    const wingMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xea580c,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      })
    );
    const buildWing = (dir: -1 | 1): THREE.Group => {
      const p = new THREE.Group();
      p.position.set(dir * 0.26 * scale, 0.18 * scale, -0.1 * scale);
      const blade = new THREE.Mesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.62 * scale, 0.08 * scale, 0.34 * scale)),
        wingMat
      );
      blade.position.x = dir * 0.32 * scale;
      const tip = new THREE.Mesh(
        tracker.trackGeo(new THREE.ConeGeometry(0.16 * scale, 0.36 * scale, 4)),
        armorMat
      );
      tip.rotation.z = -dir * (Math.PI / 2);
      tip.position.set(dir * 0.72 * scale, 0, 0);
      p.add(blade, tip);
      return p;
    };
    leftWingPivot = buildWing(-1);
    rightWingPivot = buildWing(1);
    bodyGroup.add(leftWingPivot, rightWingPivot);
  }

  let crown: THREE.Mesh | undefined;
  if (isBoss) {
    const crownMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.22,
      })
    );
    crown = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.28 * scale, 0.32 * scale, 5)), crownMat);
    crown.position.set(0, 0.42 * scale, 0);
    headGroup.add(crown);
  }

  group.position.set(pxTo3dX(def.x), pxTo3dY(def.y), 0);
  return {
    group,
    bodyGroup,
    body,
    headGroup,
    eyeL,
    eyeR,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    leftWingPivot,
    rightWingPivot,
    spikeShell,
    crown,
    isFlying,
    isBoss,
    scale,
  };
}

export function animateEnemyRig3D(
  rig: EnemyRig3D,
  dt: number,
  phase: number,
  hitFlash: number
): void {
  const s = Math.sin(phase * 1.45);
  const c = Math.cos(phase * 1.45);

  if (rig.isFlying) {
    const flap = Math.sin(phase * 2.8) * 0.65;
    if (rig.leftWingPivot) rig.leftWingPivot.rotation.z = flap;
    if (rig.rightWingPivot) rig.rightWingPivot.rotation.z = -flap;
    rig.leftLegPivot.rotation.x = 0.45 + s * 0.15;
    rig.rightLegPivot.rotation.x = 0.45 - s * 0.15;
    rig.leftArmPivot.rotation.x = -0.35 + s * 0.2;
    rig.rightArmPivot.rotation.x = -0.35 - s * 0.2;
  } else {
    rig.leftLegPivot.rotation.x = s * 0.68;
    rig.rightLegPivot.rotation.x = -s * 0.68;
    rig.leftArmPivot.rotation.x = -0.45 - s * 0.45;
    rig.rightArmPivot.rotation.x = -0.45 + s * 0.45;
    rig.bodyGroup.position.y = (0.56 + Math.abs(c) * 0.04) * rig.scale;
  }

  rig.headGroup.rotation.y = Math.sin(phase * 0.8) * 0.12;
  if (rig.spikeShell) {
    rig.spikeShell.rotation.z += dt * 4.2;
  }
  if (rig.crown) {
    rig.crown.rotation.y += dt * 2.4;
  }

  rig.bodyGroup.scale.setScalar(hitFlash > 0 ? 1.08 : 1.0);
}
