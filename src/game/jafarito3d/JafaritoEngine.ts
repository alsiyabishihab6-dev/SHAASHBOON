import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gamepadManager } from '../input/gamepadManager';
import {
  GameSettings,
  JafaritoAnimName,
  JafaritoCheckpointData,
  JafaritoDifficulty,
  JafaritoEndingId,
} from '../types';
import {
  buildHauntedHouseWorld,
  DoorRuntime,
  HauntedHouseWorld,
  HidingSpotDef,
  HousePickupItem,
} from './hauntedHouse3d';
import { jafaritoAudio } from './jafaritoAudio';
import { JAFARITO_ITEM_CATALOG } from './jafaritoItems3d';
import { createJafaritoRig, JafaritoRigController } from './jafaritoRig3d';
import {
  GAMEPLAY_STORY_BEATS,
  JAFARITO_CHAPTERS,
  JafaritoStoryBeat,
  JafaritoStoryBeatId,
} from './jafaritoStory';

export interface JafaritoHudSnapshot {
  stamina: number;
  battery: number;
  flashlightOn: boolean;
  hasLantern: boolean;
  noiseLevel: number;
  isHiding: boolean;
  isCrouching: boolean;
  hidingLabelAr: string | null;
  monsterState: 'patrol' | 'listen' | 'search' | 'chase' | 'doorInteract';
  monsterDistance: number;
  elapsedSec: number;
  chapterIndex: number;
  chapterTitleAr: string;
  collectedItemIds: string[];
  solvedPuzzleIds: string[];
  hasCrowbar: boolean;
  hasMasterKey: boolean;
  medallionsCount: number;
  finalGateUnlocked: boolean;
  endingCutsceneActive: boolean;
  endingCutsceneStep: number;
  endingId?: JafaritoEndingId;
  promptTextAr: string | null;
  promptAction:
    | 'door'
    | 'pickup'
    | 'hide'
    | 'clock'
    | 'books'
    | 'safe'
    | 'cabin_chest'
    | 'altar'
    | 'ritual_seal'
    | 'secret_hatch'
    | 'final_gate'
    | 'none';
  objectiveAr: string;
  alertToastAr: string | null;
  lastPickedItemId: string | null;
}

export interface JafaritoDifficultyTuning {
  patrolSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  visionCos: number;
  hearingMultiplier: number;
  doorOpenDelay: number;
  searchDuration: number;
  detectsFlashlight: boolean;
  staminaDrainPerSec: number;
  staminaRegenPerSec: number;
}

const DIFFICULTY_TUNING: Record<JafaritoDifficulty, JafaritoDifficultyTuning> = {
  easy: {
    patrolSpeed: 1.45,
    chaseSpeed: 2.55,
    visionRange: 9.5,
    visionCos: 0.56,
    hearingMultiplier: 0.45,
    doorOpenDelay: 2.4,
    searchDuration: 3.8,
    detectsFlashlight: false,
    staminaDrainPerSec: 4.5,
    staminaRegenPerSec: 34,
  },
  medium: {
    patrolSpeed: 2.7,
    chaseSpeed: 4.65,
    visionRange: 15.0,
    visionCos: 0.38,
    hearingMultiplier: 1.0,
    doorOpenDelay: 1.05,
    searchDuration: 8.0,
    detectsFlashlight: false,
    staminaDrainPerSec: 22,
    staminaRegenPerSec: 16,
  },
  hard: {
    patrolSpeed: 3.25,
    chaseSpeed: 5.35,
    visionRange: 18.0,
    visionCos: 0.25,
    hearingMultiplier: 1.45,
    doorOpenDelay: 0.68,
    searchDuration: 11.5,
    detectsFlashlight: true,
    staminaDrainPerSec: 23,
    staminaRegenPerSec: 15,
  },
  impossible: {
    patrolSpeed: 3.8,
    chaseSpeed: 6.15,
    visionRange: 21.5,
    visionCos: 0.12,
    hearingMultiplier: 1.85,
    doorOpenDelay: 0.42,
    searchDuration: 15.0,
    detectsFlashlight: true,
    staminaDrainPerSec: 24,
    staminaRegenPerSec: 14,
  },
};

interface RemoteSurvivorVisual {
  group: THREE.Group;
  light: THREE.SpotLight;
  target: THREE.Object3D;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  targetPos: THREE.Vector3;
  targetYaw: number;
}

export interface JafaritoEngineCallbacks {
  onHudUpdate: (hud: JafaritoHudSnapshot) => void;
  onStoryBeat?: (beat: JafaritoStoryBeat) => void;
  onOpenClockModal: () => void;
  onOpenBookPuzzleModal: () => void;
  onOpenSafeModal: () => void;
  onOpenAltarModal: () => void;
  onToggleInventory?: () => void;
  onRequestPause: () => void;
  onCheckpointUpdate?: (cp: JafaritoCheckpointData) => void;
  onGameOver: (reasonAr: string, elapsedSec: number) => void;
  onVictory: (elapsedSec: number, endingId: JafaritoEndingId) => void;
  onEmitPlayerState?: (st: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    flashlightOn: boolean;
    hiding: boolean;
  }) => void;
  onEmitMonsterState?: (st: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    anim: JafaritoAnimName;
    state: string;
  }) => void;
  onEmitWorldEvent?: (kind: string, targetId: string, value?: unknown) => void;
}

export interface JafaritoEngineOptions {
  difficulty: JafaritoDifficulty;
  settings: GameSettings;
  isOnlineCoop?: boolean;
  isCoopHost?: boolean;
  safeSecretCode?: string;
  initialCheckpoint?: JafaritoCheckpointData | null;
  callbacks: JafaritoEngineCallbacks;
}

export class JafaritoEngine {
  private container: HTMLElement;
  private settings: GameSettings;
  private difficulty: JafaritoDifficulty;
  private tuning: JafaritoDifficultyTuning;
  private isOnlineCoop: boolean;
  private isCoopHost: boolean;
  private safeSecretCode: string;
  private callbacks: JafaritoEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGen: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private hemiLight: THREE.HemisphereLight;
  private lightningLight: THREE.DirectionalLight;
  private world: HauntedHouseWorld;
  private jafarito: JafaritoRigController;
  private sequelShadowGroup: THREE.Group;

  // Left-hand 3D flashlight rig + optional storm lantern glow
  private flashlightGroup: THREE.Group;
  private flashlightSpot: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private lanternAuraLight: THREE.PointLight;
  private flashlightMeshMats: THREE.Material[] = [];
  private flashlightMeshGeoms: THREE.BufferGeometry[] = [];

  // Player state & smooth movement kinematics (Starts on rainy forest road facing the Mansion)
  private playerPos = new THREE.Vector3(0, 0, 35.5);
  private velX = 0;
  private velZ = 0;
  private yaw = 0; // Wait: atan2/cos look: yaw=0 looks toward -Z (Mansion)!
  private pitch = 0;
  private smoothYaw = 0;
  private smoothPitch = 0;
  private smoothEyeHeight = 1.62;
  private strideClock = 0;
  private stamina = 100;
  private battery = 100;
  private flashlightOn = true;
  private noiseLevel = 0;
  private isCrouching = false;
  private activeHidingSpot: HidingSpotDef | null = null;
  private witnessedHidingSpotId: string | null = null;

  // 6-Chapter Progression & Collectible Bag (NO Fuse Puzzles!)
  private chapterIndex = 1;
  private collectedItemIds = new Set<string>();
  private solvedPuzzleIds = new Set<string>();
  private clockSolved = false;
  private secretShelfOpen = false;
  private safeOpened = false;
  private cabinChestOpened = false;
  private altarSolved = false;
  private finalGateUnlocked = false;
  private lastPickedItemId: string | null = null;

  // Monster AI state
  private monsterPos = new THREE.Vector3(0, 0, -4.0);
  private monsterYaw = 0;
  private monsterState: 'patrol' | 'listen' | 'search' | 'chase' | 'doorInteract' = 'patrol';
  private monsterAnim: JafaritoAnimName = 'walk';
  private monsterPath: string[] = [];
  private monsterPathIdx = 0;
  private monsterDoorWaitTimer = 0;
  private monsterInteractingDoor: DoorRuntime | null = null;
  private monsterSearchTimer = 0;
  private monsterListenTimer = 0;
  private monsterInvestigatePos: THREE.Vector3 | null = null;
  private lastSawPlayerAt = -99;
  private lastHeardAt = -99;

  // Remote co-op survivors
  private remoteSurvivors = new Map<string, RemoteSurvivorVisual>();

  // Input flags & VFX timers
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprinting = false;
  private paused = false;
  private gameEnded = false;
  private captureSequenceTimer = 0;

  // In-Engine Multi-Shot 3D Cinematic Ending
  private endingCutsceneActive = false;
  private endingCutsceneTimer = 0;
  private endingCutsceneStep = 0;
  private endingEscapeVoicePlayed = false;
  private activeEndingId: JafaritoEndingId = 'escape';

  private elapsedSec = 0;
  private footstepTimer = 0;
  private monsterStepTimer = 0.6;
  private heartbeatTimer = 0;
  private thunderTimer = 9;
  private lightningFlash = 0;
  private introVoicePlayed = false;
  private nextTauntAt = 16;
  private triggeredStoryBeats = new Set<JafaritoStoryBeatId>();
  private netSyncTimer = 0;
  private hudSyncTimer = 0;
  private alertToastAr: string | null = null;
  private alertToastTimer = 0;

  private rafId = 0;
  private lastFrameMs = performance.now();
  private disposed = false;

