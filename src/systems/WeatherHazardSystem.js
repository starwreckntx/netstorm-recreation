// Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds — Gate G12
// Implements deterministic roaming Sky Funnels (sky whirlwinds), Squall Bolts (lightning strikes),
// temporary Rim Erosion (island-edge weathering & recovery), and Aether Surges (vent yield boosts).
// Fully compatible with both `hex-isometric` and `square-isometric` topologies and StateSnapshotManager.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import { createSeededRng } from '../world/IslandGenerator.js';

export const WEATHER_HAZARD_CATALOG = {
  sky_funnel: {
    id: 'sky_funnel',
    name: 'Sky Funnel',
    duration: 12.0,
    radius: 1,
    speed: 1.45,
    damagePerSecond: 14,
    bridgeDamagePerSecond: 18,
    color: '#38bdf8',
  },
  squall_bolt: {
    id: 'squall_bolt',
    name: 'Squall Bolt',
    duration: 1.5,
    radius: 1,
    instantDamage: 32,
    color: '#c084fc',
  },
  rim_erosion: {
    id: 'rim_erosion',
    name: 'Rim Erosion',
    duration: 10.0,
    radius: 1,
    color: '#f59e0b',
  },
  aether_surge: {
    id: 'aether_surge',
    name: 'Aether Surge',
    duration: 10.0,
    regenMultiplier: 2.5,
    bonusShards: 120,
    color: '#34d399',
  },
};

export class WeatherHazardSystem {
  constructor(grid, options = {}) {
    this.name = 'WeatherHazardSystem';
    this.grid = grid;
    this.rng = createSeededRng(options.seed ?? 7331);
    this.frontInterval = options.frontInterval ?? 14.0;
    this.frontTimer = options.initialDelay ?? 7.0;
    this.nextHazardId = 1;
    this.activeHazards = [];
    this.erodedTiles = []; // { tileEntityId, q, r, remaining, previousBuildable }
    this.activeSurges = []; // { ventEntityId, q, r, remaining, originalRegenRate }
    this.hazardHistory = [];
  }

  init(world) {
    world.setResource('weatherSystem', this);
  }

  getActiveHazards() {
    return this.activeHazards.slice();
  }

  getErodedTiles() {
    return this.erodedTiles.slice();
  }

  getActiveSurges() {
    return this.activeSurges.slice();
  }

