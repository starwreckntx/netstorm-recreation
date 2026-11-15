// Gate G4 Verification Suite: High Priest, Golems/Transports & Storm Crystal Economy
import { World } from '../src/ecs/World.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { IslandGenerator } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { AStarPathfinder, NavigationSystem } from '../src/pathfinding/AStarPathfinder.js';
import {
  ResourceGatheringSystem,
  initEconomy,
  getStormCrystals,
  spendStormCrystals,
  spawnHighPriest,
  spawnResourceGolem,
} from '../src/systems/ResourceGatheringSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G4 ASSERTION FAILED] ${message}`);
  }
}

function runG4Tests() {
  const world = new World();
  const grid = new IsometricGrid();
  const islandGen = new IslandGenerator(grid, { seed: 1997 });
  islandGen.generateArchipelago(world);

  const bridgeSys = new BridgeBuildingSystem(grid, { seed: 42 });
  const pathfinder = new AStarPathfinder(grid);
  const navSys = new NavigationSystem(pathfinder);
  const resSys = new ResourceGatheringSystem(grid, pathfinder);

  world.addSystem(bridgeSys, 15);
  world.addSystem(navSys, 20);
  world.addSystem(resSys, 25);

  initEconomy(world, { startingCrystals: 750 });
  assert(getStormCrystals(world, 'player') === 750, 'Initial player Storm Crystals must match startingCrystals (750)');
  assert(spendStormCrystals(world, 'player', 100) === true, 'Spending 100 crystals should succeed');
  assert(getStormCrystals(world, 'player') === 650, 'Balance should be 650 after spending 100');
  assert(spendStormCrystals(world, 'player', 9999) === false, 'Overspending Storm Crystals must fail safely');

  // 1. Spawn High Priest on Player Island (-8, 3) and command movement
  const priestId = spawnHighPriest(world, -8, 3, { owner: 'player', faction: 'sun' });
  const priestHealth = world.getComponent(priestId, 'Health');
  assert(priestHealth.essentialPriest === true, 'High Priest must be flagged as essential unit');

  const moveRes = navSys.assignMoveTarget(world, priestId, -8, 4);
  assert(moveRes.found === true, 'High Priest should pathfind to (-8, 4) adjacent to player geyser (-9, 4)');

  // 2. Spawn automated Golem on Player Island (-8, 3) and run full harvest-and-deposit cycle
  const golemId = spawnResourceGolem(world, -8, 3, {
    owner: 'player',
    speed: 6.0,
    capacity: 50,
    harvestDuration: 0.5,
  });

  const beforeCrystals = getStormCrystals(world, 'player');
  for (let i = 0; i < 40; i += 1) {
    world.tick(0.25);
  }

  const afterCrystals = getStormCrystals(world, 'player');
  const golemComp = world.getComponent(golemId, 'ResourceGatherer');
  assert(
    afterCrystals > beforeCrystals && golemComp.totalHarvested >= 50,
    `Expected Golem to harvest & deposit crystals (before=${beforeCrystals}, after=${afterCrystals}, harvested=${golemComp.totalHarvested})`
  );

  // 3. Verify Golem can cross an inter-island bridge when local geysers are depleted
  for (const gid of world.query(['Position', 'StormGeyser'])) {
    const gPos = world.getComponent(gid, 'Position');
    const g = world.getComponent(gid, 'StormGeyser');
    // Deplete geysers on Island 1 (q < -3), leave Island 2 geysers full
    if (gPos.q < -3) {
      g.crystals = 0;
    }
  }

  // Build bridge from Island 1 (-5, 0) to Island 2 (-2, -2): (-4, 0), (-4, -1), (-3, -1), (-2, -1)
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  bridgeSys.placePiece(world, -4, 0, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -4, -1, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -3, -1, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -2, -1, { piece: singlePad, instantSolid: true });

  const remoteTarget = resSys.findBestReachableGeyser(world, -8, 3);
  assert(
    remoteTarget && remoteTarget.pathResult.found,
    'Golem must locate reachable Storm Geyser on Island 2 across newly built bridge'
  );

  print('✓ G4 High Priest, Golems/Transports & Storm Crystal Economy tests passed.');
}

runG4Tests();
