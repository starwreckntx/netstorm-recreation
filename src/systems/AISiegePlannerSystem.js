// Autonomous AI Bridge & Siege Planner System — Design §6.4
// Gives the enemy faction spatial evaluation across both hex-isometric and
// square-isometric topologies so it actively spans bridges toward Aether Vents
// and the player's haven, constructs generators and offensive towers along
// its advancing network, and dispatches capture transports when the player's
// Warden is stunned. Governed by steerConfig.aiDifficulty.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import { BRIDGE_PIECE_CATALOG } from './BridgeBuildingSystem.js';
import {
  canConstructStructure,
  constructStructure,
} from './EnergyManagementSystem.js';
import {
  addAetherShards,
  getAetherShards,
  spendAetherShards,
} from './ResourceGatheringSystem.js';

export const AI_DIFFICULTY_PROFILES = {
  relaxed: {
    id: 'relaxed',
    label: 'Relaxed (Novice Sky)',
    decisionInterval: 7.5,
    crystalBonusPerCycle: 15,
    minReserveCrystals: 80,
    maxTowers: 3,
    bridgeCostDiscount: 0,
  },
  standard: {
    id: 'standard',
    label: 'Standard (Squall Tactician)',
    decisionInterval: 4.5,
    crystalBonusPerCycle: 35,
    minReserveCrystals: 40,
    maxTowers: 5,
    bridgeCostDiscount: 4,
  },
  aggressive: {
    id: 'aggressive',
    label: 'Aggressive (Tempest Warlord)',
    decisionInterval: 2.4,
    crystalBonusPerCycle: 65,
    minReserveCrystals: 15,
    maxTowers: 8,
    bridgeCostDiscount: 8,
  },
};

export class AISiegePlannerSystem {
  constructor(grid, pathfinder, options = {}) {
    this.name = 'AISiegePlannerSystem';
    this.grid = grid;
    this.pathfinder = pathfinder;
    this.owner = options.owner || 'enemy';
    this.aiEnabled = options.aiEnabled !== undefined ? Boolean(options.aiEnabled) : true;
    this.decisionTimer = 0;
    this.lastActionType = null;
    this.decisionHistory = [];
  }

  init(world) {
    if (this.owner === 'enemy') {
      world.setResource('aiSiegePlanner', this);
    } else {
      world.setResource(`aiSiegePlanner_${this.owner}`, this);
    }
  }

  getDifficultyProfile() {
    const key = steerConfig.aiDifficulty || 'standard';
    return AI_DIFFICULTY_PROFILES[key] || AI_DIFFICULTY_PROFILES.standard;
  }

  getEnemyFaction(world) {
    const economy = world.getResource('economy');
    if (economy && economy[this.owner] && economy[this.owner].faction) {
      return economy[this.owner].faction;
    }
    for (const pid of world.query(['Warden'])) {
      const pr = world.getComponent(pid, 'Warden');
      if (pr && pr.owner === this.owner) return pr.faction || 'thunder';
    }
    return 'thunder';
  }

