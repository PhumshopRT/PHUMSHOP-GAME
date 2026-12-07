import { CORES_BY_ID } from '../data/cores';
import { pickStarterDef, pickUnitByClassAndTier } from '../data/fallbackRoster';
import { IMPRINTS } from '../data/imprints';
import { ITEMS_BY_ID, SHOP_ITEMS } from '../data/items';
import { META_TREE } from '../data/metaTree';
import { hasPendingChoice } from '../data/progression';
import { STAGES, STAGES_BY_ID } from '../data/stages';
import {
  ActiveShopOffer,
  Difficulty,
  MetaSaveV1,
  RosterCatalog,
  RunState,
  SlotSymbol,
  StageId,
  SummonedUnitInfo
} from '../types/game';
import { applyPromotion, checkAwakeningTrigger, refreshArmyStats } from './ArmySystem';
import {
  applyCoreImmediateEffects,
  createUnitInstance,
  getSlotLuckUpgradeCost,
  MAX_SLOT_LUCK_LV
} from './SlotEngine';

export function buildShopOffers(rng: () => number = Math.random): ActiveShopOffer[] {
  const manuals = SHOP_ITEMS.filter((i) => i.kind === 'manual' || i.id === 'iron_gauntlet' || i.id === 'steel_cuirass');
  const consumables = SHOP_ITEMS.filter((i) => i.kind === 'consumable');
  const pool = [...SHOP_ITEMS];

  const picked: typeof SHOP_ITEMS = [];
  const pushUnique = (item: (typeof SHOP_ITEMS)[number] | undefined) => {
    if (item && !picked.some((p) => p.id === item.id)) picked.push(item);
  };

  pushUnique(manuals[Math.floor(rng() * manuals.length)]);
  pushUnique(consumables[Math.floor(rng() * consumables.length)]);
  const shuffled = [...pool].sort(() => rng() - 0.5);
  for (const item of shuffled) {
    if (picked.length >= 3) break;
    pushUnique(item);
  }

  return picked.slice(0, 3).map((item, idx) => ({
    offerId: `offer_${Date.now()}_${idx}_${item.id}`,
    itemId: item.id,
    costEssence: item.costEssence,
    purchased: false
  }));
}

export function createNewRun(
  stageId: StageId,
  difficulty: Difficulty,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): RunState {
  const stage = STAGES_BY_ID[stageId] ?? STAGES[0];
  const startGold = 260 + (meta.upgrades['starting_gold'] ?? 0) * 60;
  const startLives = 5 + (meta.upgrades['starting_lives'] ?? 0);
  const startCmd = 5 + (meta.upgrades['command_limit'] ?? 0);
  const startNudges = 2 + (meta.upgrades['starting_nudges'] ?? 0);
  const startEssence = 6 + (meta.upgrades['starting_essence'] ?? 0) * 3;
  const coreInterval = (meta.upgrades['core_fast_charge'] ?? 0) > 0 ? 3 : 4;

  // Start player with 1 Warrior & 1 Archer so wave 1 feels immediately playable
  const starterWarrior = createUnitInstance(
    pickStarterDef('warrior', catalog).id,
    catalog,
    0,
    IMPRINTS.map((i) => i.id),
    rng
  );
  starterWarrior.x = 196;
  starterWarrior.homeX = 196;
  starterWarrior.y = 214;
  starterWarrior.homeY = 214;

  const starterArcher = createUnitInstance(
    pickStarterDef('archer', catalog).id,
    catalog,
    1,
    IMPRINTS.map((i) => i.id),
    rng
  );
  starterArcher.x = 82;
  starterArcher.homeX = 82;
  starterArcher.y = 226;
  starterArcher.homeY = 226;

  const initialGrid: SlotSymbol[] = [
    'warrior',
    'archer',
    'spearman',
    'mage',
    'warrior',
    'duelist',
    'cavalry',
    'archer',
    'warrior'
  ];

  const run: RunState = {
    stageId: stage.id,
    difficulty,
    phase: 'prep',
    wave: 1,
    maxWaves: stage.totalWaves[difficulty],
    gold: startGold,
    essence: startEssence,
    lives: startLives,
    maxLives: startLives,
    commandLimit: startCmd,
    spinsThisWave: 0,
    totalSpins: 0,
    spinsTowardCore: 0,
    coreInterval,
    nudgesLeft: startNudges,
    usedTwistedBellThisWave: false,
    usedGoldenCrestNudgeThisWave: false,
    bannedSymbol: null,
    whetstoneActive: false,
    slotLuckLv: 0,
    goldenLeverActive: false,
    slotGrid: initialGrid,
    lastWins: [],
    lastSpinWasJackpot: false,
    lastSpinAutoRerolled: false,
    units: [starterWarrior, starterArcher],
    selectedUnitUid: starterWarrior.uid,
    absorbMode: false,
    cores: [],
    manuals: {},
    globalAtkBonusPct: 0,
    globalHpBonusPct: 0,
    items: [],
    shopOffers: buildShopOffers(rng),
    shopRerollCost: 1,
    pendingCoreDraft: null,
    coreDraftMinimized: false,
    pendingImprint: null,
    pendingPromotion: null,
    pendingAwakening: null,
    lastWaveStats: [],
    runElapsedSec: 0,
    endlessMode: false,
    autoWave: false,
    runResult: null
  };

  refreshArmyStats(run, meta, catalog, true);
  return run;
}

