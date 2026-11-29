# Driftspire — Context Continuity Ledger (`CONTEXT_LEDGER.md`)

> **Purpose**: This ledger is the cross-gate memory backbone. At the start of any work session or after context compaction, read `gates/STATE.json`, `gates/STEER.md`, and the latest Gate Snapshot below (or run `python3 scripts/gate.py brief`) to recover 100% of architectural invariants, ECS schemas, and user steering directives.

---

## Core Architectural Invariants (Must Hold Across All Gates)

1. **Zero-Build Native ES Modules**: All game code in `src/` uses standard ES module imports (`import { ... } from './...'`) so it runs directly in the browser AND in the JavaScriptCore (`jsc`) test harness without external bundlers.
2. **Entity-Component System (`src/ecs/World.js`)**:
   - Entities are numeric IDs (`number`).
   - Components are plain data objects registered by component type name (`Position`, `IslandTile`, `AetherVent`, `BridgeTile`, `Warden`, `ResourceGatherer`, `EnergySource`, `EnergyConsumer`, `Attack`, `Defense`, `Health`, `Altar`).
   - Systems extend or implement `{ name, update(world, dt) }` and query entities via `world.query(['ComponentA', 'ComponentB'])`.
3. **Dual-Mode Isometric Coordinate System (`src/grid/IsometricGrid.js`)**:
   - All world coordinates use `(q, r, elevation)` axial/grid coordinates.
   - `grid.gridToScreen(q, r, elevation)` and `grid.screenToGrid(screenX, screenY)` dynamically honor `steerConfig.gridTopology` (`"hex-isometric"` vs `"square-isometric"`).
   - `grid.getNeighbors(q, r)` returns 6 neighbors in `"hex-isometric"` mode and 4 cardinal (or 8 diagonal) neighbors in `"square-isometric"` mode.
   - Screen drawing coordinates snap to integers (`Math.round`) per Design §3.1/§7.1 performance recommendations.
4. **Live Steering Binding (`src/config/steerConfig.js`)**:
   - Auto-generated/synced by `scripts/gate.py` from `gates/STATE.json`, and overridable at runtime in the browser via the **Gate & Steer HUD**.

---

## Gate Snapshots

### [Gate G0] Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine (Active)
- **Status**: `ready_for_review`
- **Design Coverage**:
  - **§1 & §2**: Squall floating sky island theme, 4 Aspects palette (`Stone`, `Wind`, `Rain`, `Thunder`), Aether Vent & Altar concepts.
  - **§3 & §7**: Layered HTML5 Canvas rendering (`#sky-canvas` static/parallax background + `#world-canvas` depth-sorted isometric entities) with integer coordinate snapping and `requestAnimationFrame` loop.
  - **§4**: Full mathematical implementation of both **Hexagonal Isometric** (`axial q,r`) and **Square Diamond Isometric** grids, with live toggle in the Steer HUD.
  - **§5**: Complete `World` ECS kernel with entity lifecycle, component bitmask/map queries, deterministic `tick(dt)`, and initial systems (`IslandRenderSystem`, `VentAnimationSystem`, `BridgePreviewSystem`).
- **Next Gate (`G1`) Target**:
  - Multi-island Squall archipelago generation (`src/world/IslandGenerator.js`), multi-tier cliff elevation rendering, interactive Aether Vent crystal emission, minimap, and camera pan/zoom controls.

### [Gate G0 -> G1] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G0` — Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js`) passed.
- **Summary**: Implemented ECS World kernel, dual-topology hex/square IsometricGrid math, HTML5 layered viewport & Steer HUD scaffold.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G1` — World of Squall: Floating Islands, Elevation & Aether Vents

### [Gate G1 -> G2] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G1` — World of Squall: Floating Islands, Elevation & Aether Vents
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js`) passed.
- **Summary**: Implemented seeded floating IslandGenerator with multi-tier elevations, cliff rims, AetherVentSystem, and full ECS component catalog.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G2` — Tetromino-Style Bridge-Building & Structural Stability System

