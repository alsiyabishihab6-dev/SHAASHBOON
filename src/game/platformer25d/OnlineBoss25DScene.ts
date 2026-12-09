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
import { getGraphicsPreset } from '../systems/graphicsConfig';
import {
  CharacterAnimState,
  CharacterDef,
  GameSettings,
  HudSnapshot,
  OnlineArenaPlayerState,
  OnlineGameMode,
  OnlineRoomStatePayload,
  WorldBiome,
} from '../types';
import { WORLD_THEMES, WorldTheme2D } from '../worlds/worldThemes';
import {
  AssetTracker25D,
  buildPlatform3D,
  makeBrickTexture,
  makeSkyBackdropTexture,
  PLAYER_HALF_H_PX,
  PLAYER_HALF_W_PX,
  pxTo3dX,
  pxTo3dY,
  WORLD_SCALE,
} from './Shaashboon25DAssets';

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
  onFireShot: (shot: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    color: number;
  }) => void;
  onMeleeHit: (targetId: string, damage: number) => void;
}

const ARENA_FLOOR_Y = 580;
const ARENA_W = 1280;
const GRAVITY_PX = 1350;

export class OnlineBoss25DScene implements AssetTracker25D {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private localUid: string;
  private mode: OnlineGameMode;
  private biome: WorldBiome;
  private bossNameAr: string;
  private theme: WorldTheme2D;
  private charDef: CharacterDef;
  private settings: GameSettings;
  private callbacks: OnlineBossSceneCallbacks;

  private localRig!: RobloxRig3D;
  private bossGroup: THREE.Group | null = null;
  private bossCrown: THREE.Mesh | null = null;
  private remotePeers = new Map<
    string,
    {
      rig: RobloxRig3D;
      x: number;
      y: number;
      targetX: number;
      targetY: number;
      vx: number;
      vy: number;
      facing: 1 | -1;
      animState: CharacterAnimState;
      hp: number;
      team: 'red' | 'blue' | 'coop';
      charId: string;
      ringMat: THREE.MeshBasicMaterial;
      ringMesh: THREE.Mesh;
    }
  >();

  private bossProjMeshes = new Map<number, THREE.Mesh>();
  private playerProjMeshes = new Map<number, THREE.Mesh>();
  private latestState: OnlineRoomStatePayload | null = null;
  private lastRoundGen = -1;

  private playerX = 220;
  private playerY = ARENA_FLOOR_Y - 36;
  private playerVx = 0;
  private playerVy = 0;
  private playerFacing: 1 | -1 = 1;
  private grounded = false;
  private jumpsRemaining = 2;
  private isSliding = false;
  private slideTimer = 0;
  private invulnTimer = 0;
  private abilityCooldown = 0;
  private abilityActive = 0;
  private localHp = 100;
  private localMaxHp = 100;

  private keys = new Set<string>();
  private touchHoriz = 0;
  private touchSlide = false;
  private stateSendAccum = 0;
  private hudEmitAccum = 0;

