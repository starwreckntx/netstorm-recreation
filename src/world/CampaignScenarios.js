// Playable Squall Campaign & Skirmish Scenarios — Gates G8 & P18 (Design §1, §2.1–2.3)
// Defines Act I (Missions 1–3) and Act II (Missions 4–6: Rimeveil Conflux, Vortex Gauntlet,
// and Spire of Dominion Multi-Warden Boss Isles) with 2-AI rival factions (`enemy` + `enemy2`),
// roaming Sky Funnels / Squall weather integration, and live objective evaluation.

import { DEFAULT_ARCHIPELAGO_SPEC } from './IslandGenerator.js';

export const CAMPAIGN_SCENARIOS = {
  mission_1_stone_haven: {
    id: 'mission_1_stone_haven',
    act: 1,
    title: 'Mission 1: Stone Haven Awakening',
    subtitle: 'Span the Squall Void, Harvest Aether Vents & Perform the First Altar Binding',
    recommendedFaction: 'stone',
    startingCrystals: 750,
    aiDecisionInterval: 6.5,
    victoryBindingsRequired: 1,
    objectiveText: 'Bridge to Tempest Caldera or Aegis Atoll, stun the Enemy Warden, and binding them at your Altar.',
    islands: DEFAULT_ARCHIPELAGO_SPEC,
    playerStart: {
      wardenQ: -8,
      wardenR: 3,
      haulers: [{ q: -7, r: 3 }],
      structures: [
        { q: -8, r: 2, type: 'altar', faction: 'stone' },
        { q: -6, r: 3, type: 'generator', faction: 'stone' },
      ],
    },
    enemyStart: {
      faction: 'thunder',
      wardenQ: 8,
      wardenR: -3,
      haulers: [{ q: 7, r: -3 }],
      structures: [
        { q: 8, r: -2, type: 'altar', faction: 'thunder' },
        { q: 6, r: -3, type: 'generator', faction: 'stone' },
        { q: 5, r: -2, type: 'tower', faction: 'thunder' },
      ],
    },
  },

  mission_2_tempest_crossing: {
    id: 'mission_2_tempest_crossing',
    act: 1,
    title: 'Mission 2: Tempest Crossing',
    subtitle: 'Five-Island Gale Archipelago with Central Eye-of-the-Aether Shard Spire',
    recommendedFaction: 'wind',
    startingCrystals: 950,
    aiDecisionInterval: 5.0,
    victoryBindingsRequired: 1,
    objectiveText: 'Capture the central Eye of Squall (0, 0) vents and defeat the Rain Citadel across the chasm.',
    islands: [
      {
        islandId: 1,
        name: 'Zephyr Haven (Player Isle)',
        owner: 'player',
        faction: 'wind',
        centerQ: -8,
        centerR: 3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 1500 },
          { dq: 2, dr: -1, crystals: 1250 },
        ],
      },
      {
        islandId: 2,
        name: 'North Gale Outpost',
        owner: 'neutral',
        faction: 'wind',
        centerQ: -2,
        centerR: -3,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1600 }],
      },
      {
        islandId: 3,
        name: 'Eye of Squall (Central Nexus)',
        owner: 'neutral',
        faction: 'stone',
        centerQ: 0,
        centerR: 0,
        radius: 2,
        baseElevation: 1.2,
        vents: [
          { dq: 0, dr: 0, crystals: 2200 },
          { dq: 1, dr: -1, crystals: 1700 },
        ],
      },
      {
        islandId: 4,
        name: 'South Squall Atoll',
        owner: 'neutral',
        faction: 'rain',
        centerQ: 2,
        centerR: 3,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1600 }],
      },
      {
        islandId: 5,
        name: 'Boreas Bastion (Enemy Isle)',
        owner: 'enemy',
        faction: 'rain',
        centerQ: 8,
        centerR: -3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -2, dr: 1, crystals: 1500 },
          { dq: 1, dr: -1, crystals: 1400 },
        ],
      },
    ],
    playerStart: {
      wardenQ: -8,
      wardenR: 3,
      haulers: [
        { q: -7, r: 3 },
        { q: -8, r: 4 },
      ],
      structures: [
        { q: -8, r: 2, type: 'altar', faction: 'wind' },
        { q: -6, r: 3, type: 'generator', faction: 'stone' },
        { q: -5, r: 2, type: 'tower', faction: 'wind' },
      ],
    },
    enemyStart: {
      faction: 'rain',
      wardenQ: 8,
      wardenR: -3,
      haulers: [{ q: 7, r: -3 }],
      structures: [
        { q: 8, r: -2, type: 'altar', faction: 'rain' },
        { q: 6, r: -3, type: 'generator', faction: 'stone' },
        { q: 5, r: -2, type: 'tower', faction: 'rain' },
        { q: 5, r: -1, type: 'barricade', faction: 'rain' },
      ],
    },
  },

  mission_3_four_aspects: {
    id: 'mission_3_four_aspects',
    act: 1,
    title: 'Mission 3: Duel of the Four Aspects',
    subtitle: 'Six-Island Squall Ring — High-Intensity Elemental Warfare',
    recommendedFaction: 'thunder',
    startingCrystals: 1150,
    aiDecisionInterval: 4.0,
    victoryBindingsRequired: 1,
    objectiveText: 'Breach the dual-tower Fulmen Citadel across the 6-island ring and complete the Altar Binding.',
    islands: [
      {
        islandId: 1,
        name: 'Granite Sovereign (Player Isle)',
        owner: 'player',
        faction: 'stone',
        centerQ: -8,
        centerR: 3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 1650 },
          { dq: 2, dr: -1, crystals: 1400 },
        ],
      },
      {
        islandId: 2,
        name: 'Zephyr Spire (NW)',
        owner: 'neutral',
        faction: 'wind',
        centerQ: -3,
        centerR: -2,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1850 }],
      },
      {
        islandId: 3,
        name: 'Squall Crown (Heart of the Storm)',
        owner: 'neutral',
        faction: 'thunder',
        centerQ: 0,
        centerR: 0,
        radius: 2,
        baseElevation: 1.35,
        vents: [
          { dq: 0, dr: 0, crystals: 2400 },
          { dq: -1, dr: 1, crystals: 1800 },
        ],
      },
      {
        islandId: 4,
        name: 'Glacier Shoal (SE)',
        owner: 'neutral',
        faction: 'rain',
        centerQ: 3,
        centerR: 2,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1850 }],
      },
      {
        islandId: 5,
        name: 'Pyre Watch (SW)',
        owner: 'neutral',
        faction: 'stone',
        centerQ: -2,
        centerR: 5,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1600 }],
      },
      {
        islandId: 6,
        name: 'Fulmen Arch-Citadel (Enemy Isle)',
        owner: 'enemy',
        faction: 'thunder',
        centerQ: 8,
        centerR: -3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -2, dr: 1, crystals: 1700 },
          { dq: 1, dr: -1, crystals: 1550 },
        ],
      },
    ],
    playerStart: {
      wardenQ: -8,
      wardenR: 3,
      haulers: [
        { q: -7, r: 3 },
        { q: -8, r: 4 },
      ],
      structures: [
        { q: -8, r: 2, type: 'altar', faction: 'stone' },
        { q: -6, r: 3, type: 'generator', faction: 'stone' },
        { q: -5, r: 2, type: 'tower', faction: 'thunder' },
      ],
    },
    enemyStart: {
      faction: 'thunder',
      wardenQ: 8,
      wardenR: -3,
      haulers: [
        { q: 7, r: -3 },
        { q: 8, r: -4 },
      ],
      structures: [
        { q: 8, r: -2, type: 'altar', faction: 'thunder' },
        { q: 6, r: -3, type: 'generator', faction: 'stone' },
        { q: 5, r: -2, type: 'tower', faction: 'thunder' },
        { q: 6, r: -1, type: 'tower', faction: 'rain' },
      ],
    },
  },
};

