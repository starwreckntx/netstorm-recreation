// Tetromino-Style Bridge-Building & Structural Stability System — Design §1, §2.1, §4.2, §5
// Manages randomized polyomino bridge pieces, rotation in hex/square topologies,
// placement & island-rim anchoring, stability transitions (cracked -> stabilizing -> solid),
// unconnected bridge decay, and the inter-island connectivity graph.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import {
  createPositionComponent,
  createBridgeTileComponent,
  createHealthComponent,
} from '../ecs/components.js';
import { createSeededRng } from '../world/IslandGenerator.js';

export const BRIDGE_PIECE_CATALOG = [
  {
    id: 'span_2',
    name: 'Twin Span',
    cost: 20,
    offsets: [
      { dq: 0, dr: 0 },
      { dq: 1, dr: 0 },
    ],
  },
  {
    id: 'span_3',
    name: 'Sky Causeway',
    cost: 28,
    offsets: [
      { dq: 0, dr: 0 },
      { dq: 1, dr: 0 },
      { dq: 2, dr: 0 },
    ],
  },
  {
    id: 'bend_l',
    name: 'Squall Elbow',
    cost: 26,
    offsets: [
      { dq: 0, dr: 0 },
      { dq: 1, dr: 0 },
      { dq: 1, dr: -1 },
    ],
  },
  {
    id: 'fork_y',
    name: 'Trident Fork',
    cost: 34,
    offsets: [
      { dq: 0, dr: 0 },
      { dq: 1, dr: 0 },
      { dq: 1, dr: -1 },
      { dq: 0, dr: 1 },
    ],
  },
  {
    id: 'arch_s',
    name: 'Zephyr S-Arch',
    cost: 32,
    offsets: [
      { dq: 0, dr: 0 },
      { dq: 1, dr: 0 },
      { dq: 1, dr: -1 },
      { dq: 2, dr: -1 },
    ],
  },
  {
    id: 'pad_single',
    name: 'Keystone Link',
    cost: 12,
    offsets: [
      { dq: 0, dr: 0 },
    ],
  },
];

export class BridgeBuildingSystem {
  constructor(grid, options = {}) {
    this.name = 'BridgeBuildingSystem';
    this.grid = grid;
    this.rng = createSeededRng(options.seed ?? 2025);
    this.queueSize = options.queueSize ?? 3;
    this.pieceQueue = [];
    this.rotationSteps = 0;
    this.placedGroupCounter = 1;
    this.crumbleDuration = options.crumbleDuration ?? 1.0;

    for (let i = 0; i < this.queueSize; i += 1) {
      this.pieceQueue.push(this._drawRandomPiece());
    }
  }

  init(world) {
    this.world = world;
    world.setResource('bridgeSystem', this);
    if (!world.getResource('islandConnectivity')) {
      world.setResource('islandConnectivity', new Map());
    }
  }

  _drawRandomPiece() {
    const idx = Math.floor(this.rng() * BRIDGE_PIECE_CATALOG.length);
    const tpl = BRIDGE_PIECE_CATALOG[idx];
    return {
      ...tpl,
      offsets: tpl.offsets.map((o) => ({ dq: o.dq, dr: o.dr })),
    };
  }

  getActivePiece() {
    return this.pieceQueue[0];
  }

  getQueue() {
    return this.pieceQueue.slice();
  }

  rotateActivePiece(steps = 1) {
    const mod = this.grid.topology === 'hex-isometric' ? 6 : 4;
    this.rotationSteps = (((this.rotationSteps + steps) % mod) + mod) % mod;
    if (this.world) {
      this.world.emit('bridge:rotated', {
        rotationSteps: this.rotationSteps,
        topology: this.grid.topology,
      });
    }
    return this.rotationSteps;
  }

  cycleQueue() {
    if (this.pieceQueue.length > 0) {
      this.pieceQueue.shift();
    }
    this.pieceQueue.push(this._drawRandomPiece());
    this.rotationSteps = 0;
    return this.getActivePiece();
  }

