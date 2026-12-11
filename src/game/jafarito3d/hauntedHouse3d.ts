import * as THREE from 'three';
import { isConstrainedMobileGpu } from '../systems/webglSupport';
import { JafaritoDifficulty } from '../types';

export interface WallColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  doorId?: string;
}

export interface StairSlopeDef {
  id: string;
  minX: number;
  maxX: number;
  zStart: number;
  yStart: number;
  zEnd: number;
  yEnd: number;
}

export interface DoorRuntime {
  id: string;
  labelAr: string;
  hingePos: THREE.Vector3;
  pivot: THREE.Group;
  collider: WallColliderBox;
  isOpen: boolean;
  targetAngle: number;
  currentAngle: number;
  lockedKey: 'none' | 'study_key' | 'front_exit';
  width: number;
  height: number;
  axis: 'x' | 'z';
}

export interface HidingSpotDef {
  id: string;
  labelAr: string;
  kind: 'closet' | 'under_bed' | 'table';
  standPos: THREE.Vector3;
  hidePos: THREE.Vector3;
  peekYaw: number;
  floorY: number;
}

export type JafaritoItemKind =
  | 'fuse'
  | 'crowbar'
  | 'study_key'
  | 'master_key'
  | 'keypad_note'
  | 'battery';

export interface HousePickupItem {
  id: string;
  kind: JafaritoItemKind;
  labelAr: string;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface HouseWaypoint {
  id: string;
  pos: THREE.Vector3;
  floor: 'basement' | 'ground' | 'yard' | 'upper';
  neighbors: Array<{ to: string; doorId?: string }>;
}

interface HouseLampEntry {
  pos: THREE.Vector3;
  bulbMat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  dist: number;
  isPorch: boolean;
  tintHex: string;
}

export interface HauntedHouseWorld {
  group: THREE.Group;
  wallColliders: WallColliderBox[];
  stairSlopes: StairSlopeDef[];
  doors: DoorRuntime[];
  hidingSpots: HidingSpotDef[];
  pickups: HousePickupItem[];
  waypoints: Map<string, HouseWaypoint>;
  breakerPos: THREE.Vector3;
  breakerLedMesh: THREE.Mesh;
  shedCratePos: THREE.Vector3;
  shedCrateMesh: THREE.Group;
  frontDoorPos: THREE.Vector3;
  houseInteriorLights: THREE.PointLight[];
  setLightingDifficulty: (difficulty: JafaritoDifficulty, breakerFixed: boolean) => void;
  updateVisuals: (
    dt: number,
    elapsed: number,
    breakerFixed: boolean,
    shedCrateOpened: boolean,
    playerPos?: THREE.Vector3
  ) => void;
  getFloorHeightAt: (x: number, z: number, currentY: number) => number;
  findPathWaypoints: (from: THREE.Vector3, to: THREE.Vector3) => string[];
  dispose: () => void;
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeWoodPlankTextures(baseHex: string, plankHex: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 10; i++) {
    const y = i * 51.2;
    ctx.fillStyle = i % 2 === 0 ? plankHex : baseHex;
    ctx.fillRect(0, y, size, 48);

    for (let g = 0; g < 11; g++) {
      ctx.fillStyle = g % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,215,175,0.07)';
      ctx.fillRect(0, y + 3 + g * 4.1, size, 1.6);
      bctx.fillStyle = g % 2 === 0 ? '#686868' : '#969696';
      bctx.fillRect(0, y + 3 + g * 4.1, size, 1.6);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.fillRect(0, y + 48, size, 3.2);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, y + 48, size, 3.2);

    const vx = ((i * 173 + 90) % 440) + 32;
    ctx.fillRect(vx, y, 2.5, 48);
    bctx.fillRect(vx, y, 2.5, 48);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  return { map, bumpMap };
}

function makeMarbleFoyerTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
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
      ctx.fillStyle = light ? '#9a9181' : '#1b1d23';
      ctx.fillRect(x, y, cell, cell);

      // Marble mineral veins
      ctx.strokeStyle = light ? 'rgba(42,35,28,0.22)' : 'rgba(200,190,175,0.14)';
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

      // Grout seam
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
  map.repeat.set(3, 6);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 6);

  return { map, bumpMap };
}

function makeWallpaperTextures(colorHex: string, stripeHex: string): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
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

  // Aged wood wainscoting lower panels
  ctx.fillStyle = '#23150e';
  ctx.fillRect(0, 382, size, 130);
  ctx.fillStyle = '#3d2518';
  ctx.fillRect(0, 376, size, 10);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 376, size, 10);

  // Subtle grime & corner aging
  const gr = ctx.createLinearGradient(0, 0, 0, size);
  gr.addColorStop(0, 'rgba(0,0,0,0.44)');
  gr.addColorStop(0.16, 'rgba(0,0,0,0.03)');
  gr.addColorStop(0.84, 'rgba(0,0,0,0.08)');
  gr.addColorStop(1, 'rgba(0,0,0,0.48)');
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

function makeStoneTileTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#242930';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#686868';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(5512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 128 + ((row % 2) * 64) % 128;
      const y = row * 128;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#2f353f' : '#262b33';
      ctx.fillRect((x % size) + 2, y + 2, 122, 122);
      bctx.fillStyle = '#9c9c9c';
      bctx.fillRect((x % size) + 2, y + 2, 122, 122);
    }
  }
  // Damp cellar puddles & grit
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rnd() > 0.78 ? 'rgba(90, 8, 12, 0.22)' : 'rgba(10, 12, 15, 0.26)';
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, 8 + rnd() * 26, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);

  return { map, bumpMap };
}

function makeGrassGroundTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#182819';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(9021);
  // Moss & dark damp earth patches
  for (let i = 0; i < 180; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const rad = 10 + rnd() * 34;
    ctx.fillStyle =
      rnd() > 0.45 ? 'rgba(26, 48, 24, 0.45)' : 'rgba(22, 18, 13, 0.36)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp grass blade noise
  for (let i = 0; i < 4200; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const h = 4 + rnd() * 9;
    const lean = (rnd() - 0.5) * 4;
    ctx.strokeStyle =
      rnd() > 0.52 ? 'rgba(54, 88, 42, 0.65)' : 'rgba(18, 34, 18, 0.72)';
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
  map.repeat.set(12, 12);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(12, 12);

  return { map, bumpMap };
}

function makeDirtPathTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#33251b';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(7114);
  for (let i = 0; i < 1200; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 1.5 + rnd() * 5.5;
    ctx.fillStyle = rnd() > 0.4 ? 'rgba(68, 52, 38, 0.55)' : 'rgba(26, 18, 12, 0.6)';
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
  map.repeat.set(2, 6);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 6);

  return { map, bumpMap };
}

/**
 * Builds the vastly expanded, richly detailed 3-Story Haunted Estate & Storm Grounds (32m x 24m + Yard):
 * - Ground Floor: Checkered Marble Foyer, Lounge/Living Room, Butcher Kitchen, Banquet Dining, Locked Study (West & East loops)
 * - Upper Floor: Grand Gallery, Master Suite, Guest Suite, Attic Window Overlook
 * - Basement: Slaughter Locker Hall, Electrical Breaker Room, Cellar Loop
 * - Natural Yard: Textured Grass Terrain, Dirt Driveway Path, 3D Instanced Grass Tufts, Leafy Gnarled Trees, Iron Escape Gate & Shed
 * - Easy/Medium/Hard strictly atmospheric & lit; Impossible strictly pitch black (0 interior lights).
 */