export const ACT2_CAMPAIGN_SCENARIOS = {
  mission_4_rimeveil_conflux: {
    id: 'mission_4_rimeveil_conflux',
    act: 2,
    title: 'Mission 4: Rimeveil Conflux',
    subtitle: 'Act II Opening — Dual Rival Citadels Across the Frozen Squall Conflux',
    recommendedFaction: 'rain',
    startingCrystals: 1250,
    aiDecisionInterval: 3.8,
    weatherFrontInterval: 10.0,
    rivalPact: false,
    victoryBindingsRequired: 1,
    objectiveText: 'Navigate the roaming Sky Funnel, contest the surging Conflux vents, and bind either rival Warden.',
    islands: [
      {
        islandId: 1,
        name: 'Rimewatch Haven (Player Isle)',
        owner: 'player',
        faction: 'rain',
        centerQ: -9,
        centerR: 3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 1750 },
          { dq: 2, dr: -1, crystals: 1500 },
        ],
      },
      {
        islandId: 2,
        name: 'Frostshelf Atoll (NW)',
        owner: 'neutral',
        faction: 'rain',
        centerQ: -3,
        centerR: -2,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1850 }],
      },
      {
        islandId: 3,
        name: 'Rimeveil Conflux (Central Surge)',
        owner: 'neutral',
        faction: 'stone',
        centerQ: 0,
        centerR: 2,
        radius: 2,
        baseElevation: 1.25,
        vents: [
          { dq: 0, dr: 0, crystals: 2400 },
          { dq: 1, dr: -1, crystals: 1850 },
        ],
      },
      {
        islandId: 4,
        name: 'Boreal Drift (NE)',
        owner: 'neutral',
        faction: 'wind',
        centerQ: 3,
        centerR: -4,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1750 }],
      },
      {
        islandId: 5,
        name: 'Rimeveil Bastion (Rival I)',
        owner: 'enemy',
        faction: 'rain',
        centerQ: 8,
        centerR: -2,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -2, dr: 1, crystals: 1650 },
          { dq: 1, dr: -1, crystals: 1550 },
        ],
      },
      {
        islandId: 6,
        name: 'Galewatch Aerie (Rival II)',
        owner: 'enemy2',
        faction: 'wind',
        centerQ: 6,
        centerR: 5,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 1650 },
          { dq: 1, dr: -1, crystals: 1500 },
        ],
      },
    ],
    playerStart: {
      wardenQ: -9,
      wardenR: 3,
      haulers: [
        { q: -8, r: 3 },
        { q: -9, r: 4 },
      ],
      structures: [
        { q: -9, r: 2, type: 'altar', faction: 'rain' },
        { q: -7, r: 3, type: 'generator', faction: 'stone' },
        { q: -6, r: 3, type: 'tower', faction: 'rain' },
      ],
    },
    enemyStart: {
      faction: 'rain',
      wardenName: 'Rime Sovereign',
      wardenQ: 8,
      wardenR: -2,
      haulers: [{ q: 7, r: -2 }],
      structures: [
        { q: 8, r: -1, type: 'altar', faction: 'rain' },
        { q: 6, r: -2, type: 'generator', faction: 'stone' },
        { q: 5, r: -2, type: 'tower', faction: 'rain' },
        { q: 6, r: -3, type: 'barricade', faction: 'rain' },
      ],
    },
    secondaryEnemyStart: {
      owner: 'enemy2',
      faction: 'wind',
      wardenName: 'Tempest Sovereign',
      wardenQ: 6,
      wardenR: 5,
      haulers: [{ q: 5, r: 5 }],
      structures: [
        { q: 6, r: 4, type: 'altar', faction: 'wind' },
        { q: 4, r: 5, type: 'generator', faction: 'stone' },
        { q: 3, r: 5, type: 'tower', faction: 'wind' },
      ],
    },
    initialHazards: [
      {
        kind: 'sky_funnel',
        q: -1,
        r: 0,
        options: { targetQ: 4, targetR: 1, duration: 18.0 },
      },
      {
        kind: 'aether_surge',
        q: 0,
        r: 2,
        options: { duration: 14.0 },
      },
    ],
  },

  mission_5_vortex_gauntlet: {
    id: 'mission_5_vortex_gauntlet',
    act: 2,
    title: 'Mission 5: Vortex Gauntlet',
    subtitle: 'Seven-Isle Twin-Funnel Chasm Against Wind & Stone Rival Citadels',
    recommendedFaction: 'wind',
    startingCrystals: 1400,
    aiDecisionInterval: 3.4,
    weatherFrontInterval: 8.5,
    rivalPact: false,
    victoryBindingsRequired: 1,
    objectiveText: 'Anchor bridges with Outpost Relays against twin Sky Funnels and bind a rival Warden across the Gauntlet.',
    islands: [
      {
        islandId: 1,
        name: 'Kestrel Bastion (Player Isle)',
        owner: 'player',
        faction: 'wind',
        centerQ: -10,
        centerR: 3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 1850 },
          { dq: 2, dr: -1, crystals: 1600 },
        ],
      },
      {
        islandId: 2,
        name: 'Shearwind Step (NW)',
        owner: 'neutral',
        faction: 'wind',
        centerQ: -4,
        centerR: -1,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1900 }],
      },
      {
        islandId: 3,
        name: 'Basalt Spur (SW)',
        owner: 'neutral',
        faction: 'stone',
        centerQ: -4,
        centerR: 6,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1850 }],
      },
      {
        islandId: 4,
        name: 'Vortex Eye Spire (Center)',
        owner: 'neutral',
        faction: 'thunder',
        centerQ: 0,
        centerR: 1,
        radius: 2,
        baseElevation: 1.35,
        vents: [
          { dq: 0, dr: 0, crystals: 2500 },
          { dq: 1, dr: -1, crystals: 1950 },
        ],
      },
      {
        islandId: 5,
        name: 'Cloudbreak Shoal (NE)',
        owner: 'neutral',
        faction: 'rain',
        centerQ: 4,
        centerR: -4,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1900 }],
      },
      {
        islandId: 6,
        name: 'Cyclone Roost (Rival I)',
        owner: 'enemy',
        faction: 'wind',
        centerQ: 9,
        centerR: -3,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -2, dr: 1, crystals: 1800 },
          { dq: 1, dr: -1, crystals: 1650 },
        ],
      },
      {
        islandId: 7,
        name: 'Obsidian Redoubt (Rival II)',
        owner: 'enemy2',
        faction: 'stone',
        centerQ: 7,
        centerR: 5,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 1800 },
          { dq: 1, dr: -1, crystals: 1650 },
        ],
      },
    ],
    playerStart: {
      wardenQ: -10,
      wardenR: 3,
      haulers: [
        { q: -9, r: 3 },
        { q: -10, r: 4 },
      ],
      structures: [
        { q: -10, r: 2, type: 'altar', faction: 'wind' },
        { q: -8, r: 3, type: 'generator', faction: 'stone' },
        { q: -7, r: 3, type: 'tower', faction: 'wind' },
        { q: -7, r: 2, type: 'outpost', faction: 'wind' },
      ],
    },
    enemyStart: {
      faction: 'wind',
      wardenName: 'Shadow Hierophant',
      wardenQ: 9,
      wardenR: -3,
      haulers: [
        { q: 8, r: -3 },
        { q: 9, r: -4 },
      ],
      structures: [
        { q: 9, r: -2, type: 'altar', faction: 'wind' },
        { q: 7, r: -3, type: 'generator', faction: 'stone' },
        { q: 6, r: -3, type: 'tower', faction: 'wind' },
        { q: 7, r: -1, type: 'tower', faction: 'wind' },
      ],
    },
    secondaryEnemyStart: {
      owner: 'enemy2',
      faction: 'stone',
      wardenName: 'Tempest Sovereign',
      wardenQ: 7,
      wardenR: 5,
      haulers: [{ q: 6, r: 5 }],
      structures: [
        { q: 7, r: 4, type: 'altar', faction: 'stone' },
        { q: 5, r: 5, type: 'generator', faction: 'stone' },
        { q: 4, r: 5, type: 'tower', faction: 'stone' },
        { q: 5, r: 6, type: 'barricade', faction: 'stone' },
      ],
    },
    initialHazards: [
      {
        kind: 'sky_funnel',
        q: -2,
        r: 1,
        options: { targetQ: 3, targetR: -1, duration: 20.0 },
      },
      {
        kind: 'sky_funnel',
        q: 2,
        r: 3,
        options: { targetQ: -3, targetR: 2, duration: 20.0 },
      },
    ],
  },

  mission_6_spire_of_dominion: {
    id: 'mission_6_spire_of_dominion',
    act: 2,
    isBossIsle: true,
    title: 'Mission 6: Spire of Dominion',
    subtitle: 'Act II Finale — Eight-Isle Multi-Warden Boss Archipelago (Dual Altar Binding)',
    recommendedFaction: 'thunder',
    startingCrystals: 1650,
    aiDecisionInterval: 3.0,
    weatherFrontInterval: 7.5,
    rivalPact: true,
    victoryBindingsRequired: 2,
    objectiveText: 'Shatter the Twin Boss Pact: stun, capture, and bind BOTH the Fulmen Archon and Rime Sovereign at your Altar!',
    islands: [
      {
        islandId: 1,
        name: 'Sovereign Haven (Player Isle)',
        owner: 'player',
        faction: 'stone',
        centerQ: -10,
        centerR: 4,
        radius: 3,
        baseElevation: 1,
        vents: [
          { dq: -1, dr: 1, crystals: 2000 },
          { dq: 2, dr: -1, crystals: 1750 },
        ],
      },
      {
        islandId: 2,
        name: 'North Sky-Pillar',
        owner: 'neutral',
        faction: 'wind',
        centerQ: -4,
        centerR: -2,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 2000 }],
      },
      {
        islandId: 3,
        name: 'South Basalt Step',
        owner: 'neutral',
        faction: 'stone',
        centerQ: -4,
        centerR: 7,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1950 }],
      },
      {
        islandId: 4,
        name: 'Dominion Core Nexus',
        owner: 'neutral',
        faction: 'thunder',
        centerQ: 0,
        centerR: 1,
        radius: 2,
        baseElevation: 1.45,
        vents: [
          { dq: 0, dr: 0, crystals: 2600 },
          { dq: 1, dr: -1, crystals: 2100 },
        ],
      },
      {
        islandId: 5,
        name: 'Frostbridge Relay',
        owner: 'neutral',
        faction: 'rain',
        centerQ: 3,
        centerR: -4,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1950 }],
      },
      {
        islandId: 6,
        name: 'Tempest Causeway',
        owner: 'neutral',
        faction: 'wind',
        centerQ: 2,
        centerR: 6,
        radius: 2,
        baseElevation: 1,
        vents: [{ dq: 0, dr: 0, crystals: 1950 }],
      },
      {
        islandId: 7,
        name: 'Fulmen High Spire (Boss I)',
        owner: 'enemy',
        faction: 'thunder',
        centerQ: 9,
        centerR: -4,
        radius: 3,
        baseElevation: 1.15,
        vents: [
          { dq: -2, dr: 1, crystals: 1950 },
          { dq: 1, dr: -1, crystals: 1800 },
        ],
      },
      {
        islandId: 8,
        name: 'Glacier High Spire (Boss II)',
        owner: 'enemy2',
        faction: 'rain',
        centerQ: 8,
        centerR: 5,
        radius: 3,
        baseElevation: 1.15,
        vents: [
          { dq: -1, dr: 1, crystals: 1950 },
          { dq: 1, dr: -1, crystals: 1800 },
        ],
      },
    ],
    playerStart: {
      wardenQ: -10,
      wardenR: 4,
      haulers: [
        { q: -9, r: 4 },
        { q: -10, r: 5 },
      ],
      structures: [
        { q: -10, r: 3, type: 'altar', faction: 'stone' },
        { q: -8, r: 4, type: 'generator', faction: 'stone' },
        { q: -7, r: 4, type: 'tower', faction: 'thunder' },
        { q: -7, r: 3, type: 'outpost', faction: 'stone' },
      ],
    },
    enemyStart: {
      faction: 'thunder',
      wardenName: 'Fulmen Archon',
      wardenMaxHp: 320,
      wardenQ: 9,
      wardenR: -4,
      haulers: [
        { q: 8, r: -4 },
        { q: 9, r: -5 },
      ],
      structures: [
        { q: 9, r: -3, type: 'altar', faction: 'thunder' },
        { q: 7, r: -4, type: 'generator', faction: 'stone' },
        { q: 6, r: -4, type: 'tower', faction: 'thunder' },
        { q: 7, r: -2, type: 'tower', faction: 'thunder' },
        { q: 6, r: -3, type: 'barricade', faction: 'thunder' },
      ],
    },
    secondaryEnemyStart: {
      owner: 'enemy2',
      faction: 'rain',
      wardenName: 'Rime Sovereign',
      wardenMaxHp: 320,
      wardenQ: 8,
      wardenR: 5,
      haulers: [
        { q: 7, r: 5 },
        { q: 8, r: 6 },
      ],
      structures: [
        { q: 8, r: 4, type: 'altar', faction: 'rain' },
        { q: 6, r: 5, type: 'generator', faction: 'stone' },
        { q: 5, r: 5, type: 'tower', faction: 'rain' },
        { q: 6, r: 4, type: 'tower', faction: 'rain' },
        { q: 5, r: 6, type: 'barricade', faction: 'rain' },
      ],
    },
    initialHazards: [
      {
        kind: 'sky_funnel',
        q: -2,
        r: 2,
        options: { targetQ: 4, targetR: -1, duration: 22.0 },
      },
      {
        kind: 'sky_funnel',
        q: 4,
        r: 2,
        options: { targetQ: -2, targetR: 4, duration: 22.0 },
      },
      {
        kind: 'aether_surge',
        q: 0,
        r: 1,
        options: { duration: 18.0 },
      },
    ],
  },
};

