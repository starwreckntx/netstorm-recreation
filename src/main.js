// NetStorm: Islands at War — Complete Browser Recreation Entry Point (Gates G0–G7)
// Wires the ECS World, Dual-Mode IsometricGrid, Seeded IslandGenerator,
// BridgeBuildingSystem, AStarPathfinder + NavigationSystem, ResourceGatheringSystem,
// EnergyManagementSystem, CombatSystem, PriestCaptureSystem, ProgressionSystem,
// WebAudioSystem, AssetManager + LockstepCommandManager, IsometricRenderer, and
// the live Gate & Steer Continuity HUD.

import { World } from './ecs/World.js';
import { IsometricGrid } from './grid/IsometricGrid.js';
import { steerConfig, GATE_META, updateSteerConfig } from './config/steerConfig.js';
import { FACTIONS } from './ecs/components.js';
import {
  IslandGenerator,
  StormGeyserSystem,
  getTileRecord,
} from './world/IslandGenerator.js';
import { BridgeBuildingSystem } from './systems/BridgeBuildingSystem.js';
import { AStarPathfinder, NavigationSystem } from './pathfinding/AStarPathfinder.js';
import {
  ResourceGatheringSystem,
  initEconomy,
  getStormCrystals,
  spawnHighPriest,
  spawnResourceGolem,
} from './systems/ResourceGatheringSystem.js';
import {
  EnergyManagementSystem,
  constructStructure,
} from './systems/EnergyManagementSystem.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { PriestCaptureSystem } from './systems/PriestCaptureSystem.js';
import { ProgressionSystem } from './systems/ProgressionSystem.js';
import { WebAudioSystem } from './audio/WebAudioSystem.js';
import { AssetManager, LockstepCommandManager } from './assets/AssetManager.js';
import { IsometricRenderer } from './render/IsometricRenderer.js';

export function createNetStormSession(options = {}) {
  const world = new World();
  const grid = new IsometricGrid();
  const assetManager = new AssetManager();
  assetManager.preloadEssential();

  const islandGenerator = new IslandGenerator(grid, { seed: options.seed ?? 1997 });
  const geyserSystem = new StormGeyserSystem();
  const bridgeSystem = new BridgeBuildingSystem(grid, { seed: options.seed ?? 2025 });
  const pathfinder = new AStarPathfinder(grid);
  const navigationSystem = new NavigationSystem(pathfinder);
  const resourceSystem = new ResourceGatheringSystem(grid, pathfinder);
  const energySystem = new EnergyManagementSystem(grid);
  const combatSystem = new CombatSystem(grid);
  const priestCaptureSystem = new PriestCaptureSystem(grid, pathfinder);
  const progressionSystem = new ProgressionSystem(grid, {
    aiEnabled: options.aiEnabled !== undefined ? options.aiEnabled : true,
  });
  const audioSystem = new WebAudioSystem();
  const lockstep = new LockstepCommandManager(world, grid);

  world.setResource('grid', grid);
  world.setResource('steer', steerConfig);
  world.setResource('assetManager', assetManager);

  // Register all ECS systems in deterministic priority order
  world.addSystem(geyserSystem, 10);
  world.addSystem(bridgeSystem, 15);
  world.addSystem(navigationSystem, 20);
  world.addSystem(resourceSystem, 25);
  world.addSystem(energySystem, 30);
  world.addSystem(combatSystem, 35);
  world.addSystem(priestCaptureSystem, 40);
  world.addSystem(progressionSystem, 45);
  world.addSystem(audioSystem, 50);

  // Generate Nimbus Archipelago & initial starting bases
  islandGenerator.generateArchipelago(world);
  initEconomy(world, {
    startingCrystals: steerConfig.startingStormCrystals,
    playerFaction: steerConfig.defaultFaction,
  });

  // Player Sanctuary starting setup on Island 1 (center -8, 3)
  const playerPriestId = spawnHighPriest(world, -8, 3, {
    owner: 'player',
    faction: steerConfig.defaultFaction,
  });
  const playerGolemId = spawnResourceGolem(world, -7, 3, { owner: 'player' });
  constructStructure(world, grid, -8, 2, 'altar', {
    owner: 'player',
    faction: steerConfig.defaultFaction,
    free: true,
  });
  constructStructure(world, grid, -6, 2, 'generator', {
    owner: 'player',
    faction: 'sun',
    free: true,
  });

  // Enemy Citadel starting setup on Island 4 (center 8, -3)
  const enemyPriestId = spawnHighPriest(world, 8, -3, {
    owner: 'enemy',
    faction: 'thunder',
  });
  spawnResourceGolem(world, 7, -3, { owner: 'enemy' });
  constructStructure(world, grid, 8, -2, 'altar', {
    owner: 'enemy',
    faction: 'thunder',
    free: true,
  });
  constructStructure(world, grid, 6, -2, 'generator', {
    owner: 'enemy',
    faction: 'sun',
    free: true,
  });
  constructStructure(world, grid, 5, -2, 'tower', {
    owner: 'enemy',
    faction: 'thunder',
    free: true,
  });

  return {
    world,
    grid,
    assetManager,
    bridgeSystem,
    pathfinder,
    navigationSystem,
    resourceSystem,
    energySystem,
    combatSystem,
    priestCaptureSystem,
    progressionSystem,
    audioSystem,
    lockstep,
    playerPriestId,
    playerGolemId,
    enemyPriestId,
    steerConfig,
    GATE_META,
    updateSteerConfig,
  };
}

