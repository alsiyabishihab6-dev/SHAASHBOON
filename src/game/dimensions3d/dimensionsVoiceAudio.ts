import { BackroomsLevelId } from './dimensionsTypes';
import type { UnifiedGameEvent } from '../network/UnifiedMultiplayerTransport';

export interface VoiceSignalingSession {
  sendEvent: (type: string, payload?: Record<string, unknown>) => Promise<void>;
  onEvent: (cb: (ev: UnifiedGameEvent) => void) => () => void;
}

export interface VoicePeerStatus {
  uid: string;
  username: string;
  state: 'idle' | 'connecting' | 'connected' | 'failed';
  muted: boolean;
  volume: number;
  distanceMeters: number;
  occluded: boolean;
}

const AUDIO_ASSET_URLS = {
  horrorA: '/assets/aistudio/horror-4_ed691641.mp3',
  horrorB: '/assets/aistudio/horror-5_b7df8a79.mp3',
  footsteps: '/assets/aistudio/footsteps-3_fbe86e55.mp3',
  heartbeat: '/assets/aistudio/heartbeat-2_b7669dca.mp3',
  door: '/assets/aistudio/door-1_a5f3bf20.mp3',
  thunder: '/assets/aistudio/thunder-5_533b5c43.mp3',
  wind: '/assets/aistudio/wind-3_8ddb30d5.mp3',
  rain: '/assets/aistudio/rain-1_7597d7ad.mp3',
  beep: '/assets/aistudio/beep-4_1e04b90b.mp3',
} as const;

class DimensionsAudioVoiceSystem {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientStopper: (() => void) | null = null;
  private sampleBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();

  // Real Microphone Capture & RMS Meter (Strict User Consent Required)
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micTimeBuffer: Float32Array<ArrayBuffer> | null = null;
  private micEnabled = false;
  private voiceMode: 'ptt' | 'open' = 'ptt';
  private pttHeld = false;
  private micSensitivity = 1.0;
  private micPermissionError: string | null = null;
  private smoothedMicRms = 0;

  // Real WebRTC P2P Proximity Voice Mesh
  private session: VoiceSignalingSession | null = null;
  private myUid = '';
  private unsubSessionEvents: (() => void) | null = null;
  private speakerVolume = 0.85;
  private peers = new Map<
    string,
    {
      uid: string;
      username: string;
      pc: RTCPeerConnection;
      state: 'idle' | 'connecting' | 'connected' | 'failed';
      muted: boolean;
      volume: number;
      distanceMeters: number;
      occluded: boolean;
      audioEl: HTMLAudioElement | null;
      gainNode: GainNode | null;
      filterNode: BiquadFilterNode | null;
      pannerNode: StereoPannerNode | null;
      makingOffer: boolean;
    }
  >();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.72 * this.speakerVolume;
      this.sfxGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.28 * this.speakerVolume;
      this.ambientGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async getDecodedSample(key: keyof typeof AUDIO_ASSET_URLS): Promise<AudioBuffer | null> {
    const existing = this.sampleBuffers.get(key);
    if (existing) return existing;
    const ctx = this.ensureContext();
    if (!ctx || this.loadingBuffers.has(key)) return null;
    this.loadingBuffers.add(key);
    try {
      const res = await fetch(AUDIO_ASSET_URLS[key]);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      this.sampleBuffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      this.loadingBuffers.delete(key);
    }
  }

