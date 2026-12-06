// Checking extracted values against the paper (2026-10-24): for one study, every value of the review's extraction table (each arm's on its
// own) is set before a model or a reviewer with the full text, the column's guidance and the table's conventions; each comes back as
// agreeing, disagreeing (with the value the paper supports, in the table's own format) or not in the paper, with a verbatim quote. The
// project keeps the last check of each study in `valueChecks` ({ v: 1, studies: { [record]: { by, model, at, fields: { [key]: check } } } },
// key "field" or "field@arm1"), written by change files (tools/lykos-check-values.mjs); a disagreement is a finding to settle in Extraction,
// never a change of the value itself.
// A value settled once (a quote found in the text, or a reviewer's decision: lib/value-accuracy.mjs) is not asked again, and a later check cannot
// reopen it on its own word: only a disagreement whose quote is in the text is kept, beside it, as a challenge.
import { valueState, mergeCheck, ocrQuotePage, recordedIs, missingReading, checkedQuote } from './value-accuracy.mjs';
import { stopsRun } from './provider-error.mjs';
import { currentArticleVersion, hasSavedArticle } from './article-source.mjs';
import { isIdLabel } from './id-column.mjs';
import { studyCells } from './record-index.mjs';
import { lib_cells$studyChecks as studyChecks, lib_cells$cellAt as cellAt, lib_cells$valueOf as valueOf, lib_cells$addressOf as addressOf } from "../boot.mjs";

const FORMAT_FIELDS = new Set(['id', 'main_table']);   // numbering and grouping the review assigns, not facts of the paper

/** The values of a study to check: [{ key, field, arm, label, guidance, value }], in the table's column order. */
export function valuesToCheck(s, template, paperId, { skip = FORMAT_FIELDS, keys: given = null } = {}) {
  const cols = template?.columns || [], out = [];
  // the study's own keys, found once (each column filtered every value of the project: 76 columns of 100,000 keys a study); a caller
  // checking every study passes them from one grouping (cellsByStudy)
  const prefix = `${paperId}:`, mine = given || studyCells(s, paperId).map(addressOf);
  // and grouped by column once, in their order (each column filtered the study's keys: 4.6 s of a Sham proof check, row 80 (c))
  const byBase = new Map();
  for (const k of mine) {
    const cut = k.slice(prefix.length).search(/[@~]/), base = cut < 0 ? k : k.slice(0, prefix.length + cut);
    const list = byBase.get(base); if (list) list.push(k); else byBase.set(base, [k]);
  }
  for (const c of cols) {
    const short = c.id.slice(c.id.indexOf('.') + 1);
    if (skip.has(short) || isIdLabel(c.label)) continue;   // the review's own numbering ("#", "No."), not a fact of the paper
    // a column's cells: the study's, an arm's ("@arm2") and an outcome entry's ("~o1", "~o1@arm2", lib/outcome-store.mjs), keyed as the checks keep them
    const base = `${paperId}:${c.id}`, keys = /[@~]/.test(c.id) ? mine.filter(k => k === base || k.startsWith(`${base}@`) || k.startsWith(`${base}~`)) : byBase.get(base) || [];
    for (const k of keys) {
      const tail = k.slice(base.length), arm = tail.includes('@') ? tail.slice(tail.indexOf('@') + 1) : '';
      const at = cellAt(s, k), v = at ? valueOf(s, at) : undefined, q = v?.qualifier;
      out.push({ key: `${short}${tail}`, field: c.id, arm, label: c.label, guidance: c.guidance || '', value: String(v?.reported ?? ''), ...(q ? { qualifier: String(q) } : {}), ...(v?.unit ? { unit: String(v.unit) } : {}) });
    }
  }
  return out;
}

/**
 * What a check of one study asks: `all` its values, `values` those to ask (a settled value is asked again only with `again`, and stays
 * settled whatever the answer: mergeCheck), `prev` the fields of its last check.
 */
export function valuesToAsk(s, template, paperId, { again = false, sourceHash } = {}) {
  const all = valuesToCheck(s, template, paperId), prev = priorCheckFields(s, paperId, sourceHash);
  return { all, prev, values: again ? all : all.filter(v => !['settled', 'challenged'].includes(valueState(prev[v.key], v.value, null, v.qualifier))) };
}
/** The values asked in parts of at most `size` (31 Oct 2026: 288 values in one answer ran past the output limit); each part's answer is parsed on its own. */
export function checkParts(values, size = 60) {
  if (!Number.isSafeInteger(size) || size < 1) throw new Error('Batch size must be a positive integer.');
  const parts = [];
  for (let k = 0; k < values.length; k += size) parts.push(values.slice(k, k + size));
  return parts;
}