  /**
   * Computes world (q, r) coordinates for a piece placed at (anchorQ, anchorR)
   * with `rotationSteps`.
   */
  getTransformedCoords(anchorQ, anchorR, piece = this.getActivePiece(), rotationSteps = this.rotationSteps) {
    if (!piece || !Array.isArray(piece.offsets)) {
      return [];
    }
    return piece.offsets.map((off) => {
      const rot = this.grid.rotateOffset(off.dq, off.dr, rotationSteps);
      return {
        q: anchorQ + rot.dq,
        r: anchorR + rot.dr,
      };
    });
  }

  /**
   * Validates whether a bridge piece can be placed at (anchorQ, anchorR).
   * Must occupy empty sky tiles and connect adjacent to at least one IslandTile or existing stable/cracked BridgeTile.
   */
  canPlacePiece(world, anchorQ, anchorR, piece = this.getActivePiece(), rotationSteps = this.rotationSteps) {
    const coords = this.getTransformedCoords(anchorQ, anchorR, piece, rotationSteps);
    if (coords.length === 0) {
      return { valid: false, reason: 'Empty bridge piece', coords: [] };
    }

    const tileIndex = world.getResource('tileIndex') || new Map();

    // 1. All target coordinates must be unoccupied sky tiles
    for (const c of coords) {
      const existing = tileIndex.get(tileKey(c.q, c.r));
      if (existing && (existing.islandTileId || existing.bridgeTileId)) {
        return {
          valid: false,
          reason: `Tile (${c.q}, ${c.r}) is already occupied`,
          coords,
        };
      }
    }

    // 2. At least one tile in the piece must neighbor an existing IslandTile or non-crumbling BridgeTile
    let touchesAnchor = false;
    let touchesCrackedBridge = false;
    const touchedIslandIds = new Set();

    for (const c of coords) {
      const neighbors = this.grid.getNeighbors(c.q, c.r);
      for (const n of neighbors) {
        const rec = tileIndex.get(tileKey(n.q, n.r));
        if (!rec) continue;
        if (rec.islandTileId) {
          touchesAnchor = true;
          if (rec.islandId) {
            touchedIslandIds.add(rec.islandId);
          }
        } else if (rec.bridgeTileId) {
          const bComp = world.getComponent(rec.bridgeTileId, 'BridgeTile');
          if (bComp && bComp.state !== 'crumbling') {
            touchesAnchor = true;
            if (bComp.state === 'cracked') {
              touchesCrackedBridge = true;
            }
          }
        }
      }
    }

    if (!touchesAnchor) {
      return {
        valid: false,
        reason: 'Bridge piece must anchor to an island rim or existing bridge',
        coords,
      };
    }

    return {
      valid: true,
      reason: touchesCrackedBridge ? 'Caution: extending from still-cracked bridge' : 'Valid placement',
      touchesCrackedBridge,
      touchedIslandIds: Array.from(touchedIslandIds),
      coords,
    };
  }

