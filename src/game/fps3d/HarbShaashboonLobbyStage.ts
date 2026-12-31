import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTERS, getCharacterById } from '../characters/characterRegistry';
import {
  FpsCharacterCosmetics,
  FpsDanceId,
  FpsSquadSlot,
  FpsWeaponId,
  GameSettings,
} from '../types';
import {
  animateRobloxRig3D,
  buildRobloxCharacterRig3D,
  isSpinningDance,
  RobloxRig3D,
} from './robloxRig3d';

export type LobbyBgId = 'neon_stage' | 'desert_base' | 'cyber_blue' | 'crimson_night';

export const LOBBY_BACKDROPS: Array<{
  id: LobbyBgId;
  nameAr: string;
  bgHex: number;
  accentHex: number;
  floorHex: number;
  bannerColor: string;
}> = [
  {
    id: 'neon_stage',
    nameAr: 'مسرح النيون الأحمر',
    bgHex: 0x0b0509,
    accentHex: 0xf43f5e,
    floorHex: 0x161219,
    bannerColor: '#e11d48',
  },
  {
    id: 'cyber_blue',
    nameAr: 'القاعدة الزرقاء السايبيرية',
    bgHex: 0x06101f,
    accentHex: 0x38bdf8,
    floorHex: 0x0e1a2e,
    bannerColor: '#0284c7',
  },
  {
    id: 'desert_base',
    nameAr: 'معسكر الصحراء التكتيكي',
    bgHex: 0x1c140c,
    accentHex: 0xf59e0b,
    floorHex: 0x2c2013,
    bannerColor: '#d97706',
  },
  {
    id: 'crimson_night',
    nameAr: 'ساحة المجد الذهبية',
    bgHex: 0x120d05,
    accentHex: 0xfacc15,
    floorHex: 0x1e180c,
    bannerColor: '#ca8a04',
  },
];

const PEDESTAL_LAYOUT: ReadonlyArray<{
  slotIndex: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  defaultYaw: number;
}> = [
  { slotIndex: 0, x: -0.52, y: 0.0, z: 0.62, radius: 1.0, defaultYaw: 0.18 },
  { slotIndex: 1, x: -1.78, y: 0.04, z: -0.45, radius: 0.84, defaultYaw: 0.28 },
  { slotIndex: 2, x: 0.74, y: 0.02, z: 0.05, radius: 0.84, defaultYaw: -0.18 },
  { slotIndex: 3, x: 1.88, y: 0.08, z: -0.78, radius: 0.84, defaultYaw: -0.32 },
];

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_DEBUG_RENDERER_INFO');
    const str = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    return /SwiftShader|llvmpipe|Software/i.test(str);
  } catch {
    return true;
  }
}

