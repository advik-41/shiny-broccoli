interface CarAcousticProfile {
  idleHz: number;
  spanHz: number;
  harmonicRatio: number;
  subRatio: number;
  primaryWave: OscillatorType;
  harmonicWave: OscillatorType;
  filterBaseHz: number;
  filterSpanHz: number;
  hasTurbo: boolean;
  turboPitchHz: number;
  roughness: number;
}

const ACOUSTIC_PROFILES: Record<string, CarAcousticProfile & { isElectric?: boolean }> = {
  amg_one: {
    idleHz: 82,
    spanHz: 275,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'square',
    filterBaseHz: 440,
    filterSpanHz: 1920,
    hasTurbo: true,
    turboPitchHz: 1720,
    roughness: 0.26,
  },
  g63_6x6: {
    idleHz: 36,
    spanHz: 128,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'triangle',
    filterBaseHz: 210,
    filterSpanHz: 680,
    hasTurbo: true,
    turboPitchHz: 920,
    roughness: 0.72,
  },
  chiron_ss: {
    idleHz: 48,
    spanHz: 190,
    harmonicRatio: 2.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'sawtooth',
    filterBaseHz: 310,
    filterSpanHz: 1300,
    hasTurbo: true,
    turboPitchHz: 1450,
    roughness: 0.45,
  },
  supra_mk5: {
    idleHz: 54,
    spanHz: 182,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'sine',
    filterBaseHz: 320,
    filterSpanHz: 1120,
    hasTurbo: true,
    turboPitchHz: 1280,
    roughness: 0.28,
  },
  rsq8: {
    idleHz: 41,
    spanHz: 146,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'square',
    filterBaseHz: 250,
    filterSpanHz: 840,
    hasTurbo: true,
    turboPitchHz: 1050,
    roughness: 0.62,
  },
  bmw_5: {
    idleHz: 45,
    spanHz: 162,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'triangle',
    filterBaseHz: 290,
    filterSpanHz: 980,
    hasTurbo: true,
    turboPitchHz: 1120,
    roughness: 0.48,
  },
  audi_a3: {
    idleHz: 56,
    spanHz: 188,
    harmonicRatio: 1.25,
    subRatio: 0.625,
    primaryWave: 'sawtooth',
    harmonicWave: 'sawtooth',
    filterBaseHz: 340,
    filterSpanHz: 1220,
    hasTurbo: true,
    turboPitchHz: 1320,
    roughness: 0.55,
  },
  yaris_grs: {
    idleHz: 62,
    spanHz: 196,
    harmonicRatio: 1.333,
    subRatio: 0.5,
    primaryWave: 'square',
    harmonicWave: 'triangle',
    filterBaseHz: 350,
    filterSpanHz: 1150,
    hasTurbo: true,
    turboPitchHz: 1420,
    roughness: 0.66,
  },
  rav4: {
    idleHz: 50,
    spanHz: 138,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'triangle',
    harmonicWave: 'sine',
    filterBaseHz: 240,
    filterSpanHz: 520,
    hasTurbo: false,
    turboPitchHz: 0,
    roughness: 0.12,
  },
  merc_glc: {
    idleHz: 39,
    spanHz: 152,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'square',
    filterBaseHz: 235,
    filterSpanHz: 890,
    hasTurbo: true,
    turboPitchHz: 1020,
    roughness: 0.68,
  },
  range_rover: {
    idleHz: 38,
    spanHz: 132,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'triangle',
    harmonicWave: 'sawtooth',
    filterBaseHz: 205,
    filterSpanHz: 620,
    hasTurbo: true,
    turboPitchHz: 860,
    roughness: 0.34,
  },
  tesla_cybertruck: {
    idleHz: 20,
    spanHz: 240,
    harmonicRatio: 2.0,
    subRatio: 1.0,
    primaryWave: 'sine',
    harmonicWave: 'triangle',
    filterBaseHz: 1200,
    filterSpanHz: 2800,
    hasTurbo: false,
    turboPitchHz: 3200,
    roughness: 0.05,
    isElectric: true,
  },
  aston_valkyrie: {
    idleHz: 95,
    spanHz: 320,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'square',
    filterBaseHz: 520,
    filterSpanHz: 2400,
    hasTurbo: false,
    turboPitchHz: 0,
    roughness: 0.22,
  },
  toyota_ae86: {
    idleHz: 52,
    spanHz: 175,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'triangle',
    filterBaseHz: 280,
    filterSpanHz: 1050,
    hasTurbo: false,
    turboPitchHz: 0,
    roughness: 0.38,
  },
  maybach_gls: {
    idleHz: 35,
    spanHz: 124,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'triangle',
    harmonicWave: 'sawtooth',
    filterBaseHz: 190,
    filterSpanHz: 580,
    hasTurbo: true,
    turboPitchHz: 840,
    roughness: 0.20,
  },
  cls63_amg: {
    idleHz: 44,
    spanHz: 168,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'square',
    filterBaseHz: 280,
    filterSpanHz: 1020,
    hasTurbo: true,
    turboPitchHz: 1180,
    roughness: 0.52,
  },
  apex_tank: {
    idleHz: 28,
    spanHz: 95,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'sawtooth',
    filterBaseHz: 140,
    filterSpanHz: 380,
    hasTurbo: true,
    turboPitchHz: 650,
    roughness: 0.88,
  },
  military_patrol: {
    idleHz: 40,
    spanHz: 140,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'triangle',
    filterBaseHz: 220,
    filterSpanHz: 750,
    hasTurbo: true,
    turboPitchHz: 950,
    roughness: 0.65,
  },
  ambulance: {
    idleHz: 42,
    spanHz: 145,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'triangle',
    filterBaseHz: 230,
    filterSpanHz: 780,
    hasTurbo: true,
    turboPitchHz: 980,
    roughness: 0.45,
  },
  fire_truck: {
    idleHz: 32,
    spanHz: 110,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    primaryWave: 'sawtooth',
    harmonicWave: 'square',
    filterBaseHz: 180,
    filterSpanHz: 520,
    hasTurbo: true,
    turboPitchHz: 820,
    roughness: 0.78,
  },
};

