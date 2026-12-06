// Which table Extraction opens first: the one that holds the project's values when the default table holds none.
// Its own module: only the Extraction page needs it, and the start-up graph has a size budget.
import { store$get as get } from "../boot.mjs";
import { columnsOf, templateById } from './templates.mjs';
import { filterPapers } from './paper-search.mjs';
import { lib_cells$cellsOf as cellsOf } from "../boot.mjs";

/** How many values a table holds. */
export function valuesIn(id, s = get()) {
  const cols = new Set(columnsOf(id, s).map(c => c.id));
  let n = 0;
  for (const r of cellsOf(s)) if (!r.outcome && cols.has(r.column)) n++;
  return n;
}
/**
 * The table to open first: an imported study table (an evidence table) is the project's study data, the one holding most values when there
 * are several (owner, 2026-10-24); else the default table, unless it holds no values and another table holds some.
 */
export function tableWithData(s = get()) {
  const templates = s.templates || [];
  if (!templates.length) return 'default';
  const imported = templates.filter(t => t?.source?.file && t.columns?.length);
  if (imported.length === 1) return imported[0].id;
  if (!imported.length && valuesIn('default', s)) return 'default';
  const candidates = imported.length ? imported : templates;
  let selected = 'default', most = imported.length ? -1 : 0;
  for (const table of candidates) {
    const count = valuesIn(table.id, s);
    if (count > most) { selected = table.id; most = count; }
  }
  return selected;
}

/**
 * The table Extraction shows, given the one it showed (`id`): that one while it exists, else the one holding most values (an evidence update
 * replaced it, it was removed elsewhere, none was chosen). On a project's first visit (`fresh`) the built-in table gives way to the table that
 * holds the data when it holds none itself.
 */
export function tableToShow(id, s = get(), { fresh = false } = {}) {
  if (!id || !templateById(id, s) || (fresh && id === 'default')) return tableWithData(s);
  return id;
}

/** The filter box: a study matches when every term is in its record (label, title, authors, year, DOI) or in what its cells hold. `hayOf(paper)` is that cell text. */
export function findStudies(papers, query, hayOf) {
  return filterPapers(papers, query, hayOf);
}
