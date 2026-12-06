// What a table row was made from (plan §2, "A row in Details", 30 Nov 2026): a row built from what the articles report (a study, a pool,
// a count, a subgroup) opens the Details pane with the studies it reads, each with the values the row used, the proof of each value (its
// quote and page: the proof checker's premises where it has proved the value, else the evidence Extraction saved) and a press to the record
// or to the page in the PDF. Loaded on the first press, off the start-up
// graph; values are read only for the page of studies shown and a study's proofs only when it is opened.
//
// What the row used comes from what is known exactly, in this order: the cells the row read (`keys`, a change row's source_keys), the
// columns it reads (`columns`), else the columns the dependency graph says its output reads (`node`, lib/deps-graph.mjs `read-by` and
// `computed-from` edges, built in slices on the first press: lib/deps-index.mjs). A study the row reads but no value of names is listed
// with "No extracted value read". A row of the change syntheses (`from` changes, effects or syntheses) reads the cells of its trials' change
// rows (lib/change-rows.mjs source_keys): those are listed, made once per set of inputs.
import { store$get as get, store$withSections as withSections } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";
import { studyCells } from './record-index.mjs';
import { lib_cells$addressOf as addressOf, lib_cells$valueOf as valueOf, lib_cells$heldProofOf as heldProofOf } from "../boot.mjs";
import { studyValues, studyRob } from './study-evidence-rows.mjs';
import { lib_evidence$migrateValue as migrateValue, lib_evidence$evidenceLabel as evidenceLabel } from "../boot.mjs";
import { lib_arms$splitCellId as splitCellId } from "../boot.mjs";
import { lib_outcome_ids$splitEntry as splitEntry } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { cachedDependencies, prepareDependencies, dependencyIndex } from './deps-index.mjs';
import { isLive } from './record-index.mjs';
import { reach } from './deps-graph.mjs';
import { openStudy } from './study-navigation.mjs';
import { proofState, valueKey, primaryProofPages } from './proof-state.mjs';
import { reconcile } from './proof/reconcile.mjs';
import { changeInputsKnown, changeInputs } from './change-records.mjs';
import { changeInputsInParts } from './change-run.mjs';
import { synthesisValueKeys } from './verification-lists.mjs';
import { lib_cells$checkAt as checkAt, lib_cells$cellAt as cellAt, lib_cells$columnsOf as columnsOf, lib_cells$patientReport as patientReport, lib_cells$patientEvidence as patientEvidence, lib_cells$proofsLoaded as proofsLoaded, lib_cells$loadProofs as loadProofs, lib_cells$PATIENT_META as PATIENT_META } from "../boot.mjs";
import { lib_patient_derived$isDerivedColumn as isDerivedColumn, lib_patient_derived$derivedInputs as derivedInputs } from "../boot.mjs";
import { lib_patient_cases$casesOf as casesOf } from "../boot.mjs";

// an address the project does not hold, parsed as a writer would (null when it names no cell)
const parsed = (s, key) => { try { return cellAt(s, key, { create: true }); } catch { return null; } };

export const PAGE = 10;           // studies a page of the pane lists
export const QUOTE_MAX = 280;     // a proof's quote is cut at this many characters; the PDF holds the rest
export const VALUES_STEP = 12;    // values a study shows, and how many more each Show more adds (a trial's change rows read about 50 cells)

/** The column ids the graph says `node` is read or computed from; null while the graph is not built (it is then started). */
export function columnsOfNode(s, node, { onReady = null } = {}) {
  if (!node) return new Set();
  // the open project's graph is built in slices and the pane drawn again; any other state (a test's, a clone's) is read at once
  const g = (cachedDependencies(s) || (isLive(s) ? null : dependencyIndex(s)))?.graph;
  if (!g) { prepareDependencies(s).then(() => cachedDependencies(s) && onReady?.(), () => {}); return null; }
  if (!g.nodes.has(node)) return new Set();
  return new Set(reach(g, node, 'up').filter(h => h.node.kind === 'column').map(h => h.node.id.slice('column:'.length)));
}

