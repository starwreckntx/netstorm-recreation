---
trigger: always_on
description: Enforces the NetStorm Gate & Steer Context Continuity Protocol across all sessions and gates.
---

# Gate & Steer Context Continuity Rule

When working in `netstorm-recreation`, preserve context continuity across gates (`G0`–`G7`):

1. **Session Startup / Post-Compaction**: Run `python3 scripts/gate.py brief` or inspect `gates/STATE.json`, `gates/STEER.md`, and `gates/CONTEXT_LEDGER.md`.
2. **Respect Active Steer Directives**: Read dynamic parameters from `src/config/steerConfig.js` and update them via `python3 scripts/gate.py steer --set key=value --note "..."`.
3. **Verify Every Gate**: Ensure `python3 scripts/gate.py verify` passes all JavaScriptCore (`jsc`) unit/integration tests across both `hex-isometric` and `square-isometric` grid topologies.
