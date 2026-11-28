// Mobile Aerial Siege Units & Sky-Void Flight System — Design §1, §2.1, §5, §6.4
// Implements Driftspire's signature flying siege units (Stone Basalt Barge floating warship,
// Wind Kestrel Wing sky striker, Rain Sleet Drake cryo drake, Thunder Ion Kite arc cruiser).
// Spawned from powered Workshops or Altars, aerial units fly directly across empty sky void
// tiles (ignoring terrestrial bridge pathing constraints) to bombard enemy towers, structures,
// and bridge segments while being targetable by anti-air defenses.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import {
  FACTIONS,
  createPositionComponent,
  createHealthComponent,
  createAerialUnitComponent,
  createAttackComponent,
} from '../ecs/components.js';
import { spendAetherShards } from './ResourceGatheringSystem.js';

export const AERIAL_UNIT_CATALOG = {
  basalt_barge: {
    id: 'basalt_barge',
    name: "Basalt Barge",
    faction: 'stone',
    cost: 160,
    maxHp: 240,
    speed: 2.3,
    range: 3,
    damage: 36,
    cooldown: 1.25,
    splashRadius: 1,
    splashDamageFactor: 0.55,
    burstCount: 1,
    slowFactor: 1.0,
    freezeDuration: 0,
    chainTargets: 1,
    canTargetBridges: true,
    altitude: 2.25,
    projectileType: 'basalt_shot',
  },
  kestrel_wing: {
    id: 'kestrel_wing',
    name: 'Kestrel Wing',
    faction: 'wind',
    cost: 130,
    maxHp: 165,
    speed: 3.5,
    range: 3,
    damage: 24,
    cooldown: 0.75,
    splashRadius: 0,
    splashDamageFactor: 0,
    burstCount: 2,
    antiAirMultiplier: 1.35,
    slowFactor: 1.0,
    freezeDuration: 0,
    chainTargets: 1,
    canTargetBridges: true,
    altitude: 2.4,
    projectileType: 'wind_bolt',
  },
  sleet_drake: {
    id: 'sleet_drake',
    name: 'Sleet Drake',
    faction: 'rain',
    cost: 150,
    maxHp: 210,
    speed: 2.5,
    range: 3,
    damage: 26,
    cooldown: 1.1,
    splashRadius: 0,
    splashDamageFactor: 0,
    burstCount: 1,
    slowFactor: 0.5,
    freezeDuration: 2.2,
    chainTargets: 1,
    canTargetBridges: true,
    altitude: 2.3,
    projectileType: 'frost_shard',
  },
  ion_kite: {
    id: 'ion_kite',
    name: 'Ion Kite',
    faction: 'thunder',
    cost: 165,
    maxHp: 195,
    speed: 2.8,
    range: 3,
    damage: 38,
    cooldown: 1.35,
    splashRadius: 0,
    splashDamageFactor: 0,
    burstCount: 1,
    slowFactor: 1.0,
    freezeDuration: 0,
    chainTargets: 3,
    canTargetBridges: true,
    altitude: 2.35,
    projectileType: 'chain_lightning',
  },
};

export function resolveAerialUnitSpec(factionOrUnitType = 'stone', explicitUnitType = null) {
  if (explicitUnitType && AERIAL_UNIT_CATALOG[explicitUnitType]) {
    return AERIAL_UNIT_CATALOG[explicitUnitType];
  }
  if (factionOrUnitType && AERIAL_UNIT_CATALOG[factionOrUnitType]) {
    return AERIAL_UNIT_CATALOG[factionOrUnitType];
  }
  const faction = FACTIONS[factionOrUnitType] || FACTIONS.stone;
  return AERIAL_UNIT_CATALOG[faction.aerialUnitType] || AERIAL_UNIT_CATALOG.basalt_barge;
}

