import { describe, expect, it } from 'vitest';
import { CORES } from '../../data/cores';
import { getRosterCatalog } from '../../data/fallbackRoster';
import { getUiStrings } from '../../data/i18n';
import { META_TREE, META_TREE_LAYOUT } from '../../data/metaTree';
import { getUnitActiveSkill } from '../../data/skills';
import { UnitInstance } from '../../types/game';
import { absorbSingleUnit, resolveImprintDecision } from '../ArmySystem';
import { createWaveRuntime, snapshotArmyCombatStats, stepCombatSim } from '../CombatSim';
import { createNewRun } from '../RunManager';
import { loadMetaSave } from '../SaveSystem';
import { rerollCoreDraft } from '../SlotEngine';

function makeTestUnit(uid: string, defId: string, x = 140, y = 180, imprints: string[] = []): UnitInstance {
  return {
    uid,
    defId,
    x,
    y,
    homeX: x,
    homeY: y,
    absorbLv: 1,
    promoXp: 0,
    promoGoal: 3,
    locked: false,
    imprints,
    awakenings: [],
    awakenedThresholds: [],
    hp: 150,
    maxHp: 150,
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

describe('Slotbound v1.0.4 UI & Progression Systems', () => {
  it('supports Imprint replace onto an occupied slot and cancel rollback', () => {
    const catalog = getRosterCatalog();
    const meta = loadMetaSave().save;
    const baseDef = catalog.allies.find((u) => u.tier === 1 && u.class === 'warrior') ?? catalog.allies[0];

    // 1) Replace test
    const runReplace = createNewRun('open_forest', 'normal', meta, catalog);
    const rec1 = makeTestUnit('rec_1', baseDef.id, 140, 180, ['vampiric']);
    const don1 = makeTestUnit('don_1', baseDef.id, 180, 180, ['frenzy']);
    runReplace.units = [rec1, don1];

    const res1 = absorbSingleUnit(runReplace, rec1.uid, don1.uid, meta, catalog);
    expect(res1.ok).toBe(true);
    expect(runReplace.pendingImprint).not.toBeNull();
    expect(runReplace.pendingImprint?.imprintId).toBe('frenzy');
    expect(runReplace.pendingImprint?.donorSnapshot).toBeDefined();

    resolveImprintDecision(runReplace, 'replace', meta, catalog, 0);
    expect(runReplace.pendingImprint).toBeNull();
    expect(rec1.imprints).toEqual(['frenzy']);
    expect(runReplace.units).toHaveLength(1);

    // 2) Cancel rollback test
    const runCancel = createNewRun('open_forest', 'normal', meta, catalog);
    const rec2 = makeTestUnit('rec_2', baseDef.id, 140, 180, ['vampiric']);
    const don2 = makeTestUnit('don_2', baseDef.id, 180, 180, ['frenzy']);
    don2.absorbLv = 3;
    runCancel.units = [rec2, don2];

    const res2 = absorbSingleUnit(runCancel, rec2.uid, don2.uid, meta, catalog);
    expect(res2.ok).toBe(true);
    expect(runCancel.units).toHaveLength(1);
    expect(rec2.absorbLv).toBeGreaterThan(1);

    resolveImprintDecision(runCancel, 'cancel', meta, catalog);
    expect(runCancel.pendingImprint).toBeNull();
    expect(runCancel.units).toHaveLength(2);
    const restoredRec = runCancel.units.find((u) => u.uid === 'rec_2');
    const restoredDon = runCancel.units.find((u) => u.uid === 'don_2');
    expect(restoredRec?.absorbLv).toBe(1);
    expect(restoredRec?.imprints).toEqual(['vampiric']);
    expect(restoredDon?.absorbLv).toBe(3);
    expect(restoredDon?.imprints).toEqual(['frenzy']);
  });

  it('rerolls Core Draft when Essence >= 1 and rejects when Essence === 0', () => {
    const catalog = getRosterCatalog();
    const meta = loadMetaSave().save;
    const run = createNewRun('open_forest', 'normal', meta, catalog);
    run.pendingCoreDraft = CORES.slice(0, 3);
    run.essence = 1;

    const ok = rerollCoreDraft(run, () => 0.85);
    expect(ok).toBe(true);
    expect(run.essence).toBe(0);
    expect(run.pendingCoreDraft).toHaveLength(3);

    const denied = rerollCoreDraft(run, () => 0.5);
    expect(denied).toBe(false);
  });

  it('provides localized active skills for all 7 classes and healer role', () => {
    const catalog = getRosterCatalog();
    const classes = ['warrior', 'archer', 'spearman', 'mage', 'cavalry', 'duelist', 'jester'] as const;
    for (const cls of classes) {
      const unitDef = catalog.allies.find((u) => u.class === cls) ?? catalog.allies[0];
      const skill = getUnitActiveSkill(unitDef);
      expect(skill.nameEn.length).toBeGreaterThan(2);
      expect(skill.nameTh.length).toBeGreaterThan(2);
      expect(skill.cooldownSec).toBeGreaterThan(0);
      expect(skill.dmgMult).toBeGreaterThan(1);
      expect(skill.icon).toContain('assets/ui/');
    }

    const healerDef = catalog.allies.find((u) => u.role === 'healer' || u.attack_type === 'heal');
    if (healerDef) {
      const healSkill = getUnitActiveSkill(healerDef);
      expect(healSkill.kind).toBe('heal');
      expect(healSkill.nameTh.length).toBeGreaterThan(2);
    }
  });

  it('tracks CombatSim damageDealt and snapshots Last Damage stats', () => {
    const catalog = getRosterCatalog();
    const meta = loadMetaSave().save;
    const run = createNewRun('open_forest', 'normal', meta, catalog);
    const fighterDef = catalog.allies.find((u) => u.tier === 3) ?? catalog.allies[0];
    const fighter = makeTestUnit('f_1', fighterDef.id, 180, 180);
    fighter.hp = fighterDef.base_stats.hp;
    fighter.maxHp = fighterDef.base_stats.hp;
    run.units = [fighter];
    run.phase = 'combat';

    const runtime = createWaveRuntime(run, catalog);
    for (let i = 0; i < 40 && !runtime.finished; i++) {
      stepCombatSim(run, runtime, meta, catalog, 0.2);
    }
    const stats = snapshotArmyCombatStats(run, catalog);
    expect(stats.length).toBe(1);
    expect(stats[0].damageDealt).toBeGreaterThanOrEqual(fighter.damageDealt - 1);
    expect(run.runElapsedSec).toBeGreaterThan(0);
  });

  it('covers all 12 META_TREE nodes in META_TREE_LAYOUT with valid coordinates', () => {
    expect(META_TREE).toHaveLength(12);
    for (const node of META_TREE) {
      const layout = META_TREE_LAYOUT[node.id];
      expect(layout).toBeDefined();
      expect(layout.x).toBeGreaterThanOrEqual(0);
      expect(layout.x).toBeLessThanOrEqual(100);
      expect(layout.y).toBeGreaterThanOrEqual(0);
      expect(layout.y).toBeLessThanOrEqual(100);
      expect(layout.icon).toContain('assets/ui/');
    }
  });

  it('keeps zero em-dashes across TH and EN i18n strings', () => {
    for (const lang of ['th', 'en'] as const) {
      const ui = getUiStrings(lang);
      for (const [key, val] of Object.entries(ui)) {
        if (typeof val === 'string') {
          expect(val, `Found em-dash in ${lang}.${key}`).not.toContain('\u2014');
        }
      }
      expect(ui.tierRowLabel('normal', 1, 5)).not.toContain('\u2014');
      expect(ui.cooldownLabel(3.5)).not.toContain('\u2014');
      expect(ui.coreRerollBtn(1)).not.toContain('\u2014');
      expect(ui.imprintConvertLvBtn(2)).not.toContain('\u2014');
      expect(ui.upgradeBeforeAfter('Lv.0', 'Lv.1')).not.toContain('\u2014');
      expect(ui.achievementsProgress(3, 8)).not.toContain('\u2014');
      expect(ui.nextWaveTitle(5)).not.toContain('\u2014');
    }
  });
});
