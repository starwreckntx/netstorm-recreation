// Gate G6 Verification Suite: High Priest Capture, Altar Sacrifice & Tech Progression
import { World } from '../src/ecs/World.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { IslandGenerator } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { AStarPathfinder, NavigationSystem } from '../src/pathfinding/AStarPathfinder.js';
import {
  ResourceGatheringSystem,
  initEconomy,
  spawnHighPriest,
  spawnResourceGolem,
} from '../src/systems/ResourceGatheringSystem.js';
import {
  EnergyManagementSystem,
  constructStructure,
} from '../src/systems/EnergyManagementSystem.js';
import { CombatSystem } from '../src/systems/CombatSystem.js';
import { PriestCaptureSystem } from '../src/systems/PriestCaptureSystem.js';
import { ProgressionSystem } from '../src/systems/ProgressionSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G6 ASSERTION FAILED] ${message}`);
  }
}

function runG6Tests() {
  const world = new World();
  const grid = new IsometricGrid();
  const islandGen = new IslandGenerator(grid, { seed: 1997 });
  islandGen.generateArchipelago(world);
  initEconomy(world, { startingCrystals: 2000 });

  const bridgeSys = new BridgeBuildingSystem(grid, { seed: 42 });
  const pathfinder = new AStarPathfinder(grid);
  const navSys = new NavigationSystem(pathfinder);
  const resSys = new ResourceGatheringSystem(grid, pathfinder);
  const energySys = new EnergyManagementSystem(grid);
  const combatSys = new CombatSystem(grid);
  const captureSys = new PriestCaptureSystem(grid, pathfinder);
  const progSys = new ProgressionSystem(grid, { aiEnabled: false });

  world.addSystem(bridgeSys, 15);
  world.addSystem(navSys, 20);
  world.addSystem(resSys, 25);
  world.addSystem(energySys, 30);
  world.addSystem(combatSys, 35);
  world.addSystem(captureSys, 40);
  world.addSystem(progSys, 45);

  // 1. Build Player Altar at (-8, 2), Sun Generator at (-6, 1), and Sun Cannon at (-5, 1) leaving bridgehead (-5, 0) open
  const altarRes = constructStructure(world, grid, -8, 2, 'altar', { owner: 'player', faction: 'sun' });
  const genRes = constructStructure(world, grid, -6, 1, 'generator', { owner: 'player', faction: 'sun' });
  const towerRes = constructStructure(world, grid, -5, 1, 'tower', { owner: 'player', faction: 'sun' });
  assert(altarRes.ok && genRes.ok && towerRes.ok, 'Player Altar, Generator, and Sun Cannon must build cleanly');

  // 2. Build bridge off (-5, 0) to (-4, 0), (-4, -1), and (-3, -1) where enemy High Priest stands
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  bridgeSys.placePiece(world, -4, 0, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -4, -1, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -3, -1, { piece: singlePad, instantSolid: true });

  // 3. Spawn Player High Priest at (-8, 3), Player Transport/Golem at (-6, 2), and Enemy High Priest at (-3, -1)
  const playerPriestId = spawnHighPriest(world, -8, 3, { owner: 'player', faction: 'sun' });
  const transportId = spawnResourceGolem(world, -6, 2, { owner: 'player', speed: 8.0 });
  const enemyPriestId = spawnHighPriest(world, -3, -1, { owner: 'enemy', faction: 'thunder', maxHp: 30 });

  assert(playerPriestId && transportId && enemyPriestId, 'Priests and Transport must spawn');

  // 4. Run simulation:
  //    - Powered Sun Cannon stuns enemy High Priest at (-3, -1)
  //    - PriestCaptureSystem automatically dispatches Transport from (-6, 2)
  //    - Transport picks up stunned enemy High Priest and carries them to Player Altar at (-8, 2)
  //    - Altar completes 3.0s Sacrifice Ritual
  //    - ProgressionSystem unlocks Tier 2 "Fury Awakening" technology and records match victory!
  for (let i = 0; i < 80; i += 1) {
    world.tick(0.25);
  }

  const enemyPriestComp = world.getComponent(enemyPriestId, 'Priest');
  assert(
    enemyPriestComp.state === 'sacrificed',
    `Expected enemy High Priest to be 'sacrificed' at Altar, got state='${enemyPriestComp.state}'`
  );

  const altarComp = world.getComponent(altarRes.entityId, 'Altar');
  assert(altarComp.sacrificesCount === 1, `Altar sacrificesCount should be 1, got ${altarComp.sacrificesCount}`);

  const playerProg = progSys.getProgression(world, 'player');
  assert(
    playerProg.tier === 2 && playerProg.sacrifices === 1,
    `Player tech progression should unlock Tier 2 on sacrifice, got tier=${playerProg.tier}`
  );

  const matchResult = world.getResource('matchResult');
  assert(
    matchResult && matchResult.status === 'victory' && matchResult.winner === 'player',
    'Match result must declare player victory after enemy High Priest sacrifice'
  );

  print('✓ G6 High Priest Capture, Altar Sacrifice & Tech Progression tests passed.');
}

runG6Tests();
