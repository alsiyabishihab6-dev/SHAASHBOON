import * as THREE from 'three';
import { getCharacterById } from '../characters/characterRegistry';
import {
  animateRobloxRig3D,
  buildRobloxCharacterRig3D,
  RobloxRig3D,
} from '../fps3d/robloxRig3d';
import { detectSoftwareWebGL } from '../jafarito3d/jafaritoMaterials';
import { FpsDanceId } from '../types';
import {
  BackroomsChaosEventId,
  BackroomsEntityId,
  BackroomsHudSnapshot,
  BackroomsLevelId,
  BackroomsPlayMode,
  BodycamSettings,
  DimensionsDebugEntry,
  DimensionsInventorySlot,
  DimensionsItemId,
  GhostFormId,
  GhostPrankId,
  MonsterAiState,
  PlayerBodyMorphId,
  SecurityCameraFeed,
} from './dimensionsTypes';
import {
  BACKROOMS_ITEMS,
  getLevelSpec,
  getMorphSpec,
  GHOST_FORMS,
  PLAYER_BODY_MORPHS,
  rollWeightedRandomEvent,
} from './dimensionsWorldData';
import {
  animateDimensionMonster3D,
  buildDimensionMonsterMesh3D,
  MONSTER_CODEX,
  MONSTER_COMBAT_SPECS,
  MonsterMeshRig3D,
} from './dimensionsMonsters';
import { dimensionsAudio } from './dimensionsVoiceAudio';
import {
  ARENA_HALF,
  buildDimensionWorld,
  BuiltDimensionWorld,
  InteractiveNode,
  SecurityCamSpec,
  WallBox,
} from './dimensionsWorldBuilder';

export const MAX_INVENTORY_SLOTS = 8;

const GHOST_FORM_KEYS = Object.keys(GHOST_FORMS) as GhostFormId[];
const CHAOS_MORPH_KEYS = (Object.keys(PLAYER_BODY_MORPHS) as PlayerBodyMorphId[]).filter(
  (k) => k !== 'normal'
);

export interface DimensionsRemotePeer {
  uid: string;
  username: string;
  characterId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  dimensionId: BackroomsLevelId;
  moveSpeed?: number;
  crouching?: boolean;
  grounded?: boolean;
  dance?: FpsDanceId;
  morphId?: PlayerBodyMorphId;
  ghostForm?: GhostFormId | null;
}

export interface RemoteMonsterSyncItem {
  id: BackroomsEntityId;
  x: number;
  z: number;
  yaw: number;
  state: MonsterAiState;
}

export interface WorldInteractSyncPayload {
  dimensionId: BackroomsLevelId;
  nodeId: string;
  kind: 'pickup' | 'secret_door';
}

export interface DimensionsEngineOptions {
  mountEl: HTMLElement;
  characterId: string;
  playMode: BackroomsPlayMode;
  teamCount?: number;
  initialDimension: BackroomsLevelId;
  initialInventory: DimensionsInventorySlot[];
  initialMorph?: PlayerBodyMorphId;
  allowChaosMorphs?: boolean;
  highChaosRoom?: boolean;
  initialHp?: number;
  initialBattery?: number;
  initialSanity?: number;
  initialElapsedSec?: number;
  initialCollectedNodeIds?: string[];
  initialUnlockedDoorIds?: string[];
  isRoomHost?: boolean;
  bodycamSettings: BodycamSettings;
  myUid: string;
  onHudUpdate: (hud: BackroomsHudSnapshot) => void;
  onDiscoverDimension: (dim: BackroomsLevelId) => void;
  onEncounterMonster: (m: BackroomsEntityId) => void;
  onShareItemEvent?: (itemId: DimensionsItemId) => void;
  onReviveAllyEvent?: (targetUid: string) => void;
  onGhostPrankEvent?: (prankId: GhostPrankId, pos: { x: number; z: number }) => void;
  onEmitLocalState?: (state: DimensionsRemotePeer) => void;
  onWorldInteractSync?: (payload: WorldInteractSyncPayload) => void;
  onEmitMonstersSync?: (monsters: RemoteMonsterSyncItem[]) => void;
  onDimensionChangeSync?: (dimId: BackroomsLevelId) => void;
}

interface MonsterRuntime {
  id: BackroomsEntityId;
  rig: MonsterMeshRig3D;
  x: number;
  z: number;
  yaw: number;
  patrolAnchorX: number;
  patrolAnchorZ: number;
  patrolTargetX: number;
  patrolTargetZ: number;
  state: MonsterAiState;
  stateTimer: number;
  lureTimer: number;
  aggroBuild: number;
  investigatePos: THREE.Vector3 | null;
  investigateTimer: number;
  audioCueCooldown: number;
  stuckCheckPos: THREE.Vector2;
  stuckTimer: number;
  didAttackStrike: boolean;
}

