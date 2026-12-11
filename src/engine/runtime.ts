import Matter from 'matter-js';
import {
  CameraConfig,
  CollisionLayer,
  GameNode,
  GameProject,
  GameScene,
  LogicAction,
  LogicCondition,
  LogicRule,
  ParticlePreset,
} from '../types/engine';
import { getWorldTransform, isNodeEffectivelyVisible } from './hierarchy';
import { playSfx } from './sfx';
import { drawBackdrop } from './backdrop';

const LAYER_BITS: Record<CollisionLayer, number> = {
  world: 0x0001,
  player: 0x0002,
  enemy: 0x0004,
  projectile: 0x0008,
  collectible: 0x0010,
};

function maskToBits(layers: CollisionLayer[] | undefined): number {
  if (!layers || layers.length === 0) return 0x001f;
  let bits = 0;
  for (const l of layers) bits |= LAYER_BITS[l] || 0x0001;
  return bits;
}

interface RuntimeNode extends GameNode {
  templateId?: string;
  destroyed?: boolean;
  flashUntil?: number;
  originX: number;
  originY: number;
  prevX: number;
  prevY: number;
  // CharacterBody2D runtime state
  coyoteLeft: number;
  jumpBufferLeft: number;
  jumpBufferForce: number;
  jumpsUsed: number;
  isOnFloor: boolean;
  isOnWall: boolean;
  wallNormalX: number;
  standingOnBodyId: number | null;
  dashTimeLeft: number;
  dashVx: number;
  dashVy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface ExecContext {
  selfId?: string;
  otherId?: string;
}

export interface HudSnapshot {
  score: number;
  sceneName: string;
  variables: { name: string; value: number }[];
}

export interface RuntimeCallbacks {
  onHudChange: (hud: HudSnapshot) => void;
  onMessage: (msg: string) => void;
}

const RANDOM_COLORS = [
  '#ef4444',
  '#f59e0b',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
];

export class GameRuntime {
  private project: GameProject;
  private activeScene!: GameScene;
  private nodes: RuntimeNode[] = [];
  private engine!: Matter.Engine;
  private bodies = new Map<string, Matter.Body>();
  private bodyToNodeId = new Map<number, string>();
  private images = new Map<string, HTMLImageElement[]>();
  private particles: Particle[] = [];
  private callbacks: RuntimeCallbacks;

  private canvas: HTMLCanvasElement | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private score = 0;
  private variables = new Map<string, { value: number; showInHud: boolean }>();

  // Camera live state
  private cam!: CameraConfig;
  private shakeIntensity = 0;
  private shakeTimeLeft = 0;

  // Input state
  private virtualAxis = { x: 0, y: 0 };
  private keyboardAxis = { x: 0, y: 0 };
  private heldButtons = new Set<string>();
  private heldKeys = new Set<string>();
  private timerAccum = new Map<string, number>();
  private ruleLastFired = new Map<string, number>();
  private ruleFiredOnce = new Set<string>();
  private cloneCounter = 0;
  private pendingSceneSwitch: string | null = null;

  constructor(project: GameProject, callbacks: RuntimeCallbacks) {
    this.project = JSON.parse(JSON.stringify(project)) as GameProject;
    this.callbacks = callbacks;

    for (const v of this.project.variables) {
      this.variables.set(v.name, { value: v.value, showInHud: v.showInHud });
    }

    this.preloadSprites();
    this.loadScene(this.project.activeSceneId, false);
  }

  private preloadSprites() {
    for (const spr of this.project.sprites) {
      const imgs = spr.frames.map((src) => {
        const img = new Image();
        img.src = src;
        return img;
      });
      this.images.set(spr.id, imgs);
    }
  }

  private createRuntimeNode(n: GameNode): RuntimeNode {
    return {
      ...n,
      originX: n.x,
      originY: n.y,
      prevX: n.x,
      prevY: n.y,
      coyoteLeft: 0,
      jumpBufferLeft: 0,
      jumpBufferForce: 13,
      jumpsUsed: 0,
      isOnFloor: false,
      isOnWall: false,
      wallNormalX: 0,
      standingOnBodyId: null,
      dashTimeLeft: 0,
      dashVx: 0,
      dashVy: 0,
    };
  }

  private loadScene(sceneId: string, fireStartRules: boolean) {
    const found =
      this.project.scenes.find((s) => s.id === sceneId) ?? this.project.scenes[0];
    this.activeScene = JSON.parse(JSON.stringify(found)) as GameScene;

    if (this.engine) Matter.Engine.clear(this.engine);

    this.bodies.clear();
    this.bodyToNodeId.clear();
    this.particles = [];
    this.timerAccum.clear();
    this.ruleLastFired.clear();
    this.ruleFiredOnce.clear();
    this.elapsed = 0;
    this.shakeIntensity = 0;
    this.shakeTimeLeft = 0;

    this.nodes = this.activeScene.nodes.map((n) => this.createRuntimeNode(n));
    this.cam = { ...this.activeScene.camera };

    if (this.cam.followNodeId) {
      const target = this.nodes.find((n) => n.id === this.cam.followNodeId);
      if (target) {
        this.cam.x = target.x + this.cam.offsetX;
        this.cam.y = target.y + this.cam.offsetY;
        this.clampCamera();
      }
    }

    this.engine = Matter.Engine.create({
      gravity: {
        x: this.activeScene.physics.gravityX,
        y: this.activeScene.physics.gravityY,
        scale: 0.001,
      },
    });
    this.engine.timing.timeScale = this.activeScene.physics.timeScale || 1;

    this.setupWorldBounds();
    this.setupBodies();
    this.setupCollisionListeners();
    this.emitHud();

    if (fireStartRules) {
      for (const rule of this.activeScene.rules) {
        if (rule.enabled && rule.trigger.type === 'start') {
          this.executeRule(rule);
        }
      }
    }
  }

  private emitHud() {
    const vars: { name: string; value: number }[] = [];
    this.variables.forEach((v, name) => {
      if (v.showInHud) vars.push({ name, value: v.value });
    });
    this.callbacks.onHudChange({
      score: this.score,
      sceneName: this.activeScene.name,
      variables: vars,
    });
  }

  private setupWorldBounds() {
    if (!this.activeScene.physics.worldBounds) return;
    const { worldWidth, worldHeight } = this.activeScene.settings;
    const t = 64;
    const wallFilter = { category: LAYER_BITS.world, mask: 0x001f };
    const walls = [
      Matter.Bodies.rectangle(worldWidth / 2, -t / 2, worldWidth + t * 2, t, {
        isStatic: true,
        label: 'wall_top',
        friction: 0.1,
        collisionFilter: wallFilter,
      }),
      Matter.Bodies.rectangle(worldWidth / 2, worldHeight + t / 2, worldWidth + t * 2, t, {
        isStatic: true,
        label: 'wall_bottom',
        friction: 0.5,
        collisionFilter: wallFilter,
      }),
      Matter.Bodies.rectangle(-t / 2, worldHeight / 2, t, worldHeight + t * 2, {
        isStatic: true,
        label: 'wall_left',
        friction: 0.1,
        collisionFilter: wallFilter,
      }),
      Matter.Bodies.rectangle(worldWidth + t / 2, worldHeight / 2, t, worldHeight + t * 2, {
        isStatic: true,
        label: 'wall_right',
        friction: 0.1,
        collisionFilter: wallFilter,
      }),
    ];
    Matter.Composite.add(this.engine.world, walls);
  }

