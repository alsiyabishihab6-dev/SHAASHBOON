import * as THREE from 'three';
import { JafaritoDifficulty } from '../types';
import {
  buildCollectibleMesh3D,
  JAFARITO_ITEM_CATALOG,
  JafaritoCollectibleKind,
} from './jafaritoItems3d';
import {
  makeBookshelfTexture,
  makeDirtPathTextures,
  makeGrassGroundTextures,
  makeMarbleFoyerTextures,
  makePortraitCanvasTexture,
  makeSecretInscriptionTexture,
  makeStoneTileTextures,
  makeWallpaperTextures,
  makeWoodPlankTextures,
} from './jafaritoMaterials';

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
  lockedKey:
    | 'none'
    | 'foyer_key'
    | 'library_key'
    | 'garden_key'
    | 'crowbar'
    | 'ritual_done'
    | 'final_escape';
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

export interface HousePickupItem {
  id: string;
  kind: JafaritoCollectibleKind;
  labelAr: string;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
}

export interface HouseWaypoint {
  id: string;
  pos: THREE.Vector3;
  floor: 'yard' | 'ground' | 'upper' | 'basement' | 'chamber';
  neighbors: Array<{ to: string; doorId?: string }>;
}

interface HouseLampEntry {
  light: THREE.PointLight;
  bulbMat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  tintHex: string;
  isChamber?: boolean;
}