### [Gate G2 -> G3] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G2` — Tetromino-Style Bridge-Building & Structural Stability System
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js`) passed.
- **Summary**: Implemented Tetromino-style BridgeBuildingSystem with polyomino rotation, stability state machine (cracked->stabilizing->solid), unconnected bridge decay, and island connectivity graph.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G3` — Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation

### [Gate G3 -> G4] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G3` — Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g3_pathfinding.test.js`) passed.
- **Summary**: Implemented bridge-aware AStarPathfinder and NavigationSystem with stability traversal weights, dynamic path invalidation on bridge collapse, high-cost obstacle evaluation, and local steering.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G4` — Warden, Haulers/Transports & Aether Shard Economy

### [Gate G4 -> G5] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G4` — Warden, Haulers/Transports & Aether Shard Economy
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g4_economy_and_units.test.js`) passed.
- **Summary**: Implemented ResourceGatheringSystem, Warden & automated Hauler harvesting state machine, and Aether Shard economy.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G5` — Elemental Factions, Energy Grid & Stationary Combat Structures

### [Gate G5 -> G6] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G5` — Elemental Factions, Energy Grid & Stationary Combat Structures
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g5_factions_and_combat.test.js`) passed.
- **Summary**: Implemented EnergyManagementSystem (universal power + 4 Aspects; universal power later moved to neutral Aether), bridge-mountable structure construction, and CombatSystem with Warden stunning.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G6` — Warden Capture, Altar Binding & Tech Progression

### [Gate G6 -> G7] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G6` — Warden Capture, Altar Binding & Tech Progression
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g6_capture_and_progression.test.js`) passed.
- **Summary**: Implemented WardenBindingSystem (stun recovery, transport pickup, Altar ritual binding & victory) and ProgressionSystem (tiered Aspect tech unlocks & AI opponent).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep

### [Gate G7 -> G7] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js`) passed.
- **Summary**: Implemented WebAudioSystem, AssetManager sprite atlas pipeline, LockstepCommandManager deterministic multiplayer sync, and IsometricRenderer full browser game.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true}`
- **Now Entering**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep

### [Gate G7 -> G8] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G7` — Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js`) passed.
- **Summary**: User approved Gate G7 live render; advancing to Gate G8 (WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven"}`
- **Now Entering**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio

### [Gate G8 -> G8] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js`) passed.
- **Summary**: Implemented WebGLStormPipeline (WebGL2 orthographic shaders, storm glow, GPU elemental particles & lightning bolts), 3 Campaign Scenarios (Stone Haven Awakening, Tempest Crossing, Duel of the Four Aspects), 4-Aspect tower silhouettes, and in-game Gate Approval & Scenario Switcher.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven"}`
- **Now Entering**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio

### [Gate G8 -> G9] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G8` — WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js`) passed.
- **Summary**: User approved Gate G8 live render (`driftspire_live_gate_approval.html`); advancing to Gate G9 (Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true}`
- **Now Entering**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay

### [Gate G9 -> G9] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js, tests/g9_ai_tutorial_snapshot.test.js`) passed.
- **Summary**: Implemented AISiegePlannerSystem (hex & square topologies, difficulty profiles), 5-step interactive TutorialCoachSystem, lossless StateSnapshotManager save/restore/scrubbing, and Gate G9 HUD controls.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true}`
- **Now Entering**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay

### [Gate G9 -> G10] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G9` — Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js` .. `tests/g9_ai_tutorial_snapshot.test.js`) passed.
- **Summary**: User approved Gate G9 live render (`driftspire_live_gate_approval.html`); advancing to Gate G10 (Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `G10` — Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor

### [Gate G10 -> G10] Handoff Snapshot (2026-11-15)
- **Completed Gate**: `G10` — Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js, tests/g9_ai_tutorial_snapshot.test.js, tests/g10_spells_multiplayer_editor.test.js`) passed.
- **Summary**: Implemented AspectSpellSystem (4 active elemental spells: stone_quake, wind_shear, rain_whiteout, thunder_lash), MultiplayerRoomAdapter (BroadcastChannel + lockstep room sync & match replay export/import), MapEditorSystem (custom island/rim/vent sculpting & JSON export/import), and Gate G10 HUD controls.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `G10` — Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor

