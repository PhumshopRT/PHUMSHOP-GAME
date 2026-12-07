import { describe, expect, it } from 'vitest';
import {
  ALLY_MAX_X,
  ALLY_MIN_X,
  BOSS_LANE_Y,
  WALK_MAX_Y,
  WALK_MIN_Y
} from '../../data/arenaBounds';
import { getRosterCatalog } from '../../data/fallbackRoster';
import { CORES } from '../../data/cores';
import { FACTION_LIST } from '../../data/factions';
import {
  getAwakeningText,
  getClassName,
  getCoreText,
  getFactionText,
  getGradeLabel,
  getImprintRarityLabel,
  getImprintText,
  getItemText,
  getMetaNodeText,
  getStageText,
  getUiStrings
} from '../../data/i18n';
import { AWAKENING_CARDS, IMPRINTS } from '../../data/imprints';
import { SHOP_ITEMS } from '../../data/items';
import { META_TREE } from '../../data/metaTree';
import { STAGES } from '../../data/stages';
import {
  computeAbsorbGain,
  computePromoXpGain,
  DONOR_ABSORB_BONUS_BY_TIER,
  getGradeForTier,
  getImprintSlotsForTier,
  getPromoGoalForTier,
  IMPRINT_SLOTS_BY_TIER,
  PROMO_GOAL_BY_TIER,
  TIER_GRADE_MAP
} from '../../data/progression';
import { getRarityDisplay, RARITY_BY_GRADE } from '../../data/rarities';
import {
  absorbSingleUnit,
  checkAwakeningTrigger,
  computeFactionSynergies,
  computeUnitStats,
  holdToAbsorbUnlocked,
  resolveAwakeningDecision,
  resolveImprintDecision,
  resolvePromotionDecision
} from '../ArmySystem';
import { createWaveRuntime, stepCombatSim } from '../CombatSim';
import {
  buildShopOffers,
  buyMetaUpgrade,
  buyShopOffer,
  createNewRun,
  rerollShop,
  upgradeSlotLuck,
  useInventoryItem
} from '../RunManager';
import { createDefaultSave, loadMetaSave, writeMetaSave } from '../SaveSystem';
import {
  canSpin,
  checkFullJackpot,
  computeSummonOdds,
  createUnitInstance,
  evaluatePaylines,
  executeSpin,
  getSlotLuckUpgradeCost,
  getSpinCost,
  MAX_SLOT_LUCK_LV,
  nudgeColumn,
  rollSummonTier
} from '../SlotEngine';
import { SlotSymbol } from '../../types/game';

