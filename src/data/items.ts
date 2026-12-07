import { ItemDef } from '../types/game';

export const SHOP_ITEMS: ItemDef[] = [
  {
    id: 'free_spin_token',
    name: 'Golden Token',
    costEssence: 4,
    description: 'Grants +120 Gold immediately for extra slot spins.',
    kind: 'consumable'
  },
  {
    id: 'nudge_kit',
    name: 'Nudge Wrench',
    costEssence: 4,
    description: 'Adds +2 Nudges to adjust slot columns.',
    kind: 'consumable'
  },
  {
    id: 'golden_lever',
    name: 'Golden Lever',
    costEssence: 6,
    description: 'Boosts Rare, Legendary & Prism summon odds by 2.5x on your next spin.',
    kind: 'consumable'
  },
  {
    id: 'fate_stone_basic',
    name: 'Fate Stone',
    costEssence: 5,
    description: 'Summons a random Tier 2 Uncommon unit directly onto the field.',
    kind: 'consumable'
  },
  {
    id: 'fate_stone_rare',
    name: 'Breeze Fate Stone',
    costEssence: 9,
    description: 'Summons a random Tier 3 Rare unit with a bonus Imprint.',
    kind: 'consumable'
  },
  {
    id: 'fate_stone_legendary',
    name: 'Legendary Fate Stone',
    costEssence: 13,
    description: 'Summons a random Tier 4 Legendary champion directly onto the field!',
    kind: 'consumable'
  },
  {
    id: 'fate_stone_prism',
    name: 'Prism Fate Stone',
    costEssence: 18,
    description: 'Summons an apex Tier 5 Prism unit immediately!',
    kind: 'consumable'
  },
  {
    id: 'command_banner',
    name: 'Command Banner',
    costEssence: 8,
    description: 'Permanently increases Command Limit by +1 for this run.',
    kind: 'instant'
  },
  {
    id: 'absorb_elixir',
    name: 'Absorb Elixir',
    costEssence: 6,
    description: 'Grants +3 Absorb Levels to your currently selected unit.',
    kind: 'consumable'
  },
  {
    id: 'heart_tonic',
    name: 'Heart Tonic',
    costEssence: 7,
    description: 'Restores +1 Life (up to Max Lives, or +1 Max Life if full).',
    kind: 'instant'
  },
  {
    id: 'battle_whetstone',
    name: 'Battle Whetstone',
    costEssence: 5,
    description: 'All allies deal +30% Damage during the next wave.',
    kind: 'consumable'
  }
];

export const ITEMS_BY_ID: Record<string, ItemDef> = Object.fromEntries(
  SHOP_ITEMS.map((i) => [i.id, i])
);