  /**
   * Places a bridge piece into `world`, creating `BridgeTile` entities and updating connectivity.
   */
  placePiece(world, anchorQ, anchorR, options = {}) {
    const piece = options.piece || this.getActivePiece();
    const rotationSteps = options.rotationSteps !== undefined ? options.rotationSteps : this.rotationSteps;
    const owner = options.owner || 'player';

    const check = this.canPlacePiece(world, anchorQ, anchorR, piece, rotationSteps);
    if (!check.valid) {
      return { ok: false, reason: check.reason, entityIds: [] };
    }

    let tileIndex = world.getResource('tileIndex');
    if (!tileIndex) {
      tileIndex = new Map();
      world.setResource('tileIndex', tileIndex);
    }

    const groupId = `bridge_group_${this.placedGroupCounter++}`;
    const stabilizeDuration = Number(steerConfig.bridgeStabilizeSeconds) || 4.0;
    const decayDuration = Number(steerConfig.unconnectedBridgeDecaySeconds) || 16.0;
    const createdIds = [];

    // If extending off a still-cracked bridge tile, slightly delay stabilization of adjacent cracked tiles (Design §2.1)
    if (check.touchesCrackedBridge) {
      for (const c of check.coords) {
        for (const n of this.grid.getNeighbors(c.q, c.r)) {
          const rec = tileIndex.get(tileKey(n.q, n.r));
          if (rec && rec.bridgeTileId) {
            const bComp = world.getComponent(rec.bridgeTileId, 'BridgeTile');
            if (bComp && bComp.state === 'cracked') {
              bComp.stabilityTimer = Math.max(0, bComp.stabilityTimer - 0.75);
            }
          }
        }
      }
    }

    for (const c of check.coords) {
      const entityId = world.createEntity('bridge_tile');
      world.addComponent(
        entityId,
        'Position',
        createPositionComponent(c.q, c.r, 1, { layerOrder: 1 })
      );
      world.addComponent(
        entityId,
        'BridgeTile',
        createBridgeTileComponent({
          owner,
          pieceId: groupId,
          state: options.instantSolid ? 'solid' : 'cracked',
          stabilityTimer: options.instantSolid ? stabilizeDuration : 0,
          stabilizeDuration,
          decayTimer: 0,
          decayDuration,
          traversalCost: options.instantSolid ? 1.0 : 1.5,
        })
      );
      world.addComponent(entityId, 'Health', createHealthComponent(140));

      const key = tileKey(c.q, c.r);
      const existingRec = tileIndex.get(key) || {
        q: c.q,
        r: c.r,
        islandId: null,
        islandTileId: null,
        bridgeTileId: null,
        ventId: null,
        structureId: null,
      };
      existingRec.bridgeTileId = entityId;
      tileIndex.set(key, existingRec);
      createdIds.push(entityId);
    }

    this.recomputeConnectivity(world);

    if (!options.keepQueue) {
      this.cycleQueue();
    }

    world.emit('bridge:changed', {
      type: 'placed',
      owner,
      groupId,
      coords: check.coords,
      entityIds: createdIds,
    });

    return {
      ok: true,
      groupId,
      coords: check.coords,
      entityIds: createdIds,
    };
  }

  /**
   * Destroys a single bridge tile at (q, r) (e.g., due to combat damage or structural decay)
   * and recomputes island/bridge connectivity.
   */
  destroyBridgeTile(world, q, r, reason = 'destroyed') {
    const tileIndex = world.getResource('tileIndex');
    if (!tileIndex) return false;
    const key = tileKey(q, r);
    const rec = tileIndex.get(key);
    if (!rec || !rec.bridgeTileId) {
      return false;
    }

    const bridgeEntityId = rec.bridgeTileId;
    const bridgeComp = world.getComponent(bridgeEntityId, 'BridgeTile');
    const alreadyCollapsedEmitted = Boolean(bridgeComp && bridgeComp.collapseEmitted);
    // If a structure was built on this bridge tile, destroy it too
    if (rec.structureId && world.hasEntity(rec.structureId)) {
      world.destroyEntity(rec.structureId);
      rec.structureId = null;
    }

    world.destroyEntity(bridgeEntityId);
    rec.bridgeTileId = null;
    if (!rec.islandTileId && !rec.ventId && !rec.structureId) {
      tileIndex.delete(key);
    }

    this.recomputeConnectivity(world);
    if (!alreadyCollapsedEmitted) {
      world.emit('bridge:collapse', {
        entityId: bridgeEntityId,
        q,
        r,
        reason,
        layers: ['snap', 'debris', 'impact'],
      });
    }
    world.emit('bridge:changed', {
      type: 'destroyed',
      q,
      r,
      reason,
      entityId: bridgeEntityId,
    });
    return true;
  }

