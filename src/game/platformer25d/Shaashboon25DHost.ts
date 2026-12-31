import * as THREE from 'three';
import { GameSettings, OnlineGameMode, OnlineRoomStatePayload, WorldBiome } from '../types';
import { Menu25DScene } from './Menu25DScene';
import { OnlineBoss25DScene, OnlineBossSceneCallbacks } from './OnlineBoss25DScene';
import { Play25DScene, PlaySceneCallbacks } from './Play25DScene';
import { detectSoftwareWebGL25D } from './Shaashboon25DAssets';

/**
 * 2.5D Three.js Host for «شعشبون – SHAASHBOON», maintaining drop-in method parity
 * with the previous host while rendering Rayman-style side-view 3D worlds, heroes,
 * parallax scenery, and dynamic lighting.
 */
export class Shaashboon25DHost {
  private mountEl: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private selectedCharacterId: string;
  private settings: GameSettings;
  private callbacks: PlaySceneCallbacks;

  private activeMode: 'menu' | 'play' | 'online' = 'menu';
  private menuScene: Menu25DScene | null = null;
  private playScene: Play25DScene | null = null;
  private onlineScene: OnlineBoss25DScene | null = null;

  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private rafId = 0;
  private timeoutId = 0;
  private lastFrameMs = performance.now();
  private lastRenderMs = performance.now();
  private elapsedSec = 0;
  private tabHidden = false;
  private boundVisibility = (): void => {
    this.tabHidden = typeof document !== 'undefined' && document.hidden;
    if (!this.tabHidden) {
      const now = performance.now();
      this.lastFrameMs = now;
      this.lastRenderMs = now;
    }
  };

