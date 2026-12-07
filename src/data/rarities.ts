import { GradeId } from '../types/game';

export interface RarityDisplayInfo {
  id: GradeId;
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  shortLabel: string;
  hex: number;
  cssColor: string;
  bgCss: string;
  borderCss: string;
}

export const RARITY_BY_GRADE: Record<GradeId, RarityDisplayInfo> = {
  normal: {
    id: 'normal',
    tier: 1,
    label: 'Common',
    shortLabel: 'C',
    hex: 0xe2e8f0,
    cssColor: '#e2e8f0',
    bgCss: 'rgba(148, 163, 184, 0.16)',
    borderCss: '#94a3b8'
  },
  advanced: {
    id: 'advanced',
    tier: 2,
    label: 'Uncommon',
    shortLabel: 'U',
    hex: 0x4ade80,
    cssColor: '#4ade80',
    bgCss: 'rgba(74, 222, 128, 0.18)',
    borderCss: '#4ade80'
  },
  rare: {
    id: 'rare',
    tier: 3,
    label: 'Rare',
    shortLabel: 'R',
    hex: 0xa855f7,
    cssColor: '#c084fc',
    bgCss: 'rgba(168, 85, 247, 0.22)',
    borderCss: '#c084fc'
  },
  legendary: {
    id: 'legendary',
    tier: 4,
    label: 'Legendary',
    shortLabel: 'L',
    hex: 0xfbbf24,
    cssColor: '#fbbf24',
    bgCss: 'rgba(251, 191, 36, 0.24)',
    borderCss: '#fbbf24'
  },
  prism: {
    id: 'prism',
    tier: 5,
    label: 'Prism',
    shortLabel: 'P',
    hex: 0x22d3ee,
    cssColor: '#67e8f9',
    bgCss: 'rgba(34, 211, 238, 0.24)',
    borderCss: '#67e8f9'
  },
  special: {
    id: 'special',
    tier: 2,
    label: 'Special',
    shortLabel: 'S',
    hex: 0xec4899,
    cssColor: '#f472b6',
    bgCss: 'rgba(236, 72, 153, 0.22)',
    borderCss: '#f472b6'
  }
};

export const RARITY_BY_TIER: Record<1 | 2 | 3 | 4 | 5, RarityDisplayInfo> = {
  1: RARITY_BY_GRADE.normal,
  2: RARITY_BY_GRADE.advanced,
  3: RARITY_BY_GRADE.rare,
  4: RARITY_BY_GRADE.legendary,
  5: RARITY_BY_GRADE.prism
};

export const RARITY_TIER_ORDER: ReadonlyArray<1 | 2 | 3 | 4 | 5> = [1, 2, 3, 4, 5];

export function getRarityDisplay(grade: GradeId, tier?: number): RarityDisplayInfo {
  if (grade && RARITY_BY_GRADE[grade]) {
    return RARITY_BY_GRADE[grade];
  }
  const safeTier = Math.max(1, Math.min(5, Math.round(tier ?? 1))) as 1 | 2 | 3 | 4 | 5;
  return RARITY_BY_TIER[safeTier];
}