  /**
   * Recomputes connected components across all BridgeTile entities and records
   * which islands each bridge network links together.
   */
  recomputeConnectivity(world) {
    const tileIndex = world.getResource('tileIndex') || new Map();
    const bridgeIds = world.query(['Position', 'BridgeTile']);
    const visited = new Set();
    const islandGraph = new Map();

    for (const startId of bridgeIds) {
      if (visited.has(startId)) continue;
      const startBridge = world.getComponent(startId, 'BridgeTile');
      if (!startBridge || startBridge.state === 'crumbling') continue;

      const componentEntityIds = [];
      const connectedIslands = new Set();
      let hasStructureOnBridge = false;
      let hasOutpostAnchor = false;
      const queue = [startId];
      visited.add(startId);

      while (queue.length > 0) {
        const curId = queue.shift();
        componentEntityIds.push(curId);
        const pos = world.getComponent(curId, 'Position');
        const curRec = tileIndex.get(tileKey(pos.q, pos.r));
        if (curRec && curRec.structureId && world.hasEntity(curRec.structureId)) {
          hasStructureOnBridge = true;
          if (world.hasComponent(curRec.structureId, 'Outpost')) {
            hasOutpostAnchor = true;
          }
        }

        const neighbors = this.grid.getNeighbors(pos.q, pos.r);
        for (const n of neighbors) {
          const nRec = tileIndex.get(tileKey(n.q, n.r));
          if (!nRec) continue;
          if (nRec.structureId && world.hasEntity(nRec.structureId) && world.hasComponent(nRec.structureId, 'Outpost')) {
            hasOutpostAnchor = true;
          }
          if (nRec.islandTileId && nRec.islandId) {
            connectedIslands.add(nRec.islandId);
          }
          if (nRec.bridgeTileId && !visited.has(nRec.bridgeTileId)) {
            const nbComp = world.getComponent(nRec.bridgeTileId, 'BridgeTile');
            if (nbComp && nbComp.state !== 'crumbling') {
              visited.add(nRec.bridgeTileId);
              queue.push(nRec.bridgeTileId);
            }
          }
        }
      }

      const islandList = Array.from(connectedIslands).sort((a, b) => a - b);
      const anchored = islandList.length > 0 || hasOutpostAnchor;
      const spanned = islandList.length >= 2 || hasStructureOnBridge || hasOutpostAnchor;

      for (const bid of componentEntityIds) {
        const bComp = world.getComponent(bid, 'BridgeTile');
        bComp.anchoredToIsland = anchored;
        bComp.anchoredByOutpost = hasOutpostAnchor;
        bComp.connectedIslandIds = islandList;
        if (!anchored) {
          // Completely severed from any island or Outpost Relay -> immediately start crumbling!
          bComp.state = 'crumbling';
          bComp.decayTimer = 0;
        } else if (spanned) {
          // Connects >= 2 islands (or anchored by an Outpost Relay / structure) -> reset decay timer
          bComp.decayTimer = 0;
        }
      }

      // Record island-to-island edges in islandGraph
      for (let i = 0; i < islandList.length; i += 1) {
        for (let j = i + 1; j < islandList.length; j += 1) {
          const a = islandList[i];
          const b = islandList[j];
          if (!islandGraph.has(a)) islandGraph.set(a, new Set());
          if (!islandGraph.has(b)) islandGraph.set(b, new Set());
          islandGraph.get(a).add(b);
          islandGraph.get(b).add(a);
        }
      }
    }

    world.setResource('islandConnectivity', islandGraph);
    return islandGraph;
  }

