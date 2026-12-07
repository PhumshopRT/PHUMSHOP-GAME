import Phaser from 'phaser';
import { StageId } from '../types/game';

interface AmbientParticle {
  node: Phaser.GameObjects.Rectangle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  freq: number;
  amp: number;
  baseAlpha: number;
  baseW: number;
  baseH: number;
  mode: 'fall' | 'rise' | 'wind';
}

interface CanopyFlecks {
  node: Phaser.GameObjects.Rectangle;
  originX: number;
  originY: number;
  phase: number;
  speed: number;
  ampX: number;
  twinkle: boolean;
  baseAlpha: number;
}

const ARENA_W = 460;
const ARENA_H = 296;

export class AmbientStageFX {
  private scene: Phaser.Scene;
  private particles: AmbientParticle[] = [];
  private flecks: CanopyFlecks[] = [];
  private currentStage: StageId | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public setStage(stageId: StageId): void {
    if (this.currentStage === stageId) return;
    this.currentStage = stageId;
    this.clear();

    switch (stageId) {
      case 'open_forest':
        this.spawnOpenForest();
        break;
      case 'wasteland':
        this.spawnWasteland();
        break;
      case 'deep_cave':
        this.spawnRisingMotes([0x38bdf8, 0xc084fc, 0xe0f2fe, 0x67e8f9], 20, true);
        break;
      case 'lost_ruins':
        this.spawnRisingMotes([0x2dd4bf, 0xfde68a, 0x99f6e4, 0xfbbf24], 18, false);
        break;
      case 'crimson_hell':
        this.spawnRisingMotes([0xfb923c, 0xfde047, 0xef4444, 0xfca5a5], 24, false);
        break;
      case 'split_space':
        this.spawnSplitSpace();
        break;
    }
  }

  private clear(): void {
    for (const p of this.particles) p.node.destroy();
    for (const f of this.flecks) f.node.destroy();
    this.particles = [];
    this.flecks = [];
  }

  private spawnOpenForest(): void {
    // 1) Gentle breeze rustle flecks across tree crowns (horizon 18..82px)
    const canopyColors = [0x86efac, 0xbef264, 0x4ade80];
    for (let i = 0; i < 12; i++) {
      const ox = 20 + ((i * 39) % (ARENA_W - 40));
      const oy = 18 + ((i * 19) % 60);
      const col = canopyColors[i % canopyColors.length];
      const node = this.scene.add.rectangle(ox, oy, 4, 2, col, 0.55).setDepth(2);
      this.flecks.push({
        node,
        originX: ox,
        originY: oy,
        phase: i * 0.9,
        speed: 1.8 + (i % 3) * 0.45,
        ampX: 2.2,
        twinkle: false,
        baseAlpha: 0.55
      });
    }

    // 2) Falling drifting pixel leaves across the clearing
    const leafColors = [0x4ade80, 0x86efac, 0xa3e635, 0xfacc15];
    for (let i = 0; i < 20; i++) {
      const x = Math.random() * ARENA_W;
      const y = 34 + Math.random() * (ARENA_H - 54);
      const col = leafColors[i % leafColors.length];
      const w = i % 3 === 0 ? 4 : 3;
      const h = 2;
      const alpha = 0.85;
      const node = this.scene.add.rectangle(x, y, w, h, col, alpha).setDepth(62);
      this.particles.push({
        node,
        x,
        y,
        vx: -4 + Math.random() * 10,
        vy: 11 + Math.random() * 12,
        phase: Math.random() * Math.PI * 2,
        freq: 1.8 + Math.random() * 1.4,
        amp: 10 + Math.random() * 10,
        baseAlpha: alpha,
        baseW: w,
        baseH: h,
        mode: 'fall'
      });
    }
  }

  private spawnWasteland(): void {
    const sandColors = [0xfde68a, 0xe2c290, 0xd4a373, 0xf59e0b];
    for (let i = 0; i < 22; i++) {
      const x = Math.random() * ARENA_W;
      const y = 38 + Math.random() * (ARENA_H - 52);
      const isStreak = i % 2 === 0;
      const w = isStreak ? 5 : 2;
      const h = isStreak ? 1 : 2;
      const alpha = isStreak ? 0.42 : 0.62;
      const node = this.scene.add
        .rectangle(x, y, w, h, sandColors[i % sandColors.length], alpha)
        .setDepth(62);
      this.particles.push({
        node,
        x,
        y,
        vx: -(24 + Math.random() * 24),
        vy: 1.5 + Math.random() * 4,
        phase: Math.random() * Math.PI * 2,
        freq: 1.2 + Math.random() * 0.8,
        amp: 3.5,
        baseAlpha: alpha,
        baseW: w,
        baseH: h,
        mode: 'wind'
      });
    }
  }