/** The sources whose rows are the change synthesis's (lib/project-query.mjs): their studies' values are the cells of their change rows. */
export const CHANGE_SOURCES = new Set(['changes', 'effects', 'syntheses']);
/** The sources whose rows are risk-of-bias judgements: a study's values are its judgements. */
export const ROB_SOURCES = new Set(['assessments', 'appraisal']);
const changeKeyMaps = new WeakMap();
/** Study id → the cells its change rows read (source_keys); null while the inputs are made in parts (then `onReady`). */
export function changeKeys(s, { onReady = null } = {}) {
  let inputs = changeInputsKnown(s);
  if (!inputs) {
    if (!s?.synthesis?.change) return new Map();
    if (isLive(s)) { changeInputsInParts(s).then(x => x && onReady?.(), () => {}); return null; }
    inputs = changeInputs(s);
  }
  const arms = inputs?.rows?.arms || [];
  let m = changeKeyMaps.get(arms);
  if (!m) {
    m = new Map();
    for (const r of arms) { if (!r.paper_id) continue; let k = m.get(r.paper_id); if (!k) m.set(r.paper_id, k = new Set()); for (const key of r.source_keys || []) k.add(key); }
    changeKeyMaps.set(arms, m);
  }
  return m;
}

const poolKeyMaps = new WeakMap();
/**
 * Study id → the values it brings to the change syntheses (lib/verification-lists.mjs synthesisValueKeys, the verification lists' own
 * definition: the cells of every pool's rows, the SAE cells, the study-level cells the models read); null while the inputs are made.
 */
export function poolKeys(s, { onReady = null } = {}) {
  const inputs = changeInputsKnown(s);
  if (!inputs && s?.synthesis?.change && isLive(s)) { changeInputsInParts(s).then(x => x && onReady?.(), () => {}); return null; }
  if (!s?.synthesis?.change) return new Map();
  const at = inputs || s;
  let m = poolKeyMaps.get(at);
  if (!m) {
    m = new Map();
    const { keys, table } = synthesisValueKeys(s);
    for (const k of keys) { const id = (cellAt(s, k) || parsed(s, k))?.study ?? ''; let set = m.get(id); if (!set) m.set(id, set = new Set()); set.add(k); }
    poolKeyMaps.set(at, m);
  }
  return m;
}

/**
 * A value's proofs: [{ quote, at, loc }] with the checker's status (`status`, its words) when it has one. The checker's premises that name a
 * page come first (lib/proof-state.mjs, the state `lykos verify proof` writes), then the evidence Extraction saved. A premise's page opens the
 * PDF only when it is one of `pages` (primaryProofPages: the checker read that very PDF, its hash and lock agree); otherwise it is named.
 */
export function proofsOf(proof, s, pid, v, pages = null) {
  const field = v.key.slice(pid.length + 1), text = String(v.value?.reported_value ?? v.text ?? '');
  const entry = proof?.studies?.[pid]?.values?.[valueKey(field)];
  const status = entry ? reconcile(entry, checkAt(s, v.key) ?? undefined, text) : null;
  const out = [], seen = new Set();
  // a premise's page is in the source it names: a linked report's page is named, never opened
  const study = proof?.studies?.[pid], sources = study?.sources || [], main = sources.find(x => x.kind === 'main')?.name;
  if (status && ['proven', 'interpretation', 'axiom'].includes(status.key)) for (const c of entry.proof || []) for (const p of c.ok ? c.premises || [] : []) {
    if (!Number.isSafeInteger(p.page) || p.page < 1) continue;
    const quote = p.text || '', id = `${p.source || ''}|${p.page}|${quote || c.claim?.text || ''}`;
    if (seen.has(id)) continue;
    seen.add(id);
    // a premise with no source is on a page of the main report (lib/proof/text-index.mjs sourceName); `pages` says which pages open, and in
    // which record's PDF (lib/proof-state.mjs primaryProofPages: the main report's, or a linked report's own)
    const named = p.source && p.source !== main ? p.source : '', hit = pages?.get?.(`${named}|${p.page}`);
    out.push({ quote, claim: quote ? '' : c.claim?.text || '', at: `p. ${p.page}${named ? `, ${named}` : ''}`, loc: hit ? { page: p.page, rects: [], ...(hit.paperId !== pid ? { paperId: hit.paperId } : {}) } : null });
  }
  for (const e of v.value?.evidence || []) {
    if (e.kind === 'text' && [...seen].some(x => x.endsWith(`|${e.page}|${e.quote}`))) continue;
    out.push({ quote: e.quote || '', at: evidenceLabel(e), loc: locatorOf(e) });
  }
  return { status: status && status.key !== 'none' ? status.label : '', proofs: out };
}