export interface HauntedHouseWorld {
  group: THREE.Group;
  wallColliders: WallColliderBox[];
  stairSlopes: StairSlopeDef[];
  doors: DoorRuntime[];
  hidingSpots: HidingSpotDef[];
  pickups: HousePickupItem[];
  waypoints: Map<string, HouseWaypoint>;
  clockPos: THREE.Vector3;
  bookLeverPos: THREE.Vector3;
  safePos: THREE.Vector3;
  cabinChestPos: THREE.Vector3;
  wellPos: THREE.Vector3;
  altarPos: THREE.Vector3;
  upperRitualPos: THREE.Vector3;
  secretHatchPos: THREE.Vector3;
  frontDoorPos: THREE.Vector3;
  finalGatePos: THREE.Vector3;
  houseInteriorLights: THREE.PointLight[];
  setLightingDifficulty: (difficulty: JafaritoDifficulty, altarSolved: boolean) => void;
  updateVisuals: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    state: {
      secretShelfOpen: boolean;
      safeOpened: boolean;
      cabinChestOpened: boolean;
      altarSolved: boolean;
      stormIntensity: number;
      lightningFlash: number;
    }
  ) => void;
  getFloorHeightAt: (x: number, z: number, currentY: number) => number;
  findPathWaypoints: (from: THREE.Vector3, to: THREE.Vector3) => string[];
  isOutsideArea: (pos: THREE.Vector3) => boolean;
  dispose: () => void;
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Grand Multi-Floor Haunted Mansion + Stormy Forest Exterior + Underground Catacombs & Huge Secret Chamber.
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
  const curtainMeshes: Array<{ mesh: THREE.Mesh; baseRotZ: number; phase: number }> = [];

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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  // --- PROCEDURAL PBR MATERIALS ---
  const floorTexs = makeWoodPlankTextures('#4d3324', '#3b2418', 5, 5);
  const marbleTexs = makeMarbleFoyerTextures();
  const wallTexs = makeWallpaperTextures('#4b4239', '#383028');
  const libraryWallTexs = makeWallpaperTextures('#3a2524', '#281817');
  const stoneTexs = makeStoneTileTextures(6, 6);
  const grassTexs = makeGrassGroundTextures();
  const dirtTexs = makeDirtPathTextures();
  const bookshelfTex = trackTex(makeBookshelfTexture());
  const inscriptionTex = trackTex(makeSecretInscriptionTexture());

  texs.push(
    floorTexs.map,
    floorTexs.bumpMap,
    ...(floorTexs.roughnessMap ? [floorTexs.roughnessMap] : []),
    marbleTexs.map,
    marbleTexs.bumpMap,
    wallTexs.map,
    wallTexs.bumpMap,
    libraryWallTexs.map,
    libraryWallTexs.bumpMap,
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
      roughnessMap: floorTexs.roughnessMap,
      bumpScale: 0.024,
      roughness: 0.74,
      metalness: 0.05,
    })
  );
  const marbleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: marbleTexs.map,
      bumpMap: marbleTexs.bumpMap,
      bumpScale: 0.018,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.45,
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
  const libWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: libraryWallTexs.map,
      bumpMap: libraryWallTexs.bumpMap,
      bumpScale: 0.022,
      roughness: 0.86,
    })
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTexs.map,
      bumpMap: stoneTexs.bumpMap,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.08,
    })
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2e1b12',
      bumpMap: floorTexs.bumpMap,
      bumpScale: 0.016,
      roughness: 0.76,
    })
  );
  const doorWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5a2e19',
      bumpMap: floorTexs.bumpMap,
      bumpScale: 0.018,
      roughness: 0.64,
    })
  );
  const bookshelfMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bookshelfTex,
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.34, metalness: 0.82 })
  );
  const ironGateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#18202c', roughness: 0.44, metalness: 0.86 })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#b48a3e', roughness: 0.28, metalness: 0.84 })
  );
  const yardGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTexs.map,
      bumpMap: grassTexs.bumpMap,
      bumpScale: 0.045,
      roughness: 0.94,
    })
  );
  const dirtPathMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dirtTexs.map,
      bumpMap: dirtTexs.bumpMap,
      bumpScale: 0.036,
      roughness: 0.9,
    })
  );
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#172a19', roughness: 0.92 })
  );
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#343a42', roughness: 0.9, metalness: 0.08 })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#241710', roughness: 0.96 })
  );
  const windowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.22,
      roughness: 0.1,
      metalness: 0.18,
      depthWrite: false,
    })
  );
  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5b1318',
      roughness: 0.88,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    })
  );
  const fabricMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b1d21', roughness: 0.88 }));
  const rugMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5b181f', roughness: 0.94 }));

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    yCenter: number,
    z: number,
    mat: THREE.Material,
    solid = true,
    colliderDoorId?: string
  ) => {
    const g = trackGeom(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, yCenter, z);
    mesh.receiveShadow = true;
    mesh.castShadow = h > 0.65 && yCenter >= 0;
    group.add(mesh);
    if (solid) {
      wallColliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: yCenter - h / 2,
        maxY: yCenter + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        doorId: colliderDoorId,
      });
    }
    return mesh;
  };

  const addWindowWallSegment = (
    axis: 'x' | 'z',
    centerX: number,
    floorY: number,
    centerZ: number,
    length: number,
    winWidth: number,
    matChoice: THREE.Material = wallMat,
    thickness = 0.46
  ) => {
    const wallH = 4.0;
    const sillH = 0.95;
    const lintelH = 0.8;
    const paneH = wallH - sillH - lintelH;
    const sideLen = Math.max(0.4, (length - winWidth) * 0.5);

    if (axis === 'x') {
      addBox(sideLen, wallH, thickness, centerX - winWidth * 0.5 - sideLen * 0.5, floorY + wallH * 0.5, centerZ, matChoice, true);
      addBox(sideLen, wallH, thickness, centerX + winWidth * 0.5 + sideLen * 0.5, floorY + wallH * 0.5, centerZ, matChoice, true);
      addBox(winWidth, sillH, thickness, centerX, floorY + sillH * 0.5, centerZ, matChoice, true);
      addBox(winWidth, lintelH, thickness, centerX, floorY + wallH - lintelH * 0.5, centerZ, matChoice, true);

      addBox(winWidth, 0.12, thickness + 0.08, centerX, floorY + sillH + 0.06, centerZ, darkWoodMat, false);
      addBox(winWidth, 0.12, thickness + 0.08, centerX, floorY + wallH - lintelH - 0.06, centerZ, darkWoodMat, false);
      addBox(0.08, paneH, thickness + 0.04, centerX, floorY + sillH + paneH * 0.5, centerZ, darkWoodMat, false);
      addBox(winWidth - 0.12, paneH - 0.1, 0.04, centerX, floorY + sillH + paneH * 0.5, centerZ, windowGlassMat, true);

      for (const side of [-1, 1]) {
        const curGeom = trackGeom(new THREE.PlaneGeometry(0.62, paneH + 0.15, 2, 6));
        curGeom.translate(0, -(paneH + 0.15) * 0.5, 0);
        const cur = new THREE.Mesh(curGeom, curtainMat);
        cur.position.set(
          centerX + side * (winWidth * 0.38),
          floorY + wallH - lintelH - 0.06,
          centerZ + (centerZ >= 0 ? -0.34 : 0.34)
        );
        group.add(cur);
        curtainMeshes.push({ mesh: cur, baseRotZ: side * 0.06, phase: centerX * 0.3 + side });
      }
    } else {
      addBox(thickness, wallH, sideLen, centerX, floorY + wallH * 0.5, centerZ - winWidth * 0.5 - sideLen * 0.5, matChoice, true);
      addBox(thickness, wallH, sideLen, centerX, floorY + wallH * 0.5, centerZ + winWidth * 0.5 + sideLen * 0.5, matChoice, true);
      addBox(thickness, sillH, winWidth, centerX, floorY + sillH * 0.5, centerZ, matChoice, true);
      addBox(thickness, lintelH, winWidth, centerX, floorY + wallH - lintelH * 0.5, centerZ, matChoice, true);

      addBox(thickness + 0.08, 0.12, winWidth, centerX, floorY + sillH + 0.06, centerZ, darkWoodMat, false);
      addBox(thickness + 0.08, 0.12, winWidth, centerX, floorY + wallH - lintelH - 0.06, centerZ, darkWoodMat, false);
      addBox(thickness + 0.04, paneH, 0.08, centerX, floorY + sillH + paneH * 0.5, centerZ, darkWoodMat, false);
      addBox(0.04, paneH - 0.1, winWidth - 0.12, centerX, floorY + sillH + paneH * 0.5, centerZ, windowGlassMat, true);

      for (const side of [-1, 1]) {
        const curGeom = trackGeom(new THREE.PlaneGeometry(0.62, paneH + 0.15, 2, 6));
        curGeom.translate(0, -(paneH + 0.15) * 0.5, 0);
        const cur = new THREE.Mesh(curGeom, curtainMat);
        cur.rotation.y = Math.PI * 0.5;
        cur.position.set(
          centerX + (centerX >= 0 ? -0.34 : 0.34),
          floorY + wallH - lintelH - 0.06,
          centerZ + side * (winWidth * 0.38)
        );
        group.add(cur);
        curtainMeshes.push({ mesh: cur, baseRotZ: side * 0.06, phase: centerZ * 0.3 + side });
      }
    }
  };

  // =========================================================================
  // 1. LARGE STORMY EXTERIOR GROUNDS & FOREST (Zero Rectangular Wall!)
  // =========================================================================
  // Front yard (z: 14..66)
  addBox(120, 0.4, 52, 0, -0.2, 40.0, yardGrassMat, false);
  // West forest grounds (x: -60..-20, z: -50..14)
  addBox(40, 0.4, 64, -40, -0.2, -18, yardGrassMat, false);
  // East forest grounds (x: 20..60, z: -50..14)
  addBox(40, 0.4, 64, 40, -0.2, -18, yardGrassMat, false);
  // Back garden strip between mansion back wall & secret archive (x:-20..5, z:-21..-14)
  addBox(25.0, 0.4, 7.0, -7.5, -0.2, -17.5, yardGrassMat, false);
  // Back forest slabs leaving Crypt Stairwell cutout open at x: -11.5..-8.5, z: -29..-21
  addBox(8.5, 0.4, 29.0, -15.75, -0.2, -35.5, yardGrassMat, false);
  addBox(28.5, 0.4, 29.0, 5.75, -0.2, -35.5, yardGrassMat, false);
  addBox(3.0, 0.4, 21.0, -10.0, -0.2, -39.5, yardGrassMat, false);

  // Soft forest boundary collision
  wallColliders.push({ minX: -46, maxX: 46, minY: -8, maxY: 12, minZ: 56.5, maxZ: 59 });
  wallColliders.push({ minX: -46, maxX: 46, minY: -8, maxY: 12, minZ: -47, maxZ: -44.5 });
  wallColliders.push({ minX: -45, maxX: -42.5, minY: -8, maxY: 12, minZ: -47, maxZ: 59 });
  wallColliders.push({ minX: 42.5, maxX: 45, minY: -8, maxY: 12, minZ: -47, maxZ: 59 });

  // Main Winding Road from Huge Iron Gate (z=54) -> Porch (z=16) + Spurs
  addBox(5.0, 0.06, 40.0, 0, 0.03, 35.5, dirtPathMat, false);
  addBox(12.5, 0.06, 3.2, -5.8, 0.03, 25.5, dirtPathMat, false); // Spur to Caretaker Cabin
  addBox(14.5, 0.06, 3.2, 8.2, 0.03, 25.5, dirtPathMat, false); // Spur to Abandoned Zone
  addBox(3.4, 0.06, 48.0, -24.0, 0.03, 2.0, dirtPathMat, false); // West Forest Loop Path
  addBox(16.0, 0.06, 3.2, -17.0, 0.03, -21.0, dirtPathMat, false); // Path from Crypt -> West Forest Trail

  // Grand Mansion Front Porch Canopy & Columns (x: -6..6, z: 14..17.6)
  addBox(12.0, 0.24, 3.6, 0, 0.12, 15.8, darkWoodMat, false);
  addBox(12.6, 0.32, 4.0, 0, 4.15, 15.8, darkWoodMat, false);
  for (const px of [-5.4, -2.5, 2.5, 5.4]) {
    addBox(0.42, 4.0, 0.42, px, 2.0, 17.3, darkWoodMat, true);
  }
  addBox(3.2, 0.95, 0.24, -4.0, 0.72, 17.3, darkWoodMat, true);
  addBox(3.2, 0.95, 0.24, 4.0, 0.72, 17.3, darkWoodMat, true);

  // Huge Wrought-Iron Perimeter Gate (z = 48.0, x: -2.2..2.2)
  addBox(1.15, 4.8, 1.15, -2.8, 2.4, 48.0, stoneMat, true);
  addBox(1.15, 4.8, 1.15, 2.8, 2.4, 48.0, stoneMat, true);
  addBox(16.0, 3.0, 0.36, -11.4, 1.5, 48.0, ironGateMat, true);
  addBox(16.0, 3.0, 0.36, 11.4, 1.5, 48.0, ironGateMat, true);

  // Old Caretaker Cabin (x: -18..-11, z: 22..29, open entrance x=-11, z=24.4..26.6)
  addBox(7.2, 0.16, 7.2, -14.5, 0.08, 25.5, woodFloorMat, false);
  addBox(7.6, 0.34, 7.6, -14.5, 3.55, 25.5, darkWoodMat, false);
  addBox(0.4, 3.4, 7.2, -18.0, 1.7, 25.5, wallMat, true);
  addBox(7.2, 3.4, 0.4, -14.5, 1.7, 22.0, wallMat, true);
  addBox(7.2, 3.4, 0.4, -14.5, 1.7, 29.0, wallMat, true);
  addBox(0.4, 3.4, 2.4, -11.0, 1.7, 23.2, wallMat, true);
  addBox(0.4, 3.4, 2.4, -11.0, 1.7, 27.8, wallMat, true);
  addBox(0.4, 0.9, 2.2, -11.0, 3.0, 25.5, wallMat, false);
  addBox(2.2, 0.84, 1.0, -14.8, 0.42, 23.2, darkWoodMat, true); // Cabin table

  // Locked Cabin Iron Chest (Crowbar opens -> Medallion Sun)
  const cabinChestPos = new THREE.Vector3(-16.2, 0, 27.4);
  const cabinChestGroup = new THREE.Group();
  cabinChestGroup.position.copy(cabinChestPos);
  const chestBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.3, 0.72, 0.85)), darkWoodMat);
  chestBody.position.y = 0.36;
  cabinChestGroup.add(chestBody);
  const chestLid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.34, 0.16, 0.88)), ironGateMat);
  chestLid.position.y = 0.78;
  chestLid.name = 'cabinChestLid';
  cabinChestGroup.add(chestLid);
  group.add(cabinChestGroup);
  wallColliders.push({
    minX: -16.9,
    maxX: -15.5,
    minY: 0,
    maxY: 1.1,
    minZ: 26.9,
    maxZ: 27.9,
  });

  // Abandoned Ruin Shed + Stone Well (East Outer Grounds: x=12..20, z=22..34)
  addBox(5.2, 0.14, 5.2, 15.2, 0.07, 25.0, stoneMat, false);
  addBox(5.5, 0.25, 5.5, 15.2, 3.2, 25.0, darkWoodMat, false);
  addBox(0.35, 3.1, 5.2, 17.7, 1.55, 25.0, wallMat, true);
  addBox(5.2, 3.1, 0.35, 15.2, 1.55, 22.5, wallMat, true);
  addBox(2.2, 3.1, 0.35, 13.7, 1.55, 27.5, wallMat, true);
  addBox(1.8, 0.82, 0.9, 15.6, 0.41, 24.4, darkWoodMat, true);

  // Exterior Courtyard Garden Gazebo (x = 12.5, z = 38.5) & Brass Road Path Lanterns
  const gazeboBase = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(3.2, 3.45, 0.28, 8)), stoneMat);
  gazeboBase.position.set(12.5, 0.14, 38.5);
  gazeboBase.receiveShadow = true;
  group.add(gazeboBase);
  for (const [gxOff, gzOff] of [
    [-2.0, -2.0],
    [2.0, -2.0],
    [-2.0, 2.0],
    [2.0, 2.0],
  ]) {
    addBox(0.24, 3.2, 0.24, 12.5 + gxOff, 1.74, 38.5 + gzOff, darkWoodMat, true);
  }
  const gazeboRoof = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(3.65, 1.45, 8)), darkWoodMat);
  gazeboRoof.position.set(12.5, 4.05, 38.5);
  gazeboRoof.rotation.y = Math.PI / 8;
  group.add(gazeboRoof);
  addBox(1.8, 0.45, 0.65, 12.5, 0.5, 39.4, stoneMat, true);

  for (const lz of [20.5, 30.5, 40.5]) {
    for (const lx of [-3.1, 3.1]) {
      const post = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.06, 0.09, 2.45, 8)), ironGateMat);
      post.position.set(lx, 1.225, lz);
      group.add(post);
      const cap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.26, 0.34, 0.26)), brassMat);
      cap.position.set(lx, 2.55, lz);
      group.add(cap);
    }
  }

  // Abandoned Stone Well (x = 18.0, z = 32.0)
  const wellPos = new THREE.Vector3(18.0, 0, 32.0);
  const wellRim = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(1.15, 1.25, 0.95, 16, 1, true)),
    stoneMat
  );
  wellRim.position.set(18.0, 0.475, 32.0);
  group.add(wellRim);
  const wellBaseCap = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.15, 0.14, 10, 20)),
    stoneMat
  );
  wellBaseCap.rotation.x = Math.PI * 0.5;
  wellBaseCap.position.set(18.0, 0.96, 32.0);
  group.add(wellBaseCap);
  addBox(0.18, 2.4, 0.18, 17.0, 1.2, 32.0, darkWoodMat, false);
  addBox(0.18, 2.4, 0.18, 19.0, 1.2, 32.0, darkWoodMat, false);
  addBox(2.4, 0.22, 1.6, 18.0, 2.45, 32.0, darkWoodMat, false);
  wallColliders.push({
    minX: 16.8,
    maxX: 19.2,
    minY: 0,
    maxY: 1.5,
    minZ: 30.8,
    maxZ: 33.2,
  });

  // Crypt Ruin Mausoleum Housing Underground Exit Stair (x: -12..-8, z: -29..-21)
  addBox(0.45, 3.2, 8.2, -12.0, 1.6, -25.1, stoneMat, true);
  addBox(0.45, 3.2, 8.2, -8.0, 1.6, -25.1, stoneMat, true);
  addBox(4.4, 3.2, 0.45, -10.0, 1.6, -29.2, stoneMat, true);
  addBox(4.4, 0.35, 8.6, -10.0, 3.2, -25.1, stoneMat, false);

  // --- DENSE INSTANCED HAUNTED FOREST ---
  const pineTrunkGeom = trackGeom(new THREE.CylinderGeometry(0.16, 0.36, 5.2, 7));
  pineTrunkGeom.translate(0, 2.6, 0);
  const pineCanopyGeom = trackGeom(new THREE.ConeGeometry(1.85, 5.6, 8));
  pineCanopyGeom.translate(0, 5.5, 0);

  const rndForest = makeSeededRand(99231);
  const treePositions: Array<{ x: number; z: number; s: number; rot: number }> = [];
  for (let i = 0; i < 250; i++) {
    const tx = (rndForest() - 0.5) * 84;
    const tz = -44 + rndForest() * 96;
    if (tx > -22.5 && tx < 22.5 && tz > -24 && tz < 18.5) continue;
    if (Math.abs(tx) < 4.2 && tz > 14 && tz < 56) continue;
    if (tx > -20 && tx < -8 && tz > 20 && tz < 31) continue;
    if (tx > 10 && tx < 22 && tz > 20 && tz < 36) continue;
    if (tx > 8 && tx < 17 && tz > 34 && tz < 43) continue;
    if (tx > -27 && tx < -21 && tz > -24 && tz < 28) continue;
    if (tx > -14 && tx < -6 && tz > -31 && tz < -19) continue;
    treePositions.push({
      x: tx,
      z: tz,
      s: 0.85 + rndForest() * 0.55,
      rot: rndForest() * Math.PI * 2,
    });
  }
  const treeCount = treePositions.length;
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeom, barkMat, treeCount);
  const pineCanopies = new THREE.InstancedMesh(pineCanopyGeom, foliageMat, treeCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const t = treePositions[i];
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, t.rot, (rndForest() - 0.5) * 0.05);
    dummy.scale.set(t.s, t.s * (0.9 + rndForest() * 0.3), t.s);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(i, dummy.matrix);
    pineCanopies.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.34 + (rndForest() - 0.5) * 0.05, 0.34, 0.14 + rndForest() * 0.08);
    pineCanopies.setColorAt(i, tint);
  }
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineCanopies.instanceMatrix.needsUpdate = true;
  if (pineCanopies.instanceColor) pineCanopies.instanceColor.needsUpdate = true;
  pineTrunks.computeBoundingSphere();
  pineCanopies.computeBoundingSphere();
  group.add(pineTrunks);
  group.add(pineCanopies);

  // Instanced Grass Tufts
  const tuftGeom = trackGeom(new THREE.ConeGeometry(0.16, 0.44, 4));
  tuftGeom.translate(0, 0.22, 0);
  const tuftCount = 240;
  const grassInst = new THREE.InstancedMesh(tuftGeom, foliageMat, tuftCount);
  for (let i = 0; i < tuftCount; i++) {
    let gx = (rndForest() - 0.5) * 58;
    const gz = -36 + rndForest() * 88;
    if (Math.abs(gx) < 3.2) gx += gx < 0 ? -3.5 : 3.5;
    if (gx > -21 && gx < 21 && gz > -22 && gz < 16) gx = gx < 0 ? -24.5 : 24.5;
    dummy.position.set(gx, 0, gz);
    dummy.rotation.set((rndForest() - 0.5) * 0.22, rndForest() * Math.PI * 2, 0);
    const s = 0.75 + rndForest() * 0.75;
    dummy.scale.set(s, 0.8 + rndForest() * 0.8, s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.32 + (rndForest() - 0.5) * 0.05, 0.35, 0.16 + rndForest() * 0.1);
    grassInst.setColorAt(i, tint);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  const boulderGeom = trackGeom(new THREE.DodecahedronGeometry(0.65, 1));
  for (const [bx, bz, bs] of [
    [-7.5, 20.5, 1.15],
    [8.2, 20.5, 1.05],
    [-21.8, 17.5, 1.3],
    [22.4, 29.0, 1.4],
    [-25.5, -14.0, 1.25],
    [12.0, -29.0, 1.3],
  ]) {
    const r = new THREE.Mesh(boulderGeom, rockMat);
    r.position.set(bx, 0.35 * bs, bz);
    r.scale.set(bs * 1.25, bs * 0.7, bs);
    r.receiveShadow = true;
    group.add(r);
  }

  // --- POOLED STORM RAIN (Strictly positioned outside mansion roof) ---
  const rainCount = 460;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainSpeeds = new Float32Array(rainCount);
  const rainOffsets = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainOffsets[i * 3] = (rndForest() - 0.5) * 34;
    rainOffsets[i * 3 + 1] = rndForest() * 14;
    rainOffsets[i * 3 + 2] = (rndForest() - 0.5) * 34;
    rainSpeeds[i] = 16 + rndForest() * 8;
  }
  const rainGeom = trackGeom(new THREE.BufferGeometry());
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = trackMat(
    new THREE.LineBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  const rainLines = new THREE.LineSegments(rainGeom, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  // =========================================================================
  // 2. GROUND FLOOR MANSION (y = 0, x:-20..20, z:-14..14 + Secret Archive)
  // =========================================================================
  // Ground Slab partitioned cleanly around Basement Stairwell cutout (x: -16.8..-13.2, z: -10.5..-1.5)
  addBox(33.2, 0.3, 35.0, 3.4, -0.15, -3.5, woodFloorMat, false);
  addBox(3.2, 0.3, 28.0, -18.4, -0.15, 0.0, woodFloorMat, false);
  addBox(3.6, 0.3, 3.5, -15.0, -0.15, -12.25, woodFloorMat, false);
  addBox(3.6, 0.3, 15.5, -15.0, -0.15, 6.25, woodFloorMat, false);

  // Checkered Marble Grand Foyer & Crimson Runner (distinct +Y offsets)
  addBox(10.8, 0.04, 27.6, 0, 0.025, 0, marbleMat, false);
  addBox(4.0, 0.04, 25.0, 0, 0.055, 0, rugMat, false);

  // Front South Wall (z = 14.0): leaves Front Entrance at x = -1.2..1.2
  addWindowWallSegment('x', -10.6, 0, 14.0, 18.8, 3.4, wallMat);
  addWindowWallSegment('x', 10.6, 0, 14.0, 18.8, 3.4, wallMat);
  addBox(2.4, 1.25, 0.46, 0, 3.375, 14.0, wallMat, false);

  // West Exterior Wall (x = -20.0): leaves Storm Garden Exit Door at z = 5.3..7.7
  addWindowWallSegment('z', -20.0, 0, -4.35, 19.3, 3.4, wallMat); // z = -14..5.3
  addWindowWallSegment('z', -20.0, 0, 10.85, 6.3, 2.6, wallMat); // z = 7.7..14
  addBox(0.46, 1.25, 2.4, -20.0, 3.375, 6.5, wallMat, false);

  // East Exterior Wall (x = 20.0, z = -14..14)
  addWindowWallSegment('z', 20.0, 0, -7.0, 14.0, 3.2, libWallMat);
  addWindowWallSegment('z', 20.0, 0, 7.0, 14.0, 3.2, wallMat);

  // Back North Wall (z = -14.0): x = -20..5.5 solid w/ foyer window; Library secret doorway x=11.6..14.4
  addWindowWallSegment('x', -7.25, 0, -14.0, 25.5, 4.0, wallMat);
  addBox(6.1, 4.0, 0.46, 8.55, 2.0, -14.0, libWallMat, true);
  addBox(5.6, 4.0, 0.46, 17.2, 2.0, -14.0, libWallMat, true);
  addBox(2.8, 1.15, 0.46, 13.0, 3.425, -14.0, libWallMat, false);

  // Secret Archive Room Walls (x: 5.5..20.0, z: -21.0..-14.0)
  addBox(0.45, 4.0, 7.0, 5.5, 2.0, -17.5, libWallMat, true);
  addBox(0.45, 4.0, 7.0, 20.0, 2.0, -17.5, libWallMat, true);
  addBox(14.5, 4.0, 0.45, 12.75, 2.0, -21.0, libWallMat, true);
  addBox(15.0, 0.3, 7.4, 12.75, 4.05, -17.5, darkWoodMat, false); // Secret Archive Roof

  // Ground Interior Partition Walls (West Wing x = -5.5, East Wing x = +5.5)
  // West Wing x = -5.5: Kitchen door z = -7.7..-5.3, Living door z = 4.3..6.7
  addBox(0.4, 4.0, 6.3, -5.5, 2.0, -10.85, wallMat, true);
  addBox(0.4, 4.0, 9.6, -5.5, 2.0, -0.5, wallMat, true);
  addBox(0.4, 4.0, 7.3, -5.5, 2.0, 10.35, wallMat, true);
  addBox(0.4, 1.25, 2.4, -5.5, 3.375, -6.5, wallMat, false);
  addBox(0.4, 1.25, 2.4, -5.5, 3.375, 5.5, wallMat, false);
  // West Wing Kitchen/Living Divider at z = 0 leaving open loop archway x: -10.2..-7.0
  addBox(9.8, 4.0, 0.4, -15.1, 2.0, 0.0, wallMat, true);
  addBox(1.5, 4.0, 0.4, -6.25, 2.0, 0.0, wallMat, true);
  addBox(3.2, 1.25, 0.4, -8.6, 3.375, 0.0, wallMat, false);

  // East Wing x = +5.5: Library Door at z = -7.7..-5.3, Wide Open Dining Arch z = 4.0..8.5
  addBox(0.4, 4.0, 6.3, 5.5, 2.0, -10.85, libWallMat, true);
  addBox(0.4, 4.0, 9.3, 5.5, 2.0, -0.65, wallMat, true);
  addBox(0.4, 4.0, 5.5, 5.5, 2.0, 11.25, wallMat, true);
  addBox(0.4, 1.25, 2.4, 5.5, 3.375, -6.5, libWallMat, false);
  addBox(0.4, 1.15, 4.5, 5.5, 3.425, 6.25, wallMat, false);
  // East Wing Library/Dining Divider at z = 0.0
  addBox(14.5, 4.0, 0.4, 12.75, 2.0, 0.0, libWallMat, true);

  // =========================================================================
  // 3. UPPER FLOOR (y = 4.2) WITH BALCONY ATRIUM + CRYSTAL CHANDELIER
  // =========================================================================
  // Partitioned cleanly with Atrium cutout (x:-4.2..4.2, z:-5..6.5) & East Stairwell (x:15.2..19.2, z:1.5..10.5)
  addBox(15.8, 0.3, 28.0, -12.1, 4.05, 0.0, woodFloorMat, false);
  addBox(8.4, 0.3, 9.0, 0.0, 4.05, -9.5, woodFloorMat, false);
  addBox(8.4, 0.3, 7.5, 0.0, 4.05, 10.25, woodFloorMat, false);
  addBox(11.0, 0.3, 28.0, 9.7, 4.05, 0.0, woodFloorMat, false);
  addBox(4.8, 0.3, 15.5, 17.6, 4.05, -6.25, woodFloorMat, false);
  addBox(4.8, 0.3, 3.5, 17.6, 4.05, 12.25, woodFloorMat, false);
  addBox(0.8, 0.3, 9.0, 19.6, 4.05, 6.0, woodFloorMat, false);
  // Mansion Roof Slab (y = 8.4)
  addBox(40.8, 0.45, 28.8, 0, 8.4, 0, darkWoodMat, false);

  // Atrium Balcony Railings around x:-4.2..4.2, z:-5..6.5
  addBox(8.6, 1.05, 0.22, 0, 4.725, -5.0, darkWoodMat, true);
  addBox(8.6, 1.05, 0.22, 0, 4.725, 6.5, darkWoodMat, true);
  addBox(0.22, 1.05, 11.7, -4.2, 4.725, 0.75, darkWoodMat, true);
  addBox(0.22, 1.05, 11.7, 4.2, 4.725, 0.75, darkWoodMat, true);

  // Grand Hanging Crystal Chandelier in Foyer Atrium (0, 6.2, 0.75)
  const chandelier = new THREE.Group();
  chandelier.position.set(0, 8.2, 0.75);
  const chainMesh = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8)), brassMat);
  chainMesh.position.y = -1.1;
  chandelier.add(chainMesh);
  const tier1 = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.95, 0.06, 10, 24)), brassMat);
  tier1.rotation.x = Math.PI * 0.5;
  tier1.position.y = -2.25;
  chandelier.add(tier1);
  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    })
  );
  for (let c = 0; c < 8; c++) {
    const ang = (c / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(trackGeom(new THREE.OctahedronGeometry(0.085, 0)), crystalMat);
    bulb.position.set(Math.cos(ang) * 0.95, -2.1, Math.sin(ang) * 0.95);
    chandelier.add(bulb);
  }
  group.add(chandelier);

  // Grand East Staircase (y = 0 -> 4.2, x: 15.2..19.2, z: 10.5 -> 1.5)
  stairSlopes.push({
    id: 'stair_upper',
    minX: 15.2,
    maxX: 19.2,
    zStart: 10.5,
    yStart: 0.0,
    zEnd: 1.5,
    yEnd: 4.2,
  });
  for (let s = 0; s < 18; s++) {
    const t = (s + 0.5) / 18;
    const sy = THREE.MathUtils.lerp(0, 4.2, t);
    const sz = THREE.MathUtils.lerp(10.5, 1.5, t);
    addBox(3.6, 0.25, 0.54, 17.2, sy - 0.125, sz, darkWoodMat, false);
  }
  addBox(0.24, 1.05, 9.2, 15.1, 4.725, 6.0, darkWoodMat, true);

  // Upper Floor Exterior Walls (y = 4.2..8.2)
  addWindowWallSegment('x', -10.0, 4.2, 14.0, 20.0, 4.0, wallMat);
  addWindowWallSegment('x', 10.0, 4.2, 14.0, 20.0, 4.0, wallMat);
  addWindowWallSegment('x', -10.0, 4.2, -14.0, 20.0, 4.0, wallMat);
  addWindowWallSegment('x', 10.0, 4.2, -14.0, 20.0, 4.0, wallMat);
  addWindowWallSegment('z', -20.0, 4.2, -7.0, 14.0, 3.2, wallMat);
  addWindowWallSegment('z', -20.0, 4.2, 7.0, 14.0, 3.2, wallMat);
  addWindowWallSegment('z', 20.0, 4.2, -7.0, 14.0, 3.2, wallMat);
  addWindowWallSegment('z', 20.0, 4.2, 7.0, 14.0, 3.2, wallMat);

  // Upper West Suites Wall x = -5.5 (Master Door z=-7.7..-5.3, Guest Door z=4.3..6.7)
  addBox(0.4, 4.0, 6.3, -5.5, 6.2, -10.85, wallMat, true);
  addBox(0.4, 4.0, 9.6, -5.5, 6.2, -0.5, wallMat, true);
  addBox(0.4, 4.0, 7.3, -5.5, 6.2, 10.35, wallMat, true);
  addBox(0.4, 1.25, 2.4, -5.5, 7.575, -6.5, wallMat, false);
  addBox(0.4, 1.25, 2.4, -5.5, 7.575, 5.5, wallMat, false);
  // Upper West Loop Archway at z = 0
  addBox(9.2, 4.0, 0.4, -15.4, 6.2, 0.0, wallMat, true);
  addBox(2.2, 4.0, 0.4, -6.6, 6.2, 0.0, wallMat, true);
  addBox(3.1, 1.25, 0.4, -9.25, 7.575, 0.0, wallMat, false);

  // =========================================================================
  // 4. UNDERGROUND CATACOMBS (y = -4.2) & HUGE SECRET CHAMBER (y = -5.6)
  // =========================================================================
  // Basement Catacombs Floor (y = -4.2, x: -17..14, z: -26..10)
  addBox(31.2, 0.34, 36.2, -1.5, -4.37, -8.0, stoneMat, false);
  // Basement Catacombs Walls (y = -4.2..0)
  addBox(0.5, 4.2, 36.2, -17.2, -2.1, -8.0, stoneMat, true);
  addBox(0.5, 4.2, 36.2, 14.2, -2.1, -8.0, stoneMat, true);
  addBox(31.4, 4.2, 0.5, -1.5, -2.1, 10.1, stoneMat, true);
  // North Catacomb Wall at z = -26 leaving central Secret Chamber descent tunnel x: -2.6..+2.6
  addBox(14.6, 4.2, 0.5, -9.9, -2.1, -26.0, stoneMat, true);
  addBox(11.6, 4.2, 0.5, 8.4, -2.1, -26.0, stoneMat, true);
  // Catacomb Maze Pillars
  addBox(0.7, 4.2, 10.0, -3.5, -2.1, -6.0, stoneMat, true);
  addBox(8.5, 4.2, 0.7, 4.5, -2.1, -1.5, stoneMat, true);
  addBox(0.7, 4.2, 8.0, 4.8, -2.1, -14.5, stoneMat, true);

  // Basement Stairwell (y = 0 -> -4.2, x: -16.8..-13.2, z: -1.5 -> -10.5)
  stairSlopes.push({
    id: 'stair_basement',
    minX: -16.8,
    maxX: -13.2,
    zStart: -1.5,
    yStart: 0.0,
    zEnd: -10.5,
    yEnd: -4.2,
  });
  for (let s = 0; s < 16; s++) {
    const t = (s + 0.5) / 16;
    const sy = THREE.MathUtils.lerp(0, -4.2, t);
    const sz = THREE.MathUtils.lerp(-1.5, -10.5, t);
    addBox(3.4, 0.28, 0.58, -15.0, sy - 0.14, sz, stoneMat, false);
  }
  addBox(0.25, 1.0, 9.2, -13.0, 0.5, -6.0, darkWoodMat, true);

  // Catacomb -> Huge Secret Chamber Slope (y = -4.2 -> -5.6, x: -2.6..2.6, z: -26 -> -29)
  stairSlopes.push({
    id: 'stair_chamber_in',
    minX: -2.6,
    maxX: 2.6,
    zStart: -26.0,
    yStart: -4.2,
    zEnd: -29.0,
    yEnd: -5.6,
  });
  for (let s = 0; s < 8; s++) {
    const t = (s + 0.5) / 8;
    const sy = THREE.MathUtils.lerp(-4.2, -5.6, t);
    const sz = THREE.MathUtils.lerp(-26.0, -29.0, t);
    addBox(5.0, 0.28, 0.45, 0, sy - 0.14, sz, stoneMat, false);
  }
  addBox(0.45, 5.6, 3.2, -2.8, -2.8, -27.5, stoneMat, true);
  addBox(0.45, 5.6, 3.2, 2.8, -2.8, -27.5, stoneMat, true);
  addBox(6.0, 0.4, 3.4, 0, -0.6, -27.5, stoneMat, false);

  // HUGE UNDERGROUND SECRET CHAMBER (y = -5.6, ceiling y = -0.6, x: -13..+13, z: -42..-29)
  addBox(26.4, 0.4, 13.4, 0, -5.8, -35.5, stoneMat, false); // Chamber Stone Floor
  addBox(26.4, 0.4, 13.4, 0, -0.6, -35.5, stoneMat, false); // Subterranean Ceiling below yard grass
  addBox(26.4, 5.4, 0.55, 0, -3.1, -42.1, stoneMat, true); // South-most chamber wall
  addBox(0.55, 5.4, 13.4, -13.1, -3.1, -35.5, stoneMat, true);
  addBox(0.55, 5.4, 13.4, 13.1, -3.1, -35.5, stoneMat, true);
  // North Chamber wall leaving central entrance (x:-2.6..2.6) & Secret Crypt Exit Stair (x:-11.5..-8.5)
  addBox(6.1, 5.4, 0.55, -5.65, -3.1, -29.0, stoneMat, true);
  addBox(1.8, 5.4, 0.55, -12.3, -3.1, -29.0, stoneMat, true);
  addBox(10.5, 5.4, 0.55, 7.85, -3.1, -29.0, stoneMat, true);

  // Carved Underground Chamber Pillars & Wall Inscription Plaque
  for (const [cx, cz] of [
    [-7.0, -33.5],
    [7.0, -33.5],
    [-7.0, -38.5],
    [7.0, -38.5],
  ]) {
    addBox(1.0, 5.2, 1.0, cx, -3.1, cz, stoneMat, true);
  }
  const plaqueMesh = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(5.2, 2.5)),
    trackMat(new THREE.MeshStandardMaterial({ map: inscriptionTex, roughness: 0.72 }))
  );
  plaqueMesh.position.set(0, -2.5, -41.78);
  group.add(plaqueMesh);

  // Secret Underground Escape Staircase (y = -5.6 -> 0.0, x: -11.5..-8.5, z: -29.0 -> -21.0)
  stairSlopes.push({
    id: 'stair_crypt_exit',
    minX: -11.5,
    maxX: -8.5,
    zStart: -29.0,
    yStart: -5.6,
    zEnd: -21.0,
    yEnd: 0.0,
  });
  for (let s = 0; s < 20; s++) {
    const t = (s + 0.5) / 20;
    const sy = THREE.MathUtils.lerp(-5.6, 0.0, t);
    const sz = THREE.MathUtils.lerp(-29.0, -21.0, t);
    addBox(3.0, 0.28, 0.44, -10.0, sy - 0.14, sz, stoneMat, false);
  }
  addBox(0.35, 5.8, 8.2, -11.7, -2.8, -25.0, stoneMat, true);
  addBox(0.35, 5.8, 8.2, -8.3, -2.8, -25.0, stoneMat, true);

  // =========================================================================
  // 5. PUZZLE FIXTURES, PORTRAITS, CLOCK, MOVING BOOKSHELF, SAFE & ALTAR
  // =========================================================================
  // 4 Oil Portraits displaying the 4-digit Secret Safe Cipher ("4 - 7 - 2 - 9")
  const addCipherPortrait = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    variant: 'butcher' | 'eye' | 'valley' | 'sigil',
    badge: string
  ) => {
    const tex = trackTex(makePortraitCanvasTexture(variant, badge));
    const frame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.55, 1.85, 0.09)), brassMat);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    const canvas = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(1.32, 1.62)),
      trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }))
    );
    canvas.position.z = 0.055;
    frame.add(canvas);
    group.add(frame);
  };
  addCipherPortrait(-5.18, 2.25, 0.0, Math.PI / 2, 'butcher', 'I: 4');
  addCipherPortrait(19.65, 2.25, 4.0, -Math.PI / 2, 'eye', 'II: 7');
  addCipherPortrait(0, 6.25, -13.62, 0, 'valley', 'III: 2');
  addCipherPortrait(-19.65, 6.25, -4.0, Math.PI / 2, 'sigil', 'IV: 9');

  // Grandfather Clock at Foyer North (0, 0, -12.6)
  const clockPos = new THREE.Vector3(0, 0, -12.6);
  addBox(1.15, 2.8, 0.68, 0, 1.4, -12.6, darkWoodMat, true);
  const clockDial = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 18)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
      })
    )
  );
  clockDial.rotation.x = Math.PI * 0.5;
  clockDial.position.set(0, 2.15, -12.24);
  group.add(clockDial);

  // Towering Library Bookshelves & Interactive Book Lever Rack
  addBox(0.8, 3.6, 4.8, 19.3, 1.8, -5.0, bookshelfMat, true);
  addBox(0.8, 3.6, 4.8, 19.3, 1.8, -10.5, bookshelfMat, true);
  addBox(4.4, 3.6, 0.8, 8.6, 1.8, -13.4, bookshelfMat, true);
  addBox(2.8, 0.9, 1.3, 12.6, 0.45, -6.5, darkWoodMat, true); // Library Reading Desk

  // Interactive Book Sequence Rack (right next to secret doorway at x=16.2, z=-13.2)
  const bookLeverPos = new THREE.Vector3(16.2, 0, -13.2);
  addBox(2.2, 3.2, 0.72, 16.2, 1.6, -13.45, bookshelfMat, true);
  const tomeColors = ['#991b1b', '#ca8a04', '#1e3a8a'];
  for (let b = 0; b < 3; b++) {
    const tome = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.16, 0.45, 0.28)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: tomeColors[b],
          emissive: tomeColors[b],
          emissiveIntensity: 0.3,
        })
      )
    );
    tome.position.set(15.7 + b * 0.45, 1.5, -13.08);
    group.add(tome);
  }

  // Sliding Secret Bookshelf Door (x = 13.0, z = -14.0)
  const secretShelfPivot = new THREE.Group();
  secretShelfPivot.position.set(13.0, 0, -14.0);
  const shelfWallMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(2.8, 3.4, 0.52)),
    bookshelfMat
  );
  shelfWallMesh.position.y = 1.7;
  secretShelfPivot.add(shelfWallMesh);
  group.add(secretShelfPivot);
  const secretShelfCollider: WallColliderBox = {
    minX: 11.6,
    maxX: 14.4,
    minY: 0,
    maxY: 3.4,
    minZ: -14.28,
    maxZ: -13.72,
    doorId: 'secret_bookshelf_door',
  };
  wallColliders.push(secretShelfCollider);
  doors.push({
    id: 'secret_bookshelf_door',
    labelAr: 'خزانة الكتب السرية',
    hingePos: new THREE.Vector3(11.6, 0, -14.0),
    pivot: secretShelfPivot,
    collider: secretShelfCollider,
    isOpen: false,
    targetAngle: 0,
    currentAngle: 0,
    lockedKey: 'ritual_done',
    width: 2.8,
    height: 3.4,
    axis: 'x',
  });

  // 4-Digit Combination Safe inside Secret Archive (x = 12.5, z = -19.8)
  const safePos = new THREE.Vector3(12.5, 0, -19.8);
  const safeGroup = new THREE.Group();
  safeGroup.position.copy(safePos);
  const safeBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.15, 1.35, 0.9)), metalMat);
  safeBody.position.y = 0.675;
  safeGroup.add(safeBody);
  const safeDoorMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.0, 1.18, 0.1)),
    ironGateMat
  );
  safeDoorMesh.position.set(0, 0.675, 0.48);
  safeDoorMesh.name = 'safeDoorLeaf';
  safeGroup.add(safeDoorMesh);
  const safeWheel = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.14, 0.025, 8, 16)), brassMat);
  safeWheel.position.set(0.18, 0.72, 0.55);
  safeGroup.add(safeWheel);
  group.add(safeGroup);
  wallColliders.push({
    minX: 11.9,
    maxX: 13.1,
    minY: 0,
    maxY: 1.4,
    minZ: -20.3,
    maxZ: -19.3,
  });

  // 3-Medallion Stone Pedestal Altar in Huge Secret Underground Chamber (0, -5.6, -37.5)
  const altarPos = new THREE.Vector3(0, -5.6, -37.5);
  const altarBase = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.45, 1.8, 1.15, 8)), stoneMat);
  altarBase.position.set(0, -5.025, -37.5);
  group.add(altarBase);
  const altarRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.1, 0.055, 8, 24)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#b45309',
        emissiveIntensity: 0.7,
      })
    )
  );
  altarRing.rotation.x = Math.PI * 0.5;
  altarRing.position.set(0, -4.44, -37.5);
  group.add(altarRing);
  wallColliders.push({
    minX: -1.5,
    maxX: 1.5,
    minY: -5.6,
    maxY: -3.5,
    minZ: -39.0,
    maxZ: -36.0,
  });

  // Upper Ritual Sanctum (y = 4.2, x = 14.5, z = -10.5) — Binding Ritual Ending
  const upperRitualPos = new THREE.Vector3(14.5, 4.2, -10.5);
  const ritualBase = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.55, 1.85, 0.24, 12)), stoneMat);
  ritualBase.position.set(14.5, 4.32, -10.5);
  group.add(ritualBase);
  const ritualPillar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.42, 0.52, 1.15, 8)), stoneMat);
  ritualPillar.position.set(14.5, 4.95, -10.5);
  group.add(ritualPillar);
  const ritualSealMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#991b1b',
      emissiveIntensity: 0.75,
      roughness: 0.3,
    })
  );
  const ritualSealRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.32, 0.06, 10, 28)),
    ritualSealMat
  );
  ritualSealRing.rotation.x = Math.PI * 0.5;
  ritualSealRing.position.set(14.5, 4.48, -10.5);
  group.add(ritualSealRing);
  for (const [cxOff, czOff] of [
    [-1.1, -1.1],
    [1.1, -1.1],
    [-1.1, 1.1],
    [1.1, 1.1],
  ]) {
    const candle = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.06, 0.07, 0.34, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#f59e0b', emissiveIntensity: 0.9 }))
    );
    candle.position.set(14.5 + cxOff, 4.46, -10.5 + czOff);
    group.add(candle);
  }
  wallColliders.push({
    minX: 13.85,
    maxX: 15.15,
    minY: 4.2,
    maxY: 5.8,
    minZ: -11.15,
    maxZ: -9.85,
  });

  // Secret Basement Escape Floodgate Hatch (y = -5.6, x = 9.8, z = -39.5) — Secret Basement Ending
  const secretHatchPos = new THREE.Vector3(9.8, -5.6, -39.5);
  const hatchRim = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.38, 1.52, 0.36, 16)), ironGateMat);
  hatchRim.position.set(9.8, -5.42, -39.5);
  group.add(hatchRim);
  const hatchLid = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.18, 0.14, 16)), metalMat);
  hatchLid.position.set(9.8, -5.2, -39.5);
  group.add(hatchLid);
  const hatchWheel = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.38, 0.045, 8, 18)), brassMat);
  hatchWheel.rotation.x = Math.PI * 0.5;
  hatchWheel.position.set(9.8, -5.08, -39.5);
  group.add(hatchWheel);
  const hatchLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#065f46',
      emissiveIntensity: 0.65,
    })
  );
  const hatchLightRing = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.42, 0.05, 8, 24)), hatchLightMat);
  hatchLightRing.rotation.x = Math.PI * 0.5;
  hatchLightRing.position.set(9.8, -5.22, -39.5);
  group.add(hatchLightRing);

  // Dining Banquet Table + Kitchen Counter
  addBox(2.4, 0.88, 6.2, 10.2, 0.44, 6.5, darkWoodMat, true);
  addBox(4.8, 0.96, 1.25, -10.5, 0.48, -12.8, darkWoodMat, true);

  // =========================================================================
  // 6. INTERACTIVE HINGED DOORS + HIDING SPOTS
  // =========================================================================
  const addDoor = (
    id: string,
    labelAr: string,
    hingeX: number,
    floorY: number,
    hingeZ: number,
    axis: 'x' | 'z',
    width = 2.4,
    lockedKey: DoorRuntime['lockedKey'] = 'none',
    isIronGate = false
  ) => {
    if (!isIronGate) {
      if (axis === 'x') {
        addBox(0.18, 2.85, 0.56, hingeX - 0.05, floorY + 1.42, hingeZ, darkWoodMat, false);
        addBox(0.18, 2.85, 0.56, hingeX + width + 0.05, floorY + 1.42, hingeZ, darkWoodMat, false);
      } else {
        addBox(0.56, 2.85, 0.18, hingeX, floorY + 1.42, hingeZ - 0.05, darkWoodMat, false);
        addBox(0.56, 2.85, 0.18, hingeX, floorY + 1.42, hingeZ + width + 0.05, darkWoodMat, false);
      }
    }

    const pivot = new THREE.Group();
    pivot.position.set(hingeX, floorY, hingeZ);
    const leafW = axis === 'x' ? width : 0.16;
    const leafD = axis === 'z' ? width : 0.16;
    const leaf = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(leafW, isIronGate ? 3.2 : 2.75, leafD)),
      isIronGate ? ironGateMat : doorWoodMat
    );
    leaf.position.set(
      axis === 'x' ? width / 2 : 0,
      isIronGate ? 1.6 : 1.375,
      axis === 'z' ? width / 2 : 0
    );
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
            maxY: floorY + 3.2,
            minZ: hingeZ - 0.2,
            maxZ: hingeZ + 0.2,
            doorId: id,
          }
        : {
            minX: hingeX - 0.2,
            maxX: hingeX + 0.2,
            minY: floorY,
            maxY: floorY + 3.2,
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
      height: isIronGate ? 3.2 : 2.75,
      axis,
    });
  };

  addDoor('door_cabin', 'باب كوخ الحارس', -11.0, 0, 24.4, 'z', 2.2, 'none');
  addDoor('door_front_mansion', 'بوابة القصر الرئيسية', -1.2, 0, 14.0, 'x', 2.4, 'foyer_key');
  addDoor('door_kitchen', 'باب المطبخ', -5.5, 0, -7.7, 'z', 2.4, 'none');
  addDoor('door_living', 'باب الصالة', -5.5, 0, 4.3, 'z', 2.4, 'none');
  addDoor('door_library', 'باب المكتبة الأثرية', 5.5, 0, -7.7, 'z', 2.4, 'library_key');
  addDoor('door_garden_exit', 'بوابة الغابة الخلفية', -20.0, 0, 5.3, 'z', 2.4, 'garden_key');
  addDoor('door_basement_hatch', 'باب الأقبية السفلية', -16.2, 0, -1.5, 'x', 2.4, 'crowbar');
  addDoor('door_master_bed', 'باب الجناح الملكي', -5.5, 4.2, -7.7, 'z', 2.4, 'none');
  addDoor('door_guest_bed', 'باب جناح الضيوف', -5.5, 4.2, 4.3, 'z', 2.4, 'none');
  addDoor('door_crypt_exit', 'باب المخرج السري للغابة', -11.2, 0, -21.0, 'x', 2.4, 'ritual_done', true);
  addDoor('final_iron_gate', 'البوابة الحديدية الكبرى للهروب', -2.2, 0, 48.0, 'x', 4.4, 'final_escape', true);

  // Hiding Spots (Closets, Under Beds & Tables)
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

  // Living Room Hiding Table (-12.5, 0, 7.8)
  addBox(2.9, 0.16, 1.75, -12.5, 0.96, 7.8, darkWoodMat, false);
  addBox(0.18, 0.88, 1.5, -13.8, 0.44, 7.8, darkWoodMat, true);
  addBox(0.18, 0.88, 1.5, -11.2, 0.44, 7.8, darkWoodMat, true);
  hidingSpots.push({
    id: 'hide_living_table',
    labelAr: 'الاختباء تحت طاولة الصالة',
    kind: 'table',
    standPos: new THREE.Vector3(-12.5, 0, 5.6),
    hidePos: new THREE.Vector3(-12.5, 0, 7.8),
    peekYaw: Math.PI,
    floorY: 0,
  });

  addCloset('hide_foyer_closet', 'الاختباء في خزانة البهو', -4.0, 0, -12.4, 0);
  addCloset('hide_library_closet', 'الاختباء في خزانة المكتبة', 7.2, 0, -2.0, 0);
  addCloset('hide_guest_closet', 'الاختباء في خزانة الضيوف', -17.8, 4.2, 10.6, Math.PI * 0.5);
  addCloset('hide_catacomb_alcove', 'الاختباء في خزانة القبو', 12.2, -4.2, -8.5, -Math.PI * 0.5);

  addFurnitureBed(-13.8, 4.2, -9.2);
  hidingSpots.push({
    id: 'hide_master_bed',
    labelAr: 'الاختباء تحت السرير الملكي',
    kind: 'under_bed',
    standPos: new THREE.Vector3(-13.8, 4.2, -6.6),
    hidePos: new THREE.Vector3(-13.8, 4.2, -9.0),
    peekYaw: 0,
    floorY: 4.2,
  });

  // =========================================================================
  // 7. TRUE MULTI-PART 3D COLLECTIBLES (ZERO Cube Placeholders!)
  // =========================================================================
  const addPickup = (id: string, x: number, y: number, z: number) => {
    const meta = JAFARITO_ITEM_CATALOG[id];
    const kind: JafaritoCollectibleKind = meta ? meta.kind : 'battery';
    const labelAr = meta ? meta.nameAr : 'بطارية كشاف عتيقة';
    const mesh = buildCollectibleMesh3D(kind, trackGeom, trackMat, trackTex);
    mesh.position.set(x, y, z);
    group.add(mesh);
    pickups.push({
      id,
      kind,
      labelAr,
      pos: new THREE.Vector3(x, y, z),
      mesh,
      collected: false,
    });
  };

  // Chapter 1 (Cabin exterior approach)
  addPickup('storm_lantern', -14.8, 0.94, 23.2);
  addPickup('foyer_gate_key', -14.3, 0.94, 23.2);
  // Chapter 2 (Mansion ground hall & clock reward)
  addPickup('letter_foyer', 10.2, 0.98, 6.5);
  addPickup('library_key', 0.0, 1.15, -12.1); // Released after solving Grandfather Clock!
  // Chapter 3 (Library + Secret Archive Safe rewards)
  addPickup('letter_library', 12.6, 0.98, -6.5);
  addPickup('safe_cipher_tablet', 12.5, 0.68, -19.0); // Inside Safe
  addPickup('garden_gate_key', 13.0, 0.68, -19.0); // Inside Safe
  // Chapter 4 (Stormy Forest, Abandoned Ruin, Cabin Chest & Well)
  addPickup('crowbar', 15.6, 0.92, 24.4);
  addPickup('medallion_sun', -16.2, 0.56, 27.4); // Inside Cabin Chest (requires Crowbar)
  addPickup('medallion_moon', 18.0, 1.12, 32.0); // On Abandoned Well Rim
  // Chapter 5 (Underground Catacombs & Huge Secret Chamber)
  addPickup('medallion_eye', 9.2, -3.55, -18.5);
  addPickup('catacomb_origin_letter', 0.4, -4.35, -37.2); // Released after 3-Medallion Altar!
  addPickup('master_storm_key', -0.4, -4.35, -37.2); // Released after 3-Medallion Altar!
  // Flashlight batteries scattered cleanly across wings & storm grounds
  addPickup('battery_1', -10.5, 1.06, -12.8);
  addPickup('battery_2', 17.5, 4.65, -8.5);
  addPickup('battery_3', -7.2, -3.7, 3.5);
  addPickup('battery_4', -24.0, 0.45, 2.0);

  // =========================================================================
  // 8. LIGHTING FIXTURES (Mansion, Storm Exterior, Catacombs & Secret Chamber)
  // =========================================================================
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
    isChamber = false
  ) => {
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: color,
        emissiveIntensity: 1.5,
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

    const light = new THREE.PointLight(color, baseIntensity, dist, 1.45);
    light.position.set(x, ceilingY - 0.55, z);
    group.add(light);
    houseInteriorLights.push(light);
    lampEntries.push({ light, bulbMat, baseIntensity, tintHex: color, isChamber });
  };

  // Exterior Approach + Cabin + Abandoned Zone + Gazebo + Gate Lanterns
  addHouseLamp(0, 3.8, 15.8, '#ffd08a', 4.6, 22);
  addHouseLamp(-14.5, 3.35, 25.5, '#f59e0b', 4.2, 16);
  addHouseLamp(15.2, 3.0, 25.0, '#cbd5e1', 3.4, 15);
  addHouseLamp(12.5, 3.2, 38.5, '#fbbf24', 3.6, 16);
  addHouseLamp(0, 4.4, 46.5, '#fca5a5', 4.4, 24);
  // Ground Floor Mansion
  addHouseLamp(0, 7.9, 0.75, '#ffdfa8', 6.4, 26); // Grand Foyer Chandelier Light
  addHouseLamp(0, 3.9, -9.5, '#ffdfa8', 4.2, 18);
  addHouseLamp(-12.5, 3.9, -6.5, '#dbeafe', 4.0, 18);
  addHouseLamp(-12.5, 3.9, 6.5, '#fde68a', 4.0, 18);
  addHouseLamp(12.5, 3.9, -6.5, '#fed7aa', 4.2, 18);
  addHouseLamp(12.5, 3.9, 6.5, '#fde68a', 4.0, 18);
  addHouseLamp(12.5, 3.9, -17.5, '#fca5a5', 3.4, 15); // Secret Archive Room
  // Upper Floor + Upper Ritual Room
  addHouseLamp(0, 8.1, -9.5, '#ffdfa8', 4.2, 18);
  addHouseLamp(-12.5, 8.1, -6.5, '#fecaca', 3.8, 17);
  addHouseLamp(-12.5, 8.1, 6.5, '#fde68a', 3.8, 17);
  addHouseLamp(13.5, 8.1, -6.5, '#fde68a', 3.8, 17);
  addHouseLamp(14.5, 8.0, -10.5, '#ef4444', 4.4, 18, true);
  // Catacombs & Huge Secret Chamber + Escape Hatch
  addHouseLamp(-9.0, -0.35, -3.5, '#cbd5e1', 3.4, 16);
  addHouseLamp(6.5, -0.35, -8.5, '#cbd5e1', 3.4, 16);
  addHouseLamp(8.5, -0.35, -18.5, '#fca5a5', 3.4, 16);
  addHouseLamp(0, -1.0, -35.5, '#ef4444', 5.2, 24, true); // Huge Secret Chamber Brazier Light
  addHouseLamp(9.8, -1.2, -39.5, '#34d399', 3.4, 15, true); // Secret Basement Hatch Light

  const setLightingDifficulty = (difficulty: JafaritoDifficulty, altarSolved: boolean) => {
    activeDifficulty = difficulty;
    const isImpossible = difficulty === 'impossible';
    const mult =
      difficulty === 'easy'
        ? 1.32
        : difficulty === 'medium'
        ? 0.96
        : difficulty === 'hard'
        ? 0.66
        : 0.0;

    for (const entry of lampEntries) {
      if (isImpossible && !(entry.isChamber && altarSolved)) {
        entry.light.intensity = 0;
        entry.light.visible = false;
        entry.bulbMat.color.set('#18181b');
        entry.bulbMat.emissive.set('#000000');
        entry.bulbMat.emissiveIntensity = 0;
      } else {
        const boost = entry.isChamber && altarSolved ? 1.8 : 1.0;
        entry.light.visible = true;
        entry.light.intensity = entry.baseIntensity * Math.max(0.5, mult) * boost;
        entry.bulbMat.color.set('#fef3c7');
        entry.bulbMat.emissive.set(entry.isChamber && altarSolved ? '#f59e0b' : entry.tintHex);
        entry.bulbMat.emissiveIntensity =
          difficulty === 'easy' ? 1.9 : difficulty === 'medium' ? 1.45 : 1.0;
      }
    }
  };

  // =========================================================================
  // 9. FULL LOOPING WAYPOINT GRAPH (Yard + Cabin + 2 Floors + Catacombs + Chamber)
  // =========================================================================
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

  // Exterior Yard & Forest
  addWp('yard_gate', 0, 0, 44.0, 'yard', [{ to: 'yard_road' }]);
  addWp('yard_road', 0, 0, 26.0, 'yard', [
    { to: 'yard_gate' },
    { to: 'yard_porch' },
    { to: 'cabin_front' },
    { to: 'ruin_front' },
  ]);
  addWp('yard_porch', 0, 0, 16.0, 'yard', [
    { to: 'yard_road' },
    { to: 'foyer_south', doorId: 'door_front_mansion' },
  ]);
  addWp('cabin_front', -9.0, 0, 25.5, 'yard', [
    { to: 'yard_road' },
    { to: 'cabin_in', doorId: 'door_cabin' },
    { to: 'west_trail_s' },
  ]);
  addWp('cabin_in', -14.5, 0, 25.5, 'yard', [{ to: 'cabin_front', doorId: 'door_cabin' }]);
  addWp('ruin_front', 11.0, 0, 25.5, 'yard', [
    { to: 'yard_road' },
    { to: 'ruin_in' },
    { to: 'well_zone' },
  ]);
  addWp('ruin_in', 15.2, 0, 25.0, 'yard', [{ to: 'ruin_front' }]);
  addWp('well_zone', 15.0, 0, 32.0, 'yard', [{ to: 'ruin_front' }]);
  addWp('west_trail_s', -24.0, 0, 18.0, 'yard', [
    { to: 'cabin_front' },
    { to: 'west_trail_mid' },
  ]);
  addWp('west_trail_mid', -24.0, 0, 6.5, 'yard', [
    { to: 'west_trail_s' },
    { to: 'west_trail_n' },
    { to: 'living_in', doorId: 'door_garden_exit' },
  ]);
  addWp('west_trail_n', -24.0, 0, -21.0, 'yard', [
    { to: 'west_trail_mid' },
    { to: 'crypt_top', doorId: 'door_crypt_exit' },
  ]);

  // Ground Floor
  addWp('foyer_south', 0, 0, 11.0, 'ground', [
    { to: 'yard_porch', doorId: 'door_front_mansion' },
    { to: 'foyer_mid' },
    { to: 'dining_in' },
  ]);
  addWp('foyer_mid', 0, 0, 0.5, 'ground', [
    { to: 'foyer_south' },
    { to: 'foyer_north' },
    { to: 'living_in', doorId: 'door_living' },
    { to: 'dining_in' },
  ]);
  addWp('foyer_north', 0, 0, -8.5, 'ground', [
    { to: 'foyer_mid' },
    { to: 'kitchen_in', doorId: 'door_kitchen' },
    { to: 'library_in', doorId: 'door_library' },
  ]);
  addWp('living_in', -9.5, 0, 6.5, 'ground', [
    { to: 'foyer_mid', doorId: 'door_living' },
    { to: 'west_loop_arch' },
    { to: 'west_trail_mid', doorId: 'door_garden_exit' },
  ]);
  addWp('west_loop_arch', -8.6, 0, 0.0, 'ground', [
    { to: 'living_in' },
    { to: 'kitchen_in' },
  ]);
  addWp('kitchen_in', -9.5, 0, -6.5, 'ground', [
    { to: 'foyer_north', doorId: 'door_kitchen' },
    { to: 'west_loop_arch' },
    { to: 'base_stair_top', doorId: 'door_basement_hatch' },
  ]);
  addWp('library_in', 11.0, 0, -6.5, 'ground', [
    { to: 'foyer_north', doorId: 'door_library' },
    { to: 'secret_archive', doorId: 'secret_bookshelf_door' },
  ]);
  addWp('secret_archive', 13.0, 0, -17.5, 'ground', [
    { to: 'library_in', doorId: 'secret_bookshelf_door' },
  ]);
  addWp('dining_in', 10.5, 0, 6.5, 'ground', [
    { to: 'foyer_south' },
    { to: 'foyer_mid' },
    { to: 'stair_g_bot' },
  ]);

  // Upper Floor
  addWp('stair_g_bot', 17.2, 0, 11.5, 'ground', [
    { to: 'dining_in' },
    { to: 'stair_g_mid' },
  ]);
  addWp('stair_g_mid', 17.2, 2.1, 6.0, 'upper', [
    { to: 'stair_g_bot' },
    { to: 'upper_landing' },
  ]);
  addWp('upper_landing', 17.2, 4.2, -1.0, 'upper', [
    { to: 'stair_g_mid' },
    { to: 'upper_hall_n' },
    { to: 'upper_hall_s' },
    { to: 'upper_ritual' },
  ]);
  addWp('upper_ritual', 14.5, 4.2, -9.0, 'upper', [
    { to: 'upper_landing' },
    { to: 'upper_hall_n' },
  ]);
  addWp('upper_hall_n', 0, 4.2, -8.5, 'upper', [
    { to: 'upper_landing' },
    { to: 'upper_ritual' },
    { to: 'upper_hall_s' },
    { to: 'master_bed_in', doorId: 'door_master_bed' },
  ]);
  addWp('upper_hall_s', 0, 4.2, 9.5, 'upper', [
    { to: 'upper_landing' },
    { to: 'upper_hall_n' },
    { to: 'guest_bed_in', doorId: 'door_guest_bed' },
  ]);
  addWp('master_bed_in', -9.5, 4.2, -6.5, 'upper', [
    { to: 'upper_hall_n', doorId: 'door_master_bed' },
    { to: 'upper_west_loop' },
  ]);
  addWp('upper_west_loop', -9.5, 4.2, 0.0, 'upper', [
    { to: 'master_bed_in' },
    { to: 'guest_bed_in' },
  ]);
  addWp('guest_bed_in', -9.5, 4.2, 6.5, 'upper', [
    { to: 'upper_hall_s', doorId: 'door_guest_bed' },
    { to: 'upper_west_loop' },
  ]);

  // Catacombs & Huge Secret Chamber
  addWp('base_stair_top', -15.0, 0, -0.8, 'ground', [
    { to: 'kitchen_in', doorId: 'door_basement_hatch' },
    { to: 'base_stair_mid' },
  ]);
  addWp('base_stair_mid', -15.0, -2.1, -6.0, 'basement', [
    { to: 'base_stair_top' },
    { to: 'base_west' },
  ]);
  addWp('base_west', -9.5, -4.2, -12.0, 'basement', [
    { to: 'base_stair_mid' },
    { to: 'base_south' },
    { to: 'base_catacomb_hub' },
  ]);
  addWp('base_south', -9.5, -4.2, 5.5, 'basement', [
    { to: 'base_west' },
    { to: 'base_slaughter' },
  ]);
  addWp('base_slaughter', 6.5, -4.2, 5.5, 'basement', [{ to: 'base_south' }]);
  addWp('base_catacomb_hub', 0, -4.2, -22.5, 'basement', [
    { to: 'base_west' },
    { to: 'base_east_alcove' },
    { to: 'chamber_center' },
  ]);
  addWp('base_east_alcove', 9.2, -4.2, -18.5, 'basement', [{ to: 'base_catacomb_hub' }]);
  addWp('chamber_center', 0, -5.6, -34.5, 'chamber', [
    { to: 'base_catacomb_hub' },
    { to: 'crypt_exit_bot' },
  ]);
  addWp('crypt_exit_bot', -10.0, -5.6, -30.5, 'chamber', [
    { to: 'chamber_center' },
    { to: 'crypt_top', doorId: 'door_crypt_exit' },
  ]);
  addWp('crypt_top', -10.0, 0, -19.5, 'yard', [
    { to: 'crypt_exit_bot', doorId: 'door_crypt_exit' },
    { to: 'west_trail_n' },
  ]);

  const getFloorHeightAt = (x: number, z: number, currentY: number): number => {
    // 1. Basement Stairwell (x:-16.8..-13.2, z:-1.5 -> -10.5, y: 0 -> -4.2)
    const sb = stairSlopes[1];
    if (x >= sb.minX && x <= sb.maxX && z <= sb.zStart + 0.5 && z >= sb.zEnd - 0.5 && currentY < 1.8) {
      const t = THREE.MathUtils.clamp((sb.zStart - z) / (sb.zStart - sb.zEnd), 0, 1);
      return THREE.MathUtils.lerp(sb.yStart, sb.yEnd, t);
    }
    // 2. Upper Floor Grand Staircase (x:15.2..19.2, z:10.5 -> 1.5, y: 0 -> 4.2)
    const su = stairSlopes[0];
    if (x >= su.minX && x <= su.maxX && z <= su.zStart + 0.6 && z >= su.zEnd - 0.6 && currentY > -1.5) {
      const t = THREE.MathUtils.clamp((su.zStart - z) / (su.zStart - su.zEnd), 0, 1);
      return THREE.MathUtils.lerp(su.yStart, su.yEnd, t);
    }
    // 3. Catacomb -> Chamber Slope (x:-2.6..2.6, z:-26 -> -29, y: -4.2 -> -5.6)
    const sc = stairSlopes[2];
    if (x >= sc.minX && x <= sc.maxX && z <= sc.zStart + 0.5 && z >= sc.zEnd - 0.5 && currentY < -2.0) {
      const t = THREE.MathUtils.clamp((sc.zStart - z) / (sc.zStart - sc.zEnd), 0, 1);
      return THREE.MathUtils.lerp(sc.yStart, sc.yEnd, t);
    }
    // 4. Secret Crypt Exit Staircase (x:-11.5..-8.5, z:-29 -> -21, y: -5.6 -> 0.0)
    const sx = stairSlopes[3];
    if (x >= sx.minX && x <= sx.maxX && z >= sx.zStart - 0.5 && z <= sx.zEnd + 0.5) {
      if (currentY < -1.0 || (z < -21.2 && z > -29.2)) {
        const t = THREE.MathUtils.clamp((z - sx.zStart) / (sx.zEnd - sx.zStart), 0, 1);
        return THREE.MathUtils.lerp(sx.yStart, sx.yEnd, t);
      }
    }

    if (currentY >= 2.4) return 4.2;
    if (currentY <= -4.9) return -5.6;
    if (currentY <= -2.2) return -4.2;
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

  const isOutsideArea = (pos: THREE.Vector3): boolean => {
    if (pos.y < -0.5) return false;
    const insideMain = pos.x >= -20.0 && pos.x <= 20.0 && pos.z >= -14.0 && pos.z <= 14.0;
    const insideArchive = pos.x >= 5.5 && pos.x <= 20.0 && pos.z >= -21.0 && pos.z <= -14.0;
    const insideCabin = pos.x >= -18.0 && pos.x <= -11.0 && pos.z >= 22.0 && pos.z <= 29.0;
    return !(insideMain || insideArchive || insideCabin);
  };

  let secretShelfOffset = 0;

  const updateVisuals = (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    state: {
      secretShelfOpen: boolean;
      safeOpened: boolean;
      cabinChestOpened: boolean;
      altarSolved: boolean;
      stormIntensity: number;
      lightningFlash: number;
    }
  ) => {
    // Animate Hinged Doors + Sliding Secret Bookshelf
    for (const d of doors) {
      if (d.id === 'secret_bookshelf_door') {
        d.isOpen = state.secretShelfOpen;
        secretShelfOffset = THREE.MathUtils.damp(
          secretShelfOffset,
          state.secretShelfOpen ? 2.75 : 0,
          7,
          dt
        );
        d.pivot.position.set(13.0 + secretShelfOffset, 0, -14.0);
        continue;
      }
      d.targetAngle = d.isOpen ? Math.PI * 0.52 : 0;
      d.currentAngle = THREE.MathUtils.damp(d.currentAngle, d.targetAngle, 11, dt);
      d.pivot.rotation.y = d.currentAngle;
    }

    // Floating + Gentle Spin for True 3D Collectibles
    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item.collected) {
        item.mesh.visible = true;
        item.mesh.rotation.y = elapsed * 1.45 + i;
        item.mesh.position.y = item.pos.y + Math.sin(elapsed * 2.6 + i) * 0.045;
      } else {
        item.mesh.visible = false;
      }
    }

    // Safe Door & Cabin Chest Lid Animations
    const safeDoor = safeGroup.getObjectByName('safeDoorLeaf');
    if (safeDoor) {
      safeDoor.rotation.y = THREE.MathUtils.damp(
        safeDoor.rotation.y,
        state.safeOpened ? -Math.PI * 0.58 : 0,
        9,
        dt
      );
      safeDoor.position.x = THREE.MathUtils.damp(safeDoor.position.x, state.safeOpened ? -0.46 : 0, 9, dt);
    }

    const chestLidMesh = cabinChestGroup.getObjectByName('cabinChestLid');
    if (chestLidMesh) {
      chestLidMesh.rotation.x = THREE.MathUtils.damp(
        chestLidMesh.rotation.x,
        state.cabinChestOpened ? -1.15 : 0,
        9,
        dt
      );
      chestLidMesh.position.z = THREE.MathUtils.damp(
        chestLidMesh.position.z,
        state.cabinChestOpened ? -0.35 : 0,
        9,
        dt
      );
    }

    // Gentle Chandelier Sway
    chandelier.rotation.z = Math.sin(elapsed * 0.9) * 0.025;
    chandelier.rotation.x = Math.cos(elapsed * 0.7) * 0.018;

    // Storm Wind Curtains Billow
    const windAmp = 0.06 + state.stormIntensity * 0.09;
    for (let i = 0; i < curtainMeshes.length; i++) {
      const cm = curtainMeshes[i];
      cm.mesh.rotation.z =
        cm.baseRotZ + Math.sin(elapsed * (2.6 + state.stormIntensity) + cm.phase) * windAmp;
    }

    // Pooled Falling Rain (Only drawn outside mansion roof footprint!)
    const posAttr = rainGeom.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const rainActive = playerPos.y > -2.5;
    rainLines.visible = rainActive;
    if (rainActive) {
      const speedMult = 1 + state.stormIntensity * 0.35;
      for (let i = 0; i < rainCount; i++) {
        let rx = playerPos.x + rainOffsets[i * 3];
        let ry = (rainOffsets[i * 3 + 1] - elapsed * rainSpeeds[i] * speedMult) % 14;
        if (ry < 0) ry += 14;
        const rz = playerPos.z + rainOffsets[i * 3 + 2];
        // Skip drops inside mansion footprint so rain never clips indoors
        const insideRoof =
          (rx > -20.3 && rx < 20.3 && rz > -14.3 && rz < 14.3) ||
          (rx > 5.2 && rx < 20.3 && rz > -21.3 && rz < -14.0);
        if (insideRoof) {
          rx += rx >= 0 ? 22 : -22;
        }
        const i6 = i * 6;
        arr[i6] = rx;
        arr[i6 + 1] = ry + 0.55;
        arr[i6 + 2] = rz;
        arr[i6 + 3] = rx - 0.14;
        arr[i6 + 4] = ry;
        arr[i6 + 5] = rz - 0.1;
      }
      posAttr.needsUpdate = true;
      rainMat.opacity = Math.min(0.62, 0.28 + state.stormIntensity * 0.15 + state.lightningFlash * 0.22);
    }

    // Pulse & Rotate Upper Ritual Seal + Secret Hatch Light Ring
    ritualSealRing.rotation.z = elapsed * (state.altarSolved ? 0.85 : 0.25);
    ritualSealMat.emissiveIntensity = state.altarSolved
      ? 1.55 + Math.sin(elapsed * 4.5) * 0.45
      : 0.45;
    hatchLightMat.emissiveIntensity = state.altarSolved
      ? 1.45 + Math.sin(elapsed * 3.8) * 0.45
      : 0.35;
    if (state.altarSolved) {
      hatchWheel.rotation.z = Math.sin(elapsed * 2.2) * 0.25;
    }

    // Flicker Mansion Lights (unless Impossible darkness)
    if (activeDifficulty === 'impossible') {
      return;
    }
    const mult =
      activeDifficulty === 'easy' ? 1.32 : activeDifficulty === 'medium' ? 0.96 : 0.66;
    const flickerAmp = activeDifficulty === 'hard' ? 0.2 : 0.09;

    for (let i = 0; i < lampEntries.length; i++) {
      const entry = lampEntries[i];
      const boost = entry.isChamber && state.altarSolved ? 1.8 : 1.0;
      const harmonic =
        Math.sin(elapsed * (2.6 + i * 1.1)) + Math.sin(elapsed * 13.7 + i) * 0.45;
      entry.light.intensity = Math.max(
        0.1,
        entry.baseIntensity * mult * boost + harmonic * flickerAmp
      );
    }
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
    clockPos,
    bookLeverPos,
    safePos,
    cabinChestPos,
    wellPos,
    altarPos,
    upperRitualPos,
    secretHatchPos,
    frontDoorPos: new THREE.Vector3(0, 0, 14.0),
    finalGatePos: new THREE.Vector3(0, 0, 48.0),
    houseInteriorLights,
    setLightingDifficulty,
    updateVisuals,
    getFloorHeightAt,
    findPathWaypoints,
    isOutsideArea,
    dispose,
  };
}
