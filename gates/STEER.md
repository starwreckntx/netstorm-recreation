# NetStorm Recreation — Active Steering Directives (`STEER.md`)

This document records active architectural and gameplay steering choices.
Whenever `python3 scripts/gate.py steer` is invoked (or edited here), these parameters synchronize into `gates/STATE.json` and `src/config/steerConfig.js` and are included in every Gate Handoff Briefing (`python3 scripts/gate.py brief`).

## Current Steer Configuration

- **`gridTopology`**: `"hex-isometric"` *(Supports live toggle between `"hex-isometric"` [6-way axial q,r connectivity per Blueprint §4.2] and `"square-isometric"` [4/8-way diamond connectivity per Blueprint §4.1])*
- **`rendererMode`**: `"layered-canvas-webgl-ready"` *(2-layer sky + world canvas with offscreen caching & integer coordinate snapping per Blueprint §3.1/§7.1, plus clean Renderer interface ready for WebGL instancing)*
- **`defaultFaction`**: `"sun"` *(Sun, Wind, Rain, Thunder — Sun energy acts as universal early-game power source per Blueprint §2.1)*
- **`bridgeStabilizeSeconds`**: `4.0` *(Time for newly placed cracked bridge segments to solidify)*
- **`unconnectedBridgeDecaySeconds`**: `16.0` *(Time before unanchored bridge branches crumble)*
- **`startingStormCrystals`**: `750` *(Initial Storm Crystals available to the High Priest)*

---

## Steering Decision Log

| Timestamp (UTC) | Gate | Parameter / Scope | Value / Directive | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| `2026-11-15` | `G0` | `gridTopology` | `hex-isometric` (with runtime `square-isometric` toggle) | Blueprint §4.3 recommends comparing Hexagonal vs Square isometric grids against bridge branching; supporting both in `IsometricGrid.js` lets us steer or compare live at any gate. |
| `2026-11-15` | `G0` | `Runtime & Tests` | Zero-dependency ES Modules + macOS `jsc` test runner + `python3` gate CLI | Runs 100% offline/sandboxed with instant browser reload and fast deterministic CLI gate verification. |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Test full 8-gate verification under square-isometric topology |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `square-isometric`) | Verify all 8 gates under square-isometric topology |
| `2026-11-15` | `G7` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore default hex-isometric topology after passing all 8 gates in square-isometric mode |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Dual-topology verification pass (square-isometric) |
| `2026-11-15` | `G7` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore default hex-isometric topology after passing all 8 gates in both topologies |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Compare 4-way diamond grid |
| `2026-11-15` | `G7` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore 6-way hex grid |
