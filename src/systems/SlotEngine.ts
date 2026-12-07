import {
  ALLY_MAX_X,
  ALLY_MIN_X,
  WALK_MAX_Y,
  WALK_MIN_Y
} from '../data/arenaBounds';
import { CORES, CORES_BY_ID } from '../data/cores';
import { pickStarterDef, pickUnitByClassAndTier } from '../data/fallbackRoster';
import { getImprintSlotsForTier, getPromoGoalForTier, hasPendingChoice } from '../data/progression';
import {
  ClassId,
  CoreDef,
  MetaSaveV1,
  PaylineWin,
  RosterCatalog,
  RunState,
  SlotSymbol,
  SpinOutcome,
  SummonedUnitInfo,
  SummonOdds,
  UnitInstance
} from '../types/game';

export const MAX_SLOT_LUCK_LV = 8;

export function getSlotLuckUpgradeCost(run: RunState): number {
  return 120 + (run.slotLuckLv ?? 0) * 90;
}

export function computeSummonOdds(
  run: RunState,
  meta: MetaSaveV1,
  multiLineCount = 1
): SummonOdds {
  const luck = Math.max(0, run.slotLuckLv ?? 0);
  const waveTier = Math.floor(Math.max(0, run.wave - 1) / 5);
  const blessing = meta.upgrades?.['prism_blessing'] ?? 0;

  let uncommon = 15.0 + luck * 3.2 + waveTier * 1.5;
  let rare = 3.0 + luck * 1.6 + waveTier * 0.6 + blessing * 0.35;
  let legendary = 0.1 + luck * 0.35 + waveTier * 0.1 + blessing * 0.15;
  let prism = 0.02 + luck * 0.08 + waveTier * 0.02 + blessing * 0.05;

  const magnetMult = run.cores.includes('prism_magnet') ? 1.6 : 1.0;
  const horseshoeMult = run.cores.includes('lucky_horseshoe') ? 1.35 : 1.0;
  const multiMult = multiLineCount >= 3 ? 2.2 : multiLineCount === 2 ? 1.5 : 1.0;
  const leverMult = run.goldenLeverActive ? 2.5 : 1.0;
  const highMult = magnetMult * horseshoeMult * multiMult * leverMult;

  uncommon *= horseshoeMult * (multiLineCount >= 2 ? 1.25 : 1.0);
  rare *= highMult;
  legendary *= highMult;
  prism *= highMult;

  const nonCommon = uncommon + rare + legendary + prism;
  if (nonCommon > 80) {
    const scale = 80 / nonCommon;
    uncommon *= scale;
    rare *= scale;
    legendary *= scale;
    prism *= scale;
  }

  const uncommonBp = Math.round(uncommon * 100);
  const rareBp = Math.round(rare * 100);
  const legendaryBp = Math.round(legendary * 100);
  const prismBp = Math.round(prism * 100);
  const commonBp = Math.max(0, 10000 - (uncommonBp + rareBp + legendaryBp + prismBp));

  return {
    common: commonBp / 100,
    uncommon: uncommonBp / 100,
    rare: rareBp / 100,
    legendary: legendaryBp / 100,
    prism: prismBp / 100
  };
}

export function rollSummonTier(
  odds: SummonOdds,
  rng: () => number = Math.random
): { tier: 1 | 2 | 3 | 4 | 5; chancePct: number } {
  const r = rng() * 100;
  const tPrism = odds.prism;
  const tLeg = tPrism + odds.legendary;
  const tRare = tLeg + odds.rare;
  const tUnc = tRare + odds.uncommon;

  if (r < tPrism) return { tier: 5, chancePct: odds.prism };
  if (r < tLeg) return { tier: 4, chancePct: odds.legendary };
  if (r < tRare) return { tier: 3, chancePct: odds.rare };
  if (r < tUnc) return { tier: 2, chancePct: odds.uncommon };
  return { tier: 1, chancePct: odds.common };
}

