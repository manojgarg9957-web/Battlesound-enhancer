import assert from 'node:assert/strict';
import test from 'node:test';
import { COMBO_RECIPES, type ElementKey, type HitKind } from './types';
import { SoundEngine } from './sound';

function createMockAudioParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
    cancelScheduledValues: () => {},
  };
}

function createMockNode(extra: Record<string, unknown> = {}) {
  return {
    connect: () => {},
    disconnect: () => {},
    ...extra,
  };
}

function installMockAudioContext() {
  const stats = {
    oscsStarted: 0,
    oscsStopped: 0,
    oscTypes: [] as string[],
    targetRamps: 0,
    buffersCreated: 0,
    sourcesStarted: 0,
    sourcesStopped: 0,
    convolvers: 0,
    compressors: 0,
    waveShapers: 0,
    biquadFilters: 0,
    panners: 0,
  };

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {
      stats.targetRamps++;
    },
    cancelScheduledValues: () => {},
  });

  class MockAudioContext {
    sampleRate = 48000;
    currentTime = 1.0;
    state = 'running';
    destination = createMockNode();
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    createGain() {
      return createMockNode({ gain: makeParam(1) });
    }
    createBiquadFilter() {
      stats.biquadFilters++;
      return createMockNode({
        type: 'lowpass',
        frequency: makeParam(1000),
        Q: makeParam(1),
        gain: makeParam(0),
      });
    }
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        start: () => {
          stats.oscsStarted++;
          stats.oscTypes.push(osc.type);
        },
        stop: () => {
          stats.oscsStopped++;
        },
      };
      return createMockNode(osc);
    }
    createBuffer(channels: number, length: number, sampleRate: number) {
      stats.buffersCreated++;
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (ch: number) => data[ch] ?? data[0],
      };
    }
    createBufferSource() {
      return createMockNode({
        buffer: null,
        loop: false,
        playbackRate: createMockAudioParam(1),
        start: () => {
          stats.sourcesStarted++;
        },
        stop: () => {
          stats.sourcesStopped++;
        },
      });
    }
    createConvolver() {
      stats.convolvers++;
      return createMockNode({ buffer: null });
    }
    createWaveShaper() {
      stats.waveShapers++;
      return createMockNode({ curve: null, oversample: 'none' });
    }
    createDynamicsCompressor() {
      stats.compressors++;
      return createMockNode({
        threshold: createMockAudioParam(-24),
        knee: createMockAudioParam(30),
        ratio: createMockAudioParam(12),
        attack: createMockAudioParam(0.003),
        release: createMockAudioParam(0.25),
      });
    }
    createStereoPanner() {
      stats.panners++;
      return createMockNode({ pan: createMockAudioParam(0) });
    }
  }

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { AudioContext: MockAudioContext };
  return {
    stats,
    restore: () => {
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = prevWindow;
    },
  };
}

test('SoundEngine initializes studio master bus, stereo reverb, and 5 noise buffers', () => {
  const mock = installMockAudioContext();
  try {
    const engine = new SoundEngine();
    engine.unlock();
    assert.equal(mock.stats.convolvers, 1, 'should create stereo arena convolver reverb');
    assert.equal(mock.stats.compressors, 2, 'should create glue compressor + safety peak limiter');
    assert.equal(mock.stats.waveShapers, 1, 'should create soft tube saturator');
    assert.ok(mock.stats.biquadFilters >= 5, 'should create HP, shelves, presence dip, and reverb damping filter');
    assert.equal(mock.stats.buffersCreated, 6, 'should build 1 reverb IR + 5 procedural noise buffers');
  } finally {
    mock.restore();
  }
});

