// Horizon G12 Verification Suite — WebGL Particle Upgrade (Transform Feedback 10k-50k GPU Particles)
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate H12`.

import { updateSteerConfig, DEFAULT_STEER_CONFIG } from '../src/config/steerConfig.js';
import { IsometricGrid } from '../src/grid/IsometricGrid.js';
import { World } from '../src/ecs/World.js';
import {
  WebGLStormPipeline,
  PARTICLE_TF_UPDATE_VERTEX_SHADER_GLSL,
  PARTICLE_VERTEX_SHADER_GLSL,
  PARTICLE_FRAGMENT_SHADER_GLSL,
  TF_VARYINGS,
  MIN_GPU_PARTICLES,
  MAX_GPU_PARTICLES,
} from '../src/render/WebGLStormPipeline.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[H12 ASSERTION FAILED] ${message}`);
  }
}

// 1. Validate GLSL ES 3.00 Transform Feedback shaders & 10k-50k limits
assert(MIN_GPU_PARTICLES === 10000 && MAX_GPU_PARTICLES === 50000, 'GPU particle bounds must span 10k to 50k');
assert(TF_VARYINGS.length === 5, 'Transform Feedback must capture 5 interleaved varyings');
for (const v of TF_VARYINGS) {
  assert(
    PARTICLE_TF_UPDATE_VERTEX_SHADER_GLSL.includes(v),
    `TF update vertex shader must output varying "${v}"`
  );
}
assert(
  PARTICLE_FRAGMENT_SHADER_GLSL.includes('v_trails'),
  'Particle fragment shader must support optional velocity trails'
);
assert(
  PARTICLE_VERTEX_SHADER_GLSL.includes('u_trailsEnabled'),
  'Particle vertex shader must expose u_trailsEnabled uniform'
);

// 2. Mock WebGL2 Context with full Transform Feedback ping-pong instrumentation
function createMockWebGL2Context() {
  const log = {
    varyingsRegistered: null,
    beginTfCalls: 0,
    endTfCalls: 0,
    rasterizerDiscardEnabled: 0,
    rasterizerDiscardDisabled: 0,
    subDataUploads: 0,
    maxDrawPointsCount: 0,
  };
  let nextId = 1;
  const gl = {
    VERTEX_SHADER: 35633,
    FRAGMENT_SHADER: 35632,
    COMPILE_STATUS: 35713,
    LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962,
    TRANSFORM_FEEDBACK: 36386,
    TRANSFORM_FEEDBACK_BUFFER: 35982,
    INTERLEAVED_ATTRIBS: 35980,
    STATIC_DRAW: 35044,
    DYNAMIC_DRAW: 35048,
    DYNAMIC_COPY: 35050,
    FLOAT: 5126,
    BLEND: 3042,
    SRC_ALPHA: 770,
    ONE: 1,
    COLOR_BUFFER_BIT: 16384,
    TRIANGLE_STRIP: 5,
    POINTS: 0,
    RASTERIZER_DISCARD: 35977,
    createShader: () => ({ id: nextId++ }),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => {},
    createProgram: () => ({ id: nextId++ }),
    attachShader: () => {},
    transformFeedbackVaryings: (_prog, varyings, mode) => {
      log.varyingsRegistered = { varyings: varyings.slice(), mode };
    },
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => {},
    createVertexArray: () => ({ id: nextId++ }),
    bindVertexArray: () => {},
    deleteVertexArray: () => {},
    createBuffer: () => ({ id: nextId++ }),
    bindBuffer: () => {},
    bufferData: () => {},
    bufferSubData: () => {
      log.subDataUploads += 1;
    },
    deleteBuffer: () => {},
    createTransformFeedback: () => ({ id: nextId++ }),
    bindTransformFeedback: () => {},
    bindBufferBase: () => {},
    deleteTransformFeedback: () => {},
    getAttribLocation: () => 0,
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    getUniformLocation: () => ({ id: nextId++ }),
    useProgram: () => {},
    uniform1f: () => {},
    uniform2f: () => {},
    uniform3f: () => {},
    uniformMatrix4fv: () => {},
    enable: (cap) => {
      if (cap === gl.RASTERIZER_DISCARD) log.rasterizerDiscardEnabled += 1;
    },
    disable: (cap) => {
      if (cap === gl.RASTERIZER_DISCARD) log.rasterizerDiscardDisabled += 1;
    },
    blendFunc: () => {},
    clearColor: () => {},
    clear: () => {},
    viewport: () => {},
    beginTransformFeedback: () => {
      log.beginTfCalls += 1;
    },
    endTransformFeedback: () => {
      log.endTfCalls += 1;
    },
    drawArrays: (mode, _first, count) => {
      if (mode === gl.POINTS && count > log.maxDrawPointsCount) {
        log.maxDrawPointsCount = count;
      }
    },
  };
  return { gl, log };
}

