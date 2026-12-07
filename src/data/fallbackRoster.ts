import {
  AttackType,
  ClassId,
  EnemyDef,
  FactionId,
  GradeId,
  RosterCatalog,
  StageId,
  UnitDef,
  UnitRole
} from '../types/game';
import {
  getGradeForTier,
  getImprintSlotsForTier,
  UnitTier
} from './progression';
import { STAGES } from './stages';

const CLASS_BASE: Record<
  ClassId,
  {
    label: string;
    role: UnitRole;
    attackType: AttackType;
    hp: number;
    atk: number;
    atkSpeed: number;
    range: number;
    moveSpeed: number;
    crit: number;
    frameW: number;
  }
> = {
  warrior: {
    label: 'Warrior',
    role: 'tank',
    attackType: 'melee',
    hp: 155,
    atk: 16,
    atkSpeed: 0.95,
    range: 28,
    moveSpeed: 46,
    crit: 0.06,
    frameW: 48
  },
  archer: {
    label: 'Archer',
    role: 'ranged',
    attackType: 'ranged',
    hp: 82,
    atk: 19,
    atkSpeed: 1.25,
    range: 175,
    moveSpeed: 40,
    crit: 0.12,
    frameW: 48
  },
  spearman: {
    label: 'Spearman',
    role: 'reach',
    attackType: 'melee',
    hp: 120,
    atk: 20,
    atkSpeed: 1.05,
    range: 48,
    moveSpeed: 50,
    crit: 0.1,
    frameW: 48
  },
  mage: {
    label: 'Mage',
    role: 'mage',
    attackType: 'magic',
    hp: 78,
    atk: 24,
    atkSpeed: 0.85,
    range: 155,
    moveSpeed: 38,
    crit: 0.08,
    frameW: 48
  },
  cavalry: {
    label: 'Cavalry',
    role: 'charger',
    attackType: 'melee',
    hp: 165,
    atk: 22,
    atkSpeed: 1.0,
    range: 36,
    moveSpeed: 74,
    crit: 0.12,
    frameW: 64
  },
  duelist: {
    label: 'Duelist',
    role: 'assassin',
    attackType: 'melee',
    hp: 96,
    atk: 24,
    atkSpeed: 1.45,
    range: 30,
    moveSpeed: 64,
    crit: 0.24,
    frameW: 48
  },
  jester: {
    label: 'Jester',
    role: 'wildcard',
    attackType: 'magic',
    hp: 112,
    atk: 26,
    atkSpeed: 1.3,
    range: 135,
    moveSpeed: 58,
    crit: 0.22,
    frameW: 48
  }
};

const TIER_MULT: Record<UnitTier, { grade: GradeId; stat: number; imprints: number }> = {
  1: { grade: getGradeForTier(1), stat: 1.0, imprints: getImprintSlotsForTier(1) },
  2: { grade: getGradeForTier(2), stat: 1.65, imprints: getImprintSlotsForTier(2) },
  3: { grade: getGradeForTier(3), stat: 2.55, imprints: getImprintSlotsForTier(3) },
  4: { grade: getGradeForTier(4), stat: 3.9, imprints: getImprintSlotsForTier(4) },
  5: { grade: getGradeForTier(5), stat: 6.2, imprints: getImprintSlotsForTier(5) }
};

const CLASS_BRANCHES: Record<Exclude<ClassId, 'jester'>, [FactionId, FactionId]> = {
  warrior: ['empire', 'holy'],
  archer: ['forest', 'outlaw'],
  spearman: ['tribe', 'empire'],
  mage: ['arcane', 'celestial'],
  cavalry: ['abyss', 'engineer'],
  duelist: ['outlaw', 'undead']
};

const TIER_TITLES: Record<ClassId, [string, string, string, string, string]> = {
  warrior: ['Iron Recruit', 'Vanguard Knight', 'Citadel Warden', 'Sovereign Paladin', 'Prism Bastion'],
  archer: ['Pine Bowman', 'Sylvan Ranger', 'Shadow Marksman', 'Windpiercer', 'Prism Longbow'],
  spearman: ['Militia Pikeman', 'Phalanx Lancer', 'Blood Halberdier', 'Dragon Pike', 'Prism Valkyrie'],
  mage: ['Apprentice Mage', 'Runic Arcanist', 'Celestial Cleric', 'Astral Archmage', 'Prism Oracle'],
  cavalry: ['Squire Rider', 'Dread Lancer', 'Clockwork Dragoon', 'Abyssal Charger', 'Prism Cavalier'],
  duelist: ['Street Blade', 'Crimson Assassin', 'Phantom Fencer', 'Revenant Duelist', 'Prism Blademaster'],
  jester: ['Fool Initiate', 'Trickster', 'Chaos Juggler', 'Grand Harlequin', 'Prism Paradox']
};

