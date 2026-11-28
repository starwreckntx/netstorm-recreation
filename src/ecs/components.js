// ECS Component Factories & Faction Definitions — Design §2.1, §5
// Pure data containers attached to numeric Entity IDs in World.

// Neutral Aether energy is the only universal power type. Generators produce
// Aether by default and can power any faction's structures; a generator
// explicitly attuned to an element powers only that element, at 1.15x.
export const UNIVERSAL_ENERGY_TYPE = 'aether';

export const TARGET_PRIORITY_MODES = ['warden', 'closest', 'aerial'];

export const FACTIONS = {
  stone: {
    id: 'stone',
    name: 'Order of Stone',
    energyType: 'stone',
    universalPower: false,
    primaryColor: '#f7b955',
    secondaryColor: '#fde047',
    towerName: 'Stone Mortar',
    defenseName: 'Basalt Ward',
    aerialUnitType: 'basalt_barge',
    aerialUnitName: "Basalt Barge",
    projectileType: 'basalt_shot',
    baseDamage: 34,
    baseRange: 4,
    fireCooldown: 1.25,
    splashRadius: 1,
    splashDamageFactor: 0.55,
    burstCount: 1,
    slowFactor: 1.0,
    freezeDuration: 0,
    chainTargets: 1,
    antiAirMultiplier: 1.0,
  },
  wind: {
    id: 'wind',
    name: 'Heralds of Wind',
    energyType: 'wind',
    universalPower: false,
    primaryColor: '#5eead4',
    secondaryColor: '#99f6e4',
    towerName: 'Gale Repeater',
    defenseName: 'Whirlwind Barrier',
    aerialUnitType: 'kestrel_wing',
    aerialUnitName: 'Kestrel Wing',
    projectileType: 'wind_bolt',
    baseDamage: 20,
    baseRange: 5,
    fireCooldown: 0.75,
    splashRadius: 0,
    splashDamageFactor: 0,
    burstCount: 2,
    slowFactor: 1.0,
    freezeDuration: 0,
    chainTargets: 1,
    antiAirMultiplier: 1.35,
  },
  rain: {
    id: 'rain',
    name: 'Keepers of Rain',
    energyType: 'rain',
    universalPower: false,
    primaryColor: '#60a5fa',
    secondaryColor: '#bae6fd',
    towerName: 'Hailcaster',
    defenseName: 'Glacier Wall',
    aerialUnitType: 'sleet_drake',
    aerialUnitName: 'Sleet Drake',
    projectileType: 'frost_shard',
    baseDamage: 24,
    baseRange: 4,
    fireCooldown: 1.0,
    splashRadius: 0,
    splashDamageFactor: 0,
    burstCount: 1,
    slowFactor: 0.5,
    freezeDuration: 2.5,
    chainTargets: 1,
    antiAirMultiplier: 1.0,
  },
  thunder: {
    id: 'thunder',
    name: 'Lords of Thunder',
    energyType: 'thunder',
    universalPower: false,
    primaryColor: '#c084fc',
    secondaryColor: '#e9d5ff',
    towerName: 'Arc Pylon',
    defenseName: 'Static Pylon',
    aerialUnitType: 'ion_kite',
    aerialUnitName: 'Ion Kite',
    projectileType: 'chain_lightning',
    baseDamage: 42,
    baseRange: 4,
    fireCooldown: 1.5,
    splashRadius: 0,
    splashDamageFactor: 0,
    burstCount: 1,
    slowFactor: 1.0,
    freezeDuration: 0,
    chainTargets: 3,
    antiAirMultiplier: 1.15,
  },
};

