import { getMetaNodeText, getUiStrings } from '../data/i18n';
import { META_TREE, META_TREE_LAYOUT } from '../data/metaTree';
import { Language, MetaSaveV1, RosterCatalog, RunState } from '../types/game';

export interface AchievementDef {
  id: string;
  titleTh: string;
  titleEn: string;
  descTh: string;
  descEn: string;
  icon: string;
  unlocked: boolean;
}

export function evaluateAchievements(
  meta: MetaSaveV1,
  run: RunState | null,
  _catalog: RosterCatalog
): AchievementDef[] {
  const totalUpgrades = Object.values(meta.upgrades).reduce((a, b) => a + b, 0);
  const bestWave = Math.max(0, ...Object.values(meta.bestWaveByStage), run?.wave ?? 0);

  return [
    {
      id: 'ach_first_wave',
      titleTh: 'ก้าวแรกสู่สนามรบ',
      titleEn: 'First Engagement',
      descTh: 'เอาชนะเวฟที่ 5 (ด่านพิพากษา) สำเร็จ',
      descEn: 'Clear Wave 5 (Judgment Wave) in any stage.',
      icon: 'assets/ui/icons/btn_swords.png',
      unlocked: bestWave >= 5
    },
    {
      id: 'ach_deep_cave',
      titleTh: 'ผู้พิชิตป่าเปิด',
      titleEn: 'Forest Conqueror',
      descTh: 'ปลดล็อกด่านถ้ำลึกคริสตัล (ผ่านป่าเปิด)',
      descEn: 'Unlock Deep Crystal Cave by clearing Open Forest.',
      icon: 'assets/ui/icons/btn_stage_scroll.png',
      unlocked: meta.unlockedStages.includes('deep_cave')
    },
    {
      id: 'ach_wasteland',
      titleTh: 'ผู้พิชิตถ้ำลึก',
      titleEn: 'Cave Delver',
      descTh: 'ปลดล็อกด่านดินแดนรกร้าง',
      descEn: 'Unlock Scorched Wasteland stage.',
      icon: 'assets/ui/icons/hud_boss.png',
      unlocked: meta.unlockedStages.includes('wasteland')
    },
    {
      id: 'ach_endless_king',
      titleTh: 'ราชาไร้พ่าย',
      titleEn: 'Endless Conqueror',
      descTh: 'เข้าถึงเวฟที่ 20+ ในแคมเปญ',
      descEn: 'Clear Wave 20 in Campaign mode.',
      icon: 'assets/ui/icons/btn_trophy.png',
      unlocked: bestWave >= 20
    },
    {
      id: 'ach_dormant_awake',
      titleTh: 'ปลุกพลังแฝง',
      titleEn: 'Dormant Awoken',
      descTh: 'อัปเกรดโหนดพลังแฝงในผังอัปเกรด',
      descEn: 'Unlock the Dormant Power node in the Upgrade Tree.',
      icon: 'assets/ui/icons/hud_essence.png',
      unlocked: (meta.upgrades.dormant_power ?? 0) > 0
    },
    {
      id: 'ach_meta_architect',
      titleTh: 'นักรบแห่งสล็อต',
      titleEn: 'Master Architect',
      descTh: 'อัปเกรดผังออริจิไนต์รวม 10 ระดับ',
      descEn: 'Reach 10 total ranks across the Upgrade Tree.',
      icon: 'assets/ui/icons/btn_tree.png',
      unlocked: totalUpgrades >= 10
    },
    {
      id: 'ach_veteran_runs',
      titleTh: 'นักรบผู้ช่ำชอง',
      titleEn: 'Seasoned Commander',
      descTh: 'ออกรบครบ 3 รอบขึ้นไปในทุกด่าน',
      descEn: 'Complete at least 3 runs across any stage.',
      icon: 'assets/ui/icons/btn_book.png',
      unlocked: meta.totalRuns >= 3
    },
    {
      id: 'ach_first_victory',
      titleTh: 'ผู้พิชิตชัยชนะ',
      titleEn: 'First Victory',
      descTh: 'เคลียร์แคมเปญคว้าชัยชนะครบ 1 ครั้ง',
      descEn: 'Win a full Campaign run for the first time.',
      icon: 'assets/ui/icons/btn_anvil.png',
      unlocked: meta.totalWins >= 1
    }
  ];
}

