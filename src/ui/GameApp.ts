import { SoundEngine } from '../audio/SoundEngine';
import { CORES_BY_ID } from '../data/cores';
import { FACTIONS } from '../data/factions';
import { getRosterCatalog } from '../data/fallbackRoster';
import {
  getAwakeningText,
  getClassName,
  getCoreCategoryLabel,
  getCoreText,
  getDifficultyLabel,
  getFactionText,
  getGradeLabel,
  getImprintRarityLabel,
  getImprintText,
  getItemText,
  getMetaNodeText,
  getRoleLabel,
  getStageText,
  getUiStrings,
  localizeReason
} from '../data/i18n';
import { IMPRINTS_BY_ID } from '../data/imprints';
import { ITEMS_BY_ID } from '../data/items';
import { META_TREE } from '../data/metaTree';
import { AWAKENING_THRESHOLDS, computeAbsorbGain, getImprintSlotsForTier, hasPendingChoice } from '../data/progression';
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
  upgradeSlotLuck,
  useInventoryItem
} from '../systems/RunManager';
import { loadMetaSave, resetMetaSave, writeMetaSave } from '../systems/SaveSystem';
import {
  ALL_SYMBOLS,
  canSpin,
  computeSummonOdds,
  executeSpin,
  getSlotLuckUpgradeCost,
  getSpinCost,
  MAX_SLOT_LUCK_LV,
  nudgeColumn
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

type ActiveModal =
  | 'none'
  | 'hub'
  | 'meta'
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
  private activeModal: ActiveModal = 'hub';
  private stageView: StageView = 'battle';
  private selectedBookClass: ClassId = 'warrior';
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
    this.activeModal = 'hub';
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
        if (openDetails && !hasPendingChoice(this.run)) {
          this.activeModal = 'unit';
        }
        this.sound.playUiClick();
        this.render();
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
    this.activeModal = 'none';
    this.stageView = 'battle';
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
    this.render();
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
    const luckCost = run ? getSlotLuckUpgradeCost(run) : 120;
    const luckMaxed = (run?.slotLuckLv ?? 0) >= MAX_SLOT_LUCK_LV;
    const nextLuckOdds =
      run && !luckMaxed
        ? computeSummonOdds({ ...run, slotLuckLv: run.slotLuckLv + 1 }, this.meta, 1)
        : null;
    const formatSignedDelta = (val: number, digits: number) =>
      `${val >= 0 ? '+' : ''}${val.toFixed(digits)}%`;
    const nextLuckDeltaText =
      liveOdds && nextLuckOdds
        ? `T2 ${formatSignedDelta(nextLuckOdds.uncommon - liveOdds.uncommon, 1)} | T3 ${formatSignedDelta(nextLuckOdds.rare - liveOdds.rare, 1)} | T4 ${formatSignedDelta(nextLuckOdds.legendary - liveOdds.legendary, 2)} | T5 ${formatSignedDelta(nextLuckOdds.prism - liveOdds.prism, 2)}`
        : '';
    const selectedRarity = selectedDef ? getRarityDisplay(selectedDef.grade, selectedDef.tier) : null;
    const isShopOpen = Boolean(run && run.phase === 'prep' && this.stageView === 'shop');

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

    // Default tooltip inside Skeleton Shop
    const firstOffer = run?.shopOffers.find((o) => !o.purchased) ?? run?.shopOffers[0];
    const firstOfferDef = firstOffer ? ITEMS_BY_ID[firstOffer.itemId] : null;
    const firstOfferText = firstOfferDef ? getItemText(firstOfferDef.id, lang) : null;
    const firstOfferLv =
      firstOfferDef?.manualClass && run ? (run.manuals?.[firstOfferDef.manualClass] ?? 0) : 0;
    const defaultTipTitle = firstOfferText?.name ?? ui.skeletonMerchantDefault;
    const defaultTipBody = firstOfferText
      ? `${firstOfferText.desc}${firstOfferDef?.manualClass ? ` (Lv.${firstOfferLv})` : ''}`
      : ui.skeletonMerchantHint;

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
                <button type="button" class="strip-book-btn" data-action="open-book" aria-label="${ui.bookTitle}" title="${ui.bookTitle}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_book.png" alt="Book" width="18" height="18" />
                </button>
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
                <button
                  type="button"
                  class="slot-lever-btn ${this.isSpinning ? 'pulled' : ''}"
                  data-action="spin"
                  ${!spinCheck.ok || this.isSpinning ? 'disabled' : ''}
                  aria-label="${ui.pullLeverLabel} (${spinCost}g)"
                  title="${ui.pullLeverLabel} (${spinCost}G) [Space]"
                >
                  <span class="lever-knob"></span>
                  <span class="lever-shaft"></span>
                  <span class="lever-base"></span>
                </button>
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

                <div class="odds-strip ${run?.goldenLeverActive ? 'lever-hot' : ''}" title="${ui.oddsTitle}">
                  <span style="color:#e2e8f0;">T1 ${liveOdds ? liveOdds.common.toFixed(1) : '81.9'}%</span>
                  <span style="color:#4ade80;">T2 ${liveOdds ? liveOdds.uncommon.toFixed(1) : '15.0'}%</span>
                  <span style="color:#c084fc;">T3 ${liveOdds ? liveOdds.rare.toFixed(1) : '3.0'}%</span>
                  <span style="color:#fbbf24;">T4 ${liveOdds ? liveOdds.legendary.toFixed(2) : '0.10'}%</span>
                  <span style="color:#67e8f9;">T5 ${liveOdds ? liveOdds.prism.toFixed(2) : '0.02'}%</span>
                </div>

                <div class="core-meter" title="${ui.coreMeterTip}">
                  <span>${ui.coreMeterLabel}</span>
                  <div class="meter-bar" aria-hidden="true">
                    <div class="meter-fill" style="width:${Math.min(100, ((run?.spinsTowardCore ?? 0) / (run?.coreInterval ?? 4)) * 100)}%"></div>
                  </div>
                  <span>${run?.spinsTowardCore ?? 0}/${run?.coreInterval ?? 4}</span>
                </div>

                <div class="cabinet-actions">
                  <button
                    type="button"
                    class="spin-btn"
                    data-action="spin"
                    ${!spinCheck.ok || this.isSpinning ? 'disabled' : ''}
                  >
                    ${
                      this.isSpinning
                        ? ui.spinning
                        : spinCheck.ok
                          ? ui.spinBtn(spinCost)
                          : overCap
                            ? ui.capExceedShort
                            : localizeReason(spinCheck.reason ?? ui.toastCannotSpin, lang)
                    }
                  </button>
                  <button
                    type="button"
                    class="start-wave-btn ${isDangerWave ? 'judgment' : ''}"
                    data-action="start-wave"
                    ${!run || run.phase !== 'prep' || run.units.length === 0 || pendingBlocked ? 'disabled' : ''}
                  >
                    ${
                      run?.phase === 'combat'
                        ? ui.fighting
                        : waveStatus.isBoss
                          ? ui.bossFightBtn
                          : waveStatus.isJudgment
                            ? ui.hordeFightBtn
                            : ui.fightBtn
                    }
                  </button>
                  <button
                    type="button"
                    class="${run?.absorbMode ? 'toggle-active' : ''}"
                    data-action="toggle-absorb"
                    ${!run || run.phase !== 'prep' ? 'disabled' : ''}
                  >
                    ${run?.absorbMode ? ui.absorbOn : ui.absorbOff}
                  </button>
                  <button
                    type="button"
                    class="luck-btn"
                    data-action="upgrade-luck"
                    title="${luckMaxed ? ui.luckMaxTip : ui.nextLuckNote((run?.slotLuckLv ?? 0) + 1, nextLuckDeltaText)}"
                    ${!run || run.phase !== 'prep' || luckMaxed || pendingBlocked || run.gold < luckCost ? 'disabled' : ''}
                  >
                    ${luckMaxed ? ui.luckMaxBtn(MAX_SLOT_LUCK_LV) : ui.luckBtn(run?.slotLuckLv ?? 0, MAX_SLOT_LUCK_LV, luckCost)}
                  </button>
                </div>
              </div>
            </section>

            <section class="item-tray" aria-label="Items Tray">
              <div class="item-tray-grid">
                ${Array.from({ length: 8 }, (_, slotIdx) => {
                  const st = itemStacks[slotIdx];
                  if (!st) {
                    return `<div class="item-slot empty" aria-hidden="true"></div>`;
                  }
                  const item = ITEMS_BY_ID[st.itemId];
                  const itemText = getItemText(st.itemId, lang);
                  return `
                    <button
                      type="button"
                      class="item-slot filled"
                      data-action="use-item"
                      data-idx="${st.firstIdx}"
                      data-tip-title="${itemText.name}"
                      data-tip-body="${itemText.desc}"
                      title="${itemText.name}: ${itemText.desc}"
                      ${!run || run.phase !== 'prep' || pendingBlocked ? 'disabled' : ''}
                    >
                      <img class="pixel-img" src="./${item?.icon ?? 'assets/ui/items/fate_stone_basic.png'}" alt="${itemText.name}" width="26" height="26" />
                      ${st.count > 1 ? `<span class="slot-qty">${st.count}</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
              <div class="tray-side-cap" title="${ui.trayCapTip}">${itemStacks.length}/8</div>
            </section>
          </div>

          <section class="right-stage-area" aria-label="2D Battlefield and Controls">
            <div class="battle-stage-row">
              <div class="parchment-bezel">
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
                  <div class="art-status" id="combat-wave-status">
                    ${
                      isShopOpen
                        ? ui.prepShopTag
                        : run?.phase === 'combat'
                          ? ui.engagingWave
                          : ui.nextCheck(nextCheckWave)
                    }
                  </div>
                </div>

                <div class="stage-viewport-wrap">
                  <div id="battle-canvas-mount" class="canvas-mount ${isShopOpen ? 'stage-hidden' : ''}"></div>
                  ${
                    isShopOpen && run
                      ? `
                    <div class="skeleton-shop-view" role="region" aria-label="Skeleton Shop">
                      <img class="pixel-img shop-bg-img" src="./assets/ui/skeleton_shop_bg.png" alt="${ui.skeletonMerchantDefault}" />
                      <div class="shop-tooltip-card">
                        <div id="shop-tip-title" class="shop-tip-title">${defaultTipTitle}</div>
                        <div id="shop-tip-body" class="shop-tip-body">${defaultTipBody}</div>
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
                              return `
                                <button
                                  type="button"
                                  class="shop-offer-slot ${offer.purchased ? 'sold' : ''}"
                                  data-action="buy-offer"
                                  data-id="${offer.offerId}"
                                  data-tip-title="${itemText.name}"
                                  data-tip-body="${tipBody}"
                                  ${!affordable ? 'disabled' : ''}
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
                <button type="button" class="side-tab dark" data-action="open-synergy" title="${ui.synTitle}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_syn.png" alt="" width="18" height="18" />
                  <span>${ui.tabSyn}</span>
                </button>
                <button type="button" class="side-tab dark" data-action="open-meta" title="${ui.metaTitle}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_tree.png" alt="" width="18" height="18" />
                  <span>${ui.tabTree}</span>
                </button>
                <button type="button" class="side-tab cream" data-action="open-book" title="${ui.bookTitle}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_book.png" alt="" width="18" height="18" />
                  <span>${ui.tabBook}</span>
                </button>
                <button type="button" class="side-tab cream ${isShopOpen ? 'active-tab' : ''}" data-action="toggle-shop" ${!run || run.phase !== 'prep' ? 'disabled' : ''} title="${ui.shopHint}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_shop_bag.png" alt="" width="18" height="18" />
                  <span>${ui.tabShop}</span>
                </button>
                <button type="button" class="side-tab cream" data-action="open-hub" title="${ui.stageHubBtn}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_stage_scroll.png" alt="" width="18" height="18" />
                  <span>${ui.tabStage}</span>
                </button>
                <button type="button" class="side-tab cream fight ${isDangerWave ? 'danger' : ''}" data-action="start-wave" ${!run || run.phase !== 'prep' || run.units.length === 0 || pendingBlocked ? 'disabled' : ''} title="${ui.fightBtn}">
                  <img class="pixel-img" src="./assets/ui/icons/btn_swords.png" alt="" width="18" height="18" />
                  <span>${ui.tabFight}</span>
                </button>
              </nav>
            </div>

            <div class="bottom-dock">
              <div class="core-sockets" aria-label="Active Manuals and Cores">
                <div class="dock-label">${ui.relicsLabel(relicSockets.length)}</div>
                <div class="sockets-row">
                  ${Array.from({ length: 6 }, (_, i) => {
                    const rel = relicSockets[i];
                    if (!rel) return `<div class="relic-socket empty" title="${ui.emptySocketTip}"></div>`;
                    return `
                      <div
                        class="relic-socket filled ${rel.colorClass}"
                        tabindex="0"
                        data-tip-title="${rel.name}"
                        data-tip-body="${rel.desc}"
                        title="${rel.name}: ${rel.desc}"
                      >
                        <img class="pixel-img" src="./${rel.icon}" alt="${rel.name}" width="26" height="26" />
                        ${rel.badge ? `<span class="relic-lv">${rel.badge}</span>` : ''}
                      </div>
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

              <div class="unit-inspector" aria-label="Selected Unit Inspector">
                ${
                  selectedUnit && selectedDef && selectedStats
                    ? (() => {
                        const impMax = Math.min(
                          selectedDef.imprint_slots,
                          getImprintSlotsForTier(selectedDef.tier)
                        );
                        const awakeUnlocked = (this.meta.upgrades['dormant_power'] ?? 0) > 0;
                        const awakeNames = selectedUnit.awakenings
                          .map((id) => getAwakeningText(id, lang).name);
                        const awakeText = !awakeUnlocked
                          ? ui.awakeDormantLocked
                          : selectedDef.tier < 3
                            ? ui.awakeUnlockTier3
                            : awakeNames.length > 0
                              ? awakeNames.join(', ')
                              : ui.awakeReady;
                        const promoDisplay =
                          selectedDef.tier >= 5 || selectedUnit.promoGoal <= 0
                            ? `<strong style="color:#67e8f9;">${ui.maxTier}</strong>`
                            : `${ui.promoLabel} ${selectedUnit.promoXp}/${selectedUnit.promoGoal}`;
                        const selGradeLabel = getGradeLabel(selectedDef.grade, selectedDef.tier, lang);
                        const selFactionName = selectedDef.faction
                          ? getFactionText(selectedDef.faction, lang).name
                          : ui.wildcard;
                        return `
                  <div class="inspector-head">
                    <img class="pixel-img portrait-frame" src="./${selectedDef.assets.portrait}" alt="${selectedDef.name}" width="32" height="32" />
                    <div class="inspector-meta">
                      <div class="card-title">
                        <span style="color:${selectedRarity?.cssColor ?? 'var(--gold-hi)'};">${selectedDef.name} [T${selectedDef.tier} ${selGradeLabel}]</span>
                        <span>${getClassName(selectedDef.class, lang)} | ${selFactionName}</span>
                      </div>
                      <div class="inspector-stats">
                        <span>${ui.absorbLv}${selectedUnit.absorbLv} | ${promoDisplay} | ${ui.impLabel} ${selectedUnit.imprints.length}/${impMax}</span>
                        <span>HP ${Math.round(selectedUnit.hp)}/${selectedStats.maxHp} | ATK ${selectedStats.atk} | SPD ${selectedStats.atkSpeed}/s | CRIT ${Math.round(selectedStats.crit * 100)}%</span>
                        <span class="insp-sub">${ui.impLabel}: ${
                          selectedUnit.imprints.length > 0
                            ? selectedUnit.imprints
                                .map((id) => {
                                  const imp = IMPRINTS_BY_ID[id];
                                  if (!imp) return id;
                                  const impLoc = getImprintText(id, lang);
                                  const impRar = getImprintRarityLabel(imp.tier, lang);
                                  return `<span style="color:${imp.color};" title="${impLoc.desc}">${impLoc.name} [${impRar}]</span>`;
                                })
                                .join(', ')
                            : ui.none
                        } | ${ui.awakeLabel}: ${awakeText}</span>
                      </div>
                    </div>
                  </div>
                  <div class="inspector-actions">
                    <button type="button" data-action="open-unit-detail">
                      ${ui.detailsBtn}
                    </button>
                    <button type="button" data-action="lock-unit" class="${selectedUnit.locked ? 'toggle-active' : ''}" ${run?.phase !== 'prep' ? 'disabled' : ''}>
                      ${selectedUnit.locked ? ui.lockedBtn : ui.lockBtn}
                    </button>
                    <button type="button" data-action="hold-absorb" ${run?.phase !== 'prep' || pendingBlocked || (run?.units.filter((u) => !u.locked && u.uid !== selectedUnit.uid).length ?? 0) === 0 ? 'disabled' : ''}>
                      ${ui.absorbAllBtn}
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

    // Priority blocking gameplay choices (Core Draft / Imprint / Promotion / Awakening)
    if (run?.pendingCoreDraft) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Core Draft">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.coreDraftTitle}</h2>
            </div>
            <div class="choice-grid">
              ${run.pendingCoreDraft
                .map((c) => {
                  const cText = getCoreText(c.id, lang);
                  return `
                <button type="button" class="choice-card" data-action="pick-core" data-id="${c.id}">
                  <span class="choice-card-title">${cText.name} (${getCoreCategoryLabel(c.category, lang)})</span>
                  <span class="choice-card-desc">${cText.desc}</span>
                </button>
              `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (run?.pendingPromotion) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Unit Promotion">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.promoChoiceTitle}</h2>
            </div>
            <div class="choice-grid">
              ${run.pendingPromotion.options
                .map((optId) => {
                  const def = this.catalog.alliesById[optId];
                  const fac = def?.faction ? getFactionText(def.faction, lang) : null;
                  const rar = def ? getRarityDisplay(def.grade, def.tier) : RARITY_BY_TIER[2];
                  const gLabel = def ? getGradeLabel(def.grade, def.tier, lang) : rar.label;
                  return `
                    <button type="button" class="choice-card" data-action="pick-promo" data-id="${optId}">
                      <span class="choice-card-title" style="color:${rar.cssColor};">${def?.name ?? optId}</span>
                      <span class="choice-card-desc">
                        T${def?.tier ?? 2} ${gLabel} ${fac ? fac.name : ''} | ATK ${def?.base_stats.atk} | HP ${def?.base_stats.hp}
                        ${fac ? `(${fac.summary})` : ''}
                      </span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (run?.pendingImprint) {
      const imp = IMPRINTS_BY_ID[run.pendingImprint.imprintId];
      const impText = getImprintText(run.pendingImprint.imprintId, lang);
      const impRar = imp ? ` [${getImprintRarityLabel(imp.tier, lang)}]` : '';
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Imprint Inherit or Convert">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.imprintFoundTitle(`${impText.name}${impRar}`)}</h2>
            </div>
            <p style="margin:0; font-size:12px;">${impText.desc}</p>
            <div class="choice-grid">
              <button type="button" class="choice-card" data-action="resolve-imprint" data-mode="graft" ${!run.pendingImprint.canGraft ? 'disabled' : ''}>
                <span class="choice-card-title">${ui.graftTitle}</span>
                <span class="choice-card-desc">${run.pendingImprint.canGraft ? ui.graftDescOk : ui.graftDescFull}</span>
              </button>
              <button type="button" class="choice-card" data-action="resolve-imprint" data-mode="convert">
                <span class="choice-card-title">${ui.convertTitle(run.pendingImprint.convertBonusLv)}</span>
                <span class="choice-card-desc">${ui.convertDesc}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    if (run?.pendingAwakening) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Unit Awakening">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.awakeningTitle(run.pendingAwakening.threshold)}</h2>
            </div>
            <div class="choice-grid">
              ${run.pendingAwakening.options
                .map((card) => {
                  const aText = getAwakeningText(card.id, lang);
                  return `
                <button type="button" class="choice-card" data-action="pick-awakening" data-id="${card.id}">
                  <span class="choice-card-title">${aText.name}</span>
                  <span class="choice-card-desc">${aText.desc}</span>
                </button>
              `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'hub') {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Campaign Hub">
          <div class="modal-box">
            <div class="modal-header">
              <h1 class="modal-title" style="font-size:15px;">${ui.hubTitle}</h1>
              <div class="top-group">
                <button type="button" class="top-btn" data-action="toggle-lang" aria-label="Switch language TH or EN">${lang === 'th' ? 'TH' : 'EN'}</button>
                <span class="stat-chip gold">${lang === 'th' ? `ออริจิไนต์: ${this.meta.originite}` : `ORIGINITE: ${this.meta.originite}`}</span>
              </div>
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
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Originite Upgrade Tree">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${ui.metaTitle}</h2>
              <div class="top-group">
                <span class="stat-chip gold">${lang === 'th' ? `ออริจิไนต์: ${this.meta.originite}` : `ORIGINITE: ${this.meta.originite}`}</span>
                <button type="button" data-action="close-modal">${ui.close}</button>
              </div>
            </div>
            <div class="choice-grid">
              ${META_TREE.map((node) => {
                const nText = getMetaNodeText(node.id, lang);
                const rank = this.meta.upgrades[node.id] ?? 0;
                const reqOk = !node.requires || (this.meta.upgrades[node.requires] ?? 0) > 0;
                const reqName = node.requires ? getMetaNodeText(node.requires, lang).name : '';
                const maxed = rank >= node.maxRank;
                const cost = node.cost + rank * 3;
                const canBuy = reqOk && !maxed && this.meta.originite >= cost;
                return `
                  <button type="button" class="choice-card" data-action="buy-meta" data-id="${node.id}" ${!canBuy ? 'disabled' : ''}>
                    <span class="choice-card-title">${nText.name} (${rank}/${node.maxRank})</span>
                    <span class="choice-card-desc">${nText.desc}${!reqOk ? ` (${ui.requiresPrefix}: ${reqName})` : ''}</span>
                    <span style="font-size:11px; color:var(--gold-hi);">${maxed ? ui.maxedLabel : ui.costOriginite(cost)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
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
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">${run.runResult.won ? ui.victoryTitle : ui.defeatTitle}</h2>
            </div>
            <p style="margin:0; font-size:13px;">${localizeReason(run.runResult.reason, lang)}</p>
            <div class="top-group">
              <span class="stat-chip">${ui.wavesClearedStat(run.runResult.wavesCleared, run.maxWaves)}</span>
              <span class="stat-chip gold">${ui.originiteEarnedStat(run.runResult.originiteEarned)}</span>
            </div>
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
      const luckLv = run?.slotLuckLv ?? 0;
      const luckMaxed = luckLv >= MAX_SLOT_LUCK_LV;
      const nextBookOdds =
        run && !luckMaxed
          ? computeSummonOdds({ ...run, slotLuckLv: luckLv + 1 }, this.meta, 1)
          : null;
      const fmtDelta = (d: number, digits: number) => `${d >= 0 ? '+' : ''}${d.toFixed(digits)}%`;
      const deltaBookText =
        bookOdds && nextBookOdds
          ? `T2 ${fmtDelta(nextBookOdds.uncommon - bookOdds.uncommon, 1)} | T3 ${fmtDelta(nextBookOdds.rare - bookOdds.rare, 1)} | T4 ${fmtDelta(nextBookOdds.legendary - bookOdds.legendary, 2)} | T5 ${fmtDelta(nextBookOdds.prism - bookOdds.prism, 2)}`
          : '';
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
                  <div style="font-family:var(--font-pixel); font-size:9px; color:var(--gold-hi); margin-bottom:4px;">${ui.liveSummonRates}${run ? ` (Lv.${luckLv}/${MAX_SLOT_LUCK_LV})` : ''}</div>
                  <div><span style="color:#e2e8f0;">${getGradeLabel('normal', 1, lang)} (T1): ${bookOdds ? bookOdds.common.toFixed(2) : '81.88'}%</span> | <span style="color:#4ade80;">${getGradeLabel('advanced', 2, lang)} (T2): ${bookOdds ? bookOdds.uncommon.toFixed(2) : '15.00'}%</span></div>
                  <div><span style="color:#c084fc;">${getGradeLabel('rare', 3, lang)} (T3): ${bookOdds ? bookOdds.rare.toFixed(2) : '3.00'}%</span> | <span style="color:#fbbf24;">${getGradeLabel('legendary', 4, lang)} (T4): ${bookOdds ? bookOdds.legendary.toFixed(2) : '0.10'}%</span></div>
                  <div><span style="color:#67e8f9;">${getGradeLabel('prism', 5, lang)} (T5): ${bookOdds ? bookOdds.prism.toFixed(2) : '0.02'}% ${ui.prismJackpotNote}</span></div>
                  ${nextBookOdds ? `<div style="margin-top:3px; color:#bae6fd; font-size:9px;">${ui.nextLuckNote(luckLv + 1, deltaBookText)}</div>` : ''}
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

    if (this.activeModal === 'unit' && run) {
      const unit = run.units.find((u) => u.uid === run.selectedUnitUid) ?? run.units[0] ?? null;
      const def = unit ? this.catalog.alliesById[unit.defId] ?? this.catalog.allies[0] : null;
      if (unit && def) {
        const stats = computeUnitStats(unit, run, this.meta, this.catalog);
        const rar = getRarityDisplay(def.grade, def.tier);
        const gLabel = getGradeLabel(def.grade, def.tier, lang);
        const clsName = getClassName(def.class, lang);
        const facName = def.faction ? getFactionText(def.faction, lang).name : ui.wildcard;
        const roleName = getRoleLabel(def.role, lang);
        const impMax = Math.min(def.imprint_slots, getImprintSlotsForTier(def.tier));
        const promoPct =
          def.tier >= 5 || unit.promoGoal <= 0
            ? 100
            : Math.min(100, Math.round((unit.promoXp / unit.promoGoal) * 100));
        const manualLv = run.manuals?.[def.class] ?? 0;
        const manualItem = def.class !== 'jester' ? ITEMS_BY_ID[`manual_${def.class}`] : null;
        const matchingManualOffer = run.shopOffers.find(
          (o) => !o.purchased && o.itemId === `manual_${def.class}`
        );
        const elixirCount = run.items.filter((id) => id === 'absorb_elixir').length;
        const donors = run.units
          .filter((d) => d.uid !== unit.uid && !d.locked)
          .sort((a, b) => {
            const ta = this.catalog.alliesById[a.defId]?.tier ?? 1;
            const tb = this.catalog.alliesById[b.defId]?.tier ?? 1;
            if (ta !== tb) return ta - tb;
            return a.absorbLv - b.absorbLv;
          });
        const awakeUnlocked = (this.meta.upgrades['dormant_power'] ?? 0) > 0;
        const extraBonuses: string[] = [];
        if (stats.waveStartShieldPct > 0) extraBonuses.push(`${ui.statShield} +${Math.round(stats.waveStartShieldPct * 100)}%`);
        if (stats.lifesteal > 0) extraBonuses.push(`${ui.statLifesteal} +${Math.round(stats.lifesteal * 100)}%`);
        if (stats.damageReduction > 0) extraBonuses.push(`${ui.statDr} -${Math.round(stats.damageReduction * 100)}%`);

        return `
          <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${ui.unitPanelTitle}">
            <div class="modal-box unit-detail-modal">
              <div class="modal-header unit-detail-head">
                <div class="ud-title-group">
                  <img class="pixel-img ud-portrait" style="border-color:${rar.borderCss};" src="./${def.assets.portrait}" alt="${def.name}" width="56" height="56" />
                  <div>
                    <h2 class="modal-title" style="color:${rar.cssColor};">${def.name} [T${def.tier} ${gLabel}]</h2>
                    <div class="ud-subtitle">${clsName} | ${facName} | ${roleName}</div>
                  </div>
                </div>
                <div class="top-group">
                  <button type="button" data-action="lock-unit" class="${unit.locked ? 'toggle-active' : ''}" ${run.phase !== 'prep' ? 'disabled' : ''}>
                    ${unit.locked ? ui.lockedBtn : ui.lockBtn}
                  </button>
                  <button type="button" data-action="close-modal">${ui.close}</button>
                </div>
              </div>

              <div class="unit-detail-grid">
                <div class="ud-col">
                  <section class="ud-card">
                    <h3 class="ud-sec-title">${ui.levelPromoSection}</h3>
                    <div class="ud-lv-row">
                      <span class="ud-lv-pill">${ui.absorbLv}${unit.absorbLv}</span>
                      <span class="ud-lv-bonus">ATK +${(unit.absorbLv - 1) * 16}% | HP +${(unit.absorbLv - 1) * 14}%</span>
                    </div>
                    <div class="ud-promo-wrap">
                      <div class="ud-promo-labels">
                        <span>${def.tier >= 5 || unit.promoGoal <= 0 ? ui.maxTier : ui.promoLabel}</span>
                        <span>${def.tier >= 5 || unit.promoGoal <= 0 ? 'MAX' : `${unit.promoXp}/${unit.promoGoal}`}</span>
                      </div>
                      <div class="ud-promo-bar">
                        <div class="ud-promo-fill ${def.tier >= 5 ? 'maxed' : ''}" style="width:${promoPct}%"></div>
                      </div>
                    </div>
                    <div class="ud-sub-heading">${ui.nextPromoSection}</div>
                    ${
                      def.tier >= 5 || def.promotes_to.length === 0
                        ? `<div class="ud-muted">${ui.maxTierReached}</div>`
                        : `<div class="ud-evo-list">${def.promotes_to
                            .map((tid) => {
                              const tDef = this.catalog.alliesById[tid];
                              if (!tDef) return '';
                              const tRar = getRarityDisplay(tDef.grade, tDef.tier);
                              const tGrade = getGradeLabel(tDef.grade, tDef.tier, lang);
                              const tFac = tDef.faction ? getFactionText(tDef.faction, lang).name : ui.wildcard;
                              return `
                                <div class="ud-evo-chip" style="border-color:${tRar.borderCss};">
                                  <img class="pixel-img" src="./${tDef.assets.portrait}" alt="${tDef.name}" width="28" height="28" />
                                  <div style="min-width:0;">
                                    <div style="color:${tRar.cssColor}; font-weight:700; font-size:11px;">${tDef.name}</div>
                                    <div class="ud-muted" style="font-size:10px;">T${tDef.tier} ${tGrade} · ${tFac} · ATK ${tDef.base_stats.atk}</div>
                                  </div>
                                </div>
                              `;
                            })
                            .join('')}</div>`
                    }
                  </section>

                  <section class="ud-card">
                    <h3 class="ud-sec-title">${ui.statsSection}</h3>
                    <div class="ud-stat-grid">
                      <div class="ud-stat-tile"><span>${ui.statHp}</span><strong>${Math.round(unit.hp)}/${stats.maxHp}</strong></div>
                      <div class="ud-stat-tile"><span>${ui.statAtk}</span><strong>${stats.atk}</strong></div>
                      <div class="ud-stat-tile"><span>${ui.statSpd}</span><strong>${stats.atkSpeed}/s</strong></div>
                      <div class="ud-stat-tile"><span>${ui.statCrit}</span><strong>${Math.round(stats.crit * 100)}%</strong></div>
                      <div class="ud-stat-tile"><span>${ui.statRng}</span><strong>${stats.range}</strong></div>
                      <div class="ud-stat-tile"><span>${ui.statKills}</span><strong>${unit.killCount}</strong></div>
                    </div>
                    ${
                      extraBonuses.length > 0
                        ? `<div class="ud-bonus-row">${extraBonuses.map((b) => `<span class="stat-chip">${b}</span>`).join('')}</div>`
                        : ''
                    }
                  </section>

                  ${
                    manualItem
                      ? `
                    <section class="ud-card">
                      <div class="ud-manual-row">
                        <img class="pixel-img" src="./${manualItem.icon}" alt="${clsName}" width="28" height="28" />
                        <div style="flex:1; min-width:0;">
                          <div style="font-weight:700; font-size:12px; color:var(--gold-hi);">${ui.classManualLabel(clsName, manualLv)}</div>
                          <div class="ud-muted" style="font-size:10px;">ATK +${manualLv * 10}% | SPD +${manualLv * 8}%</div>
                        </div>
                        ${
                          matchingManualOffer
                            ? `<button type="button" data-action="buy-class-manual" data-id="${matchingManualOffer.offerId}" ${run.phase !== 'prep' || run.essence < matchingManualOffer.costEssence || hasPendingChoice(run) ? 'disabled' : ''}>${ui.buyManualBtn(matchingManualOffer.costEssence)}</button>`
                            : ''
                        }
                      </div>
                    </section>
                  `
                      : ''
                  }
                </div>

                <div class="ud-col">
                  <section class="ud-card">
                    <h3 class="ud-sec-title">${ui.skillsImprintsSection} (${unit.imprints.length}/${impMax})</h3>
                    <div class="ud-skill-slots">
                      ${Array.from({ length: impMax }, (_, slotIdx) => {
                        const impId = unit.imprints[slotIdx];
                        if (!impId) {
                          return `<div class="ud-skill-slot empty">${ui.emptySkillSlot}</div>`;
                        }
                        const imp = IMPRINTS_BY_ID[impId];
                        const impLoc = getImprintText(impId, lang);
                        const impRar = imp ? getImprintRarityLabel(imp.tier, lang) : '';
                        return `
                          <div class="ud-skill-slot filled" style="border-color:${imp?.color ?? 'var(--bevel-hi)'};">
                            <div class="ud-skill-top">
                              <strong style="color:${imp?.color ?? 'var(--gold-hi)'};">${impLoc.name}</strong>
                              ${impRar ? `<span class="ud-rar-tag">${impRar}</span>` : ''}
                            </div>
                            <div class="ud-muted" style="font-size:11px;">${impLoc.desc}</div>
                          </div>
                        `;
                      }).join('')}
                    </div>

                    <div class="ud-sub-heading">${ui.awakeningSection}</div>
                    <div class="ud-awake-row">
                      ${AWAKENING_THRESHOLDS.map((th, idx) => {
                        const cardId = unit.awakenings[idx];
                        const claimed = unit.awakenedThresholds.includes(th) || Boolean(cardId);
                        const cardLoc = cardId ? getAwakeningText(cardId, lang) : null;
                        const statusTxt = cardLoc
                          ? cardLoc.desc
                          : !awakeUnlocked
                            ? ui.awakeNeedDormant
                            : def.tier < 3
                              ? ui.awakeNeedTier3
                              : ui.awakeReachLv(th);
                        return `
                          <div class="ud-awake-pill ${claimed ? 'claimed' : ''}">
                            <div class="ud-awake-top"><span>Lv.${th}</span><strong>${cardLoc ? cardLoc.name : claimed ? 'OK' : '--'}</strong></div>
                            <div class="ud-muted" style="font-size:10px;">${statusTxt}</div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </section>

                  <section class="ud-card">
                    <h3 class="ud-sec-title">${ui.upgradeFeedSection}</h3>
                    ${
                      run.phase !== 'prep'
                        ? `<div class="ud-muted">${ui.prepOnlyUpgrade}</div>`
                        : `
                      <div class="top-group" style="margin-bottom:6px;">
                        ${
                          elixirCount > 0
                            ? `<button type="button" data-action="use-elixir-on-unit" ${hasPendingChoice(run) ? 'disabled' : ''}>${ui.useElixirBtn(elixirCount)}</button>`
                            : ''
                        }
                        <button type="button" data-action="hold-absorb" ${donors.length === 0 || hasPendingChoice(run) ? 'disabled' : ''}>${ui.absorbAllBtn}</button>
                      </div>
                      <div class="ud-muted" style="font-size:11px; margin-bottom:4px;">${ui.feedUnitHint}</div>
                      ${
                        donors.length === 0
                          ? `<div class="ud-muted">${ui.noFeedUnits}</div>`
                          : `<div class="ud-donor-list">${donors
                              .map((d) => {
                                const dDef = this.catalog.alliesById[d.defId] ?? this.catalog.allies[0];
                                const dRar = getRarityDisplay(dDef.grade, dDef.tier);
                                const gained = computeAbsorbGain(
                                  d.absorbLv,
                                  dDef.tier,
                                  dDef.class === def.class
                                );
                                const graftId = d.imprints[0];
                                const graftTag = graftId
                                  ? `<span class="ud-graft-badge">${ui.graftTag(getImprintText(graftId, lang).name)}</span>`
                                  : '';
                                return `
                                  <button type="button" class="ud-donor-btn" data-action="feed-donor" data-donor="${d.uid}" ${hasPendingChoice(run) ? 'disabled' : ''}>
                                    <img class="pixel-img" src="./${dDef.assets.portrait}" alt="${dDef.name}" width="26" height="26" />
                                    <div class="ud-donor-meta">
                                      <span style="color:${dRar.cssColor}; font-weight:700;">${dDef.name} [T${dDef.tier} Lv.${d.absorbLv}]</span>
                                      ${graftTag}
                                    </div>
                                    <span class="ud-feed-lv">${ui.feedBtn(gained)}</span>
                                  </button>
                                `;
                              })
                              .join('')}</div>`
                      }
                    `
                    }
                  </section>
                </div>
              </div>
            </div>
          </div>
        `;
      }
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
              this.openModal('unit');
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
          case 'upgrade-luck':
            if (this.run) {
              const res = upgradeSlotLuck(this.run);
              const ui = getUiStrings(this.lang);
              if (res.ok) {
                this.sound.playPromote();
                this.showToast(ui.toastLuckUp(this.run.slotLuckLv));
              } else {
                this.sound.playUiClick();
                this.showToast(localizeReason(res.message, this.lang));
              }
              this.render();
            }
            break;
          case 'open-synergy':
            this.openModal('synergy');
            break;
          case 'close-modal':
            this.sound.playUiClick();
            this.activeModal = 'none';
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
          case 'buy-offer':
            if (this.run && btn.dataset.id) {
              const offer = this.run.shopOffers.find((o) => o.offerId === btn.dataset.id);
              const r = buyShopOffer(this.run, btn.dataset.id, this.meta, this.catalog);
              const ui = getUiStrings(this.lang);
              const itemDef = offer ? ITEMS_BY_ID[offer.itemId] : null;
              if (r.ok && itemDef) {
                this.sound.playCoin();
                const locName = getItemText(itemDef.id, this.lang).name;
                if (itemDef.kind === 'manual' && itemDef.manualClass) {
                  const lv = this.run.manuals?.[itemDef.manualClass] ?? 1;
                  this.showToast(ui.toastShopUpgraded(locName, lv));
                } else if (itemDef.kind === 'instant') {
                  this.showToast(ui.toastShopActivated(locName));
                } else {
                  this.showToast(ui.toastShopPurchased(locName));
                }
              } else {
                this.sound.playUiClick();
                this.showToast(localizeReason(r.message, this.lang));
              }
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'reroll-shop':
            if (this.run && rerollShop(this.run)) {
              this.sound.playUiClick();
              this.render();
            }
            break;
          case 'use-item':
            if (this.run) {
              const idx = Number(btn.dataset.idx ?? -1);
              const usedId = this.run.items[idx];
              const r = useInventoryItem(this.run, idx, this.meta, this.catalog);
              const ui = getUiStrings(this.lang);
              if (r.ok && usedId) {
                this.sound.playAbsorb();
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
            if (this.run && (btn.dataset.mode === 'graft' || btn.dataset.mode === 'convert')) {
              resolveImprintDecision(this.run, btn.dataset.mode, this.meta, this.catalog);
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