  /**
   * Spawns a specific Squall weather hazard deterministically at (q, r).
   */
  spawnHazard(world, kind, q, r, options = {}) {
    const spec = WEATHER_HAZARD_CATALOG[kind];
    if (!spec) {
      return { ok: false, reason: `Unknown weather hazard kind "${kind}"` };
    }

    const intensity = Math.max(0.25, Number(options.intensity ?? steerConfig.stormIntensity ?? 1.0));
    const webgl = world.getResource('webglPipeline');
    const combat = world.getResource('combatSystem');
    const id = `haz_${this.nextHazardId++}`;

    if (kind === 'sky_funnel') {
      const targetQ = options.targetQ !== undefined ? Number(options.targetQ) : Number(q) + (this.rng() > 0.5 ? 4 : -4);
      const targetR = options.targetR !== undefined ? Number(options.targetR) : Number(r) + (this.rng() > 0.5 ? 2 : -2);
      const hazard = {
        id,
        kind: 'sky_funnel',
        name: spec.name,
        q: Number(q),
        r: Number(r),
        visualQ: Number(q),
        visualR: Number(r),
        targetQ,
        targetR,
        speed: options.speed ?? spec.speed,
        radius: options.radius ?? spec.radius,
        remaining: options.duration ?? spec.duration,
        maxDuration: options.duration ?? spec.duration,
        damagePerSecond: (options.damagePerSecond ?? spec.damagePerSecond) * intensity,
        bridgeDamagePerSecond: (options.bridgeDamagePerSecond ?? spec.bridgeDamagePerSecond) * intensity,
        tickAccumulator: 0,
        affectedEntities: 0,
      };
      this.activeHazards.push(hazard);
      if (webgl && typeof webgl.spawnParticleBurst === 'function') {
        webgl.spawnParticleBurst(hazard.q, hazard.r, 'wind', 14);
      }
      this._recordAndEmit(world, hazard);
      return { ok: true, hazard };
    }

    if (kind === 'squall_bolt') {
      const damage = Math.round((options.damage ?? spec.instantDamage) * intensity);
      const radius = options.radius ?? spec.radius;
      const hitEntityIds = [];

      for (const eid of world.query(['Position', 'Health'])) {
        if (!world.hasEntity(eid)) continue;
        // Do not strike already stunned/carried/sacrificed Wardens
        const warden = world.getComponent(eid, 'Warden');
        if (warden && (warden.state === 'stunned' || warden.state === 'carried' || warden.state === 'sacrificed')) {
          continue;
        }
        const pos = world.getComponent(eid, 'Position');
        if (this.grid.distance(q, r, pos.q, pos.r) <= radius) {
          if (combat) {
            combat.applyDamage(world, eid, damage, { owner: 'environment', kind: 'squall_bolt' });
          } else {
            const hp = world.getComponent(eid, 'Health');
            hp.hp = Math.max(1, hp.hp - damage);
          }
          hitEntityIds.push(eid);
        }
      }

      const hazard = {
        id,
        kind: 'squall_bolt',
        name: spec.name,
        q: Number(q),
        r: Number(r),
        visualQ: Number(q),
        visualR: Number(r),
        radius,
        remaining: options.duration ?? spec.duration,
        maxDuration: options.duration ?? spec.duration,
        hitEntityIds,
      };
      this.activeHazards.push(hazard);
      if (webgl && typeof webgl.triggerLightningBolt === 'function') {
        webgl.triggerLightningBolt(Number(q), Number(r) - 2, Number(q), Number(r), spec.color);
      }
      this._recordAndEmit(world, hazard);
      return { ok: true, hazard, hitEntityIds };
    }

    if (kind === 'rim_erosion') {
      const tileIndex = world.getResource('tileIndex') || new Map();
      const rec = tileIndex.get(tileKey(q, r));
      if (!rec || !rec.islandTileId || !world.hasEntity(rec.islandTileId)) {
        return { ok: false, reason: `No island rim tile at (${q}, ${r}) to erode` };
      }
      const islandTile = world.getComponent(rec.islandTileId, 'IslandTile');
      if (rec.structureId && world.hasEntity(rec.structureId)) {
        return { ok: false, reason: 'Cannot erode an island tile fortified by a structure' };
      }
      if (rec.ventId && world.hasEntity(rec.ventId)) {
        return { ok: false, reason: 'Cannot erode an Aether Vent pad' };
      }

      const duration = options.duration ?? spec.duration;
      const existing = this.erodedTiles.find((e) => e.tileEntityId === rec.islandTileId);
      if (existing) {
        existing.remaining = Math.max(existing.remaining, duration);
      } else {
        const previousBuildable = islandTile.buildable;
        islandTile.eroded = true;
        islandTile.buildable = false;
        islandTile.erosionTimer = duration;
        this.erodedTiles.push({
          tileEntityId: rec.islandTileId,
          q: Number(q),
          r: Number(r),
          remaining: duration,
          previousBuildable,
        });
      }

      const hazard = {
        id,
        kind: 'rim_erosion',
        name: spec.name,
        q: Number(q),
        r: Number(r),
        visualQ: Number(q),
        visualR: Number(r),
        remaining: duration,
        maxDuration: duration,
        tileEntityId: rec.islandTileId,
      };
      this.activeHazards.push(hazard);
      if (webgl && typeof webgl.spawnParticleBurst === 'function') {
        webgl.spawnParticleBurst(Number(q), Number(r), 'stone', 10);
      }
      this._recordAndEmit(world, hazard);
      return { ok: true, hazard, tileEntityId: rec.islandTileId };
    }

    if (kind === 'aether_surge') {
      const ventIds = world.query(['Position', 'AetherVent']);
      let targetVentId = options.ventEntityId ?? null;
      if (targetVentId === null) {
        let bestDist = Infinity;
        for (const vid of ventIds) {
          const vPos = world.getComponent(vid, 'Position');
          const d = this.grid.distance(q, r, vPos.q, vPos.r);
          if (d < bestDist) {
            bestDist = d;
            targetVentId = vid;
          }
        }
      }
      if (targetVentId === null || !world.hasEntity(targetVentId)) {
        return { ok: false, reason: 'No Aether Vent found for Aether Surge' };
      }

      const vent = world.getComponent(targetVentId, 'AetherVent');
      const vPos = world.getComponent(targetVentId, 'Position');
      const duration = options.duration ?? spec.duration;
      const bonusShards = Math.round((options.bonusShards ?? spec.bonusShards) * intensity);

      vent.crystals = Math.min(vent.maxCrystals, vent.crystals + bonusShards);
      const existing = this.activeSurges.find((s) => s.ventEntityId === targetVentId);
      if (existing) {
        existing.remaining = Math.max(existing.remaining, duration);
      } else {
        const originalRegenRate = vent.regenRate;
        vent.regenRate = Number((originalRegenRate * (options.regenMultiplier ?? spec.regenMultiplier)).toFixed(2));
        vent.surging = true;
        this.activeSurges.push({
          ventEntityId: targetVentId,
          q: vPos.q,
          r: vPos.r,
          remaining: duration,
          originalRegenRate,
        });
      }

      const hazard = {
        id,
        kind: 'aether_surge',
        name: spec.name,
        q: vPos.q,
        r: vPos.r,
        visualQ: vPos.q,
        visualR: vPos.r,
        remaining: duration,
        maxDuration: duration,
        ventEntityId: targetVentId,
        bonusShards,
      };
      this.activeHazards.push(hazard);
      if (webgl && typeof webgl.spawnParticleBurst === 'function') {
        webgl.spawnParticleBurst(vPos.q, vPos.r, 'rain', 14);
      }
      this._recordAndEmit(world, hazard);
      return { ok: true, hazard, ventEntityId: targetVentId };
    }

    return { ok: false, reason: `Unhandled hazard kind "${kind}"` };
  }

