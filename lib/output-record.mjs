// Reading a saved output or its pending sidecar needs only the stored record.
import { stable } from './versions.mjs';

export const SIDECAR = '.lykos/mcp-outputs.json';

/** Identity of a spec for versioning: its id aside, key order ignored. */
export const specKey = spec => { const { id, ...rest } = spec || {}; return stable(rest); };

/** The current spec of a saved output. */
export function versionSpec(entry, version) {
  const spec = version?.spec, id = entry?.datasetBindings?.[version?.n];
  return id && spec?.query?.from === 'dataset' ? { ...spec, query: { ...spec.query, dataset: id } } : spec || null;
}
export const currentSpec = entry => versionSpec(entry, entry?.versions?.at(-1));

export const outputById = (s, id) => (s.outputs || []).find(o => o.id === id) || null;

/** A saved output's title: its spec's, the entry's, else its id as a sentence ("etable-x-y" → "Etable x y"); never the bare id. */
export function outputTitle(entry) {
  let spec = null;
  try { spec = currentSpec(entry); } catch { /* an entry without versions */ }
  const title = String(spec?.title || entry?.title || '').trim();
  if (title) return title;
  const words = String(entry?.id || '').replace(/([a-z])([A-Z])/g, '$1 $2').split(/[-_.:\s]+/).filter(Boolean)
    .map(w => (/[A-Z0-9]/.test(w.slice(1)) ? w : w.toLowerCase()));
  return words.length ? (words[0][0].toUpperCase() + words[0].slice(1) + ' ' + words.slice(1).join(' ')).trim() : 'Untitled output';
}
/** The recipe uses printed labels only for a selected output, a join or the Used in study filter. */
export function recipePlaces(code, placements) {
  const p = new URLSearchParams(code), names = p.getAll('sf.out'), data = p.get('data'), join = p.get('join');
  return Object.fromEntries(placements.filter(([id, label]) => label && (names.includes(label) || data === 'out:' + id || join === id)));
}
/** Earlier recipes did not record printed labels. Recover them from the registered manuscript's output map when available. */
export function withRecipePlaces(spec, map) {
  if (!map || spec?.query?.from !== 'figure-recipe') return spec;
  const places = recipePlaces(spec.query.code, Object.entries(map).map(([id, o]) => [id, o?.place]));
  return Object.keys(places).length ? { ...spec, query: { ...spec.query, places: { ...places, ...spec.query.places } } } : spec;
}
/** Saved Make a figure entries project into the native catalogue without duplicating their settings in the project. */
export function savedOutputEntries(s) {
  const outputs = s.outputs || [], ids = new Set(outputs.map(o => o.id));
  const recipes = (s.figureRecipes || []).filter(r => r.id && r.code && !r.composition && !ids.has(r.id));
  return [...outputs, ...recipes.map(r => {
    const kind = r.file === 'table' ? 'table' : 'chart', type = new URLSearchParams(r.code).get('kind');
    const spec = { id: r.id, title: r.title || r.label || r.id, kind,
      query: { from: 'figure-recipe', code: r.code, ...(r.places ? { places: r.places } : {}) }, ...(kind === 'chart' ? { chart: { type } } : {}) };
    return { id: r.id, versions: [{ n: 1, at: r.at, spec }] };
  })];
}
