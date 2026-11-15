// Entity-Component System (ECS) Kernel — Blueprint §5
// Entities are lightweight numeric IDs; Components are pure data containers;
// Systems encapsulate behavior over queried component tuples.

export class World {
  constructor() {
    this.nextEntityId = 1;
    this.entities = new Set();
    this.entityTags = new Map();
    // Map<componentType: string, Map<entityId: number, object>>
    this.components = new Map();
    // Registered systems sorted by priority
    this.systems = [];
    // World-level shared state / resources (economy, map index, command log, etc.)
    this.resources = new Map();
    // Event bus & per-tick event queue
    this.listeners = new Map();
    this.eventQueue = [];
    this.tickCount = 0;
    this.elapsedTime = 0;
  }

  createEntity(tag = '') {
    const id = this.nextEntityId++;
    this.entities.add(id);
    if (tag) {
      this.entityTags.set(id, String(tag));
    }
    return id;
  }

  destroyEntity(entityId) {
    if (!this.entities.has(entityId)) {
      return false;
    }
    this.entities.delete(entityId);
    this.entityTags.delete(entityId);
    for (const store of this.components.values()) {
      store.delete(entityId);
    }
    this.emit('entity:destroyed', { entityId });
    return true;
  }

  hasEntity(entityId) {
    return this.entities.has(entityId);
  }

  getEntityTag(entityId) {
    return this.entityTags.get(entityId) || '';
  }

  addComponent(entityId, componentType, data = {}) {
    if (!this.entities.has(entityId)) {
      throw new Error(`Cannot add component "${componentType}" to non-existent entity ${entityId}`);
    }
    if (!componentType || typeof componentType !== 'string') {
      throw new Error('Component type must be a non-empty string');
    }
    let store = this.components.get(componentType);
    if (!store) {
      store = new Map();
      this.components.set(componentType, store);
    }
    store.set(entityId, data);
    return data;
  }

  removeComponent(entityId, componentType) {
    const store = this.components.get(componentType);
    if (!store) {
      return false;
    }
    return store.delete(entityId);
  }

  getComponent(entityId, componentType) {
    const store = this.components.get(componentType);
    return store ? store.get(entityId) || null : null;
  }

  hasComponent(entityId, componentType) {
    const store = this.components.get(componentType);
    return store ? store.has(entityId) : false;
  }

  getEntityComponents(entityId) {
    if (!this.entities.has(entityId)) {
      return null;
    }
    const result = {};
    for (const [type, store] of this.components.entries()) {
      if (store.has(entityId)) {
        result[type] = store.get(entityId);
      }
    }
    return result;
  }

