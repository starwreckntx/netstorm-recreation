// Custom Nimbus Archipelago Map Sculptor & JSON Serializer — Blueprint §2.1, §2.2, §4.1–4.3
// Allows painting/erasing floating island tiles, toggling rim anchors, placing/removing
// Storm Geysers, and exporting/importing custom archipelago JSON maps across both
// hex-isometric and square-isometric topologies.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig, updateSteerConfig } from '../config/steerConfig.js';
import {
  createPositionComponent,
  createIslandTileComponent,
  createStormGeyserComponent,
} from '../ecs/components.js';

export const EDITOR_BRUSH_MODES = [
  'paint_island',
  'erase_island',
  'toggle_rim',
  'place_geyser',
  'remove_geyser',
];

export class MapEditorSystem {
  constructor(grid, options = {}) {
    this.name = 'MapEditorSystem';
    this.grid = grid;
    this.activeBrush = options.activeBrush || 'paint_island';
    this.defaultIslandId = options.defaultIslandId ?? 1;
    this.editHistory = [];
  }

  init(world) {
    this.world = world;
    world.setResource('mapEditor', this);
  }

  setBrushMode(mode) {
    if (EDITOR_BRUSH_MODES.includes(mode)) {
      this.activeBrush = mode;
    }
    return this.activeBrush;
  }

  cycleBrushMode() {
    const idx = EDITOR_BRUSH_MODES.indexOf(this.activeBrush);
    const nextIdx = (idx + 1) % EDITOR_BRUSH_MODES.length;
    this.activeBrush = EDITOR_BRUSH_MODES[nextIdx];
    return this.activeBrush;
  }

  _ensureResources(world) {
    let tileIndex = world.getResource('tileIndex');
    if (!tileIndex) {
      tileIndex = new Map();
      world.setResource('tileIndex', tileIndex);
    }
    let islands = world.getResource('islands');
    if (!islands) {
      islands = new Map();
      world.setResource('islands', islands);
    }
    return { tileIndex, islands };
  }

