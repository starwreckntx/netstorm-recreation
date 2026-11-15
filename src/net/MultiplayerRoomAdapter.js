// Online Multiplayer Room Synchronization Adapter — Blueprint §1, §2.3, §8
// Connects LockstepCommandManager to a multi-tab / peer room synchronization bus
// (BroadcastChannel + in-memory room hub + deterministic frame packet exchange +
// JSON match replay export/import) so two peers on the same room code synchronize
// lockstep commands (PLACE_BRIDGE, BUILD_STRUCTURE, MOVE_PRIEST, CAPTURE_PRIEST, CAST_SPELL).

import { steerConfig, updateSteerConfig } from '../config/steerConfig.js';

const IN_MEMORY_ROOM_BUS = new Map();
let nextPeerCounter = 1;

export class MultiplayerRoomAdapter {
  constructor(sessionOrWorld, lockstep = null, options = {}) {
    if (sessionOrWorld && sessionOrWorld.world) {
      this.session = sessionOrWorld;
      this.world = sessionOrWorld.world;
      this.lockstep = lockstep || sessionOrWorld.lockstep || this.world.getResource('lockstep');
    } else {
      this.session = null;
      this.world = sessionOrWorld;
      this.lockstep = lockstep || (this.world ? this.world.getResource('lockstep') : null);
    }

    this.peerId = options.peerId || `peer_${nextPeerCounter++}`;
    this.roomCode = null;
    this.connected = false;
    this.autoBroadcast = options.autoBroadcast !== false;
    this.immediateSync = options.immediateSync !== false;
    this.broadcastChannel = null;

    this.knownPeers = new Set();
    this.pendingRemoteCommands = [];
    this.sentPackets = [];
    this.receivedPackets = [];
    this.appliedCommandKeys = new Set();
    this.lastSyncedChecksum = null;
    this.desyncCount = 0;
    this.syncState = 'standalone';

    if (this.world) {
      this.world.setResource('multiplayerAdapter', this);
      this._bindWorldEvents();
    }

    if (options.roomCode) {
      this.joinRoom(options.roomCode);
    }
  }

  _bindWorldEvents() {
    this.world.on('lockstep:command', (evt) => {
      if (!evt || !evt.command) return;
      const cmdKey = `${evt.command.owner}:${evt.command.seq}:${evt.command.tick}`;
      this.appliedCommandKeys.add(cmdKey);

      if (evt.isRemote) return;
      if (this.connected && this.autoBroadcast) {
        this.broadcastCommand(evt.command);
      }
    });
  }

