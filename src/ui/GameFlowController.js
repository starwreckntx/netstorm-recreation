// Title Screen, Interactive Squall Atlas Overworld & Victory/Defeat Modal Controller — Gate P15
// Headless-safe UI state machine governing Driftspire's entry flow (`title` -> `atlas` -> `playing` -> `victory` | `defeat`),
// Squall Atlas mission/relic/knowledge loadout picker, decluttered collapsible HUD drawers,
// and end-of-match telemetry & campaign progression summaries.

import { steerConfig, updateSteerConfig } from '../config/steerConfig.js';
import { FACTIONS } from '../ecs/components.js';
import { getScenarioSpec, evaluateScenarioObjectives } from '../world/CampaignScenarios.js';
import { getAetherShards } from '../systems/ResourceGatheringSystem.js';

export const FLOW_SCREENS = ['title', 'atlas', 'playing', 'victory', 'defeat'];

export const DEFAULT_HUD_DRAWERS = {
  tutorial: true,
  bridgeQueue: true,
  buildCommand: true,
  techPanel: false,
  radar: true,
  steer: false,
};

export class GameFlowController {
  constructor(session, options = {}) {
    this.session = session;
    this.campaignMap = session ? session.campaignMap : (options.campaignMap || null);
    this.onDeployMission = typeof options.onDeployMission === 'function' ? options.onDeployMission : null;
    this.screen = options.initialScreen
      || (steerConfig.showTitleOnBoot !== false ? 'title' : 'playing');
    this.selectedScenarioId = (session && session.scenarioSpec && session.scenarioSpec.id)
      || steerConfig.activeScenario
      || 'mission_1_stone_haven';
    this.selectedFaction = steerConfig.defaultFaction || 'stone';
    this.skirmishMode = Boolean(options.skirmishMode);
    this.drawers = {
      ...DEFAULT_HUD_DRAWERS,
      ...(options.drawers || {}),
    };
    this.lastMatchSummary = null;
    this.lastCampaignReward = null;
    this._listeners = [];

    if (session) {
      this.attachSession(session);
    }
  }

  attachSession(session, options = {}) {
    this.session = session;
    if (session && session.campaignMap) {
      this.campaignMap = session.campaignMap;
    }
    if (session && session.scenarioSpec && !options.preserveSelection) {
      this.selectedScenarioId = session.scenarioSpec.id;
    }
    if (session && session.world) {
      session.world.setResource('gameFlow', this);
      this._bindWorldEvents(session.world);
    }
    return this;
  }

  onChange(listener) {
    if (typeof listener === 'function') {
      this._listeners.push(listener);
    }
    return () => {
      this._listeners = this._listeners.filter((fn) => fn !== listener);
    };
  }

  _emitChange(eventType, detail = {}) {
    const payload = {
      eventType,
      screen: this.screen,
      selectedScenarioId: this.selectedScenarioId,
      selectedFaction: this.selectedFaction,
      drawers: { ...this.drawers },
      lastMatchSummary: this.lastMatchSummary,
      ...detail,
    };
    for (const fn of this._listeners) {
      fn(payload);
    }
    if (this.session && this.session.world) {
      this.session.world.emit('gameflow:changed', payload);
    }
  }

  _bindWorldEvents(world) {
    if (world._p15GameFlowBound) return;
    world._p15GameFlowBound = true;

    world.on('warden:bound', (payload) => {
      if (!payload) return;
      const matchResult = world.getResource('matchResult');
      if (matchResult && matchResult.status === 'defeat') {
        this.recordMatchOutcome('defeat', payload);
        return;
      }
      if (payload.boundOwner === 'player' && payload.victorOwner !== 'player') {
        this.recordMatchOutcome('defeat', payload);
        return;
      }
      if (payload.victorOwner === 'player') {
        const scenario = world.getResource('scenario');
        const scenarioId = scenario ? scenario.id : this.selectedScenarioId;
        const obj = evaluateScenarioObjectives(world, scenarioId);
        if (obj.status === 'victory' || (matchResult && matchResult.status === 'victory')) {
          this.recordMatchOutcome('victory', {
            ...payload,
            bindingsCount: obj.playerBindings || payload.bindingsCount || 1,
          });
        }
      }
    });
  }

  isModalOpen() {
    return this.screen !== 'playing';
  }

