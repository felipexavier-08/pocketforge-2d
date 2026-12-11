import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Compass,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Gamepad2,
  Maximize2,
  Minimize2,
  Plus,
  Rocket,
  Smartphone,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { GENRE_TEMPLATES } from '../engine/templates';
import { useEngineStore } from '../store/useEngineStore';
import { GameGenre, GameProject, ViewportOrientation } from '../types/engine';
import { useFullscreen } from '../utils/fullscreen';

const GENRE_ICONS: Record<GameGenre, React.ReactNode> = {
  platformer: <Gamepad2 className="w-4 h-4 text-zinc-300" />,
  topdown_rpg: <Compass className="w-4 h-4 text-zinc-300" />,
  space_shooter: <Rocket className="w-4 h-4 text-zinc-300" />,
  physics_puzzle: <Boxes className="w-4 h-4 text-zinc-300" />,
  endless_runner: <Zap className="w-4 h-4 text-zinc-300" />,
  blank: <FilePlus2 className="w-4 h-4 text-zinc-300" />,
};

export const ProjectLauncher: React.FC = () => {
  const {
    savedProjects,
    project: activeProject,
    createNewProject,
    openProject,
    deleteSavedProject,
    duplicateSavedProject,
    importProjectJson,
    setViewMode,
    showToast,
  } = useEngineStore();

  const [newName, setNewName] = useState('');
  const [orientation, setOrientation] = useState<ViewportOrientation>('landscape');
  const fileRef = useRef<HTMLInputElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  const handleEngineFullscreen = async () => {
    const res = await toggleFullscreen();
    if (!res.ok) {
      showToast('No iPhone, use Compartilhar → Tela de Início para tela cheia.');
    }
  };

  const exportProject = (proj: GameProject) => {
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto'}.pocketforge.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`"${proj.name}" exportado (.json).`);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importProjectJson(String(reader.result || ''));
      if (!ok) showToast('Arquivo de projeto inválido.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="h-full w-full bg-[#0E0E10] text-zinc-100 flex flex-col overflow-hidden">
      {/* Compact 44px Header */}
      <header className="shrink-0 h-11 px-4 sm:px-6 bg-[#161619] border-b border-[#2A2A2F] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded bg-[#3B82F6] flex items-center justify-center">
            <Gamepad2 className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">PocketForge 2D</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleEngineFullscreen}
            className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded border text-xs font-medium transition ${
              isFullscreen
                ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]'
                : 'bg-[#1E1E22] hover:bg-[#25252A] border-[#2A2A2F] text-zinc-300'
            }`}
            title={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia (oculta barras do navegador)'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-zinc-300" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-xs font-medium text-zinc-300 transition"
          >
            <Upload className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Importar .json</span>
          </button>
          <button
            onClick={() => exportProject(activeProject)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-xs font-medium text-zinc-300 transition"
            title="Exportar projeto atual em .json"
          >
            <Download className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Exportar</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
          {savedProjects.length > 0 && (
            <button
              onClick={() => setViewMode('editor')}
              className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium transition"
            >
              <span>Editor</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-8 max-w-5xl w-full mx-auto">
        {/* New Project Section */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#2A2A2F]">
            <div>
              <h1 className="text-base sm:text-lg font-semibold text-zinc-100">Novo Projeto</h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                Escolha um modelo base e a orientação inicial da tela.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do projeto..."
                className="bg-[#161619] border border-[#2A2A2F] rounded px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#3B82F6] w-44 sm:w-52"
              />
              <div className="flex items-center bg-[#161619] rounded p-0.5 border border-[#2A2A2F] text-[11px]">
                <button
                  onClick={() => setOrientation('landscape')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-sm font-medium transition ${
                    orientation === 'landscape'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Smartphone className="w-3 h-3 rotate-90" />
                  16:9 Paisagem
                </button>
                <button
                  onClick={() => setOrientation('portrait')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-sm font-medium transition ${
                    orientation === 'portrait'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  9:16 Retrato
                </button>
              </div>
            </div>
          </div>

          {/* Clean Minimalist Template Cards — NO colored top borders, NO badge clutter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {GENRE_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                onClick={() => createNewProject(tpl.id, newName.trim() || undefined, orientation)}
                className="group rounded bg-[#161619] hover:bg-[#1E1E22] border border-[#2A2A2F] hover:border-[#3A3A42] p-4 flex flex-col justify-between gap-4 cursor-pointer transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-8 h-8 rounded bg-[#1E1E22] group-hover:bg-[#25252A] border border-[#2A2A2F] flex items-center justify-center">
                      {GENRE_ICONS[tpl.id]}
                    </div>
                    <span className="text-[11px] font-mono text-zinc-500">{tpl.subtitle}</span>
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100 group-hover:text-white">
                      {tpl.title}
                    </h2>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-1 line-clamp-2">
                      {tpl.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#2A2A2F]/70 text-xs font-medium text-zinc-400 group-hover:text-[#3B82F6] transition">
                  <span>Criar projeto</span>
                  <Plus className="w-3.5 h-3.5" />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Local Saved Projects */}
        <section className="space-y-3 pb-6">
          <div className="flex items-center justify-between pb-2 border-b border-[#2A2A2F]">
            <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-2">
              <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
              Projetos Salvos ({savedProjects.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedProjects.map((proj) => {
              const firstScene = proj.scenes[0];
              const totalNodes = proj.scenes.reduce((acc, s) => acc + s.nodes.length, 0);
              return (
                <div
                  key={proj.id}
                  className="rounded bg-[#161619] border border-[#2A2A2F] hover:border-[#3A3A42] p-3.5 flex flex-col justify-between gap-3 transition"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-zinc-100 truncate">{proj.name}</h3>
                      <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                        {firstScene?.settings.orientation === 'landscape' ? '16:9' : '9:16'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {proj.scenes.length} {proj.scenes.length === 1 ? 'fase' : 'fases'} ·{' '}
                      {totalNodes} nós · {proj.sprites.length} sprites
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openProject(proj.id)}
                      className="flex-1 py-1.5 rounded bg-[#1E1E22] hover:bg-[#3B82F6] border border-[#2A2A2F] hover:border-[#3B82F6] text-zinc-200 hover:text-white text-xs font-medium transition"
                    >
                      Abrir
                    </button>
                    <button
                      onClick={() => exportProject(proj)}
                      className="p-1.5 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-400 hover:text-zinc-200"
                      title="Exportar .json"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => duplicateSavedProject(proj.id)}
                      className="p-1.5 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-400 hover:text-zinc-200"
                      title="Duplicar"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {savedProjects.length > 1 && (
                      <button
                        onClick={() => deleteSavedProject(proj.id)}
                        className="p-1.5 rounded bg-[#1E1E22] hover:bg-red-500/15 border border-[#2A2A2F] hover:border-red-500/40 text-zinc-400 hover:text-red-400"
                        title="Excluir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
