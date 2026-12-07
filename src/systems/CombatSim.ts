import { STAGES_BY_ID } from '../data/stages';
import {
  CombatEvent,
  Difficulty,
  EnemyDef,
  EnemyInstance,
  MetaSaveV1,
  RosterCatalog,
  RunState
} from '../types/game';
import { computeUnitStats, ComputedUnitStats } from './ArmySystem';

export interface WaveRuntime {
  wave: number;
  isJudgment: boolean;
  isBossWave: boolean;
  enemies: EnemyInstance[];
  spawnQueue: Array<{ delay: number; def: EnemyDef }>;
  elapsed: number;
  finished: boolean;
  won: boolean;
  failReason: string | null;
  goldEarned: number;
}

const DIFF_MULT: Record<Difficulty, number> = {
  easy: 0.78,
  normal: 1.0,
  hard: 1.38
};

let enemyUidCounter = 1;
function nextEnemyUid(): string {
  enemyUidCounter += 1;
  return `e_${enemyUidCounter}`;
}

export function isJudgmentOrBossWave(run: RunState): { isJudgment: boolean; isBoss: boolean } {
  const stage = STAGES_BY_ID[run.stageId];
  const isBoss = run.wave >= run.maxWaves || (run.wave === 20 && run.maxWaves > 20);
  const isJudgment = Boolean(stage?.judgmentWaves.includes(run.wave)) || isBoss;
  return { isJudgment, isBoss };
}

export function createWaveRuntime(
  run: RunState,
  catalog: RosterCatalog,
  rng: () => number = Math.random
): WaveRuntime {
  const stage = STAGES_BY_ID[run.stageId] ?? STAGES_BY_ID.open_forest;
  const stageEnemies = catalog.enemies.filter((e) => e.stage === stage.id);
  const pool = stageEnemies.length > 0 ? stageEnemies : catalog.enemies;

  const { isJudgment, isBoss } = isJudgmentOrBossWave(run);
  const diffMult = DIFF_MULT[run.difficulty];
  const waveScale = (1 + (run.wave - 1) * 0.22) * diffMult * (isJudgment ? 1.22 : 1.0);

  const count = isBoss ? 5 : Math.min(18, 4 + Math.floor(run.wave * 0.85));
  const spawnQueue: Array<{ delay: number; def: EnemyDef }> = [];

  for (let i = 0; i < count; i++) {
    let candidates = pool;
    if (run.wave < 3) {
      const grunts = pool.filter((e) => e.archetype === 'grunt');
      if (grunts.length > 0) candidates = grunts;
    } else if (run.wave < 6) {
      const early = pool.filter((e) => e.archetype === 'grunt' || e.archetype === 'ranged');
      if (early.length > 0) candidates = early;
    }
    const def = candidates[Math.floor(rng() * candidates.length)];
    spawnQueue.push({
      delay: 0.35 + i * (isBoss ? 0.9 : 0.72),
      def: {
        ...def,
        base_stats: {
          ...def.base_stats,
          hp: Math.round(def.base_stats.hp * waveScale),
          atk: Math.round(def.base_stats.atk * (1 + (run.wave - 1) * 0.14) * diffMult)
        }
      }
    });
  }

  if (isBoss) {
    const bossDef = catalog.bossesById[stage.bossId] ?? catalog.bosses[0];
    if (bossDef) {
      const bossWaveScale = (1 + (run.wave - 1) * 0.12) * diffMult;
      spawnQueue.push({
        delay: 1.6,
        def: {
          ...bossDef,
          base_stats: {
            ...bossDef.base_stats,
            hp: Math.round(bossDef.base_stats.hp * bossWaveScale),
            atk: Math.round(bossDef.base_stats.atk * bossWaveScale)
          }
        }
      });
    }
  }

  spawnQueue.sort((a, b) => a.delay - b.delay);

  return {
    wave: run.wave,
    isJudgment,
    isBossWave: isBoss,
    enemies: [],
    spawnQueue,
    elapsed: 0,
    finished: false,
    won: false,
    failReason: null,
    goldEarned: 0
  };
}

function pickFxForClass(cls: string): string {
  switch (cls) {
    case 'warrior':
      return 'sword-slash';
    case 'duelist':
      return 'double-slash';
    case 'spearman':
      return 'thrust';
    case 'cavalry':
      return 'heavy-cleave';
    case 'mage':
      return 'fireball';
    case 'jester':
      return 'frost-nova';
    default:
      return 'hit-spark';
  }
}

