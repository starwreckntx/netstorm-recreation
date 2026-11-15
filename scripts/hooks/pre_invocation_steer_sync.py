#!/usr/bin/env python3
"""
Antigravity Lifecycle Hook: PreInvocation
Synchronizes gates/STATE.json -> src/config/steerConfig.js before each model invocation
and injects a lightweight ephemeral reminder of the active Gate & Steer state.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import gate  # noqa: E402


def main():
    _ = sys.stdin.read()
    try:
        state = gate.load_state()
        gate.sync_steer_js(state)
        cur = state.get("currentGate", "G7")
        status = state.get("gateStatus", "completed")
        steer = state.get("steer", {})
        msg = (
            f"[Gate/Steer Continuity] Active Gate: {cur} ({status}) | "
            f"Completed: {','.join(state.get('completedGates', []))} | "
            f"Steer: gridTopology={steer.get('gridTopology')}, "
            f"defaultFaction={steer.get('defaultFaction')}, "
            f"bridgeStabilizeSeconds={steer.get('bridgeStabilizeSeconds')}s, "
            f"unconnectedBridgeDecaySeconds={steer.get('unconnectedBridgeDecaySeconds')}s"
        )
        print(json.dumps({"injectSteps": [{"ephemeralMessage": msg}], "terminationBehavior": ""}))
    except Exception:
        print(json.dumps({}))


if __name__ == "__main__":
    main()