export const PAYLINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];

export const ALL_SYMBOLS: SlotSymbol[] = [
  'warrior',
  'archer',
  'spearman',
  'mage',
  'cavalry',
  'duelist',
  'jester'
];

export function getSpinCost(run: RunState, nutrientDiscount = 0): number {
  const raw = 100 + run.spinsThisWave * 50 - nutrientDiscount;
  return Math.max(25, raw);
}

export function canSpin(run: RunState): { ok: boolean; reason?: string } {
  if (run.phase !== 'prep') {
    return { ok: false, reason: 'WAIT FOR PREP PHASE' };
  }
  if (run.units.length > run.commandLimit) {
    return { ok: false, reason: 'UNIT CAP EXCEEDED: ABSORB UNITS' };
  }
  if (hasPendingChoice(run)) {
    return { ok: false, reason: 'RESOLVE PENDING CHOICE' };
  }
  const cost = getSpinCost(run);
  if (run.gold < cost) {
    return { ok: false, reason: `NEED ${cost} GOLD` };
  }
  return { ok: true };
}

export function rollSymbol(
  run: RunState,
  meta: MetaSaveV1,
  rng: () => number = Math.random
): SlotSymbol {
  const prismBonus = (meta.upgrades['prism_blessing'] ?? 0) * 2;
  const magnetBonus = run.cores.includes('prism_magnet') ? 8 : 0;

  const weights: Record<SlotSymbol, number> = {
    warrior: 22,
    archer: 22,
    spearman: 20,
    mage: 16,
    cavalry: 12,
    duelist: 10,
    jester: 4 + prismBonus + magnetBonus
  };

  if (run.bannedSymbol && run.bannedSymbol !== 'jester') {
    weights[run.bannedSymbol] = 0;
  }

  let total = 0;
  for (const sym of ALL_SYMBOLS) {
    total += weights[sym];
  }

  let r = rng() * total;
  for (const sym of ALL_SYMBOLS) {
    r -= weights[sym];
    if (r <= 0) return sym;
  }
  return 'warrior';
}

export function rollGrid(
  run: RunState,
  meta: MetaSaveV1,
  rng: () => number = Math.random
): SlotSymbol[] {
  const grid: SlotSymbol[] = [];
  for (let i = 0; i < 9; i++) {
    grid.push(rollSymbol(run, meta, rng));
  }
  return grid;
}

export function evaluatePaylines(grid: SlotSymbol[]): PaylineWin[] {
  const wins: PaylineWin[] = [];
  for (let idx = 0; idx < PAYLINES.length; idx++) {
    const cells = PAYLINES[idx];
    const lineSymbols = [grid[cells[0]], grid[cells[1]], grid[cells[2]]];
    const nonJokers = lineSymbols.filter((s) => s !== 'jester');

    if (nonJokers.length === 0) {
      wins.push({
        lineIndex: idx,
        cells,
        symbol: 'jester',
        isTripleJoker: true
      });
      continue;
    }

    const target = nonJokers[0];
    if (nonJokers.every((s) => s === target)) {
      wins.push({
        lineIndex: idx,
        cells,
        symbol: target,
        isTripleJoker: false
      });
    }
  }
  return wins;
}

export function checkFullJackpot(grid: SlotSymbol[]): SlotSymbol | null {
  if (grid.length !== 9) return null;
  const nonJokers = grid.filter((s) => s !== 'jester');
  if (nonJokers.length === 0) return 'jester';
  const target = nonJokers[0];
  return nonJokers.every((s) => s === target) ? target : null;
}

let uidCounter = 1;
export function nextUnitUid(): string {
  uidCounter += 1;
  return `u_${Date.now().toString(36)}_${uidCounter}`;
}

