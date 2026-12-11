import React, { useRef } from 'react';
import { Download, FolderOpen, Home, Upload, X } from 'lucide-react';
import { useEngineStore } from '../store/useEngineStore';

interface ProjectModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({ open, onClose }) => {
  const { project, setProjectName, importProjectJson, setViewMode, showToast } = useEngineStore();
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'jogo'}.pocketforge.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Projeto exportado (.json).');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importProjectJson(String(reader.result || ''));
      if (!ok) showToast('Arquivo de projeto inválido.');
      else onClose();
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded bg-[#161619] border border-[#2A2A2F] overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#2A2A2F]">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-zinc-400" />
            <h2 className="text-xs font-semibold text-zinc-100">Projeto</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#1E1E22]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-mono text-zinc-400">Nome do Projeto</label>
            <input
              type="text"
              value={project.name}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full bg-[#1E1E22] border border-[#2A2A2F] rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleExport}
              className="flex items-center justify-center gap-1.5 py-2 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-xs font-medium text-zinc-200"
            >
              <Download className="w-3.5 h-3.5 text-zinc-400" />
              Exportar .json
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-2 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-xs font-medium text-zinc-200"
            >
              <Upload className="w-3.5 h-3.5 text-zinc-400" />
              Importar .json
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImport}
              className="hidden"
            />
          </div>

          <button
            onClick={() => {
              onClose();
              setViewMode('launcher');
            }}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-xs font-medium text-white"
          >
            <Home className="w-3.5 h-3.5" />
            Voltar ao Hub de Projetos
          </button>
        </div>
      </div>
    </div>
  );
};