  isSimulationPaused() {
    return this.screen === 'title' || this.screen === 'atlas';
  }

  openTitleScreen() {
    this.screen = 'title';
    this._emitChange('screen:title');
    return { ok: true, screen: this.screen };
  }

  openSquallAtlas() {
    this.screen = 'atlas';
    this._emitChange('screen:atlas');
    return { ok: true, screen: this.screen, atlas: this.getAtlasViewModel() };
  }

  resumePlaying() {
    this.screen = 'playing';
    this._emitChange('screen:playing');
    return { ok: true, screen: this.screen };
  }

  selectFaction(factionId) {
    if (!FACTIONS[factionId]) {
      return { ok: false, reason: `Unknown Aspect faction "${factionId}"` };
    }
    this.selectedFaction = factionId;
    updateSteerConfig({ defaultFaction: factionId });
    this._emitChange('faction:selected', { faction: factionId });
    return { ok: true, faction: factionId };
  }

  selectMission(scenarioOrRegionId, options = {}) {
    const enforceLock = options.enforceLock !== undefined ? Boolean(options.enforceLock) : !this.skirmishMode;
    let scenarioId = scenarioOrRegionId;

    if (this.campaignMap) {
      const reg = this.campaignMap._findRegion(scenarioOrRegionId);
      if (reg) {
        scenarioId = reg.scenarioId;
        if (enforceLock && !this.campaignMap.isRegionUnlocked(reg.regionId)) {
          return {
            ok: false,
            reason: `Region "${reg.name}" is locked until prerequisite mission is completed`,
            regionId: reg.regionId,
            scenarioId: reg.scenarioId,
          };
        }
      } else if (enforceLock) {
        return {
          ok: false,
          reason: `Unknown Squall Atlas region or scenario "${scenarioOrRegionId}"`,
        };
      }
    }

    const spec = getScenarioSpec(scenarioId);
    if (!spec || (spec.id !== scenarioId && scenarioId !== 'mission_1_stone_haven')) {
      return { ok: false, reason: `Unknown scenario "${scenarioId}"` };
    }

    this.selectedScenarioId = spec.id;
    if (options.autoRecommendFaction && spec.recommendedFaction && FACTIONS[spec.recommendedFaction]) {
      this.selectedFaction = spec.recommendedFaction;
      updateSteerConfig({ defaultFaction: this.selectedFaction });
    }
    this._emitChange('mission:selected', { scenarioId: spec.id });
    return { ok: true, scenarioId: spec.id, scenario: spec };
  }

  toggleRelicLoadout(relicId) {
    if (!this.campaignMap) {
      return { ok: false, reason: 'No CampaignWorldMap attached' };
    }
    const res = this.campaignMap.toggleRelic(relicId);
    if (res.ok) {
      this._emitChange('relics:changed', {
        equippedRelics: res.equippedRelics,
        activeBonuses: this.campaignMap.computeActiveBonuses(),
      });
    }
    return res;
  }

  setRelicLoadout(relicIds) {
    if (!this.campaignMap) {
      return { ok: false, reason: 'No CampaignWorldMap attached' };
    }
    const res = this.campaignMap.setRelicLoadout(relicIds);
    if (res.ok) {
      this._emitChange('relics:changed', {
        equippedRelics: res.equippedRelics,
        activeBonuses: this.campaignMap.computeActiveBonuses(),
      });
    }
    return res;
  }

  unlockKnowledge(nodeId) {
    if (!this.campaignMap) {
      return { ok: false, reason: 'No CampaignWorldMap attached' };
    }
    const res = this.campaignMap.unlockKnowledgeNode(nodeId);
    if (res.ok) {
      this._emitChange('knowledge:unlocked', {
        nodeId,
        knowledgePoints: this.campaignMap.knowledgePoints,
        activeBonuses: this.campaignMap.computeActiveBonuses(),
      });
    }
    return res;
  }

