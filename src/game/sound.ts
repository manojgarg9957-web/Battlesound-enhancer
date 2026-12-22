import type { ElementKey, HitKind } from './types';

type NoiseColor = 'white' | 'pink' | 'brown' | 'shimmer';

interface ToneOpts {
  delay?: number;
  attack?: number;
  filterType?: BiquadFilterType;
  filterFreq0?: number;
  filterFreq1?: number;
  filterQ?: number;
  pan?: number;
  panEnd?: number;
  reverb?: number;
  jitter?: number;
  detune?: number;
}

interface NoiseOpts {
  delay?: number;
  attack?: number;
  color?: NoiseColor;
  pan?: number;
  panEnd?: number;
  reverb?: number;
  jitter?: number;
  loop?: boolean;
}

type ChargeProfile =
  | 'inferno'
  | 'tectonic'
  | 'leviathan'
  | 'waterOrb'
  | 'cleave'
  | 'tempest'
  | 'radiant'
  | 'meteoric'
  | 'default';

interface ChargeNode {
  oscs: OscillatorNode[];
  srcs: AudioBufferSourceNode[];
  gains: GainNode[];
  timers: ReturnType<typeof setTimeout>[];
  masterGain: GainNode;
  masterFilter: BiquadFilterNode;
}

interface BeamNode {
  oscs: OscillatorNode[];
  srcs: AudioBufferSourceNode[];
  gains: GainNode[];
  masterGain: GainNode;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private hpFilter: BiquadFilterNode | null = null;
  private warmShelf: BiquadFilterNode | null = null;
  private presenceDip: BiquadFilterNode | null = null;
  private airShelf: BiquadFilterNode | null = null;
  private saturator: WaveShaperNode | null = null;
  private glueComp: DynamicsCompressorNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private master: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private reverbDamp: BiquadFilterNode | null = null;
  private reverbGain: GainNode | null = null;

  private whiteBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private crackleBuf: AudioBuffer | null = null;
  private shimmerBuf: AudioBuffer | null = null;

  private chargeNode: ChargeNode | null = null;
  private beamNode: BeamNode | null = null;
  private panBias = 0;
  private gainScale = 1;
  private volume = 0.72;
  private muted = false;

  // Anti-fatigue voice throttling for rapid multi-hit / DoT ticks
  private lastHitMs: Record<string, number> = {};
  private hitStreak = 0;
  private lastAnyHitMs = 0;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Studio-grade master chain:
      // HP mud cut -> Warm low shelf -> Harshness dip -> Silky air shelf
      // -> Soft tube saturator -> Glue compressor -> Safety peak limiter -> Master gain
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 30;
      hp.Q.value = 0.7;

      const warm = ctx.createBiquadFilter();
      warm.type = 'lowshelf';
      warm.frequency.value = 128;
      warm.gain.value = 2.6;

      const dip = ctx.createBiquadFilter();
      dip.type = 'peaking';
      dip.frequency.value = 3150;
      dip.Q.value = 1.15;
      dip.gain.value = -2.2;

      const air = ctx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.value = 7600;
      air.gain.value = 2.4;

      const sat = ctx.createWaveShaper();
      const curve = new Float32Array(2048);
      for (let i = 0; i < 2048; i++) {
        const x = (i * 2) / 2048 - 1;
        curve[i] = Math.tanh(x * 1.18) / Math.tanh(1.18);
      }
      sat.curve = curve;
      sat.oversample = '2x';

      const glue = ctx.createDynamicsCompressor();
      glue.threshold.value = -14;
      glue.knee.value = 16;
      glue.ratio.value = 3.2;
      glue.attack.value = 0.008;
      glue.release.value = 0.14;

      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -3.0;
      lim.knee.value = 4;
      lim.ratio.value = 16;
      lim.attack.value = 0.002;
      lim.release.value = 0.065;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;

      hp.connect(warm);
      warm.connect(dip);
      dip.connect(air);
      air.connect(sat);
      sat.connect(glue);
      glue.connect(lim);
      lim.connect(master);
      master.connect(ctx.destination);

      // Lush stereo arena reverb with early reflections + warm high-frequency damping
      const rev = ctx.createConvolver();
      rev.buffer = this.createArenaImpulse(ctx, 1.75);
      const revDamp = ctx.createBiquadFilter();
      revDamp.type = 'lowpass';
      revDamp.frequency.value = 3400;
      revDamp.Q.value = 0.55;
      const revGain = ctx.createGain();
      revGain.gain.value = 0.3;

      rev.connect(revDamp);
      revDamp.connect(revGain);
      revGain.connect(warm);

      this.hpFilter = hp;
      this.warmShelf = warm;
      this.presenceDip = dip;
      this.airShelf = air;
      this.saturator = sat;
      this.glueComp = glue;
      this.limiter = lim;
      this.master = master;
      this.reverb = rev;
      this.reverbDamp = revDamp;
      this.reverbGain = revGain;

