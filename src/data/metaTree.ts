import { MetaNodeDef } from '../types/game';

export const META_TREE: MetaNodeDef[] = [
  {
    id: 'starting_gold',
    name: 'Merchant Stash',
    description: '+60 Starting Gold per rank at run start.',
    cost: 4,
    maxRank: 5
  },
  {
    id: 'starting_lives',
    name: 'Bastion Gate',
    description: '+1 Max & Starting Life per rank.',
    cost: 6,
    maxRank: 3
  },
  {
    id: 'command_limit',
    name: 'Warlord Command',
    description: '+1 Command Limit (max units deployed) per rank.',
    cost: 8,
    maxRank: 4
  },
  {
    id: 'starting_nudges',
    name: 'Rigged Gears',
    description: '+1 Starting Nudge charge per rank.',
    cost: 5,
    maxRank: 4
  },
  {
    id: 'dormant_power',
    name: 'Dormant Power',
    description: 'Unlocks Awakening skill cards for Tier 3+ (Rare+) units at Absorb Lv.30, 60, and 100.',
    cost: 12,
    maxRank: 1,
    requires: 'command_limit'
  },
  {
    id: 'essence_gain',
    name: 'Crystal Extractor',
    description: '+2 Essence earned after every cleared wave per rank.',
    cost: 6,
    maxRank: 3
  },
  {
    id: 'interest_cap',
    name: 'Treasury Interest',
    description: 'Earn 10% interest on unspent Gold after each wave (cap +50g per rank).',
    cost: 7,
    maxRank: 3,
    requires: 'starting_gold'
  },
  {
    id: 'squad_atk',
    name: 'Forged Steel',
    description: '+8% Base Attack Damage for all allied units per rank.',
    cost: 5,
    maxRank: 5
  },
  {
    id: 'squad_hp',
    name: 'Iron Resolve',
    description: '+10% Base Max HP for all allied units per rank.',
    cost: 5,
    maxRank: 5
  },
  {
    id: 'starting_essence',
    name: 'Arcane Reserve',
    description: '+3 Starting Essence per rank for early Shop purchases.',
    cost: 5,
    maxRank: 3
  },
  {
    id: 'core_fast_charge',
    name: 'Core Resonance',
    description: 'Reduces spins required per Core Draft from 4 down to 3.',
    cost: 14,
    maxRank: 1,
    requires: 'starting_nudges'
  },
  {
    id: 'prism_blessing',
    name: 'Prism Blessing',
    description: '+2% Joker wild symbol weight and higher Rare/Legendary/Prism summon odds per rank.',
    cost: 9,
    maxRank: 3,
    requires: 'dormant_power'
  }
];
