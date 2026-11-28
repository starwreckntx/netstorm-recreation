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
  // Horizon G8 — Sample-based OGG audio assets
  'sfx:bridge_place': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_place.ogg' },
  'sfx:bridge_crumble': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_crumble.ogg' },
  'sfx:structure_build': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/structure_build.ogg' },
  'sfx:shard_chime': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/shard_chime.ogg' },
  'sfx:combat_stone': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/combat_stone.ogg' },
  'sfx:combat_wind': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/combat_wind.ogg' },
  'sfx:combat_rain': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/combat_rain.ogg' },
  'sfx:combat_thunder': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/combat_thunder.ogg' },
  'sfx:warden_stun': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/warden_stun.ogg' },
  'sfx:altar_binding': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/altar_binding.ogg' },
  'sfx:tech_unlock': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/tech_unlock.ogg' },
  'sfx:spell_cast': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/spell_cast.ogg' },
  'sfx:aerial_launch': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/aerial_launch.ogg' },
  // Horizon G9 — Bridge Stress & Collapse layered OGG samples
  'sfx:bridge_crack_light': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_crack_light.ogg' },
  'sfx:bridge_crack_medium': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_crack_medium.ogg' },
  'sfx:bridge_crack_heavy': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_crack_heavy.ogg' },
  'sfx:bridge_collapse_snap': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_collapse_snap.ogg' },
  'sfx:bridge_collapse_debris': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_collapse_debris.ogg' },
  'sfx:bridge_collapse_impact': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/bridge_collapse_impact.ogg' },
  // Horizon G10 — Unit & Hauler selection, hit, death & idle loop OGG samples
  'sfx:select_warden': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/select_warden.ogg' },
  'sfx:select_hauler': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/select_hauler.ogg' },
  'sfx:select_basalt_barge': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/select_basalt_barge.ogg' },
  'sfx:select_kestrel_wing': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/select_kestrel_wing.ogg' },
  'sfx:select_sleet_drake': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/select_sleet_drake.ogg' },
  'sfx:select_ion_kite': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/select_ion_kite.ogg' },
  'sfx:unit_hit_armor': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/unit_hit_armor.ogg' },
  'sfx:unit_hit_shield': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/unit_hit_shield.ogg' },
  'sfx:unit_death': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/unit_death.ogg' },
  'sfx:loop_generator': { category: 'audio', format: 'ogg', essential: true, loop: true, url: 'assets/audio/loop_generator.ogg' },
  'sfx:loop_barge': { category: 'audio', format: 'ogg', essential: true, loop: true, url: 'assets/audio/loop_barge.ogg' },
  'sfx:loop_hauler': { category: 'audio', format: 'ogg', essential: true, loop: true, url: 'assets/audio/loop_hauler.ogg' },
  // Horizon G13 — Storm & Lightning Fidelity OGG samples
  'sfx:squall_thunder': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/squall_thunder.ogg' },
  'sfx:squall_funnel_wind': { category: 'audio', format: 'ogg', essential: true, url: 'assets/audio/squall_funnel_wind.ogg' },
  // Driftspire Backdrop, Basalt Hex Tile Set, Cyan-Seamed Bridges & Structures
  'sprite:squall_backdrop': { category: 'sprite', essential: true, url: 'assets/sprites/squall_backdrop.jpg' },
  'sprite:tile_basalt_clean': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/tile_basalt_clean.png' },
  'sprite:tile_basalt_cracked': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/tile_basalt_cracked.png' },
  'sprite:tile_basalt_haven': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/tile_basalt_haven.png' },
  'sprite:tile_basalt_crater': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/tile_basalt_crater.png' },
  'sprite:tile_basalt_eroded': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/tile_basalt_eroded.png' },
  'sprite:bridge_solid': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/bridge_solid.png' },
  'sprite:bridge_stabilizing': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/bridge_stabilizing.png' },
  'sprite:bridge_cracked': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/bridge_cracked.png' },
  'sprite:struct_tower': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/struct_tower.png' },
  'sprite:struct_outpost': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/struct_outpost.png' },
  'sprite:struct_workshop': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/struct_workshop.png' },
  'sprite:struct_generator': { category: 'sprite', essential: true, url: 'assets/sprites/extracted/struct_generator.png' },
};

export class AssetManager {
  constructor() {
    this.manifest = { ...ASSET_MANIFEST };
    this.cache = new Map();
    this.atlasRegions = new Map();
    this.audioBuffers = new Map();
    this.audioLoadPromises = new Map();
    this.imageSprites = new Map();
    this.loadStats = {
      preloaded: 0,
      lazyLoaded: 0,
      cacheHits: 0,
      audioDecoded: 0,
      audioCacheHits: 0,
      audioFailed: 0,
      spritesLoaded: 0,
      spritesFailed: 0,
    };
  }

  _resolveAssetUrl(url) {
    if (!url) return url;
    if (
      typeof window !== 'undefined' &&
      window.location &&
      typeof window.location.pathname === 'string' &&
      window.location.pathname.includes('/docs/') &&
      !url.startsWith('../') &&
      !url.startsWith('/') &&
      !url.startsWith('http')
    ) {
      return `../${url}`;
    }
    return url;
  }

  /**
   * Loads an image sprite via browser Image() and caches it by assetId.
   * Safe no-op in headless JSC environments.
   */
  loadImageSprite(assetId) {
    const spec = this.manifest[assetId];
    if (!spec || spec.category !== 'sprite') return null;
    if (this.imageSprites.has(assetId)) {
      return this.imageSprites.get(assetId);
    }
    if (typeof Image === 'undefined') {
      return null;
    }
    const img = new Image();
    img._loaded = false;
    img.onload = () => {
      img._loaded = true;
      this.loadStats.spritesLoaded += 1;
    };
    img.onerror = () => {
      img._loaded = false;
      this.loadStats.spritesFailed += 1;
    };
    img.src = this._resolveAssetUrl(spec.url);
    this.imageSprites.set(assetId, img);
    return img;
  }

