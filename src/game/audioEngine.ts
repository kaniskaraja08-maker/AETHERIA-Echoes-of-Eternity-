import type { ElementType, RegionId } from '../types/game';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private isBossBattle = false;
  private currentRegion: RegionId = 'Sanctuary';
  private stepIdx = 0;

  private masterVol = 0.7;
  private musicVol = 0.45;
  private sfxVol = 0.75;
  private started = false;

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.started = true;
      this.startMusicLoop();
    }
  }

  setVolumes(master: number, music: number, sfx: number) {
    this.masterVol = master;
    this.musicVol = music;
    this.sfxVol = sfx;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.masterVol, now, 0.05);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.4, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.6, now, 0.05);
  }

  setContext(region: RegionId, bossActive: boolean) {
    this.currentRegion = region;
    this.isBossBattle = bossActive;
  }

  private startMusicLoop() {
    if (this.musicTimer) window.clearInterval(this.musicTimer);
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.masterVol <= 0.01 || this.musicVol <= 0.01) return;

      const now = this.ctx.currentTime;
      const scales: Record<RegionId, number[]> = {
        Sanctuary: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
        Elarion: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33],
        Frostveil: [246.94, 293.66, 369.99, 440.0, 493.88, 587.33],
        Solmara: [220.0, 261.63, 277.18, 329.63, 392.0, 440.0],
        Aetheris: [261.63, 329.63, 392.0, 493.88, 523.25, 659.25],
        Thalassia: [220.0, 246.94, 293.66, 329.63, 392.0, 493.88],
        Nocthyr: [196.0, 233.08, 261.63, 293.66, 349.23, 392.0],
      };

      const scale = scales[this.currentRegion] || scales.Sanctuary;
      const note = scale[(this.stepIdx * 2 + (this.stepIdx % 3)) % scale.length];

      if (this.isBossBattle) {
        // Driving orchestral bass pulse + dramatic brass fifths
        const bass = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(note * 0.5, now);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now);

        bassGain.gain.setValueAtTime(0.001, now);
        bassGain.gain.linearRampToValueAtTime(0.22, now + 0.04);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

        bass.connect(filter);
        filter.connect(bassGain);
        bassGain.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.45);
      } else {
        // Gentle fantasy harp / celesta arpeggio
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = this.stepIdx % 4 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(note * (this.stepIdx % 5 === 0 ? 1.5 : 1), now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 1.4);

        // Warm pad chord every 4 steps
        if (this.stepIdx % 4 === 0) {
          const pad = this.ctx.createOscillator();
          const padGain = this.ctx.createGain();
          pad.type = 'sine';
          pad.frequency.setValueAtTime(scale[0] * 0.5, now);
          padGain.gain.setValueAtTime(0.001, now);
          padGain.gain.linearRampToValueAtTime(0.11, now + 0.6);
          padGain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
          pad.connect(padGain);
          padGain.connect(this.musicGain);
          pad.start(now);
          pad.stop(now + 2.7);
        }
      }
      this.stepIdx++;
    }, 520);
  }

  playUiClick(pitch = 680) {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.07);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playSwordSwing(heavy = false) {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Filtered noise whoosh
    const bufferSize = this.ctx.sampleRate * (heavy ? 0.28 : 0.16);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 700 : 1200, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 240 : 480, now + (heavy ? 0.26 : 0.15));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.4 : 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + (heavy ? 0.27 : 0.16));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
  }

  playElementCast(element: ElementType, isUltimate = false) {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const baseFreqs: Record<ElementType, number> = {
      Light: 587.33,
      Fire: 220,
      Water: 349.23,
      Ice: 783.99,
      Wind: 440,
      Lightning: 659.25,
      Earth: 146.83,
    };
    const freq = baseFreqs[element];
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = element === 'Lightning' || element === 'Fire' ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(isUltimate ? freq * 2 : freq * 1.4, now + (isUltimate ? 0.45 : 0.22));
    osc2.frequency.setValueAtTime(freq * 1.5, now);

    gain.gain.setValueAtTime(isUltimate ? 0.35 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isUltimate ? 0.75 : 0.38));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isUltimate ? 2800 : 1800, now);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + (isUltimate ? 0.78 : 0.4));
    osc2.stop(now + (isUltimate ? 0.78 : 0.4));
  }

  playFootstep() {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.055);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playTreasureChime() {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      gain.gain.setValueAtTime(0.18, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.4);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.42);
    });
  }
}

export const audioEngine = new AudioEngine();
