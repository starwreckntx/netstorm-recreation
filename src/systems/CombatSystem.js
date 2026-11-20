// Stationary & Aerial Combat + Elemental Defense System — Design §1, §2.1, §5
// Processes autonomous attacks from powered offensive structures (Stone Mortar splash artillery,
// Gale Repeater multi-bolt repeater, Hailcaster cryo-beam & tower freeze,
// Arc Pylon 3-jump chain lightning), aerial siege bombardment, defensive shields, and Warden stunning.

import { tileKey } from '../grid/IsometricGrid.js';

export class CombatSystem {
  constructor(grid) {
    this.name = 'CombatSystem';
    this.grid = grid;
    this.activeProjectiles = [];
    this.activeEffects = [];
  }

  init(world) {
    world.setResource('combatSystem', this);
  }

  getActiveProjectiles() {
    return this.activeProjectiles;
  }

  getActiveEffects() {
    return this.activeEffects;
  }

  /**
   * Applies damage to a target entity, honoring Defense shields/armor and the Driftspire
   * Warden rule: reducing a Warden to 0 HP stuns/incapacitates them for capture
   * rather than destroying the entity outright (Design §2.1).
   */
  applyDamage(world, targetId, rawDamage, attackerInfo = {}) {
    if (!world.hasEntity(targetId)) return { hit: false };
    const health = world.getComponent(targetId, 'Health');
    const pos = world.getComponent(targetId, 'Position');
    if (!health) return { hit: false };

    const armorFactor = Math.max(0.2, 1.0 - (health.armor || 0));
    let dmg = Math.max(1, Math.round(rawDamage * armorFactor));
    let absorbedByShield = false;

    if (health.shield > 0) {
      const absorbed = Math.min(health.shield, dmg);
      health.shield -= absorbed;
      dmg -= absorbed;
      absorbedByShield = absorbed > 0;
    }

    health.hp = Math.max(0, health.hp - dmg);

    const targetType = this._resolveEntityType(world, targetId);
    world.emit('combat:hit', {
      targetId,
      targetType,
      damage: dmg,
      absorbedByShield,
      attackerOwner: attackerInfo.owner || null,
      q: pos ? pos.q : 0,
      r: pos ? pos.r : 0,
    });

    const warden = world.getComponent(targetId, 'Warden');
    if (warden && health.hp <= 0) {
      // Warden enters incapacitated/stunned state for Transport capture (Design §2.1)
      health.hp = 1;
      if (warden.state !== 'stunned' && warden.state !== 'carried' && warden.state !== 'bound') {
        warden.state = 'stunned';
        warden.stunTimer = warden.stunDuration || 18.0;
        const mov = world.getComponent(targetId, 'Movement');
        if (mov) {
          mov.path = [];
          mov.pathIndex = 0;
        }
        world.emit('warden:stunned', {
          wardenId: targetId,
          owner: warden.owner,
          attackerOwner: attackerInfo.owner || null,
          q: pos ? pos.q : 0,
          r: pos ? pos.r : 0,
        });
      }
      return { hit: true, stunnedWarden: true, destroyed: false };
    }

    if (health.hp <= 0) {
      // Clean up tileIndex if a structure or bridge tile was destroyed
      const tileIndex = world.getResource('tileIndex');
      const bridgeComp = world.getComponent(targetId, 'BridgeTile');
      const wasOutpost = world.hasComponent(targetId, 'Outpost');
      const stComp = world.getComponent(targetId, 'Structure');
      if (bridgeComp && pos) {
        const bridgeSys = world.getResource('bridgeSystem');
        if (bridgeSys) {
          bridgeSys.destroyBridgeTile(world, pos.q, pos.r, 'combat');
          return { hit: true, stunnedWarden: false, destroyed: true };
        }
      }
      if (tileIndex && pos) {
        const rec = tileIndex.get(tileKey(pos.q, pos.r));
        if (rec && rec.structureId === targetId) {
          rec.structureId = null;
        }
      }
      world.destroyEntity(targetId);

      if (wasOutpost || (stComp && stComp.builtOnBridge)) {
        const bridgeSys = world.getResource('bridgeSystem');
        if (bridgeSys) {
          bridgeSys.recomputeConnectivity(world);
        }
      }

      world.emit('combat:destroyed', {
        targetId,
        targetType,
        attackerOwner: attackerInfo.owner || null,
        q: pos ? pos.q : 0,
        r: pos ? pos.r : 0,
      });
      return { hit: true, stunnedWarden: false, destroyed: true };
    }

    return { hit: true, stunnedWarden: false, destroyed: false };
  }