export function createUnitInstance(
  defId: string,
  catalog: RosterCatalog,
  slotIndex: number,
  imprintPool: string[] = [],
  rng: () => number = Math.random
): UnitInstance {
  const def = catalog.alliesById[defId] ?? catalog.allies[0];
  const col = slotIndex % 4;
  const row = Math.floor(slotIndex / 4) % 3;
  const isFrontline =
    def.role === 'tank' || def.role === 'charger' || def.role === 'reach' || def.role === 'assassin';
  const baseX = isFrontline ? 175 + col * 24 : 58 + col * 24;
  const baseY = 178 + row * 38 + Math.round((rng() - 0.5) * 10);
  const clampedX = Math.max(ALLY_MIN_X, Math.min(ALLY_MAX_X, baseX));
  const clampedY = Math.max(WALK_MIN_Y, Math.min(WALK_MAX_Y, baseY));

  const maxImprints = Math.min(def.imprint_slots, getImprintSlotsForTier(def.tier));
  const imprints: string[] = [];
  if (def.tier >= 2 && imprintPool.length > 0 && maxImprints > 0 && rng() < 0.45) {
    imprints.push(imprintPool[Math.floor(rng() * imprintPool.length)]);
  }

  return {
    uid: nextUnitUid(),
    defId: def.id,
    x: clampedX,
    y: clampedY,
    homeX: clampedX,
    homeY: clampedY,
    absorbLv: 1,
    promoXp: 0,
    promoGoal: getPromoGoalForTier(def.tier),
    locked: false,
    imprints,
    awakenings: [],
    awakenedThresholds: [],
    hp: def.base_stats.hp,
    maxHp: def.base_stats.hp,
    shield: 0,
    attackCooldown: 0,
    hitFlashTimer: 0,
    animState: 'idle',
    animTimer: 0,
    attackSeq: 0,
    skillSeq: 0,
    killCount: 0,
    damageDealt: 0,
    damageTaken: 0,
    healingDone: 0
  };
}

export function rerollCoreDraft(
  run: RunState,
  rng: () => number = Math.random
): boolean {
  if (!run.pendingCoreDraft) return false;
  if (run.essence < 1) return false;
  run.essence -= 1;
  const prevIds = new Set(run.pendingCoreDraft.map((c) => c.id));
  const freshPool = CORES.filter((c) => !run.cores.includes(c.id) && !prevIds.has(c.id));
  if (freshPool.length >= 3) {
    run.pendingCoreDraft = [...freshPool].sort(() => rng() - 0.5).slice(0, 3);
  } else {
    run.pendingCoreDraft = pickCoreChoices(run, rng);
  }
  run.coreDraftMinimized = false;
  return true;
}

export function pickCoreChoices(run: RunState, rng: () => number = Math.random): CoreDef[] {
  const unowned = CORES.filter((c) => !run.cores.includes(c.id));
  const pool = unowned.length >= 3 ? unowned : CORES;
  const shuffled = [...pool].sort(() => rng() - 0.5);
  return shuffled.slice(0, 3);
}

export function applyCoreImmediateEffects(run: RunState, coreId: string): void {
  if (!run.cores.includes(coreId)) {
    run.cores.push(coreId);
  }
  const core = CORES_BY_ID[coreId];
  if (!core) return;
  if (coreId === 'coin_sack') run.gold += 45;
  if (coreId === 'essence_vein') run.essence += 6;
  if (coreId === 'golden_crest') run.nudgesLeft += 2;
  if (coreId === 'echo_reel') run.commandLimit += 1;
}

