// Asset Atlas Pipeline & Deterministic Lockstep Multiplayer Engine — Design §7, §8
// Provides preloading, lazy loading, offscreen sprite sheet / texture atlas caching,
// and a deterministic LockstepCommandManager for online multiplayer command replay.

import { constructStructure } from '../systems/EnergyManagementSystem.js';

export const ASSET_MANIFEST = {
  // Essential preloaded assets (Design §8.1)
  'atlas:terrain_hex': { category: 'terrain', essential: true, width: 64, height: 48 },
  'atlas:terrain_square': { category: 'terrain', essential: true, width: 64, height: 48 },
  'atlas:aether_vent': { category: 'resource', essential: true, width: 48, height: 48 },
  'atlas:bridge_segments': { category: 'bridge', essential: true, width: 64, height: 36 },
  'atlas:warden': { category: 'unit', essential: true, width: 36, height: 48 },
  'atlas:hauler_transport': { category: 'unit', essential: true, width: 32, height: 36 },
  // Faction structure atlases (can be preloaded or lazy-loaded on demand)
  'atlas:structures_stone': { category: 'structure', essential: true, width: 64, height: 64 },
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
   * Preloads all essential assets and builds offscreen sprite atlas descriptors (Design §8.1).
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
   * Lazy-loads a non-essential asset on first demand and caches it in memory (Design §8.1).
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
 * Deterministic Lockstep Command Manager for Online Multiplayer (Design §1, §2.3)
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
    this._applyingRemote = false;
    world.setResource('lockstep', this);
  }

  issueCommand(type, payload = {}, owner = 'player', options = {}) {
    const normalizedPayload = JSON.parse(JSON.stringify(payload));
    if (type === 'PLACE_BRIDGE') {
      const bridgeSys = this.world.getResource('bridgeSystem');
      if (bridgeSys) {
        if (!normalizedPayload.piece) {
          normalizedPayload.piece = JSON.parse(JSON.stringify(bridgeSys.getActivePiece()));
        }
        if (normalizedPayload.rotationSteps === undefined) {
          normalizedPayload.rotationSteps = bridgeSys.rotationSteps;
        }
      }
    }

    const cmd = {
      seq: options.seq ?? this.nextSeq++,
      tick: options.tick ?? this.world.tickCount,
      owner,
      type,
      payload: normalizedPayload,
    };
    if (cmd.seq >= this.nextSeq) {
      this.nextSeq = cmd.seq + 1;
    }
    this.commandLog.push(cmd);
    const result = this._executeCommand(cmd);
    this.world.emit('lockstep:command', {
      command: cmd,
      result,
      isRemote: Boolean(options.isRemote || this._applyingRemote),
    });
    return { command: cmd, result };
  }

  applyRemoteCommand(remoteCmd) {
    if (!remoteCmd || !remoteCmd.type) {
      return { ok: false, reason: 'Invalid remote command packet' };
    }
    this._applyingRemote = true;
    try {
      const { command, result } = this.issueCommand(
        remoteCmd.type,
        remoteCmd.payload || {},
        remoteCmd.owner || 'player',
        {
          seq: remoteCmd.seq,
          tick: remoteCmd.tick,
          isRemote: true,
        }
      );
      this.world.emit('lockstep:remote_applied', { command, result });
      return { ok: true, command, result };
    } finally {
      this._applyingRemote = false;
    }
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

    if (type === 'MOVE_WARDEN') {
      const navSys = this.world.getResource('navigationSystem');
      if (!navSys) return { ok: false, reason: 'No NavigationSystem registered' };
      for (const pid of this.world.query(['Position', 'Warden', 'Movement'])) {
        const pr = this.world.getComponent(pid, 'Warden');
        if (pr.owner === owner) {
          return navSys.assignMoveTarget(this.world, pid, payload.q, payload.r, {
            allowAdjacentGoal: true,
          });
        }
      }
      return { ok: false, reason: 'Warden not found' };
    }

    if (type === 'CAPTURE_WARDEN') {
      const capSys = this.world.getResource('wardenBindingSystem');
      if (!capSys) return { ok: false, reason: 'No WardenBindingSystem registered' };
      return capSys.dispatchCaptureTransport(this.world, owner, payload.wardenId || null);
    }

    if (type === 'CAST_SPELL') {
      const spellSys = this.world.getResource('aspectSpellSystem');
      if (!spellSys) return { ok: false, reason: 'No AspectSpellSystem registered' };
      return spellSys.castAspectSpell(
        this.world,
        owner,
        payload.spellId,
        payload.q ?? payload.targetQ ?? 0,
        payload.r ?? payload.targetR ?? 0,
        {
          free: Boolean(payload.free),
          ignoreCooldown: Boolean(payload.ignoreCooldown),
        }
      );
    }

    if (type === 'SPAWN_AERIAL') {
      const aerialSys = this.world.getResource('aerialSystem');
      if (!aerialSys) return { ok: false, reason: 'No AerialSiegeSystem registered' };
      return aerialSys.spawnAerialUnit(
        this.world,
        this.grid,
        owner,
        payload.faction,
        payload.unitType || null,
        {
          q: payload.q,
          r: payload.r,
          targetQ: payload.targetQ,
          targetR: payload.targetR,
          targetEntityId: payload.targetEntityId ?? null,
          free: Boolean(payload.free),
          ignorePower: Boolean(payload.ignorePower),
        }
      );
    }

    if (type === 'TRIGGER_WEATHER') {
      const weatherSys = this.world.getResource('weatherSystem');
      if (!weatherSys) return { ok: false, reason: 'No WeatherHazardSystem registered' };
      if (payload.kind) {
        return weatherSys.spawnHazard(
          this.world,
          payload.kind,
          payload.q ?? 0,
          payload.r ?? 0,
          payload.options || {}
        );
      }
      return weatherSys.triggerSquallFront(this.world);
    }

    return { ok: false, reason: `Unknown command type: ${type}` };
  }

  getCommandLog() {
    return this.commandLog.slice();
  }

  /**
   * Computes a deterministic FNV-1a 32-bit state hash across all entity positions,
   * bridge states, crystal balances, structure health, Warden states, aerial units,
   * and spell buffs for multiplayer sync checks.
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
    const econ = this.world.getResource('economy');
    if (econ) {
      feed(`CR:${Math.floor(econ.player?.crystals || 0)}:${Math.floor(econ.enemy?.crystals || 0)};`);
    }
    const ids = Array.from(this.world.entities).sort((a, b) => a - b);
    for (const id of ids) {
      const pos = this.world.getComponent(id, 'Position');
      if (pos) {
        feed(`E${id}:${pos.q},${pos.r};`);
      }
      const bt = this.world.getComponent(id, 'BridgeTile');
      if (bt) {
        feed(`B:${bt.state}:${bt.anchoredByOutpost ? 1 : 0};`);
      }
      const hp = this.world.getComponent(id, 'Health');
      if (hp) {
        feed(`H:${Math.round(hp.hp)};`);
      }
      const pr = this.world.getComponent(id, 'Warden');
      if (pr) {
        feed(`P:${pr.state};`);
      }
      const au = this.world.getComponent(id, 'AerialUnit');
      if (au) {
        feed(`AU:${au.unitType}:${au.state}:${Math.round((au.speed || 0) * 100)};`);
      }
      const op = this.world.getComponent(id, 'Outpost');
      if (op) {
        feed(`OP:${op.owner}:${op.active ? 1 : 0};`);
      }
      const es = this.world.getComponent(id, 'EnergySource');
      if (es) {
        feed(`ES:${es.output};`);
      }
      const att = this.world.getComponent(id, 'Attack');
      if (att && att.frozenTimer > 0) {
        feed(`FR:${Math.round(att.frozenTimer * 10)};`);
      }
      const mov = this.world.getComponent(id, 'Movement');
      if (mov) {
        feed(`MV:${Math.round((mov.speed || 0) * 100)};`);
      }
    }

    return (`00000000${hash.toString(16)}`).slice(-8);
  }
}
