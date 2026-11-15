// Deterministic World Snapshot Save / Load & Replay Scrubbing — Blueprint §5, §8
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
    }
    const prog = world.getResource('progression');
    if (prog) {
      feed(`P_T:${prog.player?.tier || 1}:${prog.player?.sacrifices || 0};E_T:${prog.enemy?.tier || 1}:${prog.enemy?.sacrifices || 0};`);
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
    const tutorialSys = world.getResource('tutorialSystem');
    const combatSys = world.getResource('combatSystem');
    const progSys = world.getResource('progressionSystem');
    const furySpellSys = world.getResource('furySpellSystem');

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
        scenarioId: scenario ? scenario.id : (steerConfig.activeScenario || 'mission_1_sun_sanctuary'),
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
        furySpellSystem: furySpellSys ? furySpellSys.serialize() : null,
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

    const furySpellSys = world.getResource('furySpellSystem');
    if (furySpellSys && sys.furySpellSystem) {
      furySpellSys.deserialize(sys.furySpellSystem);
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
      for (const pid of world.query(['Priest'])) {
        const pr = world.getComponent(pid, 'Priest');
        if (pr.owner === 'player') this.session.playerPriestId = pid;
        if (pr.owner === 'enemy') this.session.enemyPriestId = pid;
      }
      for (const gid of world.query(['ResourceGatherer'])) {
        if (world.hasComponent(gid, 'Priest')) continue;
        const rg = world.getComponent(gid, 'ResourceGatherer');
        if (rg.owner === 'player') {
          this.session.playerGolemId = gid;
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
          geyserId: null,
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
    for (const id of world.query(['Position', 'StormGeyser'])) {
      const pos = world.getComponent(id, 'Position');
      const rec = ensureRec(pos.q, pos.r);
      rec.geyserId = id;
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