### [Gate G10 -> RELEASE v1.0.0] Final Gate Approval (2026-11-15)
- **Approved Gate**: `G10` — Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor
- **Milestone**: All 11 Gates (`G0` through `G10`) verified in JSC and approved by user via Live Render Artifact.
- **Final Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`

### [Gate G10 -> G11] Gate Set II Registration & Gate G11 Implementation (2026-11-19)
- **Registered Gate Set II**: `G11`, `G12`, `G13`, `G14` in `gates/STATE.json`, `gates/ROADMAP.md`, and `scripts/gate.py`.
- **Active Gate**: `G11` — Elemental Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units (`awaiting_user_approval`).
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js` through `tests/g11_faction_units_and_aerial.test.js`) passed across both `hex-isometric` and `square-isometric` topologies.
- **Summary**: Implemented 4-Aspect offensive specialization (Stone Mortar AoE splash artillery, Gale Repeater multi-bolt anti-air repeater, Hailcaster cryo-beam & enemy tower freeze, Arc Pylon 3-target chain lightning), `Outpost` bridge relays (`[7]`, stabilizing unconnected bridges, relaying Generator energy, and extending buildable territory), and `AerialSiegeSystem` (`[8]`, Stone *Basalt Barge*, Wind *Kestrel Wing*, Rain *Sleet Drake*, Thunder *Ion Kite* flying directly over empty sky void).

### [Gate G11] Original-IP Rebrand (2026-11-19)
- **Directive (user)**: The project is an original game, **Driftspire**, and no longer a recreation of an existing title. All prior ledger entries were rewritten to the new names; git history keeps the originals.
- **Canon**: `docs/NAMING.md` holds the only valid names. `python3 scripts/gate.py lint-names` runs inside every `verify`, and banned terms fail the gate.
- **Design change**: Universal power moved from the former first faction to neutral **Aether** (`UNIVERSAL_ENERGY_TYPE`). Generators emit Aether by default, and attuned generators (`energyType`) power only their element, at 1.15x. Factions: `stone`, `wind`, `rain`, `thunder`; none is universal. Default faction is `stone`.
- **Removed**: the external recreation design source (`docs/blueprint-source/`), archived outside the repo.
- **Verification**: G0–G11 JSC suites pass in both `hex-isometric` and `square-isometric`.


### [Gate G11 -> G12] Handoff Snapshot (2026-11-19)
- **Completed Gate**: `G11` — Elemental Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js, tests/g9_ai_tutorial_snapshot.test.js, tests/g10_spells_multiplayer_editor.test.js, tests/g11_faction_units_and_aerial.test.js`) passed.
- **Summary**: Approved Gate G11 (Driftspire 4-Aspect Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units) and advancing to Gate G12.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `G12` — Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds

### [Gate G12 -> G13] Handoff Snapshot (2026-11-19)
- **Completed Gate**: `G12` — Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g11_faction_units_and_aerial.test.js, tests/g12_weather_hazards.test.js`) passed.
- **Summary**: Implemented Gate G12 (WeatherHazardSystem: Sky Funnels, Squall Bolts, temporary Rim Erosion & recovery, Aether Surges, renderer overlays, lockstep & snapshot integration) and verified in hex & square topologies.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `G13` — Persistent Campaign World Map, Knowledge Tree & Cross-Mission Relics

### [Gate G13 -> G14] Handoff Snapshot (2026-11-19)
- **Completed Gate**: `G13` — Persistent Campaign World Map, Knowledge Tree & Cross-Mission Relics
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g11_faction_units_and_aerial.test.js, tests/g13_campaign_persistence.test.js`) passed.
- **Summary**: Implemented Gate G13 (Squall Atlas CampaignWorldMap, Warden Ranks, Driftspire Relics, Aspect Knowledge Tree, persistent JSON/localStorage saves & live session bonus injection) and verified in hex & square topologies.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `G14` — WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry

### [Gate G14 -> RELEASE v2.0.0] Driftspire Production Release Approval (2026-11-20)
- **Approved Gate**: `G14` — WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry
- **Milestone**: All 15 Gates (`G0`–`G14`, Gate Sets I & II) verified in JSC across `hex-isometric` & `square-isometric`, passed `lint-names` (`docs/NAMING.md`), and approved by user on live render (`docs/driftspire_live_gate_approval.html`).
- **Final Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`