export const STRUCTURE_CATALOG = {
  generator: {
    type: 'generator',
    name: 'Aether Generator',
    cost: 100,
    maxHp: 220,
    canBuildOnBridge: true, // Design §2.1: power generators and turrets can be built on bridges
    requiresEnergy: false,
  },
  workshop: {
    type: 'workshop',
    name: 'Hauler Workshop',
    cost: 150,
    maxHp: 260,
    canBuildOnBridge: false,
    requiresEnergy: false,
  },
  tower: {
    type: 'tower',
    name: 'Aspect Offensive Tower',
    cost: 140,
    maxHp: 200,
    canBuildOnBridge: true, // Design §2.1: turrets can be built on bridges
    requiresEnergy: true,
  },
  barricade: {
    type: 'barricade',
    name: 'Elemental Shield Tower',
    cost: 90,
    maxHp: 340,
    canBuildOnBridge: true,
    requiresEnergy: true,
  },
  altar: {
    type: 'altar',
    name: 'Binding Altar',
    cost: 220,
    maxHp: 450,
    canBuildOnBridge: false,
    requiresEnergy: false,
  },
  outpost: {
    type: 'outpost',
    name: 'Outpost Relay',
    cost: 80,
    maxHp: 280,
    canBuildOnBridge: true, // Buildable on bridge endpoints or island rims without preexisting energy
    requiresEnergy: false,
  },
};

export function createPositionComponent(q, r, elevation = 1, extra = {}) {
  return {
    q: Number(q),
    r: Number(r),
    elevation: Number(elevation),
    visualQ: extra.visualQ !== undefined ? Number(extra.visualQ) : Number(q),
    visualR: extra.visualR !== undefined ? Number(extra.visualR) : Number(r),
    layerOrder: extra.layerOrder || 0,
  };
}

export function createIslandTileComponent(options = {}) {
  return {
    islandId: options.islandId ?? 1,
    islandName: options.islandName || 'Squall Isle',
    owner: options.owner || 'neutral',
    faction: options.faction || 'stone',
    terrainType: options.terrainType || 'grass', // 'grass' | 'haven' | 'stone' | 'rim' | 'vent_pad'
    isRim: Boolean(options.isRim),
    cliffDepth: options.cliffDepth ?? 2,
    buildable: options.buildable !== undefined ? Boolean(options.buildable) : true,
  };
}

export function createAetherVentComponent(options = {}) {
  const maxCrystals = options.maxCrystals ?? 1200;
  return {
    crystals: options.crystals ?? maxCrystals,
    maxCrystals,
    regenRate: options.regenRate ?? 4, // crystals per second
    harvestChunk: options.harvestChunk ?? 25,
    pulsePhase: options.pulsePhase ?? 0,
    activeHarvesters: 0,
  };
}

export function createBridgeTileComponent(options = {}) {
  return {
    owner: options.owner || 'player',
    pieceId: options.pieceId || 'piece_0',
    state: options.state || 'cracked', // 'cracked' | 'stabilizing' | 'solid' | 'crumbling'
    stabilityTimer: options.stabilityTimer ?? 0,
    stabilizeDuration: options.stabilizeDuration ?? 4.0,
    decayTimer: options.decayTimer ?? 0,
    decayDuration: options.decayDuration ?? 16.0,
    anchoredToIsland: options.anchoredToIsland !== undefined ? Boolean(options.anchoredToIsland) : true,
    anchoredByOutpost: Boolean(options.anchoredByOutpost),
    connectedIslandIds: Array.isArray(options.connectedIslandIds) ? options.connectedIslandIds.slice() : [],
    traversalCost: options.traversalCost ?? 1.25,
    buildable: options.buildable !== undefined ? Boolean(options.buildable) : true,
  };
}

export function createHealthComponent(maxHp = 100, options = {}) {
  return {
    hp: options.hp !== undefined ? options.hp : maxHp,
    maxHp,
    shield: options.shield ?? 0,
    maxShield: options.maxShield ?? 0,
    armor: options.armor ?? 0,
    essentialWarden: Boolean(options.essentialWarden),
  };
}

