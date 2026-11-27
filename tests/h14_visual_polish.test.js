// Horizon G14 Verification Suite — Visual Polish Pass (Island/Bridge Detail, Soft AO & 1440p 60 FPS Budget)
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H14`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { IsometricRenderer } from '../src/render/IsometricRenderer.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H14 ASSERTION FAILED] ${message}`);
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

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    softShadowsAO: true,
    webglShadersEnabled: true,
    stormBloom: true,
  });

  const session = createDriftspireSession({
    scenarioId: 'mission_3_four_aspects', // Largest 6-island scenario for 1440p stress test
    aiEnabled: false,
  });
  const { world, grid, bridgeSystem, assetManager } = session;

  // Place a bridge segment so both island & bridge material bevels are exercised
  bridgeSystem.placePiece(world, -4, 3, {
    piece: { id: 'pad_single', name: 'Keystone Link', cost: 12, offsets: [{ dq: 0, dr: 0 }] },
    owner: 'player',
    instantSolid: false,
  });

  const mockWorldCanvas = {
    width: 2560,
    height: 1440,
    getContext: () => createMock2DContext(),
  };
  const mockSkyCanvas = {
    width: 2560,
    height: 1440,
    getContext: () => createMock2DContext(),
  };

  const renderer = new IsometricRenderer(grid, {
    skyCanvas: mockSkyCanvas,
    worldCanvas: mockWorldCanvas,
    assetManager,
    webglPipeline: session.webglPipeline,
  });
  renderer.resize(2560, 1440);
  renderer.centerOnTile(0, 0, 1);

  // 1. Verify soft AO shadows and island/bridge material bevels execute when softShadowsAO=true
  renderer.renderSky(1.5);
  renderer.renderWorld(world, {});
  assert(
    renderer.renderStats.aoDraws > 10,
    `[${topology}] Soft Contact AO must render shadows under island rims & structures (aoDraws=${renderer.renderStats.aoDraws})`
  );
  assert(
    renderer.renderStats.bevelDraws > 30,
    `[${topology}] Material bevels must render across island & bridge tiles (bevelDraws=${renderer.renderStats.bevelDraws})`
  );

  // 2. Verify disabling steerConfig.softShadowsAO cleanly skips AO draws
  updateSteerConfig({ softShadowsAO: false });
  renderer.renderWorld(world, {});
  assert(
    renderer.renderStats.aoDraws === 0,
    `[${topology}] softShadowsAO=false must suppress AO draws (got ${renderer.renderStats.aoDraws})`
  );

  // 3. 1440p (2560x1440) 60 FPS performance budget check (avg tick + render < 16.67ms)
  updateSteerConfig({ softShadowsAO: true });
  const tStart = Date.now();
  const frames = 20;
  for (let f = 0; f < frames; f += 1) {
    world.tick(0.016);
    renderer.renderSky(f * 0.016);
    renderer.renderWorld(world, {});
  }
  const avgMs = (Date.now() - tStart) / frames;
  assert(
    avgMs < 16.67,
    `[${topology}] 1440p 6-island frame budget exceeded 60 FPS target (avg ${avgMs.toFixed(2)}ms/frame)`
  );
}

updateSteerConfig({
  gridTopology: DEFAULT_STEER_CONFIG.gridTopology,
  softShadowsAO: true,
});

if (typeof print === 'function') {
  print('✓ Horizon G14 (H14) Visual Polish Pass (Island/Bridge Bevels, Soft AO & 1440p 60 FPS Budget) tests passed.');
}
