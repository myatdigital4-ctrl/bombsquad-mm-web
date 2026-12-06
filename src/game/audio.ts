/**
 * Procedural Web Audio synthesizer inspired by BombSquad's classic SFX:
 * explosions (5 pitch variations), TNT epic multi-boom, ice hiss/freeze,
 * sticky splat, landmine beep, punch thwack, powerup chime, wave horn.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  public enabled = true;

  public unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
  }

  public playExplosion(kind: 'normal' | 'ice' | 'tnt' | 'mine' = 'normal'): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;

    const now = this.ctx.currentTime;
    const isTnt = kind === 'tnt';
    const isIce = kind === 'ice';
    const dur = isTnt ? 1.05 : kind === 'mine' ? 0.65 : 0.55;

    // Noise burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isIce ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(isIce ? 2600 : isTnt ? 650 : 950 + Math.random() * 280, now);
    filter.frequency.exponentialRampToValueAtTime(isIce ? 500 : 75, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isTnt ? 0.55 : 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + dur);

    // Sub punch oscillator
    const osc = this.ctx.createOscillator();
    osc.type = isIce ? 'triangle' : 'sine';
    const startFreq = isIce ? 900 : isTnt ? 110 : 145 + Math.random() * 30;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isIce ? 240 : 28, now + (isTnt ? 0.6 : 0.28));

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(isTnt ? 0.52 : 0.35, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (isTnt ? 0.65 : 0.32));

    osc.connect(oGain);
    oGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (isTnt ? 0.68 : 0.35));

    // bomb.py: TNT has a secondary boom 0.25s later
    if (isTnt) {
      window.setTimeout(() => this.playExplosion('mine'), 220);
    }
  }

  public playPunch(strong = false): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(strong ? 260 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(strong ? 0.32 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playThrow(): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playJump(): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playSplat(): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBeep(high = false): void {
    if (!this.enabled) return;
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
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const notes =
      kind === 'curse'
        ? [340, 260, 190]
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
    if (!this.enabled) return;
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