  /**
   * Triggers one deterministic Squall weather front event (Sky Funnel, Squall Bolt,
   * Rim Erosion on an unfortified rim tile, or Aether Surge on a vent).
   */
  triggerSquallFront(world) {
    const roll = this.rng();
    if (roll < 0.35) {
      // Spawn a Sky Funnel drifting across the central Squall chasm
      const startQ = Math.round((this.rng() - 0.5) * 8);
      const startR = Math.round((this.rng() - 0.5) * 6);
      const targetQ = -startQ + (startQ === 0 ? 3 : 0);
      const targetR = -startR + (startR === 0 ? 2 : 0);
      return this.spawnHazard(world, 'sky_funnel', startQ, startR, { targetQ, targetR });
    }
    if (roll < 0.62) {
      // Trigger Rim Erosion on a free island rim tile
      const rimCandidates = [];
      const tileIndex = world.getResource('tileIndex') || new Map();
      for (const tid of world.query(['Position', 'IslandTile'])) {
        const tile = world.getComponent(tid, 'IslandTile');
        if (!tile.isRim || tile.eroded) continue;
        const pos = world.getComponent(tid, 'Position');
        const rec = tileIndex.get(tileKey(pos.q, pos.r));
        if (rec && !rec.structureId && !rec.ventId) {
          rimCandidates.push({ q: pos.q, r: pos.r });
        }
      }
      if (rimCandidates.length > 0) {
        const pick = rimCandidates[Math.floor(this.rng() * rimCandidates.length)];
        return this.spawnHazard(world, 'rim_erosion', pick.q, pick.r);
      }
    }
    if (roll < 0.82) {
      // Trigger an Aether Surge on a random Aether Vent
      const ventIds = world.query(['Position', 'AetherVent']);
      if (ventIds.length > 0) {
        const vid = ventIds[Math.floor(this.rng() * ventIds.length)];
        const vPos = world.getComponent(vid, 'Position');
        return this.spawnHazard(world, 'aether_surge', vPos.q, vPos.r, { ventEntityId: vid });
      }
    }
    // Otherwise fire a Squall Bolt in the central contested airspace
    const q = Math.round((this.rng() - 0.5) * 6);
    const r = Math.round((this.rng() - 0.5) * 4);
    return this.spawnHazard(world, 'squall_bolt', q, r);
  }

  _recordAndEmit(world, hazard) {
    this.hazardHistory.push({
      id: hazard.id,
      kind: hazard.kind,
      q: hazard.q,
      r: hazard.r,
      tick: world.tickCount,
    });
    if (this.hazardHistory.length > 40) {
      this.hazardHistory.shift();
    }
    world.emit('weather:hazard_spawned', {
      id: hazard.id,
      kind: hazard.kind,
      name: hazard.name,
      q: hazard.q,
      r: hazard.r,
    });
  }

