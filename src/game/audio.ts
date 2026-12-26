import type { SoundId } from './types';

/**
 * Programmatic Web Audio API synthesizer for crisp retro-modern SFX:
 * laser zaps, ki charge hums, lightning cracks, explosions, punch impacts,
 * teleport chimes, shield shimmers, pickups, KOs, and UI clicks.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const jitter = 0.92 + Math.random() * 0.16;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd * jitter), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, volume: number, cutoff = 1600, delay = 0): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  play(id: SoundId, intensity = 1): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const v = Math.min(1, Math.max(0.2, intensity));

    switch (id) {
      case 'ui_click':
        this.tone('square', 680, 920, 0.055, 0.06);
        break;
      case 'laser':
        this.tone('sawtooth', 980, 260, 0.11, 0.09 * v);
        break;
      case 'heavy_laser':
        this.tone('sawtooth', 620, 140, 0.18, 0.11 * v);
        this.tone('square', 310, 95, 0.16, 0.06 * v);
        break;
      case 'missile':
        this.noise(0.18, 0.09 * v, 1400);
        this.tone('triangle', 320, 620, 0.14, 0.07 * v);
        break;
      case 'punch':
        this.noise(0.12, 0.13 * v, 680);
        this.tone('sine', 190, 52, 0.14, 0.16 * v);
        break;
      case 'ki_blast':
        this.tone('triangle', 840, 320, 0.1, 0.08 * v);
        this.tone('sine', 420, 190, 0.12, 0.05 * v);
        break;
      case 'ki_charge':
        this.tone('sine', 220, 880, 0.42, 0.09 * v);
        this.tone('triangle', 440, 1180, 0.42, 0.05 * v);
        break;
      case 'beam':
        this.noise(0.45, 0.14 * v, 2400);
        this.tone('sawtooth', 180, 120, 0.48, 0.1 * v);
        break;
      case 'lightning':
        this.noise(0.24, 0.16 * v, 3600);
        this.tone('square', 1400, 180, 0.14, 0.08 * v);
        break;
      case 'explosion':
        this.noise(0.38, 0.2 * v, 900);
        this.tone('sawtooth', 150, 36, 0.34, 0.15 * v);
        break;
      case 'shatter':
        this.noise(0.22, 0.15 * v, 4200);
        this.tone('triangle', 1800, 520, 0.14, 0.07 * v);
        break;
      case 'dash':
        this.noise(0.1, 0.09 * v, 2000);
        this.tone('sine', 520, 260, 0.1, 0.05 * v);
        break;
      case 'jump':
        this.tone('sine', 220, 520, 0.11, 0.07 * v);
        break;
      case 'jump_pad':
        this.tone('triangle', 260, 980, 0.24, 0.1 * v);
        break;
      case 'fly':
        this.noise(0.08, 0.04 * v, 900);
        break;
      case 'batarang':
        this.tone('square', 720, 440, 0.08, 0.06 * v);
        break;
      case 'web':
        this.noise(0.09, 0.1 * v, 2800);
        this.tone('sine', 1200, 360, 0.09, 0.06 * v);
        break;
      case 'kunai':
        this.tone('triangle', 1400, 620, 0.07, 0.06 * v);
        break;
      case 'clone':
        this.noise(0.2, 0.11 * v, 1500);
        this.tone('square', 380, 760, 0.15, 0.07 * v);
        break;
      case 'teleport':
        this.tone('sine', 960, 1920, 0.1, 0.09 * v);
        this.tone('sine', 1440, 720, 0.12, 0.06 * v, 0.05);
        break;
      case 'shield':
        this.tone('sine', 340, 680, 0.26, 0.09 * v);
        this.tone('triangle', 510, 1020, 0.26, 0.05 * v);
        break;
      case 'reflect':
        this.tone('square', 1100, 1650, 0.14, 0.09 * v);
        break;
      case 'emp':
        this.tone('sawtooth', 920, 75, 0.42, 0.14 * v);
        this.noise(0.32, 0.15 * v, 2200);
        break;
      case 'pickup':
        this.tone('triangle', 520, 780, 0.1, 0.08 * v);
        this.tone('triangle', 780, 1040, 0.14, 0.08 * v, 0.07);
        break;
      case 'hit':
        this.tone('square', 240, 80, 0.07, 0.08 * v);
        break;
      case 'ko':
        this.noise(0.3, 0.18 * v, 1200);
        this.tone('sawtooth', 320, 60, 0.32, 0.14 * v);
        break;
      case 'ult_activate':
        this.tone('sawtooth', 260, 980, 0.28, 0.12 * v);
        this.tone('square', 520, 1480, 0.28, 0.07 * v, 0.06);
        break;
      case 'victory':
        this.tone('triangle', 523, 523, 0.14, 0.1, 0);
        this.tone('triangle', 659, 659, 0.14, 0.1, 0.12);
        this.tone('triangle', 784, 784, 0.18, 0.1, 0.24);
        this.tone('triangle', 1046, 1046, 0.38, 0.12, 0.38);
        break;
      case 'defeat':
        this.tone('sawtooth', 320, 260, 0.2, 0.09, 0);
        this.tone('sawtooth', 260, 200, 0.24, 0.09, 0.18);
        this.tone('sawtooth', 180, 110, 0.42, 0.1, 0.36);
        break;
    }
  }
}