  _resolveEntityType(world, entityId) {
    if (world.hasComponent(entityId, 'Warden')) return 'warden';
    const au = world.getComponent(entityId, 'AerialUnit');
    if (au) return au.unitType || 'basalt_barge';
    if (world.hasComponent(entityId, 'ResourceGatherer')) return 'hauler';
    const st = world.getComponent(entityId, 'Structure');
    if (st) return st.structureType || 'structure';
    if (world.hasComponent(entityId, 'BridgeTile')) return 'bridge';
    return 'unit';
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
    const op = world.getComponent(entityId, 'Outpost');
    if (op) return op.owner;
    return null;
  }

  /**
   * Selects the highest-priority enemy target in range [minRange, range].
   * Priority:
   *   1. Active (non-stunned) enemy Warden
   *   2. Enemy Aerial Siege Units (`AerialUnit`) & offensive towers (`Attack`)
   *   3. Enemy mobile units (`ResourceGatherer`) & support structures (`Structure`)
   *   4. Enemy bridges (`BridgeTile`, when `attack.canTargetBridges` is true)
   */
  findTargetInRange(world, attackerId, pos, attack, excludeIds = null) {
    const candidates = world.query(['Position', 'Health']);
    let bestTargetId = null;
    let bestScore = -Infinity;
    const minRange = attack.minRange !== undefined ? attack.minRange : 1;
    const attackerAerial = world.getComponent(attackerId, 'AerialUnit');
    const preferredTargetId = attackerAerial ? attackerAerial.targetEntityId : null;

    for (const tid of candidates) {
      if (tid === attackerId) continue;
      if (excludeIds && excludeIds.has(tid)) continue;
      const tOwner = this._getEntityOwner(world, tid);
      if (!tOwner || tOwner === attack.owner || tOwner === 'neutral') continue;

      // Do not target already stunned/carried/bound Wardens (awaiting capture!)
      const warden = world.getComponent(tid, 'Warden');
      if (warden && (warden.state === 'stunned' || warden.state === 'carried' || warden.state === 'bound')) {
        continue;
      }

      const isAerialTarget = world.hasComponent(tid, 'AerialUnit');
      if (isAerialTarget && attack.canTargetAerial === false) {
        continue;
      }

      // Only target bridge tiles if explicitly allowed (e.g. Aerial Siege Units)
      const isBridge = world.hasComponent(tid, 'BridgeTile');
      if (isBridge && !attack.canTargetBridges) continue;

      const tPos = world.getComponent(tid, 'Position');
      const dist = this.grid.distance(pos.q, pos.r, tPos.q, tPos.r);
      if (dist < minRange || dist > attack.range) continue;

      let priority = 10;
      if (warden) {
        priority = 100;
      } else if (isAerialTarget) {
        priority = attack.faction === 'wind' ? 85 : 68;
      } else if (world.hasComponent(tid, 'Attack')) {
        priority = 70;
      } else if (world.hasComponent(tid, 'ResourceGatherer')) {
        priority = 50;
      } else if (world.hasComponent(tid, 'Structure')) {
        priority = 40;
      } else if (isBridge) {
        priority = 25;
      }

      if (preferredTargetId !== null && tid === preferredTargetId) {
        priority += 120;
      }

      const score = priority - dist * 2;
      if (score > bestScore) {
        bestScore = score;
        bestTargetId = tid;
      }
    }

    return bestTargetId;
  }

  _applyCryoEffects(world, targetId, attack) {
    if (!world.hasEntity(targetId)) return { slowed: false, frozenTower: false };
    let slowed = false;
    let frozenTower = false;

    if (attack.slowFactor && attack.slowFactor < 1.0) {
      const mov = world.getComponent(targetId, 'Movement');
      if (mov) {
        mov.speed = Math.max(1.1, mov.speed * attack.slowFactor);
        slowed = true;
      }
      const aerial = world.getComponent(targetId, 'AerialUnit');
      if (aerial) {
        aerial.speed = Math.max(1.1, (aerial.baseSpeed || aerial.speed) * attack.slowFactor);
        aerial.slowTimer = Math.max(aerial.slowTimer || 0, 3.5);
        slowed = true;
      }
    }

    if (attack.freezeDuration && attack.freezeDuration > 0) {
      const targetAttack = world.getComponent(targetId, 'Attack');
      const isStructure = world.hasComponent(targetId, 'Structure');
      if (targetAttack && isStructure) {
        targetAttack.frozenTimer = Math.max(targetAttack.frozenTimer || 0, attack.freezeDuration);
        frozenTower = true;
      }
    }

    return { slowed, frozenTower };
  }

