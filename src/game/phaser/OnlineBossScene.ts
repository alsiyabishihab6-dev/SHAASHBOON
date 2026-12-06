import Phaser from 'phaser';
import { getCharacterById } from '../characters/characterRegistry';
import { soundEngine } from '../audio/soundEngine';
import { gamepadManager } from '../input/gamepadManager';
import {
  CharacterAnimState,
  CharacterDef,
  GameSettings,
  HudSnapshot,
  OnlineGameMode,
  OnlineRoomStatePayload,
  WorldBiome,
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

export interface OnlineBossSceneCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPlayerStateUpdate: (state: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    animState: CharacterAnimState;
  }) => void;
  onAttackBoss: (damage: number) => void;
  onPlayerHurt: (damage: number) => void;
  onFireShot: (shot: { x: number; y: number; vx: number; vy: number; damage: number; color: number }) => void;
  onMeleeHit: (targetId: string, damage: number) => void;
}

export interface OnlineBossSceneInitData {
  localUid: string;
  localUsername: string;
  characterId: string;
  mode: OnlineGameMode;
  biome: WorldBiome;
  bossNameAr: string;
  settings: GameSettings;
  callbacks: OnlineBossSceneCallbacks;
}

interface RemotePlayerVisual {
  rig: CharacterRig2D;
  label: Phaser.GameObjects.Text;
  hpBar: Phaser.GameObjects.Graphics;
  team: 'red' | 'blue' | 'coop';
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  lastUpdateSec: number;
  facing: 1 | -1;
  animState: CharacterAnimState;
  characterId: string;
  hp: number;
  maxHp: number;
}

/**
 * Real-Time Multiplayer Online Arena Scene supporting 1v1 Energy Duels, 2v2 Team Clashes,
 * and Co-Op Boss Raids with server-authoritative projectiles, team health bars, and Slide-dodge.
 */
export class OnlineBossScene extends Phaser.Scene {
  private localUid = '';
  private localUsername = 'لاعب';
  private localTeam: 'red' | 'blue' | 'coop' = 'coop';
  private charDef!: CharacterDef;
  private mode: OnlineGameMode = 'coop_boss';
  private biome: WorldBiome = 'volcanic';
  private theme!: WorldTheme2D;
  private bossNameAr = 'الزعيم الأعظم';
  private settings!: GameSettings;
  private callbacks!: OnlineBossSceneCallbacks;

  private readonly arenaW = 1280;
  private readonly arenaH = 680;
  private readonly floorY = 580;

  private playerContainer!: Phaser.GameObjects.Container;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerRig!: CharacterRig2D;
  private localNameTag!: Phaser.GameObjects.Text;
  private localHpBar!: Phaser.GameObjects.Graphics;

  private bossSprite: Phaser.GameObjects.Sprite | null = null;
  private bossAura: Phaser.GameObjects.Graphics | null = null;
  private bossNameLabel: Phaser.GameObjects.Text | null = null;
  private bossTargetX = 960;
  private bossDir: 1 | -1 = -1;
  private bossPhase: 'idle' | 'charge' | 'slam' | 'fireballs' = 'idle';
  private roomStatus: 'waiting' | 'fighting' | 'victory' | 'defeat' = 'waiting';
  private bossHp = 1800;
  private bossMaxHp = 1800;
  private localHp = 100;
  private localMaxHp = 100;

  private remotePlayers = new Map<string, RemotePlayerVisual>();
  private bossProjectilesGfx = new Map<number, Phaser.GameObjects.Graphics>();
  private playerProjectilesGfx = new Map<number, Phaser.GameObjects.Graphics>();
  private latestBossProjectiles: Array<{ id: number; x: number; y: number }> = [];
  private latestPlayerProjectiles: Array<{
    id: number;
    ownerId: string;
    team: 'red' | 'blue' | 'coop';
    x: number;
    y: number;
    color: number;
  }> = [];

