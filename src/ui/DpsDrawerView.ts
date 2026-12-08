import { getGradeLabel, getUiStrings } from '../data/i18n';
import { getRarityDisplay } from '../data/rarities';
import { Language, RosterCatalog, RunState, WaveUnitStatEntry } from '../types/game';

export type DpsMetricTab = 'dmg' | 'taken' | 'heal' | 'kills';

export function formatElapsedTime(sec: number): string {
  const clean = Math.max(0, Math.floor(sec));
  const mins = Math.floor(clean / 60);
  const rem = clean % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function buildLiveDpsEntries(run: RunState, catalog: RosterCatalog): WaveUnitStatEntry[] {
  if (run.phase === 'combat' && run.units.some((u) => u.damageDealt > 0 || u.damageTaken > 0)) {
    return run.units.map((u) => {
      const def = catalog.alliesById[u.defId];
      return {
        uid: u.uid,
        defId: u.defId,
        name: def?.name ?? u.defId,
        tier: def?.tier ?? 1,
        grade: def?.grade ?? 'normal',
        portrait: def?.assets.portrait ?? '',
        damageDealt: Math.round(u.damageDealt),
        damageTaken: Math.round(u.damageTaken),
        healingDone: Math.round(u.healingDone),
        kills: u.killCount
      };
    });
  }
  return run.lastWaveStats;
}

export function renderDpsDrawer(
  run: RunState,
  catalog: RosterCatalog,
  lang: Language,
  activeTab: DpsMetricTab
): string {
  const ui = getUiStrings(lang);
  const entries = buildLiveDpsEntries(run, catalog);
  const metricOf = (e: WaveUnitStatEntry): number => {
    switch (activeTab) {
      case 'taken':
        return e.damageTaken;
      case 'heal':
        return e.healingDone;
      case 'kills':
        return e.kills;
      default:
        return e.damageDealt;
    }
  };
  const sorted = [...entries].sort((a, b) => metricOf(b) - metricOf(a)).slice(0, 8);
  const maxVal = Math.max(1, sorted[0] ? metricOf(sorted[0]) : 1);

  return `
    <aside class="dps-drawer" role="region" aria-label="${ui.dpsHeader}">
      <div class="dps-header">
        <span>${ui.dpsHeader}</span>
        <button type="button" class="dps-close" data-action="toggle-dps" aria-label="${ui.close}">✕</button>
      </div>
      <div class="dps-tabs" role="tablist">
        <button type="button" class="dps-tab ${activeTab === 'dmg' ? 'active' : ''}" data-action="set-dps-tab" data-tab="dmg">⚔ ${ui.dpsTabDmg}</button>
        <button type="button" class="dps-tab ${activeTab === 'taken' ? 'active' : ''}" data-action="set-dps-tab" data-tab="taken">🛡 ${ui.dpsTabTaken}</button>
        <button type="button" class="dps-tab ${activeTab === 'heal' ? 'active' : ''}" data-action="set-dps-tab" data-tab="heal">✚ ${ui.dpsTabHeal}</button>
        <button type="button" class="dps-tab ${activeTab === 'kills' ? 'active' : ''}" data-action="set-dps-tab" data-tab="kills">💀 ${ui.dpsTabKills}</button>
      </div>
      <div class="dps-list">
        ${
          sorted.length === 0
            ? `<div class="dps-empty">${ui.dpsEmpty}</div>`
            : sorted
                .map((e) => {
                  const val = metricOf(e);
                  const pct = Math.min(100, Math.round((val / maxVal) * 100));
                  const rar = getRarityDisplay(e.grade, e.tier);
                  return `
                    <div class="dps-row">
                      <img class="pixel-img dps-port" src="./${e.portrait}" alt="${e.name}" width="22" height="22" style="border-color:${rar.cssColor};" />
                      <div class="dps-bar-col">
                        <div class="dps-row-top">
                          <span class="dps-uname" style="color:${rar.cssColor};">${e.name}</span>
                          <span class="dps-val">${val}</span>
                        </div>
                        <div class="dps-bar-track">
                          <div class="dps-bar-fill ${activeTab}" style="width:${pct}%;"></div>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    </aside>
  `;
}

export function renderBestUnitShowcase(
  run: RunState,
  catalog: RosterCatalog,
  lang: Language,
  bestWave = 0
): string {
  const ui = getUiStrings(lang);
  const candidates = buildLiveDpsEntries(run, catalog);
  const sorted = [...candidates].sort((a, b) => b.damageDealt - a.damageDealt);
  const mvp = sorted[0];

  let mvpName = '';
  let mvpPortrait = '';
  let mvpRarityColor = '#fde047';
  let mvpGradeLabel = '';
  let mvpLv = 1;
  let mvpDmg = 0;

  if (mvp) {
    const liveMatch = run.units.find((u) => u.uid === mvp.uid);
    mvpName = mvp.name;
    mvpPortrait = mvp.portrait;
    mvpRarityColor = getRarityDisplay(mvp.grade, mvp.tier).cssColor;
    mvpGradeLabel = getGradeLabel(mvp.grade, mvp.tier, lang);
    mvpLv = liveMatch?.absorbLv ?? 1;
    mvpDmg = mvp.damageDealt;
  } else if (run.units[0]) {
    const u = run.units[0];
    const def = catalog.alliesById[u.defId];
    if (def) {
      mvpName = def.name;
      mvpPortrait = def.assets.portrait;
      mvpRarityColor = getRarityDisplay(def.grade, def.tier).cssColor;
      mvpGradeLabel = getGradeLabel(def.grade, def.tier, lang);
      mvpLv = u.absorbLv;
      mvpDmg = Math.round(u.damageDealt);
    }
  }

  if (!mvpName) return '';

  return `
    <div class="best-unit-card">
      <div class="buc-label">${ui.bestUnitTitle}</div>
      <div class="buc-body">
        <img class="pixel-img buc-port" src="./${mvpPortrait}" alt="${mvpName}" width="42" height="42" style="border-color:${mvpRarityColor};" />
        <div class="buc-info">
          <div class="buc-name" style="color:${mvpRarityColor};">${mvpName}</div>
          <div class="buc-sub">${mvpGradeLabel} · Lv.${mvpLv} · ⚔ ${mvpDmg}</div>
        </div>
        <div class="buc-time">
          <div>${ui.totalTimeLabel}: <strong>${formatElapsedTime(run.runElapsedSec)}</strong></div>
          ${bestWave > 0 ? `<div class="buc-best-w">${ui.bestWaveLabel(bestWave)}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}
