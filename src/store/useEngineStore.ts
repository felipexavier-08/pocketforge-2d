import { create } from 'zustand';
import {
  ActiveTab,
  BehaviorType,
  CameraConfig,
  GameGenre,
  GameNode,
  GameProject,
  GameScene,
  GameVariable,
  LogicRule,
  MobileControlsConfig,
  NodeBehavior,
  NodeType,
  SceneSettings,
  SpriteAsset,
  ViewportOrientation,
  VirtualButtonConfig,
  WorldPhysicsConfig,
} from '../types/engine';
import {
  createBlankScene,
  createGenreProject,
  defaultCamera,
  defaultPhysics,
} from '../engine/templates';
import {
  collectDescendants,
  getWorldTransform,
  isDescendantOf,
  worldToLocalPosition,
} from '../engine/hierarchy';

const PROJECTS_STORAGE_KEY = 'pocketforge2d_projects_v3';
const ACTIVE_PROJECT_KEY = 'pocketforge2d_active_project_v3';
const AI_KEY_STORAGE = 'pocketforge2d_ai_settings_v1';

export interface AISettings {
  enabled: boolean;
  provider: 'gemini' | 'openai';
  apiKey: string;
  model: string;
}

export type MainWorkspace = 'scene' | 'events' | 'sprites';
export type AxisLock = 'none' | 'x' | 'y';
export type MobileDrawer = 'none' | 'tree' | 'inspector';

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeProject(raw: unknown): GameProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.scenes) && obj.scenes.length > 0) {
    const proj = obj as unknown as GameProject;
    proj.scenes = proj.scenes.map((sc) => ({
      ...sc,
      settings: {
        ...sc.settings,
        backdrop: sc.settings.backdrop ?? 'none',
        worldWidth: sc.settings.worldWidth ?? sc.settings.width,
        worldHeight: sc.settings.worldHeight ?? sc.settings.height,
      },
      physics: {
        ...sc.physics,
        substeps: sc.physics.substeps ?? 2,
      },
      camera: sc.camera ?? defaultCamera(sc.settings.width, sc.settings.height),
      nodes: sc.nodes.map((n) => ({
        ...n,
        behaviors: n.behaviors ?? [],
        physics: defaultPhysics(n.physics),
      })),
    }));
    proj.variables = proj.variables ?? [];
    proj.activeSceneId = proj.scenes.some((s) => s.id === proj.activeSceneId)
      ? proj.activeSceneId
      : proj.scenes[0].id;
    return proj;
  }
  return null;
}

function loadSavedProjects(): GameProject[] {
  if (typeof window === 'undefined') return [createGenreProject('platformer')];
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as unknown[];
      const valid = list.map(normalizeProject).filter((p): p is GameProject => Boolean(p));
      if (valid.length > 0) return valid;
    }
  } catch {
    // ignore
  }
  return [createGenreProject('platformer')];
}

function saveProjectsList(projects: GameProject[], activeId: string) {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeId);
  } catch {
    // quota
  }
}

