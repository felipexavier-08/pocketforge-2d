import React from 'react';
import { Gamepad2, Plus, Trash2 } from 'lucide-react';
import { getActiveSceneFrom, useEngineStore } from '../store/useEngineStore';
import { ControlPadType } from '../types/engine';

const KEY_OPTIONS = [
  { code: 'Space', label: 'Space' },
  { code: 'KeyJ', label: 'J' },
  { code: 'KeyK', label: 'K' },
  { code: 'KeyE', label: 'E' },
  { code: 'KeyF', label: 'F' },
  { code: 'KeyG', label: 'G' },
  { code: 'Enter', label: 'Enter' },
];

export const ControlsPanel: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { project, updateControls, addVirtualButton, updateVirtualButton, deleteVirtualButton } =
    useEngineStore();
  const { controls } = getActiveSceneFrom(project);

  return (
    <div className="flex flex-col h-full bg-[#161619] text-zinc-100">
      {!embedded && (
        <div className="flex items-center justify-between px-3 py-2 border-b border-[#2A2A2F]">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-zinc-400" />
            <h2 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
              Controles Touch
            </h2>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <div className="rounded bg-[#1E1E22] border border-[#2A2A2F] p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
              Direcional Virtual
            </h3>
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={controls.enabled}
                onChange={(e) => updateControls({ enabled: e.target.checked })}
                className="accent-[#3B82F6]"
              />
              <span className="text-zinc-300">Ativo</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['joystick', 'Joystick'],
                ['dpad', 'D-Pad'],
                ['none', 'Nenhum'],
              ] as [ControlPadType, string][]
            ).map(([type, label]) => (
              <button
                key={type}
                onClick={() => updateControls({ padType: type })}
                className={`py-1 rounded-sm text-xs font-medium border transition ${
                  controls.padType === type
                    ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                    : 'bg-[#0E0E10] border-[#2A2A2F] text-zinc-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {controls.padType !== 'none' && (
            <div className="space-y-2 pt-1">
              <ControlSlider
                label="Pos X (%)"
                value={controls.padXPercent}
                min={8}
                max={45}
                onChange={(v) => updateControls({ padXPercent: v })}
              />
              <ControlSlider
                label="Pos Y (%)"
                value={controls.padYPercent}
                min={55}
                max={92}
                onChange={(v) => updateControls({ padYPercent: v })}
              />
              <ControlSlider
                label="Tamanho (px)"
                value={controls.padSize}
                min={76}
                max={150}
                onChange={(v) => updateControls({ padSize: v })}
              />
            </div>
          )}

          <ControlSlider
            label="Opacidade"
            value={Math.round(controls.opacity * 100)}
            min={25}
            max={100}
            suffix="%"
            onChange={(v) => updateControls({ opacity: v / 100 })}
          />
        </div>

        <div className="rounded bg-[#1E1E22] border border-[#2A2A2F] p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
              Botões ({controls.buttons.length})
            </h3>
            <button
              onClick={addVirtualButton}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white text-[11px] font-medium"
            >
              <Plus className="w-3 h-3" />
              Botão
            </button>
          </div>

          <div className="space-y-2">
            {controls.buttons.map((btn) => (
              <div
                key={btn.id}
                className="rounded bg-[#0E0E10] border border-[#2A2A2F] p-2 space-y-2"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={btn.color}
                    onChange={(e) => updateVirtualButton(btn.id, { color: e.target.value })}
                    className="w-6 h-6 rounded-sm cursor-pointer bg-transparent border border-[#2A2A2F]"
                  />
                  <input
                    type="text"
                    value={btn.label}
                    onChange={(e) => updateVirtualButton(btn.id, { label: e.target.value })}
                    className="flex-1 bg-[#1E1E22] border border-[#2A2A2F] rounded px-2 py-1 text-xs font-medium text-zinc-100"
                  />
                  <button
                    onClick={() => deleteVirtualButton(btn.id)}
                    className="p-1 text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="flex flex-col gap-0.5 text-zinc-500">
                    <span>Tecla PC</span>
                    <select
                      value={btn.keyBinding}
                      onChange={(e) => updateVirtualButton(btn.id, { keyBinding: e.target.value })}
                      className="bg-[#1E1E22] border border-[#2A2A2F] rounded px-1.5 py-1 text-xs text-zinc-200 font-mono"
                    >
                      {KEY_OPTIONS.map((k) => (
                        <option key={k.code} value={k.code}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5 text-zinc-500">
                    <span>Tamanho ({btn.size}px)</span>
                    <input
                      type="range"
                      min={44}
                      max={84}
                      value={btn.size}
                      onChange={(e) =>
                        updateVirtualButton(btn.id, { size: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <ControlSlider
                    label="X (%)"
                    value={btn.xPercent}
                    min={50}
                    max={92}
                    onChange={(v) => updateVirtualButton(btn.id, { xPercent: v })}
                  />
                  <ControlSlider
                    label="Y (%)"
                    value={btn.yPercent}
                    min={50}
                    max={92}
                    onChange={(v) => updateVirtualButton(btn.id, { yPercent: v })}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const ControlSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, suffix = '', onChange }) => (
  <div className="space-y-0.5">
    <div className="flex justify-between text-[10px]">
      <span className="text-zinc-500">{label}</span>
      <span className="font-mono text-zinc-200">
        {Math.round(value)}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full h-1"
    />
  </div>
);
