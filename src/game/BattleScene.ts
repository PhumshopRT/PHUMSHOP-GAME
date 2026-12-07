import Phaser from 'phaser';
import { SoundEngine } from '../audio/SoundEngine';
import {
  ALLY_MAX_X,
  ALLY_MIN_X,
  ARENA_H,
  ARENA_HORIZON_Y,
  ARENA_W,
  BOSS_LANE_Y,
  PREP_ZONE,
  WALK_MAX_Y,
  WALK_MIN_Y
} from '../data/arenaBounds';
import { getUiStrings } from '../data/i18n';
import { computeAbsorbGain } from '../data/progression';
import { getRarityDisplay } from '../data/rarities';
import { STAGES_BY_ID } from '../data/stages';
import { stepCombatSim, WaveRuntime } from '../systems/CombatSim';
import {
  MetaSaveV1,
  RosterCatalog,
  RunState,
  StageId
} from '../types/game';
import { AmbientStageFX } from './AmbientStageFX';
import {
  ensureUnitTexturesAndAnims,
  preloadAllPixelFx,
  preloadCodexAtlasesIfPresent,
  registerPixelFxAnimations
} from './AssetLoader';
import { FeelController } from './FeelController';
import { FxManager } from './FxManager';

export interface BattleBridge {
  catalog: RosterCatalog;
  sound: SoundEngine;
  getRun: () => RunState | null;
  getMeta: () => MetaSaveV1;
  onSelectUnit: (uid: string | null, openDetails?: boolean) => void;
  onHoverUnit?: (uid: string | null, pctX?: number, pctY?: number) => void;
  onMoveUnit: (uid: string, x: number, y: number) => void;
  onAbsorbUnit: (recipientUid: string, donorUid: string) => void;
  onWaveEnded: (won: boolean, failReason: string | null) => void;
  onStateTick: () => void;
}

interface UnitView {
  uid: string;
  baseScale: number;
  aura: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  shieldFill: Phaser.GameObjects.Rectangle;
  badgeText: Phaser.GameObjects.Text;
  lockBadge: Phaser.GameObjects.Text;
  currentAnim: string;
  lastAttackSeq: number;
  lastSkillSeq: number;
}

interface EnemyView {
  uid: string;
  baseScale: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  currentAnim: string;
  lastAttackSeq: number;
}

export class BattleScene extends Phaser.Scene {
  private bridge!: BattleBridge;
  private fx!: FxManager;
  private ambientFx!: AmbientStageFX;
  private feel = new FeelController();
  private bgGraphics!: Phaser.GameObjects.Graphics;
  private mapImage: Phaser.GameObjects.Image | null = null;
  private overlayGraphics!: Phaser.GameObjects.Graphics;
  private absorbLabel!: Phaser.GameObjects.Text;
  private waveBannerBg!: Phaser.GameObjects.Rectangle;
  private waveBannerText!: Phaser.GameObjects.Text;
  private bossBarBg!: Phaser.GameObjects.Rectangle;
  private bossBarFill!: Phaser.GameObjects.Rectangle;
  private bossBarText!: Phaser.GameObjects.Text;
  private ribbonGraphics!: Phaser.GameObjects.Graphics;
  private ribbonLabels: Phaser.GameObjects.Text[] = [];

  private allyViews = new Map<string, UnitView>();
  private enemyViews = new Map<string, EnemyView>();

  private drawnStageId: StageId | null = null;
  private waveRuntime: WaveRuntime | null = null;
  private combatTickNotifyAccum = 0;

  private draggingUid: string | null = null;
  private dragMoved = false;
  private dragPointerStartX = 0;
  private dragPointerStartY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private hoverAbsorbTargetUid: string | null = null;
  private tappedCombatUid: string | null = null;
  private lastHoverUnitUid: string | null = null;
  private boundWindowBlur: (() => void) | null = null;

  constructor() {
    super('BattleScene');
  }

  public setBridge(bridge: BattleBridge): void {
    this.bridge = bridge;
  }

  public preload(): void {
    preloadAllPixelFx(this);
    if (this.bridge) {
      preloadCodexAtlasesIfPresent(this, this.bridge.catalog);
    }
  }

