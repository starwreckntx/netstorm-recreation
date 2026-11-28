// Adaptive Procedural Music & Squall Tension Stems — Gate P17 (Design §9.1–9.3)
// Synthesizes a dynamic Web Audio API soundtrack that crossfades smoothly across four
// procedural stems (`ambientPad`, `bridgeArp`, `siegePercussion`, `dangerPulse`) in response
// to live ECS world state:
//   1. `calm_build`    — Peaceful sky-isle bridge-building & shard harvesting
//   2. `siege_combat`  — Active tower volleys, Aspect spells, aerial squadrons & storm hazards
//   3. `warden_danger` — Incapacitated/carried Warden or active Altar Binding ritual

import { steerConfig } from '../config/steerConfig.js';

export const MUSIC_STATES = ['calm_build', 'siege_combat', 'warden_danger'];

export const MUSIC_STATE_PROFILES = {
  calm_build: {
    id: 'calm_build',
    label: 'Calm Sky-Archipelago',
    bpm: 84,
    filterCutoffHz: 1250,
    weights: {
      ambientPad: 1.0,
      bridgeArp: 0.85,
      siegePercussion: 0.0,
      dangerPulse: 0.0,
    },
  },
  siege_combat: {
    id: 'siege_combat',
    label: 'Siege Escalation',
    bpm: 108,
    filterCutoffHz: 2600,
    weights: {
      ambientPad: 0.82,
      bridgeArp: 0.55,
      siegePercussion: 0.95,
      dangerPulse: 0.15,
    },
  },
  warden_danger: {
    id: 'warden_danger',
    label: 'Warden Peril & Binding',
    bpm: 126,
    filterCutoffHz: 3400,
    weights: {
      ambientPad: 0.72,
      bridgeArp: 0.25,
      siegePercussion: 0.90,
      dangerPulse: 1.0,
    },
  },
};

// Modal pitch sets (MIDI note numbers) colored by active Elemental Aspect
export const ASPECT_SCALES = {
  stone: [50, 52, 53, 57, 59, 62, 64, 69],   // D Dorian modal fifths
  wind: [52, 55, 57, 59, 62, 64, 66, 71],    // E airy Dorian/Aeolian
  rain: [48, 50, 55, 57, 60, 62, 67, 72],    // C crystalline suspended fifths
  thunder: [45, 48, 52, 55, 57, 60, 64, 69], // A Aeolian storm minor
};

const ARP_PATTERN = [0, 2, 4, 3, 5, 4, 2, 6];
const BASS_PATTERN = [0, 0, 3, 0, 4, 3, 2, 1];
const DANGER_PATTERN = [7, 6, 7, 4, 7, 5, 7, 3];

export function midiToHz(midiNote) {
  return Math.round(440 * Math.pow(2, (Number(midiNote) - 69) / 12) * 100) / 100;
}

export class AdaptiveMusicSystem {
  constructor(options = {}) {
    this.name = 'AdaptiveMusicSystem';
    this.audioSystem = options.audioSystem || null;
    this.audioCtx = options.audioCtx || null;
    this.musicVolume = options.musicVolume ?? (steerConfig.musicVolume ?? 0.45);
    this.crossfadeRate = options.crossfadeRate ?? 2.6;
    this.combatCooldownSec = options.combatCooldownSec ?? 6.0;

    this.currentState = 'calm_build';
    this.combatHeat = 0;
    this.stepIndex = 0;
    this.stepAccumulator = 0;

    this.currentWeights = {
      ...MUSIC_STATE_PROFILES.calm_build.weights,
    };
    this.targetWeights = {
      ...MUSIC_STATE_PROFILES.calm_build.weights,
    };

    this.masterMusicGain = null;
    this.masterFilter = null;
    this.stemGains = {};
    this.stateHistory = [];
    this.scheduledNotes = [];
  }

  init(world) {
    world.setResource('musicSystem', this);
    if (!this.audioSystem) {
      this.audioSystem = world.getResource('audioSystem') || null;
    }
    if (this.audioSystem) {
      this.audioSystem.musicSystem = this;
    }
    if (world._p17MusicBound) return;
    world._p17MusicBound = true;

    world.on('combat:fired', () => {
      this.raiseCombatHeat(this.combatCooldownSec);
    });

    world.on('combat:hit', () => {
      this.raiseCombatHeat(this.combatCooldownSec);
    });

    world.on('spell:cast', () => {
      this.raiseCombatHeat(this.combatCooldownSec + 2.0);
    });

    world.on('aerial:spawned', () => {
      this.raiseCombatHeat(this.combatCooldownSec + 1.5);
    });

    world.on('weather:hazard_spawned', (payload) => {
      if (payload && (payload.kind === 'sky_funnel' || payload.kind === 'squall_bolt')) {
        this.raiseCombatHeat(this.combatCooldownSec);
      }
    });

    world.on('warden:stunned', () => {
      this.raiseCombatHeat(this.combatCooldownSec + 3.0);
    });
  }

