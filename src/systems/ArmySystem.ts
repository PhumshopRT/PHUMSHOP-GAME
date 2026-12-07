import { AWAKENING_CARDS, IMPRINTS, IMPRINTS_BY_ID } from '../data/imprints';
import {
  AWAKENING_THRESHOLDS,
  computeAbsorbGain,
  computePromoXpGain,
  getImprintSlotsForTier,
  getPromoGoalForTier,
  hasPendingChoice
} from '../data/progression';
import {
  FactionId,
  MetaSaveV1,
  RosterCatalog,
  RunState,
  UnitInstance
} from '../types/game';

export interface ActiveSynergy {
  faction: FactionId;
  count: number;
  activeTier: 0 | 1 | 2 | 3;
}

export interface ComputedUnitStats {
  maxHp: number;
  atk: number;
  atkSpeed: number;
  range: number;
  moveSpeed: number;
  crit: number;
  critMult: number;
  lifesteal: number;
  damageReduction: number;
  waveStartShieldPct: number;
  hpRegenPerSec: number;
  thornsPct: number;
  chainTargets: number;
  extraProjectiles: number;
  chillSlowPct: number;
  executeBelowPct: number;
  splashRadius: number;
  goldOnKill: number;
}

export function computeFactionSynergies(
  units: UnitInstance[],
  catalog: RosterCatalog
): ActiveSynergy[] {
  const seenDefIds = new Map<FactionId, Set<string>>();
  for (const u of units) {
    const def = catalog.alliesById[u.defId];
    if (!def || !def.faction) continue;
    if (!seenDefIds.has(def.faction)) {
      seenDefIds.set(def.faction, new Set());
    }
    seenDefIds.get(def.faction)!.add(def.id);
  }

  const result: ActiveSynergy[] = [];
  for (const [faction, defs] of seenDefIds.entries()) {
    const count = defs.size;
    let activeTier: 0 | 1 | 2 | 3 = 0;
    if (count >= 6) activeTier = 3;
    else if (count >= 4) activeTier = 2;
    else if (count >= 2) activeTier = 1;
    result.push({ faction, count, activeTier });
  }
  return result.sort((a, b) => b.count - a.count);
}