### [Gate G14 -> G14] Handoff Snapshot (2026-11-19)
- **Completed Gate**: `G14` — WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g1_islands_and_vents.test.js, tests/g2_bridge_mechanics.test.js, tests/g3_pathfinding.test.js, tests/g4_economy_and_units.test.js, tests/g5_factions_and_combat.test.js, tests/g6_capture_and_progression.test.js, tests/g7_audio_and_netcode.test.js, tests/g8_webgl_and_campaign.test.js, tests/g9_ai_tutorial_snapshot.test.js, tests/g10_spells_multiplayer_editor.test.js, tests/g11_faction_units_and_aerial.test.js, tests/g12_weather_hazards.test.js, tests/g13_campaign_persistence.test.js, tests/g14_matchmaking_and_telemetry.test.js`) passed.
- **Summary**: Completed Gate G14 (Squall Signaling Lobby, Chronicle Theater Spectator Replay & Pulse Telemetry Profiler) and full G0-G14 Driftspire production verification across hex & square topologies.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `G14` — WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry

### [Gate G14 -> RELEASE v2.0.0] Driftspire Production Release Approval (2026-11-20)
- **Approved Gate**: `G14` — WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry
- **Milestone**: All 15 Gates (`G0`–`G14`, Gate Sets I & II) verified in JSC across `hex-isometric` & `square-isometric`, passed `lint-names` (`docs/NAMING.md`), and approved by user on live render (`docs/driftspire_live_gate_approval.html`).
- **Final Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`

### [Gate H8 -> H9] Handoff Snapshot (2026-11-20)
- **Completed Gate**: `H8` — Horizon G8 — Audio Foundation (Sample-Based OGG Playback & Master SFX Controls)
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g7_audio_and_netcode.test.js, tests/h8_audio_foundation.test.js`) passed.
- **Summary**: Approved Horizon G8 (H8) Audio Foundation (sample-based OGG playback via AssetManager & Master SFX controls); advancing to Horizon G9 (H9) Bridge Stress & Collapse Audio.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H9` — Horizon G9 — Bridge Stress & Collapse Audio

### [Gate H9 -> H10] Handoff Snapshot (2026-11-20)
- **Completed Gate**: `H9` — Horizon G9 — Bridge Stress & Collapse Audio
- **Verification**: All required files & JSC suites (`tests/g2_bridge_mechanics.test.js, tests/h8_audio_foundation.test.js, tests/h9_bridge_stress_audio.test.js`) passed.
- **Summary**: Approved Horizon G9 (H9) Bridge Stress & Collapse Audio; advancing to Horizon G10 (H10) Unit & Hauler Audio.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H10` — Horizon G10 — Unit & Hauler Audio

### [Gate H10 -> H11] Handoff Snapshot (2026-11-20)
- **Completed Gate**: `H10` — Horizon G10 — Unit & Hauler Audio
- **Verification**: All required files & JSC suites (`tests/h8_audio_foundation.test.js, tests/h10_unit_and_hauler_audio.test.js`) passed.
- **Summary**: Approved Horizon G10 (H10) Unit & Hauler Audio + Driftspire backdrop/basalt/bridge/structure art integration; advancing to Horizon G11 (H11) Spatial Audio.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H11` — Horizon G11 — Spatial Audio (Stereo Pan & Distance Attenuation)

