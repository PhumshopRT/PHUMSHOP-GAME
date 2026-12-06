import Phaser from 'phaser';

export type FeedbackTier = 'small' | 'medium' | 'large';

export class FeelController {
  private trauma = 0;
  private elapsed = 0;
  private readonly decay = 1.6;
  private hitStopId = 0;
  private shakeStrength = 0.8;
  private reduceFlash = false;
  private lastFlashTime = 0;

  public configure(shakeStrength: number, reduceFlash: boolean): void {
    this.shakeStrength = Math.max(0, Math.min(1, shakeStrength));
    this.reduceFlash = reduceFlash;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.max(0, Math.min(1, this.trauma + amount));
  }

  public triggerTier(scene: Phaser.Scene, tier: FeedbackTier): void {
    if (tier === 'small') {
      this.addTrauma(0.14);
    } else if (tier === 'medium') {
      this.addTrauma(0.32);
      this.hitStop(scene, 40, 0.15);
    } else {
      this.addTrauma(0.75);
      this.hitStop(scene, 95, 0.08);
    }
  }

  public hitStop(scene: Phaser.Scene, durationMs = 70, slowScale = 0.1): void {
    this.hitStopId += 1;
    const myId = this.hitStopId;
    scene.time.timeScale = slowScale;
    window.setTimeout(() => {
      if (myId === this.hitStopId && scene.sys?.isActive()) {
        scene.time.timeScale = 1;
      }
    }, durationMs);
  }

  public flashCamera(scene: Phaser.Scene, colorHex = 0xffffff, durationMs = 110): void {
    if (this.reduceFlash) return;
    const now = performance.now();
    // WCAG 2.3.1: keep bright full-screen flashes <= 3 per second
    if (now - this.lastFlashTime < 360) return;
    this.lastFlashTime = now;
    const r = (colorHex >> 16) & 255;
    const g = (colorHex >> 8) & 255;
    const b = colorHex & 255;
    scene.cameras.main.flash(durationMs, r, g, b, true);
  }

  public popSprite(scene: Phaser.Scene, target: Phaser.GameObjects.Sprite): void {
    scene.tweens.killTweensOf(target);
    target.setScale(1.24, 0.78);
    scene.tweens.add({
      targets: target,
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: 'Back.easeOut'
    });
  }

  public update(scene: Phaser.Scene, realDtSec: number): void {
    const cam = scene.cameras.main;
    if (!cam) return;
    if (this.trauma <= 0) {
      cam.scrollX = 0;
      cam.scrollY = 0;
      return;
    }
    this.trauma = Math.max(0, this.trauma - this.decay * realDtSec);
    this.elapsed += realDtSec * 32;
    const shake = this.trauma * this.trauma * this.shakeStrength;
    const maxOffset = 7;
    cam.scrollX = Math.round(maxOffset * shake * Math.sin(this.elapsed * 1.7));
    cam.scrollY = Math.round(maxOffset * 0.7 * shake * Math.sin(this.elapsed * 2.3));
    if (this.trauma === 0) {
      cam.scrollX = 0;
      cam.scrollY = 0;
    }
  }
}
