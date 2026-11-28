// Squall Atlas — Persistent Campaign World Map, Knowledge Tree & Cross-Mission Relics — Gate G13 & P15
// Tracks mission unlocks, Warden Rank progression (Initiate -> Bridgewright -> Squallkeeper -> Arch-Warden),
// cross-mission Driftspire Relics, Aspect Knowledge Tree unlocks, and persistent JSON/localStorage saves.

import { addAetherShards } from '../systems/ResourceGatheringSystem.js';

export const WARDEN_RANKS = [
  { id: 'initiate', name: 'Initiate', minXp: 0 },
  { id: 'bridgewright', name: 'Bridgewright', minXp: 100 },
  { id: 'squallkeeper', name: 'Squallkeeper', minXp: 250 },
  { id: 'arch_warden', name: 'Arch-Warden', minXp: 450 },
];

export const RELIC_CATALOG = {
  basalt_heartstone: {
    id: 'basalt_heartstone',
    name: 'Basalt Heartstone',
    aspect: 'stone',
    description: '+120 starting Aether Shards and +30 bonus HP on starting player structures.',
    startingShardsBonus: 120,
    structureHpBonus: 30,
  },
  kestrel_compass: {
    id: 'kestrel_compass',
    name: 'Kestrel Compass',
    aspect: 'wind',
    description: '+0.45 speed on player Haulers and Aerial Siege Units.',
    unitSpeedBonus: 0.45,
  },
  frostlens_prism: {
    id: 'frostlens_prism',
    name: 'Frostlens Prism',
    aspect: 'rain',
    description: '+1 Aether Generator power radius across island and bridge networks.',
    generatorRadiusBonus: 1,
  },
  fulcrum_coil: {
    id: 'fulcrum_coil',
    name: 'Fulcrum Coil',
    aspect: 'thunder',
    description: '20% faster Aspect Spell recharge cooldown.',
    spellCooldownMultiplier: 0.8,
  },
};

export const KNOWLEDGE_TREE = {
  masonry_spans: {
    id: 'masonry_spans',
    name: 'Masonry Spans',
    cost: 1,
    prerequisite: null,
    description: 'Starting bridges stabilize faster and player structures gain +20 HP.',
    structureHpBonus: 20,
  },
  aether_conduits: {
    id: 'aether_conduits',
    name: 'Aether Conduits',
    cost: 1,
    prerequisite: 'masonry_spans',
    description: '+100 starting Aether Shards in every campaign deployment.',
    startingShardsBonus: 100,
  },
  sky_harbors: {
    id: 'sky_harbors',
    name: 'Sky Harbors',
    cost: 2,
    prerequisite: 'masonry_spans',
    description: 'Unlocks Kestrel Compass mastery (+0.3 unit speed across islands and the Squall).',
    unitSpeedBonus: 0.3,
  },
  squall_mastery: {
    id: 'squall_mastery',
    name: 'Squall Mastery',
    cost: 2,
    prerequisite: 'aether_conduits',
    description: '+1 Generator radius and -10% Aspect Spell cooldown.',
    generatorRadiusBonus: 1,
    spellCooldownMultiplier: 0.9,
  },
};

export const CAMPAIGN_REGIONS = [
  {
    regionId: 'region_stone_haven',
    scenarioId: 'mission_1_stone_haven',
    name: 'Stone Haven Reach',
    act: 1,
    aspect: 'stone',
    prerequisiteRegionId: null,
    rewardXp: 120,
    rewardKnowledgePoints: 2,
    rewardRelicId: 'basalt_heartstone',
    mapCoords: { x: 0.16, y: 0.72 },
  },
  {
    regionId: 'region_tempest_crossing',
    scenarioId: 'mission_2_tempest_crossing',
    name: 'Tempest Crossing',
    act: 1,
    aspect: 'wind',
    prerequisiteRegionId: 'region_stone_haven',
    rewardXp: 160,
    rewardKnowledgePoints: 2,
    rewardRelicId: 'kestrel_compass',
    mapCoords: { x: 0.38, y: 0.48 },
  },
  {
    regionId: 'region_four_aspects',
    scenarioId: 'mission_3_four_aspects',
    name: 'Crown of the Four Aspects',
    act: 1,
    aspect: 'thunder',
    prerequisiteRegionId: 'region_tempest_crossing',
    rewardXp: 220,
    rewardKnowledgePoints: 3,
    rewardRelicId: 'fulcrum_coil',
    mapCoords: { x: 0.56, y: 0.28 },
  },
];

const DEFAULT_STORAGE_KEY = 'driftspire_squall_atlas_v1';

export class CampaignWorldMap {
  constructor(options = {}) {
    this.storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
    this.autoSave = options.autoSave !== false;
    this.reset();
    if (options.loadSaved) {
      this.loadFromStorage();
    }
  }

