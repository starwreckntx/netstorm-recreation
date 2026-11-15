// High Priest, Golems/Transports & Storm Crystal Economy — Blueprint §2.1, §5
// Manages Storm Crystal reserves, High Priest commands, and autonomous Golem/Transport
// harvesting loops between reachable StormGeysers and Workshops/Altars.

import { steerConfig } from '../config/steerConfig.js';
import {
  createPositionComponent,
  createHealthComponent,
  createPriestComponent,
  createResourceGathererComponent,
  createMovementComponent,
} from '../ecs/components.js';

export function initEconomy(world, options = {}) {
  const startCrystals = Number(options.startingCrystals ?? steerConfig.startingStormCrystals ?? 750);
  const economy = {
    player: {
      crystals: startCrystals,
      totalCollected: 0,
      totalSpent: 0,
      faction: options.playerFaction || steerConfig.defaultFaction || 'sun',
    },
    enemy: {
      crystals: startCrystals,
      totalCollected: 0,
      totalSpent: 0,
      faction: options.enemyFaction || 'thunder',
    },
  };
  world.setResource('economy', economy);
  return economy;
}

export function getStormCrystals(world, owner = 'player') {
  const economy = world.getResource('economy') || initEconomy(world);
  return economy[owner] ? Math.floor(economy[owner].crystals) : 0;
}

export function addStormCrystals(world, owner = 'player', amount = 0) {
  const economy = world.getResource('economy') || initEconomy(world);
  if (!economy[owner] || amount <= 0) return getStormCrystals(world, owner);
  economy[owner].crystals += amount;
  economy[owner].totalCollected += amount;
  world.emit('crystal:deposited', {
    owner,
    amount,
    balance: economy[owner].crystals,
  });
  return Math.floor(economy[owner].crystals);
}

