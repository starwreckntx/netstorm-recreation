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

**Driftspire** is an original real-time strategy game about warring elemental sky-isles: span the Squall with bridges, power towers with Aether, haul shards, command aerial siege craft, and bind rival Wardens. It is a zero-dependency ES Module browser game built gate by gate (`G0`–`G14`, `H8`–`H14`, `P15`–`P18`), paired with a deterministic **Gate & Steer Continuity Engine** (`scripts/gate.py`, `gates/STATE.json`, `gates/STEER.md`, `gates/CONTEXT_LEDGER.md`).

**Version:** 3.1.0 (locked 2026-11-28). All 26 gates are complete: production **G0–G14**, Horizon **H8–H14**, and Gate Set III **P15–P18**.

**Play in browser:** [https://starwreckntx.github.io/driftspire (GitHub Pages)](https://starwreckntx.github.io/%6eetstorm-recreation/)

---

## Quick Start

### 1. Run the Browser Game
Launch the pipe-safe, multi-threaded development server (`scripts/serve.py`, port `8087` by default, with explicit MIME headers for ES modules and `.ogg` audio samples):
```bash
python3 scripts/serve.py 8087
# or: python3 -m http.server 8080
```
Then open `http://localhost:8087` in your browser (or `http://localhost:8080` if you used `http.server`, or open the self-contained bundle at `docs/driftspire_live_gate_approval.html`).

### 2. Gate & Steer Continuity CLI (`scripts/gate.py`)
```bash
# View current gate status and active steering configuration
python3 scripts/gate.py status

# Generate a full context continuity handoff briefing packet
python3 scripts/gate.py brief

# Validate Original-IP Naming Canon across all tracked files
python3 scripts/gate.py lint-names

# Run JavaScriptCore (jsc) verification suite for the current (or specified) gate
python3 scripts/gate.py verify
python3 scripts/gate.py verify --gate P18

# Steer architectural or gameplay parameters (syncs STATE.json, STEER.md, and src/config/steerConfig.js)
python3 scripts/gate.py steer --set gridTopology=hex-isometric --set defaultFaction=stone --note "Use 6-way axial hex topology"

# Rebuild the self-contained single-file live artifact
python3 scripts/build_live_artifact.py

# Advance to the next gate (runs verification, appends handoff to CONTEXT_LEDGER.md, commits & tags git)
python3 scripts/gate.py advance --summary "Completed gate deliverables"
```

---

## Piece-by-Piece Gate Architecture (`G0`–`G14`, `H8`–`H14`, `P15`–`P18`)

### Core & Production Gates (`G0`–`G14`)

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
| **G8** | WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio | §2.1–2.3, §3.2, §7.2 | `src/render/WebGLStormPipeline.js`, `src/world/CampaignScenarios.js`, `src/render/IsometricRenderer.js`, `src/main.js` | `tests/g8_webgl_and_campaign.test.js` |
| **G9** | Autonomous AI Bridge & Siege Planner, Interactive Tutorial & State Save/Replay | §2.3, §5, §6.4, §8 | `src/systems/AISiegePlannerSystem.js`, `src/systems/TutorialCoachSystem.js`, `src/net/StateSnapshotManager.js`, `src/main.js` | `tests/g9_ai_tutorial_snapshot.test.js` |
| **G10** | Online Multiplayer Room Adapter, Aspect Active Spells & Map Editor | §1, §2.1, §2.2, §4.1–4.3, §8 | `src/systems/AspectSpellSystem.js`, `src/net/MultiplayerRoomAdapter.js`, `src/world/MapEditorSystem.js`, `src/main.js` | `tests/g10_spells_multiplayer_editor.test.js` |
| **G11** | Elemental Faction Unit Roster, Outpost Bridge Relays & Aerial Siege Units | §1, §2.1, §5, §6.4 | `src/systems/AerialSiegeSystem.js`, `src/ecs/components.js`, `src/systems/CombatSystem.js`, `src/systems/EnergyManagementSystem.js` | `tests/g11_faction_units_and_aerial.test.js` |
| **G12** | Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds | §2.1, §2.2, §4.2, §7.2 | `src/systems/WeatherHazardSystem.js`, `src/main.js` | `tests/g12_weather_hazards.test.js` |
| **G13** | Persistent Campaign World Map (Squall Atlas), Knowledge Tree & Relics | §2.1, §2.3, §5 | `src/world/CampaignWorldMap.js`, `src/main.js` | `tests/g13_campaign_persistence.test.js` |
| **G14** | WebRTC Signaling & Matchmaking Lobby, Replay Theater & Pulse Telemetry | §2.3, §7, §8, §9 | `src/net/MatchmakingLobbySystem.js`, `src/main.js` | `tests/g14_matchmaking_and_telemetry.test.js` |

### Horizon Graphics & Audio Upgrade Gates (`H8`–`H14`)

| Gate | Name | Design Sections | Core Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **H8** | Horizon G8 — Audio Foundation (Sample-Based OGG Playback & Master SFX Controls) | §9.1–9.3 | `src/audio/WebAudioSystem.js`, `src/assets/AssetManager.js`, `assets/audio/*.ogg` | `tests/h8_audio_foundation.test.js` |
| **H9** | Horizon G9 — Bridge Stress & Collapse Audio | §2.1, §9.2 | `src/systems/BridgeBuildingSystem.js`, `src/audio/WebAudioSystem.js` | `tests/h9_bridge_stress_audio.test.js` |
| **H10** | Horizon G10 — Unit & Hauler Audio (Selection, Hit, Death & Ambient Idle Loops) | §5, §9.2 | `src/audio/WebAudioSystem.js`, `src/systems/CombatSystem.js`, `src/main.js` | `tests/h10_unit_and_hauler_audio.test.js` |
| **H11** | Horizon G11 — Spatial Audio (Stereo Pan & Camera-Relative Distance Attenuation) | §9.2, §9.3 | `src/audio/WebAudioSystem.js`, `src/render/IsometricRenderer.js` | `tests/h11_spatial_audio.test.js` |
| **H12** | Horizon G12 — WebGL Particle Upgrade (Transform Feedback 10k–50k GPU Particles) | §3.2, §7.2 | `src/render/WebGLStormPipeline.js` | `tests/h12_webgl_particles.test.js` |
| **H13** | Horizon G13 — Storm & Lightning Fidelity (Multi-Pass Shader & Segmented Bolts) | §3.2, §7.2 | `src/render/WebGLStormPipeline.js`, `src/systems/WeatherHazardSystem.js` | `tests/h13_storm_lightning_fidelity.test.js` |
| **H14** | Horizon G14 — Visual Polish Pass (Island/Bridge Detail, Soft AO & UI Glass Polish) | §3.2, §4.2, §7.2 | `src/render/IsometricRenderer.js`, `src/render/WebGLStormPipeline.js`, `index.html` | `tests/h14_visual_polish.test.js` |

### Gate Set III — Overworld UX, Ballistic Combat, Adaptive Music & Act II (`P15`–`P18`)

| Gate | Name | Design Sections | Core Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **P15** | Title Screen, Interactive Squall Atlas Overworld & Victory/Defeat Modal | §2.1, §2.3, §5, §7.1 | `src/ui/GameFlowController.js`, `src/world/CampaignWorldMap.js`, `index.html` | `tests/p15_title_atlas_and_modals.test.js` |
| **P16** | Combat Juice, Ballistic Arcs & Smart Targeting | §2.1, §3.2, §5, §7.1 | `src/systems/CombatSystem.js`, `src/render/IsometricRenderer.js`, `src/ecs/components.js` | `tests/p16_combat_ballistics_and_targeting.test.js` |
| **P17** | Adaptive Procedural Music & Squall Tension Stems | §9.1–9.3 | `src/audio/AdaptiveMusicSystem.js`, `src/audio/WebAudioSystem.js` | `tests/p17_adaptive_music.test.js` |
| **P18** | Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles | §2.1–2.3, §5, §6.4 | `src/world/CampaignScenarios.js`, `src/world/CampaignWorldMap.js`, `src/systems/AISiegePlannerSystem.js` | `tests/p18_campaign_act2_and_boss_isles.test.js` |

---

## Controls & Gameplay Summary

- **Title Screen & Squall Atlas Overworld**: Choose **Campaign (Squall Atlas)** to inspect unlocked regions across Act I & Act II, equip up to 2 cross-mission Relics, unlock Knowledge Tree nodes, and deploy into battle — or jump straight into **Quick Skirmish**.
- **`[1]` Bridge Mode (`[R]` Rotate / `[Tab]` Cycle Piece)**: Place randomized polyomino bridge segments anchored to island rims or existing bridges (`cracked` -> `stabilizing` -> `solid`; unconnected branches decay unless anchored by an Outpost Relay).
- **`[2]` Aether Generator**: Emits universal Aether energy (or attuned Aspect energy at 1.15x) to power nearby offensive/defensive structures on islands and bridges.
- **`[3]` Hauler Workshop**: Spawns an automated Hauler/Transport that harvests Aether Shards from reachable Aether Vents.
- **`[4]` Aspect Offensive Tower (`[T]` Cycle Target Priority)**: Autonomous turret (`Stone Mortar`, `Gale Repeater`, `Hailcaster`, `Arc Pylon`) with switchable `Warden` / `Closest` / `Aerial` smart targeting.
- **`[5]` Elemental Shield Tower**: Projects protective shields and damage reduction (`Basalt Ward`, `Whirlwind Barrier`, `Glacier Wall`, `Static Pylon`).
- **`[6]` Binding Altar**: Ritual structure where captured rival Wardens are bound to unlock higher technology tiers and claim victory.
- **`[7]` Outpost Relay**: Stabilizes unconnected bridge spans and relays generator power across extended void crossings.
- **`[8]` Aerial Siege Unit**: Launches faction aircraft (*Basalt Barge*, *Kestrel Wing*, *Sleet Drake*, *Ion Kite*) directly across empty sky void.
- **`[P]` Command Warden / `[C]` Capture Stunned Rival Warden / `[F]` Cast Aspect Spell / `[M]` Sculpt Island**.

---

## Naming canon

All names in this game are original. See [`docs/NAMING.md`](docs/NAMING.md) before adding units, factions, structures or lore. `python3 scripts/gate.py lint-names` enforces it, and every `verify` runs it.
