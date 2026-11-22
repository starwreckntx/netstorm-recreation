// WebGL2 / WebGL Orthographic Shader & Transform Feedback GPU Particle Pipeline — Design §3.2, §7.2, Horizon G12
// Implements:
//  - Hardware-accelerated GPU storm glow & lightning shaders
//  - WebGL2 Transform Feedback ping-pong GPU particle simulation (10k–50k particles)
//    with per-Aspect physics forces (Stone, Wind, Rain, Thunder), lifetime decay & optional trails
//  - Graceful Canvas2D & headless fallback for deterministic JSC testing

import { FACTIONS } from '../ecs/components.js';
import { steerConfig } from '../config/steerConfig.js';

export const MIN_GPU_PARTICLES = 10000;
export const MAX_GPU_PARTICLES = 50000;
export const DEFAULT_GPU_PARTICLES = 20000;
export const TF_FLOATS_PER_PARTICLE = 10; // pos(2), vel(2), life(2), color(3), meta(1)
export const TF_VARYINGS = ['v_pos', 'v_vel', 'v_life', 'v_color', 'v_meta'];

export const FACTION_FORCE_IDS = {
  stone: 0,
  wind: 1,
  rain: 2,
  thunder: 3,
};

export const STORM_VERTEX_SHADER_GLSL = `#version 300 es
precision highp float;
in vec2 a_position;
in vec2 a_uv;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const STORM_FRAGMENT_SHADER_GLSL = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform float u_time;
uniform vec3 u_factionColor;
uniform float u_stormIntensity;
uniform vec2 u_lightningOrigin;
uniform float u_lightningFlash;
uniform float u_residualGlow;
out vec4 outColor;

void main() {
  vec2 centered = v_uv - vec2(0.5);
  float vignette = smoothstep(0.92, 0.14, length(centered));
  float waveA = sin(v_uv.x * 11.0 + u_time * 1.4) * cos(v_uv.y * 8.5 - u_time * 0.9);
  float waveB = sin((v_uv.x - v_uv.y) * 16.0 - u_time * 2.1) * 0.5;
  float glow = max(0.0, waveA + waveB * 0.45) * 0.095 * u_stormIntensity * vignette;

  float distBolt = length(v_uv - u_lightningOrigin);
  float flash = u_lightningFlash * exp(-distBolt * 5.2) * 0.68 * max(0.35, u_stormIntensity);
  float afterglow = u_residualGlow * exp(-distBolt * 3.1) * 0.34 * max(0.35, u_stormIntensity);

  vec3 cyanTint = vec3(0.0, 0.898, 1.0);
  vec3 col = mix(u_factionColor, cyanTint, 0.38) * glow + mix(u_factionColor, vec3(0.88, 0.96, 1.0), 0.55) * (flash + afterglow);
  float alpha = clamp(glow + flash + afterglow, 0.0, 0.58);
  outColor = vec4(col, alpha);
}
`;

// Horizon G13: Dedicated Additive Storm Bloom & Lightning Corona Post-Pass
export const STORM_BLOOM_FRAGMENT_SHADER_GLSL = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform float u_time;
uniform vec3 u_factionColor;
uniform float u_stormIntensity;
uniform vec2 u_lightningOrigin;
uniform float u_lightningFlash;
uniform float u_residualGlow;
uniform float u_bloomStrength;
out vec4 outColor;

