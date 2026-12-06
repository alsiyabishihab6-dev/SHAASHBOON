import Phaser from 'phaser';
import { getCharacterById } from '../characters/characterRegistry';
import { soundEngine } from '../audio/soundEngine';
import { gamepadManager } from '../input/gamepadManager';
import { getLevel2DDefinition } from '../levels/levelGenerator2D';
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
  buildCharacterHeadTextures,
  ensureBiomeTextures,
  ensureSharedGameTextures,
  getBiomeEnemyTexture,
  queueCharacterPortraits,
} from './artTextures';
import { CharacterRig2D } from './CharacterRig2D';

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

export interface PlaySceneInitData {
  levelId: number;
  characterId: string;
  settings: GameSettings;
  callbacks: PlaySceneCallbacks;
}

interface MovingPlatformRuntime {
  def: Platform2DDef;
  sprite: Phaser.GameObjects.TileSprite;
  body: Phaser.Physics.Arcade.Body;
  originX: number;
  originY: number;
  phase: number;
  prevX: number;
  prevY: number;
}

interface MysteryBlockRuntime {
  id: string;
  sprite: Phaser.Physics.Arcade.Image;
  reward: 'coins' | 'secret_gem' | 'heart';
  amount: number;
  used: boolean;
}

interface EnemyRuntime {
  def: Enemy2DDef;
  sprite: Phaser.Physics.Arcade.Sprite;
  hp: number;
  maxHp: number;
  dir: 1 | -1;
  baseY: number;
  alive: boolean;
  roared: boolean;
  bobPhase: number;
  hpBar?: Phaser.GameObjects.Graphics;
}

interface CheckpointRuntime {
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  activated: boolean;
}

interface CoinRuntime {
  sprite: Phaser.Physics.Arcade.Image;
  value: number;
  isSecret: boolean;
  baseY: number;
  phase: number;
  collected: boolean;
}

interface HeroProjectile {
  sprite: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  boomerang?: boolean;
  gravity?: number;
  hitEnemyIds: Set<string>;
}

export class PlayScene extends Phaser.Scene {
  private level!: Level2DDef;
  private theme!: WorldTheme2D;
  private charDef!: CharacterDef;
  private settings!: GameSettings;
  private callbacks!: PlaySceneCallbacks;

  private playerContainer!: Phaser.GameObjects.Container;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerRig!: CharacterRig2D;

  private staticColliders!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayColliders!: Phaser.Physics.Arcade.StaticGroup;
  private movingPlatforms: MovingPlatformRuntime[] = [];
  private bouncePads: { rect: Phaser.Geom.Rectangle; sprite: Phaser.GameObjects.Image; cooldown: number }[] = [];
  private launcherPipes: { rect: Phaser.Geom.Rectangle; cooldown: number }[] = [];
  private iceZones: Phaser.Geom.Rectangle[] = [];
  private mysteryBlocks: MysteryBlockRuntime[] = [];
  private coins: CoinRuntime[] = [];
  private checkpoints: CheckpointRuntime[] = [];
  private enemies: EnemyRuntime[] = [];
  private hazards: { kind: string; rect: Phaser.Geom.Rectangle; sprite: Phaser.GameObjects.Image }[] = [];
  private projectiles: HeroProjectile[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];

  private goalSprite!: Phaser.GameObjects.Image;
  private burstEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private skyBg!: Phaser.GameObjects.Image;
  private farMountains!: Phaser.GameObjects.Graphics;
  private nearHills!: Phaser.GameObjects.Graphics;

  private isPaused = false;
  private finished = false;
  private dead = false;
  private hearts = 3;
  private readonly maxHearts = 3;
  private coinsCollected = 0;
  private totalLevelCoins = 0;
  private secretsFound = 0;
  private totalSecrets = 0;
  private elapsedSec = 0;
  private hudSyncTimer = 0;
  private respawnPoint = { x: 150, y: 460 };
  private checkpointIndex = 0;

  private facing: 1 | -1 = 1;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpUsed = false;
  private invulnTimer = 0;
  private stepParticleTimer = 0;
  private wasGrounded = false;
  private landTimer = 0;

  private isSliding = false;
  private slideBurstTimer = 0;
  private slideCooldownTimer = 0;

  private abilityCooldownTimer = 0;
  private abilityActiveTimer = 0;
  private meteorSlamDiving = false;
  private dashAfterimageTimer = 0;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyC!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyF!: Phaser.Input.Keyboard.Key;
  private touchMoveDir = 0;
  private touchSlideDown = false;
  private touchJumpQueued = false;
  private touchAbilityQueued = false;

  constructor() {
    super({ key: 'PlayScene' });
  }

  public init(data: PlaySceneInitData): void {
    this.level = getLevel2DDefinition(data.levelId);
    this.theme = WORLD_THEMES[this.level.world];
    this.charDef = getCharacterById(data.characterId);
    this.settings = data.settings;
    this.callbacks = data.callbacks;

    this.isPaused = false;
    this.finished = false;
    this.dead = false;
    this.hearts = 3;
    this.coinsCollected = 0;
    this.secretsFound = 0;
    this.elapsedSec = 0;
    this.hudSyncTimer = 0;
    this.respawnPoint = { ...this.level.spawn };
    this.checkpointIndex = 0;
    this.facing = 1;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpUsed = false;
    this.invulnTimer = 0;
    this.wasGrounded = false;
    this.landTimer = 0;
    this.isSliding = false;
    this.slideBurstTimer = 0;
    this.slideCooldownTimer = 0;
    this.abilityCooldownTimer = 0;
    this.abilityActiveTimer = 0;
    this.meteorSlamDiving = false;
    this.dashAfterimageTimer = 0;
    this.touchMoveDir = 0;
    this.touchSlideDown = false;
    this.touchJumpQueued = false;
    this.touchAbilityQueued = false;

    this.movingPlatforms = [];
    this.bouncePads = [];
    this.launcherPipes = [];
    this.iceZones = [];
    this.mysteryBlocks = [];
    this.coins = [];
    this.checkpoints = [];
    this.enemies = [];
    this.hazards = [];
    this.projectiles = [];
    this.clouds = [];
  }

  public preload(): void {
    queueCharacterPortraits(this);
  }

