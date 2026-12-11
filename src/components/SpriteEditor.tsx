import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Circle,
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  Layers,
  Minus,
  PaintBucket,
  Pencil,
  Pipette,
  Play,
  Plus,
  Square,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useEngineStore, uid } from '../store/useEngineStore';
import { SpriteAsset } from '../types/engine';

type DrawTool = 'pencil' | 'eraser' | 'fill' | 'eyedropper' | 'line' | 'rect' | 'circle';

const PALETTE = [
  '#0f172a',
  '#ffffff',
  '#94a3b8',
  '#ef4444',
  '#f97316',
  '#facc15',
  '#22c55e',
  '#10b981',
  '#06b6d4',
  '#38bdf8',
  '#3b82f6',
  '#6366f1',
  '#a855f7',
  '#ec4899',
  '#78350f',
  '#fde68a',
];

function createEmptyDataUrl(w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.toDataURL('image/png');
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

function floodFill(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillColor: string
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (startX < 0 || startY < 0 || startX >= w || startY >= h) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const idx = (startY * w + startX) * 4;
  const target: [number, number, number, number] = [
    data[idx],
    data[idx + 1],
    data[idx + 2],
    data[idx + 3],
  ];
  const fill = hexToRgba(fillColor);
  if (
    target[0] === fill[0] &&
    target[1] === fill[1] &&
    target[2] === fill[2] &&
    target[3] === fill[3]
  ) {
    return;
  }

  const stack: [number, number][] = [[startX, startY]];
  const visited = new Uint8Array(w * h);

  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const pos = y * w + x;
    if (visited[pos]) continue;
    const p = pos * 4;
    if (
      data[p] !== target[0] ||
      data[p + 1] !== target[1] ||
      data[p + 2] !== target[2] ||
      data[p + 3] !== target[3]
    ) {
      continue;
    }
    visited[pos] = 1;
    data[p] = fill[0];
    data[p + 1] = fill[1];
    data[p + 2] = fill[2];
    data[p + 3] = fill[3];

    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  ctx.putImageData(imgData, 0, 0);
}

export const SpriteEditor: React.FC = () => {
  const {
    project,
    selectedSpriteId,
    selectedNodeId,
    selectSprite,
    addSprite,
    updateSprite,
    deleteSprite,
    updateNode,
    addNode,
    showToast,
    setMainWorkspace,
  } = useEngineStore();

  const sprite =
    project.sprites.find((s) => s.id === selectedSpriteId) ?? project.sprites[0] ?? null;

  const [frameIndex, setFrameIndex] = useState(0);
  const [tool, setTool] = useState<DrawTool>('pencil');
  const [color, setColor] = useState('#38bdf8');
  const [brushSize, setBrushSize] = useState(1);
  const [filledShape, setFilledShape] = useState(true);
  const [mirrorX, setMirrorX] = useState(false);
  const [mirrorY, setMirrorY] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [onionSkin, setOnionSkin] = useState(false);
  const [newSize, setNewSize] = useState<number>(32);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewFrame, setPreviewFrame] = useState(0);
  const [undoStack, setUndoStack] = useState<string[]>([]);

  // Spritesheet import modal state
  const [sheetModal, setSheetModal] = useState<{
    dataUrl: string;
    name: string;
    cols: number;
    rows: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snapshotRef = useRef<ImageData | null>(null);
  const drawingRef = useRef(false);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);

  // Clamp frameIndex when switching sprites
  useEffect(() => {
    setFrameIndex(0);
    setUndoStack([]);
  }, [sprite?.id]);

  const safeFrameIndex = sprite ? Math.min(frameIndex, Math.max(0, sprite.frames.length - 1)) : 0;

  // Load current frame into canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sprite) return;
    canvas.width = sprite.width;
    canvas.height = sprite.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, sprite.width, sprite.height);
    const dataUrl = sprite.frames[safeFrameIndex];
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      ctx.imageSmoothingEnabled = !sprite.pixelated;
      ctx.clearRect(0, 0, sprite.width, sprite.height);
      ctx.drawImage(img, 0, 0, sprite.width, sprite.height);
    };
    img.src = dataUrl;
  }, [sprite?.id, safeFrameIndex, sprite?.width, sprite?.height, sprite?.frames[safeFrameIndex]]);

  // Animated preview loop
  useEffect(() => {
    if (!previewPlaying || !sprite || sprite.frames.length <= 1) {
      setPreviewFrame(0);
      return;
    }
    const id = setInterval(() => {
      setPreviewFrame((f) => (f + 1) % sprite.frames.length);
    }, 220);
    return () => clearInterval(id);
  }, [previewPlaying, sprite]);

  const saveCanvasToFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas || !sprite) return;
    const dataUrl = canvas.toDataURL('image/png');
    const nextFrames = [...sprite.frames];
    nextFrames[safeFrameIndex] = dataUrl;
    updateSprite(sprite.id, { frames: nextFrames });
  };

  const pushUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setUndoStack((prev) => [...prev.slice(-14), canvas.toDataURL('image/png')]);
  };

  const handleUndo = () => {
    if (!sprite || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    const nextFrames = [...sprite.frames];
    nextFrames[safeFrameIndex] = last;
    updateSprite(sprite.id, { frames: nextFrames });
  };

  const getPixelCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height);
    return {
      x: Math.max(0, Math.min(canvas.width - 1, x)),
      y: Math.max(0, Math.min(canvas.height - 1, y)),
    };
  };

  const stampPixel = (ctx: CanvasRenderingContext2D, x: number, y: number, isErase: boolean) => {
    const half = Math.floor(brushSize / 2);
    const drawAt = (px: number, py: number) => {
      if (isErase) {
        ctx.clearRect(px - half, py - half, brushSize, brushSize);
      } else {
        ctx.fillStyle = color;
        ctx.fillRect(px - half, py - half, brushSize, brushSize);
      }
    };
    drawAt(x, y);
    if (mirrorX) drawAt(ctx.canvas.width - 1 - x, y);
    if (mirrorY) drawAt(x, ctx.canvas.height - 1 - y);
    if (mirrorX && mirrorY) drawAt(ctx.canvas.width - 1 - x, ctx.canvas.height - 1 - y);
  };

  const drawBresenham = (
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    isErase: boolean
  ) => {
    let cx = x0;
    let cy = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      stampPixel(ctx, cx, cy, isErase);
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
  };

  const drawShapePreview = (
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;

    if (tool === 'line') {
      drawBresenham(ctx, x0, y0, x1, y1, false);
    } else if (tool === 'rect') {
      const rx = Math.min(x0, x1);
      const ry = Math.min(y0, y1);
      const rw = Math.abs(x1 - x0) + 1;
      const rh = Math.abs(y1 - y0) + 1;
      if (filledShape) ctx.fillRect(rx, ry, rw, rh);
      else ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    } else if (tool === 'circle') {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const rx = Math.max(1, Math.abs(x1 - x0) / 2);
      const ry = Math.max(1, Math.abs(y1 - y0) / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (filledShape) ctx.fill();
      else ctx.stroke();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !sprite) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const pt = getPixelCoords(e);

    if (tool === 'eyedropper') {
      const px = ctx.getImageData(pt.x, pt.y, 1, 1).data;
      if (px[3] > 0) {
        const hex =
          '#' +
          [px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
        setColor(hex);
        setTool('pencil');
      }
      return;
    }

    pushUndo();

    if (tool === 'fill') {
      floodFill(ctx, pt.x, pt.y, color);
      saveCanvasToFrame();
      return;
    }

    drawingRef.current = true;
    startPtRef.current = pt;
    lastPtRef.current = pt;

    if (tool === 'line' || tool === 'rect' || tool === 'circle') {
      snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } else {
      stampPixel(ctx, pt.x, pt.y, tool === 'eraser');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const pt = getPixelCoords(e);
    if (tool === 'pencil' || tool === 'eraser') {
      const prev = lastPtRef.current ?? pt;
      drawBresenham(ctx, prev.x, prev.y, pt.x, pt.y, tool === 'eraser');
      lastPtRef.current = pt;
    } else if (snapshotRef.current && startPtRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
      drawShapePreview(ctx, startPtRef.current.x, startPtRef.current.y, pt.x, pt.y);
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    snapshotRef.current = null;
    startPtRef.current = null;
    lastPtRef.current = null;
    saveCanvasToFrame();
  };

  const handleCreateNewSprite = (size: number) => {
    const fresh: SpriteAsset = {
      id: uid('spr'),
      name: `Sprite ${project.sprites.length + 1}`,
      width: size,
      height: size,
      pixelated: size <= 64,
      frames: [createEmptyDataUrl(size, size)],
    };
    addSprite(fresh);
    setFrameIndex(0);
    showToast(`Novo sprite ${size}×${size} criado!`);
  };

  const handleImportImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        let w = img.naturalWidth || 64;
        let h = img.naturalHeight || 64;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(16, Math.round(w * ratio));
          h = Math.max(16, Math.round(h * ratio));
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, w, h);
        const imported: SpriteAsset = {
          id: uid('spr'),
          name: file.name.replace(/\.[^.]+$/, ''),
          width: w,
          height: h,
          pixelated: w <= 64 && h <= 64,
          frames: [c.toDataURL('image/png')],
        };
        addSprite(imported);
        setFrameIndex(0);
        showToast(`Imagem "${imported.name}" importada!`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSelectSheet = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSheetModal({
        dataUrl: reader.result as string,
        name: file.name.replace(/\.[^.]+$/, ''),
        cols: 4,
        rows: 1,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const confirmSliceSheet = () => {
    if (!sheetModal) return;
    const img = new Image();
    img.onload = () => {
      const cols = Math.max(1, sheetModal.cols);
      const rows = Math.max(1, sheetModal.rows);
      const fw = Math.max(8, Math.floor(img.naturalWidth / cols));
      const fh = Math.max(8, Math.floor(img.naturalHeight / rows));
      const frames: string[] = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const slice = document.createElement('canvas');
          slice.width = fw;
          slice.height = fh;
          const ctx = slice.getContext('2d')!;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, c * fw, r * fh, fw, fh, 0, 0, fw, fh);
          frames.push(slice.toDataURL('image/png'));
        }
      }

      const imported: SpriteAsset = {
        id: uid('spr'),
        name: sheetModal.name,
        width: fw,
        height: fh,
        pixelated: fw <= 64,
        frames,
      };
      addSprite(imported);
      setFrameIndex(0);
      setSheetModal(null);
      showToast(`Spritesheet recortado em ${frames.length} frames!`);
    };
    img.src = sheetModal.dataUrl;
  };

  const addBlankFrame = () => {
    if (!sprite) return;
    const next = [...sprite.frames, createEmptyDataUrl(sprite.width, sprite.height)];
    updateSprite(sprite.id, { frames: next });
    setFrameIndex(next.length - 1);
  };

  const duplicateCurrentFrame = () => {
    if (!sprite) return;
    const current = sprite.frames[safeFrameIndex];
    const next = [...sprite.frames];
    next.splice(safeFrameIndex + 1, 0, current);
    updateSprite(sprite.id, { frames: next });
    setFrameIndex(safeFrameIndex + 1);
  };

  const deleteCurrentFrame = () => {
    if (!sprite || sprite.frames.length <= 1) return;
    const next = sprite.frames.filter((_, i) => i !== safeFrameIndex);
    updateSprite(sprite.id, { frames: next });
    setFrameIndex(Math.max(0, safeFrameIndex - 1));
  };

  const clearCurrentFrame = () => {
    if (!sprite || !canvasRef.current) return;
    pushUndo();
    const ctx = canvasRef.current.getContext('2d');
    ctx?.clearRect(0, 0, sprite.width, sprite.height);
    saveCanvasToFrame();
  };

  const tools: { id: DrawTool; icon: React.ReactNode; label: string }[] = [
    { id: 'pencil', icon: <Pencil className="w-4 h-4" />, label: 'Lápis' },
    { id: 'eraser', icon: <Eraser className="w-4 h-4" />, label: 'Borracha' },
    { id: 'fill', icon: <PaintBucket className="w-4 h-4" />, label: 'Balde' },
    { id: 'eyedropper', icon: <Pipette className="w-4 h-4" />, label: 'Cor' },
    { id: 'line', icon: <Minus className="w-4 h-4 -rotate-45" />, label: 'Linha' },
    { id: 'rect', icon: <Square className="w-4 h-4" />, label: 'Retâng.' },
    { id: 'circle', icon: <Circle className="w-4 h-4" />, label: 'Círculo' },
  ];

  return (
    <div className="flex flex-col lg:flex-row h-full bg-engine-bg text-slate-100 overflow-hidden">
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleImportImage}
        className="hidden"
      />
      <input
        ref={sheetInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleSelectSheet}
        className="hidden"
      />

      {/* Left/Top Sprite Library */}
      <div className="lg:w-64 shrink-0 bg-engine-panel border-b lg:border-b-0 lg:border-r border-engine-border flex flex-col">
        <div className="p-2.5 border-b border-engine-border space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Biblioteca ({project.sprites.length})
            </h2>
            <div className="flex items-center gap-1">
              <select
                value={newSize}
                onChange={(e) => setNewSize(Number(e.target.value))}
                className="bg-engine-bg border border-engine-border rounded px-1.5 py-1 text-[11px]"
                title="Resolução do novo sprite"
              >
                <option value={16}>16×16</option>
                <option value={32}>32×32</option>
                <option value={64}>64×64</option>
                <option value={128}>128×128</option>
              </select>
              <button
                onClick={() => handleCreateNewSprite(newSize)}
                className="flex items-center gap-1 px-2 py-1 rounded-sm bg-engine-accent hover:bg-engine-accentHover text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-engine-card hover:bg-slate-700 border border-engine-border text-[11px] font-semibold text-sky-300"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar IMG
            </button>
            <button
              onClick={() => sheetInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-engine-card hover:bg-slate-700 border border-engine-border text-[11px] font-semibold text-amber-300"
            >
              <Layers className="w-3.5 h-3.5" />
              Spritesheet
            </button>
          </div>
        </div>

        <div className="flex lg:flex-col gap-1.5 p-2 overflow-x-auto lg:overflow-y-auto">
          {project.sprites.map((spr) => (
            <button
              key={spr.id}
              onClick={() => selectSprite(spr.id)}
              className={`shrink-0 flex items-center gap-2 p-1.5 rounded-sm border text-left transition ${
                spr.id === sprite?.id
                  ? 'bg-engine-accent/25 border-engine-accent text-white'
                  : 'bg-engine-card border-engine-border text-slate-300 hover:bg-engine-hover'
              }`}
            >
              <div className="w-10 h-10 rounded-lg checkerboard flex items-center justify-center overflow-hidden shrink-0 border border-white/10">
                {spr.frames[0] && (
                  <img
                    src={spr.frames[0]}
                    alt={spr.name}
                    className={`w-full h-full object-contain ${spr.pixelated ? 'pixelated' : ''}`}
                  />
                )}
              </div>
              <div className="min-w-0 hidden sm:block">
                <div className="text-xs font-semibold truncate max-w-[115px]">{spr.name}</div>
                <div className="text-[10px] text-slate-400">
                  {spr.width}×{spr.height} • {spr.frames.length}f
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Sprite Canvas & Tools */}
      {sprite ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Sprite Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-engine-panel/80 border-b border-engine-border">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={sprite.name}
                onChange={(e) => updateSprite(sprite.id, { name: e.target.value })}
                className="bg-engine-bg border border-engine-border rounded-lg px-2.5 py-1 text-xs font-bold text-white w-36 sm:w-44"
              />
              <span className="text-[11px] font-mono text-slate-400">
                {sprite.width}×{sprite.height}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {selectedNodeId && (
                <button
                  onClick={() => {
                    updateNode(selectedNodeId, { spriteId: sprite.id });
                    showToast(`Sprite "${sprite.name}" aplicado.`);
                    setMainWorkspace('scene');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium"
                >
                  <Check className="w-3.5 h-3.5" />
                  Usar no Objeto
                </button>
              )}
              <button
                onClick={() => {
                  addNode('sprite', { name: sprite.name, spriteId: sprite.id });
                  showToast(`"${sprite.name}" adicionado na cena.`);
                  setMainWorkspace('scene');
                }}
                className="px-2.5 py-1 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-200 text-xs font-medium"
              >
                + Na Cena
              </button>
              {project.sprites.length > 1 && (
                <button
                  onClick={() => deleteSprite(sprite.id)}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                  title="Excluir sprite"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Drawing Workspace */}
          <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
            {/* Tool Strip */}
            <div className="flex md:flex-col items-center gap-1.5 p-2 bg-engine-panel/60 border-b md:border-b-0 md:border-r border-engine-border overflow-x-auto shrink-0">
              {tools.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTool(t.id)}
                  title={t.label}
                  className={`p-2 rounded-sm border transition shrink-0 ${
                    tool === t.id
                      ? 'bg-engine-accent border-sky-400 text-white'
                      : 'bg-engine-card border-engine-border text-slate-300 hover:text-white'
                  }`}
                >
                  {t.icon}
                </button>
              ))}
              <div className="w-px h-6 md:w-6 md:h-px bg-engine-border mx-1" />
              <button
                onClick={() => setMirrorX((v) => !v)}
                title="Espelho Horizontal"
                className={`p-2 rounded-xl border shrink-0 ${
                  mirrorX
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-engine-card border-engine-border text-slate-400'
                }`}
              >
                <FlipHorizontal2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setMirrorY((v) => !v)}
                title="Espelho Vertical"
                className={`p-2 rounded-xl border shrink-0 ${
                  mirrorY
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-engine-card border-engine-border text-slate-400'
                }`}
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowGrid((v) => !v)}
                title="Mostrar Grade"
                className={`p-2 rounded-xl border shrink-0 ${
                  showGrid
                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                    : 'bg-engine-card border-engine-border text-slate-400'
                }`}
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Desfazer"
                className="p-2 rounded-xl border bg-engine-card border-engine-border text-slate-300 disabled:opacity-35 shrink-0"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                onClick={clearCurrentFrame}
                title="Limpar frame"
                className="p-2 rounded-xl border bg-rose-500/15 border-rose-500/30 text-rose-300 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Center Canvas */}
            <div className="flex-1 flex flex-col items-center justify-center p-4 gap-3 bg-[#0B0B0D] min-h-[280px]">
              <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-sm checkerboard border border-engine-border overflow-hidden">
                {/* Onion skin previous frame */}
                {onionSkin && safeFrameIndex > 0 && sprite.frames[safeFrameIndex - 1] && (
                  <img
                    src={sprite.frames[safeFrameIndex - 1]}
                    alt=""
                    className="absolute inset-0 w-full h-full object-contain opacity-30 pointer-events-none pixelated"
                  />
                )}

                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`w-full h-full block touch-none cursor-crosshair ${
                    sprite.pixelated ? 'pixelated' : ''
                  }`}
                />

                {/* CSS Grid Overlay */}
                {showGrid && sprite.width <= 64 && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(255,255,255,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.09) 1px, transparent 1px)',
                      backgroundSize: `${100 / sprite.width}% ${100 / sprite.height}%`,
                    }}
                  />
                )}
              </div>

              {/* Brush size & shape options */}
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs bg-engine-panel px-3 py-1.5 rounded-xl border border-engine-border">
                <label className="flex items-center gap-2">
                  <span className="text-slate-400">Tamanho: {brushSize}px</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-20"
                  />
                </label>
                {(tool === 'rect' || tool === 'circle') && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filledShape}
                      onChange={(e) => setFilledShape(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    Preenchido
                  </label>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onionSkin}
                    onChange={(e) => setOnionSkin(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  Onion Skin
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sprite.pixelated}
                    onChange={(e) => updateSprite(sprite.id, { pixelated: e.target.checked })}
                    className="accent-indigo-500"
                  />
                  Pixel Art
                </label>
              </div>
            </div>

            {/* Right Palette & Preview */}
            <div className="md:w-56 shrink-0 bg-engine-panel border-t md:border-t-0 md:border-l border-engine-border p-3 space-y-4">
              {/* Color picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300 uppercase">Cores</span>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-8 h-6 rounded cursor-pointer bg-transparent border border-engine-border"
                  />
                </div>
                <div className="grid grid-cols-8 md:grid-cols-4 gap-1.5">
                  {PALETTE.map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setColor(c);
                        if (tool === 'eraser') setTool('pencil');
                      }}
                      className={`h-7 rounded-lg border-2 transition ${
                        color.toLowerCase() === c.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              {/* Live Animation Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300 uppercase">Preview</span>
                  <button
                    onClick={() => setPreviewPlaying((v) => !v)}
                    className="flex items-center gap-1 text-[11px] text-indigo-300"
                  >
                    <Play className="w-3 h-3" />
                    {previewPlaying ? 'Pausar' : 'Animar'}
                  </button>
                </div>
                <div className="w-full h-24 rounded-xl checkerboard border border-engine-border flex items-center justify-center">
                  {sprite.frames[previewFrame % sprite.frames.length] && (
                    <img
                      src={sprite.frames[previewFrame % sprite.frames.length]}
                      alt="Preview"
                      className={`w-16 h-16 object-contain ${sprite.pixelated ? 'pixelated' : ''}`}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Animation Frames Timeline */}
          <div className="px-3 py-2 bg-engine-panel border-t border-engine-border flex items-center gap-2 overflow-x-auto shrink-0">
            <span className="text-[11px] font-bold uppercase text-slate-400 shrink-0">Frames:</span>
            {sprite.frames.map((frame, i) => (
              <button
                key={i}
                onClick={() => setFrameIndex(i)}
                className={`relative shrink-0 w-12 h-12 rounded-lg checkerboard border-2 overflow-hidden ${
                  i === safeFrameIndex ? 'border-indigo-400' : 'border-engine-border opacity-75'
                }`}
              >
                <img
                  src={frame}
                  alt={`Frame ${i + 1}`}
                  className={`w-full h-full object-contain ${sprite.pixelated ? 'pixelated' : ''}`}
                />
                <span className="absolute bottom-0 right-0 px-1 text-[9px] font-bold bg-slate-950/80 text-white">
                  {i + 1}
                </span>
              </button>
            ))}

            <button
              onClick={addBlankFrame}
              className="shrink-0 w-10 h-12 rounded-lg border border-dashed border-indigo-500/60 text-indigo-300 hover:bg-indigo-500/15 flex items-center justify-center"
              title="Novo frame vazio"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={duplicateCurrentFrame}
              className="shrink-0 px-2.5 h-10 rounded-lg bg-engine-card border border-engine-border text-xs text-slate-200 flex items-center gap-1"
              title="Duplicar frame"
            >
              <Copy className="w-3.5 h-3.5" />
              Dup
            </button>
            {sprite.frames.length > 1 && (
              <button
                onClick={deleteCurrentFrame}
                className="shrink-0 p-2 rounded-lg bg-rose-500/15 text-rose-300"
                title="Remover frame"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
          Crie ou importe um sprite para começar.
        </div>
      )}

      {/* Spritesheet Slice Modal */}
      {sheetModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-engine-panel border border-engine-border p-4 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white">Recortar Spritesheet</h3>
            <div className="w-full h-36 rounded-xl checkerboard border border-engine-border flex items-center justify-center overflow-hidden p-2">
              <img
                src={sheetModal.dataUrl}
                alt="Spritesheet"
                className="max-w-full max-h-full object-contain pixelated"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Colunas (Horizontal)</span>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={sheetModal.cols}
                  onChange={(e) =>
                    setSheetModal({ ...sheetModal, cols: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full bg-engine-bg border border-engine-border rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Linhas (Vertical)</span>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={sheetModal.rows}
                  onChange={(e) =>
                    setSheetModal({ ...sheetModal, rows: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full bg-engine-bg border border-engine-border rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setSheetModal(null)}
                className="flex-1 py-2 rounded-xl bg-engine-card border border-engine-border text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                onClick={confirmSliceSheet}
                className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
              >
                Importar ({sheetModal.cols * sheetModal.rows} frames)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