export function computeUnitStats(
  unit: UnitInstance,
  run: RunState,
  meta: MetaSaveV1,
  catalog: RosterCatalog
): ComputedUnitStats {
  const def = catalog.alliesById[unit.defId] ?? catalog.allies[0];
  const base = def.base_stats;

  const lvMultAtk = 1 + (unit.absorbLv - 1) * 0.16;
  const lvMultHp = 1 + (unit.absorbLv - 1) * 0.14;

  let atkMult = lvMultAtk + (meta.upgrades['squad_atk'] ?? 0) * 0.08 + (run.globalAtkBonusPct ?? 0);
  let hpMult = lvMultHp + (meta.upgrades['squad_hp'] ?? 0) * 0.1 + (run.globalHpBonusPct ?? 0);
  let atkSpdMult = 1.0;

  const manualLv = run.manuals?.[def.class] ?? 0;
  if (manualLv > 0) {
    atkMult += manualLv * 0.1;
    atkSpdMult += manualLv * 0.08;
  }
  let rangeBonus = 0;
  let crit = base.crit;
  let critMult = 1.75;
  let lifesteal = 0;
  let damageReduction = 0;
  let waveStartShieldPct = 0;
  let hpRegenPerSec = 0;
  let thornsPct = 0;
  let chainTargets = 0;
  let extraProjectiles = 0;
  let chillSlowPct = 0;
  let executeBelowPct = 0;
  let splashRadius = def.attack_type === 'magic' ? 38 : 0;
  let goldOnKill = 0;

  if (run.whetstoneActive) atkMult += 0.3;
  if (run.cores.includes('war_drum')) atkMult += 0.22;
  if (run.cores.includes('aegis_anvil')) {
    hpMult += 0.25;
    waveStartShieldPct += 0.15;
  }
  if (run.cores.includes('overclock_gear')) atkSpdMult += 0.25;
  if (run.cores.includes('blood_pact')) {
    lifesteal += 0.12;
    crit += 0.1;
  }

  for (const impId of unit.imprints) {
    const imp = IMPRINTS_BY_ID[impId];
    if (!imp) continue;
    const e = imp.effect;
    if (e.atkPct) atkMult += e.atkPct;
    if (e.hpPct) hpMult += e.hpPct;
    if (e.atkSpeedPct) atkSpdMult += e.atkSpeedPct;
    if (e.critBonus) crit += e.critBonus;
    if (e.lifestealPct) lifesteal += e.lifestealPct;
    if (e.chainTargets) chainTargets += e.chainTargets;
    if (e.extraProjectiles) extraProjectiles += e.extraProjectiles;
    if (e.thornsPct) thornsPct += e.thornsPct;
    if (e.chillSlowPct) chillSlowPct = Math.max(chillSlowPct, e.chillSlowPct);
    if (e.executeBelowPct) executeBelowPct = Math.max(executeBelowPct, e.executeBelowPct);
    if (e.shieldOnWavePct) waveStartShieldPct += e.shieldOnWavePct;
    if (e.goldOnKill) goldOnKill += e.goldOnKill;
  }

  for (const awId of unit.awakenings) {
    const card = AWAKENING_CARDS.find((c) => c.id === awId);
    if (!card) continue;
    const e = card.effect;
    if (e.atkPct) atkMult += e.atkPct;
    if (e.hpPct) hpMult += e.hpPct;
    if (e.atkSpeedPct) atkSpdMult += e.atkSpeedPct;
    if (e.critBonus) crit += e.critBonus;
    if (e.critDmgBonus) critMult += e.critDmgBonus;
    if (e.splashRadius) splashRadius = Math.max(splashRadius, e.splashRadius);
    if (e.waveHealPct) hpRegenPerSec += e.waveHealPct;
  }

  const synergies = computeFactionSynergies(run.units, catalog);
  for (const syn of synergies) {
    if (syn.activeTier === 0) continue;
    const t = syn.activeTier;
    switch (syn.faction) {
      case 'empire':
        waveStartShieldPct += t === 1 ? 0.15 : t === 2 ? 0.35 : 0.65;
        break;
      case 'outlaw':
        atkMult += t === 1 ? 0.18 : t === 2 ? 0.4 : 0.75;
        break;
      case 'forest':
        hpRegenPerSec += t === 1 ? 0.02 : t === 2 ? 0.045 : 0.08;
        break;
      case 'tribe':
        atkSpdMult += t === 1 ? 0.15 : t === 2 ? 0.35 : 0.65;
        break;
      case 'abyss':
        crit += t === 1 ? 0.1 : t === 2 ? 0.22 : 0.38;
        critMult += t * 0.2;
        break;
      case 'celestial':
        rangeBonus += t === 1 ? 15 : t === 2 ? 35 : 60;
        waveStartShieldPct += t * 0.08;
        break;
      case 'arcane':
        if (def.attack_type === 'magic') {
          atkMult += t === 1 ? 0.22 : t === 2 ? 0.5 : 0.95;
        }
        break;
      case 'undead':
        lifesteal += t === 1 ? 0.08 : t === 2 ? 0.18 : 0.3;
        break;
      case 'holy':
        damageReduction += t === 1 ? 0.1 : t === 2 ? 0.2 : 0.35;
        break;
      case 'engineer':
        atkMult += t === 1 ? 0.1 : t === 2 ? 0.24 : 0.45;
        atkSpdMult += t === 1 ? 0.1 : t === 2 ? 0.24 : 0.45;
        break;
    }
  }

  return {
    maxHp: Math.round(base.hp * hpMult),
    atk: Math.round(base.atk * atkMult),
    atkSpeed: Number((base.atk_speed * atkSpdMult).toFixed(2)),
    range: base.range + rangeBonus,
    moveSpeed: base.move_speed,
    crit: Math.min(0.95, crit),
    critMult,
    lifesteal,
    damageReduction: Math.min(0.7, damageReduction),
    waveStartShieldPct,
    hpRegenPerSec,
    thornsPct,
    chainTargets,
    extraProjectiles,
    chillSlowPct,
    executeBelowPct,
    splashRadius,
    goldOnKill
  };
}

