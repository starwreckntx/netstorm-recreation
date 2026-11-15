// Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation — Blueprint §6.1–6.5
// Implements A* adapted for hexagonal & square isometric grids, bridge stability traversal
// weights, high-cost blocking structure evaluation, real-time path recalculation on bridge
// collapse/construction, and local steering separation for mobile units.

import { tileKey } from '../grid/IsometricGrid.js';

export class AStarPathfinder {
  constructor(grid) {
    this.grid = grid;
  }

  /**
   * Evaluates whether tile (q, r) can be traversed and returns its step cost.
   * Per Blueprint §6.3–6.5:
   * - Empty sky tiles and crumbling bridges are impassable.
   * - Solid bridges have cost 1.0, stabilizing 1.25, cracked 1.5.
   * - Stationary structures block movement unless `allowHighCostObstacles` is enabled (cost +18).
   */
  getTileTraversal(world, q, r, options = {}) {
    const tileIndex = world.getResource('tileIndex');
    if (!tileIndex) {
      return { walkable: false, cost: Infinity, blockedByStructureId: null };
    }

    const key = tileKey(q, r);
    const rec = tileIndex.get(key);
    if (!rec) {
      return { walkable: false, cost: Infinity, blockedByStructureId: null };
    }

    const isGoal = options.goalQ === q && options.goalR === r;
    const isStart = options.startQ === q && options.startR === r;

    let baseCost = 1.0;
    let hasSurface = false;

    if (rec.islandTileId && world.hasEntity(rec.islandTileId)) {
      hasSurface = true;
      baseCost = 1.0;
    } else if (rec.bridgeTileId && world.hasEntity(rec.bridgeTileId)) {
      const bridge = world.getComponent(rec.bridgeTileId, 'BridgeTile');
      if (!bridge || bridge.state === 'crumbling') {
        return { walkable: false, cost: Infinity, blockedByStructureId: null };
      }
      hasSurface = true;
      baseCost = bridge.traversalCost || (bridge.state === 'solid' ? 1.0 : 1.5);
    }

    if (!hasSurface) {
      return { walkable: false, cost: Infinity, blockedByStructureId: null };
    }

    // Check geyser obstacle (walkable if it's the goal/start and allowGoalOnOccupied is set)
    if (rec.geyserId && !isStart && !(isGoal && options.allowGoalOnOccupied)) {
      return { walkable: false, cost: Infinity, blockedByStructureId: null };
    }

    // Check structure obstacle (Blueprint §6.5)
    if (rec.structureId && world.hasEntity(rec.structureId) && !isStart) {
      if (isGoal && options.allowGoalOnOccupied) {
        return { walkable: true, cost: baseCost, blockedByStructureId: null };
      }
      if (options.allowHighCostObstacles) {
        const highCost = options.obstacleStructureCost ?? 18.0;
        return {
          walkable: true,
          cost: baseCost + highCost,
          blockedByStructureId: rec.structureId,
        };
      }
      return {
        walkable: false,
        cost: Infinity,
        blockedByStructureId: rec.structureId,
      };
    }

    return {
      walkable: true,
      cost: baseCost,
      blockedByStructureId: null,
    };
  }

