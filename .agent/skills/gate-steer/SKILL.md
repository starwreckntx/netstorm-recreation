---
name: gate-steer
description: Manage piece-by-piece Gate verification, Context Continuity handoffs, and live Steer parameter updates for Driftspire, an original browser strategy game.
---

# Gate & Steer Continuity Skill

Use `scripts/gate.py` to inspect, verify, steer, and advance development gates in `driftspire`:

## Commands

- **Status**: `python3 scripts/gate.py status`
- **Context Continuity Brief (Handoff Packet)**: `python3 scripts/gate.py brief`
- **Verify Current Gate**: `python3 scripts/gate.py verify`
- **Apply a Steer Directive**:
  ```bash
  python3 scripts/gate.py steer --set gridTopology=hex-isometric --note "Use 6-way hex connectivity for organic bridges"
  ```
- **Advance to Next Gate**:
  ```bash
  python3 scripts/gate.py advance --summary "Implemented Gate deliverables and verified all JSC tests."
  ```

## Naming canon

Before adding units, factions, structures or lore, read `docs/NAMING.md`. Run `python3 scripts/gate.py lint-names` to check.