  constructor(
    mountEl: HTMLElement,
    initialCharacterId: string,
    initialSettings: GameSettings,
    callbacks: PlaySceneCallbacks
  ) {
    this.mountEl = mountEl;
    this.selectedCharacterId = initialCharacterId;
    this.settings = initialSettings;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL25D();

    this.initRenderer();
    this.showMainMenu();
    this.bindResize();

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private initRenderer(): void {
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    const dprCap =
      this.isSoftwareGl
        ? 1
        : this.settings.graphicsQuality === 'low'
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(dprCap * (this.settings.renderScale ?? 1));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.settings.graphicsQuality !== 'low';

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.handleResize();
    });

    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);
  }

  private bindResize(): void {
    window.addEventListener('resize', this.handleResize);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibility);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.mountEl);
    }
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    const aspect = w / h;
    this.menuScene?.resize(aspect);
    this.playScene?.resize(aspect);
    this.onlineScene?.resize(aspect);
  };

  private teardownActiveScenes(): void {
    this.menuScene?.dispose();
    this.menuScene = null;
    this.playScene?.dispose();
    this.playScene = null;
    this.onlineScene?.dispose();
    this.onlineScene = null;
  }

  private getAspect(): number {
    const w = Math.max(320, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mountEl.clientHeight || window.innerHeight);
    return w / h;
  }

  public showMainMenu(): void {
    this.teardownActiveScenes();
    this.activeMode = 'menu';
    this.menuScene = new Menu25DScene(
      this.renderer,
      this.getAspect(),
      this.selectedCharacterId,
      this.isSoftwareGl
    );
  }

  public startLevel(levelId: number): void {
    this.teardownActiveScenes();
    this.activeMode = 'play';
    this.playScene = new Play25DScene({
      renderer: this.renderer,
      aspect: this.getAspect(),
      levelId,
      characterId: this.selectedCharacterId,
      settings: this.settings,
      isSoftwareGl: this.isSoftwareGl,
      callbacks: this.callbacks,
    });
  }

  public startOnlineBoss(opts: {
    localUid: string;
    localUsername: string;
    mode: OnlineGameMode;
    biome: WorldBiome;
    bossNameAr: string;
    callbacks: OnlineBossSceneCallbacks;
  }): void {
    this.teardownActiveScenes();
    this.activeMode = 'online';
    this.onlineScene = new OnlineBoss25DScene({
      renderer: this.renderer,
      aspect: this.getAspect(),
      localUid: opts.localUid,
      characterId: this.selectedCharacterId,
      mode: opts.mode,
      biome: opts.biome,
      bossNameAr: opts.bossNameAr,
      settings: this.settings,
      isSoftwareGl: this.isSoftwareGl,
      callbacks: opts.callbacks,
    });
  }

  public updateOnlineArenaState(state: OnlineRoomStatePayload): void {
    if (this.activeMode !== 'online') return;
    this.onlineScene?.applyServerRoomState(state);
  }

  public setPaused(paused: boolean): void {
    if (this.activeMode !== 'play') return;
    this.playScene?.setPaused(paused);
  }

  public setSelectedCharacter(characterId: string, forceRebuild = false): void {
    this.selectedCharacterId = characterId;
    if (this.activeMode === 'menu') {
      this.menuScene?.setSelectedCharacter(characterId, forceRebuild);
    } else if (this.activeMode === 'play') {
      this.playScene?.setSelectedCharacter(characterId, forceRebuild);
    } else {
      this.onlineScene?.setSelectedCharacter(characterId);
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    const dprCap =
      this.isSoftwareGl
        ? 1
        : settings.graphicsQuality === 'low'
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer?.setPixelRatio(dprCap * (settings.renderScale ?? 1));
    this.playScene?.updateSettings(settings);
    this.onlineScene?.updateSettings(settings);
  }

  public setTouchHorizontal(dir: number): void {
    if (this.activeMode === 'play') this.playScene?.setTouchHorizontal(dir);
    else if (this.activeMode === 'online') this.onlineScene?.setTouchHorizontal(dir);
  }

  public setTouchSlide(down: boolean): void {
    if (this.activeMode === 'play') this.playScene?.setTouchSlide(down);
    else if (this.activeMode === 'online') this.onlineScene?.setTouchSlide(down);
  }

  public triggerJump(): void {
    if (this.activeMode === 'play') this.playScene?.triggerJump();
    else if (this.activeMode === 'online') this.onlineScene?.triggerJump();
  }

  public triggerAbility(): void {
    if (this.activeMode === 'play') this.playScene?.triggerAbility();
    else if (this.activeMode === 'online') this.onlineScene?.triggerAbility();
  }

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
    this.timeoutId = window.setTimeout(fn, 60);
  }

  private tick(): void {
    if (this.disposed) return;
    if (this.tabHidden) {
      this.timeoutId = window.setTimeout(() => this.scheduleNextFrame(), 250);
      return;
    }
    const now = performance.now();
    const cap = this.settings.fpsCap ?? 60;
    const minInterval = cap >= 120 ? 0 : Math.max(0, 1000 / cap - 1.2);
    if (!this.isSoftwareGl && minInterval > 0 && now - this.lastRenderMs < minInterval) {
      this.scheduleNextFrame();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.lastRenderMs = now;
    this.elapsedSec += dt;

    if (this.activeMode === 'menu' && this.menuScene) {
      this.menuScene.update(dt, this.elapsedSec);
      this.renderer.render(this.menuScene.scene, this.menuScene.camera);
    } else if (this.activeMode === 'play' && this.playScene) {
      this.playScene.update(dt, this.elapsedSec);
      this.renderer.render(this.playScene.scene, this.playScene.camera);
    } else if (this.activeMode === 'online' && this.onlineScene) {
      this.onlineScene.update(dt, this.elapsedSec);
      this.renderer.render(this.onlineScene.scene, this.onlineScene.camera);
    }

    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timeoutId);
    window.removeEventListener('resize', this.handleResize);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibility);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.teardownActiveScenes();
    this.renderer?.dispose();
  }
}