  public create(): void {
    registerPixelFxAnimations(this);
    if (this.bridge) {
      ensureUnitTexturesAndAnims(this, this.bridge.catalog);
    }

    this.fx = new FxManager(this);
    this.ambientFx = new AmbientStageFX(this);
    this.bgGraphics = this.add.graphics().setDepth(0);
    this.overlayGraphics = this.add.graphics().setDepth(5);
    const initLang = this.bridge?.getMeta()?.settings?.language ?? 'th';
    this.absorbLabel = this.add
      .text(0, 0, getUiStrings(initLang).canvasAbsorb, {
        fontFamily: '"Press Start 2P", "Noto Sans Thai", sans-serif',
        fontSize: '9px',
        color: '#fde047',
        stroke: '#14121d',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(90)
      .setVisible(false);

    this.bossBarBg = this.add.rectangle(230, 34, 244, 12, 0x14121d, 0.92).setDepth(92).setVisible(false);
    this.bossBarBg.setStrokeStyle(1, 0xfbbf24);
    this.bossBarFill = this.add.rectangle(110, 34, 240, 8, 0xef4444).setOrigin(0, 0.5).setDepth(93).setVisible(false);
    this.bossBarText = this.add
      .text(230, 34, '', {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: '7px',
        color: '#fef08a',
        stroke: '#14121d',
        strokeThickness: 2
      })
      .setOrigin(0.5)
      .setDepth(94)
      .setVisible(false);

    this.ribbonGraphics = this.add.graphics().setDepth(84);
    for (let i = 0; i < 5; i++) {
      const lbl = this.add
        .text(230 + (i - 2) * 32, 15, '', {
          fontFamily: '"Press Start 2P", monospace',
          fontSize: i === 2 ? '9px' : '7px',
          color: '#e2e8f0',
          stroke: '#14121d',
          strokeThickness: 2
        })
        .setOrigin(0.5)
        .setDepth(86);
      this.ribbonLabels.push(lbl);
    }

    this.waveBannerBg = this.add.rectangle(230, 62, 344, 28, 0x14121d, 0.9).setDepth(95).setVisible(false);
    this.waveBannerBg.setStrokeStyle(2, 0xfbbf24);
    this.waveBannerText = this.add
      .text(230, 62, '', {
        fontFamily: '"Press Start 2P", "Noto Sans Thai", sans-serif',
        fontSize: '11px',
        color: '#fde047',
        stroke: '#14121d',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(96)
      .setVisible(false);

    this.setupPointerHandlers();
    this.syncFromBridge();
  }

  public getWaveTelemetry(): { remainingSec: number; defeated: number; total: number } | null {
    if (!this.waveRuntime) return null;
    return {
      remainingSec: Math.max(0, Math.ceil(this.waveRuntime.timeLimit - this.waveRuntime.elapsed)),
      defeated: this.waveRuntime.defeatedCount,
      total: this.waveRuntime.totalEnemies
    };
  }

  public showWaveBanner(label: string, isDanger = false): void {
    if (!this.waveBannerBg || !this.waveBannerText) return;
    this.tweens.killTweensOf([this.waveBannerBg, this.waveBannerText]);
    this.waveBannerBg.setStrokeStyle(2, isDanger ? 0xef4444 : 0xfbbf24);
    this.waveBannerText.setColor(isDanger ? '#fecaca' : '#fde047');
    this.waveBannerText.setText(label);
    this.waveBannerBg.setVisible(true).setAlpha(1).setScale(1, 0.75);
    this.waveBannerText.setVisible(true).setAlpha(1).setScale(0.95);
    this.tweens.add({
      targets: [this.waveBannerBg, this.waveBannerText],
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: 'Back.easeOut'
    });
    this.tweens.add({
      targets: [this.waveBannerBg, this.waveBannerText],
      alpha: 0,
      delay: 1400,
      duration: 380,
      onComplete: () => {
        this.waveBannerBg.setVisible(false);
        this.waveBannerText.setVisible(false);
      }
    });
  }

  public setWaveRuntime(runtime: WaveRuntime | null): void {
    this.waveRuntime = runtime;
    const lang = this.bridge?.getMeta()?.settings?.language ?? 'th';
    const ui = getUiStrings(lang);
    if (!runtime) {
      this.clearEnemyViews();
    } else if (runtime.isBossWave) {
      this.showWaveBanner(
        ui.canvasBossBanner(runtime.wave, runtime.bossName ?? 'Colossus'),
        true
      );
    } else if (runtime.isJudgment) {
      this.showWaveBanner(ui.canvasJudgmentBanner(runtime.wave), true);
    } else {
      this.showWaveBanner(ui.canvasWaveStart(runtime.wave), false);
    }
  }

  private getUnitBaseScale(tier: number, isBoss = false, archetype = ''): number {
    if (isBoss) return 1.12;
    if (archetype === 'brute' || archetype === 'elite') return 1.28;
    if (tier >= 5) return 1.4;
    if (tier === 4) return 1.34;
    if (tier === 3) return 1.28;
    return 1.24;
  }

  public playSummonFx(x: number, y: number, tier: 1 | 2 | 3 | 4 | 5 = 1): void {
    if (!this.fx) return;
    const fxKey = tier >= 3 ? 'level-up' : 'collect-burst';
    const fxScale = tier >= 5 ? 0.68 : tier === 4 ? 0.62 : tier === 3 ? 0.56 : 0.48;
    this.fx.playFx(fxKey, x, y, { scale: fxScale });
    this.feel.triggerTier(this, tier >= 4 ? 'large' : tier === 3 ? 'medium' : 'small');

    if (tier >= 2) {
      const col =
        tier >= 5 ? 0x22d3ee : tier === 4 ? 0xfbbf24 : tier === 3 ? 0xa855f7 : 0x4ade80;
      const ring = this.add.ellipse(x, y + 1, 18, 7).setStrokeStyle(2, col, 0.95).setDepth(96);
      this.tweens.add({
        targets: ring,
        scaleX: tier >= 4 ? 2.8 : 2.1,
        scaleY: tier >= 4 ? 2.6 : 2.0,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy()
      });

      if (tier >= 3) {
        const beamW = tier >= 5 ? 30 : tier === 4 ? 24 : 18;
        const beamOuter = this.add
          .rectangle(x, y - 84, beamW, 196, col, 0.52)
          .setDepth(97);
        const beamCore = this.add
          .rectangle(x, y - 84, Math.max(6, Math.round(beamW * 0.4)), 196, 0xffffff, 0.72)
          .setDepth(98);
        this.tweens.add({
          targets: [beamOuter, beamCore],
          scaleX: 1.7,
          alpha: 0,
          duration: tier >= 4 ? 680 : 520,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            beamOuter.destroy();
            beamCore.destroy();
          }
        });
        if (tier >= 4) {
          this.feel.flashCamera(this, col, 130);
        }
      }
    }
  }

  public playAbsorbFx(x: number, y: number): void {
    if (!this.fx) return;
    this.fx.playFx('level-up', x, y, { scale: 0.52 });
    const view = [...this.allyViews.values()].find(
      (v) => Math.hypot(v.sprite.x - x, v.sprite.y - y) < 12
    );
    if (view) {
      const absorbKey = `${view.sprite.texture.key}:absorb`;
      if (this.anims.exists(absorbKey)) {
        view.sprite.play({ key: absorbKey, startFrame: 0 }, false);
        view.currentAnim = absorbKey;
      }
      this.feel.popSprite(this, view.sprite);
    }
    this.feel.triggerTier(this, 'medium');
  }

  public playJackpotFx(): void {
    if (!this.fx) return;
    this.playSummonFx(168, BOSS_LANE_Y, 5);
    this.fx.playFx('frost-nova', 168, BOSS_LANE_Y, { scale: 0.58 });
    this.feel.flashCamera(this, 0xfef08a, 160);
  }

  public syncFromBridge(): void {
    if (!this.bridge || !this.bgGraphics) return;
    const run = this.bridge.getRun();
    const meta = this.bridge.getMeta();
    const lang = meta.settings.language ?? 'th';
    if (this.absorbLabel) {
      this.absorbLabel.setText(getUiStrings(lang).canvasAbsorb);
    }
    this.feel.configure(meta.settings.shakeStrength, meta.settings.reduceFlash);

    const stageId: StageId = run?.stageId ?? 'open_forest';
    if (this.drawnStageId !== stageId) {
      this.drawStageBackground(stageId);
      this.ambientFx?.setStage(stageId);
      this.drawnStageId = stageId;
    }

    if (!run) {
      this.clearAllViews();
      this.overlayGraphics.clear();
      return;
    }

    this.reconcileAllies(run);
    this.reconcileEnemies();
    this.drawPrepOverlay(run);
    this.drawWaveRibbon(run);
  }

  private drawWaveRibbon(run: RunState): void {
    if (!this.ribbonGraphics || this.ribbonLabels.length === 0) return;
    const g = this.ribbonGraphics;
    g.clear();

    const cx = 230;
    const cy = 15;
    // Pointed plum Slotbound wave ribbon banner
    g.fillStyle(0x1b141d);
    g.fillRect(cx - 88, cy - 8, 176, 16);
    g.fillStyle(0x3b2e3f);
    g.fillRect(cx - 86, cy - 6, 172, 12);
    // Pointed left/right tails
    g.fillTriangle(cx - 88, cy - 8, cx - 96, cy, cx - 88, cy + 8);
    g.fillTriangle(cx + 88, cy - 8, cx + 96, cy, cx + 88, cy + 8);

    // Center white/stone shield crest framing current wave
    const curIsBoss = run.wave > 0 && run.wave % 10 === 0;
    const curIsJudg = !curIsBoss && run.wave > 0 && run.wave % 10 === 5;
    g.fillStyle(0x17111a);
    g.fillRect(cx - 15, cy - 11, 30, 22);
    g.fillStyle(curIsBoss ? 0xdc2626 : curIsJudg ? 0xb45309 : 0xebe6de);
    g.fillRect(cx - 13, cy - 9, 26, 18);

    for (let i = 0; i < 5; i++) {
      const w = run.wave + (i - 2);
      const lbl = this.ribbonLabels[i];
      if (w < 1 || (!run.endlessMode && w > run.maxWaves)) {
        lbl.setVisible(false);
        continue;
      }
      const isB = w % 10 === 0;
      const isJ = !isB && w % 10 === 5;
      lbl.setVisible(true);
      lbl.setPosition(cx + (i - 2) * 32, cy);
      if (i === 2) {
        lbl.setColor(curIsBoss || curIsJudg ? '#fef08a' : '#17111a');
        lbl.setStroke(curIsBoss || curIsJudg ? '#17111a' : '#ebe6de', 0);
        lbl.setText(isB ? `B${w}` : String(w));
      } else {
        lbl.setColor(isB ? '#fca5a5' : isJ ? '#fde047' : '#cbd5e1');
        lbl.setStroke('#14121d', 2);
        lbl.setText(isB ? `B${w}` : isJ ? `J${w}` : String(w));
      }
    }
  }

  private drawStageBackground(stageId: StageId): void {
    const stage = STAGES_BY_ID[stageId] ?? STAGES_BY_ID.open_forest;
    const p = stage.palette;
    const g = this.bgGraphics;
    g.clear();

    if (this.mapImage) {
      this.mapImage.destroy();
      this.mapImage = null;
    }

    const W = ARENA_W;
    const H = ARENA_H;

    // Auto-use Codex ChatGPT-generated map image if present in public/assets/maps/<stageId>.png
    const mapKey = `map_${stageId}`;
    if (this.textures.exists(mapKey)) {
      this.mapImage = this.add.image(0, 0, mapKey).setOrigin(0, 0).setDisplaySize(W, H).setDepth(0);
      return;
    }

    const horizonY = ARENA_HORIZON_Y;

    // Sky gradient bands
    g.fillStyle(Phaser.Display.Color.HexStringToColor(p.skyTop).color);
    g.fillRect(0, 0, W, 46);
    g.fillStyle(Phaser.Display.Color.HexStringToColor(p.skyBottom).color);
    g.fillRect(0, 46, W, horizonY - 46);

    // Jagged ridge / mountain silhouette along horizon (Slotbound Wasteland cliff aesthetic)
    const ridgeCol = Phaser.Display.Color.HexStringToColor(p.horizon).color;
    const cliffDark = Phaser.Display.Color.HexStringToColor(p.propPrimary).color;
    const cliffAcc = Phaser.Display.Color.HexStringToColor(p.propSecondary).color;

    g.fillStyle(ridgeCol);
    g.fillRect(0, horizonY - 22, W, 24);
    for (let x = 0; x < W; x += 22) {
      const h = 14 + ((x * 19) % 28);
      g.fillStyle(cliffDark);
      g.fillRect(x, horizonY - h, 18, h);
      g.fillStyle(ridgeCol);
      g.fillRect(x + 2, horizonY - h + 4, 12, h - 4);
    }

    // Stage-specific crisp pixel props in the upper 38% (keeping lower combat field uncluttered!)
    if (stageId === 'wasteland') {
      // Bleached ribcage & monster skull bones along the cliff base
      g.fillStyle(0xe7e0d2);
      g.fillRect(194, horizonY - 18, 22, 14);
      g.fillRect(190, horizonY - 12, 6, 8);
      g.fillStyle(0x78563c);
      g.fillRect(198, horizonY - 14, 4, 4);
      g.fillRect(206, horizonY - 14, 4, 4);
      for (let r = 0; r < 4; r++) {
        g.fillStyle(0xd6cdbc);
        g.fillRect(222 + r * 7, horizonY - 14 - (r % 2) * 3, 3, 14);
      }
    } else if (stageId === 'open_forest') {
      for (const px of [44, 118, 290, 362, 420]) {
        g.fillStyle(cliffAcc);
        g.fillRect(px - 3, horizonY - 16, 6, 18);
        g.fillStyle(cliffDark);
        g.fillRect(px - 13, horizonY - 36, 26, 22);
        g.fillRect(px - 8, horizonY - 43, 16, 8);
      }
    } else {
      for (const px of [60, 160, 270, 380]) {
        g.fillStyle(cliffAcc);
        g.fillRect(px - 4, horizonY - 24, 8, 24);
        g.fillStyle(0xffffff, 0.28);
        g.fillRect(px - 2, horizonY - 22, 2, 12);
      }
    }

    // Clean sandy / grassy combat lane
    const gTop = Phaser.Display.Color.HexStringToColor(p.groundTop).color;
    const gBody = Phaser.Display.Color.HexStringToColor(p.groundBody).color;
    const gAcc = Phaser.Display.Color.HexStringToColor(p.groundAccent).color;

    g.fillStyle(gTop);
    g.fillRect(0, horizonY, W, 18);
    g.fillStyle(gBody);
    g.fillRect(0, horizonY + 18, W, H - horizonY - 18);

    // Subtle ground pebbles / shadow cracks
    g.fillStyle(gAcc, 0.42);
    for (let i = 0; i < 16; i++) {
      const tx = 44 + ((i * 73) % 390);
      const ty = horizonY + 14 + ((i * 47) % 126);
      g.fillRect(tx, ty, 6, 2);
      g.fillRect(tx + 2, ty - 2, 2, 2);
    }

    // Left Bastion Defense Line
    g.fillStyle(0x2a2335);
    g.fillRect(0, horizonY - 6, 20, H - horizonY + 6);
    g.fillStyle(0x524663);
    g.fillRect(3, horizonY - 2, 13, H - horizonY);
    g.fillStyle(0xfbbf24);
    g.fillRect(17, horizonY, 2, H - horizonY);

    // Enemy spawn threshold on far right
    g.fillStyle(0x14121d, 0.45);
    g.fillRect(446, horizonY + 4, 14, H - horizonY - 8);
    g.fillStyle(0xef4444, 0.55);
    g.fillRect(444, horizonY + 14, 2, H - horizonY - 28);
  }

  private drawPrepOverlay(run: RunState): void {
    const g = this.overlayGraphics;
    g.clear();

    if (run.phase === 'prep') {
      // Subtle deployment zone border on the sandy combat ground floor
      g.lineStyle(1, 0xfef08a, 0.34);
      g.strokeRect(PREP_ZONE.x, PREP_ZONE.y, PREP_ZONE.w, PREP_ZONE.h);
    }

    // Highlight selected unit
    if (run.selectedUnitUid) {
      const sel = run.units.find((u) => u.uid === run.selectedUnitUid);
      if (sel && sel.hp > 0) {
        g.lineStyle(2, run.absorbMode ? 0xfbbf24 : 0x38bdf8, 0.9);
        g.strokeEllipse(sel.x, sel.y + 1, 24, 10);
      }
    }

    // Highlight hovered Absorb target during drag
    if (this.hoverAbsorbTargetUid) {
      const target = run.units.find((u) => u.uid === this.hoverAbsorbTargetUid);
      if (target) {
        g.lineStyle(2, 0x4ade80, 1);
        g.strokeEllipse(target.x, target.y + 1, 30, 14);
        this.absorbLabel.setPosition(Math.round(target.x), Math.round(target.y - 38));
        this.absorbLabel.setVisible(true);
      }
    } else {
      this.absorbLabel.setVisible(false);
    }
  }

  private reconcileAllies(run: RunState): void {
    const catalog = this.bridge.catalog;
    const aliveIds = new Set(run.units.map((u) => u.uid));

    for (const [uid, view] of this.allyViews.entries()) {
      if (!aliveIds.has(uid)) {
        view.aura.destroy();
        view.sprite.destroy();
        view.shadow.destroy();
        view.hpBg.destroy();
        view.hpFill.destroy();
        view.shieldFill.destroy();
        view.badgeText.destroy();
        view.lockBadge.destroy();
        this.allyViews.delete(uid);
      }
    }

    for (const unit of run.units) {
      const def = catalog.alliesById[unit.defId] ?? catalog.allies[0];
      const texKey = `unit_${def.id}`;
      const baseScale = this.getUnitBaseScale(def.tier, false);
      const rarity = getRarityDisplay(def.grade, def.tier);
      const showHalo = def.tier >= 2 || def.class === 'jester';
      let view = this.allyViews.get(unit.uid);

      if (!view) {
        const aura = this.add
          .ellipse(unit.x, unit.y + 1, 24, 9, rarity.hex, showHalo ? 0.16 : 0)
          .setStrokeStyle(1.5, rarity.hex, showHalo ? 0.92 : 0)
          .setDepth(9);
        const shadow = this.add.ellipse(unit.x, unit.y + 1, Math.round(20 * baseScale), Math.round(6 * baseScale), 0x090a14, 0.45).setDepth(10);
        const sprite = this.add.sprite(unit.x, unit.y, texKey).setDepth(Math.round(unit.y)).setScale(baseScale);
        sprite.setOrigin(def.assets.anchor[0], def.assets.anchor[1]);

        const hpBg = this.add.rectangle(unit.x, unit.y - 40, 26, 4, 0x14121d).setDepth(45);
        const hpFill = this.add.rectangle(unit.x - 12, unit.y - 40, 24, 2, 0x4ade80).setOrigin(0, 0.5).setDepth(46);
        const shieldFill = this.add.rectangle(unit.x - 12, unit.y - 43, 24, 2, 0x38bdf8).setOrigin(0, 0.5).setDepth(46);

        const badgeText = this.add
          .text(unit.x, unit.y - 49, '', {
            fontFamily: '"Press Start 2P", monospace',
            fontSize: '6px',
            color: rarity.cssColor,
            stroke: '#14121d',
            strokeThickness: 2
          })
          .setOrigin(0.5)
          .setDepth(47);

        const lockBadge = this.add
          .text(unit.x + 13, unit.y - 34, 'L', {
            fontFamily: '"Press Start 2P", monospace',
            fontSize: '6px',
            color: '#fde047',
            backgroundColor: '#14121d',
            padding: { x: 1, y: 1 }
          })
          .setOrigin(0.5)
          .setDepth(48);

        view = {
          uid: unit.uid,
          baseScale,
          aura,
          sprite,
          shadow,
          hpBg,
          hpFill,
          shieldFill,
          badgeText,
          lockBadge,
          currentAnim: '',
          lastAttackSeq: unit.attackSeq,
          lastSkillSeq: unit.skillSeq
        };
        this.allyViews.set(unit.uid, view);
      }

      if (view.sprite.texture.key !== texKey && this.textures.exists(texKey)) {
        view.sprite.setTexture(texKey);
        view.currentAnim = '';
      }
      if (view.baseScale !== baseScale) {
        view.baseScale = baseScale;
        if (!this.tweens.isTweening(view.sprite)) {
          view.sprite.setScale(baseScale);
        }
      }

      const dead = unit.hp <= 0;
      const drawX = this.draggingUid === unit.uid ? view.sprite.x : unit.x;
      const drawY = this.draggingUid === unit.uid ? view.sprite.y : unit.y;
      const barYOff = Math.round(33 * view.baseScale);

      view.aura.setVisible(!dead && showHalo);
      view.sprite.setVisible(!dead);
      view.shadow.setVisible(!dead);
      view.hpBg.setVisible(!dead);
      view.hpFill.setVisible(!dead);
      view.shieldFill.setVisible(!dead && unit.shield > 0);
      view.badgeText.setVisible(!dead);
      view.lockBadge.setVisible(!dead && unit.locked);

      if (!dead) {
        if (showHalo) {
          view.aura.setPosition(Math.round(drawX), Math.round(drawY + 1));
          view.aura.setFillStyle(rarity.hex, 0.16);
          view.aura.setStrokeStyle(1.5, rarity.hex, 0.92);
          view.aura.setDepth(Math.max(8, Math.round(drawY) - 1));
        }
        view.sprite.setPosition(Math.round(drawX), Math.round(drawY));
        view.sprite.setDepth(this.draggingUid === unit.uid ? 75 : Math.round(drawY));
        view.shadow.setPosition(Math.round(drawX), Math.round(drawY + 1));
        view.shadow.setSize(Math.round(20 * view.baseScale), Math.round(6 * view.baseScale));

        const hpRatio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
        const isDragging = this.draggingUid === unit.uid && this.dragMoved;
        view.hpBg.setPosition(Math.round(drawX), Math.round(drawY - barYOff)).setDepth(isDragging ? 76 : 45);
        view.hpFill.setPosition(Math.round(drawX - 12), Math.round(drawY - barYOff)).setDepth(isDragging ? 77 : 46);
        view.hpFill.width = Math.max(1, Math.round(24 * hpRatio));
        view.hpFill.setFillStyle(hpRatio > 0.45 ? 0x4ade80 : hpRatio > 0.2 ? 0xfbbf24 : 0xef4444);

        const shieldRatio = Math.max(0, Math.min(1, unit.shield / Math.max(1, unit.maxHp)));
        view.shieldFill.setPosition(Math.round(drawX - 12), Math.round(drawY - barYOff - 3)).setDepth(isDragging ? 77 : 46);
        view.shieldFill.width = Math.max(1, Math.round(24 * shieldRatio));

        view.badgeText.setPosition(Math.round(drawX), Math.round(drawY - barYOff - 9)).setDepth(isDragging ? 78 : 47);
        view.badgeText.setColor(rarity.cssColor);
        view.badgeText.setText(`T${def.tier}${rarity.shortLabel} Lv.${unit.absorbLv}`);

        view.lockBadge.setPosition(Math.round(drawX + 13), Math.round(drawY - barYOff + 6)).setDepth(isDragging ? 79 : 48);

        view.sprite.setTint(unit.hitFlashTimer > 0 ? 0xffaaaa : 0xffffff);

        if (unit.skillSeq !== view.lastSkillSeq) {
          view.lastSkillSeq = unit.skillSeq;
          view.lastAttackSeq = unit.attackSeq;
          const skillKey = `${texKey}:skill`;
          if (this.anims.exists(skillKey)) {
            view.sprite.play({ key: skillKey, startFrame: 0 }, false);
            view.currentAnim = skillKey;
          }
          this.triggerLungeTween(view.sprite, 1, true, view.baseScale);
        } else if (unit.attackSeq !== view.lastAttackSeq) {
          view.lastAttackSeq = unit.attackSeq;
          const atkKey = `${texKey}:${def.attack_type === 'heal' ? 'skill' : 'attack'}`;
          if (this.anims.exists(atkKey)) {
            view.sprite.play({ key: atkKey, startFrame: 0 }, false);
            view.currentAnim = atkKey;
          }
          this.triggerLungeTween(view.sprite, 1, false, view.baseScale);
        } else {
          const desiredAnim = `${texKey}:${unit.animState}`;
          const lockAction =
            (view.currentAnim.endsWith(':attack') || view.currentAnim.endsWith(':skill') || view.currentAnim.endsWith(':absorb')) &&
            view.sprite.anims.isPlaying;
          if (!lockAction && view.currentAnim !== desiredAnim && this.anims.exists(desiredAnim)) {
            view.sprite.play(desiredAnim);
            view.currentAnim = desiredAnim;
          }
        }
      }
    }
  }

  private triggerLungeTween(sprite: Phaser.GameObjects.Sprite, dir: 1 | -1, heavy = false, baseScale = 1.24): void {
    if (!sprite.active) return;
    this.tweens.killTweensOf(sprite);
    sprite.setScale(baseScale, baseScale);
    const originX = sprite.x;
    this.tweens.add({
      targets: sprite,
      x: Math.round(originX + dir * (heavy ? 7 : 5)),
      scaleX: baseScale * (heavy ? 1.18 : 1.12),
      scaleY: baseScale * (heavy ? 0.86 : 0.9),
      duration: heavy ? 110 : 85,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (sprite.active) sprite.setScale(baseScale, baseScale);
      }
    });
  }

  private reconcileEnemies(): void {
    const enemies = this.waveRuntime?.enemies ?? [];
    const aliveIds = new Set(enemies.map((e) => e.uid));

    for (const [uid, view] of this.enemyViews.entries()) {
      if (!aliveIds.has(uid)) {
        view.sprite.destroy();
        view.shadow.destroy();
        view.hpBg.destroy();
        view.hpFill.destroy();
        this.enemyViews.delete(uid);
      }
    }

    let activeBoss = null;

    for (const enemy of enemies) {
      if (enemy.isBoss && enemy.hp > 0) activeBoss = enemy;
      const texKey = `unit_${enemy.defId}`;
      const baseScale = this.getUnitBaseScale(1, enemy.isBoss, enemy.archetype);
      let view = this.enemyViews.get(enemy.uid);

      if (!view) {
        const shadow = this.add
          .ellipse(
            enemy.x,
            enemy.y + 1,
            enemy.isBoss ? 52 : Math.round(20 * baseScale),
            enemy.isBoss ? 14 : Math.round(6 * baseScale),
            0x090a14,
            0.5
          )
          .setDepth(10);
        const sprite = this.add.sprite(enemy.x, enemy.y, texKey).setDepth(Math.round(enemy.y)).setScale(baseScale);
        const anchorY = enemy.isBoss ? 0.925 : 0.9167;
        sprite.setOrigin(0.5, anchorY);

        const barW = enemy.isBoss ? 52 : 24;
        const barYOff = enemy.isBoss ? 76 : Math.round(33 * baseScale);
        const hpBg = this.add.rectangle(enemy.x, enemy.y - barYOff, barW + 2, 4, 0x14121d).setDepth(45);
        const hpFill = this.add
          .rectangle(enemy.x - barW / 2, enemy.y - barYOff, barW, 2, enemy.isBoss ? 0xfacc15 : 0xef4444)
          .setOrigin(0, 0.5)
          .setDepth(46);

        view = { uid: enemy.uid, baseScale, sprite, shadow, hpBg, hpFill, currentAnim: '', lastAttackSeq: enemy.attackSeq };
        this.enemyViews.set(enemy.uid, view);
      }

      const barW = enemy.isBoss ? 52 : 24;
      const barYOff = enemy.isBoss ? 76 : Math.round(33 * view.baseScale);
      const hpRatio = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));

      view.sprite.setPosition(Math.round(enemy.x), Math.round(enemy.y));
      view.sprite.setDepth(Math.round(enemy.y));
      view.shadow.setPosition(Math.round(enemy.x), Math.round(enemy.y + 1));

      view.hpBg.setPosition(Math.round(enemy.x), Math.round(enemy.y - barYOff));
      view.hpFill.setPosition(Math.round(enemy.x - barW / 2), Math.round(enemy.y - barYOff));
      view.hpFill.width = Math.max(1, Math.round(barW * hpRatio));

      if (enemy.hitFlashTimer > 0) view.sprite.setTint(0xffffff);
      else if (enemy.slowTimer > 0) view.sprite.setTint(0x67e8f9);
      else view.sprite.clearTint();

      if (enemy.attackSeq !== view.lastAttackSeq) {
        view.lastAttackSeq = enemy.attackSeq;
        const atkKey = `${texKey}:attack`;
        if (this.anims.exists(atkKey)) {
          view.sprite.play({ key: atkKey, startFrame: 0 }, false);
          view.currentAnim = atkKey;
        }
        this.triggerLungeTween(view.sprite, -1, enemy.isBoss, view.baseScale);
      } else {
        const desiredAnim = `${texKey}:${enemy.animState}`;
        const lockAttack = view.currentAnim.endsWith(':attack') && view.sprite.anims.isPlaying;
        if (!lockAttack && view.currentAnim !== desiredAnim && this.anims.exists(desiredAnim)) {
          view.sprite.play(desiredAnim);
          view.currentAnim = desiredAnim;
        }
      }
    }

    if (activeBoss) {
      const bRatio = Math.max(0, Math.min(1, activeBoss.hp / Math.max(1, activeBoss.maxHp)));
      this.bossBarBg.setVisible(true);
      this.bossBarFill.setVisible(true).width = Math.max(2, Math.round(240 * bRatio));
      this.bossBarText.setVisible(true).setText(`${activeBoss.name.toUpperCase()} (${Math.max(0, Math.round(activeBoss.hp))}/${activeBoss.maxHp})`);
    } else {
      this.bossBarBg?.setVisible(false);
      this.bossBarFill?.setVisible(false);
      this.bossBarText?.setVisible(false);
    }
  }