  private spawnRisingMotes(colors: number[], count: number, caveGlints: boolean): void {
    for (let i = 0; i < count; i++) {
      const x = Math.random() * ARENA_W;
      const y = 72 + Math.random() * (ARENA_H - 80);
      const w = i % 4 === 0 ? 3 : 2;
      const h = 2;
      const alpha = 0.72;
      const node = this.scene.add.rectangle(x, y, w, h, colors[i % colors.length], alpha).setDepth(62);
      this.particles.push({
        node,
        x,
        y,
        vx: -4 + Math.random() * 8,
        vy: -(8 + Math.random() * 12),
        phase: Math.random() * Math.PI * 2,
        freq: 2.0 + Math.random(),
        amp: 6 + Math.random() * 6,
        baseAlpha: alpha,
        baseW: w,
        baseH: h,
        mode: 'rise'
      });
    }
    if (caveGlints) {
      for (let i = 0; i < 10; i++) {
        const ox = 24 + ((i * 43) % (ARENA_W - 48));
        const oy = 32 + ((i * 17) % 46);
        const node = this.scene.add.rectangle(ox, oy, 2, 2, 0x67e8f9, 0.6).setDepth(2);
        this.flecks.push({
          node,
          originX: ox,
          originY: oy,
          phase: i * 1.1,
          speed: 2.4,
          ampX: 0,
          twinkle: true,
          baseAlpha: 0.75
        });
      }
    }
  }

  private spawnSplitSpace(): void {
    this.spawnRisingMotes([0x67e8f9, 0xe879f9, 0xa855f7, 0xf8fafc], 16, false);
    for (let i = 0; i < 20; i++) {
      const ox = 10 + ((i * 23) % (ARENA_W - 20));
      const oy = 6 + ((i * 13) % 86);
      const col = i % 3 === 0 ? 0xe879f9 : 0xe0f2fe;
      const node = this.scene.add.rectangle(ox, oy, 2, 2, col, 0.75).setDepth(2);
      this.flecks.push({
        node,
        originX: ox,
        originY: oy,
        phase: i * 0.8,
        speed: 2.2 + (i % 4) * 0.4,
        ampX: 0,
        twinkle: true,
        baseAlpha: 0.8
      });
    }
  }

  public update(dt: number, reduceFlash = false): void {
    for (const f of this.flecks) {
      f.phase += dt * f.speed;
      if (f.ampX > 0) {
        f.node.setPosition(Math.round(f.originX + Math.sin(f.phase) * f.ampX), f.originY);
      }
      if (f.twinkle && !reduceFlash) {
        f.node.setAlpha(0.2 + ((Math.sin(f.phase) + 1) * 0.5) * (f.baseAlpha - 0.2));
      } else {
        f.node.setAlpha(f.baseAlpha);
      }
    }

    for (const p of this.particles) {
      p.phase += dt * p.freq;
      const flutterX = Math.sin(p.phase) * p.amp;
      p.x += (p.vx + flutterX) * dt;
      p.y += p.vy * dt;

      if (p.mode === 'fall') {
        // Tumbling pixel leaf silhouette aspect toggle
        if (Math.cos(p.phase * 1.6) > 0) {
          p.node.setSize(p.baseW, p.baseH);
        } else {
          p.node.setSize(p.baseH, p.baseW);
        }
        if (p.y > ARENA_H - 12 || p.x < -12 || p.x > ARENA_W + 12) {
          p.x = Math.random() * ARENA_W;
          p.y = 26 + Math.random() * 58;
        }
        const fade = p.y > 240 ? Math.max(0, (ARENA_H - 10 - p.y) / 46) : 1;
        p.node.setAlpha(p.baseAlpha * fade);
      } else if (p.mode === 'wind') {
        if (p.x < -14) {
          p.x = ARENA_W + 8;
          p.y = 38 + Math.random() * (ARENA_H - 52);
        }
        if (p.y > ARENA_H - 8) p.y = 44;
      } else {
        // Rising spores/embers
        if (p.y < 18 || p.x < -10 || p.x > ARENA_W + 10) {
          p.x = Math.random() * ARENA_W;
          p.y = ARENA_H - 10 - Math.random() * 40;
        }
        const fade = p.y < 52 ? Math.max(0, (p.y - 18) / 34) : 1;
        p.node.setAlpha(p.baseAlpha * fade);
      }

      p.node.setPosition(Math.round(p.x), Math.round(p.y));
    }
  }
}