  reset() {
    this.wardenXp = 0;
    this.knowledgePoints = 1; // 1 starter Knowledge Point so players can explore the tree immediately
    this.completedRegions = [];
    this.unlockedRegions = ['region_stone_haven'];
    this.ownedRelics = [];
    this.equippedRelics = [];
    this.unlockedKnowledge = [];
    this.missionHistory = [];
  }

  getWardenRank() {
    let rank = WARDEN_RANKS[0];
    for (const tier of WARDEN_RANKS) {
      if (this.wardenXp >= tier.minXp) {
        rank = tier;
      }
    }
    return rank;
  }

  _getAllRegionDefs() {
    return CAMPAIGN_REGIONS;
  }

  _getAllRelicDefs() {
    return RELIC_CATALOG;
  }

  _getRelicDef(relicId) {
    const all = this._getAllRelicDefs();
    return all[relicId] || null;
  }

  listRegions() {
    return this._getAllRegionDefs().map((r) => ({
      ...r,
      unlocked: this.unlockedRegions.includes(r.regionId),
      completed: this.completedRegions.includes(r.regionId),
    }));
  }

  listRelics() {
    return Object.values(this._getAllRelicDefs()).map((rel) => ({
      ...rel,
      owned: this.ownedRelics.includes(rel.id),
      equipped: this.equippedRelics.includes(rel.id),
    }));
  }

  listKnowledgeNodes() {
    return Object.values(KNOWLEDGE_TREE).map((node) => {
      const unlocked = this.unlockedKnowledge.includes(node.id);
      const prereqMet = !node.prerequisite || this.unlockedKnowledge.includes(node.prerequisite);
      return {
        ...node,
        unlocked,
        prereqMet,
        canUnlock: !unlocked && prereqMet && this.knowledgePoints >= node.cost,
      };
    });
  }

  isRegionUnlocked(regionIdOrScenarioId) {
    const region = this._findRegion(regionIdOrScenarioId);
    if (!region) return false;
    return this.unlockedRegions.includes(region.regionId);
  }

  _findRegion(regionIdOrScenarioId) {
    return (
      this._getAllRegionDefs().find(
        (r) => r.regionId === regionIdOrScenarioId || r.scenarioId === regionIdOrScenarioId
      ) || null
    );
  }

  getNextCampaignRegion(currentScenarioOrRegionId) {
    const cur = this._findRegion(currentScenarioOrRegionId);
    if (!cur) return null;
    return (
      this._getAllRegionDefs().find((r) => r.prerequisiteRegionId === cur.regionId) || null
    );
  }

  /**
   * Records a campaign mission victory, awarding XP, Knowledge Points, Relics,
   * and unlocking downstream Squall Atlas regions.
   */
  recordMissionVictory(regionIdOrScenarioId, metrics = {}) {
    const region = this._findRegion(regionIdOrScenarioId);
    if (!region) {
      return { ok: false, reason: `Unknown Squall Atlas region "${regionIdOrScenarioId}"` };
    }

    const firstClear = !this.completedRegions.includes(region.regionId);
    if (firstClear) {
      this.completedRegions.push(region.regionId);
    }

    const xpGain = firstClear ? region.rewardXp : Math.round(region.rewardXp * 0.4);
    const kpGain = firstClear ? region.rewardKnowledgePoints : 1;
    this.wardenXp += xpGain;
    this.knowledgePoints += kpGain;

    let awardedRelic = null;
    const relicDef = region.rewardRelicId ? this._getRelicDef(region.rewardRelicId) : null;
    if (relicDef) {
      if (!this.ownedRelics.includes(region.rewardRelicId)) {
        this.ownedRelics.push(region.rewardRelicId);
        awardedRelic = relicDef;
        if (this.equippedRelics.length < 2) {
          this.equippedRelics.push(region.rewardRelicId);
        }
      }
    }

    // Unlock any downstream regions whose prerequisite is now completed
    const newlyUnlocked = [];
    for (const candidate of this._getAllRegionDefs()) {
      if (
        candidate.prerequisiteRegionId === region.regionId &&
        !this.unlockedRegions.includes(candidate.regionId)
      ) {
        this.unlockedRegions.push(candidate.regionId);
        newlyUnlocked.push(candidate.regionId);
      }
    }

    this.missionHistory.push({
      regionId: region.regionId,
      scenarioId: region.scenarioId,
      completedAt: Date.now(),
      firstClear,
      xpGain,
      kpGain,
      bindings: Number(metrics.bindings || 1),
    });

    if (this.autoSave) {
      this.saveToStorage();
    }

    return {
      ok: true,
      regionId: region.regionId,
      firstClear,
      xpGain,
      kpGain,
      awardedRelic,
      newlyUnlocked,
      rank: this.getWardenRank(),
    };
  }

