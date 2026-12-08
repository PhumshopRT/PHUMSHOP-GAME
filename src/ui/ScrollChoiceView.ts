import {
  getAwakeningText,
  getCoreCategoryLabel,
  getCoreText,
  getFactionText,
  getGradeLabel,
  getUiStrings
} from '../data/i18n';
import { getRarityDisplay, RARITY_BY_TIER } from '../data/rarities';
import { getUnitActiveSkill } from '../data/skills';
import { STAGES_BY_ID } from '../data/stages';
import { EnemyDef, Language, RosterCatalog, RunState } from '../types/game';

export interface WaveFoePreview {
  id: string;
  name: string;
  tier: number;
  portrait: string;
  hp: number;
  atk: number;
  isBoss: boolean;
}

export function getUpcomingWaveFoes(run: RunState, catalog: RosterCatalog): WaveFoePreview[] {
  const stage = STAGES_BY_ID[run.stageId];
  const wave = run.wave;
  const isBossWave = wave % 10 === 0;
  const stageEnemies = catalog.enemies.filter((e) => e.stage === run.stageId);
  const source: EnemyDef[] = stageEnemies.length > 0 ? stageEnemies : catalog.enemies;
  const bossDef = stage ? catalog.bossesById[stage.bossId] : undefined;

  const picked: WaveFoePreview[] = [];
  const seen = new Set<string>();
  const scale = 1 + (wave - 1) * 0.14;

  const pushEnemy = (e: EnemyDef) => {
    if (seen.has(e.id)) return;
    seen.add(e.id);
    const tierEst =
      e.is_boss || e.archetype === 'boss' ? 5 : e.archetype === 'elite' ? 3 : 1;
    picked.push({
      id: e.id,
      name: e.name,
      tier: tierEst,
      portrait: e.assets.portrait ?? 'assets/ui/icons/hud_boss.png',
      hp: Math.round(e.base_stats.hp * scale * (e.is_boss ? 1.35 : 1)),
      atk: Math.round(e.base_stats.atk * scale),
      isBoss: e.is_boss
    });
  };

  if (isBossWave && bossDef) {
    pushEnemy(bossDef);
  }
  for (const e of source) {
    pushEnemy(e);
    if (picked.length >= 4) break;
  }
  return picked;
}

