import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildDimensionMaterialPack, DimensionsMaterialPack } from './dimensionsMaterials';
import {
  BackroomsEntityId,
  BackroomsLevelId,
  BackroomsPlayMode,
  DimensionsItemId,
  TransitionKind,
} from './dimensionsTypes';
import { getLevelSpec } from './dimensionsWorldData';

export const ARENA_HALF = 28;
const GRID_SIZE = 56; // 1m cells from -28 to +27

export interface WallBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  isDoor?: boolean;
  nodeId?: string;
}

export interface InteractiveNode {
  id: string;
  kind:
    | 'pickup'
    | 'locker'
    | 'transition'
    | 'secret_door'
    | 'false_gag_door'
    | 'wet_floor'
    | 'banana_peel'
    | 'bounce_pad'
    | 'duck_prop'
    | 'prop';
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  radius: number;
  labelAr: string;
  collected?: boolean;
  itemId?: DimensionsItemId;
  requiredKeycard?: DimensionsItemId;
  wallRef?: WallBox;
  transitionTarget?: BackroomsLevelId;
  transitionKind?: TransitionKind;
  propNameAr?: string;
}

export interface SecurityCamSpec {
  id: string;
  labelAr: string;
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
  offline: boolean;
  markerMesh: THREE.Mesh;
}

export interface AnimatedWorldProp {
  obj: THREE.Object3D;
  kind: 'spinY' | 'spinZ' | 'bobY' | 'waterShimmer';
  speed: number;
  baseY: number;
}

export class NavGrid {
  private blocked = new Uint8Array(GRID_SIZE * GRID_SIZE);
  private bfsQueue = new Int16Array(GRID_SIZE * GRID_SIZE);
  private bfsVisited = new Uint16Array(GRID_SIZE * GRID_SIZE);
  private bfsParent = new Int16Array(GRID_SIZE * GRID_SIZE);
  private bfsStamp = 1;

  public worldToCell(v: number): number {
    return Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(v + ARENA_HALF)));
  }

  public cellToWorld(c: number): number {
    return c - ARENA_HALF + 0.5;
  }

  public markBox(cx: number, cz: number, w: number, d: number, pad = 0.45): void {
    const minGx = this.worldToCell(cx - w / 2 - pad);
    const maxGx = this.worldToCell(cx + w / 2 + pad);
    const minGz = this.worldToCell(cz - d / 2 - pad);
    const maxGz = this.worldToCell(cz + d / 2 + pad);
    for (let gz = minGz; gz <= maxGz; gz += 1) {
      for (let gx = minGx; gx <= maxGx; gx += 1) {
        this.blocked[gz * GRID_SIZE + gx] = 1;
      }
    }
  }

  public clearBox(cx: number, cz: number, w: number, d: number): void {
    const minGx = this.worldToCell(cx - w / 2);
    const maxGx = this.worldToCell(cx + w / 2);
    const minGz = this.worldToCell(cz - d / 2);
    const maxGz = this.worldToCell(cz + d / 2);
    for (let gz = minGz; gz <= maxGz; gz += 1) {
      for (let gx = minGx; gx <= maxGx; gx += 1) {
        this.blocked[gz * GRID_SIZE + gx] = 0;
      }
    }
  }

  public isCellBlocked(gx: number, gz: number): boolean {
    if (gx <= 0 || gx >= GRID_SIZE - 1 || gz <= 0 || gz >= GRID_SIZE - 1) return true;
    return this.blocked[gz * GRID_SIZE + gx] === 1;
  }

  public isWalkable(x: number, z: number, radiusCells = 0): boolean {
    const cx = this.worldToCell(x);
    const cz = this.worldToCell(z);
    for (let dz = -radiusCells; dz <= radiusCells; dz += 1) {
      for (let dx = -radiusCells; dx <= radiusCells; dx += 1) {
        if (this.isCellBlocked(cx + dx, cz + dz)) return false;
      }
    }
    return true;
  }

  public findNextStepBFS(sx: number, sz: number, tx: number, tz: number): { x: number; z: number } | null {
    const startX = this.worldToCell(sx);
    const startZ = this.worldToCell(sz);
    let goalX = this.worldToCell(tx);
    let goalZ = this.worldToCell(tz);

    if (this.isCellBlocked(goalX, goalZ)) {
      let found = false;
      for (let r = 1; r <= 2 && !found; r += 1) {
        for (let dz = -r; dz <= r && !found; dz += 1) {
          for (let dx = -r; dx <= r && !found; dx += 1) {
            if (!this.isCellBlocked(goalX + dx, goalZ + dz)) {
              goalX += dx;
              goalZ += dz;
              found = true;
            }
          }
        }
      }
      if (!found) return null;
    }

    const startIdx = startZ * GRID_SIZE + startX;
    const goalIdx = goalZ * GRID_SIZE + goalX;
    if (startIdx === goalIdx) return { x: tx, z: tz };

    this.bfsStamp = (this.bfsStamp + 1) & 0xffff;
    if (this.bfsStamp === 0) {
      this.bfsVisited.fill(0);
      this.bfsStamp = 1;
    }
    const stamp = this.bfsStamp;

    let head = 0;
    let tail = 0;
    this.bfsQueue[tail++] = startIdx;
    this.bfsVisited[startIdx] = stamp;
    this.bfsParent[startIdx] = -1;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];

    let foundGoal = false;
    while (head < tail) {
      const cur = this.bfsQueue[head++];
      if (cur === goalIdx) {
        foundGoal = true;
        break;
      }
      const cx = cur % GRID_SIZE;
      const cz = Math.floor(cur / GRID_SIZE);

      for (let i = 0; i < dirs.length; i += 1) {
        const dx = dirs[i][0];
        const dz = dirs[i][1];
        const nx = cx + dx;
        const nz = cz + dz;
        if (this.isCellBlocked(nx, nz)) continue;
        if (dx !== 0 && dz !== 0) {
          if (this.isCellBlocked(cx + dx, cz) || this.isCellBlocked(cx, cz + dz)) continue;
        }
        const nIdx = nz * GRID_SIZE + nx;
        if (this.bfsVisited[nIdx] === stamp) continue;
        this.bfsVisited[nIdx] = stamp;
        this.bfsParent[nIdx] = cur;
        this.bfsQueue[tail++] = nIdx;
      }
    }

    if (!foundGoal) return null;

    let step = goalIdx;
    let guard = 0;
    while (this.bfsParent[step] !== startIdx && this.bfsParent[step] !== -1 && guard < 1200) {
      step = this.bfsParent[step];
      guard += 1;
    }
    return {
      x: this.cellToWorld(step % GRID_SIZE),
      z: this.cellToWorld(Math.floor(step / GRID_SIZE)),
    };
  }
}

