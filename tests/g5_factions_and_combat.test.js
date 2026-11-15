// Gate G5 Verification Suite: Elemental Factions, Energy Grid & Stationary Combat Structures
import { World } from '../src/ecs/World.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { IslandGenerator } from '../src/world/IslandGenerator.js';
import { BridgeBuildingSystem, BRIDGE_PIECE_CATALOG } from '../src/systems/BridgeBuildingSystem.js';
import { initEconomy, spawnHighPriest } from '../src/systems/ResourceGatheringSystem.js';
import {
  EnergyManagementSystem,
  constructStructure,
} from '../src/systems/EnergyManagementSystem.js';
import { CombatSystem } from '../src/systems/CombatSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G5 ASSERTION FAILED] ${message}`);
  }
}

function runG5Tests() {
  const world = new World();
  const grid = new IsometricGrid();
  const islandGen = new IslandGenerator(grid, { seed: 1997 });
  islandGen.generateArchipelago(world);
  initEconomy(world, { startingCrystals: 2000 });

  const bridgeSys = new BridgeBuildingSystem(grid, { seed: 42 });
  const energySys = new EnergyManagementSystem(grid);
  const combatSys = new CombatSystem(grid);

  world.addSystem(bridgeSys, 15);
  world.addSystem(energySys, 30);
  world.addSystem(combatSys, 35);

  // 1. Place a bridge tile off Player Island rim (-5, 0) at (-4, 0) and build a Wind Tower on the bridge
  const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
  bridgeSys.placePiece(world, -4, 0, { piece: singlePad, instantSolid: true });

  const towerBuild = constructStructure(world, grid, -4, 0, 'tower', {
    owner: 'player',
    faction: 'wind',
  });
  assert(towerBuild.ok === true && towerBuild.builtOnBridge === true, 'Should allow building offensive turret on a bridge tile per Blueprint §2.1');

  // Verify Workshop CANNOT be built on a bridge tile
  bridgeSys.placePiece(world, -3, -1, { piece: singlePad, instantSolid: true });
  const invalidBridgeWorkshop = constructStructure(world, grid, -3, -1, 'workshop', {
    owner: 'player',
    faction: 'sun',
  });
  assert(invalidBridgeWorkshop.ok === false, 'Workshops must require island bedrock and reject bridge placement');

  // 2. Verify unpowered tower does not fire before an EnergySource is placed
  const towerConsumer = world.getComponent(towerBuild.entityId, 'EnergyConsumer');
  world.tick(0.1);
  assert(towerConsumer.powered === false, 'Tower without nearby EnergySource must be unpowered');

  // 3. Build a Universal Sun Temple Generator on Island 1 rim (-5, 0) within radius 3 of the Wind Tower at (-4, 0)
  const genBuild = constructStructure(world, grid, -5, 0, 'generator', {
    owner: 'player',
    faction: 'sun',
  });
  assert(genBuild.ok === true, 'Should build Sun Generator Temple on Island 1');
  world.tick(0.1);
  assert(
    towerConsumer.powered === true && towerConsumer.poweredByEntityId === genBuild.entityId,
    'Sun Generator must universally power nearby Wind Tower per Blueprint §2.1'
  );

  // 4. Spawn an enemy High Priest within attack range of the powered tower and verify combat stunning!
  const enemyPriestId = spawnHighPriest(world, -2, -2, {
    owner: 'enemy',
    faction: 'thunder',
    maxHp: 35,
  });

  // Tick until tower fires twice and reduces enemy High Priest HP to 0 -> stunned state
  for (let i = 0; i < 12; i += 1) {
    world.tick(0.25);
  }

  const enemyPriestComp = world.getComponent(enemyPriestId, 'Priest');
  assert(
    world.hasEntity(enemyPriestId) && enemyPriestComp.state === 'stunned',
    `Enemy High Priest reduced to 0 HP must enter 'stunned' state for capture, got ${enemyPriestComp.state}`
  );

  print('✓ G5 Elemental Factions, Energy Grid & Stationary Combat Structures tests passed.');
}

runG5Tests();