updateSteerConfig({
  webglShadersEnabled: true,
  maxGpuParticles: 30000,
  particleTrails: true,
});

const { gl, log } = createMockWebGL2Context();
const mockCanvas = {
  width: 1280,
  height: 720,
  getContext(kind) {
    return kind === 'webgl2' ? gl : null;
  },
};

const grid = new IsometricGrid();
const world = new World();
const pipeline = new WebGLStormPipeline(grid, { canvas: mockCanvas, maxGpuParticles: 30000 });
pipeline.init(world);

assert(pipeline.tfEnabled === true, 'WebGL2 context with Transform Feedback must enable tfEnabled');
assert(pipeline.backend === 'webgl2-transform-feedback', `Expected webgl2-transform-feedback backend, got ${pipeline.backend}`);
assert(pipeline.maxGpuParticles === 30000, `Expected maxGpuParticles === 30000, got ${pipeline.maxGpuParticles}`);
assert(
  log.varyingsRegistered && log.varyingsRegistered.varyings.length === 5,
  'transformFeedbackVaryings must register all 5 interleaved particle varyings'
);

// 3. Spawn a 15,000-particle multi-Aspect burst on GPU and verify Transform Feedback ping-pong execution
const s1 = pipeline.spawnParticleBurst(0, 0, 'stone', 4000);
const s2 = pipeline.spawnParticleBurst(2, -1, 'wind', 4000);
const s3 = pipeline.spawnParticleBurst(-2, 1, 'rain', 4000);
const s4 = pipeline.spawnParticleBurst(3, 2, 'thunder', 3000);
assert(s1 + s2 + s3 + s4 === 15000, 'Should accept 15,000-particle burst across all 4 Aspects');

// Render 2 frames to verify ping-pong swaps 0 -> 1 -> 0
assert(pipeline.tfReadIndex === 0, 'Initial tfReadIndex must be 0');
pipeline.update(world, 0.016);
pipeline.render(world, { x: 640, y: 360, zoom: 1.0 });
assert(pipeline.tfReadIndex === 1, 'First TF render pass must swap tfReadIndex to 1');
assert(pipeline.gpuParticleCount === 15000, `Expected 15000 GPU particles, got ${pipeline.gpuParticleCount}`);

pipeline.update(world, 0.016);
pipeline.render(world, { x: 640, y: 360, zoom: 1.0 });
assert(pipeline.tfReadIndex === 0, 'Second TF render pass must swap tfReadIndex back to 0');
assert(
  log.beginTfCalls === 2 &&
    log.endTfCalls === 2 &&
    log.rasterizerDiscardEnabled === 2 &&
    log.rasterizerDiscardDisabled === 2,
  `Transform Feedback must run RASTERIZER_DISCARD simulation pass on each frame (begin=${log.beginTfCalls}, end=${log.endTfCalls})`
);
assert(
  log.maxDrawPointsCount === 15000,
  `GPU drawArrays(POINTS) must render all 15,000 particles in one call (got ${log.maxDrawPointsCount})`
);

// 4. Steer resize to 50,000 particles
pipeline.setMaxGpuParticles(50000);
assert(pipeline.maxGpuParticles === 50000, 'Should support raising GPU particle cap up to 50,000');

// 5. Verify Canvas2D fallback remains fully intact when WebGL2 is unavailable
let arcDraws = 0;
const mock2dCanvas = {
  width: 800,
  height: 480,
  getContext(kind) {
    if (kind === '2d') {
      return {
        save() {},
        restore() {},
        clearRect() {},
        beginPath() {},
        arc() { arcDraws += 1; },
        fill() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
      };
    }
    return null;
  },
};
const fallbackPipe = new WebGLStormPipeline(grid, { canvas: mock2dCanvas });
assert(fallbackPipe.backend === 'canvas2d-shader-fallback' && !fallbackPipe.tfEnabled, '2D canvas must fall back cleanly');
fallbackPipe.spawnParticleBurst(0, 0, 'wind', 12);
fallbackPipe.render(world, { x: 400, y: 240, zoom: 1.0 });
assert(arcDraws >= 12, `Canvas2D fallback must draw active particles (drew ${arcDraws})`);

updateSteerConfig({
  webglShadersEnabled: DEFAULT_STEER_CONFIG.webglShadersEnabled,
  maxGpuParticles: DEFAULT_STEER_CONFIG.maxGpuParticles ?? 20000,
  particleTrails: true,
});

if (typeof print === 'function') {
  print('✓ Horizon G12 (H12) WebGL Particle Upgrade (Transform Feedback 10k-50k GPU Particles) tests passed.');
}