  /**
   * Collects the AI's current frontier tiles (rim island tiles + active bridge tiles)
   * and identifies primary (player haven/warden) and stepping-stone (aether vent) targets.
   */
  findStrategicObjectives(world) {
    const frontierTiles = [];
    const aiIslandIds = new Set();
    const islandTileIds = world.query(['Position', 'IslandTile']);

    for (const tid of islandTileIds) {
      const it = world.getComponent(tid, 'IslandTile');
      if (it.owner === this.owner) {
        aiIslandIds.add(it.islandId);
      }
    }

    for (const bid of world.query(['Position', 'BridgeTile'])) {
      const bt = world.getComponent(bid, 'BridgeTile');
      const pos = world.getComponent(bid, 'Position');
      if (bt.owner === this.owner && bt.state !== 'crumbling') {
        frontierTiles.push({ q: pos.q, r: pos.r, kind: 'bridge', state: bt.state });
        for (const cid of bt.connectedIslandIds || []) {
          aiIslandIds.add(cid);
        }
      }
    }

    for (const tid of islandTileIds) {
      const it = world.getComponent(tid, 'IslandTile');
      const pos = world.getComponent(tid, 'Position');
      if (it.owner === this.owner || (it.owner === 'neutral' && aiIslandIds.has(it.islandId))) {
        if (it.isRim) {
          frontierTiles.push({ q: pos.q, r: pos.r, kind: 'rim', islandId: it.islandId });
        }
      }
    }

    // Locate Player primary target (Altar -> Warden -> Player Island center)
    let primaryTarget = { q: -8, r: 3, label: 'player_haven' };
    for (const aid of world.query(['Position', 'Altar'])) {
      const altar = world.getComponent(aid, 'Altar');
      if (altar.owner === 'player') {
        const pos = world.getComponent(aid, 'Position');
        primaryTarget = { q: pos.q, r: pos.r, label: 'player_altar' };
        break;
      }
    }
    for (const pid of world.query(['Position', 'Warden'])) {
      const pr = world.getComponent(pid, 'Warden');
      if (pr.owner === 'player') {
        const pos = world.getComponent(pid, 'Position');
        primaryTarget = { q: pos.q, r: pos.r, label: 'player_warden', wardenId: pid, state: pr.state };
        break;
      }
    }

    // Locate neutral/unconnected Aether Vent islands as stepping stones
    const tileIndex = world.getResource('tileIndex') || new Map();
    const ventTargets = [];
    for (const gid of world.query(['Position', 'AetherVent'])) {
      const vent = world.getComponent(gid, 'AetherVent');
      if (!vent || vent.crystals < 50) continue;
      const gPos = world.getComponent(gid, 'Position');
      const rec = tileIndex.get(tileKey(gPos.q, gPos.r));
      const islandId = rec ? rec.islandId : null;
      if (islandId && !aiIslandIds.has(islandId)) {
        ventTargets.push({
          q: gPos.q,
          r: gPos.r,
          islandId,
          crystals: vent.crystals,
          label: `vent_island_${islandId}`,
        });
      }
    }

    // Pick closest stepping-stone vent if one lies between AI frontier and player haven
    let activeTarget = primaryTarget;
    if (frontierTiles.length > 0 && ventTargets.length > 0) {
      let bestVent = null;
      let bestDist = Infinity;
      for (const gt of ventTargets) {
        for (const f of frontierTiles) {
          const d = this.grid.distance(f.q, f.r, gt.q, gt.r);
          if (d < bestDist) {
            bestDist = d;
            bestVent = gt;
          }
        }
      }
      if (bestVent) {
        activeTarget = bestVent;
      }
    }

    return {
      frontierTiles,
      primaryTarget,
      ventTargets,
      activeTarget,
      aiIslandIds: Array.from(aiIslandIds),
    };
  }

