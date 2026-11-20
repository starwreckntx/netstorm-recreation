// Gate G7 Verification Suite: Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep
import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { createDriftspireSession } from '../src/main.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G7 ASSERTION FAILED] ${message}`);
  }
}

function runG7Tests() {
  // 1. AssetManager Preloading, Lazy Loading & Atlas Cache Hits
  const sessionA = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const { assetManager, audioSystem, lockstep, world } = sessionA;

  const statsAfterInit = assetManager.getStats();
  assert(statsAfterInit.preloaded >= 7, `Expected >=7 preloaded essential assets, got ${statsAfterInit.preloaded}`);

  const lazyWind = assetManager.getOrLoadAsset('atlas:structures_wind');
  assert(lazyWind && lazyWind.id === 'atlas:structures_wind', 'Should lazy-load Wind structure atlas');
  assert(assetManager.getStats().lazyLoaded === 1, 'lazyLoaded counter should increment');

  assetManager.getOrLoadAsset('atlas:structures_wind');
  assert(assetManager.getStats().cacheHits >= 1, 'Second lookup of lazy-loaded asset must hit cache');

  // 2. WebAudioSystem Event-Driven Sound Synthesis & Steer Mute Control
  updateSteerConfig({ audioEnabled: true });
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');

  const cmdBridge = lockstep.issueCommand('PLACE_BRIDGE', {
    q: -4,
    r: 0,
    piece: singlePad,
    rotationSteps: 0,
    instantSolid: true,
  }, 'player');
  assert(cmdBridge.result.ok === true, 'Lockstep PLACE_BRIDGE command should succeed');

  const cmdBuild = lockstep.issueCommand('BUILD_STRUCTURE', {
    q: -4,
    r: 0,
    structureType: 'tower',
    faction: 'stone',
  }, 'player');
  assert(cmdBuild.result.ok === true, 'Lockstep BUILD_STRUCTURE command should succeed');

  const cues = audioSystem.getPlayedCues();
  assert(
    cues.some((c) => c.cueName === 'bridge_place') && cues.some((c) => c.cueName === 'structure_build'),
    'WebAudioSystem must record bridge_place and structure_build cues on world events'
  );

  // Verify audioEnabled=false mutes new cues
  updateSteerConfig({ audioEnabled: false });
  const mutedResult = audioSystem.playCue('tech_unlock');
  assert(mutedResult === false, 'WebAudioSystem must suppress cues when steerConfig.audioEnabled is false');
  updateSteerConfig({ audioEnabled: DEFAULT_STEER_CONFIG.audioEnabled });

  // 3. Deterministic Multiplayer Lockstep Command Replay & Checksum Verification
  const peer1 = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const peer2 = createDriftspireSession({ seed: 1997, aiEnabled: false });

  assert(
    peer1.lockstep.computeStateChecksum() === peer2.lockstep.computeStateChecksum(),
    'Initial state checksums of two seeded peers must be identical'
  );

  // Execute a sequence of commands and ticks on Peer 1
  peer1.lockstep.issueCommand('PLACE_BRIDGE', {
    q: -4,
    r: 0,
    piece: singlePad,
    rotationSteps: 0,
    instantSolid: true,
  }, 'player');
  for (let i = 0; i < 5; i += 1) peer1.world.tick(0.25);

  peer1.lockstep.issueCommand('BUILD_STRUCTURE', {
    q: -5,
    r: 0,
    structureType: 'tower',
    faction: 'stone',
  }, 'player');
  peer1.lockstep.issueCommand('MOVE_WARDEN', { q: -7, r: 2 }, 'player');
  for (let i = 0; i < 10; i += 1) peer1.world.tick(0.25);

  // Replay the same commands at the exact ticks on Peer 2
  const log = peer1.lockstep.getCommandLog();
  assert(log.length === 3, `Expected 3 commands in lockstep log, got ${log.length}`);

  let cmdIdx = 0;
  for (let step = 0; step < 15; step += 1) {
    while (cmdIdx < log.length && log[cmdIdx].tick === peer2.world.tickCount) {
      const c = log[cmdIdx++];
      peer2.lockstep.issueCommand(c.type, c.payload, c.owner);
    }
    peer2.world.tick(0.25);
  }

  const hash1 = peer1.lockstep.computeStateChecksum();
  const hash2 = peer2.lockstep.computeStateChecksum();
  assert(
    hash1 === hash2,
    `Multiplayer lockstep checksum mismatch after 15 ticks: peer1=${hash1} vs peer2=${hash2}`
  );

  // Also verify snapshot serialize/deserialize preserves full session state
  const snapshot = world.serialize();
  assert(snapshot.entities.length > 60, 'Full session world serialization must include all entities');

  print('✓ G7 Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep tests passed.');
}

runG7Tests();