  private clearEnemyViews(): void {
    for (const view of this.enemyViews.values()) {
      view.sprite.destroy();
      view.shadow.destroy();
      view.hpBg.destroy();
      view.hpFill.destroy();
    }
    this.enemyViews.clear();
    this.bossBarBg?.setVisible(false);
    this.bossBarFill?.setVisible(false);
    this.bossBarText?.setVisible(false);
  }

  private clearAllViews(): void {
    for (const view of this.allyViews.values()) {
      view.aura.destroy();
      view.sprite.destroy();
      view.shadow.destroy();
      view.hpBg.destroy();
      view.hpFill.destroy();
      view.shieldFill.destroy();
      view.badgeText.destroy();
      view.lockBadge.destroy();
    }
    this.allyViews.clear();
    this.clearEnemyViews();
  }

  private setupPointerHandlers(): void {
    const finishDrag = (cancelled = false) => {
      if (this.tappedCombatUid) {
        const combatUid = this.tappedCombatUid;
        this.tappedCombatUid = null;
        if (!cancelled && this.bridge) {
          this.bridge.onSelectUnit(combatUid, true);
        }
      }

      if (!this.draggingUid || !this.bridge) return;
      const run = this.bridge.getRun();
      const draggedUid = this.draggingUid;
      const wasDragged = this.dragMoved;
      const view = this.allyViews.get(draggedUid);
      const targetUid = this.hoverAbsorbTargetUid;

      this.draggingUid = null;
      this.dragMoved = false;
      this.hoverAbsorbTargetUid = null;

      if (cancelled || !run || run.phase !== 'prep' || !view) {
        if (view) {
          view.sprite.setPosition(this.dragStartX, this.dragStartY);
        }
        this.syncFromBridge();
        return;
      }

      if (!wasDragged) {
        view.sprite.setPosition(this.dragStartX, this.dragStartY);
        this.syncFromBridge();
        this.bridge.onSelectUnit(draggedUid, true);
        return;
      }

      if (targetUid) {
        view.sprite.setPosition(this.dragStartX, this.dragStartY);
        this.bridge.onAbsorbUnit(targetUid, draggedUid);
      } else {
        this.bridge.onMoveUnit(draggedUid, Math.round(view.sprite.x), Math.round(view.sprite.y));
      }
      this.syncFromBridge();
    };

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.bridge) return;
      this.bridge.sound.unlock();
      const run = this.bridge.getRun();
      if (!run) return;
      if (
        run.pendingCoreDraft ||
        run.pendingImprint ||
        run.pendingPromotion ||
        run.pendingAwakening
      ) {
        return;
      }

