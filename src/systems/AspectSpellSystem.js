// Elemental Aspect Active Spells System — Design §1, §2.1, §5
// Implements cooldown- and Aether Shard / Binding-driven active elemental powers:
//   - stone_quake: Seismic strike that damages enemy structures/bridges in radius & boosts friendly generator output
//   - wind_shear: Gale vortex that slows/pushes enemy units in radius & hastens friendly Haulers/Transports
//   - rain_whiteout: Frost surge that instantly solidifies friendly cracked/stabilizing bridges & freezes enemy towers
//   - thunder_lash: Sky lightning strike that heavily damages enemy structures or stuns an enemy Warden

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import { spendAetherShards } from './ResourceGatheringSystem.js';

export const ASPECT_SPELL_CATALOG = {
  stone_quake: {
    id: 'stone_quake',
    faction: 'stone',
    name: 'Stone Quake Strike',
    cost: 120,
    cooldown: 12.0,
    radius: 2,
    damage: 110,
    generatorBoostOutput: 3,
    duration: 8.0,
    description: 'Damages enemy structures/bridges in radius and boosts friendly generator output.',
  },
  wind_shear: {
    id: 'wind_shear',
    faction: 'wind',
    name: 'Zephyr Gale Cyclone',
    cost: 110,
    cooldown: 10.0,
    radius: 3,
    slowFactor: 0.5,
    hasteMultiplier: 1.5,
    pushTiles: 1,
    duration: 6.0,
    description: 'Slows and pushes enemy units outward in radius while hastening friendly Haulers & Transports.',
  },
  rain_whiteout: {
    id: 'rain_whiteout',
    faction: 'rain',
    name: 'Glacial Frost Surge',
    cost: 130,
    cooldown: 14.0,
    radius: 3,
    freezeDuration: 7.0,
    duration: 7.0,
    description: 'Instantly solidifies all friendly cracked/stabilizing bridges and freezes enemy towers in radius.',
  },
  thunder_lash: {
    id: 'thunder_lash',
    faction: 'thunder',
    name: 'Tempest Sky Judgement',
    cost: 150,
    cooldown: 16.0,
    radius: 2,
    structureDamage: 180,
    wardenStunDamage: 999,
    duration: 4.0,
    description: 'Calls down sky lightning to heavily damage enemy structures and stun enemy Wardens in radius.',
  },
};

export const FACTION_DEFAULT_SPELL = {
  stone: 'stone_quake',
  wind: 'wind_shear',
  rain: 'rain_whiteout',
  thunder: 'thunder_lash',
};

export function resolveSpellId(spellIdOrFaction) {
  if (!spellIdOrFaction || spellIdOrFaction === 'auto') {
    const defFac = steerConfig.defaultFaction || 'stone';
    return FACTION_DEFAULT_SPELL[defFac] || 'stone_quake';
  }
  if (ASPECT_SPELL_CATALOG[spellIdOrFaction]) {
    return spellIdOrFaction;
  }
  if (FACTION_DEFAULT_SPELL[spellIdOrFaction]) {
    return FACTION_DEFAULT_SPELL[spellIdOrFaction];
  }
  return null;
}

export class AspectSpellSystem {
  constructor(grid) {
    this.name = 'AspectSpellSystem';
    this.grid = grid;
    this.cooldowns = {
      player: {},
      enemy: {},
      enemy2: {},
    };
    this.activeEffects = [];
    this.castHistory = [];
  }

  init(world) {
    this.world = world;
    world.setResource('aspectSpellSystem', this);
  }

  getCooldownRemaining(owner = 'player', spellId = 'stone_quake') {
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
    const au = world.getComponent(entityId, 'AerialUnit');
    if (au) return au.owner;
    const pr = world.getComponent(entityId, 'Warden');
    if (pr) return pr.owner;
    const rg = world.getComponent(entityId, 'ResourceGatherer');
    if (rg) return rg.owner;
    const bt = world.getComponent(entityId, 'BridgeTile');
    if (bt) return bt.owner;
    return null;
  }

  _areOwnersHostile(world, casterOwner, targetOwner) {
    if (!targetOwner || targetOwner === casterOwner || targetOwner === 'neutral') {
      return false;
    }
    const scenario = world ? world.getResource('scenario') : null;
    if (scenario && scenario.rivalPact) {
      const aRival = casterOwner === 'enemy' || casterOwner === 'enemy2';
      const bRival = targetOwner === 'enemy' || targetOwner === 'enemy2';
      if (aRival && bRival) return false;
    }
    return true;
  }

  _getPotencyMultiplier(world, owner) {
    const prog = world.getResource('progression');
    if (!prog || !prog[owner]) return 1.0;
    const tier = Math.max(1, Number(prog[owner].tier) || 1);
    const bindings = Math.max(0, Number(prog[owner].bindings) || 0);
    return 1.0 + (tier - 1) * 0.2 + bindings * 0.1;
  }

