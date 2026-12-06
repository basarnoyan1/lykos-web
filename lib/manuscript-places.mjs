// The manuscript's tables, figures and supplementary items: one list, read by Tables and figures ("In the manuscript") and by Submission ›
// Files, so the two pages count the same things (v1 screens check, 6 Dec 2026: Tables and figures said 3 in the manuscript, Files said 0).
// An item of the paper (a caption the folder or the package places, lib/paper-items.mjs sectionOf) is listed in its place; a saved output
// that no item draws and that states its own place (the build's map, or the label its title begins with, lib/trace-links.mjs placeOfOutput)
// joins that place, unless an item of the paper already holds its label.
import { sectionOf } from './paper-items.mjs';
import { placeOfOutput } from './trace-links.mjs';

export const PLACES = Object.freeze(['tables', 'figures', 'supplement']);

/**
 * `paper`: { items, map } (views/outputs-paper.mjs itemsOf plus the build's map). Returns { tables, figures, supplement }, each a list of
 * `{ item }` (an item of the paper) or `{ output, place }` (a saved output and the place it states), and `stated`: Map(output id → place).
 */
export function manuscriptPlaces(s, paper) {
  const out = { tables: [], figures: [], supplement: [], stated: new Map() };
  const items = paper?.items || [];
  for (const it of items) { const sec = sectionOf(it); if (PLACES.includes(sec)) out[sec].push({ item: it }); }
  const held = new Set(items.filter(it => it.label).map(it => it.label)), drawn = new Set(items.map(it => it.outputId).filter(Boolean));
  for (const o of s?.outputs || []) {
    if (drawn.has(o.id)) continue;
    const p = placeOfOutput(o, paper?.map || null);
    if (!p || held.has(p.label)) continue;
    out.stated.set(o.id, p);
    out[p.place === 'supplement' ? 'supplement' : p.kind === 'table' ? 'tables' : 'figures'].push({ output: o, place: p });
  }
  return out;
}

/** How many tables, figures and supplementary items the manuscript holds: { tables, figures, supplement }. */
export const manuscriptCounts = places => ({ tables: places.tables.length, figures: places.figures.length, supplement: places.supplement.length });
