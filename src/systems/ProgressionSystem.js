// Technology Progression & AI Skirmish System — Design §1, §2.1, §2.3, §5
// Unlocks higher-tier Elemental Aspect technologies when enemy Wardens are
// bound at an Altar, and drives the AI opponent on Island 4.

import { addAetherShards, getAetherShards } from './ResourceGatheringSystem.js';
import { constructStructure } from './EnergyManagementSystem.js';
import { BRIDGE_PIECE_CATALOG } from './BridgeBuildingSystem.js';

export const TECH_TREE_TIERS = [
  {
    tier: 1,
    id: ' acolyte_foundations',
    name: 'Haven Foundations',
    description: 'Unlocks Aether Generators, Hauler Workshops, Faction Towers, Shield Barriers & Altars.',
    damageMultiplier: 1.0,
    rangeBonus: 0,
    haulerSpeedBonus: 0,
  },
  {
    tier: 2,
    id: 'aspect_awakening',
    name: 'Aspect Awakening (1st Binding)',
    description: 'Binding unlocks +25% Tower Attack Power, +1 Tower Range, and Heavy Sky Transports (+20% Hauler speed).',
    damageMultiplier: 1.25,
    rangeBonus: 1,
    haulerSpeedBonus: 0.6,
  },
  {
    tier: 3,
    id: 'ascendant_tempest',
    name: 'Ascendant Tempest (2nd Binding)',
    description: 'Mastery of Squall: +50% Tower Attack Power, +30% Shield Capacity, and +250 Aether Shard Tribute.',
    damageMultiplier: 1.5,
    rangeBonus: 1,
    haulerSpeedBonus: 1.0,
  },
];

export class ProgressionSystem {
  constructor(grid, options = {}) {
    this.name = 'ProgressionSystem';
    this.grid = grid;
    this.aiEnabled = options.aiEnabled !== undefined ? Boolean(options.aiEnabled) : true;
    this.aiDecisionTimer = 0;
    this.aiDecisionInterval = options.aiDecisionInterval ?? 6.5;
  }

  init(world) {
    const progression = {
      player: {
        tier: 1,
        bindings: 0,
        unlockedTechs: [TECH_TREE_TIERS[0]],
      },
      enemy: {
        tier: 1,
        bindings: 0,
        unlockedTechs: [TECH_TREE_TIERS[0]],
      },
      enemy2: {
        tier: 1,
        bindings: 0,
        unlockedTechs: [TECH_TREE_TIERS[0]],
      },
    };
    world.setResource('progression', progression);
    world.setResource('progressionSystem', this);

    world.on('warden:bound', (payload) => {
      if (payload && payload.victorOwner) {
        this.unlockNextTech(world, payload.victorOwner);
      }
    });
  }

  getProgression(world, owner = 'player') {
    const prog = world.getResource('progression');
    return prog && prog[owner] ? prog[owner] : null;
  }

  /**
   * Advances `owner`'s technology tier upon binding an enemy Warden (Design §1, §2.3, §5).
   */
  unlockNextTech(world, owner = 'player') {
    const prog = world.getResource('progression');
    if (!prog) return null;
    if (!prog[owner]) {
      prog[owner] = {
        tier: 1,
        bindings: 0,
        unlockedTechs: [TECH_TREE_TIERS[0]],
      };
    }

    const entry = prog[owner];
    entry.bindings += 1;
    const nextTierIdx = Math.min(TECH_TREE_TIERS.length - 1, entry.bindings);
    const techSpec = TECH_TREE_TIERS[nextTierIdx];

    if (!entry.unlockedTechs.some((t) => t.id === techSpec.id)) {
      entry.unlockedTechs.push(techSpec);
    }
    entry.tier = techSpec.tier;

    // Apply unlocked tech bonuses to all existing friendly towers & haulers
    for (const aid of world.query(['Attack'])) {
      const att = world.getComponent(aid, 'Attack');
      if (att.owner === owner) {
        att.damage = Math.round(att.damage * 1.25);
        att.range += techSpec.rangeBonus > 0 && entry.bindings === 1 ? 1 : 0;
      }
    }

    for (const gid of world.query(['ResourceGatherer', 'Movement'])) {
      const rg = world.getComponent(gid, 'ResourceGatherer');
      const mov = world.getComponent(gid, 'Movement');
      if (rg.owner === owner) {
        mov.speed += 0.5;
        rg.capacity += 15;
      }
    }

    addAetherShards(world, owner, 250);

    world.emit('tech:unlocked', {
      owner,
      tier: entry.tier,
      tech: techSpec,
      bindings: entry.bindings,
    });

    return techSpec;
  }

  update(world, dt) {
    if (!this.aiEnabled || world.getResource('aiSiegePlanner')) return;
    this.aiDecisionTimer += dt;
    if (this.aiDecisionTimer < this.aiDecisionInterval) return;
    this.aiDecisionTimer = 0;

    // Lightweight AI Skirmish Opponent on Island 4 (Fulmen Citadel)
    const enemyCrystals = getAetherShards(world, 'enemy');
    const bridgeSys = world.getResource('bridgeSystem');
    if (!bridgeSys || enemyCrystals < 120) return;

    // 1. Ensure enemy has at least one powered Arc Pylon near its western rim (5, -2)
    const enemyTowers = world
      .query(['Structure'])
      .filter((id) => {
        const s = world.getComponent(id, 'Structure');
        return s.owner === 'enemy' && s.structureType === 'tower';
      });

    if (enemyTowers.length < 2 && enemyCrystals >= 160) {
      const candidateRimCoords = [
        { q: 6, r: -1 },
        { q: 5, r: -1 },
        { q: 6, r: -3 },
      ];
      for (const c of candidateRimCoords) {
        const res = constructStructure(world, this.grid, c.q, c.r, 'tower', {
          owner: 'enemy',
          faction: 'thunder',
        });
        if (res.ok) break;
      }
    }

    // 2. Extend a bridge segment westward toward Island 2 (Tempest Caldera) if possible
    const singlePad = BRIDGE_PIECE_CATALOG.find((p) => p.id === 'pad_single');
    const bridgeTargets = [
      { q: 4, r: -2 },
      { q: 3, r: -2 },
      { q: 2, r: -3 },
    ];
    for (const bt of bridgeTargets) {
      const check = bridgeSys.canPlacePiece(world, bt.q, bt.r, singlePad, 0);
      if (check.valid) {
        bridgeSys.placePiece(world, bt.q, bt.r, {
          piece: singlePad,
          owner: 'enemy',
          keepQueue: true,
        });
        break;
      }
    }
  }
}
