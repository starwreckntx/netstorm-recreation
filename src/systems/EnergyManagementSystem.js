// Elemental Energy Grid & Structure Construction System — Blueprint §1, §2.1, §5
// Distributes Sun (universal), Wind, Rain, and Thunder energy from Generators/Temples
// to stationary offensive/defensive structures on islands and bridges.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import {
  FACTIONS,
  STRUCTURE_CATALOG,
  createPositionComponent,
  createHealthComponent,
  createStructureComponent,
  createEnergySourceComponent,
  createEnergyConsumerComponent,
  createAttackComponent,
  createDefenseComponent,
  createAltarComponent,
  createOutpostComponent,
} from '../ecs/components.js';
import { spendStormCrystals, spawnResourceGolem } from './ResourceGatheringSystem.js';

export function canConstructStructure(world, grid, q, r, structureType, owner = 'player') {
  const spec = STRUCTURE_CATALOG[structureType];
  if (!spec) {
    return { valid: false, reason: `Unknown structure type "${structureType}"` };
  }

  const tileIndex = world.getResource('tileIndex');
  if (!tileIndex) {
    return { valid: false, reason: 'World tileIndex not initialized' };
  }

  const rec = tileIndex.get(tileKey(q, r));
  if (!rec) {
    return { valid: false, reason: 'Cannot build in empty sky void' };
  }

  if (rec.structureId && world.hasEntity(rec.structureId)) {
    return { valid: false, reason: 'Tile already has a structure' };
  }

  if (rec.geyserId && world.hasEntity(rec.geyserId)) {
    return { valid: false, reason: 'Cannot build directly on top of a Storm Geyser' };
  }

  let builtOnBridge = false;
  if (rec.islandTileId && world.hasEntity(rec.islandTileId)) {
    const islandTile = world.getComponent(rec.islandTileId, 'IslandTile');
    if (!islandTile.buildable) {
      return { valid: false, reason: 'Island tile is not buildable' };
    }
  } else if (rec.bridgeTileId && world.hasEntity(rec.bridgeTileId)) {
    const bridgeTile = world.getComponent(rec.bridgeTileId, 'BridgeTile');
    if (!bridgeTile || bridgeTile.state === 'crumbling') {
      return { valid: false, reason: 'Cannot build on a crumbling bridge' };
    }
    if (!spec.canBuildOnBridge) {
      return {
        valid: false,
        reason: `${spec.name} requires solid island bedrock and cannot be built on a bridge`,
      };
    }
    builtOnBridge = true;
  } else {
    return { valid: false, reason: 'No valid surface at target tile' };
  }

  return {
    valid: true,
    builtOnBridge,
    spec,
    reason: 'Valid structure site',
  };
}