export function buildHauntedHouseWorld(): HauntedHouseWorld {
  const group = new THREE.Group();
  const wallColliders: WallColliderBox[] = [];
  const stairSlopes: StairSlopeDef[] = [];
  const doors: DoorRuntime[] = [];
  const hidingSpots: HidingSpotDef[] = [];
  const pickups: HousePickupItem[] = [];
  const houseInteriorLights: THREE.PointLight[] = [];
  const lampEntries: HouseLampEntry[] = [];
  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  let activeDifficulty: JafaritoDifficulty = 'medium';

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    geoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const floorTexs = makeWoodPlankTextures('#523727', '#3f281b');
  const marbleTexs = makeMarbleFoyerTextures();
  const wallTexs = makeWallpaperTextures('#51493f', '#3d362d');
  const stoneTexs = makeStoneTileTextures();
  const grassTexs = makeGrassGroundTextures();
  const dirtTexs = makeDirtPathTextures();

  texs.push(
    floorTexs.map,
    floorTexs.bumpMap,
    marbleTexs.map,
    marbleTexs.bumpMap,
    wallTexs.map,
    wallTexs.bumpMap,
    stoneTexs.map,
    stoneTexs.bumpMap,
    grassTexs.map,
    grassTexs.bumpMap,
    dirtTexs.map,
    dirtTexs.bumpMap
  );

  const woodFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTexs.map,
      bumpMap: floorTexs.bumpMap,
      bumpScale: 0.025,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const constrainedGpu = isConstrainedMobileGpu();
  const marbleMat = trackMat(
    constrainedGpu
      ? new THREE.MeshStandardMaterial({
          map: marbleTexs.map,
          bumpMap: marbleTexs.bumpMap,
          bumpScale: 0.018,
          roughness: 0.34,
          metalness: 0.06,
        })
      : new THREE.MeshPhysicalMaterial({
          map: marbleTexs.map,
          bumpMap: marbleTexs.bumpMap,
          bumpScale: 0.018,
          roughness: 0.34,
          metalness: 0.06,
          clearcoat: 0.42,
          clearcoatRoughness: 0.16,
        })
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTexs.map,
      bumpMap: wallTexs.bumpMap,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const basementMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTexs.map,
      bumpMap: stoneTexs.bumpMap,
      bumpScale: 0.032,
      roughness: 0.88,
      metalness: 0.08,
    })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#341e14',
      bumpMap: floorTexs.bumpMap,
      bumpScale: 0.015,
      roughness: 0.76,
    })
  );
  const doorWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#61331c',
      bumpMap: floorTexs.bumpMap,
      bumpScale: 0.018,
      roughness: 0.64,
    })
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.34, metalness: 0.8 })
  );
  const ironGateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.85 })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#b48a3e', roughness: 0.28, metalness: 0.84 })
  );
  const yardGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTexs.map,
      bumpMap: grassTexs.bumpMap,
      bumpScale: 0.04,
      roughness: 0.94,
    })
  );
  const dirtPathMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtTexs.map,
      bumpMap: dirtTexs.bumpMap,
      bumpScale: 0.035,
      roughness: 0.92,
    })
  );
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b301c', roughness: 0.92 })
  );
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#3b4048', roughness: 0.9, metalness: 0.06 })
  );
  const windowGlassMat = trackMat(
    constrainedGpu
      ? new THREE.MeshStandardMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.24,
          roughness: 0.16,
          metalness: 0.12,
          depthWrite: false,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.24,
          roughness: 0.12,
          metalness: 0.15,
          depthWrite: false,
        })
  );
  const fabricMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#6b1d21', roughness: 0.88 })
  );
  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#5b1b22', roughness: 0.94 })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#261912', roughness: 0.96 })
  );

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    yCenter: number,
    z: number,
    mat: THREE.Material,
    solid = true
  ) => {
    const g = trackGeom(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, yCenter, z);
    mesh.receiveShadow = true;
    mesh.castShadow = h > 0.6;
    group.add(mesh);
    if (solid) {
      wallColliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: yCenter - h / 2,
        maxY: yCenter + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
    }
    return mesh;
  };

  /**
   * Builds an exterior wall section with a real framed glass window opening overlooking the yard/forest!
   */
  const addWindowWallSegment = (
    axis: 'x' | 'z',
    centerX: number,
    floorY: number,
    centerZ: number,
    length: number,
    winWidth: number,
    thickness = 0.45
  ) => {
    const wallH = 3.7;
    const sillH = 1.05;
    const lintelH = 0.9;
    const paneH = wallH - sillH - lintelH;
    const sideLen = Math.max(0.4, (length - winWidth) * 0.5);

    if (axis === 'x') {
      addBox(sideLen, wallH, thickness, centerX - winWidth * 0.5 - sideLen * 0.5, floorY + wallH * 0.5, centerZ, wallMat, true);
      addBox(sideLen, wallH, thickness, centerX + winWidth * 0.5 + sideLen * 0.5, floorY + wallH * 0.5, centerZ, wallMat, true);
      addBox(winWidth, sillH, thickness, centerX, floorY + sillH * 0.5, centerZ, wallMat, true);
      addBox(winWidth, lintelH, thickness, centerX, floorY + wallH - lintelH * 0.5, centerZ, wallMat, true);

      // Wooden mullions & glass pane
      addBox(winWidth, 0.1, thickness + 0.08, centerX, floorY + sillH + 0.05, centerZ, darkWoodMat, false);
      addBox(winWidth, 0.1, thickness + 0.08, centerX, floorY + wallH - lintelH - 0.05, centerZ, darkWoodMat, false);
      addBox(0.08, paneH, thickness + 0.04, centerX, floorY + sillH + paneH * 0.5, centerZ, darkWoodMat, false);
      addBox(winWidth - 0.12, paneH - 0.1, 0.04, centerX, floorY + sillH + paneH * 0.5, centerZ, windowGlassMat, true);
    } else {
      addBox(thickness, wallH, sideLen, centerX, floorY + wallH * 0.5, centerZ - winWidth * 0.5 - sideLen * 0.5, wallMat, true);
      addBox(thickness, wallH, sideLen, centerX, floorY + wallH * 0.5, centerZ + winWidth * 0.5 + sideLen * 0.5, wallMat, true);
      addBox(thickness, sillH, winWidth, centerX, floorY + sillH * 0.5, centerZ, wallMat, true);
      addBox(thickness, lintelH, winWidth, centerX, floorY + wallH - lintelH * 0.5, centerZ, wallMat, true);

      addBox(thickness + 0.08, 0.1, winWidth, centerX, floorY + sillH + 0.05, centerZ, darkWoodMat, false);
      addBox(thickness + 0.08, 0.1, winWidth, centerX, floorY + wallH - lintelH - 0.05, centerZ, darkWoodMat, false);
      addBox(thickness + 0.04, paneH, 0.08, centerX, floorY + sillH + paneH * 0.5, centerZ, darkWoodMat, false);
      addBox(0.04, paneH - 0.1, winWidth - 0.12, centerX, floorY + sillH + paneH * 0.5, centerZ, windowGlassMat, true);
    }
  };

  // --- YARD & LUSH FOREST GROUNDS (surrounds entire mansion so windows never look into a void!) ---
  // Main grass meadow extending far past boundaries
  addBox(74, 0.4, 30, 0, -0.2, 26.8, yardGrassMat, false);
  addBox(16, 0.4, 42, -24, -0.2, -3, yardGrassMat, false);
  addBox(16, 0.4, 42, 24, -0.2, -3, yardGrassMat, false);
  addBox(74, 0.4, 18, 0, -0.2, -21, yardGrassMat, false);

  // Winding Packed-Earth Driveway Trail & Stepping Stones leading to Open Exit Gate (z = 27.5)
  addBox(3.8, 0.06, 14.5, 0, 0.03, 21.8, dirtPathMat, false);
  addBox(3.2, 0.06, 5.2, 4.8, 0.03, 18.2, dirtPathMat, false); // Spur path to Tool Shed
  for (let s = 0; s < 5; s++) {
    addBox(2.2, 0.05, 1.1, (s % 2 === 0 ? -0.2 : 0.2), 0.055, 15.8 + s * 2.5, basementMat, false);
  }

  // Grand Front Porch Deck + Pillars + Roof Canopy (x: -5.5..5.5, z: 12..15.2)
  addBox(11.0, 0.24, 3.2, 0, 0.12, 13.6, darkWoodMat, false);
  addBox(11.4, 0.28, 3.5, 0, 3.7, 13.6, darkWoodMat, false);
  addBox(0.38, 3.6, 0.38, -5.0, 1.8, 15.0, darkWoodMat, true);
  addBox(0.38, 3.6, 0.38, -2.2, 1.8, 15.0, darkWoodMat, true);
  addBox(0.38, 3.6, 0.38, 2.2, 1.8, 15.0, darkWoodMat, true);
  addBox(0.38, 3.6, 0.38, 5.0, 1.8, 15.0, darkWoodMat, true);
  // Porch railing leaving center stairs clear
  addBox(3.0, 0.9, 0.22, -3.6, 0.68, 15.0, darkWoodMat, true);
  addBox(3.0, 0.9, 0.22, 3.6, 0.68, 15.0, darkWoodMat, true);

  // Stone Perimeter Walls & Open Iron Exit Gate at z = 27.5
  addBox(16.0, 2.8, 0.55, -10.8, 1.4, 27.6, basementMat, true);
  addBox(16.0, 2.8, 0.55, 10.8, 1.4, 27.6, basementMat, true);
  addBox(0.8, 3.5, 0.8, -2.6, 1.75, 27.6, basementMat, true);
  addBox(0.8, 3.5, 0.8, 2.6, 1.75, 27.6, basementMat, true);
  // Swung-open wrought-iron exit gates flanking driveway
  addBox(0.18, 2.8, 2.3, -2.45, 1.4, 28.8, ironGateMat, true);
  addBox(0.18, 2.8, 2.3, 2.45, 1.4, 28.8, ironGateMat, true);
  // Side wooden yard fences
  addBox(0.48, 2.8, 16.5, -18.5, 1.4, 19.8, darkWoodMat, true);
  addBox(0.48, 2.8, 16.5, 18.5, 1.4, 19.8, darkWoodMat, true);
  addBox(3.0, 2.8, 0.48, -17.3, 1.4, 12.0, darkWoodMat, true);
  addBox(3.0, 2.8, 0.48, 17.3, 1.4, 12.0, darkWoodMat, true);

  // Multi-Part Gnarled Leafy Trees & Boulders framing grounds & window sightlines
  const addYardTree = (tx: number, tz: number, h: number, scale = 1) => {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(tx, 0, tz);

    const trunk = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.18 * scale, 0.4 * scale, h, 8)),
      barkMat
    );
    trunk.position.y = h * 0.5;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    // 3 organic canopy clusters + splayed branches
    const canopyCenters = [
      [0, h * 0.96, 0, 1.45 * scale],
      [-0.7 * scale, h * 0.82, 0.4 * scale, 1.05 * scale],
      [0.68 * scale, h * 0.84, -0.35 * scale, 1.12 * scale],
    ];
    for (const [cx, cy, cz, cr] of canopyCenters) {
      const bush = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(cr, 1)), foliageMat);
      bush.position.set(cx, cy, cz);
      bush.scale.set(1.15, 0.78, 1.08);
      bush.castShadow = true;
      treeGroup.add(bush);
    }
    group.add(treeGroup);
  };

  const treeCoords: Array<[number, number, number, number]> = [
    [-11.5, 17.5, 5.2, 1.1],
    [-14.5, 23.0, 5.6, 1.2],
    [-6.2, 23.8, 4.9, 0.95],
    [5.8, 24.5, 5.4, 1.05],
    [15.8, 24.8, 5.8, 1.15],
    [-20.5, 12.0, 6.0, 1.25],
    [-21.0, 2.0, 5.6, 1.1],
    [-20.0, -8.0, 5.8, 1.2],
    [20.5, 10.0, 5.8, 1.2],
    [20.8, -4.0, 5.5, 1.15],
    [-8.0, -17.0, 6.2, 1.25],
    [7.5, -17.2, 6.0, 1.2],
  ];
  for (const [tx, tz, th, sc] of treeCoords) {
    addYardTree(tx, tz, th, sc);
  }

  // Natural mossy boulders near tree bases
  const boulderGeom = trackGeom(new THREE.DodecahedronGeometry(0.62, 1));
  const boulderCoords: Array<[number, number, number]> = [
    [-7.4, 16.5, 1.1],
    [-13.0, 20.5, 1.35],
    [4.4, 21.8, 0.9],
    [7.2, 15.2, 1.0],
  ];
  for (const [bx, bz, bs] of boulderCoords) {
    const rock = new THREE.Mesh(boulderGeom, rockMat);
    rock.position.set(bx, 0.35 * bs, bz);
    rock.scale.set(bs * 1.2, bs * 0.72, bs);
    rock.receiveShadow = true;
    rock.castShadow = true;
    group.add(rock);
  }

  // Instanced 3D Grass Tufts scattered organically across yard & driveway edges (high FPS!)
  const tuftGeom = trackGeom(new THREE.ConeGeometry(0.16, 0.42, 4));
  tuftGeom.translate(0, 0.21, 0);
  const tuftCount = 170;
  const grassInst = new THREE.InstancedMesh(tuftGeom, foliageMat, tuftCount);
  const dummy = new THREE.Object3D();
  const rnd = makeSeededRand(31415);
  const tint = new THREE.Color();
  for (let i = 0; i < tuftCount; i++) {
    let gx = (rnd() - 0.5) * 35;
    const gz = 12.6 + rnd() * 14.4;
    if (Math.abs(gx) < 2.3) gx += gx < 0 ? -2.6 : 2.6; // Keep main dirt driveway clear
    if (gx > 7.8 && gx < 16.2 && gz > 14.5 && gz < 23.2) gx -= 9.5; // Keep inside shed clear
    dummy.position.set(gx, 0.0, gz);
    dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.25);
    const s = 0.75 + rnd() * 0.7;
    dummy.scale.set(s, 0.8 + rnd() * 0.85, s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.32 + (rnd() - 0.5) * 0.05, 0.35, 0.16 + rnd() * 0.1);
    grassInst.setColorAt(i, tint);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // Yard Tool Shed (x: 8.5..15.8, z: 15.0..22.8, doorway at x=8.5, z=17.0..19.2)
  addBox(7.4, 0.14, 7.8, 12.15, 0.07, 18.9, basementMat, false);
  addBox(7.8, 0.32, 8.2, 12.15, 3.65, 18.9, darkWoodMat, false);
  addBox(0.42, 3.5, 7.8, 15.65, 1.75, 18.9, wallMat, true);
  addBox(7.4, 3.5, 0.42, 12.15, 1.75, 22.6, wallMat, true);
  addBox(7.4, 3.5, 0.42, 12.15, 1.75, 15.1, wallMat, true);
  // Shed West wall leaving door at z: 17.0..19.2 (width 2.2)
  addBox(0.42, 3.5, 2.0, 8.5, 1.75, 16.0, wallMat, true);
  addBox(0.42, 3.5, 3.6, 8.5, 1.75, 21.0, wallMat, true);
  addBox(0.42, 0.9, 2.2, 8.5, 3.1, 18.1, wallMat, false);

  // Shed Wooden Crate (Crowbar opens -> Study Key)
  const shedCratePos = new THREE.Vector3(13.6, 0, 20.5);
  const shedCrateMesh = new THREE.Group();
  shedCrateMesh.position.copy(shedCratePos);
  const crateBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.35, 1.0, 1.35)), doorWoodMat);
  crateBox.position.y = 0.5;
  crateBox.castShadow = true;
  shedCrateMesh.add(crateBox);
  const crateLid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.42, 0.12, 1.42)), darkWoodMat);
  crateLid.position.y = 1.06;
  crateLid.name = 'crateLid';
  shedCrateMesh.add(crateLid);
  group.add(shedCrateMesh);
  wallColliders.push({
    minX: 12.92,
    maxX: 14.28,
    minY: 0,
    maxY: 1.3,
    minZ: 19.82,
    maxZ: 21.18,
  });

  // --- GROUND FLOOR SLAB (y = 0) WITH BASEMENT STAIRWELL CUTOUT (x: -13.8..-10.0, z: -9.6..-1.2) ---
  addBox(26.0, 0.3, 24.0, 3.0, -0.15, 0.0, woodFloorMat, false);
  addBox(2.2, 0.3, 24.0, -14.9, -0.15, 0.0, woodFloorMat, false);
  addBox(3.8, 0.3, 13.2, -11.9, -0.15, 5.4, woodFloorMat, false);
  addBox(3.8, 0.3, 2.4, -11.9, -0.15, -10.8, woodFloorMat, false);
  // Checkered Marble Grand Foyer Floor Overlay (+0.025 on Y to prevent Z-fighting)
  addBox(8.8, 0.04, 23.6, 0, 0.025, 0, marbleMat, false);

  // --- UPPER FLOOR SLAB (y = 4.0) WITH UPPER STAIRWELL CUTOUT (x: 11.0..15.0, z: 0.6..10.0) ---
  addBox(27.0, 0.3, 24.0, -2.5, 3.85, 0.0, woodFloorMat, false);
  addBox(1.0, 0.3, 24.0, 15.5, 3.85, 0.0, woodFloorMat, false);
  addBox(4.0, 0.3, 12.6, 13.0, 3.85, -5.7, woodFloorMat, false);
  addBox(4.0, 0.3, 2.0, 13.0, 3.85, 11.0, woodFloorMat, false);

  // Mansion Roof Slab + Subtle Overhang Trim (y = 8.0)
  addBox(32.8, 0.45, 24.8, 0, 8.0, 0, darkWoodMat, false);

  // --- BASEMENT CELLAR (y = -3.8..0, x: -14.5..14.5, z: -11.5..11.0) ---
  addBox(29.2, 0.32, 22.8, 0, -3.96, -0.25, basementMat, false);
  addBox(29.4, 3.8, 0.45, 0, -1.9, -11.6, basementMat, true);
  addBox(29.4, 3.8, 0.45, 0, -1.9, 11.1, basementMat, true);
  addBox(0.45, 3.8, 22.8, -14.6, -1.9, -0.25, basementMat, true);
  addBox(0.45, 3.8, 22.8, 14.6, -1.9, -0.25, basementMat, true);
  // Central Cellar Divider Pillars creating loopable East/West Slaughter & Breaker hallways
  addBox(0.55, 3.8, 9.2, -1.2, -1.9, -1.0, basementMat, true);
  addBox(7.2, 3.8, 0.55, 5.5, -1.9, 0.2, basementMat, true);

  // Basement Staircase (wide smooth walk slope in x: -13.8..-10.0, z: -1.2 -> -9.6)
  stairSlopes.push({
    id: 'stair_basement',
    minX: -13.8,
    maxX: -10.0,
    zStart: -1.2,
    yStart: 0.0,
    zEnd: -9.6,
    yEnd: -3.8,
  });
  for (let s = 0; s < 16; s++) {
    const t = (s + 0.5) / 16;
    const sy = THREE.MathUtils.lerp(0, -3.8, t);
    const sz = THREE.MathUtils.lerp(-1.2, -9.6, t);
    addBox(3.4, 0.26, 0.56, -11.9, sy - 0.13, sz, basementMat, false);
  }
  addBox(0.25, 1.0, 8.6, -9.85, 0.5, -5.4, darkWoodMat, true);

  // --- GROUND FLOOR EXTERIOR WALLS WITH FRAMED WINDOWS & DOORWAYS (y = 0..3.7) ---
  // North Back Wall (z = -12.0, x: -16..16) with central arched Gallery window
  addWindowWallSegment('x', 0, 0, -12.0, 32.0, 3.8, 0.45);
  // West Exterior Wall (x = -16.0, z: -12..12) with 2 framed windows
  addWindowWallSegment('z', -16.0, 0, -6.0, 12.0, 2.8, 0.45);
  addWindowWallSegment('z', -16.0, 0, 6.0, 12.0, 2.8, 0.45);
  // East Exterior Wall (x = 16.0, z: -12..12) with 2 framed windows
  addWindowWallSegment('z', 16.0, 0, -6.0, 12.0, 2.8, 0.45);
  addWindowWallSegment('z', 16.0, 0, 6.0, 12.0, 2.8, 0.45);
  // South Front Wall (z = 12.0) leaving Front Escape Door at x: -1.2..+1.2 + front windows
  addWindowWallSegment('x', -8.6, 0, 12.0, 14.8, 2.8, 0.45);
  addWindowWallSegment('x', 8.6, 0, 12.0, 14.8, 2.8, 0.45);
  addBox(2.4, 0.9, 0.45, 0, 3.25, 12.0, wallMat, false);

  // Ground Interior Walls (x = -4.5 West Wing, x = +4.5 East Wing)
  addBox(0.4, 3.7, 4.3, -4.5, 1.85, -9.85, wallMat, true);
  addBox(0.4, 3.7, 9.6, -4.5, 1.85, -0.5, wallMat, true);
  addBox(0.4, 3.7, 5.3, -4.5, 1.85, 9.35, wallMat, true);
  addBox(0.4, 0.95, 2.4, -4.5, 3.22, -6.5, wallMat, false);
  addBox(0.4, 0.95, 2.4, -4.5, 3.22, 5.5, wallMat, false);
  // West Wing Divider at z = 0 leaving wide Loop Archway (x: -8.6..-5.8)
  addBox(7.4, 3.7, 0.4, -12.3, 1.85, 0.0, wallMat, true);
  addBox(1.3, 3.7, 0.4, -5.15, 1.85, 0.0, wallMat, true);
  addBox(2.8, 0.95, 0.4, -7.2, 3.22, 0.0, wallMat, false);

  // East Wing Wall at x = 4.5 (Locked Study door at z=-7.7..-5.3, Open Dining Archway z=4.0..7.8)
  addBox(0.4, 3.7, 4.3, 4.5, 1.85, -9.85, wallMat, true);
  addBox(0.4, 3.7, 9.3, 4.5, 1.85, -0.65, wallMat, true);
  addBox(0.4, 3.7, 4.2, 4.5, 1.85, 9.9, wallMat, true);
  addBox(0.4, 0.95, 2.4, 4.5, 3.22, -6.5, wallMat, false);
  addBox(0.4, 0.95, 3.8, 4.5, 3.22, 5.9, wallMat, false);
  // East Wing Study/Dining divider at z = -1.0
  addBox(11.5, 3.7, 0.4, 10.25, 1.85, -1.0, wallMat, true);

  // Ground -> Upper Floor Grand Staircase (x: 11.0..15.0, z: 10.0 -> 0.6)
  stairSlopes.push({
    id: 'stair_upper',
    minX: 11.0,
    maxX: 15.0,
    zStart: 10.0,
    yStart: 0.0,
    zEnd: 0.6,
    yEnd: 4.0,
  });
  for (let s = 0; s < 18; s++) {
    const t = (s + 0.5) / 18;
    const sy = THREE.MathUtils.lerp(0, 4.0, t);
    const sz = THREE.MathUtils.lerp(10.0, 0.6, t);
    addBox(3.6, 0.25, 0.55, 13.0, sy - 0.125, sz, darkWoodMat, false);
    if (s % 4 === 0) {
      addBox(0.14, 1.0, 0.14, 11.2, sy + 0.46, sz, darkWoodMat, false);
    }
  }
  addBox(0.25, 1.0, 9.6, 10.85, 4.5, 5.3, darkWoodMat, true);

  // --- UPPER FLOOR WALLS & SUITE LOOP (y = 4.0..7.7) ---
  addWindowWallSegment('x', 0, 4.0, -12.0, 32.0, 3.6, 0.45);
  addWindowWallSegment('x', 0, 4.0, 12.0, 32.0, 4.2, 0.45);
  addWindowWallSegment('z', -16.0, 4.0, -6.0, 12.0, 2.8, 0.45);
  addWindowWallSegment('z', -16.0, 4.0, 6.0, 12.0, 2.8, 0.45);
  addWindowWallSegment('z', 16.0, 4.0, 0.0, 24.0, 3.4, 0.45);

  // Upper West Suites Wall at x = -4.5 (Master Door z=-7.7..-5.3, Guest Door z=4.3..6.7)
  addBox(0.4, 3.7, 4.3, -4.5, 5.85, -9.85, wallMat, true);
  addBox(0.4, 3.7, 9.6, -4.5, 5.85, -0.5, wallMat, true);
  addBox(0.4, 3.7, 5.3, -4.5, 5.85, 9.35, wallMat, true);
  addBox(0.4, 0.95, 2.4, -4.5, 7.22, -6.5, wallMat, false);
  addBox(0.4, 0.95, 2.4, -4.5, 7.22, 5.5, wallMat, false);
  // Upper West Loop Archway between Master & Guest suites at z = 0 (x: -10.8..-7.8)
  addBox(5.2, 3.7, 0.4, -13.4, 5.85, 0.0, wallMat, true);
  addBox(3.3, 3.7, 0.4, -6.15, 5.85, 0.0, wallMat, true);
  addBox(3.0, 0.95, 0.4, -9.3, 7.22, 0.0, wallMat, false);

  // --- CARPETS, PILLARS, PORTRAITS & MANSION FURNITURE ---
  // Crimson Runner Carpets (offset strictly +0.055 over floor to prevent Z-fighting)
  addBox(3.6, 0.04, 20.5, 0, 0.055, 0.0, rugMat, false);
  addBox(3.4, 0.04, 18.0, 0, 4.025, 0.0, rugMat, false);
  addBox(6.8, 0.04, 5.4, -10.4, 0.025, 6.4, rugMat, false);

  // Foyer Architectural Pillars flanking marble hall
  for (const [px, pz] of [
    [-3.6, -4.0],
    [3.6, -4.0],
    [-3.6, 4.2],
    [3.6, 4.2],
  ]) {
    addBox(0.55, 3.7, 0.55, px, 1.85, pz, darkWoodMat, true);
  }

  const addWallPainting = (x: number, y: number, z: number, rotY: number) => {
    const frame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.5, 1.15, 0.09)), brassMat);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    const canvas = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.25, 0.9, 0.11)), fabricMat);
    frame.add(canvas);
    group.add(frame);
  };
  addWallPainting(0, 2.2, -11.68, 0);
  addWallPainting(-4.22, 2.2, 0.0, Math.PI / 2);
  addWallPainting(4.22, 2.2, 0.0, -Math.PI / 2);
  addWallPainting(0, 6.2, -11.68, 0);

  // Bookshelves & Cabinets
  addBox(0.75, 2.8, 3.4, 15.3, 1.4, -5.2, darkWoodMat, true);
  addBox(0.75, 2.6, 3.0, 15.3, 5.3, -5.2, darkWoodMat, true);
  // East Dining Banquet Table
  addBox(2.2, 0.88, 5.2, 7.8, 0.44, 6.0, darkWoodMat, true);

  // --- INTERACTIVE HINGED DOORS WITH TRIM FRAMES ---
  const addDoor = (
    id: string,
    labelAr: string,
    hingeX: number,
    floorY: number,
    hingeZ: number,
    axis: 'x' | 'z',
    width = 2.4,
    lockedKey: DoorRuntime['lockedKey'] = 'none'
  ) => {
    // Timber jamb frame around doorway opening
    if (axis === 'x') {
      addBox(0.18, 2.85, 0.56, hingeX - 0.05, floorY + 1.42, hingeZ, darkWoodMat, false);
      addBox(0.18, 2.85, 0.56, hingeX + width + 0.05, floorY + 1.42, hingeZ, darkWoodMat, false);
    } else {
      addBox(0.56, 2.85, 0.18, hingeX, floorY + 1.42, hingeZ - 0.05, darkWoodMat, false);
      addBox(0.56, 2.85, 0.18, hingeX, floorY + 1.42, hingeZ + width + 0.05, darkWoodMat, false);
    }

    const pivot = new THREE.Group();
    pivot.position.set(hingeX, floorY, hingeZ);
    const leafW = axis === 'x' ? width : 0.16;
    const leafD = axis === 'z' ? width : 0.16;
    const leafGeom = trackGeom(new THREE.BoxGeometry(leafW, 2.75, leafD));
    const leaf = new THREE.Mesh(leafGeom, lockedKey === 'front_exit' ? darkWoodMat : doorWoodMat);
    leaf.position.set(axis === 'x' ? width / 2 : 0, 1.375, axis === 'z' ? width / 2 : 0);
    leaf.castShadow = true;
    pivot.add(leaf);

    const knob = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.09, 12, 12)), brassMat);
    knob.position.set(
      axis === 'x' ? width * 0.85 : 0.11,
      1.15,
      axis === 'z' ? width * 0.85 : 0.11
    );
    pivot.add(knob);
    group.add(pivot);

    const collider: WallColliderBox =
      axis === 'x'
        ? {
            minX: hingeX,
            maxX: hingeX + width,
            minY: floorY,
            maxY: floorY + 2.8,
            minZ: hingeZ - 0.18,
            maxZ: hingeZ + 0.18,
            doorId: id,
          }
        : {
            minX: hingeX - 0.18,
            maxX: hingeX + 0.18,
            minY: floorY,
            maxY: floorY + 2.8,
            minZ: hingeZ,
            maxZ: hingeZ + width,
            doorId: id,
          };
    wallColliders.push(collider);

    doors.push({
      id,
      labelAr,
      hingePos: new THREE.Vector3(hingeX, floorY, hingeZ),
      pivot,
      collider,
      isOpen: false,
      targetAngle: 0,
      currentAngle: 0,
      lockedKey,
      width,
      height: 2.75,
      axis,
    });
  };

  addDoor('door_kitchen', 'باب مطبخ السفاح', -4.5, 0, -7.7, 'z', 2.4, 'none');
  addDoor('door_living', 'باب الصالة الكبيرة', -4.5, 0, 4.3, 'z', 2.4, 'none');
  addDoor('door_study', 'باب مكتب جعفريتو', 4.5, 0, -7.7, 'z', 2.4, 'study_key');
  addDoor('door_shed', 'باب المخزن الخارجي', 8.5, 0, 17.0, 'z', 2.2, 'none');
  addDoor('door_master_bed', 'باب الجناح الرئيسي', -4.5, 4.0, -7.7, 'z', 2.4, 'none');
  addDoor('door_guest_bed', 'باب غرفة الضيوف', -4.5, 4.0, 4.3, 'z', 2.4, 'none');
  addDoor('front_exit_door', 'البوابة الإلكترونية للهروب', -1.2, 0, 12.0, 'x', 2.4, 'front_exit');

  // --- FURNITURE & HIDING SPOTS ---
  const addFurnitureBed = (x: number, floorY: number, z: number) => {
    addBox(2.8, 0.25, 2.2, x, floorY + 0.82, z, darkWoodMat, true);
    addBox(2.6, 0.22, 2.0, x, floorY + 1.04, z, fabricMat, false);
    addBox(0.2, 0.72, 0.2, x - 1.25, floorY + 0.36, z - 0.95, darkWoodMat, false);
    addBox(0.2, 0.72, 0.2, x + 1.25, floorY + 0.36, z - 0.95, darkWoodMat, false);
    addBox(0.2, 0.72, 0.2, x - 1.25, floorY + 0.36, z + 0.95, darkWoodMat, false);
    addBox(0.2, 0.72, 0.2, x + 1.25, floorY + 0.36, z + 0.95, darkWoodMat, false);
  };

  const addCloset = (id: string, labelAr: string, x: number, floorY: number, z: number, facingYaw: number) => {
    const cg = new THREE.Group();
    cg.position.set(x, floorY, z);
    cg.rotation.y = facingYaw;
    const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.5, 2.55, 1.15)), darkWoodMat);
    body.position.y = 1.275;
    cg.add(body);
    const slit = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.84, 0.14, 0.05)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#050507' }))
    );
    slit.position.set(0, 1.56, 0.59);
    cg.add(slit);
    group.add(cg);

    wallColliders.push({
      minX: x - 0.75,
      maxX: x + 0.75,
      minY: floorY,
      maxY: floorY + 2.55,
      minZ: z - 0.58,
      maxZ: z + 0.58,
    });

    const fwdX = Math.sin(facingYaw);
    const fwdZ = Math.cos(facingYaw);
    hidingSpots.push({
      id,
      labelAr,
      kind: 'closet',
      standPos: new THREE.Vector3(x + fwdX * 1.32, floorY, z + fwdZ * 1.32),
      hidePos: new THREE.Vector3(x + fwdX * 0.22, floorY, z + fwdZ * 0.22),
      peekYaw: facingYaw,
      floorY,
    });
  };

  // Kitchen Counter (x: -14..-9.5, z: -10.8)
  addBox(4.2, 0.95, 1.2, -11.5, 0.475, -10.8, darkWoodMat, true);

  // Living Room Hiding Table (x: -10.8, z: 6.8)
  addBox(2.9, 0.16, 1.75, -10.8, 0.96, 6.8, darkWoodMat, false);
  addBox(0.18, 0.88, 1.5, -12.1, 0.44, 6.8, darkWoodMat, true);
  addBox(0.18, 0.88, 1.5, -9.5, 0.44, 6.8, darkWoodMat, true);
  hidingSpots.push({
    id: 'hide_living_table',
    labelAr: 'الاختباء تحت طاولة الصالة',
    kind: 'table',
    standPos: new THREE.Vector3(-10.8, 0, 4.6),
    hidePos: new THREE.Vector3(-10.8, 0, 6.8),
    peekYaw: Math.PI,
    floorY: 0,
  });

  addCloset('hide_foyer_closet', 'الاختباء داخل خزانة البهو', -3.2, 0, -10.6, 0);
  addCloset('hide_kitchen_pantry', 'الاختباء في خزانة المطبخ', -6.2, 0, -10.6, 0);
  addCloset('hide_guest_closet', 'الاختباء في خزانة الضيوف', -13.8, 4.0, 9.6, Math.PI * 0.5);
  addCloset('hide_basement_locker', 'الاختباء في خزانة القبو', 11.5, -3.8, -8.5, -Math.PI * 0.5);

  addFurnitureBed(-12.2, 4.0, -8.6);
  hidingSpots.push({
    id: 'hide_master_bed',
    labelAr: 'الاختباء تحت السرير الملكي',
    kind: 'under_bed',
    standPos: new THREE.Vector3(-12.2, 4.0, -6.2),
    hidePos: new THREE.Vector3(-12.2, 4.0, -8.5),
    peekYaw: 0,
    floorY: 4.0,
  });

  // Study Desk + Basement Metal Slaughter Prep Table
  addBox(3.0, 0.9, 1.4, 12.2, 0.45, -9.8, darkWoodMat, true);
  addBox(3.2, 0.92, 1.45, 5.6, -3.34, 6.2, metalMat, true);

  // --- BREAKER BOX IN BASEMENT (x=2.2, z=-10.8) ---
  const breakerPos = new THREE.Vector3(2.2, -3.8, -10.4);
  addBox(1.2, 1.4, 0.36, 2.2, -2.35, -11.2, metalMat, false);
  const breakerLedMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  const breakerLedMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.2, 0.2, 0.1)),
    breakerLedMat
  );
  breakerLedMesh.position.set(2.2, -1.9, -11.0);
  group.add(breakerLedMesh);

  // --- PICKUP ITEMS ---
  const addPickup = (
    id: string,
    kind: JafaritoItemKind,
    labelAr: string,
    x: number,
    y: number,
    z: number
  ) => {
    const itemGroup = new THREE.Group();
    itemGroup.position.set(x, y, z);

    const colorHex =
      kind === 'fuse'
        ? '#38bdf8'
        : kind === 'crowbar'
        ? '#f97316'
        : kind === 'study_key'
        ? '#eab308'
        : kind === 'master_key'
        ? '#facc15'
        : kind === 'keypad_note'
        ? '#f8fafc'
        : '#22c55e';

    const itemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.48,
        roughness: 0.28,
        metalness: kind === 'keypad_note' ? 0.05 : 0.65,
      })
    );

    let g: THREE.BufferGeometry;
    if (kind === 'fuse' || kind === 'battery') {
      g = trackGeom(new THREE.CylinderGeometry(0.085, 0.085, 0.3, 12));
    } else if (kind === 'crowbar') {
      g = trackGeom(new THREE.BoxGeometry(0.72, 0.09, 0.12));
    } else if (kind === 'keypad_note') {
      g = trackGeom(new THREE.BoxGeometry(0.36, 0.04, 0.46));
    } else {
      g = trackGeom(new THREE.TorusGeometry(0.12, 0.036, 8, 16));
    }
    const mesh = new THREE.Mesh(g, itemMat);
    itemGroup.add(mesh);
    group.add(itemGroup);

    pickups.push({
      id,
      kind,
      labelAr,
      pos: new THREE.Vector3(x, y, z),
      mesh: itemGroup,
      collected: false,
    });
  };

  addPickup('fuse_1', 'fuse', 'فيوز كهربائي #1', -11.5, 1.12, -10.8);
  addPickup('fuse_2', 'fuse', 'فيوز كهربائي #2', -8.2, 4.95, 9.6);
  addPickup('fuse_3', 'fuse', 'فيوز كهربائي #3', 5.6, -2.75, 6.2);
  addPickup('crowbar', 'crowbar', 'عتلة حديدية (Crowbar)', -10.2, 1.14, 6.8);
  addPickup('study_key', 'study_key', 'مفتاح مكتب جعفريتو', 13.6, 0.48, 20.5);
  addPickup('keypad_note', 'keypad_note', 'ورقة الرمز السري (4 أرقام)', 12.2, 0.98, -9.8);
  addPickup('master_key', 'master_key', 'المفتاح الرئيسي للهروب', -12.2, 5.2, -8.6);
  addPickup('battery_1', 'battery', 'بطارية كشاف', 2.4, 0.9, -9.2);
  addPickup('battery_2', 'battery', 'بطارية كشاف', 12.8, 4.35, -8.5);
  addPickup('battery_3', 'battery', 'بطارية كشاف', -6.8, -3.3, 3.5);

  // --- CEILING FIXTURES & POINT LIGHTS (LIT IN EASY/MEDIUM/HARD, ZERO LIGHTS IN IMPOSSIBLE) ---
  const fixtureCordGeom = trackGeom(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8));
  const fixtureShadeGeom = trackGeom(new THREE.ConeGeometry(0.26, 0.18, 12, 1, true));
  const fixtureBulbGeom = trackGeom(new THREE.SphereGeometry(0.09, 12, 10));

  const addHouseLamp = (
    x: number,
    ceilingY: number,
    z: number,
    color: string,
    baseIntensity: number,
    dist: number,
    isPorch = false
  ) => {
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: color,
        emissiveIntensity: 1.6,
        roughness: 0.25,
      })
    );
    const fixture = new THREE.Group();
    fixture.position.set(x, ceilingY, z);

    const cord = new THREE.Mesh(fixtureCordGeom, brassMat);
    cord.position.y = -0.175;
    fixture.add(cord);

    const shade = new THREE.Mesh(fixtureShadeGeom, metalMat);
    shade.position.y = -0.35;
    fixture.add(shade);

    const bulb = new THREE.Mesh(fixtureBulbGeom, bulbMat);
    bulb.position.y = -0.4;
    fixture.add(bulb);
    group.add(fixture);

    lampEntries.push({
      pos: new THREE.Vector3(x, ceilingY - 0.55, z),
      bulbMat,
      baseIntensity,
      dist,
      isPorch,
      tintHex: color,
    });
  };

  // Yard Porch + Driveway Gate + Tool Shed
  addHouseLamp(0, 3.55, 13.6, '#ffd08a', 4.6, 22, true);
  addHouseLamp(12.2, 3.45, 18.6, '#fde68a', 3.8, 16, true);
  // Ground Floor Rooms
  addHouseLamp(0, 3.7, 7.2, '#ffdfa8', 4.6, 20); // Foyer South
  addHouseLamp(0, 3.7, -5.8, '#ffdfa8', 4.4, 20); // Foyer North
  addHouseLamp(-10.2, 3.7, -6.2, '#dbeafe', 4.0, 17); // Kitchen
  addHouseLamp(-10.2, 3.7, 6.2, '#fde68a', 4.0, 17); // Living Lounge
  addHouseLamp(10.5, 3.7, -6.2, '#fed7aa', 4.0, 17); // Study
  addHouseLamp(10.2, 3.7, 5.8, '#fde68a', 3.8, 17); // Dining Banquet
  // Upper Floor Rooms
  addHouseLamp(0, 7.65, 0, '#ffdfa8', 4.5, 22); // Upper Gallery
  addHouseLamp(-10.2, 7.65, -6.2, '#fecaca', 3.6, 17); // Master Suite
  addHouseLamp(-10.2, 7.65, 6.2, '#fde68a', 3.6, 17); // Guest Suite
  addHouseLamp(11.5, 7.65, -4.5, '#fde68a', 3.5, 16); // Upper East Landing
  // Basement
  addHouseLamp(-7.2, -0.15, -3.5, '#cbd5e1', 3.4, 16); // Basement West
  addHouseLamp(6.2, -0.15, -5.5, '#cbd5e1', 3.4, 16); // Basement North-East
  addHouseLamp(5.6, -0.15, 5.5, '#fca5a5', 3.2, 16); // Slaughter Room

  // Pool of active Three.js PointLights (stays well within mobile GPU fragment shader limits!)
  const MAX_ACTIVE_HOUSE_LIGHTS = 4;
  for (let i = 0; i < MAX_ACTIVE_HOUSE_LIGHTS; i++) {
    const light = new THREE.PointLight('#ffdfa8', 0, 20, 1.45);
    group.add(light);
    houseInteriorLights.push(light);
  }

  const defaultPlayerAnchor = new THREE.Vector3(0, 0, 9.6);
  const assignNearestPoolLights = (
    focusPos: THREE.Vector3,
    elapsed: number,
    breakerFixed: boolean
  ) => {
    const isImpossible = activeDifficulty === 'impossible';
    if (isImpossible) {
      for (const pl of houseInteriorLights) {
        pl.intensity = 0;
        pl.visible = false;
      }
      return;
    }

    const mult =
      activeDifficulty === 'easy' ? 1.32 : activeDifficulty === 'medium' ? 0.96 : 0.65;
    const breakerBoost = breakerFixed ? 1.2 : 1.0;
    const flickerAmp = activeDifficulty === 'hard' ? 0.16 : 0.06;

    const ranked = lampEntries
      .map((entry, idx) => ({
        entry,
        idx,
        dSq:
          entry.pos.distanceToSquared(focusPos) +
          Math.abs(entry.pos.y - (focusPos.y + 2.2)) * 22,
      }))
      .sort((a, b) => a.dSq - b.dSq);

    for (let i = 0; i < houseInteriorLights.length; i++) {
      const pl = houseInteriorLights[i];
      const target = ranked[i];
      if (!target) {
        pl.visible = false;
        pl.intensity = 0;
        continue;
      }
      pl.visible = true;
      pl.position.copy(target.entry.pos);
      pl.color.set(target.entry.tintHex);
      pl.distance = target.entry.dist;
      pl.intensity =
        target.entry.baseIntensity * mult * breakerBoost +
        Math.sin(elapsed * (2.6 + target.idx * 1.3)) * flickerAmp;
    }
  };

  const setLightingDifficulty = (difficulty: JafaritoDifficulty, breakerFixed: boolean) => {
    activeDifficulty = difficulty;
    const isImpossible = difficulty === 'impossible';

    for (const entry of lampEntries) {
      if (isImpossible) {
        entry.bulbMat.color.set('#18181b');
        entry.bulbMat.emissive.set('#000000');
        entry.bulbMat.emissiveIntensity = 0;
      } else {
        entry.bulbMat.color.set('#fef3c7');
        entry.bulbMat.emissive.set(entry.tintHex);
        entry.bulbMat.emissiveIntensity =
          difficulty === 'easy' ? 1.9 : difficulty === 'medium' ? 1.45 : 0.95;
      }
    }
    assignNearestPoolLights(defaultPlayerAnchor, 0, breakerFixed);
  };

  // --- FULL LOOPING WAYPOINT NAVIGATION GRAPH (3 Floors + Yard + Shed) ---
  const waypoints = new Map<string, HouseWaypoint>();
  const addWp = (
    id: string,
    x: number,
    y: number,
    z: number,
    floor: HouseWaypoint['floor'],
    neighbors: Array<{ to: string; doorId?: string }>
  ) => {
    waypoints.set(id, { id, pos: new THREE.Vector3(x, y, z), floor, neighbors });
  };

  addWp('yard_front', 0, 0, 14.8, 'yard', [
    { to: 'foyer_south', doorId: 'front_exit_door' },
    { to: 'yard_east' },
    { to: 'yard_gate' },
  ]);
  addWp('yard_gate', 0, 0, 23.5, 'yard', [{ to: 'yard_front' }]);
  addWp('yard_east', 5.8, 0, 18.2, 'yard', [
    { to: 'yard_front' },
    { to: 'shed_in', doorId: 'door_shed' },
  ]);
  addWp('shed_in', 11.2, 0, 18.2, 'yard', [{ to: 'yard_east', doorId: 'door_shed' }]);

  addWp('foyer_south', 0, 0, 9.2, 'ground', [
    { to: 'yard_front', doorId: 'front_exit_door' },
    { to: 'foyer_mid' },
    { to: 'dining_hall' },
  ]);
  addWp('foyer_mid', 0, 0, 0.5, 'ground', [
    { to: 'foyer_south' },
    { to: 'foyer_north' },
    { to: 'living_door_in', doorId: 'door_living' },
    { to: 'dining_hall' },
  ]);
  addWp('foyer_north', 0, 0, -6.5, 'ground', [
    { to: 'foyer_mid' },
    { to: 'kitchen_in', doorId: 'door_kitchen' },
    { to: 'study_in', doorId: 'door_study' },
  ]);
  addWp('living_door_in', -7.2, 0, 5.5, 'ground', [
    { to: 'foyer_mid', doorId: 'door_living' },
    { to: 'west_loop_arch' },
  ]);
  addWp('west_loop_arch', -7.2, 0, 0.0, 'ground', [
    { to: 'living_door_in' },
    { to: 'kitchen_in' },
  ]);
  addWp('kitchen_in', -7.2, 0, -6.2, 'ground', [
    { to: 'foyer_north', doorId: 'door_kitchen' },
    { to: 'west_loop_arch' },
    { to: 'base_stair_top' },
  ]);
  addWp('study_in', 9.2, 0, -6.5, 'ground', [
    { to: 'foyer_north', doorId: 'door_study' },
  ]);
  addWp('dining_hall', 8.2, 0, 6.2, 'ground', [
    { to: 'foyer_south' },
    { to: 'foyer_mid' },
    { to: 'stair_g_bot' },
  ]);

  addWp('stair_g_bot', 13.0, 0, 10.6, 'ground', [
    { to: 'dining_hall' },
    { to: 'stair_g_mid' },
  ]);
  addWp('stair_g_mid', 13.0, 2.0, 5.3, 'upper', [
    { to: 'stair_g_bot' },
    { to: 'upper_landing' },
  ]);
  addWp('upper_landing', 13.0, 4.0, -1.0, 'upper', [
    { to: 'stair_g_mid' },
    { to: 'upper_hall_n' },
    { to: 'upper_hall_s' },
  ]);
  addWp('upper_hall_n', 0, 4.0, -6.5, 'upper', [
    { to: 'upper_landing' },
    { to: 'upper_hall_s' },
    { to: 'master_bed_in', doorId: 'door_master_bed' },
  ]);
  addWp('upper_hall_s', 0, 4.0, 5.5, 'upper', [
    { to: 'upper_landing' },
    { to: 'upper_hall_n' },
    { to: 'guest_bed_in', doorId: 'door_guest_bed' },
  ]);
  addWp('master_bed_in', -9.2, 4.0, -6.2, 'upper', [
    { to: 'upper_hall_n', doorId: 'door_master_bed' },
    { to: 'upper_west_loop' },
  ]);
  addWp('upper_west_loop', -9.3, 4.0, 0.0, 'upper', [
    { to: 'master_bed_in' },
    { to: 'guest_bed_in' },
  ]);
  addWp('guest_bed_in', -9.2, 4.0, 5.5, 'upper', [
    { to: 'upper_hall_s', doorId: 'door_guest_bed' },
    { to: 'upper_west_loop' },
  ]);

  addWp('base_stair_top', -11.9, 0, -0.8, 'ground', [
    { to: 'kitchen_in' },
    { to: 'base_stair_mid' },
  ]);
  addWp('base_stair_mid', -11.9, -1.9, -5.4, 'basement', [
    { to: 'base_stair_top' },
    { to: 'base_north' },
  ]);
  addWp('base_north', -7.2, -3.8, -9.2, 'basement', [
    { to: 'base_stair_mid' },
    { to: 'base_center' },
    { to: 'base_east_n' },
  ]);
  addWp('base_center', -7.2, -3.8, 5.5, 'basement', [
    { to: 'base_north' },
    { to: 'base_slaughter' },
  ]);
  addWp('base_slaughter', 5.6, -3.8, 4.5, 'basement', [
    { to: 'base_center' },
  ]);
  addWp('base_east_n', 6.0, -3.8, -7.5, 'basement', [
    { to: 'base_north' },
  ]);

  const getFloorHeightAt = (x: number, z: number, currentY: number): number => {
    const sb = stairSlopes[0];
    if (x >= sb.minX && x <= sb.maxX && z <= sb.zStart + 0.5 && z >= sb.zEnd - 0.5 && currentY < 1.8) {
      const t = THREE.MathUtils.clamp((sb.zStart - z) / (sb.zStart - sb.zEnd), 0, 1);
      return THREE.MathUtils.lerp(sb.yStart, sb.yEnd, t);
    }
    const su = stairSlopes[1];
    if (x >= su.minX && x <= su.maxX && z <= su.zStart + 0.6 && z >= su.zEnd - 0.6 && currentY > -1.5) {
      const t = THREE.MathUtils.clamp((su.zStart - z) / (su.zStart - su.zEnd), 0, 1);
      return THREE.MathUtils.lerp(su.yStart, su.yEnd, t);
    }
    if (currentY >= 2.3) return 4.0;
    if (currentY <= -2.1) return -3.8;
    return 0.0;
  };

  const findNearestWp = (p: THREE.Vector3): string => {
    let bestId = 'foyer_mid';
    let bestD = Infinity;
    for (const [id, wp] of waypoints.entries()) {
      const d = p.distanceToSquared(wp.pos);
      if (d < bestD) {
        bestD = d;
        bestId = id;
      }
    }
    return bestId;
  };

  const findPathWaypoints = (from: THREE.Vector3, to: THREE.Vector3): string[] => {
    const start = findNearestWp(from);
    const goal = findNearestWp(to);
    if (start === goal) return [goal];
    const queue: string[] = [start];
    const parent = new Map<string, string | null>([[start, null]]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur === goal) break;
      const wp = waypoints.get(cur);
      if (!wp) continue;
      for (const edge of wp.neighbors) {
        if (!parent.has(edge.to)) {
          parent.set(edge.to, cur);
          queue.push(edge.to);
        }
      }
    }
    if (!parent.has(goal)) return [goal];
    const path: string[] = [];
    let cur: string | null = goal;
    while (cur) {
      path.unshift(cur);
      cur = parent.get(cur) ?? null;
    }
    return path;
  };

  const updateVisuals = (
    dt: number,
    elapsed: number,
    breakerFixed: boolean,
    shedCrateOpened: boolean,
    playerPos?: THREE.Vector3
  ) => {
    for (const d of doors) {
      d.targetAngle = d.isOpen ? Math.PI * 0.52 : 0;
      d.currentAngle = THREE.MathUtils.damp(d.currentAngle, d.targetAngle, 11, dt);
      d.pivot.rotation.y = d.currentAngle;
    }

    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item.collected) {
        item.mesh.visible = true;
        item.mesh.rotation.y = elapsed * 1.4 + i;
        item.mesh.position.y = item.pos.y + Math.sin(elapsed * 2.5 + i) * 0.04;
      } else {
        item.mesh.visible = false;
      }
    }

    (breakerLedMesh.material as THREE.MeshBasicMaterial).color.set(
      breakerFixed ? '#22c55e' : '#ef4444'
    );

    const lid = shedCrateMesh.getObjectByName('crateLid');
    if (lid) {
      lid.rotation.x = THREE.MathUtils.damp(lid.rotation.x, shedCrateOpened ? -1.15 : 0, 9, dt);
      lid.position.z = THREE.MathUtils.damp(lid.position.z, shedCrateOpened ? -0.52 : 0, 9, dt);
    }

    assignNearestPoolLights(playerPos ?? defaultPlayerAnchor, elapsed, breakerFixed);
  };

  const dispose = () => {
    for (const g of geoms) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return {
    group,
    wallColliders,
    stairSlopes,
    doors,
    hidingSpots,
    pickups,
    waypoints,
    breakerPos,
    breakerLedMesh,
    shedCratePos,
    shedCrateMesh,
    frontDoorPos: new THREE.Vector3(0, 0, 12.0),
    houseInteriorLights,
    setLightingDifficulty,
    updateVisuals,
    getFloorHeightAt,
    findPathWaypoints,
    dispose,
  };
}
