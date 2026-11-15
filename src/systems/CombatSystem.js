// Stationary Combat & Elemental Defense System — Blueprint §1, §2.1, §5
// Processes autonomous attacks from powered offensive structures (Sun Cannon, Wind Crossbow,
// Rain Hail Cannon, Thunder Spire), defensive shield projection, and Priest stunning.

import { tileKey } from '../grid/IsometricGrid.js';

export class CombatSystem {
  constructor(grid) {
    this.name = 'CombatSystem';
    this.grid = grid;
    this.activeProjectiles = [];
  }

  init(world) {
    world.setResource('combatSystem', this);
  }

  getActiveProjectiles() {
    return this.activeProjectiles;
  }

  /**
   * Applies damage to a target entity, honoring Defense shields/armor and the NetStorm
   * High Priest rule: reducing a High Priest to 0 HP stuns/incapacitates them for capture
   * rather than destroying the entity outright (Blueprint §2.1).
   */
  applyDamage(world, targetId, rawDamage, attackerInfo = {}) {
    if (!world.hasEntity(targetId)) return { hit: false };
    const health = world.getComponent(targetId, 'Health');
    const pos = world.getComponent(targetId, 'Position');
    if (!health) return { hit: false };

    const armorFactor = Math.max(0.2, 1.0 - (health.armor || 0));
    let dmg = Math.max(1, Math.round(rawDamage * armorFactor));

    if (health.shield > 0) {
      const absorbed = Math.min(health.shield, dmg);
      health.shield -= absorbed;
      dmg -= absorbed;
    }

    health.hp = Math.max(0, health.hp - dmg);

    const priest = world.getComponent(targetId, 'Priest');
    if (priest && health.hp <= 0) {
      // High Priest enters incapacitated/stunned state for Transport capture (Blueprint §2.1)
      health.hp = 1;
      if (priest.state !== 'stunned' && priest.state !== 'carried' && priest.state !== 'sacrificed') {
        priest.state = 'stunned';
        priest.stunTimer = priest.stunDuration || 18.0;
        const mov = world.getComponent(targetId, 'Movement');
        if (mov) {
          mov.path = [];
          mov.pathIndex = 0;
        }
        world.emit('priest:stunned', {
          priestId: targetId,
          owner: priest.owner,
          attackerOwner: attackerInfo.owner || null,
          q: pos ? pos.q : 0,
          r: pos ? pos.r : 0,
        });
      }
      return { hit: true, stunnedPriest: true, destroyed: false };
    }

    if (health.hp <= 0) {
      // Clean up tileIndex if a structure or bridge tile was destroyed
      const tileIndex = world.getResource('tileIndex');
      const bridgeComp = world.getComponent(targetId, 'BridgeTile');
      if (bridgeComp && pos) {
        const bridgeSys = world.getResource('bridgeSystem');
        if (bridgeSys) {
          bridgeSys.destroyBridgeTile(world, pos.q, pos.r, 'combat');
          return { hit: true, stunnedPriest: false, destroyed: true };
        }
      }
      if (tileIndex && pos) {
        const rec = tileIndex.get(tileKey(pos.q, pos.r));
        if (rec && rec.structureId === targetId) {
          rec.structureId = null;
        }
      }
      world.destroyEntity(targetId);
      world.emit('combat:destroyed', {
        targetId,
        attackerOwner: attackerInfo.owner || null,
      });
      return { hit: true, stunnedPriest: false, destroyed: true };
    }

    return { hit: true, stunnedPriest: false, destroyed: false };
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

  /**
   * Selects the highest-priority enemy target in range [minRange, range].
   * Priority:
   *   1. Active (non-stunned) enemy High Priest
   *   2. Enemy offensive towers (`Attack`)
   *   3. Enemy mobile units (`ResourceGatherer`) & support structures (`Structure`)
   */
  findTargetInRange(world, attackerId, pos, attack) {
    const candidates = world.query(['Position', 'Health']);
    let bestTargetId = null;
    let bestScore = -Infinity;

    for (const tid of candidates) {
      if (tid === attackerId) continue;
      const tOwner = this._getEntityOwner(world, tid);
      if (!tOwner || tOwner === attack.owner || tOwner === 'neutral') continue;

      // Do not target already stunned/carried/sacrificed Priests (awaiting capture!)
      const priest = world.getComponent(tid, 'Priest');
      if (priest && (priest.state === 'stunned' || priest.state === 'carried' || priest.state === 'sacrificed')) {
        continue;
      }

      // Only target bridge tiles if explicitly allowed
      const isBridge = world.hasComponent(tid, 'BridgeTile');
      if (isBridge) continue;

      const tPos = world.getComponent(tid, 'Position');
      const dist = this.grid.distance(pos.q, pos.r, tPos.q, tPos.r);
      if (dist < (attack.minRange || 1) || dist > attack.range) continue;

      let priority = 10;
      if (priest) {
        priority = 100;
      } else if (world.hasComponent(tid, 'Attack')) {
        priority = 70;
      } else if (world.hasComponent(tid, 'ResourceGatherer')) {
        priority = 50;
      } else if (world.hasComponent(tid, 'Structure')) {
        priority = 40;
      }

      const score = priority - dist * 2;
      if (score > bestScore) {
        bestScore = score;
        bestTargetId = tid;
      }
    }

    return bestTargetId;
  }

  update(world, dt) {
    // 1. Update visual projectiles
    for (let i = this.activeProjectiles.length - 1; i >= 0; i -= 1) {
      const p = this.activeProjectiles[i];
      p.progress += dt * p.speed;
      if (p.progress >= 1.0) {
        this.activeProjectiles.splice(i, 1);
      }
    }

    // 2. Refresh Defense Shields from powered Defense structures
    const healthEntities = world.query(['Position', 'Health']);
    for (const hid of healthEntities) {
      const h = world.getComponent(hid, 'Health');
      h.armor = 0;
    }

    const defenseIds = world.query(['Position', 'Defense']);
    for (const did of defenseIds) {
      const dPos = world.getComponent(did, 'Position');
      const def = world.getComponent(did, 'Defense');
      const consumer = world.getComponent(did, 'EnergyConsumer');
      if (consumer && !consumer.powered) continue;

      for (const hid of healthEntities) {
        const owner = this._getEntityOwner(world, hid);
        if (owner !== def.owner) continue;
        const hPos = world.getComponent(hid, 'Position');
        if (this.grid.distance(dPos.q, dPos.r, hPos.q, hPos.r) <= def.shieldRadius) {
          const h = world.getComponent(hid, 'Health');
          h.armor = Math.min(0.6, Math.max(h.armor, def.damageReduction));
          if (h.maxShield < def.shieldAmount) {
            h.maxShield = def.shieldAmount;
            h.shield = Math.min(h.maxShield, h.shield + def.shieldAmount * dt * 0.25);
          }
        }
      }
    }

    // 3. Process Powered Offensive Towers
    const attackerIds = world.query(['Position', 'Attack']);
    for (const aid of attackerIds) {
      const pos = world.getComponent(aid, 'Position');
      const attack = world.getComponent(aid, 'Attack');
      const consumer = world.getComponent(aid, 'EnergyConsumer');

      // Unpowered offensive structures cannot fire (Blueprint §2.1)
      if (consumer && !consumer.powered) {
        continue;
      }

      if (attack.frozenTimer && attack.frozenTimer > 0) {
        attack.frozenTimer = Math.max(0, attack.frozenTimer - dt);
        continue;
      }

      const efficiency = consumer ? (consumer.powerEfficiency || 1.0) : 1.0;
      attack.timer = Math.max(0, attack.timer - dt * efficiency);
      if (attack.timer > 0) continue;

      const targetId = this.findTargetInRange(world, aid, pos, attack);
      if (!targetId) continue;

      const targetPos = world.getComponent(targetId, 'Position');
      attack.timer = attack.cooldown;
      attack.lastTargetId = targetId;
      attack.shotsFired += 1;

      this.activeProjectiles.push({
        fromQ: pos.q,
        fromR: pos.r,
        toQ: targetPos.q,
        toR: targetPos.r,
        faction: attack.faction,
        projectileType: attack.projectileType,
        progress: 0,
        speed: 4.5,
      });

      this.applyDamage(world, targetId, attack.damage, {
        attackerId: aid,
        owner: attack.owner,
        faction: attack.faction,
      });

      // Rain faction Frost Slow effect on hit mobile units
      if (attack.slowFactor && attack.slowFactor < 1.0 && world.hasEntity(targetId)) {
        const mov = world.getComponent(targetId, 'Movement');
        if (mov) {
          mov.speed = Math.max(1.2, mov.speed * attack.slowFactor);
        }
      }

      // Thunder faction Chain Lightning secondary target
      if (attack.chainTargets > 1 && targetPos) {
        const allTargets = world.query(['Position', 'Health']);
        for (const cid of allTargets) {
          if (cid === targetId || cid === aid) continue;
          const cOwner = this._getEntityOwner(world, cid);
          if (!cOwner || cOwner === attack.owner || cOwner === 'neutral') continue;
          const cPos = world.getComponent(cid, 'Position');
          if (this.grid.distance(targetPos.q, targetPos.r, cPos.q, cPos.r) <= 2) {
            this.applyDamage(world, cid, Math.round(attack.damage * 0.5), {
              attackerId: aid,
              owner: attack.owner,
              faction: attack.faction,
            });
            break;
          }
        }
      }

      world.emit('combat:fired', {
        attackerId: aid,
        targetId,
        owner: attack.owner,
        faction: attack.faction,
        fromQ: pos.q,
        fromR: pos.r,
        toQ: targetPos.q,
        toR: targetPos.r,
      });
    }
  }
}
