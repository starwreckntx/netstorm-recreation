#!/usr/bin/env python3
"""
Antigravity Lifecycle Hook: SessionStart
Injects the Driftspire Gate & Steer Context Continuity Briefing Packet at session startup.
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
GATE_CLI = ROOT / "scripts" / "gate.py"


def main():
    # Consume stdin payload per Antigravity Hook contract
    _ = sys.stdin.read()
    try:
        proc = subprocess.run(
            ["python3", str(GATE_CLI), "brief"],
            capture_output=True,
            text=True,
            cwd=str(ROOT),
            timeout=8,
        )
        brief_text = proc.stdout.strip()
    except Exception as exc:
        brief_text = f"Driftspire Gate & Steer Hook warning: {exc}"

    output = {
        "injectSteps": [
            {
                "systemMessage": {
                    "systemMessage": (
                        "⚡ [Driftspire Gate & Steer Continuity Hook — SessionStart]\n\n"
                        + brief_text
                    )
                }
            }
        ]
    }
    print(json.dumps(output))


if __name__ == "__main__":
    main()
