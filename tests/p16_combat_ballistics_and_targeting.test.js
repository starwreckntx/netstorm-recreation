// Gate P16 Verification Suite — Combat Juice, Ballistic Arcs & Smart Targeting
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate P16`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { constructStructure } from '../src/systems/EnergyManagementSystem.js';
import { addAetherShards, spawnWarden } from '../src/systems/ResourceGatheringSystem.js';
import { spawnAerialUnit } from '../src/systems/AerialSiegeSystem.js';
import { CombatSystem, TARGET_PRIORITY_MODES } from '../src/systems/CombatSystem.js';
import { IsometricRenderer } from '../src/render/IsometricRenderer.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[P16 ASSERTION FAILED] ${message}`);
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

assert(
  TARGET_PRIORITY_MODES.length === 3 &&
    TARGET_PRIORITY_MODES[0] === 'warden' &&
    TARGET_PRIORITY_MODES[1] === 'closest' &&
    TARGET_PRIORITY_MODES[2] === 'aerial',
  'TARGET_PRIORITY_MODES must define warden, closest, aerial'
);

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'stone',
    screenShakeEnabled: true,
    floatingNumbers: true,
    defaultTargetPriority: 'warden',
  });

  // -------------------------------------------------------------------------
  // 1. Distinct Ballistic Trajectories Across All 4 Aspect Towers
  // -------------------------------------------------------------------------
  const session = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 3000,
  });
  const { world, grid, combatSystem, energySystem } = session;

  // Place two enemy barricades within range of player Generator (-6, 3) & test tower site (-7, 2)
  const tgtA = constructStructure(world, grid, -7, 3, 'barricade', { owner: 'enemy', faction: 'stone', free: true });
  const tgtB = constructStructure(world, grid, -8, 4, 'barricade', { owner: 'enemy', faction: 'stone', free: true });
  assert(tgtA.ok && tgtB.ok, `[${topology}] Enemy test targets should construct`);

  // 1A. Stone Mortar -> Parabolic `mortar_arc`
  const mortar = constructStructure(world, grid, -7, 2, 'tower', { owner: 'player', faction: 'stone', free: true });
  energySystem.update(world);
  combatSystem.update(world, 0.05);
  const mortarProj = combatSystem.getActiveProjectiles().find((p) => p.faction === 'stone');
  assert(mortarProj && mortarProj.trajectoryKind === 'mortar_arc', `[${topology}] Stone Mortar must spawn mortar_arc projectile`);
  const apex = CombatSystem.sampleProjectilePoint(mortarProj, 0.5);
  const launchPt = CombatSystem.sampleProjectilePoint(mortarProj, 0);
  const impactPt = CombatSystem.sampleProjectilePoint(mortarProj, 1);
  assert(
    apex.heightPx >= 34 && launchPt.heightPx === 0 && impactPt.heightPx === 0,
    `[${topology}] Stone Mortar arc must peak high at midpoint (apex=${apex.heightPx}px) and land at 0px`
  );
  world.destroyEntity(mortar.entityId);
  world.getResource('tileIndex').get('-7,2').structureId = null;
  combatSystem.activeProjectiles.length = 0;
  combatSystem.activeEffects.length = 0;

  // 1B. Gale Repeater -> Twin `multi_bolt_volley` with opposite lateral offsets
  const repeater = constructStructure(world, grid, -7, 2, 'tower', { owner: 'player', faction: 'wind', free: true });
  energySystem.update(world);
  combatSystem.update(world, 0.05);
  const windBolts = combatSystem.getActiveProjectiles().filter((p) => p.faction === 'wind');
  assert(
    windBolts.length === 2 && windBolts.every((b) => b.trajectoryKind === 'multi_bolt_volley'),
    `[${topology}] Gale Repeater must spawn 2 multi_bolt_volley projectiles (got ${windBolts.length})`
  );
  const sBolt0 = CombatSystem.sampleProjectilePoint(windBolts[0], 0.5);
  const sBolt1 = CombatSystem.sampleProjectilePoint(windBolts[1], 0.5);
  assert(
    sBolt0.lateralPx < 0 && sBolt1.lateralPx > 0 && sBolt0.heightPx <= 4,
    `[${topology}] Twin Gale Repeater bolts must have opposite lateral spread (${sBolt0.lateralPx} vs ${sBolt1.lateralPx}) and flat trajectory`
  );
  world.destroyEntity(repeater.entityId);
  world.getResource('tileIndex').get('-7,2').structureId = null;
  combatSystem.activeProjectiles.length = 0;
  combatSystem.activeEffects.length = 0;

  // 1C. Hailcaster -> `cryo_beam` trajectory + dual-core beam effect
  const hailcaster = constructStructure(world, grid, -7, 2, 'tower', { owner: 'player', faction: 'rain', free: true });
  energySystem.update(world);
  combatSystem.update(world, 0.05);
  const rainProj = combatSystem.getActiveProjectiles().find((p) => p.faction === 'rain');
  const cryoFx = combatSystem.getActiveEffects().find((f) => f.kind === 'cryo_beam');
  assert(
    rainProj && rainProj.trajectoryKind === 'cryo_beam' && cryoFx,
    `[${topology}] Hailcaster must emit cryo_beam projectile & beam effect`
  );
  world.destroyEntity(hailcaster.entityId);
  world.getResource('tileIndex').get('-7,2').structureId = null;
  combatSystem.activeProjectiles.length = 0;
  combatSystem.activeEffects.length = 0;

  // 1D. Arc Pylon -> `chain_arc` with multi-segment jagged polylines across primary & secondary hops
  const pylon = constructStructure(world, grid, -7, 2, 'tower', { owner: 'player', faction: 'thunder', free: true });
  energySystem.update(world);
  combatSystem.update(world, 0.05);
  const chainArcs = combatSystem.getActiveEffects().filter((f) => f.kind === 'chain_arc');
  assert(
    chainArcs.length >= 2 && chainArcs.every((a) => Array.isArray(a.segments) && a.segments.length >= 5),
    `[${topology}] Arc Pylon must spawn multi-segment jagged chain_arc effects for primary + jumped targets (got ${chainArcs.length})`
  );

  // -------------------------------------------------------------------------
  // 2. Smart Tower Target-Priority Modes (`warden` / `closest` / `aerial`) & Lockstep
  // -------------------------------------------------------------------------
  const prioSession = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 3000,
  });
  const pw = prioSession.world;
  const pg = prioSession.grid;

  // Build Wind Gale Repeater (range 5) at (-7, 2), powered by starter Generator at (-6, 3)
  const smartTower = constructStructure(pw, pg, -7, 2, 'tower', {
    owner: 'player',
    faction: 'wind',
    free: true,
  });
  assert(smartTower.ok, `[${topology}] Smart targeting tower constructed`);
  prioSession.energySystem.update(pw);

  // Spawn 3 simultaneous enemy targets at distinct distances within range 5 of (-7, 2):
  //   - Closest structure at (-7, 3) -> distance 1
  //   - Aerial unit at (-6, 4) -> distance 2 or 3
  //   - Enemy Warden at (-5, 4) -> distance 3 or 4
  const closeStruct = constructStructure(pw, pg, -7, 3, 'barricade', {
    owner: 'enemy',
    faction: 'stone',
    free: true,
  });
  const midAerial = spawnAerialUnit(pw, pg, 'enemy', 'thunder', 'ion_kite', {
    q: -6,
    r: 4,
    ignoreLaunchPad: true,
    free: true,
  });
  const farWardenId = spawnWarden(pw, -5, 4, {
    owner: 'enemy',
    faction: 'thunder',
    maxHp: 500,
  });
  const tPos = pw.getComponent(smartTower.entityId, 'Position');
  const tAtt = pw.getComponent(smartTower.entityId, 'Attack');

  // Edge cases: invalid priority mode, non-existent entity, or hijacking an enemy tower via Lockstep
  assert(!prioSession.combatSystem.setTowerTargetPriority(pw, smartTower.entityId, 'random_mode').ok, 'Invalid priority mode must fail');
  assert(!prioSession.combatSystem.setTowerTargetPriority(pw, 999999, 'closest').ok, 'Non-existent entity must fail');
  const enemyTestTower = constructStructure(pw, pg, 5, -1, 'tower', { owner: 'enemy', faction: 'thunder', free: true });
  if (enemyTestTower.ok) {
    const hijackAttempt = prioSession.lockstep.issueCommand('SET_TARGET_PRIORITY', {
      entityId: enemyTestTower.entityId,
      mode: 'aerial',
    }, 'player');
    assert(!hijackAttempt.result.ok, `[${topology}] Lockstep SET_TARGET_PRIORITY must reject cross-owner tower tampering`);
    pw.destroyEntity(enemyTestTower.entityId);
    pw.getResource('tileIndex').get('5,-1').structureId = null;
  }

  // Mode A: 'warden' (default) -> picks farWardenId
  assert(tAtt.targetPriority === 'warden', `[${topology}] Default tower priority must be 'warden'`);
  const pickedWarden = prioSession.combatSystem.findTargetInRange(pw, smartTower.entityId, tPos, tAtt);
  assert(pickedWarden === farWardenId, `[${topology}] 'warden' mode must prioritize Enemy Warden (got ${pickedWarden} vs ${farWardenId})`);

  // Mode B: Lockstep SET_TARGET_PRIORITY -> 'closest' -> picks closeStruct (distance 1)
  const setClose = prioSession.lockstep.issueCommand('SET_TARGET_PRIORITY', {
    entityId: smartTower.entityId,
    mode: 'closest',
  }, 'player');
  assert(setClose.result.ok && tAtt.targetPriority === 'closest', `[${topology}] Lockstep should switch tower to 'closest'`);
  const pickedClosest = prioSession.combatSystem.findTargetInRange(pw, smartTower.entityId, tPos, tAtt);
  assert(
    pickedClosest === closeStruct.entityId,
    `[${topology}] 'closest' mode must prioritize distance-1 enemy structure (got ${pickedClosest} vs ${closeStruct.entityId})`
  );

  // Mode C: Cycle priority ('closest' -> 'aerial') -> picks midAerial
  const cycled = prioSession.combatSystem.cycleTowerTargetPriority(pw, smartTower.entityId);
  assert(cycled.ok && cycled.targetPriority === 'aerial', `[${topology}] cycleTowerTargetPriority should advance to 'aerial'`);
  const pickedAerial = prioSession.combatSystem.findTargetInRange(pw, smartTower.entityId, tPos, tAtt);
  assert(
    pickedAerial === midAerial.entityId,
    `[${topology}] 'aerial' mode must prioritize Enemy Aerial Siege Unit (got ${pickedAerial} vs ${midAerial.entityId})`
  );

  // -------------------------------------------------------------------------
  // 3. Floating Indicators, Screen-Shake, Hit-Stop & Renderer Camera Restoration
  // -------------------------------------------------------------------------
  // Apply shield to closeStruct so shield-absorbed floating indicator is also tested
  pw.getComponent(closeStruct.entityId, 'Health').shield = 25;
  prioSession.combatSystem.applyDamage(pw, closeStruct.entityId, 18, { owner: 'player', faction: 'stone' });
  addAetherShards(pw, 'player', 65);
  // Stun farWardenId to trigger STUNNED! indicator + screen shake + hit-stop
  prioSession.combatSystem.applyDamage(pw, farWardenId, 9999, { owner: 'player', faction: 'thunder' });

  const indicators = prioSession.combatSystem.getFloatingIndicators();
  assert(
    indicators.some((i) => i.kind === 'damage' && i.absorbedByShield) &&
      indicators.some((i) => i.kind === 'shard' && i.text.includes('+65')) &&
      indicators.some((i) => i.kind === 'status' && i.text.includes('STUNNED')),
    `[${topology}] Floating indicators must capture shield-absorbed damage, +shard deposits, and STUNNED status`
  );

  const shakeActive = prioSession.combatSystem.getScreenShake();
  assert(
    shakeActive.trauma > 0 && prioSession.combatSystem.getHitStopRemaining() > 0,
    `[${topology}] Warden stun must trigger positive screenShake trauma and hitStopTimer`
  );

  // Fire a projectile and render world to verify renderer draws projectiles + indicators and restores camera
  tAtt.timer = 0;
  prioSession.combatSystem.update(pw, 0.01);
  const mockCanvas = { width: 1280, height: 720, getContext: () => createMock2DContext() };
  const renderer = new IsometricRenderer(pg, {
    skyCanvas: mockCanvas,
    worldCanvas: mockCanvas,
    assetManager: prioSession.assetManager,
    webglPipeline: prioSession.webglPipeline,
  });
  renderer.centerOnTile(-7, 2, 1);
  const savedCamX = renderer.camera.x;
  const savedCamY = renderer.camera.y;
  renderer.renderWorld(pw, {});

  assert(
    renderer.renderStats.projectileDraws >= 1 && renderer.renderStats.indicatorDraws >= 3,
    `[${topology}] IsometricRenderer must draw active ballistic projectiles (${renderer.renderStats.projectileDraws}) and floating indicators (${renderer.renderStats.indicatorDraws})`
  );
  assert(
    renderer.camera.x === savedCamX && renderer.camera.y === savedCamY,
    `[${topology}] Screen-shake render pass must restore persistent camera coordinates after drawing`
  );

  // Verify disabling screenShakeEnabled & floatingNumbers via Steer suppresses both cleanly
  updateSteerConfig({ screenShakeEnabled: false, floatingNumbers: false });
  prioSession.combatSystem.update(pw, 0.05);
  assert(
    prioSession.combatSystem.getScreenShake().trauma === 0 &&
      prioSession.combatSystem.getHitStopRemaining() === 0 &&
      prioSession.combatSystem.getFloatingIndicators().length === 0,
    `[${topology}] Disabling screenShakeEnabled & floatingNumbers must clear trauma, hitStopTimer, and indicators`
  );
}

updateSteerConfig({ ...DEFAULT_STEER_CONFIG });

if (typeof print === 'function') {
  print('✓ P16 Combat Juice, Ballistic Arcs & Smart Targeting tests passed.');
}