  private createBodyForNode(node: RuntimeNode) {
    if (!node.physics.enabled || !node.visible || node.destroyed) return;
    const world = getWorldTransform(node.id, this.nodes);
    const w = Math.max(8, node.width * Math.abs(world.scaleX));
    const h = Math.max(8, node.height * Math.abs(world.scaleY));
    const isMovable = node.physics.bodyType === 'dynamic' || node.physics.bodyType === 'character';
    const isStatic = !isMovable;

    const category = LAYER_BITS[node.physics.collisionLayer || 'world'] || LAYER_BITS.world;
    const mask = maskToBits(node.physics.collisionMask);

    const common: Matter.IBodyDefinition = {
      isStatic,
      isSensor: node.physics.isSensor,
      friction: node.physics.bodyType === 'character' ? 0.02 : node.physics.friction,
      frictionStatic: node.physics.bodyType === 'character' ? 0 : 0.5,
      frictionAir: node.physics.frictionAir,
      restitution: node.physics.restitution,
      angle: (world.rotation * Math.PI) / 180,
      label: node.id,
      collisionFilter: { category, mask },
    };

    const body =
      node.physics.shape === 'circle'
        ? Matter.Bodies.circle(world.x, world.y, Math.max(w, h) / 2, common)
        : Matter.Bodies.rectangle(world.x, world.y, w, h, {
            ...common,
            chamfer: node.physics.bodyType === 'character' ? { radius: 4 } : undefined,
          });

    if (isMovable) {
      Matter.Body.setMass(body, Math.max(0.2, node.physics.mass));
      if (node.physics.fixedRotation || node.physics.bodyType === 'character') {
        Matter.Body.setInertia(body, Infinity);
      }
    }

    Matter.Composite.add(this.engine.world, body);
    this.bodies.set(node.id, body);
    this.bodyToNodeId.set(body.id, node.id);
  }

  private setupBodies() {
    for (const node of this.nodes) {
      this.createBodyForNode(node);
    }
  }

  private setupCollisionListeners() {
    const evaluateContacts = (pairs: Matter.Pair[]) => {
      for (const pair of pairs) {
        const { bodyA, bodyB } = pair;
        if (bodyA.isSensor || bodyB.isSensor) continue;

        const idA = this.bodyToNodeId.get(bodyA.id);
        const idB = this.bodyToNodeId.get(bodyB.id);
        const nodeA = idA ? this.nodes.find((n) => n.id === idA) : undefined;
        const nodeB = idB ? this.nodes.find((n) => n.id === idB) : undefined;

        // One-way platform pass-through check!
        if (nodeB?.physics.oneWay && nodeA && !bodyA.isStatic) {
          const prevBottom = nodeA.prevY + nodeA.height / 2;
          const platTop = bodyB.bounds.min.y;
          if (bodyA.velocity.y < -0.2 || prevBottom > platTop + 10) {
            pair.isActive = false;
            continue;
          }
        }
        if (nodeA?.physics.oneWay && nodeB && !bodyB.isStatic) {
          const prevBottom = nodeB.prevY + nodeB.height / 2;
          const platTop = bodyA.bounds.min.y;
          if (bodyB.velocity.y < -0.2 || prevBottom > platTop + 10) {
            pair.isActive = false;
            continue;
          }
        }

        // Ground & wall normal detection for movable bodies
        const checkBodyContact = (
          mover: RuntimeNode | undefined,
          moverBody: Matter.Body,
          otherBody: Matter.Body
        ) => {
          if (!mover || moverBody.isStatic) return;
          const isBelow =
            otherBody.label === 'wall_bottom' ||
            moverBody.bounds.max.y <= otherBody.bounds.min.y + 16;
          if (isBelow && moverBody.velocity.y >= -0.6) {
            mover.isOnFloor = true;
            mover.jumpsUsed = 0;
            mover.standingOnBodyId = otherBody.id;
          } else if (
            moverBody.bounds.max.y > otherBody.bounds.min.y + 10 &&
            moverBody.bounds.min.y < otherBody.bounds.max.y - 10
          ) {
            mover.isOnWall = true;
            mover.wallNormalX = moverBody.position.x < otherBody.position.x ? -1 : 1;
          }
        };

        checkBodyContact(nodeA, bodyA, bodyB);
        checkBodyContact(nodeB, bodyB, bodyA);
      }
    };

    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      evaluateContacts(event.pairs);
      for (const pair of event.pairs) {
        if (!pair.isActive) continue;
        const idA = this.bodyToNodeId.get(pair.bodyA.id);
        const idB = this.bodyToNodeId.get(pair.bodyB.id);
        if (idA && idB) {
          this.handleCollisionRules(idA, idB);
        }
      }
    });

    Matter.Events.on(this.engine, 'collisionActive', (event) => {
      evaluateContacts(event.pairs);
      for (const pair of event.pairs) {
        if (!pair.isActive) continue;
        const idA = this.bodyToNodeId.get(pair.bodyA.id);
        const idB = this.bodyToNodeId.get(pair.bodyB.id);
        if (idA && idB) {
          this.handleCollisionPhase(idA, idB, 'collision_overlap');
        }
      }
    });