export function constructStructure(world, grid, q, r, structureType, options = {}) {
  const owner = options.owner || 'player';
  const factionId = options.faction || (owner === 'player' ? (steerConfig.defaultFaction || 'sun') : 'thunder');
  const faction = FACTIONS[factionId] || FACTIONS.sun;

  const check = canConstructStructure(world, grid, q, r, structureType, owner);
  if (!check.valid) {
    return { ok: false, reason: check.reason, entityId: null };
  }

  const cost = options.free ? 0 : check.spec.cost;
  if (cost > 0 && !spendStormCrystals(world, owner, cost)) {
    return { ok: false, reason: `Insufficient Storm Crystals (requires ${cost})`, entityId: null };
  }

  const entityId = world.createEntity(`${owner}_${structureType}`);
  world.addComponent(entityId, 'Position', createPositionComponent(q, r, 1.15, { layerOrder: 3 }));
  world.addComponent(entityId, 'Health', createHealthComponent(check.spec.maxHp));

  let displayName = check.spec.name;
  if (structureType === 'tower') {
    displayName = faction.towerName;
  } else if (structureType === 'barricade') {
    displayName = faction.defenseName;
  } else if (structureType === 'generator') {
    displayName = `${faction.name} Temple Generator`;
  } else if (structureType === 'outpost') {
    displayName = 'Outpost Relay';
  }

  world.addComponent(
    entityId,
    'Structure',
    createStructureComponent({
      owner,
      faction: faction.id,
      structureType,
      name: displayName,
      cost: check.spec.cost,
      builtOnBridge: check.builtOnBridge,
    })
  );

  if (structureType === 'generator') {
    const energyType = options.energyType || faction.energyType || 'sun';
    world.addComponent(
      entityId,
      'EnergySource',
      createEnergySourceComponent({
        owner,
        energyType,
        radius: options.radius ?? 3,
        output: options.output ?? 6,
        isUniversal: energyType === 'sun',
      })
    );
  } else if (structureType === 'tower') {
    world.addComponent(
      entityId,
      'EnergyConsumer',
      createEnergyConsumerComponent({
        owner,
        requiredType: faction.energyType,
        powered: false,
      })
    );
    world.addComponent(
      entityId,
      'Attack',
      createAttackComponent({
        owner,
        faction: faction.id,
      })
    );
  } else if (structureType === 'barricade') {
    world.addComponent(
      entityId,
      'EnergyConsumer',
      createEnergyConsumerComponent({
        owner,
        requiredType: faction.energyType,
        powered: false,
      })
    );
    world.addComponent(
      entityId,
      'Defense',
      createDefenseComponent({
        owner,
        faction: faction.id,
      })
    );
  } else if (structureType === 'altar') {
    world.addComponent(
      entityId,
      'Altar',
      createAltarComponent({
        owner,
        faction: faction.id,
      })
    );
  } else if (structureType === 'outpost') {
    const outpostComp = createOutpostComponent({
      owner,
      faction: faction.id,
      anchorRadius: options.anchorRadius ?? 1,
      territoryRadius: options.territoryRadius ?? 2,
      relayRadius: options.relayRadius ?? 3,
    });
    world.addComponent(entityId, 'Outpost', outpostComp);

    // Extend buildable territory on nearby neutral island tiles within territoryRadius
    for (const tid of world.query(['Position', 'IslandTile'])) {
      const tPos = world.getComponent(tid, 'Position');
      const it = world.getComponent(tid, 'IslandTile');
      if (grid.distance(q, r, tPos.q, tPos.r) <= outpostComp.territoryRadius) {
        if (it.owner === 'neutral') {
          it.owner = owner;
          it.faction = faction.id;
        }
        if (it.terrainType !== 'geyser_pad') {
          it.buildable = true;
        }
      }
    }
  } else if (structureType === 'workshop') {
    // Spawn an automated Golem on an adjacent walkable tile when a Workshop is constructed
    if (options.spawnGolem !== false) {
      const tileIndex = world.getResource('tileIndex');
      let spawnCoord = { q, r };
      for (const n of grid.getNeighbors(q, r)) {
        const nRec = tileIndex.get(tileKey(n.q, n.r));
        if (nRec && (nRec.islandTileId || nRec.bridgeTileId) && !nRec.geyserId && !nRec.structureId) {
          spawnCoord = { q: n.q, r: n.r };
          break;
        }
      }
      spawnResourceGolem(world, spawnCoord.q, spawnCoord.r, { owner });
    }
  }

  const tileIndex = world.getResource('tileIndex');
  const rec = tileIndex.get(tileKey(q, r));
  rec.structureId = entityId;

  // If an Outpost Relay is built on a bridge tile, immediately stabilize that bridge tile
  if (structureType === 'outpost' && rec.bridgeTileId && world.hasEntity(rec.bridgeTileId)) {
    const bt = world.getComponent(rec.bridgeTileId, 'BridgeTile');
    if (bt) {
      bt.state = 'solid';
      bt.stabilityTimer = bt.stabilizeDuration || 4.0;
      bt.decayTimer = 0;
      bt.traversalCost = 1.0;
      bt.anchoredByOutpost = true;
      bt.anchoredToIsland = true;
    }
  }

  // Recompute bridge connectivity if built on a bridge OR if an Outpost Relay was built on an island rim
  const bridgeSys = world.getResource('bridgeSystem');
  if ((check.builtOnBridge || structureType === 'outpost') && bridgeSys) {
    bridgeSys.recomputeConnectivity(world);
  }

  world.emit('structure:changed', {
    type: 'constructed',
    entityId,
    owner,
    faction: faction.id,
    structureType,
    q,
    r,
  });

  return { ok: true, entityId, builtOnBridge: check.builtOnBridge };
}