export function createWardenComponent(options = {}) {
  return {
    owner: options.owner || 'player',
    faction: options.faction || 'stone',
    name: options.name || 'Warden',
    state: options.state || 'idle', // 'idle' | 'moving' | 'harvesting' | 'stunned' | 'carried' | 'bound'
    stunTimer: options.stunTimer ?? 0,
    stunDuration: options.stunDuration ?? 18.0,
    carriedByEntityId: options.carriedByEntityId ?? null,
    bindingsCompleted: options.bindingsCompleted ?? 0,
  };
}

export function createResourceGathererComponent(options = {}) {
  return {
    owner: options.owner || 'player',
    unitType: options.unitType || 'hauler', // 'hauler' | 'transport' | 'warden'
    capacity: options.capacity ?? 50,
    carrying: options.carrying ?? 0,
    state: options.state || 'idle', // 'idle' | 'to_vent' | 'harvesting' | 'to_dropoff' | 'to_stunned_warden' | 'carrying_warden'
    targetVentId: options.targetVentId ?? null,
    targetDropoffId: options.targetDropoffId ?? null,
    targetWardenId: options.targetWardenId ?? null,
    harvestDuration: options.harvestDuration ?? 1.2,
    harvestTimer: options.harvestTimer ?? 0,
    totalHarvested: options.totalHarvested ?? 0,
  };
}

export function createMovementComponent(options = {}) {
  return {
    speed: options.speed ?? 2.6, // tiles per second
    path: Array.isArray(options.path) ? options.path.slice() : [],
    pathIndex: options.pathIndex ?? 0,
    targetQ: options.targetQ ?? null,
    targetR: options.targetR ?? null,
    repathCooldown: options.repathCooldown ?? 0,
    localSteerOffset: { x: 0, y: 0 },
    blockedByStructureId: null,
  };
}

export function createEnergySourceComponent(options = {}) {
  const energyType = options.energyType || UNIVERSAL_ENERGY_TYPE;
  return {
    owner: options.owner || 'player',
    energyType,
    radius: options.radius ?? 3,
    output: options.output ?? 6,
    isUniversal: options.isUniversal !== undefined ? Boolean(options.isUniversal) : energyType === UNIVERSAL_ENERGY_TYPE,
    poweredConsumers: [],
  };
}

export function createEnergyConsumerComponent(options = {}) {
  return {
    owner: options.owner || 'player',
    requiredType: options.requiredType || UNIVERSAL_ENERGY_TYPE,
    powered: options.powered !== undefined ? Boolean(options.powered) : false,
    poweredByEntityId: options.poweredByEntityId ?? null,
    powerEfficiency: options.powerEfficiency ?? 1.0,
  };
}

export function createAttackComponent(options = {}) {
  const faction = FACTIONS[options.faction || 'stone'] || FACTIONS.stone;
  return {
    owner: options.owner || 'player',
    faction: faction.id,
    range: options.range ?? faction.baseRange ?? 4,
    minRange: options.minRange ?? 1,
    damage: options.damage ?? faction.baseDamage,
    cooldown: options.cooldown ?? faction.fireCooldown,
    timer: options.timer ?? 0,
    canStunWarden: options.canStunWarden !== undefined ? Boolean(options.canStunWarden) : true,
    splashRadius: options.splashRadius ?? (faction.splashRadius ?? (faction.id === 'stone' ? 1 : 0)),
    splashDamageFactor: options.splashDamageFactor ?? (faction.splashDamageFactor ?? 0.55),
    burstCount: options.burstCount ?? (faction.burstCount ?? (faction.id === 'wind' ? 2 : 1)),
    antiAirMultiplier: options.antiAirMultiplier ?? (faction.antiAirMultiplier ?? (faction.id === 'wind' ? 1.35 : 1.0)),
    slowFactor: options.slowFactor ?? (faction.slowFactor ?? (faction.id === 'rain' ? 0.5 : 1.0)),
    freezeDuration: options.freezeDuration ?? (faction.freezeDuration ?? (faction.id === 'rain' ? 2.5 : 0)),
    chainTargets: options.chainTargets ?? (faction.chainTargets ?? (faction.id === 'thunder' ? 3 : 1)),
    chainRadius: options.chainRadius ?? 2,
    canTargetAerial: options.canTargetAerial !== undefined ? Boolean(options.canTargetAerial) : true,
    canTargetBridges: Boolean(options.canTargetBridges),
    isAerial: Boolean(options.isAerial),
    frozenTimer: options.frozenTimer ?? 0,
    projectileType: options.projectileType || faction.projectileType,
    targetPriority: TARGET_PRIORITY_MODES.includes(options.targetPriority)
      ? options.targetPriority
      : 'warden',
    lastTargetId: null,
    shotsFired: 0,
  };
}