  constructor(container: HTMLElement, options: JafaritoEngineOptions) {
    this.container = container;
    this.difficulty = options.difficulty;
    this.tuning = DIFFICULTY_TUNING[options.difficulty];
    this.settings = options.settings;
    this.isOnlineCoop = Boolean(options.isOnlineCoop);
    this.isCoopHost = options.isCoopHost ?? true;
    this.safeSecretCode = options.safeSecretCode || '4729';
    this.callbacks = options.callbacks;

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const dpr = Math.min(window.devicePixelRatio || 1, this.settings.graphicsQuality === 'low' ? 1 : 2);
    this.renderer.setPixelRatio(dpr * (this.settings.renderScale ?? 1));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = options.difficulty === 'impossible' ? 0.95 : 1.15;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const isImpossible = options.difficulty === 'impossible';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(isImpossible ? '#010102' : '#06080d');
    const fogDensity =
      options.difficulty === 'easy'
        ? 0.017
        : options.difficulty === 'medium'
        ? 0.024
        : options.difficulty === 'hard'
        ? 0.036
        : 0.085;
    this.scene.fog = new THREE.FogExp2(isImpossible ? '#010103' : '#080b12', fogDensity);

    this.pmremGen = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGen.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity =
      options.difficulty === 'easy'
        ? 0.42
        : options.difficulty === 'medium'
        ? 0.3
        : options.difficulty === 'hard'
        ? 0.18
        : 0.02;

    this.camera = new THREE.PerspectiveCamera(this.settings.fov ?? 72, w / h, 0.08, 105);
    this.scene.add(this.camera);

    const hemiIntensity =
      options.difficulty === 'easy'
        ? 0.64
        : options.difficulty === 'medium'
        ? 0.48
        : options.difficulty === 'hard'
        ? 0.28
        : 0.02;
    this.hemiLight = new THREE.HemisphereLight(
      isImpossible ? '#05060a' : '#8b9ab8',
      isImpossible ? '#010102' : '#1e1612',
      hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Storm Lightning Directional Light
    this.lightningLight = new THREE.DirectionalLight('#bae6fd', 0);
    this.lightningLight.position.set(18, 32, 24);
    this.scene.add(this.lightningLight);

    // Build Grand Haunted Mansion, Catacombs & Storm Forest
    this.world = buildHauntedHouseWorld();
    this.world.setLightingDifficulty(options.difficulty, false);
    this.scene.add(this.world.group);

    // Build Untouched Bone-Rigged Jafarito Monster
    this.jafarito = createJafaritoRig();
    if (options.difficulty === 'impossible') {
      this.monsterPos.set(0, 0, -4.0);
    } else {
      this.monsterPos.set(-9.5, 4.2, -6.5);
    }
    this.jafarito.root.position.copy(this.monsterPos);
    this.scene.add(this.jafarito.root);

    // Sequel cliffhanger silhouette hidden beside forest gate until ending cutscene
    this.sequelShadowGroup = new THREE.Group();
    const sMat = new THREE.MeshBasicMaterial({ color: '#050507' });
    const eMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    this.flashlightMeshMats.push(sMat, eMat);
    const sBodyGeom = new THREE.CylinderGeometry(0.28, 0.36, 1.8, 10);
    const sHeadGeom = new THREE.SphereGeometry(0.24, 10, 10);
    const sEyeGeom = new THREE.SphereGeometry(0.04, 8, 8);
    this.flashlightMeshGeoms.push(sBodyGeom, sHeadGeom, sEyeGeom);
    const sBody = new THREE.Mesh(sBodyGeom, sMat);
    sBody.position.y = 0.9;
    const sHead = new THREE.Mesh(sHeadGeom, sMat);
    sHead.position.y = 1.98;
    const sEye1 = new THREE.Mesh(sEyeGeom, eMat);
    sEye1.position.set(-0.08, 2.0, -0.2);
    const sEye2 = new THREE.Mesh(sEyeGeom, eMat);
    sEye2.position.set(0.08, 2.0, -0.2);
    this.sequelShadowGroup.add(sBody, sHead, sEye1, sEye2);
    this.sequelShadowGroup.position.set(-5.8, 0, 44.5);
    this.sequelShadowGroup.visible = false;
    this.scene.add(this.sequelShadowGroup);

    // Left-hand 3D Flashlight attached to Camera
    this.flashlightGroup = new THREE.Group();
    const handleGeom = new THREE.CylinderGeometry(0.026, 0.028, 0.19, 12);
    const bezelGeom = new THREE.CylinderGeometry(0.042, 0.03, 0.06, 12);
    const lensGeom = new THREE.CircleGeometry(0.036, 14);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.75 });
    const lensMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    this.flashlightMeshGeoms.push(handleGeom, bezelGeom, lensGeom);
    this.flashlightMeshMats.push(bodyMat, lensMat);

    const handleMesh = new THREE.Mesh(handleGeom, bodyMat);
    handleMesh.rotation.x = Math.PI / 2;
    this.flashlightGroup.add(handleMesh);

    const bezelMesh = new THREE.Mesh(bezelGeom, bodyMat);
    bezelMesh.rotation.x = Math.PI / 2;
    bezelMesh.position.z = -0.11;
    this.flashlightGroup.add(bezelMesh);

    const lensMesh = new THREE.Mesh(lensGeom, lensMat);
    lensMesh.rotation.y = Math.PI;
    lensMesh.position.z = -0.142;
    this.flashlightGroup.add(lensMesh);