  update(world, dt) {
    // 1. Update visual projectiles & transient combat effects
    for (let i = this.activeProjectiles.length - 1; i >= 0; i -= 1) {
      const p = this.activeProjectiles[i];
      p.progress += dt * p.speed;
      if (p.progress >= 1.0) {
        this.activeProjectiles.splice(i, 1);
      }
    }
    for (let i = this.activeEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.activeEffects[i];
      fx.progress += dt * (fx.speed || 3.0);
      if (fx.progress >= 1.0) {
        this.activeEffects.splice(i, 1);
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

    // 3. Process Powered Offensive Towers & Aerial Siege Units
    const attackerIds = world.query(['Position', 'Attack']);
    for (const aid of attackerIds) {
      if (!world.hasEntity(aid)) continue;
      const pos = world.getComponent(aid, 'Position');
      const attack = world.getComponent(aid, 'Attack');
      const consumer = world.getComponent(aid, 'EnergyConsumer');

      // Unpowered stationary offensive structures cannot fire (Design §2.1)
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

      const targetPosSnapshot = world.getComponent(targetId, 'Position');
      if (!targetPosSnapshot) continue;
      const targetCoords = { q: targetPosSnapshot.q, r: targetPosSnapshot.r };

      attack.timer = attack.cooldown;
      attack.lastTargetId = targetId;
      attack.shotsFired += 1;

      const isTargetAerial = world.hasComponent(targetId, 'AerialUnit');
      const antiAirMult = isTargetAerial ? (attack.antiAirMultiplier || 1.0) : 1.0;
      const primaryDamage = Math.max(1, Math.round(attack.damage * antiAirMult));

      this.activeProjectiles.push({
        fromQ: pos.q,
        fromR: pos.r,
        toQ: targetCoords.q,
        toR: targetCoords.r,
        faction: attack.faction,
        projectileType: attack.projectileType,
        progress: 0,
        speed: attack.faction === 'wind' ? 6.0 : 4.5,
      });

      this.applyDamage(world, targetId, primaryDamage, {
        attackerId: aid,
        owner: attack.owner,
        faction: attack.faction,
      });

      const splashHitIds = [];
      const chainHitIds = [];
      let repeaterTargetId = null;

      // A. Stone Mortar / Basalt Artillery Splash Damage (splashRadius > 0)
      if (attack.splashRadius && attack.splashRadius > 0) {
        const splashDamage = Math.max(
          1,
          Math.round(attack.damage * (attack.splashDamageFactor || 0.55))
        );
        const allCandidates = world.query(['Position', 'Health']);
        for (const sid of allCandidates) {
          if (sid === targetId || sid === aid || !world.hasEntity(sid)) continue;
          const sOwner = this._getEntityOwner(world, sid);
          if (!sOwner || sOwner === attack.owner || sOwner === 'neutral') continue;
          const sWarden = world.getComponent(sid, 'Warden');
          if (sWarden && (sWarden.state === 'stunned' || sWarden.state === 'carried' || sWarden.state === 'bound')) {
            continue;
          }
          if (world.hasComponent(sid, 'BridgeTile') && !attack.canTargetBridges) continue;

          const sPos = world.getComponent(sid, 'Position');
          if (this.grid.distance(targetCoords.q, targetCoords.r, sPos.q, sPos.r) <= attack.splashRadius) {
            this.applyDamage(world, sid, splashDamage, {
              attackerId: aid,
              owner: attack.owner,
              faction: attack.faction,
            });
            splashHitIds.push(sid);
          }
        }
        this.activeEffects.push({
          kind: 'splash',
          q: targetCoords.q,
          r: targetCoords.r,
          radius: attack.splashRadius,
          faction: attack.faction,
          progress: 0,
          speed: 2.8,
        });
      }

      // B. Gale Repeater Multi-Bolt Repeater (burstCount > 1)
      if (attack.burstCount && attack.burstCount > 1) {
        const excludeSet = new Set([targetId]);
        const secondTargetId = this.findTargetInRange(world, aid, pos, attack, excludeSet);
        if (secondTargetId && world.hasEntity(secondTargetId)) {
          const secPos = world.getComponent(secondTargetId, 'Position');
          const secCoords = { q: secPos.q, r: secPos.r };
          const secAerial = world.hasComponent(secondTargetId, 'AerialUnit');
          const secDmg = Math.max(
            1,
            Math.round(attack.damage * 0.7 * (secAerial ? (attack.antiAirMultiplier || 1.35) : 1.0))
          );
          this.applyDamage(world, secondTargetId, secDmg, {
            attackerId: aid,
            owner: attack.owner,
            faction: attack.faction,
          });
          repeaterTargetId = secondTargetId;
          this.activeProjectiles.push({
            fromQ: pos.q,
            fromR: pos.r,
            toQ: secCoords.q,
            toR: secCoords.r,
            faction: attack.faction,
            projectileType: attack.projectileType,
            progress: -0.15,
            speed: 6.0,
          });
        } else if (world.hasEntity(targetId) && !world.hasComponent(targetId, 'Warden')) {
          // Follow-up repeater bolt on primary non-Warden target
          const followUpDmg = Math.max(1, Math.round(primaryDamage * 0.5));
          this.applyDamage(world, targetId, followUpDmg, {
            attackerId: aid,
            owner: attack.owner,
            faction: attack.faction,
          });
          repeaterTargetId = targetId;
          this.activeProjectiles.push({
            fromQ: pos.q,
            fromR: pos.r,
            toQ: targetCoords.q,
            toR: targetCoords.r,
            faction: attack.faction,
            projectileType: attack.projectileType,
            progress: -0.15,
            speed: 6.0,
          });
        }
      }

      // C. Hailcaster Cryo-Beam Slow & Enemy Tower Freeze
      const cryoRes = this._applyCryoEffects(world, targetId, attack);
      if (cryoRes.slowed || cryoRes.frozenTower || attack.faction === 'rain') {
        this.activeEffects.push({
          kind: 'cryo_beam',
          fromQ: pos.q,
          fromR: pos.r,
          toQ: targetCoords.q,
          toR: targetCoords.r,
          faction: attack.faction,
          progress: 0,
          speed: 3.2,
        });
      }

      // D. Arc Pylon Multi-Target Chain Lightning (jumps up to attack.chainTargets nearby enemy targets)
      if (attack.chainTargets && attack.chainTargets > 1) {
        const hitSet = new Set([targetId, aid]);
        let arcOrigin = { q: targetCoords.q, r: targetCoords.r };
        const maxJumps = attack.chainTargets;
        const chainRadius = attack.chainRadius || 2;
        const webgl = world.getResource('webglPipeline');

        for (let jump = 0; jump < maxJumps; jump += 1) {
          let bestChainId = null;
          let bestDist = Infinity;
          const allTargets = world.query(['Position', 'Health']);

          for (const cid of allTargets) {
            if (hitSet.has(cid) || !world.hasEntity(cid)) continue;
            const cOwner = this._getEntityOwner(world, cid);
            if (!cOwner || cOwner === attack.owner || cOwner === 'neutral') continue;
            const cWarden = world.getComponent(cid, 'Warden');
            if (cWarden && (cWarden.state === 'stunned' || cWarden.state === 'carried' || cWarden.state === 'bound')) {
              continue;
            }
            if (world.hasComponent(cid, 'BridgeTile') && !attack.canTargetBridges) continue;

            const cPos = world.getComponent(cid, 'Position');
            const d = this.grid.distance(arcOrigin.q, arcOrigin.r, cPos.q, cPos.r);
            if (d <= chainRadius && d < bestDist) {
              bestDist = d;
              bestChainId = cid;
            }
          }

          if (!bestChainId) break;
          hitSet.add(bestChainId);
          const nextPos = world.getComponent(bestChainId, 'Position');
          const nextCoords = { q: nextPos.q, r: nextPos.r };
          const arcDamage = Math.max(1, Math.round(attack.damage * Math.pow(0.65, jump + 1)));

          this.applyDamage(world, bestChainId, arcDamage, {
            attackerId: aid,
            owner: attack.owner,
            faction: attack.faction,
          });
          chainHitIds.push(bestChainId);

          this.activeEffects.push({
            kind: 'chain_arc',
            fromQ: arcOrigin.q,
            fromR: arcOrigin.r,
            toQ: nextCoords.q,
            toR: nextCoords.r,
            faction: attack.faction,
            progress: 0,
            speed: 3.5,
          });
          if (webgl && typeof webgl.triggerLightningBolt === 'function') {
            webgl.triggerLightningBolt(arcOrigin.q, arcOrigin.r, nextCoords.q, nextCoords.r, '#c084fc');
          }

          arcOrigin = nextCoords;
        }
      }

      world.emit('combat:fired', {
        attackerId: aid,
        targetId,
        owner: attack.owner,
        faction: attack.faction,
        fromQ: pos.q,
        fromR: pos.r,
        toQ: targetCoords.q,
        toR: targetCoords.r,
        splashHitIds,
        chainHitIds,
        repeaterTargetId,
        frozenTower: cryoRes.frozenTower,
      });
    }
  }
}
