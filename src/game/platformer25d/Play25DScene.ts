import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { getCharacterById } from '../characters/characterRegistry';
import {
  animateRobloxRig3D,
  buildRobloxCharacterRig3D,
  RobloxRig3D,
} from '../fps3d/robloxRig3d';
import { gamepadManager } from '../input/gamepadManager';
import { getLevel2DDefinition } from '../levels/levelGenerator2D';
import { getGraphicsPreset } from '../systems/graphicsConfig';
import {
  CharacterAnimState,
  CharacterDef,
  Enemy2DDef,
  GameSettings,
  HudSnapshot,
  Level2DDef,
  Platform2DDef,
} from '../types';
import { WORLD_THEMES, WorldTheme2D } from '../worlds/worldThemes';
import {
  animateEnemyRig3D,
  AssetTracker25D,
  buildBiomeProp3D,
  buildCheckpoint3D,
  buildCoin3D,
  buildEnemy3D,
  buildGoalShrine3D,
  buildHazard3D,
  buildMysteryBlock3D,
  buildPipe3D,
  buildPlatform3D,
  EnemyRig3D,
  makeBrickTexture,
  makeMysteryBlockTexture,
  makeSkyBackdropTexture,
  PLAYER_HALF_H_PX,
  PLAYER_HALF_W_PX,
  pxTo3dX,
  pxTo3dY,
  WORLD_SCALE,
} from './Shaashboon25DAssets';

export interface PlaySceneCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onEnemyDefeated: () => void;
  onBossDefeated?: () => void;
  onPauseToggle?: () => void;
  onLevelComplete: (result: {
    levelId: number;
    coinsCollected: number;
    totalCoins: number;
    secretsFound: number;
    rewardCoins: number;
    stars: number;
    elapsedSec: number;
  }) => void;
  onGameOver: () => void;
}

interface PlatformRuntime {
  def: Platform2DDef;
  group: THREE.Group;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  originX: number;
  originY: number;
  phase: number;
}

interface MysteryBlockRuntime {
  id: string;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  baseY3: number;
  bumpTimer: number;
  reward: 'coins' | 'secret_gem' | 'heart';
  amount: number;
  used: boolean;
}

interface PipeRuntime {
  x: number;
  bottomY: number;
  height: number;
  isLauncher: boolean;
  cooldown: number;
}

interface CoinRuntime {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  baseY: number;
  value: number;
  isSecret: boolean;
  phase: number;
  collected: boolean;
}

interface EnemyRuntime {
  def: Enemy2DDef;
  rig: EnemyRig3D;
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  dir: 1 | -1;
  alive: boolean;
  roared: boolean;
  bobPhase: number;
  hitFlash: number;
  hpFillMesh?: THREE.Mesh;
}

interface HazardRuntime {
  kind: 'spikes' | 'spinning_blade' | 'lava_pool';
  group: THREE.Group;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface CheckpointRuntime {
  x: number;
  y: number;
  banner: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  activated: boolean;
}

interface Projectile3D {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  boomerang: boolean;
  gravity: number;
  hitEnemyIds: Set<string>;
}

interface BurstParticle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface RingWave3D {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const GRAVITY_PX = 1480;

export class Play25DScene implements AssetTracker25D {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private level: Level2DDef;
  private theme: WorldTheme2D;
  private charDef: CharacterDef;
  private settings: GameSettings;
  private callbacks: PlaySceneCallbacks;

  private heroRig!: RobloxRig3D;
  private skyMesh: THREE.Mesh | null = null;
  private clouds: THREE.Group[] = [];
  private goalShrine!: { group: THREE.Group; star: THREE.Mesh };
  private qTexUsed!: THREE.CanvasTexture;

  private platforms: PlatformRuntime[] = [];
  private pipes: PipeRuntime[] = [];
  private mysteryBlocks: MysteryBlockRuntime[] = [];
  private coins: CoinRuntime[] = [];
  private enemies: EnemyRuntime[] = [];
  private hazards: HazardRuntime[] = [];
  private checkpoints: CheckpointRuntime[] = [];
  private projectiles: Projectile3D[] = [];
  private particles: BurstParticle3D[] = [];
  private waves: RingWave3D[] = [];
  private delayedTimers: number[] = [];

  private playerX = 120;
  private playerY = 480;
  private playerVx = 0;
  private playerVy = 0;
  private facing: 1 | -1 = 1;
  private grounded = false;
  private wasGrounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpUsed = false;
  private isSliding = false;
  private slideBurstTimer = 0;
  private landTimer = 0;
  private invulnTimer = 0;
  private abilityCooldownTimer = 0;
  private abilityActiveTimer = 0;
  private meteorSlamDiving = false;
  private dashAfterimageTimer = 0;
  private shakeTimer = 0;
  private shakeStrength = 0;

  private hearts = 3;
  private maxHearts = 3;
  private coinsCollected = 0;
  private totalLevelCoins = 0;
  private secretsFound = 0;
  private totalSecrets = 0;
  private checkpointIndex = 0;
  private respawnPoint = { x: 120, y: 420 };
  private elapsedSec = 0;
  private hudSyncTimer = 0;
  private stepParticleTimer = 0;
  private victoryTimer = 0;

  private isPaused = false;
  private dead = false;
  private finished = false;
  private disposed = false;

  private keys = new Set<string>();
  private touchMoveDir = 0;
  private touchSlideDown = false;
  private touchJumpQueued = false;
  private touchAbilityQueued = false;

  private camX = 0;
  private camY = 0;
  private aspect = 16 / 9;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private envRT: THREE.WebGLRenderTarget | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;

  constructor(opts: {
    renderer: THREE.WebGLRenderer;
    aspect: number;
    levelId: number;
    characterId: string;
    settings: GameSettings;
    isSoftwareGl: boolean;
    callbacks: PlaySceneCallbacks;
  }) {
    this.aspect = opts.aspect;
    this.level = getLevel2DDefinition(opts.levelId);
    this.theme = WORLD_THEMES[this.level.world];
    this.charDef = getCharacterById(opts.characterId);
    this.settings = opts.settings;
    this.callbacks = opts.callbacks;

    this.maxHearts = this.charDef.ability === 'crispy_salad_heal' ? 4 : 3;
    this.hearts = this.maxHearts;
    this.playerX = this.level.spawn.x;
    this.playerY = this.level.spawn.y;
    this.respawnPoint = { x: this.level.spawn.x, y: this.level.spawn.y - 30 };

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.skyTop);
    this.scene.fog = new THREE.FogExp2(this.theme.skyBottom, 0.0085);

    this.camera = new THREE.PerspectiveCamera(42, opts.aspect, 0.5, 190);
    this.camX = pxTo3dX(this.playerX) + 2.2;
    this.camY = pxTo3dY(this.playerY - 60);
    this.applyCameraTransform(0);

    const preset = getGraphicsPreset(opts.settings.graphicsQuality, opts.isSoftwareGl);
    if (!opts.isSoftwareGl) {
      try {
        this.pmrem = new THREE.PMREMGenerator(opts.renderer);
        const env = new RoomEnvironment();
        this.envRT = this.pmrem.fromScene(env, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.65 * preset.envIntensity;
        env.dispose();
      } catch {
        // Fallback directional + hemi lighting handles illumination cleanly
      }
    }

    const hemi = new THREE.HemisphereLight(0xf8fafc, this.theme.soilDark, 1.05);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.85);
    sun.position.set(16, 18, 18);
    if (opts.renderer.shadowMap.enabled && preset.shadowEnabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      sun.shadow.bias = -0.0005;
    }
    this.scene.add(sun);

