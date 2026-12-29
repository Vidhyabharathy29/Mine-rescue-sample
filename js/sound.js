(function (global) {
  "use strict";

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    tone(freq, duration, type = "sine", volume = 0.08, endFreq = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    dig() {
      this.tone(150, 0.06, "triangle", 0.07, 75);
    }

    step() {
      this.tone(95, 0.035, "sine", 0.03, 60);
    }

    boulderThud() {
      this.tone(90, 0.14, "sawtooth", 0.09, 36);
    }

    rescue() {
      this.tone(523, 0.09, "triangle", 0.09);
      setTimeout(() => this.tone(659, 0.09, "triangle", 0.09), 70);
      setTimeout(() => this.tone(784, 0.16, "triangle", 0.1), 140);
    }

    unlock() {
      this.tone(440, 0.1, "sine", 0.08);
      setTimeout(() => this.tone(660, 0.18, "sine", 0.1), 90);
    }

    win() {
      [523, 659, 784, 1046].forEach((n, i) => {
        setTimeout(() => this.tone(n, 0.18, "triangle", 0.09), i * 95);
      });
    }

    hurt() {
      this.tone(180, 0.14, "sawtooth", 0.09, 85);
    }

    fail() {
      this.tone(240, 0.22, "sawtooth", 0.1, 70);
      setTimeout(() => this.tone(140, 0.3, "sawtooth", 0.09, 55), 140);
    }
  }

  global.SoundFX = SoundFX;
})(window);
