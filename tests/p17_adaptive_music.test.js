// Gate P17 Verification Suite — Adaptive Procedural Music & Squall Tension Stems
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate P17`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import {
  AdaptiveMusicSystem,
  MUSIC_STATES,
  MUSIC_STATE_PROFILES,
  ASPECT_SCALES,
  midiToHz,
} from '../src/audio/AdaptiveMusicSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[P17 ASSERTION FAILED] ${message}`);
  }
}

function createMockAudioContext() {
  const telemetry = {
    gains: [],
    filters: [],
    oscillators: [],
    startedCount: 0,
    stoppedCount: 0,
  };
  const ctx = {
    state: 'running',
    currentTime: 0,
    destination: { kind: 'destination' },
    telemetry,
    resume() {
      ctx.state = 'running';
      return Promise.resolve();
    },
    createGain() {
      const node = {
        kind: 'gain',
        connectedTo: [],
        gain: {
          value: 1,
          setValueAtTime(v) {
            this.value = v;
          },
          linearRampToValueAtTime(v) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v) {
            this.value = v;
          },
        },
        connect(dest) {
          this.connectedTo.push(dest);
        },
      };
      telemetry.gains.push(node);
      return node;
    },
    createBiquadFilter() {
      const filter = {
        kind: 'biquad',
        type: 'lowpass',
        connectedTo: [],
        frequency: {
          value: 1000,
          setValueAtTime(v) {
            this.value = v;
          },
        },
        connect(dest) {
          this.connectedTo.push(dest);
        },
      };
      telemetry.filters.push(filter);
      return filter;
    },
    createOscillator() {
      const osc = {
        kind: 'oscillator',
        type: 'sine',
        connectedTo: [],
        frequency: {
          value: 440,
          setValueAtTime(v) {
            this.value = v;
          },
        },
        connect(dest) {
          this.connectedTo.push(dest);
        },
        start() {
          telemetry.startedCount += 1;
        },
        stop() {
          telemetry.stoppedCount += 1;
        },
      };
      telemetry.oscillators.push(osc);
      return osc;
    },
  };
  return ctx;
}

assert(
  MUSIC_STATES.length === 3 &&
    MUSIC_STATES[0] === 'calm_build' &&
    MUSIC_STATES[1] === 'siege_combat' &&
    MUSIC_STATES[2] === 'warden_danger',
  'MUSIC_STATES must define calm_build, siege_combat, warden_danger'
);
assert(Math.abs(midiToHz(69) - 440) < 0.01, 'midiToHz(69) must equal 440 Hz');
assert(Object.keys(ASPECT_SCALES).length === 4, 'ASPECT_SCALES must define all 4 Elemental Aspects');

updateSteerConfig({
  audioEnabled: true,
  musicEnabled: true,
  musicVolume: 0.5,
  defaultFaction: 'stone',
});

const mockCtx = createMockAudioContext();
const session = createDriftspireSession({
  scenarioId: 'mission_1_stone_haven',
  aiEnabled: false,
});
const { world, musicSystem, audioSystem } = session;
assert(musicSystem instanceof AdaptiveMusicSystem, 'Session must register AdaptiveMusicSystem');
musicSystem.unlock(mockCtx);

// -------------------------------------------------------------------------
// 1. Calm Bridge-Building Stem State (`calm_build`) & Web Audio Graph Wiring
// -------------------------------------------------------------------------
assert(musicSystem.currentState === 'calm_build', 'Initial music state must be calm_build');
assert(
  mockCtx.telemetry.filters.length === 1 &&
    mockCtx.telemetry.filters[0].frequency.value === MUSIC_STATE_PROFILES.calm_build.filterCutoffHz,
  'Lowpass master filter must initialize to calm_build cutoff (1250 Hz)'
);

