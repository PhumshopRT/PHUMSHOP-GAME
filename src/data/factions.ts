import { FactionDef, FactionId } from '../types/game';

export const FACTIONS: Record<FactionId, FactionDef> = {
  empire: {
    id: 'empire',
    name: 'Empire',
    color: '#3b82f6',
    accent: '#fbbf24',
    thresholds: [2, 4, 6],
    summary: 'Grants Max HP Shield at wave start (+15% / +35% / +65%).'
  },
  outlaw: {
    id: 'outlaw',
    name: 'Outlaw',
    color: '#dc2626',
    accent: '#fca5a5',
    thresholds: [2, 4, 6],
    summary: 'Boosts squad Attack Damage (+18% / +40% / +75%).'
  },
  forest: {
    id: 'forest',
    name: 'Forest',
    color: '#22c55e',
    accent: '#bef264',
    thresholds: [2, 4, 6],
    summary: 'Regenerates HP per second (+2% / +4.5% / +8% max HP/s).'
  },
  tribe: {
    id: 'tribe',
    name: 'Tribe',
    color: '#f59e0b',
    accent: '#fde68a',
    thresholds: [2, 4, 6],
    summary: 'Increases Attack Speed (+15% / +35% / +65%).'
  },
  abyss: {
    id: 'abyss',
    name: 'Abyss',
    color: '#7c3aed',
    accent: '#2dd4bf',
    thresholds: [2, 4, 6],
    summary: 'Grants Crit Chance (+10% / +22% / +38%) and bonus Crit Damage.'
  },
  celestial: {
    id: 'celestial',
    name: 'Celestial',
    color: '#38bdf8',
    accent: '#fef08a',
    thresholds: [2, 4, 6],
    summary: 'Extends Attack Range (+15 / +35 / +60) and grants Wave Shield.'
  },
  arcane: {
    id: 'arcane',
    name: 'Arcane',
    color: '#a855f7',
    accent: '#f472b6',
    thresholds: [2, 4, 6],
    summary: 'Amplifies Magic & Skill Damage (+22% / +50% / +95%).'
  },
  undead: {
    id: 'undead',
    name: 'Undead',
    color: '#84cc16',
    accent: '#e2e8f0',
    thresholds: [2, 4, 6],
    summary: 'Grants Life Steal on hit (+8% / +18% / +30%).'
  },
  holy: {
    id: 'holy',
    name: 'Holy',
    color: '#eab308',
    accent: '#ffffff',
    thresholds: [2, 4, 6],
    summary: 'Reduces incoming Damage (10% / 20% / 35%) and boosts Healing.'
  },
  engineer: {
    id: 'engineer',
    name: 'Engineer',
    color: '#d97706',
    accent: '#67e8f9',
    thresholds: [2, 4, 6],
    summary: 'Boosts both ATK & ATK Speed (+10% / +24% / +45%).'
  }
};

export const FACTION_LIST: FactionDef[] = Object.values(FACTIONS);
