// Gate P15 Verification Suite — Title Screen, Interactive Squall Atlas Overworld & Victory/Defeat Modal
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate P15`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { GameFlowController } from '../src/ui/GameFlowController.js';
import { CampaignWorldMap } from '../src/world/CampaignWorldMap.js';
import { getAetherShards } from '../src/systems/ResourceGatheringSystem.js';
import { spawnAerialUnit } from '../src/systems/AerialSiegeSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[P15 ASSERTION FAILED] ${message}`);
  }
}

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'stone',
    activeScenario: 'mission_1_stone_haven',
    startingAetherShards: 750,
    showTitleOnBoot: true,
  });

  // -------------------------------------------------------------------------
  // 1. Entry Flow (`title` -> `atlas` -> `playing`), Lock Enforcement & Edge Cases
  // -------------------------------------------------------------------------
  const atlas = new CampaignWorldMap({ autoSave: false });
  let activeSession = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    campaignMap: atlas,
    initialScreen: 'title',
  });

  const flow = activeSession.gameFlow;
  assert(flow instanceof GameFlowController, `[${topology}] Session must expose GameFlowController`);
  assert(flow.screen === 'title' && flow.isSimulationPaused(), `[${topology}] Initial screen should be 'title' and pause simulation`);

  // Wire mission redeployment callback just like browser UI
  flow.onDeployMission = (scenarioId, deployOpts) => {
    activeSession = createDriftspireSession({
      scenarioId,
      faction: deployOpts.faction,
      aiEnabled: false,
      campaignMap: deployOpts.campaignMap || atlas,
      applyCampaignBonuses: deployOpts.applyCampaignBonuses,
      gameFlow: flow,
    });
    return activeSession;
  };

  // Edge cases: invalid faction, scenario, relic, knowledge, and drawer IDs
  assert(!flow.selectFaction('plasma').ok, `[${topology}] Unknown faction must fail cleanly`);
  assert(!flow.selectMission('mission_99_nonexistent').ok, `[${topology}] Unknown mission must fail cleanly`);
  assert(!flow.toggleRelicLoadout('basalt_heartstone').ok, `[${topology}] Equipping unowned relic must fail`);
  assert(!flow.setRelicLoadout('not-an-array').ok, `[${topology}] Non-array relic loadout must fail`);
  assert(!flow.unlockKnowledge('nonexistent_node').ok, `[${topology}] Unknown knowledge node must fail`);
  assert(!flow.toggleDrawer('unknown_drawer').ok, `[${topology}] Unknown drawer ID must fail`);
  assert(!flow.recordMatchOutcome('tie').ok, `[${topology}] Invalid match outcome must fail`);

  // Transition Title -> Squall Atlas Overworld
  const atlasOpen = flow.openSquallAtlas();
  assert(atlasOpen.ok && flow.screen === 'atlas' && flow.isSimulationPaused(), `[${topology}] Should transition to Squall Atlas`);
  assert(atlasOpen.atlas.regions.length === 3, `[${topology}] Squall Atlas view model should list 3 Act I regions`);

  // Campaign lock check: Mission 2 is locked before clearing Mission 1
  const lockedSelect = flow.selectMission('mission_2_tempest_crossing', { enforceLock: true });
  assert(!lockedSelect.ok, `[${topology}] Selecting locked Mission 2 in campaign mode must fail`);
  const lockedLaunch = flow.launchMission('mission_2_tempest_crossing');
  assert(!lockedLaunch.ok && flow.screen === 'atlas', `[${topology}] Launching locked Mission 2 in campaign mode must be rejected`);

  // Quick Skirmish bypasses campaign lock without granting campaign bonuses
  const skirmishRes = flow.startQuickSkirmish('mission_2_tempest_crossing', 'wind');
  assert(
    skirmishRes.ok && flow.screen === 'playing' && !flow.isSimulationPaused() && activeSession.scenarioSpec.id === 'mission_2_tempest_crossing',
    `[${topology}] Quick Skirmish should launch Mission 2 directly without campaign lock`
  );

  // -------------------------------------------------------------------------
  // 2. Decluttered HUD Drawers (`toggleDrawer` & `collapseSecondaryDrawers`)
  // -------------------------------------------------------------------------
  assert(flow.drawers.techPanel === false, `[${topology}] Tech drawer should start collapsed by default to declutter HUD`);
  const toggledTech = flow.toggleDrawer('techPanel');
  assert(toggledTech.ok && flow.drawers.techPanel === true, `[${topology}] toggleDrawer should expand techPanel`);
  flow.collapseSecondaryDrawers();
  assert(
    !flow.drawers.tutorial && !flow.drawers.techPanel && !flow.drawers.steer && flow.drawers.buildCommand,
    `[${topology}] collapseSecondaryDrawers must hide secondary panels while keeping primary buildCommand open`
  );

  // -------------------------------------------------------------------------
  // 3. Relic Loadout Picker (Equip / Unequip / 2-Slot Cap) & Spell Cooldown Bonus
  // -------------------------------------------------------------------------
  atlas.grantRelic('basalt_heartstone', false);
  atlas.grantRelic('kestrel_compass', false);
  atlas.grantRelic('fulcrum_coil', false);

  assert(
    !flow.setRelicLoadout(['basalt_heartstone', 'kestrel_compass', 'fulcrum_coil']).ok,
    `[${topology}] setRelicLoadout must enforce max 2 equipped relics`
  );
  const loadoutOk = flow.setRelicLoadout(['basalt_heartstone', 'fulcrum_coil']);
  assert(
    loadoutOk.ok && loadoutOk.equippedRelics.length === 2,
    `[${topology}] Should equip 2 owned relics`
  );
  const toggledOff = flow.toggleRelicLoadout('basalt_heartstone');
  assert(
    toggledOff.ok && !toggledOff.equippedRelics.includes('basalt_heartstone') && toggledOff.equippedRelics.includes('fulcrum_coil'),
    `[${topology}] toggleRelicLoadout should unequip already-equipped relic`
  );
  flow.toggleRelicLoadout('kestrel_compass');
  flow.unlockKnowledge('masonry_spans');

  // Launch Mission 1 in Campaign mode with Kestrel Compass + Fulcrum Coil + Masonry Spans active
  const deployedM1 = flow.launchMission('mission_1_stone_haven', { faction: 'thunder' });
  assert(deployedM1.ok && flow.screen === 'playing', `[${topology}] Should deploy into unlocked Mission 1`);

  // Verify Fulcrum Coil (-20% spell cooldown) applies when casting an Aspect Spell
  const castRes = activeSession.castAspectSpell('player', 'thunder_lash', 0, 0, { free: true });
  assert(castRes.ok, `[${topology}] Should cast thunder_lash`);
  const cdAfterCast = activeSession.aspectSpellSystem.getCooldownRemaining('player', 'thunder_lash');
  assert(
    Math.abs(cdAfterCast - 12.8) < 0.05,
    `[${topology}] Fulcrum Coil 0.8x multiplier should reduce 16.0s thunder_lash cooldown to 12.8s (got ${cdAfterCast})`
  );

  // Verify Kestrel Compass unitSpeedBonus applies automatically to mid-match AerialUnit & Workshop Hauler spawns,
  // and that calling applyBonusesToWorld again is idempotent (no double-stacking).
  const shardsBeforeIdempotentCheck = getAetherShards(activeSession.world, 'player');
  const aerialSpawn = spawnAerialUnit(activeSession.world, activeSession.grid, 'player', 'wind', 'kestrel_wing', {
    q: -8,
    r: 3,
    ignoreLaunchPad: true,
    free: true,
  });
  const spawnedAerialSpeed = activeSession.world.getComponent(aerialSpawn.entityId, 'AerialUnit').speed;
  assert(
    spawnedAerialSpeed > 3.5 && Math.abs(spawnedAerialSpeed - 3.95) < 0.02,
    `[${topology}] Mid-match spawned Kestrel Wing (base 3.5) must immediately receive +0.45 Kestrel Compass speed (got ${spawnedAerialSpeed})`
  );
  atlas.applyBonusesToWorld(activeSession.world, 'player');
  const afterReapplySpeed = activeSession.world.getComponent(aerialSpawn.entityId, 'AerialUnit').speed;
  assert(
    Math.abs(afterReapplySpeed - spawnedAerialSpeed) < 0.001 &&
      getAetherShards(activeSession.world, 'player') === shardsBeforeIdempotentCheck,
    `[${topology}] applyBonusesToWorld must be idempotent and never double-stack speed or starting shards`
  );

  // -------------------------------------------------------------------------
  // 4. End-of-Match Victory Summary Modal & Next-Mission Progression
  // -------------------------------------------------------------------------
  const freshAtlas = new CampaignWorldMap({ autoSave: false });
  let campSession = null;
  const campFlow = new GameFlowController(null, {
    campaignMap: freshAtlas,
    initialScreen: 'atlas',
    onDeployMission: (scenarioId, deployOpts) => {
      campSession = createDriftspireSession({
        scenarioId,
        faction: deployOpts.faction,
        aiEnabled: false,
        campaignMap: freshAtlas,
        applyCampaignBonuses: deployOpts.applyCampaignBonuses,
        gameFlow: campFlow,
      });
      return campSession;
    },
  });
  campFlow.launchMission('mission_1_stone_haven', { faction: 'stone' });
  assert(campFlow.screen === 'playing', `[${topology}] Campaign Mission 1 started`);

  // Simulate real Altar Binding ritual at player's Altar (-8, 2)
  const playerAltarId = campSession.world.query(['Altar']).find(
    (id) => campSession.world.getComponent(id, 'Altar').owner === 'player'
  );
  const pAltar = campSession.world.getComponent(playerAltarId, 'Altar');
  const eWarden = campSession.world.getComponent(campSession.enemyWardenId, 'Warden');
  eWarden.state = 'carried';
  pAltar.ritualActive = true;
  pAltar.ritualTimer = 0;
  pAltar.captiveWardenId = campSession.enemyWardenId;

  for (let i = 0; i < 16; i += 1) {
    campSession.world.tick(0.25);
  }

  const summaryWin = campFlow.getMatchSummary();
  assert(
    campFlow.screen === 'victory' && summaryWin && summaryWin.outcome === 'victory',
    `[${topology}] Completing player Altar Binding must transition GameFlowController to 'victory' modal`
  );
  assert(
    summaryWin.xpGain === 120 &&
      summaryWin.awardedRelic &&
      summaryWin.awardedRelic.id === 'basalt_heartstone' &&
      summaryWin.nextScenarioId === 'mission_2_tempest_crossing' &&
      freshAtlas.completedRegions.length === 1 &&
      freshAtlas.missionHistory.length === 1,
    `[${topology}] Victory summary must record exact XP/Relic once without duplicate history entries`
  );

  // Advance directly to newly unlocked Mission 2 via modal CTA
  const nextRes = campFlow.advanceToNextMission();
  assert(
    nextRes.ok &&
      campFlow.screen === 'playing' &&
      campSession.scenarioSpec.id === 'mission_2_tempest_crossing' &&
      getAetherShards(campSession.world, 'player') === 950 + 120,
    `[${topology}] advanceToNextMission() must deploy Mission 2 with auto-equipped Basalt Heartstone (+120 Shards)`
  );

  // -------------------------------------------------------------------------
  // 5. End-of-Match Defeat Summary Modal & Retry Flow
  // -------------------------------------------------------------------------
  const xpBeforeDefeat = freshAtlas.wardenXp;
  const enemyAltarId = campSession.world.query(['Altar']).find(
    (id) => campSession.world.getComponent(id, 'Altar').owner === 'enemy'
  );
  const eAltar = campSession.world.getComponent(enemyAltarId, 'Altar');
  const pWarden = campSession.world.getComponent(campSession.playerWardenId, 'Warden');
  pWarden.state = 'carried';
  eAltar.ritualActive = true;
  eAltar.ritualTimer = 0;
  eAltar.captiveWardenId = campSession.playerWardenId;

  for (let i = 0; i < 16; i += 1) {
    campSession.world.tick(0.25);
  }

  const matchResult = campSession.world.getResource('matchResult');
  const summaryLoss = campFlow.getMatchSummary();
  assert(
    matchResult && matchResult.status === 'defeat' && matchResult.loser === 'player',
    `[${topology}] Enemy Altar binding player Warden must set matchResult.status === 'defeat'`
  );
  assert(
    campFlow.screen === 'defeat' &&
      summaryLoss &&
      summaryLoss.outcome === 'defeat' &&
      summaryLoss.xpGain === 0 &&
      freshAtlas.wardenXp === xpBeforeDefeat,
    `[${topology}] Defeat summary must transition to 'defeat' without awarding campaign XP`
  );

  const retryRes = campFlow.retryMission();
  assert(
    retryRes.ok && campFlow.screen === 'playing' && campFlow.getMatchSummary() === null,
    `[${topology}] retryMission() must reset match summary and redeploy cleanly`
  );
}

updateSteerConfig({ ...DEFAULT_STEER_CONFIG });

if (typeof print === 'function') {
  print('✓ P15 Title Screen, Interactive Squall Atlas Overworld & Victory/Defeat Modal tests passed.');
}