  /**
   * Finds the optimal path from (startQ, startR) to (goalQ, goalR) across islands and bridges.
   * Returns `{ found, path: [{q, r}], totalCost, blockedByStructureIds: number[] }`.
   */
  findPath(world, startQ, startR, goalQ, goalR, options = {}) {
    const maxIterations = options.maxIterations ?? 2048;
    const startKey = tileKey(startQ, startR);
    const goalKey = tileKey(goalQ, goalR);

    if (startKey === goalKey) {
      return {
        found: true,
        path: [{ q: startQ, r: startR }],
        totalCost: 0,
        blockedByStructureIds: [],
      };
    }

    const evalOpts = {
      ...options,
      startQ,
      startR,
      goalQ,
      goalR,
    };

    const goalCheck = this.getTileTraversal(world, goalQ, goalR, evalOpts);
    if (!goalCheck.walkable) {
      // If goal itself is occupied and `allowAdjacentGoal` is true, pick best walkable neighbor of goal
      if (options.allowAdjacentGoal) {
        return this.findPathToAdjacent(world, startQ, startR, goalQ, goalR, options);
      }
      return { found: false, path: [], totalCost: Infinity, blockedByStructureIds: [] };
    }

    const openSet = new Map();
    const closedSet = new Set();
    const cameFrom = new Map();
    const gScore = new Map();
    const fScore = new Map();
    const stepBlockedBy = new Map();

    gScore.set(startKey, 0);
    const initialH = this.grid.distance(startQ, startR, goalQ, goalR);
    fScore.set(startKey, initialH);
    openSet.set(startKey, { q: startQ, r: startR, f: initialH });

    let iterations = 0;

    while (openSet.size > 0 && iterations < maxIterations) {
      iterations += 1;

      // Select node in openSet with lowest fScore
      let currentKey = null;
      let currentNode = null;
      for (const [k, node] of openSet.entries()) {
        if (!currentNode || node.f < currentNode.f) {
          currentKey = k;
          currentNode = node;
        }
      }

      if (currentKey === goalKey) {
        const path = [];
        const blockedIds = [];
        let traceKey = goalKey;
        while (traceKey) {
          const [qStr, rStr] = traceKey.split(',');
          path.push({ q: Number(qStr), r: Number(rStr) });
          if (stepBlockedBy.has(traceKey)) {
            blockedIds.push(stepBlockedBy.get(traceKey));
          }
          traceKey = cameFrom.get(traceKey) || null;
        }
        path.reverse();
        blockedIds.reverse();
        return {
          found: true,
          path,
          totalCost: Math.round(gScore.get(goalKey) * 1000) / 1000,
          blockedByStructureIds: blockedIds,
        };
      }

      openSet.delete(currentKey);
      closedSet.add(currentKey);

      const neighbors = this.grid.getNeighbors(currentNode.q, currentNode.r);
      for (const n of neighbors) {
        const nKey = tileKey(n.q, n.r);
        if (closedSet.has(nKey)) continue;

        const trav = this.getTileTraversal(world, n.q, n.r, evalOpts);
        if (!trav.walkable) continue;

        const tentativeG = gScore.get(currentKey) + trav.cost;
        const prevG = gScore.has(nKey) ? gScore.get(nKey) : Infinity;

        if (tentativeG < prevG) {
          cameFrom.set(nKey, currentKey);
          gScore.set(nKey, tentativeG);
          if (trav.blockedByStructureId) {
            stepBlockedBy.set(nKey, trav.blockedByStructureId);
          } else {
            stepBlockedBy.delete(nKey);
          }
          const h = this.grid.distance(n.q, n.r, goalQ, goalR);
          const f = tentativeG + h;
          fScore.set(nKey, f);
          openSet.set(nKey, { q: n.q, r: n.r, f });
        }
      }
    }

    return { found: false, path: [], totalCost: Infinity, blockedByStructureIds: [] };
  }

  /**
   * Finds shortest path to any walkable tile immediately adjacent to (targetQ, targetR).
   */
  findPathToAdjacent(world, startQ, startR, targetQ, targetR, options = {}) {
    const neighbors = this.grid.getNeighbors(targetQ, targetR);
    let bestResult = { found: false, path: [], totalCost: Infinity, blockedByStructureIds: [] };

    for (const n of neighbors) {
      const res = this.findPath(world, startQ, startR, n.q, n.r, {
        ...options,
        allowAdjacentGoal: false,
      });
      if (res.found && res.totalCost < bestResult.totalCost) {
        bestResult = res;
      }
    }
    return bestResult;
  }
}

/**
 * Navigation & Local Steering System (Blueprint §6.5 & §6.5.1)
 * Moves entities with `Position` + `Movement`, triggers real-time path recalculation
 * when bridges collapse or structures block their active path, and applies local
 * steering separation when units share narrow bridge tiles.
 */
export class NavigationSystem {
  constructor(pathfinder) {
    this.name = 'NavigationSystem';
    this.pathfinder = pathfinder;
    this.topologyDirty = false;
  }

  init(world) {
    world.setResource('pathfinder', this.pathfinder);
    world.setResource('navigationSystem', this);
    world.on('bridge:changed', () => {
      this.topologyDirty = true;
    });
    world.on('structure:changed', () => {
      this.topologyDirty = true;
    });
  }

  assignMoveTarget(world, entityId, targetQ, targetR, options = {}) {
    const pos = world.getComponent(entityId, 'Position');
    const mov = world.getComponent(entityId, 'Movement');
    if (!pos || !mov) return { found: false, path: [] };

    const result = this.pathfinder.findPath(world, pos.q, pos.r, targetQ, targetR, options);
    if (result.found) {
      mov.path = result.path;
      mov.pathIndex = result.path.length > 1 ? 1 : 0;
      const last = result.path[result.path.length - 1];
      mov.targetQ = last.q;
      mov.targetR = last.r;
      mov.blockedByStructureId = result.blockedByStructureIds[0] || null;
    } else {
      mov.path = [];
      mov.pathIndex = 0;
      mov.targetQ = null;
      mov.targetR = null;
    }
    return result;
  }

