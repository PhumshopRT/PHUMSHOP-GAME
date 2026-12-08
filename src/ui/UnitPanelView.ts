import {
  getAwakeningText,
  getClassName,
  getFactionText,
  getGradeLabel,
  getImprintRarityLabel,
  getImprintText,
  getRoleLabel,
  getUiStrings
} from '../data/i18n';
import { IMPRINTS_BY_ID } from '../data/imprints';
import {
  AWAKENING_THRESHOLDS,
  IMPRINT_SLOTS_BY_TIER,
  PROMO_GOAL_BY_TIER
} from '../data/progression';
import { getRarityDisplay } from '../data/rarities';
import { getUnitActiveSkill } from '../data/skills';
import { computeUnitStats } from '../systems/ArmySystem';
import { Language, MetaSaveV1, RosterCatalog, RunState, UnitInstance } from '../types/game';

export interface UnitPanelRenderOpts {
  run: RunState;
  meta: MetaSaveV1;
  catalog: RosterCatalog;
  lang: Language;
  unit: UnitInstance;
  awakeTab: number;
  showStatsPopover: boolean;
}

export function updateHoverTipDom(
  tipEl: HTMLElement | null,
  uid: string | null,
  pctX: number,
  pctY: number,
  run: RunState | null,
  meta: MetaSaveV1,
  catalog: RosterCatalog,
  lang: Language
): void {
  if (!tipEl) return;
  if (!uid || !run) {
    tipEl.classList.add('hidden');
    return;
  }
  const unit = run.units.find((u) => u.uid === uid && u.hp > 0);
  if (!unit) {
    tipEl.classList.add('hidden');
    return;
  }
  const def = catalog.alliesById[unit.defId];
  if (!def) {
    tipEl.classList.add('hidden');
    return;
  }
  const stats = computeUnitStats(unit, run, meta, catalog);
  const rarity = getRarityDisplay(def.grade, def.tier);
  const gradeLabel = getGradeLabel(def.grade, def.tier, lang);
  const ui = getUiStrings(lang);

  // Keep tooltip comfortably inside 4..96% horizontally and avoid clipping off top
  const clampedX = Math.max(18, Math.min(82, pctX));
  const placeBelow = pctY < 32;
  const clampedY = placeBelow ? Math.min(78, pctY + 12) : Math.max(12, pctY - 14);

  tipEl.style.left = `${clampedX.toFixed(1)}%`;
  tipEl.style.top = `${clampedY.toFixed(1)}%`;
  tipEl.classList.toggle('below', placeBelow);
  tipEl.classList.remove('hidden');

  tipEl.innerHTML = `
    <div class="hover-tip-head">
      <span class="hover-tip-name" style="color:${rarity.cssColor};">${def.name}</span>
      <span class="hover-tip-lv">Lv.${unit.absorbLv}</span>
    </div>
    <div class="hover-tip-sub">T${def.tier} ${gradeLabel} · ${getClassName(def.class, lang)}</div>
    <div class="hover-tip-grid">
      <span>♥ ${ui.statHpShort} ${Math.round(unit.hp)}/${stats.maxHp}</span>
      <span>⚔ ${ui.statAtkShort} ${stats.atk}</span>
      <span>» ${ui.statSpdShort} ${stats.atkSpeed.toFixed(2)}/s</span>
      <span>◎ ${ui.statRangeShort} ${stats.range}</span>
    </div>
  `;
}

