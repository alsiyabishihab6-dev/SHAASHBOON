import Phaser from 'phaser';
import { GameSettings, OnlineGameMode, OnlineRoomStatePayload, WorldBiome } from '../types';
import { MenuScene } from './MenuScene';
import { OnlineBossScene, OnlineBossSceneCallbacks } from './OnlineBossScene';
import { PlayScene, PlaySceneCallbacks } from './PlayScene';

/**
 * Bridge wrapping a Phaser.Game instance inside the React container,
 * handling MenuScene <-> PlayScene <-> OnlineBossScene transitions, pause, settings,
 * character switching, and Android Portrait/Landscape touch controls cleanly.
 */
export class PhaserGameHost {
  private game: Phaser.Game;
  private selectedCharacterId: string;
  private settings: GameSettings;
  private callbacks: PlaySceneCallbacks;
  private currentMode: 'menu' | 'play' | 'online' = 'menu';

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    mountEl: HTMLElement,
    initialCharacterId: string,
    initialSettings: GameSettings,
    callbacks: PlaySceneCallbacks
  ) {
    this.selectedCharacterId = initialCharacterId;
    this.settings = initialSettings;
    this.callbacks = callbacks;

    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: mountEl,
      width: mountEl.clientWidth || window.innerWidth,
      height: mountEl.clientHeight || window.innerHeight,
      backgroundColor: '#0f172a',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 1350 },
          debug: false,
        },
      },
      render: {
        antialias: true,
        roundPixels: false,
      },
      scene: [MenuScene, PlayScene, OnlineBossScene],
    });

    this.game.events.once('ready', () => {
      const menu = this.getMenuScene();
      if (menu) {
        menu.setSelectedCharacter(this.selectedCharacterId);
      }
      const w = mountEl.clientWidth || window.innerWidth;
      const h = mountEl.clientHeight || window.innerHeight;
      if (w > 0 && h > 0) {
        this.game.scale.resize(w, h);
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        const w = mountEl.clientWidth;
        const h = mountEl.clientHeight;
        if (w > 0 && h > 0 && this.game?.scale) {
          this.game.scale.resize(w, h);
        }
      });
      this.resizeObserver.observe(mountEl);
    }
  }

  private getMenuScene(): MenuScene | null {
    return (this.game.scene.getScene('MenuScene') as MenuScene | undefined) ?? null;
  }

  private getPlayScene(): PlayScene | null {
    return (this.game.scene.getScene('PlayScene') as PlayScene | undefined) ?? null;
  }

  private getOnlineScene(): OnlineBossScene | null {
    return (this.game.scene.getScene('OnlineBossScene') as OnlineBossScene | undefined) ?? null;
  }

  public startLevel(levelId: number): void {
    this.currentMode = 'play';
    this.game.scene.stop('MenuScene');
    this.game.scene.stop('OnlineBossScene');
    this.game.scene.stop('PlayScene');
    this.game.scene.start('PlayScene', {
      levelId,
      characterId: this.selectedCharacterId,
      settings: this.settings,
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
    this.currentMode = 'online';
    this.game.scene.stop('MenuScene');
    this.game.scene.stop('PlayScene');
    this.game.scene.stop('OnlineBossScene');
    this.game.scene.start('OnlineBossScene', {
      localUid: opts.localUid,
      localUsername: opts.localUsername,
      characterId: this.selectedCharacterId,
      mode: opts.mode,
      biome: opts.biome,
      bossNameAr: opts.bossNameAr,
      settings: this.settings,
      callbacks: opts.callbacks,
    });
  }

  public updateOnlineArenaState(state: OnlineRoomStatePayload): void {
    if (this.currentMode !== 'online') return;
    this.getOnlineScene()?.applyServerRoomState(state);
  }

  public showMainMenu(): void {
    this.currentMode = 'menu';
    this.game.scene.stop('PlayScene');
    this.game.scene.stop('OnlineBossScene');
    this.game.scene.start('MenuScene', {
      characterId: this.selectedCharacterId,
    });
  }

  public setPaused(paused: boolean): void {
    if (this.currentMode !== 'play') return;
    this.getPlayScene()?.setPaused(paused);
  }

  public setSelectedCharacter(characterId: string, forceRebuild = false): void {
    this.selectedCharacterId = characterId;
    if (this.currentMode === 'menu') {
      this.getMenuScene()?.setSelectedCharacter(characterId, forceRebuild);
    } else if (this.currentMode === 'play') {
      this.getPlayScene()?.setSelectedCharacter(characterId, forceRebuild);
    } else {
      this.getOnlineScene()?.setSelectedCharacter(characterId);
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.currentMode === 'play') {
      this.getPlayScene()?.updateSettings(settings);
    } else if (this.currentMode === 'online') {
      this.getOnlineScene()?.updateSettings(settings);
    }
  }

  public setTouchHorizontal(dir: number): void {
    if (this.currentMode === 'play') {
      this.getPlayScene()?.setTouchHorizontal(dir);
    } else if (this.currentMode === 'online') {
      this.getOnlineScene()?.setTouchHorizontal(dir);
    }
  }

  public setTouchSlide(down: boolean): void {
    if (this.currentMode === 'play') {
      this.getPlayScene()?.setTouchSlide(down);
    } else if (this.currentMode === 'online') {
      this.getOnlineScene()?.setTouchSlide(down);
    }
  }

  public triggerJump(): void {
    if (this.currentMode === 'play') {
      this.getPlayScene()?.triggerJump();
    } else if (this.currentMode === 'online') {
      this.getOnlineScene()?.triggerJump();
    }
  }

  public triggerAbility(): void {
    if (this.currentMode === 'play') {
      this.getPlayScene()?.triggerAbility();
    } else if (this.currentMode === 'online') {
      this.getOnlineScene()?.triggerAbility();
    }
  }

  public dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.game.destroy(true);
  }
}