function buildGhostVisual3D(formId: GhostFormId): { root: THREE.Group; dispose: () => void } {
  const spec = GHOST_FORMS[formId] ?? GHOST_FORMS.mini_ghost;
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.primaryHex),
    emissive: new THREE.Color(spec.primaryHex),
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.78,
    roughness: 0.35,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.eyeHex),
    emissive: new THREE.Color(spec.eyeHex),
    emissiveIntensity: 1.2,
  });
  mats.push(bodyMat, eyeMat);

  if (formId === 'cursed_banana') {
    const g = new THREE.BoxGeometry(0.38, 1.15, 0.38);
    geos.push(g);
    const b = new THREE.Mesh(g, bodyMat);
    b.position.y = 1.1;
    b.rotation.z = 0.18;
    root.add(b);
  } else if (formId === 'creepy_eyeball') {
    const g = new THREE.SphereGeometry(0.48, 16, 14);
    const ig = new THREE.SphereGeometry(0.22, 12, 10);
    geos.push(g, ig);
    const orb = new THREE.Mesh(g, bodyMat);
    orb.position.y = 1.25;
    const iris = new THREE.Mesh(ig, eyeMat);
    iris.position.set(0, 1.25, 0.34);
    root.add(orb, iris);
  } else if (formId === 'floating_duck') {
    const g = new THREE.BoxGeometry(0.56, 0.44, 0.68);
    const bg = new THREE.BoxGeometry(0.28, 0.14, 0.28);
    geos.push(g, bg);
    const torso = new THREE.Mesh(g, bodyMat);
    torso.position.y = 1.1;
    const beak = new THREE.Mesh(bg, eyeMat);
    beak.position.set(0, 1.16, 0.42);
    root.add(torso, beak);
  } else if (formId === 'haunted_toast') {
    const g = new THREE.BoxGeometry(0.75, 0.85, 0.2);
    geos.push(g);
    const slice = new THREE.Mesh(g, bodyMat);
    slice.position.y = 1.2;
    root.add(slice);
  } else {
    // mini_ghost & giant_ghost
    const g = new THREE.CapsuleGeometry(0.34, 0.68, 6, 12);
    geos.push(g);
    const sheet = new THREE.Mesh(g, bodyMat);
    sheet.position.y = 1.15;
    root.add(sheet);
  }

  if (formId !== 'creepy_eyeball') {
    const eg = new THREE.BoxGeometry(0.11, 0.11, 0.08);
    geos.push(eg);
    const e1 = new THREE.Mesh(eg, eyeMat);
    e1.position.set(-0.14, 1.32, 0.32);
    const e2 = e1.clone();
    e2.position.x = 0.14;
    root.add(e1, e2);
  }

  root.scale.setScalar(spec.scale);
  return {
    root,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();

export class DimensionsEngine {
  private mountEl: HTMLElement;
  private opts: DimensionsEngineOptions;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private playerCamera!: THREE.PerspectiveCamera;
  private cctvCamera!: THREE.PerspectiveCamera;
  private envTex: THREE.Texture | null = null;
  private isSoftwareGl = false;

  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private flashlight!: THREE.SpotLight;
  private flashlightTarget!: THREE.Object3D;

  private worldGroup = new THREE.Group();
  private builtWorld: BuiltDimensionWorld | null = null;

  // Local player has 0% self-body mesh (True Bodycam POV). Remote players render full Minecraft voxel rigs OR Ghost forms!
  private remoteRigs = new Map<
    string,
    {
      data: DimensionsRemotePeer;
      rig: RobloxRig3D;
      ghostVisual: { formId: GhostFormId; root: THREE.Group; dispose: () => void } | null;
      smoothPos: THREE.Vector3;
      characterId: string;
    }
  >();

  // Player Physics, Comedy Morph & Ghost State
  private playerPos = new THREE.Vector3(0, 0, 21);
  private playerVelY = 0;
  private knockVelX = 0;
  private knockVelZ = 0;
  private currentMoveSpeed = 0;
  private yaw = 0;
  private pitch = 0;
  private rollLean = 0;
  private grounded = true;
  private landingDip = 0;
  private bobTimer = 0;
  private footstepCooldown = 0;
  private localDance: FpsDanceId = 'none';

  private hp = 100;
  private maxHp = 100;
  private stamina = 100;
  private sanity = 100;
  private battery = 100;
  private flashlightOn = true;
  private isCrouching = false;
  private isHiding = false;
  private hidingPos = new THREE.Vector3();

  private isGhost = false;
  private ghostForm: GhostFormId | null = null;
  private ghostCooldowns: Record<GhostPrankId, number> = {
    mimic_entity: 0,
    fake_footsteps: 0,
    boo_scare: 0,
    flicker_lights: 0,
  };
  private soloReviveCooldown = 0;

  private activeMorph: PlayerBodyMorphId = 'normal';
  private allowChaosMorphs = true;
  private slipCooldown = 0;
  private slipSpinTimer = 0;
  private bumpCooldown = 0;
  private shakeIntensity = 0;
  private hitFlash = 0;
  private invulnerableSec = 0;
  private flickerTimer = 0;

  // Backrooms Level Exploration & Chaos Event State (ZERO Quests/Missions)
  private playMode: BackroomsPlayMode;
  private dimensionId: BackroomsLevelId;
  private levelsVisitedRun = 1;
  private collectedNodeIds = new Set<string>();
  private unlockedDoorIds = new Set<string>();
  private activeEvent: { id: BackroomsChaosEventId; titleAr: string; remainingSec: number } | null = null;
  private lastEventId: BackroomsChaosEventId | null = null;
  private nextEventCooldown = 20;
  private elapsedSec = 0;
  private heartbeatCooldown = 0;
  private securityCamOpen = false;
  private selectedCamIndex = 0;
  private subtitleText: string | null = null;
  private subtitleTimer = 0;
  private activeHumorToast: string | null = null;
  private humorToastTimer = 0;

  // Inventory & Throwables
  private inventory: DimensionsInventorySlot[] = [];
  private selectedSlot = 0;
  private carriedProp: InteractiveNode | null = null;
  private decoyTarget: { pos: THREE.Vector3; timer: number } | null = null;
  private glowSticks: Array<{ mesh: THREE.Mesh; light: THREE.PointLight; pos: THREE.Vector3; timer: number }> = [];

  // World Spatial Elements
  private walls: WallBox[] = [];
  private nodes: InteractiveNode[] = [];
  private monsters: MonsterRuntime[] = [];
  private cams: SecurityCamSpec[] = [];

  // Input State
  private keys = new Set<string>();
  private pointerLocked = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprinting = false;
  private draggingLook = false;
  private activeDragPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private bodycamSettings: BodycamSettings;
  private isRoomHost: boolean;
  private disposed = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private hudTimer = 0;
  private netEmitTimer = 0;
  private monsterSyncTimer = 0;
  private micSampleTimer = 0;
  private currentMicLevel = 0;
  private fpsSamples = 0;
  private fpsWindowStart = 0;
  private currentFps = 60;
  private debugLogs: DimensionsDebugEntry[] = [];

  private paused = false;

  constructor(opts: DimensionsEngineOptions) {
    this.mountEl = opts.mountEl;
    this.opts = opts;
    this.playMode = opts.playMode;
    this.dimensionId = opts.initialDimension;
    this.inventory = opts.initialInventory.map((s) => ({ ...s })).slice(0, MAX_INVENTORY_SLOTS);
    this.activeMorph = opts.initialMorph ?? 'normal';
    this.allowChaosMorphs = opts.allowChaosMorphs !== false;
    this.hp = opts.initialHp ?? 100;
    this.battery = opts.initialBattery ?? 100;
    this.sanity = opts.initialSanity ?? 100;
    this.elapsedSec = opts.initialElapsedSec ?? 0;
    this.isRoomHost = opts.isRoomHost ?? true;
    for (const id of opts.initialCollectedNodeIds ?? []) this.collectedNodeIds.add(id);
    for (const id of opts.initialUnlockedDoorIds ?? []) this.unlockedDoorIds.add(id);
    this.bodycamSettings = {
      ...opts.bodycamSettings,
      mouseSensitivity: opts.bodycamSettings.mouseSensitivity ?? 1.0,
      shakeIntensityScale: opts.bodycamSettings.shakeIntensityScale ?? 1.0,
      graphicsQuality: opts.bodycamSettings.graphicsQuality ?? 'medium',
      shadowsEnabled: opts.bodycamSettings.shadowsEnabled ?? false,
      particlesEnabled: opts.bodycamSettings.particlesEnabled ?? false,
      debugLogsEnabled: opts.bodycamSettings.debugLogsEnabled ?? false,
    };

    this.initScene();
    this.loadDimension(this.dimensionId, true);
    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.fpsWindowStart = this.lastFrameMs;
    this.exposeDiagnostics();
    this.loop(this.lastFrameMs);
  }

  private logDiag(cat: DimensionsDebugEntry['cat'], msg: string): void {
    const now = new Date();
    const ts = `${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    this.debugLogs.unshift({ ts, cat, msg });
    if (this.debugLogs.length > 40) this.debugLogs.length = 40;
  }

  private exposeDiagnostics(): void {
    if (typeof window === 'undefined') return;
    (window as unknown as Record<string, unknown>).__DIMENSIONS_DEBUG__ = {
      getState: () => ({
        dimensionId: this.dimensionId,
        playMode: this.playMode,
        playerPos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        cameraPos: {
          x: this.playerCamera.position.x,
          y: this.playerCamera.position.y,
          z: this.playerCamera.position.z,
        },
        hp: this.hp,
        sanity: this.sanity,
        isGhost: this.isGhost,
        ghostForm: this.ghostForm,
        activeMorph: this.activeMorph,
        activeEmote: this.localDance,
        hasSelfBodyVisible: false,
        inventory: this.inventory,
        remoteCount: this.remoteRigs.size,
        monsters: this.monsters.map((m) => ({
          id: m.id,
          x: Number(m.x.toFixed(2)),
          z: Number(m.z.toFixed(2)),
          state: m.state,
          walkable: this.builtWorld?.navGrid.isWalkable(m.x, m.z, 0) ?? true,
        })),
        fps: this.currentFps,
      }),
      loadDimension: (dim: BackroomsLevelId) => this.loadDimension(dim, false),
      setBodyMorph: (m: PlayerBodyMorphId) => this.setBodyMorph(m),
      triggerEmote: (d: FpsDanceId) => this.triggerEmote(d),
      forceGhostTest: () => this.enterGhostMode(),
      reviveFromGhost: () => this.reviveFromGhost('اختبار الإحياء'),
      triggerGhostPrank: (p: GhostPrankId) => this.triggerGhostPrank(p),
      applyRemotePlayers: (peers: DimensionsRemotePeer[]) => this.applyRemotePlayers(peers),
      forceMonsterAttackTest: () => {
        if (this.monsters[0]) {
          this.monsters[0].x = this.playerPos.x + 1.2;
          this.monsters[0].z = this.playerPos.z;
          this.monsters[0].state = 'windup';
          this.monsters[0].stateTimer = 0.05;
          this.monsters[0].didAttackStrike = false;
        }
      },
    };
  }

  private isPortraitRotated(): boolean {
    return typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(200, this.mountEl.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.applyQualityToRenderer();
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';

    this.scene = new THREE.Scene();

    this.playerCamera = new THREE.PerspectiveCamera(this.bodycamSettings.fov, w / h, 0.08, 140);
    this.cctvCamera = new THREE.PerspectiveCamera(84, w / h, 0.1, 140);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.55);
    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 0.7);
    this.dirLight.position.set(16, 26, 14);
    this.dirLight.castShadow = this.renderer.shadowMap.enabled;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 75;
    this.dirLight.shadow.camera.left = -28;
    this.dirLight.shadow.camera.right = 28;
    this.dirLight.shadow.camera.top = 28;
    this.dirLight.shadow.camera.bottom = -28;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.ambientLight, this.hemiLight, this.dirLight);

    this.flashlight = new THREE.SpotLight(0xfffbeb, 6.2, 38, Math.PI * 0.25, 0.48, 1.3);
    this.flashlight.castShadow = this.renderer.shadowMap.enabled;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.bias = -0.0004;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.scene.add(this.worldGroup);
    this.logDiag('cam', 'True Bodycam initialized (0% local self-body mesh rendered)');
  }

  private applyQualityToRenderer(): void {
    const q = this.bodycamSettings.graphicsQuality ?? 'medium';
    const dpr = window.devicePixelRatio || 1;
    const cap = q === 'low' ? 1.0 : q === 'medium' ? 1.25 : 1.5;
    this.renderer.setPixelRatio(Math.min(dpr, this.isSoftwareGl ? 1 : cap));
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && q !== 'low' && this.bodycamSettings.shadowsEnabled === true;
    if (this.flashlight) this.flashlight.castShadow = this.renderer.shadowMap.enabled;
    if (this.dirLight) this.dirLight.castShadow = this.renderer.shadowMap.enabled;
  }

  private clearWorld(): void {
    this.carriedProp = null;
    for (const g of this.glowSticks) {
      this.worldGroup.remove(g.mesh, g.light);
      g.mesh.geometry.dispose();
      (g.mesh.material as THREE.Material).dispose();
    }
    this.glowSticks = [];

    for (const m of this.monsters) {
      this.worldGroup.remove(m.rig.root);
      m.rig.dispose();
    }
    this.monsters = [];
    this.nodes = [];
    this.walls = [];
    this.cams = [];

    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    if (this.builtWorld) {
      this.builtWorld.dispose();
      this.builtWorld = null;
    }
  }

  public loadDimension(dimId: BackroomsLevelId, silent = false): void {
    this.clearWorld();
    if (!silent && dimId !== this.dimensionId) {
      this.levelsVisitedRun += 1;
    }
    this.dimensionId = dimId;
    const spec = getLevelSpec(dimId);

    this.scene.background = new THREE.Color(spec.fogHex);
    this.scene.fog = new THREE.FogExp2(spec.fogHex, spec.fogDensity * 0.78);
    this.ambientLight.color.set(spec.ambientHex);
    this.ambientLight.intensity = spec.ambientIntensity;
    if (spec.isDarkDefault && !this.flashlightOn && this.battery > 0) {
      this.flashlightOn = true;
    }

    dimensionsAudio.startAmbient(dimId);
    this.opts.onDiscoverDimension(dimId);

    // Revive ghosts cleanly on entering next level or Safe Manila Room!
    if (this.isGhost) {
      this.reviveFromGhost(spec.isSafeSanctuary ? 'ملاذ غرفة مانيلا الآمن' : `الانتقال إلى ${spec.levelCode}`);
    }
    if (spec.isSafeSanctuary) {
      this.sanity = Math.min(100, this.sanity + 45);
      this.hp = Math.min(this.maxHp, this.hp + 30);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() ?? 4;
    const built = buildDimensionWorld({
      worldGroup: this.worldGroup,
      dimId,
      playMode: this.playMode,
      teamCount: Math.max(1, 1 + this.remoteRigs.size),
      maxAnisotropy: maxAniso,
      isSoftwareGl: this.isSoftwareGl,
      shadowsEnabled: this.bodycamSettings.shadowsEnabled === true,
      particlesEnabled: this.bodycamSettings.particlesEnabled === true,
    });
    this.builtWorld = built;
    this.walls = built.walls;
    this.nodes = built.nodes;
    this.cams = built.cams;

    for (const n of this.nodes) {
      if (this.collectedNodeIds.has(n.id)) {
        n.collected = true;
        n.mesh.visible = false;
      }
      if (n.kind === 'secret_door' && this.unlockedDoorIds.has(n.id)) {
        this.openDoorNode(n, true);
      }
    }

    for (let i = 0; i < built.monsterSpawns.length; i += 1) {
      const sp = built.monsterSpawns[i];
      const rig = buildDimensionMonsterMesh3D(sp.id);
      rig.root.position.set(sp.x, 0, sp.z);
      this.worldGroup.add(rig.root);
      const patrolTgt = this.pickPatrolPoint(sp.x, sp.z);
      this.monsters.push({
        id: sp.id,
        rig,
        x: sp.x,
        z: sp.z,
        yaw: i * 1.4,
        patrolAnchorX: sp.x,
        patrolAnchorZ: sp.z,
        patrolTargetX: patrolTgt.x,
        patrolTargetZ: patrolTgt.z,
        state: 'patrol',
        stateTimer: 0,
        lureTimer: 0,
        aggroBuild: 0,
        investigatePos: null,
        investigateTimer: 0,
        audioCueCooldown: 1 + i * 0.7,
        stuckCheckPos: new THREE.Vector2(sp.x, sp.z),
        stuckTimer: 0,
        didAttackStrike: false,
      });
    }

    this.playerPos.copy(built.playerSpawn);
    this.playerVelY = 0;
    this.isHiding = false;
    this.logDiag('world', `Loaded ${spec.levelCode} (${this.monsters.length} entities, ${this.nodes.length} nodes)`);

    if (!silent) {
      dimensionsAudio.playStaticBurst();
      this.showSubtitle(`${spec.levelCode} · ${spec.nameAr} — ${spec.shaashboonTwistAr}`, 6.0);
    }
    this.pushHud(true);
  }

  private pickPatrolPoint(ax: number, az: number): { x: number; z: number } {
    if (!this.builtWorld) return { x: ax, z: az };
    for (let tries = 0; tries < 14; tries += 1) {
      const ang = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 10;
      const tx = THREE.MathUtils.clamp(ax + Math.cos(ang) * r, -ARENA_HALF + 2.5, ARENA_HALF - 2.5);
      const tz = THREE.MathUtils.clamp(az + Math.sin(ang) * r, -ARENA_HALF + 2.5, ARENA_HALF - 2.5);
      if (this.builtWorld.navGrid.isWalkable(tx, tz, 0)) {
        return { x: tx, z: tz };
      }
    }
    return { x: ax, z: az };
  }

  private openDoorNode(node: InteractiveNode, silent = false): void {
    node.collected = true;
    node.mesh.visible = false;
    if (node.wallRef) node.wallRef.height = -1;
    this.builtWorld?.navGrid.clearBox(node.x, node.z, 1.8, 3.0);
    this.unlockedDoorIds.add(node.id);
    if (!silent) dimensionsAudio.playDoorOpen();
  }

  public showSubtitle(text: string, duration = 4.2): void {
    if (!this.bodycamSettings.subtitlesEnabled) return;
    this.subtitleText = text;
    this.subtitleTimer = duration;
  }

  private showHumorToast(text: string): void {
    this.activeHumorToast = text;
    this.humorToastTimer = 4.5;
  }

  // ===================== BODY MORPHS, EMOTES & GHOST PRANKS =====================

  public setBodyMorph(morphId: PlayerBodyMorphId): void {
    this.activeMorph = morphId;
    const spec = getMorphSpec(morphId);
    dimensionsAudio.playSlipBoing();
    this.showHumorToast(`تشوّه كوميدي: ${spec.nameAr}!`);
    this.logDiag('comedy', `Morph applied: ${morphId}`);
    this.pushHud(true);
  }

  public triggerEmote(emote: FpsDanceId): void {
    this.localDance = this.localDance === emote ? 'none' : emote;
    if (this.localDance !== 'none') {
      this.showSubtitle('تؤدي حركة/رقصة أمام الفريق!', 2.2);
    }
    this.pushHud(true);
  }

  public triggerQuickDance(): void {
    this.triggerEmote('scuba_dance');
  }

  public enterGhostMode(): void {
    if (this.isGhost) return;
    this.isGhost = true;
    this.isHiding = false;
    this.carriedProp = null;
    this.hp = 0;
    this.ghostForm = GHOST_FORM_KEYS[Math.floor(Math.random() * GHOST_FORM_KEYS.length)];
    this.soloReviveCooldown = 3.5;
    dimensionsAudio.playGhostBoo();
    const gf = GHOST_FORMS[this.ghostForm];
    this.showHumorToast(`تحوّلت إلى شبح (${gf.nameAr})! أزعج أصدقاءك بالمقالب أو انتظر الانتقال!`);
    this.logDiag('ghost', `Player entered Ghost Mode as ${this.ghostForm}`);
    this.pushHud(true);
  }

  public reviveFromGhost(reasonAr = 'عودة للجسد'): void {
    if (!this.isGhost) return;
    this.isGhost = false;
    this.ghostForm = null;
    this.hp = 85;
    this.sanity = 85;
    this.stamina = 100;
    this.invulnerableSec = 2.5;
    dimensionsAudio.playPickup();
    this.showHumorToast(`تمت استعادتك للحياة (${reasonAr})!`);
    this.logDiag('ghost', `Revived from ghost (${reasonAr})`);
    this.pushHud(true);
  }

  public triggerGhostPrank(prankId: GhostPrankId): void {
    if (!this.isGhost) return;
    if (this.ghostCooldowns[prankId] > 0) return;

    this.ghostCooldowns[prankId] = prankId === 'flicker_lights' ? 9 : 5;
    if (prankId === 'mimic_entity') {
      dimensionsAudio.playMonsterCue('bacteria_howler', 2, 0, true);
      this.showHumorToast('مقلب الشبح: قلّدت صرخة Howler بجانب أصدقائك!');
    } else if (prankId === 'fake_footsteps') {
      dimensionsAudio.playGhostFootsteps();
      this.showHumorToast('مقلب الشبح: شغّلت أصوات خطوات مرعبة خلف الفريق!');
    } else if (prankId === 'boo_scare') {
      dimensionsAudio.playGhostBoo();
      this.showHumorToast('BOO!! قفزت أمام الكاميرا بشكل سخيف!');
    } else if (prankId === 'flicker_lights') {
      this.flickerTimer = 3.5;
      dimensionsAudio.playStaticBurst();
      this.showHumorToast('مقلب الشبح: تسببت برعشة في أنوار الفلورسنت!');
    }

    this.opts.onGhostPrankEvent?.(prankId, { x: this.playerPos.x, z: this.playerPos.z });
    this.pushHud(true);
  }

  public receiveRemoteGhostPrank(prankId: GhostPrankId, fromUsername: string, pos: { x: number; z: number }): void {
    const dist = Math.hypot(pos.x - this.playerPos.x, pos.z - this.playerPos.z);
    if (prankId === 'mimic_entity') {
      dimensionsAudio.playMonsterCue('smiler', Math.max(2, dist), 0, true);
      this.showSubtitle(`شبح ${fromUsername} يقلد صوت كيان مرعب قريباً!`, 3.0);
    } else if (prankId === 'fake_footsteps') {
      dimensionsAudio.playGhostFootsteps();
      this.showSubtitle(`خطوات غريبة من مقلب شبح ${fromUsername}…`, 2.6);
    } else if (prankId === 'boo_scare') {
      dimensionsAudio.playGhostBoo();
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
      this.showHumorToast(`${fromUsername} (الشبح): BOO!!`);
    } else if (prankId === 'flicker_lights') {
      this.flickerTimer = 3.5;
      dimensionsAudio.playStaticBurst();
      this.showSubtitle(`أحد الأشباح (${fromUsername}) يعبث بأنوار المستوى!`, 2.8);
    }
  }

  // ===================== ACTIONS & INTERACTIONS =====================

  public interactNearby(): void {
    if (this.isGhost) {
      if (this.playMode === 'solo' && this.soloReviveCooldown <= 0) {
        this.reviveFromGhost('عودة فردية سريعة');
      }
      return;
    }
    if (this.isHiding) {
      this.isHiding = false;
      this.playerPos.copy(this.hidingPos);
      dimensionsAudio.playSwitchClick();
      this.pushHud(true);
      return;
    }

    // Revive teammate ghost in Co-op when within 3.2m
    for (const rp of this.remoteRigs.values()) {
      if (!rp.data.alive && rp.data.dimensionId === this.dimensionId) {
        const d = Math.hypot(this.playerPos.x - rp.data.x, this.playerPos.z - rp.data.z);
        if (d <= 3.2) {
          this.opts.onReviveAllyEvent?.(rp.data.uid);
          dimensionsAudio.playPickup();
          this.showHumorToast(`أعدت شبح ${rp.data.username} للحياة!`);
          this.logDiag('combat', `Revived ally ghost ${rp.data.username}`);
          return;
        }
      }
    }

    const nearest = this.findNearestInteractive();
    if (!nearest) return;

    if (nearest.kind === 'pickup' && nearest.itemId && !nearest.collected) {
      const added = this.addItemToInventory(nearest.itemId, 1);
      if (!added) {
        dimensionsAudio.playStaticBurst();
        this.showHumorToast(`الحقيبة ممتلئة (${MAX_INVENTORY_SLOTS}/${MAX_INVENTORY_SLOTS})! أسقط أو استخدم أداة أولاً.`);
        this.pushHud(true);
        return;
      }
      nearest.collected = true;
      nearest.mesh.visible = false;
      this.collectedNodeIds.add(nearest.id);
      dimensionsAudio.playPickup();
      const def = BACKROOMS_ITEMS[nearest.itemId];
      this.showSubtitle(`التقطت ${def.nameAr}`, 2.4);
      this.opts.onWorldInteractSync?.({
        dimensionId: this.dimensionId,
        nodeId: nearest.id,
        kind: 'pickup',
      });
    } else if (nearest.kind === 'secret_door' && !nearest.collected) {
      const req = nearest.requiredKeycard ?? 'keycard_level';
      if (!this.hasItem(req)) {
        dimensionsAudio.playAlertSting();
        this.showHumorToast(`هذا الباب مقفل! يتطلب ${BACKROOMS_ITEMS[req].nameAr}.`);
        this.pushHud(true);
        return;
      }
      this.openDoorNode(nearest, false);
      this.showHumorToast('فُتحت غرفة إمدادات M.E.G. بنجاح!');
      this.opts.onWorldInteractSync?.({
        dimensionId: this.dimensionId,
        nodeId: nearest.id,
        kind: 'secret_door',
      });
    } else if (nearest.kind === 'locker') {
      this.hidingPos.copy(this.playerPos);
      this.isHiding = true;
      dimensionsAudio.playSwitchClick();
      this.showSubtitle('مختبئ داخل الخزانة — اكتم صوتك!', 2.6);
    } else if (nearest.kind === 'duck_prop') {
      dimensionsAudio.playDuckHonk();
      this.decoyTarget = { pos: new THREE.Vector3(nearest.x, 0, nearest.z), timer: 7.0 };
      this.showHumorToast('ضغطت البطة! كواك صاخب يجذب الكيانات نحوها الآن!');
    } else if (nearest.kind === 'prop') {
      if (!this.carriedProp) {
        this.carriedProp = nearest;
        dimensionsAudio.playPickup();
        this.showHumorToast('تحمل صندوق M.E.G.! اضغط [G] لقذفه على أي كيان.');
      }
    } else if (nearest.kind === 'false_gag_door') {
      dimensionsAudio.playDuckHonk();
      this.showHumorToast('مقلب Backrooms: هذا الباب مرسوم بالطلاء فقط! جرب المخارج الحقيقية.');
    } else if (nearest.kind === 'transition' && nearest.transitionTarget) {
      if (nearest.requiredKeycard && !this.hasItem(nearest.requiredKeycard)) {
        dimensionsAudio.playAlertSting();
        this.showHumorToast(`هذا المخرج مقفل! يتطلب ${BACKROOMS_ITEMS[nearest.requiredKeycard].nameAr}.`);
        this.pushHud(true);
        return;
      }
      dimensionsAudio.playDoorOpen();
      const targetDim = nearest.transitionTarget;
      this.opts.onDimensionChangeSync?.(targetDim);
      this.loadDimension(targetDim, false);
    }
    this.pushHud(true);
  }

  public applyWorldInteractSync(payload: WorldInteractSyncPayload): void {
    this.collectedNodeIds.add(payload.nodeId);
    if (payload.kind === 'secret_door') this.unlockedDoorIds.add(payload.nodeId);
    if (payload.dimensionId !== this.dimensionId) return;
    const node = this.nodes.find((n) => n.id === payload.nodeId);
    if (payload.kind === 'pickup' && node && !node.collected) {
      node.collected = true;
      node.mesh.visible = false;
    } else if (payload.kind === 'secret_door' && node && !node.collected) {
      this.openDoorNode(node, false);
      this.showHumorToast('فتح أحد زملائك غرفة إمداد M.E.G.!');
    }
    this.pushHud(true);
  }

  public applyRemoteMonsters(list: RemoteMonsterSyncItem[]): void {
    if (this.isRoomHost) return;
    for (let i = 0; i < Math.min(list.length, this.monsters.length); i += 1) {
      const inc = list[i];
      const m = this.monsters[i];
      if (!inc || !m) continue;
      m.x = THREE.MathUtils.lerp(m.x, inc.x, 0.45);
      m.z = THREE.MathUtils.lerp(m.z, inc.z, 0.45);
      m.yaw = inc.yaw;
      m.state = inc.state;
      m.rig.root.position.set(m.x, 0, m.z);
      m.rig.root.rotation.y = m.yaw;
    }
  }

  public addItemToInventory(id: DimensionsItemId, count = 1): boolean {
    const existing = this.inventory.find((s) => s.id === id);
    if (existing) {
      const maxStack = BACKROOMS_ITEMS[id].consumable ? 5 : 2;
      if (existing.count >= maxStack) return false;
      existing.count = Math.min(maxStack, existing.count + count);
      return true;
    }
    if (this.inventory.length >= MAX_INVENTORY_SLOTS) return false;
    this.inventory.push({ id, count });
    return true;
  }

  public hasItem(id: DimensionsItemId): boolean {
    return this.inventory.some((s) => s.id === id && s.count > 0);
  }

  public selectInventorySlot(index: number): void {
    if (index >= 0 && index < this.inventory.length) {
      this.selectedSlot = index;
      this.pushHud(true);
    }
  }

  public dropSelectedItem(): void {
    if (this.isGhost || !this.builtWorld) return;
    const slot = this.inventory[this.selectedSlot];
    if (!slot || slot.count <= 0) return;

    const dropId = slot.id;
    slot.count -= 1;
    if (slot.count <= 0) {
      this.inventory.splice(this.selectedSlot, 1);
      this.selectedSlot = Math.max(0, Math.min(this.selectedSlot, this.inventory.length - 1));
    }

    const dx = THREE.MathUtils.clamp(this.playerPos.x - Math.sin(this.yaw) * 1.4, -ARENA_HALF + 2, ARENA_HALF - 2);
    const dz = THREE.MathUtils.clamp(this.playerPos.z - Math.cos(this.yaw) * 1.4, -ARENA_HALF + 2, ARENA_HALF - 2);
    this.spawnWorldDrop(dropId, dx, dz);
    dimensionsAudio.playPickup();
    this.pushHud(true);
  }

  private spawnWorldDrop(itemId: DimensionsItemId, x: number, z: number): void {
    const def = BACKROOMS_ITEMS[itemId];
    const geo = new THREE.BoxGeometry(0.45, 0.4, 0.45);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.accentHex),
      emissive: new THREE.Color(def.accentHex),
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    this.builtWorld?.geos.push(geo);
    this.builtWorld?.mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.52, z);
    this.worldGroup.add(mesh);
    this.nodes.push({
      id: `drop_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      kind: 'pickup',
      itemId,
      mesh,
      x,
      y: 0.52,
      z,
      radius: 2.2,
      labelAr: `[E] استعادة ${def.nameAr}`,
    });
  }

  public useSelectedItem(): void {
    if (this.isGhost) return;
    if (this.carriedProp) {
      this.throwCarriedProp();
      return;
    }
    const slot = this.inventory[this.selectedSlot];
    if (!slot || slot.count <= 0) return;
    const def = BACKROOMS_ITEMS[slot.id];

    if (slot.id === 'almond_water') {
      this.hp = Math.min(this.maxHp, this.hp + 35);
      this.sanity = Math.min(100, this.sanity + 45);
      this.stamina = Math.min(100, this.stamina + 40);
      dimensionsAudio.playPickup();
      this.showHumorToast('شربت ماء اللوز! ارتفع الاتزان العقلي +45 والطاقة!');
      slot.count -= 1;
    } else if (slot.id === 'medkit') {
      if (this.hp >= this.maxHp) {
        this.showSubtitle('صحتك مكتملة بالفعل!', 2.0);
        return;
      }
      this.hp = Math.min(this.maxHp, this.hp + 55);
      dimensionsAudio.playPickup();
      slot.count -= 1;
    } else if (slot.id === 'royal_ration') {
      this.hp = Math.min(this.maxHp, this.hp + 30);
      this.sanity = Math.min(100, this.sanity + 40);
      this.stamina = 100;
      dimensionsAudio.playPickup();
      this.showHumorToast('طعام ملكي لذيذ! شفاء واستعادة اتزان!');
      slot.count -= 1;
    } else if (slot.id === 'battery_pack') {
      this.battery = Math.min(100, this.battery + 60);
      dimensionsAudio.playSwitchClick();
      slot.count -= 1;
    } else if (slot.id === 'glowstick') {
      const gx = THREE.MathUtils.clamp(this.playerPos.x - Math.sin(this.yaw) * 3.5, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);
      const gz = THREE.MathUtils.clamp(this.playerPos.z - Math.cos(this.yaw) * 3.5, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: 0xa3e635, emissive: 0xa3e635, emissiveIntensity: 1.8 })
      );
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set(gx, 0.14, gz);
      const light = new THREE.PointLight(0xa3e635, 3.8, 12, 1.5);
      light.position.set(gx, 0.5, gz);
      this.worldGroup.add(mesh, light);
      this.glowSticks.push({ mesh, light, pos: new THREE.Vector3(gx, 0, gz), timer: 25 });
      dimensionsAudio.playSwitchClick();
      this.showHumorToast('رميت عصا مضيئة! تضيء المكان وتجذب Deathmoth وتخيف Smilers!');
      slot.count -= 1;
    } else if (slot.id === 'signal_flare') {
      dimensionsAudio.playStaticBurst();
      let stunned = 0;
      for (const m of this.monsters) {
        if (Math.hypot(m.x - this.playerPos.x, m.z - this.playerPos.z) < 16) {
          m.state = 'stunned';
          m.stateTimer = 6.0;
          stunned += 1;
        }
      }
      this.showHumorToast(`قنبلة ضوئية! تم إبهار ${stunned} كيانات لمدة 6 ثوانٍ!`);
      slot.count -= 1;
    } else if (slot.id === 'decoy_duck') {
      const targetPos = new THREE.Vector3(
        THREE.MathUtils.clamp(this.playerPos.x - Math.sin(this.yaw) * 8, -ARENA_HALF + 2, ARENA_HALF - 2),
        0,
        THREE.MathUtils.clamp(this.playerPos.z - Math.cos(this.yaw) * 8, -ARENA_HALF + 2, ARENA_HALF - 2)
      );
      this.decoyTarget = { pos: targetPos, timer: 9.0 };
      dimensionsAudio.playDuckHonk();
      this.showHumorToast('رميت بطة فخ! كل الكيانات الحساسة للصوت تلاحقها الآن!');
      slot.count -= 1;
    } else if (slot.id === 'liquid_pain_gag') {
      const pick = CHAOS_MORPH_KEYS[Math.floor(Math.random() * CHAOS_MORPH_KEYS.length)];
      this.setBodyMorph(pick);
      this.playerVelY = 7.5;
      this.grounded = false;
      slot.count -= 1;
    } else if (slot.id === 'gravity_boots') {
      this.slipCooldown = 22;
      dimensionsAudio.playPickup();
      this.showHumorToast('أحذية مضادة للانزلاق مفعّلة 22 ثانية!');
      slot.count -= 1;
    } else if (slot.id === 'meg_radio') {
      let bestDist = Infinity;
      let bestLabel = '';
      for (const n of this.nodes) {
        if (n.kind === 'transition') {
          const d = Math.round(Math.hypot(n.x - this.playerPos.x, n.z - this.playerPos.z));
          if (d < bestDist) {
            bestDist = d;
            bestLabel = n.transitionTarget ? getLevelSpec(n.transitionTarget).levelCode : 'مخرج';
          }
        }
      }
      dimensionsAudio.playSwitchClick();
      this.showSubtitle(
        bestDist < Infinity
          ? `راديو M.E.G.: أقرب مخرج (${bestLabel}) على بعد ${bestDist}م في الأرجاء.`
          : 'راديو M.E.G.: لا توجد إشارة مخرج واضحة هنا.',
        3.5
      );
    } else {
      this.showSubtitle(`${def.nameAr}: ${def.descAr}`, 3.0);
    }

    if (slot.count <= 0) {
      this.inventory.splice(this.selectedSlot, 1);
      this.selectedSlot = Math.max(0, Math.min(this.selectedSlot, this.inventory.length - 1));
    }
    this.pushHud(true);
  }

  public shareSelectedItem(): void {
    const slot = this.inventory[this.selectedSlot];
    if (!slot || slot.count <= 0 || this.playMode === 'solo') return;
    const def = BACKROOMS_ITEMS[slot.id];
    if (!def.shareable) return;
    slot.count -= 1;
    if (slot.count <= 0) {
      this.inventory.splice(this.selectedSlot, 1);
      this.selectedSlot = Math.max(0, Math.min(this.selectedSlot, this.inventory.length - 1));
    }
    this.opts.onShareItemEvent?.(slot.id);
    dimensionsAudio.playPickup();
    this.showHumorToast(`شاركت ${def.nameAr} مع زميلك!`);
    this.pushHud(true);
  }

  public receiveSharedItem(itemId: DimensionsItemId, fromUsername: string): void {
    if (!this.addItemToInventory(itemId, 1)) {
      this.spawnWorldDrop(itemId, this.playerPos.x + 1.0, this.playerPos.z);
    }
    dimensionsAudio.playPickup();
    this.showHumorToast(`أرسل لك ${fromUsername}: ${BACKROOMS_ITEMS[itemId].nameAr}!`);
    this.pushHud(true);
  }

  public triggerRevivedByAlly(byUsername: string): void {
    if (!this.isGhost) return;
    this.reviveFromGhost(`إنعاش من ${byUsername}`);
  }

  public throwCarriedProp(): void {
    if (!this.carriedProp) return;
    const prop = this.carriedProp;
    this.carriedProp = null;
    const tx = THREE.MathUtils.clamp(this.playerPos.x - Math.sin(this.yaw) * 6, -ARENA_HALF + 2, ARENA_HALF - 2);
    const tz = THREE.MathUtils.clamp(this.playerPos.z - Math.cos(this.yaw) * 6, -ARENA_HALF + 2, ARENA_HALF - 2);
    prop.x = tx;
    prop.z = tz;
    prop.mesh.position.set(prop.x, 0.44, prop.z);
    for (const m of this.monsters) {
      if (Math.hypot(m.x - prop.x, m.z - prop.z) < 4.5) {
        m.state = 'tripped';
        m.stateTimer = 4.2;
        dimensionsAudio.playSlipBoing();
        this.showHumorToast(`أسقطت ${MONSTER_CODEX[m.id].nameAr} بالصندوق!`);
      }
    }
    this.pushHud(true);
  }

  public toggleFlashlight(): void {
    if (this.battery <= 0) this.flashlightOn = false;
    else this.flashlightOn = !this.flashlightOn;
    dimensionsAudio.playSwitchClick();
    this.pushHud(true);
  }

  public toggleCrouch(): void {
    this.isCrouching = !this.isCrouching;
    this.pushHud(true);
  }

  public jump(): void {
    if (this.isHiding) return;
    if (this.isGhost) {
      this.playerVelY = 6.2;
      this.grounded = false;
      return;
    }
    if (!this.grounded) return;
    const lowGrav = this.activeEvent?.id === 'low_gravity_glitch';
    this.playerVelY = lowGrav ? 10.6 : 6.9;
    this.grounded = false;
    this.stamina = Math.max(0, this.stamina - 6);
  }

  public toggleSecurityCam(): void {
    this.securityCamOpen = !this.securityCamOpen;
    dimensionsAudio.playStaticBurst();
    this.pushHud(true);
  }

  public selectSecurityCam(idx: number): void {
    if (idx >= 0 && idx < this.cams.length) {
      this.selectedCamIndex = idx;
      dimensionsAudio.playStaticBurst();
      this.pushHud(true);
    }
  }

  public updateBodycamSettings(next: BodycamSettings): void {
    const qualityChanged =
      next.graphicsQuality !== this.bodycamSettings.graphicsQuality ||
      next.shadowsEnabled !== this.bodycamSettings.shadowsEnabled;
    const particleChanged = next.particlesEnabled !== this.bodycamSettings.particlesEnabled;

    this.bodycamSettings = {
      ...next,
      mouseSensitivity: next.mouseSensitivity ?? 1.0,
      shakeIntensityScale: next.shakeIntensityScale ?? 1.0,
      graphicsQuality: next.graphicsQuality ?? 'medium',
      shadowsEnabled: next.shadowsEnabled ?? false,
      particlesEnabled: next.particlesEnabled ?? false,
      debugLogsEnabled: next.debugLogsEnabled ?? false,
    };
    this.playerCamera.fov = next.fov;
    this.playerCamera.updateProjectionMatrix();
    dimensionsAudio.setSpeakerVolume(next.speakerVolume);
    dimensionsAudio.setVoiceMode(next.voiceMode);
    dimensionsAudio.setMicSensitivity(next.micSensitivity);

    if (qualityChanged) this.applyQualityToRenderer();
    if (particleChanged && this.builtWorld?.particles) {
      this.builtWorld.particles.visible = next.particlesEnabled !== false;
    }
  }

  public setTouchMove(x: number, y: number, sprint = false): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
    this.touchSprinting = sprint;
  }

  public applyRemotePlayers(list: DimensionsRemotePeer[]): void {
    const activeIds = new Set(list.map((p) => p.uid));
    for (const [uid, r] of this.remoteRigs.entries()) {
      if (!activeIds.has(uid)) {
        this.scene.remove(r.rig.root);
        if (r.ghostVisual) {
          this.scene.remove(r.ghostVisual.root);
          r.ghostVisual.dispose();
        }
        r.rig.dispose();
        this.remoteRigs.delete(uid);
      }
    }
    for (const rp of list) {
      let existing = this.remoteRigs.get(rp.uid);
      if (existing && existing.characterId !== rp.characterId) {
        this.scene.remove(existing.rig.root);
        if (existing.ghostVisual) {
          this.scene.remove(existing.ghostVisual.root);
          existing.ghostVisual.dispose();
        }
        existing.rig.dispose();
        existing = undefined;
        this.remoteRigs.delete(rp.uid);
      }
      if (!existing) {
        const ch = getCharacterById(rp.characterId);
        const rig = buildRobloxCharacterRig3D(ch, false, 'knife', '#38bdf8');
        for (const child of [...rig.rightArmPivot.children]) {
          if (child instanceof THREE.Group) {
            rig.rightArmPivot.remove(child);
          }
        }
        rig.root.position.set(rp.x, rp.y, rp.z);
        this.scene.add(rig.root);
        existing = {
          data: rp,
          rig,
          ghostVisual: null,
          smoothPos: new THREE.Vector3(rp.x, rp.y, rp.z),
          characterId: rp.characterId,
        };
        this.remoteRigs.set(rp.uid, existing);
      } else {
        existing.data = rp;
      }

      const sameLevel = rp.dimensionId === this.dimensionId;
      const isGhostRemote = !rp.alive && rp.ghostForm;
      existing.rig.root.visible = sameLevel && !isGhostRemote;
      if (isGhostRemote) {
        const gForm = rp.ghostForm!;
        if (!existing.ghostVisual || existing.ghostVisual.formId !== gForm) {
          if (existing.ghostVisual) {
            this.scene.remove(existing.ghostVisual.root);
            existing.ghostVisual.dispose();
          }
          const gv = buildGhostVisual3D(gForm);
          this.scene.add(gv.root);
          existing.ghostVisual = { formId: gForm, ...gv };
        }
        existing.ghostVisual.root.visible = sameLevel;
      } else if (existing.ghostVisual) {
        existing.ghostVisual.root.visible = false;
      }
    }

    dimensionsAudio.ensureVoicePeers(list.map((p) => ({ uid: p.uid, username: p.username })));
  }

  // ===================== MAIN SIMULATION LOOP =====================

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.touchMoveX = 0;
      this.touchMoveY = 0;
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;

    this.fpsSamples += 1;
    if (now - this.fpsWindowStart >= 500) {
      this.currentFps = Math.round((this.fpsSamples * 1000) / Math.max(1, now - this.fpsWindowStart));
      this.fpsSamples = 0;
      this.fpsWindowStart = now;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    if (!this.paused) {
      this.stepSimulation(dt, now * 0.001);
    }
    this.renderFrame(now * 0.001);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      this.pushHud(false);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSimulation(dt: number, tSec: number): void {
    this.elapsedSec += dt;
    const spec = getLevelSpec(this.dimensionId);

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.6);
    if (this.invulnerableSec > 0) this.invulnerableSec = Math.max(0, this.invulnerableSec - dt);
    if (this.flickerTimer > 0) this.flickerTimer = Math.max(0, this.flickerTimer - dt);
    if (this.soloReviveCooldown > 0) this.soloReviveCooldown = Math.max(0, this.soloReviveCooldown - dt);
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.subtitleText = null;
    }
    if (this.humorToastTimer > 0) {
      this.humorToastTimer -= dt;
      if (this.humorToastTimer <= 0) this.activeHumorToast = null;
    }
    (Object.keys(this.ghostCooldowns) as GhostPrankId[]).forEach((k) => {
      if (this.ghostCooldowns[k] > 0) this.ghostCooldowns[k] = Math.max(0, this.ghostCooldowns[k] - dt);
    });

    // Glowsticks decay
    for (let i = this.glowSticks.length - 1; i >= 0; i -= 1) {
      this.glowSticks[i].timer -= dt;
      if (this.glowSticks[i].timer <= 0) {
        const gs = this.glowSticks.splice(i, 1)[0];
        this.worldGroup.remove(gs.mesh, gs.light);
        gs.mesh.geometry.dispose();
        (gs.mesh.material as THREE.Material).dispose();
      }
    }

    // Animate Landmarks & Dust
    if (this.builtWorld) {
      for (const ap of this.builtWorld.animatedProps) {
        if (ap.kind === 'spinY') ap.obj.rotation.y += dt * ap.speed;
        else if (ap.kind === 'spinZ') ap.obj.rotation.z += dt * ap.speed;
        else if (ap.kind === 'bobY' || ap.kind === 'waterShimmer') {
          ap.obj.position.y = ap.baseY + Math.sin(tSec * ap.speed) * (ap.kind === 'bobY' ? 0.25 : 0.02);
        }
      }
      if (this.builtWorld.particles && this.builtWorld.particles.visible) {
        this.builtWorld.particles.rotation.y += dt * 0.03;
      }
    }

    // Fluorescent light flicker modulation
    if (this.flickerTimer > 0) {
      this.ambientLight.intensity = spec.ambientIntensity * (Math.random() > 0.4 ? 0.2 : 1.05);
    } else if (this.activeEvent?.id === 'power_blackout') {
      this.ambientLight.intensity = 0.08;
    } else {
      this.ambientLight.intensity = spec.ambientIntensity;
    }

    // Weighted Non-Repetitive Chaos Event Director
    if (this.activeEvent) {
      this.activeEvent.remainingSec -= dt;
      if (this.activeEvent.remainingSec <= 0) {
        if (this.activeEvent.id === 'comedy_morph_surge' && this.allowChaosMorphs) {
          this.activeMorph = this.opts.initialMorph ?? 'normal';
        }
        this.activeEvent = null;
      }
    } else {
      this.nextEventCooldown -= dt;
      if (this.nextEventCooldown <= 0) {
        this.nextEventCooldown = this.opts.highChaosRoom ? 18 + Math.random() * 12 : 26 + Math.random() * 18;
        this.triggerRandomEvent();
      }
    }

    // Real Mic Loudness Sampling
    this.micSampleTimer += dt;
    if (this.micSampleTimer >= 0.08) {
      this.micSampleTimer = 0;
      this.currentMicLevel = dimensionsAudio.sampleMicLevel();
    }

    // Survival Drain (Battery + Sanity)
    if (!this.isGhost) {
      if (this.flashlightOn) {
        this.battery = Math.max(0, this.battery - dt * 0.48);
        if (this.battery <= 0) this.flashlightOn = false;
      }
      const inDark = !this.flashlightOn && (spec.isDarkDefault || this.activeEvent?.id === 'power_blackout');
      const sanityDrain = spec.isSafeSanctuary ? -3.5 : inDark ? 0.95 : 0.14;
      this.sanity = THREE.MathUtils.clamp(this.sanity - sanityDrain * dt, 0, 100);
      if (this.sanity <= 22) {
        this.heartbeatCooldown -= dt;
        if (this.heartbeatCooldown <= 0) {
          this.heartbeatCooldown = 3.2;
          dimensionsAudio.playHeartbeat();
        }
      }
      if (this.sanity <= 0) {
        this.hp = Math.max(1, this.hp - dt * 1.1);
      }
    }

    this.stepPlayerPhysics(dt);

    // Monsters AI + Combat (Host-authoritative in multiplayer, local in solo)
    if (this.playMode === 'solo' || this.isRoomHost) {
      this.stepMonsters(dt, tSec);
      if (this.playMode !== 'solo' && this.opts.onEmitMonstersSync) {
        this.monsterSyncTimer += dt;
        if (this.monsterSyncTimer >= 0.12) {
          this.monsterSyncTimer = 0;
          this.opts.onEmitMonstersSync(
            this.monsters.map((m) => ({
              id: m.id,
              x: Number(m.x.toFixed(2)),
              z: Number(m.z.toFixed(2)),
              yaw: Number(m.yaw.toFixed(2)),
              state: m.state,
            }))
          );
        }
      }
    } else {
      for (const m of this.monsters) {
        animateDimensionMonster3D(
          m.rig,
          m.id,
          tSec,
          m.state === 'chase' ? MONSTER_CODEX[m.id].chaseSpeed : MONSTER_CODEX[m.id].patrolSpeed,
          m.state,
          dt
        );
      }
    }

    this.stepRemotePlayers(dt, tSec);

    if (this.decoyTarget) {
      this.decoyTarget.timer -= dt;
      if (this.decoyTarget.timer <= 0) this.decoyTarget = null;
    }

    if (this.opts.onEmitLocalState) {
      this.netEmitTimer += dt;
      if (this.netEmitTimer >= 0.065) {
        this.netEmitTimer = 0;
        this.opts.onEmitLocalState({
          uid: this.opts.myUid,
          username: '',
          characterId: this.opts.characterId,
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          hp: Math.round(this.hp),
          alive: !this.isGhost,
          dimensionId: this.dimensionId,
          moveSpeed: this.currentMoveSpeed,
          crouching: this.isCrouching,
          grounded: this.grounded,
          dance: this.localDance,
          morphId: this.activeMorph,
          ghostForm: this.ghostForm,
        });
      }
    }
  }

  private triggerRandomEvent(): void {
    let ev = rollWeightedRandomEvent();
    // Avoid immediate duplicate back-to-back events!
    for (let i = 0; i < 4 && ev.id === this.lastEventId; i += 1) {
      ev = rollWeightedRandomEvent();
    }
    this.lastEventId = ev.id;
    this.activeEvent = { id: ev.id, titleAr: ev.titleAr, remainingSec: ev.durationSec };
    this.showHumorToast(ev.announcementAr);
    this.showSubtitle(ev.announcementAr, 4.5);

    if (ev.id === 'power_blackout') {
      dimensionsAudio.playStaticBurst();
    } else if (ev.id === 'emergency_siren_rush') {
      dimensionsAudio.playAlertSting();
    } else if (ev.id === 'comedy_morph_surge' && this.allowChaosMorphs && !this.isGhost) {
      const pick = CHAOS_MORPH_KEYS[Math.floor(Math.random() * CHAOS_MORPH_KEYS.length)];
      this.setBodyMorph(pick);
    } else if (ev.id === 'entity_brawl_and_dance') {
      dimensionsAudio.playCartoonSlap();
      for (let i = 0; i < this.monsters.length; i += 1) {
        this.monsters[i].state = i % 2 === 0 ? 'dance' : 'brawl';
        this.monsters[i].stateTimer = 10;
      }
    } else if (ev.id === 'banana_peel_storm') {
      dimensionsAudio.playStaticBurst();
    } else if (ev.id === 'ghost_whisper_echo') {
      dimensionsAudio.playGhostFootsteps();
    } else if (ev.id === 'noclip_breach') {
      dimensionsAudio.playStaticBurst();
    }
  }

  private stepPlayerPhysics(dt: number): void {
    if (this.slipCooldown > 0) this.slipCooldown -= dt;
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
    if (this.slipSpinTimer > 0) {
      this.slipSpinTimer -= dt;
      this.yaw += dt * 7.5;
    }
    if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);

    if (this.isHiding) {
      this.currentMoveSpeed = 0;
      return;
    }

    let inX = this.touchMoveX;
    let inZ = this.touchMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ += 1;

    const mag = Math.hypot(inX, inZ);
    if (mag > 1) {
      inX /= mag;
      inZ /= mag;
    }
    if (mag > 0.2 && this.localDance !== 'none') {
      this.localDance = 'none';
    }

    const wantSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprinting) &&
      !this.isCrouching &&
      mag > 0.2 &&
      (this.isGhost || this.stamina > 2);
    if (!this.isGhost) {
      if (wantSprint) this.stamina = Math.max(0, this.stamina - dt * 15);
      else this.stamina = Math.min(100, this.stamina + dt * 11);
    }

    const morphSpec = getMorphSpec(this.activeMorph);
    const levelWaterSlow = getLevelSpec(this.dimensionId).hasWaterFloor && !this.isGhost ? 0.88 : 1.0;
    const baseSpeed = this.isGhost
      ? wantSprint
        ? 8.8
        : 6.2
      : (this.isCrouching ? 3.2 : wantSprint ? 7.6 : 4.9) * morphSpec.speedMult * levelWaterSlow;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwdInput = -inZ;
    const moveWorldX = (fwdInput * -sinY + inX * cosY) * baseSpeed + this.knockVelX;
    const moveWorldZ = (fwdInput * -cosY + inX * -sinY) * baseSpeed + this.knockVelZ;
    this.knockVelX = THREE.MathUtils.lerp(this.knockVelX, 0, Math.min(1, dt * 6));
    this.knockVelZ = THREE.MathUtils.lerp(this.knockVelZ, 0, Math.min(1, dt * 6));

    const rubberBounce = this.activeEvent?.id === 'rubber_physics_bounce';
    const nextX = THREE.MathUtils.clamp(this.playerPos.x + moveWorldX * dt, -ARENA_HALF + 1.1, ARENA_HALF - 1.1);
    if (!this.collidesAt(nextX, this.playerPos.z, this.playerPos.y)) {
      this.playerPos.x = nextX;
    } else if (rubberBounce && Math.abs(moveWorldX) > 4.2 && this.bumpCooldown <= 0) {
      this.bumpCooldown = 0.8;
      this.knockVelX = -Math.sign(moveWorldX) * 7.5;
      this.playerVelY = 4.2;
      this.grounded = false;
      dimensionsAudio.playSlipBoing();
    }

    const nextZ = THREE.MathUtils.clamp(this.playerPos.z + moveWorldZ * dt, -ARENA_HALF + 1.1, ARENA_HALF - 1.1);
    if (!this.collidesAt(this.playerPos.x, nextZ, this.playerPos.y)) {
      this.playerPos.z = nextZ;
    } else if (rubberBounce && Math.abs(moveWorldZ) > 4.2 && this.bumpCooldown <= 0) {
      this.bumpCooldown = 0.8;
      this.knockVelZ = -Math.sign(moveWorldZ) * 7.5;
      this.playerVelY = 4.2;
      this.grounded = false;
      dimensionsAudio.playSlipBoing();
    }

    // Playful player-vs-player bump physics in Multiplayer!
    if (!this.isGhost && this.bumpCooldown <= 0) {
      for (const r of this.remoteRigs.values()) {
        if (!r.data.alive || r.data.dimensionId !== this.dimensionId) continue;
        const bdx = this.playerPos.x - r.data.x;
        const bdz = this.playerPos.z - r.data.z;
        const bd = Math.hypot(bdx, bdz);
        if (bd > 0.05 && bd < 0.85 && (wantSprint || rubberBounce)) {
          this.bumpCooldown = 1.2;
          const force = rubberBounce ? 11.5 : 6.2;
          this.knockVelX = (bdx / bd) * force;
          this.knockVelZ = (bdz / bd) * force;
          this.playerVelY = rubberBounce ? 6.0 : 2.8;
          this.grounded = false;
          dimensionsAudio.playSlipBoing();
          this.showHumorToast(`تصادمت مع ${r.data.username} بشكل طائر!`);
          break;
        }
      }
    }

    // Gravity
    const lowGrav = this.isGhost || this.activeEvent?.id === 'low_gravity_glitch';
    const grav = lowGrav ? 9.5 : 21.0;
    this.playerVelY -= grav * dt;
    this.playerPos.y += this.playerVelY * dt;
    const surfSound = this.builtWorld?.matPack.surfaceSound ?? 'carpet';
    if (this.playerPos.y <= 0) {
      if (!this.grounded && this.playerVelY < -4 && !this.isGhost) {
        this.landingDip = Math.min(0.28, Math.abs(this.playerVelY) * 0.025);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        dimensionsAudio.playFootstep(surfSound);
      }
      this.playerPos.y = 0;
      this.playerVelY = 0;
      this.grounded = true;
    }
    this.landingDip = THREE.MathUtils.lerp(this.landingDip, 0, dt * 10);

    if (this.carriedProp) {
      const cx = this.playerPos.x - sinY * 1.15;
      const cz = this.playerPos.z - cosY * 1.15;
      if (!this.collidesAt(cx, cz, this.playerPos.y)) {
        this.carriedProp.x = cx;
        this.carriedProp.z = cz;
      }
      this.carriedProp.mesh.position.set(this.carriedProp.x, this.playerPos.y + 0.95, this.carriedProp.z);
    }

    const horizSpeed = Math.hypot(moveWorldX, moveWorldZ);
    this.currentMoveSpeed = horizSpeed;
    if (horizSpeed > 0.25 && this.grounded && !this.isGhost) {
      this.bobTimer += dt * (wantSprint ? 13 : 8.5);
      this.footstepCooldown -= dt;
      if (this.footstepCooldown <= 0) {
        this.footstepCooldown = wantSprint ? 0.31 : 0.48;
        dimensionsAudio.playFootstep(surfSound);
      }
    }
    this.rollLean = THREE.MathUtils.lerp(this.rollLean, -inX * 0.032, dt * 9);
  }

  private hasLineOfSight(x1: number, z1: number, x2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.5) return true;
    const steps = Math.ceil(dist / 0.65);
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      for (const w of this.walls) {
        if (w.height > 1.35 && px > w.minX + 0.12 && px < w.maxX - 0.12 && pz > w.minZ + 0.12 && pz < w.maxZ - 0.12) {
          return false;
        }
      }
    }
    return true;
  }

  private stepMonsters(dt: number, tSec: number): void {
    const sirenRush = this.activeEvent?.id === 'emergency_siren_rush';
    const isMovingLoud = this.currentMoveSpeed > 5.8;
    const playerNoiseRadius =
      this.isGhost || this.isHiding || this.isCrouching
        ? 0
        : this.currentMicLevel > 0.4
        ? 25.0
        : isMovingLoud
        ? 16.5
        : this.flashlightOn
        ? 12.5
        : 7.5;

    const rightVecX = Math.cos(this.yaw);
    const rightVecZ = -Math.sin(this.yaw);
    const playerCamFwdX = -Math.sin(this.yaw);
    const playerCamFwdZ = -Math.cos(this.yaw);

    for (let mi = 0; mi < this.monsters.length; mi += 1) {
      const m = this.monsters[mi];
      const prof = MONSTER_CODEX[m.id];
      const combat = MONSTER_COMBAT_SPECS[m.id];

      m.audioCueCooldown -= dt;
      const distToPlayer = Math.hypot(m.x - this.playerPos.x, m.z - this.playerPos.z);
      if (m.audioCueCooldown <= 0 && distToPlayer < 22) {
        m.audioCueCooldown = m.state === 'chase' ? 1.8 : 4.2 + Math.random() * 2;
        const pan =
          distToPlayer > 0.2
            ? ((m.x - this.playerPos.x) * rightVecX + (m.z - this.playerPos.z) * rightVecZ) / distToPlayer
            : 0;
        dimensionsAudio.playMonsterCue(m.id, distToPlayer, pan, false);
      }

      if (m.state === 'stunned' || m.state === 'dance' || m.state === 'tripped' || m.state === 'brawl') {
        m.stateTimer -= dt;
        if (m.stateTimer <= 0) m.state = 'patrol';
        animateDimensionMonster3D(m.rig, m.id, tSec, 0, m.state, dt);
        continue;
      }

      // Instant 1-hit kill on direct touch!
      if (
        distToPlayer <= 1.28 &&
        !this.isHiding &&
        !this.isGhost &&
        this.invulnerableSec <= 0
      ) {
        this.handleMonsterStrike(m, this.maxHp);
        m.state = 'cooldown';
        m.stateTimer = combat.cooldownSec;
        continue;
      }

      // Monster-vs-Monster Slap Fight interaction when colliding!
      let startedBrawl = false;
      for (let oi = mi + 1; oi < this.monsters.length; oi += 1) {
        const other = this.monsters[oi];
        if (
          (other.state === 'patrol' || other.state === 'chase') &&
          Math.hypot(m.x - other.x, m.z - other.z) < 1.35 &&
          Math.random() < dt * 0.45
        ) {
          m.state = 'brawl';
          m.stateTimer = 4.2;
          other.state = 'brawl';
          other.stateTimer = 4.2;
          dimensionsAudio.playCartoonSlap();
          this.showHumorToast(`تضارب ${prof.nameAr} و${MONSTER_CODEX[other.id].nameAr} بالصفعات وسط الممر!`);
          startedBrawl = true;
          break;
        }
      }
      if (startedBrawl) continue;

      if (m.state === 'windup') {
        m.stateTimer -= dt;
        m.yaw = Math.atan2(this.playerPos.x - m.x, this.playerPos.z - m.z);
        m.rig.root.rotation.y = m.yaw;
        animateDimensionMonster3D(m.rig, m.id, tSec, 0, 'windup', dt);

        if (m.stateTimer <= 0 && !m.didAttackStrike) {
          m.didAttackStrike = true;
          const strikeDist = Math.hypot(m.x - this.playerPos.x, m.z - this.playerPos.z);
          if (
            strikeDist <= combat.attackRange + 0.65 &&
            !this.isHiding &&
            !this.isGhost &&
            this.invulnerableSec <= 0
          ) {
            this.handleMonsterStrike(m, this.maxHp);
          }
          m.state = 'cooldown';
          m.stateTimer = combat.cooldownSec;
        }
        continue;
      }

      if (m.state === 'cooldown') {
        m.stateTimer -= dt;
        animateDimensionMonster3D(m.rig, m.id, tSec, 0, 'cooldown', dt);
        if (m.stateTimer <= 0) {
          m.state = 'chase';
          m.didAttackStrike = false;
        }
        continue;
      }

      if (distToPlayer < prof.visionRange + 2) {
        this.opts.onEncounterMonster(m.id);
      }

      // Comedy dance break (especially Partygoer!)
      if (
        (m.id === 'partygoer' || m.id === 'faceling') &&
        m.state === 'patrol' &&
        Math.random() < dt * (m.id === 'partygoer' ? 0.04 : 0.015)
      ) {
        m.state = 'dance';
        m.stateTimer = 4.5;
        continue;
      }

      // Check flashlight / direct stare / glowstick interactions per entity archetype
      const toMonsterX = (m.x - this.playerPos.x) / Math.max(0.01, distToPlayer);
      const toMonsterZ = (m.z - this.playerPos.z) / Math.max(0.01, distToPlayer);
      const playerLookingDot = playerCamFwdX * toMonsterX + playerCamFwdZ * toMonsterZ;
      const playerAimingAtMonster = !this.isGhost && !this.isHiding && playerLookingDot > 0.78 && distToPlayer < 16;

      // 1. Smiler fears direct flashlight beam OR thrown glowsticks!
      if (prof.fearsFlashlight && ((this.flashlightOn && playerAimingAtMonster && this.hasLineOfSight(this.playerPos.x, this.playerPos.z, m.x, m.z)) || this.glowSticks.some((gs) => gs.pos.distanceToSquared(m.rig.root.position) < 22))) {
        m.state = 'stunned';
        m.stateTimer = 2.6;
        if (Math.random() < 0.25) {
          this.showSubtitle('تراجع Smiler من شدة ضوء الكشاف!', 2.2);
        }
        continue;
      }

      let seesPlayer = false;
      if (!this.isHiding && !this.isGhost && distToPlayer <= prof.visionRange) {
        const dirToPlayerX = (this.playerPos.x - m.x) / Math.max(0.01, distToPlayer);
        const dirToPlayerZ = (this.playerPos.z - m.z) / Math.max(0.01, distToPlayer);
        const fwdX = Math.sin(m.yaw);
        const fwdZ = Math.cos(m.yaw);
        const dot = fwdX * dirToPlayerX + fwdZ * dirToPlayerZ;
        if (dot >= combat.fovCos || distToPlayer < 3.4) {
          seesPlayer = this.hasLineOfSight(m.x, m.z, this.playerPos.x, this.playerPos.z);
        }
      }

      const hearsPlayer =
        !this.isHiding &&
        !this.isGhost &&
        (distToPlayer <= Math.min(prof.hearingRange, playerNoiseRadius) ||
          (prof.sensitiveToMic && this.currentMicLevel > 0.28 && distToPlayer <= prof.hearingRange));

      let goalX = m.patrolTargetX;
      let goalZ = m.patrolTargetZ;
      let moveSpd = prof.patrolSpeed * (sirenRush ? 1.2 : 1);

      // Deathmoth attraction to nearest thrown glowstick!
      const nearbyGlowstick =
        m.id === 'deathmoth'
          ? this.glowSticks.find((gs) => Math.hypot(gs.pos.x - m.x, gs.pos.z - m.z) < 16)
          : undefined;

      if (this.decoyTarget) {
        m.state = 'chase';
        goalX = this.decoyTarget.pos.x;
        goalZ = this.decoyTarget.pos.z;
        moveSpd = prof.chaseSpeed * 0.92;
      } else if (nearbyGlowstick) {
        m.state = 'investigate';
        goalX = nearbyGlowstick.pos.x;
        goalZ = nearbyGlowstick.pos.z;
        moveSpd = prof.patrolSpeed * 1.4;
      } else if (seesPlayer || hearsPlayer) {
        // Archetype-specific AI flavors!
        if (prof.archetype === 'neutral_snap' && distToPlayer > 3.6 && !(this.flashlightOn && playerAimingAtMonster)) {
          // Faceling stays calm unless crowded or blinded!
          m.state = 'patrol';
        } else if (prof.archetype === 'deceptive_lure' && distToPlayer > 7.5 && m.lureTimer <= 0) {
          // Partygoer lures by dancing/waving warmly from afar before sudden ambush!
          m.state = 'lure';
          moveSpd = 0;
          m.yaw = Math.atan2(this.playerPos.x - m.x, this.playerPos.z - m.z);
          if (Math.random() < 0.04) m.lureTimer = 14;
        } else if (prof.archetype === 'mimic_ambush' && distToPlayer > 6.5) {
          // Skin-Stealer creeps slowly mimicking human walk until close
          m.state = 'stalk';
          goalX = this.playerPos.x;
          goalZ = this.playerPos.z;
          moveSpd = prof.patrolSpeed * 1.05;
        } else {
          m.state = 'chase';
          goalX = this.playerPos.x;
          goalZ = this.playerPos.z;
          // Hound slows dramatically when player stares directly at it!
          const stareSlowMult = prof.slowedByStare && playerAimingAtMonster ? 0.38 : 1.0;
          moveSpd = prof.chaseSpeed * (sirenRush ? 1.16 : 1) * stareSlowMult;
          m.investigatePos = m.investigatePos ?? new THREE.Vector3();
          m.investigatePos.set(this.playerPos.x, 0, this.playerPos.z);
          m.investigateTimer = 6.5;

          if (distToPlayer <= combat.attackRange && seesPlayer) {
            m.state = 'windup';
            m.stateTimer = combat.windupSec;
            m.didAttackStrike = false;
            const pan =
              distToPlayer > 0.2
                ? ((m.x - this.playerPos.x) * rightVecX + (m.z - this.playerPos.z) * rightVecZ) / distToPlayer
                : 0;
            dimensionsAudio.playMonsterCue(m.id, distToPlayer, pan, true);
            continue;
          }
        }
      } else if (m.investigatePos && m.investigateTimer > 0) {
        m.state = 'investigate';
        m.investigateTimer -= dt;
        goalX = m.investigatePos.x;
        goalZ = m.investigatePos.z;
        moveSpd = prof.patrolSpeed * 1.35;
        if (Math.hypot(goalX - m.x, goalZ - m.z) < 1.2) {
          m.investigatePos = null;
          m.investigateTimer = 0;
        }
      } else {
        m.state = 'patrol';
        if (Math.hypot(m.patrolTargetX - m.x, m.patrolTargetZ - m.z) < 1.4) {
          const nextPt = this.pickPatrolPoint(m.patrolAnchorX, m.patrolAnchorZ);
          m.patrolTargetX = nextPt.x;
          m.patrolTargetZ = nextPt.z;
        }
      }
      if (m.lureTimer > 0) m.lureTimer = Math.max(0, m.lureTimer - dt);

      let stepX = goalX;
      let stepZ = goalZ;
      if (this.builtWorld && moveSpd > 0.05 && !this.hasLineOfSight(m.x, m.z, goalX, goalZ)) {
        const bfsNext = this.builtWorld.navGrid.findNextStepBFS(m.x, m.z, goalX, goalZ);
        if (bfsNext) {
          stepX = bfsNext.x;
          stepZ = bfsNext.z;
        }
      }

      let sepX = 0;
      let sepZ = 0;
      for (let oi = 0; oi < this.monsters.length; oi += 1) {
        if (oi === mi) continue;
        const other = this.monsters[oi];
        const odx = m.x - other.x;
        const odz = m.z - other.z;
        const od = Math.hypot(odx, odz);
        if (od > 0.01 && od < 1.85) {
          const push = (1.85 - od) * 2.2;
          sepX += (odx / od) * push;
          sepZ += (odz / od) * push;
        }
      }

      const dx = stepX - m.x;
      const dz = stepZ - m.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15 && moveSpd > 0.05) {
        const vx = ((dx / dist) * moveSpd + sepX) * dt;
        const vz = ((dz / dist) * moveSpd + sepZ) * dt;
        const nx = THREE.MathUtils.clamp(m.x + vx, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);
        const nz = THREE.MathUtils.clamp(m.z + vz, -ARENA_HALF + 1.5, ARENA_HALF - 1.5);
        if (!this.collidesAt(nx, m.z, 0)) m.x = nx;
        if (!this.collidesAt(m.x, nz, 0)) m.z = nz;
        m.yaw = Math.atan2(dx, dz);
      }

      m.stuckTimer += dt;
      if (m.stuckTimer >= 1.6) {
        m.stuckTimer = 0;
        const moved = Math.hypot(m.x - m.stuckCheckPos.x, m.z - m.stuckCheckPos.y);
        m.stuckCheckPos.set(m.x, m.z);
        if (moved < 0.25 && m.state === 'patrol') {
          const alt = this.pickPatrolPoint(m.patrolAnchorX, m.patrolAnchorZ);
          m.patrolTargetX = alt.x;
          m.patrolTargetZ = alt.z;
        }
      }

      m.rig.root.position.set(m.x, 0, m.z);
      m.rig.root.rotation.y = m.yaw;
      animateDimensionMonster3D(m.rig, m.id, tSec, moveSpd, m.state, dt);
    }
  }

  private handleMonsterStrike(m: MonsterRuntime, _damage: number): void {
    const prof = MONSTER_CODEX[m.id];
    this.hp = 0;
    this.sanity = Math.max(0, this.sanity - 25);
    this.hitFlash = 1.0;
    this.invulnerableSec = 1.25;
    this.shakeIntensity = 0.95;
    dimensionsAudio.playDamageImpact();
    this.logDiag('combat', `${prof.nameAr} eliminated player in one hit`);
    this.enterGhostMode();
    this.soloReviveCooldown = 1.2;
    this.showHumorToast(`قتلك ${prof.nameAr} من أول لمسة! [R] للمحاولة مجدداً`);
  }

  private stepRemotePlayers(dt: number, tSec: number): void {
    const rightVecX = Math.cos(this.yaw);
    const rightVecZ = -Math.sin(this.yaw);

    for (const r of this.remoteRigs.values()) {
      _tmpVecA.set(r.data.x, r.data.y, r.data.z);
      r.smoothPos.lerp(_tmpVecA, Math.min(1, dt * 12));

      if (r.ghostVisual && r.ghostVisual.root.visible) {
        r.ghostVisual.root.position.set(
          r.smoothPos.x,
          r.smoothPos.y + Math.sin(tSec * 3.8) * 0.25,
          r.smoothPos.z
        );
        r.ghostVisual.root.rotation.y = r.data.yaw + Math.PI;
      } else {
        r.rig.root.position.copy(r.smoothPos);
        r.rig.root.rotation.y = r.data.yaw + Math.PI;

        const spd = r.data.moveSpeed ?? 0;
        const isCrouch = Boolean(r.data.crouching);
        const dance = r.data.dance ?? 'none';
        const morph = getMorphSpec(r.data.morphId ?? 'normal');

        const wobble =
          morph.wobbleIntensity > 0 ? Math.sin(tSec * 6.5) * 0.14 * morph.wobbleIntensity : 0;
        const crouchMult = isCrouch ? 0.74 : 1.0;

        r.rig.root.scale.set(
          THREE.MathUtils.lerp(r.rig.root.scale.x, morph.bodyScale[0] + wobble, Math.min(1, dt * 12)),
          THREE.MathUtils.lerp(
            r.rig.root.scale.y,
            morph.bodyScale[1] * crouchMult - wobble * 0.5,
            Math.min(1, dt * 12)
          ),
          THREE.MathUtils.lerp(r.rig.root.scale.z, morph.bodyScale[2] + wobble, Math.min(1, dt * 12))
        );
        r.rig.headMesh.scale.setScalar(morph.headScale);
        r.rig.leftArmPivot.scale.set(1, morph.armLengthScale, 1);
        r.rig.rightArmPivot.scale.set(1, morph.armLengthScale, 1);
        r.rig.leftLegPivot.scale.set(1, morph.legLengthScale, 1);
        r.rig.rightLegPivot.scale.set(1, morph.legLengthScale, 1);

        animateRobloxRig3D(r.rig, dt, spd, false, dance, false, 0, false);
      }

      const dx = r.data.x - this.playerPos.x;
      const dz = r.data.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      const pan = dist > 0.1 ? (dx * rightVecX + dz * rightVecZ) / Math.max(1, dist) : 0;
      const sameDim = r.data.dimensionId === this.dimensionId;
      const occluded = !sameDim || !this.hasLineOfSight(this.playerPos.x, this.playerPos.z, r.data.x, r.data.z);
      dimensionsAudio.updatePeerSpatialAudio(r.data.uid, sameDim ? dist : 42, pan, occluded);
    }
  }

  private clampCameraPosition(cx: number, cy: number, cz: number): THREE.Vector3 {
    const margin = 0.48;
    let x = THREE.MathUtils.clamp(cx, -ARENA_HALF + margin, ARENA_HALF - margin);
    let z = THREE.MathUtils.clamp(cz, -ARENA_HALF + margin, ARENA_HALF - margin);
    const maxY = getLevelSpec(this.dimensionId).isOutdoorVoid ? 12 : 4.72;
    const y = THREE.MathUtils.clamp(cy, 0.28, maxY);

    for (const w of this.walls) {
      if (y < w.height - 0.15 && x > w.minX - 0.1 && x < w.maxX + 0.1 && z > w.minZ - 0.1 && z < w.maxZ + 0.1) {
        const dLeft = Math.abs(x - (w.minX - 0.12));
        const dRight = Math.abs(w.maxX + 0.12 - x);
        const dBack = Math.abs(z - (w.minZ - 0.12));
        const dFront = Math.abs(w.maxZ + 0.12 - z);
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) x = w.minX - 0.12;
        else if (m === dRight) x = w.maxX + 0.12;
        else if (m === dBack) z = w.minZ - 0.12;
        else z = w.maxZ + 0.12;
      }
    }
    return _tmpVecB.set(x, y, z);
  }

  private renderFrame(tSec: number): void {
    const morphSpec = getMorphSpec(this.activeMorph);
    const ghostScale = this.isGhost && this.ghostForm ? GHOST_FORMS[this.ghostForm].scale : 1.0;
    const eyeRatio = this.isGhost ? Math.max(0.65, ghostScale) : morphSpec.eyeHeightRatio;
    const eyeHeight = (this.isCrouching ? 1.0 : 1.62) * eyeRatio - this.landingDip + (this.isGhost ? 0.35 + Math.sin(tSec * 3.5) * 0.12 : 0);

    const shakeScale = this.bodycamSettings.shakeEnabled ? (this.bodycamSettings.shakeIntensityScale ?? 1.0) : 0;
    const bobOffset =
      !this.isGhost && this.currentMoveSpeed > 0.2
        ? Math.sin(this.bobTimer) * (0.042 + morphSpec.wobbleIntensity * 0.025) * shakeScale
        : 0;
    const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * 0.075 * this.shakeIntensity * shakeScale : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * 0.075 * this.shakeIntensity * shakeScale : 0;

    if (this.securityCamOpen && this.cams[this.selectedCamIndex]) {
      const camNode = this.cams[this.selectedCamIndex];
      this.cctvCamera.position.copy(camNode.pos);
      this.cctvCamera.lookAt(camNode.lookAt);
      this.flashlight.intensity = this.flashlightOn ? 4.5 : 0;
      this.renderer.render(this.scene, this.cctvCamera);
      return;
    }

    if (this.isHiding) {
      this.playerCamera.position.set(this.playerPos.x, 1.32, this.playerPos.z);
    } else {
      const clamped = this.clampCameraPosition(
        this.playerPos.x + shakeX,
        this.playerPos.y + eyeHeight + bobOffset + shakeY,
        this.playerPos.z
      );
      this.playerCamera.position.copy(clamped);
    }
    this.playerCamera.rotation.set(this.pitch, this.yaw, this.rollLean * shakeScale, 'YXZ');

    const fwdX = -Math.sin(this.yaw) * Math.cos(this.pitch);
    const fwdY = Math.sin(this.pitch);
    const fwdZ = -Math.cos(this.yaw) * Math.cos(this.pitch);
    this.flashlight.position.copy(this.playerCamera.position);
    this.flashlightTarget.position.set(
      this.playerCamera.position.x + fwdX * 9,
      this.playerCamera.position.y + fwdY * 9,
      this.playerCamera.position.z + fwdZ * 9
    );
    this.flashlight.intensity =
      (this.flashlightOn && this.battery > 0) || this.isGhost ? (this.isGhost ? 2.5 : 6.0) : 0;

    this.renderer.render(this.scene, this.playerCamera);
  }

  private collidesAt(x: number, z: number, y: number): boolean {
    for (const w of this.walls) {
      if (w.height > 0 && y < w.height - 0.3 && x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ) {
        return true;
      }
    }
    return false;
  }

  private findNearestInteractive(): InteractiveNode | null {
    let best: InteractiveNode | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      if (n.collected || n.kind === 'wet_floor' || n.kind === 'banana_peel' || n.kind === 'bounce_pad') continue;
      if (n === this.carriedProp) continue;
      const d = Math.hypot(n.x - this.playerPos.x, n.z - this.playerPos.z);
      if (d <= n.radius && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  public getSessionMetaIds(): { collectedNodeIds: string[]; unlockedDoorIds: string[] } {
    return {
      collectedNodeIds: Array.from(this.collectedNodeIds),
      unlockedDoorIds: Array.from(this.unlockedDoorIds),
    };
  }

  private pushHud(force: boolean): void {
    void force;
    const dimSpec = getLevelSpec(this.dimensionId);
    const nearest = this.isGhost
      ? this.playMode === 'solo' && this.soloReviveCooldown <= 0
        ? { labelAr: '[E] العودة للجسد' }
        : null
      : this.isHiding
      ? { labelAr: '[E] الخروج من الخزانة' }
      : this.findNearestInteractive();

    let prompt = nearest?.labelAr ?? null;
    if (!this.isGhost) {
      for (const rp of this.remoteRigs.values()) {
        if (!rp.data.alive && rp.data.dimensionId === this.dimensionId) {
          if (Math.hypot(this.playerPos.x - rp.data.x, this.playerPos.z - rp.data.z) <= 3.2) {
            prompt = `[E] إحياء شبح ${rp.data.username}!`;
            break;
          }
        }
      }
    }

    let alertState: BackroomsHudSnapshot['alertStateAr'] = 'آمن';
    for (const m of this.monsters) {
      if (m.state === 'chase' || m.state === 'windup' || m.state === 'cooldown') {
        alertState = 'مطاردة!';
        break;
      }
      if (m.state === 'investigate' || m.state === 'stalk' || Math.hypot(m.x - this.playerPos.x, m.z - this.playerPos.z) < 13) {
        alertState = 'خطر قريب';
      } else if (m.state === 'lure') {
        alertState = 'مراقَب';
      }
    }

    const securityCams: SecurityCameraFeed[] = this.cams.map((c) => {
      let monsterNear = false;
      let nearbyName: string | null = null;
      for (const m of this.monsters) {
        if (Math.hypot(m.x - c.lookAt.x, m.z - c.lookAt.z) < 12) {
          monsterNear = true;
          nearbyName = MONSTER_CODEX[m.id].nameAr;
          break;
        }
      }
      return {
        id: c.id,
        labelAr: c.labelAr,
        online: !c.offline,
        monsterNear,
        nearbyMonsterNameAr: nearbyName,
        anomalySignal: Math.min(1, this.monsters.length * 0.25),
      };
    });

    const sec = Math.floor(this.elapsedSec);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const recTimestamp = `00:${mm}:${ss}`;

    const peers = Array.from(this.remoteRigs.values());
    const aliveRemote = peers.filter((r) => r.data.alive).length;
    const ghostRemote = peers.filter((r) => !r.data.alive).length;

    this.opts.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      sanity: Math.round(this.sanity),
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      isCrouching: this.isCrouching,
      isHiding: this.isHiding,
      isGhost: this.isGhost,
      ghostForm: this.ghostForm,
      ghostFormNameAr: this.ghostForm ? GHOST_FORMS[this.ghostForm].nameAr : null,
      ghostCooldowns: { ...this.ghostCooldowns },
      activeMorph: this.activeMorph,
      activeMorphNameAr: getMorphSpec(this.activeMorph).nameAr,
      activeEmote: this.localDance,
      playMode: this.playMode,
      dimensionId: this.dimensionId,
      levelCode: dimSpec.levelCode,
      levelCategoryAr: dimSpec.categoryAr,
      dimensionNameAr: dimSpec.nameAr,
      canonOrigin: dimSpec.canonOrigin,
      survivalClassAr: dimSpec.survivalClassAr,
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      inventory: this.inventory.map((s) => ({ ...s })),
      maxInventorySlots: MAX_INVENTORY_SLOTS,
      selectedSlot: this.selectedSlot,
      nearbyPromptAr: prompt,
      securityCamOpen: this.securityCamOpen,
      securityCams,
      selectedCamIndex: this.selectedCamIndex,
      micLevel: this.currentMicLevel,
      micEnabled: dimensionsAudio.isMicEnabled(),
      micPermissionError: dimensionsAudio.getMicPermissionError(),
      subtitleText: this.subtitleText,
      alertStateAr: alertState,
      pointerLocked: this.pointerLocked,
      elapsedSec: Math.floor(this.elapsedSec),
      recTimestamp,
      teamCount: 1 + peers.length,
      aliveCount: (this.isGhost ? 0 : 1) + aliveRemote,
      ghostCount: (this.isGhost ? 1 : 0) + ghostRemote,
      activeHumorToast: this.activeHumorToast,
      fps: this.currentFps,
      hitFlash: this.hitFlash,
      invulnerableSec: Number(this.invulnerableSec.toFixed(2)),
      surfaceKindAr: this.builtWorld?.matPack.surfaceNameAr ?? 'أرضية',
      hasSelfBodyVisible: false,
      levelsVisitedRun: this.levelsVisitedRun,
      debugLogs: this.debugLogs.slice(0, 12),
    });
  }

  // ===================== DOM INPUT & LIFECYCLE =====================

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.disposed) return;
    this.keys.add(e.code);
    if (e.code === 'KeyE') this.interactNearby();
    else if (e.code === 'KeyF') this.toggleFlashlight();
    else if (e.code === 'KeyC') this.toggleCrouch();
    else if (e.code === 'Space') this.jump();
    else if (e.code === 'KeyG') this.useSelectedItem();
    else if (e.code === 'KeyX') this.dropSelectedItem();
    else if (e.code === 'KeyQ') this.toggleSecurityCam();
    else if (e.code === 'KeyV') dimensionsAudio.setPttHeld(true);
    else if (e.code === 'KeyR' && this.isGhost && this.playMode === 'solo' && this.soloReviveCooldown <= 0) {
      this.reviveFromGhost('عودة سريعة [R]');
    } else if (this.isGhost) {
      if (e.code === 'Digit1') this.triggerGhostPrank('mimic_entity');
      else if (e.code === 'Digit2') this.triggerGhostPrank('fake_footsteps');
      else if (e.code === 'Digit3') this.triggerGhostPrank('boo_scare');
      else if (e.code === 'Digit4') this.triggerGhostPrank('flicker_lights');
    } else {
      if (e.code === 'Digit1') this.selectInventorySlot(0);
      else if (e.code === 'Digit2') this.selectInventorySlot(1);
      else if (e.code === 'Digit3') this.selectInventorySlot(2);
      else if (e.code === 'Digit4') this.selectInventorySlot(3);
      else if (e.code === 'Digit5') this.selectInventorySlot(4);
      else if (e.code === 'Digit6') this.selectInventorySlot(5);
      else if (e.code === 'Digit7') this.selectInventorySlot(6);
      else if (e.code === 'Digit8') this.selectInventorySlot(7);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyV') dimensionsAudio.setPttHeld(false);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.target !== this.renderer.domElement) return;
    this.draggingLook = true;
    this.activeDragPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (e.pointerType === 'mouse' && this.renderer.domElement.requestPointerLock) {
      try {
        this.renderer.domElement.requestPointerLock();
      } catch {
        // fallback drag look
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const sens = this.bodycamSettings.mouseSensitivity ?? 1.0;
    if (this.pointerLocked) {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      this.yaw -= dx * 0.0024 * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022 * sens, -1.42, 1.42);
      return;
    }
    if (!this.draggingLook || this.activeDragPointerId !== e.pointerId) return;
    let dx = e.clientX - this.lastPointerX;
    let dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.isPortraitRotated()) {
      const rotatedDx = dy;
      const rotatedDy = -dx;
      dx = rotatedDx;
      dy = rotatedDy;
    }
    this.yaw -= dx * 0.0048 * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042 * sens, -1.42, 1.42);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.activeDragPointerId === e.pointerId) {
      this.draggingLook = false;
      this.activeDragPointerId = null;
    }
  };

  private onPointerLockChange = () => {
    this.pointerLocked =
      typeof document !== 'undefined' && document.pointerLockElement === this.renderer?.domElement;
  };

  private onResize = () => {
    if (!this.renderer || !this.mountEl) return;
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(200, this.mountEl.clientHeight || window.innerHeight);
    this.playerCamera.aspect = w / h;
    this.playerCamera.updateProjectionMatrix();
    this.cctvCamera.aspect = w / h;
    this.cctvCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer?.domElement?.removeEventListener('pointerdown', this.onPointerDown);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
    if (typeof document !== 'undefined' && document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock?.();
    }
    dimensionsAudio.stopAmbient();
    for (const r of this.remoteRigs.values()) {
      r.rig.dispose();
      r.ghostVisual?.dispose();
    }
    this.remoteRigs.clear();
    this.clearWorld();
    this.envTex?.dispose();
    this.renderer?.dispose();
  }
}