function buildFallbackAllies(): UnitDef[] {
  const units: UnitDef[] = [];
  const mainClasses: Exclude<ClassId, 'jester'>[] = [
    'warrior',
    'archer',
    'spearman',
    'mage',
    'cavalry',
    'duelist'
  ];

  for (const cls of mainClasses) {
    const base = CLASS_BASE[cls];
    const [facA, facB] = CLASS_BRANCHES[cls];
    const t1Id = `${cls}_t1`;
    const t2aId = `${cls}_t2_${facA}`;
    const t2bId = `${cls}_t2_${facB}`;
    const t3aId = `${cls}_t3_${facA}`;
    const t3bId = `${cls}_t3_${facB}`;
    const t4aId = `${cls}_t4_${facA}`;
    const t4bId = `${cls}_t4_${facB}`;
    const t5Id = `${cls}_t5_prism`;

    const makeUnit = (
      id: string,
      name: string,
      tier: 1 | 2 | 3 | 4 | 5,
      faction: FactionId | null,
      promotesFrom: string | null,
      promotesTo: string[],
      roleOverride?: UnitRole,
      atkTypeOverride?: AttackType
    ): UnitDef => {
      const m = TIER_MULT[tier];
      return {
        id,
        name,
        class: cls,
        tier,
        grade: m.grade,
        faction,
        role: roleOverride ?? base.role,
        attack_type: atkTypeOverride ?? base.attackType,
        promotes_from: promotesFrom,
        promotes_to: promotesTo,
        base_stats: {
          hp: Math.round(base.hp * m.stat),
          atk: Math.round(base.atk * m.stat),
          atk_speed: Number((base.atkSpeed + (tier - 1) * 0.06).toFixed(2)),
          range: base.range + (tier >= 4 ? 10 : 0),
          move_speed: base.moveSpeed,
          crit: Number(Math.min(0.65, base.crit + (tier - 1) * 0.04).toFixed(2))
        },
        imprint_slots: m.imprints,
        assets: {
          sheet: `assets/sprites/allies/${id}.png`,
          atlas: `assets/sprites/allies/${id}.json`,
          portrait: `assets/portraits/${id}.png`,
          frame_w: base.frameW,
          frame_h: 48,
          anchor: [0.5, 0.9167]
        }
      };
    };

    const titles = TIER_TITLES[cls];
    units.push(makeUnit(t1Id, titles[0], 1, null, null, [t2aId, t2bId]));
    units.push(
      makeUnit(
        t2aId,
        `${facA.charAt(0).toUpperCase() + facA.slice(1)} ${titles[1]}`,
        2,
        facA,
        t1Id,
        [t3aId]
      )
    );
    units.push(
      makeUnit(
        t2bId,
        `${facB.charAt(0).toUpperCase() + facB.slice(1)} ${titles[1]}`,
        2,
        facB,
        t1Id,
        [t3bId],
        cls === 'mage' ? 'healer' : undefined,
        cls === 'mage' ? 'heal' : undefined
      )
    );
    units.push(
      makeUnit(
        t3aId,
        `${facA.charAt(0).toUpperCase() + facA.slice(1)} ${titles[2]}`,
        3,
        facA,
        t2aId,
        [t4aId]
      )
    );
    units.push(
      makeUnit(
        t3bId,
        `${facB.charAt(0).toUpperCase() + facB.slice(1)} ${titles[2]}`,
        3,
        facB,
        t2bId,
        [t4bId],
        cls === 'mage' ? 'healer' : undefined,
        cls === 'mage' ? 'heal' : undefined
      )
    );
    units.push(
      makeUnit(
        t4aId,
        `${facA.charAt(0).toUpperCase() + facA.slice(1)} ${titles[3]}`,
        4,
        facA,
        t3aId,
        [t5Id]
      )
    );
    units.push(
      makeUnit(
        t4bId,
        `${facB.charAt(0).toUpperCase() + facB.slice(1)} ${titles[3]}`,
        4,
        facB,
        t3bId,
        [t5Id],
        cls === 'mage' ? 'healer' : undefined,
        cls === 'mage' ? 'heal' : undefined
      )
    );
    units.push(makeUnit(t5Id, titles[4], 5, facA, t4aId, []));
  }

  for (let t = 1; t <= 5; t++) {
    const tier = t as 1 | 2 | 3 | 4 | 5;
    const m = TIER_MULT[tier];
    const id = `jester_t${tier}`;
    const prev = tier > 1 ? `jester_t${tier - 1}` : null;
    const next = tier < 5 ? [`jester_t${tier + 1}`] : [];
    const base = CLASS_BASE.jester;
    units.push({
      id,
      name: TIER_TITLES.jester[tier - 1],
      class: 'jester',
      tier,
      grade: m.grade,
      faction: null,
      role: 'wildcard',
      attack_type: 'magic',
      promotes_from: prev,
      promotes_to: next,
      base_stats: {
        hp: Math.round(base.hp * m.stat),
        atk: Math.round(base.atk * m.stat),
        atk_speed: Number((base.atkSpeed + (tier - 1) * 0.08).toFixed(2)),
        range: base.range,
        move_speed: base.moveSpeed,
        crit: Number(Math.min(0.7, base.crit + (tier - 1) * 0.06).toFixed(2))
      },
      imprint_slots: m.imprints,
      assets: {
        sheet: `assets/sprites/allies/${id}.png`,
        atlas: `assets/sprites/allies/${id}.json`,
        portrait: `assets/portraits/${id}.png`,
        frame_w: 48,
        frame_h: 48,
        anchor: [0.5, 0.9167]
      }
    });
  }

  return units;
}