export function isLaunchStructurePowered(world, grid, structureId, owner = 'player') {
  if (!world.hasEntity(structureId)) return false;
  const pos = world.getComponent(structureId, 'Position');
  if (!pos) return false;

  const consumer = world.getComponent(structureId, 'EnergyConsumer');
  if (consumer) {
    return Boolean(consumer.powered);
  }

  // Check if any friendly EnergySource (or Outpost Relay connected to a friendly EnergySource) powers this Workshop/Altar
  const sourceIds = world.query(['Position', 'EnergySource']);
  const outpostIds = world.query(['Position', 'Outpost']);

  for (const sid of sourceIds) {
    const sPos = world.getComponent(sid, 'Position');
    const source = world.getComponent(sid, 'EnergySource');
    if (!source || source.owner !== owner) continue;
    const dist = grid.distance(sPos.q, sPos.r, pos.q, pos.r);
    if (dist <= (source.radius ?? 3) + 1) {
      return true;
    }
    for (const oid of outpostIds) {
      const oPos = world.getComponent(oid, 'Position');
      const outpost = world.getComponent(oid, 'Outpost');
      if (!outpost || !outpost.active || outpost.owner !== owner) continue;
      if (
        grid.distance(sPos.q, sPos.r, oPos.q, oPos.r) <= (source.radius ?? 3) + 1 &&
        grid.distance(oPos.q, oPos.r, pos.q, pos.r) <= (outpost.relayRadius ?? 3)
      ) {
        return true;
      }
    }
  }

  return false;
}

export function findPoweredLaunchPad(world, grid, owner = 'player', options = {}) {
  const structures = world.query(['Position', 'Structure']);
  let unpoweredCandidate = null;
  let bestPowered = null;

  for (const sid of structures) {
    const st = world.getComponent(sid, 'Structure');
    if (!st || st.owner !== owner) continue;
    if (st.structureType !== 'workshop' && st.structureType !== 'altar') continue;

    const pos = world.getComponent(sid, 'Position');
    const powered = options.ignorePower ? true : isLaunchStructurePowered(world, grid, sid, owner);
    if (powered) {
      // Prefer Workshop over Altar if both are powered
      if (!bestPowered || st.structureType === 'workshop') {
        bestPowered = { entityId: sid, q: pos.q, r: pos.r, structureType: st.structureType };
      }
    } else if (!unpoweredCandidate) {
      unpoweredCandidate = { entityId: sid, q: pos.q, r: pos.r, structureType: st.structureType };
    }
  }

  return {
    poweredPad: bestPowered,
    unpoweredPad: unpoweredCandidate,
  };
}

/**
 * Spawns a mobile aerial siege unit (e.g. Stone Basalt Barge or Wind Kestrel Wing) from a powered
 * Workshop or Altar.
 */
export function spawnAerialUnit(
  world,
  grid,
  owner = 'player',
  faction = null,
  unitType = null,
  options = {}
) {
  let resolvedOptions = options || {};
  let resolvedUnitType = unitType;
  if (unitType && typeof unitType === 'object') {
    resolvedOptions = unitType;
    resolvedUnitType = resolvedOptions.unitType || null;
  }

  const resolvedFaction =
    faction ||
    resolvedOptions.faction ||
    (owner === 'player' ? (steerConfig.defaultFaction || 'stone') : 'thunder');
  const spec = resolveAerialUnitSpec(resolvedFaction, resolvedUnitType);

  let spawnQ = resolvedOptions.q;
  let spawnR = resolvedOptions.r;
  let launchStructureId = null;

  if (spawnQ === undefined || spawnR === undefined || !resolvedOptions.ignoreLaunchPad) {
    const { poweredPad, unpoweredPad } = findPoweredLaunchPad(world, grid, owner, resolvedOptions);
    if (!poweredPad) {
      if (unpoweredPad) {
        return {
          ok: false,
          reason: `Launch ${unpoweredPad.structureType} is unpowered (build a Generator within range)`,
          entityId: null,
        };
      }
      return {
        ok: false,
        reason: 'Requires a powered Workshop or Altar to launch aerial siege units',
        entityId: null,
      };
    }
    launchStructureId = poweredPad.entityId;
    if (spawnQ === undefined) spawnQ = poweredPad.q;
    if (spawnR === undefined) spawnR = poweredPad.r;
  }

  const cost = resolvedOptions.free ? 0 : spec.cost;
  if (cost > 0 && !spendAetherShards(world, owner, cost)) {
    return {
      ok: false,
      reason: `Insufficient Aether Shards for ${spec.name} (requires ${cost})`,
      entityId: null,
    };
  }

  const campaignBonuses = owner === 'player' ? world.getResource('campaignBonuses') : null;
  const speedBonus = (resolvedOptions.speed === undefined && campaignBonuses && campaignBonuses.unitSpeedBonus > 0)
    ? campaignBonuses.unitSpeedBonus
    : 0;
  const effectiveSpeed = Number(((resolvedOptions.speed ?? spec.speed) + speedBonus).toFixed(2));
  const aerialComp = createAerialUnitComponent({
    owner,
    faction: spec.faction,
    unitType: spec.id,
    name: spec.name,
    speed: effectiveSpeed,
    baseSpeed: effectiveSpeed,
    altitude: spec.altitude,
    targetQ: resolvedOptions.targetQ ?? null,
    targetR: resolvedOptions.targetR ?? null,
    targetEntityId: resolvedOptions.targetEntityId ?? null,
    canTargetBridges: spec.canTargetBridges,
  });
  if (speedBonus > 0) {
    aerialComp._campaignSpeedApplied = speedBonus;
  }

  const entityId = world.createEntity(`${owner}_aerial_${spec.id}`);
  world.addComponent(
    entityId,
    'Position',
    createPositionComponent(spawnQ, spawnR, spec.altitude, {
      visualQ: spawnQ,
      visualR: spawnR,
      layerOrder: 6,
    })
  );
  world.addComponent(
    entityId,
    'Health',
    createHealthComponent(resolvedOptions.maxHp ?? spec.maxHp)
  );
  world.addComponent(
    entityId,
    'AerialUnit',
    aerialComp
  );
  world.addComponent(
    entityId,
    'Attack',
    createAttackComponent({
      owner,
      faction: spec.faction,
      range: spec.range,
      minRange: 0,
      damage: resolvedOptions.damage ?? spec.damage,
      cooldown: spec.cooldown,
      splashRadius: spec.splashRadius,
      splashDamageFactor: spec.splashDamageFactor,
      burstCount: spec.burstCount,
      antiAirMultiplier: spec.antiAirMultiplier,
      slowFactor: spec.slowFactor,
      freezeDuration: spec.freezeDuration,
      chainTargets: spec.chainTargets,
      canTargetAerial: true,
      canTargetBridges: true,
      isAerial: true,
      projectileType: spec.projectileType,
    })
  );

  world.emit('aerial:spawned', {
    entityId,
    owner,
    faction: spec.faction,
    unitType: spec.id,
    name: spec.name,
    q: spawnQ,
    r: spawnR,
    launchStructureId,
  });

  return {
    ok: true,
    entityId,
    unitType: spec.id,
    name: spec.name,
    q: spawnQ,
    r: spawnR,
    launchStructureId,
  };
}

