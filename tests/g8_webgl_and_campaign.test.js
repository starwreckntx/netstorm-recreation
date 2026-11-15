// Gate G8 Verification Suite: WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio
import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import {
  createOrthographicMatrix,
  STORM_VERTEX_SHADER_GLSL,
  STORM_FRAGMENT_SHADER_GLSL,
  PARTICLE_VERTEX_SHADER_GLSL,
  PARTICLE_FRAGMENT_SHADER_GLSL,
  WebGLStormPipeline,
} from '../src/render/WebGLStormPipeline.js';
import {
  CAMPAIGN_SCENARIOS,
  getScenarioSpec,
  listScenarios,
  evaluateScenarioObjectives,
} from '../src/world/CampaignScenarios.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { createNetStormSession } from '../src/main.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G8 ASSERTION FAILED] ${message}`);
  }
}

function runG8Tests() {
  // 1. Orthographic Projection Matrix & GLSL Shader Verification (Blueprint §3.2)
  const ortho = createOrthographicMatrix(0, 800, 480, 0, -100, 100);
  assert(ortho instanceof Float32Array && ortho.length === 16, 'Orthographic matrix must be a 16-element Float32Array');
  assert(Math.abs(ortho[0] - 2 / 800) < 1e-6, `Expected ortho[0] === 2/800, got ${ortho[0]}`);
  assert(Math.abs(ortho[5] - (-2 / 480)) < 1e-6, `Expected ortho[5] === -2/480, got ${ortho[5]}`);
  assert(Math.abs(ortho[12] - (-1)) < 1e-6, `Expected ortho[12] === -1, got ${ortho[12]}`);
  assert(Math.abs(ortho[13] - 1) < 1e-6, `Expected ortho[13] === 1, got ${ortho[13]}`);

  assert(
    STORM_VERTEX_SHADER_GLSL.includes('#version 300 es') &&
    STORM_FRAGMENT_SHADER_GLSL.includes('u_stormIntensity') &&
    PARTICLE_VERTEX_SHADER_GLSL.includes('u_orthoMatrix') &&
    PARTICLE_FRAGMENT_SHADER_GLSL.includes('gl_PointCoord'),
    'GLSL WebGL2 shader sources must include expected uniforms and attributes'
  );

  // 2. WebGLStormPipeline Particle Physics, Cap Enforcement, Event Triggers & Steer Toggle
  updateSteerConfig({ webglShadersEnabled: true });
  const grid = new IsometricGrid();
  const cappedPipeline = new WebGLStormPipeline(grid, { maxParticles: 24 });

  cappedPipeline.spawnParticleBurst(0, 0, 'sun', 10);
  cappedPipeline.spawnParticleBurst(1, -1, 'wind', 10);
  cappedPipeline.spawnParticleBurst(-1, 1, 'rain', 10);
  assert(
    cappedPipeline.getActiveParticles().length === 24,
    `Expected particle count to cap at maxParticles=24, got ${cappedPipeline.getActiveParticles().length}`
  );

  const bolt = cappedPipeline.triggerLightningBolt(-4, 2, 4, -2, '#c084fc');
  assert(bolt && cappedPipeline.getActiveLightningBolts().length === 1, 'Should spawn lightning bolt');

  // Verify world event hooks in a full session
  const sessionM1 = createNetStormSession({ seed: 1997, aiEnabled: false });
  const { world, webglPipeline } = sessionM1;

  world.emit('combat:fired', {
    attackerId: 1,
    targetId: 2,
    owner: 'player',
    faction: 'thunder',
    fromQ: -5,
    fromR: 2,
    toQ: -3,
    toR: 1,
  });
  world.tick(0.05);

  const statsAfterCombat = webglPipeline.getStats();
  assert(statsAfterCombat.activeParticles >= 10, `Expected >=10 particles after combat:fired, got ${statsAfterCombat.activeParticles}`);
  assert(statsAfterCombat.activeLightningBolts >= 1, 'Thunder combat:fired should trigger a lightning bolt');

  // Advance time past particle & bolt lifetimes and verify clean expiration
  for (let i = 0; i < 20; i += 1) {
    webglPipeline.update(world, 0.15);
  }
  assert(webglPipeline.getActiveLightningBolts().length === 0, 'Lightning bolts must expire after maxLife');

  // Verify webglShadersEnabled=false disables new spawns and clears active particles
  updateSteerConfig({ webglShadersEnabled: false });
  const spawnedWhenDisabled = webglPipeline.spawnParticleBurst(0, 0, 'sun', 12);
  assert(spawnedWhenDisabled === 0, 'spawnParticleBurst must return 0 when webglShadersEnabled is false');
  webglPipeline.update(world, 0.1);
  assert(webglPipeline.getActiveParticles().length === 0, 'Active particles must clear when webglShadersEnabled is false');
  updateSteerConfig({ webglShadersEnabled: true });

  // 3. Multi-Island Campaign Scenarios (Mission 1, Mission 2, Mission 3) & Objective Evaluation
  const allScenarios = listScenarios();
  assert(allScenarios.length === 3, `Expected 3 campaign scenarios, got ${allScenarios.length}`);

  const m2Session = createNetStormSession({
    scenarioId: 'mission_2_tempest_crossing',
    seed: 1997,
    aiEnabled: false,
  });
  const m2Islands = m2Session.world.getResource('islands');
  assert(m2Islands.size === 5, `Mission 2 should generate 5 islands, got ${m2Islands.size}`);
  assert(
    m2Session.world.getResource('economy').player.crystals === 950,
    'Mission 2 should start with 950 Storm Crystals'
  );

  const m3Session = createNetStormSession({
    scenarioId: 'mission_3_four_furies',
    seed: 1997,
    aiEnabled: false,
  });
  const m3Islands = m3Session.world.getResource('islands');
  assert(m3Islands.size === 6, `Mission 3 should generate 6 islands, got ${m3Islands.size}`);
  assert(
    m3Session.world.getResource('economy').player.crystals === 1150,
    'Mission 3 should start with 1150 Storm Crystals'
  );

  const objBefore = evaluateScenarioObjectives(m3Session.world, 'mission_3_four_furies');
  assert(objBefore.status === 'in_progress', `Expected initial status 'in_progress', got ${objBefore.status}`);

  // Simulate Altar Sacrifice victory in Mission 3 and verify objective completion
  m3Session.world.emit('priest:sacrificed', {
    priestId: m3Session.enemyPriestId,
    victorOwner: 'player',
  });
  m3Session.world.tick(0.05);

  const objAfter = m3Session.evaluateObjectives();
  assert(objAfter.status === 'victory', `Expected status 'victory' after sacrifice, got ${objAfter.status}`);
  assert(objAfter.playerSacrifices === 1, 'playerSacrifices must increment to 1');

  // Verify dynamic lightningOrigin UV update on triggerLightningBolt
  const boltUv = webglPipeline.triggerLightningBolt(-8, 3, 6, -2, '#facc15');
  assert(
    boltUv && (webglPipeline.lightningOrigin[0] !== 0.5 || webglPipeline.lightningOrigin[1] !== 0.5),
    `Expected lightningOrigin UV to update toward target screen coords, got [${webglPipeline.lightningOrigin.join(', ')}]`
  );

  // Verify rapid scenario switching + WebGL toggle while Transport is carrying a stunned Priest
  const edgeM1 = createNetStormSession({ scenarioId: 'mission_1_sun_sanctuary', seed: 1997, aiEnabled: false });
  edgeM1.combatSystem.applyDamage(edgeM1.world, edgeM1.enemyPriestId, 999, { owner: 'player', faction: 'thunder' });
  const golemComp = edgeM1.world.getComponent(edgeM1.playerGolemId, 'ResourceGatherer');
  golemComp.state = 'carrying_priest';
  golemComp.targetPriestId = edgeM1.enemyPriestId;
  updateSteerConfig({ webglShadersEnabled: false });
  edgeM1.world.tick(0.1);
  assert(edgeM1.webglPipeline.getActiveParticles().length === 0, 'Particles must remain 0 when shaders disabled during priest carry');
  updateSteerConfig({ webglShadersEnabled: true, activeScenario: 'mission_2_tempest_crossing' });
  const edgeM2 = createNetStormSession({ scenarioId: 'mission_2_tempest_crossing', seed: 1997, aiEnabled: false });
  edgeM2.world.tick(0.1);
  assert(edgeM2.scenarioSpec.id === 'mission_2_tempest_crossing', 'Should cleanly switch to Mission 2');

  // Verify graceful fallback for unknown scenario ID
  const fallbackSpec = getScenarioSpec('non_existent_scenario');
  assert(
    fallbackSpec.id === CAMPAIGN_SCENARIOS.mission_1_sun_sanctuary.id,
    'getScenarioSpec must fall back to mission_1_sun_sanctuary for unknown IDs'
  );

  updateSteerConfig({ ...DEFAULT_STEER_CONFIG });
  print('✓ G8 WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio tests passed.');
}

runG8Tests();
