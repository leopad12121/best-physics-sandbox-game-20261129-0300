// Synthesised sound effects: plain WebAudio oscillators, no audio files.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.16 : 0;
  }

  // A short tone: frequency slides from `from` to `to` over `seconds`.
  blip(from, to, seconds, type = 'sine', volume = 1) {
    if (!this.enabled || !this.ensureContext()) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + seconds);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch {
      // Audio is decoration; a failure must never break the game.
    }
  }

  place() { this.blip(520, 340, 0.09, 'triangle', 0.8); }
  snap() { this.blip(300, 60, 0.22, 'sawtooth', 1); this.blip(140, 50, 0.18, 'square', 0.5); }
  thud(strength = 1) { this.blip(120, 45, 0.12, 'sine', Math.min(1, strength / 8)); }
  boom() { this.blip(180, 28, 0.5, 'sawtooth', 1); this.blip(90, 30, 0.4, 'sine', 1); }
  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.blip(f, f, 0.22, 'triangle', 0.9), i * 110);
    });
  }
  click() { this.blip(700, 700, 0.04, 'square', 0.35); }
}
