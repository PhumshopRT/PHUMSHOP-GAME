import Phaser from 'phaser';
import { BattleBridge, BattleScene } from './BattleScene';

export function createBattleGame(
  parentEl: HTMLElement,
  bridge: BattleBridge
): { game: Phaser.Game; scene: BattleScene } {
  const scene = new BattleScene();
  scene.setBridge(bridge);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: parentEl,
    width: 460,
    height: 296,
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    backgroundColor: '#14121d',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    input: {
      activePointers: 3
    },
    scene: [scene]
  });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        if (game.scale) game.scale.refresh();
      });
    });
    ro.observe(parentEl);
  }

  return { game, scene };
}
