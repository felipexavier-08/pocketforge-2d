import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Crosshair,
  ExternalLink,
  Grid3X3,
  Hand,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
  MousePointer2,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  Sliders,
  Trash2,
  Trophy,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AxisLock, getActiveSceneFrom, useEngineStore } from '../store/useEngineStore';
import {
  getWorldTransform,
  isNodeEffectivelyVisible,
  worldToLocalPosition,
} from '../engine/hierarchy';
import { GameRuntime, HudSnapshot } from '../engine/runtime';
import { drawBackdrop } from '../engine/backdrop';
import { VirtualControlsOverlay } from './VirtualControlsOverlay';
import { NodeType } from '../types/engine';
import {
  enterFullscreen,
  exitFullscreen,
  getFullscreenElement,
  openGameInNewTab,
} from '../utils/fullscreen';

type DragKind = 'move' | 'move_x' | 'move_y' | 'resize_br' | 'resize_tr' | 'resize_bl' | 'resize_tl' | 'pan';

export const SceneViewport: React.FC = () => {
  const {
    project,
    selectedNodeId,
    selectNode,
    isPlaying,
    setPlaying,
    playKey,
    restartPlay,
    showToast,
    zoom,
    setZoom,
    editorTool,
    setEditorTool,
    axisLock,
    setAxisLock,
    showGizmos,
    toggleGizmos,
    editorPanX,
    editorPanY,
    setEditorPan,
    centerEditorOnNode,
    resetEditorView,
    updateNode,
    duplicateNode,
    deleteNode,
    updateScene,
    addNode,
    history,
    future,
    pushHistorySnapshot,
    undo,
    redo,
    mobileDrawer,
    setMobileDrawer,
  } = useEngineStore();

  const scene = getActiveSceneFrom(project);
  const { settings, physics, camera, controls, nodes } = scene;

  const containerRef = useRef<HTMLDivElement>(null);
  const editorCanvasRef = useRef<HTMLCanvasElement>(null);
  const playCanvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<GameRuntime | null>(null);

  const [containerSize, setContainerSize] = useState({ w: 640, h: 480 });
  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    sceneName: scene.name,
    variables: [],
  });
  const [gameMsg, setGameMsg] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [activeDragKind, setActiveDragKind] = useState<DragKind | null>(null);
  const [isStageFullscreen, setIsStageFullscreen] = useState(false);

  useEffect(() => {
    const syncFs = () => {
      setIsStageFullscreen(
        Boolean(containerRef.current && getFullscreenElement() === containerRef.current)
      );
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  useEffect(() => {
    if (!isPlaying && containerRef.current && getFullscreenElement() === containerRef.current) {
      void exitFullscreen();
    }
  }, [isPlaying]);

  const handleTogglePlayFullscreen = async () => {
    if (containerRef.current && getFullscreenElement() === containerRef.current) {
      await exitFullscreen();
      return;
    }
    const ok = await enterFullscreen(containerRef.current, settings.orientation);
    if (!ok) {
      showToast('No iPhone, abra em Nova Aba ou adicione à Tela de Início para tela cheia.');
    }
  };

  const handleOpenPlayNewTab = () => {
    const opened = openGameInNewTab(project);
    if (opened) {
      setPlaying(false);
    } else {
      showToast('Permita pop-ups para abrir o jogo em uma nova aba.');
    }
  };

  // Multi-touch Pinch-to-Zoom & 2-Finger Pan
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    startDist: number;
    startZoom: number;
    anchorWorldX: number;
    anchorWorldY: number;
  } | null>(null);

  const dragRef = useRef<{
    kind: DragKind;
    nodeId?: string;
    startClientX: number;
    startClientY: number;
    startWorldX: number;
    startWorldY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    moved: boolean;
  } | null>(null);

  const imageCache = useMemo(() => {
    const map = new Map<string, HTMLImageElement>();
    for (const spr of project.sprites) {
      if (spr.frames[0]) {
        const img = new Image();
        img.src = spr.frames[0];
        map.set(spr.id, img);
      }
    }
    return map;
  }, [project.sprites]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const recalc = () => {
      setContainerSize({
        w: Math.max(240, el.clientWidth),
        h: Math.max(200, el.clientHeight),
      });
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keyboard shortcuts on PC (Space pan, Ctrl+Z/Y undo/redo, Delete)
  useEffect(() => {
    if (isPlaying) return;
    const onDown = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement;
      if (typing) return;

      if (e.code === 'Space') setSpaceHeld(true);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && selectedNodeId) {
        e.preventDefault();
        duplicateNode(selectedNodeId);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeId) {
        e.preventDefault();
        deleteNode(selectedNodeId);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isPlaying, selectedNodeId, undo, redo, duplicateNode, deleteNode]);

  // --- PLAY MODE LIFECYCLE ---
  useEffect(() => {
    if (!isPlaying) {
      runtimeRef.current?.stop();
      runtimeRef.current = null;
      setGameMsg(null);
      return;
    }

    const canvas = playCanvasRef.current;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playKey]);

  // --- EDITOR CANVAS RENDER WITH INTERACTIVE GIZMOS ---
  useEffect(() => {
    if (isPlaying) return;
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = containerSize.w;
    const ch = containerSize.h;
    canvas.width = cw;
    canvas.height = ch;

    const draw = () => {
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = '#0B0B0D';
      ctx.fillRect(0, 0, cw, ch);

      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-editorPanX, -editorPanY);

      // Clip & render backdrop inside world bounds
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, settings.worldWidth, settings.worldHeight);
      ctx.clip();
      drawBackdrop(
        ctx,
        settings.backdrop || 'none',
        settings.backgroundColor,
        settings.worldWidth,
        settings.worldHeight,
        editorPanX * 0.5,
        editorPanY * 0.5
      );
      ctx.restore();

      // Subtle neutral grid
      if (settings.showGrid) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1 / zoom;
        const step = Math.max(8, settings.gridSize);
        ctx.beginPath();
        for (let x = step; x < settings.worldWidth; x += step) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, settings.worldHeight);
        }
        for (let y = step; y < settings.worldHeight; y += step) {
          ctx.moveTo(0, y);
          ctx.lineTo(settings.worldWidth, y);
        }
        ctx.stroke();
      }

      // World Bounds border (subtle technical border)
      ctx.strokeStyle = '#3B82F6';
      ctx.lineWidth = 1.25 / zoom;
      ctx.strokeRect(0, 0, settings.worldWidth, settings.worldHeight);

      ctx.fillStyle = '#71717A';
      ctx.font = `500 ${Math.max(9, Math.round(10 / zoom))}px "JetBrains Mono", monospace`;
      ctx.fillText(
        `${scene.name} · ${settings.worldWidth}×${settings.worldHeight}`,
        4,
        -7 / zoom
      );

      // Render Nodes
      const sorted = [...nodes].sort((a, b) => a.zIndex - b.zIndex);

      for (const node of sorted) {
        if (!isNodeEffectivelyVisible(node.id, nodes)) continue;
        const world = getWorldTransform(node.id, nodes);
        const w = node.width * world.scaleX;
        const h = node.height * world.scaleY;

        ctx.save();
        ctx.globalAlpha = node.opacity;
        ctx.translate(world.x, world.y);
        ctx.rotate((world.rotation * Math.PI) / 180);

        if (node.type === 'ui_button') {
          ctx.fillStyle = node.color;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1.25;
          ctx.strokeRect(-w / 2, -h / 2, w, h);
          ctx.fillStyle = '#ffffff';
          ctx.font = '600 13px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.buttonText || node.name, 0, 1);
        } else if (node.type === 'text') {
          ctx.fillStyle = node.color || '#F4F4F6';
          ctx.font = `600 ${node.fontSize ?? 15}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.textContent || node.name, 0, 0);
        } else if (node.spriteId && imageCache.has(node.spriteId)) {
          const img = imageCache.get(node.spriteId)!;
          const spr = project.sprites.find((s) => s.id === node.spriteId);
          if (img.complete && img.naturalWidth > 0) {
            ctx.imageSmoothingEnabled = !(spr?.pixelated ?? true);
            if (node.flipX) ctx.scale(-1, 1);
            ctx.drawImage(img, -w / 2, -h / 2, w, h);
          } else {
            ctx.fillStyle = node.color;
            ctx.fillRect(-w / 2, -h / 2, w, h);
          }
        } else if (node.type === 'empty') {
          ctx.strokeStyle = '#71717A';
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(-12, -12, 24, 24);
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = node.color;
          if (node.physics.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(w, h) / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-w / 2, -h / 2, w, h);
            if (node.type === 'platform') {
              ctx.fillStyle = node.physics.oneWay
                ? 'rgba(59, 130, 246, 0.55)'
                : 'rgba(255, 255, 255, 0.14)';
              ctx.fillRect(-w / 2, -h / 2, w, Math.min(3, h / 4));
              ctx.strokeStyle = 'rgba(0,0,0,0.45)';
              ctx.lineWidth = 1;
              ctx.strokeRect(-w / 2, -h / 2, w, h);
            }
          }
        }

        // Patrol / Chase overlay
        if (node.behaviors) {
          for (const b of node.behaviors) {
            if (!b.enabled) continue;
            if (b.type === 'patrol') {
              const d = b.distance ?? 100;
              ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
              ctx.lineWidth = 1.25 / zoom;
              ctx.setLineDash([4 / zoom, 3 / zoom]);
              ctx.beginPath();
              if (b.axis === 'y') {
                ctx.moveTo(0, -d);
                ctx.lineTo(0, d);
              } else {
                ctx.moveTo(-d, 0);
                ctx.lineTo(d, 0);
              }
              ctx.stroke();
              ctx.setLineDash([]);
            } else if (b.type === 'chase_player' && node.id === selectedNodeId) {
              ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
              ctx.lineWidth = 1 / zoom;
              ctx.setLineDash([5 / zoom, 4 / zoom]);
              ctx.beginPath();
              ctx.arc(0, 0, b.distance ?? 280, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }

        // Debug collider wireframe
        if (physics.debugColliders && node.physics.enabled) {
          ctx.strokeStyle = node.physics.isSensor
            ? '#F59E0B'
            : node.physics.bodyType === 'character'
              ? '#10B981'
              : '#3B82F6';
          ctx.lineWidth = 1.25 / zoom;
          ctx.setLineDash([3 / zoom, 3 / zoom]);
          if (node.physics.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(w, h) / 2, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.strokeRect(-w / 2, -h / 2, w, h);
          }
          ctx.setLineDash([]);
        }

        ctx.restore();

        // Parent-child connector
        if (node.parentId && (node.id === selectedNodeId || node.parentId === selectedNodeId)) {
          const parentW = getWorldTransform(node.parentId, nodes);
          ctx.save();
          ctx.strokeStyle = '#A1A1AA';
          ctx.lineWidth = 1.25 / zoom;
          ctx.setLineDash([4 / zoom, 3 / zoom]);
          ctx.beginPath();
          ctx.moveTo(parentW.x, parentW.y);
          ctx.lineTo(world.x, world.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Live Camera Frame Preview
      const camFollowTarget = camera.followNodeId
        ? nodes.find((n) => n.id === camera.followNodeId)
        : null;
      let camCx = camera.x;
      let camCy = camera.y;
      if (camFollowTarget) {
        const fw = getWorldTransform(camFollowTarget.id, nodes);
        camCx = fw.x + camera.offsetX;
        camCy = fw.y + camera.offsetY;
      }
      const camViewW = settings.width / (camera.zoom || 1);
      const camViewH = settings.height / (camera.zoom || 1);
      if (camera.clampToBounds) {
        camCx =
          settings.worldWidth <= camViewW
            ? settings.worldWidth / 2
            : Math.max(camViewW / 2, Math.min(settings.worldWidth - camViewW / 2, camCx));
        camCy =
          settings.worldHeight <= camViewH
            ? settings.worldHeight / 2
            : Math.max(camViewH / 2, Math.min(settings.worldHeight - camViewH / 2, camCy));
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
      ctx.lineWidth = 1.25 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(camCx - camViewW / 2, camCy - camViewH / 2, camViewW, camViewH);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.85)';
      ctx.font = `600 ${Math.max(9, Math.round(10 / zoom))}px "JetBrains Mono", monospace`;
      ctx.fillText(
        camFollowTarget ? `CAM · ${camFollowTarget.name}` : 'CAM',
        camCx - camViewW / 2 + 5 / zoom,
        camCy - camViewH / 2 + 12 / zoom
      );
      ctx.restore();

      // --- SELECTED NODE INTERACTIVE GIZMOS (X/Y Axis Arrows + 4 Corner Scale Handles) ---
      if (selectedNodeId) {
        const sel = nodes.find((n) => n.id === selectedNodeId);
        if (sel && isNodeEffectivelyVisible(sel.id, nodes)) {
          const w = getWorldTransform(sel.id, nodes);
          const sw = sel.width * Math.abs(w.scaleX);
          const sh = sel.height * Math.abs(w.scaleY);

          ctx.save();
          ctx.translate(w.x, w.y);

          // Active axis guide line during drag
          if (activeDragKind === 'move_x' || (activeDragKind === 'move' && axisLock === 'x')) {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
            ctx.lineWidth = 1 / zoom;
            ctx.beginPath();
            ctx.moveTo(-2000, 0);
            ctx.lineTo(2000, 0);
            ctx.stroke();
          }
          if (activeDragKind === 'move_y' || (activeDragKind === 'move' && axisLock === 'y')) {
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
            ctx.lineWidth = 1 / zoom;
            ctx.beginPath();
            ctx.moveTo(0, -2000);
            ctx.lineTo(0, 2000);
            ctx.stroke();
          }

          // Selection outline
          ctx.strokeStyle = '#3B82F6';
          ctx.lineWidth = 1.5 / zoom;
          ctx.strokeRect(-sw / 2 - 2 / zoom, -sh / 2 - 2 / zoom, sw + 4 / zoom, sh + 4 / zoom);

          // Compact name + coords tag above selection
          ctx.fillStyle = '#161619';
          ctx.strokeStyle = '#2A2A2F';
          ctx.lineWidth = 1 / zoom;
          ctx.font = `500 ${Math.max(9, Math.round(10 / zoom))}px "JetBrains Mono", monospace`;
          const tag = `${sel.name} (${Math.round(sel.x)}, ${Math.round(sel.y)})`;
          const tw = ctx.measureText(tag).width + 10 / zoom;
          const bh = 16 / zoom;
          ctx.fillRect(-tw / 2, -sh / 2 - bh - 7 / zoom, tw, bh);
          ctx.strokeRect(-tw / 2, -sh / 2 - bh - 7 / zoom, tw, bh);
          ctx.fillStyle = '#E4E4E7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, 0, -sh / 2 - bh / 2 - 7 / zoom);

          if (showGizmos) {
            // 4 Corner Scale Handles (visual 8px square, touch hit-area 40x40px!)
            const hs = 8 / zoom;
            const corners = [
              [-sw / 2, -sh / 2],
              [sw / 2, -sh / 2],
              [-sw / 2, sh / 2],
              [sw / 2, sh / 2],
            ];
            for (const [cx, cy] of corners) {
              ctx.fillStyle = '#0E0E10';
              ctx.strokeStyle = '#3B82F6';
              ctx.lineWidth = 1.75 / zoom;
              ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
              ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
            }

            // X-Axis Arrow (Subtle Red #EF4444)
            const arrowLen = Math.max(42 / zoom, sw / 2 + 30 / zoom);
            const arrowYLen = Math.max(42 / zoom, sh / 2 + 30 / zoom);
            const head = 8 / zoom;

            ctx.strokeStyle = activeDragKind === 'move_x' ? '#F87171' : '#EF4444';
            ctx.fillStyle = activeDragKind === 'move_x' ? '#F87171' : '#EF4444';
            ctx.lineWidth = 2 / zoom;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(arrowLen, 0);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(arrowLen + head, 0);
            ctx.lineTo(arrowLen - 1 / zoom, -head * 0.65);
            ctx.lineTo(arrowLen - 1 / zoom, head * 0.65);
            ctx.closePath();
            ctx.fill();

            // Y-Axis Arrow (Subtle Emerald #10B981)
            ctx.strokeStyle = activeDragKind === 'move_y' ? '#34D399' : '#10B981';
            ctx.fillStyle = activeDragKind === 'move_y' ? '#34D399' : '#10B981';
            ctx.lineWidth = 2 / zoom;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, arrowYLen);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, arrowYLen + head);
            ctx.lineTo(-head * 0.65, arrowYLen - 1 / zoom);
            ctx.lineTo(head * 0.65, arrowYLen - 1 / zoom);
            ctx.closePath();
            ctx.fill();

            // Center pivot dot
            ctx.fillStyle = '#F4F4F6';
            ctx.beginPath();
            ctx.arc(0, 0, 3.2 / zoom, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        }
      }

      ctx.restore();
    };

    draw();
    const raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [
    isPlaying,
    containerSize,
    zoom,
    editorPanX,
    editorPanY,
    project.sprites,
    scene,
    settings,
    physics,
    camera,
    nodes,
    selectedNodeId,
    showGizmos,
    axisLock,
    activeDragKind,
    imageCache,
  ]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = editorCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - rect.width / 2) / zoom + editorPanX,
      y: (sy - rect.height / 2) / zoom + editorPanY,
    };
  };

  // --- POINTER HANDLERS WITH 40×40PX CALIBRATED GIZMO HIT TARGETS & PINCH ZOOM ---
  const handleEditorPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch Pinch-to-Zoom & 2-Finger Pan
    if (activePointersRef.current.size >= 2) {
      dragRef.current = null;
      setActiveDragKind(null);
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const anchor = screenToWorld(midX, midY);
      pinchStateRef.current = {
        startDist: dist,
        startZoom: zoom,
        anchorWorldX: anchor.x,
        anchorWorldY: anchor.y,
      };
      return;
    }

    const isPanning = editorTool === 'pan' || spaceHeld || e.button === 1;
    const worldPt = screenToWorld(e.clientX, e.clientY);

    if (isPanning) {
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorldX: worldPt.x,
        startWorldY: worldPt.y,
        origX: editorPanX,
        origY: editorPanY,
        origW: 0,
        origH: 0,
        moved: false,
      };
      setActiveDragKind('pan');
      return;
    }

    // 1. Check Selected Node Gizmo Handles FIRST (40x40px screen-space hit area => 20/zoom radius!)
    if (selectedNodeId && showGizmos) {
      const sel = nodes.find((n) => n.id === selectedNodeId);
      if (sel && isNodeEffectivelyVisible(sel.id, nodes)) {
        const w = getWorldTransform(sel.id, nodes);
        const sw = sel.width * Math.abs(w.scaleX);
        const sh = sel.height * Math.abs(w.scaleY);
        const hitR = 22 / zoom; // 44px diameter touch target!

        const arrowXTip = { x: w.x + Math.max(42 / zoom, sw / 2 + 30 / zoom), y: w.y };
        const arrowYTip = { x: w.x, y: w.y + Math.max(42 / zoom, sh / 2 + 30 / zoom) };

        const startGizmoDrag = (kind: DragKind) => {
          pushHistorySnapshot();
          dragRef.current = {
            kind,
            nodeId: sel.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startWorldX: worldPt.x,
            startWorldY: worldPt.y,
            origX: w.x,
            origY: w.y,
            origW: sel.width,
            origH: sel.height,
            moved: false,
          };
          setActiveDragKind(kind);
        };

        if (Math.hypot(worldPt.x - arrowXTip.x, worldPt.y - arrowXTip.y) <= hitR) {
          startGizmoDrag('move_x');
          return;
        }
        if (Math.hypot(worldPt.x - arrowYTip.x, worldPt.y - arrowYTip.y) <= hitR) {
          startGizmoDrag('move_y');
          return;
        }

        const corners: [DragKind, number, number][] = [
          ['resize_br', w.x + sw / 2, w.y + sh / 2],
          ['resize_tr', w.x + sw / 2, w.y - sh / 2],
          ['resize_bl', w.x - sw / 2, w.y + sh / 2],
          ['resize_tl', w.x - sw / 2, w.y - sh / 2],
        ];
        for (const [kind, cx, cy] of corners) {
          if (Math.hypot(worldPt.x - cx, worldPt.y - cy) <= hitR * 0.9) {
            startGizmoDrag(kind);
            return;
          }
        }
      }
    }

    // 2. Hit test nodes
    const sorted = [...nodes]
      .filter((n) => isNodeEffectivelyVisible(n.id, nodes))
      .sort((a, b) => b.zIndex - a.zIndex);

    for (const node of sorted) {
      const w = getWorldTransform(node.id, nodes);
      const hw = Math.max(20 / zoom, (node.width * Math.abs(w.scaleX)) / 2);
      const hh = Math.max(20 / zoom, (node.height * Math.abs(w.scaleY)) / 2);
      if (
        worldPt.x >= w.x - hw &&
        worldPt.x <= w.x + hw &&
        worldPt.y >= w.y - hh &&
        worldPt.y <= w.y + hh
      ) {
        selectNode(node.id);
        pushHistorySnapshot();
        dragRef.current = {
          kind: 'move',
          nodeId: node.id,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startWorldX: worldPt.x,
          startWorldY: worldPt.y,
          origX: w.x,
          origY: w.y,
          origW: node.width,
          origH: node.height,
          moved: false,
        };
        setActiveDragKind('move');
        return;
      }
    }

    // 3. Background tap/pan
    selectNode(null);
    dragRef.current = {
      kind: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWorldX: worldPt.x,
      startWorldY: worldPt.y,
      origX: editorPanX,
      origY: editorPanY,
      origW: 0,
      origH: 0,
      moved: false,
    };
    setActiveDragKind('pan');
  };

  const handleEditorPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size >= 2 && pinchStateRef.current && editorCanvasRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const nextZoom = Math.max(
        0.25,
        Math.min(2.5, pinchStateRef.current.startZoom * (dist / pinchStateRef.current.startDist))
      );

      const rect = editorCanvasRef.current.getBoundingClientRect();
      const sx = midX - rect.left - rect.width / 2;
      const sy = midY - rect.top - rect.height / 2;
      const nextPanX = pinchStateRef.current.anchorWorldX - sx / nextZoom;
      const nextPanY = pinchStateRef.current.anchorWorldY - sy / nextZoom;

      setZoom(nextZoom);
      setEditorPan(Math.round(nextPanX), Math.round(nextPanY));
      return;
    }

    const drag = dragRef.current;
    if (!drag || !editorCanvasRef.current) return;

    if (drag.kind === 'pan') {
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      setEditorPan(Math.round(drag.origX - dx), Math.round(drag.origY - dy));
      return;
    }

    const pt = screenToWorld(e.clientX, e.clientY);
    const dx = pt.x - drag.startWorldX;
    const dy = pt.y - drag.startWorldY;
    const node = nodes.find((n) => n.id === drag.nodeId);
    if (!node) return;
    drag.moved = true;

    const snap = (v: number) =>
      settings.snapToGrid ? Math.round(v / Math.max(4, settings.gridSize)) * Math.max(4, settings.gridSize) : Math.round(v);

    if (drag.kind === 'move' || drag.kind === 'move_x' || drag.kind === 'move_y') {
      const lockX = drag.kind === 'move_y' || (drag.kind === 'move' && axisLock === 'y');
      const lockY = drag.kind === 'move_x' || (drag.kind === 'move' && axisLock === 'x');
      const nextWorldX = lockX ? drag.origX : snap(drag.origX + dx);
      const nextWorldY = lockY ? drag.origY : snap(drag.origY + dy);
      const local = worldToLocalPosition(nextWorldX, nextWorldY, node.parentId, nodes);
      updateNode(node.id, { x: Math.round(local.x), y: Math.round(local.y) }, false);
    } else if (drag.kind.startsWith('resize_')) {
      const sx = drag.kind.endsWith('l') ? -1 : 1;
      const sy = drag.kind.includes('_t') ? -1 : 1;
      const nextW = Math.max(16, snap(drag.origW + dx * sx * 2));
      const nextH = Math.max(16, snap(drag.origH + dy * sy * 2));
      updateNode(node.id, { width: nextW, height: nextH }, false);
    }
  };

  const handleEditorPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) pinchStateRef.current = null;
    if (activePointersRef.current.size === 0) {
      dragRef.current = null;
      setActiveDragKind(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (isPlaying || !editorCanvasRef.current) return;
    e.preventDefault();
    const rect = editorCanvasRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left - rect.width / 2;
    const sy = e.clientY - rect.top - rect.height / 2;
    const worldBeforeX = sx / zoom + editorPanX;
    const worldBeforeY = sy / zoom + editorPanY;

    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.25, Math.min(2.5, zoom * factor));
    setZoom(nextZoom);
    setEditorPan(
      Math.round(worldBeforeX - sx / nextZoom),
      Math.round(worldBeforeY - sy / nextZoom)
    );
  };

  const handlePlayPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = playCanvasRef.current;
    if (!canvas || !runtimeRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * settings.width;
    const vy = ((e.clientY - rect.top) / rect.height) * settings.height;
    runtimeRef.current.clickViewportPoint(vx, vy);
  };

  const playScale = isStageFullscreen
    ? Math.min(containerSize.w / settings.width, containerSize.h / settings.height)
    : Math.min(
        (containerSize.w - 16) / settings.width,
        (containerSize.h - 16) / settings.height,
        1.35
      );
  const playStageW = Math.round(settings.width * playScale);
  const playStageH = Math.round(settings.height * playScale);

  const fitWholeLevel = () => {
    const pad = 32;
    const s = Math.min(
      (containerSize.w - pad) / settings.worldWidth,
      (containerSize.h - pad) / settings.worldHeight,
      1.2
    );
    setZoom(Math.max(0.25, s));
    setEditorPan(Math.round(settings.worldWidth / 2), Math.round(settings.worldHeight / 2));
  };

  const cycleAxisLock = () => {
    const order: AxisLock[] = ['none', 'x', 'y'];
    setAxisLock(order[(order.indexOf(axisLock) + 1) % order.length]);
  };

  const quickAddItems: { type: NodeType; label: string; desc: string }[] = [
    { type: 'sprite', label: 'Sprite2D / Corpo', desc: 'Personagem, inimigo ou objeto físico' },
    { type: 'platform', label: 'StaticBody (Plataforma)', desc: 'Chão sólido ou One-Way' },
    { type: 'ui_button', label: 'Botão na Cena', desc: 'Botão clicável no mundo' },
    { type: 'text', label: 'Label2D (Texto)', desc: 'Placa ou título na cena' },
    { type: 'trigger', label: 'Area2D (Sensor)', desc: 'Zona de detecção ou portal' },
    { type: 'empty', label: 'Node2D (Grupo)', desc: 'Contêiner pai na hierarquia' },
  ];

  const isLargeLevel =
    settings.worldWidth > settings.width + 40 || settings.worldHeight > settings.height + 40;

  return (
    <div className="relative flex-1 flex flex-col bg-[#0B0B0D] overflow-hidden select-none">
      {/* Compact Top Viewport Sub-bar (Mode/Pan/Zoom) */}
      <div className="flex items-center justify-between gap-1.5 px-2 py-1 bg-[#161619] border-b border-[#2A2A2F] text-xs z-10 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {!isPlaying ? (
            <>
              <div className="flex items-center bg-[#0E0E10] p-0.5 rounded border border-[#2A2A2F]">
                <button
                  onClick={() => setEditorTool('select')}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-medium transition ${
                    editorTool === 'select'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Mover e editar nós"
                >
                  <MousePointer2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Selecionar</span>
                </button>
                <button
                  onClick={() => setEditorTool('pan')}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-medium transition ${
                    editorTool === 'pan'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Navegar pelo mapa"
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Navegar</span>
                </button>
              </div>

              <button
                onClick={() => updateScene({ showGrid: !settings.showGrid })}
                className={`p-1 rounded border transition ${
                  settings.showGrid
                    ? 'bg-[#1E1E22] border-[#3B82F6] text-[#3B82F6]'
                    : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-500 hover:text-zinc-200'
                }`}
                title="Grade"
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>

              <span className="hidden sm:inline font-mono text-[10px] text-zinc-500 pl-1.5 tabular-nums">
                {Math.round(editorPanX)}, {Math.round(editorPanY)}
              </span>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#10B981]/15 text-[#10B981] font-mono text-[11px] font-semibold border border-[#10B981]/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                {hud.sceneName}
              </span>
              <button
                onClick={restartPlay}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E1E22] border border-[#2A2A2F] text-zinc-200 hover:bg-[#25252A] text-[11px]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reiniciar</span>
              </button>
            </div>
          )}
        </div>

        {/* Play Mode Fullscreen & Open in New Tab controls */}
        {isPlaying && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleTogglePlayFullscreen}
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium transition ${
                isStageFullscreen
                  ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]'
                  : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-200 hover:bg-[#25252A]'
              }`}
              title="Jogar em Tela Cheia"
            >
              {isStageFullscreen ? (
                <Minimize2 className="w-3 h-3" />
              ) : (
                <Maximize2 className="w-3 h-3" />
              )}
              <span>Tela Cheia</span>
            </button>
            <button
              onClick={handleOpenPlayNewTab}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/40 text-[#10B981] text-[11px] font-medium transition"
              title="Abrir jogo em nova aba (ideal para modo paisagem no celular)"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Nova Aba</span>
            </button>
          </div>
        )}

        {/* Zoom & Navigation controls */}
        {!isPlaying && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={fitWholeLevel}
              className="px-2 py-0.5 rounded bg-[#1E1E22] border border-[#2A2A2F] text-[11px] text-zinc-300 hover:bg-[#25252A]"
            >
              Ver Fase
            </button>
            {selectedNodeId && (
              <button
                onClick={() => centerEditorOnNode(selectedNodeId)}
                className="p-1 rounded bg-[#1E1E22] border border-[#2A2A2F] text-zinc-300 hover:text-white"
                title="Focar objeto selecionado"
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setZoom(zoom - 0.15)}
              className="p-1 rounded bg-[#1E1E22] border border-[#2A2A2F] text-zinc-400 hover:text-zinc-200"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetEditorView}
              className="px-1.5 py-0.5 rounded bg-[#1E1E22] border border-[#2A2A2F] text-zinc-300 font-mono text-[10px] tabular-nums"
              title="Resetar zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom(zoom + 0.15)}
              className="p-1 rounded bg-[#1E1E22] border border-[#2A2A2F] text-zinc-400 hover:text-zinc-200"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Canvas Stage */}
      <div
        ref={containerRef}
        className="relative flex-1 flex items-center justify-center overflow-hidden"
      >
        {!isPlaying && (
          <canvas
            ref={editorCanvasRef}
            onPointerDown={handleEditorPointerDown}
            onPointerMove={handleEditorPointerMove}
            onPointerUp={handleEditorPointerUp}
            onPointerCancel={handleEditorPointerUp}
            onWheel={handleWheel}
            className={`w-full h-full block touch-none ${
              editorTool === 'pan' || spaceHeld
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-default'
            }`}
          />
        )}

        {isPlaying && (
          <div
            className={`relative overflow-hidden bg-black ${
              isStageFullscreen ? '' : 'rounded-sm border border-[#2A2A2F]'
            }`}
            style={{ width: playStageW, height: playStageH }}
          >
            <canvas
              ref={playCanvasRef}
              width={settings.width}
              height={settings.height}
              onPointerDown={handlePlayPointerDown}
              className="w-full h-full block touch-none cursor-pointer"
            />

            {settings.showScoreHud && (
              <div className="absolute top-2 left-2 pointer-events-none flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#0E0E10]/85 border border-[#2A2A2F] text-xs font-mono font-semibold text-zinc-100">
                  <Trophy className="w-3 h-3 text-amber-400" />
                  <span>{hud.score}</span>
                </div>
                {hud.variables.map((v) => (
                  <div
                    key={v.name}
                    className="px-2 py-0.5 rounded-sm bg-[#0E0E10]/85 border border-[#2A2A2F] text-xs font-mono font-semibold text-zinc-200"
                  >
                    {v.name}: {v.value}
                  </div>
                ))}
              </div>
            )}

            {gameMsg && (
              <div className="absolute top-11 left-1/2 -translate-x-1/2 pointer-events-none px-3 py-1 rounded-sm bg-[#161619]/95 border border-[#3B82F6] text-zinc-100 text-xs font-medium whitespace-nowrap">
                {gameMsg}
              </div>
            )}

            <VirtualControlsOverlay
              config={controls}
              interactive={true}
              scale={Math.max(0.68, Math.min(1.05, playStageW / 500))}
              onAxisChange={(x, y) => runtimeRef.current?.setVirtualAxis(x, y)}
              onButtonPress={(id) => runtimeRef.current?.pressButton(id)}
              onButtonRelease={(id) => runtimeRef.current?.releaseButton(id)}
            />
          </div>
        )}

        {/* Floating Controls inside Stage Fullscreen */}
        {isPlaying && isStageFullscreen && (
          <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-[max(0.5rem,env(safe-area-inset-right))] z-40 flex items-center gap-1 p-1 rounded bg-[#0E0E10]/75 backdrop-blur-sm border border-[#2A2A2F]">
            <button
              onClick={restartPlay}
              className="p-1.5 rounded text-zinc-300 hover:text-white hover:bg-[#1E1E22]"
              title="Reiniciar fase"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={handleTogglePlayFullscreen}
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#1E1E22] hover:bg-[#25252A] text-zinc-100 text-xs font-medium"
              title="Sair da Tela Cheia"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        )}

        {/* Discreet Interactive Minimap (Desktop large levels) */}
        {!isPlaying && isLargeLevel && (
          <div
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
              setEditorPan(
                Math.round(rx * settings.worldWidth),
                Math.round(ry * settings.worldHeight)
              );
            }}
            className="hidden sm:block absolute top-2.5 right-2.5 z-20 w-36 h-14 bg-[#0E0E10]/90 border border-[#2A2A2F] rounded-sm overflow-hidden cursor-pointer"
            title="Minimapa — clique para navegar"
          >
            {nodes.map((n) => {
              if (!n.visible) return null;
              const lx = (n.x / settings.worldWidth) * 100;
              const ly = (n.y / settings.worldHeight) * 100;
              const lw = Math.max(2, (n.width / settings.worldWidth) * 100);
              const lh = Math.max(2, (n.height / settings.worldHeight) * 100);
              return (
                <div
                  key={n.id}
                  className="absolute pointer-events-none"
                  style={{
                    left: `${lx - lw / 2}%`,
                    top: `${ly - lh / 2}%`,
                    width: `${lw}%`,
                    height: `${lh}%`,
                    backgroundColor: n.id === selectedNodeId ? '#3B82F6' : '#52525B',
                  }}
                />
              );
            })}
            <div
              className="absolute border border-[#3B82F6] bg-[#3B82F6]/15 pointer-events-none"
              style={{
                left: `${((editorPanX - containerSize.w / (2 * zoom)) / settings.worldWidth) * 100}%`,
                top: `${((editorPanY - containerSize.h / (2 * zoom)) / settings.worldHeight) * 100}%`,
                width: `${Math.min(100, (containerSize.w / zoom / settings.worldWidth) * 100)}%`,
                height: `${Math.min(100, (containerSize.h / zoom / settings.worldHeight) * 100)}%`,
              }}
            />
          </div>
        )}

        {/* Quick-Add Node Floating Menu */}
        {!isPlaying && (
          <div className="absolute bottom-2.5 right-2.5 z-20">
            {showAddMenu && (
              <div className="mb-1.5 w-56 rounded bg-[#161619] border border-[#2A2A2F] shadow-xl p-1 space-y-0.5">
                {quickAddItems.map((item) => (
                  <button
                    key={item.type}
                    onClick={() => {
                      addNode(item.type);
                      setShowAddMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-sm hover:bg-[#1E1E22] transition flex flex-col"
                  >
                    <span className="text-xs font-medium text-zinc-100">{item.label}</span>
                    <span className="text-[10px] text-zinc-500">{item.desc}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => setShowAddMenu((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white font-medium text-xs transition"
              title="Adicionar Nó à Cena"
            >
              <Plus className={`w-3.5 h-3.5 transition-transform ${showAddMenu ? 'rotate-45' : ''}`} />
              <span>Nó</span>
            </button>
          </div>
        )}
      </div>

      {/* COMPACT QUICK ACTIONS BAR (Replaces verbose footer + Mobile Drawer Triggers) */}
      {!isPlaying && (
        <div className="shrink-0 bg-[#161619] border-t border-[#2A2A2F] px-2 py-1.5 flex items-center justify-between gap-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-20">
          {/* Mobile Left Drawer Trigger: Árvore */}
          <button
            onClick={() => setMobileDrawer(mobileDrawer === 'tree' ? 'none' : 'tree')}
            className={`md:hidden shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded border text-[11px] font-medium transition ${
              mobileDrawer === 'tree'
                ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Nós</span>
          </button>

          {/* Center Quick Actions Strip */}
          <div className="flex-1 flex items-center justify-center gap-1 overflow-x-auto no-scrollbar">
            <button
              onClick={undo}
              disabled={history.length === 0}
              className="p-1.5 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-300 disabled:opacity-30 shrink-0"
              title="Desfazer (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={future.length === 0}
              className="p-1.5 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-300 disabled:opacity-30 shrink-0"
              title="Refazer (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-4 bg-[#2A2A2F] mx-0.5 shrink-0" />

            <button
              onClick={() => selectedNodeId && duplicateNode(selectedNodeId)}
              disabled={!selectedNodeId}
              className="p-1.5 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-300 disabled:opacity-30 shrink-0"
              title="Duplicar nó (Ctrl+D)"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => selectedNodeId && deleteNode(selectedNodeId)}
              disabled={!selectedNodeId}
              className="p-1.5 rounded bg-[#1E1E22] hover:bg-red-500/20 border border-[#2A2A2F] hover:border-red-500/40 text-zinc-300 hover:text-red-400 disabled:opacity-30 shrink-0"
              title="Deletar nó (Del)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-4 bg-[#2A2A2F] mx-0.5 shrink-0" />

            {/* Snap to Grid + 8 / 16 / 32 selector */}
            <div className="flex items-center bg-[#0E0E10] rounded border border-[#2A2A2F] shrink-0">
              <button
                onClick={() => updateScene({ snapToGrid: !settings.snapToGrid })}
                className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-l-sm transition ${
                  settings.snapToGrid
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Snap to Grid"
              >
                <Magnet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Snap</span>
              </button>
              <select
                value={[8, 16, 32].includes(settings.gridSize) ? settings.gridSize : 16}
                onChange={(e) =>
                  updateScene({ gridSize: Number(e.target.value), snapToGrid: true })
                }
                className="bg-[#1E1E22] text-zinc-300 font-mono text-[10px] px-1.5 py-1 rounded-r-sm border-l border-[#2A2A2F] focus:outline-none"
                title="Tamanho do Snap"
              >
                <option value={8}>8px</option>
                <option value={16}>16px</option>
                <option value={32}>32px</option>
              </select>
            </div>

            {/* Axis Lock */}
            <button
              onClick={cycleAxisLock}
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono shrink-0 transition ${
                axisLock !== 'none'
                  ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]'
                  : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-400 hover:text-zinc-200'
              }`}
              title="Travar eixo de arrasto (Livre / X / Y)"
            >
              <Lock className="w-3 h-3" />
              <span>{axisLock === 'none' ? 'XY' : axisLock.toUpperCase()}</span>
            </button>

            {/* Toggle Gizmo */}
            <button
              onClick={toggleGizmos}
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium shrink-0 transition ${
                showGizmos
                  ? 'bg-[#1E1E22] border-[#3B82F6] text-zinc-100'
                  : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-500'
              }`}
              title="Mostrar/ocultar Gizmos de eixo e escala"
            >
              <Move className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Gizmo</span>
            </button>
          </div>

          {/* Mobile Right Drawer Trigger: Inspetor */}
          <button
            onClick={() => setMobileDrawer(mobileDrawer === 'inspector' ? 'none' : 'inspector')}
            className={`md:hidden shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded border text-[11px] font-medium transition ${
              mobileDrawer === 'inspector'
                ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Inspetor</span>
          </button>
        </div>
      )}
    </div>
  );
};
