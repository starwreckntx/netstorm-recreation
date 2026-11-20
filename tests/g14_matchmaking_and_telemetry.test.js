// Gate G14 Verification Suite — Squall Signaling Lobby, Chronicle Theater & Pulse Telemetry
// Runs natively in macOS JavaScriptCore (jsc) via `python3 scripts/gate.py verify --gate G14`.

import { updateSteerConfig } from '../src/config/steerConfig.js';
import { createDriftspireSession } from '../src/main.js';
import {
  MatchmakingLobbySystem,
  SpectatorReplayTheater,
  PulseTelemetryProfiler,
} from '../src/net/MatchmakingLobbySystem.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[G14 ASSERTION FAILED] ${message}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Squall Signaling Lobby — Room Browser, Ready Checks, Spectators & WebRTC Handshake
// ---------------------------------------------------------------------------
const hostLobby = new MatchmakingLobbySystem({ peerId: 'peer_host' });
const guestLobby = new MatchmakingLobbySystem({ peerId: 'peer_guest' });

const created = hostLobby.createRoom({
  roomCode: 'squall-ranked-1',
  scenarioId: 'mission_2_tempest_crossing',
  topology: 'hex-isometric',
  faction: 'stone',
});
assert(created.ok && created.room.players.length === 1, 'Host should create open lobby room');

const joined = hostLobby.joinRoom('squall-ranked-1', 'peer_guest', { faction: 'wind' });
assert(joined.ok && joined.role === 'player' && joined.room.players.length === 2, 'Guest should join as player');

const specJoined = hostLobby.joinRoom('squall-ranked-1', 'peer_observer', { spectator: true });
assert(specJoined.ok && specJoined.role === 'spectator' && specJoined.room.spectators.length === 1, 'Spectator should join read-only slot');

// Start should fail before both players are ready
const prematureStart = hostLobby.startMatch('squall-ranked-1');
assert(!prematureStart.ok, 'Match should not start before all players are ready');

hostLobby.setPlayerReady('squall-ranked-1', 'peer_host', true);
const rdy = hostLobby.setPlayerReady('squall-ranked-1', 'peer_guest', true);
assert(rdy.ok && rdy.allReady, 'Both players should now be ready');

const started = hostLobby.startMatch('squall-ranked-1');
assert(started.ok && started.room.status === 'in_match', 'Lobby match should transition to in_match');

// WebRTC Signaling Handshake (Offer -> Answer -> ICE)
const offer = hostLobby.createOfferSignal('peer_guest', 'squall-ranked-1');
assert(offer.type === 'offer' && offer.sdp.includes('Driftspire-WebRTC'), 'Host should create valid WebRTC offer envelope');

const ansRes = guestLobby.acceptOfferAndCreateAnswer(offer);
assert(ansRes.ok && ansRes.answer.type === 'answer', 'Guest should accept offer and return SDP answer');

const applied = hostLobby.applyAnswerSignal(ansRes.answer);
assert(applied.ok && applied.state === 'connected', 'Host should transition signaling state to connected');

const iceRes = hostLobby.addIceCandidate('peer_guest', { candidate: 'candidate:1 1 UDP 2122252543 127.0.0.1 54400 typ host' });
assert(iceRes.ok && iceRes.candidateCount === 1, 'ICE candidate should be recorded');
assert(hostLobby.getSignalingState('peer_guest').state === 'connected', 'Signaling state should report connected');

// ---------------------------------------------------------------------------
// 2. Chronicle Theater (Spectator Replay) & Pulse Telemetry in Both Topologies
// ---------------------------------------------------------------------------
for (const topology of ['hex-isometric', 'square-isometric']) {
  updateSteerConfig({
    gridTopology: topology,
    defaultFaction: 'stone',
    activeScenario: 'mission_1_stone_haven',
  });

  const session = createDriftspireSession({
    scenarioId: 'mission_1_stone_haven',
    aiEnabled: false,
    startingCrystals: 1200,
  });

  assert(session.lobbySystem instanceof MatchmakingLobbySystem, `[${topology}] Session must expose lobbySystem`);
  assert(session.replayTheater instanceof SpectatorReplayTheater, `[${topology}] Session must expose replayTheater`);
  assert(session.telemetry instanceof PulseTelemetryProfiler, `[${topology}] Session must expose telemetry`);

  // Record initial Chronicle Theater keyframe
  const kf0 = session.replayTheater.recordKeyframe('match_open');
  assert(kf0.ok, `[${topology}] Chronicle Theater should record opening keyframe`);

  // Advance simulation via Chronicle Theater playback controls at 2x speed
  session.replayTheater.setPlaybackSpeed(2);
  session.replayTheater.play();
  for (let i = 0; i < 6; i += 1) {
    session.replayTheater.step(0.1);
    session.telemetry.recordFrame(session.world, 16.67, 1.25);
  }
  const kf1 = session.replayTheater.recordKeyframe('mid_match');
  assert(kf1.ok && kf1.keyframe.tick > kf0.keyframe.tick, `[${topology}] Chronicle Theater should advance ticks during playback`);

  // Scrub back to opening keyframe
  const scrubRes = session.replayTheater.seekToTick(kf0.keyframe.tick);
  assert(scrubRes.ok && scrubRes.tick === kf0.keyframe.tick, `[${topology}] Chronicle Theater should scrub cleanly back to opening tick`);

  // Export & reload replay bundle
  const bundleJson = session.replayTheater.exportReplayBundle();
  const loaded = session.replayTheater.loadReplayBundle(bundleJson);
  assert(loaded.ok, `[${topology}] Chronicle Theater replay bundle export/import should succeed`);

  // Verify Pulse Telemetry report
  const report = session.telemetry.getReport();
  assert(
    report.fps > 50 && report.avgTickMs >= 0 && report.entities > 0 && report.totalFrames === 6,
    `[${topology}] Pulse Telemetry must report valid FPS, tick latency, and entity counts (${JSON.stringify(report)})`
  );
}

updateSteerConfig({
  gridTopology: 'hex-isometric',
  defaultFaction: 'stone',
});

if (typeof print === 'function') {
  print('✓ G14 Squall Signaling Lobby, Chronicle Theater & Pulse Telemetry tests passed.');
}
