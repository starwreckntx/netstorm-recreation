// Gate G10 Verification Suite: Online Multiplayer Room Adapter,
// Elemental Fury Active Spells & Custom Archipelago Map Editor
import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { getStormCrystals } from '../src/systems/ResourceGatheringSystem.js';
import { constructStructure } from '../src/systems/EnergyManagementSystem.js';
import { FURY_SPELL_CATALOG, castFurySpell } from '../src/systems/FurySpellSystem.js';
import { getTileRecord } from '../src/world/IslandGenerator.js';
import { createNetStormSession } from '../src/main.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G10 ASSERTION FAILED] ${message}`);
  }
}

function runG10Tests() {
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');

  // =========================================================================
  // 1. Elemental Fury Active Spells (FurySpellSystem) across Both Topologies
  // =========================================================================
  for (const topology of ['hex-isometric', 'square-isometric']) {
    updateSteerConfig({
      gridTopology: topology,
      defaultFaction: 'sun',
      webglShadersEnabled: true,
    });

    const spellSession = createNetStormSession({
      seed: 1997,
      startingCrystals: 2000,
      aiEnabled: false,
    });
    const { world, grid, furySpellSystem, bridgeSystem, combatSystem, webglPipeline } = spellSession;

    // --- 1A. sun_flare: damages enemy structures/bridges in radius & boosts friendly generators ---
    const enemyBridgeRes = bridgeSystem.placePiece(world, 4, -3, {
      piece: singlePad,
      owner: 'enemy',
      instantSolid: true,
    });
    assert(enemyBridgeRes.ok, `Enemy bridge placement at (4,-3) must succeed in ${topology}`);
    const enemyBridgeId = enemyBridgeRes.entityIds[0];
    const enemyBridgeHpBefore = world.getComponent(enemyBridgeId, 'Health').hp;

    // Build an enemy tower at unoccupied rim tile (5, -3)
    const enemyTowerRes = constructStructure(world, grid, 5, -3, 'tower', {
      owner: 'enemy',
      faction: 'thunder',
      free: true,
    });
    assert(enemyTowerRes.ok, 'Enemy tower construction at (5,-3) must succeed');
    const enemyTowerHpBefore = world.getComponent(enemyTowerRes.entityId, 'Health').hp;

    // Check player generator output before sun_flare
    const playerGenIds = world.query(['EnergySource']).filter(
      (id) => world.getComponent(id, 'EnergySource').owner === 'player'
    );
    assert(playerGenIds.length > 0, 'Player must have at least one starting generator');
    const baseGenOutput = world.getComponent(playerGenIds[0], 'EnergySource').output;

    const sunCast = castFurySpell(world, 'player', 'sun_flare', 5, -3);
    assert(
      sunCast.ok &&
      sunCast.damagedEntityIds.includes(enemyBridgeId) &&
      sunCast.damagedEntityIds.includes(enemyTowerRes.entityId) &&
      sunCast.boostedGeneratorIds.includes(playerGenIds[0]),
      `sun_flare in ${topology} must damage enemy bridge + tower in radius and boost friendly generator`
    );
    assert(
      world.getComponent(enemyBridgeId, 'Health').hp < enemyBridgeHpBefore &&
      world.getComponent(enemyTowerRes.entityId, 'Health').hp < enemyTowerHpBefore,
      'sun_flare must reduce HP of enemy bridge and enemy structure in radius'
    );
    assert(
      world.getComponent(playerGenIds[0], 'EnergySource').output ===
        baseGenOutput + FURY_SPELL_CATALOG.sun_flare.generatorBoostOutput,
      'sun_flare must boost friendly generator output by +3'
    );

    // Cooldown enforcement: immediate recast of sun_flare must be rejected
    const sunRecastBlocked = castFurySpell(world, 'player', 'sun_flare', 5, -3);
    assert(
      sunRecastBlocked.ok === false && sunRecastBlocked.cooldownRemaining > 0,
      'Immediate recast of sun_flare while on cooldown must be rejected'
    );

    // --- 1B. wind_cyclone: slows & pushes enemy units in radius, hastens friendly Golems ---
    const enemyGolemIds = world.query(['Position', 'ResourceGatherer', 'Movement']).filter((id) => {
      const rg = world.getComponent(id, 'ResourceGatherer');
      return rg.owner === 'enemy' && !world.hasComponent(id, 'Priest');
    });
    assert(enemyGolemIds.length > 0, 'Enemy must have a starting Golem');
    const enemyGolemId = enemyGolemIds[0];
    const egPos = world.getComponent(enemyGolemId, 'Position');
    egPos.q = 7;
    egPos.r = -3;
    const egMov = world.getComponent(enemyGolemId, 'Movement');
    const enemyBaseSpeed = egMov.speed;

    const pgMov = world.getComponent(spellSession.playerGolemId, 'Movement');
    const playerBaseSpeed = pgMov.speed;

    const distBeforePush = grid.distance(8, -3, egPos.q, egPos.r);
    const windCast = furySpellSystem.castFurySpell(world, 'player', 'wind_cyclone', 8, -3);
    const distAfterPush = grid.distance(8, -3, egPos.q, egPos.r);
    assert(
      windCast.ok &&
      windCast.slowedUnitIds.includes(enemyGolemId) &&
      windCast.pushedUnitIds.includes(enemyGolemId) &&
      windCast.hastenedUnitIds.includes(spellSession.playerGolemId),
      `wind_cyclone in ${topology} must slow/push enemy Golem and hasten friendly Golem`
    );
    assert(
      egMov.speed < enemyBaseSpeed && pgMov.speed > playerBaseSpeed && distAfterPush > distBeforePush,
      `wind_cyclone in ${topology} must reduce enemy speed, increase player speed, and push enemy outward`
    );

    // --- 1C. rain_blizzard: solidifies friendly cracked bridges & freezes enemy towers ---
    const playerBridgeRes = bridgeSystem.placePiece(world, -4, 3, {
      piece: singlePad,
      owner: 'player',
      instantSolid: false,
    });
    assert(playerBridgeRes.ok, `Player cracked bridge placement at (-4,3) must succeed in ${topology}`);
    const crackedBridgeId = playerBridgeRes.entityIds[0];
    assert(
      world.getComponent(crackedBridgeId, 'BridgeTile').state === 'cracked',
      'Newly placed bridge must start in cracked state'
    );

    const rainCast = furySpellSystem.castFurySpell(world, 'player', 'rain_blizzard', 5, -3);
    assert(
      rainCast.ok &&
      rainCast.solidifiedBridgeIds.includes(crackedBridgeId) &&
      rainCast.frozenTowerIds.includes(enemyTowerRes.entityId),
      `rain_blizzard in ${topology} must solidify friendly cracked bridges and freeze enemy tower in radius`
    );
    assert(
      world.getComponent(crackedBridgeId, 'BridgeTile').state === 'solid' &&
      world.getComponent(enemyTowerRes.entityId, 'Attack').frozenTimer >= FURY_SPELL_CATALOG.rain_blizzard.freezeDuration,
      'Cracked bridge must become solid and enemy tower must have frozenTimer set'
    );

    // Verify frozen enemy tower cannot fire even when a player unit is in range
    const enemyTowerAttack = world.getComponent(enemyTowerRes.entityId, 'Attack');
    const shotsBeforeFrozenTick = enemyTowerAttack.shotsFired;
    combatSystem.update(world, 1.0);
    assert(
      enemyTowerAttack.shotsFired === shotsBeforeFrozenTick && enemyTowerAttack.frozenTimer < FURY_SPELL_CATALOG.rain_blizzard.freezeDuration,
      'Frozen enemy tower must not fire while frozenTimer > 0'
    );

    // --- 1D. thunder_judgement: stuns enemy High Priest & damages enemy structure + WebGL lightning ---
    const ePriestPos = world.getComponent(spellSession.enemyPriestId, 'Position');
    const boltsBefore = webglPipeline.getActiveLightningBolts().length;
    const thunderCast = furySpellSystem.castFurySpell(
      world,
      'player',
      'thunder_judgement',
      ePriestPos.q,
      ePriestPos.r
    );
    const ePriestComp = world.getComponent(spellSession.enemyPriestId, 'Priest');
    assert(
      thunderCast.ok &&
      thunderCast.stunnedPriestIds.includes(spellSession.enemyPriestId) &&
      ePriestComp.state === 'stunned',
      `thunder_judgement in ${topology} must stun enemy High Priest in radius`
    );
    assert(
      webglPipeline.getActiveLightningBolts().length > boltsBefore,
      'thunder_judgement must trigger a WebGLStormPipeline lightning bolt'
    );

    // Tick world past buff/cooldown durations (17 seconds) and verify buffs & cooldowns reset cleanly
    for (let i = 0; i < 34; i += 1) {
      world.tick(0.5);
    }
    assert(
      furySpellSystem.getCooldownRemaining('player', 'sun_flare') === 0 &&
      world.getComponent(playerGenIds[0], 'EnergySource').output === baseGenOutput &&
      pgMov.speed === playerBaseSpeed,
      `Ticking past spell durations in ${topology} must reset cooldowns, generator output, and unit speeds`
    );
  }

  // Spell Edge Cases: insufficient crystals, unknown spell ID, non-finite coordinates, overlapping spell casts
  updateSteerConfig({ gridTopology: 'hex-isometric', defaultFaction: 'sun' });
  const lowCrystalSession = createNetStormSession({ seed: 1997, startingCrystals: 10, aiEnabled: false });
  const noFundsRes = lowCrystalSession.castFurySpell('player', 'sun_flare', 0, 0);
  assert(
    noFundsRes.ok === false && getStormCrystals(lowCrystalSession.world, 'player') === 10,
    'Casting spell without enough Storm Crystals must fail and leave crystal balance intact'
  );
  const badSpellRes = lowCrystalSession.castFurySpell('player', 'invalid_spell_xyz', 0, 0, { free: true });
  assert(badSpellRes.ok === false, 'Unknown spellId must return ok: false');
  const nanCoordRes = lowCrystalSession.castFurySpell('player', 'sun_flare', NaN, 0, { free: true });
  assert(nanCoordRes.ok === false, 'Non-finite target coordinates must return ok: false');

  // Overlapping spell cast test: second wind_cyclone & sun_flare cast before first expires must not reset early
  const overlapMov = lowCrystalSession.world.getComponent(lowCrystalSession.playerGolemId, 'Movement');
  const unbuffedSpeed = overlapMov.speed;
  lowCrystalSession.castFurySpell('player', 'wind_cyclone', 0, 0, { free: true, ignoreCooldown: true });
  const buffedSpeed = overlapMov.speed;
  assert(buffedSpeed > unbuffedSpeed, 'First wind_cyclone cast must increase friendly Golem speed');
  // Advance 4.0s (out of 6.0s duration), then cast overlapping wind_cyclone
  for (let i = 0; i < 8; i += 1) lowCrystalSession.world.tick(0.5);
  lowCrystalSession.castFurySpell('player', 'wind_cyclone', 0, 0, { free: true, ignoreCooldown: true });
  // Advance 3.0s (7.0s total since first cast, 3.0s since second cast -> must STILL be hastened!)
  for (let i = 0; i < 6; i += 1) lowCrystalSession.world.tick(0.5);
  assert(
    overlapMov.speed === buffedSpeed,
    'Overlapping wind_cyclone cast must keep unit hastened past the first cast expiration time'
  );
  // Advance remaining 3.5s past second cast expiration -> must restore baseSpeed
  for (let i = 0; i < 7; i += 1) lowCrystalSession.world.tick(0.5);
  assert(
    overlapMov.speed === unbuffedSpeed,
    'Unit speed must restore to baseSpeed after the final overlapping wind_cyclone expires'
  );

  // =========================================================================
  // 2. Online Multiplayer Room Synchronization (MultiplayerRoomAdapter)
  // =========================================================================
  for (const topology of ['hex-isometric', 'square-isometric']) {
    updateSteerConfig({ gridTopology: topology, defaultFaction: 'sun' });

    const roomCode = `room-sync-${topology}`;
    const peerA = createNetStormSession({
      seed: 1997,
      startingCrystals: 1500,
      aiEnabled: false,
      peerId: `peerA_${topology}`,
      roomCode,
    });
    const peerB = createNetStormSession({
      seed: 1997,
      startingCrystals: 1500,
      aiEnabled: false,
      peerId: `peerB_${topology}`,
      roomCode,
    });

    assert(
      peerA.multiplayerAdapter.getStatus().peerCount === 2 &&
      peerB.multiplayerAdapter.getStatus().peerCount === 2,
      `Both peers must discover each other on room ${roomCode}`
    );
    assert(
      peerA.multiplayerAdapter.verifyPeerSync(peerB).match === true,
      `Initial state checksums of peerA and peerB must match in ${topology}`
    );

    // Issue PLACE_BRIDGE on peerA -> automatically synced to peerB
    const bridgeCmd = peerA.lockstep.issueCommand('PLACE_BRIDGE', {
      q: -4,
      r: 3,
      piece: singlePad,
      rotationSteps: 0,
      instantSolid: true,
    }, 'player');
    assert(bridgeCmd.result.ok, `peerA PLACE_BRIDGE must succeed in ${topology}`);
    assert(
      peerA.multiplayerAdapter.verifyPeerSync(peerB).match === true,
      `peerB must deterministically sync PLACE_BRIDGE from peerA in ${topology}`
    );

    // Advance both peers 3 ticks
    for (let t = 0; t < 3; t += 1) {
      peerA.world.tick(0.25);
      peerB.world.tick(0.25);
    }

    // Issue BUILD_STRUCTURE on peerB -> automatically synced back to peerA
    const buildCmd = peerB.lockstep.issueCommand('BUILD_STRUCTURE', {
      q: -4,
      r: 3,
      structureType: 'tower',
      faction: 'sun',
    }, 'player');
    assert(buildCmd.result.ok, `peerB BUILD_STRUCTURE must succeed in ${topology}`);
    assert(
      peerA.multiplayerAdapter.verifyPeerSync(peerB).match === true,
      `peerA must deterministically sync BUILD_STRUCTURE from peerB in ${topology}`
    );

    // Issue MOVE_PRIEST on peerA -> synced to peerB
    const moveCmd = peerA.lockstep.issueCommand('MOVE_PRIEST', {
      q: -7,
      r: 3,
    }, 'player');
    assert(moveCmd.result.found, `peerA MOVE_PRIEST must find valid path in ${topology}`);
    for (let t = 0; t < 4; t += 1) {
      peerA.world.tick(0.25);
      peerB.world.tick(0.25);
    }
    assert(
      peerA.multiplayerAdapter.verifyPeerSync(peerB).match === true,
      `peerA and peerB must remain 100% state-synced after MOVE_PRIEST and 4 ticks in ${topology}`
    );

    // Issue CAST_SPELL (thunder_judgement) on peerA -> stuns enemy High Priest on both peers
    const ePos = peerA.world.getComponent(peerA.enemyPriestId, 'Position');
    const spellCmd = peerA.lockstep.issueCommand('CAST_SPELL', {
      spellId: 'thunder_judgement',
      q: ePos.q,
      r: ePos.r,
    }, 'player');
    assert(spellCmd.result.ok, `peerA CAST_SPELL thunder_judgement must succeed in ${topology}`);
    assert(
      peerB.world.getComponent(peerB.enemyPriestId, 'Priest').state === 'stunned' &&
      peerA.multiplayerAdapter.verifyPeerSync(peerB).match === true,
      `peerB must stun enemy Priest and match checksum after synced CAST_SPELL in ${topology}`
    );

    // Export deterministic Match Replay JSON from peerA and replay into a fresh peerC session
    const replayJson = peerA.multiplayerAdapter.exportMatchReplayJSON({ title: `Match ${topology}` });
    const peerC = createNetStormSession({
      seed: 1997,
      startingCrystals: 1500,
      aiEnabled: false,
      peerId: `peerC_${topology}`,
    });
    const replayRes = peerC.multiplayerAdapter.importMatchReplayJSON(replayJson);
    assert(
      replayRes.ok &&
      replayRes.checksumMatch &&
      replayRes.checksum === peerA.lockstep.computeStateChecksum() &&
      peerC.world.tickCount === peerA.world.tickCount,
      `Replaying exported match JSON on peerC in ${topology} must produce identical tick (${peerC.world.tickCount}) and checksum (${replayRes.checksum})`
    );

    peerA.multiplayerAdapter.leaveRoom();
    peerB.multiplayerAdapter.leaveRoom();
  }

  // Multiplayer Edge Cases: room mismatch rejection, self-packet ignore, malformed replay JSON
  const edgePeer = createNetStormSession({ seed: 1997, aiEnabled: false, roomCode: 'room-alpha' });
  const wrongRoomRes = edgePeer.multiplayerAdapter.receivePacket({
    packetType: 'LOCKSTEP_CMD',
    roomCode: 'room-beta',
    senderPeerId: 'other_peer',
    command: { seq: 1, tick: 0, owner: 'player', type: 'CAPTURE_PRIEST', payload: {} },
  });
  assert(wrongRoomRes.ok === false, 'Packet with mismatched roomCode must be rejected');

  const selfPacketRes = edgePeer.multiplayerAdapter.receivePacket({
    packetType: 'LOCKSTEP_CMD',
    roomCode: 'room-alpha',
    senderPeerId: edgePeer.multiplayerAdapter.peerId,
    command: { seq: 1, tick: 0, owner: 'player', type: 'CAPTURE_PRIEST', payload: {} },
  });
  assert(selfPacketRes.ignoredSelf === true, 'Packet from own peerId must be ignored');

  let threwOnBadReplay = false;
  try {
    edgePeer.multiplayerAdapter.importMatchReplayJSON('{malformed_json');
  } catch (_e) {
    threwOnBadReplay = true;
  }
  assert(threwOnBadReplay, 'importMatchReplayJSON must throw on invalid JSON string');
  edgePeer.multiplayerAdapter.leaveRoom();

  // =========================================================================
  // 3. Custom Nimbus Archipelago Map Sculptor (MapEditorSystem)
  // =========================================================================
  for (const topology of ['hex-isometric', 'square-isometric']) {
    updateSteerConfig({ gridTopology: topology, defaultFaction: 'sun' });

    const editorSession = createNetStormSession({ seed: 1997, aiEnabled: false });
    const { world, mapEditor, bridgeSystem } = editorSession;
    const initialTileCount = world.query(['IslandTile']).length;
    const initialGeyserCount = world.query(['StormGeyser']).length;

    // 3A. Paint a new floating island tile at (-4, 3) adjacent to Helios Sanctuary
    const paintRes = mapEditor.paintIslandTile(world, -4, 3, {
      islandId: 1,
      owner: 'player',
      faction: 'sun',
    });
    assert(
      paintRes.ok && paintRes.created && world.query(['IslandTile']).length === initialTileCount + 1,
      `paintIslandTile at (-4,3) in ${topology} must create a new IslandTile entity`
    );
    const paintedRec = getTileRecord(world, -4, 3);
    assert(
      paintedRec && paintedRec.islandTileId === paintRes.entityId,
      'tileIndex must register newly painted island tile at (-4,3)'
    );

    // Verify a bridge piece can now anchor directly to the newly sculpted island tile at (-3, 3)
    const bridgeAnchorCheck = bridgeSystem.canPlacePiece(world, -3, 3, singlePad, 0);
    assert(
      bridgeAnchorCheck.valid === true,
      `Newly sculpted island tile at (-4,3) in ${topology} must act as a valid bridge anchor for (-3,3)`
    );

    // 3B. Toggle Rim Anchor status on (-4, 3) with manualRimOverride
    const rimBefore = world.getComponent(paintRes.entityId, 'IslandTile').isRim;
    const toggleRes = mapEditor.toggleRimAnchor(world, -4, 3);
    assert(
      toggleRes.ok && toggleRes.isRim === !rimBefore &&
      world.getComponent(paintRes.entityId, 'IslandTile').manualRimOverride === true,
      `toggleRimAnchor in ${topology} must flip isRim and set manualRimOverride`
    );
    // Toggle back to Rim = true
    mapEditor.toggleRimAnchor(world, -4, 3, true);
    assert(
      world.getComponent(paintRes.entityId, 'IslandTile').isRim === true,
      'toggleRimAnchor(forceState=true) must set isRim=true'
    );

    // 3C. Place a Storm Geyser on a custom coordinate (0, 0) in empty sky void (auto-paints bedrock pad)
    const geyserRes = mapEditor.placeStormGeyser(world, 0, 0, {
      islandId: 2,
      crystals: 1950,
    });
    assert(
      geyserRes.ok &&
      geyserRes.created &&
      world.query(['StormGeyser']).length === initialGeyserCount + 1,
      `placeStormGeyser at (0,0) in ${topology} must auto-paint bedrock and spawn a StormGeyser entity`
    );
    const geyserRec = getTileRecord(world, 0, 0);
    assert(
      geyserRec &&
      geyserRec.islandTileId &&
      geyserRec.geyserId === geyserRes.geyserId &&
      world.getComponent(geyserRec.islandTileId, 'IslandTile').buildable === false,
      'Tile hosting custom Storm Geyser must mark underlying IslandTile buildable=false'
    );

    // 3D. Export Custom Archipelago Map JSON, erase tiles, and Import JSON into a fresh session
    const exportedMapJson = mapEditor.exportCustomMapJSON(world, {
      name: `Sculpted ${topology} Map`,
    });
    const expectedTileCount = world.query(['IslandTile']).length;
    const expectedGeyserCount = world.query(['StormGeyser']).length;

    // Erase the custom geyser tile at (0, 0) and verify removal
    const eraseRes = mapEditor.eraseIslandTile(world, 0, 0);
    assert(
      eraseRes.ok &&
      getTileRecord(world, 0, 0) === null &&
      world.query(['IslandTile']).length === expectedTileCount - 1 &&
      world.query(['StormGeyser']).length === expectedGeyserCount - 1,
      `eraseIslandTile at (0,0) in ${topology} must remove both the IslandTile and attached StormGeyser`
    );

    // Import the exported custom map JSON and verify 100% round-trip restoration
    const importRes = mapEditor.importCustomMapJSON(world, exportedMapJson);
    assert(
      importRes.ok &&
      importRes.tileCount === expectedTileCount &&
      importRes.geyserCount === expectedGeyserCount &&
      world.query(['IslandTile']).length === expectedTileCount &&
      world.query(['StormGeyser']).length === expectedGeyserCount,
      `importCustomMapJSON in ${topology} must restore all ${expectedTileCount} tiles and ${expectedGeyserCount} geysers`
    );
    const restoredGeyserRec = getTileRecord(world, 0, 0);
    assert(
      restoredGeyserRec &&
      restoredGeyserRec.geyserId &&
      world.getComponent(restoredGeyserRec.geyserId, 'StormGeyser').crystals === 1950,
      `Restored custom geyser at (0,0) in ${topology} must have 1950 crystals`
    );
  }

  // Map Editor Edge Cases: erasing empty sky void, toggling rim on empty sky void, malformed JSON,
  // and erasing an island tile while a mobile Golem or Generator structure is on it
  const errEditSession = createNetStormSession({ seed: 1997, aiEnabled: false });
  assert(
    errEditSession.mapEditor.eraseIslandTile(errEditSession.world, 99, 99).ok === false,
    'eraseIslandTile on empty sky void (99,99) must return ok: false'
  );
  assert(
    errEditSession.mapEditor.toggleRimAnchor(errEditSession.world, 99, 99).ok === false,
    'toggleRimAnchor on empty sky void (99,99) must return ok: false'
  );
  let threwOnBadMapJson = false;
  try {
    errEditSession.mapEditor.importCustomMapJSON(errEditSession.world, '{bad_map_json');
  } catch (_e) {
    threwOnBadMapJson = true;
  }
  assert(threwOnBadMapJson, 'importCustomMapJSON must throw on malformed JSON string');

  // Verify erasing an island tile beneath a mobile unit relocates the unit & marks topologyDirty
  errEditSession.mapEditor.paintIslandTile(errEditSession.world, -4, 3, {
    islandId: 1,
    owner: 'player',
    faction: 'sun',
  });
  const gPos = errEditSession.world.getComponent(errEditSession.playerGolemId, 'Position');
  gPos.q = -4;
  gPos.r = 3;
  errEditSession.navigationSystem.topologyDirty = false;
  const evacuateRes = errEditSession.mapEditor.eraseIslandTile(errEditSession.world, -4, 3);
  assert(
    evacuateRes.ok &&
    evacuateRes.relocatedUnitIds.includes(errEditSession.playerGolemId) &&
    (gPos.q !== -4 || gPos.r !== 3) &&
    getTileRecord(errEditSession.world, gPos.q, gPos.r) !== null &&
    errEditSession.navigationSystem.topologyDirty === true,
    'eraseIslandTile beneath a mobile unit must relocate the unit to a valid walkable tile and set topologyDirty'
  );

  updateSteerConfig({ ...DEFAULT_STEER_CONFIG });
  print('✓ G10 Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor tests passed.');
}

runG10Tests();