function buildFallbackEnemiesAndBosses(): { enemies: EnemyDef[]; bosses: EnemyDef[] } {
  const enemies: EnemyDef[] = [];
  const bosses: EnemyDef[] = [];

  const bossNames: Record<StageId, string> = {
    open_forest: 'Ancient Treant Sovereign',
    deep_cave: 'Obsidian Crystal Golem',
    wasteland: 'Bloodtail Scourge',
    lost_ruins: 'Runic Colossus Sentinel',
    crimson_hell: 'Crimson Archdemon',
    split_space: 'Void Rift Sovereign'
  };

  STAGES.forEach((stage, stageIdx) => {
    const scale = 1 + stageIdx * 0.45;
    const specs: Array<{ arch: 'grunt' | 'ranged' | 'brute' | 'elite'; label: string; hp: number; atk: number; range: number; spd: number; reward: number }> = [
      { arch: 'grunt', label: 'Raider', hp: 55, atk: 8, range: 24, spd: 46, reward: 6 },
      { arch: 'ranged', label: 'Slinger', hp: 42, atk: 11, range: 130, spd: 36, reward: 8 },
      { arch: 'brute', label: 'Crusher', hp: 130, atk: 15, range: 28, spd: 30, reward: 12 },
      { arch: 'elite', label: 'Stalker', hp: 88, atk: 17, range: 30, spd: 62, reward: 14 }
    ];

    for (const s of specs) {
      const id = `${stage.id}_${s.arch}`;
      enemies.push({
        id,
        name: `${stage.name.split(' ')[0]} ${s.label}`,
        stage: stage.id,
        archetype: s.arch,
        is_boss: false,
        base_stats: {
          hp: Math.round(s.hp * scale),
          atk: Math.round(s.atk * scale),
          atk_speed: s.arch === 'elite' ? 1.25 : 0.9,
          range: s.range,
          move_speed: s.spd,
          crit: 0.05
        },
        gold_reward: s.reward,
        assets: {
          sheet: `assets/sprites/enemies/${id}.png`,
          atlas: `assets/sprites/enemies/${id}.json`,
          frame_w: 48,
          frame_h: 48,
          anchor: [0.5, 0.9167]
        }
      });
    }

    bosses.push({
      id: stage.bossId,
      name: bossNames[stage.id],
      stage: stage.id,
      archetype: 'boss',
      is_boss: true,
      base_stats: {
        hp: Math.round(780 * scale),
        atk: Math.round(32 * scale),
        atk_speed: 0.8,
        range: 44,
        move_speed: 24,
        crit: 0.1
      },
      gold_reward: 110,
      assets: {
        sheet: `assets/sprites/bosses/${stage.bossId}.png`,
        atlas: `assets/sprites/bosses/${stage.bossId}.json`,
        portrait: `assets/portraits/${stage.bossId}.png`,
        frame_w: 80,
        frame_h: 80,
        anchor: [0.5, 0.925]
      }
    });
  });

  return { enemies, bosses };
}

interface CodexRawEnemy {
  id: string;
  name: string;
  stage: StageId | number;
  archetype?: EnemyDef['archetype'];
  enemy_type?: 'grunt' | 'ranged' | 'brute' | 'elite';
  is_boss?: boolean;
  base_stats: EnemyDef['base_stats'];
  gold_reward?: number;
  assets: EnemyDef['assets'];
}

