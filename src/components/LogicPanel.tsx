import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react';
import { getActiveSceneFrom, useEngineStore, uid } from '../store/useEngineStore';
import { parseNaturalLanguageHybrid } from '../engine/nlParser';
import {
  ActionType,
  CollisionLayer,
  ConditionType,
  LogicAction,
  LogicCondition,
  LogicRule,
  ParticlePreset,
  SoundEffectType,
  TriggerType,
} from '../types/engine';

const ALL_KEYS: { code: string; label: string }[] = [
  { code: 'Space', label: 'Espaço' },
  { code: 'Enter', label: 'Enter' },
  { code: 'ShiftLeft', label: 'Shift' },
  { code: 'ArrowUp', label: 'Seta ↑' },
  { code: 'ArrowDown', label: 'Seta ↓' },
  { code: 'ArrowLeft', label: 'Seta ←' },
  { code: 'ArrowRight', label: 'Seta →' },
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => ({
    code: `Key${ch}`,
    label: `Tecla ${ch}`,
  })),
  ...'0123456789'.split('').map((d) => ({
    code: `Digit${d}`,
    label: `Número ${d}`,
  })),
];

const TRIGGER_LABELS: Record<TriggerType, string> = {
  key_press: 'Tecla acabou de ser pressionada (1x)',
  key_hold: 'Tecla pressionada (Segurar)',
  key_release: 'Tecla solta',
  screen_tap: 'Toque / Clique na Tela',
  node_click: 'Toque / Clique em Objeto',
  button_press: 'Botão Virtual pressionado (1x)',
  button_hold: 'Botão Virtual segurado',
  button_release: 'Botão Virtual solto',
  joystick_move: 'Joystick / D-Pad (Contínuo)',
  collision: 'Ao Colidir com [Objeto]',
  collision_overlap: 'Enquanto Sobrepor / Tocar em [Objeto]',
  collision_exit: 'Ao Sair da Colisão com [Objeto]',
  collision_layer: 'Ao Colidir com Camada (Layer)',
  out_of_bounds: 'Objeto Saiu dos Limites',
  start: 'Ao Iniciar a Fase (Start)',
  timer: 'A cada X Segundos (Timer)',
  every_frame: 'A cada Frame (Sempre)',
};

const CONDITION_LABELS: Record<ConditionType, string> = {
  none: 'Sem condição extra',
  is_grounded: 'Está no chão (IsGrounded)',
  is_falling: 'Está caindo',
  is_jumping: 'Está pulando (subindo)',
  is_on_wall: 'Está na parede',
  is_moving: 'Está se movendo',
  vel_x_gt: 'Velocidade X maior que',
  vel_x_lt: 'Velocidade X menor que',
  vel_y_gt: 'Velocidade Y maior que',
  vel_y_lt: 'Velocidade Y menor que',
  key_is_down: 'Tecla está pressionada',
  distance_lt: 'Distância entre A e B menor que (px)',
  distance_gt: 'Distância entre A e B maior que (px)',
  score_gte: 'Placar ≥ valor',
  score_lte: 'Placar ≤ valor',
  var_gte: 'Variável ≥ valor',
  var_lte: 'Variável ≤ valor',
  var_eq: 'Variável = valor',
  node_visible: 'Objeto está visível',
};

const ACTION_LABELS: Record<ActionType, string> = {
  toggle_gravity: '[FIS] Alternar / Inverter Gravidade (Toggle)',
  set_gravity: '[FIS] Definir Gravidade (X, Y)',
  set_collision: '[FIS] Ativar / Desativar Colisão',
  set_time_scale: '[FIS] Alterar Escala de Tempo (Slow-Mo)',
  jump: '[MOV] Pular (Jump)',
  double_jump: '[MOV] Pulo Duplo (Double Jump)',
  wall_jump: '[MOV] Wall Jump (Pulo na Parede)',
  dash: '[MOV] Dar Dash (Direção/Força)',
  move_joystick: '[MOV] Mover com Joystick / Teclado',
  move_toward: '[MOV] Mover em Direção / Seguir Alvo',
  patrol_toggle: '[MOV] Patrulhar entre Pontos',
  apply_force: '[FIS] Aplicar Força / Impulso (X, Y)',
  move_velocity: '[FIS] Definir Velocidade (X, Y)',
  knockback: '[FIS] Knockback (Empurrão)',
  camera_center: '[CAM] Centralizar / Suavizar Câmera',
  camera_zoom: '[CAM] Zoom da Câmera',
  camera_shake: '[CAM] Tremor de Câmera (Shake)',
  camera_stop_follow: '[CAM] Travar Câmera',
  spawn_particles: '[VFX] Emitir Partículas no Objeto',
  flash_hit: '[VFX] Piscar Dano (Hit Flash)',
  spawn_clone: '[OBJ] Criar / Spawnar Objeto',
  destroy: '[OBJ] Destruir / Remover Objeto',
  destroy_other: '[OBJ] Destruir Outro (Colisão)',
  teleport: '[OBJ] Teleportar / Mover para (X, Y)',
  set_visible: '[OBJ] Mostrar / Ocultar Objeto',
  set_sprite: '[OBJ] Trocar Sprite / Animação',
  rotate: '[OBJ] Girar Objeto (Graus)',
  set_color: '[OBJ] Mudar Cor do Objeto',
  set_scale: '[OBJ] Alterar Escala',
  set_text: '[OBJ] Alterar Texto (Label2D)',
  change_score: '[VAR] Somar / Subtrair Pontos',
  change_variable: '[VAR] Somar / Subtrair Variável',
  set_variable: '[VAR] Definir Variável (=)',
  restart_scene: '[CENA] Reiniciar Fase Atual',
  next_scene: '[CENA] Ir para Próxima Fase',
  change_scene: '[CENA] Ir para Fase Específica',
  play_sound: '[SFX] Tocar Som / Efeito',
  show_message: '[HUD] Mostrar Mensagem na Tela',
};

