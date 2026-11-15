// Gate G0 Entry Point — Bootstraps ECS World, IsometricGrid, and Steer HUD
// (Expanded across G1–G7 with full island generation, bridges, pathfinding, economy, combat, capture & audio)

import { World } from './ecs/World.js';
import { IsometricGrid } from './grid/IsometricGrid.js';
import { steerConfig, GATE_META, updateSteerConfig } from './config/steerConfig.js';

export function createBootstrapSession() {
  const world = new World();
  const grid = new IsometricGrid();
  world.setResource('grid', grid);
  world.setResource('steer', steerConfig);
  return { world, grid, steerConfig, GATE_META, updateSteerConfig };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.netstormSession = createBootstrapSession();
}
