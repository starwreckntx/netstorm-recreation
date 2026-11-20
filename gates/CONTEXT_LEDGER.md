# NetStorm Recreation — Context Continuity Ledger (`CONTEXT_LEDGER.md`)

> **Purpose**: This ledger is the cross-gate memory backbone. At the start of any work session or after context compaction, read `gates/STATE.json`, `gates/STEER.md`, and the latest Gate Snapshot below (or run `python3 scripts/gate.py brief`) to recover 100% of architectural invariants, ECS schemas, and user steering directives.

---

## Core Architectural Invariants (Must Hold Across All Gates)

1. **Zero-Build Native ES Modules**: All game code in `src/` uses standard ES module imports (`import { ... } from './...'`) so it runs directly in the browser AND in the JavaScriptCore (`jsc`) test harness without external bundlers.
2. **Entity-Component System (`src/ecs/World.js`)**:
   - Entities are numeric IDs (`number`).
   - Components are plain data objects registered by component type name (`Position`, `IslandTile`, `StormGeyser`, `BridgeTile`, `Priest`, `ResourceGatherer`, `EnergySource`, `EnergyConsumer`, `Attack`, `Defense`, `Health`, `Altar`).
   - Systems extend or implement `{ name, update(world, dt) }` and query entities via `world.query(['ComponentA', 'ComponentB'])`.
3. **Dual-Mode Isometric Coordinate System (`src/grid/IsometricGrid.js`)**:
   - All world coordinates use `(q, r, elevation)` axial/grid coordinates.
   - `grid.gridToScreen(q, r, elevation)` and `grid.screenToGrid(screenX, screenY)` dynamically honor `steerConfig.gridTopology` (`"hex-isometric"` vs `"square-isometric"`).
   - `grid.getNeighbors(q, r)` returns 6 neighbors in `"hex-isometric"` mode and 4 cardinal (or 8 diagonal) neighbors in `"square-isometric"` mode.
   - Screen drawing coordinates snap to integers (`Math.round`) per Blueprint §3.1/§7.1 performance recommendations.
4. **Live Steering Binding (`src/config/steerConfig.js`)**:
   - Auto-generated/synced by `scripts/gate.py` from `gates/STATE.json`, and overridable at runtime in the browser via the **Gate & Steer HUD**.

---

## Gate Snapshots

### [Gate G0] Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine (Active)
- **Status**: `ready_for_review`
- **Blueprint Coverage**:
  - **§1 & §2**: Nimbus floating sky island theme, 4 Furies palette (`Sun`, `Wind`, `Rain`, `Thunder`), Storm Geyser & Altar concepts.
  - **§3 & §7**: Layered HTML5 Canvas rendering (`#sky-canvas` static/parallax background + `#world-canvas` depth-sorted isometric entities) with integer coordinate snapping and `requestAnimationFrame` loop.
  - **§4**: Full mathematical implementation of both **Hexagonal Isometric** (`axial q,r`) and **Square Diamond Isometric** grids, with live toggle in the Steer HUD.
  - **§5**: Complete `World` ECS kernel with entity lifecycle, component bitmask/map queries, deterministic `tick(dt)`, and initial systems (`IslandRenderSystem`, `GeyserAnimationSystem`, `BridgePreviewSystem`).
- **Next Gate (`G1`) Target**:
  - Multi-island Nimbus archipelago generation (`src/world/IslandGenerator.js`), multi-tier cliff elevation rendering, interactive Storm Geyser crystal emission, minimap, and camera pan/zoom controls.

### [Gate G0 -> G1] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G0` — Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js`) passed.
- **Summary**: Implemented ECS World kernel, dual-topology hex/square IsometricGrid math, HTML5 layered viewport & Steer HUD scaffold.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G1` — World of Nimbus: Floating Islands, Elevation & Storm Geysers

### [Gate G1 -> G2] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G1` — World of Nimbus: Floating Islands, Elevation & Storm Geysers
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js`) passed.
- **Summary**: Implemented seeded floating IslandGenerator with multi-tier elevations, cliff rims, StormGeyserSystem, and full ECS component catalog.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G2` — Tetris-Style Bridge-Building & Structural Stability System

### [Gate G2 -> G3] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G2` — Tetris-Style Bridge-Building & Structural Stability System
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js`) passed.
- **Summary**: Implemented Tetris-style BridgeBuildingSystem with polyomino rotation, stability state machine (cracked->stabilizing->solid), unconnected bridge decay, and island connectivity graph.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G3` — Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation

### [Gate G3 -> G4] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G3` — Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g3_pathfinding.test.js`) passed.
- **Summary**: Implemented bridge-aware AStarPathfinder and NavigationSystem with stability traversal weights, dynamic path invalidation on bridge collapse, high-cost obstacle evaluation, and local steering.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G4` — High Priest, Golems/Transports & Storm Crystal Economy

### [Gate G4 -> G5] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G4` — High Priest, Golems/Transports & Storm Crystal Economy
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g4_economy_and_units.test.js`) passed.
- **Summary**: Implemented ResourceGatheringSystem, High Priest & automated Golem harvesting state machine, and Storm Crystal economy.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G5` — Elemental Factions, Energy Grid & Stationary Combat Structures