  preloadImageSprites() {
    const ids = Object.entries(this.manifest)
      .filter(([, spec]) => spec.category === 'sprite' && spec.essential)
      .map(([id]) => id);
    return ids.map((id) => this.loadImageSprite(id));
  }

  getLoadedImage(assetId) {
    const img = this.imageSprites.get(assetId);
    if (img && img._loaded && img.naturalWidth > 0) {
      return img;
    }
    return null;
  }

  /**
   * Returns an audio sample descriptor from the manifest/cache (synchronous).
   */
  getAudioSampleDescriptor(assetId) {
    const spec = this.manifest[assetId];
    if (!spec || spec.category !== 'audio') return null;
    if (this.cache.has(assetId)) {
      this.loadStats.audioCacheHits += 1;
      return this.cache.get(assetId);
    }
    const entry = this._createAudioEntry(assetId, spec);
    this.cache.set(assetId, entry);
    this.loadStats.lazyLoaded += 1;
    return entry;
  }

  getDecodedAudioBuffer(assetId) {
    return this.audioBuffers.get(assetId) || null;
  }

  setDecodedAudioBuffer(assetId, audioBuffer) {
    if (!assetId || !audioBuffer) return false;
    this.audioBuffers.set(assetId, audioBuffer);
    const entry = this.cache.get(assetId);
    if (entry) {
      entry.decoded = true;
    }
    this.loadStats.audioDecoded += 1;
    return true;
  }

  /**
   * Fetches and decodes an OGG audio sample into an AudioBuffer via Web Audio API.
   * Safe in headless JSC (returns descriptor without throwing when fetch/AudioContext are absent).
   */
  async loadAudioSample(assetId, audioCtx = null) {
    const entry = this.getAudioSampleDescriptor(assetId);
    if (!entry) return null;

    if (this.audioBuffers.has(assetId)) {
      this.loadStats.audioCacheHits += 1;
      return this.audioBuffers.get(assetId);
    }
    if (!audioCtx || typeof fetch !== 'function' || typeof audioCtx.decodeAudioData !== 'function') {
      return entry;
    }
    if (this.audioLoadPromises.has(assetId)) {
      return this.audioLoadPromises.get(assetId);
    }

    const promise = (async () => {
      try {
        const resp = await fetch(this._resolveAssetUrl(entry.url));
        if (!resp || !resp.ok) {
          throw new Error(`HTTP ${resp ? resp.status : 'error'} loading ${entry.url}`);
        }
        const arrBuf = await resp.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrBuf);
        this.setDecodedAudioBuffer(assetId, decoded);
        return decoded;
      } catch (_err) {
        this.loadStats.audioFailed += 1;
        return null;
      } finally {
        this.audioLoadPromises.delete(assetId);
      }
    })();

    this.audioLoadPromises.set(assetId, promise);
    return promise;
  }

  /**
   * Preloads and decodes all essential OGG audio samples in parallel.
   */
  preloadAudioSamples(audioCtx = null) {
    const audioIds = Object.entries(this.manifest)
      .filter(([, spec]) => spec.category === 'audio' && spec.essential)
      .map(([id]) => id);
    return Promise.all(audioIds.map((id) => this.loadAudioSample(id, audioCtx)));
  }

  /**
   * Preloads all essential assets and builds offscreen sprite atlas & audio descriptors (Design §8.1).
   */
  preloadEssential() {
    const loadedIds = [];
    let offsetX = 0;

    for (const [id, spec] of Object.entries(this.manifest)) {
      if (!spec.essential) continue;
      if (!this.cache.has(id)) {
        if (spec.category === 'audio') {
          this.cache.set(id, this._createAudioEntry(id, spec));
        } else if (spec.category === 'sprite') {
          this.cache.set(id, {
            id,
            category: 'sprite',
            url: spec.url,
            loadedAt: Date.now(),
          });
        } else {
          const assetRecord = this._createAtlasEntry(id, spec, offsetX);
          offsetX += spec.width;
          this.cache.set(id, assetRecord);
        }
        this.loadStats.preloaded += 1;
      }
      loadedIds.push(id);
    }

    return loadedIds;
  }

  _createAudioEntry(id, spec) {
    return {
      id,
      category: 'audio',
      format: spec.format || 'ogg',
      url: spec.url,
      decoded: this.audioBuffers.has(id),
      loadedAt: Date.now(),
    };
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

    if (type === 'SET_TARGET_PRIORITY') {
      const combatSys = this.world.getResource('combatSystem');
      if (!combatSys) return { ok: false, reason: 'No CombatSystem registered' };
      if (payload.entityId !== undefined && payload.entityId !== null) {
        return combatSys.setTowerTargetPriority(this.world, payload.entityId, payload.mode, owner);
      }
      return combatSys.setOwnerTargetPriority(this.world, owner, payload.mode);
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
      if (econ.enemy2) {
        feed(`CR2:${Math.floor(econ.enemy2.crystals || 0)};`);
      }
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
      if (att && att.targetPriority && att.targetPriority !== 'warden') {
        feed(`TP:${att.targetPriority};`);
      }
      const mov = this.world.getComponent(id, 'Movement');
      if (mov) {
        feed(`MV:${Math.round((mov.speed || 0) * 100)};`);
      }
    }

    return (`00000000${hash.toString(16)}`).slice(-8);
  }
}