/** Whether a value's field (its key after the record id) is one of `columns`: as written, its column without arm or outcome entry, or
 *  without its table's prefix. */
export function fieldIn(field, columns) {
  if (!columns?.size) return false;
  if (columns.has(field)) return true;
  const base = splitEntry(splitCellId(field).columnId).column;
  if (columns.has(base)) return true;
  const dot = base.indexOf('.');
  return dot > 0 && columns.has(base.slice(dot + 1));
}

/**
 * The values a row used of one study: [{ key, label, text, value }], in the order the study's panel lists them. `keys` (a Set of cell
 * keys) wins over `columns` (a Set of column ids).
 */
export function usedValues(s, pid, { keys = null, columns = null } = {}) {
  const p = (s.papers || []).find(x => x.id === pid);
  if (!p) return [];
  const byKey = new Map(studyCells(s, pid).map(r => [addressOf(r), r]));
  const rows = studyValues(s, p).flatMap(g => g.rows);
  const pick = keys?.size ? r => keys.has(r.key) : columns?.size ? r => fieldIn(r.field, columns) : () => false;
  return rows.filter(pick).map(r => ({ ...r, value: shownValue(s, byKey.get(r.key)) }));
}

// what a row's sources show of a cell: its reported value and its evidence (an older entry's source_locator read as one quote, migrateValue),
// read without loadProofs as the pane draws synchronously (heldProofOf)
function shownValue(s, r) {
  if (!r) return undefined;
  const v = valueOf(s, r), m = migrateValue({ reported_value: v.reported, ...heldProofOf(s, r, ['evidence', 'source_locator']) });
  return { reported_value: m.reported_value, evidence: m.evidence };
}

/** Where a proof opens: the page of a text or figure quote, the place in a saved web page; an abstract or a file opens the record. */
export function locatorOf(e) {
  if (e?.kind === 'website') return e;
  if ((e?.kind === 'text' || e?.kind === 'image') && e.page != null) return { page: e.page, rects: e.rects || [], kind: e.kind, region: e.region || null };
  return null;
}
const cut = t => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > QUOTE_MAX ? `${x.slice(0, QUOTE_MAX - 1)}…` : x; };