export const LogicPanel: React.FC = () => {
  const {
    project,
    aiSettings,
    setAISettings,
    addRule,
    updateRule,
    deleteRule,
    duplicateRule,
    updateCamera,
    showToast,
  } = useEngineStore();

  const scene = getActiveSceneFrom(project);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAISettings, setShowAISettings] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{ text: string; warn: boolean } | null>(null);

  const examples = useMemo(() => {
    return [
      'quando clicar na tela ou apertar y inverter gravidade',
      'ao tocar no espinho reiniciar fase',
      'quando tocar na moeda destruir moeda e somar 10 pontos',
      'se estiver no chão e apertar espaço pular',
    ];
  }, []);

  const handleGenerateFromPrompt = async (customText?: string) => {
    const text = (customText ?? prompt).trim();
    if (!text) return;
    setLoading(true);
    try {
      const res = await parseNaturalLanguageHybrid(text, project, aiSettings);
      addRule(res.rule);
      if (res.cameraPatch) updateCamera(res.cameraPatch);
      setLastFeedback({
        text: res.explanation,
        warn: Boolean(res.rule.uncertainFields && res.rule.uncertainFields.length > 0),
      });
      if (!customText) setPrompt('');
      showToast('Evento criado.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddEmptyRule = () => {
    const firstNode = scene.nodes[0]?.id;
    addRule({
      id: uid('rule'),
      name: `Evento ${scene.rules.length + 1}`,
      enabled: true,
      trigger: { type: 'key_press', key: 'Space' },
      condition: { type: 'none' },
      conditions: [],
      actions: [{ id: uid('act'), type: 'jump', targetNodeId: firstNode, forceY: 13 }],
    });
  };

  return (
    <div className="flex flex-col h-full bg-[#161619] text-zinc-100">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2A2A2F]">
        <div className="flex items-center gap-2">
          <Blocks className="w-4 h-4 text-zinc-400" />
          <h2 className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
            Folha de Eventos · Blocos & Linguagem Natural
          </h2>
        </div>
        <button
          onClick={() => setShowAISettings((v) => !v)}
          className={`flex items-center gap-1 px-2 py-0.5 rounded-sm border text-[10px] font-mono transition ${
            aiSettings.enabled && aiSettings.apiKey
              ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-zinc-100'
              : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-400'
          }`}
        >
          <KeyRound className="w-3 h-3" />
          {aiSettings.enabled && aiSettings.apiKey ? 'IA API' : 'Offline PT-BR'}
        </button>
      </div>

      {showAISettings && (
        <div className="p-2.5 bg-[#1E1E22] border-b border-[#2A2A2F] space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-zinc-200 flex items-center gap-1.5 text-[11px]">
              <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
              API de IA (Opcional)
            </span>
            <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={aiSettings.enabled}
                onChange={(e) => setAISettings({ enabled: e.target.checked })}
                className="accent-[#3B82F6]"
              />
              Ativar
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={aiSettings.provider}
              onChange={(e) =>
                setAISettings({
                  provider: e.target.value as 'gemini' | 'openai',
                  model: e.target.value === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini',
                })
              }
              className="bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
            </select>
            <input
              type="text"
              value={aiSettings.model}
              onChange={(e) => setAISettings({ model: e.target.value })}
              className="bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs font-mono"
            />
          </div>
          <input
            type="password"
            value={aiSettings.apiKey}
            onChange={(e) => setAISettings({ apiKey: e.target.value })}
            placeholder="API Key (salva localmente)"
            className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded px-2 py-1 text-xs"
          />
        </div>
      )}

      {/* Natural Language Bar */}
      <div className="p-2.5 border-b border-[#2A2A2F] bg-[#0E0E10]/70 space-y-2">
        <div className="max-w-4xl mx-auto space-y-2">
          <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Wand2 className="w-3 h-3 text-[#3B82F6]" />
            Linguagem Natural (PT-BR) → Blocos Reais
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleGenerateFromPrompt();
              }}
              placeholder='Ex: quando clicar na tela ou apertar y inverter gravidade'
              className="flex-1 bg-[#1E1E22] border border-[#2A2A2F] rounded px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#3B82F6]"
            />
            <button
              onClick={() => handleGenerateFromPrompt()}
              disabled={loading || !prompt.trim()}
              className="px-3 py-1.5 rounded bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white font-medium text-xs flex items-center gap-1 shrink-0"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Criar
            </button>
          </div>

          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {examples.map((ex, i) => (
              <button
                key={i}
                onClick={() => handleGenerateFromPrompt(ex)}
                className="shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-sm bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-zinc-300"
              >
                + {ex}
              </button>
            ))}
          </div>

          {lastFeedback && (
            <div
              className={`text-[11px] font-mono rounded-sm px-2.5 py-1.5 border flex items-center gap-1.5 ${
                lastFeedback.warn
                  ? 'text-amber-300 bg-amber-500/10 border-amber-500/40'
                  : 'text-zinc-200 bg-[#1E1E22] border-[#3B82F6]/50'
              }`}
            >
              {lastFeedback.warn && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
              <span>{lastFeedback.text}</span>
            </div>
          )}
        </div>
      </div>

      {/* Event Sheet Rules */}
      <div className="flex-1 overflow-y-auto p-3 max-w-4xl w-full mx-auto space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            Eventos ({scene.rules.length})
          </span>
          <button
            onClick={handleAddEmptyRule}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E1E22] hover:bg-[#25252A] border border-[#2A2A2F] text-[11px] font-medium text-zinc-200"
          >
            <Plus className="w-3 h-3 text-[#3B82F6]" />
            Novo Evento
          </button>
        </div>

        {scene.rules.length === 0 ? (
          <div className="rounded border border-dashed border-[#2A2A2F] p-5 text-center text-xs text-zinc-500">
            Nenhum evento nesta fase. Escreva uma frase acima ou clique em{' '}
            <strong>+ Novo Evento</strong>.
          </div>
        ) : (
          scene.rules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              onUpdate={(patch) => updateRule(rule.id, patch)}
              onDelete={() => deleteRule(rule.id)}
              onDuplicate={() => duplicateRule(rule.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};

interface RuleCardProps {
  rule: LogicRule;
  onUpdate: (patch: Partial<LogicRule>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

const RuleCard: React.FC<RuleCardProps> = ({ rule, onUpdate, onDelete, onDuplicate }) => {
  const { project } = useEngineStore();
  const scene = getActiveSceneFrom(project);

  const clearUncertainty = (field: 'trigger' | 'condition' | 'action') => {
    if (!rule.uncertainFields?.includes(field)) return {};
    const remaining = rule.uncertainFields.filter((f) => f !== field);
    return {
      uncertainFields: remaining.length > 0 ? remaining : undefined,
      uncertainNote: remaining.length > 0 ? rule.uncertainNote : undefined,
    };
  };

  const updateAction = (actionId: string, patch: Partial<LogicAction>) => {
    onUpdate({
      ...clearUncertainty('action'),
      actions: rule.actions.map((a) => (a.id === actionId ? { ...a, ...patch } : a)),
    });
  };

  const addAction = () => {
    onUpdate({
      ...clearUncertainty('action'),
      actions: [
        ...rule.actions,
        { id: uid('act'), type: 'play_sound', targetNodeId: scene.nodes[0]?.id, sound: 'click' },
      ],
    });
  };

  const removeAction = (actionId: string) => {
    onUpdate({ actions: rule.actions.filter((a) => a.id !== actionId) });
  };

  const addExtraCondition = () => {
    const next: LogicCondition = { id: uid('cond'), type: 'is_grounded', nodeId: scene.nodes[0]?.id };
    onUpdate({ conditions: [...(rule.conditions ?? []), next] });
  };

  const updateExtraCondition = (idx: number, patch: Partial<LogicCondition>) => {
    const list = [...(rule.conditions ?? [])];
    list[idx] = { ...list[idx], ...patch };
    onUpdate({ conditions: list });
  };

  const removeExtraCondition = (idx: number) => {
    onUpdate({ conditions: (rule.conditions ?? []).filter((_, i) => i !== idx) });
  };

  const isCollision = [
    'collision',
    'collision_overlap',
    'collision_exit',
    'collision_layer',
  ].includes(rule.trigger.type);

  const triggerUncertain = Boolean(rule.uncertainFields?.includes('trigger'));
  const conditionUncertain = Boolean(rule.uncertainFields?.includes('condition'));
  const actionUncertain = Boolean(rule.uncertainFields?.includes('action'));

  const noTargetActions: ActionType[] = [
    'change_score',
    'change_variable',
    'set_variable',
    'toggle_gravity',
    'set_gravity',
    'set_time_scale',
    'camera_zoom',
    'camera_shake',
    'camera_stop_follow',
    'change_scene',
    'next_scene',
    'restart_scene',
    'destroy_other',
    'play_sound',
    'show_message',
  ];

  const renderConditionEditor = (
    cond: LogicCondition,
    onChange: (p: Partial<LogicCondition>) => void,
    onRemove?: () => void
  ) => (
    <div className="flex flex-wrap items-center gap-1 text-[11px]">
      {cond.type !== 'none' && (
        <button
          onClick={() => onChange({ invert: !cond.invert })}
          className={`px-1.5 py-0.5 rounded-sm border font-mono text-[10px] ${
            cond.invert
              ? 'bg-red-500/20 border-red-500 text-red-300'
              : 'bg-[#0E0E10] border-[#2A2A2F] text-zinc-500'
          }`}
          title="Inverter condição (NÃO)"
        >
          {cond.invert ? 'NÃO' : 'SE'}
        </button>
      )}
      <select
        value={cond.type}
        onChange={(e) =>
          onChange({
            type: e.target.value as ConditionType,
            nodeId: cond.nodeId || scene.nodes[0]?.id,
            varName: cond.varName || project.variables[0]?.name || 'Vidas',
            key: cond.key || 'Space',
          })
        }
        className="flex-1 min-w-[140px] bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs text-zinc-100"
      >
        {Object.entries(CONDITION_LABELS).map(([k, lbl]) => (
          <option key={k} value={k}>
            {lbl}
          </option>
        ))}
      </select>

      {[
        'is_grounded',
        'is_falling',
        'is_jumping',
        'is_on_wall',
        'is_moving',
        'vel_x_gt',
        'vel_x_lt',
        'vel_y_gt',
        'vel_y_lt',
        'node_visible',
        'distance_lt',
        'distance_gt',
      ].includes(cond.type) && (
        <select
          value={cond.nodeId || ''}
          onChange={(e) => onChange({ nodeId: e.target.value })}
          className="w-28 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1 py-1 text-xs"
        >
          {scene.nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      )}

      {(cond.type === 'distance_lt' || cond.type === 'distance_gt') && (
        <select
          value={cond.otherNodeId || ''}
          onChange={(e) => onChange({ otherNodeId: e.target.value })}
          className="w-28 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1 py-1 text-xs"
        >
          {scene.nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      )}

      {cond.type === 'key_is_down' && (
        <select
          value={cond.key || 'Space'}
          onChange={(e) => onChange({ key: e.target.value })}
          className="w-28 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs font-mono"
        >
          {ALL_KEYS.map((k) => (
            <option key={k.code} value={k.code}>
              {k.label}
            </option>
          ))}
        </select>
      )}

      {['var_gte', 'var_lte', 'var_eq'].includes(cond.type) && (
        <input
          type="text"
          value={cond.varName || 'Vidas'}
          onChange={(e) => onChange({ varName: e.target.value })}
          className="w-20 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs"
        />
      )}

      {[
        'score_gte',
        'score_lte',
        'var_gte',
        'var_lte',
        'var_eq',
        'distance_lt',
        'distance_gt',
        'vel_x_gt',
        'vel_x_lt',
        'vel_y_gt',
        'vel_y_lt',
      ].includes(cond.type) && (
        <input
          type="number"
          step={0.5}
          value={cond.value ?? 0}
          onChange={(e) => onChange({ value: Number(e.target.value) || 0 })}
          className="w-16 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs font-mono"
        />
      )}

      {onRemove && (
        <button onClick={onRemove} className="p-0.5 text-zinc-500 hover:text-red-400">
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  return (
    <div
      className={`rounded border bg-[#1E1E22] overflow-hidden ${
        rule.uncertainFields?.length
          ? 'border-amber-500/70'
          : rule.enabled
            ? 'border-[#2A2A2F]'
            : 'border-[#2A2A2F]/40 opacity-50'
      }`}
    >
      {/* Technical Summary Strip (Transparency for NL-generated blocks) */}
      {rule.parsedSummary && (
        <div
          className={`px-2.5 py-1 border-b text-[10px] font-mono flex items-center justify-between gap-2 ${
            rule.uncertainFields?.length
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-[#121215] border-[#2A2A2F] text-zinc-400'
          }`}
        >
          <span className="truncate flex items-center gap-1.5">
            {rule.uncertainFields?.length ? (
              <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
            ) : null}
            {rule.parsedSummary}
          </span>
          {rule.uncertainNote && (
            <span className="text-[9px] text-amber-400 shrink-0 hidden sm:inline">
              {rule.uncertainNote}
            </span>
          )}
        </div>
      )}

      {/* Rule Header */}
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#161619] border-b border-[#2A2A2F]">
        <input
          type="checkbox"
          checked={rule.enabled}
          onChange={(e) => onUpdate({ enabled: e.target.checked })}
          className="accent-[#3B82F6]"
        />
        <input
          type="text"
          value={rule.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          className="flex-1 bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none truncate"
        />
        <button
          onClick={() => onUpdate({ triggerOnce: !rule.triggerOnce })}
          className={`px-1.5 py-0.5 rounded-sm font-mono text-[9px] border ${
            rule.triggerOnce
              ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-zinc-100'
              : 'bg-[#1E1E22] border-[#2A2A2F] text-zinc-500'
          }`}
          title="Trigger Once (Executar 1 vez enquanto verdadeiro)"
        >
          1x
        </button>
        <input
          type="number"
          step={0.1}
          min={0}
          value={rule.cooldownSec ?? 0}
          onChange={(e) =>
            onUpdate({ cooldownSec: Math.max(0, Number(e.target.value) || 0) || undefined })
          }
          className="w-10 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 text-[10px] font-mono text-zinc-300"
          title="Cooldown mínimo (s)"
        />
        <button onClick={onDuplicate} className="p-0.5 text-zinc-500 hover:text-zinc-200">
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button onClick={onDelete} className="p-0.5 text-zinc-500 hover:text-red-400">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-2.5 space-y-2 text-xs">
        {/* QUANDO (Trigger) */}
        <div
          className={`border-l-2 pl-2 space-y-1.5 rounded-r-sm ${
            triggerUncertain
              ? 'border-amber-500 bg-amber-500/10 py-1.5 pr-1.5'
              : 'border-[#3B82F6]'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-mono uppercase">
            <span
              className={`flex items-center gap-1 font-semibold ${
                triggerUncertain ? 'text-amber-300' : 'text-zinc-400'
              }`}
            >
              <Zap className="w-3 h-3" /> QUANDO (Gatilho)
            </span>
            {triggerUncertain && (
              <span className="text-[9px] text-amber-400 font-mono">⚠ CONFERIR</span>
            )}
          </div>

          <select
            value={rule.trigger.type}
            onChange={(e) =>
              onUpdate({
                ...clearUncertainty('trigger'),
                trigger: {
                  ...rule.trigger,
                  type: e.target.value as TriggerType,
                  buttonId: rule.trigger.buttonId || scene.controls.buttons[0]?.id,
                  nodeId: rule.trigger.nodeId || scene.nodes[0]?.id,
                  otherLayer: rule.trigger.otherLayer || 'enemy',
                  key: rule.trigger.key || 'Space',
                },
              })
            }
            className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-2 py-1 text-xs text-zinc-100"
          >
            {Object.entries(TRIGGER_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>

          {['button_press', 'button_hold', 'button_release'].includes(rule.trigger.type) && (
            <select
              value={rule.trigger.buttonId || ''}
              onChange={(e) =>
                onUpdate({
                  ...clearUncertainty('trigger'),
                  trigger: { ...rule.trigger, buttonId: e.target.value },
                })
              }
              className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-2 py-1 text-xs"
            >
              {scene.controls.buttons.map((b) => (
                <option key={b.id} value={b.id}>
                  Botão: {b.label}
                </option>
              ))}
            </select>
          )}

          {(rule.trigger.type === 'node_click' || rule.trigger.type === 'out_of_bounds') && (
            <select
              value={rule.trigger.nodeId || ''}
              onChange={(e) =>
                onUpdate({
                  ...clearUncertainty('trigger'),
                  trigger: { ...rule.trigger, nodeId: e.target.value },
                })
              }
              className="w-full bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-2 py-1 text-xs"
            >
              {scene.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  Objeto: {n.name}
                </option>
              ))}
            </select>
          )}

          {['collision', 'collision_overlap', 'collision_exit'].includes(rule.trigger.type) && (
            <div className="grid grid-cols-2 gap-1">
              <select
                value={rule.trigger.nodeId || ''}
                onChange={(e) =>
                  onUpdate({
                    ...clearUncertainty('trigger'),
                    trigger: { ...rule.trigger, nodeId: e.target.value },
                  })
                }
                className="bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs"
              >
                {scene.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
              <select
                value={rule.trigger.otherNodeId || 'any'}
                onChange={(e) =>
                  onUpdate({
                    ...clearUncertainty('trigger'),
                    trigger: { ...rule.trigger, otherNodeId: e.target.value },
                  })
                }
                className="bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs"
              >
                <option value="any">Qualquer objeto</option>
                {scene.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {rule.trigger.type === 'collision_layer' && (
            <div className="grid grid-cols-2 gap-1">
              <select
                value={rule.trigger.nodeId || ''}
                onChange={(e) =>
                  onUpdate({
                    ...clearUncertainty('trigger'),
                    trigger: { ...rule.trigger, nodeId: e.target.value },
                  })
                }
                className="bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs"
              >
                {scene.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
              <select
                value={rule.trigger.otherLayer || 'enemy'}
                onChange={(e) =>
                  onUpdate({
                    ...clearUncertainty('trigger'),
                    trigger: { ...rule.trigger, otherLayer: e.target.value as CollisionLayer },
                  })
                }
                className="bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs text-zinc-200 font-mono"
              >
                <option value="enemy">Layer: Enemy</option>
                <option value="collectible">Layer: Item/Moeda</option>
                <option value="projectile">Layer: Projétil</option>
                <option value="world">Layer: World</option>
                <option value="player">Layer: Player</option>
              </select>
            </div>
          )}

          {['key_press', 'key_hold', 'key_release'].includes(rule.trigger.type) && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={rule.trigger.key || 'Space'}
                onChange={(e) =>
                  onUpdate({
                    ...clearUncertainty('trigger'),
                    trigger: { ...rule.trigger, key: e.target.value },
                  })
                }
                className="flex-1 min-w-[120px] bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-2 py-1 text-xs font-mono"
              >
                {ALL_KEYS.map((k) => (
                  <option key={k.code} value={k.code}>
                    {k.label}
                  </option>
                ))}
              </select>
              {rule.trigger.type === 'key_press' && (
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(rule.trigger.alsoScreenTap)}
                    onChange={(e) =>
                      onUpdate({
                        trigger: { ...rule.trigger, alsoScreenTap: e.target.checked || undefined },
                      })
                    }
                    className="accent-[#3B82F6]"
                  />
                  + Toque na tela
                </label>
              )}
            </div>
          )}

          {rule.trigger.type === 'timer' && (
            <label className="flex items-center gap-2 text-[11px] text-zinc-300">
              <span>Intervalo (s):</span>
              <input
                type="number"
                step={0.2}
                min={0.2}
                value={rule.trigger.intervalSec ?? 2}
                onChange={(e) =>
                  onUpdate({
                    trigger: {
                      ...rule.trigger,
                      intervalSec: Math.max(0.2, Number(e.target.value)),
                    },
                  })
                }
                className="w-16 bg-[#0E0E10] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs font-mono"
              />
            </label>
          )}
        </div>

        {/* SE (Conditions) */}
        <div
          className={`border-l-2 pl-2 space-y-1.5 rounded-r-sm ${
            conditionUncertain
              ? 'border-amber-500 bg-amber-500/10 py-1.5 pr-1.5'
              : 'border-zinc-500'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-zinc-400">CONDIÇÕES (SE)</span>
            <button
              onClick={addExtraCondition}
              className="text-[10px] font-mono text-[#3B82F6] hover:underline"
            >
              + E
            </button>
          </div>
          {renderConditionEditor(rule.condition, (patch) =>
            onUpdate({
              ...clearUncertainty('condition'),
              condition: { ...rule.condition, ...patch },
            })
          )}
          {(rule.conditions ?? []).map((c, idx) => (
            <div key={c.id || idx}>
              {renderConditionEditor(
                c,
                (patch) => updateExtraCondition(idx, patch),
                () => removeExtraCondition(idx)
              )}
            </div>
          ))}
        </div>

        {/* ENTÃO (Actions) */}
        <div
          className={`border-l-2 pl-2 space-y-1.5 rounded-r-sm ${
            actionUncertain
              ? 'border-amber-500 bg-amber-500/10 py-1.5 pr-1.5'
              : 'border-[#10B981]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[10px] font-mono uppercase font-semibold ${
                actionUncertain ? 'text-amber-300' : 'text-zinc-400'
              }`}
            >
              AÇÕES (ENTÃO) {actionUncertain ? '⚠ CONFERIR' : ''}
            </span>
            <button
              onClick={addAction}
              className="flex items-center gap-0.5 text-[10px] font-mono text-[#3B82F6] hover:underline"
            >
              <Plus className="w-3 h-3" /> Ação
            </button>
          </div>

          {rule.actions.map((act) => (
            <div
              key={act.id}
              className="rounded-sm bg-[#0E0E10] border border-[#2A2A2F] p-1.5 space-y-1.5"
            >
              <div className="flex items-center gap-1">
                <select
                  value={act.type}
                  onChange={(e) =>
                    updateAction(act.id, {
                      type: e.target.value as ActionType,
                      targetNodeId: act.targetNodeId || scene.nodes[0]?.id,
                      sceneId: act.sceneId || project.scenes[0]?.id,
                      varName: act.varName || project.variables[0]?.name || 'Vidas',
                    })
                  }
                  className="flex-1 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-1 text-xs font-medium text-zinc-100"
                >
                  {Object.entries(ACTION_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                {rule.actions.length > 1 && (
                  <button
                    onClick={() => removeAction(act.id)}
                    className="p-0.5 text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {!noTargetActions.includes(act.type) && (
                  <select
                    value={act.targetNodeId || ''}
                    onChange={(e) => updateAction(act.id, { targetNodeId: e.target.value })}
                    className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                  >
                    {isCollision && (
                      <>
                        <option value="__self__">Alvo: Próprio (Colisão)</option>
                        <option value="__other__">Alvo: Outro (Colisão)</option>
                      </>
                    )}
                    {scene.nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        Alvo: {n.name}
                      </option>
                    ))}
                  </select>
                )}

                {act.type === 'set_collision' && (
                  <select
                    value={act.collisionMode || 'toggle'}
                    onChange={(e) =>
                      updateAction(act.id, {
                        collisionMode: e.target.value as 'enable' | 'disable' | 'toggle',
                      })
                    }
                    className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                  >
                    <option value="toggle">Alternar</option>
                    <option value="enable">Ativar Colisão</option>
                    <option value="disable">Desativar Colisão</option>
                  </select>
                )}

                {act.type === 'spawn_particles' && (
                  <>
                    <select
                      value={act.particlePreset || 'sparks'}
                      onChange={(e) =>
                        updateAction(act.id, { particlePreset: e.target.value as ParticlePreset })
                      }
                      className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                    >
                      <option value="explosion">Explosão</option>
                      <option value="sparks">Faíscas</option>
                      <option value="coins">Moedas</option>
                      <option value="dust">Poeira</option>
                      <option value="confetti">Confete</option>
                    </select>
                    <input
                      type="number"
                      value={act.particleCount ?? 18}
                      onChange={(e) =>
                        updateAction(act.id, { particleCount: Number(e.target.value) || 12 })
                      }
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 text-xs font-mono"
                    />
                  </>
                )}

                {act.type === 'dash' && (
                  <label className="flex items-center gap-1">
                    Força:
                    <input
                      type="number"
                      value={act.speed ?? 14}
                      onChange={(e) => updateAction(act.id, { speed: Number(e.target.value) })}
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'patrol_toggle' && (
                  <label className="flex items-center gap-1">
                    Dist(px):
                    <input
                      type="number"
                      value={act.amount ?? 100}
                      onChange={(e) => updateAction(act.id, { amount: Number(e.target.value) })}
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'move_toward' && (
                  <>
                    <select
                      value={act.sourceNodeId || ''}
                      onChange={(e) => updateAction(act.id, { sourceNodeId: e.target.value })}
                      className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                    >
                      {scene.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          Seguir: {n.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step={0.5}
                      value={act.speed ?? 3}
                      onChange={(e) => updateAction(act.id, { speed: Number(e.target.value) })}
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </>
                )}

                {act.type === 'set_time_scale' && (
                  <label className="flex items-center gap-1">
                    Escala:
                    <input
                      type="number"
                      step={0.1}
                      min={0.15}
                      max={2}
                      value={act.timeScale ?? 0.35}
                      onChange={(e) => updateAction(act.id, { timeScale: Number(e.target.value) })}
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'camera_center' && (
                  <label className="flex items-center gap-1">
                    Suavidade:
                    <input
                      type="number"
                      step={0.04}
                      min={0.04}
                      max={1}
                      value={act.cameraSmooth ?? 0.16}
                      onChange={(e) =>
                        updateAction(act.id, { cameraSmooth: Number(e.target.value) })
                      }
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'camera_zoom' && (
                  <label className="flex items-center gap-1">
                    Zoom:
                    <input
                      type="number"
                      step={0.1}
                      min={0.4}
                      max={2.5}
                      value={act.cameraZoom ?? 1.3}
                      onChange={(e) =>
                        updateAction(act.id, { cameraZoom: Number(e.target.value) })
                      }
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'camera_shake' && (
                  <>
                    <label className="flex items-center gap-1">
                      Força:
                      <input
                        type="number"
                        value={act.shakeIntensity ?? 10}
                        onChange={(e) =>
                          updateAction(act.id, { shakeIntensity: Number(e.target.value) })
                        }
                        className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      Seg:
                      <input
                        type="number"
                        step={0.1}
                        value={act.shakeDuration ?? 0.35}
                        onChange={(e) =>
                          updateAction(act.id, { shakeDuration: Number(e.target.value) })
                        }
                        className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                      />
                    </label>
                  </>
                )}

                {act.type === 'change_scene' && (
                  <select
                    value={act.sceneId || ''}
                    onChange={(e) => updateAction(act.id, { sceneId: e.target.value })}
                    className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                  >
                    {project.scenes.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        Fase: {sc.name}
                      </option>
                    ))}
                  </select>
                )}

                {(act.type === 'change_variable' || act.type === 'set_variable') && (
                  <>
                    <input
                      type="text"
                      value={act.varName || 'Vidas'}
                      onChange={(e) => updateAction(act.id, { varName: e.target.value })}
                      className="w-20 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                    />
                    <input
                      type="number"
                      value={act.amount ?? -1}
                      onChange={(e) => updateAction(act.id, { amount: Number(e.target.value) })}
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </>
                )}

                {(act.type === 'jump' || act.type === 'double_jump') && (
                  <label className="flex items-center gap-1">
                    Força:
                    <input
                      type="number"
                      value={act.forceY ?? 13.5}
                      onChange={(e) => updateAction(act.id, { forceY: Number(e.target.value) })}
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'move_joystick' && (
                  <>
                    <select
                      value={act.mode || 'platformer'}
                      onChange={(e) =>
                        updateAction(act.id, {
                          mode: e.target.value as 'platformer' | 'topdown',
                        })
                      }
                      className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                    >
                      <option value="platformer">Plataforma</option>
                      <option value="topdown">Top-Down 360°</option>
                    </select>
                    <input
                      type="number"
                      step={0.5}
                      value={act.speed ?? 6}
                      onChange={(e) => updateAction(act.id, { speed: Number(e.target.value) })}
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </>
                )}

                {(act.type === 'apply_force' ||
                  act.type === 'move_velocity' ||
                  act.type === 'knockback' ||
                  act.type === 'wall_jump') && (
                  <>
                    <label className="flex items-center gap-1">
                      X:
                      <input
                        type="number"
                        value={act.forceX ?? 0}
                        onChange={(e) => updateAction(act.id, { forceX: Number(e.target.value) })}
                        className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      Y:
                      <input
                        type="number"
                        value={act.forceY ?? -8}
                        onChange={(e) => updateAction(act.id, { forceY: Number(e.target.value) })}
                        className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                      />
                    </label>
                  </>
                )}

                {act.type === 'spawn_clone' && (
                  <>
                    <select
                      value={act.sourceNodeId || ''}
                      onChange={(e) => updateAction(act.id, { sourceNodeId: e.target.value })}
                      className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                    >
                      <option value="">Em: Câmera</option>
                      {scene.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          Em: {n.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={act.forceX ?? 0}
                      onChange={(e) => updateAction(act.id, { forceX: Number(e.target.value) })}
                      className="w-11 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                    <input
                      type="number"
                      value={act.forceY ?? -12}
                      onChange={(e) => updateAction(act.id, { forceY: Number(e.target.value) })}
                      className="w-11 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </>
                )}

                {act.type === 'rotate' && (
                  <label className="flex items-center gap-1">
                    Graus:
                    <input
                      type="number"
                      value={act.angle ?? 45}
                      onChange={(e) => updateAction(act.id, { angle: Number(e.target.value) })}
                      className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </label>
                )}

                {act.type === 'set_color' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        updateAction(act.id, {
                          color: act.color === 'random' ? '#3B82F6' : 'random',
                        })
                      }
                      className="px-1.5 py-0.5 rounded-sm bg-[#1E1E22] border border-[#2A2A2F] text-[10px] font-mono"
                    >
                      {act.color === 'random' ? 'RANDOM' : 'FIXA'}
                    </button>
                    {act.color !== 'random' && (
                      <input
                        type="color"
                        value={act.color || '#3B82F6'}
                        onChange={(e) => updateAction(act.id, { color: e.target.value })}
                        className="w-6 h-5 bg-transparent border border-[#2A2A2F]"
                      />
                    )}
                  </div>
                )}

                {act.type === 'set_sprite' && (
                  <select
                    value={act.spriteId || ''}
                    onChange={(e) => updateAction(act.id, { spriteId: e.target.value })}
                    className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                  >
                    {project.sprites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}

                {act.type === 'set_scale' && (
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    max={4}
                    value={act.scale ?? 1.4}
                    onChange={(e) => updateAction(act.id, { scale: Number(e.target.value) })}
                    className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                  />
                )}

                {act.type === 'set_visible' && (
                  <select
                    value={act.visibleMode || 'toggle'}
                    onChange={(e) =>
                      updateAction(act.id, {
                        visibleMode: e.target.value as 'show' | 'hide' | 'toggle',
                      })
                    }
                    className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                  >
                    <option value="toggle">Alternar</option>
                    <option value="show">Mostrar</option>
                    <option value="hide">Ocultar</option>
                  </select>
                )}

                {act.type === 'teleport' && (
                  <>
                    <input
                      type="number"
                      value={act.x ?? 100}
                      onChange={(e) => updateAction(act.id, { x: Number(e.target.value) })}
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                    <input
                      type="number"
                      value={act.y ?? 200}
                      onChange={(e) => updateAction(act.id, { y: Number(e.target.value) })}
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </>
                )}

                {act.type === 'change_score' && (
                  <input
                    type="number"
                    value={act.amount ?? 10}
                    onChange={(e) => updateAction(act.id, { amount: Number(e.target.value) })}
                    className="w-14 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                  />
                )}

                {act.type === 'set_gravity' && (
                  <>
                    <input
                      type="number"
                      step={0.1}
                      value={act.gravityX ?? 0}
                      onChange={(e) => updateAction(act.id, { gravityX: Number(e.target.value) })}
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                    <input
                      type="number"
                      step={0.1}
                      value={act.gravityY ?? -1.35}
                      onChange={(e) => updateAction(act.id, { gravityY: Number(e.target.value) })}
                      className="w-12 bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1 py-0.5 font-mono"
                    />
                  </>
                )}

                {act.type === 'play_sound' && (
                  <select
                    value={act.sound || 'jump'}
                    onChange={(e) =>
                      updateAction(act.id, { sound: e.target.value as SoundEffectType })
                    }
                    className="bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs"
                  >
                    <option value="jump">Pulo</option>
                    <option value="coin">Moeda</option>
                    <option value="boom">Explosão</option>
                    <option value="laser">Laser / Dash</option>
                    <option value="win">Vitória</option>
                    <option value="click">Clique</option>
                  </select>
                )}

                {(act.type === 'show_message' || act.type === 'set_text') && (
                  <input
                    type="text"
                    value={act.message || ''}
                    onChange={(e) => updateAction(act.id, { message: e.target.value })}
                    placeholder="Texto..."
                    className="flex-1 min-w-[130px] bg-[#1E1E22] border border-[#2A2A2F] rounded-sm px-1.5 py-0.5 text-xs text-zinc-100"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
