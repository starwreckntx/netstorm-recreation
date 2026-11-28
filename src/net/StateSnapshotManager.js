// Deterministic World Snapshot Save / Load & Replay Scrubbing — Design §5, §8
// Serializes and restores the full ECS World + IsometricGrid + Economy + Progression +
// Bridge Queue + Lockstep Command Log + AI Siege Planner + Tutorial Coach state
// to/from JSON snapshots for instant Gate/Checkpoint bookmarking and time-travel scrubbing.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig, updateSteerConfig } from '../config/steerConfig.js';
import { getScenarioSpec } from '../world/CampaignScenarios.js';

export class StateSnapshotManager {
  constructor(worldOrSession, grid = null, options = {}) {
    if (worldOrSession && worldOrSession.world) {
      this.session = worldOrSession;
      this.world = worldOrSession.world;
      this.grid = grid || worldOrSession.grid || this.world.getResource('grid');
    } else {
      this.session = null;
      this.world = worldOrSession;
      this.grid = grid || (this.world ? this.world.getResource('grid') : null);
    }

    this.maxSnapshots = options.maxSnapshots ?? 32;
    this.snapshots = [];
    this.namedCheckpoints = new Map();
    this.nextSnapshotSeq = 1;

    if (this.world) {
      this.world.setResource('snapshotManager', this);
    }
  }

  /**
   * Computes a deterministic FNV-1a 32-bit state hash across entities, economy, and progression.
   */
  computeChecksum(world = this.world) {
    const lockstep = world.getResource('lockstep');
    let hash = 0x811c9dc5;
    const feed = (str) => {
      for (let i = 0; i < str.length; i += 1) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
    };

    const baseHash = lockstep ? lockstep.computeStateChecksum() : `tick:${world.tickCount}`;
    feed(`${baseHash};`);

    const econ = world.getResource('economy');
    if (econ) {
      feed(`P_CR:${Math.floor(econ.player?.crystals || 0)};E_CR:${Math.floor(econ.enemy?.crystals || 0)};`);
      if (econ.enemy2) {
        feed(`E2_CR:${Math.floor(econ.enemy2.crystals || 0)};`);
      }
    }
    const prog = world.getResource('progression');
    if (prog) {
      feed(`P_T:${prog.player?.tier || 1}:${prog.player?.bindings || 0};E_T:${prog.enemy?.tier || 1}:${prog.enemy?.bindings || 0};`);
      if (prog.enemy2 && (prog.enemy2.tier > 1 || prog.enemy2.bindings > 0)) {
        feed(`E2_T:${prog.enemy2.tier}:${prog.enemy2.bindings};`);
      }
    }

    return (`00000000${hash.toString(16)}`).slice(-8);
  }

