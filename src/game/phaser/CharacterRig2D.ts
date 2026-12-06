import Phaser from 'phaser';
import { CharacterAnimState, CharacterDef } from '../types';
import { ensureCharacterHeadTexture } from './artTextures';

/**
 * Realistic Humanoid 2D Stick-Man / Cartoon Articulated Character Rig.
 * Features articulated shoulders, elbows, forearms, hips, thighs, knees, shins, sneakers,
 * neck joint, outfit details, character-specific accessories (e.g. Ryu headband, cat tail),
 * and an orientation-matched portrait head (`head_<charId>`) that always looks in the direction of movement!
 */
export class CharacterRig2D extends Phaser.GameObjects.Container {
  private charDef: CharacterDef;
  private facing: 1 | -1 = 1;

  private bodyRoot: Phaser.GameObjects.Container;
  private shadowEl: Phaser.GameObjects.Ellipse;
  private auraRing: Phaser.GameObjects.Graphics;

  private tailRotor: Phaser.GameObjects.Container;

  // Articulated 2-segment back arm & front arm
  private backShoulder: Phaser.GameObjects.Container;
  private backElbow: Phaser.GameObjects.Container;
  private frontShoulder: Phaser.GameObjects.Container;
  private frontElbow: Phaser.GameObjects.Container;

  // Articulated 2-segment back leg & front leg
  private backHip: Phaser.GameObjects.Container;
  private backKnee: Phaser.GameObjects.Container;
  private frontHip: Phaser.GameObjects.Container;
  private frontKnee: Phaser.GameObjects.Container;

  private torsoGroup: Phaser.GameObjects.Container;
  private headGroup: Phaser.GameObjects.Container;
  private spriteSheetSprite: Phaser.GameObjects.Sprite | null = null;

  private walkPhase = 0;
  private idlePhase = 0;
  private squashX = 1;
  private squashY = 1;
  private prevState: CharacterAnimState = 'idle';

  constructor(scene: Phaser.Scene, x: number, y: number, charDef: CharacterDef) {
    super(scene, x, y);
    this.charDef = charDef;

    // Ground shadow sits cleanly at feet level (+34)
    this.shadowEl = scene.add.ellipse(0, 34, 42, 10, 0x0f172a, 0.34);
    this.add(this.shadowEl);

    this.bodyRoot = scene.add.container(0, 0);
    this.add(this.bodyRoot);

    this.auraRing = scene.add.graphics();
    this.auraRing.setVisible(false);
    this.bodyRoot.add(this.auraRing);

    this.tailRotor = scene.add.container(-14, 12);
    this.bodyRoot.add(this.tailRotor);

    // Back limbs
    this.backHip = scene.add.container(-4, 10);
    this.backKnee = scene.add.container(0, 11);
    this.backHip.add(this.backKnee);

    this.backShoulder = scene.add.container(-7, -8);
    this.backElbow = scene.add.container(0, 10);
    this.backShoulder.add(this.backElbow);

    // Torso & Head
    this.torsoGroup = scene.add.container(0, 1);
    this.headGroup = scene.add.container(1, -24);

    // Front limbs
    this.frontHip = scene.add.container(4, 10);
    this.frontKnee = scene.add.container(0, 11);
    this.frontHip.add(this.frontKnee);

    this.frontShoulder = scene.add.container(7, -8);
    this.frontElbow = scene.add.container(0, 10);
    this.frontShoulder.add(this.frontElbow);

    this.bodyRoot.add([
      this.backHip,
      this.backShoulder,
      this.torsoGroup,
      this.frontHip,
      this.headGroup,
      this.frontShoulder,
    ]);

    this.rebuildVisualParts();
    scene.add.existing(this);
  }

  public setCharacter(charDef: CharacterDef, forceRebuild = false): void {
    if (!forceRebuild && this.charDef.id === charDef.id && !charDef.spriteSheet) return;
    this.charDef = charDef;
    this.rebuildVisualParts();
  }

  public setFacing(dir: 1 | -1): void {
    this.facing = dir;
  }

  public triggerLandSquash(): void {
    this.squashX = 1.18;
    this.squashY = 0.84;
  }