### [Gate G5 -> G6] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G5` — Elemental Factions, Energy Grid & Stationary Combat Structures
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g5_factions_and_combat.test.js`) passed.
- **Summary**: Implemented EnergyManagementSystem (universal Sun power + 4 Furies), bridge-mountable structure construction, and CombatSystem with High Priest stunning.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G6` — High Priest Capture, Altar Sacrifice & Tech Progression

### [Gate G6 -> G7] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G6` — High Priest Capture, Altar Sacrifice & Tech Progression
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g6_capture_and_progression.test.js`) passed.
- **Summary**: Implemented PriestCaptureSystem (stun recovery, transport pickup, Altar ritual sacrifice & victory) and ProgressionSystem (tiered Fury tech unlocks & AI opponent).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep

### [Gate G7 -> G7] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js`) passed.
- **Summary**: Implemented WebAudioSystem, AssetManager sprite atlas pipeline, LockstepCommandManager deterministic multiplayer sync, and IsometricRenderer full browser game.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep

### [Gate G7 -> G8] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js`) passed.
- **Summary**: User approved Gate G7 live render; advancing to Gate G8 (WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary"}`
- **Now Entering**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio

### [Gate G8 -> G8] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js`) passed.
- **Summary**: Implemented WebGLStormPipeline (WebGL2 orthographic shaders, storm glow, GPU elemental particles & lightning bolts), 3 Campaign Scenarios (Sun Sanctuary Awakening, Tempest Crossing, Duel of the Four Furies), 4-Fury tower silhouettes, and in-game Gate Approval & Scenario Switcher.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary"}`
- **Now Entering**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio

### [Gate G8 -> G9] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js`) passed.
- **Summary**: User approved Gate G8 live render (`netstorm_live_gate_approval.html`); advancing to Gate G9 (Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary", "aiDifficulty": "standard", "tutorialEnabled": true}`
- **Now Entering**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay

### [Gate G9 -> G9] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js, tests/g9_ai_tutorial_snapshot.test.js`) passed.
- **Summary**: Implemented AISiegePlannerSystem (hex & square topologies, difficulty profiles), 5-step interactive TutorialCoachSystem, lossless StateSnapshotManager save/restore/scrubbing, and Gate G9 HUD controls.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary", "aiDifficulty": "standard", "tutorialEnabled": true}`
- **Now Entering**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay

### [Gate G9 -> G10] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js` .. `tests/g9_ai_tutorial_snapshot.test.js`) passed.
- **Summary**: User approved Gate G9 live render (`netstorm_live_gate_approval.html`); advancing to Gate G10 (Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "nimbus-room-1"}`
- **Now Entering**: `G10` — Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor

### [Gate G10 -> G10] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G10` — Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_geysers.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js, tests/g9_ai_tutorial_snapshot.test.js, tests/g10_spells_multiplayer_editor.test.js`) passed.
- **Summary**: Implemented FurySpellSystem (4 active elemental spells: sun_flare, wind_cyclone, rain_blizzard, thunder_judgement), MultiplayerRoomAdapter (BroadcastChannel + lockstep room sync & match replay export/import), MapEditorSystem (custom island/rim/geyser sculpting & JSON export/import), and Gate G10 HUD controls.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "nimbus-room-1"}`
- **Now Entering**: `G10` — Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor

### [Gate G10 -> RELEASE v1.0.0] Final Gate Approval (2026-11-15)
- **Approved Gate**: `G10` — Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor
- **Milestone**: All 11 Gates (`G0` through `G10`) verified in JSC and approved by user via Live Render Artifact.
- **Final Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "sun", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingStormCrystals": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_sun_sanctuary", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "nimbus-room-1"}`

### [Gate G10 -> G11] Gate Set II Registration & Gate G11 Implementation (2026-11-19)
- **Registered Gate Set II**: `G11`, `G12`, `G13`, `G14` in `gates/STATE.json`, `gates/ROADMAP.md`, and `scripts/gate.py`.
- **Active Gate**: `G11` — Authentic NetStorm Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units (`awaiting_user_approval`).
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js` through `tests/g11_faction_units_and_aerial.test.js`) passed across both `hex-isometric` and `square-isometric` topologies.
- **Summary**: Implemented authentic 4-Fury offensive specialization (Sun Cannon AoE splash artillery, Wind Crossbow multi-bolt anti-air repeater, Rain Ice Tower cryo-beam & enemy tower freeze, Thunder Spire 3-target chain lightning), `Outpost` bridge relays (`[7]`, stabilizing unconnected bridges, relaying Generator energy, and extending buildable territory), and `AerialSiegeSystem` (`[8]`, Sun *Man O' War*, Wind *Gargoyle*, Rain *Frost Wyrm*, Thunder *Storm Zephyr* flying directly over empty sky void).
