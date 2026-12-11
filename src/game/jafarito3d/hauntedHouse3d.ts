import * as THREE from 'three';
import { isConstrainedMobileGpu } from '../systems/webglSupport';
import {
  JafaritoCarPartId,
  JafaritoDifficulty,
  JafaritoLockId,
  JafaritoPuzzleId,
  JafaritoToolId,
} from '../types';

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

export interface WoodCreakZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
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
  lockedKey: 'none' | JafaritoLockId | 'front_exit';
  width: number;
  height: number;
  axis: 'x' | 'z';
  isSlidingSecret?: boolean;
  slideOpenOffset?: THREE.Vector3;
  closedOrigin?: THREE.Vector3;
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

export type EstatePickupKind =
  | { category: 'tool'; toolId: JafaritoToolId }
  | { category: 'car_part'; partId: JafaritoCarPartId }
  | { category: 'clue'; clueId: string }
  | { category: 'battery' };

export interface HousePickupItem {
  id: string;
  kind: EstatePickupKind;
  labelAr: string;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface InteractiveStationDef {
  id:
    | 'surveillance_panel'
    | 'gear_mechanism'
    | 'basement_valve'
    | 'garage_car'
    | 'garage_shutter'
    | 'front_exit_door'
    | 'library_bookshelf';
  labelAr: string;
  pos: THREE.Vector3;
  radius: number;
}

export interface HouseWaypoint {
  id: string;
  pos: THREE.Vector3;
  floor: 'basement' | 'ground' | 'yard' | 'upper' | 'garage' | 'secret';
  neighbors: Array<{ to: string; doorId?: string }>;
}

interface HouseLampEntry {
  pos: THREE.Vector3;
  bulbMat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  dist: number;
  tintHex: string;
  mode: 'unstable' | 'red_dim' | 'yard' | 'flicker_fast';
  phase: number;
  nextBlackoutAt: number;
  blackoutUntil: number;
}

export interface EstateWorldVisualState {
  installedCarParts: JafaritoCarPartId[];
  unlockedLocks: JafaritoLockId[];
  solvedPuzzles: JafaritoPuzzleId[];
  carStarted: boolean;
}

export interface HauntedHouseWorld {
  group: THREE.Group;
  wallColliders: WallColliderBox[];
  stairSlopes: StairSlopeDef[];
  woodCreakZones: WoodCreakZone[];
  doors: DoorRuntime[];
  hidingSpots: HidingSpotDef[];
  pickups: HousePickupItem[];
  stations: InteractiveStationDef[];
  waypoints: Map<string, HouseWaypoint>;
  frontDoorPos: THREE.Vector3;
  yardGatePos: THREE.Vector3;
  garageCarPos: THREE.Vector3;
  garageShutterPos: THREE.Vector3;
  houseInteriorLights: THREE.PointLight[];
  setLightingDifficulty: (difficulty: JafaritoDifficulty) => void;
  updateVisuals: (
    dt: number,
    elapsed: number,
    state: EstateWorldVisualState,
    playerPos?: THREE.Vector3,
    onLampBuzzNearPlayer?: () => void
  ) => void;
  isOnCreakingWood: (x: number, y: number, z: number) => boolean;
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

function makeWeatheredWoodTextures(baseHex: string, plankHex: string): {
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

  const rnd = makeSeededRand(3017);

  for (let i = 0; i < 10; i++) {
    const y = i * 51.2;
    ctx.fillStyle = i % 2 === 0 ? plankHex : baseHex;
    ctx.fillRect(0, y, size, 48.5);
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, y + 48.5, size, 2.7);
    bctx.fillStyle = '#202020';
    bctx.fillRect(0, y + 48.5, size, 2.7);

    // Cracked plank seams & water stains
    const crackX = 40 + rnd() * 420;
    ctx.fillStyle = 'rgba(8,6,4,0.45)';
    ctx.fillRect(crackX, y, 2.5, 48);

    for (let g = 0; g < 16; g++) {
      ctx.fillStyle = g % 3 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,235,205,0.04)';
      ctx.fillRect(0, y + g * 3, size, 1);
    }
  }

  // Damp moss/rot stains & scratches
  for (let s = 0; s < 14; s++) {
    const sx = rnd() * size;
    const sy = rnd() * size;
    const rad = 18 + rnd() * 36;
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    grad.addColorStop(0, 'rgba(12, 16, 10, 0.42)');
    grad.addColorStop(1, 'rgba(12, 16, 10, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  return { map, bumpMap };
}

function makeDecayedPlasterTextures(baseHex: string, dampHex: string): {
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
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(8812);

  // Peeling stripes & subtle aged wallpaper pattern
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(x, 0, 14, size);
  }

  // Water leak streaks from ceiling
  for (let i = 0; i < 18; i++) {
    const sx = rnd() * size;
    const len = 80 + rnd() * 260;
    const w = 14 + rnd() * 28;
    const grad = ctx.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, dampHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, w, len);
  }

  // Plaster cracks & exposed bricks
  for (let k = 0; k < 24; k++) {
    let cx = rnd() * size;
    let cy = rnd() * size;
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.55)';
    ctx.lineWidth = 1.4 + rnd() * 1.8;
    bctx.strokeStyle = '#222222';
    bctx.lineWidth = 3.2;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    for (let seg = 0; seg < 4; seg++) {
      cx += (rnd() - 0.5) * 65;
      cy += (rnd() - 0.5) * 65;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);

  return { map, bumpMap };
}

function makeConcreteBasementTextures(): {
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

  ctx.fillStyle = '#24272a';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rnd = makeSeededRand(5291);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 2 + rnd() * 12;
    const dark = rnd() > 0.45;
    ctx.fillStyle = dark ? 'rgba(10,12,14,0.34)' : 'rgba(65,70,74,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = dark ? '#3c3c3c' : '#ababab';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  return { map, bumpMap };
}

function makeEstateYardTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#151c14';
  ctx.fillRect(0, 0, size, size);
  const rnd = makeSeededRand(998);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#1e271a' : '#0f140d';
    ctx.fillRect(rnd() * size, rnd() * size, 6 + rnd() * 16, 4 + rnd() * 12);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

/**
 * Builds "The Abandoned Estate — العقار المهجور" for JAAFARITO.
 * Ground Floor: High-ceiling Main Hall, Kitchen, Large Dining Room, Library (+ Hidden Bookshelf Passage),
 * Surveillance Room, Locked Storage Room, Maintenance Room, Large Car Garage (Multi-part Car).
 * Upper Floor: Long Creaking Corridors, Master Bedroom, Guest Bedroom, Caretaker Room, Attic Study.
 * Dark Basement: Red-lit Boiler Hall & Valve Generator Room.
 * Exterior Courtyard: Surrounded by tall Estate Stone Walls + Main Exit Gate + Forest Horizon.
 */
