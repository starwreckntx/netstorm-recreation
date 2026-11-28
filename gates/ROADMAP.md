# Driftspire — Piece-by-Piece Gate Roadmap

This roadmap decomposes the **Driftspire** architecture into **26 sequential, verifiable Gates**:
- **Gate Set I & II (`G0`–`G14`)**: Core ECS engine, dual-topology isometric grid, polyomino bridge-building, A* pathfinding, 4-Aspect economy/combat/binding, WebGL2 shaders, AI siege planner, online lockstep & matchmaking, weather hazards, and persistent Squall Atlas progression.
- **Horizon Graphics & Audio Upgrade Gates (`H8`–`H14`)**: Sampled OGG audio foundation, progressive bridge stress/collapse audio, unit/hauler layers, camera-relative spatial stereo audio, WebGL2 Transform Feedback 10k–50k GPU particles, multi-pass storm/lightning bloom, and basalt/AO/UI glass visual polish.
- **Gate Set III (`P15`–`P18`)**: Title screen & interactive Squall Atlas overworld modals, ballistic trajectories & smart tower targeting juice, adaptive procedural Squall music stems, and Campaign Act II (`Missions 4–6`) with multi-Warden Boss Isles.

At the end of every Gate:
1. Automated verification (`python3 scripts/gate.py verify`) runs JavaScriptCore (`jsc`) unit/integration tests, contract checks, and `lint-names` naming-canon validation.
2. You can playtest the current build via `python3 scripts/serve.py` and **Steer** parameters or priorities via `python3 scripts/gate.py steer` or the in-game **Gate & Steer Drawer**.
3. Advancing the gate (`python3 scripts/gate.py advance`) locks in a Git commit + annotated tag (`gate-N`) and appends a structured handoff packet to `gates/CONTEXT_LEDGER.md`.

---

## Gate Matrix & Design Traceability (`G0`–`G14`, `H8`–`H14`, `P15`–`P18`)

### Core & Production Gates (`G0`–`G14`)

