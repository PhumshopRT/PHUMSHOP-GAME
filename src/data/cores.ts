import { CoreDef } from '../types/game';

export const CORES: CoreDef[] = [
  {
    id: 'twisted_bell',
    name: 'Twisted Bell',
    category: 'slot',
    slotColor: 'purple',
    icon: 'assets/ui/cores/twisted_bell.png',
    description: 'First losing spin each wave automatically rerolls once for free.'
  },
  {
    id: 'ban_stamp',
    name: 'Ban Stamp',
    category: 'slot',
    slotColor: 'purple',
    icon: 'assets/ui/cores/ban_stamp.png',
    description: 'Allows banning 1 basic class symbol from appearing on the reels.'
  },
  {
    id: 'nutrient_leaf',
    name: 'Nutrient Leaf',
    category: 'economy',
    slotColor: 'green',
    icon: 'assets/ui/cores/nutrient_leaf.png',
    description: 'Every Absorb reduces your next spin cost this wave by 25 Gold (min 25g).'
  },
  {
    id: 'coin_sack',
    name: 'Coin Sack',
    category: 'economy',
    slotColor: 'gold',
    icon: 'assets/ui/cores/coin_sack.png',
    description: 'Gain +45 Gold immediately and +35 Gold at the end of every wave.'
  },
  {
    id: 'double_ledger',
    name: 'Double Ledger',
    category: 'economy',
    slotColor: 'gold',
    icon: 'assets/ui/cores/double_ledger.png',
    description: 'Winning 2+ paylines on one spin grants +40 bonus Gold.'
  },
  {
    id: 'golden_crest',
    name: 'Golden Crest',
    category: 'slot',
    slotColor: 'gold',
    icon: 'assets/ui/cores/golden_crest.png',
    description: 'Gain +2 Nudges now and +1 bonus Nudge at the start of every wave.'
  },
  {
    id: 'prism_magnet',
    name: 'Prism Magnet',
    category: 'slot',
    slotColor: 'blue',
    icon: 'assets/ui/cores/prism_magnet.png',
    description: 'Increases Joker wild frequency and boosts Rare, Legendary & Prism summon odds by 1.6x.'
  },
  {
    id: 'war_drum',
    name: 'War Drum',
    category: 'combat',
    slotColor: 'crimson',
    icon: 'assets/ui/cores/war_drum.png',
    description: 'All allied units gain +22% Attack Damage.'
  },
  {
    id: 'aegis_anvil',
    name: 'Aegis Anvil',
    category: 'combat',
    slotColor: 'blue',
    icon: 'assets/ui/cores/aegis_anvil.png',
    description: 'All allied units gain +25% Max HP and start each wave with a 15% Shield.'
  },
  {
    id: 'essence_vein',
    name: 'Essence Vein',
    category: 'economy',
    slotColor: 'blue',
    icon: 'assets/ui/cores/essence_vein.png',
    description: 'Gain +6 Essence immediately and +3 extra Essence after every wave.'
  },
  {
    id: 'blood_pact',
    name: 'Blood Pact',
    category: 'combat',
    slotColor: 'crimson',
    icon: 'assets/ui/cores/blood_pact.png',
    description: 'All allied units gain +12% Lifesteal and +10% Crit Chance.'
  },
  {
    id: 'overclock_gear',
    name: 'Overclock Gear',
    category: 'combat',
    slotColor: 'gold',
    icon: 'assets/ui/cores/overclock_gear.png',
    description: 'All allied units gain +25% Attack Speed.'
  },
  {
    id: 'echo_reel',
    name: 'Echo Reel',
    category: 'slot',
    slotColor: 'purple',
    icon: 'assets/ui/cores/echo_reel.png',
    description: 'Grants +1 Command Limit immediately and +1 Nudge every 2 spins.'
  },
  {
    id: 'lucky_horseshoe',
    name: 'Lucky Horseshoe',
    category: 'slot',
    slotColor: 'gold',
    icon: 'assets/ui/cores/lucky_horseshoe.png',
    description: 'Boosts Uncommon+ summon odds by 1.35x and spawns an extra reinforcement every 3rd winning spin.'
  }
];

export const CORES_BY_ID: Record<string, CoreDef> = Object.fromEntries(
  CORES.map((c) => [c.id, c])
);
