import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getGraphicsPreset } from '../systems/graphicsConfig';
import {
  buildSafeRoomEnvironment,
  createSafeWebGLRenderer,
  detectSoftwareWebGL,
  getSafeMountSize,
  isConstrainedMobileGpu,
} from '../systems/webglSupport';
import { GameSettings } from '../types';
import { jafaritoAudio } from './jafaritoAudio';
import { createJafaritoRig, JafaritoRigController } from './jafaritoRig3d';

function createMenuBloodFloorTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const ctx = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext('2d')!;

  ctx.fillStyle = '#140506';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#9c9c9c';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 8; i++) {
    const y = i * 64;
    ctx.fillStyle = i % 2 === 0 ? '#1d0708' : '#140506';
    ctx.fillRect(0, y, size, 61);
    ctx.fillStyle = 'rgba(4,0,0,0.84)';
    ctx.fillRect(0, y + 61, size, 3);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, y + 61, size, 3);

    for (let g = 0; g < 18; g++) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y + g * 3.3, size, 1.5);
    }
  }

  // Glossy crimson blood pools & splatters radiating under Jafarito's feet
  for (let p = 0; p < 28; p++) {
    const rx = 80 + ((p * 89) % 350);
    const ry = 90 + ((p * 67) % 330);
    const rad = 16 + (p % 5) * 14;
    const grad = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    grad.addColorStop(0, 'rgba(135, 8, 12, 0.78)');
    grad.addColorStop(0.65, 'rgba(85, 3, 7, 0.56)');
    grad.addColorStop(1, 'rgba(40, 2, 4, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();

    // Wet mirror-like roughness over blood puddles
    rctx.fillStyle = 'rgba(18, 18, 18, 0.85)';
    rctx.beginPath();
    rctx.arc(rx, ry, rad * 0.85, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);

  return { map, bumpMap, roughnessMap };
}

export interface JafaritoMenuSceneOptions {
  onLightningFlash?: () => void;
}

/**
 * Isolated Terrifying 3D Main Menu Scene for THE BUTCHER JAFARITO (SXF4).
 * High-contrast horror doorway with wet blood-puddled reflective floor, storm rain & ash motes,
 * synchronized thunderstorm lightning bolts, crimson rim glow, and live voice jaw animation.
 */
export class JafaritoMenuScene {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGen: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private rig: JafaritoRigController;
  private flickerLight: THREE.PointLight;
  private rimRedLight: THREE.PointLight;
  private lightningLight: THREE.DirectionalLight;
  private rainLines: THREE.LineSegments;
  private ashPoints: THREE.Points;
  private lookTarget = new THREE.Vector3(0, 2.08, 1.45);
  private smoothLookTarget = new THREE.Vector3(0, 2.08, 1.45);
  private nextLightningAt = 4.5;
  private lightningDecay = 0;
  private onLightningFlash?: () => void;
  private disposed = false;
  private rafId = 0;
  private timeoutId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private startMs = performance.now();
  private lastMs = performance.now();
  private disposableGeoms: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTextures: THREE.Texture[] = [];

  constructor(container: HTMLElement, settings: GameSettings, options?: JafaritoMenuSceneOptions) {
    this.container = container;
    this.onLightningFlash = options?.onLightningFlash;
    this.isSoftwareGl = detectSoftwareWebGL();
    const constrainedGpu = isConstrainedMobileGpu();

    const { width: w, height: h } = getSafeMountSize(container);

    const preset = getGraphicsPreset(settings.graphicsQuality, this.isSoftwareGl);
    this.renderer = createSafeWebGLRenderer({
      antialias: !this.isSoftwareGl && !constrainedGpu && preset.antialias,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const baseDpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
    this.renderer.setPixelRatio(baseDpr * (settings.renderScale ?? 1));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !constrainedGpu && preset.shadowEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040204');
    this.scene.fog = new THREE.FogExp2('#070204', 0.145);

    if (!this.isSoftwareGl && !constrainedGpu) {
      const builtEnv = buildSafeRoomEnvironment(this.renderer, new RoomEnvironment(), 0.04);
      if (builtEnv) {
        this.pmremGen = builtEnv.pmrem;
        this.envRT = builtEnv.envRT;
        this.scene.environment = builtEnv.envRT.texture;
        this.scene.environmentIntensity = 0.25;
      }
    }

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    this.camera.position.set(0.36, 1.94, 2.08);
    this.camera.lookAt(-0.18, 1.84, 0);

    // Three-point horror cinema lighting
    const hemi = new THREE.HemisphereLight('#2a1216', '#050202', 0.56);
    this.scene.add(hemi);

    this.rimRedLight = new THREE.PointLight('#dc2626', 5.2, 15, 1.45);
    this.rimRedLight.position.set(-1.38, 2.68, -1.25);
    this.scene.add(this.rimRedLight);

    // Under-jaw horror key accent emphasizing protruding teeth & gore
    const underBloodGlow = new THREE.PointLight('#991b1b', 2.4, 6, 1.6);
    underBloodGlow.position.set(0.1, 1.05, 0.85);
    this.scene.add(underBloodGlow);

    this.flickerLight = new THREE.PointLight('#f59e0b', 2.9, 11, 1.55);
    this.flickerLight.position.set(0.88, 2.42, 1.45);
    this.flickerLight.castShadow = !this.isSoftwareGl && !constrainedGpu && preset.shadowEnabled;
    this.flickerLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.flickerLight.shadow.bias = -0.0005;
    this.scene.add(this.flickerLight);

    this.lightningLight = new THREE.DirectionalLight('#e2e8f0', 0);
    this.lightningLight.position.set(2.2, 4.4, 3.2);
    this.scene.add(this.lightningLight);

    // Wet Blood-Puddled Floor & Timber Doorway Frame
    const floorTexs = createMenuBloodFloorTextures();
    this.disposableTextures.push(floorTexs.map, floorTexs.bumpMap, floorTexs.roughnessMap);

    const floorGeom = new THREE.PlaneGeometry(14, 14);
    const floorMat = constrainedGpu
      ? new THREE.MeshStandardMaterial({
          map: floorTexs.map,
          bumpMap: floorTexs.bumpMap,
          bumpScale: 0.028,
          roughnessMap: floorTexs.roughnessMap,
          roughness: 0.36,
          metalness: 0.16,
        })
      : new THREE.MeshPhysicalMaterial({
          map: floorTexs.map,
          bumpMap: floorTexs.bumpMap,
          bumpScale: 0.028,
          roughnessMap: floorTexs.roughnessMap,
          roughness: 0.36,
          metalness: 0.16,
          clearcoat: 0.72,
          clearcoatRoughness: 0.12,
        });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.disposableGeoms.push(floorGeom);
    this.disposableMats.push(floorMat);

    const wallGeom = new THREE.BoxGeometry(10, 5, 0.3);
    const wallMat = new THREE.MeshStandardMaterial({ color: '#140b09', roughness: 0.9 });
    const backWall = new THREE.Mesh(wallGeom, wallMat);
    backWall.position.set(0, 2.5, -1.8);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#24130d', roughness: 0.8 });
    const postGeom = new THREE.BoxGeometry(0.28, 3.6, 0.42);
    const lintelGeom = new THREE.BoxGeometry(2.6, 0.28, 0.44);
    const leftPost = new THREE.Mesh(postGeom, frameMat);
    leftPost.position.set(-1.18, 1.8, -0.75);
    const rightPost = new THREE.Mesh(postGeom, frameMat);
    rightPost.position.set(0.88, 1.8, -0.75);
    const lintel = new THREE.Mesh(lintelGeom, frameMat);
    lintel.position.set(-0.15, 3.48, -0.75);
    this.scene.add(leftPost, rightPost, lintel);
    this.disposableGeoms.push(wallGeom, postGeom, lintelGeom);
    this.disposableMats.push(wallMat, frameMat);

    // Falling Cold Storm Rain Streaks
    const rainCount = 160;
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 6.5;
      const ry = Math.random() * 4.5;
      const rz = -1.2 + Math.random() * 3.4;
      rainPos[i * 6] = rx;
      rainPos[i * 6 + 1] = ry;
      rainPos[i * 6 + 2] = rz;
      rainPos[i * 6 + 3] = rx - 0.03;
      rainPos[i * 6 + 4] = ry - 0.24;
      rainPos[i * 6 + 5] = rz;
    }
    const rainGeom = new THREE.BufferGeometry();
    rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.28,
    });
    this.rainLines = new THREE.LineSegments(rainGeom, rainMat);
    this.scene.add(this.rainLines);
    this.disposableGeoms.push(rainGeom);
    this.disposableMats.push(rainMat);

    // Drifting Crimson Embers / Dust Motes in front of Jafarito
    const ashCount = 90;
    const ashPos = new Float32Array(ashCount * 3);
    for (let i = 0; i < ashCount; i++) {
      ashPos[i * 3] = -1.6 + Math.random() * 3.2;
      ashPos[i * 3 + 1] = 0.2 + Math.random() * 3.2;
      ashPos[i * 3 + 2] = -0.8 + Math.random() * 2.4;
    }
    const ashGeom = new THREE.BufferGeometry();
    ashGeom.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
    const ashMat = new THREE.PointsMaterial({
      color: '#f87171',
      size: 0.022,
      transparent: true,
      opacity: 0.52,
    });
    this.ashPoints = new THREE.Points(ashGeom, ashMat);
    this.scene.add(this.ashPoints);
    this.disposableGeoms.push(ashGeom);
    this.disposableMats.push(ashMat);

    // Bone-rigged 3D Jafarito facing camera menacingly
    this.rig = createJafaritoRig();
    this.rig.root.position.set(-0.22, 0, -0.05);
    this.rig.root.rotation.y = 0.24;
    this.rig.setAnimation('headMove');
    this.scene.add(this.rig.root);

    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('pointermove', this.handlePointerMove);
    this.loop();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextRestored = () => {
    this.handleResize();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const { width: w, height: h } = getSafeMountSize(this.container);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerMove = (e: PointerEvent) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    this.lookTarget.set(nx * 0.95, 2.04 - ny * 0.45, 1.55);
  };

  public applySettings(settings: GameSettings): void {
    const preset = getGraphicsPreset(settings.graphicsQuality, this.isSoftwareGl);
    const baseDpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
    this.renderer.setPixelRatio(baseDpr * (settings.renderScale ?? 1));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadowEnabled;
    if (this.flickerLight) {
      this.flickerLight.castShadow = !this.isSoftwareGl && preset.shadowEnabled;
    }
  }

  private scheduleNext = () => {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.timeoutId = window.setTimeout(this.loop, 80);
    } else {
      this.rafId = window.requestAnimationFrame(this.loop);
    }
  };

  private loop = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastMs) / 1000));
    const elapsed = (now - this.startMs) / 1000;
    this.lastMs = now;

    // Cycle creepy horror idle / headMove / eyeMove / hairMove / listen poses on menu
    const phase = Math.floor(elapsed / 3.8) % 5;
    if (phase === 0) this.rig.setAnimation('idle');
    else if (phase === 1) this.rig.setAnimation('headMove');
    else if (phase === 2) this.rig.setAnimation('eyeMove');
    else if (phase === 3) this.rig.setAnimation('hairMove');
    else this.rig.setAnimation('listen');

    const speaking = jafaritoAudio.isVoicePlaying();
    this.rig.setSpeaking(speaking);

    this.smoothLookTarget.lerp(this.lookTarget, 1 - Math.exp(-8 * dt));
    this.rig.lookAtWorld(this.smoothLookTarget);
    this.rig.update(dt, elapsed, 0);

    // Subtle sinister camera push when Jafarito speaks
    const targetZ = speaking ? 1.88 : 2.08;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 2.2, dt);
    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      0.36 + Math.sin(elapsed * 0.55) * 0.045,
      6,
      dt
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      1.94 + Math.cos(elapsed * 0.8) * 0.025,
      6,
      dt
    );

    // Flickering lantern + pulsing crimson back rim
    this.flickerLight.intensity =
      2.65 + Math.sin(elapsed * 15) * 0.34 + Math.cos(elapsed * 7.2) * 0.42;
    this.rimRedLight.intensity = 5.0 + Math.sin(elapsed * 2.4) * 1.1;

    // Scheduled realistic storm lightning strike + thunder audio sync
    if (elapsed >= this.nextLightningAt) {
      this.nextLightningAt = elapsed + 8.5 + Math.random() * 8.0;
      this.lightningDecay = 1.0;
      this.onLightningFlash?.();
    }
    this.lightningDecay = Math.max(0, this.lightningDecay - dt * 3.8);
    const flickerFlash =
      this.lightningDecay > 0.25 && Math.sin(elapsed * 60) > -0.2 ? this.lightningDecay * 4.2 : 0;
    this.lightningLight.intensity = THREE.MathUtils.damp(
      this.lightningLight.intensity,
      flickerFlash,
      22,
      dt
    );

    // Animate falling rain & drifting embers
    const rainAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const rainArr = rainAttr.array as Float32Array;
    for (let i = 0; i < rainArr.length; i += 6) {
      rainArr[i + 1] -= dt * 6.8;
      rainArr[i + 4] -= dt * 6.8;
      if (rainArr[i + 1] < 0) {
        const ny = 4.2 + Math.random() * 0.6;
        rainArr[i + 1] = ny;
        rainArr[i + 4] = ny - 0.24;
      }
    }
    rainAttr.needsUpdate = true;

    const ashAttr = this.ashPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const ashArr = ashAttr.array as Float32Array;
    for (let i = 0; i < ashArr.length; i += 3) {
      ashArr[i + 1] += dt * 0.22;
      ashArr[i] += Math.sin(elapsed + i) * dt * 0.08;
      if (ashArr[i + 1] > 3.5) ashArr[i + 1] = 0.2;
    }
    ashAttr.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);
    this.scheduleNext();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timeoutId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.rig.dispose();
    for (const g of this.disposableGeoms) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const t of this.disposableTextures) t.dispose();
    this.envRT?.dispose();
    this.pmremGen?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
