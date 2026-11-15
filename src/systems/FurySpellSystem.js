// Elemental Fury Active Spells System — Blueprint §1, §2.1, §5
// Implements cooldown- and Storm Crystal / Sacrifice-driven active elemental powers:
//   - sun_flare: Solar strike that damages enemy structures/bridges in radius & boosts friendly generator output
//   - wind_cyclone: Gale vortex that slows/pushes enemy units in radius & hastens friendly Golems/Transports
//   - rain_blizzard: Frost surge that instantly solidifies friendly cracked/stabilizing bridges & freezes enemy towers
//   - thunder_judgement: Sky lightning strike that heavily damages enemy structures or stuns an enemy High Priest

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import { spendStormCrystals } from './ResourceGatheringSystem.js';

export const FURY_SPELL_CATALOG = {
  sun_flare: {
    id: 'sun_flare',
    faction: 'sun',
    name: 'Solar Flare Strike',
    cost: 120,
    cooldown: 12.0,
    radius: 2,
    damage: 110,
    generatorBoostOutput: 3,
    duration: 8.0,
    description: 'Damages enemy structures/bridges in radius and boosts friendly generator output.',
  },
  wind_cyclone: {
    id: 'wind_cyclone',
    faction: 'wind',
    name: 'Zephyr Gale Cyclone',
    cost: 110,
    cooldown: 10.0,
    radius: 3,
    slowFactor: 0.5,
    hasteMultiplier: 1.5,
    pushTiles: 1,
    duration: 6.0,
    description: 'Slows and pushes enemy units outward in radius while hastening friendly Golems & Transports.',
  },
  rain_blizzard: {
    id: 'rain_blizzard',
    faction: 'rain',
    name: 'Glacial Frost Surge',
    cost: 130,
    cooldown: 14.0,
    radius: 3,
    freezeDuration: 7.0,
    duration: 7.0,
    description: 'Instantly solidifies all friendly cracked/stabilizing bridges and freezes enemy towers in radius.',
  },
  thunder_judgement: {
    id: 'thunder_judgement',
    faction: 'thunder',
    name: 'Tempest Sky Judgement',
    cost: 150,
    cooldown: 16.0,
    radius: 2,
    structureDamage: 180,
    priestStunDamage: 999,
    duration: 4.0,
    description: 'Calls down sky lightning to heavily damage enemy structures and stun enemy High Priests in radius.',
  },
};

export const FACTION_DEFAULT_SPELL = {
  sun: 'sun_flare',
  wind: 'wind_cyclone',
  rain: 'rain_blizzard',
  thunder: 'thunder_judgement',
};

export function resolveSpellId(spellIdOrFaction) {
  if (!spellIdOrFaction || spellIdOrFaction === 'auto') {
    const defFac = steerConfig.defaultFaction || 'sun';
    return FACTION_DEFAULT_SPELL[defFac] || 'sun_flare';
  }
  if (FURY_SPELL_CATALOG[spellIdOrFaction]) {
    return spellIdOrFaction;
  }
  if (FACTION_DEFAULT_SPELL[spellIdOrFaction]) {
    return FACTION_DEFAULT_SPELL[spellIdOrFaction];
  }
  return null;
}

export class FurySpellSystem {
  constructor(grid) {
    this.name = 'FurySpellSystem';
    this.grid = grid;
    this.cooldowns = {
      player: {},
      enemy: {},
    };
    this.activeEffects = [];
    this.castHistory = [];
  }

  init(world) {
    this.world = world;
    world.setResource('furySpellSystem', this);
  }

  getCooldownRemaining(owner = 'player', spellId = 'sun_flare') {
    const resolved = resolveSpellId(spellId);
    const bucket = this.cooldowns[owner] || {};
    return Math.max(0, Number(bucket[resolved]) || 0);
  }

  _setCooldown(owner, spellId, seconds) {
    if (!this.cooldowns[owner]) {
      this.cooldowns[owner] = {};
    }
    this.cooldowns[owner][spellId] = Math.max(0, Number(seconds) || 0);
  }