export function spendStormCrystals(world, owner = 'player', amount = 0) {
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

export function spawnHighPriest(world, q, r, options = {}) {
  const owner = options.owner || 'player';
  const faction = options.faction || (owner === 'player' ? (steerConfig.defaultFaction || 'sun') : 'thunder');
  const entityId = world.createEntity(`${owner}_high_priest`);

  world.addComponent(entityId, 'Position', createPositionComponent(q, r, 1.15, { layerOrder: 5 }));
  world.addComponent(
    entityId,
    'Health',
    createHealthComponent(options.maxHp ?? 240, { essentialPriest: true })
  );
  world.addComponent(
    entityId,
    'Priest',
    createPriestComponent({
      owner,
      faction,
      name: owner === 'player' ? 'Arch-Priest of Nimbus' : 'Shadow Hierophant',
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
      unitType: 'priest',
      capacity: 40,
      harvestDuration: 1.0,
    })
  );

  return entityId;
}

export function spawnResourceGolem(world, q, r, options = {}) {
  const owner = options.owner || 'player';
  const entityId = world.createEntity(`${owner}_golem`);

  world.addComponent(entityId, 'Position', createPositionComponent(q, r, 1.1, { layerOrder: 4 }));
  world.addComponent(entityId, 'Health', createHealthComponent(options.maxHp ?? 150));
  world.addComponent(
    entityId,
    'Movement',
    createMovementComponent({ speed: options.speed ?? 2.8 })
  );
  world.addComponent(
    entityId,
    'ResourceGatherer',
    createResourceGathererComponent({
      owner,
      unitType: options.unitType || 'golem',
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
   * Finds the closest reachable StormGeyser with available crystals for an entity at (startQ, startR).
   */
  findBestReachableGeyser(world, startQ, startR) {
    const geyserIds = world.query(['Position', 'StormGeyser']);
    let bestGeyserId = null;
    let bestPathResult = null;
    let bestScore = Infinity;

    for (const gid of geyserIds) {
      const geyser = world.getComponent(gid, 'StormGeyser');
      if (!geyser || geyser.crystals < 5) continue;
      const gPos = world.getComponent(gid, 'Position');

      // If already adjacent to this geyser
      if (this.grid.distance(startQ, startR, gPos.q, gPos.r) <= 1) {
        return {
          geyserId: gid,
          pathResult: { found: true, path: [{ q: startQ, r: startR }], totalCost: 0 },
        };
      }

      const pathRes = this.pathfinder.findPathToAdjacent(world, startQ, startR, gPos.q, gPos.r);
      if (pathRes.found) {
        const loadPenalty = (geyser.activeHarvesters || 0) * 1.5;
        const score = pathRes.totalCost + loadPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestGeyserId = gid;
          bestPathResult = pathRes;
        }
      }
    }

    return bestGeyserId ? { geyserId: bestGeyserId, pathResult: bestPathResult } : null;
  }

  /**
   * Finds the closest reachable friendly drop-off (Workshop, Altar, or friendly Island Sanctuary).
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

    // Reset activeHarvesters counter on geysers each tick
    for (const gid of world.query(['StormGeyser'])) {
      const g = world.getComponent(gid, 'StormGeyser');
      g.activeHarvesters = 0;
    }

    for (const id of gathererIds) {
      const gatherer = world.getComponent(id, 'ResourceGatherer');
      const pos = world.getComponent(id, 'Position');
      const mov = world.getComponent(id, 'Movement');
      const priest = world.getComponent(id, 'Priest');

      // If this entity is a Priest that is stunned, carried, sacrificed, or manually moving, skip auto-golem loop
      if (priest) {
        if (priest.state === 'stunned' || priest.state === 'carried' || priest.state === 'sacrificed') {
          continue;
        }
        // High Priest harvests crystals when standing adjacent to a geyser while idle
        if (mov.path && mov.pathIndex < mov.path.length) {
          priest.state = 'moving';
          continue;
        }
        priest.state = 'idle';
        for (const gid of world.query(['Position', 'StormGeyser'])) {
          const gPos = world.getComponent(gid, 'Position');
          const geyser = world.getComponent(gid, 'StormGeyser');
          if (geyser.crystals > 0 && this.grid.distance(pos.q, pos.r, gPos.q, gPos.r) <= 1) {
            priest.state = 'harvesting';
            gatherer.harvestTimer += dt;
            if (gatherer.harvestTimer >= gatherer.harvestDuration) {
              gatherer.harvestTimer = 0;
              const chunk = Math.min(15, geyser.crystals);
              geyser.crystals -= chunk;
              addStormCrystals(world, gatherer.owner, chunk);
            }
            break;
          }
        }
        continue;
      }

      // Skip Golems/Transports currently assigned to a High Priest capture mission (Gate G6)
      if (gatherer.state === 'to_stunned_priest' || gatherer.state === 'carrying_priest') {
        continue;
      }

      if (gatherer.targetGeyserId && world.hasEntity(gatherer.targetGeyserId)) {
        const g = world.getComponent(gatherer.targetGeyserId, 'StormGeyser');
        if (g) g.activeHarvesters += 1;
      }

      // Autonomous Golem/Transport State Machine: idle -> to_geyser -> harvesting -> to_dropoff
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
          const found = this.findBestReachableGeyser(world, pos.q, pos.r);
          if (found) {
            gatherer.targetGeyserId = found.geyserId;
            gatherer.state = 'to_geyser';
            mov.path = found.pathResult.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
            const last = mov.path[mov.path.length - 1];
            mov.targetQ = last.q;
            mov.targetR = last.r;
          }
        }
      } else if (gatherer.state === 'to_geyser') {
        if (!gatherer.targetGeyserId || !world.hasEntity(gatherer.targetGeyserId)) {
          gatherer.state = 'idle';
          continue;
        }
        const gPos = world.getComponent(gatherer.targetGeyserId, 'Position');
        const geyser = world.getComponent(gatherer.targetGeyserId, 'StormGeyser');
        if (!geyser || geyser.crystals <= 0) {
          gatherer.targetGeyserId = null;
          gatherer.state = 'idle';
          continue;
        }

        if (this.grid.distance(pos.q, pos.r, gPos.q, gPos.r) <= 1) {
          mov.path = [];
          mov.pathIndex = 0;
          gatherer.state = 'harvesting';
          gatherer.harvestTimer = 0;
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          // Path finished or interrupted before reaching geyser -> re-evaluate
          gatherer.state = 'idle';
        }
      } else if (gatherer.state === 'harvesting') {
        if (!gatherer.targetGeyserId || !world.hasEntity(gatherer.targetGeyserId)) {
          gatherer.state = 'idle';
          continue;
        }
        const geyser = world.getComponent(gatherer.targetGeyserId, 'StormGeyser');
        if (!geyser || geyser.crystals <= 0) {
          gatherer.state = gatherer.carrying > 0 ? 'idle' : 'idle';
          continue;
        }

        gatherer.harvestTimer += dt;
        if (gatherer.harvestTimer >= gatherer.harvestDuration) {
          gatherer.harvestTimer = 0;
          const needed = gatherer.capacity - gatherer.carrying;
          const taken = Math.min(needed, geyser.crystals);
          geyser.crystals = Math.round((geyser.crystals - taken) * 100) / 100;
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
          addStormCrystals(world, gatherer.owner, delivered);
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
