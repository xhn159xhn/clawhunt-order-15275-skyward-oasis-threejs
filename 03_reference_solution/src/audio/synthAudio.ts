import type { SimEvent } from '../core/types.js';

/**
 * 100% offline Web Audio API procedural synthesizer.
 * Wrapped in defensive try/catch so headless Chromium / SwiftShader environments
 * never throw unhandled audio exceptions.
 */
export class SynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(
          this.muted ? 0 : 0.28,
          this.ctx.currentTime,
        );
      }
    } catch {
      // Safe no-op in restricted audio contexts
    }
  }

  public unlock(): void {
    if (this.muted) return;
    try {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {
          // Ignore autoplay restriction rejections
        });
      }
    } catch {
      // Safe no-op
    }
  }

  public handleEvents(events: readonly SimEvent[]): void {
    if (this.muted || events.length === 0) return;
    for (const ev of events) {
      switch (ev.kind) {
        case 'harvest':
          this.playTone(ev.detail === 'water' ? 660 : 440, 0.12, 'triangle', 0.22, 880);
          break;
        case 'place':
          this.playChord([392, 523.25], 0.16, 'triangle', 0.2);
          break;
        case 'demolish':
          this.playTone(260, 0.16, 'sawtooth', 0.14, 140);
          break;
        case 'repair':
          this.playChord([440, 554.37, 659.25], 0.22, 'sine', 0.2);
          break;
        case 'weather_storm':
          this.playWindWhoosh(0.55);
          break;
        case 'weather_clear':
          this.playChord([523.25, 659.25, 783.99], 0.35, 'sine', 0.18);
          break;
        case 'structure_collapsed':
          this.playTone(180, 0.22, 'sawtooth', 0.16, 95);
          break;
        case 'victory':
          this.playChord([523.25, 659.25, 783.99, 1046.5], 0.65, 'triangle', 0.24);
          break;
        case 'defeat':
          this.playChord([293.66, 261.63, 220], 0.55, 'sawtooth', 0.18);
          break;
        case 'reject':
          this.playTone(190, 0.09, 'square', 0.1, 150);
          break;
        case 'reset':
          this.playTone(480, 0.12, 'sine', 0.14, 640);
          break;
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
  ): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain || ctx.state === 'closed') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, endFreq),
          now + durationSec,
        );
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Safe no-op
    }
  }

  private playChord(
    freqs: number[],
    durationSec: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const perNote = volume / Math.max(1, freqs.length);
    for (let i = 0; i < freqs.length; i++) {
      this.playTone(freqs[i], durationSec, type, perNote);
    }
  }

  private playWindWhoosh(durationSec: number): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain || ctx.state === 'closed') return;
      const sampleRate = ctx.sampleRate;
      const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.45;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const now = ctx.currentTime;
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(980, now + durationSec * 0.5);
      filter.frequency.exponentialRampToValueAtTime(280, now + durationSec);
      filter.Q.value = 2.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + durationSec * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + durationSec + 0.02);
    } catch {
      // Safe no-op
    }
  }
}
