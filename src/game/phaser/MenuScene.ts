import Phaser from 'phaser';
import { getCharacterById } from '../characters/characterRegistry';
import {
  buildCharacterHeadTextures,
  ensureBiomeTextures,
  ensureSharedGameTextures,
  queueCharacterPortraits,
} from './artTextures';
import { CharacterRig2D } from './CharacterRig2D';

interface MenuSceneInitData {
  characterId?: string;
}

/**
 * Interactive 2D Start / Title Screen Showcase World for «شعشبون – SHAASHBOON».
 * Separates soil fill and lush grass cap cleanly so grass never repeats vertically,
 * and anchors all trees, flowers, pipes, bricks, and the animated hero flush on the meadow!
 */
export class MenuScene extends Phaser.Scene {
  private selectedCharId = 'mc_flame_hood';
  private heroRig: CharacterRig2D | null = null;
  private clouds: Phaser.GameObjects.Image[] = [];
  private flowers: { sprite: Phaser.GameObjects.Image; phase: number }[] = [];
  private mysteryBlocks: { sprite: Phaser.GameObjects.Image; baseY: number; phase: number }[] = [];
  private skyBg: Phaser.GameObjects.Image | null = null;
  private farMountains: Phaser.GameObjects.Graphics | null = null;
  private nearHills: Phaser.GameObjects.Graphics | null = null;
  private soilStrip: Phaser.GameObjects.TileSprite | null = null;
  private grassCapStrip: Phaser.GameObjects.TileSprite | null = null;
  private decorGroup: Phaser.GameObjects.Container | null = null;

  private sunCore: Phaser.GameObjects.Arc | null = null;
  private sunGlow: Phaser.GameObjects.Arc | null = null;
  private patrolDir: 1 | -1 = 1;
  private patrolX = 760;
  private heroHopVel = 0;
  private heroHopOffset = 0;
  private groundY = 540;
  private hopCooldown = 1.8;

  constructor() {
    super({ key: 'MenuScene' });
  }

  public init(data?: MenuSceneInitData): void {
    if (data?.characterId) {
      this.selectedCharId = data.characterId;
    }
  }

  public preload(): void {
    queueCharacterPortraits(this);
  }

  public create(): void {
    ensureSharedGameTextures(this);
    ensureBiomeTextures(this, 'forest');
    buildCharacterHeadTextures(this);
    this.ensureSkyGradientTexture();

    this.buildBackdrop();
    this.scale.on('resize', this.handleResize, this);
    this.handleResize();
  }

