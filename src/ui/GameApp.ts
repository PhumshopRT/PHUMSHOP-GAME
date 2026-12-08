import { SoundEngine } from '../audio/SoundEngine';
import { CORES_BY_ID } from '../data/cores';
import { FACTIONS } from '../data/factions';
import { getRosterCatalog } from '../data/fallbackRoster';
import {
  getClassName,
  getCoreText,
  getDifficultyLabel,
  getFactionText,
  getGradeLabel,
  getItemText,
  getRoleLabel,
  getStageText,
  getUiStrings,
  localizeReason
} from '../data/i18n';
import { IMPRINTS_BY_ID } from '../data/imprints';
import { ITEMS_BY_ID } from '../data/items';
import { getImprintSlotsForTier, hasPendingChoice } from '../data/progression';
import { getRarityDisplay, RARITY_BY_TIER, RARITY_TIER_ORDER } from '../data/rarities';
import { STAGES, STAGES_BY_ID } from '../data/stages';
import { resolveAvailableStageMaps, resolveSlotIconUrls } from '../game/AssetLoader';
import { BattleScene } from '../game/BattleScene';
import { createBattleGame } from '../game/createPhaserGame';
import {
  absorbSingleUnit,
  computeFactionSynergies,
  computeUnitStats,
  holdToAbsorbUnlocked,
  resolveAwakeningDecision,
  resolveImprintDecision,
  resolvePromotionDecision
} from '../systems/ArmySystem';
import { createWaveRuntime, isJudgmentOrBossWave } from '../systems/CombatSim';
import {
  buyMetaUpgrade,
  buyShopOffer,
  completeWaveVictory,
  createNewRun,
  finishRunDefeat,
  prepareUnitsForCombat,
  rerollShop,
  selectCoreChoice,
  useInventoryItem
} from '../systems/RunManager';
import { loadMetaSave, resetMetaSave, writeMetaSave } from '../systems/SaveSystem';
import {
  ALL_SYMBOLS,
  canSpin,
  computeSummonOdds,
  executeSpin,
  getSpinCost,
  nudgeColumn,
  rerollCoreDraft
} from '../systems/SlotEngine';
import {
  ClassId,
  Difficulty,
  Language,
  MetaSaveV1,
  RosterCatalog,
  RunState,
  SlotSymbol,
  StageId,
  SummonedUnitInfo
} from '../types/game';

import {
  DpsMetricTab,
  renderBestUnitShowcase,
  renderDpsDrawer
} from './DpsDrawerView';
import {
  getUpcomingWaveFoes,
  renderAwakeningScrolls,
  renderCoreDraftScrolls,
  renderPromotionScrolls
} from './ScrollChoiceView';
import {
  renderAchievementsModal,
  renderRadialMetaTreeModal,
  renderTitleScreenModal
} from './TitleHubView';
import {
  renderFloatingImprintBanner,
  renderLeftUnitPanel,
  updateHoverTipDom
} from './UnitPanelView';

type ActiveModal =
  | 'none'
  | 'title'
  | 'hub'
  | 'meta'
  | 'achievements'
  | 'settings'
  | 'ban'
  | 'book'
  | 'synergy'
  | 'unit'
  | 'result';

type StageView = 'battle' | 'shop';

const MANUAL_COLOR_CLASS: Partial<Record<ClassId, string>> = {
  warrior: 'crimson',
  archer: 'green',
  spearman: 'blue',
  mage: 'purple',
  cavalry: 'gold',
  duelist: 'purple'
};

export class GameApp {
  private root: HTMLElement;
  private catalog: RosterCatalog = getRosterCatalog();
  private sound = new SoundEngine();
  private meta: MetaSaveV1;
  private run: RunState | null = null;
  private scene: BattleScene | null = null;
  private slotIcons: Record<ClassId, string> = {} as Record<ClassId, string>;