  areIslandsConnected(world, islandA, islandB) {
    if (islandA === islandB) return true;
    const graph = world.getResource('islandConnectivity') || this.recomputeConnectivity(world);
    const visited = new Set([islandA]);
    const queue = [islandA];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === islandB) return true;
      const neighbors = graph.get(cur);
      if (!neighbors) continue;
      for (const next of neighbors) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  }

  update(world, dt) {
    const stabilizeSetting = Number(steerConfig.bridgeStabilizeSeconds) || 4.0;
    const decaySetting = Number(steerConfig.unconnectedBridgeDecaySeconds) || 16.0;
    const bridgeIds = world.query(['Position', 'BridgeTile']);
    const toDestroy = [];

    for (const id of bridgeIds) {
      const bridge = world.getComponent(id, 'BridgeTile');
      const pos = world.getComponent(id, 'Position');
      bridge.stabilizeDuration = stabilizeSetting;
      bridge.decayDuration = decaySetting;

      if (bridge.state === 'crumbling') {
        bridge.decayTimer += dt;
        if (bridge.decayTimer >= this.crumbleDuration) {
          toDestroy.push({ q: pos.q, r: pos.r, reason: 'crumbled' });
        }
        continue;
      }

      // 1. Structural stabilization progression: cracked -> stabilizing -> solid
      // Outpost Relays accelerate stabilization of connected bridge chains by 2x
      if (bridge.state !== 'solid') {
        const stabilizeBoost = bridge.anchoredByOutpost ? 2.0 : 1.0;
        bridge.stabilityTimer += dt * stabilizeBoost;
        if (bridge.stabilityTimer >= bridge.stabilizeDuration) {
          bridge.state = 'solid';
          bridge.traversalCost = 1.0;
        } else if (bridge.stabilityTimer >= bridge.stabilizeDuration * 0.35) {
          bridge.state = 'stabilizing';
          bridge.traversalCost = 1.25;
        } else {
          bridge.state = 'cracked';
          bridge.traversalCost = 1.5;
        }
      }

      // 2. Unconnected bridge decay & Horizon G9 progressive stress/collapse events
      // Bridge chains anchored by an Outpost Relay count as stabilized and do not decay.
      const isFullyConnected =
        (bridge.connectedIslandIds && bridge.connectedIslandIds.length >= 2) ||
        Boolean(bridge.anchoredByOutpost);
      if (!bridge.anchoredToIsland) {
        bridge.state = 'crumbling';
        bridge.decayTimer = 0;
        if (!bridge.collapseEmitted) {
          bridge.collapseEmitted = true;
          world.emit('bridge:collapse', {
            entityId: id,
            q: pos.q,
            r: pos.r,
            reason: 'unanchored',
            layers: ['snap', 'debris', 'impact'],
          });
        }
      } else if (!isFullyConnected) {
        bridge.decayTimer += dt;
        const decayRatio = Math.max(0, Math.min(1, bridge.decayTimer / Math.max(0.1, bridge.decayDuration)));
        const stabilityPct = Math.round((1 - decayRatio) * 100);
        const prevLevel = bridge.lastStressLevel || 'none';
        let nextLevel = prevLevel;

        if (decayRatio >= 0.85 && prevLevel !== 'heavy') {
          nextLevel = 'heavy';
        } else if (decayRatio >= 0.60 && prevLevel !== 'medium' && prevLevel !== 'heavy') {
          nextLevel = 'medium';
        } else if (decayRatio >= 0.30 && prevLevel === 'none') {
          nextLevel = 'light';
        }

        if (nextLevel !== prevLevel) {
          bridge.lastStressLevel = nextLevel;
          world.emit('bridge:stress', {
            entityId: id,
            q: pos.q,
            r: pos.r,
            stressLevel: nextLevel,
            stabilityPct,
            decayRatio: Number(decayRatio.toFixed(3)),
          });
        }

        if (bridge.decayTimer >= bridge.decayDuration) {
          bridge.state = 'crumbling';
          bridge.decayTimer = 0;
          if (!bridge.collapseEmitted) {
            bridge.collapseEmitted = true;
            world.emit('bridge:collapse', {
              entityId: id,
              q: pos.q,
              r: pos.r,
              reason: 'decay',
              layers: ['snap', 'debris', 'impact'],
            });
          }
        }
      } else {
        bridge.decayTimer = 0;
        bridge.lastStressLevel = 'none';
      }
    }

    for (const item of toDestroy) {
      this.destroyBridgeTile(world, item.q, item.r, item.reason);
    }
  }
}