export const CHECK_TEXT_LIMIT = 90000;

// A full primary report leaves additional known sources unread.
const relatedReportKinds = new Set(['same-study', 'companion', 'correction', 'preprint', 'protocol', 'registry']);
export function hasAdditionalSources(s, paperId) {
  const papers = s.papers || [], paper = papers.find(p => p.id === paperId);
  return Boolean(paper?.reportOf || paper?.files?.some(f => f.role === 'supplement') ||
    (paper?.articleSource?.hasSupplement && hasSavedArticle(paper)) || papers.some(p => p.reportOf === paperId) ||
    (s.links || []).some(l => (l.a === paperId || l.b === paperId) && relatedReportKinds.has(l.kind)));
}

// Browser PDF page anchors may use the first 16 hexadecimal characters of the content digest.
export function samePdfVersion(a, b) {
  return typeof a === 'string' && typeof b === 'string' && /^[a-f0-9]{16,64}$/.test(a) &&
    /^[a-f0-9]{16,64}$/.test(b) && (a.startsWith(b) || b.startsWith(a));
}

export const absenceProposal = p => p?.availability === 'not_found' || p?.availability === 'not_applicable' || missingReading(p?.value);

// Browser workflows may supply a legacy text reader. Its text supports positive evidence
// while a claim of absence needs explicit page coverage and the current document version.
export async function readCheckSource(study, state, reader) {
  if (reader) {
    const read = await reader(study);
    return typeof read === 'string' ? { text: read, complete: false } : read;
  }
  const { pdfPages } = await import('./aid.mjs');
  const read = await pdfPages(study.id, { maxPages: Infinity, preferWebsite: true });
  const text = read.pages.map(p => `[${p.source === 'website' ? p.section || p.locator : 'page ' + p.page}]\n${p.text}`).join('\n\n');
  return { text, complete: read.complete === true && !hasAdditionalSources(state, study.id), hash: read.hash,
    source: read.source, passages: read.pages, url: read.pages[0]?.sourceUrl };
}

// Keep human decisions. A model's earlier finding of absence stops covering a replaced report
// or a newly attached companion/supplement. The previous verdict remains in the record.
export function priorCheckFields(state, paperId, sourceHash) {
  const prior = studyChecks(state, paperId).fields;
  const paper = state.papers?.find(p => p.id === paperId), hash = sourceHash ?? paper?.pdfHash;
  const extra = hasAdditionalSources(state, paperId);
  let out = prior;
  for (const [key, f] of Object.entries(prior)) {
    if (f.settled) continue;
    const old = f.coverageSource, web = f.source_locator;
    const changed = web?.source === 'website' ? !currentArticleVersion(paper, web.document_version)
      : web?.source === 'pdf' && !samePdfVersion(web.document_version, hash);
    if (changed || (f.coverage === 'full' && (extra || !old || !hash || !(hash.startsWith(old) || old.startsWith(hash))))) {
      if (out === prior) out = { ...prior };
      out[key] = { ...f, coverage: 'stale' };
    }
  }
  return out;
}

export const partialCheck = (text, complete = true, max = CHECK_TEXT_LIMIT) =>
  !complete || !String(text || '').trim() || String(text).length > max;