### [Gate H11 -> H12] Handoff Snapshot (2026-11-21)
- **Completed Gate**: `H11` — Horizon G11 — Spatial Audio (Stereo Pan & Distance Attenuation)
- **Verification**: All required files & JSC suites (`tests/h8_audio_foundation.test.js, tests/h11_spatial_audio.test.js`) passed.
- **Summary**: Approved Horizon G11 (H11) Spatial Audio (stereo pan & distance attenuation); advancing to Horizon G12 (H12) WebGL Particle Upgrade.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "webglShadersEnabled": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H12` — Horizon G12 — WebGL Particle Upgrade (Transform Feedback 10k-50k GPU Particles)

### [Gate H12 -> H13] Handoff Snapshot (2026-11-22)
- **Completed Gate**: `H12` — Horizon G12 — WebGL Particle Upgrade (Transform Feedback 10k-50k GPU Particles)
- **Verification**: All required files & JSC suites (`tests/g8_webgl_and_campaign.test.js, tests/h12_webgl_particles.test.js`) passed.
- **Summary**: Approved Horizon G12 (H12) WebGL Particle Upgrade (Transform Feedback 10k-50k GPU particles); advancing to Horizon G13 (H13) Storm & Lightning Fidelity.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H13` — Horizon G13 — Storm & Lightning Fidelity (Multi-Pass Shader & Segmented Bolts)

### [Gate H13 -> H14] Handoff Snapshot (2026-11-27)
- **Completed Gate**: `H13` — Horizon G13 — Storm & Lightning Fidelity (Multi-Pass Shader & Segmented Bolts)
- **Verification**: All required files & JSC suites (`tests/g12_weather_hazards.test.js, tests/h13_storm_lightning_fidelity.test.js`) passed.
- **Summary**: Approved Horizon G13 (H13) Storm & Lightning Fidelity; advancing to Horizon G14 (H14) Visual Polish Pass.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H14` — Horizon G14 — Visual Polish Pass (Island/Bridge Detail, Soft AO & UI Glass Polish)

### [Gate H14 -> H14] Handoff Snapshot (2026-11-27)
- **Completed Gate**: `H14` — Horizon G14 — Visual Polish Pass (Island/Bridge Detail, Soft AO & UI Glass Polish)
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/h8_audio_foundation.test.js, tests/h9_bridge_stress_audio.test.js, tests/h10_unit_and_hauler_audio.test.js, tests/h11_spatial_audio.test.js, tests/h12_webgl_particles.test.js, tests/h13_storm_lightning_fidelity.test.js, tests/h14_visual_polish.test.js`) passed.
- **Summary**: Approved Horizon G14 (H14) Visual Polish Pass, completing the entire Horizon Graphics & Audio Task Set (H8-H14).
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "softShadowsAO": true, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `H14` — Horizon G14 — Visual Polish Pass (Island/Bridge Detail, Soft AO & UI Glass Polish)