  public playAssetSample(
    key: keyof typeof AUDIO_ASSET_URLS,
    volume = 0.55,
    playbackRate = 1.0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    void this.getDecodedSample(key).then((buf) => {
      if (!buf || !this.ctx || !this.sfxGain) return;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = playbackRate;
        const g = this.ctx.createGain();
        g.gain.value = Math.max(0.01, Math.min(1.5, volume));
        src.connect(g);
        g.connect(this.sfxGain);
        src.start();
      } catch {
        // ignore
      }
    });
  }

  public setSpeakerVolume(vol: number): void {
    this.speakerVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain) {
      this.sfxGain.gain.value = 0.75 * this.speakerVolume;
    }
    if (this.ambientGain) {
      this.ambientGain.gain.value = 0.28 * this.speakerVolume;
    }
  }

  public startAmbient(levelId: BackroomsLevelId): void {
    this.stopAmbient();
    const ctx = this.ensureContext();
    if (!ctx || !this.ambientGain) return;

    // Warm authentic Backrooms 60Hz fluorescent hum or spatial wind/water atmosphere
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.value =
      levelId === 'level_37'
        ? 380
        : levelId === 'level_exclamation'
        ? 440
        : levelId === 'level_fun'
        ? 480
        : 220;

    if (levelId === 'level_0' || levelId === 'level_0_2' || levelId === 'level_4') {
      osc.type = 'sawtooth';
      osc.frequency.value = 60; // Classic mono-yellow fluorescent light buzz!
    } else if (levelId === 'level_37' || levelId === 'level_7') {
      osc.type = 'sine';
      osc.frequency.value = 108;
    } else if (levelId === 'level_exclamation') {
      osc.type = 'triangle';
      osc.frequency.value = 54;
    } else if (levelId === 'level_fun') {
      osc.type = 'triangle';
      osc.frequency.value = 132;
    } else {
      osc.type = 'sine';
      osc.frequency.value = 72;
    }

    lfo.frequency.value = levelId === 'level_exclamation' ? 1.4 : 0.24;
    lfoGain.gain.value = levelId === 'level_exclamation' ? 28 : 11;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const droneGain = ctx.createGain();
    droneGain.gain.value = levelId === 'level_manila' ? 0.08 : 0.14;

    osc.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(this.ambientGain);
    osc.start();
    lfo.start();

    // Warm sample preload for instant stings/sfx
    void this.getDecodedSample('horrorA');
    void this.getDecodedSample('door');
    void this.getDecodedSample('heartbeat');

    this.ambientStopper = () => {
      try {
        osc.stop();
        lfo.stop();
        osc.disconnect();
        lfo.disconnect();
      } catch {
        // ignore
      }
    };
  }

  public stopAmbient(): void {
    if (this.ambientStopper) {
      this.ambientStopper();
      this.ambientStopper = null;
    }
  }

  public playTone(
    freq: number,
    duration = 0.14,
    type: OscillatorType = 'sine',
    volume = 0.3,
    slideToFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + duration);
    }
    g.gain.setValueAtTime(Math.max(0.001, volume), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playFootstep(surface: 'carpet' | 'water' | 'concrete' | 'metal' | 'wood' | 'grass' = 'carpet'): void {
    if (surface === 'water') {
      this.playTone(310, 0.09, 'sine', 0.16, 460);
    } else if (surface === 'metal') {
      this.playTone(215, 0.06, 'triangle', 0.17, 130);
    } else if (surface === 'wood') {
      this.playTone(155, 0.06, 'triangle', 0.15, 95);
    } else if (surface === 'concrete') {
      this.playTone(175, 0.05, 'square', 0.09, 98);
    } else if (surface === 'grass') {
      this.playTone(95, 0.07, 'sine', 0.11, 65);
    } else {
      this.playTone(112, 0.06, 'triangle', 0.13, 68);
    }
  }

  public playDamageImpact(): void {
    this.playTone(140, 0.18, 'sawtooth', 0.36, 48);
    this.playTone(260, 0.09, 'square', 0.22, 95);
    this.playAssetSample('horrorB', 0.42, 1.05);
  }

  public playDoorOpen(): void {
    this.playAssetSample('door', 0.48);
    this.playTone(180, 0.2, 'triangle', 0.18, 260);
  }

  public playHeartbeat(): void {
    this.playAssetSample('heartbeat', 0.55);
  }

  public playMonsterCue(
    entityId: string,
    distMeters: number,
    pan: number,
    isAttacking = false
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const atten = Math.max(0, Math.min(1, 1 - Math.max(0, distMeters - 2) / 22));
    if (atten <= 0.03) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    stereo.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);

    const dur = isAttacking ? 0.24 : 0.17;
    if (entityId === 'partygoer') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAttacking ? 680 : 510, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + dur);
    } else if (entityId === 'wretch' || entityId === 'bacteria_howler') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isAttacking ? 960 : 640, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + dur);
    } else if (entityId === 'smiler') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isAttacking ? 185 : 110, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + dur);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isAttacking ? 195 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(isAttacking ? 72 : 85, now + dur);
    }

    g.gain.setValueAtTime(Math.max(0.001, atten * (isAttacking ? 0.28 : 0.13)), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(stereo);
    stereo.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playDuckHonk(): void {
    this.playTone(390, 0.16, 'sawtooth', 0.32, 290);
    setTimeout(() => this.playTone(360, 0.22, 'sawtooth', 0.3, 250), 170);
  }

  public playSlipBoing(): void {
    this.playTone(190, 0.28, 'sine', 0.35, 620);
  }

  public playCartoonSlap(): void {
    this.playTone(540, 0.07, 'square', 0.3, 140);
    setTimeout(() => this.playTone(420, 0.09, 'triangle', 0.24, 210), 60);
  }

  public playGhostBoo(): void {
    this.playTone(560, 0.32, 'sine', 0.3, 220);
    setTimeout(() => this.playTone(720, 0.24, 'triangle', 0.22, 340), 90);
  }

  public playGhostFootsteps(): void {
    this.playAssetSample('footsteps', 0.58, 1.15);
  }

  public playSwitchClick(): void {
    this.playTone(540, 0.08, 'square', 0.22, 820);
  }

  public playPickup(): void {
    this.playTone(520, 0.09, 'triangle', 0.24, 780);
  }

  public playStaticBurst(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const len = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  public playAlertSting(): void {
    this.playAssetSample('horrorA', 0.5);
    this.playTone(195, 0.32, 'sawtooth', 0.26, 145);
  }

  // ===================== REAL MICROPHONE CAPTURE & RMS (USER CONSENT ONLY) =====================

  public async setMicrophoneEnabled(enabled: boolean): Promise<{ ok: boolean; error: string | null }> {
    this.micEnabled = enabled;
    if (!enabled) {
      this.stopMicStream();
      return { ok: true, error: null };
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micEnabled = false;
      this.micPermissionError = 'المتصفح الحالي لا يدعم الوصول الحقيقي للميكروفون.';
      return { ok: false, error: this.micPermissionError };
    }
    try {
      const ctx = this.ensureContext();
      if (!ctx) {
        this.micEnabled = false;
        this.micPermissionError = 'تعذر تهيئة نظام الصوت في المتصفح.';
        return { ok: false, error: this.micPermissionError };
      }
      if (!this.micStream) {
        this.micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.micSource = ctx.createMediaStreamSource(this.micStream);
        this.micAnalyser = ctx.createAnalyser();
        this.micAnalyser.fftSize = 512;
        this.micTimeBuffer = new Float32Array(new ArrayBuffer(this.micAnalyser.fftSize * 4));
        this.micSource.connect(this.micAnalyser);
      }
      this.micPermissionError = null;
      this.syncMicTracksToPeers();
      return { ok: true, error: null };
    } catch (err) {
      this.micEnabled = false;
      this.micPermissionError =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'تم رفض إذن الميكروفون من الجهاز — أعد السماح لاستخدام الصوت الحقيقي.'
          : 'لا يوجد ميكروفون متصل أو تعذر تشغيله على هذا الجهاز.';
      return { ok: false, error: this.micPermissionError };
    }
  }

  private stopMicStream(): void {
    this.smoothedMicRms = 0;
    try {
      this.micSource?.disconnect();
    } catch {
      // ignore
    }
    this.micSource = null;
    this.micAnalyser = null;
    this.micTimeBuffer = null;
    if (this.micStream) {
      for (const tr of this.micStream.getTracks()) tr.stop();
      this.micStream = null;
    }
    this.syncMicTracksToPeers();
  }

  public isMicEnabled(): boolean {
    return this.micEnabled;
  }

  public setVoiceMode(mode: 'ptt' | 'open'): void {
    this.voiceMode = mode;
    this.syncMicTrackEnabled();
  }

  public setPttHeld(held: boolean): void {
    this.pttHeld = held;
    this.syncMicTrackEnabled();
  }

  public setMicSensitivity(sens: number): void {
    this.micSensitivity = Math.max(0.4, Math.min(2.5, sens));
  }

  private syncMicTrackEnabled(): void {
    if (!this.micStream) return;
    const transmit = this.micEnabled && (this.voiceMode === 'open' || this.pttHeld);
    for (const tr of this.micStream.getAudioTracks()) {
      tr.enabled = transmit;
    }
  }

  public sampleMicLevel(): number {
    if (!this.micEnabled || !this.micAnalyser || !this.micTimeBuffer) {
      this.smoothedMicRms = Math.max(0, this.smoothedMicRms * 0.8);
      return this.smoothedMicRms;
    }
    const active = this.voiceMode === 'open' || this.pttHeld;
    if (!active) {
      this.smoothedMicRms = Math.max(0, this.smoothedMicRms * 0.78);
      return this.smoothedMicRms;
    }
    this.micAnalyser.getFloatTimeDomainData(this.micTimeBuffer);
    let sumSq = 0;
    for (let i = 0; i < this.micTimeBuffer.length; i += 1) {
      const v = this.micTimeBuffer[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.micTimeBuffer.length) * 3.8 * this.micSensitivity;
    const clamped = Math.max(0, Math.min(1, rms));
    this.smoothedMicRms = this.smoothedMicRms * 0.65 + clamped * 0.35;
    return this.smoothedMicRms;
  }

  public getMicPermissionError(): string | null {
    return this.micPermissionError;
  }

  // ===================== REAL WEBRTC PROXIMITY VOICE CHAT (SUPPORTS >4 PLAYERS) =====================

  public bindRoomSession(session: VoiceSignalingSession | null, myUid: string): void {
    if (this.unsubSessionEvents) {
      this.unsubSessionEvents();
      this.unsubSessionEvents = null;
    }
    this.closeAllVoicePeers();
    this.session = session;
    this.myUid = myUid;
    if (!session) return;

    this.unsubSessionEvents = session.onEvent((ev: UnifiedGameEvent) => {
      if (ev.type !== 'rtc_sig') return;
      const toUid = String(ev.payload.toUid || '');
      if (toUid !== this.myUid) return;
      void this.handleSignalingEvent(ev.senderUid, ev.senderName, ev.payload);
    });
  }

  public ensureVoicePeers(remotePlayers: Array<{ uid: string; username: string }>): void {
    if (!this.session || !this.myUid || typeof RTCPeerConnection === 'undefined') return;
    const activeUids = new Set(remotePlayers.map((p) => p.uid));
    for (const [uid, p] of this.peers.entries()) {
      if (!activeUids.has(uid)) {
        p.pc.close();
        p.audioEl?.remove();
        this.peers.delete(uid);
      }
    }
    for (const rp of remotePlayers) {
      if (rp.uid === this.myUid || this.peers.has(rp.uid)) continue;
      const peer = this.createPeerEntry(rp.uid, rp.username);
      if (this.myUid < rp.uid) {
        void this.initiateOffer(peer);
      }
    }
  }

  private createPeerEntry(uid: string, username: string) {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    const entry = {
      uid,
      username,
      pc,
      state: 'connecting' as 'idle' | 'connecting' | 'connected' | 'failed',
      muted: false,
      volume: 1.0,
      distanceMeters: 4,
      occluded: false,
      audioEl: null as HTMLAudioElement | null,
      gainNode: null as GainNode | null,
      filterNode: null as BiquadFilterNode | null,
      pannerNode: null as StereoPannerNode | null,
      makingOffer: false,
    };

    if (this.micStream) {
      for (const tr of this.micStream.getAudioTracks()) {
        pc.addTrack(tr, this.micStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.session) {
        void this.session.sendEvent('rtc_sig', {
          toUid: uid,
          kind: 'ice',
          candidate: e.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') entry.state = 'connected';
      else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') entry.state = 'failed';
      else entry.state = 'connecting';
    };

    pc.ontrack = (e) => {
      const remoteStream = e.streams[0] || new MediaStream([e.track]);
      const ctx = this.ensureContext();
      const audioEl = new Audio();
      audioEl.srcObject = remoteStream;
      audioEl.autoplay = true;
      entry.audioEl = audioEl;

      if (ctx) {
        try {
          audioEl.muted = true;
          const src = ctx.createMediaStreamSource(remoteStream);
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 12000;
          const panner = ctx.createStereoPanner();
          const gain = ctx.createGain();
          gain.gain.value = this.speakerVolume;
          src.connect(filter);
          filter.connect(panner);
          panner.connect(gain);
          gain.connect(ctx.destination);
          entry.filterNode = filter;
          entry.pannerNode = panner;
          entry.gainNode = gain;
          void audioEl.play().catch(() => {});
          return;
        } catch {
          // Fallback to plain HTMLAudioElement
        }
      }
      audioEl.volume = this.speakerVolume;
      void audioEl.play().catch(() => {});
    };

    this.peers.set(uid, entry);
    return entry;
  }

  private async initiateOffer(peer: ReturnType<DimensionsAudioVoiceSystem['createPeerEntry']>): Promise<void> {
    if (!this.session) return;
    try {
      peer.makingOffer = true;
      const offer = await peer.pc.createOffer({ offerToReceiveAudio: true });
      await peer.pc.setLocalDescription(offer);
      await this.session.sendEvent('rtc_sig', {
        toUid: peer.uid,
        kind: 'offer',
        sdp: peer.pc.localDescription?.sdp,
      });
    } catch {
      peer.state = 'failed';
    } finally {
      peer.makingOffer = false;
    }
  }

  private async handleSignalingEvent(
    fromUid: string,
    fromName: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    const peer = this.peers.get(fromUid) ?? this.createPeerEntry(fromUid, fromName);
    const kind = String(payload.kind || '');
    try {
      if (kind === 'offer' && typeof payload.sdp === 'string') {
        const polite = this.myUid > fromUid;
        if (peer.makingOffer || peer.pc.signalingState !== 'stable') {
          if (!polite) return;
        }
        await peer.pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp });
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await this.session?.sendEvent('rtc_sig', {
          toUid: fromUid,
          kind: 'answer',
          sdp: peer.pc.localDescription?.sdp,
        });
      } else if (kind === 'answer' && typeof payload.sdp === 'string') {
        await peer.pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
      } else if (kind === 'ice' && payload.candidate) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(payload.candidate as RTCIceCandidateInit));
      }
    } catch {
      peer.state = 'failed';
    }
  }

  private syncMicTracksToPeers(): void {
    this.syncMicTrackEnabled();
    if (!this.micStream) return;
    const tracks = this.micStream.getAudioTracks();
    for (const peer of this.peers.values()) {
      const senders = peer.pc.getSenders();
      for (const tr of tracks) {
        if (!senders.some((s) => s.track === tr)) {
          try {
            peer.pc.addTrack(tr, this.micStream);
          } catch {
            // ignore
          }
        }
      }
    }
  }

  public updatePeerSpatialAudio(
    uid: string,
    distanceMeters: number,
    pan: number,
    occluded: boolean
  ): void {
    const peer = this.peers.get(uid);
    if (!peer) return;
    peer.distanceMeters = distanceMeters;
    peer.occluded = occluded;

    if (peer.muted) {
      if (peer.gainNode) peer.gainNode.gain.value = 0;
      if (peer.audioEl && !peer.gainNode) peer.audioEl.volume = 0;
      return;
    }

    const distAtten = Math.max(0, Math.min(1, 1 - Math.max(0, distanceMeters - 2.5) / 26));
    const wallFactor = occluded ? 0.55 : 1.0;
    const finalGain = distAtten * wallFactor * peer.volume * this.speakerVolume;

    if (peer.gainNode) {
      peer.gainNode.gain.value = finalGain;
    } else if (peer.audioEl) {
      peer.audioEl.volume = Math.max(0, Math.min(1, finalGain));
    }
    if (peer.filterNode) {
      peer.filterNode.frequency.value = occluded ? 1100 : 12000;
    }
    if (peer.pannerNode) {
      peer.pannerNode.pan.value = Math.max(-1, Math.min(1, pan));
    }
  }

  public setPeerMuted(uid: string, muted: boolean): void {
    const p = this.peers.get(uid);
    if (p) {
      p.muted = muted;
      this.updatePeerSpatialAudio(uid, p.distanceMeters, 0, p.occluded);
    }
  }

  public setPeerVolume(uid: string, volume: number): void {
    const p = this.peers.get(uid);
    if (p) {
      p.volume = Math.max(0, Math.min(1.5, volume));
      this.updatePeerSpatialAudio(uid, p.distanceMeters, 0, p.occluded);
    }
  }

  public getPeerStatuses(): VoicePeerStatus[] {
    return Array.from(this.peers.values()).map((p) => ({
      uid: p.uid,
      username: p.username,
      state: p.state,
      muted: p.muted,
      volume: p.volume,
      distanceMeters: Math.round(p.distanceMeters),
      occluded: p.occluded,
    }));
  }

  public closeAllVoicePeers(): void {
    for (const p of this.peers.values()) {
      p.pc.close();
      p.audioEl?.remove();
    }
    this.peers.clear();
  }

  public dispose(): void {
    this.stopAmbient();
    this.stopMicStream();
    this.bindRoomSession(null, '');
  }
}

export const dimensionsAudio = new DimensionsAudioVoiceSystem();
