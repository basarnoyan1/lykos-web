import { durableAction } from '../lib/aid-proposals.mjs';
// Model actions for the extraction view (lib/aid.mjs).
//
// Values a model reads are proposals with the words they came from. Accepted,
// they are stored the way the view's "From abstracts" and the reader's
// suggestions store them: extractor "model:<id>", verification "accepted", so
// they count as unverified until a person checks them against the source
// (plan §1.3: no model-generated number enters an analysis unverified).
import { register, jsonOf, quoteIn, pdfPages } from '../lib/aid.mjs';
import { complete, configured } from '../lib/ai.mjs';
import { promptRef } from '../lib/prompts.mjs';
import * as P from '../lib/prompts-views.mjs';
import { store$get as get } from "../boot.mjs";
import { lib_fields$fields as fields, lib_fields$cellNumber as cellNumber, lib_fields$setAnchoredValue as setAnchoredValue } from "../boot.mjs";
import { numberInQuote } from '../lib/numbers.mjs';
import { confirmationConflict, missingReading } from '../lib/value-accuracy.mjs';
import { hasAdditionalSources } from '../lib/value-check.mjs';
import { hasSavedArticle, currentArticleVersion } from '../lib/article-source.mjs';
import { extractionPages, savedReadingHints } from '../lib/extraction-passages.mjs';
import { lib_screen$studies as studies } from "../boot.mjs";
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { inUse, withAux, fieldLines, checkValues, deriveSD } from '../lib/extraction-check.mjs';
import { planRun, runPlan, offers, RUN_BUDGET_DEFAULT } from '../lib/extraction-normalise.mjs';
import { lib_dates$num as num } from "../boot.mjs";
import { applyMapping, cachePut, cacheTouch, recordRun, fileReviewRun, setNoteState } from '../lib/extraction-summary-store.mjs';
import { lib_extraction_summary_state$valueHash as valueHash } from "../boot.mjs";
import { reviewTable, residualOf, REVIEW_KINDS, countsText } from '../lib/extraction-review.mjs';
import { planReview, runReview, settleFindings } from '../lib/extraction-review-model.mjs';
import { adjudicationItems } from '../lib/adjudication-queue.mjs';
import { templateById, columnsOf } from '../lib/templates.mjs';
import { lib_arms$splitCellId as splitCellId } from "../boot.mjs";
import * as DF from '../lib/derive-fields.mjs';
import { lib_html$esc as esc } from "../boot.mjs";
import { rulesOf, checkTable } from '../lib/cell-rules.mjs';
import { propose } from '../lib/proposals.mjs';
import { recordsById } from '../lib/record-index.mjs';
import { lib_cells$valueOf as valueOf, lib_cells$hasCell as hasCell, lib_cells$proofOf as proofOf, lib_cells$loadProofs as loadProofs, lib_cells$loadProofsOf as loadProofsOf, lib_cells$cellAt as cellAt, lib_cells$cellWrittenAt as cellWrittenAt } from "../boot.mjs";
import { lib_history_log$logLatest as logLatest } from "../boot.mjs";

const MAX_STUDIES = 15;
const PAGE_BATCH = 24000;     // characters of full text per call
// Abstracts read together in one call: the instructions, field list and brief
// are sent once for the batch rather than once per study.
const ABSTRACT_BATCH = 12000; // characters of title and abstract per call
const ABSTRACT_STUDIES = 5;   // studies per call at most
const numeric = f => f && (f.type === 'number' || f.type === 'integer');

const paperOf = (s, f) => (f?.paperId && (f.kind === 'study' || f.kind === 'cell') ? (s.papers || []).find(p => p.id === f.paperId) : null) || null;
const has = (s, p, f) => hasCell(s, { study: p.id, column: f.id });

/**
 * The fields to read for a study: a focused empty cell is the one field asked
 * about; otherwise every field of the study still empty. An analysis input
 * of a measure no outcome pools with is not asked for.
 */
export function wanted(s, p, focus) {
  const FS = fields(s);
  const cell = focus?.kind === 'cell' && focus.paperId === p.id ? FS.find(f => f.id === focus.fieldId) : null;
  if (cell && !has(s, p, cell)) return [cell];
  return FS.filter(f => !has(s, p, f) && inUse(s, f));
}
/** Fields a scoping review charts: its words and categories, not numbers. */
const charted = (s, p) => wanted(s, p, null).filter(f => !f.analysis && (f.type === 'text' || f.type === 'category'));

/** A number the study already holds for a field, for the checks between fields. */
const knownOf = (s, p) => id => { const n = Number(valueOf(s, { study: p.id, column: id })?.value); return Number.isFinite(n) ? n : undefined; };

/**
 * Quote-checked values through the mechanical checks, with SDs derived where
 * the paper gives an SE or a mean's CI instead. Returns what to show and a
 * short account of what was dropped.
 */
export function settle(s, p, vals, FS) {
  const { kept, dropped } = checkValues(vals, FS, knownOf(s, p));
  const { values, unused } = deriveSD(kept, FS, knownOf(s, p));
  return { values, failed: dropped.map(d => `${FS.find(f => f.id === d.field)?.label || d.field}: ${d.reason}`), unused };
}

/**
 * Whether a quote states the value's number, read as the cell will store it:
 * as a number, not as characters ("45" is not in "145 patients"), and with a
 * comma read in the quote as it is read in the cell ("0,72" is 0.72 in both).
 */
export function statesNumber(value, quote, type) {
  const num = cellNumber(value, type);
  if (!Number.isFinite(num)) return false;
  if (numberInQuote(num, quote)) return true;
  return (String(quote).match(/[-\u2212]?\d+(?:,\d+)+(?:\.\d+)?/g) || [])
    .some(t => cellNumber(t, type) === num);
}

/**
 * A value is kept only if its quote is in the source, and a number only if
 * the quote states it: a model may restate a number, never compute one.
 */
