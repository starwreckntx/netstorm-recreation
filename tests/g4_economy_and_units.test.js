// Gate G4 Verification Suite: Warden, Haulers/Transports & Aether Shard Economy
import { World } from '../src/ecs/World.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { IslandGenerator } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { AStarPathfinder, NavigationSystem } from '../src/pathfinding/AStarPathfinder.js';
import {
  ResourceGatheringSystem,
  initEconomy,
  getAetherShards,
  spendAetherShards,
  spawnWarden,
  spawnResourceHauler,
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
  assert(getAetherShards(world, 'player') === 750, 'Initial player Aether Shards must match startingCrystals (750)');
  assert(spendAetherShards(world, 'player', 100) === true, 'Spending 100 crystals should succeed');
  assert(getAetherShards(world, 'player') === 650, 'Balance should be 650 after spending 100');
  assert(spendAetherShards(world, 'player', 9999) === false, 'Overspending Aether Shards must fail safely');

  // 1. Spawn Warden on Player Island (-8, 3) and command movement
  const wardenId = spawnWarden(world, -8, 3, { owner: 'player', faction: 'stone' });
  const wardenHealth = world.getComponent(wardenId, 'Health');
  assert(wardenHealth.essentialWarden === true, 'Warden must be flagged as essential unit');

  const moveRes = navSys.assignMoveTarget(world, wardenId, -8, 4);
  assert(moveRes.found === true, 'Warden should pathfind to (-8, 4) adjacent to player vent (-9, 4)');

  // 2. Spawn automated Hauler on Player Island (-8, 3) and run full harvest-and-deposit cycle
  const haulerId = spawnResourceHauler(world, -8, 3, {
    owner: 'player',
    speed: 6.0,
    capacity: 50,
    harvestDuration: 0.5,
  });

  const beforeCrystals = getAetherShards(world, 'player');
  for (let i = 0; i < 40; i += 1) {
    world.tick(0.25);
  }

  const afterCrystals = getAetherShards(world, 'player');
  const haulerComp = world.getComponent(haulerId, 'ResourceGatherer');
  assert(
    afterCrystals > beforeCrystals && haulerComp.totalHarvested >= 50,
    `Expected Hauler to harvest & deposit crystals (before=${beforeCrystals}, after=${afterCrystals}, harvested=${haulerComp.totalHarvested})`
  );

  // 3. Verify Hauler can cross an inter-island bridge when local vents are depleted
  for (const gid of world.query(['Position', 'AetherVent'])) {
    const gPos = world.getComponent(gid, 'Position');
    const g = world.getComponent(gid, 'AetherVent');
    // Deplete vents on Island 1 (q < -3), leave Island 2 vents full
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

  const remoteTarget = resSys.findBestReachableVent(world, -8, 3);
  assert(
    remoteTarget && remoteTarget.pathResult.found,
    'Hauler must locate reachable Aether Vent on Island 2 across newly built bridge'
  );

  print('✓ G4 Warden, Haulers/Transports & Aether Shard Economy tests passed.');
}

runG4Tests();