    Matter.Events.on(this.engine, 'collisionEnd', (event) => {
      for (const pair of event.pairs) {
        const idA = this.bodyToNodeId.get(pair.bodyA.id);
        const idB = this.bodyToNodeId.get(pair.bodyB.id);
        if (idA && idB) {
          this.handleCollisionPhase(idA, idB, 'collision_exit');
        }
      }
    });
  }

  private handleCollisionPhase(
    idA: string,
    idB: string,
    phase: 'collision_overlap' | 'collision_exit'
  ) {
    const nodeA = this.nodes.find((n) => n.id === idA);
    const nodeB = this.nodes.find((n) => n.id === idB);
    if (!nodeA || !nodeB) return;

    for (const rule of this.activeScene.rules) {
      if (!rule.enabled || rule.trigger.type !== phase) continue;
      const targetA = rule.trigger.nodeId;
      const targetB = rule.trigger.otherNodeId || 'any';
      if (this.matchesNodeOrClone(idA, targetA) && this.matchesNodeOrClone(idB, targetB)) {
        this.executeRule(rule, { selfId: idA, otherId: idB });
      } else if (this.matchesNodeOrClone(idB, targetA) && this.matchesNodeOrClone(idA, targetB)) {
        this.executeRule(rule, { selfId: idB, otherId: idA });
      }
    }
  }

  private matchesNodeOrClone(runtimeNodeId: string, expectedNodeId?: string): boolean {
    if (!expectedNodeId || expectedNodeId === 'any') return true;
    if (runtimeNodeId === expectedNodeId) return true;
    const node = this.nodes.find((n) => n.id === runtimeNodeId);
    if (!node) return false;
    if (expectedNodeId.startsWith('layer:')) {
      return node.physics.collisionLayer === expectedNodeId.slice(6);
    }
    return Boolean(node.templateId && node.templateId === expectedNodeId);
  }

  private handleCollisionRules(idA: string, idB: string) {
    const nodeA = this.nodes.find((n) => n.id === idA);
    const nodeB = this.nodes.find((n) => n.id === idB);
    if (!nodeA || !nodeB || nodeA.destroyed || nodeB.destroyed) return;

    for (const rule of this.activeScene.rules) {
      if (!rule.enabled) continue;

      if (rule.trigger.type === 'collision') {
        const targetA = rule.trigger.nodeId;
        const targetB = rule.trigger.otherNodeId || 'any';
        if (this.matchesNodeOrClone(idA, targetA) && this.matchesNodeOrClone(idB, targetB)) {
          this.executeRule(rule, { selfId: idA, otherId: idB });
        } else if (
          this.matchesNodeOrClone(idB, targetA) &&
          this.matchesNodeOrClone(idA, targetB)
        ) {
          this.executeRule(rule, { selfId: idB, otherId: idA });
        }
      } else if (rule.trigger.type === 'collision_layer') {
        const targetA = rule.trigger.nodeId;
        const otherLayer = rule.trigger.otherLayer || 'enemy';
        if (
          this.matchesNodeOrClone(idA, targetA) &&
          nodeB.physics.collisionLayer === otherLayer
        ) {
          this.executeRule(rule, { selfId: idA, otherId: idB });
        } else if (
          this.matchesNodeOrClone(idB, targetA) &&
          nodeA.physics.collisionLayer === otherLayer
        ) {
          this.executeRule(rule, { selfId: idB, otherId: idA });
        }
      }
    }
  }

  public start(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.lastTime = performance.now();

    for (const rule of this.activeScene.rules) {
      if (rule.enabled && rule.trigger.type === 'start') {
        this.executeRule(rule);
      }
    }

    const loop = (now: number) => {
      const dtMs = Math.min(33, Math.max(4, now - this.lastTime));
      this.lastTime = now;
      this.step(dtMs);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    Matter.Engine.clear(this.engine);
    this.canvas = null;
  }

  // --- INPUT HANDLERS ---

  public setVirtualAxis(x: number, y: number) {
    this.virtualAxis.x = Math.max(-1, Math.min(1, x));
    this.virtualAxis.y = Math.max(-1, Math.min(1, y));
  }

  private updateKeyboardAxis() {
    let x = 0;
    let y = 0;
    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA')) x -= 1;
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD')) x += 1;
    if (this.heldKeys.has('ArrowUp') || this.heldKeys.has('KeyW')) y -= 1;
    if (this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyS')) y += 1;
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }
    this.keyboardAxis = { x, y };
  }

  public getCombinedAxis(): { x: number; y: number } {
    const x = Math.abs(this.virtualAxis.x) > 0.05 ? this.virtualAxis.x : this.keyboardAxis.x;
    const y = Math.abs(this.virtualAxis.y) > 0.05 ? this.virtualAxis.y : this.keyboardAxis.y;
    return { x, y };
  }

  public pressButton(buttonId: string) {
    if (this.heldButtons.has(buttonId)) return;
    this.heldButtons.add(buttonId);
    for (const rule of this.activeScene.rules) {
      if (
        rule.enabled &&
        rule.trigger.type === 'button_press' &&
        rule.trigger.buttonId === buttonId
      ) {
        this.executeRule(rule);
      }
    }
  }

  public releaseButton(buttonId: string) {
    if (!this.heldButtons.has(buttonId)) return;
    this.heldButtons.delete(buttonId);

    // Variable Jump Height for CharacterBody2D: cut upward velocity on jump release!
    for (const rule of this.activeScene.rules) {
      if (!rule.enabled) continue;
      if (rule.trigger.type === 'button_release' && rule.trigger.buttonId === buttonId) {
        this.executeRule(rule);
      }
      if (rule.trigger.type === 'button_press' && rule.trigger.buttonId === buttonId) {
        const jumpAct = rule.actions.find((a) => a.type === 'jump');
        if (jumpAct?.targetNodeId) {
          const target = this.nodes.find((n) => n.id === jumpAct.targetNodeId);
          const body = target ? this.bodies.get(target.id) : undefined;
          if (target?.physics.bodyType === 'character' && body && body.velocity.y < -3.5) {
            Matter.Body.setVelocity(body, { x: body.velocity.x, y: body.velocity.y * 0.58 });
          }
        }
      }
    }
  }

  public pressKey(code: string) {
    if (this.heldKeys.has(code)) return;
    this.heldKeys.add(code);
    this.updateKeyboardAxis();

    for (const btn of this.activeScene.controls.buttons) {
      if (btn.keyBinding === code) this.pressButton(btn.id);
    }

    for (const rule of this.activeScene.rules) {
      if (rule.enabled && rule.trigger.type === 'key_press' && rule.trigger.key === code) {
        this.executeRule(rule);
      }
    }
  }

  public releaseKey(code: string) {
    this.heldKeys.delete(code);
    this.updateKeyboardAxis();
    for (const btn of this.activeScene.controls.buttons) {
      if (btn.keyBinding === code) this.releaseButton(btn.id);
    }
    for (const rule of this.activeScene.rules) {
      if (rule.enabled && rule.trigger.type === 'key_release' && rule.trigger.key === code) {
        this.executeRule(rule);
      }
    }
  }

  public clickViewportPoint(viewX: number, viewY: number) {
    // Fire screen_tap rules and key_press rules with alsoScreenTap enabled
    for (const rule of this.activeScene.rules) {
      if (!rule.enabled) continue;
      if (
        rule.trigger.type === 'screen_tap' ||
        (rule.trigger.type === 'key_press' && rule.trigger.alsoScreenTap)
      ) {
        this.executeRule(rule);
      }
    }

    const { width, height } = this.activeScene.settings;
    const worldX = (viewX - width / 2) / (this.cam.zoom || 1) + this.cam.x;
    const worldY = (viewY - height / 2) / (this.cam.zoom || 1) + this.cam.y;

    const sorted = [...this.nodes]
      .filter((n) => !n.destroyed && isNodeEffectivelyVisible(n.id, this.nodes))
      .sort((a, b) => b.zIndex - a.zIndex);

    for (const node of sorted) {
      const world = getWorldTransform(node.id, this.nodes);
      const hw = (node.width * Math.abs(world.scaleX)) / 2;
      const hh = (node.height * Math.abs(world.scaleY)) / 2;
      if (
        worldX >= world.x - hw &&
        worldX <= world.x + hw &&
        worldY >= world.y - hh &&
        worldY <= world.y + hh
      ) {
        node.flashUntil = performance.now() + 140;
        for (const rule of this.activeScene.rules) {
          if (
            rule.enabled &&
            rule.trigger.type === 'node_click' &&
            this.matchesNodeOrClone(node.id, rule.trigger.nodeId)
          ) {
            this.executeRule(rule, { selfId: node.id });
          }
        }
        break;
      }
    }
  }

  // --- PARTICLES ---

  private spawnParticles(x: number, y: number, preset: ParticlePreset, count = 16) {
    const palettes: Record<ParticlePreset, string[]> = {
      explosion: ['#ef4444', '#f97316', '#facc15', '#fef08a'],
      sparks: ['#38bdf8', '#7dd3fc', '#ffffff', '#6366f1'],
      dust: ['#cbd5e1', '#94a3b8', '#64748b'],
      coins: ['#facc15', '#fbbf24', '#fef08a', '#f59e0b'],
      confetti: ['#ef4444', '#22c55e', '#3b82f6', '#facc15', '#ec4899'],
    };
    const colors = palettes[preset] || palettes.sparks;
    const n = Math.min(48, Math.max(4, count));

    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd =
        preset === 'dust'
          ? 25 + Math.random() * 55
          : preset === 'explosion'
            ? 80 + Math.random() * 190
            : 55 + Math.random() * 130;
      const maxLife = 0.25 + Math.random() * 0.45;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (preset === 'dust' ? 20 : 40),
        size: preset === 'explosion' ? 4 + Math.random() * 4 : 3 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: maxLife,
        maxLife,
        gravity: preset === 'sparks' ? 120 : 280,
      });
    }
  }

  private updateParticles(dtSec: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dtSec;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
    }
  }

  // --- CAMERA UPDATE ---

  private clampCamera() {
    if (!this.cam.clampToBounds) return;
    const { width, height, worldWidth, worldHeight } = this.activeScene.settings;
    const halfW = width / (2 * (this.cam.zoom || 1));
    const halfH = height / (2 * (this.cam.zoom || 1));

    if (worldWidth <= halfW * 2) {
      this.cam.x = worldWidth / 2;
    } else {
      this.cam.x = Math.max(halfW, Math.min(worldWidth - halfW, this.cam.x));
    }

    if (worldHeight <= halfH * 2) {
      this.cam.y = worldHeight / 2;
    } else {
      this.cam.y = Math.max(halfH, Math.min(worldHeight - halfH, this.cam.y));
    }
  }

  private updateCamera(dtSec: number) {
    if (this.cam.followNodeId) {
      const target = this.nodes.find((n) => n.id === this.cam.followNodeId && !n.destroyed);
      if (target) {
        const w = getWorldTransform(target.id, this.nodes);
        const desiredX = w.x + this.cam.offsetX;
        const desiredY = w.y + this.cam.offsetY;
        const lerp = Math.max(0.02, Math.min(1, this.cam.smoothness));

        if (this.cam.followMode === 'both' || this.cam.followMode === 'horizontal') {
          if (Math.abs(desiredX - this.cam.x) > this.cam.deadzoneX) {
            this.cam.x += (desiredX - this.cam.x) * lerp;
          }
        }
        if (this.cam.followMode === 'both' || this.cam.followMode === 'vertical') {
          if (Math.abs(desiredY - this.cam.y) > this.cam.deadzoneY) {
            this.cam.y += (desiredY - this.cam.y) * lerp;
          }
        }
      }
    }

    this.clampCamera();

    if (this.shakeTimeLeft > 0) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dtSec);
      if (this.shakeTimeLeft === 0) this.shakeIntensity = 0;
    }
  }

  // --- BEHAVIORS (GDevelop-style) ---

  private updateBehaviors(dtSec: number) {
    const { worldWidth, worldHeight } = this.activeScene.settings;
    const platformDeltas = new Map<number, { dx: number; dy: number }>();

    for (const node of this.nodes) {
      if (node.destroyed || !node.behaviors || node.behaviors.length === 0) continue;
      const body = this.bodies.get(node.id);

      for (const beh of node.behaviors) {
        if (!beh.enabled) continue;

        if (beh.type === 'patrol') {
          const dist = beh.distance ?? 100;
          const speed = beh.speed ?? 1.8;
          const offset = Math.sin(this.elapsed * speed) * dist;
          const nextX = beh.axis === 'y' ? node.originX : node.originX + offset;
          const nextY = beh.axis === 'y' ? node.originY + offset : node.originY;
          const dx = nextX - node.x;
          const dy = nextY - node.y;
          if (beh.axis !== 'y') node.flipX = Math.cos(this.elapsed * speed) < 0;
          node.x = nextX;
          node.y = nextY;
          if (body) {
            Matter.Body.setPosition(body, { x: nextX, y: nextY });
            platformDeltas.set(body.id, { dx, dy });
          }
        } else if (beh.type === 'float_sine') {
          const dist = beh.distance ?? 8;
          const speed = beh.speed ?? 3;
          const nextY = node.originY + Math.sin(this.elapsed * speed) * dist;
          node.y = nextY;
          if (body) Matter.Body.setPosition(body, { x: node.x, y: nextY });
        } else if (beh.type === 'spin') {
          const spd = beh.speed ?? 60;
          node.rotation = (node.rotation + spd * dtSec) % 360;
          if (body) Matter.Body.setAngle(body, (node.rotation * Math.PI) / 180);
        } else if (beh.type === 'chase_player') {
          const target =
            (beh.targetNodeId
              ? this.nodes.find((n) => n.id === beh.targetNodeId && !n.destroyed)
              : this.nodes.find(
                  (n) => n.physics.collisionLayer === 'player' && !n.destroyed
                )) || undefined;
          if (target) {
            const dx = target.x - node.x;
            const dy = target.y - node.y;
            const dist = Math.hypot(dx, dy);
            const aggro = beh.distance ?? 280;
            if (dist > 8 && dist < aggro) {
              const spd = (beh.speed ?? 2.4) * 60 * dtSec;
              const nx = (dx / dist) * spd;
              const ny = (dy / dist) * spd;
              node.flipX = dx < 0;
              if (body && !body.isStatic) {
                Matter.Body.setVelocity(body, {
                  x: (dx / dist) * (beh.speed ?? 2.4),
                  y:
                    Math.abs(this.engine.gravity.y) < 0.05
                      ? (dy / dist) * (beh.speed ?? 2.4)
                      : body.velocity.y,
                });
              } else {
                node.x += nx;
                if (Math.abs(this.engine.gravity.y) < 0.05) node.y += ny;
                if (body) Matter.Body.setPosition(body, { x: node.x, y: node.y });
              }
            }
          }
        } else if (beh.type === 'destroy_outside') {
          if (
            node.x < -80 ||
            node.x > worldWidth + 80 ||
            node.y < -80 ||
            node.y > worldHeight + 80
          ) {
            this.destroyRuntimeNode(node);
          }
        }
      }
    }

    // Moving Platform Carry: transfer platform delta to any CharacterBody2D standing on it!
    if (platformDeltas.size > 0) {
      for (const node of this.nodes) {
        if (node.destroyed || !node.standingOnBodyId) continue;
        const delta = platformDeltas.get(node.standingOnBodyId);
        const body = this.bodies.get(node.id);
        if (delta && body && !body.isStatic) {
          Matter.Body.setPosition(body, {
            x: body.position.x + delta.dx,
            y: body.position.y + delta.dy,
          });
        }
      }
    }
  }

  private destroyRuntimeNode(node: RuntimeNode) {
    if (node.destroyed) return;
    node.destroyed = true;
    node.visible = false;
    const body = this.bodies.get(node.id);
    if (body) {
      Matter.Composite.remove(this.engine.world, body);
      this.bodies.delete(node.id);
      this.bodyToNodeId.delete(body.id);
    }
  }

  // --- SIMULATION STEP ---

  private step(dtMs: number) {
    if (this.pendingSceneSwitch) {
      const targetId = this.pendingSceneSwitch;
      this.pendingSceneSwitch = null;
      this.loadScene(targetId, true);
      return;
    }

    const scaledDtMs = dtMs * (this.engine.timing.timeScale || 1);
    const dtSec = scaledDtMs / 1000;
    this.elapsed += dtSec;

    // Save previous positions & reset per-step contact flags
    for (const node of this.nodes) {
      if (node.destroyed) continue;
      node.prevX = node.x;
      node.prevY = node.y;

      // Update CharacterBody2D coyote & jump buffer timers
      if (node.isOnFloor) {
        node.coyoteLeft = node.physics.coyoteTime ?? 0.12;
      } else {
        node.coyoteLeft = Math.max(0, node.coyoteLeft - dtSec);
      }

      if (node.jumpBufferLeft > 0) {
        node.jumpBufferLeft = Math.max(0, node.jumpBufferLeft - dtSec);
      }

      if (node.dashTimeLeft > 0) {
        node.dashTimeLeft = Math.max(0, node.dashTimeLeft - dtSec);
        const body = this.bodies.get(node.id);
        if (body && !body.isStatic) {
          Matter.Body.setVelocity(body, { x: node.dashVx, y: node.dashVy });
        }
      }

      node.isOnFloor = false;
      node.isOnWall = false;
      node.standingOnBodyId = null;
    }

    // Behaviors & moving platform carry
    this.updateBehaviors(dtSec);

    // Custom gravity scale per movable body
    for (const node of this.nodes) {
      if (node.destroyed || !node.physics.enabled) continue;
      if (node.physics.bodyType !== 'dynamic' && node.physics.bodyType !== 'character') continue;
      const body = this.bodies.get(node.id);
      if (!body) continue;
      if (node.physics.gravityScale !== 1) {
        const diff = node.physics.gravityScale - 1;
        Matter.Body.applyForce(body, body.position, {
          x: body.mass * this.engine.gravity.x * this.engine.gravity.scale * diff,
          y: body.mass * this.engine.gravity.y * this.engine.gravity.scale * diff,
        });
      }
    }

    // Sub-stepped physics for crisp, anti-tunneling collisions (Godot-style stability!)
    const substeps = Math.max(1, Math.min(4, this.activeScene.physics.substeps || 2));
    const subDt = dtMs / substeps;
    for (let s = 0; s < substeps; s++) {
      Matter.Engine.update(this.engine, subDt);
    }

    // Sync movable bodies back to nodes + consume buffered jumps immediately upon landing
    const { worldWidth, worldHeight } = this.activeScene.settings;
    for (const node of this.nodes) {
      if (node.destroyed) continue;
      const body = this.bodies.get(node.id);
      if (
        body &&
        (node.physics.bodyType === 'dynamic' || node.physics.bodyType === 'character')
      ) {
        node.x = body.position.x;
        node.y = body.position.y;
        node.rotation = (body.angle * 180) / Math.PI;

        // Execute buffered jump on landing!
        if (node.jumpBufferLeft > 0 && (node.isOnFloor || node.coyoteLeft > 0)) {
          Matter.Body.setVelocity(body, {
            x: body.velocity.x,
            y: -Math.abs(node.jumpBufferForce),
          });
          node.jumpBufferLeft = 0;
          node.coyoteLeft = 0;
          node.jumpsUsed = 1;
          this.spawnParticles(node.x, node.y + node.height / 2, 'dust', 7);
        }

        // Check out_of_bounds trigger
        if (
          node.x < -60 ||
          node.x > worldWidth + 60 ||
          node.y < -120 ||
          node.y > worldHeight + 60
        ) {
          for (const rule of this.activeScene.rules) {
            if (
              rule.enabled &&
              rule.trigger.type === 'out_of_bounds' &&
              this.matchesNodeOrClone(node.id, rule.trigger.nodeId)
            ) {
              this.executeRule(rule, { selfId: node.id });
            }
          }
        }
      }
    }

    // Continuous Event Sheet evaluation
    for (const rule of this.activeScene.rules) {
      if (!rule.enabled) continue;
      switch (rule.trigger.type) {
        case 'joystick_move':
          this.executeRule(rule);
          break;
        case 'button_hold':
          if (rule.trigger.buttonId && this.heldButtons.has(rule.trigger.buttonId)) {
            this.executeRule(rule);
          }
          break;
        case 'key_hold':
          if (rule.trigger.key && this.heldKeys.has(rule.trigger.key)) {
            this.executeRule(rule);
          }
          break;
        case 'every_frame':
          this.executeRule(rule);
          break;
        case 'timer': {
          const interval = Math.max(0.15, rule.trigger.intervalSec || 2);
          const acc = (this.timerAccum.get(rule.id) || 0) + dtSec;
          if (acc >= interval) {
            this.timerAccum.set(rule.id, acc - interval);
            this.executeRule(rule);
          } else {
            this.timerAccum.set(rule.id, acc);
          }
          break;
        }
      }
    }

    this.updateParticles(dtSec);
    this.updateCamera(dtSec);
  }

  private evaluateSingleCondition(cond: LogicCondition, ctx?: ExecContext): boolean {
    let raw = true;
    const resolveId = (id?: string) => {
      if (id === '__self__') return ctx?.selfId;
      if (id === '__other__') return ctx?.otherId;
      return id;
    };

    switch (cond.type) {
      case 'none':
        raw = true;
        break;
      case 'is_grounded': {
        const node = this.nodes.find((n) => n.id === resolveId(cond.nodeId));
        if (!node) {
          raw = false;
        } else if (node.physics.bodyType === 'character') {
          const maxJ = node.physics.maxJumps ?? 1;
          raw = node.isOnFloor || node.coyoteLeft > 0 || node.jumpsUsed < maxJ;
        } else {
          const body = this.bodies.get(node.id);
          raw = node.isOnFloor || Boolean(body && Math.abs(body.velocity.y) < 0.25);
        }
        break;
      }
      case 'is_on_wall': {
        const node = this.nodes.find((n) => n.id === resolveId(cond.nodeId));
        raw = Boolean(node?.isOnWall);
        break;
      }
      case 'is_falling': {
        const node = this.nodes.find((n) => n.id === resolveId(cond.nodeId));
        const body = node ? this.bodies.get(node.id) : undefined;
        raw = Boolean(node && body && !node.isOnFloor && body.velocity.y > 0.45);
        break;
      }
      case 'is_jumping': {
        const node = this.nodes.find((n) => n.id === resolveId(cond.nodeId));
        const body = node ? this.bodies.get(node.id) : undefined;
        raw = Boolean(node && body && !node.isOnFloor && body.velocity.y < -0.45);
        break;
      }
      case 'vel_x_gt': {
        const body = cond.nodeId ? this.bodies.get(resolveId(cond.nodeId) || '') : undefined;
        raw = Boolean(body && body.velocity.x > (cond.value ?? 0));
        break;
      }
      case 'vel_x_lt': {
        const body = cond.nodeId ? this.bodies.get(resolveId(cond.nodeId) || '') : undefined;
        raw = Boolean(body && body.velocity.x < (cond.value ?? 0));
        break;
      }
      case 'vel_y_gt': {
        const body = cond.nodeId ? this.bodies.get(resolveId(cond.nodeId) || '') : undefined;
        raw = Boolean(body && body.velocity.y > (cond.value ?? 0));
        break;
      }
      case 'vel_y_lt': {
        const body = cond.nodeId ? this.bodies.get(resolveId(cond.nodeId) || '') : undefined;
        raw = Boolean(body && body.velocity.y < (cond.value ?? 0));
        break;
      }
      case 'key_is_down': {
        raw = this.heldKeys.has(cond.key || 'Space');
        break;
      }
      case 'is_moving': {
        const body = cond.nodeId ? this.bodies.get(resolveId(cond.nodeId) || '') : undefined;
        raw = Boolean(body && Math.hypot(body.velocity.x, body.velocity.y) > 0.35);
        break;
      }
      case 'score_gte':
        raw = this.score >= (cond.value ?? 0);
        break;
      case 'score_lte':
        raw = this.score <= (cond.value ?? 0);
        break;
      case 'var_gte':
        raw = (this.variables.get(cond.varName || '')?.value ?? 0) >= (cond.value ?? 0);
        break;
      case 'var_lte':
        raw = (this.variables.get(cond.varName || '')?.value ?? 0) <= (cond.value ?? 0);
        break;
      case 'var_eq':
        raw = (this.variables.get(cond.varName || '')?.value ?? 0) === (cond.value ?? 0);
        break;
      case 'distance_lt': {
        const a = this.nodes.find((n) => n.id === resolveId(cond.nodeId) && !n.destroyed);
        const b = this.nodes.find((n) => n.id === resolveId(cond.otherNodeId) && !n.destroyed);
        raw = Boolean(a && b && Math.hypot(a.x - b.x, a.y - b.y) < (cond.value ?? 220));
        break;
      }
      case 'distance_gt': {
        const a = this.nodes.find((n) => n.id === resolveId(cond.nodeId) && !n.destroyed);
        const b = this.nodes.find((n) => n.id === resolveId(cond.otherNodeId) && !n.destroyed);
        raw = Boolean(a && b && Math.hypot(a.x - b.x, a.y - b.y) > (cond.value ?? 220));
        break;
      }
      case 'node_visible': {
        const node = this.nodes.find((n) => n.id === resolveId(cond.nodeId));
        raw = Boolean(node && !node.destroyed && node.visible);
        break;
      }
      default:
        raw = true;
    }

    return cond.invert ? !raw : raw;
  }

  private checkAllConditions(rule: LogicRule, ctx?: ExecContext): boolean {
    if (!this.evaluateSingleCondition(rule.condition, ctx)) return false;
    if (rule.conditions && rule.conditions.length > 0) {
      for (const c of rule.conditions) {
        if (!this.evaluateSingleCondition(c, ctx)) return false;
      }
    }
    return true;
  }

  private executeRule(rule: LogicRule, ctx?: ExecContext) {
    const passed = this.checkAllConditions(rule, ctx);
    if (!passed) {
      if (rule.triggerOnce) this.ruleFiredOnce.delete(rule.id);
      return;
    }

    if (rule.triggerOnce) {
      if (this.ruleFiredOnce.has(rule.id)) return;
      this.ruleFiredOnce.add(rule.id);
    }

    if (rule.cooldownSec && rule.cooldownSec > 0) {
      const last = this.ruleLastFired.get(rule.id) ?? -999;
      if (this.elapsed - last < rule.cooldownSec) return;
      this.ruleLastFired.set(rule.id, this.elapsed);
    }

    for (const action of rule.actions) {
      this.executeAction(action, ctx);
    }
  }

  private resolveTarget(id?: string, ctx?: ExecContext): RuntimeNode | undefined {
    if (!id) return undefined;
    if (id === '__self__' && ctx?.selfId) {
      return this.nodes.find((n) => n.id === ctx.selfId && !n.destroyed);
    }
    if (id === '__other__' && ctx?.otherId) {
      return this.nodes.find((n) => n.id === ctx.otherId && !n.destroyed);
    }
    return this.nodes.find((n) => n.id === id && !n.destroyed);
  }

  private executeAction(action: LogicAction, ctx?: ExecContext) {
    const target = this.resolveTarget(action.targetNodeId, ctx);
    const body = target ? this.bodies.get(target.id) : undefined;

    switch (action.type) {
      case 'jump':
      case 'double_jump': {
        if (!target) break;
        const strength = Math.abs(action.forceY ?? 13);
        const gravDir = this.engine.gravity.y < 0 ? 1 : -1;
        if (action.type === 'double_jump') {
          target.physics.maxJumps = Math.max(2, target.physics.maxJumps ?? 2);
        }
        if (target.physics.bodyType === 'character' && body && !body.isStatic) {
          const maxJ = target.physics.maxJumps ?? 1;
          if (target.isOnFloor || target.coyoteLeft > 0) {
            Matter.Body.setVelocity(body, { x: body.velocity.x, y: gravDir * strength });
            target.coyoteLeft = 0;
            target.jumpsUsed = 1;
            this.spawnParticles(target.x, target.y + target.height / 2, 'dust', 7);
          } else if (target.jumpsUsed < maxJ) {
            Matter.Body.setVelocity(body, { x: body.velocity.x, y: gravDir * strength * 0.92 });
            target.jumpsUsed += 1;
            this.spawnParticles(target.x, target.y + target.height / 2, 'sparks', 8);
          } else {
            target.jumpBufferLeft = target.physics.jumpBufferTime ?? 0.12;
            target.jumpBufferForce = strength;
          }
        } else if (body && !body.isStatic) {
          Matter.Body.setVelocity(body, { x: body.velocity.x, y: gravDir * strength });
        } else {
          target.y += gravDir * strength * 3;
        }
        break;
      }
      case 'patrol_toggle': {
        if (!target) break;
        const list = target.behaviors ?? [];
        const existing = list.find((b) => b.type === 'patrol');
        if (existing) {
          existing.enabled = !existing.enabled;
        } else {
          target.behaviors = [
            ...list,
            {
              id: `beh_rt_${Date.now()}`,
              type: 'patrol',
              enabled: true,
              axis: 'x',
              distance: action.amount ?? 100,
              speed: action.speed ?? 1.8,
            },
          ];
        }
        break;
      }
      case 'wall_jump': {
        if (!target || !body || body.isStatic) break;
        if (target.isOnWall) {
          const fy = Math.abs(action.forceY ?? 12);
          const fx = Math.abs(action.forceX ?? 8) * (target.wallNormalX || 1);
          Matter.Body.setVelocity(body, { x: fx, y: -fy });
          target.jumpsUsed = 1;
          this.spawnParticles(target.x, target.y, 'dust', 8);
        }
        break;
      }
      case 'dash': {
        if (!target) break;
        const power = Math.abs(action.speed ?? 13);
        const dir = target.flipX ? -1 : 1;
        target.dashTimeLeft = 0.14;
        target.dashVx = dir * power;
        target.dashVy = 0;
        if (body && !body.isStatic) {
          Matter.Body.setVelocity(body, { x: dir * power, y: 0 });
        }
        this.spawnParticles(target.x, target.y, 'sparks', 10);
        break;
      }
      case 'move_joystick': {
        if (!target || target.dashTimeLeft > 0) break;
        const axis = this.getCombinedAxis();
        const speed = action.speed ?? 5.5;
        if (Math.abs(axis.x) > 0.1) target.flipX = axis.x < 0;

        if (action.mode === 'topdown') {
          if (body && !body.isStatic) {
            const accel = target.physics.acceleration ?? 0.35;
            Matter.Body.setVelocity(body, {
              x: body.velocity.x + (axis.x * speed - body.velocity.x) * accel,
              y: body.velocity.y + (axis.y * speed - body.velocity.y) * accel,
            });
          } else {
            target.x += axis.x * speed;
            target.y += axis.y * speed;
          }
          if (Math.hypot(axis.x, axis.y) > 0.25 && target.physics.bodyType !== 'character') {
            const angleDeg = (Math.atan2(axis.y, axis.x) * 180) / Math.PI + 90;
            target.rotation = angleDeg;
            if (body) Matter.Body.setAngle(body, (angleDeg * Math.PI) / 180);
          }
        } else {
          // Godot CharacterBody2D crisp acceleration + air control!
          if (body && !body.isStatic) {
            const targetVx = axis.x * speed;
            const accel = target.isOnFloor
              ? target.physics.acceleration ?? 0.42
              : target.physics.airControl ?? 0.22;
            const nextVx =
              Math.abs(axis.x) > 0.05
                ? body.velocity.x + (targetVx - body.velocity.x) * accel
                : body.velocity.x * (target.isOnFloor ? 0.72 : 0.92);
            Matter.Body.setVelocity(body, { x: nextVx, y: body.velocity.y });
          } else {
            target.x += axis.x * speed;
          }
        }
        break;
      }
      case 'move_toward': {
        if (!target) break;
        const dest = this.resolveTarget(action.sourceNodeId, ctx);
        if (!dest) break;
        const dx = dest.x - target.x;
        const dy = dest.y - target.y;
        const d = Math.hypot(dx, dy);
        if (d < 4) break;
        const spd = action.speed ?? 3;
        target.flipX = dx < 0;
        if (body && !body.isStatic) {
          Matter.Body.setVelocity(body, {
            x: (dx / d) * spd,
            y: Math.abs(this.engine.gravity.y) < 0.05 ? (dy / d) * spd : body.velocity.y,
          });
        } else {
          target.x += (dx / d) * spd;
          target.y += (dy / d) * spd;
          if (body) Matter.Body.setPosition(body, { x: target.x, y: target.y });
        }
        break;
      }
      case 'move_velocity': {
        if (!target) break;
        const vx = action.forceX ?? 0;
        const vy = action.forceY ?? 0;
        if (body && !body.isStatic) {
          Matter.Body.setVelocity(body, { x: vx, y: vy });
        } else {
          target.x += vx;
          target.y += vy;
        }
        break;
      }
      case 'apply_force': {
        if (!target) break;
        const fx = action.forceX ?? 0;
        const fy = action.forceY ?? 0;
        if (body && !body.isStatic) {
          Matter.Body.setVelocity(body, {
            x: Math.max(-18, Math.min(18, body.velocity.x + fx)),
            y: Math.max(-22, Math.min(22, body.velocity.y + fy)),
          });
        } else {
          target.x += fx * 3;
          target.y += fy * 3;
        }
        break;
      }
      case 'knockback': {
        if (!target || !body || body.isStatic) break;
        const other = ctx?.otherId ? this.nodes.find((n) => n.id === ctx.otherId) : undefined;
        const dirX = other ? (target.x >= other.x ? 1 : -1) : target.flipX ? 1 : -1;
        const power = Math.abs(action.forceX ?? 9);
        Matter.Body.setVelocity(body, { x: dirX * power, y: -Math.abs(action.forceY ?? 7) });
        break;
      }
      case 'teleport': {
        if (!target) break;
        const nx = action.x ?? 100;
        const ny = action.y ?? 200;
        target.x = nx;
        target.y = ny;
        if (body) {
          Matter.Body.setPosition(body, { x: nx, y: ny });
          Matter.Body.setVelocity(body, { x: 0, y: 0 });
        }
        break;
      }
      case 'rotate': {
        if (!target) break;
        const delta = action.angle ?? 45;
        target.rotation = (target.rotation + delta) % 360;
        if (body) Matter.Body.setAngle(body, (target.rotation * Math.PI) / 180);
        break;
      }
      case 'set_color': {
        if (!target) break;
        target.color =
          !action.color || action.color === 'random'
            ? RANDOM_COLORS[Math.floor(Math.random() * RANDOM_COLORS.length)]
            : action.color;
        break;
      }
      case 'set_sprite': {
        if (!target) break;
        target.spriteId = action.spriteId || null;
        break;
      }
      case 'set_scale': {
        if (!target) break;
        const sc = Math.max(0.2, Math.min(4, action.scale ?? 1.2));
        target.scaleX = sc;
        target.scaleY = sc;
        break;
      }
      case 'set_visible': {
        if (!target) break;
        if (action.visibleMode === 'show') target.visible = true;
        else if (action.visibleMode === 'hide') target.visible = false;
        else target.visible = !target.visible;
        break;
      }
      case 'set_text': {
        if (!target) break;
        target.textContent = action.message ?? '';
        break;
      }
      case 'flash_hit': {
        if (!target) break;
        target.flashUntil = performance.now() + 180;
        break;
      }
      case 'spawn_particles': {
        const anchor =
          target ||
          (ctx?.otherId ? this.nodes.find((n) => n.id === ctx.otherId) : undefined) ||
          (ctx?.selfId ? this.nodes.find((n) => n.id === ctx.selfId) : undefined);
        const px = anchor ? anchor.x : this.cam.x;
        const py = anchor ? anchor.y : this.cam.y;
        this.spawnParticles(px, py, action.particlePreset || 'sparks', action.particleCount ?? 18);
        break;
      }
      case 'destroy': {
        if (!target) break;
        this.destroyRuntimeNode(target);
        break;
      }
      case 'destroy_other': {
        if (!ctx?.otherId) break;
        const other = this.nodes.find((n) => n.id === ctx.otherId);
        if (other) this.destroyRuntimeNode(other);
        break;
      }
      case 'spawn_clone': {
        const template = this.nodes.find((n) => n.id === action.targetNodeId);
        if (!template) break;
        const source = this.resolveTarget(action.sourceNodeId, ctx);
        const spawnPos = source
          ? getWorldTransform(source.id, this.nodes)
          : { x: this.cam.x, y: this.cam.y, rotation: 0 };

        this.cloneCounter += 1;
        const rawClone: GameNode = {
          ...JSON.parse(JSON.stringify(template)),
          id: `${template.id}_clone_${this.cloneCounter}`,
          parentId: null,
          x: spawnPos.x + (action.x ?? 0),
          y: spawnPos.y + (action.y ?? (source ? -source.height * 0.45 : 0)),
          visible: true,
        };
        const clone = this.createRuntimeNode(rawClone);
        clone.templateId = template.id;
        this.nodes.push(clone);
        this.createBodyForNode(clone);
        const cloneBody = this.bodies.get(clone.id);
        if (cloneBody && !cloneBody.isStatic) {
          let fx = action.forceX ?? 0;
          let fy = action.forceY ?? -12;
          // If firing horizontally and source is flipped, invert X automatically!
          if (source?.flipX && Math.abs(fx) > 0 && fy === 0) {
            fx = -Math.abs(fx);
          }
          Matter.Body.setVelocity(cloneBody, { x: fx, y: fy });
        }
        break;
      }
      case 'change_score': {
        this.score += action.amount ?? 1;
        this.emitHud();
        break;
      }
      case 'change_variable': {
        const key = action.varName || 'Vidas';
        const cur = this.variables.get(key) ?? { value: 0, showInHud: true };
        cur.value += action.amount ?? 1;
        this.variables.set(key, cur);
        this.emitHud();
        break;
      }
      case 'set_variable': {
        const key = action.varName || 'Vidas';
        const cur = this.variables.get(key) ?? { value: 0, showInHud: true };
        cur.value = action.amount ?? 0;
        this.variables.set(key, cur);
        this.emitHud();
        break;
      }
      case 'toggle_gravity': {
        const curY = this.engine.gravity.y;
        this.engine.gravity.y = Math.abs(curY) < 0.05 ? -1.35 : -curY;
        const nudge = this.engine.gravity.y > 0 ? 1.2 : -1.2;
        for (const n of this.nodes) {
          const b = this.bodies.get(n.id);
          if (b && !b.isStatic) {
            Matter.Body.setVelocity(b, { x: b.velocity.x, y: b.velocity.y + nudge });
          }
        }
        break;
      }
      case 'set_gravity': {
        if (typeof action.gravityX === 'number') this.engine.gravity.x = action.gravityX;
        if (typeof action.gravityY === 'number') this.engine.gravity.y = action.gravityY;
        break;
      }
      case 'set_collision': {
        if (!target || !body) break;
        const mode = action.collisionMode || 'toggle';
        const isDisabled = body.collisionFilter.mask === 0;
        const shouldDisable = mode === 'disable' || (mode === 'toggle' && !isDisabled);
        body.collisionFilter.mask = shouldDisable ? 0 : maskToBits(target.physics.collisionMask);
        body.isSensor = shouldDisable ? true : target.physics.isSensor;
        break;
      }
      case 'set_time_scale': {
        this.engine.timing.timeScale = Math.max(0.15, Math.min(2, action.timeScale ?? 0.35));
        break;
      }
      case 'camera_center': {
        if (target) {
          const w = getWorldTransform(target.id, this.nodes);
          const smooth = action.cameraSmooth ?? 0.2;
          this.cam.followNodeId = target.id;
          this.cam.smoothness = smooth;
          if (smooth >= 0.99) {
            this.cam.x = w.x + this.cam.offsetX;
            this.cam.y = w.y + this.cam.offsetY;
          } else {
            this.cam.x += (w.x + this.cam.offsetX - this.cam.x) * smooth;
            this.cam.y += (w.y + this.cam.offsetY - this.cam.y) * smooth;
          }
          this.clampCamera();
        } else if (typeof action.x === 'number' || typeof action.y === 'number') {
          this.cam.followNodeId = null;
          if (typeof action.x === 'number') this.cam.x = action.x;
          if (typeof action.y === 'number') this.cam.y = action.y;
          this.clampCamera();
        }
        break;
      }
      case 'camera_zoom': {
        this.cam.zoom = Math.max(0.4, Math.min(2.5, action.cameraZoom ?? 1.2));
        this.clampCamera();
        break;
      }
      case 'camera_shake': {
        this.shakeIntensity = Math.max(2, action.shakeIntensity ?? 10);
        this.shakeTimeLeft = Math.max(0.1, action.shakeDuration ?? 0.35);
        break;
      }
      case 'camera_stop_follow': {
        this.cam.followNodeId = null;
        break;
      }
      case 'change_scene': {
        if (action.sceneId) this.pendingSceneSwitch = action.sceneId;
        break;
      }
      case 'next_scene': {
        const idx = this.project.scenes.findIndex((s) => s.id === this.activeScene.id);
        const next = this.project.scenes[idx + 1];
        if (next) {
          this.pendingSceneSwitch = next.id;
        } else {
          this.callbacks.onMessage('Última fase concluída!');
        }
        break;
      }
      case 'restart_scene': {
        this.pendingSceneSwitch = this.activeScene.id;
        break;
      }
      case 'play_sound': {
        playSfx(action.sound || 'click');
        break;
      }
      case 'show_message': {
        if (action.message) this.callbacks.onMessage(action.message);
        break;
      }
    }
  }

  // --- RENDER WITH PARALLAX, 2D CAMERA & PARTICLES ---

  private render() {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const { width, height, backgroundColor, backdrop } = this.activeScene.settings;

    ctx.clearRect(0, 0, width, height);
    drawBackdrop(ctx, backdrop || 'none', backgroundColor, width, height, this.cam.x, this.cam.y);

    const shakeX =
      this.shakeTimeLeft > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const shakeY =
      this.shakeTimeLeft > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;

    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(this.cam.zoom || 1, this.cam.zoom || 1);
    ctx.translate(-this.cam.x, -this.cam.y);

    const visibleNodes = this.nodes
      .filter((n) => !n.destroyed && isNodeEffectivelyVisible(n.id, this.nodes))
      .sort((a, b) => a.zIndex - b.zIndex);

    const now = performance.now();

    for (const node of visibleNodes) {
      const world = getWorldTransform(node.id, this.nodes);
      const w = node.width * world.scaleX;
      const h = node.height * world.scaleY;
      const flashing = Boolean(node.flashUntil && now < node.flashUntil);

      ctx.save();
      ctx.globalAlpha = flashing ? 0.55 : node.opacity;
      ctx.translate(world.x, world.y);
      ctx.rotate((world.rotation * Math.PI) / 180);

      if (node.type === 'ui_button') {
        ctx.scale(flashing ? 0.95 : 1, flashing ? 0.95 : 1);
        ctx.fillStyle = node.color;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-w / 2, -h / 2, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.buttonText || node.name, 0, 1);
      } else if (node.type === 'text') {
        ctx.fillStyle = node.color || '#f8fafc';
        ctx.font = `700 ${node.fontSize ?? 16}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.textContent || node.name, 0, 0);
      } else if (node.spriteId && this.images.has(node.spriteId)) {
        const spr = this.project.sprites.find((s) => s.id === node.spriteId);
        const imgs = this.images.get(node.spriteId)!;
        const frameIdx =
          node.animPlaying && imgs.length > 1
            ? Math.floor(this.elapsed * Math.max(1, node.animFps)) % imgs.length
            : 0;
        const img = imgs[frameIdx];
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.imageSmoothingEnabled = !(spr?.pixelated ?? true);
          if (node.flipX) ctx.scale(-1, 1);
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
        } else {
          ctx.fillStyle = node.color;
          ctx.fillRect(-w / 2, -h / 2, w, h);
        }
      } else if (node.type !== 'empty') {
        ctx.fillStyle = node.color;
        if (node.physics.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(w, h) / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-w / 2, -h / 2, w, h);
          if (node.type === 'platform') {
            ctx.fillStyle = node.physics.oneWay
              ? 'rgba(56, 189, 248, 0.5)'
              : 'rgba(255, 255, 255, 0.16)';
            ctx.fillRect(-w / 2, -h / 2, w, Math.min(4, h / 4));
            ctx.strokeStyle = 'rgba(0,0,0,0.35)';
            ctx.lineWidth = 1;
            ctx.strokeRect(-w / 2, -h / 2, w, h);
          }
        }
      }

      ctx.restore();
    }

    // Render live Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Debug Physics Colliders
    if (this.activeScene.physics.debugColliders) {
      ctx.save();
      ctx.lineWidth = 1.5;
      for (const body of Matter.Composite.allBodies(this.engine.world)) {
        if (body.label.startsWith('wall_')) continue;
        ctx.strokeStyle = body.isSensor ? '#eab308' : body.isStatic ? '#478cbf' : '#22c55e';
        const verts = body.vertices;
        ctx.beginPath();
        ctx.moveTo(verts[0].x, verts[0].y);
        for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
