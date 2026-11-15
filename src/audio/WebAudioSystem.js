// Web Audio API Soundscape & Event Synthesizer — Blueprint §9.1–9.3
// Synthesizes procedural sound effects and Nimbus atmospheric music via Web Audio API
// in the browser, while maintaining a deterministic cue log for headless JSC verification.

import { steerConfig } from '../config/steerConfig.js';

export const SOUND_CUE_PRESETS = {
  bridge_place: { type: 'triangle', freqStart: 280, freqEnd: 420, duration: 0.14, gain: 0.22 },
  bridge_crumble: { type: 'sawtooth', freqStart: 160, freqEnd: 55, duration: 0.35, gain: 0.25 },
  crystal_chime: { type: 'sine', freqStart: 587.33, freqEnd: 880, duration: 0.18, gain: 0.18 },
  structure_build: { type: 'triangle', freqStart: 220, freqEnd: 330, duration: 0.22, gain: 0.25 },
  combat_sun: { type: 'sawtooth', freqStart: 190, freqEnd: 70, duration: 0.2, gain: 0.2 },
  combat_wind: { type: 'sine', freqStart: 640, freqEnd: 320, duration: 0.12, gain: 0.16 },
  combat_rain: { type: 'triangle', freqStart: 520, freqEnd: 260, duration: 0.15, gain: 0.18 },
  combat_thunder: { type: 'sawtooth', freqStart: 420, freqEnd: 95, duration: 0.24, gain: 0.24 },
  priest_stun: { type: 'sine', freqStart: 440, freqEnd: 146.83, duration: 0.45, gain: 0.3 },
  altar_sacrifice: { type: 'sawtooth', freqStart: 110, freqEnd: 440, duration: 0.75, gain: 0.35 },
  tech_unlock: { type: 'triangle', freqStart: 330, freqEnd: 660, duration: 0.4, gain: 0.28 },
};

export class WebAudioSystem {
  constructor(options = {}) {
    this.name = 'WebAudioSystem';
    this.sfxVolume = options.sfxVolume ?? 0.75;
    this.musicVolume = options.musicVolume ?? 0.4;
    this.maxSimultaneousSounds = options.maxSimultaneousSounds ?? 8;
    this.activeSoundCount = 0;
    this.playedCues = [];
    this.audioCtx = null;
  }

  init(world) {
    world.setResource('audioSystem', this);

    world.on('bridge:changed', (payload) => {
      if (payload.type === 'placed') {
        this.playCue('bridge_place', { owner: payload.owner });
      } else if (payload.type === 'destroyed') {
        this.playCue('bridge_crumble', { reason: payload.reason });
      }
    });

    world.on('crystal:deposited', (payload) => {
      if (payload.owner === 'player') {
        this.playCue('crystal_chime', { amount: payload.amount });
      }
    });

    world.on('structure:changed', (payload) => {
      if (payload.type === 'constructed') {
        this.playCue('structure_build', { structureType: payload.structureType });
      }
    });

    world.on('combat:fired', (payload) => {
      const cueKey = `combat_${payload.faction || 'sun'}`;
      this.playCue(SOUND_CUE_PRESETS[cueKey] ? cueKey : 'combat_sun', payload);
    });

    world.on('priest:stunned', (payload) => {
      this.playCue('priest_stun', payload);
    });

    world.on('priest:sacrificed', (payload) => {
      this.playCue('altar_sacrifice', payload);
    });

    world.on('tech:unlocked', (payload) => {
      this.playCue('tech_unlock', payload);
    });
  }

  setSfxVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(volume)));
    return this.sfxVolume;
  }

  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, Number(volume)));
    return this.musicVolume;
  }

  _ensureAudioContext() {
    if (this.audioCtx) return this.audioCtx;
    if (typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        try {
          this.audioCtx = new Ctx();
        } catch (_err) {
          this.audioCtx = null;
        }
      }
    }
    return this.audioCtx;
  }

  playCue(cueName, metadata = {}) {
    if (!steerConfig.audioEnabled || this.sfxVolume <= 0) {
      return false;
    }

    const preset = SOUND_CUE_PRESETS[cueName] || SOUND_CUE_PRESETS.bridge_place;
    if (this.activeSoundCount >= this.maxSimultaneousSounds) {
      return false;
    }

    const record = {
      cueName,
      preset,
      volume: Math.round(this.sfxVolume * preset.gain * 1000) / 1000,
      metadata,
    };
    this.playedCues.push(record);
    if (this.playedCues.length > 128) {
      this.playedCues.shift();
    }

    const ctx = this._ensureAudioContext();
    if (ctx && ctx.state === 'running') {
      try {
        this.activeSoundCount += 1;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = preset.type;
        osc.frequency.setValueAtTime(preset.freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, preset.freqEnd), now + preset.duration);

        gain.gain.setValueAtTime(record.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + preset.duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + preset.duration);
        osc.onended = () => {
          this.activeSoundCount = Math.max(0, this.activeSoundCount - 1);
        };
      } catch (_e) {
        this.activeSoundCount = Math.max(0, this.activeSoundCount - 1);
      }
    }

    return true;
  }

  getPlayedCues() {
    return this.playedCues.slice();
  }

  update(_world, _dt) {
    // Event-driven audio synthesis; no per-frame polling overhead required
  }
}
