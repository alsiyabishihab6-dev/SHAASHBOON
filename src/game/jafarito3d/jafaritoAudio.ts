import { GameSettings } from '../types';

export type JafaritoVoiceLineId =
  | 'laugh_taunt'
  | 'house_intruder'
  | 'monologue_forever'
  | 'spotted_chase'
  | 'caught_laugh';

export interface JafaritoSubtitleState {
  id: JafaritoVoiceLineId;
  speakerAr: string;
  textAr: string;
  mood: 'taunt' | 'angry' | 'chase' | 'laugh';
  visible: boolean;
}

const AUDIO_PATHS = {
  drone: '/assets/aistudio/horror-4_ed691641.mp3',
  screech: '/assets/aistudio/horror-5_b7df8a79.mp3',
  thunder: '/assets/aistudio/thunder-5_533b5c43.mp3',
  beepHorn: '/assets/aistudio/beep-4_1e04b90b.mp3',
  door: '/assets/aistudio/door-1_a5f3bf20.mp3',
  footsteps: '/assets/aistudio/footsteps-3_fbe86e55.mp3',
  rain: '/assets/aistudio/rain-1_7597d7ad.mp3',
  wind: '/assets/aistudio/wind-3_8ddb30d5.mp3',
  heartbeat: '/assets/aistudio/heartbeat-2_b7669dca.mp3',
  voiceLaughTaunt:
    '/assets/aistudio/___-___-__-_____-___-____-_____-2026-12-07-22-40-_laughing_-__-____......-____-___....-__-_____73485fe3.mp3',
  voiceHouseIntruder:
    '/assets/aistudio/___-___-__-_____-___-____-_____-2026-12-07-22-39-____-__-____-__-______angry__9d8e9428.mp3',
  voiceMonologueForever:
    '/assets/aistudio/___-___-__-_____-___-____-_____-2026-12-07-22-42-___-___-___-____-_____-_______-___-.....-_____-__28fa798d.mp3',
  voiceSpottedChase:
    '/assets/aistudio/___-___-__-_____-___-____-_____-2026-12-07-22-42-__-__-_____-____-___-___-_angry_-_angry__f410f06c.mp3',
  voiceCaughtLaugh:
    '/assets/aistudio/___-___-__-_____-___-____-_____-2026-12-07-22-44-_____-__-_laughing_-___________________________f2661fb6.mp3',
} as const;

const VOICE_CATALOG: Record<
  JafaritoVoiceLineId,
  {
    src: string;
    textAr: string;
    mood: JafaritoSubtitleState['mood'];
    fallbackDurationMs: number;
  }
> = {
  laugh_taunt: {
    src: AUDIO_PATHS.voiceLaughTaunt,
    textAr: 'هيهيهيهي... لا تخف... تعال إليّ... لا تهرب!',
    mood: 'taunt',
    fallbackDurationMs: 6200,
  },
  house_intruder: {
    src: AUDIO_PATHS.voiceHouseIntruder,
    textAr: 'أشعر أن أحداً في منزلي...',
    mood: 'angry',
    fallbackDurationMs: 3600,
  },
  monologue_forever: {
    src: AUDIO_PATHS.voiceMonologueForever,
    textAr: 'أنت لست سوى حشرة صغيرة بالنسبة إليّ... ستبقى محبوساً في هذا المنزل إلى الأبد! ههههاهاهاها!',
    mood: 'taunt',
    fallbackDurationMs: 10200,
  },
  spotted_chase: {
    src: AUDIO_PATHS.voiceSpottedChase,
    textAr: 'ها قد رأيتك! تعال إلى هنا!',
    mood: 'chase',
    fallbackDurationMs: 4200,
  },
  caught_laugh: {
    src: AUDIO_PATHS.voiceCaughtLaugh,
    textAr: 'أمسكت بك! ههههههههههههههااااااا!',
    mood: 'laugh',
    fallbackDurationMs: 3600,
  },
};

/**
 * Isolated Horror Audio + Voice + Synchronized Subtitle Engine for THE BUTCHER JAFARITO (SXF4).
 * Integrates all 14 real horror .mp3 assets plus low-latency Web Audio synthesis fallback.
 */