  /**
   * Queries all living entities that possess all `requiredTypes`
   * and none of `options.without`.
   * Returns entity IDs in deterministic ascending order.
   */
  query(requiredTypes = [], options = {}) {
    const withoutTypes = options.without || [];
    if (!Array.isArray(requiredTypes)) {
      throw new Error('query(requiredTypes) expects an array of component names');
    }
    if (requiredTypes.length === 0) {
      const all = Array.from(this.entities);
      return withoutTypes.length === 0
        ? all
        : all.filter((id) => !withoutTypes.some((w) => this.hasComponent(id, w)));
    }

    // Pick the smallest component store to iterate first for performance (Blueprint §5)
    let smallestStore = null;
    for (const type of requiredTypes) {
      const store = this.components.get(type);
      if (!store || store.size === 0) {
        return [];
      }
      if (!smallestStore || store.size < smallestStore.size) {
        smallestStore = store;
      }
    }

    const matches = [];
    for (const entityId of smallestStore.keys()) {
      if (!this.entities.has(entityId)) {
        continue;
      }
      let ok = true;
      for (const type of requiredTypes) {
        if (!this.components.get(type).has(entityId)) {
          ok = false;
          break;
        }
      }
      if (!ok) {
        continue;
      }
      for (const excluded of withoutTypes) {
        if (this.hasComponent(entityId, excluded)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matches.push(entityId);
      }
    }

    matches.sort((a, b) => a - b);
    return matches;
  }

  setResource(name, value) {
    this.resources.set(name, value);
    return value;
  }

  getResource(name, fallback = undefined) {
    return this.resources.has(name) ? this.resources.get(name) : fallback;
  }

  addSystem(system, priority = 0) {
    if (!system || typeof system.update !== 'function') {
      throw new Error('System must provide an update(world, dt) method');
    }
    const name = system.name || system.constructor?.name || `System_${this.systems.length}`;
    const entry = {
      name,
      priority: Number.isFinite(priority) ? priority : (system.priority || 0),
      order: this.systems.length,
      system,
    };
    this.systems.push(entry);
    this.systems.sort((a, b) => (a.priority - b.priority) || (a.order - b.order));
    if (typeof system.init === 'function') {
      system.init(this);
    }
    return system;
  }

  getSystem(name) {
    const found = this.systems.find((entry) => entry.name === name);
    return found ? found.system : null;
  }

  removeSystem(name) {
    const idx = this.systems.findIndex((entry) => entry.name === name);
    if (idx === -1) {
      return false;
    }
    this.systems.splice(idx, 1);
    return true;
  }

  on(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, []);
    }
    this.listeners.get(eventName).push(handler);
    return () => {
      const list = this.listeners.get(eventName);
      if (!list) return;
      const idx = list.indexOf(handler);
      if (idx !== -1) list.splice(idx, 1);
    };
  }

  emit(eventName, payload = {}) {
    const record = {
      event: eventName,
      payload,
      tick: this.tickCount,
      time: this.elapsedTime,
    };
    this.eventQueue.push(record);
    if (this.eventQueue.length > 256) {
      this.eventQueue.shift();
    }
    const list = this.listeners.get(eventName);
    if (list) {
      for (const fn of list.slice()) {
        fn(payload, record);
      }
    }
  }

  drainEvents(eventName = null) {
    if (!eventName) {
      const all = this.eventQueue.slice();
      this.eventQueue.length = 0;
      return all;
    }
    const matching = [];
    const remaining = [];
    for (const item of this.eventQueue) {
      if (item.event === eventName) {
        matching.push(item);
      } else {
        remaining.push(item);
      }
    }
    this.eventQueue = remaining;
    return matching;
  }

  tick(dt = 1 / 60) {
    const safeDt = Number.isFinite(dt) && dt >= 0 ? dt : 0;
    this.tickCount += 1;
    this.elapsedTime = Math.round((this.elapsedTime + safeDt) * 1e6) / 1e6;
    for (const entry of this.systems) {
      if (entry.system.enabled !== false) {
        entry.system.update(this, safeDt);
      }
    }
  }

  serialize() {
    const entities = [];
    const sortedIds = Array.from(this.entities).sort((a, b) => a - b);
    for (const id of sortedIds) {
      entities.push({
        id,
        tag: this.getEntityTag(id),
        components: JSON.parse(JSON.stringify(this.getEntityComponents(id))),
      });
    }
    return {
      nextEntityId: this.nextEntityId,
      tickCount: this.tickCount,
      elapsedTime: this.elapsedTime,
      entities,
    };
  }

  deserialize(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.entities)) {
      throw new Error('Invalid world snapshot');
    }
    this.entities.clear();
    this.entityTags.clear();
    this.components.clear();
    this.nextEntityId = snapshot.nextEntityId || 1;
    this.tickCount = snapshot.tickCount || 0;
    this.elapsedTime = snapshot.elapsedTime || 0;

    for (const item of snapshot.entities) {
      this.entities.add(item.id);
      if (item.tag) {
        this.entityTags.set(item.id, item.tag);
      }
      if (item.id >= this.nextEntityId) {
        this.nextEntityId = item.id + 1;
      }
      const comps = item.components || {};
      for (const [type, data] of Object.entries(comps)) {
        this.addComponent(item.id, type, JSON.parse(JSON.stringify(data)));
      }
    }
  }
}