export function stepCombatSim(
  run: RunState,
  runtime: WaveRuntime,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  dt: number,
  rng: () => number = Math.random
): CombatEvent[] {
  if (runtime.finished) return [];
  const events: CombatEvent[] = [];
  runtime.elapsed += dt;

  // Spawn queued enemies from right side
  while (runtime.spawnQueue.length > 0 && runtime.spawnQueue[0].delay <= runtime.elapsed) {
    const next = runtime.spawnQueue.shift()!;
    const laneY = next.def.is_boss ? 178 : 112 + Math.round(rng() * 136);
    runtime.enemies.push({
      uid: nextEnemyUid(),
      defId: next.def.id,
      name: next.def.name,
      archetype: next.def.archetype,
      isBoss: next.def.is_boss,
      x: 446,
      y: laneY,
      hp: next.def.base_stats.hp,
      maxHp: next.def.base_stats.hp,
      atk: next.def.base_stats.atk,
      atkSpeed: next.def.base_stats.atk_speed,
      range: next.def.base_stats.range,
      moveSpeed: next.def.base_stats.move_speed,
      attackCooldown: 0.4,
      slowTimer: 0,
      hitFlashTimer: 0,
      animState: 'walk',
      animTimer: 0,
      goldReward: next.def.gold_reward
    });
  }

  // Precompute stats per living ally
  const statsMap = new Map<string, ComputedUnitStats>();
  for (const unit of run.units) {
    if (unit.hp > 0) {
      statsMap.set(unit.uid, computeUnitStats(unit, run, meta, catalog));
    }
  }

  // Update allies
  for (const unit of run.units) {
    if (unit.hp <= 0) continue;
    const stats = statsMap.get(unit.uid)!;
    const def = catalog.alliesById[unit.defId] ?? catalog.allies[0];

    if (unit.hitFlashTimer > 0) unit.hitFlashTimer = Math.max(0, unit.hitFlashTimer - dt);
    if (unit.animTimer > 0) {
      unit.animTimer = Math.max(0, unit.animTimer - dt);
      if (unit.animTimer === 0) unit.animState = 'idle';
    }
    if (unit.attackCooldown > 0) unit.attackCooldown = Math.max(0, unit.attackCooldown - dt);

    if (stats.hpRegenPerSec > 0 && unit.hp < unit.maxHp) {
      unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * stats.hpRegenPerSec * dt);
    }

    // Healer behavior
    if (def.attack_type === 'heal') {
      const injured = run.units
        .filter((a) => a.hp > 0 && a.hp < a.maxHp)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];

      if (injured && unit.attackCooldown <= 0) {
        const healAmt = Math.round(stats.atk * 1.35);
        injured.hp = Math.min(injured.maxHp, injured.hp + healAmt);
        unit.attackCooldown = 1 / Math.max(0.2, stats.atkSpeed);
        unit.animState = 'skill';
        unit.animTimer = 0.35;
        events.push({
          type: 'heal',
          x: injured.x,
          y: injured.y,
          value: healAmt,
          fxKey: 'heal',
          classId: def.class
        });
        continue;
      }
    }

    // Target closest living enemy
    let nearest: EnemyInstance | null = null;
    let nearestDist = Infinity;
    for (const enemy of runtime.enemies) {
      if (enemy.hp <= 0) continue;
      const d = Math.hypot(enemy.x - unit.x, (enemy.y - unit.y) * 0.65);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    }

    if (!nearest) {
      if (unit.animTimer === 0) unit.animState = 'idle';
      continue;
    }

    if (nearestDist > stats.range) {
      // Advance horizontally toward enemy while drifting gently along Y
      const dx = nearest.x - unit.x;
      const dy = nearest.y - unit.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      unit.x = Math.min(410, unit.x + (dx / len) * stats.moveSpeed * dt);
      unit.y = Math.max(96, Math.min(256, unit.y + (dy / len) * stats.moveSpeed * 0.65 * dt));
      if (unit.animTimer === 0) unit.animState = 'walk';
    } else if (unit.attackCooldown <= 0) {
      unit.attackCooldown = 1 / Math.max(0.25, stats.atkSpeed);
      unit.animState = 'attack';
      unit.animTimer = 0.32;

      const shots = 1 + stats.extraProjectiles;
      for (let s = 0; s < shots; s++) {
        const target =
          s === 0
            ? nearest
            : runtime.enemies.find((e) => e.hp > 0 && e.uid !== nearest!.uid) ?? nearest;

        const isCrit = rng() < stats.crit;
        let dmg = stats.atk * (isCrit ? stats.critMult : 1.0);
        if (stats.executeBelowPct > 0 && target.hp / target.maxHp <= stats.executeBelowPct) {
          dmg *= 1.3;
        }
        const finalDmg = Math.max(1, Math.round(dmg));
        target.hp -= finalDmg;
        target.hitFlashTimer = 0.14;
        if (stats.chillSlowPct > 0) target.slowTimer = 2.0;

        if (stats.lifesteal > 0) {
          unit.hp = Math.min(unit.maxHp, unit.hp + Math.round(finalDmg * stats.lifesteal));
        }

        if (def.attack_type === 'ranged' || def.attack_type === 'magic') {
          events.push({
            type: 'projectile',
            x: unit.x + 12,
            y: unit.y - 14,
            targetX: target.x,
            targetY: target.y - 14,
            classId: def.class,
            fxKey: def.class === 'mage' ? 'fireball' : undefined
          });
        }

        events.push({
          type: isCrit ? 'crit' : 'hit',
          x: target.x,
          y: target.y,
          value: finalDmg,
          classId: def.class,
          fxKey: isCrit ? 'crit-hit' : pickFxForClass(def.class),
          isBoss: target.isBoss
        });

        // Splash damage (Mage / Awakening)
        if (stats.splashRadius > 0) {
          for (const other of runtime.enemies) {
            if (other.uid === target.uid || other.hp <= 0) continue;
            if (Math.hypot(other.x - target.x, other.y - target.y) <= stats.splashRadius) {
              other.hp -= Math.round(finalDmg * 0.45);
              other.hitFlashTimer = 0.1;
            }
          }
        }

        // Chain lightning (Chain Imprint)
        if (stats.chainTargets > 0) {
          let chained = 0;
          for (const other of runtime.enemies) {
            if (chained >= stats.chainTargets) break;
            if (other.uid === target.uid || other.hp <= 0) continue;
            if (Math.hypot(other.x - target.x, other.y - target.y) <= 95) {
              const chainDmg = Math.round(finalDmg * 0.65);
              other.hp -= chainDmg;
              other.hitFlashTimer = 0.12;
              chained += 1;
              events.push({
                type: 'skill',
                x: other.x,
                y: other.y,
                value: chainDmg,
                fxKey: 'zap-hit'
              });
            }
          }
        }

        if (target.hp <= 0) {
          unit.killCount += 1;
          if (stats.goldOnKill > 0) {
            run.gold += stats.goldOnKill;
            runtime.goldEarned += stats.goldOnKill;
          }
        }
      }
    }
  }

  // Handle dead enemies + rewards
  for (let i = runtime.enemies.length - 1; i >= 0; i--) {
    const enemy = runtime.enemies[i];
    if (enemy.hp <= 0) {
      run.gold += enemy.goldReward;
      runtime.goldEarned += enemy.goldReward;
      events.push({
        type: 'enemy_die',
        x: enemy.x,
        y: enemy.y,
        fxKey: enemy.isBoss ? 'ground-slam' : 'poof',
        isBoss: enemy.isBoss
      });
      events.push({
        type: 'skill',
        x: enemy.x,
        y: enemy.y - 6,
        fxKey: 'coin-drop',
        value: enemy.goldReward
      });
      runtime.enemies.splice(i, 1);
    }
  }

  // Update living enemies
  for (let i = runtime.enemies.length - 1; i >= 0; i--) {
    const enemy = runtime.enemies[i];
    if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
    if (enemy.slowTimer > 0) enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
    if (enemy.animTimer > 0) {
      enemy.animTimer = Math.max(0, enemy.animTimer - dt);
      if (enemy.animTimer === 0) enemy.animState = 'walk';
    }
    if (enemy.attackCooldown > 0) enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);

    // Find closest living ally
    let targetAlly = null;
    let dist = Infinity;
    for (const ally of run.units) {
      if (ally.hp <= 0) continue;
      const d = Math.hypot(enemy.x - ally.x, (enemy.y - ally.y) * 0.65);
      if (d < dist) {
        dist = d;
        targetAlly = ally;
      }
    }

    if (targetAlly && dist <= enemy.range) {
      if (enemy.attackCooldown <= 0) {
        enemy.attackCooldown = 1 / Math.max(0.25, enemy.atkSpeed);
        enemy.animState = 'attack';
        enemy.animTimer = 0.32;

        const targetStats = statsMap.get(targetAlly.uid);
        const dr = targetStats ? targetStats.damageReduction : 0;
        let incoming = Math.max(1, Math.round(enemy.atk * (1 - dr)));

        if (targetAlly.shield > 0) {
          const blocked = Math.min(targetAlly.shield, incoming);
          targetAlly.shield -= blocked;
          incoming -= blocked;
          events.push({
            type: 'block',
            x: targetAlly.x,
            y: targetAlly.y,
            fxKey: 'shield-block'
          });
        }

        if (enemy.archetype === 'ranged') {
          events.push({
            type: 'projectile',
            x: enemy.x - 10,
            y: enemy.y - 14,
            targetX: targetAlly.x,
            targetY: targetAlly.y - 14,
            classId: 'mage',
            fxKey: 'fireball'
          });
        }

        if (incoming > 0) {
          targetAlly.hp -= incoming;
          targetAlly.hitFlashTimer = 0.14;
          targetAlly.animState = 'hit';
          targetAlly.animTimer = 0.2;
          const enemyFx = enemy.isBoss
            ? 'ground-slam'
            : enemy.archetype === 'brute'
              ? 'heavy-cleave'
              : enemy.archetype === 'ranged'
                ? 'zap-hit'
                : enemy.archetype === 'elite'
                  ? 'sword-slash'
                  : 'hit-spark';
          events.push({
            type: 'hit',
            x: targetAlly.x,
            y: targetAlly.y,
            value: incoming,
            fxKey: enemyFx,
            flipX: true,
            isBoss: enemy.isBoss
          });
        }

        if (targetStats && targetStats.thornsPct > 0) {
          enemy.hp -= Math.max(1, Math.round(enemy.atk * targetStats.thornsPct));
        }

        if (targetAlly.hp <= 0) {
          targetAlly.hp = 0;
          events.push({
            type: 'ally_die',
            x: targetAlly.x,
            y: targetAlly.y,
            fxKey: 'poof'
          });
        }
      }
    } else {
      const spdMult = enemy.slowTimer > 0 ? 0.7 : 1.0;
      enemy.x -= enemy.moveSpeed * spdMult * dt;
      if (targetAlly && enemy.x > targetAlly.x) {
        const dy = targetAlly.y - enemy.y;
        enemy.y += Math.sign(dy) * Math.min(Math.abs(dy), enemy.moveSpeed * 0.35 * dt);
      }
      if (enemy.animTimer === 0) enemy.animState = 'walk';
    }

    // Check gate breach on left
    if (enemy.x <= 18) {
      runtime.enemies.splice(i, 1);
      events.push({
        type: 'leak',
        x: 24,
        y: enemy.y,
        fxKey: 'heart-lost',
        isBoss: enemy.isBoss
      });

      if (runtime.isJudgment || runtime.isBossWave) {
        runtime.finished = true;
        runtime.won = false;
        runtime.failReason = runtime.isBossWave
          ? 'Boss breached your gate! Immediate Game Over.'
          : 'Judgment Wave failed! Immediate Game Over.';
        events.push({ type: 'judgment_fail', x: 24, y: 170, isBoss: true });
        return events;
      } else {
        run.lives = Math.max(0, run.lives - 1);
        if (run.lives <= 0) {
          runtime.finished = true;
          runtime.won = false;
          runtime.failReason = 'All Lives lost! Defenses collapsed.';
          return events;
        }
      }
    }
  }

  // Check if all allies died during Judgment/Boss wave while enemies still exist
  const livingAllies = run.units.some((u) => u.hp > 0);
  if (!livingAllies && (runtime.enemies.length > 0 || runtime.spawnQueue.length > 0)) {
    if (runtime.isJudgment || runtime.isBossWave) {
      // Wait for enemies to march or end immediately once none can defend?
      // Let them march to the gate naturally, or speed-clear only if already past gate.
      // Leaving them marching lets the player watch the tense breach animation!
    }
  }

  // Victory condition for this wave
  if (runtime.enemies.length === 0 && runtime.spawnQueue.length === 0 && !runtime.finished) {
    runtime.finished = true;
    runtime.won = true;
    events.push({ type: 'wave_clear', x: 230, y: 150, fxKey: 'level-up' });
  }

  return events;
}