  private ensureSkyGradientTexture(): void {
    if (this.textures.exists('menu_sky_grad')) return;
    const tex = this.textures.createCanvas('menu_sky_grad', 4, 512);
    if (!tex) return;
    const ctx = tex.getContext();
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0ea5e9');
    g.addColorStop(0.5, '#7dd3fc');
    g.addColorStop(0.84, '#e0f2fe');
    g.addColorStop(1, '#dcfce7');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 512);
    tex.refresh();
  }

  private buildBackdrop(): void {
    const w = Math.max(480, this.scale.width || 1280);
    const h = Math.max(480, this.scale.height || 720);
    this.groundY = Math.round(h * 0.78);

    this.skyBg = this.add.image(w / 2, h / 2, 'menu_sky_grad').setDisplaySize(w + 80, h + 80).setDepth(0);

    this.sunCore = this.add.circle(w * 0.85, h * 0.17, 52, 0xfef08a, 0.94).setDepth(1);
    this.sunGlow = this.add.circle(w * 0.85, h * 0.17, 98, 0xfde047, 0.24).setDepth(1);
    this.tweens.add({
      targets: this.sunCore,
      scale: 1.07,
      duration: 2400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      const c = this.add
        .image(i * 290 + 100, 70 + (i % 3) * 55, 'cloud_fluffy')
        .setScale(0.75 + (i % 3) * 0.22)
        .setAlpha(0.9)
        .setDepth(2);
      this.clouds.push(c);
    }

    this.farMountains = this.add.graphics().setDepth(3);
    this.nearHills = this.add.graphics().setDepth(4);
    this.redrawHills(w, h);

    this.decorGroup = this.add.container(0, 0).setDepth(6);
    this.flowers = [];
    this.mysteryBlocks = [];

    // Seamless soil + top grass cap (no vertical grass seams!)
    this.soilStrip = this.add
      .tileSprite(w / 2, this.groundY + 110, w + 120, 220, 'soil_tile_forest')
      .setDepth(7);
    this.grassCapStrip = this.add
      .tileSprite(w / 2, this.groundY + 19, w + 120, 38, 'grass_cap_forest')
      .setDepth(8);

    this.populateDecor(w);

    const charDef = getCharacterById(this.selectedCharId);
    this.patrolX = w < h ? w * 0.5 : Math.max(420, w * 0.65);
    this.heroRig = new CharacterRig2D(this, this.patrolX, this.groundY - 41, charDef);
    this.heroRig.setDepth(10);
    this.heroRig.setScale(1.22);
  }

  private redrawHills(w: number, h: number): void {
    const gy = this.groundY;
    if (this.farMountains) {
      const g = this.farMountains;
      g.clear();
      g.fillStyle(0xa5b4fc, 0.72);
      g.beginPath();
      g.moveTo(-40, h);
      for (let x = -40; x <= w + 220; x += 220) {
        g.lineTo(x + 110, gy - 230 - ((x / 220) % 2) * 55);
        g.lineTo(x + 220, gy - 110);
      }
      g.lineTo(w + 220, h);
      g.closePath();
      g.fillPath();
    }

    if (this.nearHills) {
      const g = this.nearHills;
      g.clear();
      g.fillStyle(0x2dd4bf, 0.75);
      for (let x = 60; x < w + 260; x += 310) {
        g.fillEllipse(x, gy + 15, 360, 260);
      }
      g.fillStyle(0x22c55e, 1);
      for (let x = 140; x < w + 260; x += 260) {
        g.fillEllipse(x, gy + 30, 320, 175);
      }
    }
  }

  private populateDecor(w: number): void {
    const decor = this.decorGroup;
    if (!decor) return;
    decor.removeAll(true);
    this.flowers = [];
    this.mysteryBlocks = [];
    const gy = this.groundY;

    // Trees planted strictly flush at gy + 3
    for (const tx of [w * 0.09, w * 0.42, w * 0.92]) {
      const tree = this.add.image(tx, gy + 3, 'prop_tree').setOrigin(0.5, 1).setScale(1.05);
      decor.add(tree);
    }

    // Left brick ledge & ?-block cluster
    const brickX = Math.max(75, w * 0.08);
    const brickY = gy - 125;
    for (let i = 0; i < 3; i++) {
      decor.add(this.add.image(brickX + i * 48, brickY, 'tile_brick'));
    }
    const q1 = this.add.image(brickX + 48, brickY - 48, 'block_mystery');
    decor.add(q1);
    this.mysteryBlocks.push({ sprite: q1, baseY: brickY - 48, phase: 0 });

    // Right ?-block & Green Pipes planted firmly into gy + 3
    const q2X = Math.max(brickX + 180, Math.min(w - 130, w * 0.74));
    const q2 = this.add.image(q2X, gy - 190, 'block_mystery');
    decor.add(q2);
    this.mysteryBlocks.push({ sprite: q2, baseY: gy - 190, phase: 1.4 });

    const pipe1 = this.add.image(w * 0.83, gy + 3, 'pipe_body').setOrigin(0.5, 1).setDisplaySize(74, 92);
    const pipe2 = this.add.image(w * 0.89, gy + 3, 'pipe_body').setOrigin(0.5, 1).setDisplaySize(78, 128);
    decor.add([pipe1, pipe2]);

    // Bushes & Smiling Flowers anchored at bottom origin (0.5, 1)
    for (const bx of [w * 0.24, w * 0.56, w * 0.76]) {
      decor.add(this.add.image(bx, gy + 3, 'prop_bush').setOrigin(0.5, 1).setScale(0.95));
    }
    const flowerPositions = [w * 0.19, w * 0.29, w * 0.52, w * 0.63];
    flowerPositions.forEach((fx, idx) => {
      const fl = this.add.image(fx, gy + 2, 'prop_flower').setOrigin(0.5, 1).setScale(0.95);
      decor.add(fl);
      this.flowers.push({ sprite: fl, phase: idx * 1.3 });
    });
  }

  private handleResize(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    if (!w || !h) return;
    this.groundY = w < h ? Math.round(h * 0.81) : Math.round(h * 0.78);

    if (this.skyBg) {
      this.skyBg.setPosition(w / 2, h / 2).setDisplaySize(w + 60, h + 60);
    }
    if (this.sunCore && this.sunGlow) {
      const sx = w * 0.85;
      const sy = h * 0.17;
      this.sunCore.setPosition(sx, sy);
      this.sunGlow.setPosition(sx, sy);
    }
    if (this.soilStrip) {
      this.soilStrip.setPosition(w / 2, this.groundY + 110).setSize(w + 120, 220);
    }
    if (this.grassCapStrip) {
      this.grassCapStrip.setPosition(w / 2, this.groundY + 19).setSize(w + 120, 38);
    }
    this.redrawHills(w, h);
    this.populateDecor(w);
    if (this.heroRig) {
      const isPortrait = w < h;
      const minX = isPortrait ? Math.max(48, w * 0.16) : Math.max(360, w * 0.45);
      const maxX = isPortrait ? Math.max(minX + 40, w * 0.84) : Math.max(minX + 60, Math.min(w - 160, w * 0.78));
      this.patrolX = Phaser.Math.Clamp(this.patrolX, minX, maxX);
      this.heroRig.setScale(isPortrait ? 1.05 : 1.22);
      this.heroRig.y = this.groundY - (isPortrait ? 36 : 41) + this.heroHopOffset;
    }
  }

  public setSelectedCharacter(characterId: string, forceRebuild = false): void {
    this.selectedCharId = characterId;
    const ch = getCharacterById(characterId);
    if (forceRebuild) {
      import('./artTextures').then(({ refreshCharacterHeadTexture }) => {
        if (!this.sys || !this.sys.isActive()) return;
        refreshCharacterHeadTexture(this, ch, () => {
          this.heroRig?.setCharacter(getCharacterById(characterId), true);
        });
      });
    }
    if (this.heroRig) {
      this.heroRig.setCharacter(ch, forceRebuild);
    }
  }

  public update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000);
    const w = this.scale.width || 1280;
    const h = this.scale.height || 720;
    const isPortrait = w < h;

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += (16 + (i % 3) * 8) * dt;
      if (c.x > w + 160) c.x = -160;
    }

    for (const f of this.flowers) {
      f.phase += dt * 3.1;
      f.sprite.rotation = Math.sin(f.phase) * 0.1;
    }

    for (const b of this.mysteryBlocks) {
      b.phase += dt * 2.8;
      b.sprite.y = b.baseY + Math.sin(b.phase) * 5;
    }

    if (this.heroRig) {
      const minX = isPortrait ? Math.max(48, w * 0.16) : Math.max(360, w * 0.45);
      const maxX = isPortrait ? Math.max(minX + 40, w * 0.84) : Math.max(minX + 60, Math.min(w - 160, w * 0.78));
      this.patrolX += this.patrolDir * 115 * dt;
      if (this.patrolX >= maxX) {
        this.patrolX = maxX;
        this.patrolDir = -1;
      } else if (this.patrolX <= minX) {
        this.patrolX = minX;
        this.patrolDir = 1;
      }

      this.hopCooldown -= dt;
      if (this.hopCooldown <= 0 && this.heroHopOffset === 0) {
        this.heroHopVel = -360;
        this.hopCooldown = 2.1 + Math.random() * 1.4;
      }

      let grounded = true;
      if (this.heroHopOffset < 0 || this.heroHopVel < 0) {
        grounded = false;
        this.heroHopVel += 980 * dt;
        this.heroHopOffset += this.heroHopVel * dt;
        if (this.heroHopOffset >= 0) {
          this.heroHopOffset = 0;
          this.heroHopVel = 0;
          grounded = true;
          this.heroRig.triggerLandSquash();
        }
      }

      this.heroRig.setFacing(this.patrolDir);
      this.heroRig.setPosition(
        this.patrolX,
        this.groundY - (isPortrait ? 36 : 41) + this.heroHopOffset
      );
      this.heroRig.updateAnimation(
        dt,
        grounded ? 'walk' : this.heroHopVel < 0 ? 'jump' : 'fall',
        0.78,
        grounded,
        false
      );
    }
  }
}
