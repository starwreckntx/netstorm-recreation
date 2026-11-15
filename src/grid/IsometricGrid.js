// Dual-Topology Isometric Grid Math — Blueprint §3.1, §4.1, §4.2, §4.3, §7.1
// Supports both "hex-isometric" (6-way axial hex coordinates q,r) and
// "square-isometric" (4/8-way diamond coordinates q,r) with runtime Steer switching.

import { steerConfig } from '../config/steerConfig.js';

const HEX_DIRECTIONS = [
  { dq: 1, dr: 0, name: 'E' },
  { dq: 1, dr: -1, name: 'NE' },
  { dq: 0, dr: -1, name: 'NW' },
  { dq: -1, dr: 0, name: 'W' },
  { dq: -1, dr: 1, name: 'SW' },
  { dq: 0, dr: 1, name: 'SE' },
];

const SQUARE_CARDINAL_DIRECTIONS = [
  { dq: 1, dr: 0, name: 'SE' },
  { dq: 0, dr: 1, name: 'SW' },
  { dq: -1, dr: 0, name: 'NW' },
  { dq: 0, dr: -1, name: 'NE' },
];

const SQUARE_DIAGONAL_DIRECTIONS = [
  ...SQUARE_CARDINAL_DIRECTIONS,
  { dq: 1, dr: 1, name: 'S' },
  { dq: -1, dr: 1, name: 'W' },
  { dq: -1, dr: -1, name: 'N' },
  { dq: 1, dr: -1, name: 'E' },
];

export function tileKey(q, r) {
  return `${q},${r}`;
}

export function parseTileKey(key) {
  const [qStr, rStr] = String(key).split(',');
  return { q: Number(qStr), r: Number(rStr) };
}

export class IsometricGrid {
  constructor(options = {}) {
    this.customTopology = options.topology || null;
    this.customTileWidth = options.tileWidth || null;
    this.customTileHeight = options.tileHeight || null;
    this.elevationStep = options.elevationStep || 14;
    this.originX = options.originX || 0;
    this.originY = options.originY || 0;
  }

  get topology() {
    return this.customTopology || steerConfig.gridTopology || 'hex-isometric';
  }

  set topology(value) {
    this.customTopology = value;
  }

  get tileWidth() {
    return this.customTileWidth || steerConfig.tileWidth || 64;
  }

  get tileHeight() {
    return this.customTileHeight || steerConfig.tileHeight || 32;
  }

  /**
   * Projects logical grid coordinates (q, r, elevation) to 2D isometric screen coordinates.
   * Snaps screen coordinates to integers via Math.round per Blueprint §3.1 & §7.1.
   */
  gridToScreen(q, r, elevation = 0, camera = null) {
    const tw = this.tileWidth;
    const th = this.tileHeight;
    const elevOffset = elevation * this.elevationStep;

    let worldX = 0;
    let worldY = 0;

    if (this.topology === 'hex-isometric') {
      // Pointy-top axial hex projected into 2:1 isometric plane:
      // Adjacent hexes along +q shift by tw * 0.75 horizontally,
      // while +r shifts by (tw * 0.375, th * 0.75).
      worldX = (q + r * 0.5) * (tw * 0.75);
      worldY = r * (th * 0.75) - elevOffset;
    } else {
      // Standard 2:1 diamond square-isometric projection (Blueprint §4.1)
      worldX = (q - r) * (tw * 0.5);
      worldY = (q + r) * (th * 0.5) - elevOffset;
    }

    const zoom = camera && Number.isFinite(camera.zoom) ? camera.zoom : 1.0;
    const camX = camera && Number.isFinite(camera.x) ? camera.x : this.originX;
    const camY = camera && Number.isFinite(camera.y) ? camera.y : this.originY;

    const rawX = camX + worldX * zoom;
    const rawY = camY + worldY * zoom;

    return {
      x: Math.round(rawX),
      y: Math.round(rawY),
      rawX,
      rawY,
    };
  }

  /**
   * Inverse projection from 2D screen coordinates back to logical (q, r) tile coordinates.
   */
  screenToGrid(screenX, screenY, elevation = 0, camera = null) {
    const tw = this.tileWidth;
    const th = this.tileHeight;
    const zoom = camera && Number.isFinite(camera.zoom) ? camera.zoom : 1.0;
    const camX = camera && Number.isFinite(camera.x) ? camera.x : this.originX;
    const camY = camera && Number.isFinite(camera.y) ? camera.y : this.originY;

    const elevOffset = elevation * this.elevationStep;
    const worldX = (screenX - camX) / zoom;
    const worldY = (screenY - camY) / zoom + elevOffset;

    if (this.topology === 'hex-isometric') {
      const fracR = worldY / (th * 0.75);
      const fracQ = worldX / (tw * 0.75) - fracR * 0.5;
      return IsometricGrid.axialRound(fracQ, fracR);
    }

    const halfW = tw * 0.5;
    const halfH = th * 0.5;
    const fracQ = (worldX / halfW + worldY / halfH) * 0.5;
    const fracR = (worldY / halfH - worldX / halfW) * 0.5;
    return {
      q: Math.round(fracQ),
      r: Math.round(fracR),
    };
  }

