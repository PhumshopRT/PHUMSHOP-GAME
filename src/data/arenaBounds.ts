export const ARENA_W = 460;
export const ARENA_H = 296;
export const ARENA_HORIZON_Y = 142;

/**
 * Shared walkable ground-plane Y bounds in 460x296 virtual canvas coordinates.
 * Aligned below the horizon line of all 6 stage backdrops so characters never
 * stand on cliffs, trees, or fossil bones.
 */
export const WALK_MIN_Y = 166;
export const WALK_MAX_Y = 276;

export const ALLY_MIN_X = 36;
export const ALLY_MAX_X = 286;

export const ENEMY_SPAWN_X = 446;
export const BOSS_LANE_Y = 224;

export const PREP_ZONE = {
  x: 28,
  y: 158,
  w: 266,
  h: 124
} as const;
