import Phaser from 'phaser';
import { ClassId, RosterCatalog, StageId } from '../types/game';
import {
  generateAllyPlaceholderCanvas,
  generateEnemyPlaceholderCanvas,
  getSlotIconFallbackUrl
} from './PixelArtFallback';

export interface PixelFxEntry {
  key: string;
  path: string;
  w: number;
  h: number;
  frames: number;
  fps: number;
  loop: boolean;
  pivotX: number;
  pivotY: number;
}

export const PIXELFX_SPECS: PixelFxEntry[] = [
  { key: 'sword-slash', path: './assets/fx/melee/sword-slash/sword-slash.png', w: 136, h: 104, frames: 13, fps: 16, loop: false, pivotX: 44, pivotY: 92 },
  { key: 'double-slash', path: './assets/fx/melee/double-slash/double-slash.png', w: 164, h: 108, frames: 14, fps: 16, loop: false, pivotX: 44, pivotY: 92 },
  { key: 'thrust', path: './assets/fx/melee/thrust/thrust.png', w: 196, h: 76, frames: 13, fps: 16, loop: false, pivotX: 34, pivotY: 62 },
  { key: 'heavy-cleave', path: './assets/fx/melee/heavy-cleave/heavy-cleave.png', w: 208, h: 116, frames: 31, fps: 16, loop: false, pivotX: 68, pivotY: 96 },
  { key: 'hit-spark', path: './assets/fx/impacts/hit-spark/hit-spark.png', w: 136, h: 80, frames: 9, fps: 16, loop: false, pivotX: 44, pivotY: 64 },
  { key: 'crit-hit', path: './assets/fx/impacts/crit-hit/crit-hit.png', w: 216, h: 136, frames: 15, fps: 16, loop: false, pivotX: 84, pivotY: 106 },
  { key: 'shield-block', path: './assets/fx/impacts/shield-block/shield-block.png', w: 148, h: 104, frames: 19, fps: 16, loop: false, pivotX: 40, pivotY: 88 },
  { key: 'ground-slam', path: './assets/fx/impacts/ground-slam/ground-slam.png', w: 288, h: 208, frames: 52, fps: 16, loop: false, pivotX: 144, pivotY: 164 },
  { key: 'fireball', path: './assets/fx/fire/fireball/fireball.png', w: 136, h: 56, frames: 19, fps: 16, loop: true, pivotX: 112, pivotY: 28 },
  { key: 'frost-nova', path: './assets/fx/ice/frost-nova/frost-nova.png', w: 288, h: 192, frames: 55, fps: 16, loop: false, pivotX: 144, pivotY: 150 },
  { key: 'zap-hit', path: './assets/fx/lightning/zap-hit/zap-hit.png', w: 144, h: 112, frames: 15, fps: 16, loop: false, pivotX: 76, pivotY: 56 },
  { key: 'heal', path: './assets/fx/holy/heal/heal.png', w: 80, h: 104, frames: 31, fps: 16, loop: false, pivotX: 40, pivotY: 92 },
  { key: 'poof', path: './assets/fx/spawn/poof/poof.png', w: 112, h: 92, frames: 27, fps: 16, loop: false, pivotX: 56, pivotY: 80 },
  { key: 'coin-drop', path: './assets/fx/spawn/coin-drop/coin-drop.png', w: 160, h: 88, frames: 49, fps: 16, loop: false, pivotX: 80, pivotY: 78 },
  { key: 'level-up', path: './assets/fx/ui/level-up/level-up.png', w: 176, h: 138, frames: 52, fps: 16, loop: false, pivotX: 88, pivotY: 114 },
  { key: 'collect-burst', path: './assets/fx/pickups/collect-burst/collect-burst.png', w: 112, h: 108, frames: 23, fps: 16, loop: false, pivotX: 56, pivotY: 94 },
  { key: 'heart-lost', path: './assets/fx/ui/heart-lost/heart-lost.png', w: 96, h: 88, frames: 25, fps: 16, loop: false, pivotX: 48, pivotY: 34 }
];

