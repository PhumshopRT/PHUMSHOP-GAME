import { SoundEngine } from '../audio/SoundEngine';
import { CORES_BY_ID } from '../data/cores';
import { FACTIONS } from '../data/factions';
import { getRosterCatalog } from '../data/fallbackRoster';
import { IMPRINTS_BY_ID } from '../data/imprints';
import { ITEMS_BY_ID } from '../data/items';
import { META_TREE } from '../data/metaTree';
import { getRarityDisplay, RARITY_BY_TIER, RARITY_TIER_ORDER } from '../data/rarities';
import { STAGES, STAGES_BY_ID } from '../data/stages';
import { resolveAvailableStageMaps, resolveSlotIconUrls } from '../game/AssetLoader';
import { BattleScene } from '../game/BattleScene';
import { createBattleGame } from '../game/createPhaserGame';
import {
  absorbSingleUnit,
  applyPromotion,
  computeFactionSynergies,
  computeUnitStats,
  holdToAbsorbUnlocked,
  resolveAwakeningDecision,
  resolveImprintDecision
} from '../systems/ArmySystem';
import { createWaveRuntime, isJudgmentOrBossWave } from '../systems/CombatSim';
import {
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
  | 'shop'
  | 'settings'
  | 'ban'
  | 'book'
  | 'synergy'
  | 'result';

const CLASS_NAMES: Record<ClassId, string> = {
  warrior: 'Warrior',
  archer: 'Archer',
  spearman: 'Spearman',
  mage: 'Mage',
  cavalry: 'Cavalry',
  duelist: 'Duelist',
  jester: 'Jester'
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
    this.sound.applySettings(this.meta.settings);
    this.sound.startMusicLoop();
    if (loaded.recoveredFromBackup) {
      this.showToast('Recovered save from backup.');
    }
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
      onSelectUnit: (uid) => {
        if (!this.run) return;
        this.run.selectedUnitUid = uid;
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
      }
      if (this.activeModal !== 'none') return;
      if (!this.run || this.run.phase !== 'prep') return;
      if (
        this.run.pendingCoreDraft ||
        this.run.pendingImprint ||
        this.run.pendingPromotion ||
        this.run.pendingAwakening
      ) {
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
        this.openModal('shop');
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
        rarityLabel: rarity.label.toUpperCase(),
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
    this.scene?.setWaveRuntime(null);
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleSpin(): void {
    if (!this.run || this.isSpinning) return;
    this.sound.unlock();
    const check = canSpin(this.run);
    if (!check.ok) {
      this.showToast(check.reason ?? 'Cannot spin');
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

        if (outcome.isJackpot) {
          this.sound.playJackpot();
          this.scene?.playJackpotFx();
          this.triggerSummonPresentation(outcome.summonedUnits, true);
          this.showToast('PRISM JACKPOT! 5-Star Prism Unit Summoned!');
        } else if (outcome.wins.length > 0) {
          this.sound.playPaylineWin(outcome.wins.length);
          this.triggerSummonPresentation(outcome.summonedUnits, false);
          const best = outcome.summonedUnits.reduce<SummonedUnitInfo | null>(
            (acc, cur) => (!acc || cur.tier > acc.tier ? cur : acc),
            null
          );
          if (best && best.tier >= 3) {
            const r = getRarityDisplay(best.grade, best.tier);
            this.showToast(`${r.label.toUpperCase()} PULL: ${best.name} (${best.chancePct.toFixed(2)}%)`);
          } else if (outcome.autoRerolledByBell) {
            this.showToast('Twisted Bell rerolled a miss into a win!');
          }
        } else if (outcome.autoRerolledByBell) {
          this.showToast('Twisted Bell triggered a free reroll!');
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
        img.alt = CLASS_NAMES[sym];
      }
    });
  }

  private handleNudge(col: 0 | 1 | 2, dir: -1 | 1): void {
    if (!this.run || this.isSpinning) return;
    this.sound.unlock();
    if (this.run.nudgesLeft <= 0) {
      this.showToast('No Nudge charges left!');
      return;
    }
    if (this.run.units.length > this.run.commandLimit) {
      this.showToast('UNIT CAP EXCEEDED: Absorb units first!');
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
      this.showToast('NUDGE JACKPOT! Prism Unit Summoned!');
    } else if (res.newWins.length > 0) {
      this.sound.playPaylineWin(res.newWins.length);
      this.triggerSummonPresentation(res.summonedUnits, false);
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private performAbsorb(recipientUid: string, donorUid: string): void {
    if (!this.run || this.run.phase !== 'prep') return;
    const res = absorbSingleUnit(this.run, recipientUid, donorUid, this.meta, this.catalog);
    if (!res.ok) {
      this.showToast(res.reason ?? 'Cannot absorb');
      return;
    }
    const recip = this.run.units.find((u) => u.uid === recipientUid);
    if (recip) {
      this.scene?.playAbsorbFx(recip.x, recip.y);
    }
    if (res.promoted) {
      this.sound.playPromote();
      this.showToast('Unit Promoted!');
    } else {
      this.sound.playAbsorb();
      this.showToast(`Absorbed +${res.gainedLv} LV!`);
    }
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleHoldToAbsorb(): void {
    if (!this.run || this.run.phase !== 'prep') return;
    const target =
      this.run.units.find((u) => u.uid === this.run!.selectedUnitUid) ?? this.run.units[0];
    if (!target) return;
    const count = holdToAbsorbUnlocked(this.run, target.uid, this.meta, this.catalog);
    if (count <= 0) {
      this.showToast('No unlocked donor units available.');
      return;
    }
    this.sound.playAbsorb();
    this.scene?.playAbsorbFx(target.x, target.y);
    this.showToast(`Mass Absorbed ${count} unlocked units into ${this.catalog.alliesById[target.defId]?.name ?? 'Unit'}!`);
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
    if (this.run.units.length === 0) {
      this.showToast('Summon at least 1 unit before combat!');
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
    const runtime = createWaveRuntime(this.run, this.catalog);
    this.scene?.setWaveRuntime(runtime);
    this.render();
    this.scene?.syncFromBridge();
  }

  private handleWaveEnded(won: boolean, failReason: string | null): void {
    if (!this.run) return;
    if (won) {
      const reward = completeWaveVictory(this.run, this.meta, this.catalog);
      writeMetaSave(this.meta);
      if (reward.campaignWon) {
        this.sound.playVictory();
        this.activeModal = 'result';
      } else {
        this.sound.playPaylineWin(2);
        this.showToast(`Wave Cleared! +${reward.goldBonus}g, +${reward.essenceEarned} Essence`);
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

  private updateTopAndInspectorFast(): void {
    if (!this.run) return;
    const goldEl = this.root.querySelector('#top-gold-val');
    if (goldEl) goldEl.textContent = `${this.run.gold}g`;
    const livesEl = this.root.querySelector('#top-lives-val');
    if (livesEl) livesEl.textContent = `${this.run.lives}/${this.run.maxLives}`;
    const waveStatusEl = this.root.querySelector('#combat-wave-status');
    const telemetry = this.scene?.getWaveTelemetry();
    if (waveStatusEl && telemetry) {
      waveStatusEl.textContent = `TIME ${telemetry.remainingSec}s | FOES ${telemetry.defeated}/${telemetry.total}`;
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
    const stage = STAGES_BY_ID[run?.stageId ?? this.selectedStage] ?? STAGES[0];
    const overCap = run ? run.units.length > run.commandLimit : false;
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

    const capWave = run?.endlessMode ? Math.max(run.maxWaves, Math.ceil(run.wave / 10) * 10) : (run?.maxWaves ?? 20);
    const milestoneWaves: number[] = [];
    for (let w = 5; w <= capWave; w += 5) milestoneWaves.push(w);
    const stageNum = STAGES.findIndex((s) => s.id === stage.id) + 1;
    const isFever = Boolean(run?.lastSpinWasJackpot);
    const isDangerWave = waveStatus.isBoss || waveStatus.isJudgment;
    const liveOdds = run ? computeSummonOdds(run, this.meta, 1) : null;
    const luckCost = run ? getSlotLuckUpgradeCost(run) : 120;
    const luckMaxed = (run?.slotLuckLv ?? 0) >= MAX_SLOT_LUCK_LV;
    const selectedRarity = selectedDef ? getRarityDisplay(selectedDef.grade, selectedDef.tier) : null;

    this.root.innerHTML = `
      <div class="app-shell">
        <header class="top-bar">
          <div class="top-group">
            <div class="stage-scroll" title="${stage.name} (${(run?.difficulty ?? this.selectedDifficulty).toUpperCase()})">
              <span class="stage-num">S${stageNum}</span>
              <span class="stage-name">${stage.name}</span>
            </div>
            <div class="resource-pill">
              <span class="res-item res-gold" title="Gold for Slot Spins">
                <span class="res-dot" style="background:#fde047;"></span>
                <span id="top-gold-val">${run?.gold ?? 0}g</span>
              </span>
              <span class="res-item res-lives" title="Lives remaining (Judgment/Boss failure ends run)">
                <span class="res-icon">&#9829;</span>
                <span id="top-lives-val">${run?.lives ?? 5}/${run?.maxLives ?? 5}</span>
              </span>
              <span class="res-item ${overCap ? 'danger' : ''}" title="Deployed Units / Command Limit">
                <span class="res-icon">&#9817;</span>
                <span>${run?.units.length ?? 0}/${run?.commandLimit ?? 5}</span>
              </span>
              <span class="res-item res-ess" title="Essence Crystals for Shop">
                <span class="res-icon">&#9670;</span>
                <span>${run?.essence ?? 0}</span>
              </span>
              <span class="res-item" title="Wave Progress">
                <span>${run?.endlessMode ? `ENDLESS W${run.wave}` : `W${run?.wave ?? 1}/${run?.maxWaves ?? 20}`}</span>
              </span>
              <span class="wave-pips">
                ${milestoneWaves
                  .map((mw) => {
                    const isBossPip = mw % 10 === 0;
                    const passed = run ? mw < run.wave : false;
                    const cls = mw === run?.wave ? 'current' : isBossPip ? 'boss' : 'judgment';
                    const tag = isBossPip ? `B${mw}` : `J${mw}`;
                    return `<span class="wave-pip ${cls} ${passed ? 'passed' : ''}" title="${isBossPip ? 'Boss Checkpoint' : 'Judgment Horde'} Wave ${mw}">${tag}</span>`;
                  })
                  .join('')}
              </span>
            </div>
          </div>
          <div class="top-group">
            <button type="button" class="top-btn ${run?.autoWave ? 'toggle-active' : ''}" data-action="toggle-auto" aria-label="Toggle auto wave start">
              AUTO: ${run?.autoWave ? 'ON' : 'OFF'}
            </button>
            <button type="button" class="top-btn" data-action="toggle-speed" aria-label="Toggle battle speed">
              ${this.meta.settings.battleSpeed}X
            </button>
            <button type="button" class="top-btn" data-action="open-settings">SET</button>
            <button type="button" class="top-btn" data-action="open-hub">HUB</button>
          </div>
        </header>

        <main class="main-arena">
          <div class="left-column">
            <section class="slot-cabinet ${overCap ? 'over-cap' : ''} ${isFever ? 'fever' : ''} ${isDangerWave ? 'boss-mode' : ''}" aria-label="Slot Machine Cabinet">
              <div class="cabinet-topper" aria-hidden="true">
                <span class="clamp-ear"></span>
                <div class="skull-emblem">
                  <span class="skull-eye left"></span>
                  <span class="skull-eye right"></span>
                  <span class="skull-teeth"></span>
                </div>
                <span class="clamp-ear"></span>
              </div>

              <div class="cabinet-top-strip">
                ${
                  run?.cores.includes('ban_stamp')
                    ? `<button type="button" class="strip-badge ban-btn" data-action="open-ban" ${run.phase !== 'prep' ? 'disabled' : ''}>BAN:${run.bannedSymbol ? CLASS_NAMES[run.bannedSymbol].slice(0, 3).toUpperCase() : 'NO'}</button>`
                    : `<div class="strip-badge" title="Nudge charges left">N:${run?.nudgesLeft ?? 0}</div>`
                }
                <div class="strip-cost" title="Next Spin Cost">${overCap ? 'OVER CAP' : isFever ? 'GOLD!' : `${spinCost}g`}</div>
                <button type="button" class="strip-book-btn" data-action="open-book" title="Open Class Book & Paytable">BOOK</button>
              </div>

              ${
                overCap
                  ? `<div class="cap-alert" role="alert">CAP EXCEEDED! Absorb units first.</div>`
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
                            <img class="pixel-img" src="${this.slotIcons[sym] ?? ''}" alt="${CLASS_NAMES[sym]}" width="48" height="48" />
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
                  aria-label="Pull Slot Lever to Spin (${spinCost}g)"
                  title="Pull Lever (${spinCost}g) [Space]"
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
                      ${!run || run.phase !== 'prep' || run.nudgesLeft <= 0 || overCap || this.isSpinning ? 'disabled' : ''}
                      aria-label="Nudge Column ${col + 1}"
                      title="Nudge Column ${col + 1} (${run?.nudgesLeft ?? 0} left)"
                    >
                      <span class="nudge-arrow">&#9660;</span>
                      <span class="nudge-count">${run?.nudgesLeft ?? 0}</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>

                <button
                  type="button"
                  class="spin-btn"
                  data-action="spin"
                  ${!spinCheck.ok || this.isSpinning ? 'disabled' : ''}
                >
                  ${
                    this.isSpinning
                      ? 'SPINNING...'
                      : spinCheck.ok
                        ? `SPIN (${spinCost}g) [SPACE]`
                        : spinCheck.reason
                  }
                </button>

                <div class="odds-strip ${run?.goldenLeverActive ? 'lever-hot' : ''}" title="Live Summon Rarity Odds: Common / Uncommon / Rare / Legendary / Prism">
                  <span style="color:#e2e8f0;">C ${liveOdds ? liveOdds.common.toFixed(1) : '81.9'}%</span>
                  <span style="color:#4ade80;">U ${liveOdds ? liveOdds.uncommon.toFixed(1) : '15.0'}%</span>
                  <span style="color:#c084fc;">R ${liveOdds ? liveOdds.rare.toFixed(1) : '3.0'}%</span>
                  <span style="color:#fbbf24;">L ${liveOdds ? liveOdds.legendary.toFixed(2) : '0.10'}%</span>
                  <span style="color:#67e8f9;">P ${liveOdds ? liveOdds.prism.toFixed(2) : '0.02'}%</span>
                </div>

                <div class="core-meter" title="Spins until next Core Draft">
                  <span>CORE</span>
                  <div class="meter-bar" aria-hidden="true">
                    <div class="meter-fill" style="width:${Math.min(100, ((run?.spinsTowardCore ?? 0) / (run?.coreInterval ?? 4)) * 100)}%"></div>
                  </div>
                  <span>${run?.spinsTowardCore ?? 0}/${run?.coreInterval ?? 4}</span>
                </div>

                <div class="cabinet-actions">
                  <button
                    type="button"
                    class="start-wave-btn ${isDangerWave ? 'judgment' : ''}"
                    data-action="start-wave"
                    ${!run || run.phase !== 'prep' || run.units.length === 0 ? 'disabled' : ''}
                  >
                    ${
                      run?.phase === 'combat'
                        ? 'COMBAT IN PROGRESS...'
                        : waveStatus.isBoss
                          ? 'START BOSS WAVE [ENTER]'
                          : waveStatus.isJudgment
                            ? 'START JUDGMENT WAVE [ENTER]'
                            : 'START WAVE [ENTER]'
                    }
                  </button>
                  <button
                    type="button"
                    data-action="open-shop"
                    ${!run || run.phase !== 'prep' ? 'disabled' : ''}
                  >
                    SHOP (${run?.essence ?? 0})
                  </button>
                  <button
                    type="button"
                    class="${run?.absorbMode ? 'toggle-active' : ''}"
                    data-action="toggle-absorb"
                    ${!run || run.phase !== 'prep' ? 'disabled' : ''}
                  >
                    ABSORB:${run?.absorbMode ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    class="luck-btn"
                    data-action="upgrade-luck"
                    title="Upgrade Slot Machine Odds for higher Uncommon, Rare, Legendary and Prism summon rates"
                    ${!run || run.phase !== 'prep' || luckMaxed || run.gold < luckCost ? 'disabled' : ''}
                  >
                    ${luckMaxed ? `ODDS MAX` : `ODDS+${run?.slotLuckLv ?? 0} (${luckCost}g)`}
                  </button>
                </div>
              </div>
            </section>

            <section class="item-tray" aria-label="Items Tray">
              <div class="tray-header">
                <span>ITEMS</span>
                <span>${run?.items.length ?? 0}/8</span>
              </div>
              <div class="tray-grid">
                ${
                  run && run.items.length > 0
                    ? run.items
                        .map((itemId, idx) => {
                          const item = ITEMS_BY_ID[itemId];
                          return `<button type="button" class="item-btn" data-action="use-item" data-idx="${idx}" title="${item?.description ?? ''}" ${run.phase !== 'prep' ? 'disabled' : ''}>${item?.name ?? itemId}</button>`;
                        })
                        .join('')
                    : `<span class="tray-empty">Buy Items &amp; Fate Stones in Shop</span>`
                }
              </div>
            </section>
          </div>

          <section class="right-stage-area" aria-label="2D Battlefield and Controls">
            <div class="battle-stage-row">
              <div class="parchment-bezel">
                ${
                  this.summonBanner
                    ? `
                  <div id="summon-banner" class="summon-banner" style="border-color:${this.summonBanner.rarityColor};">
                    <img class="pixel-img" src="./${this.summonBanner.portrait}" alt="${this.summonBanner.name}" width="32" height="32" />
                    <div class="summon-banner-copy">
                      <div class="summon-banner-title" style="color:${this.summonBanner.rarityColor};">${this.summonBanner.name} (${this.summonBanner.rarityLabel})</div>
                      <div class="summon-banner-sub">CHANCE: ${this.summonBanner.chancePct.toFixed(2)}%</div>
                    </div>
                  </div>
                `
                    : ''
                }
                <div class="battle-header">
                  <div class="wave-banner ${isDangerWave ? 'judgment' : ''}">
                    ${
                      waveStatus.isBoss
                        ? `BOSS WAVE ${run?.wave}: Breach ends run!`
                        : waveStatus.isJudgment
                          ? `JUDGMENT W${run?.wave}: Massive horde rush!`
                          : `Wave ${run?.wave ?? 1}: Hold the left gate`
                    }
                  </div>
                  <div class="art-status" id="combat-wave-status">
                    ${
                      run?.phase === 'combat'
                        ? 'ENGAGING WAVE...'
                        : `Next Check: W${Math.ceil((run?.wave ?? 1) / 5) * 5}`
                    }
                  </div>
                </div>

                <div id="battle-canvas-mount" class="canvas-mount"></div>

                <div class="battle-hint">
                  <span>Drag to move / drop onto unit to ABSORB.</span>
                  <span>[Space] Spin | [1-3] Nudge | [Enter] Fight</span>
                </div>
              </div>

              <nav class="side-tabs" aria-label="Slotbound Quick Tabs">
                <button type="button" class="side-tab dark" data-action="open-synergy" title="Army Faction Synergies">
                  <span>&lsaquo;</span>
                  <span>SYN</span>
                </button>
                <button type="button" class="side-tab dark" data-action="open-meta" title="Originite Upgrade Tree">
                  <span>&lsaquo;</span>
                  <span>TREE</span>
                </button>
                <button type="button" class="side-tab cream" data-action="open-hub" title="Campaign Stage Hub">
                  <span>STAGE</span>
                </button>
                <button type="button" class="side-tab cream" data-action="open-shop" ${!run || run.phase !== 'prep' ? 'disabled' : ''} title="Essence Shop">
                  <span>SHOP</span>
                </button>
                <button type="button" class="side-tab cream fight ${isDangerWave ? 'danger' : ''}" data-action="start-wave" ${!run || run.phase !== 'prep' || run.units.length === 0 ? 'disabled' : ''} title="Start Wave [Enter]">
                  <span>FIGHT</span>
                </button>
              </nav>
            </div>

            <div class="bottom-dock">
              <div class="core-sockets" aria-label="Active Cores">
                <div class="dock-label">CORES (${run?.cores.length ?? 0}/6)</div>
                <div class="sockets-row">
                  ${Array.from({ length: 6 }, (_, i) => {
                    const cid = run?.cores[i];
                    if (!cid) return `<div class="core-socket empty" title="Empty Core Socket"></div>`;
                    const c = CORES_BY_ID[cid];
                    const cat = c?.category ?? 'slot';
                    return `<div class="core-socket filled ${cat}" title="${c?.name}: ${c?.description ?? ''}">${(c?.name ?? cid).slice(0, 4).toUpperCase()}</div>`;
                  }).join('')}
                </div>
                <div class="syn-mini-row">
                  ${
                    synergies.length > 0
                      ? synergies
                          .slice(0, 3)
                          .map((s) => `<span class="synergy-chip ${s.activeTier > 0 ? 'active' : ''}">${FACTIONS[s.faction].name} ${s.count}/${s.activeTier === 0 ? 2 : s.activeTier === 1 ? 4 : 6}</span>`)
                          .join('')
                      : `<span class="synergy-chip">No 2*+ Faction Synergy yet</span>`
                  }
                </div>
              </div>

              <div class="unit-inspector" aria-label="Selected Unit Inspector">
                ${
                  selectedUnit && selectedDef && selectedStats
                    ? `
                  <div class="inspector-head">
                    <img class="pixel-img portrait-frame" src="./${selectedDef.assets.portrait}" alt="${selectedDef.name}" width="32" height="32" />
                    <div class="inspector-meta">
                      <div class="card-title">
                        <span style="color:${selectedRarity?.cssColor ?? 'var(--gold-hi)'};">${selectedDef.name} (${selectedDef.tier}* ${(selectedRarity?.label ?? selectedDef.grade).toUpperCase()})</span>
                        <span>${selectedDef.faction ? FACTIONS[selectedDef.faction].name.toUpperCase() : 'WILDCARD'}</span>
                      </div>
                      <div class="inspector-stats">
                        <span>LV ${selectedUnit.absorbLv} | PROMO ${selectedUnit.promoXp}/${selectedUnit.promoGoal}</span>
                        <span>HP ${Math.round(selectedUnit.hp)}/${selectedStats.maxHp} | ATK ${selectedStats.atk} | SPD ${selectedStats.atkSpeed}/s | RNG ${selectedStats.range}</span>
                        <span>IMPRINTS: ${
                          selectedUnit.imprints.length > 0
                            ? selectedUnit.imprints.map((id) => IMPRINTS_BY_ID[id]?.name ?? id).join(', ')
                            : 'None'
                        }</span>
                      </div>
                    </div>
                  </div>
                  <div class="inspector-actions">
                    <button type="button" data-action="lock-unit" class="${selectedUnit.locked ? 'toggle-active' : ''}" ${run?.phase !== 'prep' ? 'disabled' : ''}>
                      ${selectedUnit.locked ? 'LOCKED [L]' : 'LOCK [L]'}
                    </button>
                    <button type="button" data-action="hold-absorb" ${run?.phase !== 'prep' || (run?.units.filter((u) => !u.locked && u.uid !== selectedUnit.uid).length ?? 0) === 0 ? 'disabled' : ''}>
                      ABSORB ALL
                    </button>
                  </div>
                `
                    : `<div class="tray-empty">Tap or spin a unit on the battlefield to inspect stats, lock, or absorb duplicates.</div>`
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

    // Priority blocking gameplay choices (Core Draft / Imprint / Promotion / Awakening)
    if (run?.pendingCoreDraft) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Core Draft">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">CORE DRAFT: CHOOSE 1 OF 3</h2>
            </div>
            <div class="choice-grid">
              ${run.pendingCoreDraft
                .map(
                  (c) => `
                <button type="button" class="choice-card" data-action="pick-core" data-id="${c.id}">
                  <span class="choice-card-title">${c.name} (${c.category.toUpperCase()})</span>
                  <span class="choice-card-desc">${c.description}</span>
                </button>
              `
                )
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
              <h2 class="modal-title">CHOOSE PROMOTION BRANCH</h2>
            </div>
            <div class="choice-grid">
              ${run.pendingPromotion.options
                .map((optId) => {
                  const def = this.catalog.alliesById[optId];
                  const fac = def?.faction ? FACTIONS[def.faction] : null;
                  return `
                    <button type="button" class="choice-card" data-action="pick-promo" data-id="${optId}">
                      <span class="choice-card-title">${def?.name ?? optId}</span>
                      <span class="choice-card-desc">
                        ${def?.tier ?? 2}* ${fac ? fac.name : ''} | ATK ${def?.base_stats.atk} | HP ${def?.base_stats.hp}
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
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Imprint Inherit or Convert">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">IMPRINT FOUND: ${imp?.name ?? run.pendingImprint.imprintId}</h2>
            </div>
            <p style="margin:0; font-size:12px;">${imp?.description ?? ''}</p>
            <div class="choice-grid">
              <button type="button" class="choice-card" data-action="resolve-imprint" data-mode="graft" ${!run.pendingImprint.canGraft ? 'disabled' : ''}>
                <span class="choice-card-title">GRAFT IMPRINT</span>
                <span class="choice-card-desc">${run.pendingImprint.canGraft ? 'Equip this passive trait into an open Imprint slot.' : 'Imprint slots full or duplicate.'}</span>
              </button>
              <button type="button" class="choice-card" data-action="resolve-imprint" data-mode="convert">
                <span class="choice-card-title">CONVERT (+${run.pendingImprint.convertBonusLv} ABSORB LV)</span>
                <span class="choice-card-desc">Convert into pure Absorb Levels instead.</span>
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
              <h2 class="modal-title">DORMANT POWER AWAKENING (LV ${run.pendingAwakening.threshold})</h2>
            </div>
            <div class="choice-grid">
              ${run.pendingAwakening.options
                .map(
                  (card) => `
                <button type="button" class="choice-card" data-action="pick-awakening" data-id="${card.id}">
                  <span class="choice-card-title">${card.name}</span>
                  <span class="choice-card-desc">${card.description}</span>
                </button>
              `
                )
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
              <h1 class="modal-title" style="font-size:15px;">SLOTBOUND PIXEL: EXPEDITION HUB</h1>
              <span class="stat-chip gold">ORIGINITE: ${this.meta.originite}</span>
            </div>
            <div style="font-size:12px; color:var(--text-muted);">
              Spin the 3x3 slot machine to summon your army, Absorb duplicates into carries, and survive fatal Judgment & Boss Waves.
            </div>
            <div class="choice-grid">
              ${STAGES.map((st) => {
                const unlocked = this.meta.unlockedStages.includes(st.id);
                const selected = this.selectedStage === st.id;
                const best = this.meta.bestWaveByStage[st.id] ?? 0;
                return `
                  <button type="button" class="choice-card ${selected ? 'selected' : ''}" data-action="select-stage" data-id="${st.id}" ${!unlocked ? 'disabled' : ''}>
                    <span class="choice-card-title">${st.name} ${unlocked ? '' : '(LOCKED)'}</span>
                    <span class="choice-card-desc">${st.subtitle} | Best Wave: ${best}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <div class="top-group">
              ${(['easy', 'normal', 'hard'] as Difficulty[])
                .map(
                  (d) => `
                <button type="button" class="${this.selectedDifficulty === d ? 'toggle-active' : ''}" data-action="select-diff" data-diff="${d}">
                  ${d.toUpperCase()}
                </button>
              `
                )
                .join('')}
            </div>
            <div class="top-group" style="justify-content:flex-end;">
              <button type="button" data-action="open-meta">META TREE (${this.meta.originite} ORIGINITE)</button>
              <button type="button" data-action="open-settings">SETTINGS</button>
              ${run && (run.phase === 'prep' || run.phase === 'combat') ? `<button type="button" data-action="close-modal">RESUME RUN</button>` : ''}
              <button type="button" class="spin-btn" style="min-height:44px; padding:8px 16px;" data-action="start-run">START NEW RUN</button>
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
              <h2 class="modal-title">ORIGINITE UPGRADE TREE</h2>
              <div class="top-group">
                <span class="stat-chip gold">ORIGINITE: ${this.meta.originite}</span>
                <button type="button" data-action="close-modal">CLOSE</button>
              </div>
            </div>
            <div class="choice-grid">
              ${META_TREE.map((node) => {
                const rank = this.meta.upgrades[node.id] ?? 0;
                const reqOk = !node.requires || (this.meta.upgrades[node.requires] ?? 0) > 0;
                const maxed = rank >= node.maxRank;
                const cost = node.cost + rank * 3;
                const canBuy = reqOk && !maxed && this.meta.originite >= cost;
                return `
                  <button type="button" class="choice-card" data-action="buy-meta" data-id="${node.id}" ${!canBuy ? 'disabled' : ''}>
                    <span class="choice-card-title">${node.name} (${rank}/${node.maxRank})</span>
                    <span class="choice-card-desc">${node.description}${!reqOk ? ` Requires: ${node.requires}` : ''}</span>
                    <span style="font-size:11px; color:var(--gold-hi);">${maxed ? 'MAXED' : `COST: ${cost} Originite`}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'shop' && run) {
      return `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Essence Shop">
          <div class="modal-box">
            <div class="modal-header">
              <h2 class="modal-title">ESSENCE SHOP</h2>
              <div class="top-group">
                <span class="stat-chip essence">ESSENCE: ${run.essence}</span>
                <button type="button" data-action="reroll-shop" ${run.essence < run.shopRerollCost ? 'disabled' : ''}>REROLL (${run.shopRerollCost} ESS)</button>
                <button type="button" data-action="close-modal">CLOSE</button>
              </div>
            </div>
            <div class="choice-grid">
              ${run.shopOffers
                .map((offer) => {
                  const item = ITEMS_BY_ID[offer.itemId];
                  const affordable = !offer.purchased && run.essence >= offer.costEssence;
                  return `
                    <button type="button" class="choice-card" data-action="buy-offer" data-id="${offer.offerId}" ${!affordable ? 'disabled' : ''}>
                      <span class="choice-card-title">${item?.name ?? offer.itemId}</span>
                      <span class="choice-card-desc">${item?.description ?? ''}</span>
                      <span style="font-size:11px; color:var(--essence);">${offer.purchased ? 'SOLD' : `COST: ${offer.costEssence} ESS`}</span>
                    </button>
                  `;
                })
                .join('')}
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
              <h2 class="modal-title">BAN STAMP: EXCLUDE 1 SYMBOL</h2>
              <button type="button" data-action="close-modal">CLOSE</button>
            </div>
            <div class="choice-grid">
              ${ALL_SYMBOLS.filter((s) => s !== 'jester')
                .map(
                  (sym) => `
                <button type="button" class="choice-card ${run.bannedSymbol === sym ? 'selected' : ''}" data-action="set-ban" data-sym="${sym}">
                  <span class="choice-card-title">${CLASS_NAMES[sym]}</span>
                  <span class="choice-card-desc">${run.bannedSymbol === sym ? 'CURRENTLY BANNED' : 'Click to ban from slot reels'}</span>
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
              <h2 class="modal-title">SETTINGS</h2>
              <button type="button" data-action="close-modal">CLOSE</button>
            </div>
            <div class="settings-row">
              <label for="rng-master">Master Volume (<span data-setting-val="masterVolume">${Math.round(s.masterVolume * 100)}%</span>)</label>
              <input id="rng-master" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" data-setting="masterVolume" />
            </div>
            <div class="settings-row">
              <label for="rng-sfx">SFX Volume (<span data-setting-val="sfxVolume">${Math.round(s.sfxVolume * 100)}%</span>)</label>
              <input id="rng-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" data-setting="sfxVolume" />
            </div>
            <div class="settings-row">
              <label for="rng-music">Music Volume (<span data-setting-val="musicVolume">${Math.round(s.musicVolume * 100)}%</span>)</label>
              <input id="rng-music" type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" data-setting="musicVolume" />
            </div>
            <div class="settings-row">
              <label for="rng-shake">Camera Shake (<span data-setting-val="shakeStrength">${Math.round(s.shakeStrength * 100)}%</span>)</label>
              <input id="rng-shake" type="range" min="0" max="1" step="0.05" value="${s.shakeStrength}" data-setting="shakeStrength" />
            </div>
            <div class="settings-row">
              <span>Reduce Screen Flashes</span>
              <button type="button" data-action="toggle-flash" class="${s.reduceFlash ? 'toggle-active' : ''}">
                ${s.reduceFlash ? 'ON' : 'OFF'}
              </button>
            </div>
            <div class="settings-row" style="border-top:2px solid var(--panel-light); padding-top:12px;">
              <span>Reset Local Save Data</span>
              <button type="button" style="border-color:var(--crimson); background:#7f1d1d;" data-action="reset-save">RESET SAVE</button>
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
              <h2 class="modal-title">${run.runResult.won ? 'VICTORY!' : 'DEFEAT'}</h2>
            </div>
            <p style="margin:0; font-size:13px;">${run.runResult.reason}</p>
            <div class="top-group">
              <span class="stat-chip">Waves Cleared: ${run.runResult.wavesCleared}/${run.maxWaves}</span>
              <span class="stat-chip gold">Originite Earned: +${run.runResult.originiteEarned}</span>
            </div>
            <div class="top-group" style="justify-content:flex-end;">
              <button type="button" data-action="open-meta">UPGRADE TREE</button>
              <button type="button" data-action="open-hub">STAGE HUB</button>
              ${
                run.runResult.won && !run.endlessMode
                  ? `<button type="button" style="border-color:var(--prism); background:#164e63;" data-action="enter-endless">ENTER ENDLESS MODE</button>`
                  : ''
              }
              <button type="button" class="spin-btn" style="min-height:44px;" data-action="start-run">RETRY STAGE</button>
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
              <h2 class="modal-title">COLLECTION BOOK &amp; RARITY PAYTABLE</h2>
              <button type="button" data-action="close-modal">CLOSE</button>
            </div>
            <div class="book-pages">
              <div class="book-page">
                <h3 class="book-heading">7 SLOTBOUND CLASSES</h3>
                <div class="book-class-list">
                  ${classes
                    .map((cls) => {
                      const starter = this.catalog.allies.find((u) => u.class === cls && u.tier === 1) ?? this.catalog.allies[0];
                      const clsCount = this.catalog.allies.filter((u) => u.class === cls).length;
                      const isActive = this.selectedBookClass === cls;
                      return `
                        <button type="button" class="book-class-btn ${isActive ? 'active' : ''}" data-action="select-book-class" data-cls="${cls}">
                          <img class="pixel-img" src="${this.slotIcons[cls] ?? ''}" alt="${CLASS_NAMES[cls]}" width="26" height="26" />
                          <img class="pixel-img" src="./${starter.assets.portrait}" alt="${starter.name}" width="26" height="26" />
                          <div style="min-width:0; flex:1;">
                            <strong>${CLASS_NAMES[cls]}</strong>
                            <div class="book-sub">${starter.role.toUpperCase()} | ${clsCount} UNITS</div>
                          </div>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
                <div class="book-odds-box">
                  <div style="font-family:var(--font-pixel); font-size:8px; color:var(--gold-hi); margin-bottom:4px;">LIVE SUMMON RATES${run ? ` (ODDS LV ${run.slotLuckLv})` : ''}</div>
                  <div><span style="color:#e2e8f0;">Common (T1): ${bookOdds ? bookOdds.common.toFixed(1) : '81.9'}%</span> | <span style="color:#4ade80;">Uncommon (T2): ${bookOdds ? bookOdds.uncommon.toFixed(1) : '15.0'}%</span></div>
                  <div><span style="color:#c084fc;">Rare (T3): ${bookOdds ? bookOdds.rare.toFixed(1) : '3.0'}%</span> | <span style="color:#fbbf24;">Legendary (T4): ${bookOdds ? bookOdds.legendary.toFixed(2) : '0.10'}%</span></div>
                  <div><span style="color:#67e8f9;">Prism (T5): ${bookOdds ? bookOdds.prism.toFixed(2) : '0.02'}% (Guaranteed on 9-cell Jackpot!)</span></div>
                </div>
              </div>
              <div class="book-page">
                <h3 class="book-heading">${CLASS_NAMES[this.selectedBookClass].toUpperCase()} TREE (5 RARITIES)</h3>
                <div class="book-roster-scroll">
                  ${RARITY_TIER_ORDER.map((tier) => {
                    const tierInfo = RARITY_BY_TIER[tier];
                    const tierUnits = selectedUnits.filter((u) => u.tier === tier);
                    if (tierUnits.length === 0) return '';
                    return `
                      <div class="book-tier-group">
                        <div class="book-tier-header" style="color:${tierInfo.cssColor};">
                          ${tierInfo.label.toUpperCase()} (TIER ${tier}* | ${tierUnits.length})
                        </div>
                        <div class="book-unit-grid">
                          ${tierUnits
                            .map(
                              (u) => `
                            <div class="book-unit-card" style="border-color:${tierInfo.borderCss};">
                              <img class="pixel-img" src="./${u.assets.portrait}" alt="${u.name}" width="26" height="26" />
                              <div style="min-width:0;">
                                <div class="book-unit-name" style="color:${tierInfo.cssColor};">${u.name}</div>
                                <div class="book-unit-meta">${u.faction ? FACTIONS[u.faction].name : 'Wildcard'} | HP ${u.base_stats.hp} | ATK ${u.base_stats.atk}</div>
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
                  Match 3 across 8 paylines (Jester = Wildcard) to roll from Common to Prism. Drag units onto carries or tap <strong>ABSORB ALL</strong> to promote &amp; unlock Awakenings (LV 30/60/100). Judgment Waves: 5/15/25. Bosses: 10/20/30.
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
              <h2 class="modal-title">10 FACTION SYNERGIES (2*+ UNITS)</h2>
              <button type="button" data-action="close-modal">CLOSE</button>
            </div>
            <div class="choice-grid">
              ${Object.values(FACTIONS)
                .map((f) => {
                  const s = synMap.get(f.id);
                  const cnt = s?.count ?? 0;
                  const tier = s?.activeTier ?? 0;
                  return `
                    <div class="choice-card ${tier > 0 ? 'selected' : ''}" style="min-height:74px;">
                      <span class="choice-card-title">${f.name.toUpperCase()} (${cnt} | T${tier})</span>
                      <span class="choice-card-desc">${f.summary}</span>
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
          case 'toggle-speed':
            this.toggleSpeed();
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
              this.showToast('ENDLESS MODE ACTIVATED! Push past Wave ' + this.run.maxWaves + '!');
              this.render();
              this.scene?.syncFromBridge();
            }
            break;
          case 'open-shop':
            this.openModal('shop');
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
              if (res.ok) {
                this.sound.playPromote();
              } else {
                this.sound.playUiClick();
              }
              this.showToast(res.message);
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
              const r = buyShopOffer(this.run, btn.dataset.id, this.meta, this.catalog);
              this.sound.playCoin();
              this.showToast(r.message);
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
              const r = useInventoryItem(this.run, idx, this.meta, this.catalog);
              this.sound.playAbsorb();
              this.showToast(r.message);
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
              const u = this.run.units.find((x) => x.uid === this.run!.pendingPromotion!.unitUid);
              if (u) applyPromotion(u, btn.dataset.id, this.catalog);
              this.run.pendingPromotion = null;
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
            const node = META_TREE.find((n) => n.id === id);
            if (node) {
              const rank = this.meta.upgrades[node.id] ?? 0;
              const cost = node.cost + rank * 3;
              if (rank < node.maxRank && this.meta.originite >= cost) {
                this.meta.originite -= cost;
                this.meta.upgrades[node.id] = rank + 1;
                writeMetaSave(this.meta);
                this.sound.playPromote();
                this.render();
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
            this.sound.applySettings(this.meta.settings);
            this.showToast('Save data reset.');
            this.render();
            break;
        }
      });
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
