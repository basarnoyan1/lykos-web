// The `dependencies` source of the query layer (lib/project-query.mjs): one row per dependency of the project, so the question "what depends on what" is
// filtered, grouped and counted like any other table. Loaded on first use; the project's state alone is read (files and commits are read by the
// Dependencies tab and tools/lykos-deps.mjs, which have the folder).
import { normName, parseWhere, registerSource } from './project-query.mjs';
import { dependencyIndex } from './deps-index.mjs';
import { edgeRows } from './deps-graph.mjs';
export { prepareDependencies } from './deps-index.mjs';

// The query language folds case, accents, underscores and dashes even in an ID filter.
// Use adjacency only for a unique folded ID; the general query preserves order for collisions.
function matchingEdges(index, where) {
  const { graph } = index;
  let selected = graph.edges;
  for (const filter of parseWhere(where)) {
    const col = normName(filter.col);
    if (filter.op !== '=' || (col !== 'from id' && col !== 'to id')) continue;
    if (!index.ids) {
      index.ids = new Map();
      for (const id of graph.nodes.keys()) {
        const key = normName(id);
        index.ids.set(key, index.ids.has(key) ? null : id);
      }
    }
    const id = index.ids.get(normName(filter.value));
    if (id === undefined) return [];
    if (id === null) continue;
    const adjacent = (col === 'from id' ? graph.out : graph.into).get(id) || [];
    if (adjacent.length < selected.length) selected = adjacent;
  }
  return selected;
}

registerSource('dependencies', (s, q, { simpleColumns }) => {
  const index = dependencyIndex(s);
  const rows = edgeRows(index.graph, matchingEdges(index, q.where));
  return { rows, refOf: () => null, cols: simpleColumns([
    ['from', 'From', 'text', r => r.from], ['from_kind', 'From kind', 'text', r => r.fromKind], ['to', 'To', 'text', r => r.to], ['to_kind', 'To kind', 'text', r => r.toKind],
    ['relation', 'Relation', 'text', r => r.relation], ['basis', 'Basis', 'text', r => r.how], ['confidence', 'Confidence', 'text', r => r.confidence],
    ['cells', 'Cells', 'number', r => r.cells], ['note', 'Note', 'text', r => r.note], ['from_id', 'From id', 'text', r => r.fromId], ['to_id', 'To id', 'text', r => r.toId]]) };
});

registerSource('link_issues', (s, _q, { simpleColumns }) => ({
  rows: dependencyIndex(s).graph.issues, refOf: () => null, cols: simpleColumns([
    ['subject', 'Source ID', 'text', r => r.subject], ['target', 'Target reference', 'text', r => r.target],
    ['relation', 'Relation', 'text', r => r.relation], ['reason', 'Issue', 'text', r => r.reason],
  ]),
}));