export function keepValue(x, FS, source) {
  const f = FS.find(z => z.id === x?.field);
  const value = String(x?.value ?? '').trim();
  const quote = String(x?.quote || '').trim().slice(0, 400);
  if (!f || !value || missingReading(value) || !quoteIn(quote, source)) return null;
  if (numeric(f) && (!statesNumber(value, quote, f.type) || confirmationConflict(value, quote, source))) return null;
  return { field: f.id, value: value.slice(0, 300), quote };
}

/** Full text in batches of pages, each page marked, for one call per batch. */
export function pageBatches(pages, limit = PAGE_BATCH) {
  const out = []; let cur = [], n = 0;
  for (const pg of pages) {
    const text = String(pg.text || '');
    for (let k = 0; k < text.length; k += limit) {
      const chunk = text.slice(k, k + limit);
      if (cur.length && n + chunk.length > limit) { out.push(cur); cur = []; n = 0; }
      cur.push({ ...pg, text: chunk }); n += chunk.length;
    }
  }
  if (cur.length) out.push(cur);
  return out;
}
const hasArticle = p => !!(p && (p.pdf || p.pdfRel || hasSavedArticle(p)));
const sourceLabel = pg => pg.source === 'website' ? (pg.section || pg.locator) : `p. ${pg.page}`;
const sourceWhere = (p, pg) => ({ paperId: p.id,
  locator: pg.source === 'website' ? { source: 'website', locator: pg.locator, section: pg.section } : { page: pg.page },
  label: `${p.label}, ${sourceLabel(pg)}` });
export const pagesText = batch => batch.map(pg => pg.page === 0 ? `[abstract]\n${pg.text}`
  : `[${pg.source === 'website' ? 'source' : 'page'} ${pg.page}${pg.source === 'website' ? ', ' + sourceLabel(pg) : ''}]\n${pg.text}`).join('\n\n');


/**
 * Full-text values kept: the quote must be on the page the model names, so
 * the page stored as the value's source is the page that says it. Competing readings stay open.
 */
export function keepOnPage(got, FS, pages) {
  const byPage = new Map(pages.map(pg => [pg.page, pg.text]));
  const kept = new Map(), conflicts = new Set(); let dropped = 0;
  for (const x of got || []) {
    const page = parseInt(x?.page, 10);
    const v = byPage.has(page) ? keepValue(x, FS, byPage.get(page)) : null;
    if (!v) { dropped++; continue; }
    const prior = kept.get(v.field);
    if (!prior) kept.set(v.field, { ...v, page });
    else if (prior.value !== v.value) {
      const field = FS.find(f => f.id === v.field);
      if (!numeric(field) || cellNumber(prior.value, field.type) !== cellNumber(v.value, field.type)) conflicts.add(v.field);
    }
  }
  return { kept: [...kept.values()].filter(v => !conflicts.has(v.field)), dropped, conflicts: [...conflicts] };
}

/** One value as the grid stores a model-read one, its number read as manual entry reads it. */
function valueRecord(p, f, x, cfg, extra) {
  const num = numeric(f) ? cellNumber(x.value, f.type) : NaN;
  return { paper_id: p.id, field_id: f.id, reported_value: x.value,
    normalized_value: Number.isFinite(num) ? (f.type === 'integer' ? Math.round(num) : num) : x.value,
    extractor: `model:${cfg.model}`, quote: x.quote, verification: 'accepted', at: new Date().toISOString(), ...extra };
}

/**
 * What a cell holds, as a token to compare: '' for nothing. A proposal
 * records it when the model is asked; accepting it later must find the same,
 * or the proposal would silently replace what a person entered or verified
 * in the meantime.
 */
// read through lib/cells.mjs at the cell's address 'study:field[@arm]' (cellAt: a study id may hold ':'); the token is the one an entry's
// at, reported_value and verification made before the move, so a proposal filed earlier still compares equal
export const heldBy = (s, address) => {
  const r = cellAt(s, address), v = r && valueOf(s, r);
  return v ? JSON.stringify([cellWrittenAt(s, r), v.reported ?? '', v.verification || '']) : '';
};
const heldNow = (p, f) => heldBy(get(), `${p.id}:${f.id}`);

/** Stores a proposal's value, or refuses when the cell changed since the proposal or is verified. */
export function store(p, f, rec, was = '') {
  const s = get(), r = cellAt(s, `${p.id}:${f.id}`), now = r && valueOf(s, r);
  if (heldBy(s, `${p.id}:${f.id}`) !== was) return { refused: `${f.label} was set since; read it again` };
  if (now?.verification === 'verified') return { refused: `${f.label} is verified` };
  const loc = rec.source_locator;
  const current = get().papers?.find(paper => paper.id === p.id);
  if (loc?.source === 'website' && !currentArticleVersion(current, loc.document_version))
    return { refused: 'The source article changed. Read this value again.' };
  if (loc?.page && current?.pdfHash && !current.pdfHash.startsWith(loc.document_version))
    return { refused: 'The source PDF changed. Read this value again.' };
  const evidence = loc ? [{ ...loc, kind: loc.source === 'website' ? 'website' : 'text', quote: rec.quote }]
    : rec.quote ? [{ kind: 'abstract', quote: rec.quote }] : [];
  setAnchoredValue(p.id, f.id, { reported_value: rec.reported_value, normalized_value: rec.normalized_value,
    origin: rec.origin, extractor: rec.extractor, availability: rec.availability || 'present', evidence,
    ...(rec.derivation ? { derivation: rec.derivation, rationale: rec.derivation } : {}) });
  return `${p.label}: ${f.label} ${now ? 'replaced' : 'set'}`;
}

