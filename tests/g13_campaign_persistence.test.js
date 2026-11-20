// Gate G13 Verification Suite — Persistent Campaign World Map (Squall Atlas), Knowledge Tree & Cross-Mission Relics
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate G13`.

import { updateSteerConfig } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { getAetherShards } from '../src/systems/ResourceGatheringSystem.js';
import {
  CampaignWorldMap,
  CAMPAIGN_REGIONS,
  RELIC_CATALOG,
  KNOWLEDGE_TREE,
  WARDEN_RANKS,
} from '../src/world/CampaignWorldMap.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G13 ASSERTION FAILED] ${message}`);
  }
}

assert(CAMPAIGN_REGIONS.length === 3, 'Squall Atlas must define 3 connected campaign regions');
assert(Object.keys(RELIC_CATALOG).length === 4, 'RELIC_CATALOG must define 4 Aspect relics');
assert(Object.keys(KNOWLEDGE_TREE).length === 4, 'KNOWLEDGE_TREE must define 4 knowledge nodes');
assert(WARDEN_RANKS.length === 4, 'WARDEN_RANKS must define 4 Warden rank tiers');

// 1. Fresh Squall Atlas starts with Region 1 unlocked, Rank Initiate, 1 starter Knowledge Point
const atlas = new CampaignWorldMap({ autoSave: false });
assert(atlas.isRegionUnlocked('mission_1_stone_haven'), 'Region 1 (Stone Haven Reach) must be unlocked initially');
assert(!atlas.isRegionUnlocked('mission_2_tempest_crossing'), 'Region 2 must be locked before clearing Region 1');
assert(atlas.getWardenRank().id === 'initiate', 'Starting Warden Rank must be Initiate');

// 2. Completing Region 1 awards Basalt Heartstone relic, XP -> Bridgewright, KP, and unlocks Region 2
const v1 = atlas.recordMissionVictory('mission_1_stone_haven', { bindings: 1 });
assert(v1.ok && v1.firstClear, 'First clear of Region 1 should succeed');
assert(v1.awardedRelic && v1.awardedRelic.id === 'basalt_heartstone', 'Region 1 should award Basalt Heartstone');
assert(atlas.equippedRelics.includes('basalt_heartstone'), 'First relic should auto-equip');
assert(atlas.isRegionUnlocked('mission_2_tempest_crossing'), 'Clearing Region 1 must unlock Region 2');
assert(atlas.getWardenRank().id === 'bridgewright', 'Warden Rank should advance to Bridgewright');

// 3. Knowledge Tree prerequisite enforcement & unlocking
const badUnlock = atlas.unlockKnowledgeNode('aether_conduits');
assert(!badUnlock.ok, 'Unlocking aether_conduits without masonry_spans prerequisite must fail');

const k1 = atlas.unlockKnowledgeNode('masonry_spans');
assert(k1.ok, 'Unlocking masonry_spans should succeed');
const k2 = atlas.unlockKnowledgeNode('aether_conduits');
assert(k2.ok, 'Unlocking aether_conduits after masonry_spans should succeed');

// 4. Clearing Region 2 & Region 3 advances Warden Rank to Arch-Warden and awards Kestrel Compass + Fulcrum Coil
const v2 = atlas.recordMissionVictory('mission_2_tempest_crossing', { bindings: 1 });
assert(v2.ok && atlas.isRegionUnlocked('mission_3_four_aspects'), 'Clearing Region 2 must unlock Region 3');
const v3 = atlas.recordMissionVictory('mission_3_four_aspects', { bindings: 1 });
assert(v3.ok && atlas.getWardenRank().id === 'arch_warden', 'Clearing all 3 regions should reach Arch-Warden rank');

// 5. JSON export/import persistence round-trip
const exported = atlas.exportJSON();
const restoredAtlas = new CampaignWorldMap({ autoSave: false });
restoredAtlas.importJSON(exported);
assert(
  restoredAtlas.wardenXp === atlas.wardenXp &&
  restoredAtlas.completedRegions.length === 3 &&
  restoredAtlas.ownedRelics.length === 3 &&
  restoredAtlas.unlockedKnowledge.includes('aether_conduits'),
  'CampaignWorldMap JSON export/import must preserve XP, regions, relics, and Knowledge Tree'
);

// 6. Applying cross-mission Relic + Knowledge bonuses to a live Driftspire session in both topologies
for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'stone',
    activeScenario: 'mission_1_stone_haven',
    startingAetherShards: 750,
  });

  const baseSession = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 750,
    applyCampaignBonuses: false,
  });
  const boostedSession = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 750,
    campaignMap: restoredAtlas,
    applyCampaignBonuses: true,
  });

  const baseShards = getAetherShards(baseSession.world, 'player');
  const boostedShards = getAetherShards(boostedSession.world, 'player');
  const expectedBonus = restoredAtlas.computeActiveBonuses().startingShardsBonus;
  assert(
    boostedShards === baseShards + expectedBonus,
    `[${topology}] Cross-mission bonuses should grant +${expectedBonus} starting Aether Shards (${boostedShards} vs ${baseShards})`
  );

  // Verify structure HP bonus applied to player Altar
  const baseAltarId = baseSession.world.query(['Altar']).find(
    (id) => baseSession.world.getComponent(id, 'Altar').owner === 'player'
  );
  const boostedAltarId = boostedSession.world.query(['Altar']).find(
    (id) => boostedSession.world.getComponent(id, 'Altar').owner === 'player'
  );
  assert(
    boostedSession.world.getComponent(boostedAltarId, 'Health').maxHp >
      baseSession.world.getComponent(baseAltarId, 'Health').maxHp,
    `[${topology}] Basalt Heartstone + Masonry Spans should boost starting structure maxHp`
  );
}

updateSteerConfig({
  gridTopology: 'hex-isometric',
  defaultFaction: 'stone',
});

if (typeof print === 'function') {
  print('✓ G13 Squall Atlas Persistent Campaign Map, Knowledge Tree & Cross-Mission Relics tests passed.');
}