  grantRelic(relicId, autoEquip = true) {
    const relicDef = this._getRelicDef(relicId);
    if (!relicDef) {
      return { ok: false, reason: `Unknown relic "${relicId}"` };
    }
    if (!this.ownedRelics.includes(relicId)) {
      this.ownedRelics.push(relicId);
    }
    if (autoEquip && !this.equippedRelics.includes(relicId) && this.equippedRelics.length < 2) {
      this.equippedRelics.push(relicId);
    }
    if (this.autoSave) this.saveToStorage();
    return { ok: true, relic: relicDef };
  }

  equipRelic(relicId) {
    if (!this.ownedRelics.includes(relicId)) {
      return { ok: false, reason: `Relic "${relicId}" is not owned` };
    }
    if (this.equippedRelics.includes(relicId)) {
      return { ok: true, equippedRelics: this.equippedRelics.slice() };
    }
    if (this.equippedRelics.length >= 2) {
      this.equippedRelics.shift();
    }
    this.equippedRelics.push(relicId);
    if (this.autoSave) this.saveToStorage();
    return { ok: true, equippedRelics: this.equippedRelics.slice() };
  }

  unequipRelic(relicId) {
    const idx = this.equippedRelics.indexOf(relicId);
    if (idx === -1) {
      return {
        ok: false,
        reason: `Relic "${relicId}" is not currently equipped`,
        equippedRelics: this.equippedRelics.slice(),
      };
    }
    this.equippedRelics.splice(idx, 1);
    if (this.autoSave) this.saveToStorage();
    return { ok: true, equippedRelics: this.equippedRelics.slice() };
  }

  toggleRelic(relicId) {
    if (this.equippedRelics.includes(relicId)) {
      return this.unequipRelic(relicId);
    }
    return this.equipRelic(relicId);
  }

  setRelicLoadout(relicIds = []) {
    if (!Array.isArray(relicIds)) {
      return { ok: false, reason: 'Relic loadout must be an array of relic IDs' };
    }
    const deduped = [];
    for (const rid of relicIds) {
      if (!this.ownedRelics.includes(rid)) {
        return { ok: false, reason: `Relic "${rid}" is not owned` };
      }
      if (!deduped.includes(rid)) {
        deduped.push(rid);
      }
    }
    if (deduped.length > 2) {
      return { ok: false, reason: 'At most 2 Relics can be equipped simultaneously' };
    }
    this.equippedRelics = deduped;
    if (this.autoSave) this.saveToStorage();
    return { ok: true, equippedRelics: this.equippedRelics.slice() };
  }

  unlockKnowledgeNode(nodeId) {
    const node = KNOWLEDGE_TREE[nodeId];
    if (!node) {
      return { ok: false, reason: `Unknown knowledge node "${nodeId}"` };
    }
    if (this.unlockedKnowledge.includes(nodeId)) {
      return { ok: true, alreadyUnlocked: true, node };
    }
    if (node.prerequisite && !this.unlockedKnowledge.includes(node.prerequisite)) {
      return {
        ok: false,
        reason: `Requires prerequisite knowledge "${node.prerequisite}"`,
      };
    }
    if (this.knowledgePoints < node.cost) {
      return {
        ok: false,
        reason: `Insufficient Knowledge Points (requires ${node.cost}, have ${this.knowledgePoints})`,
      };
    }

    this.knowledgePoints -= node.cost;
    this.unlockedKnowledge.push(nodeId);
    if (this.autoSave) this.saveToStorage();
    return { ok: true, node, remainingPoints: this.knowledgePoints };
  }

  /**
   * Aggregates active cross-mission bonuses from equipped Relics & Knowledge Tree unlocks.
   */
  computeActiveBonuses() {
    let startingShardsBonus = 0;
    let structureHpBonus = 0;
    let unitSpeedBonus = 0;
    let generatorRadiusBonus = 0;
    let spellCooldownMultiplier = 1.0;

    for (const rid of this.equippedRelics) {
      const relic = this._getRelicDef(rid);
      if (!relic) continue;
      startingShardsBonus += relic.startingShardsBonus || 0;
      structureHpBonus += relic.structureHpBonus || 0;
      unitSpeedBonus += relic.unitSpeedBonus || 0;
      generatorRadiusBonus += relic.generatorRadiusBonus || 0;
      if (relic.spellCooldownMultiplier) {
        spellCooldownMultiplier *= relic.spellCooldownMultiplier;
      }
    }

    for (const kid of this.unlockedKnowledge) {
      const node = KNOWLEDGE_TREE[kid];
      if (!node) continue;
      startingShardsBonus += node.startingShardsBonus || 0;
      structureHpBonus += node.structureHpBonus || 0;
      unitSpeedBonus += node.unitSpeedBonus || 0;
      generatorRadiusBonus += node.generatorRadiusBonus || 0;
      if (node.spellCooldownMultiplier) {
        spellCooldownMultiplier *= node.spellCooldownMultiplier;
      }
    }

    return {
      startingShardsBonus,
      structureHpBonus,
      unitSpeedBonus: Number(unitSpeedBonus.toFixed(2)),
      generatorRadiusBonus,
      spellCooldownMultiplier: Number(spellCooldownMultiplier.toFixed(3)),
    };
  }