export function buildHauntedHouseWorld(): HauntedHouseWorld {
  const group = new THREE.Group();
  const wallColliders: WallColliderBox[] = [];
  const stairSlopes: StairSlopeDef[] = [];
  const woodCreakZones: WoodCreakZone[] = [];
  const doors: DoorRuntime[] = [];
  const hidingSpots: HidingSpotDef[] = [];
  const pickups: HousePickupItem[] = [];
  const stations: InteractiveStationDef[] = [];
  const waypoints = new Map<string, HouseWaypoint>();
  const lampEntries: HouseLampEntry[] = [];

  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    geoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  // --- Procedural Deteriorated Materials ---
  const darkWoodPbr = makeWeatheredWoodTextures('#2c1d13', '#392518');
  const creakWoodPbr = makeWeatheredWoodTextures('#3b2517', '#4a2f1e');
  const plasterMainPbr = makeDecayedPlasterTextures('#484038', 'rgba(18, 22, 16, 0.55)');
  const plasterRoomPbr = makeDecayedPlasterTextures('#3c3631', 'rgba(26, 16, 12, 0.58)');
  const basementPbr = makeConcreteBasementTextures();
  const yardGrassTex = makeEstateYardTexture();

  trackTex(darkWoodPbr.map);
  trackTex(darkWoodPbr.bumpMap);
  trackTex(creakWoodPbr.map);
  trackTex(creakWoodPbr.bumpMap);
  trackTex(plasterMainPbr.map);
  trackTex(plasterMainPbr.bumpMap);
  trackTex(plasterRoomPbr.map);
  trackTex(plasterRoomPbr.bumpMap);
  trackTex(basementPbr.map);
  trackTex(basementPbr.bumpMap);
  trackTex(yardGrassTex);

  const woodFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: darkWoodPbr.map,
      bumpMap: darkWoodPbr.bumpMap,
      bumpScale: 0.03,
      roughness: 0.85,
    })
  );
  const creakFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: creakWoodPbr.map,
      bumpMap: creakWoodPbr.bumpMap,
      bumpScale: 0.036,
      roughness: 0.88,
    })
  );
  const hallWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plasterMainPbr.map,
      bumpMap: plasterMainPbr.bumpMap,
      bumpScale: 0.025,
      roughness: 0.9,
    })
  );
  const roomWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plasterRoomPbr.map,
      bumpMap: plasterRoomPbr.bumpMap,
      bumpScale: 0.028,
      roughness: 0.92,
    })
  );
  const basementMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: basementPbr.map,
      bumpMap: basementPbr.bumpMap,
      bumpScale: 0.04,
      roughness: 0.94,
    })
  );
  const stoneWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#252629',
      bumpMap: basementPbr.bumpMap,
      bumpScale: 0.045,
      roughness: 0.92,
    })
  );
  const yardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: yardGrassTex,
      roughness: 0.98,
    })
  );
  const gravelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#222428',
      roughness: 0.95,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2b2e33',
      roughness: 0.55,
      metalness: 0.68,
    })
  );
  const rustyMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#462a1d',
      roughness: 0.72,
      metalness: 0.52,
    })
  );
  const oldFurnitureMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#29170d',
      roughness: 0.84,
    })
  );
  const tornClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#451217',
      roughness: 0.92,
      side: THREE.DoubleSide,
    })
  );
  const dirtyGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#475569',
      transparent: true,
      opacity: 0.34,
      roughness: 0.3,
      metalness: 0.1,
    })
  );
  const trimWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1009',
      roughness: 0.86,
    })
  );

  // --- Helpers ---
  const addBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    rotZ = 0,
    rotY = 0
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(cx, cy, cz);
    if (rotZ) mesh.rotation.z = rotZ;
    if (rotY) mesh.rotation.y = rotY;
    mesh.receiveShadow = true;
    mesh.castShadow = h > 0.3 && d < 18 && w < 18;
    group.add(mesh);
    if (collide) {
      wallColliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minY: cy - h * 0.5,
        maxY: cy + h * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
      });
    }
    return mesh;
  };

  const addDoor = (opts: {
    id: string;
    labelAr: string;
    axis: 'x' | 'z';
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    lockedKey?: 'none' | JafaritoLockId | 'front_exit';
    mat?: THREE.Material;
    doubleLeaf?: boolean;
  }): DoorRuntime => {
    const pivot = new THREE.Group();
    const thickness = 0.14;
    if (opts.axis === 'z') {
      pivot.position.set(opts.x - opts.width * 0.5, opts.y, opts.z);
      const leaf = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(opts.width, opts.height, thickness)),
        opts.mat ?? trimWoodMat
      );
      leaf.position.set(opts.width * 0.5, opts.height * 0.5, 0);
      leaf.castShadow = true;
      pivot.add(leaf);

      const handle = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.14, 0.06, 0.22)),
        darkMetalMat
      );
      handle.position.set(opts.width - 0.22, opts.height * 0.48, 0);
      pivot.add(handle);
    } else {
      pivot.position.set(opts.x, opts.y, opts.z - opts.width * 0.5);
      const leaf = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(thickness, opts.height, opts.width)),
        opts.mat ?? trimWoodMat
      );
      leaf.position.set(0, opts.height * 0.5, opts.width * 0.5);
      leaf.castShadow = true;
      pivot.add(leaf);

      const handle = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.22, 0.06, 0.14)),
        darkMetalMat
      );
      handle.position.set(0, opts.height * 0.48, opts.width - 0.22);
      pivot.add(handle);
    }

    group.add(pivot);

    const col: WallColliderBox =
      opts.axis === 'z'
        ? {
            minX: opts.x - opts.width * 0.5,
            maxX: opts.x + opts.width * 0.5,
            minY: opts.y,
            maxY: opts.y + opts.height,
            minZ: opts.z - 0.16,
            maxZ: opts.z + 0.16,
            doorId: opts.id,
          }
        : {
            minX: opts.x - 0.16,
            maxX: opts.x + 0.16,
            minY: opts.y,
            maxY: opts.y + opts.height,
            minZ: opts.z - opts.width * 0.5,
            maxZ: opts.z + opts.width * 0.5,
            doorId: opts.id,
          };
    wallColliders.push(col);

    const runtime: DoorRuntime = {
      id: opts.id,
      labelAr: opts.labelAr,
      hingePos: new THREE.Vector3(opts.x, opts.y, opts.z),
      pivot,
      collider: col,
      isOpen: false,
      targetAngle: 0,
      currentAngle: 0,
      lockedKey: opts.lockedKey ?? 'none',
      width: opts.width,
      height: opts.height,
      axis: opts.axis,
    };
    doors.push(runtime);
    return runtime;
  };

  const addWallSegmentWithOpening = (opts: {
    axis: 'x' | 'z';
    fixedCoord: number;
    start: number;
    end: number;
    openStart: number;
    openEnd: number;
    baseY: number;
    wallH: number;
    openH: number;
    thick: number;
    mat: THREE.Material;
  }) => {
    const { axis, fixedCoord, start, end, openStart, openEnd, baseY, wallH, openH, thick, mat } =
      opts;
    if (openStart > start) {
      const len = openStart - start;
      const mid = start + len * 0.5;
      if (axis === 'z') {
        addBox(mid, baseY + wallH * 0.5, fixedCoord, len, wallH, thick, mat, true);
      } else {
        addBox(fixedCoord, baseY + wallH * 0.5, mid, thick, wallH, len, mat, true);
      }
    }
    if (end > openEnd) {
      const len = end - openEnd;
      const mid = openEnd + len * 0.5;
      if (axis === 'z') {
        addBox(mid, baseY + wallH * 0.5, fixedCoord, len, wallH, thick, mat, true);
      } else {
        addBox(fixedCoord, baseY + wallH * 0.5, mid, thick, wallH, len, mat, true);
      }
    }
    if (wallH > openH) {
      const lintelH = wallH - openH;
      const len = openEnd - openStart;
      const mid = openStart + len * 0.5;
      if (axis === 'z') {
        addBox(mid, baseY + openH + lintelH * 0.5, fixedCoord, len, lintelH, thick, mat, true);
      } else {
        addBox(fixedCoord, baseY + openH + lintelH * 0.5, mid, thick, lintelH, len, mat, true);
      }
    }
  };

  const addBrokenWindow = (
    x: number,
    y: number,
    z: number,
    axis: 'x' | 'z',
    w = 2.2,
    h = 1.65
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (axis === 'x') g.rotation.y = Math.PI / 2;

    const frameTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w + 0.16, 0.12, 0.24)), trimWoodMat);
    frameTop.position.set(0, h * 0.5, 0);
    const frameBot = frameTop.clone();
    frameBot.position.set(0, -h * 0.5, 0);
    const frameL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, h, 0.24)), trimWoodMat);
    frameL.position.set(-w * 0.5, 0, 0);
    const frameR = frameL.clone();
    frameR.position.set(w * 0.5, 0, 0);

    const glass = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(w - 0.1, h - 0.1)), dirtyGlassMat);
    const board = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(w + 0.05, 0.14, 0.08)),
      oldFurnitureMat
    );
    board.rotation.z = 0.24;
    board.position.set(0, -0.15, 0.12);

    const curtainL = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.45, h)), tornClothMat);
    curtainL.position.set(-w * 0.36, 0, 0.16);
    curtainL.rotation.z = 0.08;

    g.add(frameTop, frameBot, frameL, frameR, glass, board, curtainL);
    group.add(g);
  };

  const addLamp = (
    x: number,
    y: number,
    z: number,
    tintHex: string,
    baseIntensity: number,
    dist: number,
    mode: HouseLampEntry['mode'] = 'unstable',
    phase = 0
  ) => {
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: new THREE.Color(tintHex),
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    const cord = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6)),
      darkMetalMat
    );
    cord.position.set(x, y + 0.21, z);
    const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.11, 10, 10)), bulbMat);
    bulb.position.set(x, y, z);
    group.add(cord, bulb);

    lampEntries.push({
      pos: new THREE.Vector3(x, y, z),
      bulbMat,
      baseIntensity,
      dist,
      tintHex,
      mode,
      phase,
      nextBlackoutAt: 5 + (phase % 11),
      blackoutUntil: 0,
    });
  };

  // =====================================================================
  // 1) EXTERIOR WORLD HORIZON, PERIMETER WALLS & ESTATE COURTYARD
  // =====================================================================
  const worldGround = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(240, 240)), yardMat);
  worldGround.rotation.x = -Math.PI / 2;
  worldGround.position.set(0, -0.05, 8);
  worldGround.receiveShadow = true;
  group.add(worldGround);

  // Courtyard Gravel Driveway & Main Entrance Path
  addBox(0, -0.01, 22.8, 4.6, 0.05, 17.5, gravelMat, false);
  addBox(20.7, -0.01, 22.8, 5.4, 0.05, 17.5, gravelMat, false);
  addBox(10.5, -0.01, 17.5, 22, 0.04, 3.6, gravelMat, false);

  // High Estate Perimeter Walls (x: -24..28, z: -18..32) — Keeps escape inside bounded courtyard
  addBox(-24, 2.25, 7, 0.6, 4.5, 50, stoneWallMat, true);
  addBox(28, 2.25, 7, 0.6, 4.5, 50, stoneWallMat, true);
  addBox(2, 2.25, -18, 52.6, 4.5, 0.6, stoneWallMat, true);
  // South Perimeter Wall with Main Gate (x: -2.4..2.4) & Garage Driveway Gate (x: 18..23)
  addBox(-13.2, 2.25, 32, 21.6, 4.5, 0.6, stoneWallMat, true);
  addBox(10.2, 2.25, 32, 15.6, 4.5, 0.6, stoneWallMat, true);
  addBox(25.5, 2.25, 32, 5.0, 4.5, 0.6, stoneWallMat, true);

  // Main Estate Exit Iron Gate (swings/opens visually once Front Door OR Garage Car escapes)
  addBox(-2.6, 2.4, 32, 0.55, 4.8, 0.75, stoneWallMat, true);
  addBox(2.6, 2.4, 32, 0.55, 4.8, 0.75, stoneWallMat, true);
  addBox(17.7, 2.4, 32, 0.55, 4.8, 0.75, stoneWallMat, true);
  addBox(23.3, 2.4, 32, 0.55, 4.8, 0.75, stoneWallMat, true);

  const yardGateDoor = addDoor({
    id: 'yard_main_gate',
    labelAr: 'بوابة العقار الحديدية',
    axis: 'z',
    x: 0,
    y: 0,
    z: 32,
    width: 4.5,
    height: 3.4,
    lockedKey: 'front_exit',
    mat: darkMetalMat,
  });

  // Storm Forest & Dead Trees outside the walls (never an empty box!)
  const treeRng = makeSeededRand(707);
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b1410', roughness: 0.96 }));
  const pineMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0e1b13', roughness: 0.94 }));
  for (let i = 0; i < 44; i++) {
    let tx = (treeRng() - 0.5) * 110;
    let tz = -42 + treeRng() * 105;
    if (tx > -26 && tx < 30 && tz > -20 && tz < 34) {
      tx = tx < 0 ? -29 - treeRng() * 24 : 33 + treeRng() * 24;
    }
    const h = 4.5 + treeRng() * 4.5;
    const trunk = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.18, 0.34, h, 7)),
      trunkMat
    );
    trunk.position.set(tx, h * 0.5, tz);
    group.add(trunk);

    const crown = new THREE.Mesh(
      trackGeom(new THREE.ConeGeometry(1.7 + treeRng() * 1.1, h * 0.85, 7)),
      pineMat
    );
    crown.position.set(tx, h * 0.95, tz);
    group.add(crown);
  }

  // =====================================================================
  // 2) GROUND FLOOR SLABS & WALLS (y = 0 .. 4.2)
  // =====================================================================
  // Main Hall & East/West Floor slabs (leave clean cutout at Kitchen Basement Stairs: x -16..-12.8, z -9.8..-1.8)
  addBox(5.0, -0.1, 1.0, 22.0, 0.2, 26.0, woodFloorMat, false); // x: -6..16, z: -12..14
  addBox(-9.4, -0.1, 1.0, 6.8, 0.2, 26.0, woodFloorMat, false); // x: -12.8..-6.0, z: -12..14
  // Exact West strips around Basement Stair Cutout (x -16..-12.8, z -9.8..-1.8):
  addBox(-14.4, -0.1, -10.9, 3.2, 0.2, 2.2, woodFloorMat, false); // North of cutout: z -12..-9.8
  addBox(-14.4, -0.1, 6.1, 3.2, 0.2, 15.8, woodFloorMat, false); // South of cutout: z -1.8..14
  // Stairwell safety guard rail along Kitchen east side of cutout (x = -12.9, z: -9.8..-2.2)
  addBox(-12.9, 0.52, -6.0, 0.14, 1.04, 7.6, trimWoodMat, true);

  // Exterior House Envelope (x: -16 .. +16, z: -12 .. +14)
  // North House Wall (z = -12) — Solid 2-story wall
  addBox(0, 4.2, -12, 32.4, 8.4, 0.35, hallWallMat, true);

  // West House Wall (x = -16) — Solid 2-story wall
  addBox(-16, 4.2, 1, 0.35, 8.4, 26.2, roomWallMat, true);
  addBrokenWindow(-15.9, 1.85, 7.5, 'x', 2.4, 1.7);
  addBrokenWindow(-15.9, 6.0, -3.5, 'x', 2.1, 1.6);
  addBrokenWindow(-15.9, 6.0, 7.5, 'x', 2.1, 1.6);

  // South House Wall (z = +14) with HUGE Main Exit Door opening (x: -1.15 .. +1.15, h: 2.8)
  addWallSegmentWithOpening({
    axis: 'z',
    fixedCoord: 14,
    start: -16,
    end: 16,
    openStart: -1.15,
    openEnd: 1.15,
    baseY: 0,
    wallH: 8.4,
    openH: 2.8,
    thick: 0.38,
    mat: hallWallMat,
  });
  addBrokenWindow(-10.5, 1.85, 13.9, 'z', 2.6, 1.7);
  addBrokenWindow(10.5, 1.85, 13.9, 'z', 2.2, 1.6);
  addBrokenWindow(-11.0, 6.0, 13.9, 'z', 2.1, 1.5);
  addBrokenWindow(11.0, 6.0, 13.9, 'z', 2.1, 1.5);

  const frontExitDoor = addDoor({
    id: 'front_exit_door',
    labelAr: 'البوابة الرئيسية المغلقة (4 أقفال)',
    axis: 'z',
    x: 0,
    y: 0,
    z: 14,
    width: 2.26,
    height: 2.78,
    lockedKey: 'front_exit',
    mat: darkMetalMat,
  });

  // East House Wall (x = +16) — Ground floor has 2 openings:
  // 1) Secret Library Bookshelf Opening (z: -9.2 .. -7.0)
  // 2) Maintenance -> Large Garage Doorway (z: 9.0 .. 11.2)
  // Upper level (y: 4.2..8.4) is solid on x = +16
  addBox(16, 6.3, 1.0, 0.36, 4.2, 26.2, roomWallMat, true);
  // Ground East Wall Segments along x = 16:
  addBox(16, 2.1, -10.6, 0.36, 4.2, 2.8, roomWallMat, true); // z: -12 .. -9.2
  addBox(16, 3.5, -8.1, 0.36, 1.4, 2.2, roomWallMat, true); // lintel over secret bookshelf
  addBox(16, 2.1, 1.0, 0.36, 4.2, 16.0, roomWallMat, true); // z: -7.0 .. +9.0
  addBox(16, 3.5, 10.1, 0.36, 1.4, 2.2, roomWallMat, true); // lintel over garage door
  addBox(16, 2.1, 12.6, 0.36, 4.2, 2.8, roomWallMat, true); // z: +11.2 .. +14.0

  // --- Secret Moving Bookshelf Door (`secret_library_door`) ---
  const secretPivot = new THREE.Group();
  const secretOrigin = new THREE.Vector3(16, 0, -8.1);
  secretPivot.position.copy(secretOrigin);
  const secretShelfMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.45, 2.75, 2.16)),
    oldFurnitureMat
  );
  secretShelfMesh.position.set(0, 1.38, 0);
  secretShelfMesh.castShadow = true;
  secretPivot.add(secretShelfMesh);
  // Decorative colorful dusty book spines on front of secret shelf
  for (let row = 0; row < 4; row++) {
    const spine = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.24, 1.85)),
      row === 2 ? tornClothMat : trimWoodMat
    );
    spine.position.set(-0.24, 0.48 + row * 0.58, 0);
    secretPivot.add(spine);
  }
  group.add(secretPivot);
  const secretCol: WallColliderBox = {
    minX: 15.72,
    maxX: 16.28,
    minY: 0,
    maxY: 2.8,
    minZ: -9.2,
    maxZ: -7.0,
    doorId: 'secret_library_door',
  };
  wallColliders.push(secretCol);
  doors.push({
    id: 'secret_library_door',
    labelAr: 'خزانة الكتب السرية',
    hingePos: secretOrigin.clone(),
    pivot: secretPivot,
    collider: secretCol,
    isOpen: false,
    targetAngle: 0,
    currentAngle: 0,
    lockedKey: 'secret_library',
    width: 2.2,
    height: 2.75,
    axis: 'x',
    isSlidingSecret: true,
    slideOpenOffset: new THREE.Vector3(0, 0, 2.1),
    closedOrigin: secretOrigin.clone(),
  });

  // --- Secret Hidden Corridor Behind Library (x: 16..19.6, z: -11.5..-4.5) ---
  addBox(17.8, -0.1, -8.0, 3.8, 0.2, 7.2, darkWoodPbr.map ? woodFloorMat : basementMat, false);
  addBox(17.8, 4.15, -8.0, 3.8, 0.2, 7.2, roomWallMat, false);
  addBox(19.6, 2.1, -8.0, 0.35, 4.2, 7.2, stoneWallMat, true);
  addBox(17.8, 2.1, -11.5, 3.8, 4.2, 0.35, stoneWallMat, true);
  // South end connects to Garage via hidden sliding back panel (`secret_garage_panel`)!
  addWallSegmentWithOpening({
    axis: 'z',
    fixedCoord: -4.5,
    start: 16.0,
    end: 19.6,
    openStart: 16.8,
    openEnd: 18.8,
    baseY: 0,
    wallH: 4.2,
    openH: 2.6,
    thick: 0.32,
    mat: stoneWallMat,
  });
  addDoor({
    id: 'door_secret_exit',
    labelAr: 'باب الممر السري للمرآب',
    axis: 'z',
    x: 17.8,
    y: 0,
    z: -4.5,
    width: 1.96,
    height: 2.58,
    lockedKey: 'none',
    mat: rustyMetalMat,
  });

  // --- Large Garage Annex (x: 16 .. 25.5, z: -4.5 .. +14.0) ---
  addBox(20.75, -0.08, 4.75, 9.5, 0.16, 18.6, basementMat, false);
  addBox(20.75, 4.25, 4.75, 9.5, 0.2, 18.6, stoneWallMat, false);
  addBox(25.5, 2.15, 4.75, 0.38, 4.3, 18.6, stoneWallMat, true);
  addBox(22.5, 2.15, -4.5, 6.2, 4.3, 0.35, stoneWallMat, true); // North garage wall east of secret exit
  // South Garage Wall with wide Garage Roll-up Shutter Door (x: 18.2 .. 23.4)
  addWallSegmentWithOpening({
    axis: 'z',
    fixedCoord: 14,
    start: 16,
    end: 25.5,
    openStart: 18.2,
    openEnd: 23.4,
    baseY: 0,
    wallH: 4.3,
    openH: 3.1,
    thick: 0.38,
    mat: stoneWallMat,
  });
  const shutterOrigin = new THREE.Vector3(20.8, 0, 14);
  const shutterPivot = new THREE.Group();
  shutterPivot.position.copy(shutterOrigin);
  const shutterMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(5.15, 3.05, 0.16)),
    darkMetalMat
  );
  shutterMesh.position.set(0, 1.52, 0);
  shutterPivot.add(shutterMesh);
  group.add(shutterPivot);
  const shutterCol: WallColliderBox = {
    minX: 18.2,
    maxX: 23.4,
    minY: 0,
    maxY: 3.1,
    minZ: 13.84,
    maxZ: 14.16,
    doorId: 'garage_shutter_door',
  };
  wallColliders.push(shutterCol);
  doors.push({
    id: 'garage_shutter_door',
    labelAr: 'بوابة المرآب المعدنية',
    hingePos: shutterOrigin.clone(),
    pivot: shutterPivot,
    collider: shutterCol,
    isOpen: false,
    targetAngle: 0,
    currentAngle: 0,
    lockedKey: 'garage_shutter',
    width: 5.15,
    height: 3.05,
    axis: 'z',
    isSlidingSecret: true,
    slideOpenOffset: new THREE.Vector3(0, 2.95, 0),
    closedOrigin: shutterOrigin.clone(),
  });

  // --- Interior Ground Walls Dividing Main Hall from West & East Wings ---
  // West Main Hall Divider (x = -5, z: -12 .. +14) with Kitchen Door (z: -6..-4) and Dining Door (z: 6..8)
  addBox(-5, 2.1, -9.0, 0.28, 4.2, 6.0, hallWallMat, true); // -12..-6
  addBox(-5, 3.5, -5.0, 0.28, 1.4, 2.0, hallWallMat, true); // lintel
  addBox(-5, 2.1, 1.0, 0.28, 4.2, 10.0, hallWallMat, true); // -4..6
  addBox(-5, 3.5, 7.0, 0.28, 1.4, 2.0, hallWallMat, true); // lintel
  addBox(-5, 2.1, 11.0, 0.28, 4.2, 6.0, hallWallMat, true); // 8..14

  addDoor({
    id: 'door_hall_kitchen',
    labelAr: 'باب المطبخ القديم',
    axis: 'x',
    x: -5,
    y: 0,
    z: -5,
    width: 1.96,
    height: 2.68,
  });
  addDoor({
    id: 'door_hall_dining',
    labelAr: 'باب غرفة الطعام الكبيرة',
    axis: 'x',
    x: -5,
    y: 0,
    z: 7,
    width: 1.96,
    height: 2.68,
  });

  // Kitchen / Dining Divider (z = +1, x: -16 .. -5) with Doorway at x: -11 .. -9
  addWallSegmentWithOpening({
    axis: 'z',
    fixedCoord: 1,
    start: -16,
    end: -5,
    openStart: -11,
    openEnd: -9,
    baseY: 0,
    wallH: 4.2,
    openH: 2.7,
    thick: 0.26,
    mat: roomWallMat,
  });
  addDoor({
    id: 'door_kitchen_dining',
    labelAr: 'باب بين المطبخ والطعام',
    axis: 'z',
    x: -10,
    y: 0,
    z: 1,
    width: 1.96,
    height: 2.68,
  });

  // East Main Hall Divider (x = +5, z: -12 .. +14) with Library (z: -6..-4), Surveillance (z: 2..4), Maintenance (z: 9..11)
  addBox(5, 2.1, -9.0, 0.28, 4.2, 6.0, hallWallMat, true); // -12..-6
  addBox(5, 3.5, -5.0, 0.28, 1.4, 2.0, hallWallMat, true);
  addBox(5, 2.1, -1.0, 0.28, 4.2, 6.0, hallWallMat, true); // -4..2
  addBox(5, 3.5, 3.0, 0.28, 1.4, 2.0, hallWallMat, true);
  addBox(5, 2.1, 6.5, 0.28, 4.2, 5.0, hallWallMat, true); // 4..9
  addBox(5, 3.5, 10.0, 0.28, 1.4, 2.0, hallWallMat, true);
  addBox(5, 2.1, 12.5, 0.28, 4.2, 3.0, hallWallMat, true); // 11..14

  addDoor({
    id: 'door_hall_library',
    labelAr: 'باب المكتبة القديمة',
    axis: 'x',
    x: 5,
    y: 0,
    z: -5,
    width: 1.96,
    height: 2.68,
  });
  addDoor({
    id: 'door_hall_surv',
    labelAr: 'باب غرفة المراقبة',
    axis: 'x',
    x: 5,
    y: 0,
    z: 3,
    width: 1.96,
    height: 2.68,
  });
  addDoor({
    id: 'door_hall_maint',
    labelAr: 'باب غرفة الصيانة والأدوات',
    axis: 'x',
    x: 5,
    y: 0,
    z: 10,
    width: 1.96,
    height: 2.68,
  });
  addDoor({
    id: 'door_maint_garage',
    labelAr: 'باب مرآب السيارات',
    axis: 'x',
    x: 16,
    y: 0,
    z: 10.1,
    width: 2.15,
    height: 2.68,
  });

  // East Wing Interior Dividers:
  // Library South Wall (z = -1, x: 5 .. 16) — solid
  addBox(10.5, 2.1, -1, 11.0, 4.2, 0.26, roomWallMat, true);
  // Surveillance / Storage Divider (x = 11, z: -1 .. +6.5) — solid
  addBox(11, 2.1, 2.75, 0.26, 4.2, 7.5, roomWallMat, true);
  // Maintenance North Wall (z = +6.5, x: 5 .. 16) — Locked Storage Door at x: 12.5 .. 14.5!
  addWallSegmentWithOpening({
    axis: 'z',
    fixedCoord: 6.5,
    start: 5,
    end: 16,
    openStart: 12.5,
    openEnd: 14.5,
    baseY: 0,
    wallH: 4.2,
    openH: 2.7,
    thick: 0.26,
    mat: roomWallMat,
  });
  addDoor({
    id: 'door_storage_room',
    labelAr: 'باب غرفة التخزين المغلقة',
    axis: 'z',
    x: 13.5,
    y: 0,
    z: 6.5,
    width: 1.96,
    height: 2.68,
    lockedKey: 'storage_door',
    mat: darkMetalMat,
  });

  // =====================================================================
  // 3) UPPER FLOOR (y = 4.2 .. 8.4) + GRAND STAIRCASE + HIGH-CEILING ATRIUM
  // =====================================================================
  // West Upper Slab (x: -16..-5, z: -12..14)
  addBox(-10.5, 4.15, 1.0, 11.0, 0.2, 26.0, creakFloorMat, false);
  // East Upper Slab (x: 5..16, z: -12..14)
  addBox(10.5, 4.15, 1.0, 11.0, 0.2, 26.0, creakFloorMat, false);
  // North Atrium Bridge Landing (x: -5..5, z: -12..-8.5)
  addBox(0, 4.15, -10.25, 10.0, 0.2, 3.5, creakFloorMat, false);
  // High-Ceiling Atrium Roof over entire Mansion (y = 8.4)
  addBox(0, 8.45, 1.0, 32.6, 0.25, 26.6, hallWallMat, false);

  // Grand Atrium Balcony Railings overlooking High-Ceiling Main Hall
  addBox(-4.85, 4.72, 2.75, 0.16, 1.05, 22.5, trimWoodMat, true);
  addBox(4.85, 4.72, 2.75, 0.16, 1.05, 22.5, trimWoodMat, true);
  // North balcony rail with gap for Grand Stairs (x: -1.4..+1.4)
  addBox(-3.15, 4.72, -8.5, 3.3, 1.05, 0.16, trimWoodMat, true);
  addBox(3.15, 4.72, -8.5, 3.3, 1.05, 0.16, trimWoodMat, true);

  // Grand Main Hall Staircase (from z = -1.2 at y = 0 up to z = -8.5 at y = 4.25)
  const mainStepCount = 16;
  for (let s = 0; s < mainStepCount; s++) {
    const t = (s + 0.5) / mainStepCount;
    const sz = -1.2 - t * 7.3;
    const sy = t * 4.25;
    addBox(0, sy * 0.5, sz, 2.7, sy, 0.48, trimWoodMat, false);
  }
  stairSlopes.push({
    id: 'main_grand_stairs',
    minX: -1.4,
    maxX: 1.4,
    zStart: -1.2,
    yStart: 0,
    zEnd: -8.5,
    yEnd: 4.25,
  });

  // Upper Floor Interior Room Walls (y: 4.25 .. 8.4)
  // (Upper West x=-8 and Upper East x=+8 walls with bedroom doorways are built cleanly in Section 8 below)

  // Upper West Partition at z = +2.5 (x: -16 .. -8)
  addBox(-12, 6.3, 2.5, 8.0, 4.15, 0.24, roomWallMat, true);
  // Upper East Partition at z = +2.5 (x: +8 .. +16)
  addBox(12, 6.3, 2.5, 8.0, 4.15, 0.24, roomWallMat, true);

  // NOTE: Let's define Creaking Wooden Floor Zones (Upper corridors + Dining hall floor patch)
  woodCreakZones.push(
    { id: 'creak_up_west_corr', minX: -8.0, maxX: -4.8, minZ: -8.5, maxZ: 14.0, minY: 3.8, maxY: 5.0 },
    { id: 'creak_up_east_corr', minX: 4.8, maxX: 8.0, minZ: -8.5, maxZ: 14.0, minY: 3.8, maxY: 5.0 },
    { id: 'creak_up_landing', minX: -5.0, maxX: 5.0, minZ: -12.0, maxZ: -8.5, minY: 3.8, maxY: 5.0 },
    { id: 'creak_dining_planks', minX: -15.5, maxX: -5.5, minZ: 1.5, maxZ: 7.0, minY: -0.4, maxY: 0.6 }
  );

  // =====================================================================
  // 4) DARK BASEMENT (y = -3.6 .. -0.1) + KITCHEN STAIRWAY + RED LIGHTS
  // =====================================================================
  // Basement Slab & Ceiling (under Kitchen/Hall/East Wing: x: -16 .. +12, z: -11 .. +7)
  addBox(-2, -3.7, -2, 28.4, 0.2, 18.4, basementMat, false);
  // Basement Perimeter Walls
  addBox(-16, -1.85, -2, 0.35, 3.7, 18.4, stoneWallMat, true);
  addBox(12, -1.85, -2, 0.35, 3.7, 18.4, stoneWallMat, true);
  addBox(-2, -1.85, -11, 28.4, 3.7, 0.35, stoneWallMat, true);
  addBox(-2, -1.85, 7, 28.4, 3.7, 0.35, stoneWallMat, true);
  // Basement Divider Wall (x = -2, z: -11 .. +7) with Boiler Archway Door at z: -4 .. -2
  addBox(-2, -1.85, -7.5, 0.3, 3.7, 7.0, stoneWallMat, true);
  addBox(-2, -0.5, -3.0, 0.3, 1.0, 2.0, stoneWallMat, true);
  addBox(-2, -1.85, 2.5, 0.3, 3.7, 9.0, stoneWallMat, true);
  addDoor({
    id: 'door_basement_boiler',
    labelAr: 'باب غرفة المولد في القبو',
    axis: 'x',
    x: -2,
    y: -3.6,
    z: -3,
    width: 1.96,
    height: 2.6,
    mat: rustyMetalMat,
  });

  // Kitchen -> Basement Stairs (x: -15.6 .. -13.1, z: -2.0 (y=0) -> z: -9.5 (y=-3.6))
  const baseSteps = 14;
  for (let s = 0; s < baseSteps; s++) {
    const t = (s + 0.5) / baseSteps;
    const sz = -2.0 - t * 7.5;
    const sy = -t * 3.6;
    addBox(-14.35, -3.6 + (sy + 3.6) * 0.5, sz, 2.4, Math.max(0.2, sy + 3.6), 0.56, stoneWallMat, false);
  }
  stairSlopes.push({
    id: 'kitchen_basement_stairs',
    minX: -15.7,
    maxX: -13.0,
    zStart: -2.0,
    yStart: 0,
    zEnd: -9.5,
    yEnd: -3.6,
  });

  // =====================================================================
  // 5) DETAILED DETERIORATED HORROR PROPS, FURNITURE & VINTAGE CAR
  // =====================================================================
  // High-Ceiling Grand Hall Chandelier + Reception Desk
  const chandGroup = new THREE.Group();
  chandGroup.position.set(0, 6.4, 3.0);
  const chandRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.1, 0.06, 8, 22)),
    rustyMetalMat
  );
  chandRing.rotation.x = Math.PI / 2;
  chandGroup.add(chandRing);
  const chandRod = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8)),
    darkMetalMat
  );
  chandRod.position.y = 1.1;
  chandGroup.add(chandRod);
  group.add(chandGroup);

  // Torn Crimson Hall Runner Carpet
  addBox(0, 0.015, 5.8, 2.2, 0.02, 13.5, tornClothMat, false);
  // Reception table & fallen chair in Hall
  addBox(3.1, 0.42, 7.6, 1.3, 0.84, 0.8, oldFurnitureMat, true);
  addBox(-3.2, 0.3, 9.8, 0.65, 0.6, 0.65, oldFurnitureMat, true, 1.15, 0.35);

  // Kitchen Props
  addBox(-10.2, 0.45, -10.8, 4.4, 0.9, 1.0, oldFurnitureMat, true); // Counter
  addBox(-7.2, 0.45, -7.2, 1.8, 0.9, 1.2, oldFurnitureMat, true); // Island table
  addBox(-8.5, 0.25, -4.5, 0.55, 0.55, 0.55, oldFurnitureMat, true, 1.32, 0.4); // Overturned chair

  // Dining Room Banquet Table + Hiding Spot Underneath
  addBox(-10.5, 0.88, 7.5, 2.2, 0.14, 6.2, oldFurnitureMat, true);
  // Table legs
  addBox(-11.4, 0.44, 4.7, 0.14, 0.88, 0.14, oldFurnitureMat, false);
  addBox(-9.6, 0.44, 4.7, 0.14, 0.88, 0.14, oldFurnitureMat, false);
  addBox(-11.4, 0.44, 10.3, 0.14, 0.88, 0.14, oldFurnitureMat, false);
  addBox(-9.6, 0.44, 10.3, 0.14, 0.88, 0.14, oldFurnitureMat, false);
  hidingSpots.push({
    id: 'hide_dining_table',
    labelAr: 'تحت مائدة الطعام الطويلة',
    kind: 'table',
    standPos: new THREE.Vector3(-8.4, 0, 7.5),
    hidePos: new THREE.Vector3(-10.4, 0, 7.5),
    peekYaw: -Math.PI * 0.5,
    floorY: 0,
  });

  // Library Bookshelves + Hiding Wardrobe
  addBox(8.8, 1.35, -10.8, 5.2, 2.7, 0.75, oldFurnitureMat, true);
  addBox(12.2, 1.35, -5.8, 0.75, 2.7, 4.4, oldFurnitureMat, true);
  addBox(7.2, 0.42, -3.2, 1.6, 0.84, 0.9, oldFurnitureMat, true); // Reading table
  addBox(6.4, 1.15, -10.8, 1.1, 2.3, 0.95, trimWoodMat, true); // Wardrobe
  hidingSpots.push({
    id: 'hide_library_closet',
    labelAr: 'داخل خزانة المكتبة المغبرة',
    kind: 'closet',
    standPos: new THREE.Vector3(6.4, 0, -9.4),
    hidePos: new THREE.Vector3(6.4, 0, -10.6),
    peekYaw: Math.PI,
    floorY: 0,
  });

  // Surveillance Room Desk & Flickering Monitors
  addBox(7.8, 0.45, 0.1, 3.2, 0.9, 1.0, darkMetalMat, true);
  for (let m = 0; m < 3; m++) {
    const crt = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.62, 0.48, 0.48)),
      darkMetalMat
    );
    crt.position.set(6.8 + m * 0.95, 1.14, -0.05);
    group.add(crt);
    const screen = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(0.5, 0.36)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          emissive: new THREE.Color('#22c55e'),
          emissiveIntensity: 0.65,
        })
      )
    );
    screen.position.set(6.8 + m * 0.95, 1.15, 0.2);
    group.add(screen);
  }

  // Storage Room Crates
  addBox(14.5, 0.55, 0.5, 1.4, 1.1, 1.4, oldFurnitureMat, true);
  addBox(14.6, 0.45, 3.2, 1.2, 0.9, 1.2, oldFurnitureMat, true);

  // Maintenance Room Workbench & Mechanical Gear Machine
  addBox(8.2, 0.45, 12.8, 3.8, 0.9, 1.0, rustyMetalMat, true);
  const gearStationMesh = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.55, 0.65, 1.15, 12)),
    rustyMetalMat
  );
  gearStationMesh.position.set(11.6, 0.58, 12.6);
  group.add(gearStationMesh);

  // Upper Floor Bedrooms: Guest Bed/Wardrobe & Master Bed/Wardrobe & Attic Wardrobe
  addBox(-13.8, 0.42 + 4.2, -3.5, 2.4, 0.6, 1.7, oldFurnitureMat, true); // Guest bed
  addBox(-14.8, 1.15 + 4.2, -7.2, 1.1, 2.3, 1.0, trimWoodMat, true); // Guest closet
  hidingSpots.push({
    id: 'hide_up_guest_closet',
    labelAr: 'خزانة غرفة الضيوف العلوية',
    kind: 'closet',
    standPos: new THREE.Vector3(-13.4, 4.25, -7.2),
    hidePos: new THREE.Vector3(-14.6, 4.25, -7.2),
    peekYaw: Math.PI * 0.5,
    floorY: 4.25,
  });

  addBox(-13.6, 0.45 + 4.2, 8.2, 2.5, 0.65, 2.0, oldFurnitureMat, true); // Master bed
  addBox(-14.8, 1.15 + 4.2, 12.4, 1.1, 2.3, 1.0, trimWoodMat, true); // Master closet
  hidingSpots.push({
    id: 'hide_up_master_closet',
    labelAr: 'خزانة غرفة النوم الرئيسية',
    kind: 'closet',
    standPos: new THREE.Vector3(-13.4, 4.25, 12.4),
    hidePos: new THREE.Vector3(-14.6, 4.25, 12.4),
    peekYaw: Math.PI * 0.5,
    floorY: 4.25,
  });

  addBox(14.5, 1.15 + 4.2, 12.2, 1.1, 2.3, 1.0, trimWoodMat, true); // Attic study closet
  hidingSpots.push({
    id: 'hide_up_attic_closet',
    labelAr: 'خزانة الغرفة الشرقية العلوية',
    kind: 'closet',
    standPos: new THREE.Vector3(13.2, 4.25, 12.2),
    hidePos: new THREE.Vector3(14.3, 4.25, 12.2),
    peekYaw: -Math.PI * 0.5,
    floorY: 4.25,
  });

  // Dark Basement Boiler, Valve Pipes & Locker Hiding Spot
  addBox(5.5, -2.5, -7.5, 3.2, 2.2, 2.2, rustyMetalMat, true); // Rusting boiler
  addBox(-7.5, -2.45, 5.5, 1.2, 2.3, 1.0, darkMetalMat, true); // Basement steel locker
  hidingSpots.push({
    id: 'hide_basement_locker',
    labelAr: 'خزانة القبو المعدنية',
    kind: 'closet',
    standPos: new THREE.Vector3(-7.5, -3.6, 4.1),
    hidePos: new THREE.Vector3(-7.5, -3.6, 5.3),
    peekYaw: Math.PI,
    floorY: -3.6,
  });

  // Basement Steam Valve Pipe Station
  const valveWheelMesh = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.32, 0.05, 8, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.4, metalness: 0.6 }))
  );
  valveWheelMesh.position.set(8.6, -2.2, -3.2);
  group.add(valveWheelMesh);

  // =====================================================================
  // 6) MULTI-PART GARAGE ESCAPE CAR (Visible Interactive Visual Upgrades!)
  // =====================================================================
  const garageCarPos = new THREE.Vector3(20.8, 0, 4.4);
  const carGroup = new THREE.Group();
  carGroup.position.copy(garageCarPos);
  const carPaintMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.45 })
  );
  const carChassis = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.15, 0.72, 4.35)), carPaintMat);
  carChassis.position.y = 0.64;
  carGroup.add(carChassis);
  const carCabin = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.88, 0.65, 2.15)), carPaintMat);
  carCabin.position.set(0, 1.28, -0.25);
  carGroup.add(carCabin);

  // Openable Hood (tilted up until engine_part + car_battery are installed)
  const carHoodPivot = new THREE.Group();
  carHoodPivot.position.set(0, 1.0, 0.85);
  const carHood = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.96, 0.08, 1.25)), carPaintMat);
  carHood.position.set(0, 0, 0.62);
  carHoodPivot.add(carHood);
  carHoodPivot.rotation.x = -0.58;
  carGroup.add(carHoodPivot);

  // 3 installed wheels + 1 detachable front-right wheel (`spareWheelMesh`)
  const wheelGeom = trackGeom(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14));
  wheelGeom.rotateZ(Math.PI / 2);
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 }));
  const wheelCoords: Array<[number, number, number]> = [
    [-1.08, 0.36, 1.35],
    [-1.08, 0.36, -1.35],
    [1.08, 0.36, -1.35],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = new THREE.Mesh(wheelGeom, tireMat);
    w.position.set(wx, wy, wz);
    carGroup.add(w);
  }
  const spareWheelMesh = new THREE.Mesh(wheelGeom, tireMat);
  spareWheelMesh.position.set(1.08, 0.36, 1.35);
  spareWheelMesh.visible = false;
  carGroup.add(spareWheelMesh);

  // Headlight bulbs (glow brightly once battery + key installed / ignited)
  const carHeadlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#475569',
      emissive: new THREE.Color('#fef08a'),
      emissiveIntensity: 0,
    })
  );
  const hlL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.28, 0.16, 0.08)), carHeadlightMat);
  hlL.position.set(-0.72, 0.72, 2.18);
  const hlR = hlL.clone();
  hlR.position.set(0.72, 0.72, 2.18);
  carGroup.add(hlL, hlR);
  group.add(carGroup);
  wallColliders.push({
    minX: garageCarPos.x - 1.25,
    maxX: garageCarPos.x + 1.25,
    minY: 0,
    maxY: 1.8,
    minZ: garageCarPos.z - 2.35,
    maxZ: garageCarPos.z + 2.35,
  });

  // Front Exit Lock Indicators (4 physical lock meshes mounted on door frame)
  const lockIndicatorMats: Partial<Record<JafaritoLockId, THREE.MeshStandardMaterial>> = {};
  const lockSpecs: Array<{ id: JafaritoLockId; x: number; y: number; color: string }> = [
    { id: 'main_chain_lock', x: -0.65, y: 1.45, color: '#94a3b8' },
    { id: 'main_brass_lock', x: 0.65, y: 1.45, color: '#f59e0b' },
    { id: 'main_gear_lock', x: -0.65, y: 0.95, color: '#ea580c' },
    { id: 'main_cipher_lock', x: 0.65, y: 0.95, color: '#ef4444' },
  ];
  for (const ls of lockSpecs) {
    const lMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: ls.color,
        emissive: new THREE.Color(ls.color),
        emissiveIntensity: 0.45,
      })
    );
    const lMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.2, 0.24, 0.14)), lMat);
    lMesh.position.set(ls.x, ls.y, 13.78);
    group.add(lMesh);
    lockIndicatorMats[ls.id] = lMat;
  }

  // =====================================================================
  // 7) INTERACTIVE STATIONS & COLLECTIBLE ITEMS / CLUES
  // =====================================================================
  const frontDoorPos = new THREE.Vector3(0, 0, 13.2);
  const yardGatePos = new THREE.Vector3(0, 0, 31.2);
  const garageShutterPos = new THREE.Vector3(20.8, 0, 14.0);

  stations.push(
    {
      id: 'front_exit_door',
      labelAr: 'البوابة الرئيسية (تفكيك الأقفال الأربعة)',
      pos: new THREE.Vector3(0, 1.2, 13.5),
      radius: 2.35,
    },
    {
      id: 'surveillance_panel',
      labelAr: 'وحدة تحكم كاميرات المراقبة',
      pos: new THREE.Vector3(7.8, 1.0, 0.5),
      radius: 2.2,
    },
    {
      id: 'gear_mechanism',
      labelAr: 'آلية التروس الميكانيكية (غرفة الصيانة)',
      pos: new THREE.Vector3(11.6, 0.9, 12.0),
      radius: 2.2,
    },
    {
      id: 'basement_valve',
      labelAr: 'صمام الأنابيب البخاري (القبو)',
      pos: new THREE.Vector3(8.6, -2.5, -2.6),
      radius: 2.3,
    },
    {
      id: 'library_bookshelf',
      labelAr: 'الرف السري المتحرك في المكتبة',
      pos: new THREE.Vector3(15.2, 1.2, -8.1),
      radius: 2.2,
    },
    {
      id: 'garage_car',
      labelAr: 'سيارة الهروب القديمة (المرآب)',
      pos: new THREE.Vector3(20.8, 0.8, 4.4),
      radius: 3.1,
    },
    {
      id: 'garage_shutter',
      labelAr: 'بوابة المرآب المعدنية',
      pos: new THREE.Vector3(20.8, 1.2, 13.2),
      radius: 2.4,
    }
  );

  const addPickup = (
    id: string,
    kind: EstatePickupKind,
    labelAr: string,
    x: number,
    y: number,
    z: number,
    colorHex: string
  ) => {
    const itemGroup = new THREE.Group();
    itemGroup.position.set(x, y, z);

    const geom =
      kind.category === 'clue'
        ? trackGeom(new THREE.BoxGeometry(0.32, 0.04, 0.24))
        : kind.category === 'car_part'
        ? trackGeom(new THREE.BoxGeometry(0.34, 0.28, 0.34))
        : trackGeom(new THREE.BoxGeometry(0.28, 0.16, 0.22));
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0.45,
        roughness: 0.32,
      })
    );
    const mesh = new THREE.Mesh(geom, mat);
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

  // --- Tools & Car Parts & Clues Across All Rooms ---
  // Main Hall & Dining & Kitchen
  addPickup('clue_note_foyer', { category: 'clue', clueId: 'note_foyer_log' }, 'ملاحظة: سجل الصالة الممزق', 3.1, 0.92, 7.6, '#fde68a');
  addPickup('tool_wrench', { category: 'tool', toolId: 'wrench' }, 'مفتاح ربط ميكانيكي', -8.0, 0.95, -7.2, '#fb923c');
  addPickup('clue_symbol_1', { category: 'clue', clueId: 'clue_symbol_1' }, 'لوح الملاحظة (الرمز 1)', -10.5, 0.98, 7.4, '#c084fc');

  // Surveillance & Library
  addPickup('clue_tape_surv', { category: 'clue', clueId: 'tape_surveillance_1' }, 'تسجيل مراقبة #03', 8.8, 0.96, 0.3, '#34d399');
  addPickup('clue_symbol_2', { category: 'clue', clueId: 'clue_symbol_2' }, 'مذكرة المراقبة (الرمز 2)', 6.8, 0.96, 0.3, '#c084fc');
  addPickup('clue_library_note', { category: 'clue', clueId: 'note_library_book' }, 'مخطوطة الرف المتحرك', 7.2, 0.92, -3.2, '#fde68a');

  // Locked Storage Room (x: 11..16, z: -1..6.5) -> Bolt Cutters + Fuel Can
  addPickup('tool_bolt_cutters', { category: 'tool', toolId: 'bolt_cutters' }, 'قطّاعة الأقفال الحديدية', 13.8, 1.15, 0.8, '#f87171');
  addPickup('part_fuel_can', { category: 'car_part', partId: 'fuel_can' }, 'جالون وقود السيارة', 14.0, 0.95, 3.3, '#ef4444');

  // Secret Library Corridor (x: 16..19.5, z: -11..-5) -> Brass Key + Car Key
  addPickup('tool_brass_key', { category: 'tool', toolId: 'brass_key' }, 'مفتاح النحاس العتيق', 18.2, 0.95, -9.8, '#fbbf24');
  addPickup('part_car_key', { category: 'car_part', partId: 'car_key' }, 'مفتاح تشغيل السيارة', 18.4, 0.95, -7.8, '#38bdf8');

  // Garage
  addPickup('clue_garage_note', { category: 'clue', clueId: 'note_garage_checklist' }, 'قائمة صيانة السيارة', 24.1, 0.95, 1.5, '#fde68a');

  // Upper Floor
  addPickup('tool_library_book', { category: 'tool', toolId: 'library_book' }, 'المجلد الأحمر المشقوق', -13.8, 5.15, -3.4, '#dc2626');
  addPickup('part_spare_wheel', { category: 'car_part', partId: 'spare_wheel' }, 'إطار السيارة الاحتياطي', -12.6, 4.65, 11.4, '#38bdf8');
  addPickup('clue_symbol_4', { category: 'clue', clueId: 'clue_symbol_4' }, 'يوميات النوم (الرمز 4)', -13.6, 5.2, 8.2, '#c084fc');
  addPickup('tool_basement_valve', { category: 'tool', toolId: 'basement_valve' }, 'صمام الحديد الثقيل', 13.8, 4.95, -4.5, '#fb923c');
  addPickup('pickup_battery_attic', { category: 'battery' }, 'بطارية كشاف إضافية', 12.2, 4.95, 7.6, '#fde047');

  // Dark Basement
  addPickup('clue_symbol_3', { category: 'clue', clueId: 'clue_symbol_3' }, 'حفر القبو (الرمز 3)', -8.5, -2.85, -5.5, '#c084fc');
  addPickup('clue_tape_basement', { category: 'clue', clueId: 'tape_basement_victim' }, 'شريط تسجيل القبو', -5.4, -2.85, 2.2, '#34d399');
  addPickup('pickup_battery_base', { category: 'battery' }, 'بطارية كشاف (القبو)', 3.2, -2.85, 3.8, '#fde047');

  // =====================================================================
  // 8) COMPLETE CONNECTED WAYPOINT GRAPH (Ground + Upper + Basement + Garage + Secret + Yard)
  // =====================================================================
  const addWp = (
    id: string,
    x: number,
    y: number,
    z: number,
    floor: HouseWaypoint['floor']
  ) => {
    waypoints.set(id, { id, pos: new THREE.Vector3(x, y, z), floor, neighbors: [] });
  };
  const linkWp = (a: string, b: string, doorId?: string) => {
    waypoints.get(a)?.neighbors.push({ to: b, doorId });
    waypoints.get(b)?.neighbors.push({ to: a, doorId });
  };

  addWp('hall_south', 0, 0, 10.5, 'ground');
  addWp('hall_center', 0, 0, 3.0, 'ground');
  addWp('hall_north', 0, 0, -2.5, 'ground');
  addWp('kitchen_door', -7.0, 0, -5.0, 'ground');
  addWp('kitchen_center', -10.5, 0, -5.5, 'ground');
  addWp('dining_door', -7.0, 0, 7.0, 'ground');
  addWp('dining_center', -10.5, 0, 3.2, 'ground');
  addWp('library_door', 7.0, 0, -5.0, 'ground');
  addWp('library_secret_side', 14.4, 0, -8.1, 'ground');
  addWp('secret_corridor', 17.8, 0, -8.0, 'secret');
  addWp('surv_center', 7.8, 0, 2.8, 'ground');
  addWp('maint_center', 9.0, 0, 10.0, 'ground');
  addWp('maint_storage_front', 13.5, 0, 8.2, 'ground');
  addWp('storage_center', 13.5, 0, 3.2, 'ground');
  addWp('garage_entry', 18.2, 0, 10.0, 'garage');
  addWp('garage_north', 18.2, 0, -1.5, 'garage');
  addWp('garage_car_side', 23.2, 0, 4.4, 'garage');

  addWp('stair_upper', 0, 4.25, -9.8, 'upper');
  addWp('up_west_corr_n', -6.5, 4.25, -5.0, 'upper');
  addWp('up_west_corr_s', -6.5, 4.25, 8.0, 'upper');
  addWp('up_guest', -11.5, 4.25, -3.0, 'upper');
  addWp('up_master', -11.5, 4.25, 8.0, 'upper');
  addWp('up_east_corr_n', 6.5, 4.25, -5.0, 'upper');
  addWp('up_east_corr_s', 6.5, 4.25, 8.0, 'upper');
  addWp('up_caretaker', 11.8, 4.25, -3.0, 'upper');
  addWp('up_attic', 11.8, 4.25, 8.0, 'upper');

  addWp('base_west_stairs', -14.3, -3.6, -9.8, 'basement');
  addWp('base_boiler_w', -6.0, -3.6, -3.0, 'basement');
  addWp('base_gen_e', 5.0, -3.6, -3.0, 'basement');

  addWp('yard_front', 0, 0, 16.5, 'yard');
  addWp('yard_garage', 20.8, 0, 16.5, 'yard');

  // Links
  linkWp('hall_south', 'hall_center');
  linkWp('hall_center', 'hall_north');
  linkWp('hall_north', 'kitchen_door', 'door_hall_kitchen');
  linkWp('kitchen_door', 'kitchen_center');
  linkWp('kitchen_center', 'dining_center', 'door_kitchen_dining');
  linkWp('dining_center', 'dining_door');
  linkWp('dining_door', 'hall_south', 'door_hall_dining');
  linkWp('hall_north', 'library_door', 'door_hall_library');
  linkWp('library_door', 'library_secret_side');
  linkWp('library_secret_side', 'secret_corridor', 'secret_library_door');
  linkWp('secret_corridor', 'garage_north', 'door_secret_exit');
  linkWp('hall_center', 'surv_center', 'door_hall_surv');
  linkWp('hall_south', 'maint_center', 'door_hall_maint');
  linkWp('maint_center', 'maint_storage_front');
  linkWp('maint_storage_front', 'storage_center', 'door_storage_room');
  linkWp('maint_storage_front', 'garage_entry', 'door_maint_garage');
  linkWp('garage_entry', 'garage_car_side');
  linkWp('garage_car_side', 'garage_north');

  linkWp('hall_north', 'stair_upper');
  linkWp('stair_upper', 'up_west_corr_n');
  linkWp('up_west_corr_n', 'up_west_corr_s');
  linkWp('up_west_corr_n', 'up_guest', 'door_up_guest');
  linkWp('up_west_corr_s', 'up_master', 'door_up_master');
  linkWp('stair_upper', 'up_east_corr_n');
  linkWp('up_east_corr_n', 'up_east_corr_s');
  linkWp('up_east_corr_n', 'up_caretaker', 'door_up_caretaker');
  linkWp('up_east_corr_s', 'up_attic', 'door_up_attic');

  linkWp('kitchen_center', 'base_west_stairs');
  linkWp('base_west_stairs', 'base_boiler_w');
  linkWp('base_boiler_w', 'base_gen_e', 'door_basement_boiler');

  linkWp('hall_south', 'yard_front', 'front_exit_door');
  linkWp('garage_entry', 'yard_garage', 'garage_shutter_door');
  linkWp('yard_front', 'yard_garage');

  // Fix Upper Corridor walls cleanly with doors (x = -8 and x = +8)
  // Upper West x = -8 (y: 4.25..8.4): Guest door (-4..-2), Master door (7..9)
  addBox(-8, 6.32, -6.25, 0.24, 4.15, 4.5, roomWallMat, true); // -8.5..-4
  addBox(-8, 7.68, -3.0, 0.24, 1.45, 2.0, roomWallMat, true); // lintel
  addBox(-8, 6.32, 2.5, 0.24, 4.15, 9.0, roomWallMat, true); // -2..7
  addBox(-8, 7.68, 8.0, 0.24, 1.45, 2.0, roomWallMat, true); // lintel
  addBox(-8, 6.32, 11.5, 0.24, 4.15, 5.0, roomWallMat, true); // 9..14
  addDoor({
    id: 'door_up_guest',
    labelAr: 'باب غرفة الضيوف العلوية',
    axis: 'x',
    x: -8,
    y: 4.25,
    z: -3,
    width: 1.96,
    height: 2.65,
  });
  addDoor({
    id: 'door_up_master',
    labelAr: 'باب غرفة النوم الرئيسية',
    axis: 'x',
    x: -8,
    y: 4.25,
    z: 8,
    width: 1.96,
    height: 2.65,
  });

  // Upper East x = +8 (y: 4.25..8.4): Caretaker door (-4..-2), Attic door (7..9)
  addBox(8, 6.32, -6.25, 0.24, 4.15, 4.5, roomWallMat, true);
  addBox(8, 7.68, -3.0, 0.24, 1.45, 2.0, roomWallMat, true);
  addBox(8, 6.32, 2.5, 0.24, 4.15, 9.0, roomWallMat, true);
  addBox(8, 7.68, 8.0, 0.24, 1.45, 2.0, roomWallMat, true);
  addBox(8, 6.32, 11.5, 0.24, 4.15, 5.0, roomWallMat, true);
  addDoor({
    id: 'door_up_caretaker',
    labelAr: 'باب غرفة الحارس العلوية',
    axis: 'x',
    x: 8,
    y: 4.25,
    z: -3,
    width: 1.96,
    height: 2.65,
  });
  addDoor({
    id: 'door_up_attic',
    labelAr: 'باب الغرفة الشرقية العلوية',
    axis: 'x',
    x: 8,
    y: 4.25,
    z: 8,
    width: 1.96,
    height: 2.65,
  });

  // =====================================================================
  // 9) UNSTABLE FLICKERING HORROR LIGHTING & 4-LIGHT GPU POOL
  // =====================================================================
  addLamp(0, 6.2, 3.0, '#ffd89b', 2.4, 16, 'unstable', 1.1); // Chandelier
  addLamp(0, 3.6, 11.2, '#f59e0b', 1.8, 12, 'flicker_fast', 2.4); // Front foyer
  addLamp(-10.5, 3.7, -5.5, '#fed7aa', 1.6, 12, 'unstable', 3.7); // Kitchen
  addLamp(-10.5, 3.7, 7.5, '#fca5a5', 1.5, 12, 'unstable', 5.2); // Dining
  addLamp(10.5, 3.7, -5.5, '#fdba74', 1.55, 12, 'unstable', 6.8); // Library
  addLamp(8.0, 3.6, 3.0, '#86efac', 1.35, 10, 'flicker_fast', 8.1); // Surveillance CRT glow
  addLamp(13.5, 3.6, 2.5, '#fde68a', 1.4, 10, 'unstable', 8.8); // Storage Room
  addLamp(10.0, 3.7, 10.5, '#fde047', 1.6, 12, 'unstable', 9.4); // Maintenance
  addLamp(20.8, 3.9, 4.4, '#e2e8f0', 1.85, 14, 'unstable', 10.7); // Garage
  addLamp(-6.5, 7.8, 1.5, '#fbbf24', 1.45, 12, 'flicker_fast', 12.0); // Upper West Corridor
  addLamp(6.5, 7.8, 1.5, '#fbbf24', 1.45, 12, 'unstable', 13.3); // Upper East Corridor
  addLamp(-12.0, 7.8, -4.5, '#fde68a', 1.4, 11, 'unstable', 13.9); // Upper Guest Bedroom
  addLamp(-12.0, 7.8, 8.2, '#fde68a', 1.4, 11, 'unstable', 14.2); // Upper Master Bedroom
  addLamp(12.0, 7.8, -4.5, '#fde68a', 1.4, 11, 'unstable', 14.9); // Upper Caretaker Room
  addLamp(12.0, 7.8, 8.2, '#fde68a', 1.4, 11, 'unstable', 15.4); // Upper Attic Study
  addLamp(-6.5, -0.4, -3.0, '#dc2626', 1.5, 12, 'red_dim', 14.5); // Basement Boiler RED
  addLamp(5.5, -0.4, -3.0, '#b91c1c', 1.5, 12, 'red_dim', 16.0); // Basement Generator RED
  addLamp(0, 3.6, 16.2, '#93c5fd', 1.4, 15, 'yard', 17.5); // Courtyard Lantern

  const constrainedGpu = isConstrainedMobileGpu();
  const poolSize = constrainedGpu ? 4 : 5;
  const houseInteriorLights: THREE.PointLight[] = [];
  for (let i = 0; i < poolSize; i++) {
    const pl = new THREE.PointLight('#fbbf24', 1.2, 16, 1.05);
    pl.castShadow = false;
    group.add(pl);
    houseInteriorLights.push(pl);
  }

  let activeDifficulty: JafaritoDifficulty = 'medium';
  let difficultyScale = 4.2;
  let lastBuzzEmitAt = -10;
  const setLightingDifficulty = (difficulty: JafaritoDifficulty) => {
    activeDifficulty = difficulty;
    difficultyScale =
      difficulty === 'easy'
        ? 5.8
        : difficulty === 'medium'
        ? 4.2
        : difficulty === 'hard'
        ? 0.92
        : 0.36;
  };

  const evaluateLampIntensity = (lamp: HouseLampEntry, elapsed: number): number => {
    const isLitMode = activeDifficulty === 'easy' || activeDifficulty === 'medium';

    if (lamp.mode === 'yard') {
      const mult = isLitMode ? difficultyScale * 0.72 : Math.max(0.4, difficultyScale * 0.75);
      return lamp.baseIntensity * mult * (0.93 + Math.sin(elapsed * 3.2 + lamp.phase) * 0.07);
    }
    if (lamp.mode === 'red_dim') {
      const mult = isLitMode ? difficultyScale * 0.68 : Math.max(0.5, difficultyScale * 0.9);
      return lamp.baseIntensity * mult * (0.82 + Math.sin(elapsed * 2.8 + lamp.phase) * 0.18);
    }

    // Easy & Medium: keep house warmly illuminated with zero blackouts
    if (isLitMode) {
      const gentlePulse =
        activeDifficulty === 'easy'
          ? 0.95 + Math.sin(elapsed * 2.6 + lamp.phase) * 0.05
          : 0.9 + Math.sin(elapsed * 5.2 + lamp.phase) * 0.08;
      return lamp.baseIntensity * difficultyScale * gentlePulse;
    }

    // Hard & Impossible: dark horror atmosphere with unpredictable blackouts & electrical sputtering
    if (elapsed >= lamp.nextBlackoutAt) {
      lamp.blackoutUntil = elapsed + 1.8 + ((lamp.phase * 1.7) % 2.8);
      lamp.nextBlackoutAt = lamp.blackoutUntil + 7.5 + ((lamp.phase * 2.3) % 9.5);
    }
    if (elapsed < lamp.blackoutUntil) {
      const sputter = Math.sin(elapsed * 47 + lamp.phase) > 0.88 ? 0.35 : 0.03;
      return lamp.baseIntensity * sputter * difficultyScale;
    }

    const noise =
      Math.sin(elapsed * (lamp.mode === 'flicker_fast' ? 23 : 11) + lamp.phase) * 0.22 +
      Math.cos(elapsed * 37 + lamp.phase * 2) * 0.14;
    return Math.max(0.06, lamp.baseIntensity * difficultyScale * (0.88 + noise));
  };

  const defaultAnchor = new THREE.Vector3(0, 1.5, 10);
  const updateVisuals = (
    dt: number,
    elapsed: number,
    state: EstateWorldVisualState,
    playerPos?: THREE.Vector3,
    onLampBuzzNearPlayer?: () => void
  ) => {
    const anchor = playerPos ?? defaultAnchor;

    // 1) Doors & Sliding Secret Shelves / Garage Shutter
    for (const d of doors) {
      if (d.isSlidingSecret && d.slideOpenOffset && d.closedOrigin) {
        const targetFactor = d.isOpen ? 1 : 0;
        d.currentAngle = THREE.MathUtils.damp(d.currentAngle, targetFactor, 5.5, dt);
        d.pivot.position
          .copy(d.closedOrigin)
          .addScaledVector(d.slideOpenOffset, d.currentAngle);
      } else {
        const desiredAngle = d.isOpen ? Math.PI * 0.48 : 0;
        d.targetAngle = desiredAngle;
        d.currentAngle = THREE.MathUtils.damp(d.currentAngle, desiredAngle, 7.5, dt);
        d.pivot.rotation.y = d.currentAngle;
      }
      if (d.isOpen) {
        d.collider.minY = 999;
        d.collider.maxY = 1000;
      } else {
        d.collider.minY = d.hingePos.y;
        d.collider.maxY = d.hingePos.y + d.height;
      }
    }

    // 2) Multi-part Car Visual Updates
    const hasEngineAndBattery =
      state.installedCarParts.includes('engine_part') &&
      state.installedCarParts.includes('car_battery');
    carHoodPivot.rotation.x = THREE.MathUtils.damp(
      carHoodPivot.rotation.x,
      hasEngineAndBattery ? 0 : -0.58,
      5,
      dt
    );
    spareWheelMesh.visible = state.installedCarParts.includes('spare_wheel');
    carHeadlightMat.emissiveIntensity = state.carStarted
      ? 2.8
      : state.installedCarParts.includes('car_battery')
      ? 0.45
      : 0;

    // 3) Main Exit Lock Visuals
    for (const ls of lockSpecs) {
      const m = lockIndicatorMats[ls.id];
      if (!m) continue;
      const unlocked = state.unlockedLocks.includes(ls.id);
      m.emissive.set(unlocked ? '#22c55e' : ls.color);
      m.emissiveIntensity = unlocked ? 1.1 : 0.45 + Math.sin(elapsed * 3.5) * 0.2;
    }

    // 4) Pickup Spin & Bob
    for (const p of pickups) {
      p.mesh.visible = !p.collected;
      if (!p.collected) {
        p.mesh.rotation.y = elapsed * 1.4;
      }
    }

    // 5) Unstable Lamp Flickering & Nearest GPU Light Pool Assignment
    const isLitMode = activeDifficulty === 'easy' || activeDifficulty === 'medium';
    const distBoost = activeDifficulty === 'easy' ? 1.45 : activeDifficulty === 'medium' ? 1.3 : 1.0;
    const scored = lampEntries
      .map((lamp) => {
        const effInt = evaluateLampIntensity(lamp, elapsed);
        lamp.bulbMat.emissiveIntensity = isLitMode
          ? 2.1
          : effInt > 0.15
          ? 0.8 + effInt * 0.7
          : 0.05;
        const dSq = lamp.pos.distanceToSquared(anchor);
        if (
          !isLitMode &&
          onLampBuzzNearPlayer &&
          dSq < 64 &&
          effInt < lamp.baseIntensity * 0.25 &&
          elapsed - lastBuzzEmitAt > 2.2
        ) {
          lastBuzzEmitAt = elapsed;
          onLampBuzzNearPlayer();
        }
        return { lamp, effInt, dSq };
      })
      .sort((a, b) => a.dSq - b.dSq);

    for (let i = 0; i < houseInteriorLights.length; i++) {
      const pl = houseInteriorLights[i];
      const pick = scored[i];
      if (!pick) {
        pl.intensity = 0;
        continue;
      }
      pl.position.copy(pick.lamp.pos);
      pl.color.set(pick.lamp.tintHex);
      pl.distance = pick.lamp.dist * distBoost;
      pl.intensity = pick.effInt;
    }
  };

  const isOnCreakingWood = (x: number, y: number, z: number): boolean => {
    for (const zDef of woodCreakZones) {
      if (
        x >= zDef.minX &&
        x <= zDef.maxX &&
        z >= zDef.minZ &&
        z <= zDef.maxZ &&
        y >= zDef.minY &&
        y <= zDef.maxY
      ) {
        return true;
      }
    }
    return false;
  };

  const getFloorHeightAt = (x: number, z: number, currentY: number): number => {
    for (const st of stairSlopes) {
      if (x >= st.minX && x <= st.maxX) {
        const zLo = Math.min(st.zStart, st.zEnd) - 0.3;
        const zHi = Math.max(st.zStart, st.zEnd) + 0.3;
        if (z >= zLo && z <= zHi) {
          const minY = Math.min(st.yStart, st.yEnd) - 0.9;
          const maxY = Math.max(st.yStart, st.yEnd) + 0.9;
          if (currentY >= minY && currentY <= maxY) {
            const t = THREE.MathUtils.clamp((z - st.zStart) / (st.zEnd - st.zStart), 0, 1);
            return THREE.MathUtils.lerp(st.yStart, st.yEnd, t);
          }
        }
      }
    }
    if (currentY > 2.4 && x >= -16 && x <= 16 && z >= -12 && z <= 14) {
      return 4.25;
    }
    if (currentY < -1.8 && x >= -16 && x <= 12 && z >= -11 && z <= 7) {
      return -3.6;
    }
    return 0;
  };

  const findNearestWaypoint = (pos: THREE.Vector3): string => {
    let bestId = 'hall_center';
    let bestScore = Infinity;
    for (const wp of waypoints.values()) {
      const dy = Math.abs(wp.pos.y - pos.y);
      const score = wp.pos.distanceToSquared(pos) + dy * dy * 3.5;
      if (score < bestScore) {
        bestScore = score;
        bestId = wp.id;
      }
    }
    return bestId;
  };

  const findPathWaypoints = (from: THREE.Vector3, to: THREE.Vector3): string[] => {
    const startId = findNearestWaypoint(from);
    const goalId = findNearestWaypoint(to);
    if (startId === goalId) return [goalId];

    const queue: string[] = [startId];
    const cameFrom = new Map<string, string | null>([[startId, null]]);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur === goalId) break;
      const wp = waypoints.get(cur);
      if (!wp) continue;
      for (const edge of wp.neighbors) {
        if (cameFrom.has(edge.to)) continue;
        // Monster cannot phase through un-opened secret doors or locked doors without unlocking, except normal unlocked doors
        if (edge.doorId) {
          const door = doors.find((d) => d.id === edge.doorId);
          if (
            door &&
            (door.lockedKey === 'secret_library' ||
              door.lockedKey === 'storage_door' ||
              door.lockedKey === 'front_exit' ||
              door.lockedKey === 'garage_shutter') &&
            !door.isOpen
          ) {
            continue;
          }
        }
        cameFrom.set(edge.to, cur);
        queue.push(edge.to);
      }
    }

    if (!cameFrom.has(goalId)) return [goalId];
    const path: string[] = [];
    let curr: string | null = goalId;
    while (curr) {
      path.push(curr);
      curr = cameFrom.get(curr) ?? null;
    }
    path.reverse();
    return path;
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
    woodCreakZones,
    doors,
    hidingSpots,
    pickups,
    stations,
    waypoints,
    frontDoorPos,
    yardGatePos,
    garageCarPos,
    garageShutterPos,
    houseInteriorLights,
    setLightingDifficulty,
    updateVisuals,
    isOnCreakingWood,
    getFloorHeightAt,
    findPathWaypoints,
    dispose,
  };
}