  _registerTimedEffect(kind, owner, spellId, duration, entityIds) {
    if (!Array.isArray(entityIds) || entityIds.length === 0) return;
    const affectedSet = new Set(entityIds);
    for (let i = this.activeEffects.length - 1; i >= 0; i -= 1) {
      const existing = this.activeEffects[i];
      if (existing.kind !== kind) continue;
      existing.entityIds = existing.entityIds.filter((id) => !affectedSet.has(id));
      if (existing.entityIds.length === 0) {
        this.activeEffects.splice(i, 1);
      }
    }
    this.activeEffects.push({
      kind,
      owner,
      spellId,
      remaining: duration,
      entityIds: Array.from(affectedSet),
    });
  }

  _getEntityOwner(world, entityId) {
    const st = world.getComponent(entityId, 'Structure');
    if (st) return st.owner;
    const pr = world.getComponent(entityId, 'Priest');
    if (pr) return pr.owner;
    const rg = world.getComponent(entityId, 'ResourceGatherer');
    if (rg) return rg.owner;
    const bt = world.getComponent(entityId, 'BridgeTile');
    if (bt) return bt.owner;
    return null;
  }

  _getPotencyMultiplier(world, owner) {
    const prog = world.getResource('progression');
    if (!prog || !prog[owner]) return 1.0;
    const tier = Math.max(1, Number(prog[owner].tier) || 1);
    const sacrifices = Math.max(0, Number(prog[owner].sacrifices) || 0);
    return 1.0 + (tier - 1) * 0.2 + sacrifices * 0.1;
  }

  _canPushUnitToTile(world, q, r) {
    const tileIndex = world.getResource('tileIndex');
    if (!tileIndex) return false;
    const rec = tileIndex.get(tileKey(q, r));
    if (!rec) return false;
    if (rec.structureId && world.hasEntity(rec.structureId)) return false;
    if (rec.geyserId && world.hasEntity(rec.geyserId)) return false;
    if (rec.islandTileId && world.hasEntity(rec.islandTileId)) return true;
    if (rec.bridgeTileId && world.hasEntity(rec.bridgeTileId)) {
      const bt = world.getComponent(rec.bridgeTileId, 'BridgeTile');
      return Boolean(bt && bt.state !== 'crumbling');
    }
    return false;
  }