  /**
   * Evaluates candidate bridge placements in the active grid topology (hex-isometric or square-isometric)
   * and scores them by distance reduction toward `activeTarget` and `primaryTarget`.
   */
  evaluateBridgeCandidates(world) {
    const bridgeSys = world.getResource('bridgeSystem');
    if (!bridgeSys) return [];

    const { frontierTiles, activeTarget, primaryTarget, aiIslandIds } = this.findStrategicObjectives(world);
    if (frontierTiles.length === 0) return [];

    const tileIndex = world.getResource('tileIndex') || new Map();
    const candidateAnchors = new Map();

    let currentMinDistActive = Infinity;
    let currentMinDistPrimary = Infinity;
    for (const f of frontierTiles) {
      const da = this.grid.distance(f.q, f.r, activeTarget.q, activeTarget.r);
      if (da < currentMinDistActive) currentMinDistActive = da;
      const dp = this.grid.distance(f.q, f.r, primaryTarget.q, primaryTarget.r);
      if (dp < currentMinDistPrimary) currentMinDistPrimary = dp;

      for (const n of this.grid.getNeighbors(f.q, f.r)) {
        const key = tileKey(n.q, n.r);
        const existing = tileIndex.get(key);
        if (!existing || (!existing.islandTileId && !existing.bridgeTileId)) {
          candidateAnchors.set(key, { q: n.q, r: n.r });
        }
      }
    }

    const mod = this.grid.topology === 'hex-isometric' ? 6 : 4;
    const candidatePieces = BRIDGE_PIECE_CATALOG.filter((p) =>
      p.id === 'span_2' || p.id === 'bend_l' || p.id === 'span_3' || p.id === 'pad_single'
    );

    const scoredCandidates = [];

    for (const anchor of candidateAnchors.values()) {
      for (const piece of candidatePieces) {
        const maxRot = piece.offsets.length === 1 ? 1 : mod;
        for (let rot = 0; rot < maxRot; rot += 1) {
          const check = bridgeSys.canPlacePiece(world, anchor.q, anchor.r, piece, rot);
          if (!check.valid) continue;

          let minPieceDistActive = Infinity;
          let minPieceDistPrimary = Infinity;
          for (const c of check.coords) {
            const da = this.grid.distance(c.q, c.r, activeTarget.q, activeTarget.r);
            if (da < minPieceDistActive) minPieceDistActive = da;
            const dp = this.grid.distance(c.q, c.r, primaryTarget.q, primaryTarget.r);
            if (dp < minPieceDistPrimary) minPieceDistPrimary = dp;
          }

          const gainActive = currentMinDistActive - minPieceDistActive;
          const gainPrimary = currentMinDistPrimary - minPieceDistPrimary;
          if (gainActive <= 0 && gainPrimary <= 0) continue;

          let newIslandBonus = 0;
          for (const tid of check.touchedIslandIds || []) {
            if (!aiIslandIds.includes(tid)) {
              newIslandBonus += 25;
            }
          }

          const crackedPenalty = check.touchesCrackedBridge ? -2.5 : 0;
          const lengthBonus = check.coords.length * 1.2;
          const score = gainActive * 8 + gainPrimary * 5 + newIslandBonus + lengthBonus + crackedPenalty;

          scoredCandidates.push({
            q: anchor.q,
            r: anchor.r,
            piece,
            rotationSteps: rot,
            coords: check.coords,
            score: Math.round(score * 100) / 100,
            targetLabel: activeTarget.label,
          });
        }
      }
    }

    scoredCandidates.sort((a, b) => b.score - a.score);
    return scoredCandidates;
  }