describe('Slotbound Pixel Core Simulation', () => {
  const catalog = getRosterCatalog();
  const imprintIds = IMPRINTS.map((i) => i.id);

  it('evaluates all 8 paylines, Joker wildcards, 3-Joker Jester, and 9-cell Prism Jackpot', () => {
    const rowWin: SlotSymbol[] = [
      'warrior', 'warrior', 'jester',
      'archer', 'mage', 'duelist',
      'spearman', 'cavalry', 'archer'
    ];
    const wins1 = evaluatePaylines(rowWin);
    expect(wins1.length).toBe(1);
    expect(wins1[0].symbol).toBe('warrior');
    expect(wins1[0].isTripleJoker).toBe(false);

    const diagJester: SlotSymbol[] = [
      'jester', 'archer', 'spearman',
      'mage', 'jester', 'duelist',
      'cavalry', 'archer', 'jester'
    ];
    const wins2 = evaluatePaylines(diagJester);
    expect(wins2.some((w) => w.isTripleJoker && w.symbol === 'jester')).toBe(true);

    const fullJackpot: SlotSymbol[] = [
      'mage', 'jester', 'mage',
      'mage', 'mage', 'jester',
      'jester', 'mage', 'mage'
    ];
    expect(checkFullJackpot(fullJackpot)).toBe('mage');
    expect(evaluatePaylines(fullJackpot).length).toBe(8);
  });

  it('escalates spin cost (+50g per spin) and locks spinning when exceeding Command Limit', () => {
    const meta = createDefaultSave();
    const run = createNewRun('open_forest', 'normal', meta, catalog, () => 0.5);
    run.gold = 2000;
    run.commandLimit = 20;
    let step = 0;
    const mixedRng = () => {
      step += 1;
      return (step % 5) * 0.2 + 0.05;
    };
    expect(getSpinCost(run)).toBe(100);
    executeSpin(run, meta, catalog, imprintIds, mixedRng);
    expect(getSpinCost(run)).toBe(150);
    executeSpin(run, meta, catalog, imprintIds, mixedRng);
    expect(getSpinCost(run)).toBe(200);

    // Push units past command limit
    while (run.units.length <= run.commandLimit) {
      run.units.push(createUnitInstance(catalog.allies[0].id, catalog, run.units.length, imprintIds, () => 0.5));
    }
    const check = canSpin(run);
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('UNIT CAP EXCEEDED');
  });

  it('nudges a column to complete a winning line and spawn a unit', () => {
    const meta = createDefaultSave();
    const run = createNewRun('open_forest', 'normal', meta, catalog, () => 0.5);
    run.slotGrid = [
      'warrior', 'warrior', 'archer',
      'spearman', 'mage', 'warrior',
      'cavalry', 'duelist', 'mage'
    ];
    run.lastWins = [];
    run.nudgesLeft = 2;
    const before = run.units.length;
    const res = nudgeColumn(run, 2, -1, catalog, imprintIds, () => 0.5);
    expect(res).not.toBeNull();
    expect(res!.newWins.length).toBe(1);
    expect(res!.newWins[0].symbol).toBe('warrior');
    expect(run.units.length).toBe(before + 1);
    expect(run.nudgesLeft).toBe(1);
  });

  it('handles Absorb, Lock protection, Imprint graft vs convert, and Promotion', () => {
    const meta = createDefaultSave();
    const run = createNewRun('open_forest', 'normal', meta, catalog, () => 0.5);
    const carry = run.units[0];
    const lockedAlly = run.units[1];
    lockedAlly.locked = true;

    const t2Def = catalog.allies.find((u) => u.tier === 2) ?? catalog.allies[0];
    const donor = createUnitInstance(t2Def.id, catalog, 2, imprintIds, () => 0.2);
    donor.imprints = ['overlord'];
    run.units.push(donor);

    const res = absorbSingleUnit(run, carry.uid, donor.uid, meta, catalog, () => 0.5);
    expect(res.ok).toBe(true);
    expect(carry.absorbLv).toBeGreaterThan(1);
    expect(run.pendingImprint?.imprintId).toBe('overlord');

    resolveImprintDecision(run, 'graft', meta, catalog);
    expect(carry.imprints).toContain('overlord');
    expect(run.pendingImprint).toBeNull();

    // Locked ally must remain safe during Hold-to-Absorb
    const t1Def = catalog.allies.find((u) => u.class === 'archer' && u.tier === 1) ?? catalog.allies[0];
    const extra = createUnitInstance(t1Def.id, catalog, 3, imprintIds, () => 0.5);
    run.units.push(extra);
    const absorbed = holdToAbsorbUnlocked(run, carry.uid, meta, catalog, () => 0.5);
    expect(absorbed).toBe(1);
    expect(run.units.some((u) => u.uid === lockedAlly.uid)).toBe(true);
  });

  it('computes 10-Faction synergies accurately', () => {
    const meta = createDefaultSave();
    const run = createNewRun('open_forest', 'normal', meta, catalog, () => 0.5);
    const firstFaction = catalog.allies.find((u) => u.faction !== null)?.faction ?? 'empire';
    const matchingDefs = catalog.allies.filter((u) => u.faction === firstFaction).slice(0, 2);
    expect(matchingDefs.length).toBe(2);
    const u1 = createUnitInstance(matchingDefs[0].id, catalog, 2, imprintIds, () => 0.5);
    const u2 = createUnitInstance(matchingDefs[1].id, catalog, 3, imprintIds, () => 0.5);
    run.units.push(u1, u2);
    const syns = computeFactionSynergies(run.units, catalog);
    const fac = syns.find((s) => s.faction === firstFaction);
    expect(fac?.count).toBe(2);
    expect(fac?.activeTier).toBe(1);
  });

  it('causes immediate Game Over on Judgment Wave leak regardless of remaining lives', () => {
    const meta = createDefaultSave();
    const run = createNewRun('open_forest', 'normal', meta, catalog, () => 0.5);
    run.wave = 5;
    run.lives = 5;
    run.units = [];
    const runtime = createWaveRuntime(run, catalog, () => 0.5);
    expect(runtime.isJudgment).toBe(true);

    // Step simulation until enemy spawns and reaches left gate (x <= 18)
    for (let i = 0; i < 400; i++) {
      stepCombatSim(run, runtime, meta, catalog, 0.1, () => 0.5);
      if (runtime.finished) break;
    }
    expect(runtime.finished).toBe(true);
    expect(runtime.won).toBe(false);
    expect(runtime.failReason).toContain('Judgment Wave failed');
  });

  it('persists and recovers SaveSystem state with version 1', () => {
    const store: Record<string, string> = {};
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {},
      key: () => null,
      length: 0
    };

    const save = createDefaultSave();
    save.originite = 42;
    save.upgrades['command_limit'] = 2;
    expect(writeMetaSave(save)).toBe(true);

    const loaded = loadMetaSave();
    expect(loaded.save.originite).toBe(42);
    expect(loaded.save.upgrades['command_limit']).toBe(2);
  });

  it('matches Slotbound campaign wave milestones (Easy 10, Normal 20, Hard 30; Judgment W5 horde, Boss W10)', () => {
    const meta = createDefaultSave();
    const easyRun = createNewRun('wasteland', 'easy', meta, catalog, () => 0.5);
    const normRun = createNewRun('wasteland', 'normal', meta, catalog, () => 0.5);
    const hardRun = createNewRun('wasteland', 'hard', meta, catalog, () => 0.5);
    expect(easyRun.maxWaves).toBe(10);
    expect(normRun.maxWaves).toBe(20);
    expect(hardRun.maxWaves).toBe(30);

    // Wave 5 = Judgment Horde Rush (no boss)
    normRun.wave = 5;
    const rt5 = createWaveRuntime(normRun, catalog, () => 0.5);
    expect(rt5.isJudgment).toBe(true);
    expect(rt5.isBossWave).toBe(false);
    expect(rt5.spawnQueue.length).toBeGreaterThanOrEqual(14);
    expect(rt5.spawnQueue.some((s) => s.def.is_boss)).toBe(false);

    // Wave 10 = Boss Checkpoint (includes boss)
    normRun.wave = 10;
    const rt10 = createWaveRuntime(normRun, catalog, () => 0.5);
    expect(rt10.isBossWave).toBe(true);
    expect(rt10.spawnQueue.some((s) => s.def.is_boss)).toBe(true);

    // Step melee combat and verify attackSeq increments for animation/lunge triggers
    normRun.wave = 1;
    const rt1 = createWaveRuntime(normRun, catalog, () => 0.5);
    for (let i = 0; i < 120; i++) {
      stepCombatSim(normRun, rt1, meta, catalog, 0.1, () => 0.5);
    }
    expect(normRun.units.some((u) => u.attackSeq > 0)).toBe(true);
  });

  it('keeps all allies, spawned enemies, and bosses strictly inside walkable ground Y bounds', () => {
    const meta = createDefaultSave();
    const run = createNewRun('wasteland', 'normal', meta, catalog, () => 0.5);

    for (const u of run.units) {
      expect(u.x).toBeGreaterThanOrEqual(ALLY_MIN_X);
      expect(u.x).toBeLessThanOrEqual(ALLY_MAX_X);
      expect(u.y).toBeGreaterThanOrEqual(WALK_MIN_Y);
      expect(u.y).toBeLessThanOrEqual(WALK_MAX_Y);
    }

    for (let idx = 0; idx < 24; idx++) {
      const def = catalog.allies[idx % catalog.allies.length];
      const u = createUnitInstance(def.id, catalog, idx, imprintIds, () => (idx % 10) / 10);
      expect(u.x).toBeGreaterThanOrEqual(ALLY_MIN_X);
      expect(u.x).toBeLessThanOrEqual(ALLY_MAX_X);
      expect(u.y).toBeGreaterThanOrEqual(WALK_MIN_Y);
      expect(u.y).toBeLessThanOrEqual(WALK_MAX_Y);
      run.units.push(u);
    }

    run.wave = 10;
    const rtBoss = createWaveRuntime(run, catalog, () => 0.25);
    let sawBossSpawn = false;
    for (let i = 0; i < 60; i++) {
      const hadBoss = rtBoss.enemies.some((e) => e.isBoss);
      stepCombatSim(run, rtBoss, meta, catalog, 0.1, () => (i % 7) / 7);
      const boss = rtBoss.enemies.find((e) => e.isBoss);
      if (!hadBoss && boss) {
        sawBossSpawn = true;
        expect(boss.y).toBeGreaterThanOrEqual(WALK_MIN_Y);
        expect(boss.y).toBeLessThanOrEqual(WALK_MAX_Y);
        expect(Math.abs(boss.y - BOSS_LANE_Y)).toBeLessThan(3);
      }
      for (const u of run.units) {
        expect(u.y).toBeGreaterThanOrEqual(WALK_MIN_Y);
        expect(u.y).toBeLessThanOrEqual(WALK_MAX_Y);
      }
      for (const e of rtBoss.enemies) {
        expect(e.y).toBeGreaterThanOrEqual(WALK_MIN_Y);
        expect(e.y).toBeLessThanOrEqual(WALK_MAX_Y);
      }
    }
    expect(sawBossSpawn).toBe(true);
  });

  it('computes 5-tier Slotbound rarity odds and summons Common through Prism tiers on winning paylines', () => {
    const meta = createDefaultSave();
    const run = createNewRun('wasteland', 'normal', meta, catalog, () => 0.5);

    const baseOdds = computeSummonOdds(run, meta, 1);
    expect(baseOdds.uncommon).toBe(15);
    expect(baseOdds.rare).toBe(3);
    expect(baseOdds.legendary).toBe(0.1);
    expect(baseOdds.prism).toBe(0.02);
    expect(baseOdds.common).toBe(81.88);
    expect(
      Number((baseOdds.common + baseOdds.uncommon + baseOdds.rare + baseOdds.legendary + baseOdds.prism).toFixed(2))
    ).toBe(100);

    // Upgrade Slot Luck + activate Golden Lever
    run.gold = 2000;
    const up = upgradeSlotLuck(run);
    expect(up.ok).toBe(true);
    expect(run.slotLuckLv).toBe(1);
    run.goldenLeverActive = true;
    const boosted = computeSummonOdds(run, meta, 2);
    expect(boosted.rare).toBeGreaterThan(baseOdds.rare);
    expect(boosted.legendary).toBeGreaterThan(baseOdds.legendary);
    expect(boosted.prism).toBeGreaterThan(baseOdds.prism);

    // Roll verification across all 5 tiers
    expect(rollSummonTier(baseOdds, () => 0.0001).tier).toBe(5);
    expect(rollSummonTier(baseOdds, () => 0.0005).tier).toBe(4);
    expect(rollSummonTier(baseOdds, () => 0.015).tier).toBe(3);
    expect(rollSummonTier(baseOdds, () => 0.1).tier).toBe(2);
    expect(rollSummonTier(baseOdds, () => 0.5).tier).toBe(1);

    // Spin resets Golden Lever and populates summonedUnits with metadata
    run.commandLimit = 20;
    const spinSeq = [
      // 9 reel cells (all warrior = jackpot, or 3 top row warrior + others different)
      0.01, 0.01, 0.01,
      0.35, 0.65, 0.8,
      0.5, 0.7, 0.9,
      // 1 payline roll -> 0.005 (Hits Rare or Legendary depending on boosted odds!)
      0.005,
      // Imprint / placement fallbacks
      0.5, 0.5, 0.5
    ];
    let idx = 0;
    const seqRng = () => {
      const val = spinSeq[idx] ?? 0.5;
      idx += 1;
      return val;
    };
    const outcome = executeSpin(run, meta, catalog, imprintIds, seqRng);
    expect(outcome).not.toBeNull();
    expect(run.goldenLeverActive).toBe(false);
    expect(outcome!.summonedUnits.length).toBeGreaterThan(0);
    expect(outcome!.summonedUnits[0].tier).toBeGreaterThanOrEqual(3);
  });

  it('supports 3-slot Skeleton Shop, stacking Class Manuals, Power/Armor boosters, and rerolls', () => {
    const meta = createDefaultSave();
    const run = createNewRun('wasteland', 'normal', meta, catalog, () => 0.5);
    expect(run.shopOffers.length).toBe(3);
    expect(run.shopRerollCost).toBe(1);

    const mageDef = catalog.allies.find((u) => u.class === 'mage' && u.tier === 1) ?? catalog.allies[0];
    const mageUnit = createUnitInstance(mageDef.id, catalog, 2, imprintIds, () => 0.5);
    const warriorUnit = run.units[0];
    run.units.push(mageUnit);

    const mageBase = computeUnitStats(mageUnit, run, meta, catalog);
    const warriorBase = computeUnitStats(warriorUnit, run, meta, catalog);

    // Purchase Mage Manual Lv.1 and Lv.2
    run.essence = 30;
    run.shopOffers = [
      { offerId: 'o1', itemId: 'manual_mage', costEssence: 4, purchased: false },
      { offerId: 'o2', itemId: 'manual_mage', costEssence: 4, purchased: false },
      { offerId: 'o3', itemId: 'iron_gauntlet', costEssence: 2, purchased: false }
    ];
    expect(buyShopOffer(run, 'o1', meta, catalog).ok).toBe(true);
    expect(buyShopOffer(run, 'o2', meta, catalog).ok).toBe(true);
    expect(run.manuals.mage).toBe(2);

    const mageAfterManual = computeUnitStats(mageUnit, run, meta, catalog);
    const warriorAfterManual = computeUnitStats(warriorUnit, run, meta, catalog);
    expect(mageAfterManual.atk).toBeGreaterThan(mageBase.atk);
    expect(mageAfterManual.atkSpeed).toBeGreaterThan(mageBase.atkSpeed);
    expect(warriorAfterManual.atk).toBe(warriorBase.atk);

    // Purchase Power Tonic (+8% global ATK) and verify reroll starts at 1 essence
    expect(buyShopOffer(run, 'o3', meta, catalog).ok).toBe(true);
    expect(run.globalAtkBonusPct).toBeCloseTo(0.08, 4);
    expect(computeUnitStats(warriorUnit, run, meta, catalog).atk).toBeGreaterThan(warriorBase.atk);

    expect(rerollShop(run, () => 0.4)).toBe(true);
    expect(run.shopOffers.length).toBe(3);
    expect(run.shopRerollCost).toBe(2);
    expect(buildShopOffers(() => 0.3).length).toBe(3);
  });

  it('enforces all 155 canonical roster units, Grade-to-Tier mappings, Imprint slots, and Tier 5 cap', () => {
    expect(catalog.allies.length).toBe(155);
    expect(TIER_GRADE_MAP).toEqual({
      1: 'normal',
      2: 'advanced',
      3: 'rare',
      4: 'legendary',
      5: 'prism'
    });
    expect(IMPRINT_SLOTS_BY_TIER).toEqual({ 1: 1, 2: 1, 3: 2, 4: 2, 5: 3 });
    expect(PROMO_GOAL_BY_TIER).toEqual({ 1: 3, 2: 5, 3: 8, 4: 12, 5: 0 });

    const counts: Record<string, number> = {};
    for (const u of catalog.allies) {
      counts[u.class] = (counts[u.class] ?? 0) + 1;
      expect(u.grade).toBe(getGradeForTier(u.tier));
      expect(u.imprint_slots).toBe(getImprintSlotsForTier(u.tier));
      const rar = RARITY_BY_GRADE[getGradeForTier(u.tier)];
      expect(getRarityDisplay(u.grade, u.tier).label).toBe(rar.label);

      for (const targetId of u.promotes_to) {
        expect(catalog.alliesById[targetId]).toBeDefined();
      }
      if (u.tier === 5) {
        expect(u.promotes_to.length).toBe(0);
        expect(getPromoGoalForTier(u.tier)).toBe(0);
      }
    }

    expect(counts.warrior).toBe(25);
    expect(counts.archer).toBe(25);
    expect(counts.spearman).toBe(25);
    expect(counts.mage).toBe(25);
    expect(counts.cavalry).toBe(25);
    expect(counts.duelist).toBe(25);
    expect(counts.jester).toBe(5);
  });

  it('computes exact Absorb donor contributions, same-class bonus, Promotion XP, ATK/HP scaling, and multi-branch Promotion', () => {
    const meta = createDefaultSave();
    const run = createNewRun('open_forest', 'normal', meta, catalog, () => 0.5);

    expect(DONOR_ABSORB_BONUS_BY_TIER).toEqual({ 1: 1, 2: 2, 3: 4, 4: 7, 5: 12 });
    // Donor Tier 1..5 base (absorbLv=1) + different vs same class
    expect(computeAbsorbGain(1, 1, false)).toBe(1);
    expect(computeAbsorbGain(1, 1, true)).toBe(2);
    expect(computeAbsorbGain(1, 2, false)).toBe(2);
    expect(computeAbsorbGain(1, 3, false)).toBe(4);
    expect(computeAbsorbGain(1, 4, false)).toBe(7);
    expect(computeAbsorbGain(1, 5, false)).toBe(12);
    // Donor with absorbLv 5, Tier 3, same class -> 5 + 4 - 1 + 1 = 9
    expect(computeAbsorbGain(5, 3, true)).toBe(9);
    // Promotion XP: ceil(gainedLv * 0.8)
    expect(computePromoXpGain(1)).toBe(1);
    expect(computePromoXpGain(2)).toBe(2);
    expect(computePromoXpGain(4)).toBe(4);
    expect(computePromoXpGain(9)).toBe(8);

    // ATK & HP level scaling: ATK = 1 + (lv-1)*0.16, HP = 1 + (lv-1)*0.14
    const recip = run.units[0];
    const rDef = catalog.alliesById[recip.defId];
    recip.absorbLv = 6; // +80% ATK, +70% HP
    const scaledStats = computeUnitStats(recip, run, meta, catalog);
    expect(scaledStats.atk).toBe(Math.round(rDef.base_stats.atk * (1 + 5 * 0.16)));
    expect(scaledStats.maxHp).toBe(Math.round(rDef.base_stats.hp * (1 + 5 * 0.14)));

    // Multi-branch Promotion on Tier 1 Warrior when promoXp >= 3
    recip.absorbLv = 1;
    recip.promoXp = 0;
    const t2Arch = catalog.allies.find((u) => u.class === 'archer' && u.tier === 2)!;
    const donor = createUnitInstance(t2Arch.id, catalog, 2, imprintIds, () => 0.99);
    donor.absorbLv = 3; // gainedLv = 3 + 2 - 1 + 0 = 4 -> promoXp = ceil(4*0.8)=4 >= promoGoal(3)
    run.units.push(donor);
    const abRes = absorbSingleUnit(run, recip.uid, donor.uid, meta, catalog, () => 0.99);
    expect(abRes.ok).toBe(true);
    expect(abRes.gainedLv).toBe(4);
    expect(recip.absorbLv).toBe(5);
    expect(run.pendingPromotion).not.toBeNull();
    expect(run.pendingPromotion!.options.length).toBeGreaterThan(1);

    // Invalid promotion branch rejected, valid branch promotes cleanly
    expect(resolvePromotionDecision(run, 'nonexistent_unit', meta, catalog)).toBe(false);
    const chosenTarget = run.pendingPromotion!.options[0];
    expect(resolvePromotionDecision(run, chosenTarget, meta, catalog)).toBe(true);
    expect(run.pendingPromotion).toBeNull();
    expect(recip.defId).toBe(chosenTarget);
    expect(recip.promoXp).toBe(0);
    expect(recip.promoGoal).toBe(5);
    expect(recip.absorbLv).toBe(5);
  });

  it('enforces Imprint capacity limits, duplicate protection, Slot Luck cap/costs, Awakening thresholds, and Meta ranks', () => {
    const meta = createDefaultSave();
    const run = createNewRun('wasteland', 'normal', meta, catalog, () => 0.5);

    // Imprint capacity & duplicate check on Tier 1 (max 1 slot)
    const carry = run.units[0];
    carry.imprints = ['aegis'];
    const dupDonor = createUnitInstance(catalog.allies[0].id, catalog, 2, imprintIds, () => 0.99);
    dupDonor.imprints = ['aegis'];
    run.units.push(dupDonor);
    absorbSingleUnit(run, carry.uid, dupDonor.uid, meta, catalog, () => 0.99);
    expect(run.pendingImprint?.canGraft).toBe(false);
    const lvBeforeConvert = carry.absorbLv;
    resolveImprintDecision(run, 'graft', meta, catalog); // cannot graft -> converts instead!
    expect(carry.imprints).toEqual(['aegis']);
    expect(carry.absorbLv).toBe(lvBeforeConvert + 2);
    if (run.pendingPromotion) {
      resolvePromotionDecision(run, run.pendingPromotion.options[0], meta, catalog);
    }

    // Slot Luck costs (120 + lv * 90) & Max Lv.8 + exact 100% odds sum
    run.gold = 99999;
    for (let lv = 0; lv < MAX_SLOT_LUCK_LV; lv++) {
      expect(getSlotLuckUpgradeCost(run)).toBe(120 + lv * 90);
      expect(upgradeSlotLuck(run).ok).toBe(true);
      const odds = computeSummonOdds(run, meta, 1);
      const total = Number(
        (odds.common + odds.uncommon + odds.rare + odds.legendary + odds.prism).toFixed(2)
      );
      expect(total).toBe(100);
    }
    expect(run.slotLuckLv).toBe(MAX_SLOT_LUCK_LV);
    expect(upgradeSlotLuck(run).ok).toBe(false);

    // Awakening thresholds (30, 60, 100), Dormant Power requirement, threshold-matched options, and chaining
    const t3Def = catalog.allies.find((u) => u.class === 'mage' && u.tier === 3)!;
    const t3Unit = createUnitInstance(t3Def.id, catalog, 3, imprintIds, () => 0.99);
    t3Unit.absorbLv = 105;
    run.units.push(t3Unit);

    // Dormant Power not unlocked -> no awakening trigger
    meta.upgrades['dormant_power'] = 0;
    checkAwakeningTrigger(run, t3Unit, meta, catalog);
    expect(run.pendingAwakening).toBeNull();

    // Unlock Dormant Power -> triggers 30 first with ONLY threshold 30 cards (2 cards)
    meta.upgrades['dormant_power'] = 1;
    checkAwakeningTrigger(run, t3Unit, meta, catalog);
    expect(run.pendingAwakening?.threshold).toBe(30);
    expect(run.pendingAwakening!.options.length).toBe(2);
    expect(run.pendingAwakening!.options.every((c) => c.threshold === 30)).toBe(true);

    // Reject wrong-threshold card during Lv.30 choice
    const lv100Card = AWAKENING_CARDS.find((c) => c.threshold === 100)!;
    expect(resolveAwakeningDecision(run, lv100Card.id, meta, catalog)).toBe(false);
    expect(run.pendingAwakening?.threshold).toBe(30);

    // Accept valid Lv.30 card -> automatically chains to Lv.60 (not skipped!)
    const lv30Card = run.pendingAwakening!.options[0];
    expect(resolveAwakeningDecision(run, lv30Card.id, meta, catalog)).toBe(true);
    expect(t3Unit.awakenings).toContain(lv30Card.id);
    expect(run.pendingAwakening?.threshold).toBe(60);
    expect(run.pendingAwakening!.options.every((c) => c.threshold === 60)).toBe(true);

    const lv60Card = run.pendingAwakening!.options[0];
    expect(resolveAwakeningDecision(run, lv60Card.id, meta, catalog)).toBe(true);
    expect(run.pendingAwakening?.threshold).toBe(100);
    expect(run.pendingAwakening!.options.every((c) => c.threshold === 100)).toBe(true);

    expect(resolveAwakeningDecision(run, lv100Card.id, meta, catalog)).toBe(true);
    expect(run.pendingAwakening).toBeNull();
    expect(t3Unit.awakenedThresholds).toEqual([30, 60, 100]);

    // Meta upgrades respect prerequisites & maxRank
    const freshMeta = createDefaultSave();
    freshMeta.originite = 500;
    freshMeta.upgrades = {};
    expect(buyMetaUpgrade(freshMeta, 'dormant_power').ok).toBe(false); // requires command_limit
    const cmdNode = META_TREE.find((n) => n.id === 'command_limit')!;
    for (let r = 0; r < cmdNode.maxRank; r++) {
      expect(buyMetaUpgrade(freshMeta, 'command_limit').ok).toBe(true);
    }
    expect(freshMeta.upgrades['command_limit']).toBe(cmdNode.maxRank);
    expect(buyMetaUpgrade(freshMeta, 'command_limit').ok).toBe(false);
    expect(buyMetaUpgrade(freshMeta, 'dormant_power').ok).toBe(true);
  });

  it('validates SaveSystem language migration and META_TREE maxRank clamping without corrupting valid saves', () => {
    const store: Record<string, string> = {};
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {},
      key: () => null,
      length: 0
    };

    const def = createDefaultSave();
    expect(def.settings.language).toBe('th');

    // Old save JSON missing settings.language + oversized upgrade rank gets clamped safely
    store['slotbound_pixel_save_v1'] = JSON.stringify({
      version: 1,
      originite: 99,
      upgrades: { dormant_power: 99, command_limit: 2 },
      unlockedStages: ['open_forest'],
      bestWaveByStage: { open_forest: 12 },
      totalRuns: 5,
      totalWins: 1,
      settings: { masterVolume: 0.5, battleSpeed: 2 }
    });

    const migrated = loadMetaSave();
    expect(migrated.save.originite).toBe(99);
    expect(migrated.save.upgrades['dormant_power']).toBe(1);
    expect(migrated.save.upgrades['command_limit']).toBe(2);
    expect(migrated.save.settings.language).toBe('th');
    expect(migrated.save.settings.battleSpeed).toBe(2);

    migrated.save.settings.language = 'en';
    writeMetaSave(migrated.save);
    expect(loadMetaSave().save.settings.language).toBe('en');
  });

  it('blocks gameplay actions during pending decisions and keeps Tier 5 promoXp at 0', () => {
    const meta = createDefaultSave();
    meta.upgrades['dormant_power'] = 1;
    const run = createNewRun('wasteland', 'normal', meta, catalog, () => 0.5);
    run.gold = 2000;
    run.essence = 50;
    run.items.push('free_spin_token');

    const t5Def = catalog.allies.find((u) => u.tier === 5)!;
    const t5Unit = createUnitInstance(t5Def.id, catalog, 2, imprintIds, () => 0.99);
    const donor = createUnitInstance(catalog.allies[0].id, catalog, 3, imprintIds, () => 0.99);
    run.units.push(t5Unit, donor);

    expect(absorbSingleUnit(run, t5Unit.uid, donor.uid, meta, catalog, () => 0.99).ok).toBe(true);
    expect(t5Unit.promoXp).toBe(0);
    expect(t5Unit.promoGoal).toBe(0);

    // Pending Awakening blocks absorb, holdToAbsorb, shop, luck upgrade, and items
    t5Unit.absorbLv = 30;
    checkAwakeningTrigger(run, t5Unit, meta, catalog);
    expect(run.pendingAwakening).not.toBeNull();

    const extraDonor = createUnitInstance(catalog.allies[0].id, catalog, 4, imprintIds, () => 0.99);
    run.units.push(extraDonor);
    expect(absorbSingleUnit(run, t5Unit.uid, extraDonor.uid, meta, catalog, () => 0.99).ok).toBe(false);
    expect(holdToAbsorbUnlocked(run, t5Unit.uid, meta, catalog, () => 0.99)).toBe(0);
    expect(buyShopOffer(run, run.shopOffers[0].offerId, meta, catalog).ok).toBe(false);
    expect(rerollShop(run, () => 0.5)).toBe(false);
    expect(upgradeSlotLuck(run).ok).toBe(false);
    expect(useInventoryItem(run, 0, meta, catalog, () => 0.5).ok).toBe(false);
  });

  it('provides complete Thai and English localization coverage without em-dashes', () => {
    for (const lang of ['th', 'en'] as const) {
      const ui = getUiStrings(lang);
      expect(ui.hubTitle.length).toBeGreaterThan(3);
      expect(ui.hubTitle).not.toContain('\u2014');
      expect(ui.unitPanelTitle.length).toBeGreaterThan(3);
      expect(ui.unitPanelTitle).not.toContain('\u2014');
      expect(ui.detailsBtn.length).toBeGreaterThan(1);
      expect(ui.skillsImprintsSection.length).toBeGreaterThan(3);
      expect(ui.awakeningSection.length).toBeGreaterThan(3);
      expect(ui.upgradeFeedSection.length).toBeGreaterThan(3);

      for (const cls of ['warrior', 'archer', 'spearman', 'mage', 'cavalry', 'duelist', 'jester'] as const) {
        expect(getClassName(cls, lang).length).toBeGreaterThan(0);
      }
      for (const rar of ['common', 'rare', 'epic'] as const) {
        expect(getImprintRarityLabel(rar, lang).length).toBeGreaterThan(0);
      }
      for (const tier of [1, 2, 3, 4, 5] as const) {
        expect(getGradeLabel(getGradeForTier(tier), tier, lang).length).toBeGreaterThan(0);
      }
      for (const st of STAGES) {
        const t = getStageText(st.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.subtitle.length).toBeGreaterThan(0);
      }
      for (const f of FACTION_LIST) {
        const t = getFactionText(f.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.summary.length).toBeGreaterThan(0);
      }
      for (const c of CORES) {
        const t = getCoreText(c.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.desc.length).toBeGreaterThan(0);
      }
      for (const item of SHOP_ITEMS) {
        const t = getItemText(item.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.desc.length).toBeGreaterThan(0);
      }
      for (const imp of IMPRINTS) {
        const t = getImprintText(imp.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.desc.length).toBeGreaterThan(0);
      }
      for (const card of AWAKENING_CARDS) {
        const t = getAwakeningText(card.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.desc.length).toBeGreaterThan(0);
      }
      for (const node of META_TREE) {
        const t = getMetaNodeText(node.id, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.desc.length).toBeGreaterThan(0);
      }
    }
  });
});