  /**
   * Deploys into the selected mission (validating campaign lock unless `skirmish: true`),
   * applies cross-mission Relic + Knowledge bonuses, and enters `playing` state.
   */
  launchMission(scenarioId = this.selectedScenarioId, options = {}) {
    const isSkirmish = options.skirmish !== undefined ? Boolean(options.skirmish) : this.skirmishMode;
    const sel = this.selectMission(scenarioId, { enforceLock: !isSkirmish });
    if (!sel.ok) {
      return sel;
    }

    const faction = options.faction || this.selectedFaction || steerConfig.defaultFaction || 'stone';
    if (!FACTIONS[faction]) {
      return { ok: false, reason: `Unknown Aspect faction "${faction}"` };
    }
    this.selectedFaction = faction;
    this.lastMatchSummary = null;
    this.lastCampaignReward = null;

    updateSteerConfig({
      activeScenario: sel.scenarioId,
      defaultFaction: faction,
    });

    const applyBonuses = options.applyCampaignBonuses !== undefined
      ? Boolean(options.applyCampaignBonuses)
      : !isSkirmish;

    let deployedSession = this.session;
    if (this.onDeployMission) {
      deployedSession = this.onDeployMission(sel.scenarioId, {
        faction,
        applyCampaignBonuses: applyBonuses,
        campaignMap: this.campaignMap,
        skirmish: isSkirmish,
      }) || this.session;
    } else if (this.session && this.session.world && applyBonuses && this.campaignMap) {
      this.campaignMap.applyBonusesToWorld(this.session.world, 'player');
      if (this.session.energySystem) {
        this.session.energySystem.update(this.session.world);
      }
    }

    this.screen = 'playing';
    this._emitChange('mission:launched', {
      scenarioId: sel.scenarioId,
      faction,
      applyCampaignBonuses: applyBonuses,
    });

    return {
      ok: true,
      screen: this.screen,
      scenarioId: sel.scenarioId,
      faction,
      session: deployedSession,
      appliedBonuses: applyBonuses && this.campaignMap ? this.campaignMap.computeActiveBonuses() : null,
    };
  }

  startQuickSkirmish(scenarioId = this.selectedScenarioId, faction = this.selectedFaction) {
    return this.launchMission(scenarioId, {
      faction,
      skirmish: true,
      applyCampaignBonuses: false,
    });
  }

  toggleDrawer(drawerId, forceOpen = undefined) {
    if (!(drawerId in this.drawers)) {
      return { ok: false, reason: `Unknown HUD drawer "${drawerId}"` };
    }
    const nextVal = forceOpen !== undefined ? Boolean(forceOpen) : !this.drawers[drawerId];
    this.drawers[drawerId] = nextVal;
    this._emitChange('drawer:toggled', { drawerId, open: nextVal });
    return { ok: true, drawerId, open: nextVal, drawers: { ...this.drawers } };
  }

  collapseSecondaryDrawers() {
    this.drawers.tutorial = false;
    this.drawers.techPanel = false;
    this.drawers.steer = false;
    this._emitChange('drawer:decluttered');
    return { ok: true, drawers: { ...this.drawers } };
  }

  getHudState() {
    return {
      screen: this.screen,
      isModalOpen: this.isModalOpen(),
      drawers: { ...this.drawers },
      selectedScenarioId: this.selectedScenarioId,
      selectedFaction: this.selectedFaction,
    };
  }

  getAtlasViewModel() {
    const regions = this.campaignMap ? this.campaignMap.listRegions() : [];
    const relics = this.campaignMap ? this.campaignMap.listRelics() : [];
    const knowledge = this.campaignMap ? this.campaignMap.listKnowledgeNodes() : [];
    const rank = this.campaignMap ? this.campaignMap.getWardenRank() : { id: 'initiate', name: 'Initiate', minXp: 0 };
    const bonuses = this.campaignMap ? this.campaignMap.computeActiveBonuses() : null;
    const selectedSpec = getScenarioSpec(this.selectedScenarioId);

    return {
      wardenRank: rank,
      wardenXp: this.campaignMap ? this.campaignMap.wardenXp : 0,
      knowledgePoints: this.campaignMap ? this.campaignMap.knowledgePoints : 0,
      equippedRelics: this.campaignMap ? this.campaignMap.equippedRelics.slice() : [],
      activeBonuses: bonuses,
      selectedScenarioId: this.selectedScenarioId,
      selectedScenario: selectedSpec,
      selectedFaction: this.selectedFaction,
      regions: regions.map((r) => ({
        ...r,
        selected: r.scenarioId === this.selectedScenarioId,
        scenario: getScenarioSpec(r.scenarioId),
      })),
      relics,
      knowledge,
    };
  }