  _resolveIslandId(world, q, r, explicitIslandId = null) {
    const { tileIndex, islands } = this._ensureResources(world);
    if (explicitIslandId !== null && explicitIslandId !== undefined) {
      return Number(explicitIslandId) || 1;
    }

    // Check if an adjacent tile already belongs to an island
    const grid = this.grid || world.getResource('grid');
    if (grid) {
      for (const n of grid.getNeighbors(q, r)) {
        const nRec = tileIndex.get(tileKey(n.q, n.r));
        if (nRec && nRec.islandId) {
          return nRec.islandId;
        }
      }
    }

    // Otherwise find closest existing island center within distance 5, or defaultIslandId
    let bestId = this.defaultIslandId;
    let bestDist = Infinity;
    for (const [id, meta] of islands.entries()) {
      const d = grid
        ? grid.distance(q, r, meta.centerQ ?? 0, meta.centerR ?? 0)
        : Math.abs(q - (meta.centerQ ?? 0)) + Math.abs(r - (meta.centerR ?? 0));
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    return bestId;
  }

  _ensureIslandSummary(world, islandId, q, r, options = {}) {
    const { islands } = this._ensureResources(world);
    if (!islands.has(islandId)) {
      islands.set(islandId, {
        islandId,
        name: options.islandName || `Custom Sky Isle #${islandId}`,
        owner: options.owner || 'neutral',
        faction: options.faction || steerConfig.defaultFaction || 'sun',
        centerQ: q,
        centerR: r,
        radius: 2,
        tileIds: [],
        rimTileKeys: [],
        geyserIds: [],
      });
    }
    return islands.get(islandId);
  }

  /**
   * Recomputes `isRim` and `rimTileKeys` for all island tiles (honoring manualRimOverride
   * and the active hex-isometric or square-isometric neighbor topology).
   */
  recomputeIslandRims(world) {
    const { tileIndex, islands } = this._ensureResources(world);
    const grid = this.grid || world.getResource('grid');

    for (const summary of islands.values()) {
      summary.tileIds = [];
      summary.rimTileKeys = [];
    }

    for (const tid of world.query(['Position', 'IslandTile'])) {
      const pos = world.getComponent(tid, 'Position');
      const it = world.getComponent(tid, 'IslandTile');
      const key = tileKey(pos.q, pos.r);

      if (!it.manualRimOverride && grid) {
        const neighbors = grid.getNeighbors(pos.q, pos.r);
        const missingNeighbor = neighbors.some((n) => {
          const rec = tileIndex.get(tileKey(n.q, n.r));
          return !rec || !rec.islandTileId;
        });
        it.isRim = missingNeighbor;
        if (it.terrainType !== 'sanctuary' && it.terrainType !== 'geyser_pad' && it.terrainType !== 'stone') {
          it.terrainType = it.isRim ? 'rim' : 'grass';
        }
      }

      const summary = islands.get(it.islandId);
      if (summary) {
        if (!summary.tileIds.includes(tid)) {
          summary.tileIds.push(tid);
        }
        if (it.isRim && !summary.rimTileKeys.includes(key)) {
          summary.rimTileKeys.push(key);
        }
      }
    }

    const bridgeSys = world.getResource('bridgeSystem');
    if (bridgeSys) {
      bridgeSys.recomputeConnectivity(world);
    }
    const navSys = world.getResource('navigationSystem');
    if (navSys) {
      navSys.topologyDirty = true;
    }
  }

  /**
   * Paints or updates a floating island tile at `(q, r)`.
   */
  paintIslandTile(world, q, r, options = {}) {
    if (!Number.isFinite(q) || !Number.isFinite(r)) {
      return { ok: false, reason: 'Invalid coordinates' };
    }
    const cleanQ = Math.round(q);
    const cleanR = Math.round(r);
    const key = tileKey(cleanQ, cleanR);
    const { tileIndex } = this._ensureResources(world);

    // If a bridge tile occupies this coordinate, remove it before painting island bedrock
    const existingRec = tileIndex.get(key);
    if (existingRec && existingRec.bridgeTileId && world.hasEntity(existingRec.bridgeTileId)) {
      const bridgeSys = world.getResource('bridgeSystem');
      if (bridgeSys) {
        bridgeSys.destroyBridgeTile(world, cleanQ, cleanR, 'editor_paint');
      } else {
        world.destroyEntity(existingRec.bridgeTileId);
        existingRec.bridgeTileId = null;
      }
    }

    const islandId = this._resolveIslandId(world, cleanQ, cleanR, options.islandId);
    const islandSummary = this._ensureIslandSummary(world, islandId, cleanQ, cleanR, options);
    const owner = options.owner || islandSummary.owner || 'neutral';
    const faction = options.faction || islandSummary.faction || steerConfig.defaultFaction || 'sun';
    const elevation = Number.isFinite(options.elevation) ? Number(options.elevation) : 1;

    let rec = tileIndex.get(key);
    if (rec && rec.islandTileId && world.hasEntity(rec.islandTileId)) {
      const it = world.getComponent(rec.islandTileId, 'IslandTile');
      const pos = world.getComponent(rec.islandTileId, 'Position');
      pos.elevation = elevation;
      it.islandId = islandId;
      it.islandName = options.islandName || islandSummary.name;
      it.owner = owner;
      it.faction = faction;
      if (options.terrainType) {
        it.terrainType = options.terrainType;
      }
      if (options.isRim !== undefined) {
        it.isRim = Boolean(options.isRim);
        it.manualRimOverride = Boolean(options.manualRimOverride);
      }
      rec.islandId = islandId;
      this.recomputeIslandRims(world);
      return {
        ok: true,
        updated: true,
        entityId: rec.islandTileId,
        islandId,
        q: cleanQ,
        r: cleanR,
      };
    }

    const tileEntity = world.createEntity('island_tile');
    const isManualRim = options.isRim !== undefined;
    const initialRim = isManualRim ? Boolean(options.isRim) : true;
    const terrainType = options.terrainType || (initialRim ? 'rim' : 'grass');

    world.addComponent(
      tileEntity,
      'Position',
      createPositionComponent(cleanQ, cleanR, elevation, { layerOrder: 0 })
    );
    const tileComp = createIslandTileComponent({
      islandId,
      islandName: options.islandName || islandSummary.name,
      owner,
      faction,
      terrainType,
      isRim: initialRim,
      cliffDepth: options.cliffDepth ?? 2,
      buildable: options.buildable !== undefined ? Boolean(options.buildable) : true,
    });
    if (options.manualRimOverride || isManualRim) {
      tileComp.manualRimOverride = Boolean(options.manualRimOverride ?? true);
    }
    world.addComponent(tileEntity, 'IslandTile', tileComp);

    rec = rec || {
      q: cleanQ,
      r: cleanR,
      islandId,
      islandTileId: null,
      bridgeTileId: null,
      geyserId: null,
      structureId: null,
    };
    rec.islandId = islandId;
    rec.islandTileId = tileEntity;
    tileIndex.set(key, rec);

    if (!islandSummary.tileIds.includes(tileEntity)) {
      islandSummary.tileIds.push(tileEntity);
    }

    this.recomputeIslandRims(world);
    this.editHistory.push({ action: 'paint_island', q: cleanQ, r: cleanR, islandId });
    world.emit('editor:tile_painted', { q: cleanQ, r: cleanR, islandId, entityId: tileEntity });

    return {
      ok: true,
      created: true,
      entityId: tileEntity,
      islandId,
      q: cleanQ,
      r: cleanR,
    };
  }

  /**
   * Finds the nearest walkable island or non-crumbling bridge tile to `(q, r)`.
   */
  _findNearestWalkableTile(world, q, r) {
    const { tileIndex } = this._ensureResources(world);
    const grid = this.grid || world.getResource('grid');

    if (grid) {
      for (const n of grid.getNeighbors(q, r)) {
        const nRec = tileIndex.get(tileKey(n.q, n.r));
        if (!nRec || nRec.structureId || nRec.geyserId) continue;
        if (nRec.islandTileId && world.hasEntity(nRec.islandTileId)) return { q: n.q, r: n.r };
        if (nRec.bridgeTileId && world.hasEntity(nRec.bridgeTileId)) {
          const bt = world.getComponent(nRec.bridgeTileId, 'BridgeTile');
          if (bt && bt.state !== 'crumbling') return { q: n.q, r: n.r };
        }
      }
    }

    let bestTile = null;
    let bestDist = Infinity;
    for (const rec of tileIndex.values()) {
      if (rec.q === q && rec.r === r) continue;
      if (rec.structureId || rec.geyserId) continue;
      const hasIsland = rec.islandTileId && world.hasEntity(rec.islandTileId);
      const hasBridge = rec.bridgeTileId && world.hasEntity(rec.bridgeTileId) &&
        world.getComponent(rec.bridgeTileId, 'BridgeTile')?.state !== 'crumbling';
      if (!hasIsland && !hasBridge) continue;
      const d = grid
        ? grid.distance(q, r, rec.q, rec.r)
        : Math.abs(q - rec.q) + Math.abs(r - rec.r);
      if (d < bestDist) {
        bestDist = d;
        bestTile = { q: rec.q, r: rec.r };
      }
    }
    return bestTile;
  }

  /**
   * Erases a floating island tile (and any attached geyser/structure) at `(q, r)`.
   */
  eraseIslandTile(world, q, r) {
    const cleanQ = Math.round(q);
    const cleanR = Math.round(r);
    const key = tileKey(cleanQ, cleanR);
    const { tileIndex, islands } = this._ensureResources(world);
    const rec = tileIndex.get(key);

    if (!rec || (!rec.islandTileId && !rec.geyserId)) {
      return { ok: false, reason: `No island tile at (${cleanQ}, ${cleanR})` };
    }

    let destroyedStructure = false;
    if (rec.structureId && world.hasEntity(rec.structureId)) {
      world.destroyEntity(rec.structureId);
      rec.structureId = null;
      destroyedStructure = true;
    }

    if (rec.geyserId && world.hasEntity(rec.geyserId)) {
      const gid = rec.geyserId;
      world.destroyEntity(gid);
      rec.geyserId = null;
      for (const summary of islands.values()) {
        summary.geyserIds = summary.geyserIds.filter((id) => id !== gid);
      }
    }

    const removedEntityId = rec.islandTileId;
    const islandId = rec.islandId;
    if (removedEntityId && world.hasEntity(removedEntityId)) {
      world.destroyEntity(removedEntityId);
    }
    rec.islandTileId = null;
    rec.islandId = null;

    if (islandId && islands.has(islandId)) {
      const summary = islands.get(islandId);
      summary.tileIds = summary.tileIds.filter((id) => id !== removedEntityId);
      summary.rimTileKeys = summary.rimTileKeys.filter((k) => k !== key);
    }

    if (!rec.bridgeTileId && !rec.geyserId && !rec.structureId) {
      tileIndex.delete(key);
    }

    // Relocate any mobile units standing on the erased void tile to the nearest walkable tile
    const relocatedUnitIds = [];
    if (!rec.bridgeTileId) {
      for (const uid of world.query(['Position', 'Movement'])) {
        const uPos = world.getComponent(uid, 'Position');
        if (uPos.q === cleanQ && uPos.r === cleanR) {
          const safeTile = this._findNearestWalkableTile(world, cleanQ, cleanR);
          if (safeTile) {
            uPos.q = safeTile.q;
            uPos.r = safeTile.r;
            uPos.visualQ = safeTile.q;
            uPos.visualR = safeTile.r;
            relocatedUnitIds.push(uid);
          }
        }
      }
    }

    this.recomputeIslandRims(world);
    if (destroyedStructure) {
      const energySys = world.getResource('energySystem');
      if (energySys) energySys.update(world);
    }
    this.editHistory.push({ action: 'erase_island', q: cleanQ, r: cleanR, islandId });
    world.emit('editor:tile_erased', { q: cleanQ, r: cleanR, islandId, removedEntityId, relocatedUnitIds });

    return {
      ok: true,
      removedEntityId,
      relocatedUnitIds,
      q: cleanQ,
      r: cleanR,
    };
  }

  /**
   * Toggles the `isRim` anchor flag on an island tile at `(q, r)`.
   */
  toggleRimAnchor(world, q, r, forceState = undefined) {
    const cleanQ = Math.round(q);
    const cleanR = Math.round(r);
    const key = tileKey(cleanQ, cleanR);
    const { tileIndex } = this._ensureResources(world);
    const rec = tileIndex.get(key);

    if (!rec || !rec.islandTileId || !world.hasEntity(rec.islandTileId)) {
      return { ok: false, reason: `Cannot toggle rim anchor: no island tile at (${cleanQ}, ${cleanR})` };
    }

    const it = world.getComponent(rec.islandTileId, 'IslandTile');
    const nextRim = forceState !== undefined ? Boolean(forceState) : !it.isRim;
    it.isRim = nextRim;
    it.manualRimOverride = true;
    if (it.terrainType !== 'geyser_pad' && it.terrainType !== 'sanctuary') {
      it.terrainType = nextRim ? 'rim' : 'grass';
    }

    this.recomputeIslandRims(world);
    this.editHistory.push({ action: 'toggle_rim', q: cleanQ, r: cleanR, isRim: nextRim });
    world.emit('editor:rim_toggled', { q: cleanQ, r: cleanR, isRim: nextRim, entityId: rec.islandTileId });

    return {
      ok: true,
      q: cleanQ,
      r: cleanR,
      isRim: nextRim,
      entityId: rec.islandTileId,
    };
  }

  /**
   * Places a Storm Crystal Geyser at `(q, r)`, automatically creating an underlying island tile
   * if one does not yet exist (unless `options.requireExistingIslandTile` is true).
   */
  placeStormGeyser(world, q, r, options = {}) {
    const cleanQ = Math.round(q);
    const cleanR = Math.round(r);
    const key = tileKey(cleanQ, cleanR);
    const { tileIndex, islands } = this._ensureResources(world);

    let rec = tileIndex.get(key);
    if (!rec || !rec.islandTileId || !world.hasEntity(rec.islandTileId)) {
      if (options.requireExistingIslandTile) {
        return { ok: false, reason: `Cannot place Storm Geyser in empty sky void at (${cleanQ}, ${cleanR})` };
      }
      const paintRes = this.paintIslandTile(world, cleanQ, cleanR, {
        islandId: options.islandId,
        owner: options.owner,
        faction: options.faction,
        terrainType: 'geyser_pad',
        buildable: false,
      });
      if (!paintRes.ok) return paintRes;
      rec = tileIndex.get(key);
    }

    if (rec.structureId && world.hasEntity(rec.structureId)) {
      if (options.replaceStructure) {
        world.destroyEntity(rec.structureId);
        rec.structureId = null;
        const energySys = world.getResource('energySystem');
        if (energySys) energySys.update(world);
      } else {
        return { ok: false, reason: `Tile (${cleanQ}, ${cleanR}) already has a structure` };
      }
    }

    const crystals = Number(options.crystals) || 1500;
    const maxCrystals = Number(options.maxCrystals) || Math.max(crystals, 1500);
    const it = world.getComponent(rec.islandTileId, 'IslandTile');
    const pos = world.getComponent(rec.islandTileId, 'Position');
    it.terrainType = 'geyser_pad';
    it.buildable = false;

    if (rec.geyserId && world.hasEntity(rec.geyserId)) {
      const existingGeyser = world.getComponent(rec.geyserId, 'StormGeyser');
      existingGeyser.crystals = crystals;
      existingGeyser.maxCrystals = maxCrystals;
      return {
        ok: true,
        updated: true,
        geyserId: rec.geyserId,
        q: cleanQ,
        r: cleanR,
        crystals,
      };
    }

    const geyserEntity = world.createEntity('storm_geyser');
    world.addComponent(
      geyserEntity,
      'Position',
      createPositionComponent(cleanQ, cleanR, (pos ? pos.elevation : 1) + 0.1, { layerOrder: 2 })
    );
    world.addComponent(
      geyserEntity,
      'StormGeyser',
      createStormGeyserComponent({
        crystals,
        maxCrystals,
        regenRate: options.regenRate ?? 1.5,
      })
    );

    rec.geyserId = geyserEntity;
    const summary = islands.get(rec.islandId);
    if (summary && !summary.geyserIds.includes(geyserEntity)) {
      summary.geyserIds.push(geyserEntity);
    }

    const navSys = world.getResource('navigationSystem');
    if (navSys) navSys.topologyDirty = true;
    this.editHistory.push({ action: 'place_geyser', q: cleanQ, r: cleanR, crystals });
    world.emit('editor:geyser_placed', { q: cleanQ, r: cleanR, geyserId: geyserEntity, crystals });

    return {
      ok: true,
      created: true,
      geyserId: geyserEntity,
      q: cleanQ,
      r: cleanR,
      crystals,
    };
  }

  /**
   * Removes a Storm Geyser at `(q, r)` while keeping the underlying island tile buildable.
   */
  removeStormGeyser(world, q, r) {
    const cleanQ = Math.round(q);
    const cleanR = Math.round(r);
    const key = tileKey(cleanQ, cleanR);
    const { tileIndex, islands } = this._ensureResources(world);
    const rec = tileIndex.get(key);

    if (!rec || !rec.geyserId || !world.hasEntity(rec.geyserId)) {
      return { ok: false, reason: `No Storm Geyser at (${cleanQ}, ${cleanR})` };
    }

    const removedGeyserId = rec.geyserId;
    world.destroyEntity(removedGeyserId);
    rec.geyserId = null;

    if (rec.islandTileId && world.hasEntity(rec.islandTileId)) {
      const it = world.getComponent(rec.islandTileId, 'IslandTile');
      it.buildable = true;
      it.terrainType = it.isRim ? 'rim' : 'grass';
    }

    for (const summary of islands.values()) {
      summary.geyserIds = summary.geyserIds.filter((id) => id !== removedGeyserId);
    }

    const navSys = world.getResource('navigationSystem');
    if (navSys) navSys.topologyDirty = true;
    this.editHistory.push({ action: 'remove_geyser', q: cleanQ, r: cleanR });
    world.emit('editor:geyser_removed', { q: cleanQ, r: cleanR, removedGeyserId });

    return {
      ok: true,
      removedGeyserId,
      q: cleanQ,
      r: cleanR,
    };
  }

  /**
   * Applies the specified editor brush mode at `(q, r)`.
   */
  applyBrush(world, q, r, brushMode = this.activeBrush, options = {}) {
    const mode = brushMode || this.activeBrush;
    if (mode === 'paint_island') {
      return this.paintIslandTile(world, q, r, options);
    }
    if (mode === 'erase_island') {
      return this.eraseIslandTile(world, q, r);
    }
    if (mode === 'toggle_rim') {
      return this.toggleRimAnchor(world, q, r, options.forceState);
    }
    if (mode === 'place_geyser') {
      return this.placeStormGeyser(world, q, r, options);
    }
    if (mode === 'remove_geyser') {
      return this.removeStormGeyser(world, q, r);
    }
    return { ok: false, reason: `Unknown brush mode: ${mode}` };
  }

  /**
   * Exports the current sculpted archipelago (islands, tiles, rim anchors, and Storm Geysers)
   * into a portable JSON map string.
   */
  exportCustomMapJSON(world, metadata = {}) {
    const { islands } = this._ensureResources(world);
    const grid = this.grid || world.getResource('grid');

    const islandEntries = [];
    for (const summary of islands.values()) {
      islandEntries.push({
        islandId: summary.islandId,
        name: summary.name,
        owner: summary.owner,
        faction: summary.faction,
        centerQ: summary.centerQ,
        centerR: summary.centerR,
        radius: summary.radius,
      });
    }

    const tiles = [];
    const tileEntityIds = world.query(['Position', 'IslandTile']).sort((a, b) => a - b);
    for (const tid of tileEntityIds) {
      const pos = world.getComponent(tid, 'Position');
      const it = world.getComponent(tid, 'IslandTile');
      tiles.push({
        q: pos.q,
        r: pos.r,
        elevation: pos.elevation,
        islandId: it.islandId,
        islandName: it.islandName,
        owner: it.owner,
        faction: it.faction,
        terrainType: it.terrainType,
        isRim: Boolean(it.isRim),
        manualRimOverride: Boolean(it.manualRimOverride),
        cliffDepth: it.cliffDepth,
        buildable: Boolean(it.buildable),
      });
    }

    const geysers = [];
    const geyserEntityIds = world.query(['Position', 'StormGeyser']).sort((a, b) => a - b);
    const tileIndex = world.getResource('tileIndex') || new Map();
    for (const gid of geyserEntityIds) {
      const pos = world.getComponent(gid, 'Position');
      const g = world.getComponent(gid, 'StormGeyser');
      const rec = tileIndex.get(tileKey(pos.q, pos.r));
      geysers.push({
        q: pos.q,
        r: pos.r,
        elevation: pos.elevation,
        islandId: rec ? rec.islandId : 1,
        crystals: g.crystals,
        maxCrystals: g.maxCrystals,
        regenRate: g.regenRate,
      });
    }

    const mapData = {
      version: '1.0.0',
      format: 'netstorm_custom_archipelago',
      name: metadata.name || 'Custom Nimbus Archipelago',
      gridTopology: grid ? grid.topology : steerConfig.gridTopology,
      islands: islandEntries,
      tiles,
      geysers,
      metadata,
    };

    return JSON.stringify(mapData);
  }

  /**
   * Imports a custom archipelago JSON map into `world`, replacing existing island tiles
   * and Storm Geysers while preserving or updating topology and recomputing connectivity.
   */
  importCustomMapJSON(world, jsonString, options = {}) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      throw new Error('Custom map JSON string must be non-empty');
    }
    let parsed = null;
    try {
      parsed = JSON.parse(jsonString);
    } catch (err) {
      throw new Error(`Failed to parse custom map JSON: ${err.message}`);
    }
    if (!parsed || !Array.isArray(parsed.tiles)) {
      throw new Error('Invalid custom map schema: missing tiles array');
    }