// Tick 1.5s in calm state and verify only calm stems (`ambientPad`, `bridgeArp`) fire
for (let i = 0; i < 6; i += 1) {
  world.tick(0.25);
}
const calmNotes = musicSystem.getScheduledNotes();
assert(calmNotes.length >= 4, `Expected procedural notes in calm_build, got ${calmNotes.length}`);
assert(
  calmNotes.some((n) => n.stem === 'ambientPad') &&
    calmNotes.some((n) => n.stem === 'bridgeArp') &&
    !calmNotes.some((n) => n.stem === 'siegePercussion') &&
    !calmNotes.some((n) => n.stem === 'dangerPulse'),
  'calm_build must schedule ambientPad & bridgeArp stems without siegePercussion or dangerPulse'
);
assert(
  mockCtx.telemetry.startedCount === calmNotes.length &&
    mockCtx.telemetry.stoppedCount === calmNotes.length,
  'Every scheduled note must start and envelope-stop a Web Audio OscillatorNode'
);

// -------------------------------------------------------------------------
// 2. Siege Combat Escalation (`siege_combat`) & Smooth Stem Crossfade
// -------------------------------------------------------------------------
let stateChangedEvents = 0;
world.on('music:state_changed', () => {
  stateChangedEvents += 1;
});

world.emit('combat:fired', {
  attackerId: 1,
  targetId: 2,
  owner: 'player',
  faction: 'stone',
  fromQ: -6,
  fromR: 3,
  toQ: -4,
  toR: 2,
});

// Single small dt step: state switches immediately, stem weight crossfades smoothly (not an abrupt jump)
musicSystem.update(world, 0.12);
const midFadeWeights = musicSystem.getStemWeights();
assert(
  musicSystem.currentState === 'siege_combat' && stateChangedEvents >= 1,
  'combat:fired must escalate music state to siege_combat'
);
assert(
  midFadeWeights.siegePercussion > 0.05 && midFadeWeights.siegePercussion < 0.90,
  `Stem crossfade must interpolate smoothly rather than jumping instantaneously (got ${midFadeWeights.siegePercussion})`
);
assert(
  mockCtx.telemetry.filters[0].frequency.value === MUSIC_STATE_PROFILES.siege_combat.filterCutoffHz,
  'Master lowpass filter must open to siege_combat cutoff (2600 Hz)'
);

// Advance 2.2s so siegePercussion converges near target (0.95) and schedules siege notes
for (let i = 0; i < 11; i += 1) {
  musicSystem.update(world, 0.2);
}
assert(
  musicSystem.getStemWeights().siegePercussion >= 0.9,
  `siegePercussion weight must converge >= 0.90 (got ${musicSystem.getStemWeights().siegePercussion})`
);
assert(
  musicSystem.getScheduledNotes().some((n) => n.stem === 'siegePercussion' && n.state === 'siege_combat'),
  'siege_combat must schedule siegePercussion bass ostinato notes'
);

// -------------------------------------------------------------------------
// 3. Warden-Stunned Danger Escalation (`warden_danger`) & Recovery Return
// -------------------------------------------------------------------------
const enemyWarden = world.getComponent(session.enemyWardenId, 'Warden');
enemyWarden.state = 'stunned';
enemyWarden.stunTimer = 12.0;

for (let i = 0; i < 12; i += 1) {
  musicSystem.update(world, 0.2);
}
const dangerState = musicSystem.getState();
assert(
  dangerState.currentState === 'warden_danger' &&
    dangerState.bpm === 126 &&
    dangerState.stemWeights.dangerPulse >= 0.95,
  `Stunned Warden must escalate soundtrack to warden_danger @ 126 BPM (got ${dangerState.currentState}, pulse=${dangerState.stemWeights.dangerPulse})`
);
assert(
  mockCtx.telemetry.filters[0].frequency.value === MUSIC_STATE_PROFILES.warden_danger.filterCutoffHz &&
    musicSystem.getScheduledNotes().some((n) => n.stem === 'dangerPulse' && n.state === 'warden_danger'),
  'warden_danger must open filter to 3400 Hz and schedule urgent dangerPulse notes'
);

