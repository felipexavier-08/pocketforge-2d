export type NodeType = 'sprite' | 'platform' | 'ui_button' | 'trigger' | 'text' | 'empty';

export type PhysicsBodyType = 'character' | 'dynamic' | 'static' | 'kinematic';
export type ColliderShape = 'box' | 'circle';
export type CollisionLayer = 'world' | 'player' | 'enemy' | 'projectile' | 'collectible';

export interface PhysicsConfig {
  enabled: boolean;
  bodyType: PhysicsBodyType;
  shape: ColliderShape;
  collisionLayer: CollisionLayer;
  collisionMask: CollisionLayer[];
  mass: number;
  friction: number;
  frictionAir: number;
  restitution: number;
  fixedRotation: boolean;
  isSensor: boolean;
  oneWay?: boolean; // Pass-through from below, solid on top (Godot One-Way Collision)
  gravityScale: number;
  // CharacterBody2D pro settings (Godot-style)
  maxJumps?: number; // 1 = normal, 2 = double jump, 3 = triple
  coyoteTime?: number; // seconds (e.g. 0.12)
  jumpBufferTime?: number; // seconds (e.g. 0.12)
  acceleration?: number; // 0.1 .. 1.0 snappy ground control
  airControl?: number; // 0.1 .. 1.0 air control
}

// GDevelop-inspired built-in Behaviors per object
export type BehaviorType = 'patrol' | 'float_sine' | 'spin' | 'destroy_outside' | 'chase_player';

export interface NodeBehavior {
  id: string;
  type: BehaviorType;
  enabled: boolean;
  axis?: 'x' | 'y';
  distance?: number; // px for patrol / float / aggro range
  speed?: number; // px/s or deg/s
  targetNodeId?: string; // for chase_player
}

export interface GameNode {
  id: string;
  name: string;
  parentId: string | null;
  type: NodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  scaleX: number;
  scaleY: number;
  zIndex: number;
  visible: boolean;
  opacity: number;
  color: string;
  spriteId: string | null;
  animFps: number;
  animPlaying: boolean;
  flipX: boolean;
  buttonText?: string;
  textContent?: string; // for 'text' (Label2D) nodes
  fontSize?: number;
  tag?: string;
  physics: PhysicsConfig;
  behaviors?: NodeBehavior[];
}

export interface SpriteAsset {
  id: string;
  name: string;
  width: number;
  height: number;
  pixelated: boolean;
  frames: string[]; // PNG data URLs
}

export type ControlPadType = 'joystick' | 'dpad' | 'none';

export interface VirtualButtonConfig {
  id: string;
  label: string;
  color: string;
  keyBinding: string;
  xPercent: number;
  yPercent: number;
  size: number;
}

export interface MobileControlsConfig {
  enabled: boolean;
  padType: ControlPadType;
  padXPercent: number;
  padYPercent: number;
  padSize: number;
  opacity: number;
  buttons: VirtualButtonConfig[];
}

export interface WorldPhysicsConfig {
  gravityX: number;
  gravityY: number;
  timeScale: number;
  substeps: number; // 1..4 physics substeps per frame for anti-tunneling
  worldBounds: boolean;
  debugColliders: boolean;
}

export type CameraFollowMode = 'both' | 'horizontal' | 'vertical';

export interface CameraConfig {
  x: number;
  y: number;
  zoom: number;
  followNodeId: string | null;
  followMode: CameraFollowMode;
  smoothness: number;
  offsetX: number;
  offsetY: number;
  deadzoneX: number;
  deadzoneY: number;
  clampToBounds: boolean;
}

export type ViewportOrientation = 'portrait' | 'landscape';
export type BackdropStyle = 'none' | 'stars' | 'hills' | 'dungeon' | 'cyber_grid';

export interface SceneSettings {
  backgroundColor: string;
  backdrop: BackdropStyle;
  orientation: ViewportOrientation;
  width: number;
  height: number;
  worldWidth: number;
  worldHeight: number;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;
  showScoreHud: boolean;
}

export interface GameVariable {
  id: string;
  name: string;
  value: number;
  showInHud: boolean;
}

// --- GDEVELOP-GRADE EVENT SHEET & BLOCK PROGRAMMING ---

export type TriggerType =
  | 'button_press'
  | 'button_hold'
  | 'button_release'
  | 'screen_tap'
  | 'node_click'
  | 'joystick_move'
  | 'key_press'
  | 'key_hold'
  | 'key_release'
  | 'collision'
  | 'collision_overlap'
  | 'collision_exit'
  | 'collision_layer'
  | 'out_of_bounds'
  | 'start'
  | 'every_frame'
  | 'timer';