  /**
   * Casts an elemental Fury spell at `(targetQ, targetR)` for `owner`.
   */
  castFurySpell(world, owner = 'player', spellId = 'sun_flare', targetQ = 0, targetR = 0, options = {}) {
    const resolvedId = resolveSpellId(spellId);
    const spec = FURY_SPELL_CATALOG[resolvedId];
    if (!spec) {
      return { ok: false, reason: `Unknown Fury spell "${spellId}"` };
    }
    if (!Number.isFinite(targetQ) || !Number.isFinite(targetR)) {
      return { ok: false, reason: 'Invalid target coordinates for Fury spell' };
    }

    const q = Math.round(targetQ);
    const r = Math.round(targetR);
    const cdRemaining = this.getCooldownRemaining(owner, resolvedId);
    if (!options.ignoreCooldown && cdRemaining > 0) {
      return {
        ok: false,
        reason: `${spec.name} is on cooldown (${cdRemaining.toFixed(1)}s remaining)`,
        cooldownRemaining: cdRemaining,
      };
    }

    const cost = options.free ? 0 : spec.cost;
    if (cost > 0 && !spendStormCrystals(world, owner, cost)) {
      return {
        ok: false,
        reason: `Insufficient Storm Crystals for ${spec.name} (requires ${cost})`,
      };
    }

    const grid = this.grid || world.getResource('grid');
    const combatSys = world.getResource('combatSystem');
    const energySys = world.getResource('energySystem');
    const webgl = world.getResource('webglPipeline');
    const audioSys = world.getResource('audioSystem');
    const potency = this._getPotencyMultiplier(world, owner);

    const summary = {
      ok: true,
      spellId: resolvedId,
      spellName: spec.name,
      faction: spec.faction,
      owner,
      targetQ: q,
      targetR: r,
      costPaid: cost,
      potency,
      damagedEntityIds: [],
      boostedGeneratorIds: [],
      slowedUnitIds: [],
      pushedUnitIds: [],
      hastenedUnitIds: [],
      solidifiedBridgeIds: [],
      frozenTowerIds: [],
      stunnedPriestIds: [],
    };

    if (resolvedId === 'sun_flare') {
      const scaledDamage = Math.round(spec.damage * potency);
      // 1. Damage enemy structures and enemy bridges in radius
      const targets = world.query(['Position', 'Health']);
      for (const tid of targets) {
        if (!world.hasEntity(tid)) continue;
        const tOwner = this._getEntityOwner(world, tid);
        if (!tOwner || tOwner === owner || tOwner === 'neutral') continue;
        const isStructure = world.hasComponent(tid, 'Structure');
        const isBridge = world.hasComponent(tid, 'BridgeTile');
        if (!isStructure && !isBridge) continue;

        const tPos = world.getComponent(tid, 'Position');
        if (grid.distance(q, r, tPos.q, tPos.r) <= spec.radius) {
          if (combatSys) {
            combatSys.applyDamage(world, tid, scaledDamage, {
              owner,
              faction: 'sun',
              spellId: resolvedId,
            });
          } else {
            const hp = world.getComponent(tid, 'Health');
            hp.hp = Math.max(0, hp.hp - scaledDamage);
          }
          summary.damagedEntityIds.push(tid);
        }
      }

      // 2. Boost friendly generator output for duration
      const sourceIds = world.query(['Position', 'EnergySource']);
      for (const sid of sourceIds) {
        const es = world.getComponent(sid, 'EnergySource');
        if (es.owner !== owner) continue;
        if (es.baseOutput === undefined) {
          es.baseOutput = es.output;
        }
        es.output = es.baseOutput + spec.generatorBoostOutput;
        summary.boostedGeneratorIds.push(sid);
      }

      if (summary.boostedGeneratorIds.length > 0) {
        this._registerTimedEffect(
          'sun_generator_boost',
          owner,
          resolvedId,
          spec.duration,
          summary.boostedGeneratorIds
        );
      }
      if (energySys) {
        energySys.update(world);
      }
      if (webgl) {
        webgl.spawnParticleBurst(q, r, 'sun', 20);
      }
    } else if (resolvedId === 'wind_cyclone') {
      // 1. Slow and push enemy mobile units in radius
      const mobileIds = world.query(['Position', 'Movement']);
      for (const uid of mobileIds) {
        const uOwner = this._getEntityOwner(world, uid);
        if (!uOwner || uOwner === 'neutral') continue;
        const uPos = world.getComponent(uid, 'Position');
        const mov = world.getComponent(uid, 'Movement');
        if (mov.baseSpeed === undefined) {
          mov.baseSpeed = mov.speed;
        }

        if (uOwner !== owner) {
          const curDist = grid.distance(q, r, uPos.q, uPos.r);
          if (curDist <= spec.radius) {
            mov.speed = Math.max(0.8, Math.round(mov.baseSpeed * spec.slowFactor * 100) / 100);
            summary.slowedUnitIds.push(uid);

            // Attempt 1-tile outward push along current grid topology
            const neighbors = grid.getNeighbors(uPos.q, uPos.r);
            let bestPush = null;
            let bestDist = curDist;
            for (const n of neighbors) {
              if (!this._canPushUnitToTile(world, n.q, n.r)) continue;
              const nDist = grid.distance(q, r, n.q, n.r);
              if (nDist > bestDist) {
                bestDist = nDist;
                bestPush = n;
              }
            }
            if (bestPush) {
              uPos.q = bestPush.q;
              uPos.r = bestPush.r;
              uPos.visualQ = bestPush.q;
              uPos.visualR = bestPush.r;
              mov.path = [];
              mov.pathIndex = 0;
              summary.pushedUnitIds.push(uid);
            }
          }
        } else {
          // 2. Hasten friendly Golems / Transports / High Priests
          mov.speed = Math.round(mov.baseSpeed * spec.hasteMultiplier * 100) / 100;
          summary.hastenedUnitIds.push(uid);
        }
      }

      if (summary.slowedUnitIds.length > 0 || summary.hastenedUnitIds.length > 0) {
        this._registerTimedEffect(
          'wind_speed_mod',
          owner,
          resolvedId,
          spec.duration,
          [...summary.slowedUnitIds, ...summary.hastenedUnitIds]
        );
      }
      if (webgl) {
        webgl.spawnParticleBurst(q, r, 'wind', 18);
      }
    } else if (resolvedId === 'rain_blizzard') {
      // 1. Instantly solidify all friendly cracked or stabilizing bridges
      for (const bid of world.query(['Position', 'BridgeTile'])) {
        const bt = world.getComponent(bid, 'BridgeTile');
        if (bt.owner === owner && (bt.state === 'cracked' || bt.state === 'stabilizing')) {
          bt.state = 'solid';
          bt.traversalCost = 1.0;
          bt.stabilityTimer = bt.stabilizeDuration || 4.0;
          bt.decayTimer = 0;
          summary.solidifiedBridgeIds.push(bid);
        }
      }

      // 2. Freeze enemy offensive towers in radius for duration
      for (const aid of world.query(['Position', 'Attack'])) {
        const att = world.getComponent(aid, 'Attack');
        if (!att.owner || att.owner === owner || att.owner === 'neutral') continue;
        const aPos = world.getComponent(aid, 'Position');
        if (grid.distance(q, r, aPos.q, aPos.r) <= spec.radius) {
          att.frozenTimer = Math.max(att.frozenTimer || 0, spec.freezeDuration);
          att.timer = Math.max(att.timer || 0, spec.freezeDuration);
          summary.frozenTowerIds.push(aid);
        }
      }

      if (summary.frozenTowerIds.length > 0) {
        this._registerTimedEffect(
          'rain_tower_freeze',
          owner,
          resolvedId,
          spec.freezeDuration,
          summary.frozenTowerIds
        );
      }
      if (webgl) {
        webgl.spawnParticleBurst(q, r, 'rain', 20);
      }
    } else if (resolvedId === 'thunder_judgement') {
      const scaledStructureDamage = Math.round(spec.structureDamage * potency);
      if (webgl) {
        webgl.triggerLightningBolt(q, r - 4, q, r, '#c084fc');
        webgl.spawnParticleBurst(q, r, 'thunder', 24);
      }

      // 1. Stun enemy High Priests in radius
      for (const pid of world.query(['Position', 'Priest', 'Health'])) {
        const pr = world.getComponent(pid, 'Priest');
        if (pr.owner === owner || pr.owner === 'neutral') continue;
        const pPos = world.getComponent(pid, 'Position');
        if (grid.distance(q, r, pPos.q, pPos.r) <= spec.radius) {
          if (combatSys) {
            const dmgRes = combatSys.applyDamage(world, pid, spec.priestStunDamage, {
              owner,
              faction: 'thunder',
              spellId: resolvedId,
            });
            if (dmgRes.stunnedPriest || pr.state === 'stunned') {
              summary.stunnedPriestIds.push(pid);
            }
          } else {
            pr.state = 'stunned';
            pr.stunTimer = pr.stunDuration || 18.0;
            summary.stunnedPriestIds.push(pid);
          }
        }
      }

      // 2. Heavily damage enemy structures in radius
      for (const sid of world.query(['Position', 'Structure', 'Health'])) {
        if (!world.hasEntity(sid)) continue;
        const st = world.getComponent(sid, 'Structure');
        if (!st || st.owner === owner || st.owner === 'neutral') continue;
        const sPos = world.getComponent(sid, 'Position');
        if (grid.distance(q, r, sPos.q, sPos.r) <= spec.radius) {
          if (combatSys) {
            combatSys.applyDamage(world, sid, scaledStructureDamage, {
              owner,
              faction: 'thunder',
              spellId: resolvedId,
            });
          } else {
            const hp = world.getComponent(sid, 'Health');
            hp.hp = Math.max(0, hp.hp - scaledStructureDamage);
          }
          summary.damagedEntityIds.push(sid);
        }
      }
    }

    this._setCooldown(owner, resolvedId, spec.cooldown);
    this.castHistory.push({
      tick: world.tickCount,
      owner,
      spellId: resolvedId,
      targetQ: q,
      targetR: r,
    });

    if (audioSys && typeof audioSys.playTone === 'function') {
      audioSys.playTone({ freq: 520, duration: 0.22, type: 'triangle', gain: 0.12 });
    }

    world.emit('spell:cast', summary);
    return summary;
  }