  public create(): void {
    ensureSharedGameTextures(this);
    ensureBiomeTextures(this, this.level.world);
    buildCharacterHeadTextures(this);
    this.ensureLevelSkyTexture();

    this.physics.world.setBounds(0, -320, this.level.worldWidth, this.level.worldHeight + 480);
    this.physics.world.gravity.y = 1350;

    this.buildParallaxBackground();
    this.buildWorldGeometry();
    this.buildEntities();
    this.buildPlayer();
    this.setupCamera();
    this.setupKeyboard();

    this.burstEmitter = this.add.particles(0, 0, 'particle_glow', {
      speed: { min: 60, max: 230 },
      scale: { start: 0.72, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 420,
      emitting: false,
    }).setDepth(35);

    this.scale.on('resize', this.handleResize, this);
    this.handleResize();
    this.pushHudSnapshot(true);
  }

  private ensureLevelSkyTexture(): void {
    const key = `sky_grad_${this.level.world}`;
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, 4, 512);
    if (!tex) return;
    const ctx = tex.getContext();
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, this.theme.skyTop);
    g.addColorStop(1, this.theme.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 512);
    tex.refresh();
  }

  private buildParallaxBackground(): void {
    this.skyBg = this.add
      .image(0, 0, `sky_grad_${this.level.world}`)
      .setOrigin(0, 0)
      .setDisplaySize(2400, 1400)
      .setScrollFactor(0)
      .setDepth(0);

    if (this.settings.graphicsQuality !== 'low' && this.level.world !== 'caves') {
      const sunHalo = this.add.graphics().setScrollFactor(0.03, 0.02).setDepth(0.5);
      const sunCol = this.level.world === 'volcanic' ? 0xfb923c : 0xfef08a;
      sunHalo.fillStyle(sunCol, 0.16);
      sunHalo.fillCircle(980, 120, 145);
      sunHalo.fillStyle(sunCol, 0.32);
      sunHalo.fillCircle(980, 120, 74);
      sunHalo.fillStyle(0xffffff, 0.45);
      sunHalo.fillCircle(980, 120, 38);
    }

    const cloudCount = this.settings.graphicsQuality === 'low' ? 6 : 12;
    for (let i = 0; i < cloudCount; i++) {
      const c = this.add
        .image(i * 380 + 120, 65 + (i % 4) * 52, 'cloud_fluffy')
        .setScale(0.75 + (i % 3) * 0.25)
        .setAlpha(this.level.world === 'caves' || this.level.world === 'volcanic' ? 0.22 : 0.88)
        .setScrollFactor(0.18, 0.08)
        .setDepth(1);
      this.clouds.push(c);
    }

    this.farMountains = this.add.graphics().setScrollFactor(0.28, 0.14).setDepth(2);
    this.farMountains.fillStyle(this.theme.mountainFar, 0.78);
    this.farMountains.beginPath();
    this.farMountains.moveTo(-200, 900);
    const farSpan = Math.ceil(this.level.worldWidth * 0.35) + 800;
    for (let x = -200; x <= farSpan; x += 260) {
      this.farMountains.lineTo(x + 130, 220 - ((x / 260) % 2) * 75);
      this.farMountains.lineTo(x + 260, 350);
    }
    this.farMountains.lineTo(farSpan, 900);
    this.farMountains.closePath();
    this.farMountains.fillPath();

    this.nearHills = this.add.graphics().setScrollFactor(0.45, 0.24).setDepth(3);
    this.nearHills.fillStyle(this.theme.hillColor, 0.82);
    const hillSpan = Math.ceil(this.level.worldWidth * 0.5) + 800;
    for (let x = 0; x <= hillSpan; x += 280) {
      this.nearHills.fillEllipse(x, 540 + (x % 560 === 0 ? 20 : -15), 340, 260);
    }
  }

  private buildWorldGeometry(): void {
    this.staticColliders = this.physics.add.staticGroup();
    this.oneWayColliders = this.physics.add.staticGroup();

    const soilKey = `soil_tile_${this.level.world}`;
    const capKey = `grass_cap_${this.level.world}`;
    const ledgeKey = `ledge_tile_${this.level.world}`;

    // Props planted strictly 3px into ground surface so zero floating gaps ever appear!
    for (const p of this.level.props) {
      const tex =
        p.kind === 'tree'
          ? 'prop_tree'
          : p.kind === 'flower'
          ? 'prop_flower'
          : p.kind === 'bush'
          ? 'prop_bush'
          : p.kind === 'crystal'
          ? 'prop_crystal'
          : p.kind === 'cactus'
          ? 'prop_cactus'
          : p.kind === 'torch'
          ? 'prop_torch'
          : 'prop_crystal';
      const spr = this.add.image(p.x, p.y + 3, tex).setOrigin(0.5, 1).setDepth(5);
      if (p.scale) spr.setScale(p.scale);
      if (p.kind === 'flower') {
        this.tweens.add({
          targets: spr,
          angle: { from: -6, to: 6 },
          duration: 1400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    }

    for (const plat of this.level.platforms) {
      if (plat.kind === 'bounce') {
        const spr = this.add
          .image(plat.x + plat.w / 2, plat.y + plat.h, 'spring_pad')
          .setOrigin(0.5, 1)
          .setDisplaySize(plat.w, plat.h + 4)
          .setDepth(8);
        this.bouncePads.push({
          rect: new Phaser.Geom.Rectangle(plat.x, plat.y - 6, plat.w, plat.h + 8),
          sprite: spr,
          cooldown: 0,
        });
        continue;
      }

      if (plat.kind === 'moving') {
        const ts = this.add
          .tileSprite(plat.x + plat.w / 2, plat.y + plat.h / 2, plat.w, plat.h, ledgeKey)
          .setDepth(8);
        this.physics.add.existing(ts, false);
        const body = ts.body as Phaser.Physics.Arcade.Body;
        body.setAllowGravity(false);
        body.setImmovable(true);
        body.setSize(plat.w, plat.h);
        this.movingPlatforms.push({
          def: plat,
          sprite: ts,
          body,
          originX: ts.x,
          originY: ts.y,
          phase: plat.movePhase ?? 0,
          prevX: ts.x,
          prevY: ts.y,
        });
        continue;
      }

      if (plat.kind === 'ground' || plat.kind === 'ice') {
        // Seamless soil body + single lush top grass cap strip!
        const soilTs = this.add
          .tileSprite(plat.x + plat.w / 2, plat.y + plat.h / 2, plat.w, plat.h, soilKey)
          .setDepth(6);
        const grassCap = this.add
          .tileSprite(plat.x + plat.w / 2, plat.y + 18, plat.w, 38, capKey)
          .setDepth(7);

        if (plat.kind === 'ice') {
          soilTs.setTint(0xe0f2fe);
          grassCap.setTint(0xe0f2fe);
          this.iceZones.push(new Phaser.Geom.Rectangle(plat.x, plat.y - 8, plat.w, 16));
        }

        this.physics.add.existing(soilTs, true);
        const body = soilTs.body as Phaser.Physics.Arcade.StaticBody;
        body.setSize(plat.w, plat.h);
        body.updateFromGameObject();
        this.staticColliders.add(soilTs);
        continue;
      }

      const key = plat.kind === 'brick' ? 'tile_brick' : ledgeKey;
      const ts = this.add
        .tileSprite(plat.x + plat.w / 2, plat.y + plat.h / 2, plat.w, plat.h, key)
        .setDepth(7);

      if (plat.accentColor) {
        ts.setTint(plat.accentColor);
      }

      this.physics.add.existing(ts, true);
      const body = ts.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(plat.w, plat.h);
      body.updateFromGameObject();

      if (plat.oneWay) {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneWayColliders.add(ts);
      } else {
        this.staticColliders.add(ts);
      }
    }

    // Green Pipes planted flush into bottomY + 3
    for (const pipe of this.level.pipes) {
      const pipeImg = this.add
        .image(pipe.x, pipe.bottomY + 3, 'pipe_body')
        .setOrigin(0.5, 1)
        .setDisplaySize(76, pipe.height)
        .setDepth(8);
      if (pipe.isLauncher) {
        pipeImg.setTint(0xbef264);
        this.launcherPipes.push({
          rect: new Phaser.Geom.Rectangle(pipe.x - 36, pipe.bottomY - pipe.height - 8, 72, 18),
          cooldown: 0,
        });
      }
      this.physics.add.existing(pipeImg, true);
      const pBody = pipeImg.body as Phaser.Physics.Arcade.StaticBody;
      pBody.setSize(70, pipe.height);
      pBody.updateFromGameObject();
      this.staticColliders.add(pipeImg);
    }

    for (const blk of this.level.blocks) {
      const img = this.physics.add.staticImage(blk.x, blk.y, 'block_mystery').setDepth(9);
      this.staticColliders.add(img);
      this.mysteryBlocks.push({
        id: blk.id,
        sprite: img,
        reward: blk.reward,
        amount: blk.amount,
        used: false,
      });
    }
  }

  private buildEntities(): void {
    for (const cp of this.level.checkpoints) {
      const spr = this.add.image(cp.x, cp.y + 3, 'flag_checkpoint').setOrigin(0.5, 1).setDepth(8);
      this.checkpoints.push({ x: cp.x, y: cp.y, sprite: spr, activated: false });
    }

    this.totalLevelCoins = 0;
    this.totalSecrets = 0;
    for (const c of this.level.coins) {
      const isSecret = Boolean(c.isSecret);
      if (isSecret) this.totalSecrets++;
      this.totalLevelCoins += c.value;

      const spr = this.physics.add
        .image(c.x, c.y, isSecret ? 'item_gem' : 'item_coin')
        .setDepth(10);
      const body = spr.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(false);
      this.coins.push({
        sprite: spr,
        value: c.value,
        isSecret,
        baseY: c.y,
        phase: c.x * 0.02,
        collected: false,
      });
    }

    // Hazards planted cleanly flush into the ground surface!
    for (const h of this.level.hazards) {
      if (h.kind === 'spinning_blade') {
        const spr = this.add.image(h.x, h.y - 16, 'hazard_blade').setDepth(10);
        this.tweens.add({
          targets: spr,
          angle: 360,
          duration: 900,
          repeat: -1,
        });
        this.hazards.push({
          kind: h.kind,
          rect: new Phaser.Geom.Rectangle(h.x - 19, h.y - 34, 38, 34),
          sprite: spr,
        });
      } else if (h.kind === 'lava_pool') {
        const w = h.w ?? 72;
        const spr = this.add
          .image(h.x, h.y + 3, 'hazard_spikes')
          .setOrigin(0.5, 1)
          .setDisplaySize(w, 22)
          .setTint(0xff4500)
          .setDepth(10);
        this.hazards.push({
          kind: h.kind,
          rect: new Phaser.Geom.Rectangle(h.x - w / 2 + 6, h.y - 16, w - 12, 18),
          sprite: spr,
        });
      } else {
        const w = h.w ?? 72;
        const spr = this.add
          .image(h.x, h.y + 3, 'hazard_spikes')
          .setOrigin(0.5, 1)
          .setDisplaySize(w, 25)
          .setDepth(9);
        this.hazards.push({
          kind: h.kind,
          rect: new Phaser.Geom.Rectangle(h.x - w / 2 + 6, h.y - 20, w - 12, 20),
          sprite: spr,
        });
      }
    }

    // Biome-specific Monsters & Bosses planted flush onto ground
    for (const e of this.level.enemies) {
      const tex = getBiomeEnemyTexture(this.level.world, e.kind, e.isBoss);
      const spr = this.physics.add.sprite(e.x, e.y + 3, tex).setOrigin(0.5, 1).setDepth(12);
      const body = spr.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(false);
      body.setImmovable(true);
      const bw = spr.width * 0.78;
      const bh = spr.height * 0.82;
      body.setSize(bw, bh);
      body.setOffset((spr.width - bw) / 2, spr.height - bh);

      let hpBar: Phaser.GameObjects.Graphics | undefined;
      if (e.isBoss) {
        hpBar = this.add.graphics().setDepth(20);
      }

      this.enemies.push({
        def: e,
        sprite: spr,
        hp: e.isBoss ? 5 : 1,
        maxHp: e.isBoss ? 5 : 1,
        dir: 1,
        baseY: e.y + 3,
        alive: true,
        roared: false,
        bobPhase: e.x * 0.03,
        hpBar,
      });
    }

    this.goalSprite = this.add
      .image(this.level.goal.x, this.level.goal.y + 3, 'goal_shrine')
      .setOrigin(0.5, 1)
      .setDepth(9);
    this.tweens.add({
      targets: this.goalSprite,
      scaleY: 1.04,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private buildPlayer(): void {
    this.playerContainer = this.add.container(this.level.spawn.x, this.level.spawn.y).setDepth(15);
    this.playerRig = new CharacterRig2D(this, 0, 0, this.charDef);
    this.playerContainer.add(this.playerRig);

    this.physics.add.existing(this.playerContainer);
    this.playerBody = this.playerContainer.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setSize(38, 66);
    this.playerBody.setOffset(-19, -32);
    this.playerBody.setMaxVelocity(700, 1080);

    this.physics.add.collider(
      this.playerContainer,
      this.staticColliders,
      this.handlePlayerHitStatic as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this
    );
    this.physics.add.collider(this.playerContainer, this.oneWayColliders);

    for (const mp of this.movingPlatforms) {
      this.physics.add.collider(this.playerContainer, mp.sprite);
    }
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, -240, this.level.worldWidth, this.level.worldHeight + 240);
    cam.startFollow(this.playerContainer, true, 0.14, 0.14);
    cam.setFollowOffset(-40, 20);
  }

  private setupKeyboard(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.cursors = kb.createCursorKeys();
    this.keyA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyC = kb.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.keySpace = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyShift = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.keyF = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F);
  }

  private handleResize(): void {
    const w = this.scale.width || 960;
    const h = this.scale.height || 640;
    const isPortrait = w < h;
    const zoom = isPortrait
      ? Phaser.Math.Clamp(w / 560, 0.56, 1.02)
      : Phaser.Math.Clamp(h / 650, 0.78, 1.32);
    this.cameras.main.setZoom(zoom);
    this.cameras.main.setFollowOffset(isPortrait ? 0 : -40, isPortrait ? 30 : 20);
    if (this.skyBg) {
      this.skyBg.setDisplaySize(Math.ceil(w / zoom) + 120, Math.ceil(h / zoom) + 120);
    }
  }

  private handlePlayerHitStatic(
    _playerObj: Phaser.Types.Physics.Arcade.GameObjectWithBody,
    otherObj: Phaser.Types.Physics.Arcade.GameObjectWithBody
  ): void {
    if (this.finished || this.dead) return;
    if (this.playerBody.blocked.up || this.playerBody.velocity.y <= 0) {
      const blk = this.mysteryBlocks.find((b) => b.sprite === otherObj && !b.used);
      if (blk && this.playerContainer.y > blk.sprite.y + 18) {
        this.triggerMysteryBlock(blk);
      }
    }
  }

  private triggerMysteryBlock(blk: MysteryBlockRuntime): void {
    if (blk.used) return;
    blk.used = true;
    blk.sprite.setTexture('block_used');
    soundEngine.playBlockBump();

    this.tweens.add({
      targets: blk.sprite,
      y: blk.sprite.y - 12,
      duration: 95,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    this.spawnBurst(blk.sprite.x, blk.sprite.y - 24, 0xfacc15, 10);

    if (blk.reward === 'heart') {
      this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      this.spawnFloatingText(blk.sprite.x, blk.sprite.y - 36, '+1 ❤', '#fb7185');
      soundEngine.playPurchase();
    } else if (blk.reward === 'secret_gem') {
      this.coinsCollected += blk.amount;
      this.secretsFound++;
      this.spawnFloatingText(blk.sprite.x, blk.sprite.y - 36, `+${blk.amount} جوهرة!`, '#34d399');
      soundEngine.playCoin(true);
    } else {
      this.coinsCollected += blk.amount;
      this.spawnFloatingText(blk.sprite.x, blk.sprite.y - 36, `+${blk.amount}`, '#fde047');
      soundEngine.playCoin(false);
    }
    this.pushHudSnapshot(true);
  }

  public setTouchHorizontal(dir: number): void {
    this.touchMoveDir = Phaser.Math.Clamp(dir, -1, 1);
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

  public setSelectedCharacter(characterId: string, forceRebuild = false): void {
    this.charDef = getCharacterById(characterId);
    if (forceRebuild) {
      import('./artTextures').then(({ refreshCharacterHeadTexture }) => {
        if (!this.sys || !this.sys.isActive()) return;
        refreshCharacterHeadTexture(this, this.charDef, () => {
          this.playerRig?.setCharacter(getCharacterById(characterId), true);
        });
      });
    }
    if (this.playerRig) {
      this.playerRig.setCharacter(this.charDef, forceRebuild);
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.physics.pause();
    } else {
      this.physics.resume();
    }
  }

  public update(_time: number, deltaMs: number): void {
    const pad = gamepadManager.poll();
    if (pad.pauseJustPressed && this.callbacks.onPauseToggle) {
      this.callbacks.onPauseToggle();
    }

    if (this.isPaused || this.finished) return;
    const dt = Math.min(0.04, deltaMs / 1000);
    if (!this.dead) {
      this.elapsedSec += dt;
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].x += (10 + (i % 3) * 6) * dt;
    }

    for (const mp of this.movingPlatforms) {
      mp.prevX = mp.sprite.x;
      mp.prevY = mp.sprite.y;
      mp.phase += dt * (mp.def.moveSpeed ?? 1.5);
      const offset = Math.sin(mp.phase) * (mp.def.moveRange ?? 100);
      if (mp.def.moveAxis === 'y') {
        mp.sprite.y = mp.originY + offset;
      } else {
        mp.sprite.x = mp.originX + offset;
      }
      mp.body.updateFromGameObject();

      const dx = mp.sprite.x - mp.prevX;
      const dy = mp.sprite.y - mp.prevY;
      if (
        !this.dead &&
        this.playerBody.blocked.down &&
        Math.abs(this.playerContainer.x - mp.sprite.x) <= mp.def.w * 0.54 &&
        Math.abs(this.playerBody.bottom - mp.body.top) <= 14
      ) {
        this.playerContainer.x += dx;
        this.playerContainer.y += dy;
      }
    }

    const pRect = this.isSliding
      ? new Phaser.Geom.Rectangle(this.playerContainer.x - 20, this.playerContainer.y, 40, 34)
      : new Phaser.Geom.Rectangle(this.playerContainer.x - 22, this.playerContainer.y - 34, 44, 68);

    // Coin collection (with magnet pull radius when whirl/guitar/granny abilities are active!)
    const magnetPull =
      (this.charDef.ability === 'chaotic_hair_whirl' ||
        this.charDef.ability === 'rock_guitar_shockwave' ||
        this.charDef.ability === 'granny_turbo_slipper') &&
      this.abilityActiveTimer > 0;
    for (const c of this.coins) {
      if (c.collected) continue;
      c.phase += dt * 3.4;
      if (magnetPull && Phaser.Math.Distance.Between(this.playerContainer.x, this.playerContainer.y, c.sprite.x, c.sprite.y) < 260) {
        c.sprite.x = Phaser.Math.Linear(c.sprite.x, this.playerContainer.x, dt * 8);
        c.baseY = Phaser.Math.Linear(c.baseY, this.playerContainer.y, dt * 8);
      }
      c.sprite.y = c.baseY + Math.sin(c.phase) * 6;
      if (!this.dead && Phaser.Geom.Intersects.RectangleToRectangle(pRect, c.sprite.getBounds())) {
        c.collected = true;
        c.sprite.destroy();
        this.coinsCollected += c.value;
        if (c.isSecret) this.secretsFound++;
        soundEngine.playCoin(c.isSecret);
        this.spawnBurst(c.sprite.x, c.sprite.y, c.isSecret ? 0x34d399 : 0xfacc15, 9);
        this.spawnFloatingText(
          c.sprite.x,
          c.sprite.y - 14,
          c.isSecret ? `+${c.value} سر!` : `+${c.value}`,
          c.isSecret ? '#34d399' : '#fde047'
        );
      }
    }

    if (this.dead) {
      this.playerRig.updateAnimation(dt, 'death', 0, false, false);
      return;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.playerContainer.setAlpha(Math.floor(this.invulnTimer * 16) % 2 === 0 ? 0.45 : 1);
    } else {
      this.playerContainer.setAlpha(1);
    }
    if (this.abilityCooldownTimer > 0) {
      this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - dt);
    }
    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
    }

    const grounded = this.playerBody.blocked.down;
    if (grounded) {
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
    this.wasGrounded = grounded;
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);

    // Unified Keyboard + Touch + PlayStation DualSense Input
    const kbMove =
      (this.cursors?.right.isDown || this.keyD?.isDown ? 1 : 0) -
      (this.cursors?.left.isDown || this.keyA?.isDown ? 1 : 0);
    const rawMove = Math.abs(pad.moveX) > 0.1 ? pad.moveX : Math.abs(this.touchMoveDir) > 0.1 ? this.touchMoveDir : kbMove;
    const moveAxis = Phaser.Math.Clamp(rawMove, -1, 1);

    const slideHeld =
      Boolean(this.cursors?.down.isDown || this.keyS?.isDown || this.keyC?.isDown) ||
      this.touchSlideDown ||
      pad.slideDown;

    if (this.slideBurstTimer > 0) this.slideBurstTimer = Math.max(0, this.slideBurstTimer - dt);
    if (this.slideCooldownTimer > 0) this.slideCooldownTimer = Math.max(0, this.slideCooldownTimer - dt);

    if (slideHeld && grounded && !this.isSliding) {
      this.isSliding = true;
      this.slideBurstTimer = 0.34;
      this.playerBody.setSize(40, 34);
      this.playerBody.setOffset(-20, 0);
      soundEngine.playSlide();
      this.spawnBurst(this.playerContainer.x - this.facing * 14, this.playerContainer.y + 28, 0xffffff, 6);
    } else if (this.isSliding && (!slideHeld || !grounded)) {
      if (!this.hasOverheadCeiling()) {
        this.isSliding = false;
        this.slideBurstTimer = 0;
        this.playerBody.setSize(38, 66);
        this.playerBody.setOffset(-19, -32);
      }
    }

    const jumpJustPressed =
      Phaser.Input.Keyboard.JustDown(this.keySpace) ||
      Phaser.Input.Keyboard.JustDown(this.keyW) ||
      (this.cursors && Phaser.Input.Keyboard.JustDown(this.cursors.up)) ||
      this.touchJumpQueued ||
      pad.jumpJustPressed;
    this.touchJumpQueued = false;

    const abilityPressed =
      Phaser.Input.Keyboard.JustDown(this.keyShift) ||
      Phaser.Input.Keyboard.JustDown(this.keyF) ||
      this.touchAbilityQueued ||
      pad.abilityJustPressed;
    this.touchAbilityQueued = false;

    if (jumpJustPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (abilityPressed) {
      this.tryActivateAbility(grounded);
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
      this.playerBody.setAllowGravity(false);
      this.playerBody.setVelocity(this.facing * 790, 0);
      this.dashAfterimageTimer -= dt;
      if (this.dashAfterimageTimer <= 0) {
        this.dashAfterimageTimer = 0.055;
        this.spawnDashAfterimage();
      }
    } else {
      this.playerBody.setAllowGravity(true);
      const speedAbilityBoost =
        (this.charDef.ability === 'chili_crunch_nova' ||
          this.charDef.ability === 'dazzling_smile_flash' ||
          this.charDef.ability === 'granny_turbo_slipper' ||
          this.charDef.ability === 'orbital_thunder_strike') &&
        this.abilityActiveTimer > 0
          ? 1.24
          : 1;
      const baseSpeed =
        305 * this.charDef.speedMultiplier * (isGliding ? 1.18 : 1) * speedAbilityBoost;
      const onIce = grounded && this.iceZones.some((z) => Phaser.Geom.Rectangle.Overlaps(pRect, z));
      const accelFactor = onIce ? 3.8 : grounded ? 20 : 12.5;
      const targetVx = this.isSliding
        ? this.slideBurstTimer > 0
          ? this.facing * 440 * this.charDef.speedMultiplier
          : moveAxis * baseSpeed * 0.65
        : moveAxis * baseSpeed;
      const nextVx = Phaser.Math.Linear(this.playerBody.velocity.x, targetVx, Math.min(1, dt * accelFactor));
      this.playerBody.setVelocityX(nextVx);
      if (!this.isSliding && Math.abs(moveAxis) > 0.1) {
        this.facing = moveAxis > 0 ? 1 : -1;
      }
    }

    const jumpPower = -625 * this.charDef.jumpMultiplier * (isBouncyBubble ? 1.2 : 1);
    if (isBouncyBubble && grounded) {
      this.playerBody.setVelocityY(jumpPower * 0.92);
      soundEngine.playBounce();
    } else if (this.jumpBufferTimer > 0 && !(this.isSliding && this.hasOverheadCeiling())) {
      if (this.isSliding) {
        this.isSliding = false;
        this.slideBurstTimer = 0;
        this.playerBody.setSize(38, 66);
        this.playerBody.setOffset(-19, -32);
      }
      if (this.coyoteTimer > 0) {
        this.playerBody.setVelocityY(jumpPower);
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        soundEngine.playJump(this.charDef.voiceProfile);
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y + 30, 0xffffff, 5);
      } else if (
        !this.airJumpUsed &&
        (this.charDef.ability === 'royal_crown_nova' ||
          this.charDef.ability === 'royal_frog_barrage' ||
          this.charDef.ability === 'disco_spotlight_stun')
      ) {
        this.airJumpUsed = true;
        this.jumpBufferTimer = 0;
        this.playerBody.setVelocityY(jumpPower * 0.95);
        soundEngine.playDoubleJump(this.charDef.voiceProfile);
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y + 30, this.charDef.accentColor, 10);
      }
    }

    if (isGliding && this.playerBody.velocity.y > 85) {
      this.playerBody.setVelocityY(85);
    }

    // Bounce Pads & Launcher Pipes
    for (const padObj of this.bouncePads) {
      if (padObj.cooldown > 0) padObj.cooldown -= dt;
      if (padObj.cooldown <= 0 && Phaser.Geom.Intersects.RectangleToRectangle(pRect, padObj.rect)) {
        padObj.cooldown = 0.25;
        this.playerBody.setVelocityY(-800);
        soundEngine.playBounce();
        this.tweens.add({ targets: padObj.sprite, scaleY: 0.55, duration: 90, yoyo: true });
      }
    }
    for (const lp of this.launcherPipes) {
      if (lp.cooldown > 0) lp.cooldown -= dt;
      if (
        lp.cooldown <= 0 &&
        this.playerBody.velocity.y >= 0 &&
        Phaser.Geom.Intersects.RectangleToRectangle(pRect, lp.rect)
      ) {
        lp.cooldown = 0.45;
        this.playerBody.setVelocityY(-760);
        soundEngine.playBounce();
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y + 24, 0x4ade80, 12);
      }
    }

    // Checkpoints
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      if (!cp.activated && Math.abs(this.playerContainer.x - cp.x) < 48 && Math.abs(this.playerContainer.y - cp.y) < 100) {
        cp.activated = true;
        cp.sprite.setTint(0x4ade80);
        this.respawnPoint = { x: cp.x, y: cp.y - 60 };
        this.checkpointIndex = Math.max(this.checkpointIndex, i + 1);
        soundEngine.playCheckpoint();
        this.spawnBurst(cp.x, cp.y - 75, 0x4ade80, 14);
        this.spawnFloatingText(cp.x, cp.y - 115, 'نقطة حفظ!', '#4ade80');
      }
    }

    // Update Hero Projectiles (Hadou fireball, Boomerang, Stars, Aqua orbs, Cry beam, Crescent blades)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.gravity) pr.vy += pr.gravity * dt;
      if (pr.boomerang && pr.life < 0.42) {
        const dx = this.playerContainer.x - pr.x;
        const dy = this.playerContainer.y - pr.y;
        pr.vx = Phaser.Math.Linear(pr.vx, dx * 3.5, dt * 8);
        pr.vy = Phaser.Math.Linear(pr.vy, dy * 3.5, dt * 8);
        pr.sprite.rotation += dt * 18;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.sprite.setPosition(pr.x, pr.y);

      const sRect = new Phaser.Geom.Rectangle(pr.x - 24, pr.y - 24, 48, 48);
      for (const en of this.enemies) {
        if (en.alive && !pr.hitEnemyIds.has(en.def.id) && Phaser.Geom.Intersects.RectangleToRectangle(sRect, en.sprite.getBounds())) {
          pr.hitEnemyIds.add(en.def.id);
          this.damageEnemy(en, pr.damage);
        }
      }
      if (pr.life <= 0) {
        pr.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }

    this.updateEnemies(dt, pRect, isDashing || isShielded);

    if (!isShielded) {
      for (const hz of this.hazards) {
        if (Phaser.Geom.Intersects.RectangleToRectangle(pRect, hz.rect)) {
          this.hurtPlayer();
          break;
        }
      }
    }

    if (this.playerContainer.y > this.level.fallLimitY) {
      this.hurtPlayer(true);
    }

    if (
      Math.abs(this.playerContainer.x - this.level.goal.x) < 58 &&
      Math.abs(this.playerContainer.y - (this.level.goal.y - 60)) < 95
    ) {
      this.completeStage();
      return;
    }

    if (grounded && Math.abs(this.playerBody.velocity.x) > 45) {
      soundEngine.playFootstep();
      this.stepParticleTimer -= dt;
      if (this.stepParticleTimer <= 0) {
        this.stepParticleTimer = 0.16;
        this.burstEmitter.setParticleTint(0xffffff);
        this.burstEmitter.emitParticleAt(this.playerContainer.x, this.playerContainer.y + 30, 1);
      }
    }

    let animState: CharacterAnimState = 'idle';
    if (this.abilityActiveTimer > 0) {
      animState = 'ability';
    } else if (this.isSliding) {
      animState = 'slide';
    } else if (!grounded) {
      animState = this.playerBody.velocity.y < 0 ? 'jump' : 'fall';
    } else if (this.landTimer > 0) {
      animState = 'land';
    } else if (Math.abs(this.playerBody.velocity.x) > 190) {
      animState = 'run';
    } else if (Math.abs(this.playerBody.velocity.x) > 20) {
      animState = 'walk';
    }

    this.playerRig.setFacing(this.facing);
    this.playerRig.updateAnimation(
      dt,
      animState,
      Math.min(1.5, Math.abs(this.playerBody.velocity.x) / 260),
      grounded,
      this.abilityActiveTimer > 0
    );

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.066) {
      this.hudSyncTimer = 0;
      this.pushHudSnapshot(false, animState);
    }
  }

  private spawnProjectile(
    color: number,
    radius: number,
    vx: number,
    vy: number,
    life: number,
    damage = 2,
    opts?: { boomerang?: boolean; gravity?: number; shape?: 'orb' | 'crescent' | 'star' }
  ): void {
    const g = this.add.graphics().setDepth(22);
    if (opts?.shape === 'crescent') {
      g.lineStyle(5, color, 1);
      g.beginPath();
      g.arc(0, 0, radius, -Math.PI * 0.45, Math.PI * 0.45);
      g.strokePath();
      g.setScale(this.facing, 1);
    } else if (opts?.shape === 'star') {
      g.fillStyle(color, 1);
      g.lineStyle(2, 0xffffff, 1);
      g.fillCircle(0, 0, radius);
      g.strokeCircle(0, 0, radius);
    } else {
      g.fillStyle(color, 0.9);
      g.fillCircle(0, 0, radius);
      g.fillStyle(0xffffff, 0.75);
      g.fillCircle(0, 0, radius * 0.48);
    }
    g.setPosition(this.playerContainer.x + this.facing * 24, this.playerContainer.y - 6);
    this.projectiles.push({
      sprite: g,
      x: g.x,
      y: g.y,
      vx,
      vy,
      life,
      damage,
      boomerang: opts?.boomerang,
      gravity: opts?.gravity,
      hitEnemyIds: new Set(),
    });
  }

  private tryActivateAbility(grounded: boolean): void {
    const ab = this.charDef.ability;

    // Ground slam midair trigger for Crown, Elder Clap, Shoryu, and Creeper TNT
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
      this.playerBody.setVelocity(0, 990);
      soundEngine.playAbility(this.charDef.voiceProfile);
      this.spawnBurst(this.playerContainer.x, this.playerContainer.y, this.charDef.accentColor, 14);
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
        this.playerBody.setVelocityY(-690);
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 185);
        for (const vy of [-160, -50, 60, 170]) {
          this.spawnProjectile(0xfacc15, 14, this.facing * 520, vy, 0.72, 2, { shape: 'star' });
        }
        break;
      }
      case 'chaotic_hair_whirl': {
        this.playerBody.setVelocity(this.facing * 420, -240);
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 200);
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y, 0xe2e8f0, 18);
        break;
      }
      case 'orbital_thunder_strike': {
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 190);
        [-90, 0, 90].forEach((dy) => {
          this.spawnProjectile(0x38bdf8, 17, this.facing * 640, dy, 0.65, 3);
        });
        break;
      }
      case 'crimson_jet_overdrive': {
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y, 0xef4444, 18);
        this.spawnProjectile(0xfbbf24, 18, this.facing * 680, -25, 0.75, 3);
        this.spawnProjectile(0xef4444, 18, this.facing * 680, 25, 0.75, 3);
        break;
      }
      case 'phantom_katana_slash': {
        this.playerContainer.x = Phaser.Math.Clamp(
          this.playerContainer.x + this.facing * 84,
          30,
          this.level.worldWidth - 30
        );
        this.spawnProjectile(0xfacc15, 22, this.facing * 620, -40, 0.72, 3, { shape: 'crescent' });
        this.spawnProjectile(0x818cf8, 20, this.facing * 590, 0, 0.72, 2, { shape: 'crescent' });
        this.spawnProjectile(0xfacc15, 18, this.facing * 560, 40, 0.72, 2, { shape: 'crescent' });
        break;
      }
      case 'jacko_sniper_volley': {
        this.spawnProjectile(0xf97316, 20, this.facing * 760, 0, 0.9, 4);
        this.spawnProjectile(0xfde047, 13, this.facing * 620, -70, 0.85, 2);
        break;
      }
      case 'cryo_tsunami_burst': {
        this.spawnProjectile(0x22d3ee, 24, this.facing * 640, 0, 0.7, 3);
        this.spawnProjectile(0x67e8f9, 17, this.facing * 540, -55, 0.7, 2);
        this.spawnProjectile(0x67e8f9, 17, this.facing * 540, 55, 0.7, 2);
        break;
      }
      case 'tpose_levitation_spin': {
        this.playerBody.setVelocityY(Math.min(this.playerBody.velocity.y, -310));
        this.spawnProjectile(0x34d399, 16, this.facing * 500, 0, 0.6, 2, { shape: 'crescent' });
        this.spawnProjectile(0x34d399, 14, this.facing * 320, 260, 0.55, 2);
        break;
      }
      case 'bubble_tidal_cannon': {
        this.playerBody.setVelocityY(-710);
        [-150, -75, 0, 75, 150].forEach((vx) => {
          this.spawnProjectile(0x38bdf8, 12, this.facing * 280 + vx, -340, 0.9, 2, { gravity: 840 });
        });
        break;
      }
      case 'creeper_tnt_detonation': {
        this.cameras.main.shake(170, 0.01);
        const blast = this.add
          .circle(this.playerContainer.x, this.playerContainer.y, 26, 0x4ade80, 0.25)
          .setStrokeStyle(4, 0x22c55e)
          .setDepth(20);
        this.tweens.add({
          targets: blast,
          scale: 5.8,
          alpha: 0,
          duration: 380,
          onComplete: () => blast.destroy(),
        });
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 240);
        break;
      }
      case 'hellfire_ember_eruption': {
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 190);
        for (const angleDeg of [-40, -20, 0, 20, 40]) {
          const rad = (angleDeg * Math.PI) / 180;
          this.spawnProjectile(
            0xef4444,
            15,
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
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y, this.charDef.accentColor, 18);
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 160);
        break;
      }
      case 'pou_elastic_smash':
      case 'chubby_gravity_bounce': {
        this.playerBody.setVelocityY(-700);
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y, this.charDef.accentColor, 16);
        break;
      }
      case 'chili_crunch_nova': {
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 180);
        for (const vy of [-130, 0, 130]) {
          this.spawnProjectile(0xfacc15, 14, this.facing * 560, vy, 0.72, 2, { shape: 'star' });
        }
        break;
      }
      case 'crispy_salad_heal':
      case 'dazzling_smile_flash': {
        if (this.hearts < this.maxHearts) {
          this.hearts = Math.min(this.maxHearts, this.hearts + 1);
          this.spawnFloatingText(this.playerContainer.x, this.playerContainer.y - 46, '+1 قلب!', '#4ade80');
        }
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 185);
        this.spawnProjectile(this.charDef.accentColor, 16, this.facing * 520, 0, 0.65, 2, { shape: 'star' });
        break;
      }
      case 'cursed_bandage_snare': {
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 175);
        this.spawnProjectile(0xfacc15, 18, this.facing * 580, 0, 0.8, 3, { shape: 'crescent' });
        this.spawnProjectile(0x71717a, 15, this.facing * 490, -40, 0.8, 2);
        break;
      }
      case 'dragon_shoryu_burst': {
        this.playerBody.setVelocity(this.facing * 350, -720);
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y - 25, 175);
        this.spawnProjectile(0xef4444, 22, this.facing * 630, 0, 0.85, 4);
        break;
      }
      case 'royal_frog_barrage': {
        this.playerBody.setVelocityY(-800);
        for (const offset of [-110, 0, 110]) {
          this.spawnProjectile(0xfbbf24, 15, this.facing * 420 + offset, -280, 0.9, 2, {
            gravity: 660,
            shape: 'star',
          });
        }
        break;
      }
      case 'giggle_sonic_ring':
      case 'rock_guitar_shockwave': {
        [0, 110, 220].forEach((delay, idx) => {
          this.time.delayedCall(delay, () => {
            if (this.dead || this.finished) return;
            const ring = this.add
              .circle(this.playerContainer.x, this.playerContainer.y, 24, this.charDef.accentColor, 0.18)
              .setStrokeStyle(4, idx % 2 === 0 ? this.charDef.accentColor : 0xfacc15)
              .setDepth(20);
            this.tweens.add({
              targets: ring,
              scale: 5.5,
              alpha: 0,
              duration: 400,
              onComplete: () => ring.destroy(),
            });
            this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 215);
          });
        });
        break;
      }
      case 'elder_earthquake_clap': {
        this.cameras.main.shake(150, 0.008);
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 235);
        this.spawnBurst(this.playerContainer.x, this.playerContainer.y + 20, 0xfbbf24, 20);
        break;
      }
      case 'granny_turbo_slipper': {
        this.spawnProjectile(0xfacc15, 18, this.facing * 560, -35, 0.95, 3, {
          boomerang: true,
          shape: 'star',
        });
        break;
      }
      case 'skull_sonic_roar': {
        this.playerBody.setVelocity(-this.facing * 160, -320);
        this.spawnProjectile(0xe2e8f0, 24, this.facing * 660, 0, 0.6, 3);
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 165);
        break;
      }
      case 'disco_spotlight_stun': {
        this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 200);
        for (const offset of [-90, 0, 90]) {
          this.spawnProjectile(0xf472b6, 15, this.facing * 480 + offset, -200, 0.85, 2, {
            gravity: 540,
            shape: 'star',
          });
        }
        break;
      }
    }
  }

  private executeMeteorShockwave(): void {
    this.meteorSlamDiving = false;
    this.cameras.main.shake(150, 0.008);
    const wave = this.add
      .circle(this.playerContainer.x, this.playerContainer.y + 24, 24, this.charDef.accentColor, 0.25)
      .setStrokeStyle(4, 0xfde047)
      .setDepth(21);
    this.tweens.add({
      targets: wave,
      scale: 4.8,
      alpha: 0,
      duration: 360,
      onComplete: () => wave.destroy(),
    });
    this.spawnBurst(this.playerContainer.x, this.playerContainer.y + 26, this.charDef.accentColor, 18);
    this.areaShockwaveDamage(this.playerContainer.x, this.playerContainer.y, 195);
  }

  private areaShockwaveDamage(cx: number, cy: number, radius: number): void {
    for (const en of this.enemies) {
      if (!en.alive) continue;
      if (Phaser.Math.Distance.Between(cx, cy, en.sprite.x, en.sprite.y - 24) <= radius) {
        this.damageEnemy(en, 2);
      }
    }
    for (const blk of this.mysteryBlocks) {
      if (!blk.used && Phaser.Math.Distance.Between(cx, cy, blk.sprite.x, blk.sprite.y) <= radius) {
        this.triggerMysteryBlock(blk);
      }
    }
  }

  private spawnDashAfterimage(): void {
    const ghost = this.add
      .circle(this.playerContainer.x, this.playerContainer.y, 22, this.charDef.accentColor, 0.55)
      .setDepth(13);
    this.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.4,
      duration: 240,
      onComplete: () => ghost.destroy(),
    });
  }

  private updateEnemies(dt: number, pRect: Phaser.Geom.Rectangle, hasContactPower: boolean): void {
    for (const en of this.enemies) {
      if (!en.alive) continue;

      en.bobPhase += dt * 4.2;
      const distToPlayer = Math.abs(en.sprite.x - this.playerContainer.x);

      if ((en.def.kind === 'shadow_chaser' || en.def.isBoss) && distToPlayer < 320) {
        if (!en.roared) {
          en.roared = true;
          soundEngine.playBossRoar();
        }
        en.dir = this.playerContainer.x > en.sprite.x ? 1 : -1;
      }

      en.sprite.x += en.dir * en.def.speed * dt;
      if (en.sprite.x >= en.def.maxX) {
        en.sprite.x = en.def.maxX;
        en.dir = -1;
      } else if (en.sprite.x <= en.def.minX) {
        en.sprite.x = en.def.minX;
        en.dir = 1;
      }

      if (en.def.kind === 'sky_pepper') {
        en.sprite.y = en.baseY + Math.sin(en.bobPhase) * 24;
      } else {
        // Subtle animated bounce walk so ground monsters look alive!
        en.sprite.y = en.baseY - Math.abs(Math.sin(en.bobPhase * 1.4)) * 4;
      }
      en.sprite.setFlipX(en.dir < 0);

      if (en.hpBar) {
        en.hpBar.clear();
        const bx = en.sprite.x - 36;
        const by = en.sprite.y - 158;
        en.hpBar.fillStyle(0x0f172a, 0.88);
        en.hpBar.fillRoundedRect(bx, by, 72, 10, 4);
        en.hpBar.fillStyle(0xf43f5e, 1);
        en.hpBar.fillRoundedRect(bx + 1, by + 1, 70 * (en.hp / en.maxHp), 8, 3);
      }

      const eRect = en.sprite.getBounds();
      if (Phaser.Geom.Intersects.RectangleToRectangle(pRect, eRect)) {
        const isStomp =
          this.playerBody.velocity.y > 40 && this.playerContainer.y < en.sprite.y - 24;

        if (hasContactPower) {
          this.damageEnemy(en, 3);
        } else if (isStomp) {
          this.playerBody.setVelocityY(-510);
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
    this.spawnBurst(en.sprite.x, en.sprite.y - 28, 0xfb7185, 12);
    if (en.hp <= 0) {
      en.alive = false;
      en.hpBar?.destroy();
      this.callbacks.onEnemyDefeated();
      if (en.def.isBoss) {
        this.callbacks.onBossDefeated?.();
      }
      this.coinsCollected += en.def.isBoss ? 50 : 8;
      this.spawnFloatingText(
        en.sprite.x,
        en.sprite.y - 44,
        en.def.isBoss ? '+50 زعيم!' : '+8',
        '#fb923c'
      );
      this.tweens.add({
        targets: en.sprite,
        scaleY: 0.15,
        alpha: 0,
        duration: 200,
        onComplete: () => en.sprite.destroy(),
      });
    } else {
      en.sprite.setTint(0xfca5a5);
      this.time.delayedCall(140, () => en.sprite?.clearTint());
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
      this.playerBody.setVelocity(0, -420);
      this.playerBody.checkCollision.none = true;
      this.time.delayedCall(850, () => {
        if (!this.finished) {
          this.callbacks.onGameOver();
        }
      });
      return;
    }

    soundEngine.playHurt(this.charDef.voiceProfile);
    if (this.settings.vibrationEnabled) gamepadManager.rumble(0.55, 0.65, 140);
    this.invulnTimer = 1.45;
    this.cameras.main.shake(120, 0.006);
    if (fromPit) {
      this.playerContainer.setPosition(this.respawnPoint.x, this.respawnPoint.y);
      this.playerBody.setVelocity(0, 0);
    } else {
      this.playerBody.setVelocity(-this.facing * 240, -340);
    }
  }

  private hasOverheadCeiling(): boolean {
    const headRect = new Phaser.Geom.Rectangle(
      this.playerContainer.x - 16,
      this.playerContainer.y - 32,
      32,
      30
    );
    const children = this.staticColliders.getChildren() as Phaser.GameObjects.GameObject[];
    for (const obj of children) {
      const b = (obj as unknown as { body?: Phaser.Physics.Arcade.StaticBody }).body;
      if (!b) continue;
      const rect = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
      if (Phaser.Geom.Intersects.RectangleToRectangle(headRect, rect)) {
        return true;
      }
    }
    return false;
  }

  private completeStage(): void {
    if (this.finished || this.dead) return;
    this.finished = true;
    this.playerBody.setVelocity(0, 0);
    this.playerBody.setAllowGravity(false);
    soundEngine.playVictory();
    this.spawnBurst(this.goalSprite.x, this.goalSprite.y - 70, 0xfacc15, 28);

    const coinRatio = this.totalLevelCoins > 0 ? this.coinsCollected / this.totalLevelCoins : 1;
    const stars =
      this.hearts >= 3 && coinRatio >= 0.75 ? 3 : coinRatio >= 0.45 || this.hearts >= 2 ? 2 : 1;

    this.time.addEvent({
      delay: 16,
      repeat: 52,
      callback: () => {
        this.playerRig.updateAnimation(0.016, 'victory', 0, true, false);
      },
    });

    this.time.delayedCall(920, () => {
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

  private spawnBurst(x: number, y: number, tint: number, count: number): void {
    if (!this.burstEmitter) return;
    this.burstEmitter.setParticleTint(tint);
    this.burstEmitter.explode(count, x, y);
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const txt = this.add
      .text(x, y, text, {
        fontFamily: 'Cairo, Fredoka, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(36);
    this.tweens.add({
      targets: txt,
      y: y - 42,
      alpha: 0,
      duration: 750,
      ease: 'Quad.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private pushHudSnapshot(force: boolean, animState: CharacterAnimState = 'idle'): void {
    if (!force && this.finished) return;
    const progress = Phaser.Math.Clamp(
      (this.playerContainer.x - this.level.spawn.x) /
        Math.max(1, this.level.goal.x - this.level.spawn.x),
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
          ? Phaser.Math.Clamp(this.abilityCooldownTimer / this.charDef.cooldownSec, 0, 1)
          : 0,
      abilityActive: this.abilityActiveTimer > 0,
      checkpointIndex: this.checkpointIndex,
      totalCheckpoints: this.checkpoints.length,
      distanceProgress: progress,
      animState,
    });
  }
}
