import { describe, expect, it } from 'vitest';
import { getRosterCatalog } from '../../data/fallbackRoster';
import { IMPRINTS } from '../../data/imprints';
import {
  absorbSingleUnit,
  computeFactionSynergies,
  holdToAbsorbUnlocked,
  resolveImprintDecision
} from '../ArmySystem';
import { createWaveRuntime, stepCombatSim } from '../CombatSim';
import { createNewRun } from '../RunManager';
import { createDefaultSave, loadMetaSave, writeMetaSave } from '../SaveSystem';
import {
  canSpin,
  checkFullJackpot,
  createUnitInstance,
  evaluatePaylines,
  executeSpin,
  getSpinCost,
  nudgeColumn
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
});