void main() {
  float distBolt = length(v_uv - u_lightningOrigin);
  float wideHalo = (u_lightningFlash * 0.65 + u_residualGlow * 0.55) * exp(-distBolt * 2.2);
  float horizonBand = exp(-pow((v_uv.y - 0.52) * 4.5, 2.0)) * 0.075 * u_stormIntensity;
  float pulse = 0.85 + 0.15 * sin(u_time * 3.0 + v_uv.x * 6.0);

  vec3 bloomCol = mix(vec3(0.0, 0.898, 1.0), u_factionColor, 0.42);
  float energy = (wideHalo + horizonBand * pulse) * u_bloomStrength;
  outColor = vec4(bloomCol * energy, clamp(energy, 0.0, 0.42));
}
`;

// Horizon G12: Transform Feedback GPU Particle Simulation Vertex Shader
export const PARTICLE_TF_UPDATE_VERTEX_SHADER_GLSL = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_vel;
in vec2 a_life;
in vec3 a_color;
in float a_meta; // floor(a_meta) = factionId (0..3), fract(a_meta)*20.0 = size

uniform float u_dt;
uniform float u_time;
uniform float u_stormIntensity;

out vec2 v_pos;
out vec2 v_vel;
out vec2 v_life;
out vec3 v_color;
out float v_meta;

void main() {
  float age = a_life.x + u_dt;
  float maxLife = a_life.y;
  vec2 pos = a_pos;
  vec2 vel = a_vel;

  if (age < maxLife && maxLife > 0.0) {
    float factionId = floor(a_meta + 0.001);
    float intensity = max(0.3, u_stormIntensity);

    if (factionId < 0.5) {
      // Stone: heavy basalt mortar gravity slump + drag
      vel.y += 58.0 * u_dt;
      vel *= pow(0.88, u_dt * 10.0);
    } else if (factionId < 1.5) {
      // Wind: swirling sky-funnel vortex curl + upward lift
      float swirl = sin(u_time * 4.5 + age * 7.0 + pos.x * 0.02);
      vel.x += swirl * 52.0 * intensity * u_dt;
      vel.y -= 28.0 * intensity * u_dt;
    } else if (factionId < 2.5) {
      // Rain: crisp downward frost drift + wind shear
      vel.x += 18.0 * intensity * u_dt;
      vel.y += 82.0 * u_dt;
    } else {
      // Thunder: erratic high-voltage arc jitter
      vel.x += sin(age * 48.0 + pos.y * 0.1) * 96.0 * intensity * u_dt;
      vel.y += cos(age * 41.0 + pos.x * 0.1) * 96.0 * intensity * u_dt;
    }

    pos += vel * u_dt;
  }

  v_pos = pos;
  v_vel = vel;
  v_life = vec2(age, maxLife);
  v_color = a_color;
  v_meta = a_meta;
}
`;

export const PARTICLE_TF_UPDATE_FRAGMENT_SHADER_GLSL = `#version 300 es
precision highp float;
out vec4 outColor;
void main() {
  outColor = vec4(0.0);
}
`;

// Horizon G12: Transform Feedback GPU Particle Render Shaders
export const PARTICLE_VERTEX_SHADER_GLSL = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_vel;
in vec2 a_life;
in vec3 a_color;
in float a_meta;

uniform mat4 u_orthoMatrix;
uniform float u_zoom;
uniform float u_trailsEnabled;

out vec4 v_color;
out vec2 v_velDir;
out float v_trails;

void main() {
  float age = a_life.x;
  float maxLife = a_life.y;
  if (maxLife <= 0.0 || age >= maxLife) {
    gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_color = vec4(0.0);
    v_velDir = vec2(0.0, 1.0);
    v_trails = 0.0;
    return;
  }

  float t = clamp(1.0 - age / maxLife, 0.0, 1.0);
  float baseSize = max(1.5, fract(a_meta) * 20.0);
  float trailBoost = u_trailsEnabled > 0.5 ? 1.45 : 1.0;

  v_color = vec4(a_color, t * 0.92);
  float vLen = length(a_vel);
  v_velDir = vLen > 0.001 ? (a_vel / vLen) : vec2(0.0, 1.0);
  v_trails = u_trailsEnabled;

  gl_Position = u_orthoMatrix * vec4(a_pos, 0.0, 1.0);
  gl_PointSize = clamp(baseSize * u_zoom * trailBoost * (0.45 + 0.55 * t), 1.5, 22.0);
}
`;

export const PARTICLE_FRAGMENT_SHADER_GLSL = `#version 300 es
precision highp float;
in vec4 v_color;
in vec2 v_velDir;
in float v_trails;
out vec4 outColor;