/** One study's values and their proofs, as markup: the body of its disclosure. */
// what a study with no value listed says, by the row's source: a screening row is the record itself; a dataset's row its own cells
const NONE = { screening: '', records: '', dataset: 'Read from a dataset, not from extracted values', assessments: 'Not appraised', appraisal: 'Not appraised' };
export function studyBody(s, pid, used, n, proof = null, upto = VALUES_STEP, from = '', pagesOf = () => null) {
  const p = (s.papers || []).find(x => x.id === pid);
  const pdf = Boolean(p?.pdf || p?.pdfRel || p?.pdfRetrieval?.status === 'preview');
  const opens = uiBar({ kind: 'tools', label: `${p?.label || 'Study'} actions`, id: `rs-${n}-acts`, actions: [
    { id: `rs-${n}-record`, label: 'Open record', role: 'quiet', attrs: { 'data-rs-open': pid } },
    ...(pdf ? [{ id: `rs-${n}-pdf`, label: 'Open PDF', role: 'quiet', attrs: { 'data-rs-open': pid, 'data-rs-pdf': '' } }] : [])] });
  if (!used.length) return `${NONE[from] === '' ? '' : `<p class="meta">${esc(NONE[from] || 'No extracted value read')}</p>`}${opens}`;
  const proofs = (v, i) => {
    if (v.judgement) return '';
    const { status, proofs: list } = (v.proofs ||= proofsOf(proof, s, pid, v, pagesOf(v)));
    const head = status ? `<p class="meta rs-proof rs-status">${esc(status)}</p>` : '';
    if (!list.length) return head || '<p class="meta rs-proof">No proof saved</p>';
    return head + list.map((e, j) => {
      const quote = cut(e.quote);
      const where = e.at ? (e.loc ? uiLink({ id: `rs-${n}-${i}-${j}`, label: e.at, title: 'Open the PDF at this place', attrs: { 'data-rs-open': pid, 'data-rs-ev': `${i}:${j}` } }) : esc(e.at)) : '';
      const said = quote ? `<q>${esc(quote)}</q>` : e.claim ? esc(e.claim) : '';
      return `<p class="meta rs-proof">${said}${said && where ? ', ' : ''}${where}</p>`;
    }).join('');
  };
  const rest = used.length - upto;
  const more = rest > 0 ? `<p class="meta">${uiLink({ id: `rs-${n}-more`, icon: 'chevron-down', label: `Show ${Math.min(rest, VALUES_STEP)} more of ${rest}`, attrs: { 'data-rs-more': pid } })}</p>` : '';
  // the study's actions first, as its details pane has them, then the values the row used
  return `${opens}<dl class="props rs-values">${used.slice(0, upto).map((v, i) => `<dt title="${esc(v.label)}">${esc(v.label)}</dt><dd>${esc(v.text || 'Not recorded')}${proofs(v, i)}</dd>`).join('')}</dl>${more}`;
}

// ---- a patient row (a table of the patient data: one row per patient) ----
// Başar, 5 Dec 2026, on the RT table's Details: "details pane is weird here". A patient table's row read the study's extracted values,
// which a patient table does not use, and said "No extracted value read". Its source names its patient (lib/project-query.mjs, `patients`
// keysOf: "patient:<row id>"), and the pane lists that patient's stored values the table reads, each with its quote and page.
export const PATIENT_MARK = 'patient:';
/** The patient row ids a row's keys name (a confirmed case's id stands for its reports). */
export const patientIdsOfKeys = keys => (keys || []).filter(k => typeof k === 'string' && k.startsWith(PATIENT_MARK)).map(k => k.slice(PATIENT_MARK.length));
const norm = t => String(t ?? '').trim().toLowerCase();
/**
 * The stored patient columns a query's `select` reads, in its order: a column named by id or by name; a derived (display) column by the
 * stored columns its recipe reads (lib/patient-derived.mjs derivedInputs); a row's name, year and case number left out (cells.mjs PATIENT_META).
 */