export function renderTitleScreenModal(
  meta: MetaSaveV1,
  run: RunState | null,
  lang: Language
): string {
  const ui = getUiStrings(lang);
  const canContinue = Boolean(run && (run.phase === 'prep' || run.phase === 'combat'));

  return `
    <div class="title-screen-overlay" role="dialog" aria-modal="true" aria-label="Slotbound Title Screen">
      <img class="pixel-img title-bg-img" src="./assets/ui/title_bg.png" alt="" aria-hidden="true" />
      <div class="title-vignette"></div>

      <div class="title-top-bar">
        <span class="stat-chip gold">${lang === 'th' ? `ออริจิไนต์: ${meta.originite}` : `ORIGINITE: ${meta.originite}`}</span>
        <button type="button" class="top-btn" data-action="toggle-lang" aria-label="Switch language TH or EN">${lang === 'th' ? 'TH' : 'EN'}</button>
      </div>

      <div class="title-center-card">
        <div class="title-emblem">
          <div class="title-logo-text">SLOTBOUND</div>
          <div class="title-sub-pixel">PIXEL EDITION</div>
          <div class="title-tagline">${ui.titleTagline}</div>
        </div>

        <div class="title-primary-stack">
          ${
            canContinue
              ? `<button type="button" class="title-btn primary" data-action="close-modal">▶ ${ui.continueRun}</button>`
              : ''
          }
          <button type="button" class="title-btn ${canContinue ? 'secondary' : 'primary'}" data-action="open-hub">
            <img class="pixel-img" src="./assets/ui/icons/btn_play.png" alt="" width="20" height="20" />
            <span>${ui.playBtn}</span>
          </button>
          <button type="button" class="title-btn secondary" data-action="open-settings">
            <img class="pixel-img" src="./assets/ui/icons/btn_settings.png" alt="" width="18" height="18" />
            <span>${ui.optionBtn}</span>
          </button>
        </div>

        <div class="title-bottom-dock">
          <button type="button" class="title-dock-btn" data-action="open-meta">
            <img class="pixel-img" src="./assets/ui/icons/btn_tree.png" alt="" width="22" height="22" />
            <span>${ui.upgradeNav}</span>
          </button>
          <button type="button" class="title-dock-btn" data-action="open-book">
            <img class="pixel-img" src="./assets/ui/icons/btn_book.png" alt="" width="22" height="22" />
            <span>${ui.collectionNav}</span>
          </button>
          <button type="button" class="title-dock-btn" data-action="open-achievements">
            <img class="pixel-img" src="./assets/ui/icons/btn_trophy.png" alt="" width="22" height="22" />
            <span>${ui.achievementsNav}</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderRadialMetaTreeModal(
  meta: MetaSaveV1,
  lang: Language,
  focusedNodeId: string
): string {
  const ui = getUiStrings(lang);
  const focusNode = META_TREE.find((n) => n.id === focusedNodeId) ?? META_TREE[0];
  const fText = getMetaNodeText(focusNode.id, lang);
  const fRank = meta.upgrades[focusNode.id] ?? 0;
  const fMaxed = fRank >= focusNode.maxRank;
  const fNextRank = Math.min(focusNode.maxRank, fRank + 1);
  const fReqOk = !focusNode.requires || (meta.upgrades[focusNode.requires] ?? 0) > 0;
  const fReqName = focusNode.requires ? getMetaNodeText(focusNode.requires, lang).name : '';
  const fCost = focusNode.cost + fRank * 3;
  const fCanBuy = fReqOk && !fMaxed && meta.originite >= fCost;
  const fLayout = META_TREE_LAYOUT[focusNode.id];

  const linesSvg = META_TREE.map((node) => {
    const pos = META_TREE_LAYOUT[node.id];
    if (!pos) return '';
    const parentPos = node.requires ? META_TREE_LAYOUT[node.requires] : { x: 50, y: 50 };
    if (!parentPos) return '';
    const unlocked = (meta.upgrades[node.id] ?? 0) > 0;
    const reqOk = !node.requires || (meta.upgrades[node.requires] ?? 0) > 0;
    const stroke = unlocked ? '#fde047' : reqOk ? '#6ee7b7' : '#3a344c';
    return `<line x1="${parentPos.x}" y1="${parentPos.y}" x2="${pos.x}" y2="${pos.y}" stroke="${stroke}" stroke-width="${unlocked ? '1.3' : '0.9'}" stroke-dasharray="${reqOk ? '' : '2,2'}" />`;
  }).join('');

  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${ui.upgradeTreeTitle}">
      <div class="modal-box tree-modal">
        <div class="modal-header">
          <h2 class="modal-title">${ui.upgradeTreeTitle}</h2>
          <div class="top-group">
            <span class="stat-chip gold">${lang === 'th' ? `ออริจิไนต์: ${meta.originite}` : `ORIGINITE: ${meta.originite}`}</span>
            <button type="button" data-action="close-modal">${ui.close}</button>
          </div>
        </div>

        <div class="radial-tree-layout">
          <div class="radial-canvas" role="group" aria-label="Skill Tree Constellation">
            <svg class="radial-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              ${linesSvg}
            </svg>
            <div class="radial-hub" title="Origin Core">
              <img class="pixel-img" src="./assets/ui/icons/awake_crest_3.png" alt="Origin Core" width="24" height="24" />
            </div>
            ${META_TREE.map((node) => {
              const pos = META_TREE_LAYOUT[node.id] ?? { x: 50, y: 50, branch: 'supply', icon: 'assets/ui/icons/btn_tree.png' };
              const rank = meta.upgrades[node.id] ?? 0;
              const maxed = rank >= node.maxRank;
              const reqOk = !node.requires || (meta.upgrades[node.requires] ?? 0) > 0;
              const selected = focusNode.id === node.id;
              const nText = getMetaNodeText(node.id, lang);
              return `
                <button
                  type="button"
                  class="radial-node branch-${pos.branch} ${rank > 0 ? 'owned' : reqOk ? 'avail' : 'locked'} ${maxed ? 'maxed' : ''} ${selected ? 'selected' : ''}"
                  style="left:${pos.x}%; top:${pos.y}%;"
                  data-action="select-meta-node"
                  data-id="${node.id}"
                  title="${nText.name} (${rank}/${node.maxRank})"
                >
                  <img class="pixel-img" src="./${pos.icon}" alt="${nText.name}" width="20" height="20" />
                  <span class="rn-badge">${rank}/${node.maxRank}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="tree-inspector-card">
            <div class="tic-top">
              <img class="pixel-img" src="./${fLayout?.icon ?? 'assets/ui/icons/btn_tree.png'}" alt="${fText.name}" width="32" height="32" />
              <div>
                <div class="tic-name">${fText.name}</div>
                <div class="tic-rank">${rankLabel(fLayout?.branch ?? 'supply', ui)} · ${fRank}/${focusNode.maxRank}</div>
              </div>
            </div>
            <div class="tic-desc">${fText.desc}</div>
            <div class="tic-compare">
              <span>${fMaxed ? `Lv.${fRank} MAX` : ui.upgradeBeforeAfter(`Lv.${fRank}`, `Lv.${fNextRank}`)}</span>
            </div>
            ${
              !fReqOk
                ? `<div class="tic-req">${ui.requiresPrefix}: ${fReqName}</div>`
                : ''
            }
            <button
              type="button"
              class="tic-buy-btn"
              data-action="buy-meta"
              data-id="${focusNode.id}"
              ${!fCanBuy ? 'disabled' : ''}
            >
              ${fMaxed ? ui.maxedLabel : `${ui.costOriginite(fCost)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function rankLabel(branch: 'supply' | 'combat' | 'slot' | 'awakening', ui: ReturnType<typeof getUiStrings>): string {
  switch (branch) {
    case 'combat':
      return ui.branchCombat;
    case 'slot':
      return ui.branchSlot;
    case 'awakening':
      return ui.branchAwakening;
    default:
      return ui.branchSupply;
  }
}

export function renderAchievementsModal(
  meta: MetaSaveV1,
  run: RunState | null,
  catalog: RosterCatalog,
  lang: Language
): string {
  const ui = getUiStrings(lang);
  const list = evaluateAchievements(meta, run, catalog);
  const doneCount = list.filter((a) => a.unlocked).length;

  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${ui.achievementsTitle}">
      <div class="modal-box">
        <div class="modal-header">
          <h2 class="modal-title">${ui.achievementsTitle} (${ui.achievementsProgress(doneCount, list.length)})</h2>
          <button type="button" data-action="close-modal">${ui.close}</button>
        </div>
        <div class="choice-grid">
          ${list
            .map(
              (a) => `
            <div class="ach-card ${a.unlocked ? 'unlocked' : 'locked'}">
              <img class="pixel-img" src="./${a.icon}" alt="" width="28" height="28" />
              <div class="ach-copy">
                <div class="ach-title">${lang === 'th' ? a.titleTh : a.titleEn}</div>
                <div class="ach-desc">${lang === 'th' ? a.descTh : a.descEn}</div>
              </div>
              <span class="ach-status">${a.unlocked ? '✓' : '<img class="pixel-img" src="./assets/ui/icons/lock_closed.png" alt="Locked" width="16" height="16" />'}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}
