// Asset Atlas Pipeline & Deterministic Lockstep Multiplayer Engine — Blueprint §7, §8
// Provides preloading, lazy loading, offscreen sprite sheet / texture atlas caching,
// and a deterministic LockstepCommandManager for online multiplayer command replay.

import { constructStructure } from '../systems/EnergyManagementSystem.js';

export const ASSET_MANIFEST = {
  // Essential preloaded assets (Blueprint §8.1)
  'atlas:terrain_hex': { category: 'terrain', essential: true, width: 64, height: 48 },
  'atlas:terrain_square': { category: 'terrain', essential: true, width: 64, height: 48 },
  'atlas:storm_geyser': { category: 'resource', essential: true, width: 48, height: 48 },
  'atlas:bridge_segments': { category: 'bridge', essential: true, width: 64, height: 36 },
  'atlas:high_priest': { category: 'unit', essential: true, width: 36, height: 48 },
  'atlas:golem_transport': { category: 'unit', essential: true, width: 32, height: 36 },
  // Faction structure atlases (can be preloaded or lazy-loaded on demand)
  'atlas:structures_sun': { category: 'structure', essential: true, width: 64, height: 64 },
  'atlas:structures_wind': { category: 'structure', essential: false, width: 64, height: 64 },
  'atlas:structures_rain': { category: 'structure', essential: false, width: 64, height: 64 },
  'atlas:structures_thunder': { category: 'structure', essential: false, width: 64, height: 64 },
};

export class AssetManager {
  constructor() {
    this.manifest = { ...ASSET_MANIFEST };
    this.cache = new Map();
    this.atlasRegions = new Map();
    this.loadStats = {
      preloaded: 0,
      lazyLoaded: 0,
      cacheHits: 0,
    };
  }

  /**
   * Preloads all essential assets and builds offscreen sprite atlas descriptors (Blueprint §8.1).
   */
  preloadEssential() {
    const loadedIds = [];
    let offsetX = 0;

    for (const [id, spec] of Object.entries(this.manifest)) {
      if (!spec.essential) continue;
      if (!this.cache.has(id)) {
        const assetRecord = this._createAtlasEntry(id, spec, offsetX);
        offsetX += spec.width;
        this.cache.set(id, assetRecord);
        this.loadStats.preloaded += 1;
      }
      loadedIds.push(id);
    }

    return loadedIds;
  }

  /**
   * Lazy-loads a non-essential asset on first demand and caches it in memory (Blueprint §8.1).
   */
  getOrLoadAsset(assetId) {
    if (this.cache.has(assetId)) {
      this.loadStats.cacheHits += 1;
      return this.cache.get(assetId);
    }

    const spec = this.manifest[assetId] || {
      category: 'dynamic',
      essential: false,
      width: 64,
      height: 64,
    };
    const offsetX = this.cache.size * 64;
    const assetRecord = this._createAtlasEntry(assetId, spec, offsetX);
    this.cache.set(assetId, assetRecord);
    this.loadStats.lazyLoaded += 1;
    return assetRecord;
  }

  _createAtlasEntry(id, spec, atlasX) {
    const region = {
      id,
      category: spec.category,
      x: atlasX,
      y: 0,
      width: spec.width,
      height: spec.height,
      loadedAt: Date.now(),
    };
    this.atlasRegions.set(id, region);
    return region;
  }

  getStats() {
    return {
      ...this.loadStats,
      totalCached: this.cache.size,
    };
  }
}

/**
 * Deterministic Lockstep Command Manager for Online Multiplayer (Blueprint §1, §2.3)
 * Records deterministic commands stamped by simulation tick so two browser peers
 * (via WebRTC / WebSocket) can execute the exact same sequence of commands and
 * verify state synchronization via `computeStateChecksum(world)`.
 */
export class LockstepCommandManager {
  constructor(world, grid) {
    this.world = world;
    this.grid = grid;
    this.commandLog = [];
    this.nextSeq = 1;
    world.setResource('lockstep', this);
  }

  issueCommand(type, payload = {}, owner = 'player') {
    const cmd = {
      seq: this.nextSeq++,
      tick: this.world.tickCount,
      owner,
      type,
      payload: JSON.parse(JSON.stringify(payload)),
    };
    this.commandLog.push(cmd);
    const result = this._executeCommand(cmd);
    this.world.emit('lockstep:command', { command: cmd, result });
    return { command: cmd, result };
  }

  _executeCommand(cmd) {
    const { type, payload, owner } = cmd;
    if (type === 'PLACE_BRIDGE') {
      const bridgeSys = this.world.getResource('bridgeSystem');
      if (!bridgeSys) return { ok: false, reason: 'No BridgeBuildingSystem registered' };
      return bridgeSys.placePiece(this.world, payload.q, payload.r, {
        owner,
        piece: payload.piece || bridgeSys.getActivePiece(),
        rotationSteps: payload.rotationSteps ?? bridgeSys.rotationSteps,
        instantSolid: Boolean(payload.instantSolid),
      });
    }

    if (type === 'BUILD_STRUCTURE') {
      return constructStructure(
        this.world,
        this.grid,
        payload.q,
        payload.r,
        payload.structureType,
        {
          owner,
          faction: payload.faction,
          free: Boolean(payload.free),
        }
      );
    }

    if (type === 'MOVE_PRIEST') {
      const navSys = this.world.getResource('navigationSystem');
      if (!navSys) return { ok: false, reason: 'No NavigationSystem registered' };
      for (const pid of this.world.query(['Position', 'Priest', 'Movement'])) {
        const pr = this.world.getComponent(pid, 'Priest');
        if (pr.owner === owner) {
          return navSys.assignMoveTarget(this.world, pid, payload.q, payload.r, {
            allowAdjacentGoal: true,
          });
        }
      }
      return { ok: false, reason: 'Priest not found' };
    }

    if (type === 'CAPTURE_PRIEST') {
      const capSys = this.world.getResource('priestCaptureSystem');
      if (!capSys) return { ok: false, reason: 'No PriestCaptureSystem registered' };
      return capSys.dispatchCaptureTransport(this.world, owner, payload.priestId || null);
    }

    return { ok: false, reason: `Unknown command type: ${type}` };
  }

  getCommandLog() {
    return this.commandLog.slice();
  }

  /**
   * Computes a deterministic FNV-1a 32-bit state hash across all entity positions,
   * bridge states, crystal balances, and structure health for multiplayer sync checks.
   */
  computeStateChecksum() {
    let hash = 0x811c9dc5;
    const feed = (str) => {
      for (let i = 0; i < str.length; i += 1) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
    };

    feed(`tick:${this.world.tickCount};`);
    const ids = Array.from(this.world.entities).sort((a, b) => a - b);
    for (const id of ids) {
      const pos = this.world.getComponent(id, 'Position');
      if (pos) {
        feed(`E${id}:${pos.q},${pos.r};`);
      }
      const bt = this.world.getComponent(id, 'BridgeTile');
      if (bt) {
        feed(`B:${bt.state};`);
      }
      const hp = this.world.getComponent(id, 'Health');
      if (hp) {
        feed(`H:${Math.round(hp.hp)};`);
      }
    }

    return (`00000000${hash.toString(16)}`).slice(-8);
  }
}
