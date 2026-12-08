import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getCharacterById } from '../characters/characterRegistry';
import {
  animateRobloxRig3D,
  buildRobloxCharacterRig3D,
  RobloxRig3D,
} from '../fps3d/robloxRig3d';
import { WORLD_THEMES } from '../worlds/worldThemes';
import {
  AssetTracker25D,
  buildBiomeProp3D,
  buildMysteryBlock3D,
  buildPipe3D,
  buildPlatform3D,
  makeBrickTexture,
  makeMysteryBlockTexture,
  makeSkyBackdropTexture,
  pxTo3dX,
  pxTo3dY,
} from './Shaashboon25DAssets';

/**
 * Interactive 2.5D Side-View Showcase World for the «شعشبون – SHAASHBOON» Title Screen.
 * Displays the selected 3D hero patrolling & hopping across lush 3D tiered platforms with
 * parallax mountains, drifting 3D clouds, pipes, and rotating mystery blocks.
 */
export class Menu25DScene implements AssetTracker25D {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private selectedCharId: string;
  private heroRig: RobloxRig3D | null = null;
  private skyMesh: THREE.Mesh | null = null;
  private clouds: THREE.Group[] = [];
  private mysteryMeshes: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];
  private envRT: THREE.WebGLRenderTarget | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;

  private patrolX = 760;
  private patrolDir: 1 | -1 = 1;
  private hopOffset = 0;
  private hopVel = 0;
  private hopCooldown = 1.6;
  private readonly groundPy = 540;

  constructor(
    renderer: THREE.WebGLRenderer,
    aspect: number,
    initialCharId: string,
    isSoftwareGl: boolean
  ) {
    this.selectedCharId = initialCharId;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x38bdf8);
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.011);

    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 160);
    this.camera.position.set(16.5, -8.5, 16.5);
    this.camera.lookAt(16.5, -9.2, 0);

    if (!isSoftwareGl) {
      try {
        this.pmrem = new THREE.PMREMGenerator(renderer);
        const env = new RoomEnvironment();
        this.envRT = this.pmrem.fromScene(env, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.65;
        env.dispose();
      } catch {
        // Fallback directional + hemi lighting handles lighting
      }
    }

    const hemi = new THREE.HemisphereLight(0xfef9c3, 0x166534, 1.05);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.9);
    sun.position.set(18, 12, 16);
    if (renderer.shadowMap.enabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
    }
    this.scene.add(sun);

    this.buildShowcaseWorld();
    this.rebuildHero(true);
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

  private buildShowcaseWorld(): void {
    const theme = WORLD_THEMES.forest;
    const skyTex = this.trackTex(makeSkyBackdropTexture(theme.skyTop, theme.skyBottom));
    const skyMat = this.trackMat(new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false }));
    this.skyMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(140, 75)), skyMat);
    this.skyMesh.position.set(16.5, -5, -48);
    this.scene.add(this.skyMesh);

    // Sun orb
    const sunMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const sun = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(2.6, 18, 14)), sunMat);
    sun.position.set(27, -1.5, -36);
    this.scene.add(sun);

    // Parallax 3D Mountains & Hills
    const farMtnMat = this.trackMat(new THREE.MeshStandardMaterial({ color: theme.mountainFar, roughness: 0.9 }));
    const nearHillMat = this.trackMat(new THREE.MeshStandardMaterial({ color: theme.mountainNear, roughness: 0.85 }));
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(4.5 + (i % 3) * 1.4, 8 + (i % 2) * 3, 6)),
        farMtnMat
      );
      m.position.set(i * 7.5 - 6, -12, -26 - (i % 2) * 4);
      this.scene.add(m);

      const h = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(4.2 + (i % 2), 14, 10)),
        nearHillMat
      );
      h.scale.y = 0.72;
      h.position.set(i * 6.5 - 2, -13.5, -14);
      this.scene.add(h);
    }

    // 3D Volumetric Clouds
    const cloudMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 })
    );
    for (let i = 0; i < 7; i++) {
      const cg = new THREE.Group();
      const s1 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(1.1, 10, 8)), cloudMat);
      const s2 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.85, 10, 8)), cloudMat);
      s2.position.set(1.0, -0.15, 0);
      const s3 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.8, 10, 8)), cloudMat);
      s3.position.set(-0.95, -0.2, 0);
      cg.add(s1, s2, s3);
      cg.position.set(i * 7.2 - 4, -2.5 - (i % 3) * 1.4, -18 - (i % 2) * 5);
      this.scene.add(cg);
      this.clouds.push(cg);
    }

    const brickTex = this.trackTex(makeBrickTexture(theme.soilLight, theme.soilDark));
    const qTex = this.trackTex(makeMysteryBlockTexture(false));

    const groundMesh = buildPlatform3D(
      { id: 'menu_g', x: -120, y: this.groundPy, w: 1850, h: 240, kind: 'ground' },
      theme,
      this,
      brickTex
    );
    this.scene.add(groundMesh);

    const elevated = buildPlatform3D(
      { id: 'menu_b1', x: 520, y: 390, w: 280, h: 36, kind: 'brick' },
      theme,
      this,
      brickTex
    );
    this.scene.add(elevated);

    this.scene.add(buildPipe3D({ id: 'menu_p1', x: 310, bottomY: this.groundPy, height: 105 }, this));
    this.scene.add(
      buildPipe3D({ id: 'menu_p2', x: 1180, bottomY: this.groundPy, height: 120, isLauncher: true }, this)
    );

    const q1 = buildMysteryBlock3D({ id: 'mq1', x: 600, y: 270, reward: 'coins', amount: 10 }, this, qTex);
    const q2 = buildMysteryBlock3D({ id: 'mq2', x: 700, y: 270, reward: 'secret_gem', amount: 25 }, this, qTex);
    this.scene.add(q1, q2);
    this.mysteryMeshes.push(
      { mesh: q1, baseY: q1.position.y, phase: 0 },
      { mesh: q2, baseY: q2.position.y, phase: 1.5 }
    );

    for (const prop of [
      { x: 170, y: this.groundPy, kind: 'tree' as const, scale: 1.1 },
      { x: 430, y: this.groundPy, kind: 'flower' as const },
      { x: 930, y: this.groundPy, kind: 'bush' as const },
      { x: 1040, y: this.groundPy, kind: 'flower' as const },
      { x: 1320, y: this.groundPy, kind: 'tree' as const, scale: 1.2 },
    ]) {
      this.scene.add(buildBiomeProp3D(prop, theme, this));
    }
  }

  public setSelectedCharacter(charId: string, forceRebuild = false): void {
    if (!forceRebuild && this.selectedCharId === charId && this.heroRig) return;
    this.selectedCharId = charId;
    this.rebuildHero(true);
  }

  private rebuildHero(force = false): void {
    if (!force && this.heroRig) return;
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
      this.heroRig.dispose();
    }
    const ch = getCharacterById(this.selectedCharId);
    this.heroRig = buildRobloxCharacterRig3D(ch, false, 'knife', '#facc15');
    this.heroRig.root.scale.setScalar(0.76);
    this.heroRig.root.position.set(pxTo3dX(this.patrolX), pxTo3dY(this.groundPy), 0);
    this.heroRig.root.rotation.y = this.patrolDir === 1 ? Math.PI * 0.42 : -Math.PI * 0.42;
    this.scene.add(this.heroRig.root);
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number, elapsedSec: number): void {
    for (const c of this.clouds) {
      c.position.x += dt * 0.65;
      if (c.position.x > 46) c.position.x = -12;
    }

    for (const m of this.mysteryMeshes) {
      m.mesh.position.y = m.baseY + Math.sin(elapsedSec * 3.2 + m.phase) * 0.08;
      m.mesh.rotation.y = Math.sin(elapsedSec * 1.4 + m.phase) * 0.2;
    }

    // Patrol hero across the lush 2.5D meadow
    const minPx = 560;
    const maxPx = 980;
    this.patrolX += this.patrolDir * 145 * dt;
    if (this.patrolX >= maxPx) {
      this.patrolX = maxPx;
      this.patrolDir = -1;
    } else if (this.patrolX <= minPx) {
      this.patrolX = minPx;
      this.patrolDir = 1;
    }

    this.hopCooldown -= dt;
    if (this.hopCooldown <= 0 && this.hopOffset <= 0.001) {
      this.hopVel = 9.2;
      this.hopCooldown = 2.0 + Math.random() * 1.4;
    }
    if (this.hopOffset > 0 || this.hopVel > 0) {
      this.hopVel -= 24 * dt;
      this.hopOffset = Math.max(0, this.hopOffset + this.hopVel * dt);
      if (this.hopOffset <= 0) this.hopVel = 0;
    }

    if (this.heroRig) {
      this.heroRig.root.position.set(
        pxTo3dX(this.patrolX),
        pxTo3dY(this.groundPy) + this.hopOffset,
        0
      );
      const targetYaw = this.patrolDir === 1 ? Math.PI * 0.42 : -Math.PI * 0.42;
      this.heroRig.root.rotation.y = THREE.MathUtils.damp(
        this.heroRig.root.rotation.y,
        targetYaw,
        12,
        dt
      );
      animateRobloxRig3D(this.heroRig, dt, 3.6, false, 'none', false);
    }
  }

  public dispose(): void {
    this.heroRig?.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.envRT?.dispose();
    this.pmrem?.dispose();
  }
}
