// Warden, Haulers/Transports & Aether Shard Economy — Design §2.1, §5
// Manages Aether Shard reserves, Warden commands, and autonomous Hauler/Transport
// harvesting loops between reachable AetherVents and Workshops/Altars.

import { steerConfig } from '../config/steerConfig.js';
import {
  createPositionComponent,
  createHealthComponent,
  createWardenComponent,
  createResourceGathererComponent,
  createMovementComponent,
} from '../ecs/components.js';

export function initEconomy(world, options = {}) {
  const startCrystals = Number(options.startingCrystals ?? steerConfig.startingAetherShards ?? 750);
  const economy = {
    player: {
      crystals: startCrystals,
      totalCollected: 0,
      totalSpent: 0,
      faction: options.playerFaction || steerConfig.defaultFaction || 'stone',
    },
    enemy: {
      crystals: startCrystals,
      totalCollected: 0,
      totalSpent: 0,
      faction: options.enemyFaction || 'thunder',
    },
  };
  if (options.enemy2Faction) {
    economy.enemy2 = {
      crystals: Number(options.enemy2StartingCrystals ?? startCrystals),
      totalCollected: 0,
      totalSpent: 0,
      faction: options.enemy2Faction,
    };
  }
  world.setResource('economy', economy);
  return economy;
}

export function getAetherShards(world, owner = 'player') {
  const economy = world.getResource('economy') || initEconomy(world);
  return economy[owner] ? Math.floor(economy[owner].crystals) : 0;
}

export function addAetherShards(world, owner = 'player', amount = 0) {
  const economy = world.getResource('economy') || initEconomy(world);
  if (!economy[owner] || amount <= 0) return getAetherShards(world, owner);
  economy[owner].crystals += amount;
  economy[owner].totalCollected += amount;
  world.emit('crystal:deposited', {
    owner,
    amount,
    balance: economy[owner].crystals,
  });
  return Math.floor(economy[owner].crystals);
}

export function spendAetherShards(world, owner = 'player', amount = 0) {
  const economy = world.getResource('economy') || initEconomy(world);
  if (!economy[owner] || amount < 0) return false;
  if (economy[owner].crystals < amount) {
    return false;
  }
  economy[owner].crystals -= amount;
  economy[owner].totalSpent += amount;
  world.emit('crystal:spent', {
    owner,
    amount,
    balance: economy[owner].crystals,
  });
  return true;
}

export function spawnWarden(world, q, r, options = {}) {
  const owner = options.owner || 'player';
  const faction = options.faction || (owner === 'player' ? (steerConfig.defaultFaction || 'stone') : 'thunder');
  const entityId = world.createEntity(`${owner}_warden`);

  world.addComponent(entityId, 'Position', createPositionComponent(q, r, 1.15, { layerOrder: 5 }));
  world.addComponent(
    entityId,
    'Health',
    createHealthComponent(options.maxHp ?? 240, { essentialWarden: true })
  );
  world.addComponent(
    entityId,
    'Warden',
    createWardenComponent({
      owner,
      faction,
      name:
        options.name ||
        (owner === 'player'
          ? 'Arch-Warden of Squall'
          : (owner === 'enemy2' ? 'Tempest Sovereign' : 'Shadow Hierophant')),
    })
  );
  world.addComponent(
    entityId,
    'Movement',
    createMovementComponent({ speed: options.speed ?? 2.4 })
  );
  world.addComponent(
    entityId,
    'ResourceGatherer',
    createResourceGathererComponent({
      owner,
      unitType: 'warden',
      capacity: 40,
      harvestDuration: 1.0,
    })
  );

  return entityId;
}

export function spawnResourceHauler(world, q, r, options = {}) {
  const owner = options.owner || 'player';
  const entityId = world.createEntity(`${owner}_hauler`);
  const campaignBonuses = owner === 'player' ? world.getResource('campaignBonuses') : null;
  const speedBonus = (options.speed === undefined && campaignBonuses && campaignBonuses.unitSpeedBonus > 0)
    ? campaignBonuses.unitSpeedBonus
    : 0;
  const movComp = createMovementComponent({
    speed: Number(((options.speed ?? 2.8) + speedBonus).toFixed(2)),
  });
  if (speedBonus > 0) {
    movComp._campaignSpeedApplied = speedBonus;
  }

  world.addComponent(entityId, 'Position', createPositionComponent(q, r, 1.1, { layerOrder: 4 }));
  world.addComponent(entityId, 'Health', createHealthComponent(options.maxHp ?? 150));
  world.addComponent(entityId, 'Movement', movComp);
  world.addComponent(
    entityId,
    'ResourceGatherer',
    createResourceGathererComponent({
      owner,
      unitType: options.unitType || 'hauler',
      capacity: options.capacity ?? 50,
      harvestDuration: options.harvestDuration ?? 1.0,
    })
  );

  return entityId;
}

