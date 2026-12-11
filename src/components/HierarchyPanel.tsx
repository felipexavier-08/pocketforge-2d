import React, { useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Folder,
  Layers,
  Map,
  MousePointerClick,
  Plus,
  Radio,
  Square,
  Trash2,
  Type,
  User,
} from 'lucide-react';
import { getActiveSceneFrom, useEngineStore } from '../store/useEngineStore';
import { GameNode, NodeType } from '../types/engine';

function getNodeIcon(node: GameNode): React.ReactNode {
  if (node.physics.enabled && node.physics.bodyType === 'character') {
    return <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  }
  if (node.physics.enabled && node.physics.isSensor) {
    return <Radio className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (node.type === 'platform') {
    return <Square className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
  }
  if (node.type === 'ui_button') {
    return <MousePointerClick className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
  }
  if (node.type === 'text') {
    return <Type className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  }
  if (node.type === 'empty') {
    return <Folder className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  }
  return <Box className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
}

export const HierarchyPanel: React.FC = () => {
  const {
    project,
    selectedNodeId,
    selectNode,
    centerEditorOnNode,
    setActiveScene,
    addScene,
    duplicateScene,
    deleteScene,
    addNode,
    updateNode,
    deleteNode,
    duplicateNode,
    reparentNode,
    setMobileDrawer,
  } = useEngineStore();

  const scene = getActiveSceneFrom(project);
  const { nodes } = scene;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTree = (parentId: string | null, depth: number) => {
    const children = nodes.filter((n) => n.parentId === parentId);
    return children.map((node: GameNode) => {
      const hasChildren = nodes.some((n) => n.parentId === node.id);
      const isSelected = node.id === selectedNodeId;
      const isCollapsed = collapsed.has(node.id);

      return (
        <div key={node.id}>
          <div
            onClick={() => selectNode(node.id)}
            onDoubleClick={() => {
              centerEditorOnNode(node.id);
              setMobileDrawer('none');
            }}
            className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-sm cursor-pointer transition text-xs ${
              isSelected
                ? 'bg-[#3B82F6]/20 border border-[#3B82F6]/70 text-zinc-100'
                : 'hover:bg-[#1E1E22] border border-transparent text-zinc-300'
            }`}
            style={{ paddingLeft: `${6 + depth * 14}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCollapse(node.id);
                }}
                className="p-0.5 text-zinc-500 hover:text-zinc-200"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}

            {getNodeIcon(node)}

            <span className="flex-1 truncate font-medium">{node.name}</span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                centerEditorOnNode(node.id);
              }}
              className="p-0.5 text-zinc-500 hover:text-zinc-200 opacity-70 group-hover:opacity-100"
              title="Focar na cena"
            >
              <Crosshair className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updateNode(node.id, { visible: !node.visible });
              }}
              className="p-0.5 text-zinc-500 hover:text-zinc-200"
              title={node.visible ? 'Ocultar' : 'Mostrar'}
            >
              {node.visible ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
              )}
            </button>
          </div>

          {hasChildren && !isCollapsed && renderTree(node.id, depth + 1)}
        </div>
      );
    });
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  return (
    <div className="flex flex-col h-full bg-[#161619] text-zinc-100">
      {/* Scenes / Fases */}
      <div className="p-2 border-b border-[#2A2A2F] bg-[#0E0E10]/50 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Map className="w-3 h-3 text-zinc-500" />
            Fases ({project.scenes.length})
          </span>
          <button
            onClick={() => addScene()}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-200 text-[10px] font-mono"
          >
            <Plus className="w-3 h-3" />
            Fase
          </button>
        </div>

        <div className="flex items-center gap-1">
          <select
            value={project.activeSceneId}
            onChange={(e) => setActiveScene(e.target.value)}
            className="flex-1 bg-[#1E1E22] border border-[#2A2A2F] rounded px-2 py-1 text-xs text-zinc-100 focus:outline-none focus:border-[#3B82F6]"
          >
            {project.scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => duplicateScene(scene.id)}
            className="p-1 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-400 hover:text-zinc-100"
            title="Duplicar fase"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          {project.scenes.length > 1 && (
            <button
              onClick={() => deleteScene(scene.id)}
              className="p-1 rounded bg-[#1E1E22] hover:bg-red-500/15 border border-[#2A2A2F] text-zinc-400 hover:text-red-400"
              title="Excluir fase"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scene Tree Header */}
      <div className="flex items-center justify-between px-2.5 py-2 border-b border-[#2A2A2F] shrink-0">
        <div className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-zinc-400" />
          <h2 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
            Árvore ({nodes.length})
          </h2>
        </div>
        <button
          onClick={() => addNode('sprite')}
          className="flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white text-[11px] font-medium"
        >
          <Plus className="w-3 h-3" />
          Nó
        </button>
      </div>

      {/* Quick node types */}
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5 border-b border-[#2A2A2F] shrink-0">
        {(
          [
            ['sprite', 'Sprite'],
            ['platform', 'Plataf.'],
            ['text', 'Label'],
            ['empty', 'Grupo'],
          ] as [NodeType, string][]
        ).map(([type, label]) => (
          <button
            key={type}
            onClick={() => addNode(type)}
            className="py-1 rounded-sm bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-[10px] font-medium text-zinc-300"
          >
            +{label}
          </button>
        ))}
      </div>

      {/* Tree list */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {nodes.length === 0 ? (
          <div className="text-center py-8 text-xs text-zinc-500">Cena vazia.</div>
        ) : (
          renderTree(null, 0)
        )}
      </div>

      {/* Reparent & Actions */}
      {selectedNode && (
        <div className="p-2 border-t border-[#2A2A2F] bg-[#0E0E10]/50 space-y-1.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-mono text-zinc-500 shrink-0">PAI</label>
            <select
              value={selectedNode.parentId || ''}
              onChange={(e) => reparentNode(selectedNode.id, e.target.value || null)}
              className="flex-1 bg-[#1E1E22] border border-[#2A2A2F] rounded px-1.5 py-1 text-xs text-zinc-100 focus:outline-none focus:border-[#3B82F6]"
            >
              <option value="">(Raiz)</option>
              {nodes
                .filter((n) => n.id !== selectedNode.id)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => duplicateNode(selectedNode.id)}
              className="flex-1 flex items-center justify-center gap-1 py-1 rounded bg-[#1E1E22] border border-[#2A2A2F] hover:bg-[#25252A] text-xs text-zinc-200"
            >
              <Copy className="w-3 h-3" />
              Duplicar
            </button>
            <button
              onClick={() => deleteNode(selectedNode.id)}
              className="px-2.5 py-1 rounded bg-[#1E1E22] border border-[#2A2A2F] hover:bg-red-500/15 hover:border-red-500/40 text-zinc-400 hover:text-red-400"
              title="Excluir nó e filhos"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