export class AerialSiegeSystem {
  constructor(grid) {
    this.name = 'AerialSiegeSystem';
    this.grid = grid;
  }

  init(world) {
    world.setResource('aerialSystem', this);
  }

  spawnAerialUnit(world, grid = this.grid, owner = 'player', faction = null, unitType = null, options = {}) {
    return spawnAerialUnit(world, grid || this.grid, owner, faction, unitType, options);
  }

  assignFlightTarget(world, entityId, targetQ, targetR, targetEntityId = null) {
    if (!world.hasEntity(entityId)) return { ok: false, reason: 'Aerial unit does not exist' };
    const aerial = world.getComponent(entityId, 'AerialUnit');
    if (!aerial) return { ok: false, reason: 'Entity is not an AerialUnit' };
    aerial.targetQ = Number(targetQ);
    aerial.targetR = Number(targetR);
    aerial.targetEntityId = targetEntityId;
    aerial.state = 'flying';
    return { ok: true, entityId, targetQ: aerial.targetQ, targetR: aerial.targetR };
  }

  _getEntityOwner(world, entityId) {
    const st = world.getComponent(entityId, 'Structure');
    if (st) return st.owner;
    const au = world.getComponent(entityId, 'AerialUnit');
    if (au) return au.owner;
    const pr = world.getComponent(entityId, 'Warden');
    if (pr) return pr.owner;
    const rg = world.getComponent(entityId, 'ResourceGatherer');
    if (rg) return rg.owner;
    const bt = world.getComponent(entityId, 'BridgeTile');
    if (bt) return bt.owner;
    return null;
  }

