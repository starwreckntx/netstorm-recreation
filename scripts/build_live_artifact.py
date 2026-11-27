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
  <title>Driftspire — Live Production Build (Gates G0–G14)</title>
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>
</head>
<body class="bg-[#080d1a] text-[var(--foreground)] antialiased p-2 select-none min-h-screen">
  <div class="bg-[#0c1220]/85 backdrop-blur-md text-[var(--foreground)] border border-cyan-400/25 rounded-xl p-3 shadow-lg" style="box-shadow: 0 12px 32px rgba(0,0,0,0.52), inset 0 1px 0 rgba(0,229,255,0.16);">
    <!-- Top Header: Gate Approval Status + Room Sync + Checkpoints + Campaign Scenario + Steer Controls -->
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border)]">
      <div class="flex flex-wrap items-center gap-1.5">
        <span id="gate-status-pill" class="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
          ✓ DRIFTSPIRE G0–G14 READY
        </span>
        <button id="btn-approve-gate" class="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 hover:bg-emerald-500/30 cursor-pointer" title="Mark Gate G14 Approved">
          ✓ Approve Release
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
          Gates G0–G14 Live (Full Production Suite)
        </span>
        <span class="text-xs font-mono px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-emerald-400" id="pulse-telemetry-pill">
          📊 60 FPS
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 text-xs">
        <select id="steer-scenario" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Select Campaign Mission">
          <option value="mission_1_stone_haven">🗺️ M1: Stone Haven (4 Isles)</option>
          <option value="mission_2_tempest_crossing">🌪️ M2: Tempest Crossing (5 Isles)</option>
          <option value="mission_3_four_aspects">⚡ M3: Duel of 4 Aspects (6 Isles)</option>
        </select>

        <select id="steer-ai-difficulty" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Steer AI Siege Planner Difficulty">
          <option value="relaxed">🤖 AI: Relaxed</option>
          <option value="standard" selected>🤖 AI: Standard</option>
          <option value="aggressive">🤖 AI: Aggressive</option>
        </select>

        <select id="gate-Preset-select" class="bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded px-2 py-1 text-xs" title="Inspect Gate">
          <option value="ALL">G0–G14: Full Production Build</option>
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

        <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]" title="Master SFX Volume (Horizon G8)">
          <input type="range" id="steer-sfx-volume" min="0" max="1" step="0.05" value="0.75" style="width: 56px;" />
          <span id="lbl-sfx-volume">75</span>%
        </label>
      </div>
    </div>

    <!-- Interactive Tutorial Onboarding Step Bar (Design §2.3) -->
    <div id="tutorial-step-bar" class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 mb-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs">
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
    </div>

    <!-- Footer Bar: Live Tile Inspector, Objective & Lockstep Command Feed -->
    <div class="flex flex-wrap items-center justify-between gap-2 mt-2 pt-1.5 border-t border-[var(--border)] text-xs text-[var(--muted-foreground)]">
      <div class="truncate">
        <strong class="text-[var(--foreground)]" id="cursor-coords">(0, 0)</strong> —
        <span id="tile-inspector">Build Outpost Relays [7], Launch Aerial Siege Units (Basalt Barge / Kestrel Wing) [8], or Cast Aspect Spells [F]!</span>
      </div>
      <div class="font-mono text-xs text-sky-400 truncate" id="lockstep-log-preview">
        [Tick 0] Gate G11 Ready for Approval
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
    ALL: "Gates G0–G14 Live (Full Driftspire Production Suite)",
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
    const ePos = s.world.getComponent(s.enemyWardenId, "Position") || { q: 8, r: -3 };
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
