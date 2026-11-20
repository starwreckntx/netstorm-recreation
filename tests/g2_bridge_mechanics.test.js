// Gate G2 Verification Suite: Tetromino-Style Bridge-Building & Structural Stability System
import { World } from '../src/ecs/World.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { steerConfig, updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { IslandGenerator, getTileRecord } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G2 ASSERTION FAILED] ${message}`);
  }
}

function runG2Tests() {
  const world = new World();
  const grid = new IsometricGrid();
  const islandGen = new IslandGenerator(grid, { seed: 1997 });
  islandGen.generateArchipelago(world);

  const bridgeSys = new BridgeBuildingSystem(grid, { seed: 42 });
  world.addSystem(bridgeSys, 15);

  // 1. Verify randomized polyomino queue & rotation
  assert(bridgeSys.getQueue().length === 3, 'Bridge queue should hold 3 pieces');
  const firstPiece = bridgeSys.getActivePiece();
  assert(firstPiece && Array.isArray(firstPiece.offsets), 'Active piece must have offsets');
  const rot1 = bridgeSys.rotateActivePiece(1);
  assert(rot1 === 1, 'Rotation step should increment to 1');
  bridgeSys.rotateActivePiece(-1);
  assert(bridgeSys.rotationSteps === 0, 'Rotation step should return to 0');

  // 2. Reject floating bridge placement in mid-air not touching any island or bridge
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  const invalidFloating = bridgeSys.canPlacePiece(world, -3, 0, singlePad, 0);
  assert(invalidFloating.valid === false, 'Cannot place floating bridge tile not anchored to island or bridge');

  // 3. Reject placement overlapping an existing island tile
  const invalidOverlap = bridgeSys.canPlacePiece(world, -8, 3, singlePad, 0);
  assert(invalidOverlap.valid === false, 'Cannot place bridge tile overlapping an island tile');

  // 4. Place a bridge anchored to Island 1's rim at (-5, 0) -> Island 1 rim is at (-5, 0) (dist from -8,3 is 3)
  const rimCheck = getTileRecord(world, -5, 0);
  assert(rimCheck && rimCheck.islandId === 1, '(-5, 0) should be a rim tile of Island 1');

  const place1 = bridgeSys.placePiece(world, -4, 0, { piece: singlePad, rotationSteps: 0 });
  assert(place1.ok === true, `Should place bridge at (-4, 0) anchored to (-5, 0): ${place1.reason}`);
  const bEntity1 = place1.entityIds[0];
  const bComp1 = world.getComponent(bEntity1, 'BridgeTile');
  assert(bComp1.state === 'cracked', 'Newly placed bridge tile must start in cracked state');

  // 5. Verify stability state machine: cracked -> stabilizing -> solid
  updateSteerConfig({ bridgeStabilizeSeconds: 4.0, unconnectedBridgeDecaySeconds: 20.0 });
  world.tick(1.6); // 40% of 4.0s -> stabilizing
  assert(bComp1.state === 'stabilizing', `Expected stabilizing state after 1.6s, got ${bComp1.state}`);
  world.tick(2.6); // Total 4.2s >= 4.0s -> solid
  assert(bComp1.state === 'solid', `Expected solid state after 4.2s, got ${bComp1.state}`);

  // 6. Connect Island 1 (-5, 0) to Island 2 (center 0, -4, radius 2 -> rim at -2, -2)
  // Orthogonal/hex-compatible path across sky gap: (-4, 0) [already placed], (-4, -1), (-3, -1), (-2, -1) -> touches (-2, -2)
  const place2a = bridgeSys.placePiece(world, -4, -1, { piece: singlePad, rotationSteps: 0 });
  const place2b = bridgeSys.placePiece(world, -3, -1, { piece: singlePad, rotationSteps: 0 });
  const place3 = bridgeSys.placePiece(world, -2, -1, { piece: singlePad, rotationSteps: 0 });
  assert(place2a.ok && place2b.ok && place3.ok, 'Should complete bridge chain across sky gap to Island 2');

  assert(
    bridgeSys.areIslandsConnected(world, 1, 2) === true,
    'Island 1 and Island 2 must be connected in islandConnectivity graph after bridge completion'
  );
  assert(
    bComp1.connectedIslandIds.includes(1) && bComp1.connectedIslandIds.includes(2),
    'BridgeTile must record both connected islands [1, 2]'
  );

  // 7. Test unconnected bridge decay on a dangling branch
  // Place a dangling single tile off Island 3 (center 0,4, radius 2 -> rim at 0,2) at (0, 1)
  updateSteerConfig({ unconnectedBridgeDecaySeconds: 3.0 });
  const dangling = bridgeSys.placePiece(world, 0, 1, { piece: singlePad, rotationSteps: 0 });
  assert(dangling.ok === true, 'Dangling bridge tile at (0,1) should place');
  const danglingId = dangling.entityIds[0];

  // Tick past unconnectedBridgeDecaySeconds (3.0s) + crumbleDuration (1.0s)
  world.tick(3.1);
  const danglingComp = world.getComponent(danglingId, 'BridgeTile');
  assert(danglingComp.state === 'crumbling', 'Unconnected bridge branch must enter crumbling state after decay timeout');
  world.tick(1.1);
  assert(!world.hasEntity(danglingId), 'Crumbling bridge tile must be destroyed after crumble duration');

  // Restore steer defaults
  updateSteerConfig({
    bridgeStabilizeSeconds: DEFAULT_STEER_CONFIG.bridgeStabilizeSeconds,
    unconnectedBridgeDecaySeconds: DEFAULT_STEER_CONFIG.unconnectedBridgeDecaySeconds,
  });

  print('✓ G2 Tetromino-Style Bridge-Building & Structural Stability tests passed.');
}

runG2Tests();
