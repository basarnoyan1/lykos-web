// Which rows of the data stand behind a result drawn from a table (the owner, 4 Dec 2026: "the tables should refer to it"): the rows the
// analysis used, and, for a result row named by a level of its grouping column (a group, a stratum, an arm), the used rows of that level.
// A result traced cell by cell (result.cells, lib/dataset-result-rows.mjs) also names each cell's rows and full values (`cell`); a result
// kept before that, or a kind not traced yet, has only its group rows, matched by label from the frozen data the analysis read.
// Used by views/dataset-result-tables.mjs; app/test/result-sources.test.mjs.
import { analysisPopulation } from './dataset-analysis.mjs';
import { cellSource } from './dataset-result-rows.mjs';

const GROUPING = ['group', 'strata', 'arm'];
const plain = v => String(v ?? '').replace(/<[^>]*>/g, '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The sources of one analysis: `data` the dataset it read (a kept entry's frozenData, else the live dataset), `kind` and `inputs` its
 * setup, `population` the kept population when there is one, `stale` whether the data changed since it was kept. Returns null when no row
 * was used, else { used: [row ids], of(label) → row ids of the group the label names, or null, cell(t, r, k) → the printed cell's source:
 * { parts: [{ row, stat, label, value }], ids, idKind, stale }, or null }. A stale result's ids are the frozen ones; a population that knows
 * its rows only by position gives none then, since a position need not name the same row any more.
 */
export function resultSources({ data, kind, inputs = {}, result = null, population = null, stale = false }) {
  let pop = population;
  if (!pop && data?.rows) { try { pop = analysisPopulation(data, kind, inputs, result); } catch { pop = null; } }
  const included = pop?.included || [];
  if (!included.length) return null;
  const used = included.map(x => String(x.rowId));
  const levels = new Map();
  for (const key of GROUPING) {
    const col = inputs[key];
    if (!col || !data?.rows) continue;
    for (const x of included) {
      const v = plain(data.rows[x.index]?.[col]);
      if (!v) continue;
      if (!levels.has(v)) levels.set(v, []);
      levels.get(v).push(String(x.rowId));
    }
  }
  const cell = (t, r, k) => {
    const src = result?.cells ? cellSource({ result, population: pop }, t, r, k) : null;
    if (!src) return null;
    return { ...src, stale: !!stale, ...(stale && (pop.idKind || 'position') === 'position' ? { ids: null } : {}) };
  };
  return { used, of: label => levels.get(plain(label)) || null, cell };
}
