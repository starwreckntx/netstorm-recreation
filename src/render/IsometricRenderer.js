// Layered Isometric Canvas Renderer (WebGL-Ready Interface) — Design §3.1, §3.2, §4.1–4.3, §7.1
// Renders:
//  1. #sky-canvas: Parallax Squall sky atmosphere, drifting clouds, distant spires
//  2. #world-canvas: Depth-sorted floating islands, multi-tier cliffs, Aether Vents,
//     cracked/stabilizing/solid/crumbling bridges, 4-Aspect structures, power rings,
//     Wardens, Haulers/Transports, projectiles, Altar binding lightning beams,
//     and placement ghost previews.
//  3. #bridge-preview-canvas: Active & queued Tetromino-style bridge polyomino pieces
//  4. #minimap-canvas: Real-time Squall archipelago radar

import { FACTIONS } from '../ecs/components.js';
import { steerConfig } from '../config/steerConfig.js';
import { canConstructStructure } from '../systems/EnergyManagementSystem.js';

export class IsometricRenderer {
  constructor(grid, options = {}) {
    this.grid = grid;
    this.skyCanvas = options.skyCanvas || null;
    this.worldCanvas = options.worldCanvas || null;
    this.fxCanvas = options.fxCanvas || null;
    this.minimapCanvas = options.minimapCanvas || null;
    this.bridgePreviewCanvas = options.bridgePreviewCanvas || null;
    this.webglPipeline = options.webglPipeline || null;
    this.assetManager = options.assetManager || null;

    this.skyCtx = this.skyCanvas ? this.skyCanvas.getContext('2d') : null;
    this.worldCtx = this.worldCanvas ? this.worldCanvas.getContext('2d') : null;
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
    this.bridgePreviewCtx = this.bridgePreviewCanvas ? this.bridgePreviewCanvas.getContext('2d') : null;

    this.camera = {
      x: 640,
      y: 360,
      zoom: 1.0,
    };

    this.clouds = [
      { x: 0.12, y: 0.18, r: 120, speed: 0.008 },
      { x: 0.45, y: 0.32, r: 160, speed: 0.005 },
      { x: 0.78, y: 0.22, r: 140, speed: 0.007 },
      { x: 0.28, y: 0.68, r: 180, speed: 0.004 },
      { x: 0.68, y: 0.75, r: 150, speed: 0.006 },
    ];

    this.renderStats = {
      aoDraws: 0,
      bevelDraws: 0,
      projectileDraws: 0,
      indicatorDraws: 0,
      lastShakeOffsetX: 0,
      lastShakeOffsetY: 0,
      lastFrameMs: 0,
    };
  }

  resize(width, height) {
    if (this.skyCanvas) {
      this.skyCanvas.width = width;
      this.skyCanvas.height = height;
    }
    if (this.worldCanvas) {
      this.worldCanvas.width = width;
      this.worldCanvas.height = height;
    }
    if (this.webglPipeline) {
      this.webglPipeline.resize(width, height);
    }
  }

  centerOnTile(q, r, elevation = 1) {
    if (!this.worldCanvas) return;
    const tempCam = { x: 0, y: 0, zoom: this.camera.zoom };
    const pt = this.grid.gridToScreen(q, r, elevation, tempCam);
    this.camera.x = Math.round(this.worldCanvas.width * 0.5 - pt.rawX);
    this.camera.y = Math.round(this.worldCanvas.height * 0.52 - pt.rawY);
  }

