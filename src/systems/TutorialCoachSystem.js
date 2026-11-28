// Interactive Tutorial & Onboarding Coach System — Design §2.3
// Guides new players step-by-step through Driftspire's unique mechanics:
// (1) Selecting & rotating a Tetromino bridge piece
// (2) Anchoring a bridge to an island rim
// (3) Building an Aether Generator & Aspect Tower
// (4) Harvesting Aether Shards with Warden/Haulers
// (5) Stunning & capturing the enemy Warden for Altar Binding

import { steerConfig } from '../config/steerConfig.js';

export const TUTORIAL_STEPS = [
  {
    id: 'step_1_rotate_bridge',
    order: 1,
    shortLabel: '1. Rotate Piece',
    title: 'Step 1: Select & Rotate a Tetromino Bridge Piece',
    instruction: 'Select the Bridge tool [1] and press [R] (or click Rotate) to orient your polyomino bridge segment.',
    hintTool: 'bridge',
  },
  {
    id: 'step_2_anchor_bridge',
    order: 2,
    shortLabel: '2. Anchor Bridge',
    title: 'Step 2: Anchor a Bridge to an Island Rim',
    instruction: 'Click an empty sky tile adjacent to your island rim to extend a bridge toward an Aether Vent.',
    hintTool: 'bridge',
  },
  {
    id: 'step_3_build_power_and_tower',
    order: 3,
    shortLabel: '3. Generator & Tower',
    title: 'Step 3: Build an Aether Generator & Aspect Tower',
    instruction: 'Construct an Aether Generator [2] and an Aspect Attack Tower [4] on your island or solid bridge.',
    hintTool: 'tower',
  },
  {
    id: 'step_4_harvest_crystals',
    order: 4,
    shortLabel: '4. Harvest Crystals',
    title: 'Step 4: Harvest Aether Shards with Warden/Haulers',
    instruction: 'Collect Aether Shards from a pulsing Aether Vent using your Warden [P] or autonomous Haulers.',
    hintTool: 'warden',
  },
  {
    id: 'step_5_stun_and_bind',
    order: 5,
    shortLabel: '5. Capture & Binding',
    title: 'Step 5: Stun & Capture Enemy Warden for Altar Binding',
    instruction: 'Stun the enemy Warden with tower fire, dispatch a Transport [C], and binding them at your Altar!',
    hintTool: 'capture',
  },
];

export class TutorialCoachSystem {
  constructor(options = {}) {
    this.name = 'TutorialCoachSystem';
    this.enabled = options.enabled !== undefined
      ? Boolean(options.enabled)
      : (steerConfig.tutorialEnabled !== false);
    this.builtGenerator = false;
    this.builtTower = false;
    this.steps = TUTORIAL_STEPS.map((s) => ({
      ...s,
      completed: false,
      completedAtTick: null,
    }));
  }

  init(world) {
    this.world = world;
    world.setResource('tutorialSystem', this);

    world.on('bridge:rotated', () => {
      if (!this.enabled) return;
      this.completeStep(world, 'step_1_rotate_bridge');
    });

    world.on('bridge:changed', (payload) => {
      if (!this.enabled || !payload) return;
      if (payload.type === 'placed' && payload.owner === 'player') {
        this.completeStep(world, 'step_2_anchor_bridge');
      }
    });

    world.on('structure:changed', (payload) => {
      if (!this.enabled || !payload) return;
      if (payload.type === 'constructed' && payload.owner === 'player') {
        if (payload.structureType === 'generator') {
          this.builtGenerator = true;
        } else if (payload.structureType === 'tower') {
          this.builtTower = true;
        }

        if (this.hasPlayerGeneratorAndTower(world)) {
          this.completeStep(world, 'step_3_build_power_and_tower');
        }
      }
    });

    world.on('crystal:deposited', (payload) => {
      if (!this.enabled || !payload) return;
      if (payload.owner === 'player' && payload.amount > 0) {
        this.completeStep(world, 'step_4_harvest_crystals');
      }
    });

    world.on('warden:stunned', (payload) => {
      if (!this.enabled || !payload) return;
      if (payload.owner && payload.owner !== 'player' && payload.owner !== 'neutral') {
        this.completeStep(world, 'step_5_stun_and_bind');
      }
    });

    world.on('warden:capture_dispatched', (payload) => {
      if (!this.enabled || !payload) return;
      if (payload.captorOwner === 'player') {
        this.completeStep(world, 'step_5_stun_and_bind');
      }
    });

    world.on('warden:bound', (payload) => {
      if (!this.enabled || !payload) return;
      if (payload.victorOwner === 'player') {
        this.completeStep(world, 'step_5_stun_and_bind');
      }
    });
  }