function makeLobbyScreenTexture(bannerColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 512, 256);

    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, bannerColor);
    grad.addColorStop(0.5, '#09090b');
    grad.addColorStop(1, bannerColor);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 72px sans-serif';
    ctx.fillText('SHAASHBOON', 256, 128);

    ctx.fillStyle = '#fde047';
    ctx.font = '900 32px sans-serif';
    ctx.fillText('حرب شعشبون 3D', 256, 186);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFriendPromptTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 192);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(18, 22, 476, 148, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.textAlign = 'center';
    ctx.font = '900 42px sans-serif';
    ctx.fillText('إضافة صديق +', 256, 98);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 23px sans-serif';
    ctx.fillText('اضغط لدعوة عضو للفرقة', 256, 142);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeMemberBadgeTexture(
  username: string,
  ready: boolean,
  isLeader: boolean
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 144);
    ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
    ctx.strokeStyle = isLeader ? '#facc15' : ready ? '#10b981' : '#f59e0b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(18, 16, 476, 112, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 34px sans-serif';
    ctx.fillText(`@${username.slice(0, 16)}`, 256, 66);

    ctx.fillStyle = isLeader ? '#fde047' : ready ? '#34d399' : '#fbbf24';
    ctx.font = '800 24px sans-serif';
    ctx.fillText(isLeader ? 'قائد الفرقة' : ready ? 'جاهز للقتال ✓' : 'يجهز عتاده...', 256, 108);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface PedestalRuntime {
  slotIndex: number;
  baseY: number;
  x: number;
  z: number;
  defaultYaw: number;
  ringMesh: THREE.Mesh;
  hitbox?: THREE.Mesh;
  promptSprite?: THREE.Sprite;
  rig: RobloxRig3D | null;
  rigDance: FpsDanceId;
  rigDanceStartedAtMs?: number;
  rigWeaponId: FpsWeaponId;
  badgeSprite: THREE.Sprite | null;
  badgeTex: THREE.CanvasTexture | null;
  badgeMat: THREE.SpriteMaterial | null;
  signature: string;
}

export class HarbShaashboonLobbyStage {
  private mountEl: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGen: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private heroRig!: RobloxRig3D;
  private pedestals: PedestalRuntime[] = [];
  private friendLabelTex: THREE.CanvasTexture | null = null;
  private floorMesh!: THREE.Mesh;
  private backWallMesh!: THREE.Mesh;
  private accentPillars: THREE.Mesh[] = [];
  private spotLight!: THREE.SpotLight;
  private backWallTex: THREE.CanvasTexture | null = null;

  private characterId: string;
  private weaponId: FpsWeaponId;
  private skinHex: string;
  private danceId: FpsDanceId;
  private danceStartedAtMs = Date.now();
  private bgId: LobbyBgId;
  private cosmetics?: FpsCharacterCosmetics;
  private onFriendPedestalClick?: (slotIndex: number) => void;

  private yawOffset = 0.18;
  private dragging = false;
  private lastDragX = 0;
  private pointerDownClientX = 0;
  private pointerDownClientY = 0;

  private disposed = false;
  private rafId = 0;
  private timeoutId = 0;
  private lastFrameMs = performance.now();

  private geometriesToDispose: THREE.BufferGeometry[] = [];
  private materialsToDispose: THREE.Material[] = [];

  constructor(opts: {
    mountEl: HTMLElement;
    characterId: string;
    weaponId: FpsWeaponId;
    skinHex: string;
    danceId: FpsDanceId;
    bgId: LobbyBgId;
    cosmetics?: FpsCharacterCosmetics;
    settings: GameSettings;
    onFriendPedestalClick?: (slotIndex: number) => void;
  }) {
    this.mountEl = opts.mountEl;
    this.characterId = opts.characterId;
    this.weaponId = opts.weaponId;
    this.skinHex = opts.skinHex;
    this.danceId = opts.danceId;
    this.bgId = opts.bgId;
    this.cosmetics = opts.cosmetics;
    this.onFriendPedestalClick = opts.onFriendPedestalClick;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.initScene(opts.settings);
    this.buildStage();
    this.rebuildHero();
    this.applyBackdrop(this.bgId);
    this.bindEvents();

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometriesToDispose.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materialsToDispose.push(m);
    return m;
  }

  private initScene(settings: GameSettings): void {
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)
    );
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0509);
    this.scene.fog = new THREE.FogExp2(0x0b0509, 0.036);

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    this.camera.position.set(0, 1.85, 5.75);
    this.camera.lookAt(0, 1.25, 0);

    if (!this.isSoftwareGl) {
      try {
        this.pmremGen = new THREE.PMREMGenerator(this.renderer);
        const env = new RoomEnvironment();
        this.envRT = this.pmremGen.fromScene(env, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.72;
        env.dispose();
      } catch {
        // Fallback lighting still illuminates cleanly
      }
    }

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.92);
    this.scene.add(hemi);

    this.spotLight = new THREE.SpotLight(0xfff1f2, 44, 24, 0.72, 0.55, 1.15);
    this.spotLight.position.set(1.5, 6.0, 4.4);
    this.spotLight.target.position.set(0, 1.1, 0);
    if (this.renderer.shadowMap.enabled) {
      this.spotLight.castShadow = true;
    }
    this.scene.add(this.spotLight);
    this.scene.add(this.spotLight.target);

    const rimLight = new THREE.DirectionalLight(0xfacc15, 1.25);
    rimLight.position.set(-2.5, 3.6, -3.5);
    this.scene.add(rimLight);
  }

  private buildStage(): void {
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x161219, roughness: 0.35, metalness: 0.48 })
    );
    this.floorMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(38, 30)), floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    const pedestalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.65 })
    );
    const hitMat = this.trackMat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.friendLabelTex = makeFriendPromptTexture();

    for (const spec of PEDESTAL_LAYOUT) {
      const h = 0.14 + spec.y;
      const base = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(spec.radius, spec.radius + 0.15, h, 32)),
        pedestalMat
      );
      base.position.set(spec.x, h * 0.5, spec.z);
      base.receiveShadow = true;
      this.scene.add(base);

      const ringMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: spec.slotIndex === 0 ? 0xf43f5e : 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: spec.slotIndex === 0 ? 1 : 0.85,
        })
      );
      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(spec.radius + 0.01, spec.radius + 0.12, 40)),
        ringMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(spec.x, h + 0.005, spec.z);
      this.scene.add(ring);

      const runtime: PedestalRuntime = {
        slotIndex: spec.slotIndex,
        baseY: h,
        x: spec.x,
        z: spec.z,
        defaultYaw: spec.defaultYaw,
        ringMesh: ring,
        rig: null,
        rigDance: 'none',
        rigWeaponId: 'm416',
        badgeSprite: null,
        badgeTex: null,
        badgeMat: null,
        signature: '',
      };

      if (spec.slotIndex > 0) {
        const hitbox = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(spec.radius + 0.08, spec.radius + 0.08, 2.5, 16)),
          hitMat
        );
        hitbox.position.set(spec.x, h + 1.2, spec.z);
        hitbox.userData.slotIndex = spec.slotIndex;
        this.scene.add(hitbox);
        runtime.hitbox = hitbox;

        const spriteMat = this.trackMat(
          new THREE.SpriteMaterial({ map: this.friendLabelTex, transparent: true, depthWrite: false })
        );
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.set(spec.x, h + 1.25, spec.z);
        sprite.scale.set(1.48, 0.56, 1);
        sprite.userData.slotIndex = spec.slotIndex;
        this.scene.add(sprite);
        runtime.promptSprite = sprite;
      }

      this.pedestals.push(runtime);
    }

    // Huge concert / esports LED wall behind the squad
    const wallMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.backWallMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(13.5, 6.2)), wallMat);
    this.backWallMesh.position.set(0, 3.05, -5.2);
    this.scene.add(this.backWallMesh);

    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.4,
      })
    );
    for (const px of [-4.4, -3.1, 3.1, 4.4]) {
      const p = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 6.2, 0.18)), pillarMat);
      p.position.set(px, 3.0, -3.9);
      this.scene.add(p);
      this.accentPillars.push(p);
    }
  }

  private rebuildHero(): void {
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
      this.heroRig.dispose();
    }
    const ch = getCharacterById(this.characterId);
    const p0 = this.pedestals[0];
    this.heroRig = buildRobloxCharacterRig3D(ch, false, this.weaponId, this.skinHex);
    this.heroRig.root.position.set(p0?.x ?? -0.52, p0?.baseY ?? 0.14, p0?.z ?? 0.62);
    this.heroRig.root.rotation.y = this.yawOffset;
    if (this.cosmetics) {
      this.heroRig.setCosmetics(this.cosmetics);
    }
    this.scene.add(this.heroRig.root);
  }

  private clearPedestalAlly(runtime: PedestalRuntime): void {
    if (runtime.rig) {
      this.scene.remove(runtime.rig.root);
      runtime.rig.dispose();
      runtime.rig = null;
    }
    if (runtime.badgeSprite) {
      this.scene.remove(runtime.badgeSprite);
      runtime.badgeSprite = null;
    }
    runtime.badgeMat?.dispose();
    runtime.badgeMat = null;
    runtime.badgeTex?.dispose();
    runtime.badgeTex = null;
    runtime.signature = '';
  }

  public setSquadAlly(
    ally: { characterId: string; weaponId: FpsWeaponId; skinHex: string; username?: string } | null
  ): void {
    if (!ally) {
      this.setSquadMembers([]);
      return;
    }
    this.setSquadMembers([
      {
        uid: 'ally_slot_1',
        username: ally.username || 'عضو الفرقة',
        characterId: ally.characterId,
        weaponId: ally.weaponId,
        skinHex: ally.skinHex,
        dance: 'none',
        ready: true,
        isLeader: false,
        slotIndex: 1,
      },
    ]);
  }

  public setSquadMembers(slots: FpsSquadSlot[], localUid?: string): void {
    const squadMates = slots.filter((s) => (localUid ? s.uid !== localUid : s.slotIndex > 0));
    const matePedestals = this.pedestals.filter((p) => p.slotIndex > 0);

    for (let i = 0; i < matePedestals.length; i++) {
      const runtime = matePedestals[i];
      const member = squadMates[i] ?? null;

      if (!member) {
        if (runtime.rig || runtime.signature) {
          this.clearPedestalAlly(runtime);
        }
        if (runtime.promptSprite) runtime.promptSprite.visible = true;
        const rMat = runtime.ringMesh.material as THREE.MeshBasicMaterial;
        rMat.color.setHex(0x38bdf8);
        rMat.opacity = 0.8;
        continue;
      }

      if (runtime.promptSprite) runtime.promptSprite.visible = false;
      const sig = `${member.uid}|${member.characterId}|${member.weaponId}|${member.skinHex}|${member.dance}|${member.ready}|${member.isLeader}|${member.username}`;
      if (runtime.signature !== sig) {
        const needsRebuild =
          !runtime.rig ||
          !runtime.signature.startsWith(`${member.uid}|${member.characterId}|`);
        if (needsRebuild) {
          this.clearPedestalAlly(runtime);
          const ch = getCharacterById(member.characterId);
          runtime.rig = buildRobloxCharacterRig3D(ch, false, member.weaponId, member.skinHex);
          runtime.rig.root.position.set(runtime.x, runtime.baseY, runtime.z);
          runtime.rig.root.rotation.y = runtime.defaultYaw;
          this.scene.add(runtime.rig.root);
        } else if (runtime.rig && runtime.rigWeaponId !== member.weaponId) {
          runtime.rig.setHeldWeapon(member.weaponId, member.skinHex);
        }
        runtime.rigWeaponId = member.weaponId;
        runtime.rigDance = member.dance;
        runtime.rigDanceStartedAtMs = member.danceStartedAtMs;

        // Refresh floating username + ready badge
        if (runtime.badgeSprite) {
          this.scene.remove(runtime.badgeSprite);
          runtime.badgeSprite = null;
        }
        runtime.badgeMat?.dispose();
        runtime.badgeTex?.dispose();

        runtime.badgeTex = makeMemberBadgeTexture(member.username, member.ready, member.isLeader);
        runtime.badgeMat = new THREE.SpriteMaterial({
          map: runtime.badgeTex,
          transparent: true,
          depthWrite: false,
        });
        runtime.badgeSprite = new THREE.Sprite(runtime.badgeMat);
        runtime.badgeSprite.position.set(runtime.x, runtime.baseY + 2.38, runtime.z);
        runtime.badgeSprite.scale.set(1.42, 0.4, 1);
        this.scene.add(runtime.badgeSprite);

        runtime.signature = sig;
      }

      const rMat = runtime.ringMesh.material as THREE.MeshBasicMaterial;
      rMat.color.setHex(member.isLeader ? 0xfacc15 : member.ready ? 0x10b981 : 0xf59e0b);
      rMat.opacity = 1;
    }
  }

  public setCharacter(characterId: string, forceRebuild = false): void {
    if (!forceRebuild && this.characterId === characterId) return;
    this.characterId = characterId;
    this.rebuildHero();
  }

  public setWeapon(weaponId: FpsWeaponId, skinHex: string): void {
    this.weaponId = weaponId;
    this.skinHex = skinHex;
    this.heroRig?.setHeldWeapon(weaponId, skinHex);
  }

  public setDance(
    danceId: FpsDanceId,
    opts?: { syncStartedAtMs?: number; comedyMode?: boolean }
  ): void {
    const changed = this.danceId !== danceId;
    this.danceId = danceId;
    if (danceId === 'none') {
      if (this.heroRig) {
        this.heroRig.root.rotation.y = this.yawOffset;
      }
    } else if (opts?.syncStartedAtMs) {
      this.danceStartedAtMs = opts.syncStartedAtMs;
    } else if (changed) {
      this.danceStartedAtMs = Date.now();
    }
    if (danceId !== 'none' && !isSpinningDance(danceId) && this.heroRig) {
      this.heroRig.root.rotation.y = this.yawOffset;
    }
  }

  public setCosmetics(cosmetics?: FpsCharacterCosmetics): void {
    this.cosmetics = cosmetics;
    this.heroRig?.setCosmetics(cosmetics);
  }

  public applySettings(settings: GameSettings): void {
    const baseDpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, settings.graphicsQuality === 'low' ? 1 : 1.75);
    this.renderer.setPixelRatio(baseDpr * (settings.renderScale ?? 1));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphicsQuality !== 'low';
  }

  public applyBackdrop(bgId: LobbyBgId): void {
    this.bgId = bgId;
    const spec = LOBBY_BACKDROPS.find((b) => b.id === bgId) ?? LOBBY_BACKDROPS[0];
    this.scene.background = new THREE.Color(spec.bgHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(spec.bgHex);
    }
    (this.floorMesh.material as THREE.MeshStandardMaterial).color.setHex(spec.floorHex);
    const p0 = this.pedestals[0];
    if (p0) {
      (p0.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(spec.accentHex);
    }
    this.spotLight.color.setHex(spec.accentHex);
    for (const p of this.accentPillars) {
      const mat = p.material as THREE.MeshStandardMaterial;
      mat.color.setHex(spec.accentHex);
      mat.emissive.setHex(spec.accentHex);
    }

    this.backWallTex?.dispose();
    this.backWallTex = makeLobbyScreenTexture(spec.bannerColor);
    const wMat = this.backWallMesh.material as THREE.MeshBasicMaterial;
    wMat.map = this.backWallTex;
    wMat.needsUpdate = true;
  }

  private resizeObserver: ResizeObserver | null = null;

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.mountEl);
    }
    this.renderer.domElement.addEventListener('pointerdown', this.onDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer?.domElement?.removeEventListener('pointerdown', this.onDown);
    this.renderer?.domElement?.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);
    this.camera.fov = 44;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onDown = (e: PointerEvent): void => {
    this.dragging = true;
    const portrait = window.innerHeight > window.innerWidth;
    this.lastDragX = portrait ? e.clientY : e.clientX;
    this.pointerDownClientX = e.clientX;
    this.pointerDownClientY = e.clientY;
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const portrait = window.innerHeight > window.innerWidth;
    const coord = portrait ? e.clientY : e.clientX;
    const dx = coord - this.lastDragX;
    this.lastDragX = coord;
    this.yawOffset += dx * 0.012;
  };

  private onUp = (e: PointerEvent): void => {
    const moved = Math.hypot(e.clientX - this.pointerDownClientX, e.clientY - this.pointerDownClientY);
    this.dragging = false;
    if (moved < 8 && this.onFriendPedestalClick && this.renderer?.domElement) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        const rc = new THREE.Raycaster();
        rc.setFromCamera(ndc, this.camera);
        const targets: THREE.Object3D[] = [];
        for (const p of this.pedestals) {
          if (p.hitbox) targets.push(p.hitbox);
          if (p.promptSprite && p.promptSprite.visible) targets.push(p.promptSprite);
        }
        const hits = rc.intersectObjects(targets, false);
        if (hits.length > 0) {
          const slotIdx = Number(hits[0].object.userData?.slotIndex ?? 1);
          this.onFriendPedestalClick(slotIdx);
        }
      }
    }
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(fn: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
            gl.deleteSync(sync);
            this.timeoutId = window.setTimeout(fn, 18);
          } else {
            this.timeoutId = window.setTimeout(poll, 18);
          }
        };
        this.timeoutId = window.setTimeout(poll, 18);
        return;
      }
    }
    this.timeoutId = window.setTimeout(fn, 80);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const nowEpochMs = Date.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.85, 1 - Math.exp(-6 * dt));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 5.75, 1 - Math.exp(-6 * dt));
    this.camera.lookAt(0, 1.25, 0);

    const activeDanceForStage: FpsDanceId = this.danceId;

    if (this.heroRig) {
      if (!isSpinningDance(activeDanceForStage)) {
        this.heroRig.root.rotation.y = THREE.MathUtils.lerp(
          this.heroRig.root.rotation.y,
          this.yawOffset,
          1 - Math.exp(-10 * dt)
        );
      }
      const holdingAim = activeDanceForStage === 'none' && this.weaponId !== 'knife';
      animateRobloxRig3D(this.heroRig, dt, 0, holdingAim, activeDanceForStage, false, 0, false, {
        syncStartedAtMs: this.danceStartedAtMs,
        nowMs: nowEpochMs,
      });
    }

    for (const p of this.pedestals) {
      if (p.slotIndex === 0) continue;
      if (p.rig) {
        p.rig.root.visible = true;
        animateRobloxRig3D(
          p.rig,
          dt,
          0,
          p.rigDance === 'none' && p.rigWeaponId !== 'knife',
          p.rigDance,
          false,
          0,
          false,
          {
            syncStartedAtMs: p.rigDanceStartedAtMs || this.danceStartedAtMs,
            nowMs: nowEpochMs,
          }
        );
      } else if (p.promptSprite) {
        p.promptSprite.visible = true;
        p.promptSprite.position.y =
          p.baseY + 1.25 + Math.sin(now * 0.003 + p.slotIndex * 1.1) * 0.07;
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    this.unbindEvents();
    this.heroRig?.dispose();
    for (const p of this.pedestals) {
      this.clearPedestalAlly(p);
    }
    this.backWallTex?.dispose();
    this.friendLabelTex?.dispose();
    for (const g of this.geometriesToDispose) g.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    this.envRT?.dispose();
    this.pmremGen?.dispose();
    this.renderer?.dispose();
  }
}
