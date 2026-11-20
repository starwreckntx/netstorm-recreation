---
name: gate-steer
description: Manage piece-by-piece Gate verification, Context Continuity handoffs, and live Steer parameter updates for Driftspire, an original browser strategy game.
---

# Gate & Steer Continuity Skill

Use `scripts/gate.py` to inspect, verify, steer, and advance development gates (`G0`–`G7`) in `driftspire`:

## Commands

- **Status**: `python3 scripts/gate.py status`
- **Context Continuity Brief (Handoff Packet)**: `python3 scripts/gate.py brief`
- **Verify Specific or Current Gate**: `python3 scripts/gate.py verify [--gate G0..G7]`
- **Apply a Steer Directive**:
  ```bash
  python3 scripts/gate.py steer --set gridTopology=hex-isometric --note "Use 6-way hex connectivity for organic bridges"
  ```
- **Advance to Next Gate**:
  ```bash
  python3 scripts/gate.py advance --summary "Implemented Gate deliverables and verified all JSC tests."
  ```
- **Checkout Any Gate Snapshot**:
  ```bash
  git tag -l "gate-*"
  git show gate-g2:gates/CONTEXT_LEDGER.md
  ```

## Naming canon

Before adding units, factions, structures or lore, read `docs/NAMING.md`. Run `python3 scripts/gate.py lint-names` to check.
