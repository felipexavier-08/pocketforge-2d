import {
  CameraConfig,
  CollisionLayer,
  GameNode,
  GameProject,
  GameScene,
  LogicAction,
  LogicCondition,
  LogicRule,
  LogicTrigger,
  ParticlePreset,
  SoundEffectType,
  UncertainField,
  VirtualButtonConfig,
} from '../types/engine';
import { AISettings, getActiveSceneFrom, uid } from '../store/useEngineStore';

export interface NLParseResult {
  rule: LogicRule;
  mode: 'offline' | 'ai';
  explanation: string;
  cameraPatch?: Partial<CameraConfig>;
}

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const COLOR_MAP: Record<string, string> = {
  vermelho: '#ef4444',
  vermelha: '#ef4444',
  azul: '#3b82f6',
  verde: '#22c55e',
  amarelo: '#facc15',
  amarela: '#facc15',
  roxo: '#a855f7',
  roxa: '#a855f7',
  rosa: '#ec4899',
  laranja: '#f97316',
  ciano: '#06b6d4',
  branco: '#ffffff',
  branca: '#ffffff',
  preto: '#0f172a',
  preta: '#0f172a',
  aleatoria: 'random',
  aleatorio: 'random',
  random: 'random',
};

const GENERIC_WORDS = new Set([
  'botao',
  'objeto',
  'plataforma',
  'grupo',
  'sensor',
  'sprite',
  'camera',
  'camara',
  'fase',
  'cena',
  'parede',
  'tela',
  'tecla',
  'chao',
]);

