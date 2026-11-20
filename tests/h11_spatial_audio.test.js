// Horizon G11 Verification Suite — Spatial Audio (Stereo Pan & Distance Attenuation)
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H11`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H11 ASSERTION FAILED] ${message}`);
  }
}

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    audioEnabled: true,
    sfxVolume: 1.0,
    audioSpatial: true,
  });

  const session = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const { world, assetManager, audioSystem } = session;

  // Attach mock AudioContext with createStereoPanner() to verify Web Audio spatial routing
  const recordedPans = [];
  const mockAudioCtx = {
    state: 'running',
    currentTime: 0,
    destination: { id: 'dest' },
    createGain() {
      return {
        gain: { value: 1, setValueAtTime(v) { this.value = v; } },
        connect() {},
      };
    },
    createStereoPanner() {
      const panner = {
        pan: { value: 0 },
        connect() {
          recordedPans.push(panner.pan.value);
        },
      };
      return panner;
    },
    createBufferSource() {
      return {
        buffer: null,
        playbackRate: { value: 1 },
        onended: null,
        connect() {},
        start() {
          if (typeof this.onended === 'function') this.onended();
        },
      };
    },
  };
  audioSystem.audioCtx = mockAudioCtx;
  audioSystem._ensureAudioContext();
  assetManager.setDecodedAudioBuffer('sfx:bridge_place', { duration: 0.2 });
  assetManager.setDecodedAudioBuffer('sfx:combat_stone', { duration: 0.2 });
  assetManager.setDecodedAudioBuffer('sfx:select_warden', { duration: 0.2 });

  // Center camera on tile (0, 0) in a 1280x720 viewport
  audioSystem.setListenerCamera({ x: 640, y: 360, zoom: 1.0 }, 1280, 720);

  // 1. Center sound -> pan ~ 0, attenuation ~ 1.0
  world.emit('unit:selected', { entityId: 1, unitType: 'warden', owner: 'player', q: 0, r: 0 });
  const centerCue = audioSystem.getPlayedCues().slice(-1)[0];
  assert(
    centerCue.spatialized && Math.abs(centerCue.pan) < 0.05 && centerCue.attenuation > 0.9,
    `[${topology}] Center tile sound should have near-zero pan and high attenuation (pan=${centerCue.pan}, atten=${centerCue.attenuation})`
  );

  // 2. Left sound (-8, 0) -> negative stereo pan (< -0.25)
  world.emit('bridge:changed', { type: 'placed', owner: 'player', coords: [{ q: -8, r: 0 }] });
  const leftCue = audioSystem.getPlayedCues().slice(-1)[0];
  assert(
    leftCue.spatialized && leftCue.pan < -0.25,
    `[${topology}] Sound left of camera must pan left (pan=${leftCue.pan})`
  );

  // 3. Right sound (+8, 0) -> positive stereo pan (> +0.25)
  world.emit('combat:fired', { faction: 'stone', fromQ: 8, fromR: 0, toQ: 8, toR: 0 });
  const rightCue = audioSystem.getPlayedCues().slice(-1)[0];
  assert(
    rightCue.spatialized && rightCue.pan > 0.25,
    `[${topology}] Sound right of camera must pan right (pan=${rightCue.pan})`
  );

  // 4. Distance attenuation: far tile (+18, 0) must be quieter than near tile (+2, 0)
  world.emit('combat:fired', { faction: 'stone', toQ: 2, toR: 0 });
  const nearCue = audioSystem.getPlayedCues().slice(-1)[0];
  world.emit('combat:fired', { faction: 'stone', toQ: 18, toR: 0 });
  const farCue = audioSystem.getPlayedCues().slice(-1)[0];
  assert(
    farCue.attenuation < nearCue.attenuation && farCue.volume < nearCue.volume,
    `[${topology}] Far sound must attenuate below near sound (far=${farCue.attenuation} vs near=${nearCue.attenuation})`
  );

  // 5. Camera shift: panning the camera toward (-8, 0) shifts (-8, 0) from left toward center/right
  audioSystem.setListenerCamera({ x: 1150, y: 360, zoom: 1.0 }, 1280, 720);
  world.emit('bridge:changed', { type: 'placed', owner: 'player', coords: [{ q: -8, r: 0 }] });
  const shiftedCue = audioSystem.getPlayedCues().slice(-1)[0];
  assert(
    shiftedCue.pan > leftCue.pan,
    `[${topology}] Panning camera left must shift (-8,0) stereo pan rightward (${shiftedCue.pan} > ${leftCue.pan})`
  );

  // Verify StereoPannerNode actually received spatial pan values
  assert(
    recordedPans.some((p) => p < -0.2) && recordedPans.some((p) => p > 0.2),
    `[${topology}] StereoPannerNode must receive negative and positive pan values`
  );

  // 6. Disabling steerConfig.audioSpatial resets pan=0 and attenuation=1.0
  updateSteerConfig({ audioSpatial: false });
  world.emit('combat:fired', { faction: 'stone', toQ: 14, toR: 0 });
  const flatCue = audioSystem.getPlayedCues().slice(-1)[0];
  assert(
    flatCue.spatialized === false && flatCue.pan === 0 && flatCue.attenuation === 1.0,
    `[${topology}] audioSpatial=false must bypass panning and attenuation`
  );
}

updateSteerConfig({
  gridTopology: DEFAULT_STEER_CONFIG.gridTopology,
  audioEnabled: DEFAULT_STEER_CONFIG.audioEnabled,
  sfxVolume: DEFAULT_STEER_CONFIG.sfxVolume ?? 0.75,
  audioSpatial: true,
});

if (typeof print === 'function') {
  print('✓ Horizon G11 (H11) Spatial Audio (Stereo Pan & Distance Attenuation) tests passed.');
}
