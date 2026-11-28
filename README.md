```
 _   _   _   _   _____        ___        _        ___     ____   ___    ____
| | | | | | | | | ____|      ( _ )      | |      / _ \   / ___| |_ _|  / ___|
| |_| | | | | | |  _|       / _ \/\     | |     | | | | | |  _   | |  | |
|  _  | | |_| | | |___      \ (_> <     | |___  | |_| | | |_| |  | |  | |___
|_| |_|  \___/  |_____|      \___/\/     |_____|  \___/   \____| |___|  \____|
```

> **[Hue & Logic Labs](https://www.hueandlogic.com)** · Maintained by [Joseph Byram (starwreckntx)](https://github.com/starwreckntx)

---

# Driftspire — Gate/Steer Continuity Repo

**Driftspire** is an original real-time strategy game about warring elemental sky-isles: span the void with bridges, power towers with Aether, haul shards, and bind the rival Warden. It is a zero-dependency ES Module browser game built gate by gate as an agentic exercise, paired with a deterministic **Gate & Steer Continuity Engine** (`scripts/gate.py`, `gates/STATE.json`, `gates/STEER.md`, `gates/CONTEXT_LEDGER.md`).

**Version:** 3.0.0 (locked 2026-11-27). All 22 gates are complete: production **G0–G14** and Horizon **H8–H14**.

**Play in browser:** once GitHub Pages is enabled from the `main` branch root, the game will be at https://starwreckntx.github.io/netstorm-recreation/

---

## Quick Start

### 1. Run the Browser Game
Serve the repository root with any static HTTP server:
```bash
python3 scripts/serve.py 8087
# or: python3 -m http.server 8080
```
Then open the printed localhost URL (or `http://localhost:8080` if you used `http.server`).

### 2. Gate & Steer Continuity CLI (`scripts/gate.py`)
```bash
# View current gate status and active steering configuration
python3 scripts/gate.py status

# Generate a full context continuity handoff briefing packet
python3 scripts/gate.py brief

# Run JavaScriptCore (jsc) verification suite for the current (or specified) gate
python3 scripts/gate.py verify
python3 scripts/gate.py verify --gate G7

# Steer architectural or gameplay parameters (syncs STATE.json, STEER.md, and src/config/steerConfig.js)
python3 scripts/gate.py steer --set gridTopology=hex-isometric --set defaultFaction=stone --note "Use 6-way axial hex topology"

# Advance to the next gate (runs verification, appends handoff to CONTEXT_LEDGER.md, commits & tags git)
python3 scripts/gate.py advance --summary "Completed gate deliverables"
```

---

## Piece-by-Piece Gate Architecture (`G0`–`G14`, Horizon `H8`–`H14`)

| Gate | Name | Design Sections | Core Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **G0** | Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine | §1, §3, §4, §5 | `src/ecs/World.js`, `src/grid/IsometricGrid.js`, `src/config/steerConfig.js` | `tests/g0_ecs_and_grid.test.js` |
| **G1** | World of Squall: Floating Islands, Elevation & Aether Vents | §2.1, §2.2, §4.1–4.3 | `src/world/IslandGenerator.js`, `src/ecs/components.js` | `tests/g1_islands_and_vents.test.js` |
| **G2** | Tetromino-Style Bridge-Building & Structural Stability System | §1, §2.1, §4.2, §5 | `src/systems/BridgeBuildingSystem.js` | `tests/g2_bridge_mechanics.test.js` |
| **G3** | Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation | §6.1–6.5 | `src/pathfinding/AStarPathfinder.js` | `tests/g3_pathfinding.test.js` |
| **G4** | Warden, Haulers/Transports & Aether Shard Economy | §2.1, §5 | `src/systems/ResourceGatheringSystem.js` | `tests/g4_economy_and_units.test.js` |
| **G5** | Elemental Factions, Energy Grid & Stationary Combat Structures | §1, §2.1, §5 | `src/systems/EnergyManagementSystem.js`, `src/systems/CombatSystem.js` | `tests/g5_factions_and_combat.test.js` |
| **G6** | Warden Capture, Altar Binding & Tech Progression | §1, §2.1, §2.3, §5 | `src/systems/WardenBindingSystem.js`, `src/systems/ProgressionSystem.js` | `tests/g6_capture_and_progression.test.js` |
| **G7** | Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep | §7, §8, §9 | `src/audio/WebAudioSystem.js`, `src/assets/AssetManager.js`, `src/render/IsometricRenderer.js`, `src/main.js` | `tests/g7_audio_and_netcode.test.js` |
| **G8** | WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio | §2.1, §2.2, §2.3, §3.2, §7.2 | `src/render/WebGLStormPipeline.js`, `src/world/CampaignScenarios.js`, `src/render/IsometricRenderer.js`, `src/main.js` | `tests/g8_webgl_and_campaign.test.js` |
| **G9** | Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay | §2.3, §5, §6.4, §8 | `src/systems/AISiegePlannerSystem.js`, `src/systems/TutorialCoachSystem.js`, `src/net/StateSnapshotManager.js`, `src/main.js` | `tests/g9_ai_tutorial_snapshot.test.js` |
| **G10** | Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor | §1, §2.1, §2.2, §4.1, §4.2, §4.3, §8 | `src/systems/AspectSpellSystem.js`, `src/net/MultiplayerRoomAdapter.js`, `src/world/MapEditorSystem.js`, `src/main.js` | `tests/g10_spells_multiplayer_editor.test.js` |
| **G11** | Elemental Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units | §1, §2.1, §5, §6.4 | `src/systems/AerialSiegeSystem.js`, `src/ecs/components.js`, `src/systems/CombatSystem.js`, `src/systems/EnergyManagementSystem.js`, `src/main.js` | `tests/g11_faction_units_and_aerial.test.js` |
| **G12** | Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds | §2.1, §2.2, §4.2, §7.2 | `src/systems/WeatherHazardSystem.js`, `src/main.js` | `tests/g12_weather_hazards.test.js` |
| **G13** | Persistent Campaign World Map, Knowledge Tree & Cross-Mission Relics | §2.1, §2.3, §5 | `src/world/CampaignWorldMap.js`, `src/main.js` | `tests/g13_campaign_persistence.test.js` |
| **G14** | WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry | §2.3, §7, §8, §9 | `src/net/MatchmakingLobbySystem.js`, `src/main.js` | `tests/g14_matchmaking_and_telemetry.test.js` |
| **H8** | Horizon G8 — Audio Foundation (Sample-Based OGG Playback & Master SFX Controls) | §9.1, §9.2, §9.3 | `src/audio/WebAudioSystem.js`, `src/assets/AssetManager.js`, `src/main.js` | `tests/h8_audio_foundation.test.js` |
| **H9** | Horizon G9 — Bridge Stress & Collapse Audio | §2.1, §9.2 | `src/systems/BridgeBuildingSystem.js`, `src/audio/WebAudioSystem.js` | `tests/h9_bridge_stress_audio.test.js` |
| **H10** | Horizon G10 — Unit & Hauler Audio | §5, §9.2 | `src/audio/WebAudioSystem.js`, `src/systems/CombatSystem.js`, `src/main.js` | `tests/h10_unit_and_hauler_audio.test.js` |
| **H11** | Horizon G11 — Spatial Audio (Stereo Pan & Distance Attenuation) | §9.2, §9.3 | `src/audio/WebAudioSystem.js`, `src/render/IsometricRenderer.js` | `tests/h11_spatial_audio.test.js` |
| **H12** | Horizon G12 — WebGL Particle Upgrade (Transform Feedback 10k-50k GPU Particles) | §3.2, §7.2 | `src/render/WebGLStormPipeline.js` | `tests/h12_webgl_particles.test.js` |
| **H13** | Horizon G13 — Storm & Lightning Fidelity (Multi-Pass Shader & Segmented Bolts) | §3.2, §7.2 | `src/render/WebGLStormPipeline.js`, `src/systems/WeatherHazardSystem.js` | `tests/h13_storm_lightning_fidelity.test.js` |
| **H14** | Horizon G14 — Visual Polish Pass (Island/Bridge Detail, Soft AO & UI Glass Polish) | §3.2, §4.2, §7.2 | `src/render/IsometricRenderer.js`, `src/render/WebGLStormPipeline.js`, `index.html` | `tests/h14_visual_polish.test.js` |

---

## Controls & Gameplay Summary

- **`[1]` Bridge Mode**: Place randomized Tetromino-style polyomino bridge segments anchored to island rims or existing bridges. Newly placed bridges start `cracked`, transition to `stabilizing`, and become `solid`. Unconnected bridge branches decay and crumble over time.
- **`[R]` Rotate Bridge Piece / `[Tab]` Cycle Piece**: Rotates the active bridge piece in `60°` steps (`hex-isometric`) or `90°` steps (`square-isometric`).
- **`[2]` Aether Generator**: Emits neutral, universal Aether energy (or, when attuned, one element's energy at 1.15x) to power nearby offensive/defensive structures. Can be built on islands or bridges.
- **`[3]` Workshop**: Spawns an automated Hauler/Transport that harvests Aether Shards from reachable Aether Vents across connected bridges.
- **`[4]` Aspect Offensive Tower**: Stationary autonomous combat tower (`Stone Mortar`, `Gale Repeater`, `Hailcaster`, `Arc Pylon`). Can be built on islands or bridges.
- **`[5]` Elemental Shield Tower**: Projects protective armor/shields to nearby structures and units.
- **`[6]` Binding Altar**: Ritual structure where captured enemy Wardens are bound to unlock higher technology tiers and win the match.
- **`[P]` Command Warden / `[C]` Capture Stunned Enemy Warden**: Move your Warden across islands and bridges, or dispatch a Transport to pick up a stunned enemy Warden and carry them back to your Altar.

---

## Naming canon

All names in this game are original. See [`docs/NAMING.md`](docs/NAMING.md) before adding units, factions, structures or lore. `python3 scripts/gate.py lint-names` enforces it, and every `verify` runs it.