export function patientColumnsRead(s, select = []) {
  const cols = columnsOf(s, 'patients'), byId = new Map(cols.map(c => [c.id, c])), byName = new Map(cols.map(c => [norm(c.name || c.id), c]));
  const ids = [], add = id => { if (!PATIENT_META.has(id) && !ids.includes(id)) ids.push(id); };
  for (const x of [select].flat()) {
    const name = typeof x === 'string' ? x : x?.col, c = byId.get(name) || byName.get(norm(name));
    if (!c) continue;
    if (isDerivedColumn(c)) derivedInputs(c, cols).forEach(add); else add(c.id);
  }
  return ids.map(id => byId.get(id)).filter(Boolean);
}
/** The report rows of a patient id: the row itself, or a confirmed case's reports. */
export function patientRowsOfId(s, id) {
  const p = patientReport(s, id);
  if (p) return [p];
  return (casesOf(s).find(c => c.id === String(id))?.members || []).map(m => patientReport(s, m.id) || m).filter(Boolean);
}
// a cell's quotes, as stored ([{ quote, page, doc_id }]; an older cell may hold one piece or a string): each quote once
function patientQuotes(s, p, column) {
  let ev; try { ev = patientEvidence(s, p.id, column); } catch { return { list: [], decided: false, unread: true }; }
  const items = [ev].flat().filter(e => e && typeof e === 'object'), seen = new Set(), list = [];
  for (const e of items) {
    const quote = String(e.quote ?? '').trim(), page = Number(e.page) || 0;
    if (!quote || seen.has(`${quote}|${page}`)) continue;
    seen.add(`${quote}|${page}`); list.push({ quote, page, doc: e.doc_id || p.study_id });
  }
  return { list, decided: items.some(e => e.decision === 'not-in-paper'), unread: false };
}
/** A patient's values the table reads, with their quotes: [{ label, text, quotes }]; an empty cell only when a decision says it is not in the paper. */
export function patientValues(s, p, cols) {
  const out = [];
  for (const c of cols) {
    const v = p[c.id], filled = v != null && String(v).trim() !== '', q = patientQuotes(s, p, c.id);
    if (!filled && !q.decided) continue;
    out.push({ key: c.id, label: c.name || c.id, text: filled ? String(v) : 'Not reported', quotes: q.list });
  }
  return out;
}
function patientBody(s, p, values, n, upto, pq, actions, between = '') {
  const rows = values.slice(0, upto).map((v, i) => {
    const quotes = v.quotes.map((e, j) => {
      pq.set(`${n}:${i}:${j}`, e);
      const where = e.page ? uiLink({ id: `rs-${n}-${i}-${j}`, label: `p. ${e.page}`, title: 'Open the PDF at this quote', attrs: { 'data-rs-open': e.doc, 'data-rs-pq': `${n}:${i}:${j}` } }) : '';
      return `<p class="meta rs-proof"><q>${esc(cut(e.quote))}</q>${where ? `, ${where}` : ''}</p>`;
    }).join('');
    return `<dt title="${esc(v.label)}">${esc(v.label)}</dt><dd>${esc(v.text)}${quotes}</dd>`;
  }).join('');
  const rest = values.length - upto;
  const more = rest > 0 ? `<p class="meta">${uiLink({ id: `rs-${n}-more`, icon: 'chevron-down', label: `Show ${Math.min(rest, VALUES_STEP)} more of ${rest}`, attrs: { 'data-rs-more': p.id } })}</p>` : '';
  // the patient's actions first (Open PDF at the top, as a study's details have it), its values under them
  return `${actions}${between}${values.length ? `<dl class="props rs-values">${rows}</dl>` : '<p class="meta">No value of the table recorded</p>'}${more}`;
}
// the row's cells that carry a footnote mark (views/outputs.mjs): the column, the cell as the table shows it, and under it each mark with the
// table notes' own words for it (lib/table-footnotes.mjs)
const footnotesHtml = cells => (cells?.length ? `<dl class="props rs-values rs-footnotes">${cells.map(c => `<dt title="${esc(c.label)}">${esc(c.label)}</dt><dd>${esc(c.text)}${(c.notes || []).map(n => `<p class="meta rs-proof">${esc(n.mark)} ${esc(n.text)}</p>`).join('')}</dd>`).join('')}</dl>` : '');
function patientSection(peek, ctx, { redraw, close, s }) {
  const papers = new Map((s.papers || []).map(p => [p.id, p]));
  const rows = [...new Set(peek.patients)].flatMap(id => patientRowsOfId(s, id));
  const cols = patientColumnsRead(s, peek.select || []);
  // the quotes are in the proof store (section cellProofs), read once for the studies shown; the pane is drawn again when they are
  const studies = [...new Set(rows.map(p => p.study_id))], unread = studies.filter(st => !proofsLoaded(s, st));
  if (unread.length && isLive(s) && !peek.reading) {
    peek.reading = true;
    withSections(['cellProofs'], async () => { for (const st of unread) await loadProofs(get(), st); })
      .then(() => { peek.reading = false; redraw(); }, () => { peek.reading = false; });
  }
  const pq = new Map(), one = rows.length === 1;
  const values = new Map(rows.map(p => [p.id, patientValues(s, p, cols)]));
  const bar = (p, n) => {
    const paper = papers.get(p.study_id), pdf = Boolean(paper?.pdf || paper?.pdfRel || paper?.pdfRetrieval?.status === 'preview');
    return uiBar({ kind: 'tools', label: `${p.label || 'Patient'} actions`, id: `rs-${n}-acts`, actions: [
      ...(pdf ? [{ id: `rs-${n}-pdf`, label: 'Open PDF', role: 'secondary', attrs: { 'data-rs-open': p.study_id, 'data-rs-pdf': '' } }] : []),
      ...(paper ? [{ id: `rs-${n}-record`, label: 'Open study', role: 'quiet', attrs: { 'data-rs-open': p.study_id } }] : []),
      ...(close && one ? [{ id: 'rs-close', label: 'Close row', icon: 'close', role: 'quiet', attrs: { 'data-rs-close': '', title: 'Escape' } }] : [])] });
  };
  const body = (p, n, between = '') => patientBody(s, p, values.get(p.id), n, peek.more?.get?.(p.id) || VALUES_STEP * 2, pq, bar(p, n), between);
  const closeBar = close ? uiBar({ kind: 'tools', label: 'Row actions', id: 'rs-row-acts', actions: [{ id: 'rs-close', label: 'Close row', icon: 'close', role: 'quiet', attrs: { 'data-rs-close': '', title: 'Escape' } }] }) : '';
  const html = (one ? body(rows[0], 0, footnotesHtml(peek.footnotes)) : closeBar + footnotesHtml(peek.footnotes))
    + (one ? ''
    : rows.map((p, n) => disclosure({ id: `rs-patient-${n}`, title: p.label || p.id, count: values.get(p.id).length || '',
      meta: papers.get(p.study_id)?.label && !String(p.label || '').startsWith(papers.get(p.study_id).label) ? papers.get(p.study_id).label : '',
      body: body(p, n), open: !!peek.opened?.has(p.id), className: 'rs-study', attrs: { 'data-rs-study': p.id } })).join(''));
  const lead = rows[0], paper = lead && papers.get(lead.study_id);
  return {
    title: peek.label || lead?.label || 'Row',
    meta: one ? (paper && paper.label !== peek.label && paper.label !== lead.label ? paper.label : '') : plural(rows.length, 'patient'),
    html: rows.length ? html : `${footnotesHtml(peek.footnotes)}<p class="meta">No patient of this project</p>`,
    wire: el => {
      if (!el) return;
      el.querySelectorAll('details[data-rs-study]').forEach(d => d.addEventListener('toggle', () => { peek.opened ||= new Set(); peek.opened[d.open ? 'add' : 'delete'](d.dataset.rsStudy); }));
      el.addEventListener('click', e => {
        if (close && e.target.closest?.('[data-rs-close]')) { e.preventDefault(); return close(); }
        const more = e.target.closest?.('[data-rs-more]');
        if (more && el.contains(more)) { e.preventDefault(); const id = more.dataset.rsMore; peek.more ||= new Map(); peek.more.set(id, (peek.more.get(id) || VALUES_STEP * 2) + VALUES_STEP); return redraw(); }
        const b = e.target.closest?.('[data-rs-open]');
        if (!b || !el.contains(b)) return;
        e.preventDefault();
        const id = b.dataset.rsOpen, at = b.dataset.rsPq && pq.get(b.dataset.rsPq);
        if (at) return openStudy(ctx, at.doc, { page: at.page, quote: at.quote, kind: 'text', rects: [] });
        if (b.hasAttribute('data-rs-pdf')) return ctx.openDocument ? ctx.openDocument(id) : openStudy(ctx, id);
        openStudy(ctx, id);
      });
    },
  };
}