  /**
   * Captures a full deterministic snapshot of the current world, grid, resources, and systems.
   */
  createSnapshot(label = 'checkpoint') {
    const world = this.world;
    const grid = this.grid || world.getResource('grid');
    if (!world) {
      throw new Error('StateSnapshotManager requires an active World instance');
    }

    const bridgeSys = world.getResource('bridgeSystem');
    const lockstep = world.getResource('lockstep');
    const aiPlanner = world.getResource('aiSiegePlanner');
    const aiPlannerEnemy2 = world.getResource('aiSiegePlanner_enemy2');
    const tutorialSys = world.getResource('tutorialSystem');
    const combatSys = world.getResource('combatSystem');
    const progSys = world.getResource('progressionSystem');
    const aspectSpellSys = world.getResource('aspectSpellSystem');
    const weatherSys = world.getResource('weatherSystem');

    const tileIndex = world.getResource('tileIndex');
    const islands = world.getResource('islands');
    const scenario = world.getResource('scenario');

    const snapshot = {
      version: '1.0.0',
      id: `snap_${this.nextSnapshotSeq++}`,
      label: String(label || 'checkpoint'),
      createdAt: Date.now(),
      tick: world.tickCount,
      elapsedTime: world.elapsedTime,
      checksum: this.computeChecksum(world),
      steer: JSON.parse(JSON.stringify(steerConfig)),
      grid: grid
        ? {
            topology: grid.topology,
            customTopology: grid.customTopology,
            tileWidth: grid.tileWidth,
            tileHeight: grid.tileHeight,
            elevationStep: grid.elevationStep,
          }
        : null,
      world: world.serialize(),
      resources: {
        economy: JSON.parse(JSON.stringify(world.getResource('economy') || null)),
        progression: JSON.parse(JSON.stringify(world.getResource('progression') || null)),
        matchResult: JSON.parse(JSON.stringify(world.getResource('matchResult') || null)),
        scenarioId: scenario ? scenario.id : (steerConfig.activeScenario || 'mission_1_stone_haven'),
        islands: islands ? JSON.parse(JSON.stringify(Array.from(islands.entries()))) : [],
        tileIndex: tileIndex ? JSON.parse(JSON.stringify(Array.from(tileIndex.entries()))) : [],
      },
      systems: {
        bridge: bridgeSys
          ? {
              pieceQueue: JSON.parse(JSON.stringify(bridgeSys.pieceQueue)),
              rotationSteps: bridgeSys.rotationSteps,
              placedGroupCounter: bridgeSys.placedGroupCounter,
              rngState: typeof bridgeSys.rng?.getState === 'function' ? bridgeSys.rng.getState() : null,
            }
          : null,
        lockstep: lockstep
          ? {
              commandLog: JSON.parse(JSON.stringify(lockstep.commandLog)),
              nextSeq: lockstep.nextSeq,
            }
          : null,
        aiSiegePlanner: aiPlanner ? aiPlanner.serialize() : null,
        aiSiegePlannerEnemy2: aiPlannerEnemy2 ? aiPlannerEnemy2.serialize() : null,
        tutorial: tutorialSys ? tutorialSys.serialize() : null,
        combat: combatSys
          ? {
              activeProjectiles: JSON.parse(JSON.stringify(combatSys.activeProjectiles || [])),
            }
          : null,
        progressionSystem: progSys
          ? {
              aiDecisionTimer: progSys.aiDecisionTimer,
            }
          : null,
        aspectSpellSystem: aspectSpellSys ? aspectSpellSys.serialize() : null,
        weatherSystem: weatherSys ? weatherSys.serialize() : null,
      },
    };

    this.snapshots.push(snapshot);
    if (this.snapshots.length > this.maxSnapshots) {
      this.snapshots.shift();
    }
    this.namedCheckpoints.set(snapshot.label, snapshot);

    world.emit('snapshot:saved', {
      id: snapshot.id,
      label: snapshot.label,
      tick: snapshot.tick,
      checksum: snapshot.checksum,
    });

    return snapshot;
  }

  /**
   * Resolves a snapshot by object, ID, label, or `'latest'`.
   */
  resolveSnapshot(snapshotOrIdOrLabel = 'latest') {
    if (!snapshotOrIdOrLabel || snapshotOrIdOrLabel === 'latest') {
      return this.snapshots.length > 0 ? this.snapshots[this.snapshots.length - 1] : null;
    }
    if (typeof snapshotOrIdOrLabel === 'object' && snapshotOrIdOrLabel.world) {
      return snapshotOrIdOrLabel;
    }
    const key = String(snapshotOrIdOrLabel);
    if (this.namedCheckpoints.has(key)) {
      return this.namedCheckpoints.get(key);
    }
    return this.snapshots.find((s) => s.id === key || s.label === key) || null;
  }