export function buyShopOffer(
  run: RunState,
  offerId: string,
  meta: MetaSaveV1,
  catalog: RosterCatalog
): { ok: boolean; message: string } {
  if (run.phase !== 'prep') return { ok: false, message: 'Shop only open in Prep Phase.' };
  if (hasPendingChoice(run)) return { ok: false, message: 'Resolve pending choice first.' };
  const offer = run.shopOffers.find((o) => o.offerId === offerId);
  if (!offer || offer.purchased) return { ok: false, message: 'Already purchased.' };
  if (run.essence < offer.costEssence) return { ok: false, message: 'Not enough Essence.' };

  const item = ITEMS_BY_ID[offer.itemId];
  if (!item) return { ok: false, message: 'Unknown item.' };

  if (item.kind === 'consumable') {
    const distinctCount = new Set(run.items).size;
    if (distinctCount >= 8 && !run.items.includes(item.id)) {
      return { ok: false, message: 'Item bag full (8/8 slots)! Use an item first.' };
    }
  }

  run.essence -= offer.costEssence;
  offer.purchased = true;

  if (item.kind === 'manual' && item.manualClass) {
    const nextLv = (run.manuals[item.manualClass] ?? 0) + 1;
    run.manuals[item.manualClass] = nextLv;
    refreshArmyStats(run, meta, catalog, true);
    return { ok: true, message: `${item.name} upgraded to Lv.${nextLv}!` };
  }

  if (item.kind === 'instant') {
    if (item.id === 'command_banner') {
      run.commandLimit += 1;
    } else if (item.id === 'iron_gauntlet') {
      run.globalAtkBonusPct += 0.08;
    } else if (item.id === 'steel_cuirass') {
      run.globalHpBonusPct += 0.1;
    } else if (item.id === 'heart_tonic') {
      if (run.lives < run.maxLives) run.lives += 1;
      else {
        run.maxLives += 1;
        run.lives += 1;
      }
    }
    refreshArmyStats(run, meta, catalog, true);
    return { ok: true, message: `Activated ${item.name}!` };
  }

  run.items.push(item.id);
  refreshArmyStats(run, meta, catalog, true);
  return { ok: true, message: `Purchased ${item.name}!` };
}

export function rerollShop(run: RunState, rng: () => number = Math.random): boolean {
  if (run.phase !== 'prep') return false;
  if (hasPendingChoice(run)) return false;
  if (run.essence < run.shopRerollCost) return false;
  run.essence -= run.shopRerollCost;
  run.shopRerollCost += 1;
  run.shopOffers = buildShopOffers(rng);
  return true;
}

export function upgradeSlotLuck(run: RunState): { ok: boolean; message: string } {
  if (run.phase !== 'prep') return { ok: false, message: 'Upgrade Slot Luck in Prep Phase.' };
  if (hasPendingChoice(run)) return { ok: false, message: 'Resolve pending choice first.' };
  if (run.slotLuckLv >= MAX_SLOT_LUCK_LV) {
    return { ok: false, message: 'Slot Luck already maxed!' };
  }
  const cost = getSlotLuckUpgradeCost(run);
  if (run.gold < cost) {
    return { ok: false, message: `Need ${cost} Gold to upgrade Slot Luck.` };
  }
  run.gold -= cost;
  run.slotLuckLv += 1;
  return { ok: true, message: `Slot Luck upgraded to LV ${run.slotLuckLv}!` };
}