  private staticColliders!: Phaser.Physics.Arcade.StaticGroup;
  private bouncePads: Array<{ rect: Phaser.Geom.Rectangle; sprite: Phaser.GameObjects.Image; cooldown: number }> = [];
  private burstEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private facing: 1 | -1 = 1;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpUsed = false;
  private invulnTimer = 0;
  private abilityCooldownTimer = 0;
  private abilityActiveTimer = 0;
  private isSliding = false;
  private slideBurstTimer = 0;
  private wasGrounded = false;
  private landTimer = 0;
  private stateSendTimer = 0;
  private hudSyncTimer = 0;
  private elapsedSec = 0;
  private prevLocalHp = 100;
  private lastRoundGeneration = 0;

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
    super({ key: 'OnlineBossScene' });
  }

  public init(data: OnlineBossSceneInitData): void {
    this.localUid = data.localUid;
    this.localUsername = data.localUsername;
    this.charDef = getCharacterById(data.characterId);
    this.mode = data.mode;
    this.biome = data.biome;
    this.theme = WORLD_THEMES[data.biome];
    this.bossNameAr = data.bossNameAr;
    this.settings = data.settings;
    this.callbacks = data.callbacks;

    this.remotePlayers.clear();
    this.bossProjectilesGfx.clear();
    this.playerProjectilesGfx.clear();
    this.latestBossProjectiles = [];
    this.latestPlayerProjectiles = [];
    this.bouncePads = [];
    this.facing = 1;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpUsed = false;
    this.invulnTimer = 0;
    this.abilityCooldownTimer = 0;
    this.abilityActiveTimer = 0;
    this.isSliding = false;
    this.slideBurstTimer = 0;
    this.wasGrounded = false;
    this.landTimer = 0;
    this.stateSendTimer = 0;
    this.hudSyncTimer = 0;
    this.elapsedSec = 0;
    this.lastRoundGeneration = 0;
    this.roomStatus = data.mode === 'coop_boss' ? 'fighting' : 'waiting';
    this.localMaxHp = data.mode === 'coop_boss' ? 5 : 100;
    this.localHp = this.localMaxHp;
    this.prevLocalHp = this.localMaxHp;
    this.localTeam = data.mode === 'coop_boss' ? 'coop' : 'blue';
    this.bossSprite = null;
    this.bossAura = null;
    this.bossNameLabel = null;
    this.touchMoveDir = 0;
    this.touchSlideDown = false;
    this.touchJumpQueued = false;
    this.touchAbilityQueued = false;
  }

  public preload(): void {
    queueCharacterPortraits(this);
  }

  public create(): void {
    ensureSharedGameTextures(this);
    ensureBiomeTextures(this, this.biome);
    buildCharacterHeadTextures(this);
    this.buildArenaBackground();
    this.buildArenaGeometry();
    if (this.mode === 'coop_boss') {
      this.buildBoss();
    }
    this.buildLocalPlayer();
    this.setupKeyboard();

    this.physics.world.setBounds(0, -120, this.arenaW, this.arenaH + 200);
    this.physics.world.gravity.y = 1350;

    this.burstEmitter = this.add.particles(0, 0, 'particle_glow', {
      speed: { min: 70, max: 250 },
      scale: { start: 0.78, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 420,
      emitting: false,
    }).setDepth(35);

    this.scale.on('resize', this.handleResize, this);
    this.handleResize();
    this.pushHud(true);
  }

  private buildArenaBackground(): void {
    const key = `arena_sky_${this.biome}`;
    if (!this.textures.exists(key)) {
      const tex = this.textures.createCanvas(key, 128, 512);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, this.theme.skyTop);
        grad.addColorStop(1, this.theme.skyBottom);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 512);
        tex.refresh();
      }
    }
    this.add
      .image(this.arenaW / 2, this.arenaH / 2, key)
      .setDisplaySize(this.arenaW + 80, this.arenaH + 80)
      .setDepth(-20);

    const bg = this.add.graphics().setDepth(-10);
    bg.fillStyle(this.theme.mountainFar, 0.55);
    bg.beginPath();
    bg.moveTo(0, this.floorY);
    for (let x = 0; x <= this.arenaW + 120; x += 160) {
      bg.lineTo(x + 80, 260 + Math.sin(x * 0.012) * 55);
      bg.lineTo(x + 160, this.floorY);
    }
    bg.closePath();
    bg.fillPath();

    bg.fillStyle(this.theme.hillColor, 0.85);
    bg.beginPath();
    bg.moveTo(0, this.floorY);
    for (let x = 0; x <= this.arenaW + 140; x += 180) {
      bg.lineTo(x + 90, 380 + Math.cos(x * 0.015) * 45);
      bg.lineTo(x + 180, this.floorY);
    }
    bg.closePath();
    bg.fillPath();
  }

  private buildArenaGeometry(): void {
    this.staticColliders = this.physics.add.staticGroup();

    const groundH = 140;
    this.add
      .tileSprite(this.arenaW / 2, this.floorY + groundH / 2, this.arenaW, groundH, `soil_tile_${this.biome}`)
      .setDepth(2);
    this.add
      .tileSprite(this.arenaW / 2, this.floorY + 13, this.arenaW, 38, `grass_cap_${this.biome}`)
      .setDepth(3);

    const floorZone = this.add.zone(this.arenaW / 2, this.floorY + groundH / 2, this.arenaW, groundH);
    this.physics.add.existing(floorZone, true);
    this.staticColliders.add(floorZone);

    // Tactical elevated ledges + PvP center jump spring
    const ledges = [
      { x: 250, y: 430, w: 220, h: 32 },
      { x: 1030, y: 430, w: 220, h: 32 },
      { x: 640, y: 315, w: 260, h: 32 },
    ];
    for (const l of ledges) {
      this.add.tileSprite(l.x, l.y + l.h / 2, l.w, l.h, `ledge_tile_${this.biome}`).setDepth(3);
      const z = this.add.zone(l.x, l.y + l.h / 2, l.w, l.h);
      this.physics.add.existing(z, true);
      this.staticColliders.add(z);
    }

    if (this.mode !== 'coop_boss') {
      const spring = this.add
        .image(this.arenaW / 2, this.floorY + 3, 'spring_pad')
        .setOrigin(0.5, 1)
        .setDisplaySize(64, 24)
        .setDepth(4);
      this.bouncePads.push({
        rect: new Phaser.Geom.Rectangle(this.arenaW / 2 - 32, this.floorY - 22, 64, 24),
        sprite: spring,
        cooldown: 0,
      });
    }

    const propTex = this.biome === 'desert' ? 'prop_cactus' : this.biome === 'caves' ? 'prop_crystal' : 'prop_tree';
    this.add.image(66, this.floorY + 3, propTex).setOrigin(0.5, 1).setScale(0.95).setDepth(1);
    this.add.image(1214, this.floorY + 3, propTex).setOrigin(0.5, 1).setScale(0.95).setDepth(1);
  }

  private buildBoss(): void {
    this.bossAura = this.add.graphics().setDepth(13);
    const bossTex = getBiomeEnemyTexture(this.biome, 'chili_patrol', true);
    this.bossSprite = this.add
      .sprite(960, this.floorY + 3, bossTex)
      .setOrigin(0.5, 1)
      .setScale(1.32)
      .setDepth(15);

    this.bossNameLabel = this.add
      .text(960, this.floorY - 210, this.bossNameAr, {
        fontFamily: 'Cairo, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#0f172a',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(22);
  }

  private buildLocalPlayer(): void {
    this.playerContainer = this.add.container(220, this.floorY - 40).setDepth(20);
    this.playerRig = new CharacterRig2D(this, 0, 0, this.charDef);
    this.playerContainer.add(this.playerRig);

    this.localNameTag = this.add
      .text(0, -68, `${this.localUsername} (أنت)`, {
        fontFamily: 'Cairo, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#86efac',
        stroke: '#020617',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.playerContainer.add(this.localNameTag);

    this.localHpBar = this.add.graphics();
    this.playerContainer.add(this.localHpBar);

    this.physics.add.existing(this.playerContainer);
    this.playerBody = this.playerContainer.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setSize(34, 68);
    this.playerBody.setOffset(-17, -34);
    this.playerBody.setCollideWorldBounds(true);

    this.physics.add.collider(this.playerContainer, this.staticColliders);
  }

  private setupKeyboard(): void {
    if (!this.input.keyboard) return;
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyS = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyC = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyShift = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.keyF = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
  }

  private handleResize(): void {
    const cam = this.cameras.main;
    if (!cam) return;
    const w = this.scale.width || 960;
    const h = this.scale.height || 640;
    const zoom = Phaser.Math.Clamp(Math.min(w / this.arenaW, h / this.arenaH), 0.42, 1.35);
    cam.setZoom(zoom);
    cam.centerOn(this.arenaW / 2, this.arenaH / 2);
  }

  public setTouchHorizontal(dir: number): void {
    this.touchMoveDir = dir;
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

  public setSelectedCharacter(characterId: string): void {
    this.charDef = getCharacterById(characterId);
    this.playerRig?.setCharacter(this.charDef);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public applyServerRoomState(state: OnlineRoomStatePayload): void {
    this.bossTargetX = state.bossX;
    this.bossDir = state.bossDir;
    this.bossPhase = state.bossAttackPhase;
    this.roomStatus = state.status;
    this.bossHp = state.bossHp;
    this.bossMaxHp = state.bossMaxHp;
    this.latestBossProjectiles = state.bossProjectiles.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
    }));
    this.latestPlayerProjectiles = state.playerProjectiles ?? [];

    const me = state.players.find((p) => p.id === this.localUid);
    if (me) {
      if (me.hp < this.prevLocalHp) {
        soundEngine.playHurt(this.charDef.voiceProfile);
        if (this.settings.vibrationEnabled) gamepadManager.rumble(0.45, 0.55, 110);
        this.cameras.main.shake(90, 0.005);
      }
      this.prevLocalHp = me.hp;
      this.localHp = me.hp;
      this.localMaxHp = me.maxHp;
      this.localTeam = me.team;

      const teamColor =
        me.team === 'blue' ? '#38bdf8' : me.team === 'red' ? '#fb7185' : '#86efac';
      this.localNameTag?.setColor(teamColor);

      // Only snap local player on initial join or explicit round reset — never overwrite smooth local walking!
      const gen = state.roundGeneration ?? 1;
      if (this.lastRoundGeneration !== gen) {
        this.lastRoundGeneration = gen;
        this.playerContainer.setPosition(me.x, me.y);
        this.playerBody?.setVelocity(0, 0);
      }
    }

    const activeRemoteIds = new Set<string>();
    for (const p of state.players) {
      if (p.id === this.localUid) continue;
      activeRemoteIds.add(p.id);
      let visual = this.remotePlayers.get(p.id);
      const labelColor =
        p.team === 'blue' ? '#7dd3fc' : p.team === 'red' ? '#fda4af' : '#86efac';

      if (!visual) {
        const ch = getCharacterById(p.characterId);
        const rig = new CharacterRig2D(this, p.x, p.y, ch).setDepth(18);
        const label = this.add
          .text(p.x, p.y - 68, p.username, {
            fontFamily: 'Cairo, sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: labelColor,
            stroke: '#020617',
            strokeThickness: 4,
          })
          .setOrigin(0.5)
          .setDepth(19);
        const hpBar = this.add.graphics().setDepth(19);
        visual = {
          rig,
          label,
          hpBar,
          team: p.team,
          targetX: p.x,
          targetY: p.y,
          vx: p.vx ?? 0,
          vy: p.vy ?? 0,
          lastUpdateSec: this.elapsedSec,
          facing: p.facing,
          animState: p.animState,
          characterId: p.characterId,
          hp: p.hp,
          maxHp: p.maxHp,
        };
        this.remotePlayers.set(p.id, visual);
      } else {
        if (visual.characterId !== p.characterId) {
          visual.characterId = p.characterId;
          visual.rig.setCharacter(getCharacterById(p.characterId));
        }
        visual.team = p.team;
        visual.label.setColor(labelColor);
        visual.targetX = p.x;
        visual.targetY = p.y;
        visual.vx = p.vx ?? 0;
        visual.vy = p.vy ?? 0;
        visual.lastUpdateSec = this.elapsedSec;
        visual.facing = p.facing;
        visual.animState = p.animState;
        visual.hp = p.hp;
        visual.maxHp = p.maxHp;
      }
    }

    for (const [id, visual] of this.remotePlayers.entries()) {
      if (!activeRemoteIds.has(id)) {
        visual.rig.destroy();
        visual.label.destroy();
        visual.hpBar.destroy();
        this.remotePlayers.delete(id);
      }
    }
  }

  public update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.04, deltaMs / 1000);
    this.elapsedSec += dt;

    const pad = gamepadManager.poll();
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.abilityCooldownTimer > 0) {
      this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - dt);
    }
    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
    }
    if (this.slideBurstTimer > 0) {
      this.slideBurstTimer = Math.max(0, this.slideBurstTimer - dt);
    }

    const canAct =
      this.localHp > 0 && (this.roomStatus === 'fighting' || this.roomStatus === 'waiting');
    const grounded = this.playerBody.blocked.down || this.playerBody.touching.down;
    if (grounded && !this.wasGrounded) {
      this.landTimer = 0.14;
      this.playerRig.triggerLandSquash();
    }
    this.wasGrounded = grounded;
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);
    if (grounded) {
      this.coyoteTimer = 0.13;
      this.airJumpUsed = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    let moveX = this.touchMoveDir;
    if (this.cursors?.left.isDown || this.keyA?.isDown) moveX -= 1;
    if (this.cursors?.right.isDown || this.keyD?.isDown) moveX += 1;
    if (Math.abs(pad.moveX) > 0.15) moveX = pad.moveX;
    moveX = Phaser.Math.Clamp(moveX, -1, 1);

    if (!canAct) moveX = 0;

    const slideHeld =
      canAct &&
      (Boolean(this.cursors?.down.isDown || this.keyS?.isDown || this.keyC?.isDown) ||
        this.touchSlideDown ||
        pad.slideDown);

    if (slideHeld && grounded && !this.isSliding) {
      this.isSliding = true;
      this.slideBurstTimer = 0.34;
      this.playerBody.setSize(36, 34);
      this.playerBody.setOffset(-18, 0);
      soundEngine.playSlide();
    } else if (this.isSliding && (!slideHeld || !grounded)) {
      this.isSliding = false;
      this.slideBurstTimer = 0;
      this.playerBody.setSize(34, 68);
      this.playerBody.setOffset(-17, -34);
    }

    if (!this.isSliding) {
      if (moveX > 0.08) this.facing = 1;
      else if (moveX < -0.08) this.facing = -1;
    }
    this.playerRig.setFacing(this.facing);

    const baseSpeed = 385 * this.charDef.speedMultiplier;
    const vx = this.isSliding
      ? this.slideBurstTimer > 0
        ? this.facing * 510 * this.charDef.speedMultiplier
        : moveX * baseSpeed * 0.65
      : moveX * baseSpeed;
    this.playerBody.setVelocityX(vx);

    const jumpPressed =
      this.touchJumpQueued ||
      pad.jumpJustPressed ||
      Phaser.Input.Keyboard.JustDown(this.keySpace) ||
      Phaser.Input.Keyboard.JustDown(this.keyW) ||
      (this.cursors ? Phaser.Input.Keyboard.JustDown(this.cursors.up) : false);
    this.touchJumpQueued = false;

    if (jumpPressed && canAct) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && canAct) {
      if (this.isSliding) {
        this.isSliding = false;
        this.playerBody.setSize(34, 68);
        this.playerBody.setOffset(-17, -34);
      }
      if (this.coyoteTimer > 0) {
        this.playerBody.setVelocityY(-615 * this.charDef.jumpMultiplier);
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        this.playerRig.triggerJumpStretch();
        soundEngine.playJump(this.charDef.voiceProfile);
      } else if (!this.airJumpUsed) {
        this.airJumpUsed = true;
        this.jumpBufferTimer = 0;
        this.playerBody.setVelocityY(-545 * this.charDef.jumpMultiplier);
        this.playerRig.triggerJumpStretch();
        soundEngine.playDoubleJump(this.charDef.voiceProfile);
      }
    }

    // Center bounce pad in PvP
    const pRect = new Phaser.Geom.Rectangle(
      this.playerContainer.x - 18,
      this.isSliding ? this.playerContainer.y : this.playerContainer.y - 34,
      36,
      this.isSliding ? 34 : 68
    );
    for (const bp of this.bouncePads) {
      if (bp.cooldown > 0) bp.cooldown -= dt;
      if (bp.cooldown <= 0 && Phaser.Geom.Intersects.RectangleToRectangle(pRect, bp.rect)) {
        bp.cooldown = 0.35;
        this.playerBody.setVelocityY(-760);
        soundEngine.playBounce();
        this.tweens.add({ targets: bp.sprite, scaleY: 0.55, duration: 90, yoyo: true });
      }
    }

    const abilityPressed =
      this.touchAbilityQueued ||
      pad.abilityJustPressed ||
      (this.keyShift ? Phaser.Input.Keyboard.JustDown(this.keyShift) : false) ||
      (this.keyF ? Phaser.Input.Keyboard.JustDown(this.keyF) : false);
    this.touchAbilityQueued = false;

    if (abilityPressed && this.roomStatus === 'fighting' && this.localHp > 0 && this.abilityCooldownTimer <= 0) {
      this.activateOnlineAbility();
    }

    let animState: CharacterAnimState = 'idle';
    if (this.localHp <= 0) animState = 'death';
    else if (this.roomStatus === 'victory') animState = 'victory';
    else if (this.abilityActiveTimer > 0) animState = 'ability';
    else if (this.isSliding) animState = 'slide';
    else if (!grounded) animState = this.playerBody.velocity.y < 0 ? 'jump' : 'fall';
    else if (this.landTimer > 0) animState = 'land';
    else if (Math.abs(this.playerBody.velocity.x) > 260) animState = 'run';
    else if (Math.abs(this.playerBody.velocity.x) > 25) animState = 'walk';

    this.playerRig.setAlpha(this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0 ? 0.45 : 1);
    this.playerRig.updateAnimation(dt, animState, Math.abs(this.playerBody.velocity.x), grounded, this.abilityActiveTimer > 0);
    this.drawHealthBar(this.localHpBar, 0, -54, this.localHp, this.localMaxHp, this.localTeam);

    if (this.mode === 'coop_boss') {
      this.updateBossVisualsAndCollisions(dt, this.localHp > 0);
      this.syncBossProjectiles(this.localHp > 0);
    } else {
      this.checkPvpStompCollision();
    }

    this.syncServerPlayerProjectiles();

    // Smooth frame-rate-independent dead-reckoning interpolation (zero trembling/jitter)
    const smoothAlpha = 1 - Math.exp(-12 * dt);
    for (const visual of this.remotePlayers.values()) {
      const leadSec = Math.min(0.06, Math.max(0, this.elapsedSec - visual.lastUpdateSec));
      const predX = Phaser.Math.Clamp(visual.targetX + visual.vx * leadSec, 30, this.arenaW - 30);
      const predY = Phaser.Math.Clamp(visual.targetY + visual.vy * leadSec * 0.5, 40, this.floorY);

      const dx = predX - visual.rig.x;
      const dy = predY - visual.rig.y;
      if (Math.abs(dx) > 1.2) {
        visual.rig.x += dx * smoothAlpha;
      } else if (Math.abs(dx) > 0.15) {
        visual.rig.x = predX;
      }
      if (Math.abs(dy) > 1.2) {
        visual.rig.y += dy * smoothAlpha;
      } else if (Math.abs(dy) > 0.15) {
        visual.rig.y = predY;
      }

      visual.rig.setFacing(visual.facing);
      visual.rig.setAlpha(visual.hp > 0 ? 1 : 0.35);
      visual.rig.updateAnimation(
        dt,
        visual.animState,
        visual.animState === 'run' ? 320 : visual.animState === 'walk' ? 140 : 0,
        true,
        visual.animState === 'ability'
      );
      visual.label.setPosition(Math.round(visual.rig.x), Math.round(visual.rig.y - 68));
      this.drawHealthBar(visual.hpBar, visual.rig.x, visual.rig.y - 54, visual.hp, visual.maxHp, visual.team);
    }

    // Broadcast local player state + velocity to server at ~20Hz
    this.stateSendTimer += dt;
    if (this.stateSendTimer >= 0.05) {
      this.stateSendTimer = 0;
      this.callbacks.onPlayerStateUpdate({
        x: this.playerContainer.x,
        y: this.playerContainer.y,
        vx: this.playerBody.velocity.x,
        vy: this.playerBody.velocity.y,
        facing: this.facing,
        animState,
      });
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.09) {
      this.hudSyncTimer = 0;
      this.pushHud(false, animState);
    }
  }

  private drawHealthBar(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    hp: number,
    maxHp: number,
    team: 'red' | 'blue' | 'coop'
  ): void {
    gfx.clear();
    const w = 50;
    const ratio = Phaser.Math.Clamp(hp / Math.max(1, maxHp), 0, 1);
    const fillCol = team === 'blue' ? 0x38bdf8 : team === 'red' ? 0xfb7185 : 0x4ade80;
    gfx.fillStyle(0x020617, 0.85);
    gfx.fillRoundedRect(x - w / 2 - 1, y - 1, w + 2, 7, 3);
    gfx.fillStyle(fillCol, 1);
    gfx.fillRoundedRect(x - w / 2, y, w * ratio, 5, 2);
  }

  private activateOnlineAbility(): void {
    this.abilityCooldownTimer = Math.max(1.1, this.charDef.cooldownSec * 0.55);
    this.abilityActiveTimer = 0.65;
    soundEngine.playAbility(this.charDef.voiceProfile);
    if (this.settings.vibrationEnabled) gamepadManager.rumble(0.25, 0.45, 90);
    this.spawnBurst(this.playerContainer.x, this.playerContainer.y, this.charDef.accentColor, 16);

    const ab = this.charDef.ability;
    if (ab === 'crispy_salad_heal' || ab === 'dazzling_smile_flash') {
      this.localHp = Math.min(this.localMaxHp, this.localHp + 18);
    }
    if (
      ab === 'crimson_jet_overdrive' ||
      ab === 'neon_chain_lightning' ||
      ab === 'armored_shell_spin' ||
      ab === 'mango_slip_trap' ||
      ab === 'phantom_katana_slash'
    ) {
      this.playerBody.setVelocityX(this.facing * 720);
      this.invulnTimer = Math.max(this.invulnTimer, 0.55);
    } else if (
      ab === 'royal_frog_barrage' ||
      ab === 'tpose_levitation_spin' ||
      ab === 'dragon_shoryu_burst'
    ) {
      this.playerBody.setVelocityY(-620 * this.charDef.jumpMultiplier);
    }

    const isSpread =
      ab === 'royal_crown_nova' ||
      ab === 'orbital_thunder_strike' ||
      ab === 'phantom_katana_slash' ||
      ab === 'hellfire_ember_eruption' ||
      ab === 'chili_crunch_nova' ||
      ab === 'disco_spotlight_stun';

    if (isSpread) {
      for (const vy of [-85, 0, 85]) {
        this.callbacks.onFireShot({
          x: this.playerContainer.x + this.facing * 28,
          y: this.isSliding ? this.playerContainer.y + 12 : this.playerContainer.y - 10,
          vx: this.facing * 700,
          vy,
          damage: 14,
          color: this.charDef.accentColor,
        });
      }
    } else {
      this.callbacks.onFireShot({
        x: this.playerContainer.x + this.facing * 28,
        y: this.isSliding ? this.playerContainer.y + 12 : this.playerContainer.y - 10,
        vx: this.facing * 720,
        vy: 0,
        damage: 24,
        color: this.charDef.accentColor,
      });
    }

    if (this.mode === 'coop_boss' && this.bossSprite) {
      if (Math.abs(this.playerContainer.x - this.bossSprite.x) < 175 && Math.abs(this.playerContainer.y - (this.floorY - 90)) < 160) {
        this.callbacks.onAttackBoss(130);
        soundEngine.playBossHit();
        this.spawnBurst(this.bossSprite.x, this.floorY - 90, 0xfacc15, 16);
      }
    } else {
      for (const [id, visual] of this.remotePlayers.entries()) {
        if (visual.team === this.localTeam || visual.hp <= 0) continue;
        if (Phaser.Math.Distance.Between(this.playerContainer.x, this.playerContainer.y, visual.rig.x, visual.rig.y) < 125) {
          this.callbacks.onMeleeHit(id, 24);
          soundEngine.playBossHit();
          this.spawnBurst(visual.rig.x, visual.rig.y, this.charDef.accentColor, 16);
        }
      }
    }
  }

  private checkPvpStompCollision(): void {
    if (this.roomStatus !== 'fighting' || this.localHp <= 0) return;
    if (this.playerBody.velocity.y <= 90) return;

    for (const [id, visual] of this.remotePlayers.entries()) {
      if (visual.team === this.localTeam || visual.hp <= 0) continue;
      if (
        Math.abs(this.playerContainer.x - visual.rig.x) < 38 &&
        this.playerContainer.y < visual.rig.y - 18 &&
        Math.abs(this.playerContainer.y - (visual.rig.y - 34)) < 36
      ) {
        this.playerBody.setVelocityY(-540);
        soundEngine.playEnemyStomp();
        if (this.settings.vibrationEnabled) gamepadManager.rumble(0.35, 0.55, 100);
        this.callbacks.onMeleeHit(id, 18);
        this.spawnBurst(visual.rig.x, visual.rig.y - 24, 0xfde047, 14);
        break;
      }
    }
  }

  private syncServerPlayerProjectiles(): void {
    const aliveIds = new Set<number>();
    for (const proj of this.latestPlayerProjectiles) {
      aliveIds.add(proj.id);
      let g = this.playerProjectilesGfx.get(proj.id);
      if (!g) {
        g = this.add.graphics().setDepth(24);
        g.fillStyle(proj.color || 0xfacc15, 1);
        g.fillCircle(0, 0, 14);
        g.lineStyle(3, 0xffffff, 0.95);
        g.strokeCircle(0, 0, 14);
        this.playerProjectilesGfx.set(proj.id, g);
      }
      g.setPosition(proj.x, proj.y);
    }

    for (const [id, g] of this.playerProjectilesGfx.entries()) {
      if (!aliveIds.has(id)) {
        g.destroy();
        this.playerProjectilesGfx.delete(id);
      }
    }
  }

  private updateBossVisualsAndCollisions(dt: number, isAlive: boolean): void {
    if (!this.bossSprite || !this.bossAura || !this.bossNameLabel) return;
    this.bossSprite.x = Phaser.Math.Linear(this.bossSprite.x, this.bossTargetX, 0.25);
    this.bossSprite.setFlipX(this.bossDir < 0);

    if (this.roomStatus === 'victory') {
      this.bossSprite.setAlpha(0.25);
      this.bossSprite.setScale(1.1, 0.35);
      this.bossAura.clear();
      return;
    }

    const bob = Math.abs(Math.sin(this.elapsedSec * 5.2)) * (this.bossPhase === 'slam' ? 24 : 7);
    this.bossSprite.y = this.floorY + 3 - bob;
    this.bossSprite.setScale(1.32);
    this.bossSprite.setAlpha(1);
    this.bossNameLabel.setPosition(this.bossSprite.x, this.bossSprite.y - 210);

    this.bossAura.clear();
    const auraColor = this.bossPhase === 'charge' ? 0xf43f5e : this.bossPhase === 'fireballs' ? 0xf97316 : 0xfacc15;
    this.bossAura.lineStyle(4, auraColor, 0.55);
    this.bossAura.strokeCircle(this.bossSprite.x, this.bossSprite.y - 90, 96 + Math.sin(this.elapsedSec * 8) * 6);

    if (!isAlive || this.roomStatus !== 'fighting') return;

    const pRect = new Phaser.Geom.Rectangle(
      this.playerContainer.x - 16,
      this.isSliding ? this.playerContainer.y : this.playerContainer.y - 34,
      32,
      this.isSliding ? 34 : 68
    );
    const bRect = this.bossSprite.getBounds();

    if (Phaser.Geom.Intersects.RectangleToRectangle(pRect, bRect)) {
      const isStomp =
        this.playerBody.velocity.y > 40 && this.playerContainer.y < this.bossSprite.y - 120;
      if (isStomp) {
        this.playerBody.setVelocityY(-580);
        soundEngine.playEnemyStomp();
        soundEngine.playBossHit();
        if (this.settings.vibrationEnabled) gamepadManager.rumble(0.35, 0.6, 100);
        this.callbacks.onAttackBoss(85);
        this.spawnBurst(this.bossSprite.x, this.bossSprite.y - 150, 0xfde047, 18);
      } else if (this.invulnTimer <= 0) {
        this.invulnTimer = 1.4;
        this.playerBody.setVelocity(-this.facing * 290, -370);
        this.callbacks.onPlayerHurt(1);
      }
    }
    void dt;
  }

  private syncBossProjectiles(isAlive: boolean): void {
    const aliveIds = new Set<number>();
    for (const proj of this.latestBossProjectiles) {
      aliveIds.add(proj.id);
      let g = this.bossProjectilesGfx.get(proj.id);
      if (!g) {
        g = this.add.graphics().setDepth(23);
        g.fillStyle(0xf97316, 1);
        g.fillCircle(0, 0, 12);
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(0, 0, 6);
        this.bossProjectilesGfx.set(proj.id, g);
      }
      g.setPosition(proj.x, proj.y);

      const playerCenterY = this.isSliding ? this.playerContainer.y + 18 : this.playerContainer.y;
      if (
        isAlive &&
        this.roomStatus === 'fighting' &&
        this.invulnTimer <= 0 &&
        Phaser.Math.Distance.Between(proj.x, proj.y, this.playerContainer.x, playerCenterY) < 28
      ) {
        this.invulnTimer = 1.3;
        this.callbacks.onPlayerHurt(1);
      }
    }

    for (const [id, g] of this.bossProjectilesGfx.entries()) {
      if (!aliveIds.has(id)) {
        g.destroy();
        this.bossProjectilesGfx.delete(id);
      }
    }
  }

  private spawnBurst(x: number, y: number, tint: number, count: number): void {
    if (!this.burstEmitter) return;
    this.burstEmitter.setParticleTint(tint);
    this.burstEmitter.explode(count, x, y);
  }

  private pushHud(force: boolean, animState: CharacterAnimState = 'idle'): void {
    if (!force && this.roomStatus === 'victory') return;
    const heartsDisplay = this.mode === 'coop_boss' ? this.localHp : Math.ceil(this.localHp / 20);
    const maxHeartsDisplay = this.mode === 'coop_boss' ? this.localMaxHp : 5;
    this.callbacks.onHudUpdate({
      levelId: 100,
      levelNameAr: this.bossNameAr,
      world: this.biome,
      hearts: heartsDisplay,
      maxHearts: maxHeartsDisplay,
      coinsCollected: 0,
      totalLevelCoins: 0,
      secretsFound: 0,
      totalSecrets: 0,
      elapsedSec: Math.floor(this.elapsedSec),
      abilityCooldownRatio:
        this.charDef.cooldownSec > 0
          ? Phaser.Math.Clamp(this.abilityCooldownTimer / Math.max(1.1, this.charDef.cooldownSec * 0.55), 0, 1)
          : 0,
      abilityActive: this.abilityActiveTimer > 0,
      checkpointIndex: 0,
      totalCheckpoints: 0,
      distanceProgress: 1 - this.bossHp / Math.max(1, this.bossMaxHp),
      animState,
    });
  }
}