export const PIXELFX_MAP: Record<string, PixelFxEntry> = Object.fromEntries(
  PIXELFX_SPECS.map((e) => [e.key, e])
);

const ROW_RANGES: Array<{ state: string; start: number; end: number; fps: number; repeat: number }> = [
  { state: 'idle', start: 0, end: 3, fps: 5, repeat: -1 },
  { state: 'walk', start: 4, end: 7, fps: 8, repeat: -1 },
  { state: 'attack', start: 8, end: 11, fps: 12, repeat: 0 },
  { state: 'hit', start: 12, end: 13, fps: 10, repeat: 0 },
  { state: 'absorb', start: 14, end: 15, fps: 8, repeat: 0 },
  { state: 'skill', start: 16, end: 19, fps: 10, repeat: 0 }
];

export function preloadAllPixelFx(scene: Phaser.Scene): void {
  for (const fx of PIXELFX_SPECS) {
    const texKey = `fx_${fx.key}`;
    if (!scene.textures.exists(texKey)) {
      scene.load.spritesheet(texKey, fx.path, {
        frameWidth: fx.w,
        frameHeight: fx.h
      });
    }
  }
}

export function registerPixelFxAnimations(scene: Phaser.Scene): void {
  for (const fx of PIXELFX_SPECS) {
    const texKey = `fx_${fx.key}`;
    const animKey = `anim_fx_${fx.key}`;
    if (!scene.textures.exists(texKey) || scene.anims.exists(animKey)) continue;
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(texKey, {
        start: 0,
        end: fx.frames - 1
      }),
      frameRate: fx.fps,
      repeat: fx.loop ? -1 : 0
    });
  }
}

let availableMapIds: StageId[] = [];

export async function resolveAvailableStageMaps(): Promise<StageId[]> {
  try {
    const res = await fetch('./assets/maps/maps_manifest.json');
    if (res.ok && res.headers.get('content-type')?.includes('json')) {
      const json = (await res.json()) as { maps?: StageId[] };
      if (Array.isArray(json.maps)) {
        availableMapIds = json.maps;
        return availableMapIds;
      }
    }
  } catch {
    // Fallback to procedural biome backgrounds cleanly
  }
  availableMapIds = [];
  return availableMapIds;
}

export function preloadCodexAtlasesIfPresent(scene: Phaser.Scene, catalog: RosterCatalog): void {
  scene.load.on('loaderror', () => {
    // Missing sheets or maps gracefully fall back to procedural pixel textures
  });
  for (const stageId of availableMapIds) {
    const mapKey = `map_${stageId}`;
    if (!scene.textures.exists(mapKey)) {
      scene.load.image(mapKey, `./assets/maps/${stageId}.png`);
    }
  }
  if (catalog.source !== 'codex_manifest') return;
  for (const ally of catalog.allies) {
    const key = `unit_${ally.id}`;
    if (!scene.textures.exists(key)) {
      scene.load.atlas(key, `./${ally.assets.sheet}`, `./${ally.assets.atlas}`);
    }
  }
  for (const enemy of [...catalog.enemies, ...catalog.bosses]) {
    const key = `unit_${enemy.id}`;
    if (!scene.textures.exists(key)) {
      scene.load.atlas(key, `./${enemy.assets.sheet}`, `./${enemy.assets.atlas}`);
    }
  }
}

