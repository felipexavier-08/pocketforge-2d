import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';
import { GameRuntime, HudSnapshot } from '../engine/runtime';
import { getActiveSceneFrom, useEngineStore } from '../store/useEngineStore';
import { GameProject } from '../types/engine';
import {
  loadStandalonePlayPayload,
  STANDALONE_PLAY_STORAGE_KEY,
  useFullscreen,
} from '../utils/fullscreen';
import { VirtualControlsOverlay } from './VirtualControlsOverlay';

export const StandalonePlayer: React.FC = () => {
  const storeProject = useEngineStore((s) => s.project);
  const [project, setProject] = useState<GameProject>(
    () => loadStandalonePlayPayload() ?? storeProject
  );
  const [playKey, setPlayKey] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 960,
    h: typeof window !== 'undefined' ? window.innerHeight : 540,
  }));
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const active = getActiveSceneFrom(project);
    return { score: 0, sceneName: active.name, variables: [] };
  });
  const [gameMsg, setGameMsg] = useState<string | null>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [fsNotice, setFsNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<GameRuntime | null>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  const activeScene = useMemo(() => getActiveSceneFrom(project), [project]);
  const { settings, controls } = activeScene;

  // Update browser tab title
  useEffect(() => {
    document.title = `${project.name} — Jogar (PocketForge 2D)`;
  }, [project.name]);

  // Sync automatically if the Editor tab sends a fresh Play payload
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STANDALONE_PLAY_STORAGE_KEY) return;
      const fresh = loadStandalonePlayPayload();
      if (fresh) {
        setProject(fresh);
        setPlayKey((k) => k + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Track exact viewport size across resize, fullscreen, and mobile rotation
  useEffect(() => {
    const updateSize = () => {
      const vv = window.visualViewport;
      setViewport({
        w: Math.max(240, Math.round(vv?.width ?? window.innerWidth)),
        h: Math.max(200, Math.round(vv?.height ?? window.innerHeight)),
      });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    window.visualViewport?.addEventListener('resize', updateSize);
    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
      window.visualViewport?.removeEventListener('resize', updateSize);
    };
  }, []);

  // Start GameRuntime
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setGameMsg(null);

    const rt = new GameRuntime(project, {
      onHudChange: (snapshot) => setHud(snapshot),
      onMessage: (msg) => {
        setGameMsg(msg);
        setTimeout(() => setGameMsg((curr) => (curr === msg ? null : curr)), 2400);
      },
    });
    runtimeRef.current = rt;
    rt.start(canvas);

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      rt.pressKey(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      rt.releaseKey(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      rt.stop();
      runtimeRef.current = null;
    };
  }, [project, playKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !runtimeRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * settings.width;
    const vy = ((e.clientY - rect.top) / rect.height) * settings.height;
    runtimeRef.current.clickViewportPoint(vx, vy);
  };

  const handleFullscreen = async () => {
    const res = await toggleFullscreen(settings.orientation);
    if (!res.ok) {
      setFsNotice(
        settings.orientation === 'landscape'
          ? 'Gire o celular para paisagem ou adicione à Tela de Início para tela cheia.'
          : 'No iOS Safari, use Compartilhar → Tela de Início para tela cheia.'
      );
      setTimeout(() => setFsNotice(null), 3500);
    }
  };

  const handleCloseOrBack = () => {
    window.close();
    // If browser blocks window.close() (e.g. navigated directly), return to editor
    setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.delete('play');
      window.location.href = url.toString();
    }, 120);
  };

  // Fill the maximum possible screen space cleanly (no artificial 1.35 cap)
  const scale = Math.min(viewport.w / settings.width, viewport.h / settings.height);
  const stageW = Math.round(settings.width * scale);
  const stageH = Math.round(settings.height * scale);

  const isLandscapeGameInPortrait =
    settings.orientation === 'landscape' && viewport.h > viewport.w * 1.1;

  return (
    <div className="fixed inset-0 w-screen h-[100dvh] bg-black flex items-center justify-center overflow-hidden select-none touch-none">
      {/* Maximized Game Stage */}
      <div
        className="relative bg-black overflow-hidden"
        style={{ width: stageW, height: stageH }}
      >
        <canvas
          ref={canvasRef}
          width={settings.width}
          height={settings.height}
          onPointerDown={handlePointerDown}
          className="w-full h-full block touch-none cursor-pointer"
        />

        {/* In-game HUD */}
        {settings.showScoreHud && (
          <div className="absolute top-2.5 left-2.5 pointer-events-none flex flex-wrap items-center gap-1.5 z-10">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-[#0E0E10]/80 border border-[#2A2A2F] text-xs font-mono font-semibold text-zinc-100">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>{hud.score}</span>
            </div>
            {hud.variables.map((v) => (
              <div
                key={v.name}
                className="px-2.5 py-1 rounded-sm bg-[#0E0E10]/80 border border-[#2A2A2F] text-xs font-mono font-semibold text-zinc-200"
              >
                {v.name}: {v.value}
              </div>
            ))}
          </div>
        )}

        {/* In-game message toast */}
        {gameMsg && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 pointer-events-none px-3 py-1 rounded-sm bg-[#161619]/95 border border-[#3B82F6] text-zinc-100 text-xs font-medium whitespace-nowrap z-20">
            {gameMsg}
          </div>
        )}

        {/* Virtual Controls */}
        <VirtualControlsOverlay
          config={controls}
          interactive={true}
          scale={Math.max(0.72, Math.min(1.08, stageW / 540))}
          onAxisChange={(x, y) => runtimeRef.current?.setVirtualAxis(x, y)}
          onButtonPress={(id) => runtimeRef.current?.pressButton(id)}
          onButtonRelease={(id) => runtimeRef.current?.releaseButton(id)}
        />
      </div>

      {/* Discreet Floating Top-Right Controls */}
      <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-[max(0.5rem,env(safe-area-inset-right))] z-30 flex items-center gap-1 p-1 rounded bg-[#0E0E10]/75 backdrop-blur-sm border border-[#2A2A2F]/90">
        <button
          onClick={() => setPlayKey((k) => k + 1)}
          className="p-1.5 rounded text-zinc-300 hover:text-white hover:bg-[#1E1E22] transition"
          title="Reiniciar fase"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          onClick={handleFullscreen}
          className={`flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium transition ${
            isFullscreen
              ? 'bg-[#3B82F6]/20 text-[#3B82F6] hover:bg-[#3B82F6]/30'
              : 'bg-[#10B981] hover:bg-[#059669] text-white'
          }`}
          title={isFullscreen ? 'Sair da Tela Cheia' : 'Entrar em Tela Cheia'}
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tela Cheia</span>
            </>
          )}
        </button>
        <button
          onClick={handleCloseOrBack}
          className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-[#1E1E22] transition"
          title="Fechar aba / Voltar ao Editor"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Non-blocking Fullscreen / Landscape prompt when not in fullscreen */}
      {!isFullscreen && !hintDismissed && (
        <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded bg-[#161619]/95 border border-[#2A2A2F] shadow-xl max-w-[92vw]">
          <button
            onClick={handleFullscreen}
            className="flex items-center gap-2 text-xs font-medium text-zinc-100 hover:text-white transition"
          >
            {isLandscapeGameInPortrait ? (
              <Smartphone className="w-4 h-4 text-[#10B981] rotate-90 shrink-0" />
            ) : (
              <Maximize2 className="w-4 h-4 text-[#10B981] shrink-0" />
            )}
            <span>
              {isLandscapeGameInPortrait
                ? 'Tela Cheia (Modo Paisagem)'
                : 'Toque para Tela Cheia'}
            </span>
          </button>
          <button
            onClick={() => setHintDismissed(true)}
            className="p-0.5 rounded text-zinc-500 hover:text-zinc-200"
            title="Ocultar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Fallback notice (e.g. iOS Safari) */}
      {fsNotice && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded bg-[#161619]/95 border border-[#3B82F6] text-zinc-100 text-xs font-medium max-w-[90vw] text-center">
          {fsNotice}
        </div>
      )}
    </div>
  );
};
