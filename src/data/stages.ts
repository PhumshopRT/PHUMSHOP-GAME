import { StageDef } from '../types/game';

export const STAGES: StageDef[] = [
  {
    id: 'open_forest',
    name: 'Open Forest',
    subtitle: 'Sunlit meadow border where goblin warbands probe your gate.',
    totalWaves: { easy: 15, normal: 20, hard: 29 },
    judgmentWaves: [5, 10, 15, 20, 25],
    bossId: 'boss_forest_treant',
    palette: {
      skyTop: '#2c5b8c',
      skyBottom: '#78b8d6',
      horizon: '#4e8a62',
      groundTop: '#5cb354',
      groundBody: '#3d7e44',
      groundAccent: '#7dd363',
      propPrimary: '#2f613b',
      propSecondary: '#6b452e'
    }
  },
  {
    id: 'deep_cave',
    name: 'Deep Cave',
    subtitle: 'Bioluminescent caverns echoing with obsidian tremors.',
    totalWaves: { easy: 15, normal: 20, hard: 29 },
    judgmentWaves: [5, 10, 15, 20, 25],
    bossId: 'boss_cave_golem',
    palette: {
      skyTop: '#141328',
      skyBottom: '#232447',
      horizon: '#303463',
      groundTop: '#4a527a',
      groundBody: '#2d3250',
      groundAccent: '#38bdf8',
      propPrimary: '#1f233b',
      propSecondary: '#22d3ee'
    }
  },
  {
    id: 'wasteland',
    name: 'Wasteland',
    subtitle: 'Scorched canyon hunting grounds of the Bloodtail scourge.',
    totalWaves: { easy: 15, normal: 20, hard: 29 },
    judgmentWaves: [5, 10, 15, 20, 25],
    bossId: 'boss_wasteland_bloodtail',
    palette: {
      skyTop: '#5b2824',
      skyBottom: '#b8633d',
      horizon: '#8a4630',
      groundTop: '#c47c47',
      groundBody: '#8a4d2c',
      groundAccent: '#e4a668',
      propPrimary: '#5e3222',
      propSecondary: '#a34036'
    }
  },
  {
    id: 'lost_ruins',
    name: 'Lost Ruins',
    subtitle: 'Shattered citadel guarded by ancient runic constructs.',
    totalWaves: { easy: 15, normal: 20, hard: 29 },
    judgmentWaves: [5, 10, 15, 20, 25],
    bossId: 'boss_ruins_sentinel',
    palette: {
      skyTop: '#1d3240',
      skyBottom: '#436978',
      horizon: '#35535e',
      groundTop: '#7b8c8b',
      groundBody: '#4d5d5e',
      groundAccent: '#a7f3d0',
      propPrimary: '#3a494c',
      propSecondary: '#34d399'
    }
  },
  {
    id: 'crimson_hell',
    name: 'Crimson Hell',
    subtitle: 'Ashen bastion forged above rivers of demonic magma.',
    totalWaves: { easy: 15, normal: 20, hard: 29 },
    judgmentWaves: [5, 10, 15, 20, 25],
    bossId: 'boss_hell_archdemon',
    palette: {
      skyTop: '#240b14',
      skyBottom: '#6e1922',
      horizon: '#4a1219',
      groundTop: '#59292f',
      groundBody: '#33161b',
      groundAccent: '#f97316',
      propPrimary: '#240d11',
      propSecondary: '#ef4444'
    }
  },
  {
    id: 'split_space',
    name: 'Split Space',
    subtitle: 'Fractured astral horizon where reality unravels.',
    totalWaves: { easy: 15, normal: 20, hard: 29 },
    judgmentWaves: [5, 10, 15, 20, 25],
    bossId: 'boss_void_sovereign',
    palette: {
      skyTop: '#0d0821',
      skyBottom: '#2d1854',
      horizon: '#402175',
      groundTop: '#4c3278',
      groundBody: '#271747',
      groundAccent: '#e879f9',
      propPrimary: '#1a0f33',
      propSecondary: '#c084fc'
    }
  }
];

export const STAGES_BY_ID: Record<string, StageDef> = Object.fromEntries(
  STAGES.map((s) => [s.id, s])
);
