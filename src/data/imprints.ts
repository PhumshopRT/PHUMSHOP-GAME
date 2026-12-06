import { AwakeningCard, ImprintDef } from '../types/game';

export const IMPRINTS: ImprintDef[] = [
  {
    id: 'chain',
    name: 'Chain',
    description: 'Attacks arc lightning to 1 extra nearby enemy.',
    tier: 'epic',
    color: '#38bdf8',
    effect: { chainTargets: 1 }
  },
  {
    id: 'overlord',
    name: 'Overlord',
    description: '+24% Attack Damage and +18% Max HP.',
    tier: 'epic',
    color: '#f59e0b',
    effect: { atkPct: 0.24, hpPct: 0.18 }
  },
  {
    id: 'shadow_clone',
    name: 'Shadow Clone',
    description: '+28% Attack Speed and +8% Crit Chance.',
    tier: 'epic',
    color: '#a855f7',
    effect: { atkSpeedPct: 0.28, critBonus: 0.08 }
  },
  {
    id: 'volley',
    name: 'Volley',
    description: 'Fires +1 extra projectile or cleave shockwave per attack.',
    tier: 'epic',
    color: '#22c55e',
    effect: { extraProjectiles: 1 }
  },
  {
    id: 'vampiric',
    name: 'Vampiric',
    description: 'Heals for 15% of damage dealt.',
    tier: 'rare',
    color: '#ef4444',
    effect: { lifestealPct: 0.15 }
  },
  {
    id: 'frostbite',
    name: 'Frostbite',
    description: 'Hits chill enemies, slowing movement by 30%.',
    tier: 'rare',
    color: '#67e8f9',
    effect: { chillSlowPct: 0.3 }
  },
  {
    id: 'thorns',
    name: 'Thorns',
    description: '+25% Max HP and reflects 25% of damage taken.',
    tier: 'common',
    color: '#84cc16',
    effect: { hpPct: 0.25, thornsPct: 0.25 }
  },
  {
    id: 'executioner',
    name: 'Executioner',
    description: '+15% Crit Chance and +30% damage to enemies below 35% HP.',
    tier: 'rare',
    color: '#fb7185',
    effect: { critBonus: 0.15, executeBelowPct: 0.35 }
  },
  {
    id: 'aegis',
    name: 'Aegis',
    description: 'Starts every wave with a Shield worth 30% Max HP.',
    tier: 'common',
    color: '#60a5fa',
    effect: { shieldOnWavePct: 0.3 }
  },
  {
    id: 'frenzy',
    name: 'Frenzy',
    description: '+22% Attack Speed.',
    tier: 'common',
    color: '#fb923c',
    effect: { atkSpeedPct: 0.22 }
  },
  {
    id: 'arcane_echo',
    name: 'Arcane Echo',
    description: '+22% Attack Power and +6% Crit Chance.',
    tier: 'common',
    color: '#e879f9',
    effect: { atkPct: 0.22, critBonus: 0.06 }
  },
  {
    id: 'midas_touch',
    name: 'Midas Touch',
    description: 'Gains +4 Gold on every enemy kill.',
    tier: 'rare',
    color: '#facc15',
    effect: { goldOnKill: 4 }
  }
];

export const IMPRINTS_BY_ID: Record<string, ImprintDef> = Object.fromEntries(
  IMPRINTS.map((imp) => [imp.id, imp])
);

export const AWAKENING_CARDS: AwakeningCard[] = [
  {
    id: 'awake_titan_might',
    name: 'Titan Might',
    threshold: 30,
    description: '+35% Attack Damage and +25% Max HP.',
    effect: { atkPct: 0.35, hpPct: 0.25 }
  },
  {
    id: 'awake_blade_tempest',
    name: 'Blade Tempest',
    threshold: 30,
    description: '+35% Attack Speed and +12% Crit Chance.',
    effect: { atkSpeedPct: 0.35, critBonus: 0.12 }
  },
  {
    id: 'awake_shock_impact',
    name: 'Shock Impact',
    threshold: 60,
    description: 'Attacks deal 40% splash damage in a 46px radius.',
    effect: { splashRadius: 46, atkPct: 0.2 }
  },
  {
    id: 'awake_radiant_vitality',
    name: 'Radiant Vitality',
    threshold: 60,
    description: '+45% Max HP and regenerates 3% HP/s in combat.',
    effect: { hpPct: 0.45, waveHealPct: 0.03 }
  },
  {
    id: 'awake_prism_ascension',
    name: 'Prism Ascension',
    threshold: 100,
    description: '+65% Attack Damage, +35% Attack Speed, +20% Crit.',
    effect: { atkPct: 0.65, atkSpeedPct: 0.35, critBonus: 0.2 }
  },
  {
    id: 'awake_execution_god',
    name: 'Sovereign Verdict',
    threshold: 100,
    description: '+100% Crit Damage and +40% Attack Damage.',
    effect: { critDmgBonus: 1.0, atkPct: 0.4 }
  }
];
