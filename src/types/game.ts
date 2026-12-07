export type ClassId =
  | 'warrior'
  | 'archer'
  | 'spearman'
  | 'mage'
  | 'cavalry'
  | 'duelist'
  | 'jester';

export type SlotSymbol = ClassId;

export type GradeId =
  | 'normal'
  | 'advanced'
  | 'rare'
  | 'legendary'
  | 'prism'
  | 'special';

export type FactionId =
  | 'empire'
  | 'outlaw'
  | 'forest'
  | 'tribe'
  | 'abyss'
  | 'celestial'
  | 'arcane'
  | 'undead'
  | 'holy'
  | 'engineer';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type StageId =
  | 'open_forest'
  | 'deep_cave'
  | 'wasteland'
  | 'lost_ruins'
  | 'crimson_hell'
  | 'split_space';

export type Language = 'th' | 'en';

export type UnitRole = 'tank' | 'ranged' | 'reach' | 'mage' | 'healer' | 'charger' | 'assassin' | 'wildcard';
export type AttackType = 'melee' | 'ranged' | 'magic' | 'heal';

export interface BaseStats {
  hp: number;
  atk: number;
  atk_speed: number;
  range: number;
  move_speed: number;
  crit: number;
}

export interface UnitAssetRef {
  sheet: string;
  atlas: string;
  portrait: string;
  frame_w: number;
  frame_h: number;
  anchor: [number, number];
}

export interface UnitDef {
  id: string;
  name: string;
  class: ClassId;
  tier: 1 | 2 | 3 | 4 | 5;
  grade: GradeId;
  faction: FactionId | null;
  role: UnitRole;
  attack_type: AttackType;
  promotes_from: string | string[] | null;
  promotes_to: string[];
  base_stats: BaseStats;
  imprint_slots: number;
  visual_recipe?: Record<string, string>;
  assets: UnitAssetRef;
}

export interface EnemyDef {
  id: string;
  name: string;
  stage: StageId;
  archetype: 'grunt' | 'ranged' | 'brute' | 'elite' | 'boss';
  is_boss: boolean;
  base_stats: BaseStats;
  gold_reward: number;
  assets: {
    sheet: string;
    atlas: string;
    portrait?: string;
    frame_w: number;
    frame_h: number;
    anchor: [number, number];
  };
}

export interface StageDef {
  id: StageId;
  name: string;
  subtitle: string;
  totalWaves: Record<Difficulty, number>;
  judgmentWaves: number[];
  bossId: string;
  palette: {
    skyTop: string;
    skyBottom: string;
    horizon: string;
    groundTop: string;
    groundBody: string;
    groundAccent: string;
    propPrimary: string;
    propSecondary: string;
  };
}

export interface ImprintDef {
  id: string;
  name: string;
  description: string;
  tier: 'common' | 'rare' | 'epic';
  color: string;
  effect: {
    atkPct?: number;
    hpPct?: number;
    atkSpeedPct?: number;
    critBonus?: number;
    lifestealPct?: number;
    chainTargets?: number;
    extraProjectiles?: number;
    thornsPct?: number;
    chillSlowPct?: number;
    executeBelowPct?: number;
    shieldOnWavePct?: number;
    goldOnKill?: number;
  };
}

export interface AwakeningCard {
  id: string;
  name: string;
  threshold: 30 | 60 | 100;
  description: string;
  effect: {
    atkPct?: number;
    hpPct?: number;
    atkSpeedPct?: number;
    critBonus?: number;
    critDmgBonus?: number;
    splashRadius?: number;
    waveHealPct?: number;
  };
}

export type RelicSlotColor = 'gold' | 'purple' | 'blue' | 'green' | 'crimson';

export interface CoreDef {
  id: string;
  name: string;
  category: 'slot' | 'economy' | 'combat';
  description: string;
  icon: string;
  slotColor: RelicSlotColor;
}

export interface ItemDef {
  id: string;
  name: string;
  costEssence: number;
  description: string;
  kind: 'consumable' | 'instant' | 'manual';
  icon: string;
  manualClass?: ClassId;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  color: string;
  accent: string;
  thresholds: [number, number, number];
  summary: string;
}

export interface MetaNodeDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  maxRank: number;
  requires?: string;
}

export interface UnitInstance {
  uid: string;
  defId: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  absorbLv: number;
  promoXp: number;
  promoGoal: number;
  locked: boolean;
  imprints: string[];
  awakenings: string[];
  awakenedThresholds: number[];
  hp: number;
  maxHp: number;
  shield: number;
  attackCooldown: number;
  hitFlashTimer: number;
  animState: 'idle' | 'walk' | 'attack' | 'hit' | 'absorb' | 'skill';
  animTimer: number;
  attackSeq: number;
  skillSeq: number;
  killCount: number;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
}

export interface WaveUnitStatEntry {
  uid: string;
  defId: string;
  name: string;
  portrait: string;
  grade: GradeId;
  tier: 1 | 2 | 3 | 4 | 5;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  kills: number;
}

