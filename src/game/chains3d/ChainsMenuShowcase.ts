import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getCharacterById } from '../characters/characterRegistry';
import {
  buildSafeRoomEnvironment,
  createSafeWebGLRenderer,
  detectSoftwareWebGL,
  getSafeMountSize,
  isConstrainedMobileGpu,
} from '../systems/webglSupport';
import { GameSettings } from '../types';
import { buildChainsCharacterRig, ChainsCharacterRig } from './chainsCharacters';

export class ChainsMenuShowcase {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private heroRig!: ChainsCharacterRig;
  private heroId: string;
  private username: string;

  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private chainLinks: THREE.Mesh[] = [];
  private ashPoints!: THREE.Points;

  private userOrbitYaw = -0.25;
  private autoRotateSpeed = 0.22;
  private dragging = false;
  private lastPointerX = 0;
  private rafId = 0;
  private lastMs = 0;
  private worldTime = 0;
  private destroyed = false;

  private resizeObserver: ResizeObserver | null = null;
  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    options: { characterId: string; username: string; settings: GameSettings }
  ) {
    this.container = container;
    this.heroId = options.characterId;
    this.username = options.username;

    this.boundResize = () => this.handleResize();
    this.boundPointerDown = (e) => {
      this.dragging = true;
      this.lastPointerX = e.clientX;
    };
    this.boundPointerMove = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.userOrbitYaw += dx * 0.011;
    };
    this.boundPointerUp = () => {
      this.dragging = false;
    };
    this.boundContextLost = (e) => {
      e.preventDefault();
    };
    this.boundContextRestored = () => {
      this.handleResize();
    };

    this.initScene(options.settings);
    this.lastMs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  }

  private initScene(settings: GameSettings): void {
    const { width: w, height: h } = getSafeMountSize(this.container);
    const isSoftware = detectSoftwareWebGL();
    const isConstrained = isConstrainedMobileGpu();

    this.renderer = createSafeWebGLRenderer({
      antialias: !isSoftware && !isConstrained && (settings.antiAliasing ?? true),
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      Math.min(isSoftware ? 1 : isConstrained ? 1.25 : 1.75, window.devicePixelRatio || 1)
    );
    this.renderer.setSize(w, h);
    this.renderer.domElement.className = 'w-full h-full block touch-none outline-none cursor-grab active:cursor-grabbing';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f1924);
    this.scene.fog = new THREE.FogExp2(0x281e2c, 0.028);

    if (!isSoftware && !isConstrained) {
      const builtEnv = buildSafeRoomEnvironment(this.renderer, new RoomEnvironment(), 0.04);
      if (builtEnv) {
        this.pmremGenerator = builtEnv.pmrem;
        this.envRT = builtEnv.envRT;
        this.scene.environment = builtEnv.envRT.texture;
      }
    }

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 140);
    // Offset camera slightly right so hero stands proudly in left/center open space while RTL buttons sit right
    this.camera.position.set(1.25, 2.05, 5.15);
    this.camera.lookAt(0.55, 1.35, 0);

    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x334155, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfdba74, 1.8);
    keyLight.position.set(6, 10, 7);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-6, 4, -5);
    this.scene.add(hemi, keyLight, rimLight);

    // Destroyed Stone Citadel Pedestal & Shattered Ruins Backdrop
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.92, metalness: 0.08 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.95 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    this.disposableMats.push(stoneMat, darkStoneMat, emberMat, ironMat);

    const pedestalGeo = new THREE.CylinderGeometry(1.45, 1.75, 0.7, 8);
    const slabGeo = new THREE.BoxGeometry(14, 0.6, 14);
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.55, 4.2, 7);
    const blockGeo = new THREE.BoxGeometry(1.1, 0.9, 1.1);
    const linkGeo = new THREE.TorusGeometry(0.14, 0.045, 7, 14);
    linkGeo.scale(1.4, 0.95, 1.0);
    this.disposableGeos.push(pedestalGeo, slabGeo, pillarGeo, blockGeo, linkGeo);

    const pedestal = new THREE.Mesh(pedestalGeo, stoneMat);
    pedestal.position.set(0, -0.35, 0);
    const floor = new THREE.Mesh(slabGeo, darkStoneMat);
    floor.position.set(0, -1.0, 0);
    this.scene.add(pedestal, floor);

    // Ruined pillars & rubble framing the devastated background
    const ruinCoords: [number, number, number, number, number][] = [
      [-4.2, -0.7, -3.5, 1.1, 0.14],
      [4.5, -0.7, -4.8, 1.25, -0.18],
      [-6.5, -0.7, -7.2, 1.5, 0.06],
      [2.4, -0.7, -7.8, 0.9, -0.35],
    ];
    for (const [px, py, pz, sc, rotZ] of ruinCoords) {
      const p = new THREE.Mesh(pillarGeo, stoneMat);
      p.position.set(px, py + 2.0 * sc, pz);
      p.scale.setScalar(sc);
      p.rotation.z = rotZ;
      this.scene.add(p);
    }

    const rubbleCoords: [number, number, number, number][] = [
      [-2.1, -0.45, -1.5, 0.65],
      [1.8, -0.5, -1.8, 0.8],
      [-1.4, -0.6, 1.6, 0.5],
      [3.1, -0.4, -2.9, 1.1],
    ];
    for (const [rx, ry, rz, sc] of rubbleCoords) {
      const b = new THREE.Mesh(blockGeo, stoneMat);
      b.position.set(rx, ry, rz);
      b.scale.setScalar(sc);
      b.rotation.set(rx, rz, rx * 0.5);
      this.scene.add(b);
    }

    // Hanging decorative chain draped off player's waist ring onto pedestal
    for (let i = 0; i < 6; i++) {
      const link = new THREE.Mesh(linkGeo, ironMat);
      link.position.set(-0.2 - i * 0.18, 0.92 - i * 0.14, -0.25 - i * 0.12);
      link.rotation.set(i * 0.4, i * 0.8, 0.4);
      this.scene.add(link);
      this.chainLinks.push(link);
    }

    // Drifting apocalyptic embers
    const ASH_COUNT = 90;
    const pos = new Float32Array(ASH_COUNT * 3);
    for (let i = 0; i < ASH_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = Math.random() * 8 - 0.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 2;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const ashMat = new THREE.PointsMaterial({
      color: 0xfb923c,
      size: 0.12,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.disposableGeos.push(ashGeo);
    this.disposableMats.push(ashMat);
    this.ashPoints = new THREE.Points(ashGeo, ashMat);
    this.scene.add(this.ashPoints);

    // Build Hero Character standing prominently on pedestal
    const ch = getCharacterById(this.heroId);
    this.heroRig = buildChainsCharacterRig(ch, this.username, false);
    this.heroRig.root.position.set(0, 0, 0);
    this.heroRig.root.rotation.y = this.userOrbitYaw;
    this.scene.add(this.heroRig.root);

    window.addEventListener('resize', this.boundResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
  }

  public setCharacter(charId: string): void {
    if (charId === this.heroId) return;
    this.heroId = charId;
    const rotY = this.heroRig.root.rotation.y;
    this.scene.remove(this.heroRig.root);
    this.heroRig.dispose();

    const ch = getCharacterById(charId);
    this.heroRig = buildChainsCharacterRig(ch, this.username, false);
    this.heroRig.root.position.set(0, 0, 0);
    this.heroRig.root.rotation.y = rotY;
    this.scene.add(this.heroRig.root);
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const { width: w, height: h } = getSafeMountSize(this.container);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private tick(nowMs: number): void {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    this.worldTime += dt;

    if (!this.dragging) {
      this.userOrbitYaw += this.autoRotateSpeed * dt;
    }

    this.heroRig.root.rotation.y = this.userOrbitYaw;
    this.heroRig.updateAnimation(dt, 'idle', 0, 0.2);

    this.ashPoints.rotation.y = this.worldTime * 0.05;
    this.ashPoints.position.y = Math.sin(this.worldTime * 0.6) * 0.3;

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.boundResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);

    this.heroRig.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    this.envRT?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
