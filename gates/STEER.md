# Driftspire — Active Steering Directives (`STEER.md`)

This document records active architectural and gameplay steering choices.
Whenever `python3 scripts/gate.py steer` is invoked (or edited here), these parameters synchronize into `gates/STATE.json` and `src/config/steerConfig.js` and are included in every Gate Handoff Briefing (`python3 scripts/gate.py brief`).

## Current Steer Configuration

- **`gridTopology`**: `"hex-isometric"` *(Supports live toggle between `"hex-isometric"` [6-way axial q,r connectivity per Design §4.2] and `"square-isometric"` [4/8-way diamond connectivity per Design §4.1])*
- **`rendererMode`**: `"layered-canvas-webgl-ready"` *(2-layer sky + world canvas with offscreen caching & integer coordinate snapping per Design §3.1/§7.1, plus clean Renderer interface ready for WebGL instancing)*
- **`defaultFaction`**: `"stone"` *(Stone, Wind, Rain, Thunder — neutral Aether generators supply universal power; no faction is universal)*
- **`bridgeStabilizeSeconds`**: `4.0` *(Time for newly placed cracked bridge segments to solidify)*
- **`unconnectedBridgeDecaySeconds`**: `16.0` *(Time before unanchored bridge branches crumble)*
- **`startingAetherShards`**: `750` *(Initial Aether Shards available to the Warden)*

---

## Steering Decision Log

| Timestamp (UTC) | Gate | Parameter / Scope | Value / Directive | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| `2026-11-15` | `G0` | `gridTopology` | `hex-isometric` (with runtime `square-isometric` toggle) | Design §4.3 recommends comparing Hexagonal vs Square isometric grids against bridge branching; supporting both in `IsometricGrid.js` lets us steer or compare live at any gate. |
| `2026-11-15` | `G0` | `Runtime & Tests` | Zero-dependency ES Modules + macOS `jsc` test runner + `python3` gate CLI | Runs 100% offline/sandboxed with instant browser reload and fast deterministic CLI gate verification. |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Test full 8-gate verification under square-isometric topology |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `square-isometric`) | Verify all 8 gates under square-isometric topology |
| `2026-11-15` | `G7` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore default hex-isometric topology after passing all 8 gates in square-isometric mode |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Dual-topology verification pass (square-isometric) |
| `2026-11-15` | `G7` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore default hex-isometric topology after passing all 8 gates in both topologies |
| `2026-11-15` | `G7` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Compare 4-way diamond grid |
| `2026-11-15` | `G7` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore 6-way hex grid |
| `2026-11-19` | `G11` | `gridTopology` | `square-isometric` (was `hex-isometric`) | Rebrand dual-topology verification (square) |
| `2026-11-19` | `G11` | `gridTopology` | `hex-isometric` (was `square-isometric`) | Restore hex after rebrand verification |
| `2026-11-19` | `G11` | `defaultFaction` | `stone` (rebranded faction set) | Original-IP rebrand: factions are stone/wind/rain/thunder; universal power is neutral Aether (see docs/NAMING.md) |
