// The qualitative coding workspace's shape (lib/qual.mjs): the workspace with every list present, a read-only view, and a saved
// workspace put right as a project opens (store.mjs normalizeProject). Pure: no store import and no lib/qes-state.mjs, so store.mjs
// joins no import cycle (docs/Structure_Audit_2026-11.md, step 5). lib/qual.mjs re-exports these names (a shim counted in
// app/lint-layers.baseline.txt).

const LISTS = ['documents', 'codes', 'codings', 'cases', 'attributes', 'memos', 'descriptive', 'analytical'];
/** The workspace, with every list present. Creates it on a state being updated. */
export function qualOf(s) {
  s.qual ||= {};
  for (const k of LISTS) if (!Array.isArray(s.qual[k])) s.qual[k] = [];
  s.qual.framework ||= { cells: {} };
  s.qual.framework.cells ||= {};
  s.qual.codebookVersion ||= 0;
  return s.qual;
}
const EMPTY = () => ({ documents: [], codes: [], codings: [], cases: [], attributes: [], memos: [], descriptive: [], analytical: [], framework: { cells: {} }, codebookVersion: 0, coder: '' });
/** Read-only view for rendering: never writes to the state. */
export const readQual = s => ({ ...EMPTY(), ...(s?.qual || {}) });

/** A saved workspace brought to the current shape; anything malformed is dropped rather than trusted. */
export function normalizeQual(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) return null;
  const out = { ...EMPTY(), ...q };
  for (const k of LISTS) out[k] = Array.isArray(q[k]) ? q[k].filter(x => x && typeof x === 'object' && x.id) : [];
  out.documents = out.documents.filter(d => typeof d.text === 'string').map(d => ({ kind: 'document', speakers: {}, caseId: null, version: 1, ...d }));
  out.codes = out.codes.filter(c => typeof c.label === 'string').map(c => ({ parent: null, description: '', ...c }));
  const docs = new Map(out.documents.map(d => [d.id, d])), codes = new Set(out.codes.map(c => c.id));
  for (const c of out.codes) if (c.parent && (!codes.has(c.parent) || c.parent === c.id)) c.parent = null;
  out.codings = out.codings.filter(x => docs.has(x.docId) && Number.isInteger(x.start) && Number.isInteger(x.end) && x.start < x.end && x.end <= docs.get(x.docId).text.length)
    .map(x => ({ coder: '', exemplar: false, weight: null, ...x, codeIds: (Array.isArray(x.codeIds) ? x.codeIds : []).filter(id => codes.has(id)) }))
    .filter(x => x.codeIds.length);
  out.cases = out.cases.map(c => ({ attributes: {}, ...c }));
  out.framework = q.framework && typeof q.framework === 'object' ? { cells: { ...(q.framework.cells || {}) } } : { cells: {} };
  out.codebookVersion = Number.isInteger(q.codebookVersion) ? q.codebookVersion : 0;
  return out;
}