export class ResourceGatheringSystem {
  constructor(grid, pathfinder) {
    this.name = 'ResourceGatheringSystem';
    this.grid = grid;
    this.pathfinder = pathfinder;
  }

  init(world) {
    if (!world.getResource('economy')) {
      initEconomy(world);
    }
    world.setResource('resourceSystem', this);
  }

  /**
   * Finds the closest reachable AetherVent with available crystals for an entity at (startQ, startR).
   */
  findBestReachableVent(world, startQ, startR) {
    const ventIds = world.query(['Position', 'AetherVent']);
    let bestVentId = null;
    let bestPathResult = null;
    let bestScore = Infinity;

    for (const gid of ventIds) {
      const vent = world.getComponent(gid, 'AetherVent');
      if (!vent || vent.crystals < 5) continue;
      const gPos = world.getComponent(gid, 'Position');

      // If already adjacent to this vent
      if (this.grid.distance(startQ, startR, gPos.q, gPos.r) <= 1) {
        return {
          ventId: gid,
          pathResult: { found: true, path: [{ q: startQ, r: startR }], totalCost: 0 },
        };
      }

      const pathRes = this.pathfinder.findPathToAdjacent(world, startQ, startR, gPos.q, gPos.r);
      if (pathRes.found) {
        const loadPenalty = (vent.activeHarvesters || 0) * 1.5;
        const score = pathRes.totalCost + loadPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestVentId = gid;
          bestPathResult = pathRes;
        }
      }
    }