  private selectedStage: StageId = 'wasteland';
  private selectedDifficulty: Difficulty = 'normal';
  private selectedMode: 'campaign' | 'endless' = 'campaign';
  private activeModal: ActiveModal = 'title';
  private returnModal: ActiveModal = 'none';
  private stageView: StageView = 'battle';
  private selectedBookClass: ClassId = 'warrior';
  private leftUnitPanelOpen = false;
  private unitAwakeTab = 0;
  private unitStatsPopOpen = false;
  private dpsDrawerOpen = false;
  private dpsTab: DpsMetricTab = 'dmg';
  private focusedMetaNodeId = 'starting_gold';
  private showWaveFoes = false;
  private showRarityPop = false;
  private selectedShopOfferId: string | null = null;
  private shopReacting = false;
  private shopReactTimer: number | null = null;
  private inspectedDockTip: {
    title: string;
    body: string;
    itemIdx?: number;
    canUse?: boolean;
  } | null = null;
  private isSpinning = false;
  private spinningCols: [boolean, boolean, boolean] = [false, false, false];
  private landedCols: [boolean, boolean, boolean] = [false, false, false];
  private displayGrid: SlotSymbol[] | null = null;
  private spinRollTimer: number | null = null;
  private autoWaveTimer: number | null = null;
  private toastText = '';
  private toastTimer: number | null = null;
  private summonBanner: {
    name: string;
    portrait: string;
    rarityLabel: string;
    rarityColor: string;
    chancePct: number;
    tier: number;
  } | null = null;
  private summonBannerTimer: number | null = null;
  private mountEl: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    const uiAssetUrl = (relPath: string) =>
      `url("${new URL(`./assets/ui/${relPath}`, document.baseURI).href}")`;
    this.root.style.setProperty('--frame-parchment', uiAssetUrl('frames/frame_parchment.png'));
    this.root.style.setProperty('--frame-slate', uiAssetUrl('frames/frame_slate_panel.png'));
    this.root.style.setProperty('--frame-cabinet', uiAssetUrl('frames/frame_cabinet.png'));
    this.root.style.setProperty('--frame-scroll', uiAssetUrl('frames/frame_scroll_card.png'));
    this.root.style.setProperty('--shop-merchant-sheet', uiAssetUrl('skeleton_merchant_sheet.png'));
    const loaded = loadMetaSave();
    this.meta = loaded.save;
    document.documentElement.lang = this.lang;
    this.sound.applySettings(this.meta.settings);
    this.sound.startMusicLoop();
    if (loaded.recoveredFromBackup) {
      this.showToast(getUiStrings(this.lang).toastRecovered);
    }
  }

  private get lang(): Language {
    return this.meta.settings.language ?? 'th';
  }

  public async start(): Promise<void> {
    const [icons] = await Promise.all([
      resolveSlotIconUrls(this.catalog),
      resolveAvailableStageMaps()
    ]);
    this.slotIcons = icons;
    this.run = createNewRun(this.selectedStage, 'normal', this.meta, this.catalog);
    this.activeModal = 'title';
    this.render();
    this.initPhaser();
    this.bindGlobalKeys();
  }

  private initPhaser(): void {
    const mount = this.root.querySelector<HTMLElement>('#battle-canvas-mount');
    if (!mount) return;
    this.mountEl = mount;
    const { scene } = createBattleGame(mount, {
      catalog: this.catalog,
      sound: this.sound,
      getRun: () => this.run,
      getMeta: () => this.meta,
      onSelectUnit: (uid, openDetails = false) => {
        if (!this.run) return;
        this.run.selectedUnitUid = uid;
        if (uid && openDetails && !hasPendingChoice(this.run)) {
          this.leftUnitPanelOpen = true;
          this.unitStatsPopOpen = false;
          this.activeModal = 'none';
        } else if (!uid) {
          this.leftUnitPanelOpen = false;
          this.unitStatsPopOpen = false;
          if (this.activeModal === 'unit') {
            this.activeModal = 'none';
          }
        }
        this.sound.playUiClick();
        this.render();
      },
      onHoverUnit: (uid, pctX = 50, pctY = 50) => {
        const tipEl = this.root.querySelector<HTMLElement>('#unit-hover-tip');
        updateHoverTipDom(
          tipEl,
          uid,
          pctX,
          pctY,
          this.run,
          this.meta,
          this.catalog,
          this.lang
        );
      },
      onMoveUnit: (uid, x, y) => {
        if (!this.run) return;
        const u = this.run.units.find((xUnit) => xUnit.uid === uid);
        if (u) {
          u.x = x;
          u.y = y;
          u.homeX = x;
          u.homeY = y;
        }
        this.render();
      },
      onAbsorbUnit: (recipientUid, donorUid) => {
        this.performAbsorb(recipientUid, donorUid);
      },
      onWaveEnded: (won, failReason) => {
        this.handleWaveEnded(won, failReason);
      },
      onStateTick: () => {
        this.updateTopAndInspectorFast();
      }
    });
    this.scene = scene;
  }

  private bindGlobalKeys(): void {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.activeModal !== 'none' && this.activeModal !== 'hub') {
          this.activeModal = 'none';
          this.render();
          return;
        }
        if (this.stageView === 'shop') {
          this.stageView = 'battle';
          this.render();
          return;
        }
      }
      if (this.activeModal !== 'none') return;
      if (!this.run || this.run.phase !== 'prep') return;
      if (hasPendingChoice(this.run)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        this.handleSpin();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const col = (Number(e.key) - 1) as 0 | 1 | 2;
        this.handleNudge(col, e.shiftKey ? -1 : 1);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        this.handleStartWave();
      } else if (e.key.toLowerCase() === 'a') {
        this.toggleAbsorbMode();
      } else if (e.key.toLowerCase() === 'l') {
        this.toggleSelectedLock();
      } else if (e.key.toLowerCase() === 's') {
        this.toggleShopView();
      } else if (e.key.toLowerCase() === 'f') {
        this.toggleSpeed();
      }
    });
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastText = '';
      const el = this.root.querySelector('#toast-banner');
      if (el) el.remove();
    }, 2400);
  }

  private triggerSummonPresentation(summoned: SummonedUnitInfo[], isJackpot = false): void {
    if (!summoned || summoned.length === 0) return;
    let bestHigh: SummonedUnitInfo | null = null;
    for (const u of summoned) {
      this.scene?.playSummonFx(u.x, u.y, u.tier);
      if (u.tier >= 3 && (!bestHigh || u.tier > bestHigh.tier)) {
        bestHigh = u;
      }
    }
    if (bestHigh) {
      const def = this.catalog.alliesById[bestHigh.defId] ?? this.catalog.allies[0];
      const rarity = getRarityDisplay(bestHigh.grade, bestHigh.tier);
      this.summonBanner = {
        name: bestHigh.name,
        portrait: def.assets.portrait,
        rarityLabel: getGradeLabel(bestHigh.grade, bestHigh.tier, this.lang),
        rarityColor: rarity.cssColor,
        chancePct: bestHigh.chancePct,
        tier: bestHigh.tier
      };
      if (bestHigh.tier >= 5 || isJackpot) {
        this.sound.playJackpot();
      } else {
        this.sound.playPromote();
      }
      if (this.summonBannerTimer !== null) window.clearTimeout(this.summonBannerTimer);
      this.summonBannerTimer = window.setTimeout(() => {
        this.summonBanner = null;
        const el = this.root.querySelector('#summon-banner');
        if (el) el.remove();
      }, 3200);
    }
  }

  private startNewRunFromHub(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    if (this.autoWaveTimer !== null) {
      window.clearTimeout(this.autoWaveTimer);
      this.autoWaveTimer = null;
    }
    this.run = createNewRun(this.selectedStage, this.selectedDifficulty, this.meta, this.catalog);
    const campaignCleared = Object.values(this.meta.bestWaveByStage).some((w) => w >= 20);
    if (this.selectedMode === 'endless' && campaignCleared) {
      this.run.endlessMode = true;
    }
    this.activeModal = 'none';
    this.returnModal = 'none';
    this.stageView = 'battle';
    this.leftUnitPanelOpen = false;
    this.unitStatsPopOpen = false;
    this.dpsDrawerOpen = false;
    this.showWaveFoes = false;
    this.showRarityPop = false;
    this.selectedShopOfferId = this.run.shopOffers.find((o) => !o.purchased)?.offerId ?? null;
    this.inspectedDockTip = null;
    this.shopReacting = false;
    this.scene?.setWaveRuntime(null);
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleSpin(): void {
    if (!this.run || this.isSpinning) return;
    this.sound.unlock();
    const ui = getUiStrings(this.lang);
    const check = canSpin(this.run);
    if (!check.ok) {
      this.showToast(localizeReason(check.reason ?? ui.toastCannotSpin, this.lang));
      return;
    }

    const prevGrid = [...this.run.slotGrid];
    const outcome = executeSpin(
      this.run,
      this.meta,
      this.catalog,
      Object.keys(IMPRINTS_BY_ID)
    );

    if (!outcome) {
      this.isSpinning = false;
      this.render();
      return;
    }

    this.isSpinning = true;
    this.spinningCols = [true, true, true];
    this.landedCols = [false, false, false];
    this.displayGrid = prevGrid;
    this.render();

    if (this.spinRollTimer !== null) {
      window.clearInterval(this.spinRollTimer);
    }

    this.spinRollTimer = window.setInterval(() => {
      if (!this.displayGrid) return;
      for (let i = 0; i < 9; i++) {
        const col = i % 3;
        if (this.spinningCols[col]) {
          this.displayGrid[i] = ALL_SYMBOLS[Math.floor(Math.random() * ALL_SYMBOLS.length)];
        }
      }
      this.updateSlotCellsFast();
    }, 55);

    const stopDelays = [220, 340, 460];
    stopDelays.forEach((delay, col) => {
      window.setTimeout(() => this.sound.playReelTick(col), col * 90);
      window.setTimeout(() => {
        if (!this.run) return;
        this.spinningCols[col] = false;
        this.landedCols[col] = true;
        if (this.displayGrid) {
          for (let row = 0; row < 3; row++) {
            const idx = row * 3 + col;
            this.displayGrid[idx] = this.run.slotGrid[idx];
          }
        }
        this.sound.playReelStop(col);

        if (col < 2) {
          this.render();
          return;
        }

        if (this.spinRollTimer !== null) {
          window.clearInterval(this.spinRollTimer);
          this.spinRollTimer = null;
        }
        this.isSpinning = false;
        this.spinningCols = [false, false, false];
        this.landedCols = [false, false, false];
        this.displayGrid = null;

        const ui = getUiStrings(this.lang);
        if (outcome.isJackpot) {
          this.sound.playJackpot();
          this.scene?.playJackpotFx();
          this.triggerSummonPresentation(outcome.summonedUnits, true);
          this.showToast(ui.toastJackpot);
        } else if (outcome.wins.length > 0) {
          this.sound.playPaylineWin(outcome.wins.length);
          this.triggerSummonPresentation(outcome.summonedUnits, false);
          const best = outcome.summonedUnits.reduce<SummonedUnitInfo | null>(
            (acc, cur) => (!acc || cur.tier > acc.tier ? cur : acc),
            null
          );
          if (best && best.tier >= 3) {
            const gLabel = getGradeLabel(best.grade, best.tier, this.lang);
            this.showToast(ui.toastPull(gLabel, best.name, best.chancePct.toFixed(2)));
          } else if (outcome.autoRerolledByBell) {
            this.showToast(ui.toastBellWin);
          }
        } else if (outcome.autoRerolledByBell) {
          this.showToast(ui.toastBellMiss);
        }
        this.render();
        this.scene?.syncFromBridge();
      }, delay);
    });
  }

  private updateSlotCellsFast(): void {
    if (!this.displayGrid) return;
    const cells = this.root.querySelectorAll<HTMLElement>('.slot-cell');
    cells.forEach((cell, idx) => {
      const sym = this.displayGrid?.[idx];
      if (!sym) return;
      const img = cell.querySelector<HTMLImageElement>('img');
      if (img) {
        img.src = this.slotIcons[sym] ?? '';
        img.alt = getClassName(sym, this.lang);
      }
    });
  }

  private handleNudge(col: 0 | 1 | 2, dir: -1 | 1): void {
    if (!this.run || this.isSpinning) return;
    this.sound.unlock();
    const ui = getUiStrings(this.lang);
    if (hasPendingChoice(this.run)) {
      this.showToast(localizeReason('RESOLVE PENDING CHOICE', this.lang));
      return;
    }
    if (this.run.nudgesLeft <= 0) {
      this.showToast(ui.toastNoNudge);
      return;
    }
    if (this.run.units.length > this.run.commandLimit) {
      this.showToast(localizeReason('UNIT CAP EXCEEDED', this.lang));
      return;
    }

    const res = nudgeColumn(
      this.run,
      col,
      dir,
      this.catalog,
      Object.keys(IMPRINTS_BY_ID),
      Math.random,
      this.meta
    );
    if (!res) return;

    this.sound.playNudge();
    if (res.isJackpot) {
      this.sound.playJackpot();
      this.scene?.playJackpotFx();
      this.triggerSummonPresentation(res.summonedUnits, true);
      this.showToast(ui.toastNudgeJackpot);
    } else if (res.newWins.length > 0) {
      this.sound.playPaylineWin(res.newWins.length);
      this.triggerSummonPresentation(res.summonedUnits, false);
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private performAbsorb(recipientUid: string, donorUid: string): void {
    if (!this.run || this.run.phase !== 'prep') return;
    const ui = getUiStrings(this.lang);
    const res = absorbSingleUnit(this.run, recipientUid, donorUid, this.meta, this.catalog);
    if (!res.ok) {
      this.showToast(localizeReason(res.reason ?? 'Cannot absorb', this.lang));
      return;
    }
    const recip = this.run.units.find((u) => u.uid === recipientUid);
    if (recip) {
      this.scene?.playAbsorbFx(recip.x, recip.y);
    }
    if (res.promoted) {
      this.sound.playPromote();
      this.showToast(ui.toastPromoted);
    } else {
      this.sound.playAbsorb();
      this.showToast(ui.toastAbsorbed(res.gainedLv));
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleHoldToAbsorb(): void {
    if (!this.run || this.run.phase !== 'prep') return;
    const ui = getUiStrings(this.lang);
    if (hasPendingChoice(this.run)) {
      this.showToast(localizeReason('RESOLVE PENDING CHOICE', this.lang));
      return;
    }
    const target =
      this.run.units.find((u) => u.uid === this.run!.selectedUnitUid) ?? this.run.units[0];
    if (!target) return;
    const count = holdToAbsorbUnlocked(this.run, target.uid, this.meta, this.catalog);
    if (count <= 0) {
      this.showToast(ui.toastNoDonors);
      return;
    }
    this.sound.playAbsorb();
    this.scene?.playAbsorbFx(target.x, target.y);
    this.showToast(
      ui.toastMassAbsorb(count, this.catalog.alliesById[target.defId]?.name ?? 'Unit')
    );
    this.render();
    this.scene?.syncFromBridge();
  }

  private toggleAbsorbMode(): void {
    if (!this.run) return;
    this.sound.playUiClick();
    this.run.absorbMode = !this.run.absorbMode;
    this.render();
    this.scene?.syncFromBridge();
  }

  private toggleSelectedLock(): void {
    if (!this.run || !this.run.selectedUnitUid) return;
    const u = this.run.units.find((x) => x.uid === this.run!.selectedUnitUid);
    if (!u) return;
    u.locked = !u.locked;
    this.sound.playUiClick();
    this.render();
    this.scene?.syncFromBridge();
  }

  private toggleSpeed(): void {
    this.meta.settings.battleSpeed = this.meta.settings.battleSpeed === 1 ? 2 : 1;
    writeMetaSave(this.meta);
    this.sound.playUiClick();
    this.render();
  }

  private toggleLanguage(): void {
    this.meta.settings.language = this.lang === 'th' ? 'en' : 'th';
    document.documentElement.lang = this.lang;
    writeMetaSave(this.meta);
    this.sound.playUiClick();
    this.render();
    this.scene?.syncFromBridge();
  }

  private toggleAutoWave(): void {
    if (!this.run) return;
    this.run.autoWave = !this.run.autoWave;
    this.sound.playUiClick();
    if (!this.run.autoWave && this.autoWaveTimer !== null) {
      window.clearTimeout(this.autoWaveTimer);
      this.autoWaveTimer = null;
    } else if (this.run.autoWave && this.run.phase === 'prep') {
      this.scheduleAutoWaveIfReady();
    }
    this.render();
  }

  private scheduleAutoWaveIfReady(): void {
    if (this.autoWaveTimer !== null) {
      window.clearTimeout(this.autoWaveTimer);
      this.autoWaveTimer = null;
    }
    if (!this.run || !this.run.autoWave || this.run.phase !== 'prep') return;
    this.autoWaveTimer = window.setTimeout(() => {
      this.autoWaveTimer = null;
      if (
        this.run &&
        this.run.autoWave &&
        this.run.phase === 'prep' &&
        this.activeModal === 'none' &&
        !this.isSpinning &&
        this.run.units.length > 0 &&
        this.run.units.length <= this.run.commandLimit &&
        !this.run.pendingCoreDraft &&
        !this.run.pendingImprint &&
        !this.run.pendingPromotion &&
        !this.run.pendingAwakening
      ) {
        this.handleStartWave();
      }
    }, 2400);
  }

  private handleStartWave(): void {
    if (this.autoWaveTimer !== null) {
      window.clearTimeout(this.autoWaveTimer);
      this.autoWaveTimer = null;
    }
    if (!this.run || this.run.phase !== 'prep') return;
    const ui = getUiStrings(this.lang);
    if (hasPendingChoice(this.run)) {
      this.showToast(localizeReason('RESOLVE PENDING CHOICE', this.lang));
      return;
    }
    if (this.run.units.length === 0) {
      this.showToast(ui.toastSummonFirst);
      return;
    }
    this.sound.unlock();
    const { isJudgment, isBoss } = isJudgmentOrBossWave(this.run);
    if (isJudgment || isBoss) {
      this.sound.playJudgmentHorn();
    } else {
      this.sound.playUiClick();
    }
    prepareUnitsForCombat(this.run, this.meta, this.catalog);
    this.stageView = 'battle';
    const runtime = createWaveRuntime(this.run, this.catalog);
    this.scene?.setWaveRuntime(runtime);
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleWaveEnded(won: boolean, failReason: string | null): void {
    if (!this.run) return;
    const ui = getUiStrings(this.lang);
    if (won) {
      const reward = completeWaveVictory(this.run, this.meta, this.catalog);
      writeMetaSave(this.meta);
      if (reward.campaignWon) {
        this.sound.playVictory();
        this.activeModal = 'result';
      } else {
        this.sound.playPaylineWin(2);
        this.showToast(ui.toastWaveClear(reward.goldBonus, reward.essenceEarned));
        this.scheduleAutoWaveIfReady();
      }
    } else {
      finishRunDefeat(this.run, this.meta, failReason ?? 'Defeat!');
      writeMetaSave(this.meta);
      this.sound.playDefeat();
      this.activeModal = 'result';
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private openModal(modal: ActiveModal): void {
    this.sound.playUiClick();
    if (
      (this.activeModal === 'title' || this.activeModal === 'hub') &&
      modal !== 'title' &&
      modal !== 'hub'
    ) {
      this.returnModal = this.activeModal;
    } else if (modal === 'title' || modal === 'hub') {
      this.returnModal = 'none';
    }
    this.activeModal = modal;
    this.render();
  }

  private toggleShopView(force?: StageView): void {
    if (!this.run) return;
    if (this.run.phase !== 'prep' && (force ?? (this.stageView === 'battle' ? 'shop' : 'battle')) === 'shop') {
      this.showToast(localizeReason('Shop only open in Prep Phase', this.lang));
      return;
    }
    this.sound.playUiClick();
    this.stageView = force ?? (this.stageView === 'shop' ? 'battle' : 'shop');
    if (this.stageView === 'shop') {
      this.selectedShopOfferId = this.run.shopOffers.find((o) => !o.purchased)?.offerId ?? this.run.shopOffers[0]?.offerId ?? null;
    }
    this.inspectedDockTip = null;
    this.render();
  }

  private triggerShopMerchantReaction(): void {
    this.shopReacting = true;
    if (this.shopReactTimer !== null) {
      window.clearTimeout(this.shopReactTimer);
    }
    this.shopReactTimer = window.setTimeout(() => {
      this.shopReacting = false;
      this.shopReactTimer = null;
      const el = this.root.querySelector('#shop-stage-view');
      el?.classList.remove('reacting');
    }, 420);
  }

  private handleBuyOffer(offerId: string): void {
    if (!this.run) return;
    const offer = this.run.shopOffers.find((o) => o.offerId === offerId);
    const r = buyShopOffer(this.run, offerId, this.meta, this.catalog);
    const ui = getUiStrings(this.lang);
    const itemDef = offer ? ITEMS_BY_ID[offer.itemId] : null;
    if (r.ok && itemDef) {
      this.sound.playCoin();
      this.triggerShopMerchantReaction();
      const locName = getItemText(itemDef.id, this.lang).name;
      if (itemDef.kind === 'manual' && itemDef.manualClass) {
        const lv = this.run.manuals?.[itemDef.manualClass] ?? 1;
        this.showToast(ui.toastShopUpgraded(locName, lv));
      } else if (itemDef.kind === 'instant') {
        this.showToast(ui.toastShopActivated(locName));
      } else {
        this.showToast(ui.toastShopPurchased(locName));
      }
      this.selectedShopOfferId =
        this.run.shopOffers.find((o) => !o.purchased)?.offerId ?? offerId;
    } else {
      this.sound.playUiClick();
      this.showToast(localizeReason(r.message, this.lang));
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleUseItem(idx: number): void {
    if (!this.run) return;
    const usedId = this.run.items[idx];
    const r = useInventoryItem(this.run, idx, this.meta, this.catalog);
    const ui = getUiStrings(this.lang);
    if (r.ok && usedId) {
      this.sound.playAbsorb();
      this.inspectedDockTip = null;
      this.showToast(ui.toastItemUsed(getItemText(usedId, this.lang).name));
    } else {
      this.sound.playUiClick();
      this.showToast(localizeReason(r.message, this.lang));
    }
    if (r.summoned) {
      this.triggerSummonPresentation([r.summoned], r.summoned.tier >= 5);
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private updateTopAndInspectorFast(): void {
    if (!this.run) return;
    const ui = getUiStrings(this.lang);
    const goldEl = this.root.querySelector('#top-gold-val');
    if (goldEl) goldEl.textContent = `${this.run.gold}`;
    const livesEl = this.root.querySelector('#top-lives-val');
    if (livesEl) livesEl.textContent = `${this.run.lives}`;
    const waveStatusEl = this.root.querySelector('#combat-wave-status');
    const telemetry = this.scene?.getWaveTelemetry();
    if (waveStatusEl && telemetry) {
      waveStatusEl.textContent = ui.combatTelemetry(
        telemetry.remainingSec,
        telemetry.defeated,
        telemetry.total
      );
    }
  }

  private renderPaylineLines(): string {
    if (!this.run || this.isSpinning || this.run.lastWins.length === 0) return '';
    const coords = [
      [16.6, 16.6],
      [50, 16.6],
      [83.3, 16.6],
      [16.6, 50],
      [50, 50],
      [83.3, 50],
      [16.6, 83.3],
      [50, 83.3],
      [83.3, 83.3]
    ];
    const lines = this.run.lastWins
      .map((w) => {
        const a = coords[w.cells[0]];
        const b = coords[w.cells[2]];
        const stroke = this.run!.lastSpinWasJackpot ? '#67e8f9' : '#fde047';
        return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${stroke}" stroke-width="2.5" stroke-linecap="square" opacity="0.9" />`;
      })
      .join('');
    return `<svg class="payline-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`;
  }

  private render(): void {
    const mountWas = this.mountEl;
    if (mountWas && mountWas.parentElement) {
      mountWas.parentElement.removeChild(mountWas);
    }

    const run = this.run;
    const lang = this.lang;
    const ui = getUiStrings(lang);
    const stage = STAGES_BY_ID[run?.stageId ?? this.selectedStage] ?? STAGES[0];
    const stageLoc = getStageText(stage.id, lang);
    const overCap = run ? run.units.length > run.commandLimit : false;
    const pendingBlocked = Boolean(run && hasPendingChoice(run));
    const waveStatus = run ? isJudgmentOrBossWave(run) : { isJudgment: false, isBoss: false };
    const spinCheck = run ? canSpin(run) : { ok: false, reason: '' };
    const spinCost = run ? getSpinCost(run) : 100;

    const winningCellSet = new Set<number>();
    if (run && !this.isSpinning) {
      for (const w of run.lastWins) {
        for (const c of w.cells) winningCellSet.add(c);
      }
    }

    const selectedUnit = run?.units.find((u) => u.uid === run.selectedUnitUid) ?? null;
    const selectedDef = selectedUnit ? this.catalog.alliesById[selectedUnit.defId] : null;
    const selectedStats =
      selectedUnit && run ? computeUnitStats(selectedUnit, run, this.meta, this.catalog) : null;
    const synergies = run ? computeFactionSynergies(run.units, this.catalog) : [];

    const stageNum = STAGES.findIndex((s) => s.id === stage.id) + 1;
    const isFever = Boolean(run?.lastSpinWasJackpot);
    const isDangerWave = waveStatus.isBoss || waveStatus.isJudgment;
    const liveOdds = run ? computeSummonOdds(run, this.meta, 1) : null;
    const selectedRarity = selectedDef ? getRarityDisplay(selectedDef.grade, selectedDef.tier) : null;
    const isShopOpen = Boolean(run && run.phase === 'prep' && this.stageView === 'shop');
    const imprintRecipient =
      run?.pendingImprint
        ? run.units.find((u) => u.uid === run.pendingImprint!.recipientUid) ?? selectedUnit
        : null;
    const panelTargetUnit = imprintRecipient ?? (this.leftUnitPanelOpen ? selectedUnit : null);
    const coreSpinsLeft = Math.max(0, (run?.coreInterval ?? 4) - (run?.spinsTowardCore ?? 0));
    const coreReadyMinimized = Boolean(run?.pendingCoreDraft && run.coreDraftMinimized);
    const openShopOffers = run ? run.shopOffers.filter((o) => !o.purchased).length : 0;
    const upcomingFoes = run ? getUpcomingWaveFoes(run, this.catalog) : [];

    // Group distinct consumable items into the 4x2 (8-slot) Pixel Item Tray
    const itemStacks: Array<{ itemId: string; count: number; firstIdx: number }> = [];
    if (run) {
      const map = new Map<string, { itemId: string; count: number; firstIdx: number }>();
      run.items.forEach((id, idx) => {
        const hit = map.get(id);
        if (hit) {
          hit.count += 1;
        } else {
          const entry = { itemId: id, count: 1, firstIdx: idx };
          map.set(id, entry);
          itemStacks.push(entry);
        }
      });
    }

    // Build 6 Relic & Manual sockets combining Manuals and Cores
    const relicSockets: Array<{
      name: string;
      desc: string;
      icon: string;
      colorClass: string;
      badge?: string;
    }> = [];
    if (run) {
      const manualEntries = Object.entries(run.manuals ?? {}) as Array<[ClassId, number]>;
      for (const [cls, lv] of manualEntries) {
        if (!lv || lv <= 0) continue;
        const mItem = ITEMS_BY_ID[`manual_${cls}`];
        const mText = getItemText(`manual_${cls}`, lang);
        const clsName = getClassName(cls, lang);
        relicSockets.push({
          name: mText.name,
          desc:
            lang === 'th'
              ? `${clsName} ได้รับ ATK +${lv * 10}% และ SPD +${lv * 8}% (Lv.${lv})`
              : `${clsName}s ATK +${lv * 10}% and SPD +${lv * 8}%. (Lv.${lv})`,
          icon: mItem?.icon ?? 'assets/ui/items/manual_mage.png',
          colorClass: MANUAL_COLOR_CLASS[cls] ?? 'purple',
          badge: `Lv.${lv}`
        });
      }
      for (const cid of run.cores) {
        const c = CORES_BY_ID[cid];
        if (!c) continue;
        const cText = getCoreText(c.id, lang);
        relicSockets.push({
          name: cText.name,
          desc: cText.desc,
          icon: c.icon,
          colorClass: c.slotColor
        });
      }
    }

    const nextCheckWave = Math.ceil((run?.wave ?? 1) / 5) * 5;
    const wavesUntilCheck = Math.max(0, nextCheckWave - (run?.wave ?? 1));
    const checkStatusText = waveStatus.isBoss
      ? ui.bossWaveShort
      : waveStatus.isJudgment
        ? ui.hordeWaveShort
        : ui.inWaves(wavesUntilCheck === 0 ? 5 : wavesUntilCheck);

    // Active tooltip inside Skeleton Shop (supports both hover & iPad tap inspection)
    const inspectedOffer =
      run?.shopOffers.find((o) => o.offerId === this.selectedShopOfferId) ??
      run?.shopOffers.find((o) => !o.purchased) ??
      run?.shopOffers[0] ??
      null;
    const inspectedOfferDef = inspectedOffer ? ITEMS_BY_ID[inspectedOffer.itemId] : null;
    const inspectedOfferText = inspectedOfferDef ? getItemText(inspectedOfferDef.id, lang) : null;
    const inspectedOfferLv =
      inspectedOfferDef?.manualClass && run ? (run.manuals?.[inspectedOfferDef.manualClass] ?? 0) : null;
    const defaultTipTitle = inspectedOfferText?.name ?? ui.skeletonMerchantDefault;
    const defaultTipBody = inspectedOfferText
      ? `${inspectedOfferText.desc}${inspectedOfferLv !== null ? ` (Lv.${inspectedOfferLv})` : ''}`
      : ui.skeletonMerchantHint;
    const canBuyInspected = Boolean(
      run &&
        inspectedOffer &&
        !inspectedOffer.purchased &&
        !pendingBlocked &&
        run.essence >= inspectedOffer.costEssence
    );

    this.root.innerHTML = `
      <div class="app-shell lang-${lang}">
        <header class="top-bar">
          <div class="top-group">
            <div class="stage-scroll" title="${ui.stagePrefix} ${stageNum}: ${stageLoc.name} (${getDifficultyLabel(run?.difficulty ?? this.selectedDifficulty, lang)})">
              <span class="stage-num">${run?.wave ?? 1}</span>
              <span class="stage-name">${stageLoc.name}</span>
            </div>
            <div class="resource-pill">
              <span class="res-item res-gold" title="${ui.goldTip}">
                <img class="pixel-img res-icon-img" src="./assets/ui/icons/hud_gold.png" alt="Gold" width="16" height="16" />
                <span id="top-gold-val">${run?.gold ?? 0}</span>
              </span>
              <span class="res-item res-lives" title="${ui.livesTip}">
                <img class="pixel-img res-icon-img" src="./assets/ui/icons/hud_heart.png" alt="Lives" width="16" height="16" />
                <span id="top-lives-val">${run?.lives ?? 5}</span>
              </span>
              <span class="res-item ${overCap ? 'danger' : ''}" title="${ui.unitsTip}">
                <img class="pixel-img res-icon-img" src="./assets/ui/icons/hud_unit.png" alt="Units" width="16" height="16" />
                <span>${run?.units.length ?? 0}/${run?.commandLimit ?? 5}</span>
              </span>
              <span class="res-item res-ess" title="${ui.essenceTip}">
                <img class="pixel-img res-icon-img" src="./assets/ui/icons/hud_essence.png" alt="Essence" width="16" height="16" />
                <span>${run?.essence ?? 0}</span>
              </span>
              <span class="res-item" title="${ui.waveTip}">
                <img class="pixel-img res-icon-img" src="./assets/ui/icons/hud_skull.png" alt="Wave" width="16" height="16" />
                <span>${run?.endlessMode ? `W${run.wave}` : `${run?.wave ?? 1}/${run?.maxWaves ?? 20}`}</span>
              </span>
              ${
                run?.endlessMode
                  ? `<span class="res-item endless-mult" title="${ui.endlessScaleTip}">x${(1 + Math.max(0, run.wave - 1) * 0.05).toFixed(1)}</span>`
                  : ''
              }
              <span class="res-item res-check ${isDangerWave ? 'danger' : ''}" title="${ui.checkpointTip} (W${nextCheckWave})">
                <img class="pixel-img res-icon-img" src="./assets/ui/icons/hud_boss.png" alt="Checkpoint" width="16" height="16" />
                <span>${checkStatusText}</span>
              </span>
            </div>
          </div>
          <div class="top-group">
            <button type="button" class="top-btn ${run?.autoWave ? 'toggle-active' : ''}" data-action="toggle-auto" aria-label="Toggle auto wave start">
              ${run?.autoWave ? ui.autoOn : ui.autoOff}
            </button>
            <button type="button" class="top-btn" data-action="toggle-speed" aria-label="Toggle battle speed">
              ${this.meta.settings.battleSpeed}X
            </button>
            <button type="button" class="top-btn" data-action="toggle-lang" aria-label="Switch language TH or EN" title="สลับภาษา / Switch Language (TH / EN)">
              ${lang === 'th' ? 'TH' : 'EN'}
            </button>
            <button type="button" class="top-btn" data-action="open-settings">${ui.settingsBtn}</button>
            <button type="button" class="top-btn" data-action="open-hub">${ui.hubBtn}</button>
          </div>
        </header>

        <main class="main-arena">
          <div class="left-column">
            <div class="left-slot-overlay-host">
              <section class="slot-cabinet ${overCap ? 'over-cap' : ''} ${isFever ? 'fever' : ''} ${isDangerWave ? 'boss-mode' : ''}" aria-label="Slot Machine Cabinet">
                <div class="cabinet-skull-wrap" aria-hidden="true">
                  <img class="pixel-img cabinet-skull-img" src="./assets/ui/cabinet_skull_topper.png" alt="" />
                </div>

                <div class="cabinet-top-strip">
                  ${
                    run?.cores.includes('ban_stamp')
                      ? `<button type="button" class="strip-badge ban-btn" data-action="open-ban" ${run.phase !== 'prep' ? 'disabled' : ''}>${ui.banBtn}:${run.bannedSymbol ? getClassName(run.bannedSymbol, lang) : ui.banNone}</button>`
                      : `<div class="strip-badge" title="${ui.nudgesLeft}"><img class="pixel-img" src="./assets/ui/icons/btn_nudge_fist.png" alt="Nudges" width="16" height="16" /><span>${run?.nudgesLeft ?? 0}</span></div>`
                  }
                  <div class="strip-cost" title="${ui.spinBtn(spinCost)}">${overCap ? ui.capTag : isFever ? ui.goldTag : `${spinCost}`}</div>
                  <div class="cabinet-book-wrap">
                    <button
                      type="button"
                      class="strip-book-btn ${this.showRarityPop ? 'active' : ''}"
                      data-action="toggle-rarity-pop"
                      aria-label="${ui.rarityRatesTitle}"
                      title="${ui.rarityRatesTitle}"
                    >
                      <img class="pixel-img" src="./assets/ui/icons/btn_book.png" alt="${ui.rarityRatesTitle}" width="18" height="18" />
                    </button>
                    <div class="rarity-hover-popover ${this.showRarityPop ? 'pinned' : ''}" role="region" aria-label="${ui.rarityRatesTitle}">
                      <div class="rhp-title">${ui.rarityRatesTitle}</div>
                      <div class="rhp-row"><span style="color:#e2e8f0;">${getGradeLabel('normal', 1, lang)} (T1)</span><strong>${liveOdds ? liveOdds.common.toFixed(2) : '81.88'}%</strong></div>
                      <div class="rhp-row"><span style="color:#4ade80;">${getGradeLabel('advanced', 2, lang)} (T2)</span><strong>${liveOdds ? liveOdds.uncommon.toFixed(2) : '15.00'}%</strong></div>
                      <div class="rhp-row"><span style="color:#c084fc;">${getGradeLabel('rare', 3, lang)} (T3)</span><strong>${liveOdds ? liveOdds.rare.toFixed(2) : '3.00'}%</strong></div>
                      <div class="rhp-row"><span style="color:#fbbf24;">${getGradeLabel('legendary', 4, lang)} (T4)</span><strong>${liveOdds ? liveOdds.legendary.toFixed(2) : '0.10'}%</strong></div>
                      <div class="rhp-row"><span style="color:#67e8f9;">${getGradeLabel('prism', 5, lang)} (T5)</span><strong>${liveOdds ? liveOdds.prism.toFixed(2) : '0.02'}%</strong></div>
                      <div class="rhp-note">${ui.jackpotNote}</div>
                    </div>
                  </div>
                </div>

                ${
                  overCap
                    ? `<div class="cap-alert" role="alert">${ui.capAlert}</div>`
                    : ''
                }

                <div class="slot-machine-stage">
                  <div class="slot-frame ${isFever ? 'jackpot' : ''}">
                    <div class="slot-grid">
                      ${(this.displayGrid ?? run?.slotGrid ?? (Array(9).fill('warrior') as SlotSymbol[]))
                        .map((sym: SlotSymbol, idx: number) => {
                          const col = idx % 3;
                          const winCls = winningCellSet.has(idx) ? 'winning' : '';
                          const spinCls = this.spinningCols[col] ? 'rolling' : '';
                          const landCls = this.landedCols[col] ? 'landed' : '';
                          return `
                            <div class="slot-cell ${winCls} ${spinCls} ${landCls}" data-col="${col}">
                              <img class="pixel-img" src="${this.slotIcons[sym] ?? ''}" alt="${getClassName(sym, lang)}" width="38" height="38" />
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                    ${this.renderPaylineLines()}
                  </div>
                  <div class="lever-col">
                    <button
                      type="button"
                      class="slot-lever-btn ${this.isSpinning ? 'pulled' : ''}"
                      data-action="spin"
                      ${!spinCheck.ok || this.isSpinning ? 'disabled' : ''}
                      aria-label="${ui.pullLeverLabel} (${spinCost}g)"
                      title="${ui.cabinetPullTip} (${spinCost}G)"
                    >
                      <span class="lever-knob"></span>
                      <span class="lever-shaft"></span>
                      <span class="lever-base"></span>
                    </button>
                    <span class="lever-cost-tag">${this.isSpinning ? '...' : `${spinCost}G`}</span>
                  </div>
                </div>

                <div class="slot-controls-col">
                  <div class="nudge-row" aria-label="Reel Nudge Controls">
                    ${[0, 1, 2]
                      .map(
                        (col) => `
                      <button
                        type="button"
                        class="nudge-btn"
                        data-action="nudge"
                        data-col="${col}"
                        ${!run || run.phase !== 'prep' || run.nudgesLeft <= 0 || overCap || pendingBlocked || this.isSpinning ? 'disabled' : ''}
                        aria-label="${ui.nudgeColTip(col + 1, run?.nudgesLeft ?? 0)}"
                        title="${ui.nudgeColTip(col + 1, run?.nudgesLeft ?? 0)}"
                      >
                        <span class="nudge-arrow">&#9660;</span>
                      </button>
                    `
                      )
                      .join('')}
                  </div>
                  <div class="cabinet-plate">${ui.cabinetPullTip}</div>
                </div>
              </section>
            </div>

            <section class="item-tray" aria-label="Items Tray">
              <div class="item-tray-grid">
                ${Array.from({ length: 8 }, (_, slotIdx) => {
                  const st = itemStacks[slotIdx];
                  if (!st) {
                    return `<div class="item-slot empty" aria-hidden="true"></div>`;
                  }
                  const item = ITEMS_BY_ID[st.itemId];
                  const itemText = getItemText(st.itemId, lang);
                  const isSelItem = this.inspectedDockTip?.itemIdx === st.firstIdx;
                  return `
                    <button
                      type="button"
                      class="item-slot filled ${isSelItem ? 'selected' : ''}"
                      data-action="inspect-item"
                      data-idx="${st.firstIdx}"
                      data-tip-title="${itemText.name}"
                      data-tip-body="${itemText.desc}"
                      title="${itemText.name}: ${itemText.desc}"
                    >
                      <img class="pixel-img" src="./${item?.icon ?? 'assets/ui/items/fate_stone_basic.png'}" alt="${itemText.name}" width="26" height="26" />
                      ${st.count > 1 ? `<span class="slot-qty">${st.count}</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
              <div class="tray-side-cap" title="${ui.trayCapTip}">${itemStacks.length}/8</div>
            </section>
            ${
              panelTargetUnit && run
                ? renderLeftUnitPanel({
                    run,
                    meta: this.meta,
                    catalog: this.catalog,
                    lang,
                    unit: panelTargetUnit,
                    awakeTab: this.unitAwakeTab,
                    showStatsPopover: this.unitStatsPopOpen
                  })
                : ''
            }
          </div>

          <section class="right-stage-area" aria-label="2D Battlefield and Controls">
            <div class="battle-stage-row">
              <div class="parchment-bezel ${run?.endlessMode ? 'endless-mode' : ''}">
                ${
                  this.summonBanner && !isShopOpen
                    ? `
                  <div id="summon-banner" class="summon-banner" style="border-color:${this.summonBanner.rarityColor};">
                    <img class="pixel-img" src="./${this.summonBanner.portrait}" alt="${this.summonBanner.name}" width="32" height="32" />
                    <div class="summon-banner-copy">
                      <div class="summon-banner-title" style="color:${this.summonBanner.rarityColor};">${this.summonBanner.name} (${this.summonBanner.rarityLabel})</div>
                      <div class="summon-banner-sub">${ui.chancePrefix}: ${this.summonBanner.chancePct.toFixed(2)}%</div>
                    </div>
                  </div>
                `
                    : ''
                }
                <div class="battle-header">
                  <div class="bh-left">
                    <button
                      type="button"
                      class="core-badge-btn ${coreReadyMinimized ? 'ready' : ''}"
                      data-action="open-core-draft"
                      title="${coreReadyMinimized ? ui.coreReadyBadge : ui.coreCountdownTip(coreSpinsLeft)}"
                    >
                      <span class="core-gem">◆</span>
                      <span>${coreReadyMinimized ? ui.coreReadyBadge : `${coreSpinsLeft}`}</span>
                    </button>
                    <div class="wave-banner ${isDangerWave ? 'judgment' : ''}">
                      ${
                        isShopOpen
                          ? ui.shopHeader(run?.essence ?? 0)
                          : waveStatus.isBoss
                            ? ui.bossWaveHeader(run?.wave ?? 1)
                            : waveStatus.isJudgment
                              ? ui.judgmentWaveHeader(run?.wave ?? 1)
                              : ui.normalWaveHeader(run?.wave ?? 1)
                      }
                    </div>
                  </div>
                  <div class="bh-right">
                    <div class="art-status" id="combat-wave-status">
                      ${
                        isShopOpen
                          ? ui.prepShopTag
                          : run?.phase === 'combat'
                            ? ui.engagingWave
                            : ui.nextCheck(nextCheckWave)
                      }
                    </div>
                    <div class="wave-foes-wrap">
                      <button
                        type="button"
                        class="wave-foes-btn ${this.showWaveFoes ? 'active' : ''}"
                        data-action="toggle-foes-pop"
                        aria-label="${ui.nextWaveTitle(run?.wave ?? 1)}"
                        title="${ui.nextWaveTitle(run?.wave ?? 1)}"
                      >
                        <img class="pixel-img" src="./assets/ui/icons/wave_foes_badge.png" alt="${ui.nextWaveTitle(run?.wave ?? 1)}" width="18" height="18" />
                      </button>
                      <div class="wave-foes-popover ${this.showWaveFoes ? 'pinned' : ''}" role="region" aria-label="${ui.nextWaveTitle(run?.wave ?? 1)}">
                        <div class="wfp-title">${ui.nextWaveTitle(run?.wave ?? 1)}</div>
                        ${upcomingFoes
                          .map(
                            (foe) => `
                          <div class="wfp-row ${foe.isBoss ? 'boss' : ''}">
                            <img class="pixel-img" src="./${foe.portrait}" alt="${foe.name}" width="22" height="22" />
                            <div class="wfp-copy">
                              <div class="wfp-name">${foe.name}</div>
                              <div class="wfp-stats">♥ ${foe.hp} · ⚔ ${foe.atk}</div>
                            </div>
                          </div>
                        `
                          )
                          .join('')}
                      </div>
                    </div>
                  </div>
                </div>

                <div class="stage-viewport-wrap">
                  <div id="battle-canvas-mount" class="canvas-mount ${isShopOpen ? 'stage-hidden' : ''}"></div>
                  <div id="unit-hover-tip" class="unit-hover-tip hidden" role="status"></div>
                  ${
                    run && !isShopOpen
                      ? renderFloatingImprintBanner(run, lang)
                      : ''
                  }
                  ${
                    this.dpsDrawerOpen && run && !isShopOpen
                      ? renderDpsDrawer(run, this.catalog, lang, this.dpsTab)
                      : ''
                  }
                  ${
                    !isShopOpen && run?.phase === 'prep' && !pendingBlocked
                      ? `
                    <button
                      type="button"
                      class="portal-absorb-btn ${run.absorbMode ? 'active' : ''}"
                      data-action="toggle-absorb"
                      title="${run.absorbMode ? ui.absorbOn : ui.absorbOff}"
                    >
                      <img class="pixel-img" src="./assets/ui/icons/portal_absorb.png" alt="${ui.absorbPortalLabel}" width="22" height="22" />
                      <span>${run.absorbMode ? ui.absorbOn : ui.absorbPortalLabel}</span>
                    </button>
                  `
                      : ''
                  }
                  ${
                    isShopOpen && run
                      ? `
                    <div class="skeleton-shop-view" role="region" aria-label="Skeleton Shop">
                      <div id="shop-stage-view" class="shop-bg-anim-wrap ${this.shopReacting ? 'reacting' : ''}">
                        <img class="pixel-img shop-bg-img" src="./assets/ui/skeleton_shop_room.png" alt="" />
                        <div class="shop-merchant-sprite" role="img" aria-label="${ui.skeletonMerchantDefault}"></div>
                        <img class="pixel-img shop-counter-lip-img" src="./assets/ui/skeleton_shop_counter_lip.png" alt="" aria-hidden="true" />
                        <span class="shop-candle-glow c1" aria-hidden="true"></span>
                        <span class="shop-candle-glow c2" aria-hidden="true"></span>
                      </div>
                      <div class="shop-hanging-sign" aria-hidden="true">
                        <span class="shop-chain l"></span>
                        <span class="shop-chain r"></span>
                        <strong>SHOP</strong>
                      </div>
                      <div class="shop-tooltip-card">
                        <div id="shop-tip-title" class="shop-tip-title">${defaultTipTitle}</div>
                        <div id="shop-tip-body" class="shop-tip-body">${defaultTipBody}</div>
                        ${
                          inspectedOffer && !inspectedOffer.purchased
                            ? `
                          <div class="shop-tip-footer">
                            <button
                              type="button"
                              class="shop-buy-cta"
                              data-action="confirm-buy-offer"
                              data-id="${inspectedOffer.offerId}"
                              ${!canBuyInspected ? 'disabled' : ''}
                            >
                              ${canBuyInspected ? ui.shopBuyBtn(inspectedOffer.costEssence) : ui.shopNeedEssence}
                            </button>
                          </div>
                        `
                            : `<div class="shop-tip-hint">${ui.shopTapHint}</div>`
                        }
                      </div>
                      <div class="shop-counter-bar">
                        <div class="shop-offers-group">
                          ${run.shopOffers
                            .slice(0, 3)
                            .map((offer) => {
                              const item = ITEMS_BY_ID[offer.itemId];
                              const itemText = getItemText(offer.itemId, lang);
                              const mLv =
                                item?.manualClass && run ? (run.manuals?.[item.manualClass] ?? 0) : null;
                              const tipBody = `${itemText.desc}${mLv !== null ? ` (Lv.${mLv})` : ''}`;
                              const affordable =
                                !offer.purchased && !pendingBlocked && run.essence >= offer.costEssence;
                              const isSelected = inspectedOffer?.offerId === offer.offerId;
                              return `
                                <button
                                  type="button"
                                  class="shop-offer-slot ${offer.purchased ? 'sold' : !affordable ? 'cant-afford' : ''} ${isSelected ? 'selected' : ''}"
                                  data-action="select-offer"
                                  data-id="${offer.offerId}"
                                  data-tip-title="${itemText.name}"
                                  data-tip-body="${tipBody}"
                                  data-cost="${offer.costEssence}"
                                  data-can-buy="${affordable ? '1' : '0'}"
                                  data-sold="${offer.purchased ? '1' : '0'}"
                                >
                                  <img class="pixel-img" src="./${item?.icon ?? 'assets/ui/items/iron_gauntlet.png'}" alt="${itemText.name}" width="32" height="32" />
                                  ${mLv !== null ? `<span class="shop-lv-badge">Lv.${mLv}</span>` : ''}
                                  <span class="shop-cost-line">
                                    <img class="pixel-img" src="./assets/ui/icons/hud_essence.png" alt="" width="11" height="11" />
                                    <span>${offer.purchased ? ui.soldLabel : offer.costEssence}</span>
                                  </span>
                                </button>
                              `;
                            })
                            .join('')}
                        </div>
                        <span class="shop-counter-divider" aria-hidden="true"></span>
                        <div class="shop-utility-group">
                          <button
                            type="button"
                            class="shop-offer-slot util"
                            data-action="close-shop"
                            data-tip-title="${ui.exitShopTitle}"
                            data-tip-body="${ui.exitShopDesc}"
                            title="${ui.exitShopTitle}"
                          >
                            <img class="pixel-img" src="./assets/ui/icons/shop_ban_cross.png" alt="${ui.exitShopBtn}" width="28" height="28" />
                            <span class="shop-cost-line">${ui.exitShopBtn}</span>
                          </button>
                          <button
                            type="button"
                            class="shop-offer-slot util"
                            data-action="reroll-shop"
                            data-tip-title="${ui.rerollTitle}"
                            data-tip-body="${ui.rerollDesc(run.shopRerollCost)}"
                            ${pendingBlocked || run.essence < run.shopRerollCost ? 'disabled' : ''}
                          >
                            <img class="pixel-img" src="./assets/ui/icons/shop_reroll_dice.png" alt="${ui.rerollTitle}" width="28" height="28" />
                            <span class="shop-cost-line">
                              <img class="pixel-img" src="./assets/ui/icons/hud_essence.png" alt="" width="11" height="11" />
                              <span>${run.shopRerollCost}</span>
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  `
                      : ''
                  }
                </div>

                <div class="battle-hint">
                  <span>${isShopOpen ? ui.shopHint : ui.battleHint}</span>
                  <span>${ui.hotkeysHint}</span>
                </div>
              </div>

              <nav class="side-tabs" aria-label="Slotbound Quick Tabs">
                <button type="button" class="side-tab dark ${this.dpsDrawerOpen ? 'active-tab' : ''}" data-action="toggle-dps" title="${ui.dpsHeader}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_dps_chart.png" alt="" width="18" height="18" />
                  <span>${ui.tabDps}</span>
                </button>
                <button type="button" class="side-tab dark" data-action="open-synergy" title="${ui.synTitle}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_faction_flag.png" alt="" width="18" height="18" />
                  <span>${ui.tabSynergy}</span>
                </button>
                <button type="button" class="side-tab cream" data-action="open-book" title="${ui.bookTitle}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_book.png" alt="" width="18" height="18" />
                  <span>${ui.tabBook}</span>
                </button>
                <button type="button" class="side-tab cream ${isShopOpen ? 'active-tab' : ''}" data-action="toggle-shop" ${!run || run.phase !== 'prep' ? 'disabled' : ''} title="${ui.shopHint}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_shop_bag.png" alt="" width="18" height="18" />
                  <span>${ui.tabShop}</span>
                  ${openShopOffers > 0 ? `<span class="tab-count-badge">${openShopOffers}</span>` : ''}
                </button>
                <button type="button" class="side-tab cream fight ${isDangerWave ? 'danger' : ''}" data-action="start-wave" ${!run || run.phase !== 'prep' || run.units.length === 0 || pendingBlocked ? 'disabled' : ''} title="${ui.fightBtn}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_swords.png" alt="" width="18" height="18" />
                  <span>${ui.tabFight}</span>
                </button>
              </nav>
            </div>

            <div class="bottom-dock">
              ${
                this.inspectedDockTip
                  ? `
                <div class="dock-inspect-popover" role="region" aria-label="${this.inspectedDockTip.title}">
                  <div class="dip-head">
                    <strong>${this.inspectedDockTip.title}</strong>
                    <button type="button" class="dip-close" data-action="close-dock-tip" aria-label="${ui.close}">✕</button>
                  </div>
                  <p class="dip-body">${this.inspectedDockTip.body}</p>
                  ${
                    this.inspectedDockTip.canUse && this.inspectedDockTip.itemIdx !== undefined
                      ? `<button type="button" class="dip-use-btn" data-action="confirm-use-item" data-idx="${this.inspectedDockTip.itemIdx}">${ui.useItemBtn}</button>`
                      : ''
                  }
                </div>
              `
                  : ''
              }
              <div class="core-sockets" aria-label="Active Manuals and Cores">
                <div class="dock-label">${lang === 'th' ? `เรลิก & ตำราคลาส (${relicSockets.length}/8)` : `RELICS & MANUALS (${relicSockets.length}/8)`}</div>
                <div class="sockets-row">
                  ${Array.from({ length: 8 }, (_, i) => {
                    const rel = relicSockets[i];
                    if (!rel) return `<div class="relic-socket empty" title="${ui.emptySocketTip}"></div>`;
                    return `
                      <button
                        type="button"
                        class="relic-socket filled ${rel.colorClass}"
                        data-action="inspect-relic"
                        data-tip-title="${rel.name}"
                        data-tip-body="${rel.desc}"
                        title="${rel.name}: ${rel.desc}"
                      >
                        <img class="pixel-img" src="./${rel.icon}" alt="${rel.name}" width="24" height="24" />
                        ${rel.badge ? `<span class="relic-lv">${rel.badge}</span>` : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
                <div class="syn-mini-row">
                  ${
                    synergies.length > 0
                      ? synergies
                          .slice(0, 3)
                          .map((s) => `<span class="synergy-chip ${s.activeTier > 0 ? 'active' : ''}">${getFactionText(s.faction, lang).name} ${s.count}/${s.activeTier === 0 ? 2 : s.activeTier === 1 ? 4 : 6}</span>`)
                          .join('')
                      : `<span class="synergy-chip">${ui.noSynergyYet}</span>`
                  }
                </div>
              </div>

              <div class="unit-inspector" aria-label="Selected Unit Quick Bar">
                ${
                  selectedUnit && selectedDef && selectedStats
                    ? (() => {
                        const impMax = Math.min(
                          selectedDef.imprint_slots,
                          getImprintSlotsForTier(selectedDef.tier)
                        );
                        const selGradeLabel = getGradeLabel(selectedDef.grade, selectedDef.tier, lang);
                        const unlockedDonors = run?.units.filter((u) => !u.locked && u.uid !== selectedUnit.uid).length ?? 0;
                        return `
                  <div class="inspector-head">
                    <img class="pixel-img portrait-frame" src="./${selectedDef.assets.portrait}" alt="${selectedDef.name}" width="32" height="32" />
                    <div class="inspector-meta">
                      <div class="card-title">
                        <span style="color:${selectedRarity?.cssColor ?? 'var(--gold-hi)'};">${selectedDef.name} [T${selectedDef.tier} ${selGradeLabel}]</span>
                        <span>${ui.absorbLv}${selectedUnit.absorbLv} · ${ui.impLabel} ${selectedUnit.imprints.length}/${impMax}</span>
                      </div>
                      <div class="inspector-stats">
                        <span>♥ ${Math.round(selectedUnit.hp)}/${selectedStats.maxHp} · ⚔ ${selectedStats.atk} · » ${selectedStats.atkSpeed}/s</span>
                      </div>
                    </div>
                  </div>
                  <div class="inspector-actions">
                    <button type="button" data-action="open-unit-detail">
                      ${this.leftUnitPanelOpen ? ui.close : ui.detailsBtn}
                    </button>
                    <button type="button" data-action="lock-unit" class="${selectedUnit.locked ? 'toggle-active' : ''}" ${run?.phase !== 'prep' ? 'disabled' : ''}>
                      ${selectedUnit.locked ? ui.lockedBtn : ui.lockBtn}
                    </button>
                    <button type="button" data-action="hold-absorb" ${run?.phase !== 'prep' || pendingBlocked || unlockedDonors === 0 ? 'disabled' : ''}>
                      ${ui.holdToAbsorbCount(unlockedDonors)}
                    </button>
                  </div>
                `;
                      })()
                    : `<div class="tray-empty">${ui.inspectorEmpty}</div>`
                }
              </div>
            </div>
          </section>
        </main>

        ${this.renderModals()}
        ${this.toastText ? `<div id="toast-banner" class="toast-banner">${this.toastText}</div>` : ''}
      </div>
    `;

    // Re-attach live Phaser canvas without losing WebGL context
    const newMount = this.root.querySelector<HTMLElement>('#battle-canvas-mount');
    if (mountWas && newMount && newMount.parentElement) {
      newMount.parentElement.replaceChild(mountWas, newMount);
    }

    this.bindDomEvents();
  }

  private renderModals(): string {
    const run = this.run;
    const lang = this.lang;
    const ui = getUiStrings(lang);

    // Priority blocking gameplay choices (Parchment Scrolls for Core Draft / Promotion / Awakening)
    if (run?.pendingCoreDraft && !run.coreDraftMinimized) {
      return renderCoreDraftScrolls(run, lang);
    }

    if (run?.pendingPromotion) {
      return renderPromotionScrolls(run, this.catalog, lang);
    }

    if (run?.pendingAwakening) {
      return renderAwakeningScrolls(run, lang);
    }

    if (this.activeModal === 'title') {
      return renderTitleScreenModal(this.meta, this.run, lang);
    }

    if (this.activeModal === 'hub') {
      const campaignCleared = Object.values(this.meta.bestWaveByStage).some((w) => w >= 20);
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Campaign Hub">
          <div class="modal-box">
            <div class="modal-header">
              <div class="top-group">
                <button type="button" data-action="open-title">◀ ${ui.backToTitle}</button>
                <h1 class="modal-title" style="font-size:15px;">${ui.hubTitle}</h1>
              </div>
              <div class="top-group">
                <button type="button" class="top-btn" data-action="toggle-lang" aria-label="Switch language TH or EN">${lang === 'th' ? 'TH' : 'EN'}</button>
                <span class="stat-chip gold">${lang === 'th' ? `ออริจิไนต์: ${this.meta.originite}` : `ORIGINITE: ${this.meta.originite}`}</span>
              </div>
            </div>
            <div class="mode-toggle-row">
              <button type="button" class="mode-card ${this.selectedMode === 'campaign' ? 'active' : ''}" data-action="select-mode" data-mode="campaign">
                <strong>${ui.modeCampaign}</strong>
                <span>${ui.modeCampaignDesc}</span>
              </button>
              <button type="button" class="mode-card ${this.selectedMode === 'endless' ? 'active' : ''}" data-action="select-mode" data-mode="endless" ${!campaignCleared ? 'disabled' : ''}>
                <strong>${ui.modeEndless} ${!campaignCleared ? ui.lockedTag : ''}</strong>
                <span>${ui.modeEndlessDesc}</span>
              </button>
            </div>
            <div style="font-size:12px; color:var(--text-muted);">
              ${ui.hubIntro}
            </div>
            <div class="choice-grid">
              ${STAGES.map((st) => {
                const stText = getStageText(st.id, lang);
                const unlocked = this.meta.unlockedStages.includes(st.id);
                const selected = this.selectedStage === st.id;
                const best = this.meta.bestWaveByStage[st.id] ?? 0;
                return `
                  <button type="button" class="choice-card ${selected ? 'selected' : ''}" data-action="select-stage" data-id="${st.id}" ${!unlocked ? 'disabled' : ''}>
                    <span class="choice-card-title">${stText.name} ${unlocked ? '' : ui.lockedTag}</span>
                    <span class="choice-card-desc">${stText.subtitle} | ${ui.bestWave(best)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <div class="top-group">
              ${(['easy', 'normal', 'hard'] as Difficulty[])
                .map(
                  (d) => `
                <button type="button" class="${this.selectedDifficulty === d ? 'toggle-active' : ''}" data-action="select-diff" data-diff="${d}">
                  ${getDifficultyLabel(d, lang)}
                </button>
              `
                )
                .join('')}
            </div>
            <div class="top-group" style="justify-content:flex-end;">
              <button type="button" data-action="open-meta">${ui.metaTreeBtn(this.meta.originite)}</button>
              <button type="button" data-action="open-settings">${ui.settingsBtnModal}</button>
              ${run && (run.phase === 'prep' || run.phase === 'combat') ? `<button type="button" data-action="close-modal">${ui.resumeRunBtn}</button>` : ''}
              <button type="button" class="spin-btn" style="min-height:44px; padding:8px 16px;" data-action="start-run">${ui.startNewRunBtn}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'meta') {
      return renderRadialMetaTreeModal(this.meta, lang, this.focusedMetaNodeId);
    }

    if (this.activeModal === 'achievements') {
      return renderAchievementsModal(this.meta, this.run, this.catalog, lang);
    }

    if (this.activeModal === 'ban' && run) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Ban Stamp">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.banModalTitle}</h2>
              <button type="button" data-action="close-modal">${ui.close}</button>
            </div>
            <div class="choice-grid">
              ${ALL_SYMBOLS.filter((s) => s !== 'jester')
                .map(
                  (sym) => `
                <button type="button" class="choice-card ${run.bannedSymbol === sym ? 'selected' : ''}" data-action="set-ban" data-sym="${sym}">
                  <span class="choice-card-title">${getClassName(sym, lang)}</span>
                  <span class="choice-card-desc">${run.bannedSymbol === sym ? ui.currentlyBanned : ui.clickToBan}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'settings') {
      const s = this.meta.settings;
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.settingsTitle}</h2>
              <button type="button" data-action="close-modal">${ui.close}</button>
            </div>
            <div class="settings-row">
              <span>${ui.languageRow}</span>
              <button type="button" data-action="toggle-lang" class="toggle-active">
                ${lang === 'th' ? 'ภาษาไทย (TH)' : 'English (EN)'}
              </button>
            </div>
            <div class="settings-row">
              <label for="rng-master">${ui.masterVol} (<span data-setting-val="masterVolume">${Math.round(s.masterVolume * 100)}%</span>)</label>
              <input id="rng-master" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" data-setting="masterVolume" />
            </div>
            <div class="settings-row">
              <label for="rng-sfx">${ui.sfxVol} (<span data-setting-val="sfxVolume">${Math.round(s.sfxVolume * 100)}%</span>)</label>
              <input id="rng-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" data-setting="sfxVolume" />
            </div>
            <div class="settings-row">
              <label for="rng-music">${ui.musicVol} (<span data-setting-val="musicVolume">${Math.round(s.musicVolume * 100)}%</span>)</label>
              <input id="rng-music" type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" data-setting="musicVolume" />
            </div>
            <div class="settings-row">
              <label for="rng-shake">${ui.camShake} (<span data-setting-val="shakeStrength">${Math.round(s.shakeStrength * 100)}%</span>)</label>
              <input id="rng-shake" type="range" min="0" max="1" step="0.05" value="${s.shakeStrength}" data-setting="shakeStrength" />
            </div>
            <div class="settings-row">
              <span>${ui.reduceFlash}</span>
              <button type="button" data-action="toggle-flash" class="${s.reduceFlash ? 'toggle-active' : ''}">
                ${s.reduceFlash ? ui.on : ui.off}
              </button>
            </div>
            <div class="settings-row" style="border-top:2px solid var(--panel-light); padding-top:12px;">
              <span>${ui.resetSaveLabel}</span>
              <button type="button" style="border-color:var(--crimson); background:#7f1d1d;" data-action="reset-save">${ui.resetSaveBtn}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'result' && run?.runResult) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Run Summary">
          <div class="modal-box result-modal">
            <div class="modal-header">
              <h2 class="modal-title">${run.runResult.won ? ui.victoryTitle : ui.defeatTitle}</h2>
            </div>
            <p style="margin:0; font-size:13px;">${localizeReason(run.runResult.reason, lang)}</p>
            <div class="top-group">
              <span class="stat-chip">${ui.wavesClearedStat(run.runResult.wavesCleared, run.maxWaves)}</span>
              <span class="stat-chip gold">${ui.originiteEarnedStat(run.runResult.originiteEarned)}</span>
            </div>
            ${renderBestUnitShowcase(run, this.catalog, lang, Math.max(this.meta.bestWaveByStage[run.stageId] ?? 0, run.wave))}
            <div class="top-group" style="justify-content:flex-end;">
              <button type="button" data-action="open-meta">${ui.upgradeTreeBtn}</button>
              <button type="button" data-action="open-hub">${ui.stageHubBtn}</button>
              ${
                run.runResult.won && !run.endlessMode
                  ? `<button type="button" style="border-color:var(--prism); background:#164e63;" data-action="enter-endless">${ui.enterEndlessBtn}</button>`
                  : ''
              }
              <button type="button" class="spin-btn" style="min-height:44px;" data-action="start-run">${ui.retryStageBtn}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'book') {
      const classes: ClassId[] = ['warrior', 'archer', 'spearman', 'mage', 'cavalry', 'duelist', 'jester'];
      const bookOdds = run ? computeSummonOdds(run, this.meta, 1) : null;
      const selectedUnits = this.catalog.allies.filter((u) => u.class === this.selectedBookClass);

      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Collection Book">
          <div class="modal-box book-modal">
            <div class="modal-header">
              <h2 class="modal-title">${ui.bookTitleModal}</h2>
              <button type="button" data-action="close-modal">${ui.close}</button>
            </div>
            <div class="book-pages">
              <div class="book-page">
                <h3 class="book-heading">${ui.book7Classes}</h3>
                <div class="book-class-list">
                  ${classes
                    .map((cls) => {
                      const starter = this.catalog.allies.find((u) => u.class === cls && u.tier === 1) ?? this.catalog.allies[0];
                      const clsCount = this.catalog.allies.filter((u) => u.class === cls).length;
                      const isActive = this.selectedBookClass === cls;
                      return `
                        <button type="button" class="book-class-btn ${isActive ? 'active' : ''}" data-action="select-book-class" data-cls="${cls}">
                          <img class="pixel-img" src="${this.slotIcons[cls] ?? ''}" alt="${getClassName(cls, lang)}" width="26" height="26" />
                          <img class="pixel-img" src="./${starter.assets.portrait}" alt="${starter.name}" width="26" height="26" />
                          <div style="min-width:0; flex:1;">
                            <strong>${getClassName(cls, lang)}</strong>
                            <div class="book-sub">${getRoleLabel(starter.role, lang)} | ${ui.unitsCount(clsCount)}</div>
                          </div>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
                <div class="book-odds-box">
                  <div style="font-family:var(--font-pixel); font-size:9px; color:var(--gold-hi); margin-bottom:4px;">${ui.liveSummonRates}</div>
                  <div><span style="color:#e2e8f0;">${getGradeLabel('normal', 1, lang)} (T1): ${bookOdds ? bookOdds.common.toFixed(2) : '81.88'}%</span> | <span style="color:#4ade80;">${getGradeLabel('advanced', 2, lang)} (T2): ${bookOdds ? bookOdds.uncommon.toFixed(2) : '15.00'}%</span></div>
                  <div><span style="color:#c084fc;">${getGradeLabel('rare', 3, lang)} (T3): ${bookOdds ? bookOdds.rare.toFixed(2) : '3.00'}%</span> | <span style="color:#fbbf24;">${getGradeLabel('legendary', 4, lang)} (T4): ${bookOdds ? bookOdds.legendary.toFixed(2) : '0.10'}%</span></div>
                  <div><span style="color:#67e8f9;">${getGradeLabel('prism', 5, lang)} (T5): ${bookOdds ? bookOdds.prism.toFixed(2) : '0.02'}% ${ui.prismJackpotNote}</span></div>
                </div>
              </div>
              <div class="book-page">
                <h3 class="book-heading">${ui.treeHeading(getClassName(this.selectedBookClass, lang))}</h3>
                <div class="book-roster-scroll">
                  ${RARITY_TIER_ORDER.map((tier) => {
                    const tierInfo = RARITY_BY_TIER[tier];
                    const tierUnits = selectedUnits.filter((u) => u.tier === tier);
                    if (tierUnits.length === 0) return '';
                    return `
                      <div class="book-tier-group">
                        <div class="book-tier-header" style="color:${tierInfo.cssColor};">
                          ${ui.tierRowLabel(getGradeLabel(tierInfo.id, tier, lang), tier, tierUnits.length)}
                        </div>
                        <div class="book-unit-grid">
                          ${tierUnits
                            .map(
                              (u) => `
                            <div class="book-unit-card" style="border-color:${tierInfo.borderCss};">
                              <img class="pixel-img" src="./${u.assets.portrait}" alt="${u.name}" width="26" height="26" />
                              <div style="min-width:0;">
                                <div class="book-unit-name" style="color:${tierInfo.cssColor};">${u.name}</div>
                                <div class="book-unit-meta">${u.faction ? getFactionText(u.faction, lang).name : ui.wildcard} | HP ${u.base_stats.hp} | ATK ${u.base_stats.atk}</div>
                              </div>
                            </div>
                          `
                            )
                            .join('')}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <p class="book-copy" style="margin-top:8px; margin-bottom:0;">
                  ${ui.bookBottomTip}
                </p>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'synergy') {
      const synMap = new Map(computeFactionSynergies(run?.units ?? [], this.catalog).map((s) => [s.faction, s]));
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Faction Synergies">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.synTitle}</h2>
              <button type="button" data-action="close-modal">${ui.close}</button>
            </div>
            <div class="choice-grid">
              ${Object.values(FACTIONS)
                .map((f) => {
                  const fText = getFactionText(f.id, lang);
                  const s = synMap.get(f.id);
                  const cnt = s?.count ?? 0;
                  const tier = s?.activeTier ?? 0;
                  return `
                    <div class="choice-card ${tier > 0 ? 'selected' : ''}" style="min-height:74px;">
                      <span class="choice-card-title">${fText.name} (${cnt} | T${tier})</span>
                      <span class="choice-card-desc">${fText.summary}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  private bindDomEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.action;
        if (!act) return;

        switch (act) {
          case 'spin':
            this.handleSpin();
            break;
          case 'nudge':
            this.handleNudge(Number(btn.dataset.col ?? 0) as 0 | 1 | 2, 1);
            break;
          case 'start-wave':
            this.handleStartWave();
            break;
          case 'toggle-absorb':
            this.toggleAbsorbMode();
            break;
          case 'lock-unit':
            this.toggleSelectedLock();
            break;
          case 'hold-absorb':
            this.handleHoldToAbsorb();
            break;
          case 'open-unit-detail':
            if (this.run && this.run.units.length > 0 && !hasPendingChoice(this.run)) {
              if (!this.run.selectedUnitUid || !this.run.units.some((u) => u.uid === this.run!.selectedUnitUid)) {
                this.run.selectedUnitUid = this.run.units[0].uid;
              }
              this.leftUnitPanelOpen = !this.leftUnitPanelOpen;
              this.unitStatsPopOpen = false;
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'close-unit-panel':
            this.leftUnitPanelOpen = false;
            this.unitStatsPopOpen = false;
            this.sound.playUiClick();
            this.render();
            break;
          case 'toggle-unit-stats-pop':
            this.unitStatsPopOpen = !this.unitStatsPopOpen;
            this.sound.playUiClick();
            this.render();
            break;
          case 'select-awake-tab':
            this.unitAwakeTab = Number(btn.dataset.tab ?? 0);
            this.sound.playUiClick();
            this.render();
            break;
          case 'toggle-rarity-pop':
            this.showRarityPop = !this.showRarityPop;
            this.sound.playUiClick();
            this.render();
            break;
          case 'toggle-foes-pop':
            this.showWaveFoes = !this.showWaveFoes;
            this.sound.playUiClick();
            this.render();
            break;
          case 'toggle-dps':
            this.dpsDrawerOpen = !this.dpsDrawerOpen;
            this.sound.playUiClick();
            this.render();
            break;
          case 'set-dps-tab':
            if (btn.dataset.tab) {
              this.dpsTab = btn.dataset.tab as DpsMetricTab;
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'open-core-draft':
            if (this.run?.pendingCoreDraft) {
              this.run.coreDraftMinimized = false;
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'minimize-core':
            if (this.run?.pendingCoreDraft) {
              this.run.coreDraftMinimized = true;
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'reroll-core':
            if (this.run) {
              if (rerollCoreDraft(this.run)) {
                this.sound.playUiClick();
              } else {
                this.showToast(localizeReason('NOT ENOUGH ESSENCE', this.lang));
              }
              this.render();
            }
            break;
          case 'open-title':
            this.openModal('title');
            break;
          case 'open-achievements':
            this.openModal('achievements');
            break;
          case 'select-mode':
            if (btn.dataset.mode === 'campaign' || btn.dataset.mode === 'endless') {
              this.selectedMode = btn.dataset.mode;
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'select-meta-node':
            if (btn.dataset.id) {
              this.focusedMetaNodeId = btn.dataset.id;
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'feed-donor':
            if (this.run && btn.dataset.donor && this.run.selectedUnitUid) {
              this.performAbsorb(this.run.selectedUnitUid, btn.dataset.donor);
            }
            break;
          case 'use-elixir-on-unit':
            if (this.run) {
              const elixirIdx = this.run.items.indexOf('absorb_elixir');
              if (elixirIdx !== -1) {
                const r = useInventoryItem(this.run, elixirIdx, this.meta, this.catalog);
                const ui = getUiStrings(this.lang);
                if (r.ok) {
                  this.sound.playAbsorb();
                  const sel = this.run.units.find((u) => u.uid === this.run!.selectedUnitUid);
                  if (sel) this.scene?.playAbsorbFx(sel.x, sel.y);
                  this.showToast(ui.toastItemUsed(getItemText('absorb_elixir', this.lang).name));
                } else {
                  this.sound.playUiClick();
                  this.showToast(localizeReason(r.message, this.lang));
                }
                this.render();
                this.scene?.syncFromBridge();
              }
            }
            break;
          case 'buy-class-manual':
            if (this.run && btn.dataset.id) {
              const offer = this.run.shopOffers.find((o) => o.offerId === btn.dataset.id);
              const r = buyShopOffer(this.run, btn.dataset.id, this.meta, this.catalog);
              const ui = getUiStrings(this.lang);
              const itemDef = offer ? ITEMS_BY_ID[offer.itemId] : null;
              if (r.ok && itemDef && itemDef.manualClass) {
                this.sound.playCoin();
                const locName = getItemText(itemDef.id, this.lang).name;
                const lv = this.run.manuals?.[itemDef.manualClass] ?? 1;
                this.showToast(ui.toastShopUpgraded(locName, lv));
              } else {
                this.sound.playUiClick();
                this.showToast(localizeReason(r.message, this.lang));
              }
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'toggle-speed':
            this.toggleSpeed();
            break;
          case 'toggle-lang':
            this.toggleLanguage();
            break;
          case 'toggle-auto':
            this.toggleAutoWave();
            break;
          case 'enter-endless':
            if (this.run && this.run.runResult?.won) {
              this.run.endlessMode = true;
              this.run.wave += 1;
              this.run.spinsThisWave = 0;
              this.run.phase = 'prep';
              this.run.runResult = null;
              this.activeModal = 'none';
              this.sound.playPromote();
              this.showToast(getUiStrings(this.lang).toastEndless(this.run.maxWaves));
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'toggle-shop':
            this.toggleShopView();
            break;
          case 'close-shop':
            this.toggleShopView('battle');
            break;
          case 'open-meta':
            this.openModal('meta');
            break;
          case 'open-settings':
            this.openModal('settings');
            break;
          case 'open-hub':
            this.openModal('hub');
            break;
          case 'open-ban':
            this.openModal('ban');
            break;
          case 'open-book':
            this.openModal('book');
            break;
          case 'select-book-class':
            if (btn.dataset.cls) {
              this.sound.playUiClick();
              this.selectedBookClass = btn.dataset.cls as ClassId;
              this.render();
            }
            break;
          case 'open-synergy':
            this.openModal('synergy');
            break;
          case 'close-modal':
            this.sound.playUiClick();
            this.activeModal = this.returnModal;
            this.returnModal = 'none';
            this.render();
            break;
          case 'select-stage':
            this.sound.playUiClick();
            this.selectedStage = (btn.dataset.id as StageId) ?? 'open_forest';
            this.render();
            break;
          case 'select-diff':
            this.sound.playUiClick();
            this.selectedDifficulty = (btn.dataset.diff as Difficulty) ?? 'normal';
            this.render();
            break;
          case 'start-run':
            this.startNewRunFromHub();
            break;
          case 'select-offer':
            if (this.run && btn.dataset.id) {
              const id = btn.dataset.id;
              const offer = this.run.shopOffers.find((o) => o.offerId === id);
              const canSecondTapBuy = Boolean(
                offer &&
                  !offer.purchased &&
                  !hasPendingChoice(this.run) &&
                  this.run.essence >= offer.costEssence &&
                  this.selectedShopOfferId === id
              );
              if (canSecondTapBuy) {
                this.handleBuyOffer(id);
              } else {
                this.selectedShopOfferId = id;
                this.sound.playUiClick();
                this.triggerShopMerchantReaction();
                this.render();
              }
            }
            break;
          case 'confirm-buy-offer':
          case 'buy-offer':
            if (this.run && btn.dataset.id) {
              this.handleBuyOffer(btn.dataset.id);
            }
            break;
          case 'reroll-shop':
            if (this.run && rerollShop(this.run)) {
              this.sound.playUiClick();
              this.triggerShopMerchantReaction();
              this.selectedShopOfferId =
                this.run.shopOffers.find((o) => !o.purchased)?.offerId ?? null;
              this.render();
            }
            break;
          case 'inspect-item':
            if (this.run) {
              const idx = Number(btn.dataset.idx ?? -1);
              const itemId = this.run.items[idx];
              if (itemId) {
                const itTxt = getItemText(itemId, this.lang);
                this.sound.playUiClick();
                this.inspectedDockTip = {
                  title: itTxt.name,
                  body: itTxt.desc,
                  itemIdx: idx,
                  canUse: this.run.phase === 'prep' && !hasPendingChoice(this.run)
                };
                this.render();
              }
            }
            break;
          case 'inspect-relic':
            if (btn.dataset.tipTitle) {
              this.sound.playUiClick();
              this.inspectedDockTip = {
                title: btn.dataset.tipTitle,
                body: btn.dataset.tipBody ?? ''
              };
              this.render();
            }
            break;
          case 'close-dock-tip':
            this.sound.playUiClick();
            this.inspectedDockTip = null;
            this.render();
            break;
          case 'confirm-use-item':
          case 'use-item':
            this.handleUseItem(Number(btn.dataset.idx ?? -1));
            break;
          case 'pick-core':
            if (this.run && btn.dataset.id) {
              selectCoreChoice(this.run, btn.dataset.id, this.meta, this.catalog);
              this.sound.playPromote();
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'pick-promo':
            if (this.run?.pendingPromotion && btn.dataset.id) {
              resolvePromotionDecision(this.run, btn.dataset.id, this.meta, this.catalog);
              this.sound.playPromote();
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'resolve-imprint':
            if (
              this.run &&
              (btn.dataset.mode === 'graft' ||
                btn.dataset.mode === 'replace' ||
                btn.dataset.mode === 'convert' ||
                btn.dataset.mode === 'cancel')
            ) {
              const slotIdx = Number(btn.dataset.slot ?? 0);
              resolveImprintDecision(
                this.run,
                btn.dataset.mode,
                this.meta,
                this.catalog,
                slotIdx
              );
              this.sound.playUiClick();
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'pick-awakening':
            if (this.run && btn.dataset.id) {
              resolveAwakeningDecision(this.run, btn.dataset.id, this.meta, this.catalog);
              this.sound.playPromote();
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'set-ban':
            if (this.run && btn.dataset.sym) {
              this.run.bannedSymbol = btn.dataset.sym as SlotSymbol;
              this.sound.playUiClick();
              this.activeModal = 'none';
              this.render();
            }
            break;
          case 'buy-meta': {
            const id = btn.dataset.id;
            if (id) {
              const res = buyMetaUpgrade(this.meta, id);
              if (res.ok) {
                writeMetaSave(this.meta);
                this.sound.playPromote();
                this.render();
              } else if (res.reason) {
                this.showToast(localizeReason(res.reason, this.lang));
              }
            }
            break;
          }
          case 'toggle-flash':
            this.meta.settings.reduceFlash = !this.meta.settings.reduceFlash;
            writeMetaSave(this.meta);
            this.scene?.syncFromBridge();
            this.render();
            break;
          case 'reset-save':
            this.meta = resetMetaSave();
            document.documentElement.lang = this.lang;
            this.sound.applySettings(this.meta.settings);
            this.showToast(getUiStrings(this.lang).toastResetSave);
            this.render();
            break;
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-tip-title]').forEach((el) => {
      const updateTip = () => {
        const titleEl = this.root.querySelector('#shop-tip-title');
        const bodyEl = this.root.querySelector('#shop-tip-body');
        if (titleEl && bodyEl) {
          titleEl.textContent = el.dataset.tipTitle ?? '';
          bodyEl.textContent = el.dataset.tipBody ?? '';
        }
        if (el.classList.contains('shop-offer-slot') && el.dataset.id) {
          const buyBtn = this.root.querySelector<HTMLButtonElement>('[data-action="confirm-buy-offer"]');
          const tipCard = this.root.querySelector<HTMLElement>('.shop-tooltip-card');
          if (tipCard && el.dataset.sold !== '1') {
            if (buyBtn) {
              const cost = Number(el.dataset.cost ?? 0);
              const canBuy = el.dataset.canBuy === '1';
              const ui = getUiStrings(this.lang);
              buyBtn.dataset.id = el.dataset.id;
              buyBtn.disabled = !canBuy;
              buyBtn.textContent = canBuy ? ui.shopBuyBtn(cost) : ui.shopNeedEssence;
              buyBtn.style.display = 'inline-flex';
            }
          } else if (buyBtn && el.dataset.sold === '1') {
            buyBtn.style.display = 'none';
          }
        }
      };
      el.addEventListener('mouseenter', updateTip);
      el.addEventListener('focus', updateTip);
    });

    this.root.querySelectorAll<HTMLInputElement>('input[data-setting]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.setting as
          | 'masterVolume'
          | 'sfxVolume'
          | 'musicVolume'
          | 'shakeStrength';
        const val = Number(inp.value);
        this.meta.settings[key] = val;
        this.sound.applySettings(this.meta.settings);
        const labelVal = this.root.querySelector(`[data-setting-val="${key}"]`);
        if (labelVal) labelVal.textContent = `${Math.round(val * 100)}%`;
        this.scene?.syncFromBridge();
      });
      inp.addEventListener('change', () => {
        writeMetaSave(this.meta);
      });
    });
  }
}
