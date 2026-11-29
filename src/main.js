// Driftspire — Browser Entry Point (Gates G0–G10)
// Wires the ECS World, Dual-Mode IsometricGrid, Seeded IslandGenerator,
// CampaignScenarios, BridgeBuildingSystem, AStarPathfinder + NavigationSystem,
// ResourceGatheringSystem, EnergyManagementSystem, CombatSystem, WardenBindingSystem,
// ProgressionSystem, AISiegePlannerSystem, TutorialCoachSystem, AspectSpellSystem,
// MapEditorSystem, WebAudioSystem, AssetManager + LockstepCommandManager,
// MultiplayerRoomAdapter, StateSnapshotManager, WebGLStormPipeline,
// IsometricRenderer, and the live Gate & Steer Continuity HUD.

import { World } from './ecs/World.js';
import { IsometricGrid } from './grid/IsometricGrid.js';
import { steerConfig, GATE_META, updateSteerConfig } from './config/steerConfig.js';
import { FACTIONS } from './ecs/components.js';
import {
  IslandGenerator,
  AetherVentSystem,
  getTileRecord,
} from './world/IslandGenerator.js';
import {
  getScenarioSpec,
  listScenarios,
  listAllScenarios,
  evaluateScenarioObjectives,
} from './world/CampaignScenarios.js';
import {
  CampaignWorldMap,
  CAMPAIGN_REGIONS,
  RELIC_CATALOG,
  KNOWLEDGE_TREE,
  WARDEN_RANKS,
} from './world/CampaignWorldMap.js';
import { BridgeBuildingSystem } from './systems/BridgeBuildingSystem.js';
import { mountFriendlyHud, tutorialCopy } from './ui/FriendlyHud.js';
import { mountIntroPlayer } from './ui/IntroPlayer.js';
import { AStarPathfinder, NavigationSystem } from './pathfinding/AStarPathfinder.js';
import {
  ResourceGatheringSystem,
  initEconomy,
  getAetherShards,
  spawnWarden,
  spawnResourceHauler,
} from './systems/ResourceGatheringSystem.js';
import {
  EnergyManagementSystem,
  constructStructure,
} from './systems/EnergyManagementSystem.js';
import { CombatSystem, TARGET_PRIORITY_MODES } from './systems/CombatSystem.js';
import {
  AerialSiegeSystem,
  AERIAL_UNIT_CATALOG,
  resolveAerialUnitSpec,
  spawnAerialUnit,
} from './systems/AerialSiegeSystem.js';
import { WardenBindingSystem } from './systems/WardenBindingSystem.js';
import { ProgressionSystem } from './systems/ProgressionSystem.js';
import { AISiegePlannerSystem } from './systems/AISiegePlannerSystem.js';
import { TutorialCoachSystem } from './systems/TutorialCoachSystem.js';
import {
  AspectSpellSystem,
  ASPECT_SPELL_CATALOG,
  resolveSpellId,
  castAspectSpell,
} from './systems/AspectSpellSystem.js';
import {
  WeatherHazardSystem,
  WEATHER_HAZARD_CATALOG,
} from './systems/WeatherHazardSystem.js';
import { MapEditorSystem, EDITOR_BRUSH_MODES } from './world/MapEditorSystem.js';
import { WebAudioSystem } from './audio/WebAudioSystem.js';
import { AdaptiveMusicSystem } from './audio/AdaptiveMusicSystem.js';
import { AssetManager, LockstepCommandManager } from './assets/AssetManager.js';
import { MultiplayerRoomAdapter } from './net/MultiplayerRoomAdapter.js';
import { StateSnapshotManager } from './net/StateSnapshotManager.js';
import {
  MatchmakingLobbySystem,
  SpectatorReplayTheater,
  PulseTelemetryProfiler,
} from './net/MatchmakingLobbySystem.js';
import { WebGLStormPipeline } from './render/WebGLStormPipeline.js';
import { IsometricRenderer } from './render/IsometricRenderer.js';
import { GameFlowController } from './ui/GameFlowController.js';

export function createDriftspireSession(options = {}) {
  const scenarioId = options.scenarioId || steerConfig.activeScenario || 'mission_1_stone_haven';
  const scenarioSpec = getScenarioSpec(scenarioId);

  const world = new World();
  const grid = new IsometricGrid();
  const assetManager = new AssetManager();
  assetManager.preloadEssential();

  const aiEnabled = options.aiEnabled !== undefined ? Boolean(options.aiEnabled) : true;
  const islandGenerator = new IslandGenerator(grid, { seed: options.seed ?? 1997 });
  const ventSystem = new AetherVentSystem();
  const bridgeSystem = new BridgeBuildingSystem(grid, { seed: options.seed ?? 2025 });
  const pathfinder = new AStarPathfinder(grid);
  const navigationSystem = new NavigationSystem(pathfinder);
  const resourceSystem = new ResourceGatheringSystem(grid, pathfinder);
  const energySystem = new EnergyManagementSystem(grid);
  const aerialSystem = new AerialSiegeSystem(grid);
  const combatSystem = new CombatSystem(grid);
  const weatherSystem = new WeatherHazardSystem(grid, {
    seed: options.weatherSeed ?? 7331,
    frontInterval: scenarioSpec.weatherFrontInterval ?? 14.0,
  });
  const aspectSpellSystem = new AspectSpellSystem(grid);
  const wardenBindingSystem = new WardenBindingSystem(grid, pathfinder);
  const progressionSystem = new ProgressionSystem(grid, {
    aiEnabled,
    aiDecisionInterval: scenarioSpec.aiDecisionInterval ?? 6.5,
  });
  const aiSiegePlanner = new AISiegePlannerSystem(grid, pathfinder, {
    owner: 'enemy',
    aiEnabled,
  });
  const secondaryAiSiegePlanner = scenarioSpec.secondaryEnemyStart
    ? new AISiegePlannerSystem(grid, pathfinder, {
        owner: scenarioSpec.secondaryEnemyStart.owner || 'enemy2',
        aiEnabled,
      })
    : null;
  const tutorialSystem = new TutorialCoachSystem({
    enabled: options.tutorialEnabled !== undefined
      ? Boolean(options.tutorialEnabled)
      : (steerConfig.tutorialEnabled !== false),
  });
  const mapEditor = new MapEditorSystem(grid);
  mapEditor.init(world);
  if (options.sharedAudioBuffers instanceof Map && assetManager.audioBuffers instanceof Map) {
    for (const [k, v] of options.sharedAudioBuffers.entries()) {
      assetManager.audioBuffers.set(k, v);
    }
  }
  const audioSystem = new WebAudioSystem({
    assetManager,
    audioCtx: options.audioCtx || null,
  });
  if (options.sharedAudioBuffers instanceof Map && options.sharedAudioBuffers.size > 0) {
    audioSystem.samplePreloadRequested = true;
  }
  const musicSystem = new AdaptiveMusicSystem({
    audioSystem,
    audioCtx: options.audioCtx || null,
  });
  const webglPipeline = new WebGLStormPipeline(grid, {
    canvas: options.fxCanvas || null,
  });
  const lockstep = new LockstepCommandManager(world, grid);

  world.setResource('grid', grid);
  world.setResource('steer', steerConfig);
  world.setResource('assetManager', assetManager);
  world.setResource('scenario', scenarioSpec);

  // Register all ECS systems in deterministic priority order
  world.addSystem(ventSystem, 10);
  world.addSystem(bridgeSystem, 15);
  world.addSystem(navigationSystem, 20);
  world.addSystem(resourceSystem, 25);
  world.addSystem(energySystem, 30);
  world.addSystem(aerialSystem, 32);
  world.addSystem(combatSystem, 35);
  world.addSystem(weatherSystem, 36);
  world.addSystem(aspectSpellSystem, 38);
  world.addSystem(wardenBindingSystem, 40);
  world.addSystem(progressionSystem, 45);
  world.addSystem(aiSiegePlanner, 47);
  if (secondaryAiSiegePlanner) {
    world.addSystem(secondaryAiSiegePlanner, 48);
  }
  world.addSystem(audioSystem, 50);
  world.addSystem(musicSystem, 52);
  world.addSystem(webglPipeline, 55);
  world.addSystem(tutorialSystem, 60);

  // Generate Squall Archipelago & initial starting bases for the selected Campaign Scenario
  islandGenerator.generateArchipelago(world, scenarioSpec.islands);
  const startingCrystals = options.startingCrystals
    ?? (scenarioSpec.id === 'mission_1_stone_haven'
      ? steerConfig.startingAetherShards
      : scenarioSpec.startingCrystals);

  const playerFaction = options.faction || steerConfig.defaultFaction || 'stone';
  initEconomy(world, {
    startingCrystals,
    playerFaction,
    enemyFaction: scenarioSpec.enemyStart?.faction || 'thunder',
    enemy2Faction: scenarioSpec.secondaryEnemyStart?.faction || null,
  });

  // Player Haven starting setup
  const pStart = scenarioSpec.playerStart;
  const playerWardenId = spawnWarden(world, pStart.wardenQ, pStart.wardenR, {
    owner: 'player',
    faction: playerFaction,
  });
  let playerHaulerId = null;
  for (const g of pStart.haulers || []) {
    const gid = spawnResourceHauler(world, g.q, g.r, { owner: 'player' });
    if (playerHaulerId === null) playerHaulerId = gid;
  }
  for (const st of pStart.structures || []) {
    constructStructure(world, grid, st.q, st.r, st.type, {
      owner: 'player',
      faction: st.type === 'altar' ? playerFaction : (st.faction || playerFaction),
      free: true,
    });
  }

  // Enemy Citadel starting setup
  const eStart = scenarioSpec.enemyStart;
  const enemyWardenId = spawnWarden(world, eStart.wardenQ, eStart.wardenR, {
    owner: 'enemy',
    faction: eStart.faction || 'thunder',
    name: eStart.wardenName,
    maxHp: eStart.wardenMaxHp,
  });
  for (const g of eStart.haulers || []) {
    spawnResourceHauler(world, g.q, g.r, { owner: 'enemy' });
  }
  for (const st of eStart.structures || []) {
    constructStructure(world, grid, st.q, st.r, st.type, {
      owner: 'enemy',
      faction: st.faction || eStart.faction || 'thunder',
      free: true,
    });
  }

  // Act II Secondary Rival / Boss Citadel starting setup (`enemy2`)
  let enemy2WardenId = null;
  const e2Start = scenarioSpec.secondaryEnemyStart;
  if (e2Start) {
    const e2Owner = e2Start.owner || 'enemy2';
    enemy2WardenId = spawnWarden(world, e2Start.wardenQ, e2Start.wardenR, {
      owner: e2Owner,
      faction: e2Start.faction || 'wind',
      name: e2Start.wardenName,
      maxHp: e2Start.wardenMaxHp,
    });
    for (const g of e2Start.haulers || []) {
      spawnResourceHauler(world, g.q, g.r, { owner: e2Owner });
    }
    for (const st of e2Start.structures || []) {
      constructStructure(world, grid, st.q, st.r, st.type, {
        owner: e2Owner,
        faction: st.faction || e2Start.faction || 'wind',
        free: true,
      });
    }
  }

  // Spawn initial Squall weather hazards for advanced Act II scenarios
  if (options.spawnInitialHazards !== false && Array.isArray(scenarioSpec.initialHazards)) {
    for (const haz of scenarioSpec.initialHazards) {
      weatherSystem.spawnHazard(world, haz.kind, haz.q, haz.r, haz.options || {});
    }
  }

  // Reset tutorial state after initial map structures are spawned so onboarding starts at Step 1
  tutorialSystem.reset();

  // Persistent Squall Atlas campaign progression & cross-mission Relic/Knowledge bonuses (Gate G13)
  const campaignMap = options.campaignMap || new CampaignWorldMap({
    loadSaved: Boolean(options.loadSavedCampaign),
    autoSave: options.autoSaveCampaign !== false,
  });
  world.setResource('campaignMap', campaignMap);
  if (options.applyCampaignBonuses) {
    campaignMap.applyBonusesToWorld(world, 'player');
  }
  let sessionRef = null;
  world.on('warden:bound', (payload) => {
    if (payload && payload.victorOwner === 'player') {
      const obj = evaluateScenarioObjectives(world, scenarioSpec.id);
      if (obj.status === 'victory') {
        const reward = campaignMap.recordMissionVictory(scenarioSpec.id, {
          bindings: obj.playerBindings || 1,
        });
        if (sessionRef && sessionRef.gameFlow) {
          sessionRef.gameFlow.lastCampaignReward = reward;
        }
      }
    }
  });

  energySystem.update(world);

  const session = {
    world,
    grid,
    assetManager,
    bridgeSystem,
    pathfinder,
    navigationSystem,
    resourceSystem,
    energySystem,
    aerialSystem,
    spawnAerialUnit: (owner, faction, unitType, opts) =>
      spawnAerialUnit(world, grid, owner, faction, unitType, opts),
    combatSystem,
    weatherSystem,
    spawnWeatherHazard: (kind, q, r, opts) => weatherSystem.spawnHazard(world, kind, q, r, opts),
    aspectSpellSystem,
    castAspectSpell: (owner, spellId, targetQ, targetR, opts) =>
      aspectSpellSystem.castAspectSpell(world, owner, spellId, targetQ, targetR, opts),
    mapEditor,
    wardenBindingSystem,
    progressionSystem,
    aiSiegePlanner,
    secondaryAiSiegePlanner,
    tutorialSystem,
    audioSystem,
    musicSystem,
    webglPipeline,
    lockstep,
    multiplayerAdapter: null,
    snapshotManager: null,
    campaignMap,
    gameFlow: null,
    scenarioSpec,
    listScenarios,
    listAllScenarios,
    evaluateObjectives: () => evaluateScenarioObjectives(world, scenarioSpec.id),
    playerWardenId,
    playerHaulerId,
    enemyWardenId,
    enemy2WardenId,
    steerConfig,
    GATE_META,
    updateSteerConfig,
  };
  sessionRef = session;

  const gameFlow = options.gameFlow
    ? options.gameFlow.attachSession(session, { preserveSelection: Boolean(options.preserveFlowSelection) })
    : new GameFlowController(session, {
        initialScreen: options.initialScreen || 'playing',
      });
  session.gameFlow = gameFlow;

  const multiplayerAdapter = new MultiplayerRoomAdapter(session, lockstep, {
    peerId: options.peerId,
    roomCode: options.roomCode || null,
    autoBroadcast: options.autoBroadcast,
    immediateSync: options.immediateSync,
  });
  world.addSystem(multiplayerAdapter, 65);
  session.multiplayerAdapter = multiplayerAdapter;

  const snapshotManager = new StateSnapshotManager(session, grid);
  snapshotManager.createSnapshot('initial_start');
  session.snapshotManager = snapshotManager;

  const lobbySystem = new MatchmakingLobbySystem({ peerId: options.peerId });
  lobbySystem.init(world);
  session.lobbySystem = lobbySystem;

  const replayTheater = new SpectatorReplayTheater(session);
  session.replayTheater = replayTheater;

  const telemetry = new PulseTelemetryProfiler();
  world.setResource('telemetry', telemetry);
  session.telemetry = telemetry;

  return session;
}

