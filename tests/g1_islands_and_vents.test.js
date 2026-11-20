// Gate G1 Verification Suite: Floating Islands, Elevation Rims & Aether Vents
import { World } from '../src/ecs/World.js';
import { IsometricGrid, tileKey } from '../src/grid/IsometricGrid.js';
import {
  IslandGenerator,
  AetherVentSystem,
  getTileRecord,
} from '../src/world/IslandGenerator.js';
import { FACTIONS, STRUCTURE_CATALOG, UNIVERSAL_ENERGY_TYPE } from '../src/ecs/components.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G1 ASSERTION FAILED] ${message}`);
  }
}

function runG1Tests() {
  const world = new World();
  const grid = new IsometricGrid();
  const generator = new IslandGenerator(grid, { seed: 1997 });

  const summary = generator.generateArchipelago(world);
  assert(summary.islandCount === 4, `Expected 4 floating islands, got ${summary.islandCount}`);
  assert(summary.tileCount > 60, `Expected >60 archipelago tiles, got ${summary.tileCount}`);
  assert(summary.ventCount >= 6, `Expected >=6 Aether Vents, got ${summary.ventCount}`);

  // Verify deterministic repeatability with same seed
  const worldB = new World();
  const summaryB = new IslandGenerator(grid, { seed: 1997 }).generateArchipelago(worldB);
  assert(summaryB.tileCount === summary.tileCount, 'Seeded island generator must be deterministic');

  // Verify rim detection and sky gaps between islands
  const playerCenter = getTileRecord(world, -8, 3);
  assert(playerCenter && playerCenter.islandId === 1, 'Player island center (-8,3) must exist');
  const centerTileComp = world.getComponent(playerCenter.islandTileId, 'IslandTile');
  assert(!centerTileComp.isRim, 'Island center tile should not be marked as rim');

  const islands = world.getResource('islands');
  for (const [id, meta] of islands.entries()) {
    assert(meta.rimTileKeys.length >= 6, `Island ${id} must have rim tiles for bridge anchoring`);
    for (const rimKey of meta.rimTileKeys) {
      const rec = summary.tileIndex.get(rimKey);
      const comp = world.getComponent(rec.islandTileId, 'IslandTile');
      assert(comp.isRim === true, `Rim tile ${rimKey} must have isRim=true`);
    }
  }

  // Verify sky void exists between Island 1 (-8,3) and Island 2 (0,-4)
  const midSky = getTileRecord(world, -3, 0);
  assert(midSky === null, 'Sky gap (-3,0) between islands must be empty prior to bridge construction');

  // Verify AetherVentSystem pulse and regeneration
  world.addSystem(new AetherVentSystem(), 10);
  const ventIds = world.query(['Position', 'AetherVent']);
  const firstVent = world.getComponent(ventIds[0], 'AetherVent');
  firstVent.crystals = 500;
  const oldPhase = firstVent.pulsePhase;
  world.tick(1.0);
  assert(firstVent.crystals > 500, 'Aether Vent should regenerate crystals over time');
  assert(firstVent.pulsePhase !== oldPhase, 'Aether Vent pulsePhase should advance');

  // Verify Faction & Structure catalog integrity
  assert(UNIVERSAL_ENERGY_TYPE === 'aether', 'Neutral Aether energy must be the universal power source per Design §2.1');
  assert(Object.values(FACTIONS).every((f) => f.universalPower === false), 'No elemental faction may carry universal power');
  assert(STRUCTURE_CATALOG.generator.canBuildOnBridge === true, 'Power generators must be buildable on bridges per Design §2.1');
  assert(STRUCTURE_CATALOG.tower.canBuildOnBridge === true, 'Turrets must be buildable on bridges per Design §2.1');

  print('✓ G1 Floating Islands, Elevation Rims & Aether Vents tests passed.');
}

runG1Tests();