| Gate | Title | Design Sections | Key Deliverables & ECS Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **G0** | **Repo Scaffold, ECS Kernel & Gate/Steer Continuity Engine** | §1, §3, §4, §5 | `World` ECS kernel, dual-topology Isometric Math (`hex-isometric` & `square-isometric`), layered sky canvas renderer, interactive Squall island demo, and live Gate/Steer HUD + CLI | `tests/g0_ecs_and_grid.test.js` |
| **G1** | **World of Squall: Floating Islands, Elevation & Aether Vents** | §2.1, §2.2, §4.1–4.3 | Procedural & seeded floating island generator, cliff/rim depth sorting, animated `AetherVentComponent` crystal nodes, camera pan/zoom/minimap, tile inspection | `tests/g1_islands_and_vents.test.js` |
| **G2** | **Tetromino-Style Bridge-Building & Structural Stability System** | §1, §2.1, §4.2, §5 | Randomized polyomino/segmented bridge piece queue, rotation & snap preview, `BridgeTileComponent` stability state machine (`cracked` -> `stabilizing` -> `solid` / `crumbling`), island-to-island connectivity graph | `tests/g2_bridge_mechanics.test.js` |
| **G3** | **Bridge-Aware A* Pathfinding & Dynamic Obstacle Navigation** | §6.1–6.5 | Graph + Grid hybrid `AStarPathfinder` across islands and active bridges, dynamic path invalidation on bridge collapse/construction, local steering & obstacle cost weighting | `tests/g3_pathfinding.test.js` |
| **G4** | **Warden, Haulers/Transports & Aether Shard Economy** | §2.1, §5 | Controllable `WardenComponent` unit, automated `ResourceGathererComponent` (Haulers/Transports), crystal harvesting loop from vents to Workshops/Altars, Aether Shard HUD | `tests/g4_economy_and_units.test.js` |
| **G5** | **Elemental Factions, Energy Grid & Stationary Combat Structures** | §1, §2.1, §5 | 4 Aspects (`Stone`, `Wind`, `Rain`, `Thunder`), `EnergySourceComponent` (Generators/Temples) & `EnergyConsumerComponent` power radius, offensive/defensive towers (Stone Mortar, Gale Repeater, Hailcaster, Arc Pylon), projectile & targeting `CombatSystem` | `tests/g5_factions_and_combat.test.js` |
| **G6** | **Warden Capture, Altar Binding & Tech Progression** | §1, §2.1, §2.3, §5 | Warden stun mechanics (`WardenBindingSystem`), transport pickup of stunned enemy Warden, Altar binding ritual sequence, technology unlock tree (`ProgressionSystem`) & AI Skirmish opponent | `tests/g6_capture_and_progression.test.js` |
| **G7** | **Web Audio Soundscape, Asset Atlas Pipeline & Multiplayer Lockstep** | §7, §8, §9 | Procedural + asset-driven `WebAudioSystem`, offscreen sprite atlas caching (`AssetManager`), deterministic command log for online/WebRTC multiplayer | `tests/g7_audio_and_netcode.test.js` |
| **G8** | **WebGL2 GPU Shader Pipeline, Multi-Island Campaign Scenarios & Gate-Steer Studio** | §2.1–2.3, §3.2, §7.2 | Orthographic WebGL2 storm glow & GPU particle/lightning pipeline (`WebGLStormPipeline`), 3 playable multi-island Campaign Missions (`CampaignScenarios`), 4-Aspect distinct tower silhouettes & energy rings, and in-game Gate Approval & Scenario Switcher | `tests/g8_webgl_and_campaign.test.js` |
| **G9** | **Autonomous AI Bridge & Siege Planner, Interactive Tutorial Onboarding & Deterministic State Save/Replay** | §2.3, §5, §6.4, §8 | Spatial `AISiegePlannerSystem` (`relaxed` / `standard` / `aggressive`), 5-step interactive `TutorialCoachSystem`, lossless `StateSnapshotManager` checkpoint save/restore & replay scrubbing | `tests/g9_ai_tutorial_snapshot.test.js` |
| **G10** | **Online Multiplayer Room Adapter, Elemental Aspect Active Spells & Custom Archipelago Map Editor** | §1, §2.1, §2.2, §4.1–4.3, §8 | Active Elemental Aspect spells (`AspectSpellSystem`: `stone_quake`, `wind_shear`, `rain_whiteout`, `thunder_lash`), multi-tab/peer lockstep room synchronization & replay export/import (`MultiplayerRoomAdapter`), and custom Squall archipelago terrain/rim/vent sculptor (`MapEditorSystem`) | `tests/g10_spells_multiplayer_editor.test.js` |
| **G11** | **Elemental Faction Unit Roster, Outpost Bridge Relays & Mobile Aerial Siege Units** | §1, §2.1, §5, §6.4 | 4-Aspect unit/tower specialization (Stone Mortar AoE splash, Gale Repeater multi-bolt anti-air repeater, Hailcaster cryo-beam & tower freeze, Arc Pylon 3-target chain lightning), `Outpost` bridge relays (`[7]`), and sky-void flying aerial siege units (`[8]` `AerialSiegeSystem`: *Basalt Barge*, *Kestrel Wing*, *Sleet Drake*, *Ion Kite*) | `tests/g11_faction_units_and_aerial.test.js` |
| **G12** | **Dynamic Squall Weather Hazards, Island Edge Erosion & Sky Whirlwinds** | §2.1, §2.2, §4.2, §7.2 | Roaming Sky Funnels, Squall Bolts, temporary Rim Erosion & Aether Surge events (`WeatherHazardSystem`) | `tests/g12_weather_hazards.test.js` |
| **G13** | **Persistent Campaign World Map, Knowledge Tree & Cross-Mission Relics** | §2.1, §2.3, §5 | Persistent Squall Atlas campaign map, cross-mission Knowledge Tree, Relic inventory & Warden rank progression (`CampaignWorldMap`) | `tests/g13_campaign_persistence.test.js` |
| **G14** | **WebRTC Signaling & Matchmaking Lobby, Spectator Replay Theater & Performance Telemetry** | §2.3, §7, §8, §9 | Squall Signaling Lobby room browser, Chronicle Theater spectator replay & real-time Pulse Telemetry profiler (`MatchmakingLobbySystem`) | `tests/g14_matchmaking_and_telemetry.test.js` |

### Horizon Graphics & Audio Upgrade Gates (`H8`–`H14`)