    this.buildWorld();
    this.buildHero();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.pushHudSnapshot(true, 'idle');
  }

  public trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  public trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public trackTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  private buildWorld(): void {
    const worldSpan3 = Math.max(80, pxTo3dX(this.level.worldWidth) + 30);

    const skyTex = this.trackTex(makeSkyBackdropTexture(this.theme.skyTop, this.theme.skyBottom));
    const skyMat = this.trackMat(new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false }));
    this.skyMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(160, 92)), skyMat);
    this.skyMesh.position.set(this.camX, -5, -52);
    this.scene.add(this.skyMesh);

    // Distant Parallax 3D Mountains & Rolling Hills
    const farMtnMat = this.trackMat(new THREE.MeshStandardMaterial({ color: this.theme.mountainFar, roughness: 0.92 }));
    const nearHillMat = this.trackMat(new THREE.MeshStandardMaterial({ color: this.theme.mountainNear, roughness: 0.86 }));
    const mtnCount = Math.ceil(worldSpan3 / 9) + 2;
    for (let i = -1; i < mtnCount; i++) {
      const cone = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(5.2 + (i % 3) * 1.4, 9.5 + (i % 2) * 3.5, 6)),
        farMtnMat
      );
      cone.position.set(i * 9.0, -14.5, -28 - (i % 2) * 5);
      this.scene.add(cone);

      const hill = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(4.6 + (i % 2), 14, 10)),
        nearHillMat
      );
      hill.scale.y = 0.7;
      hill.position.set(i * 8.4 + 3, -15.5, -16);
      this.scene.add(hill);
    }

    // 3D Volumetric Drifting Clouds
    const cloudMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 })
    );
    const cloudCount = Math.max(10, Math.ceil(worldSpan3 / 14));
    for (let i = 0; i < cloudCount; i++) {
      const cg = new THREE.Group();
      const s1 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(1.15, 10, 8)), cloudMat);
      const s2 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.85, 10, 8)), cloudMat);
      s2.position.set(1.0, -0.15, 0);
      const s3 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.8, 10, 8)), cloudMat);
      s3.position.set(-0.95, -0.2, 0);
      cg.add(s1, s2, s3);
      cg.position.set(i * 14 - 5, -1.8 - (i % 3) * 1.5, -19 - (i % 2) * 5);
      this.scene.add(cg);
      this.clouds.push(cg);
    }

    const brickTex = this.trackTex(makeBrickTexture(this.theme.soilLight, this.theme.soilDark));
    const qTexUnused = this.trackTex(makeMysteryBlockTexture(false));
    this.qTexUsed = this.trackTex(makeMysteryBlockTexture(true));

    // Biome background props at parallax z = -1.15
    for (const pr of this.level.props) {
      this.scene.add(buildBiomeProp3D(pr, this.theme, this));
    }

    // Platforms (Ground, Ledge, Brick, Ice, Moving X/Y, Bounce)
    for (const p of this.level.platforms) {
      const group = buildPlatform3D(p, this.theme, this, brickTex);
      this.scene.add(group);
      this.platforms.push({
        def: p,
        group,
        x: p.x,
        y: p.y,
        prevX: p.x,
        prevY: p.y,
        originX: p.x,
        originY: p.y,
        phase: p.movePhase ?? 0,
      });
    }

    // Pipes & Launcher Pipes
    for (const pipe of this.level.pipes) {
      this.scene.add(buildPipe3D(pipe, this));
      this.pipes.push({
        x: pipe.x,
        bottomY: pipe.bottomY,
        height: pipe.height,
        isLauncher: Boolean(pipe.isLauncher),
        cooldown: 0,
      });
    }

    // Mystery ?-Blocks
    for (const blk of this.level.blocks) {
      const mesh = buildMysteryBlock3D(blk, this, qTexUnused);
      this.scene.add(mesh);
      this.mysteryBlocks.push({
        id: blk.id,
        mesh,
        x: blk.x,
        y: blk.y,
        baseY3: mesh.position.y,
        bumpTimer: 0,
        reward: blk.reward,
        amount: blk.amount,
        used: false,
      });
    }

    // Checkpoints
    for (const cp of this.level.checkpoints) {
      const built = buildCheckpoint3D(cp, this);
      this.scene.add(built.group);
      this.checkpoints.push({
        x: cp.x,
        y: cp.y,
        banner: built.banner,
        mat: built.mat,
        activated: false,
      });
    }

    // Coins & Secret Gems
    this.totalLevelCoins = 0;
    this.totalSecrets = 0;
    for (const c of this.level.coins) {
      const isSecret = Boolean(c.isSecret);
      if (isSecret) this.totalSecrets++;
      this.totalLevelCoins += c.value;
      const mesh = buildCoin3D(c, this);
      this.scene.add(mesh);
      this.coins.push({
        mesh,
        x: c.x,
        y: c.y,
        baseY: c.y,
        value: c.value,
        isSecret,
        phase: c.x * 0.02,
        collected: false,
      });
    }

    // Hazards (Spikes, Spinning Blades, Lava Pools)
    for (const hz of this.level.hazards) {
      const group = buildHazard3D(hz, this.theme, this);
      this.scene.add(group);
      const w = hz.w ?? 72;
      if (hz.kind === 'spinning_blade') {
        this.hazards.push({
          kind: hz.kind,
          group,
          left: hz.x - 19,
          right: hz.x + 19,
          top: hz.y - 34,
          bottom: hz.y,
        });
      } else {
        this.hazards.push({
          kind: hz.kind,
          group,
          left: hz.x - w / 2 + 8,
          right: hz.x + w / 2 - 8,
          top: hz.y - (hz.kind === 'lava_pool' ? 16 : 22),
          bottom: hz.y + 4,
        });
      }
    }

    // Enemies & Stage Bosses
    for (const en of this.level.enemies) {
      const rig = buildEnemy3D(en, this);
      let hpFillMesh: THREE.Mesh | undefined;
      if (en.isBoss) {
        const bgMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
        const fgMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
        const bg = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.1, 0.24)), bgMat);
        bg.position.set(0, 3.35, 0.1);
        hpFillMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.0, 0.16)), fgMat);
        hpFillMesh.position.set(0, 3.35, 0.12);
        rig.group.add(bg, hpFillMesh);
      }
      this.scene.add(rig.group);
      this.enemies.push({
        def: en,
        rig,
        x: en.x,
        y: en.y,
        baseY: en.y,
        hp: en.isBoss ? 5 : 1,
        maxHp: en.isBoss ? 5 : 1,
        dir: 1,
        alive: true,
        roared: false,
        bobPhase: en.x * 0.03,
        hitFlash: 0,
        hpFillMesh,
      });
    }

    // Goal Shrine
    this.goalShrine = buildGoalShrine3D(this.level.goal, this);
    this.scene.add(this.goalShrine.group);
  }

  private buildHero(): void {
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
      this.heroRig.dispose();
    }
    this.heroRig = buildRobloxCharacterRig3D(this.charDef, false, 'knife', '#facc15');
    this.heroRig.root.scale.setScalar(0.74);
    this.scene.add(this.heroRig.root);
    this.syncHeroTransform(0);
  }

  private syncHeroTransform(dt: number): void {
    const halfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
    this.heroRig.root.position.set(pxTo3dX(this.playerX), pxTo3dY(this.playerY + halfH), 0);
    const targetYaw = this.facing === 1 ? Math.PI * 0.42 : -Math.PI * 0.42;
    this.heroRig.root.rotation.y =
      dt > 0 ? THREE.MathUtils.damp(this.heroRig.root.rotation.y, targetYaw, 18, dt) : targetYaw;

    if (this.invulnTimer > 0) {
      this.heroRig.root.visible = Math.floor(this.invulnTimer * 16) % 2 === 0;
    } else {
      this.heroRig.root.visible = true;
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      this.callbacks.onPauseToggle?.();
      return;
    }
    this.keys.add(e.code);
    if (!e.repeat && (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp')) {
      this.triggerJump();
    }
    if (!e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF' || e.code === 'KeyE')) {
      this.triggerAbility();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  public resize(aspect: number): void {
    this.aspect = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public setSelectedCharacter(characterId: string, forceRebuild = false): void {
    if (!forceRebuild && this.charDef.id === characterId) return;
    this.charDef = getCharacterById(characterId);
    this.maxHearts = this.charDef.ability === 'crispy_salad_heal' ? 4 : 3;
    this.hearts = Math.min(this.maxHearts, Math.max(1, this.hearts));
    this.buildHero();
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public setTouchHorizontal(dir: number): void {
    this.touchMoveDir = THREE.MathUtils.clamp(dir, -1, 1);
  }

  public setTouchSlide(down: boolean): void {
    this.touchSlideDown = down;
  }

  public triggerJump(): void {
    this.touchJumpQueued = true;
  }

  public triggerAbility(): void {
    this.touchAbilityQueued = true;
  }

  private applyCameraTransform(dt: number): void {
    const isPortrait = this.aspect < 1;
    const camZ = isPortrait ? 22.5 : 17.8;
    const maxWorldX3 = Math.max(18, pxTo3dX(this.level.worldWidth) - 10);
    const targetX = THREE.MathUtils.clamp(
      pxTo3dX(this.playerX) + (isPortrait ? 0.5 : 2.1 * this.facing),
      9,
      maxWorldX3
    );
    const targetY = THREE.MathUtils.clamp(pxTo3dY(this.playerY - 75), -14, 5.5);

    if (dt > 0) {
      this.camX = THREE.MathUtils.damp(this.camX, targetX, 7.5, dt);
      this.camY = THREE.MathUtils.damp(this.camY, targetY, 7.5, dt);
    } else {
      this.camX = targetX;
      this.camY = targetY;
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      sx = (Math.random() - 0.5) * this.shakeStrength;
      sy = (Math.random() - 0.5) * this.shakeStrength;
    }

    this.camera.position.set(this.camX + sx, this.camY + 1.5 + sy, camZ);
    this.camera.lookAt(this.camX + sx, this.camY - 0.35 + sy, 0);

    if (this.skyMesh) {
      this.skyMesh.position.x = this.camX;
    }
  }

  private triggerShake(durationSec: number, strength: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, durationSec);
    this.shakeStrength = Math.max(this.shakeStrength, strength);
  }

  private scheduleDelayed(delayMs: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      if (!this.disposed) fn();
    }, delayMs);
    this.delayedTimers.push(id);
  }

  public update(dt: number, elapsed: number): void {
    if (this.disposed) return;

    const pad = gamepadManager.poll(this.settings.psBindings);
    if (pad.pauseJustPressed) {
      this.callbacks.onPauseToggle?.();
    }

    if (this.isPaused) return;

    if (this.finished) {
      this.victoryTimer += dt;
      this.goalShrine.star.rotation.y += dt * 4.5;
      animateRobloxRig3D(this.heroRig, dt, 0, false, 'victory_spin', false);
      this.updateTransientFx(dt);
      this.applyCameraTransform(dt);
      return;
    }

    if (!this.dead) {
      this.elapsedSec += dt;
    }

    // Drift 3D clouds smoothly
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += (0.32 + (i % 3) * 0.16) * dt;
    }

    // Rotate Goal Star
    this.goalShrine.star.rotation.y = elapsed * 2.2;
    this.goalShrine.star.position.y = 1.85 + Math.sin(elapsed * 3.1) * 0.14;

    // Animate Moving Platforms + carry hero if standing cleanly on top
    for (const mp of this.platforms) {
      if (mp.def.kind !== 'moving') continue;
      mp.prevX = mp.x;
      mp.prevY = mp.y;
      mp.phase += dt * (mp.def.moveSpeed ?? 1.5);
      const offset = Math.sin(mp.phase) * (mp.def.moveRange ?? 100);
      if (mp.def.moveAxis === 'y') {
        mp.y = mp.originY + offset;
      } else {
        mp.x = mp.originX + offset;
      }
      mp.group.position.set(
        (mp.x + mp.def.w / 2) * WORLD_SCALE,
        -(mp.y + mp.def.h / 2) * WORLD_SCALE,
        0
      );
      const halfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
      if (
        !this.dead &&
        this.grounded &&
        this.playerX + PLAYER_HALF_W_PX > mp.x &&
        this.playerX - PLAYER_HALF_W_PX < mp.x + mp.def.w &&
        Math.abs(this.playerY + halfH - mp.prevY) <= 10
      ) {
        this.playerX += mp.x - mp.prevX;
        this.playerY += mp.y - mp.prevY;
      }
    }

    // Bump feedback for ?-blocks
    for (const blk of this.mysteryBlocks) {
      if (blk.bumpTimer > 0) {
        blk.bumpTimer = Math.max(0, blk.bumpTimer - dt);
        blk.mesh.position.y = blk.baseY3 + Math.sin((blk.bumpTimer / 0.16) * Math.PI) * 0.28;
      } else {
        blk.mesh.position.y = blk.baseY3;
      }
    }

    // Rotate Hazards
    for (const hz of this.hazards) {
      if (hz.kind === 'spinning_blade') {
        hz.group.rotation.z -= dt * 7.5;
      }
    }

    // Coins & Gems (including magnet pull when special abilities active)
    const magnetPull =
      (this.charDef.ability === 'chaotic_hair_whirl' ||
        this.charDef.ability === 'rock_guitar_shockwave' ||
        this.charDef.ability === 'granny_turbo_slipper') &&
      this.abilityActiveTimer > 0;
    const pLeft = this.playerX - 22;
    const pRight = this.playerX + 22;
    const pTop = this.isSliding ? this.playerY : this.playerY - 34;
    const pBottom = this.playerY + 34;

    for (const c of this.coins) {
      if (c.collected) continue;
      c.phase += dt * 3.6;
      if (magnetPull && Math.hypot(this.playerX - c.x, this.playerY - c.y) < 260) {
        c.x = THREE.MathUtils.lerp(c.x, this.playerX, dt * 8);
        c.baseY = THREE.MathUtils.lerp(c.baseY, this.playerY, dt * 8);
      }
      c.y = c.baseY + Math.sin(c.phase) * 7;
      c.mesh.position.set(pxTo3dX(c.x), pxTo3dY(c.y), 0);
      c.mesh.rotation.y += dt * (c.isSecret ? 3.4 : 2.8);

      if (
        !this.dead &&
        c.x + 16 > pLeft &&
        c.x - 16 < pRight &&
        c.y + 16 > pTop &&
        c.y - 16 < pBottom
      ) {
        c.collected = true;
        this.scene.remove(c.mesh);
        this.coinsCollected += c.value;
        if (c.isSecret) this.secretsFound++;
        soundEngine.playCoin(c.isSecret);
        this.spawnBurst3D(c.x, c.y, c.isSecret ? 0x34d399 : 0xfacc15, 8);
      }
    }

    if (this.dead) {
      this.playerVy = Math.min(980, this.playerVy + GRAVITY_PX * dt);
      this.playerY += this.playerVy * dt;
      this.syncHeroTransform(dt);
      animateRobloxRig3D(this.heroRig, dt, 0, false, 'none', false, 0, true);
      this.updateTransientFx(dt);
      this.applyCameraTransform(dt);
      return;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.abilityCooldownTimer > 0) {
      this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - dt);
    }
    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
    }
    if (this.slideBurstTimer > 0) this.slideBurstTimer = Math.max(0, this.slideBurstTimer - dt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);

    // Unified Keyboard + Touch + PlayStation DualSense Input
    const kbMove =
      (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) -
      (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0);
    const rawMove =
      Math.abs(pad.moveX) > 0.1
        ? pad.moveX
        : Math.abs(this.touchMoveDir) > 0.1
        ? this.touchMoveDir
        : kbMove;
    const moveAxis = THREE.MathUtils.clamp(rawMove, -1, 1);

    const slideHeld =
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyC') ||
      this.touchSlideDown ||
      pad.slideDown;

    if (slideHeld && this.grounded && !this.isSliding) {
      this.isSliding = true;
      this.slideBurstTimer = 0.34;
      this.playerY += PLAYER_HALF_H_PX - 17;
      soundEngine.playSlide();
      this.spawnBurst3D(this.playerX - this.facing * 14, this.playerY + 12, 0xffffff, 6);
    } else if (this.isSliding && (!slideHeld || !this.grounded)) {
      if (!this.hasOverheadCeiling()) {
        this.isSliding = false;
        this.slideBurstTimer = 0;
        this.playerY -= PLAYER_HALF_H_PX - 17;
        this.clampPlayerOutOfSolids();
      }
    }

    if (pad.jumpJustPressed) this.touchJumpQueued = true;
    const jumpJustPressed = this.touchJumpQueued;
    this.touchJumpQueued = false;
    if (jumpJustPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (pad.abilityJustPressed || pad.r1JustPressed) this.touchAbilityQueued = true;
    const abilityPressed = this.touchAbilityQueued;
    this.touchAbilityQueued = false;
    if (abilityPressed) {
      this.tryActivateAbility(this.grounded);
    }

    const isDashing =
      (this.charDef.ability === 'crimson_jet_overdrive' ||
        this.charDef.ability === 'neon_chain_lightning' ||
        this.charDef.ability === 'armored_shell_spin' ||
        this.charDef.ability === 'mango_slip_trap') &&
      this.abilityActiveTimer > 0;
    const isBouncyBubble =
      (this.charDef.ability === 'pou_elastic_smash' ||
        this.charDef.ability === 'chubby_gravity_bounce') &&
      this.abilityActiveTimer > 0;
    const isShielded =
      isBouncyBubble ||
      ((this.charDef.ability === 'royal_crown_nova' ||
        this.charDef.ability === 'orbital_thunder_strike' ||
        this.charDef.ability === 'cursed_bandage_snare' ||
        this.charDef.ability === 'dazzling_smile_flash' ||
        this.charDef.ability === 'crispy_salad_heal') &&
        this.abilityActiveTimer > 0);
    const isGliding =
      this.charDef.ability === 'tpose_levitation_spin' && this.abilityActiveTimer > 0;

    if (isDashing) {
      this.playerVx = this.facing * 790;
      this.playerVy = 0;
      this.dashAfterimageTimer -= dt;
      if (this.dashAfterimageTimer <= 0) {
        this.dashAfterimageTimer = 0.06;
        this.spawnBurst3D(this.playerX, this.playerY, this.charDef.accentColor, 4);
      }
    } else {
      const speedAbilityBoost =
        (this.charDef.ability === 'chili_crunch_nova' ||
          this.charDef.ability === 'dazzling_smile_flash' ||
          this.charDef.ability === 'granny_turbo_slipper' ||
          this.charDef.ability === 'orbital_thunder_strike') &&
        this.abilityActiveTimer > 0
          ? 1.24
          : 1;
      const baseSpeed =
        310 * this.charDef.speedMultiplier * (isGliding ? 1.18 : 1) * speedAbilityBoost;
      const onIce =
        this.grounded &&
        this.platforms.some(
          (p) =>
            p.def.kind === 'ice' &&
            this.playerX + PLAYER_HALF_W_PX > p.x &&
            this.playerX - PLAYER_HALF_W_PX < p.x + p.def.w &&
            Math.abs(this.playerY + (this.isSliding ? 17 : PLAYER_HALF_H_PX) - p.y) <= 10
        );
      const accelFactor = onIce ? 3.8 : this.grounded ? 19 : 12;
      const targetVx = this.isSliding
        ? this.slideBurstTimer > 0
          ? this.facing * 445 * this.charDef.speedMultiplier
          : moveAxis * baseSpeed * 0.65
        : moveAxis * baseSpeed;
      this.playerVx = THREE.MathUtils.damp(this.playerVx, targetVx, accelFactor, dt);
      if (!this.isSliding && Math.abs(moveAxis) > 0.1) {
        this.facing = moveAxis > 0 ? 1 : -1;
      }
      this.playerVy = Math.min(1040, this.playerVy + GRAVITY_PX * dt);
    }

    const jumpPower = -655 * this.charDef.jumpMultiplier * (isBouncyBubble ? 1.2 : 1);
    if (isBouncyBubble && this.grounded) {
      this.playerVy = jumpPower * 0.92;
      soundEngine.playBounce();
    } else if (this.jumpBufferTimer > 0 && !(this.isSliding && this.hasOverheadCeiling())) {
      if (this.isSliding) {
        this.isSliding = false;
        this.slideBurstTimer = 0;
        this.playerY -= PLAYER_HALF_H_PX - 17;
        this.clampPlayerOutOfSolids();
      }
      if (this.coyoteTimer > 0) {
        this.playerVy = jumpPower;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        soundEngine.playJump(this.charDef.voiceProfile);
        this.spawnBurst3D(this.playerX, this.playerY + 26, 0xffffff, 5);
      } else if (
        !this.airJumpUsed &&
        (this.charDef.ability === 'royal_crown_nova' ||
          this.charDef.ability === 'royal_frog_barrage' ||
          this.charDef.ability === 'disco_spotlight_stun')
      ) {
        this.airJumpUsed = true;
        this.jumpBufferTimer = 0;
        this.playerVy = jumpPower * 0.95;
        soundEngine.playDoubleJump(this.charDef.voiceProfile);
        this.spawnBurst3D(this.playerX, this.playerY + 26, this.charDef.accentColor, 8);
      }
    }

    if (isGliding && this.playerVy > 85) {
      this.playerVy = 85;
    }

    // Resolve X + Y collisions cleanly against platforms, pipes, and mystery blocks
    this.resolvePhysicsStep(dt);

    if (this.grounded) {
      if (!this.wasGrounded) {
        this.landTimer = 0.14;
        if (this.meteorSlamDiving) {
          this.executeMeteorShockwave();
        } else {
          soundEngine.playLand();
        }
      }
      this.coyoteTimer = 0.11;
      this.airJumpUsed = false;
      this.meteorSlamDiving = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.wasGrounded = this.grounded;

    // Checkpoints
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      if (!cp.activated && Math.abs(this.playerX - cp.x) < 48 && Math.abs(this.playerY - cp.y) < 100) {
        cp.activated = true;
        cp.mat.color.setHex(0x4ade80);
        cp.mat.emissive.setHex(0x16a34a);
        cp.mat.emissiveIntensity = 0.6;
        cp.banner.position.y = 1.9;
        this.respawnPoint = { x: cp.x, y: cp.y - 60 };
        this.checkpointIndex = Math.max(this.checkpointIndex, i + 1);
        soundEngine.playCheckpoint();
        this.spawnBurst3D(cp.x, cp.y - 75, 0x4ade80, 12);
      }
    }

    // Projectiles & Enemy Collisions
    this.updateProjectiles(dt);
    this.updateEnemies(dt, isDashing || isShielded);

    // Hazards
    if (!isShielded && !this.dead) {
      const halfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
      const hLeft = this.playerX - PLAYER_HALF_W_PX + 4;
      const hRight = this.playerX + PLAYER_HALF_W_PX - 4;
      const hTop = this.playerY - halfH + 4;
      const hBottom = this.playerY + halfH - 2;
      for (const hz of this.hazards) {
        if (hRight > hz.left && hLeft < hz.right && hBottom > hz.top && hTop < hz.bottom) {
          this.hurtPlayer();
          break;
        }
      }
    }

    // Fall into abyss
    if (this.playerY > this.level.fallLimitY) {
      this.hurtPlayer(true);
    }

    // Reach Goal Shrine
    if (
      !this.dead &&
      Math.abs(this.playerX - this.level.goal.x) < 58 &&
      Math.abs(this.playerY - (this.level.goal.y - 60)) < 95
    ) {
      this.completeStage();
      return;
    }

    if (this.grounded && Math.abs(this.playerVx) > 45) {
      soundEngine.playFootstep();
      this.stepParticleTimer -= dt;
      if (this.stepParticleTimer <= 0) {
        this.stepParticleTimer = 0.18;
        this.spawnBurst3D(this.playerX, this.playerY + 28, 0xffffff, 1);
      }
    }

    let animState: CharacterAnimState = 'idle';
    if (this.abilityActiveTimer > 0) animState = 'ability';
    else if (this.isSliding) animState = 'slide';
    else if (!this.grounded) animState = this.playerVy < 0 ? 'jump' : 'fall';
    else if (this.landTimer > 0) animState = 'land';
    else if (Math.abs(this.playerVx) > 190) animState = 'run';
    else if (Math.abs(this.playerVx) > 20) animState = 'walk';

    this.syncHeroTransform(dt);
    animateRobloxRig3D(
      this.heroRig,
      dt,
      Math.abs(this.playerVx) * WORLD_SCALE,
      this.abilityActiveTimer > 0,
      'none',
      this.isSliding
    );

    this.updateTransientFx(dt);
    this.applyCameraTransform(dt);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.066) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot(false, animState);
    }
  }

  private resolvePhysicsStep(dt: number): void {
    const halfW = PLAYER_HALF_W_PX;
    const halfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
    const preFootY = this.playerY + halfH;
    const preHeadY = this.playerY - halfH;

    // 1. Horizontal step
    this.playerX = THREE.MathUtils.clamp(
      this.playerX + this.playerVx * dt,
      26,
      this.level.worldWidth - 26
    );

    // Solid horizontal walls (ignore same-level floor seams within 10px of feet so ground transitions never snag)
    for (const p of this.platforms) {
      if (p.def.oneWay || p.def.kind === 'ledge') continue;
      if (Math.abs(preFootY - p.y) <= 10) continue;
      if (
        preFootY - 8 > p.y &&
        preHeadY + 8 < p.y + p.def.h &&
        this.playerX + halfW > p.x &&
        this.playerX - halfW < p.x + p.def.w
      ) {
        if (this.playerVx > 0) {
          this.playerX = p.x - halfW;
          this.playerVx = 0;
        } else if (this.playerVx < 0) {
          this.playerX = p.x + p.def.w + halfW;
          this.playerVx = 0;
        }
      }
    }

    for (const pipe of this.pipes) {
      const pLeft = pipe.x - 28;
      const pRight = pipe.x + 28;
      const pTop = pipe.bottomY - pipe.height;
      const pBot = pipe.bottomY;
      if (
        this.playerY + halfH - 4 > pTop &&
        this.playerY - halfH + 4 < pBot &&
        this.playerX + halfW > pLeft &&
        this.playerX - halfW < pRight
      ) {
        if (this.playerVx > 0) {
          this.playerX = pLeft - halfW;
          this.playerVx = 0;
        } else if (this.playerVx < 0) {
          this.playerX = pRight + halfW;
          this.playerVx = 0;
        }
      }
    }

    // 2. Vertical step
    const prevBottom = this.playerY + halfH;
    const prevTop = this.playerY - halfH;
    this.playerY += this.playerVy * dt;
    this.grounded = false;

    for (const p of this.platforms) {
      if (this.playerX + halfW <= p.x + 2 || this.playerX - halfW >= p.x + p.def.w - 2) {
        continue;
      }
      const isOneWay = Boolean(p.def.oneWay || p.def.kind === 'ledge');
      if (this.playerVy >= 0 && prevBottom <= p.y + 14 && this.playerY + halfH >= p.y) {
        if (p.def.kind === 'bounce') {
          this.playerY = p.y - halfH;
          this.playerVy = -810;
          soundEngine.playBounce();
          this.spawnBurst3D(this.playerX, p.y, 0xf43f5e, 10);
        } else {
          this.playerY = p.y - halfH;
          this.playerVy = 0;
          this.grounded = true;
        }
      } else if (
        !isOneWay &&
        this.playerVy < 0 &&
        prevTop >= p.y + p.def.h - 14 &&
        this.playerY - halfH <= p.y + p.def.h
      ) {
        this.playerY = p.y + p.def.h + halfH;
        this.playerVy = 0;
      }
    }

    // Pipes top landing & launcher
    for (const pipe of this.pipes) {
      if (pipe.cooldown > 0) pipe.cooldown = Math.max(0, pipe.cooldown - dt);
      const pLeft = pipe.x - 30;
      const pRight = pipe.x + 30;
      const pTop = pipe.bottomY - pipe.height;
      if (this.playerX + halfW <= pLeft || this.playerX - halfW >= pRight) continue;
      if (this.playerVy >= 0 && prevBottom <= pTop + 14 && this.playerY + halfH >= pTop) {
        this.playerY = pTop - halfH;
        if (pipe.isLauncher && pipe.cooldown <= 0) {
          pipe.cooldown = 0.45;
          this.playerVy = -780;
          soundEngine.playBounce();
          this.spawnBurst3D(this.playerX, pTop, 0x4ade80, 12);
        } else {
          this.playerVy = 0;
          this.grounded = true;
        }
      }
    }

    // Mystery ?-Blocks top & head-bump underside
    for (const blk of this.mysteryBlocks) {
      const bLeft = blk.x - 21;
      const bRight = blk.x + 21;
      const bTop = blk.y - 21;
      const bBot = blk.y + 21;
      if (this.playerX + halfW <= bLeft || this.playerX - halfW >= bRight) continue;

      if (this.playerVy >= 0 && prevBottom <= bTop + 12 && this.playerY + halfH >= bTop) {
        this.playerY = bTop - halfH;
        this.playerVy = 0;
        this.grounded = true;
      } else if (this.playerVy < 0 && prevTop >= bBot - 14 && this.playerY - halfH <= bBot) {
        this.playerY = bBot + halfH;
        this.playerVy = 20;
        if (!blk.used) {
          this.triggerMysteryBlock(blk);
        }
      }
    }
  }

  private hasOverheadCeiling(): boolean {
    const checkLeft = this.playerX - 15;
    const checkRight = this.playerX + 15;
    const headTop = this.playerY - 34;
    const headBot = this.playerY - 2;
    for (const p of this.platforms) {
      if (p.def.oneWay || p.def.kind === 'ledge') continue;
      if (checkRight > p.x && checkLeft < p.x + p.def.w && headBot > p.y && headTop < p.y + p.def.h) {
        return true;
      }
    }
    for (const blk of this.mysteryBlocks) {
      if (
        checkRight > blk.x - 21 &&
        checkLeft < blk.x + 21 &&
        headBot > blk.y - 21 &&
        headTop < blk.y + 21
      ) {
        return true;
      }
    }
    return false;
  }

  private clampPlayerOutOfSolids(): void {
    const halfW = PLAYER_HALF_W_PX;
    const halfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
    for (const p of this.platforms) {
      if (p.def.oneWay || p.def.kind === 'ledge') continue;
      if (
        this.playerX + halfW > p.x &&
        this.playerX - halfW < p.x + p.def.w &&
        this.playerY + halfH > p.y &&
        this.playerY - halfH < p.y + p.def.h
      ) {
        if (this.playerY <= p.y + 18) {
          this.playerY = p.y - halfH;
          this.playerVy = Math.min(0, this.playerVy);
          this.grounded = true;
        }
      }
    }
  }

  private triggerMysteryBlock(blk: MysteryBlockRuntime): void {
    if (blk.used) return;
    blk.used = true;
    blk.bumpTimer = 0.16;
    const mat = blk.mesh.material as THREE.MeshStandardMaterial;
    mat.map = this.qTexUsed;
    mat.needsUpdate = true;

    soundEngine.playBlockBump();
    this.spawnBurst3D(blk.x, blk.y - 24, 0xfacc15, 10);

    if (blk.reward === 'heart') {
      this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      soundEngine.playPurchase();
    } else if (blk.reward === 'secret_gem') {
      this.coinsCollected += blk.amount;
      this.secretsFound++;
      soundEngine.playCoin(true);
    } else {
      this.coinsCollected += blk.amount;
      soundEngine.playCoin(false);
    }
    this.pushHudSnapshot(true);
  }

  private tryActivateAbility(grounded: boolean): void {
    const ab = this.charDef.ability;

    if (
      (ab === 'royal_crown_nova' ||
        ab === 'elder_earthquake_clap' ||
        ab === 'dragon_shoryu_burst' ||
        ab === 'creeper_tnt_detonation') &&
      !grounded &&
      !this.meteorSlamDiving &&
      this.abilityCooldownTimer <= 0
    ) {
      this.meteorSlamDiving = true;
      this.abilityActiveTimer = 0.5;
      this.abilityCooldownTimer = this.charDef.cooldownSec;
      this.playerVy = 980;
      soundEngine.playAbility(this.charDef.voiceProfile);
      this.spawnBurst3D(this.playerX, this.playerY, this.charDef.accentColor, 12);
      return;
    }

    if (this.abilityCooldownTimer > 0) return;
    this.abilityCooldownTimer = this.charDef.cooldownSec;
    this.abilityActiveTimer = this.charDef.durationSec;
    soundEngine.playAbility(this.charDef.voiceProfile);
    if (this.settings.vibrationEnabled) {
      gamepadManager.rumble(0.25, 0.45, 90);
    }

    switch (ab) {
      case 'royal_crown_nova': {
        this.playerVy = -690;
        this.areaShockwaveDamage(this.playerX, this.playerY, 185);
        for (const vy of [-160, -50, 60, 170]) {
          this.spawnProjectile3D(0xfacc15, 0.3, this.facing * 520, vy, 0.72, 2);
        }
        break;
      }
      case 'chaotic_hair_whirl': {
        this.playerVx = this.facing * 420;
        this.playerVy = -240;
        this.areaShockwaveDamage(this.playerX, this.playerY, 200);
        this.spawnBurst3D(this.playerX, this.playerY, 0xe2e8f0, 14);
        break;
      }
      case 'orbital_thunder_strike': {
        this.areaShockwaveDamage(this.playerX, this.playerY, 190);
        for (const dy of [-90, 0, 90]) {
          this.spawnProjectile3D(0x38bdf8, 0.35, this.facing * 640, dy, 0.65, 3);
        }
        break;
      }
      case 'crimson_jet_overdrive': {
        this.spawnBurst3D(this.playerX, this.playerY, 0xef4444, 14);
        this.spawnProjectile3D(0xfbbf24, 0.36, this.facing * 680, -25, 0.75, 3);
        this.spawnProjectile3D(0xef4444, 0.36, this.facing * 680, 25, 0.75, 3);
        break;
      }
      case 'phantom_katana_slash': {
        this.playerX = THREE.MathUtils.clamp(
          this.playerX + this.facing * 84,
          30,
          this.level.worldWidth - 30
        );
        this.spawnProjectile3D(0xfacc15, 0.42, this.facing * 620, -40, 0.72, 3);
        this.spawnProjectile3D(0x818cf8, 0.38, this.facing * 590, 0, 0.72, 2);
        this.spawnProjectile3D(0xfacc15, 0.35, this.facing * 560, 40, 0.72, 2);
        break;
      }
      case 'jacko_sniper_volley': {
        this.spawnProjectile3D(0xf97316, 0.4, this.facing * 760, 0, 0.9, 4);
        this.spawnProjectile3D(0xfde047, 0.28, this.facing * 620, -70, 0.85, 2);
        break;
      }
      case 'cryo_tsunami_burst': {
        this.spawnProjectile3D(0x22d3ee, 0.44, this.facing * 640, 0, 0.7, 3);
        this.spawnProjectile3D(0x67e8f9, 0.34, this.facing * 540, -55, 0.7, 2);
        this.spawnProjectile3D(0x67e8f9, 0.34, this.facing * 540, 55, 0.7, 2);
        break;
      }
      case 'tpose_levitation_spin': {
        this.playerVy = Math.min(this.playerVy, -310);
        this.spawnProjectile3D(0x34d399, 0.34, this.facing * 500, 0, 0.6, 2);
        this.spawnProjectile3D(0x34d399, 0.3, this.facing * 320, 260, 0.55, 2);
        break;
      }
      case 'bubble_tidal_cannon': {
        this.playerVy = -710;
        for (const vx of [-150, -75, 0, 75, 150]) {
          this.spawnProjectile3D(0x38bdf8, 0.28, this.facing * 280 + vx, -340, 0.9, 2, {
            gravity: 840,
          });
        }
        break;
      }
      case 'creeper_tnt_detonation': {
        this.triggerShake(0.22, 0.32);
        this.spawnRingWave3D(this.playerX, this.playerY, 0x22c55e, 5.2);
        this.areaShockwaveDamage(this.playerX, this.playerY, 240);
        break;
      }
      case 'hellfire_ember_eruption': {
        this.areaShockwaveDamage(this.playerX, this.playerY, 190);
        for (const angleDeg of [-40, -20, 0, 20, 40]) {
          const rad = (angleDeg * Math.PI) / 180;
          this.spawnProjectile3D(
            0xef4444,
            0.32,
            this.facing * Math.cos(rad) * 560,
            Math.sin(rad) * 440 - 60,
            0.75,
            2
          );
        }
        break;
      }
      case 'neon_chain_lightning':
      case 'armored_shell_spin':
      case 'mango_slip_trap': {
        this.spawnBurst3D(this.playerX, this.playerY, this.charDef.accentColor, 14);
        this.areaShockwaveDamage(this.playerX, this.playerY, 160);
        break;
      }
      case 'pou_elastic_smash':
      case 'chubby_gravity_bounce': {
        this.playerVy = -700;
        this.spawnBurst3D(this.playerX, this.playerY, this.charDef.accentColor, 14);
        break;
      }
      case 'chili_crunch_nova': {
        this.areaShockwaveDamage(this.playerX, this.playerY, 180);
        for (const vy of [-130, 0, 130]) {
          this.spawnProjectile3D(0xfacc15, 0.3, this.facing * 560, vy, 0.72, 2);
        }
        break;
      }
      case 'crispy_salad_heal':
      case 'dazzling_smile_flash': {
        if (this.hearts < this.maxHearts) {
          this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        }
        this.areaShockwaveDamage(this.playerX, this.playerY, 185);
        this.spawnProjectile3D(this.charDef.accentColor, 0.34, this.facing * 520, 0, 0.65, 2);
        break;
      }
      case 'cursed_bandage_snare': {
        this.areaShockwaveDamage(this.playerX, this.playerY, 175);
        this.spawnProjectile3D(0xfacc15, 0.36, this.facing * 580, 0, 0.8, 3);
        this.spawnProjectile3D(0x71717a, 0.32, this.facing * 490, -40, 0.8, 2);
        break;
      }
      case 'dragon_shoryu_burst': {
        this.playerVx = this.facing * 350;
        this.playerVy = -720;
        this.areaShockwaveDamage(this.playerX, this.playerY - 25, 175);
        this.spawnProjectile3D(0xef4444, 0.44, this.facing * 630, 0, 0.85, 4);
        break;
      }
      case 'royal_frog_barrage': {
        this.playerVy = -790;
        for (const offset of [-110, 0, 110]) {
          this.spawnProjectile3D(0xfbbf24, 0.32, this.facing * 420 + offset, -280, 0.9, 2, {
            gravity: 660,
          });
        }
        break;
      }
      case 'giggle_sonic_ring':
      case 'rock_guitar_shockwave': {
        [0, 110, 220].forEach((delay, idx) => {
          this.scheduleDelayed(delay, () => {
            if (this.dead || this.finished) return;
            this.spawnRingWave3D(
              this.playerX,
              this.playerY,
              idx % 2 === 0 ? this.charDef.accentColor : 0xfacc15,
              5.0
            );
            this.areaShockwaveDamage(this.playerX, this.playerY, 215);
          });
        });
        break;
      }
      case 'elder_earthquake_clap': {
        this.triggerShake(0.18, 0.25);
        this.areaShockwaveDamage(this.playerX, this.playerY, 235);
        this.spawnBurst3D(this.playerX, this.playerY + 20, 0xfbbf24, 16);
        break;
      }
      case 'granny_turbo_slipper': {
        this.spawnProjectile3D(0xfacc15, 0.36, this.facing * 560, -35, 0.95, 3, {
          boomerang: true,
        });
        break;
      }
      case 'skull_sonic_roar': {
        this.playerVx = -this.facing * 160;
        this.playerVy = -320;
        this.spawnProjectile3D(0xe2e8f0, 0.45, this.facing * 660, 0, 0.6, 3);
        this.areaShockwaveDamage(this.playerX, this.playerY, 165);
        break;
      }
      case 'disco_spotlight_stun': {
        this.areaShockwaveDamage(this.playerX, this.playerY, 200);
        for (const offset of [-90, 0, 90]) {
          this.spawnProjectile3D(0xf472b6, 0.32, this.facing * 480 + offset, -200, 0.85, 2, {
            gravity: 540,
          });
        }
        break;
      }
    }
  }

  private executeMeteorShockwave(): void {
    this.meteorSlamDiving = false;
    this.triggerShake(0.18, 0.25);
    this.spawnRingWave3D(this.playerX, this.playerY + 24, this.charDef.accentColor, 4.5);
    this.spawnBurst3D(this.playerX, this.playerY + 26, this.charDef.accentColor, 14);
    this.areaShockwaveDamage(this.playerX, this.playerY, 195);
  }

  private areaShockwaveDamage(cx: number, cy: number, radius: number): void {
    for (const en of this.enemies) {
      if (!en.alive) continue;
      if (Math.hypot(cx - en.x, cy - (en.y - 24)) <= radius) {
        this.damageEnemy(en, 2);
      }
    }
    for (const blk of this.mysteryBlocks) {
      if (!blk.used && Math.hypot(cx - blk.x, cy - blk.y) <= radius) {
        this.triggerMysteryBlock(blk);
      }
    }
  }

  private spawnProjectile3D(
    color: number,
    radius3: number,
    vx: number,
    vy: number,
    life: number,
    damage: number,
    opts?: { boomerang?: boolean; gravity?: number }
  ): void {
    const mesh = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(radius3, 1)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.7,
          roughness: 0.2,
        })
      )
    );
    const sx = this.playerX + this.facing * 24;
    const sy = this.playerY - 6;
    mesh.position.set(pxTo3dX(sx), pxTo3dY(sy), 0);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      x: sx,
      y: sy,
      vx,
      vy,
      life,
      damage,
      boomerang: Boolean(opts?.boomerang),
      gravity: opts?.gravity ?? 0,
      hitEnemyIds: new Set(),
    });
  }

  private spawnBurst3D(px: number, py: number, color: number, count: number): void {
    const geo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.16, 0.16));
    const mat = this.trackMat(new THREE.MeshBasicMaterial({ color }));
    const x3 = pxTo3dX(px);
    const y3 = pxTo3dY(py);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x3, y3, (Math.random() - 0.5) * 0.4);
      this.scene.add(m);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.5 + Math.random() * 4.2;
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 1.5,
        vz: (Math.random() - 0.5) * 2.2,
        life: 0.38,
        maxLife: 0.38,
      });
    }
  }

  private spawnRingWave3D(px: number, py: number, color: number, targetScale: number): void {
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    const mesh = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.45, 0.65, 22)), mat);
    mesh.position.set(pxTo3dX(px), pxTo3dY(py), 0.2);
    mesh.userData.targetScale = targetScale;
    this.scene.add(mesh);
    this.waves.push({ mesh, mat, life: 0.38, maxLife: 0.38 });
  }

  private updateTransientFx(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 12 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.05, pt.life / pt.maxLife));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      const p = 1 - Math.max(0, w.life / w.maxLife);
      const s = 1 + p * ((w.mesh.userData.targetScale as number) ?? 4.5);
      w.mesh.scale.setScalar(s);
      w.mat.opacity = 1 - p;
      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        this.waves.splice(i, 1);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.gravity) pr.vy += pr.gravity * dt;
      if (pr.boomerang && pr.life < 0.42) {
        pr.vx = THREE.MathUtils.lerp(pr.vx, (this.playerX - pr.x) * 3.5, dt * 8);
        pr.vy = THREE.MathUtils.lerp(pr.vy, (this.playerY - pr.y) * 3.5, dt * 8);
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.mesh.position.set(pxTo3dX(pr.x), pxTo3dY(pr.y), 0);
      pr.mesh.rotation.z += dt * 12;

      for (const en of this.enemies) {
        if (!en.alive || pr.hitEnemyIds.has(en.def.id)) continue;
        const hitR = en.def.isBoss ? 72 : 38;
        if (Math.hypot(pr.x - en.x, pr.y - (en.y - (en.def.isBoss ? 55 : 22))) <= hitR) {
          pr.hitEnemyIds.add(en.def.id);
          this.damageEnemy(en, pr.damage);
        }
      }

      if (pr.life <= 0) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number, hasContactPower: boolean): void {
    const pHalfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
    const pLeft = this.playerX - PLAYER_HALF_W_PX;
    const pRight = this.playerX + PLAYER_HALF_W_PX;
    const pTop = this.playerY - pHalfH;
    const pBottom = this.playerY + pHalfH;

    for (const en of this.enemies) {
      if (!en.alive) continue;

      en.bobPhase += dt * 4.2;
      const distX = Math.abs(en.x - this.playerX);
      if ((en.def.kind === 'shadow_chaser' || en.def.isBoss) && distX < 320) {
        if (!en.roared) {
          en.roared = true;
          soundEngine.playBossRoar();
        }
        en.dir = this.playerX > en.x ? 1 : -1;
      }

      en.x += en.dir * en.def.speed * dt;
      if (en.x >= en.def.maxX) {
        en.x = en.def.maxX;
        en.dir = -1;
      } else if (en.x <= en.def.minX) {
        en.x = en.def.minX;
        en.dir = 1;
      }

      if (en.def.kind === 'sky_pepper') {
        en.y = en.baseY + Math.sin(en.bobPhase) * 24;
      } else {
        en.y = en.baseY;
      }

      en.rig.group.position.set(pxTo3dX(en.x), pxTo3dY(en.y), 0);
      en.rig.group.rotation.y = en.dir === 1 ? Math.PI * 0.42 : -Math.PI * 0.42;

      if (en.hitFlash > 0) {
        en.hitFlash = Math.max(0, en.hitFlash - dt);
      }
      animateEnemyRig3D(en.rig, dt, en.bobPhase, en.hitFlash);

      if (en.hpFillMesh) {
        const ratio = Math.max(0.01, en.hp / en.maxHp);
        en.hpFillMesh.scale.x = ratio;
        en.hpFillMesh.position.x = -(1 - ratio);
      }

      const ew = en.def.isBoss ? 44 : 22;
      const eh = en.def.isBoss ? 92 : 42;
      if (pRight > en.x - ew && pLeft < en.x + ew && pBottom > en.y - eh && pTop < en.y) {
        const isStomp = this.playerVy > 40 && this.playerY < en.y - (en.def.isBoss ? 44 : 18);
        if (hasContactPower) {
          this.damageEnemy(en, 3);
        } else if (isStomp) {
          this.playerVy = -515;
          soundEngine.playEnemyStomp();
          if (this.settings.vibrationEnabled) gamepadManager.rumble(0.3, 0.5, 90);
          this.damageEnemy(en, 1);
        } else {
          this.hurtPlayer();
        }
      }
    }
  }

  private damageEnemy(en: EnemyRuntime, dmg: number): void {
    if (!en.alive) return;
    en.hp -= dmg;
    soundEngine.playBossHit();
    if (this.settings.vibrationEnabled) gamepadManager.rumble(0.35, 0.6, 100);
    this.spawnBurst3D(en.x, en.y - 26, 0xfb7185, 10);

    if (en.hp <= 0) {
      en.alive = false;
      this.scene.remove(en.rig.group);
      this.callbacks.onEnemyDefeated();
      if (en.def.isBoss) {
        this.callbacks.onBossDefeated?.();
      }
      this.coinsCollected += en.def.isBoss ? 50 : 8;
    } else {
      en.hitFlash = 0.16;
    }
  }

  private hurtPlayer(fromPit = false): void {
    if (this.dead || this.finished) return;
    if (!fromPit && this.invulnTimer > 0) return;

    this.hearts = Math.max(0, this.hearts - 1);
    this.pushHudSnapshot(true);

    if (this.hearts <= 0) {
      this.dead = true;
      soundEngine.playDeath(this.charDef.voiceProfile);
      if (this.settings.vibrationEnabled) gamepadManager.rumble(0.75, 0.85, 220);
      this.playerVy = -420;
      this.scheduleDelayed(850, () => {
        if (!this.finished && !this.disposed) {
          this.callbacks.onGameOver();
        }
      });
      return;
    }

    soundEngine.playHurt(this.charDef.voiceProfile);
    if (this.settings.vibrationEnabled) gamepadManager.rumble(0.55, 0.65, 140);
    this.invulnTimer = 1.45;
    this.triggerShake(0.14, 0.2);

    if (fromPit) {
      this.isSliding = false;
      this.playerX = this.respawnPoint.x;
      this.playerY = this.respawnPoint.y;
      this.playerVx = 0;
      this.playerVy = 0;
      this.clampPlayerOutOfSolids();
    } else {
      this.playerVx = -this.facing * 240;
      this.playerVy = -340;
    }
  }

  private completeStage(): void {
    if (this.finished || this.dead) return;
    this.finished = true;
    this.playerVx = 0;
    this.playerVy = 0;
    soundEngine.playVictory();
    this.spawnBurst3D(this.level.goal.x, this.level.goal.y - 70, 0xfacc15, 22);

    const coinRatio = this.totalLevelCoins > 0 ? this.coinsCollected / this.totalLevelCoins : 1;
    const stars =
      this.hearts >= 3 && coinRatio >= 0.75 ? 3 : coinRatio >= 0.45 || this.hearts >= 2 ? 2 : 1;

    this.scheduleDelayed(920, () => {
      if (this.disposed) return;
      this.callbacks.onLevelComplete({
        levelId: this.level.id,
        coinsCollected: this.coinsCollected,
        totalCoins: this.totalLevelCoins,
        secretsFound: this.secretsFound,
        rewardCoins: this.level.rewardCoins,
        stars,
        elapsedSec: Math.round(this.elapsedSec),
      });
    });
  }

  private pushHudSnapshot(force: boolean, animState: CharacterAnimState = 'idle'): void {
    if (!force && this.finished) return;
    const progress = THREE.MathUtils.clamp(
      (this.playerX - this.level.spawn.x) / Math.max(1, this.level.goal.x - this.level.spawn.x),
      0,
      1
    );

    this.callbacks.onHudUpdate({
      levelId: this.level.id,
      levelNameAr: this.level.nameAr,
      world: this.level.world,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      coinsCollected: this.coinsCollected,
      totalLevelCoins: this.totalLevelCoins,
      secretsFound: this.secretsFound,
      totalSecrets: this.totalSecrets,
      elapsedSec: Math.floor(this.elapsedSec),
      abilityCooldownRatio:
        this.charDef.cooldownSec > 0
          ? THREE.MathUtils.clamp(this.abilityCooldownTimer / this.charDef.cooldownSec, 0, 1)
          : 0,
      abilityActive: this.abilityActiveTimer > 0,
      checkpointIndex: this.checkpointIndex,
      totalCheckpoints: this.checkpoints.length,
      distanceProgress: progress,
      animState,
    });
  }

  public dispose(): void {
    this.disposed = true;
    for (const id of this.delayedTimers) clearTimeout(id);
    this.delayedTimers = [];
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.heroRig?.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.envRT?.dispose();
    this.pmrem?.dispose();
  }
}