### [Gate P15 -> P16] Handoff Snapshot (2026-11-28)
- **Completed Gate**: `P15` — Title Screen, Interactive Squall Atlas Overworld & Victory/Defeat Modal
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g6_capture_and_progression.test.js, tests/g13_campaign_persistence.test.js, tests/p15_title_atlas_and_modals.test.js`) passed.
- **Summary**: Completed Gate P15 (Title Screen, Interactive Squall Atlas Overworld & Relic Loadout Picker, Decluttered Collapsible HUD Drawers, Victory/Defeat Summary Modal, and synced README.md & gates/ROADMAP.md); advancing to P16.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "softShadowsAO": true, "showTitleOnBoot": true, "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `P16` — Combat Juice, Ballistic Arcs & Smart Targeting

### [Gate P16 -> P17] Handoff Snapshot (2026-11-28)
- **Completed Gate**: `P16` — Combat Juice, Ballistic Arcs & Smart Targeting
- **Verification**: All required files & JSC suites (`tests/g5_factions_and_combat.test.js, tests/g11_faction_units_and_aerial.test.js, tests/p16_combat_ballistics_and_targeting.test.js`) passed.
- **Summary**: Completed Gate P16 (Combat Juice, Ballistic Arcs & Smart Targeting: Stone Mortar parabolic arcs, Gale Repeater twin volleys, Hailcaster cryo beams, Arc Pylon multi-segment chain arcs, Warden/Closest/Aerial target priorities, floating damage/shard popups, and screen-shake/hit-stop polish); advancing to P17.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "softShadowsAO": true, "showTitleOnBoot": true, "screenShakeEnabled": true, "floatingNumbers": true, "defaultTargetPriority": "warden", "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `P17` — Adaptive Procedural Music & Squall Tension Stems

### [Gate P17 -> P18] Handoff Snapshot (2026-11-28)
- **Completed Gate**: `P17` — Adaptive Procedural Music & Squall Tension Stems
- **Verification**: All required files & JSC suites (`tests/h8_audio_foundation.test.js, tests/p17_adaptive_music.test.js`) passed.
- **Summary**: Completed Gate P17 (Adaptive Procedural Music & Squall Tension Stems: Web Audio AdaptiveMusicSystem crossfading calm_build, siege_combat, and warden_danger stems with Aspect modal scales and musicEnabled/musicVolume Steer controls); advancing to P18.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "musicEnabled": true, "musicVolume": 0.45, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "softShadowsAO": true, "showTitleOnBoot": true, "screenShakeEnabled": true, "floatingNumbers": true, "defaultTargetPriority": "warden", "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `P18` — Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles

### [Gate P18 -> P18] Handoff Snapshot (2026-11-28)
- **Completed Gate**: `P18` — Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles
- **Verification**: All required files & JSC suites (`tests/g0_ecs_and_grid.test.js, tests/g8_webgl_and_campaign.test.js, tests/g12_weather_hazards.test.js, tests/g13_campaign_persistence.test.js, tests/h14_visual_polish.test.js, tests/p15_title_atlas_and_modals.test.js, tests/p16_combat_ballistics_and_targeting.test.js, tests/p17_adaptive_music.test.js, tests/p18_campaign_act2_and_boss_isles.test.js`) passed.
- **Summary**: Completed Gate P18 (Campaign Act II Missions 4-6: Rimeveil Conflux, Vortex Gauntlet & Spire of Dominion Multi-Warden Boss Isles with 2-AI rival factions, roaming Sky Funnels, and High-Tier Boss Relics); awaiting user Gate Set III review.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "musicEnabled": true, "musicVolume": 0.45, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "softShadowsAO": true, "showTitleOnBoot": true, "screenShakeEnabled": true, "floatingNumbers": true, "defaultTargetPriority": "warden", "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
- **Now Entering**: `P18` — Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles

### [Gate P18 -> RELEASE v3.1.0] Gate Set III User Approval (2026-11-28)
- **Approved Gates**: `P15`, `P16`, `P17`, `P18` (all 26 Gates `G0`–`G14`, `H8`–`H14`, `P15`–`P18` verified & approved).
- **Summary**: User reviewed and approved the finished Gate Set III build (`driftspire_live_gate_approval.html`). Locked locally at `v3.1.0`.
- **Active Steer Snapshot**: `{"gridTopology": "hex-isometric", "rendererMode": "layered-canvas-webgl-ready", "defaultFaction": "stone", "tileWidth": 64, "tileHeight": 32, "bridgeStabilizeSeconds": 4.0, "unconnectedBridgeDecaySeconds": 16.0, "startingAetherShards": 750, "cameraZoomDefault": 1.0, "audioEnabled": true, "sfxVolume": 0.75, "audioBridgeStress": true, "audioUnitLayers": true, "audioIdleLoops": true, "audioSpatial": true, "musicEnabled": true, "musicVolume": 0.45, "webglShadersEnabled": true, "maxGpuParticles": 20000, "particleTrails": true, "stormIntensity": 1.0, "stormBloom": true, "softShadowsAO": true, "showTitleOnBoot": true, "screenShakeEnabled": true, "floatingNumbers": true, "defaultTargetPriority": "warden", "activeScenario": "mission_1_stone_haven", "aiDifficulty": "standard", "tutorialEnabled": true, "roomCode": "squall-room-1"}`