function mountBrowserUI(session) {
  let activeSession = session;

  const skyCanvas = document.getElementById('sky-canvas');
  const worldCanvas = document.getElementById('world-canvas');
  const fxCanvas = document.getElementById('fx-webgl-canvas');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const bridgePreviewCanvas = document.getElementById('bridge-preview-canvas');

  if (fxCanvas && activeSession.webglPipeline && !activeSession.webglPipeline.canvas) {
    activeSession.webglPipeline.canvas = fxCanvas;
    activeSession.webglPipeline._initContext(fxCanvas);
  }

  activeSession.assetManager.preloadImageSprites();

  const renderer = new IsometricRenderer(activeSession.grid, {
    skyCanvas,
    worldCanvas,
    fxCanvas,
    minimapCanvas,
    bridgePreviewCanvas,
    webglPipeline: activeSession.webglPipeline,
    assetManager: activeSession.assetManager,
  });

  const uiState = {
    activeTool: 'bridge',
    sculptBrush: 'paint_island',
    hoverTile: null,
    bridgeSystem: activeSession.bridgeSystem,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
  };

  if (activeSession.multiplayerAdapter) {
    activeSession.multiplayerAdapter.joinRoom(steerConfig.roomCode || 'squall-room-1');
  }

  const stageEl = document.getElementById('viewport') || worldCanvas?.parentElement;
  const handleResize = () => {
    const w = stageEl?.clientWidth || window.innerWidth || 800;
    const h = stageEl?.clientHeight || window.innerHeight || 480;
    renderer.resize(w, h);
  };
  handleResize();
  window.addEventListener('resize', handleResize);
  renderer.centerOnTile(-5, 1, 1);

  const bannerEl = document.getElementById('event-banner');
  let bannerTimeout = null;
  const showBanner = (msg) => {
    if (!bannerEl) return;
    bannerEl.textContent = msg;
    bannerEl.classList.remove('hidden');
    if (bannerTimeout) clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(() => bannerEl.classList.add('hidden'), 3800);
  };

  const bindSessionEvents = (sess) => {
    sess.world.on('warden:stunned', (p) => {
      showBanner(
        p.owner !== 'player'
          ? '⚡ Enemy Warden Stunned! Transport dispatched to capture for Altar Binding!'
          : '⚠️ Your Warden is Stunned! Defend them until they recover!'
      );
    });

    sess.world.on('warden:bound', (p) => {
      if (p.victorOwner === 'player') {
        showBanner('🏆 Altar Binding Complete! Rival Warden sealed at your Haven Altar!');
      } else if (p.boundOwner === 'player') {
        showBanner(`⚠️ DEFEAT! ${p.victorOwner.toUpperCase()} bound your Warden at their Altar!`);
      } else {
        showBanner(`⚡ ${p.victorOwner.toUpperCase()} bound a rival Warden and unlocked higher Aspect Tech!`);
      }
    });

    sess.world.on('tech:unlocked', (p) => {
      showBanner(`📜 Technology Unlocked: ${p.tech.name} — ${p.tech.description}`);
    });

    sess.world.on('tutorial:step_completed', (p) => {
      const copy = tutorialCopy(p.stepId ? { id: p.stepId, title: p.title } : { title: p.title });
      showBanner(`✅ Step done: ${copy.title || p.title} (${p.progress.completedCount}/${p.progress.totalSteps})`);
    });

    sess.world.on('tutorial:completed', () => {
      showBanner('🏅 Tutorial complete — you know the basics!');
    });

    sess.world.on('spell:cast', (p) => {
      showBanner(`⚡ Cast ${p.spellName} at (${p.targetQ}, ${p.targetR})!`);
    });

    sess.world.on('aerial:spawned', (p) => {
      showBanner(`🦅 Launched ${p.name} [${p.faction.toUpperCase()}] from (${p.q}, ${p.r}) across the Sky Void!`);
    });

    sess.world.on('multiplayer:command_synced', (p) => {
      showBanner(`🌐 Synced Peer Command [${p.command.type}] • Hash #${p.localChecksum}`);
    });
  };
  bindSessionEvents(activeSession);

  const switchScenario = (scenarioId, deployOpts = {}) => {
    const prevRoom = activeSession.multiplayerAdapter?.roomCode || steerConfig.roomCode || 'squall-room-1';
    const prevAudioCtx = activeSession.audioSystem?.audioCtx || null;
    const prevAudioBuffers = activeSession.assetManager?.audioBuffers || null;
    const sharedCampaignMap = deployOpts.campaignMap || activeSession.campaignMap;
    const sharedGameFlow = activeSession.gameFlow;
    if (activeSession.multiplayerAdapter) {
      activeSession.multiplayerAdapter.leaveRoom();
    }
    if (activeSession.audioSystem && typeof activeSession.audioSystem.dispose === 'function') {
      activeSession.audioSystem.dispose();
    }
    if (activeSession.musicSystem && typeof activeSession.musicSystem.dispose === 'function') {
      activeSession.musicSystem.dispose();
    }
    const nextFaction = deployOpts.faction || steerConfig.defaultFaction || 'stone';
    updateSteerConfig({ activeScenario: scenarioId, defaultFaction: nextFaction });
    activeSession = createDriftspireSession({
      scenarioId,
      faction: nextFaction,
      fxCanvas,
      roomCode: prevRoom,
      campaignMap: sharedCampaignMap,
      applyCampaignBonuses: Boolean(deployOpts.applyCampaignBonuses),
      gameFlow: sharedGameFlow,
      audioCtx: prevAudioCtx,
      sharedAudioBuffers: prevAudioBuffers,
    });
    if (prevAudioCtx && activeSession.audioSystem) {
      activeSession.audioSystem.unlock(activeSession.assetManager);
    }
    window.driftspireSession = activeSession;
    activeSession.assetManager.preloadImageSprites();
    renderer.grid = activeSession.grid;
    renderer.webglPipeline = activeSession.webglPipeline;
    renderer.assetManager = activeSession.assetManager;
    uiState.bridgeSystem = activeSession.bridgeSystem;
    handleResize();
    bindSessionEvents(activeSession);
    renderer.centerOnTile(-4, 1, 1);
    const objEl = document.getElementById('scenario-objective-banner');
    if (objEl) {
      objEl.textContent = `${activeSession.scenarioSpec.title}: ${activeSession.scenarioSpec.objectiveText}`;
    }
    const subEl = document.getElementById('hud-subtitle');
    if (subEl) {
      subEl.textContent = `${activeSession.scenarioSpec.title} • ${activeSession.scenarioSpec.objectiveText}`;
      subEl.setAttribute('data-tip', `<strong>${activeSession.scenarioSpec.title}</strong> — ${activeSession.scenarioSpec.objectiveText}`);
    }
    const inspEl = document.getElementById('tile-inspector');
    if (inspEl) {
      inspEl.textContent = `🎯 ${activeSession.scenarioSpec.title} — ${activeSession.scenarioSpec.objectiveText}`;
    }
    showBanner(`🗺️ Loaded ${activeSession.scenarioSpec.title}`);
    return activeSession;
  };
  window.reloadDriftspireScenario = switchScenario;

  // P15: Wire Title Screen, Squall Atlas Overworld & Victory/Defeat Modal UI
  const gameFlow = activeSession.gameFlow;
  if (gameFlow) {
    gameFlow.onDeployMission = (scenarioId, deployOpts) => switchScenario(scenarioId, deployOpts);
  }
  // First-time-player UI layer: tooltips, how-to-play overlay, tool hints (presentation only)
  const friendlyHud = mountFriendlyHud({ doc: document, win: window, gameFlow });
  const introPlayer = mountIntroPlayer({ doc: document, win: window });


  const titleModal = document.getElementById('title-screen-modal');
  const atlasModal = document.getElementById('squall-atlas-modal');
  const resultModal = document.getElementById('match-result-modal');

  const renderAtlasModal = () => {
    if (!atlasModal || !gameFlow) return;
    const vm = gameFlow.getAtlasViewModel();
    const rankEl = document.getElementById('atlas-rank-badge');
    if (rankEl) rankEl.textContent = vm.wardenRank.name;
    const xpEl = document.getElementById('atlas-xp-badge');
    if (xpEl) xpEl.textContent = String(vm.wardenXp);
    const kpEl = document.getElementById('atlas-kp-badge');
    if (kpEl) kpEl.textContent = String(vm.knowledgePoints);
    const facSel = document.getElementById('atlas-faction-select');
    if (facSel) facSel.value = vm.selectedFaction;

    // Render SVG routes + Archipelago region buttons
    const svgEl = document.getElementById('atlas-route-svg');
    const nodesEl = document.getElementById('atlas-region-nodes');
    if (svgEl && nodesEl) {
      const regById = new Map(vm.regions.map((r) => [r.regionId, r]));
      const linesHtml = [];
      for (const r of vm.regions) {
        if (r.prerequisiteRegionId && regById.has(r.prerequisiteRegionId)) {
          const pre = regById.get(r.prerequisiteRegionId);
          const color = r.unlocked ? 'rgba(56, 189, 248, 0.7)' : 'rgba(148, 163, 184, 0.28)';
          const dash = r.unlocked ? '' : 'stroke-dasharray="5,5"';
          linesHtml.push(
            `<line x1="${(pre.mapCoords.x * 100).toFixed(1)}%" y1="${(pre.mapCoords.y * 100).toFixed(1)}%" x2="${(r.mapCoords.x * 100).toFixed(1)}%" y2="${(r.mapCoords.y * 100).toFixed(1)}%" stroke="${color}" stroke-width="2" ${dash} />`
          );
        }
      }
      svgEl.innerHTML = linesHtml.join('');

      nodesEl.innerHTML = vm.regions
        .map((r) => {
          const statusIcon = r.completed ? '✓' : (r.unlocked ? '⚡' : '🔒');
          const cls = [
            'atlas-node-btn',
            r.selected ? 'selected' : '',
            !r.unlocked ? 'locked' : '',
            r.completed ? 'completed' : '',
          ].filter(Boolean).join(' ');
          const pre = r.prerequisiteRegionId ? regById.get(r.prerequisiteRegionId) : null;
          const tipText = r.completed
            ? `<strong>${r.name}</strong> — completed. Play it again any time.`
            : (r.unlocked
              ? `<strong>${r.name}</strong> — ready to play.`
              : `<strong>${r.name}</strong> — locked. Win ${pre ? pre.name : 'the previous mission'} first (or try it as a practice battle).`);
          return `<button class="${cls}" data-atlas-scenario="${r.scenarioId}" data-tip="${tipText.replace(/"/g, '&quot;')}" aria-label="${r.name}${r.unlocked ? '' : ' (locked)'}" style="left:clamp(62px,${(r.mapCoords.x * 100).toFixed(1)}%,calc(100% - 62px));top:clamp(22px,${(r.mapCoords.y * 100).toFixed(1)}%,calc(100% - 22px));">${statusIcon} ${r.name}</button>`;
        })
        .join('');

      nodesEl.querySelectorAll('[data-atlas-scenario]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const scenId = btn.dataset.atlasScenario;
          const res = gameFlow.selectMission(scenId, { enforceLock: false, autoRecommendFaction: true });
          if (!res.ok) showBanner(`⚠️ ${res.reason}`);
          renderAtlasModal();
        });
      });
    }

    const selReg = vm.regions.find((r) => r.scenarioId === vm.selectedScenarioId) || vm.regions[0];
    const titleEl = document.getElementById('atlas-mission-title');
    if (titleEl && vm.selectedScenario) titleEl.textContent = vm.selectedScenario.title;
    const objEl = document.getElementById('atlas-mission-objective');
    if (objEl && vm.selectedScenario) objEl.textContent = vm.selectedScenario.objectiveText;
    const lockBadge = document.getElementById('atlas-mission-lock-badge');
    if (lockBadge && selReg) {
      lockBadge.textContent = selReg.completed ? '✓ Completed' : (selReg.unlocked ? '⚡ Ready' : '🔒 Locked');
      lockBadge.style.color = selReg.unlocked ? '#6ee7b7' : '#fca5a5';
    }
    const rewEl = document.getElementById('atlas-mission-rewards');
    if (rewEl && selReg) {
      const relicName = selReg.rewardRelicId
        ? selReg.rewardRelicId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : '';
      rewEl.textContent = `🎁 Win to earn: +${selReg.rewardXp} XP · +${selReg.rewardKnowledgePoints} upgrade pts${relicName ? ` · relic “${relicName}”` : ''}`;
    }

    const eqCount = document.getElementById('atlas-equipped-count');
    if (eqCount) eqCount.textContent = `${vm.equippedRelics.length} / 2`;
    const relicList = document.getElementById('atlas-relic-list');
    if (relicList) {
      relicList.innerHTML = vm.relics
        .map((rel) => {
          const btnLabel = !rel.owned ? '🔒 Not found yet' : (rel.equipped ? '✓ Equipped' : 'Equip');
          return `<div class="list-row${rel.equipped ? ' equipped' : ''}">
            <div style="min-width:0;">
              <div class="row-name">${rel.name}</div>
              <div class="row-desc">${rel.description}</div>
            </div>
            <button class="hud-btn${rel.equipped ? ' active' : ''}" data-toggle-relic="${rel.id}" ${!rel.owned ? 'disabled' : ''} aria-pressed="${rel.equipped ? 'true' : 'false'}">${btnLabel}</button>
          </div>`;
        })
        .join('');
      relicList.querySelectorAll('[data-toggle-relic]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const r = gameFlow.toggleRelicLoadout(btn.dataset.toggleRelic);
          if (!r.ok) showBanner(`⚠️ ${r.reason}`);
          renderAtlasModal();
        });
      });
    }

    const knList = document.getElementById('atlas-knowledge-list');
    if (knList) {
      knList.innerHTML = vm.knowledge
        .map((kn) => {
          const btnText = kn.unlocked ? '✓ Owned' : `Buy · ${kn.cost} pt${kn.cost === 1 ? '' : 's'}`;
          return `<div class="list-row${kn.unlocked ? ' equipped' : ''}">
            <div style="min-width:0;">
              <div class="row-name">${kn.name}</div>
              <div class="row-desc">${kn.description}</div>
            </div>
            <button class="hud-btn${kn.canUnlock ? ' accent' : ''}" data-unlock-kn="${kn.id}" ${!kn.canUnlock ? 'disabled' : ''}>${btnText}</button>
          </div>`;
        })
        .join('');
      knList.querySelectorAll('[data-unlock-kn]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const r = gameFlow.unlockKnowledge(btn.dataset.unlockKn);
          if (!r.ok) showBanner(`⚠️ ${r.reason}`);
          renderAtlasModal();
        });
      });
    }

    const bonusEl = document.getElementById('atlas-bonus-summary');
    if (bonusEl && vm.activeBonuses) {
      const b = vm.activeBonuses;
      const parts = [];
      if (b.startingShardsBonus) parts.push(`+${b.startingShardsBonus} starting shards`);
      if (b.structureHpBonus) parts.push(`+${b.structureHpBonus} building health`);
      if (b.generatorRadiusBonus) parts.push(`+${b.generatorRadiusBonus} generator range`);
      if (b.unitSpeedBonus) parts.push(`+${b.unitSpeedBonus} unit speed`);
      const spellPct = Math.round((1 - b.spellCooldownMultiplier) * 100);
      if (spellPct) parts.push(`${spellPct}% faster spells`);
      bonusEl.textContent = parts.length
        ? `✨ Your bonuses: ${parts.join(' · ')}`
        : 'Your bonuses: none yet — equip a relic or buy an upgrade.';
    }
  };

  const renderResultModal = () => {
    if (!resultModal || !gameFlow || !gameFlow.lastMatchSummary) return;
    const s = gameFlow.lastMatchSummary;
    const isWin = s.outcome === 'victory';
    const kicker = document.getElementById('match-result-kicker');
    if (kicker) {
      kicker.textContent = isWin ? 'Altar Binding Complete' : 'Haven Breached';
      kicker.style.color = isWin ? '#34d399' : '#f87171';
    }
    const title = document.getElementById('match-result-title');
    if (title) title.textContent = isWin ? '🏆 VICTORY IN THE SQUALL' : '⚠️ DEFEAT — WARDEN BOUND';
    const sub = document.getElementById('match-result-subtitle');
    if (sub) sub.textContent = s.scenarioTitle;

    const statsEl = document.getElementById('match-result-stats');
    if (statsEl) {
      const cells = [
        ['Time', (() => { const t = Math.max(0, Math.round(Number(s.durationSeconds) || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; })()],
        ['Shards gathered', `${s.shardsCollected} 💎`],
        ['Shards left', `${s.endingShards} 💎`],
        ['Bridges built', String(s.bridgesBuilt)],
        ['Buildings standing', String(s.structuresStanding)],
        ['Wardens bound', String(s.bindingsCompleted)],
      ];
      statsEl.innerHTML = cells
        .map(
          ([lbl, val]) => `<div class="stat-pill" style="flex-direction:column;align-items:flex-start;gap:2px;">
            <span class="stat-label">${lbl}</span>
            <span class="stat-value">${val}</span>
          </div>`
        )
        .join('');
    }

    const rewardsEl = document.getElementById('match-result-rewards');
    if (rewardsEl) {
      if (isWin) {
        const relicLine = s.awardedRelic ? `<div>🏺 <strong>New relic found:</strong> ${s.awardedRelic.name} — ${s.awardedRelic.description}</div>` : '';
        rewardsEl.innerHTML = `
          <div style="color:#fde68a;font-weight:700;margin-bottom:4px;">👑 Rank: ${s.wardenRank.name} · +${s.xpGain} XP · +${s.kpGain} upgrade points</div>
          ${relicLine}
        `;
      } else {
        rewardsEl.innerHTML = '<div style="color:var(--text-dim);">Your Warden was captured and bound at a rival Altar. Tip: build towers and shields around your Warden, then try again — or change relics on the campaign map.</div>';
      }
    }

    const nextBtn = document.getElementById('btn-result-next');
    if (nextBtn) {
      nextBtn.style.display = isWin && s.nextScenarioId ? 'inline-flex' : 'none';
    }
  };

  const syncFlowModalsAndDrawers = () => {
    if (!gameFlow) return;
    const rankTitleEl = document.getElementById('title-warden-rank');
    if (rankTitleEl && activeSession.campaignMap) {
      rankTitleEl.textContent = activeSession.campaignMap.getWardenRank().name;
    }
    const titleFacSel = document.getElementById('title-faction-select');
    if (titleFacSel) titleFacSel.value = gameFlow.selectedFaction;

    if (titleModal) titleModal.classList.toggle('hidden', gameFlow.screen !== 'title');
    if (atlasModal) {
      const showAtlas = gameFlow.screen === 'atlas';
      atlasModal.classList.toggle('hidden', !showAtlas);
      if (showAtlas) renderAtlasModal();
    }
    if (resultModal) {
      const showRes = gameFlow.screen === 'victory' || gameFlow.screen === 'defeat';
      resultModal.classList.toggle('hidden', !showRes);
      if (showRes) renderResultModal();
    }

    document.querySelectorAll('[data-drawer]').forEach((card) => {
      const id = card.dataset.drawer;
      if (id && id in gameFlow.drawers) {
        const open = Boolean(gameFlow.drawers[id]);
        card.classList.toggle('collapsed', !open);
        const btn = card.querySelector('[data-drawer-toggle]');
        if (btn) btn.textContent = open ? '▾' : '▸';
      }
    });
  };

  if (gameFlow) {
    gameFlow.onChange(() => syncFlowModalsAndDrawers());
    if (titleModal && steerConfig.showTitleOnBoot !== false) {
      gameFlow.openTitleScreen();
    } else {
      syncFlowModalsAndDrawers();
    }
  }

  document.querySelectorAll('[data-drawer-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      gameFlow?.toggleDrawer(btn.dataset.drawerToggle);
    });
  });

  document.getElementById('btn-declutter-hud')?.addEventListener('click', () => {
    if (!gameFlow) return;
    const anyOpen = gameFlow.drawers.tutorial || gameFlow.drawers.techPanel;
    if (anyOpen) {
      gameFlow.collapseSecondaryDrawers();
      showBanner('📐 Side cards folded away — press H to bring them back');
    } else {
      gameFlow.toggleDrawer('tutorial', true);
      gameFlow.toggleDrawer('techPanel', true);
      showBanner('📐 Side cards restored');
    }
  });

  document.getElementById('btn-open-title')?.addEventListener('click', () => gameFlow?.openTitleScreen());
  document.getElementById('btn-open-atlas')?.addEventListener('click', () => gameFlow?.openSquallAtlas());
  document.getElementById('title-faction-select')?.addEventListener('change', (e) => {
    gameFlow?.selectFaction(e.target.value);
  });
  document.getElementById('atlas-faction-select')?.addEventListener('change', (e) => {
    gameFlow?.selectFaction(e.target.value);
  });
  document.getElementById('btn-title-atlas')?.addEventListener('click', () => gameFlow?.openSquallAtlas());
  document.getElementById('btn-title-skirmish')?.addEventListener('click', () => {
    gameFlow?.startQuickSkirmish(gameFlow.selectedScenarioId, gameFlow.selectedFaction);
  });
  document.getElementById('btn-title-resume')?.addEventListener('click', () => gameFlow?.resumePlaying());
  document.getElementById('btn-atlas-close')?.addEventListener('click', () => gameFlow?.resumePlaying());
  document.getElementById('btn-atlas-deploy')?.addEventListener('click', () => {
    const res = gameFlow?.launchMission(gameFlow.selectedScenarioId, { faction: gameFlow.selectedFaction });
    if (res && !res.ok) showBanner(`⚠️ ${res.reason}`);
  });
  document.getElementById('btn-atlas-skirmish')?.addEventListener('click', () => {
    const res = gameFlow?.startQuickSkirmish(gameFlow.selectedScenarioId, gameFlow.selectedFaction);
    if (res && !res.ok) showBanner(`⚠️ ${res.reason}`);
  });
  document.getElementById('btn-result-next')?.addEventListener('click', () => {
    const res = gameFlow?.advanceToNextMission();
    if (res && !res.ok) showBanner(`⚠️ ${res.reason}`);
  });
  document.getElementById('btn-result-retry')?.addEventListener('click', () => gameFlow?.retryMission());
  document.getElementById('btn-result-atlas')?.addEventListener('click', () => gameFlow?.returnToAtlas());
  document.getElementById('btn-result-dismiss')?.addEventListener('click', () => gameFlow?.resumePlaying());

  // Tool Palette Selection
  const setActiveTool = (toolName) => {
    uiState.activeTool = toolName;
    if (friendlyHud) {
      friendlyHud.onToolChanged(toolName);
    } else {
      const label = document.getElementById('active-tool-label');
      if (label) label.textContent = toolName.toUpperCase();
    }
    document.querySelectorAll('#tool-palette .tool-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });
  };

  document.querySelectorAll('#tool-palette .tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTool(btn.dataset.tool));
  });

  document.getElementById('btn-spawn-aerial')?.addEventListener('click', () => {
    setActiveTool('aerial');
    const spec = resolveAerialUnitSpec(steerConfig.defaultFaction);
    const { result } = activeSession.lockstep.issueCommand('SPAWN_AERIAL', {
      faction: steerConfig.defaultFaction,
      unitType: spec.id,
    }, 'player');
    if (!result.ok) {
      showBanner(`⚠️ ${result.reason}`);
    }
  });

  const resolveActiveRivalWardenPos = (sess) => {
    const candidates = [sess.enemyWardenId, sess.enemy2WardenId].filter(Boolean);
    for (const wid of candidates) {
      if (!sess.world.hasEntity(wid)) continue;
      const wd = sess.world.getComponent(wid, 'Warden');
      const pos = sess.world.getComponent(wid, 'Position');
      if (wd && wd.state !== 'bound' && pos) {
        return pos;
      }
    }
    for (const wid of sess.world.query(['Position', 'Warden'])) {
      const wd = sess.world.getComponent(wid, 'Warden');
      if (wd && wd.owner !== 'player' && wd.owner !== 'neutral' && wd.state !== 'bound') {
        return sess.world.getComponent(wid, 'Position');
      }
    }
    return sess.world.getComponent(sess.enemyWardenId, 'Position') || { q: 8, r: -3 };
  };

  document.getElementById('btn-cast-spell')?.addEventListener('click', () => {
    setActiveTool('spell');
    const spellId = resolveSpellId(steerConfig.defaultFaction);
    const spec = ASPECT_SPELL_CATALOG[spellId];
    const ePos = resolveActiveRivalWardenPos(activeSession);
    const { result } = activeSession.lockstep.issueCommand('CAST_SPELL', {
      spellId,
      q: ePos.q,
      r: ePos.r,
    }, 'player');
    if (result.ok) {
      uiState.allowCanvasRecast = true;
    } else {
      showBanner(`⚡ ${spec ? spec.name : 'Aspect Spell'} Active — ${result.reason}. Click any tile to cast!`);
    }
  });

  document.getElementById('btn-cycle-sculpt')?.addEventListener('click', () => {
    const nextBrush = activeSession.mapEditor.cycleBrushMode();
    uiState.sculptBrush = nextBrush;
    setActiveTool('sculpt');
    const lbl = document.getElementById('sculpt-brush-label');
    if (lbl) lbl.textContent = nextBrush.replace('_', ' ');
    showBanner(`🗺️ Map Sculptor Brush → ${nextBrush.toUpperCase()} (Click any tile to apply)`);
  });

  document.getElementById('room-sync-pill')?.addEventListener('click', () => {
    const mp = activeSession.multiplayerAdapter;
    if (!mp) return;
    const status = mp.getStatus();
    const framePkt = mp.createFramePacket();
    mp._transmitPacket(framePkt);
    showBanner(
      `🌐 Room "${status.roomCode}" • Peer ${status.peerId} • ${status.peerCount} Peer(s) • Hash #${status.lastSyncedChecksum} (${status.syncState.toUpperCase()})`
    );
  });

  document.getElementById('btn-rotate-bridge')?.addEventListener('click', () => {
    const step = activeSession.bridgeSystem.rotateActivePiece(1);
    const deg = activeSession.grid.topology === 'hex-isometric' ? step * 60 : step * 90;
    const lbl = document.getElementById('bridge-rot-label');
    if (lbl) lbl.textContent = `↻ ${deg}°`;
  });

  document.getElementById('btn-reroll-bridge')?.addEventListener('click', () => {
    activeSession.bridgeSystem.cycleQueue();
    const lbl = document.getElementById('bridge-rot-label');
    if (lbl) lbl.textContent = 'Rot: 0°';
  });

  document.getElementById('btn-center-camera')?.addEventListener('click', () => {
    const pos = activeSession.world.getComponent(activeSession.playerWardenId, 'Position');
    if (pos) renderer.centerOnTile(pos.q, pos.r, 1);
  });

  document.getElementById('btn-capture-warden')?.addEventListener('click', () => {
    const res = activeSession.lockstep.issueCommand('CAPTURE_WARDEN', {}, 'player');
    showBanner(res.result.ok ? '⛓️ Transport dispatched to capture stunned Warden!' : res.result.reason);
  });

  // Gate & Steer Drawer Controls
  const drawerEl = document.getElementById('steer-drawer');
  document.getElementById('btn-toggle-steer-drawer')?.addEventListener('click', () => {
    drawerEl?.classList.toggle('hidden');
  });
  document.getElementById('btn-close-steer')?.addEventListener('click', () => {
    drawerEl?.classList.add('hidden');
  });

  const syncSteerHud = () => {
    const gateBadge = document.getElementById('hud-gate-badge');
    if (gateBadge) gateBadge.textContent = GATE_META.currentGate;
    const drawerGate = document.getElementById('drawer-gate-name');
    if (drawerGate) drawerGate.textContent = `${GATE_META.currentGate} — ${GATE_META.gateName}`;
    const drawerDone = document.getElementById('drawer-completed-gates');
    if (drawerDone) {
      drawerDone.textContent = GATE_META.completedGates.length
        ? GATE_META.completedGates.join(' → ')
        : 'G0 (in review)';
    }
    const topBadge = document.getElementById('topology-badge');
    if (topBadge) {
      topBadge.textContent = steerConfig.gridTopology === 'hex-isometric' ? 'HEX-ISO (6-WAY)' : 'SQUARE-ISO (4-WAY)';
    }
    const topSelect = document.getElementById('steer-topology');
    if (topSelect) topSelect.value = steerConfig.gridTopology;
    const facSelect = document.getElementById('steer-faction');
    if (facSelect) facSelect.value = steerConfig.defaultFaction;
    const aiSelect = document.getElementById('steer-ai-difficulty');
    if (aiSelect) aiSelect.value = steerConfig.aiDifficulty || 'standard';
    const scenSelect = document.getElementById('steer-scenario');
    if (scenSelect) scenSelect.value = steerConfig.activeScenario || 'mission_1_stone_haven';
    const webglCheck = document.getElementById('steer-webgl');
    if (webglCheck) webglCheck.checked = steerConfig.webglShadersEnabled !== false;
    const maxParticlesInput = document.getElementById('steer-max-particles');
    const maxParticlesLbl = document.getElementById('lbl-max-particles');
    const curMaxP = steerConfig.maxGpuParticles ?? 20000;
    if (maxParticlesInput) maxParticlesInput.value = String(curMaxP);
    if (maxParticlesLbl) maxParticlesLbl.textContent = String(curMaxP);
    const trailsCheck = document.getElementById('steer-particle-trails');
    if (trailsCheck) trailsCheck.checked = steerConfig.particleTrails !== false;
    const stormIntInput = document.getElementById('steer-storm-intensity');
    const stormIntLbl = document.getElementById('lbl-storm-intensity');
    const curStormInt = steerConfig.stormIntensity !== undefined ? Number(steerConfig.stormIntensity) : 1.0;
    if (stormIntInput) stormIntInput.value = String(curStormInt);
    if (stormIntLbl) stormIntLbl.textContent = curStormInt.toFixed(1);
    const stormBloomCheck = document.getElementById('steer-storm-bloom');
    if (stormBloomCheck) stormBloomCheck.checked = steerConfig.stormBloom !== false;
    const softAoCheck = document.getElementById('steer-soft-ao');
    if (softAoCheck) softAoCheck.checked = steerConfig.softShadowsAO !== false;
    const shakeCheck = document.getElementById('steer-screen-shake');
    if (shakeCheck) shakeCheck.checked = steerConfig.screenShakeEnabled !== false;
    const floatCheck = document.getElementById('steer-floating-numbers');
    if (floatCheck) floatCheck.checked = steerConfig.floatingNumbers !== false;
    const prioLbl = document.getElementById('target-priority-label');
    if (prioLbl) prioLbl.textContent = (steerConfig.defaultTargetPriority || 'warden').toUpperCase();
    const rotLbl = document.getElementById('bridge-rot-label');
    if (rotLbl && activeSession?.bridgeSystem) {
      const step = activeSession.bridgeSystem.rotationSteps || 0;
      const deg = activeSession.grid.topology === 'hex-isometric' ? step * 60 : step * 90;
      rotLbl.textContent = `↻ ${deg}°`;
    }
    const audioCheck = document.getElementById('steer-audio');
    if (audioCheck) audioCheck.checked = steerConfig.audioEnabled !== false;
    const bridgeStressCheck = document.getElementById('steer-audio-bridge-stress');
    if (bridgeStressCheck) bridgeStressCheck.checked = steerConfig.audioBridgeStress !== false;
    const unitLayersCheck = document.getElementById('steer-audio-unit-layers');
    if (unitLayersCheck) unitLayersCheck.checked = steerConfig.audioUnitLayers !== false;
    const idleLoopsCheck = document.getElementById('steer-audio-idle-loops');
    if (idleLoopsCheck) idleLoopsCheck.checked = steerConfig.audioIdleLoops !== false;
    const spatialCheck = document.getElementById('steer-audio-spatial');
    if (spatialCheck) spatialCheck.checked = steerConfig.audioSpatial !== false;
    const sfxVolInput = document.getElementById('steer-sfx-volume');
    const sfxVolLbl = document.getElementById('lbl-sfx-volume');
    const curSfxVol = steerConfig.sfxVolume !== undefined ? Number(steerConfig.sfxVolume) : 0.75;
    if (sfxVolInput) sfxVolInput.value = String(curSfxVol);
    if (sfxVolLbl) sfxVolLbl.textContent = String(Math.round(curSfxVol * 100));
    const musicCheck = document.getElementById('steer-music');
    if (musicCheck) musicCheck.checked = steerConfig.musicEnabled !== false;
    const musicVolInput = document.getElementById('steer-music-volume');
    const musicVolLbl = document.getElementById('lbl-music-volume');
    const curMusicVol = steerConfig.musicVolume !== undefined ? Number(steerConfig.musicVolume) : 0.45;
    if (musicVolInput) musicVolInput.value = String(curMusicVol);
    if (musicVolLbl) musicVolLbl.textContent = String(Math.round(curMusicVol * 100));
    const cliBox = document.getElementById('steer-cli-preview');
    if (cliBox) {
      cliBox.textContent = `python3 scripts/gate.py steer --set gridTopology=${steerConfig.gridTopology} --set defaultFaction=${steerConfig.defaultFaction} --set aiDifficulty=${steerConfig.aiDifficulty || 'standard'} --set activeScenario=${steerConfig.activeScenario || 'mission_1_stone_haven'}`;
    }
  };
  syncSteerHud();

  document.getElementById('steer-topology')?.addEventListener('change', (e) => {
    updateSteerConfig({ gridTopology: e.target.value });
    activeSession.bridgeSystem.recomputeConnectivity(activeSession.world);
    activeSession.energySystem.update(activeSession.world);
    if (activeSession.navigationSystem) {
      activeSession.navigationSystem.topologyDirty = true;
    }
    syncSteerHud();
    showBanner(`🧭 Steered Grid Topology → ${e.target.value}`);
  });

  document.getElementById('steer-faction')?.addEventListener('change', (e) => {
    updateSteerConfig({ defaultFaction: e.target.value });
    syncSteerHud();
    showBanner(`🧭 Steered Active Aspect Faction → ${e.target.value.toUpperCase()}`);
  });

  document.getElementById('steer-scenario')?.addEventListener('change', (e) => {
    switchScenario(e.target.value);
    syncSteerHud();
  });

  document.getElementById('steer-ai-difficulty')?.addEventListener('change', (e) => {
    updateSteerConfig({ aiDifficulty: e.target.value });
    syncSteerHud();
    showBanner(`🤖 Steered AI Siege Planner Difficulty → ${e.target.value.toUpperCase()}`);
  });

  document.getElementById('steer-webgl')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ webglShadersEnabled: enabled });
    syncSteerHud();
    showBanner(`✨ WebGL2 Storm Shader & Particle Layer: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-max-particles')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    updateSteerConfig({ maxGpuParticles: val });
    if (activeSession?.webglPipeline) {
      activeSession.webglPipeline.setMaxGpuParticles(val);
    }
    syncSteerHud();
  });

  document.getElementById('steer-particle-trails')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ particleTrails: enabled });
    syncSteerHud();
    showBanner(`☄️ GPU Particle Velocity Trails: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-storm-intensity')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    updateSteerConfig({ stormIntensity: val });
    syncSteerHud();
  });

  document.getElementById('steer-storm-bloom')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ stormBloom: enabled });
    syncSteerHud();
    showBanner(`⚡ Multi-Pass Storm Bloom: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-soft-ao')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ softShadowsAO: enabled });
    syncSteerHud();
    showBanner(`🌑 Soft Contact Shadows & AO: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-screen-shake')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ screenShakeEnabled: enabled });
    syncSteerHud();
    showBanner(`💥 Screen-Shake & Hit-Stop Juice: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-floating-numbers')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ floatingNumbers: enabled });
    syncSteerHud();
    showBanner(`💎 Floating Damage & Shard Indicators: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  const cyclePlayerTowerPriority = () => {
    const world = activeSession.world;
    if (uiState.hoverTile) {
      const rec = getTileRecord(world, uiState.hoverTile.q, uiState.hoverTile.r);
      if (rec && rec.structureId && world.hasEntity(rec.structureId)) {
        const st = world.getComponent(rec.structureId, 'Structure');
        const att = world.getComponent(rec.structureId, 'Attack');
        if (st && att && st.owner === 'player') {
          const curIdx = TARGET_PRIORITY_MODES.indexOf(att.targetPriority || 'warden');
          const nextMode = TARGET_PRIORITY_MODES[(curIdx + 1) % TARGET_PRIORITY_MODES.length];
          activeSession.lockstep.issueCommand('SET_TARGET_PRIORITY', {
            entityId: rec.structureId,
            mode: nextMode,
          }, 'player');
          showBanner(`🎯 ${st.name} at (${uiState.hoverTile.q}, ${uiState.hoverTile.r}) Target Priority → ${nextMode.toUpperCase()}`);
          return;
        }
      }
    }
    const curGlobal = steerConfig.defaultTargetPriority || 'warden';
    const nextIdx = (TARGET_PRIORITY_MODES.indexOf(curGlobal) + 1) % TARGET_PRIORITY_MODES.length;
    const nextMode = TARGET_PRIORITY_MODES[nextIdx];
    updateSteerConfig({ defaultTargetPriority: nextMode });
    activeSession.lockstep.issueCommand('SET_TARGET_PRIORITY', {
      mode: nextMode,
    }, 'player');
    syncSteerHud();
    showBanner(`🎯 All Friendly Offensive Towers Target Priority → ${nextMode.toUpperCase()}`);
  };

  document.getElementById('btn-cycle-target-priority')?.addEventListener('click', cyclePlayerTowerPriority);

  document.getElementById('steer-stabilize')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    const lbl = document.getElementById('lbl-stabilize');
    if (lbl) lbl.textContent = v.toFixed(1);
    updateSteerConfig({ bridgeStabilizeSeconds: v });
    syncSteerHud();
  });

  document.getElementById('steer-decay')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    const lbl = document.getElementById('lbl-decay');
    if (lbl) lbl.textContent = v.toFixed(1);
    updateSteerConfig({ unconnectedBridgeDecaySeconds: v });
    syncSteerHud();
  });

  const ensureAudioUnlocked = () => {
    // Keep game music silent while the intro is on screen so it does not
    // start under the cinematic on the same click that begins playback.
    if (introPlayer && typeof introPlayer.isOpen === 'function' && introPlayer.isOpen()) return;
    if (!activeSession?.audioSystem) return;
    const ctx = activeSession.audioSystem.audioCtx;
    if (!ctx || ctx.state === 'suspended' || !activeSession.musicSystem?.audioCtx) {
      activeSession.audioSystem.unlock(activeSession.assetManager);
    }
  };
  window.addEventListener('pointerdown', ensureAudioUnlocked);
  window.addEventListener('keydown', ensureAudioUnlocked);

  document.getElementById('steer-audio')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ audioEnabled: enabled });
    if (activeSession?.audioSystem) {
      activeSession.audioSystem.setMuted(!enabled);
      if (enabled) activeSession.audioSystem.unlock(activeSession.assetManager);
    }
    syncSteerHud();
    showBanner(`🔊 Sampled OGG Audio: ${enabled ? 'UNMUTED' : 'MUTED'}`);
  });

  document.getElementById('steer-sfx-volume')?.addEventListener('input', (e) => {
    const v = Math.max(0, Math.min(1, Number(e.target.value)));
    updateSteerConfig({ sfxVolume: v });
    if (activeSession?.audioSystem) {
      activeSession.audioSystem.setSfxVolume(v);
      activeSession.audioSystem.unlock(activeSession.assetManager);
    }
    syncSteerHud();
  });

  document.getElementById('steer-music')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ musicEnabled: enabled });
    if (activeSession?.musicSystem) {
      activeSession.musicSystem.setMusicEnabled(enabled);
      if (enabled && activeSession.audioSystem) {
        activeSession.audioSystem.unlock(activeSession.assetManager);
      }
    }
    syncSteerHud();
    showBanner(`🎵 Adaptive Squall Music: ${enabled ? 'ENABLED' : 'MUTED'}`);
  });

  document.getElementById('steer-music-volume')?.addEventListener('input', (e) => {
    const v = Math.max(0, Math.min(1, Number(e.target.value)));
    updateSteerConfig({ musicVolume: v });
    if (activeSession?.musicSystem) {
      activeSession.musicSystem.setMusicVolume(v);
    }
    if (activeSession?.audioSystem) {
      activeSession.audioSystem.unlock(activeSession.assetManager);
    }
    syncSteerHud();
  });

  document.getElementById('steer-audio-bridge-stress')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ audioBridgeStress: enabled });
    syncSteerHud();
    showBanner(`🌉 Bridge Stress & Collapse Audio: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-audio-unit-layers')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ audioUnitLayers: enabled });
    syncSteerHud();
    showBanner(`⚔️ Unit Select / Hit / Death Audio: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-audio-idle-loops')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ audioIdleLoops: enabled });
    if (activeSession?.audioSystem) {
      activeSession.audioSystem.syncIdleLoops(activeSession.world);
    }
    syncSteerHud();
    showBanner(`🔁 Ambient Idle Loops (Generator/Barge/Hauler): ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('steer-audio-spatial')?.addEventListener('change', (e) => {
    const enabled = Boolean(e.target.checked);
    updateSteerConfig({ audioSpatial: enabled });
    syncSteerHud();
    showBanner(`🎧 Spatial Stereo Audio: ${enabled ? 'ENABLED' : 'DISABLED'}`);
  });

  document.getElementById('btn-save-checkpoint')?.addEventListener('click', () => {
    const snap = activeSession.snapshotManager.createSnapshot('user_checkpoint');
    showBanner(`💾 Saved Checkpoint @ Tick ${snap.tick} (Hash #${snap.checksum})`);
  });

  document.getElementById('btn-restore-checkpoint')?.addEventListener('click', () => {
    const target = activeSession.snapshotManager.resolveSnapshot('user_checkpoint')
      ? 'user_checkpoint'
      : 'latest';
    const res = activeSession.snapshotManager.restoreSnapshot(target);
    syncSteerHud();
    showBanner(`⏪ Restored Checkpoint @ Tick ${res.tick} (Hash #${res.checksum})`);
  });

  document.getElementById('btn-approve-gate')?.addEventListener('click', () => {
    const pill = document.getElementById('gate-status-pill');
    if (pill) {
      pill.textContent = `✅ GATE ${GATE_META.currentGate} APPROVED`;
      pill.style.background = 'rgba(16, 185, 129, 0.25)';
      pill.style.color = '#34d399';
      pill.style.borderColor = 'rgba(52, 211, 153, 0.5)';
    }
    showBanner(`✅ Gate ${GATE_META.currentGate} Approved! Reply "continue" in chat to advance to the next gate.`);
  });

  document.getElementById('btn-steer-rebuild')?.addEventListener('click', () => {
    const scenarioId = steerConfig.activeScenario || activeSession.scenarioSpec?.id || 'mission_1_stone_haven';
    switchScenario(scenarioId);
    syncSteerHud();
    const pill = document.getElementById('gate-status-pill');
    if (pill) {
      pill.textContent = `🧭 STEERED & REBUILT (${GATE_META.currentGate})`;
      pill.style.background = 'rgba(56, 189, 248, 0.22)';
      pill.style.color = '#38bdf8';
      pill.style.borderColor = 'rgba(56, 189, 248, 0.5)';
    }
    showBanner(`🧭 Rebuilt ${activeSession.scenarioSpec.title} with active Steer configuration!`);
  });

  // World Canvas Mouse Interaction
  worldCanvas?.addEventListener('mousemove', (e) => {
    if (uiState.isDragging) {
      renderer.camera.x += e.clientX - uiState.dragStartX;
      renderer.camera.y += e.clientY - uiState.dragStartY;
      uiState.dragStartX = e.clientX;
      uiState.dragStartY = e.clientY;
      return;
    }

    const rect = worldCanvas.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const tile = activeSession.grid.screenToGrid(localX, localY, 1, renderer.camera);
    uiState.hoverTile = tile;

    const coordsEl = document.getElementById('cursor-coords');
    if (coordsEl) coordsEl.textContent = `(${tile.q}, ${tile.r})`;

    const inspectorEl = document.getElementById('tile-inspector');
    if (inspectorEl) {
      const world = activeSession.world;
      const rec = getTileRecord(world, tile.q, tile.r);
      if (!rec) {
        inspectorEl.textContent = '☁️ Open sky — place a bridge here to cross the gap.';
      } else if (rec.ventId && world.hasEntity(rec.ventId)) {
        const g = world.getComponent(rec.ventId, 'AetherVent');
        inspectorEl.textContent = `💎 Aether Vent (${tile.q}, ${tile.r}) — ${Math.floor(g.crystals)} / ${g.maxCrystals} crystals.`;
      } else if (rec.structureId && world.hasEntity(rec.structureId)) {
        const st = world.getComponent(rec.structureId, 'Structure');
        const hp = world.getComponent(rec.structureId, 'Health');
        const ec = world.getComponent(rec.structureId, 'EnergyConsumer');
        const att = world.getComponent(rec.structureId, 'Attack');
        const pwrText = ec ? (ec.powered ? '⚡Powered' : '⚠️Unpowered') : '⚡Source/Haven';
        const prioText = att ? ` • 🎯Priority: ${(att.targetPriority || 'warden').toUpperCase()}` : '';
        inspectorEl.textContent = `🏰 ${st.name} [${st.owner.toUpperCase()}] — HP ${Math.round(hp.hp)}/${hp.maxHp} • ${pwrText}${prioText}`;
      } else if (rec.bridgeTileId && world.hasEntity(rec.bridgeTileId)) {
        const bt = world.getComponent(rec.bridgeTileId, 'BridgeTile');
        inspectorEl.textContent = `🌉 Bridge Segment (${bt.state.toUpperCase()}) — Connected Islands: [${bt.connectedIslandIds.join(', ') || 'None'}]`;
      } else if (rec.islandTileId && world.hasEntity(rec.islandTileId)) {
        const it = world.getComponent(rec.islandTileId, 'IslandTile');
        inspectorEl.textContent = `🏝️ ${it.islandName} (${it.terrainType}${it.isRim ? ', Rim Anchor' : ''})`;
      }
    }
  });

  worldCanvas?.addEventListener('mousedown', (e) => {
    if (e.button === 2 || e.button === 1 || e.shiftKey) {
      uiState.isDragging = true;
      uiState.dragStartX = e.clientX;
      uiState.dragStartY = e.clientY;
      return;
    }
    const rect = worldCanvas.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const tile = activeSession.grid.screenToGrid(localX, localY, 1, renderer.camera);

    // Horizon G10: emit unit:selected acknowledgment when clicking a tile with a friendly unit
    const clickWorld = activeSession.world;
    for (const uid of clickWorld.query(['Position', 'Warden'])) {
      const p = clickWorld.getComponent(uid, 'Position');
      const wd = clickWorld.getComponent(uid, 'Warden');
      if (p.q === tile.q && p.r === tile.r) {
        clickWorld.emit('unit:selected', { entityId: uid, unitType: 'warden', owner: wd.owner, q: p.q, r: p.r });
        break;
      }
    }
    for (const uid of clickWorld.query(['Position', 'ResourceGatherer'])) {
      const p = clickWorld.getComponent(uid, 'Position');
      const rg = clickWorld.getComponent(uid, 'ResourceGatherer');
      if (p.q === tile.q && p.r === tile.r) {
        clickWorld.emit('unit:selected', { entityId: uid, unitType: 'hauler', owner: rg.owner, q: p.q, r: p.r });
        break;
      }
    }
    for (const uid of clickWorld.query(['Position', 'AerialUnit'])) {
      const p = clickWorld.getComponent(uid, 'Position');
      const au = clickWorld.getComponent(uid, 'AerialUnit');
      if (activeSession.grid.distance(p.q, p.r, tile.q, tile.r) <= 1) {
        clickWorld.emit('unit:selected', { entityId: uid, unitType: au.unitType, owner: au.owner, q: p.q, r: p.r });
        break;
      }
    }

    if (uiState.activeTool === 'bridge') {
      const { result } = activeSession.lockstep.issueCommand('PLACE_BRIDGE', {
        q: tile.q,
        r: tile.r,
        rotationSteps: activeSession.bridgeSystem.rotationSteps,
      }, 'player');
      if (!result.ok) showBanner(`⚠️ ${result.reason}`);
    } else if (uiState.activeTool === 'warden') {
      const { result } = activeSession.lockstep.issueCommand('MOVE_WARDEN', { q: tile.q, r: tile.r }, 'player');
      if (!result.found) showBanner('⚠️ Destination unreachable without connecting bridges!');
    } else if (uiState.activeTool === 'aerial') {
      const playerAerials = activeSession.world.query(['AerialUnit']).filter(
        (id) => activeSession.world.getComponent(id, 'AerialUnit').owner === 'player'
      );
      if (playerAerials.length > 0) {
        for (const aid of playerAerials) {
          activeSession.aerialSystem.assignFlightTarget(activeSession.world, aid, tile.q, tile.r);
        }
        showBanner(`🦅 Directed ${playerAerials.length} Aerial Siege Unit(s) across Sky Void to (${tile.q}, ${tile.r})!`);
      } else {
        const spec = resolveAerialUnitSpec(steerConfig.defaultFaction);
        const { result } = activeSession.lockstep.issueCommand('SPAWN_AERIAL', {
          faction: steerConfig.defaultFaction,
          unitType: spec.id,
          targetQ: tile.q,
          targetR: tile.r,
        }, 'player');
        if (!result.ok) showBanner(`⚠️ ${result.reason}`);
      }
    } else if (uiState.activeTool === 'spell') {
      const spellId = resolveSpellId(steerConfig.defaultFaction);
      const ignoreCooldown = Boolean(uiState.allowCanvasRecast);
      uiState.allowCanvasRecast = false;
      const { result } = activeSession.lockstep.issueCommand('CAST_SPELL', {
        spellId,
        q: tile.q,
        r: tile.r,
        ignoreCooldown,
      }, 'player');
      if (!result.ok) showBanner(`⚠️ ${result.reason}`);
    } else if (uiState.activeTool === 'sculpt') {
      const res = activeSession.mapEditor.applyBrush(
        activeSession.world,
        tile.q,
        tile.r,
        uiState.sculptBrush,
        { owner: 'player', faction: steerConfig.defaultFaction }
      );
      if (res.ok) {
        showBanner(`🗺️ Sculpted (${tile.q}, ${tile.r}) [${uiState.sculptBrush.toUpperCase()}]`);
      } else {
        showBanner(`⚠️ ${res.reason}`);
      }
    } else {
      const { result } = activeSession.lockstep.issueCommand('BUILD_STRUCTURE', {
        q: tile.q,
        r: tile.r,
        structureType: uiState.activeTool,
        faction: steerConfig.defaultFaction,
      }, 'player');
      if (!result.ok) showBanner(`⚠️ ${result.reason}`);
    }
  });

  window.addEventListener('mouseup', () => {
    uiState.isDragging = false;
  });

  worldCanvas?.addEventListener('contextmenu', (e) => e.preventDefault());

  worldCanvas?.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    renderer.camera.zoom = Math.max(0.55, Math.min(1.85, renderer.camera.zoom * factor));
  }, { passive: false });

  // Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (introPlayer && typeof introPlayer.isOpen === 'function' && introPlayer.isOpen()) return;
    if (e.key === '1') setActiveTool('bridge');
    else if (e.key === '2') setActiveTool('generator');
    else if (e.key === '3') setActiveTool('workshop');
    else if (e.key === '4') setActiveTool('tower');
    else if (e.key === '5') setActiveTool('barricade');
    else if (e.key === '6') setActiveTool('altar');
    else if (e.key === '7') setActiveTool('outpost');
    else if (e.key === '8') {
      setActiveTool('aerial');
      const spec = resolveAerialUnitSpec(steerConfig.defaultFaction);
      const { result } = activeSession.lockstep.issueCommand('SPAWN_AERIAL', {
        faction: steerConfig.defaultFaction,
        unitType: spec.id,
      }, 'player');
      if (!result.ok) showBanner(`⚠️ ${result.reason}`);
    } else if (e.key.toLowerCase() === 'p') setActiveTool('warden');
    else if (e.key.toLowerCase() === 'f') setActiveTool('spell');
    else if (e.key.toLowerCase() === 'm') setActiveTool('sculpt');
    else if (e.key.toLowerCase() === 'r') {
      const step = activeSession.bridgeSystem.rotateActivePiece(1);
      const deg = activeSession.grid.topology === 'hex-isometric' ? step * 60 : step * 90;
      const lbl = document.getElementById('bridge-rot-label');
      if (lbl) lbl.textContent = `↻ ${deg}°`;
    } else if (e.key === 'Tab') {
      e.preventDefault();
      activeSession.bridgeSystem.cycleQueue();
    } else if (e.key.toLowerCase() === 't') {
      cyclePlayerTowerPriority();
    } else if (e.key.toLowerCase() === 'c') {
      activeSession.lockstep.issueCommand('CAPTURE_WARDEN', {}, 'player');
    } else if (e.key.toLowerCase() === 'o') {
      if (gameFlow?.screen === 'atlas') gameFlow.resumePlaying();
      else gameFlow?.openSquallAtlas();
    } else if (e.key.toLowerCase() === 'h') {
      document.getElementById('btn-declutter-hud')?.click();
    } else if (e.key === 'Escape') {
      if (gameFlow && gameFlow.screen !== 'playing') gameFlow.resumePlaying();
    } else if (e.key === ' ') {
      const pos = activeSession.world.getComponent(activeSession.playerWardenId, 'Position');
      if (pos) renderer.centerOnTile(pos.q, pos.r, 1);
    } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
      renderer.camera.x += 28;
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
      renderer.camera.x -= 28;
    } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
      renderer.camera.y += 24;
    } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
      renderer.camera.y -= 24;
    }
  });

  // Main requestAnimationFrame Loop (Design §3.1, §7.1)
  let lastTime = performance.now();
  const frame = (now) => {
    const frameDeltaMs = Math.max(0.1, now - lastTime);
    const dt = Math.min(0.1, frameDeltaMs / 1000);
    lastTime = now;

    const { world, bridgeSystem, progressionSystem, tutorialSystem, aspectSpellSystem, multiplayerAdapter, lockstep, telemetry } = activeSession;
    const modalBlockingSim = Boolean(
      gameFlow &&
      gameFlow.isSimulationPaused() &&
      ((gameFlow.screen === 'title' && titleModal && !titleModal.classList.contains('hidden')) ||
        (gameFlow.screen === 'atlas' && atlasModal && !atlasModal.classList.contains('hidden')))
    ) || Boolean(friendlyHud && friendlyHud.isHelpOpen());
    const tickStart = performance.now();
    if (!modalBlockingSim) {
      const hitStop = activeSession.combatSystem
        ? activeSession.combatSystem.getHitStopRemaining()
        : 0;
      if (hitStop > 0) {
        activeSession.combatSystem.advanceJuiceTimers(dt);
        world.tick(dt * 0.15);
      } else {
        world.tick(dt);
      }
    }
    const tickMs = performance.now() - tickStart;
    if (telemetry) {
      telemetry.recordFrame(world, frameDeltaMs, tickMs);
    }
    renderer.renderSky(world.elapsedTime);
    renderer.renderWorld(world, uiState);
    renderer.renderBridgeQueuePreview(bridgeSystem);
    renderer.renderMinimap(world);

    // Update top HUD metrics
    const crystalsEl = document.getElementById('hud-crystals');
    const playerShards = getAetherShards(world, 'player');
    if (crystalsEl) crystalsEl.textContent = String(playerShards);
    const musicStateEl = document.getElementById('hud-music-state');
    if (musicStateEl && activeSession.musicSystem) {
      musicStateEl.textContent = activeSession.musicSystem.currentState.toUpperCase();
    }

    const factionEl = document.getElementById('hud-faction');
    if (factionEl) {
      const f = FACTIONS[steerConfig.defaultFaction] || FACTIONS.stone;
      factionEl.textContent = steerConfig.defaultFaction.toUpperCase();
      factionEl.style.color = f.primaryColor;
    }

    const aerialBtn = document.getElementById('btn-spawn-aerial') || document.querySelector('[data-tool="aerial"]');
    if (aerialBtn) {
      const aSpec = resolveAerialUnitSpec(steerConfig.defaultFaction);
      const labelText = `🦅 ${aSpec.name}`;
      const costSpan = aerialBtn.querySelector('.tool-cost');
      const labelSpan = aerialBtn.querySelector('span:first-child');
      if (costSpan && labelSpan && labelSpan !== costSpan) {
        labelSpan.textContent = labelText;
        costSpan.textContent = `${aSpec.cost} 💎`;
      } else {
        aerialBtn.textContent = `${labelText} (${aSpec.cost}💎)`;
      }
    }

    if (aspectSpellSystem) {
      const spellBtn = document.getElementById('btn-cast-spell') || document.querySelector('[data-tool="spell"]');
      if (spellBtn) {
        const spellId = resolveSpellId(steerConfig.defaultFaction);
        const spec = ASPECT_SPELL_CATALOG[spellId];
        const cd = aspectSpellSystem.getCooldownRemaining('player', spellId);
        const labelText = cd > 0
          ? `✨ Spell · ${Math.ceil(cd)}s`
          : '✨ Spell';
        const costSpan = spellBtn.querySelector('.tool-cost');
        const labelSpan = spellBtn.querySelector('span:first-child');
        if (costSpan && labelSpan && labelSpan !== costSpan) {
          labelSpan.textContent = labelText;
          if (spec) costSpan.textContent = `${spec.cost} 💎`;
        } else {
          spellBtn.textContent = labelText;
        }
      }
    }

    if (friendlyHud) friendlyHud.updateAffordability(playerShards);

    if (multiplayerAdapter) {
      const roomPill = document.getElementById('room-sync-pill');
      if (roomPill) {
        const st = multiplayerAdapter.getStatus();
        roomPill.textContent = `🌐 Room Sync: ${st.roomCode || 'local'} (#${st.lastSyncedChecksum})`;
      }
    }

    const consumers = world.query(['EnergyConsumer']).filter((id) => {
      const c = world.getComponent(id, 'EnergyConsumer');
      return c.owner === 'player';
    });
    const poweredCount = consumers.filter((id) => world.getComponent(id, 'EnergyConsumer').powered).length;
    const energyEl = document.getElementById('hud-energy');
    if (energyEl) energyEl.textContent = `${poweredCount} / ${consumers.length}`;

    const haulerCount = world.query(['ResourceGatherer']).filter((id) => {
      const rg = world.getComponent(id, 'ResourceGatherer');
      return rg.owner === 'player' && !world.hasComponent(id, 'Warden');
    }).length;
    const haulersEl = document.getElementById('hud-haulers');
    if (haulersEl) haulersEl.textContent = String(haulerCount);

    const aerialCount = world.query(['AerialUnit']).filter((id) => {
      const au = world.getComponent(id, 'AerialUnit');
      return au.owner === 'player';
    }).length;
    const aerialEl = document.getElementById('hud-aerial');
    if (aerialEl) aerialEl.textContent = String(aerialCount);

    const prog = progressionSystem.getProgression(world, 'player');
    if (prog) {
      const sacEl = document.getElementById('hud-bindings');
      if (sacEl) sacEl.textContent = String(prog.bindings);
      const tierEl = document.getElementById('tech-tier-badge');
      if (tierEl) tierEl.textContent = `Tier ${prog.tier}`;
      const techListEl = document.getElementById('tech-list');
      if (techListEl) {
        techListEl.innerHTML = prog.unlockedTechs
          .map((t) => `<div style="margin-bottom:4px;"><strong style="color:#f8fafc;">• ${t.name}:</strong> ${t.description}</div>`)
          .join('');
      }
    }

    if (tutorialSystem) {
      const tut = tutorialSystem.getProgress();
      const tutBadge = document.getElementById('tutorial-progress-badge');
      if (tutBadge) {
        tutBadge.textContent = tut.allCompleted
          ? '🏅 All done'
          : `${tut.completedCount} of ${tut.totalSteps} done`;
      }
      const tutTitle = document.getElementById('tutorial-step-title');
      if (tutTitle && tut.currentStep) {
        tutTitle.textContent = tut.allCompleted
          ? 'You know the basics!'
          : tutorialCopy(tut.currentStep).title;
      }
      const tutInst = document.getElementById('tutorial-step-instruction');
      if (tutInst && tut.currentStep) {
        tutInst.textContent = tut.allCompleted
          ? 'Now stun the rival Warden, capture it (C) and bind it at your Altar. Open the campaign map (O) for more missions.'
          : tutorialCopy(tut.currentStep).instruction;
      }
      const tutPills = document.getElementById('tutorial-step-pills');
      if (tutPills) {
        tutPills.innerHTML = tut.steps
          .map((s) => {
            const isCurrent = tut.currentStep && tut.currentStep.id === s.id;
            const state = s.completed ? 'done' : (isCurrent ? 'current' : 'todo');
            const mark = s.completed ? '✓' : (isCurrent ? '▶' : '○');
            return `<span class="tut-pill ${state}" title="${tutorialCopy(s).title}">${mark}<span class="tp-text"> ${tutorialCopy(s).short}</span></span>`;
          })
          .join('');
      }
    }

    const logEl = document.getElementById('lockstep-log-preview');
    if (logEl) {
      const tail = lockstep.getCommandLog().slice(-5);
      if (tail.length > 0) {
        logEl.textContent = tail
          .map((c) => `[T${c.tick} #${c.seq}] ${c.owner}:${c.type}`)
          .join('\n');
      }
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const browserCampaignMap = new CampaignWorldMap({
    loadSaved: true,
    includeAct2: true,
  });
  const session = createDriftspireSession({ campaignMap: browserCampaignMap });
  window.driftspireSession = session;
  mountBrowserUI(session);
}