void main() {
  vec2 coord = gl_PointCoord - vec2(0.5);
  float dist = length(coord);
  if (v_trails > 0.5) {
    // Soft directional streak along particle velocity vector
    float along = dot(coord, v_velDir);
    vec2 perp = coord - v_velDir * along;
    dist = length(vec2(along * 0.55, length(perp) * 1.35));
  }
  if (dist > 0.5) discard;
  float soft = smoothstep(0.5, 0.06, dist);
  outColor = vec4(v_color.rgb, v_color.a * soft);
}
`;

/**
 * Computes a column-major 4x4 orthographic projection matrix (Design §3.2).
 */
export function createOrthographicMatrix(left, right, bottom, top, near = -100, far = 100) {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);

  return new Float32Array([
    -2 * lr, 0, 0, 0,
    0, -2 * bt, 0, 0,
    0, 0, 2 * nf, 0,
    (left + right) * lr, (top + bottom) * bt, (far + near) * nf, 1,
  ]);
}

function hexToRgbNormalized(hex) {
  const clean = String(hex || '#f7b955').replace('#', '');
  const num = parseInt(clean, 16) || 0xf7b955;
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

function clampGpuParticleLimit(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return DEFAULT_GPU_PARTICLES;
  return Math.max(MIN_GPU_PARTICLES, Math.min(MAX_GPU_PARTICLES, Math.round(n)));
}

export class WebGLStormPipeline {
  constructor(grid, options = {}) {
    this.name = 'WebGLStormPipeline';
    this.grid = grid;
    this.canvas = options.canvas || null;
    this.maxCanvasFallbackParticles = options.maxParticles ?? 420;
    this.maxGpuParticles = clampGpuParticleLimit(options.maxGpuParticles ?? steerConfig.maxGpuParticles ?? DEFAULT_GPU_PARTICLES);
    this.maxParticles = this.maxGpuParticles; // Public limit reflects GPU capacity (10k-50k)

    this.particles = [];
    this.lightningBolts = [];
    this.elapsedTime = 0;
    this.lastDt = 0.016;
    this.lightningFlash = 0;
    this.residualGlow = 0;
    this.lightningOrigin = [0.5, 0.5];
    this.stormPassCount = 0;
    this.bloomProgram = null;
    this.orthoMatrix = createOrthographicMatrix(0, 800, 480, 0, -100, 100);
    this.lastCamera = { x: 640, y: 360, zoom: 1.0 };

    this.gl = null;
    this.fallbackCtx = null;
    this.backend = 'headless-simulated';
    this.shaderCompiled = false;
    this.tfEnabled = false;
    this.drawCalls = 0;

    // Transform Feedback ping-pong state
    this.tfBuffers = [null, null];
    this.tfUpdateVaos = [null, null];
    this.tfRenderVaos = [null, null];
    this.tfObjects = [null, null];
    this.tfReadIndex = 0;
    this.gpuWriteCursor = 0;
    this.gpuParticleCount = 0;
    this.tfSwapCount = 0;
    this.pendingGpuSpawns = [];

    if (this.canvas && typeof this.canvas.getContext === 'function') {
      this._initContext(this.canvas);
    }
  }

  _initContext(canvas) {
    try {
      const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false });
      if (gl) {
        this.gl = gl;
        this.backend = 'webgl2';
        this.shaderCompiled = this._compileWebGL2Programs(gl);
        if (this.shaderCompiled) return;
      }
    } catch (_) {
      // Fallback below
    }

    try {
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) {
        this.fallbackCtx = ctx2d;
        this.backend = 'canvas2d-shader-fallback';
      }
    } catch (_) {
      this.backend = 'headless-simulated';
    }
  }

  _compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  _createProgram(gl, vsSource, fsSource, tfVaryings = null) {
    const vs = this._compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    if (Array.isArray(tfVaryings) && typeof gl.transformFeedbackVaryings === 'function') {
      gl.transformFeedbackVaryings(prog, tfVaryings, gl.INTERLEAVED_ATTRIBS);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  _bindParticleAttribs(gl, program, buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = TF_FLOATS_PER_PARTICLE * 4;
    const locPos = gl.getAttribLocation(program, 'a_pos');
    const locVel = gl.getAttribLocation(program, 'a_vel');
    const locLife = gl.getAttribLocation(program, 'a_life');
    const locColor = gl.getAttribLocation(program, 'a_color');
    const locMeta = gl.getAttribLocation(program, 'a_meta');

    if (locPos >= 0) {
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, stride, 0);
    }
    if (locVel >= 0) {
      gl.enableVertexAttribArray(locVel);
      gl.vertexAttribPointer(locVel, 2, gl.FLOAT, false, stride, 8);
    }
    if (locLife >= 0) {
      gl.enableVertexAttribArray(locLife);
      gl.vertexAttribPointer(locLife, 2, gl.FLOAT, false, stride, 16);
    }
    if (locColor >= 0) {
      gl.enableVertexAttribArray(locColor);
      gl.vertexAttribPointer(locColor, 3, gl.FLOAT, false, stride, 24);
    }
    if (locMeta >= 0) {
      gl.enableVertexAttribArray(locMeta);
      gl.vertexAttribPointer(locMeta, 1, gl.FLOAT, false, stride, 36);
    }
  }

  _allocateTransformFeedbackBuffers(gl) {
    const byteSize = this.maxGpuParticles * TF_FLOATS_PER_PARTICLE * 4;
    const zeroInit = new Float32Array(this.maxGpuParticles * TF_FLOATS_PER_PARTICLE);

    for (let i = 0; i < 2; i += 1) {
      if (this.tfBuffers[i] && typeof gl.deleteBuffer === 'function') {
        gl.deleteBuffer(this.tfBuffers[i]);
      }
      if (this.tfUpdateVaos[i] && typeof gl.deleteVertexArray === 'function') {
        gl.deleteVertexArray(this.tfUpdateVaos[i]);
      }
      if (this.tfRenderVaos[i] && typeof gl.deleteVertexArray === 'function') {
        gl.deleteVertexArray(this.tfRenderVaos[i]);
      }
      if (this.tfObjects[i] && typeof gl.deleteTransformFeedback === 'function') {
        gl.deleteTransformFeedback(this.tfObjects[i]);
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, zeroInit, gl.DYNAMIC_COPY ?? gl.DYNAMIC_DRAW);
      this.tfBuffers[i] = buf;
    }

    for (let i = 0; i < 2; i += 1) {
      const updateVao = gl.createVertexArray();
      gl.bindVertexArray(updateVao);
      this._bindParticleAttribs(gl, this.tfUpdateProgram, this.tfBuffers[i]);
      this.tfUpdateVaos[i] = updateVao;

      const renderVao = gl.createVertexArray();
      gl.bindVertexArray(renderVao);
      this._bindParticleAttribs(gl, this.particleProgram, this.tfBuffers[i]);
      this.tfRenderVaos[i] = renderVao;

      const tf = gl.createTransformFeedback();
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.tfBuffers[i]);
      this.tfObjects[i] = tf;
    }

    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    this.tfReadIndex = 0;
    this.gpuWriteCursor = 0;
    this.gpuParticleCount = 0;
    this.tfEnabled = true;
    return true;
  }

  _compileWebGL2Programs(gl) {
    this.stormProgram = this._createProgram(gl, STORM_VERTEX_SHADER_GLSL, STORM_FRAGMENT_SHADER_GLSL);
    this.bloomProgram = this._createProgram(gl, STORM_VERTEX_SHADER_GLSL, STORM_BLOOM_FRAGMENT_SHADER_GLSL);
    this.particleProgram = this._createProgram(gl, PARTICLE_VERTEX_SHADER_GLSL, PARTICLE_FRAGMENT_SHADER_GLSL);
    if (!this.stormProgram || !this.particleProgram) return false;

    // Fullscreen quad for post-processing storm glow
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    const quadData = new Float32Array([
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
       1,  1, 1, 1,
    ]);
    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(this.stormProgram, 'a_position');
    const uvLoc = gl.getAttribLocation(this.stormProgram, 'a_uv');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);

    // Horizon G12: WebGL2 Transform Feedback ping-pong particle program & buffers
    if (
      typeof gl.createTransformFeedback === 'function' &&
      typeof gl.transformFeedbackVaryings === 'function' &&
      typeof gl.beginTransformFeedback === 'function'
    ) {
      this.tfUpdateProgram = this._createProgram(
        gl,
        PARTICLE_TF_UPDATE_VERTEX_SHADER_GLSL,
        PARTICLE_TF_UPDATE_FRAGMENT_SHADER_GLSL,
        TF_VARYINGS
      );
      if (this.tfUpdateProgram) {
        this._allocateTransformFeedbackBuffers(gl);
        this.backend = 'webgl2-transform-feedback';
      }
    }

    return true;
  }

  setMaxGpuParticles(limit) {
    const clamped = clampGpuParticleLimit(limit);
    if (clamped === this.maxGpuParticles) return this.maxGpuParticles;
    this.maxGpuParticles = clamped;
    this.maxParticles = clamped;
    if (this.gl && this.tfEnabled) {
      this._allocateTransformFeedbackBuffers(this.gl);
    }
    return this.maxGpuParticles;
  }

  init(world) {
    world.setResource('webglPipeline', this);

    world.on('combat:fired', (p) => {
      this.spawnParticleBurst(p.toQ, p.toR, p.faction || 'stone', this.tfEnabled ? 48 : 10);
      if (p.faction === 'thunder') {
        this.triggerLightningBolt(p.fromQ, p.fromR, p.toQ, p.toR, '#c084fc');
      }
    });

    world.on('warden:stunned', (p) => {
      this.spawnParticleBurst(p.q, p.r, 'thunder', this.tfEnabled ? 140 : 18);
      this.triggerLightningBolt(p.q, p.r - 4, p.q, p.r, '#facc15');
    });

    world.on('warden:bound', () => {
      this.spawnParticleBurst(0, 0, steerConfig.defaultFaction || 'stone', this.tfEnabled ? 240 : 28);
      this.lightningFlash = 1.0;
    });

    world.on('bridge:placed', (p) => {
      if (p && p.coords && p.coords.length > 0) {
        const c = p.coords[0];
        this.spawnParticleBurst(c.q, c.r, steerConfig.defaultFaction || 'stone', this.tfEnabled ? 28 : 6);
      }
    });

    world.on('bridge:collapse', (p) => {
      if (p && p.q !== undefined && p.r !== undefined) {
        this.spawnParticleBurst(p.q, p.r, 'stone', this.tfEnabled ? 90 : 14);
      }
    });
  }

  resize(width, height) {
    if (this.canvas) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.orthoMatrix = createOrthographicMatrix(0, Math.max(1, width), Math.max(1, height), 0, -100, 100);
    if (this.gl) {
      this.gl.viewport(0, 0, width, height);
    }
  }

  spawnParticleBurst(q, r, faction = 'stone', count = 8) {
    if (steerConfig.webglShadersEnabled === false) return 0;
    const fSpec = FACTIONS[faction] || FACTIONS.stone;
    const rgb = hexToRgbNormalized(fSpec.primaryColor);
    const factionId = FACTION_FORCE_IDS[faction] ?? 0;

    // Queue GPU Transform Feedback upload batch (supports 10k-50k bursts directly on GPU)
    if (this.tfEnabled && this.gl) {
      this.pendingGpuSpawns.push({
        q,
        r,
        faction,
        factionId,
        rgb,
        count: Math.min(count, this.maxGpuParticles),
      });
    }

    // Keep lightweight Canvas2D / headless particle list populated for fallback & G8 compatibility
    const fallbackCount = this.tfEnabled ? Math.min(count, 24) : count;
    let spawned = 0;

    for (let i = 0; i < fallbackCount; i += 1) {
      if (this.particles.length >= this.maxCanvasFallbackParticles) {
        this.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / Math.max(1, fallbackCount) + (this.elapsedTime % 1.0);
      const speed = faction === 'wind' ? 1.8 : (faction === 'rain' ? 1.1 : 1.4);
      this.particles.push({
        q: q + Math.cos(angle) * 0.15,
        r: r + Math.sin(angle) * 0.15,
        elevation: 1.35,
        vq: Math.cos(angle) * speed * 0.45,
        vr: Math.sin(angle) * speed * 0.45,
        vz: faction === 'rain' ? -0.35 : 0.45,
        size: faction === 'stone' ? 6.5 : 5.0,
        rCol: rgb[0],
        gCol: rgb[1],
        bCol: rgb[2],
        alpha: 0.92,
        life: 0,
        maxLife: 0.85 + (i % 4) * 0.18,
        faction,
      });
      spawned += 1;
    }

    return this.tfEnabled ? Math.min(count, this.maxGpuParticles) : spawned;
  }

  _flushGpuParticleSpawns(gl, camera) {
    if (this.pendingGpuSpawns.length === 0) return;

    const readBuf = this.tfBuffers[this.tfReadIndex];
    gl.bindBuffer(gl.ARRAY_BUFFER, readBuf);

    for (const batch of this.pendingGpuSpawns) {
      const scr = this.grid
        ? this.grid.gridToScreen(batch.q, batch.r, 1.35, camera)
        : { x: 400, y: 240 };
      const total = batch.count;
      const chunk = new Float32Array(total * TF_FLOATS_PER_PARTICLE);

      for (let i = 0; i < total; i += 1) {
        const angle = (Math.PI * 2 * i) / Math.max(1, total) + (this.elapsedTime * 1.7);
        const radial = (0.35 + ((i * 37) % 100) / 100) * (batch.faction === 'wind' ? 95 : 68);
        const sizeNorm = Math.min(0.95, ((batch.faction === 'stone' ? 6.0 : 4.5) + (i % 4)) / 20.0);
        const base = i * TF_FLOATS_PER_PARTICLE;
        chunk[base] = scr.x + Math.cos(angle) * 4.0;
        chunk[base + 1] = scr.y + Math.sin(angle) * 2.5;
        chunk[base + 2] = Math.cos(angle) * radial;
        chunk[base + 3] = Math.sin(angle) * radial * 0.65 - (batch.faction === 'rain' ? -20 : 28);
        chunk[base + 4] = 0.0;
        chunk[base + 5] = 0.75 + ((i * 19) % 100) / 85.0;
        chunk[base + 6] = batch.rgb[0];
        chunk[base + 7] = batch.rgb[1];
        chunk[base + 8] = batch.rgb[2];
        chunk[base + 9] = batch.factionId + sizeNorm;
      }

      // Ring-buffer upload into active read buffer (handles wrap-around cleanly)
      let remaining = total;
      let srcOffsetFloats = 0;
      while (remaining > 0) {
        const space = this.maxGpuParticles - this.gpuWriteCursor;
        const writeCount = Math.min(remaining, space);
        const subView = chunk.subarray(
          srcOffsetFloats,
          srcOffsetFloats + writeCount * TF_FLOATS_PER_PARTICLE
        );
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          this.gpuWriteCursor * TF_FLOATS_PER_PARTICLE * 4,
          subView
        );
        this.gpuWriteCursor = (this.gpuWriteCursor + writeCount) % this.maxGpuParticles;
        this.gpuParticleCount = Math.min(this.maxGpuParticles, this.gpuParticleCount + writeCount);
        srcOffsetFloats += writeCount * TF_FLOATS_PER_PARTICLE;
        remaining -= writeCount;
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.pendingGpuSpawns.length = 0;
  }

  triggerLightningBolt(fromQ, fromR, toQ, toR, color = '#00e5ff', options = {}) {
    if (steerConfig.webglShadersEnabled === false) return null;
    const intensity = Math.max(0.25, Number(steerConfig.stormIntensity ?? 1.0));
    const segCount = Math.max(12, Math.min(20, Number(options.segments) || 14));
    const seed = Math.abs(Math.round((fromQ * 31 + fromR * 17 + toQ * 13 + toR * 29) + this.elapsedTime * 100));

    // Deterministic fractal-style segmented bolt with 14+ segments
    const segments = [];
    for (let i = 0; i <= segCount; i += 1) {
      const t = i / segCount;
      const envelope = Math.sin(t * Math.PI); // 0 at endpoints, peak in middle
      const phase = seed + i * 7.31;
      const jitterX = i === 0 || i === segCount ? 0 : Math.sin(phase) * 14 * envelope * Math.min(1.5, intensity);
      const jitterY = i === 0 || i === segCount ? 0 : Math.cos(phase * 1.37) * 9 * envelope * Math.min(1.5, intensity);
      segments.push({ t, jitterX, jitterY });
    }

    // Two secondary fork branches springing off mid-bolt vertices
    const branches = [
      {
        startIdx: Math.floor(segCount * 0.35),
        dx: (seed % 2 === 0 ? 1 : -1) * 26,
        dy: 22,
      },
      {
        startIdx: Math.floor(segCount * 0.65),
        dx: (seed % 2 === 0 ? -1 : 1) * 22,
        dy: 18,
      },
    ];

    const bolt = {
      fromQ,
      fromR,
      toQ,
      toR,
      color,
      life: 0,
      maxLife: 0.28,
      residualDuration: 0.55,
      segments,
      branches,
    };
    this.lightningBolts.push(bolt);
    this.lightningFlash = Math.min(1.0, 0.85 * Math.min(1.35, intensity));
    this.residualGlow = Math.min(1.0, 0.78 * Math.min(1.35, intensity));

    if (this.grid) {
      const w = (this.canvas && this.canvas.width) || 800;
      const h = (this.canvas && this.canvas.height) || 480;
      const scr = this.grid.gridToScreen(toQ, toR, 1.4, { x: w * 0.5, y: h * 0.5, zoom: 1.0 });
      const u = Math.max(0, Math.min(1, scr.x / Math.max(1, w)));
      const v = Math.max(0, Math.min(1, 1.0 - scr.y / Math.max(1, h)));
      this.lightningOrigin = [u, v];
    }
    return bolt;
  }

  update(world, dt) {
    this.lastDt = Math.max(0.001, Math.min(0.1, Number(dt) || 0.016));
    this.elapsedTime += this.lastDt;
    this.lightningFlash = Math.max(0, this.lightningFlash - this.lastDt * 2.6);
    this.residualGlow = Math.max(0, this.residualGlow - this.lastDt * 1.15);

    if (steerConfig.maxGpuParticles !== undefined) {
      const desired = clampGpuParticleLimit(steerConfig.maxGpuParticles);
      if (desired !== this.maxGpuParticles) {
        this.setMaxGpuParticles(desired);
      }
    }

    if (steerConfig.webglShadersEnabled === false) {
      this.particles.length = 0;
      this.lightningBolts.length = 0;
      this.pendingGpuSpawns.length = 0;
      return;
    }

    // Emit ambient elemental motes around Aether Vents
    const vents = world.query(['Position', 'AetherVent']);
    if (vents.length > 0 && Math.floor((this.elapsedTime - this.lastDt) * 4) !== Math.floor(this.elapsedTime * 4)) {
      const pickId = vents[world.tickCount % vents.length];
      const gPos = world.getComponent(pickId, 'Position');
      if (gPos) {
        this.spawnParticleBurst(gPos.q, gPos.r, steerConfig.defaultFaction || 'stone', this.tfEnabled ? 12 : 2);
      }
    }

    // Update Canvas2D / headless fallback particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += this.lastDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.q += p.vq * this.lastDt;
      p.r += p.vr * this.lastDt;
      p.elevation += p.vz * this.lastDt;
      p.alpha = Math.max(0, 1.0 - p.life / p.maxLife);
    }

    // Update lightning bolts (keep alive through residual glow tail)
    for (let i = this.lightningBolts.length - 1; i >= 0; i -= 1) {
      const b = this.lightningBolts[i];
      b.life += this.lastDt;
      const totalLife = (b.maxLife || 0.28) + (b.residualDuration || 0);
      if (b.life >= totalLife) {
        this.lightningBolts.splice(i, 1);
      }
    }
  }

  render(world, camera = { x: 640, y: 360, zoom: 1.0 }, overlayCtx = null) {
    this.lastCamera = camera;

    if (steerConfig.webglShadersEnabled === false) {
      if (this.gl) {
        this.gl.clearColor(0, 0, 0, 0);
        this.gl.clear(this.gl.COLOR_BUFFER_BIT);
      }
      if (this.fallbackCtx && this.canvas) {
        this.fallbackCtx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
      return;
    }

    const activeFaction = FACTIONS[steerConfig.defaultFaction] || FACTIONS.stone;
    const rgb = hexToRgbNormalized(activeFaction.primaryColor);

    if (this.gl && this.shaderCompiled) {
      const gl = this.gl;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 1A. Pass 1: Storm cloud glow + localized lightning flash + residual afterglow
      this.stormPassCount = 1;
      gl.useProgram(this.stormProgram);
      gl.bindVertexArray(this.quadVao);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_time'), this.elapsedTime);
      gl.uniform3f(gl.getUniformLocation(this.stormProgram, 'u_factionColor'), rgb[0], rgb[1], rgb[2]);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_stormIntensity'), steerConfig.stormIntensity ?? 1.0);
      gl.uniform2f(gl.getUniformLocation(this.stormProgram, 'u_lightningOrigin'), this.lightningOrigin[0], this.lightningOrigin[1]);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_lightningFlash'), this.lightningFlash);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_residualGlow'), this.residualGlow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.drawCalls += 1;

      // 1B. Pass 2 (Optional): Additive Storm Bloom & Lightning Corona Pass
      if (this.bloomProgram && steerConfig.stormBloom !== false) {
        this.stormPassCount = 2;
        gl.useProgram(this.bloomProgram);
        gl.bindVertexArray(this.quadVao);
        gl.uniform1f(gl.getUniformLocation(this.bloomProgram, 'u_time'), this.elapsedTime);
        gl.uniform3f(gl.getUniformLocation(this.bloomProgram, 'u_factionColor'), rgb[0], rgb[1], rgb[2]);
        gl.uniform1f(gl.getUniformLocation(this.bloomProgram, 'u_stormIntensity'), steerConfig.stormIntensity ?? 1.0);
        gl.uniform2f(gl.getUniformLocation(this.bloomProgram, 'u_lightningOrigin'), this.lightningOrigin[0], this.lightningOrigin[1]);
        gl.uniform1f(gl.getUniformLocation(this.bloomProgram, 'u_lightningFlash'), this.lightningFlash);
        gl.uniform1f(gl.getUniformLocation(this.bloomProgram, 'u_residualGlow'), this.residualGlow);
        gl.uniform1f(gl.getUniformLocation(this.bloomProgram, 'u_bloomStrength'), 0.85);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        this.drawCalls += 1;
      }

      // 2. Horizon G12: Transform Feedback GPU Ping-Pong Simulation + Render Pass
      if (this.tfEnabled) {
        this._flushGpuParticleSpawns(gl, camera);

        if (this.gpuParticleCount > 0) {
          const readIdx = this.tfReadIndex;
          const writeIdx = 1 - readIdx;

          // 2A. GPU Simulation Pass (Transform Feedback with RASTERIZER_DISCARD)
          gl.useProgram(this.tfUpdateProgram);
          gl.uniform1f(gl.getUniformLocation(this.tfUpdateProgram, 'u_dt'), this.lastDt);
          gl.uniform1f(gl.getUniformLocation(this.tfUpdateProgram, 'u_time'), this.elapsedTime);
          gl.uniform1f(gl.getUniformLocation(this.tfUpdateProgram, 'u_stormIntensity'), steerConfig.stormIntensity ?? 1.0);

          gl.bindVertexArray(this.tfUpdateVaos[readIdx]);
          gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tfObjects[writeIdx]);
          gl.enable(gl.RASTERIZER_DISCARD);
          gl.beginTransformFeedback(gl.POINTS);
          gl.drawArrays(gl.POINTS, 0, this.gpuParticleCount);
          gl.endTransformFeedback();
          gl.disable(gl.RASTERIZER_DISCARD);
          gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);

          // Swap ping-pong buffers
          this.tfReadIndex = writeIdx;
          this.tfSwapCount += 1;

          // 2B. GPU Point-Sprite Render Pass from freshly simulated buffer
          gl.useProgram(this.particleProgram);
          gl.bindVertexArray(this.tfRenderVaos[this.tfReadIndex]);
          gl.uniformMatrix4fv(gl.getUniformLocation(this.particleProgram, 'u_orthoMatrix'), false, this.orthoMatrix);
          gl.uniform1f(gl.getUniformLocation(this.particleProgram, 'u_zoom'), camera.zoom || 1.0);
          gl.uniform1f(gl.getUniformLocation(this.particleProgram, 'u_trailsEnabled'), steerConfig.particleTrails !== false ? 1.0 : 0.0);
          gl.drawArrays(gl.POINTS, 0, this.gpuParticleCount);
          this.drawCalls += 1;
        }
      }
      gl.bindVertexArray(null);
    }

    // 3. Render crisp lightning arcs & Canvas2D fallback particles on the 2D overlay context
    const ctx = overlayCtx || this.fallbackCtx;
    if (ctx) {
      ctx.save();
      if (!this.gl || !this.shaderCompiled || !this.tfEnabled) {
        for (const p of this.particles) {
          const scr = this.grid.gridToScreen(p.q, p.r, p.elevation, camera);
          ctx.fillStyle = `rgba(${Math.round(p.rCol * 255)}, ${Math.round(p.gCol * 255)}, ${Math.round(p.bCol * 255)}, ${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(scr.x, scr.y, Math.max(1.5, p.size * 0.45 * camera.zoom), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const bolt of this.lightningBolts) {
        const start = this.grid.gridToScreen(bolt.fromQ, bolt.fromR, 1.6, camera);
        const end = this.grid.gridToScreen(bolt.toQ, bolt.toR, 1.4, camera);
        const totalLife = (bolt.maxLife || 0.28) + (bolt.residualDuration || 0);
        const coreAlpha = Math.max(0, 1 - bolt.life / Math.max(0.05, bolt.maxLife));
        const residualAlpha = Math.max(0, 1 - bolt.life / Math.max(0.1, totalLife));

        const pts = bolt.segments.map((seg) => ({
          x: Math.round(start.x + (end.x - start.x) * seg.t + seg.jitterX),
          y: Math.round(start.y + (end.y - start.y) * seg.t + seg.jitterY),
        }));

        const tracePath = () => {
          ctx.beginPath();
          for (let i = 0; i < pts.length; i += 1) {
            if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
            else ctx.lineTo(pts[i].x, pts[i].y);
          }
        };

        // Layer 1: Wide residual outer glow halo
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = 9.0;
        ctx.globalAlpha = residualAlpha * 0.32;
        tracePath();
        ctx.stroke();

        // Layer 2: Electric corona
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = 4.0;
        ctx.globalAlpha = Math.max(coreAlpha, residualAlpha * 0.65);
        tracePath();
        ctx.stroke();

        // Layer 3: Incandescent white-cyan core + secondary fork branches
        if (coreAlpha > 0.02) {
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.8;
          ctx.globalAlpha = coreAlpha;
          tracePath();
          ctx.stroke();

          if (Array.isArray(bolt.branches)) {
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = bolt.color;
            ctx.globalAlpha = coreAlpha * 0.8;
            for (const br of bolt.branches) {
              const origin = pts[br.startIdx];
              if (!origin) continue;
              ctx.beginPath();
              ctx.moveTo(origin.x, origin.y);
              ctx.lineTo(origin.x + br.dx * 0.55, origin.y + br.dy * 0.5 - 4);
              ctx.lineTo(origin.x + br.dx, origin.y + br.dy);
              ctx.stroke();
            }
          }
        }
      }
      ctx.restore();
    }
  }

  getActiveParticles() {
    return this.particles;
  }

  getActiveLightningBolts() {
    return this.lightningBolts;
  }

  getStats() {
    return {
      backend: this.backend,
      shaderCompiled: this.shaderCompiled,
      tfEnabled: this.tfEnabled,
      maxGpuParticles: this.maxGpuParticles,
      gpuParticleCount: this.gpuParticleCount,
      tfSwapCount: this.tfSwapCount,
      activeParticles: this.tfEnabled ? this.gpuParticleCount : this.particles.length,
      activeLightningBolts: this.lightningBolts.length,
      drawCalls: this.drawCalls,
      stormPassCount: this.stormPassCount,
      residualGlow: Number(this.residualGlow.toFixed(3)),
      stormBloom: steerConfig.stormBloom !== false,
      stormIntensity: steerConfig.stormIntensity ?? 1.0,
      webglShadersEnabled: steerConfig.webglShadersEnabled !== false,
      particleTrails: steerConfig.particleTrails !== false,
    };
  }
}