  update(world, dt) {
    const movers = world.query(['Position', 'Movement']);

    // If a bridge was built/destroyed this frame, validate active unit paths
    if (this.topologyDirty) {
      this.topologyDirty = false;
      for (const id of movers) {
        const pos = world.getComponent(id, 'Position');
        const mov = world.getComponent(id, 'Movement');
        if (!mov.path || mov.path.length === 0 || mov.targetQ === null) continue;

        let pathInvalid = false;
        let prev = { q: pos.q, r: pos.r };
        for (let i = mov.pathIndex; i < mov.path.length; i += 1) {
          const step = mov.path[i];
          const isSame = prev.q === step.q && prev.r === step.r;
          const isNeighbor = isSame || this.pathfinder.grid
            .getNeighbors(prev.q, prev.r)
            .some((n) => n.q === step.q && n.r === step.r);
          if (!isNeighbor) {
            pathInvalid = true;
            break;
          }
          const check = this.pathfinder.getTileTraversal(world, step.q, step.r, {
            goalQ: mov.targetQ,
            goalR: mov.targetR,
            allowGoalOnOccupied: true,
          });
          if (!check.walkable) {
            pathInvalid = true;
            break;
          }
          prev = step;
        }

        if (pathInvalid) {
          const reroute = this.pathfinder.findPath(world, pos.q, pos.r, mov.targetQ, mov.targetR, {
            allowAdjacentGoal: true,
          });
          if (reroute.found) {
            mov.path = reroute.path;
            mov.pathIndex = reroute.path.length > 1 ? 1 : 0;
          } else {
            mov.path = [];
            mov.pathIndex = 0;
            world.emit('navigation:unreachable', { entityId: id, targetQ: mov.targetQ, targetR: mov.targetR });
          }
        }
      }
    }

    // Advance units along their A* waypoint path & apply local steering separation
    for (const id of movers) {
      const pos = world.getComponent(id, 'Position');
      const mov = world.getComponent(id, 'Movement');
      if (mov.repathCooldown > 0) {
        mov.repathCooldown = Math.max(0, mov.repathCooldown - dt);
      }

      if (!mov.path || mov.pathIndex >= mov.path.length) {
        pos.visualQ = pos.q;
        pos.visualR = pos.r;
        continue;
      }

      const nextNode = mov.path[mov.pathIndex];
      const check = this.pathfinder.getTileTraversal(world, nextNode.q, nextNode.r, {
        goalQ: mov.targetQ,
        goalR: mov.targetR,
        allowGoalOnOccupied: true,
      });

      if (!check.walkable) {
        // Immediate obstacle encountered on next step -> recalculate
        if (mov.targetQ !== null && mov.repathCooldown <= 0) {
          mov.repathCooldown = 0.5;
          this.assignMoveTarget(world, id, mov.targetQ, mov.targetR, { allowAdjacentGoal: true });
        } else {
          mov.path = [];
          mov.pathIndex = 0;
        }
        continue;
      }

      const dq = nextNode.q - pos.visualQ;
      const dr = nextNode.r - pos.visualR;
      const dist = Math.hypot(dq, dr);
      const stepDist = (mov.speed / Math.max(0.8, check.cost)) * dt;

      if (dist <= stepDist || dist < 1e-3) {
        pos.q = nextNode.q;
        pos.r = nextNode.r;
        pos.visualQ = nextNode.q;
        pos.visualR = nextNode.r;
        mov.pathIndex += 1;
      } else {
        pos.visualQ += (dq / dist) * stepDist;
        pos.visualR += (dr / dist) * stepDist;
      }
    }

    // Local steering avoidance for co-located mobile units (Blueprint §6.5)
    for (let i = 0; i < movers.length; i += 1) {
      const idA = movers[i];
      const posA = world.getComponent(idA, 'Position');
      const movA = world.getComponent(idA, 'Movement');
      let steerX = 0;
      let steerY = 0;

      for (let j = 0; j < movers.length; j += 1) {
        if (i === j) continue;
        const idB = movers[j];
        const posB = world.getComponent(idB, 'Position');
        const dq = posA.visualQ - posB.visualQ;
        const dr = posA.visualR - posB.visualR;
        const d = Math.hypot(dq, dr);
        if (d < 0.45) {
          const angle = d > 1e-3 ? Math.atan2(dr, dq) : (idA > idB ? 0.6 : -2.5);
          steerX += Math.cos(angle) * 6;
          steerY += Math.sin(angle) * 4;
        }
      }

      movA.localSteerOffset = {
        x: Math.round(steerX),
        y: Math.round(steerY),
      };
    }
  }
}