      this.draggingUid = null;
      this.dragMoved = false;
      this.tappedCombatUid = null;
      this.hoverAbsorbTargetUid = null;

      // Find nearest unit within generous touch hit radius (28px in 460x296 virtual space)
      let hitUid: string | null = null;
      let bestDist = 28;
      for (const unit of run.units) {
        if (unit.hp <= 0) continue;
        const d = Math.hypot(pointer.x - unit.x, pointer.y - (unit.y - 12));
        if (d < bestDist) {
          bestDist = d;
          hitUid = unit.uid;
        }
      }

      if (!hitUid) {
        this.lastHoverUnitUid = null;
        this.bridge.onHoverUnit?.(null);
        run.selectedUnitUid = null;
        this.drawPrepOverlay(run);
        this.bridge.onSelectUnit(null, false);
        return;
      }

      if (run.phase === 'prep' && run.absorbMode && run.selectedUnitUid && run.selectedUnitUid !== hitUid) {
        const donor = run.units.find((u) => u.uid === hitUid);
        if (donor && !donor.locked) {
          this.bridge.onAbsorbUnit(run.selectedUnitUid, hitUid);
          return;
        }
      }

      this.lastHoverUnitUid = null;
      this.bridge.onHoverUnit?.(null);
      // Select visually inside canvas WITHOUT calling onSelectUnit (which re-renders & detaches canvas!)
      run.selectedUnitUid = hitUid;
      this.bridge.sound.playUiClick();
      this.drawPrepOverlay(run);