  public triggerJumpStretch(): void {
    this.squashX = 0.88;
    this.squashY = 1.14;
  }

  private rebuildVisualParts(): void {
    const c = this.charDef;
    const isCat = c.outfitStyle === 'cat';

    if (c.spriteSheet && this.scene.textures.exists(`sheet_${c.id}`)) {
      if (!this.spriteSheetSprite) {
        this.spriteSheetSprite = this.scene.add.sprite(0, 0, `sheet_${c.id}`);
        this.bodyRoot.add(this.spriteSheetSprite);
      }
      this.spriteSheetSprite.setVisible(true);
      this.backHip.setVisible(false);
      this.frontHip.setVisible(false);
      this.backShoulder.setVisible(false);
      this.frontShoulder.setVisible(false);
      this.torsoGroup.setVisible(false);
      this.headGroup.setVisible(false);
      return;
    }

    if (this.spriteSheetSprite) {
      this.spriteSheetSprite.setVisible(false);
    }
    this.backHip.setVisible(true);
    this.frontHip.setVisible(true);
    this.backShoulder.setVisible(true);
    this.frontShoulder.setVisible(true);
    this.torsoGroup.setVisible(true);
    this.headGroup.setVisible(true);

    // Clear old segments carefully keeping elbow/knee child containers
    this.backHip.list.filter((obj) => obj !== this.backKnee).forEach((o) => o.destroy());
    this.backKnee.removeAll(true);
    this.frontHip.list.filter((obj) => obj !== this.frontKnee).forEach((o) => o.destroy());
    this.frontKnee.removeAll(true);

    this.backShoulder.list.filter((obj) => obj !== this.backElbow).forEach((o) => o.destroy());
    this.backElbow.removeAll(true);
    this.frontShoulder.list.filter((obj) => obj !== this.frontElbow).forEach((o) => o.destroy());
    this.frontElbow.removeAll(true);

    this.torsoGroup.removeAll(true);
    this.headGroup.removeAll(true);
    this.tailRotor.removeAll(true);

    const hasMcSkinParts =
      Boolean(c.isMinecraftSkin) && this.scene.textures.exists(`mc_torso_${c.id}`);

    const darken = (hex: number, pct = 20) =>
      Phaser.Display.Color.ValueToColor(hex).darken(pct).color;

    // Helper: 2-segment Humanoid Leg (Thigh + Shin + Sneaker/Boot)
    const buildLegParts = (hip: Phaser.GameObjects.Container, knee: Phaser.GameObjects.Container, isBack: boolean) => {
      if (hasMcSkinParts) {
        const suffix = isBack ? 'b' : 'f';
        const thighImg = this.scene.add.image(0, 0, `mc_thigh_${suffix}_${c.id}`);
        thighImg.setOrigin(0.5, 0);
        thighImg.setDisplaySize(9, 12);
        if (isBack) thighImg.setTint(0xb8c2d1);
        hip.addAt(thighImg, 0);

        const shinImg = this.scene.add.image(0, 0, `mc_shin_${suffix}_${c.id}`);
        shinImg.setOrigin(0.5, 0);
        shinImg.setDisplaySize(9, 13);
        if (isBack) shinImg.setTint(0xb8c2d1);
        knee.add(shinImg);
        return;
      }

      const pantCol = isBack ? darken(c.secondaryColor, 22) : c.secondaryColor;
      const shoeCol = isCat ? 0xf5f5f4 : c.outfitStyle === 'martial' ? c.skinColor : 0xf8fafc;

      const thighG = this.scene.add.graphics();
      thighG.lineStyle(2.2, 0x0f172a, 1);
      thighG.fillStyle(pantCol, 1);
      thighG.fillRoundedRect(-4, 0, 8, 12, 3.5);
      thighG.strokeRoundedRect(-4, 0, 8, 12, 3.5);
      hip.addAt(thighG, 0);

      const shinG = this.scene.add.graphics();
      shinG.lineStyle(2.2, 0x0f172a, 1);
      shinG.fillStyle(pantCol, 1);
      shinG.fillRoundedRect(-3.5, 0, 7, 10, 3);
      shinG.strokeRoundedRect(-3.5, 0, 7, 10, 3);

      // Detailed Sneaker / Boot ending precisely at y=13 (+10 hip + 11 knee + 13 = +34 ground!)
      shinG.fillStyle(shoeCol, 1);
      shinG.fillRoundedRect(-4, 7, 14, 6.5, 3);
      shinG.strokeRoundedRect(-4, 7, 14, 6.5, 3);
      shinG.fillStyle(c.accentColor, 1);
      shinG.fillRect(-2, 10.5, 10, 2.2);
      knee.add(shinG);
    };

    buildLegParts(this.backHip, this.backKnee, true);
    buildLegParts(this.frontHip, this.frontKnee, false);

    // Helper: 2-segment Humanoid Arm (Upper Arm + Forearm + Expressive Fist)
    const buildArmParts = (
      shoulder: Phaser.GameObjects.Container,
      elbow: Phaser.GameObjects.Container,
      isBack: boolean
    ) => {
      if (hasMcSkinParts) {
        const suffix = isBack ? 'b' : 'f';
        const upperImg = this.scene.add.image(0, -1, `mc_uarm_${suffix}_${c.id}`);
        upperImg.setOrigin(0.5, 0);
        upperImg.setDisplaySize(8, 12);
        if (isBack) upperImg.setTint(0xb8c2d1);
        shoulder.addAt(upperImg, 0);

        const lowerImg = this.scene.add.image(0, 0, `mc_larm_${suffix}_${c.id}`);
        lowerImg.setOrigin(0.5, 0);
        lowerImg.setDisplaySize(8, 12);
        if (isBack) lowerImg.setTint(0xb8c2d1);
        elbow.add(lowerImg);
        return;
      }

      const sleeveCol = isBack ? darken(c.primaryColor, 22) : c.primaryColor;
      const skinCol = isCat ? 0xd6d3d1 : c.skinColor;
      const isShortSleeve = c.outfitStyle === 'martial' || c.outfitStyle === 'casual';

      const upperG = this.scene.add.graphics();
      upperG.lineStyle(2, 0x0f172a, 1);
      upperG.fillStyle(sleeveCol, 1);
      upperG.fillRoundedRect(-3.5, -1, 7, 11, 3.5);
      upperG.strokeRoundedRect(-3.5, -1, 7, 11, 3.5);
      shoulder.addAt(upperG, 0);

      const foreG = this.scene.add.graphics();
      foreG.lineStyle(2, 0x0f172a, 1);
      foreG.fillStyle(isShortSleeve ? skinCol : sleeveCol, 1);
      foreG.fillRoundedRect(-3, 0, 6, 9, 3);
      foreG.strokeRoundedRect(-3, 0, 6, 9, 3);
      // Martial glove / cartoon hand
      foreG.fillStyle(c.outfitStyle === 'martial' ? c.accentColor : skinCol, 1);
      foreG.fillCircle(0.5, 10.5, 4.5);
      foreG.strokeCircle(0.5, 10.5, 4.5);
      elbow.add(foreG);
    };

    buildArmParts(this.backShoulder, this.backElbow, true);
    buildArmParts(this.frontShoulder, this.frontElbow, false);

    // Sculpted Humanoid Torso + Neck + Outfit Details (or Authentic Minecraft Torso Sprite)
    if (hasMcSkinParts) {
      const mcTorso = this.scene.add.image(0, 0, `mc_torso_${c.id}`);
      mcTorso.setDisplaySize(22, 24);
      this.torsoGroup.add(mcTorso);
    } else {
      const torsoG = this.scene.add.graphics();
      torsoG.lineStyle(2.2, 0x0f172a, 1);
      // Neck
      torsoG.fillStyle(c.skinColor, 1);
      torsoG.fillRect(-4, -17, 8, 7);
      torsoG.strokeRect(-4, -17, 8, 7);

      // Athletic chest & waist taper
      torsoG.fillStyle(c.primaryColor, 1);
      torsoG.beginPath();
      if (c.outfitStyle === 'traditional') {
        // Flowing thobe/jalabiya silhouette
        torsoG.moveTo(-11, -11);
        torsoG.lineTo(11, -11);
        torsoG.lineTo(13, 14);
        torsoG.lineTo(-13, 14);
      } else {
        torsoG.moveTo(-12, -11);
        torsoG.lineTo(12, -11);
        torsoG.lineTo(9.5, 10);
        torsoG.lineTo(-9.5, 10);
      }
      torsoG.closePath();
      torsoG.fillPath();
      torsoG.strokePath();

      // Outfit Flair
      if (c.outfitStyle === 'martial') {
        // Gi V-collar + dark martial belt
        torsoG.lineStyle(2, 0x0f172a, 1);
        torsoG.beginPath();
        torsoG.moveTo(-6, -11);
        torsoG.lineTo(0, -1);
        torsoG.lineTo(6, -11);
        torsoG.strokePath();
        torsoG.fillStyle(0x0f172a, 1);
        torsoG.fillRect(-10, 5, 20, 4.5);
      } else if (c.outfitStyle === 'onesie') {
        torsoG.fillStyle(c.accentColor, 1);
        torsoG.fillEllipse(0, 1, 13, 15);
      } else if (c.outfitStyle === 'hijab') {
        torsoG.fillStyle(0xf5d0b5, 0.9);
        torsoG.fillEllipse(0, -8, 16, 9);
      } else {
        // Specular shirt highlight & adventure belt buckle
        torsoG.fillStyle(0xffffff, 0.22);
        torsoG.fillRoundedRect(-8, -9, 11, 5, 2.5);
        torsoG.fillStyle(c.secondaryColor, 1);
        torsoG.fillRect(-10, 6, 20, 4.5);
        torsoG.fillStyle(c.accentColor, 1);
        torsoG.fillRoundedRect(-3.5, 5.5, 7, 5.5, 2);
      }
      this.torsoGroup.add(torsoG);
    }

    // Tail rotor (Cat or Onesie flair)
    const tailG = this.scene.add.graphics();
    tailG.lineStyle(2.2, 0x0f172a, 1);
    tailG.fillStyle(isCat ? 0xa8a29e : c.accentColor, 1);
    tailG.fillRoundedRect(-17, -3, 18, 6.5, 3);
    tailG.strokeRoundedRect(-17, -3, 18, 6.5, 3);
    this.tailRotor.add(tailG);
    this.tailRotor.setVisible(isCat);

    // Orientation-Corrected Portrait Head (Square Pixelated for Minecraft Skins)
    const headKey = `head_${c.id}`;
    if (this.scene.textures.exists(headKey)) {
      const faceImg = this.scene.add.image(0, 0, headKey);
      faceImg.setDisplaySize(c.isMinecraftSkin ? 38 : 46, c.isMinecraftSkin ? 38 : 46);
      this.headGroup.add(faceImg);
      if (c.isMinecraftSkin && !hasMcSkinParts) {
        ensureCharacterHeadTexture(this.scene, c, () => {
          if (this.scene && this.scene.sys && this.scene.sys.isActive() && this.charDef.id === c.id) {
            this.rebuildVisualParts();
          }
        });
      }
    } else {
      const hg = this.scene.add.graphics();
      hg.lineStyle(2.8, 0x0f172a, 1);
      hg.fillStyle(c.skinColor, 1);
      if (c.isMinecraftSkin) {
        hg.fillRect(-18, -18, 36, 36);
        hg.strokeRect(-18, -18, 36, 36);
      } else {
        hg.fillCircle(0, 0, 20);
        hg.strokeCircle(0, 0, 20);
      }
      this.headGroup.add(hg);
      ensureCharacterHeadTexture(this.scene, c, () => {
        if (this.scene && this.scene.sys && this.scene.sys.isActive() && this.charDef.id === c.id) {
          this.rebuildVisualParts();
        }
      });
    }
  }

