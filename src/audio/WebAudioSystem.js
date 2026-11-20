// Web Audio API Sample-Based Soundscape — Horizon G8 Audio Foundation (Design §9.1–9.3)
// Plays decoded OGG audio samples via AssetManager + AudioBufferSourceNode routed through
// a master SFX GainNode controlled by steerConfig.sfxVolume and steerConfig.audioEnabled.
// Maintains a deterministic cue log for headless JavaScriptCore (jsc) verification.

import { steerConfig } from '../config/steerConfig.js';

export const SOUND_SAMPLE_MAP = {
  bridge_place: { assetId: 'sfx:bridge_place', gain: 0.72, rateJitter: 0.04 },
  bridge_crumble: { assetId: 'sfx:bridge_crumble', gain: 0.80, rateJitter: 0.05 },
  crystal_chime: { assetId: 'sfx:shard_chime', gain: 0.62, rateJitter: 0.06 },
  structure_build: { assetId: 'sfx:structure_build', gain: 0.76, rateJitter: 0.03 },
  combat_stone: { assetId: 'sfx:combat_stone', gain: 0.78, rateJitter: 0.05 },
  combat_wind: { assetId: 'sfx:combat_wind', gain: 0.68, rateJitter: 0.06 },
  combat_rain: { assetId: 'sfx:combat_rain', gain: 0.70, rateJitter: 0.05 },
  combat_thunder: { assetId: 'sfx:combat_thunder', gain: 0.82, rateJitter: 0.06 },
  warden_stun: { assetId: 'sfx:warden_stun', gain: 0.86, rateJitter: 0.02 },
  altar_binding: { assetId: 'sfx:altar_binding', gain: 0.92, rateJitter: 0.0 },
  tech_unlock: { assetId: 'sfx:tech_unlock', gain: 0.78, rateJitter: 0.0 },
  spell_cast: { assetId: 'sfx:spell_cast', gain: 0.84, rateJitter: 0.04 },
  aerial_launch: { assetId: 'sfx:aerial_launch', gain: 0.74, rateJitter: 0.04 },
  // Horizon G9 — Progressive bridge stress & multi-layer collapse
  bridge_crack_light: { assetId: 'sfx:bridge_crack_light', gain: 0.50, rateJitter: 0.08 },
  bridge_crack_medium: { assetId: 'sfx:bridge_crack_medium', gain: 0.68, rateJitter: 0.06 },
  bridge_crack_heavy: { assetId: 'sfx:bridge_crack_heavy', gain: 0.85, rateJitter: 0.05 },
  bridge_collapse_snap: { assetId: 'sfx:bridge_collapse_snap', gain: 0.88, rateJitter: 0.04 },
  bridge_collapse_debris: { assetId: 'sfx:bridge_collapse_debris', gain: 0.76, rateJitter: 0.05, delaySec: 0.06 },
  bridge_collapse_impact: { assetId: 'sfx:bridge_collapse_impact', gain: 0.90, rateJitter: 0.03, delaySec: 0.14 },
};

// Backwards-compatible alias for existing introspection/tests
export const SOUND_CUE_PRESETS = SOUND_SAMPLE_MAP;

export class WebAudioSystem {
  constructor(options = {}) {
    this.name = 'WebAudioSystem';
    this.sfxVolume = options.sfxVolume ?? (steerConfig.sfxVolume ?? 0.75);
    this.musicVolume = options.musicVolume ?? 0.4;
    this.maxSimultaneousSounds = options.maxSimultaneousSounds ?? 12;
    this.activeSoundCount = 0;
    this.playedCues = [];
    this.audioCtx = options.audioCtx || null;
    this.masterSfxGain = null;
    this.assetManager = options.assetManager || null;
    this.samplePreloadRequested = false;
  }

  init(world) {
    world.setResource('audioSystem', this);
    if (!this.assetManager) {
      this.assetManager = world.getResource('assetManager') || null;
    }

    world.on('bridge:changed', (payload) => {
      if (payload.type === 'placed') {
        this.playCue('bridge_place', { owner: payload.owner, coords: payload.coords });
      } else if (payload.type === 'destroyed') {
        this.playCue('bridge_crumble', { reason: payload.reason, q: payload.q, r: payload.r });
      }
    });

    world.on('bridge:stress', (payload) => {
      if (steerConfig.audioBridgeStress === false) return;
      const level = payload.stressLevel || 'light';
      const cueName = SOUND_SAMPLE_MAP[`bridge_crack_${level}`]
        ? `bridge_crack_${level}`
        : 'bridge_crack_light';
      this.playCue(cueName, payload);
    });

    world.on('bridge:collapse', (payload) => {
      if (steerConfig.audioBridgeStress === false) return;
      this.playCue('bridge_collapse_snap', { ...payload, layer: 'snap' });
      this.playCue('bridge_collapse_debris', { ...payload, layer: 'debris' });
      this.playCue('bridge_collapse_impact', { ...payload, layer: 'impact' });
    });

    world.on('crystal:deposited', (payload) => {
      if (payload.owner === 'player') {
        this.playCue('crystal_chime', { amount: payload.amount });
      }
    });

    world.on('structure:changed', (payload) => {
      if (payload.type === 'constructed') {
        this.playCue('structure_build', {
          structureType: payload.structureType,
          q: payload.q,
          r: payload.r,
        });
      }
    });

    world.on('combat:fired', (payload) => {
      const cueKey = `combat_${payload.faction || 'stone'}`;
      this.playCue(SOUND_SAMPLE_MAP[cueKey] ? cueKey : 'combat_stone', payload);
    });

    world.on('warden:stunned', (payload) => {
      this.playCue('warden_stun', payload);
    });

    world.on('warden:bound', (payload) => {
      this.playCue('altar_binding', payload);
    });

    world.on('tech:unlocked', (payload) => {
      this.playCue('tech_unlock', payload);
    });

    world.on('spell:cast', (payload) => {
      this.playCue('spell_cast', payload);
    });

    world.on('aerial:spawned', (payload) => {
      this.playCue('aerial_launch', payload);
    });
  }