/** The messages that ask for one study's check. `arms` the table's arm labels for the study ([{ id, label }]). */
export function checkPrompt({ template, study, values, text, arms = [], max = CHECK_TEXT_LIMIT, excerpts = false, complete = true }) {
  const conv = [].concat(template?.conventions || []).map(c => `- ${c}`).join('\n').slice(0, 4000);
  const armText = arms.length ? `Arms: ${arms.map(a => `${a.id} = ${a.label}`).join('; ')}.` : 'The study has one arm (no separate comparator).';
  const partial = excerpts || partialCheck(text, complete, max);
  const missingVerdict = partial ? '"insufficient": the passages cannot decide the value, including whether it is absent.' : '"not-in-paper": the paper does not report it (then the right value is NR or NA as the conventions say).';
  const system = `You check a systematic review's data extraction against the study's full text. For each recorded value, decide:
- "agree": the paper supports the value as written (allow for the table's format conventions, rounding as reported and the review's own wording);
- "disagree": the paper supports a different value — give it in "correct", in the same format and wording style as the table;
- ${missingVerdict}
Quote the passage that decides it verbatim (copied exactly, with the page when the text shows it). Judge each value only against the paper, not against the other values. Be strict on numbers, denominators and arm attribution.
Your job is to confirm or dispute each listed value, not to find something wrong: when the paper supports the value, answer "agree". A "disagree" must quote the passage that contradicts the value; without such a quote, answer "agree" only with evidence or "${partial ? 'insufficient' : 'not-in-paper'}". Report only reported values: never compute one (a percentage, a conversion, a total) and call it the paper's.
Reply with one JSON object only: {"checks": {"<key>": {"verdict": "agree|disagree|${partial ? 'insufficient' : 'not-in-paper'}", "correct": "<value, only for disagree>", "why": "<one sentence>", "quote": "<verbatim>", "page": <number or null>}}}`;
  const lines = values.map(v => `- ${v.key} (${v.label}${v.arm ? `, ${v.arm}` : ''}): ${JSON.stringify(v.value)}${v.guidance ? `\n    column guidance: ${v.guidance.slice(0, 300)}` : ''}`).join('\n');
  const user = `Table conventions:\n${conv}\n\nStudy: ${study}. ${armText}\n\nRecorded values:\n${lines}\n\n${partial ? 'Selected passages (use verdict "insufficient" for values these passages cannot decide, including an absence)' : 'Full text'}:\n${String(text || '').slice(0, max)}`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

const VERDICTS = new Set(['agree', 'disagree', 'not-in-paper']);
/** A check from a reply (text or object): only the keys asked, known verdicts; problems listed. */
export function parseCheck(raw, values, { partial = true, passage } = {}) {
  let o = raw;
  if (typeof raw === 'string') {
    const t = raw.replace(/```(?:json)?/gi, ''), m = t.match(/\{[\s\S]*\}/);
    try { o = JSON.parse(m ? m[0] : t); } catch { return { fields: {}, problems: ['not JSON'] }; }
  }
  // 31 Oct 2026: answers keyed as asked, or as a list of {key, …}, or with the key's case and spacing changed ("O1_change_mean @arm2")
  let src = o?.checks || o?.values || o || {};
  const keyOf = x => x && (x.key || x.id || x.value_id || x.valueId || x.field);
  if (Array.isArray(src)) src = Object.fromEntries(src.filter(keyOf).map(x => [String(keyOf(x)), x]));
  const fold = k => String(k).toLowerCase().replace(/\s+/g, ''), folded = new Map(Object.entries(src).map(([k, x]) => [fold(k), x]));
  const fields = {}, problems = [], deferred = [];
  for (const v of values) {
    const x = src[v.key] || folded.get(fold(v.key));
    if (!x) { problems.push(`${v.key}: missing`); continue; }
    const verdict = String(x.verdict || '').trim().toLowerCase();
    const quote = String(x.quote || '').trim().slice(0, 1200);
    if (partial && (verdict === 'insufficient' || verdict === 'not-in-paper' || (verdict === 'agree' && missingReading(v.value)) || (verdict === 'disagree' && missingReading(x.correct)))) {
      deferred.push(v.key); continue;
    }
    if (partial && passage != null && quote && !checkedQuote({ quote, correct: x.correct, verdict, recorded: v.value }, passage)) {
      deferred.push(v.key); continue;
    }
    if (!VERDICTS.has(verdict)) { problems.push(`${v.key}: verdict "${x.verdict}"`); continue; }
    fields[v.key] = { verdict, recorded: v.value, ...(!partial && (verdict === 'not-in-paper' || missingReading(v.value)) ? { coverage: 'full' } : {}), ...(verdict === 'disagree' && x.correct != null ? { correct: String(x.correct).slice(0, 600) } : {}), why: String(x.why || '').slice(0, 600),
      ...(quote ? { quote } : {}), ...(x.page != null && x.page !== '' ? { page: x.page } : {}) };
  }
  return { fields, problems, deferred };
}

/** Marks each quote found in the text or not (word for word; case, spacing and punctuation aside); answers how many were not. */
// A quote on a page read by text recognition (`ocrPages`, tools/fulltext.mjs ocrPagesOf) is marked `ocr` with that page, counted apart (ocr).
export function checkCheckQuotes(check, text, ocrPages = [], source = {}) {
  let missing = 0, ocr = 0;
  for (const f of Object.values(check.fields || {})) {
    if (f.coverage === 'full' && source.hash) f.coverageSource = source.hash;
    if (source.source === 'website') delete f.page;
    if (!f.quote) continue;
    if (source.passages) {
      const cited = source.passages.find(p => Number.isInteger(p.page) && p.page === Number(f.page));
      const hits = cited && checkedQuote(f, cited.text) ? [cited] : source.passages.filter(p => checkedQuote(f, p.text));
      const at = hits.length === 1 ? hits[0] : null;
      f.found = Boolean(at);
      if (at) {
        if (source.source === 'website') f.source_locator = { source:'website', document_version:source.hash, url:source.url, locator:at.locator, section:at.section };
        else f.page = at.page;
        if (at.ocr) { f.ocr = true; ocr++; }
        if (at.reviewRequired) f.reviewRequired = true;
      }
    } else {
      f.found = checkedQuote(f, text);
      const p = ocrQuotePage(f.quote, text, ocrPages, f.page);
      if (p != null) { f.ocr = true; f.reviewRequired = true; f.page = p; ocr++; } else delete f.ocr;
    }
    if (f.found && source.hash && source.source !== 'website') f.source_locator = { source:'pdf', document_version:source.hash, ...(f.page ? {page:f.page} : {}) };
    if (!f.found) missing++;
  }
  check.ocr = ocr;
  return missing;
}

// The plan and the run use the same batches, context selection and prompt limit.
export function* checkRequests({ template, study, values, text, batch = 60, excerptsForStudy, complete = true }) {
  const parts = checkParts(values, batch);
  const select = excerptsForStudy?.(text, study);
  for (const [i, part] of parts.entries()) {
    const passage = select ? select(part) : text;
    const partial = !!select || partialCheck(passage, complete);
    const messages = passage?.trim() ? checkPrompt({ template, study: study.label, values: part, text: passage,
      arms: template.arms?.[study.id] || [], excerpts: partial }) : null;
    yield { part, messages, partial, passage: passage?.slice(0, CHECK_TEXT_LIMIT), number: i + 1, total: parts.length };
  }
}

export async function assertCheckModel(cfg) {
  const { isJev } = await import('./ai-profile.mjs');
  if (isJev(cfg)) throw new Error('Value checks require a text model. This profile only answers screening criteria.');
}

/** What a study's last check found: { agree, disagree, notInPaper, unchecked, findings: [{ key, recorded, correct, why, quote, found }] }. */
export function checkSummary(s, paperId, values, sourceHash) {
  const c = studyChecks(s, paperId).run, f = priorCheckFields(s, paperId, sourceHash), out = { agree: 0, disagree: 0, notInPaper: 0, unchecked: 0, stale: 0, settled: 0, challenged: 0, findings: [], by: c?.by || '', at: c?.at || '' };
  for (const v of values) {
    const x = f[v.key];
    if (!x) { out.unchecked++; continue; }
    if (x.coverage === 'stale' || !recordedIs(x.recorded, v.value, v.qualifier)) { out.stale++; continue; }   // the value changed since it was checked
    if (!x.settled && (x.verdict === 'not-in-paper' || missingReading(v.value)) && valueState(x, v.value, null, v.qualifier) === 'unchecked') { out.unchecked++; continue; }
    if (x.challenge) { out.challenged++; out.findings.push({ key: v.key, ...x, ...x.challenge, recorded: x.recorded, challenged: true }); continue; }
    if (x.settled) { out.settled++; continue; }   // decided by a reviewer, with the reason recorded
    if (x.verdict === 'agree') out.agree++;
    else { if (x.verdict === 'disagree') out.disagree++; else out.notInPaper++; if (!(x.verdict === 'not-in-paper' && /^(NR|NA|not reported)\b/i.test(v.value))) out.findings.push({ key: v.key, ...x }); }
  }
  return out;
}

/**
 * Checks studies with a model, a few at once (the shell's lykos verify run and the workflow block "Check extracted values"): `call(cfg,
 * messages)` the model's text, `textOf(study)` its full text, `save(study, check)` writes one study's check; `on.start|done|fail` report.
 * `studies` [{ id, label }]; `template` the extraction table. Answers { done, failed }.
 */
export async function runChecks(s, studies, { template, cfg, call, textOf, save, nameOf = c => c.label || c.provider, parallel = 4, on = {}, stopped = () => false, again = false, batch = 60, excerptsForStudy, sourceHashOf } = {}) {
  await assertCheckModel(cfg);
  let i = 0, done = 0, failed = 0, halted = '';
  const one = async x => {
    on.start?.(x, 'reading the full text');
    try {
      const { all, values, prev } = valuesToAsk(s, template, x.id, { again, sourceHash: sourceHashOf?.(x) });
      if (!all.length) throw new Error('no values to check');
      if (!values.length) { done++; on.done?.(x, 'every value settled'); return; }
      const source = await textOf(x);
      const text = typeof source === 'string' ? source : source?.text;
      const complete = !!source?.hash && source.complete === true && !hasAdditionalSources(s, x.id);
      if (!String(text || '').trim()) throw new Error('no full text');
      const c = { fields: {}, problems: [] };
      let deferred = 0;
      let emptyReply = '';
      for (const { part, messages, number, total, partial, passage } of checkRequests({ template, study: x, values, text, batch, excerptsForStudy, complete })) {
        if (!messages) { deferred += part.length; continue; }
        if (total > 1) on.start?.(x, `part ${number} of ${total}`);
        const reply = await call(cfg, messages);
        const got = parseCheck(reply, part, { partial, passage });
        deferred += got.deferred?.length || 0;
        Object.assign(c.fields, got.fields); c.problems.push(...got.problems);
        // an answer that gives none of its part's values is kept for reading (lykos verify keeps it in .lykos/proofs/replies); the study fails only
        // when no part gave any, otherwise what the other parts gave is recorded and the rest stays unchecked
        if (!Object.keys(got.fields).length && got.problems.length) { emptyReply = reply; c.problems.unshift(`part ${number}: no value in the answer`); }
      }
      if (deferred && !Object.keys(c.fields).length && !emptyReply) { done++; on.done?.(x, `${deferred} values need a full-text reading`); return; }
      if (emptyReply && !Object.keys(c.fields).length) throw Object.assign(new Error(`no value in the answer (${c.problems[1] || 'empty'})`), { reply: emptyReply });
      if (emptyReply) on.kept?.(x, emptyReply);
      const missing = checkCheckQuotes(c, text, source?.ocrPages, typeof source === 'string' ? {} : source), at = new Date().toISOString();
      if (!Object.keys(c.fields).length) throw new Error(c.problems[0] || 'no checks in the answer');
      for (const f of Object.values(c.fields)) Object.assign(f, { by: nameOf(cfg), at });
      const m = mergeCheck(prev, c.fields, all, text);
      await save(x, { by: nameOf(cfg), model: cfg.model || '', at, template: template.id, fields: m.fields, ...(c.problems.length ? { problems: c.problems.slice(0, 20) } : {}) });
      done++;
      const n = k => Object.values(c.fields).filter(f => f.verdict === k).length;
      on.done?.(x, `${n('agree')} agree, ${n('disagree')} disagree, ${n('not-in-paper')} not in the paper${missing ? `; ${missing} quotes not in the text` : ''}${m.challenged ? `; ${m.challenged} settled values challenged with a quote` : ''}${m.dropped ? `; ${m.dropped} disputes without a quote in the text dropped` : ''}${deferred ? `; ${deferred} values need a full-text reading` : ''}`);
    } catch (e) { failed++; if (stopsRun(e)) halted ||= String(e?.message || e); on.fail?.(x, String(e?.message || e).slice(0, 160), e); }
  };
  const worker = async () => { while (i < studies.length && !stopped() && !halted) await one(studies[i++]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, parallel, studies.length)) }, worker));
  return { done, failed, ...(halted ? { halted, left: studies.length - i } : {}) };
}

/** The studies whose values are not all checked as they stand (every one with `again`). */
export const toCheck = (s, studies, template, { again = false, sourceHashOf } = {}) =>
  studies.filter(x => { const v = valuesToCheck(s, template, x.id); if (!v.length) return false; const c = checkSummary(s, x.id, v, sourceHashOf?.(x)); return again || c.unchecked + c.stale > 0; });