  /**
   * Restores a previously captured snapshot back into the live ECS World, Grid, and Systems.
   */
  restoreSnapshot(snapshotOrIdOrLabel = 'latest', options = {}) {
    const snapshot = this.resolveSnapshot(snapshotOrIdOrLabel);
    if (!snapshot || !snapshot.world || !Array.isArray(snapshot.world.entities)) {
      throw new Error('Invalid or missing state snapshot to restore');
    }

    const world = this.world;
    const grid = this.grid || world.getResource('grid');
    const prevTopology = grid ? grid.topology : steerConfig.gridTopology;

    // 1. Restore Steer & Grid Topology
    if (snapshot.steer) {
      const nextSteer = JSON.parse(JSON.stringify(snapshot.steer));
      if (options.preserveTopology) {
        nextSteer.gridTopology = prevTopology;
      }
      updateSteerConfig(nextSteer);
    }
    if (grid && snapshot.grid && !options.preserveTopology) {
      if (snapshot.grid.customTopology) {
        grid.customTopology = snapshot.grid.customTopology;
      } else {
        grid.customTopology = null;
      }
    }

    // 2. Restore ECS Entities & Component Stores
    world.deserialize(snapshot.world);

    // 3. Restore World Resources (economy, progression, matchResult, scenario, islands, tileIndex)
    const res = snapshot.resources || {};
    if (res.economy) {
      world.setResource('economy', JSON.parse(JSON.stringify(res.economy)));
    }
    if (res.progression) {
      world.setResource('progression', JSON.parse(JSON.stringify(res.progression)));
    }
    if (res.matchResult) {
      world.setResource('matchResult', JSON.parse(JSON.stringify(res.matchResult)));
    } else {
      world.resources.delete('matchResult');
    }
    if (res.scenarioId) {
      world.setResource('scenario', getScenarioSpec(res.scenarioId));
    }

    const restoredIslands = new Map();
    if (Array.isArray(res.islands)) {
      for (const [k, v] of res.islands) {
        restoredIslands.set(k, JSON.parse(JSON.stringify(v)));
      }
    }
    world.setResource('islands', restoredIslands);

    const restoredTileIndex = new Map();
    if (Array.isArray(res.tileIndex) && res.tileIndex.length > 0) {
      for (const [k, v] of res.tileIndex) {
        restoredTileIndex.set(k, JSON.parse(JSON.stringify(v)));
      }
    } else {
      this._rebuildTileIndexFromEntities(world, restoredTileIndex);
    }
    world.setResource('tileIndex', restoredTileIndex);

    // 4. Restore System State
    const sys = snapshot.systems || {};
    const bridgeSys = world.getResource('bridgeSystem');
    if (bridgeSys && sys.bridge) {
      bridgeSys.pieceQueue = JSON.parse(JSON.stringify(sys.bridge.pieceQueue || []));
      bridgeSys.rotationSteps = Number(sys.bridge.rotationSteps) || 0;
      bridgeSys.placedGroupCounter = Number(sys.bridge.placedGroupCounter) || 1;
      if (sys.bridge.rngState !== null && typeof bridgeSys.rng?.setState === 'function') {
        bridgeSys.rng.setState(sys.bridge.rngState);
      }
      bridgeSys.recomputeConnectivity(world);
    }

    const lockstep = world.getResource('lockstep');
    if (lockstep && sys.lockstep) {
      lockstep.commandLog = JSON.parse(JSON.stringify(sys.lockstep.commandLog || []));
      lockstep.nextSeq = Number(sys.lockstep.nextSeq) || 1;
    }

    const aiPlanner = world.getResource('aiSiegePlanner');
    if (aiPlanner && sys.aiSiegePlanner) {
      aiPlanner.deserialize(sys.aiSiegePlanner);
    }
    const aiPlannerEnemy2 = world.getResource('aiSiegePlanner_enemy2');
    if (aiPlannerEnemy2 && sys.aiSiegePlannerEnemy2) {
      aiPlannerEnemy2.deserialize(sys.aiSiegePlannerEnemy2);
    }

    const tutorialSys = world.getResource('tutorialSystem');
    if (tutorialSys && sys.tutorial) {
      tutorialSys.deserialize(sys.tutorial);
    }

    const combatSys = world.getResource('combatSystem');
    if (combatSys && sys.combat) {
      combatSys.activeProjectiles = JSON.parse(JSON.stringify(sys.combat.activeProjectiles || []));
    }

    const progSys = world.getResource('progressionSystem');
    if (progSys && sys.progressionSystem) {
      progSys.aiDecisionTimer = Number(sys.progressionSystem.aiDecisionTimer) || 0;
    }

    const aspectSpellSys = world.getResource('aspectSpellSystem');
    if (aspectSpellSys && sys.aspectSpellSystem) {
      aspectSpellSys.deserialize(sys.aspectSpellSystem);
    }

    const weatherSys = world.getResource('weatherSystem');
    if (weatherSys && sys.weatherSystem) {
      weatherSys.deserialize(sys.weatherSystem);
    }

    const energySys = world.getResource('energySystem');
    if (energySys) {
      energySys.update(world);
    }

    const navSys = world.getResource('navigationSystem');
    const activeTopology = grid ? grid.topology : steerConfig.gridTopology;
    if (navSys && (options.preserveTopology || (snapshot.grid && snapshot.grid.topology !== activeTopology))) {
      navSys.topologyDirty = true;
    }

    // Refresh session entity handle references if attached to a session
    if (this.session) {
      for (const pid of world.query(['Warden'])) {
        const pr = world.getComponent(pid, 'Warden');
        if (pr.owner === 'player') this.session.playerWardenId = pid;
        if (pr.owner === 'enemy') this.session.enemyWardenId = pid;
        if (pr.owner === 'enemy2') this.session.enemy2WardenId = pid;
      }
      for (const gid of world.query(['ResourceGatherer'])) {
        if (world.hasComponent(gid, 'Warden')) continue;
        const rg = world.getComponent(gid, 'ResourceGatherer');
        if (rg.owner === 'player') {
          this.session.playerHaulerId = gid;
          break;
        }
      }
    }

    const checksum = this.computeChecksum(world);
    world.emit('snapshot:restored', {
      id: snapshot.id,
      label: snapshot.label,
      tick: world.tickCount,
      checksum,
      expectedChecksum: snapshot.checksum,
    });

    return {
      ok: true,
      id: snapshot.id,
      label: snapshot.label,
      tick: world.tickCount,
      elapsedTime: world.elapsedTime,
      checksum,
      expectedChecksum: snapshot.checksum,
      checksumMatch: checksum === snapshot.checksum,
    };
  }

