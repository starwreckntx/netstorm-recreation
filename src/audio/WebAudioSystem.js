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
  // Horizon G10 — Unit & Hauler selection, hit, death & idle loops
  select_warden: { assetId: 'sfx:select_warden', gain: 0.72, rateJitter: 0.02 },
  select_hauler: { assetId: 'sfx:select_hauler', gain: 0.68, rateJitter: 0.04 },
  select_basalt_barge: { assetId: 'sfx:select_basalt_barge', gain: 0.76, rateJitter: 0.03 },
  select_kestrel_wing: { assetId: 'sfx:select_kestrel_wing', gain: 0.70, rateJitter: 0.05 },
  select_sleet_drake: { assetId: 'sfx:select_sleet_drake', gain: 0.72, rateJitter: 0.04 },
  select_ion_kite: { assetId: 'sfx:select_ion_kite', gain: 0.74, rateJitter: 0.05 },
  unit_hit_armor: { assetId: 'sfx:unit_hit_armor', gain: 0.62, rateJitter: 0.07 },
  unit_hit_shield: { assetId: 'sfx:unit_hit_shield', gain: 0.65, rateJitter: 0.06 },
  unit_death: { assetId: 'sfx:unit_death', gain: 0.84, rateJitter: 0.04 },
  loop_generator: { assetId: 'sfx:loop_generator', gain: 0.16, loop: true },
  loop_barge: { assetId: 'sfx:loop_barge', gain: 0.18, loop: true },
  loop_hauler: { assetId: 'sfx:loop_hauler', gain: 0.14, loop: true },
  // Horizon G13 — Storm & Lightning Fidelity
  squall_thunder: { assetId: 'sfx:squall_thunder', gain: 0.94, rateJitter: 0.05 },
  squall_funnel_wind: { assetId: 'sfx:squall_funnel_wind', gain: 0.78, rateJitter: 0.06 },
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
    this.grid = options.grid || null;
    this.samplePreloadRequested = false;
    this.activeLoops = new Map(); // loopKey -> { loopKey, assetId, source, gainNode, active }
    this.listenerCamera = {
      x: 640,
      y: 360,
      zoom: 1.0,
      viewportWidth: 1280,
      viewportHeight: 720,
    };
  }

  init(world) {
    world.setResource('audioSystem', this);
    if (!this.assetManager) {
      this.assetManager = world.getResource('assetManager') || null;
    }
    if (!this.grid) {
      this.grid = world.getResource('grid') || null;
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

    world.on('unit:selected', (payload) => {
      if (steerConfig.audioUnitLayers === false) return;
      const uType = (payload && payload.unitType) || 'warden';
      const cueName = SOUND_SAMPLE_MAP[`select_${uType}`] ? `select_${uType}` : 'select_warden';
      this.playCue(cueName, payload);
    });

    world.on('combat:hit', (payload) => {
      if (steerConfig.audioUnitLayers === false) return;
      const cueName = payload && payload.absorbedByShield ? 'unit_hit_shield' : 'unit_hit_armor';
      this.playCue(cueName, payload);
    });

    world.on('combat:destroyed', (payload) => {
      if (steerConfig.audioUnitLayers === false) return;
      this.playCue('unit_death', payload);
    });

    world.on('weather:hazard_spawned', (payload) => {
      if (!payload) return;
      if (payload.kind === 'squall_bolt') {
        this.playCue('squall_thunder', { q: payload.q, r: payload.r, kind: payload.kind });
      } else if (payload.kind === 'sky_funnel') {
        this.playCue('squall_funnel_wind', { q: payload.q, r: payload.r, kind: payload.kind });
      }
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
    if (this.musicSystem && typeof this.musicSystem._syncAudioGraph === 'function') {
      this.musicSystem._syncAudioGraph();
    }
    return !steerConfig.audioEnabled;
  }

  setMusicVolume(volume) {
    const clamped = Math.max(0, Math.min(1, Number(volume)));
    this.musicVolume = clamped;
    steerConfig.musicVolume = clamped;
    if (this.musicSystem && typeof this.musicSystem.setMusicVolume === 'function') {
      this.musicSystem.setMusicVolume(clamped);
    }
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
    if (this.musicSystem && typeof this.musicSystem.unlock === 'function') {
      this.musicSystem.unlock(ctx);
    }
    if (this.assetManager && !this.samplePreloadRequested && typeof this.assetManager.preloadAudioSamples === 'function') {
      this.samplePreloadRequested = true;
      this.assetManager.preloadAudioSamples(ctx);
    }
    return true;
  }

  setListenerCamera(camera, viewportWidth = 1280, viewportHeight = 720) {
    if (!camera) return;
    this.listenerCamera = {
      x: Number(camera.x) || 0,
      y: Number(camera.y) || 0,
      zoom: Number(camera.zoom) || 1.0,
      viewportWidth: Math.max(1, Number(viewportWidth) || 1280),
      viewportHeight: Math.max(1, Number(viewportHeight) || 720),
    };
  }

  /**
   * Computes stereo pan [-1..+1] and distance attenuation [0.12..1.0] for a world tile
   * relative to the active camera viewport center (Horizon G11).
   */
  computeSpatialParams(metadata = {}) {
    if (steerConfig.audioSpatial === false || !this.grid || !metadata) {
      return { pan: 0, attenuation: 1.0, distancePx: 0, spatialized: false };
    }

    let q = metadata.q;
    let r = metadata.r;
    if ((q === undefined || r === undefined) && metadata.toQ !== undefined && metadata.toR !== undefined) {
      q = metadata.toQ;
      r = metadata.toR;
    } else if ((q === undefined || r === undefined) && metadata.fromQ !== undefined && metadata.fromR !== undefined) {
      q = metadata.fromQ;
      r = metadata.fromR;
    } else if ((q === undefined || r === undefined) && Array.isArray(metadata.coords) && metadata.coords.length > 0) {
      q = metadata.coords[0].q;
      r = metadata.coords[0].r;
    }

    if (q === undefined || r === undefined || !Number.isFinite(Number(q)) || !Number.isFinite(Number(r))) {
      return { pan: 0, attenuation: 1.0, distancePx: 0, spatialized: false };
    }

    const cam = this.listenerCamera;
    const scr = this.grid.gridToScreen(Number(q), Number(r), 1, cam);
    const centerX = cam.viewportWidth * 0.5;
    const centerY = cam.viewportHeight * 0.5;
    const dx = scr.x - centerX;
    const dy = scr.y - centerY;

    const panSpan = Math.max(200, cam.viewportWidth * 0.45);
    const rawPan = dx / panSpan;
    const pan = Math.round(Math.max(-1, Math.min(1, rawPan)) * 1000) / 1000;

    const distancePx = Math.round(Math.hypot(dx, dy));
    const refDist = Math.max(260, cam.viewportWidth * 0.42);
    const rawAtten = 1 / (1 + Math.pow(distancePx / refDist, 1.35));
    const attenuation = Math.round(Math.max(0.12, Math.min(1.0, rawAtten)) * 1000) / 1000;

    return {
      pan,
      attenuation,
      distancePx,
      spatialized: true,
      q: Number(q),
      r: Number(r),
    };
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

    const spatial = this.computeSpatialParams(metadata);
    const effectiveCueGain = Math.round(masterVol * spec.gain * spatial.attenuation * 1000) / 1000;
    const record = {
      cueName,
      sampleAssetId: spec.assetId,
      sampleUrl: descriptor ? descriptor.url : `assets/audio/${cueName}.ogg`,
      format: descriptor ? descriptor.format : 'ogg',
      playbackMode: 'sample_ogg',
      preset: spec,
      volume: effectiveCueGain,
      pan: spatial.pan,
      attenuation: spatial.attenuation,
      spatialized: spatial.spatialized,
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
        this._playBuffer(ctx, buffer, spec, spatial);
      } else if (this.assetManager && typeof this.assetManager.loadAudioSample === 'function') {
        // Trigger async OGG load & decode, then play immediately once decoded
        this.assetManager.loadAudioSample(spec.assetId, ctx).then((decoded) => {
          if (decoded && this.getEffectiveSfxVolume() > 0) {
            this._playBuffer(ctx, decoded, spec, spatial);
          }
        });
      }
    }

    return true;
  }

  _playBuffer(ctx, buffer, spec, spatial = { pan: 0, attenuation: 1.0 }) {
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
        cueGain.gain.value = spec.gain * (spatial ? spatial.attenuation : 1.0);
      }

      src.connect(cueGain);
      const destinationNode = this.masterSfxGain || ctx.destination;
      if (
        spatial &&
        spatial.spatialized &&
        typeof ctx.createStereoPanner === 'function'
      ) {
        const panner = ctx.createStereoPanner();
        if (panner.pan) {
          panner.pan.value = Math.max(-1, Math.min(1, spatial.pan || 0));
        }
        cueGain.connect(panner);
        if (destinationNode) {
          panner.connect(destinationNode);
        }
      } else if (destinationNode) {
        cueGain.connect(destinationNode);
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

  /**
   * Starts a looping ambient/idle OGG sample (generator, barge, hauler) if not already active.
   */
  startLoop(loopKey) {
    const spec = SOUND_SAMPLE_MAP[loopKey];
    if (!spec || !spec.loop) return false;
    if (this.getEffectiveSfxVolume() <= 0 || steerConfig.audioIdleLoops === false) return false;
    if (this.activeLoops.has(loopKey)) return true;

    const entry = {
      loopKey,
      assetId: spec.assetId,
      gain: spec.gain,
      source: null,
      gainNode: null,
      active: true,
    };
    this.activeLoops.set(loopKey, entry);

    const ctx = this._ensureAudioContext();
    if (ctx && ctx.state === 'running' && typeof ctx.createBufferSource === 'function') {
      const buffer = this.assetManager ? this.assetManager.getDecodedAudioBuffer(spec.assetId) : null;
      if (buffer) {
        this._attachLoopSource(ctx, entry, buffer, spec);
      } else if (this.assetManager && typeof this.assetManager.loadAudioSample === 'function') {
        this.assetManager.loadAudioSample(spec.assetId, ctx).then((decoded) => {
          if (decoded && this.activeLoops.has(loopKey) && this.getEffectiveSfxVolume() > 0) {
            this._attachLoopSource(ctx, entry, decoded, spec);
          }
        });
      }
    }
    return true;
  }

  _attachLoopSource(ctx, entry, buffer, spec) {
    if (!entry.active || entry.source) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const g = ctx.createGain();
      if (g.gain) g.gain.value = spec.gain;
      src.connect(g);
      if (this.masterSfxGain) {
        g.connect(this.masterSfxGain);
      } else if (ctx.destination) {
        g.connect(ctx.destination);
      }
      src.start(0);
      entry.source = src;
      entry.gainNode = g;
    } catch (_err) {
      // Ignore audio node errors
    }
  }

  stopLoop(loopKey) {
    const entry = this.activeLoops.get(loopKey);
    if (!entry) return false;
    entry.active = false;
    if (entry.source && typeof entry.source.stop === 'function') {
      try {
        entry.source.stop();
      } catch (_err) {
        // Ignore already-stopped source
      }
    }
    this.activeLoops.delete(loopKey);
    return true;
  }

  stopAllLoops() {
    for (const key of Array.from(this.activeLoops.keys())) {
      this.stopLoop(key);
    }
  }

  dispose() {
    this.stopAllLoops();
    if (this.masterSfxGain && typeof this.masterSfxGain.disconnect === 'function') {
      try {
        this.masterSfxGain.disconnect();
      } catch (_err) {
        // Ignore already-disconnected gain node
      }
    }
    this.masterSfxGain = null;
  }

  getActiveLoops() {
    return Array.from(this.activeLoops.keys());
  }

  /**
   * Synchronizes active idle loops (generator, barge, hauler) with live ECS entities & Steer toggles.
   */
  syncIdleLoops(world) {
    if (!world || this.getEffectiveSfxVolume() <= 0 || steerConfig.audioIdleLoops === false) {
      this.stopAllLoops();
      return;
    }

    const hasGenerator = world.query(['EnergySource']).length > 0;
    const hasBarge = world.query(['AerialUnit']).length > 0;
    const hasHauler = world.query(['ResourceGatherer']).length > 0;

    if (hasGenerator) this.startLoop('loop_generator');
    else this.stopLoop('loop_generator');

    if (hasBarge) this.startLoop('loop_barge');
    else this.stopLoop('loop_barge');

    if (hasHauler) this.startLoop('loop_hauler');
    else this.stopLoop('loop_hauler');
  }

  update(world, _dt) {
    this._syncMasterGain();
    this.syncIdleLoops(world);
  }
}