export function formatKeyLabel(code?: string): string {
  if (!code) return 'Space';
  if (code === 'Space') return 'Espaço';
  if (code === 'Enter') return 'Enter';
  if (code === 'ShiftLeft') return 'Shift';
  if (code === 'ArrowUp') return 'Seta ↑';
  if (code === 'ArrowDown') return 'Seta ↓';
  if (code === 'ArrowLeft') return 'Seta ←';
  if (code === 'ArrowRight') return 'Seta →';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

function extractKeyCode(text: string): string | null {
  const n = norm(text);
  if (/\bespaco\b|\bspace\b/.test(n)) return 'Space';
  if (/\benter\b/.test(n)) return 'Enter';
  if (/\bshift\b/.test(n)) return 'ShiftLeft';
  if (/seta\s*(?:para\s*)?cima|seta\s*acima|arrowup/.test(n)) return 'ArrowUp';
  if (/seta\s*(?:para\s*)?baixo|arrowdown/.test(n)) return 'ArrowDown';
  if (/seta\s*(?:para\s*)?esquerda|arrowleft/.test(n)) return 'ArrowLeft';
  if (/seta\s*(?:para\s*)?direita|arrowright/.test(n)) return 'ArrowRight';

  // Match "apertar y", "tecla y", "pressionar a tecla x", "segurar f", "soltar k"
  const m = n.match(
    /\b(?:apertar|pressionar|segurar|soltar|tecla)(?:\s+a)?(?:\s+tecla)?\s+["']?([a-z0-9])["']?\b/
  );
  if (m) {
    const ch = m[1];
    return /[0-9]/.test(ch) ? `Digit${ch}` : `Key${ch.toUpperCase()}`;
  }
  return null;
}

function singularizePt(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('oes')) return word.slice(0, -3) + 'ao';
  if (word.endsWith('es') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

function pickMainPlayer(scene: GameScene, excludeId?: string): GameNode | undefined {
  const candidates = scene.nodes.filter((n) => n.id !== excludeId);
  return (
    candidates.find((n) => n.physics.collisionLayer === 'player') ||
    candidates.find((n) =>
      /heroi|player|personagem|jogador|nave|corredor|aventureiro/i.test(norm(n.name))
    ) ||
    candidates.find(
      (n) =>
        n.physics.enabled &&
        (n.physics.bodyType === 'character' || n.physics.bodyType === 'dynamic')
    ) ||
    candidates[0]
  );
}

function findMentionedButtons(text: string, buttons: VirtualButtonConfig[]): VirtualButtonConfig[] {
  const n = norm(text);
  return buttons.filter((btn) => {
    const bn = norm(btn.label);
    return bn.length >= 2 && new RegExp(`\\b${bn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(n);
  });
}

interface NodeMatchResult {
  nodes: GameNode[];
  matchedMultiGroupLayer?: CollisionLayer;
  matchedGroupLabel?: string;
}

function findMentionedNodesSmart(text: string, scene: GameScene): NodeMatchResult {
  const n = norm(text);
  const wordsInText = n.split(/[^a-z0-9]+/).filter(Boolean);
  const singularTextWords = new Set(wordsInText.map(singularizePt));

  const scored: { node: GameNode; pos: number; len: number; exact: boolean }[] = [];

  for (const node of scene.nodes) {
    const nn = norm(node.name);
    if (!nn) continue;

    // 1. Exact full name substring match (highest priority)
    const exactIdx = n.indexOf(nn);
    if (exactIdx !== -1) {
      scored.push({ node, pos: exactIdx, len: nn.length + 10, exact: true });
      continue;
    }

    // 2. Match individual significant tokens (singular/plural aware: "espinho" <-> "Espinhos", "slime" <-> "Mola Slime")
    const nodeTokens = nn.split(/\s+/).filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));
    for (const tok of nodeTokens) {
      const sTok = singularizePt(tok);
      if (singularTextWords.has(sTok)) {
        const pos = n.indexOf(sTok);
        scored.push({ node, pos: pos === -1 ? 999 : pos, len: sTok.length, exact: false });
        break;
      }
    }
  }

  // Generic player alias ("personagem", "jogador", "player", "heroi")
  const playerAlias = n.match(/\b(personagem|jogador|player|protagonista|heroi)\b/);
  if (playerAlias && playerAlias.index !== undefined) {
    const main = pickMainPlayer(scene);
    if (main && !scored.some((s) => s.node.id === main.id)) {
      scored.push({ node: main, pos: playerAlias.index, len: playerAlias[0].length, exact: false });
    }
  }

  scored.sort((a, b) => (a.pos !== b.pos ? a.pos - b.pos : b.len - a.len));

  // Detect if multiple nodes matched the same non-exact stem (e.g. "moeda" -> Moeda 1..6 on collectible layer!)
  let matchedMultiGroupLayer: CollisionLayer | undefined;
  let matchedGroupLabel: string | undefined;
  const nonExact = scored.filter((s) => !s.exact);
  if (nonExact.length >= 2) {
    const firstLayer = nonExact[0].node.physics.collisionLayer;
    const sameLayerCount = nonExact.filter(
      (s) => s.node.physics.collisionLayer === firstLayer
    ).length;
    if (sameLayerCount >= 2 && (firstLayer === 'collectible' || firstLayer === 'enemy')) {
      matchedMultiGroupLayer = firstLayer;
      matchedGroupLabel = nonExact[0].node.name.split(/\s+/)[0];
    }
  }

  const unique: GameNode[] = [];
  const seen = new Set<string>();
  for (const item of scored) {
    if (!seen.has(item.node.id)) {
      seen.add(item.node.id);
      unique.push(item.node);
    }
  }
  return { nodes: unique, matchedMultiGroupLayer, matchedGroupLabel };
}

function detectLayerKeyword(text: string): CollisionLayer | undefined {
  const n = norm(text);
  if (/qualquer\s+inimig|camada\s+inimig|\binimigos\b/.test(n)) return 'enemy';
  if (/qualquer\s+moed|qualquer\s+coletav|coletaveis|\bmoedas\b|\bcristais\b/.test(n)) {
    return 'collectible';
  }
  if (/qualquer\s+tiro|\bprojeteis\b|\bprojetil\b/.test(n)) return 'projectile';
  return undefined;
}

function detectParticlePreset(text: string): ParticlePreset {
  const n = norm(text);
  if (n.includes('explos') || n.includes('fogo') || n.includes('boom')) return 'explosion';
  if (n.includes('moeda') || n.includes('ouro')) return 'coins';
  if (n.includes('poeira') || n.includes('fumaca')) return 'dust';
  if (n.includes('confete') || n.includes('vitor') || n.includes('festa')) return 'confetti';
  return 'sparks';
}

function findMentionedScene(text: string, project: GameProject): GameScene | undefined {
  const n = norm(text);
  for (const sc of project.scenes) {
    if (n.includes(norm(sc.name))) return sc;
  }
  const numMatch = n.match(/(?:fase|cena|nivel|level)\s*(\d+)/);
  if (numMatch) {
    const idx = Number(numMatch[1]) - 1;
    if (project.scenes[idx]) return project.scenes[idx];
  }
  return undefined;
}

function findMentionedVariable(text: string, project: GameProject): string | undefined {
  const n = norm(text);
  for (const v of project.variables) {
    if (n.includes(norm(v.name))) return v.name;
  }
  if (n.includes('vida')) {
    return project.variables.find((v) => norm(v.name).includes('vida'))?.name || 'Vidas';
  }
  return undefined;
}

function extractNumber(text: string, fallback: number): number {
  const m = text.match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return fallback;
  const parsed = Number(m[0].replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function detectSound(text: string): SoundEffectType {
  const n = norm(text);
  if (n.includes('pulo') || n.includes('jump')) return 'jump';
  if (n.includes('moeda') || n.includes('ponto') || n.includes('coin')) return 'coin';
  if (n.includes('explos') || n.includes('boom') || n.includes('dano') || n.includes('bater')) return 'boom';
  if (n.includes('laser') || n.includes('tiro') || n.includes('turbo') || n.includes('dash')) return 'laser';
  if (n.includes('vitor') || n.includes('win') || n.includes('ganh') || n.includes('fase')) return 'win';
  return 'click';
}

/**
 * Smart PT-BR clause splitter: splits trigger/condition clause from action clause
 * even when the user writes without commas (e.g. "ao tocar no espinho reiniciar fase"
 * or "quando clicar na tela ou apertar y inverter gravidade").
 */
function splitTriggerAndAction(clean: string): { triggerPart: string; actionPart: string } {
  const commaIdx = clean.indexOf(',');
  if (commaIdx !== -1) {
    return {
      triggerPart: clean.slice(0, commaIdx).trim(),
      actionPart: clean.slice(commaIdx + 1).trim(),
    };
  }

  const entaoMatch = clean.match(/\b(?:entao|então|faca|faça|->|=>)\b/i);
  if (entaoMatch && entaoMatch.index !== undefined) {
    return {
      triggerPart: clean.slice(0, entaoMatch.index).trim(),
      actionPart: clean.slice(entaoMatch.index + entaoMatch[0].length).trim(),
    };
  }

  // Find action verb boundary AFTER the first 2 words (so "quando clicar..." doesn't split at "clicar")
  const normText = norm(clean);
  const actionStartRegex =
    /\b(invert\w*|alternar|reinici\w*|recomec\w*|reset\w*|pular|pula|salta\w*|pulo\s+duplo|destru\w*|apag\w*|remov\w*|elimin\w*|soma\w*|ganh\w*|perd\w*|dar\s+dash|dash|aplicar\s+forca|empurr\w*|lanc\w*|mudar\s+cor|trocar\s+cor|trocar\s+sprite|mudar\s+sprite|trocar\s+animac|tocar\s+som|mostrar\s+mensag|avisa\w*|dizer|ir\s+para|passar\s+de\s+fase|proxima\s+fase|ativar\s+colis|desativar\s+colis|tremer\s+cam|chacoalh\w*|centraliz\w*|dar\s+zoom|aproxim\w*\s+cam|afast\w*\s+cam|dispar\w*|atir\w*|criar\s+|spawn\w*|teleport\w*|girar|rotacion\w*|persegu\w*|patrulh\w*|soltar\s+particul|emitir\s+particul|camera\s+lenta|slow|escond\w*|ocult\w*|mostrar\s+(?!mensag)|definir\s+grav|definir\s+vel|definir\s+var)/i;

  const m = normText.match(actionStartRegex);
  if (m && m.index !== undefined && m.index > 3) {
    return {
      triggerPart: clean.slice(0, m.index).trim(),
      actionPart: clean.slice(m.index).trim(),
    };
  }

  return { triggerPart: clean, actionPart: clean };
}

function parseActionsFromClause(
  clause: string,
  project: GameProject,
  scene: GameScene,
  defaultActor?: GameNode,
  secondaryNode?: GameNode,
  isLayerCollision = false
): { actions: LogicAction[]; cameraPatch?: Partial<CameraConfig>; matchedAny: boolean } {
  const parts = clause
    .split(
      /\s+(?:e depois|depois|entao|então)\s+|,|;\s*|\s+e\s+(?=(?:o |a |centraliz|focar|seguir|segu|dar zoom|aproxim|afast|treme|chacoalh|parar|travar|ir para|mudar para|trocar fase|passar de fase|proxima fase|reinici|reset|recomec|pula|pulo|salta|dash|esquiv|persegu|patrulh|particul|emitir|soltar|explod|camera lenta|slow|knockback|empurr|gira|muda|troca|toca|soma|ganha|perd|destro|apaga|esconde|ocult|mostra|ativar|desativar|aplica|cria|atira|dispara|invert|alternar|definir|teleporta|aumenta|diminui|move|avisa|diz))/i
    )
    .map((p) => p.trim())
    .filter(Boolean);

  const actions: LogicAction[] = [];
  let cameraPatch: Partial<CameraConfig> | undefined;
  let currentActor = defaultActor;

  for (const part of parts) {
    const n = norm(part);
    const matched = findMentionedNodesSmart(part, scene);
    if (matched.nodes[0]) currentActor = matched.nodes[0];
    const target = matched.nodes[0] || currentActor || pickMainPlayer(scene);

    // 1. Toggle / Invert Gravity vs Set Gravity
    if (n.includes('gravidade')) {
      const hasExplicitNumber = /-?\d+(?:[.,]\d+)?/.test(n);
      if (
        (n.includes('invert') || n.includes('alternar') || n.includes('toggle')) &&
        !hasExplicitNumber
      ) {
        actions.push({ id: uid('act'), type: 'toggle_gravity' });
      } else {
        let gy = extractNumber(n, n.includes('zero') ? 0 : n.includes('invert') ? -1.35 : 1.35);
        if (n.includes('invert') && gy > 0) gy = -gy;
        actions.push({ id: uid('act'), type: 'set_gravity', gravityX: 0, gravityY: gy });
      }
      continue;
    }

    // 2. Enable / Disable / Toggle Object Collision
    if (n.includes('colis') && (n.includes('ativ') || n.includes('desativ') || n.includes('altern') || n.includes('deslig') || n.includes('ligar'))) {
      const collisionMode =
        n.includes('desativ') || n.includes('deslig')
          ? 'disable'
          : n.includes('altern')
            ? 'toggle'
            : 'enable';
      actions.push({
        id: uid('act'),
        type: 'set_collision',
        targetNodeId: target?.id,
        collisionMode,
      });
      continue;
    }

    // 3. Slow-Motion / Time Scale
    if (n.includes('camera lenta') || n.includes('slow') || n.includes('escala de tempo')) {
      const ts = Math.max(0.15, Math.min(2, extractNumber(n, 0.35)));
      actions.push({ id: uid('act'), type: 'set_time_scale', timeScale: ts });
      continue;
    }

    // 4. Camera Actions
    if (
      (n.includes('camera') || n.includes('camara') || n.includes('tela')) &&
      (n.includes('treme') || n.includes('chacoalh') || n.includes('shake') || n.includes('vibra'))
    ) {
      actions.push({
        id: uid('act'),
        type: 'camera_shake',
        shakeIntensity: Math.abs(extractNumber(n, 10)),
        shakeDuration: 0.35,
      });
      continue;
    }

    if (
      (n.includes('camera') || n.includes('camara')) &&
      (n.includes('parar') || n.includes('travar') || n.includes('fixa') || n.includes('deslig'))
    ) {
      actions.push({ id: uid('act'), type: 'camera_stop_follow' });
      cameraPatch = { ...(cameraPatch || {}), followNodeId: null };
      continue;
    }

    if (
      (n.includes('camera') || n.includes('camara') || n.includes('zoom')) &&
      (n.includes('zoom') || n.includes('aproxim') || n.includes('afast'))
    ) {
      const fallback = n.includes('afast') ? 0.7 : 1.4;
      const z = Math.max(0.4, Math.min(2.5, extractNumber(n, fallback)));
      actions.push({ id: uid('act'), type: 'camera_zoom', cameraZoom: z });
      cameraPatch = { ...(cameraPatch || {}), zoom: z };
      continue;
    }

    if (
      (n.includes('camera') || n.includes('camara')) &&
      (n.includes('centraliz') ||
        n.includes('centra') ||
        n.includes('foca') ||
        n.includes('segu') ||
        n.includes('suav') ||
        n.includes('acomp'))
    ) {
      const smooth = n.includes('suav')
        ? 0.08
        : n.includes('instant') || n.includes('trava')
          ? 1
          : 0.16;
      const camTarget = matched.nodes[0] || pickMainPlayer(scene);
      actions.push({
        id: uid('act'),
        type: 'camera_center',
        targetNodeId: camTarget?.id,
        cameraSmooth: smooth,
      });
      if (camTarget) {
        const followMode = n.includes('horizontal')
          ? 'horizontal'
          : n.includes('vertical')
            ? 'vertical'
            : 'both';
        cameraPatch = {
          ...(cameraPatch || {}),
          followNodeId: camTarget.id,
          smoothness: smooth,
          followMode,
        };
      }
      continue;
    }

    // 5. Particles
    if (
      n.includes('particul') ||
      n.includes('emitir') ||
      n.includes('soltar explos') ||
      n.includes('confete') ||
      n.includes('faisca')
    ) {
      actions.push({
        id: uid('act'),
        type: 'spawn_particles',
        targetNodeId: isLayerCollision ? '__other__' : target?.id,
        particlePreset: detectParticlePreset(part),
        particleCount: Math.round(extractNumber(n, 20)),
      });
      continue;
    }

    // 6. Scene Flow (Restart / Next Scene / Specific Scene)
    if (n.includes('reinici') || n.includes('recomec') || n.includes('resetar fase') || n.includes('morre')) {
      actions.push({ id: uid('act'), type: 'restart_scene' });
      continue;
    }
    if (n.includes('proxima fase') || n.includes('passar de fase') || n.includes('avancar fase')) {
      actions.push({ id: uid('act'), type: 'next_scene' });
      continue;
    }
    if (n.includes('fase') || n.includes('cena') || n.includes('nivel') || n.includes('level')) {
      const targetScene = findMentionedScene(part, project);
      if (targetScene) {
        actions.push({ id: uid('act'), type: 'change_scene', sceneId: targetScene.id });
        continue;
      }
    }

    // 7. Patrol / Dash / Chase / Double Jump / Wall Jump / Jump
    if (n.includes('patrulh')) {
      actions.push({
        id: uid('act'),
        type: 'patrol_toggle',
        targetNodeId: target?.id,
        amount: Math.abs(extractNumber(n, 100)),
        speed: 1.8,
      });
      continue;
    }

    if (n.includes('dash') || n.includes('esquiv') || n.includes('arranc')) {
      actions.push({
        id: uid('act'),
        type: 'dash',
        targetNodeId: target?.id,
        speed: Math.abs(extractNumber(n, 14)),
      });
      continue;
    }

    if (n.includes('persegu') || n.includes('ir atras') || (n.includes('seguir') && !n.includes('camera'))) {
      const chaser = matched.nodes[0] || defaultActor;
      const prey = matched.nodes[1] || pickMainPlayer(scene, chaser?.id);
      actions.push({
        id: uid('act'),
        type: 'move_toward',
        targetNodeId: chaser?.id,
        sourceNodeId: prey?.id,
        speed: Math.abs(extractNumber(n, 3)),
      });
      continue;
    }

    if (n.includes('pulo duplo') || n.includes('double jump')) {
      actions.push({
        id: uid('act'),
        type: 'double_jump',
        targetNodeId: target?.id,
        forceY: Math.abs(extractNumber(n, 13.5)),
      });
      continue;
    }

    if (n.includes('pulo na parede') || n.includes('wall jump')) {
      actions.push({
        id: uid('act'),
        type: 'wall_jump',
        targetNodeId: target?.id,
        forceX: 8,
        forceY: Math.abs(extractNumber(n, 13)),
      });
      continue;
    }

    if (n.includes('pula') || n.includes('salta') || n.includes('jump')) {
      actions.push({
        id: uid('act'),
        type: 'jump',
        targetNodeId: target?.id,
        forceY: Math.abs(extractNumber(n, 13.5)),
      });
      continue;
    }

    // 8. Joystick Movement
    if (
      (n.includes('joystick') || n.includes('dpad') || n.includes('d-pad') || n.includes('controle')) &&
      (n.includes('move') || n.includes('controla') || n.includes('anda') || n.includes('pilota'))
    ) {
      actions.push({
        id: uid('act'),
        type: 'move_joystick',
        targetNodeId: target?.id,
        speed: extractNumber(n, 6),
        mode: n.includes('topdown') || n.includes('top-down') || n.includes('360') ? 'topdown' : 'platformer',
      });
      continue;
    }

    // 9. Spawn / Shoot
    if (n.includes('atira') || n.includes('dispara') || n.includes('cria') || n.includes('spawn') || n.includes('clona')) {
      const templateNode = matched.nodes[0] || scene.nodes.find((nd) => !nd.visible) || scene.nodes[0];
      const sourceNode = matched.nodes[1] || defaultActor || pickMainPlayer(scene, templateNode?.id);
      const power = extractNumber(n, 12);
      let fx = 0;
      let fy = -Math.abs(power);
      if (n.includes('direita')) {
        fx = Math.abs(power);
        fy = 0;
      } else if (n.includes('esquerda')) {
        fx = -Math.abs(power);
        fy = 0;
      } else if (n.includes('baixo')) {
        fx = 0;
        fy = Math.abs(power);
      }
      actions.push({
        id: uid('act'),
        type: 'spawn_clone',
        targetNodeId: templateNode?.id,
        sourceNodeId: sourceNode?.id,
        forceX: fx,
        forceY: fy,
      });
      continue;
    }

    // 10. Force / Knockback / Velocity
    if (n.includes('knockback') || n.includes('repelir')) {
      actions.push({
        id: uid('act'),
        type: 'knockback',
        targetNodeId: target?.id,
        forceX: Math.abs(extractNumber(n, 9)),
        forceY: 7,
      });
      continue;
    }

    if (n.includes('velocidade')) {
      const nums = part.match(/-?\d+(?:[.,]\d+)?/g);
      const vx = nums?.[0] ? Number(nums[0].replace(',', '.')) : 6;
      const vy = nums?.[1] ? Number(nums[1].replace(',', '.')) : 0;
      actions.push({ id: uid('act'), type: 'move_velocity', targetNodeId: target?.id, forceX: vx, forceY: vy });
      continue;
    }

    if (n.includes('forca') || n.includes('impuls') || n.includes('empurra') || n.includes('lanca') || n.includes('turbo')) {
      const mag = Math.abs(extractNumber(n, 11));
      let fx = 0;
      let fy = 0;
      if (n.includes('esquerda')) fx = -mag;
      else if (n.includes('direita') || n.includes('frente')) fx = mag;
      if (n.includes('cima')) fy = -mag;
      else if (n.includes('baixo')) fy = mag;
      if (fx === 0 && fy === 0) {
        fx = mag;
        fy = -Math.round(mag * 0.6);
      }
      actions.push({ id: uid('act'), type: 'apply_force', targetNodeId: target?.id, forceX: fx, forceY: fy });
      continue;
    }

    // 11. Destroy / Destroy Other
    if (
      n.includes('destr') ||
      n.includes('apag') ||
      n.includes('remov') ||
      n.includes('elimin') ||
      n.includes('coleta') ||
      n.includes('explod')
    ) {
      if (n.includes('explod')) {
        actions.push({
          id: uid('act'),
          type: 'spawn_particles',
          targetNodeId: isLayerCollision ? '__other__' : (matched.nodes[0] || secondaryNode || target)?.id,
          particlePreset: 'explosion',
          particleCount: 24,
        });
      }
      if (isLayerCollision) {
        actions.push({ id: uid('act'), type: 'destroy_other' });
      } else {
        const destroyTarget = matched.nodes[0] || secondaryNode || target;
        actions.push({ id: uid('act'), type: 'destroy', targetNodeId: destroyTarget?.id });
      }
      continue;
    }

    // 12. Score & Variables
    if (n.includes('ponto') || n.includes('placar') || n.includes('score')) {
      let amount = extractNumber(n, 10);
      if (n.includes('perd') || n.includes('subtrai') || n.includes('tira')) amount = -Math.abs(amount);
      actions.push({ id: uid('act'), type: 'change_score', amount });
      continue;
    }

    const varName = findMentionedVariable(part, project);
    if (
      varName &&
      (n.includes('perd') || n.includes('tira') || n.includes('ganh') || n.includes('soma') || n.includes('defin') || n.includes('mud'))
    ) {
      let amount = extractNumber(n, 1);
      if (n.includes('perd') || n.includes('tira') || n.includes('subtrai')) amount = -Math.abs(amount);
      actions.push({
        id: uid('act'),
        type: n.includes('defin') ? 'set_variable' : 'change_variable',
        varName,
        amount,
      });
      continue;
    }

    // 13. Visibility / Rotate / Color / Scale / Sprite / Sound / Message / Teleport
    if (n.includes('escond') || n.includes('ocult') || n.includes('invisiv')) {
      actions.push({ id: uid('act'), type: 'set_visible', targetNodeId: target?.id, visibleMode: 'hide' });
      continue;
    }
    if (n.includes('aparece') || n.includes('revela') || (n.includes('mostra') && !n.includes('mensag'))) {
      actions.push({ id: uid('act'), type: 'set_visible', targetNodeId: target?.id, visibleMode: 'show' });
      continue;
    }
    if (n.includes('gira') || n.includes('rotacion') || n.includes('roda')) {
      actions.push({ id: uid('act'), type: 'rotate', targetNodeId: target?.id, angle: extractNumber(n, 45) });
      continue;
    }
    if (n.includes('cor') || Object.keys(COLOR_MAP).some((c) => n.includes(c))) {
      let chosen = 'random';
      for (const [word, hex] of Object.entries(COLOR_MAP)) {
        if (n.includes(word)) {
          chosen = hex;
          break;
        }
      }
      actions.push({ id: uid('act'), type: 'set_color', targetNodeId: target?.id, color: chosen });
      continue;
    }
    if (n.includes('cresce') || n.includes('aumenta') || n.includes('diminui') || n.includes('escala')) {
      actions.push({
        id: uid('act'),
        type: 'set_scale',
        targetNodeId: target?.id,
        scale: extractNumber(n, n.includes('diminui') ? 0.6 : 1.5),
      });
      continue;
    }
    if (n.includes('sprite') || n.includes('animac') || n.includes('aparencia')) {
      const spr = project.sprites.find((s) => n.includes(norm(s.name))) || project.sprites[0];
      actions.push({ id: uid('act'), type: 'set_sprite', targetNodeId: target?.id, spriteId: spr?.id });
      continue;
    }
    if (n.includes('som') || n.includes('musica') || n.includes('efeito') || n.includes('audio')) {
      actions.push({ id: uid('act'), type: 'play_sound', sound: detectSound(part) });
      continue;
    }
    if (n.includes('mensag') || n.includes('avisa') || n.includes('escrev') || n.includes('diz')) {
      const quoted = part.match(/["'“”]([^"'“”]+)["'“”]/);
      const msg = quoted?.[1] || part.replace(/.*?(mensagem|avisa|diz)\s*/i, '').trim() || 'Evento executado!';
      actions.push({ id: uid('act'), type: 'show_message', message: msg });
      continue;
    }
    if (n.includes('teleporta') || n.includes('volta pro inicio') || n.includes('mover para')) {
      const nums = part.match(/-?\d+/g);
      actions.push({
        id: uid('act'),
        type: 'teleport',
        targetNodeId: target?.id,
        x: nums?.[0] ? Number(nums[0]) : 110,
        y: nums?.[1] ? Number(nums[1]) : Math.round(scene.settings.worldHeight - 100),
      });
      continue;
    }
    if (n.includes('move') || n.includes('anda')) {
      const spd = Math.abs(extractNumber(n, 6));
      let vx = 0;
      let vy = 0;
      if (n.includes('esquerda')) vx = -spd;
      else if (n.includes('direita')) vx = spd;
      if (n.includes('cima')) vy = -spd;
      else if (n.includes('baixo')) vy = spd;
      if (vx === 0 && vy === 0) vx = spd;
      actions.push({ id: uid('act'), type: 'move_velocity', targetNodeId: target?.id, forceX: vx, forceY: vy });
    }
  }

  return { actions, cameraPatch, matchedAny: actions.length > 0 };
}

function buildTechnicalSummary(rule: LogicRule, project: GameProject, scene: GameScene): string {
  const nodeName = (id?: string) => {
    if (id === '__other__') return 'Outro';
    if (id === '__self__') return 'Próprio';
    return scene.nodes.find((n) => n.id === id)?.name || '?';
  };
  const btnName = (id?: string) =>
    scene.controls.buttons.find((b) => b.id === id)?.label || '?';

  let trigText = '';
  const t = rule.trigger;
  switch (t.type) {
    case 'key_press':
      trigText = `Tecla '${formatKeyLabel(t.key)}' (1x)${t.alsoScreenTap ? ' ou Toque na Tela' : ''}`;
      break;
    case 'key_hold':
      trigText = `Segurar Tecla '${formatKeyLabel(t.key)}'`;
      break;
    case 'key_release':
      trigText = `Soltar Tecla '${formatKeyLabel(t.key)}'`;
      break;
    case 'screen_tap':
      trigText = 'Toque/Clique na Tela';
      break;
    case 'button_press':
      trigText = `Botão '${btnName(t.buttonId)}' (1x)`;
      break;
    case 'button_hold':
      trigText = `Segurar Botão '${btnName(t.buttonId)}'`;
      break;
    case 'button_release':
      trigText = `Soltar Botão '${btnName(t.buttonId)}'`;
      break;
    case 'node_click':
      trigText = `Clicar em ${nodeName(t.nodeId)}`;
      break;
    case 'collision':
      trigText = `${nodeName(t.nodeId)} colide com ${t.otherNodeId === 'any' ? 'Qualquer' : nodeName(t.otherNodeId)}`;
      break;
    case 'collision_overlap':
      trigText = `${nodeName(t.nodeId)} sobrepõe ${nodeName(t.otherNodeId)}`;
      break;
    case 'collision_exit':
      trigText = `${nodeName(t.nodeId)} sai da colisão com ${nodeName(t.otherNodeId)}`;
      break;
    case 'collision_layer':
      trigText = `${nodeName(t.nodeId)} colide com Layer '${t.otherLayer}'`;
      break;
    case 'joystick_move':
      trigText = 'Joystick/D-Pad';
      break;
    case 'start':
      trigText = 'Ao Iniciar Fase';
      break;
    case 'timer':
      trigText = `A cada ${t.intervalSec}s`;
      break;
    case 'out_of_bounds':
      trigText = `${nodeName(t.nodeId)} sai da fase`;
      break;
    case 'every_frame':
      trigText = 'A cada Frame';
      break;
  }

  let condText = '';
  const c = rule.condition;
  if (c.type !== 'none') {
    const inv = c.invert ? 'NÃO ' : '';
    if (c.type === 'is_grounded') condText = ` + SE ${inv}${nodeName(c.nodeId)} no chão`;
    else if (c.type === 'is_falling') condText = ` + SE ${inv}${nodeName(c.nodeId)} caindo`;
    else if (c.type === 'is_jumping') condText = ` + SE ${inv}${nodeName(c.nodeId)} pulando`;
    else if (c.type === 'distance_lt') condText = ` + SE Distância < ${c.value}px`;
    else if (c.type === 'distance_gt') condText = ` + SE Distância > ${c.value}px`;
    else if (c.type === 'var_lte') condText = ` + SE ${c.varName} ≤ ${c.value}`;
    else if (c.type === 'var_gte') condText = ` + SE ${c.varName} ≥ ${c.value}`;
    else if (c.type === 'var_eq') condText = ` + SE ${c.varName} = ${c.value}`;
  }

  const actNames = rule.actions.map((a) => {
    switch (a.type) {
      case 'toggle_gravity':
        return 'Alternar Gravidade';
      case 'set_gravity':
        return `Gravidade Y=${a.gravityY}`;
      case 'set_collision':
        return `Colisão (${a.collisionMode}) ${nodeName(a.targetNodeId)}`;
      case 'restart_scene':
        return 'Reiniciar Fase';
      case 'next_scene':
        return 'Próxima Fase';
      case 'change_scene':
        return `Ir para ${project.scenes.find((s) => s.id === a.sceneId)?.name || 'Fase'}`;
      case 'jump':
        return `Pular (${nodeName(a.targetNodeId)})`;
      case 'double_jump':
        return `Pulo Duplo (${nodeName(a.targetNodeId)})`;
      case 'dash':
        return `Dash (${nodeName(a.targetNodeId)})`;
      case 'destroy_other':
        return 'Destruir Outro';
      case 'destroy':
        return `Destruir ${nodeName(a.targetNodeId)}`;
      case 'change_score':
        return `${(a.amount ?? 0) >= 0 ? '+' : ''}${a.amount} Pontos`;
      case 'change_variable':
        return `${a.varName} ${(a.amount ?? 0) >= 0 ? '+' : ''}${a.amount}`;
      case 'camera_center':
        return `Câmera em ${nodeName(a.targetNodeId)}`;
      case 'camera_shake':
        return `Shake (${a.shakeIntensity})`;
      case 'camera_zoom':
        return `Zoom ${a.cameraZoom}x`;
      case 'spawn_particles':
        return `Partículas (${a.particlePreset})`;
      case 'play_sound':
        return `Som (${a.sound})`;
      default:
        return a.type;
    }
  });

  return `Entendido: ${trigText}${condText} → ${actNames.join(' + ')}`;
}

export function parseNaturalLanguageOffline(
  prompt: string,
  project: GameProject
): NLParseResult {
  const scene = getActiveSceneFrom(project);
  const clean = prompt.trim();
  const n = norm(clean);

  const hasEventIntent =
    /\b(quando|se |ao |clicar|tocar|apertar|pressionar|segurar|soltar|colid|encost|bater|pisar|no inicio|iniciar|a cada|sair)\b/.test(
      n
    );

  const { triggerPart, actionPart } = splitTriggerAndAction(clean);
  const tn = norm(triggerPart);

  const triggerButtons = findMentionedButtons(triggerPart, scene.controls.buttons);
  const triggerNodeMatch = findMentionedNodesSmart(triggerPart, scene);
  const triggerNodes = triggerNodeMatch.nodes;
  const detectedKey = extractKeyCode(triggerPart) || extractKeyCode(clean);
  const mentionsScreenTap =
    /(?:clicar|tocar|toque|clique)\s+(?:na|em|sobre\s+a)?\s*tela/.test(tn);

  const uncertainFields: UncertainField[] = [];
  const uncertainNotes: string[] = [];

  let trigger: LogicTrigger = { type: 'screen_tap' };
  let triggerResolved = false;
  let condition: LogicCondition = { type: 'none' };
  let defaultActor = pickMainPlayer(scene);
  let secondaryNode: GameNode | undefined;
  let isLayerCollision = false;

  // --- 1. RESOLVE CONDITIONS FIRST (can combine with key/button triggers!) ---
  const condVar = findMentionedVariable(triggerPart, project);
  if (/\bno\s+chao\b|\besta\s+no\s+chao\b|\bestiver\s+no\s+chao\b/.test(tn)) {
    condition = { type: 'is_grounded', nodeId: defaultActor?.id };
  } else if (/\bcaindo\b|\bestiver\s+caindo\b/.test(tn)) {
    condition = { type: 'is_falling', nodeId: defaultActor?.id };
  } else if (/\bpulando\b|\bsubindo\b/.test(tn)) {
    condition = { type: 'is_jumping', nodeId: defaultActor?.id };
  } else if (/\bna\s+parede\b/.test(tn)) {
    condition = { type: 'is_on_wall', nodeId: defaultActor?.id };
  } else if (/velocidade\s*x\s*(?:maior|>)/.test(tn)) {
    condition = { type: 'vel_x_gt', nodeId: defaultActor?.id, value: extractNumber(tn, 1) };
  } else if (/velocidade\s*x\s*(?:menor|<)/.test(tn)) {
    condition = { type: 'vel_x_lt', nodeId: defaultActor?.id, value: extractNumber(tn, -1) };
  } else if (/velocidade\s*y\s*(?:maior|>)/.test(tn)) {
    condition = { type: 'vel_y_gt', nodeId: defaultActor?.id, value: extractNumber(tn, 1) };
  } else if (/velocidade\s*y\s*(?:menor|<)/.test(tn)) {
    condition = { type: 'vel_y_lt', nodeId: defaultActor?.id, value: extractNumber(tn, -1) };
  } else if (/\bperto\b|\bproxim|\bdistancia\s*(?:menor|<)/.test(tn)) {
    const a = triggerNodes[0] || defaultActor;
    const b = triggerNodes[1] || pickMainPlayer(scene, a?.id);
    condition = { type: 'distance_lt', nodeId: a?.id, otherNodeId: b?.id, value: extractNumber(tn, 220) };
  } else if (/\blonge\b|\bdistancia\s*(?:maior|>)/.test(tn)) {
    const a = triggerNodes[0] || defaultActor;
    const b = triggerNodes[1] || pickMainPlayer(scene, a?.id);
    condition = { type: 'distance_gt', nodeId: a?.id, otherNodeId: b?.id, value: extractNumber(tn, 300) };
  } else if (condVar && (tn.includes('<=') || tn.includes('menor') || tn.includes('acabar') || tn.includes('zero'))) {
    condition = { type: 'var_lte', varName: condVar, value: extractNumber(tn, 0) };
  } else if (condVar && (tn.includes('>=') || tn.includes('maior'))) {
    condition = { type: 'var_gte', varName: condVar, value: extractNumber(tn, 1) };
  } else if (condVar && (tn.includes('==') || tn.includes('igual'))) {
    condition = { type: 'var_eq', varName: condVar, value: extractNumber(tn, 0) };
  } else if (tn.includes('pontos >=') || (tn.includes('pelo menos') && tn.includes('ponto'))) {
    condition = { type: 'score_gte', value: extractNumber(tn, 10) };
  }

  // --- 2. RESOLVE TRIGGER (ANTI-HALLUCINATION PRIORITY ORDER) ---
  if (!hasEventIntent) {
    // Direct imperative commands without "quando/se/ao": e.g. "centralizar camera no Heroi"
    if (
      (n.includes('camera') || n.includes('camara')) &&
      (n.includes('centraliz') || n.includes('centra') || n.includes('segu') || n.includes('foca'))
    ) {
      trigger = { type: 'every_frame' };
      triggerResolved = true;
    } else if (n.includes('zoom') || n.includes('gravidade') || n.includes('camera lenta')) {
      trigger = { type: 'start' };
      triggerResolved = true;
    } else if (n.includes('joystick') || n.includes('dpad')) {
      trigger = { type: 'joystick_move' };
      triggerResolved = true;
    }
  } else {
    // 2a. Joystick / D-Pad
    if (tn.includes('joystick') || tn.includes('dpad') || tn.includes('d-pad')) {
      trigger = { type: 'joystick_move' };
      triggerResolved = true;
      defaultActor = findMentionedNodesSmart(clean, scene).nodes[0] || defaultActor;
    }
    // 2b. Timer ("a cada X segundos")
    else if (tn.includes('a cada') && (tn.includes('seg') || /\ds/.test(tn))) {
      trigger = { type: 'timer', intervalSec: Math.max(0.2, extractNumber(tn, 2)) };
      triggerResolved = true;
    }
    // 2c. Start of Scene
    else if (/\bno\s+inicio\b|\bao\s+iniciar\b|\bcomecar\b|\biniciar\s+fase\b/.test(tn)) {
      trigger = { type: 'start' };
      triggerResolved = true;
    }
    // 2d. Out of bounds
    else if (tn.includes('sair') && (tn.includes('tela') || tn.includes('fase') || tn.includes('mapa'))) {
      trigger = { type: 'out_of_bounds', nodeId: (triggerNodes[0] || defaultActor)?.id };
      triggerResolved = true;
    }
    // 2e. Exit collision ("ao sair da colisao com X")
    else if (tn.includes('sair') && (tn.includes('colis') || tn.includes('contato'))) {
      const a = triggerNodes.length >= 2 ? triggerNodes[0] : defaultActor;
      const b = triggerNodes.length >= 2 ? triggerNodes[1] : triggerNodes[0];
      trigger = { type: 'collision_exit', nodeId: a?.id, otherNodeId: b?.id || 'any' };
      triggerResolved = true;
    }
    // 2f. Explicit Key Press / Hold / Release (including "clicar na tela ou apertar y"!)
    else if (detectedKey) {
      const keyType = tn.includes('solt')
        ? 'key_release'
        : tn.includes('segur')
          ? 'key_hold'
          : 'key_press';
      trigger = {
        type: keyType,
        key: detectedKey,
        alsoScreenTap: mentionsScreenTap || undefined,
      };
      triggerResolved = true;
    }
    // 2g. Pure Screen Tap ("quando clicar na tela" / "ao tocar na tela")
    else if (mentionsScreenTap) {
      trigger = { type: 'screen_tap' };
      triggerResolved = true;
    }
    // 2h. Virtual Button Press / Hold / Release
    else if (triggerButtons.length > 0) {
      trigger = {
        type: tn.includes('solt')
          ? 'button_release'
          : tn.includes('segur')
            ? 'button_hold'
            : 'button_press',
        buttonId: triggerButtons[0].id,
      };
      triggerResolved = true;
    }
    // 2i. Collision / Touching World Object (e.g. "ao tocar no espinho", "quando tocar na moeda", "quando Heroi colidir com Inimigo")
    else if (
      tn.includes('colid') ||
      tn.includes('encost') ||
      tn.includes('bater') ||
      tn.includes('sobrepo') ||
      tn.includes('pisar') ||
      tn.includes('pegar') ||
      (tn.includes('tocar') && !tn.includes('clicar') && (triggerNodes.length > 0 || Boolean(detectLayerKeyword(triggerPart))))
    ) {
      const explicitLayer = detectLayerKeyword(triggerPart);
      const layer = explicitLayer || triggerNodeMatch.matchedMultiGroupLayer;
      const mainPlayer = pickMainPlayer(scene);

      if (layer) {
        const subjectA =
          triggerNodes.find((nd) => nd.physics.collisionLayer !== layer) || mainPlayer;
        trigger = { type: 'collision_layer', nodeId: subjectA?.id, otherLayer: layer };
        defaultActor = subjectA;
        isLayerCollision = true;
        triggerResolved = true;
      } else if (triggerNodes.length >= 2) {
        const type = tn.includes('sobrepo') ? 'collision_overlap' : 'collision';
        trigger = { type, nodeId: triggerNodes[0].id, otherNodeId: triggerNodes[1].id };
        defaultActor = triggerNodes[0];
        secondaryNode = triggerNodes[1];
        triggerResolved = true;
      } else if (triggerNodes.length === 1) {
        const other = triggerNodes[0];
        const actor = mainPlayer && mainPlayer.id !== other.id ? mainPlayer : other;
        const type = tn.includes('sobrepo') ? 'collision_overlap' : 'collision';
        trigger = { type, nodeId: actor.id, otherNodeId: other.id };
        defaultActor = actor;
        secondaryNode = other;
        triggerResolved = true;
      }
    }
    // 2j. Click on Scene Object / UI Button ("quando clicar na Caixa" / "quando clicar no Botao")
    else if (triggerNodes.length > 0 && (tn.includes('clicar') || tn.includes('tocar'))) {
      trigger = { type: 'node_click', nodeId: triggerNodes[0].id };
      defaultActor =
        triggerNodes[0].type === 'ui_button'
          ? pickMainPlayer(scene, triggerNodes[0].id)
          : triggerNodes[0];
      triggerResolved = true;
    }
    // 2k. Pure state condition ("se Vidas <= 0, reiniciar fase" / "se Inimigo perto do Heroi...")
    else if (condition.type !== 'none') {
      trigger = { type: 'every_frame' };
      triggerResolved = true;
    }
  }

  // ANTI-HALLUCINATION GUARD: Never silently emit every_frame + none when event intent exists!
  if (!triggerResolved) {
    if (hasEventIntent) {
      trigger = { type: 'screen_tap' };
      uncertainFields.push('trigger');
      uncertainNotes.push('Gatilho ambíguo — confirme o evento QUANDO.');
    } else {
      trigger = { type: 'start' };
      uncertainFields.push('trigger');
      uncertainNotes.push('Defina quando esta ação deve disparar.');
    }
  }

  // --- 3. RESOLVE ACTIONS ---
  let parsed = parseActionsFromClause(
    actionPart,
    project,
    scene,
    defaultActor,
    secondaryNode,
    isLayerCollision
  );
  if (!parsed.matchedAny && actionPart !== clean) {
    parsed = parseActionsFromClause(
      clean,
      project,
      scene,
      defaultActor,
      secondaryNode,
      isLayerCollision
    );
  }
  if (!parsed.matchedAny) {
    parsed = {
      actions: [{ id: uid('act'), type: 'show_message', message: clean }],
      matchedAny: false,
    };
    uncertainFields.push('action');
    uncertainNotes.push('Ação não reconhecida com certeza — ajuste o bloco ENTÃO.');
  }

  const rule: LogicRule = {
    id: uid('rule'),
    name: clean.length > 56 ? `${clean.slice(0, 56)}…` : clean,
    enabled: true,
    triggerOnce: trigger.type === 'every_frame' && condition.type !== 'none' ? true : undefined,
    sourcePrompt: clean,
    uncertainFields: uncertainFields.length > 0 ? uncertainFields : undefined,
    uncertainNote: uncertainNotes.length > 0 ? uncertainNotes.join(' ') : undefined,
    trigger,
    condition,
    conditions: [],
    actions: parsed.actions,
  };

  rule.parsedSummary = buildTechnicalSummary(rule, project, scene);

  const explanation =
    uncertainFields.length > 0
      ? `${rule.parsedSummary} (⚠ ${rule.uncertainNote})`
      : rule.parsedSummary;

  return {
    rule,
    mode: 'offline',
    explanation,
    cameraPatch: !hasEventIntent ? parsed.cameraPatch : undefined,
  };
}

export async function parseNaturalLanguageHybrid(
  prompt: string,
  project: GameProject,
  aiSettings: AISettings
): Promise<NLParseResult> {
  if (!aiSettings.enabled || !aiSettings.apiKey.trim()) {
    return parseNaturalLanguageOffline(prompt, project);
  }

  const scene = getActiveSceneFrom(project);
  const systemPrompt = `Você é um compilador de Folha de Eventos (estilo GDevelop) para a engine PocketForge 2D.
Converta o pedido em português em EXATAMENTE UM JSON válido de LogicRule. Responda APENAS o JSON puro.
NUNCA use trigger "every_frame" sem condição quando houver intenção de evento ("quando", "ao", "se", "apertar", "clicar", "tocar", "colidir").

Nós na fase "${scene.name}":
${scene.nodes.map((n) => `- ${n.id}: "${n.name}" (type=${n.type}, layer=${n.physics.collisionLayer})`).join('\n')}
Fases: ${project.scenes.map((s) => `${s.id}="${s.name}"`).join(', ')}
Variáveis: ${project.variables.map((v) => v.name).join(', ') || 'nenhuma'}
Botões virtuais: ${scene.controls.buttons.map((b) => `${b.id}="${b.label}"`).join(', ')}

Triggers: button_press, button_hold, button_release, screen_tap, node_click, joystick_move, key_press (pode usar alsoScreenTap: true), key_hold, key_release, collision, collision_overlap, collision_exit, collision_layer (otherLayer: world|player|enemy|projectile|collectible), out_of_bounds, start, every_frame, timer
Conditions: none, is_grounded, is_falling, is_jumping, is_on_wall, is_moving, vel_x_gt, vel_x_lt, vel_y_gt, vel_y_lt, key_is_down, score_gte, score_lte, var_gte, var_lte, var_eq, distance_lt, distance_gt, node_visible (pode ter invert: true)
Actions: jump, double_jump, wall_jump, dash, move_joystick, move_toward, patrol_toggle, move_velocity, apply_force, knockback, teleport, rotate, set_color, set_sprite, set_scale, set_visible, set_text, flash_hit, spawn_particles, destroy, destroy_other, spawn_clone, change_score, change_variable, set_variable, toggle_gravity, set_gravity, set_collision, set_time_scale, camera_center, camera_zoom, camera_shake, camera_stop_follow, change_scene, next_scene, restart_scene, play_sound, show_message`;

  try {
    let rawText = '';
    if (aiSettings.provider === 'gemini') {
      const model = aiSettings.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(aiSettings.apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\nPedido: ${prompt}` }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.15 },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiSettings.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: aiSettings.model || 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
          temperature: 0.15,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      rawText = data?.choices?.[0]?.message?.content || '';
    }

    const cleanedJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanedJson);
    if (!parsed || !parsed.trigger || !Array.isArray(parsed.actions)) throw new Error('JSON incompleto');

    const rule: LogicRule = {
      id: uid('rule'),
      name: parsed.name || prompt.slice(0, 56),
      enabled: true,
      triggerOnce: Boolean(parsed.triggerOnce),
      cooldownSec: parsed.cooldownSec,
      sourcePrompt: prompt,
      trigger: parsed.trigger,
      condition: parsed.condition || { type: 'none' },
      conditions: Array.isArray(parsed.conditions) ? parsed.conditions : [],
      actions: parsed.actions.map((a: LogicAction) => ({ ...a, id: uid('act') })),
    };
    rule.parsedSummary = buildTechnicalSummary(rule, project, scene);

    return {
      rule,
      mode: 'ai',
      explanation: rule.parsedSummary,
    };
  } catch {
    const fallback = parseNaturalLanguageOffline(prompt, project);
    return {
      ...fallback,
      explanation: `${fallback.rule.parsedSummary} (Offline PT-BR)`,
    };
  }
}