export function refreshArmyStats(
  run: RunState,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  restoreHp = true
): void {
  for (const unit of run.units) {
    const stats = computeUnitStats(unit, run, meta, catalog);
    unit.maxHp = stats.maxHp;
    if (restoreHp) {
      unit.hp = stats.maxHp;
      unit.shield = Math.round(stats.maxHp * stats.waveStartShieldPct);
    } else {
      unit.hp = Math.min(unit.hp, unit.maxHp);
    }
  }
}

export function absorbSingleUnit(
  run: RunState,
  recipientUid: string,
  donorUid: string,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): { ok: boolean; reason?: string; gainedLv: number; promoted: boolean } {
  if (hasPendingChoice(run)) return { ok: false, reason: 'RESOLVE PENDING CHOICE', gainedLv: 0, promoted: false };
  if (recipientUid === donorUid) return { ok: false, reason: 'SAME UNIT', gainedLv: 0, promoted: false };
  const recipient = run.units.find((u) => u.uid === recipientUid);
  const donorIdx = run.units.findIndex((u) => u.uid === donorUid);
  if (!recipient || donorIdx === -1) return { ok: false, reason: 'MISSING UNIT', gainedLv: 0, promoted: false };

  const donor = run.units[donorIdx];
  if (donor.locked) return { ok: false, reason: 'DONOR IS LOCKED', gainedLv: 0, promoted: false };

  const donorDef = catalog.alliesById[donor.defId] ?? catalog.allies[0];
  const recipDef = catalog.alliesById[recipient.defId] ?? catalog.allies[0];

  const sameClass = donorDef.class === recipDef.class;
  const gainedLv = computeAbsorbGain(donor.absorbLv, donorDef.tier, sameClass);
  const donorSnapshot = {
    donor: {
      ...donor,
      imprints: [...donor.imprints],
      awakenings: [...donor.awakenings],
      awakenedThresholds: [...donor.awakenedThresholds]
    },
    prevRecipient: {
      defId: recipient.defId,
      absorbLv: recipient.absorbLv,
      promoXp: recipient.promoXp,
      promoGoal: recipient.promoGoal,
      imprints: [...recipient.imprints],
      awakenings: [...recipient.awakenings],
      awakenedThresholds: [...recipient.awakenedThresholds]
    }
  };

  recipient.absorbLv += gainedLv;
  if (recipDef.tier < 5) {
    recipient.promoXp += computePromoXpGain(gainedLv);
  } else {
    recipient.promoXp = 0;
  }
  recipient.animState = 'absorb';
  recipient.animTimer = 0.45;

  run.units.splice(donorIdx, 1);
  if (run.selectedUnitUid === donorUid) {
    run.selectedUnitUid = recipient.uid;
  }

  if (run.cores.includes('nutrient_leaf') && run.spinsThisWave > 0) {
    run.spinsThisWave = Math.max(0, run.spinsThisWave - 1);
  }

  // Imprint inheritance or fallback random imprint chance
  const maxImprintSlots = Math.min(recipDef.imprint_slots, getImprintSlotsForTier(recipDef.tier));
  const donorImprint = donor.imprints[0];
  if (donorImprint) {
    const canGraft =
      recipient.imprints.length < maxImprintSlots &&
      !recipient.imprints.includes(donorImprint);
    run.pendingImprint = {
      recipientUid: recipient.uid,
      donorName: donorDef.name,
      imprintId: donorImprint,
      canGraft,
      convertBonusLv: 2,
      donorSnapshot
    };
  } else if (
    recipient.imprints.length < maxImprintSlots &&
    donorDef.tier >= 2 &&
    rng() < 0.35
  ) {
    const avail = IMPRINTS.filter((i) => !recipient.imprints.includes(i.id));
    if (avail.length > 0) {
      const picked = avail[Math.floor(rng() * avail.length)];
      run.pendingImprint = {
        recipientUid: recipient.uid,
        donorName: donorDef.name,
        imprintId: picked.id,
        canGraft: true,
        convertBonusLv: 2,
        donorSnapshot
      };
    }
  }

  // Promotion check
  let promoted = false;
  if (recipDef.tier < 5 && recipient.promoXp >= recipient.promoGoal && recipDef.promotes_to.length > 0) {
    if (recipDef.promotes_to.length === 1) {
      applyPromotion(recipient, recipDef.promotes_to[0], catalog);
      promoted = true;
    } else {
      run.pendingPromotion = {
        unitUid: recipient.uid,
        options: [...recipDef.promotes_to]
      };
    }
  }

  // Awakening check (Dormant Power)
  checkAwakeningTrigger(run, recipient, meta, catalog);

  refreshArmyStats(run, meta, catalog, true);
  return { ok: true, gainedLv, promoted };
}

