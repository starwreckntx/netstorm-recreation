// High Priest Capture & Altar Sacrifice System — Blueprint §1, §2.1, §5
// Manages High Priest stun recovery timers, Transport/Golem dispatch to pick up
// incapacitated enemy Priests, carrying them across bridges to a friendly Altar,
// and completing the Altar Sacrifice ritual for victory & tech progression.

export class PriestCaptureSystem {
  constructor(grid, pathfinder) {
    this.name = 'PriestCaptureSystem';
    this.grid = grid;
    this.pathfinder = pathfinder;
  }

  init(world) {
    world.setResource('priestCaptureSystem', this);
    world.on('priest:stunned', (payload) => {
      if (payload && payload.attackerOwner) {
        this.dispatchCaptureTransport(world, payload.attackerOwner, payload.priestId);
      }
    });
  }

  findNearestFriendlyAltar(world, owner, fromQ, fromR) {
    const altarIds = world.query(['Position', 'Altar']);
    let bestAltarId = null;
    let bestPath = null;
    let bestCost = Infinity;

    for (const aid of altarIds) {
      const altar = world.getComponent(aid, 'Altar');
      if (altar.owner !== owner) continue;
      const aPos = world.getComponent(aid, 'Position');

      if (this.grid.distance(fromQ, fromR, aPos.q, aPos.r) <= 1) {
        return {
          altarId: aid,
          q: aPos.q,
          r: aPos.r,
          pathResult: { found: true, path: [{ q: fromQ, r: fromR }], totalCost: 0 },
        };
      }

      const res = this.pathfinder.findPathToAdjacent(world, fromQ, fromR, aPos.q, aPos.r);
      if (res.found && res.totalCost < bestCost) {
        bestCost = res.totalCost;
        bestAltarId = aid;
        bestPath = res;
      }
    }

    if (!bestAltarId) return null;
    const aPos = world.getComponent(bestAltarId, 'Position');
    return {
      altarId: bestAltarId,
      q: aPos.q,
      r: aPos.r,
      pathResult: bestPath,
    };
  }

  /**
   * Dispatches the closest reachable friendly Golem/Transport to pick up a stunned enemy High Priest.
   */
  dispatchCaptureTransport(world, captorOwner = 'player', targetPriestId = null) {
    // Locate stunned enemy Priest if not explicitly provided
    let priestId = targetPriestId;
    if (!priestId) {
      for (const pid of world.query(['Position', 'Priest'])) {
        const pr = world.getComponent(pid, 'Priest');
        if (pr.owner !== captorOwner && pr.state === 'stunned') {
          priestId = pid;
          break;
        }
      }
    }

    if (!priestId || !world.hasEntity(priestId)) {
      return { ok: false, reason: 'No stunned enemy High Priest available for capture' };
    }

    const priest = world.getComponent(priestId, 'Priest');
    if (priest.state !== 'stunned') {
      return { ok: false, reason: `Target High Priest is not stunned (state=${priest.state})` };
    }

    const pPos = world.getComponent(priestId, 'Position');
    const gatherers = world.query(['Position', 'ResourceGatherer', 'Movement']);

    let bestTransportId = null;
    let bestPathResult = null;
    let bestCost = Infinity;

    for (const gid of gatherers) {
      if (world.hasComponent(gid, 'Priest')) continue;
      const gComp = world.getComponent(gid, 'ResourceGatherer');
      if (gComp.owner !== captorOwner) continue;
      if (gComp.state === 'carrying_priest') continue;

      const gPos = world.getComponent(gid, 'Position');
      if (this.grid.distance(gPos.q, gPos.r, pPos.q, pPos.r) <= 1) {
        bestTransportId = gid;
        bestPathResult = { found: true, path: [{ q: gPos.q, r: gPos.r }], totalCost: 0 };
        break;
      }

      const pathRes = this.pathfinder.findPathToAdjacent(world, gPos.q, gPos.r, pPos.q, pPos.r);
      if (pathRes.found && pathRes.totalCost < bestCost) {
        bestCost = pathRes.totalCost;
        bestTransportId = gid;
        bestPathResult = pathRes;
      }
    }

    if (!bestTransportId) {
      return {
        ok: false,
        reason: 'No friendly Transport/Golem has a connected bridge path to the stunned High Priest',
      };
    }

    const gComp = world.getComponent(bestTransportId, 'ResourceGatherer');
    const mov = world.getComponent(bestTransportId, 'Movement');
    gComp.state = 'to_stunned_priest';
    gComp.targetPriestId = priestId;
    mov.path = bestPathResult.path;
    mov.pathIndex = mov.path.length > 1 ? 1 : 0;
    const last = mov.path[mov.path.length - 1];
    mov.targetQ = last.q;
    mov.targetR = last.r;

    world.emit('priest:capture_dispatched', {
      transportId: bestTransportId,
      priestId,
      captorOwner,
    });

    return {
      ok: true,
      transportId: bestTransportId,
      priestId,
      path: bestPathResult.path,
    };
  }

