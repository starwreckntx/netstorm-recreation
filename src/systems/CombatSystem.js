// Stationary & Aerial Combat, Ballistic Trajectories, Smart Targeting & Combat Juice — Gates G5, G11 & P16
// Processes autonomous attacks from powered offensive structures (Stone Mortar parabolic splash artillery,
// Gale Repeater twin multi-bolt volleys, Hailcaster cryo-beam & tower freeze,
// Arc Pylon 3-jump jagged chain lightning), tower target-priority modes (`warden` / `closest` / `aerial`),
// floating shard/damage indicators, and screen-shake / micro hit-stop polish.

import { tileKey } from '../grid/IsometricGrid.js';
import { steerConfig } from '../config/steerConfig.js';
import { TARGET_PRIORITY_MODES } from '../ecs/components.js';

export { TARGET_PRIORITY_MODES };

export const TRAJECTORY_PROFILES = {
  stone: {
    trajectoryKind: 'mortar_arc',
    baseArcHeight: 34,
    arcPerTile: 6.5,
    maxArcHeight: 64,
    speed: 3.2,
  },
  wind: {
    trajectoryKind: 'multi_bolt_volley',
    baseArcHeight: 4,
    arcPerTile: 0,
    maxArcHeight: 4,
    speed: 6.5,
    volleySpreadPx: 5.5,
  },
  rain: {
    trajectoryKind: 'cryo_beam',
    baseArcHeight: 3,
    arcPerTile: 0,
    maxArcHeight: 3,
    speed: 5.2,
  },
  thunder: {
    trajectoryKind: 'chain_arc',
    baseArcHeight: 0,
    arcPerTile: 0,
    maxArcHeight: 0,
    speed: 7.5,
  },
};

export class CombatSystem {
  constructor(grid) {
    this.name = 'CombatSystem';
    this.grid = grid;
    this.activeProjectiles = [];
    this.activeEffects = [];
    this.floatingIndicators = [];
    this.nextIndicatorId = 1;
    this.screenShake = {
      trauma: 0,
      offsetX: 0,
      offsetY: 0,
      phase: 0,
    };
    this.hitStopTimer = 0;
  }

  /**
   * Pure trajectory sampler returning interpolated grid position, vertical arc lift (px),
   * and lateral volley offset (px) for progress in [0..1].
   */
  static sampleProjectilePoint(proj, progress = proj ? proj.progress : 0) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const q = proj.fromQ + (proj.toQ - proj.fromQ) * p;
    const r = proj.fromR + (proj.toR - proj.fromR) * p;
    const kind = proj.trajectoryKind || 'mortar_arc';
    const arcHeight = Number(proj.arcHeight ?? 18);

    let heightPx = 0;
    if (kind === 'mortar_arc') {
      // High parabolic ballistic lob peaking at p = 0.5
      heightPx = Math.round(4 * p * (1 - p) * arcHeight * 100) / 100;
    } else if (kind === 'multi_bolt_volley') {
      // Flat high-velocity crossbow dart with subtle lift
      heightPx = Math.round(Math.sin(p * Math.PI) * arcHeight * 100) / 100;
    } else if (kind === 'cryo_beam') {
      heightPx = Math.round(Math.sin(p * Math.PI) * arcHeight * 100) / 100;
    } else {
      heightPx = 0;
    }

    const envelope = Math.sin(p * Math.PI);
    const lateralPx = proj.lateralOffset
      ? Math.round(proj.lateralOffset * (0.35 + 0.65 * envelope) * 100) / 100
      : 0;

