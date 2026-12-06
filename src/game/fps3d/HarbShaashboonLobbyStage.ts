import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getCharacterById } from '../characters/characterRegistry';
import { FpsDanceId, FpsWeaponId, GameSettings } from '../types';
import {
  animateRobloxRig3D,
  buildRobloxCharacterRig3D,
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
    ctx.font = '900 44px sans-serif';
    ctx.fillText('إضافة صديق +', 256, 98);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 24px sans-serif';
    ctx.fillText('اضغط لدعوة صديق للفريق', 256, 142);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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
  private allyRig: RobloxRig3D | null = null;
  private stageRingMesh!: THREE.Mesh;
  private friendRingMesh!: THREE.Mesh;
  private friendHitbox!: THREE.Mesh;
  private friendLabelSprite!: THREE.Sprite;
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
  private bgId: LobbyBgId;
  private onFriendPedestalClick?: () => void;

  private yawOffset = 0.22;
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
    settings: GameSettings;
    onFriendPedestalClick?: () => void;
  }) {
    this.mountEl = opts.mountEl;
    this.characterId = opts.characterId;
    this.weaponId = opts.weaponId;
    this.skinHex = opts.skinHex;
    this.danceId = opts.danceId;
    this.bgId = opts.bgId;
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
    this.scene.fog = new THREE.FogExp2(0x0b0509, 0.042);

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    this.camera.position.set(0, 1.65, 4.4);
    this.camera.lookAt(0, 1.28, 0);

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

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.9);
    this.scene.add(hemi);

    this.spotLight = new THREE.SpotLight(0xfff1f2, 36, 22, 0.65, 0.55, 1.2);
    this.spotLight.position.set(1.8, 5.2, 3.6);
    this.spotLight.target.position.set(0, 1.1, 0);
    if (this.renderer.shadowMap.enabled) {
      this.spotLight.castShadow = true;
    }
    this.scene.add(this.spotLight);
    this.scene.add(this.spotLight.target);

    const rimLight = new THREE.DirectionalLight(0xfacc15, 1.25);
    rimLight.position.set(-2.5, 3.4, -3.5);
    this.scene.add(rimLight);
  }

  private buildStage(): void {
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x161219, roughness: 0.35, metalness: 0.48 })
    );
    this.floorMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(34, 26)), floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    const pedestalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.65 })
    );
    const pedestal = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.08, 1.24, 0.14, 32)),
      pedestalMat
    );
    pedestal.position.set(-1.05, 0.07, 0);
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);

    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
    );
    this.stageRingMesh = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(1.09, 1.2, 40)),
      ringMat
    );
    this.stageRingMesh.rotation.x = -Math.PI / 2;
    this.stageRingMesh.position.set(-1.05, 0.145, 0);
    this.scene.add(this.stageRingMesh);

    // Second squad pedestal for inviting a friend (+)
    const friendPedestal = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.02, 1.18, 0.14, 32)),
      pedestalMat
    );
    friendPedestal.position.set(1.15, 0.07, 0);
    friendPedestal.receiveShadow = true;
    this.scene.add(friendPedestal);

    const friendRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.friendRingMesh = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(1.03, 1.14, 40)),
      friendRingMat
    );
    this.friendRingMesh.rotation.x = -Math.PI / 2;
    this.friendRingMesh.position.set(1.15, 0.145, 0);
    this.scene.add(this.friendRingMesh);

    const hitMat = this.trackMat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.friendHitbox = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 2.4, 16)),
      hitMat
    );
    this.friendHitbox.position.set(1.15, 1.2, 0);
    this.scene.add(this.friendHitbox);

    this.friendLabelTex = makeFriendPromptTexture();
    const spriteMat = this.trackMat(
      new THREE.SpriteMaterial({ map: this.friendLabelTex, transparent: true, depthWrite: false })
    );
    this.friendLabelSprite = new THREE.Sprite(spriteMat);
    this.friendLabelSprite.position.set(1.15, 1.45, 0);
    this.friendLabelSprite.scale.set(1.85, 0.72, 1);
    this.scene.add(this.friendLabelSprite);

    // Huge concert / esports LED wall behind the hero
    const wallMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.backWallMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(11, 5.4)), wallMat);
    this.backWallMesh.position.set(0, 2.75, -4.6);
    this.scene.add(this.backWallMesh);

    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.4,
      })
    );
    for (const px of [-3.6, -2.5, 2.5, 3.6]) {
      const p = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 5.6, 0.16)), pillarMat);
      p.position.set(px, 2.8, -3.4);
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
    this.heroRig = buildRobloxCharacterRig3D(ch, false, this.weaponId, this.skinHex);
    this.heroRig.root.position.set(-1.05, 0.14, 0);
    this.heroRig.root.rotation.y = this.yawOffset;
    this.scene.add(this.heroRig.root);
  }

  public setSquadAlly(
    ally: { characterId: string; weaponId: FpsWeaponId; skinHex: string } | null
  ): void {
    if (this.allyRig) {
      this.scene.remove(this.allyRig.root);
      this.allyRig.dispose();
      this.allyRig = null;
    }
    if (!ally) {
      this.friendLabelSprite.visible = true;
      return;
    }
    this.friendLabelSprite.visible = false;
    const ch = getCharacterById(ally.characterId);
    this.allyRig = buildRobloxCharacterRig3D(ch, false, ally.weaponId, ally.skinHex);
    this.allyRig.root.position.set(1.15, 0.14, 0);
    this.allyRig.root.rotation.y = -0.22;
    this.scene.add(this.allyRig.root);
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

  public setDance(danceId: FpsDanceId): void {
    this.danceId = danceId;
    if (danceId === 'none' && this.heroRig) {
      this.heroRig.root.rotation.y = this.yawOffset;
    }
  }

  public applyBackdrop(bgId: LobbyBgId): void {
    this.bgId = bgId;
    const spec = LOBBY_BACKDROPS.find((b) => b.id === bgId) ?? LOBBY_BACKDROPS[0];
    this.scene.background = new THREE.Color(spec.bgHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(spec.bgHex);
    }
    (this.floorMesh.material as THREE.MeshStandardMaterial).color.setHex(spec.floorHex);
    (this.stageRingMesh.material as THREE.MeshBasicMaterial).color.setHex(spec.accentHex);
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
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer?.domElement?.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);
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
        const hits = rc.intersectObjects([this.friendHitbox, this.friendLabelSprite], false);
        if (hits.length > 0) {
          this.onFriendPedestalClick();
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
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    if (this.heroRig) {
      if (this.danceId !== 'victory_spin') {
        this.heroRig.root.rotation.y = THREE.MathUtils.lerp(
          this.heroRig.root.rotation.y,
          this.yawOffset,
          1 - Math.exp(-10 * dt)
        );
      }
      const holdingAim = this.danceId === 'none' && this.weaponId !== 'knife';
      animateRobloxRig3D(this.heroRig, dt, 0, holdingAim, this.danceId, false);
    }

    if (this.allyRig) {
      animateRobloxRig3D(this.allyRig, dt, 0, true, 'none', false);
    } else if (this.friendLabelSprite) {
      this.friendLabelSprite.position.y = 1.45 + Math.sin(now * 0.003) * 0.08;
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
    this.allyRig?.dispose();
    this.backWallTex?.dispose();
    this.friendLabelTex?.dispose();
    for (const g of this.geometriesToDispose) g.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    this.envRT?.dispose();
    this.pmremGen?.dispose();
    this.renderer?.dispose();
  }
}
