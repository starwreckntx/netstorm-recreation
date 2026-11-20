---
trigger: always_on
description: Enforces the Driftspire Gate & Steer Context Continuity Protocol across all sessions and gates.
---

# Gate & Steer Context Continuity Rule

When working in this repository (`driftspire`), always maintain strict context continuity across gates:

1. **Session Startup / Post-Compaction**:
   - Run `python3 scripts/gate.py brief` (or read `gates/STATE.json`, `gates/STEER.md`, and `gates/CONTEXT_LEDGER.md`) before making architectural changes.
2. **Respect Active Steer Directives**:
   - Check `gates/STATE.json` (`steer` object) and `src/config/steerConfig.js`. Never hardcode constants that are governed by `steerConfig` (such as `gridTopology`, `defaultFaction`, `bridgeStabilizeSeconds`, `unconnectedBridgeDecaySeconds`, `startingAetherShards`).
3. **Gate Verification Before Advancing**:
   - Every gate must pass `python3 scripts/gate.py verify` (which executes JavaScriptCore `jsc` unit/integration tests and file contract checks) before advancing.
   - Use `python3 scripts/gate.py advance --summary "<what was built>"` to record the gate snapshot into `gates/CONTEXT_LEDGER.md`, commit to git, tag `gate-<N>`, and transition to `G<N+1>`.
4. **Naming Canon**: Driftspire is an original game. Use only names from `docs/NAMING.md` (or new invented ones, added there). `python3 scripts/gate.py lint-names` runs inside every `verify`, and a banned term fails the gate.