/**
 * The Details section of a row: `peek` is { label, ids, keys?, columns?, node?, from?, notes?, page, size? }. `keys` is a Map of study id →
 * Set of cell keys (the exact cells), `columns` the column ids read, `node` a dependency-graph node ("output:<id>"), `from` the query's
 * source (a change synthesis's or risk-of-bias rows), `notes` a Map of study id → the row's own words for it, shown beside its name. The
 * pane keeps its page, the studies opened and how many values each shows on `peek`. `redraw()` draws the pane again (a page turned, the
 * graph or the checker's proofs ready); `close` adds Close row, as Escape does.
 */
export function rowSourcesSection(peek, ctx, { redraw = () => ctx.refreshDetails?.(), close = null, s = get() } = {}) {
  if (peek.patients?.length) return patientSection(peek, ctx, { redraw, close, s });
  const papers = new Map((s.papers || []).map(p => [p.id, p]));
  const ids = [...new Set(peek.ids || [])].filter(id => papers.has(id));
  const size = peek.size || PAGE, shown = pageOf(ids, peek.page || 1, size);
  // the change synthesis's rows read their trials' change cells; any other row the columns it or its output reads
  const fromChange = peek.keys instanceof Map || !CHANGE_SOURCES.has(peek.from) ? null : peek.from === 'changes' ? changeKeys(s, { onReady: redraw }) : poolKeys(s, { onReady: redraw });
  const keyMap = peek.keys instanceof Map ? peek.keys : fromChange;
  const keysOf = id => keyMap?.get?.(id) || null;
  const columns = peek.columns ? new Set(peek.columns) : peek.node && !keyMap && !CHANGE_SOURCES.has(peek.from) ? columnsOfNode(s, peek.node, { onReady: redraw }) : new Set();
  const reading = columns === null || (CHANGE_SOURCES.has(peek.from) && fromChange === null && !(peek.keys instanceof Map));
  // the checker's proofs, read once per change of its file (the open project's folder); the pane is drawn again when they arrive
  const proof = isLive(s) ? proofState(() => redraw()) : null;
  // a risk-of-bias row used the study's judgements: each domain's level, as the study's panel lists them
  const robOf = id => { const r = papers.get(id) && studyRob(s, papers.get(id)); return r ? [...(r.overall ? [{ key: `rob:${id}:overall`, label: 'Overall', text: r.overall, judgement: true }] : []), ...r.rows.filter(d => d.level).map(d => ({ key: `rob:${id}:${d.id}`, label: d.label, text: d.level, judgement: true }))] : []; };
  const used = new Map(shown.items.map(id => [id, ROB_SOURCES.has(peek.from) ? robOf(id) : reading && !keysOf(id) ? null : usedValues(s, id, { keys: keysOf(id), columns })]));
  const label = id => papers.get(id)?.label || papers.get(id)?.title || id;
  const one = shown.items.length === 1;
  // the pages the checker may open, asked of primaryProofPages for each value an opened study shows (async; the pane is drawn again)
  const pagesOf = v => peek.pages?.get(v.key) || null;
  const later = () => { if (peek.drawing) return; peek.drawing = true; setTimeout(() => { peek.drawing = false; redraw(); }, 0); };
  const askPages = (id, u) => {
    if (!proof || !isLive(s)) return;
    peek.pages ||= new Map();
    for (const v of u.slice(0, peek.more?.get?.(id) || VALUES_STEP)) {
      if (v.judgement || peek.pages.has(v.key)) continue;
      peek.pages.set(v.key, null);
      primaryProofPages(proof, papers.get(id), v.key.slice(id.length + 1), String(v.value?.reported_value ?? v.text ?? ''), undefined, { papers: s.papers })
        .then(list => { peek.pages.set(v.key, new Map((list || []).map(x => [`${x.source}|${x.page}`, x]))); if (list?.length) later(); }, () => {});
    }
  };
  const blocks = shown.items.map((id, n) => {
    const u = used.get(id);
    if (u && (one || peek.opened?.has(id))) askPages(id, u);
    return disclosure({ id: 'rs-study-' + encodeURIComponent(id), title: label(id), count: u?.length || '', meta: peek.notes?.get?.(id) || (papers.get(id)?.year && !String(label(id)).includes(String(papers.get(id).year)) ? String(papers.get(id).year) : ''),
      body: u ? studyBody(s, id, u, n, proof, peek.more?.get?.(id) || VALUES_STEP, peek.from || '', pagesOf) : '<p class="meta">Finding the values the row used…</p>', open: one || !!peek.opened?.has(id), className: 'rs-study', attrs: { 'data-rs-study': id } });
  }).join('');
  // Close row first, where the pane begins (it was a line of plain text under the studies)
  const html = `${close ? uiBar({ kind: 'tools', label: 'Row actions', id: 'rs-row-acts', actions: [{ id: 'rs-close', label: 'Close row', icon: 'close', role: 'quiet', attrs: { 'data-rs-close': '', title: 'Escape' } }] }) : ''}${footnotesHtml(peek.footnotes)}${ids.length ? blocks : '<p class="meta">No study of this project</p>'}${pager({ id: 'rs-pages', page: shown.page, pages: shown.pages, total: ids.length, size, label: 'studies' })}`;
  return {
    title: peek.label || 'Row', meta: ids.length === 1 && label(ids[0]) === peek.label ? '' : plural(ids.length, 'study', 'studies'), html,
    wire: el => {
      if (!el) return;
      wirePager(el, 'rs-pages', page => { peek.page = page; redraw(); });
      // a study opened stays open when the pane is drawn again (the graph ready, a page turned back)
      el.querySelectorAll('details[data-rs-study]').forEach(d => d.addEventListener('toggle', () => {
        peek.opened ||= new Set(); peek.opened[d.open ? 'add' : 'delete'](d.dataset.rsStudy);
        if (d.open && used.get(d.dataset.rsStudy)?.length) askPages(d.dataset.rsStudy, used.get(d.dataset.rsStudy));
      }));
      el.addEventListener('click', e => {
        if (close && e.target.closest?.('[data-rs-close]')) { e.preventDefault(); return close(); }
        const more = e.target.closest?.('[data-rs-more]');
        if (more && el.contains(more)) { e.preventDefault(); const id = more.dataset.rsMore; peek.more ||= new Map(); peek.more.set(id, (peek.more.get(id) || VALUES_STEP) + VALUES_STEP); return redraw(); }
        const b = e.target.closest?.('[data-rs-open]');
        if (!b || !el.contains(b)) return;
        e.preventDefault();
        const id = b.dataset.rsOpen;
        if (b.dataset.rsEv) {
          const [i, j] = b.dataset.rsEv.split(':').map(Number), loc = used.get(id)?.[i]?.proofs?.proofs?.[j]?.loc;
          return openStudy(ctx, loc?.paperId || id, loc || null);   // a linked report's page opens in that report's PDF
        }
        if (b.hasAttribute('data-rs-pdf')) return ctx.openDocument ? ctx.openDocument(id) : openStudy(ctx, id);
        openStudy(ctx, id);
      });
    },
  };
}