  recordMatchOutcome(outcome = 'victory', details = {}) {
    if (outcome !== 'victory' && outcome !== 'defeat') {
      return { ok: false, reason: `Invalid match outcome "${outcome}"` };
    }
    // Avoid overwriting an already finalized match summary in the same match
    if (this.lastMatchSummary && this.lastMatchSummary.outcome === outcome) {
      return { ok: true, summary: this.lastMatchSummary };
    }

    const world = this.session ? this.session.world : null;
    const scenario = (world && world.getResource('scenario')) || getScenarioSpec(this.selectedScenarioId);
    const econ = world ? world.getResource('economy') : null;
    const playerEcon = econ && econ.player ? econ.player : { crystals: 0, totalCollected: 0, totalSpent: 0 };
    const prog = world ? world.getResource('progression') : null;

    let playerBridges = 0;
    let playerStructures = 0;
    if (world) {
      playerBridges = world.query(['BridgeTile']).filter(
        (id) => world.getComponent(id, 'BridgeTile').owner === 'player'
      ).length;
      playerStructures = world.query(['Structure']).filter(
        (id) => world.getComponent(id, 'Structure').owner === 'player'
      ).length;
    }

    let rewardInfo = this.lastCampaignReward;
    if (outcome === 'victory' && this.campaignMap && !rewardInfo) {
      const reg = this.campaignMap._findRegion(scenario.id);
      if (reg) {
        rewardInfo = this.campaignMap.recordMissionVictory(scenario.id, {
          bindings: details.bindingsCount || 1,
        });
        this.lastCampaignReward = rewardInfo;
      }
    }

    const nextRegion = this.campaignMap ? this.campaignMap.getNextCampaignRegion(scenario.id) : null;
    const nextScenarioId = nextRegion && this.campaignMap.isRegionUnlocked(nextRegion.regionId)
      ? nextRegion.scenarioId
      : null;

    const summary = {
      outcome,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      durationSeconds: world ? Number(world.elapsedTime.toFixed(1)) : 0,
      ticksElapsed: world ? world.tickCount : 0,
      endingShards: world ? getAetherShards(world, 'player') : Math.floor(playerEcon.crystals || 0),
      shardsCollected: Math.round(playerEcon.totalCollected || 0),
      shardsSpent: Math.round(playerEcon.totalSpent || 0),
      bridgesBuilt: playerBridges,
      structuresStanding: playerStructures,
      bindingsCompleted: details.bindingsCount
        ?? (prog && prog.player ? prog.player.bindings : (outcome === 'victory' ? 1 : 0)),
      xpGain: outcome === 'victory' && rewardInfo && rewardInfo.ok ? rewardInfo.xpGain : 0,
      kpGain: outcome === 'victory' && rewardInfo && rewardInfo.ok ? rewardInfo.kpGain : 0,
      awardedRelic: outcome === 'victory' && rewardInfo && rewardInfo.ok ? rewardInfo.awardedRelic : null,
      newlyUnlockedRegions: outcome === 'victory' && rewardInfo && rewardInfo.ok ? rewardInfo.newlyUnlocked : [],
      wardenRank: this.campaignMap ? this.campaignMap.getWardenRank() : { id: 'initiate', name: 'Initiate' },
      nextScenarioId,
      victorOwner: details.victorOwner || (outcome === 'victory' ? 'player' : 'enemy'),
    };

    this.lastMatchSummary = summary;
    this.screen = outcome;
    if (world) {
      world.emit('gameflow:match_ended', summary);
    }
    this._emitChange(`match:${outcome}`, { summary });
    return { ok: true, summary };
  }

  getMatchSummary() {
    return this.lastMatchSummary;
  }

  retryMission() {
    return this.launchMission(this.selectedScenarioId, {
      faction: this.selectedFaction,
    });
  }

  advanceToNextMission() {
    const nextId = this.lastMatchSummary && this.lastMatchSummary.nextScenarioId;
    if (!nextId) {
      return { ok: false, reason: 'No unlocked downstream campaign mission available' };
    }
    return this.launchMission(nextId, {
      faction: this.selectedFaction,
    });
  }

  returnToAtlas() {
    if (this.lastMatchSummary && this.lastMatchSummary.nextScenarioId) {
      this.selectedScenarioId = this.lastMatchSummary.nextScenarioId;
    }
    return this.openSquallAtlas();
  }
}
