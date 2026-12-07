import {
  BOSS_LANE_Y,
  ENEMY_SPAWN_X,
  WALK_MAX_Y,
  WALK_MIN_Y
} from '../data/arenaBounds';
import { getUnitActiveSkill } from '../data/skills';
import { STAGES_BY_ID } from '../data/stages';
import {
  CombatEvent,
  Difficulty,
  EnemyDef,
  EnemyInstance,
  MetaSaveV1,
  RosterCatalog,
  RunState,
  WaveUnitStatEntry
} from '../types/game';
import { computeUnitStats, ComputedUnitStats } from './ArmySystem';

export function snapshotArmyCombatStats(
  run: RunState,
  catalog: RosterCatalog
): WaveUnitStatEntry[] {
  return run.units
    .map((u) => {
      const def = catalog.alliesById[u.defId] ?? catalog.allies[0];
      return {
        uid: u.uid,
        defId: def.id,
        name: def.name,
        portrait: def.assets.portrait,
        grade: def.grade,
        tier: def.tier,
        damageDealt: Math.round(u.damageDealt ?? 0),
        damageTaken: Math.round(u.damageTaken ?? 0),
        healingDone: Math.round(u.healingDone ?? 0),
        kills: u.killCount ?? 0
      };
    })
    .sort((a, b) => b.damageDealt - a.damageDealt);
}

export interface WaveRuntime {
  wave: number;
  isJudgment: boolean;
  isBossWave: boolean;
  enemies: EnemyInstance[];
  spawnQueue: Array<{ delay: number; def: EnemyDef }>;
  totalEnemies: number;
  defeatedCount: number;
  bossName: string | null;
  timeLimit: number;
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
  // Exact Slotbound cadence: Judgment Waves at 5, 15, 25... Boss Waves at 10, 20, 30...
  const isBoss = run.wave > 0 && run.wave % 10 === 0;
  const isJudgment = !isBoss && run.wave > 0 && run.wave % 10 === 5;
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
  const endlessScale = run.endlessMode ? 1 + Math.max(0, run.wave - run.maxWaves) * 0.25 : 1;
  const waveScale = (1 + (run.wave - 1) * 0.22) * diffMult * (isJudgment ? 1.18 : 1.0) * endlessScale;

  // Judgment = dense horde rush (no boss); Boss = towering stage colossus + 4 guards
  const count = isBoss
    ? 4
    : isJudgment
      ? Math.min(34, 14 + Math.floor(run.wave * 0.85))
      : Math.min(18, 4 + Math.floor(run.wave * 0.85));

  const spawnQueue: Array<{ delay: number; def: EnemyDef }> = [];
  const interval = isBoss ? 0.85 : isJudgment ? 0.36 : 0.68;

  for (let i = 0; i < count; i++) {
    let candidates = pool;
    if (!isJudgment && run.wave < 2) {
      const grunts = pool.filter((e) => e.archetype === 'grunt');
      if (grunts.length > 0) candidates = grunts;
    } else if (!isJudgment && run.wave < 4) {
      const early = pool.filter((e) => e.archetype === 'grunt' || e.archetype === 'ranged');
      if (early.length > 0) candidates = early;
    } else if (run.wave < 6) {
      const mid = pool.filter((e) => e.archetype !== 'elite');
      if (mid.length > 0) candidates = mid;
    }
    const def = candidates[Math.floor(rng() * candidates.length)];
    spawnQueue.push({
      delay: 0.3 + i * interval,
      def: {
        ...def,
        base_stats: {
          ...def.base_stats,
          hp: Math.round(def.base_stats.hp * waveScale),
          atk: Math.round(def.base_stats.atk * (1 + (run.wave - 1) * 0.14) * diffMult * endlessScale),
          move_speed: isJudgment ? Math.round(def.base_stats.move_speed * 1.18) : def.base_stats.move_speed
        }
      }
    });
  }

