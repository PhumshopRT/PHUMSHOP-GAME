import { UserSettings } from '../types/game';

export type SoundBus = 'sfx' | 'music' | 'ui';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private settings: UserSettings = {
    masterVolume: 0.75,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    shakeStrength: 0.8,
    reduceFlash: false,
    battleSpeed: 1,
    language: 'th'
  };

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.uiGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.uiGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applySettings(this.settings);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public applySettings(settings: UserSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const curve = (v: number) => {
      const c = Math.max(0, Math.min(1, v));
      return c <= 0.001 ? 0 : c * c;
    };
    this.masterGain.gain.setTargetAtTime(curve(settings.masterVolume) * 0.7, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(curve(settings.sfxVolume), now, 0.02);
    this.uiGain.gain.setTargetAtTime(curve(settings.sfxVolume) * 0.9, now, 0.02);
    this.musicGain.gain.setTargetAtTime(curve(settings.musicVolume) * 0.35, now, 0.02);
  }

  private getBus(bus: SoundBus): GainNode | null {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    if (bus === 'sfx') return this.sfxGain;
    if (bus === 'music') return this.musicGain;
    return this.uiGain;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    type: OscillatorType,
    bus: SoundBus,
    vol = 0.22,
    delay = 0
  ): void {
    const dest = this.getBus(bus);
    if (!this.ctx || !dest) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  public playUiClick(): void {
    this.unlock();
    this.tone(540, 720, 0.05, 'square', 'ui', 0.12);
  }

  public playReelTick(pitchOffset = 0): void {
    this.unlock();
    const f = 310 + pitchOffset * 35 + (Math.random() - 0.5) * 20;
    this.tone(f, f * 0.8, 0.035, 'triangle', 'ui', 0.14);
  }

  public playReelStop(colIndex: number): void {
    this.unlock();
    const base = 180 + colIndex * 45;
    this.tone(base, base * 0.65, 0.08, 'square', 'ui', 0.18);
  }

  public playNudge(): void {
    this.unlock();
    this.tone(420, 630, 0.06, 'square', 'ui', 0.16);
  }

  public playPaylineWin(count: number): void {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const limit = Math.min(4, 2 + count);
    for (let i = 0; i < limit; i++) {
      this.tone(notes[i], notes[i], 0.11, 'square', 'ui', 0.18, i * 0.07);
    }
  }

  public playJackpot(): void {
    this.unlock();
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    arp.forEach((f, idx) => {
      this.tone(f, f * 1.02, 0.18, 'square', 'ui', 0.22, idx * 0.075);
    });
  }

  public playAbsorb(): void {
    this.unlock();
    this.tone(240, 720, 0.22, 'sawtooth', 'sfx', 0.18);
    this.tone(480, 960, 0.18, 'triangle', 'sfx', 0.16, 0.08);
  }

  public playPromote(): void {
    this.unlock();
    const fanfare = [440, 554.37, 659.25, 880];
    fanfare.forEach((f, i) => this.tone(f, f, 0.15, 'square', 'ui', 0.2, i * 0.08));
  }

  public playHit(isCrit = false): void {
    const jitter = 0.92 + Math.random() * 0.16;
    if (isCrit) {
      this.tone(520 * jitter, 140, 0.14, 'sawtooth', 'sfx', 0.22);
      this.tone(880 * jitter, 420, 0.09, 'square', 'sfx', 0.16);
    } else {
      this.tone(220 * jitter, 95, 0.07, 'triangle', 'sfx', 0.14);
    }
  }

  public playHeal(): void {
    this.tone(523, 784, 0.14, 'sine', 'sfx', 0.14);
  }

  public playCoin(): void {
    this.tone(987.77, 1318.51, 0.09, 'square', 'sfx', 0.12);
  }

  public playJudgmentHorn(): void {
    this.unlock();
    this.tone(146.83, 138.59, 0.45, 'sawtooth', 'sfx', 0.24);
    this.tone(220, 207.65, 0.45, 'square', 'sfx', 0.18, 0.05);
  }

  public playHeartLost(): void {
    this.tone(320, 110, 0.26, 'sawtooth', 'sfx', 0.24);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => this.tone(n, n, 0.2, 'square', 'ui', 0.2, idx * 0.11));
  }

  public playDefeat(): void {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => this.tone(n, n * 0.95, 0.22, 'sawtooth', 'ui', 0.2, idx * 0.14));
  }

  public startMusicLoop(): void {
    if (typeof window === 'undefined' || this.musicTimer !== null) return;
    const bassLine = [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 174.61, 196.0];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.settings.musicVolume <= 0.01 || this.settings.masterVolume <= 0.01) return;
      const note = bassLine[this.musicStep % bassLine.length];
      this.tone(note, note, 0.24, 'triangle', 'music', 0.14);
      if (this.musicStep % 2 === 0) {
        this.tone(note * 2, note * 2, 0.12, 'square', 'music', 0.05, 0.12);
      }
      this.musicStep += 1;
    }, 360);
  }

  public stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