interface CodexManifestShape {
  allies?: UnitDef[];
  units?: UnitDef[];
  enemies?: CodexRawEnemy[];
  bosses?: CodexRawEnemy[];
}

const STAGE_NUM_TO_ID: Record<number, StageId> = {
  1: 'open_forest',
  2: 'deep_cave',
  3: 'wasteland',
  4: 'lost_ruins',
  5: 'crimson_hell',
  6: 'split_space'
};

function normalizeStageId(s: StageId | number): StageId {
  if (typeof s === 'number') return STAGE_NUM_TO_ID[s] ?? 'open_forest';
  return s;
}

function normalizeEnemy(raw: CodexRawEnemy, forceBoss: boolean): EnemyDef {
  const arch: EnemyDef['archetype'] = forceBoss
    ? 'boss'
    : (raw.archetype ?? raw.enemy_type ?? 'grunt');
  const rewardMap: Record<EnemyDef['archetype'], number> = {
    grunt: 6,
    ranged: 8,
    brute: 12,
    elite: 14,
    boss: 110
  };
  return {
    id: raw.id,
    name: raw.name,
    stage: normalizeStageId(raw.stage),
    archetype: arch,
    is_boss: forceBoss || Boolean(raw.is_boss),
    base_stats: raw.base_stats,
    gold_reward: raw.gold_reward ?? rewardMap[arch],
    assets: raw.assets
  };
}

const manifestModules = import.meta.glob('./roster_manifest.json', {
  eager: true
}) as Record<string, { default?: CodexManifestShape } & CodexManifestShape>;

function parseCodexManifest(): RosterCatalog | null {
  const mod = manifestModules['./roster_manifest.json'];
  if (!mod) return null;
  const raw: CodexManifestShape = mod.default ?? mod;
  const allies = Array.isArray(raw.allies)
    ? raw.allies
    : Array.isArray(raw.units)
      ? raw.units
      : [];
  const rawEnemies = Array.isArray(raw.enemies) ? raw.enemies : [];
  const rawBosses = Array.isArray(raw.bosses) ? raw.bosses : [];

  if (allies.length === 0) return null;

  const fallbackEB = buildFallbackEnemiesAndBosses();
  const finalEnemies =
    rawEnemies.length > 0 ? rawEnemies.map((e) => normalizeEnemy(e, false)) : fallbackEB.enemies;
  const finalBosses =
    rawBosses.length > 0 ? rawBosses.map((b) => normalizeEnemy(b, true)) : fallbackEB.bosses;

  return {
    source: 'codex_manifest',
    allies,
    alliesById: Object.fromEntries(allies.map((u) => [u.id, u])),
    enemies: finalEnemies,
    enemiesById: Object.fromEntries(finalEnemies.map((e) => [e.id, e])),
    bosses: finalBosses,
    bossesById: Object.fromEntries(finalBosses.map((b) => [b.id, b]))
  };
}

let cachedCatalog: RosterCatalog | null = null;

export function getRosterCatalog(): RosterCatalog {
  if (cachedCatalog) return cachedCatalog;
  const fromCodex = parseCodexManifest();
  if (fromCodex) {
    cachedCatalog = fromCodex;
    return cachedCatalog;
  }

  const allies = buildFallbackAllies();
  const { enemies, bosses } = buildFallbackEnemiesAndBosses();
  cachedCatalog = {
    source: 'builtin_fallback',
    allies,
    alliesById: Object.fromEntries(allies.map((u) => [u.id, u])),
    enemies,
    enemiesById: Object.fromEntries(enemies.map((e) => [e.id, e])),
    bosses,
    bossesById: Object.fromEntries(bosses.map((b) => [b.id, b]))
  };
  return cachedCatalog;
}

export function pickStarterDef(cls: ClassId, catalog: RosterCatalog): UnitDef {
  const match = catalog.allies.find((u) => u.class === cls && u.tier === 1);
  if (match) return match;
  const anyCls = catalog.allies.find((u) => u.class === cls);
  return anyCls ?? catalog.allies[0];
}

export function pickUnitByClassAndTier(
  cls: ClassId,
  tier: 1 | 2 | 3 | 4 | 5,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): UnitDef {
  const candidates = catalog.allies.filter((u) => u.class === cls && u.tier === tier);
  if (candidates.length > 0) {
    return candidates[Math.floor(rng() * candidates.length)];
  }
  const sameClass = catalog.allies.filter((u) => u.class === cls);
  if (sameClass.length > 0) {
    return sameClass[Math.floor(rng() * sameClass.length)];
  }
  return catalog.allies[0];
}
