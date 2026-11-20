// Playable Squall Campaign & Skirmish Scenarios — Design §1, §2.1–2.3
// Defines Mission 1: Stone Haven Awakening, Mission 2: Tempest Crossing, and
// Mission 3: Duel of the Four Aspects, with custom island layouts, AI tuning,
// starting structures, and live objective evaluation.

import { DEFAULT_ARCHIPELAGO_SPEC } from './IslandGenerator.js';

export const CAMPAIGN_SCENARIOS = {
  mission_1_stone_haven: {
    id: 'mission_1_stone_haven',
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

export function getScenarioSpec(scenarioId = 'mission_1_stone_haven') {
  return CAMPAIGN_SCENARIOS[scenarioId] || CAMPAIGN_SCENARIOS.mission_1_stone_haven;
}

export function listScenarios() {
  return Object.values(CAMPAIGN_SCENARIOS);
}

/**
 * Evaluates current campaign mission objectives and progress metrics for HUD & verification.
 */
export function evaluateScenarioObjectives(world, scenarioId = 'mission_1_stone_haven') {
  const spec = getScenarioSpec(scenarioId);
  const prog = world.getResource('progression');
  const playerBindings = prog && prog.player ? prog.player.bindings : 0;
  const enemyBindings = prog && prog.enemy ? prog.enemy.bindings : 0;

  let playerBridges = 0;
  let connectedIslandsCount = 0;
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
  connectedIslandsCount = connectedSet.size;

  let enemyWardenStunned = false;
  for (const pid of world.query(['Warden'])) {
    const pr = world.getComponent(pid, 'Warden');
    if (pr.owner === 'enemy' && (pr.state === 'stunned' || pr.state === 'carried')) {
      enemyWardenStunned = true;
    }
  }

  const status = playerBindings >= spec.victoryBindingsRequired
    ? 'victory'
    : (enemyBindings >= 1 ? 'defeat' : 'in_progress');

  return {
    scenarioId: spec.id,
    title: spec.title,
    status,
    playerBindings,
    requiredBindings: spec.victoryBindingsRequired,
    playerBridges,
    connectedIslandsCount,
    enemyWardenStunned,
    objectiveText: spec.objectiveText,
  };
}