export function executeSpin(
  run: RunState,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  imprintIds: string[],
  rng: () => number = Math.random
): SpinOutcome | null {
  const check = canSpin(run);
  if (!check.ok) return null;

  const cost = getSpinCost(run);
  run.gold -= cost;
  run.spinsThisWave += 1;
  run.totalSpins += 1;
  run.spinsTowardCore += 1;

  if (run.cores.includes('echo_reel') && run.totalSpins % 2 === 0) {
    run.nudgesLeft += 1;
  }

  let grid = rollGrid(run, meta, rng);
  let wins = evaluatePaylines(grid);
  let autoRerolledByBell = false;

  if (wins.length === 0 && run.cores.includes('twisted_bell') && !run.usedTwistedBellThisWave) {
    run.usedTwistedBellThisWave = true;
    autoRerolledByBell = true;
    grid = rollGrid(run, meta, rng);
    wins = evaluatePaylines(grid);
  }

  const jackpotSymbol = checkFullJackpot(grid);
  const isJackpot = jackpotSymbol !== null;
  const odds = computeSummonOdds(run, meta, wins.length);

  const pendingSpawns: Array<{ defId: string; chancePct: number }> = [];
  let bonusGold = 0;
  let bonusEssence = 0;

  if (isJackpot && jackpotSymbol) {
    const prismDef = pickUnitByClassAndTier(jackpotSymbol, 5, catalog, rng);
    pendingSpawns.push({ defId: prismDef.id, chancePct: odds.prism });
    for (let i = 0; i < 3; i++) {
      const bonus = pickStarterDef(jackpotSymbol, catalog);
      pendingSpawns.push({ defId: bonus.id, chancePct: odds.common });
    }
    bonusGold += 120;
    bonusEssence += 6;
  } else {
    for (const win of wins) {
      const rolled = rollSummonTier(odds, rng);
      if (win.isTripleJoker) {
        const jesterTier = (rolled.tier < 2 ? 2 : rolled.tier) as 1 | 2 | 3 | 4 | 5;
        const jDef = pickUnitByClassAndTier('jester', jesterTier, catalog, rng);
        pendingSpawns.push({ defId: jDef.id, chancePct: rolled.tier < 2 ? odds.uncommon : rolled.chancePct });
      } else {
        const uDef = pickUnitByClassAndTier(win.symbol, rolled.tier, catalog, rng);
        pendingSpawns.push({ defId: uDef.id, chancePct: rolled.chancePct });
      }
    }
    if (wins.length >= 2 && run.cores.includes('double_ledger')) {
      bonusGold += 40;
    }
    if (
      wins.length > 0 &&
      run.cores.includes('lucky_horseshoe') &&
      run.spinsThisWave % 3 === 0
    ) {
      const extraCls: ClassId = wins[0].symbol;
      pendingSpawns.push({ defId: pickStarterDef(extraCls, catalog).id, chancePct: odds.common });
    }
  }

  run.goldenLeverActive = false;

  const spawnedDefs: string[] = [];
  const summonedUnits: SummonedUnitInfo[] = [];
  for (const item of pendingSpawns) {
    const unit = createUnitInstance(item.defId, catalog, run.units.length, imprintIds, rng);
    const def = catalog.alliesById[unit.defId] ?? catalog.allies[0];
    run.units.push(unit);
    run.selectedUnitUid = unit.uid;
    spawnedDefs.push(unit.defId);
    summonedUnits.push({
      uid: unit.uid,
      defId: unit.defId,
      name: def.name,
      classId: def.class,
      grade: def.grade,
      tier: def.tier,
      chancePct: item.chancePct,
      x: unit.x,
      y: unit.y
    });
  }

  run.gold += bonusGold;
  run.essence += bonusEssence;
  run.slotGrid = grid;
  run.lastWins = wins;
  run.lastSpinWasJackpot = isJackpot;
  run.lastSpinAutoRerolled = autoRerolledByBell;

  let triggeredCoreDraft = false;
  if (run.spinsTowardCore >= run.coreInterval) {
    run.spinsTowardCore = 0;
    run.pendingCoreDraft = pickCoreChoices(run, rng);
    run.coreDraftMinimized = false;
    triggeredCoreDraft = true;
  }

  return {
    grid,
    wins,
    isJackpot,
    jackpotSymbol,
    autoRerolledByBell,
    spawnedUnitDefs: spawnedDefs,
    summonedUnits,
    bonusGold,
    bonusEssence,
    triggeredCoreDraft
  };
}