function mountBrowserUI(session) {
  const {
    world,
    grid,
    bridgeSystem,
    progressionSystem,
    lockstep,
    playerPriestId,
  } = session;

  const skyCanvas = document.getElementById('sky-canvas');
  const worldCanvas = document.getElementById('world-canvas');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const bridgePreviewCanvas = document.getElementById('bridge-preview-canvas');

  const renderer = new IsometricRenderer(grid, {
    skyCanvas,
    worldCanvas,
    minimapCanvas,
    bridgePreviewCanvas,
  });

  const uiState = {
    activeTool: 'bridge',
    hoverTile: null,
    bridgeSystem,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
  };

  const handleResize = () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  };
  handleResize();
  window.addEventListener('resize', handleResize);
  renderer.centerOnTile(-4, 0, 1);

  const bannerEl = document.getElementById('event-banner');
  let bannerTimeout = null;
  const showBanner = (msg) => {
    if (!bannerEl) return;
    bannerEl.textContent = msg;
    bannerEl.classList.remove('hidden');
    if (bannerTimeout) clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(() => bannerEl.classList.add('hidden'), 3800);
  };

  world.on('priest:stunned', (p) => {
    showBanner(
      p.owner === 'enemy'
        ? '⚡ Enemy High Priest Stunned! Transport dispatched to capture for Altar Sacrifice!'
        : '⚠️ Your High Priest is Stunned! Defend them until they recover!'
    );
  });

  world.on('priest:sacrificed', (p) => {
    showBanner(`🏆 VICTORY! ${p.victorOwner.toUpperCase()} sacrificed the enemy High Priest at the Altar!`);
  });

  world.on('tech:unlocked', (p) => {
    showBanner(`📜 Technology Unlocked: ${p.tech.name} — ${p.tech.description}`);
  });

  // Tool Palette Selection
  const setActiveTool = (toolName) => {
    uiState.activeTool = toolName;
    const label = document.getElementById('active-tool-label');
    if (label) label.textContent = toolName.toUpperCase();
    document.querySelectorAll('#tool-palette .tool-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });
  };

  document.querySelectorAll('#tool-palette .tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTool(btn.dataset.tool));
  });

  document.getElementById('btn-rotate-bridge')?.addEventListener('click', () => {
    const step = bridgeSystem.rotateActivePiece(1);
    const deg = grid.topology === 'hex-isometric' ? step * 60 : step * 90;
    const lbl = document.getElementById('bridge-rot-label');
    if (lbl) lbl.textContent = `Rot: ${deg}°`;
  });

  document.getElementById('btn-reroll-bridge')?.addEventListener('click', () => {
    bridgeSystem.cycleQueue();
    const lbl = document.getElementById('bridge-rot-label');
    if (lbl) lbl.textContent = 'Rot: 0°';
  });

  document.getElementById('btn-center-camera')?.addEventListener('click', () => {
    const pos = world.getComponent(playerPriestId, 'Position');
    if (pos) renderer.centerOnTile(pos.q, pos.r, 1);
  });

  document.getElementById('btn-capture-priest')?.addEventListener('click', () => {
    const res = lockstep.issueCommand('CAPTURE_PRIEST', {}, 'player');
    showBanner(res.result.ok ? '⛓️ Transport dispatched to capture stunned Priest!' : res.result.reason);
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
    const cliBox = document.getElementById('steer-cli-preview');
    if (cliBox) {
      cliBox.textContent = `python3 scripts/gate.py steer --set gridTopology=${steerConfig.gridTopology} --set defaultFaction=${steerConfig.defaultFaction} --set bridgeStabilizeSeconds=${steerConfig.bridgeStabilizeSeconds}`;
    }
  };
  syncSteerHud();

  document.getElementById('steer-topology')?.addEventListener('change', (e) => {
    updateSteerConfig({ gridTopology: e.target.value });
    syncSteerHud();
    showBanner(`🧭 Steered Grid Topology → ${e.target.value}`);
  });

  document.getElementById('steer-faction')?.addEventListener('change', (e) => {
    updateSteerConfig({ defaultFaction: e.target.value });
    syncSteerHud();
    showBanner(`🧭 Steered Active Fury Faction → ${e.target.value.toUpperCase()}`);
  });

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

  document.getElementById('steer-audio')?.addEventListener('change', (e) => {
    updateSteerConfig({ audioEnabled: Boolean(e.target.checked) });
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

    const tile = grid.screenToGrid(e.clientX, e.clientY, 1, renderer.camera);
    uiState.hoverTile = tile;

    const coordsEl = document.getElementById('cursor-coords');
    if (coordsEl) coordsEl.textContent = `(${tile.q}, ${tile.r})`;

    const inspectorEl = document.getElementById('tile-inspector');
    if (inspectorEl) {
      const rec = getTileRecord(world, tile.q, tile.r);
      if (!rec) {
        inspectorEl.textContent = `Sky Void (${tile.q}, ${tile.r}) — Place a bridge segment connected to an island rim.`;
      } else if (rec.geyserId && world.hasEntity(rec.geyserId)) {
        const g = world.getComponent(rec.geyserId, 'StormGeyser');
        inspectorEl.textContent = `💎 Storm Geyser (${tile.q}, ${tile.r}) — ${Math.floor(g.crystals)} / ${g.maxCrystals} crystals.`;
      } else if (rec.structureId && world.hasEntity(rec.structureId)) {
        const st = world.getComponent(rec.structureId, 'Structure');
        const hp = world.getComponent(rec.structureId, 'Health');
        const ec = world.getComponent(rec.structureId, 'EnergyConsumer');
        const pwrText = ec ? (ec.powered ? '⚡Powered' : '⚠️Unpowered') : '⚡Source/Sanctuary';
        inspectorEl.textContent = `🏰 ${st.name} [${st.owner.toUpperCase()}] — HP ${Math.round(hp.hp)}/${hp.maxHp} • ${pwrText}`;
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
    const tile = grid.screenToGrid(e.clientX, e.clientY, 1, renderer.camera);
    if (uiState.activeTool === 'bridge') {
      const { result } = lockstep.issueCommand('PLACE_BRIDGE', {
        q: tile.q,
        r: tile.r,
        rotationSteps: bridgeSystem.rotationSteps,
      }, 'player');
      if (!result.ok) showBanner(`⚠️ ${result.reason}`);
    } else if (uiState.activeTool === 'priest') {
      const { result } = lockstep.issueCommand('MOVE_PRIEST', { q: tile.q, r: tile.r }, 'player');
      if (!result.found) showBanner('⚠️ Destination unreachable without connecting bridges!');
    } else {
      const { result } = lockstep.issueCommand('BUILD_STRUCTURE', {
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
    if (e.key === '1') setActiveTool('bridge');
    else if (e.key === '2') setActiveTool('generator');
    else if (e.key === '3') setActiveTool('workshop');
    else if (e.key === '4') setActiveTool('tower');
    else if (e.key === '5') setActiveTool('barricade');
    else if (e.key === '6') setActiveTool('altar');
    else if (e.key.toLowerCase() === 'p') setActiveTool('priest');
    else if (e.key.toLowerCase() === 'r') {
      const step = bridgeSystem.rotateActivePiece(1);
      const deg = grid.topology === 'hex-isometric' ? step * 60 : step * 90;
      const lbl = document.getElementById('bridge-rot-label');
      if (lbl) lbl.textContent = `Rot: ${deg}°`;
    } else if (e.key === 'Tab') {
      e.preventDefault();
      bridgeSystem.cycleQueue();
    } else if (e.key.toLowerCase() === 'c') {
      lockstep.issueCommand('CAPTURE_PRIEST', {}, 'player');
    } else if (e.key === ' ') {
      const pos = world.getComponent(playerPriestId, 'Position');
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

  // Main requestAnimationFrame Loop (Blueprint §3.1, §7.1)
  let lastTime = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    world.tick(dt);
    renderer.renderSky(world.elapsedTime);
    renderer.renderWorld(world, uiState);
    renderer.renderBridgeQueuePreview(bridgeSystem);
    renderer.renderMinimap(world);

    // Update top HUD metrics
    const crystalsEl = document.getElementById('hud-crystals');
    if (crystalsEl) crystalsEl.textContent = String(getStormCrystals(world, 'player'));

    const factionEl = document.getElementById('hud-faction');
    if (factionEl) {
      const f = FACTIONS[steerConfig.defaultFaction] || FACTIONS.sun;
      factionEl.textContent = steerConfig.defaultFaction.toUpperCase();
      factionEl.style.color = f.primaryColor;
    }

    const consumers = world.query(['EnergyConsumer']).filter((id) => {
      const c = world.getComponent(id, 'EnergyConsumer');
      return c.owner === 'player';
    });
    const poweredCount = consumers.filter((id) => world.getComponent(id, 'EnergyConsumer').powered).length;
    const energyEl = document.getElementById('hud-energy');
    if (energyEl) energyEl.textContent = `${poweredCount} / ${consumers.length}`;

    const golemCount = world.query(['ResourceGatherer']).filter((id) => {
      const rg = world.getComponent(id, 'ResourceGatherer');
      return rg.owner === 'player' && !world.hasComponent(id, 'Priest');
    }).length;
    const golemsEl = document.getElementById('hud-golems');
    if (golemsEl) golemsEl.textContent = String(golemCount);

    const prog = progressionSystem.getProgression(world, 'player');
    if (prog) {
      const sacEl = document.getElementById('hud-sacrifices');
      if (sacEl) sacEl.textContent = String(prog.sacrifices);
      const tierEl = document.getElementById('tech-tier-badge');
      if (tierEl) tierEl.textContent = `Tier ${prog.tier}`;
      const techListEl = document.getElementById('tech-list');
      if (techListEl) {
        techListEl.innerHTML = prog.unlockedTechs
          .map((t) => `<div style="margin-bottom:4px;"><strong style="color:#f8fafc;">• ${t.name}:</strong> ${t.description}</div>`)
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
  const session = createNetStormSession();
  window.netstormSession = session;
  mountBrowserUI(session);
}