  _canPushUnitToTile(world, q, r) {
    const tileIndex = world.getResource('tileIndex');
    if (!tileIndex) return false;
    const rec = tileIndex.get(tileKey(q, r));
    if (!rec) return false;
    if (rec.structureId && world.hasEntity(rec.structureId)) return false;
    if (rec.ventId && world.hasEntity(rec.ventId)) return false;
    if (rec.islandTileId && world.hasEntity(rec.islandTileId)) return true;
    if (rec.bridgeTileId && world.hasEntity(rec.bridgeTileId)) {
      const bt = world.getComponent(rec.bridgeTileId, 'BridgeTile');
      return Boolean(bt && bt.state !== 'crumbling');
    }
    return false;
  }

  /**
   * Casts an elemental Aspect spell at `(targetQ, targetR)` for `owner`.
   */
  castAspectSpell(world, owner = 'player', spellId = 'stone_quake', targetQ = 0, targetR = 0, options = {}) {
    const resolvedId = resolveSpellId(spellId);
    const spec = ASPECT_SPELL_CATALOG[resolvedId];
    if (!spec) {
      return { ok: false, reason: `Unknown Aspect spell "${spellId}"` };
    }
    if (!Number.isFinite(targetQ) || !Number.isFinite(targetR)) {
      return { ok: false, reason: 'Invalid target coordinates for Aspect spell' };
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
    if (cost > 0 && !spendAetherShards(world, owner, cost)) {
      return {
        ok: false,
        reason: `Insufficient Aether Shards for ${spec.name} (requires ${cost})`,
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
      stunnedWardenIds: [],
    };

    if (resolvedId === 'stone_quake') {
      const scaledDamage = Math.round(spec.damage * potency);
      // 1. Damage enemy structures and enemy bridges in radius
      const targets = world.query(['Position', 'Health']);
      for (const tid of targets) {
        if (!world.hasEntity(tid)) continue;
        const tOwner = this._getEntityOwner(world, tid);
        if (!this._areOwnersHostile(world, owner, tOwner)) continue;
        const isStructure = world.hasComponent(tid, 'Structure');
        const isBridge = world.hasComponent(tid, 'BridgeTile');
        if (!isStructure && !isBridge) continue;

        const tPos = world.getComponent(tid, 'Position');
        if (grid.distance(q, r, tPos.q, tPos.r) <= spec.radius) {
          if (combatSys) {
            combatSys.applyDamage(world, tid, scaledDamage, {
              owner,
              faction: 'stone',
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
          'stone_generator_boost',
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
        webgl.spawnParticleBurst(q, r, 'stone', 20);
      }
    } else if (resolvedId === 'wind_shear') {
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

        if (this._areOwnersHostile(world, owner, uOwner)) {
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
        } else if (uOwner === owner) {
          // 2. Hasten friendly Haulers / Transports / Wardens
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
    } else if (resolvedId === 'rain_whiteout') {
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
        if (!this._areOwnersHostile(world, owner, att.owner)) continue;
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
    } else if (resolvedId === 'thunder_lash') {
      const scaledStructureDamage = Math.round(spec.structureDamage * potency);
      if (webgl) {
        webgl.triggerLightningBolt(q, r - 4, q, r, '#c084fc');
        webgl.spawnParticleBurst(q, r, 'thunder', 24);
      }

      // 1. Stun enemy Wardens in radius
      for (const pid of world.query(['Position', 'Warden', 'Health'])) {
        const pr = world.getComponent(pid, 'Warden');
        if (!this._areOwnersHostile(world, owner, pr.owner)) continue;
        const pPos = world.getComponent(pid, 'Position');
        if (grid.distance(q, r, pPos.q, pPos.r) <= spec.radius) {
          if (combatSys) {
            const dmgRes = combatSys.applyDamage(world, pid, spec.wardenStunDamage, {
              owner,
              faction: 'thunder',
              spellId: resolvedId,
            });
            if (dmgRes.stunnedWarden || pr.state === 'stunned') {
              summary.stunnedWardenIds.push(pid);
            }
          } else {
            pr.state = 'stunned';
            pr.stunTimer = pr.stunDuration || 18.0;
            summary.stunnedWardenIds.push(pid);
          }
        }
      }

      // 2. Heavily damage enemy structures in radius
      for (const sid of world.query(['Position', 'Structure', 'Health'])) {
        if (!world.hasEntity(sid)) continue;
        const st = world.getComponent(sid, 'Structure');
        if (!st || !this._areOwnersHostile(world, owner, st.owner)) continue;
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

    const bonuses = owner === 'player' ? world.getResource('campaignBonuses') : null;
    const cdMult = bonuses && Number.isFinite(bonuses.spellCooldownMultiplier)
      ? bonuses.spellCooldownMultiplier
      : 1.0;
    this._setCooldown(owner, resolvedId, Number((spec.cooldown * cdMult).toFixed(3)));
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
    return this.castAspectSpell(world, owner, spellId, targetQ, targetR, options);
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

      if (eff.kind === 'stone_generator_boost') {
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

export function castAspectSpell(world, owner, spellId, targetQ, targetR, options = {}) {
  let sys = world.getResource('aspectSpellSystem');
  if (!sys) {
    sys = new AspectSpellSystem(world.getResource('grid'));
    sys.init(world);
  }
  return sys.castAspectSpell(world, owner, spellId, targetQ, targetR, options);
}