export function useInventoryItem(
  run: RunState,
  itemIndex: number,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): { ok: boolean; message: string; summoned?: SummonedUnitInfo } {
  if (run.phase !== 'prep') return { ok: false, message: 'Use items during Prep Phase.' };
  if (hasPendingChoice(run)) return { ok: false, message: 'Resolve pending choice first.' };
  const itemId = run.items[itemIndex];
  if (!itemId) return { ok: false, message: 'No item in slot.' };
  const item = ITEMS_BY_ID[itemId];
  if (!item) return { ok: false, message: 'Unknown item.' };

  const classes: Array<'warrior' | 'archer' | 'spearman' | 'mage' | 'cavalry' | 'duelist'> = [
    'warrior',
    'archer',
    'spearman',
    'mage',
    'cavalry',
    'duelist'
  ];
  const imprintIds = IMPRINTS.map((i) => i.id);
  let summoned: SummonedUnitInfo | undefined;

  switch (itemId) {
    case 'free_spin_token':
      run.gold += 120;
      break;
    case 'nudge_kit':
      run.nudgesLeft += 2;
      break;
    case 'golden_lever':
      run.goldenLeverActive = true;
      break;
    case 'fate_stone_basic': {
      const cls = classes[Math.floor(rng() * classes.length)];
      const def = pickUnitByClassAndTier(cls, 2, catalog, rng);
      const u = createUnitInstance(def.id, catalog, run.units.length, imprintIds, rng);
      run.units.push(u);
      run.selectedUnitUid = u.uid;
      summoned = { uid: u.uid, defId: def.id, name: def.name, classId: def.class, grade: def.grade, tier: def.tier, chancePct: 100, x: u.x, y: u.y };
      break;
    }
    case 'fate_stone_rare': {
      const cls = classes[Math.floor(rng() * classes.length)];
      const def = pickUnitByClassAndTier(cls, 3, catalog, rng);
      const u = createUnitInstance(def.id, catalog, run.units.length, imprintIds, rng);
      if (u.imprints.length === 0) {
        u.imprints.push(imprintIds[Math.floor(rng() * imprintIds.length)]);
      }
      run.units.push(u);
      run.selectedUnitUid = u.uid;
      summoned = { uid: u.uid, defId: def.id, name: def.name, classId: def.class, grade: def.grade, tier: def.tier, chancePct: 100, x: u.x, y: u.y };
      break;
    }
    case 'fate_stone_legendary': {
      const cls = classes[Math.floor(rng() * classes.length)];
      const def = pickUnitByClassAndTier(cls, 4, catalog, rng);
      const u = createUnitInstance(def.id, catalog, run.units.length, imprintIds, rng);
      run.units.push(u);
      run.selectedUnitUid = u.uid;
      summoned = { uid: u.uid, defId: def.id, name: def.name, classId: def.class, grade: def.grade, tier: def.tier, chancePct: 100, x: u.x, y: u.y };
      break;
    }
    case 'fate_stone_prism': {
      const cls = classes[Math.floor(rng() * classes.length)];
      const def = pickUnitByClassAndTier(cls, 5, catalog, rng);
      const u = createUnitInstance(def.id, catalog, run.units.length, imprintIds, rng);
      run.units.push(u);
      run.selectedUnitUid = u.uid;
      summoned = { uid: u.uid, defId: def.id, name: def.name, classId: def.class, grade: def.grade, tier: def.tier, chancePct: 100, x: u.x, y: u.y };
      break;
    }
    case 'absorb_elixir': {
      const target =
        run.units.find((u) => u.uid === run.selectedUnitUid) ?? run.units[0];
      if (!target) return { ok: false, message: 'Select a unit first.' };
      target.absorbLv += 3;
      const def = catalog.alliesById[target.defId];
      if (def && def.tier < 5) {
        target.promoXp += 3;
      } else {
        target.promoXp = 0;
      }
      if (def && def.tier < 5 && target.promoXp >= target.promoGoal && def.promotes_to.length > 0) {
        if (def.promotes_to.length === 1) {
          applyPromotion(target, def.promotes_to[0], catalog);
        } else {
          run.pendingPromotion = {
            unitUid: target.uid,
            options: [...def.promotes_to]
          };
        }
      }
      checkAwakeningTrigger(run, target, meta, catalog);
      break;
    }
    case 'battle_whetstone':
      run.whetstoneActive = true;
      break;
    default:
      return { ok: false, message: 'Cannot use item.' };
  }

  run.items.splice(itemIndex, 1);
  refreshArmyStats(run, meta, catalog, true);
  return { ok: true, message: `Used ${item.name}!`, summoned };
}

export function selectCoreChoice(run: RunState, coreId: string, meta: MetaSaveV1, catalog: RosterCatalog): void {
  if (!run.pendingCoreDraft) return;
  if (!CORES_BY_ID[coreId]) return;
  applyCoreImmediateEffects(run, coreId);
  run.pendingCoreDraft = null;
  run.coreDraftMinimized = false;
  refreshArmyStats(run, meta, catalog, true);
}

export function prepareUnitsForCombat(run: RunState, meta: MetaSaveV1, catalog: RosterCatalog): void {
  for (const unit of run.units) {
    unit.homeX = unit.x;
    unit.homeY = unit.y;
    unit.attackCooldown = 0;
    unit.hitFlashTimer = 0;
    unit.animState = 'idle';
  }
  refreshArmyStats(run, meta, catalog, true);
  run.phase = 'combat';
}