  castSpell(world, owner, spellId, targetQ, targetR, options = {}) {
    return this.castFurySpell(world, owner, spellId, targetQ, targetR, options);
  }

  update(world, dt) {
    // 1. Tick down spell cooldowns
    for (const owner of Object.keys(this.cooldowns)) {
      const bucket = this.cooldowns[owner];
      for (const spellId of Object.keys(bucket)) {
        if (bucket[spellId] > 0) {
          bucket[spellId] = Math.max(0, Math.round((bucket[spellId] - dt) * 1000) / 1000);
        }
      }
    }

    // 2. Tick down active timed spell effects and restore expired buffs/debuffs
    let needEnergyUpdate = false;
    for (let i = this.activeEffects.length - 1; i >= 0; i -= 1) {
      const eff = this.activeEffects[i];
      eff.remaining -= dt;
      if (eff.remaining > 0) continue;

      if (eff.kind === 'sun_generator_boost') {
        for (const sid of eff.entityIds) {
          if (!world.hasEntity(sid)) continue;
          const es = world.getComponent(sid, 'EnergySource');
          if (es && es.baseOutput !== undefined) {
            es.output = es.baseOutput;
          }
        }
        needEnergyUpdate = true;
      } else if (eff.kind === 'wind_speed_mod') {
        for (const uid of eff.entityIds) {
          if (!world.hasEntity(uid)) continue;
          const mov = world.getComponent(uid, 'Movement');
          if (mov && mov.baseSpeed !== undefined) {
            mov.speed = mov.baseSpeed;
          }
        }
      } else if (eff.kind === 'rain_tower_freeze') {
        for (const aid of eff.entityIds) {
          if (!world.hasEntity(aid)) continue;
          const att = world.getComponent(aid, 'Attack');
          if (att) {
            att.frozenTimer = 0;
          }
        }
      }

      this.activeEffects.splice(i, 1);
    }

    if (needEnergyUpdate) {
      const energySys = world.getResource('energySystem');
      if (energySys) energySys.update(world);
    }
  }

  serialize() {
    return {
      cooldowns: JSON.parse(JSON.stringify(this.cooldowns)),
      activeEffects: JSON.parse(JSON.stringify(this.activeEffects)),
      castHistory: JSON.parse(JSON.stringify(this.castHistory)),
    };
  }

  deserialize(data = {}) {
    this.cooldowns = data.cooldowns
      ? JSON.parse(JSON.stringify(data.cooldowns))
      : { player: {}, enemy: {} };
    this.activeEffects = Array.isArray(data.activeEffects)
      ? JSON.parse(JSON.stringify(data.activeEffects))
      : [];
    this.castHistory = Array.isArray(data.castHistory)
      ? JSON.parse(JSON.stringify(data.castHistory))
      : [];
  }
}

export function castFurySpell(world, owner, spellId, targetQ, targetR, options = {}) {
  let sys = world.getResource('furySpellSystem');
  if (!sys) {
    sys = new FurySpellSystem(world.getResource('grid'));
    sys.init(world);
  }
  return sys.castFurySpell(world, owner, spellId, targetQ, targetR, options);
}
