// Gate G9 Verification Suite: Autonomous AI Bridge & Siege Planner,
// Interactive Tutorial Onboarding & Deterministic State Save/Replay
import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { AI_DIFFICULTY_PROFILES } from '../src/systems/AISiegePlannerSystem.js';
import { TUTORIAL_STEPS } from '../src/systems/TutorialCoachSystem.js';
import { BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { addAetherShards, getAetherShards } from '../src/systems/ResourceGatheringSystem.js';
import { createDriftspireSession } from '../src/main.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G9 ASSERTION FAILED] ${message}`);
  }
}

function runG9Tests() {
  // =========================================================================
  // 1. AI Bridge & Siege Planner across Hex-Isometric & Square-Isometric
  // =========================================================================
  for (const topology of ['hex-isometric', 'square-isometric']) {
    updateSteerConfig({
      gridTopology: topology,
      aiDifficulty: 'aggressive',
    });

    const aiSession = createDriftspireSession({
      scenarioId: 'mission_1_stone_haven',
      seed: 1997,
      aiEnabled: true,
    });
    const { world, grid, aiSiegePlanner } = aiSession;

    assert(grid.topology === topology, `Expected grid topology ${topology}, got ${grid.topology}`);
    assert(
      aiSiegePlanner.getDifficultyProfile().id === AI_DIFFICULTY_PROFILES.aggressive.id,
      'AI Siege Planner must honor steerConfig.aiDifficulty = aggressive'
    );

    const objBefore = aiSiegePlanner.findStrategicObjectives(world);
    assert(objBefore.frontierTiles.length > 0, `AI must identify rim frontier tiles in ${topology}`);

    let minDistBefore = Infinity;
    for (const f of objBefore.frontierTiles) {
      const d = grid.distance(f.q, f.r, objBefore.activeTarget.q, objBefore.activeTarget.r);
      if (d < minDistBefore) minDistBefore = d;
    }

    // Cycle 1: AI should place an advancing bridge piece from its rim toward the target
    const d1 = aiSiegePlanner.executeDecisionCycle(world);
    assert(
      d1.action === 'PLACE_BRIDGE' && d1.topology === topology,
      `Expected Cycle 1 AI action PLACE_BRIDGE in ${topology}, got ${d1.action}`
    );

    const objAfter = aiSiegePlanner.findStrategicObjectives(world);
    let minDistAfter = Infinity;
    for (const f of objAfter.frontierTiles) {
      const d = grid.distance(f.q, f.r, objBefore.activeTarget.q, objBefore.activeTarget.r);
      if (d < minDistAfter) minDistAfter = d;
    }
    assert(
      minDistAfter < minDistBefore,
      `AI bridge placement in ${topology} must reduce distance to target (${minDistAfter} >= ${minDistBefore})`
    );

    // Cycle 2: AI should construct an offensive tower or generator on its island/bridge
    const d2 = aiSiegePlanner.executeDecisionCycle(world);
    assert(
      d2.action === 'BUILD_STRUCTURE' && (d2.structureType === 'tower' || d2.structureType === 'generator'),
      `Expected Cycle 2 AI action BUILD_STRUCTURE in ${topology}, got ${d2.action}`
    );

    // Cycle 3: AI should alternate back to placing another bridge span
    const d3 = aiSiegePlanner.executeDecisionCycle(world);
    assert(
      d3.action === 'PLACE_BRIDGE',
      `Expected Cycle 3 AI action PLACE_BRIDGE in ${topology}, got ${d3.action}`
    );
  }

  // Verify AI dispatches capture transport when player's Warden is stunned on a connected tile
  updateSteerConfig({ gridTopology: 'hex-isometric', aiDifficulty: 'standard' });
  const capSession = createDriftspireSession({ seed: 1997, aiEnabled: true });
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  capSession.bridgeSystem.placePiece(capSession.world, 4, -2, {
    piece: singlePad,
    owner: 'enemy',
    instantSolid: true,
  });

  // Move player Warden onto the connected bridgehead (4, -2) and stun them
  const pPos = capSession.world.getComponent(capSession.playerWardenId, 'Position');
  pPos.q = 4;
  pPos.r = -2;
  pPos.visualQ = 4;
  pPos.visualR = -2;
  const pWarden = capSession.world.getComponent(capSession.playerWardenId, 'Warden');
  pWarden.state = 'stunned';
  pWarden.stunTimer = 18.0;

  const capDecision = capSession.aiSiegePlanner.executeDecisionCycle(capSession.world);
  assert(
    capDecision.action === 'DISPATCH_CAPTURE' && capDecision.wardenId === capSession.playerWardenId,
    `Expected AI to dispatch capture transport when player Warden is stunned, got ${capDecision.action}`
  );

  // =========================================================================
  // 2. Interactive Tutorial & Onboarding Coach (5-Step Live Event Progression)
  // =========================================================================
  const tutSession = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const { tutorialSystem } = tutSession;

  assert(TUTORIAL_STEPS.length === 5, 'Tutorial must define 5 onboarding steps');
  let prog = tutorialSystem.getProgress();
  assert(
    prog.completedCount === 0 && prog.percent === 0 && prog.allCompleted === false,
    `Fresh session tutorial must start at 0/5 completed, got ${prog.completedCount}/5`
  );

  // Step 1: Select & rotate a Tetromino bridge piece
  tutSession.bridgeSystem.rotateActivePiece(1);
  prog = tutorialSystem.getProgress();
  assert(
    prog.steps[0].completed === true && prog.completedCount === 1,
    'Rotating bridge piece must complete Step 1 (step_1_rotate_bridge)'
  );

  // Step 2: Anchor a bridge to an island rim
  const placeRes = tutSession.lockstep.issueCommand('PLACE_BRIDGE', {
    q: -4,
    r: 0,
    piece: singlePad,
    rotationSteps: 0,
    instantSolid: true,
  }, 'player');
  assert(placeRes.result.ok, 'Player rim bridge placement must succeed');
  prog = tutorialSystem.getProgress();
  assert(
    prog.steps[1].completed === true && prog.completedCount === 2,
    'Anchoring a bridge to the island rim must complete Step 2 (step_2_anchor_bridge)'
  );

  // Step 3: Build an Aether Generator & Aspect Tower (building only a generator with 0 towers must NOT complete Step 3)
  const genOnlyRes = tutSession.lockstep.issueCommand('BUILD_STRUCTURE', {
    q: -6,
    r: 1,
    structureType: 'generator',
    faction: 'stone',
  }, 'player');
  assert(genOnlyRes.result.ok, 'Player generator construction must succeed');
  prog = tutorialSystem.getProgress();
  assert(
    prog.steps[2].completed === false,
    'Step 3 must remain incomplete when player has built a generator but still has 0 towers'
  );

  const towerRes = tutSession.lockstep.issueCommand('BUILD_STRUCTURE', {
    q: -5,
    r: 1,
    structureType: 'tower',
    faction: 'stone',
  }, 'player');
  assert(towerRes.result.ok, 'Player tower construction must succeed');
  prog = tutorialSystem.getProgress();
  assert(
    prog.steps[2].completed === true && prog.completedCount === 3,
    'Constructing an Aspect Tower alongside the Aether Generator must complete Step 3 (step_3_build_power_and_tower)'
  );

  // Step 4: Harvest Aether Shards with Warden/Haulers
  addAetherShards(tutSession.world, 'player', 25);
  prog = tutorialSystem.getProgress();
  assert(
    prog.steps[3].completed === true && prog.completedCount === 4,
    'Depositing harvested Aether Shards must complete Step 4 (step_4_harvest_crystals)'
  );

  // Step 5: Stun & capture enemy Warden for Altar Binding
  let tutorialCompletedEventFired = false;
  tutSession.world.on('tutorial:completed', () => {
    tutorialCompletedEventFired = true;
  });
  tutSession.combatSystem.applyDamage(tutSession.world, tutSession.enemyWardenId, 999, {
    owner: 'player',
    faction: 'stone',
  });
  prog = tutorialSystem.getProgress();
  assert(
    prog.steps[4].completed === true && prog.completedCount === 5 && prog.allCompleted === true && prog.percent === 100,
    'Stunning/capturing enemy Warden must complete Step 5 and mark tutorial 100% complete'
  );
  assert(tutorialCompletedEventFired === true, 'tutorial:completed event must fire when all 5 steps complete');

  // =========================================================================
  // 3. Deterministic World Snapshot Save / Load & Replay Scrubbing
  // =========================================================================
  const snapSession = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const { snapshotManager } = snapSession;

  // Advance 6 ticks and perform actions before saving Checkpoint A
  snapSession.bridgeSystem.rotateActivePiece(2);
  snapSession.lockstep.issueCommand('PLACE_BRIDGE', {
    q: -4,
    r: 0,
    piece: singlePad,
    rotationSteps: 0,
    instantSolid: true,
  }, 'player');
  for (let i = 0; i < 6; i += 1) {
    snapSession.world.tick(0.25);
  }

  const checkpointA = snapshotManager.createSnapshot('checkpoint_a');
  const jsonA = snapshotManager.exportJSON('checkpoint_a');
  const crystalsAtA = getAetherShards(snapSession.world, 'player');
  const entityCountAtA = snapSession.world.entities.size;
  const tutCountAtA = snapSession.tutorialSystem.getProgress().completedCount;

  // Mutate world forward for 10 more ticks and record future state at B
  snapSession.lockstep.issueCommand('BUILD_STRUCTURE', {
    q: -4,
    r: 0,
    structureType: 'tower',
    faction: 'stone',
  }, 'player');
  for (let i = 0; i < 10; i += 1) {
    snapSession.world.tick(0.25);
  }
  const checkpointB = snapshotManager.createSnapshot('checkpoint_b');
  assert(
    checkpointB.checksum !== checkpointA.checksum && checkpointB.tick > checkpointA.tick,
    'World state and checksum must advance between checkpoint_a and checkpoint_b'
  );

  // Restore Checkpoint A from exported JSON and verify 100% lossless round-trip
  const restoreRes = snapshotManager.importJSON(jsonA);
  assert(
    restoreRes.ok && restoreRes.checksumMatch && restoreRes.checksum === checkpointA.checksum,
    `Restored snapshot checksum (${restoreRes.checksum}) must match checkpoint_a (${checkpointA.checksum})`
  );
  assert(
    snapSession.world.tickCount === checkpointA.tick &&
    snapSession.world.entities.size === entityCountAtA &&
    getAetherShards(snapSession.world, 'player') === crystalsAtA &&
    snapSession.tutorialSystem.getProgress().completedCount === tutCountAtA,
    'Restored world tick, entity count, crystals, and tutorial progress must match checkpoint_a'
  );

  // Replay the exact same post-A command and 10 ticks -> must produce identical checksum as checkpoint_b!
  snapSession.lockstep.issueCommand('BUILD_STRUCTURE', {
    q: -4,
    r: 0,
    structureType: 'tower',
    faction: 'stone',
  }, 'player');
  for (let i = 0; i < 10; i += 1) {
    snapSession.world.tick(0.25);
  }
  const replayChecksumB = snapshotManager.computeChecksum();
  assert(
    replayChecksumB === checkpointB.checksum,
    `Deterministic replay from restored snapshot must match checkpoint_b checksum (${replayChecksumB} !== ${checkpointB.checksum})`
  );

  // Verify scrubToTick time-travel back to Checkpoint A's tick
  const scrubRes = snapshotManager.scrubToTick(checkpointA.tick);
  assert(
    scrubRes.ok && scrubRes.tick === checkpointA.tick && scrubRes.checksum === checkpointA.checksum,
    'scrubToTick must restore the checkpoint closest to targetTick'
  );

  // Verify invalid JSON error handling & missing snapshot label error handling
  let threwOnInvalidJson = false;
  try {
    snapshotManager.importJSON('{not_valid_json');
  } catch (_e) {
    threwOnInvalidJson = true;
  }
  assert(threwOnInvalidJson, 'importJSON must throw on malformed JSON string');

  let threwOnMissingSnapshot = false;
  try {
    snapshotManager.restoreSnapshot('non_existent_checkpoint_label');
  } catch (_e) {
    threwOnMissingSnapshot = true;
  }
  assert(threwOnMissingSnapshot, 'restoreSnapshot must throw when checkpoint label does not exist');

  // Edge Case A: AI with 0 crystals and crystalBonusPerCycle=0 should gracefully return IDLE without crashing
  const brokeSession = createDriftspireSession({ seed: 1997, startingCrystals: 0, aiEnabled: true });
  brokeSession.world.getResource('economy').enemy.crystals = 0;
  AI_DIFFICULTY_PROFILES.relaxed.crystalBonusPerCycle = 0;
  updateSteerConfig({ aiDifficulty: 'relaxed' });
  const idleDecision = brokeSession.aiSiegePlanner.executeDecisionCycle(brokeSession.world);
  AI_DIFFICULTY_PROFILES.relaxed.crystalBonusPerCycle = 15;
  assert(
    idleDecision.action === 'IDLE',
    `Expected AI with 0 crystals to return IDLE, got ${idleDecision.action}`
  );

  // Edge Case B: TutorialCoachSystem disabled ignores events, and recordAction works when re-enabled
  const disabledTutSession = createDriftspireSession({ seed: 1997, aiEnabled: false, tutorialEnabled: false });
  disabledTutSession.bridgeSystem.rotateActivePiece(1);
  assert(
    disabledTutSession.tutorialSystem.getProgress().completedCount === 0,
    'Disabled TutorialCoachSystem must ignore bridge:rotated events'
  );
  disabledTutSession.tutorialSystem.enabled = true;
  disabledTutSession.tutorialSystem.recordAction(disabledTutSession.world, 'rotate_bridge');
  assert(
    disabledTutSession.tutorialSystem.getProgress().completedCount === 1,
    'Re-enabled TutorialCoachSystem must record rotate_bridge action'
  );

  // Edge Case C: Snapshot save/restore while Enemy Warden is mid-carry by a Player Transport
  const carrySession = createDriftspireSession({ seed: 1997, aiEnabled: false });
  const enemyPr = carrySession.world.getComponent(carrySession.enemyWardenId, 'Warden');
  const haulerRg = carrySession.world.getComponent(carrySession.playerHaulerId, 'ResourceGatherer');
  enemyPr.state = 'carried';
  enemyPr.carriedByEntityId = carrySession.playerHaulerId;
  haulerRg.state = 'carrying_warden';
  haulerRg.targetWardenId = carrySession.enemyWardenId;

  const midCarrySnap = carrySession.snapshotManager.createSnapshot('mid_carry');
  enemyPr.state = 'idle';
  enemyPr.carriedByEntityId = null;
  haulerRg.state = 'idle';
  carrySession.snapshotManager.restoreSnapshot(midCarrySnap.id);

  const restoredEnemyPr = carrySession.world.getComponent(carrySession.enemyWardenId, 'Warden');
  const restoredHaulerRg = carrySession.world.getComponent(carrySession.playerHaulerId, 'ResourceGatherer');
  assert(
    restoredEnemyPr.state === 'carried' &&
    restoredEnemyPr.carriedByEntityId === carrySession.playerHaulerId &&
    restoredHaulerRg.state === 'carrying_warden',
    'Snapshot restore must preserve mid-carry Warden and Transport state'
  );

  // Edge Case D: AI neutral stepping-stone island rim promotion & depleted vent transition to primaryTarget
  updateSteerConfig({ gridTopology: 'hex-isometric', aiDifficulty: 'aggressive' });
  const stepStoneSession = createDriftspireSession({ seed: 1997, aiEnabled: true });
  // Connect enemy island (islandId 4, rim at (5,-3)) to neutral islandId 2 (rim at (2,-4)) via bridge tiles (4,-3) and (3,-4)
  for (const [bq, br] of [[4, -3], [3, -4]]) {
    stepStoneSession.bridgeSystem.placePiece(stepStoneSession.world, bq, br, {
      piece: singlePad,
      owner: 'enemy',
      instantSolid: true,
    });
  }
  const objConnected = stepStoneSession.aiSiegePlanner.findStrategicObjectives(stepStoneSession.world);
  assert(
    objConnected.aiIslandIds.includes(2),
    'Bridging to neutral island 2 (Tempest Caldera) must add it to aiIslandIds'
  );
  assert(
    objConnected.frontierTiles.some((f) => f.kind === 'rim' && f.islandId === 2),
    'Connected neutral stepping-stone island rim tiles must be included in AI frontierTiles'
  );

  // Deplete all neutral vents (crystals = 0) and verify AI transitions activeTarget to primaryTarget
  for (const gid of stepStoneSession.world.query(['AetherVent'])) {
    stepStoneSession.world.getComponent(gid, 'AetherVent').crystals = 0;
  }
  const objDepleted = stepStoneSession.aiSiegePlanner.findStrategicObjectives(stepStoneSession.world);
  assert(
    objDepleted.ventTargets.length === 0 &&
    objDepleted.activeTarget.q === objDepleted.primaryTarget.q &&
    objDepleted.activeTarget.r === objDepleted.primaryTarget.r,
    'When all neutral vents are depleted, AI activeTarget must transition smoothly to primaryTarget'
  );

  // Edge Case E: Snapshot restore with preserveTopology after switching gridTopology mid-match with unit in flight
  updateSteerConfig({ gridTopology: 'hex-isometric', aiDifficulty: 'standard' });
  const topoSwitchSession = createDriftspireSession({ seed: 1997, aiEnabled: false });
  // Move player Warden from (-8, 3) to (-6, 1) in hex-isometric (uses diagonal hex steps (+1, -1))
  const hexMove = topoSwitchSession.navigationSystem.assignMoveTarget(
    topoSwitchSession.world,
    topoSwitchSession.playerWardenId,
    -6,
    1
  );
  assert(hexMove.found && hexMove.path.length === 3, 'Hex-isometric path from (-8,3) to (-6,1) must have 3 nodes');
  const inFlightSnap = topoSwitchSession.snapshotManager.createSnapshot('in_flight_hex');

  // Switch gridTopology to square-isometric and restore snapshot with preserveTopology: true
  updateSteerConfig({ gridTopology: 'square-isometric' });
  topoSwitchSession.snapshotManager.restoreSnapshot(inFlightSnap.id, { preserveTopology: true });
  assert(
    topoSwitchSession.grid.topology === 'square-isometric',
    'preserveTopology option must keep square-isometric active across restoreSnapshot'
  );
  topoSwitchSession.world.tick(0.05);
  const reroutedMov = topoSwitchSession.world.getComponent(topoSwitchSession.playerWardenId, 'Movement');
  // In square-isometric, every consecutive step in reroutedMov.path must be a cardinal neighbor (|dq| + |dr| === 1)
  for (let i = 1; i < reroutedMov.path.length; i += 1) {
    const prev = reroutedMov.path[i - 1];
    const curr = reroutedMov.path[i];
    const manhattan = Math.abs(curr.q - prev.q) + Math.abs(curr.r - prev.r);
    assert(
      manhattan === 1,
      `Expected cardinal square-isometric step (manhattan=1) after topology switch reroute, got (${prev.q},${prev.r})->(${curr.q},${curr.r})`
    );
  }

  updateSteerConfig({ ...DEFAULT_STEER_CONFIG });
  print('✓ G9 Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay tests passed.');
}

runG9Tests();