  _findBestSiegeTarget(world, aerialId, pos, aerial) {
    const candidates = world.query(['Position', 'Health']);
    const scenario = world.getResource('scenario');
    let bestId = null;
    let bestScore = -Infinity;

    for (const cid of candidates) {
      if (cid === aerialId) continue;
      const owner = this._getEntityOwner(world, cid);
      if (!owner || owner === aerial.owner || owner === 'neutral') continue;
      if (
        scenario &&
        scenario.rivalPact &&
        (aerial.owner === 'enemy' || aerial.owner === 'enemy2') &&
        (owner === 'enemy' || owner === 'enemy2')
      ) {
        continue;
      }

      const warden = world.getComponent(cid, 'Warden');
      if (warden && (warden.state === 'stunned' || warden.state === 'carried' || warden.state === 'bound')) {
        continue;
      }

      const cPos = world.getComponent(cid, 'Position');
      const dist = this.grid.distance(pos.q, pos.r, cPos.q, cPos.r);

      let priority = 10;
      if (world.hasComponent(cid, 'Attack') && world.hasComponent(cid, 'Structure')) {
        priority = 90; // Prioritize enemy offensive towers
      } else if (world.hasComponent(cid, 'AerialUnit')) {
        priority = 80;
      } else if (world.hasComponent(cid, 'Structure')) {
        priority = 70;
      } else if (world.hasComponent(cid, 'BridgeTile') && aerial.canTargetBridges) {
        priority = 55;
      } else if (warden) {
        priority = 60;
      } else if (world.hasComponent(cid, 'ResourceGatherer')) {
        priority = 45;
      }

      const score = priority - dist * 1.5;
      if (score > bestScore) {
        bestScore = score;
        bestId = cid;
      }
    }

    return bestId;
  }

  update(world, dt) {
    const tileIndex = world.getResource('tileIndex') || new Map();
    const aerialIds = world.query(['Position', 'AerialUnit', 'Health']);

    for (const id of aerialIds) {
      if (!world.hasEntity(id)) continue;
      const pos = world.getComponent(id, 'Position');
      const aerial = world.getComponent(id, 'AerialUnit');
      const attack = world.getComponent(id, 'Attack');

      // Recover from cryo-slow after slowTimer expires
      if (aerial.slowTimer && aerial.slowTimer > 0) {
        aerial.slowTimer = Math.max(0, aerial.slowTimer - dt);
        if (aerial.slowTimer === 0 && aerial.baseSpeed) {
          aerial.speed = aerial.baseSpeed;
        }
      }

      // Validate explicit target entity if set
      if (aerial.targetEntityId !== null && !world.hasEntity(aerial.targetEntityId)) {
        aerial.targetEntityId = null;
      }

      // Auto-acquire an enemy siege target if no destination is currently set
      if (aerial.targetEntityId === null && (aerial.targetQ === null || aerial.targetR === null)) {
        const autoTargetId = this._findBestSiegeTarget(world, id, pos, aerial);
        if (autoTargetId !== null) {
          aerial.targetEntityId = autoTargetId;
        }
      }

      let destQ = aerial.targetQ;
      let destR = aerial.targetR;
      let stopDistance = 0.05;

      if (aerial.targetEntityId !== null && world.hasEntity(aerial.targetEntityId)) {
        const tPos = world.getComponent(aerial.targetEntityId, 'Position');
        if (tPos) {
          destQ = tPos.q;
          destR = tPos.r;
          stopDistance = Math.max(0.5, (attack ? attack.range : 2) - 0.5);
        }
      }

      if (destQ === null || destR === null || !Number.isFinite(destQ) || !Number.isFinite(destR)) {
        aerial.state = 'holding';
        continue;
      }

      const vq = pos.visualQ !== undefined ? pos.visualQ : pos.q;
      const vr = pos.visualR !== undefined ? pos.visualR : pos.r;
      const dq = destQ - vq;
      const dr = destR - vr;
      const euclidDist = Math.hypot(dq, dr);
      const gridDist = this.grid.distance(pos.q, pos.r, Math.round(destQ), Math.round(destR));

      if (gridDist <= stopDistance || euclidDist <= 0.08) {
        if (aerial.targetEntityId === null) {
          pos.visualQ = destQ;
          pos.visualR = destR;
          pos.q = Math.round(destQ);
          pos.r = Math.round(destR);
          aerial.state = 'holding';
        } else {
          aerial.state = 'bombarding';
        }
      } else {
        aerial.state = 'flying';
        const step = Math.min(euclidDist, (aerial.speed || 2.4) * dt);
        const nextVq = vq + (dq / euclidDist) * step;
        const nextVr = vr + (dr / euclidDist) * step;
        pos.visualQ = nextVq;
        pos.visualR = nextVr;
        pos.q = Math.round(nextVq);
        pos.r = Math.round(nextVr);
      }

      // Check whether current tile is empty sky void (proving direct sky-void flight ignoring bridges)
      const rec = tileIndex.get(tileKey(pos.q, pos.r));
      if (!rec || (!rec.islandTileId && !rec.bridgeTileId)) {
        aerial.flewOverVoid = true;
      }
    }
  }
}