  public updateAnimation(
    dt: number,
    state: CharacterAnimState,
    speedRatio: number,
    grounded: boolean,
    abilityActive: boolean
  ): void {
    this.idlePhase += dt * 4.2;

    if (state !== this.prevState) {
      if (state === 'land') this.triggerLandSquash();
      else if (state === 'jump') this.triggerJumpStretch();
      this.prevState = state;
    }

    this.squashX = Phaser.Math.Linear(this.squashX, 1, Math.min(1, dt * 14));
    this.squashY = Phaser.Math.Linear(this.squashY, 1, Math.min(1, dt * 14));
    this.bodyRoot.setScale(this.facing * this.squashX, this.squashY);

    let rootY = 0;
    let rootRot = 0;
    let torsoTilt = 0;

    if (state === 'walk' || state === 'run') {
      const freq = state === 'run' ? 16 : 10.5;
      this.walkPhase += dt * freq * Math.max(0.45, speedRatio);
      const s = Math.sin(this.walkPhase);
      const lift = Math.abs(Math.cos(this.walkPhase));

      // Articulated hip + knee stride
      this.frontHip.rotation = s * 0.72;
      this.backHip.rotation = -s * 0.72;
      this.frontKnee.rotation = Math.max(0, -s * 0.85) + 0.14;
      this.backKnee.rotation = Math.max(0, s * 0.85) + 0.14;

      // Articulated shoulder + bent elbow swing
      this.frontShoulder.rotation = -s * 0.68;
      this.backShoulder.rotation = s * 0.68;
      this.frontElbow.rotation = -0.55 - Math.max(0, s * 0.35);
      this.backElbow.rotation = -0.55 - Math.max(0, -s * 0.35);

      rootY = -lift * 3.2;
      torsoTilt = state === 'run' ? 0.15 : 0.06;
      this.headGroup.y = -24 - lift * 2;
      this.headGroup.rotation = Math.sin(this.walkPhase * 0.5) * 0.04;
    } else if (state === 'slide') {
      // Dynamic baseball-style crouch slide: drops torso low, kicks legs forward, leans back!
      rootY = 14;
      torsoTilt = -0.82;
      this.frontHip.rotation = -1.42;
      this.frontKnee.rotation = 0.15;
      this.backHip.rotation = -1.15;
      this.backKnee.rotation = 0.55;
      this.frontShoulder.rotation = 0.95;
      this.frontElbow.rotation = -0.35;
      this.backShoulder.rotation = -0.75;
      this.backElbow.rotation = -0.5;
      this.headGroup.y = -13;
      this.headGroup.rotation = -0.22;
    } else if (state === 'jump') {
      this.frontHip.rotation = -0.52;
      this.frontKnee.rotation = 0.75;
      this.backHip.rotation = 0.35;
      this.backKnee.rotation = 0.4;
      this.frontShoulder.rotation = -1.35;
      this.frontElbow.rotation = -0.45;
      this.backShoulder.rotation = -1.0;
      this.backElbow.rotation = -0.5;
      this.headGroup.y = -25;
      this.headGroup.rotation = -0.06;
      torsoTilt = -0.05;
    } else if (state === 'fall') {
      const flail = Math.sin(this.idlePhase * 3.2) * 0.22;
      this.frontHip.rotation = 0.22 + flail;
      this.frontKnee.rotation = 0.35;
      this.backHip.rotation = -0.25 - flail;
      this.backKnee.rotation = 0.25;
      this.frontShoulder.rotation = -2.1 + flail;
      this.frontElbow.rotation = -0.25;
      this.backShoulder.rotation = -1.85 - flail;
      this.backElbow.rotation = -0.25;
      this.headGroup.y = -23;
      this.headGroup.rotation = 0.08;
      torsoTilt = 0.08;
    } else if (state === 'death') {
      rootRot = (this.idlePhase * 3.4) % (Math.PI * 2);
      this.frontShoulder.rotation = -2.4;
      this.backShoulder.rotation = -2.4;
      this.frontHip.rotation = 0.4;
      this.backHip.rotation = -0.4;
    } else if (state === 'victory') {
      const hop = Math.abs(Math.sin(this.idlePhase * 2));
      rootY = -hop * 14;
      this.frontShoulder.rotation = -2.5 + Math.sin(this.idlePhase * 4) * 0.3;
      this.frontElbow.rotation = -0.3;
      this.backShoulder.rotation = -2.5 - Math.sin(this.idlePhase * 4) * 0.3;
      this.backElbow.rotation = -0.3;
      this.frontHip.rotation = hop * 0.25;
      this.frontKnee.rotation = hop * 0.35;
      this.backHip.rotation = -hop * 0.2;
      this.headGroup.y = -25 - hop * 2;
    } else if (state === 'ability') {
      if (this.charDef.ability === 'tpose_levitation_spin') {
        this.tailRotor.setVisible(true);
        this.tailRotor.rotation += dt * 30;
        this.frontShoulder.rotation = -1.55;
        this.backShoulder.rotation = 1.55;
        this.frontElbow.rotation = 0;
        this.backElbow.rotation = 0;
      } else {
        torsoTilt = 0.22;
        this.frontShoulder.rotation = -1.45;
        this.frontElbow.rotation = -0.15;
        this.backShoulder.rotation = 0.7;
        this.backElbow.rotation = -0.7;
        this.frontHip.rotation = -0.3;
        this.frontKnee.rotation = 0.35;
        this.backHip.rotation = 0.4;
        this.backKnee.rotation = 0.2;
      }
      this.headGroup.y = -24;
    } else {
      const breathe = Math.sin(this.idlePhase);
      this.frontHip.rotation = Phaser.Math.Linear(this.frontHip.rotation, 0.04, dt * 10);
      this.backHip.rotation = Phaser.Math.Linear(this.backHip.rotation, -0.04, dt * 10);
      this.frontKnee.rotation = Phaser.Math.Linear(this.frontKnee.rotation, 0.06, dt * 10);
      this.backKnee.rotation = Phaser.Math.Linear(this.backKnee.rotation, 0.06, dt * 10);
      this.frontShoulder.rotation = breathe * 0.1;
      this.backShoulder.rotation = -breathe * 0.1;
      this.frontElbow.rotation = -0.25;
      this.backElbow.rotation = -0.25;
      this.headGroup.y = -24 + breathe * 1.1;
      this.headGroup.rotation = breathe * 0.025;
      this.torsoGroup.y = 1 + breathe * 0.7;
    }

    if (this.charDef.outfitStyle === 'cat' && state !== 'ability') {
      this.tailRotor.setVisible(true);
      this.tailRotor.rotation = Math.sin(this.idlePhase * 1.5) * 0.25;
    } else if (this.charDef.outfitStyle !== 'cat' && !abilityActive) {
      this.tailRotor.setVisible(false);
    }

    this.bodyRoot.y = rootY;
    this.bodyRoot.rotation = rootRot;
    this.torsoGroup.rotation = torsoTilt;

    this.shadowEl.setVisible(grounded || state === 'idle' || state === 'victory');
    this.shadowEl.setScale(grounded ? 1 : 0.7, 1);

    if (abilityActive) {
      this.auraRing.setVisible(true);
      this.auraRing.clear();
      const pulse = 1 + Math.sin(this.idlePhase * 3.5) * 0.08;
      if (
        this.charDef.ability === 'pou_elastic_smash' ||
        this.charDef.ability === 'chubby_gravity_bounce'
      ) {
        this.auraRing.fillStyle(0xf472b6, 0.25);
        this.auraRing.fillCircle(0, -4, 44 * pulse);
        this.auraRing.lineStyle(3.5, 0xfdf2f8, 0.92);
        this.auraRing.strokeCircle(0, -4, 44 * pulse);
        this.auraRing.lineStyle(2, 0x38bdf8, 0.8);
        this.auraRing.strokeCircle(0, -4, 38 * pulse);
      } else {
        this.auraRing.lineStyle(3, this.charDef.accentColor, 0.9);
        this.auraRing.strokeCircle(0, -4, 38 * pulse);
        this.auraRing.fillStyle(this.charDef.accentColor, 0.14);
        this.auraRing.fillCircle(0, -4, 38 * pulse);
      }
    } else {
      this.auraRing.setVisible(false);
    }
  }
}
