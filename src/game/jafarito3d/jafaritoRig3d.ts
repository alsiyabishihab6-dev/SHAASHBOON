import * as THREE from 'three';
import { isConstrainedMobileGpu } from '../systems/webglSupport';
import { JafaritoAnimName } from '../types';

interface TentacleChain {
  name: string;
  hip: THREE.Bone;
  knee: THREE.Bone;
  tip: THREE.Bone;
  baseYaw: number;
  hipRestRot: THREE.Euler;
  kneeRestRot: THREE.Euler;
  phaseOffset: number;
}

export interface JafaritoRigController {
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  skinnedMesh: THREE.SkinnedMesh;
  setAnimation: (anim: JafaritoAnimName) => void;
  setTurning: (deltaYawRad: number) => void;
  setSpeaking: (speaking: boolean) => void;
  lookAtWorld: (worldPos: THREE.Vector3) => void;
  update: (dt: number, elapsed: number, moveSpeed: number) => void;
  dispose: () => void;
}

const HEAD_RX = 0.34;
const HEAD_RY = 0.37;
const HEAD_RZ = 0.34;

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Exact analytic cranium displacement (shared by the head mesh AND hair clamping)
 * so every scalp vertex and hair curl sits 100% OUTSIDE the skull surface with zero penetration.
 */
function evalCraniumSculptZ(nx: number, vRatio: number, nz: number): number {
  // Heavy brow swell above the central eye
  const browRidge =
    vRatio > 0.25 && vRatio < 0.375 && nz > 0.32
      ? Math.sin(((vRatio - 0.25) / 0.125) * Math.PI) * (nz - 0.32) * 0.068
      : 0;

  // Diamond/almond eye socket cavity carved cleanly into the center clay face
  const diamondDist = Math.abs(nx) / 0.5 + Math.abs(vRatio - 0.435) / 0.092;
  const eyeMask =
    nz > 0.46 && diamondDist < 1.0 ? Math.pow(1.0 - diamondDist, 1.35) * (nz - 0.46) : 0;
  const socketRecess = -0.21 * eyeMask;

  // Sculpted cheekbones flanking the eye socket
  const cheekSwell =
    vRatio > 0.45 && vRatio < 0.64 && nz > 0.14 && Math.abs(nx) > 0.34 && Math.abs(nx) < 0.86
      ? 0.028 * Math.sin(((vRatio - 0.45) / 0.19) * Math.PI)
      : 0;

  // Upper torn-lip snout ledge protruding forward above the mouth cleft
  const upperSnout =
    vRatio > 0.53 && vRatio < 0.625 && nz > 0.24
      ? Math.sin(((vRatio - 0.53) / 0.095) * Math.PI) * Math.pow(nz - 0.24, 0.85) * 0.135
      : 0;

  // Deep recessed mouth slit carved horizontally across lower face (sealed from behind!)
  const mouthMask =
    vRatio > 0.59 && vRatio < 0.72 && nz > 0.42 && Math.abs(nx) < 0.68
      ? Math.sin(((vRatio - 0.59) / 0.13) * Math.PI) *
        Math.cos((nx / 0.68) * (Math.PI * 0.5)) *
        (nz - 0.42)
      : 0;
  const mouthRecess = -0.14 * mouthMask;

  // Rounded lower chin protrusion tucked neatly to the neck below
  const chinProtrude =
    vRatio >= 0.70 && vRatio < 0.85 && nz > 0.2
      ? Math.sin(((vRatio - 0.70) / 0.15) * Math.PI) * (nz - 0.2) * 0.085
      : 0;

  const throatTuck = vRatio >= 0.85 && nz > 0.1 ? -0.04 * (nz - 0.1) : 0;

  return browRidge + socketRecess + cheekSwell + upperSnout + mouthRecess + chinProtrude + throatTuck;
}

/**
 * Evaluates the exact outer cranium surface point in headBone local space along direction (dx, dy, dz).
 */
function getCraniumSurfacePoint(dir: THREE.Vector3, outOffset = 0): THREE.Vector3 {
  const n = dir.clone().normalize();
  const vRatio = Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)) / Math.PI;
  const zOffset = evalCraniumSculptZ(n.x, vRatio, n.z);

  const sx = n.x * HEAD_RX * (1 - 0.045 * vRatio);
  const sy = n.y * HEAD_RY;
  const sz = n.z * HEAD_RZ + zOffset;

  const base = new THREE.Vector3(sx, sy, sz);
  if (outOffset !== 0) {
    base.addScaledVector(n, outOffset);
  }
  return base;
}

/**
 * Pushes any point strictly OUTSIDE the cranium surface by at least `minClearance`.
 * Mathematically guarantees zero hair vertices ever sit inside or pierce through the skull.
 */
function clampOutsideCranium(p: THREE.Vector3, minClearance: number): THREE.Vector3 {
  const len = p.length();
  if (len < 1e-5) {
    return new THREE.Vector3(0, HEAD_RY + minClearance, 0);
  }
  const dir = p.clone().divideScalar(len);
  const surface = getCraniumSurfacePoint(dir, minClearance);
  const minR = surface.length();
  if (len < minR) {
    return dir.multiplyScalar(minR);
  }
  return p;
}

interface ProceduralPbrTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * 1024x1024 weathered clay head diffuse + bump + roughness maps aligned precisely to:
 * - u = 0.50 (x = 512): exact FRONT center (+Z)
 * - u = 0.25 (x = 256): character LEFT temple (+X)
 * - u = 0.75 (x = 768): character RIGHT temple (-X) — vertical black/crimson gouge + gray scar!
 * - u = 0.00 / 1.00: exact BACK center (-Z) hidden cleanly beneath curly hair & upper neck
 */