      if (run.phase === 'prep') {
        const unit = run.units.find((u) => u.uid === hitUid)!;
        this.draggingUid = hitUid;
        this.dragMoved = false;
        this.dragPointerStartX = pointer.x;
        this.dragPointerStartY = pointer.y;
        this.dragStartX = unit.x;
        this.dragStartY = unit.y;
        this.dragOffsetX = unit.x - pointer.x;
        this.dragOffsetY = unit.y - pointer.y;
      } else {
        this.tappedCombatUid = hitUid;
        this.dragPointerStartX = pointer.x;
        this.dragPointerStartY = pointer.y;
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.bridge) return;
      if (!this.draggingUid) {
        const run = this.bridge.getRun();
        let hoverUnit: { uid: string; x: number; y: number } | null = null;
        if (
          run &&
          !run.pendingCoreDraft &&
          !run.pendingImprint &&
          !run.pendingPromotion &&
          !run.pendingAwakening
        ) {
          let bestDist = 28;
          for (const unit of run.units) {
            if (unit.hp <= 0) continue;
            const d = Math.hypot(pointer.x - unit.x, pointer.y - (unit.y - 12));
            if (d < bestDist) {
              bestDist = d;
              hoverUnit = unit;
            }
          }
        }
        const nextUid = hoverUnit?.uid ?? null;
        if (nextUid !== this.lastHoverUnitUid) {
          this.lastHoverUnitUid = nextUid;
          if (hoverUnit) {
            this.bridge.onHoverUnit?.(
              hoverUnit.uid,
              (hoverUnit.x / ARENA_W) * 100,
              (hoverUnit.y / ARENA_H) * 100
            );
          } else {
            this.bridge.onHoverUnit?.(null);
          }
        }
        return;
      }
      if (!pointer.isDown) {
        finishDrag(false);
        return;
      }
      const run = this.bridge.getRun();
      if (!run || run.phase !== 'prep') {
        finishDrag(true);
        return;
      }

