// Gate G3 Verification Suite: Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation
import { World } from '../src/ecs/World.js';
import { IsometricGrid, tileKey } from '../src/grid/IsometricGrid.js';
import { IslandGenerator } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { AStarPathfinder, NavigationSystem } from '../src/pathfinding/AStarPathfinder.js';
import { createPositionComponent, createMovementComponent } from '../src/ecs/components.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G3 ASSERTION FAILED] ${message}`);
  }
}

function runG3Tests() {
  const world = new World();
  const grid = new IsometricGrid();
  const islandGen = new IslandGenerator(grid, { seed: 1997 });
  islandGen.generateArchipelago(world);

  const bridgeSys = new BridgeBuildingSystem(grid, { seed: 42 });
  const pathfinder = new AStarPathfinder(grid);
  const navSys = new NavigationSystem(pathfinder);

  world.addSystem(bridgeSys, 15);
  world.addSystem(navSys, 20);

  // 1. Intra-island pathfinding on Island 1 (center -8, 3)
  const localPath = pathfinder.findPath(world, -8, 3, -6, 1);
  assert(localPath.found === true && localPath.path.length > 1, 'Should find intra-island path on Island 1');

  // 2. Inter-island pathfinding MUST fail before bridge is constructed
  const noBridgePath = pathfinder.findPath(world, -8, 3, 0, -3);
  assert(noBridgePath.found === false, 'Cannot pathfind across open sky void without a bridge');

  // 3. Construct primary bridge between Island 1 rim (-5, 0) and Island 2 rim (-2, -2)
  // Tiles: (-4, 0) -> (-4, -1) -> (-3, -1) -> (-2, -1)
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  bridgeSys.placePiece(world, -4, 0, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -4, -1, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -3, -1, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -2, -1, { piece: singlePad, instantSolid: true });

  const acrossBridge = pathfinder.findPath(world, -8, 3, 0, -3);
  assert(acrossBridge.found === true, 'Must find path across newly constructed bridge to Island 2');
  assert(
    acrossBridge.path.some((p) => p.q === -3 && p.r === -1),
    'Path across sky gap must traverse bridge tile (-3, -1)'
  );

  // 4. Construct a parallel cracked bridge branch and verify A* prefers the lower-cost solid bridge
  // Parallel branch from (-5, 1) -> (-4, 1) -> (-3, 1) -> (-3, 0) -> (-2, 0) -> (-2, -1) [cracked cost 1.5 vs solid cost 1.0]
  bridgeSys.placePiece(world, -4, 1, { piece: singlePad, instantSolid: false });
  bridgeSys.placePiece(world, -3, 1, { piece: singlePad, instantSolid: false });
  bridgeSys.placePiece(world, -3, 0, { piece: singlePad, instantSolid: false });
  bridgeSys.placePiece(world, -2, 0, { piece: singlePad, instantSolid: false });

  const preferredPath = pathfinder.findPath(world, -5, 0, -2, -2);
  assert(
    preferredPath.found && preferredPath.path.some((p) => p.q === -3 && p.r === -1),
    'A* should prefer solid bridge (cost 1.0) over cracked bridge (cost 1.5)'
  );

  // 5. Dynamic Path Recalculation when primary bridge tile (-3, -1) is destroyed!
  const unitId = world.createEntity('test_golem');
  world.addComponent(unitId, 'Position', createPositionComponent(-5, 0, 1));
  world.addComponent(unitId, 'Movement', createMovementComponent({ speed: 4.0 }));
  navSys.assignMoveTarget(world, unitId, -2, -2);

  // Sever (-3, -1) so the unit must dynamically reroute through (-4, 1) -> (-3, 0) -> (-2, -1)
  bridgeSys.destroyBridgeTile(world, -3, -1, 'enemy_artillery');
  world.tick(0.1);

  const mov = world.getComponent(unitId, 'Movement');
  assert(mov.path.length > 0, 'Unit must dynamically recalculate route via backup bridge when primary bridge collapses');
  assert(
    mov.path.some((p) => p.q === -3 && p.r === 0),
    'Recalculated path must use surviving parallel bridge tile (-3, 0)'
  );

  // 6. Verify High-Cost Blocking Structure evaluation (Blueprint §6.5)
  const tileIndex = world.getResource('tileIndex');
  const dummyWallId = world.createEntity('blocking_barricade');
  tileIndex.get(tileKey(-2, -1)).structureId = dummyWallId;

  const blockedStrict = pathfinder.findPath(world, -5, 0, -2, -2, { allowHighCostObstacles: false });
  assert(blockedStrict.found === false, 'Strict pathfinding should be blocked when sole bridge choke point has blocking structure');

  const highCostEval = pathfinder.findPath(world, -5, 0, -2, -2, { allowHighCostObstacles: true });
  assert(
    highCostEval.found === true && highCostEval.blockedByStructureIds.includes(dummyWallId),
    'High-cost obstacle mode should identify blocking structure ID for attack prioritization'
  );

  print('✓ G3 Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation tests passed.');
}

runG3Tests();
