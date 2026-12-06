/**
 * Rich procedural Web Audio SFX + BombSquad-inspired upbeat background music engine.
 * Includes explosions, TNT double-boom + crackle, ice freeze/shatter, sticky splat,
 * landmine beep, spawner swip2, spinning punch whoosh, flag tick, and looping BGM.
 */

export type MusicMood = 'menu' | 'onslaught' | 'epic' | 'survival';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  public sfxEnabled = true;
  public musicEnabled = true;

  private musicTimer = 0;
  private musicStep = 0;
  private currentMood: MusicMood = 'menu';
  private tabHidden = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.tabHidden = document.hidden;
        if (this.ctx) {
          if (this.tabHidden && this.ctx.state === 'running') {
            void this.ctx.suspend();
          } else if (!this.tabHidden && this.ctx.state === 'suspended' && (this.musicEnabled || this.sfxEnabled)) {
            void this.ctx.resume();
          }
        }
      });
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.ensureMusicLoop();
  }

  public setMusicMood(mood: MusicMood): void {
    this.currentMood = mood;
    if (this.ctx) this.ensureMusicLoop();
  }

  public setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (!on && this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = 0;
    } else if (on && this.ctx) {
      this.ensureMusicLoop();
    }
  }

  private ensureMusicLoop(): void {
    if (!this.musicEnabled || !this.ctx) return;
    if (this.musicTimer) window.clearInterval(this.musicTimer);

    const stepMs = this.currentMood === 'epic' ? 320 : this.currentMood === 'menu' ? 210 : 175;
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.tabHidden || !this.ctx || this.ctx.state !== 'running') return;
      this.playMusicBeat(this.musicStep++);
    }, stepMs);
  }

  private playMusicBeat(step: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Bouncy BombSquad-style marimba/brass arcade patterns
    const melodies: Record<MusicMood, number[]> = {
      menu: [261.6, 329.6, 392.0, 329.6, 293.7, 349.2, 440.0, 349.2, 329.6, 392.0, 523.3, 392.0, 293.7, 392.0, 329.6, 0],
      onslaught: [329.6, 0, 392.0, 440.0, 523.3, 0, 440.0, 392.0, 349.2, 392.0, 440.0, 0, 493.9, 440.0, 392.0, 329.6],
      epic: [146.8, 0, 146.8, 174.6, 220.0, 0, 196.0, 174.6, 164.8, 0, 196.0, 220.0, 261.6, 0, 220.0, 196.0],
      survival: [392.0, 440.0, 523.3, 392.0, 493.9, 440.0, 392.0, 329.6, 349.2, 440.0, 523.3, 587.3, 523.3, 440.0, 392.0, 0],
    };
    const bass: Record<MusicMood, number[]> = {
      menu: [130.8, 0, 196.0, 0, 146.8, 0, 196.0, 0],
      onslaught: [130.8, 130.8, 164.8, 0, 174.6, 0, 196.0, 164.8],
      epic: [73.4, 0, 73.4, 0, 87.3, 0, 98.0, 0],
      survival: [146.8, 0, 174.6, 196.0, 130.8, 0, 164.8, 196.0],
    };

    const note = melodies[this.currentMood][step % 16];
    const bNote = bass[this.currentMood][step % 8];

    if (note > 0) {
      const osc = this.ctx.createOscillator();
      osc.type = this.currentMood === 'epic' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(note, now);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = this.currentMood === 'epic' ? 700 : 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.042, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    if (bNote > 0) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bNote, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.065, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
  }

  public playExplosion(kind: 'normal' | 'ice' | 'tnt' | 'mine' = 'normal'): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;

    const now = this.ctx.currentTime;
    const isTnt = kind === 'tnt';
    const isIce = kind === 'ice';
    const dur = isTnt ? 1.15 : kind === 'mine' ? 0.68 : 0.56;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isIce ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(isIce ? 2900 : isTnt ? 720 : 1050 + Math.random() * 320, now);
    filter.frequency.exponentialRampToValueAtTime(isIce ? 420 : 68, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isTnt ? 0.55 : 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + dur);

    // Punchy sub boom
    const osc = this.ctx.createOscillator();
    osc.type = isIce ? 'triangle' : 'sine';
    const startFreq = isIce ? 1050 : isTnt ? 120 : 155 + Math.random() * 35;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isIce ? 220 : 26, now + (isTnt ? 0.65 : 0.3));

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(isTnt ? 0.52 : 0.35, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (isTnt ? 0.7 : 0.33));

    osc.connect(oGain);
    oGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (isTnt ? 0.72 : 0.36));

    // bomb.py: TNT triggers a dramatic secondary rumble 0.24s later
    if (isTnt) {
      window.setTimeout(() => this.playExplosion('mine'), 240);
    }
  }

  public playPunch(strong = false): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(strong ? 310 : 225, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.13);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(strong ? 0.35 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playThrow(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSpawnSwipe(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playJump(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playSplat(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBeep(high = false): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(high ? 1180 : 760, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playPowerup(kind: 'normal' | 'health' | 'curse' = 'normal'): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const notes =
      kind === 'curse'
        ? [340, 260, 180]
        : kind === 'health'
          ? [523, 659, 784, 1046]
          : [440, 587, 880];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = kind === 'curse' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.18);
    });
  }

  public playWaveHorn(victory = false): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const seq = victory ? [523, 659, 784, 1046, 1318] : [392, 523, 659];
    const now = this.ctx.currentTime;
    seq.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.25);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.27);
    });
  }
}

export const sound = new SoundEngine();
