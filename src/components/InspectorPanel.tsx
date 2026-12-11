import React, { useRef, useState } from 'react';
import {
  Atom,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Move,
  Plus,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Variable,
  Video,
} from 'lucide-react';
import { getActiveSceneFrom, useEngineStore } from '../store/useEngineStore';
import { ControlsPanel } from './ControlsPanel';
import {
  BackdropStyle,
  BehaviorType,
  CameraFollowMode,
  ColliderShape,
  CollisionLayer,
  PhysicsBodyType,
} from '../types/engine';

const BEHAVIOR_LABELS: Record<BehaviorType, string> = {
  patrol: 'Patrulha',
  float_sine: 'Flutuar',
  spin: 'Rotação',
  chase_player: 'Perseguir',
  destroy_outside: 'Auto-Destruir',
};

const ALL_LAYERS: { id: CollisionLayer; label: string }[] = [
  { id: 'world', label: 'World' },
  { id: 'player', label: 'Player' },
  { id: 'enemy', label: 'Enemy' },
  { id: 'projectile', label: 'Proj' },
  { id: 'collectible', label: 'Item' },
];

export const InspectorPanel: React.FC = () => {
  const {
    project,
    selectedNodeId,
    updateNode,
    updateNodePhysics,
    addNodeBehavior,
    updateNodeBehavior,
    deleteNodeBehavior,
    updateWorldPhysics,
    updateScene,
    updateCamera,
    addVariable,
    updateVariable,
    deleteVariable,
    setMainWorkspace,
    selectSprite,
    pushHistorySnapshot,
  } = useEngineStore();

  const scene = getActiveSceneFrom(project);
  const { settings, physics, camera, nodes } = scene;
  const [section, setSection] = useState<'object' | 'camera' | 'world' | 'touch'>('object');
  const [newVarName, setNewVarName] = useState('');
  const [newVarValue, setNewVarValue] = useState(0);

  const node = nodes.find((n) => n.id === selectedNodeId);
  const activeSprite = node?.spriteId
    ? project.sprites.find((s) => s.id === node.spriteId) ?? null
    : null;

  const toggleMaskLayer = (layer: CollisionLayer) => {
    if (!node) return;
    const current = node.physics.collisionMask || [];
    const next = current.includes(layer)
      ? current.filter((l) => l !== layer)
      : [...current, layer];
    updateNodePhysics(node.id, { collisionMask: next });
  };

  return (
    <div className="flex flex-col h-full bg-[#161619] text-zinc-100">
      {/* Single Clean Unified Inspector Switcher (No duplicate Inspector tabs!) */}
      <div className="grid grid-cols-4 border-b border-[#2A2A2F] bg-[#0E0E10] shrink-0">
        {(
          [
            ['object', 'Objeto', <Sliders key="o" className="w-3 h-3" />],
            ['camera', 'Câmera', <Video key="c" className="w-3 h-3" />],
            ['world', 'Mundo', <Globe key="w" className="w-3 h-3" />],
            ['touch', 'Touch', <Gamepad2 key="t" className="w-3 h-3" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`flex items-center justify-center gap-1 py-2 text-[11px] font-medium border-b-2 transition ${
              section === id
                ? 'border-[#3B82F6] text-zinc-100 bg-[#161619]'
                : 'border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Touch Controls Subview */}
      {section === 'touch' ? (
        <div className="flex-1 overflow-hidden">
          <ControlsPanel embedded />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* CAMERA 2D */}
          {section === 'camera' && (
            <div className="space-y-3">
              <SectionCard title="Camera2D" icon={<Video className="w-3.5 h-3.5 text-zinc-400" />}>
                <div className="space-y-1">
                  <label className="block text-[10px] font-mono text-zinc-500">SEGUIR ALVO</label>
                  <select
                    value={camera.followNodeId || ''}
                    onChange={(e) => updateCamera({ followNodeId: e.target.value || null })}
                    className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-[#3B82F6]"
                  >
                    <option value="">Câmera Fixa</option>
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>

                {camera.followNodeId && (
                  <>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['both', 'X e Y'],
                          ['horizontal', 'Só X'],
                          ['vertical', 'Só Y'],
                        ] as [CameraFollowMode, string][]
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          onClick={() => updateCamera({ followMode: mode })}
                          className={`py-1 rounded-sm text-[11px] font-medium border transition ${
                            camera.followMode === mode
                              ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                              : 'bg-[#0E0E10] border-[#2A2A2F] text-zinc-400'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <SliderField
                      label="Suavidade"
                      value={camera.smoothness}
                      min={0.04}
                      max={1}
                      step={0.02}
                      onChange={(v) => updateCamera({ smoothness: v })}
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <ScrubField
                        label="Off X"
                        value={camera.offsetX}
                        onScrubStart={pushHistorySnapshot}
                        onChange={(v) => updateCamera({ offsetX: v })}
                      />
                      <ScrubField
                        label="Off Y"
                        value={camera.offsetY}
                        onScrubStart={pushHistorySnapshot}
                        onChange={(v) => updateCamera({ offsetY: v })}
                      />
                      <ScrubField
                        label="Dead X"
                        value={camera.deadzoneX}
                        min={0}
                        onScrubStart={pushHistorySnapshot}
                        onChange={(v) => updateCamera({ deadzoneX: Math.max(0, v) })}
                      />
                      <ScrubField
                        label="Dead Y"
                        value={camera.deadzoneY}
                        min={0}
                        onScrubStart={pushHistorySnapshot}
                        onChange={(v) => updateCamera({ deadzoneY: Math.max(0, v) })}
                      />
                    </div>
                  </>
                )}

                <SliderField
                  label="Zoom"
                  value={camera.zoom}
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  suffix="x"
                  onChange={(v) => updateCamera({ zoom: v })}
                />

                <div className="grid grid-cols-2 gap-2">
                  <ScrubField
                    label="Pos X"
                    value={camera.x}
                    onScrubStart={pushHistorySnapshot}
                    onChange={(v) => updateCamera({ x: v })}
                  />
                  <ScrubField
                    label="Pos Y"
                    value={camera.y}
                    onScrubStart={pushHistorySnapshot}
                    onChange={(v) => updateCamera({ y: v })}
                  />
                </div>

                <label className="flex items-center justify-between text-xs cursor-pointer pt-0.5">
                  <span className="text-zinc-300">Limitar aos limites da fase</span>
                  <input
                    type="checkbox"
                    checked={camera.clampToBounds}
                    onChange={(e) => updateCamera({ clampToBounds: e.target.checked })}
                    className="accent-[#3B82F6]"
                  />
                </label>
              </SectionCard>
            </div>
          )}

          {/* WORLD & PHYSICS */}
          {section === 'world' && (
            <div className="space-y-3">
              <SectionCard title="Fase & Fundo">
                <div className="grid grid-cols-2 gap-2">
                  <ScrubField
                    label="Larg."
                    value={settings.worldWidth}
                    min={settings.width}
                    step={20}
                    onScrubStart={pushHistorySnapshot}
                    onChange={(v) => updateScene({ worldWidth: Math.max(settings.width, v) })}
                  />
                  <ScrubField
                    label="Alt."
                    value={settings.worldHeight}
                    min={settings.height}
                    step={20}
                    onScrubStart={pushHistorySnapshot}
                    onChange={(v) => updateScene({ worldHeight: Math.max(settings.height, v) })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 items-end">
                  <div>
                    <label className="block text-[10px] font-mono text-zinc-500 mb-1">PARALLAX</label>
                    <select
                      value={settings.backdrop || 'none'}
                      onChange={(e) => updateScene({ backdrop: e.target.value as BackdropStyle })}
                      className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs text-zinc-200"
                    >
                      <option value="none">Nenhum</option>
                      <option value="hills">Montanhas</option>
                      <option value="dungeon">Masmorra</option>
                      <option value="stars">Estrelas</option>
                      <option value="cyber_grid">Grid</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1">
                    <span className="text-[11px] text-zinc-400">Fundo</span>
                    <input
                      type="color"
                      value={settings.backgroundColor}
                      onChange={(e) => updateScene({ backgroundColor: e.target.value })}
                      className="w-6 h-5 rounded-sm cursor-pointer bg-transparent"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-zinc-300">Exibir HUD (Placar / Variáveis)</span>
                  <input
                    type="checkbox"
                    checked={settings.showScoreHud}
                    onChange={(e) => updateScene({ showScoreHud: e.target.checked })}
                    className="accent-[#3B82F6]"
                  />
                </label>
              </SectionCard>

              <SectionCard
                title="Physics2D World"
                icon={<Atom className="w-3.5 h-3.5 text-zinc-400" />}
              >
                <SliderField
                  label="Gravidade Y"
                  value={physics.gravityY}
                  min={-3}
                  max={3}
                  step={0.1}
                  onChange={(v) => updateWorldPhysics({ gravityY: v })}
                />
                <SliderField
                  label="Gravidade X"
                  value={physics.gravityX}
                  min={-3}
                  max={3}
                  step={0.1}
                  onChange={(v) => updateWorldPhysics({ gravityX: v })}
                />
                <SliderField
                  label="Time Scale"
                  value={physics.timeScale}
                  min={0.2}
                  max={2}
                  step={0.1}
                  suffix="x"
                  onChange={(v) => updateWorldPhysics({ timeScale: v })}
                />
                <SliderField
                  label="Substeps"
                  value={physics.substeps || 2}
                  min={1}
                  max={4}
                  step={1}
                  suffix="x"
                  onChange={(v) => updateWorldPhysics({ substeps: Math.round(v) })}
                />

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-zinc-300">Paredes nos limites</span>
                  <input
                    type="checkbox"
                    checked={physics.worldBounds}
                    onChange={(e) => updateWorldPhysics({ worldBounds: e.target.checked })}
                    className="accent-[#3B82F6]"
                  />
                </label>
              </SectionCard>

              <SectionCard
                title="Variáveis Globais"
                icon={<Variable className="w-3.5 h-3.5 text-zinc-400" />}
              >
                <div className="space-y-1.5">
                  {project.variables.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center gap-1.5 bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs"
                    >
                      <input
                        type="text"
                        value={v.name}
                        onChange={(e) => updateVariable(v.id, { name: e.target.value })}
                        className="flex-1 bg-transparent text-zinc-100 min-w-0 focus:outline-none"
                      />
                      <input
                        type="number"
                        value={v.value}
                        onChange={(e) =>
                          updateVariable(v.id, { value: Number(e.target.value) || 0 })
                        }
                        className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs font-mono"
                      />
                      <button
                        onClick={() => deleteVariable(v.id)}
                        className="p-0.5 text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newVarName}
                    onChange={(e) => setNewVarName(e.target.value)}
                    placeholder="Nome..."
                    className="flex-1 bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs"
                  />
                  <input
                    type="number"
                    value={newVarValue}
                    onChange={(e) => setNewVarValue(Number(e.target.value) || 0)}
                    className="w-12 bg-[#0E0E10] border border-[#2A2A2F] rounded px-1.5 py-1 text-xs font-mono"
                  />
                  <button
                    onClick={() => {
                      if (!newVarName.trim()) return;
                      addVariable(newVarName, newVarValue);
                      setNewVarName('');
                      setNewVarValue(0);
                    }}
                    className="px-2 py-1 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </SectionCard>
            </div>
          )}

          {/* OBJECT INSPECTOR */}
          {section === 'object' &&
            (!node ? (
              <div className="text-center py-10 px-4 text-xs text-zinc-500">
                Toque em um nó na cena ou na Árvore para editar.
              </div>
            ) : (
              <>
                {/* Identity */}
                <div className="rounded bg-[#1E1E22] border border-[#2A2A2F] p-2.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={node.name}
                      onChange={(e) => updateNode(node.id, { name: e.target.value })}
                      className="flex-1 bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs font-semibold text-zinc-100 focus:outline-none focus:border-[#3B82F6]"
                    />
                    <input
                      type="color"
                      value={node.color}
                      onChange={(e) => updateNode(node.id, { color: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border border-[#2A2A2F]"
                      title="Cor base"
                    />
                  </div>

                  {node.type === 'ui_button' && (
                    <input
                      type="text"
                      value={node.buttonText || ''}
                      onChange={(e) => updateNode(node.id, { buttonText: e.target.value })}
                      placeholder="Texto do botão"
                      className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs text-zinc-100"
                    />
                  )}

                  {node.type === 'text' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                        <Type className="w-3 h-3" /> LABEL2D
                      </div>
                      <input
                        type="text"
                        value={node.textContent || ''}
                        onChange={(e) => updateNode(node.id, { textContent: e.target.value })}
                        className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs text-zinc-100"
                      />
                      <ScrubField
                        label="Fonte"
                        value={node.fontSize ?? 15}
                        min={8}
                        onScrubStart={pushHistorySnapshot}
                        onChange={(v) => updateNode(node.id, { fontSize: Math.max(8, v) }, false)}
                      />
                    </div>
                  )}
                </div>

                {/* Transform with Touch Scrubbers (Slide label to change without mobile keyboard!) */}
                <SectionCard
                  title={`Transform ${node.parentId ? '(Local)' : ''}`}
                  icon={<Move className="w-3.5 h-3.5 text-zinc-400" />}
                  hint="Arraste X/Y/W/H"
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    <ScrubField
                      label="X"
                      accent="text-red-400"
                      value={node.x}
                      onScrubStart={pushHistorySnapshot}
                      onChange={(v) => updateNode(node.id, { x: v }, false)}
                    />
                    <ScrubField
                      label="Y"
                      accent="text-emerald-400"
                      value={node.y}
                      onScrubStart={pushHistorySnapshot}
                      onChange={(v) => updateNode(node.id, { y: v }, false)}
                    />
                    <ScrubField
                      label="W"
                      value={node.width}
                      min={8}
                      onScrubStart={pushHistorySnapshot}
                      onChange={(v) => updateNode(node.id, { width: Math.max(8, v) }, false)}
                    />
                    <ScrubField
                      label="H"
                      value={node.height}
                      min={8}
                      onScrubStart={pushHistorySnapshot}
                      onChange={(v) => updateNode(node.id, { height: Math.max(8, v) }, false)}
                    />
                    <ScrubField
                      label="Rot"
                      value={node.rotation}
                      onScrubStart={pushHistorySnapshot}
                      onChange={(v) => updateNode(node.id, { rotation: v }, false)}
                    />
                    <ScrubField
                      label="Z"
                      value={node.zIndex}
                      onScrubStart={pushHistorySnapshot}
                      onChange={(v) => updateNode(node.id, { zIndex: Math.round(v) }, false)}
                    />
                  </div>
                  <SliderField
                    label="Opacidade"
                    value={node.opacity}
                    min={0.1}
                    max={1}
                    step={0.05}
                    onChange={(v) => updateNode(node.id, { opacity: v })}
                  />
                </SectionCard>

                {/* Subtle Sprite / Frame field connected to Sprite Studio */}
                {node.type !== 'ui_button' && node.type !== 'empty' && node.type !== 'text' && (
                  <SectionCard
                    title="Frame / Sprite"
                    icon={<ImageIcon className="w-3.5 h-3.5 text-zinc-400" />}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded bg-[#0E0E10] border border-[#2A2A2F] flex items-center justify-center shrink-0 overflow-hidden">
                        {activeSprite?.frames[0] ? (
                          <img
                            src={activeSprite.frames[0]}
                            alt={activeSprite.name}
                            className={`w-6 h-6 object-contain ${activeSprite.pixelated ? 'pixelated' : ''}`}
                          />
                        ) : (
                          <div
                            className="w-5 h-5 rounded-sm"
                            style={{ backgroundColor: node.color }}
                          />
                        )}
                      </div>
                      <select
                        value={node.spriteId || ''}
                        onChange={(e) =>
                          updateNode(node.id, { spriteId: e.target.value || null })
                        }
                        className="flex-1 min-w-0 bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-[#3B82F6]"
                      >
                        <option value="">Cor sólida (sem sprite)</option>
                        {project.sprites.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.frames.length}f)
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => {
                          if (node.spriteId) selectSprite(node.spriteId);
                          setMainWorkspace('sprites');
                        }}
                        className="px-2 py-1.5 rounded bg-[#0E0E10] hover:bg-[#25252A] border border-[#2A2A2F] text-[11px] font-medium text-zinc-300 shrink-0"
                        title="Abrir no Sprite Studio"
                      >
                        Editar
                      </button>
                    </div>

                    {activeSprite && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 pt-0.5">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={node.animPlaying}
                            onChange={(e) =>
                              updateNode(node.id, { animPlaying: e.target.checked })
                            }
                            className="accent-[#3B82F6]"
                          />
                          Animar
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={node.flipX}
                            onChange={(e) => updateNode(node.id, { flipX: e.target.checked })}
                            className="accent-[#3B82F6]"
                          />
                          Flip X
                        </label>
                        <div className="flex items-center gap-1 font-mono">
                          <span>FPS</span>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={node.animFps}
                            onChange={(e) =>
                              updateNode(node.id, {
                                animFps: Math.max(1, Number(e.target.value) || 6),
                              })
                            }
                            className="w-10 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1 py-0.5 text-[11px] text-zinc-100"
                          />
                        </div>
                      </div>
                    )}
                  </SectionCard>
                )}

                {/* Physics2D + CharacterBody2D + Layers */}
                <div className="rounded bg-[#1E1E22] border border-[#2A2A2F] p-2.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                      <Atom className="w-3.5 h-3.5 text-zinc-400" />
                      Physics2D
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={node.physics.enabled}
                        onChange={(e) =>
                          updateNodePhysics(node.id, { enabled: e.target.checked })
                        }
                        className="accent-[#3B82F6]"
                      />
                      <span className="text-zinc-300">Ativo</span>
                    </label>
                  </div>

                  {node.physics.enabled && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-mono text-zinc-500 mb-0.5">
                            BODY
                          </label>
                          <select
                            value={node.physics.bodyType}
                            onChange={(e) =>
                              updateNodePhysics(node.id, {
                                bodyType: e.target.value as PhysicsBodyType,
                              })
                            }
                            className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-1.5 py-1 text-xs"
                          >
                            <option value="character">CharacterBody2D</option>
                            <option value="dynamic">RigidBody2D</option>
                            <option value="static">StaticBody2D</option>
                            <option value="kinematic">KinematicBody2D</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono text-zinc-500 mb-0.5">
                            SHAPE
                          </label>
                          <select
                            value={node.physics.shape}
                            onChange={(e) =>
                              updateNodePhysics(node.id, {
                                shape: e.target.value as ColliderShape,
                              })
                            }
                            className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-1.5 py-1 text-xs"
                          >
                            <option value="box">Rectangle</option>
                            <option value="circle">Circle</option>
                          </select>
                        </div>
                      </div>

                      {/* Collision Layer & Mask */}
                      <div className="rounded bg-[#0E0E10] border border-[#2A2A2F] p-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                          <span className="flex items-center gap-1">
                            <Shield className="w-3 h-3" /> LAYER
                          </span>
                          <select
                            value={node.physics.collisionLayer || 'world'}
                            onChange={(e) =>
                              updateNodePhysics(node.id, {
                                collisionLayer: e.target.value as CollisionLayer,
                              })
                            }
                            className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-[11px] text-zinc-100"
                          >
                            {ALL_LAYERS.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ALL_LAYERS.map((l) => {
                            const active = (node.physics.collisionMask || []).includes(l.id);
                            return (
                              <button
                                key={l.id}
                                onClick={() => toggleMaskLayer(l.id)}
                                className={`px-1.5 py-0.5 rounded-sm text-[10px] font-mono border transition ${
                                  active
                                    ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-zinc-100'
                                    : 'bg-[#161619] border-[#2A2A2F] text-zinc-500'
                                }`}
                              >
                                {l.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {node.physics.bodyType === 'character' && (
                        <div className="rounded bg-[#0E0E10] border border-[#2A2A2F] p-2 space-y-2">
                          <div className="text-[10px] font-mono text-zinc-400">CHARACTER2D</div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <ScrubField
                              label="Jmp"
                              value={node.physics.maxJumps ?? 2}
                              min={1}
                              max={4}
                              onScrubStart={pushHistorySnapshot}
                              onChange={(v) =>
                                updateNodePhysics(node.id, {
                                  maxJumps: Math.max(1, Math.min(4, Math.round(v))),
                                })
                              }
                            />
                            <ScrubField
                              label="Coy"
                              value={Math.round((node.physics.coyoteTime ?? 0.12) * 1000)}
                              min={0}
                              step={10}
                              onScrubStart={pushHistorySnapshot}
                              onChange={(v) =>
                                updateNodePhysics(node.id, { coyoteTime: Math.max(0, v / 1000) })
                              }
                            />
                            <ScrubField
                              label="Buf"
                              value={Math.round((node.physics.jumpBufferTime ?? 0.12) * 1000)}
                              min={0}
                              step={10}
                              onScrubStart={pushHistorySnapshot}
                              onChange={(v) =>
                                updateNodePhysics(node.id, {
                                  jumpBufferTime: Math.max(0, v / 1000),
                                })
                              }
                            />
                          </div>
                        </div>
                      )}

                      <SliderField
                        label="Massa"
                        value={node.physics.mass}
                        min={0.2}
                        max={25}
                        step={0.2}
                        onChange={(v) => updateNodePhysics(node.id, { mass: v })}
                      />
                      <SliderField
                        label="Atrito"
                        value={node.physics.friction}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(v) => updateNodePhysics(node.id, { friction: v })}
                      />
                      <SliderField
                        label="Restituição"
                        value={node.physics.restitution}
                        min={0}
                        max={1.4}
                        step={0.05}
                        onChange={(v) => updateNodePhysics(node.id, { restitution: v })}
                      />
                      <SliderField
                        label="Gravity Scale"
                        value={node.physics.gravityScale}
                        min={-2}
                        max={3}
                        step={0.1}
                        onChange={(v) => updateNodePhysics(node.id, { gravityScale: v })}
                      />

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-300">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={node.physics.fixedRotation}
                            onChange={(e) =>
                              updateNodePhysics(node.id, { fixedRotation: e.target.checked })
                            }
                            className="accent-[#3B82F6]"
                          />
                          Travar Rot.
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={node.physics.isSensor}
                            onChange={(e) =>
                              updateNodePhysics(node.id, { isSensor: e.target.checked })
                            }
                            className="accent-[#3B82F6]"
                          />
                          Sensor
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(node.physics.oneWay)}
                            onChange={(e) =>
                              updateNodePhysics(node.id, { oneWay: e.target.checked })
                            }
                            className="accent-[#3B82F6]"
                          />
                          One-Way
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Behaviors */}
                <SectionCard
                  title="Behaviors"
                  icon={<Sparkles className="w-3.5 h-3.5 text-zinc-400" />}
                >
                  <div className="flex flex-wrap gap-1">
                    {(Object.keys(BEHAVIOR_LABELS) as BehaviorType[]).map((bt) => (
                      <button
                        key={bt}
                        onClick={() => addNodeBehavior(node.id, bt)}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-[#0E0E10] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-300"
                      >
                        + {BEHAVIOR_LABELS[bt]}
                      </button>
                    ))}
                  </div>
                  {(node.behaviors ?? []).map((beh) => (
                    <div
                      key={beh.id}
                      className="rounded bg-[#0E0E10] border border-[#2A2A2F] p-2 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 font-medium text-zinc-200 text-[11px]">
                          <input
                            type="checkbox"
                            checked={beh.enabled}
                            onChange={(e) =>
                              updateNodeBehavior(node.id, beh.id, { enabled: e.target.checked })
                            }
                            className="accent-[#3B82F6]"
                          />
                          {BEHAVIOR_LABELS[beh.type]}
                        </label>
                        <button
                          onClick={() => deleteNodeBehavior(node.id, beh.id)}
                          className="p-0.5 text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      {beh.type === 'patrol' && (
                        <div className="grid grid-cols-3 gap-1 text-[11px]">
                          <select
                            value={beh.axis || 'x'}
                            onChange={(e) =>
                              updateNodeBehavior(node.id, beh.id, {
                                axis: e.target.value as 'x' | 'y',
                              })
                            }
                            className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5"
                          >
                            <option value="x">X</option>
                            <option value="y">Y</option>
                          </select>
                          <input
                            type="number"
                            value={beh.distance ?? 100}
                            onChange={(e) =>
                              updateNodeBehavior(node.id, beh.id, {
                                distance: Number(e.target.value) || 0,
                              })
                            }
                            className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                          />
                          <input
                            type="number"
                            step={0.2}
                            value={beh.speed ?? 1.8}
                            onChange={(e) =>
                              updateNodeBehavior(node.id, beh.id, {
                                speed: Number(e.target.value) || 0.5,
                              })
                            }
                            className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                          />
                        </div>
                      )}
                      {beh.type === 'chase_player' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <ScrubField
                            label="Raio"
                            value={beh.distance ?? 300}
                            onChange={(v) => updateNodeBehavior(node.id, beh.id, { distance: v })}
                          />
                          <ScrubField
                            label="Vel"
                            value={beh.speed ?? 2.4}
                            step={0.2}
                            onChange={(v) => updateNodeBehavior(node.id, beh.id, { speed: v })}
                          />
                        </div>
                      )}
                      {beh.type === 'float_sine' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <ScrubField
                            label="Amp"
                            value={beh.distance ?? 8}
                            onChange={(v) => updateNodeBehavior(node.id, beh.id, { distance: v })}
                          />
                          <ScrubField
                            label="Vel"
                            value={beh.speed ?? 3}
                            onChange={(v) => updateNodeBehavior(node.id, beh.id, { speed: v })}
                          />
                        </div>
                      )}
                      {beh.type === 'spin' && (
                        <ScrubField
                          label="°/s"
                          value={beh.speed ?? 60}
                          onChange={(v) => updateNodeBehavior(node.id, beh.id, { speed: v })}
                        />
                      )}
                    </div>
                  ))}
                </SectionCard>
              </>
            ))}
        </div>
      )}
    </div>
  );
};

const SectionCard: React.FC<{
  title: string;
  icon?: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}> = ({ title, icon, hint, children }) => (
  <div className="rounded bg-[#1E1E22] border border-[#2A2A2F] p-2.5 space-y-2">
    <div className="flex items-center justify-between">
      <h3 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
        {icon}
        {title}
      </h3>
      {hint && <span className="text-[9px] font-mono text-zinc-500">{hint}</span>}
    </div>
    {children}
  </div>
);

/**
 * Mobile-first Touch Scrubber Numeric Input:
 * Slide finger or mouse horizontally across the label to adjust values smoothly without opening the virtual keyboard.
 */
const ScrubField: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  accent?: string;
  onScrubStart?: () => void;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, accent = 'text-zinc-400', onScrubStart, onChange }) => {
  const scrubRef = useRef<{ startX: number; origVal: number } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);

  const clamp = (v: number) => {
    let out = v;
    if (typeof min === 'number') out = Math.max(min, out);
    if (typeof max === 'number') out = Math.min(max, out);
    return Math.round(out * 100) / 100;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    onScrubStart?.();
    scrubRef.current = { startX: e.clientX, origVal: value };
    setScrubbing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!scrubRef.current) return;
    const dx = e.clientX - scrubRef.current.startX;
    const delta = Math.round(dx / 3) * step;
    onChange(clamp(scrubRef.current.origVal + delta));
  };

  const handlePointerUp = () => {
    scrubRef.current = null;
    setScrubbing(false);
  };

  return (
    <div
      className={`flex items-center bg-[#0E0E10] border rounded overflow-hidden transition ${
        scrubbing ? 'border-[#3B82F6]' : 'border-[#2A2A2F]'
      }`}
    >
      <span
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="Arraste horizontalmente para ajustar"
        className={`px-2 py-1 text-[10px] font-mono font-semibold select-none touch-none cursor-ew-resize bg-[#161619] border-r border-[#2A2A2F] shrink-0 ${accent}`}
      >
        {label}
      </span>
      <input
        type="number"
        value={Math.round(value * 100) / 100}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(clamp(Number(e.target.value) || 0))}
        className="w-full min-w-0 bg-transparent px-1.5 py-1 text-xs text-zinc-100 font-mono tabular-nums focus:outline-none"
      />
    </div>
  );
};

const SliderField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step, suffix = '', onChange }) => (
  <div className="space-y-0.5">
    <div className="flex items-center justify-between text-[10px]">
      <span className="text-zinc-400">{label}</span>
      <span className="font-mono text-zinc-200 tabular-nums">
        {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full h-1 bg-[#0E0E10] cursor-pointer"
    />
  </div>
);