    if (parsed.gridTopology && !options.preserveTopology) {
      updateSteerConfig({ gridTopology: parsed.gridTopology });
    }

    // Clear existing IslandTile and StormGeyser entities
    for (const gid of world.query(['StormGeyser'])) {
      world.destroyEntity(gid);
    }
    for (const tid of world.query(['IslandTile'])) {
      world.destroyEntity(tid);
    }

    const tileIndex = new Map();
    const islandsMeta = new Map();

    // Retain existing bridges/structures in tileIndex if keepBridges/keepStructures
    if (options.keepBridges !== false) {
      for (const bid of world.query(['Position', 'BridgeTile'])) {
        const pos = world.getComponent(bid, 'Position');
        const key = tileKey(pos.q, pos.r);
        tileIndex.set(key, {
          q: pos.q,
          r: pos.r,
          islandId: null,
          islandTileId: null,
          bridgeTileId: bid,
          geyserId: null,
          structureId: null,
        });
      }
    } else {
      for (const bid of world.query(['BridgeTile'])) {
        world.destroyEntity(bid);
      }
    }

    for (const sid of world.query(['Position', 'Structure'])) {
      const pos = world.getComponent(sid, 'Position');
      const key = tileKey(pos.q, pos.r);
      const rec = tileIndex.get(key) || {
        q: pos.q,
        r: pos.r,
        islandId: null,
        islandTileId: null,
        bridgeTileId: null,
        geyserId: null,
        structureId: null,
      };
      rec.structureId = sid;
      tileIndex.set(key, rec);
    }

