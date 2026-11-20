# Driftspire — Workspace Rules (`GEMINI.md`)

This repository implements **Driftspire**, an original browser strategy game, using a **Gate & Steer Context Continuity Architecture**.

## 1. Gate & Steer Context Continuity Protocol

- **Single Source of Truth**:
  - [`gates/STATE.json`](./gates/STATE.json): Machine-readable current gate (`G0`–`G7`), gate status, completed gates, and active `steer` configuration.
  - [`gates/STEER.md`](./gates/STEER.md): Human- and agent-editable log of steering directives.
  - [`gates/CONTEXT_LEDGER.md`](./gates/CONTEXT_LEDGER.md): Cross-gate architectural handoff ledger recording all module contracts, ECS schemas, and gate transitions.
  - [`gates/ROADMAP.md`](./gates/ROADMAP.md): Master 8-Gate Design traceability matrix.
- **Before Making Changes**:
  - Run `python3 scripts/gate.py brief` to load the current Gate & Steer Context Continuity Briefing Packet.
  - Never hardcode gameplay or rendering constants governed by [`src/config/steerConfig.js`](./src/config/steerConfig.js) (`gridTopology`, `rendererMode`, `defaultFaction`, `tileWidth`, `tileHeight`, `bridgeStabilizeSeconds`, `unconnectedBridgeDecaySeconds`, `startingAetherShards`, `cameraZoomDefault`, `audioEnabled`).
- **Verifying & Advancing Gates**:
  - Run `python3 scripts/gate.py verify --gate <GATE_ID>` to execute all JavaScriptCore (`jsc`) test suites (`tests/g0_*.test.js` through `tests/g7_*.test.js`).
  - Use `python3 scripts/gate.py steer --set <key>=<value> --note "<rationale>"` to steer architecture or gameplay parameters and sync [`src/config/steerConfig.js`](./src/config/steerConfig.js).
  - Use `python3 scripts/gate.py advance --summary "<handoff summary>"` to lock a gate, append to `gates/CONTEXT_LEDGER.md`, and tag `gate-g<N>`.

## 2. Core Architectural Invariants

1. **Zero-Build Native ES Modules (`src/`)**: Keep all modules compatible with both native browser `<script type="module">` and the macOS JavaScriptCore (`jsc`) test bundler in `scripts/gate.py`.
2. **Entity-Component System (`src/ecs/World.js`, `src/ecs/components.js`)**: Maintain strict separation between pure-data Components and behavior Systems (`src/systems/`).
3. **Dual-Topology Isometric Math (`src/grid/IsometricGrid.js`)**: Every spatial system (island generation, bridge placement, A* pathfinding, combat range, and rendering) must work seamlessly in both `"hex-isometric"` (6-way axial connectivity) and `"square-isometric"` (4/8-way diamond connectivity) modes.

## 3. Naming Canon

Driftspire is an original game. Use only names from [`docs/NAMING.md`](./docs/NAMING.md), or new invented ones you add there. Never reuse names, lore or art from an existing commercial game. `python3 scripts/gate.py lint-names` enforces this inside every `verify`.
