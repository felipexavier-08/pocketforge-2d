import React, { useState } from 'react';
import {
  Blocks,
  Box,
  ExternalLink,
  Gamepad2,
  Home,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  Sliders,
  Square,
  X,
} from 'lucide-react';
import {
  getActiveSceneFrom,
  MainWorkspace,
  useEngineStore,
} from './store/useEngineStore';
import { ProjectLauncher } from './components/ProjectLauncher';
import { SceneViewport } from './components/SceneViewport';
import { HierarchyPanel } from './components/HierarchyPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { LogicPanel } from './components/LogicPanel';
import { SpriteEditor } from './components/SpriteEditor';
import { ProjectModal } from './components/ProjectModal';
import { StandalonePlayer } from './components/StandalonePlayer';
import {
  isStandalonePlayUrl,
  openGameInNewTab,
  useFullscreen,
} from './utils/fullscreen';

export const App: React.FC = () => {
  const {
    viewMode,
    setViewMode,
    mainWorkspace,
    setMainWorkspace,
    mobileDrawer,
    setMobileDrawer,
    project,
    setActiveScene,
    updateWorldPhysics,
    isPlaying,
    setPlaying,
    toast,
    showToast,
  } = useEngineStore();

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  if (isStandalonePlayUrl()) {
    return <StandalonePlayer />;
  }

  if (viewMode === 'launcher') {
    return (
      <>
        <ProjectLauncher />
        {toast && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded bg-[#161619] text-zinc-100 text-xs font-medium border border-[#3B82F6] pointer-events-none">
            {toast}
          </div>
        )}
      </>
    );
  }

  const activeScene = getActiveSceneFrom(project);

  const handleTogglePlay = () => {
    if (!isPlaying) {
      setMainWorkspace('scene');
      setPlaying(true);
    } else {
      setPlaying(false);
    }
  };

  const handleEngineFullscreen = async () => {
    const res = await toggleFullscreen();
    if (!res.ok) {
      showToast('No iPhone, use Compartilhar → Tela de Início para tela cheia.');
    }
  };

  const handlePlayNewTab = () => {
    const opened = openGameInNewTab(project);
    if (!opened) {
      showToast('Permita pop-ups para abrir o jogo em uma nova aba.');
    }
  };

  const workspaceTabs: {
    id: MainWorkspace;
    label: string;
    short: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'scene', label: 'Cena 2D', short: 'Cena', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'events', label: 'Eventos', short: 'Eventos', icon: <Blocks className="w-3.5 h-3.5" /> },
    {
      id: 'sprites',
      label: 'Sprite Studio',
      short: 'Sprites',
      icon: <ImageIcon className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="h-full w-full flex flex-col bg-[#0E0E10] text-zinc-100 overflow-hidden">
      {/* UNIFIED COMPACT 44PX TOPBAR */}
      <header className="shrink-0 h-11 px-1.5 sm:px-3 bg-[#161619] border-b border-[#2A2A2F] flex items-center justify-between gap-1 sm:gap-2 z-30">
        {/* Left: Home/Logo + Project Name */}
        <div className="flex items-center gap-1 min-w-0 shrink-0">
          <button
            onClick={() => setViewMode('launcher')}
            className="w-7 h-7 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] flex items-center justify-center shrink-0 transition"
            title="Hub de Projetos"
          >
            <Home className="w-3.5 h-3.5 text-zinc-300" />
          </button>
          <button
            onClick={() => setProjectModalOpen(true)}
            className="flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-[#1E1E22] transition min-w-0"
            title="Opções do Projeto"
          >
            <Gamepad2 className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
            <span className="hidden sm:inline text-xs font-semibold text-zinc-100 truncate max-w-[140px]">
              {project.name}
            </span>
          </button>
        </div>

        {/* Center: Phase Selector + Main Workspace Tabs */}
        <div className="flex items-center gap-1.5 min-w-0">
          {!isPlaying && (
            <select
              value={project.activeSceneId}
              onChange={(e) => setActiveScene(e.target.value)}
              className="hidden lg:block bg-[#1E1E22] border border-[#2A2A2F] rounded px-2 py-1 text-xs text-zinc-200 font-medium focus:outline-none focus:border-[#3B82F6] max-w-[150px]"
              title="Fase ativa"
            >
              {project.scenes.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center bg-[#0E0E10] p-0.5 rounded border border-[#2A2A2F]">
            {workspaceTabs.map((tab) => {
              const active = mainWorkspace === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setMainWorkspace(tab.id)}
                  className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-sm text-[11px] font-medium transition ${
                    active
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className="hidden sm:inline">{tab.icon}</span>
                  <span className="sm:hidden">{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Fullscreen + Debug Colliders + Play / Play in New Tab */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={handleEngineFullscreen}
            className={`p-1.5 rounded border transition ${
              isFullscreen
                ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]'
                : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-400 hover:text-zinc-200'
            }`}
            title={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia da Engine'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            onClick={() =>
              updateWorldPhysics({ debugColliders: !activeScene.physics.debugColliders })
            }
            className={`flex items-center gap-1 p-1.5 sm:px-2 sm:py-1 rounded border text-[11px] font-medium transition ${
              activeScene.physics.debugColliders
                ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]'
                : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-400 hover:text-zinc-200'
            }`}
            title="Debug Colisão (Mostrar caixas de colisão)"
          >
            <Box className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Colisão</span>
          </button>

          <div className="flex items-center rounded overflow-hidden">
            <button
              onClick={handleTogglePlay}
              className={`flex items-center gap-1 px-2 sm:px-3 py-1 font-semibold text-xs transition active:scale-95 ${
                isPlaying
                  ? 'bg-red-600 hover:bg-red-500 text-white rounded'
                  : 'bg-[#10B981] hover:bg-[#059669] text-white'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Parar</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>Jogar</span>
                </>
              )}
            </button>
            {!isPlaying && (
              <button
                onClick={handlePlayNewTab}
                className="flex items-center justify-center px-1.5 py-1 bg-[#059669] hover:bg-[#047857] text-white border-l border-emerald-900/40 transition active:scale-95"
                title="Jogar em Nova Aba (Tela Cheia)"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <main className="flex-1 flex overflow-hidden relative">
        {/* CENA 2D */}
        {mainWorkspace === 'scene' && (
          <>
            {/* Desktop Left Dock: Fases + Árvore de Nós */}
            {!isPlaying && (
              <aside className="hidden md:block w-56 lg:w-60 shrink-0 border-r border-[#2A2A2F] overflow-hidden">
                <HierarchyPanel />
              </aside>
            )}

            {/* Center: 2D Viewport (Full screen on Mobile, center column on Desktop) */}
            <SceneViewport />

            {/* Desktop Right Dock: Unified Inspector (NO duplicated tabs!) */}
            {!isPlaying && (
              <aside className="hidden md:block w-72 lg:w-80 shrink-0 border-l border-[#2A2A2F] overflow-hidden">
                <InspectorPanel />
              </aside>
            )}

            {/* MOBILE NON-BLOCKING BOTTOM SHEET DRAWERS (< 768px) */}
            {!isPlaying && mobileDrawer !== 'none' && (
              <div className="md:hidden fixed inset-x-0 bottom-0 z-40 h-[46vh] bg-[#161619] border-t border-[#2A2A2F] shadow-2xl flex flex-col">
                <div className="shrink-0 flex items-center justify-between px-3 py-1.5 bg-[#161619] border-b border-[#2A2A2F]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    {mobileDrawer === 'tree' ? (
                      <>
                        <Layers className="w-3.5 h-3.5 text-[#3B82F6]" />
                        <span>Fases & Árvore de Nós</span>
                      </>
                    ) : (
                      <>
                        <Sliders className="w-3.5 h-3.5 text-[#3B82F6]" />
                        <span>Inspetor</span>
                      </>
                    )}
                  </div>
                  <div className="w-8 h-1 rounded-full bg-[#2A2A2F]" />
                  <button
                    onClick={() => setMobileDrawer('none')}
                    className="p-1 rounded text-zinc-400 hover:text-white hover:bg-[#1E1E22]"
                    title="Fechar gaveta"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-hidden">
                  {mobileDrawer === 'tree' ? <HierarchyPanel /> : <InspectorPanel />}
                </div>
              </div>
            )}
          </>
        )}

        {/* EVENTOS (GDevelop Event Sheet + Natural Language) */}
        {mainWorkspace === 'events' && (
          <>
            <aside className="hidden md:block w-56 lg:w-60 shrink-0 border-r border-[#2A2A2F] overflow-hidden">
              <HierarchyPanel />
            </aside>
            <div className="flex-1 overflow-hidden">
              <LogicPanel />
            </div>
          </>
        )}

        {/* SPRITE STUDIO */}
        {mainWorkspace === 'sprites' && (
          <div className="flex-1 overflow-hidden">
            <SpriteEditor />
          </div>
        )}

        {/* Discreet Toast */}
        {toast && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded bg-[#161619] text-zinc-100 text-xs font-medium border border-[#3B82F6] pointer-events-none">
            {toast}
          </div>
        )}
      </main>

      <ProjectModal open={projectModalOpen} onClose={() => setProjectModalOpen(false)} />
    </div>
  );
};

export default App;
