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

---

## Quick Start

### 1. Run the Browser Game
Serve the repository root with any static HTTP server:
```bash
python3 -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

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

## Piece-by-Piece Gate Architecture (`G0`–`G7`)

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