function loadAISettings(): AISettings {
  if (typeof window === 'undefined') {
    return { enabled: false, provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' };
  }
  try {
    const raw = localStorage.getItem(AI_KEY_STORAGE);
    if (raw) return JSON.parse(raw) as AISettings;
  } catch {
    // ignore
  }
  return { enabled: false, provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' };
}

export function getActiveSceneFrom(project: GameProject): GameScene {
  return project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
}

interface EngineState {
  viewMode: 'launcher' | 'editor';
  mainWorkspace: MainWorkspace;
  mobileDrawer: MobileDrawer;
  savedProjects: GameProject[];
  project: GameProject;
  selectedNodeId: string | null;
  selectedSpriteId: string | null;
  activeTab: ActiveTab;
  isPlaying: boolean;
  playKey: number;
  zoom: number;
  editorTool: 'select' | 'pan';
  axisLock: AxisLock;
  showGizmos: boolean;
  editorPanX: number;
  editorPanY: number;
  toast: string | null;
  aiSettings: AISettings;
  history: GameProject[];
  future: GameProject[];

  // Navigation & Launcher
  setViewMode: (mode: 'launcher' | 'editor') => void;
  setMainWorkspace: (ws: MainWorkspace) => void;
  setMobileDrawer: (drawer: MobileDrawer) => void;
  openProject: (projectId: string) => void;
  createNewProject: (
    genre: GameGenre,
    name?: string,
    orientation?: ViewportOrientation
  ) => void;
  deleteSavedProject: (projectId: string) => void;
  duplicateSavedProject: (projectId: string) => void;
  importProjectJson: (json: string) => boolean;

  // UI & Viewport Controls
  setActiveTab: (tab: ActiveTab) => void;
  selectNode: (id: string | null) => void;
  selectSprite: (id: string | null) => void;
  setPlaying: (playing: boolean) => void;
  restartPlay: () => void;
  setZoom: (zoom: number) => void;
  setEditorTool: (tool: 'select' | 'pan') => void;
  setAxisLock: (lock: AxisLock) => void;
  toggleGizmos: () => void;
  setEditorPan: (x: number, y: number) => void;
  centerEditorOnNode: (nodeId: string) => void;
  resetEditorView: () => void;
  showToast: (msg: string) => void;
  setAISettings: (settings: Partial<AISettings>) => void;
  pushHistorySnapshot: () => void;
  undo: () => void;
  redo: () => void;

  // Project & Scenes
  setProjectName: (name: string) => void;
  setActiveScene: (sceneId: string) => void;
  addScene: (name?: string) => void;
  duplicateScene: (sceneId: string) => void;
  deleteScene: (sceneId: string) => void;
  renameScene: (sceneId: string, name: string) => void;

  // Variables
  addVariable: (name: string, value: number) => void;
  updateVariable: (id: string, patch: Partial<GameVariable>) => void;
  deleteVariable: (id: string) => void;

  // Scene, Physics & Camera
  updateScene: (patch: Partial<SceneSettings>) => void;
  toggleOrientation: () => void;
  updateWorldPhysics: (patch: Partial<WorldPhysicsConfig>) => void;
  updateCamera: (patch: Partial<CameraConfig>) => void;

  // Nodes, Hierarchy & Behaviors
  addNode: (type: NodeType, opts?: Partial<GameNode>) => GameNode;
  updateNode: (id: string, patch: Partial<GameNode>, recordHistory?: boolean) => void;
  updateNodePhysics: (id: string, patch: Partial<GameNode['physics']>) => void;
  addNodeBehavior: (nodeId: string, type: BehaviorType) => void;
  updateNodeBehavior: (nodeId: string, behaviorId: string, patch: Partial<NodeBehavior>) => void;
  deleteNodeBehavior: (nodeId: string, behaviorId: string) => void;
  deleteNode: (id: string) => void;
  duplicateNode: (id: string) => void;
  reparentNode: (nodeId: string, newParentId: string | null) => void;

  // Sprites
  addSprite: (sprite: SpriteAsset) => void;
  updateSprite: (id: string, patch: Partial<SpriteAsset>) => void;
  deleteSprite: (id: string) => void;

  // Mobile Controls
  updateControls: (patch: Partial<MobileControlsConfig>) => void;
  addVirtualButton: () => void;
  updateVirtualButton: (id: string, patch: Partial<VirtualButtonConfig>) => void;
  deleteVirtualButton: (id: string) => void;

  // Logic Rules
  addRule: (rule: LogicRule) => void;
  updateRule: (id: string, patch: Partial<LogicRule>) => void;
  deleteRule: (id: string) => void;
  duplicateRule: (id: string) => void;
}

const initialSaved = loadSavedProjects();
const initialProject = initialSaved[0];
const initialScene = getActiveSceneFrom(initialProject);

export const useEngineStore = create<EngineState>((set, get) => {
  const commit = (nextProject: GameProject, recordHistory = true) => {
    const updated: GameProject = { ...nextProject, updatedAt: Date.now() };
    const prev = get().project;
    const nextHistory = recordHistory ? [...get().history.slice(-24), prev] : get().history;
    const nextFuture = recordHistory ? [] : get().future;
    const exists = get().savedProjects.some((p) => p.id === updated.id);
    const nextSaved = exists
      ? get().savedProjects.map((p) => (p.id === updated.id ? updated : p))
      : [updated, ...get().savedProjects];
    saveProjectsList(nextSaved, updated.id);
    set({
      project: updated,
      savedProjects: nextSaved,
      history: nextHistory,
      future: nextFuture,
    });
  };

  const patchActiveScene = (
    updater: (scene: GameScene) => GameScene,
    recordHistory = true
  ) => {
    const proj = get().project;
    const nextScenes = proj.scenes.map((sc) =>
      sc.id === proj.activeSceneId ? updater(sc) : sc
    );
    commit({ ...proj, scenes: nextScenes }, recordHistory);
  };

  return {
    viewMode: 'launcher',
    mainWorkspace: 'scene',
    mobileDrawer: 'none',
    savedProjects: initialSaved,
    project: initialProject,
    selectedNodeId: initialScene.nodes[0]?.id ?? null,
    selectedSpriteId: initialProject.sprites[0]?.id ?? null,
    activeTab: 'scene',
    isPlaying: false,
    playKey: 0,
    zoom: 1,
    editorTool: 'select',
    axisLock: 'none',
    showGizmos: true,
    editorPanX: initialScene.camera.x,
    editorPanY: initialScene.camera.y,
    toast: null,
    aiSettings: loadAISettings(),
    history: [],
    future: [],

    setViewMode: (viewMode) => set({ viewMode, isPlaying: false, mobileDrawer: 'none' }),
    setMainWorkspace: (mainWorkspace) =>
      set((s) => ({
        mainWorkspace,
        activeTab: mainWorkspace === 'sprites' ? 'sprites' : mainWorkspace === 'events' ? 'logic' : 'scene',
        isPlaying: mainWorkspace !== 'scene' ? false : s.isPlaying,
        mobileDrawer: 'none',
      })),
    setMobileDrawer: (mobileDrawer) => set({ mobileDrawer }),

    openProject: (projectId) => {
      const target = get().savedProjects.find((p) => p.id === projectId);
      if (!target) return;
      const sc = getActiveSceneFrom(target);
      saveProjectsList(get().savedProjects, target.id);
      set({
        project: target,
        viewMode: 'editor',
        mainWorkspace: 'scene',
        mobileDrawer: 'none',
        selectedNodeId: sc.nodes[0]?.id ?? null,
        selectedSpriteId: target.sprites[0]?.id ?? null,
        activeTab: 'scene',
        isPlaying: false,
        history: [],
        future: [],
        zoom: 1,
        editorPanX: sc.camera.x,
        editorPanY: sc.camera.y,
      });
    },

    createNewProject: (genre, name, orientation) => {
      const fresh = createGenreProject(genre, name, orientation);
      const nextSaved = [fresh, ...get().savedProjects];
      saveProjectsList(nextSaved, fresh.id);
      const sc = getActiveSceneFrom(fresh);
      set({
        savedProjects: nextSaved,
        project: fresh,
        viewMode: 'editor',
        mainWorkspace: 'scene',
        mobileDrawer: 'none',
        selectedNodeId: sc.nodes[0]?.id ?? null,
        selectedSpriteId: fresh.sprites[0]?.id ?? null,
        activeTab: 'scene',
        isPlaying: false,
        history: [],
        future: [],
        zoom: 1,
        editorPanX: sc.camera.x,
        editorPanY: sc.camera.y,
      });
      get().showToast(`Projeto "${fresh.name}" criado.`);
    },

    deleteSavedProject: (projectId) => {
      const remaining = get().savedProjects.filter((p) => p.id !== projectId);
      const nextList = remaining.length > 0 ? remaining : [createGenreProject('platformer')];
      const nextActive = get().project.id === projectId ? nextList[0] : get().project;
      saveProjectsList(nextList, nextActive.id);
      set({ savedProjects: nextList, project: nextActive });
      get().showToast('Projeto excluído.');
    },

    duplicateSavedProject: (projectId) => {
      const orig = get().savedProjects.find((p) => p.id === projectId);
      if (!orig) return;
      const copy: GameProject = {
        ...JSON.parse(JSON.stringify(orig)),
        id: uid('proj'),
        name: `${orig.name} (Cópia)`,
        updatedAt: Date.now(),
      };
      const nextSaved = [copy, ...get().savedProjects];
      saveProjectsList(nextSaved, get().project.id);
      set({ savedProjects: nextSaved });
      get().showToast('Projeto duplicado.');
    },

    importProjectJson: (json) => {
      try {
        const raw = JSON.parse(json);
        const normalized = normalizeProject(raw);
        if (!normalized) return false;
        normalized.id = uid('proj');
        normalized.updatedAt = Date.now();
        const nextSaved = [normalized, ...get().savedProjects];
        saveProjectsList(nextSaved, normalized.id);
        const sc = getActiveSceneFrom(normalized);
        set({
          savedProjects: nextSaved,
          project: normalized,
          viewMode: 'editor',
          mainWorkspace: 'scene',
          mobileDrawer: 'none',
          selectedNodeId: sc.nodes[0]?.id ?? null,
          selectedSpriteId: normalized.sprites[0]?.id ?? null,
          isPlaying: false,
          history: [],
          future: [],
          editorPanX: sc.camera.x,
          editorPanY: sc.camera.y,
        });
        get().showToast('Projeto importado.');
        return true;
      } catch {
        return false;
      }
    },

    setActiveTab: (activeTab) =>
      set({
        activeTab,
        mainWorkspace:
          activeTab === 'sprites' ? 'sprites' : activeTab === 'logic' ? 'events' : 'scene',
      }),
    selectNode: (selectedNodeId) => set({ selectedNodeId }),
    selectSprite: (selectedSpriteId) => set({ selectedSpriteId }),
    setPlaying: (isPlaying) =>
      set((s) => ({
        isPlaying,
        mainWorkspace: isPlaying ? 'scene' : s.mainWorkspace,
        mobileDrawer: 'none',
        playKey: isPlaying ? s.playKey + 1 : s.playKey,
      })),
    restartPlay: () => set((s) => ({ isPlaying: true, playKey: s.playKey + 1 })),
    setZoom: (zoom) => set({ zoom: Math.max(0.25, Math.min(2.5, zoom)) }),
    setEditorTool: (editorTool) => set({ editorTool }),
    setAxisLock: (axisLock) => set({ axisLock }),
    toggleGizmos: () => set((s) => ({ showGizmos: !s.showGizmos })),
    setEditorPan: (editorPanX, editorPanY) => set({ editorPanX, editorPanY }),

    centerEditorOnNode: (nodeId) => {
      const sc = getActiveSceneFrom(get().project);
      const node = sc.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const w = getWorldTransform(node.id, sc.nodes);
      set({ editorPanX: Math.round(w.x), editorPanY: Math.round(w.y), selectedNodeId: node.id });
    },

    resetEditorView: () => {
      const sc = getActiveSceneFrom(get().project);
      set({ zoom: 1, editorPanX: sc.camera.x, editorPanY: sc.camera.y });
    },

    showToast: (toast) => {
      set({ toast });
      setTimeout(() => {
        if (get().toast === toast) set({ toast: null });
      }, 2400);
    },

    setAISettings: (patch) => {
      const next = { ...get().aiSettings, ...patch };
      try {
        localStorage.setItem(AI_KEY_STORAGE, JSON.stringify(next));
      } catch {
        // ignore
      }
      set({ aiSettings: next });
    },

    pushHistorySnapshot: () => {
      const prev = get().project;
      set((s) => ({
        history: [...s.history.slice(-24), JSON.parse(JSON.stringify(prev))],
        future: [],
      }));
    },

    undo: () => {
      const hist = get().history;
      if (hist.length === 0) return;
      const current = get().project;
      const previous = hist[hist.length - 1];
      const nextSaved = get().savedProjects.map((p) => (p.id === previous.id ? previous : p));
      saveProjectsList(nextSaved, previous.id);
      set({
        project: previous,
        savedProjects: nextSaved,
        history: hist.slice(0, -1),
        future: [current, ...get().future.slice(0, 24)],
        isPlaying: false,
      });
    },

    redo: () => {
      const fut = get().future;
      if (fut.length === 0) return;
      const current = get().project;
      const next = fut[0];
      const nextSaved = get().savedProjects.map((p) => (p.id === next.id ? next : p));
      saveProjectsList(nextSaved, next.id);
      set({
        project: next,
        savedProjects: nextSaved,
        history: [...get().history.slice(-24), current],
        future: fut.slice(1),
        isPlaying: false,
      });
    },

    setProjectName: (name) => commit({ ...get().project, name }),

    setActiveScene: (sceneId) => {
      const proj = get().project;
      const target = proj.scenes.find((s) => s.id === sceneId);
      if (!target) return;
      commit({ ...proj, activeSceneId: sceneId }, false);
      set({
        selectedNodeId: target.nodes[0]?.id ?? null,
        isPlaying: false,
        editorPanX: target.camera.x,
        editorPanY: target.camera.y,
        zoom: 1,
      });
    },

    addScene: (name) => {
      const proj = get().project;
      const current = getActiveSceneFrom(proj);
      const newScene = createBlankScene(
        uid('scene'),
        name?.trim() || `Fase ${proj.scenes.length + 1}`,
        current.settings.orientation
      );
      commit({ ...proj, activeSceneId: newScene.id, scenes: [...proj.scenes, newScene] });
      set({
        selectedNodeId: newScene.nodes[0]?.id ?? null,
        editorPanX: newScene.camera.x,
        editorPanY: newScene.camera.y,
        zoom: 1,
      });
      get().showToast(`Fase "${newScene.name}" criada.`);
    },

    duplicateScene: (sceneId) => {
      const proj = get().project;
      const orig = proj.scenes.find((s) => s.id === sceneId);
      if (!orig) return;
      const copy: GameScene = {
        ...JSON.parse(JSON.stringify(orig)),
        id: uid('scene'),
        name: `${orig.name} (Cópia)`,
      };
      commit({ ...proj, activeSceneId: copy.id, scenes: [...proj.scenes, copy] });
      get().showToast('Fase duplicada.');
    },

    deleteScene: (sceneId) => {
      const proj = get().project;
      if (proj.scenes.length <= 1) {
        get().showToast('O projeto precisa ter pelo menos 1 fase.');
        return;
      }
      const remaining = proj.scenes.filter((s) => s.id !== sceneId);
      const nextActive = proj.activeSceneId === sceneId ? remaining[0].id : proj.activeSceneId;
      commit({ ...proj, activeSceneId: nextActive, scenes: remaining });
    },

    renameScene: (sceneId, name) => {
      const proj = get().project;
      commit({
        ...proj,
        scenes: proj.scenes.map((s) => (s.id === sceneId ? { ...s, name } : s)),
      });
    },

    addVariable: (name, value) => {
      const proj = get().project;
      const clean = name.trim();
      if (!clean) return;
      const variable: GameVariable = { id: uid('var'), name: clean, value, showInHud: true };
      commit({ ...proj, variables: [...proj.variables, variable] });
    },

    updateVariable: (id, patch) => {
      const proj = get().project;
      commit({
        ...proj,
        variables: proj.variables.map((v) => (v.id === id ? { ...v, ...patch } : v)),
      });
    },

    deleteVariable: (id) => {
      const proj = get().project;
      commit({ ...proj, variables: proj.variables.filter((v) => v.id !== id) });
    },

    updateScene: (patch) =>
      patchActiveScene((sc) => {
        const nextSettings = { ...sc.settings, ...patch };
        nextSettings.worldWidth = Math.max(nextSettings.width, nextSettings.worldWidth);
        nextSettings.worldHeight = Math.max(nextSettings.height, nextSettings.worldHeight);
        return { ...sc, settings: nextSettings };
      }),

    toggleOrientation: () =>
      patchActiveScene((sc) => {
        const nextOrientation =
          sc.settings.orientation === 'portrait' ? 'landscape' : 'portrait';
        const width = nextOrientation === 'portrait' ? 420 : 720;
        const height = nextOrientation === 'portrait' ? 700 : 420;
        return {
          ...sc,
          settings: {
            ...sc.settings,
            orientation: nextOrientation,
            width,
            height,
            worldWidth: Math.max(width, sc.settings.worldWidth),
            worldHeight: Math.max(height, sc.settings.worldHeight),
          },
        };
      }),

    updateWorldPhysics: (patch) =>
      patchActiveScene((sc) => ({ ...sc, physics: { ...sc.physics, ...patch } })),

    updateCamera: (patch) =>
      patchActiveScene((sc) => ({ ...sc, camera: { ...sc.camera, ...patch } })),

    addNode: (type, opts = {}) => {
      const sc = getActiveSceneFrom(get().project);
      const count = sc.nodes.length + 1;
      const centerX = Math.round(get().editorPanX || sc.settings.width / 2);
      const centerY = Math.round(get().editorPanY || sc.settings.height / 2);

      const defaultsByType: Record<NodeType, Partial<GameNode>> = {
        sprite: {
          name: `Sprite ${count}`,
          width: 44,
          height: 44,
          color: '#3B82F6',
          spriteId: get().project.sprites[0]?.id ?? null,
          physics: defaultPhysics({ bodyType: 'dynamic', mass: 2 }),
        },
        platform: {
          name: `Plataforma ${count}`,
          width: 160,
          height: 20,
          color: '#2A2A32',
          spriteId: null,
          physics: defaultPhysics({ bodyType: 'static', collisionLayer: 'world', friction: 0.5 }),
        },
        ui_button: {
          name: `Botão ${count}`,
          width: 140,
          height: 40,
          color: '#3B82F6',
          buttonText: 'Botão',
          spriteId: null,
          zIndex: 15,
          physics: defaultPhysics({ enabled: false }),
        },
        text: {
          name: `Label ${count}`,
          width: 180,
          height: 28,
          color: '#F4F4F6',
          textContent: 'Texto na Fase',
          fontSize: 15,
          spriteId: null,
          zIndex: 12,
          physics: defaultPhysics({ enabled: false }),
        },
        trigger: {
          name: `Area2D ${count}`,
          width: 64,
          height: 64,
          color: '#10B981',
          opacity: 0.4,
          spriteId: null,
          physics: defaultPhysics({ bodyType: 'static', isSensor: true }),
        },
        empty: {
          name: `Node2D ${count}`,
          width: 32,
          height: 32,
          color: '#A1A1AA',
          spriteId: null,
          physics: defaultPhysics({ enabled: false }),
        },
      };

      const newNode: GameNode = {
        id: uid('node'),
        name: `Objeto ${count}`,
        parentId: null,
        type,
        x: centerX,
        y: centerY,
        width: 44,
        height: 44,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        zIndex: count,
        visible: true,
        opacity: 1,
        color: '#3B82F6',
        spriteId: null,
        animFps: 6,
        animPlaying: true,
        flipX: false,
        physics: defaultPhysics(),
        behaviors: [],
        ...defaultsByType[type],
        ...opts,
      };

      patchActiveScene((scene) => ({ ...scene, nodes: [...scene.nodes, newNode] }));
      set({ selectedNodeId: newNode.id });
      return newNode;
    },

    updateNode: (id, patch, recordHistory = true) =>
      patchActiveScene(
        (sc) => ({ ...sc, nodes: sc.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }),
        recordHistory
      ),

    updateNodePhysics: (id, patch) =>
      patchActiveScene((sc) => ({
        ...sc,
        nodes: sc.nodes.map((n) =>
          n.id === id ? { ...n, physics: { ...n.physics, ...patch } } : n
        ),
      })),

    addNodeBehavior: (nodeId, type) => {
      const sc = getActiveSceneFrom(get().project);
      const playerNode = sc.nodes.find((n) => n.physics.collisionLayer === 'player');
      const defaults: Record<BehaviorType, Omit<NodeBehavior, 'id'>> = {
        patrol: { type: 'patrol', enabled: true, axis: 'x', distance: 100, speed: 1.8 },
        float_sine: { type: 'float_sine', enabled: true, distance: 8, speed: 3 },
        spin: { type: 'spin', enabled: true, speed: 60 },
        destroy_outside: { type: 'destroy_outside', enabled: true },
        chase_player: {
          type: 'chase_player',
          enabled: true,
          targetNodeId: playerNode?.id,
          distance: 300,
          speed: 2.4,
        },
      };
      const beh: NodeBehavior = { id: uid('beh'), ...defaults[type] };
      patchActiveScene((scene) => ({
        ...scene,
        nodes: scene.nodes.map((n) =>
          n.id === nodeId ? { ...n, behaviors: [...(n.behaviors ?? []), beh] } : n
        ),
      }));
    },

    updateNodeBehavior: (nodeId, behaviorId, patch) =>
      patchActiveScene((sc) => ({
        ...sc,
        nodes: sc.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                behaviors: (n.behaviors ?? []).map((b) =>
                  b.id === behaviorId ? { ...b, ...patch } : b
                ),
              }
            : n
        ),
      })),

    deleteNodeBehavior: (nodeId, behaviorId) =>
      patchActiveScene((sc) => ({
        ...sc,
        nodes: sc.nodes.map((n) =>
          n.id === nodeId
            ? { ...n, behaviors: (n.behaviors ?? []).filter((b) => b.id !== behaviorId) }
            : n
        ),
      })),

    deleteNode: (id) => {
      const sc = getActiveSceneFrom(get().project);
      const descendants = collectDescendants(id, sc.nodes);
      const toRemove = new Set([id, ...descendants]);
      patchActiveScene((scene) => ({
        ...scene,
        nodes: scene.nodes.filter((n) => !toRemove.has(n.id)),
      }));
      if (get().selectedNodeId && toRemove.has(get().selectedNodeId!)) {
        const nextNodes = sc.nodes.filter((n) => !toRemove.has(n.id));
        set({ selectedNodeId: nextNodes[0]?.id ?? null });
      }
    },

    duplicateNode: (id) => {
      const sc = getActiveSceneFrom(get().project);
      const orig = sc.nodes.find((n) => n.id === id);
      if (!orig) return;
      const copy: GameNode = {
        ...JSON.parse(JSON.stringify(orig)),
        id: uid('node'),
        name: `${orig.name} Cópia`,
        x: orig.x + 24,
        y: orig.y + 24,
      };
      patchActiveScene((scene) => ({ ...scene, nodes: [...scene.nodes, copy] }));
      set({ selectedNodeId: copy.id });
    },

    reparentNode: (nodeId, newParentId) => {
      const sc = getActiveSceneFrom(get().project);
      if (nodeId === newParentId) return;
      if (newParentId && isDescendantOf(newParentId, nodeId, sc.nodes)) {
        get().showToast('Não é possível colocar um pai dentro do próprio filho.');
        return;
      }
      const worldBefore = getWorldTransform(nodeId, sc.nodes);
      const localAfter = worldToLocalPosition(worldBefore.x, worldBefore.y, newParentId, sc.nodes);
      const parentWorldRot = newParentId ? getWorldTransform(newParentId, sc.nodes).rotation : 0;

      patchActiveScene((scene) => ({
        ...scene,
        nodes: scene.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                parentId: newParentId,
                x: Math.round(localAfter.x),
                y: Math.round(localAfter.y),
                rotation: Math.round(worldBefore.rotation - parentWorldRot),
              }
            : n
        ),
      }));
    },

    addSprite: (sprite) => {
      const proj = get().project;
      commit({ ...proj, sprites: [...proj.sprites, sprite] });
      set({ selectedSpriteId: sprite.id });
    },

    updateSprite: (id, patch) => {
      const proj = get().project;
      commit({
        ...proj,
        sprites: proj.sprites.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      });
    },

    deleteSprite: (id) => {
      const proj = get().project;
      const nextSprites = proj.sprites.filter((s) => s.id !== id);
      const nextScenes = proj.scenes.map((sc) => ({
        ...sc,
        nodes: sc.nodes.map((n) => (n.spriteId === id ? { ...n, spriteId: null } : n)),
      }));
      commit({ ...proj, sprites: nextSprites, scenes: nextScenes });
      if (get().selectedSpriteId === id) {
        set({ selectedSpriteId: nextSprites[0]?.id ?? null });
      }
    },

    updateControls: (patch) =>
      patchActiveScene((sc) => ({ ...sc, controls: { ...sc.controls, ...patch } })),

    addVirtualButton: () =>
      patchActiveScene((sc) => {
        const idx = sc.controls.buttons.length + 1;
        const colors = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6'];
        const newBtn: VirtualButtonConfig = {
          id: uid('btn'),
          label: `Ação ${idx}`,
          color: colors[(idx - 1) % colors.length],
          keyBinding: idx === 1 ? 'Space' : `Digit${idx}`,
          xPercent: Math.max(52, 85 - (idx - 1) * 14),
          yPercent: idx % 2 === 0 ? 74 : 86,
          size: 56,
        };
        return {
          ...sc,
          controls: { ...sc.controls, buttons: [...sc.controls.buttons, newBtn] },
        };
      }),

    updateVirtualButton: (id, patch) =>
      patchActiveScene((sc) => ({
        ...sc,
        controls: {
          ...sc.controls,
          buttons: sc.controls.buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)),
        },
      })),

    deleteVirtualButton: (id) =>
      patchActiveScene((sc) => ({
        ...sc,
        controls: {
          ...sc.controls,
          buttons: sc.controls.buttons.filter((b) => b.id !== id),
        },
      })),

    addRule: (rule) =>
      patchActiveScene((sc) => ({ ...sc, rules: [rule, ...sc.rules] })),

    updateRule: (id, patch) =>
      patchActiveScene((sc) => ({
        ...sc,
        rules: sc.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      })),

    deleteRule: (id) =>
      patchActiveScene((sc) => ({
        ...sc,
        rules: sc.rules.filter((r) => r.id !== id),
      })),

    duplicateRule: (id) =>
      patchActiveScene((sc) => {
        const orig = sc.rules.find((r) => r.id === id);
        if (!orig) return sc;
        const copy: LogicRule = {
          ...JSON.parse(JSON.stringify(orig)),
          id: uid('rule'),
          name: `${orig.name} (Cópia)`,
        };
        return { ...sc, rules: [copy, ...sc.rules] };
      }),
  };
});