// Recover Warden & let combatHeat decay -> returns cleanly to calm_build
enemyWarden.state = 'idle';
enemyWarden.stunTimer = 0;
session.combatSystem.activeProjectiles.length = 0;
for (let i = 0; i < 40; i += 1) {
  musicSystem.update(world, 0.25);
}
assert(
  musicSystem.currentState === 'calm_build' &&
    musicSystem.getStemWeights().dangerPulse < 0.02 &&
    musicSystem.getStemWeights().siegePercussion < 0.02,
  `After Warden recovery & combat cooldown, music must crossfade back to calm_build (state=${musicSystem.currentState})`
);

// -------------------------------------------------------------------------
// 4. Steer Controls (`musicVolume`, `musicEnabled`, Master `audioEnabled`) & Aspect Scales
// -------------------------------------------------------------------------
for (const aspect of ['stone', 'wind', 'rain', 'thunder']) {
  updateSteerConfig({ defaultFaction: aspect });
  musicSystem.update(world, 0.4);
}

// Clamping boundary tests
assert(musicSystem.setMusicVolume(2.4) === 1.0, 'setMusicVolume > 1 must clamp to 1.0');
assert(musicSystem.setMusicVolume(-0.5) === 0.0, 'setMusicVolume < 0 must clamp to 0.0');
assert(musicSystem.setMusicVolume(0.65) === 0.65, 'setMusicVolume(0.65) must set 0.65');
assert(
  Math.abs(musicSystem.masterMusicGain.gain.value - 0.65) < 0.001,
  'masterMusicGain.gain.value must mirror effective musicVolume'
);

// Mute via musicEnabled=false
musicSystem.setMusicEnabled(false);
const oscBeforeMute = mockCtx.telemetry.startedCount;
musicSystem.update(world, 1.0);
assert(
  musicSystem.getEffectiveMusicVolume() === 0 &&
    musicSystem.masterMusicGain.gain.value === 0 &&
    mockCtx.telemetry.startedCount === oscBeforeMute,
  'musicEnabled=false must zero masterMusicGain and halt oscillator scheduling'
);

// Re-enable musicEnabled, then mute master audio via audioSystem.setMuted(true)
musicSystem.setMusicEnabled(true);
audioSystem.setMuted(true);
assert(
  musicSystem.getEffectiveMusicVolume() === 0 && musicSystem.masterMusicGain.gain.value === 0,
  'Master audioSystem.setMuted(true) must also mute AdaptiveMusicSystem'
);
audioSystem.setMuted(false);
assert(musicSystem.getEffectiveMusicVolume() === 0.65, 'Unmuting master audio must restore music volume');

// Zero dt boundary check + clean Web Audio graph teardown & session swap continuity
musicSystem.update(world, 0);
musicSystem.dispose();
audioSystem.dispose();
assert(
  musicSystem.masterMusicGain === null &&
    Object.keys(musicSystem.stemGains).length === 0 &&
    audioSystem.getActiveLoops().length === 0,
  'dispose() must tear down music/SFX Web Audio gain nodes and active loops cleanly'
);

const swappedSession = createDriftspireSession({
  scenarioId: 'mission_2_tempest_crossing',
  aiEnabled: false,
  audioCtx: mockCtx,
});
swappedSession.audioSystem.unlock(swappedSession.assetManager);
swappedSession.world.tick(0.45);
assert(
  swappedSession.musicSystem.audioCtx === mockCtx &&
    swappedSession.musicSystem.getScheduledNotes().length >= 1,
  'Swapped session sharing unlocked AudioContext must schedule AdaptiveMusicSystem notes immediately'
);

updateSteerConfig({ ...DEFAULT_STEER_CONFIG });

if (typeof print === 'function') {
  print('✓ P17 Adaptive Procedural Music & Squall Tension Stems tests passed.');
}
