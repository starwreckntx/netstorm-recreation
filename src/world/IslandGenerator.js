// Procedural & Seeded Floating Island Generator — Blueprint §2.1, §2.2, §4.1–4.3
// Generates the floating islands of Nimbus with multi-tier elevations, cliff rims,
// and Storm Crystal Geysers.

import { tileKey } from '../grid/IsometricGrid.js';
import {
  createPositionComponent,
  createIslandTileComponent,
  createStormGeyserComponent,
} from '../ecs/components.js';

export function createSeededRng(seed = 1997) {
  let state = (Number(seed) >>> 0) || 1997;
  function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  nextRandom.getState = () => state;
  nextRandom.setState = (nextState) => {
    state = (Number(nextState) >>> 0) || 1997;
  };
  return nextRandom;
}

export const DEFAULT_ARCHIPELAGO_SPEC = [
  {
    islandId: 1,
    name: 'Helios Sanctuary (Player Isle)',
    owner: 'player',
    faction: 'sun',
    centerQ: -8,
    centerR: 3,
    radius: 3,
    baseElevation: 1,
    geysers: [
      { dq: -1, dr: 1, crystals: 1400 },
      { dq: 2, dr: -1, crystals: 1100 },
    ],
  },
  {
    islandId: 2,
    name: 'Tempest Caldera (North Nexus)',
    owner: 'neutral',
    faction: 'wind',
    centerQ: 0,
    centerR: -4,
    radius: 2,
    baseElevation: 1,
    geysers: [
      { dq: 0, dr: 0, crystals: 1800 },
      { dq: 1, dr: -1, crystals: 1500 },
    ],
  },
  {
    islandId: 3,
    name: 'Aegis Atoll (South Nexus)',
    owner: 'neutral',
    faction: 'rain',
    centerQ: 0,
    centerR: 4,
    radius: 2,
    baseElevation: 1,
    geysers: [
      { dq: 0, dr: 0, crystals: 1800 },
    ],
  },
  {
    islandId: 4,
    name: 'Fulmen Citadel (Enemy Isle)',
    owner: 'enemy',
    faction: 'thunder',
    centerQ: 8,
    centerR: -3,
    radius: 3,
    baseElevation: 1,
    geysers: [
      { dq: -2, dr: 1, crystals: 1400 },
      { dq: 1, dr: -1, crystals: 1200 },
    ],
  },
];

export class IslandGenerator {
  constructor(grid, options = {}) {
    this.grid = grid;
    this.seed = options.seed ?? 1997;
  }