  _rebuildTileIndexFromEntities(world, tileIndex) {
    const ensureRec = (q, r) => {
      const key = tileKey(q, r);
      let rec = tileIndex.get(key);
      if (!rec) {
        rec = {
          q,
          r,
          islandId: null,
          islandTileId: null,
          bridgeTileId: null,
          ventId: null,
          structureId: null,
        };
        tileIndex.set(key, rec);
      }
      return rec;
    };

    for (const id of world.query(['Position', 'IslandTile'])) {
      const pos = world.getComponent(id, 'Position');
      const it = world.getComponent(id, 'IslandTile');
      const rec = ensureRec(pos.q, pos.r);
      rec.islandId = it.islandId;
      rec.islandTileId = id;
    }
    for (const id of world.query(['Position', 'BridgeTile'])) {
      const pos = world.getComponent(id, 'Position');
      const rec = ensureRec(pos.q, pos.r);
      rec.bridgeTileId = id;
    }
    for (const id of world.query(['Position', 'AetherVent'])) {
      const pos = world.getComponent(id, 'Position');
      const rec = ensureRec(pos.q, pos.r);
      rec.ventId = id;
    }
    for (const id of world.query(['Position', 'Structure'])) {
      const pos = world.getComponent(id, 'Position');
      const rec = ensureRec(pos.q, pos.r);
      rec.structureId = id;
    }
  }

  /**
   * Serializes a snapshot (or creates one if none exist) into a JSON string.
   */
  exportJSON(snapshotOrIdOrLabel = 'latest') {
    let snap = this.resolveSnapshot(snapshotOrIdOrLabel);
    if (!snap) {
      snap = this.createSnapshot('auto_export');
    }
    return JSON.stringify(snap);
  }

  /**
   * Parses a JSON snapshot string, records it, and restores it into the World.
   */
  importJSON(jsonString) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      throw new Error('Snapshot JSON string must be non-empty');
    }
    let parsed = null;
    try {
      parsed = JSON.parse(jsonString);
    } catch (err) {
      throw new Error(`Failed to parse snapshot JSON: ${err.message}`);
    }
    if (!parsed || !parsed.world || !Array.isArray(parsed.world.entities)) {
      throw new Error('Invalid snapshot schema: missing world.entities array');
    }
    this.snapshots.push(parsed);
    if (parsed.label) {
      this.namedCheckpoints.set(parsed.label, parsed);
    }
    return this.restoreSnapshot(parsed);
  }

  /**
   * Scrubs simulation state to the saved snapshot closest to `targetTick`.
   */
  scrubToTick(targetTick) {
    if (this.snapshots.length === 0) {
      return { ok: false, reason: 'No snapshots recorded for replay scrubbing' };
    }
    let best = this.snapshots[0];
    let bestDiff = Math.abs(best.tick - targetTick);
    for (const snap of this.snapshots) {
      const diff = Math.abs(snap.tick - targetTick);
      if (diff < bestDiff) {
        best = snap;
        bestDiff = diff;
      }
    }
    return this.restoreSnapshot(best);
  }

  listSnapshots() {
    return this.snapshots.map((s) => ({
      id: s.id,
      label: s.label,
      tick: s.tick,
      elapsedTime: s.elapsedTime,
      checksum: s.checksum,
    }));
  }
}