      const view = this.allyViews.get(this.draggingUid);
      const draggedUnit = run.units.find((u) => u.uid === this.draggingUid);
      if (!view || !draggedUnit) {
        finishDrag(true);
        return;
      }

      if (!this.dragMoved) {
        if (Math.hypot(pointer.x - this.dragPointerStartX, pointer.y - this.dragPointerStartY) < 6) {
          return;
        }
        this.dragMoved = true;
      }

      const nx = Math.max(ALLY_MIN_X, Math.min(ALLY_MAX_X, pointer.x + this.dragOffsetX));
      const ny = Math.max(WALK_MIN_Y, Math.min(WALK_MAX_Y, pointer.y + this.dragOffsetY));
      const rx = Math.round(nx);
      const ry = Math.round(ny);
      const barYOff = Math.round(33 * view.baseScale);

      view.sprite.setPosition(rx, ry).setDepth(75);
      view.shadow.setPosition(rx, ry + 1);
      view.aura.setPosition(rx, ry + 1);
      view.hpBg.setPosition(rx, ry - barYOff).setDepth(76);
      view.hpFill.setPosition(rx - 12, ry - barYOff).setDepth(77);
      view.shieldFill.setPosition(rx - 12, ry - barYOff - 3).setDepth(77);
      view.badgeText.setPosition(rx, ry - barYOff - 9).setDepth(78);
      view.lockBadge.setPosition(rx + 13, ry - barYOff + 6).setDepth(79);