/** Studies grouped for one call each, by the characters of their title and abstract. */
export function abstractBatches(targets, limit = ABSTRACT_BATCH, most = ABSTRACT_STUDIES) {
  const out = []; let cur = [], n = 0;
  for (const p of targets) {
    const len = Math.min(6000, (p.abstract || '').length) + (p.title || '').length;
    if (cur.length && (n + len > limit || cur.length >= most)) { out.push(cur); cur = []; n = 0; }
    cur.push(p); n += len;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** The item a person accepts, for one value of one study. */
function valueItem(p, f, v, cfg, extra, was) {
  return {
    label: `${f.label}: ${v.value}`,
    detail: [p.label, v.derivation].filter(Boolean).join(': '),
    quote: v.quote,
    acceptLabel: 'Set value',
    ...proposeValue({ paper: { id: p.id, label: p.label }, field: { id: f.id, label: f.label }, record: valueRecord(p, f, v, cfg, { ...extra, ...(v.derivation ? { origin: 'derived', derivation: v.derivation } : {}) }), was }),
  };
}

/**
 * Reads the title and abstract of several studies, a batch per call. Each
 * study's values are checked against its own title and abstract only.
 * `FSof(p)` names the fields to ask of a study.
 */
async function readAbstracts({ state, cfg, signal, brief, progress, targets, FSof, prompt = P.extractionReadAbstract }) {
  const items = []; let dropped = 0, failed = 0, silent = 0; const checks = [];
  const batches = abstractBatches(targets);
  for (const [bi, batch] of batches.entries()) {
    if (batches.length > 1) progress(`${bi + 1} of ${batches.length}`);
    const asked = new Map(batch.map(p => [p.id, withAux(FSof(p))]));
    // The field list once for the batch; a study asked for fewer says which.
    const union = [...new Map(batch.flatMap(p => asked.get(p.id)).map(f => [f.id, f])).values()];
    const one = batch.length === 1;
    const tag = i => `S${i + 1}`;
    const studies = batch.map((p, i) => {
      const own = asked.get(p.id);
      return { tag: tag(i), label: p.label, fieldsNote: own.length < union.length ? `Fields for this study: ${own.map(f => f.id).join(', ')}` : '',
        title: p.title || '', abstract: (p.abstract || '').slice(0, 6000) };
    });
    let reply;
    try {
      reply = jsonOf(await complete(cfg, P.messagesOf(prompt, { brief, fields: fieldLines(union, state), studies }),
        { prompt, signal, temperature: 0, maxTokens: Math.min(3000, 250 + 650 * batch.length), json: true }));
    } catch (err) {
      // A batch that fails is reported, not fatal, unless it is the only one.
      if (err?.name === 'AbortError' || batches.length === 1) throw err;
      failed += batch.length; continue;
    }
    const byTag = new Map();
    if (one && Array.isArray(reply?.values)) byTag.set(tag(0), reply.values);
    for (const x of Array.isArray(reply?.studies) ? reply.studies : []) if (x && Array.isArray(x.values)) byTag.set(String(x.study || '').replace(/[[\]]/g, '').trim(), x.values);
    for (const [i, p] of batch.entries()) {
      // A study the reply leaves out is not answered, not "nothing stated".
      const got = byTag.get(tag(i));
      if (!got) { silent++; continue; }
      const FS = asked.get(p.id);
      const source = `${p.title || ''}\n\n${p.abstract || ''}`;
      const quoted = [];
      for (const x of got) { const v = keepValue(x, FS, source); if (v) quoted.push(v); else dropped++; }
      const { values, failed: why } = settle(state, p, quoted, FS);
      checks.push(...why.map(w => `${p.label} ${w}`));
      for (const v of values) {
        const f = FS.find(z => z.id === v.field);
        items.push(valueItem(p, f, v, cfg, { origin: 'model', source: 'abstract' }, heldNow(p, f)));
      }
    }
  }
  return { prompt: promptRef(prompt), items, note: [silent && (targets.length === 1 ? 'No answer from the model' : `${silent} not answered`),
    dropped && `${dropped} dropped: quote not in abstract`, failed && `${failed} not read`,
    checks.length && `${checks.length} failed checks: ${checks.slice(0, 4).join('; ')}${checks.length > 4 ? '; …' : ''}`].filter(Boolean).join('; ') };
}

const proposeValue = durableAction('extracted-value', ({ paper, field, record, was }) => {
  return store(paper, field, record, was);
});

// An empty cell the review found a value for in the paper's text: accepting files a CELL PROPOSAL (pending in the grid, with the quote and its
// page), never a value. Refused when the cell holds something now that it did not hold when the review ran.
const proposeCell = durableAction('review-propose', ({ paperId, paperLabel, fieldId, fieldLabel, value, quote, page, doc, hash, was, model, runId, noteId }) => {
  const cell = `${paperId}:${fieldId}`;
  if (heldBy(get(), cell) !== was) return { refused: `${fieldLabel} was set since; review again` };
  if (get().proposals?.[cell]) return { refused: `${fieldLabel} already has a proposal` };
  const evidence = page === 0 ? [{ kind: 'abstract', quote }] : [{ kind: 'text', document_version: hash || undefined, page, rects: [], quote, ...(doc && doc !== paperId ? { doc_id: doc } : {}) }];
  propose(paperId, { column_id: fieldId, value, normalized_value: value, availability: 'present', evidence, rationale: 'Found in the text by Review data', origin: 'model', mode: 'review', model: model || null, run_id: runId });
  if (noteId) setNoteState(cell, noteId, 'applied');
  return `${paperLabel}: ${fieldLabel} proposed`;
}, ({ paperLabel, fieldLabel, value }) => ({ label: `${fieldLabel}: ${value}`, detail: `${paperLabel}: found in the text, proposed to the cell`, acceptLabel: 'Propose' }));

// the cell at an address in the fields lib/extraction-summary-state.mjs valueHash reads (availability, reported, normalized), or undefined
const hashed = (s, address) => { const r = cellAt(s, address), v = r && valueOf(s, r); return v ? { availability: v.availability, reported_value: v.reported, normalized_value: v.value } : undefined; };

const REVIEW_PAGES = 60;       // pages of one paper the review reads at most
const REVIEW_ITEMS = 300;      // findings one proposal lists at most; the rest are in the cells' notes

/** The text that can be read of each study of the table (page 0 is the abstract), and how many papers could not be read. `reader(paperId, opts)` is pdfPages unless a caller supplies one. */
async function readSources({ state, studies, reader, signal, progress }) {
  const papers = recordsById(state), sources = new Map();
  // The table review compares existing PDF page citations. Section-based website
  // evidence is checked by the source-aware value checker.
  const hasPdf = p => p?.pdf || p?.pdfRel;
  const todo = studies.filter(s => hasPdf(papers.get(s.id))).length;
  let unreadable = 0, n = 0;
  for (const s of studies) {
    const p = papers.get(s.id); if (!p) continue;
    const pages = new Map(); let complete = false, hash = '';
    if (p.abstract) pages.set(0, `${p.title || ''}\n${p.abstract}`);
    if (hasPdf(p)) {
      progress(`Reading papers: ${++n} of ${todo}`);
      try {
        const r = await reader(p.id, { signal, maxPages: REVIEW_PAGES, allowWebsite: false });
        for (const pg of r.pages) if (!pg.reviewRequired && !pg.needsOcr && !pg.ocr && pg.source !== 'website' && String(pg.text).trim()) pages.set(pg.page, pg.text);
        complete = r.complete === true && !hasAdditionalSources(state, p.id); hash = r.hash || '';
      } catch (err) { if (err?.name === 'AbortError') throw err; unreadable++; }
    }
    if (pages.size) sources.set(p.id, { pages, complete, hash });
  }
  return { sources, unreadable };
}
/** The extraction disagreements of the whole table, every page of the queue. */
function allDisagreements(state) {
  return adjudicationItems(state, 'extraction').map(({ key, reasons }) => ({ key, reasons }));
}

// A model's grouping of one field's texts, as a proposal: accepting it adds the categories and the texts' categories to the project's mapping
// (lib/extraction-summary-state.mjs applyMapping). It reads and writes no value: the grouping only decides how texts are counted.
const proposeMapping = durableAction('normalise-mapping', ({ fieldId, add, replace }) => {
  applyMapping(fieldId, add, { replace });
  return `${Object.keys(add.cells || {}).length} texts grouped`;
}, ({ label, categories, grouped }) => ({ label: `${label}: grouping`, detail: `${categories} new ${categories === 1 ? 'category' : 'categories'} for ${grouped} ${grouped === 1 ? 'text' : 'texts'}`, acceptLabel: 'Accept' }));

/** One model call for the normalisation: the reply's text and the usage the provider reported for it (null when it did not). */
async function askOnce(cfg, messages, { maxTokens, signal, prompt = P.extractionNormalise }) {
  const before = logLatest(get(), 'modelCall');
  const text = await complete(cfg, messages, { prompt, signal, temperature: 0, maxTokens, json: true });
  const last = logLatest(get(), 'modelCall');
  return { text, usage: last && last !== before ? last.usage : null };
}

// Derived fields (lib/derive-fields.mjs): the focused cell's column is read, its attributes become columns a person accepts one by one.
const deriveFocus = (s, f) => {
  if (f?.kind !== 'cell' || !f.templateId) return null;
  const col = columnsOf(f.templateId, s).find(c => c.id === splitCellId(f.fieldId).columnId);
  return col && (col.type === 'text' || col.type === 'category') ? { templateId: f.templateId, col } : null;
};
const proposeDerived = durableAction('derived-field', data => DF.applyDerived(data));
const deriveDetail = p => `${p.filled} of ${p.total} read; ${p.counts.filter(c => c.count).map(c => `${c.level} ${c.count}`).join(', ')}`;
const derivePreview = p => `<div class="out-table-wrap"><table class="out-table"><thead><tr><th>Level</th><th>Cells</th><th>Read from</th></tr></thead><tbody>${p.counts.filter(c => c.count).map(c => `<tr><td>${esc(c.level)}</td><td>${c.count}</td><td>${c.examples.map(esc).join('; ')}</td></tr>`).join('')}</tbody></table></div>`;

register('extraction', [
  {
    // The Data summary's Normalise: for each chosen multi-valued or free-text field, each distinct value not yet counted is sent once, in a
    // batch, never per cell and never with a paper's text. Offered only from that page (`ctx.summary`), whose dialog shows the estimate and
    // the budget first; it is listed in the assistant's runs for the registry's sake and never offered from a menu.
    id: 'normalise-fields',
    label: 'Normalize fields',
    icon: 'classify',
    task: 'extract',
    when: (s, ctx) => ctx?.summary === true,
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, context, progress }) {
      const asked = context?.normalise;
      if (!asked?.fields) throw new Error('Press Normalize on the Data summary');
      const mem = state.extractionSummary || {};
      const plan = await planRun({ fields: asked.fields, studies: asked.studies, s: state, proposals: state.proposals || {}, mappings: mem.fields || {},
        cache: mem.cache || {}, model: cfg.model || '', fieldIds: asked.fieldIds || null });
      const budget = asked.budget || RUN_BUDGET_DEFAULT;
      const res = await runPlan({ plan, budget, signal, progress, model: cfg.model || '', ask: (messages, o) => askOnce(cfg, messages, o) });
      cachePut(res.puts); cacheTouch(res.touched);
      const id = `run-${Date.now().toString(36)}`;
      recordRun({ id, at: new Date().toISOString(), kind: 'normalise', model: cfg.model || '', fieldIds: plan.fields.map(f => f.id),
        estimate: { inTokens: plan.totals.inTokens, outTokens: plan.totals.outTokens, calls: plan.totals.calls },
        used: { inTokens: res.used.inTokens, outTokens: res.used.outTokens, calls: res.used.calls, reported: res.used.reported },
        cached: plan.totals.cached, skipped: res.skipped });
      const offered = res.fields.filter(offers);
      const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
      return {
        prompt: promptRef(P.extractionNormalise),
        title: `${n(offered.length, 'grouping', 'groupings')} proposed`,
        note: [`${n(res.fields.reduce((t, f) => t + f.asked, 0), 'value', 'values')} asked in ${n(res.used.calls, 'call', 'calls')}, ${res.fields.reduce((t, f) => t + f.cached, 0)} answered from the cache`,
          res.used.calls && `${num(res.used.inTokens + res.used.outTokens)} tokens ${res.used.reported ? 'used' : 'estimated, not reported by the provider'}`,
          res.stopped && `stopped at ${res.stopped} of the run budget`,
          res.skipped.length && `not asked: ${res.skipped.map(id => plan.field(id)?.label || id).join(', ')}`,
          ...res.fields.filter(f => f.note).map(f => `${f.label}: ${f.note}`),   // lint-cells: not a value entry (a normalise run's field result)
          res.fields.some(f => f.dropped) && `${res.fields.reduce((t, f) => t + f.dropped, 0)} dropped: not in the expected form`].filter(Boolean).join('; '),
        items: offered.map(r => ({
          label: `${r.label}: grouping`,
          detail: `${n(r.categories, 'new category', 'new categories')} for ${n(r.grouped, 'text', 'texts')}`,
          field: r.id,
          acceptLabel: 'Accept',
          ...proposeMapping({ fieldId: r.id, add: { ...r.add, definitionHash: plan.fields.find(f => f.id === r.id)?.defHash || '', model: cfg.model || '' }, replace: r.stale,
            label: r.label, categories: r.categories, grouped: r.grouped }),
        })),
      };
    },
  },
  {
    // The Data summary's Review data: the local review (free, deterministic, no model) always runs and files its findings; the model step asks
    // first (`context.review.confirm` shows the exact local counts and the estimate), samples the studies it is told to, honours the run budget
    // and is searched for every quote it gives. Everything lands as items of one proposal with source anchors and as notes on the cells
    // (extractionSummary.review); an item that offers a value for an empty cell files a cell proposal. Nothing here changes an accepted value.
    id: 'review-data',
    label: 'Review data',
    icon: 'check',
    task: 'extract',
    optionalModel: true,
    when: (s, ctx) => ctx?.summary === true,
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, context, progress }) {
      const asked = context?.review;
      if (!asked?.fields) throw new Error('Press Review data on the Data summary');
      const mem = state.extractionSummary || {};
      const { sources, unreadable } = await readSources({ state, studies: asked.studies, reader: asked.reader || pdfPages, signal, progress });
      progress('Checking the values');
      const template = asked.templateId ? templateById(asked.templateId, state) : null;
      const rules = template ? rulesOf({ ...template, columns: asked.fields }, state) : null;
      const ruleCells = rules ? checkTable(state, { ...template, columns: asked.fields }, rules).cells : new Map();
      await loadProofsOf(state, asked.studies.map(x => x.id));
      const local = reviewTable({ fields: asked.fields, studies: asked.studies, s: state, sources, ruleCells, disagreements: allDisagreements(state) });
      const residual = residualOf(local);
      const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
      let findings = local.findings, step = '', prompt = '';
      const runId = `review-${Date.now().toString(36)}`;
      // the model step: only with a connection, only after the person has seen the counts and the estimate, only for the sample they chose
      if (!residual.length) step = 'Nothing is left for the model';
      else if (!configured(cfg)) step = 'No model is set for Extraction: only the local review ran';
      else if (!asked.confirm) step = 'The model step was not requested';
      else {
        const plan = await planReview({ residual, fields: asked.fields, studies: asked.studies, cache: mem.cache || {}, model: cfg.model || '' });
        const pick = await asked.confirm({ counts: local.counts, unchecked: local.unchecked, unreadable, plan, model: cfg.model || '' });
        if (signal?.aborted) throw new DOMException('Run stopped', 'AbortError');
        if (!pick) step = 'The model step was skipped';
        else {
          const sample = plan.forSample(pick.sample);
          const budget = pick.budget || RUN_BUDGET_DEFAULT;
          const res = await runReview({ sample, plan, budget, sources, cache: mem.cache || {}, signal, progress, model: cfg.model || '',
            ask: (messages, o) => askOnce(cfg, messages, { ...o, prompt: P.extractionReview }) });
          cachePut(res.puts); cacheTouch(res.touched);
          const settled = settleFindings(local.findings, res.results);
          findings = settled.findings;
          if (res.calls) prompt = promptRef(P.extractionReview);
          recordRun({ id: runId, at: new Date().toISOString(), kind: 'review', model: cfg.model || '', fieldIds: [],
            estimate: { inTokens: sample.totals.inTokens, outTokens: sample.totals.outTokens, calls: sample.totals.calls },
            used: { inTokens: res.used.inTokens, outTokens: res.used.outTokens, calls: res.used.calls, reported: res.used.reported },
            cached: sample.totals.cached, skipped: res.skipped });
          step = [`Model: ${n(sample.totals.studies, 'study', 'studies')} of ${plan.studyCount} with something to ask, ${n(res.used.calls, 'call', 'calls')}, ${sample.totals.cached} answered from the cache`,
            res.used.calls && `${num(res.used.inTokens + res.used.outTokens)} tokens ${res.used.reported ? 'used' : 'estimated, not reported by the provider'}`,
            settled.supported && `${settled.supported} supported by the text`,
            res.dropped && `${res.dropped} dropped: quote not in source`,
            res.stopped && `stopped at ${res.stopped} of the run budget`,
            plan.studyCount > sample.totals.studies && `${n(plan.studyCount - sample.totals.studies, 'study', 'studies')} outside the sample`,
            res.skipped.length && `${n(res.skipped.length, 'study', 'studies')} not asked`].filter(Boolean).join('; ');
        }
      }
      // the findings, in the order a reader meets them: what the text contradicts, then by kind, then table order
      const order = Object.keys(REVIEW_KINDS), at = new Map(asked.studies.map((x, i) => [x.id, i]));
      findings = findings.map((f, i) => ({ f, i })).sort((a, b) => order.indexOf(a.f.kind) - order.indexOf(b.f.kind) || (at.get(a.f.paperId) ?? 0) - (at.get(b.f.paperId) ?? 0) || a.i - b.i).map(x => x.f);
      const ids = new Map(findings.map((f, i) => [f, `${runId}-${i}`]));
      const byCell = {};
      for (const f of findings) (byCell[f.cell] ||= []).push({ id: ids.get(f), kind: f.kind, text: f.text, ...(f.quote ? { quote: f.quote } : {}), ...(f.page != null ? { page: f.page } : {}),
        ...(f.proposal ? { value: String(f.proposal.value) } : {}),   // what a 'stated' note found, so Details can offer it as a cell proposal
        ...(f.doc && f.doc !== f.paperId ? { docId: f.doc } : {}), state: 'open', runId, valueHash: valueHash(hashed(state, f.cell)), at: new Date().toISOString() });
      fileReviewRun(byCell, { runId });
      const cutOff = Math.max(0, findings.length - REVIEW_ITEMS);
      const counts = {}; for (const f of findings) counts[f.kind] = (counts[f.kind] || 0) + 1;
      return {
        prompt,
        title: `${n(findings.length, 'finding', 'findings')} in the extracted data`,
        note: [countsText(counts) || 'Nothing found',
          local.unchecked && `${n(local.unchecked, 'quote', 'quotes')} could not be checked: no text`,
          unreadable && `${n(unreadable, 'paper', 'papers')} could not be read`,
          step, cutOff && `${cutOff} more are in the cells' notes`].filter(Boolean).join('; '),
        items: findings.slice(0, REVIEW_ITEMS).map(f => ({
          label: `${f.label}: ${REVIEW_KINDS[f.kind]}`,
          detail: `${f.study}: ${f.text}`,
          ...(f.quote ? { quote: f.quote } : {}),
          ...(f.page != null ? { where: { paperId: f.doc || f.paperId, locator: { page: f.page }, label: f.page === 0 ? `${f.study}, abstract` : f.study } } : {}),
          cell: f.cell, field: f.fieldId, finding: f.kind,
          ...(f.proposal ? { acceptLabel: 'Propose', ...proposeCell({ paperId: f.paperId, paperLabel: f.study, fieldId: f.fieldId, fieldLabel: f.label, value: f.proposal.value, quote: f.proposal.quote, page: f.proposal.page,
            doc: f.doc || f.paperId, hash: sources.get(f.doc || f.paperId)?.hash || '', was: heldBy(state, f.cell), model: cfg.model || '', runId, noteId: ids.get(f) }) } : {}),
        })),
      };
    },
  },
  {
    // One column's texts in, attributes out: each becomes a column of the table (filter, group, count, pivot) once a person accepts it.
    id: 'derive-fields',
    label: 'Derive fields from this column',
    icon: 'fanout',
    task: 'extract',
    when: (s, ctx) => Boolean(deriveFocus(s, ctx?.focus)),
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, focus, progress }) {
      const { templateId, col } = deriveFocus(state, focus);
      const units = DF.sourceUnits(state, templateId, col.id, studies(state));
      if (units.length < 4) return { title: col.label, items: [], note: `Only ${units.length} ${units.length === 1 ? 'text' : 'texts'} in this column; there is not enough to derive from.` };
      const texts = DF.distinctTexts(units), pl = DF.plan(texts);
      if (pl.problem) throw new Error(pl.problem);
      const list = ts => ts.map(x => `[${x.n}] ${DF.clip(x.text)}`).join('\n');
      progress('attributes');
      const scheme = DF.validateScheme(jsonOf((await askOnce(cfg, P.messagesOf(P.extractionDeriveScheme, { column: col.label, texts: list(texts.slice(0, DF.SCHEME_TEXTS)) }),
        { maxTokens: P.extractionDeriveScheme.maxTokens, signal, prompt: P.extractionDeriveScheme })).text));
      if (!scheme.length) return { prompt: promptRef(P.extractionDeriveScheme), title: col.label, items: [], note: 'The texts state no attribute that recurs with distinct levels.' };
      const schemeText = scheme.map(f => `- ${f.label}${f.multiple ? ' (multiple)' : ''}: ${f.options.join(' | ')}`).join('\n');
      const kept = []; let dropped = 0;
      for (const [i, batch] of pl.batches.entries()) {
        progress(`${i + 1} of ${pl.batches.length}`);
        const out = DF.validateAssignment(jsonOf((await askOnce(cfg, P.messagesOf(P.extractionDeriveAssign, { column: col.label, scheme: schemeText, texts: list(batch) }),
          { maxTokens: P.extractionDeriveAssign.maxTokens, signal, prompt: P.extractionDeriveAssign })).text), scheme, batch);
        kept.push(...out.kept); dropped += out.dropped;
      }
      const props = DF.proposals(scheme, texts, kept, units).filter(p => p.filled > 0);
      const prompt = promptRef(P.extractionDeriveAssign);
      return {
        prompt, title: `${props.length} ${props.length === 1 ? 'column' : 'columns'} from ${col.label}`,
        note: [`${texts.length} distinct texts of ${units.length} read in ${pl.calls} calls`, texts.length > DF.SCHEME_TEXTS && `attributes chosen from the first ${DF.SCHEME_TEXTS} texts`,
          dropped && `${dropped} values dropped: not a level or not in the text`, 'a text that does not state an attribute is left empty'].filter(Boolean).join('; '),
        items: props.map(p => ({ label: p.label, detail: deriveDetail(p), preview: derivePreview(p), acceptLabel: 'Add column',
          ...proposeDerived({ templateId, sourceColumnId: col.id, sourceLabel: col.label, label: p.label, options: DF.usedLevels(p), multiple: p.multiple, definition: p.definition,
            cells: p.cells, model: cfg.model || '', prompt }) })),
      };
    },
  },
  {
    id: 'read-abstract',
    label: 'Read from abstract',
    icon: 'sparkle',
    task: 'extract',
    when: (s, ctx) => {
      const p = paperOf(s, ctx?.focus);
      if (p) return Boolean(p.abstract && wanted(s, p, ctx.focus).length);
      return studies(s).some(q => q.abstract && wanted(s, q, null).length);
    },
    // The study's title and abstract are in the request already.
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, focus, brief, progress }) {
      const one = paperOf(state, focus);
      const targets = one ? [one] : studies(state).filter(q => q.abstract && wanted(state, q, null).length).slice(0, MAX_STUDIES);
      const { items, note, prompt } = await readAbstracts({ state, cfg, signal, brief, progress, targets, FSof: p => wanted(state, p, one ? focus : null) });
      return {
        prompt,
        title: one ? `${one.label} from abstract` : `${targets.length} ${targets.length === 1 ? 'abstract' : 'abstracts'}`,
        note,
        items,
      };
    },
  },
  {
    // A scoping review charts what each source says: its words and
    // categories, across the sources, from their abstracts.
    id: 'chart-sources',
    label: 'Chart sources from abstracts',
    icon: 'sparkle',
    task: 'extract',
    when: s => researchType(s).id === 'scoping-review' && studies(s).some(q => q.abstract && charted(s, q).length),
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, brief, progress }) {
      const targets = studies(state).filter(q => q.abstract && charted(state, q).length).slice(0, MAX_STUDIES);
      const { items, note, prompt } = await readAbstracts({ state, cfg, signal, brief, progress, targets, FSof: p => charted(state, p), prompt: P.extractionChartSources });
      return { prompt, title: `${targets.length} ${targets.length === 1 ? 'source' : 'sources'} charted`, note, items };
    },
  },
  {
    id: 'read-fulltext',
    label: 'Read from full text',
    icon: 'file',
    task: 'extract',
    when: (s, ctx) => { const p = paperOf(s, ctx?.focus); return Boolean(hasArticle(p) && wanted(s, p, ctx.focus).length); },
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, focus, brief, progress }) {
      const p = paperOf(state, focus);
      const wantedFields = wanted(state, p, focus), FS = withAux(wantedFields);
      progress('Reading saved source');
      const { pages, hash, source, complete: coverage } = await pdfPages(p.id, { signal, maxPages: Infinity, preferWebsite:true });
      const readable = pages.filter(pg => pg.text.trim());
      if (!readable.length) throw new Error('No readable source text. Check the page images or a matching article version.');
      const chosen = extractionPages(readable, { paper: p, columns: wantedFields, hash, ...(await savedReadingHints(state, p, wantedFields)) });
      const found = []; let silent = 0, calls = 0, dropped = 0;
      const read = async (units, fieldsToRead) => {
        const batches = pageBatches(units);
        for (const [i, batch] of batches.entries()) {
          calls++;
          progress(`Reading ${sourceLabel(batch[0])}`);
          const reply = jsonOf(await complete(cfg, P.messagesOf(P.extractionReadFulltext, { brief, fields: fieldLines(fieldsToRead, state), study: p.label,
            part: source === 'website' ? 'Use the numeric source identifier for the page response field.' : batches.length > 1 ? `part ${i + 1} of ${batches.length}` : '', pages: pagesText(batch) }),
          { prompt: P.extractionReadFulltext, signal, temperature: 0, json: true }));
          if (!Array.isArray(reply?.values)) { silent++; continue; }
          // A quote must come from the source unit actually sent for this answer.
          for (const v of reply.values) {
            const pg = batch.find(x => x.page === Number(v.page));
            if (pg && keepValue(v, fieldsToRead, pg.text)) found.push(v);
            else dropped++;
          }
        }
      };
      await read(chosen.pages, FS);
      if (chosen.partial) {
        const first = keepOnPage(found, FS, readable);
        const missing = wantedFields.filter(f => !first.kept.some(v => v.field === f.id) && !first.conflicts.includes(f.id));
        if (missing.length) {
          const sent = new Set(chosen.pages.map(pg => pg.page));
          await read(readable.filter(pg => !sent.has(pg.page)), withAux(missing));
        }
      }
      const { kept, conflicts } = keepOnPage(found, FS, readable);
      const { values, failed: why } = settle(state, p, kept, FS);
      const was = new Map(FS.map(f => [f.id, heldNow(p, f)]));
      return {
        prompt: promptRef(P.extractionReadFulltext),
        title: `${p.label} from full text`,
        note: [silent && (silent === calls ? 'No answer from the model' : `${silent} of ${calls} parts not answered`),
          chosen.partial && 'Read selected source passages first', coverage === false && 'Some source material needs review',
          conflicts.length && `Conflicting readings for ${conflicts.map(id => FS.find(f => f.id === id)?.label || id).join(', ')}`,
          dropped && `${dropped} dropped: source did not support the proposed value`,
          why.length && `${why.length} failed checks: ${why.slice(0, 4).join('; ')}${why.length > 4 ? '; …' : ''}`].filter(Boolean).join('; '),
        items: values.map(v => {
          const f = FS.find(z => z.id === v.field);
          const pg = readable.find(pg => pg.page === v.page);
          const locator = pg.source === 'website'
            ? { document_version: hash, source: 'website', url: pg.sourceUrl, locator: pg.locator, section: pg.section }
            : { document_version: hash, page: v.page, rects: [], ...(pg.section ? { section: pg.section } : {}), ...(pg.ocr ? { ocr: true } : {}) };
          if (pg.reviewRequired) locator.reviewRequired = true;
          return {
            label: `${f.label}: ${v.value}`,
            detail: v.derivation || undefined,
            quote: v.quote,
            where: sourceWhere(p, pg),
            acceptLabel: 'Set value',
            // "inferred" as the reader stores a model suggestion, so the cell
            // opens the page it was read from; "derived" when computed from it.
            ...proposeValue({ paper: { id: p.id, label: p.label }, field: { id: f.id, label: f.label }, record: valueRecord(p, f, v, cfg, { origin: v.derivation ? 'derived' : 'inferred', availability: 'present', source: 'full text', source_locator: locator, ...(v.derivation ? { derivation: v.derivation } : {}) }), was: was.get(f.id) }),
          };
        }),
      };
    },
  },
  {
    id: 'check-values',
    label: 'Check values against source',
    icon: 'check',
    task: 'extract',
    when: (s, ctx) => { const p = paperOf(s, ctx?.focus); return Boolean(p && (p.abstract || hasArticle(p)) && fields(s).some(f => has(s, p, f))); },
    brief: { record: false, criteria: false },
    async run({ state, cfg, signal, focus, brief, progress }) {
      const p = paperOf(state, focus);
      const FS = fields(state).filter(f => has(state, p, f));
      await loadProofs(state, p.id);
      // the value as reported, and the quote its own proof holds (the first that has one)
      const vals = FS.map(f => { const r = { study: p.id, column: f.id }; return { f, v: valueOf(state, r), quote: proofOf(state, r).evidence.find(e => e?.quote)?.quote || '' }; });
      // The abstract counts as page 0, so one rule places every quote.
      let pages = p.abstract ? [{ page: 0, text: `${p.title || ''}\n${p.abstract}` }] : [];
      const hints = await savedReadingHints(state, p, FS);
      const priorPdf = hints.evidence.some(e => e.page && e.document_version && p.pdfHash?.startsWith(e.document_version));   // lint-cells: not a value entry (savedReadingHints' locations)
      let coverage = false, hash;
      if (hasArticle(p)) {
        progress('Reading saved source');
        try { const r = await pdfPages(p.id, { signal, maxPages: Infinity, preferWebsite: !priorPdf }); hash = r.hash; pages = pages.concat(r.pages.filter(pg => pg.text.trim())); coverage = r.complete === true && !hasAdditionalSources(state, p.id); }
        catch (err) { if (err?.name === 'AbortError' || !p.abstract) throw err; }
      }
      const chosen = extractionPages(pages.filter(pg => pg.page > 0), { paper: p, columns: FS, ...hints, hash });
      const batches = pageBatches([...pages.filter(pg => pg.page === 0), ...chosen.pages], 40000);
      const batch = batches[0] || [];
      const partial = !coverage || chosen.partial || batches.length > 1;
      const instructions = [brief, 'Give a verbatim quote and source number for each supported numeric value.',
        partial && 'Only selected passages are supplied. Leave values unchecked when the passages cannot establish them.'].filter(Boolean).join('\n');
      const out = await complete(cfg, P.messagesOf(P.extractionCheckValues, { brief: instructions, study: p.label, source: pagesText(batch),
        values: vals.map(({ f, v }) => `- ${f.id} (${f.label}): ${v.reported}`).join('\n') }),
      { prompt: P.extractionCheckValues, signal, temperature: 0, maxTokens: 300 + 80 * vals.length, json: true });
      const byPage = new Map(batch.map(pg => [pg.page, pg.text]));
      const all = batch.map(pg => pg.text).join('\n');
      const items = []; let dropped = 0;
      // Only a value the reply rules on counts as checked; a value it skips,
      // or a reply with no checks at all, is said to be unchecked.
      const checks = jsonOf(out).checks;
      const ruled = new Map();
      for (const c of Array.isArray(checks) ? checks : []) {
        const hit = vals.find(x => x.f.id === c?.field);
        if (!hit || ruled.has(hit.f.id) || !['supported', 'contradicted', 'unstated'].includes(c.status)) continue;
        if (partial && (c.status === 'unstated' || (c.status === 'supported' && missingReading(hit.v.reported)))) continue;
        const page = parseInt(c.page, 10);
        const quote = String(c.quote || '').trim();
        if (c.status === 'supported') {
          if (numeric(hit.f) && !missingReading(hit.v.reported)) {
            const pg = batch.find(pg => pg.page === page);
            if (!pg || pg.reviewRequired || pg.ocr || !keepValue({ field: hit.f.id, value: hit.v.reported, quote }, [hit.f], pg.text)) { dropped++; continue; }
          }
          ruled.set(hit.f.id, c.status); continue;
        }
        if (c.status === 'contradicted' && !(byPage.has(page) && quoteIn(quote, byPage.get(page)))) { dropped++; continue; }
        // A value whose own quote is in the text is stated there, whatever the model says.
        if (c.status === 'unstated' && hit.quote && quoteIn(hit.quote, all)) { dropped++; continue; }
        ruled.set(hit.f.id, c.status);
        items.push({
          label: `${hit.f.label}: ${hit.v.reported} ${c.status === 'contradicted' ? 'contradicted' : 'not stated'}`,
          detail: String(c.note || '').slice(0, 160) || undefined,   // lint-cells: not a value entry (the model's check)
          quote: c.status === 'contradicted' ? quote.slice(0, 400) : undefined,
          where: c.status === 'contradicted' && page > 0 ? sourceWhere(p, batch.find(pg => pg.page === page)) : undefined,
        });
      }
      const supported = [...ruled.values()].filter(x => x === 'supported').length;
      const unchecked = vals.filter(x => !ruled.has(x.f.id)).map(x => x.f.label);
      const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
      return {
        prompt: promptRef(P.extractionCheckValues),
        title: `${p.label} values checked`,
        note: [!Array.isArray(checks) && 'No answer from the model',
          supported && n(supported, 'value supported', 'values supported'),
          unchecked.length && `${n(unchecked.length, 'value', 'values')} not checked: ${unchecked.slice(0, 6).join(', ')}${unchecked.length > 6 ? ', …' : ''}`,
          partial && 'Partial source coverage. Unresolved values need a wider reading.',
          dropped && `${dropped} dropped: quote not in source`].filter(Boolean).join('; '),
        items,
      };
    },
  },
]);