  private arenaPlatforms: { x: number; y: number; w: number; h: number }[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private envRT: THREE.WebGLRenderTarget | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private disposed = false;

  constructor(opts: {
    renderer: THREE.WebGLRenderer;
    aspect: number;
    localUid: string;
    characterId: string;
    mode: OnlineGameMode;
    biome: WorldBiome;
    bossNameAr: string;
    settings: GameSettings;
    isSoftwareGl: boolean;
    callbacks: OnlineBossSceneCallbacks;
  }) {
    this.localUid = opts.localUid;
    this.mode = opts.mode;
    this.biome = opts.biome;
    this.bossNameAr = opts.bossNameAr;
    this.theme = WORLD_THEMES[this.biome];
    this.charDef = getCharacterById(opts.characterId);
    this.settings = opts.settings;
    this.callbacks = opts.callbacks;
    this.localMaxHp = opts.mode === 'coop_boss' ? 5 : 100;
    this.localHp = this.localMaxHp;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.skyTop);
    this.scene.fog = new THREE.FogExp2(this.theme.skyBottom, 0.008);

    this.camera = new THREE.PerspectiveCamera(42, opts.aspect, 0.5, 160);
    this.camera.position.set(pxTo3dX(ARENA_W / 2), pxTo3dY(ARENA_FLOOR_Y - 190), 21.5);
    this.camera.lookAt(pxTo3dX(ARENA_W / 2), pxTo3dY(ARENA_FLOOR_Y - 165), 0);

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
        // fallback lighting
      }
    }

    this.scene.add(new THREE.HemisphereLight(0xf8fafc, this.theme.soilDark, 1.0));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.85);
    sun.position.set(14, 16, 16);
    if (opts.renderer.shadowMap.enabled && preset.shadowEnabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      sun.shadow.bias = -0.0005;
    }
    this.scene.add(sun);

    this.buildArena();
    this.rebuildLocalHero(opts.characterId);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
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

  private buildArena(): void {
    const skyTex = this.trackTex(makeSkyBackdropTexture(this.theme.skyTop, this.theme.skyBottom));
    const skyMat = this.trackMat(new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false }));
    const skyMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(80, 48)), skyMat);
    skyMesh.position.set(pxTo3dX(ARENA_W / 2), -6, -34);
    this.scene.add(skyMesh);

    const brickTex = this.trackTex(makeBrickTexture(this.theme.soilLight, this.theme.soilDark));
    const floorDef = {
      id: 'arena_floor',
      x: 0,
      y: ARENA_FLOOR_Y,
      w: ARENA_W,
      h: 180,
      kind: 'ground' as const,
    };
    const platDefs = [
      floorDef,
      { id: 'ap1', x: 180, y: 440, w: 220, h: 28, kind: 'ledge' as const, oneWay: true },
      { id: 'ap2', x: 520, y: 360, w: 240, h: 28, kind: 'ledge' as const, oneWay: true },
      { id: 'ap3', x: 880, y: 440, w: 220, h: 28, kind: 'ledge' as const, oneWay: true },
    ];
    for (const p of platDefs) {
      this.scene.add(buildPlatform3D(p, this.theme, this, brickTex));
      this.arenaPlatforms.push({ x: p.x, y: p.y, w: p.w, h: p.h });
    }

    if (this.mode === 'coop_boss') {
      this.bossGroup = new THREE.Group();
      const bodyMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        })
      );
      const eyeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      const crownMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xca8a04,
          emissiveIntensity: 0.55,
          metalness: 0.8,
        })
      );
      const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.1, 2.7, 1.8)), bodyMat);
      body.position.y = 1.35;
      body.castShadow = true;
      const eL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.36, 0.28, 0.14)), eyeMat);
      eL.position.set(-0.45, 1.95, 0.92);
      const eR = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.36, 0.28, 0.14)), eyeMat);
      eR.position.set(0.45, 1.95, 0.92);
      this.bossCrown = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.75, 0.85, 5)), crownMat);
      this.bossCrown.position.y = 3.1;
      this.bossGroup.add(body, eL, eR, this.bossCrown);
      this.bossGroup.position.set(pxTo3dX(960), pxTo3dY(ARENA_FLOOR_Y), 0);
      this.scene.add(this.bossGroup);
    }
  }

  private rebuildLocalHero(charId: string): void {
    this.charDef = getCharacterById(charId);
    if (this.localRig) {
      this.scene.remove(this.localRig.root);
      this.localRig.dispose();
    }
    this.localRig = buildRobloxCharacterRig3D(this.charDef, false, 'knife', '#facc15');
    this.localRig.root.scale.setScalar(0.68);
    this.scene.add(this.localRig.root);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') this.triggerJump();
    else if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'ShiftLeft') this.triggerAbility();
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.setTouchSlide(true);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.setTouchSlide(false);
  };

  public setSelectedCharacter(characterId: string): void {
    if (this.charDef.id === characterId) return;
    this.rebuildLocalHero(characterId);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public setTouchHorizontal(dir: number): void {
    this.touchHoriz = Math.max(-1, Math.min(1, dir));
  }

  public setTouchSlide(down: boolean): void {
    this.touchSlide = down;
    if (down && !this.isSliding) {
      this.isSliding = true;
      this.slideTimer = 0.42;
      soundEngine.playSlide();
    }
  }

  public triggerJump(): void {
    if (this.localHp <= 0 || this.jumpsRemaining <= 0) return;
    this.playerVy = (this.jumpsRemaining === 2 ? -570 : -520) * this.charDef.jumpMultiplier;
    this.jumpsRemaining--;
    this.isSliding = false;
    soundEngine.playJump(this.charDef.voiceProfile);
  }

  public triggerAbility(): void {
    if (this.localHp <= 0 || this.abilityCooldown > 0) return;
    this.abilityCooldown = Math.max(0.45, this.charDef.cooldownSec * 0.65);
    this.abilityActive = 0.55;
    soundEngine.playAbility(this.charDef.voiceProfile);

    this.callbacks.onFireShot({
      x: this.playerX + this.playerFacing * 28,
      y: this.playerY - 8,
      vx: this.playerFacing * 680,
      vy: 0,
      damage: 18,
      color: this.charDef.accentColor,
    });

    if (this.mode === 'coop_boss' && this.latestState) {
      if (Math.hypot(this.playerX - this.latestState.bossX, this.playerY - (this.latestState.bossY - 60)) < 160) {
        this.callbacks.onAttackBoss(65);
      }
    } else if (this.latestState) {
      const me = this.latestState.players.find((p) => p.id === this.localUid);
      for (const pl of this.latestState.players) {
        if (pl.id === this.localUid || (me && pl.team === me.team) || pl.hp <= 0) continue;
        if (Math.hypot(this.playerX - pl.x, this.playerY - pl.y) < 120) {
          this.callbacks.onMeleeHit(pl.id, 18);
          break;
        }
      }
    }
  }

  public applyServerRoomState(state: OnlineRoomStatePayload): void {
    this.latestState = state;
    if (state.roundGeneration !== undefined && state.roundGeneration !== this.lastRoundGen) {
      this.lastRoundGen = state.roundGeneration;
      const me = state.players.find((p) => p.id === this.localUid);
      if (me) {
        this.playerX = me.x;
        this.playerY = me.y;
        this.playerVx = 0;
        this.playerVy = 0;
        this.localHp = me.hp;
        this.localMaxHp = me.maxHp;
      }
    }

    const me = state.players.find((p) => p.id === this.localUid);
    if (me) {
      this.localHp = me.hp;
      this.localMaxHp = me.maxHp;
    }

    const activePeerIds = new Set<string>();
    for (const pl of state.players) {
      if (pl.id === this.localUid) continue;
      activePeerIds.add(pl.id);
      let entry = this.remotePeers.get(pl.id);
      if (!entry || entry.charId !== pl.characterId) {
        if (entry) {
          this.scene.remove(entry.rig.root);
          this.scene.remove(entry.ringMesh);
          entry.rig.dispose();
        }
        const rig = buildRobloxCharacterRig3D(
          getCharacterById(pl.characterId),
          pl.team === 'red',
          'knife',
          '#facc15'
        );
        rig.root.scale.setScalar(0.68);
        const ringColor = pl.team === 'red' ? 0xf43f5e : 0x38bdf8;
        const ringMat = this.trackMat(
          new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide })
        );
        const ringMesh = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.45, 0.58, 18)), ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        this.scene.add(rig.root, ringMesh);
        entry = {
          rig,
          x: pl.x,
          y: pl.y,
          targetX: pl.x,
          targetY: pl.y,
          vx: pl.vx ?? 0,
          vy: pl.vy ?? 0,
          facing: pl.facing,
          animState: pl.animState,
          hp: pl.hp,
          team: pl.team,
          charId: pl.characterId,
          ringMat,
          ringMesh,
        };
        this.remotePeers.set(pl.id, entry);
      }
      entry.targetX = pl.x;
      entry.targetY = pl.y;
      entry.vx = pl.vx ?? 0;
      entry.vy = pl.vy ?? 0;
      entry.facing = pl.facing;
      entry.animState = pl.animState;
      entry.hp = pl.hp;
    }
    for (const [id, entry] of this.remotePeers.entries()) {
      if (!activePeerIds.has(id)) {
        this.scene.remove(entry.rig.root);
        this.scene.remove(entry.ringMesh);
        entry.rig.dispose();
        this.remotePeers.delete(id);
      }
    }

    this.syncProjectiles(state);
  }

  private syncProjectiles(state: OnlineRoomStatePayload): void {
    const bIds = new Set<number>();
    for (const bp of state.bossProjectiles) {
      bIds.add(bp.id);
      let m = this.bossProjMeshes.get(bp.id);
      if (!m) {
        m = new THREE.Mesh(
          this.trackGeo(new THREE.SphereGeometry(0.32, 10, 8)),
          this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }))
        );
        this.scene.add(m);
        this.bossProjMeshes.set(bp.id, m);
      }
      m.position.set(pxTo3dX(bp.x), pxTo3dY(bp.y), 0);
    }
    for (const [id, m] of this.bossProjMeshes.entries()) {
      if (!bIds.has(id)) {
        this.scene.remove(m);
        this.bossProjMeshes.delete(id);
      }
    }

    const pIds = new Set<number>();
    for (const pp of state.playerProjectiles) {
      pIds.add(pp.id);
      let m = this.playerProjMeshes.get(pp.id);
      if (!m) {
        m = new THREE.Mesh(
          this.trackGeo(new THREE.SphereGeometry(0.24, 8, 6)),
          this.trackMat(new THREE.MeshBasicMaterial({ color: pp.color }))
        );
        this.scene.add(m);
        this.playerProjMeshes.set(pp.id, m);
      }
      m.position.set(pxTo3dX(pp.x), pxTo3dY(pp.y), 0);
    }
    for (const [id, m] of this.playerProjMeshes.entries()) {
      if (!pIds.has(id)) {
        this.scene.remove(m);
        this.playerProjMeshes.delete(id);
      }
    }
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number, elapsed: number): void {
    if (this.disposed) return;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.abilityCooldown > 0) this.abilityCooldown = Math.max(0, this.abilityCooldown - dt);
    if (this.abilityActive > 0) this.abilityActive = Math.max(0, this.abilityActive - dt);

    const pad = gamepadManager.poll(this.settings.psBindings);
    if (pad.jumpJustPressed) this.triggerJump();
    if (pad.abilityJustPressed || pad.r1JustPressed) this.triggerAbility();
    if (pad.slideJustPressed) this.setTouchSlide(true);

    let horiz = this.touchHoriz;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) horiz -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) horiz += 1;
    if (Math.abs(pad.moveX) > 0.16) horiz = pad.moveX;
    horiz = Math.max(-1, Math.min(1, horiz));

    if (this.localHp > 0) {
      const targetVx = this.isSliding
        ? this.playerFacing * 470 * this.charDef.speedMultiplier
        : horiz * 330 * this.charDef.speedMultiplier;
      this.playerVx = THREE.MathUtils.damp(this.playerVx, targetVx, 16, dt);
      if (horiz > 0.12) this.playerFacing = 1;
      else if (horiz < -0.12) this.playerFacing = -1;
      if (this.isSliding) {
        this.slideTimer -= dt;
        if (this.slideTimer <= 0 && !this.touchSlide) this.isSliding = false;
      }
    } else {
      this.playerVx = 0;
    }

    const prevY = this.playerY;
    const halfW = PLAYER_HALF_W_PX;
    const halfH = this.isSliding ? 17 : PLAYER_HALF_H_PX;
    this.playerVy = Math.min(960, this.playerVy + GRAVITY_PX * dt);
    this.playerX = THREE.MathUtils.clamp(this.playerX + this.playerVx * dt, 30, ARENA_W - 30);
    this.playerY += this.playerVy * dt;

    this.grounded = false;
    for (const p of this.arenaPlatforms) {
      if (this.playerX + halfW <= p.x || this.playerX - halfW >= p.x + p.w) continue;
      if (this.playerVy >= 0 && prevY + halfH <= p.y + 14 && this.playerY + halfH >= p.y) {
        this.playerY = p.y - halfH;
        this.playerVy = 0;
        this.grounded = true;
        this.jumpsRemaining = 2;
      }
    }

    // Co-op Boss collision & projectile damage
    if (this.mode === 'coop_boss' && this.latestState && this.localHp > 0) {
      if (this.bossGroup) {
        this.bossGroup.position.set(
          pxTo3dX(this.latestState.bossX),
          pxTo3dY(this.latestState.bossY),
          0
        );
        this.bossGroup.rotation.y = this.latestState.bossDir === 1 ? Math.PI * 0.42 : -Math.PI * 0.42;
        if (this.bossCrown) {
          this.bossCrown.rotation.y += dt * 2.5;
        }
      }
      if (this.invulnTimer <= 0 && this.latestState.status === 'fighting') {
        const hitBoss =
          Math.abs(this.playerX - this.latestState.bossX) < 58 &&
          Math.abs(this.playerY - (this.latestState.bossY - 60)) < 75;
        const hitFireball = this.latestState.bossProjectiles.some(
          (bp) => Math.hypot(this.playerX - bp.x, this.playerY - bp.y) < 32
        );
        if (hitBoss || hitFireball) {
          this.invulnTimer = 1.1;
          this.playerVy = -320;
          soundEngine.playHurt(this.charDef.voiceProfile);
          this.callbacks.onPlayerHurt(1);
        }
      }
    }

    // Update Local Hero Rig
    const animState: CharacterAnimState =
      this.localHp <= 0
        ? 'death'
        : this.abilityActive > 0
        ? 'ability'
        : this.isSliding
        ? 'slide'
        : !this.grounded
        ? this.playerVy < 0
          ? 'jump'
          : 'fall'
        : Math.abs(this.playerVx) > 25
        ? 'run'
        : 'idle';

    this.localRig.root.visible = true;
    this.localRig.root.position.set(
      pxTo3dX(this.playerX),
      pxTo3dY(this.playerY + (this.isSliding ? 17 : PLAYER_HALF_H_PX)),
      0
    );
    this.localRig.root.rotation.y = THREE.MathUtils.damp(
      this.localRig.root.rotation.y,
      this.playerFacing === 1 ? Math.PI * 0.42 : -Math.PI * 0.42,
      16,
      dt
    );
    animateRobloxRig3D(
      this.localRig,
      dt,
      Math.abs(this.playerVx) * WORLD_SCALE,
      false,
      'none',
      this.isSliding,
      0,
      this.localHp <= 0
    );

    // Update Remote Players
    for (const peer of this.remotePeers.values()) {
      peer.x = THREE.MathUtils.damp(peer.x, peer.targetX, 14, dt);
      peer.y = THREE.MathUtils.damp(peer.y, peer.targetY, 14, dt);
      peer.rig.root.visible = peer.hp > 0 || peer.animState === 'death';
      peer.ringMesh.visible = peer.hp > 0;
      peer.rig.root.position.set(pxTo3dX(peer.x), pxTo3dY(peer.y + PLAYER_HALF_H_PX), 0.12);
      peer.rig.root.rotation.y = THREE.MathUtils.damp(
        peer.rig.root.rotation.y,
        peer.facing === 1 ? Math.PI * 0.42 : -Math.PI * 0.42,
        14,
        dt
      );
      peer.ringMesh.position.set(pxTo3dX(peer.x), pxTo3dY(peer.y + PLAYER_HALF_H_PX) + 0.04, 0.12);
      animateRobloxRig3D(
        peer.rig,
        dt,
        Math.abs(peer.vx) * WORLD_SCALE,
        false,
        'none',
        peer.animState === 'slide',
        0,
        peer.hp <= 0 || peer.animState === 'death'
      );
    }

    // Smoothly send state & update HUD
    this.stateSendAccum += dt;
    if (this.stateSendAccum >= 0.05) {
      this.stateSendAccum = 0;
      this.callbacks.onPlayerStateUpdate({
        x: Math.round(this.playerX * 10) / 10,
        y: Math.round(this.playerY * 10) / 10,
        vx: Math.round(this.playerVx),
        vy: Math.round(this.playerVy),
        facing: this.playerFacing,
        animState,
      });
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.callbacks.onHudUpdate({
        levelId: 0,
        levelNameAr: this.bossNameAr,
        world: this.biome,
        hearts: this.localHp,
        maxHearts: this.localMaxHp,
        coinsCollected: 0,
        totalLevelCoins: 1,
        secretsFound: 0,
        totalSecrets: 0,
        elapsedSec: Math.round(elapsed),
        abilityCooldownRatio: this.abilityCooldown / Math.max(0.4, this.charDef.cooldownSec * 0.65),
        abilityActive: this.abilityActive > 0,
        checkpointIndex: 0,
        totalCheckpoints: 0,
        distanceProgress: this.latestState
          ? Math.max(0, 1 - this.latestState.bossHp / Math.max(1, this.latestState.bossMaxHp))
          : 0,
        animState,
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.localRig?.dispose();
    for (const p of this.remotePeers.values()) p.rig.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.envRT?.dispose();
    this.pmrem?.dispose();
  }
}
