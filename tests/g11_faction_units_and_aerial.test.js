// Gate G11 Verification Suite — Authentic NetStorm Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate G11`.

import { updateSteerConfig } from '../src/config/steerConfig.js';
import { createNetStormSession } from '../src/main.js';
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
    defaultFaction: 'sun',
    activeScenario: 'mission_1_sun_sanctuary',
    startingStormCrystals: 2400,
    unconnectedBridgeDecaySeconds: 8.0,
    bridgeStabilizeSeconds: 4.0,
  });

  // -------------------------------------------------------------------------
  // 1. Authentic 4-Fury Specialized Offensive Combat Mechanics
  // -------------------------------------------------------------------------
  const combatSession = createNetStormSession({
    scenarioId: 'mission_1_sun_sanctuary',
    aiEnabled: false,
    startingCrystals: 3000,
  });
  const cw = combatSession.world;
  const cg = combatSession.grid;

  // Note: Island 1 in mission_1_sun_sanctuary is centered at (-8, 3) with radius 3,
  // and already has a player Sun Generator at (-6, 3) and Altar at (-8, 2).
  // Free buildable Island 1 tiles within range of the Generator at (-6, 3):
  // (-7, 2), (-5, 3), (-5, 4), (-7, 4), (-8, 4).

  // 1A. Sun Cannon AoE Splash Artillery
  const sunTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'sun',
    free: true,
  });
  assert(sunTower.ok, `[${topology}] Sun Cannon should construct at (-7, 2): ${sunTower.reason}`);

  // Place two adjacent enemy structures at (-7, 3) and (-8, 3) within Sun Cannon range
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
    `[${topology}] Sun Cannon splash artillery should damage both primary and adjacent enemy targets (${hp1After}/${hp1Before}, ${hp2After}/${hp2Before})`
  );

  // Clean up 1A test entities
  cw.destroyEntity(sunTower.entityId);
  cw.destroyEntity(enemyTarget1.entityId);
  cw.destroyEntity(enemyTarget2.entityId);
  cw.getResource('tileIndex').get('-7,2').structureId = null;
  cw.getResource('tileIndex').get('-7,3').structureId = null;
  cw.getResource('tileIndex').get('-8,3').structureId = null;

  // 1B. Wind Crossbow Multi-Bolt Repeater & Anti-Air Multiplier
  const windTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'wind',
    free: true,
  });
  assert(windTower.ok, `[${topology}] Wind Crossbow should construct at (-7, 2)`);
  const windAttack = cw.getComponent(windTower.entityId, 'Attack');
  assert(windAttack.burstCount === 2, `[${topology}] Wind Crossbow should have burstCount === 2`);
  assert(windAttack.antiAirMultiplier > 1.2, `[${topology}] Wind Crossbow should have anti-air bonus multiplier`);

  // Spawn an enemy aerial siege unit within Wind Crossbow range
  const enemyAerial = spawnAerialUnit(cw, cg, 'enemy', 'thunder', 'storm_zephyr', {
    q: -7,
    r: 3,
    ignoreLaunchPad: true,
    free: true,
  });
  assert(enemyAerial.ok, `[${topology}] Enemy aerial unit should spawn for Wind Crossbow anti-air test`);
  const aerialHpBefore = cw.getComponent(enemyAerial.entityId, 'Health').hp;

  combatSession.energySystem.update(cw);
  combatSession.combatSystem.update(cw, 0.2);

  const aerialHpAfter = cw.getComponent(enemyAerial.entityId, 'Health').hp;
  const dealtToAerial = aerialHpBefore - aerialHpAfter;
  assert(
    dealtToAerial > windAttack.damage,
    `[${topology}] Wind Crossbow anti-air + repeater burst should deal amplified damage to aerial targets (dealt ${dealtToAerial} vs base ${windAttack.damage})`
  );
  cw.destroyEntity(windTower.entityId);
  cw.destroyEntity(enemyAerial.entityId);
  cw.getResource('tileIndex').get('-7,2').structureId = null;

  // 1C. Rain Ice Tower Cryo-Beam Slow & Enemy Tower Freeze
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
  assert(rainTower.ok && enemyOffenseTower.ok, `[${topology}] Rain Ice Tower and enemy tower should construct`);

  combatSession.energySystem.update(cw);
  combatSession.combatSystem.update(cw, 0.2);

  const enemyTowerAttack = cw.getComponent(enemyOffenseTower.entityId, 'Attack');
  assert(
    enemyTowerAttack.frozenTimer > 0,
    `[${topology}] Rain Ice Tower should freeze enemy offensive tower (frozenTimer=${enemyTowerAttack.frozenTimer})`
  );
  cw.destroyEntity(rainTower.entityId);
  cw.destroyEntity(enemyOffenseTower.entityId);
  cw.getResource('tileIndex').get('-7,2').structureId = null;
  cw.getResource('tileIndex').get('-7,3').structureId = null;

  // 1D. Thunder Spire 3-Target Chain Lightning
  const thunderTower = constructStructure(cw, cg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'thunder',
    free: true,
  });
  const chainA = constructStructure(cw, cg, -7, 3, 'barricade', { owner: 'enemy', faction: 'sun', free: true });
  const chainB = constructStructure(cw, cg, -8, 3, 'barricade', { owner: 'enemy', faction: 'sun', free: true });
  const chainC = constructStructure(cw, cg, -8, 4, 'barricade', { owner: 'enemy', faction: 'sun', free: true });
  assert(thunderTower.ok && chainA.ok && chainB.ok && chainC.ok, `[${topology}] Thunder Spire and 3 chain targets should construct`);

  let lastFiredPayload = null;
  cw.on('combat:fired', (p) => {
    if (p.attackerId === thunderTower.entityId) {
      lastFiredPayload = p;
    }
  });

  combatSession.energySystem.update(cw);
  combatSession.combatSystem.update(cw, 0.2);

  assert(lastFiredPayload !== null, `[${topology}] Thunder Spire should fire`);
  assert(
    lastFiredPayload.chainHitIds.length >= 2,
    `[${topology}] Thunder Spire chain lightning should jump to multiple nearby enemy targets (jumped to ${lastFiredPayload.chainHitIds.length})`
  );

  // -------------------------------------------------------------------------
  // 2. Outpost Bridge Relays (Stabilizing Unconnected Bridges & Relaying Power)
  // -------------------------------------------------------------------------
  const outpostSession = createNetStormSession({
    scenarioId: 'mission_1_sun_sanctuary',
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
    faction: 'sun',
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
    faction: 'sun',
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
    `[${topology}] AERIAL_UNIT_CATALOG must define all 4 Furies' aerial units (Man O' War, Gargoyle, Frost Wyrm, Storm Zephyr)`
  );
  assert(resolveAerialUnitSpec('sun').id === 'man_o_war', 'Sun faction aerial unit should be Man O\' War');
  assert(resolveAerialUnitSpec('wind').id === 'gargoyle', 'Wind faction aerial unit should be Gargoyle');
  assert(resolveAerialUnitSpec('rain').id === 'frost_wyrm', 'Rain faction aerial unit should be Frost Wyrm');
  assert(resolveAerialUnitSpec('thunder').id === 'storm_zephyr', 'Thunder faction aerial unit should be Storm Zephyr');

  // Spawn a Sun Man O' War via LockstepCommandManager
  const lockstepAerial = outpostSession.lockstep.issueCommand(
    'SPAWN_AERIAL',
    {
      faction: 'sun',
      unitType: 'man_o_war',
      targetQ: 4,
      targetR: -3,
    },
    'player'
  );
  assert(lockstepAerial.result.ok, `[${topology}] Lockstep SPAWN_AERIAL should launch Man O' War from powered base: ${lockstepAerial.result.reason}`);
  const manOWarId = lockstepAerial.result.entityId;
  const manOWarComp = ow.getComponent(manOWarId, 'AerialUnit');
  assert(manOWarComp.unitType === 'man_o_war', `[${topology}] Spawned aerial unit should be man_o_war`);

  // Advance simulation so the Man O' War flies across empty sky void tiles toward (4, -3)
  for (let i = 0; i < 45; i += 1) {
    outpostSession.aerialSystem.update(ow, 0.15);
  }
  const mowPos = ow.getComponent(manOWarId, 'Position');
  assert(
    manOWarComp.flewOverVoid === true,
    `[${topology}] Aerial unit must fly directly over empty sky void tiles without bridges`
  );
  assert(
    og.distance(mowPos.q, mowPos.r, 4, -3) <= 2,
    `[${topology}] Man O' War should reach target coordinates across sky void (at ${mowPos.q},${mowPos.r})`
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

  outpostSession.aerialSystem.assignFlightTarget(ow, manOWarId, 4, -3, enemyBridgeId);
  for (let i = 0; i < 20; i += 1) {
    outpostSession.aerialSystem.update(ow, 0.15);
    outpostSession.combatSystem.update(ow, 0.15);
  }
  const ebHpAfter = ow.hasEntity(enemyBridgeId)
    ? ow.getComponent(enemyBridgeId, 'Health').hp
    : 0;
  assert(
    ebHpAfter < ebHpBefore,
    `[${topology}] Man O' War aerial bombardment should damage enemy bridge segment (${ebHpAfter}/${ebHpBefore})`
  );

  // -------------------------------------------------------------------------
  // 4. Deterministic StateSnapshotManager Save/Restore with Aerial & Outpost
  // -------------------------------------------------------------------------
  const snap = outpostSession.snapshotManager.createSnapshot(`g11_${topology}`);
  const aerialCountBefore = ow.query(['AerialUnit']).length;
  const outpostCountBefore = ow.query(['Outpost']).length;
  assert(aerialCountBefore >= 1 && outpostCountBefore >= 1, `[${topology}] World should contain AerialUnit and Outpost before snapshot`);

  // Mutate world and restore
  ow.destroyEntity(manOWarId);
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
  defaultFaction: 'sun',
});

if (typeof print === 'function') {
  print('✓ G11 Authentic NetStorm Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units tests passed.');
}