    return bestVentId ? { ventId: bestVentId, pathResult: bestPathResult } : null;
  }

  /**
   * Finds the closest reachable friendly drop-off (Workshop, Altar, or friendly Island Haven).
   */
  findBestDropoff(world, owner, startQ, startR) {
    const structures = world.query(['Position', 'Structure']);
    const candidates = [];

    for (const sid of structures) {
      const st = world.getComponent(sid, 'Structure');
      if (st.owner !== owner) continue;
      if (st.structureType === 'workshop' || st.structureType === 'altar') {
        const sPos = world.getComponent(sid, 'Position');
        candidates.push({ id: sid, q: sPos.q, r: sPos.r });
      }
    }

    // Fallback to owner's home island center if no workshop/altar exists yet
    if (candidates.length === 0) {
      const islands = world.getResource('islands');
      if (islands) {
        for (const meta of islands.values()) {
          if (meta.owner === owner) {
            candidates.push({ id: null, q: meta.centerQ, r: meta.centerR });
          }
        }
      }
    }

    let best = null;
    let bestCost = Infinity;

    for (const cand of candidates) {
      if (this.grid.distance(startQ, startR, cand.q, cand.r) <= 1) {
        return {
          dropoffId: cand.id,
          q: cand.q,
          r: cand.r,
          pathResult: { found: true, path: [{ q: startQ, r: startR }], totalCost: 0 },
        };
      }
      const res = this.pathfinder.findPathToAdjacent(world, startQ, startR, cand.q, cand.r);
      if (res.found && res.totalCost < bestCost) {
        bestCost = res.totalCost;
        best = {
          dropoffId: cand.id,
          q: cand.q,
          r: cand.r,
          pathResult: res,
        };
      }
    }

    return best;
  }

  update(world, dt) {
    const gathererIds = world.query(['Position', 'ResourceGatherer', 'Movement']);

    // Reset activeHarvesters counter on vents each tick
    for (const gid of world.query(['AetherVent'])) {
      const g = world.getComponent(gid, 'AetherVent');
      g.activeHarvesters = 0;
    }

    for (const id of gathererIds) {
      const gatherer = world.getComponent(id, 'ResourceGatherer');
      const pos = world.getComponent(id, 'Position');
      const mov = world.getComponent(id, 'Movement');
      const warden = world.getComponent(id, 'Warden');

      // If this entity is a Warden that is stunned, carried, bound, or manually moving, skip auto-hauler loop
      if (warden) {
        if (warden.state === 'stunned' || warden.state === 'carried' || warden.state === 'bound') {
          continue;
        }
        // Warden harvests crystals when standing adjacent to a vent while idle
        if (mov.path && mov.pathIndex < mov.path.length) {
          warden.state = 'moving';
          continue;
        }
        warden.state = 'idle';
        for (const gid of world.query(['Position', 'AetherVent'])) {
          const gPos = world.getComponent(gid, 'Position');
          const vent = world.getComponent(gid, 'AetherVent');
          if (vent.crystals > 0 && this.grid.distance(pos.q, pos.r, gPos.q, gPos.r) <= 1) {
            warden.state = 'harvesting';
            gatherer.harvestTimer += dt;
            if (gatherer.harvestTimer >= gatherer.harvestDuration) {
              gatherer.harvestTimer = 0;
              const chunk = Math.min(15, vent.crystals);
              vent.crystals -= chunk;
              addAetherShards(world, gatherer.owner, chunk);
            }
            break;
          }
        }
        continue;
      }

      // Skip Haulers/Transports currently assigned to a Warden capture mission (Gate G6)
      if (gatherer.state === 'to_stunned_warden' || gatherer.state === 'carrying_warden') {
        continue;
      }

      if (gatherer.targetVentId && world.hasEntity(gatherer.targetVentId)) {
        const g = world.getComponent(gatherer.targetVentId, 'AetherVent');
        if (g) g.activeHarvesters += 1;
      }

      // Autonomous Hauler/Transport State Machine: idle -> to_vent -> harvesting -> to_dropoff
      if (gatherer.state === 'idle') {
        if (gatherer.carrying > 0) {
          const drop = this.findBestDropoff(world, gatherer.owner, pos.q, pos.r);
          if (drop) {
            gatherer.targetDropoffId = drop.dropoffId;
            gatherer.state = 'to_dropoff';
            mov.path = drop.pathResult.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
            const last = mov.path[mov.path.length - 1];
            mov.targetQ = last.q;
            mov.targetR = last.r;
          }
        } else {
          const found = this.findBestReachableVent(world, pos.q, pos.r);
          if (found) {
            gatherer.targetVentId = found.ventId;
            gatherer.state = 'to_vent';
            mov.path = found.pathResult.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
            const last = mov.path[mov.path.length - 1];
            mov.targetQ = last.q;
            mov.targetR = last.r;
          }
        }
      } else if (gatherer.state === 'to_vent') {
        if (!gatherer.targetVentId || !world.hasEntity(gatherer.targetVentId)) {
          gatherer.state = 'idle';
          continue;
        }
        const gPos = world.getComponent(gatherer.targetVentId, 'Position');
        const vent = world.getComponent(gatherer.targetVentId, 'AetherVent');
        if (!vent || vent.crystals <= 0) {
          gatherer.targetVentId = null;
          gatherer.state = 'idle';
          continue;
        }

        if (this.grid.distance(pos.q, pos.r, gPos.q, gPos.r) <= 1) {
          mov.path = [];
          mov.pathIndex = 0;
          gatherer.state = 'harvesting';
          gatherer.harvestTimer = 0;
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          // Path finished or interrupted before reaching vent -> re-evaluate
          gatherer.state = 'idle';
        }
      } else if (gatherer.state === 'harvesting') {
        if (!gatherer.targetVentId || !world.hasEntity(gatherer.targetVentId)) {
          gatherer.state = 'idle';
          continue;
        }
        const vent = world.getComponent(gatherer.targetVentId, 'AetherVent');
        if (!vent || vent.crystals <= 0) {
          gatherer.state = gatherer.carrying > 0 ? 'idle' : 'idle';
          continue;
        }

        gatherer.harvestTimer += dt;
        if (gatherer.harvestTimer >= gatherer.harvestDuration) {
          gatherer.harvestTimer = 0;
          const needed = gatherer.capacity - gatherer.carrying;
          const taken = Math.min(needed, vent.crystals);
          vent.crystals = Math.round((vent.crystals - taken) * 100) / 100;
          gatherer.carrying += taken;

          const drop = this.findBestDropoff(world, gatherer.owner, pos.q, pos.r);
          if (drop) {
            gatherer.targetDropoffId = drop.dropoffId;
            gatherer.state = 'to_dropoff';
            mov.path = drop.pathResult.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
            const last = mov.path[mov.path.length - 1];
            mov.targetQ = last.q;
            mov.targetR = last.r;
          } else {
            gatherer.state = 'idle';
          }
        }
      } else if (gatherer.state === 'to_dropoff') {
        const drop = this.findBestDropoff(world, gatherer.owner, pos.q, pos.r);
        if (!drop) {
          gatherer.state = 'idle';
          continue;
        }
        if (this.grid.distance(pos.q, pos.r, drop.q, drop.r) <= 1) {
          const delivered = gatherer.carrying;
          gatherer.carrying = 0;
          gatherer.totalHarvested += delivered;
          addAetherShards(world, gatherer.owner, delivered);
          gatherer.state = 'idle';
          mov.path = [];
          mov.pathIndex = 0;
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          // Re-assign dropoff path
          mov.path = drop.pathResult.path;
          mov.pathIndex = mov.path.length > 1 ? 1 : 0;
        }
      }
    }
  }
}