  update(world, dt) {
    // 1. Update Priest stun timers & carried positions
    const priestIds = world.query(['Position', 'Priest', 'Health']);
    for (const pid of priestIds) {
      const priest = world.getComponent(pid, 'Priest');
      const pPos = world.getComponent(pid, 'Position');
      const health = world.getComponent(pid, 'Health');

      if (priest.state === 'stunned') {
        priest.stunTimer -= dt;
        if (priest.stunTimer <= 0) {
          priest.state = 'idle';
          priest.stunTimer = 0;
          health.hp = Math.max(40, Math.round(health.maxHp * 0.45));
          world.emit('priest:recovered', { priestId: pid, owner: priest.owner });
        }
      } else if (priest.state === 'carried') {
        const carrierId = priest.carriedByEntityId;
        if (!carrierId || !world.hasEntity(carrierId)) {
          // Carrier was destroyed -> Priest drops onto current tile in stunned state
          priest.state = 'stunned';
          priest.stunTimer = 8.0;
          priest.carriedByEntityId = null;
        } else {
          const cPos = world.getComponent(carrierId, 'Position');
          pPos.q = cPos.q;
          pPos.r = cPos.r;
          pPos.visualQ = cPos.visualQ;
          pPos.visualR = cPos.visualR;
        }
      }
    }

    // 2. Update Transport capture & delivery states
    const gatherers = world.query(['Position', 'ResourceGatherer', 'Movement']);
    for (const gid of gatherers) {
      const gComp = world.getComponent(gid, 'ResourceGatherer');
      const gPos = world.getComponent(gid, 'Position');
      const mov = world.getComponent(gid, 'Movement');

      if (gComp.state === 'to_stunned_priest') {
        const pid = gComp.targetPriestId;
        if (!pid || !world.hasEntity(pid)) {
          gComp.state = 'idle';
          gComp.targetPriestId = null;
          continue;
        }
        const priest = world.getComponent(pid, 'Priest');
        const pPos = world.getComponent(pid, 'Position');
        if (priest.state !== 'stunned') {
          gComp.state = 'idle';
          gComp.targetPriestId = null;
          continue;
        }

        if (this.grid.distance(gPos.q, gPos.r, pPos.q, pPos.r) <= 1) {
          // Pick up the incapacitated enemy High Priest!
          priest.state = 'carried';
          priest.carriedByEntityId = gid;
          gComp.state = 'carrying_priest';

          const altarTarget = this.findNearestFriendlyAltar(world, gComp.owner, gPos.q, gPos.r);
          if (altarTarget) {
            mov.path = altarTarget.pathResult.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
            const last = mov.path[mov.path.length - 1];
            mov.targetQ = last.q;
            mov.targetR = last.r;
          }
          world.emit('priest:picked_up', {
            transportId: gid,
            priestId: pid,
            captorOwner: gComp.owner,
          });
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          // Re-path toward stunned priest
          const repath = this.pathfinder.findPathToAdjacent(world, gPos.q, gPos.r, pPos.q, pPos.r);
          if (repath.found) {
            mov.path = repath.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
          } else {
            gComp.state = 'idle';
            gComp.targetPriestId = null;
          }
        }
      } else if (gComp.state === 'carrying_priest') {
        const pid = gComp.targetPriestId;
        if (!pid || !world.hasEntity(pid)) {
          gComp.state = 'idle';
          gComp.targetPriestId = null;
          continue;
        }

        const altarTarget = this.findNearestFriendlyAltar(world, gComp.owner, gPos.q, gPos.r);
        if (!altarTarget) {
          continue;
        }

        if (this.grid.distance(gPos.q, gPos.r, altarTarget.q, altarTarget.r) <= 1) {
          // Deliver captive High Priest to the Altar to begin the Sacrifice Ritual!
          const altar = world.getComponent(altarTarget.altarId, 'Altar');
          const altarPos = world.getComponent(altarTarget.altarId, 'Position');
          const priest = world.getComponent(pid, 'Priest');
          const pPos = world.getComponent(pid, 'Position');

          priest.carriedByEntityId = null;
          pPos.q = altarPos.q;
          pPos.r = altarPos.r;
          pPos.visualQ = altarPos.q;
          pPos.visualR = altarPos.r;

          altar.ritualActive = true;
          altar.ritualTimer = 0;
          altar.captivePriestId = pid;

          gComp.state = 'idle';
          gComp.targetPriestId = null;
          mov.path = [];
          mov.pathIndex = 0;

          world.emit('altar:ritual_started', {
            altarId: altarTarget.altarId,
            priestId: pid,
            owner: gComp.owner,
          });
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          mov.path = altarTarget.pathResult.path;
          mov.pathIndex = mov.path.length > 1 ? 1 : 0;
        }
      }
    }

    // 3. Process Altar Sacrifice Rituals
    const altarIds = world.query(['Position', 'Altar']);
    for (const aid of altarIds) {
      const altar = world.getComponent(aid, 'Altar');
      if (!altar.ritualActive || !altar.captivePriestId) continue;

      altar.ritualTimer += dt;
      if (altar.ritualTimer >= altar.ritualDuration) {
        const captiveId = altar.captivePriestId;
        altar.ritualActive = false;
        altar.ritualTimer = 0;
        altar.captivePriestId = null;
        altar.sacrificesCount += 1;

        let sacrificedOwner = 'enemy';
        if (world.hasEntity(captiveId)) {
          const pr = world.getComponent(captiveId, 'Priest');
          if (pr) {
            sacrificedOwner = pr.owner;
            pr.state = 'sacrificed';
          }
        }

        // Increment sacrificesCompleted on friendly Priest
        for (const pid of world.query(['Priest'])) {
          const pr = world.getComponent(pid, 'Priest');
          if (pr.owner === altar.owner) {
            pr.sacrificesCompleted += 1;
          }
        }

        world.setResource('matchResult', {
          status: 'victory',
          winner: altar.owner,
          loser: sacrificedOwner,
          sacrificesCount: altar.sacrificesCount,
        });

        world.emit('priest:sacrificed', {
          altarId: aid,
          priestId: captiveId,
          victorOwner: altar.owner,
          sacrificedOwner,
          sacrificesCount: altar.sacrificesCount,
        });
      }
    }
  }
}
