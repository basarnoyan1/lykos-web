// The screening labels' state and its saved shape, put right as a project opens (store.mjs normalizeProject). Pure: no store import
// (docs/Structure_Audit_2026-11.md, step 5). lib/screen-labels.mjs re-exports these names (a shim counted in app/lint-layers.baseline.txt).
// State: `screeningLabels = { list: [{ id, name }], of: { paperId: { labelId: by } } }`.

const empty = () => ({ list: [], of: {} });
export const labelState = s => s.screeningLabels || empty();
export const labelList = s => labelState(s).list;

/** Normalised for storage (normalizeProject calls this). */
export function normalizeLabels(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return empty();
  const list = Array.isArray(v.list) ? v.list.filter(l => l && typeof l.id === 'string' && typeof l.name === 'string') : [];
  const ids = new Set(list.map(l => l.id));
  const of = {};
  for (const [pid, m] of Object.entries(v.of && typeof v.of === 'object' ? v.of : {})) {
    const keep = Object.fromEntries(Object.entries(m || {}).filter(([id]) => ids.has(id)).map(([id, by]) => [id, String(by || '')]));
    if (Object.keys(keep).length) of[pid] = keep;
  }
  return { list, of };
}