export class EnergyManagementSystem {
  constructor(grid) {
    this.name = 'EnergyManagementSystem';
    this.grid = grid;
  }

  init(world) {
    world.setResource('energySystem', this);
  }

  /**
   * Checks whether an EnergySource can power an EnergyConsumer.
   * Per Blueprint §2.1: Each structure requires a specific elemental energy,
   * while Sun energy serves as a universal power source.
   */
  canSourcePowerConsumer(sourceComp, consumerComp) {
    if (!sourceComp || !consumerComp) return false;
    if (sourceComp.owner !== consumerComp.owner) return false;
    if (sourceComp.energyType === consumerComp.requiredType) return true;
    if (sourceComp.energyType === 'sun' || sourceComp.isUniversal) return true;
    return false;
  }

  update(world) {
    const sourceIds = world.query(['Position', 'EnergySource']);
    const consumerIds = world.query(['Position', 'EnergyConsumer']);
    const outpostIds = world.query(['Position', 'Outpost']);

    // Reset consumer power states
    for (const cid of consumerIds) {
      const consumer = world.getComponent(cid, 'EnergyConsumer');
      consumer.powered = false;
      consumer.poweredByEntityId = null;
      consumer.powerEfficiency = 0;
    }

    for (const sid of sourceIds) {
      const source = world.getComponent(sid, 'EnergySource');
      source.poweredConsumers = [];
    }

    // Assign power from sources within radius (or relayed via a friendly Outpost Relay)
    for (const cid of consumerIds) {
      const cPos = world.getComponent(cid, 'Position');
      const consumer = world.getComponent(cid, 'EnergyConsumer');

      let bestSourceId = null;
      let bestEfficiency = 0;

      for (const sid of sourceIds) {
        const sPos = world.getComponent(sid, 'Position');
        const source = world.getComponent(sid, 'EnergySource');
        if (!this.canSourcePowerConsumer(source, consumer)) continue;
        if (source.poweredConsumers.length >= source.output) continue;

        const dist = this.grid.distance(sPos.q, sPos.r, cPos.q, cPos.r);
        let inRange = dist <= source.radius;

        if (!inRange && outpostIds.length > 0) {
          for (const oid of outpostIds) {
            const oPos = world.getComponent(oid, 'Position');
            const outpost = world.getComponent(oid, 'Outpost');
            if (!outpost || !outpost.active || outpost.owner !== consumer.owner) continue;
            const distSourceToOutpost = this.grid.distance(sPos.q, sPos.r, oPos.q, oPos.r);
            const distOutpostToConsumer = this.grid.distance(oPos.q, oPos.r, cPos.q, cPos.r);
            if (distSourceToOutpost <= source.radius + 1 && distOutpostToConsumer <= (outpost.relayRadius || 3)) {
              inRange = true;
              break;
            }
          }
        }

        if (inRange) {
          const eff = source.energyType === consumer.requiredType ? 1.15 : 1.0;
          if (eff > bestEfficiency) {
            bestEfficiency = eff;
            bestSourceId = sid;
          }
        }
      }

      if (bestSourceId !== null) {
        const source = world.getComponent(bestSourceId, 'EnergySource');
        source.poweredConsumers.push(cid);
        consumer.powered = true;
        consumer.poweredByEntityId = bestSourceId;
        consumer.powerEfficiency = bestEfficiency;
      }
    }
  }
}
