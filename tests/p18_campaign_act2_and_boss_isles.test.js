// Gate P18 Verification Suite — Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate P18`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import {
  listScenarios,
  listAllScenarios,
  getScenarioSpec,
  evaluateScenarioObjectives,
} from '../src/world/CampaignScenarios.js';
import {
  CampaignWorldMap,
  ACT2_CAMPAIGN_REGIONS,
  ACT2_RELIC_CATALOG,
  ALL_CAMPAIGN_REGIONS,
  ALL_RELIC_CATALOG,
} from '../src/world/CampaignWorldMap.js';
import { getAetherShards } from '../src/systems/ResourceGatheringSystem.js';
import { IsometricRenderer } from '../src/render/IsometricRenderer.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[P18 ASSERTION FAILED] ${message}`);
  }
}

function createMock2DContext() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: '',
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    clip() {},
    setLineDash() {},
    fillText() {},
    drawImage() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Catalog & Progressive Squall Atlas Act I -> Act II Unlock Chain
// ---------------------------------------------------------------------------
assert(listScenarios().length === 3, 'Default listScenarios() must preserve 3 Act I scenarios');
assert(listScenarios({ act: 2 }).length === 3, 'listScenarios({ act: 2 }) must return 3 Act II scenarios');
assert(listAllScenarios().length === 6, 'listAllScenarios() must return all 6 Act I + Act II scenarios');
assert(ACT2_CAMPAIGN_REGIONS.length === 3 && ALL_CAMPAIGN_REGIONS.length === 6, 'Squall Atlas must define 6 total regions across Act I & Act II');
assert(Object.keys(ACT2_RELIC_CATALOG).length === 3 && Object.keys(ALL_RELIC_CATALOG).length === 7, 'Relic catalog must include 3 High-Tier Act II Boss Relics (7 total)');

const campaignAtlas = new CampaignWorldMap({ autoSave: false });
assert(!campaignAtlas.isAct2Revealed(), 'Fresh Act I campaign should keep Act II veiled until Mission 3 is cleared');

campaignAtlas.recordMissionVictory('mission_1_stone_haven', { bindings: 1 });
campaignAtlas.recordMissionVictory('mission_2_tempest_crossing', { bindings: 1 });
const v3 = campaignAtlas.recordMissionVictory('mission_3_four_aspects', { bindings: 1 });
assert(
  v3.ok &&
    campaignAtlas.isAct2Revealed() &&
    campaignAtlas.listRegions().length === 6 &&
    campaignAtlas.isRegionUnlocked('mission_4_rimeveil_conflux') &&
    !campaignAtlas.isRegionUnlocked('mission_5_vortex_gauntlet'),
  'Completing Mission 3 must unveil Act II on the Squall Atlas and unlock Mission 4 (Rimeveil Conflux)'
);

const v4 = campaignAtlas.recordMissionVictory('mission_4_rimeveil_conflux', { bindings: 1 });
assert(
  v4.ok &&
    v4.awardedRelic &&
    v4.awardedRelic.id === 'glacier_aegis_core' &&
    campaignAtlas.isRegionUnlocked('mission_5_vortex_gauntlet'),
  'Clearing Mission 4 must award Glacier Aegis Core and unlock Mission 5 (Vortex Gauntlet)'
);

const v5 = campaignAtlas.recordMissionVictory('mission_5_vortex_gauntlet', { bindings: 1 });
assert(
  v5.ok &&
    v5.awardedRelic &&
    v5.awardedRelic.id === 'galewing_astrolabe' &&
    campaignAtlas.isRegionUnlocked('mission_6_spire_of_dominion'),
  'Clearing Mission 5 must award Galewing Astrolabe and unlock Mission 6 (Spire of Dominion)'
);

const v6 = campaignAtlas.recordMissionVictory('mission_6_spire_of_dominion', { bindings: 2 });
assert(
  v6.ok &&
    v6.awardedRelic &&
    v6.awardedRelic.id === 'tempest_sovereign_crown' &&
    campaignAtlas.completedRegions.length === 6,
  'Clearing Mission 6 Boss Isle must award Tempest Sovereign Crown and complete all 6 campaign regions'
);

