// Horizon G10 Verification Suite — Unit & Hauler Audio (Selection, Hit, Death & Idle Loops)
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H10`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { constructStructure } from '../src/systems/EnergyManagementSystem.js';
import { spawnAerialUnit } from '../src/systems/AerialSiegeSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H10 ASSERTION FAILED] ${message}`);
  }
}

updateSteerConfig({
  audioEnabled: true,
  sfxVolume: 0.75,
  audioUnitLayers: true,
  audioIdleLoops: true,
});

const session = createDriftspireSession({ seed: 1997, aiEnabled: false });
const { world, grid, audioSystem, combatSystem } = session;

// 1. Click/Select acknowledgment plays distinct OGG sample per unit type
const unitTypes = [
  'warden',
  'hauler',
  'basalt_barge',
  'kestrel_wing',
  'sleet_drake',
  'ion_kite',
];

for (const uType of unitTypes) {
  world.emit('unit:selected', { entityId: 100, unitType: uType, owner: 'player', q: -8, r: 3 });
}

const playedAfterSelect = audioSystem.getPlayedCues().map((c) => c.sampleAssetId);
for (const uType of unitTypes) {
  const expectedAsset = `sfx:select_${uType}`;
  assert(
    playedAfterSelect.includes(expectedAsset),
    `Selecting unitType "${uType}" must play distinct OGG sample "${expectedAsset}"`
  );
}

// 2. Combat hit (armor vs shield) and death one-shots
const targetStruct = constructStructure(world, grid, -7, 2, 'barricade', {
  owner: 'enemy',
  faction: 'thunder',
  free: true,
});
assert(targetStruct.ok, 'Should construct enemy test target at (-7, 2)');
const hp = world.getComponent(targetStruct.entityId, 'Health');
hp.shield = 40;
hp.maxShield = 40;

// Shielded hit -> sfx:unit_hit_shield
combatSystem.applyDamage(world, targetStruct.entityId, 20, { owner: 'player' });
const cuesAfterShieldHit = audioSystem.getPlayedCues().map((c) => c.sampleAssetId);
assert(
  cuesAfterShieldHit.includes('sfx:unit_hit_shield'),
  'Hit absorbed by shield must play sfx:unit_hit_shield'
);

// Unshielded armor hit -> sfx:unit_hit_armor
hp.shield = 0;
combatSystem.applyDamage(world, targetStruct.entityId, 30, { owner: 'player' });
const cuesAfterArmorHit = audioSystem.getPlayedCues().map((c) => c.sampleAssetId);
assert(
  cuesAfterArmorHit.includes('sfx:unit_hit_armor'),
  'Unshielded hit must play sfx:unit_hit_armor'
);

// Fatal hit -> sfx:unit_death
combatSystem.applyDamage(world, targetStruct.entityId, 9999, { owner: 'player' });
const cuesAfterDeath = audioSystem.getPlayedCues().map((c) => c.sampleAssetId);
assert(
  cuesAfterDeath.includes('sfx:unit_death'),
  'Destroying a unit/structure must play sfx:unit_death'
);

// 3. Ambient Idle Loops (generator, barge, hauler) lifecycle
audioSystem.syncIdleLoops(world);
let activeLoops = audioSystem.getActiveLoops();
assert(
  activeLoops.includes('loop_generator') && activeLoops.includes('loop_hauler'),
  `Generator and Hauler idle loops must start automatically (active: [${activeLoops.join(', ')}])`
);
assert(
  !activeLoops.includes('loop_barge'),
  'Barge idle loop should not be active before an aerial barge/unit spawns'
);

// Spawn a Basalt Barge -> loop_barge starts
const bargeRes = spawnAerialUnit(world, grid, 'player', 'stone', 'basalt_barge', {
  q: -8,
  r: 3,
  ignoreLaunchPad: true,
  free: true,
});
assert(bargeRes.ok, 'Should spawn Basalt Barge for idle loop test');
audioSystem.syncIdleLoops(world);
activeLoops = audioSystem.getActiveLoops();
assert(
  activeLoops.includes('loop_barge'),
  `Spawning Basalt Barge must activate loop_barge (active: [${activeLoops.join(', ')}])`
);

// Destroy barge -> loop_barge stops while generator & hauler loops remain active
world.destroyEntity(bargeRes.entityId);
audioSystem.syncIdleLoops(world);
activeLoops = audioSystem.getActiveLoops();
assert(
  !activeLoops.includes('loop_barge') && activeLoops.includes('loop_generator'),
  `Destroying all aerial units must stop loop_barge (active: [${activeLoops.join(', ')}])`
);

// Toggle audioIdleLoops=false -> stops all idle loops cleanly
updateSteerConfig({ audioIdleLoops: false });
audioSystem.syncIdleLoops(world);
assert(
  audioSystem.getActiveLoops().length === 0,
  'Disabling audioIdleLoops must stop all active idle loops'
);

// Restore defaults
updateSteerConfig({
  audioEnabled: DEFAULT_STEER_CONFIG.audioEnabled,
  sfxVolume: DEFAULT_STEER_CONFIG.sfxVolume ?? 0.75,
  audioUnitLayers: true,
  audioIdleLoops: true,
});

if (typeof print === 'function') {
  print('✓ Horizon G10 (H10) Unit & Hauler Audio (Selection, Hit, Death & Idle Loops) tests passed.');
}