  update(world, dt) {
    const intensity = Number(steerConfig.stormIntensity ?? 1.0);
    const combat = world.getResource('combatSystem');

    // 1. Periodic Squall Front scheduling (when stormIntensity > 0)
    if (intensity > 0) {
      this.frontTimer -= dt * intensity;
      if (this.frontTimer <= 0) {
        this.frontTimer = this.frontInterval;
        this.triggerSquallFront(world);
      }
    }

    // 2. Advance active hazards (especially roaming Sky Funnels)
    for (let i = this.activeHazards.length - 1; i >= 0; i -= 1) {
      const h = this.activeHazards[i];
      h.remaining -= dt;

      if (h.kind === 'sky_funnel' && h.remaining > 0) {
        const dq = h.targetQ - h.visualQ;
        const dr = h.targetR - h.visualR;
        const dist = Math.hypot(dq, dr);
        if (dist > 0.1) {
          const step = Math.min(dist, h.speed * dt);
          h.visualQ += (dq / dist) * step;
          h.visualR += (dr / dist) * step;
          h.q = Math.round(h.visualQ);
          h.r = Math.round(h.visualR);
        } else {
          // Reverse course smoothly across the Squall
          const prevTargetQ = h.targetQ;
          const prevTargetR = h.targetR;
          h.targetQ = -prevTargetQ;
          h.targetR = -prevTargetR;
        }

        // Apply funnel wind shear damage every 0.5s to entities within radius
        h.tickAccumulator = (h.tickAccumulator || 0) + dt;
        if (h.tickAccumulator >= 0.5) {
          const stepDt = h.tickAccumulator;
          h.tickAccumulator = 0;
          for (const eid of world.query(['Position', 'Health'])) {
            if (!world.hasEntity(eid)) continue;
            const pos = world.getComponent(eid, 'Position');
            if (this.grid.distance(h.q, h.r, pos.q, pos.r) > h.radius) continue;

            const isBridge = world.hasComponent(eid, 'BridgeTile');
            const isAerial = world.hasComponent(eid, 'AerialUnit');
            const isHauler = world.hasComponent(eid, 'ResourceGatherer');
            if (!isBridge && !isAerial && !isHauler) continue;

            // Outpost-anchored solid bridges resist Sky Funnel shear
            if (isBridge) {
              const bt = world.getComponent(eid, 'BridgeTile');
              if (bt.anchoredByOutpost) continue;
            }

            const dmg = Math.max(
              1,
              Math.round((isBridge ? h.bridgeDamagePerSecond : h.damagePerSecond) * stepDt)
            );
            if (combat) {
              combat.applyDamage(world, eid, dmg, { owner: 'environment', kind: 'sky_funnel' });
            } else {
              const hp = world.getComponent(eid, 'Health');
              hp.hp = Math.max(1, hp.hp - dmg);
            }
            h.affectedEntities += 1;
          }
        }
      }

      if (h.remaining <= 0) {
        this.activeHazards.splice(i, 1);
        world.emit('weather:hazard_expired', { id: h.id, kind: h.kind, q: h.q, r: h.r });
      }
    }

    // 3. Recover eroded island rim tiles once their timer expires
    for (let i = this.erodedTiles.length - 1; i >= 0; i -= 1) {
      const er = this.erodedTiles[i];
      er.remaining -= dt;
      if (world.hasEntity(er.tileEntityId)) {
        const tile = world.getComponent(er.tileEntityId, 'IslandTile');
        if (tile) {
          tile.erosionTimer = Math.max(0, er.remaining);
          if (er.remaining <= 0) {
            tile.eroded = false;
            tile.buildable = er.previousBuildable !== undefined ? er.previousBuildable : true;
            tile.erosionTimer = 0;
          }
        }
      }
      if (er.remaining <= 0) {
        this.erodedTiles.splice(i, 1);
        world.emit('weather:rim_recovered', { tileEntityId: er.tileEntityId, q: er.q, r: er.r });
      }
    }

    // 4. Expire temporary Aether Surges and restore original vent regenRate
    for (let i = this.activeSurges.length - 1; i >= 0; i -= 1) {
      const sg = this.activeSurges[i];
      sg.remaining -= dt;
      if (sg.remaining <= 0) {
        if (world.hasEntity(sg.ventEntityId)) {
          const vent = world.getComponent(sg.ventEntityId, 'AetherVent');
          if (vent) {
            vent.regenRate = sg.originalRegenRate;
            vent.surging = false;
          }
        }
        this.activeSurges.splice(i, 1);
        world.emit('weather:surge_expired', { ventEntityId: sg.ventEntityId, q: sg.q, r: sg.r });
      }
    }
  }

  serialize() {
    return {
      frontInterval: this.frontInterval,
      frontTimer: this.frontTimer,
      nextHazardId: this.nextHazardId,
      rngState: typeof this.rng?.getState === 'function' ? this.rng.getState() : null,
      activeHazards: JSON.parse(JSON.stringify(this.activeHazards)),
      erodedTiles: JSON.parse(JSON.stringify(this.erodedTiles)),
      activeSurges: JSON.parse(JSON.stringify(this.activeSurges)),
      hazardHistory: JSON.parse(JSON.stringify(this.hazardHistory)),
    };
  }

  deserialize(data) {
    if (!data) return;
    this.frontInterval = Number(data.frontInterval) || 14.0;
    this.frontTimer = Number(data.frontTimer) || 7.0;
    this.nextHazardId = Number(data.nextHazardId) || 1;
    if (data.rngState !== null && data.rngState !== undefined && typeof this.rng?.setState === 'function') {
      this.rng.setState(data.rngState);
    }
    this.activeHazards = JSON.parse(JSON.stringify(data.activeHazards || []));
    this.erodedTiles = JSON.parse(JSON.stringify(data.erodedTiles || []));
    this.activeSurges = JSON.parse(JSON.stringify(data.activeSurges || []));
    this.hazardHistory = JSON.parse(JSON.stringify(data.hazardHistory || []));
  }
}
