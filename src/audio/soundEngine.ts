import type { MaterialKind } from '../data/types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private activeTimeouts: number[] = [];

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.clearTimers();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createPanner(ctx: AudioContext, pan: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.92, Math.min(0.92, pan));
      panner.connect(ctx.destination);
      return panner;
    }
    return ctx.destination;
  }

  /** Punchy carnival cannon thump + bright air pop */
  playCannonFire(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(175, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.28, now + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thump.connect(thumpGain).connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.18);

    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(340, now);
    pop.frequency.exponentialRampToValueAtTime(620, now + 0.05);
    popGain.gain.setValueAtTime(0.09, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    pop.connect(popGain).connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.08);
  }

  /** Material-specific impact: tin cans ring brightly, wood blocks thud, cones clatter */
  playImpact(material: MaterialKind, intensity: number, pan: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createPanner(ctx, pan);
    const vol = Math.min(0.24, 0.07 + intensity * 0.16);

    if (material === 'tin') {
      const partials = [1180, 1790, 2640];
      partials.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * (0.96 + Math.random() * 0.08), now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol / (idx + 1.1), now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36 - idx * 0.07);
        osc.connect(g).connect(out);
        osc.start(now);
        osc.stop(now + 0.4);
      });
      return;
    }

    if (material === 'cone') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 + Math.random() * 90, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);
      g.gain.setValueAtTime(vol * 0.85, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    if (material === 'sand') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);
      g.gain.setValueAtTime(vol * 0.55, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.11);
      return;
    }

    // Wooden block solid thud + knock harmonic
    const body = ctx.createOscillator();
    const g = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(220 * (0.94 + Math.random() * 0.12), now);
    body.frequency.exponentialRampToValueAtTime(92, now + 0.11);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    body.connect(g).connect(out);
    body.start(now);
    body.stop(now + 0.14);
  }

  /** Rising bell-bright chime when targets topple off a platform */
  playTargetCleared(combo: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** Celebratory seaside fairground chord on stage clear */
  playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const timer = window.setTimeout(() => {
        const c = this.ensureContext();
        if (!c) return;
        const now = c.currentTime;
        const pan = -0.45 + (idx / (notes.length - 1)) * 0.9;
        const out = this.createPanner(c, pan);
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(g).connect(out);
        osc.start(now);
        osc.stop(now + 0.58);
      }, idx * 80);
      this.activeTimeouts.push(timer);
    });
  }

  /** Soft marimba tap for Store / tab switches */
  playUiTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Bright bell chime when unlocking or equipping a finish in the Workshop Store */
  playStoreUnlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const freqs = [659.25, 880.0, 1174.66];
    freqs.forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  private clearTimers(): void {
    for (const id of this.activeTimeouts) {
      window.clearTimeout(id);
    }
    this.activeTimeouts = [];
  }
}

export const soundEngine = new SoundEngine();