export function nudgeColumn(
  run: RunState,
  colIndex: 0 | 1 | 2,
  direction: -1 | 1,
  catalog: RosterCatalog,
  imprintIds: string[],
  rng: () => number = Math.random,
  meta: MetaSaveV1 = { upgrades: {} } as MetaSaveV1
): {
  newWins: PaylineWin[];
  isJackpot: boolean;
  spawnedUnitDefs: string[];
  summonedUnits: SummonedUnitInfo[];
} | null {
  if (run.phase !== 'prep') return null;
  if (run.nudgesLeft <= 0) return null;
  if (run.units.length > run.commandLimit) return null;
  if (hasPendingChoice(run)) {
    return null;
  }

  const prevLineSet = new Set(run.lastWins.map((w) => w.lineIndex));
  const wasJackpot = run.lastSpinWasJackpot;

  const nextGrid = [...run.slotGrid];
  const i0 = colIndex;
  const i1 = colIndex + 3;
  const i2 = colIndex + 6;
  if (direction === -1) {
    const tmp = nextGrid[i0];
    nextGrid[i0] = nextGrid[i1];
    nextGrid[i1] = nextGrid[i2];
    nextGrid[i2] = tmp;
  } else {
    const tmp = nextGrid[i2];
    nextGrid[i2] = nextGrid[i1];
    nextGrid[i1] = nextGrid[i0];
    nextGrid[i0] = tmp;
  }

  run.nudgesLeft -= 1;
  run.slotGrid = nextGrid;
  const allWins = evaluatePaylines(nextGrid);
  const newWins = allWins.filter((w) => !prevLineSet.has(w.lineIndex));
  const jackpotSym = checkFullJackpot(nextGrid);
  const newJackpot = jackpotSym !== null && !wasJackpot;
  const odds = computeSummonOdds(run, meta, Math.max(1, allWins.length));

  const pendingSpawns: Array<{ defId: string; chancePct: number }> = [];
  if (newJackpot && jackpotSym) {
    const prismDef = pickUnitByClassAndTier(jackpotSym, 5, catalog, rng);
    pendingSpawns.push({ defId: prismDef.id, chancePct: odds.prism });
    run.gold += 120;
    run.essence += 6;
    run.lastSpinWasJackpot = true;
  } else {
    for (const win of newWins) {
      const rolled = rollSummonTier(odds, rng);
      if (win.isTripleJoker) {
        const jTier = (rolled.tier < 2 ? 2 : rolled.tier) as 1 | 2 | 3 | 4 | 5;
        const def = pickUnitByClassAndTier('jester', jTier, catalog, rng);
        pendingSpawns.push({ defId: def.id, chancePct: rolled.tier < 2 ? odds.uncommon : rolled.chancePct });
      } else {
        const def = pickUnitByClassAndTier(win.symbol, rolled.tier, catalog, rng);
        pendingSpawns.push({ defId: def.id, chancePct: rolled.chancePct });
      }
    }
  }

  const spawnedDefs: string[] = [];
  const summonedUnits: SummonedUnitInfo[] = [];
  for (const item of pendingSpawns) {
    const unit = createUnitInstance(item.defId, catalog, run.units.length, imprintIds, rng);
    const def = catalog.alliesById[unit.defId] ?? catalog.allies[0];
    run.units.push(unit);
    run.selectedUnitUid = unit.uid;
    spawnedDefs.push(unit.defId);
    summonedUnits.push({
      uid: unit.uid,
      defId: unit.defId,
      name: def.name,
      classId: def.class,
      grade: def.grade,
      tier: def.tier,
      chancePct: item.chancePct,
      x: unit.x,
      y: unit.y
    });
  }

  run.lastWins = allWins;
  return {
    newWins,
    isJackpot: newJackpot,
    spawnedUnitDefs: spawnedDefs,
    summonedUnits
  };
}