  /**
   * Evaluates buildable AI island and bridge tiles to place Aether Generators (to power unpowered
   * towers or extend the bridge power grid) and Aspect Offensive Towers facing the player.
   */
  evaluateStructureCandidates(world) {
    const profile = this.getDifficultyProfile();
    const faction = this.getEnemyFaction(world);
    const { primaryTarget, aiIslandIds } = this.findStrategicObjectives(world);

    // Collect all buildable tiles belonging to AI (island tiles + connected neutral island tiles + non-crumbling bridge tiles)
    const buildableSites = [];
    for (const tid of world.query(['Position', 'IslandTile'])) {
      const it = world.getComponent(tid, 'IslandTile');
      const eligibleIsland = it.owner === this.owner || (it.owner === 'neutral' && aiIslandIds.includes(it.islandId));
      if (!eligibleIsland || !it.buildable) continue;
      const pos = world.getComponent(tid, 'Position');
      if (canConstructStructure(world, this.grid, pos.q, pos.r, 'tower', this.owner).valid) {
        buildableSites.push({ q: pos.q, r: pos.r, onBridge: false, isRim: it.isRim });
      }
    }
    for (const bid of world.query(['Position', 'BridgeTile'])) {
      const bt = world.getComponent(bid, 'BridgeTile');
      if (bt.owner !== this.owner || bt.state === 'crumbling') continue;
      const pos = world.getComponent(bid, 'Position');
      if (canConstructStructure(world, this.grid, pos.q, pos.r, 'tower', this.owner).valid) {
        buildableSites.push({ q: pos.q, r: pos.r, onBridge: true, isRim: false });
      }
    }

    if (buildableSites.length === 0) return [];

    // Inspect existing AI EnergySources and EnergyConsumers
    const aiSources = [];
    for (const sid of world.query(['Position', 'EnergySource'])) {
      const src = world.getComponent(sid, 'EnergySource');
      if (src.owner === this.owner) {
        const pos = world.getComponent(sid, 'Position');
        aiSources.push({ id: sid, q: pos.q, r: pos.r, radius: src.radius, load: src.poweredConsumers.length, output: src.output });
      }
    }

    const unpoweredConsumers = [];
    let aiTowerCount = 0;
    for (const cid of world.query(['Position', 'Structure'])) {
      const st = world.getComponent(cid, 'Structure');
      if (st.owner !== this.owner) continue;
      if (st.structureType === 'tower') aiTowerCount += 1;
      const ec = world.getComponent(cid, 'EnergyConsumer');
      if (ec && !ec.powered) {
        const pos = world.getComponent(cid, 'Position');
        unpoweredConsumers.push({ id: cid, q: pos.q, r: pos.r });
      }
    }

    const candidates = [];

    // Case A: An existing AI tower/barricade is unpowered -> high priority to place an Aether Generator within radius 3
    if (unpoweredConsumers.length > 0) {
      const targetConsumer = unpoweredConsumers[0];
      for (const site of buildableSites) {
        const dist = this.grid.distance(site.q, site.r, targetConsumer.q, targetConsumer.r);
        if (dist <= 3) {
          candidates.push({
            q: site.q,
            r: site.r,
            structureType: 'generator',
            faction: 'stone',
            onBridge: site.onBridge,
            score: 120 - dist * 5,
            reason: 'power_unpowered_structure',
          });
        }
      }
    }

    // Case B: Build offensive tower within radius of an active AI EnergySource facing primaryTarget
    if (aiTowerCount < profile.maxTowers) {
      for (const site of buildableSites) {
        const poweredBySource = aiSources.some(
          (src) => src.load < src.output && this.grid.distance(src.q, src.r, site.q, site.r) <= src.radius
        );
        if (!poweredBySource) continue;

        const distToPlayer = this.grid.distance(site.q, site.r, primaryTarget.q, primaryTarget.r);
        const bridgeBonus = site.onBridge ? 14 : (site.isRim ? 8 : 0);
        const score = 85 - distToPlayer * 2.5 + bridgeBonus;
        candidates.push({
          q: site.q,
          r: site.r,
          structureType: 'tower',
          faction,
          onBridge: site.onBridge,
          score: Math.round(score * 100) / 100,
          reason: site.onBridge ? 'forward_bridge_tower' : 'rim_defense_tower',
        });
      }
    }

    // Case C: Forward bridge generator to extend power radius along an advancing bridge
    for (const site of buildableSites) {
      if (!site.onBridge) continue;
      const alreadyCovered = aiSources.some((src) => this.grid.distance(src.q, src.r, site.q, site.r) <= 2);
      if (!alreadyCovered) {
        const distToPlayer = this.grid.distance(site.q, site.r, primaryTarget.q, primaryTarget.r);
        candidates.push({
          q: site.q,
          r: site.r,
          structureType: 'generator',
          faction: 'stone',
          onBridge: true,
          score: Math.round((72 - distToPlayer * 2) * 100) / 100,
          reason: 'forward_bridge_generator',
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
  }

  /**
   * Executes one AI planning & siege decision cycle.
   */
  executeDecisionCycle(world) {
    const profile = this.getDifficultyProfile();
    if (profile.crystalBonusPerCycle > 0) {
      addAetherShards(world, this.owner, profile.crystalBonusPerCycle);
    }

    // 1. Check if the opposing Warden is stunned and can be captured!
    const captureSys = world.getResource('wardenBindingSystem');
    const scenario = world.getResource('scenario');
    if (captureSys) {
      for (const pid of world.query(['Position', 'Warden'])) {
        const pr = world.getComponent(pid, 'Warden');
        if (!pr || pr.owner === this.owner || pr.state !== 'stunned') continue;
        if (scenario && scenario.rivalPact && pr.owner !== 'player') continue;
        const capRes = captureSys.dispatchCaptureTransport(world, this.owner, pid);
        if (capRes.ok) {
          return this._recordDecision(world, {
            action: 'DISPATCH_CAPTURE',
            wardenId: pid,
            transportId: capRes.transportId,
            difficulty: profile.id,
            topology: this.grid.topology,
          });
        }
      }
    }

    const crystals = getAetherShards(world, this.owner);
    const bridgeSys = world.getResource('bridgeSystem');
    const bridgeCandidates = this.evaluateBridgeCandidates(world);
    const structureCandidates = this.evaluateStructureCandidates(world);

    const aiBridgeCount = world.query(['BridgeTile']).filter((id) => {
      const bt = world.getComponent(id, 'BridgeTile');
      return bt && bt.owner === this.owner;
    }).length;

    const tryBuildStructure = () => {
      if (structureCandidates.length === 0) return null;
      const bestStruct = structureCandidates[0];
      const res = constructStructure(
        world,
        this.grid,
        bestStruct.q,
        bestStruct.r,
        bestStruct.structureType,
        {
          owner: this.owner,
          faction: bestStruct.faction,
        }
      );
      if (res.ok) {
        this.lastActionType = 'BUILD_STRUCTURE';
        return this._recordDecision(world, {
          action: 'BUILD_STRUCTURE',
          structureType: bestStruct.structureType,
          faction: bestStruct.faction,
          q: bestStruct.q,
          r: bestStruct.r,
          onBridge: bestStruct.onBridge,
          reason: bestStruct.reason,
          entityId: res.entityId,
          difficulty: profile.id,
          topology: this.grid.topology,
        });
      }
      return null;
    };

    const tryPlaceBridge = () => {
      if (!bridgeSys || bridgeCandidates.length === 0) return null;
      const bestBridge = bridgeCandidates[0];
      const cost = Math.max(8, (bestBridge.piece.cost || 20) - profile.bridgeCostDiscount);
      if (crystals < cost + profile.minReserveCrystals) return null;
      if (!spendAetherShards(world, this.owner, cost)) return null;

      const res = bridgeSys.placePiece(world, bestBridge.q, bestBridge.r, {
        piece: bestBridge.piece,
        rotationSteps: bestBridge.rotationSteps,
        owner: this.owner,
        keepQueue: true,
      });
      if (res.ok) {
        this.lastActionType = 'PLACE_BRIDGE';
        return this._recordDecision(world, {
          action: 'PLACE_BRIDGE',
          pieceId: bestBridge.piece.id,
          q: bestBridge.q,
          r: bestBridge.r,
          rotationSteps: bestBridge.rotationSteps,
          coords: res.coords,
          targetLabel: bestBridge.targetLabel,
          difficulty: profile.id,
          topology: this.grid.topology,
        });
      }
      return null;
    };

    // Alternate between bridge expansion and forward tower/generator construction
    const preferBridgeFirst = aiBridgeCount === 0 || this.lastActionType === 'BUILD_STRUCTURE';
    if (preferBridgeFirst) {
      const br = tryPlaceBridge();
      if (br) return br;
      const st = tryBuildStructure();
      if (st) return st;
    } else {
      const st = tryBuildStructure();
      if (st) return st;
      const br = tryPlaceBridge();
      if (br) return br;
    }

    return {
      action: 'IDLE',
      tick: world.tickCount,
      difficulty: profile.id,
      topology: this.grid.topology,
    };
  }

  _recordDecision(world, details) {
    const record = {
      tick: world.tickCount,
      time: world.elapsedTime,
      ...details,
    };
    this.decisionHistory.push(record);
    if (this.decisionHistory.length > 64) {
      this.decisionHistory.shift();
    }
    world.emit('ai:decision', record);
    return record;
  }

  getDecisionHistory() {
    return this.decisionHistory.slice();
  }

  serialize() {
    return {
      owner: this.owner,
      aiEnabled: this.aiEnabled,
      decisionTimer: this.decisionTimer,
      lastActionType: this.lastActionType,
      decisionHistory: JSON.parse(JSON.stringify(this.decisionHistory)),
    };
  }

  deserialize(data = {}) {
    if (data.owner) this.owner = data.owner;
    if (data.aiEnabled !== undefined) this.aiEnabled = Boolean(data.aiEnabled);
    this.decisionTimer = Number(data.decisionTimer) || 0;
    this.lastActionType = data.lastActionType || null;
    this.decisionHistory = Array.isArray(data.decisionHistory)
      ? JSON.parse(JSON.stringify(data.decisionHistory))
      : [];
  }

  update(world, dt) {
    if (!this.aiEnabled) return;
    const profile = this.getDifficultyProfile();
    this.decisionTimer += dt;
    if (this.decisionTimer < profile.decisionInterval) return;
    this.decisionTimer = 0;
    this.executeDecisionCycle(world);
  }
}
