import { FACTIONS } from '../data/factions';
import { ClassId, EnemyDef, FactionId, UnitDef } from '../types/game';

const OUTLINE = '#181425';

const CLASS_PRIMARY: Record<ClassId, [string, string, string]> = {
  warrior: ['#64748b', '#94a3b8', '#e2e8f0'],
  archer: ['#15803d', '#22c55e', '#86efac'],
  spearman: ['#b45309', '#f59e0b', '#fde68a'],
  mage: ['#6d28d9', '#a855f7', '#e9d5ff'],
  cavalry: ['#1d4ed8', '#3b82f6', '#93c5fd'],
  duelist: ['#9f1239', '#f43f5e', '#fecdd3'],
  jester: ['#be185d', '#ec4899', '#fbcfe8']
};

function hexToRamp(hex: string): [string, string, string] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (rr: number, gg: number, bb: number) =>
    `#${[clamp(rr), clamp(gg), clamp(bb)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  return [
    toHex(r * 0.65, g * 0.65, b * 0.72),
    toHex(r, g, b),
    toHex(r + (255 - r) * 0.45, g + (255 - g) * 0.45, b + (255 - b) * 0.45)
  ];
}

function getUnitRamp(def: UnitDef): [string, string, string] {
  if (def.faction && FACTIONS[def.faction as FactionId]) {
    return hexToRamp(FACTIONS[def.faction as FactionId].color);
  }
  return CLASS_PRIMARY[def.class];
}

function drawOutlinedPixel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  outlineColor = OUTLINE
): void {
  ctx.fillStyle = outlineColor;
  ctx.fillRect(x - 1, y, w + 2, h);
  ctx.fillRect(x, y - 1, w, h + 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawHumanoidFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  def: UnitDef,
  row: number,
  col: number
): void {
  const isCavalry = def.class === 'cavalry';
  const cx = ox + (isCavalry ? 32 : 24);
  const baseFootY = oy + 44;

  const bob = row === 0 ? (col === 1 || col === 2 ? -1 : 0) : row === 1 ? (col % 2 === 1 ? -2 : 0) : 0;
  const walkStep = row === 1 ? (col === 0 ? 2 : col === 2 ? -2 : 0) : 0;
  const lunge = row === 2 ? (col === 1 ? 4 : col === 2 ? 2 : col === 0 ? -2 : 0) : 0;
  const recoil = row === 3 && col < 2 ? -2 : 0;
  const absorbLift = row === 3 && col >= 2 ? (col === 2 ? 2 : -3) : 0;
  const skillLift = row === 4 ? -2 : 0;

  const [dark, mid, light] = getUnitRamp(def);
  const accent = def.faction ? FACTIONS[def.faction].accent : '#facc15';
  const skinBase = def.faction === 'undead' ? '#cbd5e1' : def.faction === 'abyss' ? '#a5b4fc' : '#f4c09e';
  const skinDark = def.faction === 'undead' ? '#94a3b8' : def.faction === 'abyss' ? '#6366f1' : '#d69072';

  const bodyX = cx + lunge + recoil;
  const footY = baseFootY + bob + absorbLift + skillLift;

  if (def.tier >= 3) {
    const capeLen = def.tier >= 4 ? 13 : 9;
    drawOutlinedPixel(ctx, bodyX - 9, footY - 17, 5, capeLen, dark);
    ctx.fillStyle = accent;
    ctx.fillRect(bodyX - 8, footY - 16, 2, capeLen - 2);
  }
  if (def.tier >= 5) {
    drawOutlinedPixel(ctx, bodyX - 14, footY - 22, 6, 8, '#67e8f9');
    ctx.fillStyle = '#f0abfc';
    ctx.fillRect(bodyX - 13, footY - 20, 4, 4);
  }

  if (isCavalry) {
    const mountColor = def.faction === 'abyss' ? '#312e81' : def.faction === 'engineer' ? '#b45309' : '#7c4a2d';
    const mountLight = def.faction === 'abyss' ? '#6366f1' : def.faction === 'engineer' ? '#fbbf24' : '#a86b44';
    drawOutlinedPixel(ctx, bodyX - 12, footY - 13, 22, 9, mountColor);
    ctx.fillStyle = mountLight;
    ctx.fillRect(bodyX - 10, footY - 12, 16, 3);
    drawOutlinedPixel(ctx, bodyX + 8, footY - 18, 6, 8, mountColor);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bodyX + 12, footY - 16, 1, 1);
    drawOutlinedPixel(ctx, bodyX - 10 + walkStep, footY - 5, 3, 5, mountColor);
    drawOutlinedPixel(ctx, bodyX + 6 - walkStep, footY - 5, 3, 5, mountColor);
  }

  const riderOffsetY = isCavalry ? -8 : 0;
  const ry = footY + riderOffsetY;

  if (!isCavalry) {
    drawOutlinedPixel(ctx, bodyX - 4 + walkStep, ry - 6, 3, 6, '#334155');
    drawOutlinedPixel(ctx, bodyX + 1 - walkStep, ry - 6, 3, 6, '#1e293b');
  }

  drawOutlinedPixel(ctx, bodyX - 5, ry - 14, 10, 8, mid);
  ctx.fillStyle = light;
  ctx.fillRect(bodyX - 4, ry - 13, 4, 3);
  ctx.fillStyle = dark;
  ctx.fillRect(bodyX + 1, ry - 10, 4, 4);
  if (def.tier >= 2) {
    ctx.fillStyle = accent;
    ctx.fillRect(bodyX - 5, ry - 10, 10, 1);
  }

  drawOutlinedPixel(ctx, bodyX - 5, ry - 24, 10, 9, skinBase);
  ctx.fillStyle = skinDark;
  ctx.fillRect(bodyX - 5, ry - 17, 10, 2);
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(bodyX, ry - 21, 2, 2);
  ctx.fillRect(bodyX + 3, ry - 21, 2, 2);
  if (def.tier >= 4) {
    ctx.fillStyle = accent;
    ctx.fillRect(bodyX + 3, ry - 21, 1, 1);
  }

  if (def.class === 'warrior') {
    drawOutlinedPixel(ctx, bodyX - 6, ry - 26, 12, 4, '#94a3b8');
    if (def.tier >= 2) drawOutlinedPixel(ctx, bodyX - 2, ry - 29, 4, 3, accent);
  } else if (def.class === 'archer') {
    drawOutlinedPixel(ctx, bodyX - 6, ry - 26, 11, 5, dark);
    ctx.fillStyle = light;
    ctx.fillRect(bodyX - 4, ry - 25, 7, 2);
    if (def.tier >= 2) drawOutlinedPixel(ctx, bodyX - 7, ry - 29, 4, 3, accent);
  } else if (def.class === 'spearman') {
    drawOutlinedPixel(ctx, bodyX - 5, ry - 26, 10, 4, '#cbd5e1');
    drawOutlinedPixel(ctx, bodyX - 3, ry - 30, 3, 4, '#ef4444');
  } else if (def.class === 'mage') {
    drawOutlinedPixel(ctx, bodyX - 7, ry - 26, 14, 3, mid);
    drawOutlinedPixel(ctx, bodyX - 4, ry - 32, 8, 6, dark);
    ctx.fillStyle = accent;
    ctx.fillRect(bodyX - 1, ry - 30, 2, 2);
  } else if (def.class === 'cavalry') {
    drawOutlinedPixel(ctx, bodyX - 5, ry - 27, 10, 4, '#e2e8f0');
    drawOutlinedPixel(ctx, bodyX - 4, ry - 31, 4, 4, accent);
  } else if (def.class === 'duelist') {
    drawOutlinedPixel(ctx, bodyX - 6, ry - 25, 11, 3, '#1e293b');
    drawOutlinedPixel(ctx, bodyX - 8, ry - 15, 4, 4, mid);
  } else if (def.class === 'jester') {
    drawOutlinedPixel(ctx, bodyX - 7, ry - 28, 5, 4, '#ec4899');
    drawOutlinedPixel(ctx, bodyX + 2, ry - 28, 5, 4, '#22d3ee');
    ctx.fillStyle = '#fde047';
    ctx.fillRect(bodyX - 7, ry - 28, 1, 1);
    ctx.fillRect(bodyX + 6, ry - 28, 1, 1);
  }

  if (def.tier >= 5) {
    drawOutlinedPixel(ctx, bodyX - 5, ry - 35, 10, 2, '#67e8f9');
    ctx.fillStyle = '#fde047';
    ctx.fillRect(bodyX - 2, ry - 36, 4, 2);
  }

  const swing = row === 2 && col === 1 ? 5 : row === 2 && col === 2 ? 3 : 0;
  if (def.class === 'warrior') {
    drawOutlinedPixel(ctx, bodyX + 4 + swing, ry - 14, 5, 8, accent);
    ctx.fillStyle = mid;
    ctx.fillRect(bodyX + 5 + swing, ry - 13, 3, 6);
    drawOutlinedPixel(ctx, bodyX + 6 + swing, ry - 22, 3, 10, '#e2e8f0');
  } else if (def.class === 'archer') {
    drawOutlinedPixel(ctx, bodyX + 6, ry - 18, 2, 12, '#a16207');
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(bodyX + 5, ry - 16, 1, 8);
    if (row === 2) drawOutlinedPixel(ctx, bodyX + 8 + swing, ry - 13, 6, 2, '#f8fafc');
  } else if (def.class === 'spearman') {
    const spearX = bodyX + 2 + swing * 2;
    drawOutlinedPixel(ctx, spearX, ry - 13, 15, 2, '#92400e');
    drawOutlinedPixel(ctx, spearX + 13, ry - 14, 4, 4, '#e2e8f0');
  } else if (def.class === 'mage') {
    drawOutlinedPixel(ctx, bodyX + 6, ry - 20, 2, 16, '#78350f');
    drawOutlinedPixel(ctx, bodyX + 5, ry - 23, 4, 4, def.attack_type === 'heal' ? '#4ade80' : '#38bdf8');
  } else if (def.class === 'cavalry') {
    drawOutlinedPixel(ctx, bodyX + 4 + swing * 2, ry - 13, 18, 2, '#e2e8f0');
    drawOutlinedPixel(ctx, bodyX + 6, ry - 15, 3, 4, accent);
  } else if (def.class === 'duelist') {
    drawOutlinedPixel(ctx, bodyX + 5 + swing, ry - 16, 7, 2, '#f8fafc');
    drawOutlinedPixel(ctx, bodyX - 10, ry - 14, 6, 2, '#cbd5e1');
  } else if (def.class === 'jester') {
    drawOutlinedPixel(ctx, bodyX + 6, ry - 18, 2, 13, '#7e22ce');
    drawOutlinedPixel(ctx, bodyX + 5, ry - 21, 4, 4, '#fde047');
  }

  if (row === 3 && col === 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(bodyX - 7, ry - 26, 14, 24);
  }
  if ((row === 3 && col >= 2) || row === 4) {
    ctx.fillStyle = def.tier >= 5 ? '#67e8f9' : '#fde047';
    ctx.fillRect(bodyX - 9, ry - 24, 2, 2);
    ctx.fillRect(bodyX + 8, ry - 20, 2, 2);
    ctx.fillRect(bodyX, ry - 34, 2, 2);
  }
}

function drawEnemyFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  def: EnemyDef,
  row: number,
  col: number
): void {
  const isBoss = def.is_boss;
  const cellW = def.assets.frame_w;
  const cx = ox + Math.floor(cellW / 2);
  const footY = oy + (isBoss ? 74 : 44);
  const bob = row === 1 ? (col % 2 === 1 ? -2 : 0) : row === 0 ? (col % 2 === 1 ? -1 : 0) : 0;
  const lunge = row === 2 && col === 1 ? -4 : 0;

  const stageColorMap: Record<string, string> = {
    open_forest: '#4d7c0f',
    deep_cave: '#4338ca',
    wasteland: '#b91c1c',
    lost_ruins: '#0f766e',
    crimson_hell: '#991b1b',
    split_space: '#6b21a8'
  };
  const baseHex = stageColorMap[def.stage] ?? '#dc2626';
  const [dark, mid, light] = hexToRamp(baseHex);

  const bx = cx + lunge;
  const by = footY + bob;

  if (isBoss) {
    drawOutlinedPixel(ctx, bx - 16, by - 12, 10, 12, dark);
    drawOutlinedPixel(ctx, bx + 4, by - 12, 10, 12, dark);
    drawOutlinedPixel(ctx, bx - 22, by - 42, 44, 32, mid);
    ctx.fillStyle = light;
    ctx.fillRect(bx - 18, by - 40, 16, 12);
    drawOutlinedPixel(ctx, bx - 16, by - 58, 30, 18, dark);
    drawOutlinedPixel(ctx, bx - 20, by - 68, 6, 12, '#facc15');
    drawOutlinedPixel(ctx, bx + 10, by - 68, 6, 12, '#facc15');
    ctx.fillStyle = '#fde047';
    ctx.fillRect(bx - 12, by - 51, 4, 3);
    ctx.fillRect(bx - 3, by - 51, 4, 3);
    drawOutlinedPixel(ctx, bx - 32, by - 30, 14, 8, '#e2e8f0');
  } else {
    const scaleW = def.archetype === 'brute' ? 14 : 10;
    const scaleH = def.archetype === 'brute' ? 12 : 9;
    drawOutlinedPixel(ctx, bx - 4, by - 5, 3, 5, '#1f2937');
    drawOutlinedPixel(ctx, bx + 1, by - 5, 3, 5, '#1f2937');
    drawOutlinedPixel(ctx, bx - Math.floor(scaleW / 2), by - 5 - scaleH, scaleW, scaleH, mid);
    drawOutlinedPixel(ctx, bx - 5, by - 14 - scaleH, 10, 9, light);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(bx - 4, by - 11 - scaleH, 2, 2);
    ctx.fillRect(bx - 1, by - 11 - scaleH, 2, 2);
    if (def.archetype === 'ranged') {
      drawOutlinedPixel(ctx, bx - 9, by - 16, 3, 9, '#92400e');
    } else {
      drawOutlinedPixel(ctx, bx - 10, by - 13, 6, 3, '#e2e8f0');
    }
  }

  if (row === 3 && col === 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(bx - (isBoss ? 22 : 7), by - (isBoss ? 56 : 24), isBoss ? 44 : 14, isBoss ? 50 : 22);
  }
}

export function generateAllyPlaceholderCanvas(def: UnitDef): HTMLCanvasElement {
  const fw = def.assets.frame_w || (def.class === 'cavalry' ? 64 : 48);
  const fh = def.assets.frame_h || 48;
  const canvas = document.createElement('canvas');
  canvas.width = fw * 4;
  canvas.height = fh * 5;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      drawHumanoidFrame(ctx, col * fw, row * fh, def, row, col);
    }
  }
  return canvas;
}

export function generateEnemyPlaceholderCanvas(def: EnemyDef): HTMLCanvasElement {
  const fw = def.assets.frame_w || (def.is_boss ? 80 : 48);
  const fh = def.assets.frame_h || (def.is_boss ? 80 : 48);
  const canvas = document.createElement('canvas');
  canvas.width = fw * 4;
  canvas.height = fh * 5;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      drawEnemyFrame(ctx, col * fw, row * fh, def, row, col);
    }
  }
  return canvas;
}

// Indexed 24x24 pixel matrices styled closely after the Slotbound 16-bit parchment-reel symbols
const SLOT_SPRITE_GRIDS: Record<ClassId, { palette: Record<string, string>; rows: string[] }> = {
  warrior: {
    palette: {
      O: '#1a1524',
      S: '#cbd5e1',
      L: '#f8fafc',
      D: '#64748b',
      B: '#60a5fa',
      G: '#fbbf24'
    },
    rows: [
      '........................',
      '........................',
      '.....OOOOOOOOOOOOOO.....',
      '....OLLLLLLLLSSSSSSO....',
      '...OLLLSSBBBBBBSSSSDO...',
      '...OLLSBBLLLLLLBBSDSO...',
      '...OLLSBLSSSSSSLBSDSO...',
      '...OLLSBLSSSSSSLBSDSO...',
      '...OLLSSBBBBBBBBSSDSO...',
      '...OLLSSSSGGGGSSSSDSO...',
      '...OLLSSSSGGGGSSSSDSO...',
      '....OLLSSSGGGGSSSDSO....',
      '....OLLSSSSSSSSSSDSO....',
      '.....OLLSSSSSSSDSDO.....',
      '......OLLSSSSSDSDO......',
      '.......OLLSSSDSDO.......',
      '........OLLSDSDO........',
      '.........OOSDSO.........',
      '..........OOOO..........',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  },
  archer: {
    palette: {
      O: '#1a1524',
      W: '#b45309',
      H: '#f59e0b',
      D: '#78350f',
      S: '#e2e8f0',
      B: '#38bdf8'
    },
    rows: [
      '........................',
      '...............OOOO.....',
      '.............OOHHHWO....',
      '............OHHWDDWO....',
      '...........OHWDO.OS.....',
      '..........OHWDO..OS.....',
      '.........OHWDO...OS.....',
      '........OHWDO....OS.....',
      '....OOOOOHWO.....OS.....',
      '...OBSSSHHWWOOOOOSSSO...',
      '....OOOOOHWDO....OS.....',
      '........OHWDO....OS.....',
      '.........OHWDO...OS.....',
      '..........OHWDO..OS.....',
      '...........OHWDO.OS.....',
      '............OHWWDDWO....',
      '.............OOHHHWO....',
      '...............OOOO.....',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  },
  spearman: {
    palette: {
      O: '#1a1524',
      W: '#92400e',
      H: '#d97706',
      S: '#e2e8f0',
      L: '#ffffff',
      D: '#64748b'
    },
    rows: [
      '........................',
      '.................OOOO...',
      '................OLLLL...',
      '...............OLLSSSO..',
      '..............OLLSSSSO..',
      '..............OLLSSDO...',
      '.............OOWSSDO....',
      '............OWHWOOO.....',
      '...........OWHWO........',
      '..........OWHWO.........',
      '.........OWHWO..........',
      '........OWHWO...........',
      '.......OWHWO............',
      '......OWHWO.............',
      '.....OWHWO..............',
      '....OWHWO...............',
      '...OWHWO................',
      '..OOWWO.................',
      '..OOOO..................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  },
  mage: {
    palette: {
      O: '#1a1524',
      B: '#2563eb',
      L: '#60a5fa',
      D: '#1e3a8a',
      G: '#fbbf24',
      H: '#fef08a'
    },
    rows: [
      '........................',
      '........................',
      '...........OOOO.........',
      '..........OLLBBO........',
      '.........OLLBBBO........',
      '........OLLBBBDO........',
      '........OLBBBBDO........',
      '.......OLLBBBBDO........',
      '.......OLBBBBBDO........',
      '......OLLBBBBBDO........',
      '......OLBBBBBBDO........',
      '.....OOGGHHHHGGOO.......',
      '....OOGGGGGGGGGGOO......',
      '...OOLLLLBBBBBBBDOO.....',
      '..OLLBBBBBBBBBBBBDOO....',
      '...OOOOOOOOOOOOOOOO.....',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  },
  cavalry: {
    palette: {
      O: '#1a1524',
      G: '#f59e0b',
      H: '#fef08a',
      D: '#92400e',
      R: '#dc2626',
      B: '#38bdf8'
    },
    rows: [
      '........................',
      '........................',
      '........................',
      '..........OOOO..........',
      '.........OHHHHO.........',
      '....OOO..OGGGGO..OOO....',
      '...OHHGO.OGGGGO.OGGHO...',
      '...OGGGO.OGDBGO.OGGDO...',
      '....OGGGOOGGGGGOOGDO....',
      '....OHGGGGGGGGGGGDO.....',
      '....OGGGBBGGGGBBGDO.....',
      '....OGGGGRGGGGGGGDO.....',
      '....OGGGGGGGGGGGGDO.....',
      '....OHHHGGGGGGGGHDO.....',
      '....ODDDDDDDDDDDDDO.....',
      '.....OOOOOOOOOOOOO......',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  },
  duelist: {
    palette: {
      O: '#1a1524',
      L: '#ffffff',
      S: '#cbd5e1',
      D: '#64748b',
      G: '#f59e0b',
      R: '#e11d48'
    },
    rows: [
      '........................',
      '........................',
      '..OOOO............OOOO..',
      '..OLLSO..........OSSLO..',
      '...OLLSO........OSSLO...',
      '....OLLSO......OSSLO....',
      '.....OLLSO....OSSLO.....',
      '......OLLSO..OSSLO......',
      '.......OLLSOOSSLO.......',
      '........OLLLLLLO........',
      '........OSSSSSSO........',
      '.......OSSLOOLLSO.......',
      '......OSSDO..ODSLO......',
      '.....OOGGO....OGGOO.....',
      '....OGRRO......ORRG.....',
      '...OOGOO........OOGOO...',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  },
  jester: {
    palette: {
      O: '#1a1524',
      P: '#7e22ce',
      L: '#c084fc',
      R: '#e11d48',
      H: '#fb7185',
      G: '#fbbf24'
    },
    rows: [
      '........................',
      '........................',
      '...OOO............OOO...',
      '..OGGGO..........OGGGO..',
      '..OORROO..OOOO..OORROO..',
      '...ORRRROOLPPPOORRRRO...',
      '...OHRRRRPPPPPPPRRHRO...',
      '....ORRRPPPLPPPPPRRO....',
      '.....ORRPPLLLPPPPRO.....',
      '......OPPPPPPPPPO.......',
      '......OPPPPPPPPPO.......',
      '.....OOGGGGGGGGGOO......',
      '.....OGGGGGGGGGGGGO.....',
      '......OOOOOOOOOOOO......',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  }
};

const slotIconCache = new Map<ClassId, string>();

export function getSlotIconFallbackUrl(cls: ClassId): string {
  const cached = slotIconCache.get(cls);
  if (cached) return cached;

  const spec = SLOT_SPRITE_GRIDS[cls];
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Transparent background so symbol floats directly on parchment reel strip
  for (let y = 0; y < spec.rows.length; y++) {
    const row = spec.rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const col = spec.palette[ch];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  const url = canvas.toDataURL('image/png');
  slotIconCache.set(cls, url);
  return url;
}