export function completeWaveVictory(
  run: RunState,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): { goldBonus: number; essenceEarned: number; campaignWon: boolean; originiteEarned: number } {
  // Restore surviving & downed allies back to their placed home spots
  for (const unit of run.units) {
    unit.x = unit.homeX;
    unit.y = unit.homeY;
    unit.animState = 'idle';
    unit.animTimer = 0;
  }

  const waveGold = 85 + run.wave * 14 + (run.cores.includes('coin_sack') ? 35 : 0);
  const interestRank = meta.upgrades['interest_cap'] ?? 0;
  const interestGold =
    interestRank > 0 ? Math.min(interestRank * 50, Math.floor(run.gold * 0.1)) : 0;

  const essenceEarned =
    3 + (meta.upgrades['essence_gain'] ?? 0) * 2 + (run.cores.includes('essence_vein') ? 3 : 0);

  run.gold += waveGold + interestGold;
  run.essence += essenceEarned;
  run.whetstoneActive = false;

  const stageIdx = STAGES.findIndex((s) => s.id === run.stageId);
  const diffFactor = run.difficulty === 'hard' ? 1.5 : run.difficulty === 'normal' ? 1.1 : 0.85;
  const stageFactor = 1 + Math.max(0, stageIdx) * 0.25;

  if (!run.endlessMode && run.wave >= run.maxWaves) {
    const originiteEarned = Math.max(8, Math.round(run.wave * 1.4 * diffFactor * stageFactor));
    run.phase = 'victory';
    run.runResult = {
      won: true,
      reason: `Stage Cleared! Defeated ${STAGES_BY_ID[run.stageId]?.name ?? run.stageId}!`,
      originiteEarned,
      wavesCleared: run.wave
    };
    meta.originite += originiteEarned;
    meta.totalRuns += 1;
    meta.totalWins += 1;
    meta.bestWaveByStage[run.stageId] = Math.max(
      meta.bestWaveByStage[run.stageId] ?? 0,
      run.wave
    );
    const nextStage = STAGES[stageIdx + 1];
    if (nextStage && !meta.unlockedStages.includes(nextStage.id)) {
      meta.unlockedStages.push(nextStage.id);
    }
    refreshArmyStats(run, meta, catalog, true);
    return {
      goldBonus: waveGold + interestGold,
      essenceEarned,
      campaignWon: true,
      originiteEarned
    };
  }

  if (run.endlessMode) {
    meta.bestWaveByStage[run.stageId] = Math.max(
      meta.bestWaveByStage[run.stageId] ?? 0,
      run.wave
    );
  }

  run.wave += 1;
  run.spinsThisWave = 0;
  run.usedTwistedBellThisWave = false;
  if (run.cores.includes('golden_crest')) {
    run.nudgesLeft += 1;
  }
  run.shopOffers = buildShopOffers(rng);
  run.shopRerollCost = 1;
  run.phase = 'prep';
  refreshArmyStats(run, meta, catalog, true);

  return {
    goldBonus: waveGold + interestGold,
    essenceEarned,
    campaignWon: false,
    originiteEarned: 0
  };
}

export function buyMetaUpgrade(
  meta: MetaSaveV1,
  nodeId: string
): { ok: boolean; reason?: string } {
  const node = META_TREE.find((n) => n.id === nodeId);
  if (!node) return { ok: false, reason: 'UNKNOWN UPGRADE' };
  const rank = meta.upgrades[node.id] ?? 0;
  if (rank >= node.maxRank) return { ok: false, reason: 'MAX RANK' };
  const reqOk = !node.requires || (meta.upgrades[node.requires] ?? 0) > 0;
  if (!reqOk) return { ok: false, reason: `REQUIRES ${node.requires}` };
  const cost = node.cost + rank * 3;
  if (meta.originite < cost) return { ok: false, reason: 'INSUFFICIENT ORIGINITE' };
  meta.originite -= cost;
  meta.upgrades[node.id] = rank + 1;
  return { ok: true };
}

export function finishRunDefeat(run: RunState, meta: MetaSaveV1, reason: string): number {
  const wavesCleared = Math.max(0, run.wave - 1);
  const stageIdx = STAGES.findIndex((s) => s.id === run.stageId);
  const diffFactor = run.difficulty === 'hard' ? 1.3 : run.difficulty === 'normal' ? 1.0 : 0.8;
  const originiteEarned = Math.max(2, Math.round((wavesCleared * 0.85 + 2) * diffFactor * (1 + Math.max(0, stageIdx) * 0.2)));

  run.phase = 'gameover';
  run.runResult = {
    won: false,
    reason,
    originiteEarned,
    wavesCleared
  };

  meta.originite += originiteEarned;
  meta.totalRuns += 1;
  meta.bestWaveByStage[run.stageId] = Math.max(
    meta.bestWaveByStage[run.stageId] ?? 0,
    wavesCleared
  );

  return originiteEarned;
}