export function renderCoreDraftScrolls(run: RunState, lang: Language): string {
  const draft = run.pendingCoreDraft;
  if (!draft || run.coreDraftMinimized) return '';
  const ui = getUiStrings(lang);

  return `
    <div class="modal-backdrop parchment-backdrop" role="dialog" aria-modal="true" aria-label="${ui.coreDraftTitle}">
      <div class="scroll-modal">
        <div class="scroll-header">
          <div class="scroll-ribbon-banner"><h2 class="scroll-title">${ui.coreDraftTitle}</h2></div>
        </div>
        <div class="scroll-cards-row">
          ${draft
            .map((c) => {
              const cText = getCoreText(c.id, lang);
              return `
                <button type="button" class="scroll-card" data-action="pick-core" data-id="${c.id}">
                  <div class="sc-ribbon">${getCoreCategoryLabel(c.category, lang)}</div>
                  <div class="sc-icon-frame">
                    <img class="pixel-img" src="./${c.icon}" alt="${cText.name}" width="44" height="44" />
                  </div>
                  <div class="sc-name">${cText.name}</div>
                  <div class="sc-desc">${cText.desc}</div>
                </button>
              `;
            })
            .join('')}
        </div>
        <div class="scroll-footer">
          <button type="button" class="scroll-util-btn" data-action="minimize-core">
            ◀ ${ui.coreBackBtn}
          </button>
          <button
            type="button"
            class="scroll-util-btn reroll"
            data-action="reroll-core"
            ${run.essence < 1 ? 'disabled' : ''}
          >
            🎲 ${ui.coreRerollBtn(1)}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderPromotionScrolls(
  run: RunState,
  catalog: RosterCatalog,
  lang: Language
): string {
  const promo = run.pendingPromotion;
  if (!promo) return '';
  const ui = getUiStrings(lang);
  const currentUnit = run.units.find((u) => u.uid === promo.unitUid);
  const currentDef = currentUnit ? catalog.alliesById[currentUnit.defId] : null;

  const cmpArrow = (nextVal: number, prevVal: number): string => {
    if (nextVal > prevVal && prevVal > 0) {
      const ratio = nextVal / prevVal;
      const arrows = ratio >= 1.4 ? '▲▲▲' : ratio >= 1.18 ? '▲▲' : '▲';
      return `<span class="arrow-up">${arrows}</span>`;
    }
    if (nextVal > prevVal) return `<span class="arrow-up">▲</span>`;
    if (nextVal < prevVal) return `<span class="arrow-dn">▼</span>`;
    return `<span class="arrow-eq">·</span>`;
  };

  return `
    <div class="modal-backdrop parchment-backdrop" role="dialog" aria-modal="true" aria-label="${ui.promoChoiceTitle}">
      <div class="scroll-modal">
        <div class="scroll-header">
          <div class="scroll-ribbon-banner"><h2 class="scroll-title">${ui.promoChoiceTitle}</h2></div>
          <div class="scroll-sub">${ui.promoSubtitle}${currentDef ? `: ${currentDef.name}` : ''}</div>
        </div>
        <div class="scroll-cards-row">
          ${promo.options
            .map((optId) => {
              const def = catalog.alliesById[optId];
              if (!def) return '';
              const fac = def.faction ? getFactionText(def.faction, lang) : null;
              const rar = getRarityDisplay(def.grade, def.tier) ?? RARITY_BY_TIER[2];
              const gLabel = getGradeLabel(def.grade, def.tier, lang);
              const skill = getUnitActiveSkill(def);
              const prevHp = currentDef?.base_stats.hp ?? def.base_stats.hp;
              const prevAtk = currentDef?.base_stats.atk ?? def.base_stats.atk;
              const prevSpd = currentDef?.base_stats.atk_speed ?? def.base_stats.atk_speed;

              return `
                <button type="button" class="scroll-card promo" data-action="pick-promo" data-id="${optId}">
                  <div class="sc-ribbon" style="color:${rar.cssColor};">T${def.tier} ${gLabel}</div>
                  <div class="sc-icon-frame" style="border-color:${rar.cssColor};">
                    <img class="pixel-img" src="./${def.assets.portrait}" alt="${def.name}" width="48" height="48" />
                  </div>
                  <div class="sc-name" style="color:${rar.cssColor};">${def.name}</div>
                  ${fac ? `<div class="sc-fac">${fac.name}</div>` : ''}
                  <div class="sc-stat-cmp">
                    <span>♥ ${def.base_stats.hp} ${cmpArrow(def.base_stats.hp, prevHp)}</span>
                    <span>⚔ ${def.base_stats.atk} ${cmpArrow(def.base_stats.atk, prevAtk)}</span>
                    <span>» ${def.base_stats.atk_speed.toFixed(1)} ${cmpArrow(def.base_stats.atk_speed, prevSpd)}</span>
                  </div>
                  <div class="sc-skill-mini" title="${lang === 'th' ? skill.descTh : skill.descEn}">
                    <img class="pixel-img" src="./${skill.icon}" alt="" width="16" height="16" />
                    <span>${lang === 'th' ? skill.nameTh : skill.nameEn} (${skill.cooldownSec}s)</span>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}

export function renderAwakeningScrolls(run: RunState, lang: Language): string {
  const awake = run.pendingAwakening;
  if (!awake) return '';
  const ui = getUiStrings(lang);
  const crestIdx = awake.threshold >= 100 ? 3 : awake.threshold >= 60 ? 2 : 1;
  const roman = crestIdx === 3 ? 'III' : crestIdx === 2 ? 'II' : 'I';

  return `
    <div class="modal-backdrop parchment-backdrop" role="dialog" aria-modal="true" aria-label="${ui.awakeningTitle(awake.threshold)}">
      <div class="scroll-modal">
        <div class="scroll-header">
          <div class="scroll-ribbon-banner"><h2 class="scroll-title">${ui.awakeScrollTitle(roman)}</h2></div>
          <div class="scroll-sub">${ui.awakeningTitle(awake.threshold)}</div>
        </div>
        <div class="scroll-cards-row">
          ${awake.options
            .map((card) => {
              const aText = getAwakeningText(card.id, lang);
              return `
                <button type="button" class="scroll-card awake" data-action="pick-awakening" data-id="${card.id}">
                  <div class="sc-ribbon">${roman} · Lv.${awake.threshold}</div>
                  <div class="sc-icon-frame awake">
                    <img class="pixel-img" src="./assets/ui/icons/awake_crest_${crestIdx}.png" alt="Awakening ${roman}" width="44" height="44" />
                  </div>
                  <div class="sc-name">${aText.name}</div>
                  <div class="sc-desc">${aText.desc}</div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}