  static axialRound(fracQ, fracR) {
    const fracS = -fracQ - fracR;
    let q = Math.round(fracQ);
    let r = Math.round(fracR);
    let s = Math.round(fracS);

    const qDiff = Math.abs(q - fracQ);
    const rDiff = Math.abs(r - fracR);
    const sDiff = Math.abs(s - fracS);

    if (qDiff > rDiff && qDiff > sDiff) {
      q = -r - s;
    } else if (rDiff > sDiff) {
      r = -q - s;
    } else {
      s = -q - r;
    }
    return { q: q === 0 ? 0 : q, r: r === 0 ? 0 : r };
  }

  getDirections(includeDiagonals = false) {
    if (this.topology === 'hex-isometric') {
      return HEX_DIRECTIONS;
    }
    return includeDiagonals ? SQUARE_DIAGONAL_DIRECTIONS : SQUARE_CARDINAL_DIRECTIONS;
  }

  getNeighbors(q, r, includeDiagonals = false) {
    const dirs = this.getDirections(includeDiagonals);
    return dirs.map((d) => ({
      q: q + d.dq,
      r: r + d.dr,
      direction: d.name,
    }));
  }

  areNeighbors(q1, r1, q2, r2, includeDiagonals = false) {
    return this.distance(q1, r1, q2, r2, includeDiagonals) === 1;
  }

  /**
   * Computes grid distance between two tiles (Blueprint §6.2).
   * In hex-isometric mode, uses axial cube distance; in square-isometric, uses Manhattan (or Chebyshev if diagonal).
   */
  distance(q1, r1, q2, r2, includeDiagonals = false) {
    const dq = q2 - q1;
    const dr = r2 - r1;
    if (this.topology === 'hex-isometric') {
      return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
    }
    if (includeDiagonals) {
      return Math.max(Math.abs(dq), Math.abs(dr));
    }
    return Math.abs(dq) + Math.abs(dr);
  }

  /**
   * Rotates a relative tile offset (dq, dr) around (0, 0).
   * In hex-isometric mode: 1 step = 60° clockwise in cube coordinates.
   * In square-isometric mode: 1 step = 90° clockwise.
   */
  rotateOffset(dq, dr, steps = 1) {
    const mod = this.topology === 'hex-isometric' ? 6 : 4;
    const normalized = ((steps % mod) + mod) % mod;
    let curQ = dq;
    let curR = dr;

    for (let i = 0; i < normalized; i += 1) {
      if (this.topology === 'hex-isometric') {
        // Cube coords: x = q, z = r, y = -q - r
        // 60 deg CW rotation: (x, y, z) -> (-z, -x, -y) => newQ = -r, newR = q + r
        const nextQ = -curR;
        const nextR = curQ + curR;
        curQ = nextQ;
        curR = nextR;
      } else {
        const nextQ = -curR;
        const nextR = curQ;
        curQ = nextQ;
        curR = nextR;
      }
    }
    return {
      dq: curQ === 0 ? 0 : curQ,
      dr: curR === 0 ? 0 : curR,
    };
  }

  /**
   * Returns integer-snapped polygon vertices for rendering a tile at (q, r, elevation).
   */
  getTilePolygon(q, r, elevation = 0, camera = null, scale = 1.0) {
    const center = this.gridToScreen(q, r, elevation, camera);
    const zoom = (camera && Number.isFinite(camera.zoom) ? camera.zoom : 1.0) * scale;
    const rx = (this.tileWidth * 0.5) * zoom;
    const ry = (this.tileHeight * 0.5) * zoom;

    if (this.topology === 'hex-isometric') {
      // Pointy-top isometric hexagon vertices
      const angles = [
        -Math.PI / 2,
        -Math.PI / 6,
        Math.PI / 6,
        Math.PI / 2,
        (5 * Math.PI) / 6,
        (7 * Math.PI) / 6,
      ];
      return angles.map((angle) => ({
        x: Math.round(center.rawX + Math.cos(angle) * rx * 0.88),
        y: Math.round(center.rawY + Math.sin(angle) * ry * 0.96),
      }));
    }

    // Square-isometric diamond vertices (Top, Right, Bottom, Left)
    return [
      { x: Math.round(center.rawX), y: Math.round(center.rawY - ry) },
      { x: Math.round(center.rawX + rx), y: Math.round(center.rawY) },
      { x: Math.round(center.rawX), y: Math.round(center.rawY + ry) },
      { x: Math.round(center.rawX - rx), y: Math.round(center.rawY) },
    ];
  }

  /**
   * Painter's algorithm Z-order comparator for back-to-front isometric rendering (Blueprint §4.1).
   */
  compareDepth(itemA, itemB) {
    const depthA = this.topology === 'hex-isometric'
      ? (itemA.r + itemA.q * 0.05)
      : (itemA.q + itemA.r);
    const depthB = this.topology === 'hex-isometric'
      ? (itemB.r + itemB.q * 0.05)
      : (itemB.q + itemB.r);

    if (Math.abs(depthA - depthB) > 1e-4) {
      return depthA - depthB;
    }
    const elevA = itemA.elevation || 0;
    const elevB = itemB.elevation || 0;
    if (elevA !== elevB) {
      return elevA - elevB;
    }
    const layerA = itemA.layerOrder || 0;
    const layerB = itemB.layerOrder || 0;
    if (layerA !== layerB) {
      return layerA - layerB;
    }
    return (itemA.q || 0) - (itemB.q || 0);
  }
}
