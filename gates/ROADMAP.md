# NetStorm: Islands at War — Piece-by-Piece Gate Roadmap

This roadmap decomposes the **Technical Blueprint for Browser-Based Recreation of NetStorm: Islands at War** into **11 sequential, verifiable Gates (`G0`–`G10`)**.

At the end of every Gate:
1. Automated verification (`python3 scripts/gate.py verify`) runs JavaScriptCore (`jsc`) unit/integration tests and architectural contract checks.
2. You can playtest the current build in the browser and **Steer** parameters or priorities via `python3 scripts/gate.py steer` or the in-game **Gate & Steer Drawer**.
3. Advancing the gate (`python3 scripts/gate.py advance`) locks in a Git commit + annotated tag (`gate-N`) and appends a structured handoff packet to `gates/CONTEXT_LEDGER.md`.

---

## Gate Matrix & Blueprint Traceability

| Gate | Title | Blueprint Sections | Key Deliverables & ECS Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **G0** | **Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine** | §1, §3, §4, §5 | `World` ECS kernel, dual-topology Isometric Math (`hex-isometric` & `square-isometric`), layered sky canvas renderer, interactive Nimbus island demo, and live Gate/Steer HUD + CLI | `tests/g0_ecs_and_grid.test.js` |
| **G1** | **World of Nimbus: Floating Islands, Elevation & Storm Geysers** | §2.1, §2.2, §4.1–4.3 | Procedural & seeded floating island generator, cliff/rim depth sorting, animated `StormGeyserComponent` crystal nodes, camera pan/zoom/minimap, tile inspection | `tests/g1_islands_and_geysers.test.js` |
| **G2** | **Tetris-Style Bridge-Building & Structural Stability System** | §1, §2.1, §4.2, §5 | Randomized polyomino/segmented bridge piece queue, rotation & snap preview, `BridgeTileComponent` stability state machine (`cracked` -> `stabilizing` -> `solid` / `crumbling`), island-to-island connectivity graph | `tests/g2_bridge_mechanics.test.js` |
| **G3** | **Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation** | §6.1–6.5 | Graph + Grid hybrid `AStarPathfinder` across islands and active bridges, dynamic path invalidation on bridge collapse/construction, local steering & obstacle cost weighting | `tests/g3_pathfinding.test.js` |
| **G4** | **High Priest, Golems/Transports & Storm Crystal Economy** | §2.1, §5 | Controllable `PriestComponent` unit, automated `ResourceGathererComponent` (Golems/Transports), crystal harvesting loop from geysers to Workshops/Altars, Storm Crystal HUD | `tests/g4_economy_and_units.test.js` |
| **G5** | **Elemental Factions, Energy Grid & Stationary Combat Structures** | §1, §2.1, §5 | 4 Furies (`Sun`, `Wind`, `Rain`, `Thunder`), `EnergySourceComponent` (Generators/Temples) & `EnergyConsumerComponent` power radius, offensive/defensive towers (Sun Cannon, Wind Crossbow, Rain Ice Tower, Thunder Spire), projectile & targeting `CombatSystem` | `tests/g5_factions_and_combat.test.js` |
| **G6** | **High Priest Capture, Altar Sacrifice & Tech Progression** | §1, §2.1, §2.3, §5 | Priest stun mechanics (`PriestCaptureSystem`), transport pickup of stunned enemy High Priest, Altar sacrifice ritual sequence, technology unlock tree (`ProgressionSystem`) & AI Skirmish opponent | `tests/g6_capture_and_progression.test.js` |
| **G7** | **Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep** | §7, §8, §9 | Procedural + asset-driven `WebAudioSystem` (storm ambiance, bridge snap, cannon fire, altar thunder), offscreen sprite atlas caching (`AssetManager`), deterministic command log for online/WebRTC multiplayer | `tests/g7_audio_and_netcode.test.js` |
| **G8** | **WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio** | §2.1–2.3, §3.2, §7.2 | Orthographic WebGL2 storm glow & GPU particle/lightning pipeline (`WebGLStormPipeline`), 3 playable multi-island Campaign Missions (`CampaignScenarios`), 4-Fury distinct tower silhouettes & energy rings, and in-game Gate Approval & Scenario Switcher | `tests/g8_webgl_and_campaign.test.js` |
| **G9** | **Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay** | §2.3, §5, §6.4, §8 | Spatial `AISiegePlannerSystem` (`relaxed` / `standard` / `aggressive`), 5-step interactive `TutorialCoachSystem`, lossless `StateSnapshotManager` checkpoint save/restore & replay scrubbing | `tests/g9_ai_tutorial_snapshot.test.js` |
| **G10** | **Online Multiplayer Room Adapter, Elemental Fury Active Spells & Custom Archipelago Map Editor** | §1, §2.1, §2.2, §4.1–4.3, §8 | Active Elemental Fury spells (`FurySpellSystem`: `sun_flare`, `wind_cyclone`, `rain_blizzard`, `thunder_judgement`), multi-tab/peer lockstep room synchronization & replay export/import (`MultiplayerRoomAdapter`), and custom Nimbus archipelago terrain/rim/geyser sculptor (`MapEditorSystem`) | `tests/g10_spells_multiplayer_editor.test.js` |
