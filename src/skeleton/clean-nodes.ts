/**
 * Find MDX nodes that become empty, useless glTF nodes (--clean-nodes).
 *
 * Event objects, collision shapes, particle and ribbon emitters and lights have
 * no counterpart in the GLB: only an empty node with their name is left of them.
 * Bones, helpers and attachment points are never touched.
 */

const PLACEHOLDER_LISTS = [
  'EventObjects',
  'CollisionShapes',
  'ParticleEmitters',
  'ParticleEmitters2',
  'ParticleEmitterPopcorns',
  'RibbonEmitters',
  'Lights',
] as const;

const NEEDED_LISTS = ['Bones', 'Helpers', 'Attachments'] as const;

/** The last transform key of a node inside a sequence, or -Infinity. Global-sequence tracks are not exported, so they don't count. */
function lastKeyInSequence(node: any, start: number, end: number): number {
  let last = -Infinity;
  for (const track of [node.Translation, node.Rotation, node.Scaling]) {
    const globalId = track?.GlobalSeqId;
    if (typeof globalId === 'number' && globalId >= 0 && globalId !== 0xFFFFFFFF) continue;
    for (const key of track?.Keys ?? []) {
      if (key.Frame >= start && key.Frame <= end && key.Frame > last) last = key.Frame;
    }
  }
  return last;
}

/** ObjectIds of the nodes that can be left out without changing how the model looks, moves or how long its clips are. */
export function findUnusedNodeIds(model: any): Set<number> {
  const nodes: any[] = (model.Nodes || []).filter((n: any) => !!n && Number.isInteger(n.ObjectId));
  const byId = new Map<number, any>(nodes.map(n => [n.ObjectId, n]));
  const idsOf = (lists: readonly string[]): Set<number> =>
    new Set(lists.flatMap(list => (model[list] || []).map((n: any) => n?.ObjectId)));

  const needed = idsOf(NEEDED_LISTS);
  const unused = new Set([...idsOf(PLACEHOLDER_LISTS)].filter(id => byId.has(id) && !needed.has(id)));

  // A node that stays needs all of its ancestors.
  const keepAncestors = (node: any): void => {
    const seen = new Set<number>();
    for (let n = byId.get(node.Parent); n && !seen.has(n.ObjectId); n = byId.get(n.Parent)) {
      seen.add(n.ObjectId);
      unused.delete(n.ObjectId);
    }
  };
  for (const n of nodes) if (!unused.has(n.ObjectId)) keepAncestors(n);

  // A glTF clip ends at its last key. Where only a placeholder has a key that
  // late, it stays: without it the clip would get shorter, or vanish.
  for (const sequence of model.Sequences || []) {
    const start = Number(sequence?.Interval?.[0] ?? 0);
    const end = Number(sequence?.Interval?.[1] ?? 0);
    let last = -Infinity;
    let latest: any = null;
    for (const n of nodes) if (!unused.has(n.ObjectId)) last = Math.max(last, lastKeyInSequence(n, start, end));
    for (const n of nodes) {
      if (!unused.has(n.ObjectId)) continue;
      const frame = lastKeyInSequence(n, start, end);
      if (frame > last) [last, latest] = [frame, n];
    }
    if (latest) {
      unused.delete(latest.ObjectId);
      keepAncestors(latest);
    }
  }
  return unused;
}