class WebAudioEngine {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscTurbo: OscillatorNode | null = null;
  private oscSiren: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;
  private harmGain: GainNode | null = null;
  private sirenGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private initialized = false;
  private muted = false;
  private lastGear = 1;
  private lastCarId = '';
  private sirenPhase = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain?.gain.setTargetAtTime(0, now, 0.01);
        this.sirenGain?.gain.setTargetAtTime(0, now, 0.01);
        this.turboGain?.gain.setTargetAtTime(0, now, 0.01);
        if (this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }
    }
  }

  private ensureInit(): boolean {
    if (this.initialized) return Boolean(this.ctx);
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 340;
      this.filter.Q.value = 2.2;

      this.oscPrimary = this.ctx.createOscillator();
      this.oscPrimary.type = 'sawtooth';
      this.oscPrimary.frequency.value = 60;

      this.oscHarmonic = this.ctx.createOscillator();
      this.oscHarmonic.type = 'triangle';
      this.oscHarmonic.frequency.value = 90;

      this.harmGain = this.ctx.createGain();
      this.harmGain.gain.value = 0.45;

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'triangle';
      this.oscSub.frequency.value = 30;

      this.oscTurbo = this.ctx.createOscillator();
      this.oscTurbo.type = 'sine';
      this.oscTurbo.frequency.value = 1100;

      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;

      this.oscSiren = this.ctx.createOscillator();
      this.oscSiren.type = 'triangle';
      this.oscSiren.frequency.value = 660;

      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;

      this.oscPrimary.connect(this.filter);
      this.oscHarmonic.connect(this.harmGain);
      this.harmGain.connect(this.filter);
      this.oscSub.connect(this.filter);
      this.filter.connect(this.masterGain);
      this.oscTurbo.connect(this.turboGain);
      this.turboGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.oscSiren.connect(this.sirenGain);
      this.sirenGain.connect(this.ctx.destination);

      this.oscPrimary.start();
      this.oscHarmonic.start();
      this.oscSub.start();
      this.oscTurbo.start();
      this.oscSiren.start();
      this.initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  update(
    rpm: number,
    maxRpm: number,
    throttle: number,
    active: boolean,
    carId: string,
    boostBar = 0,
    gear = 1
  ): void {
    if (this.muted || !active) {
      this.silence();
      return;
    }
    if (
      !this.ensureInit() ||
      !this.ctx ||
      !this.masterGain ||
      !this.oscPrimary ||
      !this.oscHarmonic ||
      !this.oscSub ||
      !this.oscTurbo ||
      !this.filter ||
      !this.turboGain ||
      !this.harmGain
    ) {
      return;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const prof = ACOUSTIC_PROFILES[carId] || ACOUSTIC_PROFILES.bmw_5;
    if (carId !== this.lastCarId) {
      this.lastCarId = carId;
      this.oscPrimary.type = prof.primaryWave;
      this.oscHarmonic.type = prof.harmonicWave;
      this.harmGain.gain.setTargetAtTime(0.32 + prof.roughness * 0.35, this.ctx.currentTime, 0.04);
    }

    const now = this.ctx.currentTime;
    if (prof.isElectric) {
      // EV profile: silent stopped idle, pure sine/triangle inverter whine, zero shift pops
      const speedFrac = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
      const evFreq = 60 + speedFrac * 1200 + throttle * 450;
      const evVol = (rpm < 200 && throttle < 0.05) ? 0 : 0.012 + throttle * 0.035 + speedFrac * 0.022;
      this.oscPrimary.frequency.setTargetAtTime(evFreq, now, 0.03);
      this.oscHarmonic.frequency.setTargetAtTime(evFreq * 2.0, now, 0.03);
      this.oscSub.frequency.setTargetAtTime(evFreq * 0.5, now, 0.03);
      this.filter.frequency.setTargetAtTime(2400 + throttle * 1500, now, 0.04);
      this.turboGain.gain.setTargetAtTime(throttle > 0.05 ? 0.08 + throttle * 0.12 : 0, now, 0.04);
      this.oscTurbo.frequency.setTargetAtTime(1800 + speedFrac * 2400, now, 0.04);
      this.masterGain.gain.setTargetAtTime(evVol, now, 0.05);
      return;
    }

    if (gear !== this.lastGear) {
      if (gear > this.lastGear && throttle > 0.3 && prof.roughness > 0.35) {
        this.playShiftPop(prof.roughness);
      }
      this.lastGear = gear;
    }

    const frac = Math.max(0, Math.min(1, rpm / Math.max(4000, maxRpm)));
    const freq = prof.idleHz + frac * prof.spanHz;
    const cut = prof.filterBaseHz + frac * prof.filterSpanHz + throttle * 260;
    const vol = 0.016 + throttle * 0.028 + frac * 0.016;

    this.oscPrimary.frequency.setTargetAtTime(freq, now, 0.035);
    this.oscHarmonic.frequency.setTargetAtTime(freq * prof.harmonicRatio, now, 0.035);
    this.oscSub.frequency.setTargetAtTime(freq * prof.subRatio, now, 0.035);
    this.filter.frequency.setTargetAtTime(cut, now, 0.045);

    if (prof.hasTurbo && boostBar > 0.1) {
      const turboNorm = Math.min(1, boostBar / 2.6);
      this.oscTurbo.frequency.setTargetAtTime(prof.turboPitchHz + turboNorm * 950, now, 0.05);
      this.turboGain.gain.setTargetAtTime(turboNorm * 0.14, now, 0.06);
    } else {
      this.turboGain.gain.setTargetAtTime(0, now, 0.06);
    }

    this.masterGain.gain.setTargetAtTime(vol, now, 0.06);
  }

  private playShiftPop(roughness: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.08);
    g.gain.setValueAtTime(0.025 * roughness, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playCollision(intensity: number): void {
    if (this.muted || !this.ensureInit() || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    g.gain.setValueAtTime(Math.max(0.04, Math.min(0.28, intensity * 0.24)), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playGunshot(heavy = false): void {
    if (this.muted || !this.ensureInit() || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(heavy ? 420 : 680, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 65 : 95, now + 0.085);
    g.gain.setValueAtTime(heavy ? 0.11 : 0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playTankCannon(): void {
    if (this.muted || !this.ensureInit() || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    subG.gain.setValueAtTime(0.28, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(subG);
    subG.connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.46);
  }

  playExplosion(scale = 1): void {
    if (this.muted || !this.ensureInit() || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const boom = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(92, now);
    boom.frequency.exponentialRampToValueAtTime(22, now + 0.55);
    g.gain.setValueAtTime(Math.min(0.32, 0.22 * scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    boom.connect(g);
    g.connect(this.ctx.destination);
    boom.start(now);
    boom.stop(now + 0.6);
  }

  updateSiren(active: boolean, distMeters: number, dt = 0.016): void {
    if (this.muted || !active || distMeters > 190) {
      if (this.ctx && this.sirenGain) {
        this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
      return;
    }
    if (!this.ensureInit() || !this.ctx || !this.oscSiren || !this.sirenGain) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.sirenPhase += dt * 3.4;
    const toneHigh = Math.sin(this.sirenPhase * Math.PI) >= 0;
    const targetHz = toneHigh ? 880 : 659;
    const atten = Math.max(0, 1 - distMeters / 185);
    const vol = 0.032 * atten * atten;
    const now = this.ctx.currentTime;
    this.oscSiren.frequency.setTargetAtTime(targetHz, now, 0.025);
    this.sirenGain.gain.setTargetAtTime(vol, now, 0.05);
  }

  silence(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(0, now, 0.03);
    if (this.turboGain) {
      this.turboGain.gain.setTargetAtTime(0, now, 0.03);
    }
    if (this.sirenGain) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.03);
    }
  }

  dispose(): void {
    try {
      this.oscPrimary?.stop();
      this.oscHarmonic?.stop();
      this.oscSub?.stop();
      this.oscTurbo?.stop();
      this.oscSiren?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}

export const soundEngine = new WebAudioEngine();
