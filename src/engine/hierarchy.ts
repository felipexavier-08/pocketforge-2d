import { GameNode, WorldTransform } from '../types/engine';

export function getWorldTransform(
  nodeId: string,
  nodes: GameNode[],
  visited = new Set<string>()
): WorldTransform {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) {
    return { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
  }
  if (!node.parentId || visited.has(node.id)) {
    return {
      x: node.x,
      y: node.y,
      rotation: node.rotation,
      scaleX: node.scaleX,
      scaleY: node.scaleY,
    };
  }

  visited.add(node.id);
  const parent = getWorldTransform(node.parentId, nodes, visited);
  const rad = (parent.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const sx = node.x * parent.scaleX;
  const sy = node.y * parent.scaleY;

  return {
    x: parent.x + sx * cos - sy * sin,
    y: parent.y + sx * sin + sy * cos,
    rotation: parent.rotation + node.rotation,
    scaleX: parent.scaleX * node.scaleX,
    scaleY: parent.scaleY * node.scaleY,
  };
}

export function worldToLocalPosition(
  worldX: number,
  worldY: number,
  parentId: string | null,
  nodes: GameNode[]
): { x: number; y: number } {
  if (!parentId) return { x: worldX, y: worldY };
  const parent = getWorldTransform(parentId, nodes);
  const dx = worldX - parent.x;
  const dy = worldY - parent.y;
  const rad = (-parent.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;
  return {
    x: rx / (parent.scaleX || 1),
    y: ry / (parent.scaleY || 1),
  };
}

export function isDescendantOf(
  candidateId: string,
  potentialAncestorId: string,
  nodes: GameNode[]
): boolean {
  let current = nodes.find((n) => n.id === candidateId);
  const guard = new Set<string>();
  while (current && current.parentId && !guard.has(current.id)) {
    guard.add(current.id);
    if (current.parentId === potentialAncestorId) return true;
    current = nodes.find((n) => n.id === current!.parentId);
  }
  return false;
}

export function isNodeEffectivelyVisible(nodeId: string, nodes: GameNode[]): boolean {
  let current = nodes.find((n) => n.id === nodeId);
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    if (!current.visible) return false;
    if (!current.parentId) break;
    current = nodes.find((n) => n.id === current!.parentId);
  }
  return true;
}

export function collectDescendants(nodeId: string, nodes: GameNode[]): string[] {
  const result: string[] = [];
  const queue = [nodeId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const children = nodes.filter((n) => n.parentId === id);
    for (const child of children) {
      result.push(child.id);
      queue.push(child.id);
    }
  }
  return result;
}
