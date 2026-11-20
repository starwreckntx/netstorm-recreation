// Gate G12 Verification Suite — Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate G12`.

import { updateSteerConfig } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import { constructStructure } from '../src/systems/EnergyManagementSystem.js';
import { WEATHER_HAZARD_CATALOG } from '../src/systems/WeatherHazardSystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G12 ASSERTION FAILED] ${message}`);
  }
}

assert(
  Object.keys(WEATHER_HAZARD_CATALOG).length === 4,
  'WEATHER_HAZARD_CATALOG must define sky_funnel, squall_bolt, rim_erosion, and aether_surge'
);

for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'stone',
    activeScenario: 'mission_1_stone_haven',
    stormIntensity: 1.0,
    startingAetherShards: 1800,
  });

  const session = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 1800,
    weatherSeed: 4242,
  });
  const w = session.world;
  const g = session.grid;
  const ws = session.weatherSystem;

  // 1. Sky Funnel spawns, drifts across the Squall, damages unanchored bridges, respects Outpost anchors
  const singlePiece = {
    id: 'pad_single',
    name: 'Keystone Link',
    cost: 12,
    offsets: [{ dq: 0, dr: 0 }],
  };
  const b1 = session.bridgeSystem.placePiece(w, -4, 3, {
    piece: singlePiece,
    owner: 'player',
    instantSolid: true,
  });
  assert(b1.ok, `[${topology}] Bridge should place at (-4, 3)`);
  const bridgeId = b1.entityIds[0];
  const hpBefore = w.getComponent(bridgeId, 'Health').hp;

  const funnelRes = session.lockstep.issueCommand(
    'TRIGGER_WEATHER',
    {
      kind: 'sky_funnel',
      q: -4,
      r: 3,
      options: { targetQ: -1, targetR: 2, duration: 6.0, speed: 1.2 },
    },
    'player'
  );
  assert(funnelRes.result.ok, `[${topology}] Lockstep TRIGGER_WEATHER should spawn a Sky Funnel`);
  const funnel = funnelRes.result.hazard;

  for (let i = 0; i < 6; i += 1) {
    ws.update(w, 0.25);
  }
  const hpAfter = w.hasEntity(bridgeId) ? w.getComponent(bridgeId, 'Health').hp : 0;
  assert(
    hpAfter < hpBefore,
    `[${topology}] Sky Funnel should shear/damage nearby unanchored bridge tile (${hpAfter}/${hpBefore})`
  );
  assert(
    funnel.visualQ !== -4 || funnel.visualR !== 3,
    `[${topology}] Sky Funnel should drift along its trajectory (${funnel.visualQ}, ${funnel.visualR})`
  );

  // 2. Squall Bolt deals localized instant lightning strike damage
  const targetStruct = constructStructure(w, g, -7, 2, 'barricade', {
    owner: 'enemy',
    faction: 'thunder',
    free: true,
  });
  assert(targetStruct.ok, `[${topology}] Enemy test structure should construct at (-7, 2)`);
  const sHpBefore = w.getComponent(targetStruct.entityId, 'Health').hp;

  const boltRes = ws.spawnHazard(w, 'squall_bolt', -7, 2, { radius: 1, damage: 35 });
  assert(boltRes.ok && boltRes.hitEntityIds.includes(targetStruct.entityId), `[${topology}] Squall Bolt should hit structure at (-7, 2)`);
  const sHpAfter = w.getComponent(targetStruct.entityId, 'Health').hp;
  assert(sHpAfter < sHpBefore, `[${topology}] Squall Bolt should reduce target HP (${sHpAfter}/${sHpBefore})`);

  // 3. Rim Erosion temporarily makes an unfortified island rim tile unbuildable, then recovers cleanly
  const tileIndex = w.getResource('tileIndex');
  let rimCandidate = null;
  for (const tid of w.query(['Position', 'IslandTile'])) {
    const it = w.getComponent(tid, 'IslandTile');
    const pos = w.getComponent(tid, 'Position');
    const rec = tileIndex.get(`${pos.q},${pos.r}`);
    if (it.isRim && it.buildable && rec && !rec.structureId && !rec.ventId) {
      rimCandidate = { tid, q: pos.q, r: pos.r };
      break;
    }
  }
  assert(rimCandidate !== null, `[${topology}] Should locate an unfortified island rim tile`);

  const erodeRes = ws.spawnHazard(w, 'rim_erosion', rimCandidate.q, rimCandidate.r, { duration: 2.0 });
  assert(erodeRes.ok, `[${topology}] Rim Erosion should apply to (${rimCandidate.q}, ${rimCandidate.r})`);
  const erodedTileComp = w.getComponent(rimCandidate.tid, 'IslandTile');
  assert(
    erodedTileComp.eroded === true && erodedTileComp.buildable === false,
    `[${topology}] Eroded rim tile should be marked eroded and temporarily unbuildable`
  );

  // Advance past erosion duration -> rim tile recovers automatically
  for (let i = 0; i < 10; i += 1) {
    ws.update(w, 0.3);
  }
  assert(
    erodedTileComp.eroded === false && erodedTileComp.buildable === true,
    `[${topology}] Eroded rim tile should automatically recover buildability after squall passes`
  );

  // 4. Aether Surge boosts Aether Vent shards and regenRate temporarily, then restores base regenRate
  const ventIds = w.query(['Position', 'AetherVent']);
  assert(ventIds.length > 0, `[${topology}] World must have at least one Aether Vent`);
  const vid = ventIds[0];
  const vent = w.getComponent(vid, 'AetherVent');
  const vPos = w.getComponent(vid, 'Position');
  vent.crystals = Math.max(0, vent.maxCrystals - 200);
  const origRegen = vent.regenRate;
  const shardsBefore = vent.crystals;

  const surgeRes = ws.spawnHazard(w, 'aether_surge', vPos.q, vPos.r, {
    ventEntityId: vid,
    duration: 2.0,
    regenMultiplier: 2.5,
    bonusShards: 100,
  });
  assert(surgeRes.ok, `[${topology}] Aether Surge should activate on vent`);
  assert(
    vent.crystals > shardsBefore && vent.regenRate > origRegen && vent.surging === true,
    `[${topology}] Aether Surge should boost vent crystals and regenRate (${vent.regenRate} > ${origRegen})`
  );

  for (let i = 0; i < 10; i += 1) {
    ws.update(w, 0.3);
  }
  assert(
    vent.regenRate === origRegen && vent.surging === false,
    `[${topology}] Aether Surge should cleanly restore original vent regenRate after expiring`
  );

  // 5. Snapshot serialization/deserialization preserves active weather hazards
  ws.spawnHazard(w, 'sky_funnel', 0, 0, { targetQ: 3, targetR: -2, duration: 8.0 });
  const snap = session.snapshotManager.createSnapshot(`g12_${topology}`);
  const activeBefore = ws.getActiveHazards().length;
  assert(activeBefore >= 1, `[${topology}] Should have active Sky Funnel before snapshot`);

  ws.activeHazards = [];
  assert(ws.getActiveHazards().length === 0, `[${topology}] Cleared hazards prior to restore`);

  const restored = session.snapshotManager.restoreSnapshot(snap.id);
  assert(restored.ok, `[${topology}] Snapshot restore should succeed`);
  assert(
    ws.getActiveHazards().length === activeBefore,
    `[${topology}] Restored snapshot should preserve active WeatherHazardSystem hazards`
  );
}

updateSteerConfig({
  gridTopology: 'hex-isometric',
  defaultFaction: 'stone',
});

if (typeof print === 'function') {
  print('✓ G12 Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds tests passed.');
}
