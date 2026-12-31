import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getCharacterById } from '../characters/characterRegistry';
import { gamepadManager } from '../input/gamepadManager';
import {
  ChainsAnimState,
  ChainsHudSnapshot,
  ChainsOnlinePlayerState,
  ChainsPerspective,
  ChainsRoomStatePayload,
  GameSettings,
} from '../types';
import { chainsAudio } from './chainsAudio';
import { buildChainsCharacterRig, ChainsCharacterRig } from './chainsCharacters';
import {
  CHAIN_MAX_DIST,
  ChainLinkSim,
  ChainsPlayerSimState,
  createChainNodesBetween,
  getActiveFallFloorY,
  stepLocalPlayerPhysics,
  stepVerletChain,
  updateWorldDynamics,
} from './chainsPhysics';
import { buildChainsWorldScene, ChainsWorldSceneBuild } from './chainsWorld3d';
import { buildChainsWorldLayout, CHAINS_BIOMES, ChainsWorldLayout, getBiomeForY } from './chainsWorldData';

export interface ChainsEngineCallbacks {
  onHudUpdate: (hud: ChainsHudSnapshot) => void;
  onCheckpointReached: (checkpointIndex: number, biomeId: ChainsHudSnapshot['biomeId'], labelAr: string) => void;
  onRelicCollected?: (relicId: string, nameAr: string, collectedCount: number, totalCount: number) => void;
  onVictory: (elapsedSec: number) => void;
  onPauseRequest: () => void;
  onSendPlayerState?: (state: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    animState: ChainsAnimState;
    grounded: boolean;
    hanging: boolean;
    climbing: boolean;
    pulling: boolean;
  }) => void;
  onSendCheckpoint?: (checkpointIndex: number) => void;
  onSendTeamRespawn?: () => void;
  onSendShatter?: (destructibleId: string) => void;
}

interface RemotePlayerVisual {
  uid: string;
  characterId: string;
  username: string;
  sim: ChainsPlayerSimState;
  rig: ChainsCharacterRig;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  animState: ChainsAnimState;
}

export class ChainsEngine {
  private container: HTMLElement;
  private callbacks: ChainsEngineCallbacks;
  private settings: GameSettings;
  private localUid: string;
  private localUsername: string;
  private localCharacterId: string;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;
  private isSoftwareGl = false;

  private layout: ChainsWorldLayout;
  private worldBuild!: ChainsWorldSceneBuild;
  private localRig!: ChainsCharacterRig;
  private localSim: ChainsPlayerSimState;
  private localAnimState: ChainsAnimState = 'idle';

  private remotePlayers = new Map<string, RemotePlayerVisual>();
  private chains: ChainLinkSim[] = [];
  private roomState: ChainsRoomStatePayload | null = null;
  private connectionState: 'offline' | 'connecting' | 'connected' | 'reconnecting' = 'offline';
  private lastTeamRespawnSeq = 0;

  private perspective: ChainsPerspective = 'tps';
  private yaw = 0;
  private pitch = -0.22;
  private smoothCamPos = new THREE.Vector3(0, 3.2, 6);
  private smoothCamLook = new THREE.Vector3(0, 1.5, 0);
  private camRaycaster = new THREE.Raycaster();

  private activeCheckpointIndex = 0;
  private collectedRelicIds = new Set<string>();
  private victoryReached = false;
  private elapsedSec = 0;
  private worldTimeSec = 0;
  private teamRespawnBannerSec = 0;
  private allUngroundedFallTimer = 0;
  private cameraShakeAmp = 0;
  private lastCanClimb = false;
  private lastInteractHintAr: string | null = null;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchJumpQueued = false;
  private touchPullHeld = false;
  private keyJumpQueued = false;
  private paused = false;
  private pointerLocked = false;
  private destroyed = false;

  // Loop & perf
  private rafId = 0;
  private lastLoopMs = 0;
  private lastRenderMs = 0;
  private lastNetworkSendMs = 0;
  private lastHudEmitMs = 0;
  private fpsSampleAccum = 0;
  private fpsSampleFrames = 0;
  private measuredFps = 60;
  private autoAdaptScale = 1.0;
  private slowFrameCount = 0;
  private lastAdaptChangeMs = 0;
  private tabHidden = false;
  private _nearbyColliders: THREE.Object3D[] = [];
  private boundVisibility: () => void;

  // Pre-allocated colors & vectors
  private _skyColor = new THREE.Color();
  private _fogColor = new THREE.Color();
  private _ambientColor = new THREE.Color();
  private _sunColor = new THREE.Color();
  private _rayOrigin = new THREE.Vector3();
  private _rayTarget = new THREE.Vector3();
  private _rayDir = new THREE.Vector3();

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundPointerLockChange: () => void;
  private boundResize: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    options: {
      uid: string;
      username: string;
      characterId: string;
      initialCheckpointIndex: number;
      settings: GameSettings;
    },
    callbacks: ChainsEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = { ...options.settings };
    this.localUid = options.uid;
    this.localUsername = options.username;
    this.localCharacterId = options.characterId;
    this.perspective = options.settings.chainsPerspective ?? 'tps';

    this.layout = buildChainsWorldLayout();
    const startIdx = Math.max(
      0,
      Math.min(options.initialCheckpointIndex, this.layout.checkpoints.length - 1)
    );
    this.activeCheckpointIndex = startIdx;
    const startCp = this.layout.checkpoints[startIdx];

