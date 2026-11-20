// Horizon G9 Verification Suite — Bridge Stress & Collapse Audio
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H9`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { constructStructure } from '../src/systems/EnergyManagementSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H9 ASSERTION FAILED] ${message}`);
  }
}

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    audioEnabled: true,
    sfxVolume: 0.8,
    audioBridgeStress: true,
    unconnectedBridgeDecaySeconds: 10.0,
    bridgeStabilizeSeconds: 2.0,
  });

  const session = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const { world, grid, bridgeSystem, audioSystem } = session;

  const stressEvents = [];
  const collapseEvents = [];
  world.on('bridge:stress', (p) => stressEvents.push(p));
  world.on('bridge:collapse', (p) => collapseEvents.push(p));

  const singlePiece = {
    id: 'pad_single',
    name: 'Keystone Link',
    cost: 12,
    offsets: [{ dq: 0, dr: 0 }],
  };

  // 1. Place an unconnected bridge tile off Island 1's eastern rim at (-4, 3)
  const placed = bridgeSystem.placePiece(world, -4, 3, {
    piece: singlePiece,
    owner: 'player',
    instantSolid: true,
  });
  assert(placed.ok, `[${topology}] Should place unconnected bridge tile at (-4, 3)`);

  // Advance time in 0.5s increments across the 10s decay window + crumble
  for (let step = 0; step < 26; step += 1) {
    bridgeSystem.update(world, 0.5);
  }

  // Verify progressive bridge:stress events fired in strict order: light -> medium -> heavy
  const levels = stressEvents.map((e) => e.stressLevel);
  assert(
    levels.length === 3 && levels[0] === 'light' && levels[1] === 'medium' && levels[2] === 'heavy',
    `[${topology}] Expected progressive bridge:stress sequence [light, medium, heavy], got [${levels.join(', ')}]`
  );
  assert(
    stressEvents[0].stabilityPct > stressEvents[1].stabilityPct &&
      stressEvents[1].stabilityPct > stressEvents[2].stabilityPct,
    `[${topology}] stabilityPct must decrease as bridge degrades (${stressEvents.map((e) => e.stabilityPct).join(' -> ')})`
  );

  // Verify bridge:collapse emitted once with all 3 layers (snap, debris, impact)
  assert(collapseEvents.length === 1, `[${topology}] Expected 1 bridge:collapse event, got ${collapseEvents.length}`);
  assert(
    collapseEvents[0].layers.join(',') === 'snap,debris,impact',
    `[${topology}] bridge:collapse must specify snap,debris,impact layers`
  );

  // Verify WebAudioSystem played the 3 progressive cracking samples + 3 collapse layer samples
  const cues = audioSystem.getPlayedCues().map((c) => c.sampleAssetId);
  const idxLight = cues.indexOf('sfx:bridge_crack_light');
  const idxMedium = cues.indexOf('sfx:bridge_crack_medium');
  const idxHeavy = cues.indexOf('sfx:bridge_crack_heavy');
  const idxSnap = cues.indexOf('sfx:bridge_collapse_snap');
  const idxDebris = cues.indexOf('sfx:bridge_collapse_debris');
  const idxImpact = cues.indexOf('sfx:bridge_collapse_impact');

  assert(
    idxLight !== -1 && idxMedium > idxLight && idxHeavy > idxMedium,
    `[${topology}] Progressive cracking OGG samples must play in order (light=${idxLight}, med=${idxMedium}, heavy=${idxHeavy})`
  );
  assert(
    idxSnap > idxHeavy && idxDebris > idxSnap && idxImpact > idxDebris,
    `[${topology}] Collapse layers (snap, debris, impact) must fire after heavy stress (snap=${idxSnap}, debris=${idxDebris}, impact=${idxImpact})`
  );

  // 2. Anchored bridge (Outpost Relay) does NOT emit bridge:stress or decay
  const prevStressCount = stressEvents.length;
  const b2 = bridgeSystem.placePiece(world, -4, 3, {
    piece: singlePiece,
    owner: 'player',
    instantSolid: true,
  });
  assert(b2.ok, `[${topology}] Should re-place bridge tile at (-4, 3)`);
  const opRes = constructStructure(world, grid, -4, 3, 'outpost', { owner: 'player', faction: 'stone', free: true });
  assert(opRes.ok, `[${topology}] Should construct Outpost Relay on (-4, 3)`);
  for (let step = 0; step < 25; step += 1) {
    bridgeSystem.update(world, 0.5);
  }
  assert(
    stressEvents.length === prevStressCount,
    `[${topology}] Outpost-anchored bridge must not emit bridge:stress events`
  );

  // 3. Steer toggle audioBridgeStress=false suppresses stress/collapse audio without muting other cues
  updateSteerConfig({ audioBridgeStress: false });
  const countBeforeDisabled = audioSystem.getPlayedCues().length;
  world.emit('bridge:stress', { entityId: 999, q: 0, r: 0, stressLevel: 'heavy', stabilityPct: 10 });
  world.emit('bridge:collapse', { entityId: 999, q: 0, r: 0, reason: 'decay', layers: ['snap', 'debris', 'impact'] });
  assert(
    audioSystem.getPlayedCues().length === countBeforeDisabled,
    `[${topology}] audioBridgeStress=false must suppress bridge stress & collapse audio`
  );
  assert(
    audioSystem.playCue('structure_build') === true,
    `[${topology}] audioBridgeStress=false must NOT mute unrelated SFX cues`
  );
}

updateSteerConfig({
  gridTopology: DEFAULT_STEER_CONFIG.gridTopology,
  audioEnabled: DEFAULT_STEER_CONFIG.audioEnabled,
  sfxVolume: DEFAULT_STEER_CONFIG.sfxVolume ?? 0.75,
  audioBridgeStress: true,
  unconnectedBridgeDecaySeconds: DEFAULT_STEER_CONFIG.unconnectedBridgeDecaySeconds,
  bridgeStabilizeSeconds: DEFAULT_STEER_CONFIG.bridgeStabilizeSeconds,
});

if (typeof print === 'function') {
  print('✓ Horizon G9 (H9) Bridge Stress & Collapse Audio tests passed.');
}
