// Gate G11 Verification Suite — Elemental Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate G11`.

import { updateSteerConfig } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { constructStructure } from '../src/systems/EnergyManagementSystem.js';
import {
  AERIAL_UNIT_CATALOG,
  resolveAerialUnitSpec,
  spawnAerialUnit,
} from '../src/systems/AerialSiegeSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G11 ASSERTION FAILED] ${message}`);
  }
}

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'stone',
    activeScenario: 'mission_1_stone_haven',
    startingAetherShards: 2400,
    unconnectedBridgeDecaySeconds: 8.0,
    bridgeStabilizeSeconds: 4.0,
  });

  // -------------------------------------------------------------------------
  // 1. 4-Aspect Specialized Offensive Combat Mechanics
  // -------------------------------------------------------------------------
  const combatSession = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 3000,
  });
  const cw = combatSession.world;
  const cg = combatSession.grid;

  // Note: Island 1 in mission_1_stone_haven is centered at (-8, 3) with radius 3,
  // and already has a player Aether Generator at (-6, 3) and Altar at (-8, 2).
  // Free buildable Island 1 tiles within range of the Generator at (-6, 3):
  // (-7, 2), (-5, 3), (-5, 4), (-7, 4), (-8, 4).

  // 1A. Stone Mortar AoE Splash Artillery
  const stoneTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'stone',
    free: true,
  });
  assert(stoneTower.ok, `[${topology}] Stone Mortar should construct at (-7, 2): ${stoneTower.reason}`);

  // Place two adjacent enemy structures at (-7, 3) and (-8, 3) within Stone Mortar range
  const enemyTarget1 = constructStructure(cw, cg, -7, 3, 'barricade', {
    owner: 'enemy',
    faction: 'thunder',
    free: true,
  });
  const enemyTarget2 = constructStructure(cw, cg, -8, 3, 'barricade', {
    owner: 'enemy',
    faction: 'thunder',
    free: true,
  });
  assert(
    enemyTarget1.ok && enemyTarget2.ok,
    `[${topology}] Adjacent enemy targets should construct at (-7,3) & (-8,3)`
  );

  combatSession.energySystem.update(cw);
  const hp1Before = cw.getComponent(enemyTarget1.entityId, 'Health').hp;
  const hp2Before = cw.getComponent(enemyTarget2.entityId, 'Health').hp;

  combatSession.combatSystem.update(cw, 0.2);

  const hp1After = cw.getComponent(enemyTarget1.entityId, 'Health').hp;
  const hp2After = cw.getComponent(enemyTarget2.entityId, 'Health').hp;
  assert(
    hp1After < hp1Before && hp2After < hp2Before,
    `[${topology}] Stone Mortar splash artillery should damage both primary and adjacent enemy targets (${hp1After}/${hp1Before}, ${hp2After}/${hp2Before})`
  );

  // Clean up 1A test entities
  cw.destroyEntity(stoneTower.entityId);
  cw.destroyEntity(enemyTarget1.entityId);
  cw.destroyEntity(enemyTarget2.entityId);
  cw.getResource('tileIndex').get('-7,2').structureId = null;
  cw.getResource('tileIndex').get('-7,3').structureId = null;
  cw.getResource('tileIndex').get('-8,3').structureId = null;

  // 1B. Gale Repeater Multi-Bolt Repeater & Anti-Air Multiplier
  const windTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'wind',
    free: true,
  });
  assert(windTower.ok, `[${topology}] Gale Repeater should construct at (-7, 2)`);
  const windAttack = cw.getComponent(windTower.entityId, 'Attack');
  assert(windAttack.burstCount === 2, `[${topology}] Gale Repeater should have burstCount === 2`);
  assert(windAttack.antiAirMultiplier > 1.2, `[${topology}] Gale Repeater should have anti-air bonus multiplier`);

  // Spawn an enemy aerial siege unit within Gale Repeater range
  const enemyAerial = spawnAerialUnit(cw, cg, 'enemy', 'thunder', 'ion_kite', {
    q: -7,
    r: 3,
    ignoreLaunchPad: true,
    free: true,
  });
  assert(enemyAerial.ok, `[${topology}] Enemy aerial unit should spawn for Gale Repeater anti-air test`);
  const aerialHpBefore = cw.getComponent(enemyAerial.entityId, 'Health').hp;

  combatSession.energySystem.update(cw);
  combatSession.combatSystem.update(cw, 0.2);

  const aerialHpAfter = cw.getComponent(enemyAerial.entityId, 'Health').hp;
  const dealtToAerial = aerialHpBefore - aerialHpAfter;
  assert(
    dealtToAerial > windAttack.damage,
    `[${topology}] Gale Repeater anti-air + repeater burst should deal amplified damage to aerial targets (dealt ${dealtToAerial} vs base ${windAttack.damage})`
  );
  cw.destroyEntity(windTower.entityId);
  cw.destroyEntity(enemyAerial.entityId);
  cw.getResource('tileIndex').get('-7,2').structureId = null;

  // 1C. Hailcaster Cryo-Beam Slow & Enemy Tower Freeze
  const rainTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'rain',
    free: true,
  });
  const enemyOffenseTower = constructStructure(cw, cg, -7, 3, 'tower', {
    owner: 'enemy',
    faction: 'thunder',
    free: true,
  });
  assert(rainTower.ok && enemyOffenseTower.ok, `[${topology}] Hailcaster and enemy tower should construct`);

  combatSession.energySystem.update(cw);
  combatSession.combatSystem.update(cw, 0.2);

  const enemyTowerAttack = cw.getComponent(enemyOffenseTower.entityId, 'Attack');
  assert(
    enemyTowerAttack.frozenTimer > 0,
    `[${topology}] Hailcaster should freeze enemy offensive tower (frozenTimer=${enemyTowerAttack.frozenTimer})`
  );
  cw.destroyEntity(rainTower.entityId);
  cw.destroyEntity(enemyOffenseTower.entityId);
  cw.getResource('tileIndex').get('-7,2').structureId = null;
  cw.getResource('tileIndex').get('-7,3').structureId = null;

  // 1D. Arc Pylon 3-Target Chain Lightning
  const thunderTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'thunder',
    free: true,
  });
  const chainA = constructStructure(cw, cg, -7, 3, 'barricade', { owner: 'enemy', faction: 'stone', free: true });
  const chainB = constructStructure(cw, cg, -8, 3, 'barricade', { owner: 'enemy', faction: 'stone', free: true });
  const chainC = constructStructure(cw, cg, -8, 4, 'barricade', { owner: 'enemy', faction: 'stone', free: true });
  assert(thunderTower.ok && chainA.ok && chainB.ok && chainC.ok, `[${topology}] Arc Pylon and 3 chain targets should construct`);

  let lastFiredPayload = null;
  cw.on('combat:fired', (p) => {
    if (p.attackerId === thunderTower.entityId) {
      lastFiredPayload = p;
    }
  });

  combatSession.energySystem.update(cw);
  combatSession.combatSystem.update(cw, 0.2);

  assert(lastFiredPayload !== null, `[${topology}] Arc Pylon should fire`);
  assert(
    lastFiredPayload.chainHitIds.length >= 2,
    `[${topology}] Arc Pylon chain lightning should jump to multiple nearby enemy targets (jumped to ${lastFiredPayload.chainHitIds.length})`
  );

  // -------------------------------------------------------------------------
  // 2. Outpost Bridge Relays (Stabilizing Unconnected Bridges & Relaying Power)
  // -------------------------------------------------------------------------
  const outpostSession = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 2400,
  });
  const ow = outpostSession.world;
  const og = outpostSession.grid;

  // Place a single unconnected bridge tile anchored to Island 1's eastern rim (-5, 3) at sky tile (-4, 3)
  const singlePiece = {
    id: 'pad_single',
    name: 'Keystone Link',
    cost: 12,
    offsets: [{ dq: 0, dr: 0 }],
  };
  const bridgePlacement = outpostSession.bridgeSystem.placePiece(ow, -4, 3, {
    piece: singlePiece,
    owner: 'player',
    instantSolid: false,
  });
  assert(bridgePlacement.ok, `[${topology}] Bridge piece should place at (-4, 3): ${bridgePlacement.reason}`);
  const bridgeTileId = bridgePlacement.entityIds[0];

  // Without an Outpost Relay, advancing 3 seconds increases decayTimer on the unconnected bridge
  outpostSession.bridgeSystem.update(ow, 3.0);
  const btBeforeOutpost = ow.getComponent(bridgeTileId, 'BridgeTile');
  assert(
    btBeforeOutpost.decayTimer > 0 && !btBeforeOutpost.anchoredByOutpost,
    `[${topology}] Unconnected bridge without Outpost should accumulate decayTimer`
  );

  // Build an Outpost Relay directly on the bridge tile at (-4, 3) (requires no preexisting energy)
  const outpostRes = constructStructure(ow, og, -4, 3, 'outpost', {
    owner: 'player',
    faction: 'stone',
  });
  assert(outpostRes.ok && outpostRes.builtOnBridge, `[${topology}] Outpost Relay should build directly on bridge tile (-4, 3)`);

  const btAfterOutpost = ow.getComponent(bridgeTileId, 'BridgeTile');
  assert(
    btAfterOutpost.anchoredByOutpost && btAfterOutpost.state === 'solid' && btAfterOutpost.decayTimer === 0,
    `[${topology}] Outpost Relay should immediately anchor and solidify its bridge tile and reset decayTimer`
  );

  // Advance well past unconnectedBridgeDecaySeconds (20s) — bridge anchored by Outpost must NOT crumble
  outpostSession.bridgeSystem.update(ow, 20.0);
  assert(
    ow.hasEntity(bridgeTileId) && ow.getComponent(bridgeTileId, 'BridgeTile').state === 'solid',
    `[${topology}] Bridge anchored by Outpost Relay must remain solid and not decay`
  );

  // Verify Outpost power relay: place bridge tiles at (-3, 3) and (-2, 3) (distance 4 from Generator at -6,3, outside Generator radius 3, but within Outpost relayRadius 3)
  const bridge2 = outpostSession.bridgeSystem.placePiece(ow, -3, 3, {
    piece: singlePiece,
    owner: 'player',
    instantSolid: true,
  });
  const bridge3 = outpostSession.bridgeSystem.placePiece(ow, -2, 3, {
    piece: singlePiece,
    owner: 'player',
    instantSolid: true,
  });
  assert(bridge2.ok && bridge3.ok, `[${topology}] Extended bridge segments should place at (-3, 3) and (-2, 3)`);
  const relayedTower = constructStructure(ow, og, -2, 3, 'tower', {
    owner: 'player',
    faction: 'stone',
    free: true,
  });
  assert(relayedTower.ok, `[${topology}] Tower should build on extended bridge (-2, 3)`);
  outpostSession.energySystem.update(ow);
  const relayedConsumer = ow.getComponent(relayedTower.entityId, 'EnergyConsumer');
  assert(
    relayedConsumer.powered === true,
    `[${topology}] Outpost Relay at (-4, 3) should relay Generator (-6, 3) energy to forward bridge tower at (-2, 3)`
  );

  // -------------------------------------------------------------------------
  // 3. Mobile Aerial Siege Units (Direct Sky-Void Flight & Siege Bombardment)
  // -------------------------------------------------------------------------
  assert(
    Object.keys(AERIAL_UNIT_CATALOG).length === 4,
    `[${topology}] AERIAL_UNIT_CATALOG must define all 4 Aspects' aerial units (Basalt Barge, Kestrel Wing, Sleet Drake, Ion Kite)`
  );
  assert(resolveAerialUnitSpec('stone').id === 'basalt_barge', 'Stone faction aerial unit should be Man O\' War');
  assert(resolveAerialUnitSpec('wind').id === 'kestrel_wing', 'Wind faction aerial unit should be Kestrel Wing');
  assert(resolveAerialUnitSpec('rain').id === 'sleet_drake', 'Rain faction aerial unit should be Sleet Drake');
  assert(resolveAerialUnitSpec('thunder').id === 'ion_kite', 'Thunder faction aerial unit should be Ion Kite');

  // Spawn a Stone Basalt Barge via LockstepCommandManager
  const lockstepAerial = outpostSession.lockstep.issueCommand(
    'SPAWN_AERIAL',
    {
      faction: 'stone',
      unitType: 'basalt_barge',
      targetQ: 4,
      targetR: -3,
    },
    'player'
  );
  assert(lockstepAerial.result.ok, `[${topology}] Lockstep SPAWN_AERIAL should launch Basalt Barge from powered base: ${lockstepAerial.result.reason}`);
  const basaltBargeId = lockstepAerial.result.entityId;
  const basaltBargeComp = ow.getComponent(basaltBargeId, 'AerialUnit');
  assert(basaltBargeComp.unitType === 'basalt_barge', `[${topology}] Spawned aerial unit should be basalt_barge`);

  // Advance simulation so the Basalt Barge flies across empty sky void tiles toward (4, -3)
  for (let i = 0; i < 45; i += 1) {
    outpostSession.aerialSystem.update(ow, 0.15);
  }
  const mowPos = ow.getComponent(basaltBargeId, 'Position');
  assert(
    basaltBargeComp.flewOverVoid === true,
    `[${topology}] Aerial unit must fly directly over empty sky void tiles without bridges`
  );
  assert(
    og.distance(mowPos.q, mowPos.r, 4, -3) <= 2,
    `[${topology}] Basalt Barge should reach target coordinates across sky void (at ${mowPos.q},${mowPos.r})`
  );

  // Place an enemy bridge segment off Enemy Island 4's western rim (5, -3) at sky tile (4, -3) and verify aerial bombardment
  const enemyBridge = outpostSession.bridgeSystem.placePiece(ow, 4, -3, {
    piece: singlePiece,
    owner: 'enemy',
    instantSolid: true,
  });
  assert(enemyBridge.ok, `[${topology}] Enemy bridge segment should place at (4, -3): ${enemyBridge.reason}`);
  const enemyBridgeId = enemyBridge.entityIds[0];
  const ebHpBefore = ow.getComponent(enemyBridgeId, 'Health').hp;

  outpostSession.aerialSystem.assignFlightTarget(ow, basaltBargeId, 4, -3, enemyBridgeId);
  for (let i = 0; i < 20; i += 1) {
    outpostSession.aerialSystem.update(ow, 0.15);
    outpostSession.combatSystem.update(ow, 0.15);
  }
  const ebHpAfter = ow.hasEntity(enemyBridgeId)
    ? ow.getComponent(enemyBridgeId, 'Health').hp
    : 0;
  assert(
    ebHpAfter < ebHpBefore,
    `[${topology}] Basalt Barge aerial bombardment should damage enemy bridge segment (${ebHpAfter}/${ebHpBefore})`
  );

  // -------------------------------------------------------------------------
  // 4. Deterministic StateSnapshotManager Save/Restore with Aerial & Outpost
  // -------------------------------------------------------------------------
  const snap = outpostSession.snapshotManager.createSnapshot(`g11_${topology}`);
  const aerialCountBefore = ow.query(['AerialUnit']).length;
  const outpostCountBefore = ow.query(['Outpost']).length;
  assert(aerialCountBefore >= 1 && outpostCountBefore >= 1, `[${topology}] World should contain AerialUnit and Outpost before snapshot`);

  // Mutate world and restore
  ow.destroyEntity(basaltBargeId);
  assert(ow.query(['AerialUnit']).length === 0, `[${topology}] AerialUnit destroyed prior to restore`);

  const restored = outpostSession.snapshotManager.restoreSnapshot(snap.id);
  assert(
    restored.ok && restored.checksumMatch,
    `[${topology}] StateSnapshotManager should deterministically restore AerialUnit & Outpost state (checksum ${restored.checksum} vs ${restored.expectedChecksum})`
  );
  assert(
    ow.query(['AerialUnit']).length === aerialCountBefore && ow.query(['Outpost']).length === outpostCountBefore,
    `[${topology}] Restored world must preserve AerialUnit and Outpost entity counts`
  );
}

updateSteerConfig({
  gridTopology: 'hex-isometric',
  defaultFaction: 'stone',
});

if (typeof print === 'function') {
  print('✓ G11 Elemental Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units tests passed.');
}
