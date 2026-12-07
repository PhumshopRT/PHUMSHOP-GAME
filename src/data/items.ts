import { ItemDef } from '../types/game';

export const SHOP_ITEMS: ItemDef[] = [
  {
    id: 'free_spin_token',
    name: 'Golden Token',
    costEssence: 4,
    description: 'Grants +120 Gold immediately for extra slot spins.',
    kind: 'consumable',
    icon: 'assets/ui/items/free_spin_token.png'
  },
  {
    id: 'nudge_kit',
    name: 'Nudge Wrench',
    costEssence: 4,
    description: 'Adds +2 Nudges to adjust slot columns.',
    kind: 'consumable',
    icon: 'assets/ui/items/nudge_kit.png'
  },
  {
    id: 'golden_lever',
    name: 'Golden Lever',
    costEssence: 6,
    description: 'Boosts Rare, Legendary & Prism summon odds by 2.5x on your next spin.',
    kind: 'consumable',
    icon: 'assets/ui/items/golden_lever.png'
  },
  {
    id: 'fate_stone_basic',
    name: 'Fate Stone',
    costEssence: 5,
    description: 'Summons a random Tier 2 Uncommon unit directly onto the field.',
    kind: 'consumable',
    icon: 'assets/ui/items/fate_stone_basic.png'
  },
  {
    id: 'fate_stone_rare',
    name: 'Breeze Fate Stone',
    costEssence: 9,
    description: 'Summons a random Tier 3 Rare unit with a bonus Imprint.',
    kind: 'consumable',
    icon: 'assets/ui/items/fate_stone_rare.png'
  },
  {
    id: 'fate_stone_legendary',
    name: 'Legendary Fate Stone',
    costEssence: 13,
    description: 'Summons a random Tier 4 Legendary champion directly onto the field!',
    kind: 'consumable',
    icon: 'assets/ui/items/fate_stone_legendary.png'
  },
  {
    id: 'fate_stone_prism',
    name: 'Prism Fate Stone',
    costEssence: 18,
    description: 'Summons an apex Tier 5 Prism unit immediately!',
    kind: 'consumable',
    icon: 'assets/ui/items/fate_stone_prism.png'
  },
  {
    id: 'command_banner',
    name: 'Command Banner',
    costEssence: 8,
    description: 'Permanently increases Command Limit by +1 for this run.',
    kind: 'instant',
    icon: 'assets/ui/items/command_banner.png'
  },
  {
    id: 'absorb_elixir',
    name: 'Absorb Elixir',
    costEssence: 6,
    description: 'Grants +3 Absorb Levels to your currently selected unit.',
    kind: 'consumable',
    icon: 'assets/ui/items/absorb_elixir.png'
  },
  {
    id: 'heart_tonic',
    name: 'Heart Tonic',
    costEssence: 7,
    description: 'Restores +1 Life (up to Max Lives, or +1 Max Life if full).',
    kind: 'instant',
    icon: 'assets/ui/items/heart_tonic.png'
  },
  {
    id: 'battle_whetstone',
    name: 'Battle Whetstone',
    costEssence: 5,
    description: 'All allies deal +30% Damage during the next wave.',
    kind: 'consumable',
    icon: 'assets/ui/items/battle_whetstone.png'
  },
  {
    id: 'iron_gauntlet',
    name: 'Power Tonic',
    costEssence: 2,
    description: 'Allies permanently gain +8% ATK for this run.',
    kind: 'instant',
    icon: 'assets/ui/items/iron_gauntlet.png'
  },
  {
    id: 'steel_cuirass',
    name: 'Plate Armor',
    costEssence: 2,
    description: 'Allies permanently gain +10% Max HP for this run.',
    kind: 'instant',
    icon: 'assets/ui/items/steel_cuirass.png'
  },
  {
    id: 'manual_warrior',
    name: 'Warrior Manual',
    costEssence: 4,
    description: 'Warriors ATK +10% and SPD +8% per level.',
    kind: 'manual',
    manualClass: 'warrior',
    icon: 'assets/ui/items/manual_warrior.png'
  },
  {
    id: 'manual_archer',
    name: 'Archer Manual',
    costEssence: 4,
    description: 'Archers ATK +10% and SPD +8% per level.',
    kind: 'manual',
    manualClass: 'archer',
    icon: 'assets/ui/items/manual_archer.png'
  },
  {
    id: 'manual_spearman',
    name: 'Spearman Manual',
    costEssence: 4,
    description: 'Spearmen ATK +10% and SPD +8% per level.',
    kind: 'manual',
    manualClass: 'spearman',
    icon: 'assets/ui/items/manual_spearman.png'
  },
  {
    id: 'manual_mage',
    name: 'Mage Manual',
    costEssence: 4,
    description: 'Mages ATK +10% and SPD +8% per level.',
    kind: 'manual',
    manualClass: 'mage',
    icon: 'assets/ui/items/manual_mage.png'
  },
  {
    id: 'manual_cavalry',
    name: 'Cavalry Manual',
    costEssence: 4,
    description: 'Cavalry ATK +10% and SPD +8% per level.',
    kind: 'manual',
    manualClass: 'cavalry',
    icon: 'assets/ui/items/manual_cavalry.png'
  },
  {
    id: 'manual_duelist',
    name: 'Duelist Manual',
    costEssence: 4,
    description: 'Duelists ATK +10% and SPD +8% per level.',
    kind: 'manual',
    manualClass: 'duelist',
    icon: 'assets/ui/items/manual_duelist.png'
  }
];

export const ITEMS_BY_ID: Record<string, ItemDef> = Object.fromEntries(
  SHOP_ITEMS.map((i) => [i.id, i])
);
