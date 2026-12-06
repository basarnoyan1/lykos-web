const arrows = { down: 'out', up: 'into' };

/**
 * Every node reachable from `id`, nearest first: `down` is what the node affects, `up` what it is built from.
 * `[{ node, depth, edge, via }]` (`via` is the node it was reached through), each node once, by its shortest path.
 */
export function reach(g, id, dir = 'down', { depth = 8 } = {}) {
  if (!g.nodes.has(id)) return [];
  const side = g[arrows[dir]], seen = new Set([id]), out = [];
  let layer = [id];
  for (let d = 1; d <= depth && layer.length; d++) {
    const next = [];
    for (const from of layer) for (const e of side.get(from) || []) {
      const to = dir === 'down' ? e.to : e.from;
      if (seen.has(to)) continue;
      seen.add(to);
      out.push({ node: g.nodes.get(to), depth: d, edge: e, via: from });
      next.push(to);
    }
    layer = next;
  }
  return out;
}