  hasPlayerGeneratorAndTower(world) {
    let hasGen = this.builtGenerator;
    let hasTow = this.builtTower;
    if (world) {
      for (const sid of world.query(['Structure'])) {
        const st = world.getComponent(sid, 'Structure');
        if (!st || st.owner !== 'player') continue;
        if (st.structureType === 'generator') hasGen = true;
        if (st.structureType === 'tower') hasTow = true;
      }
    }
    return Boolean(hasGen && hasTow);
  }

  reset() {
    this.builtGenerator = false;
    this.builtTower = false;
    for (const step of this.steps) {
      step.completed = false;
      step.completedAtTick = null;
    }
    return this.getProgress();
  }

  completeStep(world, stepIdOrOrder) {
    const target = this.steps.find(
      (s) => s.id === stepIdOrOrder || s.order === Number(stepIdOrOrder)
    );
    if (!target) return false;
    if (target.completed) return true;

    target.completed = true;
    target.completedAtTick = world ? world.tickCount : 0;

    const progress = this.getProgress();
    if (world) {
      world.emit('tutorial:step_completed', {
        stepId: target.id,
        order: target.order,
        title: target.title,
        progress,
      });
      if (progress.allCompleted) {
        world.emit('tutorial:completed', {
          completedAtTick: world.tickCount,
          totalSteps: this.steps.length,
        });
      }
    }
    return true;
  }

  recordAction(world, actionType, payload = {}) {
    if (!this.enabled) return false;
    if (actionType === 'select_or_rotate_bridge' || actionType === 'rotate_bridge') {
      return this.completeStep(world, 'step_1_rotate_bridge');
    }
    if (actionType === 'anchor_bridge') {
      return this.completeStep(world, 'step_2_anchor_bridge');
    }
    if (actionType === 'build_generator_and_tower') {
      this.builtGenerator = true;
      this.builtTower = true;
      return this.completeStep(world, 'step_3_build_power_and_tower');
    }
    if (actionType === 'harvest_crystals') {
      return this.completeStep(world, 'step_4_harvest_crystals');
    }
    if (actionType === 'stun_and_bind') {
      return this.completeStep(world, 'step_5_stun_and_bind');
    }
    return false;
  }

  getProgress() {
    const completedCount = this.steps.filter((s) => s.completed).length;
    const totalSteps = this.steps.length;
    const firstIncompleteIdx = this.steps.findIndex((s) => !s.completed);
    const currentStepIndex = firstIncompleteIdx === -1 ? totalSteps - 1 : firstIncompleteIdx;
    const currentStep = this.steps[currentStepIndex] || null;
    const allCompleted = completedCount === totalSteps;

    return {
      enabled: this.enabled,
      currentStepIndex,
      currentStep,
      completedCount,
      totalSteps,
      percent: Math.round((completedCount / totalSteps) * 100),
      allCompleted,
      steps: this.steps.map((s) => ({ ...s })),
    };
  }

  serialize() {
    return {
      enabled: this.enabled,
      builtGenerator: this.builtGenerator,
      builtTower: this.builtTower,
      steps: this.steps.map((s) => ({
        id: s.id,
        completed: s.completed,
        completedAtTick: s.completedAtTick,
      })),
    };
  }

  deserialize(data = {}) {
    if (data.enabled !== undefined) this.enabled = Boolean(data.enabled);
    this.builtGenerator = Boolean(data.builtGenerator);
    this.builtTower = Boolean(data.builtTower);
    if (Array.isArray(data.steps)) {
      for (const saved of data.steps) {
        const target = this.steps.find((s) => s.id === saved.id);
        if (target) {
          target.completed = Boolean(saved.completed);
          target.completedAtTick = saved.completedAtTick ?? null;
        }
      }
    }
  }

  update(world) {
    if (!this.enabled) return;
    const bridgeSys = world.getResource('bridgeSystem');
    if (bridgeSys && bridgeSys.rotationSteps !== 0 && !this.steps[0].completed) {
      this.completeStep(world, 'step_1_rotate_bridge');
    }
  }
}