    this.flashlightGroup.position.set(-0.26, -0.22, -0.38);
    this.flashlightGroup.rotation.set(0.05, 0.08, 0);
    this.camera.add(this.flashlightGroup);

    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, 0, -10);
    this.camera.add(this.flashlightTarget);

    this.flashlightSpot = new THREE.SpotLight('#fff7db', 5.6, 32, Math.PI * 0.23, 0.45, 1.3);
    this.flashlightSpot.position.set(-0.24, -0.18, -0.42);
    this.flashlightSpot.target = this.flashlightTarget;
    this.flashlightSpot.castShadow = this.settings.graphicsQuality !== 'low';
    this.flashlightSpot.shadow.mapSize.set(1024, 1024);
    this.flashlightSpot.shadow.bias = -0.0005;
    this.flashlightSpot.shadow.normalBias = 0.02;
    this.camera.add(this.flashlightSpot);

    this.lanternAuraLight = new THREE.PointLight('#f59e0b', 0, 12, 1.5);
    this.lanternAuraLight.position.set(0.25, -0.15, -0.25);
    this.camera.add(this.lanternAuraLight);

    if (options.initialCheckpoint) {
      this.applyCheckpointState(options.initialCheckpoint);
    }
    this.world.setLightingDifficulty(options.difficulty, this.altarSolved);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.addEventListener('click', this.handleCanvasClick);

    this.pickNextPatrolPath();
    jafaritoAudio.applySettings(this.settings);
    jafaritoAudio.startAmbience('play');
    this.emitHud();
    this.loop();
  }

  private applyCheckpointState(cp: JafaritoCheckpointData): void {
    if (cp.chapterIndex) this.chapterIndex = cp.chapterIndex;
    if (cp.collectedItemIds) {
      for (const id of cp.collectedItemIds) {
        this.collectedItemIds.add(id);
        const item = this.world.pickups.find((p) => p.id === id);
        if (item) item.collected = true;
      }
    }
    if (cp.solvedPuzzleIds) {
      for (const pid of cp.solvedPuzzleIds) {
        this.solvedPuzzleIds.add(pid);
        if (pid === 'clock') this.clockSolved = true;
        if (pid === 'books') this.secretShelfOpen = true;
        if (pid === 'safe') this.safeOpened = true;
        if (pid === 'cabin_chest') this.cabinChestOpened = true;
        if (pid === 'altar') this.altarSolved = true;
      }
    }
    if (cp.hasCrowbar) this.collectedItemIds.add('crowbar');
    if (cp.hasStudyKey) this.collectedItemIds.add('library_key');
    if (cp.hasMasterKey) this.collectedItemIds.add('master_storm_key');
  }

  private showToast(msg: string): void {
    this.alertToastAr = msg;
    this.alertToastTimer = 3.4;
  }

  private triggerStoryBeat(id: JafaritoStoryBeatId): void {
    if (this.triggeredStoryBeats.has(id)) return;
    this.triggeredStoryBeats.add(id);
    const beat = GAMEPLAY_STORY_BEATS[id];
    if (beat.chapterNum > this.chapterIndex) {
      this.chapterIndex = beat.chapterNum;
    }
    this.callbacks.onStoryBeat?.(beat);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleCanvasClick = () => {
    jafaritoAudio.unlock();
    if (
      !this.paused &&
      !this.gameEnded &&
      !this.endingCutsceneActive &&
      document.pointerLockElement !== this.renderer.domElement &&
      !('ontouchstart' in window && window.matchMedia?.('(pointer: coarse)').matches)
    ) {
      this.renderer.domElement.requestPointerLock?.();
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0 || this.endingCutsceneActive) {
      return;
    }
    if (document.pointerLockElement !== this.renderer.domElement) return;
    const sens = 0.0022 * (this.settings.cameraSensitivity || 1);
    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.28, 1.28);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.repeat) return;
    jafaritoAudio.unlock();
    if (e.code === 'Escape') {
      this.callbacks.onRequestPause();
      return;
    }
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0 || this.endingCutsceneActive) {
      return;
    }
    if (e.code === 'KeyF') {
      this.toggleFlashlight();
    } else if (e.code === 'KeyE') {
      this.triggerInteract();
    } else if (e.code === 'KeyH') {
      this.toggleHide();
    } else if (e.code === 'KeyB' || e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onToggleInventory?.();
    } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      this.isCrouching = !this.isCrouching;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    jafaritoAudio.applySettings(settings);
    this.camera.fov = settings.fov ?? 72;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, settings.graphicsQuality === 'low' ? 1 : 1.75);
    this.renderer.setPixelRatio(dpr * (settings.renderScale ?? 1));
    this.renderer.shadowMap.enabled = settings.graphicsQuality !== 'low';
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setTouchSprint(down: boolean): void {
    this.touchSprinting = down;
  }

  public toggleCrouch(): void {
    this.isCrouching = !this.isCrouching;
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0 || this.endingCutsceneActive) {
      return;
    }
    const sens = 0.0042 * (this.settings.cameraSensitivity || 1);
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.25, 1.25);
  }

  public toggleFlashlight(): void {
    jafaritoAudio.playFlashlightToggle();
    if (this.battery <= 0.5) {
      this.flashlightOn = false;
      this.showToast('بطارية الكشاف فارغة! ابحث عن بطارية عتيقة.');
      return;
    }
    this.flashlightOn = !this.flashlightOn;
  }

  public toggleHide(): void {
    if (this.activeHidingSpot) {
      this.playerPos.copy(this.activeHidingSpot.standPos);
      this.activeHidingSpot = null;
      this.witnessedHidingSpotId = null;
      this.isCrouching = false;
      jafaritoAudio.playDoorSound('close');
      this.emitHud();
      return;
    }
    const spot = this.findNearestHidingSpot(2.35);
    if (spot) {
      this.enterHidingSpot(spot);
    }
  }

  private enterHidingSpot(spot: HidingSpotDef): void {
    this.activeHidingSpot = spot;
    this.playerPos.copy(spot.hidePos);
    this.yaw = spot.peekYaw;
    this.pitch = 0;
    this.isCrouching = spot.kind !== 'closet';
    if (this.monsterState === 'chase' && this.monsterPos.distanceTo(spot.standPos) < 9.5) {
      this.witnessedHidingSpotId = spot.id;
    } else {
      this.witnessedHidingSpotId = null;
    }
    jafaritoAudio.playDoorSound('close');
    this.emitHud();
  }

  // --- VARIED NON-FUSE PUZZLE COMPLETION API ---
  public solveClockPuzzle(): void {
    if (this.clockSolved) return;
    this.clockSolved = true;
    this.solvedPuzzleIds.add('clock');
    jafaritoAudio.playSpatialToneCue('clock_chime', 0, 1);
    this.showToast('دقّت ساعة الجد 12:00! انفتح درج مفتاح المكتبة الأثرية.');
    this.triggerStoryBeat('ch2_clock_solved');
    this.callbacks.onEmitWorldEvent?.('puzzle_solved', 'clock', true);
    this.saveCheckpoint();
    this.emitHud();
  }

  public solveBooksPuzzle(): void {
    if (this.secretShelfOpen) return;
    this.secretShelfOpen = true;
    this.solvedPuzzleIds.add('books');
    jafaritoAudio.playSpatialToneCue('bookshelf_grind', 0, 1);
    const door = this.world.doors.find((d) => d.id === 'secret_bookshelf_door');
    if (door) {
      door.lockedKey = 'none';
      door.isOpen = true;
    }
    this.showToast('انزلقت الخزانة السرية! ادخل غرفة الأرشيف المخفية.');
    this.triggerStoryBeat('ch3_secret_library');
    this.callbacks.onEmitWorldEvent?.('puzzle_solved', 'books', true);
    this.saveCheckpoint();
    this.emitHud();
  }

  public submitSafeCode(entered: string): boolean {
    if (entered.trim() !== this.safeSecretCode) {
      jafaritoAudio.playKeypadTone('error');
      this.showToast('الشفرة غير صحيحة! تفقد أرقام اللوحات (4 لوحات في القصر).');
      return false;
    }
    this.safeOpened = true;
    this.solvedPuzzleIds.add('safe');
    jafaritoAudio.playKeypadTone('success');
    this.showToast('انفتحت الخزنة! التقط مفتاح الغابة الخلفية ولوح الشفرة.');
    this.triggerStoryBeat('ch3_safe_opened');
    this.callbacks.onEmitWorldEvent?.('puzzle_solved', 'safe', true);
    this.saveCheckpoint();
    this.emitHud();
    return true;
  }

  public solveAltarPuzzle(): boolean {
    const hasAll =
      this.collectedItemIds.has('medallion_sun') &&
      this.collectedItemIds.has('medallion_moon') &&
      this.collectedItemIds.has('medallion_eye');
    if (!hasAll) {
      jafaritoAudio.playDoorSound('locked');
      this.showToast('تحتاج الميداليات الثلاث: الشمس والقمر والعين!');
      return false;
    }
    this.altarSolved = true;
    this.solvedPuzzleIds.add('altar');
    this.chapterIndex = 6;
    const cryptDoor = this.world.doors.find((d) => d.id === 'door_crypt_exit');
    if (cryptDoor) {
      cryptDoor.lockedKey = 'none';
      cryptDoor.isOpen = true;
    }
    this.world.setLightingDifficulty(this.difficulty, true);
    jafaritoAudio.playSpatialToneCue('altar_chime', 0, 1);
    jafaritoAudio.playThunder(0.92);
    this.showToast('انفتح ختم الغرفة السرية! التقط المفتاح الرئيسي والوثيقة ثم اهرب عبر النفق!');
    this.triggerStoryBeat('ch5_truth_revealed');
    this.callbacks.onEmitWorldEvent?.('puzzle_solved', 'altar', true);
    this.saveCheckpoint();
    this.emitHud();
    return true;
  }

  public triggerInteract(): void {
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0 || this.endingCutsceneActive) {
      return;
    }

    if (this.activeHidingSpot) {
      this.toggleHide();
      return;
    }

    // 1. Check nearby Collectible Item
    const pickup = this.findNearestPickup(2.4);
    if (pickup) {
      this.collectPickup(pickup, true);
      return;
    }

    // 2. Grandfather Clock Riddle (Chapter 2)
    if (this.playerPos.distanceTo(this.world.clockPos) < 2.5) {
      if (this.clockSolved) {
        this.showToast('تم حل لغز ساعة الجد بالفعل.');
      } else {
        this.exitLock();
        this.callbacks.onOpenClockModal();
      }
      return;
    }

    // 3. Library Book Lever Sequence (Chapter 3)
    if (this.playerPos.distanceTo(this.world.bookLeverPos) < 2.6) {
      if (this.secretShelfOpen) {
        this.showToast('تم تحريك الخزانة السرية بالفعل.');
      } else {
        this.exitLock();
        this.callbacks.onOpenBookPuzzleModal();
      }
      return;
    }

    // 4. Secret Archive Safe (Chapter 3)
    if (this.playerPos.distanceTo(this.world.safePos) < 2.6) {
      if (this.safeOpened) {
        this.showToast('الخزنة مفتوحة بالفعل.');
      } else {
        this.exitLock();
        this.callbacks.onOpenSafeModal();
      }
      return;
    }

    // 5. Caretaker Cabin Iron Chest (Chapter 4 — requires Crowbar)
    if (!this.cabinChestOpened && this.playerPos.distanceTo(this.world.cabinChestPos) < 2.6) {
      if (!this.collectedItemIds.has('crowbar')) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('صندوق الكوخ مقفل بسلسلة حديدية — ابحث عن العتلة في المنطقة المهجورة!');
      } else {
        this.cabinChestOpened = true;
        this.solvedPuzzleIds.add('cabin_chest');
        jafaritoAudio.playDoorSound('slam');
        this.showToast('تحطّم قفل الصندوق! التقط ميدالية الشمس البرونزية.');
        this.callbacks.onEmitWorldEvent?.('puzzle_solved', 'cabin_chest', true);
      }
      this.emitHud();
      return;
    }

    // 6. Secret Underground Chamber 3-Medallion Altar (Chapter 5)
    if (this.playerPos.distanceTo(this.world.altarPos) < 3.0) {
      if (this.altarSolved) {
        this.showToast('تم تفعيل الختم الثلاثي بنجاح.');
      } else {
        this.exitLock();
        this.callbacks.onOpenAltarModal();
      }
      return;
    }

    // 6B. Upper Ritual Room Binding Ending (y >= 3.2)
    if (this.playerPos.y >= 3.2 && this.playerPos.distanceTo(this.world.upperRitualPos) < 2.8) {
      if (!this.altarSolved || !this.collectedItemIds.has('catacomb_origin_letter')) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('الختم العلوي خامل — أتمم مذبح الغرفة السرية والتقط وثيقة جعفريتو أولاً!');
      } else {
        this.triggerStoryBeat('ch6_ritual_banish');
        this.startInEngineEndingCutscene('ritual');
      }
      return;
    }

    // 6C. Secret Basement Escape Hatch Ending (y <= -4.5)
    if (this.playerPos.y <= -4.5 && this.playerPos.distanceTo(this.world.secretHatchPos) < 2.8) {
      if (
        !this.altarSolved ||
        !this.collectedItemIds.has('crowbar') ||
        !this.collectedItemIds.has('master_storm_key')
      ) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('فتحة الطوارئ السفلية مقفلة — أكمل المذبح الثلاثي واستخدم العتلة والمفتاح الرئيسي!');
      } else {
        this.triggerStoryBeat('ch6_secret_hatch');
        this.startInEngineEndingCutscene('secret_basement');
      }
      return;
    }

    // 7. Huge Iron Escape Gate (Chapter 6 — Crowbar + Master Storm Key)
    const finalGate = this.world.doors.find((d) => d.id === 'final_iron_gate');
    if (finalGate && this.playerPos.distanceTo(this.world.finalGatePos) < 3.4) {
      if (!this.finalGateUnlocked) {
        if (
          !this.collectedItemIds.has('crowbar') ||
          !this.collectedItemIds.has('master_storm_key')
        ) {
          jafaritoAudio.playDoorSound('locked');
          this.showToast('البوابة مقفلة بسلاسل! تحتاج العتلة + المفتاح الرئيسي من الغرفة السرية.');
        } else {
          this.finalGateUnlocked = true;
          finalGate.lockedKey = 'none';
          finalGate.isOpen = true;
          jafaritoAudio.playDoorSound('slam');
          jafaritoAudio.playThunder(1.0);
          this.showToast('انكسرت السلاسل وانفتحت البوابة الحديدية! اركض للخارج الآن!');
          this.callbacks.onEmitWorldEvent?.('final_gate_unlocked', 'final_iron_gate', true);
          this.emitHud();
        }
      }
      return;
    }

    // 8. Check Nearby Hinged Door
    const door = this.findNearestDoor(2.65);
    if (door) {
      if (door.lockedKey === 'foyer_key') {
        if (!this.collectedItemIds.has('foyer_gate_key')) {
          jafaritoAudio.playDoorSound('locked');
          this.showToast('بوابة القصر مقفلة! ابحث عن المفتاح داخل كوخ الحارس الغربي.');
          return;
        }
        door.lockedKey = 'none';
        this.triggerStoryBeat('ch2_mansion_entered');
        this.chapterIndex = Math.max(this.chapterIndex, 2);
        this.showToast('تم فتح بوابة قصر آل جعفريتو!');
      } else if (door.lockedKey === 'library_key') {
        if (!this.collectedItemIds.has('library_key')) {
          jafaritoAudio.playDoorSound('locked');
          this.showToast('المكتبة مقفلة! حل لغز ساعة الجد بالبهو للحصول على المفتاح.');
          return;
        }
        door.lockedKey = 'none';
        this.chapterIndex = Math.max(this.chapterIndex, 3);
        this.showToast('تم فتح باب المكتبة الأثرية!');
      } else if (door.lockedKey === 'garden_key') {
        if (!this.collectedItemIds.has('garden_gate_key')) {
          jafaritoAudio.playDoorSound('locked');
          this.showToast('البوابة مقفلة! افتح خزنة غرفة الأرشيف السرية في المكتبة.');
          return;
        }
        door.lockedKey = 'none';
        this.chapterIndex = Math.max(this.chapterIndex, 4);
        this.triggerStoryBeat('ch4_storm_forest');
        this.showToast('خرجتَ إلى الغابة العاصفة! احذر جعفريتو في الخارج.');
      } else if (door.lockedKey === 'crowbar') {
        if (!this.collectedItemIds.has('crowbar')) {
          jafaritoAudio.playDoorSound('locked');
          this.showToast('باب الأقبية مسمّر بشدة! تحتاج العتلة الحديدية من الغابة.');
          return;
        }
        door.lockedKey = 'none';
        this.chapterIndex = Math.max(this.chapterIndex, 5);
        this.triggerStoryBeat('ch5_catacomb_chamber');
        jafaritoAudio.playDoorSound('slam');
        this.showToast('تم كسر قفل الأقبية السفلية!');
      } else if (door.lockedKey === 'ritual_done' && !this.altarSolved) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('مقفل بختم حجري قديم!');
        return;
      }

      door.isOpen = !door.isOpen;
      jafaritoAudio.playDoorSound(door.isOpen ? 'open' : 'close');
      this.noiseLevel = Math.min(100, this.noiseLevel + 26);
      this.callbacks.onEmitWorldEvent?.('door_toggle', door.id, door.isOpen);
      this.emitHud();
      return;
    }

    // 9. Check Nearby Hiding Spot
    const hideSpot = this.findNearestHidingSpot(2.35);
    if (hideSpot) {
      this.enterHidingSpot(hideSpot);
    }
  }

  private exitLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  private collectPickup(item: HousePickupItem, emitNet: boolean): void {
    if (item.collected) return;
    item.collected = true;
    jafaritoAudio.playPickup();

    if (item.kind === 'battery') {
      this.battery = Math.min(100, this.battery + 45);
      this.showToast('تم شحن الكشاف (+45% بطارية)!');
    } else {
      this.collectedItemIds.add(item.id);
      this.lastPickedItemId = item.id;
      const meta = JAFARITO_ITEM_CATALOG[item.id];
      this.showToast(`تم التقاط: ${meta?.nameAr || item.labelAr} — [B للحقيبة]`);

      if (item.id === 'storm_lantern') {
        this.lanternAuraLight.intensity = 1.65;
      } else if (item.id === 'crowbar') {
        this.chapterIndex = Math.max(this.chapterIndex, 4);
      } else if (item.id === 'medallion_eye') {
        this.chapterIndex = Math.max(this.chapterIndex, 5);
      }
    }

    if (emitNet) {
      this.callbacks.onEmitWorldEvent?.('pickup', item.id, true);
    }
    this.saveCheckpoint();
    this.emitHud();
  }

  private saveCheckpoint(): void {
    this.callbacks.onCheckpointUpdate?.({
      difficulty: this.difficulty,
      fusesPlaced: this.solvedPuzzleIds.size,
      breakerFixed: this.altarSolved,
      hasStudyKey: this.collectedItemIds.has('library_key'),
      hasMasterKey: this.collectedItemIds.has('master_storm_key'),
      hasCrowbar: this.collectedItemIds.has('crowbar'),
      foundKeypadCode: this.collectedItemIds.has('letter_library'),
      chapterIndex: this.chapterIndex,
      collectedItemIds: Array.from(this.collectedItemIds),
      solvedPuzzleIds: Array.from(this.solvedPuzzleIds),
      savedAtIso: new Date().toISOString(),
    });
  }

  public applyRemoteWorldEvent(kind: string, targetId: string, value: unknown): void {
    if (kind === 'pickup') {
      const item = this.world.pickups.find((p) => p.id === targetId);
      if (item) this.collectPickup(item, false);
    } else if (kind === 'door_toggle') {
      const door = this.world.doors.find((d) => d.id === targetId);
      if (door) {
        door.isOpen = Boolean(value);
        if (door.isOpen) door.lockedKey = 'none';
      }
    } else if (kind === 'puzzle_solved') {
      this.solvedPuzzleIds.add(targetId);
      if (targetId === 'clock') this.clockSolved = true;
      if (targetId === 'books') this.secretShelfOpen = true;
      if (targetId === 'safe') this.safeOpened = true;
      if (targetId === 'cabin_chest') this.cabinChestOpened = true;
      if (targetId === 'altar') {
        this.altarSolved = true;
        this.world.setLightingDifficulty(this.difficulty, true);
      }
    } else if (kind === 'final_gate_unlocked') {
      this.finalGateUnlocked = true;
      const g = this.world.doors.find((d) => d.id === 'final_iron_gate');
      if (g) {
        g.lockedKey = 'none';
        g.isOpen = true;
      }
    }
  }

  public setCoopHost(isHost: boolean): void {
    this.isCoopHost = isHost;
  }

  public applyRemoteMonsterState(st: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    anim: JafaritoAnimName;
    state: string;
  }): void {
    if (this.isCoopHost) return;
    this.monsterPos.set(st.x, st.y, st.z);
    this.monsterYaw = st.yaw;
    this.monsterAnim = st.anim;
    this.monsterState = (st.state as typeof this.monsterState) || 'patrol';
  }

  public syncRemoteSurvivors(
    members: Array<{
      uid: string;
      username: string;
      alive: boolean;
      escaped: boolean;
      x?: number;
      y?: number;
      z?: number;
      yaw?: number;
      flashlightOn?: boolean;
      hiding?: boolean;
    }>,
    localUid: string
  ): void {
    const activeIds = new Set<string>();
    for (const m of members) {
      if (m.uid === localUid || !m.alive || m.escaped) continue;
      activeIds.add(m.uid);
      let vis = this.remoteSurvivors.get(m.uid);
      if (!vis) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.3, 1.55, 10),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.7 })
        );
        body.position.y = 0.8;
        g.add(body);
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 12, 10),
          new THREE.MeshStandardMaterial({ color: '#e2c4a6', roughness: 0.65 })
        );
        head.position.y = 1.72;
        g.add(head);

        const labelCanvas = document.createElement('canvas');
        labelCanvas.width = 256;
        labelCanvas.height = 64;
        const lctx = labelCanvas.getContext('2d')!;
        lctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
        lctx.fillRect(10, 8, 236, 44);
        lctx.font = 'bold 26px Cairo, sans-serif';
        lctx.fillStyle = '#7dd3fc';
        lctx.textAlign = 'center';
        lctx.fillText(m.username.slice(0, 14), 128, 39);
        const labelTex = new THREE.CanvasTexture(labelCanvas);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true }));
        sprite.position.set(0, 2.2, 0);
        sprite.scale.set(1.4, 0.35, 1);
        g.add(sprite);

        const target = new THREE.Object3D();
        target.position.set(0, 1.4, -8);
        g.add(target);
        const spot = new THREE.SpotLight('#e0f2fe', 2.4, 16, Math.PI * 0.2, 0.5, 1.5);
        spot.position.set(-0.2, 1.35, -0.2);
        spot.target = target;
        g.add(spot);

        this.scene.add(g);
        vis = {
          group: g,
          light: spot,
          target,
          labelCanvas,
          labelTex,
          targetPos: new THREE.Vector3(m.x ?? 0, m.y ?? 0, m.z ?? 35),
          targetYaw: m.yaw ?? 0,
        };
        this.remoteSurvivors.set(m.uid, vis);
      }
      vis.targetPos.set(m.x ?? 0, m.y ?? 0, m.z ?? 35);
      vis.targetYaw = m.yaw ?? 0;
      vis.light.visible = Boolean(m.flashlightOn);
      vis.group.visible = !m.hiding;
    }

    for (const [uid, vis] of this.remoteSurvivors.entries()) {
      if (!activeIds.has(uid)) {
        this.disposeRemoteSurvivor(vis);
        this.remoteSurvivors.delete(uid);
      }
    }
  }

  private disposeRemoteSurvivor(vis: RemoteSurvivorVisual): void {
    this.scene.remove(vis.group);
    vis.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    vis.labelTex.dispose();
  }

  private isPickupAvailable(p: HousePickupItem): boolean {
    if (p.collected) return false;
    if (p.id === 'library_key' && !this.clockSolved) return false;
    if ((p.id === 'safe_cipher_tablet' || p.id === 'garden_gate_key') && !this.safeOpened) {
      return false;
    }
    if (p.id === 'medallion_sun' && !this.cabinChestOpened) return false;
    if ((p.id === 'catacomb_origin_letter' || p.id === 'master_storm_key') && !this.altarSolved) {
      return false;
    }
    return true;
  }

  private findNearestPickup(maxDist: number): HousePickupItem | null {
    let best: HousePickupItem | null = null;
    let bestD = maxDist;
    for (const p of this.world.pickups) {
      if (!this.isPickupAvailable(p)) continue;
      const d = this.playerPos.distanceTo(p.pos);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private findNearestDoor(maxDist: number): DoorRuntime | null {
    let best: DoorRuntime | null = null;
    let bestD = maxDist;
    for (const d of this.world.doors) {
      if (d.id === 'secret_bookshelf_door') continue;
      const midX = d.axis === 'x' ? d.hingePos.x + d.width * 0.5 : d.hingePos.x;
      const midZ = d.axis === 'z' ? d.hingePos.z + d.width * 0.5 : d.hingePos.z;
      const dist =
        Math.hypot(this.playerPos.x - midX, this.playerPos.z - midZ) +
        Math.abs(this.playerPos.y - d.hingePos.y) * 1.4;
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private findNearestHidingSpot(maxDist: number): HidingSpotDef | null {
    let best: HidingSpotDef | null = null;
    let bestD = maxDist;
    for (const h of this.world.hidingSpots) {
      const dist =
        Math.hypot(this.playerPos.x - h.standPos.x, this.playerPos.z - h.standPos.z) +
        Math.abs(this.playerPos.y - h.floorY) * 1.6;
      if (dist < bestD) {
        bestD = dist;
        best = h;
      }
    }
    return best;
  }

  private collidesAt(x: number, y: number, z: number, radius = 0.42): boolean {
    const bodyMinY = y + 0.25;
    const bodyMaxY = y + (this.isCrouching ? 1.1 : 1.72);
    for (const box of this.world.wallColliders) {
      if (box.doorId) {
        const door = this.world.doors.find((d) => d.id === box.doorId);
        if (door && door.isOpen) continue;
      }
      if (bodyMaxY <= box.minY || bodyMinY >= box.maxY) continue;
      if (
        x + radius > box.minX &&
        x - radius < box.maxX &&
        z + radius > box.minZ &&
        z - radius < box.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private pickNextPatrolPath(): void {
    const keys = Array.from(this.world.waypoints.keys());
    const goal = keys[Math.floor(Math.random() * keys.length)];
    this.monsterPath = this.world.findPathWaypoints(
      this.monsterPos,
      this.world.waypoints.get(goal)!.pos
    );
    this.monsterPathIdx = 0;
  }

  private updateMonsterAI(dt: number): void {
    const distToPlayer = this.monsterPos.distanceTo(this.playerPos);
    const sameFloor = Math.abs(this.monsterPos.y - this.playerPos.y) < 1.9;

    const playerHiddenSafe =
      this.activeHidingSpot !== null &&
      this.witnessedHidingSpotId !== this.activeHidingSpot.id;

    let canSeePlayer = false;
    if (!playerHiddenSafe && distToPlayer < this.tuning.visionRange && sameFloor) {
      const dirToP = new THREE.Vector3().subVectors(this.playerPos, this.monsterPos);
      dirToP.y = 0;
      dirToP.normalize();
      const fwd = new THREE.Vector3(Math.sin(this.monsterYaw), 0, Math.cos(this.monsterYaw));
      const dot = fwd.dot(dirToP);
      const beamSpotted =
        this.tuning.detectsFlashlight && this.flashlightOn && distToPlayer < 13.5;
      if (dot > this.tuning.visionCos || distToPlayer < 3.4 || beamSpotted) {
        let blocked = false;
        for (const d of this.world.doors) {
          if (d.isOpen) continue;
          const midX = d.axis === 'x' ? d.hingePos.x + d.width * 0.5 : d.hingePos.x;
          const midZ = d.axis === 'z' ? d.hingePos.z + d.width * 0.5 : d.hingePos.z;
          if (
            Math.abs(this.monsterPos.y - d.hingePos.y) < 1.5 &&
            new THREE.Vector3(midX, d.hingePos.y, midZ).distanceTo(
              this.monsterPos.clone().lerp(this.playerPos, 0.5)
            ) < 1.65
          ) {
            blocked = true;
            break;
          }
        }
        if (!blocked) canSeePlayer = true;
      }
    }

    if (canSeePlayer) {
      if (this.monsterState !== 'chase') {
        jafaritoAudio.playAlertSting();
        jafaritoAudio.playVoiceLine('spotted_chase', { force: true });
        this.showToast('السفاح جعفريتو رآك! اهرب أو اختبئ!');
      }
      this.monsterState = 'chase';
      this.lastSawPlayerAt = this.elapsedSec;
      this.monsterInvestigatePos = this.playerPos.clone();
      this.monsterSearchTimer = this.tuning.searchDuration;
    } else if (
      this.noiseLevel * this.tuning.hearingMultiplier > 36 &&
      distToPlayer < 18.5 &&
      this.elapsedSec - this.lastHeardAt > 2.2
    ) {
      this.lastHeardAt = this.elapsedSec;
      if (this.monsterState !== 'chase') {
        this.monsterState = 'listen';
        this.monsterListenTimer = 1.05;
        this.monsterInvestigatePos = this.playerPos.clone();
        this.monsterPath = this.world.findPathWaypoints(this.monsterPos, this.playerPos);
        this.monsterPathIdx = 0;
        if (this.elapsedSec > 5) {
          jafaritoAudio.playVoiceLine('house_intruder');
        }
      }
    }

    if (!this.introVoicePlayed && this.elapsedSec > 3.2) {
      this.introVoicePlayed = true;
      jafaritoAudio.playVoiceLine('house_intruder');
    } else if (
      this.monsterState !== 'chase' &&
      distToPlayer < 12.0 &&
      this.elapsedSec >= this.nextTauntAt
    ) {
      this.nextTauntAt = this.elapsedSec + 17 + Math.random() * 9;
      jafaritoAudio.playVoiceLine(Math.random() < 0.65 ? 'laugh_taunt' : 'monologue_forever');
    }

    if (
      distToPlayer < 1.48 &&
      Math.abs(this.monsterPos.y - this.playerPos.y) < 1.7 &&
      !playerHiddenSafe
    ) {
      this.triggerCaptureSequence('أمسك بك السفاح جعفريتو!');
      return;
    }

    if (this.monsterState === 'doorInteract' && this.monsterInteractingDoor) {
      this.monsterAnim = 'doorInteract';
      this.monsterDoorWaitTimer -= dt;
      if (this.monsterDoorWaitTimer <= 0) {
        const door = this.monsterInteractingDoor;
        door.lockedKey = 'none';
        door.isOpen = true;
        jafaritoAudio.playDoorSound('slam');
        this.callbacks.onEmitWorldEvent?.('door_toggle', door.id, true);
        this.monsterInteractingDoor = null;
        this.monsterState = this.elapsedSec - this.lastSawPlayerAt < 3 ? 'chase' : 'search';
      }
      this.jafarito.setAnimation(this.monsterAnim);
      this.jafarito.update(dt, this.elapsedSec, 0);
      return;
    }

    if (this.monsterState === 'listen') {
      this.monsterListenTimer -= dt;
      this.monsterAnim = 'listen';
      if (this.monsterListenTimer <= 0) {
        this.monsterState = 'search';
        this.monsterSearchTimer = this.tuning.searchDuration;
      }
      this.jafarito.setAnimation('listen');
      this.jafarito.update(dt, this.elapsedSec, 0);
      return;
    }

    let targetPos: THREE.Vector3 | null = null;
    const ch6Boost = this.chapterIndex >= 6 ? 1.15 : 1.0;
    let speed = this.tuning.patrolSpeed * ch6Boost;

    if (this.monsterState === 'chase') {
      speed = this.tuning.chaseSpeed * ch6Boost;
      this.monsterAnim = 'chase';
      if (canSeePlayer) {
        targetPos = this.playerPos.clone();
      } else if (this.monsterInvestigatePos) {
        this.monsterPath = this.world.findPathWaypoints(
          this.monsterPos,
          this.monsterInvestigatePos
        );
        this.monsterPathIdx = 0;
        this.monsterState = 'search';
        this.monsterSearchTimer = this.tuning.searchDuration;
      }
    }

    if (this.monsterState === 'search') {
      speed = this.tuning.patrolSpeed * 1.28 * ch6Boost;
      this.monsterSearchTimer -= dt;
      this.monsterAnim = 'search';
      if (this.monsterSearchTimer <= 0) {
        this.monsterState = 'patrol';
        this.pickNextPatrolPath();
      }
    }

    if (!targetPos) {
      if (this.monsterPathIdx >= this.monsterPath.length) {
        this.pickNextPatrolPath();
      }
      const wpId = this.monsterPath[this.monsterPathIdx];
      const wp = this.world.waypoints.get(wpId);
      if (wp) {
        if (this.monsterPos.distanceTo(wp.pos) < 1.15) {
          this.monsterPathIdx += 1;
        }
        targetPos = wp.pos.clone();
      }
    }

    if (targetPos) {
      const dx = targetPos.x - this.monsterPos.x;
      const dz = targetPos.z - this.monsterPos.z;
      const horizDist = Math.hypot(dx, dz);
      if (horizDist > 0.08) {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - this.monsterYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.jafarito.setTurning(diff);
        this.monsterYaw += diff * Math.min(1, 8.5 * dt);

        const step = Math.min(horizDist, speed * dt);
        const nx = this.monsterPos.x + (dx / horizDist) * step;
        const nz = this.monsterPos.z + (dz / horizDist) * step;

        for (const d of this.world.doors) {
          if (d.isOpen || d.id === 'secret_bookshelf_door' || d.id === 'final_iron_gate') continue;
          const midX = d.axis === 'x' ? d.hingePos.x + d.width * 0.5 : d.hingePos.x;
          const midZ = d.axis === 'z' ? d.hingePos.z + d.width * 0.5 : d.hingePos.z;
          if (
            Math.abs(this.monsterPos.y - d.hingePos.y) < 1.4 &&
            Math.hypot(nx - midX, nz - midZ) < 1.35
          ) {
            this.monsterState = 'doorInteract';
            this.monsterInteractingDoor = d;
            this.monsterDoorWaitTimer = this.tuning.doorOpenDelay;
            jafaritoAudio.playDoorSound('locked');
            return;
          }
        }

        this.monsterPos.x = nx;
        this.monsterPos.z = nz;
        this.monsterPos.y = THREE.MathUtils.lerp(
          this.monsterPos.y,
          this.world.getFloorHeightAt(this.monsterPos.x, this.monsterPos.z, this.monsterPos.y),
          1 - Math.exp(-12 * dt)
        );
      }
      if (this.monsterState === 'patrol') this.monsterAnim = 'walk';
    } else {
      this.monsterAnim = 'stop';
    }

    this.jafarito.root.position.copy(this.monsterPos);
    this.jafarito.root.rotation.y = this.monsterYaw;
    if (canSeePlayer || distToPlayer < 10) {
      this.jafarito.lookAtWorld(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.5, this.playerPos.z)
      );
    }
    this.jafarito.setSpeaking(jafaritoAudio.isVoicePlaying());
    this.jafarito.setAnimation(this.monsterAnim);
    this.jafarito.update(dt, this.elapsedSec, speed);

    if (
      this.monsterAnim === 'walk' ||
      this.monsterAnim === 'search' ||
      this.monsterAnim === 'chase'
    ) {
      this.monsterStepTimer -= dt;
      if (this.monsterStepTimer <= 0) {
        this.monsterStepTimer = this.monsterAnim === 'chase' ? 0.34 : 0.62;
        jafaritoAudio.playMonsterFootstep(distToPlayer);
      }
    }
  }

  private triggerCaptureSequence(reasonAr: string): void {
    if (this.captureSequenceTimer > 0 || this.gameEnded || this.endingCutsceneActive) return;
    this.captureSequenceTimer = 1.45;
    jafaritoAudio.playCaptureSting();
    jafaritoAudio.playVoiceLine('caught_laugh', { force: true });
    gamepadManager.rumble(0.9, 0.9, 420);
    this.exitLock();
    this.flashlightOn = true;
    this.flashlightSpot.intensity = 6.5;
    this.showToast(reasonAr);
  }

  private startInEngineEndingCutscene(endingId: JafaritoEndingId = 'escape'): void {
    this.activeEndingId = endingId;
    this.endingCutsceneActive = true;
    this.endingCutsceneTimer = 0;
    this.endingCutsceneStep = 0;
    this.endingEscapeVoicePlayed = false;
    this.exitLock();
    this.sequelShadowGroup.visible = endingId === 'escape';
    jafaritoAudio.startAmbience('ending');
    if (endingId === 'escape') {
      jafaritoAudio.playEscapeCarHorn();
      this.jafarito.root.position.set(0, 0, 41.0);
      this.jafarito.root.rotation.y = 0;
    } else if (endingId === 'ritual') {
      jafaritoAudio.playSpatialToneCue('altar_chime', 0, 1);
      this.jafarito.root.position.set(8.5, 4.2, -9.2);
      this.jafarito.root.rotation.y = Math.PI * 0.5;
    } else {
      jafaritoAudio.playDoorSound('slam');
      this.jafarito.root.position.set(0, -5.6, -34.0);
      this.jafarito.root.rotation.y = Math.PI * 0.35;
    }
    jafaritoAudio.playThunder(1.0);
    this.lightningFlash = 1.0;
    this.emitHud();
  }

  private updateEndingCutscene(dt: number): void {
    this.endingCutsceneTimer += dt;
    const t = this.endingCutsceneTimer;

    if (this.activeEndingId === 'ritual') {
      if (t < 3.4) {
        this.endingCutsceneStep = 0;
        this.camera.position.set(
          14.5 + Math.cos(t * 0.6) * 3.4,
          6.1,
          -10.5 + Math.sin(t * 0.6) * 3.4
        );
        this.camera.lookAt(14.5, 5.0, -10.5);
        this.jafarito.setAnimation('listen');
        this.jafarito.update(dt, this.elapsedSec + t, 0);
      } else if (t < 7.2) {
        if (this.endingCutsceneStep !== 1) {
          this.endingCutsceneStep = 1;
          this.lightningFlash = 1.0;
          jafaritoAudio.playThunder(0.95);
          this.emitHud();
        }
        const u = (t - 3.4) / 3.8;
        this.camera.position.set(13.2 - u * 1.4, 5.8, -8.5);
        this.camera.lookAt(8.5, 5.6, -9.2);
        this.jafarito.setAnimation('chase');
        this.jafarito.root.position.y = THREE.MathUtils.lerp(4.2, 3.6, u);
        this.jafarito.update(dt, this.elapsedSec + t, 0);
      } else {
        if (!this.endingEscapeVoicePlayed) {
          this.endingEscapeVoicePlayed = true;
          this.endingCutsceneStep = 2;
          jafaritoAudio.playSpatialToneCue('altar_chime', 0, 1);
          this.emitHud();
        }
        this.camera.position.set(16.8, 6.4, -7.2);
        this.camera.lookAt(14.5, 4.9, -10.5);
        this.jafarito.setAnimation('stop');
        this.jafarito.update(dt, this.elapsedSec + t, 0);
      }
    } else if (this.activeEndingId === 'secret_basement') {
      if (t < 3.4) {
        this.endingCutsceneStep = 0;
        this.camera.position.set(6.4 + t * 0.4, -3.5, -36.5);
        this.camera.lookAt(9.8, -5.2, -39.5);
        this.jafarito.setAnimation('search');
        this.jafarito.update(dt, this.elapsedSec + t, 1.8);
      } else if (t < 7.2) {
        if (this.endingCutsceneStep !== 1) {
          this.endingCutsceneStep = 1;
          jafaritoAudio.playDoorSound('open');
          this.emitHud();
        }
        const u = (t - 3.4) / 3.8;
        this.camera.position.set(9.8, THREE.MathUtils.lerp(-4.6, -1.8, u), -39.5);
        this.camera.lookAt(9.8, -5.4, -39.5);
        this.jafarito.setAnimation('chase');
        this.jafarito.lookAtWorld(this.camera.position);
        this.jafarito.update(dt, this.elapsedSec + t, 2.5);
      } else {
        if (!this.endingEscapeVoicePlayed) {
          this.endingEscapeVoicePlayed = true;
          this.endingCutsceneStep = 2;
          jafaritoAudio.playThunder(0.9);
          this.emitHud();
        }
        this.camera.position.set(10.5, 2.2, -34.0);
        this.camera.lookAt(0, 1.2, -14.0);
        this.jafarito.setAnimation('idle');
        this.jafarito.update(dt, this.elapsedSec + t, 0);
      }
    } else if (t < 3.4) {
      this.endingCutsceneStep = 0;
      // Shot 1: Wide low crane shot looking back from road beyond open iron gate
      this.camera.position.set(Math.sin(t * 0.4) * 1.4, 2.2 + t * 0.3, 55.5 - t * 0.6);
      this.camera.lookAt(0, 1.8, 43.0);
      this.jafarito.setAnimation('chase');
      this.jafarito.update(dt, this.elapsedSec + t, 3.8);
    } else if (t < 7.2) {
      if (this.endingCutsceneStep !== 1) {
        this.endingCutsceneStep = 1;
        this.lightningFlash = 1.0;
        jafaritoAudio.playThunder(0.96);
        this.emitHud();
      }
      // Shot 2: Dramatic angle revealing BOTH Jafarito behind the iron gate AND the shadowy sequel figure by the trees
      const u = t - 3.4;
      this.camera.position.set(-2.4 + u * 0.55, 1.85, 50.5);
      this.camera.lookAt(-1.2, 1.85, 42.2);
      this.jafarito.setAnimation('stop');
      this.jafarito.lookAtWorld(this.camera.position);
      this.jafarito.update(dt, this.elapsedSec + t, 0);
    } else {
      if (!this.endingEscapeVoicePlayed) {
        this.endingEscapeVoicePlayed = true;
        this.endingCutsceneStep = 2;
        jafaritoAudio.playVoiceLine('monologue_forever', { force: true });
        this.emitHud();
      }
      // Shot 3: Tight zoom on Jafarito's glowing single red eye under thunder before Victory Credits
      const u = Math.min(1, (t - 7.2) / 3.4);
      this.camera.position.set(0, 2.02, THREE.MathUtils.lerp(45.5, 42.6, u));
      this.camera.lookAt(0, 2.02, 41.0);
      this.jafarito.setSpeaking(true);
      this.jafarito.setAnimation('idle');
      this.jafarito.update(dt, this.elapsedSec + t, 0);
    }

    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 1.6);
    this.lightningLight.intensity = this.lightningFlash * 5.2;
    this.world.updateVisuals(dt, this.elapsedSec + t, this.camera.position, {
      secretShelfOpen: true,
      safeOpened: true,
      cabinChestOpened: true,
      altarSolved: true,
      stormIntensity: 1.9,
      lightningFlash: this.lightningFlash,
    });

    this.renderer.render(this.scene, this.camera);

    if (t >= 10.8) {
      this.gameEnded = true;
      this.endingCutsceneActive = false;
      jafaritoAudio.stopAmbience();
      jafaritoAudio.playVictoryDrone();
      this.callbacks.onVictory(Math.floor(this.elapsedSec), this.activeEndingId);
    }
  }

  private computePrompt(): {
    text: string | null;
    action: JafaritoHudSnapshot['promptAction'];
  } {
    if (this.activeHidingSpot) {
      return { text: 'اضغط [E / H] للخروج من المخبأ', action: 'hide' };
    }
    const p = this.findNearestPickup(2.4);
    if (p) return { text: `التقاط: ${p.labelAr}`, action: 'pickup' };

    if (!this.clockSolved && this.playerPos.distanceTo(this.world.clockPos) < 2.5) {
      return { text: 'فحص ساعة الجد القديمة [E]', action: 'clock' };
    }
    if (!this.secretShelfOpen && this.playerPos.distanceTo(this.world.bookLeverPos) < 2.6) {
      return { text: 'ترتيب المجلدات السرية [E]', action: 'books' };
    }
    if (!this.safeOpened && this.playerPos.distanceTo(this.world.safePos) < 2.6) {
      return { text: 'فتح الخزنة السرية [E]', action: 'safe' };
    }
    if (!this.cabinChestOpened && this.playerPos.distanceTo(this.world.cabinChestPos) < 2.6) {
      return {
        text: this.collectedItemIds.has('crowbar')
          ? 'كسر قفل صندوق الكوخ بالعتلة [E]'
          : 'صندوق مقفل — يحتاج العتلة الحديدية',
        action: 'cabin_chest',
      };
    }
    if (!this.altarSolved && this.playerPos.distanceTo(this.world.altarPos) < 3.0) {
      return { text: 'فحص مذبح الميداليات السري [E]', action: 'altar' };
    }
    if (this.playerPos.y >= 3.2 && this.playerPos.distanceTo(this.world.upperRitualPos) < 2.8) {
      return { text: 'تفعيل الختم الطقسي لطرد جعفريتو [E]', action: 'ritual_seal' };
    }
    if (this.playerPos.y <= -4.5 && this.playerPos.distanceTo(this.world.secretHatchPos) < 2.8) {
      return { text: 'فتح فتحة الطوارئ السفلية للهروب [E]', action: 'secret_hatch' };
    }
    if (!this.finalGateUnlocked && this.playerPos.distanceTo(this.world.finalGatePos) < 3.4) {
      return { text: 'فتح البوابة الحديدية الكبرى [E]', action: 'final_gate' };
    }
    const d = this.findNearestDoor(2.65);
    if (d) {
      return {
        text: d.isOpen ? `إغلاق ${d.labelAr}` : `فتح ${d.labelAr}`,
        action: 'door',
      };
    }
    const h = this.findNearestHidingSpot(2.35);
    if (h) {
      return { text: h.labelAr, action: 'hide' };
    }
    return { text: null, action: 'none' };
  }

  private computeObjective(): string {
    if (!this.collectedItemIds.has('foyer_gate_key')) {
      return 'الفصل 1: فتّش كوخ الحارس (يسار الطريق) للحصول على الفانوس ومفتاح القصر.';
    }
    if (!this.clockSolved) {
      return 'الفصل 2: ادخل القصر، اقرأ رسالة المعماري وحل لغز ساعة الجد في البهو.';
    }
    if (!this.collectedItemIds.has('library_key')) {
      return 'الفصل 2: التقط مفتاح المكتبة الأثرية من عند ساعة الجد وتوجه للجناح الشرقي.';
    }
    if (!this.secretShelfOpen) {
      return 'الفصل 3: افتح المكتبة، اقرأ الدفتر السري، ورتّب الكتب لفتح الجدار المخفي.';
    }
    if (!this.collectedItemIds.has('garden_gate_key')) {
      return 'الفصل 3: افتح خزنة الأرشيف باستخدام أرقام اللوحات (4 لوحات) للحصول على مفتاح الغابة.';
    }
    if (
      !this.collectedItemIds.has('crowbar') ||
      !this.collectedItemIds.has('medallion_sun') ||
      !this.collectedItemIds.has('medallion_moon')
    ) {
      return 'الفصل 4: اخرج عبر بوابة الغابة الغربية، واجمع العتلة وميداليتي الشمس والقمر!';
    }
    if (!this.collectedItemIds.has('medallion_eye')) {
      return 'الفصل 5: عُد للقصر واكسر قفل الأقبية، وابحث عن ميدالية العين في الأنفاق.';
    }
    if (!this.altarSolved || !this.collectedItemIds.has('master_storm_key')) {
      return 'الفصل 5: انزل للغرفة السرية الضخمة وضع الميداليات الثلاث على المذبح!';
    }
    if (!this.finalGateUnlocked) {
      return 'الفصل 6: اهرب عبر البوابة الكبرى (z=48)، أو فتحة القبو السفلية، أو ختم الغرفة الطقسية بالطابق العلوي!';
    }
    return 'الفصل 6: البوابة الحديدية مفتوحة! انطلق عبر الطريق وسط العاصفة الآن!';
  }

  private emitHud(): void {
    const prompt = this.computePrompt();
    const medals =
      (this.collectedItemIds.has('medallion_sun') ? 1 : 0) +
      (this.collectedItemIds.has('medallion_moon') ? 1 : 0) +
      (this.collectedItemIds.has('medallion_eye') ? 1 : 0);

    const chMeta = JAFARITO_CHAPTERS[this.chapterIndex - 1] || JAFARITO_CHAPTERS[0];

    this.callbacks.onHudUpdate({
      stamina: Math.round(this.stamina),
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      hasLantern: this.collectedItemIds.has('storm_lantern'),
      noiseLevel: Math.round(this.noiseLevel),
      isHiding: Boolean(this.activeHidingSpot),
      isCrouching: this.isCrouching,
      hidingLabelAr: this.activeHidingSpot?.labelAr ?? null,
      monsterState: this.monsterState,
      monsterDistance: Math.round(this.monsterPos.distanceTo(this.playerPos) * 10) / 10,
      elapsedSec: Math.floor(this.elapsedSec),
      chapterIndex: this.chapterIndex,
      chapterTitleAr: chMeta.titleAr,
      collectedItemIds: Array.from(this.collectedItemIds),
      solvedPuzzleIds: Array.from(this.solvedPuzzleIds),
      hasCrowbar: this.collectedItemIds.has('crowbar'),
      hasMasterKey: this.collectedItemIds.has('master_storm_key'),
      medallionsCount: medals,
      finalGateUnlocked: this.finalGateUnlocked,
      endingCutsceneActive: this.endingCutsceneActive,
      endingCutsceneStep: this.endingCutsceneStep,
      endingId: this.activeEndingId,
      promptTextAr: prompt.text,
      promptAction: prompt.action,
      objectiveAr: this.computeObjective(),
      alertToastAr: this.alertToastAr,
      lastPickedItemId: this.lastPickedItemId,
    });
  }

  private loop = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    const pad = gamepadManager.poll(this.settings.psBindings);
    if (pad.optionsJustPressed || pad.actions.pause.justPressed) {
      this.callbacks.onRequestPause();
    }

    if (this.paused || this.gameEnded) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.endingCutsceneActive) {
      this.updateEndingCutscene(dt);
      return;
    }

    if (this.captureSequenceTimer > 0) {
      this.captureSequenceTimer -= dt;
      const headLook = new THREE.Vector3(this.monsterPos.x, this.monsterPos.y + 2.0, this.monsterPos.z);
      const camAnchor = headLook
        .clone()
        .add(new THREE.Vector3(Math.sin(this.monsterYaw) * 1.18, -0.08, Math.cos(this.monsterYaw) * 1.18));
      this.camera.position.lerp(camAnchor, 1 - Math.exp(-16 * dt));
      this.camera.lookAt(headLook);
      this.jafarito.setSpeaking(true);
      this.jafarito.setAnimation('chase');
      this.jafarito.update(dt, this.elapsedSec + (1.45 - this.captureSequenceTimer), 5);
      this.renderer.render(this.scene, this.camera);
      if (this.captureSequenceTimer <= 0) {
        this.gameEnded = true;
        jafaritoAudio.stopAmbience();
        this.callbacks.onGameOver('أمسك بك السفاح جعفريتو!', Math.floor(this.elapsedSec));
      }
      return;
    }

    this.elapsedSec += dt;
    if (this.elapsedSec > 1.0 && !this.triggeredStoryBeats.has('ch1_storm_arrival')) {
      this.triggerStoryBeat('ch1_storm_arrival');
    }
    if (this.playerPos.y < -2.2 && !this.triggeredStoryBeats.has('ch5_catacomb_chamber')) {
      this.triggerStoryBeat('ch5_catacomb_chamber');
    }
    if (this.altarSolved && this.playerPos.y >= -0.3 && this.playerPos.z < -16.0) {
      this.triggerStoryBeat('ch6_final_gate');
      if (this.monsterPos.distanceTo(this.playerPos) > 26) {
        // Ambush tension: Jafarito sprints onto the front yard road for final gate pursuit!
        this.monsterPos.set(0, 0, 22.0);
        this.monsterState = 'search';
        this.monsterInvestigatePos = this.playerPos.clone();
      }
    }

    const stormIntensity = this.chapterIndex >= 6 ? 1.85 : this.chapterIndex === 4 ? 1.4 : 0.8;
    const outdoor = this.world.isOutsideArea(this.playerPos);
    jafaritoAudio.setEnvironmentExposure(
      outdoor ? 1.0 : this.playerPos.y < -1.5 ? 0.08 : 0.28
    );

    // Thunderstorm Lightning + Audio Roll
    this.thunderTimer -= dt * (0.75 + stormIntensity * 0.45);
    if (this.thunderTimer <= 0) {
      this.thunderTimer = 14 + Math.random() * 14;
      this.lightningFlash = outdoor ? 1.0 : 0.55;
      jafaritoAudio.playThunder(outdoor ? 0.94 : 0.45);
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 1.9);
    this.lightningLight.intensity = this.lightningFlash * (outdoor ? 4.8 : 1.5);

    if (this.alertToastTimer > 0) {
      this.alertToastTimer -= dt;
      if (this.alertToastTimer <= 0) this.alertToastAr = null;
    }

    if (pad.actions.flashlight.justPressed) this.toggleFlashlight();
    if (pad.actions.interact.justPressed) this.triggerInteract();
    if (pad.actions.hide.justPressed) this.toggleHide();
    if (pad.actions.crouch.justPressed) this.toggleCrouch();

    if (Math.abs(pad.lookX) > 0.01 || Math.abs(pad.lookY) > 0.01) {
      const lookSens = 2.4 * (this.settings.cameraSensitivity || 1);
      this.yaw -= pad.lookX * lookSens * dt;
      this.pitch = THREE.MathUtils.clamp(this.pitch - pad.lookY * lookSens * dt, -1.25, 1.25);
    }

    // Smooth Player Kinematics
    let inX = this.touchMoveX + pad.moveX;
    let inY = this.touchMoveY - pad.moveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inY -= 1;

    const moving = Math.hypot(inX, inY) > 0.1 && !this.activeHidingSpot;
    const wantSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprinting || pad.r2Down) &&
      !this.isCrouching &&
      moving &&
      this.stamina > 2;

    if (wantSprint) {
      this.stamina = Math.max(0, this.stamina - this.tuning.staminaDrainPerSec * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + this.tuning.staminaRegenPerSec * dt);
    }

    let targetVelX = 0;
    let targetVelZ = 0;
    if (moving) {
      const len = Math.hypot(inX, inY);
      const nx = inX / Math.max(1, len);
      const ny = inY / Math.max(1, len);
      const moveSpeed = wantSprint ? 5.45 : this.isCrouching ? 2.15 : 3.55;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      targetVelX = (-sinY * ny + cosY * nx) * moveSpeed;
      targetVelZ = (-cosY * ny - sinY * nx) * moveSpeed;

      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = wantSprint ? 0.31 : this.isCrouching ? 0.62 : 0.45;
        jafaritoAudio.playFootstep(wantSprint, !outdoor && this.playerPos.y >= -0.2);
      }

      const targetNoise = wantSprint ? 88 : this.isCrouching ? 10 : 38;
      this.noiseLevel = THREE.MathUtils.damp(this.noiseLevel, targetNoise, 8, dt);
    } else {
      this.noiseLevel = THREE.MathUtils.damp(this.noiseLevel, 0, 7, dt);
    }

    this.velX = THREE.MathUtils.damp(this.velX, targetVelX, 15, dt);
    this.velZ = THREE.MathUtils.damp(this.velZ, targetVelZ, 15, dt);

    if (Math.abs(this.velX) > 0.004 || Math.abs(this.velZ) > 0.004) {
      const candX = this.playerPos.x + this.velX * dt;
      if (!this.collidesAt(candX, this.playerPos.y, this.playerPos.z)) {
        this.playerPos.x = candX;
      } else {
        this.velX = 0;
      }
      const candZ = this.playerPos.z + this.velZ * dt;
      if (!this.collidesAt(this.playerPos.x, this.playerPos.y, candZ)) {
        this.playerPos.z = candZ;
      } else {
        this.velZ = 0;
      }
      this.playerPos.y = THREE.MathUtils.damp(
        this.playerPos.y,
        this.world.getFloorHeightAt(this.playerPos.x, this.playerPos.z, this.playerPos.y),
        16,
        dt
      );
    }

    const actualSpeed = Math.hypot(this.velX, this.velZ);
    this.strideClock += dt * (actualSpeed > 0.25 ? actualSpeed * 2.3 : 1.4);

    // Check Final Escape Trigger across Huge Iron Storm Gate (z >= 49.5)
    if (this.finalGateUnlocked && this.playerPos.z >= 49.5 && Math.abs(this.playerPos.x) < 4.5) {
      this.startInEngineEndingCutscene('escape');
      return;
    }

    // Flashlight Battery (Slowed 40% if Storm Lantern is owned)
    if (this.flashlightOn) {
      const drainRate = this.collectedItemIds.has('storm_lantern') ? 0.58 : 0.95;
      this.battery = Math.max(0, this.battery - drainRate * dt);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        jafaritoAudio.playFlashlightToggle();
        this.showToast('نفدت بطارية الكشاف!');
      }
    }
    let spotIntensity = this.flashlightOn ? 5.6 : 0;
    if (this.flashlightOn && this.battery < 16) {
      spotIntensity = Math.sin(this.elapsedSec * 29) > 0 ? 3.4 : 0.4;
    }
    this.flashlightSpot.intensity = spotIntensity;
    const bobAmp = actualSpeed > 0.35 ? Math.min(0.016, actualSpeed * 0.003) : 0.003;
    this.flashlightGroup.position.y = THREE.MathUtils.damp(
      this.flashlightGroup.position.y,
      -0.22 + Math.sin(this.strideClock) * bobAmp,
      14,
      dt
    );
    this.flashlightGroup.position.x = THREE.MathUtils.damp(
      this.flashlightGroup.position.x,
      -0.26 + Math.cos(this.strideClock * 0.5) * bobAmp * 0.5,
      14,
      dt
    );

    const targetEyeHeight = this.activeHidingSpot
      ? this.activeHidingSpot.kind === 'closet'
        ? 1.48
        : 0.62
      : this.isCrouching
      ? 0.98
      : 1.62;
    this.smoothEyeHeight = THREE.MathUtils.damp(this.smoothEyeHeight, targetEyeHeight, 12, dt);
    const camHeadBob =
      !this.activeHidingSpot && actualSpeed > 0.35 ? Math.sin(this.strideClock) * 0.028 : 0;
    this.smoothYaw = THREE.MathUtils.damp(this.smoothYaw, this.yaw, 28, dt);
    this.smoothPitch = THREE.MathUtils.damp(this.smoothPitch, this.pitch, 28, dt);

    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + this.smoothEyeHeight + camHeadBob,
      this.playerPos.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.smoothYaw;
    this.camera.rotation.x = this.smoothPitch;

    this.world.updateVisuals(dt, this.elapsedSec, this.playerPos, {
      secretShelfOpen: this.secretShelfOpen,
      safeOpened: this.safeOpened,
      cabinChestOpened: this.cabinChestOpened,
      altarSolved: this.altarSolved,
      stormIntensity,
      lightningFlash: this.lightningFlash,
    });

    if (!this.isOnlineCoop || this.isCoopHost) {
      this.updateMonsterAI(dt);
    } else {
      this.jafarito.root.position.lerp(this.monsterPos, 1 - Math.exp(-12 * dt));
      this.jafarito.root.rotation.y = this.monsterYaw;
      this.jafarito.setAnimation(this.monsterAnim);
      this.jafarito.update(dt, this.elapsedSec, 3);
    }

    const mDist = this.jafarito.root.position.distanceTo(this.playerPos);
    if (mDist < 13) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const prox = 1 - mDist / 13;
        this.heartbeatTimer = Math.max(0.45, 1.25 - prox * 0.78);
        jafaritoAudio.playHeartbeat(0.25 + prox * 0.75);
      }
    }

    for (const vis of this.remoteSurvivors.values()) {
      vis.group.position.lerp(vis.targetPos, 1 - Math.exp(-12 * dt));
      vis.group.rotation.y = vis.targetYaw;
    }

    if (this.isOnlineCoop) {
      this.netSyncTimer -= dt;
      if (this.netSyncTimer <= 0) {
        this.netSyncTimer = 0.085;
        this.callbacks.onEmitPlayerState?.({
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          flashlightOn: this.flashlightOn,
          hiding: Boolean(this.activeHidingSpot),
        });
        if (this.isCoopHost) {
          this.callbacks.onEmitMonsterState?.({
            x: this.monsterPos.x,
            y: this.monsterPos.y,
            z: this.monsterPos.z,
            yaw: this.monsterYaw,
            anim: this.monsterAnim,
            state: this.monsterState,
          });
        }
      }
    }

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.1;
      this.emitHud();
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('click', this.handleCanvasClick);
    this.exitLock();
    jafaritoAudio.stopAmbience();
    this.jafarito.dispose();
    this.world.dispose();
    for (const g of this.flashlightMeshGeoms) g.dispose();
    for (const m of this.flashlightMeshMats) m.dispose();
    for (const vis of this.remoteSurvivors.values()) {
      this.disposeRemoteSurvivor(vis);
    }
    this.remoteSurvivors.clear();
    this.envRT?.dispose();
    this.pmremGen?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