  renderSky(elapsedTime = 0) {
    if (!this.skyCtx || !this.skyCanvas) return;
    const ctx = this.skyCtx;
    const w = this.skyCanvas.width;
    const h = this.skyCanvas.height;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#070b19');
    grad.addColorStop(0.55, '#0c1220');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Parallax Storm Sky Backdrop sprite (scale + slow atmospheric drift + camera parallax)
    const backdrop = this.assetManager ? this.assetManager.getLoadedImage('sprite:squall_backdrop') : null;
    if (backdrop) {
      ctx.save();
      const coverScale = Math.max(w / backdrop.naturalWidth, h / backdrop.naturalHeight) * 1.14;
      const drawW = Math.round(backdrop.naturalWidth * coverScale);
      const drawH = Math.round(backdrop.naturalHeight * coverScale);
      const driftX = Math.sin(elapsedTime * 0.045) * 18;
      const driftY = Math.cos(elapsedTime * 0.03) * 8;
      const camParX = ((this.camera.x - w * 0.5) * 0.04);
      const camParY = ((this.camera.y - h * 0.5) * 0.03);
      const drawX = Math.round((w - drawW) * 0.5 + driftX + Math.max(-36, Math.min(36, camParX)));
      const drawY = Math.round((h - drawH) * 0.5 + driftY + Math.max(-24, Math.min(24, camParY)));
      ctx.globalAlpha = 0.72;
      ctx.drawImage(backdrop, drawX, drawY, drawW, drawH);

      // Subtle dark-navy vignette so foreground islands & cyan bridges pop cleanly
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      vig.addColorStop(0, 'rgba(12, 18, 32, 0.18)');
      vig.addColorStop(1, 'rgba(7, 11, 25, 0.62)');
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Drifting Squall cloud strata & cyan horizon glow (#00e5ff)
    for (const c of this.clouds) {
      const cx = Math.round(((c.x + elapsedTime * c.speed) % 1.2 - 0.1) * w);
      const cy = Math.round(c.y * h);
      const rad = ctx.createRadialGradient(cx, cy, 10, cx, cy, c.r);
      rad.addColorStop(0, 'rgba(0, 229, 255, 0.09)');
      rad.addColorStop(0.6, 'rgba(99, 102, 241, 0.04)');
      rad.addColorStop(1, 'rgba(12, 18, 32, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawPolygon(ctx, points, fillStyle, strokeStyle = null, lineWidth = 1) {
    if (!points || points.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  _drawCliffExtrusion(ctx, poly, depthPx, colorLeft, colorRight) {
    if (!poly || poly.length < 4) return;
    // Draw underside cliff faces from the lower-half vertices of the tile polygon
    const d = Math.round(depthPx * this.camera.zoom);
    if (poly.length === 6) {
      // Hex bottom edges: vertices 1->2->3 (right), 3->4->5 (left)
      const rightFace = [
        poly[1],
        poly[2],
        poly[3],
        { x: poly[3].x, y: poly[3].y + d },
        { x: poly[2].x, y: poly[2].y + d },
        { x: poly[1].x, y: poly[1].y + d },
      ];
      const leftFace = [
        poly[3],
        poly[4],
        poly[5],
        { x: poly[5].x, y: poly[5].y + d },
        { x: poly[4].x, y: poly[4].y + d },
        { x: poly[3].x, y: poly[3].y + d },
      ];
      this._drawPolygon(ctx, rightFace, colorRight, 'rgba(15,23,42,0.55)', 1);
      this._drawPolygon(ctx, leftFace, colorLeft, 'rgba(15,23,42,0.55)', 1);
    } else {
      // Square diamond bottom edges: 1->2 (right), 2->3 (left)
      const rightFace = [
        poly[1],
        poly[2],
        { x: poly[2].x, y: poly[2].y + d },
        { x: poly[1].x, y: poly[1].y + d },
      ];
      const leftFace = [
        poly[2],
        poly[3],
        { x: poly[3].x, y: poly[3].y + d },
        { x: poly[2].x, y: poly[2].y + d },
      ];
      this._drawPolygon(ctx, rightFace, colorRight, 'rgba(15,23,42,0.55)', 1);
      this._drawPolygon(ctx, leftFace, colorLeft, 'rgba(15,23,42,0.55)', 1);
    }
  }

  renderWorld(world, uiState = {}) {
    if (!this.worldCtx || !this.worldCanvas) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.renderStats.aoDraws = 0;
    this.renderStats.bevelDraws = 0;
    this.renderStats.projectileDraws = 0;
    this.renderStats.indicatorDraws = 0;
    const audioSys = world.getResource('audioSystem');
    if (audioSys && typeof audioSys.setListenerCamera === 'function') {
      audioSys.setListenerCamera(this.camera, this.worldCanvas.width, this.worldCanvas.height);
    }
    const ctx = this.worldCtx;
    ctx.clearRect(0, 0, this.worldCanvas.width, this.worldCanvas.height);

    const combatSysForShake = world.getResource('combatSystem');
    const shake = combatSysForShake && typeof combatSysForShake.getScreenShake === 'function'
      ? combatSysForShake.getScreenShake()
      : { offsetX: 0, offsetY: 0 };
    const baseCamX = this.camera.x;
    const baseCamY = this.camera.y;
    this.camera.x = baseCamX + (shake.offsetX || 0);
    this.camera.y = baseCamY + (shake.offsetY || 0);
    this.renderStats.lastShakeOffsetX = shake.offsetX || 0;
    this.renderStats.lastShakeOffsetY = shake.offsetY || 0;

    try {

    // 1. Collect all renderable tiles & entities and sort back-to-front via Painter's Algorithm (Design §4.1)
    const drawList = [];

    for (const id of world.query(['Position', 'IslandTile'])) {
      const pos = world.getComponent(id, 'Position');
      const tile = world.getComponent(id, 'IslandTile');
      drawList.push({
        kind: 'island_tile',
        id,
        q: pos.q,
        r: pos.r,
        elevation: pos.elevation,
        layerOrder: 0,
        pos,
        tile,
      });
    }

    for (const id of world.query(['Position', 'BridgeTile'])) {
      const pos = world.getComponent(id, 'Position');
      const bridge = world.getComponent(id, 'BridgeTile');
      drawList.push({
        kind: 'bridge_tile',
        id,
        q: pos.q,
        r: pos.r,
        elevation: pos.elevation,
        layerOrder: 1,
        pos,
        bridge,
      });
    }

    for (const id of world.query(['Position', 'AetherVent'])) {
      const pos = world.getComponent(id, 'Position');
      const vent = world.getComponent(id, 'AetherVent');
      drawList.push({
        kind: 'vent',
        id,
        q: pos.q,
        r: pos.r,
        elevation: pos.elevation,
        layerOrder: 2,
        pos,
        vent,
      });
    }

    for (const id of world.query(['Position', 'Structure'])) {
      const pos = world.getComponent(id, 'Position');
      const structure = world.getComponent(id, 'Structure');
      drawList.push({
        kind: 'structure',
        id,
        q: pos.q,
        r: pos.r,
        elevation: pos.elevation,
        layerOrder: 3,
        pos,
        structure,
      });
    }

    for (const id of world.query(['Position', 'ResourceGatherer'])) {
      if (world.hasComponent(id, 'Warden')) continue;
      const pos = world.getComponent(id, 'Position');
      const gatherer = world.getComponent(id, 'ResourceGatherer');
      drawList.push({
        kind: 'hauler',
        id,
        q: pos.visualQ ?? pos.q,
        r: pos.visualR ?? pos.r,
        elevation: pos.elevation,
        layerOrder: 4,
        pos,
        gatherer,
      });
    }

    for (const id of world.query(['Position', 'Warden'])) {
      const pos = world.getComponent(id, 'Position');
      const warden = world.getComponent(id, 'Warden');
      if (warden.state === 'bound') continue;
      drawList.push({
        kind: 'warden',
        id,
        q: pos.visualQ ?? pos.q,
        r: pos.visualR ?? pos.r,
        elevation: pos.elevation,
        layerOrder: 5,
        pos,
        warden,
      });
    }

    for (const id of world.query(['Position', 'AerialUnit'])) {
      const pos = world.getComponent(id, 'Position');
      const aerial = world.getComponent(id, 'AerialUnit');
      drawList.push({
        kind: 'aerial_unit',
        id,
        q: pos.visualQ ?? pos.q,
        r: pos.visualR ?? pos.r,
        elevation: pos.elevation || aerial.altitude || 2.25,
        layerOrder: 6,
        pos,
        aerial,
      });
    }

    drawList.sort((a, b) => this.grid.compareDepth(a, b));

    // 2. Render sorted entities
    for (const item of drawList) {
      if (item.kind === 'island_tile') {
        this._renderIslandTile(ctx, item);
      } else if (item.kind === 'bridge_tile') {
        this._renderBridgeTile(ctx, item);
      } else if (item.kind === 'vent') {
        this._renderAetherVent(ctx, item);
      } else if (item.kind === 'structure') {
        this._renderStructure(ctx, world, item);
      } else if (item.kind === 'hauler') {
        this._renderHauler(ctx, world, item);
      } else if (item.kind === 'warden') {
        this._renderWarden(ctx, world, item);
      } else if (item.kind === 'aerial_unit') {
        this._renderAerialUnit(ctx, world, item);
      }
    }

    // 3. Render active ballistic projectiles & signature tower effects (mortar arcs, twin volleys, cryo beams, chain arcs)
    const combatSys = world.getResource('combatSystem');
    if (combatSys) {
      const z = this.camera.zoom;
      for (const proj of combatSys.getActiveProjectiles()) {
        if (proj.progress < 0) continue;
        const sample = typeof combatSys.sampleProjectilePoint === 'function'
          ? combatSys.sampleProjectilePoint(proj, proj.progress)
          : {
              q: proj.fromQ + (proj.toQ - proj.fromQ) * proj.progress,
              r: proj.fromR + (proj.toR - proj.fromR) * proj.progress,
              heightPx: Math.sin(proj.progress * Math.PI) * 18,
              lateralPx: 0,
              trajectoryKind: proj.trajectoryKind || 'mortar_arc',
            };
        const pStart = this.grid.gridToScreen(proj.fromQ, proj.fromR, 1.45, this.camera);
        const pEnd = this.grid.gridToScreen(proj.toQ, proj.toR, 1.35, this.camera);
        const groundScr = this.grid.gridToScreen(sample.q, sample.r, 1.35, this.camera);

        // Compute unit normal perpendicular to screen flight vector for twin multi-bolt volley spread
        const vx = pEnd.x - pStart.x;
        const vy = pEnd.y - pStart.y;
        const vLen = Math.max(1, Math.hypot(vx, vy));
        const nx = -vy / vLen;
        const ny = vx / vLen;

        const px = groundScr.x + nx * sample.lateralPx * z;
        const py = groundScr.y + ny * sample.lateralPx * z - sample.heightPx * z;
        const fColor = (FACTIONS[proj.faction] || FACTIONS.stone).primaryColor;

        ctx.save();
        if (sample.trajectoryKind === 'mortar_arc') {
          // Ground shadow directly beneath parabolic Stone Mortar shell
          ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
          ctx.beginPath();
          ctx.ellipse(groundScr.x, groundScr.y + 2, Math.round(5 * z), Math.round(2.5 * z), 0, 0, Math.PI * 2);
          ctx.fill();

          // Smoke / ember ballistic trail behind the mortar shell
          const trailP = Math.max(0, proj.progress - 0.12);
          const prevSample = typeof combatSys.sampleProjectilePoint === 'function'
            ? combatSys.sampleProjectilePoint(proj, trailP)
            : sample;
          const prevScr = this.grid.gridToScreen(prevSample.q, prevSample.r, 1.35, this.camera);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = Math.max(1.5, 2.5 * z);
          ctx.beginPath();
          ctx.moveTo(prevScr.x, prevScr.y - prevSample.heightPx * z);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = fColor;
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(3, Math.round(5.5 * z)), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (sample.trajectoryKind === 'multi_bolt_volley') {
          // High-speed directional Gale Repeater wind dart
          const ux = vx / vLen;
          const uy = vy / vLen;
          const tailLen = 14 * z;
          ctx.strokeStyle = '#99f6e4';
          ctx.lineWidth = Math.max(1.5, 2.2 * z);
          ctx.beginPath();
          ctx.moveTo(px - ux * tailLen, py - uy * tailLen);
          ctx.lineTo(px + ux * 4 * z, py + uy * 4 * z);
          ctx.stroke();

          ctx.fillStyle = fColor;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2, Math.round(3.2 * z)), 0, Math.PI * 2);
          ctx.fill();
        } else if (sample.trajectoryKind === 'cryo_beam') {
          // Crystalline Hailcaster frost shard
          const rShard = Math.max(3, Math.round(4.5 * z));
          ctx.fillStyle = '#bae6fd';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py - rShard);
          ctx.lineTo(px + rShard, py);
          ctx.lineTo(px, py + rShard);
          ctx.lineTo(px - rShard, py);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Arc Pylon spark orb
          ctx.fillStyle = '#e9d5ff';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2, Math.round(4 * z)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        this.renderStats.projectileDraws += 1;
      }

      if (typeof combatSys.getActiveEffects === 'function') {
        for (const fx of combatSys.getActiveEffects()) {
          const alpha = Math.max(0.1, 1.0 - fx.progress);
          ctx.save();
          if (fx.kind === 'splash') {
            const scr = this.grid.gridToScreen(fx.q, fx.r, 1.2, this.camera);
            ctx.strokeStyle = `rgba(251, 191, 36, ${alpha})`;
            ctx.fillStyle = `rgba(245, 158, 11, ${alpha * 0.28})`;
            ctx.lineWidth = 2.2;
            const rPx = Math.round((14 + fx.progress * 28) * z);
            ctx.beginPath();
            ctx.ellipse(scr.x, scr.y, rPx, Math.round(rPx * 0.55), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (fx.kind === 'cryo_beam') {
            const p0 = this.grid.gridToScreen(fx.fromQ, fx.fromR, 1.4, this.camera);
            const p1 = this.grid.gridToScreen(fx.toQ, fx.toR, 1.3, this.camera);
            ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.55})`;
            ctx.lineWidth = 6 * z;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y - 10 * z);
            ctx.lineTo(p1.x, p1.y - 6 * z);
            ctx.stroke();

            ctx.strokeStyle = `rgba(224, 242, 254, ${alpha})`;
            ctx.lineWidth = 2.2 * z;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y - 10 * z);
            ctx.lineTo(p1.x, p1.y - 6 * z);
            ctx.stroke();
          } else if (fx.kind === 'chain_arc') {
            if (Array.isArray(fx.segments) && fx.segments.length >= 2) {
              ctx.strokeStyle = `rgba(192, 132, 252, ${alpha * 0.6})`;
              ctx.lineWidth = 4.5 * z;
              ctx.beginPath();
              const s0 = this.grid.gridToScreen(fx.segments[0].q, fx.segments[0].r, 1.4, this.camera);
              ctx.moveTo(s0.x, s0.y - 8 * z);
              for (let idx = 1; idx < fx.segments.length; idx += 1) {
                const sn = this.grid.gridToScreen(fx.segments[idx].q, fx.segments[idx].r, 1.4, this.camera);
                ctx.lineTo(sn.x, sn.y - 8 * z);
              }
              ctx.stroke();

              ctx.strokeStyle = `rgba(243, 232, 255, ${alpha})`;
              ctx.lineWidth = 1.8 * z;
              ctx.stroke();
            } else {
              const p0 = this.grid.gridToScreen(fx.fromQ, fx.fromR, 1.4, this.camera);
              const p1 = this.grid.gridToScreen(fx.toQ, fx.toR, 1.4, this.camera);
              const midX = (p0.x + p1.x) * 0.5 + Math.sin(fx.progress * 18) * 6;
              const midY = (p0.y + p1.y) * 0.5 - 10;
              ctx.strokeStyle = `rgba(216, 180, 254, ${alpha})`;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y - 8);
              ctx.lineTo(midX, midY);
              ctx.lineTo(p1.x, p1.y - 8);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }

      // 3a. Render Floating Damage & Aether Shard Indicators (Gate P16)
      if (steerConfig.floatingNumbers !== false && typeof combatSys.getFloatingIndicators === 'function') {
        for (const ind of combatSys.getFloatingIndicators()) {
          const scr = this.grid.gridToScreen(ind.q, ind.r, 1.45, this.camera);
          const alpha = Math.max(0.08, 1.0 - Math.pow(ind.progress, 1.5));
          const floatY = Math.round(scr.y - 16 * z - ind.progress * (ind.risePx || 26) * z);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
          const pillW = Math.round(Math.max(48, String(ind.text || '').length * 6.8 + 14) * z);
          const pillH = Math.round(14 * z);
          ctx.fillRect(Math.round(scr.x - pillW * 0.5), floatY - Math.round(10 * z), pillW, pillH);
          ctx.fillStyle = ind.color || '#f8fafc';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ind.text, scr.x, floatY);
          ctx.restore();
          this.renderStats.indicatorDraws += 1;
        }
      }
    }

    // 3b. Render Dynamic Squall Weather Hazards (Sky Funnels, Squall Bolts, Aether Surges)
    const weatherSys = world.getResource('weatherSystem');
    if (weatherSys && typeof weatherSys.getActiveHazards === 'function') {
      const z = this.camera.zoom;
      for (const haz of weatherSys.getActiveHazards()) {
        const scr = this.grid.gridToScreen(haz.visualQ ?? haz.q, haz.visualR ?? haz.r, 1.35, this.camera);
        ctx.save();
        if (haz.kind === 'sky_funnel') {
          const pulse = 1 + 0.12 * Math.sin(world.elapsedTime * 8);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = 2.5;
          for (let ring = 0; ring < 3; ring += 1) {
            const rx = Math.round((12 + ring * 7) * z * pulse);
            const ry = Math.round((6 + ring * 3.5) * z * pulse);
            ctx.beginPath();
            ctx.ellipse(scr.x, scr.y - ring * 9 * z, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🌪️ FUNNEL', scr.x, scr.y - Math.round(32 * z));
        } else if (haz.kind === 'squall_bolt') {
          ctx.strokeStyle = '#e9d5ff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(scr.x + 8, scr.y - 68 * z);
          ctx.lineTo(scr.x - 6, scr.y - 34 * z);
          ctx.lineTo(scr.x + 4, scr.y - 18 * z);
          ctx.lineTo(scr.x, scr.y);
          ctx.stroke();
        } else if (haz.kind === 'aether_surge') {
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(scr.x, scr.y, Math.round(24 * z), Math.round(12 * z), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4. Render WebGL2 / GPU Storm Shader & Elemental Particle Layer (Design §3.2, §7.2)
    const webgl = this.webglPipeline || world.getResource('webglPipeline');
    if (webgl) {
      webgl.render(world, this.camera, ctx);
    }

    // 5. Render interactive placement ghost preview
    if (uiState.hoverTile) {
      this._renderHoverPreview(ctx, world, uiState);
    }
    } finally {
      this.camera.x = baseCamX;
      this.camera.y = baseCamY;
    }

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.renderStats.lastFrameMs = Number((t1 - t0).toFixed(3));
  }

  /**
   * Horizon G14: Soft radial Ambient Occlusion (AO) contact shadow on Canvas2D path.
   */
  _drawSoftContactAO(ctx, x, y, rx, ry, alpha = 0.34) {
    if (steerConfig.softShadowsAO === false) return;
    ctx.save();
    ctx.fillStyle = `rgba(2, 6, 23, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(y), Math.max(2, Math.round(rx)), Math.max(1, Math.round(ry)), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.renderStats.aoDraws += 1;
  }

  /**
   * Horizon G14: High-detail basalt/bridge specular top-edge bevel, recessed AO edge,
   * and cyan energy seam highlights.
   */
  _drawBevelAndMaterialDetail(ctx, poly, isBridge = false, bridgeState = 'solid') {
    if (!poly || poly.length < 4) return;
    ctx.save();
    // Sunlit top-left specular bevel edge
    ctx.strokeStyle = isBridge ? 'rgba(0, 229, 255, 0.34)' : 'rgba(226, 232, 240, 0.22)';
    ctx.lineWidth = isBridge ? 1.4 : 1.1;
    ctx.beginPath();
    const topEnd = poly.length === 6 ? 1 : 1;
    ctx.moveTo(poly[poly.length - 1].x, poly[poly.length - 1].y);
    ctx.lineTo(poly[0].x, poly[0].y);
    ctx.lineTo(poly[topEnd].x, poly[topEnd].y);
    ctx.stroke();

    // Recessed bottom-right ambient occlusion rim
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    if (poly.length === 6) {
      ctx.moveTo(poly[2].x, poly[2].y);
      ctx.lineTo(poly[3].x, poly[3].y);
      ctx.lineTo(poly[4].x, poly[4].y);
    } else {
      ctx.moveTo(poly[1].x, poly[1].y);
      ctx.lineTo(poly[2].x, poly[2].y);
      ctx.lineTo(poly[3].x, poly[3].y);
    }
    ctx.stroke();

    // Glowing fracture vein on cracked/crumbling bridges
    if (isBridge && (bridgeState === 'cracked' || bridgeState === 'crumbling')) {
      const midA = poly[0];
      const midB = poly[Math.floor(poly.length / 2)];
      ctx.strokeStyle = bridgeState === 'crumbling' ? 'rgba(248, 113, 113, 0.85)' : 'rgba(245, 158, 11, 0.80)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.round((midA.x + midB.x) * 0.5 - 6), Math.round((midA.y + midB.y) * 0.5 - 2));
      ctx.lineTo(Math.round((midA.x + midB.x) * 0.5 + 1), Math.round((midA.y + midB.y) * 0.5 + 2));
      ctx.lineTo(Math.round((midA.x + midB.x) * 0.5 + 7), Math.round((midA.y + midB.y) * 0.5 - 1));
      ctx.stroke();
    }
    ctx.restore();
    this.renderStats.bevelDraws += 1;
  }

  _getPolygonBounds(poly) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of poly) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    return { minX, minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }

  _drawClippedSpriteInPolygon(ctx, poly, img, tintStyle = null, strokeStyle = null, lineWidth = 1) {
    if (!poly || poly.length < 3 || !img) return false;
    const bounds = this._getPolygonBounds(poly);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i += 1) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();
    ctx.clip();

    // Slightly overscan sprite inside the hex/diamond clip so basalt texture fills cleanly edge-to-edge
    const padX = bounds.width * 0.08;
    const padY = bounds.height * 0.08;
    ctx.drawImage(
      img,
      bounds.minX - padX,
      bounds.minY - padY,
      bounds.width + padX * 2,
      bounds.height + padY * 2
    );

    if (tintStyle) {
      ctx.fillStyle = tintStyle;
      ctx.fillRect(bounds.minX, bounds.minY, bounds.width, bounds.height);
    }
    ctx.restore();

    if (strokeStyle) {
      this._drawPolygon(ctx, poly, null, strokeStyle, lineWidth);
    }
    return true;
  }

  _renderIslandTile(ctx, item) {
    const { q, r, elevation, tile } = item;
    const poly = this.grid.getTilePolygon(q, r, elevation, this.camera);
    const cliffPx = (tile.cliffDepth || 2) * 11;
    this._drawCliffExtrusion(ctx, poly, cliffPx, '#182234', '#0c1220');

    // Select Basalt Hex Tile texture variant (haven / rim / stone / vent_pad / eroded)
    const isHostile = tile.owner === 'enemy' || tile.owner === 'enemy2';
    let spriteId = 'sprite:tile_basalt_clean';
    let tint = tile.owner === 'enemy2'
      ? 'rgba(234, 88, 12, 0.22)'
      : (tile.owner === 'enemy'
        ? 'rgba(126, 34, 206, 0.22)'
        : (tile.owner === 'player' ? 'rgba(0, 229, 255, 0.08)' : 'rgba(12, 18, 32, 0.14)'));
    let stroke = 'rgba(148, 163, 184, 0.28)';

    if (tile.eroded) {
      spriteId = 'sprite:tile_basalt_eroded';
      tint = 'rgba(245, 158, 11, 0.28)';
      stroke = 'rgba(245, 158, 11, 0.85)';
    } else if (tile.terrainType === 'haven') {
      spriteId = 'sprite:tile_basalt_haven';
      tint = tile.owner === 'enemy2'
        ? 'rgba(249, 115, 22, 0.28)'
        : (isHostile ? 'rgba(168, 85, 247, 0.26)' : 'rgba(0, 229, 255, 0.16)');
      stroke = tile.owner === 'enemy2'
        ? 'rgba(251, 146, 60, 0.6)'
        : (isHostile ? 'rgba(192, 132, 252, 0.55)' : 'rgba(0, 229, 255, 0.50)');
    } else if (tile.terrainType === 'vent_pad') {
      spriteId = 'sprite:tile_basalt_crater';
      tint = 'rgba(0, 229, 255, 0.18)';
      stroke = 'rgba(0, 229, 255, 0.45)';
    } else if (tile.terrainType === 'rim' || tile.terrainType === 'stone') {
      spriteId = 'sprite:tile_basalt_cracked';
    } else if (((q * 7 + r * 13) & 3) === 0) {
      spriteId = 'sprite:tile_basalt_cracked';
    }

    const tileImg = this.assetManager ? this.assetManager.getLoadedImage(spriteId) : null;
    if (tileImg) {
      this._drawClippedSpriteInPolygon(ctx, poly, tileImg, tint, stroke, tile.eroded ? 2 : 1);
      this._drawBevelAndMaterialDetail(ctx, poly, false, 'solid');
      if (tile.isRim) {
        const b = this._getPolygonBounds(poly);
        this._drawSoftContactAO(ctx, b.minX + b.width * 0.5, b.minY + b.height + cliffPx * this.camera.zoom * 0.72, b.width * 0.42, b.height * 0.24, 0.22);
      }
      return;
    }

    // Canvas 2D fallback when textures are still loading or in headless mode
    let fill = '#1e3a2f';
    if (tile.terrainType === 'haven') {
      fill = tile.owner === 'enemy2' ? '#431407' : (isHostile ? '#3b1d4a' : '#2d4a3e');
    } else if (tile.terrainType === 'rim') {
      fill = tile.owner === 'enemy2' ? '#3b1d14' : (isHostile ? '#2e223d' : '#263c36');
    } else if (tile.terrainType === 'stone') {
      fill = '#334155';
    } else if (tile.terrainType === 'vent_pad') {
      fill = '#164e63';
    }
    if (tile.eroded) {
      fill = '#451a03';
    }
    this._drawPolygon(ctx, poly, fill, stroke, tile.eroded ? 2 : 1);
    this._drawBevelAndMaterialDetail(ctx, poly, false, 'solid');
    if (tile.isRim) {
      const b = this._getPolygonBounds(poly);
      this._drawSoftContactAO(ctx, b.minX + b.width * 0.5, b.minY + b.height + cliffPx * this.camera.zoom * 0.72, b.width * 0.42, b.height * 0.24, 0.22);
    }
  }

  _renderBridgeTile(ctx, item) {
    const { q, r, elevation, bridge } = item;
    const poly = this.grid.getTilePolygon(q, r, elevation, this.camera, 0.88);
    this._drawCliffExtrusion(ctx, poly, 8, '#1e293b', '#0c1220');

    let spriteId = 'sprite:bridge_solid';
    let tint = bridge.owner === 'enemy2'
      ? 'rgba(249, 115, 22, 0.24)'
      : (bridge.owner === 'enemy' ? 'rgba(168, 85, 247, 0.24)' : 'rgba(0, 229, 255, 0.12)');
    let stroke = bridge.owner === 'enemy2'
      ? '#fb923c'
      : (bridge.owner === 'enemy' ? '#c084fc' : '#00e5ff');

    if (bridge.state === 'cracked') {
      spriteId = 'sprite:bridge_cracked';
      tint = 'rgba(245, 158, 11, 0.26)';
      stroke = '#f59e0b';
    } else if (bridge.state === 'stabilizing') {
      spriteId = 'sprite:bridge_stabilizing';
      tint = 'rgba(0, 229, 255, 0.20)';
      stroke = '#38bdf8';
    } else if (bridge.state === 'crumbling') {
      spriteId = 'sprite:bridge_cracked';
      tint = 'rgba(239, 68, 68, 0.36)';
      stroke = '#f87171';
    }

    const bridgeImg = this.assetManager ? this.assetManager.getLoadedImage(spriteId) : null;
    if (bridgeImg) {
      this._drawClippedSpriteInPolygon(ctx, poly, bridgeImg, tint, stroke, 1.5);
    } else {
      let fill = '#64748b';
      if (bridge.state === 'cracked') fill = '#78350f';
      else if (bridge.state === 'stabilizing') fill = '#475569';
      else if (bridge.state === 'solid') {
        fill = bridge.owner === 'enemy2'
          ? '#7c2d12'
          : (bridge.owner === 'enemy' ? '#4c1d95' : '#334155');
      }
      else if (bridge.state === 'crumbling') fill = '#7f1d1d';
      this._drawPolygon(ctx, poly, fill, stroke, 1.5);
    }
    this._drawBevelAndMaterialDetail(ctx, poly, true, bridge.state);

    // Draw stabilization progress bar if cracked or stabilizing
    const center = this.grid.gridToScreen(q, r, elevation, this.camera);
    if (bridge.state === 'cracked' || bridge.state === 'stabilizing') {
      const pct = Math.min(1, bridge.stabilityTimer / Math.max(0.1, bridge.stabilizeDuration));
      const bw = Math.round(24 * this.camera.zoom);
      ctx.fillStyle = 'rgba(12, 18, 32, 0.85)';
      ctx.fillRect(center.x - Math.round(bw / 2), center.y - 4, bw, 4);
      ctx.fillStyle = bridge.state === 'cracked' ? '#f59e0b' : '#00e5ff';
      ctx.fillRect(center.x - Math.round(bw / 2), center.y - 4, Math.round(bw * pct), 4);
    }
  }

  _renderAetherVent(ctx, item) {
    const { q, r, elevation, vent } = item;
    const center = this.grid.gridToScreen(q, r, elevation, this.camera);
    const pulse = 1 + Math.sin(vent.pulsePhase) * 0.16;
    const radius = Math.round(10 * this.camera.zoom * pulse);

    ctx.save();
    const grad = ctx.createRadialGradient(center.x, center.y - 4, 2, center.x, center.y - 4, radius * 1.6);
    grad.addColorStop(0, '#e0f2fe');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(center.x, center.y - 4, Math.round(radius * 1.6), 0, Math.PI * 2);
    ctx.fill();

    // Crystal spire shard
    ctx.fillStyle = '#7dd3fc';
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(center.x, center.y - Math.round(18 * this.camera.zoom));
    ctx.lineTo(center.x + Math.round(8 * this.camera.zoom), center.y - 2);
    ctx.lineTo(center.x, center.y + 4);
    ctx.lineTo(center.x - Math.round(8 * this.camera.zoom), center.y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.floor(vent.crystals)}💎`, center.x, center.y + 13);
    ctx.restore();
  }

  _renderStructure(ctx, world, item) {
    const { id, q, r, elevation, structure } = item;
    const center = this.grid.gridToScreen(q, r, elevation, this.camera);
    const faction = FACTIONS[structure.faction] || FACTIONS.stone;
    const consumer = world.getComponent(id, 'EnergyConsumer');
    const source = world.getComponent(id, 'EnergySource');
    const defense = world.getComponent(id, 'Defense');
    const altar = world.getComponent(id, 'Altar');
    const z = this.camera.zoom;

    ctx.save();
    // Horizon G14: Soft contact AO shadow beneath every structure
    this._drawSoftContactAO(ctx, center.x, center.y + Math.round(4 * z), 18 * z, 9 * z, 0.36);
    // Draw subtle Energy Aura Ring for Generators or Shield Dome for Powered Barricades
    if (source && source.active) {
      ctx.strokeStyle = 'rgba(247, 185, 85, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(center.x, center.y - 2, Math.round(52 * z), Math.round(28 * z), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (defense && (!consumer || consumer.powered)) {
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y - 4, Math.round(38 * z), Math.round(20 * z), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // High-detail cyan-lit Structure sprite overlay (tower, outpost/barricade, workshop, generator/altar)
    const structSpriteMap = {
      tower: 'sprite:struct_tower',
      outpost: 'sprite:struct_outpost',
      barricade: 'sprite:struct_outpost',
      workshop: 'sprite:struct_workshop',
      generator: 'sprite:struct_generator',
      altar: 'sprite:struct_generator',
    };
    const structSpriteId = structSpriteMap[structure.structureType] || 'sprite:struct_tower';
    const structImg = this.assetManager ? this.assetManager.getLoadedImage(structSpriteId) : null;

    if (structImg) {
      const targetH = Math.round((structure.structureType === 'altar' || structure.structureType === 'generator' ? 54 : 46) * z);
      const aspect = structImg.naturalWidth / Math.max(1, structImg.naturalHeight);
      const targetW = Math.round(targetH * aspect);

      // Subtle faction emissive ground halo under the structure
      const haloGrad = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, Math.round(22 * z));
      haloGrad.addColorStop(
        0,
        structure.owner === 'enemy2'
          ? 'rgba(249, 115, 22, 0.38)'
          : (structure.owner === 'enemy' ? 'rgba(244, 63, 94, 0.35)' : 'rgba(0, 229, 255, 0.32)')
      );
      haloGrad.addColorStop(1, 'rgba(12, 18, 32, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y + Math.round(2 * z), Math.round(22 * z), Math.round(11 * z), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(
        structImg,
        Math.round(center.x - targetW * 0.5),
        Math.round(center.y - targetH + 10 * z),
        targetW,
        targetH
      );

      // Faction emissive crest pip
      ctx.fillStyle = faction.primaryColor;
      ctx.beginPath();
      ctx.arc(center.x, Math.round(center.y - targetH + 14 * z), Math.round(3.5 * z), 0, Math.PI * 2);
      ctx.fill();

      const attack = world.getComponent(id, 'Attack');
      if (consumer && !consumer.powered) {
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡OFF', center.x, center.y - Math.round(targetH - 4 * z));
      } else if (attack && attack.frozenTimer > 0) {
        ctx.fillStyle = '#93c5fd';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('❄️ICE', center.x, center.y - Math.round(targetH - 4 * z));
      } else if (attack && attack.targetPriority && attack.targetPriority !== 'warden') {
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🎯${attack.targetPriority.toUpperCase()}`, center.x, center.y - Math.round(targetH - 4 * z));
      }
      if (structure.structureType === 'altar' && altar && altar.ritualActive) {
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(center.x, 0);
        ctx.lineTo(center.x, center.y - 10);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Fallback Canvas 2D vector base pedestal
    ctx.fillStyle = structure.owner === 'enemy2'
      ? '#431407'
      : (structure.owner === 'enemy' ? '#311042' : '#1e293b');
    ctx.strokeStyle = faction.primaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.x, center.y - 4, Math.round(13 * z), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Structure silhouette icon
    ctx.fillStyle = faction.primaryColor;
    if (structure.structureType === 'generator') {
      // Stone / Aether Generator Obelisk with pulsing aether orb
      ctx.beginPath();
      ctx.arc(center.x, center.y - Math.round(16 * z), Math.round(8 * z), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (structure.structureType === 'tower') {
      // Elemental Aspect-specific turret spire silhouette
      if (structure.faction === 'wind') {
        // Gale Repeater swept wings
        ctx.beginPath();
        ctx.moveTo(center.x, center.y - Math.round(24 * z));
        ctx.lineTo(center.x + Math.round(11 * z), center.y - Math.round(8 * z));
        ctx.lineTo(center.x, center.y - Math.round(12 * z));
        ctx.lineTo(center.x - Math.round(11 * z), center.y - Math.round(8 * z));
        ctx.closePath();
        ctx.fill();
      } else if (structure.faction === 'rain') {
        // Rain Hail Prism hex spire
        ctx.beginPath();
        ctx.moveTo(center.x, center.y - Math.round(25 * z));
        ctx.lineTo(center.x + Math.round(8 * z), center.y - Math.round(14 * z));
        ctx.lineTo(center.x, center.y - Math.round(5 * z));
        ctx.lineTo(center.x - Math.round(8 * z), center.y - Math.round(14 * z));
        ctx.closePath();
        ctx.fill();
      } else if (structure.faction === 'thunder') {
        // Arc Pylon coil + lightning rod
        ctx.fillRect(
          center.x - Math.round(4 * z),
          center.y - Math.round(24 * z),
          Math.round(8 * z),
          Math.round(18 * z)
        );
        ctx.beginPath();
        ctx.arc(center.x, center.y - Math.round(25 * z), Math.round(4.5 * z), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Stone Artillery Cannon
        ctx.fillRect(
          center.x - Math.round(6 * z),
          center.y - Math.round(22 * z),
          Math.round(12 * z),
          Math.round(16 * z)
        );
      }
      const attack = world.getComponent(id, 'Attack');
      if (consumer && !consumer.powered) {
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡OFF', center.x, center.y - Math.round(26 * z));
      } else if (attack && attack.frozenTimer > 0) {
        ctx.fillStyle = '#93c5fd';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('❄️ICE', center.x, center.y - Math.round(26 * z));
      }
    } else if (structure.structureType === 'altar') {
      // Binding Altar stepped pyramid
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - Math.round(26 * z));
      ctx.lineTo(center.x + Math.round(14 * z), center.y - 4);
      ctx.lineTo(center.x - Math.round(14 * z), center.y - 4);
      ctx.closePath();
      ctx.fill();

      // If Binding Ritual is active, draw sky lightning beam!
      if (altar && altar.ritualActive) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(center.x, 0);
        ctx.lineTo(center.x, center.y - 10);
        ctx.stroke();
      }
    } else if (structure.structureType === 'outpost') {
      // Outpost Relay anchor pylon + stabilizing ring
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y - 2, Math.round(32 * z), Math.round(16 * z), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - Math.round(23 * z));
      ctx.lineTo(center.x + Math.round(9 * z), center.y - Math.round(11 * z));
      ctx.lineTo(center.x, center.y - Math.round(3 * z));
      ctx.lineTo(center.x - Math.round(9 * z), center.y - Math.round(11 * z));
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(
        center.x - Math.round(8 * z),
        center.y - Math.round(16 * z),
        Math.round(16 * z),
        Math.round(12 * z)
      );
    }

    ctx.restore();
  }

  _renderAerialUnit(ctx, world, item) {
    const { id, q, r, elevation, aerial } = item;
    const groundPt = this.grid.gridToScreen(q, r, 1.0, this.camera);
    const skyPt = this.grid.gridToScreen(q, r, elevation || 2.25, this.camera);
    const faction = FACTIONS[aerial.faction] || FACTIONS.stone;
    const health = world.getComponent(id, 'Health');
    const z = this.camera.zoom;

    ctx.save();
    // 1. Sky shadow on surface / void plane
    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.beginPath();
    ctx.ellipse(groundPt.x, groundPt.y, Math.round(12 * z), Math.round(6 * z), 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Winged / Warship silhouette at sky altitude
    const x = skyPt.x;
    const y = skyPt.y - Math.round(6 * z);
    const isHostileAerial = aerial.owner === 'enemy' || aerial.owner === 'enemy2';
    ctx.fillStyle = faction.primaryColor;
    ctx.strokeStyle = aerial.owner === 'enemy2' ? '#fb923c' : (isHostileAerial ? '#f43f5e' : '#ffffff');
    ctx.lineWidth = 1.75;

    if (aerial.unitType === 'kestrel_wing') {
      // Swept-wing Kestrel Wing striker silhouette
      ctx.beginPath();
      ctx.moveTo(x, y - Math.round(12 * z));
      ctx.lineTo(x + Math.round(15 * z), y - Math.round(3 * z));
      ctx.lineTo(x + Math.round(5 * z), y + Math.round(6 * z));
      ctx.lineTo(x, y + Math.round(2 * z));
      ctx.lineTo(x - Math.round(5 * z), y + Math.round(6 * z));
      ctx.lineTo(x - Math.round(15 * z), y - Math.round(3 * z));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Basalt Barge / Floating Warship hull + stone-keel silhouette
      ctx.beginPath();
      ctx.moveTo(x, y - Math.round(14 * z));
      ctx.lineTo(x + Math.round(13 * z), y - Math.round(2 * z));
      ctx.lineTo(x + Math.round(9 * z), y + Math.round(6 * z));
      ctx.lineTo(x - Math.round(9 * z), y + Math.round(6 * z));
      ctx.lineTo(x - Math.round(13 * z), y - Math.round(2 * z));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3. Health bar & unit name label
    if (health) {
      const pct = Math.max(0, Math.min(1, health.hp / Math.max(1, health.maxHp)));
      const bw = Math.round(24 * z);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(x - Math.round(bw / 2), y - Math.round(19 * z), bw, 3);
      ctx.fillStyle = aerial.owner === 'enemy2' ? '#fb923c' : (isHostileAerial ? '#f43f5e' : '#34d399');
      ctx.fillRect(x - Math.round(bw / 2), y - Math.round(19 * z), Math.round(bw * pct), 3);
    }

    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`🦅 ${aerial.name}`, x, y - Math.round(22 * z));
    ctx.restore();
  }

  _renderHauler(ctx, world, item) {
    const { id, q, r, elevation, gatherer } = item;
    const center = this.grid.gridToScreen(q, r, elevation, this.camera);
    const mov = world.getComponent(id, 'Movement');
    const ox = mov && mov.localSteerOffset ? mov.localSteerOffset.x : 0;
    const oy = mov && mov.localSteerOffset ? mov.localSteerOffset.y : 0;
    const x = center.x + ox;
    const y = center.y + oy - 6;

    ctx.save();
    ctx.fillStyle = gatherer.owner === 'enemy2'
      ? '#fb923c'
      : (gatherer.owner === 'enemy' ? '#a855f7' : '#38bdf8');
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, Math.round(7 * this.camera.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (gatherer.carrying > 0) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x, y - 9, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (gatherer.state === 'carrying_warden') {
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⛓️WARDEN', x, y - 12);
    }
    ctx.restore();
  }

  _renderWarden(ctx, world, item) {
    const { id, q, r, elevation, warden } = item;
    const center = this.grid.gridToScreen(q, r, elevation, this.camera);
    const health = world.getComponent(id, 'Health');
    const x = center.x;
    const y = center.y - 10;

    ctx.save();
    const isEnemy2 = warden.owner === 'enemy2';
    const isEnemy = warden.owner === 'enemy' || isEnemy2;
    ctx.fillStyle = isEnemy2 ? '#fb923c' : (isEnemy ? '#ec4899' : '#facc15');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;

    // Warden crown/robe silhouette
    ctx.beginPath();
    ctx.moveTo(x, y - 16);
    ctx.lineTo(x + 9, y + 4);
    ctx.lineTo(x - 9, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    if (warden.state === 'stunned') {
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`💫STUNNED (${Math.ceil(warden.stunTimer)}s)`, x, y - 22);
    } else if (health) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(isEnemy2 ? (warden.name || 'Rival Warden II') : (isEnemy ? 'Enemy Warden' : 'Warden'), x, y - 20);
    }
    ctx.restore();
  }

  _renderHoverPreview(ctx, world, uiState) {
    const { hoverTile, activeTool, bridgeSystem } = uiState;
    if (!hoverTile) return;
    const { q, r } = hoverTile;

    if (activeTool === 'bridge' && bridgeSystem) {
      const check = bridgeSystem.canPlacePiece(world, q, r);
      const fill = check.valid ? 'rgba(52, 211, 153, 0.35)' : 'rgba(248, 113, 113, 0.35)';
      const stroke = check.valid ? '#34d399' : '#f87171';
      for (const c of check.coords) {
        const poly = this.grid.getTilePolygon(c.q, c.r, 1, this.camera, 0.9);
        this._drawPolygon(ctx, poly, fill, stroke, 2);
      }
      return;
    }

    if (['generator', 'workshop', 'tower', 'barricade', 'altar', 'outpost'].includes(activeTool)) {
      const check = canConstructStructure(world, this.grid, q, r, activeTool, 'player');
      const poly = this.grid.getTilePolygon(q, r, 1, this.camera, 0.92);
      const fill = check.valid ? 'rgba(56, 189, 248, 0.35)' : 'rgba(248, 113, 113, 0.35)';
      const stroke = check.valid ? '#38bdf8' : '#f87171';
      this._drawPolygon(ctx, poly, fill, stroke, 2);
      return;
    }

    if (activeTool === 'aerial') {
      const poly = this.grid.getTilePolygon(q, r, 2.25, this.camera, 0.94);
      this._drawPolygon(ctx, poly, 'rgba(250, 204, 21, 0.32)', '#facc15', 2);
      return;
    }

    if (activeTool === 'spell') {
      const poly = this.grid.getTilePolygon(q, r, 1, this.camera, 0.96);
      this._drawPolygon(ctx, poly, 'rgba(192, 132, 252, 0.36)', '#c084fc', 2);
      for (const n of this.grid.getNeighbors(q, r)) {
        const nPoly = this.grid.getTilePolygon(n.q, n.r, 1, this.camera, 0.88);
        this._drawPolygon(ctx, nPoly, 'rgba(192, 132, 252, 0.16)', 'rgba(192, 132, 252, 0.5)', 1);
      }
      return;
    }

    if (activeTool === 'sculpt') {
      const poly = this.grid.getTilePolygon(q, r, 1, this.camera, 0.96);
      this._drawPolygon(ctx, poly, 'rgba(16, 185, 129, 0.32)', '#10b981', 2);
      return;
    }

    const poly = this.grid.getTilePolygon(q, r, 1, this.camera, 0.95);
    this._drawPolygon(ctx, poly, 'rgba(250, 204, 21, 0.22)', '#facc15', 1.5);
  }

  renderBridgeQueuePreview(bridgeSystem) {
    if (!this.bridgePreviewCtx || !this.bridgePreviewCanvas || !bridgeSystem) return;
    const ctx = this.bridgePreviewCtx;
    const w = this.bridgePreviewCanvas.width;
    const h = this.bridgePreviewCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const queue = bridgeSystem.getQueue();
    queue.slice(0, 3).forEach((piece, idx) => {
      const baseX = 46 + idx * 78;
      const baseY = 38;
      const isCurrent = idx === 0;
      const rotSteps = isCurrent ? bridgeSystem.rotationSteps : 0;

      ctx.fillStyle = isCurrent ? '#f8fafc' : '#64748b';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(piece.name, baseX, 13);

      for (const off of piece.offsets) {
        const rot = this.grid.rotateOffset(off.dq, off.dr, rotSteps);
        const px = Math.round(baseX + (rot.dq + rot.dr * 0.5) * 14);
        const py = Math.round(baseY + rot.dr * 10);
        ctx.fillStyle = isCurrent ? '#38bdf8' : '#334155';
        ctx.strokeStyle = '#bae6fd';
        ctx.fillRect(px - 6, py - 5, 12, 10);
        ctx.strokeRect(px - 6, py - 5, 12, 10);
      }
    });
  }

  renderMinimap(world) {
    if (!this.minimapCtx || !this.minimapCanvas) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = Math.round(w * 0.5);
    const cy = Math.round(h * 0.5);
    const scale = 6.5;

    for (const id of world.query(['Position', 'IslandTile'])) {
      const pos = world.getComponent(id, 'Position');
      const tile = world.getComponent(id, 'IslandTile');
      const x = Math.round(cx + (pos.q + pos.r * 0.5) * scale);
      const y = Math.round(cy + pos.r * scale * 0.75);
      ctx.fillStyle = tile.owner === 'enemy2'
        ? '#ea580c'
        : (tile.owner === 'enemy' ? '#7e22ce' : (tile.owner === 'player' ? '#10b981' : '#475569'));
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }

    for (const id of world.query(['Position', 'BridgeTile'])) {
      const pos = world.getComponent(id, 'Position');
      const x = Math.round(cx + (pos.q + pos.r * 0.5) * scale);
      const y = Math.round(cy + pos.r * scale * 0.75);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }

    for (const id of world.query(['Position', 'AerialUnit'])) {
      const pos = world.getComponent(id, 'Position');
      const au = world.getComponent(id, 'AerialUnit');
      const x = Math.round(cx + (pos.q + pos.r * 0.5) * scale);
      const y = Math.round(cy + pos.r * scale * 0.75);
      ctx.fillStyle = (au.owner === 'enemy' || au.owner === 'enemy2') ? '#fb7185' : '#fde047';
      ctx.fillRect(x - 2, y - 2, 5, 5);
    }

    for (const id of world.query(['Position', 'Warden'])) {
      const pos = world.getComponent(id, 'Position');
      const pr = world.getComponent(id, 'Warden');
      const x = Math.round(cx + (pos.q + pos.r * 0.5) * scale);
      const y = Math.round(cy + pos.r * scale * 0.75);
      ctx.fillStyle = pr.owner === 'enemy2' ? '#fb923c' : (pr.owner === 'enemy' ? '#f43f5e' : '#facc15');
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  }
}