    return {
      q,
      r,
      progress: p,
      heightPx,
      lateralPx,
      trajectoryKind: kind,
    };
  }

  sampleProjectilePoint(proj, progress) {
    return CombatSystem.sampleProjectilePoint(proj, progress);
  }

  init(world) {
    world.setResource('combatSystem', this);
    if (world._p16CombatJuiceBound) return;
    world._p16CombatJuiceBound = true;

    world.on('combat:hit', (payload) => {
      if (!payload) return;
      if (steerConfig.floatingNumbers !== false) {
        const text = payload.absorbedByShield
          ? `-${payload.damage} 🛡️`
          : `-${payload.damage}`;
        const color = payload.absorbedByShield
          ? '#38bdf8'
          : (payload.attackerOwner === 'player' ? '#fbbf24' : '#f87171');
        this.spawnFloatingIndicator({
          kind: 'damage',
          text,
          amount: payload.damage,
          absorbedByShield: Boolean(payload.absorbedByShield),
          q: payload.q ?? 0,
          r: payload.r ?? 0,
          color,
          speed: 1.15,
          risePx: 26,
        });
      }
    });

    world.on('combat:destroyed', () => {
      this.triggerScreenShake(0.34);
    });

    world.on('warden:stunned', (payload) => {
      if (steerConfig.floatingNumbers !== false && payload) {
        this.spawnFloatingIndicator({
          kind: 'status',
          text: '💫 STUNNED!',
          amount: 0,
          q: payload.q ?? 0,
          r: payload.r ?? 0,
          color: '#fde047',
          speed: 0.85,
          risePx: 34,
        });
      }
      this.triggerScreenShake(0.65);
      this.triggerHitStop(0.045);
    });

    world.on('warden:bound', () => {
      this.triggerScreenShake(0.85);
      this.triggerHitStop(0.06);
    });

    world.on('spell:cast', () => {
      this.triggerScreenShake(0.48);
      this.triggerHitStop(0.03);
    });

    world.on('crystal:deposited', (payload) => {
      if (steerConfig.floatingNumbers === false || !payload || payload.amount <= 0) return;
      // Anchor floating shard indicator above owner's Altar or Workshop
      let anchor = null;
      for (const sid of world.query(['Position', 'Structure'])) {
        const st = world.getComponent(sid, 'Structure');
        if (st.owner === payload.owner && (st.structureType === 'workshop' || st.structureType === 'altar')) {
          anchor = world.getComponent(sid, 'Position');
          if (st.structureType === 'altar') break;
        }
      }
      if (!anchor) {
        for (const wid of world.query(['Position', 'Warden'])) {
          const wd = world.getComponent(wid, 'Warden');
          if (wd.owner === payload.owner) {
            anchor = world.getComponent(wid, 'Position');
            break;
          }
        }
      }
      this.spawnFloatingIndicator({
        kind: 'shard',
        text: `+${Math.round(payload.amount)} 💎`,
        amount: Math.round(payload.amount),
        owner: payload.owner,
        q: anchor ? anchor.q : -8,
        r: anchor ? anchor.r : 2,
        color: '#38bdf8',
        speed: 0.95,
        risePx: 28,
      });
    });
  }

  getActiveProjectiles() {
    return this.activeProjectiles;
  }

  getActiveEffects() {
    return this.activeEffects;
  }

  getFloatingIndicators() {
    return this.floatingIndicators;
  }

  getScreenShake() {
    if (steerConfig.screenShakeEnabled === false) {
      return { trauma: 0, offsetX: 0, offsetY: 0, phase: this.screenShake.phase };
    }
    return { ...this.screenShake };
  }

  getHitStopRemaining() {
    if (steerConfig.screenShakeEnabled === false) return 0;
    return this.hitStopTimer;
  }

  spawnFloatingIndicator(spec = {}) {
    if (steerConfig.floatingNumbers === false) return null;
    const indicator = {
      id: `ind_${this.nextIndicatorId++}`,
      kind: spec.kind || 'damage',
      text: String(spec.text || ''),
      amount: Number(spec.amount || 0),
      owner: spec.owner || null,
      absorbedByShield: Boolean(spec.absorbedByShield),
      q: Number(spec.q || 0),
      r: Number(spec.r || 0),
      color: spec.color || '#f8fafc',
      progress: 0,
      speed: Number(spec.speed || 1.1),
      risePx: Number(spec.risePx || 26),
    };
    this.floatingIndicators.push(indicator);
    if (this.floatingIndicators.length > 64) {
      this.floatingIndicators.shift();
    }
    return indicator;
  }

  triggerScreenShake(traumaDelta = 0.35) {
    if (steerConfig.screenShakeEnabled === false) {
      this.screenShake.trauma = 0;
      this.screenShake.offsetX = 0;
      this.screenShake.offsetY = 0;
      return this.getScreenShake();
    }
    const nextTrauma = Math.max(0, Math.min(1.0, this.screenShake.trauma + Number(traumaDelta || 0)));
    this.screenShake.trauma = nextTrauma;
    const amp = nextTrauma * nextTrauma * 10;
    this.screenShake.phase += 1.7;
    this.screenShake.offsetX = Math.round(Math.sin(this.screenShake.phase * 7.3) * amp * 100) / 100;
    this.screenShake.offsetY = Math.round(Math.cos(this.screenShake.phase * 5.9) * amp * 0.75 * 100) / 100;
    return this.getScreenShake();
  }

  triggerHitStop(durationSec = 0.04) {
    if (steerConfig.screenShakeEnabled === false) {
      this.hitStopTimer = 0;
      return 0;
    }
    this.hitStopTimer = Math.max(this.hitStopTimer, Math.min(0.12, Number(durationSec) || 0));
    return this.hitStopTimer;
  }

  advanceJuiceTimers(realDt = 0.016) {
    const dt = Math.max(0, Number(realDt) || 0);
    if (steerConfig.screenShakeEnabled === false) {
      this.screenShake.trauma = 0;
      this.screenShake.offsetX = 0;
      this.screenShake.offsetY = 0;
      this.hitStopTimer = 0;
      return;
    }
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, Math.round((this.hitStopTimer - dt) * 10000) / 10000);
    }
    if (this.screenShake.trauma > 0) {
      this.screenShake.trauma = Math.max(0, this.screenShake.trauma - dt * 1.85);
      this.screenShake.phase += dt * 38;
      const amp = this.screenShake.trauma * this.screenShake.trauma * 10;
      this.screenShake.offsetX = Math.round(Math.sin(this.screenShake.phase) * amp * 100) / 100;
      this.screenShake.offsetY = Math.round(Math.cos(this.screenShake.phase * 1.37) * amp * 0.75 * 100) / 100;
    } else {
      this.screenShake.offsetX = 0;
      this.screenShake.offsetY = 0;
    }
  }

  setTowerTargetPriority(world, entityId, mode, expectedOwner = null) {
    if (!TARGET_PRIORITY_MODES.includes(mode)) {
      return { ok: false, reason: `Unknown target priority mode "${mode}"` };
    }
    if (!world || !world.hasEntity(entityId)) {
      return { ok: false, reason: `Entity ${entityId} does not exist` };
    }
    const attack = world.getComponent(entityId, 'Attack');
    if (!attack) {
      return { ok: false, reason: `Entity ${entityId} has no Attack component` };
    }
    if (expectedOwner && attack.owner !== expectedOwner) {
      return { ok: false, reason: `Entity ${entityId} belongs to "${attack.owner}", not "${expectedOwner}"` };
    }
    attack.targetPriority = mode;
    world.emit('combat:priority_changed', {
      entityId,
      owner: attack.owner,
      targetPriority: mode,
    });
    return { ok: true, entityId, targetPriority: mode };
  }

  cycleTowerTargetPriority(world, entityId) {
    if (!world || !world.hasEntity(entityId)) {
      return { ok: false, reason: `Entity ${entityId} does not exist` };
    }
    const attack = world.getComponent(entityId, 'Attack');
    if (!attack) {
      return { ok: false, reason: `Entity ${entityId} has no Attack component` };
    }
    const curIdx = TARGET_PRIORITY_MODES.indexOf(attack.targetPriority || 'warden');
    const nextMode = TARGET_PRIORITY_MODES[(curIdx + 1) % TARGET_PRIORITY_MODES.length];
    return this.setTowerTargetPriority(world, entityId, nextMode);
  }

  setOwnerTargetPriority(world, owner = 'player', mode = 'warden') {
    if (!TARGET_PRIORITY_MODES.includes(mode)) {
      return { ok: false, reason: `Unknown target priority mode "${mode}"` };
    }
    const updatedIds = [];
    for (const eid of world.query(['Attack', 'Structure'])) {
      const att = world.getComponent(eid, 'Attack');
      if (att && att.owner === owner) {
        att.targetPriority = mode;
        updatedIds.push(eid);
      }
    }
    world.emit('combat:priority_changed', {
      owner,
      targetPriority: mode,
      updatedCount: updatedIds.length,
    });
    return { ok: true, owner, targetPriority: mode, updatedIds };
  }

  _areOwnersHostile(world, attackerOwner, targetOwner) {
    if (!targetOwner || targetOwner === attackerOwner || targetOwner === 'neutral') {
      return false;
    }
    const scenario = world ? world.getResource('scenario') : null;
    if (scenario && scenario.rivalPact) {
      const aIsRival = attackerOwner === 'enemy' || attackerOwner === 'enemy2';
      const bIsRival = targetOwner === 'enemy' || targetOwner === 'enemy2';
      if (aIsRival && bIsRival) return false;
    }
    return true;
  }

  _buildLightningSegments(fromQ, fromR, toQ, toR, seedStep = 1) {
    const steps = 5;
    const segments = [];
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const baseQ = fromQ + (toQ - fromQ) * t;
      const baseR = fromR + (toR - fromR) * t;
      const jag = (s === 0 || s === steps)
        ? 0
        : Math.sin((s + seedStep) * 2.35) * 0.22;
      segments.push({
        q: Math.round((baseQ + jag) * 1000) / 1000,
        r: Math.round((baseR - jag * 0.7) * 1000) / 1000,
      });
    }
    return segments;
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
   * Selects the best enemy target in range [minRange, range] according to `attack.targetPriority`:
   *   - `'warden'` (default): Active enemy Warden -> Aerial/Towers -> Haulers -> Structures -> Bridges
   *   - `'closest'`: Nearest valid hostile target by grid distance
   *   - `'aerial'`: Enemy Aerial Siege Units first, falling back to standard priority when skies are clear
   */
  findTargetInRange(world, attackerId, pos, attack, excludeIds = null) {
    const candidates = world.query(['Position', 'Health']);
    let bestTargetId = null;
    let bestScore = -Infinity;
    const minRange = attack.minRange !== undefined ? attack.minRange : 1;
    const attackerAerial = world.getComponent(attackerId, 'AerialUnit');
    const preferredTargetId = attackerAerial ? attackerAerial.targetEntityId : null;
    const priorityMode = attack.targetPriority || 'warden';

    for (const tid of candidates) {
      if (tid === attackerId) continue;
      if (excludeIds && excludeIds.has(tid)) continue;
      const tOwner = this._getEntityOwner(world, tid);
      if (!this._areOwnersHostile(world, attack.owner, tOwner)) continue;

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

      let basePriority = 10;
      if (warden) {
        basePriority = 100;
      } else if (isAerialTarget) {
        basePriority = attack.faction === 'wind' ? 85 : 68;
      } else if (world.hasComponent(tid, 'Attack')) {
        basePriority = 70;
      } else if (world.hasComponent(tid, 'ResourceGatherer')) {
        basePriority = 50;
      } else if (world.hasComponent(tid, 'Structure')) {
        basePriority = 40;
      } else if (isBridge) {
        basePriority = 25;
      }

      let score = basePriority - dist * 2;
      if (priorityMode === 'closest') {
        score = 300 - dist * 40 + basePriority * 0.05;
      } else if (priorityMode === 'aerial') {
        score = isAerialTarget ? (320 - dist * 3) : (basePriority - dist * 2);
      }

      if (preferredTargetId !== null && tid === preferredTargetId) {
        score += 400;
      }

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

  _createProjectileSpec(fromPos, toCoords, attack, options = {}) {
    const profile = TRAJECTORY_PROFILES[attack.faction] || TRAJECTORY_PROFILES.stone;
    const dist = this.grid.distance(fromPos.q, fromPos.r, toCoords.q, toCoords.r);
    const arcHeight = Math.min(
      profile.maxArcHeight,
      profile.baseArcHeight + dist * (profile.arcPerTile || 0)
    );
    const boltIndex = options.boltIndex ?? 0;
    const spread = profile.volleySpreadPx || 0;
    const lateralOffset = options.lateralOffset !== undefined
      ? options.lateralOffset
      : (profile.trajectoryKind === 'multi_bolt_volley'
        ? (boltIndex % 2 === 0 ? -spread : spread)
        : 0);

    return {
      fromQ: fromPos.q,
      fromR: fromPos.r,
      toQ: toCoords.q,
      toR: toCoords.r,
      faction: attack.faction,
      projectileType: attack.projectileType,
      trajectoryKind: profile.trajectoryKind,
      arcHeight: Math.round(arcHeight * 100) / 100,
      lateralOffset,
      boltIndex,
      progress: options.progress ?? 0,
      speed: options.speed ?? profile.speed,
    };
  }

  update(world, dt) {
    // 1. Update visual projectiles, transient combat effects, floating numbers & camera shake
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
    if (steerConfig.floatingNumbers === false) {
      this.floatingIndicators.length = 0;
    } else {
      for (let i = this.floatingIndicators.length - 1; i >= 0; i -= 1) {
        const ind = this.floatingIndicators[i];
        ind.progress += dt * (ind.speed || 1.1);
        if (ind.progress >= 1.0) {
          this.floatingIndicators.splice(i, 1);
        }
      }
    }
    this.advanceJuiceTimers(dt);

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

      const primaryProj = this._createProjectileSpec(pos, targetCoords, attack, {
        boltIndex: 0,
        progress: 0,
      });
      this.activeProjectiles.push(primaryProj);

      // Arc Pylon primary electrical arc from tower spire to initial target
      if (attack.faction === 'thunder') {
        this.activeEffects.push({
          kind: 'chain_arc',
          fromQ: pos.q,
          fromR: pos.r,
          toQ: targetCoords.q,
          toR: targetCoords.r,
          segments: this._buildLightningSegments(pos.q, pos.r, targetCoords.q, targetCoords.r, attack.shotsFired),
          hopIndex: 0,
          faction: attack.faction,
          progress: 0,
          speed: 3.6,
        });
      }

      this.applyDamage(world, targetId, primaryDamage, {
        attackerId: aid,
        owner: attack.owner,
        faction: attack.faction,
      });

      const splashHitIds = [];
      const chainHitIds = [];
      let repeaterTargetId = null;

      // A. Stone Mortar / Basalt Artillery Parabolic Splash Damage (splashRadius > 0)
      if (attack.splashRadius && attack.splashRadius > 0) {
        const splashDamage = Math.max(
          1,
          Math.round(attack.damage * (attack.splashDamageFactor || 0.55))
        );
        const allCandidates = world.query(['Position', 'Health']);
        for (const sid of allCandidates) {
          if (sid === targetId || sid === aid || !world.hasEntity(sid)) continue;
          const sOwner = this._getEntityOwner(world, sid);
          if (!this._areOwnersHostile(world, attack.owner, sOwner)) continue;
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
        this.triggerScreenShake(0.24);
      }

      // B. Gale Repeater Multi-Bolt Volley (burstCount > 1)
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
          this.activeProjectiles.push(
            this._createProjectileSpec(pos, secCoords, attack, {
              boltIndex: 1,
              progress: -0.14,
            })
          );
        } else if (world.hasEntity(targetId) && !world.hasComponent(targetId, 'Warden')) {
          // Follow-up twin volley bolt on primary non-Warden target
          const followUpDmg = Math.max(1, Math.round(primaryDamage * 0.5));
          this.applyDamage(world, targetId, followUpDmg, {
            attackerId: aid,
            owner: attack.owner,
            faction: attack.faction,
          });
          repeaterTargetId = targetId;
          this.activeProjectiles.push(
            this._createProjectileSpec(pos, targetCoords, attack, {
              boltIndex: 1,
              progress: -0.14,
            })
          );
        } else {
          // Visual twin volley companion bolt even when primary target was just destroyed/stunned
          this.activeProjectiles.push(
            this._createProjectileSpec(pos, targetCoords, attack, {
              boltIndex: 1,
              progress: -0.14,
            })
          );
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
          frozenTower: cryoRes.frozenTower,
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
            if (!this._areOwnersHostile(world, attack.owner, cOwner)) continue;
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
            segments: this._buildLightningSegments(
              arcOrigin.q,
              arcOrigin.r,
              nextCoords.q,
              nextCoords.r,
              attack.shotsFired + jump + 1
            ),
            hopIndex: jump + 1,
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
        trajectoryKind: primaryProj.trajectoryKind,
        targetPriority: attack.targetPriority || 'warden',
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