export interface EnemyInstance {
  uid: string;
  defId: string;
  name: string;
  archetype: EnemyDef['archetype'];
  isBoss: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  atkSpeed: number;
  range: number;
  moveSpeed: number;
  attackCooldown: number;
  slowTimer: number;
  hitFlashTimer: number;
  animState: 'idle' | 'walk' | 'attack' | 'hit' | 'skill';
  animTimer: number;
  attackSeq: number;
  goldReward: number;
}

export interface PaylineWin {
  lineIndex: number;
  cells: [number, number, number];
  symbol: SlotSymbol;
  isTripleJoker: boolean;
}

export interface SummonOdds {
  common: number;
  uncommon: number;
  rare: number;
  legendary: number;
  prism: number;
}

export interface SummonedUnitInfo {
  uid: string;
  defId: string;
  name: string;
  classId: ClassId;
  grade: GradeId;
  tier: 1 | 2 | 3 | 4 | 5;
  chancePct: number;
  x: number;
  y: number;
}

export interface SpinOutcome {
  grid: SlotSymbol[];
  wins: PaylineWin[];
  isJackpot: boolean;
  jackpotSymbol: SlotSymbol | null;
  autoRerolledByBell: boolean;
  spawnedUnitDefs: string[];
  summonedUnits: SummonedUnitInfo[];
  bonusGold: number;
  bonusEssence: number;
  triggeredCoreDraft: boolean;
}

export interface PendingImprintChoice {
  recipientUid: string;
  donorName: string;
  imprintId: string;
  canGraft: boolean;
  convertBonusLv: number;
  donorSnapshot?: {
    donor: UnitInstance;
    prevRecipient: {
      defId: string;
      absorbLv: number;
      promoXp: number;
      promoGoal: number;
      imprints: string[];
      awakenings: string[];
      awakenedThresholds: number[];
    };
  };
}

export interface PendingPromotionChoice {
  unitUid: string;
  options: string[];
}

export interface PendingAwakeningChoice {
  unitUid: string;
  threshold: 30 | 60 | 100;
  options: AwakeningCard[];
}

export interface CombatEvent {
  type:
    | 'attack'
    | 'hit'
    | 'crit'
    | 'block'
    | 'heal'
    | 'projectile'
    | 'skill'
    | 'boss_slam'
    | 'enemy_die'
    | 'ally_die'
    | 'leak'
    | 'wave_clear'
    | 'judgment_fail';
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  value?: number;
  classId?: ClassId;
  fxKey?: string;
  flipX?: boolean;
  isBoss?: boolean;
}

export type GamePhase = 'hub' | 'prep' | 'combat' | 'gameover' | 'victory';

export interface ActiveShopOffer {
  offerId: string;
  itemId: string;
  costEssence: number;
  purchased: boolean;
}

export interface RunState {
  stageId: StageId;
  difficulty: Difficulty;
  phase: GamePhase;
  wave: number;
  maxWaves: number;
  gold: number;
  essence: number;
  lives: number;
  maxLives: number;
  commandLimit: number;
  spinsThisWave: number;
  totalSpins: number;
  spinsTowardCore: number;
  coreInterval: number;
  nudgesLeft: number;
  usedTwistedBellThisWave: boolean;
  usedGoldenCrestNudgeThisWave: boolean;
  bannedSymbol: SlotSymbol | null;
  whetstoneActive: boolean;
  slotLuckLv: number;
  goldenLeverActive: boolean;
  slotGrid: SlotSymbol[];
  lastWins: PaylineWin[];
  lastSpinWasJackpot: boolean;
  lastSpinAutoRerolled: boolean;
  units: UnitInstance[];
  selectedUnitUid: string | null;
  absorbMode: boolean;
  cores: string[];
  manuals: Partial<Record<ClassId, number>>;
  globalAtkBonusPct: number;
  globalHpBonusPct: number;
  items: string[];
  shopOffers: ActiveShopOffer[];
  shopRerollCost: number;
  pendingCoreDraft: CoreDef[] | null;
  coreDraftMinimized?: boolean;
  pendingImprint: PendingImprintChoice | null;
  pendingPromotion: PendingPromotionChoice | null;
  pendingAwakening: PendingAwakeningChoice | null;
  lastWaveStats: WaveUnitStatEntry[];
  runElapsedSec: number;
  endlessMode: boolean;
  autoWave: boolean;
  runResult: {
    won: boolean;
    reason: string;
    originiteEarned: number;
    wavesCleared: number;
  } | null;
}

export interface UserSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  shakeStrength: number;
  reduceFlash: boolean;
  battleSpeed: 1 | 2;
  language: Language;
}

export interface MetaSaveV1 {
  version: 1;
  originite: number;
  upgrades: Record<string, number>;
  unlockedStages: StageId[];
  bestWaveByStage: Record<string, number>;
  totalRuns: number;
  totalWins: number;
  settings: UserSettings;
}

export interface RosterCatalog {
  source: 'codex_manifest' | 'builtin_fallback';
  allies: UnitDef[];
  alliesById: Record<string, UnitDef>;
  enemies: EnemyDef[];
  enemiesById: Record<string, EnemyDef>;
  bosses: EnemyDef[];
  bossesById: Record<string, EnemyDef>;
}
