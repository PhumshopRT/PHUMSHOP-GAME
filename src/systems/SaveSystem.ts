import { META_TREE } from '../data/metaTree';
import { MetaSaveV1, UserSettings } from '../types/game';

const META_MAX_RANK_BY_ID: Record<string, number> = Object.fromEntries(
  META_TREE.map((n) => [n.id, n.maxRank])
);

const SAVE_KEY = 'slotbound_pixel_save_v1';
const BACKUP_KEY = 'slotbound_pixel_save_v1_bak';

export const DEFAULT_SETTINGS: UserSettings = {
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicVolume: 0.45,
  shakeStrength: 0.8,
  reduceFlash: false,
  battleSpeed: 1,
  language: 'th'
};

const ALL_STAGES: MetaSaveV1['unlockedStages'] = [
  'open_forest',
  'deep_cave',
  'wasteland',
  'lost_ruins',
  'crimson_hell',
  'split_space'
];

export function createDefaultSave(): MetaSaveV1 {
  return {
    version: 1,
    originite: 12,
    upgrades: {},
    unlockedStages: [...ALL_STAGES],
    bestWaveByStage: {},
    totalRuns: 0,
    totalWins: 0,
    settings: { ...DEFAULT_SETTINGS }
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateSave(raw: unknown): MetaSaveV1 | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.version !== 'number' || raw.version > 1) return null;

  const base = createDefaultSave();
  const originite = typeof raw.originite === 'number' && raw.originite >= 0 ? Math.floor(raw.originite) : base.originite;
  const upgrades: Record<string, number> = {};
  if (isRecord(raw.upgrades)) {
    for (const [k, v] of Object.entries(raw.upgrades)) {
      if (typeof v === 'number' && v >= 0) {
        const floored = Math.floor(v);
        const cap = META_MAX_RANK_BY_ID[k];
        upgrades[k] = typeof cap === 'number' ? Math.min(floored, cap) : floored;
      }
    }
  }

  const unlockedSet = new Set<MetaSaveV1['unlockedStages'][number]>(
    Array.isArray(raw.unlockedStages)
      ? raw.unlockedStages.filter((s): s is MetaSaveV1['unlockedStages'][number] => typeof s === 'string')
      : base.unlockedStages
  );
  for (const st of ALL_STAGES) unlockedSet.add(st);
  const unlockedStages = [...unlockedSet];

  const bestWaveByStage: Record<string, number> = {};
  if (isRecord(raw.bestWaveByStage)) {
    for (const [k, v] of Object.entries(raw.bestWaveByStage)) {
      if (typeof v === 'number' && v >= 0) bestWaveByStage[k] = Math.floor(v);
    }
  }

  const sRaw = isRecord(raw.settings) ? raw.settings : {};
  const settings: UserSettings = {
    masterVolume: typeof sRaw.masterVolume === 'number' ? Math.max(0, Math.min(1, sRaw.masterVolume)) : DEFAULT_SETTINGS.masterVolume,
    sfxVolume: typeof sRaw.sfxVolume === 'number' ? Math.max(0, Math.min(1, sRaw.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
    musicVolume: typeof sRaw.musicVolume === 'number' ? Math.max(0, Math.min(1, sRaw.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
    shakeStrength: typeof sRaw.shakeStrength === 'number' ? Math.max(0, Math.min(1, sRaw.shakeStrength)) : DEFAULT_SETTINGS.shakeStrength,
    reduceFlash: typeof sRaw.reduceFlash === 'boolean' ? sRaw.reduceFlash : DEFAULT_SETTINGS.reduceFlash,
    battleSpeed: sRaw.battleSpeed === 2 ? 2 : 1,
    language: sRaw.language === 'en' ? 'en' : 'th'
  };

  return {
    version: 1,
    originite,
    upgrades,
    unlockedStages,
    bestWaveByStage,
    totalRuns: typeof raw.totalRuns === 'number' ? Math.max(0, Math.floor(raw.totalRuns)) : 0,
    totalWins: typeof raw.totalWins === 'number' ? Math.max(0, Math.floor(raw.totalWins)) : 0,
    settings
  };
}

export function loadMetaSave(): { save: MetaSaveV1; recoveredFromBackup: boolean } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = validateSave(JSON.parse(raw));
      if (parsed) return { save: parsed, recoveredFromBackup: false };
    }
    const bak = localStorage.getItem(BACKUP_KEY);
    if (bak) {
      const parsedBak = validateSave(JSON.parse(bak));
      if (parsedBak) return { save: parsedBak, recoveredFromBackup: true };
    }
  } catch {
    // Corrupted storage falls back cleanly to defaults
  }
  return { save: createDefaultSave(), recoveredFromBackup: false };
}

export function writeMetaSave(save: MetaSaveV1): boolean {
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev) {
      localStorage.setItem(BACKUP_KEY, prev);
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function resetMetaSave(): MetaSaveV1 {
  const fresh = createDefaultSave();
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(BACKUP_KEY);
  } catch {
    // ignore
  }
  return fresh;
}