// Equip 2 High-Tier Act II Relics and verify aggregated bonuses
const equipBoss = campaignAtlas.setRelicLoadout(['glacier_aegis_core', 'tempest_sovereign_crown']);
assert(equipBoss.ok, 'Should equip Glacier Aegis Core + Tempest Sovereign Crown');
const bossBonuses = campaignAtlas.computeActiveBonuses();
assert(
  bossBonuses.startingShardsBonus === 380 &&
    bossBonuses.structureHpBonus === 130 &&
    bossBonuses.generatorRadiusBonus === 2 &&
    bossBonuses.unitSpeedBonus === 0.5 &&
    Math.abs(bossBonuses.spellCooldownMultiplier - 0.75) < 0.001,
  `Unexpected combined Act II Boss Relic bonuses: ${JSON.stringify(bossBonuses)}`
);

// ---------------------------------------------------------------------------
// 2. Act II Scenarios (M4, M5, M6), Dual AI Planners, Weather & Multi-Warden Boss Binding
// ---------------------------------------------------------------------------
for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'thunder',
    aiDifficulty: 'aggressive',
  });

  // Verify M4 (6 islands), M5 (7 islands), and M6 (8 islands) all construct valid bases & powered towers
  const expectedIslands = {
    mission_4_rimeveil_conflux: 6,
    mission_5_vortex_gauntlet: 7,
    mission_6_spire_of_dominion: 8,
  };

  for (const [scenId, islandCount] of Object.entries(expectedIslands)) {
    const spec = getScenarioSpec(scenId);
    const sess = createDriftspireSession({
      scenarioId: scenId,
      aiEnabled: true,
      campaignMap: campaignAtlas,
      applyCampaignBonuses: true,
    });
    const w = sess.world;

    assert(
      w.getResource('islands').size === islandCount,
      `[${topology}] ${scenId} must generate ${islandCount} disjoint islands (got ${w.getResource('islands').size})`
    );
    assert(
      sess.enemyWardenId && sess.enemy2WardenId && sess.secondaryAiSiegePlanner,
      `[${topology}] ${scenId} must spawn both enemyWardenId, enemy2WardenId, and secondaryAiSiegePlanner`
    );

    const econ = w.getResource('economy');
    assert(
      econ.enemy && econ.enemy2 && getAetherShards(w, 'player') === spec.startingCrystals + 380,
      `[${topology}] ${scenId} must initialize separate enemy & enemy2 economies and apply +380 Boss Relic shards`
    );

    // Every starting tower across player, enemy, and enemy2 must be powered!
    const allTowers = w.query(['Structure', 'EnergyConsumer']);
    const unpowered = allTowers.filter((id) => !w.getComponent(id, 'EnergyConsumer').powered);
    assert(
      allTowers.length >= 3 && unpowered.length === 0,
      `[${topology}] All starting towers in ${scenId} must sit on valid tiles within Generator range (unpowered=${unpowered.length})`
    );

    // Active initial Squall weather hazards (Sky Funnels / Aether Surges) must be live
    const hazards = sess.weatherSystem.getActiveHazards();
    assert(
      hazards.some((h) => h.kind === 'sky_funnel'),
      `[${topology}] ${scenId} must spawn active roaming Sky Funnel weather hazard`
    );

    // Step BOTH AI Siege Planners (`enemy` and `enemy2`) and verify both expand bridges/structures
    const dec1 = sess.aiSiegePlanner.executeDecisionCycle(w);
    const dec2 = sess.secondaryAiSiegePlanner.executeDecisionCycle(w);
    assert(
      dec1.action === 'PLACE_BRIDGE' && dec2.action === 'PLACE_BRIDGE',
      `[${topology}] Both Rival AI I (${dec1.action}) and Rival AI II (${dec2.action}) must actively place bridges in ${scenId}`
    );
  }

  // -------------------------------------------------------------------------
  // 3. Mission 6 Boss Pact (`rivalPact: true`) & Dual Altar Binding Victory
  // -------------------------------------------------------------------------
  const bossSession = createDriftspireSession({
    scenarioId: 'mission_6_spire_of_dominion',
    aiEnabled: false,
    campaignMap: new CampaignWorldMap({ includeAct2: true, autoSave: false }),
    initialScreen: 'playing',
  });
  const bw = bossSession.world;

  // Verify Boss Pact across Combat, Aerial Siege, and Aspect Spells: enemy & enemy2 ally against player
  assert(
    !bossSession.combatSystem._areOwnersHostile(bw, 'enemy', 'enemy2') &&
      bossSession.combatSystem._areOwnersHostile(bw, 'enemy', 'player') &&
      bossSession.combatSystem._areOwnersHostile(bw, 'enemy2', 'player'),
    `[${topology}] Spire of Dominion rivalPact must ally Boss I (enemy) & Boss II (enemy2) against player`
  );
  const bossAerial = bossSession.spawnAerialUnit('enemy', 'thunder', 'ion_kite', {
    q: 9,
    r: -4,
    ignoreLaunchPad: true,
    free: true,
  });
  const bossAerialTarget = bossSession.aerialSystem._findBestSiegeTarget(
    bw,
    bossAerial.entityId,
    bw.getComponent(bossAerial.entityId, 'Position'),
    bw.getComponent(bossAerial.entityId, 'AerialUnit')
  );
  assert(
    bossAerialTarget !== null && bossSession.aerialSystem._getEntityOwner(bw, bossAerialTarget) === 'player',
    `[${topology}] Boss Pact aerial unit must target player rather than allied Boss II`
  );
  bw.destroyEntity(bossAerial.entityId);

  // Verify 3-faction non-pact regression (Mission 4): enemy binding enemy2 must NOT grant false player victory
  // and must banish enemy2 Warden back to Haven rather than softlocking the mission.
  const ffaSession = createDriftspireSession({
    scenarioId: 'mission_4_rimeveil_conflux',
    aiEnabled: false,
    initialScreen: 'playing',
  });
  const fw = ffaSession.world;
  const e1AltarId = fw.query(['Altar']).find((id) => fw.getComponent(id, 'Altar').owner === 'enemy');
  const e1Altar = fw.getComponent(e1AltarId, 'Altar');
  fw.getComponent(ffaSession.enemy2WardenId, 'Warden').state = 'carried';
  e1Altar.ritualActive = true;
  e1Altar.ritualTimer = 0;
  e1Altar.captiveWardenId = ffaSession.enemy2WardenId;
  for (let i = 0; i < 16; i += 1) {
    fw.tick(0.25);
  }
  const ffaObj = evaluateScenarioObjectives(fw, 'mission_4_rimeveil_conflux');
  assert(
    ffaObj.status === 'in_progress' &&
      ffaObj.playerBindings === 0 &&
      fw.getComponent(ffaSession.enemy2WardenId, 'Warden').state !== 'bound',
    `[${topology}] Rival-on-rival binding in Mission 4 must NOT count as player victory or permanently softlock rival Warden (${JSON.stringify(ffaObj)})`
  );

  // Advance simulation so Sky Funnels roam across the chasm, then verify Snapshot save/restore
  for (let i = 0; i < 6; i += 1) {
    bw.tick(0.25);
  }
  bossSession.aiSiegePlanner.executeDecisionCycle(bw);
  bossSession.secondaryAiSiegePlanner.executeDecisionCycle(bw);

  const snap = bossSession.snapshotManager.createSnapshot(`p18_boss_${topology}`);
  const e2BridgesBefore = bw.query(['BridgeTile']).filter(
    (id) => bw.getComponent(id, 'BridgeTile').owner === 'enemy2'
  ).length;
  assert(e2BridgesBefore >= 1, `[${topology}] enemy2 should have placed bridge prior to snapshot`);

  // Render 8-island Boss Archipelago + minimap to exercise enemy2 rendering paths
  const mockCanvas = { width: 1280, height: 720, getContext: () => createMock2DContext() };
  const renderer = new IsometricRenderer(bossSession.grid, {
    skyCanvas: mockCanvas,
    worldCanvas: mockCanvas,
    minimapCanvas: { width: 224, height: 140, getContext: () => createMock2DContext() },
    assetManager: bossSession.assetManager,
    webglPipeline: bossSession.webglPipeline,
  });
  renderer.renderWorld(bw, {});
  renderer.renderMinimap(bw);

  // Mutate and restore snapshot -> verify checksum & enemy2 handles
  bw.getResource('economy').enemy2.crystals += 777;
  const restored = bossSession.snapshotManager.restoreSnapshot(snap.id);
  assert(
    restored.ok && restored.checksumMatch && bossSession.enemy2WardenId !== null,
    `[${topology}] StateSnapshotManager must losslessly restore 2-AI Boss Isle state (checksum ${restored.checksum} vs ${restored.expectedChecksum})`
  );

  // Bind Boss I (`enemyWardenId` — Fulmen Archon) at Player Altar (-10, 3), AND verify that
  // a second Transport arriving with Boss II mid-ritual queues cleanly without aborting Boss I's ritual!
  const playerAltarId = bw.query(['Altar']).find(
    (id) => bw.getComponent(id, 'Altar').owner === 'player'
  );
  const pAltar = bw.getComponent(playerAltarId, 'Altar');
  const pAltarPos = bw.getComponent(playerAltarId, 'Position');
  bw.getComponent(bossSession.enemyWardenId, 'Warden').state = 'carried';
  pAltar.ritualActive = true;
  pAltar.ritualTimer = 0;
  pAltar.captiveWardenId = bossSession.enemyWardenId;

  // Place a player Transport adjacent to the busy Altar carrying Boss II mid-ritual
  const pTransportId = bw.query(['ResourceGatherer']).find((id) => {
    const rg = bw.getComponent(id, 'ResourceGatherer');
    return rg.owner === 'player' && !bw.hasComponent(id, 'Warden');
  });
  const pTransPos = bw.getComponent(pTransportId, 'Position');
  const pTransRg = bw.getComponent(pTransportId, 'ResourceGatherer');
  pTransPos.q = pAltarPos.q + 1;
  pTransPos.r = pAltarPos.r;
  pTransRg.state = 'carrying_warden';
  pTransRg.targetWardenId = bossSession.enemy2WardenId;
  bw.getComponent(bossSession.enemy2WardenId, 'Warden').state = 'carried';
  bw.getComponent(bossSession.enemy2WardenId, 'Warden').carriedByEntityId = pTransportId;

  bw.tick(0.25);
  assert(
    pAltar.captiveWardenId === bossSession.enemyWardenId && pTransRg.state === 'carrying_warden',
    `[${topology}] Second Transport must queue adjacent to busy Altar without overwriting Boss I's active ritual`
  );

  // Return Boss II to stunned testing state on rim while Boss I finishes binding
  pTransRg.state = 'idle';
  pTransRg.targetWardenId = null;
  bw.getComponent(bossSession.enemy2WardenId, 'Warden').state = 'idle';
  bw.getComponent(bossSession.enemy2WardenId, 'Warden').carriedByEntityId = null;

  for (let i = 0; i < 16; i += 1) {
    bw.tick(0.25);
  }

  const objAfterFirstBind = evaluateScenarioObjectives(bw, 'mission_6_spire_of_dominion');
  assert(
    objAfterFirstBind.playerBindings === 1 &&
      objAfterFirstBind.requiredBindings === 2 &&
      objAfterFirstBind.status === 'in_progress' &&
      bossSession.gameFlow.screen === 'playing',
    `[${topology}] Binding 1 of 2 Boss Wardens in Spire of Dominion must keep match in_progress (${JSON.stringify(objAfterFirstBind)})`
  );

  // Now stun Boss II (`enemy2WardenId` — Rime Sovereign), verify capture dispatch finds `enemy2`, and bind Boss II!
  const boss2Warden = bw.getComponent(bossSession.enemy2WardenId, 'Warden');
  const boss2Pos = bw.getComponent(bossSession.enemy2WardenId, 'Position');
  // Move Boss II onto player's island rim (-8, 5) so Transport has a connected path
  boss2Pos.q = -8;
  boss2Pos.r = 5;
  boss2Pos.visualQ = -8;
  boss2Pos.visualR = 5;
  bossSession.combatSystem.applyDamage(bw, bossSession.enemy2WardenId, 9999, {
    owner: 'player',
    faction: 'thunder',
  });
  assert(boss2Warden.state === 'stunned', `[${topology}] Boss II (Rime Sovereign) should be stunned`);

  const capBoss2 = bossSession.lockstep.issueCommand('CAPTURE_WARDEN', {}, 'player');
  assert(
    capBoss2.result.ok && capBoss2.result.wardenId === bossSession.enemy2WardenId,
    `[${topology}] CAPTURE_WARDEN must automatically target stunned enemy2 Boss Warden`
  );

  // Complete Boss II Altar Binding ritual
  boss2Warden.state = 'carried';
  pAltar.ritualActive = true;
  pAltar.ritualTimer = 0;
  pAltar.captiveWardenId = bossSession.enemy2WardenId;

  for (let i = 0; i < 16; i += 1) {
    bw.tick(0.25);
  }

  const objAfterSecondBind = evaluateScenarioObjectives(bw, 'mission_6_spire_of_dominion');
  const matchResult = bw.getResource('matchResult');
  assert(
    objAfterSecondBind.status === 'victory' &&
      objAfterSecondBind.playerBindings === 2 &&
      matchResult &&
      matchResult.status === 'victory' &&
      bossSession.gameFlow.screen === 'victory',
    `[${topology}] Binding BOTH Boss Wardens must trigger Spire of Dominion victory & Victory Modal!`
  );
}

updateSteerConfig({ ...DEFAULT_STEER_CONFIG });

if (typeof print === 'function') {
  print('✓ P18 Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles tests passed.');
}
