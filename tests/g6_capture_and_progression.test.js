// Gate G6 Verification Suite: Warden Capture, Altar Binding & Tech Progression
import { World } from '../src/ecs/World.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { IslandGenerator } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { AStarPathfinder, NavigationSystem } from '../src/pathfinding/AStarPathfinder.js';
import {
  ResourceGatheringSystem,
  initEconomy,
  spawnWarden,
  spawnResourceHauler,
} from '../src/systems/ResourceGatheringSystem.js';
import {
  EnergyManagementSystem,
  constructStructure,
} from '../src/systems/EnergyManagementSystem.js';
import { CombatSystem } from '../src/systems/CombatSystem.js';
import { WardenBindingSystem } from '../src/systems/WardenBindingSystem.js';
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
  const captureSys = new WardenBindingSystem(grid, pathfinder);
  const progSys = new ProgressionSystem(grid, { aiEnabled: false });

  world.addSystem(bridgeSys, 15);
  world.addSystem(navSys, 20);
  world.addSystem(resSys, 25);
  world.addSystem(energySys, 30);
  world.addSystem(combatSys, 35);
  world.addSystem(captureSys, 40);
  world.addSystem(progSys, 45);

  // 1. Build Player Altar at (-8, 2), Aether Generator at (-6, 1), and Stone Mortar at (-5, 1) leaving bridgehead (-5, 0) open
  const altarRes = constructStructure(world, grid, -8, 2, 'altar', { owner: 'player', faction: 'stone' });
  const genRes = constructStructure(world, grid, -6, 1, 'generator', { owner: 'player', faction: 'stone' });
  const towerRes = constructStructure(world, grid, -5, 1, 'tower', { owner: 'player', faction: 'stone' });
  assert(altarRes.ok && genRes.ok && towerRes.ok, 'Player Altar, Generator, and Stone Mortar must build cleanly');

  // 2. Build bridge off (-5, 0) to (-4, 0), (-4, -1), and (-3, -1) where enemy Warden stands
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  bridgeSys.placePiece(world, -4, 0, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -4, -1, { piece: singlePad, instantSolid: true });
  bridgeSys.placePiece(world, -3, -1, { piece: singlePad, instantSolid: true });

  // 3. Spawn Player Warden at (-8, 3), Player Transport/Hauler at (-6, 2), and Enemy Warden at (-3, -1)
  const playerWardenId = spawnWarden(world, -8, 3, { owner: 'player', faction: 'stone' });
  const transportId = spawnResourceHauler(world, -6, 2, { owner: 'player', speed: 8.0 });
  const enemyWardenId = spawnWarden(world, -3, -1, { owner: 'enemy', faction: 'thunder', maxHp: 30 });

  assert(playerWardenId && transportId && enemyWardenId, 'Wardens and Transport must spawn');

  // 4. Run simulation:
  //    - Powered Stone Mortar stuns enemy Warden at (-3, -1)
  //    - WardenBindingSystem automatically dispatches Transport from (-6, 2)
  //    - Transport picks up stunned enemy Warden and carries them to Player Altar at (-8, 2)
  //    - Altar completes 3.0s Binding Ritual
  //    - ProgressionSystem unlocks Tier 2 "Aspect Awakening" technology and records match victory!
  for (let i = 0; i < 80; i += 1) {
    world.tick(0.25);
  }

  const enemyWardenComp = world.getComponent(enemyWardenId, 'Warden');
  assert(
    enemyWardenComp.state === 'bound',
    `Expected enemy Warden to be 'bound' at Altar, got state='${enemyWardenComp.state}'`
  );

  const altarComp = world.getComponent(altarRes.entityId, 'Altar');
  assert(altarComp.bindingsCount === 1, `Altar bindingsCount should be 1, got ${altarComp.bindingsCount}`);

  const playerProg = progSys.getProgression(world, 'player');
  assert(
    playerProg.tier === 2 && playerProg.bindings === 1,
    `Player tech progression should unlock Tier 2 on binding, got tier=${playerProg.tier}`
  );

  const matchResult = world.getResource('matchResult');
  assert(
    matchResult && matchResult.status === 'victory' && matchResult.winner === 'player',
    'Match result must declare player victory after enemy Warden binding'
  );

  print('✓ G6 Warden Capture, Altar Binding & Tech Progression tests passed.');
}

runG6Tests();