test('SoundEngine plays all hold/charge profiles and beam drones with clean stop', () => {
  const mock = installMockAudioContext();
  try {
    const engine = new SoundEngine();
    const chargeSpells = [
      'Inferno Drive',
      'Tectonic Titan',
      'Leviathan Abyss',
      'Water orb',
      'Cleave',
      'Tempest Oblivion',
      'Seraphic Judgment',
      'Meteoric',
      'Fireball',
      undefined,
    ];
    for (const s of chargeSpells) {
      const beforeOsc = mock.stats.oscsStarted;
      const beforeTarget = mock.stats.targetRamps;
      const beforeTypesLen = mock.stats.oscTypes.length;
      engine.startCharge(s);
      assert.ok(mock.stats.oscsStarted > beforeOsc, `charge profile for ${s ?? 'default'} should start oscillators`);
      const usedTypes = mock.stats.oscTypes.slice(beforeTypesLen);
      assert.ok(
        usedTypes.every((t) => t === 'sine' || t === 'triangle'),
        `hold sound for ${s ?? 'default'} should use only smooth sine/triangle oscillators (got ${usedTypes.join(', ')})`
      );
      engine.stopCharge();
      assert.ok(mock.stats.targetRamps > beforeTarget, `hold sound for ${s ?? 'default'} should use smooth exponential target easing`);
    }
    engine.startBeam('radiant');
    engine.stopBeam();
    engine.startBeam('meteoric');
    engine.stopBeam();
    assert.ok(mock.stats.oscsStopped >= mock.stats.oscsStarted - 2, 'all stopped charge/beam oscillators should stop cleanly');
  } finally {
    mock.restore();
  }
});

test('SoundEngine plays every combo recipe attack and all forbidden spells', () => {
  const mock = installMockAudioContext();
  try {
    const engine = new SoundEngine();
    const recipeNames = Array.from(new Set(COMBO_RECIPES.map((r) => r.name)));
    assert.ok(recipeNames.length >= 60, 'expected full recipe list');
    for (const name of recipeNames) {
      const prev = mock.stats.oscsStarted + mock.stats.sourcesStarted;
      engine.playAttack(name);
      const after = mock.stats.oscsStarted + mock.stats.sourcesStarted;
      assert.ok(after > prev, `attack sound "${name}" should trigger synthesis voices`);
    }
    // Remote attack & extra finishers
    engine.playRemoteAttack('Inferno Drive', -0.45, 0.6);
    engine.playRemoteAttack('Tectonic Titan', 0.45, 0.6);
    engine.playVoidSlash(0, -0.2, 0.9);
    engine.playSoulBeamZip(2, 0.2, 0.8);
    engine.playSwordThrow(3, 0.1, 0.9);
    engine.playCleaveFinisher();
    engine.playGateFinisher();
    engine.playDragonFire();
    engine.playWaterOrbFire(0.95);
    engine.playEnemyShoot();
    engine.playCountdownTick(false);
    engine.playCountdownTick(true);
  } finally {
    mock.restore();
  }
});

test('SoundEngine plays all hit kinds, damage tiers, clashes, and respects mute', () => {
  const mock = installMockAudioContext();
  try {
    const engine = new SoundEngine();
    const kinds: HitKind[] = ['default', 'fire', 'ice', 'water', 'mud', 'rock', 'lightning', 'light'];
    const tiers = [6, 18, 34, 58];
    for (const dmg of tiers) {
      for (const kind of kinds) {
        engine.playHit(dmg, kind);
      }
    }
    engine.playBlock();
    engine.playReflect();
    engine.playPlayerHit();
    engine.playBeamClashTick();

    const reactions: Array<'power' | 'steam' | 'storm' | 'magma' | 'shatter' | 'eclipse' | 'blade' | 'beam'> = [
      'power',
      'steam',
      'storm',
      'magma',
      'shatter',
      'eclipse',
      'blade',
      'beam',
    ];
    for (const r of reactions) {
      engine.playSpellClash(1.2, r);
    }

    const els: ElementKey[] = ['fire', 'wind', 'water', 'earth', 'light', 'dark'];
    for (const el of els) {
      engine.playStore(el);
      engine.playRitualComplete(el);
    }

    engine.playClear();
    engine.playFizzle();
    engine.playJump(false);
    engine.playJump(true);
    engine.playStaffSwitch();
    engine.playVictory();
    engine.playTrophyUnlock();
    engine.playDefeat();
    engine.playMasteryUnlock();

    engine.setVolume(0.5);
    engine.setMuted(true);
    const mutedBefore = mock.stats.oscsStarted + mock.stats.sourcesStarted;
    engine.playAttack('Inferno Drive');
    engine.playHit(40, 'fire');
    engine.startCharge('Tectonic Titan');
    assert.equal(mock.stats.oscsStarted + mock.stats.sourcesStarted, mutedBefore, 'muted engine should not spawn voices');
  } finally {
    mock.restore();
  }
});