export interface BuiltDimensionWorld {
  matPack: DimensionsMaterialPack;
  walls: WallBox[];
  nodes: InteractiveNode[];
  cams: SecurityCamSpec[];
  navGrid: NavGrid;
  animatedProps: AnimatedWorldProp[];
  particles: THREE.Points | null;
  playerSpawn: THREE.Vector3;
  monsterSpawns: Array<{ id: BackroomsEntityId; x: number; z: number }>;
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
  dispose: () => void;
}

function makeExitSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 58px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDimensionWorld(params: {
  worldGroup: THREE.Group;
  dimId: BackroomsLevelId;
  playMode: BackroomsPlayMode;
  teamCount: number;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
  shadowsEnabled: boolean;
  particlesEnabled: boolean;
}): BuiltDimensionWorld {
  const {
    worldGroup,
    dimId,
    playMode,
    teamCount,
    maxAnisotropy,
    isSoftwareGl,
    shadowsEnabled,
    particlesEnabled,
  } = params;
  const spec = getLevelSpec(dimId);
  const arch = spec.architecture;
  const matPack = buildDimensionMaterialPack(dimId, maxAnisotropy, isSoftwareGl);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];
  const walls: WallBox[] = [];
  const nodes: InteractiveNode[] = [];
  const cams: SecurityCamSpec[] = [];
  const animatedProps: AnimatedWorldProp[] = [];
  const navGrid = new NavGrid();

  // Batched static geometries per material to dramatically slash GPU draw calls -> 60-120 FPS!
  const staticBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const addCollider = (x: number, y: number, z: number, w: number, h: number, d: number, markNav = true): WallBox => {
    const wall: WallBox = {
      minX: x - w / 2 - 0.36,
      maxX: x + w / 2 + 0.36,
      minZ: z - d / 2 - 0.36,
      maxZ: z + d / 2 + 0.36,
      height: y + h / 2,
    };
    walls.push(wall);
    if (markNav) navGrid.markBox(x, z, w, d, 0.48);
    return wall;
  };

  const addStaticBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    markNav = true
  ): WallBox | undefined => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    const list = staticBuckets.get(mat);
    if (list) list.push(g);
    else staticBuckets.set(mat, [g]);
    if (collide) {
      return addCollider(x, y, z, w, h, d, markNav);
    }
    return undefined;
  };

  const addMeshBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    cast = false,
    markNav = true
  ): { mesh: THREE.Mesh; wall?: WallBox } => {
    const geo = regGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = false;
    mesh.castShadow = shadowsEnabled && !isSoftwareGl && cast && h > 0.35;
    worldGroup.add(mesh);
    const wall = collide ? addCollider(x, y, z, w, h, d, markNav) : undefined;
    return { mesh, wall };
  };

  const makeColorMat = (hex: string, rough = 0.68, metal = 0.12, emissiveHex?: string, emIntensity = 0.85) =>
    regMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: rough,
        metalness: metal,
        ...(emissiveHex ? { emissive: new THREE.Color(emissiveHex), emissiveIntensity: emIntensity } : {}),
      })
    );

  // ================= 1. CLEAN FLOOR, ACOUSTIC CEILING & FLUORESCENT PANELS =================
  addStaticBox(0, -0.25, 0, ARENA_HALF * 2, 0.5, ARENA_HALF * 2, matPack.floorMat, false, false);

  const wallH = arch === 'courtyard_windows' ? 6.8 : arch === 'endless_city' ? 6.0 : 4.5;
  if (!spec.isOutdoorVoid) {
    addStaticBox(0, wallH + 0.18, 0, ARENA_HALF * 2, 0.36, ARENA_HALF * 2, matPack.ceilingMat, false, false);
    if (!spec.isUltraDark) {
      // Crisp bright rectangular fluorescent ceiling panels (like Level 0 & Level 1 screenshots)
      const panelColor =
        arch === 'red_run_corridor'
          ? '#ff4d4d'
          : arch === 'pipe_corridors' || arch === 'electrical_cages'
          ? '#fef3c7'
          : arch === 'poolrooms_tiles'
          ? '#f0fdfa'
          : '#fffef2';
      const fluorPanelMat = regMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(panelColor) }));
      const pw = arch === 'warehouse_concrete' ? 4.4 : 2.3;
      const pd = arch === 'warehouse_concrete' ? 0.52 : 1.15;
      for (let lx = -18; lx <= 18; lx += 12) {
        for (let lz = -18; lz <= 18; lz += 12) {
          addStaticBox(lx, wallH - 0.02, lz, pw, 0.06, pd, fluorPanelMat, false, false);
        }
      }
    }
  } else {
    const skyDotMat = regMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.accentHex) }));
    for (let i = 0; i < 16; i += 1) {
      const sx = ((i * 37) % 50) - 25;
      const sz = ((i * 53) % 50) - 25;
      addStaticBox(sx, 14 + (i % 4), sz, 0.28, 0.28, 0.28, skyDotMat, false, false);
    }
  }

  const perimWalls: Array<[number, number, number, number]> = [
    [0, -ARENA_HALF, ARENA_HALF * 2, 1.2],
    [0, ARENA_HALF, ARENA_HALF * 2, 1.2],
    [-ARENA_HALF, 0, 1.2, ARENA_HALF * 2],
    [ARENA_HALF, 0, 1.2, ARENA_HALF * 2],
  ];
  perimWalls.forEach(([px, pz, pw, pd]) => {
    addStaticBox(px, wallH / 2, pz, pw, wallH, pd, matPack.wallMat, true, true);
    addStaticBox(px, 0.12, pz, pw + 0.06, 0.24, pd + 0.06, matPack.trimMat, false, false);
  });

  // Bare clean floor under playerSpawn — ZERO spawn pads, slabs, or floor clutter!
  const playerSpawn = new THREE.Vector3(0, 0, 21);

  // ================= 2. CLEAN BACKROOMS ARCHITECTURE BY LEVEL STYLE =================
  const addPillarWithTrim = (x: number, z: number, size = 1.45, h = wallH) => {
    addStaticBox(x, h / 2, z, size, h, size, matPack.wallMat, true, true);
    addStaticBox(x, 0.12, z, size + 0.1, 0.24, size + 0.1, matPack.trimMat, false, false);
  };

  const addMetalRack = (x: number, z: number, alongZ = true) => {
    const rw = alongZ ? 1.15 : 4.6;
    const rd = alongZ ? 4.6 : 1.15;
    // Empty industrial shelving rack matching Level 1 & Level 2 screenshots
    addCollider(x, 1.35, z, rw, 2.7, rd, true);
    for (const sy of [0.35, 1.25, 2.15]) {
      addStaticBox(x, sy, z, rw, 0.08, rd, matPack.metalMat, false, false);
    }
    const pxOff = alongZ ? rw * 0.44 : rw * 0.46;
    const pzOff = alongZ ? rd * 0.46 : rd * 0.44;
    addStaticBox(x - pxOff, 1.35, z - pzOff, 0.09, 2.7, 0.09, matPack.metalMat, false, false);
    addStaticBox(x + pxOff, 1.35, z - pzOff, 0.09, 2.7, 0.09, matPack.metalMat, false, false);
    addStaticBox(x - pxOff, 1.35, z + pzOff, 0.09, 2.7, 0.09, matPack.metalMat, false, false);
    addStaticBox(x + pxOff, 1.35, z + pzOff, 0.09, 2.7, 0.09, matPack.metalMat, false, false);
  };

  if (arch === 'mono_yellow_maze' || arch === 'greyscale_loop') {
    // Classic clean Backrooms Level 0 corridors & square trimmed pillars (Images 4-9)
    const segs: Array<[number, number, number, number]> = [
      [-11, -9, 12, 1.0],
      [11, -9, 12, 1.0],
      [-10, 4, 1.0, 12],
      [10, 4, 1.0, 12],
      [0, -15, 1.0, 10],
      [-18, -2, 6.5, 1.0],
      [18, 3, 6.5, 1.0],
    ];
    segs.forEach(([x, z, w, d]) => {
      addStaticBox(x, wallH / 2, z, w, wallH, d, matPack.wallMat, true, true);
      addStaticBox(x, 0.12, z, w + 0.06, 0.24, d + 0.06, matPack.trimMat, false, false);
    });
    addPillarWithTrim(-4.5, 10, 1.4);
    addPillarWithTrim(4.5, 10, 1.4);
    addPillarWithTrim(-4.5, -2, 1.4);
    addPillarWithTrim(4.5, -2, 1.4);
  } else if (arch === 'poolrooms_tiles' || arch === 'flooded_ocean_house') {
    const poolCenters: Array<[number, number, number, number]> =
      arch === 'flooded_ocean_house'
        ? [[0, -2, 34, 30]]
        : [
            [-8.5, -2, 10, 12],
            [9.5, -4, 9, 13],
          ];
    poolCenters.forEach(([px, pz, pw, pd]) => {
      if (arch === 'poolrooms_tiles') {
        // Stepped crisp ceramic tile basin borders (Image 3)
        addStaticBox(px, 0.18, pz - pd / 2, pw + 0.8, 0.36, 0.65, matPack.trimMat, true, true);
        addStaticBox(px, 0.18, pz + pd / 2, pw + 0.8, 0.36, 0.65, matPack.trimMat, true, true);
        addStaticBox(px - pw / 2 - 0.2, 0.18, pz, 0.6, 0.36, pd + 0.8, matPack.trimMat, true, true);
        addStaticBox(px + pw / 2 + 0.2, 0.18, pz, 0.6, 0.36, pd + 0.8, matPack.trimMat, true, true);
      }
      if (matPack.waterMat) {
        const wGeo = regGeo(new THREE.PlaneGeometry(pw, pd));
        const wMesh = new THREE.Mesh(wGeo, matPack.waterMat);
        wMesh.rotation.x = -Math.PI / 2;
        wMesh.position.set(px, 0.1, pz);
        worldGroup.add(wMesh);
        animatedProps.push({ obj: wMesh, kind: 'waterShimmer', speed: 1.5, baseY: 0.1 });
      }
    });
    if (arch === 'flooded_ocean_house') {
      addStaticBox(0, 1.8, -1, 9, 3.6, 0.8, matPack.woodMat, true, true);
      addStaticBox(-4.5, 1.8, 3, 0.8, 3.6, 8, matPack.woodMat, true, true);
      addStaticBox(4.5, 1.8, 3, 0.8, 3.6, 8, matPack.woodMat, true, true);
      addStaticBox(0, 3.85, 3, 10, 0.6, 9, makeColorMat('#1e293b', 0.8, 0.1), false, false);
    } else {
      addStaticBox(0, wallH / 2, -13, 12, wallH, 1.1, matPack.wallMat, true, true);
      addPillarWithTrim(0, 6, 1.6);
      addPillarWithTrim(-16, 4, 1.6);
      addPillarWithTrim(16, 4, 1.6);
    }
  } else if (arch === 'warehouse_concrete') {
    // Clean Level 1 warehouse concrete floor, red/rust horizontal stripe on walls, open side shelving racks (Image 1)
    [
      [0, -ARENA_HALF + 0.65, ARENA_HALF * 2 - 2, 0.08],
      [-ARENA_HALF + 0.65, 0, 0.08, ARENA_HALF * 2 - 2],
      [ARENA_HALF - 0.65, 0, 0.08, ARENA_HALF * 2 - 2],
    ].forEach(([sx, sz, sw, sd]) => {
      addStaticBox(sx, 3.05, sz, sw, 0.28, sd, matPack.trimMat, false, false);
    });
    addPillarWithTrim(-12, -12, 1.5);
    addPillarWithTrim(12, -12, 1.5);
    addPillarWithTrim(-12, 2, 1.5);
    addPillarWithTrim(12, 2, 1.5);
    // Side open racks leaving center wide and clean
    addMetalRack(-17.5, 8, true);
    addMetalRack(-17.5, -5, true);
    addMetalRack(17.5, 8, true);
    addMetalRack(17.5, -5, true);
  } else if (arch === 'pipe_corridors' || arch === 'electrical_cages') {
    // Clean Level 2 industrial ribbed corridor + wet reflective concrete floor + rack + wire-mesh divider (Image 2)
    for (const x of [-15, -6, 6, 15]) {
      addStaticBox(x, wallH / 2, -5, 1.2, wallH, 16, matPack.wallMat, true, true);
    }
    for (const pz of [-12, -4, 4, 12]) {
      addStaticBox(0, 3.9, pz, 40, 0.45, 0.45, matPack.metalMat, false, false);
    }
    addMetalRack(4.6, 8, true);
    // Wire-mesh fence dividers near far end (with walkable center gap)
    for (const fx of [-4.2, -3.0, -1.8, 1.8, 3.0, 4.2]) {
      addStaticBox(fx, 1.8, -14.5, 0.08, 3.6, 0.08, matPack.metalMat, false, false);
    }
    addStaticBox(-3.0, 1.8, -14.5, 3.0, 0.08, 0.08, matPack.metalMat, false, false);
    addStaticBox(3.0, 1.8, -14.5, 3.0, 0.08, 0.08, matPack.metalMat, false, false);
    if (arch === 'electrical_cages') {
      for (const sx of [-11, 11]) {
        addStaticBox(sx, 1.35, 8, 2.0, 2.7, 1.2, matPack.metalMat, true, true);
        addStaticBox(sx, 1.4, 8.65, 1.2, 0.4, 0.1, matPack.accentMat, false, false);
      }
    }
  } else if (arch === 'abandoned_cubicles') {
    const scrMat = matPack.monitorScreenTex
      ? regMat(
          new THREE.MeshStandardMaterial({
            map: matPack.monitorScreenTex,
            emissiveMap: matPack.monitorScreenTex,
            emissive: 0xffffff,
            emissiveIntensity: 0.85,
          })
        )
      : matPack.accentMat;
    [
      [-13, -10],
      [13, -10],
      [-13, 6],
      [13, 6],
    ].forEach(([cx, cz]) => {
      addStaticBox(cx, 1.15, cz, 7.0, 2.3, 0.45, matPack.wallMat, true, true);
      addStaticBox(cx, 1.15, cz, 0.45, 2.3, 6.2, matPack.wallMat, true, true);
      for (const sx of [-1.8, 1.8]) {
        addStaticBox(cx + sx, 0.75, cz + 1.5, 1.8, 0.14, 1.0, matPack.woodMat, true, true);
        addStaticBox(cx + sx, 1.15, cz + 1.25, 0.8, 0.6, 0.45, scrMat, false, false);
      }
    });
  } else if (arch === 'victorian_hotel') {
    if (dimId === 'level_manila') {
      addStaticBox(0, 0.45, 0, 3.8, 0.9, 2.2, matPack.woodMat, true, true);
      addStaticBox(0, 1.25, 0, 0.5, 0.7, 0.5, matPack.accentMat, false, false);
      const shelfMat = matPack.bookshelfTex
        ? regMat(new THREE.MeshStandardMaterial({ map: matPack.bookshelfTex, roughness: 0.75 }))
        : matPack.woodMat;
      addStaticBox(-10, 1.8, -10, 5.5, 3.6, 1.2, shelfMat, true, true);
      addStaticBox(10, 1.8, -10, 5.5, 3.6, 1.2, shelfMat, true, true);
    } else {
      addStaticBox(-10, wallH / 2, -6, 1.1, wallH, 16, matPack.wallMat, true, true);
      addStaticBox(10, wallH / 2, -6, 1.1, wallH, 16, matPack.wallMat, true, true);
      addStaticBox(0, 0.6, 7, 5.4, 1.2, 1.4, matPack.woodMat, true, true);
      addPillarWithTrim(-4.5, 11, 1.3);
      addPillarWithTrim(4.5, 11, 1.3);
    }
  } else if (arch === 'party_confetti_rooms') {
    if (matPack.partyBannerTex) {
      const bMat = regMat(
        new THREE.MeshStandardMaterial({
          map: matPack.partyBannerTex,
          emissiveMap: matPack.partyBannerTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.65,
        })
      );
      addStaticBox(0, 3.4, -18, 6.2, 2.6, 0.2, bMat, false, false);
    }
    const tables: Array<[number, number]> = [
      [-10, -4],
      [10, -4],
      [-10, 9],
      [10, 9],
    ];
    tables.forEach(([tx, tz]) => {
      addStaticBox(tx, 0.55, tz, 4.4, 1.1, 2.0, makeColorMat('#f8fafc', 0.5, 0.1), true, true);
    });
    addPillarWithTrim(0, -10, 1.5);
  } else if (arch === 'red_run_corridor') {
    addStaticBox(-9, wallH / 2, -2, 2.2, wallH, 34, matPack.wallMat, true, true);
    addStaticBox(9, wallH / 2, -2, 2.2, wallH, 34, matPack.wallMat, true, true);
    const stretchers: Array<[number, number]> = [
      [-3.4, 8],
      [3.2, 2],
      [-3.0, -5],
      [3.5, -12],
      [0, -18],
    ];
    stretchers.forEach(([sx, sz]) => {
      addStaticBox(sx, 0.55, sz, 2.1, 1.1, 1.2, matPack.metalMat, true, true);
      addStaticBox(sx, 1.18, sz, 2.0, 0.16, 1.1, makeColorMat('#f8fafc', 0.8, 0.05), false, false);
    });
  } else if (arch === 'end_library') {
    const shelfMat = matPack.bookshelfTex
      ? regMat(new THREE.MeshStandardMaterial({ map: matPack.bookshelfTex, roughness: 0.75 }))
      : matPack.woodMat;
    [
      [-14, -12],
      [-14, 0],
      [14, -12],
      [14, 0],
      [-7, -18],
      [7, -18],
    ].forEach(([ax, az]) => addStaticBox(ax, 1.9, az, 6.8, 3.8, 1.3, shelfMat, true, true));
    addStaticBox(0, 0.55, -4, 3.0, 1.1, 1.6, matPack.woodMat, true, true);
    if (matPack.monitorScreenTex) {
      const mMat = regMat(
        new THREE.MeshStandardMaterial({
          map: matPack.monitorScreenTex,
          emissiveMap: matPack.monitorScreenTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.9,
        })
      );
      addStaticBox(0, 1.45, -4, 1.2, 0.85, 0.65, mMat, false, false);
    }
  } else if (arch === 'courtyard_windows') {
    addPillarWithTrim(-11, -11, 2.0, wallH);
    addPillarWithTrim(11, -11, 2.0, wallH);
    addPillarWithTrim(-11, 11, 2.0, wallH);
    addPillarWithTrim(11, 11, 2.0, wallH);
    addStaticBox(0, 0.45, -2, 6.4, 0.9, 6.4, matPack.trimMat, true, true);
  } else if (arch === 'motion_castle') {
    [
      [-14, -10, '#fef08a'],
      [14, -10, '#bfdbfe'],
      [14, 8, '#fbcfe8'],
    ].forEach(([hx, hz, hex]) => {
      addStaticBox(Number(hx), 1.8, Number(hz), 6.2, 3.6, 5.6, makeColorMat(String(hex), 0.65, 0.05), true, true);
      addStaticBox(Number(hx), 4.0, Number(hz), 6.8, 0.8, 6.2, makeColorMat('#a855f7', 0.5, 0.1), false, false);
    });
    const skyCastle = new THREE.Group();
    skyCastle.position.set(0, 9.5, -10);
    const cMain = new THREE.Mesh(regGeo(new THREE.BoxGeometry(5, 3, 5)), makeColorMat('#c084fc', 0.4, 0.2, '#a855f7', 0.5));
    const spire = new THREE.Mesh(regGeo(new THREE.ConeGeometry(1.4, 3.2, 6)), makeColorMat('#fde047', 0.3, 0.2));
    spire.position.y = 3.0;
    skyCastle.add(cMain, spire);
    worldGroup.add(skyCastle);
    animatedProps.push({ obj: skyCastle, kind: 'bobY', speed: 1.1, baseY: 9.5 });
  } else if (arch === 'dark_suburbs' || arch === 'endless_city' || arch === 'wheat_field') {
    const roadHex = arch === 'wheat_field' ? '#78350f' : '#1e293b';
    addStaticBox(0, 0.02, 0, 7.2, 0.04, ARENA_HALF * 2 - 2, makeColorMat(roadHex, 0.88, 0.05), false, false);
    const blockH = arch === 'endless_city' ? 6.8 : arch === 'wheat_field' ? 2.6 : 4.0;
    [
      [-15, -12],
      [15, -12],
      [-15, 7],
      [15, 7],
    ].forEach(([bx, bz]) => {
      addStaticBox(bx, blockH / 2, bz, 6.8, blockH, 6.2, matPack.wallMat, true, true);
      if (arch === 'wheat_field') {
        addStaticBox(bx, blockH + 0.35, bz, 7.2, 0.65, 6.6, makeColorMat('#ca8a04', 0.75, 0.05), false, false);
      } else {
        addStaticBox(bx, blockH * 0.65, bz + 3.15, 1.4, 1.2, 0.12, matPack.accentMat, false, false);
      }
    });
  } else {
    [
      [-12, -12, 2.2],
      [12, -12, 2.4],
      [-12, 6, 2.0],
      [12, 6, 2.2],
      [0, -8, 2.5],
      [-20, -2, 1.8],
      [20, -2, 1.8],
    ].forEach(([fx, fz, sz]) => {
      addPillarWithTrim(fx, fz, sz);
    });
  }

  // ================= 3. HELPER FOR SAFE WALKABLE NODE PLACEMENT =================
  const usedSpots: Array<[number, number]> = [
    [playerSpawn.x, playerSpawn.z],
    [0, -25.5],
    [26.0, 0],
    [-26.0, -1],
    [26.0, -14],
    [-26.0, -14],
  ];

  const pickSafeSpot = (preferredX: number, preferredZ: number, minDist = 2.6): [number, number] => {
    const checkSpot = (cx: number, cz: number): boolean => {
      if (Math.abs(cx) > ARENA_HALF - 2.2 || Math.abs(cz) > ARENA_HALF - 2.2) return false;
      if (!navGrid.isWalkable(cx, cz, 0)) return false;
      for (const [ux, uz] of usedSpots) {
        if (Math.hypot(cx - ux, cz - uz) < minDist) return false;
      }
      return true;
    };

    if (checkSpot(preferredX, preferredZ)) {
      usedSpots.push([preferredX, preferredZ]);
      return [preferredX, preferredZ];
    }

    for (let r = 1; r <= 18; r += 1) {
      for (let a = 0; a < 16; a += 1) {
        const ang = (a / 16) * Math.PI * 2;
        const tx = Math.round(preferredX + Math.cos(ang) * r);
        const tz = Math.round(preferredZ + Math.sin(ang) * r);
        if (checkSpot(tx, tz)) {
          usedSpots.push([tx, tz]);
          return [tx, tz];
        }
      }
    }

    for (let gx = 4; gx < GRID_SIZE - 4; gx += 2) {
      for (let gz = 4; gz < GRID_SIZE - 4; gz += 2) {
        const wx = navGrid.cellToWorld(gx);
        const wz = navGrid.cellToWorld(gz);
        if (checkSpot(wx, wz)) {
          usedSpots.push([wx, wz]);
          return [wx, wz];
        }
      }
    }
    return [preferredX, preferredZ];
  };

  // ================= 4. CLEAN HIDING LOCKERS ONLY (ZERO FLOOR PICKUPS / ZERO CLUTTER!) =================
  const lockerMat = makeColorMat('#334155', 0.45, 0.65);
  [
    [-22, -17],
    [22, 14],
  ].forEach(([lx, lz], idx) => {
    const [sx, sz] = pickSafeSpot(lx, lz, 3.0);
    const { mesh: locker } = addMeshBox(sx, 1.35, sz, 1.3, 2.7, 1.15, lockerMat, true, false, true);
    addStaticBox(sx, 1.45, sz + 0.6, 0.85, 0.14, 0.08, matPack.accentMat, false, false);
    nodes.push({
      id: `locker_${idx}`,
      kind: 'locker',
      mesh: locker,
      x: sx,
      y: 0,
      z: sz,
      radius: 2.35,
      labelAr: '[E] اختباء داخل الخزانة',
    });
  });

  // ================= 5. CLEAN EXIT DOORWAYS WITH RED "EXIT" SIGNAGE (NO KEY LOCKS) =================
  const exitAnchors: Array<{ x: number; y: number; z: number; rotY: number }> = [
    { x: 0, y: 1.55, z: -27.15, rotY: 0 },
    { x: 27.15, y: 1.55, z: 0, rotY: Math.PI / 2 },
    { x: 27.15, y: 1.55, z: -14, rotY: Math.PI / 2 },
    { x: -27.15, y: 1.55, z: -14, rotY: Math.PI / 2 },
  ];

  const exitSignTex = makeExitSignTexture();
  if (exitSignTex) texturesToDispose.push(exitSignTex);
  const exitDoorVoidMat = makeColorMat('#070709', 0.9, 0.1);
  const exitSignMat = exitSignTex
    ? regMat(new THREE.MeshBasicMaterial({ map: exitSignTex }))
    : regMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));

  spec.exits.forEach((ex, idx) => {
    const pos = exitAnchors[idx % exitAnchors.length];
    const isEmergency = ex.kind === 'emergency_exit';
    const isNoclip = ex.kind === 'noclip_wall';
    const w = pos.rotY === 0 ? 2.4 : 0.36;
    const d = pos.rotY === 0 ? 0.36 : 2.4;
    const doorMat =
      idx === 0 || isEmergency
        ? exitDoorVoidMat
        : makeColorMat(isNoclip ? '#3b0764' : '#0f172a', 0.5, 0.25, isNoclip ? '#a855f7' : '#06b6d4', 0.5);
    const { mesh } = addMeshBox(pos.x, pos.y, pos.z, w, 3.1, d, doorMat, true, false, false);

    // Door frame trim + glowing red EXIT sign above primary doorway (matching Image 4)
    if (pos.rotY === 0) {
      addStaticBox(pos.x - 1.35, 1.55, pos.z + 0.12, 0.28, 3.2, 0.32, matPack.trimMat, false, false);
      addStaticBox(pos.x + 1.35, 1.55, pos.z + 0.12, 0.28, 3.2, 0.32, matPack.trimMat, false, false);
      addStaticBox(pos.x, 3.35, pos.z + 0.2, 1.1, 0.38, 0.14, exitSignMat, false, false);
    } else {
      const signSideX = pos.x > 0 ? pos.x - 0.22 : pos.x + 0.22;
      addStaticBox(signSideX, 3.35, pos.z, 0.14, 0.38, 1.1, exitSignMat, false, false);
    }

    nodes.push({
      id: `exit_${dimId}_${idx}_${ex.targetLevel}`,
      kind: 'transition',
      transitionKind: ex.kind,
      transitionTarget: ex.targetLevel,
      mesh,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      radius: 3.3,
      labelAr: `[E] ${ex.labelAr}`,
    });
  });

  // ================= 6. MERGE ALL STATIC GEOMETRY INTO SINGLE MESH PER MATERIAL =================
  for (const [mat, bucket] of staticBuckets.entries()) {
    if (bucket.length === 0) continue;
    const merged = bucket.length === 1 ? bucket[0] : mergeGeometries(bucket, false);
    if (bucket.length > 1) {
      for (const b of bucket) b.dispose();
    }
    if (merged) {
      regGeo(merged);
      const batchMesh = new THREE.Mesh(merged, mat);
      batchMesh.receiveShadow = false;
      batchMesh.castShadow = false;
      worldGroup.add(batchMesh);
    }
  }
  staticBuckets.clear();

  // ================= 7. 4 FIXED SECURITY CAMERAS =================
  const camDefs: Array<{ id: string; labelAr: string; pos: THREE.Vector3; lookAt: THREE.Vector3; offline: boolean }> = [
    {
      id: 'CAM-01',
      labelAr: 'CAM-01 — مدخل المستوى',
      pos: new THREE.Vector3(-24, 4.1, 24),
      lookAt: new THREE.Vector3(0, 1.0, 12),
      offline: false,
    },
    {
      id: 'CAM-02',
      labelAr: 'CAM-02 — الساحة الوسطى',
      pos: new THREE.Vector3(24, 4.1, 24),
      lookAt: new THREE.Vector3(0, 1.0, -2),
      offline: false,
    },
    {
      id: 'CAM-03',
      labelAr: 'CAM-03 — المخرج الشمالي',
      pos: new THREE.Vector3(-24, 4.1, -24),
      lookAt: new THREE.Vector3(0, 1.2, -16),
      offline: false,
    },
    {
      id: 'CAM-04',
      labelAr: 'CAM-04 — الجناح الشرقي',
      pos: new THREE.Vector3(24, 4.1, -24),
      lookAt: new THREE.Vector3(6, 1.0, -6),
      offline: Boolean(spec.isUltraDark) || Math.random() < 0.2,
    },
  ];
  camDefs.forEach((c) => {
    const camMat = makeColorMat('#0f172a', 0.4, 0.7, c.offline ? '#ef4444' : '#22c55e', 1.1);
    const { mesh: markerMesh } = addMeshBox(c.pos.x, c.pos.y, c.pos.z, 0.36, 0.26, 0.48, camMat, false, false, false);
    markerMesh.lookAt(c.lookAt);
    cams.push({ ...c, markerMesh });
  });

  // ================= 8. NATIVE BACKROOMS ENTITIES (SAFE ON LEVEL MANILA!) =================
  const monsterSpawns: Array<{ id: BackroomsEntityId; x: number; z: number }> = [];
  if (!spec.isSafeSanctuary && spec.nativeEntities.length > 0) {
    const desiredCount =
      dimId === 'level_exclamation'
        ? Math.min(5, Math.max(3, Math.ceil(teamCount / 2) + 2))
        : playMode === 'solo'
        ? 2
        : Math.min(5, Math.max(3, Math.ceil(teamCount / 2) + 1));
    const zoneCenters: Array<[number, number]> = [
      [-19, -18],
      [19, -18],
      [20, 4],
      [-20, 0],
      [0, -19],
    ];
    for (let i = 0; i < desiredCount; i += 1) {
      const entityId = spec.nativeEntities[i % spec.nativeEntities.length];
      const [zx, zz] = zoneCenters[i % zoneCenters.length];
      const [sx, sz] = pickSafeSpot(zx, zz, 5.2);
      monsterSpawns.push({ id: entityId, x: sx, z: sz });
    }
  }

  // ================= 9. ATMOSPHERIC PARTICLES =================
  let particles: THREE.Points | null = null;
  if (particlesEnabled) {
    const count = isSoftwareGl ? 50 : 120;
    const posAttr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      posAttr[i * 3] = (Math.random() - 0.5) * (ARENA_HALF * 1.85);
      posAttr[i * 3 + 1] = 0.4 + Math.random() * 3.8;
      posAttr[i * 3 + 2] = (Math.random() - 0.5) * (ARENA_HALF * 1.85);
    }
    const pGeo = regGeo(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(posAttr, 3));
    const pMat = regMat(
      new THREE.PointsMaterial({
        color: new THREE.Color(spec.accentHex),
        size: 0.14,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    particles = new THREE.Points(pGeo, pMat);
    worldGroup.add(particles);
  }

  return {
    matPack,
    walls,
    nodes,
    cams,
    navGrid,
    animatedProps,
    particles,
    playerSpawn,
    monsterSpawns,
    geos,
    mats,
    dispose: () => {
      matPack.dispose();
      for (const t of texturesToDispose) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
