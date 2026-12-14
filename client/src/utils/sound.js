const MUTE_KEY = 'pokerbot_muted';

class SoundEngine {
  constructor() {
    this.ctx = null;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, String(this.muted));
    } catch {}
    return this.muted;
  }

  _tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCardDeal() {
    this._tone(420, 0.06, 'triangle', 0.06);
  }

  playChip() {
    this._tone(980, 0.05, 'sine', 0.07);
    this._tone(1320, 0.05, 'sine', 0.05, 0.03);
  }

  playCheck() {
    this._tone(240, 0.07, 'sine', 0.08);
  }

  playFold() {
    this._tone(190, 0.1, 'triangle', 0.05);
  }

  playWin() {
    this._tone(523.25, 0.12, 'triangle', 0.09, 0);
    this._tone(659.25, 0.12, 'triangle', 0.09, 0.08);
    this._tone(783.99, 0.2, 'triangle', 0.1, 0.16);
  }

  playLose() {
    this._tone(280, 0.14, 'sawtooth', 0.04, 0);
    this._tone(210, 0.18, 'sawtooth', 0.04, 0.1);
  }
}

export const sound = new SoundEngine();
