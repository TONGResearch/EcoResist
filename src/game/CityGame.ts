import Phaser from 'phaser';
import { CityMapScene, type DistrictEffect, type MapStatus } from './CityMapScene';

export class CityGame {
  private readonly scene: CityMapScene;
  private readonly game: Phaser.Game;

  constructor(parent: HTMLElement, status: MapStatus) {
    this.scene = new CityMapScene();
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: '#0b2529',
      transparent: false,
      scene: this.scene,
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: true,
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: '100%',
        height: '100%',
      },
      input: {
        activePointers: 2,
      },
    });
    this.game.events.once(Phaser.Core.Events.READY, () => {
      this.scene.setStatus(status);
      if (status.view) this.scene.restoreView(status.view);
    });
  }

  update(status: MapStatus): void {
    this.scene.setStatus(status);
  }

  zoomIn(): void {
    this.scene.changeZoom(0.2);
  }

  zoomOut(): void {
    this.scene.changeZoom(-0.2);
  }

  resetView(): void {
    this.scene.resetView();
  }

  playEffect(effect: DistrictEffect): void {
    this.scene.playDistrictEffect(effect);
  }

  destroy(): void {
    this.game.destroy(true);
  }
}