class JafaritoAudioEngine {
  private ctx: AudioContext | null = null;
  private musicVolume = 0.55;
  private sfxVolume = 0.75;
  private musicEnabled = true;

  private ambienceNodes: AudioNode[] = [];
  private ambienceGain: GainNode | null = null;
  private ambienceRunning = false;
  private ambienceMood: 'menu' | 'play' | 'ending' = 'menu';

  // Looping MP3 ambience stems
  private droneAudio: HTMLAudioElement | null = null;
  private rainAudio: HTMLAudioElement | null = null;
  private windAudio: HTMLAudioElement | null = null;
  private heartbeatAudio: HTMLAudioElement | null = null;
  private heartbeatIdleTimer: number | null = null;

  // One-shot clip throttles & active voice tracking
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private activeVoiceClearTimer: number | null = null;
  private lastDoorAudioMs = 0;
  private lastStepAudioMs = 0;
  private lastVoiceStartMs = 0;
  private subtitleState: JafaritoSubtitleState | null = null;
  private subtitleListeners = new Set<(sub: JafaritoSubtitleState | null) => void>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createAudioEl(src: string, loop: boolean, volume: number): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    const el = new Audio(src);
    el.loop = loop;
    el.preload = 'auto';
    el.volume = Math.max(0, Math.min(1, volume));
    return el;
  }

  private tryPlayLoop(el: HTMLAudioElement | null): void {
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {
        // Browser autoplay blocked until first user pointer/key unlock
      });
    }
  }

  private playOneShotMp3(
    src: string,
    volume: number,
    playbackRate = 1,
    maxDurationMs?: number
  ): HTMLAudioElement | null {
    if (volume <= 0.01) return null;
    const el = this.createAudioEl(src, false, volume);
    if (!el) return null;
    el.playbackRate = playbackRate;
    void el.play().catch(() => {});
    if (maxDurationMs && typeof window !== 'undefined') {
      window.setTimeout(() => {
        try {
          el.pause();
          el.currentTime = 0;
        } catch {
          // ignore
        }
      }, maxDurationMs);
    }
    return el;
  }

  public unlock(): void {
    this.ensureContext();
    if (this.ambienceRunning && this.musicEnabled) {
      this.tryPlayLoop(this.droneAudio);
      this.tryPlayLoop(this.rainAudio);
      this.tryPlayLoop(this.windAudio);
    }
  }

  public subscribeSubtitle(cb: (sub: JafaritoSubtitleState | null) => void): () => void {
    this.subtitleListeners.add(cb);
    cb(this.subtitleState);
    return () => {
      this.subtitleListeners.delete(cb);
    };
  }

  private emitSubtitle(next: JafaritoSubtitleState | null): void {
    this.subtitleState = next;
    for (const cb of this.subtitleListeners) {
      cb(next);
    }
  }

  public isVoicePlaying(): boolean {
    return Boolean(this.subtitleState?.visible);
  }

  public stopVoice(): void {
    if (this.activeVoiceClearTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.activeVoiceClearTimer);
      this.activeVoiceClearTimer = null;
    }
    if (this.activeVoiceAudio) {
      try {
        this.activeVoiceAudio.pause();
        this.activeVoiceAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeVoiceAudio = null;
    }
    this.emitSubtitle(null);
  }

  /**
   * Plays one of Jafarito's 5 real spoken Arabic lines while publishing synchronized subtitles.
   */
  public playVoiceLine(
    id: JafaritoVoiceLineId,
    options?: { force?: boolean; volumeBoost?: number }
  ): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!options?.force) {
      if (this.activeVoiceAudio && !this.activeVoiceAudio.paused) return false;
      if (now - this.lastVoiceStartMs < 1400) return false;
    }

    const meta = VOICE_CATALOG[id];
    if (!meta) return false;

    this.stopVoice();
    this.lastVoiceStartMs = now;

    const vol = Math.min(1, Math.max(0.15, (this.sfxVolume * 0.92 + 0.12) * (options?.volumeBoost ?? 1)));
    const el = this.createAudioEl(meta.src, false, this.sfxVolume <= 0.01 ? 0 : vol);
    this.activeVoiceAudio = el;

    this.emitSubtitle({
      id,
      speakerAr: 'السفاح جعفريتو',
      textAr: meta.textAr,
      mood: meta.mood,
      visible: true,
    });

    const clearIfCurrent = () => {
      if (this.activeVoiceAudio === el) {
        this.activeVoiceAudio = null;
        this.emitSubtitle(null);
      }
    };

    if (el) {
      el.addEventListener('ended', clearIfCurrent, { once: true });
      el.addEventListener('error', clearIfCurrent, { once: true });
      void el.play().catch(() => {
        // Still keep subtitle visible for dramatic readable duration if autoplay is paused
      });
    }

    if (typeof window !== 'undefined') {
      this.activeVoiceClearTimer = window.setTimeout(clearIfCurrent, meta.fallbackDurationMs);
    }
    return true;
  }

  public applySettings(settings: GameSettings): void {
    this.musicVolume = Math.max(0, Math.min(1, settings.musicVolume ?? 0.55));
    this.sfxVolume = Math.max(0, Math.min(1, settings.sfxVolume ?? 0.75));
    this.musicEnabled = settings.musicEnabled ?? true;

    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(
        this.musicEnabled ? 0.08 * this.musicVolume : 0,
        this.ctx.currentTime,
        0.15
      );
    }

    const mv = this.musicEnabled ? this.musicVolume : 0;
    if (this.droneAudio) {
      this.droneAudio.volume = (this.ambienceMood === 'menu' ? 0.52 : 0.42) * mv;
    }
    if (this.rainAudio) {
      this.rainAudio.volume =
        (this.ambienceMood === 'ending' ? 0.65 : this.ambienceMood === 'menu' ? 0.38 : 0.16) * mv;
    }
    if (this.windAudio) {
      this.windAudio.volume = (this.ambienceMood === 'menu' ? 0.34 : 0.24) * mv;
    }
    if (this.activeVoiceAudio) {
      this.activeVoiceAudio.volume = this.sfxVolume <= 0.01 ? 0 : Math.min(1, this.sfxVolume * 0.95);
    }

    if (!this.musicEnabled) {
      this.stopAmbience();
    }
  }

  public startAmbience(mood: 'menu' | 'play' | 'ending'): void {
    this.ambienceMood = mood;
    if (!this.musicEnabled) return;
    this.stopAmbience();

    const mv = this.musicVolume;
    this.droneAudio = this.createAudioEl(
      AUDIO_PATHS.drone,
      true,
      (mood === 'menu' ? 0.52 : mood === 'ending' ? 0.32 : 0.4) * mv
    );
    this.rainAudio = this.createAudioEl(
      AUDIO_PATHS.rain,
      true,
      (mood === 'ending' ? 0.65 : mood === 'menu' ? 0.38 : 0.16) * mv
    );
    this.windAudio = this.createAudioEl(
      AUDIO_PATHS.wind,
      true,
      (mood === 'menu' ? 0.34 : 0.24) * mv
    );

    this.tryPlayLoop(this.droneAudio);
    if (mood !== 'play' || mv > 0.05) {
      this.tryPlayLoop(this.rainAudio);
      this.tryPlayLoop(this.windAudio);
    }

    // Subtle sub-bass reinforcement via Web Audio
    const ctx = this.ensureContext();
    if (ctx) {
      const master = ctx.createGain();
      master.gain.value = (mood === 'menu' ? 0.09 : 0.06) * mv;
      master.connect(ctx.destination);
      this.ambienceGain = master;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.value = mood === 'menu' ? 41.2 : 36.7;
      filter.type = 'lowpass';
      filter.frequency.value = 115;
      osc.connect(filter);
      filter.connect(master);
      osc.start();
      this.ambienceNodes.push(osc, filter);
    }

    this.ambienceRunning = true;
  }

  public stopAmbience(): void {
    this.ambienceRunning = false;
    for (const el of [this.droneAudio, this.rainAudio, this.windAudio, this.heartbeatAudio]) {
      if (el) {
        try {
          el.pause();
          el.currentTime = 0;
        } catch {
          // ignore
        }
      }
    }
    this.droneAudio = null;
    this.rainAudio = null;
    this.windAudio = null;
    this.heartbeatAudio = null;

    if (this.heartbeatIdleTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.heartbeatIdleTimer);
      this.heartbeatIdleTimer = null;
    }

    for (const node of this.ambienceNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.ambienceNodes = [];
    if (this.ambienceGain) {
      try {
        this.ambienceGain.disconnect();
      } catch {
        // Ignore
      }
      this.ambienceGain = null;
    }
  }

  public playThunder(volumeScale = 0.85): void {
    if (this.sfxVolume <= 0.01 && !this.musicEnabled) return;
    const vol = Math.min(1, Math.max(0.15, volumeScale * Math.max(this.sfxVolume, this.musicVolume)));
    this.playOneShotMp3(AUDIO_PATHS.thunder, vol);
  }

  public playEscapeCarHorn(): void {
    if (this.sfxVolume <= 0.01 && !this.musicEnabled) return;
    const vol = Math.min(1, Math.max(0.35, this.sfxVolume * 0.85));
    this.playOneShotMp3(AUDIO_PATHS.beepHorn, vol);
  }

  public playCreak(level = 0.45): void {
    if (this.sfxVolume <= 0.01) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastDoorAudioMs > 900) {
      this.lastDoorAudioMs = now;
      this.playOneShotMp3(AUDIO_PATHS.door, Math.min(1, level * 0.75 * this.sfxVolume), 0.94, 2100);
    }
  }

  public playHeartbeat(intensity: number): void {
    if (this.sfxVolume <= 0.01) return;
    const clamped = Math.min(1, Math.max(0.12, intensity));
    if (!this.heartbeatAudio) {
      this.heartbeatAudio = this.createAudioEl(AUDIO_PATHS.heartbeat, true, clamped * 0.72 * this.sfxVolume);
    }
    if (this.heartbeatAudio) {
      this.heartbeatAudio.volume = Math.min(1, clamped * 0.72 * this.sfxVolume);
      this.heartbeatAudio.playbackRate = 0.9 + clamped * 0.45;
      this.tryPlayLoop(this.heartbeatAudio);
    }
    if (typeof window !== 'undefined') {
      if (this.heartbeatIdleTimer !== null) window.clearTimeout(this.heartbeatIdleTimer);
      this.heartbeatIdleTimer = window.setTimeout(() => {
        try {
          this.heartbeatAudio?.pause();
        } catch {
          // ignore
        }
      }, 1600);
    }
  }

  public playFootstep(sprint: boolean): void {
    if (this.sfxVolume <= 0.01) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Use real layered footsteps-3.mp3 burst throttled smoothly to cadence
    if (now - this.lastStepAudioMs >= (sprint ? 260 : 420)) {
      this.lastStepAudioMs = now;
      this.playOneShotMp3(
        AUDIO_PATHS.footsteps,
        (sprint ? 0.56 : 0.34) * this.sfxVolume,
        sprint ? 1.24 : 0.96,
        sprint ? 360 : 460
      );
    }
  }

  public playMonsterFootstep(distance: number): void {
    if (this.sfxVolume <= 0.01 || distance > 18) return;
    const atten = Math.max(0.08, 1 - distance / 18);
    this.playOneShotMp3(AUDIO_PATHS.footsteps, atten * 0.65 * this.sfxVolume, 0.74, 480);
  }

  public playFlashlightToggle(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    gain.gain.setValueAtTime(0.18 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playDoorSound(kind: 'open' | 'close' | 'locked' | 'slam'): void {
    if (this.sfxVolume <= 0.01) return;
    if (kind === 'open' || kind === 'close') {
      this.playOneShotMp3(
        AUDIO_PATHS.door,
        0.65 * this.sfxVolume,
        kind === 'open' ? 1.0 : 0.88,
        1600
      );
      return;
    }
    if (kind === 'slam') {
      this.playOneShotMp3(AUDIO_PATHS.door, 0.85 * this.sfxVolume, 1.25, 1100);
      return;
    }

    // Sharp metallic rattle for locked latch
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(160, now + 0.06);
    gain.gain.setValueAtTime(0.24 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPickup(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.2 * this.sfxVolume, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.18);
    });
  }

  public playBreakerSpark(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(480, now + 0.25);
    gain.gain.setValueAtTime(0.28 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playKeypadTone(kind: 'beep' | 'success' | 'error'): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const freqs =
      kind === 'beep' ? [880] : kind === 'success' ? [660, 880, 1175] : [210, 145];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'error' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.2 * this.sfxVolume, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.13);
    });
  }

  public playMonsterScreech(): void {
    if (this.sfxVolume <= 0.01) return;
    this.playOneShotMp3(AUDIO_PATHS.screech, Math.min(1, 0.88 * this.sfxVolume));
  }

  public playAlertSting(): void {
    if (this.sfxVolume <= 0.01) return;
    this.playOneShotMp3(AUDIO_PATHS.screech, Math.min(1, 0.72 * this.sfxVolume));
  }

  public playCaptureSting(): void {
    if (this.sfxVolume <= 0.01) return;
    this.playOneShotMp3(AUDIO_PATHS.screech, Math.min(1, 0.95 * this.sfxVolume), 0.92);
  }

  public playVictoryDrone(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    [293.66, 369.99, 440, 587.33].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.18 * this.sfxVolume, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.7);
    });
  }

  private lastBuzzMs = 0;
  private lastWoodCreakMs = 0;

  public playLightBuzz(intensity = 0.6): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastBuzzMs < 650) return;
    this.lastBuzzMs = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(61, now);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.value = 3.2;

    const vol = Math.min(0.24, 0.08 + intensity * 0.14) * this.sfxVolume;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.setValueAtTime(vol * 0.25, now + 0.07);
    gain.gain.setValueAtTime(vol * 0.9, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.29);
    osc2.stop(now + 0.29);
  }

  public playWoodCreak(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastWoodCreakMs < 550) return;
    this.lastWoodCreakMs = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const startF = 112 + Math.random() * 26;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.66, now + 0.26);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.value = 4.5;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16 * this.sfxVolume, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playLockClick(unlocked: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const notes = unlocked ? [420, 680, 940] : [185, 130];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = unlocked ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.2 * this.sfxVolume, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.12);
    });
  }

  public playCarRepair(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    [320, 480, 390, 620].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.16 * this.sfxVolume, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.1);
    });
  }

  public playCarEngineStart(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    // Starter crank pulses then catches into idle rumble
    [0, 0.19, 0.38].forEach((offset) => {
      const crank = ctx.createOscillator();
      const g = ctx.createGain();
      crank.type = 'sawtooth';
      crank.frequency.setValueAtTime(75, now + offset);
      crank.frequency.linearRampToValueAtTime(115, now + offset + 0.13);
      g.gain.setValueAtTime(0.22 * this.sfxVolume, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
      crank.connect(g);
      g.connect(ctx.destination);
      crank.start(now + offset);
      crank.stop(now + offset + 0.16);
    });

    const roar = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const rg = ctx.createGain();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(64, now + 0.56);
    roar.frequency.exponentialRampToValueAtTime(148, now + 1.05);
    roar.frequency.exponentialRampToValueAtTime(92, now + 1.85);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(340, now + 0.56);
    rg.gain.setValueAtTime(0.01, now + 0.56);
    rg.gain.linearRampToValueAtTime(0.28 * this.sfxVolume, now + 0.8);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    roar.connect(filt);
    filt.connect(rg);
    rg.connect(ctx.destination);
    roar.start(now + 0.56);
    roar.stop(now + 2.05);
  }

  public playSecretPassageSlide(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.linearRampToValueAtTime(52, now + 0.9);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(190, now);
    gain.gain.setValueAtTime(0.26 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.98);
  }

  public playTapePlay(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.setValueAtTime(540, now + 0.045);
    gain.gain.setValueAtTime(0.16 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public dispose(): void {
    this.stopVoice();
    this.stopAmbience();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const jafaritoAudio = new JafaritoAudioEngine();