function createClayHeadTextures(): ProceduralPbrTextures {
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  // Terracotta / weathered clay skin tone matching 1796663310190.jpg
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#966141');
  grad.addColorStop(0.28, '#c68860');
  grad.addColorStop(0.55, '#ad6b47');
  grad.addColorStop(0.75, '#723523');
  grad.addColorStop(1, '#310507');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(4109);

  // Fine clay grains & pitted skin pores across entire skull
  for (let i = 0; i < 3000; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 0.9 + rnd() * 5.8;
    const dark = rnd() > 0.44;
    ctx.fillStyle = dark ? 'rgba(38, 15, 8, 0.25)' : 'rgba(238, 190, 148, 0.17)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = dark ? 'rgba(48, 48, 48, 0.48)' : 'rgba(204, 204, 204, 0.32)';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bctx.fill();
  }

  // Organic dry-clay fissures across face, cheeks, and back skull
  for (let i = 0; i < 125; i++) {
    let cx = rnd() * size;
    let cy = 90 + rnd() * 820;
    ctx.strokeStyle = 'rgba(24, 7, 4, 0.38)';
    ctx.lineWidth = 1.0 + rnd() * 2.0;
    bctx.strokeStyle = 'rgba(18, 18, 18, 0.72)';
    bctx.lineWidth = ctx.lineWidth + 1.4;

    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    const steps = 3 + Math.floor(rnd() * 5);
    for (let s = 0; s < steps; s++) {
      cx += (rnd() - 0.5) * 58;
      cy += (rnd() - 0.5) * 48;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();
  }

  // Heavy coagulated blood splatters across lower cheeks, chin, nape & back neck drips
  for (let i = 0; i < 480; i++) {
    const x = rnd() * size;
    const y = 590 + rnd() * 410;
    const r = 1.6 + rnd() * 15;
    const red = 82 + Math.floor(rnd() * 88);
    ctx.fillStyle = `rgba(${red}, 4, 6, ${0.46 + rnd() * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (i % 3 === 0) {
      const dripLen = 18 + rnd() * 56;
      ctx.fillRect(x - r * 0.18, y, r * 0.36, dripLen);
      rctx.fillStyle = 'rgba(22, 22, 22, 0.85)';
      rctx.fillRect(x - r * 0.18, y, r * 0.36, dripLen);
    }

    rctx.fillStyle = 'rgba(24, 24, 24, 0.82)';
    rctx.beginPath();
    rctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
    rctx.fill();
  }

  const drawDeepScar = (pts: Array<[number, number]>, width: number, dripBlood = false) => {
    ctx.strokeStyle = '#120303';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    bctx.strokeStyle = '#030303';
    bctx.lineWidth = width + 7;
    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';
    bctx.beginPath();
    bctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) bctx.lineTo(pts[i][0], pts[i][1]);
    bctx.stroke();

    if (dripBlood) {
      ctx.strokeStyle = 'rgba(130, 7, 11, 0.85)';
      ctx.lineWidth = width * 0.56;
      ctx.stroke();
      rctx.strokeStyle = '#161616';
      rctx.lineWidth = width * 0.72;
      rctx.beginPath();
      rctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) rctx.lineTo(pts[i][0], pts[i][1]);
      rctx.stroke();
    }
  };

  // FRONT (x = 512): Deep iconic Y-crack rising from central diamond eye socket apex
  drawDeepScar(
    [
      [512, 362],
      [512, 232],
      [428, 128],
    ],
    11
  );
  drawDeepScar(
    [
      [512, 232],
      [596, 130],
    ],
    11
  );
  // Subtle blood crack descending below eye toward upper snout
  drawDeepScar(
    [
      [512, 514],
      [512, 574],
    ],
    8,
    true
  );

  // RIGHT SIDE (character right temple -> u around 0.70..0.77 => x = 720..790):
  // Pale necrotic gray scar patch + vertical crusty black/crimson gouge matching RIGHT SIDE panel
  ctx.fillStyle = 'rgba(182, 180, 173, 0.72)';
  ctx.beginPath();
  ctx.ellipse(760, 388, 32, 46, -0.2, 0, Math.PI * 2);
  ctx.fill();
  drawDeepScar(
    [
      [728, 224],
      [738, 355],
      [725, 492],
      [736, 566],
    ],
    16,
    true
  );
  drawDeepScar(
    [
      [764, 286],
      [768, 434],
    ],
    9,
    true
  );

  // LEFT SIDE (character left temple -> u around 0.25 => x = 256): weathered crease + blood specks
  drawDeepScar(
    [
      [252, 300],
      [268, 424],
      [256, 526],
    ],
    7,
    true
  );

  // BACK OCCIPUT (near u = 0 & u = 1): dark blood trickles running from under the hairline
  drawDeepScar(
    [
      [34, 520],
      [42, 690],
      [30, 840],
    ],
    9,
    true
  );
  drawDeepScar(
    [
      [982, 515],
      [976, 700],
      [990, 860],
    ],
    9,
    true
  );

  // Deep diamond eye socket shadow lining centered cleanly at (512, 446)
  const sockGrad = ctx.createRadialGradient(512, 446, 38, 512, 446, 152);
  sockGrad.addColorStop(0, 'rgba(10, 1, 1, 0.98)');
  sockGrad.addColorStop(0.65, 'rgba(32, 4, 4, 0.88)');
  sockGrad.addColorStop(1, 'rgba(90, 38, 24, 0)');
  ctx.fillStyle = sockGrad;
  ctx.beginPath();
  ctx.moveTo(352, 446);
  ctx.lineTo(512, 342);
  ctx.lineTo(672, 446);
  ctx.lineTo(512, 542);
  ctx.closePath();
  ctx.fill();

  // Deep black-crimson mouth cleft shadow centered at (512, 650)
  ctx.fillStyle = '#180001';
  ctx.beginPath();
  ctx.ellipse(512, 650, 210, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

function createBloodyFleshTextures(): ProceduralPbrTextures {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#62090b');
  baseGrad.addColorStop(0.55, '#480406');
  baseGrad.addColorStop(1, '#220002');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#2e2e2e';
  rctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(9921);
  for (let i = 0; i < 720; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const w = 1.1 + rnd() * 6.8;
    const h = 36 + rnd() * 200;
    const mode = rnd();
    ctx.fillStyle =
      mode > 0.64
        ? 'rgba(212, 20, 28, 0.76)'
        : mode > 0.28
        ? 'rgba(18, 1, 3, 0.78)'
        : 'rgba(178, 100, 76, 0.34)';
    ctx.fillRect(x, y, w, h);

    bctx.fillStyle = mode > 0.64 ? 'rgba(232,232,232,0.56)' : 'rgba(20,20,20,0.56)';
    bctx.fillRect(x, y, w, h);

    rctx.fillStyle = mode > 0.64 ? 'rgba(16,16,16,0.9)' : 'rgba(130,130,130,0.45)';
    rctx.fillRect(x, y, w, h);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

function createCentralEyeTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep arterial bloodshot sclera
  const sclera = ctx.createRadialGradient(256, 256, 68, 256, 256, 256);
  sclera.addColorStop(0, '#d9484a');
  sclera.addColorStop(0.42, '#a31319');
  sclera.addColorStop(1, '#2c0204');
  ctx.fillStyle = sclera;
  ctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(774);
  for (let i = 0; i < 140; i++) {
    const ang = rnd() * Math.PI * 2;
    ctx.strokeStyle = `rgba(240, 26, 40, ${0.44 + rnd() * 0.5})`;
    ctx.lineWidth = 1.4 + rnd() * 3.2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(ang) * 80, 256 + Math.sin(ang) * 80);
    const midR = 152 + rnd() * 32;
    ctx.quadraticCurveTo(
      256 + Math.cos(ang + (rnd() - 0.5) * 0.3) * midR,
      256 + Math.sin(ang + (rnd() - 0.5) * 0.3) * midR,
      256 + Math.cos(ang + 0.14) * 248,
      256 + Math.sin(ang + 0.14) * 248
    );
    ctx.stroke();
  }

  // Pale icy-silver striated iris ring + crimson limbal ring + razor black pupil
  const iris = ctx.createRadialGradient(256, 256, 14, 256, 256, 118);
  iris.addColorStop(0, '#020000');
  iris.addColorStop(0.25, '#070102');
  iris.addColorStop(0.3, '#cad4db');
  iris.addColorStop(0.47, '#eef2f5');
  iris.addColorStop(0.57, '#ff1f3c');
  iris.addColorStop(0.84, '#8d0511');
  iris.addColorStop(1, '#160001');
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(256, 256, 118, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 84; i++) {
    const ang = (i / 84) * Math.PI * 2 + rnd() * 0.04;
    ctx.strokeStyle = 'rgba(255, 210, 210, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(ang) * 48, 256 + Math.sin(ang) * 48);
    ctx.lineTo(256 + Math.cos(ang) * 108, 256 + Math.sin(ang) * 108);
    ctx.stroke();
  }

  // Sharp wet specular catchlights
  ctx.fillStyle = 'rgba(255, 254, 254, 0.98)';
  ctx.beginPath();
  ctx.arc(286, 224, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 225, 225, 0.68)';
  ctx.beginPath();
  ctx.arc(230, 288, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates blood-stained curved ivory fang geometry with blood-red gum base -> pale sharp tip.
 */
function createStainedFangGeometry(seed: number, length: number, radius: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(radius, length, 8, 5);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const rnd = makeSeededRand(seed);
  const curveZ = 0.012 + rnd() * 0.01;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Normalize y from -length/2 (base) to +length/2 (tip)
    const t = (y + length * 0.5) / Math.max(1e-4, length);
    const hookZ = z + Math.sin(t * Math.PI * 0.65) * curveZ;
    pos.setXYZ(i, x, y, hookZ);

    // Bloodstained base (#680609) -> dirty ivory bone (#e2cbb3) toward tip
    const r = THREE.MathUtils.lerp(0.45, 0.9, Math.pow(t, 0.65));
    const gc = THREE.MathUtils.lerp(0.03, 0.8, Math.pow(t, 1.05));
    const b = THREE.MathUtils.lerp(0.04, 0.68, Math.pow(t, 1.15));
    cols[i * 3] = r;
    cols[i * 3 + 1] = gc;
    cols[i * 3 + 2] = b;
  }

  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

interface SkinnedPartBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  skinIndices: number[];
  skinWeights: number[];
  indices: number[];
  groups: Array<{ start: number; count: number; materialIndex: number }>;
}

function appendSkinnedTube(
  out: SkinnedPartBuilder,
  points: THREE.Vector3[],
  radii: number[],
  bonePairs: Array<{ a: number; b: number; wa: number; wb: number }>,
  radialSegs: number,
  materialIndex: number
): void {
  const startVert = out.positions.length / 3;
  const startIdx = out.indices.length;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const r = radii[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tangent = new THREE.Vector3().subVectors(next, prev);
    if (tangent.lengthSq() < 1e-6) tangent.set(0, 1, 0);
    tangent.normalize();

    const up = Math.abs(tangent.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const binorm = new THREE.Vector3().crossVectors(side, tangent).normalize();
    const bw = bonePairs[i];

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const ridgeMod = 1 + Math.sin(theta * 5 + i * 1.1) * 0.065 + Math.cos(theta * 3 - i) * 0.03;
      const n = new THREE.Vector3()
        .addScaledVector(side, cos)
        .addScaledVector(binorm, sin)
        .normalize();
      const v = new THREE.Vector3().copy(p).addScaledVector(n, r * ridgeMod);

      out.positions.push(v.x, v.y, v.z);
      out.normals.push(n.x, n.y, n.z);
      out.uvs.push(u, i / Math.max(1, points.length - 1));
      out.skinIndices.push(bw.a, bw.b, 0, 0);
      out.skinWeights.push(bw.wa, bw.wb, 0, 0);
    }
  }

  const ringStride = radialSegs + 1;
  for (let i = 0; i < points.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = startVert + i * ringStride + j;
      const b = startVert + (i + 1) * ringStride + j;
      const c = startVert + (i + 1) * ringStride + j + 1;
      const d = startVert + i * ringStride + j + 1;
      out.indices.push(a, b, d, b, c, d);
    }
  }

  out.groups.push({
    start: startIdx,
    count: out.indices.length - startIdx,
    materialIndex,
  });
}

/**
 * Watertight sculpted cranium attached cleanly to headBone (+ smooth neck collar blend).
 * - UV u=0.50 aligns strictly to +Z front center (Y-scar + diamond socket + blood cleft)
 * - UV seam sits at u=0/1 on the back center (-Z) beneath curly hair
 * - Zero jaw tearing & zero holes inside or outside
 */
function appendWatertightCranium(
  out: SkinnedPartBuilder,
  center: THREE.Vector3,
  headBoneIdx: number,
  neckBoneIdx: number,
  materialIndex: number
): void {
  const latSegs = 44;
  const lonSegs = 56;
  const startVert = out.positions.length / 3;
  const startIdx = out.indices.length;

  for (let lat = 0; lat <= latSegs; lat++) {
    const vRatio = lat / latSegs;
    const phi = vRatio * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let lon = 0; lon <= lonSegs; lon++) {
      const uRatio = lon / lonSegs;
      const theta = uRatio * Math.PI * 2 - Math.PI * 0.5;
      const nx = Math.cos(theta) * sinPhi;
      const ny = cosPhi;
      const nz = Math.sin(theta) * sinPhi;

      const zSculpt = evalCraniumSculptZ(nx, vRatio, nz);
      const x = center.x + nx * HEAD_RX * (1 - 0.045 * vRatio);
      const y = center.y + ny * HEAD_RY;
      const z = center.z + nz * HEAD_RZ + zSculpt;

      out.positions.push(x, y, z);
      out.normals.push(nx, ny, nz);
      // Direct UV alignment: u=0.50 -> front (+Z), u=0/1 -> back (-Z)
      out.uvs.push(uRatio, 1 - vRatio);

      if (vRatio > 0.89) {
        out.skinIndices.push(headBoneIdx, neckBoneIdx, 0, 0);
        out.skinWeights.push(0.68, 0.32, 0, 0);
      } else {
        out.skinIndices.push(headBoneIdx, neckBoneIdx, 0, 0);
        out.skinWeights.push(0.98, 0.02, 0, 0);
      }
    }
  }

  const stride = lonSegs + 1;
  for (let lat = 0; lat < latSegs; lat++) {
    for (let lon = 0; lon < lonSegs; lon++) {
      const a = startVert + lat * stride + lon;
      const b = startVert + (lat + 1) * stride + lon;
      const c = startVert + (lat + 1) * stride + lon + 1;
      const d = startVert + lat * stride + lon + 1;
      out.indices.push(a, b, d, b, c, d);
    }
  }

  out.groups.push({
    start: startIdx,
    count: out.indices.length - startIdx,
    materialIndex,
  });
}

/**
 * Builds a fitted exterior scalp cap strictly OUTSIDE the cranium surface (`offset = +0.012`),
 * covering the crown & upper-back skull (matching all 4 angles of 1796663310190.jpg) with beveled
 * edges meeting the cranium surface cleanly so zero inner hair geometry can EVER appear inside the head!
 */
function createFittedExteriorScalpCapGeom(): THREE.BufferGeometry {
  const latSegs = 22;
  const lonSegs = 40;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rnd = makeSeededRand(5581);

  for (let lat = 0; lat <= latSegs; lat++) {
    const rFrac = lat / latSegs; // 0 = crown center, 1 = hairline rim
    for (let lon = 0; lon <= lonSegs; lon++) {
      const aFrac = lon / lonSegs;
      const az = aFrac * Math.PI * 2; // 0 = +Z front, PI = -Z back
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      // Hairline reaches deeper on back (-Z => cosA < 0) and stays high above Y-scar on front (+Z)
      const backWeight = Math.max(0, -cosA);
      const maxPhi = THREE.MathUtils.lerp(0.48, 1.58, Math.pow(backWeight, 1.15));
      const phi = rFrac * maxPhi;

      const dir = new THREE.Vector3(
        sinA * Math.sin(phi),
        Math.cos(phi),
        cosA * Math.sin(phi)
      ).normalize();

      // Feather scalp thickness smoothly down to +0.002 right at the hairline rim
      const edgeTaper = rFrac > 0.82 ? 1 - (rFrac - 0.82) / 0.18 : 1;
      const organicWave = (rnd() - 0.5) * 0.008 * rFrac * edgeTaper;
      const outOffset = 0.002 + (0.018 + organicWave) * edgeTaper;

      const pt = getCraniumSurfacePoint(dir, outOffset);
      positions.push(pt.x, pt.y, pt.z);
      normals.push(dir.x, dir.y, dir.z);
      uvs.push(aFrac, 1 - rFrac);
    }
  }

  const stride = lonSegs + 1;
  for (let lat = 0; lat < latSegs; lat++) {
    for (let lon = 0; lon < lonSegs; lon++) {
      const a = lat * stride + lon;
      const b = (lat + 1) * stride + lon;
      const c = (lat + 1) * stride + lon + 1;
      const d = lat * stride + lon + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Generates an organic tapered curly hair strand directly in headBone space,
 * mathematically clamped at EVERY control point AND EVERY ring vertex to sit
 * strictly OUTSIDE the cranium surface (`minClearance = localRadius + 0.014`).
 */
function createExteriorCurlyStrandGeom(
  seed: number,
  startAzimuth: number,
  startPhi: number,
  sweepAzimuth: number,
  sweepPhi: number,
  liftHeight: number,
  baseRadius: number,
  curlAmp: number
): THREE.BufferGeometry {
  const rnd = makeSeededRand(seed);
  const ctrlPts: THREE.Vector3[] = [];
  const stepCount = 9;

  for (let i = 0; i <= stepCount; i++) {
    const t = i / stepCount;
    const az = startAzimuth + sweepAzimuth * t + Math.sin(t * Math.PI * 2.4 + rnd() * 2) * curlAmp;
    const phi = THREE.MathUtils.clamp(startPhi + sweepPhi * t, 0.05, 1.72);
    const dir = new THREE.Vector3(
      Math.sin(az) * Math.sin(phi),
      Math.cos(phi),
      Math.cos(az) * Math.sin(phi)
    ).normalize();

    const localRad = baseRadius * (1 - 0.65 * Math.pow(t, 1.35));
    const lift = 0.015 + localRad + Math.sin(t * Math.PI * 0.85) * liftHeight + Math.cos(t * Math.PI * 3.0) * 0.014;
    const pt = getCraniumSurfacePoint(dir, lift);
    ctrlPts.push(clampOutsideCranium(pt, localRad + 0.012));
  }

  const curve = new THREE.CatmullRomCurve3(ctrlPts);
  const segs = 14;
  const radialSegs = 6;
  const frames = curve.computeFrenetFrames(segs, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const center = curve.getPointAt(t);
    const r = Math.max(0.004, baseRadius * (1 - 0.72 * Math.pow(t, 1.3)));
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const dirN = new THREE.Vector3()
        .addScaledVector(N, Math.cos(theta))
        .addScaledVector(B, Math.sin(theta))
        .normalize();
      const rawVert = new THREE.Vector3().copy(center).addScaledVector(dirN, r);
      const safeVert = clampOutsideCranium(rawVert, 0.008);
      positions.push(safeVert.x, safeVert.y, safeVert.z);
      normals.push(dirN.x, dirN.y, dirN.z);
      uvs.push(u, t);
    }
  }

  const ringStride = radialSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + j + 1;
      const d = i * ringStride + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Protruding jagged raw bloody lip shelf matching LEFT SIDE / RIGHT SIDE profile of 1796663310190.jpg.
 */
function createSculptedBloodySnoutLip(isLower: boolean): THREE.BufferGeometry {
  const segU = 32;
  const segV = 14;
  const g = new THREE.SphereGeometry(1, segU, segV);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const rnd = makeSeededRand(isLower ? 8812 : 3341);

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const lateralWidth = isLower ? 0.245 : 0.228;
    const thicknessY = isLower ? 0.048 : 0.042;
    const forwardDepth = isLower ? 0.195 : 0.165;

    vx *= lateralWidth;
    vy *= thicknessY;
    vz *= forwardDepth;

    const cornerDrop = Math.pow(Math.abs(vx) / lateralWidth, 1.75);
    vz -= cornerDrop * 0.125;
    vy += (isLower ? 0.012 : -0.01) * (1 - cornerDrop);

    // Jagged torn muscle tendrils along the front edge
    if (vz > 0.06) {
      const jagged = Math.sin(vx * 75) * 0.011 + (rnd() - 0.5) * 0.012;
      vz += jagged;
      vy += (rnd() - 0.5) * 0.009;
    }

    pos.setXYZ(i, vx, vy, vz);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Solid closed hinged lower-jaw + blood-spattered clay chin submesh
 * rotating cleanly around jawBone without ever tearing the skull.
 */
function createSolidLowerJawMeshGeom(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.282, 30, 22);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    vx *= 1.05;
    vy *= 0.6;
    vz *= 1.24;

    if (vz > 0) {
      vz += 0.08 * Math.max(0, vz / 0.35);
      if (vy > 0.04) vy = 0.04 + (vy - 0.04) * 0.34;
    } else {
      vz *= 0.62;
    }

    pos.setXYZ(i, vx, vy, vz);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Builds the bone-driven SkinnedMesh + sculpted watertight head, exterior salt-and-pepper hair,
 * single crimson diamond-socket eye, bloody snout mouth, and 6 spider tentacles
 * for THE BUTCHER JAFARITO (SXF4).
 */
export function createJafaritoRig(): JafaritoRigController {
  const root = new THREE.Group();
  root.name = 'TheButcherJafarito';

  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const clayPbr = createClayHeadTextures();
  const fleshPbr = createBloodyFleshTextures();
  const eyeTex = createCentralEyeTexture();
  disposableTextures.push(
    clayPbr.map,
    clayPbr.bumpMap,
    clayPbr.roughnessMap,
    fleshPbr.map,
    fleshPbr.bumpMap,
    fleshPbr.roughnessMap,
    eyeTex
  );

  const constrainedGpu = isConstrainedMobileGpu();
  const fleshMat = constrainedGpu
    ? new THREE.MeshStandardMaterial({
        map: fleshPbr.map,
        bumpMap: fleshPbr.bumpMap,
        bumpScale: 0.038,
        roughnessMap: fleshPbr.roughnessMap,
        roughness: 0.34,
        metalness: 0.1,
      })
    : new THREE.MeshPhysicalMaterial({
        map: fleshPbr.map,
        bumpMap: fleshPbr.bumpMap,
        bumpScale: 0.038,
        roughnessMap: fleshPbr.roughnessMap,
        roughness: 0.38,
        metalness: 0.08,
        clearcoat: 0.94,
        clearcoatRoughness: 0.08,
      });
  const headMat = constrainedGpu
    ? new THREE.MeshStandardMaterial({
        map: clayPbr.map,
        bumpMap: clayPbr.bumpMap,
        bumpScale: 0.04,
        roughnessMap: clayPbr.roughnessMap,
        roughness: 0.82,
        metalness: 0.03,
      })
    : new THREE.MeshPhysicalMaterial({
        map: clayPbr.map,
        bumpMap: clayPbr.bumpMap,
        bumpScale: 0.04,
        roughnessMap: clayPbr.roughnessMap,
        roughness: 0.82,
        metalness: 0.03,
        clearcoat: 0.28,
        clearcoatRoughness: 0.18,
      });
  const eyeMat = new THREE.MeshStandardMaterial({
    map: eyeTex,
    emissive: new THREE.Color('#a30e1c'),
    emissiveIntensity: 0.78,
    roughness: 0.1,
    metalness: 0.05,
  });
  const corneaMat = constrainedGpu
    ? new THREE.MeshStandardMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.22,
        roughness: 0.06,
        metalness: 0,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.24,
        roughness: 0.02,
        metalness: 0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        depthWrite: false,
      });
  const eyelidMat = new THREE.MeshStandardMaterial({
    color: '#340e09',
    bumpMap: clayPbr.bumpMap,
    bumpScale: 0.024,
    roughness: 0.7,
  });
  const bloodyLipMat = constrainedGpu
    ? new THREE.MeshStandardMaterial({
        map: fleshPbr.map,
        color: '#8c080d',
        bumpMap: fleshPbr.bumpMap,
        bumpScale: 0.032,
        roughness: 0.22,
        metalness: 0.08,
      })
    : new THREE.MeshPhysicalMaterial({
        map: fleshPbr.map,
        color: '#8c080d',
        bumpMap: fleshPbr.bumpMap,
        bumpScale: 0.032,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.96,
        clearcoatRoughness: 0.07,
      });
  const jawClayGoreMat = constrainedGpu
    ? new THREE.MeshStandardMaterial({
        map: clayPbr.map,
        bumpMap: clayPbr.bumpMap,
        bumpScale: 0.032,
        roughness: 0.68,
      })
    : new THREE.MeshPhysicalMaterial({
        map: clayPbr.map,
        bumpMap: clayPbr.bumpMap,
        bumpScale: 0.032,
        roughness: 0.68,
        clearcoat: 0.42,
        clearcoatRoughness: 0.16,
      });
  const toothMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color('#220102'),
    emissiveIntensity: 0.12,
    roughness: 0.22,
    metalness: 0.06,
  });
  const mouthThroatMat = constrainedGpu
    ? new THREE.MeshStandardMaterial({
        color: '#190103',
        roughness: 0.28,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#190103',
        roughness: 0.28,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });
  const hairDarkMat = new THREE.MeshStandardMaterial({
    color: '#2b2625',
    roughness: 0.86,
    metalness: 0.05,
  });
  const hairMidMat = new THREE.MeshStandardMaterial({
    color: '#5a5350',
    roughness: 0.82,
    metalness: 0.05,
  });
  const hairGreyMat = new THREE.MeshStandardMaterial({
    color: '#a39d98',
    roughness: 0.78,
    metalness: 0.06,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: '#140304',
    roughness: 0.24,
    metalness: 0.2,
  });

  disposableMats.push(
    fleshMat,
    headMat,
    eyeMat,
    corneaMat,
    eyelidMat,
    bloodyLipMat,
    jawClayGoreMat,
    toothMat,
    mouthThroatMat,
    hairDarkMat,
    hairMidMat,
    hairGreyMat,
    clawMat
  );

  // --- Skeleton Hierarchy ---
  const bones: THREE.Bone[] = [];
  const addBone = (name: string, parent: THREE.Bone | null, x: number, y: number, z: number): THREE.Bone => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  const pelvisBone = addBone('pelvis', null, 0, 1.32, 0); // idx 0
  const spineBone = addBone('spine', pelvisBone, 0, 0.2, 0); // idx 1
  const neckBone = addBone('neck', spineBone, 0, 0.22, 0.02); // idx 2
  const headBone = addBone('head', neckBone, 0, 0.34, 0.02); // idx 3 -> head origin at y=2.08, z=0.04
  const jawBone = addBone('jaw', headBone, 0, -0.148, 0.038); // idx 4 -> hinge inside lower skull
  const eyeBone = addBone('eye', headBone, 0, 0.044, 0.248); // idx 5 -> deep inside diamond socket
  // Aligned strictly at cranium center (0, 0, 0) so hair sits cleanly outside the outer skull surface!
  const hairRootBone = addBone('hairRoot', headBone, 0, 0, 0); // idx 6

  const tentacleSpecs = [
    { name: 'tentacle_FL', yaw: 0.56, reach: 0.88, kneeH: 0.84, phase: 0.0 },
    { name: 'tentacle_FR', yaw: -0.56, reach: 0.88, kneeH: 0.84, phase: Math.PI },
    { name: 'tentacle_ML', yaw: 1.52, reach: 0.98, kneeH: 0.8, phase: Math.PI * 0.65 },
    { name: 'tentacle_MR', yaw: -1.52, reach: 0.98, kneeH: 0.8, phase: Math.PI * 1.65 },
    { name: 'tentacle_BL', yaw: 2.38, reach: 0.92, kneeH: 0.82, phase: Math.PI * 1.25 },
    { name: 'tentacle_BR', yaw: -2.38, reach: 0.92, kneeH: 0.82, phase: Math.PI * 0.25 },
  ];

  const tentacles: TentacleChain[] = [];
  const builder: SkinnedPartBuilder = {
    positions: [],
    normals: [],
    uvs: [],
    skinIndices: [],
    skinWeights: [],
    indices: [],
    groups: [],
  };

  // Thin scarred gore-streaked neck & torso core in bind pose
  appendSkinnedTube(
    builder,
    [
      new THREE.Vector3(0, 1.2, 0),
      new THREE.Vector3(0, 1.38, 0),
      new THREE.Vector3(0, 1.55, 0.01),
      new THREE.Vector3(0, 1.71, 0.025),
      new THREE.Vector3(0, 1.87, 0.03),
    ],
    [0.24, 0.19, 0.125, 0.088, 0.085],
    [
      { a: 0, b: 1, wa: 0.82, wb: 0.18 },
      { a: 1, b: 0, wa: 0.72, wb: 0.28 },
      { a: 1, b: 2, wa: 0.55, wb: 0.45 },
      { a: 2, b: 1, wa: 0.78, wb: 0.22 },
      { a: 2, b: 3, wa: 0.55, wb: 0.45 },
    ],
    18,
    0
  );

  // Watertight sculpted cranium in bind pose
  appendWatertightCranium(builder, new THREE.Vector3(0, 2.08, 0.04), 3, 2, 1);

  const clawGeom = new THREE.ConeGeometry(0.028, 0.11, 7);
  disposableGeoms.push(clawGeom);

  for (let tIdx = 0; tIdx < tentacleSpecs.length; tIdx++) {
    const spec = tentacleSpecs[tIdx];
    const dirX = Math.sin(spec.yaw);
    const dirZ = Math.cos(spec.yaw);
    const hipWorld = new THREE.Vector3(dirX * 0.14, 1.32, dirZ * 0.14);
    const kneeWorld = new THREE.Vector3(
      dirX * (spec.reach * 0.58),
      spec.kneeH,
      dirZ * (spec.reach * 0.58)
    );
    const tipWorld = new THREE.Vector3(dirX * spec.reach, 0.0, dirZ * spec.reach);

    const hipIdx = bones.length;
    const hip = addBone(`${spec.name}_hip`, pelvisBone, hipWorld.x, 0, hipWorld.z);
    const kneeIdx = bones.length;
    const knee = addBone(
      `${spec.name}_knee`,
      hip,
      kneeWorld.x - hipWorld.x,
      kneeWorld.y - hipWorld.y,
      kneeWorld.z - hipWorld.z
    );
    const tipIdx = bones.length;
    const tip = addBone(
      `${spec.name}_tip`,
      knee,
      tipWorld.x - kneeWorld.x,
      tipWorld.y - kneeWorld.y,
      tipWorld.z - kneeWorld.z
    );

    const claw = new THREE.Mesh(clawGeom, clawMat);
    claw.position.set(0, -0.02, 0);
    claw.rotation.x = Math.PI;
    claw.castShadow = true;
    tip.add(claw);

    const p1 = new THREE.Vector3().lerpVectors(hipWorld, kneeWorld, 0.34).add(new THREE.Vector3(0, 0.06, 0));
    const p2 = new THREE.Vector3().lerpVectors(hipWorld, kneeWorld, 0.68).add(new THREE.Vector3(0, 0.04, 0));
    const p3 = new THREE.Vector3().lerpVectors(kneeWorld, tipWorld, 0.35);
    const p4 = new THREE.Vector3().lerpVectors(kneeWorld, tipWorld, 0.72);

    appendSkinnedTube(
      builder,
      [hipWorld, p1, p2, kneeWorld, p3, p4, tipWorld],
      [0.15, 0.132, 0.112, 0.095, 0.068, 0.044, 0.024],
      [
        { a: 0, b: hipIdx, wa: 0.45, wb: 0.55 },
        { a: hipIdx, b: 0, wa: 0.85, wb: 0.15 },
        { a: hipIdx, b: kneeIdx, wa: 0.68, wb: 0.32 },
        { a: kneeIdx, b: hipIdx, wa: 0.78, wb: 0.22 },
        { a: kneeIdx, b: tipIdx, wa: 0.65, wb: 0.35 },
        { a: kneeIdx, b: tipIdx, wa: 0.35, wb: 0.65 },
        { a: tipIdx, b: kneeIdx, wa: 0.85, wb: 0.15 },
      ],
      14,
      0
    );

    const shredOriginA = p1.clone().add(new THREE.Vector3(0, -0.04, 0));
    appendSkinnedTube(
      builder,
      [
        shredOriginA,
        shredOriginA.clone().add(new THREE.Vector3(dirX * 0.03, -0.19, dirZ * 0.03)),
        shredOriginA.clone().add(new THREE.Vector3(dirX * 0.05, -0.4 - (tIdx % 2) * 0.12, dirZ * 0.05)),
      ],
      [0.044, 0.024, 0.004],
      [
        { a: hipIdx, b: 0, wa: 0.82, wb: 0.18 },
        { a: hipIdx, b: kneeIdx, wa: 0.7, wb: 0.3 },
        { a: hipIdx, b: kneeIdx, wa: 0.6, wb: 0.4 },
      ],
      7,
      0
    );

    const shredOriginB = p2.clone().add(new THREE.Vector3(dirZ * 0.04, -0.03, -dirX * 0.04));
    appendSkinnedTube(
      builder,
      [
        shredOriginB,
        shredOriginB.clone().add(new THREE.Vector3(dirX * 0.02, -0.17, dirZ * 0.02)),
        shredOriginB.clone().add(new THREE.Vector3(0, -0.34, 0)),
      ],
      [0.032, 0.018, 0.003],
      [
        { a: kneeIdx, b: hipIdx, wa: 0.72, wb: 0.28 },
        { a: kneeIdx, b: tipIdx, wa: 0.8, wb: 0.2 },
        { a: kneeIdx, b: tipIdx, wa: 0.75, wb: 0.25 },
      ],
      6,
      0
    );

    tentacles.push({
      name: spec.name,
      hip,
      knee,
      tip,
      baseYaw: spec.yaw,
      hipRestRot: hip.rotation.clone(),
      kneeRestRot: knee.rotation.clone(),
      phaseOffset: spec.phase,
    });
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(builder.positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(builder.normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(builder.uvs, 2));
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(builder.skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(builder.skinWeights, 4));
  geom.setIndex(builder.indices);
  for (const g of builder.groups) {
    geom.addGroup(g.start, g.count, g.materialIndex);
  }
  geom.computeBoundingSphere();
  disposableGeoms.push(geom);

  const skinnedMesh = new THREE.SkinnedMesh(geom, [fleshMat, headMat]);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  skinnedMesh.add(pelvisBone);
  pelvisBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.bind(skeleton, new THREE.Matrix4());
  root.add(skinnedMesh);

  // --- 1) Huge Single Recessed Bloodshot Eyeball + Almond Clay Eyelids ---
  const eyeBallGeom = new THREE.SphereGeometry(0.122, 32, 26);
  const corneaGeom = new THREE.SphereGeometry(0.127, 24, 18);
  const upperLidGeom = new THREE.SphereGeometry(0.136, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.46);
  const lowerLidGeom = new THREE.SphereGeometry(0.136, 24, 16, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.46);
  disposableGeoms.push(eyeBallGeom, corneaGeom, upperLidGeom, lowerLidGeom);

  const eyeBall = new THREE.Mesh(eyeBallGeom, eyeMat);
  eyeBall.rotation.y = -Math.PI * 0.5;
  eyeBone.add(eyeBall);

  const cornea = new THREE.Mesh(corneaGeom, corneaMat);
  cornea.renderOrder = 2;
  eyeBone.add(cornea);

  const eyelidPivot = new THREE.Group();
  eyelidPivot.position.copy(eyeBone.position);
  headBone.add(eyelidPivot);

  const upperLid = new THREE.Mesh(upperLidGeom, eyelidMat);
  upperLid.rotation.x = -0.44;
  eyelidPivot.add(upperLid);

  const lowerLid = new THREE.Mesh(lowerLidGeom, eyelidMat);
  lowerLid.rotation.x = 0.28;
  eyelidPivot.add(lowerLid);

  // --- 2) Sculpted Watertight Mouth Cavity + Protruding Bloody Jaw Shelves + Stained Fangs (ZERO Tongue!) ---
  const throatCupGeom = new THREE.SphereGeometry(0.21, 20, 16);
  const upperLipGeom = createSculptedBloodySnoutLip(false);
  const lowerLipGeom = createSculptedBloodySnoutLip(true);
  const lowerJawGeom = createSolidLowerJawMeshGeom();
  const gumShredGeom = new THREE.ConeGeometry(0.015, 0.088, 5);
  disposableGeoms.push(throatCupGeom, upperLipGeom, lowerLipGeom, lowerJawGeom, gumShredGeom);

  // Sealed inner palate & throat wall recessed neatly inside the mouth cleft
  const throatCup = new THREE.Mesh(throatCupGeom, mouthThroatMat);
  throatCup.scale.set(1.02, 0.56, 0.72);
  throatCup.position.set(0, -0.105, 0.235);
  headBone.add(throatCup);

  const upperLipMesh = new THREE.Mesh(upperLipGeom, bloodyLipMat);
  upperLipMesh.position.set(0, -0.078, 0.308);
  upperLipMesh.castShadow = true;
  headBone.add(upperLipMesh);

  const lowerJawSolid = new THREE.Mesh(lowerJawGeom, jawClayGoreMat);
  lowerJawSolid.position.set(0, -0.032, 0.045);
  lowerJawSolid.castShadow = true;
  jawBone.add(lowerJawSolid);

  const lowerLipMesh = new THREE.Mesh(lowerLipGeom, bloodyLipMat);
  lowerLipMesh.position.set(0, 0.044, 0.278);
  lowerLipMesh.castShadow = true;
  jawBone.add(lowerLipMesh);

  // 11 Jagged stained upper fangs + wet raw flesh shreds along upper rim
  const fangPool: THREE.BufferGeometry[] = [
    createStainedFangGeometry(101, 0.072, 0.016),
    createStainedFangGeometry(202, 0.056, 0.014),
    createStainedFangGeometry(303, 0.082, 0.017),
  ];
  disposableGeoms.push(...fangPool);

  for (let i = -5; i <= 5; i++) {
    const tNorm = i / 5;
    const tx = i * 0.036;
    const tz = 0.435 - tNorm * tNorm * 0.135;
    const fg = fangPool[Math.abs(i) % fangPool.length];
    const tooth = new THREE.Mesh(fg, toothMat);
    tooth.position.set(tx, -0.106, tz);
    tooth.rotation.x = Math.PI + 0.16;
    tooth.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.085;
    tooth.castShadow = true;
    headBone.add(tooth);

    if (Math.abs(i) % 2 === 1) {
      const shred = new THREE.Mesh(gumShredGeom, bloodyLipMat);
      shred.position.set(tx + 0.012, -0.112, tz - 0.014);
      shred.rotation.x = Math.PI + 0.08;
      headBone.add(shred);
    }
  }

  // 11 Jagged stained lower fangs + torn gum tendons along protruding lower jaw shelf
  for (let i = -5; i <= 5; i++) {
    const tNorm = i / 5;
    const tx = i * 0.037;
    const tz = 0.432 - tNorm * tNorm * 0.135;
    const fg = fangPool[(Math.abs(i) + 1) % fangPool.length];
    const tooth = new THREE.Mesh(fg, toothMat);
    tooth.position.set(tx, 0.068, tz);
    tooth.rotation.x = 0.22;
    tooth.rotation.z = (i % 2 === 0 ? -1 : 1) * 0.09;
    tooth.castShadow = true;
    jawBone.add(tooth);

    if (Math.abs(i) <= 4 && i % 2 === 0) {
      const shred = new THREE.Mesh(gumShredGeom, bloodyLipMat);
      shred.position.set(tx * 0.96, 0.044, tz + 0.016);
      shred.rotation.x = Math.PI * 0.44;
      jawBone.add(shred);
    }
  }

  // --- 3) Fitted Watertight Scalp Cap + 64 Mathematically Non-Clipping Exterior Curly Locks ---
  const scalpGeom = createFittedExteriorScalpCapGeom();
  disposableGeoms.push(scalpGeom);
  const scalpMesh = new THREE.Mesh(scalpGeom, hairDarkMat);
  scalpMesh.castShadow = true;
  scalpMesh.receiveShadow = true;
  hairRootBone.add(scalpMesh);

  const animatedOuterStrands: Array<{ mesh: THREE.Mesh; baseRotX: number; baseRotZ: number }> = [];
  const hairRnd = makeSeededRand(7742);

  // Zone A (28 locks): Swept upper pompadour / wavy crest sweeping upward & back on top crown (FRONT + SIDES)
  for (let i = 0; i < 28; i++) {
    const row = Math.floor(i / 7); // 0..3 front-to-crown
    const col = (i % 7) - 3; // -3..3 left-to-right
    const startAz = col * 0.25 + 0.12 + (hairRnd() - 0.5) * 0.09;
    const startPhi = 0.08 + row * 0.1 + (hairRnd() - 0.5) * 0.03;
    const sweepAz = 0.24 + (hairRnd() - 0.5) * 0.26 + col * 0.06;
    const sweepPhi = 0.34 + row * 0.12;
    const liftH = 0.08 + (1 - row / 4) * 0.055 + hairRnd() * 0.03;
    const rad = 0.028 + hairRnd() * 0.011;

    const lockGeom = createExteriorCurlyStrandGeom(
      1100 + i * 19,
      startAz,
      startPhi,
      sweepAz,
      sweepPhi,
      liftH,
      rad,
      0.16
    );
    disposableGeoms.push(lockGeom);

    const matPick = i % 3 === 0 ? hairGreyMat : i % 3 === 1 ? hairMidMat : hairDarkMat;
    const lockMesh = new THREE.Mesh(lockGeom, matPick);
    lockMesh.castShadow = true;
    hairRootBone.add(lockMesh);
    animatedOuterStrands.push({ mesh: lockMesh, baseRotX: 0, baseRotZ: 0 });
  }

  // Zone B (36 locks): Dense matted salt-and-pepper curly hair cascading across upper-back skull (BACK angle)
  for (let i = 0; i < 36; i++) {
    const row = Math.floor(i / 9); // 0..3 crown-down-to-mid-occiput
    const col = (i % 9) - 4; // -4..4 across back
    const startAz = Math.PI + col * 0.24 + (hairRnd() - 0.5) * 0.12;
    const startPhi = 0.42 + row * 0.24 + (hairRnd() - 0.5) * 0.05;
    const sweepAz = (col > 0 ? 0.18 : -0.18) + (hairRnd() - 0.5) * 0.35;
    const sweepPhi = 0.3 + hairRnd() * 0.16;
    const liftH = 0.052 + hairRnd() * 0.035;
    const rad = 0.027 + hairRnd() * 0.01;

    const lockGeom = createExteriorCurlyStrandGeom(
      2400 + i * 23,
      startAz,
      startPhi,
      sweepAz,
      sweepPhi,
      liftH,
      rad,
      0.22
    );
    disposableGeoms.push(lockGeom);

    const matPick = i % 3 === 0 ? hairGreyMat : i % 3 === 1 ? hairMidMat : hairDarkMat;
    const lockMesh = new THREE.Mesh(lockGeom, matPick);
    lockMesh.castShadow = true;
    hairRootBone.add(lockMesh);
    animatedOuterStrands.push({ mesh: lockMesh, baseRotX: 0, baseRotZ: 0 });
  }

  // --- Silky-Smooth Damped Animation State Machine ---
  let currentAnim: JafaritoAnimName = 'idle';
  let turnImpulse = 0;
  let isSpeaking = false;
  let smoothMoveSpeed = 0;
  let gaitPhase = 0;
  let blinkTimer = 2.4;
  let blinkAmount = 0;
  let customLookWorld: THREE.Vector3 | null = null;

  const setAnimation = (anim: JafaritoAnimName) => {
    currentAnim = anim;
  };

  const setTurning = (deltaYawRad: number) => {
    turnImpulse = THREE.MathUtils.clamp(deltaYawRad * 8, -0.48, 0.48);
  };

  const setSpeaking = (speaking: boolean) => {
    isSpeaking = speaking;
  };

  const lookAtWorld = (worldPos: THREE.Vector3) => {
    if (!customLookWorld) customLookWorld = worldPos.clone();
    else customLookWorld.copy(worldPos);
  };

  const headWorldPos = new THREE.Vector3();
  const invRootQuat = new THREE.Quaternion();
  const targetDir = new THREE.Vector3();

  const update = (dt: number, elapsed: number, moveSpeed: number) => {
    smoothMoveSpeed = THREE.MathUtils.damp(smoothMoveSpeed, moveSpeed, 9, dt);

    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkTimer = currentAnim === 'chase' || currentAnim === 'run' ? 4.2 : 2.1 + Math.random() * 2.2;
      blinkAmount = 1;
    }
    if (blinkAmount > 0) {
      blinkAmount = Math.max(0, blinkAmount - dt * 5.6);
    }
    const lidClose = Math.sin(blinkAmount * Math.PI);
    upperLid.rotation.x = THREE.MathUtils.lerp(-0.46, 0.04, lidClose);
    lowerLid.rotation.x = THREE.MathUtils.lerp(0.32, -0.04, lidClose);

    const targetEmissive =
      currentAnim === 'chase' || currentAnim === 'run'
        ? 1.28
        : isSpeaking
        ? 0.98 + Math.sin(elapsed * 14) * 0.2
        : 0.78;
    eyeMat.emissiveIntensity = THREE.MathUtils.damp(eyeMat.emissiveIntensity, targetEmissive, 10, dt);

    const isMoving =
      currentAnim === 'walk' ||
      currentAnim === 'run' ||
      currentAnim === 'chase' ||
      currentAnim === 'search';
    const gaitFreq =
      currentAnim === 'chase' || currentAnim === 'run'
        ? Math.max(8.2, smoothMoveSpeed * 2.15)
        : currentAnim === 'walk' || currentAnim === 'search'
        ? Math.max(4.4, smoothMoveSpeed * 1.75)
        : 1.5;
    gaitPhase += dt * gaitFreq;

    const strideAmp =
      currentAnim === 'chase' || currentAnim === 'run'
        ? 0.45
        : currentAnim === 'walk' || currentAnim === 'search'
        ? 0.29
        : 0.04;

    // 1) Pelvis heave, crouch, & turn lean
    let pelvisY = 1.32 + Math.sin(gaitPhase * 2) * (isMoving ? 0.058 : 0.022);
    let spinePitch = 0.06;
    let spineRoll = turnImpulse * 0.35;
    if (currentAnim === 'chase' || currentAnim === 'run') {
      pelvisY -= 0.09;
      spinePitch = 0.24;
    } else if (currentAnim === 'listen') {
      spinePitch = -0.05;
      spineRoll = 0.14;
    } else if (currentAnim === 'stop') {
      pelvisY += 0.04;
      spinePitch = -0.1;
    } else if (currentAnim === 'doorInteract') {
      spinePitch = 0.32;
    }

    pelvisBone.position.y = THREE.MathUtils.damp(pelvisBone.position.y, pelvisY, 12, dt);
    pelvisBone.rotation.z = THREE.MathUtils.damp(pelvisBone.rotation.z, spineRoll, 10, dt);
    spineBone.rotation.x = THREE.MathUtils.damp(spineBone.rotation.x, spinePitch, 10, dt);

    // 2) Head & solid lower jaw motion
    let headYaw = Math.sin(elapsed * 0.9) * 0.12 + turnImpulse * 0.55;
    let headPitch = Math.sin(elapsed * 1.4) * 0.05;
    let headRoll = 0;
    let jawOpen = 0.03 + Math.sin(elapsed * 2.2) * 0.025;

    if (currentAnim === 'headMove' || currentAnim === 'search') {
      headYaw = Math.sin(elapsed * 2.1) * 0.54;
      headPitch = Math.cos(elapsed * 1.3) * 0.15;
      headRoll = Math.sin(elapsed * 1.7) * 0.16;
    } else if (currentAnim === 'listen') {
      headYaw = Math.sin(elapsed * 0.8) * 0.35;
      headRoll = 0.4;
      headPitch = -0.12;
      jawOpen = 0.01;
    } else if (currentAnim === 'chase' || currentAnim === 'run') {
      headYaw = Math.sin(elapsed * 9.5) * 0.08;
      headPitch = -0.14 + Math.sin(elapsed * 12) * 0.05;
      jawOpen = 0.24 + Math.abs(Math.sin(elapsed * 9.5)) * 0.16;
    } else if (currentAnim === 'turn') {
      headYaw = turnImpulse * 1.05;
      headRoll = turnImpulse * 0.24;
    } else if (currentAnim === 'doorInteract') {
      headPitch = 0.12;
      jawOpen = 0.18;
    }

    if (isSpeaking) {
      const speechPulse =
        0.15 +
        Math.abs(Math.sin(elapsed * 11.2)) * 0.15 +
        Math.abs(Math.cos(elapsed * 7.3)) * 0.08;
      jawOpen = Math.max(jawOpen, speechPulse);
      headPitch += Math.sin(elapsed * 6.4) * 0.035;
    }

    headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, headYaw, 11, dt);
    headBone.rotation.x = THREE.MathUtils.damp(headBone.rotation.x, headPitch, 11, dt);
    headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, headRoll, 11, dt);
    jawBone.rotation.x = THREE.MathUtils.damp(jawBone.rotation.x, jawOpen, 16, dt);

    // 3) Single recessed eye tracking
    let eyeYaw = Math.sin(elapsed * 2.6) * 0.22;
    let eyePitch = Math.cos(elapsed * 1.8) * 0.11;
    if (currentAnim === 'eyeMove' || currentAnim === 'search') {
      eyeYaw = Math.sin(elapsed * 4.5) * 0.38;
      eyePitch = Math.sin(elapsed * 3.1) * 0.2;
    } else if (customLookWorld) {
      headBone.getWorldPosition(headWorldPos);
      targetDir.subVectors(customLookWorld, headWorldPos).normalize();
      root.getWorldQuaternion(invRootQuat).invert();
      targetDir.applyQuaternion(invRootQuat);
      eyeYaw = THREE.MathUtils.clamp(
        Math.atan2(targetDir.x, Math.max(0.1, targetDir.z)) - headBone.rotation.y,
        -0.38,
        0.38
      );
      eyePitch = THREE.MathUtils.clamp(-targetDir.y * 0.5, -0.22, 0.22);
    }
    eyeBone.rotation.y = THREE.MathUtils.damp(eyeBone.rotation.y, eyeYaw, 16, dt);
    eyeBone.rotation.x = THREE.MathUtils.damp(eyeBone.rotation.x, eyePitch, 16, dt);

    // 4) Gentle outward-only crest bounce on exterior hair (100% non-clipping)
    const hairFlutter =
      currentAnim === 'hairMove' || currentAnim === 'chase' || currentAnim === 'run' ? 0.045 : 0.014;
    const hairFreq = currentAnim === 'chase' || currentAnim === 'run' ? 9.5 : 2.6;
    const bounceWave = Math.abs(Math.sin(elapsed * hairFreq));
    const scaleY = THREE.MathUtils.damp(hairRootBone.scale.y, 1.0 + bounceWave * hairFlutter, 10, dt);
    const scaleXZ = THREE.MathUtils.damp(
      hairRootBone.scale.x,
      1.0 + bounceWave * hairFlutter * 0.45,
      10,
      dt
    );
    hairRootBone.scale.set(scaleXZ, scaleY, scaleXZ);
    void animatedOuterStrands;

    // 5) 6 Spider Tentacles smooth tripod gait & door battering
    for (let i = 0; i < tentacles.length; i++) {
      const t = tentacles[i];
      const phase = gaitPhase + t.phaseOffset;
      const swing = Math.sin(phase) * strideAmp;
      const lift = Math.pow(Math.max(0, Math.cos(phase)), 0.85) * (isMoving ? strideAmp * 0.88 : 0.03);

      let hipX = swing * Math.cos(t.baseYaw * 0.5);
      let hipZ = lift * (t.baseYaw > 0 ? -1 : 1) * 0.56;
      let kneeZ = lift * (t.baseYaw > 0 ? 1 : -1) * 0.78;

      if (currentAnim === 'doorInteract' && i === 0) {
        hipX = -0.58 + Math.sin(elapsed * 9) * 0.28;
        hipZ = -0.35;
        kneeZ = 0.45 + Math.cos(elapsed * 9) * 0.25;
      }

      t.hip.rotation.x = THREE.MathUtils.damp(t.hip.rotation.x, t.hipRestRot.x + hipX, 14, dt);
      t.hip.rotation.z = THREE.MathUtils.damp(t.hip.rotation.z, t.hipRestRot.z + hipZ, 14, dt);
      t.knee.rotation.z = THREE.MathUtils.damp(t.knee.rotation.z, t.kneeRestRot.z + kneeZ, 14, dt);
    }

    turnImpulse = THREE.MathUtils.damp(turnImpulse, 0, 8, dt);
  };

  const dispose = () => {
    skeleton.dispose();
    for (const g of disposableGeoms) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const t of disposableTextures) t.dispose();
  };

  return {
    root,
    skeleton,
    skinnedMesh,
    setAnimation,
    setTurning,
    setSpeaking,
    lookAtWorld,
    update,
    dispose,
  };
}
