// Horizon G8 Verification Suite — Audio Foundation (Sample-Based OGG Playback & Master SFX Controls)
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H8`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { SOUND_SAMPLE_MAP } from '../src/audio/WebAudioSystem.js';
import { ASSET_MANIFEST } from '../src/assets/AssetManager.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H8 ASSERTION FAILED] ${message}`);
  }
}

// 1. Verify all mapped audio cues point to distinct OGG sample assets in ASSET_MANIFEST
const mappedAssetIds = new Set();
for (const [cueName, spec] of Object.entries(SOUND_SAMPLE_MAP)) {
  assert(spec.assetId && spec.assetId.startsWith('sfx:'), `Cue "${cueName}" must reference an sfx:* asset`);
  const manifestEntry = ASSET_MANIFEST[spec.assetId];
  assert(manifestEntry, `ASSET_MANIFEST must declare "${spec.assetId}" for cue "${cueName}"`);
  assert(manifestEntry.category === 'audio', `"${spec.assetId}" must have category === 'audio'`);
  assert(manifestEntry.format === 'ogg', `"${spec.assetId}" must have format === 'ogg'`);
  assert(manifestEntry.url.endsWith('.ogg'), `"${spec.assetId}" URL must end with .ogg`);
  assert(!mappedAssetIds.has(spec.assetId), `Cue "${cueName}" must map to a distinct OGG sample (duplicate ${spec.assetId})`);
  mappedAssetIds.add(spec.assetId);
}
assert(mappedAssetIds.size >= 11, `Expected at least 11 distinct OGG audio samples, found ${mappedAssetIds.size}`);

// 2. Verify sample-based AudioBufferSourceNode playback (NO createOscillator path required)
updateSteerConfig({ audioEnabled: true, sfxVolume: 0.8 });

const session = createDriftspireSession({ seed: 1997, aiEnabled: false });
const { world, assetManager, audioSystem } = session;

// Create a mock Web AudioContext that tracks BufferSource calls and forbids createOscillator()
let bufferSourceStarts = 0;
let lastMasterGainValue = null;
const mockAudioCtx = {
  state: 'running',
  currentTime: 0,
  destination: { id: 'mock_destination' },
  createOscillator() {
    throw new Error('Oscillator path must NOT be invoked for Horizon G8 sample-based playback');
  },
  createGain() {
    const node = {
      gain: {
        value: 1,
        setValueAtTime(v) {
          this.value = v;
          if (node._isMaster) lastMasterGainValue = v;
        },
      },
      connectedTo: null,
      connect(dest) {
        this.connectedTo = dest;
        if (dest === mockAudioCtx.destination) {
          node._isMaster = true;
          lastMasterGainValue = this.gain.value;
        }
      },
    };
    return node;
  },
  createBufferSource() {
    return {
      buffer: null,
      playbackRate: { value: 1 },
      onended: null,
      connect() {},
      start() {
        bufferSourceStarts += 1;
        if (typeof this.onended === 'function') this.onended();
      },
    };
  },
};

audioSystem.audioCtx = mockAudioCtx;
audioSystem._ensureAudioContext();

// Pre-populate decoded AudioBuffers in AssetManager for every sample asset
for (const assetId of mappedAssetIds) {
  assetManager.setDecodedAudioBuffer(assetId, { duration: 0.25, assetId });
}

// 3. Emit every core gameplay event and confirm each triggers its distinct OGG sample
world.emit('bridge:changed', { type: 'placed', owner: 'player', coords: [{ q: -4, r: 0 }] });
world.emit('bridge:changed', { type: 'destroyed', reason: 'combat', q: -4, r: 0 });
world.emit('structure:changed', { type: 'constructed', structureType: 'tower', q: -4, r: 0 });
world.emit('crystal:deposited', { owner: 'player', amount: 25 });
world.emit('combat:fired', { faction: 'stone' });
world.emit('combat:fired', { faction: 'wind' });
world.emit('combat:fired', { faction: 'rain' });
world.emit('combat:fired', { faction: 'thunder' });
world.emit('warden:stunned', { owner: 'enemy' });
world.emit('warden:bound', { victorOwner: 'player' });
world.emit('tech:unlocked', { tech: { id: 't1', name: 'Test' } });
world.emit('spell:cast', { spellId: 'stone_quake' });
world.emit('aerial:spawned', { unitType: 'basalt_barge' });

const cues = audioSystem.getPlayedCues();
const playedSampleIds = new Set(cues.map((c) => c.sampleAssetId));

const requiredSamples = [
  'sfx:bridge_place',
  'sfx:bridge_crumble',
  'sfx:structure_build',
  'sfx:shard_chime',
  'sfx:combat_stone',
  'sfx:combat_wind',
  'sfx:combat_rain',
  'sfx:combat_thunder',
  'sfx:warden_stun',
  'sfx:altar_binding',
  'sfx:tech_unlock',
  'sfx:spell_cast',
  'sfx:aerial_launch',
];
for (const reqId of requiredSamples) {
  assert(playedSampleIds.has(reqId), `Expected gameplay event to play OGG sample "${reqId}"`);
}
assert(
  cues.every((c) => c.playbackMode === 'sample_ogg' && c.format === 'ogg' && c.sampleUrl.endsWith('.ogg')),
  'All recorded cues must use sample_ogg playback mode with .ogg URLs'
);
assert(
  bufferSourceStarts >= requiredSamples.length,
  `Expected at least ${requiredSamples.length} AudioBufferSourceNode starts without oscillators, got ${bufferSourceStarts}`
);

// 4. Verify Master SFX Volume scaling and Mute toggle via Steer controls
audioSystem.setSfxVolume(0.4);
assert(Math.abs(lastMasterGainValue - 0.4) < 0.001, `Master SFX GainNode must update to 0.4 (got ${lastMasterGainValue})`);

audioSystem.playCue('bridge_place');
const quietCue = audioSystem.getPlayedCues().slice(-1)[0];
assert(
  Math.abs(quietCue.volume - Math.round(0.4 * SOUND_SAMPLE_MAP.bridge_place.gain * 1000) / 1000) < 0.002,
  `Cue volume should scale with sfxVolume=0.4 (got ${quietCue.volume})`
);

// Mute via audioSystem.setMuted(true) / steerConfig.audioEnabled = false
audioSystem.setMuted(true);
assert(lastMasterGainValue === 0, 'Muting audio must set masterSfxGain to 0');
const mutedOk = audioSystem.playCue('structure_build');
assert(mutedOk === false, 'Muted audioSystem must suppress cue playback');

// Unmute & set volume to 0 -> still suppressed
audioSystem.setMuted(false);
audioSystem.setSfxVolume(0);
assert(audioSystem.playCue('structure_build') === false, 'sfxVolume=0 must suppress cue playback');

// Restore defaults
updateSteerConfig({
  audioEnabled: DEFAULT_STEER_CONFIG.audioEnabled,
  sfxVolume: DEFAULT_STEER_CONFIG.sfxVolume ?? 0.75,
});

if (typeof print === 'function') {
  print('✓ Horizon G8 (H8) Audio Foundation (Sample-Based OGG Playback & Master SFX Controls) tests passed.');
}