    for (const isl of parsed.islands || []) {
      islandsMeta.set(isl.islandId, {
        islandId: isl.islandId,
        name: isl.name || `Custom Sky Isle #${isl.islandId}`,
        owner: isl.owner || 'neutral',
        faction: isl.faction || 'sun',
        centerQ: isl.centerQ ?? 0,
        centerR: isl.centerR ?? 0,
        radius: isl.radius ?? 2,
        tileIds: [],
        rimTileKeys: [],
        geyserIds: [],
      });
    }

    world.setResource('tileIndex', tileIndex);
    world.setResource('islands', islandsMeta);

    // Recreate all custom island tiles
    for (const t of parsed.tiles) {
      const summary = this._ensureIslandSummary(world, t.islandId || 1, t.q, t.r, {
        islandName: t.islandName,
        owner: t.owner,
        faction: t.faction,
      });

      const tileEntity = world.createEntity('island_tile');
      world.addComponent(
        tileEntity,
        'Position',
        createPositionComponent(t.q, t.r, t.elevation ?? 1, { layerOrder: 0 })
      );
      const comp = createIslandTileComponent({
        islandId: summary.islandId,
        islandName: t.islandName || summary.name,
        owner: t.owner || summary.owner,
        faction: t.faction || summary.faction,
        terrainType: t.terrainType || (t.isRim ? 'rim' : 'grass'),
        isRim: Boolean(t.isRim),
        cliffDepth: t.cliffDepth ?? 2,
        buildable: t.buildable !== undefined ? Boolean(t.buildable) : true,
      });
      if (t.manualRimOverride) {
        comp.manualRimOverride = true;
      }
      world.addComponent(tileEntity, 'IslandTile', comp);

      const key = tileKey(t.q, t.r);
      const rec = tileIndex.get(key) || {
        q: t.q,
        r: t.r,
        islandId: summary.islandId,
        islandTileId: null,
        bridgeTileId: null,
        geyserId: null,
        structureId: null,
      };
      rec.islandId = summary.islandId;
      rec.islandTileId = tileEntity;
      tileIndex.set(key, rec);

      summary.tileIds.push(tileEntity);
      if (comp.isRim) {
        summary.rimTileKeys.push(key);
      }
    }

    // Recreate all custom Storm Geysers
    let geyserCount = 0;
    for (const g of parsed.geysers || []) {
      const res = this.placeStormGeyser(world, g.q, g.r, {
        islandId: g.islandId || 1,
        crystals: g.crystals ?? 1500,
        maxCrystals: g.maxCrystals ?? 1500,
        regenRate: g.regenRate ?? 1.5,
        replaceStructure: true,
      });
      if (res.ok) geyserCount += 1;
    }

    this.recomputeIslandRims(world);
    const energySys = world.getResource('energySystem');
    if (energySys) {
      energySys.update(world);
    }

    world.emit('editor:map_imported', {
      islandCount: islandsMeta.size,
      tileCount: parsed.tiles.length,
      geyserCount,
    });

    return {
      ok: true,
      name: parsed.name || 'Custom Nimbus Archipelago',
      islandCount: islandsMeta.size,
      tileCount: parsed.tiles.length,
      geyserCount,
    };
  }
}