export interface LogicTrigger {
  type: TriggerType;
  buttonId?: string;
  nodeId?: string;
  otherNodeId?: string;
  otherLayer?: CollisionLayer;
  key?: string;
  alsoScreenTap?: boolean; // Trigger on key press OR screen tap (mobile + PC!)
  intervalSec?: number;
}

export type ConditionType =
  | 'none'
  | 'is_grounded'
  | 'is_falling'
  | 'is_jumping'
  | 'is_on_wall'
  | 'is_moving'
  | 'vel_x_gt'
  | 'vel_x_lt'
  | 'vel_y_gt'
  | 'vel_y_lt'
  | 'key_is_down'
  | 'score_gte'
  | 'score_lte'
  | 'var_gte'
  | 'var_lte'
  | 'var_eq'
  | 'distance_lt'
  | 'distance_gt'
  | 'node_visible';

export interface LogicCondition {
  id?: string;
  type: ConditionType;
  invert?: boolean;
  nodeId?: string;
  otherNodeId?: string;
  key?: string;
  varName?: string;
  value?: number;
}

export type ParticlePreset = 'explosion' | 'sparks' | 'dust' | 'coins' | 'confetti';

export type ActionType =
  | 'jump'
  | 'double_jump'
  | 'wall_jump'
  | 'dash'
  | 'move_joystick'
  | 'move_toward'
  | 'patrol_toggle'
  | 'move_velocity'
  | 'apply_force'
  | 'knockback'
  | 'teleport'
  | 'rotate'
  | 'set_color'
  | 'set_sprite'
  | 'set_scale'
  | 'set_visible'
  | 'set_text'
  | 'flash_hit'
  | 'spawn_particles'
  | 'destroy'
  | 'destroy_other'
  | 'spawn_clone'
  | 'change_score'
  | 'change_variable'
  | 'set_variable'
  | 'toggle_gravity'
  | 'set_gravity'
  | 'set_collision'
  | 'set_time_scale'
  | 'camera_center'
  | 'camera_zoom'
  | 'camera_shake'
  | 'camera_stop_follow'
  | 'change_scene'
  | 'next_scene'
  | 'restart_scene'
  | 'play_sound'
  | 'show_message';

export type SoundEffectType = 'jump' | 'coin' | 'boom' | 'click' | 'laser' | 'win';

export interface LogicAction {
  id: string;
  type: ActionType;
  targetNodeId?: string;
  sourceNodeId?: string;
  spriteId?: string;
  forceX?: number;
  forceY?: number;
  speed?: number;
  mode?: 'platformer' | 'topdown';
  angle?: number;
  x?: number;
  y?: number;
  scale?: number;
  color?: string;
  visibleMode?: 'show' | 'hide' | 'toggle';
  collisionMode?: 'enable' | 'disable' | 'toggle';
  amount?: number;
  varName?: string;
  gravityX?: number;
  gravityY?: number;
  timeScale?: number;
  cameraZoom?: number;
  cameraSmooth?: number;
  shakeIntensity?: number;
  shakeDuration?: number;
  sceneId?: string;
  sound?: SoundEffectType;
  message?: string;
  particlePreset?: ParticlePreset;
  particleCount?: number;
}

export type UncertainField = 'trigger' | 'condition' | 'action';

export interface LogicRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerOnce?: boolean;
  cooldownSec?: number;
  sourcePrompt?: string;
  parsedSummary?: string;
  uncertainFields?: UncertainField[];
  uncertainNote?: string;
  trigger: LogicTrigger;
  condition: LogicCondition;
  conditions?: LogicCondition[];
  actions: LogicAction[];
}

export interface GameScene {
  id: string;
  name: string;
  settings: SceneSettings;
  physics: WorldPhysicsConfig;
  camera: CameraConfig;
  controls: MobileControlsConfig;
  nodes: GameNode[];
  rules: LogicRule[];
}

export type GameGenre =
  | 'platformer'
  | 'topdown_rpg'
  | 'space_shooter'
  | 'physics_puzzle'
  | 'endless_runner'
  | 'blank';

export interface GameProject {
  id: string;
  name: string;
  genre: GameGenre;
  updatedAt: number;
  activeSceneId: string;
  variables: GameVariable[];
  sprites: SpriteAsset[];
  scenes: GameScene[];
}

export interface WorldTransform {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export type ActiveTab =
  | 'scene'
  | 'hierarchy'
  | 'inspector'
  | 'logic'
  | 'sprites'
  | 'controls';
