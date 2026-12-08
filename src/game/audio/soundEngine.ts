import { GameSettings, VoiceProfile } from '../types';

const AUDIO_ASSETS = {
  themeMusic: '/assets/aistudio/____________e5eb24e5.mp3',
  footstep: '/assets/aistudio/____72a15604.wav',
  coin: '/assets/aistudio/___________699fa020.wav',
  ability: '/assets/aistudio/_______________622f7384.wav',
  bossRoar: '/assets/aistudio/________________________46b4c4fb.wav',
  victoryFanfare: '/assets/aistudio/______f978dfba.wav',
  victoryStars: '/assets/aistudio/_________________bd8212cb.wav',
} as const;

type AudioKey = keyof typeof AUDIO_ASSETS;

class ShaashboonAudioEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<AudioKey, AudioBuffer>();
  private loadingBuffers = false;
  private musicAudio: HTMLAudioElement | null = null;
  private musicMode: 'none' | 'menu' | 'play' = 'none';
  private lastStepAt = 0;
  private lastRoarAt = 0;
  private lastVoiceAt = 0;

  private settings: GameSettings = {
    musicVolume: 0.55,
    sfxVolume: 0.75,
    musicEnabled: true,
    graphicsQuality: 'high',
    vibrationEnabled: true,
    cameraSensitivity: 1.0,
    showTouchControls: 'auto',
  };

  public applySettings(settings: GameSettings): void {
    const prevEnabled = this.settings.musicEnabled;
    this.settings = { ...settings };

    if (this.musicAudio) {
      this.musicAudio.volume = this.computeMusicVolume();
    }

    if (!this.settings.musicEnabled && prevEnabled) {
      this.stopMusic();
    } else if (this.settings.musicEnabled && !prevEnabled && this.musicMode !== 'none') {
      const m = this.musicMode;
      this.musicMode = 'none';
      this.startMusic(m);
    }
  }

  private computeMusicVolume(): number {
    const base = this.musicMode === 'menu' ? 0.36 : 0.45;
    return Math.max(0, Math.min(1, this.settings.musicVolume * base));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingBuffers) {
      this.loadingBuffers = true;
      void this.preloadAllBuffers();
    }
    return this.ctx;
  }

  private async preloadAllBuffers(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const keys: AudioKey[] = [
      'footstep',
      'coin',
      'ability',
      'bossRoar',
      'victoryFanfare',
      'victoryStars',
    ];
    await Promise.all(
      keys.map(async (key) => {
        try {
          const resp = await fetch(AUDIO_ASSETS[key]);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // Graceful fallback to synthesized tones
        }
      })
    );
  }

  public unlock(): void {
    this.ensureContext();
    if (this.musicAudio && this.settings.musicEnabled && this.musicMode !== 'none' && this.musicAudio.paused) {
      this.musicAudio.play().catch(() => {});
    }
  }

  private playBuffer(key: AudioKey, gainMult = 1, playbackRate = 1): boolean {
    const ctx = this.ensureContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playbackRate;
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0.01, Math.min(1.2, this.settings.sfxVolume * gainMult));
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideToFreq?: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideToFreq), now + duration);
    }
    const v = Math.max(0.0001, Math.min(0.6, volume));
    gain.gain.setValueAtTime(v, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Formant-filtered character voice synthesizer!
   * Plays short expressive character sounds (<0.24s) — crisp "أخ!" for humans,
   * genuine "مياو!" for cats, croak for frog, bubble pop for fish!
   */
  private playCharacterVoiceBurst(
    profile: VoiceProfile,
    kind: 'hurt' | 'death' | 'jump' | 'ability'
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || this.settings.sfxVolume <= 0.02) return;

    const now = performance.now();
    if (kind === 'hurt' && now - this.lastVoiceAt < 240) return;
    this.lastVoiceAt = now;

    const t = ctx.currentTime;
    const vol = Math.min(0.55, this.settings.sfxVolume * 0.42);

    if (profile === 'cat') {
      // Cute/fierce Cat "Meow!"
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, t);
      filter.Q.setValueAtTime(3.2, t);

      if (kind === 'hurt' || kind === 'death') {
        osc.frequency.setValueAtTime(660, t);
        osc.frequency.exponentialRampToValueAtTime(920, t + 0.06);
        osc.frequency.exponentialRampToValueAtTime(410, t + 0.22);
      } else {
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(840, t + 0.07);
        osc.frequency.exponentialRampToValueAtTime(620, t + 0.16);
      }

      const dur = kind === 'death' ? 0.24 : 0.18;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      return;
    }

    if (profile === 'frog') {
      // Frog "Ribbit!" croak
      const dur = 0.14;
      this.tone(155, dur, 'sawtooth', vol * 0.8, kind === 'jump' ? 290 : 95, 0);
      if (kind !== 'hurt') {
        this.tone(195, 0.11, 'sawtooth', vol * 0.7, 340, 0.09);
      }
      return;
    }

    if (profile === 'fish') {
      // Fish bubbly "Bloop!"
      const startF = kind === 'hurt' || kind === 'death' ? 420 : 280;
      const endF = kind === 'hurt' || kind === 'death' ? 140 : 790;
      this.tone(startF, 0.13, 'sine', vol * 0.95, endF, 0);
      this.tone(endF * 0.8, 0.09, 'sine', vol * 0.6, endF * 1.35, 0.05);
      return;
    }

    // Human / Fighter / Female / Kid / Elder crisp short "أخ!" formant voice (<0.20s)
    const pitchMap: Record<Exclude<VoiceProfile, 'cat' | 'frog' | 'fish'>, { f0: number; formant: number }> = {
      male: { f0: 155, formant: 760 },
      fighter: { f0: 135, formant: 710 },
      elder: { f0: 110, formant: 640 },
      female: { f0: 295, formant: 1050 },
      kid: { f0: 365, formant: 1180 },
    };

    const { f0, formant } = pitchMap[profile];
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(formant, t);
    filter.Q.setValueAtTime(2.6, t);

    const dur = kind === 'death' ? 0.22 : 0.16;
    if (kind === 'hurt' || kind === 'death') {
      // Crisp short "Akh!" syllable: sharp attack + quick downward vowel release
      osc.frequency.setValueAtTime(f0 * 1.18, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.68, t + dur);
    } else if (kind === 'jump') {
      osc.frequency.setValueAtTime(f0 * 0.95, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.11);
    } else {
      // Battle cry on ability
      osc.frequency.setValueAtTime(f0 * 1.1, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.55, t + 0.14);
    }

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private sfxVol(mult = 1): number {
    return this.settings.sfxVolume * 0.28 * mult;
  }

  public vibrate(ms: number | number[]): void {
    if (!this.settings.vibrationEnabled) return;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported devices
      }
    }
  }

  public playUiClick(): void {
    this.tone(560, 0.055, 'triangle', this.sfxVol(0.85), 820);
  }

  public playPurchase(): void {
    if (!this.playBuffer('victoryStars', 0.75)) {
      this.tone(523.25, 0.08, 'triangle', this.sfxVol(1), 523.25, 0);
      this.tone(659.25, 0.08, 'triangle', this.sfxVol(1), 659.25, 0.07);
      this.tone(783.99, 0.16, 'triangle', this.sfxVol(1.1), 1046.5, 0.14);
    }
  }

  public playJump(voice: VoiceProfile = 'male'): void {
    this.tone(250, 0.13, 'sine', this.sfxVol(0.95), 580);
    if (voice === 'cat' || voice === 'frog' || voice === 'female') {
      this.playCharacterVoiceBurst(voice, 'jump');
    }
    this.vibrate(12);
  }

  public playDoubleJump(voice: VoiceProfile = 'male'): void {
    this.tone(380, 0.13, 'triangle', this.sfxVol(1.0), 860);
    this.playCharacterVoiceBurst(voice, 'jump');
    this.vibrate(16);
  }

  public playSlide(): void {
    this.tone(320, 0.14, 'triangle', this.sfxVol(0.85), 115);
    this.vibrate(14);
  }

  public playLand(): void {
    this.tone(135, 0.07, 'triangle', this.sfxVol(0.6), 65);
  }

  public playFootstep(): void {
    const now = performance.now();
    if (now - this.lastStepAt < 240) return;
    this.lastStepAt = now;
    this.playBuffer('footstep', 0.22, 1.15);
  }

  public playCoin(secret = false): void {
    const played = this.playBuffer('coin', secret ? 0.9 : 0.65, secret ? 1.18 : 1.0);
    if (!played) {
      this.tone(987.77, 0.06, 'sine', this.sfxVol(0.9), 987.77, 0);
      this.tone(1318.51, 0.14, 'sine', this.sfxVol(0.9), 1318.51, 0.06);
    }
  }

  public playBlockBump(): void {
    this.tone(220, 0.09, 'square', this.sfxVol(0.65), 420);
  }

  public playCheckpoint(): void {
    this.playBuffer('victoryStars', 0.55, 1.1);
    this.vibrate([20, 40, 20]);
  }

  public playAbility(voice: VoiceProfile = 'male'): void {
    if (!this.playBuffer('ability', 0.78)) {
      this.tone(300, 0.22, 'sawtooth', this.sfxVol(0.75), 940);
    }
    this.playCharacterVoiceBurst(voice, 'ability');
    this.vibrate(25);
  }

  public playEnemyStomp(): void {
    this.tone(200, 0.09, 'square', this.sfxVol(0.8), 95);
    this.tone(500, 0.12, 'triangle', this.sfxVol(1), 820, 0.04);
    this.vibrate(28);
  }

  public playBossHit(): void {
    this.tone(160, 0.13, 'sawtooth', this.sfxVol(0.95), 75);
    this.tone(420, 0.1, 'triangle', this.sfxVol(0.8), 210, 0.03);
    this.vibrate(32);
  }

  public playBossRoar(): void {
    const now = performance.now();
    if (now - this.lastRoarAt < 3000) return;
    this.lastRoarAt = now;
    if (!this.playBuffer('bossRoar', 0.65)) {
      this.tone(110, 0.35, 'sawtooth', this.sfxVol(0.9), 65);
    }
  }

  /**
   * Short crisp character-matched "أخ!" / "مياو!" — never plays long speech clips!
   */
  public playHurt(voice: VoiceProfile = 'male'): void {
    this.tone(210, 0.12, 'sawtooth', this.sfxVol(0.7), 85);
    this.playCharacterVoiceBurst(voice, 'hurt');
    this.vibrate([40, 25, 40]);
  }

  /**
   * Short punchy death sound (<0.32s total): brief character "أخ!" + crisp 2-note fall chime.
   */
  public playDeath(voice: VoiceProfile = 'male'): void {
    this.playCharacterVoiceBurst(voice, 'death');
    this.tone(280, 0.14, 'triangle', this.sfxVol(0.85), 170, 0.08);
    this.tone(170, 0.20, 'triangle', this.sfxVol(0.9), 85, 0.18);
    this.vibrate(80);
  }

  public playVictory(): void {
    const playedFanfare = this.playBuffer('victoryFanfare', 0.85);
    if (!playedFanfare) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this.tone(n, 0.18, 'triangle', this.sfxVol(1.15), n * 1.02, i * 0.11);
      });
    }
    window.setTimeout(() => {
      this.playBuffer('victoryStars', 0.75);
    }, 650);
    this.vibrate([30, 50, 60]);
  }

  public playBounce(): void {
    this.tone(210, 0.22, 'sine', this.sfxVol(1.1), 760);
  }

  public playGunshot(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx || this.settings.sfxVolume <= 0.02) return;
    const t = ctx.currentTime;
    const vol = Math.min(0.45, this.settings.sfxVolume * (heavy ? 0.42 : 0.3));

    // Punchy low-end transient
    this.tone(heavy ? 140 : 195, heavy ? 0.14 : 0.09, 'sawtooth', vol, 48);
    // Short filtered noise burst for crack
    const len = Math.floor(ctx.sampleRate * (heavy ? 0.14 : 0.08));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 950 : 1600, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.14 : 0.08));
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    this.vibrate(heavy ? 24 : 12);
  }

  public playKnifeSlash(): void {
    this.tone(680, 0.09, 'triangle', this.sfxVol(0.85), 220);
    this.vibrate(14);
  }

  public playReload(): void {
    this.tone(360, 0.06, 'square', this.sfxVol(0.5), 480, 0);
    this.tone(540, 0.07, 'triangle', this.sfxVol(0.6), 720, 0.16);
  }

  public playReloadMagOut(): void {
    this.tone(240, 0.07, 'square', this.sfxVol(0.55), 140, 0);
    this.tone(420, 0.04, 'triangle', this.sfxVol(0.45), 260, 0.02);
    this.vibrate(10);
  }

  public playReloadMagIn(): void {
    this.tone(310, 0.065, 'triangle', this.sfxVol(0.7), 560, 0);
    this.tone(680, 0.05, 'square', this.sfxVol(0.45), 820, 0.03);
    this.vibrate(14);
  }

  public playReloadBoltRack(): void {
    this.tone(520, 0.06, 'sawtooth', this.sfxVol(0.65), 760, 0);
    this.tone(860, 0.07, 'triangle', this.sfxVol(0.7), 440, 0.06);
    this.vibrate(18);
  }

  public playInviteChime(): void {
    this.tone(587.33, 0.08, 'sine', this.sfxVol(0.85), 587.33, 0);
    this.tone(880, 0.14, 'triangle', this.sfxVol(0.95), 932, 0.08);
    this.vibrate([15, 30, 20]);
  }

  public playHitmarker(headshot = false): void {
    this.tone(headshot ? 1450 : 980, 0.055, 'sine', this.sfxVol(0.85), headshot ? 1900 : 720);
  }

  public startMusic(mode: 'menu' | 'play'): void {
    this.musicMode = mode;
    if (!this.settings.musicEnabled) {
      this.stopMusic();
      this.musicMode = mode;
      return;
    }
    if (!this.musicAudio) {
      this.musicAudio = new Audio(AUDIO_ASSETS.themeMusic);
      this.musicAudio.loop = true;
    }
    this.musicAudio.volume = this.computeMusicVolume();
    if (this.musicAudio.paused) {
      this.musicAudio.play().catch(() => {});
    }
  }

  public stopMusic(): void {
    if (this.musicAudio && !this.musicAudio.paused) {
      this.musicAudio.pause();
    }
  }

  public hardStopMusic(): void {
    this.musicMode = 'none';
    if (this.musicAudio) {
      this.musicAudio.pause();
      try {
        this.musicAudio.currentTime = 0;
      } catch {
        // ignore seek errors
      }
    }
  }
}

export const soundEngine = new ShaashboonAudioEngine();
