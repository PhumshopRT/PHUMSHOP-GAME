import Phaser from 'phaser';
import { PIXELFX_MAP } from './AssetLoader';

export class FxManager {
  private scene: Phaser.Scene;
  private activeFxCount = 0;
  private readonly maxConcurrentFx = 28;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public playFx(
    fxKey: string,
    x: number,
    y: number,
    options: { flipX?: boolean; scale?: number; depth?: number } = {}
  ): void {
    const spec = PIXELFX_MAP[fxKey];
    if (!spec) return;
    const animKey = `anim_fx_${fxKey}`;
    const texKey = `fx_${fxKey}`;
    if (!this.scene.anims.exists(animKey) || !this.scene.textures.exists(texKey)) return;
    if (this.activeFxCount >= this.maxConcurrentFx) return;

    const defaultScale =
      fxKey === 'ground-slam' || fxKey === 'frost-nova'
        ? 0.48
        : fxKey === 'level-up' || fxKey === 'heavy-cleave'
          ? 0.54
          : 0.6;

    const s = options.scale ?? defaultScale;
    const sprite = this.scene.add.sprite(Math.round(x), Math.round(y), texKey);
    sprite.setOrigin(spec.pivotX / spec.w, spec.pivotY / spec.h);
    sprite.setScale(s);
    sprite.setFlipX(Boolean(options.flipX));
    sprite.setDepth(options.depth ?? 60);

    this.activeFxCount += 1;
    sprite.play(animKey);

    if (spec.loop) {
      this.scene.time.delayedCall(650, () => {
        if (sprite.active) sprite.destroy();
        this.activeFxCount = Math.max(0, this.activeFxCount - 1);
      });
    } else {
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        sprite.destroy();
        this.activeFxCount = Math.max(0, this.activeFxCount - 1);
      });
    }
  }

  public spawnDamageNumber(
    x: number,
    y: number,
    value: number,
    kind: 'normal' | 'crit' | 'heal' | 'gold'
  ): void {
    const prefix = kind === 'heal' ? '+' : kind === 'gold' ? '+' : '';
    const suffix = kind === 'gold' ? 'g' : kind === 'crit' ? '!' : '';
    const color =
      kind === 'crit'
        ? '#fde047'
        : kind === 'heal'
          ? '#4ade80'
          : kind === 'gold'
            ? '#fbbf24'
            : '#f8fafc';

    const txt = this.scene.add
      .text(Math.round(x), Math.round(y - 20), `${prefix}${value}${suffix}`, {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: kind === 'crit' ? '10px' : '8px',
        color,
        stroke: '#14121d',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(80);

    this.scene.tweens.add({
      targets: txt,
      y: Math.round(y - 42),
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy()
    });
  }

  public spawnProjectile(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cls: string
  ): void {
    if (cls === 'mage' && this.scene.textures.exists('fx_fireball')) {
      const fx = this.scene.add.sprite(x1, y1, 'fx_fireball').setScale(0.32).setDepth(55);
      if (x2 < x1) fx.setFlipX(true);
      if (this.scene.anims.exists('anim_fx_fireball')) fx.play('anim_fx_fireball');
      this.scene.tweens.add({
        targets: fx,
        x: x2,
        y: y2,
        duration: 180,
        onComplete: () => fx.destroy()
      });
      return;
    }

    const bolt = this.scene.add
      .rectangle(x1, y1, 8, 2, cls === 'jester' ? 0xf472b6 : 0xfef08a)
      .setDepth(55);
    bolt.setStrokeStyle(1, 0x181425);
    this.scene.tweens.add({
      targets: bolt,
      x: x2,
      y: y2,
      duration: 140,
      onComplete: () => bolt.destroy()
    });
  }
}
