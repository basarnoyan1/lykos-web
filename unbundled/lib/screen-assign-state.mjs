// The screening assignments' saved shape, put right as a project opens (store.mjs normalizeProject). Pure: no store import
// (docs/Structure_Audit_2026-11.md, step 5).

/** Normalised for storage (normalizeProject calls this). */
export function normalizeAssignments(v) {
  if (!Array.isArray(v)) return [];
  return v.filter(b => b && typeof b.id === 'string' && Array.isArray(b.ids) && Array.isArray(b.reviewers))
    .map(b => ({ ...b, stage: b.stage === 'ft' ? 'ft' : 'ta', ids: b.ids.map(String), reviewers: b.reviewers.map(r => String(r).trim()).filter(Boolean), history: Array.isArray(b.history) ? b.history : [] }));
}