      this.buildNoiseBuffers(ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createArenaImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * durationSec));
    const buf = ctx.createBuffer(2, len, sr);

    // Deterministic stone-chamber early reflections (ms)
    const earlyTaps = [
      { ms: 9, amp: 0.48, ch: 0 },
      { ms: 13, amp: 0.44, ch: 1 },
      { ms: 21, amp: 0.32, ch: 0 },
      { ms: 27, amp: 0.29, ch: 1 },
      { ms: 34, amp: 0.22, ch: 0 },
      { ms: 43, amp: 0.19, ch: 1 },
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Smooth velvet build-in over the first ~14ms + natural exponential decay
        const fadeIn = i < sr * 0.014 ? i / (sr * 0.014) : 1;
        const env = fadeIn * Math.pow(1 - t, 2.35);
        const raw = Math.random() * 2 - 1;
        // Progressive warmth darkening over the tail
        const alpha = 0.32 - 0.18 * t;
        lp += alpha * (raw - lp);
        data[i] = lp * env * 0.78;
      }
      for (const tap of earlyTaps) {
        if (tap.ch !== ch) continue;
        const idx = Math.floor((tap.ms / 1000) * sr);
        if (idx > 0 && idx < len) {
          data[idx] += tap.amp * 0.55;
        }
      }
    }
    return buf;
  }

  private buildNoiseBuffers(ctx: AudioContext): void {
    const sr = ctx.sampleRate;
    const len = sr * 2;

    // Stereo uncorrelated white noise
    const white = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = white.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.whiteBuf = white;

    // Stereo pink noise (Paul Kellet's filter)
    const pink = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = pink.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    }
    this.pinkBuf = pink;

    // Stereo brown noise (deep rumbling texture)
    const brown = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = brown.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.024 * w) / 1.024;
        d[i] = Math.max(-1, Math.min(1, last * 3.4));
      }
    }
    this.brownBuf = brown;

    // Stereo crackle impulse buffer (fire embers, ice fractures, stone grit, electric arcs)
    const crackle = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = crackle.getChannelData(ch);
      let i = 0;
      while (i < len) {
        const gap = Math.floor(sr * (0.004 + Math.random() * Math.random() * 0.065));
        i += gap;
        if (i >= len) break;
        const amp = (0.35 + Math.random() * 0.65) * (Math.random() < 0.5 ? 1 : -1);
        const burstLen = 4 + Math.floor(Math.random() * 28);
        for (let k = 0; k < burstLen && i + k < len; k++) {
          const decay = Math.exp(-k / (burstLen * 0.28));
          d[i + k] += amp * decay * (Math.random() * 0.5 + 0.5);
        }
      }
    }
    this.crackleBuf = crackle;

    // Stereo airy shimmer buffer (band-limited delicate breath/halo noise)
    const shimmer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = shimmer.getChannelData(ch);
      let prev = 0;
      let prev2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        // High-pass differenced silk
        const hp = w - 0.68 * prev + 0.14 * prev2;
        prev2 = prev;
        prev = w;
        const mod = 0.65 + 0.35 * Math.sin((i / sr) * Math.PI * (3.1 + ch * 0.7));
        d[i] = Math.max(-1, Math.min(1, hp * 0.52 * mod));
      }
    }
    this.shimmerBuf = shimmer;
  }

  public unlock(): void {
    this.ensure();
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    if (m) {
      this.stopBeam();
      this.stopCharge();
    }
  }

  private clampHz(f: number): number {
    return Math.max(20, Math.min(20000, Number.isFinite(f) ? f : 440));
  }

  private clampGain(g: number): number {
    return Math.max(0.0001, Math.min(2.5, Number.isFinite(g) ? g : 0.001));
  }

  private jitter(amount = 0.025): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  private route(
    node: AudioNode,
    ctx: AudioContext,
    pan = 0,
    reverb = 0.2,
    panEnd?: number,
    startTime?: number,
    dur?: number
  ): void {
    const dest = this.hpFilter ?? this.master;
    if (!dest) return;
    const finalPan0 = Math.max(-1, Math.min(1, pan + this.panBias));
    const finalPan1 =
      panEnd !== undefined ? Math.max(-1, Math.min(1, panEnd + this.panBias)) : finalPan0;

    let out: AudioNode = node;
    if (typeof ctx.createStereoPanner === 'function' && (Math.abs(finalPan0) > 0.005 || Math.abs(finalPan1) > 0.005)) {
      const p = ctx.createStereoPanner();
      const t0 = startTime ?? ctx.currentTime;
      p.pan.setValueAtTime(finalPan0, t0);
      if (panEnd !== undefined && dur && dur > 0.02) {
        p.pan.linearRampToValueAtTime(finalPan1, t0 + dur);
      }
      node.connect(p);
      out = p;
    }

    out.connect(dest);
    if (reverb > 0 && this.reverb) {
      const send = ctx.createGain();
      send.gain.value = Math.max(0, Math.min(1, reverb));
      out.connect(send);
      send.connect(this.reverb);
    }
  }

  private safeStop(node: AudioScheduledSourceNode | OscillatorNode, t?: number): void {
    try {
      if (t !== undefined) node.stop(t);
      else node.stop();
    } catch {
      /* already stopped */
    }
  }

  private getNoiseBuffer(color: NoiseColor): AudioBuffer | null {
    if (color === 'pink') return this.pinkBuf;
    if (color === 'brown') return this.brownBuf;
    if (color === 'shimmer') return this.shimmerBuf;
    return this.whiteBuf;
  }

  private playTone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    opts: ToneOpts = {}
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const d = Math.max(0.02, dur);
    const j = opts.jitter !== undefined ? this.jitter(opts.jitter) : 1;
    const v = Math.max(0.0005, vol * this.gainScale);

    const osc = ctx.createOscillator();
    osc.type = type;
    if (opts.detune) osc.detune.value = opts.detune;
    const hz0 = this.clampHz(f0 * j);
    const hz1 = this.clampHz(f1 * j);
    osc.frequency.setValueAtTime(hz0, t0);
    if (Math.abs(hz1 - hz0) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(hz1, t0 + d);
    }

    const g = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.008, d * 0.45);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

    let chain: AudioNode = osc;
    if (opts.filterType) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filterType;
      f.Q.value = opts.filterQ ?? 1.2;
      const cf0 = this.clampHz(opts.filterFreq0 ?? 1200);
      const cf1 = this.clampHz(opts.filterFreq1 ?? cf0);
      f.frequency.setValueAtTime(cf0, t0);
      if (Math.abs(cf1 - cf0) > 1) {
        f.frequency.exponentialRampToValueAtTime(cf1, t0 + d);
      }
      osc.connect(f);
      chain = f;
    }

    chain.connect(g);
    this.route(g, ctx, opts.pan ?? 0, opts.reverb ?? 0.2, opts.panEnd, t0, d);
    osc.start(t0);
    this.safeStop(osc, t0 + d + 0.05);
  }

  /** Rich 3-voice stereo chorus stack through a resonant sweeping filter */
  private playFilteredStack(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    filterFreq0: number,
    filterFreq1: number,
    opts: {
      delay?: number;
      attack?: number;
      q?: number;
      detuneCents?: number;
      reverb?: number;
      pan?: number;
      panEnd?: number;
      filterType?: BiquadFilterType;
    } = {}
  ): void {
    const det = opts.detuneCents ?? 11;
    const j = this.jitter(0.02);
    const delay = opts.delay ?? 0;
    const attack = opts.attack ?? 0.014;
    const q = opts.q ?? 1.4;
    const reverb = opts.reverb ?? 0.28;
    const ft = opts.filterType ?? 'lowpass';
    const pan = opts.pan ?? 0;

    // Wide stereo triple unison: left detuned, center anchor, right detuned
    this.playTone(type, f0 * j, f1 * j, dur, vol * 0.42, {
      delay,
      attack,
      detune: -det,
      filterType: ft,
      filterFreq0,
      filterFreq1,
      filterQ: q,
      pan: pan - 0.34,
      panEnd: opts.panEnd !== undefined ? opts.panEnd - 0.18 : undefined,
      reverb,
    });
    this.playTone(type, f0 * j, f1 * j, dur, vol * 0.34, {
      delay,
      attack,
      detune: 0,
      filterType: ft,
      filterFreq0: filterFreq0 * 1.08,
      filterFreq1,
      filterQ: Math.max(0.7, q * 0.85),
      pan,
      panEnd: opts.panEnd,
      reverb,
    });
    this.playTone(type, f0 * j, f1 * j, dur, vol * 0.42, {
      delay: delay + 0.004,
      attack,
      detune: det,
      filterType: ft,
      filterFreq0,
      filterFreq1,
      filterQ: q,
      pan: pan + 0.34,
      panEnd: opts.panEnd !== undefined ? opts.panEnd + 0.18 : undefined,
      reverb,
    });
  }

  /** Expressive FM bell / metal / plasma / lightning voice */
  private playFM(
    carrierF0: number,
    carrierF1: number,
    modRatio: number,
    modIndex0: number,
    modIndex1: number,
    dur: number,
    vol: number,
    opts: {
      delay?: number;
      attack?: number;
      carrierType?: OscillatorType;
      modType?: OscillatorType;
      pan?: number;
      panEnd?: number;
      reverb?: number;
    } = {}
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const d = Math.max(0.025, dur);
    const v = Math.max(0.0005, vol * this.gainScale);
    const cf0 = this.clampHz(carrierF0);
    const cf1 = this.clampHz(carrierF1);

    const carrier = ctx.createOscillator();
    carrier.type = opts.carrierType ?? 'sine';
    carrier.frequency.setValueAtTime(cf0, t0);
    if (Math.abs(cf1 - cf0) > 0.5) {
      carrier.frequency.exponentialRampToValueAtTime(cf1, t0 + d);
    }

    const mod = ctx.createOscillator();
    mod.type = opts.modType ?? 'sine';
    const mf0 = this.clampHz(cf0 * modRatio);
    const mf1 = this.clampHz(cf1 * modRatio);
    mod.frequency.setValueAtTime(mf0, t0);
    if (Math.abs(mf1 - mf0) > 0.5) {
      mod.frequency.exponentialRampToValueAtTime(mf1, t0 + d);
    }

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(Math.max(0.1, cf0 * Math.max(0.01, modIndex0)), t0);
    modGain.gain.exponentialRampToValueAtTime(Math.max(0.1, cf1 * Math.max(0.005, modIndex1)), t0 + d);

    const out = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.005, d * 0.4);
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(v, t0 + atk);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(out);
    this.route(out, ctx, opts.pan ?? 0, opts.reverb ?? 0.28, opts.panEnd, t0, d);

    carrier.start(t0);
    mod.start(t0);
    this.safeStop(carrier, t0 + d + 0.05);
    this.safeStop(mod, t0 + d + 0.05);
  }

  /** Tight cinematic sub-bass drop with a gentle transient click so it translates on small speakers */
  private playSubPunch(
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
    reverb = 0.08
  ): void {
    this.playTone('sine', f0, f1, dur, vol, {
      delay,
      attack: 0.003,
      reverb,
    });
    // Subtle upper-octave body punch so hits feel physical even on laptop speakers
    this.playTone('triangle', Math.min(480, f0 * 1.9), Math.max(48, f1 * 1.4), Math.min(0.12, dur * 0.42), vol * 0.34, {
      delay,
      attack: 0.002,
      filterType: 'lowpass',
      filterFreq0: 950,
      filterFreq1: 180,
      reverb: reverb * 0.6,
    });
  }

  private playNoise(
    filterType: BiquadFilterType,
    freq0: number,
    freq1: number,
    q: number,
    dur: number,
    vol: number,
    opts: NoiseOpts = {}
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const buf = this.getNoiseBuffer(opts.color ?? 'white');
    if (!buf) return;

    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const d = Math.max(0.025, dur);
    const j = opts.jitter !== undefined ? this.jitter(opts.jitter) : 1;
    const v = Math.max(0.0005, vol * this.gainScale);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = opts.loop ?? d > 1.85;
    if (!src.loop) {
      // Random start offset so repeated hits never phase-lock or sound robotic
      const maxOff = Math.max(0, buf.duration - d - 0.04);
      if (maxOff > 0.05) {
        try {
          src.start(t0, Math.random() * maxOff, d + 0.05);
        } catch {
          src.start(t0);
        }
      } else {
        src.start(t0);
      }
    } else {
      src.start(t0);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = Math.max(0.25, q);
    const cf0 = this.clampHz(freq0 * j);
    const cf1 = this.clampHz(freq1 * j);
    filter.frequency.setValueAtTime(cf0, t0);
    if (Math.abs(cf1 - cf0) > 1) {
      filter.frequency.exponentialRampToValueAtTime(cf1, t0 + d);
    }

    const g = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.01, d * 0.45);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

    src.connect(filter);
    filter.connect(g);
    this.route(g, ctx, opts.pan ?? 0, opts.reverb ?? 0.22, opts.panEnd, t0, d);
    this.safeStop(src, t0 + d + 0.06);
  }

  /** Granular crackle layer for fire embers, electric arcs, ice shards, and rock debris */
  private playCrackle(
    freq: number,
    q: number,
    dur: number,
    vol: number,
    opts: { delay?: number; pan?: number; panEnd?: number; reverb?: number; attack?: number; rate?: number } = {}
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.crackleBuf) return;

    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const d = Math.max(0.04, dur);
    const v = Math.max(0.0005, vol * this.gainScale);

    const src = ctx.createBufferSource();
    src.buffer = this.crackleBuf;
    src.loop = true;
    src.playbackRate.value = opts.rate ?? this.jitter(0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.clampHz(freq), t0);
    filter.Q.value = Math.max(0.4, q);

    const g = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.008, d * 0.35);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

    src.connect(filter);
    filter.connect(g);
    this.route(g, ctx, opts.pan ?? 0, opts.reverb ?? 0.24, opts.panEnd, t0, d);

    const offset = Math.random() * 1.4;
    try {
      src.start(t0, offset);
    } catch {
      src.start(t0);
    }
    this.safeStop(src, t0 + d + 0.06);
  }

  /** Lush harmonic chord swell (celestial, arcane, dark choir, mythic signatures) */
  private playChord(
    freqs: number[],
    dur: number,
    vol: number,
    opts: {
      type?: OscillatorType;
      delay?: number;
      attack?: number;
      filterFreq0?: number;
      filterFreq1?: number;
      reverb?: number;
      spread?: number;
    } = {}
  ): void {
    const spread = opts.spread ?? 0.45;
    const n = Math.max(1, freqs.length);
    const perVoice = vol / Math.sqrt(n);
    freqs.forEach((f, i) => {
      const pan = n === 1 ? 0 : ((i / (n - 1)) * 2 - 1) * spread;
      this.playTone(opts.type ?? 'sawtooth', f, f * 1.002, dur, perVoice, {
        delay: (opts.delay ?? 0) + i * 0.012,
        attack: opts.attack ?? 0.04,
        detune: (i % 2 === 0 ? -1 : 1) * (5 + i * 2),
        filterType: 'lowpass',
        filterFreq0: opts.filterFreq0 ?? 1200,
        filterFreq1: opts.filterFreq1 ?? 340,
        filterQ: 1.1,
        pan,
        reverb: opts.reverb ?? 0.45,
      });
    });
  }

  /** Cinematic brass/horn swell for massive ultimates and forbidden finishers */
  private playBrassSwell(
    rootHz: number,
    dur: number,
    vol: number,
    opts: { delay?: number; attack?: number; reverb?: number; glideTo?: number } = {}
  ): void {
    const delay = opts.delay ?? 0;
    const attack = opts.attack ?? 0.065;
    const rev = opts.reverb ?? 0.44;
    const endRoot = opts.glideTo ?? rootHz;
    // Root + fifth + octave warm filtered sawtooth brass
    this.playFilteredStack('sawtooth', rootHz, endRoot, dur, vol * 0.72, 320, 2600, {
      delay,
      attack,
      q: 1.5,
      detuneCents: 12,
      reverb: rev,
    });
    this.playFilteredStack('sawtooth', rootHz * 1.498, endRoot * 1.498, dur * 0.94, vol * 0.42, 420, 2100, {
      delay: delay + 0.015,
      attack: attack * 1.15,
      q: 1.3,
      detuneCents: 9,
      reverb: rev,
    });
    this.playTone('sine', rootHz * 0.5, endRoot * 0.5, dur * 1.05, vol * 0.65, {
      delay,
      attack: attack * 0.8,
      reverb: 0.16,
    });
  }

  /** Inharmonic multi-partial struck steel / bell / bronze rune chime */
  private playMetallicRing(
    baseHz: number,
    dur: number,
    vol: number,
    opts: { delay?: number; pan?: number; panEnd?: number; reverb?: number; bright?: number } = {}
  ): void {
    const bright = opts.bright ?? 1;
    const delay = opts.delay ?? 0;
    const pan = opts.pan ?? 0;
    const rev = opts.reverb ?? 0.42;
    this.playFM(baseHz, baseHz * 0.996, 2.756, 1.8 * bright, 0.25, dur, vol * 0.62, {
      delay,
      attack: 0.002,
      pan,
      panEnd: opts.panEnd,
      reverb: rev,
    });
    this.playFM(baseHz * 1.52, baseHz * 1.51, 3.81, 1.2 * bright, 0.12, dur * 0.72, vol * 0.34, {
      delay: delay + 0.004,
      attack: 0.002,
      pan: -pan * 0.65,
      reverb: rev,
    });
    this.playTone('sine', baseHz * 2.98, baseHz * 2.96, dur * 0.45, vol * 0.22 * bright, {
      delay,
      attack: 0.001,
      pan: pan * 0.8,
      reverb: rev + 0.08,
    });
  }

  /** Stereo-sweeping wind / blade / energy whoosh */
  private playWhoosh(
    freq0: number,
    freq1: number,
    dur: number,
    vol: number,
    opts: { delay?: number; pan0?: number; pan1?: number; q?: number; color?: NoiseColor; reverb?: number } = {}
  ): void {
    this.playNoise('bandpass', freq0, freq1, opts.q ?? 2.2, dur, vol, {
      delay: opts.delay ?? 0,
      attack: Math.min(0.06, dur * 0.32),
      color: opts.color ?? 'pink',
      pan: opts.pan0 ?? -0.45,
      panEnd: opts.pan1 ?? 0.45,
      reverb: opts.reverb ?? 0.32,
      jitter: 0.06,
    });
  }

  // ==================== UI & ELEMENT STORE ====================

  public playStore(el: ElementKey): void {
    if (this.muted) return;
    switch (el) {
      case 'fire':
        this.playSubPunch(205, 92, 0.11, 0.16, 0, 0.14);
        this.playFilteredStack('sawtooth', 240, 560, 0.15, 0.15, 2400, 900, { reverb: 0.26 });
        this.playNoise('bandpass', 850, 2900, 1.5, 0.16, 0.18, { color: 'pink', attack: 0.006 });
        this.playCrackle(3200, 1.4, 0.18, 0.16, { reverb: 0.22 });
        break;
      case 'wind':
        this.playWhoosh(480, 3200, 0.26, 0.22, { pan0: -0.35, pan1: 0.35, q: 2.8, reverb: 0.3 });
        this.playNoise('highpass', 2200, 4600, 0.9, 0.2, 0.1, { color: 'shimmer', attack: 0.02 });
        this.playTone('sine', 490, 920, 0.17, 0.11, { pan: 0.18, reverb: 0.34 });
        break;
      case 'water':
        this.playFM(410, 980, 1.5, 0.85, 0.08, 0.15, 0.16, { pan: -0.14, reverb: 0.3 });
        this.playTone('sine', 780, 1280, 0.13, 0.12, { delay: 0.04, pan: 0.16, reverb: 0.34 });
        this.playNoise('bandpass', 1200, 2800, 3.0, 0.1, 0.08, { color: 'pink' });
        break;
      case 'earth':
        this.playSubPunch(152, 46, 0.22, 0.28, 0, 0.18);
        this.playNoise('lowpass', 620, 150, 1.2, 0.18, 0.24, { color: 'brown', attack: 0.004 });
        this.playCrackle(950, 1.8, 0.14, 0.18, { reverb: 0.16 });
        break;
      case 'light':
        this.playMetallicRing(659.25, 0.36, 0.14, { pan: -0.18, reverb: 0.42, bright: 1.15 });
        this.playFM(987.77, 994, 2.0, 0.75, 0.05, 0.32, 0.12, { delay: 0.025, pan: 0.2, reverb: 0.42 });
        this.playNoise('highpass', 3600, 6200, 0.9, 0.22, 0.07, { color: 'shimmer', attack: 0.02 });
        break;
      case 'dark':
        this.playFilteredStack('sawtooth', 128, 64, 0.28, 0.18, 880, 210, { reverb: 0.32 });
        this.playFM(196, 92, 1.414, 1.65, 0.25, 0.26, 0.12, { delay: 0.015, reverb: 0.34 });
        this.playSubPunch(110, 42, 0.22, 0.18, 0, 0.2);
        break;
    }
  }

  public playClear(): void {
    if (this.muted) return;
    this.playTone('sine', 420, 185, 0.13, 0.1, { reverb: 0.22 });
    this.playNoise('lowpass', 900, 240, 1.0, 0.1, 0.06, { color: 'pink' });
  }

  public playFizzle(): void {
    if (this.muted) return;
    this.playNoise('lowpass', 720, 120, 1.2, 0.24, 0.22, { color: 'pink', attack: 0.005 });
    this.playFilteredStack('sawtooth', 188, 66, 0.24, 0.13, 680, 170);
    this.playCrackle(1400, 1.6, 0.18, 0.12, { reverb: 0.14 });
  }

  // ==================== HOLD / CHARGE SOUNDS ====================

  private classifyChargeProfile(spellName?: string): ChargeProfile {
    const s = (spellName ?? '').toLowerCase();
    if (!s) return 'default';
    if (s.includes('inferno') || s.includes('magma') || s.includes('hellfire') || s.includes('fire') || s.includes('flame') || s.includes('dragon')) {
      return 'inferno';
    }
    if (s.includes('tectonic') || s.includes('stone') || s.includes('rock') || s.includes('spike') || s.includes('gravity') || s.includes('abyssal chains')) {
      return 'tectonic';
    }
    if (s.includes('leviathan') || s.includes('maelstrom') || s.includes('tsunami')) {
      return 'leviathan';
    }
    if (s.includes('water orb') || s.includes('water') || s.includes('steam')) {
      return 'waterOrb';
    }
    if (s.includes('tempest') || s.includes('frost') || s.includes('ice') || s.includes('wind') || s.includes('thunder') || s.includes('stormcrown')) {
      return 'tempest';
    }
    if (s.includes('cleave') || s.includes('eclipse') || s.includes('bloodmoon') || s.includes('void') || s.includes('dark') || s.includes('abyssal gatekeeper') || s.includes('black hole')) {
      return 'cleave';
    }
    if (s.includes('seraphic') || s.includes('solar') || s.includes('radiant') || s.includes('supernova') || s.includes('judgment') || s.includes('gate of blades') || s.includes('sunburst')) {
      return 'radiant';
    }
    if (s.includes('meteoric') || s.includes('primordial') || s.includes('chrono') || s.includes('astral') || s.includes('time') || s.includes('echo') || s.includes('dimensional')) {
      return 'meteoric';
    }
    return 'default';
  }

  public startCharge(spellName?: string): void {
    this.stopCharge();
    const ctx = this.ensure();
    if (!ctx || !this.master) return;

    const profile = this.classifyChargeProfile(spellName);
    const t0 = ctx.currentTime;
    const oscs: OscillatorNode[] = [];
    const srcs: AudioBufferSourceNode[] = [];
    const gains: GainNode[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];

    // Smooth velvet master bus: gentle lowpass filter that opens organically as you hold
    // and gently closes when you release — zero harsh sawtooth fizz, zero clicks, zero grit
    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.Q.value = 0.65;
    masterFilter.frequency.setValueAtTime(280, t0);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, t0);
    // Natural silky exponential bloom (~240ms to full lushness)
    masterGain.gain.setTargetAtTime(0.86, t0, 0.11);

    masterFilter.connect(masterGain);
    this.route(masterGain, ctx, 0, 0.56);

    const connectPanned = (node: AudioNode, pan = 0): void => {
      if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        node.connect(p);
        p.connect(masterFilter);
      } else {
        node.connect(masterFilter);
      }
    };

    /** Pure, velvety harmonic voice that gently eases toward its resting pitch (no siren ramp) */
    const addPadVoice = (
      type: OscillatorType,
      fStart: number,
      fTarget: number,
      glideTc: number,
      amp: number,
      detune = 0,
      pan = 0,
      attackTc = 0.18
    ): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type;
      if (detune) o.detune.value = detune;
      o.frequency.setValueAtTime(this.clampHz(fStart), t0);
      if (Math.abs(fTarget - fStart) > 0.25) {
        o.frequency.setTargetAtTime(this.clampHz(fTarget), t0, Math.max(0.18, glideTc));
      }

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.setTargetAtTime(this.clampGain(amp), t0, attackTc);

      o.connect(g);
      connectPanned(g, pan);
      o.start(t0);
      oscs.push(o);
      gains.push(g);
      return o;
    };

    /** Wide stereo liquid-chorus pair (gentle ±cents so it shimmers warmly instead of buzzing) */
    const addChorusPair = (
      type: OscillatorType,
      hzStart: number,
      hzTarget: number,
      glideTc: number,
      amp: number,
      cents = 5.5,
      spread = 0.42
    ): void => {
      addPadVoice(type, hzStart, hzTarget, glideTc, amp * 0.56, -cents, -spread, 0.2);
      addPadVoice(type, hzStart, hzTarget, glideTc, amp * 0.56, cents, spread, 0.22);
    };

    /** Feather-soft, wide-Q stereo air bed with slow organic breathing (no whistling, no crackle) */
    const addAirBed = (
      color: NoiseColor,
      ft: BiquadFilterType,
      cfStart: number,
      cfTarget: number,
      q: number,
      amp: number,
      pan = 0,
      breatheHz = 0.65,
      breatheDepth = 180
    ): void => {
      const buf = this.getNoiseBuffer(color);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const flt = ctx.createBiquadFilter();
      flt.type = ft;
      flt.Q.value = Math.max(0.35, Math.min(1.4, q));
      flt.frequency.setValueAtTime(this.clampHz(cfStart), t0);
      flt.frequency.setTargetAtTime(this.clampHz(cfTarget), t0, 0.62);

      // Slow breathing filter drift for organic living motion
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = breatheHz;
      const lg = ctx.createGain();
      lg.gain.value = breatheDepth;
      lfo.connect(lg);
      lg.connect(flt.frequency);
      lfo.start(t0);
      oscs.push(lfo);
      gains.push(lg);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.setTargetAtTime(this.clampGain(amp), t0, 0.24);

      src.connect(flt);
      flt.connect(g);
      connectPanned(g, pan);
      src.start(t0);
      srcs.push(src);
      gains.push(g);
    };

    /** Subtle warm shimmer LFO on overall filter cutoff (never on sub pitch!) */
    const addFilterBreath = (hz: number, depthHz: number): void => {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = hz;
      const lg = ctx.createGain();
      lg.gain.value = depthHz;
      lfo.connect(lg);
      lg.connect(masterFilter.frequency);
      lfo.start(t0);
      oscs.push(lfo);
      gains.push(lg);
    };

    /** Soft, silky harmonic halo when reaching full charge — blends smoothly into the held pad */
    const scheduleBloom = (delayMs: number, freqs: number[], openToHz: number): void => {
      const id = setTimeout(() => {
        if (!this.chargeNode || this.chargeNode.masterGain !== masterGain || this.muted || !this.ctx) return;
        const now = this.ctx.currentTime;
        masterFilter.frequency.setTargetAtTime(this.clampHz(openToHz), now, 0.22);
        freqs.forEach((f, i) => {
          this.playTone('sine', f, f * 1.003, 0.72, 0.055 / Math.sqrt(freqs.length), {
            delay: i * 0.045,
            attack: 0.14,
            pan: freqs.length > 1 ? ((i / (freqs.length - 1)) * 2 - 1) * 0.34 : 0,
            reverb: 0.62,
          });
        });
        this.playNoise('bandpass', 1400, 2600, 0.85, 0.56, 0.045, {
          color: 'shimmer',
          attack: 0.18,
          reverb: 0.58,
        });
      }, delayMs);
      timers.push(id);
    };

    if (profile === 'inferno') {
      // Warm golden solar glow (D2 + A2 + F#3 warm fifth/major halo) + velvety ember breath
      masterFilter.frequency.setTargetAtTime(1650, t0, 0.58);
      addPadVoice('sine', 73.42, 73.42, 0.8, 0.22, 0, 0, 0.16);
      addChorusPair('triangle', 110.0, 146.83, 0.72, 0.125, 5.5, 0.38);
      addChorusPair('sine', 220.0, 220.0, 0.6, 0.085, 4.5, 0.46);
      addPadVoice('sine', 293.66, 369.99, 0.85, 0.055, 0, 0.15, 0.32);
      addAirBed('pink', 'lowpass', 240, 860, 0.75, 0.075, -0.18, 0.72, 160);
      addAirBed('shimmer', 'bandpass', 900, 2100, 0.85, 0.032, 0.22, 0.55, 220);
      addFilterBreath(0.85, 190);
      scheduleBloom(1050, [293.66, 440.0, 587.33], 2200);
    } else if (profile === 'tectonic') {
      // Deep resonant cavern bass (G1 + D2 + G2) + warm bronze fifth + gentle stone wind
      masterFilter.frequency.setTargetAtTime(920, t0, 0.68);
      addPadVoice('sine', 49.0, 49.0, 0.8, 0.26, 0, 0, 0.2);
      addChorusPair('triangle', 73.42, 98.0, 0.85, 0.13, 4.5, 0.36);
      addChorusPair('sine', 146.83, 146.83, 0.7, 0.085, 3.8, 0.44);
      addPadVoice('sine', 196.0, 220.0, 0.9, 0.05, 0, 0, 0.34);
      addAirBed('brown', 'lowpass', 140, 480, 0.7, 0.14, 0, 0.5, 110);
      addAirBed('pink', 'bandpass', 320, 760, 0.9, 0.04, 0.18, 0.45, 120);
      addFilterBreath(0.55, 110);
      scheduleBloom(1080, [196.0, 293.66, 392.0], 1320);
    } else if (profile === 'leviathan') {
      // Dreamy deep-ocean ambient choir (A1 + E2 + B2 lush sus2) + silky current
      masterFilter.frequency.setTargetAtTime(1240, t0, 0.68);
      addPadVoice('sine', 55.0, 55.0, 0.8, 0.24, 0, 0, 0.22);
      addChorusPair('sine', 110.0, 110.0, 0.7, 0.11, 5.0, 0.42);
      addChorusPair('triangle', 164.81, 164.81, 0.8, 0.085, 6.0, 0.48);
      addPadVoice('sine', 220.0, 246.94, 0.92, 0.055, 0, -0.18, 0.36);
      addAirBed('brown', 'lowpass', 190, 680, 0.8, 0.1, -0.2, 0.48, 150);
      addAirBed('pink', 'bandpass', 420, 1380, 0.95, 0.052, 0.22, 0.62, 240);
      addFilterBreath(0.52, 160);
      scheduleBloom(1060, [246.94, 329.63, 493.88], 1720);
    } else if (profile === 'waterOrb') {
      // Silky liquid-glass sphere (C3 + G3 + D4 + E4 major9 shimmer) + delicate mist
      masterFilter.frequency.setTargetAtTime(1950, t0, 0.55);
      addPadVoice('sine', 130.81, 130.81, 0.6, 0.16, 0, 0, 0.15);
      addChorusPair('sine', 196.0, 261.63, 0.64, 0.105, 4.5, 0.38);
      addChorusPair('triangle', 293.66, 392.0, 0.68, 0.06, 5.0, 0.45);
      addPadVoice('sine', 523.25, 659.25, 0.78, 0.042, 0, 0.12, 0.26);
      addAirBed('pink', 'bandpass', 580, 1950, 1.0, 0.052, -0.16, 0.82, 260);
      addAirBed('shimmer', 'highpass', 1800, 3200, 0.75, 0.028, 0.2, 0.68, 220);
      addFilterBreath(0.9, 170);
      scheduleBloom(900, [523.25, 659.25, 783.99], 2450);
    } else if (profile === 'cleave') {
      // Sleek velvet dark cello chord (C2 + G2 + Eb3 minor pad) + whispering silk
      masterFilter.frequency.setTargetAtTime(1380, t0, 0.6);
      addPadVoice('sine', 65.41, 65.41, 0.7, 0.22, 0, 0, 0.16);
      addChorusPair('triangle', 98.0, 130.81, 0.66, 0.115, 5.5, 0.4);
      addChorusPair('sine', 196.0, 196.0, 0.65, 0.08, 4.5, 0.45);
      addPadVoice('sine', 293.66, 311.13, 0.78, 0.052, 0, -0.15, 0.28);
      addAirBed('pink', 'bandpass', 620, 2100, 0.95, 0.048, -0.22, 0.7, 220);
      addAirBed('brown', 'lowpass', 160, 560, 0.75, 0.085, 0.2, 0.48, 120);
      addFilterBreath(0.75, 160);
      scheduleBloom(960, [261.63, 392.0, 466.16], 1900);
    } else if (profile === 'tempest') {
      // Airy high-altitude wind harp (E3 + B3 + F#4 smooth fifths) + silky breeze
      masterFilter.frequency.setTargetAtTime(2050, t0, 0.56);
      addPadVoice('sine', 164.81, 164.81, 0.6, 0.13, 0, 0, 0.18);
      addChorusPair('triangle', 246.94, 246.94, 0.65, 0.082, 5.5, 0.44);
      addChorusPair('sine', 369.99, 493.88, 0.72, 0.056, 4.5, 0.5);
      addAirBed('pink', 'bandpass', 420, 1950, 0.88, 0.075, -0.26, 0.95, 320);
      addAirBed('shimmer', 'highpass', 1600, 3600, 0.75, 0.042, 0.26, 0.78, 280);
      addFilterBreath(0.95, 220);
      scheduleBloom(1020, [493.88, 659.25, 739.99], 2600);
    } else if (profile === 'radiant') {
      // Serene heavenly choir pad (D3 + A3 + E4 + F#4 luminous major9) + silk halo air
      masterFilter.frequency.setTargetAtTime(2150, t0, 0.62);
      addPadVoice('sine', 146.83, 146.83, 0.6, 0.14, 0, 0, 0.2);
      addChorusPair('sine', 220.0, 220.0, 0.65, 0.095, 4.2, 0.42);
      addChorusPair('triangle', 329.63, 329.63, 0.7, 0.058, 5.0, 0.48);
      addPadVoice('sine', 440.0, 587.33, 0.82, 0.045, 0, 0.12, 0.3);
      addAirBed('shimmer', 'highpass', 1900, 3800, 0.75, 0.04, 0, 0.6, 220);
      addFilterBreath(0.68, 175);
      scheduleBloom(1020, [440.0, 587.33, 739.99], 2680);
    } else if (profile === 'meteoric') {
      // Lush cosmic ambient drone (F1 + C2 + G2 + C3 vast open fifths) + soft starlight breath
      masterFilter.frequency.setTargetAtTime(1580, t0, 0.72);
      addPadVoice('sine', 43.65, 43.65, 0.8, 0.22, 0, 0, 0.22);
      addChorusPair('sine', 87.31, 87.31, 0.7, 0.115, 4.8, 0.42);
      addChorusPair('triangle', 130.81, 130.81, 0.75, 0.08, 5.2, 0.48);
      addPadVoice('sine', 261.63, 329.63, 0.9, 0.052, 0, -0.14, 0.34);
      addAirBed('brown', 'lowpass', 160, 580, 0.75, 0.09, -0.2, 0.45, 130);
      addAirBed('shimmer', 'bandpass', 1200, 2900, 0.85, 0.036, 0.2, 0.58, 240);
      addFilterBreath(0.55, 160);
      scheduleBloom(1080, [261.63, 392.0, 523.25], 2200);
    } else {
      // Soothing warm arcane fifth pad (C3 + G3 + C4) + silky mana air
      masterFilter.frequency.setTargetAtTime(1750, t0, 0.56);
      addPadVoice('sine', 130.81, 130.81, 0.6, 0.16, 0, 0, 0.16);
      addChorusPair('triangle', 196.0, 196.0, 0.6, 0.085, 4.8, 0.38);
      addChorusPair('sine', 261.63, 261.63, 0.65, 0.068, 4.5, 0.44);
      addAirBed('pink', 'bandpass', 480, 1650, 0.88, 0.052, 0, 0.72, 200);
      addAirBed('shimmer', 'highpass', 1800, 3200, 0.75, 0.025, 0.16, 0.58, 180);
      addFilterBreath(0.74, 150);
    }

    this.chargeNode = { oscs, srcs, gains, timers, masterGain, masterFilter };
  }

  public stopCharge(): void {
    const ch = this.chargeNode;
    if (!ch || !this.ctx) return;
    this.chargeNode = null;
    for (const id of ch.timers) clearTimeout(id);
    const now = this.ctx.currentTime;
    try {
      // Gracefully close the velvet filter and melt volume into the arena reverb
      ch.masterFilter.frequency.cancelScheduledValues(now);
      ch.masterFilter.frequency.setTargetAtTime(240, now, 0.065);
      ch.masterGain.gain.cancelScheduledValues(now);
      ch.masterGain.gain.setValueAtTime(Math.max(0.0001, ch.masterGain.gain.value), now);
      ch.masterGain.gain.setTargetAtTime(0.0001, now, 0.052);
    } catch {
      /* ignore */
    }
    for (const o of ch.oscs) this.safeStop(o, now + 0.34);
    for (const s of ch.srcs) this.safeStop(s, now + 0.34);
  }

  // ==================== BEAM CHANNEL SOUND ====================

  public startBeam(kind: 'radiant' | 'meteoric' = 'radiant'): void {
    this.stopBeam();
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, t0);
    masterGain.gain.linearRampToValueAtTime(0.9, t0 + 0.08);
    this.route(masterGain, ctx, 0, 0.42);

    const oscs: OscillatorNode[] = [];
    const srcs: AudioBufferSourceNode[] = [];
    const gains: GainNode[] = [];

    const root = kind === 'meteoric' ? 82.41 : 110;
    const voices: Array<{ type: OscillatorType; hz: number; det: number; amp: number; pan: number }> = [
      { type: 'sine', hz: root, det: 0, amp: 0.18, pan: 0 },
      { type: 'sawtooth', hz: root * 2, det: -11, amp: 0.085, pan: -0.35 },
      { type: 'sawtooth', hz: root * 2, det: 11, amp: 0.085, pan: 0.35 },
      { type: 'triangle', hz: root * 2.996, det: 6, amp: 0.065, pan: 0.18 },
      { type: 'sine', hz: root * 4, det: -5, amp: 0.05, pan: -0.2 },
    ];

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = kind === 'meteoric' ? 1950 : 2550;
    flt.Q.value = 1.6;
    flt.connect(masterGain);

    for (const v of voices) {
      const o = ctx.createOscillator();
      o.type = v.type;
      o.frequency.value = v.hz;
      o.detune.value = v.det;
      const g = ctx.createGain();
      g.gain.value = v.amp;
      o.connect(g);
      if (typeof ctx.createStereoPanner === 'function' && Math.abs(v.pan) > 0.01) {
        const p = ctx.createStereoPanner();
        p.pan.value = v.pan;
        g.connect(p);
        p.connect(flt);
      } else {
        g.connect(flt);
      }
      o.start(t0);
      oscs.push(o);
      gains.push(g);
    }

    // Slow breathing filter modulation
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = kind === 'meteoric' ? 5.8 : 4.2;
    const lg = ctx.createGain();
    lg.gain.value = 460;
    lfo.connect(lg);
    lg.connect(flt.frequency);
    lfo.start(t0);
    oscs.push(lfo);
    gains.push(lg);

    // Stereo plasma air hiss
    if (this.pinkBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.pinkBuf;
      n.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = kind === 'meteoric' ? 1280 : 1950;
      nf.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.value = 0.13;
      n.connect(nf);
      nf.connect(ng);
      ng.connect(masterGain);
      n.start(t0);
      srcs.push(n);
      gains.push(ng);
    }

    if (this.shimmerBuf) {
      const s = ctx.createBufferSource();
      s.buffer = this.shimmerBuf;
      s.loop = true;
      const sf = ctx.createBiquadFilter();
      sf.type = 'highpass';
      sf.frequency.value = 3200;
      const sg = ctx.createGain();
      sg.gain.value = 0.075;
      s.connect(sf);
      sf.connect(sg);
      sg.connect(masterGain);
      s.start(t0);
      srcs.push(s);
      gains.push(sg);
    }

    this.beamNode = { oscs, srcs, gains, masterGain };
  }

  public stopBeam(): void {
    const b = this.beamNode;
    if (!b || !this.ctx) return;
    this.beamNode = null;
    const now = this.ctx.currentTime;
    try {
      b.masterGain.gain.cancelScheduledValues(now);
      b.masterGain.gain.setValueAtTime(Math.max(0.0001, b.masterGain.gain.value), now);
      b.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    } catch {
      /* ignore */
    }
    for (const o of b.oscs) this.safeStop(o, now + 0.14);
    for (const s of b.srcs) this.safeStop(s, now + 0.14);
  }

  // ==================== ATTACK SOUNDS ====================

  public playAttack(name: string): void {
    this.stopCharge();
    if (this.muted) return;

    switch (name) {
      // ---- BASIC & CLASSIC SPELLS ----
      case 'Fireball':
        this.playNoise('highpass', 2500, 1100, 1.0, 0.07, 0.22, { color: 'white', attack: 0.002, reverb: 0.14 });
        this.playSubPunch(200, 44, 0.3, 0.36, 0, 0.16);
        this.playFilteredStack('sawtooth', 220, 72, 0.36, 0.22, 2400, 260, { q: 2.0, reverb: 0.28 });
        this.playWhoosh(1750, 320, 0.44, 0.38, { pan0: -0.25, pan1: 0.25, q: 1.2, reverb: 0.32 });
        this.playCrackle(3200, 1.3, 0.36, 0.2, { delay: 0.03, reverb: 0.26 });
        break;

      case 'Water orb':
        this.playSubPunch(156, 46, 0.24, 0.26, 0, 0.16);
        this.playFM(340, 880, 1.5, 1.2, 0.1, 0.24, 0.16, { reverb: 0.32 });
        this.playWhoosh(1400, 280, 0.54, 0.34, { pan0: -0.22, pan1: 0.22, q: 1.3, reverb: 0.34 });
        this.playNoise('lowpass', 920, 190, 0.9, 0.68, 0.28, { color: 'brown', delay: 0.04, reverb: 0.35 });
        break;

      case 'Dark orb':
        this.playSubPunch(122, 34, 0.34, 0.34, 0, 0.22);
        this.playFilteredStack('sawtooth', 142, 54, 0.42, 0.22, 1180, 180, { q: 2.4, reverb: 0.36 });
        this.playFM(220, 96, 1.414, 1.9, 0.22, 0.36, 0.15, { delay: 0.02, reverb: 0.36 });
        this.playWhoosh(980, 180, 0.42, 0.26, { color: 'brown', pan0: 0.2, pan1: -0.2 });
        break;

      case 'Smoke screen':
        this.playNoise('highpass', 2400, 3900, 1.2, 0.14, 0.2, { color: 'white', attack: 0.004 });
        this.playNoise('bandpass', 1450, 3100, 1.3, 1.35, 0.32, { color: 'pink', attack: 0.05, pan: -0.2, panEnd: 0.2, reverb: 0.34 });
        this.playNoise('highpass', 1800, 2800, 0.9, 1.15, 0.16, { color: 'shimmer', delay: 0.06, pan: 0.22, reverb: 0.32 });
        this.playFM(280, 520, 2.2, 1.2, 0.35, 0.45, 0.11, { delay: 0.04, reverb: 0.26 });
        break;

      case 'Mud attack':
        this.playSubPunch(168, 48, 0.26, 0.34);
        this.playTone('triangle', 265, 76, 0.3, 0.24, { filterType: 'lowpass', filterFreq0: 1450, filterFreq1: 230, filterQ: 3.6 });
        this.playNoise('bandpass', 920, 220, 3.6, 0.32, 0.34, { color: 'pink', attack: 0.008, reverb: 0.24 });
        this.playFM(185, 88, 1.7, 2.2, 0.5, 0.24, 0.14, { delay: 0.02 });
        break;

      case 'Wind dash':
        this.playWhoosh(420, 3900, 0.32, 0.42, { pan0: -0.5, pan1: 0.5, q: 2.3, reverb: 0.34 });
        this.playNoise('bandpass', 1200, 4800, 1.8, 0.28, 0.24, { color: 'shimmer', delay: 0.025, pan: 0.3, panEnd: -0.2 });
        this.playSubPunch(152, 58, 0.2, 0.22);
        this.playTone('sine', 380, 1340, 0.22, 0.12, { reverb: 0.28 });
        break;

      case 'Stone pillar':
        this.playSubPunch(116, 30, 0.58, 0.5, 0, 0.24);
        this.playNoise('lowpass', 680, 105, 1.2, 0.68, 0.46, { color: 'brown', attack: 0.004, reverb: 0.32 });
        this.playCrackle(880, 1.5, 0.48, 0.32, { delay: 0.02, reverb: 0.26, rate: 0.72 });
        this.playFilteredStack('sawtooth', 98, 42, 0.46, 0.2, 760, 140, { reverb: 0.3 });
        break;

      case 'Spike field':
        this.playSubPunch(138, 38, 0.32, 0.38, 0, 0.18);
        for (let i = 0; i < 4; i++) {
          this.playNoise('bandpass', 720 + i * 190, 220, 2.0, 0.18, 0.22, { delay: i * 0.055, color: 'brown', pan: (i % 2 === 0 ? -1 : 1) * 0.28 });
          this.playCrackle(1400 + i * 320, 1.7, 0.14, 0.18, { delay: i * 0.055, pan: (i % 2 === 0 ? -1 : 1) * 0.25 });
        }
        break;

      case 'Rock drill':
        this.playSubPunch(120, 42, 0.46, 0.36);
        this.playFilteredStack('sawtooth', 105, 165, 0.58, 0.24, 900, 1900, { q: 2.8, reverb: 0.24 });
        this.playNoise('bandpass', 620, 1850, 2.4, 0.62, 0.32, { color: 'brown', reverb: 0.24 });
        this.playCrackle(1300, 1.4, 0.55, 0.28, { rate: 1.35 });
        break;

      case 'Lightning strike':
        this.playNoise('highpass', 3200, 820, 1.6, 0.16, 0.42, { color: 'white', attack: 0.001, reverb: 0.28 });
        this.playCrackle(4200, 1.1, 0.34, 0.36, { reverb: 0.32, rate: 1.6 });
        this.playSubPunch(180, 28, 0.56, 0.52, 0.015, 0.28);
        this.playFM(1120, 140, 2.7, 5.2, 0.35, 0.26, 0.24, { reverb: 0.34 });
        this.playNoise('lowpass', 720, 95, 0.9, 1.15, 0.38, { color: 'brown', delay: 0.08, reverb: 0.46 });
        break;

      case 'Wind burst':
        this.playWhoosh(360, 4200, 0.48, 0.44, { pan0: -0.55, pan1: 0.55, q: 1.8, reverb: 0.38 });
        this.playWhoosh(4200, 620, 0.5, 0.34, { delay: 0.06, pan0: 0.5, pan1: -0.5, q: 1.6, reverb: 0.36 });
        this.playSubPunch(160, 44, 0.28, 0.32);
        break;

      case 'Fire dragon':
        this.playBrassSwell(82.41, 0.72, 0.24, { attack: 0.04, glideTo: 110, reverb: 0.38 });
        this.playWhoosh(320, 2400, 0.68, 0.42, { color: 'brown', pan0: -0.35, pan1: 0.35, q: 1.4, reverb: 0.38 });
        this.playCrackle(2800, 1.2, 0.62, 0.28, { delay: 0.06, reverb: 0.32 });
        break;

      case 'Radiant beam':
        this.playChord([440, 659.25, 880, 1174.66], 0.52, 0.26, { attack: 0.025, filterFreq0: 3600, filterFreq1: 1100, reverb: 0.48 });
        this.playMetallicRing(880, 0.48, 0.16, { bright: 1.3, reverb: 0.48 });
        this.playSubPunch(165, 52, 0.28, 0.28);
        break;

      case 'Small black hole':
        this.playSubPunch(92, 26, 0.85, 0.48, 0, 0.36);
        this.playFilteredStack('sawtooth', 165, 48, 0.76, 0.24, 1650, 140, { q: 3.4, reverb: 0.46 });
        this.playNoise('bandpass', 2200, 180, 2.8, 0.78, 0.28, { color: 'pink', pan: 0.35, panEnd: -0.35, reverb: 0.44 });
        this.playFM(340, 62, 1.414, 2.2, 0.15, 0.62, 0.16, { reverb: 0.42 });
        break;

      case 'Grave hands':
        this.playSubPunch(108, 34, 0.42, 0.38, 0, 0.24);
        this.playNoise('lowpass', 580, 140, 1.4, 0.46, 0.34, { color: 'brown', reverb: 0.32 });
        this.playCrackle(920, 1.8, 0.38, 0.24, { rate: 0.78 });
        this.playFM(164.81, 82.41, 1.414, 1.8, 0.2, 0.38, 0.15, { delay: 0.04, reverb: 0.38 });
        break;

      case 'Flame tornado':
        this.playWhoosh(280, 2800, 0.82, 0.4, { pan0: -0.6, pan1: 0.6, q: 2.0, reverb: 0.38 });
        this.playWhoosh(2400, 420, 0.72, 0.32, { delay: 0.12, pan0: 0.55, pan1: -0.55, q: 1.8, reverb: 0.36 });
        this.playFilteredStack('sawtooth', 165, 92, 0.66, 0.19, 1950, 320, { reverb: 0.34 });
        this.playCrackle(2900, 1.2, 0.72, 0.26, { reverb: 0.3 });
        break;

      case 'Crystal barrier':
        this.playMetallicRing(587.33, 0.68, 0.18, { pan: -0.22, reverb: 0.48, bright: 1.25 });
        this.playMetallicRing(880, 0.62, 0.14, { delay: 0.03, pan: 0.22, reverb: 0.48, bright: 1.35 });
        this.playSubPunch(150, 52, 0.24, 0.26, 0, 0.2);
        this.playNoise('highpass', 3200, 5800, 0.9, 0.36, 0.12, { color: 'shimmer' });
        break;

      case 'Steam attack':
        this.playNoise('bandpass', 2800, 1100, 1.4, 0.76, 0.36, { color: 'pink', attack: 0.015, reverb: 0.34 });
        this.playNoise('highpass', 3200, 2100, 1.0, 0.65, 0.22, { color: 'shimmer', delay: 0.03 });
        this.playSubPunch(145, 58, 0.22, 0.2);
        break;

      case 'Tree root attack':
        this.playSubPunch(128, 38, 0.4, 0.38);
        this.playNoise('lowpass', 680, 180, 1.6, 0.48, 0.34, { color: 'brown' });
        this.playCrackle(1150, 1.6, 0.44, 0.28, { rate: 0.85, reverb: 0.24 });
        break;

      case 'Ice spike':
        this.playMetallicRing(1174.66, 0.46, 0.16, { pan: -0.2, bright: 1.45, reverb: 0.44 });
        this.playNoise('highpass', 3800, 7200, 1.4, 0.26, 0.24, { color: 'white', attack: 0.002 });
        this.playCrackle(4800, 1.6, 0.28, 0.22, { rate: 1.45 });
        this.playSubPunch(220, 64, 0.18, 0.24);
        break;

      case 'Shadow blink':
        this.playWhoosh(2600, 240, 0.24, 0.34, { pan0: -0.45, pan1: 0.45, q: 2.8, reverb: 0.36 });
        this.playFM(420, 96, 1.414, 2.0, 0.12, 0.24, 0.15, { reverb: 0.36 });
        break;

      case 'Solar flare':
        this.playBrassSwell(293.66, 0.56, 0.22, { attack: 0.025, reverb: 0.44 });
        this.playNoise('highpass', 2400, 5600, 0.9, 0.42, 0.2, { color: 'shimmer' });
        this.playCrackle(3400, 1.4, 0.34, 0.22, { delay: 0.04 });
        break;

      case 'Sunburst':
        this.playChord([523.25, 659.25, 783.99, 1046.5], 0.56, 0.26, { attack: 0.015, filterFreq0: 4200, filterFreq1: 1200, reverb: 0.48 });
        this.playSubPunch(180, 58, 0.26, 0.3);
        this.playNoise('highpass', 3000, 6400, 0.85, 0.38, 0.14, { color: 'shimmer' });
        break;

      case 'Skylaunch':
        this.playWhoosh(320, 4400, 0.52, 0.4, { pan0: -0.35, pan1: 0.35, q: 2.2, reverb: 0.38 });
        this.playTone('sine', 330, 1320, 0.42, 0.18, { reverb: 0.38 });
        this.playSubPunch(140, 64, 0.22, 0.26);
        break;

      case 'Soul drain':
        this.playFilteredStack('sawtooth', 196, 82, 0.62, 0.22, 1450, 260, { q: 2.8, reverb: 0.44 });
        this.playNoise('bandpass', 2200, 420, 3.0, 0.64, 0.26, { color: 'pink', pan: 0.35, panEnd: -0.35, reverb: 0.4 });
        this.playFM(293.66, 146.83, 1.5, 1.4, 0.18, 0.5, 0.14, { reverb: 0.42 });
        break;

      case 'Gate of blades':
        this.playMetallicRing(523.25, 0.72, 0.18, { pan: -0.35, bright: 1.35, reverb: 0.48 });
        this.playMetallicRing(783.99, 0.68, 0.15, { delay: 0.05, pan: 0.35, bright: 1.4, reverb: 0.48 });
        this.playChord([261.63, 392, 523.25], 0.64, 0.22, { attack: 0.04, reverb: 0.46 });
        this.playSubPunch(128, 36, 0.38, 0.36);
        break;

      case 'Shadow clone':
        this.playWhoosh(1800, 340, 0.36, 0.3, { pan0: -0.5, pan1: 0.5, q: 2.2, reverb: 0.38 });
        this.playFM(260, 128, 1.414, 1.6, 0.18, 0.34, 0.16, { pan: -0.25, reverb: 0.38 });
        this.playFM(264, 130, 1.414, 1.6, 0.18, 0.34, 0.16, { delay: 0.03, pan: 0.25, reverb: 0.38 });
        break;

      case 'Stone shot':
        this.playSubPunch(175, 52, 0.2, 0.32);
        this.playWhoosh(1200, 280, 0.26, 0.26, { color: 'brown', q: 1.8 });
        this.playCrackle(1400, 1.6, 0.16, 0.2);
        break;

      case 'Void gale':
        this.playWhoosh(320, 3100, 0.52, 0.38, { pan0: -0.5, pan1: 0.5, q: 2.2, reverb: 0.4 });
        this.playFilteredStack('sawtooth', 148, 62, 0.48, 0.18, 1200, 220, { reverb: 0.38 });
        break;

      case 'Cleave':
        this.playNoise('highpass', 3400, 920, 2.2, 0.18, 0.36, { color: 'white', attack: 0.001, pan: -0.45, panEnd: 0.45, reverb: 0.34 });
        this.playMetallicRing(440, 0.48, 0.22, { bright: 1.5, pan: -0.28, panEnd: 0.3, reverb: 0.42 });
        this.playSubPunch(145, 34, 0.34, 0.4, 0, 0.22);
        this.playFilteredStack('sawtooth', 110, 48, 0.36, 0.2, 1650, 190, { q: 2.6, reverb: 0.36 });
        break;

      case 'Meteor shower':
        this.playSubPunch(125, 32, 0.52, 0.42);
        this.playNoise('lowpass', 920, 140, 1.1, 0.65, 0.38, { color: 'brown', reverb: 0.38 });
        for (let i = 0; i < 3; i++) {
          this.playWhoosh(1800, 240, 0.38, 0.22, { delay: i * 0.11, pan0: (i - 1) * 0.45, pan1: (1 - i) * 0.3 });
          this.playCrackle(2600, 1.3, 0.26, 0.18, { delay: i * 0.11 + 0.08 });
        }
        break;

      case 'Chain lightning':
        for (let i = 0; i < 4; i++) {
          this.playCrackle(4400 - i * 320, 1.2, 0.18, 0.28, { delay: i * 0.065, pan: (i % 2 === 0 ? -1 : 1) * 0.38, rate: 1.5 + i * 0.12 });
          this.playFM(980 - i * 95, 210, 2.5, 4.2, 0.25, 0.16, 0.18, { delay: i * 0.065, pan: (i % 2 === 0 ? -1 : 1) * 0.32 });
        }
        this.playSubPunch(175, 34, 0.4, 0.42, 0, 0.26);
        break;

      case 'Tsunami wave':
        this.playSubPunch(112, 32, 0.64, 0.44);
        this.playWhoosh(240, 1650, 0.92, 0.46, { color: 'brown', pan0: -0.45, pan1: 0.45, q: 1.1, reverb: 0.42 });
        this.playNoise('bandpass', 950, 2200, 1.6, 0.85, 0.3, { color: 'pink', delay: 0.08, reverb: 0.4 });
        break;

      case 'Supernova':
        this.playSubPunch(155, 26, 0.78, 0.56, 0, 0.36);
        this.playBrassSwell(196, 0.85, 0.3, { attack: 0.03, reverb: 0.5 });
        this.playNoise('highpass', 2200, 6200, 0.9, 0.58, 0.28, { color: 'shimmer' });
        this.playCrackle(3600, 1.3, 0.45, 0.24, { delay: 0.04 });
        break;

      case 'Abyssal chains':
        for (let i = 0; i < 4; i++) {
          this.playMetallicRing(290 + i * 85, 0.32, 0.16, { delay: i * 0.06, pan: (i % 2 === 0 ? -1 : 1) * 0.32, bright: 1.35, reverb: 0.4 });
        }
        this.playSubPunch(115, 36, 0.36, 0.34);
        break;

      case 'Time dilation':
        this.playMetallicRing(987.77, 0.68, 0.16, { reverb: 0.52, bright: 1.1 });
        this.playFilteredStack('sawtooth', 440, 110, 0.74, 0.2, 2600, 240, { q: 2.2, reverb: 0.48 });
        this.playSubPunch(160, 28, 0.66, 0.4);
        break;

      case 'Gravity slam':
        this.playWhoosh(2400, 180, 0.34, 0.34, { color: 'brown', q: 1.8 });
        this.playSubPunch(150, 26, 0.62, 0.52, 0.06, 0.28);
        this.playCrackle(780, 1.5, 0.42, 0.3, { delay: 0.07, rate: 0.7 });
        break;

      case 'Arcane siphon':
        this.playWhoosh(2400, 480, 0.56, 0.28, { pan0: 0.45, pan1: -0.45, q: 2.8, reverb: 0.4 });
        this.playFM(520, 260, 2.0, 1.4, 0.16, 0.46, 0.16, { reverb: 0.42 });
        break;

      case 'Echo casting':
        for (let i = 0; i < 3; i++) {
          this.playMetallicRing(523.25 * Math.pow(1.25, i), 0.38, 0.14 - i * 0.025, { delay: i * 0.08, pan: (i - 1) * 0.32, reverb: 0.46 });
        }
        break;

      case 'Void cataclysm':
        this.playSubPunch(118, 24, 0.82, 0.54, 0, 0.36);
        this.playBrassSwell(73.42, 0.9, 0.3, { attack: 0.04, glideTo: 55, reverb: 0.48 });
        this.playCrackle(1800, 1.3, 0.58, 0.28, { delay: 0.05 });
        break;

      case 'Magma Proximity Mines':
        this.playSubPunch(145, 42, 0.28, 0.32);
        this.playMetallicRing(330, 0.28, 0.12, { bright: 1.0, reverb: 0.3 });
        this.playCrackle(2400, 1.5, 0.26, 0.18, { delay: 0.04 });
        break;

      case 'Dimensional Swap':
        this.playWhoosh(3200, 320, 0.24, 0.32, { pan0: -0.5, pan1: 0.5, q: 3.0, reverb: 0.38 });
        this.playWhoosh(320, 3200, 0.26, 0.32, { delay: 0.08, pan0: 0.5, pan1: -0.5, q: 3.0, reverb: 0.38 });
        this.playMetallicRing(740, 0.34, 0.14, { delay: 0.06, bright: 1.3 });
        break;

      case 'Returning Void Chakram':
        this.playWhoosh(950, 2900, 0.28, 0.32, { pan0: -0.45, pan1: 0.45, q: 3.0, reverb: 0.32 });
        this.playMetallicRing(620, 0.38, 0.15, { bright: 1.45, reverb: 0.36 });
        break;

      // ---- 21 INDIVIDUALLY SCORED FORBIDDEN 5-SLOT SPELLS ----
      case 'Inferno Drive':
        // Miniature sun ignition -> blazing comet throw -> solar plasma ring boom
        this.playSubPunch(175, 28, 0.72, 0.58, 0, 0.32);
        this.playBrassSwell(110, 0.88, 0.34, { attack: 0.028, glideTo: 146.83, reverb: 0.46 });
        this.playWhoosh(380, 3400, 0.46, 0.44, { pan0: -0.35, pan1: 0.35, q: 1.6, reverb: 0.38 });
        this.playWhoosh(3200, 340, 0.62, 0.36, { delay: 0.12, pan0: 0.32, pan1: -0.25, q: 1.3, reverb: 0.42 });
        this.playCrackle(3200, 1.2, 0.76, 0.32, { delay: 0.04, reverb: 0.36, rate: 1.28 });
        this.playMetallicRing(587.33, 0.72, 0.18, { delay: 0.02, bright: 1.25, reverb: 0.5 });
        break;

      case 'Leviathan Abyss':
        // Deep sea-serpent sub-roar -> abyssal vortex pull -> colossal breaching hydro-spout
        this.playSubPunch(96, 24, 1.05, 0.6, 0, 0.4);
        this.playBrassSwell(65.41, 1.15, 0.32, { attack: 0.08, glideTo: 92.5, reverb: 0.52 });
        this.playWhoosh(220, 1850, 1.05, 0.48, { color: 'brown', pan0: -0.5, pan1: 0.5, q: 1.2, reverb: 0.46 });
        this.playNoise('bandpass', 720, 2600, 2.2, 0.92, 0.34, { color: 'pink', delay: 0.16, reverb: 0.46 });
        this.playFM(185, 82, 1.414, 2.1, 0.2, 0.92, 0.2, { delay: 0.08, reverb: 0.48 });
        break;

      case 'Tectonic Titan':
        // Fault-line rupture -> rising twin monolith scrape -> colossal gauntlet clap slam -> seismic shockwave
        this.playSubPunch(104, 24, 0.92, 0.62, 0, 0.34);
        this.playNoise('lowpass', 580, 96, 1.1, 0.98, 0.5, { color: 'brown', attack: 0.008, reverb: 0.4 });
        this.playCrackle(780, 1.5, 0.68, 0.38, { delay: 0.02, reverb: 0.3, rate: 0.68 });
        this.playBrassSwell(55, 1.08, 0.34, { attack: 0.09, glideTo: 65.41, reverb: 0.46 });
        // Delayed bronze rune chime + second gauntlet clap slam accent
        this.playMetallicRing(196, 0.95, 0.2, { delay: 0.18, bright: 0.85, reverb: 0.52 });
        this.playSubPunch(138, 28, 0.58, 0.54, 0.34, 0.34);
        this.playCrackle(1150, 1.4, 0.5, 0.32, { delay: 0.35, rate: 0.76 });
        break;

      case 'Tempest Oblivion':
        // Gale vacuum suck -> controlled deep howling vortex -> triple razor wind-blade whips
        this.playWhoosh(280, 3400, 0.88, 0.38, { pan0: -0.6, pan1: 0.6, q: 2.0, reverb: 0.44 });
        this.playWhoosh(3000, 420, 0.82, 0.3, { delay: 0.12, pan0: 0.6, pan1: -0.6, q: 1.8, reverb: 0.42 });
        this.playNoise('bandpass', 1100, 3800, 2.0, 0.74, 0.16, { color: 'shimmer', delay: 0.06, reverb: 0.4 });
        for (let i = 0; i < 3; i++) {
          this.playWhoosh(1400, 4200, 0.24, 0.24, { delay: 0.14 + i * 0.13, pan0: (i % 2 === 0 ? -0.5 : 0.5), pan1: (i % 2 === 0 ? 0.5 : -0.5), q: 3.4 });
        }
        this.playSubPunch(132, 32, 0.64, 0.42, 0, 0.28);
        break;

      case 'Seraphic Judgment':
        // Angelic major-9th brass choir + cathedral bell + sky pillar boom
        this.playChord([261.63, 329.63, 392, 493.88, 587.33], 1.25, 0.34, { attack: 0.06, filterFreq0: 3600, filterFreq1: 950, reverb: 0.58, spread: 0.6 });
        this.playMetallicRing(523.25, 1.15, 0.2, { bright: 1.25, reverb: 0.56 });
        this.playMetallicRing(1046.5, 0.92, 0.14, { delay: 0.08, bright: 1.35, reverb: 0.58 });
        this.playSubPunch(148, 30, 0.74, 0.5, 0.04, 0.34);
        this.playNoise('highpass', 2600, 6200, 0.85, 0.86, 0.16, { color: 'shimmer' });
        break;

      case 'Eclipse Requiem':
        // Inverted dark cathedral bell + mournful choir swell + reality-snapping eclipse boom
        this.playMetallicRing(164.81, 1.25, 0.24, { bright: 0.95, reverb: 0.58 });
        this.playChord([110, 130.81, 164.81, 207.65], 1.2, 0.32, { attack: 0.08, filterFreq0: 1400, filterFreq1: 260, reverb: 0.56 });
        this.playSubPunch(102, 22, 0.96, 0.58, 0.04, 0.4);
        this.playWhoosh(2600, 180, 0.74, 0.36, { color: 'brown', q: 1.8, reverb: 0.46 });
        break;

      case 'Primordial Rift':
        this.playSubPunch(110, 24, 0.9, 0.56, 0, 0.36);
        this.playFilteredStack('sawtooth', 220, 62, 0.95, 0.28, 2800, 180, { q: 3.0, reverb: 0.48 });
        this.playWhoosh(420, 4200, 0.56, 0.36, { pan0: -0.55, pan1: 0.55 });
        this.playCrackle(2800, 1.2, 0.78, 0.3, { delay: 0.04 });
        this.playMetallicRing(392, 0.78, 0.16, { delay: 0.06, bright: 1.3 });
        break;

      case 'Astral Convergence':
        // Crystalline starlight cascade + celestial fifth swell + cosmic bloom
        for (let i = 0; i < 5; i++) {
          const notes = [523.25, 659.25, 783.99, 987.77, 1318.51];
          this.playMetallicRing(notes[i], 0.52, 0.12, { delay: i * 0.055, pan: (i - 2) * 0.28, bright: 1.35, reverb: 0.54 });
        }
        this.playBrassSwell(130.81, 0.95, 0.26, { attack: 0.09, reverb: 0.52 });
        this.playSubPunch(142, 30, 0.68, 0.44, 0.18, 0.34);
        break;

      case 'Crimson Hellfire Meteor':
        // Screaming descending meteor whistle -> apocalyptic impact -> roaring hellfire crackle
        this.playWhoosh(3200, 280, 0.46, 0.42, { pan0: 0.4, pan1: -0.2, q: 2.2, reverb: 0.38 });
        this.playTone('sawtooth', 920, 140, 0.42, 0.2, { filterType: 'lowpass', filterFreq0: 2800, filterFreq1: 320, reverb: 0.34 });
        this.playSubPunch(152, 22, 0.92, 0.62, 0.24, 0.38);
        this.playNoise('lowpass', 780, 108, 1.0, 1.05, 0.48, { color: 'brown', delay: 0.24, reverb: 0.46 });
        this.playCrackle(2800, 1.2, 0.85, 0.36, { delay: 0.26, rate: 1.2 });
        break;

      case 'Frozen Void Prison':
        // Sub-zero vacuum -> cascading diamond ice locks -> hollow void resonance
        this.playWhoosh(3400, 420, 0.42, 0.28, { color: 'shimmer', q: 2.4 });
        for (let i = 0; i < 4; i++) {
          this.playMetallicRing(1046.5 * Math.pow(1.19, i), 0.56, 0.14, { delay: 0.05 + i * 0.065, pan: (i % 2 === 0 ? -0.35 : 0.35), bright: 1.5, reverb: 0.52 });
        }
        this.playSubPunch(96, 26, 0.82, 0.48, 0.08, 0.4);
        this.playCrackle(4800, 1.6, 0.48, 0.26, { delay: 0.08, rate: 1.45 });
        break;

      case 'Thunderstorm Monolith':
        // Charging static hum -> colossal thunderclap crack -> rolling monolith echo
        this.playNoise('highpass', 3600, 620, 1.5, 0.22, 0.48, { color: 'white', attack: 0.001, reverb: 0.36 });
        this.playCrackle(4400, 1.1, 0.58, 0.42, { rate: 1.55, reverb: 0.42 });
        this.playSubPunch(172, 24, 0.88, 0.62, 0.02, 0.36);
        this.playNoise('lowpass', 720, 88, 0.9, 1.38, 0.46, { color: 'brown', delay: 0.1, reverb: 0.52 });
        this.playMetallicRing(220, 0.82, 0.16, { delay: 0.04, bright: 1.1, reverb: 0.5 });
        break;

      case 'Solar Cataclysm':
        // Golden corona swell -> blinding supernova blast -> shimmering solar wind tail
        this.playBrassSwell(146.83, 1.15, 0.36, { attack: 0.05, glideTo: 220, reverb: 0.54 });
        this.playSubPunch(160, 26, 0.86, 0.58, 0.04, 0.36);
        this.playNoise('highpass', 2400, 6600, 0.85, 0.92, 0.24, { color: 'shimmer', delay: 0.04 });
        this.playCrackle(3600, 1.3, 0.62, 0.26, { delay: 0.06 });
        break;

      case 'Maelstrom Calamity':
        // Whipping hurricane tear -> crashing tsunami wall -> deep undertow
        this.playWhoosh(260, 3200, 1.05, 0.48, { pan0: -0.65, pan1: 0.65, q: 1.5, reverb: 0.46 });
        this.playNoise('lowpass', 880, 120, 1.1, 1.1, 0.44, { color: 'brown', delay: 0.08, reverb: 0.48 });
        this.playNoise('bandpass', 1200, 2800, 2.0, 0.78, 0.3, { color: 'pink', delay: 0.14, reverb: 0.44 });
        this.playSubPunch(108, 26, 0.86, 0.52, 0.06, 0.36);
        break;

      case 'Abyssal Gatekeeper':
        // Obsidian portal gong -> rattling iron chains -> colossal gate slam
        this.playMetallicRing(130.81, 1.35, 0.26, { bright: 0.9, reverb: 0.6 });
        for (let i = 0; i < 4; i++) {
          this.playMetallicRing(310 + i * 95, 0.28, 0.13, { delay: 0.08 + i * 0.065, pan: (i % 2 === 0 ? -0.35 : 0.35), bright: 1.35 });
        }
        this.playSubPunch(98, 22, 0.95, 0.58, 0.22, 0.38);
        break;

      case 'Chrono Collapse':
        // Accelerating clock ticks -> time-stop pitch dive -> inverted glass-boom snap
        for (let i = 0; i < 5; i++) {
          const delay = i === 0 ? 0 : [0.0, 0.11, 0.2, 0.27, 0.32][i];
          this.playMetallicRing(1240 + i * 90, 0.1, 0.14, { delay, pan: (i % 2 === 0 ? -0.25 : 0.25), bright: 1.4, reverb: 0.28 });
        }
        this.playFilteredStack('sawtooth', 620, 68, 0.78, 0.26, 3200, 160, { delay: 0.26, q: 2.6, reverb: 0.5 });
        this.playSubPunch(175, 22, 0.76, 0.56, 0.34, 0.38);
        break;

      case 'Magma Colossus':
        // Colossal molten footstep -> volcanic fissure burst -> sizzling magma splash
        this.playSubPunch(92, 22, 0.96, 0.62, 0, 0.36);
        this.playNoise('lowpass', 640, 100, 1.1, 0.95, 0.48, { color: 'brown', reverb: 0.42 });
        this.playCrackle(2100, 1.2, 0.78, 0.36, { delay: 0.06, rate: 0.92 });
        this.playBrassSwell(61.74, 0.88, 0.28, { delay: 0.08, attack: 0.06, reverb: 0.44 });
        break;

      case 'Frostfang Cataclysm':
        // Razor glacier crack -> cascading crystalline fang barrage -> freezing gale tail
        this.playCrackle(4600, 1.4, 0.66, 0.36, { rate: 1.55, reverb: 0.42 });
        for (let i = 0; i < 4; i++) {
          this.playMetallicRing(1318.51 * Math.pow(1.12, i), 0.42, 0.14, { delay: i * 0.06, pan: (i % 2 === 0 ? -0.35 : 0.35), bright: 1.55, reverb: 0.48 });
        }
        this.playWhoosh(3600, 520, 0.82, 0.32, { color: 'shimmer', q: 1.8, reverb: 0.44 });
        this.playSubPunch(165, 34, 0.56, 0.42);
        break;

      case 'Judgment of the Thousand Swords':
        // Golden portal open -> rapid metallic blade shimmer cascade -> unified sword-rain thunder
        this.playChord([329.63, 493.88, 659.25], 0.92, 0.26, { attack: 0.04, reverb: 0.52 });
        for (let i = 0; i < 6; i++) {
          this.playMetallicRing(987.77 + (i % 3) * 260, 0.28, 0.12, { delay: 0.04 + i * 0.045, pan: ((i / 5) * 2 - 1) * 0.55, bright: 1.5, reverb: 0.44 });
        }
        this.playSubPunch(152, 28, 0.68, 0.5, 0.22, 0.34);
        break;

      case 'Bloodmoon Oblivion':
        // Crimson bell harmonic -> blood-wave tearing sweep -> brutal dark crescent slash
        this.playMetallicRing(220, 0.96, 0.22, { bright: 1.15, reverb: 0.54 });
        this.playChord([110, 155.56, 207.65], 0.98, 0.28, { attack: 0.05, filterFreq0: 1900, filterFreq1: 280, reverb: 0.5 });
        this.playWhoosh(3200, 380, 0.52, 0.38, { pan0: -0.55, pan1: 0.55, q: 2.2, reverb: 0.4 });
        this.playSubPunch(128, 24, 0.84, 0.58, 0.04, 0.36);
        break;

      case 'Stormcrown Singularity':
        // Gravitational hum -> electric crown arcs -> thunder-void implosion
        this.playSubPunch(130, 22, 0.92, 0.58, 0, 0.4);
        this.playCrackle(4200, 1.2, 0.72, 0.36, { rate: 1.6, reverb: 0.42 });
        this.playFilteredStack('sawtooth', 196, 52, 0.88, 0.28, 2400, 180, { q: 2.8, reverb: 0.48 });
        this.playMetallicRing(740, 0.72, 0.16, { delay: 0.06, bright: 1.45, reverb: 0.5 });
        break;

      case 'Meteoric':
        // Celestial descent scream -> multi-stage orbital shockwave -> cosmic rumble
        this.playWhoosh(3400, 240, 0.44, 0.42, { pan0: 0.4, pan1: -0.35, q: 2.0, reverb: 0.44 });
        this.playBrassSwell(82.41, 1.25, 0.36, { attack: 0.06, glideTo: 123.47, reverb: 0.56 });
        this.playSubPunch(148, 22, 1.05, 0.62, 0.18, 0.42);
        this.playNoise('highpass', 2200, 5600, 0.9, 0.9, 0.2, { color: 'shimmer', delay: 0.12 });
        this.playCrackle(2800, 1.3, 0.68, 0.3, { delay: 0.2 });
        break;

      default:
        // Lush fallback arcane cast
        this.playSubPunch(165, 52, 0.24, 0.28);
        this.playFilteredStack('sawtooth', 260, 520, 0.28, 0.18, 2200, 420, { reverb: 0.34 });
        this.playWhoosh(900, 2800, 0.26, 0.22, { q: 2.0, reverb: 0.3 });
        break;
    }
  }

  public playRemoteAttack(name: string, pan = 0, scale = 0.72): void {
    const prevPan = this.panBias;
    const prevScale = this.gainScale;
    this.panBias = Math.max(-0.85, Math.min(0.85, pan));
    this.gainScale = Math.max(0.15, Math.min(1, scale));
    try {
      this.playAttack(name);
    } finally {
      this.panBias = prevPan;
      this.gainScale = prevScale;
    }
  }

  public playVoidSlash(idx: number, pan = 0, scale = 1): void {
    if (this.muted) return;
    const prevPan = this.panBias;
    const prevScale = this.gainScale;
    this.panBias = Math.max(-0.85, Math.min(0.85, pan));
    this.gainScale = Math.max(0.15, Math.min(1.2, scale));
    try {
      const side = idx % 2 === 0 ? -1 : 1;
      const pitch = 1 + (idx % 5) * 0.08;
      this.playWhoosh(3600 * pitch, 620, 0.18, 0.34, { pan0: side * 0.5, pan1: -side * 0.5, q: 2.4, color: 'white', reverb: 0.32 });
      this.playMetallicRing(460 * pitch, 0.24, 0.16, { bright: 1.45, pan: side * 0.2, reverb: 0.36 });
      this.playSubPunch(175, 42, 0.16, 0.28, 0, 0.16);
    } finally {
      this.panBias = prevPan;
      this.gainScale = prevScale;
    }
  }

  public playSoulBeamZip(idx: number, pan = 0, scale = 1): void {
    if (this.muted) return;
    const prevPan = this.panBias;
    const prevScale = this.gainScale;
    this.panBias = Math.max(-0.85, Math.min(0.85, pan));
    this.gainScale = Math.max(0.15, Math.min(1.2, scale));
    try {
      const p = 1 + (idx % 4) * 0.1;
      this.playFM(980 * p, 240, 2.2, 1.8, 0.12, 0.2, 0.18, { reverb: 0.36 });
      this.playWhoosh(3200, 900, 0.16, 0.2, { color: 'shimmer', q: 2.8, reverb: 0.32 });
    } finally {
      this.panBias = prevPan;
      this.gainScale = prevScale;
    }
  }

  public playSwordThrow(idx: number, pan = 0, scale = 1): void {
    if (this.muted) return;
    const prevPan = this.panBias;
    const prevScale = this.gainScale;
    this.panBias = Math.max(-0.85, Math.min(0.85, pan));
    this.gainScale = Math.max(0.15, Math.min(1.2, scale));
    try {
      const p = 1 + (idx % 6) * 0.06;
      this.playMetallicRing(740 * p, 0.24, 0.16, { bright: 1.5, reverb: 0.38 });
      this.playWhoosh(2800 * p, 640, 0.18, 0.26, { pan0: -0.35, pan1: 0.35, q: 2.6, color: 'white' });
    } finally {
      this.panBias = prevPan;
      this.gainScale = prevScale;
    }
  }

  public playCleaveFinisher(): void {
    if (this.muted) return;
    this.playSubPunch(165, 22, 0.85, 0.62, 0, 0.36);
    this.playMetallicRing(523.25, 0.92, 0.24, { bright: 1.6, reverb: 0.54 });
    this.playWhoosh(4200, 420, 0.48, 0.44, { pan0: -0.6, pan1: 0.6, q: 2.0, color: 'white', reverb: 0.44 });
    this.playBrassSwell(73.42, 0.82, 0.3, { attack: 0.03, reverb: 0.48 });
    this.playCrackle(3600, 1.4, 0.42, 0.24, { delay: 0.04 });
  }

  public playGateFinisher(): void {
    if (this.muted) return;
    this.playSubPunch(152, 24, 0.88, 0.6, 0, 0.38);
    this.playChord([329.63, 493.88, 659.25, 987.77], 1.15, 0.32, { attack: 0.03, reverb: 0.56 });
    this.playMetallicRing(659.25, 1.05, 0.24, { pan: -0.3, bright: 1.45, reverb: 0.54 });
    this.playMetallicRing(987.77, 0.96, 0.2, { delay: 0.06, pan: 0.3, bright: 1.5, reverb: 0.56 });
    this.playNoise('highpass', 2800, 6600, 0.85, 0.72, 0.18, { color: 'shimmer' });
  }

  public playCountdownTick(go = false): void {
    if (this.muted) return;
    if (go) {
      this.playChord([523.25, 659.25, 783.99, 1046.5], 0.58, 0.28, { attack: 0.015, reverb: 0.48 });
      this.playMetallicRing(1046.5, 0.52, 0.18, { bright: 1.3, reverb: 0.48 });
      this.playSubPunch(180, 56, 0.26, 0.34);
    } else {
      this.playMetallicRing(523.25, 0.18, 0.14, { bright: 1.1, reverb: 0.32 });
      this.playSubPunch(165, 90, 0.09, 0.14);
    }
  }

  public playDragonFire(): void {
    if (this.muted) return;
    this.playSubPunch(145, 42, 0.28, 0.32);
    this.playWhoosh(480, 2400, 0.44, 0.36, { color: 'brown', q: 1.4, reverb: 0.34 });
    this.playCrackle(2900, 1.3, 0.38, 0.26, { reverb: 0.28 });
  }

  public playWaterOrbFire(chargePower = 0.4): void {
    if (this.muted) return;
    const k = Math.max(0.2, Math.min(1.5, chargePower));
    this.playSubPunch(145 + k * 55, 36, 0.24 + k * 0.22, 0.28 + k * 0.22, 0, 0.22);
    this.playFM(340 + k * 140, 880 + k * 240, 1.5, 1.2 + k * 0.6, 0.1, 0.26 + k * 0.14, 0.18 + k * 0.08, { reverb: 0.36 });
    this.playWhoosh(1800, 280, 0.36 + k * 0.22, 0.28 + k * 0.14, { q: 1.4, reverb: 0.36 });
    this.playNoise('lowpass', 880, 180, 0.9, 0.45 + k * 0.28, 0.24 + k * 0.14, { color: 'brown', delay: 0.03, reverb: 0.38 });
  }

  // ==================== HIT & IMPACT SOUNDS ====================

  public playHit(dmg: number, kind: HitKind = 'default'): void {
    if (this.muted) return;

    // Anti-fatigue voice throttle so multi-hits / rapid DoT ticks stay crisp instead of harsh
    const nowMs = Date.now();
    const prevKindMs = this.lastHitMs[kind] ?? 0;
    if (nowMs - prevKindMs < 32 && dmg < 28) return;
    this.lastHitMs[kind] = nowMs;

    // Subtle harmonic streak pitch lift on rapid combos (feels super gratifying!)
    if (nowMs - this.lastAnyHitMs < 650) {
      this.hitStreak = Math.min(8, this.hitStreak + 1);
    } else {
      this.hitStreak = 0;
    }
    this.lastAnyHitMs = nowMs;
    const streakPitch = 1 + this.hitStreak * 0.018;

    const k = Math.max(0.28, Math.min(1.65, (dmg || 10) / 18));
    const isLight = dmg < 14;
    const isHeavy = dmg >= 28;
    const isMassive = dmg >= 45;
    const j = this.jitter(0.05) * streakPitch;

    // Core physical impact punch (scaled sharply by damage tier)
    const punchVol = Math.min(0.56, 0.19 + k * 0.22);
    this.playSubPunch(
      isMassive ? 190 : isHeavy ? 175 : 155,
      isMassive ? 24 : 34,
      isMassive ? 0.56 : isHeavy ? 0.32 : 0.16,
      punchVol,
      0,
      isMassive ? 0.3 : 0.14
    );

    // Massive hit cinematic sweetener (sub boom + wide debris + harmonic ring)
    if (isMassive) {
      this.playBrassSwell(110, 0.58, 0.2, { attack: 0.02, reverb: 0.44 });
      this.playNoise('lowpass', 920, 140, 0.9, 0.52, 0.28, { color: 'brown', reverb: 0.38 });
    }

    switch (kind) {
      case 'fire':
        // Crispy ember slap + searing mid sizzle + warm puff
        this.playNoise('bandpass', 1800 * j, 420, 1.4, 0.2 + k * 0.12, 0.28 * k, { color: 'pink', attack: 0.002, reverb: 0.24 });
        this.playCrackle(3200 * j, 1.2, 0.24 + k * 0.14, 0.26 * k, { reverb: 0.26, rate: 1.3 });
        this.playFilteredStack('sawtooth', 210 * j, 78, 0.16 + k * 0.08, 0.14 * k, 1950, 260, { reverb: 0.2 });
        break;

      case 'ice':
        // Crisp glass-crystal crack + sparkling high shard chimes + frosty hiss
        this.playMetallicRing(1480 * j, 0.26 + k * 0.12, 0.18 * k, { pan: -0.18, bright: 1.55, reverb: 0.38 });
        this.playMetallicRing(2217 * j, 0.2 + k * 0.08, 0.12 * k, { delay: 0.015, pan: 0.2, bright: 1.6, reverb: 0.38 });
        this.playCrackle(5200 * j, 1.6, 0.2 + k * 0.1, 0.22 * k, { rate: 1.5 });
        this.playNoise('highpass', 3800, 6800, 1.1, 0.14 + k * 0.08, 0.16 * k, { color: 'shimmer' });
        break;

      case 'water':
        // Plump hydro slap + bubbling pitch blip + wet splash spray
        this.playFM(380 * j, 920 * j, 1.5, 1.2, 0.12, 0.14 + k * 0.06, 0.16 * k, { reverb: 0.26 });
        this.playNoise('bandpass', 1400 * j, 340, 1.8, 0.2 + k * 0.12, 0.26 * k, { color: 'pink', attack: 0.003, reverb: 0.28 });
        this.playNoise('lowpass', 720, 180, 1.0, 0.22 + k * 0.1, 0.18 * k, { color: 'brown', delay: 0.02 });
        break;

      case 'mud':
        // Thick wet squelch + low dull thud + gritty splatter
        this.playTone('triangle', 220 * j, 62, 0.18 + k * 0.08, 0.22 * k, { filterType: 'lowpass', filterFreq0: 980, filterFreq1: 180, filterQ: 3.4 });
        this.playNoise('bandpass', 780 * j, 190, 3.2, 0.2 + k * 0.1, 0.28 * k, { color: 'pink', attack: 0.004 });
        this.playCrackle(1100, 1.6, 0.16, 0.18 * k, { rate: 0.85 });
        break;

      case 'rock':
        // Heavy boulder crunch + stony click transient + tumbling grit crackle
        this.playNoise('lowpass', 720 * j, 130, 1.2, 0.26 + k * 0.16, 0.36 * k, { color: 'brown', attack: 0.002, reverb: 0.24 });
        this.playCrackle(1250 * j, 1.5, 0.26 + k * 0.14, 0.3 * k, { rate: 0.78, reverb: 0.22 });
        this.playFM(240 * j, 74, 1.8, 2.0, 0.2, 0.18, 0.18 * k, { reverb: 0.2 });
        break;

      case 'lightning':
        // Razor high-voltage snap + electric FM buzz + crisp thunder crack
        this.playNoise('highpass', 3400, 920, 1.6, 0.12 + k * 0.08, 0.3 * k, { color: 'white', attack: 0.001, reverb: 0.26 });
        this.playCrackle(4600 * j, 1.1, 0.22 + k * 0.12, 0.3 * k, { rate: 1.7, reverb: 0.3 });
        this.playFM(1080 * j, 190, 2.6, 4.4, 0.3, 0.16 + k * 0.06, 0.2 * k, { reverb: 0.28 });
        break;

      case 'light':
        // Pure radiant bell ping + golden harmonic shimmer + airy burst
        this.playMetallicRing(784 * j, 0.32 + k * 0.16, 0.18 * k, { bright: 1.35, reverb: 0.44 });
        this.playNoise('highpass', 3200, 6200, 0.9, 0.18 + k * 0.1, 0.16 * k, { color: 'shimmer' });
        break;

      default:
        // Visceral arcane impact snap + warm harmonic crunch
        this.playFM(isHeavy ? 620 * j : 820 * j, 220, 1.85, 2.1, 0.18, isLight ? 0.1 : 0.16 + k * 0.06, 0.16 * k, { reverb: 0.22 });
        this.playNoise('bandpass', 2200 * j, 640, 1.6, 0.12 + k * 0.08, 0.2 * k, { color: 'pink', attack: 0.002, reverb: 0.2 });
        break;
    }
  }

  public playBlock(): void {
    if (this.muted) return;
    // Solid resonant arcane barrier thump + crystalline glass ring
    this.playSubPunch(180, 68, 0.18, 0.32, 0, 0.18);
    this.playMetallicRing(440, 0.34, 0.18, { bright: 1.05, reverb: 0.38 });
    this.playNoise('bandpass', 1800, 920, 2.6, 0.12, 0.18, { color: 'white', attack: 0.002 });
  }

  public playReflect(): void {
    if (this.muted) return;
    // Crisp crystalline parry ping + upward shimmer arpeggio
    this.playMetallicRing(987.77, 0.46, 0.22, { pan: -0.16, bright: 1.5, reverb: 0.46 });
    this.playMetallicRing(1479.98, 0.42, 0.16, { delay: 0.04, pan: 0.16, bright: 1.55, reverb: 0.48 });
    this.playNoise('highpass', 3200, 6400, 1.4, 0.16, 0.16, { color: 'shimmer' });
    this.playSubPunch(220, 88, 0.12, 0.2);
  }

  public playSpellClash(
    intensity = 1,
    reaction: 'power' | 'steam' | 'storm' | 'magma' | 'shatter' | 'eclipse' | 'blade' | 'beam' = 'power'
  ): void {
    if (this.muted) return;
    const k = Math.max(0.65, Math.min(1.65, intensity));

    // Core shockwave punch + wide resonant clash ring
    this.playSubPunch(175, 30, 0.32 * Math.min(1.3, k), 0.42 * k, 0, 0.28);
    this.playMetallicRing(740, 0.36, 0.2 * k, { pan: -0.22, bright: 1.25, reverb: 0.46 });
    this.playMetallicRing(1108.73, 0.34, 0.16 * k, { delay: 0.02, pan: 0.22, bright: 1.35, reverb: 0.46 });

    if (reaction === 'steam') {
      this.playNoise('bandpass', 2600, 920, 1.4, 0.5, 0.34 * k, { color: 'pink', attack: 0.005, reverb: 0.4 });
      this.playNoise('highpass', 3400, 1800, 1.2, 0.38, 0.2 * k, { color: 'shimmer', delay: 0.03 });
    } else if (reaction === 'storm') {
      this.playNoise('highpass', 2600, 780, 1.8, 0.24, 0.34 * k, { color: 'white', attack: 0.002, reverb: 0.36 });
      this.playCrackle(4400, 1.1, 0.32, 0.3 * k, { rate: 1.6 });
      this.playFM(980, 240, 2.4, 4.6, 0.4, 0.2, 0.22 * k, { delay: 0.015, reverb: 0.34 });
    } else if (reaction === 'magma') {
      this.playNoise('lowpass', 880, 150, 1.1, 0.46, 0.36 * k, { color: 'brown', reverb: 0.38 });
      this.playCrackle(2100, 1.3, 0.38, 0.28 * k, { rate: 0.95 });
      this.playFilteredStack('sawtooth', 145, 56, 0.38, 0.22 * k, 1400, 240, { q: 2.2, reverb: 0.34 });
    } else if (reaction === 'shatter') {
      this.playMetallicRing(2489, 0.28, 0.22 * k, { pan: -0.24, bright: 1.6, reverb: 0.44 });
      this.playMetallicRing(3322, 0.24, 0.18 * k, { delay: 0.025, pan: 0.24, bright: 1.6, reverb: 0.44 });
      this.playCrackle(5200, 1.5, 0.28, 0.24 * k, { rate: 1.55 });
    } else if (reaction === 'blade') {
      this.playMetallicRing(1760, 0.38, 0.24 * k, { bright: 1.6, reverb: 0.48 });
      this.playWhoosh(3600, 920, 0.24, 0.26 * k, { color: 'white', q: 2.4 });
    } else if (reaction === 'eclipse' || reaction === 'beam') {
      this.playFilteredStack('sawtooth', 240, 520, 0.36, 0.2 * k, 2400, 480, { q: 2.5, reverb: 0.48 });
      this.playNoise('bandpass', 1900, 620, 1.6, 0.36, 0.26 * k, { color: 'pink', reverb: 0.42 });
    } else {
      this.playWhoosh(1850, 380, 0.32, 0.28 * k, { q: 1.5, reverb: 0.36 });
    }
  }

  public playBeamClashTick(): void {
    if (this.muted) return;
    this.playFM(640 + Math.random() * 220, 980, 2.0, 2.2, 0.16, 0.12, 0.12, { reverb: 0.32 });
    this.playCrackle(3600, 1.5, 0.1, 0.14, { rate: 1.5 });
  }

  public playPlayerHit(): void {
    if (this.muted) return;
    // Visceral armored crunch + deep heartbeat sub thud
    this.playSubPunch(148, 28, 0.34, 0.48, 0, 0.2);
    this.playFilteredStack('sawtooth', 142, 52, 0.24, 0.22, 1180, 180, { q: 2.4, reverb: 0.2 });
    this.playNoise('bandpass', 1200, 260, 1.8, 0.22, 0.3, { color: 'pink', attack: 0.002 });
    this.playCrackle(1600, 1.6, 0.16, 0.2, { rate: 0.9 });
  }

  public playEnemyShoot(): void {
    if (this.muted) return;
    this.playFM(480, 190, 1.8, 1.4, 0.15, 0.16, 0.14, { reverb: 0.24 });
    this.playWhoosh(1600, 420, 0.16, 0.16, { q: 2.2, reverb: 0.2 });
  }

  // ==================== MOVEMENT & UI FANFARES ====================

  public playJump(isDouble: boolean): void {
    if (this.muted) return;
    if (isDouble) {
      this.playWhoosh(620, 2800, 0.22, 0.22, { pan0: -0.25, pan1: 0.25, q: 2.6, reverb: 0.28 });
      this.playTone('sine', 420, 880, 0.18, 0.12, { reverb: 0.28 });
    } else {
      this.playWhoosh(280, 1100, 0.16, 0.16, { q: 1.8, reverb: 0.18 });
      this.playSubPunch(140, 72, 0.1, 0.14, 0, 0.1);
    }
  }

  public playStaffSwitch(): void {
    if (this.muted) return;
    this.playMetallicRing(620, 0.2, 0.12, { bright: 1.2, reverb: 0.28 });
    this.playTone('sine', 380, 560, 0.12, 0.08, { delay: 0.02, reverb: 0.24 });
  }

  public playVictory(): void {
    if (this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playMetallicRing(n, 0.85, 0.16, { delay: i * 0.1, pan: (i - 1.5) * 0.24, bright: 1.2, reverb: 0.52 });
    });
    this.playChord([261.63, 329.63, 392, 523.25], 1.35, 0.26, { delay: 0.34, attack: 0.06, reverb: 0.56 });
  }

  public playTrophyUnlock(): void {
    if (this.muted) return;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, i) => {
      this.playMetallicRing(n, 0.62, 0.14, { delay: i * 0.075, pan: (i - 1.5) * 0.22, bright: 1.35, reverb: 0.5 });
    });
  }

  public playDefeat(): void {
    if (this.muted) return;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.playTone('sawtooth', n, n * 0.96, 0.56, 0.14, {
        delay: i * 0.16,
        attack: 0.04,
        filterType: 'lowpass',
        filterFreq0: 1100,
        filterFreq1: 280,
        reverb: 0.48,
      });
    });
    this.playSubPunch(110, 32, 0.88, 0.38, 0.42, 0.36);
  }

  public playRitualComplete(el: ElementKey): void {
    if (this.muted) return;
    const base: Record<ElementKey, number> = {
      fire: 293.66,
      wind: 329.63,
      water: 261.63,
      earth: 196,
      light: 392,
      dark: 220,
    };
    const r = base[el];
    this.playBrassSwell(r * 0.5, 1.05, 0.26, { attack: 0.07, reverb: 0.52 });
    this.playChord([r, r * 1.25, r * 1.5, r * 2], 1.1, 0.26, { attack: 0.05, reverb: 0.54 });
    this.playMetallicRing(r * 2, 0.95, 0.16, { delay: 0.06, bright: 1.25, reverb: 0.54 });
  }

  public playMasteryUnlock(): void {
    if (this.muted) return;
    const notes = [523.25, 659.25, 783.99, 987.77, 1318.51];
    notes.forEach((n, i) => {
      this.playMetallicRing(n, 0.72, 0.14, { delay: i * 0.07, pan: ((i / 4) * 2 - 1) * 0.35, bright: 1.4, reverb: 0.54 });
    });
  }
}

export const sound = new SoundEngine();
