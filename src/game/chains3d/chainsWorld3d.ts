import * as THREE from 'three';
import {
  CHAINS_BIOMES,
  ChainsCheckpointDef,
  ChainsPlatformMaterial,
  ChainsRelicDef,
  ChainsSwingingObstacleDef,
  ChainsWorldLayout,
} from './chainsWorldData';
import {
  CHAIN_NODE_COUNT,
  ChainLinkSim,
  DestructibleRuntimeState,
  ObstacleRuntimeState,
  PlatformRuntimeState,
  SwingAnchorRuntimeState,
} from './chainsPhysics';

function createTileTexture(
  base: string,
  accent: string,
  pattern: ChainsPlatformMaterial,
  size = 128
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    if (pattern === 'asphalt') {
      // Cracked ruined highway concrete/asphalt with faded hazard stripe & fractures
      ctx.fillStyle = accent;
      for (let i = 0; i < 32; i++) {
        ctx.fillRect((i * 37) % size, (i * 61) % size, 3, 3);
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(2, size / 44);
      ctx.beginPath();
      ctx.moveTo(0, size * 0.25);
      ctx.lineTo(size * 0.36, size * 0.42);
      ctx.lineTo(size * 0.52, size * 0.32);
      ctx.lineTo(size, size * 0.58);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(size * 0.36, size * 0.42);
      ctx.lineTo(size * 0.28, size * 0.85);
      ctx.stroke();

      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fillRect(size * 0.46, 0, size * 0.08, size * 0.35);
      ctx.fillRect(size * 0.46, size * 0.55, size * 0.08, size * 0.35);
    } else if (pattern === 'wood') {
      ctx.fillStyle = accent;
      for (let y = 0; y < size; y += Math.max(12, size / 6)) {
        ctx.fillRect(0, y, size, 3);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.34)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      // Fracture crack
      ctx.beginPath();
      ctx.moveTo(size * 0.2, 0);
      ctx.lineTo(size * 0.35, size * 0.5);
      ctx.lineTo(size * 0.25, size);
      ctx.stroke();
    } else if (pattern === 'castle' || pattern === 'rock' || pattern === 'obsidian') {
      const step = size / 4;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      for (let row = 0; row < 4; row++) {
        const y = row * step;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
        const offset = (row % 2) * (step * 0.5);
        for (let col = 0; col < 4; col++) {
          const x = (col * step + offset) % size;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + step);
          ctx.stroke();
        }
      }
      // Ruined diagonal fracture lines
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.48)';
      ctx.beginPath();
      ctx.moveTo(size * 0.1, size * 0.15);
      ctx.lineTo(size * 0.48, size * 0.52);
      ctx.lineTo(size * 0.85, size * 0.78);
      ctx.stroke();
    } else if (pattern === 'ice' || pattern === 'crystal') {
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.3);
      ctx.lineTo(size * 0.45, 0);
      ctx.lineTo(size * 0.72, 0);
      ctx.lineTo(0, size * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(size * 0.3, size);
      ctx.lineTo(size, size * 0.35);
      ctx.lineTo(size, size * 0.6);
      ctx.lineTo(size * 0.55, size);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(size * 0.15, size * 0.1);
      ctx.lineTo(size * 0.52, size * 0.5);
      ctx.lineTo(size * 0.82, size * 0.3);
      ctx.stroke();
    } else if (pattern === 'bounce') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(4, size / 14);
      ctx.strokeRect(size * 0.14, size * 0.14, size * 0.72, size * 0.72);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, size * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (pattern === 'lava') {
      ctx.fillStyle = accent;
      for (let i = 0; i < 14; i++) {
        const cx = ((i * 53) % (size - 20)) + 10;
        const cy = ((i * 89) % (size - 20)) + 10;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = accent;
      for (let i = 0; i < 24; i++) {
        const x = (i * 47) % size;
        const y = (i * 79) % size;
        ctx.fillRect(x, y, 6, 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export interface CheckpointVisualNode {
  def: ChainsCheckpointDef;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshBasicMaterial;
  activated: boolean;
}

export interface ObstacleVisualNode {
  def: ChainsSwingingObstacleDef;
  ballMesh: THREE.Mesh;
  armMesh: THREE.Mesh;
}

interface DebrisChunk {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

export interface RelicVisualNode {
  def: ChainsRelicDef;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  collected: boolean;
}

export interface ChainsWorldSceneBuild {
  root: THREE.Group;
  platformRuntimes: PlatformRuntimeState[];
  platformMeshes: Map<string, THREE.Mesh>;
  destructibleRuntimes: DestructibleRuntimeState[];
  destructibleMeshes: Map<string, THREE.Mesh>;
  obstacleRuntimes: ObstacleRuntimeState[];
  obstacleVisuals: ObstacleVisualNode[];
  swingAnchorRuntimes: SwingAnchorRuntimeState[];
  checkpointVisuals: CheckpointVisualNode[];
  relicVisuals: RelicVisualNode[];
  colliderMeshes: THREE.Object3D[];
  chainInstancedMesh: THREE.InstancedMesh;
  spawnDebrisBurst: (x: number, y: number, z: number, colorHex: number, count?: number) => void;
  updateVisuals: (
    dt: number,
    worldTimeSec: number,
    activeCheckpointIdx: number,
    chains: ChainLinkSim[],
    focusX: number,
    focusY: number,
    focusZ: number
  ) => void;
  dispose: () => void;
}

export function buildChainsWorldScene(
  layout: ChainsWorldLayout,
  texSize: number,
  maxChainsCount = 4
): ChainsWorldSceneBuild {
  const root = new THREE.Group();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const matSpecs: Record<
    ChainsPlatformMaterial,
    { base: string; accent: string; rough: number; metal: number; emissive?: number; emissiveInt?: number }
  > = {
    grass: { base: '#3f5236', accent: '#5c7248', rough: 0.9, metal: 0.04 },
    wood: { base: '#693414', accent: '#3d1c08', rough: 0.82, metal: 0.06 },
    rock: { base: '#475569', accent: '#334155', rough: 0.9, metal: 0.08 },
    crystal: { base: '#1e293b', accent: '#38bdf8', rough: 0.35, metal: 0.25, emissive: 0x0ea5e9, emissiveInt: 0.22 },
    ice: { base: '#bae6fd', accent: '#f0f9ff', rough: 0.16, metal: 0.12 },
    obsidian: { base: '#1c1917', accent: '#ea580c', rough: 0.68, metal: 0.2, emissive: 0x7c2d12, emissiveInt: 0.2 },
    cloud: { base: '#cbd5e1', accent: '#94a3b8', rough: 0.92, metal: 0.02 },
    castle: { base: '#44403c', accent: '#1c1917', rough: 0.78, metal: 0.14 },
    bounce: { base: '#065f46', accent: '#34d399', rough: 0.35, metal: 0.2, emissive: 0x10b981, emissiveInt: 0.45 },
    lava: { base: '#ea580c', accent: '#facc15', rough: 0.3, metal: 0.05, emissive: 0xdc2626, emissiveInt: 0.95 },
    asphalt: { base: '#272a30', accent: '#4b5563', rough: 0.92, metal: 0.08 },
  };

  const materialCache = new Map<ChainsPlatformMaterial, THREE.MeshStandardMaterial>();
  (Object.keys(matSpecs) as ChainsPlatformMaterial[]).forEach((key) => {
    const sp = matSpecs[key];
    const tex = createTileTexture(sp.base, sp.accent, key, texSize);
    disposableTex.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: sp.rough,
      metalness: sp.metal,
      ...(sp.emissive ? { emissive: sp.emissive, emissiveIntensity: sp.emissiveInt } : {}),
    });
    disposableMats.push(mat);
    materialCache.set(key, mat);
  });

  const platformRuntimes: PlatformRuntimeState[] = [];
  const platformMeshes = new Map<string, THREE.Mesh>();
  const colliderMeshes: THREE.Object3D[] = [];

  for (const def of layout.platforms) {
    const geo = new THREE.BoxGeometry(def.w, def.h, def.d);
    disposableGeos.push(geo);
    const mat = materialCache.get(def.material) ?? materialCache.get('rock')!;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(def.x, def.y, def.z);
    mesh.castShadow = !def.isHazard;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (!def.isHazard) {
      colliderMeshes.push(mesh);
    }

    platformRuntimes.push({
      def,
      x: def.x,
      y: def.y,
      z: def.z,
      dx: 0,
      dy: 0,
      dz: 0,
      rotY: 0,
      dRotY: 0,
      collapseState: 'solid',
      collapseTimer: 0,
      respawnTimer: 0,
      shakeOffset: 0,
    });
    platformMeshes.set(def.id, mesh);
  }

  // Distinct visual markers for collapsing platforms, climbable walls, and swingable ropes/chains
  const swingAnchorRuntimes: SwingAnchorRuntimeState[] = [];
  const swingVisuals: Array<{
    pivotMesh: THREE.Mesh;
    lineMesh: THREE.Mesh;
    handleMesh: THREE.Mesh;
  }> = [];
  const ropeGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 6);
  const handleGeo = new THREE.TorusGeometry(0.32, 0.065, 6, 12);
  const pivotGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85, metalness: 0.05 });
  const hangChainMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.82 });
  const handleGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  disposableGeos.push(ropeGeo, handleGeo, pivotGeo);
  disposableMats.push(ropeMat, hangChainMat, handleGlowMat);

  for (const sa of layout.swingAnchors) {
    const rt: SwingAnchorRuntimeState = {
      def: sa,
      angle: 0,
      angVel: 0,
      tipX: sa.pivotX,
      tipY: sa.pivotY - sa.length,
      tipZ: sa.pivotZ,
      grabbedByLocal: false,
    };
    swingAnchorRuntimes.push(rt);
    const pivotMesh = new THREE.Mesh(pivotGeo, hangChainMat);
    pivotMesh.position.set(sa.pivotX, sa.pivotY, sa.pivotZ);
    root.add(pivotMesh);

    const lineMesh = new THREE.Mesh(ropeGeo, sa.kind === 'rope' ? ropeMat : hangChainMat);
    lineMesh.scale.set(sa.kind === 'rope' ? 1.0 : 1.35, sa.length, sa.kind === 'rope' ? 1.0 : 1.35);
    root.add(lineMesh);

    const handleMesh = new THREE.Mesh(handleGeo, handleGlowMat);
    root.add(handleMesh);
    swingVisuals.push({ pivotMesh, lineMesh, handleMesh });
  }

  // Highlight climbable wall faces with subtle grip strips
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.32,
    roughness: 0.6,
  });
  disposableMats.push(gripMat);
  const gripBarGeo = new THREE.BoxGeometry(0.12, 0.14, 1.8);
  disposableGeos.push(gripBarGeo);
  for (const def of layout.platforms) {
    if (!def.climbable && !def.wallJumpable) continue;
    const isThinX = def.w < def.d;
    const sideCount = Math.min(4, Math.floor(def.h / 1.5));
    for (let s = 0; s < sideCount; s++) {
      const bar = new THREE.Mesh(gripBarGeo, gripMat);
      const gy = def.y - def.h * 0.35 + s * 1.35;
      bar.position.set(
        def.x + (isThinX ? -def.w * 0.52 : 0),
        gy,
        def.z + (isThinX ? 0 : def.d * 0.52)
      );
      if (!isThinX) bar.rotation.y = Math.PI * 0.5;
      root.add(bar);
    }
  }

  // Smooth Sloped Ramps (replacing all ladders)
  const rampCurbMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.15 });
  disposableMats.push(rampCurbMat);

  for (const r of layout.ramps) {
    const dx = r.x1 - r.x0;
    const dy = r.y1 - r.y0;
    const dz = r.z1 - r.z0;
    const horizLen = Math.hypot(dx, dz);
    const len3d = Math.hypot(horizLen, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horizLen);

    const geo = new THREE.BoxGeometry(r.width, r.thickness, len3d);
    disposableGeos.push(geo);
    const mat = materialCache.get(r.material) ?? materialCache.get('rock')!;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.rotation.x = pitch;

    // Shift center down along rotated local +Y by thickness/2 so top surface connects (x0,y0,z0)-(x1,y1,z1)
    const upOffset = new THREE.Vector3(0, r.thickness * 0.5, 0).applyEuler(mesh.rotation);
    mesh.position.set(
      (r.x0 + r.x1) * 0.5 - upOffset.x,
      (r.y0 + r.y1) * 0.5 - upOffset.y,
      (r.z0 + r.z1) * 0.5 - upOffset.z
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    colliderMeshes.push(mesh);

    // Ruined concrete side ribs along ramps for clear visual silhouette
    const railGeo = new THREE.BoxGeometry(0.18, 0.24, len3d * 0.96);
    disposableGeos.push(railGeo);
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(railGeo, rampCurbMat);
      curb.position.set(side * (r.width * 0.48), r.thickness * 0.55, 0);
      mesh.add(curb);
    }
  }

  // Destructible Crates, Stone Slabs, Brittle Planks & Ruin Barrels
  const destructibleRuntimes: DestructibleRuntimeState[] = [];
  const destructibleMeshes = new Map<string, THREE.Mesh>();
  const crateMat = new THREE.MeshStandardMaterial({
    map: materialCache.get('wood')?.map ?? null,
    color: 0xd97706,
    roughness: 0.75,
  });
  const crackedStoneMat = new THREE.MeshStandardMaterial({
    map: materialCache.get('asphalt')?.map ?? null,
    color: 0x94a3b8,
    roughness: 0.9,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.55,
    metalness: 0.35,
  });
  disposableMats.push(crateMat, crackedStoneMat, barrelMat);

  for (const d of layout.destructibles) {
    const geo =
      d.material === 'ruin_barrel'
        ? new THREE.CylinderGeometry(d.w * 0.44, d.w * 0.46, d.h, 10)
        : new THREE.BoxGeometry(d.w, d.h, d.d);
    disposableGeos.push(geo);
    const m =
      d.material === 'cracked_stone'
        ? crackedStoneMat
        : d.material === 'ruin_barrel'
        ? barrelMat
        : crateMat;
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(d.x, d.y - d.h * 0.5, d.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    destructibleRuntimes.push({
      def: d,
      broken: false,
      crumbleTimer: 0,
      steppedOn: false,
    });
    destructibleMeshes.set(d.id, mesh);
  }

  // Wind Zone visual air ribbons
  const windMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
  });
  disposableMats.push(windMat);
  for (const wz of layout.windZones) {
    const geo = new THREE.PlaneGeometry(wz.w * 0.8, 0.25);
    disposableGeos.push(geo);
    for (let i = 0; i < 4; i++) {
      const ribbon = new THREE.Mesh(geo, windMat);
      ribbon.position.set(wz.x, wz.y - 1.0 + i * 0.9, wz.z + (i - 1.5) * 0.8);
      ribbon.rotation.x = Math.PI * 0.15;
      root.add(ribbon);
    }
  }

  // Swinging Pendulum Obstacles
  const obstacleRuntimes: ObstacleRuntimeState[] = [];
  const obstacleVisuals: ObstacleVisualNode[] = [];
  const pendBallMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.78,
    roughness: 0.35,
    emissive: 0x991b1b,
    emissiveIntensity: 0.38,
  });
  const pendArmMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.4 });
  disposableMats.push(pendBallMat, pendArmMat);

  for (const o of layout.obstacles) {
    const ballGeo = new THREE.SphereGeometry(o.radius, 14, 12);
    const armGeo = new THREE.CylinderGeometry(0.08, 0.08, o.armLength, 8);
    disposableGeos.push(ballGeo, armGeo);

    const ballMesh = new THREE.Mesh(ballGeo, pendBallMat);
    ballMesh.castShadow = true;
    const armMesh = new THREE.Mesh(armGeo, pendArmMat);
    root.add(ballMesh, armMesh);

    obstacleRuntimes.push({
      def: o,
      x: o.pivotX,
      y: o.pivotY - o.armLength,
      z: o.pivotZ,
    });
    obstacleVisuals.push({ def: o, ballMesh, armMesh });
  }

  // Destroyed World Props & Ruined Architecture
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.85 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 });
  const ruinConcreteMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.92 });
  const darkAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95 });
  const rebarMat = new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.8, roughness: 0.35 });
  const icePropMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.18, metalness: 0.1 });
  const lavaPillarMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    emissive: 0xea580c,
    emissiveIntensity: 0.45,
  });
  const castleMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.78 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  disposableMats.push(
    trunkMat,
    leafMat,
    rockMat,
    ruinConcreteMat,
    darkAsphaltMat,
    rebarMat,
    icePropMat,
    lavaPillarMat,
    castleMat,
    flameMat
  );

  const trunkGeo = new THREE.CylinderGeometry(0.42, 0.58, 5.0, 8);
  const crownGeo = new THREE.DodecahedronGeometry(1.9, 0);
  const spireGeo = new THREE.ConeGeometry(1.4, 5.5, 6);
  const crystalGeo = new THREE.OctahedronGeometry(1.1, 0);
  const castleTowerGeo = new THREE.CylinderGeometry(1.0, 1.15, 6.2, 8);
  const torchStickGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.5, 6);
  const flameGeo = new THREE.OctahedronGeometry(0.28, 0);
  const wallChunkGeo = new THREE.BoxGeometry(1, 1, 1);
  const rebarGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.4, 5);
  const rubbleBlockGeo = new THREE.DodecahedronGeometry(0.55, 0);
  disposableGeos.push(
    trunkGeo,
    crownGeo,
    spireGeo,
    crystalGeo,
    castleTowerGeo,
    torchStickGeo,
    flameGeo,
    wallChunkGeo,
    rebarGeo,
    rubbleBlockGeo
  );

  for (const pr of layout.props) {
    if (pr.kind === 'ruined_building') {
      const g = new THREE.Group();
      // Back wall jagged
      const backW = new THREE.Mesh(wallChunkGeo, ruinConcreteMat);
      backW.scale.set(3.6, 3.8, 0.45);
      backW.position.set(0, 1.9, -1.6);
      backW.castShadow = true;
      // Left partial wall
      const leftW = new THREE.Mesh(wallChunkGeo, ruinConcreteMat);
      leftW.scale.set(0.45, 2.7, 3.1);
      leftW.position.set(-1.6, 1.35, 0);
      leftW.castShadow = true;
      // Right collapsed wall stump
      const rightW = new THREE.Mesh(wallChunkGeo, ruinConcreteMat);
      rightW.scale.set(0.45, 1.4, 2.2);
      rightW.position.set(1.6, 0.7, -0.4);
      // Fallen roof girder slanted inside
      const girder = new THREE.Mesh(wallChunkGeo, rebarMat);
      girder.scale.set(3.4, 0.25, 0.35);
      girder.position.set(0.1, 1.4, -0.2);
      girder.rotation.z = -0.52;
      g.add(backW, leftW, rightW, girder);
      g.position.set(pr.x, pr.y, pr.z);
      g.rotation.y = pr.rotY ?? 0;
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'broken_pillar') {
      const g = new THREE.Group();
      const baseCol = new THREE.Mesh(castleTowerGeo, ruinConcreteMat);
      baseCol.scale.set(0.55, 0.42, 0.55);
      baseCol.position.y = 1.3;
      baseCol.castShadow = true;
      const topFallen = new THREE.Mesh(castleTowerGeo, ruinConcreteMat);
      topFallen.scale.set(0.48, 0.38, 0.48);
      topFallen.position.set(1.3, 0.48, 0.4);
      topFallen.rotation.z = 1.32;
      g.add(baseCol, topFallen);
      g.position.set(pr.x, pr.y, pr.z);
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'collapsed_bridge_end') {
      const g = new THREE.Group();
      const slab = new THREE.Mesh(wallChunkGeo, darkAsphaltMat);
      slab.scale.set(3.8, 0.55, 2.6);
      slab.rotation.x = 0.36;
      slab.position.set(0, -0.35, 0);
      g.add(slab);
      for (let i = -1; i <= 1; i++) {
        const rod = new THREE.Mesh(rebarGeo, rebarMat);
        rod.rotation.x = Math.PI * 0.38;
        rod.position.set(i * 0.9, -0.55, 1.4);
        g.add(rod);
      }
      g.position.set(pr.x, pr.y, pr.z);
      g.rotation.y = pr.rotY ?? 0;
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'fallen_tree') {
      const g = new THREE.Group();
      const t = new THREE.Mesh(trunkGeo, trunkMat);
      t.rotation.z = Math.PI * 0.46;
      t.position.set(0, 0.4, 0);
      t.castShadow = true;
      const stub = new THREE.Mesh(trunkGeo, trunkMat);
      stub.scale.set(0.45, 0.35, 0.45);
      stub.position.set(-1.1, 0.7, 0.3);
      stub.rotation.x = 0.5;
      g.add(t, stub);
      g.position.set(pr.x, pr.y, pr.z);
      g.rotation.y = pr.rotY ?? 0;
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'rubble_pile') {
      const g = new THREE.Group();
      const offsets = [
        [0, 0.35, 0, 1.0],
        [-0.7, 0.25, 0.4, 0.75],
        [0.75, 0.22, -0.3, 0.7],
        [0.15, 0.6, 0.15, 0.65],
      ];
      for (const [ox, oy, oz, sc] of offsets) {
        const b = new THREE.Mesh(rubbleBlockGeo, rockMat);
        b.position.set(ox, oy, oz);
        b.scale.setScalar(sc);
        b.rotation.set(ox, oy * 2, oz);
        g.add(b);
      }
      g.position.set(pr.x, pr.y, pr.z);
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'crater_rim') {
      const g = new THREE.Group();
      const scorched = new THREE.Mesh(wallChunkGeo, darkAsphaltMat);
      scorched.scale.set(2.8, 0.08, 2.8);
      scorched.position.y = 0.04;
      g.add(scorched);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const rim = new THREE.Mesh(rubbleBlockGeo, rockMat);
        rim.position.set(Math.cos(ang) * 1.45, 0.22, Math.sin(ang) * 1.45);
        rim.scale.set(0.85, 0.45, 0.85);
        g.add(rim);
      }
      g.position.set(pr.x, pr.y, pr.z);
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'burning_wreck') {
      const g = new THREE.Group();
      const chassis = new THREE.Mesh(wallChunkGeo, darkAsphaltMat);
      chassis.scale.set(2.2, 0.75, 1.3);
      chassis.position.set(0, 0.4, 0);
      chassis.rotation.z = 0.18;
      const ember = new THREE.Mesh(flameGeo, flameMat);
      ember.scale.set(1.6, 1.8, 1.6);
      ember.position.set(0.3, 1.0, 0);
      g.add(chassis, ember);
      g.position.set(pr.x, pr.y, pr.z);
      g.rotation.y = pr.rotY ?? 0;
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'tree') {
      const g = new THREE.Group();
      const t = new THREE.Mesh(trunkGeo, trunkMat);
      t.position.y = 2.5;
      t.castShadow = true;
      const c = new THREE.Mesh(crownGeo, leafMat);
      c.position.y = 5.1;
      c.castShadow = true;
      g.add(t, c);
      g.position.set(pr.x, pr.y, pr.z);
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'rock_spire') {
      const m = new THREE.Mesh(spireGeo, rockMat);
      m.position.set(pr.x, pr.y + 2.4 * pr.scale, pr.z);
      m.scale.setScalar(pr.scale);
      m.castShadow = true;
      root.add(m);
    } else if (pr.kind === 'crystal') {
      const cm = new THREE.MeshStandardMaterial({
        color: pr.colorHex ?? 0x38bdf8,
        emissive: pr.colorHex ?? 0x0284c7,
        emissiveIntensity: 0.72,
        roughness: 0.2,
      });
      disposableMats.push(cm);
      const m = new THREE.Mesh(crystalGeo, cm);
      m.position.set(pr.x, pr.y + 1.1 * pr.scale, pr.z);
      m.scale.set(0.75 * pr.scale, 1.55 * pr.scale, 0.75 * pr.scale);
      root.add(m);
    } else if (pr.kind === 'icicle') {
      const m = new THREE.Mesh(spireGeo, icePropMat);
      m.position.set(pr.x, pr.y + 1.6 * pr.scale, pr.z);
      m.scale.set(0.65 * pr.scale, 0.85 * pr.scale, 0.65 * pr.scale);
      root.add(m);
    } else if (pr.kind === 'lava_pillar') {
      const m = new THREE.Mesh(spireGeo, lavaPillarMat);
      m.position.set(pr.x, pr.y + 2.5 * pr.scale, pr.z);
      m.scale.setScalar(pr.scale);
      root.add(m);
    } else if (pr.kind === 'island_cone') {
      const m = new THREE.Mesh(spireGeo, rockMat);
      m.rotation.x = Math.PI;
      m.position.set(pr.x, pr.y - 2.6 * pr.scale, pr.z);
      m.scale.set(1.6 * pr.scale, 1.0 * pr.scale, 1.6 * pr.scale);
      root.add(m);
    } else if (pr.kind === 'castle_tower') {
      const m = new THREE.Mesh(castleTowerGeo, castleMat);
      m.position.set(pr.x, pr.y + 3.1 * pr.scale, pr.z);
      m.scale.setScalar(pr.scale);
      m.castShadow = true;
      root.add(m);
    } else if (pr.kind === 'torch') {
      const g = new THREE.Group();
      const s = new THREE.Mesh(torchStickGeo, trunkMat);
      s.position.y = 0.75;
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.y = 1.65;
      g.add(s, f);
      g.position.set(pr.x, pr.y, pr.z);
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'tunnel_arch') {
      const g = new THREE.Group();
      const leftWall = new THREE.Mesh(wallChunkGeo, rockMat);
      leftWall.scale.set(0.65, 3.8, 3.8);
      leftWall.position.set(-2.55, 1.9, 0);
      leftWall.castShadow = true;
      const rightWall = new THREE.Mesh(wallChunkGeo, rockMat);
      rightWall.scale.set(0.65, 3.8, 3.8);
      rightWall.position.set(2.55, 1.9, 0);
      rightWall.castShadow = true;
      const archRoof = new THREE.Mesh(wallChunkGeo, castleMat);
      archRoof.scale.set(5.8, 0.75, 4.0);
      archRoof.position.set(0, 3.9, 0);
      archRoof.castShadow = true;
      g.add(leftWall, rightWall, archRoof);
      g.position.set(pr.x, pr.y, pr.z);
      g.rotation.y = pr.rotY ?? 0;
      g.scale.setScalar(pr.scale);
      root.add(g);
    } else if (pr.kind === 'suspension_bridge') {
      const g = new THREE.Group();
      const postPositions = [
        [-2.0, -3.4],
        [2.0, -3.4],
        [-2.0, 3.4],
        [2.0, 3.4],
      ];
      for (const [px, pz] of postPositions) {
        const post = new THREE.Mesh(trunkGeo, trunkMat);
        post.scale.set(0.32, 0.34, 0.32);
        post.position.set(px, 0.85, pz);
        g.add(post);
      }
      for (const sideX of [-2.0, 2.0]) {
        const topCable = new THREE.Mesh(wallChunkGeo, rebarMat);
        topCable.scale.set(0.08, 0.08, 7.0);
        topCable.position.set(sideX, 1.55, 0);
        const midCable = new THREE.Mesh(wallChunkGeo, rebarMat);
        midCable.scale.set(0.06, 0.06, 7.0);
        midCable.position.set(sideX, 0.85, 0);
        g.add(topCable, midCable);
      }
      g.position.set(pr.x, pr.y, pr.z);
      g.rotation.y = pr.rotY ?? 0;
      g.scale.setScalar(pr.scale);
      root.add(g);
    }
  }

  // Side-Quest Glowing Relics (1 per biome)
  const relicVisuals: RelicVisualNode[] = [];
  const relicCoreGeo = new THREE.OctahedronGeometry(0.46, 0);
  const relicHaloGeo = new THREE.TorusGeometry(0.72, 0.06, 8, 22);
  disposableGeos.push(relicCoreGeo, relicHaloGeo);

  for (const r of layout.relics) {
    const rg = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: r.colorHex,
      emissive: r.colorHex,
      emissiveIntensity: 0.95,
      metalness: 0.55,
      roughness: 0.18,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: r.colorHex,
      transparent: true,
      opacity: 0.72,
    });
    disposableMats.push(coreMat, haloMat);

    const coreMesh = new THREE.Mesh(relicCoreGeo, coreMat);
    const ringMesh = new THREE.Mesh(relicHaloGeo, haloMat);
    ringMesh.rotation.x = Math.PI * 0.35;
    rg.add(coreMesh, ringMesh);
    rg.position.set(r.x, r.y, r.z);
    root.add(rg);
    relicVisuals.push({ def: r, group: rg, coreMesh, ringMesh, collected: false });
  }

  // Group Checkpoints (Glowing Emerald / Gold Archway Beacons)
  const checkpointVisuals: CheckpointVisualNode[] = [];
  const cpRingGeo = new THREE.TorusGeometry(1.9, 0.14, 10, 28, Math.PI);
  const cpPillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.9, 8);
  const cpBeaconGeo = new THREE.CylinderGeometry(1.5, 1.5, 4.4, 16, 1, true);
  disposableGeos.push(cpRingGeo, cpPillarGeo, cpBeaconGeo);

  for (const cp of layout.checkpoints) {
    const isSummit = cp.index === layout.checkpoints.length - 1;
    const g = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({
      color: isSummit ? 0xfacc15 : 0x34d399,
      emissive: isSummit ? 0xeab308 : 0x059669,
      emissiveIntensity: cp.index === 0 ? 0.65 : 0.35,
      metalness: 0.45,
      roughness: 0.25,
    });
    const beaconMat = new THREE.MeshBasicMaterial({
      color: isSummit ? 0xfef08a : 0x6ee7b7,
      transparent: true,
      opacity: cp.index === 0 ? 0.14 : 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposableMats.push(ringMat, beaconMat);

    const leftP = new THREE.Mesh(cpPillarGeo, ringMat);
    leftP.position.set(-1.9, 0.95, 0);
    const rightP = new THREE.Mesh(cpPillarGeo, ringMat);
    rightP.position.set(1.9, 0.95, 0);
    const ringMesh = new THREE.Mesh(cpRingGeo, ringMat);
    ringMesh.position.set(0, 1.9, 0);
    const beaconMesh = new THREE.Mesh(cpBeaconGeo, beaconMat);
    beaconMesh.position.set(0, 2.2, 0);

    g.add(leftP, rightP, ringMesh, beaconMesh);
    g.position.set(cp.x, cp.y, cp.z);
    root.add(g);

    checkpointVisuals.push({
      def: cp,
      group: g,
      ringMesh,
      beaconMesh,
      ringMat,
      beaconMat,
      activated: cp.index === 0,
    });
  }

  // InstancedMesh for 3D Metallic Chain Links
  const linkGeo = new THREE.TorusGeometry(0.14, 0.045, 7, 14);
  linkGeo.scale(1.45, 0.95, 1.0);
  const linkMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.24,
  });
  disposableGeos.push(linkGeo);
  disposableMats.push(linkMat);

  const linksPerChain = (CHAIN_NODE_COUNT - 1) * 2;
  const maxLinkInstances = Math.max(1, maxChainsCount * linksPerChain);
  const chainInstancedMesh = new THREE.InstancedMesh(linkGeo, linkMat, maxLinkInstances);
  chainInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chainInstancedMesh.frustumCulled = false;
  chainInstancedMesh.count = 0;
  root.add(chainInstancedMesh);

  // Pooled 3D Physics Shatter / Impact Debris (Zero-GC InstancedMesh)
  const MAX_DEBRIS = 64;
  const debrisGeo = new THREE.BoxGeometry(0.28, 0.24, 0.28);
  const debrisMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.1,
  });
  disposableGeos.push(debrisGeo);
  disposableMats.push(debrisMat);

  const debrisInstancedMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
  debrisInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisInstancedMesh.frustumCulled = false;
  debrisInstancedMesh.count = 0;
  root.add(debrisInstancedMesh);

  const debrisPool: DebrisChunk[] = Array.from({ length: MAX_DEBRIS }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    vrx: 0,
    vry: 0,
    life: 0,
    maxLife: 1.2,
    scale: 1,
    color: new THREE.Color(0x94a3b8),
  }));

  const spawnDebrisBurst = (x: number, y: number, z: number, colorHex: number, count = 14) => {
    let spawned = 0;
    for (let i = 0; i < MAX_DEBRIS && spawned < count; i++) {
      const slot = debrisPool[i];
      if (slot.active) continue;
      const angle = (spawned / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.4 + Math.random() * 4.5;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.6;
      slot.y = y + Math.random() * 0.4;
      slot.z = z + (Math.random() - 0.5) * 0.6;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = 2.8 + Math.random() * 4.8;
      slot.vz = Math.sin(angle) * spd;
      slot.rx = Math.random() * 3;
      slot.ry = Math.random() * 3;
      slot.vrx = (Math.random() - 0.5) * 12;
      slot.vry = (Math.random() - 0.5) * 12;
      slot.maxLife = 0.85 + Math.random() * 0.6;
      slot.life = slot.maxLife;
      slot.scale = 0.65 + Math.random() * 0.7;
      slot.color.setHex(colorHex);
      spawned++;
    }
  };

  // Atmospheric Apocalyptic Drifting Ash / Embers Points (around player focus)
  const ASH_COUNT = 140;
  const ashPos = new Float32Array(ASH_COUNT * 3);
  for (let i = 0; i < ASH_COUNT; i++) {
    ashPos[i * 3] = (Math.random() - 0.5) * 44;
    ashPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
    ashPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const ashGeo = new THREE.BufferGeometry();
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
  const ashMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.16,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  disposableGeos.push(ashGeo);
  disposableMats.push(ashMat);
  const ashPoints = new THREE.Points(ashGeo, ashMat);
  ashPoints.frustumCulled = false;
  root.add(ashPoints);

  // Dynamic Falling Weather Particles (Rain / Snow / Embers centered near player)
  const WEATHER_COUNT = 220;
  const weatherPos = new Float32Array(WEATHER_COUNT * 3);
  const weatherVel = new Float32Array(WEATHER_COUNT);
  for (let i = 0; i < WEATHER_COUNT; i++) {
    weatherPos[i * 3] = (Math.random() - 0.5) * 48;
    weatherPos[i * 3 + 1] = Math.random() * 28 - 6;
    weatherPos[i * 3 + 2] = (Math.random() - 0.5) * 48;
    weatherVel[i] = 7.5 + Math.random() * 6.5;
  }
  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPos, 3));
  const weatherMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.14,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  disposableGeos.push(weatherGeo);
  disposableMats.push(weatherMat);
  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  weatherPoints.frustumCulled = false;
  root.add(weatherPoints);

  // Pre-allocated math objects for zero-GC frame updates
  const _p1 = new THREE.Vector3();
  const _p2 = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _xAxis = new THREE.Vector3(1, 0, 0);
  const _quat = new THREE.Quaternion();
  const _twistQuat = new THREE.Quaternion();
  const _scale = new THREE.Vector3(1, 1, 1);
  const _euler = new THREE.Euler();
  const _mat = new THREE.Matrix4();
  const _pivotVec = new THREE.Vector3();
  const _ballVec = new THREE.Vector3();
  const _upAxis = new THREE.Vector3(0, 1, 0);

  return {
    root,
    platformRuntimes,
    platformMeshes,
    destructibleRuntimes,
    destructibleMeshes,
    obstacleRuntimes,
    obstacleVisuals,
    swingAnchorRuntimes,
    checkpointVisuals,
    relicVisuals,
    colliderMeshes,
    chainInstancedMesh,
    spawnDebrisBurst,
    updateVisuals: (dt, worldTimeSec, activeCheckpointIdx, chains, focusX, focusY, focusZ) => {
      for (const pr of platformRuntimes) {
        const mesh = platformMeshes.get(pr.def.id);
        if (mesh) {
          mesh.visible = pr.collapseState !== 'fallen' || pr.respawnTimer < 1.6;
          mesh.position.set(pr.x + pr.shakeOffset, pr.y, pr.z);
          mesh.rotation.y = pr.rotY;
          if (pr.def.isBalanceBeam && pr.collapseState === 'solid') {
            mesh.rotation.z = Math.sin(worldTimeSec * 2.2) * 0.035;
          }
        }
      }

      // Animate swinging ropes & hanging chains
      for (let i = 0; i < swingAnchorRuntimes.length; i++) {
        const sa = swingAnchorRuntimes[i];
        const vis = swingVisuals[i];
        _pivotVec.set(sa.def.pivotX, sa.def.pivotY, sa.def.pivotZ);
        _ballVec.set(sa.tipX, sa.tipY, sa.tipZ);
        vis.lineMesh.position.copy(_pivotVec).lerp(_ballVec, 0.5);
        _dir.subVectors(_ballVec, _pivotVec).normalize();
        vis.lineMesh.quaternion.setFromUnitVectors(_upAxis, _dir);
        vis.handleMesh.position.copy(_ballVec);
        vis.handleMesh.rotation.y = worldTimeSec * 1.4;
      }

      for (const dr of destructibleRuntimes) {
        const mesh = destructibleMeshes.get(dr.def.id);
        if (!mesh) continue;
        mesh.visible = !dr.broken;
        if (!dr.broken && dr.steppedOn) {
          mesh.position.x = dr.def.x + Math.sin(worldTimeSec * 42) * 0.08;
        }
      }

      for (let i = 0; i < obstacleRuntimes.length; i++) {
        const rt = obstacleRuntimes[i];
        const vis = obstacleVisuals[i];
        vis.ballMesh.position.set(rt.x, rt.y, rt.z);
        _pivotVec.set(rt.def.pivotX, rt.def.pivotY, rt.def.pivotZ);
        _ballVec.set(rt.x, rt.y, rt.z);
        vis.armMesh.position.copy(_pivotVec).lerp(_ballVec, 0.5);
        _dir.subVectors(_ballVec, _pivotVec).normalize();
        vis.armMesh.quaternion.setFromUnitVectors(_upAxis, _dir);
      }

      for (const cpVis of checkpointVisuals) {
        const isReached = cpVis.def.index <= activeCheckpointIdx;
        const isNext = cpVis.def.index === activeCheckpointIdx + 1;
        cpVis.ringMat.emissiveIntensity = isReached
          ? 0.9
          : isNext
          ? 0.5 + Math.sin(worldTimeSec * 4) * 0.25
          : 0.2;
        cpVis.beaconMat.opacity = isReached ? 0.24 : isNext ? 0.14 : 0.06;
        if (isReached && cpVis.def.index < checkpointVisuals.length - 1) {
          cpVis.ringMat.color.setHex(0x38bdf8);
          cpVis.ringMat.emissive.setHex(0x0284c7);
          cpVis.beaconMat.color.setHex(0x7dd3fc);
        }
      }

      // Animate Relics (glow & hover)
      for (let i = 0; i < relicVisuals.length; i++) {
        const rv = relicVisuals[i];
        rv.group.visible = !rv.collected;
        if (!rv.collected) {
          rv.group.position.y = rv.def.y + Math.sin(worldTimeSec * 2.8 + i) * 0.24;
          rv.coreMesh.rotation.y = worldTimeSec * 1.9 + i;
          rv.ringMesh.rotation.z = worldTimeSec * 2.4;
          rv.ringMesh.rotation.y = worldTimeSec * 1.1;
        }
      }

      // Update Ash / Ember Drift centered softly near player
      ashPoints.position.set(focusX, focusY + 4 + Math.sin(worldTimeSec * 0.5) * 1.2, focusZ);
      ashPoints.rotation.y = worldTimeSec * 0.04;

      // Update Biome-Reactive Weather Particles (Rain / Snow / Embers)
      const isIceBiome = focusY >= 112 && focusY < 150;
      const isVolcanoBiome = focusY >= 150 && focusY < 190;
      const fallMult = isIceBiome ? 0.45 : isVolcanoBiome ? -0.35 : 1.0;
      weatherMat.color.setHex(isIceBiome ? 0xf0f9ff : isVolcanoBiome ? 0xfb923c : 0x93c5fd);
      weatherMat.size = isIceBiome ? 0.22 : isVolcanoBiome ? 0.17 : 0.14;
      const wAttr = weatherGeo.getAttribute('position') as THREE.BufferAttribute;
      const wArr = wAttr.array as Float32Array;
      for (let i = 0; i < WEATHER_COUNT; i++) {
        let wy = wArr[i * 3 + 1] - weatherVel[i] * fallMult * dt;
        if (wy < -8) wy += 28;
        if (wy > 20) wy -= 28;
        wArr[i * 3 + 1] = wy;
      }
      wAttr.needsUpdate = true;
      weatherPoints.position.set(focusX, focusY + 4, focusZ);

      // Update 3D Debris Chunks
      let debrisCount = 0;
      for (let i = 0; i < MAX_DEBRIS; i++) {
        const chunk = debrisPool[i];
        if (!chunk.active) continue;
        chunk.life -= dt;
        if (chunk.life <= 0) {
          chunk.active = false;
          continue;
        }
        chunk.vy -= 18.5 * dt;
        chunk.x += chunk.vx * dt;
        chunk.y += chunk.vy * dt;
        chunk.z += chunk.vz * dt;
        chunk.rx += chunk.vrx * dt;
        chunk.ry += chunk.vry * dt;

        const lifeScale = chunk.scale * Math.min(1, (chunk.life / chunk.maxLife) * 1.4);
        _euler.set(chunk.rx, chunk.ry, 0);
        _quat.setFromEuler(_euler);
        _mid.set(chunk.x, chunk.y, chunk.z);
        _scale.setScalar(lifeScale);
        _mat.compose(_mid, _quat, _scale);
        debrisInstancedMesh.setMatrixAt(debrisCount, _mat);
        debrisInstancedMesh.setColorAt(debrisCount, chunk.color);
        debrisCount++;
      }
      debrisInstancedMesh.count = debrisCount;
      if (debrisCount > 0) {
        debrisInstancedMesh.instanceMatrix.needsUpdate = true;
        if (debrisInstancedMesh.instanceColor) debrisInstancedMesh.instanceColor.needsUpdate = true;
        debrisInstancedMesh.computeBoundingSphere();
      }

      // Reset scale vector before chain matrices
      _scale.set(1, 1, 1);

      let instanceIdx = 0;
      for (const chain of chains) {
        const nodes = chain.nodes;
        for (let s = 0; s < nodes.length - 1; s++) {
          _p1.set(nodes[s].x, nodes[s].y, nodes[s].z);
          _p2.set(nodes[s + 1].x, nodes[s + 1].y, nodes[s + 1].z);
          for (let sub = 0; sub < 2; sub++) {
            if (instanceIdx >= maxLinkInstances) break;
            const t = sub === 0 ? 0.26 : 0.74;
            _mid.lerpVectors(_p1, _p2, t);
            _dir.subVectors(_p2, _p1);
            const len = _dir.length();
            if (len > 0.0001) {
              _dir.divideScalar(len);
              _quat.setFromUnitVectors(_xAxis, _dir);
            } else {
              _quat.identity();
            }
            const twist = ((s * 2 + sub) % 2) * (Math.PI * 0.5);
            _twistQuat.setFromAxisAngle(_xAxis, twist);
            _quat.multiply(_twistQuat);
            _mat.compose(_mid, _quat, _scale);
            chainInstancedMesh.setMatrixAt(instanceIdx, _mat);
            instanceIdx++;
          }
        }
      }
      chainInstancedMesh.count = instanceIdx;
      chainInstancedMesh.instanceMatrix.needsUpdate = true;
      if (instanceIdx > 0) {
        chainInstancedMesh.computeBoundingSphere();
      }
    },
    dispose: () => {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTex) t.dispose();
    },
  };
}

export function getBiomeDefSafe(id: string) {
  return CHAINS_BIOMES.find((b) => b.id === id) ?? CHAINS_BIOMES[0];
}
