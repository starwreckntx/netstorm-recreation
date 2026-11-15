// WebGL2 / WebGL Orthographic Shader & Elemental Particle Pipeline — Blueprint §3.2, §7.2
// Implements hardware-accelerated GPU shaders (Nimbus storm glow, Altar/Thunder lightning arcs,
// and Elemental Fury particle emitters for Sun, Wind, Rain, and Thunder) with an orthographic
// projection matrix and graceful headless/Canvas2D fallback for deterministic JSC testing.

import { FACTIONS } from '../ecs/components.js';
import { steerConfig } from '../config/steerConfig.js';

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
out vec4 outColor;

void main() {
  vec2 centered = v_uv - vec2(0.5);
  float vignette = smoothstep(0.85, 0.18, length(centered));
  float wave = sin(v_uv.x * 12.0 + u_time * 1.4) * cos(v_uv.y * 9.0 - u_time * 0.9);
  float glow = max(0.0, wave) * 0.08 * u_stormIntensity * vignette;

  float distBolt = length(v_uv - u_lightningOrigin);
  float flash = u_lightningFlash * exp(-distBolt * 6.5) * 0.55;

  vec3 col = u_factionColor * (glow + flash);
  float alpha = clamp(glow + flash, 0.0, 0.48);
  outColor = vec4(col, alpha);
}
`;

export const PARTICLE_VERTEX_SHADER_GLSL = `#version 300 es
precision highp float;
in vec2 a_worldPos;
in float a_size;
in vec4 a_color;
uniform mat4 u_orthoMatrix;
out vec4 v_color;
void main() {
  v_color = a_color;
  gl_Position = u_orthoMatrix * vec4(a_worldPos, 0.0, 1.0);
  gl_PointSize = a_size;
}
`;

export const PARTICLE_FRAGMENT_SHADER_GLSL = `#version 300 es
precision highp float;
in vec4 v_color;
out vec4 outColor;
void main() {
  vec2 coord = gl_PointCoord - vec2(0.5);
  float dist = length(coord);
  if (dist > 0.5) discard;
  float soft = smoothstep(0.5, 0.08, dist);
  outColor = vec4(v_color.rgb, v_color.a * soft);
}
`;

/**
 * Computes a column-major 4x4 orthographic projection matrix (Blueprint §3.2).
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

export class WebGLStormPipeline {
  constructor(grid, options = {}) {
    this.name = 'WebGLStormPipeline';
    this.grid = grid;
    this.canvas = options.canvas || null;
    this.maxParticles = options.maxParticles ?? 360;
    this.particles = [];
    this.lightningBolts = [];
    this.elapsedTime = 0;
    this.lightningFlash = 0;
    this.lightningOrigin = [0.5, 0.5];
    this.orthoMatrix = createOrthographicMatrix(0, 800, 480, 0, -100, 100);

    this.gl = null;
    this.fallbackCtx = null;
    this.backend = 'headless-simulated';
    this.shaderCompiled = false;
    this.drawCalls = 0;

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

  _createProgram(gl, vsSource, fsSource) {
    const vs = this._compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  _compileWebGL2Programs(gl) {
    this.stormProgram = this._createProgram(gl, STORM_VERTEX_SHADER_GLSL, STORM_FRAGMENT_SHADER_GLSL);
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

    // Dynamic particle buffer (x, y, size, r, g, b, a = 7 floats per particle)
    this.particleVao = gl.createVertexArray();
    gl.bindVertexArray(this.particleVao);
    this.particleBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.maxParticles * 7 * 4, gl.DYNAMIC_DRAW);

    const pPosLoc = gl.getAttribLocation(this.particleProgram, 'a_worldPos');
    const pSizeLoc = gl.getAttribLocation(this.particleProgram, 'a_size');
    const pColLoc = gl.getAttribLocation(this.particleProgram, 'a_color');
    const stride = 7 * 4;
    gl.enableVertexAttribArray(pPosLoc);
    gl.vertexAttribPointer(pPosLoc, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(pSizeLoc);
    gl.vertexAttribPointer(pSizeLoc, 1, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(pColLoc);
    gl.vertexAttribPointer(pColLoc, 4, gl.FLOAT, false, stride, 12);

    gl.bindVertexArray(null);
    return true;
  }

  init(world) {
    world.setResource('webglPipeline', this);

    world.on('combat:fired', (p) => {
      this.spawnParticleBurst(p.toQ, p.toR, p.faction || 'sun', 10);
      if (p.faction === 'thunder') {
        this.triggerLightningBolt(p.fromQ, p.fromR, p.toQ, p.toR, '#c084fc');
      }
    });

    world.on('priest:stunned', (p) => {
      this.spawnParticleBurst(p.q, p.r, 'thunder', 18);
      this.triggerLightningBolt(p.q, p.r - 4, p.q, p.r, '#facc15');
    });

    world.on('priest:sacrificed', (p) => {
      this.spawnParticleBurst(0, 0, steerConfig.defaultFaction || 'sun', 28);
      this.lightningFlash = 1.0;
    });

    world.on('bridge:placed', (p) => {
      if (p && p.coords && p.coords.length > 0) {
        const c = p.coords[0];
        this.spawnParticleBurst(c.q, c.r, steerConfig.defaultFaction || 'sun', 6);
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

  spawnParticleBurst(q, r, faction = 'sun', count = 8) {
    if (steerConfig.webglShadersEnabled === false) return 0;
    const fSpec = FACTIONS[faction] || FACTIONS.sun;
    const rgb = hexToRgbNormalized(fSpec.primaryColor);
    let spawned = 0;

    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / Math.max(1, count) + (this.elapsedTime % 1.0);
      const speed = faction === 'wind' ? 1.8 : (faction === 'rain' ? 1.1 : 1.4);
      this.particles.push({
        q: q + Math.cos(angle) * 0.15,
        r: r + Math.sin(angle) * 0.15,
        elevation: 1.35,
        vq: Math.cos(angle) * speed * 0.45,
        vr: Math.sin(angle) * speed * 0.45,
        vz: faction === 'rain' ? -0.35 : 0.45,
        size: faction === 'sun' ? 6.5 : 5.0,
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
    return spawned;
  }

  triggerLightningBolt(fromQ, fromR, toQ, toR, color = '#c084fc') {
    if (steerConfig.webglShadersEnabled === false) return null;
    const bolt = {
      fromQ,
      fromR,
      toQ,
      toR,
      color,
      life: 0,
      maxLife: 0.35,
      segments: [
        { t: 0.0, jitterX: 0, jitterY: 0 },
        { t: 0.25, jitterX: -7, jitterY: 4 },
        { t: 0.5, jitterX: 9, jitterY: -5 },
        { t: 0.75, jitterX: -6, jitterY: 3 },
        { t: 1.0, jitterX: 0, jitterY: 0 },
      ],
    };
    this.lightningBolts.push(bolt);
    this.lightningFlash = 0.85;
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
    this.elapsedTime += dt;
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.4);

    if (steerConfig.webglShadersEnabled === false) {
      this.particles.length = 0;
      this.lightningBolts.length = 0;
      return;
    }

    // Emit ambient elemental motes around Storm Geysers & Powered Structures
    const geysers = world.query(['Position', 'StormGeyser']);
    if (geysers.length > 0 && Math.floor((this.elapsedTime - dt) * 4) !== Math.floor(this.elapsedTime * 4)) {
      const pickId = geysers[world.tickCount % geysers.length];
      const gPos = world.getComponent(pickId, 'Position');
      if (gPos) {
        this.spawnParticleBurst(gPos.q, gPos.r, steerConfig.defaultFaction || 'sun', 2);
      }
    }

    // Update active particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.q += p.vq * dt;
      p.r += p.vr * dt;
      p.elevation += p.vz * dt;
      p.alpha = Math.max(0, 1.0 - p.life / p.maxLife);
    }

    // Update lightning bolts
    for (let i = this.lightningBolts.length - 1; i >= 0; i -= 1) {
      const b = this.lightningBolts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.lightningBolts.splice(i, 1);
      }
    }
  }

  render(world, camera = { x: 640, y: 360, zoom: 1.0 }, overlayCtx = null) {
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

    const activeFaction = FACTIONS[steerConfig.defaultFaction] || FACTIONS.sun;
    const rgb = hexToRgbNormalized(activeFaction.primaryColor);

    if (this.gl && this.shaderCompiled) {
      const gl = this.gl;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 1. Storm glow post-processing pass
      gl.useProgram(this.stormProgram);
      gl.bindVertexArray(this.quadVao);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_time'), this.elapsedTime);
      gl.uniform3f(gl.getUniformLocation(this.stormProgram, 'u_factionColor'), rgb[0], rgb[1], rgb[2]);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_stormIntensity'), steerConfig.stormIntensity ?? 1.0);
      gl.uniform2f(gl.getUniformLocation(this.stormProgram, 'u_lightningOrigin'), this.lightningOrigin[0], this.lightningOrigin[1]);
      gl.uniform1f(gl.getUniformLocation(this.stormProgram, 'u_lightningFlash'), this.lightningFlash);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.drawCalls += 1;

      // 2. GPU batched particle point-sprite pass
      if (this.particles.length > 0) {
        const data = new Float32Array(this.particles.length * 7);
        for (let i = 0; i < this.particles.length; i += 1) {
          const p = this.particles[i];
          const scr = this.grid.gridToScreen(p.q, p.r, p.elevation, camera);
          const base = i * 7;
          data[base] = scr.x;
          data[base + 1] = scr.y;
          data[base + 2] = p.size * camera.zoom;
          data[base + 3] = p.rCol;
          data[base + 4] = p.gCol;
          data[base + 5] = p.bCol;
          data[base + 6] = p.alpha;
        }
        gl.useProgram(this.particleProgram);
        gl.bindVertexArray(this.particleVao);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.particleProgram, 'u_orthoMatrix'), false, this.orthoMatrix);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        gl.drawArrays(gl.POINTS, 0, this.particles.length);
        this.drawCalls += 1;
      }
      gl.bindVertexArray(null);
    }

    // Render crisp lightning arcs & fallback particles on the 2D overlay context
    const ctx = overlayCtx || this.fallbackCtx;
    if (ctx) {
      ctx.save();
      // Draw particles if WebGL2 context wasn't active
      if (!this.gl || !this.shaderCompiled) {
        for (const p of this.particles) {
          const scr = this.grid.gridToScreen(p.q, p.r, p.elevation, camera);
          ctx.fillStyle = `rgba(${Math.round(p.rCol * 255)}, ${Math.round(p.gCol * 255)}, ${Math.round(p.bCol * 255)}, ${p.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(scr.x, scr.y, Math.max(1.5, p.size * 0.45 * camera.zoom), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw active lightning arcs
      for (const bolt of this.lightningBolts) {
        const start = this.grid.gridToScreen(bolt.fromQ, bolt.fromR, 1.6, camera);
        const end = this.grid.gridToScreen(bolt.toQ, bolt.toR, 1.4, camera);
        const alpha = Math.max(0, 1 - bolt.life / bolt.maxLife);
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let i = 0; i < bolt.segments.length; i += 1) {
          const seg = bolt.segments[i];
          const px = Math.round(start.x + (end.x - start.x) * seg.t + seg.jitterX);
          const py = Math.round(start.y + (end.y - start.y) * seg.t + seg.jitterY);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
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
      activeParticles: this.particles.length,
      activeLightningBolts: this.lightningBolts.length,
      drawCalls: this.drawCalls,
      webglShadersEnabled: steerConfig.webglShadersEnabled !== false,
    };
  }
}