  let bossName: string | null = null;
  if (isBoss) {
    const bossDef = catalog.bossesById[stage.bossId] ?? catalog.bosses[0];
    if (bossDef) {
      bossName = bossDef.name;
      const bossWaveScale = (1 + (run.wave - 1) * 0.14) * diffMult * endlessScale;
      spawnQueue.push({
        delay: 1.4,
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
    totalEnemies: spawnQueue.length,
    defeatedCount: 0,
    bossName,
    timeLimit: isBoss ? 65 : isJudgment ? 55 : 45,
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
  run.runElapsedSec = (run.runElapsedSec ?? 0) + dt;

  // Spawn queued enemies from right side
  while (runtime.spawnQueue.length > 0 && runtime.spawnQueue[0].delay <= runtime.elapsed) {
    const next = runtime.spawnQueue.shift()!;
    const laneY = next.def.is_boss
      ? BOSS_LANE_Y
      : WALK_MIN_Y + Math.round(rng() * (WALK_MAX_Y - WALK_MIN_Y));
    runtime.enemies.push({
      uid: nextEnemyUid(),
      defId: next.def.id,
      name: next.def.name,
      archetype: next.def.archetype,
      isBoss: next.def.is_boss,
      x: ENEMY_SPAWN_X,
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
      attackSeq: 0,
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
        const activeSkill = getUnitActiveSkill(def);
        const healAmt = Math.round(stats.atk * activeSkill.dmgMult);
        injured.hp = Math.min(injured.maxHp, injured.hp + healAmt);
        unit.healingDone = (unit.healingDone ?? 0) + healAmt;
        unit.attackCooldown = 1 / Math.max(0.2, stats.atkSpeed);
        unit.animState = 'skill';
        unit.animTimer = 0.35;
        unit.attackSeq += 1;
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
      unit.y = Math.max(WALK_MIN_Y, Math.min(WALK_MAX_Y, unit.y + (dy / len) * stats.moveSpeed * 0.65 * dt));
      if (unit.animTimer === 0) unit.animState = 'walk';
    } else if (unit.attackCooldown <= 0) {
      unit.attackCooldown = 1 / Math.max(0.25, stats.atkSpeed);
      unit.attackSeq += 1;
      const isSkillStrike = unit.attackSeq % 3 === 0;
      const activeSkill = isSkillStrike ? getUnitActiveSkill(def) : null;
      if (isSkillStrike) {
        unit.skillSeq += 1;
        unit.animState = 'skill';
        unit.animTimer = 0.42;
      } else {
        unit.animState = 'attack';
        unit.animTimer = 0.34;
      }

      const shots = 1 + stats.extraProjectiles + (activeSkill && activeSkill.kind === 'damage' && activeSkill.targets > 2 ? 1 : 0);
      for (let s = 0; s < shots; s++) {
        const target =
          s === 0
            ? nearest
            : runtime.enemies.find((e) => e.hp > 0 && e.uid !== nearest!.uid) ?? nearest;

        const isCrit = rng() < stats.crit;
        const skillMult = activeSkill ? activeSkill.dmgMult : 1.0;
        let dmg = stats.atk * (isCrit ? stats.critMult : 1.0) * skillMult;
        if (stats.executeBelowPct > 0 && target.hp / target.maxHp <= stats.executeBelowPct) {
          dmg *= 1.3;
        }
        const finalDmg = Math.max(1, Math.round(dmg));
        target.hp -= finalDmg;
        unit.damageDealt = (unit.damageDealt ?? 0) + finalDmg;
        target.hitFlashTimer = 0.14;
        if (stats.chillSlowPct > 0) target.slowTimer = 2.0;

        if (stats.lifesteal > 0) {
          const healed = Math.round(finalDmg * stats.lifesteal);
          unit.hp = Math.min(unit.maxHp, unit.hp + healed);
          unit.healingDone = (unit.healingDone ?? 0) + healed;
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
          type: isCrit || isSkillStrike ? 'crit' : 'hit',
          x: target.x,
          y: target.y,
          value: finalDmg,
          classId: def.class,
          fxKey: isSkillStrike
            ? def.class === 'mage'
              ? 'frost-nova'
              : def.class === 'warrior' || def.class === 'cavalry'
                ? 'heavy-cleave'
                : 'crit-hit'
            : isCrit
              ? 'crit-hit'
              : pickFxForClass(def.class),
          isBoss: target.isBoss
        });

        // Splash damage (Mage / Awakening / AoE Active Skill)
        const effSplash =
          stats.splashRadius > 0
            ? stats.splashRadius
            : activeSkill && activeSkill.kind === 'aoe'
              ? 44
              : 0;
        if (effSplash > 0) {
          let splashHits = 0;
          const splashCap = activeSkill ? activeSkill.targets : 99;
          for (const other of runtime.enemies) {
            if (other.uid === target.uid || other.hp <= 0) continue;
            if (splashHits >= splashCap) break;
            if (Math.hypot(other.x - target.x, other.y - target.y) <= effSplash) {
              const sDmg = Math.round(finalDmg * 0.45);
              other.hp -= sDmg;
              unit.damageDealt = (unit.damageDealt ?? 0) + sDmg;
              other.hitFlashTimer = 0.1;
              splashHits += 1;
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
              unit.damageDealt = (unit.damageDealt ?? 0) + chainDmg;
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
      runtime.defeatedCount += 1;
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
        enemy.animTimer = 0.34;
        enemy.attackSeq += 1;

        const targetStats = statsMap.get(targetAlly.uid);
        const dr = targetStats ? targetStats.damageReduction : 0;
        let incoming = Math.max(1, Math.round(enemy.atk * (1 - dr)));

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

        const enemyFx = enemy.isBoss
          ? 'ground-slam'
          : enemy.archetype === 'brute'
            ? 'heavy-cleave'
            : enemy.archetype === 'ranged'
              ? 'zap-hit'
              : enemy.archetype === 'elite'
                ? 'double-slash'
                : 'sword-slash';

        if (targetAlly.shield > 0) {
          const blocked = Math.min(targetAlly.shield, incoming);
          targetAlly.shield -= blocked;
          incoming -= blocked;
          events.push({
            type: 'block',
            x: targetAlly.x,
            y: targetAlly.y,
            fxKey: 'shield-block',
            flipX: true
          });
        }

        if (incoming > 0) {
          targetAlly.hp -= incoming;
          targetAlly.damageTaken = (targetAlly.damageTaken ?? 0) + incoming;
          targetAlly.hitFlashTimer = 0.14;
          targetAlly.animState = 'hit';
          targetAlly.animTimer = 0.2;
          events.push({
            type: 'hit',
            x: targetAlly.x,
            y: targetAlly.y,
            value: incoming,
            fxKey: enemyFx,
            flipX: true,
            isBoss: enemy.isBoss
          });
        } else {
          // Even when shielded, show monster strike FX so enemy swings are always animated
          events.push({
            type: 'attack',
            x: targetAlly.x,
            y: targetAlly.y,
            fxKey: enemyFx,
            flipX: true,
            isBoss: enemy.isBoss
          });
        }

        // Boss triggers sweeping ground slam cleave every 3rd attack
        if (enemy.isBoss && enemy.attackSeq % 3 === 0) {
          for (const extraAlly of run.units) {
            if (extraAlly.uid === targetAlly.uid || extraAlly.hp <= 0) continue;
            if (Math.hypot(extraAlly.x - enemy.x, extraAlly.y - enemy.y) <= 68) {
              const aoeDmg = Math.max(1, Math.round(enemy.atk * 0.45));
              extraAlly.hp = Math.max(0, extraAlly.hp - aoeDmg);
              extraAlly.hitFlashTimer = 0.14;
              if (extraAlly.hp <= 0) {
                events.push({ type: 'ally_die', x: extraAlly.x, y: extraAlly.y, fxKey: 'poof' });
              }
            }
          }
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
        enemy.y = Math.max(
          WALK_MIN_Y,
          Math.min(WALK_MAX_Y, enemy.y + Math.sign(dy) * Math.min(Math.abs(dy), enemy.moveSpeed * 0.35 * dt))
        );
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
        events.push({ type: 'judgment_fail', x: 24, y: BOSS_LANE_Y, isBoss: true });
        run.lastWaveStats = snapshotArmyCombatStats(run, catalog);
        return events;
      } else {
        run.lives = Math.max(0, run.lives - 1);
        if (run.lives <= 0) {
          runtime.finished = true;
          runtime.won = false;
          runtime.failReason = 'All Lives lost! Defenses collapsed.';
          run.lastWaveStats = snapshotArmyCombatStats(run, catalog);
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

  // Check wave timer expiry (Slotbound Wave Timer)
  if (runtime.elapsed >= runtime.timeLimit && (runtime.enemies.length > 0 || runtime.spawnQueue.length > 0) && !runtime.finished) {
    if (runtime.isJudgment || runtime.isBossWave) {
      runtime.finished = true;
      runtime.won = false;
      runtime.failReason = runtime.isBossWave
        ? 'Time expired on Boss Wave! Immediate Game Over.'
        : 'Time expired on Judgment Wave! Immediate Game Over.';
      events.push({ type: 'judgment_fail', x: 24, y: BOSS_LANE_Y, isBoss: true });
      run.lastWaveStats = snapshotArmyCombatStats(run, catalog);
      return events;
    }
    const leakPenalty = Math.max(1, Math.min(run.lives, runtime.enemies.length));
    run.lives = Math.max(0, run.lives - leakPenalty);
    runtime.enemies = [];
    runtime.spawnQueue = [];
    runtime.finished = true;
    runtime.won = run.lives > 0;
    runtime.failReason = run.lives <= 0 ? 'Wave timer expired! All Lives lost.' : null;
    if (!runtime.won) {
      events.push({ type: 'leak', x: 24, y: BOSS_LANE_Y, fxKey: 'heart-lost' });
    }
    run.lastWaveStats = snapshotArmyCombatStats(run, catalog);
    return events;
  }

  // Victory condition for this wave
  if (runtime.enemies.length === 0 && runtime.spawnQueue.length === 0 && !runtime.finished) {
    runtime.finished = true;
    runtime.won = true;
    events.push({ type: 'wave_clear', x: 230, y: BOSS_LANE_Y, fxKey: 'level-up' });
  }

  run.lastWaveStats = snapshotArmyCombatStats(run, catalog);
  return events;
}