export function createDefenseComponent(options = {}) {
  const factionId = options.faction || 'stone';
  const defaultShield = factionId === 'rain' ? 90 : (factionId === 'stone' ? 75 : (factionId === 'thunder' ? 65 : 60));
  const defaultReduction = factionId === 'rain' ? 0.35 : (factionId === 'stone' ? 0.30 : 0.25);
  return {
    owner: options.owner || 'player',
    faction: factionId,
    defenseName: (FACTIONS[factionId] || FACTIONS.stone).defenseName,
    shieldRadius: options.shieldRadius ?? (factionId === 'wind' ? 3 : 2),
    shieldAmount: options.shieldAmount ?? defaultShield,
    damageReduction: options.damageReduction ?? defaultReduction,
  };
}

export function createOutpostComponent(options = {}) {
  return {
    owner: options.owner || 'player',
    faction: options.faction || 'stone',
    anchorRadius: options.anchorRadius ?? 1,
    territoryRadius: options.territoryRadius ?? 2,
    relayRadius: options.relayRadius ?? 3,
    stabilizeBoost: options.stabilizeBoost ?? 2.0,
    active: options.active !== undefined ? Boolean(options.active) : true,
  };
}

export function createAerialUnitComponent(options = {}) {
  const factionId = options.faction || 'stone';
  const faction = FACTIONS[factionId] || FACTIONS.stone;
  return {
    owner: options.owner || 'player',
    faction: faction.id,
    unitType: options.unitType || faction.aerialUnitType || 'basalt_barge',
    name: options.name || faction.aerialUnitName || "Basalt Barge",
    speed: options.speed ?? (faction.id === 'wind' ? 3.4 : 2.4),
    baseSpeed: options.baseSpeed ?? options.speed ?? (faction.id === 'wind' ? 3.4 : 2.4),
    altitude: options.altitude ?? 2.25,
    state: options.state || 'flying', // 'flying' | 'bombarding' | 'holding'
    targetQ: options.targetQ ?? null,
    targetR: options.targetR ?? null,
    targetEntityId: options.targetEntityId ?? null,
    canTargetBridges: options.canTargetBridges !== undefined ? Boolean(options.canTargetBridges) : true,
    flewOverVoid: Boolean(options.flewOverVoid),
    slowTimer: options.slowTimer ?? 0,
  };
}

export function createAltarComponent(options = {}) {
  return {
    owner: options.owner || 'player',
    faction: options.faction || 'stone',
    ritualActive: Boolean(options.ritualActive),
    ritualTimer: options.ritualTimer ?? 0,
    ritualDuration: options.ritualDuration ?? 3.0,
    captiveWardenId: options.captiveWardenId ?? null,
    bindingsCount: options.bindingsCount ?? 0,
  };
}

export function createStructureComponent(options = {}) {
  const spec = STRUCTURE_CATALOG[options.structureType || 'tower'] || STRUCTURE_CATALOG.tower;
  return {
    owner: options.owner || 'player',
    faction: options.faction || 'stone',
    structureType: spec.type,
    name: options.name || spec.name,
    cost: options.cost ?? spec.cost,
    builtOnBridge: Boolean(options.builtOnBridge),
  };
}
