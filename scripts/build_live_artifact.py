#!/usr/bin/env python3
"""
Builds the self-contained interactive Gate Approval & Live Steer HTML artifact
by bundling all ES modules from `src/main.js` into a single zero-dependency widget.
"""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from gate import bundle_es_modules_for_jsc  # noqa: E402

HTML_TEMPLATE_HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Driftspire — Live Gate Approval Build (Gates G0–G14, H8–H14 &amp; P15–P18)</title>
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>
  <style>
    :root {
      --background: #0f172a;
      --foreground: #e2e8f0;
      --muted-foreground: #94a3b8;
      --border: rgba(148, 163, 184, 0.28);
      --text-dim: #94a3b8;
    }
    body { color: var(--foreground); background: #080d1a; }
    select, button { color: var(--foreground); }
    select { background: var(--background); }
    #tutorial-step-bar.collapsed { display: none; }
    .modal-backdrop { position: absolute; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; background: rgba(6,10,22,0.82); backdrop-filter: blur(12px); padding: 16px; }
    .modal-backdrop.hidden { display: none; }
    .modal-shell { width: 100%; max-width: 920px; max-height: 85vh; overflow-y: auto; background: rgba(11,17,34,0.95); border: 1px solid rgba(0,229,255,0.32); border-radius: 14px; padding: 18px 22px; color: #e2e8f0; }
    .atlas-map-stage { position: relative; width: 100%; height: 180px; border-radius: 10px; background: radial-gradient(circle at 50% 45%, rgba(14,116,144,0.22), rgba(7,11,24,0.95)); border: 1px solid rgba(56,189,248,0.24); overflow: hidden; margin-bottom: 12px; }
    .atlas-node-btn { position: absolute; transform: translate(-50%, -50%); padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; cursor: pointer; border: 1px solid rgba(148,163,184,0.4); background: rgba(15,23,42,0.92); color: #e2e8f0; white-space: nowrap; }
    .atlas-node-btn.selected { border-color: #38bdf8; box-shadow: 0 0 14px rgba(56,189,248,0.5); background: rgba(14,116,144,0.55); }
    .atlas-node-btn.locked { opacity: 0.55; border-style: dashed; }
    .atlas-node-btn.completed { border-color: #34d399; }
    @media (max-width: 640px) {
      .atlas-node-btn { font-size: 10px; padding: 4px 7px; max-width: 116px; overflow: hidden; text-overflow: ellipsis; }
    }
    .cta-primary { background: rgba(14,165,233,0.32); color: #f8fafc; border: 1px solid #38bdf8; padding: 6px 14px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .hud-btn { background: rgba(30,41,59,0.9); color: #e2e8f0; border: 1px solid rgba(110,168,254,0.32); padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; }
    .dock-card { background: rgba(12,18,32,0.82); border: 1px solid rgba(0,229,255,0.22); border-radius: 10px; padding: 10px; }
    .card-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; color: #f7b955; }
    .stat-pill { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; padding: 3px 8px; border-radius: 6px; background: rgba(30,41,59,0.75); border: 1px solid rgba(148,163,184,0.2); }
  </style>
</head>
<body class="bg-[#080d1a] text-[var(--foreground)] antialiased p-2 select-none min-h-screen">
  <div class="bg-[#0c1220]/85 backdrop-blur-md text-[var(--foreground)] border border-cyan-400/25 rounded-xl p-3 shadow-lg" style="box-shadow: 0 12px 32px rgba(0,0,0,0.52), inset 0 1px 0 rgba(0,229,255,0.16);">
    <!-- Top Header: Gate Approval Status + Room Sync + Checkpoints + Campaign Scenario + Steer Controls -->
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border)]">
      <div class="flex flex-wrap items-center gap-1.5">
        <span id="gate-status-pill" class="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
          ⏸ AWAITING GATE P18 APPROVAL
        </span>
        <button id="btn-approve-gate" class="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 hover:bg-emerald-500/30 cursor-pointer" title="Mark Gate P18 Approved">
          ✓ Approve Gate P18
        </button>
        <button id="btn-open-title" class="px-2 py-0.5 rounded text-xs font-semibold bg-slate-700/60 text-slate-200 border border-slate-500/50 hover:bg-slate-700 cursor-pointer" title="Open Driftspire Title Screen">
          🏛️ Title
        </button>
        <button id="btn-open-atlas" class="px-2 py-0.5 rounded text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 hover:bg-cyan-500/30 cursor-pointer" title="Open Squall Atlas Overworld &amp; Relic Loadout [O]">
          🗺️ Squall Atlas
        </button>
        <button id="btn-declutter-hud" class="px-2 py-0.5 rounded text-xs font-semibold bg-slate-700/60 text-slate-200 border border-slate-500/50 hover:bg-slate-700 cursor-pointer" title="Collapse / Restore Secondary HUD Drawers [H]">
          📐 Compact HUD
        </button>
        <button id="btn-steer-rebuild" class="px-2 py-0.5 rounded text-xs font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/50 hover:bg-sky-500/30 cursor-pointer" title="Apply Steer &amp; Rebuild Active Scenario">
          ↻ Steer &amp; Rebuild
        </button>
        <button id="room-sync-pill" class="px-2 py-0.5 rounded text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 hover:bg-cyan-500/30 cursor-pointer" title="BroadcastChannel &amp; Lockstep Multiplayer Room Sync">
          🌐 Room Sync
        </button>
        <button id="btn-save-checkpoint" class="px-2 py-0.5 rounded text-xs font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/50 hover:bg-purple-500/30 cursor-pointer" title="Save Deterministic World Snapshot Checkpoint">
          💾 Save Checkpoint
        </button>
        <button id="btn-restore-checkpoint" class="px-2 py-0.5 rounded text-xs font-semibold bg-pink-500/20 text-pink-300 border border-pink-500/50 hover:bg-pink-500/30 cursor-pointer" title="Restore Saved World Snapshot Checkpoint">
          ⏪ Restore Checkpoint
        </button>
        <span class="text-xs text-[var(--muted-foreground)] hidden sm:inline" id="gate-focus-desc">
          Gates G0–G14, H8–H14 &amp; P15–P18 Live (26-Gate Build)
        </span>
        <span class="text-xs font-mono px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-emerald-400" id="pulse-telemetry-pill">
          📊 60 FPS
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 text-xs">
        <select id="steer-scenario" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Select Campaign Mission (Act I &amp; Act II)">
          <option value="mission_1_stone_haven">🗺️ M1: Stone Haven (4 Isles)</option>
          <option value="mission_2_tempest_crossing">🌪️ M2: Tempest Crossing (5 Isles)</option>
          <option value="mission_3_four_aspects">⚡ M3: Duel of 4 Aspects (6 Isles)</option>
          <option value="mission_4_rimeveil_conflux">❄️ M4 [Act II]: Rimeveil Conflux (6 Isles, 2 AI)</option>
          <option value="mission_5_vortex_gauntlet">🌪️ M5 [Act II]: Vortex Gauntlet (7 Isles, 2 AI)</option>
          <option value="mission_6_spire_of_dominion">👑 M6 [Boss]: Spire of Dominion (8 Isles, Dual Binding)</option>
        </select>

        <select id="steer-ai-difficulty" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Steer AI Siege Planner Difficulty">
          <option value="relaxed">🤖 AI: Relaxed</option>
          <option value="standard" selected>🤖 AI: Standard</option>
          <option value="aggressive">🤖 AI: Aggressive</option>
        </select>

        <select id="gate-Preset-select" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Inspect Gate">
          <option value="ALL">G0–P18: Full 26-Gate Build</option>
          <option value="P18">P18: Campaign Act II (Missions 4–6) &amp; Multi-Warden Boss Isles</option>
          <option value="P17">P17: Adaptive Procedural Music &amp; Squall Tension Stems</option>
          <option value="P16">P16: Combat Juice, Ballistic Arcs &amp; Smart Targeting</option>
          <option value="P15">P15: Title Screen, Squall Atlas Overworld &amp; Victory/Defeat Modal</option>
          <option value="H14">H8–H14: Horizon Graphics, Transform Feedback &amp; Spatial Audio</option>
          <option value="G14">G14: Signaling Lobby, Chronicle Theater &amp; Pulse Telemetry</option>
          <option value="G13">G13: Squall Atlas Campaign Map, Knowledge Tree &amp; Relics</option>
          <option value="G12">G12: Sky Funnels, Rim Erosion &amp; Aether Surges</option>
          <option value="G11">G11: Aerial Siege Units, Outpost Relays &amp; 4-Aspect Roster</option>
          <option value="G10">G10: Aspect Spells, Room Sync &amp; Map Sculptor</option>
          <option value="G9">G9: AI Siege, Tutorial &amp; Snapshots</option>
          <option value="G8">G8: WebGL2 &amp; Campaigns</option>
          <option value="G7">G7: Audio, Atlas &amp; Lockstep</option>
          <option value="G6">G6: Warden Capture &amp; Binding</option>
          <option value="G5">G5: 4 Aspects Energy &amp; Towers</option>
          <option value="G4">G4: Warden &amp; Hauler Economy</option>
          <option value="G3">G3: Bridge-Aware A* Pathing</option>
          <option value="G2">G2: Tetromino Bridges &amp; Decay</option>
          <option value="G1">G1: Islands &amp; Aether Vents</option>
          <option value="G0">G0: ECS &amp; Dual Isometric Grid</option>
        </select>

        <select id="steer-topology" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Steer Grid Topology">
          <option value="hex-isometric">Hex-Iso (6-Way)</option>
          <option value="square-isometric">Square-Iso (4-Way)</option>
        </select>

        <select id="steer-faction" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Steer Aspect Faction">
          <option value="stone">☀️ Stone Aspect</option>
          <option value="wind">🌪️ Wind Aspect</option>
          <option value="rain">🌧️ Rain Aspect</option>
          <option value="thunder">⚡ Thunder Aspect</option>
        </select>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] cursor-pointer" title="Toggle WebGL2 Storm Shaders &amp; GPU Particles">
          <input type="checkbox" id="steer-webgl" checked />
          <span>WebGL2</span>
        </label>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] cursor-pointer" title="Mute / Unmute OGG SFX Audio (Horizon G8)">
          <input type="checkbox" id="steer-audio" checked />
          <span>🔊 SFX</span>
        </label>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] cursor-pointer" title="Toggle Adaptive Procedural Squall Music (Gate P17)">
          <input type="checkbox" id="steer-music" checked />
          <span>🎵 <span id="hud-music-state">CALM_BUILD</span></span>
        </label>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]" title="Adaptive Music Volume (Gate P17)">
          <input type="range" id="steer-music-volume" min="0" max="1" step="0.05" value="0.45" style="width: 50px;" />
          <span id="lbl-music-volume">45</span>%
        </label>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]" title="Master SFX Volume (Horizon G8)">
          <input type="range" id="steer-sfx-volume" min="0" max="1" step="0.05" value="0.75" style="width: 50px;" />
          <span id="lbl-sfx-volume">75</span>%
        </label>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] cursor-pointer" title="Toggle Screen-Shake &amp; Hit-Stop Juice (Gate P16)">
          <input type="checkbox" id="steer-screen-shake" checked />
          <span>💥 Shake</span>
        </label>

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] cursor-pointer" title="Toggle Floating Damage &amp; Shard Numbers (Gate P16)">
          <input type="checkbox" id="steer-floating-numbers" checked />
          <span>💎 Popups</span>
        </label>
      </div>
    </div>

    <!-- Interactive Tutorial Onboarding Step Bar (Design §2.3) -->
    <div id="tutorial-step-bar" data-drawer="tutorial" class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 mb-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <span id="tutorial-progress-badge" class="px-1.5 py-0.5 rounded font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
          🎓 STEP 1/5
        </span>
        <strong id="tutorial-step-title" class="text-[var(--foreground)]">
          Step 1: Select &amp; Rotate a Tetromino Bridge Piece
        </strong>
        <span id="tutorial-step-instruction" class="text-[var(--muted-foreground)] truncate">
          Select the Bridge tool [1] and press [R] (or click Rotate) to orient your polyomino bridge segment.
        </span>
      </div>
      <div id="tutorial-step-pills" class="flex flex-wrap items-center gap-1"></div>
    </div>

    <!-- Tactical Tool Strip + Live Economy Metrics -->
    <div class="flex flex-wrap items-center justify-between gap-1.5 mb-2 text-xs">
      <div class="flex flex-wrap items-center gap-1" id="tool-palette">
        <button class="tool-btn active px-2 py-1 rounded border border-sky-400 bg-sky-500/20 font-medium text-xs" data-tool="bridge">[1] Bridge (20💎)</button>
        <button id="btn-rotate-bridge" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" title="Rotate Bridge Piece [R]">↻ <span id="bridge-rot-label">Rot: 0°</span></button>
        <button id="btn-reroll-bridge" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" title="Cycle Bridge Queue [Tab]">⇄ Piece</button>
        <button class="tool-btn px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" data-tool="generator">[2] Generator</button>
        <button class="tool-btn px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" data-tool="workshop">[3] Workshop</button>
        <button class="tool-btn px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" data-tool="tower">[4] Tower</button>
        <button class="tool-btn px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" data-tool="barricade">[5] Barrier</button>
        <button class="tool-btn px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" data-tool="altar">[6] Altar</button>
        <button class="tool-btn px-2 py-1 rounded border border-teal-500/40 bg-teal-500/10 font-medium text-xs" data-tool="outpost" title="Build Outpost Relay (Stabilizes Bridges &amp; Extends Territory without Preexisting Energy) [7]">[7] Outpost Relay (80💎)</button>
        <button id="btn-spawn-aerial" class="tool-btn px-2 py-1 rounded border border-yellow-500/40 bg-yellow-500/10 font-medium text-xs" data-tool="aerial" title="Launch Aerial Siege Unit (Basalt Barge / Kestrel Wing) across Sky Void [8]">🦅 [8] Basalt Barge (160💎)</button>
        <button class="tool-btn px-2 py-1 rounded border border-[var(--border)] bg-[var(--background)] font-medium text-xs" data-tool="warden">[P] Move Warden</button>
        <button id="btn-cast-spell" class="tool-btn px-2 py-1 rounded border border-amber-500/40 bg-amber-500/10 font-medium text-xs" data-tool="spell" title="Cast Active Elemental Aspect Spell [F]">⚡ Cast Aspect Spell [F]</button>
        <button id="btn-cycle-sculpt" class="tool-btn px-2 py-1 rounded border border-emerald-500/40 bg-emerald-500/10 font-medium text-xs" data-tool="sculpt" title="Sculpt Custom Floating Island Terrain, Rim Anchors &amp; Aether Vents [M]">🗺️ Sculpt Island (<span id="sculpt-brush-label">paint</span>)</button>
        <button id="btn-cycle-target-priority" class="px-2 py-1 rounded border border-amber-400/40 bg-amber-500/10 font-medium text-xs" title="Cycle Tower Target Priority: Warden / Closest / Aerial [T]">🎯 Focus: <span id="target-priority-label">WARDEN</span></button>
        <button id="btn-capture-warden" class="px-2 py-1 rounded border border-purple-500/40 bg-purple-500/10 font-medium text-xs" title="Dispatch Transport to Capture Stunned Enemy Warden">[C] Capture</button>
      </div>

      <div class="flex items-center gap-2 text-xs">
        <span class="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">
          💎 <strong id="hud-crystals">750</strong>
        </span>
        <span class="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">
          ⚡ <strong id="hud-energy">0 / 0</strong>
        </span>
        <span class="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">
          🤖 Haulers: <strong id="hud-haulers">1</strong>
        </span>
        <span class="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">
          🦅 Aerial: <strong id="hud-aerial">0</strong>
        </span>
        <span class="px-2 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">
          🏆 <strong id="hud-bindings">0</strong>
        </span>
      </div>
    </div>

    <!-- Main Interactive Isometric + WebGL2 Canvas Viewport -->
    <div id="viewport" style="position: relative; width: 100%; height: clamp(520px, calc(100vh - 200px), 920px); min-height: 520px; border-radius: 8px; overflow: hidden; border: 1px solid rgba(148,163,184,0.28); background: #080d1a;">
      <canvas id="sky-canvas" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 1;"></canvas>
      <canvas id="world-canvas" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 2; cursor: crosshair;"></canvas>
      <canvas id="fx-webgl-canvas" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 3; pointer-events: none;"></canvas>

      <!-- Floating Event Banner -->
      <div id="event-banner" class="hidden" style="position: absolute; top: 8px; left: 50%; transform: translateX(-50%); z-index: 10; background: rgba(15,23,42,0.92); border: 1px solid #f59e0b; color: #fde68a; padding: 3px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; pointer-events: none;">
        Squall Archipelago Ready
      </div>

      <!-- Overlay Active Bridge Piece Preview (Top-Left of Canvas) -->
      <div style="position: absolute; top: 8px; left: 8px; z-index: 6; background: rgba(10,15,28,0.84); border: 1px solid rgba(148,163,184,0.25); border-radius: 6px; padding: 4px;">
        <div style="font-size: 12px; color: #94a3b8; font-weight: 600; margin-bottom: 2px;">Next Bridge Piece</div>
        <canvas id="bridge-preview-canvas" width="150" height="52" style="width: 150px; height: 52px; display: block;"></canvas>
      </div>

      <!-- Overlay Minimap Radar (Bottom-Right of Canvas) -->
      <div style="position: absolute; bottom: 8px; right: 8px; z-index: 6; background: rgba(10,15,28,0.84); border: 1px solid rgba(148,163,184,0.25); border-radius: 6px; padding: 4px;">
        <div style="display: flex; justify-content: space-between; font-size: 12px; color: #94a3b8; font-weight: 600; margin-bottom: 2px;">
          <span>Radar</span>
          <span id="topology-badge">HEX-ISO</span>
        </div>
        <canvas id="minimap-canvas" width="136" height="84" style="width: 136px; height: 84px; display: block; border-radius: 4px;"></canvas>
      </div>

      <!-- Camera Reset / Demo Action Pill (Bottom-Left of Canvas) -->
      <div style="position: absolute; bottom: 8px; left: 8px; z-index: 6; display: flex; gap: 6px;">
        <button id="btn-center-camera" style="background: rgba(15,23,42,0.88); color: #e2e8f0; border: 1px solid rgba(148,163,184,0.35); border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
          🎯 Center Warden
        </button>
        <button id="btn-demo-bridge" style="background: rgba(14,116,144,0.88); color: #fff; border: 1px solid rgba(56,189,248,0.5); border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
          🌉 Auto-Span Bridge Demo
        </button>
        <button id="btn-demo-aerial" style="background: rgba(16,185,129,0.88); color: #fff; border: 1px solid rgba(52,211,153,0.5); border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
          🦅 Launch Aerial &amp; Outpost
        </button>
        <button id="btn-demo-weather" style="background: rgba(2,132,199,0.88); color: #fff; border: 1px solid rgba(56,189,248,0.5); border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
          🌪️ Trigger Squall Front
        </button>
        <button id="btn-demo-ai-step" style="background: rgba(180,83,9,0.88); color: #fff; border: 1px solid rgba(251,191,36,0.5); border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
          🤖 Step AI Siege Planner
        </button>
        <button id="btn-demo-stun" style="background: rgba(109,40,217,0.85); color: #fff; border: 1px solid rgba(192,132,252,0.5); border-radius: 6px; padding: 4px 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
          ⚡ Demo Lightning &amp; Capture
        </button>
      </div>

      <!-- Interactive Title Screen, Squall Atlas Overworld & Victory/Defeat Modals inside Viewport -->
      <div id="title-screen-modal" class="modal-backdrop">
        <div class="modal-shell" style="max-width:600px;text-align:center;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.18em;color:#38bdf8;text-transform:uppercase;margin-bottom:6px;">
            Warring Elemental Sky-Archipelagos
          </div>
          <h1 style="margin:0 0 8px 0;font-size:34px;font-weight:800;letter-spacing:0.06em;color:#f8fafc;">⚡ DRIFTSPIRE</h1>
          <p style="margin:0 auto 16px auto;max-width:460px;font-size:12px;line-height:1.55;color:#94a3b8;">
            Span the Squall void with polyomino bridges, channel Aether to Aspect towers, command aerial siege craft, and bind rival Wardens at your Altar.
          </p>
          <div style="display:inline-flex;align-items:center;gap:10px;padding:6px 14px;border-radius:999px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.28);font-size:12px;margin-bottom:16px;">
            <span>👑 Warden Rank: <strong id="title-warden-rank" style="color:#fde047;">Initiate</strong></span>
            <span>•</span>
            <span>Patron Aspect:</span>
            <select id="title-faction-select" style="background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,0.35);border-radius:6px;padding:3px 8px;font-size:12px;">
              <option value="stone">Order of Stone</option>
              <option value="wind">Heralds of Wind</option>
              <option value="rain">Keepers of Rain</option>
              <option value="thunder">Lords of Thunder</option>
            </select>
          </div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
            <button id="btn-title-atlas" class="cta-primary">🗺️ Campaign — Squall Atlas</button>
            <button id="btn-title-skirmish" class="hud-btn" style="padding:7px 14px;font-size:12px;">⚔️ Quick Skirmish</button>
            <button id="btn-title-resume" class="hud-btn" style="padding:7px 14px;font-size:12px;">▶ Enter Live Haven</button>
          </div>
        </div>
      </div>

      <div id="squall-atlas-modal" class="modal-backdrop hidden">
        <div class="modal-shell">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
            <h2 style="margin:0;font-size:18px;font-weight:700;">🗺️ The Squall Atlas (Act I &amp; Act II)</h2>
            <div style="display:flex;align-items:center;gap:8px;font-size:12px;">
              <span class="stat-pill">👑 <strong id="atlas-rank-badge" style="color:#fde047;">Initiate</strong> (<span id="atlas-xp-badge">0</span> XP)</span>
              <span class="stat-pill">📘 <strong id="atlas-kp-badge" style="color:#38bdf8;">1</strong> KP</span>
              <button class="hud-btn" id="btn-atlas-close">✕ Close</button>
            </div>
          </div>
          <div class="atlas-map-stage">
            <svg id="atlas-route-svg" width="100%" height="100%" style="position:absolute;inset:0;pointer-events:none;"></svg>
            <div id="atlas-region-nodes"></div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:10px;">
            <div class="dock-card">
              <div class="card-header"><span>🎯 Selected Isle</span><span id="atlas-mission-lock-badge">UNLOCKED</span></div>
              <div id="atlas-mission-title" style="font-size:13px;font-weight:700;margin-bottom:4px;"></div>
              <div id="atlas-mission-objective" style="font-size:11px;color:#94a3b8;margin-bottom:6px;"></div>
              <div id="atlas-mission-rewards" style="font-size:11px;color:#fde68a;margin-bottom:8px;"></div>
              <select id="atlas-faction-select" style="background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,0.35);border-radius:6px;padding:3px 8px;font-size:11px;width:100%;">
                <option value="stone">Order of Stone</option>
                <option value="wind">Heralds of Wind</option>
                <option value="rain">Keepers of Rain</option>
                <option value="thunder">Lords of Thunder</option>
              </select>
            </div>
            <div class="dock-card">
              <div class="card-header"><span>🏺 Relic Loadout</span><span id="atlas-equipped-count">0 / 2</span></div>
              <div id="atlas-relic-list" style="display:flex;flex-direction:column;gap:5px;max-height:140px;overflow-y:auto;"></div>
            </div>
            <div class="dock-card">
              <div class="card-header"><span>📘 Knowledge Tree</span><span>Passives</span></div>
              <div id="atlas-knowledge-list" style="display:flex;flex-direction:column;gap:5px;max-height:140px;overflow-y:auto;"></div>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
            <div id="atlas-bonus-summary" style="font-size:11px;color:#7dd3fc;"></div>
            <div style="display:flex;gap:8px;">
              <button class="hud-btn" id="btn-atlas-skirmish">⚔️ Skirmish Launch</button>
              <button class="cta-primary" id="btn-atlas-deploy">🚀 Deploy to Selected Isle</button>
            </div>
          </div>
        </div>
      </div>

      <div id="match-result-modal" class="modal-backdrop hidden">
        <div class="modal-shell" style="max-width:560px;">
          <div style="text-align:center;margin-bottom:10px;">
            <div id="match-result-kicker" style="font-size:11px;font-weight:700;text-transform:uppercase;">Altar Binding Complete</div>
            <h2 id="match-result-title" style="margin:4px 0;font-size:24px;font-weight:700;">🏆 VICTORY</h2>
            <div id="match-result-subtitle" style="font-size:12px;color:#94a3b8;"></div>
          </div>
          <div id="match-result-stats" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;"></div>
          <div id="match-result-rewards" class="dock-card" style="margin-bottom:12px;font-size:12px;"></div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;">
            <button id="btn-result-next" class="cta-primary">⏭️ Next Campaign Isle</button>
            <button id="btn-result-atlas" class="hud-btn">🗺️ Squall Atlas</button>
            <button id="btn-result-retry" class="hud-btn">↻ Retry Isle</button>
            <button id="btn-result-dismiss" class="hud-btn">👁️ Inspect Map</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer Bar: Live Tile Inspector, Objective & Lockstep Command Feed -->
    <div class="flex flex-wrap items-center justify-between gap-2 mt-2 pt-1.5 border-t border-[var(--border)] text-xs text-[var(--muted-foreground)]">
      <div class="truncate">
        <strong class="text-[var(--foreground)]" id="cursor-coords">(0, 0)</strong> —
        <span id="tile-inspector">Build Outpost Relays [7], Launch Aerial Siege Units (Basalt Barge / Kestrel Wing) [8], or Cast Aspect Spells [F]!</span>
      </div>
      <div class="font-mono text-xs text-sky-400 truncate" id="lockstep-log-preview">
        [Tick 0] Gate P18 Ready for Approval
      </div>
    </div>
  </div>

  <script>
