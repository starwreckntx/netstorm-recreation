// Horizon G13 Verification Suite — Storm & Lightning Fidelity (Multi-Pass Shader, Segmented Bolts & Storm Audio)
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H13`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import {
  WebGLStormPipeline,
  STORM_FRAGMENT_SHADER_GLSL,
  STORM_BLOOM_FRAGMENT_SHADER_GLSL,
} from '../src/render/WebGLStormPipeline.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H13 ASSERTION FAILED] ${message}`);
  }
}

// 1. Validate multi-pass storm & bloom GLSL ES 3.00 shaders
assert(
  STORM_FRAGMENT_SHADER_GLSL.includes('u_residualGlow') && STORM_FRAGMENT_SHADER_GLSL.includes('u_stormIntensity'),
  'Storm fragment shader must drive glow/flash/residualGlow via steerConfig.stormIntensity'
);
assert(
  STORM_BLOOM_FRAGMENT_SHADER_GLSL.includes('u_bloomStrength') && STORM_BLOOM_FRAGMENT_SHADER_GLSL.includes('u_residualGlow'),
  'Storm bloom post-pass shader must expose u_bloomStrength and u_residualGlow'
);

// 2. Verify multi-pass execution (Pass 1 glow/flash + Pass 2 optional bloom) on mock WebGL2 context
let quadDrawCalls = 0;
let nextId = 1;
const mockGl = {
  VERTEX_SHADER: 35633,
  FRAGMENT_SHADER: 35632,
  COMPILE_STATUS: 35713,
  LINK_STATUS: 35714,
  ARRAY_BUFFER: 34962,
  STATIC_DRAW: 35044,
  DYNAMIC_DRAW: 35048,
  FLOAT: 5126,
  BLEND: 3042,
  SRC_ALPHA: 770,
  ONE: 1,
  COLOR_BUFFER_BIT: 16384,
  TRIANGLE_STRIP: 5,
  createShader: () => ({ id: nextId++ }),
  shaderSource: () => {},
  compileShader: () => {},
  getShaderParameter: () => true,
  deleteShader: () => {},
  createProgram: () => ({ id: nextId++ }),
  attachShader: () => {},
  linkProgram: () => {},
  getProgramParameter: () => true,
  deleteProgram: () => {},
  createVertexArray: () => ({ id: nextId++ }),
  bindVertexArray: () => {},
  createBuffer: () => ({ id: nextId++ }),
  bindBuffer: () => {},
  bufferData: () => {},
  getAttribLocation: () => 0,
  enableVertexAttribArray: () => {},
  vertexAttribPointer: () => {},
  getUniformLocation: () => ({ id: nextId++ }),
  useProgram: () => {},
  uniform1f: () => {},
  uniform2f: () => {},
  uniform3f: () => {},
  uniformMatrix4fv: () => {},
  enable: () => {},
  blendFunc: () => {},
  clearColor: () => {},
  clear: () => {},
  viewport: () => {},
  drawArrays: (mode) => {
    if (mode === mockGl.TRIANGLE_STRIP) quadDrawCalls += 1;
  },
};

const session = createDriftspireSession({ seed: 1997, aiEnabled: false });
const { world, grid, weatherSystem, audioSystem } = session;

const mockCanvas = {
  width: 1280,
  height: 720,
  getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
};

updateSteerConfig({
  webglShadersEnabled: true,
  stormIntensity: 1.6,
  stormBloom: true,
  audioEnabled: true,
  sfxVolume: 0.9,
});

const pipe = new WebGLStormPipeline(grid, { canvas: mockCanvas });
pipe.init(world);

// 3. Trigger high-fidelity segmented lightning bolt with branches & residual afterglow
const bolt = pipe.triggerLightningBolt(-3, -2, 3, 2, '#00e5ff');
assert(bolt && bolt.segments.length >= 13, `Expected >= 13 lightning vertices (12+ segments), got ${bolt?.segments?.length}`);
assert(Array.isArray(bolt.branches) && bolt.branches.length >= 2, 'Lightning bolt must include >= 2 secondary fork branches');
assert(bolt.residualDuration >= 0.4, 'Lightning bolt must have residual afterglow duration');
assert(pipe.residualGlow > 0.5, `Residual glow must spike on bolt strike (got ${pipe.residualGlow})`);

// Render with stormBloom=true -> 2 fullscreen storm passes (glow/flash + bloom)
quadDrawCalls = 0;
pipe.render(world, { x: 640, y: 360, zoom: 1.0 });
assert(pipe.stormPassCount === 2 && quadDrawCalls === 2, `Expected 2 storm passes with bloom enabled, got ${pipe.stormPassCount} (${quadDrawCalls} draws)`);

// Render with stormBloom=false -> 1 fullscreen storm pass
updateSteerConfig({ stormBloom: false });
quadDrawCalls = 0;
pipe.render(world, { x: 640, y: 360, zoom: 1.0 });
assert(pipe.stormPassCount === 1 && quadDrawCalls === 1, `Expected 1 storm pass with bloom disabled, got ${pipe.stormPassCount}`);

// Verify bolt persists into residual afterglow phase after main core expires (life > maxLife=0.28)
for (let i = 0; i < 4; i += 1) pipe.update(world, 0.1);
assert(pipe.getActiveLightningBolts().length === 1, 'Lightning bolt must remain active during residual glow tail');
for (let i = 0; i < 6; i += 1) pipe.update(world, 0.1);
assert(pipe.getActiveLightningBolts().length === 0, 'Lightning bolt must expire cleanly after residual glow finishes');

// 4. Verify audible + visual dominance on Squall Bolt & Sky Funnel weather hazards
weatherSystem.spawnHazard(world, 'squall_bolt', 2, -1);
weatherSystem.spawnHazard(world, 'sky_funnel', -2, 1);

const playedSamples = audioSystem.getPlayedCues().map((c) => c.sampleAssetId);
assert(playedSamples.includes('sfx:squall_thunder'), 'Squall Bolt must trigger sfx:squall_thunder OGG thunderclap');
assert(playedSamples.includes('sfx:squall_funnel_wind'), 'Sky Funnel must trigger sfx:squall_funnel_wind OGG gust');

// Restore defaults
updateSteerConfig({
  webglShadersEnabled: DEFAULT_STEER_CONFIG.webglShadersEnabled,
  stormIntensity: DEFAULT_STEER_CONFIG.stormIntensity ?? 1.0,
  stormBloom: true,
  audioEnabled: DEFAULT_STEER_CONFIG.audioEnabled,
  sfxVolume: DEFAULT_STEER_CONFIG.sfxVolume ?? 0.75,
});

if (typeof print === 'function') {
  print('✓ Horizon G13 (H13) Storm & Lightning Fidelity (Multi-Pass Shader, Segmented Bolts & Storm Audio) tests passed.');
}