export function applyPromotion(
  unit: UnitInstance,
  targetDefId: string,
  catalog: RosterCatalog
): void {
  const nextDef = catalog.alliesById[targetDefId];
  if (!nextDef) return;
  unit.defId = nextDef.id;
  unit.promoXp = 0;
  unit.promoGoal = getPromoGoalForTier(nextDef.tier);
  unit.animState = 'skill';
  unit.animTimer = 0.6;
}

export function resolvePromotionDecision(
  run: RunState,
  targetDefId: string,
  meta: MetaSaveV1,
  catalog: RosterCatalog
): boolean {
  const pending = run.pendingPromotion;
  if (!pending) return false;
  if (!pending.options.includes(targetDefId)) return false;

  const unit = run.units.find((u) => u.uid === pending.unitUid);
  if (!unit) {
    run.pendingPromotion = null;
    return false;
  }

  applyPromotion(unit, targetDefId, catalog);
  run.pendingPromotion = null;
  checkAwakeningTrigger(run, unit, meta, catalog);
  refreshArmyStats(run, meta, catalog, true);
  return true;
}

export function resolveImprintDecision(
  run: RunState,
  action: 'graft' | 'replace' | 'convert' | 'cancel',
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  replaceSlotIndex = 0
): void {
  const pending = run.pendingImprint;
  if (!pending) return;
  const recipient = run.units.find((u) => u.uid === pending.recipientUid);

  if (action === 'cancel') {
    if (recipient && pending.donorSnapshot) {
      const snap = pending.donorSnapshot.prevRecipient;
      recipient.defId = snap.defId;
      recipient.absorbLv = snap.absorbLv;
      recipient.promoXp = snap.promoXp;
      recipient.promoGoal = snap.promoGoal;
      recipient.imprints = [...snap.imprints];
      recipient.awakenings = [...snap.awakenings];
      recipient.awakenedThresholds = [...snap.awakenedThresholds];
      recipient.animState = 'idle';
      recipient.animTimer = 0;

      const restoredDonor: UnitInstance = {
        ...pending.donorSnapshot.donor,
        imprints: [...pending.donorSnapshot.donor.imprints],
        awakenings: [...pending.donorSnapshot.donor.awakenings],
        awakenedThresholds: [...pending.donorSnapshot.donor.awakenedThresholds],
        animState: 'idle',
        animTimer: 0
      };
      if (!run.units.some((u) => u.uid === restoredDonor.uid)) {
        run.units.push(restoredDonor);
      }
      if (run.pendingPromotion?.unitUid === recipient.uid) {
        run.pendingPromotion = null;
      }
      if (run.pendingAwakening?.unitUid === recipient.uid) {
        run.pendingAwakening = null;
      }
      if (run.cores.includes('nutrient_leaf')) {
        run.spinsThisWave += 1;
      }
    }
    run.pendingImprint = null;
    refreshArmyStats(run, meta, catalog, true);
    return;
  }

  if (recipient) {
    const def = catalog.alliesById[recipient.defId];
    const maxSlots = def
      ? Math.min(def.imprint_slots, getImprintSlotsForTier(def.tier))
      : getImprintSlotsForTier(1);
    const canActuallyGraft =
      action === 'graft' &&
      pending.canGraft &&
      recipient.imprints.length < maxSlots &&
      !recipient.imprints.includes(pending.imprintId);
    const canActuallyReplace =
      action === 'replace' &&
      replaceSlotIndex >= 0 &&
      replaceSlotIndex < recipient.imprints.length &&
      !recipient.imprints.includes(pending.imprintId);

    if (canActuallyGraft) {
      recipient.imprints.push(pending.imprintId);
    } else if (canActuallyReplace) {
      recipient.imprints[replaceSlotIndex] = pending.imprintId;
    } else {
      recipient.absorbLv += pending.convertBonusLv;
      if (def && def.tier < 5) {
        recipient.promoXp += pending.convertBonusLv;
      } else {
        recipient.promoXp = 0;
      }
      if (
        def &&
        def.tier < 5 &&
        !run.pendingPromotion &&
        recipient.promoXp >= recipient.promoGoal &&
        def.promotes_to.length > 0
      ) {
        if (def.promotes_to.length === 1) {
          applyPromotion(recipient, def.promotes_to[0], catalog);
        } else {
          run.pendingPromotion = {
            unitUid: recipient.uid,
            options: [...def.promotes_to]
          };
        }
      }
      checkAwakeningTrigger(run, recipient, meta, catalog);
    }
  }
  run.pendingImprint = null;
  refreshArmyStats(run, meta, catalog, true);
}