  getEffectiveSfxVolume() {
    if (!steerConfig.audioEnabled) return 0;
    const cfgVol = steerConfig.sfxVolume !== undefined ? Number(steerConfig.sfxVolume) : this.sfxVolume;
    if (!Number.isFinite(cfgVol)) return this.sfxVolume;
    return Math.max(0, Math.min(1, cfgVol));
  }

  setSfxVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume)));
    this.sfxVolume = clamped;
    steerConfig.sfxVolume = clamped;
    this._syncMasterGain();
    return this.sfxVolume;
  }

  setMuted(muted) {
    steerConfig.audioEnabled = !muted;
    this._syncMasterGain();
    return !steerConfig.audioEnabled;
  }

  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, Number(volume)));
    return this.musicVolume;
  }

  _syncMasterGain() {
    if (this.masterSfxGain && this.masterSfxGain.gain) {
      const vol = this.getEffectiveSfxVolume();
      if (typeof this.masterSfxGain.gain.setValueAtTime === 'function' && this.audioCtx) {
        this.masterSfxGain.gain.setValueAtTime(vol, this.audioCtx.currentTime || 0);
      } else {
        this.masterSfxGain.gain.value = vol;
      }
    }
  }

  _ensureAudioContext() {
    if (!this.audioCtx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        try {
          this.audioCtx = new Ctx();
        } catch (_err) {
          this.audioCtx = null;
        }
      }
    }

    if (this.audioCtx && !this.masterSfxGain && typeof this.audioCtx.createGain === 'function') {
      this.masterSfxGain = this.audioCtx.createGain();
      this._syncMasterGain();
      if (this.audioCtx.destination) {
        this.masterSfxGain.connect(this.audioCtx.destination);
      }
    }

    return this.audioCtx;
  }

  /**
   * Unlocks Web Audio on first user interaction and preloads all OGG samples via AssetManager.
   */
  unlock(assetManager = this.assetManager) {
    if (assetManager) this.assetManager = assetManager;
    const ctx = this._ensureAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }
    this._syncMasterGain();
    if (this.assetManager && !this.samplePreloadRequested && typeof this.assetManager.preloadAudioSamples === 'function') {
      this.samplePreloadRequested = true;
      this.assetManager.preloadAudioSamples(ctx);
    }
    return true;
  }

  playCue(cueName, metadata = {}) {
    const masterVol = this.getEffectiveSfxVolume();
    if (masterVol <= 0) {
      return false;
    }

    const spec = SOUND_SAMPLE_MAP[cueName] || SOUND_SAMPLE_MAP.bridge_place;
    if (this.activeSoundCount >= this.maxSimultaneousSounds) {
      return false;
    }

    const descriptor = this.assetManager
      ? this.assetManager.getAudioSampleDescriptor(spec.assetId)
      : { id: spec.assetId, url: `assets/audio/${cueName}.ogg`, format: 'ogg' };

    const effectiveCueGain = Math.round(masterVol * spec.gain * 1000) / 1000;
    const record = {
      cueName,
      sampleAssetId: spec.assetId,
      sampleUrl: descriptor ? descriptor.url : `assets/audio/${cueName}.ogg`,
      format: descriptor ? descriptor.format : 'ogg',
      playbackMode: 'sample_ogg',
      preset: spec,
      volume: effectiveCueGain,
      metadata,
    };
    this.playedCues.push(record);
    if (this.playedCues.length > 128) {
      this.playedCues.shift();
    }

    const ctx = this._ensureAudioContext();
    if (ctx && ctx.state === 'running' && typeof ctx.createBufferSource === 'function') {
      const buffer = this.assetManager ? this.assetManager.getDecodedAudioBuffer(spec.assetId) : null;
      if (buffer) {
        this._playBuffer(ctx, buffer, spec);
      } else if (this.assetManager && typeof this.assetManager.loadAudioSample === 'function') {
        // Trigger async OGG load & decode, then play immediately once decoded
        this.assetManager.loadAudioSample(spec.assetId, ctx).then((decoded) => {
          if (decoded && this.getEffectiveSfxVolume() > 0) {
            this._playBuffer(ctx, decoded, spec);
          }
        });
      }
    }

    return true;
  }

  _playBuffer(ctx, buffer, spec) {
    if (this.activeSoundCount >= this.maxSimultaneousSounds) return;
    try {
      this.activeSoundCount += 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      if (spec.rateJitter && spec.rateJitter > 0 && src.playbackRate) {
        const jitter = 1 + (Math.random() * 2 - 1) * spec.rateJitter;
        src.playbackRate.value = jitter;
      }

      const cueGain = ctx.createGain();
      if (cueGain.gain) {
        cueGain.gain.value = spec.gain;
      }

      src.connect(cueGain);
      if (this.masterSfxGain) {
        cueGain.connect(this.masterSfxGain);
      } else if (ctx.destination) {
        cueGain.connect(ctx.destination);
      }

      src.onended = () => {
        this.activeSoundCount = Math.max(0, this.activeSoundCount - 1);
      };
      const startAt = (ctx.currentTime || 0) + (spec.delaySec || 0);
      src.start(startAt);
    } catch (_e) {
      this.activeSoundCount = Math.max(0, this.activeSoundCount - 1);
    }
  }

  getPlayedCues() {
    return this.playedCues.slice();
  }

  update(_world, _dt) {
    this._syncMasterGain();
  }
}
