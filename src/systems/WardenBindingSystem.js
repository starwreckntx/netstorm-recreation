// Warden Capture & Altar Binding System — Design §1, §2.1, §5
// Manages Warden stun recovery timers, Transport/Hauler dispatch to pick up
// incapacitated enemy Wardens, carrying them across bridges to a friendly Altar,
// and completing the Altar Binding ritual for victory & tech progression.

export class WardenBindingSystem {
  constructor(grid, pathfinder) {
    this.name = 'WardenBindingSystem';
    this.grid = grid;
    this.pathfinder = pathfinder;
  }

  init(world) {
    world.setResource('wardenBindingSystem', this);
    world.on('warden:stunned', (payload) => {
      if (payload && payload.attackerOwner) {
        this.dispatchCaptureTransport(world, payload.attackerOwner, payload.wardenId);
      }
    });
  }

  findNearestFriendlyAltar(world, owner, fromQ, fromR) {
    const altarIds = world.query(['Position', 'Altar']);
    let bestAltarId = null;
    let bestPath = null;
    let bestScore = Infinity;

    for (const aid of altarIds) {
      const altar = world.getComponent(aid, 'Altar');
      if (altar.owner !== owner) continue;
      const aPos = world.getComponent(aid, 'Position');
      const busyPenalty = altar.ritualActive ? 1000 : 0;

      if (this.grid.distance(fromQ, fromR, aPos.q, aPos.r) <= 1) {
        const score = busyPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestAltarId = aid;
          bestPath = { found: true, path: [{ q: fromQ, r: fromR }], totalCost: 0 };
        }
        if (!altar.ritualActive) break;
        continue;
      }

      const res = this.pathfinder.findPathToAdjacent(world, fromQ, fromR, aPos.q, aPos.r);
      if (res.found && res.totalCost + busyPenalty < bestScore) {
        bestScore = res.totalCost + busyPenalty;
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
   * Dispatches the closest reachable friendly Hauler/Transport to pick up a stunned enemy Warden.
   */
  dispatchCaptureTransport(world, captorOwner = 'player', targetWardenId = null) {
    // Locate stunned enemy Warden if not explicitly provided
    let wardenId = targetWardenId;
    const scenario = world.getResource('scenario');
    if (!wardenId) {
      for (const pid of world.query(['Position', 'Warden'])) {
        const pr = world.getComponent(pid, 'Warden');
        if (!pr || pr.owner === captorOwner || pr.owner === 'neutral' || pr.state !== 'stunned') {
          continue;
        }
        if (
          scenario &&
          scenario.rivalPact &&
          (captorOwner === 'enemy' || captorOwner === 'enemy2') &&
          pr.owner !== 'player'
        ) {
          continue;
        }
        wardenId = pid;
        break;
      }
    }

    if (!wardenId || !world.hasEntity(wardenId)) {
      return { ok: false, reason: 'No stunned enemy Warden available for capture' };
    }

    const warden = world.getComponent(wardenId, 'Warden');
    if (!warden || warden.owner === captorOwner || warden.owner === 'neutral') {
      return { ok: false, reason: 'Cannot capture friendly or neutral Warden' };
    }
    if (
      scenario &&
      scenario.rivalPact &&
      (captorOwner === 'enemy' || captorOwner === 'enemy2') &&
      warden.owner !== 'player'
    ) {
      return { ok: false, reason: 'Rival Pact forbids capturing allied rival Warden' };
    }
    if (warden.state !== 'stunned') {
      return { ok: false, reason: `Target Warden is not stunned (state=${warden.state})` };
    }

    const pPos = world.getComponent(wardenId, 'Position');
    const gatherers = world.query(['Position', 'ResourceGatherer', 'Movement']);

    let bestTransportId = null;
    let bestPathResult = null;
    let bestCost = Infinity;

    for (const gid of gatherers) {
      if (world.hasComponent(gid, 'Warden')) continue;
      const gComp = world.getComponent(gid, 'ResourceGatherer');
      if (gComp.owner !== captorOwner) continue;
      if (gComp.state === 'carrying_warden') continue;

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
        reason: 'No friendly Transport/Hauler has a connected bridge path to the stunned Warden',
      };
    }

    const gComp = world.getComponent(bestTransportId, 'ResourceGatherer');
    const mov = world.getComponent(bestTransportId, 'Movement');
    gComp.state = 'to_stunned_warden';
    gComp.targetWardenId = wardenId;
    mov.path = bestPathResult.path;
    mov.pathIndex = mov.path.length > 1 ? 1 : 0;
    const last = mov.path[mov.path.length - 1];
    mov.targetQ = last.q;
    mov.targetR = last.r;

    world.emit('warden:capture_dispatched', {
      transportId: bestTransportId,
      wardenId,
      captorOwner,
    });

    return {
      ok: true,
      transportId: bestTransportId,
      wardenId,
      path: bestPathResult.path,
    };
  }

  _isWardenInActiveAltarRitual(world, wardenId) {
    for (const aid of world.query(['Altar'])) {
      const altar = world.getComponent(aid, 'Altar');
      if (altar && altar.ritualActive && altar.captiveWardenId === wardenId) {
        return true;
      }
    }
    return false;
  }

  update(world, dt) {
    // 1. Update Warden stun timers & carried positions
    const wardenIds = world.query(['Position', 'Warden', 'Health']);
    for (const pid of wardenIds) {
      const warden = world.getComponent(pid, 'Warden');
      const pPos = world.getComponent(pid, 'Position');
      const health = world.getComponent(pid, 'Health');

      if (warden.state === 'stunned') {
        if (this._isWardenInActiveAltarRitual(world, pid)) {
          warden.state = 'carried';
          continue;
        }
        warden.stunTimer -= dt;
        if (warden.stunTimer <= 0) {
          warden.state = 'idle';
          warden.stunTimer = 0;
          health.hp = Math.max(40, Math.round(health.maxHp * 0.45));
          world.emit('warden:recovered', { wardenId: pid, owner: warden.owner });
        }
      } else if (warden.state === 'carried') {
        if (this._isWardenInActiveAltarRitual(world, pid)) {
          continue;
        }
        const carrierId = warden.carriedByEntityId;
        if (!carrierId || !world.hasEntity(carrierId)) {
          // Carrier was destroyed -> Warden drops onto current tile in stunned state
          warden.state = 'stunned';
          warden.stunTimer = 8.0;
          warden.carriedByEntityId = null;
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

      if (gComp.state === 'to_stunned_warden') {
        const pid = gComp.targetWardenId;
        if (!pid || !world.hasEntity(pid)) {
          gComp.state = 'idle';
          gComp.targetWardenId = null;
          continue;
        }
        const warden = world.getComponent(pid, 'Warden');
        const pPos = world.getComponent(pid, 'Position');
        if (warden.state !== 'stunned') {
          gComp.state = 'idle';
          gComp.targetWardenId = null;
          continue;
        }

        if (this.grid.distance(gPos.q, gPos.r, pPos.q, pPos.r) <= 1) {
          // Pick up the incapacitated enemy Warden!
          warden.state = 'carried';
          warden.carriedByEntityId = gid;
          gComp.state = 'carrying_warden';

          const altarTarget = this.findNearestFriendlyAltar(world, gComp.owner, gPos.q, gPos.r);
          if (altarTarget) {
            mov.path = altarTarget.pathResult.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
            const last = mov.path[mov.path.length - 1];
            mov.targetQ = last.q;
            mov.targetR = last.r;
          }
          world.emit('warden:picked_up', {
            transportId: gid,
            wardenId: pid,
            captorOwner: gComp.owner,
          });
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          // Re-path toward stunned warden
          const repath = this.pathfinder.findPathToAdjacent(world, gPos.q, gPos.r, pPos.q, pPos.r);
          if (repath.found) {
            mov.path = repath.path;
            mov.pathIndex = mov.path.length > 1 ? 1 : 0;
          } else {
            gComp.state = 'idle';
            gComp.targetWardenId = null;
          }
        }
      } else if (gComp.state === 'carrying_warden') {
        const pid = gComp.targetWardenId;
        if (!pid || !world.hasEntity(pid)) {
          gComp.state = 'idle';
          gComp.targetWardenId = null;
          continue;
        }

        const altarTarget = this.findNearestFriendlyAltar(world, gComp.owner, gPos.q, gPos.r);
        if (!altarTarget) {
          continue;
        }

        if (this.grid.distance(gPos.q, gPos.r, altarTarget.q, altarTarget.r) <= 1) {
          const altar = world.getComponent(altarTarget.altarId, 'Altar');
          if (altar.ritualActive && altar.captiveWardenId && altar.captiveWardenId !== pid) {
            // Wait adjacent to the occupied Altar until its active Binding ritual finishes
            mov.path = [];
            mov.pathIndex = 0;
            continue;
          }
          // Deliver captive Warden to the Altar to begin the Binding Ritual!
          const altarPos = world.getComponent(altarTarget.altarId, 'Position');
          const warden = world.getComponent(pid, 'Warden');
          const pPos = world.getComponent(pid, 'Position');

          warden.carriedByEntityId = null;
          pPos.q = altarPos.q;
          pPos.r = altarPos.r;
          pPos.visualQ = altarPos.q;
          pPos.visualR = altarPos.r;

          altar.ritualActive = true;
          altar.ritualTimer = 0;
          altar.captiveWardenId = pid;

          gComp.state = 'idle';
          gComp.targetWardenId = null;
          mov.path = [];
          mov.pathIndex = 0;

          world.emit('altar:ritual_started', {
            altarId: altarTarget.altarId,
            wardenId: pid,
            owner: gComp.owner,
          });
        } else if (!mov.path || mov.pathIndex >= mov.path.length) {
          mov.path = altarTarget.pathResult.path;
          mov.pathIndex = mov.path.length > 1 ? 1 : 0;
        }
      }
    }

    // 3. Process Altar Binding Rituals
    const altarIds = world.query(['Position', 'Altar']);
    for (const aid of altarIds) {
      const altar = world.getComponent(aid, 'Altar');
      if (!altar.ritualActive || !altar.captiveWardenId) continue;

      altar.ritualTimer += dt;
      if (altar.ritualTimer >= altar.ritualDuration) {
        const captiveId = altar.captiveWardenId;
        altar.ritualActive = false;
        altar.ritualTimer = 0;
        altar.captiveWardenId = null;
        altar.bindingsCount += 1;

        let boundOwner = 'enemy';
        if (world.hasEntity(captiveId)) {
          const pr = world.getComponent(captiveId, 'Warden');
          if (pr) {
            boundOwner = pr.owner;
            if (altar.owner !== 'player' && boundOwner !== 'player') {
              // Rival-on-rival binding in 3-faction free-for-all: banish rival Warden back to its Haven
              // in temporary stunned recovery so the player can never be softlocked out of victory bindings.
              const cPos = world.getComponent(captiveId, 'Position');
              const islands = world.getResource('islands');
              if (cPos && islands) {
                for (const meta of islands.values()) {
                  if (meta.owner === boundOwner) {
                    cPos.q = meta.centerQ;
                    cPos.r = meta.centerR;
                    cPos.visualQ = meta.centerQ;
                    cPos.visualR = meta.centerR;
                    break;
                  }
                }
              }
              pr.carriedByEntityId = null;
              pr.state = 'stunned';
              pr.stunTimer = 6.0;
            } else {
              pr.state = 'bound';
            }
          }
        }

        // Increment bindingsCompleted on friendly Warden
        let totalOwnerBindings = 0;
        for (const pid of world.query(['Warden'])) {
          const pr = world.getComponent(pid, 'Warden');
          if (pr.owner === altar.owner) {
            pr.bindingsCompleted += 1;
            totalOwnerBindings = Math.max(totalOwnerBindings, pr.bindingsCompleted);
          }
        }
        if (totalOwnerBindings === 0) {
          totalOwnerBindings = altar.bindingsCount;
        }

        const scenario = world.getResource('scenario');
        const requiredBindings = scenario && Number.isFinite(scenario.victoryBindingsRequired)
          ? scenario.victoryBindingsRequired
          : 1;

        if (boundOwner === 'player' && altar.owner !== 'player') {
          world.setResource('matchResult', {
            status: 'defeat',
            winner: altar.owner,
            loser: 'player',
            bindingsCount: totalOwnerBindings,
          });
        } else if (altar.owner === 'player' && totalOwnerBindings >= requiredBindings) {
          world.setResource('matchResult', {
            status: 'victory',
            winner: 'player',
            loser: boundOwner,
            bindingsCount: totalOwnerBindings,
          });
        } else if (altar.owner !== 'player' && !scenario) {
          world.setResource('matchResult', {
            status: 'victory',
            winner: altar.owner,
            loser: boundOwner,
            bindingsCount: totalOwnerBindings,
          });
        }

        world.emit('warden:bound', {
          altarId: aid,
          wardenId: captiveId,
          victorOwner: altar.owner,
          boundOwner,
          bindingsCount: totalOwnerBindings,
        });
      }
    }
  }
}
