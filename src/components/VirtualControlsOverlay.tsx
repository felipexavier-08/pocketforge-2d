import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { MobileControlsConfig } from '../types/engine';

interface VirtualControlsOverlayProps {
  config: MobileControlsConfig;
  interactive: boolean;
  scale?: number;
  onAxisChange?: (x: number, y: number) => void;
  onButtonPress?: (id: string) => void;
  onButtonRelease?: (id: string) => void;
}

export const VirtualControlsOverlay: React.FC<VirtualControlsOverlayProps> = ({
  config,
  interactive,
  scale = 1,
  onAxisChange,
  onButtonPress,
  onButtonRelease,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [activeDirs, setActiveDirs] = useState<Set<string>>(new Set());
  const [pressedBtns, setPressedBtns] = useState<Set<string>>(new Set());
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  if (!config.enabled) return null;

  const padSize = Math.round(config.padSize * scale);
  const maxDist = padSize * 0.36;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyPointerId.current = e.pointerId;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onAxisChange?.(0, 0);
  };

  const updateJoy = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxDist);
    const angle = Math.atan2(dy, dx);
    const nx = dist > 2 ? Math.cos(angle) * clamped : 0;
    const ny = dist > 2 ? Math.sin(angle) * clamped : 0;
    setKnob({ x: nx, y: ny });
    onAxisChange?.(nx / maxDist, ny / maxDist);
  };

  const emitDpad = (next: Set<string>) => {
    let x = 0;
    let y = 0;
    if (next.has('left')) x -= 1;
    if (next.has('right')) x += 1;
    if (next.has('up')) y -= 1;
    if (next.has('down')) y += 1;
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }
    onAxisChange?.(x, y);
  };

  const handleDpadDown = (dir: string) => (e: React.PointerEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    const next = new Set(activeDirs);
    next.add(dir);
    setActiveDirs(next);
    emitDpad(next);
  };

  const handleDpadUp = (dir: string) => (e: React.PointerEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    const next = new Set(activeDirs);
    next.delete(dir);
    setActiveDirs(next);
    emitDpad(next);
  };

  return (
    <div
      className="absolute inset-0 pointer-events-none select-none overflow-hidden"
      style={{ opacity: config.opacity }}
    >
      {/* Analog Joystick (kept circular for natural ergonomic thumb motion) */}
      {config.padType === 'joystick' && (
        <div
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyUp}
          onPointerCancel={handleJoyUp}
          className={`absolute rounded-full border border-white/30 bg-[#0d0f13]/65 flex items-center justify-center touch-none ${
            interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
          }`}
          style={{
            width: padSize,
            height: padSize,
            left: `${config.padXPercent}%`,
            top: `${config.padYPercent}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="w-1.5 h-1.5 rounded-full bg-white/25" />
          <div
            className="absolute rounded-full bg-[#3B82F6]/85 border border-white/70"
            style={{
              width: padSize * 0.4,
              height: padSize * 0.4,
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
      )}

      {/* D-Pad */}
      {config.padType === 'dpad' && (
        <div
          className={`absolute grid grid-cols-3 grid-rows-3 gap-0.5 touch-none ${
            interactive ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{
            width: padSize,
            height: padSize,
            left: `${config.padXPercent}%`,
            top: `${config.padYPercent}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div />
          <button
            type="button"
            onPointerDown={handleDpadDown('up')}
            onPointerUp={handleDpadUp('up')}
            onPointerLeave={handleDpadUp('up')}
            className={`rounded-sm border border-white/25 flex items-center justify-center ${
              activeDirs.has('up') ? 'bg-engine-accent text-white' : 'bg-[#0d0f13]/80 text-slate-200'
            }`}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={handleDpadDown('left')}
            onPointerUp={handleDpadUp('left')}
            onPointerLeave={handleDpadUp('left')}
            className={`rounded-sm border border-white/25 flex items-center justify-center ${
              activeDirs.has('left') ? 'bg-engine-accent text-white' : 'bg-[#0d0f13]/80 text-slate-200'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="bg-[#0d0f13]/50" />
          <button
            type="button"
            onPointerDown={handleDpadDown('right')}
            onPointerUp={handleDpadUp('right')}
            onPointerLeave={handleDpadUp('right')}
            className={`rounded-sm border border-white/25 flex items-center justify-center ${
              activeDirs.has('right') ? 'bg-engine-accent text-white' : 'bg-[#0d0f13]/80 text-slate-200'
            }`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={handleDpadDown('down')}
            onPointerUp={handleDpadUp('down')}
            onPointerLeave={handleDpadUp('down')}
            className={`rounded-sm border border-white/25 flex items-center justify-center ${
              activeDirs.has('down') ? 'bg-engine-accent text-white' : 'bg-[#0d0f13]/80 text-slate-200'
            }`}
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <div />
        </div>
      )}

      {/* Action Buttons */}
      {config.buttons.map((btn) => {
        const isPressed = pressedBtns.has(btn.id);
        const btnSize = Math.round(btn.size * scale);
        return (
          <button
            key={btn.id}
            type="button"
            onPointerDown={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setPressedBtns((prev) => new Set(prev).add(btn.id));
              onButtonPress?.(btn.id);
            }}
            onPointerUp={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              setPressedBtns((prev) => {
                const next = new Set(prev);
                next.delete(btn.id);
                return next;
              });
              onButtonRelease?.(btn.id);
            }}
            onPointerCancel={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              setPressedBtns((prev) => {
                const next = new Set(prev);
                next.delete(btn.id);
                return next;
              });
              onButtonRelease?.(btn.id);
            }}
            className={`absolute rounded-full border border-white/50 font-bold text-white flex items-center justify-center text-center leading-tight touch-none transition-transform ${
              interactive ? 'pointer-events-auto active:scale-90' : 'pointer-events-none'
            } ${isPressed ? 'scale-90 brightness-125' : ''}`}
            style={{
              width: btnSize,
              height: btnSize,
              left: `${btn.xPercent}%`,
              top: `${btn.yPercent}%`,
              transform: 'translate(-50%, -50%)',
              backgroundColor: btn.color,
              fontSize: Math.max(9, Math.min(12, btnSize * 0.21)),
            }}
          >
            {btn.label}
          </button>
        );
      })}
    </div>
  );
};
