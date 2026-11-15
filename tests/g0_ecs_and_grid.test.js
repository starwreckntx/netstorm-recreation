// Gate G0 Verification Suite: ECS Kernel, Dual-Mode Isometric Grid & Steer Continuity
import { World } from '../src/ecs/World.js';
import { IsometricGrid, tileKey, parseTileKey } from '../src/grid/IsometricGrid.js';
import { steerConfig, updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G0 ASSERTION FAILED] ${message}`);
  }
}

function runG0Tests() {
  // 1. ECS World Entity Lifecycle & Component Queries
  const world = new World();
  const e1 = world.createEntity('island_tile');
  const e2 = world.createEntity('storm_geyser');
  const e3 = world.createEntity('sun_cannon');

  assert(world.hasEntity(e1) && world.hasEntity(e2) && world.hasEntity(e3), 'Entities should exist after creation');
  assert(world.getEntityTag(e2) === 'storm_geyser', 'Entity tag should match');

  world.addComponent(e1, 'Position', { q: 0, r: 0, elevation: 1 });
  world.addComponent(e1, 'IslandTile', { islandId: 1, rim: false });

  world.addComponent(e2, 'Position', { q: 2, r: -1, elevation: 1 });
  world.addComponent(e2, 'StormGeyser', { crystals: 500 });

  world.addComponent(e3, 'Position', { q: 1, r: 1, elevation: 1 });
  world.addComponent(e3, 'Attack', { range: 4, damage: 25 });
  world.addComponent(e3, 'EnergyConsumer', { requiredType: 'sun', powered: false });

  const positioned = world.query(['Position']);
  assert(positioned.length === 3, `Expected 3 positioned entities, got ${positioned.length}`);

  const nonGeyserPositioned = world.query(['Position'], { without: ['StormGeyser'] });
  assert(nonGeyserPositioned.length === 2 && !nonGeyserPositioned.includes(e2), 'Exclusion query should omit StormGeyser');

  const attackers = world.query(['Position', 'Attack', 'EnergyConsumer']);
  assert(attackers.length === 1 && attackers[0] === e3, 'Multi-component query should return e3');

  // 2. Deterministic System Ordering & Tick Execution
  const callOrder = [];
  world.addSystem({
    name: 'LateSystem',
    update(w, dt) {
      callOrder.push(`late:${dt}`);
    },
  }, 20);
  world.addSystem({
    name: 'EarlySystem',
    update(w, dt) {
      callOrder.push(`early:${dt}`);
    },
  }, 5);

  world.tick(0.5);
  assert(callOrder[0] === 'early:0.5' && callOrder[1] === 'late:0.5', 'Systems must execute in ascending priority order');
  assert(world.tickCount === 1 && Math.abs(world.elapsedTime - 0.5) < 1e-6, 'Tick count and elapsedTime should advance');

  // 3. Snapshot Serialization & Deserialization
  const snap = world.serialize();
  const world2 = new World();
  world2.deserialize(snap);
  assert(world2.query(['Position', 'Attack']).length === 1, 'Deserialized world must preserve components');
  world.destroyEntity(e2);
  assert(!world.hasEntity(e2) && world.query(['StormGeyser']).length === 0, 'Destroyed entity must be removed from queries');

  // 4. Dual-Mode Isometric Grid Math (Hexagonal vs Square Isometric)
  const grid = new IsometricGrid({ originX: 500, originY: 300 });
  updateSteerConfig({ gridTopology: 'hex-isometric' });
  assert(grid.topology === 'hex-isometric', 'Grid should reflect hex-isometric steer topology');

  const hexNeighbors = grid.getNeighbors(0, 0);
  assert(hexNeighbors.length === 6, `Hex-isometric tile must have 6 neighbors, got ${hexNeighbors.length}`);
  for (const n of hexNeighbors) {
    assert(grid.distance(0, 0, n.q, n.r) === 1, 'Each hex neighbor must be at axial distance 1');
  }

  // Round-trip projection test in hex-isometric mode
  const testCoords = [
    { q: 0, r: 0, elev: 0 },
    { q: 3, r: -2, elev: 1 },
    { q: -4, r: 5, elev: 2 },
    { q: 7, r: 3, elev: 0 },
  ];
  for (const tc of testCoords) {
    const scr = grid.gridToScreen(tc.q, tc.r, tc.elev);
    assert(Number.isInteger(scr.x) && Number.isInteger(scr.y), 'Screen coordinates must snap to integers per Blueprint §3.1/§7.1');
    const back = grid.screenToGrid(scr.rawX, scr.rawY, tc.elev);
    assert(back.q === tc.q && back.r === tc.r, `Hex round-trip mismatch for (${tc.q},${tc.r}): got (${back.q},${back.r})`);
  }

  // Rotation in hex-isometric (6 steps = 360 deg identity)
  let rot = { dq: 2, dr: -1 };
  for (let i = 0; i < 6; i += 1) {
    rot = grid.rotateOffset(rot.dq, rot.dr, 1);
  }
  assert(rot.dq === 2 && rot.dr === -1, '6 hex rotation steps must return to original offset');

  // Switch live via Steer to square-isometric
  updateSteerConfig({ gridTopology: 'square-isometric' });
  assert(grid.topology === 'square-isometric', 'Grid must dynamically switch to square-isometric');
  const sqNeighbors = grid.getNeighbors(0, 0, false);
  const sqDiagNeighbors = grid.getNeighbors(0, 0, true);
  assert(sqNeighbors.length === 4, 'Square-isometric cardinal neighbors must be 4');
  assert(sqDiagNeighbors.length === 8, 'Square-isometric diagonal neighbors must be 8');

  for (const tc of testCoords) {
    const scr = grid.gridToScreen(tc.q, tc.r, tc.elev);
    const back = grid.screenToGrid(scr.rawX, scr.rawY, tc.elev);
    assert(back.q === tc.q && back.r === tc.r, `Square round-trip mismatch for (${tc.q},${tc.r})`);
  }

  // Restore default steer topology
  updateSteerConfig({ gridTopology: DEFAULT_STEER_CONFIG.gridTopology });
  const parsed = parseTileKey(tileKey(-3, 8));
  assert(parsed.q === -3 && parsed.r === 8, 'tileKey/parseTileKey round-trip must match');

  print('✓ G0 ECS Kernel, Dual-Mode Isometric Grid & Steer Continuity tests passed.');
}

runG0Tests();