  /**
   * Joins a multiplayer room by room code, connecting via both the in-memory room bus
   * and native Browser BroadcastChannel (when available).
   */
  joinRoom(roomCode = 'nimbus-room-1') {
    const cleanCode = String(roomCode || 'nimbus-room-1').trim() || 'nimbus-room-1';
    if (this.connected && this.roomCode === cleanCode) {
      return this.getStatus();
    }

    if (this.connected) {
      this.leaveRoom();
    }

    this.roomCode = cleanCode;
    this.connected = true;
    this.syncState = 'synced';

    // 1. Register in in-memory room bus (enables deterministic multi-session sync in JSC & same tab)
    if (!IN_MEMORY_ROOM_BUS.has(cleanCode)) {
      IN_MEMORY_ROOM_BUS.set(cleanCode, new Set());
    }
    const roomSet = IN_MEMORY_ROOM_BUS.get(cleanCode);
    for (const other of roomSet) {
      if (other !== this && other.peerId !== this.peerId) {
        this.knownPeers.add(other.peerId);
        other.knownPeers.add(this.peerId);
      }
    }
    roomSet.add(this);

    // 2. Register native BroadcastChannel for cross-tab browser synchronization
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(`netstorm:room:${cleanCode}`);
        this.broadcastChannel.onmessage = (event) => {
          if (event && event.data) {
            this.receivePacket(event.data);
          }
        };
      } catch (_) {
        this.broadcastChannel = null;
      }
    }

    // Announce presence to room peers
    this._transmitPacket({
      packetType: 'PEER_HELLO',
      roomCode: this.roomCode,
      senderPeerId: this.peerId,
      tick: this.world ? this.world.tickCount : 0,
      checksum: this.lockstep ? this.lockstep.computeStateChecksum() : null,
    });

    if (this.world) {
      this.world.emit('multiplayer:joined', this.getStatus());
    }
    return this.getStatus();
  }

  connect(roomCode = 'nimbus-room-1') {
    return this.joinRoom(roomCode);
  }

  leaveRoom() {
    if (this.roomCode && IN_MEMORY_ROOM_BUS.has(this.roomCode)) {
      const roomSet = IN_MEMORY_ROOM_BUS.get(this.roomCode);
      roomSet.delete(this);
      if (roomSet.size === 0) {
        IN_MEMORY_ROOM_BUS.delete(this.roomCode);
      }
    }
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.close();
      } catch (_) {
        // Ignore close error
      }
      this.broadcastChannel = null;
    }
    this.connected = false;
    this.syncState = 'standalone';
    this.knownPeers.clear();
    return this.getStatus();
  }

  disconnect() {
    return this.leaveRoom();
  }

  _transmitPacket(packet) {
    const serialized = JSON.parse(JSON.stringify(packet));
    this.sentPackets.push(serialized);

    // Deliver to in-memory room peers
    if (this.roomCode && IN_MEMORY_ROOM_BUS.has(this.roomCode)) {
      const roomSet = IN_MEMORY_ROOM_BUS.get(this.roomCode);
      for (const peer of roomSet) {
        if (peer !== this && peer.peerId !== this.peerId) {
          peer.receivePacket(JSON.parse(JSON.stringify(serialized)));
        }
      }
    }

    // Deliver to cross-tab BroadcastChannel peers
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(serialized);
      } catch (_) {
        // Ignore postMessage failure in restricted contexts
      }
    }

    return serialized;
  }

  /**
   * Broadcasts a single lockstep command packet to all peers in the active room.
   */
  broadcastCommand(command) {
    if (!command || !command.type) return null;
    const packet = {
      packetType: 'LOCKSTEP_CMD',
      roomCode: this.roomCode || 'local',
      senderPeerId: this.peerId,
      tick: command.tick ?? (this.world ? this.world.tickCount : 0),
      command: JSON.parse(JSON.stringify(command)),
      checksumAfter: this.lockstep ? this.lockstep.computeStateChecksum() : null,
    };
    return this._transmitPacket(packet);
  }

  /**
   * Creates a deterministic command frame packet for a specific tick (or all commands at `tick`).
   */
  createFramePacket(tick = this.world ? this.world.tickCount : 0) {
    const allCmds = this.lockstep ? this.lockstep.getCommandLog() : [];
    const commandsAtTick = allCmds.filter((c) => c.tick === tick);
    return {
      packetType: 'LOCKSTEP_FRAME',
      roomCode: this.roomCode || 'local',
      senderPeerId: this.peerId,
      tick,
      commands: JSON.parse(JSON.stringify(commandsAtTick)),
      checksum: this.lockstep ? this.lockstep.computeStateChecksum() : null,
    };
  }

  /**
   * Applies a deterministic command frame packet received from a peer.
   */
  applyFramePacket(framePacket) {
    if (!framePacket || !Array.isArray(framePacket.commands)) {
      return { ok: false, reason: 'Invalid frame packet' };
    }
    let appliedCount = 0;
    for (const cmd of framePacket.commands) {
      const cmdKey = `${cmd.owner}:${cmd.seq}:${cmd.tick}`;
      if (this.appliedCommandKeys.has(cmdKey)) continue;
      this.appliedCommandKeys.add(cmdKey);
      if (this.lockstep) {
        this.lockstep.applyRemoteCommand(cmd);
        appliedCount += 1;
      }
    }

    const localChecksum = this.lockstep ? this.lockstep.computeStateChecksum() : null;
    const currentTick = this.world ? this.world.tickCount : 0;
    let checksumMatch = true;
    if (framePacket.checksum && currentTick === framePacket.tick) {
      checksumMatch = localChecksum === framePacket.checksum;
      this.lastSyncedChecksum = localChecksum;
      if (!checksumMatch) {
        this.desyncCount += 1;
        this.syncState = 'desynced';
      } else {
        this.syncState = 'synced';
      }
    }

    return {
      ok: true,
      appliedCount,
      localChecksum,
      remoteChecksum: framePacket.checksum || null,
      checksumMatch,
    };
  }

  /**
   * Handles incoming room packets from BroadcastChannel or in-memory room peers.
   */
  receivePacket(packet) {
    if (!packet || typeof packet !== 'object') {
      return { ok: false, reason: 'Malformed packet' };
    }
    if (packet.senderPeerId === this.peerId) {
      return { ok: false, ignoredSelf: true };
    }
    if (this.roomCode && packet.roomCode && packet.roomCode !== this.roomCode) {
      return { ok: false, reason: 'Room code mismatch' };
    }

    this.receivedPackets.push(JSON.parse(JSON.stringify(packet)));
    if (packet.senderPeerId) {
      this.knownPeers.add(packet.senderPeerId);
    }

    if (packet.packetType === 'PEER_HELLO') {
      this._transmitPacket({
        packetType: 'PEER_ACK',
        roomCode: this.roomCode,
        senderPeerId: this.peerId,
        tick: this.world ? this.world.tickCount : 0,
        checksum: this.lockstep ? this.lockstep.computeStateChecksum() : null,
      });
      return { ok: true, packetType: 'PEER_HELLO' };
    }

    if (packet.packetType === 'PEER_ACK') {
      return { ok: true, packetType: 'PEER_ACK' };
    }

    if (packet.packetType === 'LOCKSTEP_FRAME') {
      return this.applyFramePacket(packet);
    }

    if (packet.packetType === 'LOCKSTEP_CMD' && packet.command) {
      const cmd = packet.command;
      const cmdKey = `${cmd.owner}:${cmd.seq}:${cmd.tick}`;
      if (this.appliedCommandKeys.has(cmdKey)) {
        return { ok: true, duplicate: true };
      }

      const curTick = this.world ? this.world.tickCount : 0;
      if (!this.immediateSync || cmd.tick > curTick) {
        this.pendingRemoteCommands.push({ packet, cmd });
        return { ok: true, queued: true, targetTick: cmd.tick };
      }

      this.appliedCommandKeys.add(cmdKey);
      const res = this.lockstep ? this.lockstep.applyRemoteCommand(cmd) : { ok: false };
      const localChecksum = this.lockstep ? this.lockstep.computeStateChecksum() : null;

      if (packet.checksumAfter && curTick === packet.tick) {
        this.lastSyncedChecksum = localChecksum;
        if (localChecksum === packet.checksumAfter) {
          this.syncState = 'synced';
        } else {
          this.desyncCount += 1;
          this.syncState = 'desynced';
        }
      }

      if (this.world) {
        this.world.emit('multiplayer:command_synced', {
          command: cmd,
          senderPeerId: packet.senderPeerId,
          localChecksum,
          remoteChecksum: packet.checksumAfter,
          syncState: this.syncState,
        });
      }

      return {
        ok: true,
        applied: true,
        result: res.result,
        localChecksum,
        remoteChecksum: packet.checksumAfter,
        checksumMatch: !packet.checksumAfter || localChecksum === packet.checksumAfter,
      };
    }

    return { ok: false, reason: `Unsupported packetType: ${packet.packetType}` };
  }

  /**
   * Flushes any queued remote commands whose tick <= current world.tickCount.
   */
  flushPendingCommands() {
    if (!this.lockstep || this.pendingRemoteCommands.length === 0) return 0;
    const curTick = this.world ? this.world.tickCount : 0;
    let flushed = 0;

    this.pendingRemoteCommands.sort((a, b) => (a.cmd.tick - b.cmd.tick) || (a.cmd.seq - b.cmd.seq));
    const remaining = [];

    for (const item of this.pendingRemoteCommands) {
      const { packet, cmd } = item;
      const cmdKey = `${cmd.owner}:${cmd.seq}:${cmd.tick}`;
      if (this.appliedCommandKeys.has(cmdKey)) continue;

      if (cmd.tick <= curTick) {
        this.appliedCommandKeys.add(cmdKey);
        this.lockstep.applyRemoteCommand(cmd);
        flushed += 1;
        if (packet.checksumAfter && cmd.tick === curTick) {
          const localChecksum = this.lockstep.computeStateChecksum();
          this.lastSyncedChecksum = localChecksum;
          this.syncState = localChecksum === packet.checksumAfter ? 'synced' : 'desynced';
          if (this.syncState === 'desynced') this.desyncCount += 1;
        }
      } else {
        remaining.push(item);
      }
    }

    this.pendingRemoteCommands = remaining;
    return flushed;
  }

  update(_world, _dt) {
    this.flushPendingCommands();
  }

  /**
   * Verifies state checksum synchronization against another MultiplayerRoomAdapter or checksum string.
   */
  verifyPeerSync(otherAdapterOrChecksum) {
    const localChecksum = this.lockstep ? this.lockstep.computeStateChecksum() : null;
    const remoteChecksum = typeof otherAdapterOrChecksum === 'string'
      ? otherAdapterOrChecksum
      : otherAdapterOrChecksum?.lockstep?.computeStateChecksum();
    const match = Boolean(localChecksum && remoteChecksum && localChecksum === remoteChecksum);
    this.lastSyncedChecksum = localChecksum;
    this.syncState = match ? 'synced' : 'desynced';
    if (!match) {
      this.desyncCount += 1;
    }
    return {
      match,
      localChecksum,
      remoteChecksum,
      tick: this.world ? this.world.tickCount : 0,
      syncState: this.syncState,
    };
  }

  /**
   * Exports a deterministic JSON match replay log containing initial configuration,
   * ordered lockstep commands, final tick, and final state checksum.
   */
  exportMatchReplayJSON(metadata = {}) {
    const scenario = this.world ? this.world.getResource('scenario') : null;
    const grid = this.world ? this.world.getResource('grid') : null;
    const commands = this.lockstep ? this.lockstep.getCommandLog() : [];
    const finalChecksum = this.lockstep ? this.lockstep.computeStateChecksum() : null;

    const payload = {
      version: '1.0.0',
      format: 'netstorm_lockstep_replay',
      roomCode: this.roomCode || 'local',
      exportedByPeer: this.peerId,
      scenarioId: scenario ? scenario.id : (steerConfig.activeScenario || 'mission_1_sun_sanctuary'),
      gridTopology: grid ? grid.topology : steerConfig.gridTopology,
      steer: JSON.parse(JSON.stringify(steerConfig)),
      finalTick: this.world ? this.world.tickCount : 0,
      finalChecksum,
      commands: JSON.parse(JSON.stringify(commands)),
      metadata,
    };
    return JSON.stringify(payload);
  }

  /**
   * Imports a deterministic JSON match replay log and executes all recorded commands
   * across their exact simulation ticks on `targetSession` (or `this.session`).
   */
  importMatchReplayJSON(jsonString, options = {}) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      throw new Error('Match replay JSON string must be non-empty');
    }
    let parsed = null;
    try {
      parsed = JSON.parse(jsonString);
    } catch (err) {
      throw new Error(`Failed to parse match replay JSON: ${err.message}`);
    }
    if (!parsed || !Array.isArray(parsed.commands)) {
      throw new Error('Invalid match replay schema: missing commands array');
    }

    const targetWorld = options.world || (options.session ? options.session.world : this.world);
    const targetLockstep = options.lockstep || (options.session ? options.session.lockstep : this.lockstep);
    const dt = Number(options.tickDt) || 0.25;

    if (!targetWorld || !targetLockstep) {
      throw new Error('MultiplayerRoomAdapter.importMatchReplayJSON requires an active world and lockstep instance');
    }

    if (parsed.gridTopology) {
      updateSteerConfig({ gridTopology: parsed.gridTopology });
    }

    const sortedCmds = parsed.commands
      .slice()
      .sort((a, b) => (a.tick - b.tick) || (a.seq - b.seq));
    const finalTick = Math.max(
      Number(parsed.finalTick) || 0,
      sortedCmds.length > 0 ? sortedCmds[sortedCmds.length - 1].tick : 0
    );

    let cmdIdx = 0;
    let appliedCommands = 0;

    while (targetWorld.tickCount < finalTick) {
      while (cmdIdx < sortedCmds.length && sortedCmds[cmdIdx].tick <= targetWorld.tickCount) {
        const c = sortedCmds[cmdIdx++];
        targetLockstep.applyRemoteCommand(c);
        appliedCommands += 1;
      }
      targetWorld.tick(dt);
    }

    while (cmdIdx < sortedCmds.length) {
      const c = sortedCmds[cmdIdx++];
      targetLockstep.applyRemoteCommand(c);
      appliedCommands += 1;
    }

    const checksum = targetLockstep.computeStateChecksum();
    const checksumMatch = parsed.finalChecksum ? checksum === parsed.finalChecksum : true;
    this.lastSyncedChecksum = checksum;
    this.syncState = checksumMatch ? 'synced' : 'desynced';

    return {
      ok: true,
      appliedCommands,
      finalTick: targetWorld.tickCount,
      checksum,
      expectedChecksum: parsed.finalChecksum || null,
      checksumMatch,
    };
  }

  getStatus() {
    return {
      connected: this.connected,
      roomCode: this.roomCode,
      peerId: this.peerId,
      peerCount: this.knownPeers.size + (this.connected ? 1 : 0),
      knownPeers: Array.from(this.knownPeers),
      packetsSent: this.sentPackets.length,
      packetsReceived: this.receivedPackets.length,
      pendingCommands: this.pendingRemoteCommands.length,
      lastSyncedChecksum: this.lastSyncedChecksum || (this.lockstep ? this.lockstep.computeStateChecksum() : null),
      desyncCount: this.desyncCount,
      syncState: this.syncState,
    };
  }
}
