import { ChainsBiomeId, GameSettings } from '../types';

class ChainsAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private musicEnabled = true;
  private musicVolume = 0.55;
  private sfxVolume = 0.75;
  private lastStepAt = 0;
  private lastChainClinkAt = 0;
  private currentBiome: ChainsBiomeId = 'forest';

  public applySettings(settings: GameSettings): void {
    this.musicEnabled = settings.musicEnabled;
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        this.musicEnabled ? this.musicVolume * 0.16 : 0,
        this.ctx.currentTime,
        0.12
      );
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.45, this.ctx.currentTime, 0.08);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.musicVolume * 0.16 : 0;
      this.sfxGain.gain.value = this.sfxVolume * 0.45;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public startAmbience(biome: ChainsBiomeId): void {
    this.unlock();
    this.currentBiome = biome;
    if (!this.ctx || !this.musicGain) return;
    if (this.droneOsc) {
      this.updateBiomeTone(biome);
      return;
    }
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(this.musicGain);
    osc1.start();
    osc2.start();
    this.droneOsc = osc1;
    this.droneOsc2 = osc2;
    this.updateBiomeTone(biome);
  }

  public updateBiomeTone(biome: ChainsBiomeId): void {
    this.currentBiome = biome;
    if (!this.ctx || !this.droneOsc || !this.droneOsc2) return;
    const freqMap: Record<ChainsBiomeId, [number, number]> = {
      forest: [130.8, 196.0],
      mountains: [146.8, 220.0],
      caves: [98.0, 146.8],
      ice: [174.6, 261.6],
      volcano: [82.4, 123.5],
      sky_islands: [196.0, 293.7],
      castle: [110.0, 164.8],
    };
    const [f1, f2] = freqMap[biome] ?? [130.8, 196.0];
    this.droneOsc.frequency.setTargetAtTime(f1, this.ctx.currentTime, 0.8);
    this.droneOsc2.frequency.setTargetAtTime(f2, this.ctx.currentTime, 0.8);
  }

  public stopAmbience(): void {
    try {
      this.droneOsc?.stop();
      this.droneOsc2?.stop();
    } catch {
      // ignore
    }
    this.droneOsc = null;
    this.droneOsc2 = null;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durSec: number,
    type: OscillatorType,
    vol = 0.3
  ): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durSec);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + durSec);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + durSec + 0.02);
  }

  public playFootstep(material: string): void {
    const now = performance.now();
    if (now - this.lastStepAt < 280) return;
    this.lastStepAt = now;
    const baseFreq =
      material === 'ice'
        ? 440
        : material === 'wood'
        ? 165
        : material === 'crystal'
        ? 520
        : material === 'grass'
        ? 130
        : 190;
    this.playTone(baseFreq, baseFreq * 0.55, 0.065, 'triangle', 0.22);
  }

  public playJump(): void {
    this.playTone(210, 420, 0.14, 'sine', 0.3);
  }

  public playBounce(): void {
    this.playTone(190, 680, 0.24, 'triangle', 0.38);
  }

  public playChainClink(tensionRatio: number): void {
    const now = performance.now();
    if (now - this.lastChainClinkAt < 420) return;
    this.lastChainClinkAt = now;
    const f = 680 + Math.min(1, tensionRatio) * 520;
    this.playTone(f, f * 0.72, 0.09, 'square', 0.14);
  }

  public playCheckpoint(): void {
    this.playTone(392, 523.25, 0.16, 'triangle', 0.35);
    setTimeout(() => this.playTone(523.25, 659.25, 0.22, 'triangle', 0.35), 95);
    setTimeout(() => this.playTone(659.25, 783.99, 0.32, 'sine', 0.36), 190);
  }

  public playRespawn(): void {
    this.playTone(320, 120, 0.28, 'sawtooth', 0.24);
  }

  public playImpact(intensity: number): void {
    const clamped = Math.max(0.2, Math.min(1, intensity));
    this.playTone(115, 38, 0.18 + clamped * 0.1, 'triangle', 0.28 + clamped * 0.25);
    this.playTone(72, 26, 0.22, 'sine', 0.3 * clamped);
  }

  public playShatter(material: string): void {
    const startF = material === 'cracked_stone' ? 280 : 420;
    this.playTone(startF, 68, 0.16, 'sawtooth', 0.28);
    setTimeout(() => this.playTone(startF * 1.35, 95, 0.14, 'square', 0.18), 35);
    setTimeout(() => this.playTone(180, 48, 0.18, 'triangle', 0.22), 75);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.03, 0.35, 'triangle', 0.4), idx * 120);
    });
  }

  public getCurrentBiome(): ChainsBiomeId {
    return this.currentBiome;
  }
}

export const chainsAudio = new ChainsAudioEngine();