  /**
   * Generates a multi-island Nimbus archipelago into `world`.
   * Populates `world.getResource('tileIndex')` and `world.getResource('islands')`.
   */
  generateArchipelago(world, islandSpecs = DEFAULT_ARCHIPELAGO_SPEC) {
    const rng = createSeededRng(this.seed);
    const tileIndex = new Map();
    const islandsMeta = new Map();

    // First pass: collect tile coordinates per island using the active grid metric
    const rawIslandTiles = new Map();

    for (const spec of islandSpecs) {
      const coords = [];
      const r = spec.radius;
      for (let dq = -r; dq <= r; dq += 1) {
        for (let dr = -r; dr <= r; dr += 1) {
          const q = spec.centerQ + dq;
          const tileR = spec.centerR + dr;
          const dist = (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
          if (dist <= r) {
            coords.push({ q, r: tileR, dist });
          }
        }
      }
      rawIslandTiles.set(spec.islandId, { spec, coords });
    }

    // Second pass: determine rim status, elevation, and create IslandTile + StormGeyser entities
    const occupiedCoords = new Set();
    for (const { coords } of rawIslandTiles.values()) {
      for (const c of coords) {
        occupiedCoords.add(tileKey(c.q, c.r));
      }
    }

    const createdTileIds = [];
    const createdGeyserIds = [];
    const rimCheckDirs = [
      { dq: 1, dr: 0 },
      { dq: 1, dr: -1 },
      { dq: 0, dr: -1 },
      { dq: -1, dr: 0 },
      { dq: -1, dr: 1 },
      { dq: 0, dr: 1 },
    ];

    for (const [islandId, { spec, coords }] of rawIslandTiles.entries()) {
      const geyserMap = new Map();
      for (const g of spec.geysers || []) {
        geyserMap.set(tileKey(spec.centerQ + g.dq, spec.centerR + g.dr), g);
      }

      const islandSummary = {
        islandId,
        name: spec.name,
        owner: spec.owner,
        faction: spec.faction,
        centerQ: spec.centerQ,
        centerR: spec.centerR,
        radius: spec.radius,
        tileIds: [],
        rimTileKeys: [],
        geyserIds: [],
      };

      for (const c of coords) {
        const key = tileKey(c.q, c.r);
        const isRim = rimCheckDirs.some((d) => !occupiedCoords.has(tileKey(c.q + d.dq, c.r + d.dr)));
        const hasGeyser = geyserMap.has(key);

        // Inner sanctuary tiles sit slightly higher visually unless they host a geyser or rim
        const elevation = (!isRim && c.dist === 0 && !hasGeyser)
          ? spec.baseElevation + 0.35
          : spec.baseElevation;

        let terrainType = 'grass';
        if (hasGeyser) {
          terrainType = 'geyser_pad';
        } else if (c.dist === 0) {
          terrainType = 'sanctuary';
        } else if (isRim) {
          terrainType = 'rim';
        } else if (rng() > 0.72) {
          terrainType = 'stone';
        }

        const cliffDepth = isRim ? (2 + Math.floor(rng() * 2)) : 3;

        const tileEntity = world.createEntity('island_tile');
        world.addComponent(
          tileEntity,
          'Position',
          createPositionComponent(c.q, c.r, elevation, { layerOrder: 0 })
        );
        world.addComponent(
          tileEntity,
          'IslandTile',
          createIslandTileComponent({
            islandId,
            islandName: spec.name,
            owner: spec.owner,
            faction: spec.faction,
            terrainType,
            isRim,
            cliffDepth,
            buildable: !hasGeyser,
          })
        );

        const indexRecord = {
          q: c.q,
          r: c.r,
          islandId,
          islandTileId: tileEntity,
          bridgeTileId: null,
          geyserId: null,
          structureId: null,
        };

        if (hasGeyser) {
          const gSpec = geyserMap.get(key);
          const geyserEntity = world.createEntity('storm_geyser');
          world.addComponent(
            geyserEntity,
            'Position',
            createPositionComponent(c.q, c.r, elevation + 0.1, { layerOrder: 2 })
          );
          world.addComponent(
            geyserEntity,
            'StormGeyser',
            createStormGeyserComponent({
              crystals: gSpec.crystals ?? 1200,
              maxCrystals: gSpec.crystals ?? 1200,
              pulsePhase: Math.round(rng() * 100) / 10,
            })
          );
          indexRecord.geyserId = geyserEntity;
          createdGeyserIds.push(geyserEntity);
          islandSummary.geyserIds.push(geyserEntity);
        }

        tileIndex.set(key, indexRecord);
        createdTileIds.push(tileEntity);
        islandSummary.tileIds.push(tileEntity);
        if (isRim) {
          islandSummary.rimTileKeys.push(key);
        }
      }

      islandsMeta.set(islandId, islandSummary);
    }

    world.setResource('tileIndex', tileIndex);
    world.setResource('islands', islandsMeta);

    return {
      islandCount: islandsMeta.size,
      tileCount: createdTileIds.length,
      geyserCount: createdGeyserIds.length,
      tileIndex,
      islandsMeta,
    };
  }
}

/**
 * Storm Geyser Animation & Crystal Regeneration System (Blueprint §2.1)
 */
export class StormGeyserSystem {
  constructor() {
    this.name = 'StormGeyserSystem';
  }

  update(world, dt) {
    const geyserIds = world.query(['Position', 'StormGeyser']);
    for (const id of geyserIds) {
      const geyser = world.getComponent(id, 'StormGeyser');
      geyser.pulsePhase = (geyser.pulsePhase + dt * 2.8) % (Math.PI * 2);
      if (geyser.crystals < geyser.maxCrystals && geyser.regenRate > 0) {
        geyser.crystals = Math.min(
          geyser.maxCrystals,
          Math.round((geyser.crystals + geyser.regenRate * dt) * 100) / 100
        );
      }
    }
  }
}

export function getTileRecord(world, q, r) {
  const tileIndex = world.getResource('tileIndex');
  if (!tileIndex) return null;
  return tileIndex.get(tileKey(q, r)) || null;
}
