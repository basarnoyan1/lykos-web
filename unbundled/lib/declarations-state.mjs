// What the store needs of the declarations and the author list when it reads a project (lib/declarations.mjs re-exports it): the
// author list's migration, CRediT's roles and the declarations record's normaliser. Apart, so the shell's start-up graph does not carry
// the statements, the checks and the title page (startup-graph.test.mjs, 30 Nov 2026).
// Pure: nothing here imports the store or a view.

export const isPlaceholder = a => !!a && typeof a === 'object' && a.placeholder === true;
export const authorName = a => String((typeof a === 'string' ? a : a?.name) ?? '').trim();
/** An author's affiliations: the list, or the older ";"-separated `affiliation`. */
export const affiliationsOf = a => (Array.isArray(a?.affiliations) ? a.affiliations : String(a?.affiliation || '').split(/\s*;\s*/))
  .map(x => String(x ?? '').trim()).filter(Boolean);
// The id a migrated author takes comes from the name (FNV-1a), so every normalisation of one file gives the same ids and a
// merge does not read the list as changed; an author added in the app takes a random one (newAuthorId).
const nameHash = s => { let h = 0x811c9dc5; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return h.toString(36); };
export const cleanRoles = roles => (Array.isArray(roles) ? roles : []).map(r => ({ role: creditRole(r?.role)?.id, degree: CREDIT_DEGREES.includes(r?.degree) ? r.degree : '' }))
  .filter(r => r.role).map(r => (r.degree ? r : { role: r.role }));

/**
 * The author list in its current form, and what is left of the name-keyed CRediT roles: `{ paper, contributions }`.
 * A name becomes `{ name }`; `affiliation` becomes `affiliations`; `paper.correspondingAuthor` becomes the author's
 * `corresponding` (one author at most); `declarations.contributions[name]` moves into that author's `roles`. A name no
 * author has stays in `contributions`, so the declarations still say it is not an author. Never mutates its arguments.
 */
export function normalizeAuthors(paper, declarations = null) {
  const contributions = { ...(declarations?.contributions || {}) };
  if (!paper || typeof paper !== 'object') return { paper, contributions };
  const used = new Set();
  let correspondingName = String(paper.correspondingAuthor ?? '').trim(), hasCorresponding = false;
  const authors = (Array.isArray(paper.authors) ? paper.authors : []).filter(a => typeof a === 'string' || (a && typeof a === 'object')).map((raw, i) => {
    const a = typeof raw === 'string' ? { name: raw } : { ...raw };
    if (!a.id || used.has(a.id)) { let id = `au-${nameHash(authorName(a) || `#${i}`)}`; while (used.has(id)) id += 'x'; a.id = id; }
    used.add(a.id);
    if (isPlaceholder(a)) return { id: a.id, name: a.name ?? '', placeholder: true };
    if (!Array.isArray(a.affiliations) || 'affiliation' in a) a.affiliations = [...new Set([...(Array.isArray(a.affiliations) ? a.affiliations : []), ...affiliationsOf({ affiliation: a.affiliation })])];
    a.affiliations = a.affiliations.filter(x => typeof x === 'string');
    delete a.affiliation;
    if (Array.isArray(a.degrees)) a.degrees = a.degrees.join(', ');
    const legacy = contributions[authorName(a)];
    a.roles = cleanRoles(Array.isArray(a.roles) && a.roles.length ? a.roles : legacy);
    if (legacy && authorName(a)) delete contributions[authorName(a)];
    if (a.corresponding && !hasCorresponding) hasCorresponding = true; else delete a.corresponding;
    if (!a.senior) delete a.senior;
    return a;
  });
  if (!hasCorresponding && correspondingName) {
    const c = authors.find(a => !a.placeholder && authorName(a) === correspondingName);
    if (c) { c.corresponding = true; correspondingName = ''; }
  }
  const next = { ...paper, authors };
  if (correspondingName && !hasCorresponding) next.correspondingAuthor = correspondingName; else delete next.correspondingAuthor;
  return { paper: next, contributions };
}

// ---- CRediT ------------------------------------------------------------------
// The Contributor Roles Taxonomy (NISO Z39.104-2022), in its own order and with
// its own names; the dash in the two writing roles is an en dash.
export const CREDIT_ROLES = [
  { id: 'conceptualization', name: 'Conceptualization' },
  { id: 'data-curation', name: 'Data curation' },
  { id: 'formal-analysis', name: 'Formal analysis' },
  { id: 'funding-acquisition', name: 'Funding acquisition' },
  { id: 'investigation', name: 'Investigation' },
  { id: 'methodology', name: 'Methodology' },
  { id: 'project-administration', name: 'Project administration' },
  { id: 'resources', name: 'Resources' },
  { id: 'software', name: 'Software' },
  { id: 'supervision', name: 'Supervision' },
  { id: 'validation', name: 'Validation' },
  { id: 'visualization', name: 'Visualization' },
  { id: 'writing-original-draft', name: 'Writing – original draft' },
  { id: 'writing-review-editing', name: 'Writing – review & editing' },
];
export const CREDIT_DEGREES = ['lead', 'equal', 'supporting'];

const fold = s => String(s || '').toLowerCase().replace(/[‐-―-]/g, ' ').replace(/&/g, 'and').replace(/\s+/g, ' ').trim();
/** A CRediT role by id or by name (any dash, "&" or "and"); null for anything else. */
export function creditRole(role) {
  const f = fold(role);
  return CREDIT_ROLES.find(r => r.id === role || fold(r.name) === f || fold(r.id) === f) || null;
}

// ---- the record ----------------------------------------------------------------

/** An empty declarations record; the registration is the paper's. */
export function blankDeclarations(paper = {}) {
  return {
    contributions: {}, icmje: {}, conflicts: [], funding: [], noFunding: false,
    ethics: { committee: '', reference: '', date: '', waiver: false, text: '' },
    consent: { type: '', text: '' },
    dataAvailability: { choice: '', repository: '', doi: '', conditions: '', text: '' },
    aiUse: '', acknowledgements: '',
    trialRegistration: String(paper?.registration || ''),
  };
}

/** A stored record with every field present; the registration is always read from the paper when one is given. */
export function normalizeDeclarations(decl = {}, paper) {
  const b = blankDeclarations(paper);
  const d = decl || {};
  return {
    ...b, ...d,
    contributions: { ...(d.contributions || {}) },
    icmje: { ...(d.icmje || {}) },
    conflicts: [...(d.conflicts || [])],
    funding: [...(d.funding || [])],
    noFunding: !!d.noFunding,
    ethics: { ...b.ethics, ...(d.ethics || {}) },
    consent: { ...b.consent, ...(d.consent || {}) },
    dataAvailability: { ...b.dataAvailability, ...(d.dataAvailability || {}) },
    trialRegistration: paper ? String(paper.registration || '') : String(d.trialRegistration || ''),
  };
}