      // Check Absorb target hover (only if dragged unit is unlocked)
      let hoverTarget: string | null = null;
      if (!draggedUnit.locked) {
        let best = 24;
        for (const other of run.units) {
          if (other.uid === this.draggingUid) continue;
          const d = Math.hypot(nx - other.x, ny - other.y);
          if (d < best) {
            best = d;
            hoverTarget = other.uid;
          }
        }
      }
      this.hoverAbsorbTargetUid = hoverTarget;
      if (hoverTarget) {
        const targetUnit = run.units.find((u) => u.uid === hoverTarget);
        const donorDef = this.bridge.catalog.alliesById[draggedUnit.defId];
        const recipDef = targetUnit ? this.bridge.catalog.alliesById[targetUnit.defId] : null;
        if (donorDef && recipDef) {
          const gained = computeAbsorbGain(
            draggedUnit.absorbLv,
            donorDef.tier,
            donorDef.class === recipDef.class
          );
          const lang = this.bridge.getMeta().settings.language ?? 'th';
          this.absorbLabel.setText(`${getUiStrings(lang).canvasAbsorb} +${gained} Lv`);
        }
      }
      this.drawPrepOverlay(run);
    });

    this.input.on('pointerup', () => finishDrag(false));
    this.input.on('pointerupoutside', () => finishDrag(false));
    this.input.on('pointercancel', () => finishDrag(true));
    this.input.on('pointerout', () => {
      if (this.lastHoverUnitUid !== null) {
        this.lastHoverUnitUid = null;
        this.bridge?.onHoverUnit?.(null);
      }
    });

    this.boundWindowBlur = () => finishDrag(true);
    window.addEventListener('blur', this.boundWindowBlur);
    const cleanupBlur = () => {
      if (this.boundWindowBlur) {
        window.removeEventListener('blur', this.boundWindowBlur);
        this.boundWindowBlur = null;
      }
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanupBlur);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanupBlur);
  }

  public update(_time: number, deltaMs: number): void {
    const realDt = Math.min(0.05, deltaMs / 1000);
    this.feel.update(this, realDt);

    if (!this.bridge) return;
    const run = this.bridge.getRun();
    const meta = this.bridge.getMeta();
    this.ambientFx?.update(realDt, meta.settings.reduceFlash);
    if (!run || run.phase !== 'combat' || !this.waveRuntime || this.waveRuntime.finished) {
      return;
    }

    const simDt = realDt * meta.settings.battleSpeed;
    const events = stepCombatSim(
      run,
      this.waveRuntime,
      meta,
      this.bridge.catalog,
      simDt
    );

    for (const ev of events) {
      if (ev.type === 'projectile' && ev.targetX !== undefined && ev.targetY !== undefined) {
        this.fx.spawnProjectile(ev.x, ev.y, ev.targetX, ev.targetY, ev.classId ?? 'archer');
      } else if (ev.type === 'attack') {
        if (ev.fxKey) {
          this.fx.playFx(ev.fxKey, ev.x, ev.y, { flipX: ev.flipX });
        }
      } else if (ev.type === 'hit' || ev.type === 'crit') {
        if (ev.fxKey) {
          this.fx.playFx(ev.fxKey, ev.x, ev.y, { flipX: ev.flipX });
        }
        if (ev.value) {
          this.fx.spawnDamageNumber(ev.x, ev.y, ev.value, ev.type === 'crit' ? 'crit' : 'normal');
        }
        this.bridge.sound.playHit(ev.type === 'crit');
        if (ev.type === 'crit' || ev.isBoss) {
          this.feel.triggerTier(this, ev.isBoss ? 'medium' : 'small');
        }
      } else if (ev.type === 'heal') {
        if (ev.fxKey) this.fx.playFx(ev.fxKey, ev.x, ev.y);
        if (ev.value) this.fx.spawnDamageNumber(ev.x, ev.y, ev.value, 'heal');
        this.bridge.sound.playHeal();
      } else if (ev.type === 'block') {
        if (ev.fxKey) this.fx.playFx(ev.fxKey, ev.x, ev.y, { scale: 0.48 });
      } else if (ev.type === 'skill') {
        if (ev.fxKey) this.fx.playFx(ev.fxKey, ev.x, ev.y, { scale: 0.48 });
        if (ev.fxKey === 'coin-drop') this.bridge.sound.playCoin();
      } else if (ev.type === 'enemy_die' || ev.type === 'ally_die') {
        if (ev.fxKey) this.fx.playFx(ev.fxKey, ev.x, ev.y);
        if (ev.isBoss) {
          this.feel.triggerTier(this, 'large');
          this.feel.flashCamera(this, 0xfef08a, 140);
        }
      } else if (ev.type === 'leak' || ev.type === 'judgment_fail') {
        if (ev.fxKey) this.fx.playFx(ev.fxKey, ev.x, ev.y);
        this.feel.triggerTier(this, 'large');
        this.feel.flashCamera(this, 0xef4444, 150);
        this.bridge.sound.playHeartLost();
      } else if (ev.type === 'wave_clear') {
        this.fx.playFx('level-up', 220, 175, { scale: 0.65 });
      }
    }

    this.reconcileAllies(run);
    this.reconcileEnemies();

    this.combatTickNotifyAccum += realDt;
    if (this.combatTickNotifyAccum >= 0.12) {
      this.combatTickNotifyAccum = 0;
      this.bridge.onStateTick();
    }

    if (this.waveRuntime.finished) {
      const won = this.waveRuntime.won;
      const reason = this.waveRuntime.failReason;
      this.waveRuntime = null;
      this.bridge.onWaveEnded(won, reason);
    }
  }
}