export function ensureUnitTexturesAndAnims(scene: Phaser.Scene, catalog: RosterCatalog): void {
  const registerAnimsForAtlasOrSheet = (key: string, isAtlas: boolean) => {
    const rowPrefixes: Array<{ state: string; frames: string[]; fps: number; repeat: number }> = [
      { state: 'idle', frames: ['idle_0', 'idle_1', 'idle_2', 'idle_3'], fps: 5, repeat: -1 },
      { state: 'walk', frames: ['walk_0', 'walk_1', 'walk_2', 'walk_3'], fps: 8, repeat: -1 },
      { state: 'attack', frames: ['attack_0', 'attack_1', 'attack_2', 'attack_3'], fps: 12, repeat: 0 },
      { state: 'hit', frames: ['hit_0', 'hit_1'], fps: 10, repeat: 0 },
      { state: 'absorb', frames: ['absorb_0', 'absorb_1'], fps: 8, repeat: 0 },
      { state: 'skill', frames: ['skill_0', 'skill_1', 'skill_2', 'skill_3'], fps: 10, repeat: 0 }
    ];

    if (isAtlas) {
      for (const r of rowPrefixes) {
        const animKey = `${key}:${r.state}`;
        if (scene.anims.exists(animKey)) continue;
        const validFrames = r.frames
          .filter((f) => scene.textures.get(key).has(f))
          .map((frame) => ({ key, frame }));
        if (validFrames.length > 0) {
          scene.anims.create({
            key: animKey,
            frames: validFrames,
            frameRate: r.fps,
            repeat: r.repeat
          });
        }
      }
      return;
    }

    for (const r of ROW_RANGES) {
      const animKey = `${key}:${r.state}`;
      if (scene.anims.exists(animKey)) continue;
      scene.anims.create({
        key: animKey,
        frames: scene.anims.generateFrameNumbers(key, { start: r.start, end: r.end }),
        frameRate: r.fps,
        repeat: r.repeat
      });
    }
  };

  for (const ally of catalog.allies) {
    const key = `unit_${ally.id}`;
    if (scene.textures.exists(key)) {
      const isAtlas = scene.textures.get(key).has('idle_0');
      registerAnimsForAtlasOrSheet(key, isAtlas);
    } else {
      const canvas = generateAllyPlaceholderCanvas(ally);
      scene.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
        frameWidth: ally.assets.frame_w || (ally.class === 'cavalry' ? 64 : 48),
        frameHeight: ally.assets.frame_h || 48
      });
      registerAnimsForAtlasOrSheet(key, false);
    }
  }

  for (const enemy of [...catalog.enemies, ...catalog.bosses]) {
    const key = `unit_${enemy.id}`;
    if (scene.textures.exists(key)) {
      const isAtlas = scene.textures.get(key).has('idle_0');
      registerAnimsForAtlasOrSheet(key, isAtlas);
    } else {
      const canvas = generateEnemyPlaceholderCanvas(enemy);
      scene.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
        frameWidth: enemy.assets.frame_w || (enemy.is_boss ? 80 : 48),
        frameHeight: enemy.assets.frame_h || (enemy.is_boss ? 80 : 48)
      });
      registerAnimsForAtlasOrSheet(key, false);
    }
  }
}

const resolvedSlotIcons = new Map<ClassId, string>();

async function inspectCodexSlotIcon(url: string, minCoverage = 0.14): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const src = document.createElement('canvas');
      src.width = img.width;
      src.height = img.height;
      const sctx = src.getContext('2d');
      if (!sctx) {
        resolve(null);
        return;
      }
      sctx.drawImage(img, 0, 0);
      const data = sctx.getImageData(0, 0, img.width, img.height).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 20) opaque += 1;
      }
      const coverage = opaque / (img.width * img.height);
      resolve(coverage >= minCoverage ? url : null);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function resolveSlotIconUrls(catalog?: RosterCatalog): Promise<Record<ClassId, string>> {
  const classes: ClassId[] = [
    'warrior',
    'archer',
    'spearman',
    'mage',
    'cavalry',
    'duelist',
    'jester'
  ];

  await Promise.all(
    classes.map(async (cls) => {
      if (resolvedSlotIcons.has(cls)) return;
      const customUrl = await inspectCodexSlotIcon(`./assets/ui/slots/symbol_${cls}.png`, 0.04);
      if (customUrl) {
        resolvedSlotIcons.set(cls, customUrl);
        return;
      }
      if (catalog?.source === 'codex_manifest') {
        const realUrl = await inspectCodexSlotIcon(`./assets/icons/slots/symbol_${cls}_32.png`);
        if (realUrl) {
          resolvedSlotIcons.set(cls, realUrl);
          return;
        }
      }
      resolvedSlotIcons.set(cls, getSlotIconFallbackUrl(cls));
    })
  );

  return Object.fromEntries(resolvedSlotIcons.entries()) as Record<ClassId, string>;
}