export const ALL_CAMPAIGN_SCENARIOS = {
  ...CAMPAIGN_SCENARIOS,
  ...ACT2_CAMPAIGN_SCENARIOS,
};

export function getScenarioSpec(scenarioId = 'mission_1_stone_haven') {
  return ALL_CAMPAIGN_SCENARIOS[scenarioId] || CAMPAIGN_SCENARIOS.mission_1_stone_haven;
}

export function listScenarios(options = {}) {
  if (options && (options.includeAct2 || options.act === 'all')) {
    return Object.values(ALL_CAMPAIGN_SCENARIOS);
  }
  if (options && options.act === 2) {
    return Object.values(ACT2_CAMPAIGN_SCENARIOS);
  }
  return Object.values(CAMPAIGN_SCENARIOS);
}

export function listAllScenarios() {
  return Object.values(ALL_CAMPAIGN_SCENARIOS);
}

/**
 * Evaluates current campaign mission objectives and progress metrics for HUD & verification.
 */
export function evaluateScenarioObjectives(world, scenarioId = 'mission_1_stone_haven') {
  const spec = getScenarioSpec(scenarioId);
  const prog = world.getResource('progression');
  const matchResult = world.getResource('matchResult');
  const playerBindings = prog && prog.player ? prog.player.bindings : 0;
  const enemyBindings = (prog && prog.enemy ? prog.enemy.bindings : 0)
    + (prog && prog.enemy2 ? prog.enemy2.bindings : 0);

  let playerBridges = 0;
  const connectedSet = new Set([1]);
  for (const bid of world.query(['BridgeTile'])) {
    const bt = world.getComponent(bid, 'BridgeTile');
    if (bt.owner === 'player') {
      playerBridges += 1;
      for (const iid of bt.connectedIslandIds || []) {
        connectedSet.add(iid);
      }
    }
  }
  const connectedIslandsCount = connectedSet.size;

  let enemyWardenStunned = false;
  let rivalWardensTotal = 0;
  let rivalWardensBound = 0;
  let playerWardenBound = false;
  let playerWardenBindings = 0;

  for (const pid of world.query(['Warden'])) {
    const pr = world.getComponent(pid, 'Warden');
    if (pr.owner === 'player') {
      if (pr.state === 'bound') playerWardenBound = true;
      playerWardenBindings = Math.max(playerWardenBindings, Number(pr.bindingsCompleted) || 0);
      continue;
    }
    if (pr.owner === 'enemy' || pr.owner === 'enemy2') {
      rivalWardensTotal += 1;
      if (pr.state === 'stunned' || pr.state === 'carried') {
        enemyWardenStunned = true;
      } else if (pr.state === 'bound') {
        rivalWardensBound += 1;
      }
    }
  }

  let playerAltarBindings = 0;
  for (const aid of world.query(['Altar'])) {
    const altar = world.getComponent(aid, 'Altar');
    if (altar && altar.owner === 'player') {
      playerAltarBindings += Number(altar.bindingsCount) || 0;
    }
  }

  const effectivePlayerBindings = Math.max(playerBindings, playerWardenBindings, playerAltarBindings);
  const hasSecondaryRival = Boolean(spec.secondaryEnemyStart);
  const isDefeat = playerWardenBound
    || (matchResult && matchResult.status === 'defeat')
    || (!hasSecondaryRival && enemyBindings >= 1);

  const status = effectivePlayerBindings >= spec.victoryBindingsRequired
    ? 'victory'
    : (isDefeat ? 'defeat' : 'in_progress');

  return {
    scenarioId: spec.id,
    act: spec.act || 1,
    title: spec.title,
    status,
    playerBindings: effectivePlayerBindings,
    requiredBindings: spec.victoryBindingsRequired,
    rivalWardensTotal,
    rivalWardensBound,
    playerBridges,
    connectedIslandsCount,
    enemyWardenStunned,
    objectiveText: spec.objectiveText,
  };
}
