// Playable Nimbus Campaign & Skirmish Scenarios — Blueprint §1, §2.1–2.3
// Defines Mission 1: Sun Sanctuary Awakening, Mission 2: Tempest Crossing, and
// Mission 3: Duel of the Four Furies, with custom island layouts, AI tuning,
// starting structures, and live objective evaluation.

import { DEFAULT_ARCHIPELAGO_SPEC } from './IslandGenerator.js';

export const CAMPAIGN_SCENARIOS = {
  mission_1_sun_sanctuary: {
    id: 'mission_1_sun_sanctuary',
    title: 'Mission 1: Sun Sanctuary Awakening',
    subtitle: 'Span the Nimbus Void, Harvest Storm Geysers & Perform the First Altar Sacrifice',
    recommendedFaction: 'sun',
    startingCrystals: 750,
    aiDecisionInterval: 6.5,
    victorySacrificesRequired: 1,
    objectiveText: 'Bridge to Tempest Caldera or Aegis Atoll, stun the Enemy High Priest, and sacrifice them at your Altar.',
    islands: DEFAULT_ARCHIPELAGO_SPEC,
    playerStart: {
      priestQ: -8,
      priestR: 3,
      golems: [{ q: -7, r: 3 }],
      structures: [
        { q: -8, r: 2, type: 'altar', faction: 'sun' },
        { q: -6, r: 3, type: 'generator', faction: 'sun' },
      ],
    },
    enemyStart: {
      faction: 'thunder',
      priestQ: 8,
      priestR: -3,
      golems: [{ q: 7, r: -3 }],
      structures: [
        { q: 8, r: -2, type: 'altar', faction: 'thunder' },
        { q: 6, r: -3, type: 'generator', faction: 'sun' },
        { q: 5, r: -2, type: 'tower', faction: 'thunder' },
      ],
    },
  },

  mission_2_tempest_crossing: {
    id: 'mission_2_tempest_crossing',
    title: 'Mission 2: Tempest Crossing',
    subtitle: 'Five-Island Gale Archipelago with Central Eye-of-the-Storm Crystal Spire',
    recommendedFaction: 'wind',
    startingCrystals: 950,
    aiDecisionInterval: 5.0,
    victorySacrificesRequired: 1,
    objectiveText: 'Capture the central Eye of Nimbus (0, 0) geysers and defeat the Rain Citadel across the chasm.',
    islands: [
      {
        islandId: 1,
        name: 'Zephyr Sanctuary (Player Isle)',
        owner: 'player',
        faction: 'wind',
        centerQ: -8,
        centerR: 3,
        radius: 3,
        baseElevation: 1,
        geysers: [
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
        geysers: [{ dq: 0, dr: 0, crystals: 1600 }],
      },
      {
        islandId: 3,
        name: 'Eye of Nimbus (Central Nexus)',
        owner: 'neutral',
        faction: 'sun',
        centerQ: 0,
        centerR: 0,
        radius: 2,
        baseElevation: 1.2,
        geysers: [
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
        geysers: [{ dq: 0, dr: 0, crystals: 1600 }],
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
        geysers: [
          { dq: -2, dr: 1, crystals: 1500 },
          { dq: 1, dr: -1, crystals: 1400 },
        ],
      },
    ],
    playerStart: {
      priestQ: -8,
      priestR: 3,
      golems: [
        { q: -7, r: 3 },
        { q: -8, r: 4 },
      ],
      structures: [
        { q: -8, r: 2, type: 'altar', faction: 'wind' },
        { q: -6, r: 3, type: 'generator', faction: 'sun' },
        { q: -5, r: 2, type: 'tower', faction: 'wind' },
      ],
    },
    enemyStart: {
      faction: 'rain',
      priestQ: 8,
      priestR: -3,
      golems: [{ q: 7, r: -3 }],
      structures: [
        { q: 8, r: -2, type: 'altar', faction: 'rain' },
        { q: 6, r: -3, type: 'generator', faction: 'sun' },
        { q: 5, r: -2, type: 'tower', faction: 'rain' },
        { q: 5, r: -1, type: 'barricade', faction: 'rain' },
      ],
    },
  },

  mission_3_four_furies: {
    id: 'mission_3_four_furies',
    title: 'Mission 3: Duel of the Four Furies',
    subtitle: 'Six-Island Nimbus Ring — High-Intensity Elemental Warfare',
    recommendedFaction: 'thunder',
    startingCrystals: 1150,
    aiDecisionInterval: 4.0,
    victorySacrificesRequired: 1,
    objectiveText: 'Breach the dual-tower Fulmen Citadel across the 6-island ring and complete the Altar Sacrifice.',
    islands: [
      {
        islandId: 1,
        name: 'Solaris Sovereign (Player Isle)',
        owner: 'player',
        faction: 'sun',
        centerQ: -8,
        centerR: 3,
        radius: 3,
        baseElevation: 1,
        geysers: [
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
        geysers: [{ dq: 0, dr: 0, crystals: 1850 }],
      },
      {
        islandId: 3,
        name: 'Nimbus Crown (Heart of the Storm)',
        owner: 'neutral',
        faction: 'thunder',
        centerQ: 0,
        centerR: 0,
        radius: 2,
        baseElevation: 1.35,
        geysers: [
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
        geysers: [{ dq: 0, dr: 0, crystals: 1850 }],
      },
      {
        islandId: 5,
        name: 'Pyre Watch (SW)',
        owner: 'neutral',
        faction: 'sun',
        centerQ: -2,
        centerR: 5,
        radius: 2,
        baseElevation: 1,
        geysers: [{ dq: 0, dr: 0, crystals: 1600 }],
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
        geysers: [
          { dq: -2, dr: 1, crystals: 1700 },
          { dq: 1, dr: -1, crystals: 1550 },
        ],
      },
    ],
    playerStart: {
      priestQ: -8,
      priestR: 3,
      golems: [
        { q: -7, r: 3 },
        { q: -8, r: 4 },
      ],
      structures: [
        { q: -8, r: 2, type: 'altar', faction: 'sun' },
        { q: -6, r: 3, type: 'generator', faction: 'sun' },
        { q: -5, r: 2, type: 'tower', faction: 'thunder' },
      ],
    },
    enemyStart: {
      faction: 'thunder',
      priestQ: 8,
      priestR: -3,
      golems: [
        { q: 7, r: -3 },
        { q: 8, r: -4 },
      ],
      structures: [
        { q: 8, r: -2, type: 'altar', faction: 'thunder' },
        { q: 6, r: -3, type: 'generator', faction: 'sun' },
        { q: 5, r: -2, type: 'tower', faction: 'thunder' },
        { q: 6, r: -1, type: 'tower', faction: 'rain' },
      ],
    },
  },
};

export function getScenarioSpec(scenarioId = 'mission_1_sun_sanctuary') {
  return CAMPAIGN_SCENARIOS[scenarioId] || CAMPAIGN_SCENARIOS.mission_1_sun_sanctuary;
}

export function listScenarios() {
  return Object.values(CAMPAIGN_SCENARIOS);
}

/**
 * Evaluates current campaign mission objectives and progress metrics for HUD & verification.
 */
export function evaluateScenarioObjectives(world, scenarioId = 'mission_1_sun_sanctuary') {
  const spec = getScenarioSpec(scenarioId);
  const prog = world.getResource('progression');
  const playerSacrifices = prog && prog.player ? prog.player.sacrifices : 0;
  const enemySacrifices = prog && prog.enemy ? prog.enemy.sacrifices : 0;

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

  let enemyPriestStunned = false;
  for (const pid of world.query(['Priest'])) {
    const pr = world.getComponent(pid, 'Priest');
    if (pr.owner === 'enemy' && (pr.state === 'stunned' || pr.state === 'carried')) {
      enemyPriestStunned = true;
    }
  }

  const status = playerSacrifices >= spec.victorySacrificesRequired
    ? 'victory'
    : (enemySacrifices >= 1 ? 'defeat' : 'in_progress');

  return {
    scenarioId: spec.id,
    title: spec.title,
    status,
    playerSacrifices,
    requiredSacrifices: spec.victorySacrificesRequired,
    playerBridges,
    connectedIslandsCount,
    enemyPriestStunned,
    objectiveText: spec.objectiveText,
  };
}