| Gate | Title | Design Sections | Key Deliverables & ECS Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **H8** | **Horizon G8 — Audio Foundation (Sample-Based OGG Playback & Master SFX Controls)** | §9.1–9.3 | Decoded OGG Opus playback via `AssetManager` + `AudioBufferSourceNode`, master SFX gain & mute steer controls (`WebAudioSystem`) | `tests/h8_audio_foundation.test.js` |
| **H9** | **Horizon G9 — Bridge Stress & Collapse Audio** | §2.1, §9.2 | Progressive light/medium/heavy fracture cues and 3-layer snap/debris/impact collapse audio (`BridgeBuildingSystem`, `WebAudioSystem`) | `tests/h9_bridge_stress_audio.test.js` |
| **H10** | **Horizon G10 — Unit & Hauler Audio** | §5, §9.2 | Per-unit selection acknowledgments, armor/shield hit & death one-shots, and generator/barge/hauler ambient idle loops (`WebAudioSystem`, `CombatSystem`) | `tests/h10_unit_and_hauler_audio.test.js` |
| **H11** | **Horizon G11 — Spatial Audio (Stereo Pan & Distance Attenuation)** | §9.2, §9.3 | Camera-relative `StereoPannerNode` panning and smooth distance attenuation across hex & square isometric views (`WebAudioSystem`, `IsometricRenderer`) | `tests/h11_spatial_audio.test.js` |
| **H12** | **Horizon G12 — WebGL Particle Upgrade (Transform Feedback 10k–50k GPU Particles)** | §3.2, §7.2 | WebGL2 Transform Feedback ping-pong 10k–50k GPU particles, per-Aspect forces, velocity trails & Canvas2D fallback (`WebGLStormPipeline`) | `tests/h12_webgl_particles.test.js` |
| **H13** | **Horizon G13 — Storm & Lightning Fidelity (Multi-Pass Shader & Segmented Bolts)** | §3.2, §7.2 | Multi-pass storm + bloom shader, 14-segment branched lightning bolts with residual afterglow, spatial thunder/funnel SFX (`WebGLStormPipeline`, `WeatherHazardSystem`) | `tests/h13_storm_lightning_fidelity.test.js` |
| **H14** | **Horizon G14 — Visual Polish Pass (Island/Bridge Detail, Soft AO & UI Glass Polish)** | §3.2, §4.2, §7.2 | Basalt/bridge material bevels, Canvas2D soft contact AO shadows, frosted-glass HUD polish & 1440p 60 FPS verification (`IsometricRenderer`, `index.html`) | `tests/h14_visual_polish.test.js` |

### Gate Set III — Overworld UX, Combat Ballistics, Adaptive Music & Act II Boss Isles (`P15`–`P18`)

| Gate | Title | Design Sections | Key Deliverables & ECS Modules | Verification Suite |
| :--- | :--- | :--- | :--- | :--- |
| **P15** | **Title Screen, Interactive Squall Atlas Overworld & Victory/Defeat Modal** | §2.1, §2.3, §5, §7.1 | Entry title screen, interactive Squall Atlas mission/relic/knowledge loadout picker (`GameFlowController`, `CampaignWorldMap`), decluttered collapsible HUD drawers, and end-of-match Victory/Defeat summary modal | `tests/p15_title_atlas_and_modals.test.js` |
| **P16** | **Combat Juice, Ballistic Arcs & Smart Targeting** | §2.1, §3.2, §5, §7.1 | Distinct tower trajectories (Stone Mortar parabolic arcs, Gale Repeater twin volleys, Hailcaster cryo beams, Arc Pylon jagged chain arcs), tower target-priority modes (`warden` / `closest` / `aerial`), floating shard/damage popups, and screen-shake/hit-stop polish (`CombatSystem`, `IsometricRenderer`) | `tests/p16_combat_ballistics_and_targeting.test.js` |
| **P17** | **Adaptive Procedural Music & Squall Tension Stems** | §9.1–9.3 | Dynamic Web Audio procedural soundtrack (`AdaptiveMusicSystem`) crossfading between `calm_build`, `siege_combat`, and `warden_danger` stems with `musicEnabled` & `musicVolume` steer controls | `tests/p17_adaptive_music.test.js` |
| **P18** | **Campaign Act II (Missions 4–6) & Multi-Warden Boss Isles** | §2.1–2.3, §5, §6.4 | 3 Act II scenarios (`mission_4_rimeveil_conflux`, `mission_5_vortex_gauntlet`, `mission_6_spire_of_dominion`) featuring 2-AI rival factions (`enemy` + `enemy2`), roaming Sky Funnels / Squall weather integration, and high-tier boss Relic unlocks (`CampaignScenarios`, `CampaignWorldMap`, `AISiegePlannerSystem`) | `tests/p18_campaign_act2_and_boss_isles.test.js` |