export function renderLeftUnitPanel(opts: UnitPanelRenderOpts): string {
  const { run, meta, catalog, lang, unit, awakeTab, showStatsPopover } = opts;
  const ui = getUiStrings(lang);
  const def = catalog.alliesById[unit.defId] ?? catalog.allies[0];
  const stats = computeUnitStats(unit, run, meta, catalog);
  const rarity = getRarityDisplay(def.grade, def.tier);
  const gradeLabel = getGradeLabel(def.grade, def.tier, lang);
  const fac = def.faction ? getFactionText(def.faction, lang) : null;
  const activeSkill = getUnitActiveSkill(def);

  const maxSlots = IMPRINT_SLOTS_BY_TIER[def.tier] ?? 1;
  const promoGoal = PROMO_GOAL_BY_TIER[def.tier] ?? 0;
  const dormantUnlocked = (meta.upgrades.dormant_power ?? 0) > 0;
  const pendingImp = run.pendingImprint?.recipientUid === unit.uid ? run.pendingImprint : null;

  const unlockedDonors = run.units.filter((u) => u.uid !== unit.uid && !u.locked).length;
  const elixirIdx = run.items.indexOf('absorb_elixir');
  const romans = ['I', 'II', 'III'] as const;
  const safeTab = Math.max(0, Math.min(2, awakeTab));
  const tabThreshold = AWAKENING_THRESHOLDS[safeTab] ?? 30;
  const unlockedAwakeningId = unit.awakenings[safeTab] ?? null;

  const promoNames = def.promotes_to
    .map((pid) => catalog.alliesById[pid]?.name ?? pid)
    .join(' / ');

  return `
    <aside class="unit-slide-panel ${pendingImp ? 'imprint-picking' : ''}" role="region" aria-label="${ui.unitPanelTitle}">
      <div class="usp-head">
        <div class="usp-portrait-wrap" style="border-color:${rarity.cssColor};">
          <img class="pixel-img" src="./${def.assets.portrait}" alt="${def.name}" width="38" height="38" />
          <span class="usp-lv-pill">Lv.${unit.absorbLv}</span>
        </div>
        <div class="usp-title-col">
          <div class="usp-name" style="color:${rarity.cssColor};">${def.name}</div>
          <div class="usp-sub">T${def.tier} ${gradeLabel} · ${getClassName(def.class, lang)}${fac ? ` · ${fac.name}` : ''}</div>
          <div class="usp-role">${getRoleLabel(def.role, lang)}</div>
        </div>
        <div class="usp-head-btns">
          <button type="button" class="usp-icon-btn ${showStatsPopover ? 'active' : ''}" data-action="toggle-unit-stats-pop" title="${ui.statsPopoverTitle}" aria-label="${ui.statsPopoverTitle}">i</button>
          <button type="button" class="usp-icon-btn ${unit.locked ? 'locked' : ''}" data-action="lock-unit" title="${unit.locked ? ui.lockedBtn : ui.lockBtn}" aria-label="${unit.locked ? ui.lockedBtn : ui.lockBtn}">
            <img class="pixel-img" src="./assets/ui/icons/${unit.locked ? 'lock_closed' : 'lock_open'}.png" alt="" width="14" height="14" />
          </button>
          ${
            pendingImp
              ? ''
              : `<button type="button" class="usp-icon-btn close" data-action="close-unit-panel" title="${ui.close}" aria-label="${ui.close}">✕</button>`
          }
        </div>
      </div>

      ${
        showStatsPopover
          ? `
        <div class="usp-stats-popover" role="region" aria-label="${ui.statsPopoverTitle}">
          <div class="usp-pop-title">${ui.statsPopoverTitle}</div>
          <div class="usp-pop-grid">
            <span>♥ ${ui.statHpShort}: <strong>${Math.round(unit.hp)}/${stats.maxHp}</strong></span>
            <span>⚔ ${ui.statAtkShort}: <strong>${stats.atk}</strong></span>
            <span>» ${ui.statSpdShort}: <strong>${stats.atkSpeed.toFixed(2)}/s</strong></span>
            <span>◎ ${ui.statRangeShort}: <strong>${stats.range}</strong></span>
            <span>✦ CRIT: <strong>${Math.round(stats.crit * 100)}%</strong></span>
            <span>↗ MULT: <strong>ATK x${(1 + (unit.absorbLv - 1) * 0.16).toFixed(2)}</strong></span>
          </div>
          <div class="usp-promo-row">
            ${
              promoGoal === 0
                ? `<span class="usp-max-tag">${ui.maxTierLabel}</span>`
                : `<span>XP ${unit.promoXp}/${promoGoal}</span> · <span>→ ${promoNames || ui.maxTierLabel}</span>`
            }
          </div>
        </div>
      `
          : `
        <div class="usp-quick-stats">
          <span>♥ ${stats.maxHp}</span>
          <span>⚔ ${stats.atk}</span>
          <span>» ${stats.atkSpeed.toFixed(2)}</span>
          <span class="usp-xp-chip">${promoGoal === 0 ? 'MAX' : `XP ${unit.promoXp}/${promoGoal}`}</span>
        </div>
      `
      }

      ${
        pendingImp
          ? `<div class="usp-pick-hint">${ui.imprintPickSlotHint}</div>`
          : ''
      }

      <div class="usp-mid-layout">
        <div class="usp-imprint-col">
          <div class="usp-sec-label">${ui.imprintSlotsHeader} (${unit.imprints.length}/${maxSlots})</div>
          <div class="usp-imprint-list">
            ${Array.from({ length: 5 }, (_, slotIdx) => {
              const unlocked = slotIdx < maxSlots;
              const impId = unlocked ? unit.imprints[slotIdx] : undefined;
              const impDef = impId ? IMPRINTS_BY_ID[impId] : null;
              const impText = impId ? getImprintText(impId, lang) : null;
              const reqTier = slotIdx < 2 ? 3 : 5;

              if (!unlocked) {
                return `
                  <div class="usp-slot locked" title="${ui.imprintSlotLocked(reqTier)}">
                    <img class="pixel-img usp-slot-lock" src="./assets/ui/icons/lock_closed.png" alt="Locked" width="14" height="14" />
                    <span class="usp-slot-text muted">${ui.imprintSlotLocked(reqTier)}</span>
                  </div>
                `;
              }

              if (impDef && impText) {
                return `
                  <div class="usp-slot filled imp-${impDef.tier} ${pendingImp ? 'swap-ready' : ''}" title="${impText.name}: ${impText.desc}">
                    <img class="pixel-img" src="./assets/ui/imprints/${impDef.id}.png" alt="${impText.name}" width="22" height="22" onerror="this.style.display='none'" />
                    <div class="usp-slot-info">
                      <div class="usp-slot-name">${impText.name}</div>
                      <div class="usp-slot-sub">[${getImprintRarityLabel(impDef.tier, lang)}]</div>
                    </div>
                    ${
                      pendingImp
                        ? `<button type="button" class="usp-slot-act swap" data-action="resolve-imprint" data-mode="replace" data-slot="${slotIdx}" title="${ui.imprintSwapBtn}">⇄</button>`
                        : ''
                    }
                  </div>
                `;
              }

              const showGraftHere = Boolean(pendingImp && pendingImp.canGraft && slotIdx === unit.imprints.length);
              return `
                <div class="usp-slot empty ${showGraftHere ? 'graft-ready' : ''}">
                  <span class="usp-slot-dash">+</span>
                  <span class="usp-slot-text muted">${ui.imprintSlotEmpty}</span>
                  ${
                    showGraftHere
                      ? `<button type="button" class="usp-slot-act equip" data-action="resolve-imprint" data-mode="graft" title="${ui.imprintAttachBtn}">✓</button>`
                      : ''
                  }
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="usp-awake-rail" aria-label="Awakening Tabs">
          ${romans
            .map((rom, idx) => {
              const reached = unit.awakenings.length > idx;
              const active = safeTab === idx;
              return `
                <button
                  type="button"
                  class="usp-awake-tab ${active ? 'active' : ''} ${reached ? 'unlocked' : ''}"
                  data-action="select-awake-tab"
                  data-tab="${idx}"
                  title="${ui.awakeningTabTitle(rom)} (Lv.${AWAKENING_THRESHOLDS[idx]})"
                >
                  <img class="pixel-img" src="./assets/ui/icons/awake_crest_${idx + 1}.png" alt="" width="14" height="14" />
                  <span>${rom}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="usp-awake-detail">
        ${
          !dormantUnlocked
            ? `<span>${romans[safeTab]} (Lv.${tabThreshold}): ${ui.awakeNeedDormant}</span>`
            : def.tier < 3
              ? `<span>${romans[safeTab]} (Lv.${tabThreshold}): ${ui.awakeNeedTier3}</span>`
              : unlockedAwakeningId
                ? (() => {
                    const aTxt = getAwakeningText(unlockedAwakeningId, lang);
                    return `<strong>✦ ${romans[safeTab]} · ${aTxt.name}:</strong> ${aTxt.desc}`;
                  })()
                : `<span>${romans[safeTab]}: ${ui.awakeReachLv(tabThreshold)}</span>`
        }
      </div>

      <div class="usp-skill-box">
        <div class="usp-skill-head">
          <img class="pixel-img" src="./${activeSkill.icon}" alt="${lang === 'th' ? activeSkill.nameTh : activeSkill.nameEn}" width="22" height="22" />
          <div style="min-width:0; flex:1;">
            <div class="usp-skill-name" style="color:${activeSkill.color};">${lang === 'th' ? activeSkill.nameTh : activeSkill.nameEn}</div>
            <div class="usp-skill-cd">${ui.activeSkillLabel} · ${ui.cooldownLabel(activeSkill.cooldownSec)}</div>
          </div>
        </div>
        <div class="usp-skill-desc">${lang === 'th' ? activeSkill.descTh : activeSkill.descEn}</div>
      </div>

      <div class="usp-actions">
        <button
          type="button"
          class="hold-absorb-btn"
          data-action="hold-absorb"
          ${run.phase !== 'prep' || unlockedDonors <= 0 || Boolean(pendingImp) ? 'disabled' : ''}
        >
          <span class="hold-fill"></span>
          <span class="hold-text">${ui.holdToAbsorbCount(unlockedDonors)}</span>
        </button>
        ${
          elixirIdx !== -1 && !pendingImp
            ? `<button type="button" class="usp-elixir-btn" data-action="use-elixir-on-unit" ${run.phase !== 'prep' ? 'disabled' : ''}>🧪 +Lv</button>`
            : ''
        }
      </div>
    </aside>
  `;
}

export function renderFloatingImprintBanner(run: RunState, lang: Language): string {
  const pending = run.pendingImprint;
  if (!pending) return '';
  const ui = getUiStrings(lang);
  const imp = IMPRINTS_BY_ID[pending.imprintId];
  const impText = getImprintText(pending.imprintId, lang);
  const impRar = imp ? getImprintRarityLabel(imp.tier, lang) : '';

  return `
    <div class="imprint-float-banner" role="dialog" aria-modal="false" aria-label="${ui.imprintFoundBanner}">
      <div class="ifb-badge">${ui.imprintFoundBanner}</div>
      <div class="ifb-card">
        <img class="pixel-img" src="./assets/ui/imprints/${pending.imprintId}.png" alt="${impText.name}" width="34" height="34" onerror="this.style.display='none'" />
        <div class="ifb-copy">
          <div class="ifb-title">${impText.name} <span class="ifb-rar">[${impRar}]</span></div>
          <div class="ifb-desc">${impText.desc}</div>
        </div>
      </div>
      <div class="ifb-actions">
        <button type="button" class="ifb-btn convert" data-action="resolve-imprint" data-mode="convert">
          ${ui.imprintConvertLvBtn(pending.convertBonusLv)}
        </button>
        <button type="button" class="ifb-btn cancel" data-action="resolve-imprint" data-mode="cancel">
          ${ui.imprintCancelBtn}
        </button>
      </div>
      <div class="ifb-subhint">${ui.imprintPickSlotHint}</div>
    </div>
  `;
}
