import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gamepadManager } from '../input/gamepadManager';
import { getGraphicsPreset } from '../systems/graphicsConfig';
import {
  buildSafeRoomEnvironment,
  createSafeWebGLRenderer,
  detectSoftwareWebGL,
  getSafeMountSize,
  isConstrainedMobileGpu,
} from '../systems/webglSupport';
import {
  GameSettings,
  JafaritoAnimName,
  JafaritoCheckpointData,
  JafaritoDifficulty,
} from '../types';
import {
  buildHauntedHouseWorld,
  DoorRuntime,
  HauntedHouseWorld,
  HidingSpotDef,
  HousePickupItem,
} from './hauntedHouse3d';
import { jafaritoAudio } from './jafaritoAudio';
import { createJafaritoRig, JafaritoRigController } from './jafaritoRig3d';
import {
  GAMEPLAY_STORY_BEATS,
  JafaritoStoryBeat,
  JafaritoStoryBeatId,
} from './jafaritoStory';

export interface JafaritoHudSnapshot {
  stamina: number;
  battery: number;
  flashlightOn: boolean;
  noiseLevel: number;
  isHiding: boolean;
  isCrouching: boolean;
  hidingLabelAr: string | null;
  monsterState: 'patrol' | 'listen' | 'search' | 'chase' | 'doorInteract';
  monsterDistance: number;
  elapsedSec: number;
  fusesCollected: number;
  fusesPlaced: number;
  breakerFixed: boolean;
  hasCrowbar: boolean;
  shedCrateOpened: boolean;
  hasStudyKey: boolean;
  hasMasterKey: boolean;
  keypadCode: string | null;
  frontDoorUnlocked: boolean;
  promptTextAr: string | null;
  promptAction: 'door' | 'pickup' | 'hide' | 'breaker' | 'crate' | 'front_door' | 'none';
  objectiveAr: string;
  alertToastAr: string | null;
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
    patrolSpeed: 1.3,
    chaseSpeed: 2.35,
    visionRange: 8.8,
    visionCos: 0.56,
    hearingMultiplier: 0.42,
    doorOpenDelay: 2.5,
    searchDuration: 3.6,
    detectsFlashlight: false,
    staminaDrainPerSec: 4.8,
    staminaRegenPerSec: 32,
  },
  medium: {
    patrolSpeed: 2.65,
    chaseSpeed: 4.55,
    visionRange: 14.5,
    visionCos: 0.38,
    hearingMultiplier: 1.0,
    doorOpenDelay: 1.05,
    searchDuration: 8.0,
    detectsFlashlight: false,
    staminaDrainPerSec: 24,
    staminaRegenPerSec: 14,
  },
  hard: {
    patrolSpeed: 3.15,
    chaseSpeed: 5.25,
    visionRange: 17.5,
    visionCos: 0.25,
    hearingMultiplier: 1.45,
    doorOpenDelay: 0.68,
    searchDuration: 11.5,
    detectsFlashlight: true,
    staminaDrainPerSec: 24,
    staminaRegenPerSec: 14,
  },
  impossible: {
    patrolSpeed: 3.7,
    chaseSpeed: 6.05,
    visionRange: 21.0,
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
  onOpenBreakerPuzzle: () => void;
  onOpenKeypadModal: () => void;
  onRequestPause: () => void;
  onCheckpointUpdate?: (cp: JafaritoCheckpointData) => void;
  onGameOver: (reasonAr: string, elapsedSec: number) => void;
  onVictory: (elapsedSec: number) => void;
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
  keypadSecretCode?: string;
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
  private keypadSecret: string;
  private callbacks: JafaritoEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGen: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private hemiLight: THREE.HemisphereLight;
  private world: HauntedHouseWorld;
  private jafarito: JafaritoRigController;

  // Left-hand 3D flashlight rig
  private flashlightGroup: THREE.Group;
  private flashlightSpot: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightMeshMats: THREE.Material[] = [];
  private flashlightMeshGeoms: THREE.BufferGeometry[] = [];

  // Player state & smooth movement kinematics
  private playerPos = new THREE.Vector3(0, 0, 9.6);
  private velX = 0;
  private velZ = 0;
  private yaw = Math.PI; // Facing into grand marble foyer initially (toward -Z)
  private pitch = 0;
  private smoothYaw = Math.PI;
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

  // Inventory & Progression
  private fusesCollected = 0;
  private fusesPlaced = 0;
  private breakerFixed = false;
  private hasCrowbar = false;
  private shedCrateOpened = false;
  private hasStudyKey = false;
  private hasMasterKey = false;
  private foundKeypadNote = false;
  private frontDoorUnlocked = false;

  // Monster AI state
  private monsterPos = new THREE.Vector3(-6.4, 0, -5.0);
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

  // Input flags
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprinting = false;
  private paused = false;
  private gameEnded = false;
  private captureSequenceTimer = 0;
  private elapsedSec = 0;
  private footstepTimer = 0;
  private monsterStepTimer = 0.6;
  private heartbeatTimer = 0;
  private thunderTimer = 18;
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
  private isSoftwareGl: boolean;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, options: JafaritoEngineOptions) {
    this.container = container;
    this.difficulty = options.difficulty;
    this.tuning = DIFFICULTY_TUNING[options.difficulty];
    this.settings = options.settings;
    this.isOnlineCoop = Boolean(options.isOnlineCoop);
    this.isCoopHost = options.isCoopHost ?? true;
    this.keypadSecret = options.keypadSecretCode || '4729';
    this.callbacks = options.callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    const constrainedGpu = isConstrainedMobileGpu();

    const { width: w, height: h } = getSafeMountSize(container);

    const preset = getGraphicsPreset(this.settings.graphicsQuality, this.isSoftwareGl);
    this.renderer = createSafeWebGLRenderer({
      antialias: !this.isSoftwareGl && !constrainedGpu && preset.antialias,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
    this.renderer.setPixelRatio(dpr * (this.settings.renderScale ?? 1));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !constrainedGpu && preset.shadowEnabled;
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
    this.scene.background = new THREE.Color(isImpossible ? '#010102' : '#080709');
    const fogDensity =
      options.difficulty === 'easy'
        ? 0.02
        : options.difficulty === 'medium'
        ? 0.03
        : options.difficulty === 'hard'
        ? 0.044
        : 0.095;
    this.scene.fog = new THREE.FogExp2(isImpossible ? '#010103' : '#0b090a', fogDensity);

    if (!this.isSoftwareGl && !constrainedGpu) {
      const builtEnv = buildSafeRoomEnvironment(this.renderer, new RoomEnvironment(), 0.04);
      if (builtEnv) {
        this.pmremGen = builtEnv.pmrem;
        this.envRT = builtEnv.envRT;
        this.scene.environment = builtEnv.envRT.texture;
        this.scene.environmentIntensity =
          options.difficulty === 'easy'
            ? 0.42
            : options.difficulty === 'medium'
            ? 0.3
            : options.difficulty === 'hard'
            ? 0.18
            : 0.02;
      }
    }

    this.camera = new THREE.PerspectiveCamera(this.settings.fov ?? 72, w / h, 0.08, 88);
    this.scene.add(this.camera);

    // House ambient light strictly matched to difficulty (pitch-black in impossible)
    const hemiIntensity =
      options.difficulty === 'easy'
        ? 0.62
        : options.difficulty === 'medium'
        ? 0.46
        : options.difficulty === 'hard'
        ? 0.28
        : 0.02;
    this.hemiLight = new THREE.HemisphereLight(
      isImpossible ? '#05060a' : '#78716c',
      isImpossible ? '#010102' : '#261a14',
      hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Build 3-story Haunted House & apply lighting mode
    this.world = buildHauntedHouseWorld();
    this.world.setLightingDifficulty(options.difficulty, false);
    this.scene.add(this.world.group);

    // Build Bone-Rigged Jafarito Monster
    this.jafarito = createJafaritoRig();
    if (options.difficulty === 'impossible') {
      this.monsterPos.set(0, 0, -6.5);
    } else {
      this.monsterPos.set(-9.2, 4.0, -6.2);
    }
    this.jafarito.root.position.copy(this.monsterPos);
    this.scene.add(this.jafarito.root);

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

    // Positioned cleanly in bottom-left hand view
    this.flashlightGroup.position.set(-0.26, -0.22, -0.38);
    this.flashlightGroup.rotation.set(0.05, 0.08, 0);
    this.camera.add(this.flashlightGroup);

    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, 0, -10);
    this.camera.add(this.flashlightTarget);

    this.flashlightSpot = new THREE.SpotLight('#fff7db', 5.2, 28, Math.PI * 0.22, 0.45, 1.35);
    this.flashlightSpot.position.set(-0.24, -0.18, -0.42);
    this.flashlightSpot.target = this.flashlightTarget;
    this.flashlightSpot.castShadow = !this.isSoftwareGl && !constrainedGpu && preset.shadowEnabled;
    this.flashlightSpot.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.flashlightSpot.shadow.bias = -0.0005;
    this.flashlightSpot.shadow.normalBias = 0.02;
    this.camera.add(this.flashlightSpot);

    // Restore optional checkpoint progress if resuming
    if (options.initialCheckpoint) {
      this.applyCheckpointState(options.initialCheckpoint);
    }
    this.world.setLightingDifficulty(options.difficulty, this.breakerFixed);

    // Spawn house listeners
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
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
    this.fusesPlaced = cp.fusesPlaced;
    this.breakerFixed = cp.breakerFixed;
    this.hasStudyKey = cp.hasStudyKey;
    this.hasMasterKey = cp.hasMasterKey;
    this.hasCrowbar = cp.hasCrowbar;
    this.foundKeypadNote = cp.foundKeypadCode;
    if (cp.breakerFixed) {
      this.fusesCollected = 3;
    }
  }

  private showToast(msg: string): void {
    this.alertToastAr = msg;
    this.alertToastTimer = 3.2;
  }

  private triggerStoryBeat(id: JafaritoStoryBeatId): void {
    if (this.triggeredStoryBeats.has(id)) return;
    this.triggeredStoryBeats.add(id);
    this.callbacks.onStoryBeat?.(GAMEPLAY_STORY_BEATS[id]);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextRestored = () => {
    this.handleResize();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const { width: w, height: h } = getSafeMountSize(this.container);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleCanvasClick = () => {
    jafaritoAudio.unlock();
    if (
      !this.paused &&
      !this.gameEnded &&
      document.pointerLockElement !== this.renderer.domElement &&
      !('ontouchstart' in window && window.matchMedia?.('(pointer: coarse)').matches)
    ) {
      this.renderer.domElement.requestPointerLock?.();
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0) return;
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
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0) return;
    if (e.code === 'KeyF') {
      this.toggleFlashlight();
    } else if (e.code === 'KeyE') {
      this.triggerInteract();
    } else if (e.code === 'KeyH') {
      this.toggleHide();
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
    const constrainedGpu = isConstrainedMobileGpu();
    const preset = getGraphicsPreset(settings.graphicsQuality, this.isSoftwareGl);
    this.camera.fov = settings.fov ?? 72;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
    this.renderer.setPixelRatio(dpr * (settings.renderScale ?? 1));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !constrainedGpu && preset.shadowEnabled;
    this.flashlightSpot.castShadow = !this.isSoftwareGl && !constrainedGpu && preset.shadowEnabled;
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
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0) return;
    const sens = 0.0042 * (this.settings.cameraSensitivity || 1);
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.25, 1.25);
  }

  public toggleFlashlight(): void {
    jafaritoAudio.playFlashlightToggle();
    if (this.battery <= 0.5) {
      this.flashlightOn = false;
      this.showToast('بطارية الكشاف فارغة! ابحث عن بطارية احتياطية.');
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
    // If Jafarito currently has clear line-of-sight, it remembers seeing you hide!
    if (this.monsterState === 'chase' && this.monsterPos.distanceTo(spot.standPos) < 9.5) {
      this.witnessedHidingSpotId = spot.id;
    } else {
      this.witnessedHidingSpotId = null;
    }
    jafaritoAudio.playDoorSound('close');
    this.emitHud();
  }

  public completeBreakerPuzzle(): void {
    if (this.breakerFixed) return;
    this.breakerFixed = true;
    this.fusesPlaced = 3;
    this.world.setLightingDifficulty(this.difficulty, true);
    jafaritoAudio.playBreakerSpark();
    this.showToast('تم تشغيل الكهرباء ولوحة الباب الرئيسي!');
    this.triggerStoryBeat('power_restored');
    this.callbacks.onEmitWorldEvent?.('breaker_fixed', 'breaker_box', true);
    this.saveCheckpoint();
    this.emitHud();
  }

  public submitKeypadCode(entered: string): boolean {
    if (entered.trim() !== this.keypadSecret) {
      jafaritoAudio.playKeypadTone('error');
      this.showToast('الرمز السري غير صحيح!');
      return false;
    }
    if (!this.hasMasterKey) {
      jafaritoAudio.playKeypadTone('error');
      this.showToast('الكود صحيح لكنك تحتاج المفتاح الرئيسي لفتح القفل!');
      return false;
    }
    jafaritoAudio.playKeypadTone('success');
    this.frontDoorUnlocked = true;
    const front = this.world.doors.find((d) => d.id === 'front_exit_door');
    if (front) {
      front.lockedKey = 'none';
      front.isOpen = true;
    }
    this.showToast('تم فتح الباب الرئيسي! اهرب عبر ممر الحديقة الآن!');
    this.triggerStoryBeat('final_sprint');
    this.callbacks.onEmitWorldEvent?.('front_door_unlocked', 'front_exit_door', true);
    this.emitHud();
    return true;
  }

  public triggerInteract(): void {
    if (this.paused || this.gameEnded || this.captureSequenceTimer > 0) return;

    // If hiding, exit hiding spot
    if (this.activeHidingSpot) {
      this.toggleHide();
      return;
    }

    // 1. Check nearby Pickup Item
    const pickup = this.findNearestPickup(2.35);
    if (pickup) {
      this.collectPickup(pickup, true);
      return;
    }

    // 2. Check Shed Wooden Crate (requires Crowbar)
    if (!this.shedCrateOpened && this.playerPos.distanceTo(this.world.shedCratePos) < 2.6) {
      if (!this.hasCrowbar) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('الصندوق مغلق بمسامير — تحتاج العتلة الحديدية (Crowbar)!');
      } else {
        this.shedCrateOpened = true;
        jafaritoAudio.playDoorSound('slam');
        this.showToast('تم فتح الصندوق! خذ مفتاح مكتب جعفريتو من داخله.');
        this.triggerStoryBeat('shed_opened');
        this.callbacks.onEmitWorldEvent?.('shed_crate_opened', 'shed_crate', true);
      }
      this.emitHud();
      return;
    }

    // 3. Check Breaker Box in Basement
    if (this.playerPos.distanceTo(this.world.breakerPos) < 2.5) {
      if (this.breakerFixed) {
        this.showToast('لوحة الكهرباء تعمل بالفعل.');
      } else if (this.fusesCollected < 3) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast(`تحتاج ${3 - this.fusesCollected} فيوزات إضافية لإصلاح لوحة الكهرباء!`);
      } else {
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock?.();
        }
        this.callbacks.onOpenBreakerPuzzle();
      }
      return;
    }

    // 4. Check Front Escape Door
    const frontDoor = this.world.doors.find((d) => d.id === 'front_exit_door');
    if (frontDoor && this.playerPos.distanceTo(this.world.frontDoorPos) < 2.6) {
      if (!this.breakerFixed) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('لوحة الباب مفصولة! أصلح لوحة الكهرباء في القبو أولاً.');
      } else if (!this.frontDoorUnlocked) {
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock?.();
        }
        this.callbacks.onOpenKeypadModal();
      } else {
        frontDoor.isOpen = true;
        jafaritoAudio.playDoorSound('open');
      }
      return;
    }

    // 5. Check Nearby Hinged Door
    const door = this.findNearestDoor(2.55);
    if (door) {
      if (door.lockedKey === 'study_key' && !this.hasStudyKey) {
        jafaritoAudio.playDoorSound('locked');
        this.showToast('باب المكتب مقفل! ابحث عن مفتاح المكتب داخل صندوق المخزن.');
        return;
      }
      if (door.lockedKey === 'study_key' && this.hasStudyKey) {
        door.lockedKey = 'none';
        this.showToast('تم فتح قفل مكتب جعفريتو!');
        this.triggerStoryBeat('study_unlocked');
      }
      door.isOpen = !door.isOpen;
      jafaritoAudio.playDoorSound(door.isOpen ? 'open' : 'close');
      this.noiseLevel = Math.min(100, this.noiseLevel + 26);
      this.callbacks.onEmitWorldEvent?.('door_toggle', door.id, door.isOpen);
      this.emitHud();
      return;
    }

    // 6. Check Nearby Hiding Spot
    const hideSpot = this.findNearestHidingSpot(2.35);
    if (hideSpot) {
      this.enterHidingSpot(hideSpot);
    }
  }

  private collectPickup(item: HousePickupItem, emitNet: boolean): void {
    if (item.collected) return;
    item.collected = true;
    jafaritoAudio.playPickup();

    switch (item.kind) {
      case 'fuse':
        this.fusesCollected = Math.min(3, this.fusesCollected + 1);
        this.showToast(`تم التقاط فيوز كهربائي (${this.fusesCollected}/3)`);
        if (this.fusesCollected === 1) this.triggerStoryBeat('first_fuse');
        break;
      case 'crowbar':
        this.hasCrowbar = true;
        this.showToast('تم التقاط العتلة الحديدية (Crowbar)!');
        break;
      case 'study_key':
        this.hasStudyKey = true;
        this.showToast('تم التقاط مفتاح مكتب جعفريتو!');
        break;
      case 'master_key':
        this.hasMasterKey = true;
        this.showToast('تم التقاط المفتاح الرئيسي للهروب!');
        break;
      case 'keypad_note':
        this.foundKeypadNote = true;
        this.showToast(`الرمز السري للباب الرئيسي: ${this.keypadSecret}`);
        this.triggerStoryBeat('study_unlocked');
        break;
      case 'battery':
        this.battery = Math.min(100, this.battery + 45);
        this.showToast('تم شحن الكشاف (+45% بطارية)!');
        break;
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
      fusesPlaced: this.fusesPlaced,
      breakerFixed: this.breakerFixed,
      hasStudyKey: this.hasStudyKey,
      hasMasterKey: this.hasMasterKey,
      hasCrowbar: this.hasCrowbar,
      foundKeypadCode: this.foundKeypadNote,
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
    } else if (kind === 'breaker_fixed') {
      this.breakerFixed = true;
      this.fusesPlaced = 3;
      this.fusesCollected = 3;
      this.world.setLightingDifficulty(this.difficulty, true);
    } else if (kind === 'shed_crate_opened') {
      this.shedCrateOpened = true;
    } else if (kind === 'front_door_unlocked') {
      this.frontDoorUnlocked = true;
      const front = this.world.doors.find((d) => d.id === 'front_exit_door');
      if (front) {
        front.lockedKey = 'none';
        front.isOpen = true;
      }
    }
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
          targetPos: new THREE.Vector3(m.x ?? 0, m.y ?? 0, m.z ?? 7),
          targetYaw: m.yaw ?? 0,
        };
        this.remoteSurvivors.set(m.uid, vis);
      }
      vis.targetPos.set(m.x ?? 0, m.y ?? 0, m.z ?? 7);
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

  private findNearestPickup(maxDist: number): HousePickupItem | null {
    let best: HousePickupItem | null = null;
    let bestD = maxDist;
    for (const p of this.world.pickups) {
      if (p.collected) continue;
      if (p.id === 'study_key' && !this.shedCrateOpened) continue;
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
      const midX = d.axis === 'x' ? d.hingePos.x + d.width * 0.5 : d.hingePos.x;
      const midZ = d.axis === 'z' ? d.hingePos.z + d.width * 0.5 : d.hingePos.z;
      const dist = Math.hypot(this.playerPos.x - midX, this.playerPos.z - midZ) + Math.abs(this.playerPos.y - d.hingePos.y) * 1.4;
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
      const dist = Math.hypot(this.playerPos.x - h.standPos.x, this.playerPos.z - h.standPos.z) + Math.abs(this.playerPos.y - h.floorY) * 1.6;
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
    this.monsterPath = this.world.findPathWaypoints(this.monsterPos, this.world.waypoints.get(goal)!.pos);
    this.monsterPathIdx = 0;
  }

  private updateMonsterAI(dt: number): void {
    const distToPlayer = this.monsterPos.distanceTo(this.playerPos);
    const sameFloor = Math.abs(this.monsterPos.y - this.playerPos.y) < 1.9;

    // Vision detection (blocked if player cleanly hidden and unwitnessed)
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
        // Check closed doors along sightline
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
      distToPlayer < 17.5 &&
      this.elapsedSec - this.lastHeardAt > 2.2
    ) {
      this.lastHeardAt = this.elapsedSec;
      if (this.monsterState !== 'chase') {
        this.monsterState = 'listen';
        this.monsterListenTimer = 1.1;
        this.monsterInvestigatePos = this.playerPos.clone();
        this.monsterPath = this.world.findPathWaypoints(this.monsterPos, this.playerPos);
        this.monsterPathIdx = 0;
        if (this.elapsedSec > 5) {
          jafaritoAudio.playVoiceLine('house_intruder');
        }
      }
    }

    // Periodic spooky stalking voice & heavy spider-step thuds
    if (!this.introVoicePlayed && this.elapsedSec > 3.2) {
      this.introVoicePlayed = true;
      jafaritoAudio.playVoiceLine('house_intruder');
    } else if (
      this.monsterState !== 'chase' &&
      distToPlayer < 11.5 &&
      this.elapsedSec >= this.nextTauntAt
    ) {
      this.nextTauntAt = this.elapsedSec + 17 + Math.random() * 9;
      jafaritoAudio.playVoiceLine(Math.random() < 0.65 ? 'laugh_taunt' : 'monologue_forever');
    }

    // Check lethal capture!
    if (
      distToPlayer < 1.48 &&
      Math.abs(this.monsterPos.y - this.playerPos.y) < 1.7 &&
      !playerHiddenSafe
    ) {
      this.triggerCaptureSequence('أمسك بك السفاح جعفريتو!');
      return;
    }

    // Handle active door interaction state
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
        this.monsterState =
          this.elapsedSec - this.lastSawPlayerAt < 3 ? 'chase' : 'search';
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

    // Determine target position & speed
    let targetPos: THREE.Vector3 | null = null;
    let speed = this.tuning.patrolSpeed;

    if (this.monsterState === 'chase') {
      speed = this.tuning.chaseSpeed;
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
      speed = this.tuning.patrolSpeed * 1.28;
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

        // Check if blocked by a closed hinged Door -> enter doorInteract!
        for (const d of this.world.doors) {
          if (d.isOpen) continue;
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
    if (canSeePlayer || distToPlayer < 9) {
      this.jafarito.lookAtWorld(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.5, this.playerPos.z));
    }
    this.jafarito.setSpeaking(jafaritoAudio.isVoicePlaying());
    this.jafarito.setAnimation(this.monsterAnim);
    this.jafarito.update(dt, this.elapsedSec, speed);

    if (this.monsterAnim === 'walk' || this.monsterAnim === 'search' || this.monsterAnim === 'chase') {
      this.monsterStepTimer -= dt;
      if (this.monsterStepTimer <= 0) {
        this.monsterStepTimer = this.monsterAnim === 'chase' ? 0.34 : 0.62;
        jafaritoAudio.playMonsterFootstep(distToPlayer);
      }
    }
  }

  private triggerCaptureSequence(reasonAr: string): void {
    if (this.captureSequenceTimer > 0 || this.gameEnded) return;
    this.captureSequenceTimer = 1.45;
    jafaritoAudio.playCaptureSting();
    jafaritoAudio.playVoiceLine('caught_laugh', { force: true });
    gamepadManager.rumble(0.9, 0.9, 420);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    // Snap dramatic lighting onto Jafarito's face
    this.flashlightOn = true;
    this.flashlightSpot.intensity = 6.5;
    this.showToast(reasonAr);
  }

  private computePrompt(): {
    text: string | null;
    action: JafaritoHudSnapshot['promptAction'];
  } {
    if (this.activeHidingSpot) {
      return { text: 'اضغط [E / H] للخروج من المخبأ', action: 'hide' };
    }
    const p = this.findNearestPickup(2.35);
    if (p) return { text: `التقاط: ${p.labelAr}`, action: 'pickup' };

    if (!this.shedCrateOpened && this.playerPos.distanceTo(this.world.shedCratePos) < 2.6) {
      return {
        text: this.hasCrowbar
          ? 'كسر صندوق المخزن بالعتلة [E]'
          : 'صندوق مقفل — يحتاج العتلة الحديدية',
        action: 'crate',
      };
    }
    if (this.playerPos.distanceTo(this.world.breakerPos) < 2.5) {
      return {
        text: this.breakerFixed
          ? 'لوحة الكهرباء تعمل ✓'
          : `فحص لوحة الكهرباء (${this.fusesCollected}/3 فيوز)`,
        action: 'breaker',
      };
    }
    if (this.playerPos.distanceTo(this.world.frontDoorPos) < 2.6) {
      return {
        text: this.frontDoorUnlocked
          ? 'اخرج إلى الحديقة للهروب!'
          : 'لوحة الباب الرئيسي للهروب [E]',
        action: 'front_door',
      };
    }
    const d = this.findNearestDoor(2.55);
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
    if (!this.breakerFixed && this.fusesCollected < 3) {
      return `ابحث عن الفيوزات الكهربائية (${this.fusesCollected}/3) لإعادة الطاقة في القبو.`;
    }
    if (!this.breakerFixed) {
      return 'توجه إلى لوحة الكهرباء في القبو وركّب الفيوزات الثلاثة!';
    }
    if (!this.hasStudyKey) {
      return this.hasCrowbar
        ? 'استخدم العتلة على صندوق المخزن في الحديقة للحصول على مفتاح المكتب.'
        : 'ابحث عن العتلة الحديدية (في الصالة) لفتح صندوق المخزن بالحديقة.';
    }
    if (!this.foundKeypadNote || !this.hasMasterKey) {
      return 'افتح مكتب جعفريتو للحصول على الرمز السري + المفتاح الرئيسي من الطابق العلوي.';
    }
    if (!this.frontDoorUnlocked) {
      return `عُد للباب الرئيسي وأدخل الكود (${this.keypadSecret}) + المفتاح الرئيسي!`;
    }
    return 'الباب مفتوح! اركض للخارج عبر ممر الحديقة إلى البوابة الحديدية للهروب!';
  }

  private emitHud(): void {
    const prompt = this.computePrompt();
    this.callbacks.onHudUpdate({
      stamina: Math.round(this.stamina),
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      noiseLevel: Math.round(this.noiseLevel),
      isHiding: Boolean(this.activeHidingSpot),
      isCrouching: this.isCrouching,
      hidingLabelAr: this.activeHidingSpot?.labelAr ?? null,
      monsterState: this.monsterState,
      monsterDistance: Math.round(this.monsterPos.distanceTo(this.playerPos) * 10) / 10,
      elapsedSec: Math.floor(this.elapsedSec),
      fusesCollected: this.fusesCollected,
      fusesPlaced: this.fusesPlaced,
      breakerFixed: this.breakerFixed,
      hasCrowbar: this.hasCrowbar,
      shedCrateOpened: this.shedCrateOpened,
      hasStudyKey: this.hasStudyKey,
      hasMasterKey: this.hasMasterKey,
      keypadCode: this.foundKeypadNote ? this.keypadSecret : null,
      frontDoorUnlocked: this.frontDoorUnlocked,
      promptTextAr: prompt.text,
      promptAction: prompt.action,
      objectiveAr: this.computeObjective(),
      alertToastAr: this.alertToastAr,
    });
  }

  private loop = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    // Poll 14-button PlayStation Controller
    const pad = gamepadManager.poll(this.settings.psBindings);
    if (pad.optionsJustPressed || pad.actions.pause.justPressed) {
      this.callbacks.onRequestPause();
    }

    if (this.paused || this.gameEnded) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Handle Capture Dramatic Sequence (face lock + voice before Game Over)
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
        this.callbacks.onGameOver('أمسك بك السفاح جعفريتو داخل المنزل!', Math.floor(this.elapsedSec));
      }
      return;
    }

    this.elapsedSec += dt;
    if (this.elapsedSec > 1.0 && !this.triggeredStoryBeats.has('enter_mansion')) {
      this.triggerStoryBeat('enter_mansion');
    }
    if (this.playerPos.y < -1.8 && !this.triggeredStoryBeats.has('basement_descent')) {
      this.triggerStoryBeat('basement_descent');
    }
    this.thunderTimer -= dt;
    if (this.thunderTimer <= 0) {
      this.thunderTimer = 22 + Math.random() * 14;
      jafaritoAudio.playThunder(this.playerPos.z > 12 ? 0.9 : 0.42);
    }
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

    // Player Movement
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
      const moveSpeed = wantSprint ? 5.25 : this.isCrouching ? 2.05 : 3.35;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      targetVelX = (-sinY * ny + cosY * nx) * moveSpeed;
      targetVelZ = (-cosY * ny - sinY * nx) * moveSpeed;

      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = wantSprint ? 0.31 : this.isCrouching ? 0.62 : 0.45;
        jafaritoAudio.playFootstep(wantSprint);
      }

      const targetNoise = wantSprint ? 88 : this.isCrouching ? 10 : 38;
      this.noiseLevel = THREE.MathUtils.damp(this.noiseLevel, targetNoise, 8, dt);
    } else {
      this.noiseLevel = THREE.MathUtils.damp(this.noiseLevel, 0, 7, dt);
    }

    // Silky-smooth acceleration & deceleration damping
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

    // Escape Victory check outside front yard wrought-iron gate
    if (this.frontDoorUnlocked && this.playerPos.z > 25.0 && Math.abs(this.playerPos.x) < 4.5) {
      this.gameEnded = true;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      jafaritoAudio.stopAmbience();
      jafaritoAudio.playVictoryDrone();
      this.callbacks.onVictory(Math.floor(this.elapsedSec));
      return;
    }

    // Left-hand Flashlight battery & flicker
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - 1.05 * dt);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        jafaritoAudio.playFlashlightToggle();
        this.showToast('نفدت بطارية الكشاف!');
      }
    }
    let spotIntensity = this.flashlightOn ? 5.2 : 0;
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

    // Camera Placement with smooth crouch/head-bob/look damping
    const targetEyeHeight = this.activeHidingSpot
      ? this.activeHidingSpot.kind === 'closet'
        ? 1.48
        : 0.62
      : this.isCrouching
      ? 0.98
      : 1.62;
    this.smoothEyeHeight = THREE.MathUtils.damp(this.smoothEyeHeight, targetEyeHeight, 12, dt);
    const camHeadBob = !this.activeHidingSpot && actualSpeed > 0.35 ? Math.sin(this.strideClock) * 0.028 : 0;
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

    // Update Haunted House + Doors + Pickups + 4-light proximity pool
    this.world.updateVisuals(
      dt,
      this.elapsedSec,
      this.breakerFixed,
      this.shedCrateOpened,
      this.playerPos
    );

    // Update Monster (Authoritative if solo or co-op host; interpolated if guest)
    if (!this.isOnlineCoop || this.isCoopHost) {
      this.updateMonsterAI(dt);
    } else {
      this.jafarito.root.position.lerp(this.monsterPos, 1 - Math.exp(-12 * dt));
      this.jafarito.root.rotation.y = this.monsterYaw;
      this.jafarito.setAnimation(this.monsterAnim);
      this.jafarito.update(dt, this.elapsedSec, 3);
    }

    // Heartbeat proximity pulse
    const mDist = this.jafarito.root.position.distanceTo(this.playerPos);
    if (mDist < 12) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const prox = 1 - mDist / 12;
        this.heartbeatTimer = Math.max(0.45, 1.25 - prox * 0.78);
        jafaritoAudio.playHeartbeat(0.25 + prox * 0.75);
      }
    }

    // Interpolate Remote Co-op Survivors
    for (const vis of this.remoteSurvivors.values()) {
      vis.group.position.lerp(vis.targetPos, 1 - Math.exp(-12 * dt));
      vis.group.rotation.y = vis.targetYaw;
    }

    // Network sync (~12Hz)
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

    // HUD throttled update (~10Hz)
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
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('click', this.handleCanvasClick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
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