    this.localSim = {
      uid: this.localUid,
      username: this.localUsername,
      slotIndex: 0,
      x: startCp.x,
      y: startCp.y + 0.15,
      z: startCp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      grounded: true,
      climbing: false,
      hanging: false,
      hangTimer: 0,
      impactTimer: 0,
      pulling: false,
      surfaceFriction: 1,
      standingPlatformId: null,
    };

    this.boundKeyDown = (e) => this.onKeyDown(e);
    this.boundKeyUp = (e) => this.onKeyUp(e);
    this.boundMouseMove = (e) => this.onMouseMove(e);
    this.boundPointerLockChange = () => this.onPointerLockChange();
    this.boundResize = () => this.handleResize();
    this.boundContextLost = (e) => {
      e.preventDefault();
    };
    this.boundContextRestored = () => {
      this.applyGraphicsSettings(this.settings);
    };
    this.boundVisibility = () => {
      this.tabHidden = typeof document !== 'undefined' && document.hidden;
      if (!this.tabHidden) {
        const now = performance.now();
        this.lastLoopMs = now;
        this.lastRenderMs = now;
      }
    };

    this.initScene();
    this.bindEvents();
    chainsAudio.applySettings(this.settings);
    chainsAudio.startAmbience(startCp.biome);

    this.lastLoopMs = performance.now();
    this.lastRenderMs = this.lastLoopMs;
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  }

  private initScene(): void {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      this.isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rStr);
    }

    const useAA = !this.isSoftwareGl && (this.settings.antiAliasing ?? this.settings.graphicsQuality !== 'low');
    this.renderer = new THREE.WebGLRenderer({
      antialias: useAA,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.renderer.domElement.className = 'w-full h-full block touch-none outline-none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CHAINS_BIOMES[0].skyHex);
    this.fog = new THREE.FogExp2(CHAINS_BIOMES[0].fogHex, CHAINS_BIOMES[0].fogDensity);
    this.scene.fog = this.fog;

    if (!this.isSoftwareGl) {
      this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      roomEnv.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(this.settings.fov ?? 74, w / h, 0.12, 280);

    this.hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x334155, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.sunLight.position.set(22, 48, 28);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const texSize =
      this.settings.textureQuality === 'low'
        ? 64
        : this.settings.textureQuality === 'medium'
        ? 128
        : 256;
    this.worldBuild = buildChainsWorldScene(this.layout, texSize, 4);
    this.scene.add(this.worldBuild.root);

    const ch = getCharacterById(this.localCharacterId);
    this.localRig = buildChainsCharacterRig(ch, this.localUsername, false);
    this.localRig.root.position.set(this.localSim.x, this.localSim.y, this.localSim.z);
    this.localRig.setFirstPersonLocal(this.perspective === 'fps');
    this.scene.add(this.localRig.root);

    this.applyGraphicsSettings(this.settings);
    this.snapCameraImmediate();
  }

  private snapCameraImmediate(): void {
    if (this.perspective === 'fps') {
      this.smoothCamPos.set(this.localSim.x, this.localSim.y + 1.72, this.localSim.z);
      this.camera.position.copy(this.smoothCamPos);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    } else {
      const dist = 5.4;
      const cx = this.localSim.x + Math.sin(this.yaw) * Math.cos(this.pitch) * dist;
      const cy = this.localSim.y + 1.65 - Math.sin(this.pitch) * dist;
      const cz = this.localSim.z + Math.cos(this.yaw) * Math.cos(this.pitch) * dist;
      this.smoothCamPos.set(cx, cy, cz);
      this.smoothCamLook.set(this.localSim.x, this.localSim.y + 1.45, this.localSim.z);
      this.camera.position.copy(this.smoothCamPos);
      this.camera.lookAt(this.smoothCamLook);
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    window.addEventListener('resize', this.boundResize);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibility);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);
    this.renderer.domElement.addEventListener('click', () => {
      chainsAudio.unlock();
      if (!this.paused && !this.pointerLocked && !('ontouchstart' in window)) {
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // Pointer lock optional
        }
      }
    });
  }

  public requestPointerLockSafe(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // ignore
    }
  }

  public exitPointerLockSafe(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  private onPointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape') {
      if (!this.paused) {
        this.callbacks.onPauseRequest();
      }
      return;
    }
    if (this.paused) return;
    if (e.code === 'Space' && !e.repeat) {
      this.keyJumpQueued = true;
    }
    if (e.code === 'KeyV' && !e.repeat) {
      this.togglePerspective();
    }
    this.keys.add(e.code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.paused) return;
    if (!this.pointerLocked && (e.buttons & 1) === 0) return;
    const sens = 0.0024 * (this.settings.cameraSensitivity ?? 1.0);
    this.yaw -= e.movementX * sens;
    this.pitch = Math.max(-1.28, Math.min(1.18, this.pitch - e.movementY * sens));
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    if (this.paused) return;
    const sens = 0.0052 * (this.settings.cameraSensitivity ?? 1.0);
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.28, Math.min(1.18, this.pitch - dy * sens));
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  public triggerTouchJump(): void {
    chainsAudio.unlock();
    this.touchJumpQueued = true;
  }

  public setTouchPull(down: boolean): void {
    chainsAudio.unlock();
    this.touchPullHeld = down;
  }

  public togglePerspective(): ChainsPerspective {
    this.perspective = this.perspective === 'tps' ? 'fps' : 'tps';
    this.localRig.setFirstPersonLocal(this.perspective === 'fps');
    this.emitHudSnapshot();
    return this.perspective;
  }

  public setPerspective(mode: ChainsPerspective): void {
    this.perspective = mode;
    this.localRig.setFirstPersonLocal(this.perspective === 'fps');
    this.emitHudSnapshot();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.exitPointerLockSafe();
    }
  }

  public setSelectedCharacter(characterId: string): void {
    if (characterId === this.localCharacterId) return;
    this.localCharacterId = characterId;
    const pos = this.localRig.root.position.clone();
    const rotY = this.localRig.root.rotation.y;
    this.scene.remove(this.localRig.root);
    this.localRig.dispose();

    const ch = getCharacterById(characterId);
    this.localRig = buildChainsCharacterRig(ch, this.localUsername, false);
    this.localRig.root.position.copy(pos);
    this.localRig.root.rotation.y = rotY;
    this.localRig.setFirstPersonLocal(this.perspective === 'fps');
    this.scene.add(this.localRig.root);
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    chainsAudio.applySettings(this.settings);
    this.applyGraphicsSettings(this.settings);
  }

  private applyGraphicsSettings(s: GameSettings): void {
    if (!this.renderer) return;
    const q = s.graphicsQuality;
    const baseMaxDpr = q === 'low' ? 1.0 : q === 'medium' ? 1.35 : q === 'high' ? 1.75 : 2.0;
    const scale = Math.max(0.5, Math.min(1.5, s.renderScale ?? 1.0)) * this.autoAdaptScale;
    const dpr = this.isSoftwareGl
      ? Math.min(1.0, scale)
      : Math.min(baseMaxDpr, (window.devicePixelRatio || 1) * scale);
    this.renderer.setPixelRatio(Math.max(0.5, dpr));

    const shadowSetting = s.shadowQuality ?? (q === 'low' ? 'off' : q === 'medium' ? 'low' : q === 'high' ? 'medium' : 'high');
    const shadowsEnabled = !this.isSoftwareGl && shadowSetting !== 'off';
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.sunLight.castShadow = shadowsEnabled;
    if (shadowsEnabled) {
      const mapSz = shadowSetting === 'high' ? 2048 : shadowSetting === 'medium' ? 1024 : 512;
      if (this.sunLight.shadow.mapSize.width !== mapSz) {
        this.sunLight.shadow.mapSize.set(mapSz, mapSz);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.camera.near = 1;
      this.sunLight.shadow.camera.far = 95;
      this.sunLight.shadow.camera.left = -28;
      this.sunLight.shadow.camera.right = 28;
      this.sunLight.shadow.camera.top = 28;
      this.sunLight.shadow.camera.bottom = -28;
      this.sunLight.shadow.bias = -0.0006;
    }

    if (this.camera) {
      this.camera.fov = s.fov ?? 74;
      this.camera.updateProjectionMatrix();
    }
  }

  public setConnectionState(state: 'offline' | 'connecting' | 'connected' | 'reconnecting'): void {
    this.connectionState = state;
  }

  public applyRoomState(room: ChainsRoomStatePayload | null): void {
    this.roomState = room;
    if (!room) {
      // Clean up remote players & chains for solo mode
      for (const rem of this.remotePlayers.values()) {
        this.scene.remove(rem.rig.root);
        rem.rig.dispose();
      }
      this.remotePlayers.clear();
      this.chains = [];
      return;
    }

    // Sync team respawn trigger from server
    if (room.teamRespawnSeq > this.lastTeamRespawnSeq) {
      this.lastTeamRespawnSeq = room.teamRespawnSeq;
      this.respawnLocalAtCheckpoint(room.checkpointIndex);
    }

    // Sync Group Checkpoint advancement from teammates
    if (room.checkpointIndex > this.activeCheckpointIndex) {
      this.advanceToCheckpoint(room.checkpointIndex, false);
    }

    const activeUids = new Set<string>();
    for (const p of room.players) {
      activeUids.add(p.uid);
      if (p.uid === this.localUid) {
        this.localSim.slotIndex = p.slotIndex;
        continue;
      }

      let rem = this.remotePlayers.get(p.uid);
      if (!rem || rem.characterId !== p.characterId) {
        if (rem) {
          this.scene.remove(rem.rig.root);
          rem.rig.dispose();
        }
        const ch = getCharacterById(p.characterId);
        const rig = buildChainsCharacterRig(ch, p.username, true);
        rig.root.position.set(p.x, p.y, p.z);
        this.scene.add(rig.root);
        rem = {
          uid: p.uid,
          characterId: p.characterId,
          username: p.username,
          rig,
          targetX: p.x,
          targetY: p.y,
          targetZ: p.z,
          targetYaw: p.yaw,
          animState: p.animState,
          sim: {
            uid: p.uid,
            username: p.username,
            slotIndex: p.slotIndex,
            x: p.x,
            y: p.y,
            z: p.z,
            vx: p.vx,
            vy: p.vy,
            vz: p.vz,
            yaw: p.yaw,
            grounded: p.grounded,
            climbing: false,
            hanging: p.hanging,
            hangTimer: 0,
            impactTimer: 0,
            pulling: p.pulling,
            surfaceFriction: 1,
            standingPlatformId: null,
          },
        };
        this.remotePlayers.set(p.uid, rem);
      } else {
        rem.sim.slotIndex = p.slotIndex;
        rem.sim.vx = p.vx;
        rem.sim.vy = p.vy;
        rem.sim.vz = p.vz;
        rem.sim.grounded = p.grounded;
        rem.sim.climbing = p.climbing;
        rem.sim.hanging = p.hanging;
        rem.sim.pulling = p.pulling;
        rem.targetX = p.x;
        rem.targetY = p.y;
        rem.targetZ = p.z;
        rem.targetYaw = p.yaw;
        rem.animState = p.animState;
      }
    }

    // Remove departed players
    for (const [uid, rem] of this.remotePlayers.entries()) {
      if (!activeUids.has(uid)) {
        this.scene.remove(rem.rig.root);
        rem.rig.dispose();
        this.remotePlayers.delete(uid);
      }
    }

    this.rebuildChainPairs();
  }

  private rebuildChainPairs(): void {
    const allSims = this.getOrderedAllSims();
    if (allSims.length < 2) {
      this.chains = [];
      return;
    }
    const nextChains: ChainLinkSim[] = [];
    for (let i = 0; i < allSims.length - 1; i++) {
      const a = allSims[i];
      const b = allSims[i + 1];
      const existing = this.chains.find((c) => c.aUid === a.uid && c.bUid === b.uid);
      if (existing) {
        nextChains.push(existing);
      } else {
        nextChains.push({
          aUid: a.uid,
          bUid: b.uid,
          nodes: createChainNodesBetween(a.x, a.y + 0.96, a.z, b.x, b.y + 0.96, b.z),
          distance: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
          tensionRatio: 0,
        });
      }
    }
    this.chains = nextChains;
  }

  private getOrderedAllSims(): ChainsPlayerSimState[] {
    const list: ChainsPlayerSimState[] = [this.localSim];
    for (const rem of this.remotePlayers.values()) {
      list.push(rem.sim);
    }
    list.sort((a, b) => a.slotIndex - b.slotIndex || a.uid.localeCompare(b.uid));
    return list;
  }

  public applyRemoteShatter(destructibleId: string): void {
    const rt = this.worldBuild.destructibleRuntimes.find((d) => d.def.id === destructibleId);
    if (!rt || rt.broken) return;
    rt.broken = true;
    this.worldBuild.spawnDebrisBurst(
      rt.def.x,
      rt.def.y - rt.def.h * 0.5,
      rt.def.z,
      rt.def.colorHex,
      14
    );
    chainsAudio.playShatter(rt.def.material);
  }

  public respawnAtActiveCheckpoint(): void {
    if (this.roomState && this.callbacks.onSendTeamRespawn) {
      this.callbacks.onSendTeamRespawn();
    }
    this.respawnLocalAtCheckpoint(this.activeCheckpointIndex);
  }

  private respawnLocalAtCheckpoint(cpIndex: number): void {
    const clampedIdx = Math.max(0, Math.min(cpIndex, this.layout.checkpoints.length - 1));
    this.activeCheckpointIndex = clampedIdx;
    const cp = this.layout.checkpoints[clampedIdx];
    const slotOffset = (this.localSim.slotIndex % 4) - 1.5;
    this.localSim.x = cp.x + slotOffset * 0.95;
    this.localSim.y = cp.y + 0.25;
    this.localSim.z = cp.z + (this.localSim.slotIndex >= 2 ? 0.9 : 0);
    this.localSim.vx = 0;
    this.localSim.vy = 0;
    this.localSim.vz = 0;
    this.localSim.hanging = false;
    this.localSim.climbing = false;
    this.localSim.hangTimer = 0;
    this.teamRespawnBannerSec = 2.6;
    this.allUngroundedFallTimer = 0;
    chainsAudio.playRespawn();

    // Reset chains smoothly to new position
    const sims = this.getOrderedAllSims();
    const byUid = new Map(sims.map((s) => [s.uid, s]));
    for (const c of this.chains) {
      const a = byUid.get(c.aUid);
      const b = byUid.get(c.bUid);
      if (a && b) {
        c.nodes = createChainNodesBetween(a.x, a.y + 0.96, a.z, b.x, b.y + 0.96, b.z);
      }
    }
  }

  private advanceToCheckpoint(idx: number, fromLocalTouch: boolean): void {
    if (idx <= this.activeCheckpointIndex) return;
    this.activeCheckpointIndex = idx;
    const cp = this.layout.checkpoints[idx];
    if (!cp) return;
    chainsAudio.playCheckpoint();
    if (this.settings.vibrationEnabled) {
      gamepadManager.rumble(0.45, 0.7, 160);
    }
    this.callbacks.onCheckpointReached(idx, cp.biome, cp.labelAr);
    if (fromLocalTouch && this.callbacks.onSendCheckpoint) {
      this.callbacks.onSendCheckpoint(idx);
    }

    if (idx === this.layout.checkpoints.length - 1 && !this.victoryReached) {
      this.victoryReached = true;
      chainsAudio.playVictory();
      this.callbacks.onVictory(this.elapsedSec);
    }
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private tick(nowMs: number): void {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));

    if (this.tabHidden) {
      return;
    }

    // Respect FPS cap (30 / 60 / 90 / 120)
    const cap = this.settings.fpsCap ?? 60;
    const minInterval = cap >= 120 ? 0 : Math.max(0, 1000 / cap - 1.2);
    if (minInterval > 0 && nowMs - this.lastRenderMs < minInterval) {
      return;
    }

    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastLoopMs) / 1000));
    this.lastLoopMs = nowMs;
    this.lastRenderMs = nowMs;

    // Adaptive quality check for weaker browsers/tablets with cooldown
    this.fpsSampleAccum += rawDt;
    this.fpsSampleFrames++;
    if (this.fpsSampleAccum >= 0.65) {
      this.measuredFps = Math.round(this.fpsSampleFrames / this.fpsSampleAccum);
      if (this.settings.autoQuality && nowMs - this.lastAdaptChangeMs > 2500) {
        if (this.measuredFps < 26) {
          this.slowFrameCount++;
          if (this.slowFrameCount >= 2 && this.autoAdaptScale > 0.65) {
            this.autoAdaptScale = Math.max(0.65, this.autoAdaptScale - 0.15);
            this.applyGraphicsSettings(this.settings);
            this.lastAdaptChangeMs = nowMs;
            this.slowFrameCount = 0;
          }
        } else {
          this.slowFrameCount = 0;
        }
      }
      this.fpsSampleAccum = 0;
      this.fpsSampleFrames = 0;
    }

    // Poll Gamepad even while paused for pause toggle, and in play
    const pad = gamepadManager.poll(this.settings.psBindings);
    if (pad.connected && pad.pauseJustPressed) {
      this.callbacks.onPauseRequest();
      return;
    }

    if (!this.paused) {
      this.stepSimulation(rawDt, pad);
    }

    this.updateEnvironmentLighting(rawDt);
    this.updateCamera(rawDt);
    this.renderer.render(this.scene, this.camera);

    if (nowMs - this.lastHudEmitMs > 75) {
      this.lastHudEmitMs = nowMs;
      this.emitHudSnapshot();
    }
  }

  private stepSimulation(dt: number, pad: ReturnType<typeof gamepadManager.poll>): void {
    this.worldTimeSec += dt;
    if (!this.victoryReached) this.elapsedSec += dt;
    if (this.teamRespawnBannerSec > 0) {
      this.teamRespawnBannerSec = Math.max(0, this.teamRespawnBannerSec - dt);
    }
    if (this.cameraShakeAmp > 0) {
      this.cameraShakeAmp = Math.max(0, this.cameraShakeAmp - dt * 2.2);
    }

    const timerShatters = updateWorldDynamics(
      this.worldBuild.platformRuntimes,
      this.worldBuild.obstacleRuntimes,
      this.worldBuild.destructibleRuntimes,
      this.worldTimeSec,
      dt,
      this.worldBuild.swingAnchorRuntimes
    );
    for (const sh of timerShatters) {
      this.worldBuild.spawnDebrisBurst(sh.x, sh.y, sh.z, sh.colorHex, 15);
      chainsAudio.playShatter(sh.material);
      this.cameraShakeAmp = Math.max(this.cameraShakeAmp, 0.22);
      this.callbacks.onSendShatter?.(sh.id);
    }

    // Gamepad camera look + camera toggle
    if (pad.connected) {
      const camSens = 2.4 * (this.settings.cameraSensitivity ?? 1.0);
      this.yaw -= pad.lookX * camSens * dt;
      this.pitch = Math.max(-1.28, Math.min(1.18, this.pitch - pad.lookY * camSens * dt));
      if (pad.actions.switch_weapon.justPressed || pad.triangleJustPressed) {
        this.togglePerspective();
      }
    }

    // Gather movement input
    let moveF = 0;
    let moveR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    moveF += -this.touchMoveY;
    moveR += this.touchMoveX;
    if (pad.connected) {
      moveF += -pad.moveY;
      moveR += pad.moveX;
    }
    moveF = Math.max(-1, Math.min(1, moveF));
    moveR = Math.max(-1, Math.min(1, moveR));

    const jumpJustPressed =
      this.keyJumpQueued ||
      this.touchJumpQueued ||
      (pad.connected && (pad.jumpJustPressed || pad.crossJustPressed));
    this.keyJumpQueued = false;
    this.touchJumpQueued = false;

    const pullHeld =
      this.keys.has('KeyE') ||
      this.touchPullHeld ||
      (pad.connected &&
        (pad.actions.interact.down || pad.actions.reload.down || pad.l1JustPressed));

    const sprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      (pad.connected && pad.actions.crouch.down);

    this.localSim.yaw = this.yaw;

    const dropHeld = this.keys.has('KeyC') || this.keys.has('ControlLeft');

    const physResult = stepLocalPlayerPhysics(
      this.localSim,
      {
        moveForward: moveF,
        moveRight: moveR,
        sprint,
        jumpJustPressed,
        pullHeld,
      },
      dt,
      this.worldBuild.platformRuntimes,
      this.layout.ramps,
      this.worldBuild.destructibleRuntimes,
      this.layout.windZones,
      this.worldBuild.obstacleRuntimes,
      this.settings.moveSensitivity ?? 1.0,
      this.worldBuild.swingAnchorRuntimes,
      dropHeld
    );
    this.lastCanClimb = physResult.canClimbNow || physResult.canGrabSwingNow;
    this.lastInteractHintAr = physResult.interactHintAr;

    if (physResult.jumped || physResult.wallJumped || physResult.ledgeRescued) chainsAudio.playJump();
    if (physResult.bounced) chainsAudio.playBounce();
    if (physResult.impactIntensity > 0) {
      chainsAudio.playImpact(physResult.impactIntensity);
      this.cameraShakeAmp = Math.max(this.cameraShakeAmp, 0.14 + physResult.impactIntensity * 0.34);
      this.worldBuild.spawnDebrisBurst(
        this.localSim.x,
        this.localSim.y + 0.12,
        this.localSim.z,
        0x94a3b8,
        Math.round(5 + physResult.impactIntensity * 9)
      );
      if (this.settings.vibrationEnabled) {
        gamepadManager.rumble(0.35, 0.65 * physResult.impactIntensity, 140);
      }
    }
    for (const sh of physResult.shattered) {
      this.worldBuild.spawnDebrisBurst(sh.x, sh.y, sh.z, sh.colorHex, 16);
      chainsAudio.playShatter(sh.material);
      this.cameraShakeAmp = Math.max(this.cameraShakeAmp, 0.25);
      this.callbacks.onSendShatter?.(sh.id);
    }
    if (physResult.steppedSurface && Math.hypot(this.localSim.vx, this.localSim.vz) > 1.2) {
      chainsAudio.playFootstep(physResult.steppedSurface);
    }

    // Smooth remote players towards network targets
    for (const rem of this.remotePlayers.values()) {
      const lam = 12;
      rem.sim.x = THREE.MathUtils.damp(rem.sim.x, rem.targetX, lam, dt);
      rem.sim.y = THREE.MathUtils.damp(rem.sim.y, rem.targetY, lam, dt);
      rem.sim.z = THREE.MathUtils.damp(rem.sim.z, rem.targetZ, lam, dt);
      rem.sim.yaw = rem.targetYaw;
    }

    // Step 3D Verlet chains & inter-player physics
    const orderedSims = this.getOrderedAllSims();
    const simByUid = new Map(orderedSims.map((s) => [s.uid, s]));
    let maxTension = 0;
    for (const chain of this.chains) {
      const a = simByUid.get(chain.aUid);
      const b = simByUid.get(chain.bUid);
      if (a && b) {
        stepVerletChain(chain, a, b, this.localUid, dt, this.worldBuild.platformRuntimes);
        if (chain.tensionRatio > maxTension) maxTension = chain.tensionRatio;
      }
    }

    if (maxTension > 0.88) {
      chainsAudio.playChainClink(maxTension);
    }

    // Group Checkpoints check
    for (const cp of this.layout.checkpoints) {
      if (cp.index <= this.activeCheckpointIndex) continue;
      const dist = Math.hypot(this.localSim.x - cp.x, this.localSim.z - cp.z);
      if (dist <= cp.radius && Math.abs(this.localSim.y - cp.y) < 3.4) {
        this.advanceToCheckpoint(cp.index, true);
      }
    }

    // Side-Quest Glowing Relics pickup
    for (const rv of this.worldBuild.relicVisuals) {
      if (rv.collected) continue;
      const dist = Math.hypot(this.localSim.x - rv.def.x, this.localSim.z - rv.def.z);
      if (dist <= 2.15 && Math.abs(this.localSim.y - rv.def.y) < 2.4) {
        rv.collected = true;
        this.collectedRelicIds.add(rv.def.id);
        this.worldBuild.spawnDebrisBurst(rv.def.x, rv.def.y, rv.def.z, rv.def.colorHex, 14);
        chainsAudio.playCheckpoint();
        this.callbacks.onRelicCollected?.(
          rv.def.id,
          rv.def.nameAr,
          this.collectedRelicIds.size,
          this.worldBuild.relicVisuals.length
        );
        this.emitHudSnapshot();
      }
    }

    // Fall / Lava / Team Respawn detection
    const fallFloorY = getActiveFallFloorY(this.layout, this.activeCheckpointIndex);
    if (this.remotePlayers.size === 0) {
      if (physResult.hitLava || this.localSim.y < fallFloorY) {
        this.respawnLocalAtCheckpoint(this.activeCheckpointIndex);
      }
    } else {
      const everyoneFell = orderedSims.every(
        (s) => s.y < fallFloorY || (!s.grounded && !s.climbing && !s.hanging)
      );
      if (physResult.hitLava || this.localSim.y < fallFloorY - 8) {
        if (everyoneFell) {
          this.respawnAtActiveCheckpoint();
        } else {
          // Hang below partner's elevation instead of instant wipe if a teammate is anchored
          const anchor = orderedSims.find((s) => s.uid !== this.localUid && (s.grounded || s.climbing));
          if (anchor) {
            this.localSim.y = Math.max(this.localSim.y, anchor.y - 4.8);
            this.localSim.vy = Math.max(0, this.localSim.vy);
            this.localSim.hanging = true;
          } else {
            this.respawnAtActiveCheckpoint();
          }
        }
      } else if (orderedSims.every((s) => !s.grounded && !s.climbing && s.y < this.layout.checkpoints[this.activeCheckpointIndex].y - 6)) {
        this.allUngroundedFallTimer += dt;
        if (this.allUngroundedFallTimer > 1.5) {
          this.respawnAtActiveCheckpoint();
        }
      } else {
        this.allUngroundedFallTimer = 0;
      }
    }

    // Determine local character animation state
    const hSpeed = Math.hypot(this.localSim.vx, this.localSim.vz);
    if (this.localSim.hanging) {
      this.localAnimState = 'hang';
    } else if (this.localSim.impactTimer > 0) {
      this.localAnimState = 'impact';
    } else if (this.localSim.pulling && this.chains.length > 0) {
      this.localAnimState = 'pull';
    } else if (!this.localSim.grounded) {
      this.localAnimState = this.localSim.vy > 0.6 ? 'jump' : 'fall';
    } else if (hSpeed > 6.1) {
      this.localAnimState = 'run';
    } else if (hSpeed > 0.45) {
      this.localAnimState = 'walk';
    } else {
      this.localAnimState = 'idle';
    }

    // Update local character rig transform & face movement/camera direction
    this.localRig.root.position.set(this.localSim.x, this.localSim.y, this.localSim.z);
    if (hSpeed > 0.45 && this.perspective === 'tps') {
      const targetFacing = Math.atan2(this.localSim.vx, this.localSim.vz);
      this.localRig.root.rotation.y = targetFacing;
    } else {
      this.localRig.root.rotation.y = this.yaw + Math.PI;
    }
    this.localRig.updateAnimation(dt, this.localAnimState, hSpeed, maxTension);

    // Update remote character rigs
    for (const rem of this.remotePlayers.values()) {
      rem.rig.root.position.set(rem.sim.x, rem.sim.y, rem.sim.z);
      const rSpeed = Math.hypot(rem.sim.vx, rem.sim.vz);
      if (rSpeed > 0.45) {
        rem.rig.root.rotation.y = Math.atan2(rem.sim.vx, rem.sim.vz);
      } else {
        rem.rig.root.rotation.y = rem.sim.yaw + Math.PI;
      }
      rem.rig.updateAnimation(dt, rem.animState, rSpeed, maxTension);
    }

    // Update visual world, ash, debris & instanced 3D chain links
    this.worldBuild.updateVisuals(
      dt,
      this.worldTimeSec,
      this.activeCheckpointIndex,
      this.chains,
      this.localSim.x,
      this.localSim.y,
      this.localSim.z
    );

    // Broadcast local state at ~25Hz over real WebSocket
    const now = performance.now();
    if (
      this.roomState &&
      this.callbacks.onSendPlayerState &&
      now - this.lastNetworkSendMs >= 40
    ) {
      this.lastNetworkSendMs = now;
      this.callbacks.onSendPlayerState({
        x: Number(this.localSim.x.toFixed(3)),
        y: Number(this.localSim.y.toFixed(3)),
        z: Number(this.localSim.z.toFixed(3)),
        vx: Number(this.localSim.vx.toFixed(2)),
        vy: Number(this.localSim.vy.toFixed(2)),
        vz: Number(this.localSim.vz.toFixed(2)),
        yaw: Number(this.yaw.toFixed(3)),
        animState: this.localAnimState,
        grounded: this.localSim.grounded,
        hanging: this.localSim.hanging,
        climbing: this.localSim.climbing,
        pulling: this.localSim.pulling,
      });
    }
  }

  private updateEnvironmentLighting(dt: number): void {
    const biome = getBiomeForY(this.localSim.y);
    if (chainsAudio.getCurrentBiome() !== biome.id) {
      chainsAudio.updateBiomeTone(biome.id);
    }
    const rate = Math.min(1, dt * 1.6);
    this._skyColor.setHex(biome.skyHex);
    this._fogColor.setHex(biome.fogHex);
    this._ambientColor.setHex(biome.ambientHex);
    this._sunColor.setHex(biome.sunHex);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(this._skyColor, rate);
    }
    this.fog.color.lerp(this._fogColor, rate);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, biome.fogDensity, rate);
    this.hemiLight.color.lerp(this._ambientColor, rate);
    this.sunLight.color.lerp(this._sunColor, rate);

    // Follow player shadow frustum
    this.sunLight.position.set(
      this.localSim.x + 18,
      this.localSim.y + 34,
      this.localSim.z + 22
    );
    this.sunLight.target.position.set(this.localSim.x, this.localSim.y, this.localSim.z);
  }

  private updateCamera(dt: number): void {
    const shakeX =
      this.cameraShakeAmp > 0.005 ? Math.sin(this.worldTimeSec * 52) * this.cameraShakeAmp * 0.45 : 0;
    const shakeY =
      this.cameraShakeAmp > 0.005 ? Math.cos(this.worldTimeSec * 64) * this.cameraShakeAmp * 0.75 : 0;

    if (this.perspective === 'fps') {
      const eyeY = this.localSim.y + 1.72;
      this.smoothCamPos.set(
        THREE.MathUtils.damp(this.smoothCamPos.x, this.localSim.x, 26, dt),
        THREE.MathUtils.damp(this.smoothCamPos.y, eyeY, 26, dt),
        THREE.MathUtils.damp(this.smoothCamPos.z, this.localSim.z, 26, dt)
      );
      this.camera.position.set(
        this.smoothCamPos.x + shakeX,
        this.smoothCamPos.y + shakeY,
        this.smoothCamPos.z
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      return;
    }

    // Third Person Camera with Raycast Anti-Wall-Clipping
    const targetX = this.localSim.x;
    const targetY = this.localSim.y + 1.52;
    const targetZ = this.localSim.z;
    const idealDist = 5.6;

    const camOffsetX = Math.sin(this.yaw) * Math.cos(this.pitch) * idealDist;
    const camOffsetY = -Math.sin(this.pitch) * idealDist;
    const camOffsetZ = Math.cos(this.yaw) * Math.cos(this.pitch) * idealDist;

    this._rayOrigin.set(targetX, targetY, targetZ);
    this._rayTarget.set(targetX + camOffsetX, targetY + camOffsetY, targetZ + camOffsetZ);
    this._rayDir.subVectors(this._rayTarget, this._rayOrigin);
    const fullDist = this._rayDir.length();
    if (fullDist > 0.01) {
      this._rayDir.divideScalar(fullDist);
      this.camRaycaster.set(this._rayOrigin, this._rayDir);
      this.camRaycaster.near = 0.2;
      this.camRaycaster.far = fullDist;
      const nearby = this._nearbyColliders;
      nearby.length = 0;
      const allCols = this.worldBuild.colliderMeshes;
      for (let i = 0; i < allCols.length; i++) {
        const m = allCols[i];
        if (Math.abs(m.position.y - targetY) <= 16 && Math.abs(m.position.x - targetX) <= 24 && Math.abs(m.position.z - targetZ) <= 24) {
          nearby.push(m);
        }
      }
      if (nearby.length > 0) {
        const hits = this.camRaycaster.intersectObjects(nearby, false);
        if (hits.length > 0 && hits[0].distance < fullDist) {
          const safeDist = Math.max(0.85, hits[0].distance - 0.38);
          this._rayTarget.copy(this._rayOrigin).addScaledVector(this._rayDir, safeDist);
        }
      }
    }

    this.smoothCamPos.set(
      THREE.MathUtils.damp(this.smoothCamPos.x, this._rayTarget.x, 16, dt),
      THREE.MathUtils.damp(this.smoothCamPos.y, this._rayTarget.y, 16, dt),
      THREE.MathUtils.damp(this.smoothCamPos.z, this._rayTarget.z, 16, dt)
    );
    this.smoothCamLook.set(
      THREE.MathUtils.damp(this.smoothCamLook.x, targetX, 20, dt),
      THREE.MathUtils.damp(this.smoothCamLook.y, targetY, 20, dt),
      THREE.MathUtils.damp(this.smoothCamLook.z, targetZ, 20, dt)
    );
    this.camera.position.set(
      this.smoothCamPos.x + shakeX,
      this.smoothCamPos.y + shakeY,
      this.smoothCamPos.z
    );
    this.camera.lookAt(this.smoothCamLook);
  }

  private emitHudSnapshot(): void {
    const biome = getBiomeForY(this.localSim.y);
    const nextCp =
      this.layout.checkpoints[
        Math.min(this.activeCheckpointIndex + 1, this.layout.checkpoints.length - 1)
      ];
    const nextDist = nextCp
      ? Math.max(
          0,
          Math.round(
            Math.hypot(
              nextCp.x - this.localSim.x,
              nextCp.y - this.localSim.y,
              nextCp.z - this.localSim.z
            )
          )
        )
      : 0;

    let maxDist = 0;
    let maxTension = 0;
    for (const c of this.chains) {
      if (c.distance > maxDist) maxDist = c.distance;
      if (c.tensionRatio > maxTension) maxTension = c.tensionRatio;
    }

    let hangingTeammateName: string | null = null;
    for (const rem of this.remotePlayers.values()) {
      if (rem.sim.hanging) {
        hangingTeammateName = rem.username;
        break;
      }
    }

    const canPullTeammate = Boolean(hangingTeammateName && !this.localSim.hanging);
    const interactHintAr = canPullTeammate
      ? `اسحب ${hangingTeammateName} للأعلى`
      : this.lastInteractHintAr;

    const progressPct = Math.max(
      0,
      Math.min(100, Math.round((this.localSim.y / this.layout.summitY) * 100))
    );

    this.callbacks.onHudUpdate({
      biomeId: biome.id,
      biomeNameAr: biome.nameAr,
      heightMeters: Math.max(0, Math.round(this.localSim.y)),
      summitMeters: Math.round(this.layout.summitY),
      progressPct,
      checkpointIndex: this.activeCheckpointIndex,
      totalCheckpoints: this.layout.checkpoints.length - 1,
      nextCheckpointMeters: nextDist,
      perspective: this.perspective,
      playerCount: 1 + this.remotePlayers.size,
      maxPlayers: this.roomState?.maxPlayers ?? 4,
      connectionState: this.connectionState,
      roomCode: this.roomState?.roomCode ?? null,
      maxChainDistance: Number(maxDist.toFixed(1)),
      maxChainLimit: CHAIN_MAX_DIST,
      chainTensionRatio: Number(maxTension.toFixed(2)),
      hangingTeammateName,
      localHanging: this.localSim.hanging,
      canPullTeammate,
      canClimb: this.lastCanClimb,
      interactHintAr,
      elapsedSec: Math.floor(this.elapsedSec),
      fps: this.measuredFps,
      teamRespawnBannerSec: this.teamRespawnBannerSec,
      victoryReached: this.victoryReached,
      relicsCollected: this.collectedRelicIds.size,
      totalRelics: this.worldBuild.relicVisuals.length,
    });
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    chainsAudio.stopAmbience();
    this.exitPointerLockSafe();

    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    window.removeEventListener('resize', this.boundResize);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibility);
    }
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.localRig.dispose();
    for (const rem of this.remotePlayers.values()) {
      rem.rig.dispose();
    }
    this.remotePlayers.clear();
    this.worldBuild.dispose();
    this.envRT?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