  /**
   * Applies active cross-mission Relic and Knowledge Tree bonuses to a live ECS World.
   */
  applyBonusesToWorld(world, owner = 'player') {
    const bonuses = this.computeActiveBonuses();

    if (bonuses.startingShardsBonus > 0) {
      addAetherShards(world, owner, bonuses.startingShardsBonus);
    }

    if (bonuses.structureHpBonus > 0) {
      for (const sid of world.query(['Structure', 'Health'])) {
        const st = world.getComponent(sid, 'Structure');
        if (st.owner !== owner) continue;
        const hp = world.getComponent(sid, 'Health');
        hp.maxHp += bonuses.structureHpBonus;
        hp.hp += bonuses.structureHpBonus;
      }
    }

    if (bonuses.generatorRadiusBonus > 0) {
      for (const gid of world.query(['EnergySource'])) {
        const src = world.getComponent(gid, 'EnergySource');
        if (src.owner !== owner) continue;
        src.radius += bonuses.generatorRadiusBonus;
      }
    }

    if (bonuses.unitSpeedBonus > 0) {
      for (const uid of world.query(['Movement'])) {
        const rg = world.getComponent(uid, 'ResourceGatherer');
        const wd = world.getComponent(uid, 'Warden');
        const uOwner = rg ? rg.owner : (wd ? wd.owner : null);
        if (uOwner !== owner) continue;
        const mov = world.getComponent(uid, 'Movement');
        mov.speed = Number((mov.speed + bonuses.unitSpeedBonus).toFixed(2));
      }
      for (const aid of world.query(['AerialUnit'])) {
        const au = world.getComponent(aid, 'AerialUnit');
        if (!au || au.owner !== owner) continue;
        au.speed = Number((au.speed + bonuses.unitSpeedBonus).toFixed(2));
        au.baseSpeed = Number(((au.baseSpeed || au.speed) + bonuses.unitSpeedBonus).toFixed(2));
      }
    }

    world.setResource('campaignBonuses', bonuses);
    return bonuses;
  }

  serialize() {
    return {
      version: '1.0.0',
      wardenXp: this.wardenXp,
      knowledgePoints: this.knowledgePoints,
      completedRegions: this.completedRegions.slice(),
      unlockedRegions: this.unlockedRegions.slice(),
      ownedRelics: this.ownedRelics.slice(),
      equippedRelics: this.equippedRelics.slice(),
      unlockedKnowledge: this.unlockedKnowledge.slice(),
      missionHistory: JSON.parse(JSON.stringify(this.missionHistory)),
    };
  }

  deserialize(data) {
    if (!data || typeof data !== 'object') return false;
    this.wardenXp = Number(data.wardenXp) || 0;
    this.knowledgePoints = Number(data.knowledgePoints) || 0;
    this.completedRegions = Array.isArray(data.completedRegions) ? data.completedRegions.slice() : [];
    this.unlockedRegions = Array.isArray(data.unlockedRegions) && data.unlockedRegions.length > 0
      ? data.unlockedRegions.slice()
      : ['region_stone_haven'];
    this.ownedRelics = Array.isArray(data.ownedRelics) ? data.ownedRelics.slice() : [];
    this.equippedRelics = Array.isArray(data.equippedRelics) ? data.equippedRelics.slice(0, 2) : [];
    this.unlockedKnowledge = Array.isArray(data.unlockedKnowledge) ? data.unlockedKnowledge.slice() : [];
    this.missionHistory = Array.isArray(data.missionHistory)
      ? JSON.parse(JSON.stringify(data.missionHistory))
      : [];
    return true;
  }

  exportJSON() {
    return JSON.stringify(this.serialize());
  }

  importJSON(jsonStr) {
    if (typeof jsonStr !== 'string' || !jsonStr.trim()) {
      throw new Error('CampaignWorldMap JSON string must be non-empty');
    }
    const parsed = JSON.parse(jsonStr);
    this.deserialize(parsed);
    if (this.autoSave) this.saveToStorage();
    return this.serialize();
  }

  saveToStorage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(this.storageKey, this.exportJSON());
        return true;
      }
    } catch (_) {
      // Ignore storage quota / private mode errors
    }
    return false;
  }

  loadFromStorage() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const raw = localStorage.getItem(this.storageKey);
        if (raw) {
          this.deserialize(JSON.parse(raw));
          return true;
        }
      }
    } catch (_) {
      // Ignore parse / storage errors
    }
    return false;
  }
}