export function checkAwakeningTrigger(
  run: RunState,
  unit: UnitInstance,
  meta: MetaSaveV1,
  catalog: RosterCatalog
): void {
  if ((meta.upgrades['dormant_power'] ?? 0) <= 0) return;
  const def = catalog.alliesById[unit.defId];
  if (!def || def.tier < 3) return;
  if (run.pendingAwakening) return;

  for (const th of AWAKENING_THRESHOLDS) {
    if (unit.absorbLv >= th && !unit.awakenedThresholds.includes(th)) {
      const matching = AWAKENING_CARDS.filter(
        (c) => c.threshold === th && !unit.awakenings.includes(c.id)
      );
      if (matching.length === 0) continue;
      run.pendingAwakening = {
        unitUid: unit.uid,
        threshold: th,
        options: [...matching]
      };
      return;
    }
  }
}

export function resolveAwakeningDecision(
  run: RunState,
  cardId: string,
  meta: MetaSaveV1,
  catalog: RosterCatalog
): boolean {
  const pending = run.pendingAwakening;
  if (!pending) return false;
  const chosen = pending.options.find(
    (c) => c.id === cardId && c.threshold === pending.threshold
  );
  if (!chosen) return false;

  const unit = run.units.find((u) => u.uid === pending.unitUid);
  if (unit) {
    if (!unit.awakenedThresholds.includes(pending.threshold)) {
      unit.awakenedThresholds.push(pending.threshold);
    }
    if (!unit.awakenings.includes(chosen.id)) {
      unit.awakenings.push(chosen.id);
    }
  }
  run.pendingAwakening = null;
  refreshArmyStats(run, meta, catalog, true);
  if (unit) {
    checkAwakeningTrigger(run, unit, meta, catalog);
  }
  return true;
}

export function holdToAbsorbUnlocked(
  run: RunState,
  recipientUid: string,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): number {
  if (run.pendingCoreDraft || run.pendingAwakening) return 0;
  const donors = run.units
    .filter((u) => u.uid !== recipientUid && !u.locked)
    .sort((a, b) => {
      const ta = catalog.alliesById[a.defId]?.tier ?? 1;
      const tb = catalog.alliesById[b.defId]?.tier ?? 1;
      if (ta !== tb) return ta - tb;
      return a.absorbLv - b.absorbLv;
    });

  let absorbed = 0;
  for (const donor of donors) {
    if (run.pendingAwakening) break;
    if (run.pendingImprint) {
      resolveImprintDecision(
        run,
        run.pendingImprint.canGraft ? 'graft' : 'convert',
        meta,
        catalog
      );
    }
    if (run.pendingPromotion && run.pendingPromotion.options[0]) {
      resolvePromotionDecision(run, run.pendingPromotion.options[0], meta, catalog);
    }
    if (run.pendingAwakening) break;
    const res = absorbSingleUnit(run, recipientUid, donor.uid, meta, catalog, rng);
    if (res.ok) absorbed += 1;
    if (run.pendingAwakening) break;
  }
  if (run.pendingImprint) {
    resolveImprintDecision(
      run,
      run.pendingImprint.canGraft ? 'graft' : 'convert',
      meta,
      catalog
    );
  }
  refreshArmyStats(run, meta, catalog, true);
  return absorbed;
}
