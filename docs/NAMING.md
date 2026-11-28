# Driftspire — Naming Canon

Driftspire is an **original** game. Every agent and contributor (Gemini, Claude, Codex or human) must use only the names below, or new names they invent. Do not reuse titles, faction or unit names, characters, lore, art or level layouts from any existing commercial game. Genre mechanics (sky islands, bridge building, energy grids, capturing a leader) are fine. Another game's identity is not.

`python3 scripts/gate.py lint-names` fails the build on banned terms, and every `gate.py verify` runs it.

## World and core terms
| Concept | Name |
|---|---|
| Game | **Driftspire** |
| The sky void between isles | **the Squall** |
| Elemental patron powers | **Aspects** (`AspectSpellSystem`, `castAspectSpell`) |
| Commander unit you protect / capture | **Warden** (`spawnWarden`) |
| Capturing a stunned Warden at your altar | **Binding** (`WardenBindingSystem`, Binding Altar) |
| Resource carrier | **Hauler** (`spawnResourceHauler`) |
| Resource / resource node | **Aether Shards** / **Aether Vent** |
| Player home tile | **Haven** |
| Universal power | **Aether** (`UNIVERSAL_ENERGY_TYPE = 'aether'`). Generators produce it by default. A generator attuned to an element via `energyType` powers only that element, at 1.15x |

## Factions (Aspects)
None of the elemental factions is universal.

| id | Faction | Tower (role) | Shield | Aerial unit | Active spell |
|---|---|---|---|---|---|
| `stone` | Order of Stone | Stone Mortar (splash) | Basalt Ward | Basalt Barge | `stone_quake` |
| `wind` | Heralds of Wind | Gale Repeater (burst, anti-air) | Whirlwind Barrier | Kestrel Wing | `wind_shear` |
| `rain` | Keepers of Rain | Hailcaster (slow, freeze) | Glacier Wall | Sleet Drake | `rain_whiteout` |
| `thunder` | Lords of Thunder | Arc Pylon (chain) | Static Pylon | Ion Kite | `thunder_lash` |

## Weather hazards, campaign progression & multiplayer systems
| Concept | Name |
|---|---|
| Roaming sky whirlwind hazard | **Sky Funnel** (`sky_funnel`) |
| Localized storm lightning strike | **Squall Bolt** (`squall_bolt`) |
| Temporary island-edge weathering | **Rim Erosion** (`rim_erosion`) |
| Storm-driven Aether Vent boost | **Aether Surge** (`aether_surge`) |
| Persistent campaign world map | **Squall Atlas** (`CampaignWorldMap`) |
| Campaign Act II regions | **Rimeveil Conflux** (`mission_4_rimeveil_conflux`), **Vortex Gauntlet** (`mission_5_vortex_gauntlet`), **Spire of Dominion** (`mission_6_spire_of_dominion`) |
| Cross-mission relics (Act I) | **Basalt Heartstone**, **Kestrel Compass**, **Frostlens Prism**, **Fulcrum Coil** |
| High-tier boss relics (Act II) | **Glacier Aegis Core**, **Galewing Astrolabe**, **Tempest Sovereign Crown** |
| Rival & Boss Warden titles | **Shadow Hierophant**, **Tempest Sovereign**, **Fulmen Archon**, **Rime Sovereign** |
| Warden rank tiers | **Initiate**, **Bridgewright**, **Squallkeeper**, **Arch-Warden** |
| Matchmaking & WebRTC signaling lobby | **Squall Signaling Lobby** (`MatchmakingLobbySystem`) |
| Spectator replay viewer | **Chronicle Theater** |
| Real-time FPS / ECS tick profiler | **Pulse Telemetry** |

## Adding new content
Invent the name. Add it to this file in the same change. If `lint-names` flags a word you believe is generic, raise it with the user rather than editing the banned list yourself.