"""

HTML_TEMPLATE_TAIL = """
// Extra Interactive Gate Approval & Demo Wiring for Live Render Widget
if (typeof window !== "undefined" && window.driftspireSession) {
  const descEl = document.getElementById("gate-focus-desc");
  const gateDescriptions = {
    ALL: "Gates G0–G14, H8–H14 & P15–P18 Live (Full 26-Gate Driftspire Suite)",
    P18: "P18: Campaign Act II (Missions 4–6), 2-AI Rival Factions, Boss Isles & High-Tier Relics",
    P17: "P17: Adaptive Procedural Music & Squall Tension Stems (calm_build / siege_combat / warden_danger)",
    P16: "P16: Combat Juice, Ballistic Arcs (Mortar/Volley/Cryo/Chain) & Smart Targeting [T]",
    P15: "P15: Title Screen, Interactive Squall Atlas Overworld, Relic Loadout & Victory/Defeat Modals",
    H14: "H8–H14: Horizon OGG Spatial Audio, 20k GPU Transform Feedback Particles & Visual Polish",
    G14: "G14: Squall Signaling Lobby, Chronicle Theater Replay & Pulse Telemetry",
    G13: "G13: Squall Atlas Campaign World Map, Knowledge Tree & Cross-Mission Relics",
    G12: "G12: Dynamic Squall Weather Hazards (Sky Funnels, Squall Bolts, Rim Erosion & Aether Surges)",
    G11: "G11: Aerial Siege Units (Basalt Barge / Kestrel Wing), Outpost Relays & 4-Aspect Roster",
    G10: "G10: Elemental Aspect Active Spells, Room Sync & Custom Map Sculptor",
    G9: "G9: AI Bridge & Siege Planner, 5-Step Tutorial & State Snapshots",
    G8: "G8: WebGL2 GPU Storm Shaders, 3 Campaign Missions & 4-Aspect VFX",
    G7: "G7: Web Audio Synth, Offscreen Sprite Atlas & Lockstep Netcode",
    G6: "G6: Enemy Warden Stun, Transport Capture & Altar Binding",
    G5: "G5: 4 Elemental Aspects (Stone/Wind/Rain/Thunder) & Energy Grid",
    G4: "G4: Warden & Autonomous Hauler Crystal Harvesting",
    G3: "G3: Bridge-Aware A* Pathfinding & Dynamic Obstacles",
    G2: "G2: Polyomino Bridge Queue, Rotation & Decay Timer",
    G1: "G1: Seeded Floating Islands & Pulsing Aether Vents",
    G0: "G0: ECS Kernel + Hex/Square Isometric Math"
  };

  document.getElementById("gate-Preset-select")?.addEventListener("change", (e) => {
    const g = e.target.value;
    if (descEl) descEl.textContent = gateDescriptions[g] || g;
  });

  document.getElementById("btn-demo-bridge")?.addEventListener("click", () => {
    const s = window.driftspireSession;
    s.bridgeSystem.rotateActivePiece(1);
    const coords = [[-5, 2], [-4, 1], [-3, 0]];
    for (const [q, r] of coords) {
      s.bridgeSystem.placePiece(s.world, q, r, { owner: "player", free: true, instantSolid: true });
    }
    s.webglPipeline.spawnParticleBurst(-4, 1, s.steerConfig.defaultFaction || "stone", 16);
    const banner = document.getElementById("event-banner");
    if (banner) {
      banner.textContent = "🌉 Placed Tetromino Bridge Span & Advanced Tutorial Steps 1–2!";
      banner.classList.remove("hidden");
    }
  });

  document.getElementById("btn-demo-aerial")?.addEventListener("click", () => {
    const s = window.driftspireSession;
    s.bridgeSystem.placePiece(s.world, -4, 3, { owner: "player", free: true, instantSolid: false });
    s.lockstep.issueCommand("BUILD_STRUCTURE", {
      q: -4,
      r: 3,
      structureType: "outpost",
      faction: s.steerConfig.defaultFaction || "stone",
      free: true,
    }, "player");
    s.lockstep.issueCommand("SPAWN_AERIAL", {
      faction: "stone",
      unitType: "basalt_barge",
      free: true,
    }, "player");
    s.lockstep.issueCommand("SPAWN_AERIAL", {
      faction: "wind",
      unitType: "kestrel_wing",
      free: true,
    }, "player");
    const banner = document.getElementById("event-banner");
    if (banner) {
      banner.textContent = "🦅 Built Outpost Relay at (-4,3) & Launched Stone Basalt Barge + Wind Kestrel Wing Squadron!";
      banner.classList.remove("hidden");
    }
  });

  document.getElementById("btn-demo-weather")?.addEventListener("click", () => {
    const s = window.driftspireSession;
    const res = s.lockstep.issueCommand("TRIGGER_WEATHER", {
      kind: "sky_funnel",
      q: -2,
      r: 1,
      options: { targetQ: 3, targetR: -2, duration: 10.0 },
    }, "player");
    const banner = document.getElementById("event-banner");
    if (banner && res.result.ok) {
      banner.textContent = "🌪️ Squall Front Triggered! Roaming Sky Funnel sweeping across the central chasm!";
      banner.classList.remove("hidden");
    }
  });

  setInterval(() => {
    const s = window.driftspireSession;
    const el = document.getElementById("pulse-telemetry-pill");
    if (s && s.telemetry && el) {
      const r = s.telemetry.getReport();
      el.textContent = `📊 ${r.fps} FPS • ${r.entities} ents`;
    }
  }, 500);

  document.getElementById("btn-demo-ai-step")?.addEventListener("click", () => {
    const s = window.driftspireSession;
    const dec = s.aiSiegePlanner.executeDecisionCycle(s.world);
    const banner = document.getElementById("event-banner");
    if (banner) {
      banner.textContent = `🤖 AI Siege Planner [${dec.difficulty}]: ${dec.action} ${dec.q !== undefined ? `at (${dec.q}, ${dec.r})` : ""}`;
      banner.classList.remove("hidden");
    }
  });

  document.getElementById("btn-demo-stun")?.addEventListener("click", () => {
    const s = window.driftspireSession;
    const candidates = [s.enemyWardenId, s.enemy2WardenId].filter(Boolean);
    let ePos = null;
    for (const wid of candidates) {
      if (!s.world.hasEntity(wid)) continue;
      const wd = s.world.getComponent(wid, "Warden");
      const pos = s.world.getComponent(wid, "Position");
      if (wd && wd.state !== "bound" && pos) {
        ePos = pos;
        break;
      }
    }
    if (!ePos) {
      ePos = s.world.getComponent(s.enemyWardenId, "Position") || { q: 8, r: -3 };
    }
    s.lockstep.issueCommand("CAST_SPELL", {
      spellId: "thunder_lash",
      q: ePos.q,
      r: ePos.r,
      free: true,
      ignoreCooldown: true,
    }, "player");
    s.lockstep.issueCommand("CAPTURE_WARDEN", {}, "player");
  });
}
  </script>
</body>
</html>
"""


def main():
    bundled_js = bundle_es_modules_for_jsc(ROOT / "src" / "main.js")
    full_html = HTML_TEMPLATE_HEAD + bundled_js + HTML_TEMPLATE_TAIL

    out_paths = [
        ROOT / "docs" / "driftspire_live_gate_approval.html",
    ]
    if len(sys.argv) > 1:
        out_paths.append(Path(sys.argv[1]))

    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(full_html, encoding="utf-8")
        print(f"Wrote live artifact: {p} ({len(full_html)} bytes)")


if __name__ == "__main__":
    main()
