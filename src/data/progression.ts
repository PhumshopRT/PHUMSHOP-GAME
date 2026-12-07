import { GradeId } from '../types/game';

export type UnitTier = 1 | 2 | 3 | 4 | 5;

export const TIER_GRADE_MAP: Record<UnitTier, Exclude<GradeId, 'special'>> = {
  1: 'normal',
  2: 'advanced',
  3: 'rare',
  4: 'legendary',
  5: 'prism'
};

export const IMPRINT_SLOTS_BY_TIER: Record<UnitTier, number> = {
  1: 1,
  2: 1,
  3: 2,
  4: 2,
  5: 3
};

export const PROMO_GOAL_BY_TIER: Record<UnitTier, number> = {
  1: 3,
  2: 5,
  3: 8,
  4: 12,
  5: 0
};

export const DONOR_ABSORB_BONUS_BY_TIER: Record<UnitTier, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 7,
  5: 12
};

export const AWAKENING_THRESHOLDS: ReadonlyArray<30 | 60 | 100> = [30, 60, 100];

export function clampTier(tier: number): UnitTier {
  const rounded = Math.round(tier);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as UnitTier;
}

export function getGradeForTier(tier: number): Exclude<GradeId, 'special'> {
  return TIER_GRADE_MAP[clampTier(tier)];
}

export function getImprintSlotsForTier(tier: number): number {
  return IMPRINT_SLOTS_BY_TIER[clampTier(tier)];
}

export function getPromoGoalForTier(tier: number): number {
  return PROMO_GOAL_BY_TIER[clampTier(tier)];
}

export function computeAbsorbGain(
  donorAbsorbLv: number,
  donorTier: number,
  sameClass: boolean
): number {
  const tierBonus = DONOR_ABSORB_BONUS_BY_TIER[clampTier(donorTier)];
  const sameClassBonus = sameClass ? 1 : 0;
  return Math.max(1, donorAbsorbLv + tierBonus - 1 + sameClassBonus);
}

export function computePromoXpGain(gainedLv: number): number {
  return Math.max(1, Math.ceil(gainedLv * 0.8));
}

export function hasPendingChoice(run: {
  pendingCoreDraft: unknown;
  pendingImprint: unknown;
  pendingPromotion: unknown;
  pendingAwakening: unknown;
}): boolean {
  return Boolean(
    run.pendingCoreDraft ||
      run.pendingImprint ||
      run.pendingPromotion ||
      run.pendingAwakening
  );
}