  raiseCombatHeat(seconds = 6.0) {
    this.combatHeat = Math.max(this.combatHeat, Math.max(0, Number(seconds) || 0));
    return this.combatHeat;
  }

  getEffectiveMusicVolume() {
    if (steerConfig.audioEnabled === false || steerConfig.musicEnabled === false) {
      return 0;
    }
    const cfgVol = steerConfig.musicVolume !== undefined ? Number(steerConfig.musicVolume) : this.musicVolume;
    if (!Number.isFinite(cfgVol)) return this.musicVolume;
    return Math.max(0, Math.min(1, cfgVol));
  }

  setMusicVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume)));
    this.musicVolume = clamped;
    steerConfig.musicVolume = clamped;
    this._syncAudioGraph();
    return this.musicVolume;
  }

  setMusicEnabled(enabled) {
    steerConfig.musicEnabled = Boolean(enabled);
    this._syncAudioGraph();
    return steerConfig.musicEnabled;
  }

  attachAudioContext(audioCtx) {
    if (!audioCtx) return false;
    this.audioCtx = audioCtx;
    this._ensureAudioGraph();
    this._syncAudioGraph();
    return true;
  }

  unlock(audioCtx = null) {
    const ctx = audioCtx || this.audioCtx || (this.audioSystem && this.audioSystem.audioCtx) || null;
    if (!ctx) return false;
    this.attachAudioContext(ctx);
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  _ensureAudioGraph() {
    if (!this.audioCtx && this.audioSystem && this.audioSystem.audioCtx) {
      this.audioCtx = this.audioSystem.audioCtx;
    }
    const ctx = this.audioCtx;
    if (!ctx || typeof ctx.createGain !== 'function') return null;

    if (!this.masterMusicGain) {
      this.masterMusicGain = ctx.createGain();
      if (typeof ctx.createBiquadFilter === 'function') {
        this.masterFilter = ctx.createBiquadFilter();
        this.masterFilter.type = 'lowpass';
        if (this.masterFilter.frequency) {
          this.masterFilter.frequency.value = MUSIC_STATE_PROFILES[this.currentState].filterCutoffHz;
        }
        this.masterFilter.connect(this.masterMusicGain);
      }
      if (ctx.destination) {
        this.masterMusicGain.connect(ctx.destination);
      }

      const busTarget = this.masterFilter || this.masterMusicGain;
      for (const stem of ['ambientPad', 'bridgeArp', 'siegePercussion', 'dangerPulse']) {
        const g = ctx.createGain();
        if (g.gain) g.gain.value = this.currentWeights[stem] || 0;
        g.connect(busTarget);
        this.stemGains[stem] = g;
      }
    }

    return ctx;
  }

  _syncAudioGraph() {
    const ctx = this._ensureAudioGraph();
    const vol = this.getEffectiveMusicVolume();
    const profile = MUSIC_STATE_PROFILES[this.currentState] || MUSIC_STATE_PROFILES.calm_build;
    const now = ctx && Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;

    if (this.masterMusicGain && this.masterMusicGain.gain) {
      if (typeof this.masterMusicGain.gain.setValueAtTime === 'function' && ctx) {
        this.masterMusicGain.gain.setValueAtTime(vol, now);
      } else {
        this.masterMusicGain.gain.value = vol;
      }
    }

    if (this.masterFilter && this.masterFilter.frequency) {
      if (typeof this.masterFilter.frequency.setValueAtTime === 'function' && ctx) {
        this.masterFilter.frequency.setValueAtTime(profile.filterCutoffHz, now);
      } else {
        this.masterFilter.frequency.value = profile.filterCutoffHz;
      }
    }

    for (const [stem, gNode] of Object.entries(this.stemGains)) {
      if (gNode && gNode.gain) {
        const w = Math.round((this.currentWeights[stem] || 0) * 1000) / 1000;
        if (typeof gNode.gain.setValueAtTime === 'function' && ctx) {
          gNode.gain.setValueAtTime(w, now);
        } else {
          gNode.gain.value = w;
        }
      }
    }
  }

  /**
   * Evaluates live ECS entities and combat heat to choose the target Squall music state.
   */
  evaluateTargetState(world) {
    if (!world) return 'calm_build';

    // 1. Highest priority: any Warden stunned/carried or any Altar actively binding
    for (const wid of world.query(['Warden'])) {
      const wd = world.getComponent(wid, 'Warden');
      if (wd && (wd.state === 'stunned' || wd.state === 'carried')) {
        return 'warden_danger';
      }
    }
    for (const aid of world.query(['Altar'])) {
      const altar = world.getComponent(aid, 'Altar');
      if (altar && altar.ritualActive) {
        return 'warden_danger';
      }
    }

    // 2. Siege Combat escalation: active combatHeat, in-flight projectiles, aerial siege craft, or Sky Funnels
    if (this.combatHeat > 0) {
      return 'siege_combat';
    }
    const combatSys = world.getResource('combatSystem');
    if (combatSys && combatSys.getActiveProjectiles().length > 0) {
      return 'siege_combat';
    }
    if (world.query(['AerialUnit']).length > 0) {
      return 'siege_combat';
    }
    const weatherSys = world.getResource('weatherSystem');
    if (weatherSys && typeof weatherSys.getActiveHazards === 'function') {
      const hasDangerHazard = weatherSys
        .getActiveHazards()
        .some((h) => h.kind === 'sky_funnel' || h.kind === 'squall_bolt');
      if (hasDangerHazard) {
        return 'siege_combat';
      }
    }

    return 'calm_build';
  }

  _scheduleStemNote(stem, freqHz, durationSec, waveType, baseGain, stepIdx) {
    const vol = this.getEffectiveMusicVolume();
    const weight = this.currentWeights[stem] || 0;
    if (vol <= 0 || weight < 0.08) return false;

    const effectiveGain = Math.round(vol * weight * baseGain * 10000) / 10000;
    const noteRecord = {
      step: stepIdx,
      state: this.currentState,
      stem,
      freqHz,
      waveType,
      durationSec,
      gain: effectiveGain,
    };
    this.scheduledNotes.push(noteRecord);
    if (this.scheduledNotes.length > 96) {
      this.scheduledNotes.shift();
    }

    const ctx = this._ensureAudioGraph();
    if (
      ctx &&
      ctx.state === 'running' &&
      typeof ctx.createOscillator === 'function' &&
      typeof ctx.createGain === 'function'
    ) {
      try {
        const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = waveType;
        if (osc.frequency) {
          if (typeof osc.frequency.setValueAtTime === 'function') {
            osc.frequency.setValueAtTime(freqHz, now);
          } else {
            osc.frequency.value = freqHz;
          }
        }

        const peak = Math.max(0.001, weight * baseGain);
        if (env.gain) {
          if (
            typeof env.gain.setValueAtTime === 'function' &&
            typeof env.gain.linearRampToValueAtTime === 'function' &&
            typeof env.gain.exponentialRampToValueAtTime === 'function'
          ) {
            env.gain.setValueAtTime(0.0001, now);
            env.gain.linearRampToValueAtTime(peak, now + Math.min(0.04, durationSec * 0.25));
            env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
          } else {
            env.gain.value = peak;
          }
        }

        osc.connect(env);
        const targetBus = this.stemGains[stem] || this.masterFilter || this.masterMusicGain || ctx.destination;
        if (targetBus) {
          env.connect(targetBus);
        }
        osc.start(now);
        osc.stop(now + durationSec + 0.01);
      } catch (_err) {
        // Safe fallback in partial audio environments
      }
    }

    return true;
  }

  _triggerStep(stepIdx) {
    const faction = steerConfig.defaultFaction || 'stone';
    const scale = ASPECT_SCALES[faction] || ASPECT_SCALES.stone;

    // 1. Ambient Aether Pad (sustained root/fifth chord every 4 steps)
    if (stepIdx % 4 === 0) {
      const rootMidi = scale[0] - 12;
      const fifthMidi = scale[4] - 12;
      this._scheduleStemNote('ambientPad', midiToHz(rootMidi), 1.35, 'sine', 0.16, stepIdx);
      this._scheduleStemNote('ambientPad', midiToHz(fifthMidi), 1.35, 'triangle', 0.11, stepIdx);
    }

    // 2. Bridgewright Crystalline Arpeggio (every step)
    const arpDegree = ARP_PATTERN[stepIdx % ARP_PATTERN.length];
    const arpMidi = scale[arpDegree % scale.length] + 12;
    this._scheduleStemNote('bridgeArp', midiToHz(arpMidi), 0.26, 'triangle', 0.13, stepIdx);

    // 3. Siege Escalation Bass Ostinato & Pulse (every step when siege weight active)
    const bassDegree = BASS_PATTERN[stepIdx % BASS_PATTERN.length];
    const bassMidi = scale[bassDegree % scale.length] - 12;
    this._scheduleStemNote('siegePercussion', midiToHz(bassMidi), 0.18, 'sawtooth', 0.14, stepIdx);

    // 4. Warden Peril Urgent Heartbeat & High Tension Tremolo
    if (stepIdx % 2 === 0) {
      const lowPulseMidi = scale[0] - 24;
      this._scheduleStemNote('dangerPulse', midiToHz(lowPulseMidi), 0.16, 'sine', 0.22, stepIdx);
    }
    const dangerDegree = DANGER_PATTERN[stepIdx % DANGER_PATTERN.length];
    const dangerMidi = scale[dangerDegree % scale.length] + 12;
    this._scheduleStemNote('dangerPulse', midiToHz(dangerMidi), 0.15, 'sawtooth', 0.12, stepIdx);
  }

  update(world, dt) {
    const safeDt = Math.max(0, Number(dt) || 0);
    if (this.combatHeat > 0) {
      this.combatHeat = Math.max(0, Math.round((this.combatHeat - safeDt) * 1000) / 1000);
    }

    const nextState = this.evaluateTargetState(world);
    if (nextState !== this.currentState) {
      const prevState = this.currentState;
      this.currentState = nextState;
      const record = {
        from: prevState,
        to: nextState,
        tick: world ? world.tickCount : 0,
        time: world ? Number(world.elapsedTime.toFixed(2)) : 0,
      };
      this.stateHistory.push(record);
      if (this.stateHistory.length > 48) {
        this.stateHistory.shift();
      }
      if (world) {
        world.emit('music:state_changed', record);
      }
    }

    const profile = MUSIC_STATE_PROFILES[this.currentState] || MUSIC_STATE_PROFILES.calm_build;
    this.targetWeights = { ...profile.weights };

    // Smooth exponential crossfade across all 4 musical stems
    const alpha = Math.min(1, 1 - Math.exp(-safeDt * this.crossfadeRate));
    for (const stem of Object.keys(this.currentWeights)) {
      const cur = this.currentWeights[stem];
      const tgt = this.targetWeights[stem];
      const blended = cur + (tgt - cur) * alpha;
      this.currentWeights[stem] = Math.abs(tgt - blended) < 0.002
        ? tgt
        : Math.round(blended * 10000) / 10000;
    }

    this._syncAudioGraph();

    // Advance eighth-note procedural sequencer
    const stepsPerSecond = (profile.bpm / 60) * 2;
    this.stepAccumulator += safeDt * stepsPerSecond;
    while (this.stepAccumulator >= 1.0) {
      this.stepAccumulator -= 1.0;
      this._triggerStep(this.stepIndex);
      this.stepIndex += 1;
    }
  }

  getState() {
    const profile = MUSIC_STATE_PROFILES[this.currentState] || MUSIC_STATE_PROFILES.calm_build;
    return {
      currentState: this.currentState,
      label: profile.label,
      bpm: profile.bpm,
      combatHeat: this.combatHeat,
      effectiveVolume: this.getEffectiveMusicVolume(),
      stemWeights: { ...this.currentWeights },
      targetWeights: { ...this.targetWeights },
      stepIndex: this.stepIndex,
    };
  }

  getStemWeights() {
    return { ...this.currentWeights };
  }

  getStateHistory() {
    return this.stateHistory.slice();
  }

  getScheduledNotes() {
    return this.scheduledNotes.slice();
  }

  dispose() {
    for (const gNode of Object.values(this.stemGains)) {
      if (gNode && typeof gNode.disconnect === 'function') {
        try {
          gNode.disconnect();
        } catch (_err) {
          // Ignore already-disconnected stem node
        }
      }
    }
    this.stemGains = {};
    if (this.masterFilter && typeof this.masterFilter.disconnect === 'function') {
      try {
        this.masterFilter.disconnect();
      } catch (_err) {
        // Ignore already-disconnected filter
      }
    }
    this.masterFilter = null;
    if (this.masterMusicGain && typeof this.masterMusicGain.disconnect === 'function') {
      try {
        this.masterMusicGain.disconnect();
      } catch (_err) {
        // Ignore already-disconnected master music gain
      }
    }
    this.masterMusicGain = null;
  }
}
